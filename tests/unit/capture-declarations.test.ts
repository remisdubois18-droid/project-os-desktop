/**
 * Pré-câblage P3-1 (D3-2) : déclarations de réplication des modules et garde-fous statiques.
 * - Chaque table créée par les migrations d'un module est déclarée au plus une fois (répliquée ou propre au poste) ;
 *   toutes les tables du noyau sont déclarées. Les tables non encore déclarées des autres modules sont listées pour
 *   information (chaque responsable les déclare avant que ses méthodes soient rejouées) ; le test n'échoue pas pour elles.
 * - Les méthodes jamais captées par règle commune sont listées pour information.
 * - Aucun module n'atteint directement le dispatcher, le micro, le crochet de capture ni la décision des écritures : ces
 *   accès passent par les ports réservés du contexte (`ctx.capture`, `ctx.writes`, `ctx.media`).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import { LOCAL_PATH_PARAM, STATION_METHOD_PATTERNS, matchesMethodPattern } from '../../src/core/contracts/capture';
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

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}

describe('déclarations de réplication (P3-1)', () => {
  it('chaque table est déclarée au plus une fois ; toutes les tables du noyau sont déclarées', () => {
    const tables = tablesByModule();
    const declared = new Map<string, string>();
    const undeclared: string[] = [];
    for (const m of BACKEND_MODULES) {
      const own = new Set(tables.get(m.id) ?? []);
      const lists = [...(m.replication?.replicatedTables ?? []), ...(m.replication?.stationTables ?? [])];
      for (const t of lists) {
        expect(declared.has(t), `table « ${t} » déclarée deux fois`).toBe(false);
        expect(own.has(t), `table « ${t} » déclarée par « ${m.id} » sans lui appartenir`).toBe(true);
        declared.set(t, m.id);
      }
      for (const t of own) if (!declared.has(t) && !t.startsWith('_')) undeclared.push(`${m.id}: ${t}`);
    }
    const core = (tables.get('core') ?? []).filter((t) => !t.startsWith('_'));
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
});

describe('ports réservés : aucun accès direct depuis un module', () => {
  it('aucun module n’utilise app.dispatcher, app.microphone, ni n’installe crochet ou décision sur la session', () => {
    const offenders: string[] = [];
    for (const file of walk(join(__dirname, '../../src/backend/modules'))) {
      const code = readFileSync(file, 'utf8');
      for (const re of [/\.dispatcher\b/, /\.microphone\b/, /\.captureHook\s*=/, /\.writeAuthorizer\s*=/]) if (re.test(code)) offenders.push(`${file}: ${re}`);
    }
    expect(offenders).toEqual([]);
  });
});
