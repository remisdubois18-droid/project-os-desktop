/**
 * Garde-fous statiques des modules :
 * - chaque table est déclarée au plus une fois (voyage, reproduite ou propre au poste) ; celles du noyau le sont toutes ;
 * - aucun paramètre de chemin mal nommé ; aucun chemin ni secret imbriqué (les gardes ne regardent que le premier niveau) ;
 * - aucun module n'atteint directement le dispatcher, le micro ni le contexte d'appel.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import { LOCAL_PATH_PARAM, SECRET_PARAM } from '../../src/core/contracts/capture';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';

function tablesByModule(): Map<string, string[]> {
  const db = new SqliteDb(':memory:');
  const seen = new Set<string>();
  const out = new Map<string, string[]>();
  try {
    for (const m of BACKEND_MODULES) {
      for (const migration of m.migrations) migration.up(db);
      const now = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").map((r) => r.name);
      out.set(
        m.id,
        now.filter((t) => !seen.has(t)),
      );
      for (const t of now) seen.add(t);
    }
  } finally {
    db.close();
  }
  return out;
}

function paramKeys(method: string): string[] {
  let schema: unknown = API_PARAM_SCHEMAS[method];
  for (let i = 0; i < 5 && schema && !(schema as { shape?: unknown }).shape; i++) {
    const s = schema as { unwrap?: () => unknown; def?: { innerType?: unknown } };
    schema = s.unwrap?.() ?? s.def?.innerType;
  }
  const shape = (schema as { shape?: Record<string, unknown> } | undefined)?.shape;
  return shape ? Object.keys(shape) : [];
}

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

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}

describe('déclarations de données et noms de paramètres', () => {
  it('chaque table est déclarée au plus une fois ; toutes les tables du noyau sont déclarées', () => {
    // Tables à lignes **posées** (lot L5, gel L5-0 REP-20261008-1715 §D1/D3) : du schéma de l'espace mais hors des
    // trois listes — jamais rejouées (`replicatedTables`, concordance), jamais reproduites (`reproducedTables`),
    // jamais propres au poste (`stationTables`) ; leur portée déclarée (`tableScopes`) les remet et les retire
    // avec leur ligne parente.
    const POSED = new Set(['link_ends']);
    const tables = tablesByModule();
    const declared = new Map<string, string>();
    const undeclared: string[] = [];
    for (const m of BACKEND_MODULES) {
      const own = new Set(tables.get(m.id) ?? []);
      const lists = [...(m.replication?.replicatedTables ?? []), ...(m.replication?.reproducedTables ?? []), ...(m.replication?.stationTables ?? [])];
      for (const t of lists) {
        expect(declared.has(t), `table « ${t} » déclarée deux fois`).toBe(false);
        expect(own.has(t), `table « ${t} » déclarée par « ${m.id} » sans lui appartenir`).toBe(true);
        declared.set(t, m.id);
      }
      for (const t of own) if (!declared.has(t) && !t.startsWith('_') && !POSED.has(t)) undeclared.push(`${m.id}: ${t}`);
    }
    for (const t of POSED) expect(declared.has(t), `table à lignes posées « ${t} » déclarée dans une liste de réplication`).toBe(false);
    const core = (tables.get('core') ?? []).filter((t) => !t.startsWith('_') && !POSED.has(t));
    expect(core.length).toBeGreaterThan(0);
    for (const t of core) expect(declared.get(t), `table du noyau « ${t} » non déclarée`).toBe('core');
    console.info(`[P3-1] tables non encore déclarées (${undeclared.length}) :\n${undeclared.join('\n')}`);
  });

  it('règle de nommage des chemins du poste', () => {
    const localPath = Object.keys(API_PARAM_SCHEMAS).filter((method) => paramKeys(method).some((k) => LOCAL_PATH_PARAM.test(k)));
    expect(localPath).toContain('imports.execute');
    expect(localPath).toContain('recordings.importAudio');
    expect(localPath).not.toContain('items.create');
    // Aucun paramètre de chemin mal nommé (le motif le verrait) : `file`, `folder`, `dir` seuls sont interdits.
    const suspicious = Object.keys(API_PARAM_SCHEMAS).flatMap((m) => paramKeys(m).filter((k) => /^(file|folder|dir|filename)$/i.test(k)).map((k) => `${m}.${k}`));
    expect(suspicious).toEqual([]);
  });

  it('aucun chemin du poste ni secret imbriqué ; les méthodes à secret connues suivent la règle de nommage', () => {
    const nested: string[] = [];
    const secrets: string[] = [];
    for (const method of Object.keys(API_PARAM_SCHEMAS).sort()) {
      const keys = deepKeys(API_PARAM_SCHEMAS[method]);
      expect(keys.length > 0 || paramKeys(method).length === 0, `${method} : schéma non parcouru`).toBe(true);
      for (const k of keys) {
        const parts = k.split(/[.[\]{}]+/).filter(Boolean);
        const last = parts[parts.length - 1]!;
        if (parts.length > 1 && (LOCAL_PATH_PARAM.test(last) || SECRET_PARAM.test(last))) nested.push(`${method}.${k}`);
      }
      if (paramKeys(method).some((k) => SECRET_PARAM.test(k))) secrets.push(method);
    }
    expect(nested).toEqual([]);
    // Méthodes à secret connues à ce jour (coffre du poste, secrets des connecteurs).
    for (const m of ['vault.unlock', 'connectors.setSecret']) expect(secrets, m).toContain(m);
  });
});

/** Accès interdits à tout module (ports réservés, contexte d'appel ; revue P31-9, levée LP31-8). */
const FORBIDDEN_IN_MODULES: readonly RegExp[] = [
  /\.dispatcher\b/,
  /\[\s*['"`]dispatcher['"`]\s*\]/,
  /\{[^}]*\bdispatcher\b[^}]*\}\s*=/,
  /\.microphone\b/,
  /\[\s*['"`]microphone['"`]\s*\]/,
  /\{[^}]*\bmicrophone\b[^}]*\}\s*=/,
  /\bcaptureHook\b/,
  /\b(runInCall|runOutsideCall|currentCall|currentOperation|runAsServiceOperation)\b/,
  /\b(setCapturePolicy|setOperationEnd|registerHandlers)\b/,
  // Import de valeurs depuis le contexte d'appel (seuls les types sont permis, dans `types.ts`).
  /^import\s+(?!type\b)[^;]*from\s+['"][./]*workspace\/call-context['"]/m,
];

describe('ports réservés : aucun accès direct depuis un module', () => {
  it('aucun module n’utilise app.dispatcher, app.microphone, le contexte d’appel, ni n’installe de crochet sur la session', () => {
    const offenders: string[] = [];
    for (const file of walk(join(__dirname, '../../src/backend/modules'))) {
      const code = readFileSync(file, 'utf8');
      for (const re of FORBIDDEN_IN_MODULES) if (re.test(code)) offenders.push(`${file}: ${re}`);
    }
    expect(offenders).toEqual([]);
  });

  it('la liste réellement appliquée voit les contournements connus (M11 de la revue P31, N22 et P31-9 de la levée)', () => {
    const samples = [
      "ctx.app['dispatcher'].replay(x)",
      'const { dispatcher } = ctx.app;',
      'const { microphone, dispatcher: d } = ctx.app;',
      'import { runInCall } from "../../workspace/call-context";',
      'Object.assign(session, { captureHook: h })',
      "ctx.app.registerHandlers({ 'items.create': h }, { override: true })",
    ];
    for (const code of samples) expect(FORBIDDEN_IN_MODULES.some((re) => re.test(code)), code).toBe(true);
    // Les commentaires qui nomment le dispatcher restent permis.
    expect(FORBIDDEN_IN_MODULES.some((re) => re.test('// Appels imbriqués par le dispatcher (contrôles compris)'))).toBe(false);
  });
});
