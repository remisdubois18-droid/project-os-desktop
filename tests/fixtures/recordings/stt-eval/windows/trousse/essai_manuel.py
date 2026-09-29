"""
Chantier M, mission 3 — court relevé manuel du propriétaire : une transcription tourne en continu pendant 5 minutes
pendant qu'il travaille normalement (traitement de texte, messagerie, navigateur, Project OS), puis il note la gêne
ressentie. Complète la sonde de réactivité, qui est reproductible mais ne remplace pas le ressenti.

Usage : python essai_manuel.py [--candidat parakeet-v3] [--fils N] [--basse] [--minutes 5]
"""
import argparse
import time

import mesurer
from commun import TRAVAIL, candidats, dire, ecrire_json, maintenant, question


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--candidat", default="parakeet-v3", choices=list(candidats()))
    ap.add_argument("--fils", type=int, default=4)
    ap.add_argument("--basse", action="store_true", help="priorité basse")
    ap.add_argument("--minutes", type=float, default=5)
    a = ap.parse_args()
    c = candidats()[a.candidat]
    ex = mesurer.preparer_extraits()
    segs = {s["id"]: s for s in ex["segments"]}
    lot = [segs[s] for it in ex["items"] if it["cond"] in ("long", "reunion-reelle", "reunion-sans-reference") for s in it["segments"]]
    config = "essai-manuel"
    dire(f"Transcription continue pendant {a.minutes:g} min avec {c['libelle']} ({a.fils} fils, priorité {'basse' if a.basse else 'normale'}).")
    dire("Travaillez normalement pendant ce temps : saisie de texte, messagerie, navigateur, Project OS.")
    fin = time.time() + a.minutes * 60
    n = 0
    while time.time() < fin:
        n += 1
        mesurer.executer(c, a.fils, a.basse, lot, f"manuel-{n}", config, False)
    notes = {"0": "aucune gêne", "1": "légère", "2": "gênante", "3": "inutilisable"}
    res = {
        "candidat": a.candidat,
        "fils": a.fils,
        "priorite": "basse" if a.basse else "normale",
        "minutes": a.minutes,
        "date": maintenant(),
        "gene": {
            k: int(question(f"Gêne ressentie : {lib}", notes | ({"4": "non ouvert"} if k == "project_os" else {})))
            for k, lib in (("saisie", "saisie de texte"), ("fenetres", "changement de fenêtre"), ("navigateur", "navigateur, messagerie"), ("project_os", "Project OS"))
        },
        "transcriptions_completes": n,
    }
    sortie = TRAVAIL / "resultats" / f"manuel-{a.candidat}-{time.strftime('%Y%m%d-%H%M')}.json"
    ecrire_json(sortie, res)
    dire(f"Relevé enregistré : {sortie}")


if __name__ == "__main__":
    main()
