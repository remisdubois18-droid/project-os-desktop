/**
 * TECH.normalisation-texte (lot R2, CH-12, CH-15) : les copies de la règle « sans accents ni casse » réutilisent
 * `stripAccents` et `foldText` (`src/core/domain/text.ts`). Tests d'équivalence : chaque fonction garde exactement
 * son sens d'avant, comparée à une copie figée de son ancien corps sur un corpus fixe et sur des textes aléatoires
 * (générateur déterministe). G, M et N lisent `slugify`, `normalizeLabel` et `uniqueKey` (NOUVEAU-V7-12).
 */
import { describe, expect, it } from 'vitest';
import { foldText, normalizeLabel, slugify, stripAccents } from '../../src/core/domain/text';
import { MINUTES_SECTION_KINDS } from '../../src/core/contracts/api/meetings';
import { REF_PREFIX_PATTERN } from '../../src/core/contracts/method';
import { MINUTES_KIND_LABELS } from '../../src/core/meetings/config';
import { similarity, tokens } from '../../src/core/meetings/similarity';
import { nameKey } from '../../src/core/portfolio/workload';
import { uniqueKey, uniqueRefPrefix } from '../../src/core/studio/editing';

const STOPWORDS = new Set([
  'le', 'la', 'les', 'l', 'un', 'une', 'des', 'de', 'du', 'd', 'et', 'ou', 'a', 'au', 'aux', 'en', 'pour', 'par', 'sur',
  'dans', 'avec', 'sans', 'que', 'qui', 'quoi', 'ce', 'cet', 'cette', 'ces', 'est', 'sont', 'se', 'sa', 'son', 'ses',
  'leur', 'leurs', 'ne', 'pas', 'plus', 'y', 'il', 'elle', 'on', 'nous', 'vous', 'ils', 'elles', 'notre', 'nos', 'votre',
  'vos', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'the', 'of', 'to', 'and',
]);

// Copies figées des corps d'avant le lot R2 (référence des tests d'équivalence, ne pas modifier).
const OLD = {
  slugify(label: string, maxLength = 40): string {
    let s = label
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!/^[a-z]/.test(s)) s = `m_${s}`;
    return s.slice(0, maxLength).replace(/_+$/g, '') || 'm';
  },
  normalizeLabel(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/œ/gi, 'oe')
      .replace(/æ/gi, 'ae')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  },
  uniqueRefPrefix(label: string, existing: readonly string[]): string {
    const letters = label
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    const base = /^[A-Z]/.test(letters) ? letters : `X${letters}`;
    const taken = new Set(existing);
    for (let n = 1; n <= Math.min(6, base.length); n++) {
      const candidate = base.slice(0, n);
      if (REF_PREFIX_PATTERN.test(candidate) && !taken.has(candidate)) return candidate;
    }
    for (let i = 2; i < 100_000; i++) {
      const candidate = `${base.slice(0, 1)}${i}`.slice(0, 6);
      if (!taken.has(candidate)) return candidate;
    }
    return 'X';
  },
  tokens(label: string): Set<string> {
    const words = label
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 0 && !STOPWORDS.has(w))
      .map((w) => (w.length > 3 && /[sx]$/.test(w) ? w.slice(0, -1) : w));
    return new Set(words);
  },
  nameKey(name: string): string {
    return name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  },
  portfolioNormalize(s: string): string {
    return s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase();
  },
};


const CORPUS = [
  '',
  ' ',
  'Ma méthode',
  'Élément à VÉRIFIER',
  'Cœur de métier — Æquo',
  'ŒUVRE',
  'Ça, c’est « déjà » fait !',
  '  espaces   multiples\t\net lignes  ',
  'ﬁn de ligature',
  'Straße',
  'İstanbul ı',
  'Ǆ ǅ ǆ',
  'é composé à la main',
  'é précomposé',
  'Ångström ñ ü ç',
  '123 Risque',
  '_déjà_',
  'Ｆｕｌｌ ｗｉｄｔｈ',
  'Ω ω Σ ς',
  '日本語のテキスト',
  'emoji 🙂 👩‍💻',
  'a'.repeat(60),
  'Risque critique',
  'Réunion de lancement du projet',
];

/** Générateur pseudo-aléatoire déterministe (mulberry32) : même suite à chaque exécution. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Textes aléatoires tirés de plages variées : ASCII, Latin-1, Latin étendu, diacritiques combinants, grec, symboles. */
function randomTexts(count: number): string[] {
  const next = rng(20260930);
  const ranges: Array<[number, number]> = [
    [0x20, 0x7e],
    [0xa0, 0xff],
    [0x100, 0x24f],
    [0x300, 0x36f],
    [0x370, 0x3ff],
    [0x1e00, 0x1eff],
    [0x2000, 0x206f],
    [0xfb00, 0xfb06],
    [0xff01, 0xff5e],
  ];
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const len = Math.floor(next() * 24);
    let s = '';
    for (let j = 0; j < len; j++) {
      const [lo, hi] = ranges[Math.floor(next() * ranges.length)]!;
      s += String.fromCodePoint(lo + Math.floor(next() * (hi - lo + 1)));
    }
    out.push(s);
  }
  return out;
}

const ALL = [...CORPUS, ...randomTexts(5000)];

describe('normalisation de texte commune (lot R2)', () => {
  it('stripAccents retire seulement les diacritiques combinants ; foldText ajoute la casse', () => {
    expect(stripAccents('Élément à VÉRIFIER')).toBe('Element a VERIFIER');
    expect(stripAccents('Cœur, déjà !')).toBe('Cœur, deja !');
    expect(foldText('Élément à VÉRIFIER')).toBe('element a verifier');
    expect(foldText('é')).toBe(foldText('é'));
    for (const t of ALL) {
      expect(stripAccents(t)).toBe(t.normalize('NFD').replace(/[̀-ͯ]/g, ''));
      expect(foldText(t)).toBe(stripAccents(t).toLowerCase());
    }
  });

  it('slugify et normalizeLabel : sens inchangé (équivalence avec les corps d’avant)', () => {
    for (const t of ALL) {
      expect(slugify(t)).toBe(OLD.slugify(t));
      expect(slugify(t, 12)).toBe(OLD.slugify(t, 12));
      expect(normalizeLabel(t)).toBe(OLD.normalizeLabel(t));
    }
  });

  it('uniqueRefPrefix, tokens, nameKey : sens inchangé', () => {
    for (const t of ALL) {
      expect(uniqueRefPrefix(t, [])).toBe(OLD.uniqueRefPrefix(t, []));
      const taken = ['R', 'RI', 'E', 'X', 'A', 'AB', 'ABC'];
      expect(uniqueRefPrefix(t, taken)).toBe(OLD.uniqueRefPrefix(t, taken));
      expect([...tokens(t)]).toEqual([...OLD.tokens(t)]);
      expect(nameKey(t)).toBe(OLD.nameKey(t));
    }
    expect(uniqueRefPrefix('Élément', ['E'])).toBe('EL');
    expect(uniqueRefPrefix('Risque', ['R', 'RI'])).toBe('RIS');
    expect([...tokens('Les Éléments de la réunion')].sort()).toEqual(['element', 'reunion']);
    expect(similarity('Déployer les serveurs', 'deployer serveur')).toBe(1);
    expect(nameKey('  Dupont   ÉLODIE ')).toBe('dupont elodie');
    expect(uniqueKey('Ma méthode', ['ma_methode'])).toBe('ma_methode_2');
  });

  it('libellés des natures de section : une seule table, complète (CH-15)', () => {
    expect(Object.keys(MINUTES_KIND_LABELS).sort()).toEqual([...MINUTES_SECTION_KINDS].sort());
    expect(MINUTES_KIND_LABELS.validated).toBe('Décisions et actions validées');
  });

  it('recherche du portefeuille : même forme que l’ancienne copie locale', () => {
    for (const t of ALL) expect(foldText(t)).toBe(OLD.portfolioNormalize(t));
  });
});
