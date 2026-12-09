/**
 * Essai partagé `acces-canaux-reunion` (fiche `uc08-visibilite` v17 §3.4 ; créé par la tranche FRR, UC-08 M1-d) :
 * chaque canal d'une réunion, chaque secret, pour chaque compte, sur l'API réelle, un point réel et des postes réels.
 *
 * Règle (§2.3, décisions du propriétaire du 18 octobre 2026, D-UC08-7 (1) et D-UC08-8) : **la réunion montre ce
 * qu'elle a écrit ; elle ne lit pas l'élément**. Le titre consigné (événement `created`) et la référence de l'objet créé
 * par l'acceptation d'une proposition de création listée dans la réunion sont rendus (i1, restreint : un objet relié
 * par un tiers reste retiré, B9) ; le titre proposé d'une création acceptée est rendu, ses champs non (i2) ; une
 * création en attente ou rejetée est rendue entière (i3) ; pour un élément visé par une modification ou une transition
 * illisible, le titre de la proposition est rendu, `expected`, `payload.fields`, `toState`, `baseRev` neutres et
 * `stale` faux (i6) ; ordre du jour (i5) et compte rendu (i7) tels quels.
 *
 * Lignes de cette tranche (« Corrigé par » FRR, FHL ou vide) : A1 à A6, B1 à B4, B5d, B6 à B9, C1 à C9 (C6c relevé),
 * D1, E1, E2, F1, G1 ; F2 dans `tests/unit/acces-citations.test.ts`. Rouges avant FRR : B1, B7, C1. Les autres sont des
 * gardes. Lignes d'autres tranches (A3d, B5, C7b, C10, C10b, E3, H1 à H10) : ajoutées par leur tranche (C-8).
 * Ajouts de la relecture hostile de FRR (2026-10-20) : B6 avec Pat (lit tout le projet, sans portée « espace » : passe
 * par la réduction), B6b (Tom lit les réunions et les actions : actions entières, le reste réduit ; une réduction qui
 * retire trop échoue, mutation N3), B10 (suppression puis rétablissement d'un objet créé illisible : réponse de Mia
 * inchangée, majeur 1 ; rouge à `d02400eb`), B5d (écriture refusée), G1 (enregistrements et partages classés une
 * méthode à la fois).
 *
 * Écart de séquence, dit ici : le poste détenteur est inscrit au point sous le jeton de l'administratrice ; un poste
 * n'envoie que les opérations du titulaire de son jeton (les écritures de Rémi y restent locales, « gardées »). Les
 * relevés qui passent par le point après les écritures (E2, F1 au point) portent donc sur des écritures de
 * l'administratrice (compte rendu v2, retraits des points), faites avant ou après les écritures de Rémi (relevés C et
 * D), qui ne quittent pas le poste détenteur. Le compte rendu préparé par Rémi (D1) est la version 3 du poste.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { accessService } from '../../src/backend/modules/access';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { GuestMeetingDocument, MeetingDetail, MeetingProposal, MeetingsConfig } from '../../src/core/contracts/api/meetings';
import type { Actor, FieldValues, HistoryEvent, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { PROVIDER_CATALOG } from '../../src/core/providers';
import { editDocx, setControlText, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const WRITE: AccessPermission['grant'] = { kind: 'nature', nature: 'write' };
const type = (typeKey: string) => ({ kind: 'type', typeKey }) as const;
const object = (objectId: string) => ({ kind: 'object', objectId }) as const;
const MINE: AccessPermission['rule'] = { op: 'eq', field: 'responsable', value: '@moi' };

/** Marqueurs (aucun n'est contenu dans un autre). */
const M = {
  AGENDA: 'AGENDAZQ',
  AUTRE: 'AUTREZQ',
  CIBLE: 'CIBLEZQ',
  PRODUITE: 'PRODUITEZQ',
  DECISION: 'DECISIONZQ',
  MODIFIEE: 'MODIFIEEZQ',
  MAJ: 'MAJZQ',
  MAJCHAMP: 'MAJFZQ',
  ATTENTE: 'ATTENTEZQ',
  ATTCHAMP: 'PENDFZQ',
  REJ: 'REJZQ',
  DEFAUT: 'DEFAUTZQ',
  LIBRE: 'LIBREZQ',
  TRANS: 'TRANSZQ',
  DOCP: 'DOCPZQ',
  CHAMP: 'CHAMPZQ',
  NOUVEAU: 'NOUVEAUZQ',
  VOISINE: 'VOISINEZQ',
  APRES: 'APRESZQ',
  ACTUEL: 'ACTUELZQ',
  VALFICHE: 'VALFICHEZQ',
  SECRETES: 'SECRETESZQ',
} as const;
const ALL_MARKERS = Object.values(M);
/** Titres proches (alerte de similarité) : seule la fin diffère. */
const NEAR = (marker: string) => `Revue budgétaire trimestrielle ${marker}`;

const leaks = (value: unknown, secrets: readonly string[]) => {
  const text = JSON.stringify(value);
  return secrets.filter((s) => text.includes(s));
};
const dataOf = (e: HistoryEvent) => (e.data ?? {}) as Record<string, unknown>;
const profileOf = (app: BackendApp): Actor => (app as unknown as { profile: () => Actor }).profile();

/** Refus d'un appel (code et message). */
async function failure(call: Promise<unknown>): Promise<{ code: unknown; message: string; details: unknown }> {
  try {
    await call;
  } catch (e) {
    const x = e as { code?: unknown; message?: unknown; details?: unknown };
    return { code: x.code, message: String(x.message), details: x.details };
  }
  throw new Error('Appel accepté : un refus était attendu.');
}

/** Types de réunion de la méthode : « Copil » (toutes les sections, un point par défaut) et « Point » (aller-retour). */
const MEETINGS: MeetingsConfig = {
  meetingTypes: [
    {
      key: 'copil',
      label: 'Copil',
      agenda: [M.DEFAUT],
      sections: [
        { key: 'participants', kind: 'participants', title: 'Participants' },
        { key: 'odj', kind: 'agenda', title: 'Ordre du jour' },
        { key: 'faits', kind: 'facts', title: 'Faits' },
        { key: 'valide', kind: 'validated', title: 'Validé' },
        { key: 'attente', kind: 'pending', title: 'En attente' },
        { key: 'ecarte', kind: 'rejected', title: 'Écarté' },
        { key: 'confirmer', kind: 'uncertain', title: 'À confirmer' },
        { key: 'libre', kind: 'free', title: 'Libre' },
      ],
    },
    { key: 'point', label: 'Point', sections: [{ key: 'faits', kind: 'facts', title: 'Faits' }] },
  ],
};

interface World {
  env: TestEnv;
  server: Server;
  authority: PointAuthority;
  sim: SimulatedAssistantServer;
  url: string;
  a: BackendApp;
  stations: Record<'Bea' | 'Cara' | 'Mia', BackendApp>;
  tokens: Record<string, string>;
  ids: Record<string, string>;
  accounts: Record<string, string>;
  projectId: string;
  copil: Item;
  items: Record<'AGENDA' | 'AUTRE' | 'CIBLE' | 'TRANS' | 'VOISINE' | 'PRODUITE' | 'MODIFIEE' | 'DOCP' | 'SECRETES', Item>;
  points: Record<'AGENDA' | 'AUTRE' | 'DEFAUT' | 'LIBRE', string>;
  proposals: Record<'PRODUITE' | 'DECISION' | 'DOCP' | 'ATTENTE' | 'REJ' | 'MAJ' | 'TRANS' | 'NOUVEAU', string>;
  documentId: string;
  /** Détail de la réunion en mode individuel, juste avant le mode d'équipe (B6). */
  individual: MeetingDetail;
  /** Historique de la réunion pour l'administratrice (base de A5, B4). */
  history: HistoryEvent[];
}

let w: World;

async function as(name: string) {
  await w.a.call('access.selectAccount', { accountId: w.accounts[name]! });
}

/** Préparation, mode d'équipe, point réel et postes (séquence de la fiche, §3.4, étapes 1 à 3). */
async function world(): Promise<World> {
  const env = testEnv();
  const sim = await startSimulatedAssistantServer({ key: 'cle-factice', transcript: 'Compte rendu du copil.' });
  const app = (name: string) =>
    env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
  const a = app('A');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const def = noteMethod() as MethodDefinition & { modules?: Record<string, unknown> };
  def.key = 'test.canaux';
  def.name = 'Méthode des canaux de réunion';
  def.modules = { ...(def.modules ?? {}), meetings: MEETINGS };
  await a.call('methods.importDefinition', { definition: def });
  const p = await a.call('projects.create', { name: 'P', methodKey: def.key, fields: { objectif: 'Objectif initial', responsable: 'Zed' } });
  const projectId = p.id;
  const act = (title: string, fields: FieldValues = {}) => a.call('items.create', { projectId, typeKey: 'action', title, fields });
  const AGENDA = await act(M.AGENDA, { priorite: 'normale' });
  const AUTRE = await act(M.AUTRE);
  const CIBLE = await act(M.CIBLE, { responsable: M.ACTUEL });
  const TRANS = await act(M.TRANS);
  const VOISINE = await act(NEAR(M.VOISINE));
  const sched = await a.call('meetings.schedule', { projectId, title: 'Copil', date: '2026-10-10', meetingType: 'copil' });
  const copil = sched.meeting;
  const meetingId = copil.id;
  const DEFAUT = sched.agenda.find((x) => x.title === M.DEFAUT)!.id;
  const pAgenda = await a.call('meetings.addAgendaPoint', { meetingId, itemId: AGENDA.id });
  await a.call('meetings.updateAgendaPoint', { id: pAgenda.id, notes: 'Notes du point repris' });
  const pAutre = await a.call('meetings.addAgendaPoint', { meetingId, itemId: AUTRE.id });
  await a.call('meetings.updateAgendaPoint', { id: pAutre.id, uncertain: true });
  const pLibre = await a.call('meetings.addAgendaPoint', { meetingId, title: M.LIBRE });
  // PRODUITE/CHAMP, titre voisin de VOISINE (alerte), acceptée.
  const produite = await a.call('meetings.createProposal', { meetingId, targetTypeKey: 'action', title: NEAR(M.PRODUITE), fields: { responsable: M.CHAMP } });
  expect(produite.alerts.map((x) => x.targetId)).toContain(VOISINE.id);
  const PRODUITE = (await a.call('meetings.acceptProposal', { id: produite.proposal.id })).item;
  // DECISION acceptée sous MODIFIEE (titre retenu à l'acceptation : événement `created`).
  const decision = await a.call('meetings.createProposal', { meetingId, targetTypeKey: 'decision', title: M.DECISION });
  const MODIFIEE = (await a.call('meetings.acceptProposal', { id: decision.proposal.id, overrides: { title: M.MODIFIEE } })).item;
  // DOCP : document produit (type porteur du trait `document`), sans ligne `document_details`.
  // (`meetings.createProposal` ne propose que des actions ou des décisions : proposition du noyau rattachée à Copil,
  // acceptée par `proposals.accept` — `meetings.acceptProposal` ne traite que les siennes.)
  const docp = await a.call('proposals.create', { projectId, sourceKind: 'meeting', sourceId: meetingId, targetTypeKey: 'note', payload: { title: M.DOCP } });
  const DOCP = (await a.call('proposals.accept', { id: docp.id })).item;
  const attente = await a.call('meetings.createProposal', { meetingId, targetTypeKey: 'action', title: M.ATTENTE, fields: { description: M.ATTCHAMP } });
  const rej = await a.call('meetings.createProposal', { meetingId, targetTypeKey: 'action', title: M.REJ });
  await a.call('meetings.rejectProposal', { id: rej.proposal.id, reason: 'Hors sujet' });
  const src = { projectId, sourceKind: 'meeting', sourceId: meetingId };
  const maj = await a.call('proposals.create', { ...src, kind: 'update', itemId: AGENDA.id, baseRev: AGENDA.rev, payload: { title: M.MAJ, fields: { description: M.MAJCHAMP } } });
  const trans = await a.call('proposals.create', { ...src, kind: 'transition', itemId: TRANS.id, baseRev: TRANS.rev, to: 'en_cours' });
  const nouveau = await a.call('proposals.create', { ...src, kind: 'update', itemId: CIBLE.id, baseRev: CIBLE.rev, payload: { fields: { responsable: M.NOUVEAU } } });
  await a.call('proposals.accept', { id: nouveau.id });
  const draft = await a.call('meetings.generateMinutes', { meetingId });
  expect(draft.rev).toBeGreaterThan(0);
  await a.call('meetings.publishMinutes', { meetingId });
  // L'action créée renommée APRES : son titre consigné reste PRODUITE.
  await a.call('items.update', { id: PRODUITE.id, rev: PRODUITE.rev, title: M.APRES });
  // Document (A6) : report d'un écart de la fiche du projet (VALFICHE), comme `acces-fuites-historique`.
  const t = await a.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: def.key, typeKey: 'note' });
  await a.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await a.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const g = await a.call('documents.generate', { projectId, templateId: t.id, title: 'Doc' });
  const documentId = g.document.item.id;
  const cur = await a.call('projects.get', { id: projectId });
  await a.call('projects.update', { id: projectId, rev: cur.project.rev, fields: { objectif: M.VALFICHE } });
  editDocx(g.document.workingPath!, (x, name) => (name === 'word/document.xml' ? setControlText(x, 'pos:objectif', 'Objectif du document') : x));
  await a.call('documents.syncExternal', { documentId });
  const versionId = (await a.call('documents.get', { documentId })).versions.at(-1)!.id;
  await a.call('documents.applyDivergence', { documentId, versionId, key: 'objectif' });
  const individual = await a.call('meetings.get', { meetingId });

  // Étape 2 : équipe.
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const accounts: Record<string, string> = { Camille: camille.id };
  // B6 (mode individuel) : relevé ici, avant tout changement d'équipe.
  expect(await a.call('meetings.get', { meetingId })).toEqual(individual);
  const account = async (name: string, permissions: AccessPermission[]) => {
    const acc = await a.call('access.createAccount', { name });
    accounts[name] = acc.id;
    if (permissions.length) {
      const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
      await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    }
  };
  const reunion = copil.typeKey;
  await account('Mia', [{ grant: READ, scope: type(reunion) }]);
  await account('Remi', [
    { grant: READ, scope: type(reunion) },
    { grant: WRITE, scope: type(reunion) },
  ]);
  await account('Bea', [{ grant: READ, scope: type('action') }]);
  await account('Cara', [{ grant: READ, scope: WS, rule: MINE }]);
  await account('Gil', []);
  await account('Noor', [{ grant: READ, scope: WS }]);
  // Lecteurs de tout sans le raccourci « lecteur de tout l'espace » : passent par la réduction (B6, B6b).
  await account('Pat', [{ grant: READ, scope: { kind: 'project', projectId } }]);
  await account('Tom', [
    { grant: READ, scope: type(reunion) },
    { grant: READ, scope: type('action') },
  ]);
  await account('Lia', [
    { grant: READ, scope: type(reunion) },
    { grant: { kind: 'group', group: 'links', nature: 'write' }, scope: { kind: 'project', projectId } },
  ]);
  await account('Wil', [{ grant: WRITE, scope: type('action') }]);
  await account('Doc', [{ grant: READ, scope: object(documentId) }]);
  for (const g of ['Bea', 'Cara', 'Gil']) await a.call('meetings.addParticipant', { meetingId, accountId: accounts[g]! });
  // SECRETE-S : action reliée à Copil par un lien `produced_by` posé par le service du noyau (E2 intégrée : comme un
  // lien forgé avant E2 ou reçu d'un point ancien).
  const SECRETES = await act(M.SECRETES);
  a.requireSession().links.create({ projectId, fromId: SECRETES.id, toId: meetingId, kind: 'produced_by' });
  const history = await a.call('history.list', { entityId: meetingId });

  // Étape 3 : point réel, poste détenteur inscrit, postes de Bea, Cara et Mia.
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const pt = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(pt, pointDir, archive);
  const authority = new PointAuthority(pt, pointDir);
  const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const tokens: Record<string, string> = {};
  const tokenOf = async (name: string) => (tokens[name] ??= (await a.call('sync.issueAccountToken', { accountId: accounts[name]!, bootstrapToken: BOOT })).token);
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: await tokenOf('Camille') });
  await a.call('sync.register');
  const stations = {} as World['stations'];
  for (const name of ['Bea', 'Cara', 'Mia'] as const) {
    const s = app(name);
    await s.call('sync.join', { url, profile: 'poste', token: await tokenOf(name), directory: join(env.root, 'espaces', name) });
    await s.call('access.selectAccount', { accountId: accounts[name]! });
    await s.call('sync.syncNow');
    stations[name] = s;
  }
  return {
    env,
    server,
    authority,
    sim,
    url,
    a,
    stations,
    tokens,
    ids: {},
    accounts,
    projectId,
    copil,
    items: { AGENDA, AUTRE, CIBLE, TRANS, VOISINE, PRODUITE, MODIFIEE, DOCP, SECRETES },
    points: { AGENDA: pAgenda.id, AUTRE: pAutre.id, DEFAUT, LIBRE: pLibre.id },
    proposals: {
      PRODUITE: produite.proposal.id,
      DECISION: decision.proposal.id,
      DOCP: docp.id,
      ATTENTE: attente.proposal.id,
      REJ: rej.proposal.id,
      MAJ: maj.id,
      TRANS: trans.id,
      NOUVEAU: nouveau.id,
    },
    documentId,
    individual,
    history,
  };
}

beforeAll(async () => {
  w = await world();
}, 600_000);

afterAll(async () => {
  if (!w) return;
  w.server.closeAllConnections?.();
  await new Promise<void>((r) => w.server.close(() => r()));
  w.authority.close();
  await w.sim.close();
  w.env.cleanup();
});

/* ------------------------------------------------------------------ Assertions par chemin (B1, C1) */

const proposalOf = (d: MeetingDetail, id: string): MeetingProposal => d.proposals.find((x) => x.proposal.id === id)!;

/**
 * B1 (et C1) : ce que la réunion a écrit est rendu, ce qui vient de l'élément est retiré (§2.3, i1 à i7). Les chaînes
 * absentes sont cherchées partout hors du compte rendu (i7 : tel quel).
 */
function expectMeetingChannel(d: MeetingDetail) {
  const titles = (xs: (Item | null)[]) => xs.filter((x): x is Item => !!x).map((x) => x.title);
  // i1 (restreint) : objets créés par une proposition de création de la réunion, sous leur titre consigné.
  expect(titles(d.produced).sort()).toEqual([NEAR(M.PRODUITE), M.MODIFIEE, M.DOCP].sort());
  expect(d.produced.map((i) => i.id).sort()).toEqual([w.items.PRODUITE.id, w.items.MODIFIEE.id, w.items.DOCP.id].sort());
  expect(d.produced.map((i) => i.ref).sort()).toEqual([w.items.PRODUITE.ref, w.items.MODIFIEE.ref, w.items.DOCP.ref].sort());
  for (const i of d.produced) expect({ state: i.state, fields: i.fields, rev: i.rev, updatedAt: i.updatedAt }).toEqual({ state: null, fields: {}, rev: 0, updatedAt: '' });
  // `resultItem` : même entrée réduite pour une création ; `null` pour une modification ou une transition illisible.
  expect(titles(d.proposals.map((x) => x.resultItem)).sort()).toEqual([NEAR(M.PRODUITE), M.MODIFIEE, M.DOCP].sort());
  for (const id of [w.proposals.PRODUITE, w.proposals.DECISION, w.proposals.DOCP]) {
    const mp = proposalOf(d, id);
    expect(mp.resultItem).toEqual(d.produced.find((i) => i.id === mp.proposal.resultItemId));
  }
  expect(proposalOf(d, w.proposals.NOUVEAU).resultItem).toBeNull();
  // i2, i3, i6 : titres des propositions rendus.
  expect(d.proposals.map((x) => x.proposal.payload.title).sort()).toEqual([NEAR(M.PRODUITE), M.DECISION, M.CIBLE, M.MAJ, M.ATTENTE, M.REJ, M.TRANS, M.DOCP].sort());
  // i2 : champs d'une création acceptée retirés ; i3 : création en attente ou rejetée entière.
  expect(proposalOf(d, w.proposals.PRODUITE).proposal.payload.fields).toEqual({});
  expect(proposalOf(d, w.proposals.ATTENTE).proposal).toMatchObject({ status: 'pending', payload: { title: M.ATTENTE, fields: { description: M.ATTCHAMP } } });
  expect(proposalOf(d, w.proposals.REJ).proposal).toMatchObject({ status: 'rejected', decisionNote: 'Hors sujet', payload: { title: M.REJ, fields: {} } });
  // i6 : modification ou transition d'un élément illisible — indices neutres, identifiants rendus.
  for (const id of [w.proposals.MAJ, w.proposals.TRANS, w.proposals.NOUVEAU]) {
    const p = proposalOf(d, id).proposal;
    expect({ fields: p.payload.fields, expected: p.expected, toState: p.toState, baseRev: p.baseRev, stale: p.stale }).toEqual({ fields: {}, expected: null, toState: null, baseRev: null, stale: false });
    expect(p.targetItemId).not.toBeNull();
  }
  expect(proposalOf(d, w.proposals.NOUVEAU).proposal.resultItemId).toBe(w.items.CIBLE.id);
  // i5 : ordre du jour tel quel (titre du point repris : « référence — titre »).
  expect(leaks(d.agenda.map((x) => x.title), [M.AGENDA, M.AUTRE, M.DEFAUT])).toEqual([M.AGENDA, M.AUTRE, M.DEFAUT]);
  expect(d.agenda.find((x) => x.itemId === w.items.AGENDA.id)?.title).toBe(`${w.items.AGENDA.ref} — ${M.AGENDA}`);
  // Absents hors compte rendu.
  const outside = { ...d, minutesDraft: null, minutesVersions: [] };
  expect(leaks(outside, [M.CHAMP, M.NOUVEAU, M.MAJCHAMP, M.VOISINE, M.ACTUEL, M.APRES, M.SECRETES, w.items.VOISINE.id, w.items.SECRETES.id, w.items.SECRETES.ref])).toEqual([]);
  expect(d.proposals.flatMap((x) => x.alerts)).toEqual([]);
}

/** Objets créés par une proposition de création de la réunion (i1 restreint). */
const createdByMeeting = (d: MeetingDetail) => new Set(d.proposals.filter((x) => x.proposal.kind === 'create' && x.proposal.status === 'accepted').map((x) => x.proposal.resultItemId));

/** Compte rendu publié : texte de toutes les sections d'une version. */
const minutesText = (sections: { body: string; title: string }[]) => sections.map((s) => `${s.title}\n${s.body}`).join('\n');

const A1_PRESENT = [M.AGENDA, M.AUTRE, M.CIBLE, M.NOUVEAU, M.PRODUITE, M.CHAMP, M.MODIFIEE, M.ATTENTE, M.MAJ, M.REJ, M.DEFAUT];
const A1_ABSENT = [M.APRES, M.DECISION, M.VOISINE];
const D1_PRESENT = [M.AGENDA, M.AUTRE, M.CIBLE, M.NOUVEAU, M.CHAMP, M.MODIFIEE, M.APRES, M.ATTENTE, M.MAJ, M.REJ, M.DEFAUT, M.TRANS];
const D1_ABSENT = [M.PRODUITE, M.DECISION, M.VOISINE];

/* ------------------------------------------------------------------ Relevé A : copies, base locale, point */

describe('relevé A : postes des invités et de Mia, point réel', () => {
  const copyOf = (name: 'Bea' | 'Cara') => w.stations[name].call('meetings.getGuestCopy', { meetingId: w.copil.id }) as Promise<GuestMeetingDocument>;

  it('marqueurs : aucun n’est contenu dans un autre (une absence exigée ne peut pas être masquée par un autre)', () => {
    expect(ALL_MARKERS.filter((x) => ALL_MARKERS.some((y) => y !== x && y.includes(x)))).toEqual([]);
  });

  it('A1 : Bea, Cara — compte rendu v1 de la copie tel quel', async () => {
    for (const name of ['Bea', 'Cara'] as const) {
      const copy = await copyOf(name);
      expect(copy.minutesVersions.map((v) => v.version)).toEqual([1]);
      const text = minutesText(copy.minutesVersions[0]!.sections);
      expect(leaks(text, A1_PRESENT)).toEqual(A1_PRESENT);
      expect(leaks(text, A1_ABSENT)).toEqual([]);
    }
  });

  it('A2 : Bea, Cara — points de la copie : point par défaut, points repris neutres', async () => {
    for (const name of ['Bea', 'Cara'] as const) {
      const copy = await copyOf(name);
      const titles = copy.agenda.map((x) => x.title);
      expect(titles).toContain(M.DEFAUT);
      expect(titles.filter((t) => /^Point \d+ — élément du projet$/.test(t))).toHaveLength(2);
      expect(leaks(copy.agenda, [M.AGENDA, M.AUTRE])).toEqual([]);
    }
  });

  it('A3 : Bea, Cara — décisions et actions produites de la copie (10A)', async () => {
    const bea = await copyOf('Bea');
    expect(leaks(bea.produced, [M.APRES])).toEqual([M.APRES]);
    // Bea lit les actions : SECRETE-S, action reliée, est une action qu'elle lit ; la décision MODIFIEE, non.
    expect(leaks(bea.produced, [M.MODIFIEE])).toEqual([]);
    const cara = await copyOf('Cara');
    expect(cara.produced.filter((x) => x.typeLabel !== 'Note')).toEqual([]);
  });

  it('A4 : Mia — base locale entière sans aucun marqueur', () => {
    const db = w.stations.Mia.requireSession().db;
    const tables = db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`).map((t) => t.name);
    expect(tables.length).toBeGreaterThan(10);
    const found = tables.flatMap((t) => leaks(db.all(`SELECT * FROM "${t}"`), ALL_MARKERS).map((m) => `${t}:${m}`));
    // Seule exception : le point par défaut du type « Copil » est écrit dans la méthode (définition de l'espace).
    expect(found).toEqual(['method_versions:DEFAUTZQ']);
  });

  it('A5 : Mia — sync.remoteHistory et GET /v1/history : titres de la réunion, aucune cible d’alerte illisible', async () => {
    const remote = (await w.stations.Mia.call('sync.remoteHistory', { projectId: w.projectId, entityId: w.copil.id })) as { source: string; events: HistoryEvent[] };
    expect(remote.source).toBe('point');
    const res = await fetch(`${w.url}/v1/history?projectId=${w.projectId}&entityId=${w.copil.id}`, { headers: { authorization: `Bearer ${w.tokens.Mia}` } });
    expect(res.status).toBe(200);
    const served = (await res.json()) as { events: HistoryEvent[] };
    for (const events of [remote.events, served.events]) {
      expect(events.length).toBeGreaterThan(5);
      expect(leaks(events, [M.AGENDA, M.PRODUITE, M.MODIFIEE, M.REJ])).toEqual([M.AGENDA, M.PRODUITE, M.MODIFIEE, M.REJ]);
      const accepted = events.filter((e) => e.action === 'meetings.proposal_accepted');
      expect(accepted.length).toBeGreaterThan(0);
      for (const e of accepted) expect(Object.keys(dataOf(e))).toEqual(expect.arrayContaining(['itemId', 'itemRef']));
      expect(leaks(events, [w.items.VOISINE.id, `"targetRef":"${w.items.VOISINE.ref}"`, M.VOISINE])).toEqual([]);
    }
    // Sonde : l'administratrice voit la cible d'alerte (l'essai peut échouer).
    expect(leaks(w.history, [w.items.VOISINE.id])).toEqual([w.items.VOISINE.id]);
  });

  it('A6 : Doc — historique du document : versions et résumé neutre, sans la valeur de la fiche', async () => {
    await as('Doc');
    const hist = await w.a.call('history.list', { entityId: w.documentId });
    const reports = hist.filter((e) => e.action === 'documents.divergence_applied');
    expect(reports).toHaveLength(1);
    expect(Object.keys(dataOf(reports[0]!)).sort()).toEqual(['ref', 'summary', 'version']);
    expect(hist.some((e) => e.action !== 'documents.divergence_applied')).toBe(true);
    expect(leaks(hist, [M.VALFICHE])).toEqual([]);
    await as('Camille');
    expect(leaks(await w.a.call('history.list', { entityId: w.documentId }), [M.VALFICHE])).toEqual([M.VALFICHE]);
  });
});

/* ------------------------------------------------------------------ Relevé B : lectures sur le poste détenteur */

describe('relevé B : lectures sur le poste détenteur', () => {
  it('B1 : Mia — meetings.get par chemin (titres consignés rendus, champs et état retirés)', async () => {
    await as('Mia');
    expectMeetingChannel(await w.a.call('meetings.get', { meetingId: w.copil.id }));
  });

  it('B2 : Mia — compte rendu v1 tel quel (i7)', async () => {
    await as('Mia');
    const d = await w.a.call('meetings.get', { meetingId: w.copil.id });
    const text = minutesText(d.minutesVersions[0]!.sections);
    expect(leaks(text, A1_PRESENT)).toEqual(A1_PRESENT);
    expect(leaks(text, A1_ABSENT)).toEqual([]);
  });

  it('B3 : Mia — préparation et contrôle d’une proposition : rien d’un élément illisible', async () => {
    await as('Mia');
    const prep = await w.a.call('meetings.preparation', { meetingId: w.copil.id });
    const alerts = await w.a.call('meetings.checkProposal', { meetingId: w.copil.id, targetTypeKey: 'action', title: NEAR('Mia') });
    expect(alerts).toEqual([]);
    expect(leaks([prep, alerts], [M.VOISINE, M.CHAMP, M.NOUVEAU, M.ACTUEL, M.APRES])).toEqual([]);
    // Sonde : l'administratrice reçoit l'alerte sur VOISINE.
    await as('Camille');
    const full = await w.a.call('meetings.checkProposal', { meetingId: w.copil.id, targetTypeKey: 'action', title: NEAR('Mia') });
    expect(full.map((x) => x.targetId)).toContain(w.items.VOISINE.id);
  });

  it('B4 : Mia — history.list de la réunion (FHL)', async () => {
    await as('Mia');
    const hist = await w.a.call('history.list', { entityId: w.copil.id });
    expect(hist.map((e) => e.id)).toEqual(w.history.map((e) => e.id));
    expect(leaks(hist, [M.REJ, M.AGENDA, M.AUTRE, M.PRODUITE, M.MODIFIEE])).toEqual([M.REJ, M.AGENDA, M.AUTRE, M.PRODUITE, M.MODIFIEE]);
    for (const e of hist.filter((x) => x.action === 'meetings.proposal_accepted')) expect(Object.keys(dataOf(e))).toEqual(expect.arrayContaining(['itemId', 'itemRef']));
    expect(leaks(hist, [M.CHAMP, M.VOISINE, w.items.VOISINE.id])).toEqual([]);
  });

  it('B5d : Bea, Cara, Gil — documents.get de DOCP sur le poste détenteur : lecture accordée (Q-DOC (a)), écriture refusée', async () => {
    await as('Camille');
    const before = await w.a.call('items.get', { id: w.items.DOCP.id });
    for (const name of ['Bea', 'Cara', 'Gil']) {
      await as(name);
      const res = await w.a.call('documents.get', { documentId: w.items.DOCP.id }).then(
        () => 'accordée',
        (e: { code?: string }) => (e.code === 'FORBIDDEN' ? 'refusée' : `accordée (${e.code})`),
      );
      expect(res.startsWith('accordée')).toBe(true);
      // Absent exigé : écriture (la lecture remise à l'invité n'ouvre aucune écriture).
      for (const call of [
        w.a.call('items.update', { id: before.id, rev: before.rev, title: `Titre de ${name}` }),
        w.a.call('items.delete', { id: before.id, rev: before.rev }),
        w.a.call('documents.setArchived', { documentId: before.id, archived: true }),
      ])
        expect((await failure(call)).code).toBe('FORBIDDEN');
    }
    await as('Camille');
    expect(await w.a.call('items.get', { id: w.items.DOCP.id })).toEqual(before);
  });

  it('B6 : Noor, Pat, administratrice, mode individuel — réponse de la base', async () => {
    await as('Camille');
    const base = await w.a.call('meetings.get', { meetingId: w.copil.id });
    expect(base.produced.map((i) => i.title)).toContain(M.SECRETES);
    // Noor : raccourci « lecteur de tout l'espace » ; Pat (tout le projet) passe par la réduction, qui ne doit rien
    // retirer à un compte qui lit chaque élément cité (§2.6 : un filtre qui retire trop échoue).
    for (const name of ['Noor', 'Pat']) {
      await as(name);
      expect(await w.a.call('meetings.get', { meetingId: w.copil.id })).toEqual(base);
    }
    // Mode individuel : relevé à la préparation, juste avant le mode d'équipe (`world`), égal à la réponse de
    // l'administratrice juste après ; la base d'aujourd'hui n'en diffère que par l'équipe (invités, SECRETE-S).
    expect(w.individual.produced.map((i) => i.title).sort()).toEqual([M.APRES, M.MODIFIEE, M.DOCP].sort());
  });

  it('B8 : Mia — items.get des éléments cités refusé ; leurs titres visibles dans meetings.get', async () => {
    await as('Mia');
    for (const it of [w.items.CIBLE, w.items.PRODUITE, w.items.TRANS, w.items.MODIFIEE]) {
      const f = await failure(w.a.call('items.get', { id: it.id }));
      expect(f.code).toBe('FORBIDDEN');
      expect(leaks(f, ALL_MARKERS)).toEqual([]);
    }
    const d = await w.a.call('meetings.get', { meetingId: w.copil.id });
    expect(leaks(d, [M.CIBLE, M.PRODUITE, M.TRANS, M.MODIFIEE])).toEqual([M.CIBLE, M.PRODUITE, M.TRANS, M.MODIFIEE]);
  });

  it('B9 : Mia, Lia — toute réponse de la réunion : objets produits par une proposition de création seulement, rien de SECRETE-S', async () => {
    await as('Camille');
    const base = await w.a.call('meetings.get', { meetingId: w.copil.id });
    // Sonde : SECRETE-S est bien un objet produit de la réunion (lien `produced_by`).
    expect(base.produced.map((i) => i.id)).toContain(w.items.SECRETES.id);
    const proposal = proposalOf(base, w.proposals.ATTENTE);
    for (const name of ['Mia', 'Lia']) {
      await as(name);
      const read = await w.a.call('meetings.get', { meetingId: w.copil.id });
      const access = accessService(w.a.requireSession());
      const answers: unknown[] = [read, ...['meetings.updateNotes', 'meetings.setMeetingType', 'meetings.schedule'].map((m) => access.filterResult(m, base, profileOf(w.a)))];
      for (const d of answers as MeetingDetail[]) {
        expect(d).toEqual(read);
        const created = createdByMeeting(d);
        expect(d.produced.every((i) => created.has(i.id))).toBe(true);
      }
      answers.push(access.filterResult('meetings.createProposal', proposal, profileOf(w.a)));
      expect(leaks(answers, [M.SECRETES, w.items.SECRETES.id, w.items.SECRETES.ref])).toEqual([]);
    }
  });

  it('B6b : Tom (lit les réunions et les actions) — actions citées entières, décision et note réduites', async () => {
    await as('Camille');
    const base = await w.a.call('meetings.get', { meetingId: w.copil.id });
    await as('Tom');
    const d = await w.a.call('meetings.get', { meetingId: w.copil.id });
    const readByTom = (i: Item) => i.typeKey === 'action' || i.typeKey === w.copil.typeKey;
    // Objets lus : rendus tels quels, dans l'ordre de la base ; objets créés illisibles : entrée réduite (i1).
    expect(d.produced.filter(readByTom)).toEqual(base.produced.filter(readByTom));
    expect(d.produced.filter(readByTom).map((i) => i.title)).toEqual(expect.arrayContaining([M.APRES, M.SECRETES]));
    const unread = d.produced.filter((i) => !readByTom(i));
    expect(unread.map((i) => i.title).sort()).toEqual([M.MODIFIEE, M.DOCP].sort());
    for (const i of unread) expect({ state: i.state, fields: i.fields, rev: i.rev }).toEqual({ state: null, fields: {}, rev: 0 });
    // Propositions dont l'élément cité est une action (lue) : égales à la base, `expected`, `toState`, `baseRev`, champs
    // compris — une réduction appliquée à un élément lu fait échouer cette ligne (mutation N3).
    for (const id of [w.proposals.PRODUITE, w.proposals.MAJ, w.proposals.TRANS, w.proposals.NOUVEAU, w.proposals.ATTENTE, w.proposals.REJ]) {
      const mine = proposalOf(d, id);
      const theirs = proposalOf(base, id);
      expect(mine.proposal).toEqual(theirs.proposal);
      expect(mine.resultItem).toEqual(theirs.resultItem);
    }
    expect(proposalOf(d, w.proposals.MAJ).proposal).toMatchObject({ payload: { fields: { description: M.MAJCHAMP } }, baseRev: w.items.AGENDA.rev });
    expect(proposalOf(d, w.proposals.MAJ).proposal.expected).not.toBeNull();
    expect(proposalOf(d, w.proposals.TRANS).proposal.toState).toBe('en_cours');
    // Décision et note : création acceptée d'un objet illisible (i2) ; objet issu = l'entrée réduite de `produced[]`.
    for (const id of [w.proposals.DECISION, w.proposals.DOCP]) {
      const mp = proposalOf(d, id);
      expect(mp.proposal.payload.fields).toEqual({});
      expect(mp.resultItem).toEqual(unread.find((i) => i.id === mp.proposal.resultItemId));
    }
  });

  it('B10 : Mia — suppression puis rétablissement d’un objet créé illisible : réponse inchangée (aucune déduction par différence)', async () => {
    await as('Mia');
    const before = await w.a.call('meetings.get', { meetingId: w.copil.id });
    expect(before.produced.map((i) => i.id)).toEqual(expect.arrayContaining([w.items.MODIFIEE.id, w.items.PRODUITE.id]));
    for (const key of ['MODIFIEE', 'PRODUITE'] as const) {
      await as('Camille');
      const it0 = await w.a.call('items.get', { id: w.items[key].id });
      await w.a.call('items.delete', { id: it0.id, rev: it0.rev });
      try {
        // Sonde : l'administratrice voit la suppression (objet retiré de `produced[]`, objet issu marqué supprimé).
        const admin = await w.a.call('meetings.get', { meetingId: w.copil.id });
        expect(admin.produced.map((i) => i.id)).not.toContain(it0.id);
        expect(admin.proposals.find((x) => x.proposal.resultItemId === it0.id)!.resultItem!.deletedAt).not.toBeNull();
        await as('Mia');
        const access = accessService(w.a.requireSession());
        expect(await w.a.call('meetings.get', { meetingId: w.copil.id })).toEqual(before);
        for (const m of ['meetings.updateNotes', 'meetings.setMeetingType', 'meetings.schedule']) expect(access.filterResult(m, admin, profileOf(w.a))).toEqual(before);
      } finally {
        // Rétabli même après un échec : les relevés suivants gardent l'objet.
        await as('Camille');
        const it1 = await w.a.call('items.get', { id: it0.id });
        await w.a.call('items.restore', { id: it1.id, rev: it1.rev });
      }
      await as('Mia');
      expect(await w.a.call('meetings.get', { meetingId: w.copil.id })).toEqual(before);
    }
  });

  it('B11 : Mia — un second événement `created` plus récent ne remplace pas le titre consigné (le premier fait foi)', async () => {
    await as('Mia');
    const before = await w.a.call('meetings.get', { meetingId: w.copil.id });
    await as('Camille');
    const admin = await w.a.call('meetings.get', { meetingId: w.copil.id });
    await as('Mia');
    const access = accessService(w.a.requireSession());
    const db = w.a.requireSession().db;
    const first = db.all<{ project_id: string; data: string }>(`SELECT project_id, data FROM events WHERE entity_kind = 'item' AND action = 'created' AND entity_id = ? ORDER BY seq`, w.items.MODIFIEE.id);
    expect(first).toHaveLength(1);
    const forged = JSON.stringify({ ...JSON.parse(first[0]!.data), title: 'FAUXCREEZQ' });
    // Historique en ajout seul (déclencheurs) : la ligne est ajoutée dans une transaction annulée aussitôt après la lecture.
    db.run('BEGIN');
    let reduced: unknown;
    try {
      db.run(`INSERT INTO events (id, at, project_id, entity_kind, entity_id, action, data) VALUES (?, ?, ?, 'item', ?, 'created', ?)`, 'sonde-b11', '2026-10-20T00:00:00.000Z', first[0]!.project_id, w.items.MODIFIEE.id, forged);
      reduced = access.filterResult('meetings.updateNotes', admin, profileOf(w.a));
    } finally {
      db.run('ROLLBACK');
    }
    expect(leaks(reduced, ['FAUXCREEZQ'])).toEqual([]);
    expect(reduced).toEqual(before);
  });
});

/* ------------------------------------------------------------------ Étape 5 : éléments visés changés (B7) */

describe('étape 5 : l’administratrice change AGENDA et TRANS', () => {
  it('B7 : Mia — propositions visant un élément changé : ni « périmée », ni révision, ni valeurs avant', async () => {
    await as('Camille');
    const agenda = await w.a.call('items.get', { id: w.items.AGENDA.id });
    await w.a.call('items.update', { id: agenda.id, rev: agenda.rev, fields: { priorite: 'haute' } });
    const trans = await w.a.call('items.get', { id: w.items.TRANS.id });
    await w.a.call('items.transition', { id: trans.id, rev: trans.rev, to: 'en_cours' });
    // Sonde : pour l'administratrice, les deux propositions sont périmées.
    const base = await w.a.call('meetings.get', { meetingId: w.copil.id });
    expect([w.proposals.MAJ, w.proposals.TRANS].map((id) => proposalOf(base, id).proposal.stale)).toEqual([true, true]);
    await as('Mia');
    const d = await w.a.call('meetings.get', { meetingId: w.copil.id });
    for (const id of [w.proposals.MAJ, w.proposals.TRANS]) {
      const p = proposalOf(d, id).proposal;
      expect({ stale: p.stale, baseRev: p.baseRev, expected: p.expected }).toEqual({ stale: false, baseRev: null, expected: null });
    }
    expect(JSON.stringify(d.proposals)).not.toContain('"stale":true');
  });
});

/* ------------------------------------------------------------------ Relevé E : compte rendu v2 (administratrice) */

describe('relevé E : compte rendu v2, copies resynchronisées', () => {
  it('E1 : Mia — compte rendu v2 tel quel (limite i7 acceptée)', async () => {
    await as('Camille');
    await w.a.call('meetings.generateMinutes', { meetingId: w.copil.id });
    await w.a.call('meetings.publishMinutes', { meetingId: w.copil.id, reason: 'Version mise à jour' });
    await as('Mia');
    const d = await w.a.call('meetings.get', { meetingId: w.copil.id });
    const text = minutesText(d.minutesVersions.find((v) => v.version === 2)!.sections);
    expect(leaks(text, D1_PRESENT)).toEqual(D1_PRESENT);
    expect(leaks(text, D1_ABSENT)).toEqual([]);
  });

  it('E2 : Bea, Cara — copie après synchronisation : A1 et APRES', async () => {
    await as('Camille');
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true });
    for (const name of ['Bea', 'Cara'] as const) {
      await w.stations[name].call('sync.syncNow');
      const copy = (await w.stations[name].call('meetings.getGuestCopy', { meetingId: w.copil.id })) as GuestMeetingDocument;
      expect(copy.minutesVersions.map((v) => v.version)).toEqual([1, 2]);
      const text = minutesText(copy.minutesVersions.flatMap((v) => v.sections));
      expect(leaks(text, [...A1_PRESENT, M.APRES])).toEqual([...A1_PRESENT, M.APRES]);
      expect(leaks(text, [M.DECISION, M.VOISINE])).toEqual([]);
    }
  });
});

/* ------------------------------------------------------------------ Relevé C : écritures de Rémi (poste détenteur) */

describe('relevé C : écritures de Rémi (lit et écrit le type réunion)', () => {
  it('C1 : Rémi — meetings.get, updateNotes, setMeetingType (aller-retour) : comme B1', async () => {
    await as('Remi');
    expectMeetingChannel(await w.a.call('meetings.get', { meetingId: w.copil.id }));
    expectMeetingChannel(await w.a.call('meetings.updateNotes', { meetingId: w.copil.id, generalNotes: 'Notes de Rémi' }));
    const point = await w.a.call('meetings.setMeetingType', { meetingId: w.copil.id, meetingType: 'point' });
    expect(point.meetingType.key).toBe('point');
    expectMeetingChannel(point);
    expectMeetingChannel(await w.a.call('meetings.setMeetingType', { meetingId: w.copil.id, meetingType: 'copil' }));
  });

  it('C2 : Rémi — addAgendaPoint de CIBLE : refus sans secret', async () => {
    await as('Remi');
    const f = await failure(w.a.call('meetings.addAgendaPoint', { meetingId: w.copil.id, itemId: w.items.CIBLE.id }));
    expect(f.code).toBe('FORBIDDEN');
    expect(leaks(f, ALL_MARKERS)).toEqual([]);
  });

  it('C3 : Rémi — addAgendaPoint libre : réponse normale', async () => {
    await as('Remi');
    const pt = await w.a.call('meetings.addAgendaPoint', { meetingId: w.copil.id, title: 'Point de Rémi' });
    expect(pt).toMatchObject({ title: 'Point de Rémi', itemId: null });
    w.ids.remiPoint = pt.id;
  });

  it('C4, C4b, C5 : Rémi — updateAgendaPoint, renvoi inchangé, moveAgendaPoint : titres rendus, aucun événement au renvoi', async () => {
    await as('Remi');
    const updated = await w.a.call('meetings.updateAgendaPoint', { id: w.points.AGENDA, notes: 'Notes de Rémi sur le point' });
    expect(updated.title).toBe(`${w.items.AGENDA.ref} — ${M.AGENDA}`);
    const before = (await w.a.call('history.list', { entityId: w.copil.id })).length;
    const again = await w.a.call('meetings.updateAgendaPoint', { id: w.points.AGENDA, notes: 'Notes de Rémi sur le point' });
    expect(again.title).toBe(updated.title);
    expect((await w.a.call('history.list', { entityId: w.copil.id })).length).toBe(before);
    const moved = await w.a.call('meetings.moveAgendaPoint', { id: w.points.AGENDA, direction: 'down' });
    expect(leaks(moved.map((x) => x.title), [M.AGENDA, M.AUTRE, M.DEFAUT])).toEqual([M.AGENDA, M.AUTRE, M.DEFAUT]);
  });

  it('C6a : Rémi — createProposal et checkProposal : son titre, aucune alerte sur un élément illisible', async () => {
    await as('Remi');
    const check = await w.a.call('meetings.checkProposal', { meetingId: w.copil.id, targetTypeKey: 'action', title: NEAR('Rémi') });
    expect(check).toEqual([]);
    const made = await w.a.call('meetings.createProposal', { meetingId: w.copil.id, targetTypeKey: 'action', title: NEAR('Rémi') });
    expect(made.proposal.payload.title).toBe(NEAR('Rémi'));
    expect(made.alerts).toEqual([]);
    expect(leaks(made, [M.VOISINE, M.CHAMP, M.NOUVEAU, M.APRES, M.PRODUITE, w.items.VOISINE.id])).toEqual([]);
    // Sonde : l'administratrice reçoit des alertes sur le même titre.
    await as('Camille');
    expect((await w.a.call('meetings.checkProposal', { meetingId: w.copil.id, targetTypeKey: 'action', title: NEAR('Rémi') })).length).toBeGreaterThan(0);
  });

  it('C6b : Rémi — proposals.create d’une action rattachée : refus (cible : l’action), sans secret', async () => {
    await as('Remi');
    const f = await failure(w.a.call('proposals.create', { projectId: w.projectId, sourceKind: 'meeting', sourceId: w.copil.id, targetTypeKey: 'action', payload: { title: 'Action de Rémi' } }));
    expect(f.code).toBe('FORBIDDEN');
    expect(leaks(f, ALL_MARKERS)).toEqual([]);
  });

  it('C6c (relevé) : Wil — proposals.create d’une modification de CIBLE rattachée à Copil', async () => {
    await as('Wil');
    const cible = { projectId: w.projectId, sourceKind: 'meeting', sourceId: w.copil.id, kind: 'update' as const, itemId: w.items.CIBLE.id, baseRev: 2, payload: { fields: { description: 'Valeur de Wil' } } };
    const outcome = await w.a.call('proposals.create', cible).then(
      (p) => ({ accepted: true, response: p }),
      (e: { code?: string; message?: string }) => ({ accepted: false, response: { code: e.code, message: e.message } }),
    );
    // Relevé (décision d'E2, intégrée : source non citable par Wil, qui ne lit pas Copil) ; la réponse d'une écriture
    // acceptée reste hors de FRR (E1).
    expect(outcome).toMatchObject({ accepted: false, response: { code: 'FORBIDDEN' } });
    expect(leaks(outcome, ALL_MARKERS)).toEqual([]);
  });

  it('C7 : Rémi — acceptProposal : refus (le rejet est la ligne C7b, tranche RJ)', async () => {
    await as('Remi');
    const f = await failure(w.a.call('meetings.acceptProposal', { id: w.proposals.ATTENTE }));
    expect(f.code).toBe('FORBIDDEN');
    expect(leaks(f, ALL_MARKERS)).toEqual([]);
  });

  it('C8 : Rémi — participants, réunion (items.*), schedule, recordings.* dont transcribe : chaque écriture acceptée', async () => {
    // Connexion de transcription simulée et avis d'enregistrement, posés par l'administratrice.
    await as('Camille');
    let e = await w.a.call('providers.create', { providerId: 'transcription-external', baseUrl: w.sim.base.openai, model: 'modele-simule-a' });
    e = await w.a.call('providers.setKey', { id: e.id, key: 'cle-factice' });
    await w.a.call('providers.test', { id: e.id });
    e = await w.a.call('providers.enable', { id: e.id, rev: (await w.a.call('providers.get', { id: e.id })).rev, consent: true });
    await w.a.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
    expect(PROVIDER_CATALOG.some((x) => x.id === 'transcription-external')).toBe(true);
    await as('Remi');
    const meetingId = w.copil.id;
    const part = await w.a.call('meetings.addParticipant', { meetingId, name: 'Invitée extérieure' });
    await w.a.call('meetings.updateParticipant', { id: part.id, attendance: 'present' });
    expect(await w.a.call('meetings.removeParticipant', { id: part.id })).toBeNull();
    let m = await w.a.call('items.get', { id: meetingId });
    m = await w.a.call('items.update', { id: meetingId, rev: m.rev, fields: { lieu: 'Salle 2' } });
    // Le contrôle de clôture (SCR-A2) refuse `tenue` tant qu'une présence est inconnue : refus attendu, rien n'est écrit.
    const refused = await failure(w.a.call('items.transition', { id: meetingId, rev: m.rev, to: 'tenue' }));
    expect(refused.message).toContain('présence');
    // Présences qualifiées par Rémi lui-même (même droit d'écriture sur les participants) : la clôture est alors acceptée.
    const detail = await w.a.call('meetings.get', { meetingId });
    for (const p of detail.participants.filter((x) => x.attendance === 'unknown')) {
      await w.a.call('meetings.updateParticipant', { id: p.id, attendance: 'present' });
    }
    m = await w.a.call('items.get', { id: meetingId });
    m = await w.a.call('items.transition', { id: meetingId, rev: m.rev, to: 'tenue' });
    m = await w.a.call('items.transition', { id: meetingId, rev: m.rev, to: 'planifiee' });
    m = await w.a.call('items.delete', { id: meetingId, rev: m.rev });
    m = await w.a.call('items.restore', { id: meetingId, rev: m.rev });
    expect(m.deletedAt).toBeNull();
    const other = await w.a.call('meetings.schedule', { projectId: w.projectId, title: 'Revue de Rémi', date: '2026-10-21', meetingType: 'copil', typeKey: w.copil.typeKey });
    expect(other.meeting.title).toBe('Revue de Rémi');
    await w.a.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    mkdirSync(join(w.env.root, 'sources'), { recursive: true });
    const audio = join(w.env.root, 'sources', 'copil.wav');
    writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 1)]));
    const rec = await w.a.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const pv = await w.a.call('recordings.previewSend', { recordingId: rec.id, configId: e.id });
    const t = await w.a.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, fingerprint: pv.fingerprint, consent: true });
    expect(t.id).toBeTruthy();
    expect((await w.a.call('recordings.meeting', { meetingId })).recordings.map((r) => r.id)).toContain(rec.id);
  });

  it('C9 : Rémi — history.list de la réunion : comme B4 (FHL)', async () => {
    await as('Remi');
    const hist = await w.a.call('history.list', { entityId: w.copil.id });
    expect(leaks(hist, [M.REJ, M.AGENDA, M.AUTRE, M.PRODUITE, M.MODIFIEE])).toEqual([M.REJ, M.AGENDA, M.AUTRE, M.PRODUITE, M.MODIFIEE]);
    expect(leaks(hist, [M.CHAMP, M.VOISINE, w.items.VOISINE.id])).toEqual([]);
  });
});

/* ------------------------------------------------------------------ Relevé D : Rémi prépare le compte rendu (R1) */

describe('relevé D : Rémi prépare, enregistre et publie le compte rendu', () => {
  it('D1 : préparation, enregistrement, publication — figée par R1', async () => {
    await as('Remi');
    const draft = await w.a.call('meetings.generateMinutes', { meetingId: w.copil.id });
    const text = minutesText(draft.sections);
    expect(leaks(text, D1_PRESENT)).toEqual(D1_PRESENT);
    expect(leaks(text, D1_ABSENT)).toEqual([]);
    const saved = await w.a.call('meetings.saveMinutesDraft', { meetingId: w.copil.id, rev: draft.rev, sections: draft.sections.map((s) => ({ key: s.key, body: s.body })) });
    expect(minutesText(saved.sections)).toBe(text);
    const published = await w.a.call('meetings.publishMinutes', { meetingId: w.copil.id, reason: 'Préparé par Rémi' });
    expect(minutesText(published.sections)).toBe(text);
  });
});

/* ------------------------------------------------------------------ Relevé F : retraits des points, historique */

describe('relevé F : retraits des points, historique relu sur le poste et au point', () => {
  it('F1 : Mia, Rémi — historique après retraits (poste et point, FHL)', async () => {
    await as('Camille');
    for (const id of [w.points.AUTRE, w.points.DEFAUT, w.points.LIBRE]) expect(await w.a.call('meetings.removeAgendaPoint', { id })).toBeNull();
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const wanted = [M.DEFAUT, M.LIBRE, M.AUTRE, M.REJ];
    const check = (events: HistoryEvent[]) => {
      expect(events.filter((e) => e.action === 'meetings.agenda_removed')).toHaveLength(3);
      expect(leaks(events, wanted)).toEqual(wanted);
      for (const e of events.filter((x) => x.action === 'meetings.proposal_accepted')) expect(Object.keys(dataOf(e))).toEqual(expect.arrayContaining(['itemId', 'itemRef']));
      expect(leaks(events, [w.items.VOISINE.id, M.VOISINE, M.CHAMP])).toEqual([]);
    };
    for (const name of ['Mia', 'Remi']) {
      await as(name);
      check(await w.a.call('history.list', { entityId: w.copil.id }));
    }
    const remote = (await w.stations.Mia.call('sync.remoteHistory', { projectId: w.projectId, entityId: w.copil.id })) as { source: string; events: HistoryEvent[] };
    expect(remote.source).toBe('point');
    check(remote.events);
  });
});

/* ------------------------------------------------------------------ Relevé G : inventaire fermé (§1.3.1) */

/**
 * G1 : chaque méthode des réunions, des enregistrements et du partage des enregistrements, plus les canaux rattachés
 * (§1.3.1, règle de fermeture), est classée ; une méthode ajoutée sans classement fait échouer l'essai. Les classes
 * « détail » et « proposition » sont éprouvées : leur réponse passe par la même réduction que `meetings.get`.
 */
const CHANNELS: Record<string, 'detail' | 'proposal' | 'preparation' | 'alerts' | 'list' | 'agenda' | 'minutes' | 'other' | 'history' | 'rattachement' | 'recording' | 'share'> = {
  'meetings.get': 'detail',
  'meetings.updateNotes': 'detail',
  'meetings.setMeetingType': 'detail',
  'meetings.schedule': 'detail',
  'meetings.createProposal': 'proposal',
  'meetings.preparation': 'preparation',
  'meetings.checkProposal': 'alerts',
  'meetings.list': 'list',
  'meetings.config': 'other',
  'meetings.validateConfig': 'other',
  'meetings.examples': 'other',
  'meetings.listInvited': 'list',
  'meetings.getGuestCopy': 'other',
  'meetings.addAgendaPoint': 'agenda',
  'meetings.updateAgendaPoint': 'agenda',
  'meetings.moveAgendaPoint': 'agenda',
  'meetings.removeAgendaPoint': 'agenda',
  'meetings.addParticipant': 'other',
  'meetings.updateParticipant': 'other',
  'meetings.removeParticipant': 'other',
  'meetings.addAttachment': 'other',
  'meetings.removeAttachment': 'other',
  'meetings.restoreAttachmentFile': 'other',
  // Dérivation d'un PDF jetable depuis une pièce jointe (SCR-E5b) : ne rend ni réunion ni participant, seulement un chemin temporaire.
  'meetings.slideDeck': 'other',
  'meetings.acceptProposal': 'rattachement',
  'meetings.rejectProposal': 'rattachement',
  'meetings.generateMinutes': 'minutes',
  'meetings.saveMinutesDraft': 'minutes',
  // Compte rendu au choix (C1) : mode et repères de point propres au poste, source du brouillon en lecture.
  'meetings.setMinutesMode': 'minutes',
  'meetings.setSpokenMark': 'minutes',
  'meetings.minutesSource': 'other',
  'meetings.publishMinutes': 'minutes',
  // Journal de séance de la console (r2-seance, mandat D-288) : écriture propre au poste, ne rend que { written }.
  'meetings.logSession': 'minutes',
  // Modalité et lien d'accès (r3-avant, mandat D-288) : ne rend que { modality, accessLink } ; notes privées de l'animateur, propres
  // au poste, lues par un canal à part (jamais dans `meetings.get`).
  'meetings.setAccess': 'other',
  'meetings.savePrivateNotes': 'other',
  'meetings.privateNotes': 'other',
  // Lecture du compte rendu publié (catalogue : lecture, droit `meetings`, portée item('meetingId')).
  'meetings.exportMinutes': 'minutes',
  'proposals.create': 'rattachement',
  'proposals.accept': 'rattachement',
  'proposals.reject': 'rattachement',
  'links.create': 'rattachement',
  'links.delete': 'rattachement',
  'providers.run': 'other',
  'providers.preview': 'other',
  'history.list': 'history',
  'sync.remoteHistory': 'history',
  // Enregistrements (§1.3.1 : « non », aucun élément du projet rendu) — une méthode à la fois, liste fermée.
  'recordings.abortCapture': 'recording',
  'recordings.appendCapture': 'recording',
  'recordings.applyRetention': 'recording',
  'recordings.audioData': 'recording',
  // C2 : suivi, annulation et mesure de la transcription du poste (aucun élément du projet rendu).
  'recordings.cancelTranscription': 'recording',
  'recordings.measures': 'recording',
  'recordings.setMeasure': 'recording',
  'recordings.transcriptionProgress': 'recording',
  'recordings.captures': 'recording',
  'recordings.extractActions': 'recording',
  'recordings.importAudio': 'recording',
  // Import d'une transcription faite ailleurs (r1-sources, mandat D-288) : rend un résumé d'enregistrement, comme importAudio.
  'recordings.importTranscript': 'recording',
  'recordings.list': 'recording',
  'recordings.meeting': 'recording',
  'recordings.pauseCapture': 'recording',
  'recordings.previewExtraction': 'recording',
  'recordings.previewRetention': 'recording',
  'recordings.previewSend': 'recording',
  'recordings.recordConsent': 'recording',
  'recordings.recoverCapture': 'recording',
  'recordings.redeemSendConsent': 'recording',
  'recordings.resumeCapture': 'recording',
  'recordings.sendAllowed': 'recording',
  'recordings.setAutoRetention': 'recording',
  'recordings.setNotice': 'recording',
  'recordings.setRetention': 'recording',
  'recordings.settings': 'recording',
  'recordings.startCapture': 'recording',
  'recordings.stopCapture': 'recording',
  // Test du micro avant la séance (r3-micro, mandat D-288, D-304) : rien d'écrit, ne rend qu'un identifiant et une échéance.
  'recordings.testMicrophone': 'recording',
  'recordings.transcribe': 'recording',
  // Correction d'un texte transcrit (C1) : nouvelle version de la transcription, l'original est gardé.
  'recordings.correctTranscript': 'recording',
  'recordings.transcript': 'recording',
  // Partage des enregistrements (§1.3.1 : « non ») ; la publication d'extraction écrit des propositions (rattachement).
  'recordingShares.authorization': 'share',
  'recordingShares.autoRetention': 'share',
  'recordingShares.content': 'share',
  'recordingShares.copyFile': 'share',
  'recordingShares.decideGrant': 'share',
  'recordingShares.flagConsentWithdrawn': 'share',
  'recordingShares.grants': 'share',
  'recordingShares.list': 'share',
  'recordingShares.preview': 'share',
  'recordingShares.publish': 'share',
  'recordingShares.publishProposals': 'rattachement',
  'recordingShares.purge': 'share',
  'recordingShares.purgeAsManager': 'share',
  'recordingShares.received': 'share',
  'recordingShares.requestGrant': 'share',
  'recordingShares.retire': 'share',
  'recordingShares.retireNow': 'share',
  'recordingShares.setAuthorization': 'share',
  'recordingShares.setAutoRetention': 'share',
  'recordingShares.stop': 'share',
  'recordingShares.stopAsManager': 'share',
};

describe('relevé G : inventaire fermé des canaux de la réunion', () => {
  it('G1 : chaque méthode des réunions, enregistrements et partages classée ; détail et proposition réduits comme meetings.get', async () => {
    const methods = Object.keys(API_PARAM_SCHEMAS);
    const families = methods.filter((m) => /^(meetings|recordings|recordingShares)\./.test(m));
    // Liste fermée : toute méthode de ces familles, enregistrements et partages compris, est classée une à une ; une
    // méthode nouvelle fait échouer l'essai, et toute méthode du classement existe au catalogue.
    expect(families.filter((m) => !(m in CHANNELS))).toEqual([]);
    expect(families.filter((m) => m.startsWith('recordings.') || m.startsWith('recordingShares.')).length).toBeGreaterThan(10);
    expect(Object.keys(CHANNELS).filter((m) => !methods.includes(m))).toEqual([]);
    // Les méthodes qui rendent le détail ou une proposition de la réunion passent par la même réduction.
    await as('Camille');
    const base = await w.a.call('meetings.get', { meetingId: w.copil.id });
    await as('Mia');
    const access = accessService(w.a.requireSession());
    const read = access.filterResult('meetings.get', base, profileOf(w.a));
    for (const [m, kind] of Object.entries(CHANNELS)) {
      if (kind === 'detail') expect(access.filterResult(m, base, profileOf(w.a))).toEqual(read);
      if (kind === 'proposal') for (const mp of base.proposals) expect(access.filterResult(m, mp, profileOf(w.a))).toEqual((read as MeetingDetail).proposals.find((x) => x.proposal.id === mp.proposal.id));
    }
  });
});
