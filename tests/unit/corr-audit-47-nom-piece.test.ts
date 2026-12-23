/**
 * CORR-AUDIT-47, point 7 — `cardFileName` est idempotent : `f(f(x)) = f(x)` pour toute entrée, et la sortie est inchangée
 * pour les noms que l'ancienne fonction rendait déjà stables (comparée à une copie de l'ancienne version sur un tirage).
 * Une pièce reçue par opération sous un nom instable était « inaccessible » (`CardFileService.derived()` exige
 * `cardFileName(nom) === nom`) et impossible à retirer.
 */
import { describe, expect, it } from 'vitest';
import { CARD_FILE_NAME_MAX, cardFileName } from '../../src/core/domain/card-notes';

const RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i;
/** Copie de la fonction avant correction (tête `9f1e5d71`), pour comparer les sorties sur les noms déjà stables. */
function legacyCardFileName(name: string): string {
  const cleaned = name
    .replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '_')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, '');
  const base = cleaned === '' ? 'fichier' : cleaned;
  const dot = base.lastIndexOf('.');
  const ext = dot > 0 && Array.from(base.slice(dot)).length <= 16 ? base.slice(dot) : '';
  const stem = ext ? base.slice(0, dot) : base;
  const room = Math.max(1, CARD_FILE_NAME_MAX - Array.from(ext).length);
  let cut = Array.from(stem).slice(0, room).join('').replace(/[.\s]+$/g, '');
  if (cut === '') cut = 'fichier';
  if (RESERVED.test(cut)) cut = `${cut}_`;
  const out = `${cut}${ext}`;
  return Array.from(out).length <= CARD_FILE_NAME_MAX ? out : `${Array.from(cut).slice(0, Math.max(1, room - 1)).join('')}${ext}`;
}

/** Tirage pseudo-aléatoire reproductible (même suite à chaque exécution). */
function lcg(seed: number): () => number {
  let s = seed;
  return () => (s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;
}
const ALPHABET = ['a', 'b', 'é', '_', ' ', '.', '.', ' ', '😀', '<', 'C', 'O', 'N'];
function draw(rnd: () => number): string {
  const len = Math.floor(rnd() * 110);
  let s = '';
  for (let i = 0; i < len; i++) s += ALPHABET[Math.floor(rnd() * ALPHABET.length)];
  if (rnd() < 0.6) s += `.${['a', 'ab', 'abc', 'docx', ' x', 'é'][Math.floor(rnd() * 6)]}`;
  return s;
}

describe('CORR-AUDIT-47 point 7 — cardFileName idempotent', () => {
  it('constat : un nom déjà rangé sous l’ancienne forme instable reste instable (derived() le dit toujours « inaccessible »), aucune migration', () => {
    const stored = legacyCardFileName(`é .é.a .é.é_b._.a.a.b._a_aéb_ _é bbbéa__._bb .a_aa.b__é  _ b .béaé_b.é. .béb_é bb_ _éabbéba aa  `);
    expect(cardFileName(stored)).not.toBe(stored);
  });

  it('contre-exemple de l’audit : nom de plus de 80 caractères dont le dernier point suit un espace', () => {
    const name = `é .é.a .é.é_b._.a.a.b._a_aéb_ _é bbbéa__._bb .a_aa.b__é  _ b .béaé_b.é. .béb_é bb_ _éabbéba aa  `;
    const once = cardFileName(name);
    expect(Array.from(once).length).toBeLessThanOrEqual(CARD_FILE_NAME_MAX);
    expect(cardFileName(once)).toBe(once);
  });

  it('tirage de 300 000 noms : f(f(x)) = f(x), et même sortie que l’ancienne fonction quand celle-ci était stable', () => {
    const rnd = lcg(47);
    let unstableBefore = 0;
    let sameWhereStable = 0;
    for (let i = 0; i < 300_000; i++) {
      const x = draw(rnd);
      const once = cardFileName(x);
      expect(cardFileName(once), JSON.stringify(x)).toBe(once);
      expect(Array.from(once).length).toBeLessThanOrEqual(CARD_FILE_NAME_MAX);
      const old = legacyCardFileName(x);
      if (legacyCardFileName(old) === old) {
        expect(once, JSON.stringify(x)).toBe(old);
        sameWhereStable += 1;
      } else {
        unstableBefore += 1;
      }
    }
    // Garde-fous de l'essai : le tirage contient bien des noms instables avant correction, et surtout des noms stables.
    expect(unstableBefore).toBeGreaterThan(0);
    expect(sameWhereStable).toBeGreaterThan(250_000);
  }, 120_000);
});
