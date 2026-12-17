/**
 * SEC-N19 (audits des 16 et 17/12/2026, chantier F5) — un texte ou un courriel fabriqué ne fige plus l'application.
 *
 * Le masquage avant envoi à une IA, sa retraduction, le surlignage de l'aperçu et la lecture du texte d'un courriel HTML
 * relisaient la fin du texte depuis chaque signe sur certaines suites (majuscules, « a. », « 000 », « < » jamais refermé,
 * longues suites d'espaces) : 6,1 s pour 100 000 signes, 17 s pour un courriel de 1 Mo. Critère de l'audit : 200 Ko en
 * moins d'une seconde. Chaque durée est la meilleure de deux mesures (une machine chargée ne fait pas échouer l'essai).
 */
import { describe, expect, it } from 'vitest';
import { maskText, unmaskReply, type KnownData } from '../../src/core/providers/anonymize';
import { htmlText } from '../../src/core/documents/mail';
import { capitalsToCheck } from '../../src/renderer/features/providers/anonymize-texts';

const LISTE: KnownData = { people: [['Jean Martin'], ['Sophie Bernard']], amounts: [48500] };
const TAILLE = 200_000;
const PLAFOND_MS = 1_000;

const repete = (motif: string, taille = TAILLE): string => motif.repeat(Math.ceil(taille / motif.length));

function meilleureDuree(f: () => unknown): number {
  let best = Infinity;
  for (let n = 0; n < 2; n += 1) {
    const t0 = performance.now();
    f();
    best = Math.min(best, performance.now() - t0);
  }
  return best;
}

/** Suites qui faisaient croître la durée comme le carré de la taille (mesures de l'audit et de F5). */
const MOTIFS = ['a@b.fr_', 'A', 'a.', 'Ab', 'a-', 'Martin-', '0', '1.', '+3', '000 ', '000,', 'personne : 1 ', 'Mme. ', 'Jean ', 'Aa-Bb '];

describe('SEC-N19 — durée du masquage avant envoi à une IA', () => {
  for (const motif of MOTIFS) {
    it(`« ${motif} » répété sur 200 000 signes : masquage, retraduction et surlignage en moins d'une seconde chacun`, () => {
      const texte = repete(motif);
      let mask = maskText(texte, LISTE);
      expect(meilleureDuree(() => (mask = maskText(texte, LISTE)))).toBeLessThan(PLAFOND_MS);
      expect(meilleureDuree(() => unmaskReply(texte, mask))).toBeLessThan(PLAFOND_MS);
      expect(meilleureDuree(() => capitalsToCheck(texte))).toBeLessThan(PLAFOND_MS);
    });
  }

  it('un texte mêlant étiquettes, données et zones protégées reste rapide', () => {
    const texte = repete('Personne 1 06 12 34 56 78 2026-01-01 a@b.fr 48 500 € [R1] ');
    expect(meilleureDuree(() => maskText(texte, LISTE, { protect: ['[R1]'] }))).toBeLessThan(PLAFOND_MS);
  });

  it('le masquage reste juste sur les formes accélérées', () => {
    const m = maskText('Écrire à jean.martin@structure.example : 1 200 000 € pour 48 500, MARTIN valide.', LISTE);
    expect(m.text).toBe('Écrire à Courriel 1 : Montant A pour Montant B, Personne 1 valide.');
    expect(maskText('Réf. 12345678 €', LISTE).text).toBe('Réf. Montant A');
    // Courriels collés (relecture F5) : le second est masqué comme avant.
    for (const collés of ['a@b.fr_marie@x.fr', 'a@b.fr+jean@x.fr', 'a@b.fr..c@d.fr', 'a@b.fr%c@d.fr']) expect(maskText(collés, LISTE).text).toBe('Courriel 1Courriel 2');
  });
});

describe('SEC-N19 — texte d’un courriel HTML', () => {
  const CAS: Array<[string, string]> = [
    ['« < » jamais refermé', repete('<', 1_000_000)],
    ['« <script » jamais refermé', repete('<script', 1_000_000)],
    ['longue suite d’espaces', `${' '.repeat(1_000_000)}x`],
    ['balises ouvertes sans fin', repete('<a ', 1_000_000)],
  ];
  for (const [nom, html] of CAS) {
    it(`${nom} sur 1 Mo : moins d'une seconde`, () => {
      expect(meilleureDuree(() => htmlText(html))).toBeLessThan(PLAFOND_MS);
    });
  }

  it('le texte tiré reste le même sur les formes usuelles', () => {
    expect(htmlText('<head><title>x</title></head><p>Bonjour <b>Jean</b>,</p>  \n<script>alert(1)</script>a &lt; b<br>fin   \n\n\n\n<')).toBe(
      'Bonjour Jean,\n\na < b\nfin\n\n<',
    );
    expect(htmlText('a <script> b')).toBe('a  b');
  });
});
