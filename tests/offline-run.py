"""Local test-only engine. Never expose a credential in console, command arguments or a device receipt."""
from pathlib import Path
import sys, os
sys.path.insert(0,str(Path.cwd()/"scripts"))
from ask_isolated import isolated,supervise
mode=sys.argv[1]
if mode not in ("browser","chromium","inner","cover") or os.environ.get("SHERO_RUNTIME")!="test":
    raise ValueError("Invalid test environment")
with isolated() as (settings,children,home):
    cfg=home/"web.env"
    cfg.write_text("".join(k+"="+v+"\n" for k,v in settings.items()))
    cfg.chmod(0o600)
    env={k:v for k,v in os.environ.items() if k not in settings}
    env.update(SHERO_ASK_ENV_FILE=str(cfg),SHERO_ASK_ENGINE="1",SHERO_TEST_SLOT="fold" if mode not in ("chromium","browser") else "fixture26")
    cmd=["pnpm","exec"]+(["playwright","test","--browser="+("chromium" if mode=="chromium" else "webkit"),"tests/browser/offline.spec.ts"] if mode in ("browser","chromium") else ["tsx","tests/fold/usb.ts","--speech-"+mode])
    print("Test model ready on private loopback.",flush=True)
    sys.exit(supervise(cmd,env,children))

