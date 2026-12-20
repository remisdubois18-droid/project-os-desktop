/**
 * L-13 (2) : `portfolio.exportDependenciesVsdx` via l'API réelle (SQLite temporaire) : graphe du portefeuille et d'un
 * projet écrit en `.vsdx`, relu par le lecteur vsdx de Project OS ; archive identique à celle de l'écriture de L
 * (`documents/vsdx.ts`) ; règles communes des exports (R-41) : jamais dans l'espace, chemin complet, fichier existant
 * remplacé seulement si confirmé ; aucune dépendance : refus, rien d'écrit.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { readerFor } from '../../src/backend/modules/documents/readers';
import { writeGraphVsdx } from '../../src/backend/modules/documents/vsdx';
import { ZipReader } from '../../src/backend/util/zip';
import { dependencyGraph } from '../../src/core/portfolio/dependency-graph';
import { pilotagePhasesMethod, pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const TODAY = '2026-09-26';

let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let outDir: string;
let simple: string;
let phased: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'ws');
  outDir = join(env.root, 'exports');
  mkdirSync(outDir, { recursive: true });
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  await app.call('methods.importDefinition', { definition: pilotagePhasesMethod() });
  simple = (await app.call('projects.create', { name: 'Infrastructure', methodKey: 'exemple.simple_pilotage' })).id;
  phased = (await app.call('projects.create', { name: 'Messagerie', methodKey: 'exemple.phases_pilotage' })).id;
});
afterEach(() => env.cleanup());

/** Parties de l'archive : nom → texte. */
function partsOf(file: string): Map<string, string> {
  const z = ZipReader.open(file);
  try {
    return new Map(z.entries.map((e) => [e.name, z.read(e).toString('utf8')]));
  } finally {
    z.close();
  }
}

async function seed() {
  const up = await app.call('items.create', { projectId: simple, typeKey: 'action', title: 'Installer les serveurs', fields: { echeance: '2026-10-20' } });
  const down = await app.call('items.create', { projectId: phased, typeKey: 'action', title: 'Basculer la messagerie', fields: { debut: '2026-10-10', echeance: '2026-10-30' } });
  const prep = await app.call('items.create', { projectId: simple, typeKey: 'action', title: 'Commander' });
  await app.call('links.create', { projectId: phased, fromId: down.id, toId: up.id, kind: 'depends_on' });
  await app.call('links.create', { projectId: simple, fromId: up.id, toId: prep.id, kind: 'depends_on' });
  return { up, down, prep };
}

describe('export du graphe des dépendances en .vsdx', () => {
  it('portefeuille : un élément par objet, une flèche par dépendance, conflit compté ; relu par le lecteur vsdx (formats:vsdx:export)', async () => {
    const { up, down, prep } = await seed();
    const out = join(outDir, 'portefeuille.vsdx');
    const r = await app.call('portfolio.exportDependenciesVsdx', { today: TODAY, targetPath: out });
    expect(r).toMatchObject({ path: out, nodes: 3, edges: 2, replaced: false });
    expect(r.size).toBe(readFileSync(out).length);
    expect(r.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(readerFor(out)!.paragraphs(out)).toEqual([
      'Page 1',
      `${up.ref} — Installer les serveurs (Infrastructure)`,
      `${down.ref} — Basculer la messagerie (Messagerie)`,
      `${prep.ref} — Commander (Infrastructure)`,
      '1 conflit',
    ]);
    expect(partsOf(out).get('visio/pages/pages.xml')).toContain('Name="Dépendances du portefeuille (flèches : de l’élément attendu vers l’élément qui l’attend)"');
  });

  it('projet : dépendances du projet seulement, page nommée d’après le projet ; archive identique à l’écriture de L', async () => {
    const { up, down } = await seed();
    const out = join(outDir, 'messagerie.vsdx');
    const r = await app.call('portfolio.exportDependenciesVsdx', { today: TODAY, projectId: phased, targetPath: out });
    expect(r).toMatchObject({ nodes: 2, edges: 1 });
    expect(partsOf(out).get('visio/pages/pages.xml')).toContain('Name="Dépendances — Messagerie (flèches : de l’élément attendu vers l’élément qui l’attend)"');
    expect(readerFor(out)!.paragraphs(out)).toEqual(['Page 1', `${up.ref} — Installer les serveurs (Infrastructure)`, `${down.ref} — Basculer la messagerie (Messagerie)`, '1 conflit']);
    // Même contenu que l'écriture de l'archive par le module Documents (L), pour le même graphe.
    const ref = join(outDir, 'reference.vsdx');
    writeGraphVsdx(ref, dependencyGraph(await app.call('portfolio.dependencies', { today: TODAY, projectId: phased }), 'Dépendances — Messagerie (flèches : de l’élément attendu vers l’élément qui l’attend)'));
    const mine = partsOf(out);
    const theirs = partsOf(ref);
    expect([...mine.keys()]).toEqual([...theirs.keys()]);
    for (const [name, text] of theirs) expect(mine.get(name)).toBe(text);
  });

  it('règles communes des exports (R-41) : existant remplacé seulement si confirmé ; jamais dans l’espace ; chemin complet', async () => {
    await seed();
    const out = join(outDir, 'existant.vsdx');
    writeFileSync(out, 'ancien');
    await expect(app.call('portfolio.exportDependenciesVsdx', { today: TODAY, targetPath: out })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(out, 'utf8')).toBe('ancien');
    const r = await app.call('portfolio.exportDependenciesVsdx', { today: TODAY, targetPath: out, overwrite: true });
    expect(r.replaced).toBe(true);
    expect(readFileSync(out).subarray(0, 2).toString('latin1')).toBe('PK');

    const inside = join(wsDir, 'graphe.vsdx');
    await expect(app.call('portfolio.exportDependenciesVsdx', { today: TODAY, targetPath: inside })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('en dehors du dossier de l’espace') });
    expect(existsSync(inside)).toBe(false);
    await expect(app.call('portfolio.exportDependenciesVsdx', { today: TODAY, targetPath: 'graphe.vsdx' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('chemin complet') });
    await expect(app.call('portfolio.exportDependenciesVsdx', { today: TODAY, targetPath: join(outDir, 'absent', 'g.vsdx') })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('projets clôturés : exclus par défaut, inclus avec `includeClosed`, comme l’onglet (MC18-VSDX-4)', async () => {
    await seed();
    const closed = (await app.call('projects.create', { name: 'Archive', methodKey: 'exemple.simple_pilotage' })).id;
    const a = await app.call('items.create', { projectId: closed, typeKey: 'action', title: 'Clore les comptes' });
    const b = await app.call('items.create', { projectId: closed, typeKey: 'action', title: 'Archiver' });
    await app.call('links.create', { projectId: closed, fromId: b.id, toId: a.id, kind: 'depends_on' });
    const p = await app.call('projects.get', { id: closed });
    await app.call('projects.close', { id: closed, rev: p.project.rev, kind: 'approved', comment: 'Bilan fait' });
    const without = await app.call('portfolio.exportDependenciesVsdx', { today: TODAY, targetPath: join(outDir, 'actifs.vsdx') });
    const withClosed = await app.call('portfolio.exportDependenciesVsdx', { today: TODAY, includeClosed: true, targetPath: join(outDir, 'tous.vsdx') });
    expect([without.edges, withClosed.edges]).toEqual([2, 3]);
    expect(readerFor(join(outDir, 'tous.vsdx'))!.paragraphs(join(outDir, 'tous.vsdx')).join('\n')).toContain('Archiver (Archive)');
  });

  it('aucune dépendance : refus, rien n’est écrit', async () => {
    const out = join(outDir, 'vide.vsdx');
    await expect(app.call('portfolio.exportDependenciesVsdx', { today: TODAY, targetPath: out })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('Aucune dépendance') });
    await expect(app.call('portfolio.exportDependenciesVsdx', { today: TODAY, projectId: simple, targetPath: out })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(out)).toBe(false);
  });
});
