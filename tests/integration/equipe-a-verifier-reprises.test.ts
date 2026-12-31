/** « À vérifier » (D-537), cas trouvés à la relecture : saisies refusées qui se citent, deux ordinateurs d'une personne, avis à la bonne personne, geste possible ou non. */
import { describe, expect, it } from 'vitest';
import type { TeamReviewEntry } from '../../src/core/contracts/api/team-review';
import { admet, ana, equipeAssemblee, membre, ordinateur, profil, projetPartage, renomme, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const revoir = (o: Ordinateur) => o.call('team.review', {});
const acces = async (o: Ordinateur, projet: string, nom: string) => ana.call('team.setAccess', { projectId: projet, memberId: (await membre(o)).id, access: { kind: 'profile', profileId: (await profil(nom)).id } });
const creer = (o: Ordinateur, projectId: string, title: string, parentId?: string) => o.call('items.create', { projectId, typeKey: 'action', title, ...(parentId ? { parentId } : {}) });
const refaire = (o: Ordinateur, e: TeamReviewEntry) => o.call('team.proposeAgain', { id: e.id, mark: e.mark });
/** Refait tout ce qui peut l'être, dans l'ordre que l'écran permet. */
async function toutRefaire(o: Ordinateur): Promise<TeamReviewEntry[]> {
  for (;;) {
    const { entries } = await revoir(o);
    const e = entries.find((x) => x.actions.includes('again'));
    if (!e) return entries;
    await refaire(o, e);
  }
}

/** Bo travaille sans savoir que son accès est passé en Lecture ; puis l'accès lui est rendu. */
async function refusees(travail: (bo: Ordinateur, projet: string, fiche: string) => Promise<void>) {
  const { bo, projet, fiche } = await projetPartage();
  await acces(bo, projet, 'Lecture');
  await ana.echange();
  await travail(bo, projet, fiche);
  await tour(bo, ana, bo);
  await acces(bo, projet, 'Modification');
  await tour(ana, bo);
  return { bo, projet, fiche };
}

describe('proposer à nouveau', () => {
  it('une fiche, sa liste, ses cases et son commentaire refusés : la fiche d’abord, puis tout la suit', async () => {
    const { bo, projet } = await refusees(async (o, p) => {
      const { id } = await creer(o, p, 'Fiche de Bo');
      await o.call('checklist.add', { itemId: id, text: 'Relire' });
      await o.call('comment.add', { itemId: id, text: 'À voir lundi' });
      await renomme(o, id, 'Fiche de Bo, relue');
    });
    const { entries } = await revoir(bo);
    const refaisables = entries.filter((e) => e.actions.includes('again'));
    expect(refaisables).toHaveLength(1);
    expect(refaisables[0]!.lines).toContainEqual({ label: 'Titre', text: 'Fiche de Bo', now: null });
    for (const e of entries.filter((x) => x !== refaisables[0])) expect(e.message).toContain('Elle dépend d’une autre saisie refusée : proposez d’abord celle-là.');
    expect(entries.some((e) => e.subject.startsWith(' ') || e.subject.startsWith('«'))).toBe(true);
    expect(await toutRefaire(bo)).toEqual([]);
    await tour(bo, ana, bo);
    for (const o of [ana, bo]) {
      expect(await o.fiches(projet)).toEqual(['Fiche de Bo, relue', 'Écrire le cahier des charges']);
      const id = (await o.call('items.list', { projectId: projet })).find((i) => i.title.startsWith('Fiche'))!.id;
      expect(o.s.db.all('SELECT item_id, text FROM checklist_items')).toEqual([{ item_id: id, text: 'Relire' }]);
      expect(o.s.db.all('SELECT item_id, text FROM card_comments')).toEqual([{ item_id: id, text: 'À voir lundi' }]);
      expect(o.s.db.all('SELECT reason FROM team_aside')).toEqual([]);
      expect((await revoir(o)).total).toBe(0);
    }
  }, 60_000);

  it('un fil réglé suit la fiche et le commentaire refusés avec lui (D-1390)', async () => {
    const { bo, projet } = await refusees(async (o, p) => {
      const { id } = await creer(o, p, 'Fiche de Bo');
      const { comments } = await o.call('comment.add', { itemId: id, text: 'À voir lundi' });
      await o.call('comment.settle', { id: comments[0]!.id, settled: true });
    });
    expect(await toutRefaire(bo)).toEqual([]);
    await tour(bo, ana, bo);
    for (const o of [ana, bo]) {
      const id = (await o.call('items.list', { projectId: projet })).find((i) => i.title.startsWith('Fiche'))!.id;
      const { comments } = await o.call('comment.list', { itemId: id });
      expect(comments.map((c) => [c.text, c.settled?.by])).toEqual([['À voir lundi', 'Bo']]);
      expect((await revoir(o)).total).toBe(0);
    }
  }, 60_000);

  it('une fiche rattachée à une fiche refusée garde son rattachement', async () => {
    const { bo, projet } = await refusees(async (o, p) => {
      const mere = await creer(o, p, 'Mère');
      await creer(o, p, 'Fille', mere.id);
    });
    expect(await toutRefaire(bo)).toEqual([]);
    await tour(bo, ana, bo);
    for (const o of [ana, bo]) {
      const fiches = await o.call('items.list', { projectId: projet });
      expect(fiches.find((f) => f.title === 'Fille')!.parentId).toBe(fiches.find((f) => f.title === 'Mère')!.id);
    }
  }, 60_000);

  it('depuis l’autre ordinateur de la même personne : l’écran dit où aller, rien ne se double', async () => {
    const { bo, projet } = await projetPartage();
    const portable = await ordinateur('Bo-portable');
    await admet(bo, portable, false, (await membre(bo)).id);
    await tour(bo, ana, portable, bo, ana, portable);
    await acces(bo, projet, 'Lecture');
    await ana.echange();
    await creer(bo, projet, 'Fiche de Bo');
    await tour(bo, ana, bo, portable);
    await acces(bo, projet, 'Modification');
    await tour(ana, bo, portable);
    const [la] = (await revoir(portable)).entries;
    expect(la).toMatchObject({ kind: 'refused', actions: ['seen'], message: expect.stringContaining('depuis l’ordinateur où vous l’avez saisie') });
    await expect(refaire(portable, la!)).rejects.toThrow('pas possible');
    expect(await toutRefaire(bo)).toEqual([]);
    await tour(bo, ana, portable);
    expect((await ana.fiches(projet)).filter((t) => t === 'Fiche de Bo')).toHaveLength(1);
  }, 90_000);

  it('au-delà de douze modifications, la carte le dit et tout se refait', async () => {
    const { bo, projet } = await projetPartage();
    for (let n = 1; n <= 14; n++) await creer(ana, projet, `Tâche ${n}`);
    await tour(ana, bo);
    await acces(bo, projet, 'Lecture');
    await ana.echange();
    bo.marque();
    bo.s.tx(() => bo.s.db.run("UPDATE items SET title = title || ' de Bo', rev = rev + 1 WHERE title LIKE 'Tâche%'"));
    await tour(bo, ana, bo);
    await acces(bo, projet, 'Modification');
    await tour(ana, bo);
    const [e] = (await revoir(bo)).entries;
    expect(e).toMatchObject({ more: true });
    expect(e!.lines).toHaveLength(12);
    expect(await toutRefaire(bo)).toEqual([]);
    await tour(bo, ana);
    expect((await ana.fiches(projet)).filter((t) => t.endsWith(' de Bo'))).toHaveLength(14);
  }, 60_000);

  it('un contenu détaillé ou très long se montre par ce qui change, et se propose', async () => {
    const debut = 'Même début. '.repeat(500);
    const { bo, projet, fiche } = await projetPartage();
    const decrit = async (o: Ordinateur, fin: string) => o.call('items.update', { id: fiche, rev: (await o.call('items.get', { id: fiche })).rev, fields: { description: `${debut}${fin}` } });
    await decrit(ana, 'La fin d’Ana');
    await tour(ana, bo);
    await acces(bo, projet, 'Lecture');
    await ana.echange();
    await decrit(bo, 'La fin de Bo');
    await tour(bo, ana, bo);
    await acces(bo, projet, 'Modification');
    await tour(ana, bo);
    const [e] = (await revoir(bo)).entries;
    expect(e).toMatchObject({ kind: 'refused', actions: ['again', 'seen'] });
    expect(e!.lines[0]).toMatchObject({ label: 'Description', text: expect.stringMatching(/^….*La fin de Bo$/s), now: expect.stringMatching(/^….*La fin d’Ana$/s) });
    expect(await toutRefaire(bo)).toEqual([]);
  }, 60_000);
});

describe('supprimé par l’un, modifié par l’autre', () => {
  it.each(['modifiée d’abord', 'supprimée d’abord'])('%s : les deux personnes l’apprennent, avec les bons noms', async (ordre) => {
    const { bo, fiche } = await projetPartage();
    await acces(bo, (await ana.call('items.get', { id: fiche })).projectId, 'Suppression');
    await tour(ana, bo);
    const gestes = [() => renomme(ana, fiche, 'Relu par Ana'), async () => bo.call('items.delete', { id: fiche, rev: (await bo.call('items.get', { id: fiche })).rev })];
    for (const g of ordre === 'modifiée d’abord' ? gestes : gestes.reverse()) {
      await g();
      await new Promise((f) => setTimeout(f, 20));
    }
    await tour(ana, bo, ana);
    const [chezAna, chezBo] = [(await revoir(ana)).entries, (await revoir(bo)).entries];
    expect(chezAna.map((e) => e.message)).toEqual(['Supprimé par Bo pendant que vous le modifiiez. Votre travail est gardé : l’élément est resté.']);
    expect(chezBo.map((e) => e.message)).toEqual(['Supprimé par vous, mais modifié au même moment par Ana. L’élément est resté.']);
    // Ana y retravaille : la suppression confirmée sur l'ancien écran est refusée.
    await renomme(ana, fiche, 'Travail plus récent');
    await tour(ana, bo);
    await expect(bo.call('team.settleReview', { id: chezBo[0]!.id, mark: chezBo[0]!.mark, choice: { kind: 'delete' } })).rejects.toThrow('a changé depuis');
    expect((await bo.call('items.get', { id: fiche })).title).toBe('Travail plus récent');
    // Lu une fois, l'avis ne revient pas parce que la fiche change encore.
    const [relu] = (await revoir(bo)).entries;
    await bo.call('team.readReview', { entries: [{ id: relu!.id, mark: relu!.mark }] });
    await renomme(ana, fiche, 'Encore');
    await tour(ana, bo);
    expect((await revoir(bo)).total).toBe(0);
  }, 60_000);
});

describe('un geste seulement quand il est possible', () => {
  it('en Lecture ou projet clôturé : le désaccord se voit, dit pourquoi, et le bandeau se tait ; à la corbeille, rien', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await renomme(ana, fiche, 'Ana');
    await renomme(bo, fiche, 'Bo');
    await tour(ana, bo, ana);
    expect((await revoir(bo)).mine).toBe(1);
    await acces(bo, projet, 'Lecture');
    await tour(ana, bo);
    expect(await revoir(bo)).toMatchObject({ total: 1, mine: 0, entries: [{ actions: [], message: expect.stringContaining('Votre accès à ce projet ne permet pas') }] });
    const rev = () => ana.s.projects.get(projet).rev;
    await ana.call('projects.close', { id: projet, rev: rev(), kind: 'approved', comment: 'Fini' });
    expect(await revoir(ana)).toMatchObject({ total: 1, mine: 0, entries: [{ actions: [], message: expect.stringContaining('clôturé') }] });
    await ana.call('projects.reopen', { id: projet, rev: rev(), reason: 'Reprise' });
    expect((await revoir(ana)).mine).toBe(1);
    await ana.call('projects.delete', { id: projet, rev: rev() });
    expect((await revoir(ana)).total).toBe(0);
  }, 60_000);
});
