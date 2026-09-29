"""
Chantier M, mission 3 — processus d'un moteur (sherpa-onnx ou Vosk) : charge le modèle, transcrit une liste d'extraits
16 kHz, écrit les textes produits et les temps dans un fichier local de `travail/` (jamais dans la console).

sherpa-onnx : mêmes fonctions de construction et de décodage que l'évaluation Linux (`run_model.py`).
Vosk : bibliothèque C officielle (`libvosk.dll`) appelée directement, comme le ferait une liaison du produit.

Usage : python moteur.py <candidat> <fils> <extraits.json> <sortie.json>
"""
import ctypes
import json
import os
import sys
import time
from pathlib import Path

import numpy as np

from commun import TRAVAIL, WINDOWS, candidats, ecrire_json, variable_essai


class Vosk:
    def __init__(self, dossier_modele: Path):
        lib_dir = TRAVAIL / "moteurs" / "vosk-win64-0.3.45"
        if WINDOWS:
            os.add_dll_directory(str(lib_dir))
            lib = ctypes.CDLL(str(lib_dir / "libvosk.dll"))
        else:  # essai Linux seulement : bibliothèque désignée par VOSK_LIB (ignorée sous Windows)
            lib = ctypes.CDLL(variable_essai("VOSK_LIB") or str(lib_dir / "libvosk.so"))
        lib.vosk_set_log_level.argtypes = [ctypes.c_int]
        lib.vosk_model_new.argtypes = [ctypes.c_char_p]
        lib.vosk_model_new.restype = ctypes.c_void_p
        lib.vosk_recognizer_new.argtypes = [ctypes.c_void_p, ctypes.c_float]
        lib.vosk_recognizer_new.restype = ctypes.c_void_p
        lib.vosk_recognizer_accept_waveform_s.argtypes = [ctypes.c_void_p, ctypes.POINTER(ctypes.c_short), ctypes.c_int]
        lib.vosk_recognizer_accept_waveform_s.restype = ctypes.c_int
        lib.vosk_recognizer_result.argtypes = [ctypes.c_void_p]
        lib.vosk_recognizer_result.restype = ctypes.c_char_p
        lib.vosk_recognizer_final_result.argtypes = [ctypes.c_void_p]
        lib.vosk_recognizer_final_result.restype = ctypes.c_char_p
        lib.vosk_recognizer_reset.argtypes = [ctypes.c_void_p]
        lib.vosk_set_log_level(-1)
        # Kaldi ouvre les fichiers avec des chemins « étroits » : codage ANSI sous Windows (d'où le conseil d'un dossier
        # sans accents).
        chemin = str(dossier_modele).encode("mbcs" if WINDOWS else "utf-8")
        self.model = lib.vosk_model_new(chemin)
        if not self.model:
            raise RuntimeError("modèle Vosk illisible")
        self.rec = lib.vosk_recognizer_new(self.model, 16000.0)
        self.lib = lib

    def decode(self, x: np.ndarray) -> str:
        pcm = np.clip(x * 32768.0, -32768, 32767).astype(np.int16)
        self.lib.vosk_recognizer_reset(self.rec)
        textes = []
        for i in range(0, len(pcm), 8000):
            bloc = np.ascontiguousarray(pcm[i : i + 8000])
            if self.lib.vosk_recognizer_accept_waveform_s(self.rec, bloc.ctypes.data_as(ctypes.POINTER(ctypes.c_short)), len(bloc)) == 1:
                textes.append(json.loads(self.lib.vosk_recognizer_result(self.rec).decode("utf-8")).get("text", ""))
        textes.append(json.loads(self.lib.vosk_recognizer_final_result(self.rec).decode("utf-8")).get("text", ""))
        return " ".join(t for t in textes if t)


def main() -> None:
    cid, fils, extraits, sortie = sys.argv[1], int(sys.argv[2]), Path(sys.argv[3]), Path(sys.argv[4])
    c = candidats()[cid]
    t0 = time.perf_counter()
    if c["moteur"] == "sherpa-onnx":
        import run_model

        kind, rec = run_model.build(c["modele"], TRAVAIL / "modeles", fils)
        decode = lambda x: run_model.decode(kind, rec, x)  # noqa: E731
    elif c["moteur"] == "vosk":
        v = Vosk(TRAVAIL / c["modele"])
        decode = v.decode
    else:
        raise SystemExit(f"moteur non pris en charge par ce processus : {c['moteur']}")
    chargement = time.perf_counter() - t0
    import soundfile as sf

    hyps, calcul = {}, 0.0
    derniere = time.perf_counter()
    for e in json.loads(extraits.read_text(encoding="utf-8")):
        x, sr = sf.read(e["path"], dtype="float32")
        assert sr == 16000 and x.ndim == 1, "extrait non conforme (16 kHz mono attendu)"
        t = time.perf_counter()
        hyps[e["id"]] = decode(x).strip()
        calcul += time.perf_counter() - t
        if time.perf_counter() - derniere > 20:  # état partiel (relevé manuel arrêté à l'échéance)
            ecrire_json(sortie, {"chargement_s": chargement, "calcul_s": calcul, "hyps": hyps})
            derniere = time.perf_counter()
    ecrire_json(sortie, {"chargement_s": chargement, "calcul_s": calcul, "hyps": hyps})


if __name__ == "__main__":
    main()
