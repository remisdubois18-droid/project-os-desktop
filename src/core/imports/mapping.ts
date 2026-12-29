/**
 * Cibles d'import d'un type d'objet et correspondances automatiques colonne → cible (UC-06).
 * Les propositions ne reposent que sur les libellés et clés de la méthode, et sur quelques synonymes génériques
 * du français (titre, statut…) ; aucune règle propre à une organisation. Elles restent modifiables.
 */
import type { ImportTargetOption } from '../contracts/api/imports';
import type { MethodDefinition, ObjectTypeDef, WorkflowDef } from '../contracts/method';
import { findWorkflow } from '../domain/method-model';
import { normalizeLabel } from './convert';

/** Synonymes génériques des pseudo-champs (formes normalisées). */
const SYNONYMS: Record<string, string[]> = {
  title: ['titre', 'intitule', 'libelle', 'nom', 'objet', 'sujet', 'title', 'name', 'tache', 'summary', 'resume', 'task name', 'nom de la tache'],
  ref: ['reference', 'ref', 'id', 'identifiant', 'numero', 'no', 'n', 'code'],
  externalKey: ['cle externe', 'numero de ticket', 'numero du ticket', 'cle de ticket', 'issue key', 'ticket id', 'task id'],
  state: ['statut', 'etat', 'status', 'state'],
  phase: ['phase', 'etape'],
  // Champs courants d'un type d'action ou de tâche (cibles présentes seulement si la méthode a le champ).
  'field:responsable': ['assignee', 'assigned to', 'owner', 'assigne a'],
  'field:echeance': ['due date', 'date d echeance', 'deadline', 'end date', 'finish'],
  'field:debut': ['start date', 'date de debut', 'start'],
};

const START_NAMES = ['debut', 'start', 'date de debut', 'start date', 'date debut', 'begin date', 'begin', 'debut prevu', 'date de debut prevue', 'debut planifie', 'date de debut planifiee', 'planned start', 'planned start date', 'scheduled start'];
const END_NAMES = ['fin', 'finish', 'date de fin', 'finish date', 'end date', 'end', 'date fin', 'fin prevue', 'date de fin prevue', 'fin planifiee', 'date de fin planifiee', 'planned finish', 'planned end', 'planned finish date', 'planned end date', 'scheduled finish'];

/**
 * Intitulés d'un planning (Microsoft Project et tableaux courants, français et anglais), du plus sûr au moins sûr. Proposés en second, pour un champ
 * qu'aucune colonne ne remplit d'après son libellé ou `SYNONYMS` : ils ne prennent jamais la place d'un intitulé exact, où qu'il soit dans le tableau.
 * Comparés sans espaces (« StartDate »).
 */
const PLANNING_NAMES: Record<string, string[]> = {
  title: ['nom de la tache', 'task name', 'nom de tache', 'nom des taches', 'taches', 'task', 'tasks', 'activity name', 'nom de l activite', 'activite', 'activity', 'summary', 'resume'],
  'field:debut': START_NAMES,
  'field:echeance': [...END_NAMES, 'deadline'],
  'field:fin': END_NAMES,
  'field:responsable': ['noms des ressources', 'resource names', 'noms ressources', 'nom des ressources', 'nom de la ressource', 'resource name', 'ressources', 'resources', 'ressource', 'resource'],
};

/** Colonnes propres à un planning : une seule suffit à le reconnaître. */
const PLANNING_MARKS = new Set(
  ['predecesseurs', 'predecessors', 'successeurs', 'successors', 'niveau hierarchique', 'outline level', 'numero hierarchique', 'outline number', 'wbs', 'code wbs', 'wbs code', 'identificateur unique', 'noms des ressources', 'noms ressources', 'resource names', 'mode tache', 'task mode'].map(compact),
);
/** Durée et avancement : un planning seulement à côté d'un début et d'une fin. */
const PLANNING_MEASURES = new Set(['duree', 'duration', 'acheve', 'complete', 'pourcentage acheve', 'percent complete'].map(compact));
/**
 * Dans un planning, « N° » est le numéro de la ligne, qui change quand on insère une tâche : jamais une référence. « Summary » y dit oui ou non (tâche
 * récapitulative) et « Deadline » est la date limite : proposés seulement à défaut de mieux (`PLANNING_NAMES`).
 */
const ROW_NUMBERS = new Set(['n', 'no', 'numero', 'id', 'identifiant']);
const UNSURE_IN_PLANNING = new Set(['summary', 'resume', 'deadline', ...ROW_NUMBERS]);

function compact(name: string): string {
  return normalizeLabel(name).replace(/ /g, '');
}

function isPlanning(headers: readonly string[]): boolean {
  const names = headers.map(compact);
  const has = (list: readonly string[]) => list.some((n) => names.includes(compact(n)));
  return names.some((n) => PLANNING_MARKS.has(n)) || (names.some((n) => PLANNING_MEASURES.has(n)) && has(START_NAMES) && has([...END_NAMES, 'echeance']));
}

/** Colonne du numéro de ligne d'un planning (deux numéros différents : deux tâches, même sous le même nom) ; -1 sans planning ou sans numéro. */
export function planningRowNumber(headers: readonly string[]): number {
  return isPlanning(headers) ? headers.findIndex((h) => ROW_NUMBERS.has(normalizeLabel(h))) : -1;
}

/** `externalKey` : ajoute la cible « Clé externe » (assistant d'import) ; les connecteurs ne la demandent pas. */
export function importTargets(def: MethodDefinition, type: ObjectTypeDef, opts: { externalKey?: boolean } = {}): ImportTargetOption[] {
  const targets: ImportTargetOption[] = [
    { key: 'title', label: 'Titre', kind: 'title', fieldType: null, required: true, values: [] },
    { key: 'ref', label: 'Référence (rapprochement)', kind: 'ref', fieldType: null, required: false, values: [] },
  ];
  if (opts.externalKey) targets.push({ key: 'externalKey', label: 'Clé externe (numéro de ticket de l’outil)', kind: 'ref', fieldType: null, required: false, values: [] });
  const workflow = findWorkflow(def, type.key);
  if (workflow) {
    targets.push({ key: 'state', label: 'Statut', kind: 'state', fieldType: null, required: false, values: workflow.states.map((s) => ({ key: s.key, label: s.label })) });
  }
  if (def.phases.length) {
    targets.push({ key: 'phase', label: 'Étape', kind: 'phase', fieldType: null, required: false, values: def.phases.map((p) => ({ key: p.key, label: p.label })) });
  }
  for (const f of type.fields) {
    if (f.formula || f.type === 'file') continue; // champ calculé, ou fichier à joindre dans la fiche (D-731) : jamais importé
    targets.push({
      key: `field:${f.key}`,
      label: f.label,
      kind: 'field',
      fieldType: f.type,
      required: !!f.required,
      values: (f.options ?? []).map((o) => ({ key: o.key, label: o.label })),
    });
  }
  return targets;
}

/**
 * Propose une cible par colonne : libellé identique (sans accents ni casse), puis clé, puis synonymes génériques, puis intitulés d'un
 * planning pour les champs encore sans colonne. Le nom exact d'un champ n'est jamais pris pour le synonyme d'un autre (D-853). Une cible
 * n'est proposée qu'une fois (première colonne correspondante). `titleLabel` : nom du titre propre au type d'élément, reconnu avant tout,
 * où qu'il soit dans le tableau.
 */
export function suggestMapping(headers: string[], targets: ImportTargetOption[], titleLabel?: string): string[] {
  const used = new Set<string>();
  const byName = new Map<string, string>();
  const planning = isPlanning(headers);
  const proposed = headers.map(() => '');
  const add = (namesOf: (t: ImportTargetOption) => string[]) => {
    for (const t of targets) for (const name of namesOf(t).map(normalizeLabel)) if (name && !byName.has(name)) byName.set(name, t.key);
  };
  const propose = () =>
    headers.forEach((h, i) => {
      const name = normalizeLabel(h);
      const target = byName.get(name);
      if (proposed[i] || !target || used.has(target) || (planning && UNSURE_IN_PLANNING.has(name))) return;
      used.add(target);
      proposed[i] = target;
    });
  add((t) => (t.kind === 'title' && titleLabel ? [titleLabel] : []));
  propose();
  add((t) => [t.label]);
  add((t) => [t.kind === 'field' ? t.key.slice(6).replace(/_/g, ' ') : t.key]);
  add((t) => SYNONYMS[t.key] ?? []);
  propose();
  const names = headers.map(compact);
  for (const t of targets) {
    if (used.has(t.key)) continue;
    // Une colonne au nom d'un autre champ (« Fin » d'une campagne) lui est laissée.
    const free = (i: number) => proposed[i] === '' && (byName.get(normalizeLabel(headers[i]!)) ?? t.key) === t.key;
    const at = (PLANNING_NAMES[t.key] ?? []).map((name) => names.findIndex((n, i) => n === compact(name) && free(i))).find((i) => i >= 0);
    if (at !== undefined) proposed[at] = t.key;
  }
  return proposed;
}

/**
 * Plus court chemin dans le workflow de `from` à `to` (transitions déclarées ; libre si aucune transition).
 * Retourne les états successifs après `from` (vide si `from === to`), ou `null` si `to` n'est pas atteignable.
 * Les conditions des transitions sont contrôlées par le noyau à l'exécution, pas ici.
 */
export function statePath(workflow: WorkflowDef, from: string | null, to: string): string[] | null {
  if (from === to) return [];
  if (!workflow.states.some((s) => s.key === to)) return null;
  if (!workflow.transitions) return [to];
  const previous = new Map<string, string | null>([[from ?? '', null]]);
  const queue: (string | null)[] = [from];
  while (queue.length) {
    const s = queue.shift()!;
    for (const t of workflow.transitions) {
      if (!(t.from === '*' || (s !== null && t.from.includes(s)))) continue;
      if (previous.has(t.to)) continue;
      previous.set(t.to, s);
      if (t.to === to) {
        const path: string[] = [];
        let cur: string | null = to;
        while (cur !== null && cur !== (from ?? '')) {
          path.unshift(cur);
          cur = previous.get(cur) ?? null;
        }
        return path;
      }
      queue.push(t.to);
    }
  }
  return null;
}
