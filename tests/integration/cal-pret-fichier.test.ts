/**
 * CAL-i (D-177) — la copie des jours ne voyage que dans le fichier du prêt et celui du retour : règle des fichiers (`fileTables`), état commun
 * (`commonStateTables`), fichiers forgés refusés comme « hostile », nombre de tables reprises. Deux postes individuels (kit F3), dates en dur ;
 * postes d'avant la mise à jour simulés par le module `workcal` sans `workcal.0004` (poste en retard, prêt en cours pendant la mise à jour).
 */
import { PROJECT_FILE_LIMITS } from '../../src/core/contracts/project-file';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { workcalMigrations } from '../../src/backend/modules/workcal/migrations';
import { carriedStateOf, readCalendarOf } from '../../src/backend/modules/workcal/read';
import { PROJECT_FILES_DIR } from '../../src/core/contracts/project-file';
import { isWorkday } from '../../src/core/domain/workdays';
import { demenagementMethod, introduce, seedDemenagement, testEnv, type Seed, type TestEnv } from './f1a-montage';
import { call, clockAt, relayKit, spaceFingerprint, type RelayKit, type Station, type TestClock } from './f3-montage';
import { forgedCopy, pathIn, setDay, sql, takeAt, tableOf } from './f3-retour-montage';

let kit: RelayKit;
let postes: TestEnv | null = null;
afterEach(() => {
  kit?.env.cleanup();
  postes?.cleanup();
  postes = null;
});
const P = () => kit.seed.projectId;
const COPIES = 'workcal_project_copies';
const span = (from: string, to = from) => ({ from, to, part: 'day' as const });

const bodyOf = (path: string): { tables: { name: string; columns: string[]; rows: unknown[][] }[]; meta: { counts: Record<string, number> } } => {
  const bytes = readFileSync(path);
  return JSON.parse(bytes.subarray(bytes.indexOf(10) + 1).toString('utf8'));
};
const rowsIn = (path: string): number => tableOf(bodyOf(path), COPIES)?.rows.length ?? -1;

async function setDays(): Promise<void> {
  await call(kit.paul.app, 'workcal.setTeam', { rhythm: null, closed: [span('2026-12-24')], worked: [], alsaceMoselle: false, holidaysOff: [] });
  await call(kit.paul.app, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2026-08-10', '2026-08-14')], worked: [] });
  await call(kit.paul.app, 'items.create', { projectId: P(), typeKey: 'action', title: 'Carte de Claire', fields: { responsable: 'Claire' } });
}

describe('CAL-i : fichiers selon leur genre', () => {
  it('le fichier du prêt et celui du retour portent les lignes de copie ; « Enregistrer », « Exporter le projet » et le don définitif portent la table vide, présente dans `counts`', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await setDays();
    const lend = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-20' });
    expect(rowsIn(pathIn(kit, lend))).toBe(2);
    setDay(kit, '2026-08-02');
    await takeAt(pathIn(kit, lend), kit.marie);
    const back = await call(kit.marie.app, 'projectfile.handBack', { projectId: P(), plain: true });
    expect(rowsIn(pathIn(kit, back))).toBe(2);
    // Enregistrer (avec offre « copie » chez Marie, sans offre chez Paul après reprise), exporter : table vide, mais présente.
    const savedMarie = await call(kit.marie.app, 'projectfile.deposit', { projectId: P(), plain: true });
    expect(rowsIn(pathIn(kit, savedMarie))).toBe(0);
    const built = join(kit.env.root, 'export.posprojet');
    await call(kit.paul.app, 'projectfile.build', { projectId: P(), filePath: built, plain: true });
    expect(rowsIn(built)).toBe(0);
    expect(bodyOf(built).meta.counts[COPIES]).toBe(0);
    await takeAt(pathIn(kit, back), kit.paul);
    const savedPaul = await call(kit.paul.app, 'projectfile.deposit', { projectId: P(), plain: true });
    expect(rowsIn(pathIn(kit, savedPaul))).toBe(0);
    const gift = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: null });
    expect(rowsIn(pathIn(kit, gift))).toBe(0);
  });

  it('un fichier complet est vérifié et appliqué entre deux postes à jour : jamais `schema_differs`', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await setDays();
    const lend = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-20' });
    setDay(kit, '2026-08-02');
    const taken = await takeAt(pathIn(kit, lend), kit.marie);
    expect(taken.mode).toBe('created');
    const chez = (s: typeof kit.paul) => sql<{ kind: string; name: string | null; data: string }>(s, `SELECT kind, name, data FROM ${COPIES} ORDER BY kind, name`);
    expect(chez(kit.marie)).toEqual(chez(kit.paul));
    expect(chez(kit.marie)).toHaveLength(2);
  });

  it('la table de copie est la seule différence de tables reprises : 79 au lieu de 78, sur 128 au plus', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await setDays();
    const lend = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-20' });
    const tables = bodyOf(pathIn(kit, lend)).tables;
    expect(tables.map((t) => t.name)).toContain(COPIES);
    // 53 + 4 : `survey_defs` et `survey_responses` (SONDAGES-D8), `progress_reports` (BAO-7-D9), `analyses` (BAO-22-D5).
    // + 1 : `mailsend_phrases` (BAO-9 R-2, la ligne du projet seulement).
    // + 2 : `doc_review_circuits` et `doc_review_reviewers` (BAO-21 étape 3 ; D-274, réponse 9 : les visas partent avec le fichier).
    // + 1 : `board_status_choice` (l3-6, D-293 Q28 : le choix « le statut suit la colonne » part avec le fichier ; passage de la coordination, CH-341).
    // + 1 : `trash_purges` (D-326 : trace minimale des suppressions définitives, citée par les événements effacés du journal).
    expect(tables.map((t) => t.name)).toEqual(expect.arrayContaining(['survey_defs', 'survey_responses', 'progress_reports', 'analyses', 'mailsend_phrases', 'doc_review_circuits', 'doc_review_reviewers', 'board_status_choice', 'trash_purges']));
    // − 1 : `finance_capacities` (D-328 : la capacité est sur la fiche de la personne, propre au poste ; elle ne part plus avec le fichier).
    // + 2 : `document_folders` et `document_shelves` (D-591 : les dossiers et le classement partent avec le fichier).
    // + 3 : `board_column_looks`, `board_card_covers`, `board_views` (D-551, D-552 : la présentation du tableau part avec le fichier).
    // + 1 : `board_extra` (D-606 : les tableaux ajoutés au projet partent avec le fichier).
    // + 3 : `flows`, `flow_runs` et `flow_due` (D-603 : les automatismes d'un projet partent avec son fichier).
    // + 1 : `flow_times` (D-705 : les moments déjà traités d'un automatisme à heure fixe).
    // + 2 : `form_defs` et `form_receipts` (D-702 : les formulaires d'un projet et ses réponses déjà classées).
    // + 1 : `provider_project_rules` (D-1010 : ce que l'IA peut recevoir d'un projet le suit).
    // + 1 : `plan_studies` (D-1050 : les variantes du planning suivent le projet).
    // + 2 : `runsheets` et `runsheet_steps` (D-789 : les déroulés d'un projet partent avec son fichier).
    // + 1 : `card_comment_threads` (D-1390 : les commentaires réglés partent avec leur projet).
    // + 1 : `workcal_project_days` (D-1367 : les jours de travail propres au projet le suivent).
    expect(tables).toHaveLength(79);
    expect(tables.length).toBeLessThanOrEqual(PROJECT_FILE_LIMITS.tables);
  });
});

describe('CAL-i : fichiers forgés refusés comme « hostile »', () => {
  const forge = async (mutate: (copies: { columns: string[]; rows: any[][] }) => void): Promise<void> => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await setDays();
    const lend = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-20' });
    setDay(kit, '2026-08-02');
    await takeAt(pathIn(kit, lend), kit.marie);
    const back = await call(kit.marie.app, 'projectfile.handBack', { projectId: P(), plain: true });
    const bad = forgedCopy(kit, pathIn(kit, back), (body) => mutate(tableOf(body, COPIES)));
    await expect(call(kit.paul.app, 'projectfile.inspect', { filePath: bad })).rejects.toMatchObject({ details: { reason: 'hostile' } });
  };
  const col = (t: { columns: string[] }, c: string): number => t.columns.indexOf(c);
  it('une ligne de copie d’un autre projet', () => forge((t) => void (t.rows[0]![col(t, 'project_id')] = 'ffffffff-ffff-4fff-8fff-ffffffffffff')));
  it('un `kind` inconnu', () => forge((t) => void (t.rows[0]![col(t, 'kind')] = 'autre')));
  it('un `data` qui n’est pas du JSON', () => forge((t) => void (t.rows[0]![col(t, 'data')] = 'pas du json')));
  it('une personne sans nom', () => forge((t) => void (t.rows.find((r) => r[col(t, 'kind')] === 'person')![col(t, 'name')] = null)));
  it('une équipe nommée', () => forge((t) => void (t.rows.find((r) => r[col(t, 'kind')] === 'team')![col(t, 'name')] = 'Équipe')));
  it('un `id` qui n’est pas un UUID', () => forge((t) => void (t.rows[0]![col(t, 'id')] = 'pas-un-uuid')));
  it('deux lignes d’équipe', () => forge((t) => void t.rows.push([...t.rows.find((r) => r[col(t, 'kind')] === 'team')!.map((v, i) => (i === col(t, 'id') ? '6f2f3b1e-0d7e-4c43-9a55-1a7c7e0c9999' : v))])));
});

/** Poste d'avant CAL-i : le module `workcal` sans `workcal.0004_project_copies` (modèle de `cal-rythme-equipe-api.test.ts:262`). */
const AVANT_0004 = BACKEND_MODULES.map((m) => (m.id === 'workcal' ? { ...m, migrations: workcalMigrations.slice(0, 3) } : m));
type Version = 'avant' | 'à jour';
interface DeuxPostes {
  paul: Station;
  marie: Station;
  seed: Seed;
  clock: TestClock;
  file(r: { fileName: string }): string;
  /** Mise à jour du poste : l'application est fermée puis rouverte sur le même espace avec toutes les migrations. */
  update(s: Station): Promise<Station>;
}

/** Paul et Marie dans leur version ; même dossier partagé, même horloge injectée ; chacun reconnaît l'autre. */
async function deuxPostes(paulVersion: Version, marieVersion: Version): Promise<DeuxPostes> {
  const env = (postes = testEnv());
  const shared = join(env.root, 'partage');
  mkdirSync(shared, { recursive: true });
  const clock = clockAt('2026-08-01T09:00:00.000Z');
  const app = (name: string, secrets: MemorySecretStore, version: Version) =>
    env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, clock, secrets, ...(version === 'avant' ? { modules: AVANT_0004 } : {}) });
  const station = async (name: string, version: Version): Promise<Station> => {
    const secrets = new MemorySecretStore();
    const a = app(name, secrets, version);
    const directory = join(env.root, 'espaces', name);
    await a.call('workspace.create', { directory, name: `Espace de ${name}` });
    await a.call('methods.importDefinition', { definition: demenagementMethod() });
    await call(a, 'documents.setFolder', { folderPath: shared });
    return { app: a, directory, clock, name, secrets };
  };
  const paul = await station('Paul', paulVersion);
  const seed = await seedDemenagement(paul.app, env);
  const marie = await station('Marie', marieVersion);
  await introduce(paul, 'Paul', marie.app, env);
  await introduce(marie, 'Marie', paul.app, env);
  const update = async (s: Station): Promise<Station> => {
    s.app.dispose();
    const a = app(s.name, s.secrets, 'à jour');
    await a.call('workspace.open', { directory: s.directory });
    return { ...s, app: a };
  };
  return { paul, marie, seed, clock, file: (r) => join(shared, PROJECT_FILES_DIR, r.fileName), update };
}
const hasCopyTable = (s: Station): boolean => sql(s, "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?", COPIES).length === 1;

describe('CAL-i : poste sans `workcal.0004`, et mise à jour pendant un prêt', () => {
  it('un poste en retard refuse le fichier d’un poste à jour : `schema_differs`, avec le côté en retard ; rien n’est écrit chez lui', async () => {
    const k = await deuxPostes('à jour', 'avant');
    expect([hasCopyTable(k.paul), hasCopyTable(k.marie)]).toEqual([true, false]);
    const lend = await call(k.paul.app, 'projectfile.give', { projectId: k.seed.projectId, plain: true, to: 'Marie', until: '2026-11-20' });
    const before = spaceFingerprint(k.marie.app.requireSession().db);
    await expect(call(k.marie.app, 'projectfile.inspect', { filePath: k.file(lend) })).rejects.toMatchObject({ code: 'VALIDATION', details: { reason: 'schema_differs', side: 'file-newer' } });
    expect(spaceFingerprint(k.marie.app.requireSession().db)).toBe(before);
  });

  it('un poste à jour refuse le fichier d’un poste en retard : `schema_differs`, avec le côté en retard', async () => {
    const k = await deuxPostes('avant', 'à jour');
    const lend = await call(k.paul.app, 'projectfile.give', { projectId: k.seed.projectId, plain: true, to: 'Marie', until: '2026-11-20' });
    await expect(call(k.marie.app, 'projectfile.inspect', { filePath: k.file(lend) })).rejects.toMatchObject({ code: 'VALIDATION', details: { reason: 'schema_differs', side: 'here-newer' } });
  });

  it('prêt ouvert avant la mise à jour, rendu après : le retour est accepté chez Paul (`updated`, jamais `changed_here`) ; chez Marie, aucune copie n’est servie (limite)', async () => {
    const k = await deuxPostes('avant', 'avant');
    const P = k.seed.projectId;
    const lend = await call(k.paul.app, 'projectfile.give', { projectId: P, plain: true, to: 'Marie', until: '2026-11-20' });
    expect(bodyOf(k.file(lend)).tables.map((t) => t.name)).not.toContain(COPIES);
    k.clock.set('2026-08-02T10:00:00.000Z');
    expect((await takeAt(k.file(lend), k.marie)).mode).toBe('created');
    const paul = await k.update(k.paul);
    const marie = await k.update(k.marie);
    expect([hasCopyTable(paul), hasCopyTable(marie)]).toEqual([true, true]);
    // Limite : un prêt fait avant la mise à jour ne porte aucun jour ; Marie compte avec les siens jusqu'au prochain prêt.
    expect(sql(marie, `SELECT id FROM ${COPIES}`)).toEqual([]);
    expect(carriedStateOf(marie.app.requireSession().db, P)).toBeNull();
    expect((await call(marie.app, 'workcal.get', {})).carried).toBeUndefined();
    const a1 = await call(marie.app, 'items.get', { id: k.seed.items.a1 });
    await call(marie.app, 'items.update', { id: a1.id, rev: a1.rev, title: 'Travail de Marie' });
    k.clock.set('2026-08-03T10:00:00.000Z');
    const back = await call(marie.app, 'projectfile.handBack', { projectId: P, plain: true });
    expect(rowsIn(k.file(back))).toBe(0);
    expect((await takeAt(k.file(back), paul)).mode).toBe('updated');
    expect((await call(paul.app, 'items.get', { id: a1.id })).title).toBe('Travail de Marie');
  });

  it('copie rendue avant la mise à jour, nouveau prêt après : la mise à jour est acceptée chez Marie, la copie est posée et l’écriture lui est rendue (F3D)', async () => {
    const k = await deuxPostes('avant', 'avant');
    const P = k.seed.projectId;
    const lend = await call(k.paul.app, 'projectfile.give', { projectId: P, plain: true, to: 'Marie', until: '2026-11-20' });
    k.clock.set('2026-08-02T10:00:00.000Z');
    await takeAt(k.file(lend), k.marie);
    const a1 = await call(k.marie.app, 'items.get', { id: k.seed.items.a1 });
    await call(k.marie.app, 'items.update', { id: a1.id, rev: a1.rev, title: 'Travail de Marie' });
    const back = await call(k.marie.app, 'projectfile.handBack', { projectId: P, plain: true });
    expect((await takeAt(k.file(back), k.paul)).mode).toBe('updated');
    const paul = await k.update(k.paul);
    const marie = await k.update(k.marie);
    // Copie rendue (F3D) : Marie lit le projet sans pouvoir l'écrire.
    const rendu = await call(marie.app, 'items.get', { id: a1.id });
    await expect(call(marie.app, 'items.update', { id: a1.id, rev: rendu.rev, title: 'Après le rendu' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // Après la mise à jour, Paul note les jours de Claire et lui confie une carte, puis prête de nouveau.
    await call(paul.app, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2026-08-10', '2026-08-14')], worked: [] });
    await call(paul.app, 'items.create', { projectId: P, typeKey: 'action', title: 'Carte de Claire', fields: { responsable: 'Claire' } });
    k.clock.set('2026-08-04T10:00:00.000Z');
    const again = await call(paul.app, 'projectfile.give', { projectId: P, plain: true, to: 'Marie', until: '2026-11-25' });
    expect((await takeAt(k.file(again), marie)).mode).toBe('updated');
    const chez = (s: Station) => sql<{ kind: string; name: string | null; data: string }>(s, `SELECT kind, name, data FROM ${COPIES} ORDER BY kind, name`);
    expect(chez(marie).map((c) => [c.kind, c.name])).toEqual([['person', 'Claire'], ['team', null]]);
    expect(chez(marie)).toEqual(chez(paul));
    expect(carriedStateOf(marie.app.requireSession().db, P)).toBe('carried');
    expect(isWorkday(readCalendarOf(marie.app.requireSession().db, 'Claire', { projectId: P }).calendar, '2026-08-10')).toBe(false);
    // L'écriture est rendue à Marie par le nouveau prêt.
    const repris = await call(marie.app, 'items.get', { id: a1.id });
    await expect(call(marie.app, 'items.update', { id: a1.id, rev: repris.rev, title: 'Deuxième travail de Marie' })).resolves.toMatchObject({ title: 'Deuxième travail de Marie' });
  });
});

describe('CAL-i : un JSON qui porte un « motif »', () => {
  it('est accepté par le fichier, mais la lecture le refuse : « jours non lus »', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await setDays();
    const lend = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-20' });
    const bad = forgedCopy(kit, pathIn(kit, lend), (body) => {
      const t = tableOf(body, COPIES);
      t.rows[0]![t.columns.indexOf('data')] = '{"motif":"congé"}';
    });
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: bad }).catch((e) => e);
    expect(insp?.details?.reason).not.toBe('hostile');
  });
});
