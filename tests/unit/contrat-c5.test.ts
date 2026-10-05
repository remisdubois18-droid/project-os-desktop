/**
 * Lot de contrat K-14 et C5 (coordination, 2026-10-02 ; `docs/CONTRACTS.md` §9) — partie C5 : références de fichier
 * capturables (`FileRef`, `FILE_REF_PARAM`, `fileRefsOf`), magasin réservé (`CONTENTS_DIR`), `ModuleContext.files`
 * branché (K-21 : port délégué au magasin de l'espace ouvert), et contrôle statique des déclarations `managedFiles`, `sharedContent`, `stationFileDirs`,
 * `stationEventKinds` de tous les modules (vide aujourd'hui, actif dès qu'un module déclare).
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import {
  FILE_REF_PARAM,
  LOCAL_PATH_PARAM,
  SECRET_PARAM,
  containsBinary,
  fileRefSchema,
  fileRefsOf,
  isFileRef,
  isSafeFileRefName,
  localPathKeys,
  withoutInvisibleChars,
  matchesMethodPattern,
  type FileRef,
} from '../../src/core/contracts/capture';
import { ApiDispatcher } from '../../src/backend/api/dispatcher';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import {
  CONTENTS_DIR,
  CONTENTS_DIR_NAME,
  isReservedFilesEntry,
  isShortNameAlias,
  isUnderContentsDir,
  resolvedFilesSegment,
  workspacePaths,
} from '../../src/backend/workspace/layout';
import { testEnv, type TestEnv } from '../helpers/backend';

const SHA = 'a'.repeat(64);
const REF: FileRef = { sha256: SHA, size: 12, fileName: 'compte-rendu.docx', mediaType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };

describe('C5 : référence de fichier capturable', () => {
  it('FILE_REF_PARAM : `fileRef`, `fileRefs`, `…FileRef`, `…FileRefs` ; jamais un chemin ni un autre nom', () => {
    for (const k of ['fileRef', 'fileRefs', 'attachmentFileRef', 'attachmentFileRefs']) expect(FILE_REF_PARAM.test(k), k).toBe(true);
    for (const k of ['ref', 'file', 'fileReference', 'fileRefPath', 'sourcePath', 'path', 'fileName', 'filerefs', 'myfileRef']) expect(FILE_REF_PARAM.test(k), k).toBe(false);
    // Aucun nom de référence n'est pris pour un chemin local ni pour un secret (règles de premier niveau voisines).
    for (const k of ['fileRef', 'fileRefs', 'attachmentFileRef', 'attachmentFileRefs']) {
      expect(LOCAL_PATH_PARAM.test(k), k).toBe(false);
      expect(SECRET_PARAM.test(k), k).toBe(false);
    }
  });

  it('fileRefSchema : empreinte, taille, nom sans dossier, type facultatif ; objet strict', () => {
    expect(fileRefSchema.safeParse(REF).success).toBe(true);
    expect(fileRefSchema.safeParse({ sha256: SHA, size: 0, fileName: 'vide.txt' }).success).toBe(true);
    const bad: unknown[] = [
      { ...REF, sha256: 'A'.repeat(64) },
      { ...REF, sha256: 'a'.repeat(63) },
      { ...REF, size: -1 },
      { ...REF, size: 1.5 },
      { ...REF, fileName: '' },
      { ...REF, fileName: 'x'.repeat(256) },
      { ...REF, fileName: 'dossier/fichier.txt' },
      { ...REF, fileName: 'dossier\\fichier.txt' },
      { ...REF, fileName: '..' },
      { ...REF, fileName: ' espace.txt' },
      { ...REF, fileName: 'a\u0000b' },
      { ...REF, mediaType: 'pas un type' },
      { ...REF, path: '/tmp/x' },
      '/tmp/fichier.docx',
    ];
    for (const b of bad) expect(fileRefSchema.safeParse(b).success, JSON.stringify(b)).toBe(false);
    expect(isFileRef(REF)).toBe(true);
    expect(isFileRef({ ...REF, size: -1 })).toBe(false);
  });

  it('nom affiché venu d’un autre poste (K14L-6) : portable, sans caractère interdit, de contrôle ni de sens d’écriture', () => {
    for (const n of ['compte-rendu.docx', 'Réunion du 2 octobre (v2).pdf', 'CONSOLE.txt', 'nul-x.txt', '.contents', 'a b.txt', 'été_2026.odt'])
      expect(isSafeFileRefName(n), n).toBe(true);
    const refused = [
      'CON', 'con', 'nul.txt', 'COM1.tar.gz', 'lpt¹', 'conin$', 'aux .txt',
      'a:b.docx', 'x.docx:flux', 'q?.txt', 'a*b', '<x>', 'a|b', '"x"', 'a/b', 'a\\b',
      'fin.', 'fin ', ' debut', '.', '..', '',
      'a\u0001b', 'a\u007fb', 'a\u202eb.exe', 'facture\u202Efdp.exe', 'a\u2066b', 'a\u2069b', 'a\u200eb', 'a\u200fb', 'a\u061cb', 'a\u200bb', 'a\u200db', 'a\u2028b', 'a\u2029b', '\ufeffa',
    ];
    for (const n of refused) expect(isSafeFileRefName(n), JSON.stringify(n)).toBe(false);
    for (const n of refused) expect(fileRefSchema.safeParse({ ...REF, fileName: n }).success, JSON.stringify(n)).toBe(false);
  });

  it('nom affiché (revue MC48-K-4) : points de code ignorables refusés, sélecteurs de variante admis', () => {
    for (const n of ['a\u00adb.txt', 'a\u034fb', 'a\u180eb', 'a\u2060b', 'a\u206ab', 'a\u3164b', 'a\u{1d173}b', 'a\u{e0041}b'])
      expect(isSafeFileRefName(n), JSON.stringify(n)).toBe(false);
    for (const n of ['\u2764\ufe0f.txt', 'Réunion\u{1f44d}.pdf', 'ſoir.txt', 'ＡＢＣ.txt']) expect(isSafeFileRefName(n), JSON.stringify(n)).toBe(true);
  });

  it('nom affiché (revue MC49-C-3) : sélecteur de variante seulement après un pictogramme, un idéogramme ou une lettre mongole', () => {
    // Admis : un seul sélecteur, juste après sa base (emoji, idéogramme et variante idéographique, lettre mongole).
    for (const n of ['\u2764\ufe0f.txt', '\u2764\ufe0e.txt', '\u845b\u{e0100}.pdf', '\u8fbb\ufe00.txt', '\u1820\u180b.txt', '\u1820\u180f.txt'])
      expect(isSafeFileRefName(n), JSON.stringify(n)).toBe(true);
    // Refusés : sélecteur isolé, en tête, après une lettre latine, doublé, ou après un chiffre (pas de base visible).
    for (const n of ['facture\ufe0f.pdf', '\ufe0ffacture.pdf', 'a\ufe0f\ufe0f\ufe0f\ufe0fb.txt', 'facture\u{e0100}.pdf', 'docs\ufe0f', '\u2764\ufe0f\ufe0f.txt', '1\ufe0f.txt', 'a\u180bb.txt'])
      expect(isSafeFileRefName(n), JSON.stringify(n)).toBe(false);
    // Moitiés isolées de paires UTF-16 refusées (revue MC50-CO-1) ; une paire entière reste admise.
    for (const n of ['a\ud800.txt', 'a\udc00.txt', '\ude00\ud83d.txt']) expect(isSafeFileRefName(n), JSON.stringify(n)).toBe(false);
    expect(isSafeFileRefName('\ud83d\ude00.txt')).toBe(true);
    // Jointures refusées, emoji composés compris (revue MC49-C-11, choix réversible).
    for (const n of ['\u{1f468}\u200d\u{1f469}.png', 'mi\u200cxi.txt']) expect(isSafeFileRefName(n), JSON.stringify(n)).toBe(false);
  });

  it('withoutInvisibleChars (revue MC49-C-2) : seule source du nettoyage d\u2019un nom affiché', () => {
    expect(withoutInvisibleChars('coo\u00adpération.pdf')).toBe('coopération.pdf');
    expect(withoutInvisibleChars('a\u034fb\u2060c\u{e0041}.txt')).toBe('abc.txt');
    expect(withoutInvisibleChars('fac\u202eture\u200b.pdf')).toBe('facture.pdf');
    expect(withoutInvisibleChars('facture\ufe0f.pdf')).toBe('facture.pdf');
    expect(withoutInvisibleChars('\u2764\ufe0f\ufe0f.txt')).toBe('\u2764\ufe0f.txt');
    expect(withoutInvisibleChars('\u{1f468}\u200d\u{1f469}.png')).toBe('\u{1f468}\u{1f469}.png');
    // Les caractères visibles interdits sous Windows restent : portableFileName les remplace ensuite.
    expect(withoutInvisibleChars('a<b>:c.txt')).toBe('a<b>:c.txt');
    expect(withoutInvisibleChars('a\ud800b\udc00c.txt')).toBe('abc.txt');
    // Tout nom nettoyé passe le contrat (revue MC51-CO-3 : sans `portableFileName` ici ; la propriété avec lui est tenue
    // par le magasin de K, `displayName`).
    for (const n of ['coo\u00adpération.pdf', '\ufe0fx\u200d.txt', 'a\u180bb', '\u2764\ufe0f\u2764\ufe0f.txt'])
      expect(isSafeFileRefName(withoutInvisibleChars(n)), JSON.stringify(n)).toBe(true);
  });

  it('fileRefsOf : premier niveau seulement, références et listes, valeurs non conformes écartées', () => {
    const other: FileRef = { sha256: 'b'.repeat(64), size: 3, fileName: 'b.pdf' };
    expect(fileRefsOf({ fileRef: REF, attachmentFileRefs: [other, { nope: 1 }], title: 'x' })).toEqual([REF, other]);
    expect(fileRefsOf({ nested: { fileRef: REF }, list: [{ fileRef: REF }] })).toEqual([]);
    expect(fileRefsOf({ fileRef: '/tmp/x.docx', fileRefs: 'x' })).toEqual([]);
    for (const p of [undefined, null, 'x', 3, [REF], [{ fileRef: REF }]]) expect(fileRefsOf(p), String(p)).toEqual([]);
  });

  it('dispatcher réel : une méthode qui porte un FileRef de premier niveau reste capturable ; un chemin local ne l’est pas', () => {
    const d = new ApiDispatcher();
    d.setCapturePolicy({ declaredModules: ['core'], uncaptured: [], external: [] });
    d.register({ 'items.create': () => null }, { module: 'core' });
    const base = { projectId: 'p', typeKey: 'action', title: 'T' };
    expect(containsBinary(REF)).toBe(false);
    expect(localPathKeys({ fileRef: REF, attachmentFileRefs: [REF] })).toEqual([]);
    expect(d.uncapturedReason('items.create', { ...base, fileRef: REF })).toBeNull();
    expect(d.uncapturedReason('items.create', { ...base, attachmentFileRefs: [REF, REF] })).toBeNull();
    // Témoins : la règle des chemins locaux et celle des octets s'appliquent toujours.
    expect(d.uncapturedReason('items.create', { ...base, sourcePath: '/tmp/x.docx' })).toBe('local-path');
    expect(d.uncapturedReason('items.create', { ...base, fileRef: REF, bytes: new Uint8Array([1]) })).toBe('binary');
  });
});

/* ------------------------------------------------------------------ Contrôle statique des contrats d'API */

/** Chemins de toutes les clés des paramètres d'une méthode, en profondeur (`a.b`, `a[].b`, `a{}.b`). */
function deepKeys(schema: unknown, path = '', out: string[] = [], depth = 0): string[] {
  const def = (schema as { _zod?: { def?: Record<string, unknown> } } | undefined)?._zod?.def;
  if (!def || depth > 12) return out;
  const next = (s: unknown, p: string) => deepKeys(s, p, out, depth + 1);
  switch (def.type) {
    case 'object':
      for (const [k, v] of Object.entries((def.shape as Record<string, unknown>) ?? {})) {
        const p = path ? `${path}.${k}` : k;
        out.push(p);
        next(v, p);
      }
      break;
    case 'array':
      next(def.element, `${path}[]`);
      break;
    case 'union':
      for (const o of (def.options as unknown[]) ?? []) next(o, path);
      break;
    case 'record':
      next(def.valueType, `${path}{}`);
      break;
    case 'pipe':
      next(def.in, path);
      break;
    case 'intersection':
      next(def.left, path);
      next(def.right, path);
      break;
    case 'lazy':
      next((def.getter as () => unknown)(), path);
      break;
    default:
      if (def.innerType) next(def.innerType, path);
  }
  return out;
}

/** Schéma d'objet de premier niveau d'une méthode (options et valeurs par défaut retirées). */
function topShape(schema: unknown): Record<string, { safeParse(v: unknown): { success: boolean } }> {
  let s: unknown = schema;
  for (let i = 0; i < 5 && s && !(s as { shape?: unknown }).shape; i++) {
    const x = s as { unwrap?: () => unknown; def?: { innerType?: unknown } };
    s = x.unwrap?.() ?? x.def?.innerType;
  }
  return ((s as { shape?: unknown } | undefined)?.shape as never) ?? {};
}

/** Problèmes de référence de fichier dans les schémas donnés (vide attendu). */
function fileRefIssues(schemas: Record<string, unknown>): string[] {
  const issues: string[] = [];
  for (const [method, schema] of Object.entries(schemas)) {
    for (const [key, sub] of Object.entries(topShape(schema))) {
      if (!FILE_REF_PARAM.test(key)) continue;
      const plural = /s$/.test(key);
      const ok = plural ? sub.safeParse([REF]).success : sub.safeParse(REF).success;
      if (!ok) issues.push(`${method}.${key} : n'accepte pas une référence valable`);
      if (sub.safeParse(plural ? ['/tmp/x'] : '/tmp/x').success) issues.push(`${method}.${key} : accepte un chemin`);
    }
    const keys = deepKeys(schema);
    for (const k of keys) {
      const parts = k.split(/[.[\]{}]+/).filter(Boolean);
      if (parts.length > 1 && FILE_REF_PARAM.test(parts[parts.length - 1]!)) issues.push(`${method}.${k} : référence imbriquée (invisible pour la synchronisation)`);
      // Forme d'une référence (empreinte et nom) ailleurs que sous une clé de premier niveau `FILE_REF_PARAM`.
      if (parts[parts.length - 1] === 'fileName' && keys.includes(k.replace(/fileName$/, 'sha256'))) {
        const owner = k.slice(0, -'.fileName'.length).replace(/\[\]$/, '');
        if (owner.includes('.') || owner.includes('[') || !FILE_REF_PARAM.test(owner)) issues.push(`${method}.${owner} : référence de fichier sous un nom hors règle`);
      }
    }
  }
  return issues;
}

describe('C5 : contrats d’API et références de fichier (garde-fou statique)', () => {
  it('toute clé `FILE_REF_PARAM` de premier niveau emploie fileRefSchema ; aucune référence imbriquée ni sous un autre nom', () => {
    expect(fileRefIssues(API_PARAM_SCHEMAS)).toEqual([]);
    const declared = Object.keys(API_PARAM_SCHEMAS).filter((m) => Object.keys(topShape(API_PARAM_SCHEMAS[m])).some((k) => FILE_REF_PARAM.test(k)));
    console.info(`[C5] méthodes à référence de fichier (${declared.length}) : ${declared.join(', ') || 'aucune'}`);
  });

  it('le garde-fou voit les contrats fautifs (témoins)', async () => {
    const { z } = await import('zod');
    const faulty = {
      'x.imbriquee': z.strictObject({ piece: z.strictObject({ fileRef: fileRefSchema }) }),
      'x.chemin': z.strictObject({ fileRef: z.string() }),
      'x.autreNom': z.strictObject({ attachment: fileRefSchema }),
      'x.liste': z.strictObject({ fileRefs: fileRefSchema }),
      'x.bonne': z.strictObject({ fileRef: fileRefSchema, attachmentFileRefs: z.array(fileRefSchema).max(10) }),
    };
    const issues = fileRefIssues(faulty);
    expect(issues.some((i) => i.startsWith('x.imbriquee.piece.fileRef'))).toBe(true);
    expect(issues).toEqual(expect.arrayContaining([`x.chemin.fileRef : n'accepte pas une référence valable`, 'x.chemin.fileRef : accepte un chemin', `x.autreNom.attachment : référence de fichier sous un nom hors règle`, `x.liste.fileRefs : n'accepte pas une référence valable`]));
    expect(issues.filter((i) => i.startsWith('x.bonne'))).toEqual([]);
  });
});

/* ------------------------------------------------------------------ Magasin réservé de l'espace */

describe('C5 : CONTENTS_DIR, nom réservé', () => {
  it('valeur, nom de premier niveau et chemins sous le magasin, sans la casse', () => {
    expect(CONTENTS_DIR).toBe('files/.contents');
    expect(CONTENTS_DIR_NAME).toBe('.contents');
    for (const n of ['.contents', '.Contents', '.CONTENTS', ' .contents ', '.contents.', '.contents...', '.contents::$DATA', '.contents:flux', '.Contents. . ']) expect(isReservedFilesEntry(n), n).toBe(true);
    for (const n of ['contents', 'recordings', '.content', '.contents2', '', '..', '.', 'x.contents', '.contents_old']) expect(isReservedFilesEntry(n), n).toBe(false);
    // Alias Unicode et noms courts 8.3 (revue MC48-K-4).
    for (const n of ['.contentſ', '.con\u206atents', '.con\u200btents', '.con\u00adtents', '\ufeff.contents', '．ｃｏｎｔｅｎｔｓ', 'CONTEN~1', 'conten~1', 'CO1A2B~1', 'RECORD~1', 'PROGR~12', 'note~1.txt'])
      expect(isReservedFilesEntry(n), JSON.stringify(n)).toBe(true);
    for (const n of ['brouillon~v2', 'a~b', '~1', 'abcdefgh~1', 'PROGRA~12', 'note~1.texte', 'recordingſ']) expect(isReservedFilesEntry(n), JSON.stringify(n)).toBe(false);
    expect(resolvedFilesSegment('recordingſ')).toBe(resolvedFilesSegment('RECORDINGS'));
    expect(resolvedFilesSegment('Rec\u200bordings. ')).toBe('recordings');
    // Repli de casse par les majuscules (revue MC49-C-4) : `ı` vaut `i`, `ẞ` et `ß` valent `ss`.
    expect(resolvedFilesSegment('recordıngs')).toBe('recordings');
    expect(resolvedFilesSegment('ẞ')).toBe('ss');
    expect(resolvedFilesSegment('ß')).toBe('ss');
    expect(resolvedFilesSegment('ｒｅｃｏｒｄｉｎｇｓ\ufe0f')).toBe('recordings');
    for (const n of ['CONTEN~1', 'RECORD~1', 'CO1A2B~1', 'NOTE~12.TXT', 'a~123456']) expect(isShortNameAlias(n), n).toBe(true);
    for (const n of ['note.txt', 'brouillon~v2.txt', '~1', 'abcdefgh~1', 'abcdef~123', 'a~1.toolong', 'a~1.b.c']) expect(isShortNameAlias(n), n).toBe(false);
    for (const p of [
      'files/.contents',
      'files/.contents/ab/' + SHA,
      'files\\.Contents\\x',
      './files//.contents/x',
      // Alias de Windows et chemins non normalisés (K14L-7).
      'files/sous/../.contents/x',
      'files/.contents./x',
      'files./.contents/x',
      'FILES /.contents /x',
      'files/.contents::$DATA/x',
      'files/./sous/./../.contents',
      'files/.../.contents/x',
      // Alias Unicode et noms courts 8.3 (revue MC48-K-4).
      'files/.contentſ/x',
      'files/.con\u206atents/x',
      'files/CONTEN~1/x',
      'FILES\\conten~1',
    ]) expect(isUnderContentsDir(p), p).toBe(true);
    for (const p of [
      'files/contents/x',
      'files/recordings/.contents',
      '.contents/x',
      'files',
      'autre/.contents/x',
      'files/.contents/../recordings/x',
      '../files/.contents/x',
      'files/../../files/.contents/x',
    ]) expect(isUnderContentsDir(p), p).toBe(false);
    expect(workspacePaths('/espace').contents).toBe(join('/espace', 'files', '.contents'));
  });
});

/* ------------------------------------------------------------------ Déclarations de réplication de tous les modules */

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
/** Colonnes qui porteraient un titre ou du texte, refusées dans la table répliquée des partages (K14-12, K14L-5). */
const SHARES_TEXT_COLUMN = /title|text|excerpt|transcript|summary/i;
const SHARES_COLUMNS = ['id', 'project_id', 'kind', 'author_account_id', 'sha256', 'size', 'state', 'state_at', 'state_by_account_id', 'retention_due_at', 'retention_auto'];
const CONTENT_COLUMNS = ['share_id', 'direction', 'account_id', 'project_id', 'kind', 'sha256', 'size', 'content', 'state', 'received_at', 'notice'];
const OUTBOX_COLUMNS = ['id', 'method', 'params', 'created_at', 'account_id', 'account_name'];

/** Colonnes de chaque table créée par les migrations des modules donnés (base en mémoire). */
function columnsByTable(modules: readonly BackendModule[]): Map<string, string[]> {
  const db = new SqliteDb(':memory:');
  try {
    for (const m of modules) for (const migration of m.migrations) migration.up(db);
    const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").map((r) => r.name);
    return new Map(tables.map((t) => [t, db.all<{ name: string }>(`PRAGMA table_info(${t})`).map((c) => c.name)]));
  } finally {
    db.close();
  }
}

/** Problèmes des déclarations C5 et K-14 des modules (vide attendu ; `columns` : colonnes par table). */
function declarationIssues(modules: readonly BackendModule[], columns: Map<string, string[]>): string[] {
  const issues: string[] = [];
  const kinds = new Map<string, string>();
  const missing = (table: string, wanted: readonly string[]) => wanted.filter((c) => !(columns.get(table) ?? []).includes(c));
  for (const m of modules) {
    const r = m.replication;
    if (!r) continue;
    const replicated = new Set(r.replicatedTables ?? []);
    const station = new Set(r.stationTables ?? []);
    for (const d of r.stationFileDirs ?? []) if (isReservedFilesEntry(d)) issues.push(`${m.id} : stationFileDirs déclare le magasin réservé « ${d} »`);
    for (const k of r.stationEventKinds ?? []) {
      if (!/^[a-z][a-z0-9_]*$/.test(k)) issues.push(`${m.id} : genre d'entité mal formé « ${k} »`);
      if (kinds.has(k)) issues.push(`${m.id} : genre d'entité « ${k} » déjà déclaré par ${kinds.get(k)}`);
      kinds.set(k, m.id);
    }
    const managedTables = new Set<string>();
    for (const f of r.managedFiles ?? []) {
      managedTables.add(f.table);
      if (!replicated.has(f.table)) issues.push(`${m.id} : managedFiles « ${f.table} » hors de replicatedTables`);
      const cols = [f.pathColumn, f.sha256Column, f.sizeColumn, ...(f.projectColumn ? [f.projectColumn] : [])];
      for (const c of [f.table, ...cols]) if (!IDENT.test(c)) issues.push(`${m.id} : identifiant mal formé « ${c} »`);
      for (const c of missing(f.table, cols)) issues.push(`${m.id} : colonne « ${c} » absente de « ${f.table} »`);
    }
    const s = r.sharedContent;
    if (!s) continue;
    if (!replicated.has(s.sharesTable)) issues.push(`${m.id} : sharesTable « ${s.sharesTable} » hors de replicatedTables`);
    if (managedTables.has(s.sharesTable)) issues.push(`${m.id} : « ${s.sharesTable} » à la fois sharesTable et managedFiles`);
    for (const t of [s.contentTable, s.outboxTable]) if (!station.has(t)) issues.push(`${m.id} : « ${t} » hors de stationTables`);
    for (const c of columns.get(s.sharesTable) ?? []) if (SHARES_TEXT_COLUMN.test(c)) issues.push(`${m.id} : colonne de texte « ${c} » dans « ${s.sharesTable} »`);
    for (const [t, wanted] of [[s.sharesTable, SHARES_COLUMNS], [s.contentTable, CONTENT_COLUMNS], [s.outboxTable, OUTBOX_COLUMNS]] as const) {
      for (const c of missing(t, wanted)) issues.push(`${m.id} : colonne imposée « ${c} » absente de « ${t} »`);
    }
    const all = [...s.methods.publish, ...s.methods.stop, ...s.methods.purge];
    if (new Set(all).size !== all.length) issues.push(`${m.id} : méthode de partage rangée deux fois`);
    if (!s.methods.publish.length) issues.push(`${m.id} : aucune méthode publish`);
    for (const meth of all) {
      if (!API_PARAM_SCHEMAS[meth]) issues.push(`${m.id} : méthode « ${meth} » absente du contrat d'API`);
      if (matchesMethodPattern(meth, [...(r.uncapturedMethods ?? []), ...(r.externalMethods ?? [])])) issues.push(`${m.id} : méthode « ${meth} » non captée`);
    }
    for (const meth of [...s.methods.stop, ...s.methods.purge]) {
      if (API_PARAM_SCHEMAS[meth] && !('shareId' in topShape(API_PARAM_SCHEMAS[meth]))) issues.push(`${m.id} : « ${meth} » sans paramètre shareId`);
    }
    for (const meth of s.outboxMethods) if (!all.includes(meth)) issues.push(`${m.id} : méthode de file « ${meth} » hors de methods`);
  }
  return issues;
}

describe('C5 : resolvedFilesSegment idempotente (revues MC49-C-4 et C-8)', () => {
  it('pour chaque point de code, seul ou entre deux lettres, une seconde résolution ne change rien', () => {
    const faults: string[] = [];
    for (let cp = 0; cp <= 0x10ffff; cp++) {
      if (cp >= 0xd800 && cp <= 0xdfff) continue;
      for (const s of [String.fromCodePoint(cp), `a${String.fromCodePoint(cp)}b`]) {
        const once = resolvedFilesSegment(s);
        if (resolvedFilesSegment(once) !== once) faults.push(`U+${cp.toString(16).toUpperCase()}`);
      }
      if (faults.length > 20) break;
    }
    expect(faults).toEqual([]);
  }, 60_000);

  it('NFKC après le repli et après le retrait des ignorables (revue MC50-CO-2) : combinant après chaque point de code', () => {
    const faults: string[] = [];
    for (let cp = 0; cp <= 0x2ffff; cp++) {
      if (cp >= 0xd800 && cp <= 0xdfff) continue;
      const c = String.fromCodePoint(cp);
      const once = resolvedFilesSegment(`${c}\u0301`);
      if (resolvedFilesSegment(once) !== once) faults.push(`U+${cp.toString(16).toUpperCase()} (idempotence)`);
      if (resolvedFilesSegment(`${c}\u00ad\u0301`) !== once) faults.push(`U+${cp.toString(16).toUpperCase()} (ignorable)`);
      if (faults.length > 20) break;
    }
    expect(faults).toEqual([]);
  }, 60_000);
});

describe('déclarations C5 et K-14 de tous les modules (garde-fou statique)', () => {
  it('aucune déclaration fautive dans l’assemblage', () => {
    const columns = columnsByTable(BACKEND_MODULES);
    expect(declarationIssues(BACKEND_MODULES, columns)).toEqual([]);
    const declaring = BACKEND_MODULES.filter((m) => m.replication?.sharedContent || m.replication?.managedFiles?.length || m.replication?.stationEventKinds?.length).map((m) => m.id);
    console.info(`[K-14/C5] modules qui déclarent sharedContent, managedFiles ou stationEventKinds : ${declaring.join(', ') || 'aucun'}`);
  });

  it('le garde-fou voit les déclarations fautives (témoins)', () => {
    const columns = new Map<string, string[]>([
      ['parts', [...SHARES_COLUMNS, 'meeting_title', 'transcript_text']],
      ['contenus', CONTENT_COLUMNS],
      ['file_x', ['id', 'method']],
      ['pieces', ['id', 'relative_path', 'sha256']],
    ]);
    const fautif: BackendModule = {
      id: 'fautif',
      migrations: [],
      replication: {
        replicatedTables: ['parts', 'pieces'],
        stationTables: ['contenus'],
        stationFileDirs: ['.Contents'],
        stationEventKinds: ['Recording', 'recording', 'recording'],
        uncapturedMethods: ['recordingShares.stop'],
        managedFiles: [{ table: 'pieces', pathColumn: 'relative_path', sha256Column: 'sha256', sizeColumn: 'size' }, { table: 'parts', pathColumn: 'id', sha256Column: 'sha256', sizeColumn: 'size' }],
        sharedContent: {
          sharesTable: 'parts',
          methods: { publish: ['recordingShares.publish'], stop: ['recordingShares.stop', 'recordingShares.inconnue'], purge: ['recordingShares.publish'] },
          contentTable: 'contenus',
          outboxTable: 'file_x',
          outboxMethods: ['recordingShares.retire'],
        },
      },
    };
    const issues = declarationIssues([fautif], columns);
    for (const expected of [
      'fautif : stationFileDirs déclare le magasin réservé « .Contents »',
      'fautif : genre d\'entité mal formé « Recording »',
      'fautif : genre d\'entité « recording » déjà déclaré par fautif',
      'fautif : colonne « size » absente de « pieces »',
      'fautif : « parts » à la fois sharesTable et managedFiles',
      'fautif : « file_x » hors de stationTables',
      'fautif : colonne imposée « created_at » absente de « file_x »',
      'fautif : méthode de partage rangée deux fois',
      'fautif : méthode « recordingShares.inconnue » absente du contrat d\'API',
      'fautif : méthode « recordingShares.stop » non captée',
      'fautif : « recordingShares.publish » sans paramètre shareId',
      'fautif : méthode de file « recordingShares.retire » hors de methods',
      'fautif : colonne de texte « meeting_title » dans « parts »',
      'fautif : colonne de texte « transcript_text » dans « parts »',
    ]) expect(issues, expected).toContain(expected);
  });
});

/* ------------------------------------------------------------------ ModuleContext.files : branché (K-21) */

let env: TestEnv | null = null;
afterEach(() => {
  env?.cleanup();
  env = null;
});

describe('ModuleContext.files (K-21)', () => {
  it('port délégué unique : magasin de l’espace ouvert au moment de l’appel, WORKSPACE_NOT_OPEN sinon', async () => {
    env = testEnv();
    const contexts = new Map<string, ModuleContext>();
    const modules = BACKEND_MODULES.map((m) =>
      m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m,
    );
    const app = env.makeApp({ modules });
    expect(contexts.size).toBeGreaterThan(10);
    const files = [...contexts.values()][0]!.files;
    for (const [id, ctx] of contexts) expect(ctx.files, id).toBe(files);
    const ref = { sha256: SHA, size: 1, fileName: 'a.txt' };
    expect(() => files.has(ref)).toThrow(expect.objectContaining({ code: 'WORKSPACE_NOT_OPEN' }));
    await expect(files.stage(join(env.workspacesDir, 'absent.txt'))).rejects.toMatchObject({ code: 'WORKSPACE_NOT_OPEN' });

    const a = join(env.workspacesDir, 'a');
    await app.call('workspace.create', { directory: a, name: 'A' });
    mkdirSync(join(env.workspacesDir, 'sources'), { recursive: true });
    const source = join(env.workspacesDir, 'sources', 'plan.txt');
    writeFileSync(source, 'contenu du plan');
    const staged = await files.stage(source);
    expect(staged.fileName).toBe('plan.txt');
    expect(files.has(staged)).toBe(true);
    expect(files.pathOf(staged).startsWith(join(a, 'files', '.contents'))).toBe(true);
    await files.materialize(staged, 'files/documents/plan.txt');
    expect(readFileSync(join(a, 'files', 'documents', 'plan.txt'), 'utf8')).toBe('contenu du plan');

    // Autre espace : autre magasin.
    const b = join(env.workspacesDir, 'b');
    await app.call('workspace.create', { directory: b, name: 'B' });
    expect(files.has(staged)).toBe(false);
    await app.call('workspace.close', {});
    expect(() => files.pathOf(staged)).toThrow(expect.objectContaining({ code: 'WORKSPACE_NOT_OPEN' }));

    // Temporaires d’un arrêt brutal retirés à l’ouverture (revue MC48-K-7), jamais un vrai contenu.
    const tmp = join(a, 'files', '.contents', '.pos-tmp-0123456789abcdef');
    writeFileSync(tmp, 'reste d’un arrêt brutal');
    await app.call('workspace.open', { directory: a });
    expect(existsSync(tmp)).toBe(false);
    expect(files.has(staged)).toBe(true);
    await app.call('workspace.close', {});
  });

  it('un magasin refusé (fichier à la place de files/.contents) n’empêche pas l’ouverture ; le dépôt le refuse', async () => {
    env = testEnv();
    let files: ModuleContext['files'] | null = null;
    const modules = BACKEND_MODULES.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => ((files ??= ctx.files), m.createHandlers!(ctx)) } : m));
    const app = env.makeApp({ modules });
    const a = join(env.workspacesDir, 'a');
    await app.call('workspace.create', { directory: a, name: 'A' });
    await app.call('workspace.close', {});
    rmSync(join(a, 'files', '.contents'), { recursive: true, force: true });
    mkdirSync(join(a, 'files'), { recursive: true });
    writeFileSync(join(a, 'files', '.contents'), 'pas un dossier');
    await app.call('workspace.open', { directory: a });
    expect(app.currentInfo()?.directory).toBe(a);
    const source = join(env.workspacesDir, 'plan.txt');
    writeFileSync(source, 'contenu');
    await expect(files!.stage(source)).rejects.toMatchObject({ code: expect.stringMatching(/^(VALIDATION|INTERNAL)$/) });
    expect(readFileSync(join(a, 'files', '.contents'), 'utf8')).toBe('pas un dossier');
    await app.call('workspace.close', {});
  });
});
