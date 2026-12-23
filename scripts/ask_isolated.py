"""Run Shero's web process with its own temporary, loopback-only inference queue."""

import ctypes
import hashlib
import json
import os
import platform
import re
import secrets
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import time
from contextlib import ExitStack, contextmanager
from functools import cache
from http.client import HTTPConnection
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODEL = "ministral-3:8b"
MANIFEST = Path("manifests/registry.ollama.ai/library/ministral-3/8b")
LOOPBACK = "127.0.0.1"


def runner_settings():
    # Allow short classifications to batch on Apple Silicon. Limit CPU
    # threads in that temporary runner only. Other platforms keep one slot
    # and their default CPU settings until measured there.
    if sys.platform == "darwin" and platform.machine() == "arm64":
        return 4, {"LLAMA_ARG_THREADS": "1"}
    return 1, {}


@cache
def darwin_task_info():
    return ctypes.CDLL("/usr/lib/libproc.dylib").proc_pidinfo


def task_state(pid):
    # Darwin <sys/proc_info.h>, PROC_PIDTASKINFO. The final two fields
    # of struct proc_taskinfo are pti_numrunning and pti_priority.
    info = (ctypes.c_int32 * 24)()
    size = ctypes.sizeof(info)
    if darwin_task_info()(pid, 4, ctypes.c_uint64(0), ctypes.byref(info), size) != size:
        raise OSError("Task status unavailable.")
    return info[-2], info[-1]


def private_pair(daemon):
    # Only our new session leader and its direct, unreniced runner.
    rows = subprocess.check_output(
        ["/bin/ps", "-c", "-g", str(daemon.pid), "-o", "pid=,ppid=,pgid=,nice=,comm="],
        stderr=subprocess.DEVNULL,
        text=True,
        timeout=1,
    )
    group = str(daemon.pid)
    first, second = (line.split() for line in rows.splitlines())
    leader, child = (first, second) if first[:1] == [group] else (second, first)
    if leader != [group, str(os.getpid()), group, "0", "ollama"]:
        raise ValueError("Private group changed.")
    runner, *identity = child
    if (
        identity != [group, group, "0", "llama-server"]
        or int(runner) <= 1
        or runner == group
    ):
        raise ValueError("Private runner changed.")
    return daemon.pid, int(runner)


def runner_guard(daemon):
    """Restore the warmed pair's normal scheduling on runnable starvation only."""

    def idle():
        pass

    if sys.platform != "darwin" or platform.machine() != "arm64":
        return idle
    normal, background = 31, 4
    unavailable = (AttributeError, OSError, ValueError, subprocess.SubprocessError)
    parent = os.getpid()
    try:
        pair = private_pair(daemon)
        if any(task_state(pid)[1] != normal for pid in (parent, *pair)):
            return idle
    except unavailable:
        return idle

    armed = True
    rearm_after = 0.0

    def check():
        nonlocal armed, rearm_after
        try:
            if daemon.poll() is not None or time.monotonic() < rearm_after:
                return
            states = [task_state(pid) for pid in pair]
            if not armed:
                armed = all(priority == normal for _, priority in states)
                return
            if not any(
                running and priority == background for running, priority in states
            ):
                return
            # At most one intervention per episode. Never fight an inherited
            # policy, a persistent restriction or a refused scheduling change.
            armed = False
            rearm_after = time.monotonic() + 30
            if task_state(parent)[1] != normal or private_pair(daemon) != pair:
                return
            requested = False
            for pid in pair:
                if (
                    daemon.poll() is not None
                    or os.getpgid(pid) != daemon.pid
                    or os.getsid(pid) != daemon.pid
                ):
                    return
                if task_state(pid)[1] == background:
                    # PRIO_DARWIN_PROCESS, clear PRIO_DARWIN_BG. No nice change.
                    os.setpriority(4, pid, 0)
                    requested = True
            if requested:
                print(
                    "Requested normal scheduling for private Ask Shero inference.",
                    flush=True,
                )
        except unavailable:
            rearm_after = float("inf")

    return check


def copy_model(source, dest):
    # Only this installed model. The private daemon may prune its own store.
    manifest = (source / MANIFEST).read_bytes()
    if (
        hashlib.sha256(manifest).hexdigest()
        != "1922accd5827ebe6829e536369195db25eaf664528dc66206d646ea3bb386b71"
    ):
        raise ValueError("Expected the tested ministral-3:8b manifest (1922accd5827).")
    doc = json.loads(manifest)
    (dest / "blobs").mkdir(parents=True)
    for item in [doc["config"], *doc["layers"]]:
        digest = item["digest"]
        if not re.fullmatch("sha256:[a-f0-9]{64}", digest):
            raise ValueError("Invalid local model layer.")
        name = digest.replace(":", "-")
        src = source / "blobs" / name
        dst = dest / "blobs" / name
        if not src.is_file() or src.stat().st_size != item["size"]:
            raise ValueError("Incomplete local model store.")
        if sys.platform == "darwin":
            subprocess.run(["/bin/cp", "-c", src, dst], check=True)
        else:
            shutil.copyfile(src, dst)
    target = dest / MANIFEST
    target.parent.mkdir(parents=True)
    target.write_bytes(manifest)


@contextmanager
def owned(args, **options):
    child = subprocess.Popen(args, start_new_session=True, **options)
    try:
        yield child
    finally:
        # Only signal the process group we created, including any model runner.
        for sig in (signal.SIGTERM, signal.SIGKILL):
            try:
                os.killpg(child.pid, sig)
            except ProcessLookupError:
                break
            try:
                child.wait(timeout=5)
                break
            except subprocess.TimeoutExpired:
                continue
        child.wait(timeout=5)


def local(port, path, body=None, timeout=2):
    conn = HTTPConnection(LOOPBACK, port, timeout=timeout)
    try:
        conn.request(
            "POST" if body else "GET",
            path,
            json.dumps(body) if body else None,
            {"Content-Type": "application/json"},
        )
        with conn.getresponse() as response:
            if response.status == 503 and path == "/v1/ready":
                raise ConnectionError("Initializing")
            if response.status != 200:
                raise RuntimeError(f"Local runtime startup returned {response.status}.")
            return json.load(response)
    finally:
        conn.close()


def wait_for(child, port, path):
    until = time.monotonic() + 25
    while time.monotonic() < until and child.poll() is None:
        try:
            data = local(port, path)
            holders = subprocess.run(
                ["lsof", "-nP", "-t", "-iTCP:" + str(port), "-sTCP:LISTEN"],
                capture_output=True,
                text=True,
                timeout=5,
            )
            if holders.returncode or holders.stdout.split() != [str(child.pid)]:
                raise RuntimeError("Private listener ownership could not be verified.")
            return data
        except (ConnectionError, TimeoutError):
            time.sleep(0.1)
    raise RuntimeError(
        "Private runtime did not start. Check Ollama and the local engine installation."
    )


@contextmanager
def isolated(*, slots=None, context=2048):
    if os.environ.get("SHERO_ASK_ENGINE") not in (None, "1"):
        raise RuntimeError("Local inference is disabled.")
    default_slots, runner_env = runner_settings()
    if slots is None:
        slots = default_slots
    engine = Path(
        os.environ.get("SHERO_ENGINE_DIR", ROOT.parent / "llm_inference_engine_v1")
    ).resolve()
    models = Path(
        os.environ.get(
            "SHERO_MODELS_DIR", Path.home() / ".cache/inference_engine/ollama"
        )
    ).resolve()
    python = engine / ".venv/bin/python"
    if not python.is_file() or not shutil.which("ollama") or not shutil.which("lsof"):
        raise RuntimeError(
            "Install the local engine virtualenv, Ollama and lsof first."
        )
    with tempfile.TemporaryDirectory(prefix="shero-ask-") as tmp, ExitStack() as stack:
        home = Path(tmp)
        store = home / "models"
        copy_model(models, store)
        # Neither child inherits credentials, proxy variables or the shared engine config.
        env = {"PATH": os.environ["PATH"], "HOME": tmp, "TMPDIR": tmp}
        quiet = dict(
            cwd=home,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        with socket.create_server((LOOPBACK, 0)) as candidate:
            port = candidate.getsockname()[1]
        endpoint = f"http://{LOOPBACK}:{port}"
        daemon = stack.enter_context(
            owned(
                ["ollama", "serve"],
                **quiet,
                env=dict(
                    env,
                    **runner_env,
                    OLLAMA_HOST=endpoint,
                    OLLAMA_MODELS=str(store),
                    OLLAMA_NO_CLOUD="1",
                    OLLAMA_NUM_PARALLEL=str(slots),
                    OLLAMA_CONTEXT_LENGTH=str(context),
                    OLLAMA_MAX_LOADED_MODELS="1",
                    OLLAMA_KEEP_ALIVE="-1",
                ),
            )
        )
        catalog = wait_for(daemon, port, "/api/tags")
        if [m["name"] for m in catalog["models"]] != [MODEL]:
            raise RuntimeError("Unexpected model catalog.")
        # Empty prompt loads the model before accepting any member requests.
        warm = local(
            port,
            "/api/generate",
            {
                "model": MODEL,
                "prompt": "",
                "stream": False,
                "keep_alive": -1,
                "options": {"num_ctx": context},
            },
            timeout=60,
        )
        if not warm.get("done") or warm.get("response") or warm.get("model") != MODEL:
            raise RuntimeError("Private model was not ready.")
        (home / "empty" / "manifests").mkdir(parents=True)
        (home / "empty" / "blobs").mkdir()
        key = secrets.token_hex(32)
        auth = home / "auth.json"
        auth.write_text(json.dumps([{"key": key, "tenant": "shero-local"}]))
        auth.chmod(0o600)
        with socket.create_server((LOOPBACK, 0)) as listener:
            gateway = listener.getsockname()[1]
            fd = listener.fileno()
            engine_process = stack.enter_context(
                owned(
                    [
                        python,
                        "-I",
                        "-B",
                        "-m",
                        "uvicorn",
                        "inference_engine.main:app",
                        "--fd",
                        str(fd),
                        "--no-access-log",
                    ],
                    **quiet,
                    pass_fds=(fd,),
                    env=dict(
                        env,
                        AUTH_ENABLED="true",
                        AUTH_KEYS_FILE=str(auth),
                        DEFAULT_MODEL=MODEL,
                        OLLAMA_MODELS_DIR=str(home / "empty"),
                        OLLAMA_HTTP_ENDPOINT=endpoint,
                        PREFER_OLLAMA_HTTP_OVER_GGUF="true",
                        N_CTX=str(context),
                        SCHEDULER_OLLAMA_HTTP_RESOURCE_MAX_IN_FLIGHT=str(slots),
                        UPSTREAM_RETRY_ENABLED="false",
                        UPSTREAM_RETRY_MAX_ATTEMPTS="1",
                        OPENROUTER_FALLBACK_ENABLED="false",
                        OTEL_ENABLED="false",
                    ),
                )
            )
        if not wait_for(engine_process, gateway, "/v1/ready").get("ready"):
            raise RuntimeError("Private LLM Engine is unavailable.")
        settings = {
            "LLM_PROVIDER_BASE_URL": f"http://{LOOPBACK}:{gateway}/v1",
            "LLM_PROVIDER_API_KEY": key,
            "LLM_PROVIDER_MODEL": MODEL,
        }
        yield settings, (daemon, engine_process), home


def supervise(command, environment, processes):
    check_runner = runner_guard(processes[0])
    with owned(command, cwd=ROOT, env=environment) as web:
        while web.poll() is None:
            if any(p.poll() is not None for p in processes):
                raise RuntimeError(
                    "Private inference stopped. Stopping the web session."
                )
            check_runner()
            time.sleep(0.2)
        return web.returncode


def main(test=False):
    def stop(*_):
        # Let the context managers finish even if a second signal arrives.
        for s in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP):
            signal.signal(s, signal.SIG_IGN)
        raise KeyboardInterrupt

    for s in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP):
        signal.signal(s, stop)
    if os.environ.get("NODE_ENV") == "production":
        raise RuntimeError("Local rehearsal only.")
    print("Preparing the private Ask Shero queue for ministral-3:8b…", flush=True)
    with isolated() as (settings, children, home):
        # Never splice a shared key into the temporary endpoint or pass the
        # private credential to the worker or a production build.
        env = dict(os.environ, SHERO_ASK_ENGINE="1")
        for key in (*settings, "SHERO_ASK_ENV_FILE"):
            env.pop(key, None)
        if test:
            cfg = home / "web.env"
            cfg.write_text("".join(k + "=" + v + "\n" for k, v in settings.items()))
            cfg.chmod(0o600)
            env.update(
                SHERO_ASK_ENV_FILE=str(cfg),
                SHERO_RUNTIME="test",
                SHERO_TEST_SLOT="isolated",
            )
            command = ["pnpm", "exec", "tsx", "tests/ask-live.ts"]
        else:
            env.update(
                settings,
                SHERO_RUNTIME="local",
                SHERO_ASK_QUEUE="private",
                NEXT_TELEMETRY_DISABLED="1",
            )
            command = ["pnpm", "--filter", "@shero/web", "dev"]
        print("Private Ask Shero model ready on loopback.", flush=True)
        return supervise(command, env, children)


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["--test"]):
        sys.exit("Usage: python3 -B scripts/ask_isolated.py [--test]")
    try:
        sys.exit(main(test=sys.argv[1:] == ["--test"]))
    except KeyboardInterrupt:
        sys.exit(130)
    except (OSError, RuntimeError, ValueError, subprocess.SubprocessError) as exc:
        sys.exit(
            f"Ask Shero could not use its private runtime. {exc} "
            "Use SHERO_ASK_ENGINE=0 for an offline rehearsal."
        )
