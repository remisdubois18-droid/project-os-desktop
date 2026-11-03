/**
 * T11c (UC-42, F1A, F1B version 2) — la table neuve des cartes qui se répètent voyage dans le **fichier du projet signé** : aller-retour identique (la ligne
 * d'exécution aussi : **restaurer ou reprendre ne crée aucune carte en double à la première ouverture**), fichier forgé refusé en entier, contenu hostile dans un
 * fichier valide (cadence, première date, colonne disparue) sans effet sur le tirage et lu sans exception. Dates relatives à l'horloge, rien d'affirmé qui dépende
 * du jour. Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { runOpening, type OpenRights } from '../../src/renderer/features/projects/views/automation-open';
import { forge, hostileKit, seedTableauLibre, setCell, sql, table, type Kit } from './f1a-montage';
import { callOf } from './t11-exec-montage';
import { readButtonContext } from '../../src/renderer/features/projects/views/automation-run';

let kit: Kit | undefined;
afterEach(() => {
  kit?.env.cleanup();
  kit = undefined;
});
const call = (a: BackendApp, m: string, p?: unknown): Promise<any> => (a.call as (m: string, p?: unknown) => Promise<any>).call(a, m, p);
const TABLES = ['automation_card_repeats', 'automation_runs'];
const ROWS = (a: BackendApp) => JSON.stringify(TABLES.map((t) => sql(a, `SELECT * FROM "${t}" ORDER BY 1`)));
const TODAY = toIsoDate(new Date());
const FIRST = addDays(TODAY, -14);
const RIGHTS: OpenRights = { create: true, placeCard: true, readLabels: true, attachLabels: true, addEntries: true, edit: true, press: true };

async function populate(a: BackendApp) {
  const board = await seedTableauLibre(a);
  const typeKey = (await call(a, 'items.get', { id: board.cardId })).typeKey as string;
  const tpl = (await call(a, 'board.saveTemplate', { projectId: board.projectId, typeKey, title: 'Point hebdo', fields: {}, labelNames: [], entries: [] })).id as string;
  const repeat = (await call(a, 'automation.saveRepeat', { projectId: board.projectId, viewKey: 'kanban', templateId: tpl, column: board.columnId, unit: 'week', every: 1, firstOn: FIRST, dueOffset: null })).cardRepeats[0].id as string;
  const detail = await call(a, 'projects.get', { id: board.projectId });
  const ctx = await readButtonContext(callOf(a), { projectId: board.projectId, viewKey: 'kanban', def: detail.method.definition, me: 'Moi', read: { labels: true, done: true, templates: true } });
  const st = await call(a, 'automation.list', { projectId: board.projectId });
  const made = await runOpening(callOf(a), { ctx, repeats: st.cardRepeats, today: TODAY, station: 'p', rights: RIGHTS });
  return { ...board, repeat, tpl, made, detail };
}
const open = async (k: Kit, a: BackendApp, projectId: string, name = 'repetition.posprojet') => {
  const out = join(k.env.root, 'recus', name);
  await call(a, 'projectfile.build', { projectId, filePath: out, plain: true });
  return { out, good: readFileSync(out) };
};

describe('T11c : fichier du projet signé', () => {
  it('aller-retour : les tables sont identiques chez le receveur, la répétition se relit, et ouvrir le tableau chez lui ne crée aucune carte en double', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const p = await populate(a);
    expect(p.made.created).toHaveLength(1);
    const { out, good } = await open(kit, a, p.projectId);
    const body = JSON.parse(good.subarray(good.indexOf(10) + 1).toString('utf8'));
    expect(table(body, 'automation_card_repeats').rows).toHaveLength(1);
    expect(table(body, 'automation_runs').rows.filter((r: unknown[]) => r.includes('repeat'))).toHaveLength(1);
    const insp = await kit.inspectOk(out);
    await call(b, 'projectfile.apply', { filePath: out, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    expect(ROWS(b)).toBe(ROWS(a));
    const read = await call(b, 'automation.list', { projectId: p.projectId });
    expect(read.cardRepeats[0]).toMatchObject({ id: p.repeat, templateId: p.tpl, unit: 'week', every: 1, firstOn: FIRST, readable: true });
    expect(read.cardRepeats[0].lastOn).toBe(p.made.created[0]!.date);
    // Chez le receveur : l'ouverture ne crée rien (la ligne d'exécution est dans le fichier).
    const detail = await call(b, 'projects.get', { id: p.projectId });
    const ctx = await readButtonContext(callOf(b), { projectId: p.projectId, viewKey: 'kanban', def: detail.method.definition, me: 'Moi', read: { labels: true, done: true, templates: true } });
    const before = (await call(b, 'items.list', { projectId: p.projectId })).length;
    const again = await runOpening(callOf(b), { ctx, repeats: read.cardRepeats, today: TODAY, station: 'q', rights: RIGHTS });
    expect(again.created).toEqual([]);
    expect(again.failures).toEqual([]);
    expect((await call(b, 'items.list', { projectId: p.projectId })).length).toBe(before);
  }, 240_000);

  it('fichier forgé : projet étranger, identifiants hostiles, migration absente : refusé en entier', async () => {
    kit = await hostileKit();
    const { a } = kit;
    const p = await populate(a);
    const { good } = await open(kit, a, p.projectId);
    const with_ = (mutate: (t: ReturnType<typeof table>) => void) => kit!.put(forge(good, (body) => mutate(table(body, 'automation_card_repeats'))));
    await kit.refused(with_((t) => setCell(t, 0, 'project_id', kit!.bOther.projectId)), 'hostile');
    for (const bad of ['../x', '', 'pas-un-uuid', '__proto__']) await kit.refused(with_((t) => setCell(t, 0, 'id', bad)), 'hostile');
    await kit.refused(kit.put(forge(good, (_b, h) => { h.schema.migrations = h.schema.migrations.filter((m: string) => m !== 'automations.0003_card_repeats'); })), 'schema_differs');
  }, 240_000);

  it('contenu hostile dans un fichier valide : le tirage n’est pas bloqué ; la répétition illisible se lit « illisible » et ne s’exécute pas, la colonne disparue se lit sans exception', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const p = await populate(a);
    const { good } = await open(kit, a, p.projectId);
    const forged = kit.put(
      forge(good, (body) => {
        const repeats = table(body, 'automation_card_repeats');
        setCell(repeats, 0, 'unit', 'year');
        setCell(repeats, 0, 'every', 0);
        setCell(repeats, 0, 'first_on', '2026-02-31');
        setCell(repeats, 0, 'target_column', '../../colonne-disparue');
      }),
    );
    const insp = await kit.inspectOk(forged);
    await call(b, 'projectfile.apply', { filePath: forged, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    const read = await call(b, 'automation.list', { projectId: p.projectId });
    expect(read.cardRepeats[0]).toMatchObject({ id: p.repeat, readable: false, column: '../../colonne-disparue' });
    const detail = await call(b, 'projects.get', { id: p.projectId });
    const ctx = await readButtonContext(callOf(b), { projectId: p.projectId, viewKey: 'kanban', def: detail.method.definition, me: 'Moi', read: { labels: true, done: true, templates: true } });
    const before = (await call(b, 'items.list', { projectId: p.projectId })).length;
    const run = await runOpening(callOf(b), { ctx, repeats: read.cardRepeats, today: TODAY, station: 'q', rights: RIGHTS });
    expect(run.created).toEqual([]);
    expect((await call(b, 'items.list', { projectId: p.projectId })).length).toBe(before);
  }, 240_000);
});
