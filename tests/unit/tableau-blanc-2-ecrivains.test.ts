/**
 * TABLEAU-BLANC TB-2 — écrivains purs du tableau blanc (branchés par l'index depuis TB-3) : SVG (formes, notes, textes, flèches, tracés en
 * `<polyline>`), cadre du dessin, plan textuel. Chaque balise et chaque attribut du SVG sont relevés un à un contre une
 * grammaire stricte ; l'attribut `points` n'est fait que de nombres écrits par le code.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import * as diagrams from '../../src/core/diagrams';
import { diagramSvg } from '../../src/core/diagrams';
import { attrs, el, num, PALETTE, textBlock } from '../../src/core/diagrams/svg-parts';
import { hasXml10ForbiddenChar } from '../../src/core/documents/xml';
import { checkWhiteboard, WHITEBOARD_SHAPES, type WhiteboardModel } from '../../src/core/diagrams/whiteboard-model';
import { whiteboardOutline, whiteboardOutlineEntries } from '../../src/core/diagrams/whiteboard-outline';
import { WHITEBOARD_DEFAULT_SIZE, WHITEBOARD_STROKE_PX, whiteboardBounds, whiteboardNodeBox, whiteboardSvg } from '../../src/core/diagrams/whiteboard-svg';
import { hostileMindmap, sampleMindmap, sampleProcedure } from '../fixtures/schemas/models';
import { HOSTILE_TEXTS, hostileWhiteboard, sampleWhiteboard, strokePoints } from '../fixtures/tableau-blanc/models';
import { withoutTags } from '../helpers/texte-html';

const board = (nodes: unknown[] = [], edges: unknown[] = [], strokes: unknown[] = []): WhiteboardModel => checkWhiteboard({ schemaVersion: 2, kind: 'whiteboard', nodes, edges, strokes });
const node = (extra: Record<string, unknown> = {}) => ({ id: 'e1', label: 'A', shape: 'rect', x: 0, y: 0, ...extra });
const stroke = (extra: Record<string, unknown> = {}) => ({ id: 't1', color: 'blue', width: 'thin', points: [0, 0, 10, 0], ...extra });
const count = (svg: string, tag: string) => (svg.match(new RegExp(`<${tag}[ >]`, 'g')) ?? []).length;

/** Grammaire stricte : balises admises, et pour chaque attribut admis la forme exacte de sa valeur. */
const TAG = /^<\/?[a-zA-Z][a-zA-Z0-9]*(\s+[a-zA-Z][a-zA-Z0-9:-]*="[^"<>]*")*\s*\/?>$/;
const TAGS = ['circle', 'desc', 'ellipse', 'g', 'line', 'polygon', 'polyline', 'rect', 'svg', 'text', 'title', 'tspan'];
const NUM = /^-?\d+(\.\d{1,2})?$/;
const PAIRS = /^-?\d+(\.\d{1,2})?,-?\d+(\.\d{1,2})?( -?\d+(\.\d{1,2})?,-?\d+(\.\d{1,2})?)*$/;
const COLORS = new Set(['#ffffff', '#111111', 'none', ...Object.values(PALETTE).flatMap((c) => [c.fill, c.stroke])]);
const ATTRIBUTES: Record<string, RegExp | ((v: string) => boolean)> = {
  ...Object.fromEntries(['x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'stroke-width', 'font-size'].map((n) => [n, NUM])),
  points: PAIRS,
  fill: (v) => COLORS.has(v),
  stroke: (v) => COLORS.has(v),
  'stroke-linecap': /^round$/,
  'stroke-linejoin': /^round$/,
  'text-anchor': /^(middle|start)$/,
  'dominant-baseline': /^central$/,
  'font-family': /^Segoe UI, Liberation Sans, Arial, sans-serif$/,
  viewBox: /^0 0 \d+ \d+$/,
  xmlns: /^http:\/\/www\.w3\.org\/2000\/svg$/,
  role: /^img$/,
};
const tagsOf = (svg: string) => svg.match(/<[^>]*>/g) ?? [];
const namesOf = (svg: string) => [...new Set(tagsOf(svg).filter((t) => !t.startsWith('</')).map((t) => /^<([a-zA-Z0-9]+)/.exec(t)![1]!))].sort();

function assertStrictSvg(svg: string): void {
  for (const tag of tagsOf(svg)) {
    expect(tag).toMatch(TAG);
    expect(TAGS).toContain(/^<\/?([a-zA-Z0-9]+)/.exec(tag)![1]);
    for (const [, name, value] of tag.matchAll(/\s([a-zA-Z][a-zA-Z0-9:-]*)="([^"]*)"/g)) {
      const rule = ATTRIBUTES[name!];
      expect(rule, `attribut inattendu « ${name} »`).toBeDefined();
      expect(typeof rule === 'function' ? rule(value!) : rule!.test(value!), `attribut ${name}="${value!.slice(0, 80)}"`).toBe(true);
    }
  }
  // Hors des balises, plus aucun chevron : tout texte est échappé.
  expect(withoutTags(svg)).not.toMatch(/[<>]/);
  expect(svg).not.toMatch(/<script|<foreignObject|<iframe|<image|<use|<style|<a[\s>]|<animate|<set[\s>]/i);
  // Dans les balises seulement : un libellé peut contenir ces mots, il reste du texte échappé.
  const markup = tagsOf(svg).join('');
  expect(markup).not.toMatch(/\s(on[a-z]+|href|xlink:href|src|style)=/i);
  expect(markup).not.toMatch(/url\(|javascript:|data:|@import/i);
  expect(markup).not.toMatch(/=\s*'/);
  expect(svg).not.toMatch(/NaN|Infinity/);
  expect(hasXml10ForbiddenChar(svg)).toBe(false);
}

describe('TB-2 — écrivain SVG du tableau blanc', () => {
  it('un tracé seul : document écrit à l’octet (valeurs posées à la main)', () => {
    expect(whiteboardSvg(board([], [], [stroke()]))).toEqual({
      svg:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 58 48" width="58" height="48" role="img"><title>Tableau blanc</title><desc>Tableau blanc : 0 élément, 0 flèche, 1 tracé à main levée.</desc>' +
        '<rect x="0" y="0" width="58" height="48" fill="#ffffff"/><polyline points="24,24 34,24" fill="none" stroke="#1d4ed8" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      width: 58,
      height: 48,
    });
  });

  it('tableau d’exemple : une figure par élément, une ligne et une pointe par flèche, une `<polyline>` par tracé, une pastille par note reliée', () => {
    const { svg, width, height } = whiteboardSvg(sampleWhiteboard(), { title: 'Atelier' });
    expect([width, height]).toEqual([648, 548]);
    expect(svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 648 548" width="648" height="548" role="img"><title>Atelier</title><desc>Tableau blanc : 5 éléments, 2 flèches, 2 tracés à main levée.</desc>`)).toBe(true);
    expect(count(svg, 'rect')).toBe(1 + 1 + 1 + 1); // fond, rectangle, note, fond du libellé d'une flèche
    expect(count(svg, 'ellipse')).toBe(1);
    expect(count(svg, 'polygon')).toBe(1 + 2 + 1); // losange, deux pointes de flèche, pointe du tracé fléché
    expect(count(svg, 'line')).toBe(2);
    expect(count(svg, 'polyline')).toBe(2);
    expect(count(svg, 'circle')).toBe(1);
    expect(count(svg, 'text')).toBe(5 + 1);
    for (const text of ['Accueil', 'Instruction', 'Complet ?', 'À faire lundi', 'appeler la banque', 'relire le devis', 'Atelier du 12', 'ensuite']) expect(svg).toContain(`>${text}</tspan>`);
    expect(namesOf(svg)).toEqual(TAGS);
    // Ordre du dessin : flèches, puis éléments, puis tracés par-dessus.
    expect(svg.lastIndexOf('<line ')).toBeLessThan(svg.indexOf('<g>'));
    expect(svg.lastIndexOf('<g>')).toBeLessThan(svg.indexOf('<polyline '));
    assertStrictSvg(svg);
  });

  it('ni l’identifiant d’une tâche reliée ni un identifiant d’élément ne sont écrits', () => {
    const { svg } = whiteboardSvg(sampleWhiteboard());
    expect(svg).not.toContain('tache-secrete-0001');
    expect(svg).not.toMatch(/\bid=|e4|t1/);
  });

  it('tracés : `points` fait de nombres seulement, décalés dans le cadre ; épaisseur et couleur tirées des listes du code', () => {
    const model = board([], [], [stroke({ points: [-50.5, 20, 0, 0.1, 100000, -100000] }), stroke({ id: 't2', width: 'medium', color: 'red', points: [0, 0, 5, 5] }), stroke({ id: 't3', width: 'thick', color: 'neutral', points: [1, 1, 2, 2] })]);
    const { svg } = whiteboardSvg(model);
    const lists = [...svg.matchAll(/<polyline points="([^"]*)"/g)].map((m) => m[1]!);
    expect(lists).toEqual(['24,100044 74.5,100024.1 100074.5,24', '74.5,100024 79.5,100029', '75.5,100025 76.5,100026']);
    for (const list of lists) expect(list).toMatch(PAIRS);
    expect([...svg.matchAll(/<polyline [^>]*stroke="([^"]*)" stroke-width="([^"]*)"/g)].map((m) => [m[1], m[2]])).toEqual([[PALETTE.blue.stroke, '1.5'], [PALETTE.red.stroke, '3'], [PALETTE.neutral.stroke, '6']]);
    expect(WHITEBOARD_STROKE_PX).toEqual({ thin: 1.5, medium: 3, thick: 6 });
    assertStrictSvg(svg);
  });

  it('tracé fléché : une pointe au bout, dans la couleur du tracé, tournée dans le sens du dernier segment', () => {
    const { svg } = whiteboardSvg(board([], [], [stroke({ points: [0, 0, 100, 0], arrow: true, color: 'green' })]));
    // Bout en (124 ; 24) ; pointe de 11 de long (8 + 2 × 1,5), demi-largeur 5,5.
    expect(svg).toContain(`<polygon points="124,24 113,29.5 113,18.5" fill="${PALETTE.green.stroke}"/>`);
    // Deux derniers points confondus : la pointe suit le dernier segment qui a une longueur.
    const flat = whiteboardSvg(board([], [], [stroke({ points: [0, 0, 100, 0, 100, 0], arrow: true })])).svg;
    expect(flat).toContain('<polygon points="124,24 113,29.5 113,18.5"');
    // Tracé réduit à un point : pas de pointe (aucune direction), le tracé reste dessiné.
    const dot = whiteboardSvg(board([], [], [stroke({ points: [5, 5, 5, 5], arrow: true })])).svg;
    expect(count(dot, 'polygon')).toBe(0);
    expect(count(dot, 'polyline')).toBe(1);
  });

  it('flèche entre deux éléments : du bord au bord (rectangle, ellipse, losange), pointe à l’arrivée', () => {
    const model = board([node({ id: 'a', shape: 'rect' }), node({ id: 'b', shape: 'ellipse', x: 300, y: 300 }), node({ id: 'c', shape: 'diamond', x: 300, y: 600 })], [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }]);
    const { svg } = whiteboardSvg(model);
    const lines = [...svg.matchAll(/<line x1="([^"]*)" y1="([^"]*)" x2="([^"]*)" y2="([^"]*)"/g)].map((m) => m.slice(1, 5).map(Number));
    expect(lines).toHaveLength(2);
    const a = whiteboardNodeBox(model.nodes[0]!);
    const b = whiteboardNodeBox(model.nodes[1]!);
    const c = whiteboardNodeBox(model.nodes[2]!);
    const onEllipse = (x: number, y: number) => ((x - 24 - (b.x + b.w / 2)) / (b.w / 2)) ** 2 + ((y - 24 - (b.y + b.h / 2)) / (b.h / 2)) ** 2;
    // a → b, en diagonale : départ sur le bord bas du rectangle, arrivée sur l'ellipse (pas sur le rectangle qui l'entoure).
    expect(lines[0]![1]).toBe(24 + a.y + a.h);
    expect(lines[0]![2]).toBeGreaterThan(24 + b.x + 10);
    expect(onEllipse(lines[0]![2]!, lines[0]![3]!)).toBeCloseTo(1, 2);
    // b → c : départ sur l'ellipse, arrivée sur le sommet haut du losange (centres alignés).
    expect(onEllipse(lines[1]![0]!, lines[1]![1]!)).toBeCloseTo(1, 2);
    expect([lines[1]![2], lines[1]![3]]).toEqual([24 + c.x + c.w / 2, 24 + c.y]);
    expect(count(svg, 'polygon')).toBe(1 + 2);
    assertStrictSvg(svg);
  });

  it('note sur plusieurs lignes : une ligne `<tspan>` par ligne, ligne trop longue coupée, suite remplacée par « … »', () => {
    const three = whiteboardSvg(board([node({ shape: 'note', label: 'un\ndeux\ntrois' })])).svg;
    expect([...three.matchAll(/<tspan [^>]*>([^<]*)<\/tspan>/g)].map((m) => m[1])).toEqual(['un', 'deux', 'trois']);
    expect(three).toMatch(/<text text-anchor="start"/);
    // Ligne vide au milieu : gardée (une ligne `<tspan>` vide).
    const gap = whiteboardSvg(board([node({ shape: 'note', label: 'un\n\ntrois' })])).svg;
    expect([...gap.matchAll(/<tspan [^>]*>([^<]*)<\/tspan>/g)].map((m) => m[1])).toEqual(['un', '', 'trois']);
    // Note par défaut de 200 × 140 : 25 signes par ligne, 7 lignes.
    const long = whiteboardSvg(board([node({ shape: 'note', label: 'Vérifier le dossier complet avant la réunion de lundi\nfin' })])).svg;
    expect([...long.matchAll(/<tspan [^>]*>([^<]*)<\/tspan>/g)].map((m) => m[1])).toEqual(['Vérifier le dossier', 'complet avant la réunion', 'de lundi', 'fin']);
    const many = whiteboardSvg(board([node({ shape: 'note', label: Array.from({ length: 30 }, (_, k) => `ligne ${k + 1}`).join('\n') })])).svg;
    expect([...many.matchAll(/<tspan [^>]*>([^<]*)<\/tspan>/g)].map((m) => m[1])).toEqual(['ligne 1', 'ligne 2', 'ligne 3', 'ligne 4', 'ligne 5', 'ligne 6', 'ligne 7…']);
    const tall = whiteboardSvg(board([node({ shape: 'note', h: 2000, label: Array.from({ length: 30 }, (_, k) => `ligne ${k + 1}`).join('\n') })])).svg;
    expect(count(tall, 'tspan')).toBe(30);
    for (const svg of [three, gap, long, many, tall]) assertStrictSvg(svg);
  });

  it('pas des lignes d’une note : celui de l’aide `textBlock` réemployée', () => {
    const ys = (svg: string) => [...svg.matchAll(/<tspan x="[^"]*" y="([^"]*)"/g)].map((m) => Number(m[1]));
    const mine = ys(whiteboardSvg(board([node({ shape: 'note', label: 'un\ndeux' })])).svg);
    const helper = ys(textBlock(['un', 'deux'], 0, 0));
    expect(mine[1]! - mine[0]!).toBe(helper[1]! - helper[0]!);
    // Texte centré en hauteur dans la note (200 × 140 en (0 ; 0), décalée de 24).
    expect((mine[0]! + mine[1]!) / 2).toBe(24 + 70);
  });

  it('libellés hostiles (`<script>`, `]]>`, guillemets, balises, `url(`) : rendus en texte, jamais en balise ni en attribut', () => {
    const { svg } = whiteboardSvg(hostileWhiteboard(), { title: '</title><script>alert(3)</script>' });
    assertStrictSvg(svg);
    expect(namesOf(svg)).toEqual(TAGS.filter((t) => t !== 'circle'));
    expect(svg).toContain('<title>&lt;/title&gt;&lt;script&gt;alert(3)&lt;/script&gt;</title>');
    expect(svg).toContain('&lt;script&gt;alert(1)&lt;/scrip');
    expect(svg).toContain(']]&gt;&lt;svg onload=&quot;x&quot;&gt;');
    expect(svg).not.toContain(']]>');
    for (const text of HOSTILE_TEXTS.filter((l) => /[<"]/.test(l))) expect(svg).not.toContain(text);
  });

  it('`<script>` sur deux lignes d’une note : deux lignes de texte', () => {
    const { svg } = whiteboardSvg(board([node({ shape: 'note', label: '<script>\nalert(1)</script>' })]));
    expect([...svg.matchAll(/<tspan [^>]*>([^<]*)<\/tspan>/g)].map((m) => m[1])).toEqual(['&lt;script&gt;', 'alert(1)&lt;/script&gt;']);
    assertStrictSvg(svg);
  });

  it('une apostrophe reste du texte : tout attribut est entre guillemets doubles', () => {
    const { svg } = whiteboardSvg(board([node({ label: "l'idée d'Anne" })]), { title: "L'essai" });
    expect(svg).toContain(">l'idée d'Anne</tspan>");
    expect(svg).toContain("<title>L'essai</title>");
    assertStrictSvg(svg);
  });

  it('modèle non validé : un point qui n’est pas un nombre n’est jamais écrit ; un caractère de contrôle ne casse pas le XML', () => {
    const raw = { schemaVersion: 2, kind: 'whiteboard', nodes: [{ id: 'a', label: 'a\u0000b\u000bc', shape: 'rect', x: 0, y: 0 }], edges: [{ from: 'a', to: 'fantome' }], strokes: [{ id: 't', color: 'red', width: 'thin', points: [0, 0, '"/><script>alert(1)</script>', 5, 10, 10, Number.NaN, 1, 20, Number.POSITIVE_INFINITY] }] } as unknown as WhiteboardModel;
    const { svg, width, height } = whiteboardSvg(raw);
    expect(svg).toContain('<polyline points="24,24 34,34"');
    expect([width, height]).toEqual([228, 128]);
    expect(count(svg, 'line')).toBe(0);
    assertStrictSvg(svg);
  });

  it('élément sans texte : figure seule, aucun `<text>` ; tableau vide : cadre minimal', () => {
    const blank = whiteboardSvg(board(WHITEBOARD_SHAPES.map((shape, k) => node({ id: `e${k}`, shape, label: k % 2 === 0 ? '' : '   ', x: k * 300 })))).svg;
    expect(count(blank, 'text')).toBe(0);
    expect([count(blank, 'rect'), count(blank, 'ellipse'), count(blank, 'polygon')]).toEqual([1 + 2, 1, 1]);
    const empty = whiteboardSvg(board());
    expect([empty.width, empty.height]).toEqual([248, 128]);
    expect(empty.svg).toContain('<desc>Tableau blanc : 0 élément, 0 flèche, 0 tracé à main levée.</desc>');
    assertStrictSvg(blank);
    assertStrictSvg(empty.svg);
  });

  it('texte libre : sans cadre, dans la couleur choisie ; formes : fond et trait de la palette', () => {
    const { svg } = whiteboardSvg(board([node({ shape: 'text', label: 'Titre', color: 'red' }), node({ id: 'e2', shape: 'text', label: 'Sans couleur', y: 100 }), node({ id: 'e3', color: 'green', y: 200 }), node({ id: 'e4', shape: 'note', y: 400 })]));
    expect(svg).toMatch(new RegExp(`<text [^>]*fill="${PALETTE.red.stroke}"[^>]*><tspan [^>]*>Titre</tspan>`));
    expect(svg).toMatch(/<text [^>]*fill="#111111"[^>]*><tspan [^>]*>Sans couleur<\/tspan>/);
    expect(svg).toContain(`fill="${PALETTE.green.fill}" stroke="${PALETTE.green.stroke}" stroke-width="1.5"`);
    // Une note sans couleur choisie est jaune.
    expect(svg).toContain(`fill="${PALETTE.yellow.fill}" stroke="${PALETTE.yellow.stroke}"`);
    expect(count(svg, 'rect')).toBe(1 + 1 + 1);
    assertStrictSvg(svg);
  });

  it('cadre du dessin : couvre les éléments, les tracés et le libellé des flèches, à coordonnées négatives aussi', () => {
    expect(WHITEBOARD_DEFAULT_SIZE).toEqual({ rect: { w: 180, h: 80 }, ellipse: { w: 180, h: 100 }, diamond: { w: 180, h: 110 }, note: { w: 200, h: 140 }, text: { w: 200, h: 32 } });
    expect(whiteboardNodeBox(board([node({ x: 5, y: 6, w: 30, h: 40 })]).nodes[0]!)).toEqual({ x: 5, y: 6, w: 30, h: 40 });
    const model = board([node({ x: -500, y: -300 }), node({ id: 'e2', x: 400, y: 200, w: 100, h: 40 })], [], [stroke({ points: [-900, 0, 0, 700.5] })]);
    expect(whiteboardBounds(model)).toEqual({ x: -900, y: -300, w: 1400, h: 1000.5 });
    const { svg, width, height } = whiteboardSvg(model);
    expect([width, height]).toEqual([1448, 1049]);
    for (const m of svg.matchAll(/\s(?:x|y|x1|x2|y1|y2|cx|cy)="(-?[0-9.]+)"/g)) expect(Number(m[1]) >= 0 && Number(m[1]) <= Math.max(width, height)).toBe(true);
    for (const m of svg.matchAll(/points="([^"]*)"/g)) for (const v of m[1]!.split(/[ ,]/)) expect(Number(v) >= 0 && Number(v) <= Math.max(width, height)).toBe(true);
    // Deux éléments étroits l'un sous l'autre : le libellé de la flèche dépasse leur largeur, le cadre le couvre.
    const narrow = board([node({ id: 'a', w: 20, h: 20 }), node({ id: 'b', w: 20, h: 20, y: 200 })], [{ from: 'a', to: 'b', label: 'un libellé assez long ici' }]);
    const bounds = whiteboardBounds(narrow);
    expect(bounds.x).toBeLessThan(-50);
    const out = whiteboardSvg(narrow);
    for (const m of out.svg.matchAll(/<rect x="(-?[0-9.]+)" y="[^"]*" width="([0-9.]+)"/g)) expect(Number(m[1]) >= 0 && Number(m[1]) + Number(m[2]) <= out.width).toBe(true);
    expect(whiteboardBounds(board())).toEqual({ x: 0, y: 0, w: 200, h: 80 });
  });

  it('aux bornes : 100 000 points, 2 000 éléments et 2 000 flèches dessinés, taille raisonnable', () => {
    const strokes = Array.from({ length: 20 }, (_, k) => stroke({ id: `t${k}`, points: strokePoints(5000, k) }));
    const nodes = Array.from({ length: 2000 }, (_, k) => node({ id: `e${k}`, label: 'x'.repeat(300), x: (k % 50) * 200, y: Math.floor(k / 50) * 100 }));
    const edges = Array.from({ length: 1999 }, (_, k) => ({ from: `e${k}`, to: `e${k + 1}` }));
    const { svg } = whiteboardSvg(board(nodes, edges, strokes));
    expect(count(svg, 'polyline')).toBe(20);
    expect(count(svg, 'line')).toBe(1999);
    expect(svg.length).toBeLessThan(4 * 1024 * 1024);
    expect(svg.match(/<polyline points="([^"]*)"/)![1]!.split(' ')).toHaveLength(5000);
    assertStrictSvg(svg);
  });

  it('pièces communes (`svg-parts.ts`, TB-3) : les aides sont réemployées, l’écrivain des schémas écrit comme avant', () => {
    expect(num(1.005)).toBe('1');
    expect(num(12.345)).toBe('12.35');
    expect(attrs({ a: 'x"y', b: 2 })).toBe(' a="x&quot;y" b="2"');
    expect(el('g', {}, '')).toBe('<g></g>');
    expect(el('rect', { x: 1 })).toBe('<rect x="1"/>');
    expect(Object.keys(PALETTE)).toEqual(['neutral', 'blue', 'green', 'yellow', 'orange', 'red', 'purple']);
    // Empreinte relevée sur `svg-writer.ts` **avant** le passage (tête `bac809427`) : trois dessins, à l'octet.
    // Refaite pour SD-15 : seule l'étiquette du lien trop court de la carte hostile a changé de place.
    // Seule la description a changé de mots depuis (D-1424) : « 5 formes, 4 liens » au lieu de « 5 nœud(s), 4 lien(s) ».
    const all = [diagramSvg(sampleMindmap(), { title: 'Carte du projet' }), diagramSvg(sampleProcedure()), diagramSvg(hostileMindmap())].map((d) => d.svg).join('\n').replace(/ : (\d+) formes?, (\d+) liens?\./g, ' : $1 nœud(s), $2 lien(s).');
    expect(all).toHaveLength(9685);
    expect(createHash('sha256').update(all).digest('hex')).toBe('72668c2b93a0826d4406a4bbb9fd3f0ad02330ab41b23c46f98ae2cba96b6028');
  });

  it('branché par l’index (TB-3) : l’écrivain et le plan du tableau blanc y sont ; les pièces internes de l’écrivain n’y sont pas', () => {
    expect(diagrams.whiteboardSvg).toBe(whiteboardSvg);
    expect(diagrams.whiteboardBounds).toBe(whiteboardBounds);
    expect(diagrams.whiteboardOutline).toBe(whiteboardOutline);
    expect(diagrams.whiteboardOutlineEntries).toBe(whiteboardOutlineEntries);
    for (const internal of ['attrs', 'el', 'num', 'PALETTE', 'textBlock']) expect(Object.keys(diagrams)).not.toContain(internal);
  });
});

describe('TB-2 — plan textuel du tableau blanc', () => {
  it('tableau d’exemple : textes dans l’ordre de lecture, flèches « A → B », puis les tracés sans équivalent textuel', () => {
    expect(whiteboardOutline(sampleWhiteboard()).split('\n')).toEqual([
      'Texte : Atelier du 12',
      'Rectangle : Accueil',
      'Ellipse : Instruction',
      'Note : À faire lundi',
      '  appeler la banque',
      '  relire le devis',
      'Losange : Complet ?',
      'Flèches :',
      '  « Accueil » → « Instruction »',
      '  « Instruction » → « Complet ? » (ensuite)',
      '2 tracés à main levée, sans équivalent textuel',
    ]);
    expect(whiteboardOutlineEntries(sampleWhiteboard()).map((e) => [e.depth, e.nodeId])).toEqual([[0, 'e5'], [0, 'e1'], [0, 'e2'], [0, 'e4'], [1, 'e4'], [1, 'e4'], [0, 'e3'], [0, undefined], [1, undefined], [1, undefined], [0, undefined]]);
  });

  it('ordre de lecture : de haut en bas puis de gauche à droite, quel que soit l’ordre du modèle ; à égalité, l’ordre du modèle', () => {
    const model = board([node({ id: 'd', label: 'D', x: 50, y: 100 }), node({ id: 'c', label: 'C', x: 0, y: 100 }), node({ id: 'b', label: 'B', x: 500, y: 0 }), node({ id: 'a', label: 'A', x: -10, y: 0 }), node({ id: 'z', label: 'Z', x: -10, y: -0.5 }), node({ id: 'e', label: 'E', x: 50, y: 100 })]);
    expect(whiteboardOutlineEntries(model).map((e) => e.nodeId)).toEqual(['z', 'a', 'b', 'c', 'd', 'e']);
  });

  it('ni titre, ni identifiant de tâche, ni identifiant d’élément dans le plan', () => {
    const text = whiteboardOutline(sampleWhiteboard());
    expect(text).not.toContain('tache-secrete-0001');
    expect(text).not.toMatch(/itemId|e4|t1/);
  });

  it('tracés : accord du nombre ; tableau vide dit', () => {
    expect(whiteboardOutline(board([], [], [stroke()]))).toBe('1 tracé à main levée, sans équivalent textuel');
    expect(whiteboardOutline(board([], [], [stroke(), stroke({ id: 't2' }), stroke({ id: 't3' })]))).toBe('3 tracés à main levée, sans équivalent textuel');
    expect(whiteboardOutline(board([node()]))).toBe('Rectangle : A');
    expect(whiteboardOutline(board())).toBe('Tableau blanc vide');
    expect(whiteboardOutlineEntries(board())).toEqual([{ depth: 0, text: 'Tableau blanc vide' }]);
  });

  it('note : lignes gardées en retrait, lignes vides passées ; élément sans texte lisible', () => {
    expect(whiteboardOutline(board([node({ shape: 'note', label: 'un\n\n   \ntrois' })]))).toBe('Note : un\n  trois');
    expect(whiteboardOutline(board([node({ shape: 'note', label: '' }), node({ id: 'e2', label: '  ', shape: 'ellipse', y: 10 })]))).toBe('Note : (sans titre)\nEllipse : (sans titre)');
  });

  it('flèche vers une note : sa première ligne, « … » s’il y en a d’autres ; libellé de la flèche entre parenthèses', () => {
    const model = board([node({ id: 'a', shape: 'note', label: 'un\ndeux' }), node({ id: 'b', shape: 'text', label: '', y: 300 })], [{ from: 'a', to: 'b', label: '  oui  ' }, { from: 'b', to: 'a' }]);
    expect(whiteboardOutline(model).split('\n').slice(-3)).toEqual(['Flèches :', '  « un … » → « (sans titre) » (oui)', '  « (sans titre) » → « un … »']);
  });

  it('libellé hostile : texte brut, tel quel (le plan n’est pas du balisage) ; modèle non validé : flèche vers un élément absent passée', () => {
    expect(whiteboardOutline(board([node({ label: '<script>alert(1)</script>' })]))).toBe('Rectangle : <script>alert(1)</script>');
    const raw = { schemaVersion: 2, kind: 'whiteboard', nodes: [{ id: 'a', label: 'A', shape: 'rect', x: 0, y: 0 }], edges: [{ from: 'a', to: 'fantome' }], strokes: [] } as unknown as WhiteboardModel;
    expect(whiteboardOutline(raw)).toBe('Rectangle : A\nFlèches :');
  });

  it('aux bornes : 2 000 notes de 30 lignes, plan complet', () => {
    const label = Array.from({ length: 30 }, (_, k) => `l${k}`).join('\n');
    const entries = whiteboardOutlineEntries(board(Array.from({ length: 2000 }, (_, k) => node({ id: `e${k}`, shape: 'note', label, y: k }))));
    expect(entries).toHaveLength(60_000);
    expect(entries[59_999]).toEqual({ depth: 1, text: 'l29', nodeId: 'e1999' });
  });
});
