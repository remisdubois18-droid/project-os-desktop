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

WINDOWS = sys.platform == "win32"


def variable_essai(nom: str) -> str | None:
    """Variables d'essai (autre dossier, autre binaire, contrôle de préparation levé) : **jamais sous Windows**, pour
    qu'aucun binaire non vérifié ne soit exécuté sur le poste de mesure (TW-15)."""
    return None if WINDOWS else os.environ.get(nom)


TROUSSE = Path(__file__).resolve().parent
KIT = TROUSSE.parent
EVAL = KIT.parent
TRAVAIL = Path(variable_essai("TROUSSE_TRAVAIL") or str(KIT / "travail"))
# Tout ce qui est sensible (extraits audio, références, textes produits, journaux des moteurs) est dans `travail/prive`
# (R-31, TW-4) : seul `travail/resultats` est à ouvrir, à relire et, si le propriétaire le veut, à transmettre.
PRIVE = TRAVAIL / "prive"
RESULTATS = TRAVAIL / "resultats"
ENREGISTREMENTS = Path(variable_essai("TROUSSE_ENREGISTREMENTS") or str(KIT / "enregistrements"))
CORPUS_PUBLIC = Path(variable_essai("TROUSSE_CORPUS_PUBLIC") or str(KIT / "corpus-public"))  # TW4-2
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


class Verrou:
    """Une seule opération de la trousse à la fois (préparation, mesure ou relevé manuel), TW5-4 : verrou du système
    sur `travail/trousse.verrou`, libéré par le système à la fin du processus (même après un arrêt brutal)."""

    def __enter__(self):
        TRAVAIL.mkdir(parents=True, exist_ok=True)
        self.f = open(TRAVAIL / "trousse.verrou", "a+")
        try:
            if WINDOWS:
                import msvcrt

                self.f.seek(0)
                msvcrt.locking(self.f.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl

                fcntl.flock(self.f.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            self.f.close()
            raise SystemExit(
                "Une préparation, une mesure ou un relevé manuel de la trousse tourne déjà (autre fenêtre) : attendez sa "
                "fin. Ne relancez rien tant qu'elle tourne."
            )
        return self

    def __exit__(self, *exc):
        self.f.close()  # libère le verrou
        return False


class EmpecherVeille:
    """Empêche la mise en veille pendant la mesure (sans droits : `SetThreadExecutionState`, libéré à la sortie ;
    l'écran peut s'éteindre, le poste reste actif). TW-1."""

    def __enter__(self):
        if WINDOWS:
            import ctypes

            ctypes.windll.kernel32.SetThreadExecutionState(0x80000000 | 0x00000001)  # ES_CONTINUOUS | ES_SYSTEM_REQUIRED
        return self

    def __exit__(self, *exc):
        if WINDOWS:
            import ctypes

            ctypes.windll.kernel32.SetThreadExecutionState(0x80000000)
        return False


def horloges() -> tuple[float, float]:
    """(temps écoulé veille comprise, temps écoulé hors veille), en secondes : leur écart révèle une mise en veille ou
    une suspension du poste (TW-1). Windows : `GetTickCount64` et `QueryUnbiasedInterruptTime` ; Linux : horloges
    `BOOTTIME` et `MONOTONIC`."""
    if WINDOWS:
        import ctypes

        k32 = ctypes.windll.kernel32
        k32.GetTickCount64.restype = ctypes.c_ulonglong
        v = ctypes.c_ulonglong(0)
        k32.QueryUnbiasedInterruptTime(ctypes.byref(v))
        return k32.GetTickCount64() / 1000.0, v.value / 1e7
    return time.clock_gettime(time.CLOCK_BOOTTIME), time.clock_gettime(time.CLOCK_MONOTONIC)


def lire_reference(p: Path) -> tuple[str, str]:
    """Texte de référence et son codage : UTF-8 attendu ; à défaut, Windows-1252 (ancien Bloc-notes), signalé."""
    data = Path(p).read_bytes()
    try:
        return data.decode("utf-8-sig"), "utf-8"
    except UnicodeDecodeError:
        return data.decode("cp1252", errors="replace"), "windows-1252"

