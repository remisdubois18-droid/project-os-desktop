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
    targets.push({ key: 'phase', label: 'Phase', kind: 'phase', fieldType: null, required: false, values: def.phases.map((p) => ({ key: p.key, label: p.label })) });
  }
  for (const f of type.fields) {
    if (f.formula) continue; // champ calculé : jamais importé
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

/** Champs calculés du type (signalés si une colonne porte leur nom : ils ne s'importent pas). */
export function computedFieldLabels(type: ObjectTypeDef): string[] {
  return type.fields.filter((f) => !!f.formula).map((f) => f.label);
}

/**
 * Propose une cible par colonne : libellé ou clé identiques (sans accents ni casse), puis synonymes génériques.
 * Une cible n'est proposée qu'une fois (première colonne correspondante).
 */
export function suggestMapping(headers: string[], targets: ImportTargetOption[]): string[] {
  const used = new Set<string>();
  const byName = new Map<string, string>();
  for (const t of targets) {
    for (const name of [t.label, t.kind === 'field' ? t.key.slice(6).replace(/_/g, ' ') : t.key, ...(SYNONYMS[t.key] ?? [])]) {
      const k = normalizeLabel(name);
      if (k && !byName.has(k)) byName.set(k, t.key);
    }
  }
  return headers.map((h) => {
    const target = byName.get(normalizeLabel(h));
    if (!target || used.has(target)) return '';
    used.add(target);
    return target;
  });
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
