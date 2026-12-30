/**
 * Récupération d'un Espace de travail dont la base est abîmée (D-1403) : ce qui se lit encore passe dans un Espace de travail neuf, à côté.
 * L'original n'est ni ouvert ni modifié : une seconde tentative, ou un spécialiste, garde toutes ses chances.
 */
import { lstatSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { isExcludedFromBackup } from '../../../../core/backup/format';
import { SALVAGE_NAMES, type SalvageResult, type SalvagedThing } from '../../../../core/contracts/api/backup';
import type { Actor } from '../../../../core/contracts/entities';
import { PosError } from '../../../../core/contracts/errors';
import { newId } from '../../../../core/domain/ids';
import type { ModuleMigrations } from '../../../db/migrations';
import { PageReader } from '../../../db/page-reader';
import { SqliteDb } from '../../../db/sqlite';
import { copyFileAtomic, writeFileAtomic } from '../../../util/files';
import { refuseInsideDirectory } from '../../../util/paths';
import { requireDataIntegrity } from '../../../workspace/integrity';
import { readRenewKeyFile } from '../../../workspace/key-renewal';
import { plainDatabase, readKeyFile, readPendingKeyFile, resolveWorkspaceKey, sealKeyFile, writeKeyFile, type StationKeyStore, type WorkspaceKeyFile } from '../../../workspace/keys';
import { DB_FILE, FILES_DIR, MANIFEST_FILE, MANIFEST_PARTIAL_FILE, readManifest, WORKSPACE_FORMAT, WORKSPACE_FORMAT_VERSION, workspacePaths, type WorkspaceManifest } from '../../../workspace/layout';
import { openWithRecoverySecret } from '../../../workspace/recovery-file';
import type { RecoverySecret } from '../../../workspace/recovery-key';
import { TABLE_WORDS } from '../../people/everything-labels';
import { publishWorkspace, type PublishWords } from '../archive';
import { runAsync, throwIfAborted, type RunControl } from '../operation';
import { FREE_SPACE_MARGIN_BYTES, freeSpace, roomPhrase } from '../room';
import { fillFrom, type Filled } from './fill';
import { recordSalvage, Repair, type Repaired } from './repair';

const WORDS: PublishWords = {
  marker: 'récupération',
  never: 'Une récupération',
  failed: 'La récupération a échoué',
  leftover: 'Le dossier de préparation de la récupération n’a pas pu être supprimé : il contient une copie de vos données',
};
/** Tables sans libellé dans « Tout ce qui la concerne » : dites par ce qu'elles servent. Rien d'autre à refaire que des réglages. */
const FAMILY_WORDS: readonly (readonly [RegExp, string])[] = [
  [/^events$/, 'Ligne du Journal'],
  [/^links$/, 'Lien entre deux éléments'],
  [/^(meeting|recording)_/, 'Réglage d’une réunion ou d’un enregistrement'],
  [/^(document|template)_/, 'Réglage d’un document ou d’un modèle'],
  [/^portfolio_/, 'Critère ou note du portefeuille'],
  [/^extension/, 'Extension'],
  [/^provider_/, 'Réglage de l’assistant'],
  [/^(board|label)_/, 'Réglage d’un tableau Kanban'],
  [/^(automation|rule|flow)_/, 'Réglage ou passage d’un automatisme'],
  [/^workcal_/, 'Jours de travail'],
  [/^survey_/, 'Réponse à un sondage'],
  [/^(timesheets|myday)_/, 'Réglage du temps passé ou de « Ma journée »'],
  [/^(trash|retention)_/, 'Corbeille et durées de conservation'],
  [/^project_/, 'Dossier d’un projet'],
];
/** Refaites par la récupération, ou par l'application à l'ouverture. */
const REMADE: ReadonlySet<string> = new Set(['event_chain', 'stored_contents', 'ref_counters']);

const NOTHING_LEFT = 'Plus rien ne se lit dans le fichier des données de cet Espace de travail : il ne peut pas être récupéré. Utilisez « Restaurer une sauvegarde… ».';

export interface SalvageInput {
  /** Dossier de l'Espace de travail abîmé. */
  source: string;
  target: string;
  keys: StationKeyStore;
  password?: string | undefined;
  recovery?: RecoverySecret | undefined;
  modules: readonly ModuleMigrations[];
  appVersion: string;
  actor: Actor;
  now: string;
  /** Nom de l'Espace de travail connu de ce poste, si la base ne le donne plus. */
  name: string;
}

const manifestOf = (directory: string): WorkspaceManifest | null => {
  try {
    return readManifest(directory);
  } catch (e) {
    if (PosError.is(e) && e.code === 'WORKSPACE_INVALID') return null;
    throw e;
  }
};

/** Une page au moins s'authentifie avec cette clé. SQLite ne peut pas le dire : il ne lit que la première, peut-être perdue. */
function opensPages(path: string, key: Uint8Array): boolean {
  const reader = new PageReader(path, key);
  try {
    for (let n = 1; n <= reader.pages; n++) if (reader.page(n)) return true;
    return false;
  } finally {
    reader.close();
  }
}

/** Clé qui lit la base, et le fichier de clé à remettre à côté : mêmes voies qu'une ouverture. Rien n'est écrit ni gardé ici. */
function keyFor(input: SalvageInput, dbPath: string, workspaceId: string | null): { key: Uint8Array; file: WorkspaceKeyFile } {
  const { source, keys, now } = input;
  let refusal: unknown = null;
  let file: WorkspaceKeyFile | null = null;
  try {
    file = readKeyFile(source);
  } catch (e) {
    if (!PosError.is(e) || e.code !== 'WORKSPACE_INVALID') throw e;
    refusal = e;
  }
  if (input.recovery) {
    const found = openWithRecoverySecret(source, dbPath, workspaceId ?? file?.recovery?.workspaceId ?? '', input.recovery);
    if (opensPages(dbPath, found.key)) return found;
    throw new PosError('WORKSPACE_INVALID', NOTHING_LEFT, { directory: source, restore: true });
  }
  let opened = false;
  // Un renouvellement de clé ou un chiffrement interrompu : l'autre fichier de clé est peut-être le bon.
  for (const f of [file, readRenewKeyFile(source), readPendingKeyFile(source)]) {
    if (!f) continue;
    try {
      const { key } = resolveWorkspaceKey(f, keys, source, input.password);
      opened = true;
      if (opensPages(dbPath, key)) return { key, file: f };
    } catch (e) {
      refusal ??= e;
    }
  }
  const kept = keys.candidates().find((c) => opensPages(dbPath, c.key));
  if (kept) return { key: kept.key, file: sealKeyFile(kept.key, null, now, kept.keyId) };
  if (opened || refusal === null) throw new PosError('WORKSPACE_INVALID', NOTHING_LEFT, { directory: source, restore: true });
  throw refusal;
}

/** Fichiers de l'Espace de travail, hors sauvegardes automatiques et liens ; un dossier qui ne se lit pas est nommé dans `unread`. */
function filesOf(source: string, unread: string[]): { path: string; rel: string; size: number }[] {
  const out: { path: string; rel: string; size: number }[] = [];
  const walk = (dir: string) => {
    let names: string[];
    try {
      names = readdirSync(dir);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') unread.push(relative(source, dir).split(sep).join('/'));
      return;
    }
    for (const name of names.sort()) {
      const path = join(dir, name);
      const rel = relative(source, path).split(sep).join('/');
      if (isExcludedFromBackup(rel)) continue;
      const st = lstatSync(path, { throwIfNoEntry: false });
      if (st?.isDirectory()) walk(path);
      else if (st?.isFile()) out.push({ path, rel, size: st.size });
    }
  };
  walk(join(source, FILES_DIR));
  return out;
}

const stamp = (path: string): string => {
  const st = statSync(path);
  return `${st.size} ${st.mtimeMs}`;
};

export interface Salvaged extends SalvageResult {
  key: Uint8Array;
}

export async function salvageWorkspace(input: SalvageInput, ctl: RunControl): Promise<Salvaged> {
  const source = resolve(input.source);
  const target = resolve(input.target);
  const dbPath = workspacePaths(source).db;
  const size = statSync(dbPath, { throwIfNoEntry: false })?.size;
  if (size === undefined) readManifest(source); // dit ce qui manque
  if (!size) throw new PosError('WORKSPACE_INVALID', NOTHING_LEFT, { directory: source, restore: true });
  if (plainDatabase(dbPath)) throw new PosError('WORKSPACE_INVALID', 'Les données de cet Espace de travail ne sont pas chiffrées : la récupération ne sait lire qu’un Espace de travail protégé par un mot de passe. Utilisez « Restaurer une sauvegarde… ».', { directory: source, restore: true });
  refuseInsideDirectory(source, target, 'Le dossier de l’Espace de travail récupéré');
  const manifest = manifestOf(source);
  const { key, file } = keyFor(input, dbPath, manifest?.id ?? null);
  const unread: string[] = [];
  const files = filesOf(source, unread);
  const bytes = files.reduce((n, f) => n + f.size, 0);
  const before = stamp(dbPath);

  const { value, leftovers } = await publishWorkspace(target, WORDS, async (staging) => {
    const free = freeSpace(dirname(staging));
    if (free !== null && free < size + bytes + FREE_SPACE_MARGIN_BYTES) throw new PosError('STORAGE', `Espace disque insuffisant pour la récupération : ${roomPhrase(size + bytes, free)}.`, { diskFull: true });
    const tell = (phase: string, doneBytes: number, totalBytes: number) => ctl.onProgress?.({ phase, doneBytes, totalBytes, currentEntry: null });
    const reader = new PageReader(dbPath, key);
    const db = new SqliteDb(join(staging, DB_FILE), { key });
    let result: SalvageResult;
    let identity: { id: string; name: string; createdAt: string; formatVersion: number };
    try {
      await runAsync(steps(reader.scan(), 500, (n) => tell('Lecture des données', (n / reader.pages) * size, size)), ctl);
      if (reader.damaged.size >= reader.pages) throw new PosError('WORKSPACE_INVALID', NOTHING_LEFT, { directory: source, restore: true });
      const filled = await runAsync(steps(fillFrom(reader, db, input.modules, input.appVersion, input.now), 1, (part) => tell('Remise en place des données', part * size, size)), ctl);
      if (stamp(dbPath) !== before) throw new PosError('CONFLICT', 'Cet Espace de travail a changé pendant la récupération : il est sans doute ouvert ailleurs. Fermez-le, puis recommencez.', { directory: source });
      tell('Réparation des liens', 0, 0);
      const repaired = new Repair(db, filled, input.now).run({
        id: manifest?.id ?? file.recovery?.workspaceId ?? newId(),
        createdAt: manifest?.createdAt ?? input.now,
        formatVersion: manifest?.formatVersion ?? WORKSPACE_FORMAT_VERSION,
        name: input.name,
      });
      const meta = Object.fromEntries(db.all<{ key: string; value: string }>("SELECT key, value FROM workspace_meta WHERE key IN ('id', 'name', 'created_at', 'format_version')").map((r) => [r.key, r.value]));
      identity = { id: meta['id']!, name: meta['name']!, createdAt: meta['created_at']!, formatVersion: Number(meta['format_version']) };
      result = resultOf({ target, identity, reader, filled, repaired, db, unread });
      throwIfAborted(ctl);
      recordSalvage(db, { id: newId(), at: input.now, actor: input.actor, workspaceId: identity.id, data: journalData(result) });
      db.exec('PRAGMA foreign_keys = ON');
      const check = db.get<{ quick_check: string }>('PRAGMA quick_check')?.quick_check;
      if (check !== 'ok') throw new Error(check ?? 'contrôle impossible');
      requireDataIntegrity(db, { fullJson: true });
    } finally {
      reader.close();
      db.close();
    }
    let copied = 0;
    let done = 0;
    for (const f of files) {
      throwIfAborted(ctl);
      tell('Copie des fichiers', done, bytes);
      try {
        await copyFileAtomic(f.path, join(staging, ...f.rel.split('/')), { failure: `Le fichier « ${basename(f.rel)} » n’a pas pu être copié.`, readOnly: (statSync(f.path).mode & 0o222) === 0, within: staging, progress: () => throwIfAborted(ctl) });
        copied++;
      } catch (e) {
        // Illisible sur le disque d'origine : nommé, et la suite continue. Tout autre refus (place, droits du dossier choisi) arrête.
        if (ctl.signal?.aborted || !isReadFailure(e, f.path)) throw e;
        unread.push(f.rel);
      }
      done += f.size;
    }
    writeKeyFile(staging, file);
    const written: WorkspaceManifest = { format: WORKSPACE_FORMAT, formatVersion: identity.formatVersion, id: identity.id, createdAt: identity.createdAt };
    writeFileAtomic(join(staging, MANIFEST_PARTIAL_FILE), JSON.stringify(written, null, 2), { failure: `Le fichier « ${MANIFEST_FILE} » n’a pas pu être écrit.` });
    return { ...result, files: { copied, unread } };
  });
  return { ...value, ...(leftovers.length > 0 ? { leftovers } : {}), key };
}

/** Un pas rendu sur `every`, après l'avoir dit : relever chaque page à la main ferait durer la lecture. */
function* steps<R>(work: Generator<number, R>, every: number, tell: (n: number) => void): Generator<void, R> {
  let r = work.next();
  for (let i = 1; !r.done; i++) {
    if (i % every === 0) {
      tell(r.value);
      yield;
    }
    r = work.next();
  }
  return r.value;
}

/** L'échec vient-il de la source ? Relue seule : si elle ne s'ouvre ou ne se lit pas, oui. */
function isReadFailure(e: unknown, path: string): boolean {
  const code = (e as { details?: { code?: unknown } } | null)?.details?.code ?? (e as NodeJS.ErrnoException | null)?.code;
  return code === 'EIO' || (e as NodeJS.ErrnoException | null)?.path === path || lstatSync(path, { throwIfNoEntry: false }) === undefined;
}

function resultOf(x: { target: string; identity: { id: string; name: string }; reader: PageReader; filled: Filled; repaired: Repaired; db: SqliteDb; unread: string[] }): SalvageResult {
  const { filled, repaired, reader, db } = x;
  const named = (all: SalvagedThing[]) => ({ count: all.length, names: all.slice(0, SALVAGE_NAMES) });
  const count = (table: string) => db.get<{ n: number }>(`SELECT count(*) AS n FROM ${table}`)?.n ?? 0;
  // Une nature regroupe plusieurs tables. Projets, fiches et méthodes fournies sont dits à part, ou remis.
  const others = new Map<string, number | null>();
  const add = (table: string, n: number | null) => {
    const label = TABLE_WORDS[table]?.[1] ?? FAMILY_WORDS.find(([names]) => names.test(table))?.[1] ?? 'Autres réglages';
    const known = others.get(label);
    others.set(label, n === null || known === null ? null : (known ?? 0) + n);
  };
  for (const t of filled.tables) {
    if (t.whole || REMADE.has(t.name) || (repaired.team && t.name.startsWith('team_'))) continue;
    if (t.name === 'workspace_meta') others.set('Nom et réglages de l’Espace de travail', null);
    else if (t.expected === null) add(t.name, null);
    else {
      const left = t.name === 'projects' || t.name === 'items' ? (repaired.unknown.get(t.name) ?? 0) : t.name === 'method_versions' ? t.expected - count(t.name) : t.expected - t.read;
      if (left > 0) add(t.name, left);
    }
  }
  for (const [table, n] of repaired.removed) add(table, n);
  return {
    directory: x.target,
    workspace: { id: x.identity.id, name: x.identity.name },
    pages: { total: Math.max(reader.pages, reader.declared), damaged: reader.damaged.size + Math.max(0, reader.declared - reader.pages) },
    summary: { projects: count('projects'), items: count('items') },
    rebuilt: named(repaired.rebuilt),
    lost: named(repaired.lost),
    others: [...others].map(([label, n]) => ({ label, count: n })),
    unplaced: filled.unplaced,
    methods: repaired.methods,
    files: { copied: 0, unread: x.unread },
    filesKeyLost: repaired.filesKeyLost,
    team: repaired.team,
  };
}

function journalData(r: SalvageResult): Record<string, unknown> {
  const parts = [`${r.pages.damaged} morceau${r.pages.damaged > 1 ? 'x' : ''} illisible${r.pages.damaged > 1 ? 's' : ''} sur ${r.pages.total}`];
  if (r.rebuilt.count > 0) parts.push(`refaits d’après l’historique : ${r.rebuilt.count}`);
  parts.push(`projets et fiches perdus : ${r.lost.count}`);
  return {
    summary: `Espace de travail récupéré d’une base abîmée (${parts.join(' ; ')})`,
    pages: r.pages, rebuilt: r.rebuilt, lost: r.lost, others: r.others, unplaced: r.unplaced, methods: r.methods, team: r.team, filesKeyLost: r.filesKeyLost,
  };
}
