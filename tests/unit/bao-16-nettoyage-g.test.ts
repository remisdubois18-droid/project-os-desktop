/**
 * BAO-16, lot G du nettoyage des textes (D-274, CH-246) : texte d'un panneau d'extension (`panelTextProblem`), nom
 * affiché dans le cadre (`safeName` de `ExtensionPanels.tsx`, par le rendu serveur de React). Les essais du chantier N
 * (`tests/unit/extensions-panel.test.ts`) ne sont pas modifiés. Aucun caractère invisible brut ici (B1) : le dernier bloc
 * le contrôle, pour ce fichier et les trois passages du lot.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { firstInvisibleChar } from '../../src/core/domain/text';
import { panelDescriptionSchema, panelTextProblem } from '../../src/core/extensions/panel';

/**
 * Lot G du nettoyage des textes (BAO-16, D-274, CH-246) : la liste des caractères interdits d'un texte de panneau est
 * celle de `hasInvisibleChar` (`src/core/domain/text.ts`, CH-12), jugée par point de code et dans son contexte ; le saut
 * de ligne permis reste U+000A seul. Le motif nomme le point de code entier (R13). Caractères écrits en `\u` (B1).
 */
describe('lot G : liste unique des caractères invisibles (CH-246)', () => {
  const FAMILY = '\u{1f468}\u200d\u{1f469}\u200d\u{1f467}';

  it.each([
    ['famille (ZWJ entre pictogrammes)', FAMILY],
    ['cœur avec sélecteur de variante', '\u2764\ufe0f'],
    ['touche', '1\ufe0f\u20e3'],
    ['drapeau de subdivision', '\u{1f3f4}\u{e0067}\u{e0062}\u{e0065}\u{e006e}\u{e0067}\u{e007f}'],
    ['texte ordinaire et HTML gardé comme texte', 'é <b>'],
  ])('admis : %s', (_label, text) => {
    expect(panelTextProblem(text, 100)).toBeNull();
    expect(panelTextProblem(text, 100, true)).toBeNull();
  });

  it.each([
    ['trait d’union conditionnel', 'a\u00adb', 'U+00AD'],
    ['liant U+2060', 'a\u2060b', 'U+2060'],
    ['liant U+2064', 'a\u2064b', 'U+2064'],
    ['étiquette seule (point de code entier)', 'a\u{e0067}b', 'U+E0067'],
    ['non-caractère', 'a\ufdd0b', 'U+FDD0'],
    ['moitié isolée', 'a\ud800b', 'U+D800'],
    ['ZWJ hors d’un emoji', 'a\u200db', 'U+200D'],
    ['ZWNJ', 'a\u200cb', 'U+200C'],
    ['sélecteur après une lettre', 'a\ufe0fb', 'U+FE0F'],
    ['premier point refusé, pas le dernier', 'a\u00adb\u202ec\u{e0067}', 'U+00AD'],
  ])('refusé avec le point de code : %s', (_label, text, code) => {
    expect(panelTextProblem(text, 100)).toBe(`caractère interdit (${code})`);
    expect(panelTextProblem(text, 100, true)).toBe(`caractère interdit (${code})`);
  });

  it.each([
    ['retour chariot seul', 'a\rb'],
    ['retour chariot et saut de ligne', 'a\r\nb'],
  ])('U+000D refusé même quand le saut de ligne est permis : %s', (_label, text) => {
    expect(panelTextProblem(text, 100, true)).toBe('caractère interdit (U+000D)');
    expect(panelTextProblem(text, 100)).toMatch(/^caractère interdit \(U\+000[AD]\)$/);
  });

  it('saut de ligne U+000A : permis dans un paragraphe seulement ; tabulation refusée partout', () => {
    expect(panelTextProblem('a\nb', 100, true)).toBeNull();
    expect(panelTextProblem('a\nb', 100)).toBe('caractère interdit (U+000A)');
    expect(panelTextProblem('a\tb', 100, true)).toBe('caractère interdit (U+0009)');
  });

  it('ordre des motifs inchangé : vide, trop long, caractère, NFC', () => {
    expect(panelTextProblem('', 1)).toBe('texte vide');
    expect(panelTextProblem('\u00ad\u00ad', 1)).toBe('texte trop long (1 caractères au plus)');
    expect(panelTextProblem('e\u0301\u00ad', 100)).toBe('caractère interdit (U+00AD)');
    expect(panelTextProblem('e\u0301', 100)).toBe('texte non normalisé (NFC attendu)');
  });

  it('schéma : un panneau qui porte U+00AD est refusé, une famille admise', () => {
    expect(panelDescriptionSchema.safeParse({ blocks: [{ kind: 'heading', text: 'a\u00adb' }] }).success).toBe(false);
    expect(panelDescriptionSchema.safeParse({ blocks: [{ kind: 'heading', text: FAMILY }] }).success).toBe(true);
  });

  it('cadre du panneau (`safeName`) : signe refusé remplacé par « ? », emoji composé gardé entier', async () => {
    const modules = ['react', 'react-dom/server', '../../src/renderer/features/extensions/ExtensionPanels'];
    const { createElement } = (await import(/* @vite-ignore */ modules[0]!)) as { createElement: (type: unknown, props: unknown) => unknown };
    const { renderToStaticMarkup } = (await import(/* @vite-ignore */ modules[1]!)) as { renderToStaticMarkup: (element: unknown) => string };
    const { PanelFrame } = (await import(/* @vite-ignore */ modules[2]!)) as { PanelFrame: unknown };
    const frame = (name: string, verifiedPublisher: string | null) => {
      const view = { extensionId: 'exemple.panneau', name, version: '1.0.0', verifiedPublisher, placement: 'workspace', projectId: null, running: false, instanceId: null, description: null, publishedAt: null, lastIssue: null, networkOrigins: [] };
      const html = renderToStaticMarkup(createElement(PanelFrame, { view, ctx: { placement: 'workspace', projectId: null, openItem: () => undefined }, onChange: () => undefined }));
      return [...html.matchAll(/<bdi>([^<]*)<\/bdi>/g)].map((m) => m[1]);
    };
    expect(frame('a\u202eb', 'c\u00add')).toEqual(['a?b', 'c?d']);
    expect(frame(`Équipe ${FAMILY}`, FAMILY)).toEqual([`Équipe ${FAMILY}`, FAMILY]);
    expect(frame('\u200b', null)).toEqual(['?']);
    expect(frame('', null)).toEqual(['?']);
    expect(frame('x'.repeat(130), null)).toEqual(['x'.repeat(120)]);
  });
});

describe('lot G : aucun caractère invisible brut (B1)', () => {
  it.each(['tests/unit/bao-16-nettoyage-g.test.ts', 'tests/integration/bao-16-nettoyage-g.test.ts', 'src/core/extensions/panel.ts', 'src/renderer/features/extensions/ExtensionPanels.tsx', 'src/backend/modules/extensions/service.ts', 'src/backend/modules/extensions/service-base.ts', 'src/backend/modules/extensions/service-install.ts', 'src/backend/modules/extensions/service-support.ts'])('%s', (path) => {
    expect(firstInvisibleChar(readFileSync(path, 'utf8'), { tab: true, lineBreaks: true })).toBeNull();
    expect(readFileSync(path, 'utf8').includes(String.fromCharCode(13))).toBe(false);
  });
});
