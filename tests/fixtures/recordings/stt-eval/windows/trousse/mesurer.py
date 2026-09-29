"""
Chantier M, mission 3 — mesure hors ligne des candidats (protocole unique de la fiche M, section « Protocole de
l'évaluation Windows »).

1. Questions sur la configuration (tel quel, limité à 8 Go…), relevé du poste, contrôle que le réseau est coupé.
2. Extraits : corpus de synthèse (continuité Linux), extraits Common Voice, enregistrements du propriétaire
   (`enregistrements/`, référence `.txt` du même nom), 30 s de silence et 30 s de bruit ; les enregistrements longs
   sont découpés une fois par la détection de parole Silero (mêmes réglages que l'évaluation Linux), le même découpage
   servant à tous les candidats.
3. Passe A (qualité, vitesse, mémoire, processeur) : chaque candidat, chaque passage, un processus séparé, priorité
   normale, `--fils` fils.
4. Passe B (usage simultané) : sonde de réactivité au repos, puis pendant la transcription d'un sous-ensemble, avec
   plusieurs réglages (fils, priorité basse).
5. Tailles (même méthode que la mesure Linux : fichiers livrés, installés et compressés LZMA `xz -6`), qualité,
   résultats : `travail/resultats/` (chiffres et description du poste seulement).

Reprise : une exécution déjà mesurée n'est pas refaite (supprimer `travail/mesures/<configuration>/` pour tout refaire).

Usage : python mesurer.py [--config tel-quel|8go|vm|autre] [--candidats a,b] [--passages 2] [--fils N] [--rapide]
        [--sans-questions] [--reseau-autorise]
"""
import argparse
import glob
import hashlib
import json
import lzma
import os
import re
import shutil
import socket
import statistics
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import soundfile as sf

import poste
import qualite
import run_model
import surveillance
from commun import ENREGISTREMENTS, SR, TRAVAIL, TROUSSE, WINDOWS, candidats, dire, ecrire_json, lire_json, maintenant, question, sources

SEGMENTS = TRAVAIL / "segments"
TEXTES = TRAVAIL / "textes"  # textes produits : restent sur le poste, jamais dans les résultats
FORMATS = (".wav", ".flac", ".ogg", ".mp3")
LOT_WHISPER = 1000
CODES = {
    0xC0000135: "bibliothèque introuvable (runtime Visual C++ absent ?)",
    0xC000001D: "instruction processeur non prise en charge",
    0xC0000005: "violation d'accès",
    0xC0000409: "arrêt de sécurité du programme",
    0xC0000017: "mémoire insuffisante",
}
RTF_SUPPOSE = {"sherpa-onnx": 0.25, "whisper.cpp": 1.0, "vosk": 0.5}  # pour l'estimation de durée seulement


# ---------------------------------------------------------------------------------------------------------------------
# Réseau


def reseau_coupe() -> bool:
    for hote, port in (("1.1.1.1", 443), ("8.8.8.8", 53), ("9.9.9.9", 443)):
        try:
            socket.create_connection((hote, port), timeout=3).close()
            return False
        except OSError:
            pass
    return True


# ---------------------------------------------------------------------------------------------------------------------
# Extraits


def ecrire_segment(nom: str, x: np.ndarray) -> dict:
    p = SEGMENTS / f"{nom}.wav"
    sf.write(p, x, SR, subtype="PCM_16")
    return {"id": nom, "path": str(p), "seconds": round(len(x) / SR, 3)}


def preparer_extraits() -> dict:
    manif = SEGMENTS / "segments.json"
    signature = sorted((p.name, p.stat().st_size) for p in ENREGISTREMENTS.glob("*") if p.is_file()) if ENREGISTREMENTS.exists() else []
    ancien = lire_json(manif)
    if ancien and ancien.get("signature") == [list(s) for s in signature]:
        return ancien
    dire("Préparation des extraits (découpage par la détection de parole, une seule fois)…")
    shutil.rmtree(SEGMENTS, ignore_errors=True)
    SEGMENTS.mkdir(parents=True)
    segs, items = [], []
    n = 0
    modeles = TRAVAIL / "modeles"
    corpus = lire_json(TRAVAIL / "corpus" / "manifest.json", {"items": []})
    h = hashlib.sha256()
    synth_s = 0.0

    def ajouter(item_id, cond, ref, x, long):
        nonlocal n
        ids = []
        morceaux = list(run_model.vad_segments(x, modeles)) if long else [x]
        for m in morceaux:
            n += 1
            s = ecrire_segment(f"c{n:05d}", m)
            segs.append(s)
            ids.append(s["id"])
        items.append({"id": item_id, "cond": cond, "ref": ref, "segments": ids, "seconds": round(len(x) / SR, 3)})

    for it in corpus["items"]:
        if it["cond"] != "reel-common-voice":
            h.update(it["id"].encode() + b"\0" + hashlib.sha256(Path(it["path"]).read_bytes()).digest())
            synth_s += it["seconds"]
        ajouter(it["id"], it["cond"], it["ref"], run_model.load(it["path"]), it["cond"] == "long")
    rng = np.random.default_rng(20260929)
    ajouter("silence-30s", "silence", "", np.zeros(30 * SR, dtype=np.float32), False)
    ajouter("bruit-30s", "bruit-seul", "", (rng.standard_normal(30 * SR) * 10 ** (-45 / 20)).astype(np.float32), False)
    k = 0
    for p in sorted(ENREGISTREMENTS.glob("*")) if ENREGISTREMENTS.exists() else []:
        if p.suffix.lower() not in FORMATS:
            continue
        k += 1
        try:
            x = run_model.load(str(p))
        except Exception as e:  # format non lu par libsndfile
            dire(f"  enregistrement {k} illisible ({type(e).__name__}) : ignoré ; voir le mode d'emploi (formats).")
            continue
        ref_p = p.with_suffix(".txt")
        ref = ref_p.read_text(encoding="utf-8-sig") if ref_p.exists() else None
        ajouter(f"enregistrement-{k}", "reunion-reelle" if ref is not None else "reunion-sans-reference", ref, x, True)
        dire(f"  enregistrement {k} : {len(x) / SR / 60:.1f} min, {'avec' if ref is not None else 'sans'} référence")
    lin = sources()["corpus_linux"]
    data = {
        "signature": [list(s) for s in signature],
        "segments": segs,
        "items": items,
        "corpus": {
            "empreinte": h.hexdigest(),
            "identique_linux": h.hexdigest() == lin["empreinte"],
            "secondes_synthese": round(synth_s, 1),
            "ecart_duree_linux_s": round(synth_s - lin["secondes"], 1),
        },
    }
    ecrire_json(manif, data)
    return data


# ---------------------------------------------------------------------------------------------------------------------
# Exécutions


def whisper_cli() -> Path:
    if os.environ.get("WHISPER_CLI"):
        return Path(os.environ["WHISPER_CLI"])
    return TRAVAIL / "moteurs" / "whispercpp" / "Release" / ("whisper-cli.exe" if WINDOWS else "whisper-cli")


def executer(c: dict, fils: int, basse: bool, segs: list[dict], cle: str, config: str, avec_sonde: bool) -> dict:
    journaux = TRAVAIL / "journaux" / config
    journaux.mkdir(parents=True, exist_ok=True)
    audio = sum(s["seconds"] for s in segs)
    sonde = None
    if avec_sonde:
        arret = TRAVAIL / "sonde.stop"
        arret.unlink(missing_ok=True)
        sortie_sonde = journaux / f"{cle}.sonde.json"
        sonde = subprocess.Popen([sys.executable, str(TROUSSE / "sonde.py"), str(sortie_sonde), str(arret)], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(3)
    mesures, hyps, chargement, calcul, erreurs, cpu_info = [], {}, 0.0, 0.0, [], None
    if c["moteur"] == "whisper.cpp":
        modele = Path(os.environ.get("WHISPER_MODELE") or TRAVAIL / c["modele"])
        for i in range(0, len(segs), LOT_WHISPER):
            lot = segs[i : i + LOT_WHISPER]
            cmd = [str(whisper_cli()), "-m", str(modele), "-l", "fr", "-t", str(fils), "-otxt"]
            for s in lot:
                cmd += ["-f", Path(s["path"]).name]
            log = journaux / f"{cle}.{i}.log"
            with open(log, "w", encoding="utf-8", errors="replace") as err:
                p = surveillance.lancer(cmd, cwd=SEGMENTS, stderr=err, priorite_basse=basse)
                mesures.append(surveillance.surveiller(p))
            txt = log.read_text(encoding="utf-8", errors="replace")
            m_load = re.search(r"load time =\s*([\d.]+) ms", txt)
            m_tot = re.search(r"total time =\s*([\d.]+) ms", txt)
            m_cpu = re.search(r"CPU : ([^\n]*)", txt)
            cpu_info = m_cpu.group(1).strip(" |") if m_cpu else cpu_info
            if m_load and m_tot:
                chargement += float(m_load.group(1)) / 1000
                calcul += (float(m_tot.group(1)) - float(m_load.group(1))) / 1000
            for s in lot:
                for f in (SEGMENTS / (Path(s["path"]).name + ".txt"), SEGMENTS / (Path(s["path"]).stem + ".txt")):
                    if f.exists():
                        hyps[s["id"]] = " ".join(f.read_text(encoding="utf-8", errors="replace").split())
                        f.unlink()
                        break
            # Le journal de whisper.cpp peut contenir du texte transcrit : seules les lignes techniques sont gardées.
            log.write_text("\n".join(l for l in txt.splitlines() if l.startswith(("whisper_", "system_info", "main:", "error", "ggml", "load_backend"))), encoding="utf-8")
    else:
        extraits = journaux / f"{cle}.extraits.json"
        extraits.write_text(json.dumps(segs), encoding="utf-8")
        sortie = TEXTES / config / f"{cle}.moteur.json"
        sortie.unlink(missing_ok=True)
        with open(journaux / f"{cle}.log", "w", encoding="utf-8", errors="replace") as err:
            p = surveillance.lancer([sys.executable, str(TROUSSE / "moteur.py"), c["id"], str(fils), str(extraits), str(sortie)], stderr=err, priorite_basse=basse)
            mesures.append(surveillance.surveiller(p))
        r = lire_json(sortie)
        if r:
            chargement, calcul, hyps = r["chargement_s"], r["calcul_s"], r["hyps"]
            sortie.unlink()
    if sonde is not None:
        (TRAVAIL / "sonde.stop").write_text("")
        sonde.wait(timeout=60)
    for m in mesures:
        if m["code_sortie"] not in (0, None):
            code = m["code_sortie"] & 0xFFFFFFFF
            erreurs.append(f"code de sortie 0x{code:08X}" + (f" : {CODES[code]}" if code in CODES else ""))
    if len(hyps) < len(segs):
        erreurs.append(f"{len(segs) - len(hyps)} extrait(s) sans texte produit")
    duree = sum(m["duree_s"] for m in mesures)
    res = {
        "candidat": c["id"],
        "fils": fils,
        "priorite": "basse" if basse else "normale",
        "audio_s": round(audio, 1),
        "chargement_s": round(chargement, 2),
        "calcul_s": round(calcul, 1),
        "facteur_temps_reel": round(calcul / audio, 3) if audio and calcul else None,
        "duree_processus_s": round(duree, 1),
        "minutes_pour_1h_audio": round(duree / audio * 60, 1) if audio else None,
        "cpu_moyen_pct": round(sum(m["cpu_s"] for m in mesures) / max(duree, 1e-9) / mesures[0]["processeurs_logiques"] * 100, 1) if mesures else None,
        "cpu_pointe_pct": max((m["cpu_pointe_pct"] for m in mesures), default=None),
        "memoire_pic_travail_mo": max((m["memoire_pic_travail_mo"] for m in mesures), default=None),
        "memoire_pic_engagee_mo": max((m["memoire_pic_engagee_mo"] or 0 for m in mesures), default=None) if WINDOWS else None,
        "memoire_dispo_min_mo": min((m["memoire_dispo_min_mo"] for m in mesures), default=None),
        "reseau": {
            "connexions_tcp": sum(m["reseau"]["connexions_tcp"] for m in mesures),
            "ecoutes_tcp": sum(m["reseau"]["ecoutes_tcp"] for m in mesures),
            "sockets_udp": sum(m["reseau"]["sockets_udp"] for m in mesures),
            "distants": sorted({d for m in mesures for d in m["reseau"]["distants"]}),
        },
        "instructions_whispercpp": cpu_info,
        "erreurs": erreurs,
        "date": maintenant(),
    }
    if sonde is not None:
        res["sonde"] = lire_json(journaux / f"{cle}.sonde.json")
    ecrire_json(TEXTES / config / f"{cle}.json", {"hyps": hyps})
    return res


def sonde_repos(config: str, rep: int, duree: int) -> dict:
    journaux = TRAVAIL / "journaux" / config
    journaux.mkdir(parents=True, exist_ok=True)
    sortie = journaux / f"sonde-repos-r{rep}.json"
    subprocess.run([sys.executable, str(TROUSSE / "sonde.py"), str(sortie), str(TRAVAIL / "jamais.stop"), str(duree)], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return lire_json(sortie)


# ---------------------------------------------------------------------------------------------------------------------
# Tailles (même méthode que la mesure Linux : fichiers livrés, installés et compressés LZMA preset 6)


def taille(chemins: list[str]) -> dict:
    fichiers = []
    for motif in chemins:
        for p in sorted(glob.glob(str(TRAVAIL / motif))):
            q = Path(p)
            fichiers += sorted(f for f in q.rglob("*") if f.is_file()) if q.is_dir() else [q]
    if not fichiers:
        return {"installee_mo": None, "compressee_mo": None, "fichiers": 0}
    comp = lzma.LZMACompressor(preset=6)
    n = 0
    for f in fichiers:
        with open(f, "rb") as h:
            for bloc in iter(lambda: h.read(1 << 22), b""):
                n += len(comp.compress(bloc))
    n += len(comp.flush())
    return {"installee_mo": round(sum(f.stat().st_size for f in fichiers) / 1e6, 1), "compressee_mo": round(n / 1e6, 1), "fichiers": len(fichiers)}


def tailles(choisis: list[str]) -> dict:
    cache = lire_json(TRAVAIL / "tailles.json", {})
    for cid in choisis:
        c = candidats()[cid]
        if cid not in cache:
            dire(f"  taille ajoutée à l'installateur : {cid} (compression, quelques minutes)")
            cache[cid] = {"modele": taille(c["produit_modele"]), "moteur": taille(c["produit_moteur"])}
            ecrire_json(TRAVAIL / "tailles.json", cache)
    return {cid: cache[cid] for cid in choisis}


# ---------------------------------------------------------------------------------------------------------------------
# Synthèse


def resume(runs: list[dict], cles: list[str]) -> dict:
    """Médiane, minimum et maximum des passages pour chaque mesure chiffrée."""
    out = {"passages": len(runs)}
    for k in cles:
        v = [r[k] for r in runs if r.get(k) is not None]
        if v:
            out[k] = {"mediane": round(statistics.median(v), 3), "min": min(v), "max": max(v)}
    return out


def qualite_de(items: list[dict], hyps: dict) -> dict:
    par_cond: dict[str, list] = {}
    for it in items:
        if it["cond"] == "reunion-sans-reference":
            continue
        hyp = " ".join(hyps.get(s, "") for s in it["segments"])
        par_cond.setdefault(it["cond"], []).append((it, hyp))
    out = {}
    for cond, paires in par_cond.items():
        if cond in ("silence", "bruit-seul"):
            out[cond] = {"mots_inventes": sum(qualite.mots_inventes(h) for _, h in paires), "secondes": sum(it["seconds"] for it, _ in paires)}
            continue
        long = cond in ("long", "reunion-reelle")
        out[cond] = qualite.evaluer([(it["ref"], h) for it, h in paires], long=long)
        if cond == "reunion-reelle":
            out[cond]["par_enregistrement"] = {it["id"]: qualite.evaluer([(it["ref"], h)], long=True) for it, h in paires}
    return out


def verifier_sans_texte(res: dict, items: list[dict], textes: list[dict]) -> None:
    """Garde-fou R-31 : aucun texte de référence ni texte produit (phrase de plus de 3 mots) dans les résultats."""
    s = json.dumps(res, ensure_ascii=False).lower()
    morceaux = set()
    for t in [it["ref"] for it in items if it.get("ref")] + [h for d in textes for h in d.values()]:
        mots = t.lower().split()
        for i in range(0, max(len(mots) - 3, 0), 7):
            morceaux.add(" ".join(mots[i : i + 4]))
    fuite = [m for m in morceaux if m in s]
    if fuite:
        raise RuntimeError("garde-fou : du texte transcrit apparaîtrait dans les résultats ; rien n'est écrit.")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", choices=["tel-quel", "8go", "vm", "autre"])
    ap.add_argument("--candidats", default=",".join(candidats()))
    ap.add_argument("--passages", type=int, default=2)
    ap.add_argument("--fils", type=int)
    ap.add_argument("--rapide", action="store_true", help="un passage, sous-ensemble du corpus (essai de la trousse)")
    ap.add_argument("--sans-questions", action="store_true")
    ap.add_argument("--reseau-autorise", action="store_true", help="essai seulement : la preuve hors ligne manquera")
    a = ap.parse_args()
    choisis = [c for c in a.candidats.split(",") if c]
    prep = lire_json(TRAVAIL / "preparation.json", {})
    manquants = [cid for cid in choisis if not all(prep.get(b, {}).get("pret") for b in candidats()[cid]["besoins"])]
    if manquants and not os.environ.get("TROUSSE_ESSAI"):
        dire(f"Candidats non préparés (lancer d'abord « 1-preparer ») : {', '.join(manquants)} ; ils sont ignorés.")
        choisis = [c for c in choisis if c not in manquants]
    if not choisis:
        raise SystemExit("Aucun candidat préparé.")

    reponses = {"configuration": a.config or "autre"}
    if not a.sans_questions:
        reponses["configuration"] = {"1": "tel-quel", "2": "8go", "3": "vm", "4": "autre"}[
            question("Configuration mesurée", {"1": "poste tel quel", "2": "poste limité à 8 Go", "3": "machine virtuelle", "4": "autre"}, "1")
        ] if not a.config else a.config
        reponses["bureautique_ouverte"] = question("Applications bureautiques ordinaires ouvertes pendant la mesure", {"o": "oui", "n": "non"}) == "o"
        reponses["project_os_ouvert"] = question("Project OS ouvert", {"o": "oui", "n": "non"}) == "o"
        reponses["mode_alimentation"] = {"1": "économie / efficacité", "2": "équilibré", "3": "performances", "4": "inconnu"}[
            question("Mode d'alimentation de Windows", {"1": "économie ou efficacité", "2": "équilibré", "3": "performances optimales", "4": "je ne sais pas"}, "4")
        ]
    config = reponses["configuration"]
    coupe = reseau_coupe()
    if not coupe and not a.reseau_autorise:
        dire("Le réseau semble actif. Coupez-le (Wi-Fi désactivé, câble débranché), puis relancez ; « --reseau-autorise » pour un simple essai.")
        sys.exit(2)
    dire(f"Réseau : {'coupé' if coupe else 'ACTIF (essai : la preuve hors ligne manque)'}")
    desc = poste.decrire()
    ex = preparer_extraits()
    items, segs = ex["items"], {s["id"]: s for s in ex["segments"]}
    if a.rapide:
        garder = {"long", "reel-common-voice", "silence", "bruit-seul", "reunion-reelle", "reunion-sans-reference"}
        items = [it for it in items if it["cond"] in garder or it["id"].endswith(("-00", "-00-bruit", "-01", "-01-bruit"))]
    passages = 1 if a.rapide else max(2, a.passages)
    seg_a = [segs[s] for it in items for s in it["segments"]]
    seg_b = [segs[s] for it in items if it["cond"] == "long" for s in it["segments"]]
    reel = [it for it in items if it["cond"].startswith("reunion")]
    cumul = 0.0
    for it in reel[:1]:
        for s in it["segments"]:
            if cumul >= 300:
                break
            seg_b.append(segs[s])
            cumul += segs[s]["seconds"]
    coeurs = desc["processeur"].get("coeurs") or os.cpu_count() or 1
    fils = a.fils or min(4, coeurs)
    audio_a = sum(s["seconds"] for s in seg_a)
    audio_b = sum(s["seconds"] for s in seg_b)
    est = sum(RTF_SUPPOSE[candidats()[c]["moteur"]] * (audio_a + 3 * audio_b) * passages for c in choisis) / 60 + passages
    dire(f"Audio : passe A {audio_a / 60:.0f} min, passe B {audio_b / 60:.0f} min par réglage ; durée estimée : environ {est / 60:.1f} h (se reprend si interrompue).")
    dossier = TRAVAIL / "mesures" / config
    dossier.mkdir(parents=True, exist_ok=True)

    def faire(cle, fn):
        p = dossier / f"{cle}.json"
        r = lire_json(p)
        if r is None:
            r = fn()
            ecrire_json(p, r)
        return r

    for rep in range(1, passages + 1):
        dire(f"Sonde au repos (passage {rep}, 60 s) — ne touchez à rien.")
        faire(f"sonde-repos-r{rep}", lambda: sonde_repos(config, rep, 60))
    for cid in choisis:
        c = candidats()[cid]
        reglages_b = [(fils, False), (fils, True), (2, True)] if c["fils_reglables"] else [(1, False), (1, True)]
        if c["fils_reglables"] and coeurs > fils:
            reglages_b.append((coeurs, False))
        f_a = fils if c["fils_reglables"] else 1
        for rep in range(1, passages + 1):
            dire(f"{c['libelle']} : passe A, passage {rep}/{passages}")
            r = faire(f"{cid}-A-f{f_a}-normale-r{rep}", lambda: executer(c, f_a, False, seg_a, f"{cid}-A-f{f_a}-normale-r{rep}", config, False))
            dire(f"  facteur temps réel {r['facteur_temps_reel']} ; mémoire max {r['memoire_pic_travail_mo']} Mo ; processeur moyen {r['cpu_moyen_pct']} %" + (f" ; ERREUR : {'; '.join(r['erreurs'])}" if r["erreurs"] else ""))
            if r["erreurs"] and not r["facteur_temps_reel"]:
                break
            for f_b, basse in reglages_b:
                cle = f"{cid}-B-f{f_b}-{'basse' if basse else 'normale'}-r{rep}"
                dire(f"{c['libelle']} : passe B ({f_b} fils, priorité {'basse' if basse else 'normale'}), passage {rep}")
                faire(cle, lambda: executer(c, f_b, basse, seg_b, cle, config, True))

    dire("Calcul des tailles et de la qualité…")
    res = {
        "trousse": {"sources_sha256": hashlib.sha256((TROUSSE.parent / "sources.json").read_bytes()).hexdigest(), "date": maintenant()},
        "configuration": reponses,
        "reseau_coupe_pendant_la_mesure": coupe,
        "poste": desc,
        "preparation": {k: {kk: v.get(kk) for kk in ("sha256", "controle", "licence_declaree", "fichiers_licence")} for k, v in prep.items() if isinstance(v, dict) and "sha256" in v},
        "corpus": ex["corpus"] | {"conditions": {cond: {"extraits": sum(1 for it in items if it["cond"] == cond), "minutes": round(sum(it["seconds"] for it in items if it["cond"] == cond) / 60, 1)} for cond in sorted({it["cond"] for it in items})}},
        "mode": "rapide (essai)" if a.rapide else "complet",
        "fils_passe_a": fils,
        "sonde_repos": [lire_json(dossier / f"sonde-repos-r{r}.json") for r in range(1, passages + 1)],
        "tailles": tailles(choisis),
        "candidats": {},
    }
    textes_lus = []
    for cid in choisis:
        runs_a = [lire_json(p) for p in sorted(dossier.glob(f"{cid}-A-*.json"))]
        runs_a = [r for r in runs_a if r]
        hyps = [lire_json(TEXTES / config / f"{p.stem}.json", {"hyps": {}})["hyps"] for p in sorted(dossier.glob(f"{cid}-A-*.json"))]
        textes_lus += hyps
        cles = ["facteur_temps_reel", "chargement_s", "duree_processus_s", "minutes_pour_1h_audio", "cpu_moyen_pct", "cpu_pointe_pct", "memoire_pic_travail_mo", "memoire_pic_engagee_mo", "memoire_dispo_min_mo"]
        b = {}
        for p in sorted(dossier.glob(f"{cid}-B-*.json")):
            r = lire_json(p)
            b.setdefault(f"{r['fils']} fils, priorité {r['priorite']}", []).append(r)
        res["candidats"][cid] = {
            "libelle": candidats()[cid]["libelle"],
            "passe_a": resume(runs_a, cles),
            "erreurs": sorted({e for r in runs_a for e in r["erreurs"]}),
            "reseau": runs_a[0]["reseau"] if runs_a else None,
            "instructions_whispercpp": next((r["instructions_whispercpp"] for r in runs_a if r.get("instructions_whispercpp")), None),
            "sorties_identiques_entre_passages": len({json.dumps(h, sort_keys=True) for h in hyps}) == 1 if len(hyps) > 1 else None,
            "qualite": qualite_de(items, hyps[0]) if hyps and hyps[0] else None,
            "passe_b": {k: resume(v, ["facteur_temps_reel", "cpu_moyen_pct", "memoire_pic_travail_mo"]) | {"sonde": [r.get("sonde") for r in v]} for k, v in b.items()},
        }
    verifier_sans_texte(res, items, textes_lus)
    sortie = TRAVAIL / "resultats" / f"resultats-{config}-{time.strftime('%Y%m%d-%H%M')}.json"
    ecrire_json(sortie, res)
    dire(f"Résultats (chiffres seulement) : {sortie}")
    dire("Relisez ce fichier avant de le transmettre ; il ne contient ni audio ni texte transcrit.")


if __name__ == "__main__":
    try:
        main()
    except RuntimeError as e:
        dire(f"ERREUR : {e}")
        sys.exit(1)
