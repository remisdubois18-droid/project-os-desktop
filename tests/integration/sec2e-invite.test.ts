/**
 * Tranche SEC-2e (chantier SEC, UC-38 extensions, UC-36 imports ; sonde `scratchpad/sec2/sonde-invite.md`) :
 *
 * 1. `extensions.activity` — le journal d'activité est un historique : une exécution qui n'a touché qu'un objet que le
 *    compte ne tient QUE d'une invitation de réunion (permission dérivée « invité », `access/reach.ts`) est masquée comme
 *    pour un non-lecteur (même méthode que le Journal de l'espace, SEC-2c : `history.list` est exclu des lectures
 *    d'invité). Un invité qui a aussi un vrai droit de lecture la voit comme avant. `extensions.panels` garde la
 *    sémantique de `items.get` (invitation comprise).
 * 2. `imports.preview` — le nom d'un projet que le compte ne liste pas (une invitation de réunion n'y entre pas) est
 *    remplacé par une mention neutre ; forme du contrat inchangée, exécution possible. Règle élargie par la tranche
 *    SEC-2f (décision SEC-9 du propriétaire, 2026-10-24) : un projet que le compte voit dans `projects.list` sans lire sa
 *    fiche (`projects.get` refusé) est nommé — essais `sec2f-nom-projet-liste.test.ts`.
 *
 * Mode individuel, administrateur et lecteur de tout : réponses strictement inchangées (`toEqual`), invitations
 * comprises. L'hôte est le DOUBLE DE TEST `FakeHost` (aucune isolation).
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ExtensionCallRecord, ExtensionRunRecord } from '../../src/core/contracts/api/extensions';
import type { ImportPreview } from '../../src/core/contracts/api/imports';
import { buildCodeExtension } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const ID = 'exemple.lecture';
const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const WRITE: AccessPermission['grant'] = { kind: 'nature', nature: 'write' };
const group = (g: string, nature: 'read' | 'write' = 'read'): AccessPermission => ({ grant: { kind: 'group', group: g, nature }, scope: WS });
/** Rôle « modules » : extensions, imports (lecture et écriture), portefeuille ; aucune lecture d'objet. */
const ROLE = [group('extensions'), group('imports'), group('imports', 'write'), group('portfolio')];
type Reply = { ok: boolean; data?: unknown; error?: { code: string; message: string } };
type Activity = { runs: ExtensionRunRecord[]; calls: ExtensionCallRecord[] };
const NEUTRAL_RUN = 'Détail non présenté : cette exécution a touché un élément ou un projet que ce compte ne lit pas.';
const NEUTRAL_TARGET = 'élément non présenté';
const UNREAD_PROJECT = '(projet non visible)';

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'OK';
  } catch (e) {
    return String((e as { code?: unknown }).code);
  }
}

async function setup(o: { attachment?: boolean } = {}) {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
  const host = new FakeHost();
  registerExtensionHost(app, host);
  const permissions = ['data.read', 'data.write', 'data.apply', 'ui.panel'];
  const path = buildCodeExtension(join(env.root, 'activite.posext'), 'return 1;', { permissions });
  const i = await app.call('extensions.inspect', { path });
  expect(i.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
  await app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: permissions.map((permission) => ({ permission, scope: WS })) });
  const alpha = await app.call('projects.create', { name: 'Alpha SECRET-PNAME', methodKey: 'builtin.simple' });
  const action = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action SECRET-ACTION' });
  const { meeting } = await app.call('meetings.schedule', { projectId: alpha.id, title: 'Copil invité', date: '2026-10-10' });
  const m = await app.call('items.get', { id: meeting.id });
  // Projet témoin de l'aperçu d'import (jamais touché après l'aperçu individuel).
  const beta = await app.call('projects.create', { name: 'Beta témoin', methodKey: 'builtin.simple' });
  const betaAction = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Action Beta' });
  const runs: Record<string, string> = {};
  const launch = async (name: string, program: FakeHost['program']) => {
    host.program = program;
    runs[name] = (await app.call('extensions.run', { id: ID })).run.id;
  };
  // R1 : lit la seule réunion ; message libre (texte de l'extension).
  await launch('reunionSeule', async (ctx) => {
    await ctx.call('items.get', { id: m.id });
    throw new Error('NOTE-R1 : compte rendu préparé par l’extension');
  });
  // R2 : propose une modification de la réunion (appliquée par politique).
  await launch('reunionModifiee', async (ctx) => {
    const item = (await ctx.call('items.get', { id: m.id })) as Reply;
    const rev = (item.data as { rev: number }).rev;
    return ctx.call('proposals.create', { kind: 'update', itemId: m.id, baseRev: rev, title: 'Copil invité (relu par l’extension)' });
  });
  // R3 : réunions du projet (toutes) — l'invité ne lit pas « tous les objets du type ».
  await launch('reunionsDuProjet', async (ctx) => {
    await ctx.call('items.list', { projectId: alpha.id, typeKeys: [m.typeKey] });
    return null;
  });
  // R4 : fiche du projet.
  await launch('projet', async (ctx) => {
    await ctx.call('projects.get', { projectId: alpha.id });
    return null;
  });
  // R5 (reprise, sur demande) : ne lit qu'une pièce jointe de la réunion — identifiant absent de la table `items`.
  let attachmentId: string | null = null;
  if (o.attachment) {
    const src = join(env.root, 'piece.txt');
    writeFileSync(src, 'contenu');
    attachmentId = (await app.call('meetings.addAttachment', { meetingId: m.id, sourcePath: src })).id;
    await launch('pieceJointe', async (ctx) => {
      await ctx.call('items.get', { id: attachmentId });
      throw new Error('NOTE-PJ : pièce jointe relue par l’extension');
    });
  }
  const individual: Activity = await app.call('extensions.activity', { id: ID });
  const csvBeta = join(env.root, 'beta.csv');
  writeFileSync(csvBeta, ['Référence;Titre', `${betaAction.ref};Action Beta réimportée`, 'ZZ-999;Inexistant'].join('\n'));
  const betaParams = { target: { projectId: beta.id }, sourcePath: csvBeta, typeKey: 'action' };
  const individualPreview: ImportPreview = await app.call('imports.preview', betaParams);
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  return { app, host, alpha, action, m, beta, betaParams, runs, individual, individualPreview, owner, attachmentId };
}

async function member(app: BackendApp, ownerId: string, name: string, meetingId: string | null, permissions: AccessPermission[] = ROLE) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  if (meetingId) await app.call('meetings.addParticipant', { meetingId, accountId: acc.id });
  return acc;
}
const as = (app: BackendApp, accountId: string) => app.call('access.selectAccount', { accountId });

/** Vue d'une exécution : `clair` (égale à celle du mode individuel) ou `masquée` (mentions neutres) ; sinon échec. */
const verdict = (seen: Activity, full: Activity, runId: string): 'clair' | 'masquée' => {
  const mine = seen.runs.find((r) => r.id === runId)!;
  const ref = full.runs.find((r) => r.id === runId)!;
  const calls = seen.calls.filter((c) => c.runId === runId);
  const refCalls = full.calls.filter((c) => c.runId === runId);
  if (mine.message === NEUTRAL_RUN && calls.every((c) => c.target === NEUTRAL_TARGET) && (mine.appliedWrites?.items.length ?? 0) === 0) return 'masquée';
  expect(mine).toEqual(ref);
  expect(calls).toEqual(refCalls);
  return 'clair';
};
const table = (s: { runs: Record<string, string>; individual: Activity }, seen: Activity) =>
  Object.fromEntries(Object.entries(s.runs).map(([k, id]) => [k, verdict(seen, s.individual, id)]));

describe('SEC-2e — invité de réunion hors du journal d’activité ; nom de projet non lu masqué dans l’aperçu d’import', () => {
  it('extensions.activity : invité seul (aucune lecture d’objet) → exécutions touchant la réunion masquées, comme pour un non-invité', async () => {
    const s = await setup();
    const gil = await member(s.app, s.owner.id, 'Gil', s.m.id);
    const eve = await member(s.app, s.owner.id, 'Eve', null);
    // Référence : l'invitation accorde bien `items.get` de la réunion à Gil (et seulement à lui), pas son historique.
    await as(s.app, gil.id);
    expect((await s.app.call('items.get', { id: s.m.id })).id).toBe(s.m.id);
    // COORD-FUITES-D268, relance 3, m1 : liste vide (comme pour un identifiant inexistant), plus un refus — rien de l'historique n'est rendu.
    expect(await s.app.call('history.list', { entityId: s.m.id })).toEqual([]);
    const seenGil: Activity = await s.app.call('extensions.activity', { id: ID });
    await as(s.app, eve.id);
    expect(await code(s.app.call('items.get', { id: s.m.id }))).toBe('FORBIDDEN');
    const seenEve: Activity = await s.app.call('extensions.activity', { id: ID });
    const allMasked = { reunionSeule: 'masquée', reunionModifiee: 'masquée', reunionsDuProjet: 'masquée', projet: 'masquée' };
    // L'écriture appliquée par politique existe bien (sinon l'essai ne prouverait rien sur `appliedWrites`).
    expect(s.individual.runs.find((r) => r.id === s.runs.reunionModifiee)!.appliedWrites?.items.map((x) => x.itemId)).toEqual([s.m.id]);
    expect(table(s, seenEve)).toEqual(allMasked);
    expect(table(s, seenGil)).toEqual(allMasked);
    expect(JSON.stringify(seenGil)).not.toContain('NOTE-R1');
    expect(JSON.stringify(seenGil)).not.toContain(s.m.id);
    // Même vue que le témoin non invité, au compte près.
    expect(seenGil).toEqual(seenEve);
  }, 60_000);

  it('extensions.activity : invité qui a aussi un vrai droit (type, ou règle sur l’objet) → voit comme avant ; règle fausse → masqué', async () => {
    const s = await setup();
    const title = (await s.app.call('items.get', { id: s.m.id })).title;
    // Hal : lecture de tout le type « réunion » du projet (raccourci `allOfType`).
    const hal = await member(s.app, s.owner.id, 'Hal', s.m.id, [...ROLE, { grant: READ, scope: { kind: 'type', typeKey: s.m.typeKey, projectId: s.alpha.id } }]);
    // Ivo : lecture sous règle sur le titre de la réunion (décision redemandée sans identifiant d'objet, règle évaluée).
    const ivo = await member(s.app, s.owner.id, 'Ivo', s.m.id, [...ROLE, { grant: READ, scope: WS, rule: { op: 'eq', field: 'title', value: title } }]);
    // Jo : même forme de règle, qui ne vise pas la réunion — seule l'invitation lui ouvre `items.get`.
    const jo = await member(s.app, s.owner.id, 'Jo', s.m.id, [...ROLE, { grant: READ, scope: WS, rule: { op: 'eq', field: 'title', value: 'Autre titre' } }]);
    await as(s.app, hal.id);
    expect(table(s, await s.app.call('extensions.activity', { id: ID }))).toEqual({ reunionSeule: 'clair', reunionModifiee: 'clair', reunionsDuProjet: 'clair', projet: 'masquée' });
    await as(s.app, ivo.id);
    expect(table(s, await s.app.call('extensions.activity', { id: ID }))).toEqual({ reunionSeule: 'clair', reunionModifiee: 'clair', reunionsDuProjet: 'masquée', projet: 'masquée' });
    await as(s.app, jo.id);
    expect((await s.app.call('items.get', { id: s.m.id })).id).toBe(s.m.id);
    expect(table(s, await s.app.call('extensions.activity', { id: ID }))).toEqual({ reunionSeule: 'masquée', reunionModifiee: 'masquée', reunionsDuProjet: 'masquée', projet: 'masquée' });
  }, 60_000);

  it('extensions.activity : mode individuel, administrateur et lecteur de tout, invités de la réunion → journal strictement inchangé', async () => {
    const s = await setup();
    expect(table(s, s.individual)).toEqual({ reunionSeule: 'clair', reunionModifiee: 'clair', reunionsDuProjet: 'clair', projet: 'clair' });
    expect(JSON.stringify(s.individual)).toContain('NOTE-R1');
    const reader = await member(s.app, s.owner.id, 'Lou', s.m.id, [group('extensions'), { grant: READ, scope: WS }]);
    await as(s.app, s.owner.id);
    await s.app.call('meetings.addParticipant', { meetingId: s.m.id, accountId: s.owner.id });
    expect(await s.app.call('extensions.activity', { id: ID })).toEqual(s.individual);
    await as(s.app, reader.id);
    expect(await s.app.call('extensions.activity', { id: ID })).toEqual(s.individual);
    await as(s.app, s.owner.id);
    await s.app.call('access.disableTeam', { reason: 'Retour au mode individuel (essai SEC-2e)' });
    expect(await s.app.call('extensions.activity', { id: ID })).toEqual(s.individual);
  }, 60_000);

  it('extensions.panels (accueil) : la réunion lue par invitation reste liable (sémantique items.get) ; objet caché refusé', async () => {
    const s = await setup();
    const gil = await member(s.app, s.owner.id, 'Gil', s.m.id, [group('extensions'), group('extensions', 'write'), { grant: { kind: 'capability', method: 'extensions.panels' }, scope: WS }]);
    const replies: Reply[] = [];
    s.host.program = async (ctx) => {
      replies.push((await ctx.call('ui.render', { blocks: [{ kind: 'heading', text: 'Suivi' }, { kind: 'link', itemId: s.m.id }] })) as Reply);
      replies.push((await ctx.call('ui.render', { blocks: [{ kind: 'link', itemId: s.action.id }] })) as Reply);
      return null;
    };
    await as(s.app, gil.id);
    await s.app.call('extensions.panelAction', { id: ID, placement: 'workspace' });
    const seen = await s.app.call('extensions.panels', { placement: 'workspace' });
    expect(replies.map((r) => r.ok)).toEqual([true, false]);
    expect(seen[0]?.description).toEqual({ blocks: [{ kind: 'heading', text: 'Suivi' }, { kind: 'link', itemId: s.m.id }] });
    expect(JSON.stringify(seen)).not.toContain(s.action.id);
  }, 60_000);

  it('imports.preview : nom d’un projet non listé → mention neutre (invité ou non) ; listé sans la fiche → nommé (SEC-9) ; exécution possible', async () => {
    const s = await setup();
    const IMPORTS_ONLY = [group('imports'), group('imports', 'write')];
    const gil = await member(s.app, s.owner.id, 'Gil', s.m.id, IMPORTS_ONLY);
    const eve = await member(s.app, s.owner.id, 'Eve', null, IMPORTS_ONLY);
    // Ivy : lit et écrit les actions d'Alpha, sans « Lire un projet ».
    const actions = { kind: 'type' as const, typeKey: 'action', projectId: s.alpha.id };
    const ivy = await member(s.app, s.owner.id, 'Ivy', null, [...IMPORTS_ONLY, { grant: READ, scope: actions }, { grant: WRITE, scope: actions }]);
    const csv = join(env.root, 'import.csv');
    writeFileSync(csv, ['Référence;Titre', `${s.action.ref};Action réimportée`, 'ZZ-999;Inexistant'].join('\n'));
    const params = { target: { projectId: s.alpha.id }, sourcePath: csv, typeKey: 'action' };
    await as(s.app, s.owner.id);
    const full: ImportPreview = await s.app.call('imports.preview', params);
    expect(full.project.name).toBe('Alpha SECRET-PNAME');
    for (const acc of [gil, eve, ivy]) {
      await as(s.app, acc.id);
      expect(await code(s.app.call('projects.get', { id: s.alpha.id }))).toBe('FORBIDDEN');
      const pv: ImportPreview = await s.app.call('imports.preview', params);
      if (acc === ivy) {
        // Tranche SEC-2f (décision SEC-9) : Ivy liste Alpha par sa lecture des actions — le nom est montré, comme dans
        // le refus de simulation d'une ligne (règle `listsProject` d'`access`) : point ouvert P-1 de la relecture SEC-2e
        // levé (même règle des deux côtés).
        expect(pv.project).toEqual(full.project);
        continue;
      }
      expect(pv.project).toEqual({ ...full.project, name: UNREAD_PROJECT });
      expect(JSON.stringify(pv)).not.toContain('SECRET-PNAME');
    }
    // Ivy lit l'action : la ligne est rapprochée ; l'empreinte (calculée sur l'aperçu neutre) vaut à l'exécution.
    await as(s.app, ivy.id);
    const pv: ImportPreview = await s.app.call('imports.preview', params);
    expect(pv.rows[0]!.match?.itemId).toBe(s.action.id);
    await s.app.call('imports.execute', { ...params, fingerprint: pv.fingerprint });
    await as(s.app, s.owner.id);
    expect((await s.app.call('items.get', { id: s.action.id })).title).toBe('Action réimportée');
  }, 60_000);

  it('imports.preview : mode individuel, administrateur et lecteur de tout (invité) → aperçu strictement inchangé', async () => {
    const s = await setup();
    expect(s.individualPreview.project.name).toBe('Beta témoin');
    // Lecteur (et rédacteur, pour que la simulation des écritures de l'aperçu soit la même) de tout l'espace, non administrateur.
    const reader = await member(s.app, s.owner.id, 'Lou', s.m.id, [group('imports'), group('imports', 'write'), { grant: READ, scope: WS }, { grant: WRITE, scope: WS }]);
    await as(s.app, s.owner.id);
    expect(await s.app.call('imports.preview', s.betaParams)).toEqual(s.individualPreview);
    await as(s.app, reader.id);
    expect(await s.app.call('imports.preview', s.betaParams)).toEqual(s.individualPreview);
  }, 60_000);

  // ---------------------------------------------------------------- Reprise après relecture (J1 à J4)

  it('extensions.activity : pièce jointe (absente des tables) — invité masqué comme le non-invité, avec ou sans copie partielle sur le poste', async () => {
    const s = await setup({ attachment: true });
    const gil = await member(s.app, s.owner.id, 'Gil', s.m.id);
    const eve = await member(s.app, s.owner.id, 'Eve', null);
    const lou = await member(s.app, s.owner.id, 'Lou', s.m.id, [group('extensions'), { grant: READ, scope: WS }]);
    await as(s.app, s.owner.id);
    await s.app.call('meetings.addParticipant', { meetingId: s.m.id, accountId: s.owner.id });
    expect(table(s, s.individual).pieceJointe).toBe('clair');
    expect(JSON.stringify(s.individual)).toContain('NOTE-PJ');
    const look = async () => {
      const out: Record<string, Activity> = {};
      for (const [n, a] of [['gil', gil.id], ['eve', eve.id], ['lou', lou.id], ['owner', s.owner.id]] as const) {
        await as(s.app, a);
        out[n] = await s.app.call('extensions.activity', { id: ID });
      }
      return out;
    };
    const check = (seen: Record<string, Activity>) => {
      expect(table(s, seen.eve!).pieceJointe).toBe('masquée');
      expect(table(s, seen.gil!).pieceJointe).toBe('masquée');
      expect(JSON.stringify(seen.gil)).not.toContain('NOTE-PJ');
      expect(JSON.stringify(seen.gil)).not.toContain(s.attachmentId!);
      expect(seen.gil).toEqual(seen.eve);
      expect(seen.lou).toEqual(s.individual);
      expect(seen.owner).toEqual(s.individual);
    };
    check(await look());
    // Poste qui détient une copie partielle d'un projet sans lien avec Alpha : la cible d'espace sans objet devient
    // accordée à tout compte (permission dérivée « copie partielle ») — elle ne doit pas servir à redécider l'invité.
    s.app.requireSession().db.run(
      'INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES (?, ?, ?, ?, ?)',
      'project', 'p-copie', 1, JSON.stringify({ projectId: 'p-copie', name: 'Projet copié', methodPart: { key: 'builtin.simple' } }), '2026-10-09T10:00:00Z',
    );
    check(await look());
  }, 60_000);

  it('extensions.activity : port des invités qui lève → tenu pour une invitation (prudent) : l’invité seul reste masqué', async () => {
    const s = await setup();
    const gil = await member(s.app, s.owner.id, 'Gil', s.m.id);
    const eve = await member(s.app, s.owner.id, 'Eve', null);
    const port = s.app.modules.find((m) => m.meetingGuests)!.meetingGuests!;
    const original = port.guestsOf;
    // Le port ne lève que pour le journal d'activité (appelant direct dans `extensions`) ; la décision d'`access` le lit
    // normalement — sans quoi la lecture par invitation serait refusée en amont et l'essai ne prouverait rien.
    let thrown = 0;
    port.guestsOf = (session, objectId) => {
      const caller = (new Error().stack ?? '').split('\n')[2] ?? '';
      // Sous Windows, un cadre de pile peut porter des '\' (chemin natif) : normalisés avant de chercher le dossier.
      if (caller.replace(/\\/g, '/').includes('modules/extensions/')) {
        thrown++;
        throw new Error('port des invités illisible (essai)');
      }
      return original(session, objectId);
    };
    try {
      await as(s.app, gil.id);
      expect((await s.app.call('items.get', { id: s.m.id })).id).toBe(s.m.id);
      const seenGil: Activity = await s.app.call('extensions.activity', { id: ID });
      expect(thrown).toBeGreaterThan(0);
      await as(s.app, eve.id);
      const seenEve: Activity = await s.app.call('extensions.activity', { id: ID });
      expect(table(s, seenGil)).toEqual({ reunionSeule: 'masquée', reunionModifiee: 'masquée', reunionsDuProjet: 'masquée', projet: 'masquée' });
      expect(JSON.stringify(seenGil)).not.toContain('NOTE-R1');
      expect(seenGil).toEqual(seenEve);
      // Administrateur : décision ordinaire, le port illisible n'y change rien.
      await as(s.app, s.owner.id);
      expect(await s.app.call('extensions.activity', { id: ID })).toEqual(s.individual);
    } finally {
      port.guestsOf = original;
    }
  }, 60_000);

  it('extensions.activity : compte NON invité qui lit la réunion par une permission d’objet → vue inchangée, même si la réunion a des invités', async () => {
    const s = await setup();
    await member(s.app, s.owner.id, 'Gil', s.m.id); // la réunion a au moins un invité
    const kim = await member(s.app, s.owner.id, 'Kim', null, [...ROLE, { grant: READ, scope: { kind: 'object', objectId: s.m.id } }]);
    await as(s.app, kim.id);
    expect((await s.app.call('items.get', { id: s.m.id })).id).toBe(s.m.id);
    expect(table(s, await s.app.call('extensions.activity', { id: ID }))).toEqual({ reunionSeule: 'clair', reunionModifiee: 'clair', reunionsDuProjet: 'masquée', projet: 'masquée' });
  }, 60_000);

  it('imports.preview : empreinte d’un compte qui ne lit pas le projet indépendante du nom réel (aucun oracle de hachage)', async () => {
    const s = await setup();
    const IMPORTS_ONLY = [group('imports'), group('imports', 'write')];
    const eve = await member(s.app, s.owner.id, 'Eve', null, IMPORTS_ONLY);
    const csv = join(env.root, 'import.csv');
    writeFileSync(csv, ['Référence;Titre', `${s.action.ref};Action réimportée`, 'ZZ-999;Inexistant'].join('\n'));
    const params = { target: { projectId: s.alpha.id }, sourcePath: csv, typeKey: 'action' };
    const previews = async () => {
      await as(s.app, eve.id);
      const e: ImportPreview = await s.app.call('imports.preview', params);
      await as(s.app, s.owner.id);
      const o: ImportPreview = await s.app.call('imports.preview', params);
      return { e, o };
    };
    const before = await previews();
    // Nom changé à révision égale (écriture directe : seule la donnée nommée varie).
    const db = s.app.requireSession().db;
    const rev = db.get<{ rev: number }>('SELECT rev FROM projects WHERE id = ?', s.alpha.id)!.rev;
    db.run('UPDATE projects SET name = ? WHERE id = ?', 'Alpha AUTRE-NOM', s.alpha.id);
    expect(db.get<{ rev: number }>('SELECT rev FROM projects WHERE id = ?', s.alpha.id)!.rev).toBe(rev);
    const after = await previews();
    // Témoin : pour le propriétaire, le nom entre dans l'empreinte (l'essai est sensible au nom).
    expect(after.o.project.name).toBe('Alpha AUTRE-NOM');
    expect(after.o.fingerprint).not.toBe(before.o.fingerprint);
    // Eve : aperçu ET empreinte identiques — le hachage ne porte que l'aperçu neutre.
    expect(after.e.project.name).toBe(UNREAD_PROJECT);
    expect(after.e).toEqual(before.e);
  }, 60_000);
});
