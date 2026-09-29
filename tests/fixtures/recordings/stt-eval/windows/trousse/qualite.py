"""
Chantier M, mission 3 — qualité : taux d'erreur sur les mots (TEM) avec la normalisation de `score.py`, incertitude,
remarques (nombres, noms propres, texte inventé sur le silence ou le bruit). Ne renvoie que des chiffres.

- TEM = (substitutions + suppressions + insertions) / mots de la référence ; même normalisation que l'évaluation Linux
  (`score.normalize`, vérifiée mot pour mot ici).
- Alignement complet (programmation dynamique vectorisée) pour compter S, D, I et savoir quels mots de la référence
  sont justes.
- Incertitude : intervalle à 95 % par tirage avec remise (1 000 tirages) d'unités : chaque extrait pour les extraits
  courts ; des blocs de 50 mots consécutifs de la référence pour un long enregistrement.
- Nombres : mots de la référence issus d'un nombre en chiffres ou mots de nombre (deux… mille ; « un », « une » et
  « neuf » exclus, ambigus) ; noms propres (approximation) : mots à majuscule hors début de phrase, ou en début de phrase
  quand le mot n'apparaît jamais en minuscules dans les références. Part de ces mots reconnus exactement.
"""
import re
import unicodedata

import numpy as np

from score import jonctions, normalize

BLOC = 50
TIRAGES = 1000
NOMBRES = set(
    "zéro deux trois quatre cinq six sept huit dix onze douze treize quatorze quinze seize vingt vingts trente quarante "
    "cinquante soixante cent cents mille million millions milliard milliards".split()
)


# Mots courants en début de phrase, jamais comptés comme noms propres.
COURANTS = set(
    "il elle ils elles on nous vous je tu j c ce cet cette ces cela ça ceci celui celle chaque certains certaines tout tous "
    "toute toutes pour mais donc si quand comme enfin ensuite puis alors oui non voici voilà merci bonjour bonsoir au aux "
    "du des les le la l un une en dans sur avec sans par est sont a ont y avez avons ai as et ou où qui que quoi quel "
    "quelle quels quelles d de après avant depuis pendant selon notre nos votre vos leur leurs mon ma mes ton ta tes son "
    "sa ses".split()
)


def minuscules(textes: list[str]) -> set[str]:
    """Mots rencontrés en minuscules dans les références, plus les mots courants (pour reconnaître un nom propre en
    début de phrase)."""
    return {w for t in textes for w in unicodedata.normalize("NFC", t).split() if w[:1].islower()} | COURANTS


def normaliser_etiquete(texte: str, connus: set[str] = frozenset()) -> tuple[list[str], list[str]]:
    """Mêmes mots que `score.normalize`, avec une étiquette par mot : 'nombre', 'nom' ou ''.

    Les étapes de `score.normalize` qui joignent plusieurs mots (`score.jonctions` : milliers, heures) sont faites
    d'abord, sur le texte non mis en minuscules ; le reste de la normalisation agit mot par mot."""
    t = jonctions(unicodedata.normalize("NFC", texte))
    brut = t.split()
    mots, etiquettes = [], []
    for i, tok in enumerate(brut):
        debut_phrase = i == 0 or brut[i - 1][-1:] in ".!?:«"
        tete = re.split(r"[’'-]", re.sub(r"[^\w'’-]", "", tok).lower())[0]
        nom = tok[:1].isupper() and (not debut_phrase or tete not in connus)
        n = normalize(tok)
        mots += n
        if re.search(r"\d", tok):
            etiquettes += ["nombre"] * len(n)
        else:
            etiquettes += ["nombre" if w in NOMBRES else "nom" if nom else "" for w in n]
    attendu = normalize(texte)
    if mots != attendu:  # garde-fou : la normalisation de référence prime
        return attendu, [""] * len(attendu)
    return mots, etiquettes


CELLULES_MAX = 150_000_000  # au-delà (plus de ~3 h de parole), distance seule : pas de détail ni d'intervalle


def aligner(ref: list[str], hyp: list[str]) -> tuple[int, int, int, list[bool] | None]:
    """(substitutions, suppressions, insertions, juste[i] pour chaque mot de la référence).

    Au-delà de CELLULES_MAX : (erreurs, 0, 0, None) — distance seule."""
    n, m = len(ref), len(hyp)
    if n == 0:
        return 0, 0, m, []
    if m == 0:
        return 0, n, 0, [False] * n
    vocab = {w: k for k, w in enumerate(set(ref) | set(hyp))}
    h = np.array([vocab[w] for w in hyp])
    ar = np.arange(m + 1)
    prev = ar.copy()
    chemin = (n + 1) * (m + 1) <= CELLULES_MAX
    choix = np.zeros((n + 1 if chemin else 1, m + 1), dtype=np.uint8)  # 0 diagonale, 1 haut (suppression), 2 gauche
    choix[0, 1:] = 2
    for i in range(1, n + 1):
        cout = (h != vocab[ref[i - 1]]).astype(np.int64)
        diag = prev[:-1] + cout
        haut = prev[1:] + 1
        base = np.empty(m + 1, dtype=np.int64)
        base[0] = i
        base[1:] = np.minimum(diag, haut)
        cur = np.minimum.accumulate(base - ar) + ar
        if chemin:
            c = np.where(diag <= haut, 0, 1).astype(np.uint8)
            choix[i, 1:] = np.where(cur[1:] < base[1:], 2, c)
            choix[i, 0] = 1
        prev = cur
    if not chemin:
        return int(prev[-1]), 0, 0, None
    s = d = ins = 0
    juste = [False] * n
    i, j = n, m
    while i > 0 or j > 0:
        c = choix[i, j]
        if c == 0:
            if ref[i - 1] == hyp[j - 1]:
                juste[i - 1] = True
            else:
                s += 1
            i, j = i - 1, j - 1
        elif c == 1:
            d += 1
            i -= 1
        else:
            ins += 1
            j -= 1
    assert s + d + ins == int(prev[-1])
    return s, d, ins, juste


UNITES_MIN = 20  # en dessous, intervalle « non calculé » (TW-13)


def intervalle(unites: list[tuple[int, int]], graine: int = 20260929) -> tuple[float, float] | None:
    """Intervalle à 95 % du TEM par tirage avec remise des unités (erreurs, mots). Pour un long enregistrement, les
    unités sont des blocs du même enregistrement : incertitude **intra-enregistrement** (variabilité du texte), pas
    celle d'un autre enregistrement ou d'un autre poste."""
    if len(unites) < UNITES_MIN:
        return None
    e = np.array([u[0] for u in unites], dtype=float)
    w = np.array([u[1] for u in unites], dtype=float)
    rng = np.random.default_rng(graine)
    idx = rng.integers(0, len(unites), size=(TIRAGES, len(unites)))
    tem = e[idx].sum(axis=1) / np.maximum(w[idx].sum(axis=1), 1)
    return round(float(np.percentile(tem, 2.5)) * 100, 1), round(float(np.percentile(tem, 97.5)) * 100, 1)


def evaluer(paires: list[tuple[str, str]], long: bool) -> dict:
    """Paires (référence, texte produit) d'une condition ; `long` : unités = blocs de mots plutôt qu'extraits."""
    tot = {"mots": 0, "S": 0, "D": 0, "I": 0}
    unites = []
    marques = {"nombre": [0, 0], "nom": [0, 0]}
    connus = {re.split(r"[’'-]", re.sub(r"[^\w'’-]", "", w).lower())[0] for w in minuscules([r for r, _ in paires])}
    for ref_txt, hyp_txt in paires:
        ref, et = normaliser_etiquete(ref_txt, connus)
        lettres = [c for c in ref_txt if c.isalpha()]
        if lettres and sum(c.isupper() for c in lettres) > 0.8 * len(lettres):
            et = ["" if x == "nom" else x for x in et]  # référence tout en majuscules : noms propres non repérables
        hyp = normalize(hyp_txt)
        s, d, ins, juste = aligner(ref, hyp)
        if juste is None:
            long = False
            juste = [False] * len(ref)
        tot["mots"] += len(ref)
        tot["S"] += s
        tot["D"] += d
        tot["I"] += ins
        for k in marques:
            idx = [i for i, e in enumerate(et) if e == k]
            marques[k][0] += sum(juste[i] for i in idx)
            marques[k][1] += len(idx)
        if long:
            # Blocs de BLOC mots de la référence ; les insertions sont réparties au prorata des mots du bloc.
            for b in range(0, len(ref), BLOC):
                nb = min(BLOC, len(ref) - b)
                faux = sum(1 for i in range(b, b + nb) if not juste[i])
                unites.append((faux + ins * nb / max(len(ref), 1), nb))
        else:
            unites.append((s + d + ins, len(ref)))
    erreurs = tot["S"] + tot["D"] + tot["I"]
    return {
        "mots_reference": tot["mots"],
        "tem_pct": round(100 * erreurs / max(tot["mots"], 1), 1),
        "intervalle_95_pct": intervalle(unites),
        "unites_intervalle": len(unites),
        "substitutions": tot["S"],
        "suppressions": tot["D"],
        "insertions": tot["I"],
        "nombres_justes": marques["nombre"],
        "noms_propres_justes": marques["nom"],
    }


def mots_inventes(hyp: str) -> int:
    return len(normalize(hyp))
