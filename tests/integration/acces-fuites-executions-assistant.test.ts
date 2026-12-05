/**
 * Chantier `fuites-historique-listes`, sixième tour (sécurité ; UC-17, UC-20, UC-29, UC-30, UC-33) — relecture du
 * cinquième tour.
 *
 * 1. `providers.runs` (défaut majeur de la relecture, sonde P-RUNS) : la trace d'une exécution d'assistant garde les
 *    avertissements de lecture de la réponse, qui citent le titre de chaque action (et parfois une valeur proposée). Un
 *    compte qui ne lit pas les propositions créées recevait leurs titres. Exigence : avertissement qui cite une action
 *    gardé seulement s'il est celui d'une proposition de l'exécution que le compte lit ; sinon retiré, un seul message
 *    neutre à la place ; identifiants des propositions lues gardés (mutation M8).
 * 2. Mutations survivantes du cinquième tour : cause d'un échec de synchronisation quand un objet **supprimé** est
 *    illisible (M5) ; import réversible sans motif, inchangé pour un lecteur partiel (M7) ; lignes de
 *    `imports.recordDocuments` (M10).
 * 3. Limites écrites (textes saisis par une personne) : nom de ressource d'une capacité, nom du fichier audio importé.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { accessService } from '../../src/backend/modules/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ConnectorSummary, SpreadsheetConfig } from '../../src/core/contracts/api/connectors';
import type { ImportBatchDetail } from '../../src/core/contracts/api/imports';
import type { AssistantRun } from '../../src/core/contracts/api/providers';
import type { Actor } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { withRecommendedFinance } from '../../src/core/finance';
import { PROVIDER_CATALOG } from '../../src/core/providers';
import { withRecommendedRisks } from '../../src/core/risks';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';

let env: TestEnv;
afterEach(() => env?.cleanup());
let server: SimulatedAssistantServer;
/** Réponse de l'assistant (sonde P-RUNS) : un titre sans citation, un titre à l'échéance invalide et à la citation introuvable. */
const REPLY = JSON.stringify({
  actions: [
    { title: 'Action SECRET-IA-UN', assignee: 'SECRET-IA-RESP', due: '2031-03-03', excerpt: null },
    { title: 'Action SECRET-IA-DEUX', assignee: null, due: 'pas-une-date', excerpt: 'texte introuvable SECRET-IA-CIT' },
  ],
});
beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: 'cle-factice', reply: () => REPLY });
});
afterAll(async () => {
  await server.close();
});

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const WRITE: AccessPermission['grant'] = { kind: 'nature', nature: 'write' };
const ALL: AccessPermission = { grant: READ, scope: WS };
const group = (g: string, nature: 'read' | 'write' = 'read'): AccessPermission => ({ grant: { kind: 'group', group: g, nature }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey } });
const writeType = (typeKey: string): AccessPermission => ({ grant: WRITE, scope: { kind: 'type', typeKey } });
const readObject = (objectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'object', objectId } });
const readProject = (projectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'project', projectId } });
const profileOf = (app: BackendApp): Actor => (app as unknown as { profile: () => Actor }).profile();
const NEUTRAL_DETAIL = 'Un élément que ce compte ne lit pas est concerné (détail non présenté).';
const NEUTRAL_MEETING = 'Réunion (élément du projet non présenté)';
const NEUTRAL_SYNC_CAUSE =
  'La synchronisation a échoué ; sa cause peut désigner un élément que ce compte ne lit pas : ouvrez le détail de la synchronisation pour la lire.';
const GROUPS = ['workspace', 'methods', 'projects', 'links', 'proposals', 'milestones', 'meetings', 'documents', 'risks', 'finance', 'portfolio', 'imports', 'connectors', 'providers', 'recordings'];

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
async function workspace() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  return app;
}
/** Connexion d'assistant activée sur le serveur simulé. */
async function assistant(app: BackendApp) {
  const d = PROVIDER_CATALOG.find((x) => x.capability === 'assistant' && x.protocol === 'openai')!;
  let c = await app.call('providers.create', { providerId: d.id, baseUrl: server.base.openai });
  c = await app.call('providers.setKey', { id: c.id, key: 'cle-factice' });
  c = await app.call('providers.update', { id: c.id, rev: (await app.call('providers.get', { id: c.id })).rev, model: 'modele-simule-a' });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  return app.call('providers.enable', { id: c.id, rev: (await app.call('providers.get', { id: c.id })).rev, consent: true });
}

/* ------------------------------------------------------------------ 1. Exécutions d'assistant */

describe('providers.runs : avertissements qui citent une action (défaut majeur de la relecture, sonde P-RUNS)', () => {
  async function runSetup() {
    const app = await workspace();
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const c = await assistant(app);
    const input = { configId: c.id, projectId: alpha.id, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: 'Réunion du lundi : texte quelconque.' };
    const ran = await app.call('providers.run', { ...input, fingerprint: (await app.call('providers.preview', input)).fingerprint });
    const individual = await app.call('providers.runs', { projectId: alpha.id });
    return { app, alpha, ran, individual };
  }

  it('compte qui ne lit pas les propositions créées : ni titre, ni valeur, ni identifiant ; un seul message neutre', async () => {
    const s = await runSetup();
    // Sonde de départ : les propositions gardent leurs titres ; la trace ne cite plus ni titre ni valeur, dès l'écriture (AP-FIN-C).
    expect(s.ran.proposals.map((p) => p.payload.title)).toEqual(['Action SECRET-IA-UN', 'Action SECRET-IA-DEUX']);
    expect(leaks(s.individual, ['SECRET-IA-UN', 'SECRET-IA-DEUX', 'pas-une-da'])).toEqual([]);
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await s.app.call('providers.runs', { projectId: s.alpha.id })).toEqual(s.individual);
    await member(s.app, owner.id, 'Dora', [...GROUPS.map((g) => group(g)), readType('decision')]);
    expect(await s.app.call('proposals.list', { projectId: s.alpha.id })).toEqual([]);
    for (const runs of [await s.app.call('providers.runs', { projectId: s.alpha.id }), await s.app.call('providers.runs', undefined)]) {
      expect(leaks(runs, ['SECRET-IA', 'pas-une-da', ...s.ran.proposals.map((p) => p.id)])).toEqual([]);
      expect(runs).toHaveLength(1);
      const [run] = runs;
      const original = s.individual[0]!;
      // Plus aucun avertissement à retirer, donc plus de message neutre (AP-FIN-C, demande D-C1).
      expect(run).toEqual({ ...original, proposalIds: [] });
    }
  }, 60_000);

  it('lecteur du type des propositions (partiel), lecteur du projet, lecteur de tout : trace inchangée, identifiants gardés (mutation M8)', async () => {
    const s = await runSetup();
    // Un objet d'un autre type que le compte ne lit pas : il n'est pas lecteur de tout le projet.
    await s.app.call('items.create', { projectId: s.alpha.id, typeKey: 'decision', title: 'Décision cachée' });
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    for (const [name, permissions] of [
      ['Tia', [...GROUPS.map((g) => group(g)), readType('action')]],
      ['Pia', [group('providers'), readProject(s.alpha.id)]],
      ['Lou', [ALL]],
    ] as const) {
      await member(s.app, owner.id, name, [...permissions]);
      expect([name, await s.app.call('providers.runs', { projectId: s.alpha.id })]).toEqual([name, s.individual]);
    }
  }, 60_000);

  it('exécution mêlée (simulation du filtre) : seuls les avertissements d’une proposition lue ; brouillon non publié, action refusée, titre partagé : retirés', async () => {
    const app = await workspace();
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const lue = await app.call('proposals.create', { projectId: alpha.id, sourceKind: 'manual', targetTypeKey: 'action', payload: { title: 'Action lisible' } });
    const cachee = await app.call('proposals.create', { projectId: alpha.id, sourceKind: 'manual', targetTypeKey: 'decision', payload: { title: 'Décision SECRET-MIX' } });
    const homonyme = await app.call('proposals.create', { projectId: alpha.id, sourceKind: 'manual', targetTypeKey: 'decision', payload: { title: 'Action homonyme' } });
    const lueHomonyme = await app.call('proposals.create', { projectId: alpha.id, sourceKind: 'manual', targetTypeKey: 'action', payload: { title: 'Action homonyme' } });
    const fixed = ['Texte envoyé en 2 parties (20 000 caractères au plus chacune).', 'Action 5 sur 5 retenues de la réponse : proposition refusée pour le compte « Admin » (FORBIDDEN) ; titre et détail montrés à l’envoi seulement, non conservés.'];
    const run: AssistantRun = {
      id: 'run-1',
      configId: 'c',
      configLabel: 'Assistant',
      projectId: alpha.id,
      assistant: 'meeting-actions',
      at: '2026-10-19T10:00:00.000Z',
      by: 'Admin',
      destination: 'externe',
      model: 'm',
      sentChars: 10,
      outcome: 'proposed',
      error: null,
      errorKind: null,
      proposalIds: [lue.id, cachee.id, homonyme.id, lueHomonyme.id],
      warnings: [
        fixed[0]!,
        '« Action lisible » : citation absente ; vérifiez la justification avant de valider.',
        '« Décision SECRET-MIX » : échéance « 2031-0 » non reprise (date AAAA-MM-JJ attendue).',
        '« Action SECRET-REFUSEE » : citation absente ; vérifiez la justification avant de valider.',
        '« Action homonyme » : responsable « SECRET-RESP-HOM » non repris (le type ne déclare pas de champ de responsable).',
        'Texte libre qui cite Décision SECRET-MIX au milieu.',
        fixed[1]!,
      ],
      usage: null,
    } as AssistantRun;
    const drafted: AssistantRun = {
      ...run,
      id: 'run-2',
      outcome: 'drafted',
      proposalIds: ['brouillon-1'],
      warnings: ['« Action SECRET-BROUILLON » : citation absente ; vérifiez la justification avant de valider.', 'Mode équipe : les propositions ne sont pas créées ici — à publier dans l’équipe depuis la transcription.'],
    };
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const filter = () => accessService(app.requireSession()).filterResult('providers.runs', [run, drafted], profileOf(app)) as AssistantRun[];
    await member(app, owner.id, 'Tia', [group('providers'), readType('action')]);
    const [mixed, draft] = filter();
    expect(mixed).toEqual({
      ...run,
      proposalIds: [lue.id, lueHomonyme.id],
      warnings: [fixed[0], '« Action lisible » : citation absente ; vérifiez la justification avant de valider.', fixed[1], NEUTRAL_DETAIL],
    });
    expect(draft).toEqual({ ...drafted, proposalIds: [], warnings: [drafted.warnings[1], NEUTRAL_DETAIL] });
    // Lecteur sans condition du projet, puis de tout l'espace : exécutions inchangées.
    for (const [name, permissions] of [
      ['Pia', [group('providers'), readProject(alpha.id)]],
      ['Lou', [ALL]],
    ] as const) {
      await member(app, owner.id, name, [...permissions]);
      expect(filter()).toEqual([run, drafted]);
    }
  }, 60_000);
});

/* ------------------------------------------------------------------ 2. Mutations survivantes du cinquième tour */

describe('mutations survivantes du cinquième tour (M5, M7, M10)', () => {
  it('cause d’un échec : un objet supprimé illisible suffit à la neutraliser (M5) ; il cesse d’exister, cause rendue', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action lisible' });
    const deleted = await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Décision SECRET-SUPPRIMEE' });
    await app.call('items.delete', { id: deleted.id, rev: deleted.rev });
    mkdirSync(join(env.root, 'echange'), { recursive: true });
    const file = join(env.root, 'echange', 'suivi.csv');
    writeFileSync(file, CSV_BOM + csvLines([['Référence', 'Titre'], ['', 'Ligne du fichier']]));
    const config: SpreadsheetConfig = { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] };
    const conn = await app.call('connectors.create', { projectId: p.id, kind: 'spreadsheet', label: 'Suivi', filePath: file, spreadsheet: config });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const cause = `Ligne 2 (${deleted.ref}) : « Décision SECRET-SUPPRIMEE » refusée.`;
    const summary = { ...(await app.call('connectors.get', { id: conn.id })), lastSync: { id: 's1', at: '2026-10-18T10:00:00.000Z', by: 'Admin', outcome: 'failed' as const, fileOutcome: 'intact' as const, error: cause, counts: {} as never } } as unknown as ConnectorSummary;
    const filter = () => (accessService(app.requireSession()).filterResult('connectors.get', summary, profileOf(app)) as ConnectorSummary).lastSync!.error;
    // Coline lit chaque objet vivant du projet (le seul type « action »), pas la décision supprimée.
    await member(app, owner.id, 'Coline', [group('connectors'), readType('action')]);
    expect(filter()).toBe(NEUTRAL_SYNC_CAUSE);
    // La décision supprimée définitivement : Coline lit tout objet du projet, cause rendue.
    app.requireSession().db.run('DELETE FROM items WHERE id = ?', deleted.id);
    expect(filter()).toBe(cause);
  }, 60_000);

  it('imports.list : import réversible (aucun motif) inchangé pour un lecteur partiel (M7)', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action SECRET-HORS-IMPORT' });
    const csv = join(env.root, 'decisions.csv');
    writeFileSync(csv, 'Titre\nDécision importée\n');
    const prev = await app.call('imports.preview', { target: { projectId: p.id }, sourcePath: csv, typeKey: 'decision' });
    await app.call('imports.execute', { target: { projectId: p.id }, sourcePath: csv, typeKey: 'decision', fingerprint: prev.fingerprint });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const admin = await app.call('imports.list', { projectId: p.id });
    expect(admin[0]!.revertible).toEqual({ ok: true, reasons: [] });
    await member(app, owner.id, 'Ivo', [group('projects'), group('imports'), group('imports', 'write'), readType('decision'), writeType('decision')]);
    // SEC-4A (Q1 de la coordination, D-267 au plus strict) : Ivo ne lit pas tout le projet, aucun lot ne lui est montré.
    expect(await app.call('imports.list', { projectId: p.id })).toEqual([]);
    // Le filtre des motifs reste en place derrière la garde (simulation sur la liste du module) : lot réversible inchangé.
    const seen = accessService(app.requireSession()).filterResult('imports.list', admin, profileOf(app)) as typeof admin;
    expect(seen).toEqual(admin);
    expect(seen[0]!.revertible).toEqual({ ok: true, reasons: [] });
    expect(leaks(seen, ['SECRET-HORS-IMPORT'])).toEqual([]);
  }, 60_000);

  it('imports.recordDocuments : ligne d’un document illisible sans objet, référence ni titre — même réduction que imports.get (M10)', async () => {
    const app = await workspace();
    await app.call('methods.importDefinition', { definition: documentsSimpleMethod() });
    const projectId = (await app.call('projects.create', { name: 'Documentation', methodKey: 'exemple.simple_documents' })).id;
    const dir = join(env.root, 'documents');
    mkdirSync(dir);
    writeFileSync(join(dir, 'Note SECRET-DOC-LOT.docx'), 'contenu');
    writeFileSync(join(dir, 'Note lisible.docx'), 'contenu');
    const scan = await app.call('imports.scanDocuments', { projectId, directory: dir });
    const imported = [];
    for (const title of ['Note SECRET-DOC-LOT', 'Note lisible']) {
      const origin = { kind: 'import' as const, importId: scan.batchId, sourceLabel: `${title}.docx (dossier « documents »)` };
      imported.push(await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: join(dir, `${title}.docx`), title, origin }));
    }
    const [hidden, lue] = imported as [(typeof imported)[number], (typeof imported)[number]];
    const lot = await app.call('imports.recordDocuments', {
      projectId,
      batchId: scan.batchId,
      directory: dir,
      typeKey: 'document',
      results: [
        { fileName: 'Note SECRET-DOC-LOT.docx', outcome: 'created', itemId: hidden.item.id },
        { fileName: 'Note lisible.docx', outcome: 'created', itemId: lue.item.id },
      ],
    });
    expect(leaks(lot, ['SECRET-DOC-LOT', hidden.item.ref])).toEqual(['SECRET-DOC-LOT', hidden.item.ref]);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(app, owner.id, 'Dana', [group('projects'), group('imports'), group('documents'), readObject(lue.item.id)]);
    await expect(app.call('items.get', { id: hidden.item.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const seen = accessService(app.requireSession()).filterResult('imports.recordDocuments', lot, profileOf(app)) as ImportBatchDetail;
    // SEC-4A (Q1, D-267) : Dana ne lit pas tout le projet, le lot ne lui est plus montré (réponse d'un identifiant
    // inconnu) ; la réduction d'`imports.get` est comparée par simulation du filtre sur le même détail du module.
    await expect(app.call('imports.get', { id: lot.id })).rejects.toMatchObject({ code: 'NOT_FOUND', message: `Lot d’import introuvable : ${lot.id}` });
    const detail = accessService(app.requireSession()).filterResult('imports.get', lot, profileOf(app)) as ImportBatchDetail;
    // Ligne du document illisible : sans objet, référence, titre ni message (le nom du fichier reste celui du dossier).
    expect(leaks(seen.rows, [hidden.item.id, hidden.item.ref])).toEqual([]);
    expect(seen.rows).toEqual(detail.rows);
    expect(seen.rows.find((r) => r.itemId === lue.item.id)).toMatchObject({ ref: lue.item.ref, outcome: 'created' });
  }, 60_000);
});

/* ------------------------------------------------------------------ 3. Limites écrites (textes saisis) */

/** Méthode simple avec les risques et le budget recommandés. */
async function moduleMethod(app: BackendApp): Promise<string> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.modules', name: 'Méthode de test des modules' });
  const def: MethodDefinition = withRecommendedFinance(withRecommendedRisks(draft.definition));
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  return draft.key;
}

describe('limites écrites du sixième tour : textes saisis par une personne (gardés, point ouvert)', () => {
  it('capacités : nom de ressource égal au responsable d’un objet illisible ; aperçu de la conservation : nom du fichier audio', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: await moduleMethod(app) });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action cachée', fields: { responsable: 'SECRET-RESP-CAP', charge: 2, debut: '2026-10-05', echeance: '2026-10-09' } });
    await app.call('finance.setCapacity', { projectId: p.id, resource: 'SECRET-RESP-CAP', capacity: 2 });
    await app.call('portfolio.setCapacity', { resource: 'SECRET-RESP-CAP', unit: 'j', period: 'week', capacity: 2 });
    const meeting = (await app.call('meetings.schedule', { projectId: p.id, title: 'Réunion SECRET-REU-CAP', date: '2026-10-10' })).meeting;
    await app.call('recordings.setNotice', { notice: { purpose: 'CR', controller: 'Dir', recipients: 'Membres', contact: 'p@exemple.invalid', other: '' } });
    mkdirSync(join(env.root, 'sources'), { recursive: true });
    const audio = join(env.root, 'sources', 'SECRET-FICHIER.wav');
    writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 3)]));
    await app.call('recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
    await app.call('recordings.importAudio', { meetingId: meeting.id, sourcePath: audio });
    await app.call('recordings.setRetention', { kind: 'audio', days: 1, justification: 'essai' });
    app.requireSession().db.run("UPDATE recordings SET created_at = '2020-01-01T00:00:00.000Z'");
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(app, owner.id, 'Rex', [group('projects'), group('finance'), group('portfolio'), group('recordings'), readType('decision')]);
    // Charge recalculée sur les objets lus : rien de l'action cachée.
    expect(leaks(await app.call('finance.workload', { projectId: p.id }), ['Action cachée'])).toEqual([]);
    // Limite écrite : capacités saisies rendues telles quelles (donnée du module, sans lien à un objet).
    expect(leaks(await app.call('finance.capacities', { projectId: p.id }), ['SECRET-RESP-CAP'])).toEqual(['SECRET-RESP-CAP']);
    expect(leaks(await app.call('portfolio.capacities', undefined), ['SECRET-RESP-CAP'])).toEqual(['SECRET-RESP-CAP']);
    // Limite écrite : intitulé de la réunion neutre, nom du fichier importé gardé.
    const preview = await app.call('recordings.previewRetention', { kind: 'audio' });
    expect(preview.candidates.map((c) => c.meetingTitle)).toEqual([NEUTRAL_MEETING]);
    expect(leaks(preview, ['SECRET-REU-CAP', 'SECRET-FICHIER'])).toEqual(['SECRET-FICHIER']);
  }, 60_000);
});
