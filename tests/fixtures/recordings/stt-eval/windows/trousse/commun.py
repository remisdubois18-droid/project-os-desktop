"""
Chantier M, mission 3 — trousse de mesure Windows : chemins et utilitaires communs.

Tout ce que la trousse produit reste dans `travail/` (à côté des scripts) ; les enregistrements du propriétaire restent
dans `enregistrements/`. Aucun texte transcrit n'est jamais écrit dans la console ni dans le fichier de résultats.
Les variables TROUSSE_TRAVAIL et TROUSSE_ENREGISTREMENTS permettent d'essayer la trousse ailleurs (essai Linux de M).
"""
import hashlib
import json
import os
import sys
import time
from pathlib import Path

TROUSSE = Path(__file__).resolve().parent
KIT = TROUSSE.parent
EVAL = KIT.parent
TRAVAIL = Path(os.environ.get("TROUSSE_TRAVAIL", str(KIT / "travail")))
ENREGISTREMENTS = Path(os.environ.get("TROUSSE_ENREGISTREMENTS", str(KIT / "enregistrements")))
WINDOWS = sys.platform == "win32"
SR = 16000

# Scripts de l'évaluation Linux (même normalisation, mêmes réglages de décodage et de détection de parole).
if str(EVAL) not in sys.path:
    sys.path.insert(0, str(EVAL))


def dire(msg: str = "") -> None:
    """Message de progression. Ne reçoit jamais de texte transcrit ni de texte de référence."""
    print(msg, flush=True)


def lire_json(p: Path, defaut=None):
    try:
        return json.loads(Path(p).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return defaut


def ecrire_json(p: Path, data) -> None:
    p = Path(p)
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_name(p.name + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, p)


def sources() -> dict:
    return lire_json(KIT / "sources.json")


def candidats() -> dict:
    return {c["id"]: c for c in sources()["candidats"]}


def empreintes(p: Path) -> tuple[str, str]:
    h256, h1 = hashlib.sha256(), hashlib.sha1()
    with open(p, "rb") as f:
        for bloc in iter(lambda: f.read(1 << 20), b""):
            h256.update(bloc)
            h1.update(bloc)
    return h256.hexdigest(), h1.hexdigest()


def maintenant() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%S", time.localtime())


def question(texte: str, choix: dict[str, str], defaut: str | None = None) -> str:
    """Question fermée posée dans la console (réponse par un chiffre ou une lettre)."""
    options = " ; ".join(f"{k} = {v}" for k, v in choix.items())
    while True:
        r = input(f"{texte} ({options}) : ").strip().lower()
        if not r and defaut is not None:
            return defaut
        if r in choix:
            return r
        dire("Réponse non reconnue.")
