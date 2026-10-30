/**
 * Chantier `fuites-preparation-divergences` (sécurité ; UC-28, UC-29, UC-36, R-48 Q-11 « éléments cachés par une règle
 * non copiés ») : une méthode dont la cible est **un objet** (réunion, document) ne rend pas, en mode équipe, les données
 * d'autres objets ou du projet que le compte ne lit pas.
 *
 * - `meetings.preparation` : seules les entrées dont l'objet est lisible (décision `items.get` ; proposition : objet
 *   visé ou objet à créer) ; réunion précédente illisible : ni nommée, ni datée (ses sections ne sont pas rendues).
 * - `documents.divergences` (et le rapport rendu par `documents.applyDivergence`) — troisième tour : sans « Lire un
 *   projet », les lignes des liaisons de portée projet sont **retirées** (jamais masquées : la nature de l'écart ou
 *   l'absence de ligne dirait la valeur) ; lignes de liste des seuls éléments lisibles ; emplacement dont la valeur
 *   actuelle désigne un élément illisible (champ « référence ») retiré ; comparaison dite partielle, avec les
 *   emplacements non comparés. Deux valeurs devinées par un rédacteur du document (juste et fausse) donnent la même
 *   réponse.
 * - `documents.applyDivergence` : reporter dans la fiche du projet (champ, nom) ou dans un autre objet listé exige de
 *   pouvoir écrire ce projet ou cet objet — la permission d'écrire le document ne suffit pas (refus `FORBIDDEN` lisible,
 *   rien n'est écrit) ; le report dans les champs du document lui-même reste couvert par l'écriture du document. Second
 *   tour : ce contrôle passe **avant** l'existence et l'applicabilité de l'écart — même refus pour toute ligne d'un
 *   élément que le compte ne peut pas modifier, qu'elle existe, ait changé ou non (aucun oracle par la clé) ; détails du
 *   refus sans valeur de l'objet ni de la fiche. Troisième tour : un élément listé doit aussi être lisible — même refus
 *   pour un élément illisible ou introuvable (un compte qui modifie tout le type sans le lire n'apprend plus l'existence).
 *   Quatrième tour : la fiche aussi (« Lire un projet » et « Modifier un projet ») ; un champ « référence » dont la
 *   valeur actuelle désigne un élément illisible (champ du document, de la fiche ou cellule d'un élément listé) n'est
 *   pas reporté — même refus sans rien écrire, avec la valeur juste et avec une fausse (aucun oracle par le report).
 * - Balayage : `meetings.checkProposal`, `meetings.createProposal` (alertes), `meetings.get` et les écritures qui rendent
 *   le même détail (`meetings.updateNotes`, `meetings.setMeetingType`, `meetings.schedule`) réduits de même ;
 *   `meetings.addAgendaPoint({ itemId })` exige de lire l'élément (même refus pour illisible et introuvable).
 *   Tranche FRR (UC-08 M1-d, D-UC08-7 (1)) : l'objet produit par une proposition de création de la réunion, illisible,
 *   n'est plus retiré mais réduit à sa référence et à son titre consigné (`expectReducedResult`) ; matrice complète des
 *   canaux dans `acces-canaux-reunion.test.ts`.
 * - Invité relié à un compte (R-48, ADR-K11 (b)) : la permission dérivée « invité » compte comme au contrôle d'un appel —
 *   les objets produits par sa réunion restent rendus.
 * - Permission à règle (« @moi ») : jamais prise pour une lecture de tout le projet (raccourci « lit tout »).
 *
 * Non-régression : mode individuel, administrateur et lecteur de tout l'espace reçoivent exactement la même réponse
 * (`toEqual` sur la réponse entière).
 */
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { accessService } from '../../src/backend/modules/access';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { MeetingDetail } from '../../src/core/contracts/api/meetings';
import type { Item } from '../../src/core/contracts/entities';
import { newId } from '../../src/core/domain/ids';
import { editDocx, setControlText, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const WRITE: AccessPermission['grant'] = { kind: 'nature', nature: 'write' };
const capability = (method: string): AccessPermission['grant'] => ({ kind: 'capability', method });
const object = (objectId: string) => ({ kind: 'object', objectId }) as const;
/** Règle « @moi » sur le responsable (même forme que les essais des copies partielles). */
const MINE: AccessPermission['rule'] = { op: 'eq', field: 'responsable', value: '@moi' };

/** Compte créé par l'administrateur, avec un rôle à ces permissions sur tout l'espace, puis choisi sur le poste. */
async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}

const leaks = (value: unknown, secrets: string[]) => {
  const text = JSON.stringify(value);
  return secrets.filter((s) => text.includes(s));
};

/** Refus d'un appel (code, message, détails), pour comparer des refus entre eux. */
async function failure(call: Promise<unknown>): Promise<{ code: unknown; message: unknown; details: unknown }> {
  try {
    await call;
  } catch (e) {
    const x = e as { code?: unknown; message?: unknown; details?: unknown };
    return { code: x.code, message: x.message, details: x.details };
  }
  throw new Error('Appel accepté : un refus était attendu.');
}

/* ------------------------------------------------------------------ Réunion : préparation, alertes, détail */

const MEETING_SECRETS = ['Action cachée', 'Décision cachée', 'Proposition cachée', 'Suite cachée', 'Réunion précédente cachée', 'Résultat caché', 'Description secrète'];

/**
 * Tranche FRR (UC-08 M1-d ; décisions du 18 octobre 2026, D-UC08-7 (1) ; fiche `uc08-visibilite` §2.3, i1, i2) : l'objet
 * créé par la proposition acceptée de la réunion est rendu au lecteur de la réunion qui ne le lit pas, **réduit** à sa
 * référence et à son titre consigné (« Résultat caché » : titre retenu à l'acceptation, événement `created`) — ni
 * champs, ni état, ni révision ; l'objet issu de la proposition est la même entrée, la proposition perd ses champs.
 * Avant FRR, l'entrée était retirée en entier. L'objet lui-même reste fermé (`items.get`).
 */
function expectReducedResult(detail: MeetingDetail, result: Item) {
  expect(detail.produced.map((i) => ({ id: i.id, ref: i.ref, title: i.title, state: i.state, fields: i.fields, rev: i.rev }))).toEqual([
    { id: result.id, ref: result.ref, title: 'Résultat caché', state: null, fields: {}, rev: 0 },
  ]);
  const accepted = detail.proposals.find((x) => x.proposal.resultItemId === result.id)!;
  expect(accepted.resultItem).toEqual(detail.produced[0]);
  expect(accepted.proposal.payload).toEqual({ title: 'Action issue du copil', fields: {} });
}

async function meetingSetup(overrides: Parameters<TestEnv['makeApp']>[0] = {}) {
  env = testEnv();
  const app = env.makeApp(overrides);
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const p = await app.call('projects.create', { name: 'P', description: 'Description secrète', methodKey: 'builtin.simple' });
  const hidden = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action cachée', fields: { echeance: '2026-10-05' } });
  const visible = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action lisible', fields: { echeance: '2026-10-06' } });
  // Action lue par la seule règle « @moi » de Mia (responsable).
  await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action de Mia', fields: { echeance: '2026-10-07', responsable: 'Mia' } });
  await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Décision cachée' });
  // Réunion précédente : une proposition encore en attente (listée dans la préparation de la suivante) et une suite produite.
  const prev = await app.call('meetings.schedule', { projectId: p.id, title: 'Réunion précédente cachée', date: '2026-10-01' });
  const pending = await app.call('meetings.createProposal', { meetingId: prev.meeting.id, targetTypeKey: 'action', title: 'Proposition cachée' });
  const suite = await app.call('meetings.createProposal', { meetingId: prev.meeting.id, targetTypeKey: 'action', title: 'Suite cachée' });
  await app.call('meetings.acceptProposal', { id: suite.proposal.id });
  const m = await app.call('meetings.schedule', { projectId: p.id, title: 'Copil', date: '2026-10-10' });
  // Réunion lue : une proposition acceptée (objet produit, intitulé modifié) et une en attente.
  const accepted = await app.call('meetings.createProposal', { meetingId: m.meeting.id, targetTypeKey: 'action', title: 'Action issue du copil' });
  const result = await app.call('meetings.acceptProposal', { id: accepted.proposal.id, overrides: { title: 'Résultat caché' } });
  await app.call('meetings.createProposal', { meetingId: m.meeting.id, targetTypeKey: 'action', title: 'Action cachée encore' });
  const meetingId = m.meeting.id;
  const check = { meetingId, targetTypeKey: 'action', title: 'Action cachée' };
  const individual = {
    preparation: await app.call('meetings.preparation', { meetingId }),
    detail: await app.call('meetings.get', { meetingId }),
    alerts: await app.call('meetings.checkProposal', check),
  };
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  return { app, p, hidden, visible, prev, meetingId, check, result: result.item, pending: pending.proposal, individual, owner };
}

describe('meetings.preparation : seules les entrées lisibles (Q-11)', () => {
  it('lecteur de la seule réunion : ni action, ni décision, ni proposition, ni réunion précédente', async () => {
    const { app, meetingId, owner } = await meetingSetup();
    await member(app, owner.id, 'Rui', [{ grant: READ, scope: object(meetingId) }]);
    const prep = await app.call('meetings.preparation', { meetingId });
    expect(leaks(prep, MEETING_SECRETS)).toEqual([]);
    expect(prep.previousMeeting).toBeNull();
    // Réunion précédente illisible : sa référence et sa date ne sont pas rendues (titres de ses sections).
    expect(prep.sections.map((s) => s.key)).toEqual(['overdue', 'due_soon', 'open_actions', 'decisions_pending', 'proposals_pending']);
    expect(prep.sections.every((s) => s.entries.length === 0)).toBe(true);
    expect(prep.referenceDate).toBe('2026-10-10');
  }, 60_000);

  it('lecteur de la réunion et d’une action : cette action seulement', async () => {
    const { app, meetingId, visible, owner } = await meetingSetup();
    await member(app, owner.id, 'Lia', [
      { grant: READ, scope: object(meetingId) },
      { grant: READ, scope: object(visible.id) },
    ]);
    const prep = await app.call('meetings.preparation', { meetingId });
    expect(leaks(prep, MEETING_SECRETS)).toEqual([]);
    const entries = prep.sections.flatMap((s) => s.entries.map((e) => [s.key, e.ref, e.title]));
    expect(entries).toEqual([['overdue', visible.ref, 'Action lisible']]);
  }, 60_000);

  it('lecteur du type « action » : actions et propositions d’action ; ni décision, ni réunion précédente', async () => {
    const { app, meetingId, owner } = await meetingSetup();
    await member(app, owner.id, 'Tia', [
      { grant: READ, scope: object(meetingId) },
      { grant: READ, scope: { kind: 'type', typeKey: 'action' } },
    ]);
    const prep = await app.call('meetings.preparation', { meetingId });
    const titles = prep.sections.flatMap((s) => s.entries.map((e) => e.title));
    expect(titles).toEqual(expect.arrayContaining(['Action cachée', 'Action lisible', 'Proposition cachée']));
    expect(titles).not.toContain('Décision cachée');
    expect(prep.previousMeeting).toBeNull();
    expect(JSON.stringify(prep)).not.toContain('Réunion précédente cachée');
  }, 60_000);

  // Règle sur tout l'espace (avec « Lire un projet »), puis limitée au projet de la réunion : jamais « tout le projet ».
  for (const scope of ['espace', 'projet'] as const) {
    it(`lecteur à règle « @moi » (portée « ${scope} ») : ses seules actions (une règle ne vaut jamais « lit tout »)`, async () => {
      const { app, p, meetingId, check, owner, result } = await meetingSetup();
      const project = { kind: 'project', projectId: p.id } as const;
      await member(
        app,
        owner.id,
        'Mia',
        scope === 'espace'
          ? [
              { grant: READ, scope: object(meetingId) },
              { grant: READ, scope: WS, rule: MINE },
              { grant: capability('projects.get'), scope: project },
            ]
          : [
              { grant: READ, scope: object(meetingId) },
              { grant: READ, scope: project, rule: MINE },
            ],
      );
      const prep = await app.call('meetings.preparation', { meetingId });
      expect(prep.sections.flatMap((s) => s.entries.map((e) => e.title))).toEqual(['Action de Mia']);
      expect(prep.previousMeeting).toBeNull();
      const detail = await app.call('meetings.get', { meetingId });
      expectReducedResult(detail, result);
      expect(await app.call('meetings.checkProposal', check)).toEqual([]);
    }, 60_000);
  }

  it('non-régression : mode individuel, administrateur et lecteur de tout l’espace reçoivent la même réponse', async () => {
    const { app, meetingId, owner, individual } = await meetingSetup();
    expect(individual.preparation.previousMeeting?.title).toBe('Réunion précédente cachée');
    expect(individual.preparation.sections.flatMap((s) => s.entries).length).toBeGreaterThan(3);
    expect(await app.call('meetings.preparation', { meetingId })).toEqual(individual.preparation);
    await member(app, owner.id, 'Tout', [{ grant: READ, scope: WS }]);
    expect(await app.call('meetings.preparation', { meetingId })).toEqual(individual.preparation);
  }, 60_000);

  it('lecteur de tout un autre projet et de la seule réunion : ce projet entier ne vaut pas celui de la réunion', async () => {
    const { app, meetingId, check, owner, result } = await meetingSetup();
    await app.call('access.selectAccount', { accountId: owner.id });
    const q = await app.call('projects.create', { name: 'Q', methodKey: 'builtin.simple' });
    await member(app, owner.id, 'Qui', [
      { grant: READ, scope: object(meetingId) },
      { grant: READ, scope: { kind: 'project', projectId: q.id } },
    ]);
    const prep = await app.call('meetings.preparation', { meetingId });
    expect(prep.sections.every((s) => s.entries.length === 0)).toBe(true);
    expect(leaks(prep, MEETING_SECRETS)).toEqual([]);
    expectReducedResult(await app.call('meetings.get', { meetingId }), result);
    expect(await app.call('meetings.checkProposal', check)).toEqual([]);
  }, 60_000);

  it('non-régression : lecteur de tout le projet (portée « projet ») — préparation, détail et alertes inchangés', async () => {
    const { app, p, meetingId, check, owner, individual } = await meetingSetup();
    await member(app, owner.id, 'Pro', [{ grant: READ, scope: { kind: 'project', projectId: p.id } }]);
    expect(await app.call('meetings.preparation', { meetingId })).toEqual(individual.preparation);
    expect(await app.call('meetings.get', { meetingId })).toEqual(individual.detail);
    expect(await app.call('meetings.checkProposal', check)).toEqual(individual.alerts);
  }, 60_000);
});

describe('balayage des réunions : alertes et détail réduits aux objets lisibles', () => {
  it('meetings.checkProposal et meetings.get : ni titre voisin ; objet produit illisible réduit à son titre consigné (FRR)', async () => {
    const { app, meetingId, check, owner, result } = await meetingSetup();
    await member(app, owner.id, 'Rui', [
      { grant: READ, scope: object(meetingId) },
      { grant: WRITE, scope: object(meetingId) },
    ]);
    expect(await app.call('meetings.checkProposal', check)).toEqual([]);
    const created = await app.call('meetings.createProposal', { meetingId, targetTypeKey: 'action', title: 'Action cachée' });
    expect(created.alerts).toEqual([]);
    const detail = await app.call('meetings.get', { meetingId });
    expectReducedResult(detail, result);
    expect(detail.proposals.find((x) => x.proposal.resultItemId === result.id)!.proposal.status).toBe('accepted');
    expect(detail.proposals.flatMap((x) => x.alerts)).toEqual([]);
    expect(leaks(detail, ['Action cachée »', 'Suite cachée', 'Réunion précédente cachée'])).toEqual([]);
  }, 60_000);

  it('meetings.updateNotes et meetings.setMeetingType : même détail réduit que meetings.get (lecteur-rédacteur, rédacteur seul)', async () => {
    const { app, meetingId, owner, result, individual } = await meetingSetup();
    const typeKey = individual.detail.meetingType.key;
    await member(app, owner.id, 'Rui', [
      { grant: READ, scope: object(meetingId) },
      { grant: WRITE, scope: object(meetingId) },
    ]);
    const noted = await app.call('meetings.updateNotes', { meetingId, generalNotes: 'Notes de Rui' });
    const typed = await app.call('meetings.setMeetingType', { meetingId, meetingType: typeKey });
    for (const detail of [noted, typed]) {
      expectReducedResult(detail, result);
      expect(detail.proposals.flatMap((x) => x.alerts)).toEqual([]);
      expect(leaks(detail, ['Action cachée »', 'Suite cachée'])).toEqual([]);
    }
    // Même réponse que la lecture de la réunion par ce compte.
    expect(typed).toEqual(await app.call('meetings.get', { meetingId }));
    // Compte qui ne fait qu'écrire la réunion, sans la lire : tranche uc08-LIRE (UC08-E1-LIRE, REV-DR-8, « pour modifier,
    // il faut voir ») — l'écriture lui est refusée avant le gestionnaire (`readRequired`), rien n'est rendu ni écrit ;
    // la limite « Wo garde i2 et i6 » de FRR tombe. Notes inchangées, relues par l'administratrice.
    await member(app, owner.id, 'Wo', [{ grant: WRITE, scope: object(meetingId) }]);
    const refused = await failure(app.call('meetings.updateNotes', { meetingId, generalNotes: 'Notes de Wo' }));
    expect(refused).toMatchObject({ code: 'FORBIDDEN', details: { capability: 'meetings.updateNotes', readRequired: true } });
    expect(leaks(refused, ['Résultat caché', 'Action cachée', 'Suite cachée', 'Copil', 'Notes de Rui'])).toEqual([]);
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('meetings.get', { meetingId })).generalNotes).toBe('Notes de Rui');
  }, 60_000);

  it('lecteur de l’objet produit : il reste rendu ; lecteur de tout l’espace et administrateur : réponses inchangées', async () => {
    const { app, meetingId, check, owner, result, individual } = await meetingSetup();
    expect(individual.alerts.length).toBeGreaterThan(0);
    expect(individual.detail.produced.map((i) => i.id)).toContain(result.id);
    expect(await app.call('meetings.get', { meetingId })).toEqual(individual.detail);
    expect(await app.call('meetings.checkProposal', check)).toEqual(individual.alerts);
    await member(app, owner.id, 'Pia', [
      { grant: READ, scope: object(meetingId) },
      { grant: READ, scope: object(result.id) },
    ]);
    const detail = await app.call('meetings.get', { meetingId });
    expect(detail.produced.map((i) => i.id)).toEqual([result.id]);
    expect(detail.proposals.find((x) => x.proposal.resultItemId === result.id)!.resultItem).toEqual(individual.detail.proposals.find((x) => x.proposal.resultItemId === result.id)!.resultItem);
    await member(app, owner.id, 'Tout', [{ grant: READ, scope: WS }]);
    expect(await app.call('meetings.get', { meetingId })).toEqual(individual.detail);
    expect(await app.call('meetings.checkProposal', check)).toEqual(individual.alerts);
  }, 60_000);

  it('non-régression des écritures : administrateur — updateNotes, setMeetingType et schedule rendent le détail entier', async () => {
    const { app, p, meetingId, result, individual } = await meetingSetup();
    const noted = await app.call('meetings.updateNotes', { meetingId, generalNotes: 'Notes de l’administrateur' });
    expect(noted).toEqual({ ...individual.detail, generalNotes: 'Notes de l’administrateur' });
    expect(noted.produced.map((i) => i.id)).toContain(result.id);
    expect(await app.call('meetings.setMeetingType', { meetingId, meetingType: individual.detail.meetingType.key })).toEqual(noted);
    const scheduled = await app.call('meetings.schedule', { projectId: p.id, title: 'Revue', date: '2026-10-20' });
    expect(scheduled).toEqual(await app.call('meetings.get', { meetingId: scheduled.meeting.id }));
  }, 60_000);
});

describe('réunions, troisième tour : invité, alertes de propositions, planification, ordre du jour', () => {
  it('invité relié à un compte (R-48, ADR-K11 (b)) : objets produits par sa réunion rendus comme sur la base', async () => {
    const { app, meetingId, owner, result, individual } = await meetingSetup();
    const produced = { meetingId, targetTypeKey: 'action', title: 'Résultat caché' };
    const full = await app.call('meetings.checkProposal', produced);
    expect(full.some((a) => a.targetId === result.id)).toBe(true);
    // Gus lit la réunion (permission ordinaire) et y est invité (participant relié à son compte).
    const gus = await member(app, owner.id, 'Gus', [{ grant: READ, scope: object(meetingId) }]);
    await app.call('access.selectAccount', { accountId: owner.id });
    await app.call('meetings.addParticipant', { meetingId, accountId: gus.id });
    await app.call('access.selectAccount', { accountId: gus.id });
    // Le contrôle d'un appel lui accorde l'objet produit (permission dérivée « invité ») …
    expect((await app.call('items.get', { id: result.id })).title).toBe('Résultat caché');
    // … le détail de la réunion le rend donc comme sur la base (objets produits, objet issu de la proposition).
    const detail = await app.call('meetings.get', { meetingId });
    expect(detail.produced).toEqual(individual.detail.produced);
    const issued = (d: typeof detail) => d.proposals.find((x) => x.proposal.resultItemId === result.id)!.resultItem;
    expect(issued(detail)).toEqual(issued(individual.detail));
    // Préparation : l'objet produit reste ; la réunion précédente (non invité) et les autres entrées, non.
    const prep = await app.call('meetings.preparation', { meetingId });
    expect(prep.previousMeeting).toBeNull();
    expect(prep.sections).toEqual(
      individual.preparation.sections
        .filter((s) => s.key !== 'previous_outputs' && s.key !== 'since_previous')
        .map((s) => ({ ...s, entries: s.entries.filter((e) => e.itemId === result.id) })),
    );
    expect(prep.sections.flatMap((s) => s.entries).length).toBeGreaterThan(0);
    // Alertes : celle qui vise l'objet produit reste.
    expect(await app.call('meetings.checkProposal', produced)).toEqual(full.filter((a) => a.targetId === result.id));
  }, 60_000);

  it('lecteur du type « action » : une alerte qui vise une proposition d’action en attente reste rendue', async () => {
    const { app, meetingId, owner, pending } = await meetingSetup();
    const check = { meetingId, targetTypeKey: 'action', title: 'Proposition cachée' };
    const full = await app.call('meetings.checkProposal', check);
    const onProposal = full.filter((a) => a.targetId === pending.id);
    expect(onProposal.length).toBeGreaterThan(0);
    await member(app, owner.id, 'Tia', [
      { grant: READ, scope: object(meetingId) },
      { grant: READ, scope: { kind: 'type', typeKey: 'action' } },
    ]);
    const alerts = await app.call('meetings.checkProposal', check);
    expect(alerts.filter((a) => a.targetId === pending.id)).toEqual(onProposal);
    // Rien d'une décision (type non lu).
    expect(leaks(alerts, ['Décision cachée'])).toEqual([]);
  }, 60_000);

  it('meetings.schedule : réponse réduite comme meetings.get (filtre appliqué à un détail qui porterait des objets produits)', async () => {
    const { app, meetingId, owner, individual, result } = await meetingSetup();
    expect(individual.detail.produced.length).toBeGreaterThan(0);
    await member(app, owner.id, 'Rui', [
      { grant: READ, scope: object(meetingId) },
      { grant: WRITE, scope: object(meetingId) },
    ]);
    // Une réunion tout juste planifiée n'a ni objet produit ni proposition : le filtre est donc éprouvé directement, sur
    // le détail entier d'une réunion qui en a (même compte, même appel de filtrage que le crochet `filterApiResult`).
    await app.call('meetings.get', { meetingId });
    const access = accessService(app.requireSession());
    const asScheduled = access.filterResult('meetings.schedule', individual.detail, app.profile()) as MeetingDetail;
    expect(asScheduled).toEqual(access.filterResult('meetings.get', individual.detail, app.profile()));
    expectReducedResult(asScheduled, result);
  }, 60_000);

  it('meetings.addAgendaPoint({ itemId }) : lecture exigée — même refus pour un élément illisible, d’un autre projet ou introuvable', async () => {
    const { app, meetingId, hidden, visible, owner } = await meetingSetup();
    await app.call('access.selectAccount', { accountId: owner.id });
    const q = await app.call('projects.create', { name: 'Q', methodKey: 'builtin.simple' });
    const elsewhere = await app.call('items.create', { projectId: q.id, typeKey: 'action', title: 'Action ailleurs cachée' });
    const before = (await app.call('meetings.get', { meetingId })).agenda;
    await member(app, owner.id, 'Rui', [
      { grant: READ, scope: object(meetingId) },
      { grant: WRITE, scope: object(meetingId) },
    ]);
    const refusals: { code: unknown; message: unknown }[] = [];
    for (const itemId of [hidden.id, elsewhere.id, randomUUID()]) {
      const err = await failure(app.call('meetings.addAgendaPoint', { meetingId, itemId }));
      expect(err.details).toEqual({ capability: 'items.get', reason: 'agenda_item', itemId });
      refusals.push({ code: err.code, message: err.message });
    }
    // Un seul refus pour les trois (ni « autre projet », ni « introuvable », ni le titre).
    expect(refusals.every((r) => r.code === 'FORBIDDEN' && r.message === refusals[0]!.message)).toBe(true);
    expect(leaks(refusals, ['Action cachée', 'Action ailleurs cachée', hidden.ref])).toEqual([]);
    // Rien n'est inscrit.
    expect((await app.call('meetings.get', { meetingId })).agenda).toEqual(before);
    // Intitulé libre : toujours permis ; élément lisible : repris comme avant.
    expect((await app.call('meetings.addAgendaPoint', { meetingId, title: 'Point libre' })).title).toBe('Point libre');
    await member(app, owner.id, 'Lia', [
      { grant: READ, scope: object(meetingId) },
      { grant: WRITE, scope: object(meetingId) },
      { grant: READ, scope: object(visible.id) },
    ]);
    expect((await app.call('meetings.addAgendaPoint', { meetingId, itemId: visible.id })).title).toBe(`${visible.ref} — Action lisible`);
    // Non-régression, administrateur : identifiant introuvable dit introuvable ; élément du projet repris.
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(await failure(app.call('meetings.addAgendaPoint', { meetingId, itemId: randomUUID() }))).toMatchObject({ code: 'NOT_FOUND' });
    expect((await app.call('meetings.addAgendaPoint', { meetingId, itemId: hidden.id })).title).toBe(`${hidden.ref} — Action cachée`);
  }, 60_000);

  it('meetings.addAgendaPoint : poste à copies partielles — lecture dérivée « copie » comme items.get, introuvable non couvert', async () => {
    const { app, meetingId, hidden, owner } = await meetingSetup();
    // Copies reçues posées directement (même forme que `acces-copies.test.ts`) : un projet et un objet absents des tables réelles.
    const db = app.requireSession().db;
    const pose = (kind: 'item' | 'project', id: string, document: unknown) =>
      db.run('INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES (?, ?, ?, ?, ?)', kind, id, 1, JSON.stringify(document), '2026-10-09T10:00:00Z');
    pose('project', 'p-copie', { projectId: 'p-copie', name: 'Projet copié', methodPart: { key: 'builtin.simple' } });
    pose('item', 'itm-c1', { id: 'itm-c1', projectId: 'p-copie', ref: 'C-1', typeKey: 'action', title: 'Objet copié', fields: {}, rev: 1, updatedAt: '2026-10-09T08:00:00Z' });
    await member(app, owner.id, 'Rui', [
      { grant: READ, scope: object(meetingId) },
      { grant: WRITE, scope: object(meetingId) },
    ]);
    // Objet détenu en copie : la lecture lui est accordée (comme `items.get`) ; il n'est pas dans le projet de la réunion.
    expect(await failure(app.call('meetings.addAgendaPoint', { meetingId, itemId: 'itm-c1' }))).toMatchObject({ code: 'NOT_FOUND' });
    // Identifiant ni réel ni copié : même refus qu'un élément illisible, même si le poste détient un projet en copie.
    const absent = await failure(app.call('meetings.addAgendaPoint', { meetingId, itemId: randomUUID() }));
    const unreadable = await failure(app.call('meetings.addAgendaPoint', { meetingId, itemId: hidden.id }));
    expect(absent.code).toBe('FORBIDDEN');
    expect(absent.message).toBe(unreadable.message);
  }, 60_000);

  it('meetings.addAgendaPoint en rejeu : reçu et couvert, « le point fait foi » (lecture non refaite) ; local, lecture décidée pour l’auteur', async () => {
    // Contexte du module `sync` capté pour rejouer (même procédé que `access-replay-scope.test.ts`).
    const contexts = new Map<string, ModuleContext>();
    const modules: BackendModule[] = BACKEND_MODULES.map((m) =>
      m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m,
    );
    const { app, p, meetingId, hidden, owner } = await meetingSetup({ modules });
    const rui = await member(app, owner.id, 'Rui', [
      { grant: READ, scope: object(meetingId) },
      { grant: WRITE, scope: object(meetingId) },
    ]);
    await app.call('access.selectAccount', { accountId: owner.id });
    const sync = contexts.get('sync')!;
    // Deux entités créées : le lien d'ordre du jour et le point.
    const op = () => ({ id: newId(), method: 'meetings.addAgendaPoint', params: { meetingId, itemId: hidden.id }, createdIds: [newId(), newId()], accountId: rui.id, accountName: 'Rui' });
    expect(await sync.capture.replay(op())).toMatchObject({ ok: false, error: { code: 'FORBIDDEN', details: { reason: 'agenda_item' } } });
    expect(await sync.capture.replay({ ...op(), source: 'received', scopes: [{ kind: 'project', projectId: p.id }] })).toMatchObject({ ok: true });
    expect((await app.call('meetings.get', { meetingId })).agenda.map((a) => a.title)).toContain(`${hidden.ref} — Action cachée`);
  }, 60_000);

  it('meetings.addAgendaPoint : invité rédacteur de la réunion — objet produit repris (lecture dérivée « invité », comme items.get)', async () => {
    const { app, meetingId, hidden, owner, result } = await meetingSetup();
    const gus = await member(app, owner.id, 'Gus', [
      { grant: READ, scope: object(meetingId) },
      { grant: WRITE, scope: object(meetingId) },
    ]);
    await app.call('access.selectAccount', { accountId: owner.id });
    await app.call('meetings.addParticipant', { meetingId, accountId: gus.id });
    await app.call('access.selectAccount', { accountId: gus.id });
    expect((await app.call('meetings.addAgendaPoint', { meetingId, itemId: result.id })).title).toBe(`${result.ref} — Résultat caché`);
    // L'invitation ne couvre que les objets de la réunion : une autre action reste refusée.
    expect(await failure(app.call('meetings.addAgendaPoint', { meetingId, itemId: hidden.id }))).toMatchObject({ code: 'FORBIDDEN', details: { capability: 'items.get', reason: 'agenda_item' } });
  }, 60_000);
});

/* ------------------------------------------------------------------ Document : écarts et report */

const DOC_SECRETS = ['Objectif MODIFIÉ secret', 'Zed-MODIFIÉ', 'CODE-SECRET', 'Action cachée', 'Action une', 'Titre MODIFIÉ secret'];

async function documentSetup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  const p = await app.call('projects.create', { name: 'P', code: 'CODE-SECRET', description: 'Description secrète', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Objectif initial', responsable: 'Zed' } });
  // A-1 : lue par la règle « @moi » de Mia (responsable) ; A-2 : son titre change dans le projet après la génération.
  const a1 = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action une', fields: { responsable: 'Mia' } });
  const a2 = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action deux' });
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const g = await app.call('documents.generate', { projectId: p.id, templateId: t.id, title: 'Doc' });
  const documentId = g.document.item.id;
  // Après la génération : la fiche du projet change, A-2 change de titre, une action (A-3) apparaît.
  const cur = await app.call('projects.get', { id: p.id });
  await app.call('projects.update', { id: p.id, rev: cur.project.rev, fields: { objectif: 'Objectif MODIFIÉ secret', responsable: 'Zed-MODIFIÉ' } });
  await app.call('items.update', { id: a2.id, rev: a2.rev, title: 'Titre MODIFIÉ secret' });
  const a3 = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action cachée' });
  // Modifications faites dans le document (copie de travail relue) : fiche, nom du projet, ligne de liste, champ du document.
  editDocx(g.document.workingPath!, (x, name) =>
    name === 'word/document.xml'
      ? setControlText(setControlText(setControlText(setControlText(x, 'pos:objectif', 'Objectif du document'), 'pos:projet', 'Nom du document'), `pos:actions[${a1.ref}].titre`, 'Titre du document'), 'pos:redacteur', 'Camille')
      : x,
  );
  await app.call('documents.syncExternal', { documentId });
  const versionId = (await app.call('documents.get', { documentId })).versions.at(-1)!.id;
  const individual = await app.call('documents.divergences', { documentId, versionId });
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  return { app, p, a1, a2, a3, documentId, versionId, workingPath: g.document.workingPath!, individual, owner };
}

/** Clés des liaisons de portée projet de la note (fiche : objectif, responsable ; nom du projet). */
const PROJECT_KEYS = ['objectif', 'responsable', 'projet'];

/**
 * Valeur devinée écrite par un rédacteur dans la copie de travail (emplacement `tag`), relue (`syncExternal`), puis
 * écarts de la version relue. La version relue (numéro, identifiant) dépend de l'ordre des essais, pas de la valeur :
 * elle est mise à part pour comparer deux réponses.
 */
async function guess(app: BackendApp, documentId: string, workingPath: string, tag: string, value: string) {
  editDocx(workingPath, (x, name) => (name === 'word/document.xml' ? setControlText(x, tag, value) : x));
  await app.call('documents.syncExternal', { documentId });
  const { versionId, version, ...rest } = await app.call('documents.divergences', { documentId });
  expect(versionId).not.toBe('');
  expect(version).toBeGreaterThan(1);
  return rest;
}

describe('documents.divergences : fiche du projet et éléments illisibles retirés, jamais masqués', () => {
  it('lecteur du seul document : lignes de la fiche et des éléments illisibles retirées, comparaison partielle qui les nomme', async () => {
    const { app, documentId, versionId, owner, individual } = await documentSetup();
    expect(leaks(individual, DOC_SECRETS).sort()).toEqual([...DOC_SECRETS].sort());
    // Les trois liaisons du projet ont un écart dans la réponse entière (fiche modifiée des deux côtés, nom, responsable).
    expect(PROJECT_KEYS.every((k) => individual.divergences.some((d) => d.key === k))).toBe(true);
    await member(app, owner.id, 'Doc', [{ grant: READ, scope: object(documentId) }]);
    const r = await app.call('documents.divergences', { documentId, versionId });
    expect(leaks(r, DOC_SECRETS)).toEqual([]);
    const byKey = Object.fromEntries(r.divergences.map((d) => [d.key, d]));
    // Fiche du projet : aucune ligne, ni valeur ni nature (« modifiée des deux côtés » dirait que la valeur a changé).
    expect(PROJECT_KEYS.filter((k) => k in byKey)).toEqual([]);
    expect(r.divergences.filter((d) => d.source?.startsWith('project.'))).toEqual([]);
    expect(JSON.stringify(r)).not.toMatch(/masquée/);
    // Lignes de liste : aucune pour un élément illisible (ni A-1, ni A-2, ni l'action ajoutée).
    expect(Object.keys(byKey).filter((k) => k.startsWith('actions'))).toEqual([]);
    // Champ du document lui-même : rendu tel quel.
    expect(byKey.redacteur).toEqual(individual.divergences.find((d) => d.key === 'redacteur'));
    // Comparaison dite partielle, avec les emplacements non comparés : l'écran n'affirme jamais « aucun écart ».
    expect(r.unavailable).toMatch(/^Comparaison partielle/);
    expect(r.unavailable).toMatch(/fiche du projet/);
    expect(r.unavailable).toMatch(/ni comparés ni présentés/);
  }, 60_000);

  it('rédacteur du seul document : deux valeurs devinées de la fiche (juste et fausse) donnent la même réponse', async () => {
    const { app, documentId, workingPath, owner } = await documentSetup();
    await member(app, owner.id, 'Red', [
      { grant: READ, scope: object(documentId) },
      { grant: WRITE, scope: object(documentId) },
    ]);
    // Valeur juste (celle de la fiche, que Red ne lit pas), puis fausse, puis de nouveau juste : réponses identiques.
    const right = await guess(app, documentId, workingPath, 'pos:objectif', 'Objectif MODIFIÉ secret');
    const wrong = await guess(app, documentId, workingPath, 'pos:objectif', 'Mauvaise idée');
    const again = await guess(app, documentId, workingPath, 'pos:objectif', 'Objectif MODIFIÉ secret');
    expect(wrong).toEqual(right);
    expect(again).toEqual(right);
    expect(right.divergences.map((d) => d.key)).not.toContain('objectif');
    expect(right.unavailable).toMatch(/fiche du projet/);
    // Le nom du projet (liaison « projet ») non plus : juste (« P ») et faux, même réponse.
    const name = await guess(app, documentId, workingPath, 'pos:projet', 'P');
    const notName = await guess(app, documentId, workingPath, 'pos:projet', 'Q');
    expect(notName).toEqual(name);
  }, 60_000);

  it('lecteur du document et de l’action A-1 : ses lignes rendues ; l’action ajoutée, illisible, absente', async () => {
    const { app, a1, documentId, versionId, owner, individual } = await documentSetup();
    await member(app, owner.id, 'Doa', [
      { grant: READ, scope: object(documentId) },
      { grant: READ, scope: object(a1.id) },
    ]);
    const r = await app.call('documents.divergences', { documentId, versionId });
    const keys = r.divergences.map((d) => d.key);
    expect(keys).toContain(`actions[${a1.ref}].titre`);
    expect(r.divergences.find((d) => d.key === `actions[${a1.ref}].titre`)).toEqual(individual.divergences.find((d) => d.key === `actions[${a1.ref}].titre`));
    expect(leaks(r, ['Action cachée', 'Titre MODIFIÉ secret', 'Objectif MODIFIÉ secret', 'CODE-SECRET'])).toEqual([]);
  }, 60_000);

  it('lecteur à règle « @moi » avec « Lire un projet » : fiche montrée, lignes des seuls éléments de la règle, comparaison partielle', async () => {
    const { app, p, a1, documentId, versionId, owner, individual } = await documentSetup();
    await member(app, owner.id, 'Mia', [
      { grant: READ, scope: object(documentId) },
      { grant: capability('projects.get'), scope: { kind: 'project', projectId: p.id } },
      { grant: READ, scope: WS, rule: MINE },
    ]);
    const r = await app.call('documents.divergences', { documentId, versionId });
    const keys = r.divergences.map((d) => d.key);
    expect(keys).toContain(`actions[${a1.ref}].titre`);
    // Lignes des actions dont Mia n'est pas responsable (A-2 retitrée, A-3 ajoutée) : absentes.
    expect(keys.filter((k) => k.startsWith('actions[') && !k.startsWith(`actions[${a1.ref}]`))).toEqual([]);
    expect(leaks(r, ['Action cachée', 'Titre MODIFIÉ secret'])).toEqual([]);
    // Fiche du projet lisible : lignes rendues telles quelles.
    for (const k of PROJECT_KEYS) expect(r.divergences.find((d) => d.key === k)).toEqual(individual.divergences.find((d) => d.key === k));
    expect(r.unavailable).toMatch(/^Comparaison partielle/);
    // La fiche est lue : la mention ne la cite pas parmi les emplacements non comparés.
    expect(r.unavailable).not.toMatch(/fiche du projet/);
  }, 60_000);

  it('non-régression : lecteur de tout le projet (portée « projet ») — rapport inchangé, sans mention partielle', async () => {
    const { app, p, documentId, versionId, owner, individual } = await documentSetup();
    await member(app, owner.id, 'Pro', [{ grant: READ, scope: { kind: 'project', projectId: p.id } }]);
    expect(await app.call('documents.divergences', { documentId, versionId })).toEqual(individual);
  }, 60_000);

  it('non-régression : administrateur et lecteur de tout l’espace reçoivent la réponse du mode individuel', async () => {
    const { app, documentId, versionId, owner, individual } = await documentSetup();
    expect(individual.unavailable).toBeNull();
    expect(await app.call('documents.divergences', { documentId, versionId })).toEqual(individual);
    await member(app, owner.id, 'Tout', [{ grant: READ, scope: WS }]);
    expect(await app.call('documents.divergences', { documentId, versionId })).toEqual(individual);
  }, 60_000);
});

/** Document dont l'emplacement « redacteur » reprend un champ « référence » du document vers l'action A-1. */
async function referenceSetup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const def = noteMethod();
  def.objectTypes.find((t) => t.key === 'note')!.fields.push({ key: 'action_liee', label: 'Action liée', type: 'reference', refType: 'action' });
  await app.call('methods.importDefinition', { definition: def });
  const p = await app.call('projects.create', { name: 'P', methodKey: NOTE_METHOD_KEY });
  const a1 = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action liée initiale' });
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  const bindings = (NOTE_BINDINGS as unknown as Binding[]).map((b) => (b.slot === 'redacteur' ? { ...b, source: 'doc.fields.action_liee', label: 'Note — Action liée' } : b));
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const g = await app.call('documents.generate', { projectId: p.id, templateId: t.id, title: 'Doc', fields: { action_liee: a1.id } });
  const documentId = g.document.item.id;
  // L'action désignée change de titre après la génération : la valeur actuelle porte le nouveau titre.
  const cur = await app.call('items.get', { id: a1.id });
  await app.call('items.update', { id: a1.id, rev: cur.rev, title: 'Titre actuel caché' });
  const individual = await app.call('documents.divergences', { documentId, versionId: g.version.id });
  expect(individual.divergences.find((d) => d.key === 'redacteur')).toMatchObject({ kind: 'data_changed', referenceValue: `${a1.ref} — Titre actuel caché` });
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  return { app, a1, documentId, versionId: g.version.id, workingPath: g.document.workingPath!, individual, owner };
}

describe('documents.divergences : emplacement qui désigne un élément illisible', () => {
  it('champ « référence » du document vers un élément illisible : ligne retirée ; lecteur de l’élément : ligne rendue', async () => {
    const { app, a1, documentId, versionId, individual, owner } = await referenceSetup();
    await member(app, owner.id, 'Doc', [{ grant: READ, scope: object(documentId) }]);
    const masked = await app.call('documents.divergences', { documentId, versionId });
    expect(JSON.stringify(masked)).not.toContain('Titre actuel caché');
    expect(masked.divergences.map((d) => d.key)).not.toContain('redacteur');
    expect(masked.unavailable).toMatch(/désigne un élément qu’il ne lit pas/);
    await member(app, owner.id, 'Doa', [
      { grant: READ, scope: object(documentId) },
      { grant: READ, scope: object(a1.id) },
    ]);
    const shown = await app.call('documents.divergences', { documentId, versionId });
    expect(shown.divergences.find((d) => d.key === 'redacteur')).toEqual(individual.divergences.find((d) => d.key === 'redacteur'));
  }, 60_000);

  it('rédacteur du document : titre deviné de l’élément désigné (juste et faux), même réponse', async () => {
    const { app, a1, documentId, workingPath, owner } = await referenceSetup();
    await member(app, owner.id, 'Wri', [
      { grant: READ, scope: object(documentId) },
      { grant: WRITE, scope: object(documentId) },
    ]);
    const right = await guess(app, documentId, workingPath, 'pos:redacteur', `${a1.ref} — Titre actuel caché`);
    const wrong = await guess(app, documentId, workingPath, 'pos:redacteur', `${a1.ref} — Mauvais titre`);
    expect(wrong).toEqual(right);
    expect(JSON.stringify(right)).not.toContain('Titre actuel caché');
  }, 60_000);
});

describe('documents.divergences, quatrième tour : raccourci « lit tout » et élément listé disparu', () => {
  it('lecteur de tout objet du projet sans « Lire un projet » : lignes de la fiche retirées (le raccourci exige aussi la fiche)', async () => {
    const { app, p, documentId, versionId, owner, individual } = await documentSetup();
    await member(app, owner.id, 'Obj', [
      { grant: READ, scope: object(documentId) },
      { grant: capability('items.get'), scope: { kind: 'project', projectId: p.id } },
    ]);
    const r = await app.call('documents.divergences', { documentId, versionId });
    expect(r.divergences.filter((d) => d.source?.startsWith('project.'))).toEqual([]);
    expect(PROJECT_KEYS.filter((k) => r.divergences.some((d) => d.key === k))).toEqual([]);
    expect(leaks(r, ['Objectif MODIFIÉ secret', 'Zed-MODIFIÉ', 'CODE-SECRET'])).toEqual([]);
    // Il lit chaque objet du projet : lignes de liste et champs du document, ceux du mode individuel.
    expect(r.divergences).toEqual(individual.divergences.filter((d) => !d.source?.startsWith('project.')));
    expect(r.unavailable).toMatch(/^Comparaison partielle/);
    expect(r.unavailable).toMatch(/fiche du projet/);
  }, 60_000);

  it('élément listé supprimé après la génération (« n’existe plus ») : ligne retirée pour un lecteur partiel, rendue au lecteur du projet', async () => {
    const { app, p, a2, documentId, versionId, owner } = await documentSetup();
    const cur = await app.call('items.get', { id: a2.id });
    await app.call('items.delete', { id: a2.id, rev: cur.rev });
    const full = await app.call('documents.divergences', { documentId, versionId });
    const gone = full.divergences.find((d) => d.key === `actions[${a2.ref}]`);
    // La ligne retirée ne désigne plus aucun objet : rien ne permet d'en décider la lecture.
    expect(gone).toMatchObject({ kind: 'row_removed', itemId: null, provenance: expect.stringMatching(/n’existe plus/) });
    // Lecteur de tout le type listé (pas du projet) : ligne retirée, par prudence.
    await member(app, owner.id, 'Typ', [
      { grant: READ, scope: object(documentId) },
      { grant: READ, scope: { kind: 'type', typeKey: 'action' } },
    ]);
    const partial = await app.call('documents.divergences', { documentId, versionId });
    expect(partial.divergences.map((d) => d.key)).not.toContain(`actions[${a2.ref}]`);
    expect(partial.unavailable).toMatch(/^Comparaison partielle/);
    // Lecteur de tout le projet : rapport inchangé, ligne comprise.
    await member(app, owner.id, 'Pro', [{ grant: READ, scope: { kind: 'project', projectId: p.id } }]);
    expect(await app.call('documents.divergences', { documentId, versionId })).toEqual(full);
  }, 60_000);
});

/** Refus attendu d'un report, en comparant les messages sans la référence de la ligne (donnée par l'appelant). */
const REPORT_DETAILS = (capability: string, key: string) => ({ capability, reason: 'divergence_target', key });
const withoutRef = (message: unknown, key: string) => {
  const ref = /\[([^\]]*)\]/.exec(key)?.[1] ?? '';
  return String(message).replaceAll(ref, '<réf>');
};

describe('documents.applyDivergence : la permission d’écrire le document ne suffit pas pour la fiche du projet ni un autre objet', () => {
  it('rédacteur du seul document : même refus pour toute ligne d’un autre élément — qu’elle existe, ait changé ou non ; rien n’est écrit', async () => {
    const { app, p, a1, a2, a3, documentId, versionId, owner, individual } = await documentSetup();
    const kinds = Object.fromEntries(individual.divergences.map((d) => [d.key, d.kind]));
    // Les clés essayées : écart reportable (A-1), donnée évoluée (A-2), ligne ajoutée (A-3), puis deux clés sans écart.
    expect([kinds[`actions[${a1.ref}].titre`], kinds[`actions[${a2.ref}].titre`], kinds[`actions[${a3.ref}]`]]).toEqual(['document_changed', 'data_changed', 'row_added']);
    await member(app, owner.id, 'Red', [
      { grant: READ, scope: object(documentId) },
      { grant: WRITE, scope: object(documentId) },
    ]);
    const rowKeys = [`actions[${a1.ref}].titre`, `actions[${a2.ref}].titre`, `actions[${a3.ref}]`, 'actions[A-99]', 'actions[A-98].titre'];
    const messages = new Set<string>();
    for (const key of rowKeys) {
      const err = await failure(app.call('documents.applyDivergence', { documentId, versionId, key }));
      expect({ key, code: err.code, details: err.details }).toEqual({ key, code: 'FORBIDDEN', details: REPORT_DETAILS('items.update', key) });
      expect(err.message).toMatch(/^Report refusé/);
      messages.add(withoutRef(err.message, key));
    }
    // Aucun oracle par la clé : un seul message pour les cinq (existence, changement, applicabilité tus).
    expect([...messages]).toHaveLength(1);
    // Fiche du projet : refus avant l'applicabilité (« responsable » n'a évolué que dans le projet), sans valeur de la fiche.
    for (const key of ['objectif', 'projet', 'responsable']) {
      const err = await failure(app.call('documents.applyDivergence', { documentId, versionId, key }));
      expect(err).toEqual({ code: 'FORBIDDEN', message: expect.stringMatching(/^Report refusé : cette valeur irait dans la fiche du projet/), details: REPORT_DETAILS('projects.update', key) });
      expect(leaks(err, [...DOC_SECRETS, 'Description secrète'])).toEqual([]);
    }
    // Rien n'a été écrit : fiche, nom et titre relus par l'administrateur.
    await app.call('access.selectAccount', { accountId: owner.id });
    const project = (await app.call('projects.get', { id: p.id })).project;
    expect(project.fields.objectif).toBe('Objectif MODIFIÉ secret');
    expect(project.name).toBe('P');
    expect((await app.call('items.get', { id: a1.id })).title).toBe('Action une');
    // Report dans un champ du document lui-même : couvert par l'écriture du document.
    await app.call('access.selectAccount', { accountId: (await app.call('access.accounts')).find((a) => a.name === 'Red')!.id });
    const done = await app.call('documents.applyDivergence', { documentId, versionId, key: 'redacteur' });
    expect(done.divergences.divergences.map((d) => d.key)).not.toContain('redacteur');
    expect(leaks(done, DOC_SECRETS)).toEqual([]);
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('items.get', { id: documentId })).fields.redacteur).toBe('Camille');
  }, 60_000);

  it('avec « Lire » et « Modifier » le projet, ou l’objet : le report passe ; les autres lignes, même refus', async () => {
    const { app, p, a1, a3, documentId, versionId, owner } = await documentSetup();
    // Pre : modifie A-1 sans le lire — même refus que pour un élément introuvable (troisième tour).
    await member(app, owner.id, 'Pre', [
      { grant: READ, scope: object(documentId) },
      { grant: WRITE, scope: object(documentId) },
      { grant: { kind: 'capability', method: 'items.update' }, scope: object(a1.id) },
    ]);
    const a1Key = `actions[${a1.ref}].titre`;
    const unread = await failure(app.call('documents.applyDivergence', { documentId, versionId, key: a1Key }));
    const missing = await failure(app.call('documents.applyDivergence', { documentId, versionId, key: 'actions[A-99]' }));
    expect(unread.details).toEqual(REPORT_DETAILS('items.update', a1Key));
    expect(withoutRef(unread.message, a1Key)).toBe(withoutRef(missing.message, 'actions[A-99]'));
    // Quatrième tour : un report dans la fiche exige aussi « Lire un projet » (essai « Modifier un projet » sans
    // « Lire un projet » : même refus, dans le dernier bloc de ce fichier).
    await member(app, owner.id, 'Pro', [
      { grant: READ, scope: object(documentId) },
      { grant: WRITE, scope: object(documentId) },
      { grant: { kind: 'capability', method: 'projects.get' }, scope: { kind: 'project', projectId: p.id } },
      { grant: { kind: 'capability', method: 'projects.update' }, scope: { kind: 'project', projectId: p.id } },
      { grant: READ, scope: object(a1.id) },
      { grant: { kind: 'capability', method: 'items.update' }, scope: object(a1.id) },
    ]);
    // A-3 (existe, illisible) et A-99 (n'existe pas) : même refus — le compte ne lit et n'écrit que A-1.
    const other = await Promise.all([`actions[${a3.ref}]`, 'actions[A-99]'].map(async (key) => withoutRef((await failure(app.call('documents.applyDivergence', { documentId, versionId, key }))).message, key)));
    expect(other[0]).toBe(other[1]);
    await app.call('documents.applyDivergence', { documentId, versionId, key: 'objectif' });
    await app.call('documents.applyDivergence', { documentId, versionId, key: a1Key });
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('projects.get', { id: p.id })).project.fields.objectif).toBe('Objectif du document');
    expect((await app.call('items.get', { id: a1.id })).title).toBe('Titre du document');
  }, 60_000);

  it('rédacteur de tout élément du type listé, sans le lire : même refus pour toute ligne — introuvable, ajoutée, évoluée, reportable', async () => {
    const { app, a1, a2, a3, documentId, versionId, owner } = await documentSetup();
    await member(app, owner.id, 'Typ', [
      { grant: READ, scope: object(documentId) },
      { grant: WRITE, scope: object(documentId) },
      { grant: capability('items.update'), scope: { kind: 'type', typeKey: 'action' } },
    ]);
    // Second tour, oracle figé alors : « introuvable » (A-99) contre « écart structurel » (A-3) disait qu'A-3 existe.
    const keys = ['actions[A-99]', `actions[${a3.ref}]`, `actions[${a2.ref}].titre`, `actions[${a1.ref}].titre`];
    const messages = new Set<string>();
    for (const key of keys) {
      const err = await failure(app.call('documents.applyDivergence', { documentId, versionId, key }));
      expect({ key, code: err.code, details: err.details }).toEqual({ key, code: 'FORBIDDEN', details: REPORT_DETAILS('items.update', key) });
      messages.add(withoutRef(err.message, key));
    }
    expect([...messages]).toHaveLength(1);
    expect([...messages][0]).toMatch(/ne peut pas à la fois lire et modifier/);
    // Lecteur et rédacteur de tout le type listé : il connaît chaque élément — réponses du module, report possible.
    await member(app, owner.id, 'Tyr', [
      { grant: READ, scope: object(documentId) },
      { grant: WRITE, scope: object(documentId) },
      { grant: READ, scope: { kind: 'type', typeKey: 'action' } },
      { grant: capability('items.update'), scope: { kind: 'type', typeKey: 'action' } },
    ]);
    expect(await failure(app.call('documents.applyDivergence', { documentId, versionId, key: 'actions[A-99]' }))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await failure(app.call('documents.applyDivergence', { documentId, versionId, key: `actions[${a3.ref}]` }))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Écart structurel/) });
    await app.call('documents.applyDivergence', { documentId, versionId, key: `actions[${a1.ref}].titre` });
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('items.get', { id: a1.id })).title).toBe('Titre du document');
  }, 60_000);

  it('refus du noyau après le contrôle (règle remplie avant le report, plus après) : refus du module, détails sans valeur de l’objet', async () => {
    const { app, a1, documentId, versionId, owner } = await documentSetup();
    await member(app, owner.id, 'Rul', [
      { grant: READ, scope: object(documentId) },
      { grant: WRITE, scope: object(documentId) },
      { grant: READ, scope: object(a1.id) },
      { grant: capability('items.update'), scope: WS, rule: { op: 'eq', field: 'title', value: 'Action une' } },
    ]);
    const key = `actions[${a1.ref}].titre`;
    const err = await failure(app.call('documents.applyDivergence', { documentId, versionId, key }));
    expect(err).toEqual({ code: 'FORBIDDEN', message: expect.stringMatching(new RegExp(`^Report refusé : cette valeur irait dans l’élément ${a1.ref}`)), details: REPORT_DETAILS('items.update', key) });
    expect(leaks(err.details, ['Mia', 'Titre du document', 'Action une'])).toEqual([]);
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('items.get', { id: a1.id })).title).toBe('Action une');
  }, 60_000);

  it('écriture de la fiche refusée par la décision finale (décision substituée) : refus du module, rien n’est écrit', async () => {
    const { app, p, documentId, versionId, owner } = await documentSetup();
    await member(app, owner.id, 'Pro', [
      { grant: READ, scope: object(documentId) },
      { grant: WRITE, scope: object(documentId) },
      { grant: capability('projects.get'), scope: { kind: 'project', projectId: p.id } },
      { grant: capability('projects.update'), scope: { kind: 'project', projectId: p.id } },
    ]);
    // Défense en profondeur : le contrôle à blanc (fiche sans valeurs) accorde ; l'écriture du noyau, décidée sur les
    // valeurs finales de la fiche, est refusée par une décision substituée à celle du module `access` pour cet essai.
    const session = app.requireSession();
    const installed = session.writeAuthorizer!;
    session.writeAuthorizer = (input, s) =>
      input.method === 'projects.update' && input.target.subject ? { allowed: false, message: 'Refus substitué (essai).', details: null } : installed(input, s);
    try {
      const err = await failure(app.call('documents.applyDivergence', { documentId, versionId, key: 'objectif' }));
      expect(err).toEqual({ code: 'FORBIDDEN', message: expect.stringMatching(/^Report refusé : cette valeur irait dans la fiche du projet/), details: REPORT_DETAILS('projects.update', 'objectif') });
    } finally {
      session.writeAuthorizer = installed;
    }
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('projects.get', { id: p.id })).project.fields.objectif).toBe('Objectif MODIFIÉ secret');
  }, 60_000);
});

/* ------------------------------------------------------------------ Report : réponse identique, quelle que soit la valeur devinée */

/**
 * Méthode à trois champs « référence » (relecture du troisième tour) : champ du document vers une décision, cellule
 * d'une action vers une décision, champ de la fiche vers une action. Après la génération, la décision et l'action
 * désignées changent de titre, et le responsable du projet change : la valeur actuelle porte une donnée que le compte
 * essayé ne lit pas.
 */
async function referencesSetup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const def = noteMethod();
  def.objectTypes.find((t) => t.key === 'note')!.fields.push({ key: 'liee', label: 'Décision liée', type: 'reference', refType: 'decision' });
  def.objectTypes.find((t) => t.key === 'action')!.fields.push({ key: 'liee', label: 'Décision liée', type: 'reference', refType: 'decision' });
  def.projectFields.push({ key: 'phare', label: 'Action phare', type: 'reference', refType: 'action' });
  await app.call('methods.importDefinition', { definition: def });
  const p = await app.call('projects.create', { name: 'P', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Objectif initial', responsable: 'Zed' } });
  const d1 = await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Décision initiale' });
  const a1 = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action une', fields: { liee: d1.id } });
  const a2 = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action phare initiale' });
  const p0 = await app.call('projects.get', { id: p.id });
  await app.call('projects.update', { id: p.id, rev: p0.project.rev, fields: { phare: a2.id } });
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  const bindings = (NOTE_BINDINGS as unknown as Binding[]).map((b) => {
    if (b.slot === 'redacteur') return { ...b, source: 'doc.fields.liee', label: 'Note — Décision liée' };
    if (b.slot === 'statut') return { ...b, source: 'project.fields.phare', label: 'Projet — Action phare' };
    if (b.kind === 'list') return { ...b, columns: b.columns.map((c) => (c.column === 'echeance' ? { ...c, source: 'fields.liee', label: 'Décision liée' } : c)) };
    return b;
  });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const g = await app.call('documents.generate', { projectId: p.id, templateId: t.id, title: 'Doc', fields: { liee: d1.id } });
  const d1Now = await app.call('items.get', { id: d1.id });
  await app.call('items.update', { id: d1.id, rev: d1Now.rev, title: 'Décision SECRÈTE' });
  const a2Now = await app.call('items.get', { id: a2.id });
  await app.call('items.update', { id: a2.id, rev: a2Now.rev, title: 'Phare SECRÈTE' });
  const p1 = await app.call('projects.get', { id: p.id });
  await app.call('projects.update', { id: p.id, rev: p1.project.rev, fields: { responsable: 'Zed-SECRET' } });
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  return { app, p, d1, a1, a2, documentId: g.document.item.id, workingPath: g.document.workingPath!, owner };
}

/**
 * Report essayé sur la dernière version du document : sans rien écrire (`value` absente), ou après avoir écrit une
 * valeur devinée dans la copie de travail (emplacement `tag`) et l'avoir relue (`syncExternal`). Réponse : le refus
 * (code, message, détails), ou `{ applied: true }`.
 */
async function tryReport(app: BackendApp, documentId: string, workingPath: string, key: string, tag?: string, value?: string) {
  if (tag !== undefined && value !== undefined) {
    editDocx(workingPath, (x, name) => (name === 'word/document.xml' ? setControlText(x, tag, value) : x));
    await app.call('documents.syncExternal', { documentId });
  }
  const versionId = (await app.call('documents.get', { documentId })).versions.at(-1)!.id;
  try {
    await app.call('documents.applyDivergence', { documentId, versionId, key });
    return { applied: true };
  } catch (e) {
    const x = e as { code?: unknown; message?: unknown; details?: unknown };
    return { code: x.code, message: x.message, details: x.details };
  }
}

describe('documents.applyDivergence : réponse identique sans rien écrire, avec la valeur juste et avec une fausse', () => {
  it('champ « référence » du document vers une décision illisible : même refus ; lecteur de la décision : réponses du module', async () => {
    const { app, d1, documentId, workingPath, owner } = await referencesSetup();
    await member(app, owner.id, 'Wri', [
      { grant: READ, scope: object(documentId) },
      { grant: WRITE, scope: object(documentId) },
    ]);
    const untouched = await tryReport(app, documentId, workingPath, 'redacteur');
    const right = await tryReport(app, documentId, workingPath, 'redacteur', 'pos:redacteur', `${d1.ref} — Décision SECRÈTE`);
    const wrong = await tryReport(app, documentId, workingPath, 'redacteur', 'pos:redacteur', `${d1.ref} — Mauvais titre`);
    expect(right).toEqual(untouched);
    expect(wrong).toEqual(untouched);
    expect(untouched).toEqual({ code: 'FORBIDDEN', message: expect.stringMatching(/^Report refusé : « Décision liée » désigne un élément/), details: { capability: 'items.get', reason: 'divergence_reference', key: 'redacteur' } });
    expect(JSON.stringify(untouched)).not.toContain('SECRÈTE');
    // Lecteur de la décision désignée : il lit la valeur actuelle — réponses du module, comme sur la base (juste : écart
    // aligné ; fausse : un champ « référence » ne se reporte pas ; vidé : la référence est effacée).
    await member(app, owner.id, 'Wrd', [
      { grant: READ, scope: object(documentId) },
      { grant: WRITE, scope: object(documentId) },
      { grant: READ, scope: object(d1.id) },
    ]);
    expect(await tryReport(app, documentId, workingPath, 'redacteur', 'pos:redacteur', `${d1.ref} — Décision SECRÈTE`)).toMatchObject({ code: 'NOT_FOUND' });
    expect(await tryReport(app, documentId, workingPath, 'redacteur', 'pos:redacteur', `${d1.ref} — Mauvais titre`)).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/référence un élément/) });
    expect(await tryReport(app, documentId, workingPath, 'redacteur', 'pos:redacteur', '')).toEqual({ applied: true });
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('items.get', { id: documentId })).fields.liee ?? null).toBeNull();
  }, 60_000);

  it('cellule « référence » d’une action lue et modifiable, vers une décision illisible : même refus ; lecteur de la décision : réponses du module', async () => {
    const { app, d1, a1, documentId, workingPath, owner } = await referencesSetup();
    await member(app, owner.id, 'Cel', [
      { grant: READ, scope: object(documentId) },
      { grant: WRITE, scope: object(documentId) },
      { grant: READ, scope: object(a1.id) },
      { grant: capability('items.update'), scope: object(a1.id) },
    ]);
    const key = `actions[${a1.ref}].echeance`;
    const untouched = await tryReport(app, documentId, workingPath, key);
    const right = await tryReport(app, documentId, workingPath, key, `pos:${key}`, `${d1.ref} — Décision SECRÈTE`);
    const wrong = await tryReport(app, documentId, workingPath, key, `pos:${key}`, `${d1.ref} — Mauvais titre`);
    expect(right).toEqual(untouched);
    expect(wrong).toEqual(untouched);
    expect(untouched).toMatchObject({ code: 'FORBIDDEN', details: { capability: 'items.get', reason: 'divergence_reference', key } });
    expect(JSON.stringify(untouched)).not.toContain('SECRÈTE');
    // Lecteur de toutes les décisions (portée « type ») : la décision porte sur la ligne de l'élément désigné, comme
    // `items.get` (une cible non résolue ne serait couverte que par une lecture de tout l'espace).
    await member(app, owner.id, 'Cer', [
      { grant: READ, scope: object(documentId) },
      { grant: WRITE, scope: object(documentId) },
      { grant: READ, scope: object(a1.id) },
      { grant: capability('items.update'), scope: object(a1.id) },
      { grant: READ, scope: { kind: 'type', typeKey: 'decision' } },
    ]);
    expect(await tryReport(app, documentId, workingPath, key, `pos:${key}`, `${d1.ref} — Décision SECRÈTE`)).toMatchObject({ code: 'NOT_FOUND' });
    expect(await tryReport(app, documentId, workingPath, key, `pos:${key}`, `${d1.ref} — Mauvais titre`)).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/référence un élément/) });
  }, 60_000);

  it('champ « référence » de la fiche, lue et modifiable, vers une action illisible : même refus ; lecteur de l’action : réponses du module', async () => {
    const { app, p, a2, documentId, workingPath, owner } = await referencesSetup();
    const project = { kind: 'project', projectId: p.id } as const;
    await member(app, owner.id, 'Pjr', [
      { grant: READ, scope: object(documentId) },
      { grant: WRITE, scope: object(documentId) },
      { grant: capability('projects.get'), scope: project },
      { grant: capability('projects.update'), scope: project },
    ]);
    const untouched = await tryReport(app, documentId, workingPath, 'statut');
    const right = await tryReport(app, documentId, workingPath, 'statut', 'pos:statut', `${a2.ref} — Phare SECRÈTE`);
    const wrong = await tryReport(app, documentId, workingPath, 'statut', 'pos:statut', `${a2.ref} — Mauvais titre`);
    expect(right).toEqual(untouched);
    expect(wrong).toEqual(untouched);
    expect(untouched).toMatchObject({ code: 'FORBIDDEN', details: { capability: 'items.get', reason: 'divergence_reference', key: 'statut' } });
    expect(JSON.stringify(untouched)).not.toContain('SECRÈTE');
    await member(app, owner.id, 'Pja', [
      { grant: READ, scope: object(documentId) },
      { grant: WRITE, scope: object(documentId) },
      { grant: capability('projects.get'), scope: project },
      { grant: capability('projects.update'), scope: project },
      { grant: READ, scope: object(a2.id) },
    ]);
    expect(await tryReport(app, documentId, workingPath, 'statut', 'pos:statut', `${a2.ref} — Phare SECRÈTE`)).toMatchObject({ code: 'NOT_FOUND' });
    expect(await tryReport(app, documentId, workingPath, 'statut', 'pos:statut', `${a2.ref} — Mauvais titre`)).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/référence un élément/) });
  }, 60_000);

  it('« Modifier un projet » sans « Lire un projet » : même refus pour toute liaison de la fiche, valeur devinée ou non ; rien n’est écrit', async () => {
    const { app, p, documentId, workingPath, owner } = await referencesSetup();
    await member(app, owner.id, 'Wpj', [
      { grant: READ, scope: object(documentId) },
      { grant: WRITE, scope: object(documentId) },
      { grant: capability('projects.update'), scope: { kind: 'project', projectId: p.id } },
    ]);
    const untouched = await tryReport(app, documentId, workingPath, 'responsable');
    const right = await tryReport(app, documentId, workingPath, 'responsable', 'pos:responsable', 'Zed-SECRET');
    const wrong = await tryReport(app, documentId, workingPath, 'responsable', 'pos:responsable', 'Autre');
    expect(right).toEqual(untouched);
    expect(wrong).toEqual(untouched);
    expect(untouched).toEqual({ code: 'FORBIDDEN', message: expect.stringMatching(/^Report refusé : cette valeur irait dans la fiche du projet/), details: REPORT_DETAILS('projects.update', 'responsable') });
    // Autres liaisons de la fiche (champ, nom) : même message.
    for (const key of ['objectif', 'projet']) {
      const err = await tryReport(app, documentId, workingPath, key);
      expect(err).toEqual({ ...untouched, details: REPORT_DETAILS('projects.update', key) });
    }
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('projects.get', { id: p.id })).project.fields.responsable).toBe('Zed-SECRET');
  }, 60_000);

  it('élément désigné supprimé (hors des éléments du projet) : même refus que pour un élément illisible ; lecteur du projet : réponses du module', async () => {
    const { app, p, d1, documentId, workingPath, owner } = await referencesSetup();
    await member(app, owner.id, 'Wri', [
      { grant: READ, scope: object(documentId) },
      { grant: WRITE, scope: object(documentId) },
    ]);
    const live = await tryReport(app, documentId, workingPath, 'redacteur');
    await app.call('access.selectAccount', { accountId: owner.id });
    await app.call('items.delete', { id: d1.id, rev: (await app.call('items.get', { id: d1.id })).rev });
    await app.call('access.selectAccount', { accountId: (await app.call('access.accounts')).find((a) => a.name === 'Wri')!.id });
    // La comparaison rend désormais l'identifiant brut ; la réponse ne dit pas pour autant que l'élément a disparu.
    expect(await tryReport(app, documentId, workingPath, 'redacteur')).toEqual(live);
    expect(live).toMatchObject({ code: 'FORBIDDEN', details: { reason: 'divergence_reference' } });
    // Lecteur de tout le projet (qui connaît chaque élément) : réponses du module.
    await member(app, owner.id, 'Prw', [
      { grant: READ, scope: { kind: 'project', projectId: p.id } },
      { grant: WRITE, scope: object(documentId) },
    ]);
    expect(await tryReport(app, documentId, workingPath, 'redacteur')).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/a évolué/) });
  }, 60_000);
});
