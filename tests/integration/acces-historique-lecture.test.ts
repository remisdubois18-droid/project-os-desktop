/**
 * Tranche `uc08-HIST` (UC-08, UC-36 ; D-SEC-5 de la session SEC, attribuée à UC08 ; relecture hostile v18, B2 ;
 * REV-IA-3 « le Journal suit la grille », REV-DR-8 ; reprise après la relecture LHB, M1 et M2) : `history.list` ne rend
 * un événement que si le compte lit ce dont il parle, par la décision ordinaire de sa lecture (`items.get`, ou
 * `meetings.get` / `documents.get` selon le trait de son type ; jamais la seule invitation), mêmes règles que le Journal
 * (SEC-2c) : élément, proposition (objet visé ou à créer), fiche du projet (`projects.get`), lien (ses deux
 * extrémités), événement rattaché à une réunion (`meetingId` : enregistrement, accord), objet disparu et autre genre
 * (lecture de tout le projet). Avant HIST, `filterHistoryEvents` gardait tout événement d'un projet dont l'historique
 * est lisible. Les événements refusés sont retirés (voie « objet » de FHL) ; sans lecture de tout le projet, les
 * événements gardés sont réduits (`reduceObjectEvents`), voie « projet » comprise.
 *
 * Rouges : Carla (« @moi » sur les actions, historique) — ni SECRET-DEC ni SECRET-D1, ni la proposition, ni la fiche d'un
 * projet non lu, ni les liens vers des éléments illisibles (P5), ni les enregistrements d'une réunion illisible (P6) ;
 * Hob (historique de la décision seul) ; Sec (réunions lues) — alerte d'une décision illisible retirée de
 * `proposal_accepted` sur la voie « projet » (P7) ; Gus (invité, sans lecture ordinaire) ; Xq (lit les décisions de
 * l'autre projet) — événement de Travaux rattaché à une décision de Secret, retiré.
 * Gardes : lecteur de tout (réponse identique à celle de l'administrateur) ; Sec (réunions lues par leur module) ;
 * Doc (documents lus par leur module).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const HISTORY: AccessPermission = { grant: { kind: 'group', group: 'history', nature: 'read' }, scope: WS };
const MINE: AccessPermission['rule'] = { op: 'eq', field: 'responsable', value: '@moi' };
const SECRETS = ['SECRET-DEC', 'SECRET-D1', 'SECRET-PROP', 'SECRET-PROJ', 'Projet caché', 'SECRET-DISPARU', 'SECRET-REUNION', 'SECRET-Q', 'SECRET-AUTRE'];
const leaks = (value: unknown) => SECRETS.filter((s) => JSON.stringify(value).includes(s));

async function world() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const p = await a.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
  const action = await a.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { responsable: 'Carla' } });
  const dec = await a.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'SECRET-DEC', fields: { description: 'SECRET-D1' } });
  await a.call('items.update', { id: dec.id, rev: dec.rev, fields: { description: 'SECRET-D1 bis' } });
  await a.call('proposals.create', { projectId: p.id, sourceKind: 'manual', kind: 'update', itemId: dec.id, baseRev: dec.rev + 1, payload: { title: 'SECRET-PROP' } });
  const hidden0 = await a.call('projects.create', { name: 'Ancien nom secret', description: 'SECRET-PROJ', methodKey: 'builtin.simple' });
  // Renommé : son nom passé compte aussi pour la neutralisation des noms (Journal, M2-1).
  const hidden = await a.call('projects.update', { id: hidden0.id, rev: hidden0.rev, name: 'Projet caché' });
  const decQ = await a.call('items.create', { projectId: hidden.id, typeKey: 'decision', title: 'SECRET-Q' });
  // P5 : l'action de Carla dépend d'une décision qu'elle ne lit pas, et d'une décision d'un projet qu'elle ne lit pas.
  await a.call('links.create', { projectId: p.id, fromId: action.id, toId: dec.id, kind: 'depends_on' });
  await a.call('links.create', { projectId: p.id, fromId: action.id, toId: decQ.id, kind: 'depends_on' });
  // P6 : réunion illisible pour Carla, avec un accord et un enregistrement (titre de la réunion dans le résumé).
  const secretMeeting = (await a.call('meetings.schedule', { projectId: p.id, title: 'SECRET-REUNION', date: '2026-10-09' })).meeting.id;
  mkdirSync(join(env.root, 'sources'));
  const audio = join(env.root, 'sources', 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
  await a.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
  await a.call('recordings.recordConsent', { meetingId: secretMeeting, decision: 'granted', participantsInformed: true });
  await a.call('recordings.importAudio', { meetingId: secretMeeting, sourcePath: audio });
  // P7 : Copil, lisible par Sec ; proposition de décision acceptée malgré une alerte qui vise la décision « dec ».
  const m = await a.call('meetings.schedule', { projectId: p.id, title: 'Copil', date: '2026-10-10' });
  await a.call('meetings.updateNotes', { meetingId: m.meeting.id, generalNotes: 'Notes du copil' });
  const mprop = (await a.call('meetings.createProposal', { meetingId: m.meeting.id, targetTypeKey: 'decision', title: 'SECRET-DEC' })).proposal;
  await a.call('meetings.acceptProposal', { id: mprop.id });
  const s = a.requireSession();
  // Événement d'un élément absent de la table `items` (même procédé que la sonde 2c de SEC : ajout seul, en SQL).
  s.db.run(
    `INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes, data)
     VALUES ('evt-disparu', '2026-10-23T08:00:00Z', NULL, 'Marc', ?, 'item', 'itm-disparu', 'updated', '[]', ?)`,
    p.id,
    JSON.stringify({ ref: 'D-99', title: 'SECRET-DISPARU', typeKey: 'decision' }),
  );
  // H4 : événement inscrit au projet Travaux dont l'entité est une décision de « Projet caché » (ligne d'un autre projet).
  s.db.run(
    `INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes, data)
     VALUES ('evt-autre-projet', '2026-10-23T08:00:01Z', NULL, 'Marc', ?, 'item', ?, 'updated', '[]', ?)`,
    p.id,
    decQ.id,
    JSON.stringify({ ref: 'D-1', title: 'SECRET-AUTRE' }),
  );
  // N-H1 : événements de Travaux, d'un genre sans objet, qui nomment l'autre projet (nom actuel, nom passé).
  for (const [id, text] of [
    ['evt-nomme', 'Voir le projet « Projet caché »'],
    ['evt-nomme-ancien', 'Voir le projet « Ancien nom secret »'],
  ]) {
    s.db.run(
      `INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes, data)
       VALUES (?, '2026-10-23T08:00:02Z', NULL, 'Marc', ?, 'note_test', ?, 'noted', '[]', ?)`,
      id,
      p.id,
      id,
      JSON.stringify({ summary: text }),
    );
  }
  const owner = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const ids: Record<string, string> = {};
  const mk = async (name: string, permissions: AccessPermission[]) => {
    await a.call('access.selectAccount', { accountId: owner.id });
    const acc = await a.call('access.createAccount', { name });
    const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    ids[name] = acc.id;
  };
  await mk('Carla', [{ grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'type', typeKey: 'action' }, rule: MINE }, HISTORY]);
  await mk('Hob', [{ grant: { kind: 'capability', method: 'history.list' }, scope: { kind: 'object', objectId: dec.id } }]);
  await mk('Sec', [{ grant: { kind: 'group', group: 'meetings', nature: 'read' }, scope: WS }, HISTORY]);
  // Relance 1 de COORD-FUITES-D268 (Q1) : comme Sec, avec en plus « Lire les enregistrements d'une réunion ».
  await mk('SecEnr', [{ grant: { kind: 'group', group: 'meetings', nature: 'read' }, scope: WS }, { grant: { kind: 'capability', method: 'recordings.meeting' }, scope: WS }, HISTORY]);
  await mk('Gus', [HISTORY]);
  await mk('Xq', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'decision', projectId: hidden.id } }, HISTORY]);
  await mk('Tout', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }]);
  const PP = { kind: 'project', projectId: p.id } as const;
  const QQ = { kind: 'project', projectId: hidden.id } as const;
  const cap = (method: string) => ({ kind: 'capability', method }) as const;
  // Vp lit tout Travaux (fiche et objets) et l'historique de l'espace ; rien de « Projet caché ».
  await mk('Vp', [{ grant: cap('items.get'), scope: PP }, { grant: cap('projects.get'), scope: PP }, HISTORY]);
  // Xs lit Travaux et la fiche de « Projet caché », ne modifie que dans « Projet caché » : son refus nomme ce projet.
  await mk('Xs', [{ grant: cap('items.get'), scope: PP }, { grant: cap('projects.get'), scope: PP }, { grant: cap('projects.get'), scope: QQ }, { grant: cap('items.update'), scope: QQ }]);
  // Itm lit tous les objets de l'espace, aucune fiche (HM2 : le raccourci exige aussi `projects.get`).
  await mk('Itm', [{ grant: cap('items.get'), scope: WS }, HISTORY]);
  // Ges gère les comptes et les droits (groupe `access` entier) sans toutes les capacités d'administration.
  await mk('Ges', [{ grant: { kind: 'group', group: 'access' }, scope: WS }, HISTORY]);
  // Gus est invité de Copil (participant relié à son compte) : la permission dérivée « invité » ne compte pas.
  await a.call('access.selectAccount', { accountId: owner.id });
  await a.call('meetings.addParticipant', { meetingId: m.meeting.id, accountId: ids['Gus']! });
  const as = (name: string) => a.call('access.selectAccount', { accountId: name === 'Marc' ? owner.id : ids[name]! });
  return { a, p, action, dec, decQ, meetingId: m.meeting.id, secretMeeting, hidden, as, ids };
}

describe('uc08-HIST : l’historique suit la lecture de chaque élément', () => {
  it('Carla (« @moi » sur les actions, historique en lecture) : ni SECRET-DEC ni SECRET-D1, ni la proposition, ni la fiche d’un projet non lu (rouge) ; son action reste', async () => {
    const w = await world();
    await w.as('Carla');
    await expect(w.a.call('items.get', { id: w.dec.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const project = await w.a.call('history.list', { projectId: w.p.id, limit: 1000 });
    expect(leaks(project)).toEqual([]);
    expect(project.filter((e) => e.entityId === w.action.id).length).toBeGreaterThan(0);
    expect(project.some((e) => e.entityId === w.dec.id)).toBe(false);
    // H1 : aucune réunion lue — aucun de leurs événements.
    expect(project.some((e) => e.entityId === w.meetingId || e.entityId === w.secretMeeting)).toBe(false);
    // Hors projet : règle de FHL inchangée (lecture de l'historique de l'espace) — la création d'un rôle y nomme encore
    // « Projet caché » (limite écrite ; le Journal les réserve à l'administrateur, SEC-5). Événements des projets : rien.
    expect(leaks((await w.a.call('history.list', { limit: 1000 })).filter((e) => e.projectId !== null))).toEqual([]);
    expect(await w.a.call('history.list', { entityId: w.dec.id })).toEqual([]);
    expect(leaks(await w.a.call('history.list', { projectId: w.hidden.id }))).toEqual([]);
  }, 60_000);

  it('Carla (P5, P6) : liens vers des éléments illisibles retirés (aucun identifiant) ; enregistrement et accord d’une réunion illisible retirés (rouge)', async () => {
    const w = await world();
    await w.as('Carla');
    const all = await w.a.call('history.list', { projectId: w.p.id, limit: 1000 });
    const text = JSON.stringify(all);
    expect([text.includes(w.dec.id), text.includes(w.decQ.id), text.includes(w.secretMeeting)]).toEqual([false, false, false]);
    expect(all.filter((e) => e.entityKind === 'link')).toEqual([]);
    expect(all.filter((e) => e.entityKind.startsWith('recording'))).toEqual([]);
    expect(leaks(all)).toEqual([]);
  }, 60_000);

  it('Hob (historique de la décision seul, sans la lire) : aucun événement de la décision (rouge)', async () => {
    const w = await world();
    await w.as('Hob');
    expect(await w.a.call('history.list', { entityId: w.dec.id })).toEqual([]);
  }, 60_000);

  it('Gus (historique, invité de Copil, sans lecture ordinaire) : aucun événement de Copil — l’invitation ne compte pas (rouge, H2)', async () => {
    const w = await world();
    await w.as('Gus');
    const all = await w.a.call('history.list', { projectId: w.p.id, limit: 1000 });
    expect(all.some((e) => e.entityId === w.meetingId)).toBe(false);
    expect(leaks(all)).toEqual([]);
  }, 60_000);

  it('Xq (lit les décisions de « Projet caché », historique) : événement de Travaux rattaché à une de ces décisions retiré — ligne d’un autre projet (rouge, H4)', async () => {
    const w = await world();
    await w.as('Xq');
    expect((await w.a.call('items.get', { id: w.decQ.id })).title).toBe('SECRET-Q');
    const all = await w.a.call('history.list', { projectId: w.p.id, limit: 1000 });
    expect(all.some((e) => e.id === 'evt-autre-projet')).toBe(false);
    expect(JSON.stringify(all)).not.toContain('SECRET-AUTRE');
  }, 60_000);

  it('Sec (réunions lues par leur module, historique) : événements des réunions gardés (garde) ; rien de la décision ni de l’action, alerte de la décision illisible retirée de `proposal_accepted` sur la voie « projet » (rouge, P7)', async () => {
    const w = await world();
    await w.as('Sec');
    const sec = await w.a.call('history.list', { projectId: w.p.id, limit: 1000 });
    expect(sec.filter((e) => e.entityId === w.meetingId).map((e) => e.action)).toEqual(expect.arrayContaining(['meetings.notes_updated', 'meetings.proposal_accepted']));
    // Attente changée par la relance 1 de COORD-FUITES-D268 (Q1, choix de la coordination, règle D-267) : Sec lit la réunion mais
    // « Lire les enregistrements d'une réunion » (`recordings.meeting`) et `recordings.list` lui sont refusées ; l'historique ne lui
    // dit donc plus qu'un enregistrement ou un accord d'enregistrement de cette réunion existe (avant : ces événements suivaient la
    // seule lecture de la réunion, petite fuite d'existence). Avec `recordings.meeting` (SecEnr), ils restent rendus.
    expect(sec.filter((e) => e.entityKind.startsWith('recording'))).toEqual([]);
    await w.as('SecEnr');
    const withRecordings = await w.a.call('history.list', { projectId: w.p.id, limit: 1000 });
    expect(withRecordings.filter((e) => e.entityKind.startsWith('recording')).length).toBeGreaterThan(0);
    expect(withRecordings.filter((e) => !e.entityKind.startsWith('recording')).map((e) => e.seq)).toEqual(sec.map((e) => e.seq));
    const accepted = sec.filter((e) => e.action === 'meetings.proposal_accepted');
    expect(accepted.length).toBe(1);
    expect(JSON.stringify(accepted)).not.toContain(w.dec.id);
    expect((accepted[0]!.data as { alertsAtDecision?: unknown[] }).alertsAtDecision).toEqual([]);
    expect(sec.some((e) => e.entityId === w.action.id || e.entityId === w.dec.id)).toBe(false);
    // Rien de ce que Sec ne lit pas (la décision produite par Copil, « SECRET-DEC », et la réunion SECRET-REUNION sont lues).
    expect(['SECRET-D1', 'SECRET-PROP', 'SECRET-Q', 'SECRET-AUTRE', 'SECRET-DISPARU', 'SECRET-PROJ'].filter((x) => JSON.stringify(sec).includes(x))).toEqual([]);
  }, 60_000);

  it('garde : lecteur de tout — même historique du projet que l’administrateur (raccourci) ; hors projet : rien, réservé à l’administrateur (SEC-5, rouge)', async () => {
    const w = await world();
    await w.as('Marc');
    const all = await w.a.call('history.list', { projectId: w.p.id, limit: 1000 });
    expect((await w.a.call('history.list', { limit: 1000 })).some((e) => e.projectId === null)).toBe(true);
    await w.as('Tout');
    expect(await w.a.call('history.list', { projectId: w.p.id, limit: 1000 })).toEqual(all);
    expect((await w.a.call('history.list', { limit: 1000 })).filter((e) => e.projectId === null)).toEqual([]);
  }, 60_000);

  it('N-H1 : Carla — aucun événement hors projet (rôle qui nomme « Projet caché », refus d’un autre compte) ; Vp — motif du refus de Xs neutre, événements qui nomment « Projet caché » ou son ancien nom neutres (rouge) ; son propre refus neutre aussi, comme le Journal (HIST-f)', async () => {
    const w = await world();
    await w.as('Xs');
    expect((await w.a.call('items.update', { id: w.action.id, rev: w.action.rev, title: 'X' }).catch((e: { message: string }) => e.message)) as string).toContain('« Projet caché »');
    await w.as('Vp');
    // Refus de Vp lui-même (il ne lit rien de « Projet caché ») : tracé hors projet ou dans ce projet, jamais rendu ailleurs.
    await w.a.call('items.update', { id: w.action.id, rev: w.action.rev, title: 'X' }).catch(() => null);
    await w.as('Carla');
    const wide = await w.a.call('history.list', { limit: 1000 });
    expect(wide.filter((e) => e.projectId === null)).toEqual([]);
    expect(JSON.stringify(wide)).not.toMatch(/Projet caché|Ancien nom secret/);
    await w.as('Vp');
    const hv = await w.a.call('history.list', { projectId: w.p.id, limit: 1000 });
    expect(JSON.stringify(hv)).not.toMatch(/Projet caché|Ancien nom secret/);
    const denials = hv.filter((e) => e.entityKind === 'access_denial');
    // Attente changée par EQUIPE-DROITS 1a (fuite n° 13) : Vp ne lit pas la liste des accès de « Travaux » — le refus de Xs ne lui
    // est plus rendu (avant : rendu, motif neutre) ; le sien reste, motif neutre.
    expect(denials.find((e) => (e.data as { accountId?: unknown }).accountId === w.ids['Xs'])).toBeUndefined();
    const own = denials.find((e) => (e.data as { accountId?: unknown }).accountId === w.ids['Vp']);
    expect((own!.data as { message?: unknown }).message).toBe('Motif du refus non présenté : rédigé pour le compte refusé, il peut nommer ce que ce compte-ci ne lit pas.');
    for (const id of ['evt-nomme', 'evt-nomme-ancien']) {
      expect(hv.find((e) => e.id === id)).toMatchObject({ changes: [], data: { summary: 'Événement « noted » : détail non présenté (il nomme un projet que ce compte ne lit pas)' } });
    }
    // Lecteur de tout : les noms ne sont pas neutres pour lui (il lit « Projet caché »). Attente changée par EQUIPE-DROITS 1a
    // (fuite n° 13) : il ne lit pas la liste des accès — aucun refus d'un autre compte ne lui est rendu, raccourci compris (avant :
    // au moins deux refus, motifs neutres ; relecture HIST3, NM4).
    await w.as('Tout');
    const ht = await w.a.call('history.list', { projectId: w.p.id, limit: 1000 });
    expect(JSON.stringify(ht.filter((e) => e.id === 'evt-nomme'))).toContain('Projet caché');
    const motifs = ht.filter((e) => e.entityKind === 'access_denial').map((e) => (e.data as { message?: unknown }).message);
    expect(motifs).toEqual([]);
  }, 60_000);

  it('Ges (gestionnaire délégué : groupe « Comptes et droits » sur l’espace, historique) : aucun événement hors projet — il n’administre pas l’espace (relecture HIST3, NM2)', async () => {
    const w = await world();
    await w.as('Ges');
    const wide = await w.a.call('history.list', { limit: 1000 });
    expect(wide.filter((e) => e.projectId === null)).toEqual([]);
    expect(JSON.stringify(wide)).not.toMatch(/Projet caché|Ancien nom secret/);
  }, 60_000);

  it('Itm (lit tous les objets de l’espace, aucune fiche ; historique) : aucun événement de fiche — le raccourci exige `projects.get` (rouge, HM2)', async () => {
    const w = await world();
    await w.as('Itm');
    const all = await w.a.call('history.list', { projectId: w.p.id, limit: 1000 });
    expect(all.filter((e) => e.entityKind === 'project')).toEqual([]);
    expect(all.some((e) => e.entityId === w.dec.id)).toBe(true);
    const hidden = await w.a.call('history.list', { projectId: w.hidden.id, limit: 1000 });
    expect(hidden.filter((e) => e.entityKind === 'project')).toEqual([]);
    expect(JSON.stringify(hidden)).not.toContain('SECRET-PROJ');
  }, 60_000);
});

describe('uc08-HIST : « tout le projet » compte les éléments supprimés (HM4)', () => {
  it('Ty (lit la fiche et les actions de Travaux, la seule décision est supprimée) : événement d’un objet disparu retiré — Ty ne lit pas tout le projet', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const p = await a.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
    await a.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action lue' });
    const d0 = await a.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Décision supprimée' });
    await a.call('items.delete', { id: d0.id, rev: d0.rev });
    a.requireSession().db.run(
      `INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes, data)
       VALUES ('evt-disparu', '2026-10-23T08:00:00Z', NULL, 'Marc', ?, 'item', 'itm-disparu', 'updated', '[]', ?)`,
      p.id,
      JSON.stringify({ ref: 'D-99', title: 'SECRET-DISPARU' }),
    );
    const owner = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
    const ty = await a.call('access.createAccount', { name: 'Ty' });
    const role = await a.call('access.createRole', {
      name: 'Ty',
      permissions: [
        { grant: { kind: 'capability', method: 'projects.get' }, scope: { kind: 'project', projectId: p.id } },
        { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'type', typeKey: 'action', projectId: p.id } },
        HISTORY,
      ],
    });
    await a.call('access.assign', { accountId: ty.id, roleId: role.id, scope: WS });
    await a.call('access.selectAccount', { accountId: ty.id });
    const hist = await a.call('history.list', { projectId: p.id, limit: 1000 });
    expect(hist.some((e) => e.id === 'evt-disparu')).toBe(false);
    expect(hist.some((e) => e.entityId === d0.id)).toBe(false);
    void owner;
  }, 60_000);
});

describe('uc08-HIST : document lu par son module (H3)', () => {
  it('Doc (groupe documents en lecture, historique ; sans items.get) : événements d’un document gardés (garde) ; Nod (historique seul) : retirés (rouge)', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await a.call('methods.importDefinition', { definition: noteMethod() });
    const p = await a.call('projects.create', { name: 'Travaux', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'O', responsable: 'Zed' } });
    const note = await a.call('items.create', { projectId: p.id, typeKey: 'note', title: 'Note SECRET-DEC' });
    const owner = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
    const mk = async (name: string, permissions: AccessPermission[]) => {
      await a.call('access.selectAccount', { accountId: owner.id });
      const acc = await a.call('access.createAccount', { name });
      const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
      await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      return acc;
    };
    const doc = await mk('Doc', [{ grant: { kind: 'group', group: 'documents', nature: 'read' }, scope: WS }, HISTORY]);
    const nod = await mk('Nod', [HISTORY]);
    await a.call('access.selectAccount', { accountId: doc.id });
    await expect(a.call('items.get', { id: note.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await a.call('history.list', { projectId: p.id })).some((e) => e.entityId === note.id)).toBe(true);
    await a.call('access.selectAccount', { accountId: nod.id });
    const hist = await a.call('history.list', { projectId: p.id });
    expect(hist.some((e) => e.entityId === note.id)).toBe(false);
    expect(JSON.stringify(hist)).not.toContain('SECRET-DEC');
  }, 60_000);
});
