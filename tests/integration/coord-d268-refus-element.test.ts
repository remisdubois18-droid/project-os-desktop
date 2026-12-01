/**
 * COORD-FUITES-D268, fuite 4 (UC-08 ; règle des fuites de D-267) contre le vrai serveur : pour toute règle de cible d'élément
 * (`item`, `entity`, `moduleEntity`, `proposal`), un refus rend **une seule réponse par nature** (lecture, écriture), que la cible
 * existe sans être lue par le compte ou qu'elle n'existe pas. Seule exception : la cible lue de façon prouvée garde le message actuel.
 * Trace du refus gardée entière pour l'administrateur, retirée de l'historique du projet pour les autres comptes.
 * Attendus écrits en dur.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { ACCESS_RULES } from '../../src/backend/modules/access/service';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { ACCESS_GROUPS } from '../../src/core/access/catalog';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { PosError } from '../../src/core/contracts/errors';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { newId } from '../../src/core/domain/ids';
import { fromTemplate } from '../../src/core/surveys';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
const contexts = new Map<string, ModuleContext>();
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const WS = { kind: 'workspace' } as const;
type Scope = typeof WS | { kind: 'project'; projectId: string };
type Acc = { id: string; name: string };
const READS: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS };
const WRITES: AccessPermission = { grant: { kind: 'nature', nature: 'write' }, scope: WS };
const groupReads = (group: string): AccessPermission => ({ grant: { kind: 'group', group, nature: 'read' }, scope: WS });
/** Toutes les lectures, sauf celles du groupe de cette méthode. */
const readsWithoutGroupOf = (method: string): AccessPermission[] => {
  const excluded = ACCESS_RULES.get(method)!.group;
  return ACCESS_GROUPS.map((g) => g.key).filter((g) => g !== excluded).map(groupReads);
};

/** Les deux réponses neutres de la fiche. */
const neutralRead = (acc: Acc, method: string) => ({
  code: 'FORBIDDEN',
  message: `Opération refusée : « ${ACCESS_RULES.get(method)!.label} » — élément introuvable, ou que le compte « ${acc.name} » ne lit pas. Demandez la lecture à une personne qui gère les droits de l’espace.`,
  details: { capability: method, label: ACCESS_RULES.get(method)!.label, account: { id: acc.id, name: acc.name }, projectId: null },
});
const neutralWrite = (acc: Acc, method: string) => ({
  code: 'FORBIDDEN',
  message: `Modification refusée : le compte « ${acc.name} » ne peut pas lire cet élément ; pour modifier, il faut voir. Demandez la lecture à une personne qui gère les droits de l’espace.`,
  details: { capability: method, label: ACCESS_RULES.get(method)!.label, account: { id: acc.id, name: acc.name }, projectId: null, readRequired: true },
});

function withContexts(): BackendModule[] {
  return BACKEND_MODULES.map((m) =>
    m.createHandlers
      ? {
          ...m,
          createHandlers: (ctx: ModuleContext) => {
            contexts.set(m.id, ctx);
            return m.createHandlers!(ctx);
          },
        }
      : m,
  );
}

async function world() {
  env = testEnv();
  contexts.clear();
  const a = env.makeApp({ modules: withContexts() });
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await a.call('projects.create', { name: 'Bêta secret', methodKey: 'builtin.simple' });
  const a1 = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Visible' });
  const a2 = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Cachée' });
  const b1 = await a.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Visible' });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
  const asAdmin = () => a.call('access.selectAccount', { accountId: admin.id });
  /** Crée un compte, son rôle et son attribution (au projet Alpha par défaut), puis le choisit sur le poste. */
  const member = async (name: string, permissions: AccessPermission[], scope: Scope = { kind: 'project', projectId: alpha.id }) => {
    await asAdmin();
    const acc = await a.call('access.createAccount', { name });
    const r = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    const assignment = await a.call('access.assign', { accountId: acc.id, roleId: r.id, scope });
    await a.call('access.selectAccount', { accountId: acc.id });
    return { id: acc.id, name: acc.name, assignmentId: assignment.id };
  };
  const call = (m: string, p: unknown) => (a.call as (m: string, p: unknown) => Promise<unknown>)(m, p);
  return { a, alpha, beta, a1, a2, b1, admin, asAdmin, member, call, s: a.requireSession() };
}
type World = Awaited<ReturnType<typeof world>>;

/** Entités d'Alpha qui ne sont pas des éléments (table R3 de la fiche), créées par l'administrateur. */
async function entities(w: World) {
  await w.asAdmin();
  const { a, alpha, a1, a2 } = w;
  mkdirSync(join(env!.root, 'sources'), { recursive: true });
  const csv = join(env!.root, 'sources', 'suivi.csv');
  writeFileSync(csv, CSV_BOM + csvLines([['Référence', 'Titre'], ['A-1', 'Visible']], ';'));
  const connection = await a.call('connectors.create', { projectId: alpha.id, kind: 'spreadsheet', label: 'Suivi', filePath: csv, spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] } });
  const survey = await a.call('survey.create', { projectId: alpha.id, mode: 'named', questionnaire: fromTemplate('satisfaction') });
  const toImport = join(env!.root, 'sources', 'actions.csv');
  writeFileSync(toImport, CSV_BOM + csvLines([['Titre'], ['Importée']], ';'));
  const preview = await a.call('imports.preview', { target: { projectId: alpha.id }, sourcePath: toImport, typeKey: 'action' });
  const batch = await a.call('imports.execute', { target: { projectId: alpha.id }, sourcePath: toImport, typeKey: 'action', fingerprint: preview.fingerprint });
  const link = await a.call('links.create', { projectId: alpha.id, fromId: a1.id, toId: a2.id, kind: 'relates' });
  const box = (await a.call('checklist.add', { itemId: a1.id, text: 'Vérifier' })).entries[0]!;
  const meeting = (await a.call('meetings.schedule', { projectId: alpha.id, title: 'Comité', date: '2026-10-01' })).meeting;
  const point = await a.call('meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Budget' });
  const audio = join(env!.root, 'sources', 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
  await a.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
  await a.call('recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
  const recording = await a.call('recordings.importAudio', { meetingId: meeting.id, sourcePath: audio });
  const report = await a.call('report.create', { projectId: alpha.id, reportDate: '2026-11-19', weather: 'watch', weatherNote: 'Comité jeudi' });
  const proposal = await a.call('proposals.create', { projectId: alpha.id, sourceKind: 'manual', targetTypeKey: 'action', payload: { title: 'À créer' } });
  return { connection, survey, batch, link, box, meeting, point, recording, report, proposal };
}

const failure = (p: Promise<unknown>) =>
  p.then(
    (v) => {
      throw new Error(`un refus était attendu, reçu : ${JSON.stringify(v).slice(0, 200)}`);
    },
    (e: PosError) => ({ code: e.code, message: e.message, details: e.details }),
  );
const denialRows = (a: BackendApp) =>
  a
    .requireSession()
    .db.all<{ project_id: string | null; data: string }>("SELECT project_id, data FROM events WHERE entity_kind = 'access_denial' ORDER BY seq")
    .map((r) => ({ projectId: r.project_id, ...(JSON.parse(r.data) as { capability: string; objectId: string | null; message: string; neutral?: boolean }) }));

describe('COORD-FUITES-D268, fuite 4 — élément : une seule réponse par nature', () => {
  it('lecture et écriture sur un élément existant non lu (projet listé, projet non listé) et sur un identifiant inexistant : même réponse ; élément lu : message actuel', async () => {
    const w = await world();
    // Léa liste Alpha, y lit les seuls éléments intitulés « Visible » et y écrit ; rien sur Bêta.
    const lea = await w.member('Léa', [
      { grant: { kind: 'capability', method: 'projects.get' }, scope: WS },
      { grant: { kind: 'group', group: 'items', nature: 'read' }, scope: WS, rule: { op: 'eq', field: 'title', value: 'Visible' } },
      { grant: { kind: 'group', group: 'items', nature: 'write' }, scope: WS },
    ]);
    const ghost = newId();
    // Lecture.
    expect((await w.a.call('items.get', { id: w.a1.id })).title).toBe('Visible');
    const read = neutralRead(lea, 'items.get');
    expect(await failure(w.a.call('items.get', { id: w.a2.id }))).toEqual(read);
    expect(await failure(w.a.call('items.get', { id: w.b1.id }))).toEqual(read);
    expect(await failure(w.a.call('items.get', { id: ghost }))).toEqual(read);
    // Écriture : refus « LIRE », mot pour mot, sans le projet.
    const write = neutralWrite(lea, 'items.update');
    expect(await failure(w.a.call('items.update', { id: w.a2.id, rev: w.a2.rev, title: 'X' }))).toEqual(write);
    expect(await failure(w.a.call('items.update', { id: w.b1.id, rev: w.b1.rev, title: 'X' }))).toEqual(write);
    expect(await failure(w.a.call('items.update', { id: ghost, rev: 1, title: 'X' }))).toEqual(write);
    // Élément lu : message actuel (projet nommé, type, identifiant), en lecture comme en écriture.
    expect(await failure(w.a.call('checklist.list', { itemId: w.a1.id }))).toEqual({
      code: 'FORBIDDEN',
      message: 'Opération refusée : le compte « Léa » n’a pas la permission « Lire la liste à cocher d’une action » sur le projet « Alpha » (type « action ») — aucun rôle attribué à ce compte ne l’accorde. Demandez-la à une personne qui gère les droits de l’espace.',
      details: { capability: 'checklist.list', label: 'Lire la liste à cocher d’une action', account: { id: lea.id, name: 'Léa' }, projectId: w.alpha.id, objectId: w.a1.id },
    });
    expect(await failure(w.a.call('checklist.add', { itemId: w.a1.id, text: 'X' }))).toMatchObject({
      code: 'FORBIDDEN',
      message: expect.stringContaining('« Ajouter une case à la liste d’une action » sur le projet « Alpha » (type « action »)'), // 3b-D1 (D-274, intégration) : le libellé, jamais le nom de méthode
      details: { projectId: w.alpha.id, objectId: w.a1.id },
    });
    // La trace garde la cible réelle et le vrai message, avec la marque « refus neutre ».
    const rows = denialRows(w.a);
    expect(rows.filter((r) => r.capability === 'items.get').map((r) => [r.projectId, r.objectId, r.neutral])).toEqual([
      [w.alpha.id, w.a2.id, true],
      [w.beta.id, w.b1.id, true],
      [null, ghost, true],
    ]);
    expect(rows.find((r) => r.capability === 'items.get' && r.objectId === w.a2.id)!.message).toContain('règle du rôle « Rôle de Léa » non remplie');
    expect(rows.find((r) => r.capability === 'checklist.list')!.neutral).toBeUndefined();
  }, 60_000);

  it('non-régression (R5) : un compte qui lit tout l’espace sans écrire garde le message actuel sur un identifiant inexistant', async () => {
    const w = await world();
    const rita = await w.member('Rita', [READS], WS);
    const ghost = newId();
    expect(await failure(w.a.call('items.update', { id: ghost, rev: 1, title: 'X' }))).toEqual({
      code: 'FORBIDDEN',
      message: 'Opération refusée : le compte « Rita » n’a pas la permission « Modifier un objet » sur l’espace (élément introuvable : seule une permission sur tout l’espace s’applique) — aucun rôle attribué à ce compte ne l’accorde. Demandez-la à une personne qui gère les droits de l’espace.',
      details: { capability: 'items.update', label: 'Modifier un objet', account: { id: rita.id, name: 'Rita' }, projectId: null, objectId: ghost },
    });
  }, 60_000);

  it('écriture d’espace sans lecture d’espace (B3) : sur un identifiant inexistant, refus « LIRE » et non « introuvable » ; le droit d’écrire une cible existante ne change pas', async () => {
    const w = await world();
    const e = await entities(w);
    const wren = await w.member('Wren', [WRITES], WS);
    expect(await failure(w.a.call('items.update', { id: newId(), rev: 1, title: 'X' }))).toEqual(neutralWrite(wren, 'items.update'));
    expect(await failure(w.a.call('connectors.archive', { id: newId(), rev: 1, reason: 'Fin' }))).toEqual(neutralWrite(wren, 'connectors.archive'));
    expect(await failure(w.a.call('proposals.reject', { id: newId() }))).toEqual(neutralWrite(wren, 'proposals.reject'));
    // Élément existant non lu : refus « LIRE », comme avant.
    expect(await failure(w.a.call('items.update', { id: w.a1.id, rev: w.a1.rev, title: 'X' }))).toEqual(neutralWrite(wren, 'items.update'));
    // Connexion existante (pas un élément) : la décision réelle accorde, l'écriture passe.
    expect((await w.a.call('connectors.archive', { id: e.connection.id, rev: e.connection.rev, reason: 'Fin' })).id).toBe(e.connection.id);
  }, 60_000);
});

describe('COORD-FUITES-D268, fuite 4 — cibles qui ne sont pas des éléments (B2, table R3)', () => {
  it('connexion, sondage, proposition de création et historique d’un projet : même réponse que pour un identifiant inexistant', async () => {
    const w = await world();
    const e = await entities(w);
    const ghost = newId();
    // Nora liste Alpha et lit ses éléments, sans aucune lecture des connecteurs, des sondages, des propositions ni de l'historique.
    const nora = await w.member('Nora', [{ grant: { kind: 'capability', method: 'projects.get' }, scope: WS }, groupReads('items')]);
    for (const [method, existing, missing] of [
      ['connectors.get', { id: e.connection.id }, { id: ghost }],
      ['connectors.syncs', { connectionId: e.connection.id }, { connectionId: ghost }],
      ['survey.get', { id: e.survey.id }, { id: ghost }],
    ] as const) {
      expect(await failure(w.call(method, existing)), method).toEqual(neutralRead(nora, method));
      expect(await failure(w.call(method, missing)), method).toEqual(neutralRead(nora, method));
    }
    expect(await failure(w.a.call('proposals.reject', { id: e.proposal.id }))).toEqual(neutralWrite(nora, 'proposals.reject'));
    expect(await failure(w.a.call('proposals.reject', { id: ghost }))).toEqual(neutralWrite(nora, 'proposals.reject'));
    // Historique d'une entité qui est un projet : projet non listé contre identifiant inexistant.
    // Relance 3, m1 : liste vide dans les deux cas (plus de refus neutre : une entité non lue d'un projet dont le compte lit l'historique
    // rendait déjà une liste vide).
    expect(await w.a.call('history.list', { entityId: w.beta.id })).toEqual([]);
    expect(await w.a.call('history.list', { entityId: ghost })).toEqual([]);
    // Projet lu de façon prouvée (« Lire un projet ») : message actuel.
    expect(await failure(w.a.call('history.list', { entityId: w.alpha.id }))).toEqual({
      code: 'FORBIDDEN',
      message: 'Opération refusée : le compte « Nora » n’a pas la permission « Lire l’historique » sur le projet « Alpha » — aucun rôle attribué à ce compte ne l’accorde. Demandez-la à une personne qui gère les droits de l’espace.',
      details: { capability: 'history.list', label: 'Lire l’historique', account: { id: nora.id, name: 'Nora' }, projectId: w.alpha.id, objectId: w.alpha.id },
    });
  }, 60_000);

  it('table R3 : une entité de chaque ligne, lue (message actuel) et non lue (réponse neutre) ; une entité hors de la table est réputée non lue', async () => {
    const w = await world();
    const e = await entities(w);
    const paul = await w.member('Paul', [READS]);
    /** Ligne de la table : lecture décidée à blanc, puis une écriture refusée aux deux comptes (ils n'écrivent rien). */
    const LINES: [string, string, string, unknown][] = [
      ['connexion', 'connectors.get', 'connectors.archive', { id: e.connection.id, rev: e.connection.rev, reason: 'Fin' }],
      ['sondage', 'survey.get', 'survey.close', { id: e.survey.id, rev: e.survey.rev }],
      ['import', 'imports.get', 'imports.revert', { id: e.batch.id, reason: 'Erreur' }],
      ['lien', 'links.list', 'links.delete', { id: e.link.id }],
      ['case à cocher', 'checklist.list', 'checklist.toggle', { id: e.box.id, done: true }],
      ['enregistrement', 'recordings.list', 'recordings.transcribe', { recordingId: e.recording.id, configId: newId(), fingerprint: 'x', consent: true }],
      ['point d’avancement', 'report.get', 'report.remove', { id: e.report.id }],
      ['point d’ordre du jour', 'meetings.get', 'meetings.removeAgendaPoint', { id: e.point.id }],
      ['proposition de création', 'proposals.list', 'proposals.reject', { id: e.proposal.id }],
    ];
    for (const [name, read, write, params] of LINES) {
      // Lue de façon prouvée (Paul lit tout Alpha) : message actuel, projet nommé.
      await w.a.call('access.selectAccount', { accountId: paul.id });
      const kept = await failure(w.call(write, params));
      // 3b-D1 (D-274, intégration) : le refus dit le libellé de la permission, jamais le nom de méthode.
      expect(kept.message, name).toContain(`« ${ACCESS_RULES.get(write)!.label} » sur le projet « Alpha »`);
      expect(kept.message, name).not.toContain(`(${write})`);
      expect(kept.details, name).toMatchObject({ projectId: w.alpha.id });
      expect(kept.details, name).not.toHaveProperty('readRequired');
      // Non lue : toutes les lectures sauf celles du groupe de la lecture de la table.
      const other = await w.member(`Sans ${name}`, readsWithoutGroupOf(read));
      expect(await failure(w.call(write, params)), name).toEqual(neutralWrite(other, write));
    }
    // Hors de la table : une attribution (`access.unassign`) est réputée non lue, même pour un compte qui lit tout Alpha.
    await w.a.call('access.selectAccount', { accountId: paul.id });
    expect(await failure(w.a.call('access.unassign', { id: paul.assignmentId }))).toEqual(neutralWrite(paul, 'access.unassign'));
    expect(await failure(w.a.call('access.unassign', { id: newId() }))).toEqual(neutralWrite(paul, 'access.unassign'));
  }, 120_000);

  it('une connexion non prouvée lue n’est jamais traitée comme lue : lecteur de tout Alpha sans les connecteurs, en lecture et en écriture', async () => {
    const w = await world();
    const e = await entities(w);
    const hugo = await w.member('Hugo', readsWithoutGroupOf('connectors.get'));
    expect(await failure(w.a.call('connectors.get', { id: e.connection.id }))).toEqual(neutralRead(hugo, 'connectors.get'));
    expect(await failure(w.a.call('connectors.archive', { id: e.connection.id, rev: e.connection.rev, reason: 'Fin' }))).toEqual(neutralWrite(hugo, 'connectors.archive'));
  }, 60_000);
});

describe('COORD-FUITES-D268, fuite 4 — trace du refus (R1)', () => {
  async function scenario() {
    const w = await world();
    const e = await entities(w);
    // Hugo lit tout Alpha (fiche, éléments, historique), sauf les connecteurs.
    const hugo = await w.member('Hugo', readsWithoutGroupOf('connectors.get'));
    const ghost = newId();
    return { w, e, hugo, ghost };
  }

  it('après un refus sur une connexion existante non lue et un refus sur un identifiant inexistant, l’historique du projet est le même pour le compte ; l’administrateur voit les deux traces, cible comprise', async () => {
    const { w, e, hugo, ghost } = await scenario();
    const before = await w.a.call('history.list', { projectId: w.alpha.id });
    expect(before.length).toBeGreaterThan(5);
    await failure(w.a.call('connectors.get', { id: e.connection.id }));
    expect(await w.a.call('history.list', { projectId: w.alpha.id })).toEqual(before);
    await failure(w.a.call('connectors.get', { id: ghost }));
    expect(await w.a.call('history.list', { projectId: w.alpha.id })).toEqual(before);
    // Témoin : un refus ordinaire (élément lu, écriture non permise) reste dans l'historique du projet, motif neutre.
    await failure(w.a.call('items.update', { id: w.a1.id, rev: w.a1.rev, title: 'X' }));
    const after = await w.a.call('history.list', { projectId: w.alpha.id });
    expect(after).toHaveLength(before.length + 1);
    expect(after.filter((x) => x.entityKind === 'access_denial').map((x) => (x.data as { capability: string }).capability)).toEqual(['items.update']);

    // L'administrateur garde tout : projet, cible et vrai message.
    await w.asAdmin();
    const seen = (await w.a.call('history.list', {}))
      .filter((x) => x.entityKind === 'access_denial')
      .map((x) => ({ projectId: x.projectId, ...(x.data as { capability: string; objectId: string | null; accountId: string; neutral?: boolean }) }))
      .map((x) => [x.capability, x.projectId, x.objectId, x.accountId, x.neutral === true]);
    expect(seen).toEqual(
      expect.arrayContaining([
        ['connectors.get', w.alpha.id, e.connection.id, hugo.id, true],
        ['connectors.get', null, ghost, hugo.id, true],
        ['items.update', w.alpha.id, w.a1.id, hugo.id, false],
      ]),
    );
    const real = (await w.a.call('history.list', {})).find((x) => x.entityKind === 'access_denial' && (x.data as { objectId?: string }).objectId === e.connection.id)!;
    expect((real.data as { message: string }).message).toContain('« Lire une connexion » sur le projet « Alpha »');
  }, 60_000);

  it('Journal (essai d’observation) : le Journal du compte est le même après les deux refus', async () => {
    const { w, e, ghost } = await scenario();
    const before = await w.a.call('backup.auditQuery', { projectId: w.alpha.id });
    await failure(w.a.call('connectors.get', { id: e.connection.id }));
    await failure(w.a.call('connectors.get', { id: ghost }));
    expect(await w.a.call('backup.auditQuery', { projectId: w.alpha.id })).toEqual(before);
    // Témoin : un refus ordinaire (élément lu, écriture non permise) reste au Journal du projet, avec son motif neutre.
    await failure(w.a.call('items.update', { id: w.a1.id, rev: w.a1.rev, title: 'X' }));
    const after = await w.a.call('backup.auditQuery', { projectId: w.alpha.id });
    expect(after.total).toBe(before.total + 1);
    expect(after.events.filter((x) => x.entityKind === 'access_denial').map((x) => [x.subject, (x.data as { message: string }).message])).toEqual([
      ['Refus : « Modifier un objet » (items.update) pour le compte « Hugo »', 'Motif du refus non présenté : rédigé pour le compte refusé, il peut nommer ce que ce compte-ci ne lit pas.'],
    ]);
    // L'administrateur garde les trois traces au Journal.
    await w.asAdmin();
    const admin = await w.a.call('backup.auditQuery', { limit: 200 });
    expect(admin.events.filter((x) => x.entityKind === 'access_denial').map((x) => (x.data as { objectId: string | null }).objectId).sort()).toEqual([e.connection.id, ghost, w.a1.id].sort());
  }, 60_000);
});

describe('COORD-FUITES-D268, fuite 4 — copie partielle et rejeu reçu (R2)', () => {
  it('écriture d’espace sur une cible détenue en copie : « copie reçue, en lecture seule » gardé ; rejeu reçu : aucun refus « LIRE » anticipé', async () => {
    const w = await world();
    const tess = await w.member('Tess', [WRITES], WS);
    const db = w.s.db;
    const copy = { id: 'itm-c1', projectId: 'p-copie', ref: 'C-1', typeKey: 'action', title: 'Objet copié', fields: {}, rev: 4, updatedAt: '2026-10-09T08:00:00Z' };
    db.run('INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES (?, ?, ?, ?, ?)', 'project', 'p-copie', 1, JSON.stringify({ projectId: 'p-copie', name: 'Projet copié', methodPart: { key: 'builtin.simple' } }), '2026-10-09T10:00:00Z');
    db.run('INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES (?, ?, ?, ?, ?)', 'item', copy.id, 1, JSON.stringify(copy), '2026-10-09T10:00:00Z');
    db.run(`INSERT INTO sync_state (key, value) VALUES ('token_account', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, JSON.stringify({ id: tess.id, name: 'Tess' }));
    // Cible détenue en copie par ce poste (Tess en est la titulaire) : la garde du noyau répond, pas le refus « LIRE ».
    const held = await failure(w.a.call('items.update', { id: copy.id, rev: 4, title: 'X' }));
    expect(held).toMatchObject({ code: 'FORBIDDEN', details: { copy: copy.id } });
    expect(held.message).toMatch(/copie reçue, en lecture seule/);
    // Identifiant que le poste ne détient pas : refus « LIRE » anticipé (B3).
    expect(await failure(w.a.call('items.update', { id: newId(), rev: 1, title: 'X' }))).toEqual(neutralWrite(tess, 'items.update'));

    // Rejeu reçu du point (portée qui ne couvre pas la cible introuvable) : LIRE n'est jamais refaite, la décision ordinaire répond.
    const sync = contexts.get('sync')!;
    const replay = (source?: 'received') =>
      sync.capture.replay({ id: newId(), method: 'items.update', params: { id: newId(), rev: 1, title: 'X' }, createdIds: [], accountId: tess.id, accountName: 'Tess', ...(source ? { source } : {}), scopes: [{ kind: 'project', projectId: w.alpha.id }] });
    expect(await replay('received')).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
    // Rejeu local : contrôles entiers, refus « LIRE » anticipé.
    expect(await replay()).toMatchObject({ ok: false, error: { code: 'FORBIDDEN', details: { readRequired: true } } });
  }, 60_000);
});

describe('COORD-FUITES-D268, fuite 4 — écritures de service (B5)', () => {
  it('import : élément existant non lu (projet listé, projet non listé) et identifiant inexistant, même refus « LIRE » ; élément lu : message actuel', async () => {
    const w = await world();
    const lea = await w.member('Léa', [
      { grant: { kind: 'capability', method: 'projects.get' }, scope: WS },
      { grant: { kind: 'group', group: 'items', nature: 'read' }, scope: WS, rule: { op: 'eq', field: 'title', value: 'Visible' } },
      { grant: { kind: 'capability', method: 'items.update' }, scope: WS },
    ]);
    await w.asAdmin();
    const op = { kind: 'import' as const, operationId: newId(), accountId: lea.id, accountName: 'Léa' };
    const subject = { title: 'X', state: null, fields: {} };
    const dry = (method: string, projectId: string | null, objectId: string) => w.s.checkServiceWrite({ operation: op, action: 'update', method, target: { projectId, typeKey: 'action', objectId, subject } });
    const expected = {
      allowed: false,
      message: 'Écriture refusée pendant l’import : le compte « Léa » ne peut pas lire cet élément ; pour modifier, il faut voir. Demandez la lecture à une personne qui gère les droits de l’espace.',
      details: { capability: 'items.update', account: { id: lea.id, name: 'Léa' }, operation: 'import', readRequired: true },
    };
    const ghost = newId();
    expect(dry('items.update', w.alpha.id, w.a2.id)).toEqual(expected);
    expect(dry('items.update', w.beta.id, w.b1.id)).toEqual(expected);
    expect(dry('items.update', w.alpha.id, ghost)).toEqual(expected);
    expect(dry('items.update', null, ghost)).toEqual(expected);
    // Élément lu : l'écriture permise passe ; une écriture non permise garde le message actuel.
    expect(dry('items.update', w.alpha.id, w.a1.id)).toEqual({ allowed: true });
    expect(dry('items.delete', w.alpha.id, w.a1.id)).toEqual({
      allowed: false,
      message: 'Écriture refusée pendant l’import : le compte « Léa » n’a pas la permission « Supprimer un objet » sur le projet « Alpha » (type « action ») — aucun rôle attribué à ce compte ne l’accorde. Demandez-la à une personne qui gère les droits de l’espace.',
      details: { capability: 'items.delete', account: { id: lea.id, name: 'Léa' }, operation: 'import' },
    });
  }, 60_000);
});
