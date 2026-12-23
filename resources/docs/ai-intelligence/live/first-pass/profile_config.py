"""Pin the exact recognizer before importing it. No access to case text."""

from pathlib import Path
import sys
import hashlib

HERE = Path(__file__).resolve().parent


def select_decoder():
    if sys.argv[1:] not in ([], ["--whole-clip"]):
        raise SystemExit(
            "Use no argument for audible duration or --whole-clip for the earlier comparison."
        )
    earlier = bool(sys.argv[1:])
    root = HERE if earlier else HERE / "duration-guard"
    pin = (
        "fa567f3c12996f30f7049d3827a9b05da58117d952558b2781aab3ee63012a0e"
        if earlier
        else "140eb5d699fb3af241bb834589aaa642c5bcd7b18630b60213b6eb8903fa0a09"
    )
    source = root / "decoder.py"
    assert hashlib.sha256(source.read_bytes()).hexdigest() == pin
    sys.path.insert(0, str(root))
    from decoder import Decoder

    return source, pin, Decoder
