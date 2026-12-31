/** L'état partagé d'un poste d'équipe, à comparer avec celui des autres. Sans Vitest : un processus à part peut s'en servir. */
import { teamScopeKey, type TeamScope } from '../../src/core/contracts/team';
import { canonicalJson } from '../../src/core/domain/canonical';
import { isTeamCard, personOf, staysPersonal } from '../../src/backend/modules/team/changes/people-cards';
import { printOf } from '../../src/backend/modules/team/changes/same-view';
import type { TeamChanges } from '../../src/backend/modules/team/changes/engine';
import type { WorkspaceSession } from '../../src/backend/workspace/session';

/** Tout ce que l'équipe échange, tel que le poste le montre ; ce qui est propre au poste (révisions, numéros du Journal) n'y est pas. */
export function etat(p: { s: WorkspaceSession; changes: TeamChanges }, scope: TeamScope): Record<string, unknown[]> {
  const out: Record<string, unknown[]> = {};
  const key = teamScopeKey(scope);
  for (const t of p.changes.catalog.tables) {
    if (t.scope !== scope.kind) continue;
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

/** L'empreinte que l'application calcule pour se comparer aux autres ordinateurs (D-1360), une par table. */
export function empreinte(p: { s: WorkspaceSession; changes: TeamChanges }, scope: TeamScope): Record<string, string> {
  const calcul = printOf({ s: p.s, changes: p.changes, scope });
  for (;;) {
    const pas = calcul.next();
    if (pas.done === true) return pas.value;
  }
}

/**
 * Lignes que l'équipe devrait échanger et qu'aucune portée ouverte ne connaît : `etat` ne les compare pas. Vide, quand tous les projets sont partagés. La
 * fiche d'une personne qui n'est pas membre reste sur son ordinateur (D-539) ; mais qui est cité dans les temps d'un projet doit l'être pour tous.
 */
export function horsEquipe(p: { s: WorkspaceSession; changes: TeamChanges }): string[] {
  const { catalog, register } = p.changes;
  const portees = register.scopes().map((x) => x.key);
  return catalog.tables.flatMap((t) =>
    p.s.db.all<Record<string, string | number | null>>(`SELECT * FROM ${t.name}`).flatMap((r) => {
      const k = JSON.stringify(t.key.map((c) => r[c]));
      const qui = t.scope === 'time' ? personOf(t, r) : null;
      const inconnu = qui !== null && !isTeamCard(register, qui) && !p.s.db.get('SELECT 1 AS x FROM people_cited WHERE project_id = ? AND person_id = ?', r.project_id, qui);
      if (inconnu) return [`${t.name} ${k} : personne inconnue des autres`];
      if (!t.travels(r) || staysPersonal(register, t, r) || (t.name === 'method_versions' && r.origin === 'builtin') || portees.some((x) => register.knows(x, t.name, k))) return [];
      return [`${t.name} ${k}`];
    }));
}
