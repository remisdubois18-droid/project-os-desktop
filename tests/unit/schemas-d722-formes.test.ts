/** D-722 à D-724 — formes ajoutées, données affichées, organigramme : règles du modèle, opérations, export. */
import { describe, expect, it } from 'vitest';
import { asDiagramTemplate, checkDiagram, diagramOutline, diagramSvg, diagramVersionOf, diagramVsdxParts, emptyDiagram, EXTRA_SHAPES, newerDiagramFormat, orgChartFrom, peopleFromTable, SHAPE_NAMES, shapeDrawing, type DiagramModel } from '../../src/core/diagrams';
import { layoutDiagram } from '../../src/renderer/components/diagram/layout';
import { addBranch, addPerson, removeNode, setNodeDetail, setNodeParent, setNodeShape, setShownData, type OpResult } from '../../src/renderer/features/diagrams/model-ops';
import { taskFacts } from '../../src/renderer/features/diagrams/task-facts';
import { nodeBox } from '../../src/core/diagrams';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import type { Item } from '../../src/core/contracts/entities';
import { sampleMindmap, sampleProcedure } from '../fixtures/schemas/models';

const ok = (r: OpResult): DiagramModel => {
  if (!r.ok) throw new Error(r.message);
  return r.model;
};
const TEAM = [
  { name: 'Alix Morel', job: 'Direction', manager: '' },
  { name: 'Sacha Petit', job: 'Études', manager: 'alix morel' },
  { name: 'Noa Girard', job: '', manager: 'Alix Morel' },
  { name: 'Lou Fabre', job: 'Développement', manager: 'Sacha Petit' },
];

describe('D-722 — formes ajoutées', () => {
  it('la version 2 n’est écrite que si le schéma porte un ajout, et disparaît avec lui', () => {
    const rich = ok(setNodeShape(sampleProcedure(), 's2', 'database'));
    expect(rich.schemaVersion).toBe(2);
    expect(ok(setNodeShape(rich, 's2', 'step')).schemaVersion).toBe(1);
    expect(diagramVersionOf(sampleMindmap())).toBe(1);
  });

  it('refus : ajout écrit en version 1, version 2 sans ajout, format plus récent', () => {
    const rich = ok(setNodeShape(sampleProcedure(), 's2', 'document'));
    expect(() => checkDiagram({ ...rich, schemaVersion: 1 })).toThrow(/s’écrit en version 2/);
    expect(() => checkDiagram({ ...sampleProcedure(), schemaVersion: 2 })).toThrow(/s’écrit en version 1/);
    try {
      checkDiagram({ ...rich, schemaVersion: 3 });
      expect.unreachable();
    } catch (e) {
      expect(newerDiagramFormat((e as { details?: unknown }).details)).toBe(3);
    }
  });

  it.each(EXTRA_SHAPES)('%s : dessin fini à toute taille, nommé au plan, au SVG et dans l’export Visio', (shape) => {
    for (const [w, h] of [[20, 20], [180, 60], [2000, 20], [20, 2000]] as const) {
      const d = shapeDrawing(shape, w, h)!;
      expect(`${d.outline}${d.lines ?? ''}`).toMatch(/^[-MLHVCAZ0-9., ]+$/);
      expect(d.textWidth).toBeGreaterThan(0.5);
    }
    const model = ok(setNodeShape(sampleProcedure(), 's2', shape));
    expect(diagramOutline(model)).toContain(`${SHAPE_NAMES[shape]} : Vérifier le dossier`);
    expect(diagramSvg(model).svg).toContain(shapeDrawing(shape, nodeBox(model, model.nodes[1]!).w, nodeBox(model, model.nodes[1]!).h)!.outline);
    // Export Visio (D-884) : la forme garde son contour, son libellé reste le sien.
    const page = diagramVsdxParts(model, 'T').find((p) => p.name === 'visio/pages/page1.xml')!.data;
    expect(page).toContain('<Text>Vérifier le dossier</Text>');
    expect(page).not.toMatch(/NaN|undefined/);
  });

  it('une forme de procédure ne va pas dans une carte d’idées', () => {
    expect(() => checkDiagram({ ...sampleMindmap(), schemaVersion: 2, nodes: [{ id: 'a', label: 'A', shape: 'database', x: 0, y: 0 }], edges: [] })).toThrow(/réservée à la procédure/);
  });
});

describe('D-723 — données des tâches', () => {
  const def = BUILTIN_METHODS.find((m) => m.key === 'builtin.simple')!;
  const type = def.objectTypes.find((t) => t.workflow && t.roles?.due && t.roles.assignee)!;
  const workflow = def.workflows.find((w) => w.key === type.workflow)!;
  const item = (patch: Partial<Item>): Item => ({ id: 't1', typeKey: type.key, state: workflow.states[0]!.key, title: 'Titre secret', deletedAt: null, fields: { [type.roles!.due!]: '2026-03-02', [type.roles!.assignee!]: 'Alix Morel' }, percentComplete: 40, ...patch }) as Item;

  it('montre le choix, dans l’ordre du produit, et dit un retard en toutes lettres', () => {
    const facts = taskFacts([item({})], def, ['state', 'assignee', 'due', 'progress'], '2026-03-05')('t1');
    expect(facts.map((f) => f.text)).toEqual([workflow.states[0]!.label, 'Alix Morel', '02/03/2026, en retard', '40 %']);
    expect(facts[2]!.late).toBe(true);
  });

  it('une tâche finie n’est pas en retard ; une tâche supprimée ou absente ne montre rien', () => {
    const done = workflow.states.find((s) => s.category === 'done')!.key;
    expect(taskFacts([item({ state: done })], def, ['due'], '2026-03-05')('t1')).toEqual([{ text: '02/03/2026' }]);
    expect(taskFacts([item({ deletedAt: '2026-03-01' })], def, ['due'], '2026-03-05')('t1')).toEqual([]);
    expect(taskFacts([], def, ['due'], '2026-03-05')('t1')).toEqual([]);
  });

  it('le schéma ne range que le choix ; le retirer rend la version 1', () => {
    const on = ok(setShownData(ok(setShownData(sampleMindmap(), 'due', true, 'n4')), 'state', true, 'n4'));
    expect(on).toMatchObject({ schemaVersion: 2, show: ['state', 'due'] });
    const off = ok(setShownData(ok(setShownData(on, 'due', false, null)), 'state', false, null));
    expect(off).toEqual(sampleMindmap());
    // Ni le dessin exporté, ni le plan, ni l'export Visio ne changent : aucune donnée n'y entre.
    expect(diagramSvg(on).svg).toBe(diagramSvg(sampleMindmap()).svg);
    expect(diagramOutline(on)).toBe(diagramOutline(sampleMindmap()));
    expect(asDiagramTemplate(on)).toMatchObject({ show: ['state', 'due'] });
    expect(JSON.stringify(asDiagramTemplate(on))).not.toContain('tache-secrete');
  });

  it('refuse une donnée inconnue, en double, ou sur un organigramme', () => {
    for (const show of [['budget'], ['due', 'due'], []]) expect(() => checkDiagram({ ...sampleMindmap(), schemaVersion: 2, show })).toThrow(/donnée affichée|données affichées/);
    expect(() => checkDiagram({ ...orgChartFrom(TEAM), show: ['due'] })).toThrow(/organigramme n’affiche pas/);
  });
});

describe('D-724 — organigramme', () => {
  it('se construit des personnes et de leurs responsables, casse et accents ignorés, puis se range de haut en bas', () => {
    const model = layoutDiagram(orgChartFrom(TEAM));
    expect(model.nodes.map((n) => [n.label, n.detail, n.parent])).toEqual([['Alix Morel', 'Direction', undefined], ['Sacha Petit', 'Études', 'n1'], ['Noa Girard', undefined, 'n1'], ['Lou Fabre', 'Développement', 'n2']]);
    const [alix, sacha, noa, lou] = model.nodes;
    expect(sacha!.y).toBeGreaterThan(alix!.y);
    expect(noa!.y).toBe(sacha!.y);
    expect(lou!.y).toBeGreaterThan(sacha!.y);
    // L'ordre du dessin est celui du plan, et une case élargie à la main ne recouvre pas l'équipe voisine.
    expect(sacha!.x).toBeLessThan(noa!.x);
    const wide = layoutDiagram({ ...model, nodes: model.nodes.map((n) => (n.id === 'n3' ? { ...n, w: 600 } : n)) });
    expect(wide.nodes[2]!.x).toBeGreaterThanOrEqual(wide.nodes[1]!.x + nodeBox(wide, wide.nodes[1]!).w);
    expect(diagramOutline(model)).toBe('- Alix Morel, Direction\n  - Sacha Petit, Études\n    - Lou Fabre, Développement\n  - Noa Girard');
    const svg = diagramSvg(model).svg;
    expect(svg).toContain('Développement');
    expect(svg).toContain('Organigramme : 4 nœud(s)');
  });

  it('refuse une boucle, à la création comme au changement de responsable', () => {
    expect(() => orgChartFrom([{ name: 'A', job: '', manager: 'B' }, { name: 'B', job: '', manager: 'A' }])).toThrow(/sa propre équipe/);
    expect(setNodeParent(orgChartFrom(TEAM), 'n1', 'n4')).toMatchObject({ ok: false, message: expect.stringMatching(/sa propre équipe/) as string });
  });

  it('équipe de 1 999 personnes, chaîne de 2 000 niveaux : le dessin rangé reste enregistrable', () => {
    const flat = layoutDiagram(orgChartFrom(Array.from({ length: 2_000 }, (_, k) => ({ name: `P${k}`, job: '', manager: k === 0 ? '' : 'P0' }))));
    expect(checkDiagram(flat)).toEqual(flat);
    const seen = new Set(flat.nodes.map((n) => `${n.x} ${n.y}`));
    expect(seen.size).toBe(2_000);
    const chain = layoutDiagram(orgChartFrom(Array.from({ length: 2_000 }, (_, k) => ({ name: `P${k}`, job: '', manager: k === 0 ? '' : `P${k - 1}` }))));
    expect(checkDiagram(chain)).toEqual(chain);
  });

  it('tableau collé : trop long ou guillemet ouvert, refusé ; soi-même comme responsable, prénom à part', () => {
    expect(() => peopleFromTable(Array.from({ length: 2_300 }, (_, k) => `P${k}`).join('\n'))).toThrow(/plus de 2\s000 lignes/);
    expect(() => peopleFromTable('Alix\t"Chef\tAdj\nSacha\tb\tAlix')).toThrow(/ligne 1, un guillemet/);
    const t = peopleFromTable('Prénom\tNom\tResponsable\nAlix\tMorel\tAlix Morel\nSacha\tMorel\tAlix Morel');
    expect(t).toMatchObject({ selfManaged: ['Alix Morel'], doubled: [], added: [], people: [{ name: 'Alix Morel', manager: '' }, { name: 'Sacha Morel', manager: 'Alix Morel' }] });
    expect(orgChartFrom([{ name: 'Alix', job: '', manager: 'Alix' }]).nodes[0]!.parent).toBeUndefined();
  });

  it('retirer un responsable garde son équipe, rattachée au-dessus', () => {
    const less = ok(removeNode(orgChartFrom(TEAM), 'n2'));
    expect(less.nodes.find((n) => n.id === 'n4')!.parent).toBe('n1');
    const top = ok(removeNode(less, 'n1'));
    expect(top.nodes.map((n) => n.parent)).toEqual([undefined, undefined]);
  });

  it('ajoute une personne une seule fois, à côté de l’équipe, sans chevauchement', () => {
    const model = layoutDiagram(orgChartFrom(TEAM));
    expect(addPerson(model, 'n1', 'sacha petit')).toMatchObject({ ok: false });
    const more = ok(addPerson(ok(addPerson(model, 'n1', 'Camille Roy')), 'n1', 'Charlie Blanc'));
    const boxes = more.nodes.map((n) => nodeBox(more, n));
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false);
    expect(ok(setNodeDetail(more, 'n5', 'Tests')).nodes[4]!.detail).toBe('Tests');
    expect(ok(addBranch(emptyDiagram('orgchart', 'Responsable'), null, 'Équipe')).nodes[1]!.parent).toBe('n1');
  });

  it('tableau collé : titres reconnus dans tout ordre, responsable absent ajouté, doublon dit', () => {
    const t = peopleFromTable('Fonction\tNom\tRattaché à\nÉtudes\tSacha Petit\tAlix Morel\nTests\tNoa Girard\tSacha Petit\nTests\tNoa Girard\t');
    expect(t.people.map((p) => p.name)).toEqual(['Sacha Petit', 'Noa Girard', 'Alix Morel']);
    expect(t.added).toEqual(['Alix Morel']);
    expect(t.doubled).toEqual(['Noa Girard']);
    expect(peopleFromTable('Alix Morel;Direction\nSacha Petit;Études;Alix Morel').people[1]).toEqual({ name: 'Sacha Petit', job: 'Études', manager: 'Alix Morel' });
    expect(peopleFromTable('Alix Morel\nSacha Petit').people).toHaveLength(2);
  });

  it('ne range ni tâche, ni couloir, ni fonction ailleurs que dans un organigramme', () => {
    const one = { id: 'a', label: 'A', x: 0, y: 0 };
    const org = (extra: object) => ({ schemaVersion: 2, kind: 'orgchart', nodes: [{ ...one, ...extra }], edges: [] });
    expect(() => checkDiagram(org({ itemId: 't1' }))).toThrow(/ne désigne pas de tâche/);
    expect(() => checkDiagram(org({ lane: 'l1' }))).toThrow(/pas de couloir/);
    expect(() => checkDiagram({ ...sampleMindmap(), nodes: [{ ...one, detail: 'x' }], edges: [] })).toThrow(/réservée à l’organigramme/);
  });
});
