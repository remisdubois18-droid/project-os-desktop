/**
 * Chantier `fuites-historique-listes`, cinquième tour (sécurité ; UC-06, UC-08, UC-12, UC-17, UC-19, UC-20, UC-21,
 * UC-24, UC-29, UC-30, UC-33, UC-36) — balayage complet du catalogue après la relecture du quatrième tour.
 *
 * 1. `recordings.previewRetention` (défaut majeur de la relecture, sonde PR) : le module liste tous les enregistrements
 *    de l'espace que la règle supprimerait, chacun avec le titre de sa réunion. Exigence : titre rendu seulement si le
 *    compte lit la réunion (décision `items.get`), sinon intitulé neutre, quel que soit le projet ; candidats et
 *    empreinte inchangés (l'application de la règle n'est pas changée).
 * 2. Cause d'un échec de synchronisation dans les listes (`connectors.list`, `connectors.get`, `connectors.syncs`) :
 *    renvoi neutre au détail pour qui ne lit pas tout le projet (remarque de la relecture).
 * 3. Empreinte réduite d'un aperçu d'import non réversible (sonde PC) ; charge à une seule contribution illisible
 *    (mutation Q14).
 * 4. Balayage : chaque méthode de lecture dont la réponse peut nommer un objet ou un projet autre que la cible, appelée
 *    par un compte qui lit le seul type « action » (avec la lecture de chaque groupe de module) ; aucune réponse ne
 *    porte le titre, la référence, l'identifiant ou une valeur d'un objet illisible, sauf les limites écrites
 *    (`KNOWN_LIMITS`, hors du filtre de réponse : point ouvert de chacune).
 * Non-régression : administrateur et lecteur de tout l'espace reçoivent la réponse du mode individuel.
 * Sixième tour (relecture du cinquième) : aucune sonde refusée (liste des objets avec le type du compte, vue du type du
 * compte), capture de la réunion présente, exécution d'assistant dont la trace cite des titres et une valeur (jetons).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { accessService } from '../../src/backend/modules/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ConnectorSummary, ConnectorSync, SpreadsheetConfig } from '../../src/core/contracts/api/connectors';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { RetentionPreview } from '../../src/core/contracts/api/recordings';
import type { Actor } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { withRecommendedFinance } from '../../src/core/finance';
import { PROVIDER_CATALOG } from '../../src/core/providers';
import { withRecommendedRisks } from '../../src/core/risks';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';

let env: TestEnv;
afterEach(() => env?.cleanup());
let server: SimulatedAssistantServer;
beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: 'cle-factice' });
});
afterAll(async () => {
  await server.close();
});

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const ALL: AccessPermission = { grant: READ, scope: WS };
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey } });
const readObject = (objectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'object', objectId } });
const profileOf = (app: BackendApp): Actor => (app as unknown as { profile: () => Actor }).profile();
const NEUTRAL_MEETING = 'Réunion (élément du projet non présenté)';
const NEUTRAL_REVERT_REASONS =
  'L’annulation de cet import n’est pas possible ; ses motifs peuvent désigner un élément que ce compte ne lit pas : ouvrez le détail de l’import pour les lire.';
const NEUTRAL_SYNC_CAUSE =
  'La synchronisation a échoué ; sa cause peut désigner un élément que ce compte ne lit pas : ouvrez le détail de la synchronisation pour la lire.';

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
/** Références citées comme mots entiers (« D-1 » n'est pas « D-10 »). */
const refLeaks = (value: unknown, refs: string[]) => {
  const text = JSON.stringify(value);
  return refs.filter((r) => new RegExp(`(^|[^\\p{L}\\p{N}_-])${r.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}(?![\\p{L}\\p{N}_-])`, 'u').test(text));
};
async function workspace() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  return app;
}
/** Méthode simple avec les risques et le budget recommandés. */
async function moduleMethod(app: BackendApp): Promise<string> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.modules', name: 'Méthode de test des modules' });
  const def: MethodDefinition = withRecommendedFinance(withRecommendedRisks(draft.definition));
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  return draft.key;
}
/** Enregistrement audio d'une réunion (avis, accord, import), âgé pour que la règle d'un jour le retienne. */
async function recordMeeting(app: BackendApp, meetingId: string, file: string) {
  mkdirSync(join(env.root, 'sources'), { recursive: true });
  const audio = join(env.root, 'sources', file);
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, file.length)]));
  await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  return app.call('recordings.importAudio', { meetingId, sourcePath: audio });
}

/* ------------------------------------------------------------------ 1. Aperçu de la conservation */

describe('recordings.previewRetention : titre d’une réunion illisible (défaut majeur de la relecture, sonde PR)', () => {
  async function retentionSetup() {
    const app = await workspace();
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    await app.call('recordings.setNotice', { notice: { purpose: 'CR', controller: 'Dir', recipients: 'Membres', contact: 'p@exemple.invalid', other: '' } });
    const secret = (await app.call('meetings.schedule', { projectId: alpha.id, title: 'Réunion SECRET-RET', date: '2026-10-10' })).meeting;
    const other = (await app.call('meetings.schedule', { projectId: beta.id, title: 'Réunion SECRET-AUTRE-PROJET', date: '2026-10-11' })).meeting;
    const lue = (await app.call('meetings.schedule', { projectId: alpha.id, title: 'Réunion lisible', date: '2026-10-12' })).meeting;
    for (const [m, f] of [
      [secret, 'secret.wav'],
      [other, 'autre.wav'],
      [lue, 'lue.wav'],
    ] as const) await recordMeeting(app, m.id, f);
    await app.call('recordings.setRetention', { kind: 'audio', days: 1, justification: 'essai' });
    app.requireSession().db.run("UPDATE recordings SET created_at = '2020-01-01T00:00:00.000Z'");
    const preview = () => app.call('recordings.previewRetention', { kind: 'audio' });
    const individual = await preview();
    return { app, alpha, beta, secret, other, lue, preview, individual };
  }

  it('lecteur des enregistrements qui ne lit qu’une réunion : titre des autres neutre, d’un autre projet compris ; candidats et empreinte inchangés', async () => {
    const s = await retentionSetup();
    // Sonde de départ : les trois réunions, deux projets, avec leur titre.
    expect(s.individual.candidates.map((c) => c.meetingTitle).sort()).toEqual(['Réunion SECRET-AUTRE-PROJET', 'Réunion SECRET-RET', 'Réunion lisible']);
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await s.preview()).toEqual(s.individual);
    await member(s.app, owner.id, 'Rex', [group('projects'), group('recordings'), readType('action'), readObject(s.lue.id)]);
    await expect(s.app.call('items.get', { id: s.secret.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(s.app.call('items.get', { id: s.other.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const seen = await s.preview();
    expect(leaks(seen, ['SECRET-RET', 'SECRET-AUTRE-PROJET'])).toEqual([]);
    const titled = new Map(s.individual.candidates.map((c) => [c.id, c.meetingTitle]));
    expect(seen).toEqual({
      ...s.individual,
      candidates: s.individual.candidates.map((c) => (titled.get(c.id) === 'Réunion lisible' ? c : { ...c, meetingTitle: NEUTRAL_MEETING })),
    });
    // Le compte qui ne lit aucune réunion : tous neutres ; l'empreinte reste celle du module (mêmes identifiants).
    await member(s.app, owner.id, 'Rox', [group('recordings'), readType('action')]);
    const rox = await s.preview();
    expect(rox.candidates.map((c) => c.meetingTitle)).toEqual(s.individual.candidates.map(() => NEUTRAL_MEETING));
    expect(rox.fingerprint).toBe(s.individual.fingerprint);
  }, 60_000);

  it('lecteur du type « réunion », administrateur et lecteur de tout l’espace : aperçu inchangé ; transcription : sa réunion retrouvée par le module', async () => {
    const s = await retentionSetup();
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(s.app, owner.id, 'Rea', [group('recordings'), readType('reunion')]);
    expect(await s.preview()).toEqual(s.individual);
    await member(s.app, owner.id, 'Lou', [ALL]);
    expect(await s.preview()).toEqual(s.individual);
    // Transcriptions (simulation du filtre, aperçu posé) : la cible d'une transcription est donnée par le module à partir
    // de son identifiant ; une transcription de la réunion lisible garde son titre, une inconnue est neutre (prudence).
    const rec = s.app.requireSession().db.get<{ id: string }>('SELECT id FROM recordings WHERE meeting_id = ?', s.lue.id)!;
    const consent = s.app.requireSession().db.get<{ id: string }>('SELECT id FROM recording_consents WHERE meeting_id = ?', s.lue.id)!;
    s.app.requireSession().db.run(
      `INSERT INTO recording_transcripts (id, recording_id, meeting_id, project_id, version, text, segments, provider_label, model, destination, send_consent_id, text_sha256, characters, created_at, created_by)
       VALUES ('tr-lue', ?, ?, ?, 1, 'texte', '[]', 'Essai', 'm', 'local', ?, 'x', 5, '2020-01-01T00:00:00.000Z', 'Essai')`,
      rec.id,
      s.lue.id,
      s.alpha.id,
      consent.id,
    );
    await member(s.app, owner.id, 'Rob', [group('recordings'), readObject(s.lue.id)]);
    const posed: RetentionPreview = {
      kind: 'transcript',
      rule: s.individual.rule,
      candidates: [
        { id: 'tr-lue', meetingTitle: 'Réunion lisible', label: 'Transcription v1 (5 caractères)', createdAt: '2020-01-01T00:00:00.000Z' },
        { id: 'tr-inconnue', meetingTitle: 'Réunion SECRET-RET', label: 'Transcription v1', createdAt: '2020-01-01T00:00:00.000Z' },
      ],
      fingerprint: 'f',
    };
    // Modules vus au contrôle d'un appel (port des enregistrements) : relus par le filtre.
    await s.app.call('recordings.settings', undefined);
    const out = accessService(s.app.requireSession()).filterResult('recordings.previewRetention', posed, profileOf(s.app)) as RetentionPreview;
    expect(out.candidates.map((c) => c.meetingTitle)).toEqual(['Réunion lisible', NEUTRAL_MEETING]);
  }, 60_000);
});

/* ------------------------------------------------------------------ 2. Cause d'un échec dans les listes */

describe('connecteurs : cause d’un échec dans les listes (remarque de la relecture)', () => {
  it('connectors.list, connectors.get, connectors.syncs : cause neutre pour qui ne lit pas tout le projet ; lecteur de tout : inchangée', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const hidden = await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Décision SECRET-CAUSE' });
    mkdirSync(join(env.root, 'echange'), { recursive: true });
    const file = join(env.root, 'echange', 'suivi.csv');
    writeFileSync(file, CSV_BOM + csvLines([['Référence', 'Titre'], ['', 'Ligne du fichier']]));
    const config: SpreadsheetConfig = { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] };
    const conn = await app.call('connectors.create', { projectId: p.id, kind: 'spreadsheet', label: 'Suivi', filePath: file, spreadsheet: config });
    const cause = `Ligne 2 (${hidden.ref}) : « Décision SECRET-CAUSE » refusée.`;
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    // Réponses posées (un échec réel dépend d'un refus du noyau) : la cause cite un objet illisible.
    const summary = { ...(await app.call('connectors.get', { id: conn.id })), lastSync: { id: 's1', at: '2026-10-18T10:00:00.000Z', by: 'Admin', outcome: 'failed' as const, fileOutcome: 'intact' as const, error: cause, counts: {} as never } } as unknown as ConnectorSummary;
    const failed = { id: 's1', connectionId: conn.id, projectId: p.id, error: cause, outcome: 'failed' } as unknown as ConnectorSync;
    const applied = { ...failed, id: 's2', error: null, outcome: 'applied' } as unknown as ConnectorSync;
    const filter = (m: string, r: unknown) => accessService(app.requireSession()).filterResult(m, r, profileOf(app));
    await member(app, owner.id, 'Coline', [group('connectors'), readType('action')]);
    await expect(app.call('items.get', { id: hidden.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((filter('connectors.get', summary) as ConnectorSummary).lastSync).toEqual({ ...summary.lastSync, error: NEUTRAL_SYNC_CAUSE });
    expect((filter('connectors.list', [summary]) as ConnectorSummary[])[0]!.lastSync!.error).toBe(NEUTRAL_SYNC_CAUSE);
    // Écritures qui rendent la connexion (dernière synchronisation comprise) : même règle.
    for (const m of ['connectors.create', 'connectors.update', 'connectors.archive', 'connectors.setSecret', 'connectors.clearSecret', 'connectors.setPolicy']) {
      expect([m, (filter(m, summary) as ConnectorSummary).lastSync!.error]).toEqual([m, NEUTRAL_SYNC_CAUSE]);
    }
    expect(filter('connectors.syncs', [failed, applied])).toEqual([{ ...failed, error: NEUTRAL_SYNC_CAUSE }, applied]);
    // Réponses réelles sans échec : inchangées pour Coline.
    await app.call('access.selectAccount', { accountId: owner.id });
    const real = { list: await app.call('connectors.list', { projectId: p.id }), get: await app.call('connectors.get', { id: conn.id }), syncs: await app.call('connectors.syncs', { connectionId: conn.id }) };
    await member(app, owner.id, 'Coline 2', [group('connectors'), readType('action')]);
    expect({ list: await app.call('connectors.list', { projectId: p.id }), get: await app.call('connectors.get', { id: conn.id }), syncs: await app.call('connectors.syncs', { connectionId: conn.id }) }).toEqual(real);
    // Lecteur de chaque objet du projet (chaque type) et lecteur de tout : cause rendue.
    for (const [name, permissions] of [
      ['Tom', [group('connectors'), ...['action', 'decision', 'reunion'].map(readType)]],
      ['Lou', [ALL]],
    ] as const) {
      await member(app, owner.id, name, [...permissions]);
      expect(filter('connectors.get', summary)).toEqual(summary);
      expect(filter('connectors.syncs', [failed, applied])).toEqual([failed, applied]);
    }
  }, 60_000);
});

describe('balayage complet : motifs d’annulation de la liste des imports, documents repris', () => {
  it('documents.syncExternal : seuls les documents repris que le compte lit (simulation du filtre) ; lecteur de tout : inchangé', async () => {
    const app = await workspace();
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const p = await app.call('projects.create', { name: 'Gamma', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Objectif', responsable: 'Zed' } });
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const hidden = (await app.call('documents.generate', { projectId: p.id, templateId: t.id, title: 'Note SECRET-REPRISE' })).document.item;
    const lue = (await app.call('documents.generate', { projectId: p.id, templateId: t.id, title: 'Note lisible' })).document.item;
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const synced = [
      { documentId: hidden.id, ref: hidden.ref, version: 2 },
      { documentId: lue.id, ref: lue.ref, version: 2 },
    ];
    const filter = () => accessService(app.requireSession()).filterResult('documents.syncExternal', synced, profileOf(app));
    await member(app, owner.id, 'Dana', [group('documents'), readObject(lue.id)]);
    expect(filter()).toEqual([synced[1]]);
    await member(app, owner.id, 'Lou', [ALL]);
    expect(filter()).toEqual(synced);
  }, 60_000);


  it('imports.list : lots cachés à qui ne lit pas tout le projet (SEC-4A) ; le filtre des motifs reste (simulation) ; lecteur de tout : motifs du module', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const csv = join(env.root, 'decisions.csv');
    writeFileSync(csv, 'Titre\nDécision SECRET-LISTE\n');
    const prev = await app.call('imports.preview', { target: { projectId: p.id }, sourcePath: csv, typeKey: 'decision' });
    const batch = await app.call('imports.execute', { target: { projectId: p.id }, sourcePath: csv, typeKey: 'decision', fingerprint: prev.fingerprint });
    const ref = batch.rows.find((r) => r.itemId)!.ref!;
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    // Lecteur de tout l'espace sans écriture : la liste du module, dont le motif cite la référence.
    await member(app, owner.id, 'Lou', [ALL]);
    const whole = await app.call('imports.list', { projectId: p.id });
    expect(whole[0]!.revertible.reasons[0]).toMatch(new RegExp(`^${ref} : `, 'u'));
    const refusal = async (id: string) => {
      const e = await app.call('imports.get', { id }).then(
        () => null,
        (x: { code?: string; message?: string; details?: unknown }) => ({ code: x.code, message: x.message?.replaceAll(id, '<id>'), details: x.details }),
      );
      return e;
    };
    // SEC-4A (Q1 de la coordination, D-267 au plus strict) : sans la lecture de tout le projet, sans condition, aucun lot
    // n'est montré — ni au lecteur d'un seul type (Ivo), ni au lecteur de chaque type par des portées « type » (Tom) ;
    // le détail répond comme un identifiant inconnu.
    for (const [name, permissions] of [
      ['Ivo', [group('projects'), group('imports'), readType('action')]],
      ['Tom', [group('projects'), group('imports'), ...['action', 'decision', 'reunion'].map(readType)]],
    ] as const) {
      await member(app, owner.id, name, [...permissions]);
      expect([name, await app.call('imports.list', { projectId: p.id })]).toEqual([name, []]);
      expect(await refusal(batch.id)).toEqual({ code: 'NOT_FOUND', message: 'Lot d’import introuvable : <id>', details: undefined });
      expect(await refusal(batch.id)).toEqual(await refusal('01900000-0000-7000-8000-000000000000'));
      // Le filtre des motifs du cinquième tour reste en place derrière la garde (simulation du filtre sur la liste du
      // module) : motifs remplacés par le renvoi neutre pour qui ne lit pas tout objet du projet (Ivo), inchangés sinon.
      const filtered = accessService(app.requireSession()).filterResult('imports.list', whole, profileOf(app)) as typeof whole;
      expect([name, filtered[0]!.revertible.reasons[0] === NEUTRAL_REVERT_REASONS]).toEqual([name, name === 'Ivo']);
      expect([name, refLeaks(filtered, [ref]).length === 0]).toEqual([name, name === 'Ivo']);
    }
  }, 60_000);
});

/* ------------------------------------------------------------------ 3. Remarques mineures de la relecture */

describe('remarques de la relecture du quatrième tour : empreinte réduite, charge à une seule contribution', () => {
  it('aperçu d’import d’un compte partiel : empreinte sans lien réversible avec celle du mode individuel (sonde PC) ; exécution refusée, même préfixe retiré', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const hidden = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action SECRET-EMPREINTE' });
    const csv = join(env.root, 'maj.csv');
    writeFileSync(csv, `Référence;Titre\n${hidden.ref};titre écrasé\n`);
    const input = { target: { projectId: p.id }, sourcePath: csv, typeKey: 'action' };
    const full = await app.call('imports.preview', input);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(app, owner.id, 'Ivo', [group('projects'), group('imports'), { grant: { kind: 'group', group: 'imports', nature: 'write' }, scope: WS }, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'type', typeKey: 'action' } }, readType('decision')]);
    await expect(app.call('items.get', { id: hidden.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const seen = await app.call('imports.preview', input);
    expect(seen.fingerprint).not.toBe(full.fingerprint);
    expect(seen.fingerprint).not.toContain(full.fingerprint);
    expect(seen.fingerprint).toMatch(/^[0-9a-f]{64}$/u);
    // Décision SEC-1 (chantier `sec-fuites-modules`, essai `sec-imports-oracle`) : l'empreinte est celle du module sur les
    // seuls objets lus ; la ligne unique (référence illisible) est en erreur : refus « Aucune ligne à importer »
    // (`VALIDATION`, le même que pour une référence inexistante) au lieu du `CONFLICT` de l'empreinte réduite S1.
    for (const fingerprint of [seen.fingerprint, seen.fingerprint.replace(/^reduit-/u, '')]) {
      await expect(app.call('imports.execute', { ...input, fingerprint })).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('items.get', { id: hidden.id })).title).toBe('Action SECRET-EMPREINTE');
  }, 60_000);

  it('charge du projet et charge partagée à une seule contribution, illisible : rien de l’objet (mutation Q14)', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: await moduleMethod(app) });
    const only = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action SECRET-SEULE', fields: { responsable: 'SECRET-RESP-SEUL', charge: 4, debut: '2026-10-05', echeance: '2026-10-09' } });
    const views = async () => ({ finance: await app.call('finance.workload', { projectId: p.id }), shared: await app.call('portfolio.workload', { period: 'week' }) });
    const individual = await views();
    expect(leaks(individual, ['SECRET-RESP-SEUL', only.id])).toEqual(['SECRET-RESP-SEUL', only.id]);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(app, owner.id, 'Basile', [group('projects'), group('finance'), group('portfolio'), readType('decision')]);
    const seen = await views();
    expect(leaks(seen, ['SECRET', only.id])).toEqual([]);
    expect(seen.finance.resources).toEqual([]);
    expect(seen.shared.groups.flatMap((g) => g.resources)).toEqual([]);
  }, 60_000);
});

/* ------------------------------------------------------------------ 4. Balayage complet */

/**
 * Méthodes dont la réponse nomme un objet illisible et que ce chantier ne corrige pas : règle de coordination en vigueur
 * (le filtre la respecte), ou fichier écrit par le module (hors de la réponse). Relevées par le balayage, point ouvert
 * chacune — jamais une exigence : le jour où la règle ou le module change, cet essai le dit.
 */
const KNOWN_LIMITS: Record<string, string> = {
  // EQUIPE-DROITS, étape 1b (LST ; annonce P-6, passage CH-277) : la limite « liens rendus sans filtre » (REP-20261009-0940
  // point 6) est levée pour les liens du projet ; reste, par décision (R-48 Q-12 et Q-13), la dépendance vers un objet d'un
  // autre projet que le compte ne lit pas : identifiant seul (vérifié plus bas). Vue des dépendances : la clause « projet
  // lu » ne suffit plus (décision 1 de la coordination) ; reste l'extrémité d'un autre projet, réduite.
  'links.list': 'R-48 Q-12/13 : dépendance vers un autre projet gardée, identifiant seul de l’objet de l’autre projet',
  'portfolio.dependencies': 'R-48 Q-12/13 (étape 1b) : extrémité d’un autre projet réduite à sa référence, son titre et son état',
};
/**
 * Identifiants seuls (ni titre, ni référence, ni valeur) gardés par choix écrit : l'enregistrement est lu (groupe du
 * module), l'identifiant de sa réunion est sa donnée (rattachement), son titre est neutralisé.
 */
const ID_ONLY: Record<string, string> = {
  'recordings.list': 'identifiant de la réunion de l’enregistrement (`meetingId`), titre neutre',
};
/**
 * Méthodes dont la cible est la réunion d'Alpha (`item('meetingId')`) : le groupe « Réunions » ou « Enregistrements »
 * sur tout l'espace l'accorde (catalogue) — son titre, sa date et sa référence sont ceux de la cible, pas d'un autre
 * objet. Seuls les autres objets y sont cherchés.
 */
const MEETING_TARGET = new Set(['meetings.get', 'meetings.preparation', 'meetings.checkProposal', 'recordings.meeting', 'recordings.captures']);

describe('balayage complet : comptes qui lisent un seul type (et chaque groupe de module)', () => {
  it('aucune réponse ne nomme un objet illisible (titre, référence, identifiant, valeur), hors limites écrites', async () => {
    const app = await workspace();
    const methodKey = await moduleMethod(app);
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey });
    const beta = await app.call('projects.create', { name: 'Beta', methodKey });
    const gamma = await app.call('projects.create', { name: 'Gamma', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Objectif', responsable: 'Zed' } });
    /** Objets créés, par type : identifiant, référence et jetons (titre, valeurs) que seul un lecteur du type peut voir. */
    const objects: { type: string; id: string; ref: string | null; tokens: string[] }[] = [];
    const keep = <T extends { id: string; ref: string }>(type: string, x: T, ...tokens: string[]) => (objects.push({ type, id: x.id, ref: x.ref, tokens }), x);
    const byKey: Record<string, { id: string; ref: string }> = {};
    for (const [k, p, n] of [
      ['A', alpha, 7],
      ['B', beta, 8],
    ] as const) {
      byKey[`act${k}`] = keep(
        'action',
        await app.call('items.create', { projectId: p.id, typeKey: 'action', title: `Action SECRET-ACT-${k}`, fields: { responsable: `SECRET-RESP-${k}`, charge: 2, debut: `2026-08-0${n - 4}`, echeance: `2026-08-0${n}` } }),
        `SECRET-ACT-${k}`,
        `SECRET-RESP-${k}`,
        `2026-08-0${n}`,
      );
      byKey[`dec${k}`] = keep('decision', await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: `Décision SECRET-DEC-${k}`, fields: { date_decision: `2031-01-1${n}` } }), `SECRET-DEC-${k}`, `2031-01-1${n}`);
      keep('risque', await app.call('items.create', { projectId: p.id, typeKey: 'risque', title: `Risque SECRET-RISK-${k}`, fields: { probabilite: 'probable', impact: 'fort' } }), `SECRET-RISK-${k}`);
      keep('ligne_budgetaire', await app.call('items.create', { projectId: p.id, typeKey: 'ligne_budgetaire', title: `Ligne SECRET-BUD-${k}`, fields: { montant_prevu: 100, montant_engage: 200 } }), `SECRET-BUD-${k}`);
      byKey[`meet${k}`] = keep('reunion', (await app.call('meetings.schedule', { projectId: p.id, title: `Réunion SECRET-REU-${k}`, date: `2031-11-2${n}` })).meeting, `SECRET-REU-${k}`, `2031-11-2${n}`);
      for (const type of ['action', 'decision']) {
        const prop = await app.call('proposals.create', { projectId: p.id, sourceKind: 'manual', targetTypeKey: type, payload: { title: `Proposition SECRET-PROP-${type}-${k}` } });
        objects.push({ type, id: prop.id, ref: null, tokens: [`SECRET-PROP-${type}-${k}`] });
      }
    }
    // Liens : dans Alpha (décision → risque), et de Beta (action) vers une décision d'Alpha (dépendance entre projets).
    const risqueA = objects.find((o) => o.type === 'risque')!;
    await app.call('links.create', { projectId: alpha.id, fromId: byKey.decA!.id, toId: risqueA.id, kind: 'depends_on' });
    await app.call('links.create', { projectId: beta.id, fromId: byKey.actB!.id, toId: byKey.decA!.id, kind: 'depends_on' });
    // Référence, puis modifications et ajouts depuis (deux types).
    const baseline = await app.call('baselines.capture', { projectId: alpha.id, label: 'Initiale' });
    for (const [key, title, fields] of [
      ['decA', 'Décision SECRET-DEC-A modifiée', { date_decision: '2031-02-17' }],
      ['actA', 'Action SECRET-ACT-A modifiée', {}],
    ] as const) {
      const it0 = await app.call('items.get', { id: byKey[key]!.id });
      await app.call('items.update', { id: it0.id, rev: it0.rev, title, fields });
    }
    objects.find((o) => o.id === byKey.decA!.id)!.tokens.push('2031-02-17');
    keep('decision', await app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Décision SECRET-AJDEC' }), 'SECRET-AJDEC');
    keep('action', await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action SECRET-AJOUT-ACT' }), 'SECRET-AJOUT-ACT');
    // Import de décisions.
    const csv = join(env.root, 'decisions.csv');
    writeFileSync(csv, 'Titre;Date de décision\nDécision SECRET-IMPORT;15/10/2031\n');
    const prev = await app.call('imports.preview', { target: { projectId: alpha.id }, sourcePath: csv, typeKey: 'decision' });
    const batch = await app.call('imports.execute', { target: { projectId: alpha.id }, sourcePath: csv, typeKey: 'decision', fingerprint: prev.fingerprint });
    for (const r of (await app.call('imports.get', { id: batch.id })).rows) if (r.itemId) objects.push({ type: 'decision', id: r.itemId, ref: r.ref, tokens: ['SECRET-IMPORT', '2031-10-15'] });
    // Connecteur de tableur sur les décisions.
    mkdirSync(join(env.root, 'echange'), { recursive: true });
    const sheet = join(env.root, 'echange', 'decisions.csv');
    writeFileSync(sheet, CSV_BOM + csvLines([['Référence', 'Titre'], ['', 'Ligne du fichier']]));
    const config: SpreadsheetConfig = { typeKey: 'decision', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'project' }] };
    const conn = await app.call('connectors.create', { projectId: alpha.id, kind: 'spreadsheet', label: 'Décisions', filePath: sheet, spreadsheet: config });
    const analysis = await app.call('connectors.analyse', { id: conn.id });
    const sync = await app.call('connectors.apply', { id: conn.id, fingerprint: analysis.fingerprint });
    for (const r of sync.rows) if (r.itemId && !objects.some((o) => o.id === r.itemId)) objects.push({ type: 'decision', id: r.itemId, ref: r.ref, tokens: [] });
    // Documents (projet Gamma, type « note »).
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    keep('note', (await app.call('documents.generate', { projectId: gamma.id, templateId: t.id, title: 'Note SECRET-DOC' })).document.item, 'SECRET-DOC');
    // Enregistrement de la réunion d'Alpha, retenu par la règle de conservation.
    await app.call('recordings.setNotice', { notice: { purpose: 'CR', controller: 'Dir', recipients: 'Membres', contact: 'p@exemple.invalid', other: '' } });
    await recordMeeting(app, byKey.meetA!.id, 'comite.wav');
    await app.call('recordings.setRetention', { kind: 'audio', days: 1, justification: 'essai' });
    app.requireSession().db.run("UPDATE recordings SET created_at = '2020-01-01T00:00:00.000Z'");
    // Assistant (serveur simulé) : propositions d'actions.
    const d = PROVIDER_CATALOG.find((x) => x.capability === 'assistant' && x.protocol === 'openai')!;
    let c = await app.call('providers.create', { providerId: d.id, baseUrl: server.base.openai });
    c = await app.call('providers.setKey', { id: c.id, key: 'cle-factice' });
    c = await app.call('providers.update', { id: c.id, rev: (await app.call('providers.get', { id: c.id })).rev, model: 'modele-simule-a' });
    expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
    c = await app.call('providers.enable', { id: c.id, rev: (await app.call('providers.get', { id: c.id })).rev, consent: true });
    const assistantInput = { configId: c.id, projectId: alpha.id, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: 'Réunion du lundi : Alice envoie le compte rendu.' };
    // Sixième tour (relecture, sonde P-RUNS) : réponse dont les titres et une valeur sont des jetons — la trace de
    // l'exécution les cite dans ses avertissements (citation absente, échéance non reprise).
    server.set({
      reply: () =>
        JSON.stringify({
          actions: [
            { title: 'Action SECRET-IA-UN', assignee: null, due: null, excerpt: null },
            { title: 'Action SECRET-IA-DEUX', assignee: null, due: 'SECRET-DUE', excerpt: 'introuvable' },
          ],
        }),
    });
    const ran = await app.call('providers.run', { ...assistantInput, fingerprint: (await app.call('providers.preview', assistantInput)).fingerprint });
    // Propositions d'actions créées par l'exécution (`providers.runs` en donne les identifiants, la trace leurs titres).
    expect(ran.proposals.map((x) => x.payload.title)).toEqual(['Action SECRET-IA-UN', 'Action SECRET-IA-DEUX']);
    for (const prop of ran.proposals) objects.push({ type: 'action', id: prop.id, ref: null, tokens: [prop.payload.title.replace('Action ', ''), ...(prop.payload.title.endsWith('DEUX') ? ['SECRET-DUE'] : [])] });
    // Capture en cours de la réunion d'Alpha (`recordings.captures`, cible : cette réunion).
    const capture = await app.call('recordings.startCapture', { meetingId: byKey.meetA!.id, mimeType: 'audio/webm' });
    await app.call('recordings.pauseCapture', { captureId: capture.id });

    const out = join(env.root, 'exports');
    mkdirSync(out, { recursive: true });
    const fileText = (path: string) => readFileSync(path, 'utf8');
    /** Méthode → appel, pour le compte choisi (`own` : un objet du type qu'il lit) ; un export rend le texte écrit. */
    /** Vue de la méthode qui porte le type du compte (`documents.exportView`). */
    const viewOf: Record<string, string> = { action: 'actions', decision: 'decisions', reunion: 'reunions' };
    const probes = (own: string, type: string): Record<string, () => Promise<unknown>> => ({
      'projects.list': () => app.call('projects.list', undefined),
      'projects.get': () => app.call('projects.get', { id: alpha.id }),
      'projects.columnValues': () => app.call('projects.columnValues', { projectId: alpha.id, keys: ['risks.level', 'documents.review'] }),
      'projects.migrations': () => app.call('projects.migrations', { id: alpha.id }),
      'projects.closureOverview': () => app.call('projects.closureOverview', { id: alpha.id }),
      'baselines.list': () => app.call('baselines.list', { projectId: alpha.id }),
      'baselines.compare': () => app.call('baselines.compare', { projectId: alpha.id, baselineId: baseline.id }),
      'phases.overview': () => app.call('phases.overview', { projectId: alpha.id }),
      // Sixième tour (relecture : appel sans `typeKeys` refusé à tous) : le type du compte, puis les identifiants des
      // objets illisibles, supprimés compris.
      'items.list': () => app.call('items.list', { projectId: alpha.id, typeKeys: [type] }),
      'items.list(ids)': () => app.call('items.list', { projectId: alpha.id, typeKeys: [type], ids: objects.filter((o) => o.type !== type && o.ref).map((o) => o.id), includeDeleted: true }),
      'items.get': () => app.call('items.get', { id: own }),
      'items.availableTransitions': () => app.call('items.availableTransitions', { id: own }),
      'links.list': () => app.call('links.list', { projectId: alpha.id, includeIncoming: true }),
      'proposals.list': () => app.call('proposals.list', { projectId: alpha.id }),
      'history.list': () => app.call('history.list', { entityId: own }),
      'meetings.config': () => app.call('meetings.config', { projectId: alpha.id }),
      'meetings.list': () => app.call('meetings.list', { projectId: alpha.id }),
      'meetings.get': () => app.call('meetings.get', { meetingId: byKey.meetA!.id }),
      'meetings.preparation': () => app.call('meetings.preparation', { meetingId: byKey.meetA!.id }),
      'meetings.checkProposal': () => app.call('meetings.checkProposal', { meetingId: byKey.meetA!.id, targetTypeKey: 'decision', title: 'Décision SECRET-DEC-A' }),
      'documents.list': () => app.call('documents.list', { projectId: gamma.id }),
      'documents.search': () => app.call('documents.search', { projectId: gamma.id, query: 'Note' }),
      // T10 : recherche globale ; les objets illisibles portent « SECRET » dans leur titre, aucun ne doit ressortir (ligne, extrait, nom).
      'search.run': () => app.call('search.run', { query: 'SECRET', includeArchived: true, includeTrash: true, limit: 100 }),
      'documents.previewTemplate': () => app.call('documents.previewTemplate', { versionId: t.versions[0]!.id }),
      'documents.exportView': async () => {
        const targetPath = join(out, 'vue.csv');
        await app.call('documents.exportView', { projectId: alpha.id, viewKey: viewOf[type]!, format: 'csv', targetPath, overwrite: true });
        return fileText(targetPath);
      },
      'risks.config': () => app.call('risks.config', { projectId: alpha.id }),
      'risks.register': () => app.call('risks.register', { projectId: alpha.id, scope: 'all' }),
      'finance.config': () => app.call('finance.config', { projectId: alpha.id }),
      'finance.budget': () => app.call('finance.budget', { projectId: alpha.id }),
      'finance.workload': () => app.call('finance.workload', { projectId: alpha.id }),
      'finance.capacities': () => app.call('finance.capacities', { projectId: alpha.id }),
      'portfolio.overview': () => app.call('portfolio.overview', { today: '2026-10-19' }),
      'portfolio.dependencies': () => app.call('portfolio.dependencies', { today: '2026-10-19' }),
      'portfolio.targets': () => app.call('portfolio.targets', { projectId: alpha.id }),
      'portfolio.workload': () => app.call('portfolio.workload', { period: 'week' }),
      'portfolio.capacities': () => app.call('portfolio.capacities', undefined),
      'portfolio.roadmap': () => app.call('portfolio.roadmap', { today: '2026-10-19' }),
      'portfolio.priorities': () => app.call('portfolio.priorities', {}),
      'imports.list': () => app.call('imports.list', { projectId: alpha.id }),
      'imports.get': () => app.call('imports.get', { id: batch.id }),
      'imports.exportReport': async () => {
        const targetPath = join(out, 'rapport.csv');
        await app.call('imports.exportReport', { id: batch.id, targetPath, overwrite: true });
        return fileText(targetPath);
      },
      'connectors.list': () => app.call('connectors.list', undefined),
      'connectors.get': () => app.call('connectors.get', { id: conn.id }),
      'connectors.inspect': () => app.call('connectors.inspect', { projectId: alpha.id, typeKey: 'decision', filePath: sheet }),
      'connectors.analyse': () => app.call('connectors.analyse', { id: conn.id }),
      'connectors.syncs': () => app.call('connectors.syncs', { connectionId: conn.id }),
      'connectors.getSync': () => app.call('connectors.getSync', { id: sync.id }),
      'connectors.mailAccounts': () => app.call('connectors.mailAccounts', undefined),
      'providers.preview': () => app.call('providers.preview', assistantInput),
      'providers.runs': () => app.call('providers.runs', undefined),
      'recordings.list': () => app.call('recordings.list', undefined),
      'recordings.meeting': () => app.call('recordings.meeting', { meetingId: byKey.meetA!.id }),
      'recordings.captures': () => app.call('recordings.captures', { meetingId: byKey.meetA!.id }),
      'recordings.previewRetention': () => app.call('recordings.previewRetention', { kind: 'audio' }),
      'recordings.settings': () => app.call('recordings.settings', undefined),
      'recordingShares.list': () => app.call('recordingShares.list', undefined),
      'recordingShares.grants': () => app.call('recordingShares.grants', undefined),
      'recordingShares.received': () => app.call('recordingShares.received', undefined),
      'access.projectReaderCount': () => app.call('access.projectReaderCount', { projectId: alpha.id }),
      'extensions.panels': () => app.call('extensions.panels', { placement: 'project', projectId: alpha.id }),
    });
    const run = async (own: string, type: string) => {
      const res: Record<string, unknown> = {};
      for (const [m, call] of Object.entries(probes(own, type))) {
        try {
          res[m] = await call();
        } catch (e) {
          res[m] = { refused: (e as { code?: string }).code ?? String(e) };
        }
      }
      return res;
    };
    const escape = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    /** Jetons, identifiants et références des objets que `type` ne permet pas de lire, trouvés dans `value`. */
    const found = (value: unknown, type: string | null, idsAllowed = false, target: string | null = null) => {
      const text = JSON.stringify(value);
      // Références par projet : celle de la cible (R-1 d'Alpha) vaut aussi pour la réunion de Beta — non cherchée.
      const targetRef = objects.find((o) => o.id === target)?.ref ?? null;
      const hidden = objects.filter((o) => o.type !== type && o.id !== target).map((o) => (o.ref === targetRef ? { ...o, ref: null } : o));
      return [
        ...hidden.flatMap((o) => o.tokens).filter((x) => text.includes(x)),
        ...(idsAllowed ? [] : hidden.map((o) => o.id).filter((x) => text.includes(x))),
        ...hidden.flatMap((o) => (o.ref ? [o.ref] : [])).filter((r) => new RegExp(`(^|[^\\p{L}\\p{N}_-])${escape(r)}(?![\\p{L}\\p{N}_-])`, 'u').test(text)),
      ];
    };
    const individual = await run(byKey.actA!.id, 'action');
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const groups = ['workspace', 'methods', 'projects', 'links', 'proposals', 'milestones', 'backup', 'packs', 'meetings', 'documents', 'templates', 'risks', 'finance', 'portfolio', 'imports', 'extensions', 'connectors', 'providers', 'recordings', 'files'];
    const report: Record<string, { method: string; refused: string | null; leaks: string[]; before: number }[]> = {};
    for (const [name, type, own] of [
      ['Tia', 'action', byKey.actA!.id],
      ['Dora', 'decision', byKey.decA!.id],
      ['Rea', 'reunion', byKey.meetA!.id],
    ] as const) {
      await member(app, owner.id, name, [...groups.map(group), readType(type)]);
      for (const o of objects.filter((x) => x.type !== type && x.ref)) await expect(app.call('items.get', { id: o.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
      const seen = await run(own, type);
      report[name] = Object.keys(seen).map((m) => {
        const v = seen[m];
        const refused = v && typeof v === 'object' && 'refused' in v ? (v as { refused: string }).refused : null;
        const target = MEETING_TARGET.has(m) ? byKey.meetA!.id : null;
        return { method: m, refused, leaks: refused ? [] : [...new Set(found(v, type, !!ID_ONLY[m], target))], before: found(individual[m], type, false, target).length };
      });
    }
    if (process.env.POS_SWEEP_REPORT) writeFileSync(process.env.POS_SWEEP_REPORT, JSON.stringify(report, null, 1));
    const rows = Object.entries(report).flatMap(([name, table]) => table.map((r) => ({ name, ...r })));
    // Sonde de départ : en mode individuel, la plupart des réponses portent des objets que chaque compte ne lit pas.
    expect(new Set(rows.filter((r) => r.before > 0).map((r) => r.method)).size).toBeGreaterThan(25);
    // Sixième tour (relecture : plusieurs verdicts « net » venaient d'un refus) : aucune sonde refusée, chacune sur des
    // données (capture de la réunion, exécution d'assistant citée, vue du type du compte).
    // SEC-4A (Q1, D-267) : seules sondes refusées, le détail d'un lot d'import et son compte rendu, pour ces comptes qui
    // ne lisent pas tout le projet — réponse d'un identifiant inconnu (`NOT_FOUND`) ; leur liste
    // des imports est vide (la limite écrite « rapport CSV depuis le détail non filtré » est levée).
    expect(rows.filter((r) => r.refused).map((r) => [r.name, r.method, r.refused])).toEqual(
      ['Tia', 'Dora', 'Rea'].flatMap((name) => [
        [name, 'imports.get', 'NOT_FOUND'],
        [name, 'imports.exportReport', 'NOT_FOUND'],
      ]),
    );
    for (const m of ['imports.get', 'imports.exportReport']) expect([m, found(individual[m], 'action').length > 0]).toEqual([m, true]);
    expect([(individual['recordings.captures'] as unknown[]).length, (individual['providers.runs'] as { warnings: string[] }[])[0]!.warnings.length > 0]).toEqual([1, true]);
    expect(rows.filter((r) => r.leaks.length > 0 && !KNOWN_LIMITS[r.method]).map((r) => [r.name, r.method, r.leaks])).toEqual([]);
    // Les limites écrites fuient encore pour au moins un compte (le jour où elles sont levées, cet essai le dit).
    // Étape 1b : `links.list` d'Alpha ne rend plus que la dépendance de Beta vers la décision d'Alpha, au lecteur des
    // décisions, par l'identifiant seul de l'action de Beta (R-48) — rien d'Alpha que le compte ne lit pas.
    expect(rows.filter((r) => r.method === 'links.list').map((r) => [r.name, r.leaks])).toEqual([
      ['Tia', []],
      ['Dora', [byKey.actB!.id]],
      ['Rea', []],
    ]);
    for (const m of Object.keys(KNOWN_LIMITS)) expect([m, rows.some((r) => r.method === m && r.leaks.length > 0)]).toEqual([m, true]);
    // Lecteur de tout l'espace : mêmes réponses que le mode individuel (hors réponses qui dépendent du compte : motifs
    // d'annulation, actions permises, analyse calculée pour le compte, dernière activité du portefeuille).
    await member(app, owner.id, 'Lou', [ALL]);
    const lou = await run(byKey.actA!.id, 'action');
    for (const m of ['providers.runs', 'risks.register', 'finance.workload', 'finance.budget', 'portfolio.workload', 'portfolio.targets', 'recordings.previewRetention', 'recordings.list', 'connectors.syncs', 'connectors.getSync', 'baselines.compare', 'proposals.list', 'meetings.list', 'meetings.get', 'meetings.preparation', 'documents.list'])
      expect([m, m === 'finance.budget' ? budgetWithoutResourcesCost(lou[m]) : lou[m]]).toEqual([m, m === 'finance.budget' ? budgetWithoutResourcesCost(individual[m]) : individual[m]]);
    // BAO-8 étape 3 (D-268, demande BAO-8-D9, accordée par la coordination) : sans `resources.setRate`, le coût des ressources
    // au budget vaut « non montré (droit) », sans aucun montant (le lecteur reçoit moins, jamais plus).
    expect((lou['finance.budget'] as { outlook: { resources: unknown } }).outlook.resources).toMatchObject({ status: 'hidden', unit: null, total: null, remaining: null, complete: null, valuedActual: { value: null } });
  }, 240_000);
});

/** Le budget sans `outlook.resources` (BAO-8-D9) : le reste de la réponse est comparé entier. */
function budgetWithoutResourcesCost(budget: unknown): unknown {
  const copy = structuredClone(budget) as { outlook?: { resources?: unknown } };
  if (copy.outlook) delete copy.outlook.resources;
  return copy;
}
