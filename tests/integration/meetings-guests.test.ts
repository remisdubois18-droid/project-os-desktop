/**
 * Lot L4 des réunions partagées (R-48 ; arbitrages REP-20261008-1800-K-L4), sur l'API réelle et le **vrai port**
 * du module (jamais de bouchon) :
 * - L4.2 : participant relié à un compte actif de l'espace — nom suivi au renommage, déliaison et retrait
 *   d'invitation signalés à l'historique (`withdrawnAccountId`, lu par la remise des copies en L4.5) ;
 * - L4.3 : `guestsOf` dans ses trois sens (réunion, objet produit, pièce jointe) et `guestDocument`
 *   déterministe, validé par `guestMeetingDocumentSchema`, sans fuite (ni identifiants hors objets produits,
 *   ni chemins, ni audio) ;
 * - L3 débloqué : réception « invité » et permission dérivée de lecture par le port réel — lecture seule,
 *   portée « objet », jamais le projet.
 * - L4.5 : `meetings.listInvited`/`meetings.getGuestCopy` lisent les copies reçues (`sync_copy_documents`,
 *   genre `meeting`) — sans copie remise : liste vide et `NOT_FOUND` propre (la remise est L4.4, éprouvée
 *   dans `meetings-copies.test.ts`).
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { MeetingGuestPorts } from '../../src/backend/modules/types';
import type { AccessAccount } from '../../src/core/contracts/api/access';
import type { GuestMeetingDocument } from '../../src/core/contracts/api/meetings';
import { guestMeetingDocumentSchema } from '../../src/core/contracts/api/meetings';
import type { HistoryEvent } from '../../src/core/contracts/entities';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
afterEach(() => env?.cleanup());

/** Port des invités fourni par le vrai module des réunions (L4.3) — le même que lit `access`. */
const port = (): MeetingGuestPorts => BACKEND_MODULES.find((m) => m.id === 'meetings')!.meetingGuests!;
const guestsOf = (objectId: string) => port().guestsOf(app.currentSession!, objectId);
const guestDocument = (meetingId: string) => port().guestDocument(app.currentSession!, meetingId);

const schedule = (title = 'Copil', date = '2026-10-10', pid = projectId) => app.call('meetings.schedule', { projectId: pid, title, date });
const participantsOf = async (meetingId: string) => (await app.call('meetings.get', { meetingId })).participants;
const meetingHistory = async (meetingId: string) => app.call('history.list', { entityId: meetingId }) as Promise<HistoryEvent[]>;
const withdrawals = async (meetingId: string) =>
  (await meetingHistory(meetingId)).map((e) => (e.data as { withdrawnAccountId?: string | null }).withdrawnAccountId).filter((x): x is string => !!x);

/** Espace d'équipe : crée le projet Alpha et une réunion ; le compte propriétaire est choisi sur le poste. */
async function setupTeam() {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const { meeting } = await schedule();
  return { owner, meetingId: meeting.id };
}

async function rejects(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

describe('participant relié à un compte (L4.2)', () => {
  it('accepte un compte actif (nom du compte affiché, member/accountId) ; refuse inactif, inconnu et nom contradictoire', async () => {
    const { meetingId } = await setupTeam();
    const eve = await app.call('access.createAccount', { name: 'Ève' });
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const off = await app.call('access.createAccount', { name: 'Franck' });
    await app.call('access.updateAccount', { id: off.id, rev: off.rev, active: false });

    const p = await app.call('meetings.addParticipant', { meetingId, accountId: eve.id, attendance: 'present' });
    expect(p).toMatchObject({ member: true, accountId: eve.id, name: 'Ève', attendance: 'present' });

    // Nom libre toujours possible (Q-8) ; ni nom ni compte : refusé lisible.
    const free = await app.call('meetings.addParticipant', { meetingId, name: 'Invitée extérieure' });
    expect(free).toMatchObject({ member: false, accountId: null, name: 'Invitée extérieure' });
    await rejects(app.call('meetings.addParticipant', { meetingId }), 'VALIDATION');

    // Compte relié : `name` égal au nom du compte accepté ; différent refusé (le compte fait foi).
    await app.call('meetings.addParticipant', { meetingId, accountId: bob.id, name: 'Bob' });
    await rejects(app.call('meetings.addParticipant', { meetingId, accountId: eve.id }), 'CONFLICT'); // « Ève » déjà présente
    await rejects(app.call('meetings.addParticipant', { meetingId, accountId: '01990000-0000-7000-8000-00000000000c' }), 'NOT_FOUND');
    await rejects(app.call('meetings.addParticipant', { meetingId, accountId: off.id }), 'VALIDATION');
    const eve2 = await app.call('access.createAccount', { name: 'Ève B' });
    await rejects(app.call('meetings.addParticipant', { meetingId, accountId: eve2.id, name: 'Autre nom' }), 'VALIDATION');
  });

  it('suit le renommage du compte ; la déliaison garde le nom et signale le retrait ; le retrait du participant aussi', async () => {
    const { meetingId } = await setupTeam();
    const eve = await app.call('access.createAccount', { name: 'Ève' });
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const p = await app.call('meetings.addParticipant', { meetingId, accountId: eve.id });
    const q = await app.call('meetings.addParticipant', { meetingId, accountId: bob.id });

    // Renommage du compte : le participant affiché suit (jointure lue à chaque lecture).
    const renamed = await app.call('access.updateAccount', { id: eve.id, rev: eve.rev, name: 'Ève M.' });
    const eveRow = (await participantsOf(meetingId)).find((x) => x.id === p.id)!;
    expect(eveRow).toMatchObject({ name: 'Ève M.', member: true, accountId: eve.id });

    // Renommer un participant relié est refusé : son nom est celui du compte.
    await rejects(app.call('meetings.updateParticipant', { id: p.id, name: 'Autre' }), 'VALIDATION');

    // Déliaison : membre retiré ; le nom reste celui connu (repli) ; signal de retrait d'invitation tracé.
    const unlinked = await app.call('meetings.updateParticipant', { id: p.id, accountId: null });
    expect(unlinked).toMatchObject({ member: false, accountId: null, name: 'Ève M.' });
    expect(await withdrawals(meetingId)).toEqual([eve.id]);
    // Délié : le nom redevient un nom libre modifiable.
    expect((await app.call('meetings.updateParticipant', { id: p.id, name: 'Ève (extérieure)' })).name).toBe('Ève (extérieure)');

    // Retirer un participant relié : même signal (retrait de la copie préparé pour L4.5).
    // (history.list rend le plus récent d'abord : le retrait, puis la déliaison.)
    await app.call('meetings.removeParticipant', { id: q.id });
    expect(await withdrawals(meetingId)).toEqual([bob.id, eve.id]);
    expect(guestsOf(meetingId)).toEqual([]);
  });

  it('le compte désactivé après invitation garde sa ligne mais n’est plus invité (aucun accès dérivé)', async () => {
    const { meetingId } = await setupTeam();
    const eve = await app.call('access.createAccount', { name: 'Ève' });
    const p = await app.call('meetings.addParticipant', { meetingId, accountId: eve.id });
    expect(guestsOf(meetingId)).toEqual([eve.id]);
    const inactive = await app.call('access.updateAccount', { id: eve.id, rev: eve.rev, active: false });
    expect(inactive.active).toBe(false);
    // Ligne conservée, encore reliée ; le port ne la nomme plus (compte inactif, arbitrage L4.2 point 3).
    expect((await participantsOf(meetingId)).find((x) => x.id === p.id)).toMatchObject({ member: true, accountId: eve.id });
    expect(guestsOf(meetingId)).toEqual([]);
  });
});

describe('port des invités (L4.3)', () => {
  it('guestsOf dans ses trois sens : réunion, objet produit (produced_by), pièce jointe ; ordre stable, jamais d’invité inactif', async () => {
    const { meetingId } = await setupTeam();
    const eve = await app.call('access.createAccount', { name: 'Ève' });
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const { meeting: other } = await schedule('Autre réunion', '2026-10-11');

    await app.call('meetings.addParticipant', { meetingId, accountId: eve.id });
    await app.call('meetings.addParticipant', { meetingId, name: 'Libre' }); // nom libre : pas un compte
    await app.call('meetings.addParticipant', { meetingId, accountId: bob.id });
    await app.call('meetings.addParticipant', { meetingId: other.id, name: 'Personne' });
    const { item } = await produce(meetingId);
    const att = await attach(meetingId);

    // Réunion → ses comptes invités, dans l'ordre des participants (Ève avant Bob), sans doublon.
    expect(guestsOf(meetingId)).toEqual([eve.id, bob.id]);
    expect(guestsOf(meetingId)).toEqual(guestsOf(meetingId));
    // Objet produit → la réunion ; pièce jointe → sa réunion.
    expect(guestsOf(item.id)).toEqual([eve.id, bob.id]);
    expect(guestsOf(att.id)).toEqual([eve.id, bob.id]);
    // Autre réunion, objet ordinaire, inconnu : liste vide.
    expect(guestsOf(other.id)).toEqual([]);
    expect(guestsOf('01990000-0000-7000-8000-00000000000c')).toEqual([]);
    const unrelated = await app.call('items.create', { projectId, typeKey: 'action', title: 'Sans lien' });
    expect(guestsOf(unrelated.id)).toEqual([]);
    // Un invité qui lit déjà le projet est quand même nommé (le point choisit le mode de remise).
    await app.call('access.assign', {
      accountId: bob.id,
      roleId: (await app.call('access.createRole', { name: 'Lecteur', permissions: [{ grant: { kind: 'capability', method: 'projects.get' }, scope: { kind: 'workspace' } }] })).id,
      scope: { kind: 'workspace' },
    });
    expect(guestsOf(meetingId)).toEqual([eve.id, bob.id]);
  });

  it('document invité : contenu complet, déterministe, validé par le schéma, sans fuite ; inconnu ou non réunion → null', async () => {
    const { meetingId } = await setupTeam();
    const eve = await app.call('access.createAccount', { name: 'Ève' });
    const about = await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins', fields: { echeance: '2026-11-01' } });
    await app.call('meetings.addAgendaPoint', { meetingId, itemId: about.id });
    await app.call('meetings.addAgendaPoint', { meetingId, title: 'Questions diverses' });
    await app.call('meetings.addParticipant', { meetingId, accountId: eve.id, attendance: 'present' });
    await app.call('meetings.addParticipant', { meetingId, name: 'Invitée extérieure' });
    const att = await attach(meetingId);
    const { item } = await produce(meetingId);
    await app.call('meetings.updateNotes', { meetingId, generalNotes: 'Séance cordiale.' });
    const draft = await app.call('meetings.generateMinutes', { meetingId });
    await app.call('meetings.saveMinutesDraft', { meetingId, rev: draft.rev, sections: [{ key: 'faits', body: '1. Point\n   Note reprise, « A-1 » cité.' }] });
    await app.call('meetings.publishMinutes', { meetingId });

    const doc = guestDocument(meetingId)!;
    expect(doc).not.toBeNull();
    expect(doc).toMatchObject({ meetingId, projectId, projectName: 'Alpha', title: 'Copil', date: '2026-10-10', meetingTypeLabel: 'Réunion', generalNotes: 'Séance cordiale.' });
    // Points repris d'un élément : intitulé neutre, `itemId` absent ; les autres inchangés. Q-21 (b).
    expect(doc.agenda).toEqual([
      { position: 1, title: 'Point 1 — élément du projet', fromItem: true, notes: '', uncertain: false },
      { position: 2, title: 'Questions diverses', fromItem: false, notes: '', uncertain: false },
    ]);
    expect(doc.participants.map((p) => [p.name, p.member])).toEqual([
      ['Ève', true],
      ['Invitée extérieure', false],
    ]);
    // Pièces jointes : métadonnées seules (jamais le chemin ni les octets).
    expect(doc.attachments).toEqual([{ id: att.id, fileName: 'support.txt', size: att.size, sha256: att.sha256 }]);
    // Objets produits : identifiants permis (Q-14), libellés de la méthode, faits clés du compte rendu.
    expect(doc.produced).toHaveLength(1);
    expect(doc.produced[0]).toMatchObject({ id: item.id, ref: item.ref, typeLabel: 'Action', title: 'Rédiger la note' });
    expect(doc.produced[0]!.state).not.toBeNull();
    expect(doc.produced[0]!.keyFacts).toContain('Responsable : Alex');
    // Brouillon et versions : tels quels, titres et contenus compris (Q-21 (b) — « A-1 » n'y est pas neutralisé).
    expect(doc.minutesDraft!.sections.find((s) => s.key === 'faits')!.body).toContain('« A-1 » cité.');
    expect(doc.minutesDraft).toMatchObject({ rev: 2, updatedBy: 'Testeur' });
    expect(doc.minutesVersions).toHaveLength(1);
    expect(doc.minutesVersions[0]!.sections.find((s) => s.key === 'faits')!.body).toContain('« A-1 » cité.');

    // Déterministe : deux calculs à données identiques sont identiques, à `computedAt` près (horloge de l'appel).
    const doc2 = guestDocument(meetingId)!;
    expect({ ...doc2, computedAt: '' }).toEqual({ ...doc, computedAt: '' });
    expect(doc.computedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    // Jamais de fuite : aucun identifiant hors objets produits, ni compte, ni chemin, ni audio/transcription.
    const json = JSON.stringify(doc);
    for (const leak of ['itemId', 'accountId', 'relativePath', 'absolutePath', 'recordings', 'transcription', about.id]) {
      expect(json, leak).not.toContain(leak);
    }
    // Le schéma strict est la garantie : champ interdit ou en trop → rejet.
    expect(() => guestMeetingDocumentSchema.parse({ ...doc, recordings: [] })).toThrow();
    expect(() => guestMeetingDocumentSchema.parse({ ...doc, agenda: [{ ...doc.agenda[0]!, itemId: about.id }] })).toThrow();
    expect(() => guestMeetingDocumentSchema.parse({ ...doc, participants: [{ ...doc.participants[0]!, accountId: eve.id }] })).toThrow();

    // Pas une réunion (objet ordinaire, produit, inconnu) : `null`, jamais d'erreur au port.
    expect(guestDocument(about.id)).toBeNull();
    expect(guestDocument(item.id)).toBeNull();
    expect(guestDocument('01990000-0000-7000-8000-00000000000c')).toBeNull();
  });
});

/** Pièce jointe copiée dans l'espace (fichier source du dossier temporaire de test). */
async function attach(meetingId: string) {
  const src = join(env.root, 'support.txt');
  writeFileSync(src, 'Support de séance');
  return app.call('meetings.addAttachment', { meetingId, sourcePath: src });
}

/** Proposition acceptée → objet produit par la réunion (lien `produced_by`). */
async function produce(meetingId: string) {
  const prop = await app.call('meetings.createProposal', { meetingId, targetTypeKey: 'action', title: 'Rédiger la note', fields: { responsable: 'Alex', echeance: '2026-11-15' } });
  return app.call('meetings.acceptProposal', { id: prop.proposal.id });
}

describe('réception « invité » par le vrai port (L3 débloqué par L4.3)', () => {
  it('projet reçu « en invité » ; lecture dérivée de la réunion, de l’objet produit et du fichier joint — jamais du projet, jamais en écriture', async () => {
    const { meetingId, owner } = await setupTeam();
    const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
    const { meeting: betaMeeting } = await schedule('Copil Bêta', '2026-10-12', beta.id);
    const eve = await app.call('access.createAccount', { name: 'Ève' });
    await app.call('meetings.addParticipant', { meetingId, accountId: eve.id });
    const { item } = await produce(meetingId);
    const att = await attach(meetingId);

    // Réception (aperçu) : Alpha arrive « en invité », masqué (pas dans sa liste) ; Bêta : rien → absent.
    const view = await app.call('access.effective', { accountId: eve.id });
    expect(view.reach).toEqual([{ projectId: null, projectName: '(projet non visible)', reach: 'guest' }]);
    expect(view.consequences.join(' ')).toMatch(/en invité/);

    // Lecture dérivée (portée « objet », lecture seule, liste positive CTRL nº8) : l'objet réunion et l'objet
    // produit ; jamais les lectures internes `meetings.*` — rendu plus large que la surface invité (identifiants
    // de comptes, titres d'objets liés, chemins absolus, dossier de préparation du projet).
    await app.call('access.selectAccount', { accountId: eve.id });
    expect((await app.call('items.get', { id: meetingId })).id).toBe(meetingId);
    await rejects(app.call('meetings.get', { meetingId }), 'FORBIDDEN');
    await rejects(app.call('meetings.preparation', { meetingId }), 'FORBIDDEN');
    expect((await app.call('items.get', { id: item.id })).id).toBe(item.id);
    // Fichier joint refusé aussi (contre-revue CTRL : `files/recordings/<réunion>/…` résoudrait la réunion —
    // contournement des accords R-31) ; la remise des pièces aux invités n'est pas construite.
    await rejects(app.call('shell.openPath', { path: att.absolutePath }), 'FORBIDDEN');

    // Jamais davantage : autre réunion, projet, liste, écriture.
    await rejects(app.call('items.get', { id: betaMeeting.id }), 'FORBIDDEN');
    await rejects(app.call('meetings.get', { meetingId: betaMeeting.id }), 'FORBIDDEN');
    const denied = await rejects(app.call('items.list', { projectId }), 'FORBIDDEN');
    expect(denied.message).toContain('(projet non visible)');
    const current = await app.call('items.get', { id: meetingId });
    await rejects(app.call('items.update', { id: meetingId, rev: current.rev, title: 'Écriture refusée' }), 'FORBIDDEN');
    await rejects(app.call('meetings.updateNotes', { meetingId, generalNotes: 'Non' }), 'FORBIDDEN');

    // Retrait d'invitation (déliaison) : la lecture dérivée disparaît aussitôt.
    await app.call('access.selectAccount', { accountId: owner.id });
    const participant = (await participantsOf(meetingId)).find((p) => p.accountId === eve.id)!;
    await app.call('meetings.updateParticipant', { id: participant.id, accountId: null });
    expect((await app.call('access.effective', { accountId: eve.id })).reach).toEqual([]);
    await app.call('access.selectAccount', { accountId: eve.id });
    await rejects(app.call('items.get', { id: meetingId }), 'FORBIDDEN');
  });
});

describe('lecture des copies reçues (L4.5), aucune copie remise', () => {
  it('listInvited rend la liste vide ; getGuestCopy refuse proprement — jamais un document faux', async () => {
    const { meetingId } = await setupTeam();
    expect(await app.call('meetings.listInvited', {})).toEqual([]);
    expect(await app.call('meetings.listInvited', { from: '2026-01-01', to: '2026-12-31', limit: 10 })).toEqual([]);
    const e = await rejects(app.call('meetings.getGuestCopy', { meetingId }), 'NOT_FOUND');
    expect(e.message).toContain('copie');
  });
});
