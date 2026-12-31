/**
 * Grande procédure (D-1423) : disposition sur plusieurs rangées quand il y a des couloirs, et PDF en A3 ou sur plusieurs pages A4.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { checkDiagram, diagramSvg, diagramVsdxParts, laneBands, linkDetours, linkPoints, nodeBox, type DiagramModel } from '../../src/core/diagrams';
import { diagramTiles, printedTextSize, READABLE_PT } from '../../src/core/documents/diagram-sheets';
import { printHtml } from '../../src/core/documents/print-html';
import { layoutDiagram, layoutRows } from '../../src/renderer/components/diagram/layout';
import { arranged } from '../../src/renderer/features/diagrams/model-ops';
import { addNext } from '../../src/renderer/features/diagrams/several-ops';
import { SheetDialog, sheetChoices } from '../../src/renderer/features/diagrams/SheetDialog';

const lanes = ['Demandeur', 'Achats', 'Direction', 'Fournisseur'].map((label, k) => ({ id: `l${k}`, label }));
/** Une suite d'étapes qui change souvent d'acteur, avec un retour. */
const procedure = (n: number): DiagramModel => ({
  schemaVersion: 1,
  kind: 'procedure',
  lanes,
  nodes: Array.from({ length: n }, (_, k) => ({ id: `n${k}`, label: `Étape ${k}`, x: 0, y: 0, shape: k === 0 ? 'start' : k % 5 === 3 ? 'decision' : 'step', lane: `l${[0, 1, 1, 2, 1, 3, 0][k % 7]}` })),
  edges: [...Array.from({ length: n - 1 }, (_, k) => ({ from: `n${k}`, to: `n${k + 1}` })), ...(n > 4 ? [{ from: 'n3', to: 'n1', label: 'Non' }] : [])],
});
const box = (m: DiagramModel, id: string) => nodeBox(m, m.nodes.find((n) => n.id === id)!);
const crossing = (m: DiagramModel) => {
  const all = m.nodes.map((n) => nodeBox(m, n));
  return all.some((a, i) => all.slice(i + 1).some((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h));
};

describe('procédure à couloirs sur plusieurs rangées', () => {
  const long = layoutDiagram(procedure(20));
  const rows = layoutDiagram(procedure(20), 'rows');

  it('une seule rangée reste la disposition ordinaire', () => {
    expect(laneBands(long)).toHaveLength(4);
    expect(laneBands(long).every((b) => b.again === undefined)).toBe(true);
    expect(long.edges.some((e) => e.route)).toBe(false);
  });
  it('chaque acteur revient à chaque rangée, dans le même ordre, sans que deux bandes se touchent', () => {
    const bands = laneBands(rows).sort((a, b) => a.y - b.y);
    expect(bands.length).toBeGreaterThan(4);
    for (const [k, b] of bands.entries()) if (k > 0) expect(b.y).toBeGreaterThanOrEqual(bands[k - 1]!.y + bands[k - 1]!.h);
    expect(bands.slice(0, 4).map((b) => b.id)).toEqual(['l0', 'l1', 'l2', 'l3']);
    expect(bands[4]).toMatchObject({ id: 'l0', again: 1 });
    // Une étape est dans une bande de son acteur, jamais dans celle d'un autre.
    for (const n of rows.nodes) {
      const own = nodeBox(rows, n);
      expect(bands.filter((b) => own.y >= b.y && own.y + own.h <= b.y + b.h).map((b) => b.id)).toEqual([n.lane]);
    }
  });
  it('aucune étape ne se chevauche, le schéma reste valide et rien d’autre ne change', () => {
    expect(crossing(rows)).toBe(false);
    expect(checkDiagram(rows)).toEqual(rows);
    expect(rows.nodes.map(({ x: _x, y: _y, ...n }) => n)).toEqual(procedure(20).nodes.map(({ x: _x, y: _y, ...n }) => n));
    expect(rows.edges.map(({ route: _r, ...e }) => e)).toEqual(procedure(20).edges);
  });
  it('le texte imprimé est nettement plus grand', () => {
    expect(printedTextSize(diagramSvg(rows), 'a4')).toBeGreaterThan(1.8 * printedTextSize(diagramSvg(long), 'a4'));
  });
  it('disposer deux fois ne bouge plus rien ; repasser sur une rangée non plus', () => {
    expect(layoutDiagram(rows, 'rows')).toEqual(rows);
    expect(layoutDiagram(rows).nodes).toEqual(long.nodes);
  });
  it('une flèche qui change de rangée sort par le bas, passe entre les deux rangées et entre par le haut', () => {
    const bands = laneBands(rows);
    const detours = linkDetours(rows);
    const turned = rows.edges.flatMap((e, k) => (e.route === 'elbow' ? [{ e, detour: detours[k] }] : []));
    expect(turned.length).toBeGreaterThan(0);
    for (const { e, detour } of turned) {
      const points = linkPoints(box(rows, e.from), box(rows, e.to), { aDiamond: false, bDiamond: false, elbow: true, detour });
      const [a, b] = [box(rows, e.from), box(rows, e.to)];
      expect(points[0]!.y).toBe(a.y + a.h);
      expect(points.at(-1)).toEqual({ x: b.x + b.w / 2, y: b.y });
      // Le trait couché ne traverse aucune bande.
      expect(bands.some((band) => points[1]!.y > band.y && points[1]!.y < band.y + band.h)).toBe(false);
    }
  });
  it('une étape ajoutée à droite reste chez le même acteur, sur la même rangée', () => {
    const last = rows.nodes.at(-1)!;
    const next = addNext(rows, last.id, 'right', 'Suite');
    expect(next.ok && next.model.nodes.at(-1)!.lane).toBe(last.lane);
  });
  it('le message dit ce qui a été fait, aussi quand une bande par acteur suffit', () => {
    expect(arranged(procedure(20), layoutRows(procedure(20), 'rows'), 'rows', []).message).toMatch(/^Schéma disposé automatiquement, sur plusieurs rangées qui se lisent de gauche à droite\..* à angle droit pour changer de rangée ou contourner une étape\.$/);
    const small = layoutDiagram(procedure(2), 'rows');
    expect(laneBands(small).some((b) => b.again)).toBe(false);
    expect(arranged(procedure(2), layoutRows(procedure(2), 'rows'), 'rows', []).message).toBe('Schéma disposé automatiquement, de gauche à droite : une seule rangée suffit.');
  });
  it('un début et une étape du même rang ne se chevauchent plus dans leur couloir', () => {
    const m = layoutDiagram({
      schemaVersion: 1,
      kind: 'procedure',
      lanes: [{ id: 'l0', label: 'Demandeur' }],
      nodes: [
        { id: 'a', label: 'Départ', x: 0, y: 0, shape: 'start', lane: 'l0' },
        { id: 'b', label: 'Autre étape de départ', x: 0, y: 0, shape: 'step', lane: 'l0' },
        { id: 'c', label: 'Suite', x: 0, y: 0, shape: 'step', lane: 'l0' },
      ],
      edges: [{ from: 'a', to: 'c' }, { from: 'b', to: 'c' }],
    });
    expect(crossing(m)).toBe(false);
  });
  it('mille étapes : disposées en moins de dix secondes', () => {
    const started = performance.now();
    expect(crossing(layoutDiagram(procedure(1000), 'rows'))).toBe(false);
    expect(performance.now() - started).toBeLessThan(10_000);
  });
  it('l’image et le fichier Visio dessinent toutes les bandes', () => {
    const count = laneBands(rows).filter((b) => b.id === 'l0').length;
    expect(diagramSvg(rows).svg.split('>Demandeur<').length - 1).toBe(count);
    expect(diagramVsdxParts(rows, 'x').map((p) => p.data).join('').split('>Demandeur<').length - 1).toBe(count);
  });
});

describe('bandes des couloirs', () => {
  const at = (id: string, lane: string, y: number) => ({ id, label: id, x: 0, y, shape: 'step' as const, lane });
  const model = (nodes: ReturnType<typeof at>[]): DiagramModel => ({ schemaVersion: 1, kind: 'procedure', lanes, nodes, edges: [] });
  it('une étape glissée un peu trop bas n’ouvre pas une seconde bande', () => {
    expect(laneBands(model([at('a', 'l0', 0), at('b', 'l0', 100), at('c', 'l1', 90)])).filter((b) => b.id === 'l0')).toHaveLength(1);
  });
  it('une étape sans acteur entre deux rangées n’est pas donnée à un acteur', () => {
    const chain = { ...procedure(14), lanes: [{ id: 'l0', label: 'Accueil' }] };
    const laid = layoutRows({ ...chain, nodes: chain.nodes.map((n, k) => ({ id: n.id, label: n.label, x: n.x, y: n.y, shape: n.shape, ...(k % 2 ? {} : { lane: 'l0' }) })) }, 'rows');
    expect(laid.rows).toBeGreaterThan(1);
    const own = laneBands(laid.model);
    expect(own).toHaveLength(laid.rows);
    for (const n of laid.model.nodes) {
      const b = nodeBox(laid.model, n);
      expect(own.some((band) => b.y < band.y + band.h && b.y + b.h > band.y), n.id).toBe(n.lane === 'l0');
    }
    // Posée à la main au milieu de la bande, sans place autour d'elle : la bande ne change pas.
    expect(laneBands({ ...model([at('a', 'l0', 0), at('b', 'l0', 100)]), nodes: [at('a', 'l0', 0), at('b', 'l0', 100), { id: 'c', label: 'c', x: 300, y: 50, shape: 'step' }] }).filter((b) => b.id === 'l0')).toHaveLength(1);
  });
  it('trois rangées avec une bande chacune : le message dit plusieurs rangées', () => {
    const two = { ...procedure(14), lanes: [{ id: 'l0', label: 'A' }, { id: 'l1', label: 'B' }] };
    const start = { ...two, nodes: two.nodes.map((n, k) => ({ ...n, lane: k < 7 ? 'l0' : 'l1' })) };
    const laid = layoutRows(start, 'rows');
    expect(laid.rows).toBeGreaterThan(1);
    expect(arranged(start, laid, 'rows', []).message).toContain('sur plusieurs rangées');
  });
  it('un autre acteur tout entier entre deux étapes : deux bandes', () => {
    expect(laneBands(model([at('a', 'l0', 0), at('b', 'l0', 200), at('c', 'l1', 100)])).map((b) => [b.id, b.again])).toEqual([['l0', undefined], ['l0', 1], ['l1', undefined], ['l2', undefined], ['l3', undefined]]);
  });
});

describe('feuille du PDF', () => {
  const model = layoutDiagram(procedure(20));
  const drawn = diagramSvg(model);

  it('les morceaux couvrent tout le dessin, à une taille qui se lit, chaque étape entière sur l’un d’eux', () => {
    const { tiles, text, mm } = diagramTiles(model, drawn);
    expect(text).toBeGreaterThanOrEqual(READABLE_PT);
    expect(Math.max(...tiles.map((t) => t.x + t.w))).toBeCloseTo(drawn.width);
    expect(Math.max(...tiles.map((t) => t.y + t.h))).toBeCloseTo(drawn.height);
    for (const t of tiles) expect((t.w + t.header) * mm).toBeLessThanOrEqual(273.01);
    // Repère du dessin : la première bande commence à 24 points du bord.
    const left = Math.min(...model.nodes.map((n) => n.x)) - 20 - 140 - 24;
    const top = laneBands(model)[0]!.y - 24;
    for (const n of model.nodes) {
      const b = nodeBox(model, n);
      expect(tiles.some((t) => b.x - left >= t.x && b.x + b.w - left <= t.x + t.w && b.y - top >= t.y && b.y + b.h - top <= t.y + t.h), n.id).toBe(true);
    }
  });
  it('jamais plus de quarante morceaux', () => {
    const huge = layoutDiagram(procedure(600));
    const { tiles, text } = diagramTiles(huge, diagramSvg(huge));
    expect(tiles.length).toBeLessThanOrEqual(40);
    expect(text).toBeGreaterThan(0);
  });
  it('page imprimée : une vue d’ensemble puis une page par morceau ; le dessin n’est écrit qu’une fois', () => {
    const base = { title: 'Achats', tables: [], footer: 'Produit', orientation: 'landscape' as const };
    const html = printHtml({ ...base, figures: [{ model, plan: false, several: true }] });
    const { tiles } = diagramTiles(model, drawn);
    expect(html.split('break-before: page').length - 1).toBe(tiles.length);
    expect(html).toContain(`Partie ${tiles.length} sur ${tiles.length}`);
    expect(html.split('<g id="dessin-0">').length - 1).toBe(1);
    expect(html.split('>Étape 7<').length - 1).toBe(1);
    expect(html).toContain('@page { size: A4 landscape;');
    // Sans le demander, le document ne change pas.
    expect(printHtml({ ...base, figures: [{ model, plan: false }] })).not.toContain('dessin-0');
    expect(printHtml({ ...base, paper: 'A3', figures: [{ model, plan: false }] })).toContain('@page { size: A3 landscape;');
  });
  it('un dessin qui tient sur une page reste sur une page', () => {
    const small = layoutDiagram(procedure(3));
    expect(printHtml({ title: 'x', tables: [], footer: 'y', orientation: 'landscape', figures: [{ model: small, several: true }] })).not.toContain('Partie 1');
  });
  it('un dessin qui n’a qu’un morceau ne propose pas plusieurs pages', () => {
    const tall = { schemaVersion: 1, kind: 'procedure', nodes: [{ id: 'a', label: 'A', x: 0, y: 0, shape: 'step' }, { id: 'b', label: 'B', x: 900, y: 600, shape: 'step' }], edges: [] } as DiagramModel;
    const { width, height } = diagramSvg(tall);
    expect(printedTextSize({ width, height }, 'a4')).toBeLessThan(READABLE_PT);
    expect(sheetChoices({ model: tall, width, height }).map((c) => c.key)).toEqual(['a4', 'a3']);
  });
  it('la fenêtre dit la taille du texte de chaque feuille et propose celle qui se lit', () => {
    const drawing = { model, width: drawn.width, height: drawn.height };
    expect(sheetChoices(drawing).find((c) => c.key === 'a4')!.detail).toMatch(/^texte d’environ 2 points, difficile à lire$/);
    expect(sheetChoices(drawing).find((c) => c.key === 'a4-several')!.detail).not.toContain('difficile');
    const html = renderToStaticMarkup(createElement(SheetDialog, { drawing, onChoose: () => undefined, onClose: () => undefined }));
    expect(html).toContain('Disposer sur plusieurs rangées');
    expect(html).toMatch(/data-testid="diagram-sheet-a4-several"[^>]*checked|checked=""[^>]*value="a4-several"|value="a4-several"[^>]*checked/);
  });
});
