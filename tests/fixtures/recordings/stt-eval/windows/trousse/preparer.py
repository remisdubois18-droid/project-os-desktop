"""
Chantier M, mission 3 — préparation de la trousse (en ligne, une seule fois).

Télécharge depuis leurs sources officielles (`sources.json`) les moteurs, les modèles, les voix de synthèse et la
détection de parole ; contrôle chaque fichier (SHA-256 relevé par M, ou SHA-1 publié par la source) avant de
l'extraire ; relève versions, empreintes et fichiers de licence ; reconstruit le corpus de synthèse de l'évaluation
Linux (`build_corpus.py`, mêmes phrases, mêmes voix, même graine). Rien n'est installé dans le système : tout va dans
`travail/`. Un fichier sans empreinte connue de M (hôte fermé à sa session) est accepté, son empreinte relevée et
signalée dans les résultats.

Usage : python preparer.py [--candidats a,b] [--sans-corpus]
"""
import argparse
import fnmatch
import http.client
import shutil
import subprocess
import sys
import tarfile
import urllib.request
import zipfile
from pathlib import Path

from commun import EVAL, TRAVAIL, Verrou, candidats, dire, ecrire_json, empreintes, lire_json, maintenant, sources

ETAT = TRAVAIL / "preparation.json"
LICENCE_MOTIFS = ("license*", "licence*", "copying*", "notice*", "readme*", "model_card*")


def telecharger(url: str, dest: Path) -> None:
    if not url.startswith("https://"):
        raise RuntimeError(f"adresse refusée (HTTPS exigé) : {url}")
    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_name(dest.name + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": "project-os-trousse-mesure/1"})
    with urllib.request.urlopen(req, timeout=120) as r, open(part, "wb") as f:
        if not r.geturl().startswith("https://"):  # redirection vers une adresse non chiffrée : refusée (TW2-9)
            raise RuntimeError(f"redirection refusée (HTTPS exigé) : {r.geturl()}")
        total = int(r.headers.get("Content-Length") or 0)
        lu, palier = 0, 0
        while bloc := r.read(1 << 20):
            f.write(bloc)
            lu += len(bloc)
            if total and lu * 10 // total > palier:
                palier = lu * 10 // total
                dire(f"    {palier * 10} % ({lu / 1e6:.0f} Mo)")
    part.replace(dest)


def extraire(archive: Path, typ: str, dest: Path, seulement: str | None) -> list[str]:
    dest.mkdir(parents=True, exist_ok=True)
    noms = []
    if typ in ("tar.bz2", "tgz"):
        with tarfile.open(archive) as t:
            membres = [m for m in t.getmembers() if not seulement or seulement in m.name]
            t.extractall(dest, members=membres, filter="data")
            noms = [m.name for m in membres]
    elif typ == "zip":
        with zipfile.ZipFile(archive) as z:
            racine = dest.resolve()
            for n in z.namelist():
                if not (dest / n).resolve().is_relative_to(racine):
                    raise RuntimeError(f"chemin refusé dans l'archive : {n}")
            z.extractall(dest)
            noms = z.namelist()
    return noms


def licences(entree: dict, noms: list[str], dest: Path) -> list[str]:
    copies = []
    cible = TRAVAIL / "licences" / entree["id"]
    for n in noms:
        base = n.rstrip("/").split("/")[-1]
        if base and any(fnmatch.fnmatch(base.lower(), m) for m in LICENCE_MOTIFS) and (dest / n).is_file():
            cible.mkdir(parents=True, exist_ok=True)
            shutil.copy2(dest / n, cible / n.replace("/", "__"))
            copies.append(n)
    return copies


def preparer_fichier(entree: dict, etat: dict) -> None:
    fid = entree["id"]
    if etat.get(fid, {}).get("pret"):
        dire(f"  {fid} : déjà prêt")
        return
    typ = entree["type"]
    dire(f"  {fid} : téléchargement ({entree.get('taille_mo', '?')} Mo) depuis {entree['url'].split('/')[2]}")
    archive = TRAVAIL / "telechargements" / entree["url"].rsplit("/", 1)[1]
    telecharger(entree["url"], archive)
    h256, h1 = empreintes(archive)
    if entree.get("sha256"):
        if h256 != entree["sha256"]:
            archive.unlink()
            raise RuntimeError(f"{fid} : empreinte SHA-256 différente de celle relevée par M ({h256}) ; fichier supprimé, rien n'est utilisé.")
        controle = "SHA-256 relevé par M : conforme"
    elif entree.get("sha256_publie") or entree.get("sha1_publie"):
        # Empreintes publiées par la source et lues par M à la source (TW4-3), sans téléchargement du fichier par M.
        verifies = []
        for nom, attendu, obtenu in (("SHA-256", entree.get("sha256_publie"), h256), ("SHA-1", entree.get("sha1_publie"), h1)):
            if not attendu:
                continue
            if obtenu != attendu:
                archive.unlink()
                raise RuntimeError(f"{fid} : empreinte {nom} différente de celle publiée par la source ({obtenu}) ; fichier supprimé.")
            verifies.append(nom)
        controle = " et ".join(verifies) + " publiés par la source : conformes"
    else:
        controle = "aucune empreinte connue à l'avance : empreinte relevée à la première préparation"
    dire(f"    contrôle : {controle}")
    dest = TRAVAIL / entree["dest"]
    if typ == "fichier":
        dest.parent.mkdir(parents=True, exist_ok=True)
        archive.replace(dest)
        noms = []
    else:
        noms = extraire(archive, typ, dest, entree.get("seulement"))
        archive.unlink()
    etat[fid] = {
        "pret": True,
        "url": entree["url"],
        "sha256": h256,
        "sha1": h1,
        "controle": controle,
        "licence_declaree": entree.get("licence"),
        "fichiers_licence": licences(entree, noms, dest),
        "date": maintenant(),
    }
    ecrire_json(ETAT, etat)


def construire_corpus(etat: dict) -> None:
    corpus = TRAVAIL / "corpus"
    if (corpus / "manifest.json").exists():
        dire("  corpus de synthèse : déjà construit")
        return
    dire("  corpus de synthèse : lecture des 48 phrases par 4 voix (quelques minutes)")
    r = subprocess.run([sys.executable, str(EVAL / "build_corpus.py"), str(TRAVAIL / "voix"), str(TRAVAIL / "modeles"), str(corpus)], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    if r.returncode != 0:
        indice = " Une bibliothèque a peut-être été bloquée par Windows (voir « Contrôle intelligent des applications » dans le mode d'emploi)." if "DLL" in r.stderr or "ImportError" in r.stderr else ""
        raise RuntimeError("construction du corpus impossible." + indice + "\n" + r.stderr[-1500:])
    etat["corpus"] = {"pret": True, "date": maintenant()}
    ecrire_json(ETAT, etat)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--candidats", default=",".join(candidats()))
    ap.add_argument("--sans-corpus", action="store_true")
    a = ap.parse_args()
    choisis = [c for c in a.candidats.split(",") if c]
    inconnus = [c for c in choisis if c not in candidats()]
    if inconnus:
        raise SystemExit(f"candidats inconnus : {inconnus}")
    besoins = {b for c in choisis for b in candidats()[c]["besoins"]}
    if not a.sans_corpus:
        besoins |= {"voix-gilles", "voix-siwis", "voix-upmc", "extraits-common-voice"}
    besoins |= {"sherpa-onnx-npm-win-x64"} if any(candidats()[c]["moteur"] == "sherpa-onnx" for c in choisis) else set()
    entrees = [e for e in sources()["fichiers"] if e["id"] in besoins]
    etat = lire_json(ETAT, {})
    reste = sum(e.get("taille_mo", 0) for e in entrees if not etat.get(e["id"], {}).get("pret"))
    dire(f"Préparation : {len(entrees)} fichiers, environ {reste:.0f} Mo à télécharger ; place disque à prévoir : environ {reste * 2.5 / 1000:.1f} Go.")
    echecs = []
    for e in entrees:
        try:
            preparer_fichier(e, etat)
        except (RuntimeError, OSError, http.client.IncompleteRead, zipfile.BadZipFile, tarfile.TarError) as err:
            dire(f"    ÉCHEC : {err}")
            echecs.append(e["id"])
            etat[e["id"]] = {"pret": False, "erreur": str(err)[:300], "date": maintenant()}
            ecrire_json(ETAT, etat)
    if not a.sans_corpus and all(etat.get(k, {}).get("pret") for k in ("voix-gilles", "voix-siwis", "voix-upmc", "extraits-common-voice")):
        construire_corpus(etat)
    prets = [c for c in choisis if all(etat.get(b, {}).get("pret") for b in candidats()[c]["besoins"])]
    dire(f"Candidats prêts : {', '.join(prets) or 'aucun'}.")
    if echecs:
        dire(f"Fichiers non préparés : {', '.join(echecs)} (voir le mode d'emploi, « En cas d'échec ») ; relancer « 1-preparer » reprend là où il s'est arrêté.")
    dire("Ensuite : coupez le réseau, puis lancez « 2-mesurer ».")


if __name__ == "__main__":
    try:
        with Verrou():  # une seule préparation à la fois (TW5-4)
            main()
    except (RuntimeError, OSError) as e:
        dire(f"ERREUR : {e}")
        sys.exit(1)
