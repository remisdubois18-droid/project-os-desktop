/**
 * Pré-câblage P3-1 (D3-2) : déclarations de réplication des modules et garde-fous statiques.
 * - Chaque table créée par les migrations d'un module est déclarée au plus une fois (répliquée, reproduite par le rejeu
 *   ou propre au poste) ;
 *   toutes les tables du noyau sont déclarées. Les tables non encore déclarées des autres modules sont listées pour
 *   information (chaque responsable les déclare avant que ses méthodes soient rejouées) ; le test n'échoue pas pour elles.
 * - Les méthodes jamais captées par règle commune sont listées pour information ; aucun paramètre de chemin local ni de
 *   secret n'est imbriqué (les règles ne regardent que le premier niveau, revue P31-16) ; toute méthode qui porte un
 *   secret est non capturable, paramètres retenus (revue P31-1).
 * - Aucun module n'atteint directement le dispatcher, le micro, le crochet de capture, la décision des écritures ni le
 *   contexte d'appel : ces accès passent par les ports réservés du contexte (`ctx.capture`, `ctx.writes`, `ctx.media`) et
 *   par `session.callInfo()` / `session.outsideOperation()` (revue P31-9 : frontière organisationnelle, vérifiée ici).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import {
  LOCAL_PATH_PARAM,
  PARAMS_WITHHELD,
  SECRET_METHOD_PATTERNS,
  SECRET_PARAM,
  STATION_METHOD_PATTERNS,
  REPLAY_ONLY_METHODS,
  matchesMethodPattern,
} from '../../src/core/contracts/capture';
import { ApiDispatcher } from '../../src/backend/api/dispatcher';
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

describe('déclarations de réplication (P3-1)', () => {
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

  it('méthodes jamais captées par règle commune (information) et règle de nommage des chemins locaux', () => {
    const station: string[] = [];
    const localPath: string[] = [];
    for (const method of Object.keys(API_PARAM_SCHEMAS).sort()) {
      if (matchesMethodPattern(method, STATION_METHOD_PATTERNS)) station.push(method);
      else if (paramKeys(method).some((k) => LOCAL_PATH_PARAM.test(k))) localPath.push(method);
    }
    expect(localPath).toContain('imports.execute');
    expect(localPath).toContain('recordings.importAudio');
    expect(localPath).not.toContain('items.create');
    // Aucun paramètre de chemin mal nommé (le motif le verrait) : `file`, `folder`, `dir` seuls sont interdits.
    const suspicious = Object.keys(API_PARAM_SCHEMAS).flatMap((m) => paramKeys(m).filter((k) => /^(file|folder|dir|filename)$/i.test(k)).map((k) => `${m}.${k}`));
    expect(suspicious).toEqual([]);
    console.info(`[P3-1] méthodes du poste (${station.length}) ; à chemin local (${localPath.length}) : ${localPath.join(', ')}`);
  });

  it('aucun chemin local ni secret imbriqué ; toute méthode à secret est non capturable, paramètres retenus', () => {
    const d = new ApiDispatcher();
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
      const top = paramKeys(method).filter((k) => SECRET_PARAM.test(k));
      if (top.length || matchesMethodPattern(method, SECRET_METHOD_PATTERNS)) {
        secrets.push(method);
        const params = Object.fromEntries(top.map((k) => [k, 'x']));
        expect(d.uncapturedReason(method, params), method).toBe('secret');
      }
    }
    expect(nested).toEqual([]);
    expect(PARAMS_WITHHELD).toContain('secret');
    // Méthodes à secret connues à ce jour (clés des fournisseurs, secrets des connecteurs, jeton de synchronisation).
    for (const m of ['providers.setKey', 'providers.clearKey', 'connectors.setSecret', 'sync.setToken']) expect(secrets, m).toContain(m);
    console.info(`[P3-1] méthodes à secret (${secrets.length}) : ${secrets.join(', ')}`);
  });

  it('baselines.apply (S3 de COLLAB_CONFLITS) : méthode de rejeu seul, capturable, sans chemin local ni secret', () => {
    expect(REPLAY_ONLY_METHODS.filter((m) => m === 'baselines.apply')).toHaveLength(1);
    expect(API_PARAM_SCHEMAS['baselines.apply']).toBeDefined();
    expect(matchesMethodPattern('baselines.apply', STATION_METHOD_PATTERNS)).toBe(false);
    expect(paramKeys('baselines.apply').sort()).toEqual(['changeId', 'label', 'projectId', 'snapshot']);
    expect(['secret', 'local-path']).not.toContain(new ApiDispatcher().uncapturedReason('baselines.apply', { projectId: 'p', label: 'x', snapshot: { methodVersion: '1', items: [], milestones: [], budget: null } }));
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
  /\b(captureHook|writeAuthorizer)\b/,
  /\b(runInCall|runOutsideCall|currentCall|currentOperation|runAsServiceOperation)\b/,
  /\b(setCapturePolicy|setOperationEnd|registerHandlers)\b/,
  // Import de valeurs depuis le contexte d'appel (seuls les types sont permis, dans `types.ts`).
  /^import\s+(?!type\b)[^;]*from\s+['"][./]*workspace\/call-context['"]/m,
];

describe('ports réservés : aucun accès direct depuis un module', () => {
  it('aucun module n’utilise app.dispatcher, app.microphone, le contexte d’appel, ni n’installe crochet ou décision sur la session', () => {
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
      's["writeAuthorizer"] = f',
      'Object.assign(session, { writeAuthorizer: f })',
      'Object.assign(session, { captureHook: h })',
      "ctx.app.registerHandlers({ 'items.create': h }, { override: true })",
    ];
    for (const code of samples) expect(FORBIDDEN_IN_MODULES.some((re) => re.test(code)), code).toBe(true);
    // Les commentaires qui nomment le dispatcher restent permis.
    expect(FORBIDDEN_IN_MODULES.some((re) => re.test('// Appels imbriqués par le dispatcher (contrôles compris)'))).toBe(false);
  });
});
