"""
Chantier M, mission 3 — court relevé manuel du propriétaire : une transcription tourne en continu pendant la durée
demandée (5 minutes par défaut) pendant qu'il travaille normalement (traitement de texte, messagerie, navigateur,
Project OS), puis il note la gêne ressentie. Complète la sonde de réactivité, reproductible mais sans le ressenti.

Le moteur reçoit assez d'extraits (répétés au besoin) et il est **arrêté à l'échéance** : la durée enregistrée est la
durée réelle (TW-7). Sans argument, le candidat et le réglage sont demandés (lanceur prêt à l'emploi).

Usage : python essai_manuel.py [--candidat parakeet-v3] [--fils N] [--basse] [--minutes 5]
"""
import argparse
import itertools
import time

import mesurer
from commun import EmpecherVeille, Verrou, candidats, dire, lire_json, maintenant, question

REGLAGES = {"1": (4, False, "4 fils, priorité normale"), "2": (4, True, "4 fils, priorité basse"), "3": (2, True, "2 fils, priorité basse")}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--candidat", choices=list(candidats()))
    ap.add_argument("--fils", type=int)
    ap.add_argument("--basse", action="store_true", help="priorité basse")
    ap.add_argument("--minutes", type=float, default=5)
    a = ap.parse_args()
    prep = lire_json(mesurer.TRAVAIL / "preparation.json", {})
    prets = [cid for cid, c in candidats().items() if all(prep.get(b, {}).get("pret") for b in c["besoins"])]
    cid = a.candidat
    if not cid:
        if not prets:
            raise SystemExit("Aucun candidat préparé : lancez d'abord « 1-preparer ».")
        choix = {str(i + 1): candidats()[p]["libelle"] for i, p in enumerate(prets)}
        cid = prets[int(question("Candidat", choix, "1")) - 1]
    c = candidats()[cid]
    fils, basse = a.fils, a.basse
    if fils is None:
        if c["fils_reglables"]:
            fils, basse, _ = REGLAGES[question("Réglage", {k: v[2] for k, v in REGLAGES.items()}, "1")]
        else:
            fils = 1
    ex = mesurer.preparer_extraits()
    segs = {s["id"]: s for s in ex["segments"]}
    base = [segs[s] for it in ex["items"] if it["cond"] in ("long", "reunion-reelle", "reunion-sans-reference") for s in it["segments"]]
    # Assez d'audio pour ne jamais manquer avant l'échéance (facteur temps réel de 0,02 au mieux), extraits répétés.
    besoin = a.minutes * 60 / 0.02
    lot, total = [], 0.0
    for s in itertools.cycle(base):
        if total >= besoin or len(lot) >= 20000:
            break
        lot.append(s)
        total += s["seconds"]
    dire(f"Transcription continue pendant {a.minutes:g} min avec {c['libelle']} ({fils} fils, priorité {'basse' if basse else 'normale'}).")
    dire("Travaillez normalement pendant ce temps : saisie de texte, messagerie, navigateur, Project OS.")
    reseau = mesurer.etat_reseau()  # relevé (le relevé manuel peut se faire réseau branché ; il est noté, TW2-4)
    debut = time.time()
    r = mesurer.executer(c, fils, basse, lot, "manuel", "essai-manuel", False, echeance=debut + a.minutes * 60)
    duree_reelle = time.time() - debut
    erreurs = [e for e in r["erreurs"] if "passage invalide" not in e] + ([f"mise en veille pendant le relevé ({r['veille_s']:.0f} s)"] if r["veille_s"] > mesurer.VEILLE_MAX_S else [])
    valide = not erreurs and r["audio_s"] > 0
    notes = {"0": "aucune gêne", "1": "légère", "2": "gênante", "3": "inutilisable"}
    if not valide:
        dire("Le relevé n'est pas valide : " + ("; ".join(erreurs) if erreurs else "aucun audio transcrit") + ". Aucune note n'est demandée ; corrigez puis recommencez.")
    res = {
        "candidat": cid,
        "fils": fils,
        "priorite": "basse" if basse else "normale",
        "minutes_demandees": a.minutes,
        "minutes_reelles": round(duree_reelle / 60, 2),
        "audio_transcrit_min": round(r["audio_s"] / 60, 1),
        "cpu_moyen_pct": r["cpu_moyen_pct"],
        "veille_s": r["veille_s"],
        "date": maintenant(),
        "valide": valide,
        "erreurs": erreurs,
        "reseau": reseau,
        # Échelle de 0 à 3 ; « non ouvert » pour Project OS s'il n'était pas ouvert (jamais un 4, TW2-9).
        "gene": {
            k: (lambda x: "non ouvert" if x == "4" else int(x))(question(f"Gêne ressentie : {lib}", notes | ({"4": "non ouvert"} if k == "project_os" else {})))
            for k, lib in (("saisie", "saisie de texte"), ("fenetres", "changement de fenêtre"), ("navigateur", "navigateur, messagerie"), ("project_os", "Project OS"))
        }
        if valide
        else None,
    }
    sortie = mesurer.ecrire_resultats(f"manuel-{cid}", res, mesurer.textes_sensibles(ex["items"], "essai-manuel"))
    dire(f"Relevé enregistré : {sortie}")


if __name__ == "__main__":
    with Verrou(), EmpecherVeille():  # une seule opération de la trousse à la fois (TW5-4)
        main()
