"""
Chantier M, mission 3 — mesure hors ligne des candidats (protocole unique de la fiche M, section « Protocole de
l'évaluation Windows » ; corrections de la revue de la trousse, TW-1 à TW-19).

1. Contrôle que le réseau est coupé (avant les questions), questions sur la configuration, relevé du poste. La mise en
   veille est empêchée pendant toute la mesure (sans droits) ; une veille ou une suspension détectée invalide le passage.
2. Extraits : corpus de synthèse (continuité Linux), extraits Common Voice, enregistrements du propriétaire
   (`enregistrements/`, référence `.txt` du même nom), 30 s de silence et 30 s de bruit. Les enregistrements sont lus
   et rééchantillonnés en flux (mémoire bornée) puis découpés une fois par la détection de parole Silero ; le même
   découpage sert à tous les candidats. Tout ce qui est sensible va dans `travail/prive/`.
3. Passe A (qualité, vitesse, mémoire, processeur) et passe B (usage simultané : sonde de réactivité au repos puis
   pendant la transcription, plusieurs réglages), chaque moteur dans un processus séparé ; l'ordre des candidats
   s'inverse d'un passage à l'autre ; le réseau est recontrôlé avant chaque exécution.
4. Tailles, qualité, résultats : `travail/resultats/` (chiffres et description du poste seulement).

Reprise : une exécution déjà faite n'est réutilisée que si ses conditions sont identiques (extraits, mode, fils,
priorité, réseau coupé, version de `sources.json`) et si elle est valide ; sinon elle est refaite. Refaire un candidat :
`--refaire parakeet-v3`.

Usage : python mesurer.py [--config tel-quel|8go|vm|autre] [--candidats a,b] [--passages 2] [--fils N] [--rapide]
        [--refaire a,b] [--sans-questions] [--bureautique o|n] [--project-os o|n] [--alimentation 1-4]
        [--attendre-reseau-coupe MINUTES] [--reseau-autorise]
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
import ssl
import statistics
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

from commun import (
    CORPUS_PUBLIC,
    ENREGISTREMENTS,
    KIT,
    PRIVE,
    RESULTATS,
    SR,
    TRAVAIL,
    TROUSSE,
    WINDOWS,
    EmpecherVeille,
    Verrou,
    candidats,
    dire,
    ecrire_json,
    lire_json,
    lire_reference,
    maintenant,
    question,
    sources,
    variable_essai,
)

try:
    import numpy as np
    import soundfile as sf

    import poste
    import qualite
    import run_model
    import surveillance
    from reechantillonnage import blocs_16k
except (ImportError, OSError) as _e:  # bibliothèque absente ou bloquée par Windows (TW-6)
    dire(
        "ERREUR : une bibliothèque de mesure ne se charge pas "
        f"({type(_e).__name__}). Si le Contrôle intelligent des applications de Windows est activé, il bloque les "
        "bibliothèques non signées : voir le mode d'emploi (« Avant de commencer »). Sinon, relancez « 1-preparer »."
    )
    sys.exit(3)

SEGMENTS = PRIVE / "segments"
TEXTES = PRIVE / "textes"  # textes produits : restent sur le poste, jamais dans les résultats
JOURNAUX = PRIVE / "journaux"
FORMATS = (".wav", ".flac", ".ogg", ".mp3")
LOT_WHISPER = 1000
VEILLE_MAX_S = 5.0  # au-delà, le passage est invalide (TW-1)
CODES = {
    0xC0000135: "bibliothèque introuvable (runtime Visual C++ absent ?)",
    0xC000001D: "instruction processeur non prise en charge",
    0xC0000005: "violation d'accès",
    0xC0000409: "arrêt de sécurité du programme",
    0xC0000017: "mémoire insuffisante",
}
RTF_SUPPOSE = {"sherpa-onnx": 0.25, "whisper.cpp": 1.0, "vosk": 0.5}  # pour l'estimation de durée seulement
LIMITES = [
    "mémoire des candidats sherpa-onnx et Vosk : processus Python compris (environ 36 Mo) ; whisper.cpp : programme natif",
    "sonde de réactivité : processus séparé en priorité normale ; n'imite ni le fil d'interface ni la priorité donnée à l'application au premier plan",
    "incertitude des longs enregistrements : tirage de blocs d'un même enregistrement (intra-enregistrement)",
    "réseau : preuve par coupure contrôlée avant chaque exécution et par relevé des sockets des moteurs toutes les 0,25 s",
    "charge des autres processus pendant la passe B : la sonde de réactivité elle-même y compte (même biais pour tous les candidats)",
    "réseau : un mandataire décrit par un fichier de configuration automatique (PAC) n'est pas lu ; la route par défaut le couvre",
    "trou de surveillance (plus de 5 s entre deux relevés) : relevé à part, sans invalider l'exécution (pagination possible sous forte charge mémoire)",
]


# ---------------------------------------------------------------------------------------------------------------------
# Réseau (TW-5)


def _interface(adresse: str) -> str | None:
    """Nom de l'interface qui porte l'adresse locale (Windows, sans droits) : aide à couper la bonne connexion."""
    if not WINDOWS:
        return None
    try:
        r = subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive", "-Command", f"(Get-NetIPAddress -IPAddress '{adresse}' -ErrorAction SilentlyContinue).InterfaceAlias"],
            capture_output=True, text=True, timeout=20, stdin=subprocess.DEVNULL, creationflags=0x08000000,
        )
        return r.stdout.strip() or None
    except (OSError, subprocess.TimeoutExpired):
        return None


def etat_reseau() -> dict:
    """État du réseau (TW-5, TW2-1). **Présent** dès que l'un de ces essais réussit :
    - une route par défaut existe (connexion UDP locale vers 192.0.2.1, sans envoi) : décisif, car Wi-Fi coupé et câble
      débranché, Windows n'en a plus (une carte virtuelle ou un VPN peut en garder une : son nom est affiché) ;
    - une connexion TCP directe vers 1.1.1.1:443, 8.8.8.8:53 ou 9.9.9.9:443 aboutit ;
    - un mandataire configuré sur le poste (réglages fixes ; un fichier PAC n'est pas lu, la route par défaut le couvre)
      accepte une connexion TCP, ou répond quoi que ce soit (y compris 407 ou 403) ;
    - une requête HTTPS vers github.com obtient une réponse ou un certificat (même refusé)."""
    essais = {}
    locale = None
    for famille, cible_doc, nom in ((socket.AF_INET, "192.0.2.1", "route par défaut"), (socket.AF_INET6, "2001:db8::1", "route par défaut IPv6")):
        try:
            u = socket.socket(famille, socket.SOCK_DGRAM)
            u.connect((cible_doc, 9))  # adresse de documentation : aucune donnée envoyée, seule la route est cherchée
            locale = locale or u.getsockname()[0]
            u.close()
            essais[nom] = True
        except OSError:
            essais[nom] = False
    for hote, port in (("1.1.1.1", 443), ("8.8.8.8", 53), ("9.9.9.9", 443)):
        try:
            socket.create_connection((hote, port), timeout=3).close()
            essais[f"tcp {hote}:{port}"] = True
        except OSError:
            essais[f"tcp {hote}:{port}"] = False
    mandataires = urllib.request.getproxies()
    for schema in ("https", "http"):
        url = mandataires.get(schema)
        if not url:
            continue
        cible = urllib.parse.urlsplit(url if "://" in url else f"http://{url}")
        try:
            socket.create_connection((cible.hostname, cible.port or {"https": 443, "socks": 1080, "socks4": 1080, "socks5": 1080, "socks5h": 1080}.get(cible.scheme, 80)), timeout=3).close()
            essais[f"mandataire {schema} joignable"] = True
        except (OSError, TypeError, ValueError):  # réglage de port invalide : non joignable (TW3-2)
            essais[f"mandataire {schema} joignable"] = False
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler(mandataires))
        opener.open(urllib.request.Request("https://github.com", method="HEAD"), timeout=5).close()
        essais["https github.com"] = True
    except urllib.error.HTTPError:
        essais["https github.com"] = True  # une réponse HTTP, même d'erreur : le réseau passe
    except urllib.error.URLError as e:
        r = e.reason
        # Certificat refusé (mandataire qui inspecte le trafic) ou réponse du mandataire au CONNECT (« Tunnel connection
        # failed: 407 … ») : la connexion a abouti, le réseau passe.
        essais["https github.com"] = isinstance(r, ssl.SSLError) or "Tunnel connection failed" in str(r)
    except ssl.SSLError:
        essais["https github.com"] = True
    except OSError as e:
        essais["https github.com"] = "Tunnel connection failed" in str(e)
    return {"coupe": not any(essais.values()), "essais": essais, "interface": _interface(locale) if locale else None, "reussis": [k for k, v in essais.items() if v]}


# ---------------------------------------------------------------------------------------------------------------------
# Extraits


def ecrire_segment(nom: str, x: np.ndarray) -> dict:
    p = SEGMENTS / f"{nom}.wav"
    sf.write(p, x, SR, subtype="PCM_16")
    # Empreinte du contenu : une mesure n'est réutilisée que sur les mêmes extraits, au bit près (TW-3).
    return {"id": nom, "path": str(p), "seconds": round(len(x) / SR, 3), "sha": hashlib.sha256(p.read_bytes()).hexdigest()[:16]}


def signature_fichiers() -> list:
    return sorted([d.name, p.name, p.stat().st_size, int(p.stat().st_mtime)] for d in (ENREGISTREMENTS, CORPUS_PUBLIC) if d.exists() for p in d.glob("*") if p.is_file())


def preparer_extraits() -> dict:
    manif = SEGMENTS / "segments.json"
    signature = signature_fichiers()
    ancien = lire_json(manif)
    if ancien and ancien.get("signature") == signature:
        return ancien
    dire("Préparation des extraits (lecture en flux et découpage par la détection de parole, une seule fois)…")
    shutil.rmtree(SEGMENTS, ignore_errors=True)
    SEGMENTS.mkdir(parents=True)
    segs, items = [], []
    n = 0
    modeles = TRAVAIL / "modeles"
    corpus = lire_json(TRAVAIL / "corpus" / "manifest.json", {"items": []})
    h = hashlib.sha256()
    synth_s = 0.0
    avertissements = []

    def ajouter(item_id, cond, ref, blocs, long, extra=None):
        """Extraits d'un élément : découpés par la détection de parole (long) ou gardés entiers (court), en flux."""
        nonlocal n
        ids, compte = [], [0]

        def compter(source):
            for bloc in source:
                compte[0] += len(bloc)
                yield bloc

        morceaux = run_model.vad_segments_flux(compter(blocs), modeles) if long else [np.concatenate(list(compter(blocs)))]
        for m in morceaux:
            n += 1
            s = ecrire_segment(f"c{n:05d}", m)
            segs.append(s)
            ids.append(s["id"])
        secondes = compte[0] / SR
        items.append({"id": item_id, "cond": cond, "ref": ref, "segments": ids, "seconds": round(secondes, 3), **(extra or {})})
        return secondes

    for it in corpus["items"]:
        if it["cond"] != "reel-common-voice":
            h.update(it["id"].encode() + b"\0" + hashlib.sha256(Path(it["path"]).read_bytes()).digest())
            synth_s += it["seconds"]
        ajouter(it["id"], it["cond"], it["ref"], blocs_16k(it["path"]), it["cond"] == "long")
    rng = np.random.default_rng(20260929)
    ajouter("silence-30s", "silence", "", [np.zeros(30 * SR, dtype=np.float32)], False)
    ajouter("bruit-30s", "bruit-seul", "", [(rng.standard_normal(30 * SR) * 10 ** (-45 / 20)).astype(np.float32)], False)
    # Enregistrements du propriétaire, puis corpus public (TW4-2) : même traitement, mêmes extraits pour tous les candidats.
    for dossier_audio, prefixe, cond_ref, cond_sans in (
        (ENREGISTREMENTS, "enregistrement", "reunion-reelle", "reunion-sans-reference"),
        (CORPUS_PUBLIC, "public", "corpus-public", None),
    ):
        k = 0
        for p in sorted(dossier_audio.glob("*")) if dossier_audio.exists() else []:
            if p.suffix.lower() not in FORMATS:
                continue
            k += 1
            ref_p = p.with_suffix(".txt")
            ref, codage = lire_reference(ref_p) if ref_p.exists() else (None, None)
            if ref is None and cond_sans is None:
                dire(f"  {prefixe} {k} sans référence : ignoré (un corpus public ne sert qu'avec sa transcription).")
                continue
            if codage == "windows-1252":
                avertissements.append(f"{prefixe}-{k} : référence lue en Windows-1252 (UTF-8 attendu)")
            try:
                sec = ajouter(f"{prefixe}-{k}", cond_ref if ref is not None else cond_sans, ref, blocs_16k(str(p)), True, {"codage_reference": codage})
            except MemoryError:
                dire(f"  {prefixe} {k} : mémoire insuffisante pour le lire ; découpez-le en fichiers plus courts. Ignoré.")
                continue
            except (RuntimeError, OSError, sf.LibsndfileError) as e:  # format non lu par libsndfile
                dire(f"  {prefixe} {k} illisible ({type(e).__name__}) : ignoré ; voir le mode d'emploi (formats).")
                continue
            dire(f"  {prefixe} {k} : {sec / 60:.1f} min, {'avec' if ref is not None else 'sans'} référence")
    lin = sources()["corpus_linux"]
    empreinte_extraits = hashlib.sha256(json.dumps([[s["id"], s["seconds"], os.path.getsize(s["path"])] for s in segs] + [[it["id"], it["cond"], hashlib.sha256((it["ref"] or "").encode()).hexdigest()] for it in items]).encode()).hexdigest()
    data = {
        "signature": signature,
        "empreinte_extraits": empreinte_extraits,
        "segments": segs,
        "items": items,
        "avertissements": avertissements,
        "corpus": {
            "empreinte": h.hexdigest(),
            "identique_linux": h.hexdigest() == lin["empreinte"],
            "secondes_synthese": round(synth_s, 1),
            "ecart_duree_linux_s": round(synth_s - lin["secondes"], 1),
            "note": "voix de synthèse non déterministes : corpus jamais identique octet pour octet ; comparaison statistique",
        },
    }
    ecrire_json(manif, data)
    return data


# ---------------------------------------------------------------------------------------------------------------------
# Exécutions


def whisper_cli() -> Path:
    essai = variable_essai("WHISPER_CLI")
    if essai:
        return Path(essai)
    return TRAVAIL / "moteurs" / "whispercpp" / "Release" / ("whisper-cli.exe" if WINDOWS else "whisper-cli")


def executer(c: dict, fils: int, basse: bool, segs: list[dict], cle: str, config: str, avec_sonde: bool, echeance: float | None = None) -> dict:
    journaux = JOURNAUX / config
    journaux.mkdir(parents=True, exist_ok=True)
    audio = sum(s["seconds"] for s in segs)
    sonde = None
    if avec_sonde:
        arret = PRIVE / "sonde.stop"
        arret.unlink(missing_ok=True)
        sortie_sonde = journaux / f"{cle}.sonde.json"
        sortie_sonde.unlink(missing_ok=True)
        sonde = subprocess.Popen([sys.executable, str(TROUSSE / "sonde.py"), str(sortie_sonde), str(arret)], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(3)
    mesures, hyps, chargement, calcul, erreurs, cpu_info = [], {}, 0.0, 0.0, [], None
    audio_traite = 0.0
    if c["moteur"] == "whisper.cpp":
        modele = Path(variable_essai("WHISPER_MODELE") or TRAVAIL / c["modele"])
        for i in range(0, len(segs), LOT_WHISPER):
            if echeance is not None and time.time() >= echeance:
                break
            lot = segs[i : i + LOT_WHISPER]
            cmd = [str(whisper_cli()), "-m", str(modele), "-l", "fr", "-t", str(fils), "-otxt"]
            for s in lot:
                cmd += ["-f", Path(s["path"]).name]
            log = journaux / f"{cle}.{i}.log"
            with open(log, "w", encoding="utf-8", errors="replace") as err:
                p = surveillance.lancer(cmd, cwd=SEGMENTS, stderr=err, priorite_basse=basse)
                mesures.append(surveillance.surveiller(p, echeance))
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
                        audio_traite += s["seconds"]
                        f.unlink()
                        break
            # Le journal de whisper.cpp peut contenir du texte transcrit : seules les lignes techniques sont gardées.
            log.write_text("\n".join(l for l in txt.splitlines() if l.startswith(("whisper_", "system_info", "main:", "error", "ggml", "load_backend"))), encoding="utf-8")
    else:
        extraits = journaux / f"{cle}.extraits.json"
        extraits.write_text(json.dumps(segs), encoding="utf-8")
        sortie = TEXTES / config / f"{cle}.moteur.json"
        sortie.parent.mkdir(parents=True, exist_ok=True)
        sortie.unlink(missing_ok=True)
        with open(journaux / f"{cle}.log", "w", encoding="utf-8", errors="replace") as err:
            p = surveillance.lancer([sys.executable, str(TROUSSE / "moteur.py"), c["id"], str(fils), str(extraits), str(sortie)], stderr=err, priorite_basse=basse)
            mesures.append(surveillance.surveiller(p, echeance))
        r = lire_json(sortie)
        if r:
            chargement, calcul, hyps = r["chargement_s"], r["calcul_s"], r["hyps"]
            audio_traite = sum(s["seconds"] for s in segs if s["id"] in hyps)
            sortie.unlink()
    if sonde is not None:
        (PRIVE / "sonde.stop").write_text("")
        sonde.wait(timeout=60)
    arrete = any(m["arrete_a_l_echeance"] for m in mesures)
    for m in mesures:
        if m["code_sortie"] not in (0, None) and not m["arrete_a_l_echeance"]:
            code = m["code_sortie"] & 0xFFFFFFFF
            erreurs.append(f"code de sortie 0x{code:08X}" + (f" : {CODES[code]}" if code in CODES else ""))
    if len(hyps) < len(segs) and echeance is None:
        erreurs.append(f"{len(segs) - len(hyps)} extrait(s) sans texte produit")
    veille = sum(m["veille_s"] for m in mesures)
    trous = sum(m["suspension_soupconnee_s"] for m in mesures)
    if veille > VEILLE_MAX_S:
        erreurs.append(f"mise en veille ou suspension du poste pendant l'exécution ({veille:.0f} s) : passage invalide")
    duree = sum(m["duree_s"] for m in mesures)
    res = {
        "candidat": c["id"],
        "fils": fils,
        "priorite": "basse" if basse else "normale",
        "valide": veille <= VEILLE_MAX_S and not erreurs,
        "veille_s": round(veille, 1),
        # Trous de plus de 5 s entre deux relevés sans écart des horloges : pagination probable, relevée sans invalider (TW3-4).
        "suspension_soupconnee_s": round(trous, 1),
        "audio_s": round(audio_traite if echeance is not None else audio, 1),
        "chargement_s": round(chargement, 2),
        "calcul_s": round(calcul, 1),
        "facteur_temps_reel": round(calcul / audio_traite, 3) if audio_traite and calcul else None,
        "duree_processus_s": round(duree, 1),
        "minutes_pour_1h_audio": round(duree / audio_traite * 60, 1) if audio_traite else None,
        "cpu_moyen_pct": round(sum(m["cpu_s"] for m in mesures) / max(duree, 1e-9) / mesures[0]["processeurs_logiques"] * 100, 1) if mesures else None,
        "cpu_pointe_pct": max((m["cpu_pointe_pct"] for m in mesures), default=None),
        "cpu_systeme_moyen_pct": max((m["cpu_systeme_moyen_pct"] for m in mesures), default=None),
        "cpu_autres_processus_moyen_pct": max((m["cpu_autres_processus_moyen_pct"] for m in mesures), default=None),
        "memoire_pic_travail_mo": max((m["memoire_pic_travail_mo"] for m in mesures), default=None),
        "memoire_pic_engagee_mo": max((m["memoire_pic_engagee_mo"] or 0 for m in mesures), default=None) if WINDOWS else None,
        "memoire_dispo_min_mo": min((m["memoire_dispo_min_mo"] for m in mesures), default=None),
        "reseau_moteur": {
            "connexions_tcp": sum(m["reseau"]["connexions_tcp"] for m in mesures),
            "ecoutes_tcp": sum(m["reseau"]["ecoutes_tcp"] for m in mesures),
            "sockets_udp": sum(m["reseau"]["sockets_udp"] for m in mesures),
            "distants": sorted({d for m in mesures for d in m["reseau"]["distants"]}),
        },
        "instructions_whispercpp": cpu_info,
        "arrete_a_l_echeance": arrete,
        "erreurs": erreurs,
        "date": maintenant(),
    }
    if sonde is not None:
        res["sonde"] = lire_json(journaux / f"{cle}.sonde.json")
    ecrire_json(TEXTES / config / f"{cle}.json", {"hyps": hyps})
    return res


def sonde_repos(config: str, rep: int, duree: int) -> dict:
    journaux = JOURNAUX / config
    journaux.mkdir(parents=True, exist_ok=True)
    sortie = journaux / f"sonde-repos-r{rep}.json"
    sortie.unlink(missing_ok=True)
    subprocess.run([sys.executable, str(TROUSSE / "sonde.py"), str(sortie), str(PRIVE / "jamais.stop"), str(duree)], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return lire_json(sortie) or {}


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
    """Médiane, minimum et maximum des passages valides pour chaque mesure chiffrée."""
    valides = [r for r in runs if r.get("valide", True)]
    out = {"passages_valides": len(valides), "passages_invalides": len(runs) - len(valides)}
    for k in cles:
        v = [r[k] for r in valides if r.get(k) is not None]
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
        long = cond in ("long", "reunion-reelle", "corpus-public")
        out[cond] = qualite.evaluer([(it["ref"], h) for it, h in paires], long=long)
        if cond in ("reunion-reelle", "corpus-public"):
            out[cond]["par_enregistrement"] = {it["id"]: qualite.evaluer([(it["ref"], h)], long=True) for it, h in paires}
    return out


def _quadrigrammes(texte: str) -> set:
    mots = re.findall(r"\w+", texte.lower())
    return {" ".join(mots[i : i + 4]) for i in range(len(mots) - 3) if not all(m.isdigit() for m in mots[i : i + 4])}


# Seule la description du poste est hors de la comparaison du garde-fou ; tout le reste (clés comprises) est comparé,
# après soustraction des suites de 4 mots des textes fixes de la trousse (TW2-2, TW3-1).
# Exception par chemin, au premier niveau seulement (`res["poste"]`), jamais une clé « poste » plus bas (TW5-6).
CHAMPS_FIXES = {"poste"}  # description du système (noms de processeur, d'antivirus, de carte graphique…), TW3-1


def _textes_libres(valeur, cle: str = "", niveau: int = 0) -> list[str]:
    """Chaînes des résultats, clés comprises (hors `CHAMPS_FIXES` au premier niveau) ; les textes fixes de la trousse
    sont soustraits ensuite, suite par suite (TW3-1)."""
    if niveau == 1 and cle in CHAMPS_FIXES:
        return []
    if isinstance(valeur, dict):
        return [t for k, v in valeur.items() for t in [k, *_textes_libres(v, k, niveau + 1)]]
    if isinstance(valeur, list):
        return [t for v in valeur for t in _textes_libres(v, cle, niveau)]
    return [valeur] if isinstance(valeur, str) else []


def _quadrigrammes_trousse() -> set:
    """Suites de 4 mots des textes fixes de la trousse (sources, `sources.json`) : jamais comptées comme une fuite."""
    out = set()
    for f in list(TROUSSE.glob("*.py")) + [KIT / "sources.json"]:
        out |= _quadrigrammes(f.read_text(encoding="utf-8"))
    return out


def verifier_sans_texte(res: dict, textes: list[str]) -> None:
    """Garde-fou R-31 (TW-11, TW2-2, TW3-1) : aucune suite de 4 mots d'une référence ou d'un texte produit (passes A et
    B) ne doit figurer dans les résultats, clés comprises, description du poste exceptée (toutes les positions, par
    intersection d'ensembles). Les suites des textes fixes de la trousse sont soustraites : une réunion qui emploie les
    mêmes mots ne bloque pas."""
    libres = set()
    for t in _textes_libres(res):
        libres |= _quadrigrammes(t)
    libres -= _quadrigrammes_trousse()
    for t in textes:
        if t and _quadrigrammes(t) & libres:
            raise RuntimeError(
                "garde-fou : du texte (référence ou texte produit) apparaîtrait dans les résultats ; rien n'est écrit. "
                "Ne transmettez rien et prévenez le chantier M (voir « En cas d'échec » dans le mode d'emploi)."
            )


def textes_sensibles(items: list[dict], config: str) -> list[str]:
    out = [it["ref"] for it in items if it.get("ref")]
    for p in (TEXTES / config).glob("*.json") if (TEXTES / config).exists() else []:
        out += [h for h in (lire_json(p, {}).get("hyps") or {}).values()]
    return out


def ecrire_resultats(prefixe: str, res: dict, textes: list[str]) -> Path:
    verifier_sans_texte(res, textes)
    sortie = RESULTATS / f"{prefixe}-{time.strftime('%Y%m%d-%H%M%S')}-{uuid.uuid4().hex[:6]}.json"
    ecrire_json(sortie, res)
    return sortie


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", choices=["tel-quel", "8go", "vm", "autre"])
    ap.add_argument("--candidats", default=",".join(candidats()))
    ap.add_argument("--passages", type=int, default=2)
    ap.add_argument("--fils", type=int)
    ap.add_argument("--rapide", action="store_true", help="un passage, sous-ensemble du corpus (essai de la trousse)")
    ap.add_argument("--refaire", default="", help="candidats dont les mesures déjà faites sont effacées puis refaites")
    ap.add_argument("--sans-questions", action="store_true")
    # Réponses données d'avance (session Claude Code sur le poste, qui ne peut pas répondre aux questions, TW4-1).
    ap.add_argument("--bureautique", choices=["o", "n"])
    ap.add_argument("--project-os", choices=["o", "n"])
    ap.add_argument("--alimentation", choices=["1", "2", "3", "4"])
    # Session Claude Code (TW4-1) : elle lance la mesure réseau actif, puis le propriétaire coupe le réseau ; la mesure
    # attend la coupure (contrôle toutes les 30 s) au lieu de s'arrêter.
    ap.add_argument("--attendre-reseau-coupe", type=float, metavar="MINUTES", help="attendre au plus MINUTES que le réseau soit coupé")
    ap.add_argument("--reseau-autorise", action="store_true", help="essai seulement : la preuve hors ligne manquera")
    a = ap.parse_args()
    choisis = [c for c in a.candidats.split(",") if c]
    prep = lire_json(TRAVAIL / "preparation.json", {})
    manquants = [cid for cid in choisis if not all(prep.get(b, {}).get("pret") for b in candidats()[cid]["besoins"])]
    if manquants and not variable_essai("TROUSSE_ESSAI"):
        dire(f"Candidats non préparés (lancer d'abord « 1-preparer ») : {', '.join(manquants)} ; ils sont ignorés.")
        choisis = [c for c in choisis if c not in manquants]
    if not choisis:
        raise SystemExit("Aucun candidat préparé.")

    # Réseau d'abord (TW-14) : inutile de répondre aux questions si la mesure ne peut pas commencer.
    reseau = etat_reseau()
    if not reseau["coupe"] and not a.reseau_autorise and a.attendre_reseau_coupe:
        fin = time.time() + a.attendre_reseau_coupe * 60
        dire(f"En attente de la coupure du réseau (au plus {a.attendre_reseau_coupe:g} min) : coupez le Wi-Fi et débranchez le câble.")
        while not reseau["coupe"] and time.time() < fin:
            time.sleep(30)
            reseau = etat_reseau()
    if not reseau["coupe"] and not a.reseau_autorise:
        dire("Le réseau semble actif (" + ", ".join(reseau["reussis"]) + ")" + (f" ; carte réseau qui porte la route : « {reseau['interface']} »" if reseau.get("interface") else "") + ". Coupez-le, puis relancez « 2-mesurer ».")
        sys.exit(2)
    dire(f"Réseau : {'coupé' if reseau['coupe'] else 'ACTIF (essai : la preuve hors ligne manque)'}")
    reponses = {"configuration": a.config or "autre"}
    alim = {"1": "économie / efficacité", "2": "équilibré", "3": "performances", "4": "inconnu"}
    if a.bureautique:
        reponses["bureautique_ouverte"] = a.bureautique == "o"
    if a.project_os:
        reponses["project_os_ouvert"] = a.project_os == "o"
    if a.alimentation:
        reponses["mode_alimentation"] = alim[a.alimentation]
    if not a.sans_questions:
        if not a.config:
            reponses["configuration"] = {"1": "tel-quel", "2": "8go", "3": "vm", "4": "autre"}[
                question("Configuration mesurée", {"1": "poste tel quel", "2": "poste limité à 8 Go", "3": "machine virtuelle", "4": "autre"}, "1")
            ]
        reponses["bureautique_ouverte"] = question("Applications bureautiques ordinaires ouvertes pendant la mesure", {"o": "oui", "n": "non"}) == "o"
        reponses["project_os_ouvert"] = question("Project OS ouvert", {"o": "oui", "n": "non"}) == "o"
        reponses["mode_alimentation"] = {"1": "économie / efficacité", "2": "équilibré", "3": "performances", "4": "inconnu"}[
            question("Mode d'alimentation de Windows", {"1": "économie ou efficacité", "2": "équilibré", "3": "performances optimales", "4": "je ne sais pas"}, "4")
        ]
    config = reponses["configuration"]
    dossier = TRAVAIL / "mesures" / config
    dossier.mkdir(parents=True, exist_ok=True)
    a_refaire = [c for c in a.refaire.split(",") if c]
    inconnus = [c for c in a_refaire if c not in candidats()]
    if inconnus:
        raise SystemExit(f"Identifiant inconnu pour --refaire : {', '.join(inconnus)}. Identifiants : {', '.join(candidats())}.")
    for cid in a_refaire:
        effaces = list(dossier.glob(f"{cid}-*.json"))
        for p in effaces:
            p.unlink()
        dire(f"{len(effaces)} mesure(s) précédente(s) de {cid} effacée(s) : elles seront refaites.")
    desc = poste.decrire()
    ex = preparer_extraits()
    items, segs = ex["items"], {s["id"]: s for s in ex["segments"]}
    if a.rapide:
        garder = {"long", "reel-common-voice", "silence", "bruit-seul", "reunion-reelle", "reunion-sans-reference", "corpus-public"}
        items = [it for it in items if it["cond"] in garder or it["id"].endswith(("-00", "-00-bruit", "-01", "-01-bruit"))]
    passages = 1 if a.rapide else max(2, a.passages)
    seg_a = [segs[s] for it in items for s in it["segments"]]
    seg_b = [segs[s] for it in items if it["cond"] == "long" for s in it["segments"]]
    cumul = 0.0
    for it in [it for it in items if it["cond"].startswith("reunion")][:1]:
        for s in it["segments"]:
            if cumul >= 300:
                break
            seg_b.append(segs[s])
            cumul += segs[s]["seconds"]
    coeurs = desc["processeur"].get("coeurs") or os.cpu_count() or 1
    fils = a.fils or min(4, coeurs)
    audio_a = sum(s["seconds"] for s in seg_a)
    audio_b = sum(s["seconds"] for s in seg_b)
    est = sum(RTF_SUPPOSE[candidats()[c]["moteur"]] * (audio_a + 3 * audio_b) * passages for c in choisis) / 60 + 2 * passages
    dire(f"Audio : passe A {audio_a / 60:.0f} min, passe B {audio_b / 60:.0f} min par réglage ; durée estimée : environ {est / 60:.1f} h.")
    dire("Pour arrêter : fermez cette fenêtre (ou Ctrl+C) ; relancer « 2-mesurer » reprend là où la mesure s'est arrêtée.")
    sources_sha = hashlib.sha256((KIT / "sources.json").read_bytes()).hexdigest()

    def signature(liste: list[dict]) -> str:
        return hashlib.sha256(json.dumps([[s["id"], s["seconds"], s.get("sha")] for s in liste]).encode()).hexdigest()[:16]

    attendues: dict[str, dict] = {}  # exécutions de ce lancement : seules elles entrent dans la synthèse (TW2-3)

    def faire(cle, contexte, fn):
        """Réutilise une exécution seulement si ses conditions sont identiques et si elle est valide (TW-3) ; recontrôle
        le réseau avant chaque exécution (TW-5)."""
        p = dossier / f"{cle}.json"
        r = lire_json(p)
        if r is not None and r.get("contexte") == contexte and r.get("valide", True):
            attendues[cle] = r
            return r
        if r is not None:
            dire("  (mesure précédente périmée ou invalide : refaite)")
        net = etat_reseau()
        if not net["coupe"] and not a.reseau_autorise:
            dire("Le réseau est redevenu actif (" + ", ".join(net["reussis"]) + ") : mesure interrompue (rien n'est enregistré pour cette exécution). Coupez-le puis relancez.")
            sys.exit(2)
        if net["coupe"] != contexte["reseau_coupe"]:
            contexte = contexte | {"reseau_coupe": net["coupe"]}
        r = fn() | {"contexte": contexte, "reseau": net}
        ecrire_json(p, r)
        attendues[cle] = r
        return r

    def ctx(liste, mode_fils, priorite):
        return {"extraits": signature(liste), "mode": "rapide" if a.rapide else "complet", "fils": mode_fils, "priorite": priorite, "reseau_coupe": reseau["coupe"], "sources": sources_sha}

    for rep in range(1, passages + 1):
        dire(f"Sonde au repos (passage {rep}, 60 s) — ne touchez à rien.")
        faire(f"sonde-repos-r{rep}", ctx([], 0, "normale"), lambda: sonde_repos(config, rep, 60) | {"valide": True})
    dire("Mesure au repos terminée : vous pouvez reprendre le poste (travail bureautique ordinaire).")
    for rep in range(1, passages + 1):
        ordre = choisis if rep % 2 == 1 else list(reversed(choisis))  # ordre alterné (TW-9)
        for cid in ordre:
            c = candidats()[cid]
            reglages_b = [(fils, False), (fils, True), (2, True)] if c["fils_reglables"] else [(1, False), (1, True)]
            if c["fils_reglables"] and coeurs > fils:
                reglages_b.append((coeurs, False))
            f_a = fils if c["fils_reglables"] else 1
            dire(f"{c['libelle']} : passe A, passage {rep}/{passages}")
            cle_a = f"{cid}-A-f{f_a}-normale-r{rep}"
            r = faire(cle_a, ctx(seg_a, f_a, "normale"), lambda: executer(c, f_a, False, seg_a, cle_a, config, False))
            dire(f"  facteur temps réel {r['facteur_temps_reel']} ; mémoire max {r['memoire_pic_travail_mo']} Mo ; processeur moyen {r['cpu_moyen_pct']} %" + (f" ; ERREUR : {'; '.join(r['erreurs'])}" if r["erreurs"] else ""))
            if r["erreurs"] and not r["facteur_temps_reel"]:
                continue
            for f_b, basse in reglages_b:
                cle = f"{cid}-B-f{f_b}-{'basse' if basse else 'normale'}-r{rep}"
                dire(f"{c['libelle']} : passe B ({f_b} fils, priorité {'basse' if basse else 'normale'}), passage {rep}")
                faire(cle, ctx(seg_b, f_b, "basse" if basse else "normale"), lambda: executer(c, f_b, basse, seg_b, cle, config, True))

    dire("Calcul des tailles et de la qualité…")
    invalides = sum(1 for r in attendues.values() if not r.get("valide", True))
    res = {
        "trousse": {"sources_sha256": sources_sha, "date": maintenant()},
        "configuration": reponses,
        "reseau_au_demarrage": reseau,
        "poste": desc,
        "preparation": {k: {kk: v.get(kk) for kk in ("sha256", "controle", "licence_declaree", "fichiers_licence")} for k, v in prep.items() if isinstance(v, dict) and "sha256" in v},
        "corpus": ex["corpus"] | {"avertissements": ex.get("avertissements", []), "conditions": {cond: {"extraits": sum(1 for it in items if it["cond"] == cond), "minutes": round(sum(it["seconds"] for it in items if it["cond"] == cond) / 60, 1)} for cond in sorted({it["cond"] for it in items})}},
        "mode": "rapide (essai)" if a.rapide else "complet",
        "fils_passe_a": fils,
        "passages_invalides": invalides,
        "sonde_repos": [attendues.get(f"sonde-repos-r{r}") for r in range(1, passages + 1)],
        "tailles": tailles(choisis),
        "limites": LIMITES,
        "candidats": {},
    }
    cles = ["facteur_temps_reel", "chargement_s", "duree_processus_s", "minutes_pour_1h_audio", "cpu_moyen_pct", "cpu_pointe_pct", "cpu_autres_processus_moyen_pct", "memoire_pic_travail_mo", "memoire_pic_engagee_mo", "memoire_dispo_min_mo", "suspension_soupconnee_s"]
    for cid in choisis:
        cles_a = sorted(k for k in attendues if k.startswith(f"{cid}-A-"))
        runs_a = [attendues[k] for k in cles_a]
        hyps = [lire_json(TEXTES / config / f"{k}.json", {"hyps": {}})["hyps"] for k in cles_a if attendues[k].get("valide", True)]
        b = {}
        for k in sorted(k for k in attendues if k.startswith(f"{cid}-B-")):
            r = attendues[k]
            b.setdefault(f"{r['fils']} fils, priorité {r['priorite']}", []).append(r)
        res["candidats"][cid] = {
            "libelle": candidats()[cid]["libelle"],
            "passe_a": resume(runs_a, cles),
            "erreurs": sorted({e for r in runs_a for e in r["erreurs"]}),
            "reseau_moteur": runs_a[0]["reseau_moteur"] if runs_a else None,
            "reseau_coupe_a_chaque_passage": all(r.get("reseau", {}).get("coupe") for r in runs_a) if runs_a else None,
            "instructions_whispercpp": next((r["instructions_whispercpp"] for r in runs_a if r.get("instructions_whispercpp")), None),
            "sorties_identiques_entre_passages": len({json.dumps(h, sort_keys=True) for h in hyps}) == 1 if len(hyps) > 1 else None,
            "qualite": qualite_de(items, hyps[0]) if hyps and hyps[0] else None,
            # Trous de surveillance (TW3-4) : total de toutes les exécutions du candidat, dans la synthèse (TW5-5).
            "suspension_soupconnee_s_total": round(sum(r.get("suspension_soupconnee_s") or 0 for r in runs_a + [r for v in b.values() for r in v]), 1),
            "passe_b": {k: resume(v, ["facteur_temps_reel", "cpu_moyen_pct", "cpu_autres_processus_moyen_pct", "memoire_pic_travail_mo", "memoire_dispo_min_mo", "suspension_soupconnee_s"]) | {"sonde": [r.get("sonde") for r in v if r.get("valide", True)]} for k, v in b.items()},
        }
    sortie = ecrire_resultats(f"resultats-{config}", res, textes_sensibles(items, config))
    dire(f"Résultats (chiffres seulement) : {sortie}")
    if invalides:
        dire(f"{invalides} exécution(s) invalide(s) (mise en veille, erreur) : relancez « 2-mesurer » pour les refaire.")
    dire("Relisez ce fichier avant de le transmettre ; il ne contient ni audio ni texte transcrit. N'ouvrez que « travail\\resultats ».")


if __name__ == "__main__":
    try:
        with Verrou(), EmpecherVeille():  # une seule opération à la fois (TW5-4) ; extraits, mesures et tailles (TW2-7)
            main()
    except RuntimeError as e:
        dire(f"ERREUR : {e}")
        sys.exit(1)
    except MemoryError:
        dire("ERREUR : mémoire insuffisante. Fermez d'autres applications ou découpez les enregistrements, puis relancez.")
        sys.exit(1)
