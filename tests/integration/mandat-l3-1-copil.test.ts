/**
 * MANDAT-AUTONOMIE, tranche l3-1 (D-288) — COPIL sur une application réelle.
 * - L3.8-a : `report.get` d'un point choisi rend ses valeurs de rapport et ses valeurs figées (ce que l'onglet « Communications »
 *   reprend quand « Préparer le rapport » est demandé sur ce point).
 * - L3.8-b, L3.8-g : point 1, modifications (décision nouvelle, risque nouveau, échéance déplacée), point 2 : le rapport du point 1
 *   (get, Word, diaporama) ne reprend ni le jour ni le point 2, et reste identique avant et après.
 * - L3.8-h : un point d'ancienne forme (cliché seul, ou sans valeurs figées) est « historique incomplet » ; ses exports ne reprennent
 *   rien de la date du jour.
 * - S07-b : l'écart d'un jalon glissé se lit en jours de travail de l'équipe, comme dans l'onglet « Références ».
 * - Rejeu (deux postes simulés) : `report.record` reçu avec ses valeurs figées les garde telles quelles ; reçu d'un poste qui ne les
 *   gardait pas : point « historique incomplet », jamais complété.
 * - Accès limité : un compte qui ne lit que les actions n'obtient ni les décisions, ni les risques, ni leurs titres.
 * - Relecture du 2026-12-07 : R1 (auteur qui ne lisait qu'une partie du projet : les parties qu'il ne pouvait pas voir restent
 *   « à compléter » pour tout lecteur, et la mention le dit), R4 (retards comptés en jours de travail de l'équipe, jour fermé
 *   compris, dans le Word d'un point ; le diaporama ne compte pas les jours), R5 (diaporama d'un point sans colonne « Responsable » vide ; point à
 *   l'historique incomplet : « Retards » à compléter, jamais « Aucun élément en retard. »).
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { pptxAdapter } from '../../src/backend/modules/documents/pptx';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { readCalendarOf } from '../../src/backend/modules/workcal/read';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { newId } from '../../src/core/domain/ids';
import { workdayGap } from '../../src/core/domain/workday-spans';
import { countWorkdays } from '../../src/core/domain/workdays';
import { AUTHOR_PARTIAL_SCOPE, HISTORY_INCOMPLETE } from '../../src/core/reports';
import { withRecommendedRisks } from '../../src/core/risks';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const contexts = new Map<string, ModuleContext>();
const withContexts = (): BackendModule[] => BACKEND_MODULES.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m));

async function world() {
  env = testEnv();
  contexts.clear();
  const app: BackendApp = env.makeApp({ modules: withContexts() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Comité' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'essai.copil', name: 'Méthode du comité' });
  const def: MethodDefinition = withRecommendedRisks(draft.definition);
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  const p = await app.call('projects.create', { name: 'Intranet', methodKey: draft.key });
  const late = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { echeance: '2026-11-02', responsable: 'Zed Secret' } });
  const deliver = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Livrer la recette', fields: { echeance: '2026-11-30' } });
  const decision1 = await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Choisir l’hébergeur' });
  const risk1 = await app.call('items.create', { projectId: p.id, typeKey: 'risque', title: 'Départ d’un expert', fields: { probabilite: 'possible', impact: 'fort' } });
  await app.call('baselines.capture', { projectId: p.id, label: 'Référence initiale' });
  const out = mkdtempSync(join(tmpdir(), 'l3-1-copil-'));
  return { app, p, late, deliver, decision1, risk1, out };
}
type W = Awaited<ReturnType<typeof world>>;
const ALL = ['risks', 'budget', 'baseline'] as const;
const word = async (w: W, reportId: string, name: string) => docxAdapter.read((await w.app.call('report.exportWord', { projectId: w.p.id, reportId, targetPath: join(w.out, name), sections: [...ALL] })).written.path).text;
const deck = async (w: W, reportId: string, name: string) => pptxAdapter.read((await w.app.call('report.exportDeck', { projectId: w.p.id, reportId, targetPath: join(w.out, name), sections: [...ALL] })).written.path).text;

/** Point 1, puis la vie du projet (nouvelle décision, nouveau risque, retard levé, échéance glissée), puis point 2. */
async function twoPoints(w: W) {
  const first = await w.app.call('report.create', { projectId: w.p.id, reportDate: '2026-11-19', weather: 'watch', weatherNote: 'Comité du jeudi' });
  const d2 = await w.app.call('items.create', { projectId: w.p.id, typeKey: 'decision', title: 'Décision du second comité' });
  const r2 = await w.app.call('items.create', { projectId: w.p.id, typeKey: 'risque', title: 'Risque apparu ensuite', fields: { probabilite: 'probable', impact: 'critique' } });
  const late = await w.app.call('items.get', { id: w.late.id });
  await w.app.call('items.transition', { id: late.id, rev: late.rev, to: 'terminee' });
  const deliver = await w.app.call('items.get', { id: w.deliver.id });
  await w.app.call('items.update', { id: deliver.id, rev: deliver.rev, fields: { echeance: '2026-12-14' } });
  const second = await w.app.call('report.create', { projectId: w.p.id, reportDate: '2026-12-03', weather: 'bad', weatherNote: 'Hébergeur en retard' });
  return { first, second, d2, r2 };
}

describe('mandat-l3-1 — rapport d’un point choisi, données figées', () => {
  it('L3.8-a/b/g : le point 1 garde ses écarts, risques, décisions et retards ; ni le jour ni le point 2 ne s’y substituent', async () => {
    const w = await world();
    const first = await w.app.call('report.create', { projectId: w.p.id, reportDate: '2026-11-19', weather: 'watch', weatherNote: 'Comité du jeudi' });
    const before = { get: await w.app.call('report.get', { id: first.id }), word: await word(w, first.id, 'avant.docx'), deck: await deck(w, first.id, 'avant.pptx') };
    // Valeurs du point au jour du point.
    expect(before.get.context?.weather).toBe('⛅ À surveiller (point du 19/11/2026)');
    expect(before.get.frozen?.asOf).toBe('2026-11-19');
    expect(before.get.frozen?.overdue.map((e) => e.id)).toEqual([w.late.id]);
    expect(before.get.frozen?.pendingDecisions.map((e) => e.id)).toEqual([w.decision1.id]);
    expect(before.get.frozen?.risks?.map((r) => r.id)).toEqual([w.risk1.id]);
    // Tranche l3-5 (D-290 Q13) : seul le responsable d'un retard est gardé, figé.
    expect(before.get.frozen?.overdue.map((e) => e.assignee)).toEqual(['Zed Secret']);
    expect(JSON.stringify({ ...before.get.frozen, overdue: [] })).not.toContain('Zed');
    expect(before.get.historyIncomplete).toBeUndefined();
    for (const t of ['Relancer le fournisseur', 'Choisir l’hébergeur', 'Départ d’un expert', 'Comité du jeudi', '19/11/2026']) expect(before.word, t).toContain(t);
    // R5, puis tranche l3-5 : le point garde le responsable de ses retards ; son diaporama retrouve la colonne « Responsable ».
    expect(before.deck).toContain('Relancer le fournisseur');
    expect(before.deck).toContain('Responsable');
    expect(before.deck).toContain('Zed Secret');

    const { second, d2, r2 } = await twoPoints({ ...w });
    const after = { get: await w.app.call('report.get', { id: first.id }), word: await word(w, first.id, 'apres.docx'), deck: await deck(w, first.id, 'apres.pptx') };
    // Identique avant et après le point 2 et les modifications.
    expect(after.get.context).toEqual(before.get.context);
    expect(after.get.frozen).toEqual(before.get.frozen);
    expect(after.word).toBe(before.word);
    expect(after.deck).toBe(before.deck);
    for (const t of [d2.title, r2.title, 'Hébergeur en retard', 'En difficulté', '14/12/2026']) {
      expect(after.word, t).not.toContain(t);
      expect(after.deck, t).not.toContain(t);
    }
    // Le point 2 a les siens : la décision et le risque nouveaux, le retard levé, l'écart du jalon de la recette.
    const g2 = await w.app.call('report.get', { id: second.id });
    expect(g2.frozen?.pendingDecisions.map((e) => e.id).sort()).toEqual([w.decision1.id, d2.id].sort());
    expect(g2.frozen?.risks?.map((r) => r.id).sort()).toEqual([w.risk1.id, r2.id].sort());
    expect(g2.frozen?.overdue).toEqual([]);
    expect(g2.context?.gaps).toEqual([`Échéance : ${w.deliver.ref} — Livrer la recette, du 30/11/2026 au 14/12/2026 (+10 jours de travail), référence n° 1`]);
    // `report.latest` (onglet « Communications » sans choix) : le point 2, ses écarts figés.
    const latest = await w.app.call('report.latest', { projectId: w.p.id, sections: ['baseline'] });
    expect(latest?.report.id).toBe(second.id);
    expect(latest?.context).toEqual({ ...g2.context, gaps: g2.context!.gaps });
  }, 60_000);

  it('S07-b : le même écart que l’onglet « Références » (calendrier de l’équipe, fermeture comprise) ; rien n’est recalculé ensuite', async () => {
    const w = await world();
    await w.app.call('workcal.setTeam', { rhythm: null, closed: [{ from: '2026-12-08', to: '2026-12-08', part: 'day' }], worked: [], alsaceMoselle: false, holidaysOff: [] });
    const d = await w.app.call('items.get', { id: w.deliver.id });
    await w.app.call('items.update', { id: d.id, rev: d.rev, fields: { echeance: '2026-12-14' } });
    const point = await w.app.call('report.create', { projectId: w.p.id, reportDate: '2026-12-03', weather: 'watch', weatherNote: '' });
    // Règle de l'écran « Références » : `workdayGap` sur le calendrier de l'équipe lu par le serveur.
    const screen = workdayGap(readCalendarOf(w.app.requireSession().db, null, { projectId: w.p.id }).calendar, '2026-11-30', '2026-12-14');
    expect(screen).toBe(9);
    const line = `Échéance : ${w.deliver.ref} — Livrer la recette, du 30/11/2026 au 14/12/2026 (+${screen} jours de travail), référence n° 1`;
    expect((await w.app.call('report.get', { id: point.id })).context?.gaps).toEqual([line]);
    expect(await word(w, point.id, 's07.docx')).toContain(`(+${screen} jours de travail)`);
    // Changer ensuite les jours de l'équipe ou l'échéance ne change pas le rapport du point.
    await w.app.call('workcal.setTeam', { rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] });
    const d2 = await w.app.call('items.get', { id: w.deliver.id });
    await w.app.call('items.update', { id: d2.id, rev: d2.rev, fields: { echeance: '2026-12-31' } });
    expect((await w.app.call('report.get', { id: point.id })).context?.gaps).toEqual([line]);
  }, 60_000);

  it('L3.8-h : point d’ancienne forme (cliché seul) ou sans valeurs figées : « historique incomplet », rien du jour dans ses exports', async () => {
    const w = await world();
    const point = await w.app.call('report.create', { projectId: w.p.id, reportDate: '2026-11-19', weather: 'good', weatherNote: '' });
    const db = w.app.requireSession().db;
    const stored = JSON.parse(db.get<{ snapshot: string }>('SELECT snapshot FROM progress_reports WHERE id = ?', point.id)!.snapshot) as { scope: unknown; items: unknown[] };
    for (const [label, snapshot] of [
      ['sans valeurs figées', { scope: stored.scope, items: stored.items }],
      ['cliché seul', stored.items],
    ] as const) {
      db.run('UPDATE progress_reports SET snapshot = ? WHERE id = ?', JSON.stringify(snapshot), point.id);
      expect((await w.app.call('report.list', { projectId: w.p.id }))[0]?.historyIncomplete, label).toBe(true);
      const got = await w.app.call('report.get', { id: point.id });
      expect(got.frozen, label).toBeNull();
      expect(got.context?.gaps, label).toEqual([HISTORY_INCOMPLETE]);
      const text = await word(w, point.id, `ancien-${label.length}.docx`);
      expect(text, label).toContain('Historique incomplet');
      // Rien du jour : ni le retard, ni la décision, ni le risque actuels.
      for (const t of ['Relancer le fournisseur', 'Choisir l’hébergeur', 'Départ d’un expert', 'Aucun élément en retard']) expect(text, `${label} : ${t}`).not.toContain(t);
      expect(text, label).toContain('à compléter');
      // R5 : le diaporama ne dit pas non plus « Aucun élément en retard. » (tableau des retards « à compléter »).
      const slides = await deck(w, point.id, `ancien-${label.length}.pptx`);
      for (const t of ['Relancer le fournisseur', 'Aucun élément en retard', 'Choisir l’hébergeur']) expect(slides, `${label} : ${t}`).not.toContain(t);
      expect(slides, label).toMatch(/Retards[\s\S]*à compléter/);
    }
  }, 60_000);

  it('rejeu (deux postes simulés) : valeurs figées reçues gardées telles quelles ; opération d’un poste qui ne les gardait pas : historique incomplet', async () => {
    const w = await world();
    const point = await w.app.call('report.create', { projectId: w.p.id, reportDate: '2026-11-19', weather: 'watch', weatherNote: 'Reçu' });
    const row = w.app.requireSession().db.get<{ snapshot: string; baseline_id: string | null }>('SELECT snapshot, baseline_id FROM progress_reports WHERE id = ?', point.id)!;
    const env0 = JSON.parse(row.snapshot) as { scope: string[] | null; items: unknown[]; frozen: unknown };
    // Le poste qui rejoue a d'autres données : le retard est levé, une décision est créée ; rien de cela n'entre au point reçu.
    const late = await w.app.call('items.get', { id: w.late.id });
    await w.app.call('items.transition', { id: late.id, rev: late.rev, to: 'terminee' });
    await w.app.call('items.create', { projectId: w.p.id, typeKey: 'decision', title: 'Seulement sur ce poste' });
    const replay = async (params: Record<string, unknown>) => {
      const id = newId();
      const res = await contexts.get('sync')!.capture.replay({
        id: newId(),
        method: 'report.record',
        params,
        createdIds: [id],
        accountId: null,
        accountName: 'Camille',
        at: new Date().toISOString(),
        source: 'received',
        scopes: [{ kind: 'project', projectId: w.p.id }],
      } as never);
      expect(res).toMatchObject({ ok: true });
      return id;
    };
    const base = { projectId: w.p.id, reportDate: '2026-11-20', weather: 'watch', weatherNote: 'Reçu', snapshot: env0.items, snapshotScope: env0.scope, baselineId: row.baseline_id, budget: null };
    const withFrozen = await replay({ ...base, frozen: env0.frozen });
    const received = await w.app.call('report.get', { id: withFrozen });
    expect(received.frozen).toEqual(env0.frozen);
    expect(received.frozen?.pendingDecisions.map((e) => e.id)).toEqual([w.decision1.id]);
    expect(received.frozen?.overdue.map((e) => e.id)).toEqual([w.late.id]);
    expect(received.historyIncomplete).toBeUndefined();
    const older = await replay({ ...base, reportDate: '2026-11-21' });
    const fromOlder = await w.app.call('report.get', { id: older });
    expect(fromOlder.historyIncomplete).toBe(true);
    expect(fromOlder.frozen).toBeNull();
    expect(await word(w, older, 'ancien-poste.docx')).not.toContain('Seulement sur ce poste');
    // Valeurs figées abîmées : refusées au rejeu (schéma revalidé), rien n'est écrit.
    const count = () => w.app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM progress_reports')!.n;
    const n = count();
    const bad = await contexts.get('sync')!.capture.replay({ id: newId(), method: 'report.record', params: { ...base, frozen: { asOf: 'hier' } }, createdIds: [newId()], accountId: null, accountName: 'Camille', at: new Date().toISOString(), source: 'received', scopes: [{ kind: 'project', projectId: w.p.id }] } as never);
    expect(bad).toMatchObject({ ok: false });
    expect(count()).toBe(n);
  }, 60_000);

  it('accès limité : un compte qui ne lit que les actions n’obtient ni décisions, ni risques, ni écarts d’éléments qu’il ne lit pas ; aucun refus inscrit', async () => {
    const w = await world();
    const { first } = await (async () => ({ first: await w.app.call('report.create', { projectId: w.p.id, reportDate: '2026-11-19', weather: 'watch', weatherNote: '' }) }))();
    const camille = (await w.app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const bob = await w.app.call('access.createAccount', { name: 'Bob' });
    const perms: AccessPermission[] = [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'project', projectId: w.p.id } },
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: w.p.id } },
    ];
    const role = await w.app.call('access.createRole', { name: 'Actions seulement', permissions: perms });
    await w.app.call('access.assign', { accountId: bob.id, roleId: role.id, scope: { kind: 'project', projectId: w.p.id } });
    await w.app.call('access.selectAccount', { accountId: bob.id });
    const denied = () => w.app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;
    const n = denied();
    const got = await w.app.call('report.get', { id: first.id });
    expect(got.frozen?.overdue.map((e) => e.id)).toEqual([w.late.id]);
    expect(got.frozen?.pendingDecisions).toEqual([]);
    expect(got.frozen?.risks ?? []).toEqual([]);
    const all = JSON.stringify(got);
    for (const t of ['Choisir l’hébergeur', 'Départ d’un expert']) expect(all, t).not.toContain(t);
    const text = await word(w, first.id, 'bob.docx');
    for (const t of ['Choisir l’hébergeur', 'Départ d’un expert']) expect(text, t).not.toContain(t);
    expect(text).toContain('Relancer le fournisseur');
    expect(denied()).toBe(n);
    await w.app.call('access.selectAccount', { accountId: camille.id });
  }, 60_000);

  it('R1 : point fait par un auteur qui ne lisait que les actions : pour l’administrateur, décisions, risques et retards restent « à compléter », la mention le dit', async () => {
    const w = await world();
    const camille = (await w.app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const basile = await w.app.call('access.createAccount', { name: 'Basile' });
    const scope = { kind: 'project', projectId: w.p.id } as const;
    const perms: AccessPermission[] = [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope },
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: w.p.id } },
      { grant: { kind: 'capability', method: 'report.create' }, scope },
    ];
    const role = await w.app.call('access.createRole', { name: 'Actions et points', permissions: perms });
    await w.app.call('access.assign', { accountId: basile.id, roleId: role.id, scope });
    await w.app.call('access.selectAccount', { accountId: basile.id });
    const point = await w.app.call('report.create', { projectId: w.p.id, reportDate: '2026-11-19', weather: 'watch', weatherNote: '' });
    await w.app.call('access.selectAccount', { accountId: camille.id });
    // L'administrateur lit tout : il voyait la décision avant la tranche ; le point de Basile ne peut pas dire « aucune ».
    const got = await w.app.call('report.get', { id: point.id });
    expect(got.historyIncomplete).toBeUndefined();
    expect(got.frozen?.incompleteParts).toEqual(expect.arrayContaining(['pendingDecisions', 'risks', 'overdue', 'blocked', 'progress']));
    expect(got.frozen?.incompleteParts).not.toContain('nextAction');
    expect(got.context?.gaps).toContain(AUTHOR_PARTIAL_SCOPE);
    for (const [name, text] of [
      ['Word', await word(w, point.id, 'basile.docx')],
      ['diaporama', await deck(w, point.id, 'basile.pptx')],
    ] as const) {
      for (const t of ['Aucune décision en attente', 'Aucun risque ouvert', 'Aucun élément en retard', 'Aucun élément bloqué']) expect(text, `${name} : ${t}`).not.toContain(t);
      expect(text, name).toContain('à compléter');
      expect(text, name).toContain('ne lisait pas tout le projet');
    }
    // Témoin : un point fait par l'administrateur lui-même n'a aucune partie limitée.
    const own = await w.app.call('report.create', { projectId: w.p.id, reportDate: '2026-11-20', weather: 'watch', weatherNote: '' });
    expect(own.frozen?.incompleteParts).toEqual([]);
    expect(own.context?.gaps ?? []).not.toContain(AUTHOR_PARTIAL_SCOPE);
    expect(await word(w, own.id, 'camille.docx')).toContain('Choisir l’hébergeur');
  }, 60_000);

  it('R4 : retards d’un point comptés en jours de travail de l’équipe (jour fermé compris), dans son Word', async () => {
    const w = await world();
    await w.app.call('workcal.setTeam', { rhythm: null, closed: [{ from: '2026-11-05', to: '2026-11-05', part: 'day' }], worked: [], alsaceMoselle: false, holidaysOff: [] });
    const point = await w.app.call('report.create', { projectId: w.p.id, reportDate: '2026-11-19', weather: 'watch', weatherNote: '' });
    const cal = readCalendarOf(w.app.requireSession().db, null, { projectId: w.p.id }).calendar;
    const n = countWorkdays(cal, '2026-11-03', '2026-11-19');
    expect(n).toBe(11); // 12 jours ouvrés (11 novembre férié), moins le jeudi 5 fermé par l'équipe
    const line = `échéance 02/11/2026, ${n} jours de travail de retard`;
    expect(await word(w, point.id, 'r4.docx')).toContain(line);
  }, 60_000);

  it('panne : point supprimé entre le choix et la préparation : `report.get` le dit introuvable (l’écran ne prend jamais un autre point)', async () => {
    const w = await world();
    const { first, second } = await twoPoints(w);
    await w.app.call('report.remove', { id: first.id });
    await expect(w.app.call('report.get', { id: first.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await w.app.call('report.get', { id: second.id })).id).toBe(second.id);
  }, 60_000);
});
