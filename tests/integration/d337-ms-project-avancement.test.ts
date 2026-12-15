/**
 * Échange de l'avancement avec Microsoft Project (D-337 ; UC-06, UC-16, UC-19, UC-21), API réelle :
 * - export du planning d'un projet en XML de projet (`documents.exportProjectPlanXml`) : arbre, dates, dépendance typée avec décalage, avancement réel,
 *   référence choisie, contrainte « Ne pas commencer avant », tâche annulée inactive ; fichier relu par la lecture de l'import ;
 * - import d'un planning avec `keepProgress` : avancement réel repris (création, puis mise à jour à la réimportation), tâche récapitulative sans
 *   avancement propre, avancement refusé par les règles du noyau non repris et dit, référence enregistrée une seule fois.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ImportSettings } from '../../src/core/contracts/api/imports';
import { parseMspdi } from '../../src/core/imports/mspdi';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet échange', code: 'PE', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const action = (title: string, debut: string, echeance: string, parentId?: string, responsable?: string) =>
  app.call('items.create', { projectId, typeKey: 'action', title, fields: { debut, echeance, ...(responsable ? { responsable } : {}) }, ...(parentId ? { parentId } : {}) });

describe('export du planning vers Microsoft Project', () => {
  it('écrit arbre, dates, lien typé, avancement, référence, contrainte ; relu par la lecture de l’import', async () => {
    const a = await action('Analyse', '2026-01-05', '2026-01-09', undefined, 'Alice Martin');
    const b = await action('Conception', '2026-01-12', '2026-01-16');
    const lot = await action('Lot réalisation', '2026-02-02', '2026-02-13');
    const c1 = await action('Développer', '2026-02-02', '2026-02-06', lot.id);
    await action('Recetter', '2026-02-09', '2026-02-13', lot.id);
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Sans date' });
    // Conception dépend d'Analyse : début → début + 2 jours.
    await app.call('links.create', { projectId, fromId: b.id, toId: a.id, kind: 'depends_on', dependencyType: 'ss', lagDays: 2 });
    await app.call('items.setProgress', { id: a.id, percentComplete: 100, actualStart: '2026-01-05', actualEnd: '2026-01-09' });
    await app.call('items.setProgress', { id: b.id, percentComplete: 40, actualStart: '2026-01-12', actualEnd: null });
    const ref = await app.call('baselines.capture', { projectId, label: 'Référence initiale' });
    // Après la référence : Conception glisse de 2 jours ouvrés.
    const fresh = await app.call('items.get', { id: b.id });
    await app.call('items.update', { id: b.id, rev: fresh.rev, fields: { echeance: '2026-01-20' } });

    const target = join(env.root, 'planning.xml');
    const r = await app.call('documents.exportProjectPlanXml', { projectId, viewKey: 'planning', baselineId: ref.id, targetPath: target });
    expect(r).toMatchObject({ tasks: 5, unplanned: 1, links: 1, ignoredLinks: 0, resources: 1, withReference: 5, replaced: false });
    const xml = readFileSync(target, 'utf8');
    const p = parseMspdi(xml);
    expect(p.issues).toEqual([]);
    const t = (name: string) => p.tasks.find((x) => x.name === name)!;
    expect(p.tasks.map((x) => [x.name, x.outlineLevel, x.outlineNumber, x.summary])).toEqual([
      ['Analyse', 1, '1', false],
      ['Conception', 1, '2', false],
      ['Lot réalisation', 1, '3', true],
      ['Développer', 2, '3.1', false],
      ['Recetter', 2, '3.2', false],
    ]);
    expect(t('Analyse')).toMatchObject({ start: '2026-01-05', finish: '2026-01-09', durationHours: 40, percentComplete: 100, actualStart: '2026-01-05', actualFinish: '2026-01-09', resourceNames: ['Alice Martin'] });
    expect(t('Conception')).toMatchObject({
      start: '2026-01-12',
      finish: '2026-01-20',
      percentComplete: 40,
      actualStart: '2026-01-12',
      actualFinish: null,
      baselineStart: '2026-01-12',
      baselineFinish: '2026-01-16',
      predecessors: [{ uid: t('Analyse').uid, type: 'SS', lagDays: 2 }],
    });
    // Parent : barre calculée, ni pourcentage ni réel propres (Microsoft Project les calcule).
    expect(t('Lot réalisation')).toMatchObject({ start: '2026-02-02', finish: '2026-02-13', percentComplete: null, actualStart: null });
    // Contrainte « Ne pas commencer avant » sur une tâche non commencée ; aucune sur une tâche commencée ni sur un parent.
    const taskXml = (name: string) => xml.slice(xml.indexOf(`<Name>${name}</Name>`), xml.indexOf('</Task>', xml.indexOf(`<Name>${name}</Name>`)));
    expect(taskXml('Développer')).toContain('<ConstraintType>4</ConstraintType><ConstraintDate>2026-02-02T08:00:00</ConstraintDate>');
    expect(taskXml('Analyse')).not.toContain('ConstraintType');
    expect(taskXml('Lot réalisation')).not.toContain('ConstraintType');
    expect(taskXml('Conception')).toContain('<LinkLag>9600</LinkLag><LagFormat>7</LagFormat>');
    expect(xml).toContain('<StartDate>2026-01-05T08:00:00</StartDate>');
    expect(c1.id).toBeTruthy();
  });

  it('tâche annulée écrite inactive ; sans tâche datée : refus, rien d’écrit', async () => {
    const target = join(env.root, 'vide.xml');
    await expect(app.call('documents.exportProjectPlanXml', { projectId, viewKey: 'planning', targetPath: target })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Aucune tâche datée à exporter.' });
    const x = await action('Abandonnée', '2026-03-02', '2026-03-06');
    await app.call('items.transition', { id: x.id, rev: x.rev, to: 'annulee' });
    await app.call('documents.exportProjectPlanXml', { projectId, viewKey: 'planning', targetPath: target });
    expect(readFileSync(target, 'utf8')).toContain('<Name>Abandonnée</Name><Active>0</Active>');
  });

  it('vue inconnue : refus', async () => {
    await expect(app.call('documents.exportProjectPlanXml', { projectId, viewKey: 'nulle', targetPath: join(env.root, 'x.xml') })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

const NS = 'http://schemas.microsoft.com/project';
const task = (uid: number, name: string, level: number, o: { start: string; finish: string; pct?: number; as?: string; af?: string; bs?: string; bf?: string; summary?: boolean }) =>
  `<Task><UID>${uid}</UID><ID>${uid}</ID><Name>${name}</Name><OutlineLevel>${level}</OutlineLevel><Start>${o.start}T08:00:00</Start><Finish>${o.finish}T17:00:00</Finish>` +
  `<Summary>${o.summary ? 1 : 0}</Summary><PercentComplete>${o.pct ?? 0}</PercentComplete>` +
  (o.as ? `<ActualStart>${o.as}T08:00:00</ActualStart>` : '') +
  (o.af ? `<ActualFinish>${o.af}T17:00:00</ActualFinish>` : '') +
  (o.bs ? `<Baseline><Number>0</Number><Start>${o.bs}T08:00:00</Start><Finish>${o.bf}T17:00:00</Finish></Baseline>` : '') +
  '</Task>';
const planXml = (t2Percent: number) =>
  `<?xml version="1.0" encoding="UTF-8"?><Project xmlns="${NS}"><Name>suivi.xml</Name><Tasks>` +
  task(1, 'Lot', 1, { start: '2026-01-05', finish: '2026-01-16', pct: 50, summary: true, bs: '2026-01-05', bf: '2026-01-14' }) +
  task(2, 'Cadrer', 2, { start: '2026-01-05', finish: '2026-01-09', pct: 100, as: '2026-01-05', af: '2026-01-09', bs: '2026-01-05', bf: '2026-01-09' }) +
  task(3, 'Maquetter', 2, { start: '2026-01-12', finish: '2026-01-16', pct: t2Percent, as: '2026-01-12', bs: '2026-01-12', bf: '2026-01-14' }) +
  task(4, 'Recetter', 1, { start: '2026-02-02', finish: '2026-02-06' }) +
  task(5, 'Futur', 1, { start: '2026-02-09', finish: '2026-02-13', pct: 30, as: '2999-01-04' }) +
  '</Tasks></Project>';

describe('import d’un planning avec son avancement et sa référence', () => {
  it('reprend l’avancement et la référence, puis met à jour l’avancement à la réimportation', async () => {
    const path = join(env.root, 'suivi.xml');
    writeFileSync(path, planXml(30));
    const p0 = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action' });
    expect(p0.columns.map((c) => c.header)).toEqual(expect.arrayContaining(['Début réel', 'Fin réelle', 'Début de référence', 'Fin de référence']));
    const mapping = p0.columns.map((c) => ({ Nom: 'title', Début: 'field:debut', Fin: 'field:echeance' })[c.header] ?? '');
    const settings: ImportSettings = { mapping, keepHierarchy: true, keepProgress: true };
    const p = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action', settings });
    expect(p.problems).toEqual([]);
    const row = (title: string) => p.rows.find((r) => r.title === title)!;
    expect(row('Lot').progress).toBeUndefined();
    expect(row('Cadrer').progress).toEqual({ percentComplete: 100, actualStart: '2026-01-05', actualEnd: '2026-01-09' });
    expect(row('Maquetter').progress).toEqual({ percentComplete: 30, actualStart: '2026-01-12', actualEnd: null });
    expect(row('Recetter').progress).toBeUndefined();
    expect(row('Futur').progress).toBeUndefined();
    expect(row('Futur').warnings.join(' ')).toMatch(/^Avancement non repris : Une date réelle va du 1er janvier 2000 au 31 décembre 2999\.|Avancement non repris : Une date réelle ne peut pas être après aujourd’hui/);
    expect(row('Futur').status).toBe('create');
    expect(p.referenceRows).toBe(3);

    await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings, fingerprint: p.fingerprint });
    const items = await app.call('items.list', { projectId });
    const it = (title: string) => items.find((i) => i.title === title)!;
    expect(it('Cadrer')).toMatchObject({ percentComplete: 100, actualStart: '2026-01-05', actualEnd: '2026-01-09' });
    expect(it('Maquetter')).toMatchObject({ percentComplete: 30, actualStart: '2026-01-12' });
    expect('percentComplete' in it('Lot')).toBe(false);
    expect('percentComplete' in it('Futur')).toBe(false);
    const refs = await app.call('baselines.list', { projectId });
    expect(refs.map((b) => b.label)).toEqual(['Référence reprise de suivi.xml']);
    const cmp = await app.call('baselines.compare', { projectId, baselineId: refs[0]!.id });
    const changed = cmp.changed.find((c) => c.ref === it('Maquetter').ref)!;
    expect(changed.changes).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'due', baseline: '2026-01-14' })]));

    // Réimportation du même fichier : rien ne change, aucune nouvelle référence.
    const again = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action', settings });
    expect(again.rows.filter((r) => r.title !== 'Futur').map((r) => r.status)).toEqual(['unchanged', 'unchanged', 'unchanged', 'unchanged']);
    // Fichier mis à jour dans Microsoft Project : Maquetter passe à 60 %.
    writeFileSync(path, planXml(60));
    const upd = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action', settings });
    const m = upd.rows.find((r) => r.title === 'Maquetter')!;
    expect(m.status).toBe('update');
    expect(m.changes).toEqual([{ label: 'Avancement', before: '30 %, début réel 2026-01-12', after: '60 %, début réel 2026-01-12' }]);
    // « Futur » (créée à la première importation, sans avancement) est laissée de côté : seule Maquetter change.
    const skipFutur: ImportSettings = { ...settings, decisions: Object.fromEntries(upd.rows.filter((r) => r.title === 'Futur').map((r) => [String(r.index), 'skip' as const])) };
    const confirmed = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action', settings: skipFutur });
    await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings: skipFutur, fingerprint: confirmed.fingerprint });
    expect((await app.call('items.list', { projectId })).find((i) => i.title === 'Maquetter')).toMatchObject({ percentComplete: 60 });
    expect(await app.call('baselines.list', { projectId })).toHaveLength(1);
  });

  it('sans le réglage : rien de l’avancement ni de la référence n’est repris (comme avant)', async () => {
    const path = join(env.root, 'suivi.xml');
    writeFileSync(path, planXml(30));
    const p0 = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action' });
    const mapping = p0.columns.map((c) => ({ Nom: 'title' })[c.header] ?? '');
    const p = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action', settings: { mapping } });
    expect(p.rows.some((r) => r.progress || r.reference)).toBe(false);
    expect(p.referenceRows).toBeUndefined();
    await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings: { mapping }, fingerprint: p.fingerprint });
    expect((await app.call('items.list', { projectId })).some((i) => 'percentComplete' in i)).toBe(false);
    expect(await app.call('baselines.list', { projectId })).toEqual([]);
  });
});
