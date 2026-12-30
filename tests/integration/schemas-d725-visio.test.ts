/** D-725 — reprise d'un fichier Visio : ce qui est repris, ce qui est dit perdu, et les fichiers fabriqués refusés sans rien écrire. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { checkDiagram, DIAGRAM_LIMITS, SHAPE_NAMES, type DiagramModel } from '../../src/core/diagrams';
import { writeGraphVsdx } from '../../src/backend/modules/documents/vsdx';
import { sampleProcedure } from '../fixtures/schemas/models';
import { cell, CIRCUIT, connector, glue, pageXml, shape, writeVisio, type VisioFile } from '../fixtures/schemas/visio';
import { testEnv, type TestEnv } from '../helpers/backend';

/** Chaque forme d'une procédure, sans couloir, avec une couleur de temps en temps. */
const EVERY_SHAPE: DiagramModel = {
  schemaVersion: 2,
  kind: 'procedure',
  nodes: (Object.keys(SHAPE_NAMES) as (keyof typeof SHAPE_NAMES)[]).filter((s) => s !== 'topic' && s !== 'person').map((shape, k) => ({ id: `f${k}`, label: `Forme ${k}`, shape, x: (k % 4) * 240, y: Math.floor(k / 4) * 170, ...(k % 3 === 1 ? { color: 'green' as const } : {}) })),
  edges: Array.from({ length: 11 }, (_, k) => ({ from: `f${k}`, to: `f${k + 1}`, ...(k % 2 ? { label: 'Oui' } : {}) })),
};

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const read = (content: VisioFile, page?: number, name = 'circuit.vsdx') => app.call('documents.readVisioFile', { sourcePath: writeVisio(join(env.root, name), content), ...(page === undefined ? {} : { page }) });
const one = (shapes: string, connects = '', more: Partial<VisioFile> = {}): VisioFile => ({ pages: [{ name: 'P', xml: pageXml(shapes, connects) }], ...more });
const box = (id: number, x: number, y: number, text = `Forme ${id}`) => shape({ id, x, y, w: 1, h: 0.75, text });

describe('D-725 — ce qui est repris', () => {
  it('formes, textes, couloirs, couleurs, liens accrochés, et ce qui manque est dit', async () => {
    const r = await read(CIRCUIT);
    expect(r).toMatchObject({ fileName: 'circuit.vsdx', page: 0, pages: [{ name: 'Circuit', shapes: 6, links: 6 }, { name: 'Vide', shapes: 0, links: 0 }], losses: ['1 image', '1 forme sans texte ni lien', '1 titre de cadre ou de groupe'] });
    const m = r.content;
    expect(m.lanes!.map((l) => l.label)).toEqual(['Accueil', 'Service']);
    expect(m.nodes.map((n) => [n.label, n.shape, n.lane, n.color])).toEqual([
      ['Demande reçue', 'start', 'l1', undefined],
      ['Vérifier le dossier', 'step', 'l1', 'blue'],
      ['Complet ?', 'decision', 'l2', undefined],
      ['Réponse', 'document', 'l2', undefined],
      ['Registre', 'database', 'l2', undefined],
      ['Fin', 'end', 'l2', undefined],
    ]);
    expect(m.edges).toEqual([{ from: 'n1', to: 'n2' }, { from: 'n2', to: 'n3' }, { from: 'n3', to: 'n4', label: 'Oui' }, { from: 'n4', to: 'n5' }, { from: 'n5', to: 'n6' }, { from: 'n3', to: 'n2', label: 'Non' }]);
    // Visio compte vers le haut, le dessin vers le bas ; l'ordre de gauche à droite est gardé.
    expect(m.nodes[2]!.y).toBeGreaterThan(m.nodes[1]!.y);
    expect(m.nodes[3]!.x).toBeGreaterThan(m.nodes[2]!.x);
    const project = await app.call('projects.create', { name: 'P', methodKey: 'builtin.simple' });
    const doc = await app.call('documents.createDiagram', { projectId: project.id, typeKey: 'document', title: 'Circuit', content: m });
    expect((await app.call('documents.readDiagram', { documentId: doc.item.id })).content).toEqual(m);
  });

  it('nos propres exports reviennent avec leurs formes et leurs liens', async () => {
    const file = join(env.root, 'export.vsdx');
    // Forme des exports d'avant la D-884 : des rectangles rangés en colonnes, la forme et le couloir écrits dans le libellé.
    const old = ['Début : Réception de la demande [Accueil]', 'Vérifier le dossier [Accueil]', 'Décision : Dossier complet ? [Service instructeur]', 'Fin : Clôture [Service instructeur]'];
    writeGraphVsdx(file, { title: 'Dossier', nodes: old.map((label, k) => ({ id: `s${k + 1}`, label })), edges: [{ from: 's1', to: 's2' }, { from: 's2', to: 's3' }, { from: 's3', to: 's4', label: 'Oui' }, { from: 's3', to: 's2', label: 'Non' }] });
    const { content } = await app.call('documents.readVisioFile', { sourcePath: file });
    expect(content.nodes.map((n) => n.shape)).toEqual(['start', 'step', 'decision', 'end']);
    expect(content.nodes[2]!.label).toBe('Dossier complet ? [Service instructeur]');
    expect(content.edges).toHaveLength(4);
  });

  it.each([['procédure', sampleProcedure()], ['toutes les formes', EVERY_SHAPE], ['flèches à angle droit', { ...EVERY_SHAPE, schemaVersion: 3, edges: EVERY_SHAPE.edges.map((e, k) => (k % 3 ? { ...e, route: 'elbow' } : e)) } as DiagramModel], ['petites formes', { ...EVERY_SHAPE, nodes: EVERY_SHAPE.nodes.map((n) => ({ ...n, w: 60, h: 30 })) }]] as const)('notre export revient à l’identique : %s', async (name, model) => {
    const id = (await app.call('projects.create', { name: 'P', methodKey: 'builtin.simple' })).id;
    const documentId = (await app.call('documents.createDiagram', { projectId: id, typeKey: 'document', title: 'Dossier', content: model })).item.id;
    const file = join(env.root, 'aller-retour.vsdx');
    await app.call('documents.exportDiagram', { documentId, format: 'vsdx', targetPath: file });
    const { content, losses } = await app.call('documents.readVisioFile', { sourcePath: file });
    expect(losses).toEqual([]);
    const lanes = (m: DiagramModel) => new Map((m.lanes ?? []).map((l) => [l.id, l.label]));
    const seen = (m: DiagramModel) => m.nodes.map((n) => [n.label, n.shape, n.color, n.lane && lanes(m).get(n.lane)]);
    expect(seen(content)).toEqual(seen(model));
    const names = (m: DiagramModel) => new Map(m.nodes.map((n) => [n.id, n.label]));
    const links = (m: DiagramModel) => m.edges.map((e) => [names(m).get(e.from), names(m).get(e.to), e.label]);
    expect(links(content)).toEqual(links(model));
    if (name === 'petites formes') expect(content.nodes.map((n) => [n.w, n.h])).toEqual(model.nodes.map((n) => [n.w, n.h]));
    // Les places aussi : mêmes écarts entre les formes, au pixel près.
    const [a, b] = [content.nodes[0]!, model.nodes[0]!];
    content.nodes.forEach((n, k) => {
      expect(Math.abs(n.x - a.x - (model.nodes[k]!.x - b.x))).toBeLessThanOrEqual(1.5);
      if (!model.lanes) expect(Math.abs(n.y - a.y - (model.nodes[k]!.y - b.y))).toBeLessThanOrEqual(1.5);
    });
  });

  it('un trait posé contre deux formes les relie ; sa flèche dit le sens ; un trait libre est dit perdu', async () => {
    const r = await read(one(box(1, 1, 1) + box(2, 4, 1) + connector(3, [1.5, 1], [3.5, 1]) + connector(4, [3.5, 1], [1.5, 1], '', cell('BeginArrow', 4)) + connector(5, [8, 8], [9, 9])));
    expect(r.content.edges).toEqual([{ from: 'n1', to: 'n2' }]);
    expect(r.losses).toEqual(['1 trait qui ne relie pas deux formes', '1 lien en double']);
  });

  it('un groupe sans texte rend ses formes à leur place ; l’échelle de la page est suivie', async () => {
    const inside = box(11, 0.5, 0.375, 'A') + box(12, 4.5, 0.375, 'B');
    const r = await read({ pages: [{ name: 'Plan', sheet: cell('PageScale', 1) + cell('DrawingScale', 10), xml: pageXml(shape({ id: 1, x: 10, y: 10, w: 5, h: 0.75, inside }) + box(2, 8, 2, 'C')) }] });
    expect(r.content.nodes.map((n) => n.label).sort()).toEqual(['A', 'B', 'C']);
    const [a, b] = ['A', 'B'].map((l) => r.content.nodes.find((n) => n.label === l)!);
    expect(b!.x - a!.x).toBe(Math.round(4 * 14.4));
  });

  it('un groupe titré rend ses étapes et son lien ; son titre est dit perdu', async () => {
    const inside = box(11, 0.5, 0.375, 'Recevoir') + box(12, 4.5, 0.375, 'Signer') + connector(13, [0, 0], [0, 0]);
    const r = await read(one(shape({ id: 1, x: 5, y: 5, w: 6, h: 2, text: 'Service instruction', inside }), glue(13, 11, 12)));
    expect(r.content.nodes.map((n) => n.label)).toEqual(['Recevoir', 'Signer']);
    expect(r.content.edges).toEqual([{ from: 'n1', to: 'n2' }]);
    expect(r.losses).toEqual(['1 titre de cadre ou de groupe']);
  });

  it('couloirs en trop, textes dans une forme : dits', async () => {
    const lanes = Array.from({ length: 60 }, (_, k) => shape({ id: 100 + k, master: 7, x: 5, y: k, w: 10, h: 1, text: `Service ${k}` })).join('');
    const r = await read(one(lanes + shape({ id: 1, master: 2, x: 5, y: 5, text: 'Étape', inside: shape({ id: 2, x: 0, y: 0, text: 'note' }) }), '', { masters: [{ id: 7, name: 'Swimlane' }, { id: 2, name: 'Process' }] }));
    expect(r.losses).toEqual(['1 texte placé dans une forme qui a déjà le sien', '10 couloirs']);
  });

  it('une page trop grande n’empêche pas de reprendre les autres', async () => {
    const big = pageXml(Array.from({ length: DIAGRAM_LIMITS.nodes + 1 }, (_, k) => box(k + 1, k, 1)).join(''));
    const file: VisioFile = { pages: [{ name: 'Grande', xml: big }, { name: 'Utile', xml: pageXml(box(1, 1, 1)) }] };
    const r = await read(file);
    expect([r.page, r.pages[0]!.problem]).toEqual([1, expect.stringMatching(/plus de 2\s000 formes/)]);
    await expect(read(file, 0)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/plus de 2\s000 formes/) as string });
  });

  it('couloirs verticaux : le dessin est tourné, chaque couloir devient une bande', async () => {
    const lane = (id: number, x: number, text: string) => shape({ id, master: 7, x, y: 5, w: 3, h: 10, text });
    const r = await read(one(lane(1, 1.5, 'Gauche') + lane(2, 4.5, 'Droite') + box(3, 1.5, 9, 'Haut') + box(4, 4.5, 2, 'Bas'), '', { masters: [{ id: 7, name: 'Swimlane (vertical)' }] }));
    expect(r.content.lanes!.map((l) => l.label)).toEqual(['Gauche', 'Droite']);
    const [haut, bas] = r.content.nodes;
    expect([haut!.lane, bas!.lane]).toEqual(['l1', 'l2']);
    expect(bas!.x).toBeGreaterThan(haut!.x);
    expect(bas!.y).toBeGreaterThan(haut!.y);
  });

  it('organigramme Visio : le nom, la fonction, le responsable placé au-dessus, quel que soit le sens du trait', async () => {
    const masters = [{ id: 1, name: 'Executive' }, { id: 2, name: 'Position' }];
    const org = (extra = '') => one(shape({ id: 1, master: 1, x: 4, y: 8, text: 'Alix Morel\nDirection' }) + shape({ id: 2, master: 2, x: 2, y: 5, text: 'Sacha Petit\nÉtudes' }) + shape({ id: 3, master: 2, x: 6, y: 5, text: 'Noa Girard' }) + [4, 5, 6].map((id) => connector(id, [0, 0], [0, 0])).join(''), glue(4, 1, 2) + glue(5, 3, 1) + extra, { masters });
    const { content } = await read(org());
    expect(content.kind).toBe('orgchart');
    // Gabarits récents (« Executive Belt ») ; un mot sur un trait garde la page en procédure, sans rien perdre.
    const recent = org();
    recent.masters = masters.map((m) => ({ ...m, name: `${m.name} Belt` }));
    expect((await read(recent)).content.kind).toBe('orgchart');
    const worded = org();
    worded.pages[0]!.xml = worded.pages[0]!.xml.replace('<Text></Text>', '<Text>intérim</Text>');
    expect((await read(worded)).content).toMatchObject({ kind: 'procedure', edges: expect.arrayContaining([expect.objectContaining({ label: 'intérim' })]) as unknown });
    expect(content.nodes.map((n) => [n.label, n.detail, n.parent])).toEqual([['Alix Morel', 'Direction', undefined], ['Sacha Petit', 'Études', 'n1'], ['Noa Girard', undefined, 'n1']]);
  });
});

describe('D-725 — fichier non fiable', () => {
  const refused = async (p: Promise<unknown>, message: RegExp) => expect(p).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(message) as string });

  it('extension, ancien format, paquet faux ou vide', async () => {
    const file = (name: string, data: string | Buffer) => {
      writeFileSync(join(env.root, name), data);
      return app.call('documents.readVisioFile', { sourcePath: join(env.root, name) });
    };
    await refused(file('a.vsd', 'x'), /ancien format de Visio/);
    await refused(file('a.zip', 'x'), /Choisissez un fichier Visio/);
    await refused(file('a.vsdx', 'pas une archive'), /Visio/);
    await refused(read(one('')), /aucune forme avec du texte/);
    await refused(read(CIRCUIT, 1), /Cette page Visio ne contient aucune forme/);
    await refused(read(CIRCUIT, 150), /Cette page Visio ne contient aucune forme/);
  });

  it('entité, page qui sort du paquet ou visée deux fois : rien n’est suivi', async () => {
    const page = (xml: string): VisioFile => ({ pages: [{ name: 'P', xml }] });
    await refused(read(page(`<!DOCTYPE x [<!ENTITY a SYSTEM "file:///etc/passwd">]><PageContents><Shapes><Shape ID="1"><Text>&a;</Text></Shape></Shapes></PageContents>`)), /Visio/);
    for (const firstTarget of ['../../../../etc/passwd', 'file:///etc/passwd', 'https://exemple.invalid/p.xml']) await refused(read({ ...one(box(1, 1, 1)), firstTarget }), /aucune forme/);
    const twice = await read({ pages: [{ name: 'A', xml: pageXml(box(1, 1, 1)) }, { name: 'B', xml: pageXml(box(1, 1, 1)) }], firstTarget: 'page2.xml' });
    expect(twice.pages.map((p) => p.shapes)).toEqual([1, 0]);
  });

  it('textes hostiles, nombres extrêmes, identifiants en double : un schéma valide, ou un refus dit', async () => {
    const hostile = '&lt;script&gt;alert(1)&lt;/script&gt;&#x202E;';
    const r = await read(one(['1e308', '-1e308', 'NaN', 'Infinity', '', '9'.repeat(400)].map((v, k) => `<Shape ID="1" NameU="__proto__">${cell('PinX', v)}${cell('PinY', v)}${cell('Width', v)}<Text>${hostile}${k}\u0085\u2028 ${'x'.repeat(k === 5 ? 9_000 : 1)}</Text></Shape>`).join('')));
    expect(checkDiagram(r.content)).toEqual(r.content);
    expect(r.content.nodes).toHaveLength(6);
    expect(r.losses).toContain('1 texte raccourci à 300 signes');
    for (const n of r.content.nodes) expect([Number.isFinite(n.x), Number.isFinite(n.y)]).toEqual([true, true]);
  });

  it('gabarit énorme cité par toute la page : lu une seule fois', async () => {
    const shapes = Array.from({ length: 1_500 }, (_, k) => `<Shape ID="${k + 1}" Master="1"/>`).join('');
    const t0 = performance.now();
    const text = await read(one(shapes, '', { masters: [{ id: 1, name: 'Process', extra: `<Text>${'&amp;'.repeat(400_000)}</Text>` }] }));
    expect(text.content.nodes).toHaveLength(1_500);
    await refused(read(one(shapes, '', { masters: [{ id: 1, name: 'Process', extra: cell('Width', 1).repeat(200_000) }] })), /aucune forme/);
    expect(performance.now() - t0).toBeLessThan(15_000);
  });

  it('signe qui n’existe pas : refusé ; demi-signe : retiré', async () => {
    const r = await read(one(box(1, 1, 1, 'A&#xD800;B')));
    expect(r.content.nodes[0]!.label).toBe('AB');
    await refused(read(one(box(1, 1, 1, 'A&#x110000;'))), /pas un diagramme Visio/);
  });

  it('trop de formes ou de pages : refus rapide', async () => {
    const t0 = performance.now();
    await refused(read(one(Array.from({ length: DIAGRAM_LIMITS.nodes + 1 }, (_, k) => box(k + 1, k, 1)).join(''))), /plus de 2\s000 formes/);
    await refused(read(one(Array.from({ length: 20_001 }, (_, k) => `<Shape ID="${k}"/>`).join(''))), /plus de 20\s000 formes/);
    await refused(read({ pages: Array.from({ length: 201 }, (_, k) => ({ name: `P${k}`, xml: pageXml('') })) }), /plus de 200 pages/);
    // Deux mille formes et dix mille traits posés n'importe où : la recherche de voisines reste bornée.
    await read(one(Array.from({ length: 2_000 }, (_, k) => box(k + 1, k % 50, k / 50)).join('') + Array.from({ length: 10_000 }, (_, k) => connector(5_000 + k, [900, 900], [901, 901])).join('')));
    expect(performance.now() - t0).toBeLessThan(20_000);
  });
});
