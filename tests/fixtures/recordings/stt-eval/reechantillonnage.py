"""
Chantier M, mission 3 — lecture audio en flux et rééchantillonnage filtré vers 16 kHz mono (revue de la trousse,
TW-2 et TW-10).

- Lecture par blocs (`soundfile.blocks`) : la mémoire reste bornée (quelques dizaines de Mo) quelle que soit la durée
  de l'enregistrement.
- Rééchantillonnage par noyau sinc fenêtré (Kaiser, bêta 8,6), fréquence de coupure à 90 % de la moitié de la plus
  petite des deux fréquences (7,2 kHz vers 16 kHz) : les fréquences au-dessus de 8 kHz ne se replient plus dans la
  bande de la parole, contrairement à l'interpolation linéaire utilisée par la première mesure Linux.
- Calcul en float32 par paquets de sorties, en flux (historique conservé entre les blocs).
"""
import math

import numpy as np

SR = 16000
ZEROS = 12  # passages par zéro du noyau de chaque côté
BETA = 8.6
PAQUET = 8192  # sorties calculées ensemble


class Reechantillonneur:
    """Rééchantillonneur en flux de `sr_in` vers `sr_out` (mono, float32)."""

    def __init__(self, sr_in: int, sr_out: int = SR):
        self.sr_in, self.sr_out = int(sr_in), int(sr_out)
        self.identite = self.sr_in == self.sr_out
        self.pas = self.sr_in / self.sr_out  # position d'entrée par sortie
        self.fc = 0.9 * 0.5 * min(self.sr_in, self.sr_out) / self.sr_in  # cycles par échantillon d'entrée
        self.demi = int(math.ceil(ZEROS / (2 * self.fc)))
        self.k = np.arange(-self.demi + 1, self.demi + 1)  # décalages autour de floor(t)
        # Table polyphase : la partie fractionnaire de t = n·sr_in/sr_out ne prend que sr_out/pgcd valeurs.
        self.g = math.gcd(self.sr_in, self.sr_out)
        frac = np.arange(self.sr_out // self.g) * self.g / self.sr_out
        self.table = None if self.identite else self._noyau(self.k[None, :] - frac[:, None])
        self.buf = np.zeros(self.demi, dtype=np.float32)  # historique (zéros avant le début)
        self.base = -self.demi  # indice absolu de buf[0]
        self.n = 0  # prochaine sortie
        self.recus = 0  # échantillons d'entrée reçus

    def _noyau(self, d: np.ndarray) -> np.ndarray:
        x = np.clip(d / self.demi, -1.0, 1.0)
        fenetre = np.i0(BETA * np.sqrt(1.0 - x * x)) / np.i0(BETA)
        return (2 * self.fc * np.sinc(2 * self.fc * d) * fenetre).astype(np.float32)

    def _sorties(self, fin: int) -> np.ndarray:
        """Sorties dont le noyau tient dans les échantillons d'entrée d'indice < `fin`."""
        n_max = ((fin - 1 - self.demi) * self.sr_out) // self.sr_in + 1 if fin - 1 - self.demi >= 0 else 0
        morceaux = []
        while self.n < n_max:
            ns = np.arange(self.n, min(n_max, self.n + PAQUET), dtype=np.int64)
            num = ns * self.sr_in
            w = self.table[(num % self.sr_out) // self.g]
            pos = (num // self.sr_out)[:, None] + self.k[None, :]
            morceaux.append(np.einsum("ij,ij->i", self.buf[pos - self.base], w).astype(np.float32))
            self.n = int(ns[-1]) + 1
        # Historique : on garde ce qui sert encore à la prochaine sortie.
        garde = (self.n * self.sr_in) // self.sr_out - self.demi + 1
        if garde > self.base:
            self.buf = self.buf[garde - self.base :]
            self.base = garde
        return np.concatenate(morceaux) if morceaux else np.zeros(0, dtype=np.float32)

    def pousser(self, x: np.ndarray) -> np.ndarray:
        x = np.asarray(x, dtype=np.float32)
        self.recus += len(x)
        if self.identite:
            return x
        self.buf = np.concatenate([self.buf, x])
        return self._sorties(self.base + len(self.buf))

    def finir(self) -> np.ndarray:
        if self.identite:
            return np.zeros(0, dtype=np.float32)
        total = (self.recus * self.sr_out) // self.sr_in
        self.buf = np.concatenate([self.buf, np.zeros(2 * self.demi, dtype=np.float32)])
        out = self._sorties(self.base + len(self.buf))
        reste = total - (self.n - len(out))
        return out[: max(0, reste)]


def mono(bloc: np.ndarray) -> np.ndarray:
    return bloc.mean(axis=1).astype(np.float32) if bloc.ndim > 1 else bloc.astype(np.float32)


def blocs_16k(chemin: str, secondes: float = 10.0):
    """Blocs 16 kHz mono float32 d'un fichier audio, lus et rééchantillonnés en flux."""
    import soundfile as sf

    info = sf.info(chemin)
    r = Reechantillonneur(info.samplerate)
    for bloc in sf.blocks(chemin, blocksize=max(1, int(info.samplerate * secondes)), dtype="float32", always_2d=True):
        y = r.pousser(mono(bloc))
        if len(y):
            yield y
    y = r.finir()
    if len(y):
        yield y


def reechantillonner(x: np.ndarray, sr_in: int, sr_out: int = SR) -> np.ndarray:
    """Tableau entier (extraits courts) : même filtre que le flux."""
    r = Reechantillonneur(sr_in, sr_out)
    if r.identite:
        return np.asarray(x, dtype=np.float32)
    return np.concatenate([r.pousser(x), r.finir()])
