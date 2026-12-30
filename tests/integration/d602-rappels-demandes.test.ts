/** D-602 : rappels posés par la personne, sur l'API réelle (échéance suivie, report, signal, corbeille, effacement, Journal). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { localInstant } from '../../src/core/reminders/personal';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function monde() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const p = await app.call('projects.create', { name: 'Refonte', code: 'REF', methodKey: 'builtin.simple' });
  const item = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Relire le devis', fields: { echeance: '2099-05-10' } });
  const sans = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Sans date' });
  return { app, p, item, sans };
}
const past = { kind: 'at', at: '2020-01-01T08:00:00.000Z' } as const;
const future = { kind: 'at', at: '2099-01-01T08:00:00.000Z' } as const;

describe('D-602 — rappels posés', () => {
  it('posé, lu du plus proche au plus lointain, avec son élément ; rien n’est écrit au Journal ni sur l’élément', async () => {
    const { app, item } = await monde();
    const events = () => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
    const before = events();
    await app.call('reminder.create', { itemId: item.id, when: future, note: '  Appeler avant  ' });
    await app.call('reminder.create', { itemId: null, when: past, note: 'Commander du papier' });
    const list = await app.call('reminder.list');
    expect(list.map((r) => [r.note, r.title, r.projectCode ?? null])).toEqual([['Commander du papier', null, null], ['Appeler avant', 'Relire le devis', 'REF']]);
    expect(await app.call('reminder.list', { itemId: item.id })).toHaveLength(1);
    expect(events()).toBe(before);
    expect((await app.call('items.get', { id: item.id })).rev).toBe(item.rev);
  });

  it('lié à l’échéance : il la suit, attend si elle est retirée, et se signale de nouveau si elle bouge', async () => {
    const { app, item, sans } = await monde();
    const eve = { kind: 'due', daysBefore: 1, time: '09:00' } as const;
    const r = await app.call('reminder.create', { itemId: item.id, when: eve });
    expect(r.at).toBe(localInstant('2099-05-09', '09:00'));
    const move = async (echeance: string | null) => {
      const cur = await app.call('items.get', { id: item.id });
      await app.call('items.update', { id: item.id, rev: cur.rev, fields: { echeance } });
      return (await app.call('reminder.list'))[0]!;
    };
    expect((await move('2020-05-10')).at).toBe(localInstant('2020-05-09', '09:00'));
    expect(await app.call('reminder.markNotified', { ids: [r.id] })).toEqual({ marked: 1 });
    expect((await app.call('reminder.list'))[0]!.notified).toBe(true);
    expect((await move('2020-05-12')).notified).toBe(false);
    expect(await move(null)).toMatchObject({ at: null, notified: false });
    await expect(app.call('reminder.create', { itemId: sans.id, when: eve })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('reminder.create', { itemId: null, note: 'x', when: eve })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('site à déployer : la veille de la prochaine étape à faire, même sans date finale ; étape faite, il passe à la suivante (D-1229)', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    const methodKey = 'pret.deploiement';
    await app.call('methods.importDefinition', { definition: METHOD_LIBRARY.filter((m) => m.definition.key === methodKey).at(-1)!.definition });
    const p = await app.call('projects.create', { name: 'Sites', methodKey });
    const site = await app.call('items.create', { projectId: p.id, typeKey: 'site_a_deployer', title: 'Site A', fields: { preparation_prevu: '2099-05-10', installation_prevu: '2099-05-20' } });
    const r = await app.call('reminder.create', { itemId: site.id, when: { kind: 'due', daysBefore: 1, time: '09:00' } });
    expect(r.at).toBe(localInstant('2099-05-09', '09:00'));
    await app.call('items.update', { id: site.id, rev: site.rev, fields: { preparation_fait: '2026-12-01' } });
    expect((await app.call('reminder.list'))[0]!.at).toBe(localInstant('2099-05-19', '09:00'));
  });

  it('plus tard : signalé de nouveau ; un rappel à venir n’est jamais marqué ; révision ancienne refusée', async () => {
    const { app, item } = await monde();
    const r = await app.call('reminder.create', { itemId: item.id, when: past });
    await app.call('reminder.markNotified', { ids: [r.id] });
    const later = await app.call('reminder.update', { id: r.id, rev: r.rev, when: future });
    expect(later).toMatchObject({ notified: false, at: future.at, rev: 2 });
    expect(await app.call('reminder.markNotified', { ids: [r.id] })).toEqual({ marked: 0 });
    await expect(app.call('reminder.update', { id: r.id, rev: 1, note: 'x' })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('reminder.remove', { id: r.id, rev: 1 })).rejects.toMatchObject({ code: 'CONFLICT' });
    await app.call('reminder.remove', { id: r.id, rev: 2 });
    expect(await app.call('reminder.list')).toEqual([]);
  });

  it('« Annuler » remet le rappel tel qu’il était : déjà signalé, ou en attente d’une échéance retirée', async () => {
    const { app, item } = await monde();
    const undo = async (id: string) => {
      const r = (await app.call('reminder.list')).find((x) => x.id === id)!;
      await app.call('reminder.remove', { id, rev: r.rev });
      const back = await app.call('reminder.restore', { itemId: r.itemId, note: r.note, when: r.when, notified: r.notified });
      expect({ ...back, id, rev: r.rev }).toEqual(r);
      return back;
    };
    const told = await app.call('reminder.create', { itemId: item.id, when: past, note: 'Vu' });
    await app.call('reminder.markNotified', { ids: [told.id] });
    expect((await undo(told.id)).notified).toBe(true);
    const eve = await app.call('reminder.create', { itemId: item.id, when: { kind: 'due', daysBefore: 1, time: '09:00' } });
    await app.call('items.update', { id: item.id, rev: item.rev, fields: { echeance: null } });
    expect(await undo(eve.id)).toMatchObject({ at: null, waiting: 'no-due' });
  });

  it('élément terminé ou projet clôturé : le rappel d’échéance attend, le moment choisi sonne', async () => {
    const { app, p, item } = await monde();
    await app.call('reminder.create', { itemId: item.id, when: { kind: 'due', daysBefore: 1, time: '09:00' } });
    await app.call('reminder.create', { itemId: item.id, when: future });
    const waiting = async () => (await app.call('reminder.list')).map((r) => r.waiting ?? null);
    const { db } = app.requireSession();
    expect(await waiting()).toEqual([null, null]);
    let cur = await app.call('items.get', { id: item.id });
    for (const to of ['en_cours', 'terminee']) cur = await app.call('items.transition', { id: item.id, rev: cur.rev, to });
    expect(await waiting()).toEqual([null, 'done']);
    db.run("UPDATE projects SET status = 'closed' WHERE id = ?", p.id);
    expect(await waiting()).toEqual([null, 'project']);
  });

  it('élément annulé : le rappel d’échéance attend aussi, et le dit', async () => {
    const { app, item } = await monde();
    const r = await app.call('reminder.create', { itemId: item.id, when: { kind: 'due', daysBefore: 1, time: '09:00' } });
    const s = app.requireSession();
    // Aucun statut de la Méthode simple n'est annulé : « Terminée » le devient pour cet essai.
    const p = await app.call('projects.get', { id: item.projectId });
    const def = structuredClone(p.method.definition);
    for (const w of def.workflows) for (const st of w.states) if (st.key === 'terminee') st.category = 'cancelled';
    vi.spyOn(s.methods, 'definition').mockReturnValue(def);
    s.db.run("UPDATE items SET state = 'terminee' WHERE id = ?", item.id);
    expect(await app.call('reminder.list')).toMatchObject([{ id: r.id, at: null, waiting: 'cancelled' }]);
    vi.restoreAllMocks();
  });

  it('signalé une seule fois, même si le poste change de fuseau', async () => {
    const { app, item } = await monde();
    await app.call('items.update', { id: item.id, rev: item.rev, fields: { echeance: '2020-05-10' } });
    const r = await app.call('reminder.create', { itemId: item.id, when: { kind: 'due', daysBefore: 1, time: '09:00' } });
    await app.call('reminder.markNotified', { ids: [r.id] });
    const zone = process.env.TZ;
    try {
      process.env.TZ = 'America/New_York';
      const there = (await app.call('reminder.list'))[0]!;
      process.env.TZ = 'Europe/Paris';
      const here = (await app.call('reminder.list'))[0]!;
      expect(there.at).not.toBe(here.at);
      expect([there.notified, here.notified]).toEqual([true, true]);
    } finally {
      if (zone === undefined) delete process.env.TZ;
      else process.env.TZ = zone;
    }
  });

  it('refus : note vide sans élément, élément inconnu, moment illisible', async () => {
    const { app } = await monde();
    await expect(app.call('reminder.create', { itemId: null, note: '  ', when: future })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('reminder.create', { itemId: 'absent', when: future })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(app.call('reminder.create', { itemId: null, note: 'x', when: { kind: 'at', at: 'demain' } })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('export anonymisé : ni la note d’un rappel, ni la personne d’une recherche enregistrée (D-600)', async () => {
    const { app, item } = await monde();
    await app.call('reminder.create', { itemId: item.id, when: future, note: 'Appeler Zébulon Quintard' });
    const searches = [{ id: '0190a0a0-0000-7000-8000-000000000001', name: 'Suivi', query: '', person: { kind: 'named', name: 'Yolande Brix' }, sort: 'due' }];
    await app.call('ui.setPreferences', { scope: 'searches', data: { format: 'project-os/ui-searches', version: 1, searches } } as never);
    const read = async (name: string, more: object) => {
      const destination = join(env.root, name);
      await app.call('backup.exportData', { destination, plain: true, ...more } as never);
      return readFileSync(destination, 'utf8');
    };
    const anonymous = await read('anonyme.json', { privacy: { anonymizeOthers: true } });
    expect(anonymous).toContain('personal_reminders');
    for (const word of ['Quintard', 'Brix']) expect(anonymous).not.toContain(word);
    expect(await read('clair.json', {})).toContain('Quintard');
  });

  it('élément en corbeille : rappel caché, rendu avec lui ; supprimé pour de bon : rappel effacé', async () => {
    const { app, p, item } = await monde();
    await app.call('reminder.create', { itemId: item.id, when: future });
    await app.call('items.delete', { id: item.id, rev: item.rev });
    expect(await app.call('reminder.list')).toEqual([]);
    const trashed = await app.call('items.get', { id: item.id });
    await app.call('items.restore', { id: item.id, rev: trashed.rev });
    expect(await app.call('reminder.list')).toHaveLength(1);
    const back = await app.call('items.get', { id: item.id });
    await app.call('items.delete', { id: item.id, rev: back.rev });
    await app.call('trash.purge', { projectId: p.id, targets: [{ kind: 'item', id: item.id }] });
    expect(app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM personal_reminders')!.n).toBe(0);
  });
});
