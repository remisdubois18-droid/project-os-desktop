"""
Chantier M, mission 3 — taux d'erreur sur les mots (TEM, « WER ») des mesures de `run_model.py`.

Normalisation identique pour la référence et le texte produit : minuscules, apostrophes et traits d'union en espaces,
ponctuation retirée, nombres écrits en chiffres convertis en lettres (français de France : milliers groupés, millions,
milliards, décimales « virgule », heures « 14 h 30 », « 1er »), hésitations (« euh », « hum »…) retirées des deux côtés
(corrections TW-12 de la revue de la trousse Windows, 2026-09-29), espaces réduits. TEM =
(substitutions + suppressions + insertions) / mots de la référence, cumulés par condition.

Usage : python score.py <dossier des mesures> > tableau.md
"""
import json
import re
import sys
import unicodedata
from pathlib import Path

UNITS = "zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize".split()
TENS = {2: "vingt", 3: "trente", 4: "quarante", 5: "cinquante", 6: "soixante", 8: "quatre vingt"}


def below_100(n: int) -> str:
    if n < 17:
        return UNITS[n]
    if n < 20:
        return "dix " + UNITS[n - 10]
    t, u = divmod(n, 10)
    if t in (7, 9):
        base = "soixante" if t == 7 else "quatre vingt"
        rest = 10 + u
        return base + (" et " if rest == 11 and t == 7 else " ") + below_100(rest)
    word = TENS[t]
    if u == 0:
        return word + ("s" if t == 8 else "")
    return word + (" et " if u == 1 and t != 8 else " ") + UNITS[u]


def number_words(n: int, invariable: bool = False) -> str:
    """Nombre en lettres ; `invariable` : devant « mille » (« quatre cent mille », « quatre-vingt mille »)."""
    if n < 100:
        w = below_100(n)
        return w[:-1] if invariable and w == "quatre vingts" else w
    if n < 1000:
        h, r = divmod(n, 100)
        head = "cent" if h == 1 else UNITS[h] + " cent" + ("s" if r == 0 and not invariable else "")
        return head + (" " + number_words(r, invariable) if r else "")
    if n < 1_000_000:
        th, r = divmod(n, 1000)
        head = "mille" if th == 1 else number_words(th, invariable=True) + " mille"
        return head + (" " + number_words(r) if r else "")
    for unite, nom in ((10**9, "milliard"), (10**6, "million")):
        if n >= unite:
            q, r = divmod(n, unite)
            if q >= 1000 and unite == 10**9:
                break
            head = number_words(q) + " " + nom + ("s" if q > 1 else "")
            return head + (" " + number_words(r) if r else "")
    return " ".join(UNITS[int(c)] for c in str(n))


# Hésitations retirées des deux côtés (référence et texte produit) : les consignes de transcription ne les font pas
# écrire, et un moteur qui les écrit n'est pas pénalisé (revue de la trousse Windows, TW-12).
HESITATIONS = {"euh", "heu", "euhm", "hum", "hmm", "hm", "mmh", "mh"}


def _heures(m: re.Match) -> str:
    h = int(m.group(1))
    mots = ("une heure" if h == 1 else number_words(h) + " heures")
    return f" {mots} " + (number_words(int(m.group(2))) + " " if m.group(2) else "")


def jonctions(text: str) -> str:
    """Étapes qui joignent plusieurs mots : milliers séparés par une espace (« 1 500 000 ») et heures (« 14 h 30 »).
    Tout le reste de la normalisation agit mot par mot (la trousse Windows s'en sert pour étiqueter les mots)."""
    t = re.sub(r"\b\d{1,3}(?:[ \u202f\u00a0]\d{3})+\b", lambda m: re.sub(r"\D", "", m.group()), text)
    return re.sub(r"\b(\d{1,2}) ?h ?(\d{2})?\b", _heures, t, flags=re.IGNORECASE)


def normalize(text: str) -> list[str]:
    t = jonctions(unicodedata.normalize("NFC", text)).lower().replace("\u2019", "'").replace("œ", "oe")
    t = re.sub(r"\b1(?:er|re|ère)\b", lambda m: "premier" if m.group(0) == "1er" else "première", t)
    t = re.sub(r"(\d),(\d)", r"\1 virgule \2", t)  # « 3,5 » → « trois virgule cinq »
    t = re.sub(r"\d+", lambda m: " " + number_words(int(m.group())) + " ", t)
    t = t.replace("%", " pour cent ").replace("€", " euros ")
    t = re.sub(r"['\-]", " ", t)
    t = re.sub(r"[^\w\s]", " ", t)
    return [w for w in t.split() if w not in HESITATIONS]


def edits(ref: list[str], hyp: list[str]) -> int:
    prev = list(range(len(hyp) + 1))
    for i, r in enumerate(ref, 1):
        cur = [i] + [0] * len(hyp)
        for j, h in enumerate(hyp, 1):
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (r != h))
        prev = cur
    return prev[-1]


def main() -> None:
    rows = []
    for f in sorted(Path(sys.argv[1]).glob("*-t*.json")):
        d = json.loads(f.read_text(encoding="utf-8"))
        by: dict[str, list[float]] = {}
        for r in d["results"]:
            ref, hyp = normalize(r["ref"]), normalize(r["hyp"])
            s = by.setdefault(r["cond"], [0, 0, 0.0, 0.0])
            s[0] += edits(ref, hyp)
            s[1] += len(ref)
            s[2] += r["compute_s"]
            s[3] += r["seconds"]
        rows.append((d["model"], d["threads"], d["load_s"], d["rss_peak_kb"] / 1024, by))
    conds = ["reel-common-voice", "synthese-propre", "synthese-bruitee", "long"]
    print("| Modèle | Fils | Chargement (s) | Mémoire max (Mo) | " + " | ".join(f"TEM {c} (mots)" for c in conds) + " | Facteur temps réel (tous extraits) |")
    print("|" + "---|" * (5 + len(conds)))
    for model, th, load_s, rss, by in rows:
        cells = []
        for c in conds:
            if c in by:
                e, n, _, _ = by[c]
                cells.append(f"{100 * e / n:.1f} % ({n})")
            else:
                cells.append("—")
        comp = sum(v[2] for v in by.values())
        dur = sum(v[3] for v in by.values())
        print(f"| {model} | {th} | {load_s:.1f} | {rss:.0f} | " + " | ".join(cells) + f" | {comp / dur:.3f} |")


if __name__ == "__main__":
    main()
