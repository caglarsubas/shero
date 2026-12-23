"""Local evaluation only. One signed 16-bit PCM waveform per private connection."""
from hashlib import sha256
from pathlib import Path
import os, sys, socket, signal, stat
root=Path(__file__).resolve().parents[1]
lane=root/'resources/docs/ai-intelligence/live/route-marker'
pinned='09cebedf91dbedc9a9322a534d05780ee0df6d9582236a7d82b48753f15d2d1e'
if os.environ.get("SHERO_MICROPHONE")=="1":
    lane=lane.parent/'microphone/retest'
    pinned='84a849f285811309a7ffc9951dffd458490cf91f83bccc4533d453cc8f826bfd'
if sha256((lane/'decoder.py').read_bytes()).hexdigest()!=pinned: raise ValueError('UNPINNED')
if len(sys.argv)!=2: raise ValueError('SOCKET_REQUIRED')
address=Path(sys.argv[1])
if address.exists() or address.parent.stat().st_uid!=os.getuid() or stat.S_IMODE(address.parent.stat().st_mode)!=0o700: raise ValueError('PRIVATE_DIRECTORY_REQUIRED')
os.umask(0o077)
sys.path.insert(0,str(lane))
from decoder import Decoder,MAX_BYTES
decoder=Decoder()
def stop(*args): raise SystemExit()
signal.signal(signal.SIGTERM,stop)
with socket.socket(socket.AF_UNIX,socket.SOCK_STREAM) as service:
 service.bind(str(address))
 try:
  service.listen(1)
  print('Decoder ready',pinned,flush=True)
  while True:
   conn,_=service.accept()
   with conn:
    conn.settimeout(5)
    try:
     with conn.makefile("rb") as src: pcm=src.read(MAX_BYTES+1)
     if not 3200<=len(pcm)<=MAX_BYTES or len(pcm)%2:continue
     text=decoder.decode(pcm)
     # Distinguish a valid empty decode from a failed or dropped call.
     conn.sendall(text.encode('utf8') if text.strip() else b"\x00")
    except (ValueError,RuntimeError,OSError):pass
    finally:
     pcm=text=None
 finally:
  address.unlink(missing_ok=True)
