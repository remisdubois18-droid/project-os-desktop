"""
Chantier M, mission 3 — construction du corpus d'évaluation des moteurs de transcription locale (hors dépôt).

Corpus « réunion » : phrases rédigées pour le projet (`corpus-reunion.txt`), lues par des voix de synthèse françaises
(Piper, publiées dans les versions de sherpa-onnx) ; conditions « propre » et « bruitée » (bruit blanc à 15 dB de
rapport signal sur bruit et réverbération courte simulée, graine fixe) ; enregistrement long (toutes les phrases d'une
voix, séparées par des silences) pour l'essai avec détection de parole. Extraits réels : `test_wavs` Common Voice FR
(CC0) fournis avec le modèle zipformer-fr. Aucun fichier produit n'entre dans le dépôt.

Usage : python build_corpus.py <dossier des voix> <dossier des modèles> <dossier de sortie>
"""
import json
import sys
from pathlib import Path

import numpy as np
import sherpa_onnx
import soundfile as sf

from reechantillonnage import reechantillonner

HERE = Path(__file__).resolve().parent
VOICES = [
    # (nom, dossier, identifiant de locuteur, licence du jeu de données de la voix)
    ("gilles", "vits-piper-fr_FR-gilles-low", 0, "CC0 (jeu de données) ; voix Piper"),
    ("siwis", "vits-piper-fr_FR-siwis-medium", 0, "CC-BY 4.0 (jeu de données SIWIS) ; voix Piper"),
    ("upmc-0", "vits-piper-fr_FR-upmc-medium", 0, "CC-BY-SA 4.0 (jeu de données UPMC) ; voix Piper"),
    ("upmc-1", "vits-piper-fr_FR-upmc-medium", 1, "CC-BY-SA 4.0 (jeu de données UPMC) ; voix Piper"),
]
NOISY_VOICES = {"gilles", "siwis"}
SR = 16000


def resample(x: np.ndarray, src: int, dst: int = SR) -> np.ndarray:
    # Rééchantillonnage filtré depuis la revue de la trousse Windows (TW-10) ; le corpus de la première mesure Linux
    # avait été rééchantillonné par interpolation linéaire, sans filtre anti-repliement.
    return reechantillonner(np.asarray(x, dtype=np.float32), src, dst)


def degrade(x: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """Réverbération courte (réponse exponentielle ~0,3 s) puis bruit blanc à 15 dB de RSB."""
    t = np.arange(int(0.3 * SR)) / SR
    ir = rng.standard_normal(len(t)) * np.exp(-t / 0.06)
    ir[0] = 1.0
    y = np.convolve(x, ir * 0.25)[: len(x)]
    y = y / (np.max(np.abs(y)) + 1e-9) * 0.8
    p = np.mean(y**2)
    noise = rng.standard_normal(len(y)) * np.sqrt(p / (10 ** (15 / 10)))
    return (y + noise).astype(np.float32)


def tts_for(voices_dir: Path, folder: str) -> sherpa_onnx.OfflineTts:
    d = voices_dir / folder
    onnx = next(d.glob("*.onnx"))
    cfg = sherpa_onnx.OfflineTtsConfig(
        model=sherpa_onnx.OfflineTtsModelConfig(
            vits=sherpa_onnx.OfflineTtsVitsModelConfig(model=str(onnx), tokens=str(d / "tokens.txt"), data_dir=str(d / "espeak-ng-data")),
            num_threads=4,
        )
    )
    return sherpa_onnx.OfflineTts(cfg)


def main() -> None:
    voices_dir, models_dir, out = (Path(a) for a in sys.argv[1:4])
    out.mkdir(parents=True, exist_ok=True)
    sentences = [s.strip() for s in (HERE / "corpus-reunion.txt").read_text(encoding="utf-8").splitlines() if s.strip()]
    rng = np.random.default_rng(20260929)
    items = []
    cache: dict[str, sherpa_onnx.OfflineTts] = {}
    for name, folder, sid, lic in VOICES:
        tts = cache.setdefault(folder, tts_for(voices_dir, folder))
        long_parts = []
        for i, text in enumerate(sentences):
            audio = tts.generate(text, sid=sid, speed=1.0)
            x = resample(np.array(audio.samples, dtype=np.float32), audio.sample_rate)
            p = out / f"{name}-{i:02d}.wav"
            sf.write(p, x, SR)
            items.append({"id": p.stem, "path": str(p), "ref": text, "voice": name, "cond": "synthese-propre", "seconds": len(x) / SR})
            if name in NOISY_VOICES:
                pn = out / f"{name}-{i:02d}-bruit.wav"
                sf.write(pn, degrade(x, rng), SR)
                items.append({"id": pn.stem, "path": str(pn), "ref": text, "voice": name, "cond": "synthese-bruitee", "seconds": len(x) / SR})
            if name == "siwis":
                long_parts += [x, np.zeros(int(0.8 * SR), dtype=np.float32)]
        if name == "siwis":
            x = np.concatenate(long_parts)
            p = out / "long-siwis.wav"
            sf.write(p, x, SR)
            items.append({"id": "long-siwis", "path": str(p), "ref": " ".join(sentences), "voice": name, "cond": "long", "seconds": len(x) / SR})
    trans = models_dir / "sherpa-onnx-streaming-zipformer-fr-2023-04-14" / "test_wavs" / "trans.txt"
    for line in trans.read_text(encoding="utf-8").splitlines():
        cid, ref = line.split("\t", 1) if "\t" in line else line.split(" ", 1)
        p = trans.parent / f"{cid}.wav"
        items.append({"id": cid, "path": str(p), "ref": ref, "voice": "common-voice", "cond": "reel-common-voice", "seconds": sf.info(p).duration})
    meta = {"voices": [{"name": n, "folder": f, "speaker": s, "licence": l} for n, f, s, l in VOICES], "items": items}
    (out / "manifest.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")
    by = {}
    for it in items:
        by.setdefault(it["cond"], [0, 0.0])
        by[it["cond"]][0] += 1
        by[it["cond"]][1] += it["seconds"]
    print(json.dumps({k: {"n": v[0], "secondes": round(v[1], 1)} for k, v in by.items()}, ensure_ascii=False))


if __name__ == "__main__":
    main()
