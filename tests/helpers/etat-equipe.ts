/** L'état partagé d'un poste d'équipe, à comparer avec celui des autres. Sans Vitest : un processus à part peut s'en servir. */
import { teamScopeKey, type TeamScope } from '../../src/core/contracts/team';
import { canonicalJson } from '../../src/core/domain/canonical';
import type { TeamChanges } from '../../src/backend/modules/team/changes/engine';
import type { WorkspaceSession } from '../../src/backend/workspace/session';

/** Tout ce que l'équipe échange, tel que le poste le montre ; ce qui est propre au poste (révisions, numéros du Journal) n'y est pas. */
export function etat(p: { s: WorkspaceSession; changes: TeamChanges }, scope: TeamScope): Record<string, unknown[]> {
  const out: Record<string, unknown[]> = {};
  const key = teamScopeKey(scope);
  for (const t of p.changes.catalog.tables) {
    if (t.scope !== (scope.kind === 'team' ? 'team' : 'project')) continue;
    const lignes = p.s.db.all<Record<string, string | number | null>>(`SELECT * FROM ${t.name}`).flatMap((r) => {
      const k = JSON.stringify(t.key.map((c) => r[c]));
      if (!p.changes.register.knows(key, t.name, k)) return [];
      const vu = Object.fromEntries(t.columns.map((c) => [c, t.split.has(c) && typeof r[c] === 'string' ? JSON.parse(r[c]) : c === t.eventNumber && r[c] !== null ? p.s.db.get<{ id: string }>('SELECT id FROM events WHERE seq = ?', r[c])!.id : r[c]]));
      // Une méthode fournie arrive avec l'application, sur chaque poste : ses dates sont celles de l'installation.
      if (t.name === 'method_versions' && r.origin === 'builtin') for (const c of ['created_at', 'published_at']) delete vu[c];
      return [{ k, texte: canonicalJson(vu) }];
    });
    if (lignes.length > 0) out[t.name] = lignes.sort((a, b) => (a.k < b.k ? -1 : 1)).map((l) => l.texte);
  }
  return out;
}

/** Lignes que l'équipe devrait échanger et qu'aucune portée ouverte ne connaît : `etat` ne les compare pas. Vide, quand tous les projets sont partagés. */
export function horsEquipe(p: { s: WorkspaceSession; changes: TeamChanges }): string[] {
  const portees = p.changes.register.scopes().map((x) => x.key);
  return p.changes.catalog.tables.flatMap((t) =>
    p.s.db.all<Record<string, string | number | null>>(`SELECT * FROM ${t.name}`).flatMap((r) => {
      const k = JSON.stringify(t.key.map((c) => r[c]));
      if (!t.travels(r) || (t.name === 'method_versions' && r.origin === 'builtin') || portees.some((x) => p.changes.register.knows(x, t.name, k))) return [];
      return [`${t.name} ${k}`];
    }));
}
