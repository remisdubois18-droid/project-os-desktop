/**
 * Suppression définitive et fichiers du projet : ce que l'emprunteur a supprimé pour de bon disparaît aussi chez le prêteur, qui le lit avant ;
 * un projet supprimé pour de bon ici est dit tel, sans accuser son fichier.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { call, relayKit, type RelayKit, type Station } from './f3-montage';
import { forgedCopy, inspectAt, pathIn, projected, setDay, sql, tableOf, takeAt, without } from './f3-retour-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());
const P = (): string => kit.seed.projectId;

/** Mis à la corbeille, puis supprimé pour de bon. */
async function erase(s: Station, id: string): Promise<void> {
  await call(s.app, 'items.delete', { id, rev: (await call(s.app, 'items.get', { id })).rev });
  await call(s.app, 'trash.purge', { projectId: P(), targets: [{ kind: 'item', id }] });
}
async function lend(from: Station, to: Station, day: string): Promise<void> {
  const gift = await call(from.app, 'projectfile.give', { projectId: P(), plain: true, to: to.name, until: '2026-11-14' });
  setDay(kit, day);
  await takeAt(pathIn(kit, gift), to);
}
const intact = (s: Station) => expect(sql(s, 'PRAGMA foreign_key_check')).toEqual([]);
const handBack = async (s: Station): Promise<string> => pathIn(kit, await call(s.app, 'projectfile.handBack', { projectId: P(), plain: true }));

describe('prêt', () => {
  it('l’emprunteur supprime pour de bon : dit avant de reprendre, puis retiré chez le prêteur, fichiers compris', async () => {
    kit = await relayKit();
    const { paul, marie, seed } = kit;
    // Chez le prêteur seulement : un rappel sur l'élément, et un lien venu d'un autre projet.
    await call(paul.app, 'reminder.create', { itemId: seed.items.a2, note: '', when: { kind: 'at', at: '2099-01-01T08:00:00.000Z' } });
    await call(paul.app, 'links.create', { projectId: seed.otherId, fromId: seed.items.other, toId: seed.items.withFile, kind: 'depends_on' });
    const files = sql<{ path: string }>(paul, 'SELECT relative_path AS path FROM card_files WHERE item_id = ?', seed.items.withFile).map((r) => join(paul.directory, ...r.path.split('/')));
    expect(files.filter((f) => existsSync(f))).toHaveLength(1);
    await lend(paul, marie, '2026-11-02');
    for (const id of [seed.items.a2, seed.items.withFile, seed.items.document]) await erase(marie, id);
    const back = await handBack(marie);
    setDay(kit, '2026-11-03');

    const seen = await inspectAt(back, paul);
    expect(seen).toMatchObject({ canApply: true, blockers: [] });
    expect(seen.warnings).toContain('Supprimé pour de bon dans cette copie : « Emballer la cuisine », « Préparer les cartons », « Plan du camion ». Ils disparaîtront aussi d’ici.');
    expect((await takeAt(back, paul)).mode).toBe('updated');
    expect(without(projected(paul, P()), 'events')).toEqual(without(projected(marie, P()), 'events'));
    for (const { data } of sql<{ data: string }>(paul, 'SELECT data FROM events WHERE entity_id = ?', seed.items.a2)) expect(data).toContain('purged');
    expect(files.filter((f) => existsSync(f))).toEqual([]);
    expect(sql(paul, 'SELECT 1 FROM trash_pending_files')).toEqual([]);
    expect(sql(paul, 'SELECT 1 FROM personal_reminders')).toEqual([]);
    expect(sql(paul, 'SELECT 1 FROM links WHERE to_id = ?', seed.items.withFile)).toEqual([]);
    intact(paul);

    // Le prêteur supprime à son tour, puis prête de nouveau : la copie de l'emprunteur suit.
    await erase(paul, seed.items.a1);
    await lend(paul, marie, '2026-11-05');
    expect(sql(marie, 'SELECT 1 FROM items WHERE id = ?', seed.items.a1)).toEqual([]);
    intact(marie);
  });

  it('un contenu effacé que le Journal du fichier n’explique pas est refusé', async () => {
    kit = await relayKit();
    const { paul, marie, seed } = kit;
    await lend(paul, marie, '2026-11-02');
    await erase(marie, seed.items.a2);
    const back = await handBack(marie);
    const events = (body: any) => tableOf(body, 'events');
    const untold = forgedCopy(kit, back, (body) => {
      const t = events(body);
      t.rows = t.rows.filter((r) => r[t.columns.indexOf('action')] !== 'purged');
    });
    /** Le passé d'un élément qui reste, effacé avec un jeton inventé, puis avec celui d'une vraie suppression. */
    const rewritten = (token: (t: ReturnType<typeof events>) => string) =>
      forgedCopy(kit, back, (body) => {
        const t = events(body);
        const [entity, changes, data] = ['entity_id', 'changes', 'data'].map((c) => t.columns.indexOf(c)) as [number, number, number];
        const row = t.rows.find((r) => r[entity] === seed.items.decision)!;
        [row[changes], row[data]] = ['[]', token(t)];
      });
    const invented = rewritten(() => '{"purged":"un jeton que rien n’explique"}');
    const reused = rewritten((t) => t.rows.find((r) => r[t.columns.indexOf('entity_id')] === seed.items.a2)![t.columns.indexOf('data')]);
    const before = kit.state(paul);
    for (const file of [untold, invented, reused]) await expect(inspectAt(file, paul)).rejects.toMatchObject({ details: { reason: 'hostile' } });
    expect(kit.state(paul)).toBe(before);
    expect((await inspectAt(back, paul)).canApply).toBe(true);
  });
});

describe('projet supprimé pour de bon ici', () => {
  it('son fichier est refusé avec la vraie raison ; il s’ouvre ailleurs', async () => {
    kit = await relayKit();
    const { paul, marie } = kit;
    const file = pathIn(kit, await call(paul.app, 'projectfile.deposit', { projectId: P(), plain: true }));
    const { project } = await call(paul.app, 'projects.get', { id: P() });
    await call(paul.app, 'projects.delete', { id: P(), rev: project.rev });
    await call(paul.app, 'trash.purgeProject', { projectId: P(), confirmName: 'Déménagement' });
    const before = kit.state(paul);
    const seen = await inspectAt(file, paul);
    expect(seen).toMatchObject({ canApply: false, blockers: [{ reason: 'erased_here' }] });
    expect(seen.blockers[0].message).toMatch(/^Ce projet a été supprimé pour de bon de cet Espace de travail .* Ouvrez-le depuis un autre Espace de travail\./);
    await expect(takeAt(file, paul, 'je le reprends')).rejects.toMatchObject({ code: 'CONFLICT', details: { reason: 'erased_here' } });
    expect(kit.state(paul)).toBe(before);
    expect((await inspectAt(file, marie)).canApply).toBe(true);
  });
});
