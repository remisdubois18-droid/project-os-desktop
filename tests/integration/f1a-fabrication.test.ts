/**
 * F1A étape 2 (UC-42 partiel, UC-03 partiel, UC-37) — sélection et fabrication du fichier du projet sur un espace réel :
 * toutes les lignes du projet et aucune d'un autre, rien de propre au poste, rien de modifié dans l'espace d'origine,
 * refus clairs, écriture atomique, déterminisme, généricité des colonnes. Postes simulés : une application dans le processus.
 */
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { buildProjectFile } from '../../src/backend/modules/projectfile/service';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { PROJECT_FILE_LIMITS } from '../../src/core/contracts/project-file';
import { parseProjectFileBody, parseProjectFileHeader } from '../../src/core/domain/project-file';
import { MAIL_SUBJECT, OLD_CITATION, SPOKEN_TEXT, poste, seedDemenagement, seedExtras, seedTableauLibre, sha, spaceFingerprint, sql, testEnv, type TestEnv } from './f1a-montage';

let env: TestEnv;
afterEach(() => env?.cleanup());

const call = (a: BackendApp, m: string, p?: unknown): Promise<any> => (a.call as (m: string, p?: unknown) => Promise<any>).call(a, m, p);

async function world() {
  env = testEnv();
  const { app, directory } = await poste(env, 'Paul');
  const seed = await seedDemenagement(app, env);
  const extras = await seedExtras(app, seed);
  const board = await seedTableauLibre(app);
  const out = join(env.root, 'sortie');
  mkdirSync(out, { recursive: true });
  return { app, directory, seed, extras, board, out };
}
type World = Awaited<ReturnType<typeof world>>;

const build = (w: World, name = 'demenagement.posprojet', projectId = w.seed.projectId) => call(w.app, 'projectfile.build', { projectId, filePath: join(w.out, name), plain: true });

function readFile(path: string) {
  const bytes = readFileSync(path);
  const eol = bytes.indexOf(10);
  const header = parseProjectFileHeader(bytes.subarray(0, PROJECT_FILE_LIMITS.headerBytes + 1));
  if (!header.ok) throw new Error(`en-tête refusé : ${header.reason}`);
  const bodyBytes = bytes.subarray(eol + 1);
  const body = parseProjectFileBody(JSON.parse(bodyBytes.toString('utf8')));
  if (!body.ok) throw new Error(`corps refusé : ${body.reason}`);
  return { bytes, header: header.header, body: body.body, bodyBytes, text: bytes.toString('utf8') };
}
const rowsOf = (f: ReturnType<typeof readFile>, table: string) => {
  const t = f.body.tables.find((x) => x.name === table);
  if (!t) return null;
  return t.rows.map((r) => Object.fromEntries(t.columns.map((c, i) => [c, r[i]]))) as Record<string, any>[];
};

describe('F1A — fabrication : contenu', () => {
  it('reprend toutes les lignes du projet et aucune de l’autre projet', async () => {
    const w = await world();
    const r = await build(w);
    const f = readFile(r.path);
    const db = w.app.requireSession().db;
    const P = w.seed.projectId;
    const ids = (table: string, where: string, ...args: unknown[]) => db.all<{ id: string }>(`SELECT id FROM ${table} WHERE ${where} ORDER BY id`, ...args).map((x) => x.id);
    expect(rowsOf(f, 'projects')!.map((x) => x.id)).toEqual([P]);
    expect(rowsOf(f, 'items')!.map((x) => x.id).sort()).toEqual(ids('items', 'project_id = ?', P));
    expect(rowsOf(f, 'events')!.length).toBe(db.get<{ n: number }>("SELECT count(*) AS n FROM events WHERE project_id = ? AND action NOT LIKE 'sync.%' AND action NOT LIKE 'backup.%' AND action NOT LIKE 'security.%'", P)!.n);
    for (const t of ['card_comments', 'card_files', 'labels', 'checklist_items', 'board_limits', 'board_display', 'document_versions', 'import_batches', 'import_mappings', 'proposals', 'ref_counters'])
      expect(rowsOf(f, t)!.length, t).toBe(db.get<{ n: number }>(`SELECT count(*) AS n FROM ${t} WHERE project_id = ?`, P)!.n);
    expect(rowsOf(f, 'meeting_agenda')!.length).toBe(1);
    expect(rowsOf(f, 'meeting_participants')!.length).toBe(1);
    // Tout le corps ne cite aucun identifiant de l’autre projet.
    for (const other of [w.seed.otherId, w.seed.items.other]) expect(f.text.includes(other), other).toBe(false);
    expect(r.counts.items).toBe(rowsOf(f, 'items')!.length);
    expect(f.header.project.id).toBe(P);
    expect(f.header.createdBy.name).toBe('Paul');
  });
  it('un lien vers l’autre projet est compté, pas repris ; le lien interne voyage', async () => {
    const w = await world();
    const f = readFile((await build(w)).path);
    expect(rowsOf(f, 'links')!.map((x) => x.id)).toEqual([w.seed.ids.link]);
    expect(f.body.notCarried.links).toBe(1);
  });
  it('ne reprend aucune table propre au poste, aucune extrémité posée, aucun genre d’événement du poste, pas de seq', async () => {
    const w = await world();
    const f = readFile((await build(w)).path);
    const names = f.body.tables.map((t) => t.name);
    for (const t of ['actors', 'recordings', 'recording_transcripts', 'provider_configs', 'document_working_copies', 'meeting_minutes_choice', 'sync_ops', 'link_ends', 'workspace_meta', 'method_versions', 'access_accounts', 'recording_shares']) expect(names, t).not.toContain(t);
    expect(f.body.tables.find((t) => t.name === 'events')!.columns).not.toContain('seq');
    expect(rowsOf(f, 'events')!.some((e) => /^(sync|backup|security)\./.test(e.action))).toBe(false);
    expect(rowsOf(f, 'import_batches')!.every((b) => b.stored_path === null)).toBe(true);
  });
  it('la messagerie du projet et le brouillon à texte parlé sont exclus et comptés', async () => {
    const w = await world();
    const f = readFile((await build(w)).path);
    expect(f.text).not.toContain(MAIL_SUBJECT);
    expect(f.text).not.toContain('imap.exemple.test');
    expect(f.text).not.toContain(SPOKEN_TEXT);
    expect(f.body.tables.map((t) => t.name)).not.toContain('connector_mail_accounts');
    expect(f.body.notCarried.connector_mail_accounts).toBe(1);
    expect(f.body.notCarried.connector_mail_sends).toBe(1);
    expect(f.body.notCarried.meeting_minutes_drafts).toBe(1);
    expect(rowsOf(f, 'meeting_minutes_drafts')!.map((d) => d.meeting_id)).toEqual([w.seed.items.meeting]);
  });
  it('une ancienne citation d’enregistrement n’est jamais transportée, transcription purgée ou non, événements compris', async () => {
    const w = await world();
    const f = readFile((await build(w)).path);
    expect(f.text).not.toContain(OLD_CITATION);
    const p = rowsOf(f, 'proposals')!.find((x) => x.id === w.extras.citedProposalId)!;
    expect(p.source_excerpt).toContain('issue d’un enregistrement non partagé');
    // Les autres propositions gardent leur texte.
    expect(rowsOf(f, 'proposals')!.some((x) => x.id !== w.extras.citedProposalId)).toBe(true);
  });
  it('D-328 : la capacité d’une personne est sur sa fiche, propre au poste : elle ne voyage pas avec le projet', async () => {
    const w = await world();
    const f = readFile((await build(w)).path);
    expect(rowsOf(f, 'finance_capacities') ?? null).toBeNull();
    expect(rowsOf(f, 'resources_capacities') ?? null).toBeNull();
  });
  it('D-328 : un ancien événement de capacité par projet (identifiant « projet:nom ») reste au Journal du poste et ne part pas avec le fichier', async () => {
    const w = await world();
    const pid = w.seed.projectId;
    w.app.requireSession().db.run(
      "INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes, data, correlation_id) VALUES (?, ?, NULL, 'Paul', ?, 'finance_capacity', ?, 'finance.capacity_set', '[]', NULL, NULL)",
      '00000000-0000-4000-8000-0000000000c1', new Date().toISOString(), pid, `${pid}:Claire`,
    );
    const f = readFile((await build(w)).path);
    expect((rowsOf(f, 'events') ?? []).filter((e) => e.entity_kind === 'finance_capacity')).toEqual([]);
  });
  it('la méthode du projet est jointe, et un projet à méthode migrée emporte sa migration', async () => {
    const w = await world();
    const f = readFile((await build(w)).path);
    expect(f.body.method).toMatchObject({ key: 'exemple.demenagement', version: '1.0.0' });
    const m = readFile((await build(w, 'migre.posprojet', w.extras.migratedProjectId)).path);
    expect(rowsOf(m, 'project_migrations')!.length).toBe(1);
    const ph = readFile((await build(w, 'phases.posprojet', w.extras.phasesProjectId)).path);
    expect(rowsOf(ph, 'project_phases')!.length).toBeGreaterThan(0);
    expect(rowsOf(ph, 'milestone_decisions')!.length).toBe(1);
    expect(rowsOf(ph, 'project_baselines')!.length).toBe(1);
  });
  it('un tableau libre emporte ses colonnes et ses cartes placées', async () => {
    const w = await world();
    const f = readFile((await build(w, 'tableau.posprojet', w.board.projectId)).path);
    expect(rowsOf(f, 'board_columns')!.map((c) => c.id)).toEqual([w.board.columnId]);
    expect(rowsOf(f, 'board_placements')!.map((c) => c.item_id)).toEqual([w.board.cardId]);
  });
  it('les éléments supprimés logiquement voyagent, avec leur marque', async () => {
    const w = await world();
    const f = readFile((await build(w)).path);
    const doomed = rowsOf(f, 'items')!.find((i) => i.id === w.seed.items.doomed)!;
    expect(doomed.deleted_at).not.toBeNull();
  });
  it('la tête d’historique est le dernier événement du projet hors événements du poste', async () => {
    const w = await world();
    const r = await build(w);
    const f = readFile(r.path);
    const last = sql<{ id: string; at: string }>(w.app, "SELECT id, at FROM events WHERE project_id = ? AND action NOT LIKE 'sync.%' AND action NOT LIKE 'backup.%' AND action NOT LIKE 'security.%' ORDER BY seq DESC LIMIT 1", w.seed.projectId)[0]!;
    expect(f.header.history.head).toEqual({ eventId: last.id, at: last.at });
    expect(r.head).toEqual({ eventId: last.id, at: last.at });
    expect(f.header.history.events).toBe(rowsOf(f, 'events')!.length);
  });
  it('l’en-tête recoupe le corps : comptages, empreinte, longueur, migrations', async () => {
    const w = await world();
    const f = readFile((await build(w)).path);
    expect(f.header.body.bytes).toBe(f.bodyBytes.length);
    expect(f.header.body.sha256).toBe(sha(f.bodyBytes));
    for (const t of f.body.tables) expect(f.header.counts[t.name], t.name).toBe(t.rows.length);
    expect(f.header.schema.migrations).toEqual(sql<{ id: string }>(w.app, 'SELECT id FROM _migrations ORDER BY rowid').map((x) => x.id));
    expect(f.body.meta.project.name).toBe('Déménagement');
  });
});

describe('F1A — fabrication : l’espace d’origine ne change pas', () => {
  it('aucune table, aucun événement, aucun fichier de l’espace ne change', async () => {
    const w = await world();
    const db = w.app.requireSession().db;
    const files = (d: string): string[] => readdirSync(d, { recursive: true, withFileTypes: false }).map(String).sort();
    const before = { fp: spaceFingerprint(db), events: db.get<{ n: number }>('SELECT count(*) AS n FROM events')!.n, files: files(w.directory) };
    await build(w);
    expect(spaceFingerprint(db)).toBe(before.fp);
    expect(db.get<{ n: number }>('SELECT count(*) AS n FROM events')!.n).toBe(before.events);
    expect(files(w.directory)).toEqual(before.files);
  });
  it('deux fabrications sans changement donnent le même code de contrôle du corps', async () => {
    const w = await world();
    const a = await build(w, 'a.posprojet');
    const b = await build(w, 'b.posprojet');
    expect(a.bodySha256).toBe(b.bodySha256);
    expect(readFileSync(a.path).subarray(readFileSync(a.path).indexOf(10))).toEqual(readFileSync(b.path).subarray(readFileSync(b.path).indexOf(10)));
  });
});

describe('F1A — fabrication : refus', () => {
  const refused = async (p: Promise<unknown>, code: string, text: RegExp) => {
    const e = await p.then(() => null, (x) => x);
    expect(e, 'la fabrication aurait dû être refusée').not.toBeNull();
    expect(e.code).toBe(code);
    expect(e.message).toMatch(text);
    return e;
  };
  it('projet inconnu', async () => {
    const w = await world();
    await refused(call(w.app, 'projectfile.build', { projectId: 'inconnu', filePath: join(w.out, 'x.posprojet'), plain: true }), 'NOT_FOUND', /./);
    expect(existsSync(join(w.out, 'x.posprojet'))).toBe(false);
  });
  it('destination dans le dossier de l’espace, aussi par un lien symbolique', async () => {
    const w = await world();
    await refused(call(w.app, 'projectfile.build', { projectId: w.seed.projectId, filePath: join(w.directory, 'x.posprojet'), plain: true }), 'VALIDATION', /en dehors du dossier de l’espace/);
    const lien = join(w.out, 'lien');
    try {
      symlinkSync(w.directory, lien);
    } catch {
      return; // pas de lien symbolique sur ce système : essai sauté
    }
    await refused(call(w.app, 'projectfile.build', { projectId: w.seed.projectId, filePath: join(lien, 'x.posprojet'), plain: true }), 'VALIDATION', /en dehors du dossier de l’espace/);
    expect(existsSync(join(w.directory, 'x.posprojet'))).toBe(false);
  });
  it('extension autre que .posprojet, nom réservé, flux de Windows, nom de programme', async () => {
    const w = await world();
    for (const name of ['x.json', 'x.posbackup', 'x', 'CON.posprojet', 'nul.posprojet', 'x:flux.posprojet', 'x.exe.posprojet']) {
      const e = await call(w.app, 'projectfile.build', { projectId: w.seed.projectId, filePath: join(w.out, name), plain: true }).then(() => null, (x) => x);
      expect(e?.code, name).toBe('VALIDATION');
    }
    expect(readdirSync(w.out)).toEqual([]);
  });
  it('destination existante : jamais d’écrasement, fichier intact', async () => {
    const w = await world();
    const target = join(w.out, 'deja.posprojet');
    writeFileSync(target, 'ancien contenu');
    await refused(build(w, 'deja.posprojet'), 'CONFLICT', /existe déjà/);
    expect(readFileSync(target, 'utf8')).toBe('ancien contenu');
    expect(readdirSync(w.out)).toEqual(['deja.posprojet']);
  });
  it('`plain` absent ou faux', async () => {
    const w = await world();
    await refused(call(w.app, 'projectfile.build', { projectId: w.seed.projectId, filePath: join(w.out, 'x.posprojet') }), 'VALIDATION', /en clair/);
    await refused(call(w.app, 'projectfile.build', { projectId: w.seed.projectId, filePath: join(w.out, 'x.posprojet'), plain: false }), 'VALIDATION', /en clair/);
    expect(readdirSync(w.out)).toEqual([]);
  });
  it('projet au-delà des bornes (bornes injectées) : phrase qui dit la borne, aucun fichier', async () => {
    const w = await world();
    const s = w.app.requireSession();
    const input = { session: s, modules: w.app.modules, profile: w.app.profile(), projectId: w.seed.projectId, filePath: join(w.out, 'gros.posprojet'), plain: true as const, secrets: new MemorySecretStore() };
    const e = await buildProjectFile(input, { limits: { rowsTotal: 50 } }).then(() => null, (x) => x);
    expect(e.code).toBe('VALIDATION');
    expect(e.message).toMatch(/trop volumineux pour un fichier du projet : \d+ lignes, 50 au plus/);
    expect(e.details.reason).toBe('too_big');
    const e2 = await buildProjectFile(input, { limits: { fileBytes: 1000 } }).then(() => null, (x) => x);
    expect(e2.details.reason).toBe('too_big');
    const e3 = await buildProjectFile(input, { limits: { tables: 3 } }).then(() => null, (x) => x);
    expect(e3.details.reason).toBe('too_big');
    expect(readdirSync(w.out)).toEqual([]);
  });
  it('table non classée liée à un projet : fabrication refusée ; sans lien : ignorée et comptée', async () => {
    const w = await world();
    const db = w.app.requireSession().db;
    db.exec('CREATE TABLE ajout_libre (id TEXT PRIMARY KEY, note TEXT)');
    db.run("INSERT INTO ajout_libre VALUES ('a', 'x')");
    const ok = readFile((await build(w, 'ok.posprojet')).path);
    expect(ok.body.notCarried['unclassified:ajout_libre']).toBe(1);
    db.exec('CREATE TABLE ajout_projet (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id))');
    await refused(build(w, 'ko.posprojet'), 'VALIDATION', /ne sait pas classer la table « ajout_projet » : le fichier n’a pas été fabriqué/);
    expect(existsSync(join(w.out, 'ko.posprojet'))).toBe(false);
  });
  it('valeur entière hors de ±2^53', async () => {
    const w = await world();
    const db = w.app.requireSession().db;
    db.run('UPDATE ref_counters SET next = 9007199254740993 WHERE project_id = ?', w.seed.projectId);
    const e = await build(w, 'grand.posprojet').then(() => null, (x) => x);
    expect(e?.code).toBe('VALIDATION');
    expect(e.message).toMatch(/entière/);
    expect(readdirSync(w.out)).toEqual([]);
  });
});

describe('F1A — fabrication : écriture', () => {
  it('mode 0600, fichier relu entier, aucun temporaire', async () => {
    const w = await world();
    const r = await build(w);
    if (process.platform !== 'win32') expect(statSync(r.path).mode & 0o777).toBe(0o600);
    expect(lstatSync(r.path).isFile()).toBe(true);
    expect(readdirSync(w.out)).toEqual(['demenagement.posprojet']);
    expect(r.size).toBe(statSync(r.path).size);
    readFile(r.path);
  });
  it('un échec avant la publication ne laisse ni temporaire ni fichier partiel', async () => {
    const w = await world();
    const input = { session: w.app.requireSession(), modules: w.app.modules, profile: w.app.profile(), projectId: w.seed.projectId, filePath: join(w.out, 'x.posprojet'), plain: true as const, secrets: new MemorySecretStore() };
    const e = await buildProjectFile(input, { beforePublish: () => { throw new Error('disque plein simulé'); } }).then(() => null, (x) => x);
    expect(e).not.toBeNull();
    expect(readdirSync(w.out)).toEqual([]);
  });
  it('un temporaire de même nom déjà là (fabrication interrompue ou en cours) : refusé, le fichier de l’autre n’est pas supprimé', async () => {
    const w = await world();
    const temp = join(w.out, 'x.posprojet.project-os-tmp');
    writeFileSync(temp, 'en cours chez quelqu’un d’autre');
    const e = await build(w, 'x.posprojet').then(() => null, (y) => y);
    expect(e).toMatchObject({ code: 'CONFLICT' });
    expect(e.message).toMatch(/déjà en cours ou a été interrompue/);
    expect(readFileSync(temp, 'utf8')).toBe('en cours chez quelqu’un d’autre');
    expect(existsSync(join(w.out, 'x.posprojet'))).toBe(false);
  });
  it('rend le résultat attendu : chemin, taille, code de contrôle, comptages, tête, avertissements, nom proposé', async () => {
    const w = await world();
    const r = await build(w);
    expect(r).toMatchObject({ path: join(w.out, 'demenagement.posprojet') });
    expect(r.bodySha256).toMatch(/^[0-9a-f]{64}$/);
    expect(r.suggestedName).toMatch(/^\d{8}-Déménagement-[0-9a-f]{8}\.posprojet$/);
    expect(Array.isArray(r.warnings)).toBe(true);
  });
});

describe('F1A — fabrication : généricité des colonnes', () => {
  it('une colonne ajoutée à `items` voyage sans changer une ligne de code', async () => {
    const w = await world();
    const db = w.app.requireSession().db;
    db.exec('ALTER TABLE items ADD COLUMN done_at TEXT');
    db.run("UPDATE items SET done_at = '2026-10-29T10:00:00.000Z' WHERE id = ?", w.seed.items.a1);
    const f = readFile((await build(w)).path);
    const items = rowsOf(f, 'items')!;
    expect(items.find((i) => i.id === w.seed.items.a1)!.done_at).toBe('2026-10-29T10:00:00.000Z');
    expect(items.find((i) => i.id === w.seed.items.a2)!.done_at).toBeNull();
  });
});

describe('F1A — documents et pièces : inventoriés, signalés, jamais joints', () => {
  it('l’inventaire dit où sont les fichiers et l’avertissement compte ceux qui ne sont que sur ce poste', async () => {
    const w = await world();
    const r = await build(w);
    const f = readFile(r.path);
    const tables = new Set(f.body.files.map((x) => x.table));
    expect([...tables].sort()).toEqual(['card_files', 'document_versions']);
    expect(f.body.files.every((x) => x.location === 'workspace' && x.presentAtOrigin === 'found')).toBe(true);
    expect(f.body.files.find((x) => x.table === 'card_files')!.itemRef).toMatch(/^A-/);
    // F2 (constat 9) : les documents (conseil réalisable) et les pièces (aucun conseil) ont chacun leur phrase.
    expect(r.warnings.join(' ')).toMatch(/2 documents ne sont que sur ce poste/);
    expect(r.warnings.join(' ')).toMatch(/1 pièce jointe reste sur ce poste/);
    // Aucun octet de fichier n’est dans le fichier du projet.
    expect(f.text).not.toContain('Plan version un');
    expect(f.text).not.toContain('cartons, scotch');
  });
});

describe('F1A — mesure du gros projet', () => {
  it('5 000 éléments et 60 000 événements : taille, temps, bornes tenues', async () => {
    env = testEnv();
    const { app } = await poste(env, 'Paul');
    const call2 = (m: string, p?: unknown) => call(app, m, p);
    const project = await call2('projects.create', { name: 'Gros', methodKey: 'exemple.demenagement' });
    const db = app.requireSession().db;
    const now = '2026-10-20T10:00:00.000Z';
    const typeKey = 'action';
    db.exec('BEGIN');
    const ins = db.get<{ n: number }>('SELECT count(*) AS n FROM items')!.n;
    void ins;
    for (let i = 0; i < 5000; i++) {
      const id = `01a00000-0000-7000-8000-${String(i).padStart(12, '0')}`;
      db.run(`INSERT INTO items (id, project_id, type_key, ref, seq, title, state, fields, origin, created_at, created_by, updated_at, updated_by, rev) VALUES (?, ?, ?, ?, ?, ?, 'a_faire', '{"responsable":"Paul","description":"${'texte '.repeat(20)}"}', '{"kind":"manual"}', ?, 'Paul', ?, 'Paul', 1)`, id, project.id, typeKey, `A-${i + 1000}`, i + 1000, `Élément ${i}`, now, now);
    }
    for (let i = 0; i < 60_000; i++) {
      db.run(`INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes, data, correlation_id) VALUES (?, ?, 'u', 'Paul', ?, 'item', ?, 'item.updated', '[{"field":"title","before":"a","after":"b"}]', NULL, NULL)`, `01a10000-0000-7000-8000-${String(i).padStart(12, '0')}`, now, project.id, `01a00000-0000-7000-8000-${String(i % 5000).padStart(12, '0')}`);
    }
    db.exec('COMMIT');
    const out = join(env.root, 'gros.posprojet');
    const t0 = Date.now();
    const rss0 = process.memoryUsage().rss;
    const r = await call2('projectfile.build', { projectId: project.id, filePath: out, plain: true });
    const ms = Date.now() - t0;
    console.info(`MESURE F1A : ${r.size} octets, ${ms} ms, rss +${Math.round((process.memoryUsage().rss - rss0) / 1e6)} Mo, ${JSON.stringify(r.counts)}`);
    expect(r.size).toBeLessThan(PROJECT_FILE_LIMITS.fileBytes);
    expect(ms).toBeLessThan(60_000);
    readFile(out);
  }, 120_000);
});
