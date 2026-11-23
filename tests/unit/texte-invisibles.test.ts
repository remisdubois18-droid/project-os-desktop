/**
 * BAO-16, relance 6 (D-267), demande D12 — une seule aide du noyau des caractères invisibles ou trompeurs
 * (`hasInvisibleChar`, `src/core/domain/text.ts`, règle `TECH.normalisation-texte`, CH-12), avec la règle des emoji
 * composés (D-267, réponse 1 du propriétaire et lecture 1 d'ORCH) ; puis son emploi par la validation des graphiques
 * (`checkChartModel`, `src/core/documents/chart-svg.ts`).
 */
import { describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { checkChartModel } from '../../src/core/documents/chart-svg';
import { hasInvisibleChar } from '../../src/core/domain/text';

const at = (c: string) => `U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`;

describe('hasInvisibleChar — familles refusées (un cas au moins par famille)', () => {
  const FAMILIES: [string, string[]][] = [
    ['contrôles C0', ['\u0000', '\u0007', '\u001f']],
    ['contrôle DEL et C1', ['\u007f', '\u0085', '\u009f']],
    ['séparateurs U+2028 et U+2029', ['\u2028', '\u2029']],
    ['marques et isolats de direction', ['\u061c', '\u200e', '\u200f', '\u202a', '\u202e', '\u2066', '\u2069']],
    ['Default_Ignorable_Code_Point', ['­', '͏', '\u200b', '\u200c', '⁠', 'ㅤ', '\ufeff', '\u{e0041}', '︀']],
    ['non-caractères', ['﷐', '﷯', '￾', '￿', '\u{1fffe}', '\u{10ffff}']],
    ['moitiés isolées de paire', ['\ud800', '\udbff', '\udc00', '\udfff']],
  ];
  it.each(FAMILIES)('%s : refusés au milieu, au début et à la fin', (_family, chars) => {
    for (const c of chars) {
      expect(hasInvisibleChar(`Pré${c}vu`), `milieu ${at(c)}`).toBe(true);
      expect(hasInvisibleChar(`${c}Prévu`), `début ${at(c)}`).toBe(true);
      expect(hasInvisibleChar(`Prévu${c}`), `fin ${at(c)}`).toBe(true);
    }
  });
  it('demi-paires inversées refusées (U+DC00 puis U+D800)', () => {
    expect(hasInvisibleChar('a\udc00\ud800b')).toBe(true);
  });
});

describe('hasInvisibleChar — tabulation et sauts de ligne seulement avec l’option', () => {
  it('refusés sans option', () => {
    for (const c of ['\t', '\n', '\r', '\r\n']) expect(hasInvisibleChar(`a${c}b`), JSON.stringify(c)).toBe(true);
  });
  it('tabulation admise avec `tab`, pas les sauts de ligne', () => {
    expect(hasInvisibleChar('a\tb', { tab: true })).toBe(false);
    expect(hasInvisibleChar('a\nb', { tab: true })).toBe(true);
  });
  it('sauts de ligne admis avec `lineBreaks`, pas la tabulation', () => {
    expect(hasInvisibleChar('a\nb\r\nc\rd', { lineBreaks: true })).toBe(false);
    expect(hasInvisibleChar('a\tb', { lineBreaks: true })).toBe(true);
  });
  it('les autres contrôles restent refusés avec les deux options', () => {
    expect(hasInvisibleChar('a\u000bb', { tab: true, lineBreaks: true })).toBe(true);
    expect(hasInvisibleChar('a\u2028b', { tab: true, lineBreaks: true })).toBe(true);
  });
});

describe('hasInvisibleChar — règle des emoji (D-267, réponse 1)', () => {
  it('texte ordinaire admis : accents, apostrophe, tiret, espace insécable, paire complète', () => {
    for (const ok of ['Réalisé', 'l’été', 'Enveloppe – 2026', '17 000', 'Prévu 💶', 'Montant 𝔸', '']) {
      expect(hasInvisibleChar(ok), ok).toBe(false);
    }
  });
  it('famille U+1F468 U+200D U+1F469 U+200D U+1F467 admise', () => {
    expect(hasInvisibleChar('Équipe \u{1f468}\u200d\u{1f469}\u200d\u{1f467}')).toBe(false);
  });
  it('cœur rouge U+2764 U+FE0F admis, seul et au milieu d’une suite', () => {
    expect(hasInvisibleChar('J’aime ❤\ufe0f')).toBe(false);
    // « couple avec cœur » : U+1F469 U+200D U+2764 U+FE0F U+200D U+1F468.
    expect(hasInvisibleChar('\u{1f469}\u200d❤\ufe0f\u200d\u{1f468}')).toBe(false);
  });
  it('modificateur de teinte entre le pictogramme et le ZWJ admis', () => {
    // « femme ingénieure, peau claire » : U+1F469 U+1F3FB U+200D U+1F4BB.
    expect(hasInvisibleChar('\u{1f469}\u{1f3fb}\u200d\u{1f4bb}')).toBe(false);
  });
  it('ZWJ refusé entre deux lettres, au début, à la fin, après une lettre, avant une lettre, doublé', () => {
    for (const bad of ['a\u200db', '\u200d\u{1f468}', '\u{1f468}\u200d', 'a\u200d\u{1f468}', '\u{1f468}\u200da', '\u{1f468}\u200d\u200d\u{1f469}', '\u200d']) {
      expect(hasInvisibleChar(bad), JSON.stringify(bad)).toBe(true);
    }
  });
  it('ZWJ refusé après deux marques entre le pictogramme et lui', () => {
    expect(hasInvisibleChar('\u{1f469}\u{1f3fb}\ufe0f\u200d\u{1f4bb}')).toBe(true);
  });
  it('sélecteur de variante refusé après une lettre, au début, doublé ; U+FE0E admis après un pictogramme', () => {
    expect(hasInvisibleChar('a\ufe0f')).toBe(true);
    expect(hasInvisibleChar('\ufe0fa')).toBe(true);
    expect(hasInvisibleChar('❤\ufe0f\ufe0f')).toBe(true);
    expect(hasInvisibleChar('❤\ufe0e')).toBe(false);
  });
  it('U+200C (ZWNJ), autres sélecteurs, U+FFFE, demi-paire seule : refusés même entre deux pictogrammes', () => {
    for (const bad of ['\u{1f468}\u200c\u{1f469}', '❤︁', '❤\u{e0100}', '\u{1f468}￾', '\u{1f468}\ud800']) {
      expect(hasInvisibleChar(bad), JSON.stringify(bad)).toBe(true);
    }
  });
});

/** Drapeau de subdivision : U+1F3F4, étiquettes des lettres ou chiffres donnés, U+E007F (fin d’étiquette). */
const subdivision = (code: string, end = true) =>
  `\u{1f3f4}${Array.from(code, (ch) => String.fromCodePoint(0xe0000 + ch.codePointAt(0)!)).join('')}${end ? '\u{e007f}' : ''}`;

describe('hasInvisibleChar — suites d’emoji bien formées (D-267, réponse 5 : touches et drapeaux de subdivision)', () => {
  it('touches 1️⃣ #️⃣ *️⃣ admises, avec et sans U+FE0F', () => {
    for (const base of ['1', '0', '9', '#', '*']) {
      expect(hasInvisibleChar(`Étape ${base}\ufe0f\u20e3`), `${base} FE0F 20E3`).toBe(false);
      expect(hasInvisibleChar(`Étape ${base}\u20e3`), `${base} 20E3`).toBe(false);
    }
    expect(hasInvisibleChar('1️⃣ #️⃣ *️⃣')).toBe(false);
  });
  it('drapeaux d’Angleterre, d’Écosse, du pays de Galles admis', () => {
    expect(subdivision('gbeng')).toBe('🏴󠁧󠁢󠁥󠁮󠁧󠁿');
    for (const flag of ['🏴󠁧󠁢󠁥󠁮󠁧󠁿', '🏴󠁧󠁢󠁳󠁣󠁴󠁿', '🏴󠁧󠁢󠁷󠁬󠁳󠁿']) {
      expect(hasInvisibleChar(`Équipe ${flag} 2026`), JSON.stringify(flag)).toBe(false);
      expect(hasInvisibleChar(flag), JSON.stringify(flag)).toBe(false);
    }
  });
  it('drapeau de subdivision de 3 à 6 étiquettes, chiffres compris, admis ; deux drapeaux à la suite admis', () => {
    for (const code of ['fr7', 'fr75', 'usca', 'gbsct9']) expect(hasInvisibleChar(subdivision(code)), code).toBe(false);
    expect(hasInvisibleChar(`${subdivision('gbeng')}${subdivision('gbsct')}`)).toBe(false);
  });
  it('paire d’indicateurs régionaux 🇫🇷 et teinte 👍🏽 admises', () => {
    expect(hasInvisibleChar('France 🇫🇷')).toBe(false);
    expect(hasInvisibleChar('Bravo \u{1f44d}\u{1f3fd}')).toBe(false);
  });
  it('étiquette seule, après une lettre, après un autre pictogramme : refusée', () => {
    for (const bad of ['\u{e0067}', '\u{e007f}', 'a\u{e0067}\u{e007f}', '\u{1f3f3}\u{e0067}\u{e0062}\u{e007f}', '\u{1f600}\u{e0067}\u{e007f}']) {
      expect(hasInvisibleChar(bad), JSON.stringify(bad)).toBe(true);
    }
  });
  it('1 ou 2 étiquettes (une région de deux lettres et une subdivision au moins sont requises, UTS #51) : refusé', () => {
    for (const code of ['a', 'fr']) expect(hasInvisibleChar(subdivision(code)), code).toBe(true);
  });
  it('U+20E3 hors d’une touche reste admis (marque visible, décision d’ORCH D-268)', () => {
    expect(hasInvisibleChar('a\u20e3')).toBe(false);
    expect(hasInvisibleChar('Étape\u20e3')).toBe(false);
  });
  it('plus de 6 étiquettes, sans U+E007F, sans étiquette, fin doublée, étiquette hors lettres et chiffres : refusé', () => {
    expect(hasInvisibleChar(subdivision('gbengxy'))).toBe(true);
    expect(hasInvisibleChar(subdivision('gbeng', false))).toBe(true);
    expect(hasInvisibleChar(`${subdivision('gbeng', false)} suite`)).toBe(true);
    expect(hasInvisibleChar('\u{1f3f4}\u{e007f}')).toBe(true);
    expect(hasInvisibleChar(`${subdivision('gbeng')}\u{e007f}`)).toBe(true);
    // Majuscule (U+E0041), espace (U+E0020) : hors de l’alphabet des drapeaux.
    expect(hasInvisibleChar(subdivision('GBENG'))).toBe(true);
    expect(hasInvisibleChar(subdivision('gb ng'))).toBe(true);
  });
  it('U+FE0F après un chiffre ou # sans U+20E3 refusé ; U+20E3 après U+FE0F sans base refusé', () => {
    for (const bad of ['1\ufe0f', '#\ufe0f', '1\ufe0fa', 'a\ufe0f\u20e3', '\ufe0f\u20e3', '1\ufe0f\ufe0f\u20e3']) {
      expect(hasInvisibleChar(bad), JSON.stringify(bad)).toBe(true);
    }
  });
});

describe('checkChartModel emploie l’aide commune (D12)', () => {
  const model = (title: string) => ({
    title,
    categoryHeader: 'Mesure',
    categoryNoun: ['mesure', 'mesures'],
    categories: ['Prévu', 'Engagé'],
    series: [{ key: 'v', label: 'Montant', tone: 'planned', values: [1, 2] }],
    unit: { kind: 'amount', currency: 'EUR' },
  });
  const refusal = (title: string): string | null => {
    try {
      checkChartModel(model(title));
      return null;
    } catch (e) {
      expect(e).toBeInstanceOf(PosError);
      return (e as Error).message;
    }
  };
  it('titre avec emoji composé admis', () => {
    expect(refusal('Équipe \u{1f468}\u200d\u{1f469}\u200d\u{1f467}')).toBeNull();
    expect(refusal('Budget ❤\ufe0f')).toBeNull();
  });
  it('titre avec U+202E refusé, avec la phrase du graphique', () => {
    expect(refusal('Pré\u202evu')).toContain('caractère invisible ou de sens d’écriture');
  });
  it('titre avec ZWJ entre deux lettres refusé', () => {
    expect(refusal('Pré\u200dvu')).toContain('caractère invisible ou de sens d’écriture');
  });
});
