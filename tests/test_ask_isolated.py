"""Offline checks. No shared server, model store or member database is used."""

import json
import os
import sys
import tempfile
import unittest
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import Mock, patch

from scripts import ask_isolated as runtime


class TaskStateTests(unittest.TestCase):
    def test_task_sample_must_be_complete(self):
        with patch.object(
            runtime, "darwin_task_info", return_value=Mock(return_value=8)
        ):
            with self.assertRaises(OSError):
                runtime.task_state(os.getpid())

    @unittest.skipUnless(sys.platform == "darwin", "Darwin task API")
    def test_native_task_sample(self):
        running, priority = runtime.task_state(os.getpid())
        self.assertGreaterEqual(running, 0)
        self.assertGreater(priority, 0)


class RunnerPolicyTests(unittest.TestCase):
    def setUp(self):
        self.daemon = Mock(pid=510)
        self.daemon.poll.return_value = None
        self.group = "510 %s 510 0 ollama\n520 510 510 0 llama-server\n" % os.getpid()
        self.state = {pid: (0, 31) for pid in (os.getpid(), 510, 520)}
        self.patch(runtime.sys, "platform", "darwin")
        self.patch(runtime.platform, "machine").return_value = "arm64"
        self.ps = self.patch(runtime.subprocess, "check_output")
        self.ps.return_value = self.group
        self.patch(runtime.os, "getpgid").return_value = 510
        self.patch(runtime.os, "getsid").return_value = 510
        self.patch(runtime, "task_state").side_effect = self.state.__getitem__
        self.set_priority = self.patch(runtime.os, "setpriority")

    def patch(self, obj, name, *args):
        change = patch.object(obj, name, *args)
        self.addCleanup(change.stop)
        return change.start()

    def test_only_runnable_background_episode_restores_owned_pair_once(self):
        check = runtime.runner_guard(self.daemon)
        self.state.update({510: (0, 4), 520: (0, 4)})
        check()
        self.set_priority.assert_not_called()
        self.state[520] = (1, 4)
        check()
        check()
        self.assertEqual(
            [c.args for c in self.set_priority.call_args_list],
            [(4, 510, 0), (4, 520, 0)],
        )
        self.assertEqual(self.ps.call_count, 2)

    def test_background_parent_or_inherited_policy_is_respected(self):
        for pid in self.state:
            with self.subTest(pid=pid):
                self.state[pid] = (0, 4)
                check = runtime.runner_guard(self.daemon)
                self.state[pid] = (0, 31)
                self.state[520] = (1, 4)
                check()
                self.state[520] = (0, 31)
        check = runtime.runner_guard(self.daemon)
        self.state[os.getpid()] = (1, 4)
        self.state[520] = (1, 4)
        check()
        self.set_priority.assert_not_called()

    def test_rearm_requires_normal_pair_after_cooldown(self):
        with patch.object(runtime.time, "monotonic", return_value=12) as clock:
            check = runtime.runner_guard(self.daemon)
            self.state[520] = (1, 4)
            check()
            clock.return_value = 50
            check()
            self.set_priority.assert_called_once_with(4, 520, 0)
            self.state[520] = (0, 31)
            check()
            self.state[510] = (1, 4)
            check()
            self.assertEqual(self.set_priority.call_count, 2)
            self.set_priority.assert_called_with(4, 510, 0)

    def test_never_adjust_departed_runner_or_non_background_priority(self):
        check = runtime.runner_guard(self.daemon)
        self.state[520] = (1, 20)
        check()
        self.state[520] = (1, 4)
        with patch.object(runtime.os, "getsid", return_value=999):
            check()
        self.set_priority.assert_not_called()

    def test_recheck_process_identity_before_any_change(self):
        for invalid in [
            "replacement",
            self.group.replace("520", "521"),
            self.group.replace("520 510", "520 519"),
            self.group.replace("510 0 llama", "510 10 llama"),
            self.group + "530 510 510 0 other\n",
        ]:
            with self.subTest(invalid=invalid):
                self.state[510] = (0, 31)
                self.ps.return_value = self.group
                check = runtime.runner_guard(self.daemon)
                self.state[510] = (1, 4)
                self.ps.return_value = invalid
                check()
        self.set_priority.assert_not_called()

    def test_unsupported_or_inaccessible_is_a_no_op(self):
        with patch.object(runtime.sys, "platform", "linux"):
            runtime.runner_guard(self.daemon)()
        self.ps.assert_not_called()
        self.ps.side_effect = OSError()
        runtime.runner_guard(self.daemon)()
        self.set_priority.assert_not_called()

    def test_reaped_leader_and_permission_refusal_do_not_trigger_retries(self):
        check = runtime.runner_guard(self.daemon)
        self.state[520] = (1, 4)
        self.daemon.poll.return_value = 1
        check()
        self.set_priority.assert_not_called()
        self.daemon.poll.return_value = None
        self.state[520] = (0, 31)
        check = runtime.runner_guard(self.daemon)
        self.state[520] = (1, 4)
        self.set_priority.side_effect = PermissionError()
        check()
        check()
        self.set_priority.assert_called_once_with(4, 520, 0)


class IsolatedTests(unittest.TestCase):
    def test_runner_parallelism_is_specific_to_apple_silicon(self):
        for system, arch, expected in [
            ("darwin", "arm64", (4, {"LLAMA_ARG_THREADS": "1"})),
            ("darwin", "x86_64", (1, {})),
            ("linux", "aarch64", (1, {})),
        ]:
            with (
                self.subTest(system=system, arch=arch),
                patch.object(runtime.sys, "platform", system),
                patch.object(runtime.platform, "machine", return_value=arch),
            ):
                self.assertEqual(runtime.runner_settings(), expected)

    def test_private_web_launch_is_terminal_and_never_reuses_shared_settings(self):
        settings = {
            "LLM_PROVIDER_BASE_URL": "http://127.0.0.1:8888/v1",
            "LLM_PROVIDER_API_KEY": "fixture-session",
            "LLM_PROVIDER_MODEL": runtime.MODEL,
        }
        children = (Mock(), Mock())

        @contextmanager
        def ready():
            yield settings, children, None

        with (
            patch.dict(
                os.environ,
                {"SHERO_ASK_ENV_FILE": "other", "LLM_PROVIDER_API_KEY": "shared"},
                clear=True,
            ),
            patch.object(runtime.signal, "signal"),
            patch.object(runtime, "isolated", ready),
            patch.object(runtime, "supervise", return_value=7) as launch,
        ):
            self.assertEqual(runtime.main(), 7)
            launch.assert_called_once_with(
                ["pnpm", "--filter", "@shero/web", "dev"],
                dict(
                    settings,
                    SHERO_ASK_ENGINE="1",
                    SHERO_RUNTIME="local",
                    SHERO_ASK_QUEUE="private",
                    NEXT_TELEMETRY_DISABLED="1",
                ),
                children,
            )
            self.assertEqual(os.environ["LLM_PROVIDER_API_KEY"], "shared")

    def test_never_start_a_web_session_if_private_boot_fails(self):
        with (
            patch.dict(os.environ, {}, clear=True),
            patch.object(runtime.signal, "signal"),
            patch.object(runtime, "isolated", side_effect=RuntimeError("not ready")),
            patch.object(runtime, "supervise") as launch,
        ):
            with self.assertRaisesRegex(RuntimeError, "not ready"):
                runtime.main()
            launch.assert_not_called()

    def test_disabled_never_launches(self):
        with (
            patch.dict(os.environ, SHERO_ASK_ENGINE="0"),
            patch.object(runtime, "owned") as spawn,
        ):
            with self.assertRaisesRegex(RuntimeError, "disabled"), runtime.isolated():
                self.fail("unexpected startup")
            spawn.assert_not_called()

    def test_wrong_model_fails_before_copying(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            manifest = root / runtime.MANIFEST
            manifest.parent.mkdir(parents=True)
            manifest.write_text("{}")
            with self.assertRaisesRegex(ValueError, "manifest"):
                runtime.copy_model(root, root / "other")
            self.assertFalse((root / "other").exists())

    def test_foreign_listener_is_rejected(self):
        child = Mock(pid=18)
        child.poll.return_value = None
        holder = Mock(returncode=0, stdout="19\n")
        with (
            patch.object(runtime, "local", return_value={}),
            patch.object(runtime.subprocess, "run", return_value=holder),
            self.assertRaisesRegex(RuntimeError, "ownership"),
        ):
            runtime.wait_for(child, 12345, "/v1/ready")

    def test_child_environments_are_private_and_cleanup_survives_failure(self):
        launches = []
        stops = []

        @contextmanager
        def fake(args, **options):
            launches.append(options["env"])
            try:
                yield Mock()
            finally:
                stops.append(args[0])

        ready = [{"models": [{"name": runtime.MODEL}]}, {"ready": True}]
        with (
            patch.dict(
                os.environ,
                SHERO_ASK_ENGINE="1",
                LLM_PROVIDER_API_KEY="fixture-shared-key",
                HTTPS_PROXY="http://example.invalid",
            ),
            patch.object(runtime.shutil, "which", return_value="fixture"),
            patch.object(Path, "is_file", return_value=True),
            patch.object(runtime, "copy_model"),
            patch.object(runtime, "owned", fake),
            patch.object(runtime, "wait_for", side_effect=ready),
            patch.object(
                runtime, "local", return_value={"done": True, "model": runtime.MODEL}
            ) as warm,
            self.assertRaisesRegex(RuntimeError, "web error"),
        ):
            with runtime.isolated() as (cfg, _, home):
                for env in launches:
                    self.assertNotIn("LLM_PROVIDER_API_KEY", env)
                    self.assertNotIn("HTTPS_PROXY", env)
                    self.assertEqual(env["HOME"], str(home))
                daemon, gateway = launches
                slots, runner_env = runtime.runner_settings()
                self.assertEqual(daemon["OLLAMA_NUM_PARALLEL"], str(slots))
                self.assertEqual(
                    daemon.get("LLAMA_ARG_THREADS"), runner_env.get("LLAMA_ARG_THREADS")
                )
                self.assertNotIn("LLAMA_ARG_THREADS", gateway)
                self.assertEqual(daemon["OLLAMA_NO_CLOUD"], "1")
                self.assertEqual(gateway["OLLAMA_HTTP_ENDPOINT"], daemon["OLLAMA_HOST"])
                self.assertTrue(daemon["OLLAMA_HOST"].startswith("http://127.0.0.1:"))
                self.assertEqual(gateway["AUTH_ENABLED"], "true")
                self.assertEqual(gateway["UPSTREAM_RETRY_ENABLED"], "false")
                self.assertEqual(gateway["OPENROUTER_FALLBACK_ENABLED"], "false")
                self.assertEqual(gateway["N_CTX"], daemon["OLLAMA_CONTEXT_LENGTH"])
                self.assertEqual(
                    gateway["SCHEDULER_OLLAMA_HTTP_RESOURCE_MAX_IN_FLIGHT"],
                    daemon["OLLAMA_NUM_PARALLEL"],
                )
                self.assertEqual(warm.call_args.args[2]["prompt"], "")
                keyfile = Path(gateway["AUTH_KEYS_FILE"])
                self.assertEqual(keyfile.stat().st_mode & 0o777, 0o600)
                key = json.loads(keyfile.read_text())[0]["key"]
                self.assertNotEqual(key, "fixture-shared-key")
                self.assertEqual(cfg["LLM_PROVIDER_API_KEY"], key)
                self.assertTrue(
                    cfg["LLM_PROVIDER_BASE_URL"].startswith("http://127.0.0.1:")
                )
                raise RuntimeError("web error")
        self.assertEqual(len(stops), 2)
        self.assertFalse(home.exists())

    def test_owned_process_is_reaped_on_exception(self):
        with self.assertRaisesRegex(RuntimeError, "interrupted"):
            with runtime.owned(
                [sys.executable, "-c", "import time; time.sleep(15)"]
            ) as child:
                raise RuntimeError("interrupted")
        self.assertIsNotNone(child.poll())
