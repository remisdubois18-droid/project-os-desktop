/**
 * Règles de l'IA d'un projet (D-1010 à D-1012 ; UC-41), gardées avec lui (`provider_project_rules`) : elles voyagent dans son fichier et dans
 * l'équipe. `assertOnlineAllowed` est le seul contrôle de l'interdiction ; il est synchrone, pour être refait juste avant un envoi.
 */
import type { ProjectAiRulesState } from '../../../core/contracts/api/assistantSettings';
import { PosError } from '../../../core/contracts/errors';
import { listedWordIn } from '../../../core/providers/anonymize';
import { projectWriteRefusal } from '../../../core/domain/project-trash';
import { cleanRuleWords, maskableWords, NO_AI_RULES, ONLINE_FORBIDDEN, ruleWordsProblem, wordInStructure, type ProjectAiRules } from '../../../core/providers/project-rules';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';

interface RulesRow {
  project_id: string;
  online_forbidden: number;
  always_preview: number;
  words: string;
}

const COLUMNS = 'project_id, online_forbidden, always_preview, words';

function rulesOf(row: RulesRow): ProjectAiRules {
  const words = parseJson<unknown>(row.words, []);
  // Une valeur inattendue vaut « interdit » : la lecture d'une ligne reçue ne doit jamais ouvrir ce qui était fermé.
  return { onlineForbidden: row.online_forbidden !== 0, alwaysPreview: row.always_preview !== 0, words: Array.isArray(words) ? words.filter((w): w is string => typeof w === 'string') : [] };
}

export function projectAiRules(s: WorkspaceSession, projectId: string): ProjectAiRules {
  const row = s.db.get<RulesRow>(`SELECT ${COLUMNS} FROM provider_project_rules WHERE project_id = ?`, projectId);
  return row ? rulesOf(row) : NO_AI_RULES;
}

export const isOnlineForbidden = (s: WorkspaceSession, projectId: string): boolean => projectAiRules(s, projectId).onlineForbidden;

export function forbiddenProjects(s: WorkspaceSession): Set<string> {
  return new Set(s.db.all<{ project_id: string }>('SELECT project_id FROM provider_project_rules WHERE online_forbidden <> 0').map((r) => r.project_id));
}

const listOf = (projectId: string | readonly string[] | null): readonly string[] => (projectId === null ? [] : typeof projectId === 'string' ? [projectId] : projectId);

/** Refuse l'envoi hors du poste d'une donnée d'un projet interdit. À rappeler sans attente juste avant l'envoi : la règle a pu changer. */
export function assertOnlineAllowed(s: WorkspaceSession, target: { sendsOutside: boolean; projectId: string | readonly string[] | null }): void {
  if (target.sendsOutside && listOf(target.projectId).some((id) => isOnlineForbidden(s, id))) throw new PosError('FORBIDDEN', ONLINE_FORBIDDEN);
}

export const previewAlways = (s: WorkspaceSession, projectId: string | readonly string[] | null): boolean => listOf(projectId).some((id) => projectAiRules(s, id).alwaysPreview);

/**
 * Mots à masquer dans tout ce qui part de cet Espace de travail : les listes de tous les projets (un autre projet peut nommer celui-ci), le nom
 * et le code des projets interdits. Ceux de la corbeille comptent encore.
 */
export function wordsToMask(s: WorkspaceSession): string[] {
  const out: string[] = [];
  for (const row of s.db.all<RulesRow & { name: string; code: string | null }>(`SELECT r.project_id, r.online_forbidden, r.always_preview, r.words, p.name, p.code FROM provider_project_rules r JOIN projects p ON p.id = r.project_id ORDER BY r.project_id`)) {
    const rules = rulesOf(row);
    out.push(...rules.words, ...(rules.onlineForbidden ? [row.name, row.code ?? ''] : []));
  }
  return maskableWords(out);
}

/** Règles en vigueur, à comparer entre la préparation d'une demande et son envoi. */
export const rulesInForce = (s: WorkspaceSession): string => JSON.stringify([[...forbiddenProjects(s)].sort(), wordsToMask(s)]);

/** Mots de la structure envoyés tels quels (méthode, type, champ) : un mot toujours masqué n'y est pas remplaçable, la demande est refusée. */
export function assertNoListedWord(s: WorkspaceSession, sendsOutside: boolean, structure: readonly string[]): void {
  const words = sendsOutside ? wordsToMask(s) : [];
  const found = words.length ? listedWordIn(structure.join('\n|\n'), words) : null;
  if (found !== null) throw new PosError('VALIDATION', wordInStructure(found));
}

/** Pourquoi cette personne ne peut pas changer la règle ; `null` : elle le peut. */
function lockedReason(s: WorkspaceSession, projectId: string): string | null {
  const project = s.projects.get(projectId);
  if (project.copy) return 'Copie partielle : ses règles se consultent seulement.';
  const team = s.teamRightsOf?.(s, projectId);
  if (team && (team.closed || !team.owner)) return 'Projet de l’équipe : seule la personne responsable du projet change ces règles.';
  return projectWriteRefusal(project);
}

export function aiRulesState(s: WorkspaceSession, projectId: string): ProjectAiRulesState {
  const locked = lockedReason(s, projectId);
  return { projectId, ...projectAiRules(s, projectId), locked };
}

export function setAiRules(s: WorkspaceSession, p: { projectId: string } & ProjectAiRules): ProjectAiRulesState {
  return s.tx(() => {
    const locked = lockedReason(s, p.projectId);
    if (locked) throw new PosError('FORBIDDEN', locked);
    // Projet prêté : la confirmation de la personne est demandée, comme pour toute écriture.
    s.projects.assertWritable(s.projects.get(p.projectId));
    const words = cleanRuleWords(p.words);
    const problem = ruleWordsProblem(words);
    if (problem) throw new PosError('VALIDATION', problem, [{ path: 'words', message: problem }]);
    const before = projectAiRules(s, p.projectId);
    const next: ProjectAiRules = { onlineForbidden: p.onlineForbidden, alwaysPreview: p.alwaysPreview, words };
    if (JSON.stringify(before) === JSON.stringify(next)) return aiRulesState(s, p.projectId);
    s.db.run(
      `INSERT INTO provider_project_rules (project_id, online_forbidden, always_preview, words, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (project_id) DO UPDATE SET online_forbidden = excluded.online_forbidden, always_preview = excluded.always_preview, words = excluded.words, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
      p.projectId, next.onlineForbidden ? 1 : 0, next.alwaysPreview ? 1 : 0, JSON.stringify(words), s.now(), s.actor.name,
    );
    // Le Journal dit ce qui a changé, jamais un mot de la liste.
    const said = [
      ...(before.onlineForbidden !== next.onlineForbidden ? [next.onlineForbidden ? 'interdit aux IA en ligne' : 'de nouveau permis aux IA en ligne'] : []),
      ...(before.alwaysPreview !== next.alwaysPreview ? [next.alwaysPreview ? 'aperçu à chaque question' : 'aperçu une fois par conversation'] : []),
      ...(JSON.stringify(before.words) !== JSON.stringify(words) ? ['liste des mots toujours masqués modifiée'] : []),
    ];
    s.record({ projectId: p.projectId, entityKind: 'provider', entityId: p.projectId, action: 'providers.project_rules', data: { ref: 'Règles de l’IA', summary: `Règles de l’IA : ${said.join(', ')}` } });
    return aiRulesState(s, p.projectId);
  });
}
