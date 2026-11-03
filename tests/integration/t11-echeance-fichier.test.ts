/**
 * T11b (UC-42, F1A, F1B version 2) — les deux tables neuves de l'échéance qui se répète voyagent dans le **fichier du projet signé** : aller-retour
 * identique, fichier forgé (projet étranger, identifiants hostiles, migration absente) refusé en entier ; un contenu hostile dans un fichier valide
 * (cadence illisible, carte disparue) ne bloque pas le tirage et se lit sans exception ; une occurrence dont la carte est supprimée voyage.
 * Modèle : `t11-boutons-fichier`. Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { forge, hostileKit, seedTableauLibre, setCell, sql, table, type Kit } from './f1a-montage';

let kit: Kit | undefined;
afterEach(() => {
  kit?.env.cleanup();
  kit = undefined;
});
const call = (a: BackendApp, m: string, p?: unknown): Promise<any> => (a.call as (m: string, p?: unknown) => Promise<any>).call(a, m, p);
const TABLES = ['automation_due_repeats', 'automation_due_occurrences'];
const ROWS = (a: BackendApp) => JSON.stringify(['automation_runs', ...TABLES].map((t) => sql(a, `SELECT * FROM "${t}" ORDER BY 1`)));

async function populate(a: BackendApp) {
  const board = await seedTableauLibre(a);
  const first = await call(a, 'items.get', { id: board.cardId });
  await call(a, 'items.update', { id: first.id, rev: first.rev, fields: { echeance: '2026-03-10' } });
  const series = (await call(a, 'automation.setDueRepeat', { projectId: board.projectId, itemId: first.id, rule: { unit: 'month', every: 1, anchorDay: 10 } })).dueRepeats[0].series as string;
  await call(a, 'board.setDone', { itemId: first.id, done: true });
  const run = await call(a, 'automation.beginRun', { projectId: board.projectId, sourceKind: 'due', sourceId: series, cardId: first.id, occurrenceOn: '2026-03-10', today: '2026-03-10', station: 'p' });
  const next = await call(a, 'items.create', { projectId: board.projectId, typeKey: first.typeKey, title: first.title, fields: { echeance: '2026-04-10' } });
  await call(a, 'automation.finishRun', { projectId: board.projectId, runId: run.id, status: 'done', effects: JSON.stringify({ cards: [{ id: next.id, created: true, changes: [] }] }), nextCard: next.id });
  // Une occurrence dont la carte rangée est ensuite supprimée (corbeille) : la ligne reste, rien ne casse.
  await call(a, 'items.delete', { id: first.id, rev: (await call(a, 'items.get', { id: first.id })).rev });
  return { ...board, series, runId: run.id as string, oldId: first.id as string, nextId: next.id as string };
}
const open = async (k: Kit, a: BackendApp, projectId: string, name = 'echeance.posprojet') => {
  const out = join(k.env.root, 'recus', name);
  await call(a, 'projectfile.build', { projectId, filePath: out, plain: true });
  return { out, good: readFileSync(out) };
};

describe('T11b : fichier du projet signé', () => {
  it('aller-retour : les tables sont identiques chez le receveur, la série et l’occurrence se relisent, la carte rangée supprimée n’empêche rien', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const p = await populate(a);
    const { out, good } = await open(kit, a, p.projectId);
    const body = JSON.parse(good.subarray(good.indexOf(10) + 1).toString('utf8'));
    expect(table(body, 'automation_due_repeats').rows).toHaveLength(1);
    expect(table(body, 'automation_due_occurrences').rows).toHaveLength(1);
    const insp = await kit.inspectOk(out);
    await call(b, 'projectfile.apply', { filePath: out, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    expect(ROWS(b)).toBe(ROWS(a));
    const read = await call(b, 'automation.list', { projectId: p.projectId });
    expect(read.dueRepeats[0]).toMatchObject({ series: p.series, cardId: p.nextId, unit: 'month', every: 1, anchorDay: 10 });
    expect(read.dueOccurrences[0]).toMatchObject({ cardId: p.oldId, nextCardId: p.nextId, dueOn: '2026-03-10', undone: false });
    expect(read.runs[0]).toMatchObject({ sourceKind: 'due', status: 'done', occurrenceOn: '2026-03-10' });
  }, 180_000);

  it('fichier forgé : projet étranger, identifiants hostiles, migration absente : refusé en entier', async () => {
    kit = await hostileKit();
    const { a } = kit;
    const p = await populate(a);
    const { good } = await open(kit, a, p.projectId);
    const with_ = (name: string, mutate: (t: ReturnType<typeof table>) => void) => kit!.put(forge(good, (body) => mutate(table(body, name))));
    for (const name of TABLES) await kit.refused(with_(name, (t) => setCell(t, 0, 'project_id', kit!.bOther.projectId)), 'hostile');
    for (const bad of ['../x', '', '__proto__']) {
      await kit.refused(with_('automation_due_occurrences', (t) => setCell(t, 0, 'id', bad)), 'hostile');
    }
    await kit.refused(kit.put(forge(good, (_b, h) => { h.schema.migrations = h.schema.migrations.filter((m: string) => m !== 'automations.0002_due_repeats'); })), 'schema_differs');
  }, 240_000);

  it('contenu hostile dans un fichier valide : le tirage n’est pas bloqué ; la cadence illisible n’est pas rendue, la carte disparue se lit sans exception', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const p = await populate(a);
    const { good } = await open(kit, a, p.projectId);
    const forged = kit.put(
      forge(good, (body) => {
        const repeats = table(body, 'automation_due_repeats');
        const occ = table(body, 'automation_due_occurrences');
        setCell(repeats, 0, 'unit', 'year');
        setCell(repeats, 0, 'every', 0);
        setCell(repeats, 0, 'anchor_day', 99);
        setCell(repeats, 0, 'target_card', 'carte-disparue');
        setCell(occ, 0, 'card', 'carte-disparue');
        setCell(occ, 0, 'next_card', '../../x');
      }),
    );
    const insp = await kit.inspectOk(forged);
    await call(b, 'projectfile.apply', { filePath: forged, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    const read = await call(b, 'automation.list', { projectId: p.projectId });
    expect(read.dueRepeats).toEqual([]);
    expect(read.dueOccurrences[0]).toMatchObject({ cardId: 'carte-disparue' });
    expect(read.runs).toHaveLength(1);
  }, 240_000);
});
