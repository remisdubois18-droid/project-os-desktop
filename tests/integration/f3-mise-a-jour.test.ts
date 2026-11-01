/**
 * F3 étape 6a — mettre à jour un projet déjà présent (le retour) : boucle complète Paul → Marie → Paul, puis une garde, un essai
 * de refus chacune, **sans rien écrire** (empreinte de toutes les tables, dossiers compris). Applications distinctes, horloges injectées.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { attachDocumentsFolder } from '../../src/backend/workspace/integrity';
import { takeProject } from '../../src/backend/modules/projectfile/take';
import { readProjectFile } from '../../src/backend/modules/projectfile/read';
import { judgeOf } from './f1a-montage';
import { call, callConfirmed, relayKit, type RelayKit, type Station } from './f3-montage';
import { inspectAt, marieWorks, pathIn, projected, sql, takeAt, without } from './f3-retour-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());

const give = (to: string | null = 'Marie', until: string | null = '2026-11-14', app = kit.paul.app) => call(app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to, until });
const pathOf = (r: { fileName: string }) => pathIn(kit, r);
const inspect = (path: string, s: Station = kit.paul) => inspectAt(path, s);
const take = (path: string, s: Station = kit.paul, motive?: string) => takeAt(path, s, motive);
const relaysOf = (s: Station) => sql(s, 'SELECT * FROM project_relays ORDER BY rowid');
const marieWorksNow = () => marieWorks(kit);
const projectedOf = (s: Station) => projected(s, kit.seed.projectId);

describe('F3 — la boucle complète : Paul donne, Marie modifie et rend, Paul reprend la mise à jour', () => {
  it('les lignes de Paul égalent celles de Marie, chacun garde ses actions, la ligne de Paul est fermée « returned »', async () => {
    kit = await relayKit();
    const { back } = await marieWorksNow();
    // Paul : l'aperçu dit « mise à jour », la synthèse « pendant votre absence », sans texte saisi.
    const insp = await inspect(pathOf(back));
    expect(insp.blockers).toEqual([]);
    expect(insp.canApply).toBe(true);
    expect(insp.relay).toMatchObject({ mode: 'update', motiveRequired: false, offer: { kind: 'return' } });
    expect(insp.relay.update.absence.total).toBeGreaterThan(5);
    expect(insp.relay.update.absence.days[0].people[0].name).toBe('Marie');
    expect(JSON.stringify(insp.relay.update.absence)).not.toContain('Commentaire de Marie');
    expect(insp.relay.update.counts.items).toMatchObject({ modified: 3 });
    const before = kit.state(kit.paul);
    expect(kit.state(kit.paul)).toBe(before);

    const done = await take(pathOf(back));
    expect(done).toMatchObject({ mode: 'updated', withoutConsent: false });

    expect(without(projectedOf(kit.paul), 'events')).toEqual(without(projectedOf(kit.marie), 'events'));
    const paulIds = sql(kit.paul, "SELECT id, action FROM events WHERE project_id = ? AND entity_kind <> 'project_relay_out'", kit.seed.projectId);
    const marieIds = sql(kit.marie, "SELECT id FROM events WHERE project_id = ? AND entity_kind <> 'project_relay_out'", kit.seed.projectId);
    const extra = paulIds.filter((e) => !marieIds.some((m) => m.id === e.id));
    expect(extra.map((e) => e.action)).toEqual(['refreshed']);
    // Les auteurs d'origine sont conservés.
    const names = new Set(sql<{ actor_name: string }>(kit.paul, 'SELECT DISTINCT actor_name FROM events WHERE project_id = ?', kit.seed.projectId).map((e) => e.actor_name));
    expect(names.has('Marie')).toBe(true);
    expect(names.has('Paul')).toBe(true);
    expect(sql(kit.paul, "SELECT actor_name FROM events WHERE action = 'refreshed'")[0].actor_name).toBe('Paul');
    // La ligne de Paul est fermée, la trace ne porte aucun nom ni texte saisi.
    expect(relaysOf(kit.paul).find((r) => r.role === 'gave')).toMatchObject({ state: 'closed', closed_reason: 'returned' });
    const trace = sql<any>(kit.paul, "SELECT data, changes FROM events WHERE action = 'refreshed'")[0];
    expect(trace.data).not.toMatch(/Marie|Commentaire/);
    expect(JSON.parse(trace.data).counts.items).toMatchObject({ modified: 3 });
    // Intégrité : l'espace est sain et le projet se relit.
    expect(sql(kit.paul, 'PRAGMA foreign_key_check')).toEqual([]);
    expect((await call(kit.paul.app, 'projects.get', { id: kit.seed.projectId })).project.id).toBe(kit.seed.projectId);
    // Rejouer le même retour : plus rien à faire.
    await expect(take(pathOf(back))).rejects.toMatchObject({ details: { reason: 'changed_here' } });
  });
});

describe('F3 — gardes de la mise à jour : un essai de refus chacune, rien d’écrit', () => {
  async function refused(path: string, reason: string, s: Station = kit.paul, motive?: string) {
    const before = kit.state(s);
    await expect(take(path, s, motive)).rejects.toMatchObject({ details: { reason } });
    expect(kit.state(s)).toBe(before);
  }

  it('update_unknown : un projet présent que ce poste n’a jamais donné ni rendu', async () => {
    kit = await relayKit();
    const ordinary = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    // Paul n'a donné ni rendu ce projet depuis ce poste (aucune ligne de relais) : il n'est jamais remplacé, même avec un motif.
    kit.paul.app.requireSession().db.run('DELETE FROM project_relays');
    await refused(pathOf(ordinary), 'update_unknown', kit.paul, 'je veux la version du fichier');
    const insp = await inspect(pathOf(ordinary));
    expect(insp.blockers.map((b: any) => b.reason)).toEqual(['update_unknown', 'already_present']);
  });

  it('changed_here : une modification de Paul entre le don et le retour (et une écriture sans événement)', async () => {
    kit = await relayKit();
    const { back } = await marieWorksNow();
    const cur = await call(kit.paul.app, 'items.get', { id: kit.seed.items.decision });
    await callConfirmed(kit.paul.app, 'items.update', { id: kit.seed.items.decision, rev: cur.rev, title: 'Paul a changé ceci' });
    await refused(pathOf(back), 'changed_here');
  });

  it('changed_here : une écriture sans aucun événement (SQL d’essai) est vue par l’empreinte des lignes', async () => {
    kit = await relayKit();
    const { back } = await marieWorksNow();
    kit.paul.app.requireSession().db.run("UPDATE checklist_items SET text = 'Scotch, plus gros' WHERE 1 = 1");
    await refused(pathOf(back), 'changed_here');
  });

  it('changed_here : modification intercalée entre l’aperçu et la reprise (crochet interne)', async () => {
    kit = await relayKit();
    const { back } = await marieWorksNow();
    const path = pathOf(back);
    const insp = await inspect(path);
    const before = (): string => kit.state(kit.paul);
    let after = '';
    await expect(
      takeProject(
        { session: kit.paul.app.requireSession(), modules: kit.paul.app.modules, profile: kit.paul.app.profile(), path, read: await readProjectFile(path, judgeOf(kit.paul)), expected: { bodySha256: insp.bodySha256, offerId: insp.relay.offer.relayId, motiveRequired: false, signerFingerprint: insp.signature.fingerprint } },
        {
          afterVerify: () => {
            kit.paul.app.requireSession().db.run("UPDATE checklist_items SET text = 'intercalé' WHERE 1 = 1");
            after = before();
          },
        },
      ),
    ).rejects.toMatchObject({ details: { reason: 'changed_here' } });
    expect(before()).toBe(after);
  });

  it('already_current : un retour sans aucune modification', async () => {
    kit = await relayKit();
    const g = await give('Marie');
    await take(pathOf(g), kit.marie);
    const back = await call(kit.marie.app, 'projectfile.handBack', { projectId: kit.seed.projectId, plain: true });
    // Marie n'a rien écrit : seul son événement de reprise est dans le fichier (elle a des événements en plus : « file-newer »).
    const insp = await inspect(pathOf(back));
    expect(insp.blockers.map((b: any) => b.reason)).toEqual([]);
    // Le même fichier repris deux fois : la seconde, l'état d'ici a changé (trace de mise à jour) et le retour est refusé.
    await take(pathOf(back));
    await refused(pathOf(back), 'changed_here');
  });

  it('un retour qui ne répond pas à un relais de ce poste : motif requis, puis update_unknown si aucune ligne ne porte l’état commun', async () => {
    kit = await relayKit();
    const { back } = await marieWorksNow();
    kit.paul.app.requireSession().db.run('DELETE FROM project_relays');
    await refused(pathOf(back), 'motive_required');
    await refused(pathOf(back), 'update_unknown', kit.paul, 'je regarde le retour de Marie');
  });

  it('in_trash : un projet supprimé n’est pas mis à jour', async () => {
    kit = await relayKit();
    const { back } = await marieWorksNow();
    const row = (await call(kit.paul.app, 'projects.get', { id: kit.seed.projectId })).project;
    await callConfirmed(kit.paul.app, 'projects.delete', { id: kit.seed.projectId, rev: row.rev });
    await refused(pathOf(back), 'in_trash');
  });

  it('documents_folder_required : des versions de documents ajoutées sans Dossier des documents', async () => {
    kit = await relayKit();
    const { back } = await marieWorksNow();
    attachDocumentsFolder(kit.paul.app.requireSession().db, null);
    const insp = await inspect(pathOf(back));
    expect(insp.blockers.map((b: any) => b.reason)).toContain('documents_folder_required');
  });
});
