/** « À vérifier » (D-537), l'équipe assemblée : vrais Espaces de travail, vraies clés, vrai dossier partagé, vrais droits. */
import { describe, expect, it } from 'vitest';
import type { TeamReviewEntry } from '../../src/core/contracts/api/team-review';
import type { Item } from '../../src/core/contracts/entities';
import { admet, ana, equipeAssemblee, membre, ordinateur, profil, projetPartage, renomme, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const lire = (o: Ordinateur, id: string): Promise<Item> => o.call('items.get', { id });
const revoir = (o: Ordinateur) => o.call('team.review', {});
async function seule(o: Ordinateur): Promise<TeamReviewEntry> {
  const vue = await revoir(o);
  expect(vue.entries.map((e) => `${e.kind} ${e.subject}`), o.nom).toHaveLength(1);
  return vue.entries[0]!;
}
const champ = async (o: Ordinateur, id: string, fields: Record<string, unknown>) => o.call('items.update', { id, rev: (await lire(o, id)).rev, fields } as never);
const journal = async (o: Ordinateur, projectId: string): Promise<string[]> =>
  (await o.call('history.list', { projectId })).flatMap((e) => (e.action.startsWith('team.') ? [String((e.data as { summary?: string }).summary)] : []));
const acces = async (o: Ordinateur, projet: string, nom: string) => ana.call('team.setAccess', { projectId: projet, memberId: (await membre(o)).id, access: { kind: 'profile', profileId: (await profil(nom)).id } });

describe('la même information, saisie en même temps', () => {
  it('se montre aux deux personnes avec qui a saisi quoi ; garder la valeur montrée clôt pour tous', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await renomme(ana, fiche, 'Titre d’Ana');
    await renomme(bo, fiche, 'Titre de Bo');
    await tour(ana, bo, ana);
    const chezAna = await seule(ana);
    const montre = (await lire(ana, fiche)).title;
    expect(chezAna).toMatchObject({ kind: 'value', field: 'Titre', itemId: fiche, projectName: 'Site public', mine: true, actions: ['shown', 'other'], shown: { text: montre } });
    expect([chezAna.shown, ...chezAna.others].map((v) => [v!.text, v!.memberName, v!.mine]).sort(([a], [b]) => (String(a) < String(b) ? -1 : 1))).toEqual([['Titre de Bo', 'Bo', false], ['Titre d’Ana', 'Ana', true]]);
    expect((await seule(bo)).shown).toMatchObject({ text: montre });
    await ana.call('team.settleReview', { id: chezAna.id, mark: chezAna.mark, choice: { kind: 'shown' } });
    await tour(ana, bo);
    for (const o of [ana, bo]) {
      expect((await revoir(o)).total).toBe(0);
      expect((await lire(o, fiche)).title).toBe(montre);
      expect(await journal(o, projet)).toEqual([expect.stringMatching(/^Saisies faites en même temps\. Titre : « .* » gardé, « .* » \((Ana|Bo)\) écarté$/)]);
    }
  }, 60_000);

  it('reprendre l’autre valeur : elle s’installe partout, au Journal de la fiche', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await champ(ana, fiche, { description: 'Texte d’Ana' });
    await champ(bo, fiche, { description: 'Texte de Bo' });
    await tour(ana, bo, ana);
    const vue = await seule(bo);
    expect(vue).toMatchObject({ field: 'Description' });
    const autre = vue.others[0]!;
    await bo.call('team.settleReview', { id: vue.id, mark: vue.mark, choice: { kind: 'other', key: autre.key } });
    await tour(bo, ana);
    for (const o of [ana, bo]) {
      expect((await revoir(o)).total).toBe(0);
      expect((await lire(o, fiche)).fields.description).toBe(autre.text);
      expect((await journal(o, projet))[0]).toContain(`« ${autre.text} » (${autre.memberName}) repris`);
    }
  }, 60_000);

  it('une valeur calculée ne fait pas d’avis : elle suit le choix fait sur ce dont elle dépend', async () => {
    const { bo, fiche } = await projetPartage();
    await champ(ana, fiche, { debut: '2027-01-04' });
    await tour(ana, bo);
    await champ(ana, fiche, { echeance: '2027-01-08' });
    await champ(bo, fiche, { echeance: '2027-01-15' });
    await tour(ana, bo, ana);
    const vue = await seule(ana);
    expect(vue.field).toBe('Échéance');
    await ana.call('team.settleReview', { id: vue.id, mark: vue.mark, choice: { kind: 'other', key: vue.others[0]!.key } });
    await tour(ana, bo);
    for (const o of [ana, bo]) {
      expect((await revoir(o)).total).toBe(0);
      const { fields } = await lire(o, fiche);
      expect(Object.values(fields)).toContain(fields.echeance === '2027-01-08' ? 5 : 12);
      expect(o.s.db.all('SELECT * FROM team_conflicts')).toEqual([]);
    }
  }, 60_000);

  it('garder une date recalcule la durée, même si elle n’était pas en désaccord', async () => {
    const { bo, fiche } = await projetPartage();
    await champ(ana, fiche, { debut: '2027-01-04', echeance: '2027-01-08' });
    await tour(ana, bo);
    await champ(ana, fiche, { echeance: '2027-01-15' });
    await new Promise((f) => setTimeout(f, 20));
    await champ(bo, fiche, { debut: '2027-01-05', echeance: '2027-01-09' });
    await tour(ana, bo, ana);
    const vue = await seule(ana);
    await ana.call('team.settleReview', { id: vue.id, mark: vue.mark, choice: { kind: 'shown' } });
    await tour(ana, bo);
    for (const o of [ana, bo]) {
      const { fields } = await lire(o, fiche);
      expect([fields.debut, fields.echeance]).toEqual(['2027-01-05', '2027-01-09']);
      expect(Object.values(fields)).toContain(5);
      expect((await revoir(o)).total).toBe(0);
    }
  }, 60_000);

  it('un choix fait sur une liste dépassée est refusé, et ne change rien', async () => {
    const { bo, fiche } = await projetPartage();
    await renomme(ana, fiche, 'Titre d’Ana');
    await renomme(bo, fiche, 'Titre de Bo');
    await tour(ana, bo, ana);
    const vue = await seule(ana);
    await renomme(bo, fiche, 'Titre relu par Bo');
    await tour(bo, ana);
    await expect(ana.call('team.settleReview', { id: vue.id, mark: vue.mark, choice: { kind: 'other', key: vue.others[0]!.key } })).rejects.toThrow('a changé depuis');
    expect((await lire(ana, fiche)).title).toBe('Titre relu par Bo');
  }, 60_000);

  it('deux statuts : l’autre se reprend aussi, sans que la méthode ait prévu ce passage', async () => {
    const { bo, fiche } = await projetPartage();
    const passages = async (o: Ordinateur) => (await o.call('items.availableTransitions', { id: fiche })).filter((t) => t.allowed);
    const [a, b] = await passages(ana);
    expect(b).toBeDefined();
    await ana.call('items.transition', { id: fiche, rev: (await lire(ana, fiche)).rev, to: a!.to, comment: 'Essai' });
    await bo.call('items.transition', { id: fiche, rev: (await lire(bo, fiche)).rev, to: b!.to, comment: 'Essai' });
    await tour(ana, bo, ana);
    const vue = (await revoir(ana)).entries.find((e) => e.field === 'Statut')!;
    const avant = (await lire(ana, fiche)).state;
    await ana.call('team.settleReview', { id: vue.id, mark: vue.mark, choice: { kind: 'other', key: vue.others[0]!.key } });
    await tour(ana, bo);
    const apres = (await lire(bo, fiche)).state;
    expect([a!.to, b!.to].sort()).toEqual([avant, apres].sort());
    expect((await lire(ana, fiche)).state).toBe(apres);
    expect((await revoir(bo)).entries.filter((e) => e.field === 'Statut')).toEqual([]);
  }, 60_000);

  it('en Lecture : le désaccord se voit, il ne se règle pas', async () => {
    const { bo, projet, fiche } = await projetPartage();
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    await acces(cy, projet, 'Lecture');
    await tour(ana, bo, cy);
    await renomme(ana, fiche, 'Titre d’Ana');
    await renomme(bo, fiche, 'Titre de Bo');
    await tour(ana, bo, ana, cy);
    const vue = await seule(cy);
    expect(vue).toMatchObject({ mine: false, actions: [] });
    await expect(cy.call('team.settleReview', { id: vue.id, mark: vue.mark, choice: { kind: 'shown' } })).rejects.toThrow('pas possible');
    expect((await cy.call('team.review', {})).mine).toBe(0);
  }, 90_000);
});

describe('retirée ici, modifiée là', () => {
  async function gardee() {
    const { bo, projet, fiche } = await projetPartage();
    await acces(bo, projet, 'Suppression');
    await tour(ana, bo);
    await bo.call('items.delete', { id: fiche, rev: (await lire(bo, fiche)).rev });
    await renomme(ana, fiche, 'Reprise par Ana');
    await tour(ana, bo, ana);
    return { bo, projet, fiche };
  }

  it('l’avis reste jusqu’à ce que chacun l’ait lu, même après une nouvelle saisie', async () => {
    const { bo, fiche } = await gardee();
    expect(await seule(ana)).toMatchObject({ kind: 'removed', itemId: fiche, message: expect.stringContaining('Supprimé par Bo pendant que vous le modifiiez') });
    // Une saisie qui a tout vu clôt le désaccord au registre ; l'avis, lui, reste.
    await renomme(ana, fiche, 'Encore reprise');
    await tour(ana, bo);
    expect(ana.s.db.all('SELECT * FROM team_conflicts')).toEqual([]);
    const vue = await seule(ana);
    await ana.call('team.readReview', { entries: [{ id: vue.id, mark: vue.mark }] });
    expect((await revoir(ana)).total).toBe(0);
    expect(await seule(bo)).toMatchObject({ kind: 'removed', message: expect.stringContaining('Supprimé par vous') });
    await renomme(bo, fiche, 'Et par Bo');
    await tour(bo, ana);
    expect((await revoir(ana)).total).toBe(0);
  }, 60_000);

  it('supprimer quand même : elle part partout, et son auteur l’apprend même après « C’est vu »', async () => {
    const { bo, projet } = await gardee();
    const rassure = await seule(ana);
    await ana.call('team.readReview', { entries: [{ id: rassure.id, mark: rassure.mark }] });
    const vue = await seule(bo);
    await bo.call('team.settleReview', { id: vue.id, mark: vue.mark, choice: { kind: 'delete' } });
    await tour(bo, ana);
    expect(await ana.fiches(projet)).toEqual([]);
    // Ana, qui croyait son travail gardé, l'apprend ; une fois lu, c'est fini.
    const partie = await seule(ana);
    expect(partie).toMatchObject({ kind: 'removed', itemId: null, actions: ['seen'], message: 'Bo a supprimé cet élément malgré votre modification. Il est dans la corbeille du projet.' });
    await ana.call('team.readReview', { entries: [{ id: partie.id, mark: partie.mark }] });
    expect((await revoir(ana)).total).toBe(0);
    expect((await revoir(bo)).total).toBe(0);
  }, 60_000);
});

describe('ajoutée ici, supprimée là', () => {
  it('un commentaire et une case partis avec la fiche se disent à leur auteur seulement', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await acces(bo, projet, 'Suppression');
    await tour(ana, bo);
    await ana.call('comment.add', { itemId: fiche, text: 'Vu ce matin' });
    await bo.call('items.delete', { id: fiche, rev: (await lire(bo, fiche)).rev });
    await tour(ana, bo, ana);
    const vue = await seule(ana);
    expect(vue).toMatchObject({ kind: 'removed', actions: ['seen'], message: 'Bo a supprimé cet élément pendant que vous y travailliez. Il est dans la corbeille du projet, avec votre commentaire.' });
    expect((await revoir(bo)).total).toBe(0);
    await ana.call('team.readReview', { entries: [{ id: vue.id, mark: vue.mark }] });
    expect((await revoir(ana)).total).toBe(0);
  }, 60_000);

  it('un commentaire repris par son auteur ne fait aucun avis', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await acces(bo, projet, 'Suppression');
    await tour(ana, bo);
    const { comments } = await ana.call('comment.add', { itemId: fiche, text: 'Vu ce matin' });
    await ana.call('comment.remove', { id: comments[0]!.id });
    await bo.call('items.delete', { id: fiche, rev: (await lire(bo, fiche)).rev });
    await tour(ana, bo, ana);
    expect((await revoir(ana)).total).toBe(0);
  }, 60_000);

  it('un commentaire déjà connu de qui supprime ne fait aucun avis', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await acces(bo, projet, 'Suppression');
    await ana.call('comment.add', { itemId: fiche, text: 'Vu ce matin' });
    await tour(ana, bo);
    await bo.call('items.delete', { id: fiche, rev: (await lire(bo, fiche)).rev });
    await tour(bo, ana);
    expect((await revoir(ana)).total).toBe(0);
  }, 60_000);
});

describe('saisie refusée après coup', () => {
  /** Bo écrit sans savoir que son accès a changé. */
  async function refusees() {
    const { bo, projet, fiche } = await projetPartage();
    await acces(bo, projet, 'Lecture');
    await ana.echange();
    await renomme(bo, fiche, 'Titre de Bo');
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Nouvelle de Bo' });
    await tour(bo, ana, bo);
    return { bo, projet, fiche };
  }

  it('reste lisible chez son auteur, avec la raison ; « C’est vu » la range', async () => {
    const { bo, projet } = await refusees();
    expect(await bo.fiches(projet)).toEqual(['Écrire le cahier des charges']);
    const { entries, mine } = await revoir(bo);
    expect(mine).toBe(2);
    expect(entries.map((e) => [e.kind, e.actions])).toEqual([['refused', ['seen']], ['refused', ['seen']]]);
    expect(entries.flatMap((e) => e.lines)).toEqual(expect.arrayContaining([
      { label: 'Titre', text: 'Titre de Bo', now: 'Écrire le cahier des charges' },
      { label: 'Titre', text: 'Nouvelle de Bo', now: null },
    ]));
    for (const e of entries) expect(e.message).toBe('Votre accès au projet a changé avant l’arrivée de cette saisie. Demandez l’accès à la personne responsable du projet. Votre saisie n’est pas dans le projet ; elle est gardée ici.');
    expect((await revoir(ana)).total).toBe(0);
    await bo.call('team.readReview', { entries: entries.map(({ id, mark }) => ({ id, mark })) });
    await renomme(ana, (await ana.call('items.list', { projectId: projet }))[0]!.id, 'Changé par Ana');
    await tour(ana, bo);
    expect((await revoir(bo)).total).toBe(0);
  }, 60_000);

  it('l’accès rendu, elle se propose de nouveau : modification et création, chez tous', async () => {
    const { bo, projet } = await refusees();
    await acces(bo, projet, 'Modification');
    await tour(ana, bo);
    for (let i = 0; i < 2; i++) {
      const e = (await revoir(bo)).entries.find((x) => x.actions.includes('again'))!;
      expect(e.message).toMatch(/^Votre accès avait changé avant l’arrivée de cette saisie\. Vous avez de nouveau l’accès : vous pouvez la proposer à nouveau\./);
      await bo.call('team.proposeAgain', { id: e.id, mark: e.mark });
    }
    expect((await revoir(bo)).total).toBe(0);
    await tour(bo, ana, bo);
    for (const o of [ana, bo]) expect(await o.fiches(projet)).toEqual(['Nouvelle de Bo', 'Titre de Bo']);
    expect((await revoir(ana)).total).toBe(0);
    expect((await revoir(bo)).total).toBe(0);
  }, 60_000);
});

describe('la raison d’un refus suit l’accès d’aujourd’hui', () => {
  async function suppressionRefusee() {
    const { bo, projet, fiche } = await projetPartage();
    await acces(bo, projet, 'Suppression');
    await tour(ana, bo);
    await acces(bo, projet, 'Lecture');
    await ana.echange();
    await bo.call('items.delete', { id: fiche, rev: (await lire(bo, fiche)).rev });
    await tour(bo, ana, bo);
    return { bo, projet };
  }
  it('une suppression ne se propose pas à qui peut seulement modifier', async () => {
    const { bo, projet } = await suppressionRefusee();
    await acces(bo, projet, 'Modification');
    await tour(ana, bo);
    expect(await seule(bo)).toMatchObject({ actions: ['seen'], message: expect.stringContaining('Demandez l’accès') });
    await acces(bo, projet, 'Suppression');
    await tour(ana, bo);
    expect(await seule(bo)).toMatchObject({ actions: ['again', 'seen'], message: expect.stringContaining('Vous avez de nouveau l’accès') });
  }, 60_000);
  it('projet clôturé entre-temps : c’est ce que dit la carte', async () => {
    const { bo, projet } = await suppressionRefusee();
    await acces(bo, projet, 'Suppression');
    const p = (await ana.call('projects.get', { id: projet })).project;
    await ana.call('projects.close', { id: projet, rev: p.rev, kind: 'approved', comment: 'Arrêt du projet' });
    await tour(ana, bo);
    const vue = await seule(bo);
    expect(vue.message).toMatch(/clôturé/);
    expect(vue.message).not.toMatch(/Demandez l’accès|de nouveau l’accès/);
  }, 60_000);
});

describe('numéros et décisions', () => {
  it('deux fiches créées en même temps : l’auteur de la seconde apprend sa nouvelle référence, le Journal la garde', async () => {
    const { bo, projet } = await projetPartage();
    const a = await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'D’Ana' });
    const b = await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'De Bo' });
    expect(a.ref).toBe(b.ref);
    await tour(ana, bo, ana);
    const [perdant, id] = (await lire(bo, b.id)).ref === b.ref ? [ana, a.id] : [bo, b.id];
    const neuve = (await lire(perdant, id)).ref;
    const vue = await seule(perdant);
    expect(vue).toMatchObject({ kind: 'moved', itemId: id, message: `« ${a.ref} » était déjà pris par une saisie plus ancienne : c’est maintenant « ${neuve} ».` });
    expect((await revoir(perdant === ana ? bo : ana)).total).toBe(0);
    await perdant.call('team.readReview', { entries: [{ id: vue.id, mark: vue.mark }] });
    await tour(ana, bo, ana);
    for (const o of [ana, bo]) expect(await journal(o, projet)).toEqual([`Référence en double. ${vue.message}`]);
    expect((await revoir(perdant)).total).toBe(0);
  }, 60_000);

  it('deux décisions sur le même jalon : montrées ensemble, jusqu’à une décision qui les a vues', async () => {
    const { bo } = await projetPartage();
    const projet = (await ana.call('projects.create', { name: 'Par étapes', code: 'ETAPES', methodKey: 'builtin.phases' })).id;
    await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: { kind: 'owner' } }] });
    await tour(ana, bo);
    const decide = async (o: Ordinateur, comment: string) => {
      const p = (await o.call('projects.get', { id: projet })).project;
      await o.call('phases.decide', { projectId: projet, rev: p.rev, phaseKey: p.currentPhase!, kind: 'rejected', comment });
    };
    await decide(ana, 'Dossier incomplet');
    await decide(bo, 'Budget absent');
    await tour(ana, bo, ana);
    const vue = (await revoir(ana)).entries.find((e) => e.kind === 'decisions')!;
    expect([vue.shown!, ...vue.others].map((v) => v.text).sort()).toEqual(['Refusé : Budget absent', 'Refusé : Dossier incomplet']);
    expect(vue.subject).toMatch(/^Jalon « /);
    expect(vue.message).toBe('Deux décisions ont été prises en même temps. L’étape n’est pas passée : une nouvelle décision peut être prise.');
    await decide(ana, 'Vu avec Bo');
    await tour(ana, bo);
    for (const o of [ana, bo]) expect((await revoir(o)).entries.filter((e) => e.kind === 'decisions')).toEqual([]);
  }, 60_000);

  it('un accord et un refus en même temps : l’étape est passée, la carte dit que l’accord compte', async () => {
    const { bo } = await projetPartage();
    const projet = (await ana.call('projects.create', { name: 'Par étapes', code: 'ETAPES', methodKey: 'builtin.phases' })).id;
    await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: { kind: 'owner' } }] });
    await tour(ana, bo);
    const decide = async (o: Ordinateur, kind: 'derogation' | 'rejected', comment: string) => {
      const p = (await o.call('projects.get', { id: projet })).project;
      await o.call('phases.decide', { projectId: projet, rev: p.rev, phaseKey: p.currentPhase!, kind, comment });
    };
    await decide(ana, 'derogation', 'Accord donné en réunion');
    await new Promise((f) => setTimeout(f, 20));
    await decide(bo, 'rejected', 'Budget absent');
    await tour(ana, bo, ana);
    for (const o of [ana, bo]) {
      const vue = (await revoir(o)).entries.find((e) => e.kind === 'decisions')!;
      expect(vue.shown!.text).toContain('Accord donné en réunion');
      expect(vue.others.map((v) => v.text)).toEqual(['Refusé : Budget absent']);
      expect(vue.message).toMatch(/L’étape est passée : la décision de .+ s’applique\. Si elle ne convient pas, voyez-le ensemble\.$/);
    }
  }, 60_000);
});
