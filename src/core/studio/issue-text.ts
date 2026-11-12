/**
 * Textes des problèmes d'une méthode (SM-10 ; §22, ARB-I-28, ARB-I-11) : fonctions pures, sans écran.
 *
 * - Un *problème* est soit **bloquant** (rapport de validation du noyau : structure, blocs de modules, barre de publication),
 *   soit **à vérifier** (alerte de simulation de gravité `warning` ; les informations ne comptent pas, comme avant).
 * - Les messages de validation de la bibliothèque de schémas (zod) sont en anglais et citent des chemins techniques :
 *   `translateIssueMessage` les remplace par une phrase française, sans chemin ni clé. Un message déjà en français reste tel quel.
 * - Le comptage et le bouton de publication suivent ARB-I-28 et ARB-I-11 au signe près ; jamais « (s) ».
 */
import type { Issue } from '../contracts/errors';
import type { MethodDefinition } from '../contracts/method';
import type { SimulationFinding } from './simulation';

export type ProblemSeverity = 'blocking' | 'check';
/** Ce que le problème désigne : le bouton « Aller à … » en dépend. */
export type ProblemTarget = 'step' | 'document' | 'point' | 'rule' | 'element';

export interface Problem {
  severity: ProblemSeverity;
  message: string;
  /** Chemin dans la définition (même notation que la validation), pour mettre l'élément au point. Jamais affiché. */
  path?: string;
  target?: ProblemTarget;
}

const plural = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

/** Zone de la méthode d'un chemin, en clair (ou rien) : « étapes », « vues », « champs du projet »… */
const AREAS: Record<string, string> = {
  phases: 'étapes',
  views: 'vues',
  projectFields: 'champs du projet',
  objectTypes: 'types d’éléments',
  dashboard: 'tableau de bord',
  modules: 'modules',
  name: 'nom',
  description: 'description',
  version: 'version',
};

function areaOf(path: string | undefined): string | null {
  const first = (path ?? '').split(/[.[]/)[0] ?? '';
  return AREAS[first] ?? null;
}

// Formes de la bibliothèque de schémas (zod), ANCRÉES en début de message et sensibles à la casse : un message français du noyau
// (« …doit proposer au moins une option. », « Option en double… ») ou un libellé saisi n'en fait jamais partie.
const ZOD_FORM = /^(Invalid |Too small|Too big|Unrecognized key)/;

/**
 * Message de validation en français, sans chemin ni clé. Les formes connues de la bibliothèque de schémas reçoivent une
 * phrase propre ; toute autre forme zod (« Invalid … ») reçoit une phrase générale ; tout autre message reste tel quel.
 */
export function translateIssueMessage(message: string, path?: string): string {
  if (!ZOD_FORM.test(message)) return message;
  const area = areaOf(path);
  const where = area ? ` (${area})` : '';
  if (/received undefined/.test(message)) return `Une information obligatoire est absente${where}.`;
  if (/^Invalid option/.test(message)) return `Le choix indiqué n’est pas l’un de ceux qui sont proposés${where}.`;
  if (/^Too small/.test(message)) return `Une valeur est trop courte ou vide${where}.`;
  if (/^Too big/.test(message)) return `Une valeur est trop longue ou trop grande${where}.`;
  if (/^Unrecognized key/.test(message)) return `Un élément inconnu a été trouvé${where}.`;
  if (/^Invalid input: expected ["\d]/.test(message)) return `Le format de la méthode n’est pas reconnu${where}.`;
  if (/^Invalid input: expected \w+, received \w+/.test(message)) return `Une valeur n’a pas la forme attendue${where}.`;
  return `Une valeur de la méthode n’est pas valide${where}.`;
}

/** Traduit les issues d'un détail d'erreur (`ApiError.details`) : un enregistrement refusé ne montre jamais de message zod en anglais. */
export function translateDetails(details: unknown): unknown {
  if (!Array.isArray(details)) return details;
  return details.map((d) => {
    const i = d as { message?: unknown; path?: unknown };
    return i && typeof i.message === 'string' ? { ...i, message: translateIssueMessage(i.message, typeof i.path === 'string' ? i.path : undefined) } : d;
  });
}

/** Cible d'un problème déduite du chemin quand l'appelant ne la donne pas. */
export function targetOfPath(path: string | undefined): ProblemTarget {
  const first = (path ?? '').split(/[.[]/)[0] ?? '';
  // Un point de validation d'une étape (`phases[i].points[j]…`) est visé avant l'étape qui le porte.
  if (first === 'phases') return /^phases(?:\[\d+\]|\.\d+)\.points(?:[.[]|$)/.test(path ?? '') ? 'point' : 'step';
  if (first === 'documents' || first === 'deliverables' || first === 'expectedMeetings') return 'document';
  if (first === 'conditionalRules') return 'rule';
  return 'element';
}

export function targetOfProblem(p: Problem): ProblemTarget {
  return p.target ?? targetOfPath(p.path);
}

/** Libellé du bouton qui mène à l'élément (E09). */
export function goLabel(target: ProblemTarget): string {
  switch (target) {
    case 'step':
      return 'Aller à l’étape';
    case 'document':
      return 'Aller au document';
    case 'point':
      return 'Aller au point de validation';
    case 'rule':
      return 'Aller à la règle de la méthode';
    default:
      return 'Aller à l’élément';
  }
}

/**
 * Rang de l'élément désigné, en clair avec les mots de l'écran (« étape 2 », « type 2, champ 1 », « type 1, contrôle 2 »), tiré du
 * chemin sans l'afficher ; null si le chemin n'en donne pas (jeux d'étapes, modules : l'écran n'a pas de mot pour leur rang).
 */
function rankOf(raw: string | undefined): string | null {
  if (!raw) return null;
  // La validation rend des chemins pointés (`phases.0.label`), la simulation des chemins à crochets (`phases[0]`) : une seule forme.
  const path = raw.replace(/\.(\d+)(?=\.|$)/g, '[$1]');
  const step = /^phases\[(\d+)\]/.exec(path);
  if (step) return `étape ${Number(step[1]) + 1}`;
  const doc = /^documents\[(\d+)\]/.exec(path);
  if (doc) return `document ${Number(doc[1]) + 1}`;
  if (/^workflows\[/.test(path)) return null;
  const word: Record<string, string> = { fields: 'champ', rules: 'contrôle', views: 'vue', objectTypes: 'type' };
  // Chaîne des rangs : un champ « 2 » ne dit rien sans son type.
  const chain = [...path.matchAll(/(fields|rules|views|objectTypes)\[(\d+)\]/g)].map((m) => `${word[m[1] as string]} ${Number(m[2]) + 1}`);
  return chain.length > 0 ? chain.join(', ') : null;
}

/**
 * Situe chaque problème dont le message est identique à celui d'un autre (deux étapes au nom vidé : « Libellé obligatoire. » ×2) :
 * rang tiré du chemin, sinon « n sur m ». Les messages uniques ne sont pas situés (chaîne vide). Jamais de chemin ni de clé.
 */
export function locateProblems(problems: Problem[]): string[] {
  const groups = new Map<string, number[]>();
  problems.forEach((p, i) => groups.set(p.message, [...(groups.get(p.message) ?? []), i]));
  const out = problems.map(() => '');
  for (const idx of groups.values()) {
    if (idx.length < 2) continue;
    const ranks = idx.map((i) => rankOf(problems[i]?.path));
    const distinct = ranks.every((r) => r !== null) && new Set(ranks).size === idx.length;
    idx.forEach((i, n) => {
      out[i] = distinct ? (ranks[n] as string) : `${n + 1} sur ${idx.length}`;
    });
  }
  return out;
}

/**
 * Alerte de simulation que la publication REFUSE (barre « zéro bloquant » de SM-04, `MethodService.barIssues`) : prérequis de
 * jalon jamais remplissable (P3) et contrôle « erreur » jamais satisfait. Même critère que la barre, lu sur la définition.
 */
/**
 * Chemin d'un prérequis dont l'impossibilité refuse la publication : sortie d'étape, clôture, et (Demande DB de SM-24, intégration g38)
 * point de validation OBLIGATOIRE d'une étape ; un point « pour information » n'arrête rien (ARB-I-08), il reste « à vérifier ».
 */
export function isBarringMilestonePath(path: string, def: MethodDefinition): boolean {
  if (/^(phases\[\d+\]\.exit|closure)\.checks\[\d+\]/.test(path)) return true;
  const point = /^phases\[(\d+)\]\.points\[(\d+)\]\.checks\[\d+\]/.exec(path);
  return !!point && def.phases[Number(point[1])]?.points?.[Number(point[2])]?.level === 'required';
}

export function isPublicationBar(f: SimulationFinding, def: MethodDefinition): boolean {
  if (f.rule === 'impossible_condition') return isBarringMilestonePath(f.path, def);
  if (f.rule !== 'impossible_rule') return false;
  const rule = /^objectTypes\[(\d+)\]\.rules\[(\d+)\]$/.exec(f.path);
  return !!rule && def.objectTypes[Number(rule[1])]?.rules?.[Number(rule[2])]?.severity === 'error';
}

/**
 * Problèmes d'une méthode : validation (bloquants), puis alertes de simulation (à vérifier) — sauf celles que la publication
 * refuse (P3, contrôle « erreur » impossible), bloquantes elles aussi quand la définition est fournie. Les informations ne comptent pas.
 */
export function problemsFromReports(issues: Issue[], findings: SimulationFinding[], def?: MethodDefinition): Problem[] {
  const problem = (f: SimulationFinding): Problem => ({
    severity: def && isPublicationBar(f, def) ? 'blocking' : 'check',
    message: f.message,
    path: f.path,
    target: targetOfPath(f.path),
  });
  const alerts = findings.filter((f) => f.severity === 'warning').map(problem);
  return [
    ...issues.map((i): Problem => ({ severity: 'blocking', message: translateIssueMessage(i.message, i.path), ...(i.path ? { path: i.path } : {}), target: targetOfPath(i.path) })),
    ...alerts.filter((p) => p.severity === 'blocking'),
    ...alerts.filter((p) => p.severity === 'check'),
  ];
}

export function countProblems(problems: Problem[]): { total: number; blocking: number; check: number } {
  const blocking = problems.filter((p) => p.severity === 'blocking').length;
  return { total: problems.length, blocking, check: problems.length - blocking };
}

/** « 6 problèmes détectés : 1 bloquant, 5 à vérifier » (ARB-I-28). */
export function problemsSentence(problems: Problem[]): string {
  const { total, blocking, check } = countProblems(problems);
  if (total === 0) return 'Aucun problème détecté.';
  return `${plural(total, 'problème détecté', 'problèmes détectés')} : ${plural(blocking, 'bloquant', 'bloquants')}, ${check} à vérifier`;
}

/** « Vérifier la méthode (6 problèmes) » (E05). */
export function reviewButtonLabel(problems: Problem[]): string {
  const { total } = countProblems(problems);
  return total === 0 ? 'Vérifier la méthode' : `Vérifier la méthode (${plural(total, 'problème', 'problèmes')})`;
}

/** Bouton de publication (ARB-I-11) : il remplace la case « J’ai pris connaissance… ». */
export function publishButtonLabel(version: string, toCheck: number): string {
  const base = `Publier définitivement la version ${version}`;
  return toCheck > 0 ? `${base} malgré ${plural(toCheck, 'point', 'points')} à vérifier` : base;
}

export const BLOCKED_PUBLISH_SENTENCE = 'Corrigez le problème bloquant avant de publier.';
export const blockedPublishSentence = (blocking: number): string => (blocking > 1 ? 'Corrigez les problèmes bloquants avant de publier.' : BLOCKED_PUBLISH_SENTENCE);
export const SEE_PROBLEM_LABEL = 'Voir le problème';

/** Problèmes des blocs de modules : messages traduits, puis situés quand deux se ressemblent (« (1 sur 2) »). */
export function moduleIssuesOf(issues: Issue[]): Issue[] {
  const mine = issues.filter((i) => i.path?.startsWith('modules.')).map((i) => ({ ...i, message: translateIssueMessage(i.message, i.path) }));
  const where = locateProblems(mine.map((i) => ({ severity: 'blocking' as const, message: i.message, ...(i.path ? { path: i.path } : {}) })));
  return mine.map((i, n) => (where[n] ? { ...i, message: `${i.message} (${where[n]})` } : i));
}
