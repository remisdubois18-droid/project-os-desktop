/** D-1208 : une ligne du Journal demande le droit du geste qu'elle raconte. Ce qu'une personne en Lecture envoie d'autre n'entre nulle part. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { teamChangesOf } from '../../src/backend/modules/team/changes/service';
import type { RecordInput } from '../../src/backend/workspace/session';
import { admet, ana, env, equipeAssemblee, membre, ordinateur, profil, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { regles } from '../helpers/postes';

equipeAssemblee();

/** Bo est en Lecture, Cleo peut tout sauf tenir le projet. */
async function trois() {
  const [bo, cleo] = [await ordinateur('Bo'), await ordinateur('Cleo')];
  for (const o of [bo, cleo]) await admet(ana, o);
  const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id;
  const acces = async (o: Ordinateur, droit: string) => ({ memberId: (await membre(o)).id, access: { kind: 'profile' as const, profileId: (await profil(droit)).id } });
  await ana.call('team.shareProject', { projectId: projet, access: [await acces(bo, 'Lecture'), await acces(cleo, 'Suppression')] });
  await tour(ana, bo, cleo, ana, bo, cleo);
  return { bo, cleo, projet };
}
/** Le contrôle de l'ordinateur qui envoie ne joue plus : celui des autres suffit. */
function ecrit(o: Ordinateur, ligne: RecordInput): void {
  o.triche = true;
  o.marque();
  teamChangesOf(o.s).useLaw(regles());
  o.s.tx(() => o.s.record(ligne));
}
const lignes = (o: Ordinateur, action: string) => o.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE action = ?', action)!.n;

describe('D-1208', () => {
  it('deux versions d’un document faites en même temps restent signalées', async () => {
    const { bo, cleo, projet } = await trois();
    const source = join(env.root, 'note.txt');
    writeFileSync(source, 'Départ');
    const { item } = await ana.call('documents.importFile', { projectId: projet, typeKey: 'document', title: 'Note', sourcePath: source });
    await tour(ana, bo, cleo, ana, bo, cleo);
    for (const [o, texte] of [[ana, 'Écrit par Ana'], [cleo, 'Écrit par Cleo']] as const) {
      const { path } = await o.call('documents.pathToOpen', { documentId: item.id });
      writeFileSync(path, texte);
      await o.call('documents.syncExternal', { documentId: item.id });
    }
    await tour(ana, cleo, bo, ana, cleo, bo);
    const doc = await ana.call('documents.get', { documentId: item.id });
    expect(doc.apart).toHaveLength(1);
    ecrit(bo, { projectId: projet, entityKind: 'document', entityId: item.id, action: 'documents.versions_seen', data: { versionId: doc.versions.at(-1)!.id, seen: doc.apart!.map((a) => a.versionId) } });
    await tour(bo, ana, cleo);
    for (const o of [ana, cleo]) expect((await o.call('documents.get', { documentId: item.id })).apart).toHaveLength(1);
    // Cleo, elle, le dit, et tout le monde le lit.
    await cleo.call('documents.keepCurrentVersion', { documentId: item.id, versionId: doc.versions.at(-1)!.id, seen: doc.apart!.map((a) => a.versionId) });
    await tour(cleo, ana);
    expect((await ana.call('documents.get', { documentId: item.id })).apart).toBeUndefined();
  }, 120_000);

  it('un circuit de visa garde le nom de qui l’a ouvert', async () => {
    const { bo, cleo, projet } = await trois();
    const source = join(env.root, 'note.txt');
    writeFileSync(source, 'Départ');
    const { item } = await ana.call('documents.importFile', { projectId: projet, typeKey: 'document', title: 'Note', sourcePath: source });
    const v = (await ana.call('documents.get', { documentId: item.id })).versions.at(-1)!;
    await ana.call('docReview.open', { documentId: item.id, versionId: v.id, version: v.version, reviewers: [{ accountId: null, name: 'Mme Durand' }] });
    await tour(ana, bo, cleo);
    const auteur = cleo.s.db.get<{ a: string }>('SELECT created_by_actor_id AS a FROM doc_review_circuits')!.a;
    ecrit(bo, { projectId: projet, entityKind: 'document_review', entityId: item.id, action: 'docReview.opened', data: {}, recordedAs: { actorId: auteur, actorName: 'Bo', at: bo.s.now() } });
    await tour(bo, ana, cleo);
    expect((await cleo.call('docReview.list', { documentId: item.id })).circuits[0]!.openedByName).toBe('Ana');
  }, 120_000);

  it('réouverture, clôture et changement de statut ne s’écrivent qu’avec leur geste', async () => {
    const { bo, cleo, projet } = await trois();
    const action = await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Cahier' });
    await tour(ana, bo, cleo);
    const vers = (await ana.call('items.availableTransitions', { id: action.id }))[0]!.to;
    await ana.call('items.transition', { id: action.id, rev: action.rev, to: vers });
    await tour(ana, bo, cleo);
    ecrit(bo, { projectId: projet, entityKind: 'project', entityId: projet, action: 'reopened', data: { reason: 'x', summary: 'Projet rouvert' } });
    ecrit(bo, { projectId: projet, entityKind: 'project', entityId: projet, action: 'closed', data: {} });
    ecrit(bo, { projectId: projet, entityKind: 'item', entityId: action.id, action: 'updated', changes: [{ field: 'state', before: 'terminee', after: vers }] });
    // Même avec tous les droits d'éléments, clore un projet revient à la personne responsable.
    ecrit(cleo, { projectId: projet, entityKind: 'project', entityId: projet, action: 'closed', data: {} });
    await tour(bo, cleo, ana);
    expect([lignes(ana, 'reopened'), lignes(ana, 'closed')]).toEqual([0, 0]);
    const lu = await ana.call('items.get', { id: action.id });
    expect((await ana.call('items.undoTransition', { id: action.id, rev: lu.rev })).state).toBe(action.state);
  }, 120_000);

  it('en Lecture, commenter reste possible et arrive', async () => {
    const { bo, projet } = await trois();
    const action = await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Cahier' });
    await tour(ana, bo);
    await bo.call('comment.add', { itemId: action.id, text: 'Vu' });
    await tour(bo, ana);
    expect((await ana.call('comment.list', { itemId: action.id })).comments).toHaveLength(1);
  }, 120_000);
});
