/**
 * Remarques relevées en écrivant le guide (points G-transverse), côté partie locale : annuler après une corbeille vidée (33), statut d'un
 * projet dit en français (36), Journal des jours de travail (40), exceptions justifiées cherchées dans tout le projet (43).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AuditEvent } from '../../src/core/contracts/api/backup';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import type { Atomic, CallFn } from '../../src/renderer/api/atomic';
import { changeLabel, changeValue } from '../../src/renderer/features/history/journal-labels';
import { isDerogation } from '../../src/renderer/features/projects/history-text';
import { deleteItems, setLabel, undoGesture } from '../../src/renderer/features/projects/tasks/task-gestures';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Remarques' });
});
afterEach(() => env.cleanup());

describe('« Annuler » après un effacement définitif', () => {
  it('l’élément effacé est nommé et laissé de côté ; les autres reviennent', async () => {
    const projectId = (await app.call('projects.create', { name: 'Essai', methodKey: 'builtin.simple' })).id;
    const make = (title: string) => app.call('items.create', { projectId, typeKey: 'action', title });
    const [a, b] = [await make('A'), await make('B')];
    const atomic = (await lotOf<CallFn>(app)) as never as Atomic<CallFn>;
    const gone = await deleteItems(atomic, [a, b]);
    await app.call('trash.purge', { projectId, targets: [{ kind: 'item', id: a.id }] });
    expect(await undoGesture(atomic, gone.undo!)).toMatchObject({ restored: 1, skipped: [{ ref: a.ref, why: 'est supprimé définitivement' }] });
    expect((await app.call('items.get', { id: b.id })).deletedAt ?? null).toBeNull();
  });

  it.each([true, false])('étiquette (posée : %s) : l’élément effacé et celui de la corbeille sont nommés, le dernier est rendu', async (attached) => {
    const projectId = (await app.call('projects.create', { name: 'Essai', methodKey: 'builtin.simple' })).id;
    const make = (title: string) => app.call('items.create', { projectId, typeKey: 'action', title });
    const rows = [await make('A'), await make('B'), await make('C')];
    const [a, b, c] = rows as [(typeof rows)[number], (typeof rows)[number], (typeof rows)[number]];
    const labelId = (await app.call('label.create', { projectId, name: 'Urgent', color: 'bleu' })).labels[0]!.id;
    const ids = rows.map((i) => i.id);
    const atomic = (await lotOf<CallFn>(app)) as never as Atomic<CallFn>;
    if (!attached) await atomic((call) => setLabel(call, projectId, labelId, ids, true));
    await atomic((call) => setLabel(call, projectId, labelId, ids, attached));
    await deleteItems(atomic, [a, b]);
    await app.call('trash.purge', { projectId, targets: [{ kind: 'item', id: a.id }] });
    const undone = await undoGesture(atomic, { kind: 'label', projectId, labelId, rows: rows.map((i) => ({ id: i.id, ref: i.ref })), attached });
    expect(undone).toEqual({ restored: 1, restoredIds: [c.id], skipped: [{ ref: a.ref, why: 'est supprimé définitivement' }, { ref: b.ref, why: 'est dans la corbeille' }] });
    const carriers = (await app.call('label.get', { projectId })).assignments.map((x) => x.itemId);
    expect(carriers.includes(c.id)).toBe(!attached);
  });
});

describe('statut d’un projet dans un refus', () => {
  it('le refus dit « actif », pas le code « active »', async () => {
    const p = await app.call('projects.create', { name: 'Essai', methodKey: 'builtin.simple' });
    await expect(app.call('projects.reopen', { id: p.id, rev: p.rev, reason: 'Reprise des travaux' })).rejects.toMatchObject({ code: 'CONFLICT', message: 'Opération impossible : le projet est actif.' });
  });
});

describe('Journal des jours de travail de l’équipe', () => {
  const day = (d: string) => ({ from: d, to: d, part: 'day' as const });
  const last = () => {
    const row = app.requireSession().db.get<{ changes: string }>("SELECT changes FROM events WHERE action = 'workcal.team_set' ORDER BY seq DESC LIMIT 1")!;
    return { entityKind: 'workcal_team', changes: JSON.parse(row.changes) } as AuditEvent;
  };
  const shown = (ev: AuditEvent) => ev.changes.map((c) => `${changeLabel(ev, c.field, null)} : ${changeValue(ev, c.field, c.before, null)} → ${changeValue(ev, c.field, c.after, null)}`);
  const base = { rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] };

  it('un premier enregistrement sans autre rythme n’annonce pas un changement de rythme ; les dates se lisent JJ/MM/AAAA', async () => {
    await app.call('workcal.setTeam', { ...base, closed: [day('2026-12-24')] });
    expect(shown(last())).toEqual(['Fermetures de l’équipe : Aucun → 24/12/2026']);
  });
  it('un rythme changé se lit en jours, sans accolade ni code', async () => {
    await app.call('workcal.setTeam', { ...base, rhythm: { weeks: [[1, 2, 3, 4].map((d) => ({ day: d, part: 'day' as const }))], anchor: null } });
    const lines = shown(last());
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^Jours de la semaine : .*vendredi → lundi/);
    expect(lines[0]).not.toMatch(/[{}[\]"]|weeks|anchor/);
  });
});

describe('historique d’un projet : exceptions justifiées', () => {
  it('une exception plus ancienne que la page est trouvée, seule', async () => {
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.2.0' }, key: 'org.derog', name: 'Avec exception' });
    const def: MethodDefinition = structuredClone(draft.definition);
    def.workflows.find((w) => w.key === 'decision')!.transitions![0]!.derogable = true;
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    const projectId = (await app.call('projects.create', { name: 'Essai', methodKey: 'org.derog' })).id;
    const d = await app.call('items.create', { projectId, typeKey: 'decision', title: 'Décision urgente' });
    await app.call('items.transition', { id: d.id, rev: d.rev, to: 'prise', derogation: { reason: 'Urgence' } });
    for (let i = 0; i < 8; i++) await app.call('items.create', { projectId, typeKey: 'action', title: `Bruit ${i}` });
    expect((await app.call('history.list', { projectId, limit: 5 })).some((e) => e.entityId === d.id)).toBe(false);
    const found = await app.call('history.list', { projectId, limit: 5, derogations: true });
    expect(found.map((e) => [e.entityId, e.action])).toEqual([[d.id, 'transitioned']]);
  });

  it('les jalons et la clôture passés par exception en font partie, et l’écran les garde', async () => {
    const def: MethodDefinition = structuredClone(phasesMethod);
    Object.assign(def, { key: 'user.derog_jalons', version: '1.0.0', name: 'Jalons avec exception' });
    const exit = { derogable: true, checks: [{ kind: 'min_items', typeKeys: ['livrable'], scope: 'project', min: 1, message: 'Au moins un livrable.' }] };
    for (const p of def.phases) p.exit = { ...p.exit, ...exit } as never;
    def.closure = { ...def.closure, ...exit } as never;
    await app.call('methods.importDefinition', { definition: def });
    const projectId = (await app.call('projects.create', { name: 'Essai', methodKey: def.key })).id;
    const rev = async () => (await app.call('projects.get', { id: projectId })).project.rev;
    for (const p of def.phases) await app.call('phases.decide', { projectId, rev: await rev(), phaseKey: p.key, kind: 'derogation', comment: 'Urgence' });
    await app.call('projects.close', { id: projectId, rev: await rev(), kind: 'derogation', comment: 'Bilan fait.' });
    const found = await app.call('history.list', { projectId, derogations: true });
    expect(found.map((e) => e.action)).toEqual(['closed', ...def.phases.map(() => 'milestone_decided')]);
    expect(found.every(isDerogation)).toBe(true);
    // Une décision ordinaire n'est pas une exception.
    await app.call('projects.reopen', { id: projectId, rev: await rev(), reason: 'Reprise des travaux' });
    expect(await app.call('history.list', { projectId, derogations: true })).toHaveLength(found.length);
  });
});
