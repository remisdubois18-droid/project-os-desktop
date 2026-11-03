/**
 * T12c (UC-42, F1A, F1B version 2) — la table `rule_fired` et les règles d'échéance voyagent dans le **fichier du projet signé** : aller-retour identique, le
 * receveur ne ré-agit pas pour une échéance déjà marquée, fichier à empreinte discordante ou sans `rules.0003` refusé en entier. Fichier forgé (leçon 3) : une
 * marque d'un autre projet, un identifiant hostile, un seuil hors bornes ou une règle d'échéance qui cite une colonne d'un autre projet : refusé ou rendu inerte
 * (« à corriger », jamais exécutée), sans bloquer le tirage d'un fichier valide pour le reste. Les marques sont posées directement dans la table : la
 * réclamation, elle, est essayée avec l'horloge injectée dans `t12-echeances-api`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { runDueTour } from '../../src/renderer/features/projects/views/rules-due';
import { forge, hostileKit, seedTableauLibre, setCell, sql, table, type Kit } from './f1a-montage';

let kit: Kit | undefined;
afterEach(() => {
  kit?.env.cleanup();
  kit = undefined;
});
const call = (a: BackendApp, m: string, p?: unknown): Promise<any> => (a.call as (m: string, p?: unknown) => Promise<any>).call(a, m, p);
const ROWS = (a: BackendApp) => JSON.stringify(['automation_rules', 'rule_fired', 'rule_runs'].map((t) => sql(a, `SELECT * FROM "${t}" ORDER BY 1, 2, 3`)));
const DAY = '2026-03-10';

async function populate(a: BackendApp) {
  const board = await seedTableauLibre(a);
  const item = await call(a, 'items.get', { id: board.cardId });
  await call(a, 'items.update', { id: board.cardId, rev: item.rev, fields: { echeance: DAY } });
  const mk = async (name: string, spec: unknown) => (await call(a, 'rule.create', { projectId: board.projectId, viewKey: 'kanban', name, spec })).rules.find((r: { name: string }) => r.name === name).id as string;
  const today = await mk('Du jour', { when: { kind: 'dueToday' }, only: [{ kind: 'notDone' }], then: [{ kind: 'comment', text: 'Pour aujourd’hui' }] });
  const soon = await mk('Bientôt', { when: { kind: 'dueIn', days: 5 }, only: [], then: [{ kind: 'archive' }] });
  const overdue = await mk('En retard', { when: { kind: 'overdue' }, only: [], then: [{ kind: 'done', done: true }] });
  await call(a, 'rule.archive', { projectId: board.projectId, id: overdue });
  const run = await call(a, 'rule.begin', { projectId: board.projectId, ruleId: today, cardId: board.cardId, station: 'p' });
  await call(a, 'rule.finish', { projectId: board.projectId, runId: run.id, status: 'done' });
  a.requireSession().db.run('INSERT INTO rule_fired (project_id, rule, card, fire_key) VALUES (?, ?, ?, ?)', board.projectId, today, board.cardId, `${DAY}:today`);
  a.requireSession().db.run('INSERT INTO rule_fired (project_id, rule, card, fire_key) VALUES (?, ?, ?, ?)', board.projectId, soon, board.cardId, `${DAY}:in5`);
  return { ...board, today, soon, overdue };
}
const open = async (k: Kit, a: BackendApp, projectId: string, name = 'echeances.posprojet') => {
  const out = join(k.env.root, 'recus', name);
  await call(a, 'projectfile.build', { projectId, filePath: out, plain: true });
  return { out, good: readFileSync(out) };
};
const applyFile = async (k: Kit, b: BackendApp, file: string) => {
  const insp = await k.inspectOk(file);
  await call(b, 'projectfile.apply', { filePath: file, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
};

describe('T12c : fichier du projet signé', () => {
  it('aller-retour : les marques et les règles d’échéance sortent, rentrent identiques, restent lisibles ; le receveur qui ouvre le même jour ne ré-agit pas', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const p = await populate(a);
    const { out, good } = await open(kit, a, p.projectId);
    const body = JSON.parse(good.subarray(good.indexOf(10) + 1).toString('utf8'));
    expect(table(body, 'rule_fired').rows).toHaveLength(2);
    expect(table(body, 'rule_fired').columns).toEqual(['project_id', 'rule', 'card', 'fire_key']);
    await applyFile(kit, b, out);
    expect(ROWS(b)).toBe(ROWS(a));
    const read = await call(b, 'rule.list', { projectId: p.projectId });
    expect(read.rules.map((r: { name: string; problem: unknown; archivedAt: unknown }) => [r.name, r.problem, r.archivedAt !== null])).toEqual([['Du jour', null, false], ['Bientôt', null, false], ['En retard', null, true]]);
    expect((await call(b, 'rule.listFired', { projectId: p.projectId })).fired).toHaveLength(2);
    // Le receveur ouvre le même jour : les deux marques reçues empêchent toute action (aucune réclamation, aucun geste).
    const calls: string[] = [];
    const def = (await call(b, 'projects.get', { id: p.projectId })).method.definition;
    const r = await runDueTour({ call: (m, params) => { calls.push(m); return call(b, m, params); }, ok: () => true, solo: true, isLent: async () => false, projectId: p.projectId, viewKey: 'kanban', def, writable: true, today: DAY, station: 'b' });
    expect(r).toEqual({ lines: [], wrote: false });
    expect(calls.filter((m) => m.startsWith('rule.claim') || m === 'rule.begin' || m === 'comment.add')).toEqual([]);
  }, 240_000);

  it('fichier sans `rules.0003_due_markers` dans son en-tête : refusé comme tout schéma différent, rien n’est rangé', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const p = await populate(a);
    const { good } = await open(kit, a, p.projectId);
    await kit.refused(kit.put(forge(good, (_b, h) => { h.schema.migrations = h.schema.migrations.filter((m: string) => m !== 'rules.0003_due_markers'); })), 'schema_differs');
    expect(sql(b, `SELECT COUNT(*) AS n FROM rule_fired`)).toEqual([{ n: 0 }]);
  }, 240_000);
});

describe('T12c : fichier forgé (leçon 3)', () => {
  it('marque d’un autre projet, identifiant de projet hostile : refusé en entier', async () => {
    kit = await hostileKit();
    const { a } = kit;
    const p = await populate(a);
    const { good } = await open(kit, a, p.projectId);
    const with_ = (mutate: (t: ReturnType<typeof table>) => void) => kit!.put(forge(good, (body) => mutate(table(body, 'rule_fired'))));
    await kit.refused(with_((t) => setCell(t, 0, 'project_id', kit!.bOther.projectId)), 'hostile');
    for (const bad of ['../x', '', 'pas-un-uuid', '__proto__']) await kit.refused(with_((t) => setCell(t, 0, 'project_id', bad)), 'hostile');
  }, 240_000);

  it('règle d’échéance qui cite une colonne d’un autre projet, seuil hors bornes, déclencheur inconnu : tirage non bloqué, règle inerte, jamais exécutée ; la marque d’une carte disparue est lue sans exception', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const p = await populate(a);
    const { good } = await open(kit, a, p.projectId);
    const foreignColumn = '01a19fa1-baf3-7640-8502-0653441772b4';
    const forged = kit.put(
      forge(good, (body) => {
        const rules = table(body, 'automation_rules');
        const fired = table(body, 'rule_fired');
        setCell(rules, 0, 'spec', JSON.stringify({ when: { kind: 'dueToday' }, only: [], then: [{ kind: 'move', column: foreignColumn }] }));
        setCell(rules, 1, 'spec', JSON.stringify({ when: { kind: 'dueIn', days: 999 }, only: [], then: [{ kind: 'archive' }] })); // seuil hors bornes
        setCell(rules, 2, 'spec', JSON.stringify({ when: { kind: 'dueSoon' }, only: [], then: [{ kind: 'archive' }] })); // déclencheur inconnu
        setCell(fired, 0, 'card', 'carte-disparue'); // sans suffixe _id : texte quelconque, lu sans exception
        setCell(fired, 0, 'fire_key', 'n-importe-quoi');
      }),
    );
    await applyFile(kit, b, forged);
    const read = await call(b, 'rule.list', { projectId: p.projectId });
    expect(read.rules.find((r: { name: string }) => r.name === 'Du jour')).toMatchObject({ problem: 'column' });
    expect(read.rules.find((r: { name: string }) => r.name === 'Bientôt')).toMatchObject({ problem: 'illegible', spec: null });
    expect(read.rules.find((r: { name: string }) => r.name === 'En retard')).toMatchObject({ problem: 'illegible', spec: null });
    expect((await call(b, 'rule.listFired', { projectId: p.projectId })).fired.map((f: { itemId: string }) => f.itemId)).toContain('carte-disparue');
    // Jamais exécutée : l'écran ne la voit pas (règle à corriger) et le serveur refuse la marque.
    const def = (await call(b, 'projects.get', { id: p.projectId })).method.definition;
    const calls: string[] = [];
    const r = await runDueTour({ call: (m, params) => { calls.push(m); return call(b, m, params); }, ok: () => true, solo: true, isLent: async () => false, projectId: p.projectId, viewKey: 'kanban', def, writable: true, today: DAY, station: 'b' });
    expect(r).toEqual({ lines: [], wrote: false });
    expect(calls).not.toContain('rule.claimFired');
    await expect(call(b, 'rule.claimFired', { projectId: p.projectId, ruleId: p.today, itemId: p.cardId, fireKey: `${DAY}:today`, today: DAY })).rejects.toMatchObject({ code: expect.stringMatching(/IMMUTABLE|CONFLICT|VALIDATION/) });
    expect(sql(b, `SELECT COUNT(*) AS n FROM rule_runs WHERE status = 'done'`)).toEqual([{ n: 1 }]); // seule l'exécution reçue
  }, 240_000);
});
