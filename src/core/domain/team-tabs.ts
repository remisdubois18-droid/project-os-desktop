/**
 * Projet partagé avec une équipe (D-535) : la phrase dite une fois en haut d'une rubrique du projet que la personne ne peut que lire. Ses gestes y sont
 * grisés ou retirés par l'écran lui-même (`projectWritable`).
 */
import { resolveComplianceConfig } from '../compliance/config';
import type { Project } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { followupType } from '../followups/config';
import { resolveStakeholdersConfig } from '../stakeholders/config';
import type { TeamRubric } from '../team/profiles';
import { ELEMENT_RUBRICS } from '../team/rights/rubrics';
import { resolveGuestsConfig } from '../guests/config';
import { resolveTrainingConfig } from '../training/config';
import { resolveIncomeConfig } from '../income/config';
import { resolveSitelogConfig } from '../sitelog/config';
import { resolveVisitsConfig } from '../visits/config';
import { hasTeamRight, readRubric, teamReadNote, typesWritable, writesSomething } from './project-writable';

/** Rubrique que demandent les gestes de chaque rubrique du menu. Absente : elle mêle plusieurs types d'éléments, ou ne fait que montrer. */
export const TAB_RUBRIC: Readonly<Record<string, TeamRubric>> = {
  sheet: 'pilotage',
  phases: 'pilotage',
  baselines: 'pilotage',
  'tab:reports': 'pilotage',
  'tab:communications': 'pilotage',
  'tab:analyses': 'pilotage',
  'tab:runsheets': 'pilotage',
  'tab:surveys': 'pilotage',
  'tab:forms': 'pilotage',
  'tab:flows': 'pilotage',
  'tab:meetings': 'reunions',
  'tab:documents': 'documents',
  'tab:decisions': 'decisions',
  'tab:changes': 'decisions',
  'tab:finance': 'budget',
  'tab:resources': 'temps',
  'tab:deliverables': 'documents',
  'tab:diagrams': 'documents',
};

/** Types que tient une rubrique réglée par la méthode ; `null` : la rubrique n'en désigne pas. */
function tabTypes(def: MethodDefinition, tab: string | null): string[] | null {
  if (tab === 'tab:stakeholders') return resolveStakeholdersConfig(def).config?.types.map((t) => t.typeKey) ?? [];
  if (tab === 'tab:compliance') {
    const config = resolveComplianceConfig(def).config;
    return config ? [...(config.requirements ? [config.requirements.typeKey] : []), ...config.proofs.map((p) => p.typeKey)] : [];
  }
  if (tab === 'tab:training') {
    const config = resolveTrainingConfig(def).config;
    return config ? [config.registrations.typeKey, config.sessions.typeKey, config.courses.typeKey] : [];
  }
  if (tab === 'tab:guests') {
    const config = resolveGuestsConfig(def).config;
    return [config?.guests?.typeKey, config?.programme?.typeKey].filter((k) => k !== undefined);
  }
  if (tab === 'tab:income') {
    const config = resolveIncomeConfig(def).config;
    return config ? [config.payments.typeKey, config.funding.typeKey] : [];
  }
  if (tab === 'tab:visits') {
    const config = resolveVisitsConfig(def).config;
    return config ? [config.reserves.typeKey, ...(config.visits ? [config.visits.typeKey] : [])] : [];
  }
  if (tab === 'tab:sitelog') {
    const config = resolveSitelogConfig(def).config;
    return config ? [config.typeKey] : [];
  }
  if (tab === 'tab:followups') {
    const key = followupType(def);
    return key ? [key] : [];
  }
  return null;
}

/** `null` : la personne peut modifier quelque chose ici, ou le projet n'est pas partagé. */
export function teamTabNote(project: Pick<Project, 'status' | 'teamRights'>, def: MethodDefinition, tab: string | null): string | null {
  const team = project.teamRights;
  if (!team || project.status !== 'active') return null;
  if (!writesSomething(team)) return teamReadNote(project);
  if (tab === 'tab:imports') {
    const missing = ELEMENT_RUBRICS.find((r) => !hasTeamRight(project, r));
    return missing ? teamReadNote(project, missing) : null;
  }
  const view = tab?.startsWith('view:') ? def.views.find((v) => `view:${v.key}` === tab) : undefined;
  if (view) return view.typeKeys.length === 0 || typesWritable(project, def, view.typeKeys) ? null : teamReadNote(project, readRubric(project, def, view.typeKeys[0]!));
  const types = tabTypes(def, tab);
  if (types) return types.length === 0 || typesWritable(project, def, types) ? null : teamReadNote(project, readRubric(project, def, types[0]!));
  const rubric = tab ? TAB_RUBRIC[tab] : undefined;
  return rubric ? teamReadNote(project, rubric) : null;
}
