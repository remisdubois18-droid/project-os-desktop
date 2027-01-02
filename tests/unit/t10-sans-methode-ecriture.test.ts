/**
 * T10, leçon 2 : la recherche n'écrit rien et n'ajoute ni méthode rejouée, ni table, ni migration, ni champ de récupération.
 * Valeurs de référence relevées sur la tête de départ `c1f67406` (avant T10) et écrites au journal de la fiche :
 *   lignes du catalogue de nature « write » + « admin » : 304 ; « read » : 198 (199 avec `search.run`) ;
 *   `RECOVERY_FIELDS` : 267 entrées, empreinte 1949d6acffa3fbb2 ; migrations de tous les modules : 95, empreinte 854ec007f8f5b8aa.
 *   Ces totaux ne sont plus figés depuis l'intégration de T7a et T7b (D-118) : les essais portent sur la seule recherche.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { READ_METHODS } from '../integration/f3b-lectures';


describe('t10 — aucune écriture, aucune table, aucune méthode rejouée', () => {
  it('la recherche n’apporte qu’une méthode, une lecture', () => {
    expect(Object.keys(API_MODULE_PARAMS.search!)).toEqual(['search.run']);
    expect(READ_METHODS.has('search.run')).toBe(true);
  });
  it('migrations : la recherche n’ajoute que le texte des scans, propre au poste (D-1084)', () => {
    const ids = BACKEND_MODULES.flatMap((m) => m.migrations.map((x) => x.id));
    expect(ids.filter((id) => id.startsWith('search.'))).toEqual(['search.0001_texte_des_scans']);
  });
  it('le module `search` : rien ne part aux autres postes, aucune table propre à un espace partagé, un seul gestionnaire', () => {
    const mod = BACKEND_MODULES.find((m) => m.id === 'search')!;
    expect(mod.replication).toEqual({ stationTables: ['search_scans'] });
    expect(mod.tableScopes).toBeUndefined();
    expect(Object.keys(API_MODULE_PARAMS.search!)).toEqual(['search.run']);
  });
  it('f3b-garde-inventaire : aucune méthode de recherche classée (elle ne classe que les écritures)', () => {
    expect(readFileSync('tests/integration/f3b-garde-inventaire.test.ts', 'utf8')).not.toMatch(/search\./);
  });
  it('index plein texte (audit FUN-09) : toute écriture SQL vise la base temporaire de la connexion, jamais l’espace', () => {
    const text = readFileSync('src/backend/modules/search/text-index.ts', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    const targets = [...text.matchAll(/\b(?:INSERT(?: OR IGNORE)? INTO|DELETE FROM|UPDATE(?! OF)|CREATE (?:TEMP |VIRTUAL )?(?:TABLE|TRIGGER)|DROP (?:TABLE|TRIGGER)(?: IF EXISTS)?)\s+([^\s(]+)/g)].map((m) => m[1]!);
    expect(targets.length).toBeGreaterThan(10);
    for (const t of targets) expect(t, t).toMatch(/^(temp\.|search_docs$|search_dirty$|pos_search_|\$\{event|\$\{on)/);
    // Chaque table créée l'est dans la base temporaire.
    expect(text).not.toMatch(/CREATE TABLE(?! IF)/);
    expect(text).toMatch(/PRAGMA temp_store = MEMORY/);
  });
  it('le module de recherche ne contient aucun appel d’écriture SQL ni de création d’identifiant', () => {
    for (const f of ['index.ts', 'service.ts', 'sources.ts']) {
      const text = readFileSync(join('src/backend/modules/search', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      expect(text, f).not.toMatch(/\b(INSERT|UPDATE|DELETE|REPLACE|CREATE|ALTER|DROP)\b\s/);
      expect(text, f).not.toMatch(/newEntityId|newId\(|db\.(run|exec)\(|\.tx\(|writeFile|appendFile/);
    }
  });
  it('search.run n’est appelé que par le dispatcher : aucune autre source du backend ne le cite', () => {
    // D-354 : l'assistant « Tous les projets » appelle `search.run` **par le dispatcher** (`ctx.app.call`, comme l'écran) et
    // reçoit le résultat mis en forme par le gestionnaire du module, jamais le résultat brut du service.
    const allowed = new Set<string>(['src/backend/modules/providers/contexts/portfolio.ts']);
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : n.endsWith('.ts') ? [join(dir, n)] : []));
    // Chemins comparés en `/` : `join` rend des `\\` sous Windows (D228-PORT-6).
    const offenders = walk('src/backend').map((f) => f.replaceAll('\\', '/')).filter((f) => !allowed.has(f) && !f.startsWith('src/backend/modules/search/') && /search\.run/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
    // Dans `index.ts` du module, le gestionnaire est l'unique lieu où le service est construit.
    expect(readFileSync('src/backend/modules/search/index.ts', 'utf8').match(/new SearchService/g)).toHaveLength(1);
  });
});
