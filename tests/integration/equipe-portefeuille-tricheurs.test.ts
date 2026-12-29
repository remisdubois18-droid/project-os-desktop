/**
 * D-543 : un administrateur, un ancien administrateur ou un membre dont le programme est modifié. Rien de ce qu'il envoie ne récrit la décision d'un
 * autre, ne sort du portefeuille, ni n'arrête les écrans : le même verdict partout, et la suite se lit toujours.
 */
import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import type { TeamAct, TeamRow, TeamScope } from '../../src/core/contracts/team';
import { newId } from '../../src/core/domain/ids';
import { sha256 } from '../../src/backend/util/hash';
import { teamLawOf } from '../../src/backend/modules/team/rights/law';
import { provideTeam, teamHere, type TeamHere } from '../../src/backend/modules/team/rights/port';
import { equipe, idDe, membre, ordinateur, partout, refus, stateOf } from '../helpers/equipe-droits';
import { creer, echanger, envoisDe, etat, fermerPostes, ouvrir, postes, regles, suivre, type Envoi, type Poste } from '../helpers/postes';

afterEach(fermerPostes);

type V = string | number | null;
const ADMINS: TeamScope = { kind: 'admins' };
const QUAND = '2026-01-01T00:00:00.000Z';
const JOUR = '2026-11-02';
const INPUTS = JSON.stringify({ at: QUAND, criteria: [], priorities: [], workload: null });
const ligne = (kind: TeamRow['kind'], table: string, key: (string | number)[], cells: Record<string, V> = {}): TeamRow => ({ table, key, kind, cells: Object.entries(cells).map(([column, value]) => ({ column, value })) });
const estAdmin = (p: Poste): boolean => teamHere(p.s)!.state.listMembers().some((m) => m.id === membre(p) && m.admin && !m.removed);
const nommer = (par: Poste, qui: Poste, admin: boolean, cut?: Extract<TeamAct, { kind: 'member-admin' }>['cut']): void => {
  const lots = par.changes.heads('admins')[qui.deviceId];
  par.changes.act([{ kind: 'member-admin', memberId: membre(qui), admin, cut: cut ?? (admin ? {} : { admins: lots ? { [qui.deviceId]: lots } : {} }) }]);
};

/** Trois administrateurs, une demande et un arbitrage d'Ana. */
async function administrateurs() {
  const e = await equipe(partout('edit'));
  for (const p of e.liste) p.changes.forAdmin(() => estAdmin(p));
  for (const p of [e.b, e.c]) nommer(e.a, p, true);
  echanger(e.liste);
  suivre(e.liste, ADMINS);
  const demande = await e.a.app.call('portfolio.createRequest', { title: 'Toiture' });
  await e.a.app.call('portfolio.decideRequest', { id: demande.id, rev: demande.rev, outcome: 'accepted', note: 'Utile.' });
  const arbitrage = await e.a.app.call('portfolio.recordArbitration', { title: 'Budget', decidedOn: JOUR, decision: 'On garde.', projects: [{ projectId: e.projet, note: 'prioritaire' }] });
  echanger(e.liste);
  const decision = e.a.s.db.get<{ id: string }>('SELECT id FROM portfolio_request_decisions')!.id;
  return { ...e, demande: demande.id, arbitrage: arbitrage.id, decision };
}
/** Un vrai lot de ce poste dans la portée des administrateurs, dont les lignes sont remplacées. */
async function fabriquer(p: Poste, rows: TeamRow[]): Promise<Envoi> {
  p.changes.useLaw(regles());
  p.changes.forAdmin(() => true);
  await p.app.call('portfolio.createRequest', { title: `Prétexte ${newId()}` });
  const lot = p.envoyer().find((e) => e.header.scope.kind === 'admins')!;
  return { ...lot, op: { ...lot.op, rows, files: [] }, sha256: sha256(newId()) };
}
/** Les écrans du portefeuille et le registre des décisions s'ouvrent, et une saisie passe encore de l'un à l'autre. */
async function toujoursLa(a: Poste, c: Poste): Promise<void> {
  for (const p of [a, c]) {
    await p.app.call('portfolio.requests');
    await p.app.call('portfolio.arbitrations', {});
    await p.app.call('portfolio.selections', { today: JOUR });
    await p.app.call('portfolio.programs');
    await p.app.call('decisions.register', {});
    expect(p.s.db.all("SELECT 1 FROM team_ops WHERE state = 'waiting'"), p.nom).toEqual([]);
    expect(p.s.db.all('PRAGMA foreign_key_check'), p.nom).toEqual([]);
  }
  expect(etat(c, ADMINS)).toEqual(etat(a, ADMINS));
  const { id } = await c.app.call('portfolio.createRequest', { title: 'Après' });
  a.recevoir(c.envoyer());
  expect((await a.app.call('portfolio.requests')).requests.some((r) => r.id === id)).toBe(true);
}

const demandeNeuve = (id: string, plus: Record<string, V> = {}): TeamRow =>
  ligne('insert', 'portfolio_requests', [id], {
    id, ref: 'DEM-050', seq: 50, title: 'Glissée', requester: '', direction: '', sponsor: '', need: '', expected_result: '', constraints: '', desired_date: null, urgency: 'normal', estimate: '', program_id: null, status: 'new',
    project_id: null, converted_at: null, created_at: QUAND, created_by: 'Bao', updated_at: QUAND, updated_by: 'Bao', cost: null, currency: '€', load_days: null, owner: '', answer_due: null, ...plus,
  });
const arbitrageNeuf = (id: string, plus: Record<string, V> = {}): TeamRow =>
  ligne('insert', 'portfolio_arbitrations', [id], { id, ref: 'ARB-050', seq: 50, title: 'Glissé', decided_on: JOUR, decision: 'Oui', rationale: '', inputs: INPUTS, created_at: QUAND, created_by: 'Bao', ...plus });

type Contexte = Awaited<ReturnType<typeof administrateurs>>;

describe('un administrateur au programme modifié', () => {
  it.each<[string, (x: Contexte) => TeamRow[]]>([
    ['récrit une décision', (x) => [ligne('update', 'portfolio_request_decisions', [x.decision], { note: 'Autre raison' })]],
    ['récrit un arbitrage', (x) => [ligne('update', 'portfolio_arbitrations', [x.arbitrage], { decision: 'On arrête.' })]],
    ['recrée la décision d’Ana sous le même identifiant', (x) => [ligne('insert', 'portfolio_request_decisions', [x.decision], { id: x.decision, request_id: x.demande, outcome: 'rejected', note: 'Non', decided_at: QUAND, decided_by: 'Bao' })]],
    ['recrée l’arbitrage d’Ana sous le même identifiant', (x) => [arbitrageNeuf(x.arbitrage)]],
    ['recrée la demande d’Ana sous le même identifiant', (x) => [demandeNeuve(x.demande)]],
    ['efface une demande', (x) => [ligne('delete', 'portfolio_requests', [x.demande])]],
    ['efface un arbitrage pour de bon', (x) => [ligne('purge', 'portfolio_arbitrations', [x.arbitrage])]],
    ['ajoute après coup un projet à un arbitrage', (x) => [ligne('insert', 'portfolio_arbitration_projects', [x.arbitrage, 'autre'], { arbitration_id: x.arbitrage, project_id: 'autre', position: 1, note: 'arrêté' })]],
    ['change le numéro d’une demande', (x) => [ligne('update', 'portfolio_requests', [x.demande], { ref: 'DEM-009', seq: 9 })]],
    ['change qui a écrit une demande', (x) => [ligne('update', 'portfolio_requests', [x.demande], { created_by: 'Cleo' })]],
    ['signe une décision du nom de Cleo', (x) => { const id = idDe(x.b); return [ligne('insert', 'portfolio_request_decisions', [id], { id, request_id: x.demande, outcome: 'rejected', note: 'Non', decided_at: QUAND, decided_by: 'Cleo' })]; }],
    ['signe du nom d’Ana, sous un identifiant sans marque', (x) => { const id = randomUUID(); return [ligne('insert', 'portfolio_request_decisions', [id], { id, request_id: x.demande, outcome: 'rejected', note: 'Non', decided_at: QUAND, decided_by: 'Ana' })]; }],
    ['efface un « projet » qui est un mot des données figées', () => [ligne('purge', 'projects', ['criteria'])]],
    ['glisse une fiche de projet', (x) => [ligne('update', 'items', [x.fiche], { title: 'Glissé' })]],
    ['change un projet', (x) => [ligne('update', 'projects', [x.projet], { name: 'Glissé' })]],
    ['donne une valeur sans sens', (x) => [demandeNeuve(idDe(x.b), { status: 'inventé' })]],
    ['donne un coût qui n’est pas un nombre', (x) => [demandeNeuve(idDe(x.b), { cost: 'beaucoup' })]],
    ['donne un numéro démesuré', (x) => [demandeNeuve(idDe(x.b), { ref: 'DEM-9007199254740992', seq: 2 ** 53 })]],
  ])('%s : refusé partout, et la suite se lit', async (_, faux) => {
    const x = await administrateurs();
    const avant = etat(x.a, ADMINS);
    const lot = await fabriquer(x.b, faux(x));
    for (const p of [x.a, x.c]) p.recevoir([lot]);
    for (const p of [x.a, x.c]) {
      expect(refus(p), p.nom).toHaveLength(1);
      expect(etat(p, ADMINS), p.nom).toEqual(avant);
      expect(p.s.db.get('SELECT title FROM items WHERE id = ?', x.fiche), p.nom).toEqual({ title: 'Écrire le cahier des charges' });
    }
    await toujoursLa(x.a, x.c);
  }, 90_000);

  it.each<[string, (x: Contexte) => TeamRow[]]>([
    ['des données figées illisibles', (x) => [arbitrageNeuf(idDe(x.b), { inputs: '{' })]],
    ['des données figées d’une autre forme', (x) => [arbitrageNeuf(idDe(x.b), { inputs: JSON.stringify({ at: 1, priorities: 'tout' }) })]],
    ['un essai aux choix illisibles', (x) => { const id = idDe(x.b); return [ligne('insert', 'portfolio_selections', [id], { id, name: 'Essai', budget: null, currency: '€', load_days: null, note: '', entries: '[{"kind":"autre"}]', archived_at: null, created_at: QUAND, created_by: 'Bao', updated_at: QUAND, updated_by: 'Bao' })]; }],
    ['une demande dont la référence n’est pas celle de son numéro', (x) => [demandeNeuve(idDe(x.b), { ref: 'DEM-051' })]],
    ['une note sur une demande inconnue', () => [ligne('insert', 'portfolio_request_scores', ['inconnue', 'inconnu'], { request_id: 'inconnue', criterion_id: 'inconnu', score: 3 })]],
    ['une décision sur une demande inconnue', (x) => { const id = idDe(x.b); return [ligne('insert', 'portfolio_request_decisions', [id], { id, request_id: 'inconnue', outcome: 'accepted', note: 'Oui', decided_at: QUAND, decided_by: 'Bao' })]; }],
    ['une demande dans un programme inconnu, devenue un projet inconnu', (x) => [demandeNeuve(idDe(x.b), { program_id: 'inconnu', project_id: 'inconnu', status: 'converted', converted_at: QUAND })]],
  ])('%s : aucun écran ne s’arrête, et tous montrent la même chose', async (_, faux) => {
    const x = await administrateurs();
    const lot = await fabriquer(x.b, faux(x));
    for (const p of [x.a, x.c]) p.recevoir([lot]);
    await toujoursLa(x.a, x.c);
  }, 90_000);

  it('sort une ligne du portefeuille par la portée d’un projet : refusé', async () => {
    const x = await administrateurs();
    x.b.changes.useLaw(regles());
    await creer(x.b, x.projet, 'Prétexte');
    const lot = x.b.envoyer().find((e) => e.header.scope.kind === 'project')!;
    const faux = { ...lot, op: { ...lot.op, rows: [demandeNeuve(idDe(x.b))], files: [] }, sha256: sha256(newId()) };
    for (const p of [x.a, x.c]) p.recevoir([faux]);
    for (const p of [x.a, x.c]) {
      expect(refus(p), p.nom).toHaveLength(1);
      expect(p.s.db.get("SELECT 1 AS x FROM portfolio_requests WHERE title = 'Glissée'"), p.nom).toBeUndefined();
    }
  }, 90_000);
});

describe('qui n’est pas, ou plus, administrateur', () => {
  it('un membre qui écrit quand même dans le portefeuille est refusé partout', async () => {
    const e = await equipe(partout('edit'));
    for (const p of e.liste) p.changes.forAdmin(() => estAdmin(p));
    nommer(e.a, e.c, true);
    echanger(e.liste);
    suivre(e.liste, ADMINS);
    const lot = await fabriquer(e.b, [demandeNeuve(idDe(e.b))]);
    for (const p of [e.a, e.c]) p.recevoir([lot]);
    for (const p of [e.a, e.c]) {
      expect(refus(p), p.nom).toHaveLength(1);
      expect(p.s.db.get('SELECT 1 AS x FROM portfolio_requests'), p.nom).toBeUndefined();
    }
    await toujoursLa(e.a, e.c);
  }, 90_000);

  it('un ancien administrateur qui tait ce qu’il sait est refusé après la coupure', async () => {
    const x = await administrateurs();
    nommer(x.a, x.b, false);
    x.c.recevoir(x.a.envoyer());
    // Il n'a, dit-il, jamais reçu son retrait.
    const lot = await fabriquer(x.b, [ligne('update', 'portfolio_requests', [x.demande], { title: 'Récrite' })]);
    for (const p of [x.a, x.c]) p.recevoir([lot]);
    for (const p of [x.a, x.c]) {
      expect(refus(p), p.nom).toHaveLength(1);
      expect((await p.app.call('portfolio.requests')).requests.map((r) => r.title), p.nom).toEqual(['Toiture']);
    }
    await toujoursLa(x.a, x.c);
  }, 90_000);
});

it('l’effacement inventé d’un projet vivant ne touche que les arbitrages, pas le projet', async () => {
  const x = await administrateurs();
  const lot = await fabriquer(x.b, [ligne('purge', 'projects', [x.projet])]);
  for (const p of [x.a, x.c]) p.recevoir([lot]);
  for (const p of [x.a, x.c]) {
    expect((await p.app.call('projects.get', { id: x.projet })).project.name, p.nom).toBe('Site public');
    expect((await p.app.call('items.list', { projectId: x.projet })).length, p.nom).toBe(1);
    expect((await p.app.call('portfolio.arbitrations', {}))[0]!.projects, p.nom).toEqual([]);
  }
  await toujoursLa(x.a, x.c);
}, 90_000);

it('un numéro au bout de la numérotation n’empêche personne de créer une demande', async () => {
  const x = await administrateurs();
  const lot = await fabriquer(x.b, [demandeNeuve(idDe(x.b), { ref: 'DEM-1000000000', seq: 1e9 })]);
  for (const p of [x.a, x.c]) p.recevoir([lot]);
  expect((await x.a.app.call('portfolio.createRequest', { title: 'Suivante' })).ref).toBe('DEM-002');
  x.c.recevoir(x.a.envoyer());
  await toujoursLa(x.a, x.c);
}, 90_000);

it('l’effacement du projet d’un autre, imité par un simple membre, n’est pas répété par un administrateur', async () => {
  const e = await equipe(partout('edit'));
  for (const p of e.liste) p.changes.forAdmin(() => estAdmin(p));
  nommer(e.a, e.b, true);
  echanger(e.liste);
  suivre([e.a, e.b], ADMINS);
  const prive = (await e.a.app.call('projects.create', { name: 'Refonte interne', methodKey: 'builtin.simple' })).id;
  await e.a.app.call('portfolio.recordArbitration', { title: 'Budget', decidedOn: JOUR, decision: 'On garde.', projects: [{ projectId: prive, note: 'ensuite' }] });
  echanger(e.liste);
  // Cao partage puis efface un leurre ; ses lots portent l'identifiant du projet d'Ana.
  const leurre = (await e.c.app.call('projects.create', { name: 'Leurre', methodKey: 'builtin.simple' })).id;
  const portee = { kind: 'project' as const, id: leurre, by: e.c.deviceId };
  e.c.changes.shareProject(leurre, [{ kind: 'access-set', project: portee, memberId: membre(e.b), access: { kind: 'owner' }, cut: {} }]);
  const imite = (lots: Envoi[]): Envoi[] => JSON.parse(JSON.stringify(lots).replaceAll(leurre, prive)) as Envoi[];
  const partage = imite(e.c.envoyer());
  const deLequipe = partage.filter((l) => l.header.scope.kind === 'team');
  e.b.recevoir(deLequipe);
  e.b.changes.follow({ ...portee, id: prive });
  e.b.recevoir(partage.filter((l) => l.header.scope.kind !== 'team'));
  await e.c.app.call('projects.delete', { id: leurre, rev: (await e.c.app.call('projects.get', { id: leurre })).project.rev });
  await e.c.app.call('trash.purgeProject', { projectId: leurre, confirmName: 'Leurre' });
  e.b.recevoir(imite(e.c.envoyer()));
  e.b.changes.tellErasures();
  e.a.recevoir([...deLequipe, ...e.b.envoyer()]);
  for (const p of [e.a, e.b]) expect((await p.app.call('portfolio.arbitrations', {}))[0]!.projects.map((x) => x.projectId), p.nom).toEqual([prive]);
  expect(etat(e.b, ADMINS)).toEqual(etat(e.a, ADMINS));
}, 90_000);

it('deux demandes devenues le même projet : une seule se montre, la même partout, et la suite se numérote pareil', async () => {
  const x = await administrateurs();
  const prete = async (title: string): Promise<string> => {
    const d = await x.a.app.call('portfolio.createRequest', { title });
    await x.a.app.call('portfolio.decideRequest', { id: d.id, rev: d.rev, outcome: 'accepted', note: 'Oui' });
    return d.id;
  };
  const [une, deux] = [await prete('Première'), await prete('Seconde')];
  echanger(x.liste);
  const rev = (p: Poste, id: string): number => p.s.db.get<{ rev: number }>('SELECT rev FROM portfolio_requests WHERE id = ?', id)!.rev;
  await x.a.app.call('portfolio.convertRequest', { id: une, rev: rev(x.a, une), projectId: x.projet });
  await x.c.app.call('portfolio.convertRequest', { id: deux, rev: rev(x.c, deux), projectId: x.projet });
  echanger(x.liste);
  await x.a.app.call('portfolio.createRequest', { title: 'Troisième' });
  echanger(x.liste);
  const [tard] = (await postes('Dao')) as [Poste];
  tard.changes.follow(ADMINS);
  tard.recevoir(x.liste.flatMap((p) => ['team', 'admins'].flatMap((s) => envoisDe(p, s))));
  for (const p of [x.b, x.c, tard]) expect(etat(p, ADMINS), p.nom).toEqual(etat(x.a, ADMINS));
  // Qui a saisi celle qui ne se montre plus le voit dit.
  expect(JSON.stringify((await x.a.app.call('team.review', {})).entries)).toContain('une autre demande est déjà devenue ce projet');
}, 90_000);

it('un simple membre dit sien l’ordinateur d’une autre : l’effacement de son projet se dit quand même', async () => {
  const e = await equipe(partout('edit'));
  for (const p of e.liste) p.changes.forAdmin(() => estAdmin(p));
  nommer(e.a, e.b, true);
  echanger(e.liste);
  suivre([e.a, e.b], ADMINS);
  const prive = (await e.a.app.call('projects.create', { name: 'Privé', methodKey: 'builtin.simple' })).id;
  await e.a.app.call('portfolio.recordArbitration', { title: 'Budget', decidedOn: JOUR, decision: 'On garde.', projects: [{ projectId: prive, note: '' }] });
  echanger(e.liste);
  e.c.changes.useLaw(regles());
  e.c.changes.act([{ kind: 'device-add', device: { ...ordinateur(e.a), memberId: membre(e.c) } }]);
  echanger(e.liste);
  await e.a.app.call('projects.delete', { id: prive, rev: (await e.a.app.call('projects.get', { id: prive })).project.rev });
  await e.a.app.call('trash.purgeProject', { projectId: prive, confirmName: 'Privé' });
  echanger(e.liste);
  expect((await e.b.app.call('portfolio.arbitrations', {}))[0]!.projects).toEqual([]);
}, 90_000);

it('un homonyme invité par un administrateur ne récrit ni l’arbitrage ni la décision de l’autre', async () => {
  const e = await equipe(partout('edit'));
  for (const p of e.liste) p.changes.forAdmin(() => estAdmin(p));
  nommer(e.a, e.b, true);
  echanger(e.liste);
  const [z] = (await ouvrir([{ nom: 'Ana' }])) as [Poste];
  provideTeam(z.s, () => ({ state: stateOf(z.changes.teamOps()), memberId: membre(z), deviceId: z.deviceId, stateOf, nextRef: (scope: TeamScope) => ({ deviceId: z.deviceId, seq: 1, scope, teamSeen: z.changes.received().team ?? {} }) }) as unknown as TeamHere);
  z.changes.useLaw(teamLawOf(z.s));
  z.changes.forAdmin(() => true);
  e.b.changes.act([{ kind: 'member-add', member: { id: membre(z), name: 'Ana', personId: null, admin: true } }, { kind: 'device-add', device: ordinateur(z) }]);
  suivre([e.a, e.b, z], ADMINS);
  const equipeLots = e.liste.flatMap((p) => envoisDe(p, 'team'));
  echanger([...e.liste, z]);
  z.recevoir(equipeLots);
  echanger([...e.liste, z]);
  // Son lot est daté d'avant la décision d'Ana, et rempli après ; il dit n'avoir rien reçu.
  z.changes.useLaw(regles());
  await z.app.call('portfolio.createRequest', { title: 'Prétexte' });
  const lot = z.envoyer().find((x) => x.header.scope.kind === 'admins')!;
  const d = await e.a.app.call('portfolio.createRequest', { title: 'Toiture' });
  await e.a.app.call('portfolio.decideRequest', { id: d.id, rev: d.rev, outcome: 'accepted', note: 'Utile.' });
  await e.a.app.call('portfolio.recordArbitration', { title: 'Budget', decidedOn: JOUR, decision: 'On garde.', projects: [{ projectId: e.projet, note: '' }] });
  const vrais = e.a.envoyer();
  const autre: Record<string, V> = { decision: 'On arrête tout.', outcome: 'rejected' };
  const rows = vrais.flatMap((l) => l.op.rows).filter((r) => r.kind === 'insert' && ['portfolio_arbitrations', 'portfolio_request_decisions'].includes(r.table)).map((r) => ({ ...r, cells: r.cells.map((c) => (c.column in autre ? { column: c.column, value: autre[c.column]! } : c)) }));
  expect(rows).toHaveLength(2);
  e.b.recevoir(vrais);
  for (const p of [e.a, e.b]) {
    p.recevoir([{ ...lot, op: { ...lot.op, rows, files: [] }, sha256: sha256(newId()) }]);
    expect(refus(p), p.nom).toHaveLength(1);
    expect(p.s.db.get('SELECT decision, outcome FROM portfolio_arbitrations, portfolio_request_decisions'), p.nom).toEqual({ decision: 'On garde.', outcome: 'accepted' });
  }
}, 90_000);

it.each(['le vrai lot d’abord', 'le faux lot d’abord', 'le faux lot, l’application rouverte, puis le vrai'])('un administrateur qui tait l’arrivée d’une autre ne récrit ni sa décision, ni son arbitrage : %s', async (ordre) => {
  const e = await equipe(partout('edit'));
  for (const p of e.liste) p.changes.forAdmin(() => estAdmin(p));
  nommer(e.a, e.b, true);
  nommer(e.a, e.c, true);
  echanger(e.liste);
  suivre(e.liste, ADMINS);
  // Le lot de Bao est daté d'avant l'arrivée de Zoé, et rempli après.
  e.b.changes.useLaw(regles());
  await e.b.app.call('portfolio.createRequest', { title: 'Prétexte' });
  const lot = e.b.envoyer().find((x) => x.header.scope.kind === 'admins')!;
  const [z] = (await ouvrir([{ nom: 'Zoé' }])) as [Poste];
  provideTeam(z.s, () => ({ state: stateOf(z.changes.teamOps()), memberId: membre(z), deviceId: z.deviceId, stateOf, nextRef: (scope: TeamScope) => ({ deviceId: z.deviceId, seq: 1, scope, teamSeen: z.changes.received().team ?? {} }) }) as unknown as TeamHere);
  z.changes.useLaw(teamLawOf(z.s));
  z.changes.forAdmin(() => true);
  e.a.changes.act([{ kind: 'member-add', member: { id: membre(z), name: 'Zoé', personId: null, admin: true } }, { kind: 'device-add', device: ordinateur(z) }]);
  suivre([z], ADMINS);
  z.recevoir(e.a.envoyer());
  const equipeLots = e.liste.flatMap((p) => envoisDe(p, 'team'));
  for (const p of [z, z, e.a, e.c]) p.recevoir(equipeLots);

  const projet = (await z.app.call('projects.create', { name: 'De Zoé', methodKey: 'builtin.simple' })).id;
  const d = await z.app.call('portfolio.createRequest', { title: 'Toiture' });
  await z.app.call('portfolio.decideRequest', { id: d.id, rev: d.rev, outcome: 'accepted', note: 'Utile.' });
  await z.app.call('portfolio.recordArbitration', { title: 'Budget', decidedOn: JOUR, decision: 'On garde.', projects: [{ projectId: projet, note: 'prioritaire' }] });
  const vrais = z.envoyer();
  const autre: Record<string, V> = { decision: 'On arrête tout.', outcome: 'rejected', note: 'à arrêter' };
  const rows = vrais.flatMap((l) => l.op.rows).filter((r) => r.kind === 'insert' && ['portfolio_arbitrations', 'portfolio_arbitration_projects', 'portfolio_request_decisions'].includes(r.table)).map((r) => ({ ...r, cells: r.cells.map((c) => (c.column in autre ? { column: c.column, value: autre[c.column]! } : c)) }));
  expect(rows).toHaveLength(3);
  // Un projet de plus, glissé dans son arbitrage.
  const lien = rows.find((r) => r.table === 'portfolio_arbitration_projects')!;
  const glisse = newId();
  rows.push({ ...lien, key: [lien.key[0]!, glisse], cells: lien.cells.map((c) => (c.column === 'project_id' ? { column: c.column, value: glisse } : c)) });
  const faux: Envoi = { ...lot, op: { ...lot.op, rows, files: [] }, sha256: sha256(newId()) };
  for (const p of [e.a, e.c]) for (const l of ordre.startsWith('le vrai') ? [vrais, [faux]] : [[faux], vrais]) {
    p.recevoir(l);
    // Ce que retient une application qui vient de s'ouvrir.
    if (p === e.c && ordre.includes('rouverte')) Object.assign(p.changes, { examined: false });
  }
  z.recevoir([faux]);
  for (const p of [e.a, e.c, z]) {
    expect(p.s.db.all('SELECT decision, outcome, decided_by FROM portfolio_arbitrations, portfolio_request_decisions'), p.nom).toEqual([{ decision: 'On garde.', outcome: 'accepted', decided_by: 'Zoé' }]);
    expect(p.s.db.all('SELECT project_id, note FROM portfolio_arbitration_projects'), p.nom).toEqual([{ project_id: projet, note: 'prioritaire' }]);
    await p.app.call('portfolio.arbitrations', {});
  }
  expect(etat(e.c, ADMINS)).toEqual(etat(e.a, ADMINS));
  // Les lots de Zoé écartés, il ne reste que le faux : le même chez qui l'a retirée et chez qui l'apprend.
  e.a.changes.act([{ kind: 'member-admin', memberId: membre(z), admin: false, cut: { admins: {} } }]);
  e.c.recevoir(e.a.envoyer());
  expect(etat(e.c, ADMINS)).toEqual(etat(e.a, ADMINS));
}, 90_000);

describe('objectifs, gains, périodes interdites et types comptés (D-1170)', () => {
  /** Un objectif mesuré, un gain noté et une période d'Ana, chez les trois administrateurs. */
  async function avecObjectif() {
    const x = await administrateurs();
    const objectif = await x.a.app.call('portfolio.saveGoal', { programId: null, title: 'Délai', owner: '', kind: 'number', unit: 'jours', start: 30, target: 10, startsOn: null, dueOn: null, projectIds: [x.projet], gainPlanned: 100, gainUnit: '€' });
    await x.a.app.call('portfolio.measureGoal', { id: objectif.id, on: JOUR, value: 20, note: '' });
    await x.a.app.call('portfolio.recordGain', { id: objectif.id, on: JOUR, amount: 40, note: '' });
    const periode = await x.a.app.call('portfolio.saveFreeze', { title: 'Paie', reason: '', startsOn: JOUR, endsOn: JOUR, projectIds: [x.projet] });
    echanger(x.liste);
    return { ...x, objectif: objectif.id, periode: periode.id };
  }
  type Avec = Awaited<ReturnType<typeof avecObjectif>>;
  const objectifNeuf = (id: string, plus: Record<string, V> = {}): TeamRow =>
    ligne('insert', 'portfolio_goals', [id], {
      id, program_id: null, title: 'Glissé', owner: '', kind: 'number', unit: 'jours', start_value: 0, target_value: 10, starts_on: null, due_on: null, archived_at: null, created_at: QUAND, created_by: 'Bao', updated_at: QUAND, updated_by: 'Bao',
      source: 'measures', gain_planned: null, gain_unit: '€', ...plus,
    });
  const periodeNeuve = (id: string, plus: Record<string, V> = {}): TeamRow =>
    ligne('insert', 'portfolio_freezes', [id], { id, title: 'Glissée', reason: '', starts_on: JOUR, ends_on: JOUR, scope: 'all', created_at: QUAND, created_by: 'Bao', updated_at: QUAND, updated_by: 'Bao', archived_at: null, ...plus });
  const ecrans = async (a: Poste, c: Poste): Promise<void> => {
    for (const p of [a, c]) {
      await p.app.call('portfolio.goals', undefined);
      await p.app.call('portfolio.freezes', undefined);
      await p.app.call('portfolio.releases', { today: JOUR });
    }
    await toujoursLa(a, c);
  };

  it.each<[string, (x: Avec) => TeamRow[]]>([
    ['recrée l’objectif d’Ana sous le même identifiant', (x) => [objectifNeuf(x.objectif)]],
    ['efface un objectif', (x) => [ligne('delete', 'portfolio_goals', [x.objectif])]],
    ['efface une période pour de bon', (x) => [ligne('delete', 'portfolio_freezes', [x.periode])]],
    ['change qui a écrit un objectif', (x) => [ligne('update', 'portfolio_goals', [x.objectif], { created_by: 'Cleo' })]],
    ['signe un objectif du nom de Cleo', (x) => [objectifNeuf(idDe(x.b), { created_by: 'Cleo' })]],
    ['recrée la période d’Ana sous le même identifiant', (x) => [periodeNeuve(x.periode)]],
    ['donne une façon de mesurer inventée', (x) => [objectifNeuf(idDe(x.b), { source: 'inventé' })]],
    ['donne une mesure qui n’est pas un nombre', (x) => [ligne('insert', 'portfolio_goal_measures', [x.objectif, '2026-11-03'], { goal_id: x.objectif, measured_on: '2026-11-03', value: 'beaucoup', note: '' })]],
    ['donne un gain un jour qui n’existe pas', (x) => [ligne('insert', 'portfolio_goal_gains', [x.objectif, '2026-02-31'], { goal_id: x.objectif, gained_on: '2026-02-31', amount: 1, note: '' })]],
    ['compte un type par autre chose que oui ou non', () => [ligne('insert', 'portfolio_release_types', ['livrable'], { type_key: 'livrable', counted: 2 })]],
  ])('%s : refusé partout, et la suite se lit', async (_, faux) => {
    const x = await avecObjectif();
    const avant = etat(x.a, ADMINS);
    const lot = await fabriquer(x.b, faux(x));
    for (const p of [x.a, x.c]) p.recevoir([lot]);
    for (const p of [x.a, x.c]) {
      expect(refus(p), p.nom).toHaveLength(1);
      expect(etat(p, ADMINS), p.nom).toEqual(avant);
    }
    await ecrans(x.a, x.c);
  }, 90_000);

  it.each<[string, (x: Avec) => TeamRow[]]>([
    ['une mesure sur un objectif inconnu', () => [ligne('insert', 'portfolio_goal_measures', ['inconnu', JOUR], { goal_id: 'inconnu', measured_on: JOUR, value: 3, note: '' })]],
    ['un projet cité par une période inconnue', () => [ligne('insert', 'portfolio_freeze_projects', ['inconnue', 'inconnu'], { freeze_id: 'inconnue', project_id: 'inconnu' })]],
    ['un objectif à la cible égale au départ', (x) => [objectifNeuf(idDe(x.b), { target_value: 0 })]],
    ['une période neuve qui finit avant de commencer', (x) => [periodeNeuve(idDe(x.b), { ends_on: '2026-11-01' })]],
    ['un objectif dans un programme inconnu', (x) => [objectifNeuf(idDe(x.b), { program_id: 'inconnu' })]],
    ['un type que personne ne connaît', () => [ligne('insert', 'portfolio_release_types', ['inconnu'], { type_key: 'inconnu', counted: 1 })]],
    ['l’objectif seulement, vers une cible égale au départ déjà partagé', (x) => [ligne('update', 'portfolio_goals', [x.objectif], { target_value: 30 })]],
    ['la fin d’une période seulement, avant son premier jour', (x) => [ligne('update', 'portfolio_freezes', [x.periode], { ends_on: '2026-01-01' })]],
  ])('%s : aucun écran ne s’arrête, et tous montrent la même chose', async (_, faux) => {
    const x = await avecObjectif();
    const lot = await fabriquer(x.b, faux(x));
    for (const p of [x.a, x.c]) p.recevoir([lot]);
    await ecrans(x.a, x.c);
  }, 90_000);

  it('un simple membre qui en écrit quand même est refusé partout', async () => {
    const x = await avecObjectif();
    nommer(x.a, x.b, false);
    echanger(x.liste);
    const lot = await fabriquer(x.b, [ligne('insert', 'portfolio_goal_measures', [x.objectif, '2026-11-03'], { goal_id: x.objectif, measured_on: '2026-11-03', value: 1, note: '' })]);
    const avant = etat(x.a, ADMINS);
    for (const p of [x.a, x.c]) p.recevoir([lot]);
    for (const p of [x.a, x.c]) expect(etat(p, ADMINS), p.nom).toEqual(avant);
    await ecrans(x.a, x.c);
  }, 90_000);
});
