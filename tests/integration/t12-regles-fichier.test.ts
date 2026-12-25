/**
 * T12a (UC-42, F1A, F1B version 2) — les deux tables neuves voyagent dans le **fichier du projet signé** : aller-retour identique, fichier à empreinte
 * discordante ou migration absente refusés en entier. Et (leçon 3, fichier forgé) : un fichier valide dont une règle cite une colonne ou une étiquette d'un
 * autre projet, un JSON hors bornes ou une action inconnue, ou dont une exécution cite une carte d'un autre projet : le tirage n'est pas bloqué, la règle est
 * rendue « à corriger » à la lecture et **jamais exécutée** (le serveur refuse `rule.begin`) ; une colonne `_id` neuve ou un identifiant hostile est refusé
 * par la vérification du fichier, comme pour toute table. Modèle : `t11-boutons-fichier`.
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
const TABLES = ['automation_rules', 'rule_runs', 'rule_settings'];
const ROWS = (a: BackendApp) => JSON.stringify(TABLES.map((t) => sql(a, `SELECT * FROM "${t}" ORDER BY 1`)));

async function populate(a: BackendApp) {
  const board = await seedTableauLibre(a);
  const typeKey = (await call(a, 'items.get', { id: board.cardId })).typeKey as string;
  const doomed = await call(a, 'items.create', { projectId: board.projectId, typeKey, title: 'Carte qui disparaît', fields: {} });
  const label = (await call(a, 'label.create', { projectId: board.projectId, name: 'Urgent', color: 'rouge' })).labels[0].id as string;
  const mk = async (name: string, spec: unknown) => (await call(a, 'rule.create', { projectId: board.projectId, viewKey: 'kanban', name, spec })).rules.find((r: { name: string }) => r.name === name).id as string;
  const r1 = await mk('Clore', { when: { kind: 'arrives', column: board.columnId }, only: [{ kind: 'notDone' }], then: [{ kind: 'done', done: true }, { kind: 'comment', text: 'Fait le jour dit' }] });
  const r2 = await mk('Étiquette', { when: { kind: 'labelAdded', label }, only: [], then: [{ kind: 'move', column: board.columnId }] });
  const run = await call(a, 'rule.begin', { projectId: board.projectId, ruleId: r1, cardId: doomed.id, station: 'p' });
  await call(a, 'rule.finish', { projectId: board.projectId, runId: run.id, status: 'done' });
  await call(a, 'rule.skip', { projectId: board.projectId, ruleId: r2, cardId: doomed.id, reason: 'steps', station: 'p' });
  await call(a, 'items.delete', { id: doomed.id, rev: (await call(a, 'items.get', { id: doomed.id })).rev });
  await call(a, 'rule.archive', { projectId: board.projectId, id: r2 });
  await call(a, 'rule.setCap', { projectId: board.projectId, maxPerHour: 25 });
  return { ...board, r1, r2, label, runId: run.id as string, doomedId: doomed.id as string };
}
const open = async (k: Kit, a: BackendApp, projectId: string, name = 'tableau.posprojet') => {
  const out = join(k.env.root, 'recus', name);
  await call(a, 'projectfile.build', { projectId, filePath: out, plain: true });
  return { out, good: readFileSync(out) };
};
const applyFile = async (k: Kit, b: BackendApp, file: string) => {
  const insp = await k.inspectOk(file);
  await call(b, 'projectfile.apply', { filePath: file, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
};

describe('T12a : fichier du projet signé', () => {
  it('aller-retour : les deux tables sont identiques chez le receveur, les règles se relisent (mise de côté comprise), l’exécution d’une carte supprimée voyage', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const p = await populate(a);
    const { out, good } = await open(kit, a, p.projectId);
    const body = JSON.parse(good.subarray(good.indexOf(10) + 1).toString('utf8'));
    expect(JSON.parse(good.subarray(0, good.indexOf(10)).toString('utf8')).formatVersion).toBe(3);
    expect(table(body, 'automation_rules').rows).toHaveLength(2);
    expect(table(body, 'rule_runs').rows).toHaveLength(2);
    expect(table(body, 'rule_settings').rows).toHaveLength(1);
    await applyFile(kit, b, out);
    expect(ROWS(b)).toBe(ROWS(a));
    const read = await call(b, 'rule.list', { projectId: p.projectId });
    expect(read.rules.map((r: { name: string; problem: unknown; archivedAt: unknown }) => [r.name, r.problem, r.archivedAt !== null])).toEqual([['Clore', null, false], ['Étiquette', null, true]]);
    expect(read.runs.map((r: { status: string }) => r.status).sort()).toEqual(['done', 'skipped']);
    expect(read.capPerHour).toBe(25); // le plafond voyage avec le projet
  }, 240_000);

  it('fichier dont l’en-tête n’annonce pas `rules.0001` : refusé comme tout schéma différent, rien n’est rangé', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const p = await populate(a);
    const { good } = await open(kit, a, p.projectId);
    await kit.refused(kit.put(forge(good, (_b, h) => { h.schema.migrations = h.schema.migrations.filter((m: string) => m !== 'rules.0001_init'); })), 'schema_differs');
    expect(sql(b, `SELECT COUNT(*) AS n FROM automation_rules`)).toEqual([{ n: 0 }]); // rien n'a été rangé chez le receveur
  }, 240_000);
});

describe('T12a : fichier forgé (leçon 3)', () => {
  it('projet étranger ou identifiant hostile dans une colonne `project_id` ou `id` : refusé en entier', async () => {
    kit = await hostileKit();
    const { a } = kit;
    const p = await populate(a);
    const { good } = await open(kit, a, p.projectId);
    const with_ = (name: string, mutate: (t: ReturnType<typeof table>) => void) => kit!.put(forge(good, (body) => mutate(table(body, name))));
    for (const name of TABLES) await kit.refused(with_(name, (t) => setCell(t, 0, 'project_id', kit!.bOther.projectId)), 'hostile');
    for (const bad of ['../x', '', 'pas-un-uuid', '__proto__']) {
      await kit.refused(with_('automation_rules', (t) => setCell(t, 0, 'id', bad)), 'hostile');
      await kit.refused(with_('rule_runs', (t) => setCell(t, 0, 'id', bad)), 'hostile');
    }
  }, 240_000);

  it('règle qui cite une colonne ou une étiquette d’un autre projet, JSON hors bornes, action inconnue : tirage non bloqué, règle « à corriger », jamais exécutée', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const p = await populate(a);
    const { good } = await open(kit, a, p.projectId);
    const foreignColumn = '01a19fa1-baf3-7640-8502-0653441772b4';
    const forged = kit.put(
      forge(good, (body) => {
        const rules = table(body, 'automation_rules');
        const runs = table(body, 'rule_runs');
        setCell(rules, 0, 'spec', JSON.stringify({ when: { kind: 'arrives', column: foreignColumn }, only: [], then: [{ kind: 'done', done: true }] }));
        setCell(rules, 1, 'spec', JSON.stringify({ when: { kind: 'done' }, only: [], then: [{ kind: 'due', days: 3 }] })); // action inconnue : ni échéance, ni responsable
        // Une exécution dont la règle et la carte sont des chaînes quelconques (sans suffixe _id) : lue sans exception.
        setCell(runs, 0, 'rule', 'regle-disparue');
        setCell(runs, 0, 'card', 'carte-disparue');
      }),
    );
    await applyFile(kit, b, forged);
    const read = await call(b, 'rule.list', { projectId: p.projectId });
    const clore = read.rules.find((r: { name: string }) => r.name === 'Clore');
    const etiquette = read.rules.find((r: { name: string }) => r.name === 'Étiquette');
    expect(clore).toMatchObject({ problem: 'column', enabled: true });
    expect(etiquette).toMatchObject({ problem: 'illegible', spec: null });
    expect(read.runs.map((r: { cardId: string }) => r.cardId)).toContain('carte-disparue');
    // jamais exécutée : le serveur refuse de la faire agir
    await expect(call(b, 'rule.begin', { projectId: p.projectId, ruleId: clore.id, cardId: p.cardId, station: 'p' })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    // elle se met de côté sans exception
    await call(b, 'rule.archive', { projectId: p.projectId, id: etiquette.id });
  }, 240_000);

  it('JSON énorme dans un fichier valide : le tirage n’est pas bloqué, la règle est « illisible », sans exception', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const p = await populate(a);
    const { good } = await open(kit, a, p.projectId);
    const big = kit.put(forge(good, (body) => { setCell(table(body, 'automation_rules'), 0, 'spec', 'x'.repeat(200_000)); }));
    await applyFile(kit, b, big);
    expect((await call(b, 'rule.list', { projectId: p.projectId })).rules.find((r: { name: string }) => r.name === 'Clore')).toMatchObject({ problem: 'illegible', spec: null });
  }, 240_000);
});
