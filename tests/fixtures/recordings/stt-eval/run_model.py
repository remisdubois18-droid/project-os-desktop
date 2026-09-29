"""
Chantier M, mission 3 — mesure d'un moteur de transcription locale sur le corpus (un processus par modèle).

Mesure : temps de chargement, temps de décodage par extrait (facteur temps réel = temps de calcul / durée de l'audio),
mémoire résidente maximale du processus (ru_maxrss), texte produit. L'enregistrement long est découpé par la détection
de parole Silero (sherpa-onnx) puis décodé morceau par morceau, comme le ferait le produit.

Usage : python run_model.py <modèle> <fils> <dossier des modèles> <manifeste> <sortie.json> [--conds a,b]
"""
import json
import sys
import time
from pathlib import Path

import numpy as np
import sherpa_onnx
import soundfile as sf

from reechantillonnage import mono, reechantillonner

try:
    import resource  # POSIX seulement ; sous Windows, la trousse (`windows/`) mesure le processus depuis son parent
except ImportError:
    resource = None

SR = 16000


def whisper(models: Path, name: str, threads: int, int8: bool = True):
    d = models / f"sherpa-onnx-whisper-{name}"
    sfx = ".int8.onnx" if int8 else ".onnx"
    return sherpa_onnx.OfflineRecognizer.from_whisper(
        encoder=str(d / f"{name}-encoder{sfx}"), decoder=str(d / f"{name}-decoder{sfx}"), tokens=str(d / f"{name}-tokens.txt"), language="fr", task="transcribe", num_threads=threads
    )


def build(model: str, models: Path, threads: int):
    if model.startswith("whisper-"):
        name = model.removeprefix("whisper-")
        return ("offline", whisper(models, name.removesuffix("-fp32"), threads, int8=not name.endswith("-fp32")))
    if model == "parakeet-v3":
        d = models / "sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8"
        return ("offline", sherpa_onnx.OfflineRecognizer.from_transducer(
            encoder=str(d / "encoder.int8.onnx"), decoder=str(d / "decoder.int8.onnx"), joiner=str(d / "joiner.int8.onnx"), tokens=str(d / "tokens.txt"), model_type="nemo_transducer", num_threads=threads))
    if model == "canary-180m":
        d = models / "sherpa-onnx-nemo-canary-180m-flash-en-es-de-fr-int8"
        return ("offline", sherpa_onnx.OfflineRecognizer.from_nemo_canary(
            encoder=str(d / "encoder.int8.onnx"), decoder=str(d / "decoder.int8.onnx"), tokens=str(d / "tokens.txt"), src_lang="fr", tgt_lang="fr", num_threads=threads))
    if model == "zipformer-fr":
        d = models / "sherpa-onnx-streaming-zipformer-fr-2023-04-14"
        p = "epoch-29-avg-9-with-averaged-model.int8.onnx"
        return ("online", sherpa_onnx.OnlineRecognizer.from_transducer(
            tokens=str(d / "tokens.txt"), encoder=str(d / f"encoder-{p}"), decoder=str(d / f"decoder-{p}"), joiner=str(d / f"joiner-{p}"), num_threads=threads))
    raise SystemExit(f"modèle inconnu : {model}")


def load(path: str) -> np.ndarray:
    """Extrait court en 16 kHz mono. Rééchantillonnage filtré (`reechantillonnage.py`) depuis la revue de la trousse
    Windows (TW-10) ; la première mesure Linux utilisait une interpolation linéaire sans filtre."""
    x, sr = sf.read(path, dtype="float32", always_2d=True)
    return reechantillonner(mono(x), sr)


def decode(kind: str, rec, x: np.ndarray) -> str:
    if kind == "offline":
        s = rec.create_stream()
        s.accept_waveform(SR, x)
        rec.decode_stream(s)
        return s.result.text
    # Modèle en flux : 0,5 s de silence en tête (sinon le début est perdu, voire tout l'extrait quand la parole commence
    # au premier échantillon), 0,66 s en fin ; la détection de parole du produit fournit la même marge.
    s = rec.create_stream()
    s.accept_waveform(SR, np.zeros(int(0.5 * SR), dtype=np.float32))
    s.accept_waveform(SR, x)
    s.accept_waveform(SR, np.zeros(int(0.66 * SR), dtype=np.float32))
    s.input_finished()
    while rec.is_ready(s):
        rec.decode_stream(s)
    return rec.get_result(s)


def vad_segments(x: np.ndarray, models: Path):
    """Découpage par la détection de parole Silero (réglages uniques, repris par la trousse Windows)."""
    return vad_segments_flux([x], models)


def vad_segments_flux(blocs, models: Path):
    """Même découpage, sur des blocs 16 kHz lus en flux (mémoire bornée, trousse Windows TW-2)."""
    cfg = sherpa_onnx.VadModelConfig()
    cfg.silero_vad.model = str(models / "silero_vad.onnx")
    cfg.silero_vad.min_silence_duration = 0.4
    cfg.silero_vad.max_speech_duration = 20
    cfg.sample_rate = SR
    cfg.num_threads = 1
    vad = sherpa_onnx.VoiceActivityDetector(cfg, buffer_size_in_seconds=120)
    w = 512
    reste = np.zeros(0, dtype=np.float32)
    for bloc in blocs:
        x = np.concatenate([reste, np.asarray(bloc, dtype=np.float32)])
        fin = len(x) - len(x) % w
        for i in range(0, fin, w):
            vad.accept_waveform(x[i : i + w])
            while not vad.empty():
                yield np.array(vad.front.samples, dtype=np.float32)
                vad.pop()
        reste = x[fin:]
    if len(reste):
        vad.accept_waveform(reste)
    vad.flush()
    while not vad.empty():
        yield np.array(vad.front.samples, dtype=np.float32)
        vad.pop()


def decode_long(kind: str, rec, x: np.ndarray, models: Path, threads: int) -> str:
    return " ".join(decode(kind, rec, seg).strip() for seg in vad_segments(x, models))


def main() -> None:
    model, threads, models, manifest, out = sys.argv[1], int(sys.argv[2]), Path(sys.argv[3]), Path(sys.argv[4]), Path(sys.argv[5])
    conds = set(sys.argv[sys.argv.index("--conds") + 1].split(",")) if "--conds" in sys.argv else None
    items = [it for it in json.loads(manifest.read_text(encoding="utf-8"))["items"] if conds is None or it["cond"] in conds]
    rss0 = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    t0 = time.perf_counter()
    kind, rec = build(model, models, threads)
    load_s = time.perf_counter() - t0
    rss_loaded = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    results = []
    for it in items:
        x = load(it["path"])
        t = time.perf_counter()
        hyp = decode_long(kind, rec, x, models, threads) if it["cond"] == "long" else decode(kind, rec, x)
        results.append({**it, "hyp": hyp, "compute_s": time.perf_counter() - t})
    out.write_text(
        json.dumps(
            {
                "model": model,
                "threads": threads,
                "load_s": load_s,
                "rss_before_kb": rss0,
                "rss_after_load_kb": rss_loaded,
                "rss_peak_kb": resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
                "results": results,
            },
            ensure_ascii=False,
            indent=1,
        ),
        encoding="utf-8",
    )
    tot = sum(r["compute_s"] for r in results)
    dur = sum(r["seconds"] for r in results)
    print(f"{model} fils={threads} chargement={load_s:.1f}s audio={dur:.0f}s calcul={tot:.0f}s facteur={tot / max(dur, 1e-9):.3f} pic={resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024:.0f}Mo")


if __name__ == "__main__":
    main()
