"""Pinned offline decoder for mono 16 kHz s16le. No reference text or fixture IDs."""

from pathlib import Path
import hashlib
import sys
import numpy as np
import torch
from transformers import (
    WhisperProcessor,
    WhisperForConditionalGeneration,
    WhisperConfig,
    GenerationConfig,
)

SHORT_CHECKPOINT = "9ecf779972d90ba49c06d968637d720dd632c55bbf19d441fb42bf17a411e794"
CHECKPOINT = "345ae4da62f9b3d59415adc60127b97c714f32e89e936602e85993674d08dcb1"
FRONTEND = "e37978b90ca9030d5170a5c07aadb050351a65bb"
p = (
    Path.home()
    / ".cache/huggingface/hub/models--openai--whisper-base/snapshots"
    / FRONTEND
)
WEIGHTS = Path.home() / ".cache/whisper/medium.pt"
MAX_BYTES = 25 * 32000
RATE = 0.90


# Local OpenAI checkpoint format -> equivalent Transformers parameter names.
# Only the tokenizer, audio processor and generation defaults use the shared
# multilingual frontend. All weights are loaded strictly from the selected local checkpoint.
def load_whisper(short):
    weights = WEIGHTS.with_name("small.pt") if short else WEIGHTS
    expected = SHORT_CHECKPOINT if short else CHECKPOINT
    with weights.open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != expected:
            raise ValueError("Unexpected local speech checkpoint")
    source = torch.load(weights, weights_only=True, map_location="cpu")
    dims = source["dims"]
    config = WhisperConfig.from_pretrained(str(p), local_files_only=True)
    config.d_model = dims["n_audio_state"]
    config.decoder_attention_heads = dims["n_text_head"]
    config.encoder_attention_heads = dims["n_audio_head"]
    config.decoder_layers = dims["n_text_layer"]
    config.encoder_layers = dims["n_audio_layer"]
    config.decoder_ffn_dim = config.encoder_ffn_dim = 4 * config.d_model
    config.num_hidden_layers = config.encoder_layers
    with torch.device("meta"):
        m = WhisperForConditionalGeneration(config)

    def rename(k):
        for a, b in [
            (".positional_embedding", ".embed_positions.weight"),
            (".token_embedding.", ".embed_tokens."),
            (".blocks.", ".layers."),
            (".mlp_ln.", ".final_layer_norm."),
            (".mlp.0.", ".fc1."),
            (".mlp.2.", ".fc2."),
            (".attn_ln.", ".self_attn_layer_norm."),
            (".cross_attn_ln.", ".encoder_attn_layer_norm."),
            (".cross_attn.", ".encoder_attn."),
            (".attn.", ".self_attn."),
            (".key.", ".k_proj."),
            (".query.", ".q_proj."),
            (".value.", ".v_proj."),
            (".out.", ".out_proj."),
            (".ln_post.", ".layer_norm."),
            (".ln.", ".layer_norm."),
        ]:
            k = k.replace(a, b)
        return "model." + k

    weights = {rename(k): v for k, v in source["model_state_dict"].items()}
    weights["proj_out.weight"] = weights["model.decoder.embed_tokens.weight"]
    m.load_state_dict(weights, strict=True, assign=True)
    m.generation_config = GenerationConfig.from_pretrained(p, local_files_only=True)
    return m.eval()


class Decoder:
    def __init__(self):
        if not torch.backends.mps.is_available():
            raise RuntimeError("This measured recipe requires Apple MPS")
        self.processor = WhisperProcessor.from_pretrained(p, local_files_only=True)
        self.models = {}

    @torch.inference_mode()
    def decode(self, pcm):
        if len(pcm) % 2 or not 3200 <= len(pcm) <= MAX_BYTES or not any(pcm):
            raise ValueError("Invalid speech clip")
        # Measure only the span above -40 dB relative to the clip peak.
        # The choice precedes decoding and ignores leading and trailing silence.
        pcm16 = np.frombuffer(pcm, dtype="<i2")
        level = np.abs(pcm16.astype("float32"))
        signal_indices = np.flatnonzero(level > level.max() * 0.01)
        span = signal_indices[-1] - signal_indices[0] + 1
        short = span < 16000
        if short not in self.models:
            self.models[short] = load_whisper(short).to("mps", dtype=torch.float16)
        samples = pcm16.astype("float32") / 32768
        # Count 10 ms frames above the same level from the first audible
        # sample. Leading silence and internal pauses cannot by themselves
        # move a short utterance into the native-speed group.
        active_frames = np.unique((signal_indices - signal_indices[0]) // 160).size
        signal = samples
        if active_frames < 200:
            signal = np.interp(
                np.arange(0, len(samples), RATE), np.arange(len(samples)), samples
            ).astype("float32")
        if short:
            # Give the short-reply decoder one second of quiet lead-in.
            signal = np.pad(signal, (16000, 0))
        batch = self.processor(
            [signal],
            sampling_rate=16000,
            return_tensors="pt",
            return_attention_mask=True,
        )
        ids = self.models[short].generate(
            batch.input_features.to("mps", dtype=torch.float16),
            attention_mask=batch.attention_mask.to("mps"),
            language="en",
            task="transcribe",
            num_beams=5,
            do_sample=False,
            max_new_tokens=64,
        )
        return self.processor.batch_decode(
            ids.cpu(), skip_special_tokens=True, clean_up_tokenization_spaces=False
        )[0].strip()


if __name__ == "__main__":
    if len(sys.argv) != 1:
        raise SystemExit("Send one raw clip on stdin.")
    pcm = sys.stdin.buffer.read(MAX_BYTES + 1)
    print(Decoder().decode(pcm))
