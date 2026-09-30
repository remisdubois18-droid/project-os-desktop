"""
Chantier M, mission 3 — surveillance d'un processus de moteur de transcription, depuis son processus parent.

Mesure, toutes les 0,25 s : temps processeur consommé (utilisateur + noyau), mémoire de travail, mémoire engagée
(Windows : pic de « PagefileUsage », c'est-à-dire la mémoire privée engagée), mémoire physique encore disponible sur le
poste, et toute connexion réseau ouverte par le processus (tables TCP et UDP du système, sans droits
d'administrateur). À la fin : pics de mémoire donnés par le système, durée, charge moyenne et pointe (fenêtres de 1 s).

Limite : une tentative de connexion plus brève que l'intervalle de relevé peut échapper à la table ; la mesure hors ligne
se fait donc réseau coupé, et ce relevé la complète.
"""
import os
import socket
import struct
import subprocess
import time

from commun import WINDOWS, horloges

INTERVALLE = 0.25
BELOW_NORMAL_PRIORITY_CLASS = 0x00004000

if WINDOWS:
    import ctypes
    from ctypes import wintypes

    _k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    _psapi = ctypes.WinDLL("psapi", use_last_error=True)
    _iphlp = ctypes.WinDLL("iphlpapi", use_last_error=True)

    class _PMC(ctypes.Structure):
        _fields_ = [
            ("cb", wintypes.DWORD),
            ("PageFaultCount", wintypes.DWORD),
            ("PeakWorkingSetSize", ctypes.c_size_t),
            ("WorkingSetSize", ctypes.c_size_t),
            ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
            ("QuotaPagedPoolUsage", ctypes.c_size_t),
            ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
            ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
            ("PagefileUsage", ctypes.c_size_t),
            ("PeakPagefileUsage", ctypes.c_size_t),
            ("PrivateUsage", ctypes.c_size_t),
        ]

    class _MEM(ctypes.Structure):
        _fields_ = [
            ("dwLength", wintypes.DWORD),
            ("dwMemoryLoad", wintypes.DWORD),
            ("ullTotalPhys", ctypes.c_ulonglong),
            ("ullAvailPhys", ctypes.c_ulonglong),
            ("ullTotalPageFile", ctypes.c_ulonglong),
            ("ullAvailPageFile", ctypes.c_ulonglong),
            ("ullTotalVirtual", ctypes.c_ulonglong),
            ("ullAvailVirtual", ctypes.c_ulonglong),
            ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
        ]

    _psapi.GetProcessMemoryInfo.argtypes = [wintypes.HANDLE, ctypes.POINTER(_PMC), wintypes.DWORD]
    _psapi.GetProcessMemoryInfo.restype = wintypes.BOOL
    _k32.GetProcessTimes.argtypes = [wintypes.HANDLE] + [ctypes.POINTER(wintypes.FILETIME)] * 4
    _k32.GetProcessTimes.restype = wintypes.BOOL
    _k32.WaitForSingleObject.argtypes = [wintypes.HANDLE, wintypes.DWORD]
    _k32.WaitForSingleObject.restype = wintypes.DWORD
    _k32.GlobalMemoryStatusEx.argtypes = [ctypes.POINTER(_MEM)]
    _k32.GlobalMemoryStatusEx.restype = wintypes.BOOL
    _k32.GetExitCodeProcess.argtypes = [wintypes.HANDLE, ctypes.POINTER(wintypes.DWORD)]
    _k32.GetExitCodeProcess.restype = wintypes.BOOL
    for _f in (_iphlp.GetExtendedTcpTable, _iphlp.GetExtendedUdpTable):
        _f.argtypes = [ctypes.c_void_p, ctypes.POINTER(wintypes.DWORD), wintypes.BOOL, wintypes.ULONG, ctypes.c_int, wintypes.ULONG]
        _f.restype = wintypes.DWORD

    _k32.GetSystemTimes.argtypes = [ctypes.POINTER(wintypes.FILETIME)] * 3
    _k32.GetSystemTimes.restype = wintypes.BOOL

    def temps_systeme() -> tuple[float, float]:
        """(temps processeur occupé de tout le poste, temps total), en secondes cumulées sur tous les processeurs."""
        idle, kern, user = (wintypes.FILETIME() for _ in range(3))
        _k32.GetSystemTimes(ctypes.byref(idle), ctypes.byref(kern), ctypes.byref(user))
        i, k, u = _ft(idle), _ft(kern), _ft(user)  # le temps noyau comprend le temps inactif
        return k + u - i, k + u

    def memoire_systeme() -> tuple[int, int]:
        """(mémoire physique totale visible, disponible), en octets."""
        m = _MEM()
        m.dwLength = ctypes.sizeof(_MEM)
        _k32.GlobalMemoryStatusEx(ctypes.byref(m))
        return m.ullTotalPhys, m.ullAvailPhys

    def _ft(ft) -> float:
        return ((ft.dwHighDateTime << 32) | ft.dwLowDateTime) / 1e7

    def _releve(handle) -> dict:
        pmc = _PMC()
        pmc.cb = ctypes.sizeof(_PMC)
        _psapi.GetProcessMemoryInfo(handle, ctypes.byref(pmc), pmc.cb)
        c, e, k, u = (wintypes.FILETIME() for _ in range(4))
        _k32.GetProcessTimes(handle, ctypes.byref(c), ctypes.byref(e), ctypes.byref(k), ctypes.byref(u))
        return {"cpu": _ft(k) + _ft(u), "travail": pmc.WorkingSetSize, "pic_travail": pmc.PeakWorkingSetSize, "pic_engagee": pmc.PeakPagefileUsage}

    def _table(fn, af: int, classe: int) -> bytes:
        taille = wintypes.DWORD(0)
        fn(None, ctypes.byref(taille), False, af, classe, 0)
        for _ in range(4):
            buf = ctypes.create_string_buffer(taille.value + 4096)
            taille = wintypes.DWORD(len(buf))
            if fn(buf, ctypes.byref(taille), False, af, classe, 0) == 0:
                return buf.raw[: taille.value]
        return b""

    def connexions(pid: int) -> set:
        """Sockets du processus : ('tcp', état, adresse distante) et ('udp', port local)."""
        vus = set()
        raw = _table(_iphlp.GetExtendedTcpTable, socket.AF_INET, 5)  # TCP_TABLE_OWNER_PID_ALL
        if raw:
            (n,) = struct.unpack_from("<I", raw, 0)
            for i in range(n):
                st, _la, _lp, ra, rp, p = struct.unpack_from("<6I", raw, 4 + 24 * i)
                if p == pid:
                    vus.add(("tcp", "écoute" if st == 2 else "connexion", f"{socket.inet_ntoa(struct.pack('<I', ra))}:{socket.ntohs(rp & 0xFFFF)}"))
        raw = _table(_iphlp.GetExtendedTcpTable, 23, 5)  # AF_INET6
        if raw:
            (n,) = struct.unpack_from("<I", raw, 0)
            for i in range(n):
                _la, _ls, _lp, ra, _rs, rp, st, p = struct.unpack_from("<16sII16sIIII", raw, 4 + 56 * i)
                if p == pid:
                    vus.add(("tcp", "écoute" if st == 2 else "connexion", f"[{socket.inet_ntop(socket.AF_INET6, ra)}]:{socket.ntohs(rp & 0xFFFF)}"))
        for af, taille, fmt in ((socket.AF_INET, 12, "<3I"), (23, 28, "<16sIII")):
            raw = _table(_iphlp.GetExtendedUdpTable, af, 1)  # UDP_TABLE_OWNER_PID
            if raw:
                (n,) = struct.unpack_from("<I", raw, 0)
                for i in range(n):
                    row = struct.unpack_from(fmt, raw, 4 + taille * i)
                    if row[-1] == pid:
                        vus.add(("udp", "port local", str(socket.ntohs(row[-2] & 0xFFFF))))
        return vus

else:  # Linux : essai de la trousse par M (valeurs étiquetées « Linux »)

    def memoire_systeme() -> tuple[int, int]:
        v = {}
        with open("/proc/meminfo", encoding="ascii") as f:
            for line in f:
                k, rest = line.split(":", 1)
                v[k] = int(rest.split()[0]) * 1024
        return v["MemTotal"], v["MemAvailable"]

    def temps_systeme() -> tuple[float, float]:
        with open("/proc/stat", encoding="ascii") as f:
            v = [int(x) for x in f.readline().split()[1:]]
        hz = os.sysconf("SC_CLK_TCK")
        total = sum(v[:8])
        return (total - v[3] - v[4]) / hz, total / hz

    def _releve_linux(pid: int) -> dict | None:
        try:
            with open(f"/proc/{pid}/stat", encoding="ascii") as f:
                parts = f.read().rsplit(")", 1)[1].split()
            cpu = (int(parts[11]) + int(parts[12])) / os.sysconf("SC_CLK_TCK")
            st = {}
            with open(f"/proc/{pid}/status", encoding="ascii") as f:
                for line in f:
                    k, rest = line.split(":", 1)
                    st[k] = rest.strip()
            kb = lambda k: int(st[k].split()[0]) * 1024 if k in st else 0  # noqa: E731
            return {"cpu": cpu, "travail": kb("VmRSS"), "pic_travail": kb("VmHWM"), "pic_engagee": None}
        except (FileNotFoundError, ProcessLookupError, IndexError, ValueError):
            return None

    def connexions(pid: int) -> set:
        vus = set()
        try:
            inodes = {os.readlink(f"/proc/{pid}/fd/{fd}")[8:-1] for fd in os.listdir(f"/proc/{pid}/fd") if os.readlink(f"/proc/{pid}/fd/{fd}").startswith("socket:")}
        except (FileNotFoundError, ProcessLookupError, PermissionError):
            return vus
        for proto in ("tcp", "tcp6", "udp", "udp6"):
            try:
                with open(f"/proc/net/{proto}", encoding="ascii") as f:
                    next(f)
                    for line in f:
                        c = line.split()
                        if c[9] in inodes:
                            vus.add((proto[:3], "écoute" if c[3] == "0A" and proto.startswith("tcp") else "connexion", c[2]))
            except FileNotFoundError:
                pass
        return vus


def lancer(cmd: list[str], *, cwd=None, stdout=None, stderr=None, priorite_basse: bool = False, env=None) -> subprocess.Popen:
    kw = {}
    if WINDOWS:
        kw["creationflags"] = BELOW_NORMAL_PRIORITY_CLASS if priorite_basse else 0
    elif priorite_basse:
        kw["preexec_fn"] = lambda: os.nice(10)
    return subprocess.Popen(cmd, cwd=cwd, stdin=subprocess.DEVNULL, stdout=stdout or subprocess.DEVNULL, stderr=stderr or subprocess.DEVNULL, env=env, **kw)


def surveiller(proc: subprocess.Popen, echeance: float | None = None) -> dict:
    """Suit `proc` jusqu'à sa fin (ou jusqu'à `echeance`, instant `time.time()` où il est arrêté) ; renvoie les mesures
    (octets, secondes, pourcentages de tout le processeur), la charge de tout le poste pendant l'exécution (TW-9) et le
    temps passé en veille ou suspendu (TW-1)."""
    ncpu = os.cpu_count() or 1
    t0 = time.perf_counter()
    h0 = horloges()
    s0 = temps_systeme()
    arrete = False
    dernier_t, trous = 0.0, 0.0
    points: list[tuple[float, float]] = []
    cpu_max = 0.0
    pics = {"pic_travail": 0, "pic_engagee": 0}
    dispo_min = memoire_systeme()[1]
    sockets: set = set()
    code = None
    rusage = None
    while True:
        if WINDOWS:
            fini = _k32.WaitForSingleObject(int(proc._handle), int(INTERVALLE * 1000)) == 0
            r = _releve(int(proc._handle))
        else:
            pid, status, ru = os.wait4(proc.pid, os.WNOHANG)
            fini = pid != 0
            if fini:
                code = os.waitstatus_to_exitcode(status)
                rusage = ru
                r = None
            else:
                r = _releve_linux(proc.pid)
        t = time.perf_counter() - t0
        # Suspension quelle qu'en soit la cause (veille moderne, suspension des applications) : un trou de plus de 5 s
        # entre deux relevés de 0,25 s (TW2-7).
        if t - dernier_t > 5.0:
            trous += t - dernier_t - INTERVALLE
        dernier_t = t
        if r is not None:
            # Maxima des relevés : les compteurs d'un processus terminé ne sont pas garantis.
            cpu_max = max(cpu_max, r["cpu"])
            for k in pics:
                pics[k] = max(pics[k], r[k] or 0)
            points.append((t, r["cpu"]))
        if not fini:
            sockets |= connexions(proc.pid)
        dispo_min = min(dispo_min, memoire_systeme()[1])
        if fini:
            break
        if echeance is not None and time.time() >= echeance and not arrete:
            proc.terminate()  # relevé manuel : durée demandée atteinte
            arrete = True
        if not WINDOWS:
            time.sleep(INTERVALLE)
    duree = time.perf_counter() - t0
    h1 = horloges()
    s1 = temps_systeme()
    veille = max(0.0, (h1[0] - h0[0]) - (h1[1] - h0[1]))
    occupe_sys = (s1[0] - s0[0]) / max(s1[1] - s0[1], 1e-9) * 100
    if WINDOWS:
        ec = wintypes.DWORD()
        _k32.GetExitCodeProcess(int(proc._handle), ctypes.byref(ec))
        code = ec.value
        proc.wait()
        cpu_total = cpu_max
        pic_travail = pics["pic_travail"]
        pic_engagee = pics["pic_engagee"]
    else:
        proc.returncode = code
        cpu_total = rusage.ru_utime + rusage.ru_stime
        pic_travail = rusage.ru_maxrss * 1024
        pic_engagee = None
    pointe = 0.0
    j = 0
    for i in range(len(points)):
        while j < i and points[i][0] - points[j + 1][0] >= 1.0:
            j += 1
        dt = points[i][0] - points[j][0]
        if dt >= 1.0:
            pointe = max(pointe, min(100.0, (points[i][1] - points[j][1]) / dt / ncpu * 100))
    cpu_moyen = cpu_total / max(duree, 1e-9) / ncpu * 100
    return {
        "arrete_a_l_echeance": arrete,
        "veille_s": round(veille, 1),
        "suspension_soupconnee_s": round(trous, 1),
        "cpu_systeme_moyen_pct": round(occupe_sys, 1),
        "cpu_autres_processus_moyen_pct": round(max(0.0, occupe_sys - cpu_moyen), 1),
        "code_sortie": code,
        "duree_s": round(duree, 3),
        "cpu_s": round(cpu_total, 3),
        "cpu_moyen_pct": round(cpu_total / max(duree, 1e-9) / ncpu * 100, 1),
        "cpu_pointe_pct": round(pointe, 1),
        "processeurs_logiques": ncpu,
        "memoire_pic_travail_mo": round(pic_travail / 1e6, 1),
        "memoire_pic_engagee_mo": None if pic_engagee is None else round(pic_engagee / 1e6, 1),
        "memoire_dispo_min_mo": round(dispo_min / 1e6),
        "reseau": {
            "connexions_tcp": sum(1 for s in sockets if s[0] == "tcp" and s[1] == "connexion"),
            "ecoutes_tcp": sum(1 for s in sockets if s[0] == "tcp" and s[1] == "écoute"),
            "sockets_udp": sum(1 for s in sockets if s[0] == "udp"),
            "distants": sorted({s[2] for s in sockets if s[1] == "connexion"}),
        },
    }
