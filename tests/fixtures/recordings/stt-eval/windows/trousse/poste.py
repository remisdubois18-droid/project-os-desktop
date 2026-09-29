"""
Chantier M, mission 3 — description du poste de mesure (sans droits d'administrateur).

Relève : processeur (nom, cœurs, fils, AVX, AVX2, AVX-512), mémoire (visible et installée : une limite « Mémoire
maximale » apparaît comme un écart), disques (type), version de Windows, alimentation (secteur ou batterie, mode
d'alimentation), antivirus déclaré au Centre de sécurité, carte graphique (notée, jamais utilisée), machine virtuelle.
Ne relève ni le nom du poste, ni le nom de l'utilisateur, ni aucune adresse.
"""
import json
import os
import platform
import subprocess

from commun import WINDOWS


def _powershell(commande: str):
    """Commande PowerShell en ligne (cmdlets intégrées, aucun script), résultat JSON ; None si indisponible."""
    try:
        r = subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive", "-Command", commande + " | ConvertTo-Json -Compress -Depth 3"],
            capture_output=True, text=True, timeout=60, stdin=subprocess.DEVNULL, creationflags=0x08000000,  # CREATE_NO_WINDOW
        )
        return json.loads(r.stdout) if r.returncode == 0 and r.stdout.strip() else None
    except (OSError, ValueError, subprocess.TimeoutExpired):
        return None


def _liste(v):
    return [] if v is None else v if isinstance(v, list) else [v]


def instructions_numpy() -> dict:
    """Jeu d'instructions vu par numpy (cpuid et xgetbv, hors ligne) : recoupe la réponse de Windows (TW-8)."""
    try:
        from numpy._core._multiarray_umath import __cpu_features__ as f
    except ImportError:
        return {}
    return {"avx": bool(f.get("AVX")), "avx2": bool(f.get("AVX2")), "avx512f": bool(f.get("AVX512F"))}


def _recouper(proc: dict) -> dict:
    n = instructions_numpy()
    if not n:
        proc["avx512f_retenu"] = None
        return proc
    proc["numpy"] = n
    desaccord = [k for k in ("avx", "avx2", "avx512f") if k in proc and proc[k] is not None and proc[k] != n[k]]
    proc["desaccord_windows_numpy"] = desaccord
    proc["avx512f_retenu"] = n["avx512f"]  # cpuid fait foi ; un désaccord est signalé
    return proc


def decrire() -> dict:
    d = _windows() if WINDOWS else _linux()
    d["processeur"] = _recouper(d["processeur"])
    return d


def _windows() -> dict:
    import ctypes
    import winreg
    from ctypes import wintypes

    from surveillance import memoire_systeme

    k32 = ctypes.WinDLL("kernel32")
    k32.IsProcessorFeaturePresent.argtypes = [wintypes.DWORD]
    k32.IsProcessorFeaturePresent.restype = wintypes.BOOL

    def cle(chemin: str, nom: str):
        try:
            with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, chemin) as k:
                return winreg.QueryValueEx(k, nom)[0]
        except OSError:
            return None

    cv = r"SOFTWARE\Microsoft\Windows NT\CurrentVersion"
    build = int(cle(cv, "CurrentBuildNumber") or 0)
    # Contrôle intelligent des applications (Windows 11) : 0 désactivé, 1 activé, 2 évaluation (lecture seule, TW-6).
    sac = cle(r"SYSTEM\CurrentControlSet\Control\CI\Policy", "VerifiedAndReputablePolicyState")
    installee = ctypes.c_ulonglong(0)
    ok_inst = k32.GetPhysicallyInstalledSystemMemory(ctypes.byref(installee))
    total, dispo = memoire_systeme()

    class _SPS(ctypes.Structure):
        _fields_ = [("ACLineStatus", ctypes.c_ubyte), ("BatteryFlag", ctypes.c_ubyte), ("BatteryLifePercent", ctypes.c_ubyte), ("SystemStatusFlag", ctypes.c_ubyte), ("BatteryLifeTime", wintypes.DWORD), ("BatteryFullLifeTime", wintypes.DWORD)]

    sps = _SPS()
    k32.GetSystemPowerStatus(ctypes.byref(sps))
    proc = _powershell("Get-CimInstance Win32_Processor | Select-Object Name,NumberOfCores,NumberOfLogicalProcessors,MaxClockSpeed")
    systeme = _powershell("Get-CimInstance Win32_ComputerSystem | Select-Object Manufacturer,Model,HypervisorPresent")
    disques = _powershell("Get-PhysicalDisk | Select-Object MediaType,BusType,Size")
    video = _powershell("Get-CimInstance Win32_VideoController | Select-Object Name")
    av = _powershell("Get-CimInstance -Namespace root/SecurityCenter2 -ClassName AntiVirusProduct | Select-Object displayName")
    try:
        schema = subprocess.run(["powercfg", "/getactivescheme"], capture_output=True, text=True, timeout=30, stdin=subprocess.DEVNULL).stdout.strip()
        schema = schema[schema.find("(") + 1 : schema.rfind(")")] if "(" in schema else None
    except (OSError, subprocess.TimeoutExpired):
        schema = None
    p0 = _liste(proc)[0] if proc else {}
    return {
        "systeme": "Windows",
        # « ProductName » dit « Windows 10 » sous Windows 11 : la génération se déduit du numéro de build (TW-18).
        "windows": {"generation": "11" if build >= 22000 else "10", "edition": cle(cv, "EditionID"), "version": cle(cv, "DisplayVersion"), "build": platform.version()},
        "controle_intelligent_applications": {0: "désactivé", 1: "activé", 2: "évaluation"}.get(sac, "inconnu"),
        "processeur": {
            "nom": (cle(r"HARDWARE\DESCRIPTION\System\CentralProcessor\0", "ProcessorNameString") or "").strip(),
            "coeurs": p0.get("NumberOfCores"),
            "fils": p0.get("NumberOfLogicalProcessors") or os.cpu_count(),
            "frequence_max_mhz": p0.get("MaxClockSpeed"),
            # IsProcessorFeaturePresent : 39 AVX, 40 AVX2, 41 AVX-512F (Windows récents ; « faux » si Windows ne connaît pas la fonction).
            "avx": bool(k32.IsProcessorFeaturePresent(39)),
            "avx2": bool(k32.IsProcessorFeaturePresent(40)),
            "avx512f": bool(k32.IsProcessorFeaturePresent(41)),
        },
        "memoire": {"visible_mo": round(total / 1e6), "installee_mo": round(installee.value * 1024 / 1e6) if ok_inst else None, "disponible_au_debut_mo": round(dispo / 1e6)},
        "disques": [{"type": d.get("MediaType"), "bus": d.get("BusType"), "taille_go": round((d.get("Size") or 0) / 1e9)} for d in _liste(disques)],
        "alimentation": {"secteur": {0: False, 1: True}.get(sps.ACLineStatus), "batterie_presente": None if sps.BatteryFlag == 255 else not sps.BatteryFlag & 128, "schema": schema},
        "antivirus": [a.get("displayName") for a in _liste(av)],
        "cartes_graphiques": [v.get("Name") for v in _liste(video)],
        # « HypervisorPresent » est vrai aussi sur un poste physique où la sécurité par virtualisation est active : indice,
        # pas preuve d'une machine virtuelle (TW-18) ; la réponse du propriétaire (configuration « 3 ») fait foi.
        "machine": {"fabricant": (systeme or {}).get("Manufacturer"), "modele": (systeme or {}).get("Model"), "hyperviseur_present_indice": (systeme or {}).get("HypervisorPresent")},
    }


def _linux() -> dict:
    from surveillance import memoire_systeme

    info = {}
    with open("/proc/cpuinfo", encoding="utf-8") as f:
        for line in f:
            if ":" in line:
                k, v = (x.strip() for x in line.split(":", 1))
                info.setdefault(k, v)
    flags = set(info.get("flags", "").split())
    total, dispo = memoire_systeme()
    return {
        "systeme": "Linux (essai de la trousse, non Windows)",
        "noyau": platform.release(),
        "processeur": {"nom": info.get("model name"), "fils": os.cpu_count(), "avx": "avx" in flags, "avx2": "avx2" in flags, "avx512f": "avx512f" in flags},
        "memoire": {"visible_mo": round(total / 1e6), "disponible_au_debut_mo": round(dispo / 1e6)},
    }


if __name__ == "__main__":
    print(json.dumps(decrire(), ensure_ascii=False, indent=1))
