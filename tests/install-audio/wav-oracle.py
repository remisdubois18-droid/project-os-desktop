"""Independent PCM witness for generated synthetic audio only (standard library)."""
import hashlib
import json
import math
from pathlib import Path
import struct
import sys
import wave


def observe(wav_path: Path, expectation_path: Path) -> dict:
    data = wav_path.read_bytes()
    assert len(data) <= 2_000_000, 'TEST_CORPUS_TOO_LARGE'
    expected = json.loads(expectation_path.read_text(encoding='utf-8'))
    samples = expected['samples']
    rate = expected['rate']
    assert isinstance(rate, int) and 1 <= rate <= 192000
    assert isinstance(samples, list) and len(samples) <= 100000
    assert all(isinstance(x, (int, float)) and math.isfinite(x) for x in samples)
    before = hashlib.sha256(data).hexdigest()
    with wave.open(str(wav_path), 'rb') as audio:
        assert audio.getnchannels() == 1, 'CHANNELS'
        assert audio.getsampwidth() == 2, 'SAMPLE_WIDTH'
        assert audio.getframerate() == rate, 'SAMPLE_RATE'
        assert audio.getnframes() == len(samples), 'FRAME_COUNT'
        assert audio.getcomptype() == 'NONE', 'COMPRESSION'
        payload = audio.readframes(len(samples) + 1)
        assert len(payload) == 2 * len(samples), 'TRUNCATED_OR_EXTRA_PCM'
        assert audio.readframes(1) == b'', 'EXTRA_PCM'
    decoded = list(struct.unpack('<' + 'h' * len(samples), payload))
    if 'exact' in expected:
        assert decoded == expected['exact'], 'EXACT_ANCHORS'
    largest_error = 0.0
    for original, pcm in zip(samples, decoded):
        target = min(1.0, max(-1.0, original))
        back = pcm / (32768.0 if target < 0 else 32767.0)
        error = abs(back - target)
        largest_error = max(largest_error, error)
        assert error <= 1 / 32767 + 1e-12, 'QUANTIZATION_ERROR'
    assert hashlib.sha256(wav_path.read_bytes()).hexdigest() == before, 'SOURCE_MUTATED'
    return {'schema': 'project-os-synthetic-wav-witness/1', 'rate': rate,
            'samples': len(samples), 'durationSeconds': len(samples) / rate,
            'sha256': before, 'maxQuantizationError': largest_error,
            'reader': 'python-wave', 'microphoneTested': False,
            'capturePermissionsTested': False, 'transcriptionTested': False}


if __name__ == '__main__':
    try:
        if len(sys.argv) != 3:
            raise ValueError('ARGUMENTS')
        print(json.dumps(observe(Path(sys.argv[1]), Path(sys.argv[2])), sort_keys=True))
    except Exception:
        # Deliberately omit paths and unbounded exception details.
        print('SYNTHETIC_WAV_OBSERVATION_FAILED', file=sys.stderr)
        sys.exit(1)
