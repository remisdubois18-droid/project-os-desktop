/**
 * Insertion d'un élément de pack dans un brouillon de méthode (ADR G-2, contrat `StudioDraftContext`) : rend un
 * **brouillon complet modifié**, construit avec les aides du Studio en lecture seule (`workflowFromModel`, `enableForm`,
 * `addSection`, `placeField`, `updateSection`) et la correspondance des champs de `remap.ts` (`planFields`), puis validé
 * par le juge d'un brouillon (`validateMethodDraft`, SM-13 : un brouillon déclaré au format 1 peut porter un membre du format 2,
 * l'écran n'ayant pas à connaître le numéro de format). Une insertion
 * qui rendrait le brouillon invalide rend ses problèmes et aucune définition. Rien d'existant n'est modifié, déplacé
 * ni retiré : chaque écart est expliqué dans `notes`.
 */
import type { Issue } from '../contracts/errors';
import type { MethodDefinition, ObjectTypeDef, TransitionDef, WorkflowDef, WorkflowStateDef } from '../contracts/method';
import { conditionFields } from '../domain/conditions';
import { validateMethodDraft } from '../domain/method-validation';
import { reservationWords } from '../domain/passage-who';
import { plural } from '../domain/text';
import { uniqueKey } from '../studio/editing';
import { addSection, enableForm, placeField, updateSection } from '../studio/form-layout';
import { workflowFromModel } from '../studio/workflow-models';
import type { FormElement, WorkflowElement } from './format';
import { citedByTransition, enteredInputs, fieldClosure, planFields, remapTransition, remapWorkflow, workflowFieldKeys, type FieldPlan } from './remap';

export interface InsertResult {
  /** Brouillon modifié et valide ; `null` si l'insertion est refusée. */
  definition: MethodDefinition | null;
  /** Problèmes de validation du brouillon résultant (refus). */
  issues: Issue[];
  /** Ce qui a été fait ou laissé de côté, en français. */
  notes: string[];
}

function finish(def: MethodDefinition, notes: string[]): InsertResult {
  const v = validateMethodDraft(def);
  if (v.issues.length > 0 || !v.definition) return { definition: null, issues: v.issues, notes };
  return { definition: def, issues: [], notes };
}

function planNotes(plan: FieldPlan, labelOf: (k: string) => string, typeLabel: string): string[] {
  const notes: string[] = [];
  // Deux champs du pack de même libellé : la reprise d'une insertion à l'autre peut les intervertir (revue R2-G-2).
  const labels = [...plan.map.keys()].map(labelOf);
  const twice = [...new Set(labels.filter((l, i) => labels.indexOf(l) !== i))];
  if (twice.length) notes.push(`Attention : plusieurs champs de l’ensemble s’appellent ${twice.map((l) => `« ${l} »`).join(', ')} : vérifiez à quels champs ils correspondent.`);
  if (plan.reused.length) notes.push(`Champs réutilisés dans « ${typeLabel} » : ${plan.reused.map(labelOf).join(', ')}.`);
  if (plan.added.length) notes.push(`Champs ajoutés à « ${typeLabel} » : ${plan.added.map((f) => `${f.label} (${f.key})`).join(', ')}.`);
  for (const s of plan.skipped) notes.push(`Champ « ${s.label} » non inséré : ${s.reason}.`);
  const inputs = enteredInputs(plan.added);
  if (inputs.length) notes.push(`Champs à renseigner pour les calculs : ${inputs.map((f) => f.label).join(', ')}.`);
  return notes;
}

function withType(def: MethodDefinition, type: ObjectTypeDef): MethodDefinition {
  return { ...def, objectTypes: def.objectTypes.map((t) => (t.key === type.key ? type : t)) };
}

/**
 * Rôles de projet à qui les passages insérés sont réservés (D-631) : celui de même nom est repris, sinon il est ajouté. Rend la méthode et les
 * passages qui citent ses propres rôles.
 */
function withRoles(def: MethodDefinition, element: WorkflowElement, transitions: TransitionDef[], notes: string[]): { def: MethodDefinition; transitions: TransitionDef[] } {
  const cited = new Set(transitions.flatMap((t) => t.roles ?? []));
  const mine = [...(def.projectRoles ?? [])];
  const map = new Map<string, string>();
  const added: string[] = [];
  for (const r of element.roles ?? []) {
    if (!cited.has(r.key)) continue;
    let own = mine.find((x) => sameLabel(x.label, r.label));
    if (!own) {
      own = { ...r, key: mine.some((x) => x.key === r.key) ? uniqueKey(r.label, mine.map((x) => x.key)) : r.key };
      mine.push(own);
      added.push(r.label);
    }
    map.set(r.key, own.key);
  }
  if (map.size === 0) return { def, transitions };
  if (added.length) notes.push(`Rôles de projet ajoutés, car des passages leur sont réservés : ${added.join(', ')}.`);
  return { def: { ...def, projectRoles: mine }, transitions: transitions.map((t) => (t.roles ? { ...t, roles: [...new Set(t.roles.map((k) => map.get(k) ?? k))] } : t)) };
}
const sameLabel = (a: string, b: string): boolean => a.trim().toLocaleLowerCase('fr') === b.trim().toLocaleLowerCase('fr');

/* ------------------------------------------------------------------------------ Formulaire */

/**
 * Formulaire du pack dans un type existant : champs réutilisés ou copiés, puis une section par section du pack
 * (après les sections existantes). Un type sans mise en page est d'abord organisé en une section qui reprend ses
 * champs, dans leur ordre. Un champ réutilisé déjà placé reste dans sa section.
 */
export function insertForm(draft: MethodDefinition, element: FormElement, targetTypeKey: string): InsertResult {
  const original = draft.objectTypes.find((t) => t.key === targetTypeKey);
  if (!original) return { definition: null, issues: [{ message: `Type d’élément inconnu : ${targetTypeKey}.` }], notes: [] };
  const typeKeys = draft.objectTypes.map((t) => t.key);
  // Premier plan : écarte les champs impossibles (références sans type, copies calculées qui en dépendent). Plan
  // définitif : fermeture des champs encore placés dans une section, donc aucune copie que plus rien ne cite
  // (revue LG3-3) ; les écarts du premier plan restent expliqués.
  const first = planFields(element.fields, original, typeKeys);
  const dropped = new Set(first.skipped.map((x) => x.key));
  const placedKeys = element.form.sections.flatMap((sec) => sec.fields).filter((k) => !dropped.has(k));
  const plan: FieldPlan = { ...planFields(fieldClosure(placedKeys, element.fields), original, typeKeys), skipped: first.skipped };
  const labelOf = (k: string) => element.fields.find((f) => f.key === k)?.label ?? k;
  const notes = planNotes(plan, labelOf, original.label);
  // Champ du pack ni placé ni nécessaire à une formule placée (pack modifié à la main) : ignoré, et dit (revue LG4-4).
  const needed = new Set(fieldClosure(placedKeys, element.fields).map((f) => f.key));
  for (const f of element.fields) {
    if (!needed.has(f.key) && !dropped.has(f.key)) notes.push(`Champ « ${f.label} » de l’ensemble non placé dans une section : ignoré.`);
  }
  let type = enableForm(original);
  if (!original.form && type.form) notes.push(`Les champs existants de « ${original.label} » sont regroupés dans la section « ${type.form.sections[0]!.label} ».`);
  const alreadyPlaced = new Set((type.form?.sections ?? []).flatMap((s) => s.fields));
  type = { ...type, fields: [...type.fields, ...plan.added] };
  for (const section of element.form.sections) {
    const keys = section.fields.map((k) => plan.map.get(k)).filter((k): k is string => k !== undefined);
    const kept = keys.filter((k) => !alreadyPlaced.has(k));
    const left = keys.filter((k) => alreadyPlaced.has(k));
    if (left.length) notes.push(`Section « ${section.label} » : ${left.map((k) => type.fields.find((f) => f.key === k)?.label ?? k).join(', ')} ${left.length > 1 ? 'restent' : 'reste'} dans sa section actuelle.`);
    if (kept.length === 0) {
      // Message exact même pour une section mixte : champs écartés et champs déjà placés (revue LG4-1).
      notes.push(
        keys.length === 0
          ? `Section « ${section.label} » non créée : ses champs ne sont pas insérés.`
          : keys.length < section.fields.length
            ? `Section « ${section.label} » non créée : ses champs sont déjà placés ou ne sont pas insérés.`
            : `Section « ${section.label} » non créée : tous ses champs sont déjà placés.`,
      );
      continue;
    }
    const before = type.form?.sections.length ?? 0;
    type = addSection(type, section.label, [kept[0]!]);
    const created = type.form!.sections[before];
    if (!created) continue;
    for (const k of kept.slice(1)) type = placeField(type, k, created.key);
    type = updateSection(type, created.key, { description: section.description, collapsed: section.collapsed });
    notes.push(`Section « ${section.label} » ajoutée (${plural(kept.length, 'champ', 'champs')}).`);
  }
  return finish(withType(draft, type), notes);
}

/* ------------------------------------------------------------------------------- Workflow */

/** La transition teste la catégorie de l'état (`category` sans vrai champ de cette clé dans le pack). */
function usesPseudoCategory(t: TransitionDef, element: WorkflowElement): boolean {
  return !element.fields.some((f) => f.key === 'category') && (t.conditions ?? []).some((c) => conditionFields(c).includes('category'));
}

/**
 * Workflow du pack comme nouveau workflow du brouillon (clé nouvelle, libellé choisi, `workflowFromModel`).
 * `typeKey` : type **sans workflow** à qui l'attribuer ; ses champs reçoivent ceux que citent les conditions.
 */
export function insertWorkflow(draft: MethodDefinition, element: WorkflowElement, options: { label: string; typeKey?: string | undefined }): InsertResult {
  const { key: _key, label: _label, ...body } = element.workflow;
  let wf = workflowFromModel(draft.workflows, { id: 'pack', label: element.workflow.label, description: '', workflow: body }, options.label || element.workflow.label);
  const notes = [`Statuts « ${wf.label} » ajoutés (nom court ${wf.key}).`];
  let def: MethodDefinition = { ...draft, workflows: [...draft.workflows, wf] };
  if (options.typeKey) {
    const type = draft.objectTypes.find((t) => t.key === options.typeKey);
    if (!type) return { definition: null, issues: [{ message: `Type d’élément inconnu : ${options.typeKey}.` }], notes };
    if (type.workflow) {
      return {
        definition: null,
        issues: [{ message: `Le type « ${type.label} » a déjà des statuts : ils ne sont pas remplacés. Choisissez « Compléter des statuts existants ».` }],
        notes,
      };
    }
    const typeKeys = draft.objectTypes.map((t) => t.key);
    const first = planFields(element.fields, type, typeKeys);
    // Transition qui cite un champ écarté (référence vers un type absent, copie calculée qui en dépend…) : non ajoutée,
    // sa condition testerait sinon un champ sans rapport de même clé (revue R2-G-1).
    const dropped = new Set(first.skipped.map((x) => x.key));
    if (dropped.size > 0 && wf.transitions) {
      const label = (k: string) => element.workflow.states.find((st) => st.key === k)?.label ?? k;
      wf = {
        ...wf,
        transitions: wf.transitions.filter((t) => {
          const cited = citedByTransition(t).filter((k) => dropped.has(k));
          if (cited.length) notes.push(`Transition ${t.from === '*' ? 'tout statut' : t.from.map(label).join(', ')} → ${label(t.to)} non ajoutée : elle cite un champ non inséré (${cited.join(', ')}).`);
          return cited.length === 0;
        }),
      };
    }
    // Plan définitif sur les seuls champs encore cités par les transitions gardées : aucune copie orpheline (LG3-3).
    const stillCited = workflowFieldKeys(wf, element.fields);
    const plan: FieldPlan = { ...planFields(fieldClosure(stillCited, element.fields), type, typeKeys), skipped: first.skipped };
    notes.push(...planNotes(plan, (k) => element.fields.find((f) => f.key === k)?.label ?? k, type.label));
    // Champ du pack cité par aucune transition gardée (ni nécessaire à leurs formules) : ignoré, et dit, comme pour un
    // formulaire (revue LG5-2) ; un champ écarté n'a que la note de son écart.
    const neededWf = new Set(fieldClosure(stillCited, element.fields).map((f) => f.key));
    for (const f of element.fields) {
      if (!neededWf.has(f.key) && !dropped.has(f.key)) notes.push(`Champ « ${f.label} » de l’ensemble cité par aucune transition gardée : ignoré.`);
    }
    wf = remapWorkflow(wf, plan.map);
    if (type.fields.some((f) => f.key === 'category') && (element.workflow.transitions ?? []).some((t) => usesPseudoCategory(t, element))) {
      notes.push(`Attention : des conditions testent la catégorie du statut, mais « ${type.label} » a un champ « category » : elles testeront ce champ (règle du noyau). Vérifiez-les.`);
    }
    def = {
      ...def,
      workflows: def.workflows.map((w) => (w.key === wf.key ? wf : w)),
      objectTypes: def.objectTypes.map((t) => (t.key === type.key ? { ...t, fields: [...t.fields, ...plan.added], workflow: wf.key } : t)),
    };
    notes.push(`Statuts attribués au type « ${type.label} ».`);
  } else if (workflowFieldKeys(wf).length > 0) {
    notes.push('Ses conditions citent des champs : attribuez-le à un type qui les porte.');
  }
  if (wf.transitions) {
    const r = withRoles(def, element, wf.transitions, notes);
    def = { ...r.def, workflows: r.def.workflows.map((w) => (w.key === wf.key ? { ...wf, transitions: r.transitions } : w)) };
  }
  return finish(def, notes);
}

/* ------------------------------------------------------------------ Compléter un workflow */

export interface WorkflowComparison {
  /** États du pack absents du workflow cible. */
  missingStates: WorkflowStateDef[];
  /** États présents des deux côtés avec un libellé, une catégorie ou un blocage différents (information). */
  differingStates: { key: string; target: WorkflowStateDef; pack: WorkflowStateDef }[];
  /** Transitions du pack absentes du workflow cible (même départ et même arrivée), avec leur identifiant. */
  missingTransitions: { id: string; transition: TransitionDef; description: string }[];
  /** Le workflow cible est libre : des transitions déclarées le restreindraient ; elles ne sont pas proposées. */
  targetIsFree: boolean;
}

const fromKey = (t: TransitionDef) => (t.from === '*' ? '*' : [...t.from].sort().join(','));
export const transitionId = (t: TransitionDef) => `${fromKey(t)}>${t.to}`;

export function compareWorkflow(target: WorkflowDef, element: WorkflowElement): WorkflowComparison {
  const pack = element.workflow;
  const label = (k: string) => pack.states.find((s) => s.key === k)?.label ?? target.states.find((s) => s.key === k)?.label ?? k;
  const missingStates = pack.states.filter((s) => !target.states.some((t) => t.key === s.key));
  const differingStates = pack.states
    .map((s) => ({ key: s.key, pack: s, target: target.states.find((t) => t.key === s.key)! }))
    .filter((x) => x.target && (x.target.label !== x.pack.label || x.target.category !== x.pack.category || !!x.target.blocked !== !!x.pack.blocked));
  const existing = new Set((target.transitions ?? []).map(transitionId));
  const missingTransitions = target.transitions
    ? (pack.transitions ?? [])
        .filter((t) => !existing.has(transitionId(t)))
        .map((t) => ({
          id: transitionId(t),
          transition: t,
          description: `${t.from === '*' ? 'tout statut' : t.from.map(label).join(', ')} → ${label(t.to)}${t.label ? ` (« ${t.label} »)` : ''}${t.conditions?.length ? ', avec conditions' : ''}${reservationWords(t, element.roles ?? []).map((x) => `, ${x}`).join('')}`,
        }))
    : [];
  return { missingStates, differingStates, missingTransitions, targetIsFree: !target.transitions };
}

/**
 * Ajoute au workflow cible les états et transitions **choisis** (jamais de retrait ni de modification). Les champs cités
 * par les conditions des transitions choisies sont apportés à chaque type qui utilise le workflow ; une transition dont
 * les champs n'auraient pas la même clé dans tous ces types n'est pas ajoutée.
 */
export function completeWorkflow(
  draft: MethodDefinition,
  workflowKey: string,
  element: WorkflowElement,
  chosen: { states: string[]; transitions: string[] },
): InsertResult {
  const target = draft.workflows.find((w) => w.key === workflowKey);
  if (!target) return { definition: null, issues: [{ message: `Statuts inconnus : ${workflowKey}.` }], notes: [] };
  const cmp = compareWorkflow(target, element);
  const notes: string[] = [];
  const states = [...target.states, ...cmp.missingStates.filter((s) => chosen.states.includes(s.key)).map(({ at: _at, ...s }) => s)];
  const known = new Set(states.map((s) => s.key));
  let def = draft;
  const users = draft.objectTypes.filter((t) => t.workflow === workflowKey);
  const typeKeys = draft.objectTypes.map((x) => x.key);
  const citedBy = (t: TransitionDef) => new Set(citedByTransition(t).filter((k) => element.fields.some((f) => f.key === k)));
  // 1. Transitions choisies dont les états existent.
  const selected = cmp.missingTransitions.filter((x) => chosen.transitions.includes(x.id)).filter((m) => {
    const t = m.transition;
    const from = t.from === '*' ? '*' : t.from.filter((k) => known.has(k));
    const ok = known.has(t.to) && (from === '*' || from.length > 0);
    if (!ok) notes.push(`Transition ${m.description} non ajoutée : ses statuts ne sont pas dans ce jeu de statuts.`);
    // Pseudo-champ `category` du pack contre vrai champ `category` d'un type : le sens changerait (revue R1-G-4).
    if (ok && usesPseudoCategory(t, element) && users.some((u) => u.fields.some((f) => f.key === 'category'))) {
      notes.push(`Transition ${m.description} non ajoutée : elle teste la catégorie du statut, mais un type de ces statuts a un champ « category » qui changerait son sens.`);
      return false;
    }
    return ok;
  });
  // 2. Champs des transitions retenues, planifiés une seule fois par type utilisateur (M2-G-1) ; l'accord des clés entre
  //    types est vérifié sur le plan DÉFINITIF : la première transition en désaccord est retirée, puis le plan est refait,
  //    jusqu'à ce que plus rien ne change (revue R1-G-2 : retirer une transition peut changer les suffixes des autres).
  const plan = (keys: Set<string>) => {
    const needed = fieldClosure([...keys], element.fields);
    return users.map((u) => ({ u, plan: planFields(needed, def.objectTypes.find((x) => x.key === u.key)!, typeKeys) }));
  };
  type Plans = ReturnType<typeof plan>;
  /** Plans de l'ensemble et clés en désaccord entre types (ou citées sans type utilisateur). */
  const check = (set: typeof selected): { plans: Plans; disagree: Set<string> } => {
    const cited = new Set(set.flatMap((m) => [...citedBy(m.transition)]));
    const ps = plan(cited);
    const disagree = new Set(
      [...cited].filter((k) => ps.length === 0 || ps.some((p) => p.plan.map.get(k) === undefined || p.plan.map.get(k) !== ps[0]!.plan.map.get(k))),
    );
    return { plans: ps, disagree };
  };
  const inOrder = (set: Set<(typeof selected)[number]>) => selected.filter((m) => set.has(m));
  const keptSet = new Set(selected);
  // Une seule transition retirée par ronde (la première en désaccord, dans l'ordre du pack) : son retrait peut rendre
  // l'accord aux autres, dont les suffixes dépendaient de ses champs (revue de la relance 2, essai MR9).
  for (;;) {
    const { disagree } = check(inOrder(keptSet));
    const first = inOrder(keptSet).find((m) => [...citedBy(m.transition)].some((k) => disagree.has(k)));
    if (!first) break;
    keptSet.delete(first);
  }
  // Le résultat dépendait de l'ordre (revue LG3-2) : chaque transition retirée est réessayée, une à une, avec celles
  // gardées ; elle revient si l'accord tient toujours. Nouveau passage tant qu'une transition revient.
  for (let changed = true; changed; ) {
    changed = false;
    for (const m of selected) {
      if (keptSet.has(m)) continue;
      const trial = new Set(keptSet).add(m);
      if (check(inOrder(trial)).disagree.size === 0) {
        keptSet.add(m);
        changed = true;
      }
    }
  }
  const kept = inOrder(keptSet);
  const { plans } = check(kept);
  for (const m of selected) {
    if (keptSet.has(m)) continue;
    notes.push(
      users.length === 0
        ? `Transition ${m.description} non ajoutée : ses conditions citent des champs et aucun type n’utilise ces statuts.`
        : `Transition ${m.description} non ajoutée : ses champs n’auraient pas le même nom court dans tous les types de ces statuts.`,
    );
  }
  // 3. Plan définitif (vérifié ci-dessus), appliqué une fois.
  const keptCited = new Set(kept.flatMap((m) => [...citedBy(m.transition)]));
  let map: Map<string, string> = new Map();
  if (keptCited.size > 0) {
    map = plans[0]!.plan.map;
    for (const { u, plan: pl } of plans) {
      if (pl.added.length) {
        const cur = def.objectTypes.find((x) => x.key === u.key)!;
        def = withType(def, { ...cur, fields: [...cur.fields, ...pl.added] });
      }
      notes.push(...planNotes(pl, (k) => element.fields.find((f) => f.key === k)?.label ?? k, u.label));
    }
  }
  const added: TransitionDef[] = kept.map((m) => {
    const t = m.transition;
    const from = t.from === '*' ? '*' : t.from.filter((k) => known.has(k));
    notes.push(`Transition ${m.description} ajoutée.`);
    return remapTransition({ ...t, from }, map);
  });
  const addedStates = states.length - target.states.length;
  if (addedStates) notes.unshift(`Statuts ajoutés : ${states.slice(target.states.length).map((s) => s.label).join(', ')}.`);
  if (!addedStates && !added.length) notes.push('Aucun ajout fait : les statuts sont inchangés.');
  const r = withRoles(def, element, added, notes);
  def = r.def;
  const next: WorkflowDef = { ...target, states, ...(target.transitions ? { transitions: [...target.transitions, ...r.transitions] } : {}) };
  def = { ...def, workflows: def.workflows.map((w) => (w.key === workflowKey ? next : w)) };
  return finish(def, notes);
}
