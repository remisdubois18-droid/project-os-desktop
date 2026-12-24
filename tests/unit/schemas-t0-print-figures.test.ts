/**
 * SCHEMAS T0 — figure imprimable. `PrintDocument.figures` reçoit des **modèles** de schéma, jamais du SVG : `printHtml`
 * revalide chaque modèle et appelle lui-même l'écrivain SVG du noyau. Un document sans figure sort à l'octet près comme
 * avant (empreintes relevées sur `print-html.ts` avant l'ajout) ; la borne d'octets compte la figure ; `PRINT_CSP` ne change pas.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PRINT_CSP, PRINT_HTML_LIMITS, PRINT_MAX_FIGURES, printHtml, viewPrintDocument, type PrintDocument } from '../../src/core/documents/print-html';
import { HOSTILE_LABELS, hostileMindmap, sampleMindmap, sampleProcedure } from '../fixtures/schemas/models';

const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

const PLAIN: PrintDocument = { title: 'Titre & <b>', subtitle: 'Projet "A"', tables: [{ heading: 'Tâches', columns: ['N°', 'Nom'], rows: [['1', 'Écrire <la> note'], ['2', '']] }, { columns: ['Vide'], rows: [] }], footer: 'Produit par Project OS le 19 novembre 2026 à 10:00', orientation: 'portrait' };
const VIEW = viewPrintDocument('Projet', 'Vue liste', ['Réf.', 'Titre'], [['A-1', 'Un'], ['A-2', 'Deux']], 'Pied');

describe('SCHEMAS T0 — impression sans figure : à l’octet près comme avant', () => {
  // Empreintes relevées avant tout changement de `print-html.ts` (branche `claude/scr-integration`, 2026-11-19).
  // Registres-4 : la feuille de style ne coupe plus les mots et la classe « n » garde une référence entière ; le reste est identique.
  it.each([
    ['document à deux tables', PLAIN, '26e8ad2a4ccfd1076b61f87ee23aa44c725ac6ecbaa702d41e65686327885b74'],
    ['vue de la méthode', VIEW, '0a62715c457a5b0d9e6ec4b21fd29103847a9ef5f37292accc8fd03c8bc1916d'],
  ])('%s', (_name, doc, expected) => {
    expect(sha(printHtml(doc))).toBe(expected);
    expect(sha(printHtml({ ...doc, figures: [] }))).toBe(expected);
  });

  it('la politique de contenu du document imprimé ne change pas', () => {
    expect(PRINT_CSP).toBe("default-src 'none'; style-src 'unsafe-inline'; script-src 'none'; img-src 'none'; font-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'");
  });
});

describe('SCHEMAS T0 — figure : modèle revalidé, SVG écrit par le noyau', () => {
  const withFigure = (model: unknown, heading?: string): PrintDocument => ({ ...PLAIN, figures: [{ model: model as never, ...(heading ? { heading } : {}) }] });

  it('la figure est un SVG en ligne, après les tables, suivie du plan textuel', () => {
    const html = printHtml(withFigure(sampleProcedure(), 'Procédure d’instruction'));
    const table = html.lastIndexOf('</table>');
    const svg = html.indexOf('<svg ');
    const plan = html.indexOf('1. Début : Réception de la demande');
    expect(table).toBeGreaterThan(0);
    expect(svg).toBeGreaterThan(table);
    expect(plan).toBeGreaterThan(html.indexOf('</svg>'));
    expect(html).toContain('si « Oui » alors étape 4');
    expect(html).toContain('<h2>Procédure d’instruction</h2>');
    expect(html.endsWith('</footer></body></html>')).toBe(true);
    // Rien n'est chargé : ni image, ni lien, ni feuille de style extérieure.
    expect(html).not.toMatch(/<img|<image|href=|<link|url\(|<iframe|<object|<embed/i);
  });

  it('un modèle non valide est refusé (champ inconnu, cycle, sorte inconnue, SVG fourni)', () => {
    const base = sampleMindmap();
    expect(() => printHtml(withFigure({ ...base, extra: 1 }))).toThrowError(/champ inconnu « extra »/);
    expect(() => printHtml(withFigure({ ...base, edges: [], nodes: [{ id: 'a', label: 'A', x: 0, y: 0, parent: 'b' }, { id: 'b', label: 'B', x: 0, y: 0, parent: 'a' }] }))).toThrowError(/Cycle/);
    expect(() => printHtml(withFigure({ ...base, kind: 'bpmn' }))).toThrowError(/Sorte de schéma inconnue/);
    expect(() => printHtml(withFigure('<svg onload="alert(1)"></svg>'))).toThrowError(/Schéma refusé/);
    expect(() => printHtml({ ...PLAIN, figures: [{ model: base, svg: '<svg/>' } as never] })).toThrowError(/Figure : champ inconnu/);
  });

  it('un libellé hostile ne sort jamais d’un attribut ni d’un texte', () => {
    const html = printHtml(withFigure(hostileMindmap()));
    // Toute balise du document suit la grammaire stricte : nom, attributs entre guillemets doubles sans `"`, `<` ni `>`.
    const tags = html.match(/<[^>]*>/g) ?? [];
    for (const tag of tags) expect(tag).toMatch(/^<\/?[a-zA-Z!][a-zA-Z0-9]*(\s+[a-zA-Z][a-zA-Z0-9:-]*(="[^"<>]*")?)*\s*\/?>$/);
    // Hors des balises, plus aucun chevron : un libellé n'a ouvert ni fermé aucune balise.
    expect(html.split(/<[^>]*>/).join('')).not.toMatch(/[<>]/);
    const svg = html.slice(html.indexOf('<svg '), html.indexOf('</svg>') + 6);
    const names = new Set((svg.match(/<[a-zA-Z]+/g) ?? []).map((t) => t.slice(1)));
    expect([...names].sort()).toEqual(['desc', 'g', 'line', 'polygon', 'rect', 'svg', 'text', 'title', 'tspan']);
    const attributes = new Set([...svg.matchAll(/\s([a-zA-Z][a-zA-Z0-9:-]*)="/g)].map((m) => m[1]!));
    for (const name of attributes) expect(name).not.toMatch(/(?:^on)|href|src/i);
    // Les libellés sont là, en texte échappé ; aucun n'apparaît brut.
    expect(svg).toContain('&lt;script&gt;');
    expect(svg).toContain('&quot; onload=&quot;alert(1)');
    for (const label of HOSTILE_LABELS.filter((l) => /[<"]/.test(l))) expect(html).not.toContain(label);
    expect(html).not.toContain(']]>');
  });

  it('la borne d’octets compte la figure elle-même (pas seulement son plan)', () => {
    const bytes = (text: string) => new TextEncoder().encode(text).length;
    // 32 000 octets par cellule, en mots courts : un mot sans fin recevrait de quoi se couper (registres-4), donc des octets de plus.
    const cell = 'éé é '.repeat(4_000);
    const doc = (n: number, pad: number): PrintDocument => ({ title: 'T', tables: [{ columns: ['C'], rows: [...Array.from({ length: n }, () => [cell]), ['a '.repeat(pad).slice(0, pad)]] }], footer: 'F' });
    // Document sans figure réglé pour laisser exactement 30 000 octets sous la borne.
    const n = Math.floor(PRINT_HTML_LIMITS.maxBytes / 32_009) - 2;
    const room = PRINT_HTML_LIMITS.maxBytes - bytes(printHtml(doc(n, 0)));
    expect(room).toBeGreaterThan(40_000);
    const tuned = doc(n, room - 30_000);
    expect(PRINT_HTML_LIMITS.maxBytes - bytes(printHtml(tuned))).toBe(30_000);
    // 400 nœuds au libellé d'une lettre : le plan pèse moins que la place restante, le SVG la dépasse.
    const big = { ...sampleMindmap(), nodes: Array.from({ length: 400 }, (_, k) => ({ id: `n${k}`, label: 'x', x: k, y: k })), edges: [] };
    const small = printHtml({ title: 'T', tables: [], footer: 'F', figures: [{ model: big as never }] });
    const svgBytes = bytes(small.slice(small.indexOf('<svg '), small.indexOf('</svg>') + 6));
    const planBytes = bytes(small.slice(small.indexOf('</svg>') + 6));
    expect(planBytes).toBeLessThan(30_000);
    expect(svgBytes).toBeGreaterThan(30_000);
    expect(() => printHtml({ ...tuned, figures: [{ model: big as never }] })).toThrowError(/dépasse 20 Mio/);
    // Avec assez de place, la même figure passe.
    expect(printHtml({ ...doc(n - 10, 0), figures: [{ model: big as never }] })).toContain('<svg ');
    // Quatre documents de 20 Mio écrits en entier : quinze secondes sur un poste chargé.
  }, 90_000);

  it('pas plus de figures que la borne', () => {
    const figures = Array.from({ length: PRINT_MAX_FIGURES + 1 }, () => ({ model: sampleMindmap() }));
    expect(() => printHtml({ ...PLAIN, figures })).toThrowError(/figures/);
  });
});
