/**
 * F3 étape 6a — la mise à jour dans l'usage : rien n'est retiré ni écrasé à tort (projection), permutation de valeurs uniques,
 * atomicité, second cycle, deux relais successifs, suppression pendant le prêt.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { takeProject } from '../../src/backend/modules/projectfile/take';
import { readProjectFile } from '../../src/backend/modules/projectfile/read';
import { call, relayKit, type RelayKit } from './f3-montage';
import { seedExtras } from './f1a-montage';
import { inspectAt, marieWorks, pathIn, projected, setDay, sql, takeAt, without } from './f3-retour-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());
const P = () => kit.seed.projectId;

/** Lignes d'ici que le fichier ne reprend pas : à retrouver identiques après le retour. */
function localOnly(s = kit.paul): string {
  const db = s.app.requireSession().db;
  const q = (t: string, where: string): unknown[] => db.all(`SELECT * FROM ${t} WHERE ${where}`, P());
  return JSON.stringify({
    batches: q('import_batches', 'project_id = ?'),
    drafts: q('meeting_minutes_drafts', 'meeting_id IN (SELECT id FROM items WHERE project_id = ?)'),
    mail: q('connector_mail_accounts', 'project_id = ?'),
    proposals: q('proposals', 'project_id = ?'),
    foreignLinks: db.all('SELECT * FROM links WHERE project_id <> ? AND (from_id IN (SELECT id FROM items WHERE project_id = ?) OR to_id IN (SELECT id FROM items WHERE project_id = ?))', P(), P(), P()),
    linkEnds: db.all('SELECT * FROM link_ends'),
  });
}

describe('F3 — projection : rien retiré ni écrasé à tort', () => {
  it('lignes propres au poste, texte parlé, citations neutralisées, lien vers un autre projet : intacts, retour accepté', async () => {
    kit = await relayKit();
    await seedExtras(kit.paul.app, kit.seed);
    const before = localOnly();
    expect(before).toContain('taches.csv');
    const { back } = await marieWorks(kit);
    // Pendant le prêt, du côté de l'autre projet : un lien vers un élément du projet prêté (non repris par le fichier).
    await call(kit.paul.app, 'links.create', { projectId: kit.seed.otherId, fromId: kit.seed.items.other, toId: kit.seed.items.decision, kind: 'depends_on' });
    const insp = await inspectAt(pathIn(kit, back), kit.paul);
    expect(insp.blockers).toEqual([]);
    const done = await takeAt(pathIn(kit, back), kit.paul);
    expect(done.mode).toBe('updated');
    const after = localOnly();
    const withoutNewLink = JSON.parse(after);
    // Le lien créé pendant le prêt est resté ; tout le reste est identique.
    expect(withoutNewLink.foreignLinks.length).toBe(JSON.parse(before).foreignLinks.length + 1);
    expect({ ...withoutNewLink, foreignLinks: undefined }).toEqual({ ...JSON.parse(before), foreignLinks: undefined });
    expect(sql(kit.paul, 'SELECT stored_path FROM import_batches')[0].stored_path).not.toBeNull();
    expect(JSON.stringify(sql(kit.paul, 'SELECT source_excerpt FROM proposals'))).toContain('directeur partait en mars');
  });

  it('une version de document supprimée localement (déclencheur retiré) : changed_here, rien d’écrit', async () => {
    kit = await relayKit();
    const { back } = await marieWorks(kit);
    const db = kit.paul.app.requireSession().db;
    const trigger = db.get<{ sql: string }>("SELECT sql FROM sqlite_master WHERE name = 'document_versions_no_delete'")!.sql;
    db.exec('DROP TRIGGER document_versions_no_delete');
    db.run('DELETE FROM document_versions WHERE rowid = (SELECT min(rowid) FROM document_versions)');
    db.exec(trigger);
    const before = kit.state(kit.paul);
    await expect(takeAt(pathIn(kit, back), kit.paul)).rejects.toMatchObject({ details: { reason: 'changed_here' } });
    expect(kit.state(kit.paul)).toBe(before);
  });
});

describe('F3 — permutation de deux valeurs uniques et atomicité', () => {
  const mapping = (id: string, name: string) =>
    `INSERT INTO import_mappings (id, project_id, type_key, name, entries, value_mappings, created_at, created_by, updated_at, updated_by) VALUES ('${id}', '${P()}', 'action', '${name}', '[]', '{}', 'x', 'Paul', 'x', 'Paul')`;
  const A = '0192f000-0000-7000-8000-0000000000a1';
  const B = '0192f000-0000-7000-8000-0000000000b2';

  it('deux libellés échangés par l’autre poste : mis à jour sans violation transitoire', async () => {
    kit = await relayKit();
    const db = kit.paul.app.requireSession().db;
    db.run(mapping(A, 'alpha'));
    db.run(mapping(B, 'beta'));
    const g = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-14' });
    setDay(kit, '2026-11-02');
    await takeAt(pathIn(kit, g), kit.marie);
    const m = kit.marie.app.requireSession().db;
    m.run("UPDATE import_mappings SET name = 'tmp' WHERE id = ?", A);
    m.run("UPDATE import_mappings SET name = 'alpha' WHERE id = ?", B);
    m.run("UPDATE import_mappings SET name = 'beta' WHERE id = ?", A);
    await call(kit.marie.app, 'items.create', { projectId: P(), typeKey: 'action', title: 'Pour avoir un événement' });
    setDay(kit, '2026-11-04');
    const back = await call(kit.marie.app, 'projectfile.handBack', { projectId: P(), plain: true });
    const done = await takeAt(pathIn(kit, back), kit.paul);
    expect(done.update.counts.import_mappings).toMatchObject({ modified: 2 });
    expect(sql(kit.paul, 'SELECT id, name FROM import_mappings ORDER BY id')).toEqual([
      { id: A, name: 'beta' },
      { id: B, name: 'alpha' },
    ]);
  });

  it('échec injecté à la dernière table : rien (ni ligne, ni événement, ni relais fermé)', async () => {
    kit = await relayKit();
    const { back } = await marieWorks(kit);
    const path = pathIn(kit, back);
    const insp = await inspectAt(path, kit.paul);
    const before = kit.state(kit.paul);
    const names: string[] = [];
    await expect(
      takeProject(
        { session: kit.paul.app.requireSession(), modules: kit.paul.app.modules, profile: kit.paul.app.profile(), path, read: await readProjectFile(path), expected: { bodySha256: insp.bodySha256, offerId: insp.relay.offer.relayId, motiveRequired: false } },
        {
          afterTable: (n) => {
            names.push(n);
            if (n === 'projects' || names.length > 6) throw new Error('panne simulée');
          },
        },
      ),
    ).rejects.toThrow();
    expect(names.length).toBeGreaterThan(1);
    expect(kit.state(kit.paul)).toBe(before);
    expect(sql(kit.paul, "SELECT state FROM project_relays WHERE role = 'gave'")[0].state).toBe('open');
    // La même reprise passe ensuite : rien n'a été à moitié fait.
    expect((await takeAt(path, kit.paul)).mode).toBe('updated');
  });
});

describe('F3 — second cycle et deux relais successifs', () => {
  it('second cycle : Paul redonne, Marie reprend la mise à jour, rend de nouveau, Paul reprend', async () => {
    kit = await relayKit();
    const { back } = await marieWorks(kit);
    await takeAt(pathIn(kit, back), kit.paul);
    setDay(kit, '2026-11-05');
    const cur = await call(kit.paul.app, 'items.get', { id: kit.seed.items.decision });
    await call(kit.paul.app, 'items.update', { id: kit.seed.items.decision, rev: cur.rev, title: 'Paul reprend la décision' });
    const again = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-20' });
    const insp = await inspectAt(pathIn(kit, again), kit.marie);
    expect(insp).toMatchObject({ canApply: true, relay: { mode: 'update', motiveRequired: false } });
    const taken = await takeAt(pathIn(kit, again), kit.marie);
    expect(taken).toMatchObject({ mode: 'updated', kind: 'lend' });
    expect(sql(kit.marie, "SELECT state, role FROM project_relays WHERE state = 'open'")).toEqual([{ state: 'open', role: 'holds' }]);
    expect(without(projected(kit.paul, P()), 'events')).toEqual(without(projected(kit.marie, P()), 'events'));
    setDay(kit, '2026-11-06');
    const item = await call(kit.marie.app, 'items.get', { id: kit.seed.items.a1 });
    await call(kit.marie.app, 'items.update', { id: kit.seed.items.a1, rev: item.rev, title: 'Deuxième tour de Marie' });
    const back2 = await call(kit.marie.app, 'projectfile.handBack', { projectId: P(), plain: true });
    expect((await takeAt(pathIn(kit, back2), kit.paul)).mode).toBe('updated');
    expect(without(projected(kit.paul, P()), 'events')).toEqual(without(projected(kit.marie, P()), 'events'));
  });

  it('deux relais successifs : le retour de Marie est jugé contre l’état de sa ligne, refusé si Paul a écrit entre les deux', async () => {
    kit = await relayKit({ lea: true });
    const g1 = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-14' });
    setDay(kit, '2026-11-02');
    await takeAt(pathIn(kit, g1), kit.marie);
    await call(kit.paul.app, 'projectfile.reclaim', { projectId: P(), motive: 'Marie est absente' });
    const cur = await call(kit.paul.app, 'items.get', { id: kit.seed.items.decision });
    await call(kit.paul.app, 'items.update', { id: kit.seed.items.decision, rev: cur.rev, title: 'Paul a repris la main' });
    await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Léa', until: '2026-11-20' });
    const a1 = await call(kit.marie.app, 'items.get', { id: kit.seed.items.a1 });
    await call(kit.marie.app, 'items.update', { id: kit.seed.items.a1, rev: a1.rev, title: 'Travail de Marie' });
    const back = await call(kit.marie.app, 'projectfile.handBack', { projectId: P(), plain: true });
    const before = kit.state(kit.paul);
    await expect(takeAt(pathIn(kit, back), kit.paul)).rejects.toMatchObject({ details: { reason: 'changed_here' } });
    expect(kit.state(kit.paul)).toBe(before);
  });

  it('sans modification de Paul entre les deux, le retour est accepté et le relais donné à Léa se ferme « superseded »', async () => {
    kit = await relayKit({ lea: true });
    const g1 = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-14' });
    setDay(kit, '2026-11-02');
    await takeAt(pathIn(kit, g1), kit.marie);
    await call(kit.paul.app, 'projectfile.reclaim', { projectId: P(), motive: 'Marie est absente' });
    await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Léa', until: '2026-11-20' });
    const a1 = await call(kit.marie.app, 'items.get', { id: kit.seed.items.a1 });
    await call(kit.marie.app, 'items.update', { id: kit.seed.items.a1, rev: a1.rev, title: 'Travail de Marie' });
    const back = await call(kit.marie.app, 'projectfile.handBack', { projectId: P(), plain: true });
    expect((await takeAt(pathIn(kit, back), kit.paul)).mode).toBe('updated');
    const lines = sql(kit.paul, "SELECT role, state, closed_reason FROM project_relays WHERE role = 'gave' ORDER BY rowid");
    expect(lines.map((l: any) => l.closed_reason)).toEqual(['reclaimed', 'superseded']);
  });

  it('suppression puis restauration du projet pendant le prêt : le retour est refusé (le projet a changé ici), rien d’écrit', async () => {
    kit = await relayKit();
    const { back } = await marieWorks(kit);
    const row = (await call(kit.paul.app, 'projects.get', { id: P() })).project;
    const del = await call(kit.paul.app, 'projects.delete', { id: P(), rev: row.rev });
    // Supprimé : refusé « dans la corbeille ».
    await expect(takeAt(pathIn(kit, back), kit.paul)).rejects.toMatchObject({ details: { reason: 'in_trash' } });
    await call(kit.paul.app, 'projects.restore', { id: P(), rev: del.rev });
    const before = kit.state(kit.paul);
    await expect(takeAt(pathIn(kit, back), kit.paul)).rejects.toMatchObject({ details: { reason: 'changed_here' } });
    expect(kit.state(kit.paul)).toBe(before);
  });
});
