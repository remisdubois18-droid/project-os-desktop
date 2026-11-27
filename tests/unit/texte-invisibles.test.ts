/**
 * BAO-16, relance 6 (D-267), demande D12 — une seule aide du noyau des caractères invisibles ou trompeurs
 * (`hasInvisibleChar`, `src/core/domain/text.ts`, règle `TECH.normalisation-texte`, CH-12), avec la règle des emoji
 * composés (D-267, réponse 1 du propriétaire et lecture 1 d'ORCH) ; puis son emploi par la validation des graphiques
 * (`checkChartModel`, `src/core/documents/chart-svg.ts`).
 * Lot 0 du nettoyage des textes (D-274, CH-243) : aides `stripInvisibleChars`, `firstInvisibleChar`, `CONTROL_CHARS`
 * (un seul parcours), réserve m2 (région du drapeau de subdivision), aucun caractère invisible brut (B1).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { checkChartModel } from '../../src/core/documents/chart-svg';
import { CONTROL_CHARS as BOARD_PRINT_CONTROL_CHARS } from '../../src/core/domain/board-print';
import { CONTROL_CHARS, firstInvisibleChar, hasInvisibleChar, stripInvisibleChars } from '../../src/core/domain/text';

const at = (c: string) => `U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`;
const shown = (s: string) => Array.from(s, at).join(' ');

describe('hasInvisibleChar — familles refusées (un cas au moins par famille)', () => {
  const FAMILIES: [string, string[]][] = [
    ['contrôles C0', ['\u0000', '\u0007', '\u001f']],
    ['contrôle DEL et C1', ['\u007f', '\u0085', '\u009f']],
    ['séparateurs U+2028 et U+2029', ['\u2028', '\u2029']],
    ['marques et isolats de direction', ['\u061c', '\u200e', '\u200f', '\u202a', '\u202e', '\u2066', '\u2069']],
    ['Default_Ignorable_Code_Point', ['\u00ad', '\u034f', '\u200b', '\u200c', '\u2060', '\u3164', '\ufeff', '\u{e0041}', '\ufe00']],
    ['non-caractères', ['\ufdd0', '\ufdef', '\ufffe', '\uffff', '\u{1fffe}', '\u{10ffff}']],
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
    for (const ok of ['Réalisé', 'l’été', 'Enveloppe – 2026', '17 000', 'Prévu 💶', 'Montant 𝔸', '']) {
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
    for (const bad of ['\u{1f468}\u200c\u{1f469}', '❤\ufe01', '❤\u{e0100}', '\u{1f468}\ufffe', '\u{1f468}\ud800']) {
      expect(hasInvisibleChar(bad), JSON.stringify(bad)).toBe(true);
    }
  });
});

/** Drapeau de subdivision : U+1F3F4, étiquettes des lettres ou chiffres donnés, U+E007F (fin d’étiquette). */
const subdivision = (code: string, end = true) =>
  `\u{1f3f4}${Array.from(code, (ch) => String.fromCodePoint(0xe0000 + ch.codePointAt(0)!)).join('')}${end ? '\u{e007f}' : ''}`;

/** Drapeaux d’Angleterre, d’Écosse et du pays de Galles, écrits point par point (B1). */
const ENGLAND = '\u{1f3f4}\u{e0067}\u{e0062}\u{e0065}\u{e006e}\u{e0067}\u{e007f}';
const SCOTLAND = '\u{1f3f4}\u{e0067}\u{e0062}\u{e0073}\u{e0063}\u{e0074}\u{e007f}';
const WALES = '\u{1f3f4}\u{e0067}\u{e0062}\u{e0077}\u{e006c}\u{e0073}\u{e007f}';

describe('hasInvisibleChar — suites d’emoji bien formées (D-267, réponse 5 : touches et drapeaux de subdivision)', () => {
  it('touches 1 # * (U+FE0F U+20E3) admises, avec et sans U+FE0F', () => {
    for (const base of ['1', '0', '9', '#', '*']) {
      expect(hasInvisibleChar(`Étape ${base}\ufe0f\u20e3`), `${base} FE0F 20E3`).toBe(false);
      expect(hasInvisibleChar(`Étape ${base}\u20e3`), `${base} 20E3`).toBe(false);
    }
    expect(hasInvisibleChar('1\ufe0f\u20e3 #\ufe0f\u20e3 *\ufe0f\u20e3')).toBe(false);
  });
  it('drapeaux d’Angleterre, d’Écosse, du pays de Galles admis', () => {
    expect(subdivision('gbeng')).toBe(ENGLAND);
    for (const flag of [ENGLAND, SCOTLAND, WALES]) {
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

describe('Réserve m2 (D-274) : la région d’un drapeau de subdivision est faite de deux lettres', () => {
  it.each(['123', '999999', '12a', '1ab', 'f1a', '9z9'])('région %s : refusé', (code) => {
    expect(hasInvisibleChar(subdivision(code))).toBe(true);
    expect(hasInvisibleChar(`Équipe ${subdivision(code)} 2026`)).toBe(true);
  });
  it.each(['fr7', 'fr75', 'usca', 'gbsct9', 'gbeng'])('témoin %s : admis', (code) => {
    expect(hasInvisibleChar(subdivision(code))).toBe(false);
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

// --- Lot 0 du nettoyage des textes (D-274, CH-243) : aides communes `stripInvisibleChars`, `firstInvisibleChar`. ---

const strip = stripInvisibleChars;
const first = firstInvisibleChar;

const FAMILY = '\u{1f468}\u200d\u{1f469}\u200d\u{1f467}';

/** Morceaux du corpus : ordinaires, emoji, et chaque famille refusée ou à juger dans son contexte. */
const PIECES = [
  'a', 'Pré', ' ', '1', '#', 'é', '\u2764', '\u{1f468}', '\u{1f469}', '\u{1f3fb}', '\u{1f1eb}\u{1f1f7}', '\u{1f3f4}',
  '\u200d', '\ufe0f', '\ufe0e', '\u20e3', '\u{e0067}', '\u{e0062}', '\u{e0031}', '\u{e007f}', '\u00ad', '\u200b',
  '\u200c', '\u202e', '\u061c', '\u2066', '\ufeff', '\ufffe', '\u{1fffe}', '\u2028', '\u0085', '\u0000', '\t', '\n',
  '\r', '\ud800', '\udc00', '\ufe01', '\u{e0100}', '\u3164',
];
/** Corpus d’au moins 200 textes : suites tirées d’un générateur fixe, plus des suites bien formées et des cas nommés. */
const CORPUS: string[] = (() => {
  const out = [
    '', 'Réalisé', FAMILY, `a${FAMILY}b`, '\u2764\ufe0f', '1\ufe0f\u20e3', ENGLAND, SCOTLAND, `${ENGLAND}${WALES}`,
    subdivision('fr7'), subdivision('123'), subdivision('f1a'), subdivision('fr'), '\u{1f469}\u{1f3fb}\u200d\u{1f4bb}',
    '\u2764\ufe0f\ufe0f', '\u{1f468}\u200b\u200d\u{1f469}', '1\u200b\ufe0f\u20e3', `\u{1f3f4}\u200b${ENGLAND.slice(2)}`,
    '\ud83d\u200b\ude00', 'a\r\nb', 'a\tb',
  ];
  let seed = 20261127;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed;
  };
  while (out.length < 400) {
    const n = 1 + (next() % 8);
    let s = '';
    for (let k = 0; k < n; k++) s += PIECES[next() % PIECES.length];
    out.push(s);
  }
  return out;
})();
const OPTIONS: { tab?: boolean; lineBreaks?: boolean }[] = [{}, { tab: true }, { lineBreaks: true }, { tab: true, lineBreaks: true }];

describe('stripInvisibleChars — même jugement que hasInvisibleChar (un seul parcours, CH-12)', () => {
  it('corpus d’au moins 200 textes, dont 200 au moins refusés par l’aide', () => {
    expect(CORPUS.length).toBeGreaterThanOrEqual(200);
    expect(CORPUS.filter((x) => hasInvisibleChar(x)).length).toBeGreaterThanOrEqual(200);
  });
  it.each(OPTIONS)('équivalence hasInvisibleChar(x) === (strip(x) !== x), options %o', (options) => {
    for (const x of CORPUS) expect(strip(x, options) !== x, shown(x)).toBe(hasInvisibleChar(x, options));
  });
  it.each(OPTIONS)('rien de refusé ne reste : hasInvisibleChar(strip(x)) === false, options %o', (options) => {
    for (const x of CORPUS) expect(hasInvisibleChar(strip(x, options), options), shown(x)).toBe(false);
  });
  it.each(OPTIONS)('idempotence strip(strip(x)) === strip(x), options %o', (options) => {
    for (const x of CORPUS) expect(strip(strip(x, options), options), shown(x)).toBe(strip(x, options));
  });
  it.each(OPTIONS)('replacement « ? » : rien de refusé ne reste, idempotent, options %o', (options) => {
    for (const x of CORPUS) {
      const once = strip(x, { ...options, replacement: '?' });
      expect(hasInvisibleChar(once, options), shown(x)).toBe(false);
      expect(strip(once, { ...options, replacement: '?' }), shown(x)).toBe(once);
    }
  });
  it.each(OPTIONS)('firstInvisibleChar(x) === null exactement quand rien n’est refusé, options %o', (options) => {
    for (const x of CORPUS) expect(first(x, options) === null, shown(x)).toBe(!hasInvisibleChar(x, options));
  });
});

describe('stripInvisibleChars — jugé dans le texte d’origine, suites d’emoji gardées', () => {
  it.each<[string, string, string]>([
    ['cœur et sélecteur doublé', '\u2764\ufe0f\ufe0f', '\u2764\ufe0f'],
    ['ZWJ séparé de son pictogramme par U+200B', '\u{1f468}\u200b\u200d\u{1f469}', '\u{1f468}\u{1f469}'],
    ['touche coupée par U+200B', '1\u200b\ufe0f\u20e3', '1\u20e3'],
    ['drapeau coupé par U+200B', `\u{1f3f4}\u200b${ENGLAND.slice(2)}`, '\u{1f3f4}'],
    ['faux drapeau (région chiffrée)', `x${subdivision('123')}y`, 'x\u{1f3f4}y'],
    ['famille gardée entière', `Équipe ${FAMILY}`, `Équipe ${FAMILY}`],
    ['drapeaux et touche gardés', `${ENGLAND} 1\ufe0f\u20e3 \u2764\ufe0f`, `${ENGLAND} 1\ufe0f\u20e3 \u2764\ufe0f`],
    ['moitiés isolées retirées', 'a\ud800b\udc00c', 'abc'],
    ['moitiés séparées par U+200B : rien ne se recolle', '\ud83d\u200b\ude00', ''],
    ['trait d’union conditionnel, direction, BOM', 'a\u00adb\u202ec\ufeffd', 'abcd'],
    ['contrôles et séparateurs', 'a\tb\nc\u2028d\u0085e', 'abcde'],
  ])('%s', (_name, input, expected) => {
    expect(shown(strip(input))).toBe(shown(expected));
    expect(shown(strip(strip(input)))).toBe(shown(expected));
  });
  it('tabulation et sauts de ligne gardés seulement avec l’option', () => {
    expect(strip('a\tb\nc\r\nd', { tab: true })).toBe('a\tbcd');
    expect(strip('a\tb\nc\r\nd', { lineBreaks: true })).toBe('ab\nc\r\nd');
    expect(strip('a\tb\nc\r\nd\u2028', { tab: true, lineBreaks: true })).toBe('a\tb\nc\r\nd');
  });
  it('texte sans rien à retirer rendu tel quel', () => {
    const ordinary = `Réalisé l’été 2026 ${FAMILY} ${ENGLAND}`;
    expect(strip(ordinary)).toBe(ordinary);
    expect(strip(ordinary, { replacement: '?' })).toBe(ordinary);
  });
  it('replacement « ? » : « a » U+202E « b » donne « a?b » ; la famille n’a aucun « ? »', () => {
    expect(strip('a\u202eb', { replacement: '?' })).toBe('a?b');
    expect(strip(`a\u202e${FAMILY}`, { replacement: '?' })).toBe(`a?${FAMILY}`);
    expect(strip(FAMILY, { replacement: '?' })).not.toContain('?');
    // Une étiquette hors du plan de base est un seul point de code : un seul « ? ».
    expect(strip('a\u{e0067}b', { replacement: '?' })).toBe('a?b');
  });
});

describe('firstInvisibleChar — premier point de code refusé', () => {
  it.each<[string, string | null]>([
    ['Réalisé', null],
    [FAMILY, null],
    [ENGLAND, null],
    ['a\u202eb\u200b', '\u202e'],
    ['\u{1f468}\u200b\u200d\u{1f469}', '\u200b'],
    ['a\u{e0067}b\u00ad', '\u{e0067}'],
    ['\u2764\ufe0f\ufe0f', '\ufe0f'],
    ['a\ud800', '\ud800'],
    [subdivision('f1a'), '\u{e0066}'],
  ])('%j', (input, expected) => {
    expect(first(input)).toBe(expected);
  });
  it('options suivies : tabulation et sauts de ligne', () => {
    expect(first('a\tb\n')).toBe('\t');
    expect(first('a\tb\n', { tab: true })).toBe('\n');
    expect(first('a\tb\n', { tab: true, lineBreaks: true })).toBeNull();
  });
});

describe('CONTROL_CHARS — famille des contrôles, reprise de board-print.ts (R1)', () => {
  const OLD = new RegExp('[\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029]');
  it('même source et mêmes drapeaux que l’ancienne constante ; board-print.ts la réexporte', () => {
    const own = CONTROL_CHARS;
    expect(own.source).toBe(OLD.source);
    expect(own.flags).toBe('');
    expect(BOARD_PRINT_CONTROL_CHARS.source).toBe(OLD.source);
    expect(BOARD_PRINT_CONTROL_CHARS.flags).toBe('');
    expect(BOARD_PRINT_CONTROL_CHARS).toBe(own);
  });
  it.each(['\u0000', '\u001f', '\t', '\n', '\u007f', '\u0085', '\u009f', '\u2028', '\u2029'])('%j : contrôle', (c) => {
    expect(BOARD_PRINT_CONTROL_CHARS.test(`a${c}b`)).toBe(true);
  });
  it.each(['\u00a0', '\u00ad', '\u200b', '\u202e', 'é'])('%j : hors de la famille des contrôles', (c) => {
    expect(BOARD_PRINT_CONTROL_CHARS.test(`a${c}b`)).toBe(false);
  });
});

describe('coût linéaire (R4) : 100 000 signes en moins de 200 ms', () => {
  const ORDINARY = 'Réalisé l’été 2026, '.repeat(5000).slice(0, 100000);
  const MIXED = `ab\u200bc${FAMILY}d\u202e${ENGLAND}\u00ad`.repeat(5000).slice(0, 100000);
  it.each<[string, string]>([
    ['signes ordinaires', ORDINARY],
    ['signes mêlés d’invisibles', MIXED],
  ])('%s', (_name, value) => {
    expect(value.length).toBe(100000);
    const t0 = Date.now();
    hasInvisibleChar(value);
    strip(value);
    strip(value, { replacement: '?' });
    first(value);
    expect(Date.now() - t0).toBeLessThan(200);
  });
});

describe('B1 : aucun caractère invisible brut dans l’aide ni dans cet essai', () => {
  it.each(['src/core/domain/text.ts', 'tests/unit/texte-invisibles.test.ts'])('%s', (path) => {
    const source = readFileSync(join(__dirname, '..', '..', path), 'utf8');
    const raw = Array.from(source).filter((c) => c !== '\n' && hasInvisibleChar(c));
    expect(raw.map(at)).toEqual([]);
  });
});
