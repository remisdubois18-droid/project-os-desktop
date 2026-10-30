/**
 * F3 étape 6b — « pendant votre absence », migration de méthode qui voyage, trois postes (deux dons du même projet), PC restauré,
 * dossier restauré avec d'anciens fichiers.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { call, relayKit, type RelayKit } from './f3-montage';
import { inspectAt, marieWorks, pathIn, setDay, sql, takeAt } from './f3-retour-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());
const P = () => kit.seed.projectId;

describe('F3 — la synthèse « pendant votre absence »', () => {
  it('par jour et par personne, la reprise de Marie comptée à part, aucun texte saisi', async () => {
    kit = await relayKit();
    const { back } = await marieWorks(kit);
    const insp = await inspectAt(pathIn(kit, back), kit.paul);
    const a = insp.relay.update.absence;
    expect(a.days.map((d: any) => d.day)).toEqual(['2026-11-02']);
    const marie = a.days[0].people.find((p: any) => p.name === 'Marie');
    expect(marie.counts.modified).toBeGreaterThanOrEqual(3);
    expect(marie.counts.comment).toBe(1);
    expect(a.traces).toEqual([expect.objectContaining({ kind: 'received', personName: 'Marie', day: '2026-11-02', motive: null })]);
    expect(a.total).toBe(a.days[0].people.reduce((n: number, p: any) => n + Object.values<number>(p.counts).reduce((x, y) => x + y, 0), 0));
    const text = JSON.stringify(a);
    for (const secret of ['Commentaire de Marie', 'Décision de Marie', 'Nouvelle étiquette', 'Document de Marie']) expect(text).not.toContain(secret);
    // Idempotente : l'aperçu répété rend la même synthèse, et ne change rien.
    const before = kit.state(kit.paul);
    expect((await inspectAt(pathIn(kit, back), kit.paul)).relay.update.absence).toEqual(a);
    expect(kit.state(kit.paul)).toBe(before);
  });

  it('une reprise sans accord figure dans la synthèse avec son motif, comptée à part', async () => {
    kit = await relayKit({ lea: true });
    const g = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-14' });
    setDay(kit, '2026-11-02');
    await takeAt(pathIn(kit, g), kit.marie);
    // Léa reprend sans accord le fichier ordinaire de Marie.
    const saved = await call(kit.marie.app, 'projectfile.deposit', { projectId: P(), plain: true });
    await takeAt(pathIn(kit, saved), kit.lea!, 'Marie est en congé');
    setDay(kit, '2026-11-04');
    const back = await call(kit.lea!.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Paul', until: null });
    const insp = await inspectAt(pathIn(kit, back), kit.paul);
    expect(insp.relay.mode).toBe('update');
    expect(insp.relay.update.absence.traces.map((t: any) => [t.kind, t.personName, t.motive])).toEqual(expect.arrayContaining([['taken_over', 'Léa', 'Marie est en congé']]));
  });
});

describe('F3 — une migration de méthode faite par Marie voyage et se reprend', () => {
  it('le projet de Paul passe à la nouvelle version, la ligne de migration arrive, le retour arrière reste possible', async () => {
    kit = await relayKit();
    const p = await call(kit.paul.app, 'projects.create', { name: 'Migrable', code: 'MGR', methodKey: 'builtin.simple', methodVersion: '1.3.0' });
    await call(kit.paul.app, 'items.create', { projectId: p.id, typeKey: 'action', title: 'Avant' });
    const g = await call(kit.paul.app, 'projectfile.give', { projectId: p.id, plain: true, to: 'Marie', until: '2026-11-14' });
    setDay(kit, '2026-11-02');
    await takeAt(pathIn(kit, g), kit.marie);
    const row = (await call(kit.marie.app, 'projects.get', { id: p.id })).project;
    await call(kit.marie.app, 'projects.migrate', { id: p.id, rev: row.rev, toVersion: '1.6.0' });
    setDay(kit, '2026-11-04');
    const back = await call(kit.marie.app, 'projectfile.handBack', { projectId: p.id, plain: true });
    expect(sql(kit.paul, 'SELECT method_version FROM projects WHERE id = ?', p.id)[0].method_version).toBe('1.3.0');
    const done = await takeAt(pathIn(kit, back), kit.paul);
    expect(done.mode).toBe('updated');
    expect(sql(kit.paul, 'SELECT method_version FROM projects WHERE id = ?', p.id)[0].method_version).toBe('1.6.0');
    expect(sql(kit.paul, 'SELECT count(*) AS n FROM project_migrations WHERE project_id = ?', p.id)[0].n).toBe(1);
    // Relevé (vii) « après une mise à jour » : la migration reprise est la dernière chose de l'historique partagé, la trace de mise à jour ne compte pas.
    const mig = (await call(kit.paul.app, 'projects.migrations', { id: p.id })).map((m: any) => m.revertible);
    const marieMig = (await call(kit.marie.app, 'projects.migrations', { id: p.id })).map((m: any) => m.revertible);
    expect(mig).toEqual([true]);
    // Chez Marie, rendre est un événement propre au poste que `revertible` compte : impossible après le rendu (limite assumée, comme après un don).
    expect(marieMig).toEqual([false]);
  });
});

describe('F3 — trois postes, sauvegarde et dossier restaurés', () => {
  it('deux dons du même projet à deux personnes : le second retour est refusé, les deux fichiers restent', async () => {
    kit = await relayKit({ lea: true });
    const g1 = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-14' });
    await call(kit.paul.app, 'projectfile.reclaim', { projectId: P(), motive: 'Je le donne à Léa' });
    const g2 = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Léa', until: '2026-11-14' });
    setDay(kit, '2026-11-02');
    await takeAt(pathIn(kit, g1), kit.marie);
    await takeAt(pathIn(kit, g2), kit.lea!);
    for (const [s, title] of [[kit.marie, 'Marie'], [kit.lea!, 'Léa']] as const) {
      const a1 = await call(s.app, 'items.get', { id: kit.seed.items.a1 });
      await call(s.app, 'items.update', { id: kit.seed.items.a1, rev: a1.rev, title: `Travail de ${title}` });
    }
    setDay(kit, '2026-11-04');
    const r1 = await call(kit.marie.app, 'projectfile.handBack', { projectId: P(), plain: true });
    const r2 = await call(kit.lea!.app, 'projectfile.handBack', { projectId: P(), plain: true });
    const filesBefore = kit.files();
    expect((await takeAt(pathIn(kit, r1), kit.paul)).mode).toBe('updated');
    const before = kit.state(kit.paul);
    await expect(takeAt(pathIn(kit, r2), kit.paul)).rejects.toMatchObject({ details: { reason: 'changed_here' } });
    expect(kit.state(kit.paul)).toBe(before);
    expect(kit.files()).toEqual(filesBefore);
  });

  it('PC restauré : sauvegarde avant le don, retour de l’autre ensuite — refus sans écrasement', async () => {
    kit = await relayKit();
    const archive = join(kit.env.root, 'avant-don.zip');
    await kit.paul.app.call('backup.create', { destination: archive });
    const { back } = await marieWorks(kit);
    const restored = join(kit.env.root, 'restauration');
    await kit.paul.app.call('backup.restore', { path: archive, directory: restored });
    await kit.paul.app.call('workspace.close');
    await kit.paul.app.call('workspace.open', { directory: restored });
    expect(sql(kit.paul, 'SELECT count(*) AS n FROM project_relays')[0].n).toBe(0);
    const before = kit.state(kit.paul);
    await expect(takeAt(pathIn(kit, back), kit.paul, 'je reprends le retour de Marie')).rejects.toMatchObject({ details: { reason: 'update_unknown' } });
    expect(kit.state(kit.paul)).toBe(before);
  }, 120_000);

  it('dossier restauré avec d’anciens fichiers : le vieux don de Paul n’écrase rien (refus, rien d’écrit)', async () => {
    kit = await relayKit();
    const { gift, back } = await marieWorks(kit);
    await takeAt(pathIn(kit, back), kit.paul);
    const before = kit.state(kit.paul);
    const insp = await inspectAt(pathIn(kit, gift), kit.paul);
    expect(insp.canApply).toBe(false);
    await expect(takeAt(pathIn(kit, gift), kit.paul, 'ancien fichier')).rejects.toMatchObject({ details: { reason: expect.stringMatching(/changed_here|history_older|already_taken/) } });
    expect(kit.state(kit.paul)).toBe(before);
  });
});
