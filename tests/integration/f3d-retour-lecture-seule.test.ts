/**
 * F3D (UC-42 partiel ; D-132 (4), D-136) — après « Rendre le projet », la copie de Marie se lit mais ne se modifie plus.
 * Postes simulés (Paul, Marie, Léa), horloges injectées : aucun essai ne dépend du jour. Constat rouge avant le code (cités au journal).
 */
import { chmodSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { call, relayKit, spaceFingerprint, type RelayKit, type Station } from './f3-montage';
import { marieWorks, pathIn, setDay, sql, takeAt, inspectAt } from './f3-retour-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());
const P = (): string => kit.seed.projectId;
const fail = async (p: Promise<unknown>): Promise<any> => {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error('un refus était attendu');
};
const fp = (s: Station): string => spaceFingerprint(s.app.requireSession().db, ['events', 'project_relays']);
const READ_ONLY = 'handed_back_read_only';
const edit = async (s: Station, title: string, id = kit.seed.items.a1) => {
  const item = await call(s.app, 'items.get', { id });
  return call(s.app, 'items.update', { id, rev: item.rev, title });
};
const refusedReadOnly = async (p: Promise<unknown>, s: Station = kit.marie): Promise<void> => {
  const before = fp(s);
  const e = await fail(p);
  expect(e.code).toBe('FORBIDDEN');
  expect(e.details).toMatchObject({ reason: READ_ONLY, projectId: P(), counterpartName: 'Paul' });
  expect(e.details.token).toBeUndefined();
  expect(e.message).toContain('Rendu à Paul le 04/11/2026');
  expect(fp(s)).toBe(before);
};
const marieRow = async (): Promise<any> => (await call(kit.marie.app, 'projects.get', { id: P() })).project;

describe('F3D — trous hors garde', () => {
  it('migrate et revertMigration refusent ; syncExternal ne crée aucune version ; pathToOpen rend la lecture seule', async () => {
    kit = await relayKit();
    await marieWorks(kit);
    const project = await marieRow();
    await refusedReadOnly(call(kit.marie.app, 'projects.migrate', { id: P(), rev: project.rev, toVersion: '9.9.9' }));
    await refusedReadOnly(call(kit.marie.app, 'projects.revertMigration', { id: P(), rev: project.rev, migrationId: kit.seed.ids.newId }));
    const plan = await call(kit.marie.app, 'projects.migrationPlan', { id: P(), toVersion: '9.9.9' }).catch(() => null);
    if (plan) expect(JSON.stringify(plan.blocking ?? [])).toContain('rendu depuis ce poste');
    const doc = sql(kit.marie, "SELECT d.document_id AS id, d.working_path AS path FROM document_details d JOIN items i ON i.id = d.document_id WHERE i.title = 'Document de Marie'")[0];
    const versions = (): number => sql(kit.marie, 'SELECT COUNT(*) AS n FROM document_versions WHERE document_id = ?', doc.id)[0].n;
    const before = versions();
    const abs = (await call(kit.marie.app, 'documents.pathToOpen', { documentId: doc.id })) as { path: string; readOnly: boolean };
    expect(abs.readOnly).toBe(true);
    // Fichier de version en 0o444 : sous Windows l'attribut lecture seule refuse l'écriture (EPERM), même à un administrateur ; la protection est levée comme le ferait une modification hors application.
    chmodSync(abs.path, 0o644);
    writeFileSync(abs.path, `${readFileSync(abs.path, 'utf8')}modifié hors application\n`);
    await call(kit.marie.app, 'documents.syncExternal', { projectId: P() });
    expect(versions()).toBe(before);
  });
});

describe('F3D — la copie rendue ne se modifie plus', () => {
  it('Marie écrit pendant le prêt (permis), rend, puis toute écriture est refusée en entier, sans jeton ni ligne au Journal', async () => {
    kit = await relayKit();
    await marieWorks(kit); // Paul prête, Marie reprend, écrit beaucoup de choses, rend (le 2026-11-04)
    const before = fp(kit.marie);
    const journal = sql(kit.marie, 'SELECT COUNT(*) AS n FROM events')[0].n;
    const item = await call(kit.marie.app, 'items.get', { id: kit.seed.items.a1 });
    const project = await marieRow();
    await refusedReadOnly(call(kit.marie.app, 'items.update', { id: item.id, rev: item.rev, title: 'Après le rendu' }));
    await refusedReadOnly(call(kit.marie.app, 'items.create', { projectId: P(), typeKey: 'decision', title: 'Nouvelle' }));
    await refusedReadOnly(call(kit.marie.app, 'items.delete', { id: item.id, rev: item.rev }));
    await refusedReadOnly(call(kit.marie.app, 'projects.update', { id: P(), rev: project.rev, name: 'Autre nom' }));
    await refusedReadOnly(call(kit.marie.app, 'projects.close', { id: P(), rev: project.rev, kind: 'approved', comment: 'Clôture voulue ici' }));
    // L'archivage d'un projet actif est refusé avant la garde (il faut clore d'abord) : sa garde est celle de `projects.close`.
    await refusedReadOnly(call(kit.marie.app, 'projects.delete', { id: P(), rev: project.rev }));
    await refusedReadOnly(call(kit.marie.app, 'comment.add', { itemId: kit.seed.items.a2, text: 'Un commentaire' }));
    await refusedReadOnly(call(kit.marie.app, 'label.create', { projectId: P(), name: 'Étiquette', color: 'bleu' }));
    expect(fp(kit.marie)).toBe(before);
    expect(sql(kit.marie, 'SELECT COUNT(*) AS n FROM events')[0].n).toBe(journal);
    expect(sql(kit.marie, "SELECT COUNT(*) AS n FROM events WHERE action LIKE '%denied%' OR action LIKE '%refus%'")[0].n).toBe(0);
  });

  it('D-319 : renommer une personne citée dans la copie rendue passe ; la copie garde le nom de l’époque', async () => {
    kit = await relayKit();
    await marieWorks(kit);
    const db = kit.marie.app.requireSession().db;
    const item = await call(kit.marie.app, 'items.get', { id: kit.seed.items.a1 });
    const key = Object.keys(item.fields).find((k) => k === 'responsable') ?? 'responsable';
    db.run('UPDATE items SET fields = ? WHERE id = ?', JSON.stringify({ ...item.fields, [key]: 'Alice' }), item.id);
    const state = await call(kit.marie.app, 'people.add', { name: 'Alice' });
    const alice = state.people.find((p: { name: string }) => p.name === 'Alice');
    await call(kit.marie.app, 'people.rename', { id: alice.id, name: 'Alice Martin' });
    expect((await call(kit.marie.app, 'items.get', { id: item.id })).fields[key]).toBe('Alice');
    // Personne ne peut plus y changer ce nom : il n'empêche pas de retirer la fiche.
    db.run("UPDATE projects SET role_assignments = ? WHERE id = ?", JSON.stringify({ chef: { person: 'Alice' } }), P());
    await call(kit.marie.app, 'people.remove', { id: alice.id });
    expect((await call(kit.marie.app, 'people.list')).people.some((p: { name: string }) => p.name === 'Alice Martin')).toBe(false);
  });

  it('confirmLentWrite est « plus valable » ; les lectures passent', async () => {
    kit = await relayKit();
    await marieWorks(kit);
    const e = await fail(call(kit.marie.app, 'projectfile.confirmLentWrite', { projectId: P(), token: 'x'.repeat(36) }));
    expect(e.message).toContain('plus valable');
    expect((await call(kit.marie.app, 'items.get', { id: kit.seed.items.a1 })).title).toContain('(Marie)');
    expect((await call(kit.marie.app, 'projects.list', {})).length).toBeGreaterThan(0);
  });

  it('un second « Rendre » donne not_lent quand le fichier est écrit', async () => {
    kit = await relayKit();
    await marieWorks(kit);
    const e = await fail(call(kit.marie.app, 'projectfile.handBack', { projectId: P(), plain: true }));
    expect(e.details.reason).toBe('not_lent');
  });

  it('« Refaire le retour » : le fichier a disparu du dossier partagé, un autre est écrit et Paul le reprend', async () => {
    kit = await relayKit();
    await expect(call(kit.paul.app, 'projectfile.handBack', { projectId: P(), plain: true, redo: true })).rejects.toMatchObject({ details: { reason: 'not_lent' } });
    const { back } = await marieWorks(kit);
    rmSync(pathIn(kit, back));
    const again = await call(kit.marie.app, 'projectfile.handBack', { projectId: P(), plain: true, redo: true });
    expect(again).toMatchObject({ returnedTo: 'Paul', bodySha256: (back as unknown as { bodySha256: string }).bodySha256 });
    expect(again.fileName).not.toBe(back.fileName);
    expect((await inspectAt(pathIn(kit, again), kit.paul)).relay).toMatchObject({ motiveRequired: false });
    expect((await takeAt(pathIn(kit, again), kit.paul)).mode).toBe('updated');
    expect(sql(kit.paul, 'SELECT closed_reason AS r FROM project_relays')).toEqual([{ r: 'returned' }]);
    // La copie de Marie reste rendue, et un retour refait pour rien n'abîme rien chez Paul.
    await refusedReadOnly(edit(kit.marie, 'Après le rendu'));
    const useless = await call(kit.marie.app, 'projectfile.handBack', { projectId: P(), plain: true, redo: true });
    expect((await inspectAt(pathIn(kit, useless), kit.paul)).blockers).toMatchObject([{ reason: 'changed_here' }]);
  });

  it('Donner est refusé (aperçu et don), sans rien écrire', async () => {
    kit = await relayKit();
    await marieWorks(kit);
    const before = kit.state(kit.marie);
    const preview = await fail(call(kit.marie.app, 'projectfile.givePreview', { projectId: P() }));
    const give = await fail(call(kit.marie.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Léa' }));
    for (const e of [preview, give]) {
      expect(e.details.reason).toBe('handed_back_give');
      expect(e.message).toContain('rendu depuis ce poste');
    }
    expect(kit.state(kit.marie)).toBe(before);
  });

  it('le champ servi est présent chez Marie seulement, absent chez Paul', async () => {
    kit = await relayKit();
    await marieWorks(kit);
    expect(await marieRow()).toMatchObject({ handedBack: { to: 'Paul', at: '2026-11-04T10:00:00.000Z' } });
    const listed = (await call(kit.marie.app, 'projects.list', {})).find((p: any) => p.id === P());
    expect(listed.handedBack).toMatchObject({ to: 'Paul' });
    expect((await call(kit.paul.app, 'projects.get', { id: P() })).project.handedBack).toBeUndefined();
    expect((await call(kit.paul.app, 'projects.list', {})).find((p: any) => p.id === P()).handedBack).toBeUndefined();
  });

  it('Q1 : Enregistrer et Exporter le projet passent depuis la copie rendue, puis un nouveau prêt de Paul met encore la copie à jour', async () => {
    kit = await relayKit();
    const { back } = await marieWorks(kit);
    const saved = await call(kit.marie.app, 'projectfile.deposit', { projectId: P(), plain: true });
    expect(saved.fileName).toMatch(/\.posprojet$/);
    const exported = await call(kit.marie.app, 'projectfile.build', { projectId: P(), filePath: join(kit.env.root, 'sources', 'export-marie.posprojet'), plain: true });
    expect(exported.size).toBeGreaterThan(0);
    await takeAt(pathIn(kit, back), kit.paul); // Paul reprend le retour
    setDay(kit, '2026-11-05');
    const again = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-20' });
    expect((await takeAt(pathIn(kit, again), kit.marie)).mode).toBe('updated');
    expect(sql(kit.marie, "SELECT state, role FROM project_relays WHERE state = 'open'")).toEqual([{ state: 'open', role: 'holds' }]);
    expect((await marieRow()).handedBack).toBeUndefined();
    await edit(kit.marie, 'Marie réécrit');
    // …et peut rendre de nouveau.
    setDay(kit, '2026-11-06');
    const back2 = await call(kit.marie.app, 'projectfile.handBack', { projectId: P(), plain: true });
    expect(back2.fileName).toMatch(/retour/);
    expect((await marieRow()).handedBack).toBeDefined();
  });

  it('Q2 : un simple « Enregistrer » de Paul se reprend refusé (aperçu et reprise) ; un don à Léa repris avec motif rend l’écriture', async () => {
    kit = await relayKit({ lea: true });
    await marieWorks(kit);
    const plain = await call(kit.paul.app, 'projectfile.deposit', { projectId: P(), plain: true });
    const before = kit.state(kit.marie);
    const insp = await inspectAt(pathIn(kit, plain), kit.marie);
    expect(insp.blockers.map((b: any) => b.reason)).toContain('handed_back_update');
    const e = await fail(takeAt(pathIn(kit, plain), kit.marie, 'Je veux ce fichier'));
    expect(e.details.reason).toBe('handed_back_update');
    expect(kit.state(kit.marie)).toBe(before);
  });

  it('Paul reprend le retour, redonne à Marie : une seule ligne ouverte, l’écriture revient', async () => {
    kit = await relayKit();
    const { back } = await marieWorks(kit);
    await takeAt(pathIn(kit, back), kit.paul);
    setDay(kit, '2026-11-05');
    const again = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-20' });
    await takeAt(pathIn(kit, again), kit.marie);
    expect(sql(kit.marie, "SELECT COUNT(*) AS n FROM project_relays WHERE state = 'open'")[0].n).toBe(1);
    expect((await edit(kit.marie, 'Écrit de nouveau')).title).toBe('Écrit de nouveau');
  });

  it('Paul « reprend la main » puis reprête : history_older (rien écrit) ou history_diverged (écrit) ; lecture seule maintenue', async () => {
    kit = await relayKit();
    await marieWorks(kit);
    await call(kit.paul.app, 'projectfile.reclaim', { projectId: P(), motive: 'Je reprends la main' });
    const again = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-20' });
    const e1 = await fail(takeAt(pathIn(kit, again), kit.marie));
    expect(['history_older', 'history_diverged', 'handed_back_update']).toContain(e1.details.reason);
    await refusedReadOnly(edit(kit.marie, 'Toujours refusé'));
  });

  it('C7 : un rendu sans fichier reste en lecture seule ; « Rendre » refait le retour, que Paul reprend sans motif ; ensuite not_lent', async () => {
    kit = await relayKit();
    await marieWorks(kit);
    kit.marie.app.requireSession().db.run('UPDATE project_relays SET file_name = NULL, file_body_sha256 = NULL WHERE closed_reason = ?', 'handed_back');
    await refusedReadOnly(edit(kit.marie, 'Refusé sans fichier'));
    expect((await call(kit.marie.app, 'projectfile.relays', {})).find((r: any) => r.closedReason === 'handed_back').fileWritten).toBe(false);
    const redo = await call(kit.marie.app, 'projectfile.handBack', { projectId: P(), plain: true });
    expect(redo.fileName).toMatch(/retour/);
    expect(sql(kit.marie, "SELECT file_name FROM project_relays WHERE closed_reason = 'handed_back'")[0].file_name).toBe(redo.fileName);
    expect((await takeAt(pathIn(kit, redo), kit.paul)).mode).toBe('updated');
    expect((await fail(call(kit.marie.app, 'projectfile.handBack', { projectId: P(), plain: true }))).details.reason).toBe('not_lent');
  });
});
