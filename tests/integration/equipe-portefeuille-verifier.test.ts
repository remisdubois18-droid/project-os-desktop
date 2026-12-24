/**
 * Demandes et arbitrages partagés entre administrateurs (D-543), côté écrans : un projet absent de cet ordinateur ne fait perdre aucune ligne, la
 * personne sait si elle partage, et « À vérifier » parle du portefeuille à ceux qui peuvent y régler quelque chose, et à eux seuls.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { TeamReviewEntry } from '../../src/core/contracts/api/team-review';
import { ABSENT_PROJECT } from '../../src/core/contracts/api/portfolio-demand';
import { teamHere } from '../../src/backend/modules/team/rights/port';
import { equipe, membre, partout } from '../helpers/equipe-droits';
import { echanger, fermerPostes, postes, suivre, type Poste } from '../helpers/postes';

afterEach(fermerPostes);

const JOUR = '2027-03-01';
const estAdmin = (p: Poste): boolean => teamHere(p.s)!.state.listMembers().some((m) => m.id === membre(p) && m.admin && !m.removed);
const nommer = (par: Poste, qui: Poste, admin: boolean): void => {
  const lots = par.changes.heads('admins')[qui.deviceId];
  par.changes.act([{ kind: 'member-admin', memberId: membre(qui), admin, cut: admin ? {} : { admins: lots ? { [qui.deviceId]: lots } : {} } }]);
};
/** Ana et Bao administrent l'équipe, pas Cleo. Rien du portefeuille ne passe par Cleo, comme avec les vraies clés. */
async function administrateurs() {
  const e = await equipe(partout('edit'));
  for (const p of e.liste) p.changes.forAdmin(() => estAdmin(p));
  nommer(e.a, e.b, true);
  echanger(e.liste);
  suivre([e.a, e.b], { kind: 'admins' });
  return e;
}
const demande = async (p: Poste, title: string) => p.app.call('portfolio.createRequest', { title });
const lue = async (p: Poste, id: string) => (await p.app.call('portfolio.requests')).requests.find((r) => r.id === id)!;
const changer = async (p: Poste, id: string, fields: Record<string, unknown>) => p.app.call('portfolio.updateRequest', { id, rev: (await lue(p, id)).rev, ...fields } as never);
const revoir = (p: Poste) => p.app.call('team.review', {});
async function seule(p: Poste): Promise<TeamReviewEntry> {
  const { entries } = await revoir(p);
  expect(entries.map((e) => `${e.kind} ${e.subject} ${e.field}`), p.nom).toHaveLength(1);
  return entries[0]!;
}
const textes = (e: TeamReviewEntry): string[] => [e.shown!, ...e.others].map((v) => v.text).sort();
const reprendre = (p: Poste, e: TeamReviewEntry) => p.app.call('team.settleReview', { id: e.id, mark: e.mark, choice: { kind: 'other', key: e.others[0]!.key } });
const journal = (p: Poste, action: string) => p.s.db.all<{ entity_kind: string; entity_id: string; project_id: string | null; payload: string }>('SELECT * FROM events WHERE action = ? ORDER BY seq', action);
const phrases = (e: TeamReviewEntry): string[] => e.message.split(/(?<=[.!?])\s+/);

describe('un projet absent de cet ordinateur', () => {
  it('arbitrage : les projets gardent leur nom, et la décision reste au registre', async () => {
    const { a, b, projet } = await administrateurs();
    const interne = (await a.app.call('projects.create', { name: 'Refonte interne', methodKey: 'builtin.simple' })).id;
    const base = { decidedOn: JOUR, decision: 'On garde.' };
    await a.app.call('portfolio.recordArbitration', { ...base, title: 'Budget', projects: [{ projectId: projet, note: 'prioritaire' }, { projectId: interne, note: 'reporté' }] });
    await a.app.call('portfolio.recordArbitration', { ...base, title: 'Interne seul', projects: [{ projectId: interne }] });
    echanger([a, b]);

    const [seul, budget] = await b.app.call('portfolio.arbitrations', {});
    expect(budget!.projects).toEqual([{ projectId: projet, name: 'Site public', note: 'prioritaire', here: true }, { projectId: interne, name: 'Refonte interne', note: 'reporté', here: false }]);
    expect(seul!.projects).toEqual([{ projectId: interne, name: 'Refonte interne', note: '', here: false }]);
    expect((await a.app.call('portfolio.arbitrations', {})).flatMap((x) => x.projects.map((p) => p.here))).toEqual([true, true, true]);
    expect(await b.app.call('portfolio.arbitrations', { projectId: projet })).toEqual([budget]);

    const registre = (await b.app.call('decisions.register', {})).entries.filter((e) => e.source === 'arbitrage');
    expect(registre.map((e) => [e.title, e.projectIds]).sort()).toEqual([['Budget — On garde.', [projet]], ['Interne seul — On garde.', []]]);
    expect((await b.app.call('decisions.register', { projectId: projet })).entries.map((e) => e.title)).toEqual(['Budget — On garde.']);
  });

  it('arbitrage : un projet que rien ne nomme se dit absent', async () => {
    const [a] = await postes('Ana');
    a!.s.tx(() => {
      a!.s.db.run("INSERT INTO portfolio_arbitrations (id, ref, seq, title, decided_on, decision, inputs, created_at, created_by) VALUES ('arb', 'ARB-001', 1, 'Ancien', ?, 'Oui', ?, ?, 'Ana')", JOUR, JSON.stringify({ at: JOUR, criteria: [], priorities: [], workload: null }), JOUR);
      a!.s.db.run("INSERT INTO portfolio_arbitration_projects (arbitration_id, project_id, position, note) VALUES ('arb', 'ailleurs', 0, '')");
    });
    expect((await a!.app.call('portfolio.arbitrations'))[0]!.projects).toEqual([{ projectId: 'ailleurs', name: ABSENT_PROJECT, note: '', here: false }]);
    // Aucun projet ici : le registre de l'espace garde quand même la décision.
    expect((await a!.app.call('decisions.register', {})).entries.map((e) => [e.ref, e.projectIds])).toEqual([['ARB-001', []]]);
  });

  it('demande devenue projet : elle reste dans la liste, les rapports, l’export et le registre', async () => {
    const { a, b } = await administrateurs();
    const d = await demande(a, 'Prise de rendez-vous');
    const acceptee = await a.app.call('portfolio.decideRequest', { id: d.id, rev: d.rev, outcome: 'accepted', note: 'Utile.' });
    expect(acceptee.projectHere).toBe(false);
    const interne = (await a.app.call('projects.create', { name: 'Rendez-vous', methodKey: 'builtin.simple' })).id;
    expect(await a.app.call('portfolio.convertRequest', { id: d.id, rev: acceptee.rev, projectId: interne })).toMatchObject({ status: 'converted', projectId: interne, projectHere: true });
    echanger([a, b]);

    const recue = await lue(b, d.id);
    expect(recue).toMatchObject({ ref: 'DEM-001', status: 'converted', projectId: interne, projectHere: false });
    await expect(b.app.call('portfolio.reopenRequest', { id: d.id, rev: recue.rev })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await b.app.call('decisions.register', {})).entries.filter((e) => e.source === 'demande').map((e) => [e.ref, e.projectIds])).toEqual([['DEM-001', []]]);
    expect((await b.app.call('portfolio.selections', { today: JOUR })).candidates.map((c) => c.name)).toEqual(['Site public']);
    expect((await b.app.call('documents.exportSheet', { sheet: { kind: 'requests', ids: [d.id] }, today: JOUR, format: 'xlsx', targetPath: `${b.env.workspacesDir}/demandes.xlsx`, overwrite: false } as never)).count).toBe(1);
  });

  it('essai de choix : un projet absent n’empêche pas le calcul, et son choix n’est pas perdu en modifiant l’essai', async () => {
    const { a, b } = await administrateurs();
    const interne = (await a.app.call('projects.create', { name: 'Refonte interne', methodKey: 'builtin.simple' })).id;
    const choix = [{ kind: 'project' as const, id: interne, mode: 'in' as const, cost: 12000, loadDays: null }];
    const essai = await a.app.call('portfolio.saveSelection', { name: 'Essai 1', budget: 50000, currency: '€', loadDays: null, entries: choix });
    echanger([a, b]);
    const { selections: [recu] } = await b.app.call('portfolio.selections', { today: JOUR });
    expect(recu).toMatchObject({ id: essai.id, entries: choix });
    await b.app.call('portfolio.saveSelection', { id: essai.id, rev: recu!.rev, name: 'Essai 2027', budget: 50000, currency: '€', loadDays: null, entries: recu!.entries });
    echanger([a, b]);
    expect((await a.app.call('portfolio.selections', { today: JOUR })).selections[0]).toMatchObject({ name: 'Essai 2027', entries: choix });
    const arbitrage = await b.app.call('portfolio.recordArbitration', { title: 'Choix', decidedOn: JOUR, decision: 'Oui', projects: [], selection: { id: essai.id, today: JOUR } });
    expect(arbitrage.inputs.selection!.outcome.rows.map((r) => r.name)).toEqual(['Site public']);
  });
});

describe('ce que la personne sait du partage', () => {
  it('rien sans équipe, rien pour un membre ordinaire, puis partagé, puis arrêté, puis repris', async () => {
    const [seul] = await postes('Dana');
    expect(await seul!.app.call('portfolio.sharing')).toBe('none');
    const e = await equipe(partout('edit'));
    const etats = async () => Promise.all(e.liste.map((p) => p.app.call('portfolio.sharing')));
    expect(await etats()).toEqual(['admins', 'none', 'none']);
    nommer(e.a, e.b, true);
    echanger(e.liste);
    suivre([e.a, e.b], { kind: 'admins' });
    expect(await etats()).toEqual(['admins', 'admins', 'none']);
    nommer(e.a, e.b, false);
    echanger(e.liste);
    expect(await etats()).toEqual(['admins', 'stopped', 'none']);
    nommer(e.a, e.b, true);
    echanger(e.liste);
    expect(await etats()).toEqual(['admins', 'admins', 'none']);
  });

  it('un ordinateur retiré ne se dit pas partagé, et sa personne reste administratrice', async () => {
    const { a, b, liste } = await administrateurs();
    a.changes.act([{ kind: 'device-remove', deviceId: b.deviceId, cut: {} }]);
    echanger(liste);
    expect(estAdmin(b)).toBe(true);
    expect(await b.app.call('portfolio.sharing')).toBe('none');
  });
});

describe('« À vérifier » pour le portefeuille', () => {
  it('coût d’une demande : un seul désaccord, dit avec sa devise, réglé et inscrit au Journal de la demande', async () => {
    const { a, b, c } = await administrateurs();
    const d = await demande(a, 'Refaire le portail');
    echanger([a, b]);
    await changer(a, d.id, { cost: 12000 });
    await changer(b, d.id, { cost: 15000.5, currency: 'CHF' });
    echanger([a, b]);
    const e = await seule(a);
    expect(e).toMatchObject({ kind: 'value', subject: 'Demande DEM-001 « Refaire le portail »', field: 'Coût prévu, Devise', projectId: null, itemId: null, actions: ['shown', 'other'] });
    expect(textes(e)).toEqual(['12\u00a0000,00 €', '15\u00a0000,50 CHF']);
    expect((await revoir(c)).total).toBe(0);
    await reprendre(a, e);
    echanger([a, b]);
    const [x, y] = [await lue(a, d.id), await lue(b, d.id)];
    expect([x.cost, x.currency]).toEqual([y.cost, y.currency]);
    expect(e.others[0]!.text).toContain(x.currency);
    expect((await revoir(b)).total).toBe(0);
    expect(journal(a, 'team.settled')).toMatchObject([{ entity_kind: 'portfolio_request', entity_id: d.id, project_id: null }]);
    // Le Journal du portefeuille reste sur l'ordinateur qui l'écrit.
    expect(journal(b, 'team.settled')).toEqual([]);
  });

  it('suite donnée et programme : dits avec les mots de l’écran, jamais un code ni un identifiant', async () => {
    const { a, b } = await administrateurs();
    const d = await demande(a, 'Refaire le portail');
    const [un, deux] = [await a.app.call('portfolio.saveProgram', { name: 'Accueil' }), await a.app.call('portfolio.saveProgram', { name: 'Numérique' })];
    echanger([a, b]);
    await changer(a, d.id, { programId: un.id, urgency: 'high' });
    await changer(b, d.id, { programId: deux.id, urgency: 'low' });
    echanger([a, b]);
    const { entries } = await revoir(a);
    expect(Object.fromEntries(entries.map((e) => [e.field, textes(e)]))).toEqual({ Programme: ['Accueil', 'Numérique'], Urgence: ['Faible', 'Forte'] });
    for (const e of entries) await a.app.call('team.settleReview', { id: e.id, mark: e.mark, choice: { kind: 'shown' } });
    echanger([a, b]);
    expect((await revoir(b)).total).toBe(0);

    for (const [p, outcome] of [[a, 'accepted'], [b, 'rejected']] as const) await p.app.call('portfolio.decideRequest', { id: d.id, rev: (await lue(p, d.id)).rev, outcome, note: 'Vu en comité.' });
    echanger([a, b]);
    const e = await seule(b);
    expect([e.field, ...textes(e)]).toEqual(['Statut', 'Acceptée', 'Refusée']);
    await reprendre(b, e);
    echanger([a, b]);
    expect((await lue(a, d.id)).status).toBe((await lue(b, d.id)).status);
    expect((await lue(a, d.id)).decisions).toHaveLength(2);
  });

  it('deux projets créés pour la même demande : chacun est nommé, ou dit absent', async () => {
    const { a, b } = await administrateurs();
    const d = await demande(a, 'Refaire le portail');
    const { rev } = await a.app.call('portfolio.decideRequest', { id: d.id, rev: d.rev, outcome: 'accepted', note: 'Oui.' });
    echanger([a, b]);
    for (const [p, name] of [[a, 'Portail d’Ana'], [b, 'Portail de Bao']] as const) {
      const { id } = await p.app.call('projects.create', { name, methodKey: 'builtin.simple' });
      await p.app.call('portfolio.convertRequest', { id: d.id, rev: p === a ? rev : (await lue(p, d.id)).rev, projectId: id });
    }
    echanger([a, b]);
    const e = await seule(a);
    expect([e.field, ...textes(e)]).toEqual(['Projet', 'Portail d’Ana', ABSENT_PROJECT]);
    await reprendre(a, e);
    echanger([a, b]);
    expect((await lue(a, d.id)).projectId).toBe((await lue(b, d.id)).projectId);
    expect([(await lue(a, d.id)).projectHere, (await lue(b, d.id)).projectHere].sort()).toEqual([false, true]);
  });

  it('essai de choix : chaque côté montre les choix qui lui sont propres, en toutes lettres', async () => {
    const { a, b, projet } = await administrateurs();
    const d = await demande(a, 'Refaire le portail');
    const essai = await a.app.call('portfolio.saveSelection', { name: 'Essai 1', budget: null, currency: '€', loadDays: null, entries: [] });
    echanger([a, b]);
    const garder = async (p: Poste, entries: unknown[]) => p.app.call('portfolio.saveSelection', { id: essai.id, rev: essai.rev, name: 'Essai 1', budget: null, currency: '€', loadDays: null, entries } as never);
    await garder(a, [{ kind: 'project', id: projet, mode: 'in', cost: 12000, loadDays: 5 }]);
    await garder(b, [{ kind: 'request', id: d.id, mode: 'out', cost: null, loadDays: null }]);
    echanger([a, b]);
    const e = await seule(a);
    expect([e.subject, e.field]).toEqual(['Essai de choix « Essai 1 »', 'Projets et demandes de l’essai']);
    expect(textes(e)).toEqual([
      'DEM-001 « Refaire le portail » : Toujours écarter\nSite public : Automatique',
      'Site public : Toujours retenir, coût 12\u00a0000,00, 5 j\nDEM-001 « Refaire le portail » : Automatique',
    ]);
  });

  it('même numéro sur deux ordinateurs : l’auteur du plus récent l’apprend, et le Journal de sa demande le garde', async () => {
    const { a, b } = await administrateurs();
    await demande(a, 'Celle d’Ana');
    await demande(b, 'Celle de Bao');
    echanger([a, b]);
    const vues = [a, b].map((p) => p.s.db.all('SELECT ref, title FROM portfolio_requests ORDER BY seq'));
    expect(vues[0]).toEqual(vues[1]);
    const avis = await Promise.all([a, b].map(async (p) => (await revoir(p)).entries.map((e) => ({ p, e }))));
    expect(avis.flat()).toHaveLength(1);
    const [{ p, e }] = avis.flat() as [{ p: Poste; e: TeamReviewEntry }];
    expect(e).toMatchObject({ kind: 'moved', actions: ['seen'], message: '« DEM-001 » était déjà pris par une saisie plus ancienne : c’est maintenant « DEM-002 ».' });
    await p.app.call('team.readReview', { entries: [{ id: e.id, mark: e.mark }] });
    expect((await revoir(p)).total).toBe(0);
    expect(journal(p, 'team.renumbered')).toMatchObject([{ entity_kind: 'portfolio_request', project_id: null }]);
  });

  it('note retirée d’un côté, changée de l’autre : la note se nomme par son critère et sa demande', async () => {
    const { a, b } = await administrateurs();
    const critere = await a.app.call('portfolio.saveCriterion', { name: 'Valeur', weight: 3, direction: 'higher_better', position: 0 } as never);
    const d = await demande(a, 'Refaire le portail');
    await a.app.call('portfolio.setRequestScore', { id: d.id, criterionId: critere.id, score: 2 });
    echanger([a, b]);
    await a.app.call('portfolio.setRequestScore', { id: d.id, criterionId: critere.id, score: 5 });
    await b.app.call('portfolio.setRequestScore', { id: d.id, criterionId: critere.id, score: 4 });
    echanger([a, b]);
    const e = await seule(a);
    expect([e.subject, e.field, ...textes(e)]).toEqual(['Note d’une demande « Valeur », dans DEM-001 « Refaire le portail »', 'Note (1 à 5)', '4', '5']);
  });

  it('qui n’est plus administrateur ne voit plus les désaccords, apprend le refus de sa saisie, et la propose à nouveau s’il le redevient', async () => {
    const { a, b, c, liste } = await administrateurs();
    const d = await demande(a, 'Refaire le portail');
    echanger([a, b]);
    await changer(a, d.id, { owner: 'Ana' });
    await changer(b, d.id, { owner: 'Bao' });
    echanger([a, b]);
    expect((await seule(b)).field).toBe('Responsable');

    // Bao, coupé des autres, écrit encore pendant qu'Ana le retire des administrateurs.
    nommer(a, b, false);
    await changer(b, d.id, { sponsor: 'Le comité' });
    echanger(liste);
    expect((await seule(a)).field).toBe('Responsable');
    const refus = await seule(b);
    expect(refus).toMatchObject({ kind: 'refused', subject: 'Demande DEM-001 « Refaire le portail »', projectName: null, actions: ['seen'], lines: [{ label: 'Sponsor pressenti', text: 'Le comité', now: '' }] });
    expect(refus.message).toContain('Votre saisie n’est pas dans le portefeuille ; elle est gardée ici.');
    expect(refus.message).not.toMatch(/projet|proposez/i);
    for (const phrase of phrases(refus)) expect(phrase.split(/\s+/).length, phrase).toBeLessThanOrEqual(25);
    expect((await revoir(c)).total).toBe(0);
    expect((await lue(b, d.id)).sponsor).toBe('');

    nommer(a, b, true);
    echanger(liste);
    const { entries } = await revoir(b);
    const encore = entries.find((e) => e.kind === 'refused')!;
    expect(encore.actions).toEqual(['again', 'seen']);
    await b.app.call('team.proposeAgain', { id: encore.id, mark: encore.mark });
    echanger([a, b]);
    expect((await lue(a, d.id)).sponsor).toBe('Le comité');
    expect((await seule(b)).field).toBe('Responsable');
  });

  it('demande, mise de côté et décision refusées : ce qui était saisi se lit, sans les cases laissées vides', async () => {
    const { a, b, liste } = await administrateurs();
    const programme = await a.app.call('portfolio.saveProgram', { name: 'Accueil' });
    const d = await demande(a, 'Refaire le portail');
    echanger([a, b]);
    nommer(a, b, false);
    await b.app.call('portfolio.createRequest', { title: 'Nouvelle borne', need: 'File d’attente trop longue.' });
    await b.app.call('portfolio.archiveProgram', { id: programme.id, archived: true });
    await b.app.call('portfolio.decideRequest', { id: d.id, rev: (await lue(b, d.id)).rev, outcome: 'rejected', note: 'Trop cher.' });
    echanger(liste);
    const { entries } = await revoir(b);
    const dit = Object.fromEntries(entries.map((e) => [e.subject, e.lines.map((l) => `${l.label} : ${l.text}`)]));
    expect(dit).toEqual({
      'Demande DEM-002 « Nouvelle borne »': ['Intitulé : Nouvelle borne', 'Besoin exprimé : File d’attente trop longue.', 'Urgence : Normale', 'Statut : Reçue'],
      'Programme « Accueil »': ['Mise de côté : Oui'],
      'Demande DEM-001 « Refaire le portail »': [
        'Statut : Refusée',
        'Décision sur une demande, dans DEM-001 « Refaire le portail » : Suite donnée : Refusée',
        'Décision sur une demande, dans DEM-001 « Refaire le portail » : Justification : Trop cher.',
      ],
    });
    // Redevenu administrateur : la demande se propose à nouveau, une décision datée se refait à la main.
    nommer(a, b, true);
    echanger(liste);
    const actions = Object.fromEntries((await revoir(b)).entries.map((e) => [e.subject, e.actions]));
    expect(actions).toEqual({ 'Demande DEM-002 « Nouvelle borne »': ['again', 'seen'], 'Programme « Accueil »': ['again', 'seen'], 'Demande DEM-001 « Refaire le portail »': ['seen'] });
  });
});
