/**
 * SCHEMAS T3 — exports d'une procédure : SVG relu et validé (losange, couloirs, flèches), `.vsdx` écrit par l'écrivain
 * existant **inchangé** et ouvert par le lecteur vsdx du produit. Les deux sont produits par le service depuis la version
 * rangée. Le `.vsdx` garde la topologie et les libellés ; positions, losanges, couleurs et couloirs dessinés sont perdus
 * (la forme et le couloir sont écrits dans le libellé).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { readerFor } from '../../src/backend/modules/documents/readers';
import { writeGraphVsdx } from '../../src/backend/modules/documents/vsdx';
import { ZipReader } from '../../src/backend/util/zip';
import { diagramSvg, diagramToVsdxGraph, type DiagramModel } from '../../src/core/diagrams';
import { hostileMindmap, sampleMindmap, sampleProcedure } from '../fixtures/schemas/models';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Premier projet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const create = async (content: DiagramModel, title: string) => (await app.call('documents.createDiagram', { projectId, typeKey: 'document', title, content })).item.id;
function partsOf(file: string): Map<string, string> {
  const z = ZipReader.open(file);
  try {
    return new Map(z.entries.map((e) => [e.name, z.read(e).toString('utf8')]));
  } finally {
    z.close();
  }
}

/** Procédure de dix étapes : début, sept étapes, une décision à deux sorties (dont un retour), fin ; trois couloirs. */
export function tenStepProcedure(): DiagramModel {
  const lanes = [{ id: 'l1', label: 'Demandeur' }, { id: 'l2', label: 'Service' }, { id: 'l3', label: 'Direction' }];
  const labels = ['Déposer la demande', 'Enregistrer', 'Vérifier les pièces', 'Instruire', 'Chiffrer', 'Rédiger l’avis', 'Avis favorable ?', 'Signer', 'Notifier', 'Classer'];
  const nodes = labels.map((label, k) => ({ id: `e${k + 1}`, label, shape: (k === 0 ? 'start' : k === 6 ? 'decision' : k === 9 ? 'end' : 'step') as 'start' | 'step' | 'decision' | 'end', x: k * 240, y: 0, lane: k === 0 ? 'l1' : k >= 6 && k <= 7 ? 'l3' : 'l2' }));
  const edges: DiagramModel['edges'] = [];
  for (let k = 1; k < 10; k++) edges.push(k === 7 ? { from: 'e7', to: 'e8', label: 'Oui' } : { from: `e${k}`, to: `e${k + 1}` });
  edges.push({ from: 'e7', to: 'e4', label: 'Non' });
  return { schemaVersion: 1, kind: 'procedure', lanes, nodes, edges };
}

describe('SCHEMAS T3 — export SVG d’une procédure', () => {
  it('dix étapes : SVG du noyau, relu et validé (formes, couloirs, flèches, libellés)', async () => {
    const id = await create(tenStepProcedure(), 'Instruction d’une demande');
    const target = join(env.root, 'procedure.svg');
    const r = await app.call('documents.exportDiagram', { documentId: id, format: 'svg', targetPath: target });
    expect(r).toMatchObject({ format: 'svg', version: 1 });
    const svg = readFileSync(target, 'utf8');
    expect(svg).toBe(diagramSvg(tenStepProcedure(), { title: 'Instruction d’une demande' }).svg);
    // Dix nœuds, dix liens fléchés, un losange, trois couloirs nommés.
    expect((svg.match(/<g>/g) ?? []).length).toBe(10);
    expect((svg.match(/<polygon /g) ?? []).length).toBe(1 + 10);
    for (const lane of ['Demandeur', 'Service', 'Direction']) expect(svg).toContain(`>${lane}</tspan>`);
    // Un libellé plus large que son nœud est coupé en lignes (« Déposer la » / « demande »).
    for (const label of ['Déposer la', 'demande', 'Signer', 'Classer', 'Oui', 'Non', 'Avis favorable', '?']) expect(svg).toContain(`>${label}</tspan>`);
    for (const tag of svg.match(/<[^>]*>/g) ?? []) expect(tag).toMatch(/^<\/?[a-zA-Z][a-zA-Z0-9]*(\s+[a-zA-Z][a-zA-Z0-9:-]*="[^"<>]*")*\s*\/?>$/);
    expect(svg.replace(/<[^>]*>/g, '')).not.toMatch(/[<>]/);
  });
});

describe('SCHEMAS T3 — export .vsdx', () => {
  it('procédure : archive ouverte par le lecteur vsdx du produit ; étapes, décision, couloirs et libellés des liens lisibles', async () => {
    const id = await create(tenStepProcedure(), 'Instruction d’une demande');
    const target = join(env.root, 'procedure.vsdx');
    const r = await app.call('documents.exportDiagram', { documentId: id, format: 'vsdx', targetPath: target });
    expect(r).toMatchObject({ path: target, format: 'vsdx', version: 1, replaced: false });
    expect(r.size).toBe(readFileSync(target).length);
    const paragraphs = readerFor(target)!.paragraphs(target);
    expect(paragraphs[0]).toBe('Page 1');
    expect(paragraphs).toContain('Début : Déposer la demande [Demandeur]');
    expect(paragraphs).toContain('Décision : Avis favorable ? [Direction]');
    expect(paragraphs).toContain('Fin : Classer [Service]');
    expect(paragraphs).toContain('Instruire [Service]');
    expect(paragraphs).toContain('Oui');
    expect(paragraphs).toContain('Non');
    expect(partsOf(target).get('visio/pages/pages.xml')).toContain('Name="Instruction d’une demande"');
    // Dix formes et dix connecteurs.
    expect((partsOf(target).get('visio/pages/page1.xml')!.match(/<Shape /g) ?? []).length).toBe(20);
  });

  it('l’archive est celle de l’écrivain existant pour le graphe converti (écrivain inchangé)', async () => {
    const id = await create(sampleProcedure(), 'Instruction');
    const target = join(env.root, 'export.vsdx');
    await app.call('documents.exportDiagram', { documentId: id, format: 'vsdx', targetPath: target });
    const reference = join(env.root, 'reference.vsdx');
    writeGraphVsdx(reference, diagramToVsdxGraph(sampleProcedure(), 'Instruction'));
    expect(readFileSync(target).equals(readFileSync(reference))).toBe(true);
    expect([...partsOf(target).keys()][0]).toBe('[Content_Types].xml');
  });

  it('carte d’idées : l’arbre devient des liens ; ni identifiant ni titre de tâche ; libellés hostiles échappés', async () => {
    const id = await create(sampleMindmap(), 'Carte');
    const target = join(env.root, 'carte.vsdx');
    await app.call('documents.exportDiagram', { documentId: id, format: 'vsdx', targetPath: target });
    const page = partsOf(target).get('visio/pages/page1.xml')!;
    expect((page.match(/<Shape /g) ?? []).length).toBe(4 + 4);
    expect([...partsOf(target).values()].join('')).not.toContain('tache-secrete-0001');
    const hostile = await create(hostileMindmap(), 'Hostile');
    const out = join(env.root, 'hostile.vsdx');
    await app.call('documents.exportDiagram', { documentId: hostile, format: 'vsdx', targetPath: out });
    const xml = [...partsOf(out).values()].join('');
    expect(xml).not.toMatch(/<script/i);
    expect(xml).toContain('&lt;script&gt;');
    expect(readerFor(out)!.paragraphs(out)).toContain('<script>alert(1)</script>');
  });

  it('destination et droits : mêmes règles que le SVG', async () => {
    const id = await create(sampleProcedure(), 'Instruction');
    expect((await app.call('documents.exportDiagram', { documentId: id, format: 'vsdx', targetPath: join(env.root, 'sans-extension') })).path).toBe(join(env.root, 'sans-extension.vsdx'));
    const existing = join(env.root, 'existe.vsdx');
    writeFileSync(existing, 'ancien');
    await expect(app.call('documents.exportDiagram', { documentId: id, format: 'vsdx', targetPath: existing })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(existing, 'utf8')).toBe('ancien');
    const inside = join(env.workspacesDir, 'ws', 'dedans.vsdx');
    await expect(app.call('documents.exportDiagram', { documentId: id, format: 'vsdx', targetPath: inside })).rejects.toBeDefined();
    expect(existsSync(inside)).toBe(false);
    const owner = await app.call('access.enableTeam', { confirm: true });
    const tiers = await app.call('access.createAccount', { name: 'Tiers' });
    await app.call('access.selectAccount', { accountId: tiers.id });
    const refused = join(env.root, 'tiers.vsdx');
    await expect(app.call('documents.exportDiagram', { documentId: id, format: 'vsdx', targetPath: refused })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(existsSync(refused)).toBe(false);
    await app.call('access.selectAccount', { accountId: owner.currentAccount!.id });
  });
});
