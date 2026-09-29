"""
Chantier M, mission 3 — sonde de réactivité : ce que ressentirait une application bureautique pendant la transcription.

Processus séparé, priorité normale (comme une application ouverte). Toutes les 100 ms environ : (1) une attente de
50 ms dont on mesure le retard au réveil (latence d'ordonnancement : saisie, défilement) ; (2) un petit calcul fixe
(~quelques ms au repos) dont on mesure la durée (ralentissement d'un traitement court). Les 2 premières secondes sont
ignorées. S'arrête quand le fichier d'arrêt apparaît (ou après la durée donnée) et écrit ses mesures (millisecondes).

Usage : python sonde.py <sortie.json> <fichier d'arrêt> [durée maximale en s]
"""
import statistics
import sys
import time
from pathlib import Path

from commun import ecrire_json

ATTENTE = 0.05
TRAVAIL_FIXE = 200_000


def quantile(v: list[float], q: float) -> float:
    s = sorted(v)
    return s[min(len(s) - 1, int(q * len(s)))] if s else 0.0


def main() -> None:
    sortie, arret = Path(sys.argv[1]), Path(sys.argv[2])
    duree_max = float(sys.argv[3]) if len(sys.argv) > 3 else 6 * 3600
    debut = time.perf_counter()
    retards, calculs = [], []
    while not arret.exists() and time.perf_counter() - debut < duree_max:
        t0 = time.perf_counter()
        time.sleep(ATTENTE)
        t1 = time.perf_counter()
        s = 0
        for i in range(TRAVAIL_FIXE):
            s += i
        t2 = time.perf_counter()
        if t0 - debut > 2.0:
            retards.append((t1 - t0 - ATTENTE) * 1000)
            calculs.append((t2 - t1) * 1000)
        time.sleep(max(0.0, 0.1 - (time.perf_counter() - t0)))
    res = {"n": len(retards), "duree_s": round(time.perf_counter() - debut, 1)}
    for nom, v in (("retard_reveil_ms", retards), ("calcul_court_ms", calculs)):
        res[nom] = {
            "mediane": round(statistics.median(v), 2) if v else None,
            "p95": round(quantile(v, 0.95), 2),
            "p99": round(quantile(v, 0.99), 2),
            "max": round(max(v), 2) if v else None,
        }
    ecrire_json(sortie, res)


if __name__ == "__main__":
    main()
