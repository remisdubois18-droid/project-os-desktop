/**
 * T10, leçon 2 : la recherche n'écrit rien et n'ajoute ni méthode rejouée, ni table, ni migration, ni champ de récupération.
 * Valeurs de référence relevées sur la tête de départ `a360c639` (avant T10) et écrites au journal de la fiche :
 *   lignes du catalogue de nature « write » + « admin » : 304 ; « read » : 198 (199 avec `search.run`) ;
 *   `RECOVERY_FIELDS` : 267 entrées, empreinte 1949d6acffa3fbb2 ; migrations de tous les modules : 95, empreinte 854ec007f8f5b8aa.
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RECOVERY_FIELDS } from '../../src/backend/modules/sync/recovery-fields';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { buildRules } from '../../src/core/access/catalog';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';

const sha = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16);

describe('t10 — aucune écriture, aucune table, aucune méthode rejouée', () => {
  const rules = [...buildRules(API_MODULE_PARAMS).values()];
  it('catalogue : mêmes lignes d’écriture et d’administration qu’avant T10 ; search.run est de nature lecture, à tout compte actif', () => {
    expect(rules.filter((r) => r.nature === 'write' || r.nature === 'admin')).toHaveLength(304);
    expect(rules.filter((r) => r.nature === 'read')).toHaveLength(199);
    const search = rules.find((r) => r.method === 'search.run')!;
    expect(search).toMatchObject({ nature: 'read', status: 'precise', anyAccount: true, label: 'Chercher dans les projets, les cartes et les réunions' });
    expect(search.always).toBeUndefined();
  });
  it('champs de récupération et migrations : inchangés', () => {
    expect(Object.keys(RECOVERY_FIELDS)).toHaveLength(267);
    expect(sha(RECOVERY_FIELDS)).toBe('1949d6acffa3fbb2');
    expect(Object.keys(RECOVERY_FIELDS).some((k) => k.startsWith('search'))).toBe(false);
    const ids = BACKEND_MODULES.flatMap((m) => m.migrations.map((x) => x.id));
    expect(ids).toHaveLength(95);
    expect(sha(ids)).toBe('854ec007f8f5b8aa');
  });
  it('le module `search` : aucune migration, aucune réplication, aucune table propre, un seul gestionnaire', () => {
    const mod = BACKEND_MODULES.find((m) => m.id === 'search')!;
    expect(mod.migrations).toEqual([]);
    expect(mod.replication).toBeUndefined();
    expect(mod.tableScopes).toBeUndefined();
    expect(Object.keys(API_MODULE_PARAMS.search!)).toEqual(['search.run']);
  });
  it('f3b-garde-inventaire : aucune méthode de recherche classée (elle ne classe que les écritures)', () => {
    expect(readFileSync('tests/integration/f3b-garde-inventaire.test.ts', 'utf8')).not.toMatch(/search\./);
  });
  it('le module de recherche ne contient aucun appel d’écriture SQL ni de création d’identifiant', () => {
    for (const f of ['index.ts', 'service.ts', 'sources.ts']) {
      const text = readFileSync(join('src/backend/modules/search', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      expect(text, f).not.toMatch(/\b(INSERT|UPDATE|DELETE|REPLACE|CREATE|ALTER|DROP)\b\s/);
      expect(text, f).not.toMatch(/newEntityId|newId\(|db\.(run|exec)\(|\.tx\(|writeFile|appendFile/);
    }
  });
  it('search.run n’est appelé que par le dispatcher : aucune autre source du backend ne le cite', () => {
    const allowed = new Set(['src/backend/modules/access/service.ts', 'src/backend/modules/access/index.ts']);
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : n.endsWith('.ts') ? [join(dir, n)] : []));
    const offenders = walk('src/backend').filter((f) => !allowed.has(f) && !f.startsWith('src/backend/modules/search/') && /search\.run/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
    // Dans `index.ts` du module, le gestionnaire est l'unique lieu où le service est construit.
    expect(readFileSync('src/backend/modules/search/index.ts', 'utf8').match(/new SearchService/g)).toHaveLength(1);
  });
});
