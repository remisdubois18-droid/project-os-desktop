/**
 * Simulation d'une méthode avant publication (UC-12) : fonction pure, déterministe.
 *
 * Règles (chacune testée dans tests/unit/studio-simulation.test.ts) :
 * - `unreachable_state`   état jamais atteint depuis l'état initial ;
 * - `dead_end`            état atteignable sans aucune sortie, hors catégories « terminé » et « annulé » ;
 * - `method_check` « à vérifier » de la méthode (étape sans point, document jamais demandé, règle sans effet…, SM-24 ; deux
 *                   étapes de même nom, STU-07) ;
 * - `impossible_condition` transition dont les conditions ne peuvent jamais être remplies ;
 * - `trapped_cycle`       cycle d'états d'où aucun état final n'est atteignable ;
 * - `no_final_state`      workflow sans état de catégorie « terminé » ou « annulé » ;
 * - `unused_workflow`     workflow utilisé par aucun type d'objet ;
 * - `type_without_view`   type d'objet affiché dans aucune vue ;
 * - `unusable_view`       vue qui ne peut rien montrer d'utile (liste sans colonne, Kanban à un seul état) ;
 * - `free_board`          vue Kanban dont aucun type n'a d'étapes (tableau libre) : information, jamais une alerte ;
 * - `impossible_rule`     contrôle de cohérence (UC-11) jamais satisfait : bloquant, il interdit tout enregistrement ;
 * - `formula_problem`     formule de champ calculé dont le résultat serait toujours vide ou incohérent (UC-11) ;
 * - `form_section`        mise en page de formulaire (UC-08) déroutante : sections de même intitulé (alerte), toutes
 *                         repliées ou champ obligatoire dans une section repliée (information).
 * - `field_condition`     champ jamais affiché ou jamais exigé : sa condition (D-595) ne peut pas être vraie ;
 * - `gone_value`          condition qui cite un statut ou un choix retiré, sans être impossible pour autant ;
 * - `project_role`        rôle de projet jamais cité, étape sans rôle pilote (information) ; jalon à approbation réservée sans
 *                         délégataire prévu (alerte « à vérifier », jamais bloquante ; mandat D-288, jalons-suites :
 *                         `reservedWithoutDelegateFindings`).
 * Les prérequis de jalon (phases et clôture) jamais remplissables sont signalés sous `impossible_condition`
 * (`milestone-editing.ts`, stu-T1).
 *
 * Les transitions dont les conditions sont impossibles ne comptent pas dans l'accessibilité, sauf si elles
 * sont dérogeables (UC-11) : un prérequis impossible rend donc aussi visibles les états qu'il isole.
 * La simulation ne remplace pas la validation (`validateMethodDefinition`) : elle suppose une
 * définition structurellement valide et signale des *alertes* à confirmer, non des erreurs.
 */
import { foldText } from '../domain/text';
import type { Condition, FieldDef, MethodDefinition, ObjectTypeDef, TransitionDef, WorkflowDef } from '../contracts/method';
import { boardMode } from '../domain/board';
import { interpretMethod, type PointModel } from '../domain/method-reader';
import { milestoneDelegateRoles } from '../domain/role-absence';
import { goneValues, impossibleReasons, unknownFields, type GoneValue } from './condition-analysis';
import { duplicateStepLabels } from './editing';
import { checkExpression } from './expression-editing';
import { milestoneProblems, projectRoleUsed } from './milestone-editing';

/**
 * Remarque unique sur un tableau libre (vue Kanban dont aucun type n'a d'étapes ; D1B, E1-METHODE-GUIDEE) : reprise telle quelle par
 * la règle `free_board`, l'assistant de création, l'onglet des vues et l'essai. Elle n'affirme rien du tableau de bord ni des
 * rappels : une méthode écrite à la main peut donner une échéance au type d'un tableau libre.
 */
export const FREE_BOARD_MESSAGE = 'Tableau libre : les colonnes ne sont pas fixées par la méthode, chaque projet crée les siennes ; déplacer une carte ne la termine pas.';

export const SIMULATION_RULES = [
  'unreachable_state',
  'dead_end',
  'impossible_condition',
  'trapped_cycle',
  'no_final_state',
  'unused_workflow',
  'type_without_view',
  'unusable_view',
  'empty_rollup',
  'free_board',
  'impossible_rule',
  'formula_problem',
  'field_condition',
  'gone_value',
  'form_section',
  'project_role',
  'method_check',
] as const;
export type SimulationRule = (typeof SIMULATION_RULES)[number];

/** `warning` : défaut probable de la méthode ; `info` : point d'attention. */
export type SimulationSeverity = 'warning' | 'info';

export interface SimulationFinding {
  rule: SimulationRule;
  severity: SimulationSeverity;
  /** Chemin dans la définition (même notation que la validation), pour naviguer vers l'élément. */
  path: string;
  message: string;
}

export interface SimulationReport {
  findings: SimulationFinding[];
  /** Nombre d'alertes de gravité `warning`. */
  warnings: number;
}

const FINAL = new Set(['done', 'cancelled']);

function fromStates(t: TransitionDef, workflow: WorkflowDef): string[] {
  return t.from === '*' ? workflow.states.map((s) => s.key).filter((k) => k !== t.to) : t.from.filter((k) => k !== t.to);
}

/** Arcs utilisables d'un workflow pour un type donné (état → états cibles). */
function usableEdges(workflow: WorkflowDef, type: ObjectTypeDef | null): Map<string, Set<string>> {
  const edges = new Map<string, Set<string>>(workflow.states.map((s) => [s.key, new Set<string>()]));
  const keys = workflow.states.map((s) => s.key);
  if (!workflow.transitions) {
    for (const a of keys) for (const b of keys) if (a !== b) edges.get(a)!.add(b);
    return edges;
  }
  for (const t of workflow.transitions) {
    if (!keys.includes(t.to)) continue;
    if (type !== null && t.typeKeys && !t.typeKeys.includes(type.key)) continue; // transition d'autres types (EC-11)
    for (const from of fromStates(t, workflow)) {
      if (!edges.has(from)) continue;
      const blocked =
        type !== null &&
        !t.derogable &&
        impossibleReasons(t.conditions, { typeLabel: type.label, fields: type.fields, states: workflow.states, fromState: from }).length > 0;
      if (!blocked) edges.get(from)!.add(t.to);
    }
  }
  return edges;
}

function reachableFrom(start: string, edges: Map<string, Set<string>>): Set<string> {
  const seen = new Set<string>([start]);
  const queue = [start];
  while (queue.length > 0) {
    const s = queue.shift()!;
    for (const n of edges.get(s) ?? []) {
      if (!seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  return seen;
}

/** Composantes fortement connexes (Tarjan) du sous-graphe restreint à `nodes`. */
function stronglyConnected(nodes: string[], edges: Map<string, Set<string>>): string[][] {
  const inSet = new Set(nodes);
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const out: string[][] = [];
  let counter = 0;
  const visit = (v: string) => {
    index.set(v, counter);
    low.set(v, counter);
    counter++;
    stack.push(v);
    onStack.add(v);
    for (const w of edges.get(v) ?? []) {
      if (!inSet.has(w)) continue;
      if (!index.has(w)) {
        visit(w);
        low.set(v, Math.min(low.get(v)!, low.get(w)!));
      } else if (onStack.has(w)) {
        low.set(v, Math.min(low.get(v)!, index.get(w)!));
      }
    }
    if (low.get(v) === index.get(v)) {
      const comp: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        comp.push(w);
      } while (w !== v);
      out.push(comp);
    }
  };
  for (const n of nodes) if (!index.has(n)) visit(n);
  return out;
}

function analyzeWorkflow(def: MethodDefinition, wi: number, findings: SimulationFinding[]): void {
  const workflow = def.workflows[wi]!;
  const p = `workflows[${wi}]`;
  const label = (key: string) => workflow.states.find((s) => s.key === key)?.label ?? key;
  const stateIndex = (key: string) => workflow.states.findIndex((s) => s.key === key);
  const users = def.objectTypes.filter((t) => t.workflow === workflow.key);
  const suffix = (type: ObjectTypeDef | null) => (type && users.length > 1 ? ` (type « ${type.label} »)` : '');

  if (users.length === 0) {
    findings.push({ rule: 'unused_workflow', severity: 'info', path: p, message: `Les statuts « ${workflow.label} » ne sont utilisés par aucun type d’élément.` });
  }
  if (!workflow.states.some((s) => FINAL.has(s.category))) {
    findings.push({
      rule: 'no_final_state',
      severity: 'warning',
      path: `${p}.states`,
      message: `Les statuts « ${workflow.label} » n’ont aucun statut de catégorie « terminé » ou « annulé » : les éléments ne peuvent jamais être clos.`,
    });
  }
  if (!workflow.states.some((s) => s.key === workflow.initial)) return; // déjà signalé par la validation

  // Conditions impossibles : pour chaque type, une transition dont aucun état de départ ne permet de la franchir.
  (workflow.transitions ?? []).forEach((t, ti) => {
    for (const type of users) {
      if (t.typeKeys && !t.typeKeys.includes(type.key)) continue; // portée limitée (EC-11)
      const starts = fromStates(t, workflow);
      if (starts.length === 0) continue;
      const perStart = starts.map((from) =>
        impossibleReasons(t.conditions, { typeLabel: type.label, fields: type.fields, states: workflow.states, fromState: from }),
      );
      if (perStart.every((r) => r.length > 0)) {
        const reasons = [...new Set(perStart.flat())];
        const fromText = t.from === '*' ? 'tout statut' : t.from.map(label).join(', ');
        findings.push({
          rule: 'impossible_condition',
          severity: 'warning',
          path: `${p}.transitions[${ti}].conditions`,
          message: `La transition « ${fromText} → ${label(t.to)} »${suffix(type)} ne peut jamais être franchie${t.derogable ? ' autrement que par une exception justifiée' : ''} : ${reasons.join(' ')}`,
        });
      }
    }
  });

  // Accessibilité, impasses et cycles sans issue : par type utilisateur (les conditions dépendent des champs).
  const subjects: (ObjectTypeDef | null)[] = users.length > 0 ? users : [null];
  const reported = new Set<string>();
  const push = (f: SimulationFinding) => {
    const key = `${f.rule}|${f.path}|${f.message}`;
    if (!reported.has(key)) {
      reported.add(key);
      findings.push(f);
    }
  };
  for (const type of subjects) {
    const edges = usableEdges(workflow, type);
    const reachable = reachableFrom(workflow.initial, edges);
    for (const s of workflow.states) {
      if (!reachable.has(s.key)) {
        push({
          rule: 'unreachable_state',
          severity: 'warning',
          path: `${p}.states[${stateIndex(s.key)}]`,
          message: `Le statut « ${s.label} »${suffix(type)} n’est jamais atteint depuis le statut initial « ${label(workflow.initial)} ».`,
        });
      }
    }
    const deadEnds = new Set<string>();
    for (const s of workflow.states) {
      if (!reachable.has(s.key) || FINAL.has(s.category)) continue;
      if ((edges.get(s.key)?.size ?? 0) === 0) {
        deadEnds.add(s.key);
        push({
          rule: 'dead_end',
          severity: 'warning',
          path: `${p}.states[${stateIndex(s.key)}]`,
          message: `Le statut « ${s.label} »${suffix(type)} est une impasse : aucun passage n’en part alors qu’il n’est ni terminé ni annulé.`,
        });
      }
    }
    const finals = workflow.states.filter((s) => FINAL.has(s.category)).map((s) => s.key);
    if (finals.length === 0) continue;
    const canFinish = new Set<string>(finals);
    let grew = true;
    while (grew) {
      grew = false;
      for (const [from, targets] of edges) {
        if (!canFinish.has(from) && [...targets].some((t) => canFinish.has(t))) {
          canFinish.add(from);
          grew = true;
        }
      }
    }
    const trapped = [...reachable].filter((k) => !canFinish.has(k) && !deadEnds.has(k));
    for (const comp of stronglyConnected(trapped, edges)) {
      if (comp.length < 2) continue;
      const ordered = comp.sort((a, b) => stateIndex(a) - stateIndex(b));
      push({
        rule: 'trapped_cycle',
        severity: 'warning',
        path: `${p}.states[${stateIndex(ordered[0]!)}]`,
        message: `Les statuts ${ordered.map((k) => `« ${label(k)} »`).join(', ')}${suffix(type)} forment un cycle sans issue : aucun statut terminé ou annulé n’est atteignable.`,
      });
    }
  }
}

/** Mise en page du formulaire (UC-08) : sections déroutantes pour la personne qui remplit la fiche. */
function analyzeForm(t: ObjectTypeDef, i: number, findings: SimulationFinding[]): void {
  const sections = t.form!.sections;
  const norm = (label: string) => label.trim().toLowerCase();
  const counts = new Map<string, number>();
  for (const s of sections) counts.set(norm(s.label), (counts.get(norm(s.label)) ?? 0) + 1);
  sections.forEach((s, j) => {
    const path = `objectTypes[${i}].form.sections[${j}]`;
    if ((counts.get(norm(s.label)) ?? 0) > 1) {
      findings.push({ rule: 'form_section', severity: 'warning', path, message: `Plusieurs sections du formulaire de « ${t.label} » s’intitulent « ${s.label} ».` });
    }
    const required = s.fields.map((k) => t.fields.find((f) => f.key === k)).filter((f) => f?.required);
    if (s.collapsed && required.length > 0) {
      findings.push({
        rule: 'form_section',
        severity: 'info',
        path,
        message: `La section repliée « ${s.label} » (type « ${t.label} ») contient un champ obligatoire (${required.map((f) => f!.label).join(', ')}) : elle ne s’ouvrira qu’en cas d’erreur.`,
      });
    }
  });
  const placed = new Set(sections.flatMap((s) => s.fields));
  if (sections.every((s) => s.collapsed) && t.fields.every((f) => placed.has(f.key))) {
    findings.push({ rule: 'form_section', severity: 'info', path: `objectTypes[${i}].form`, message: `Toutes les sections du formulaire de « ${t.label} » sont repliées : la fiche s’ouvre sans champ visible.` });
  }
}

/**
 * Jalons à approbation réservée sans délégataire prévu (mandat D-288, tranche jalons-suites, EXT-A-4 ; D-297) : si le titulaire du rôle
 * décideur est absent, personne ne pourra décider. Avertissement « à vérifier » (règle `project_role`), **jamais bloquant** : la barre
 * de publication (`isPublicationBar`, `barIssues`) ne le lit pas. Délégataires prévus : règle unique `milestoneDelegateRoles`, lue sur
 * le modèle interprété (sortie d'étape, points, clôture), dans l'ordre de la méthode.
 */
export function reservedWithoutDelegateFindings(def: MethodDefinition): SimulationFinding[] {
  const model = interpretMethod(def);
  const roleLabel = (key: string) => (def.projectRoles ?? []).find((r) => r.key === key)?.label ?? key;
  const out: SimulationFinding[] = [];
  const check = (m: PointModel | null, path: string, name: string) => {
    if (m?.approval !== 'reserved' || !m.deciderRole || milestoneDelegateRoles(m, m.deciderRole).length > 0) return;
    out.push({
      rule: 'project_role',
      severity: 'warning',
      path,
      message: `${name} est réservé au rôle « ${roleLabel(m.deciderRole)} » sans aucun délégataire prévu : si le titulaire est absent, personne ne pourra décider. Prévoyez un délégataire si besoin.`,
    });
  };
  model.phases.forEach((ph, i) => {
    check(ph.exit, `phases[${i}].exit`, `Le jalon de sortie de l’étape « ${ph.phase.label} »`);
    ph.points.forEach((pt, j) => check(pt, `phases[${i}].points[${j}]`, `Le point « ${pt.label ?? ''} »`));
  });
  check(model.closure, 'closure', 'Le jalon de clôture');
  return out;
}

/** Conditions qui citent un statut ou un choix retiré de la méthode (studiv-3) ; déjà dites impossibles, elles ne sont pas signalées deux fois. */
function goneValueFindings(def: MethodDefinition, findings: SimulationFinding[]): void {
  const told = findings.filter((f) => f.severity === 'warning').map((f) => f.path);
  const statesOf = (t: ObjectTypeDef) => def.workflows.find((w) => w.key === t.workflow)?.states ?? [];
  const scopeOf = (t: ObjectTypeDef) => ({ fields: t.fields, states: statesOf(t) });
  // Une condition commune à plusieurs types : la valeur a disparu si aucun de ceux qui ont ce champ ne l'a plus.
  const check = (path: string, what: string, conditions: readonly Condition[], scopes: readonly { fields: FieldDef[]; states: WorkflowDef['states'] }[]) => {
    if (conditions.length === 0 || scopes.length === 0 || told.includes(path)) return;
    const read = scopes.map((s) => ({ s, gone: conditions.flatMap((c) => goneValues(c, s)) }));
    const everywhere = (g: GoneValue) =>
      read.every((r) => (g.field === 'state' ? r.s.states.length === 0 : !r.s.fields.some((f) => f.key === g.field)) || r.gone.some((x) => x.field === g.field && x.value === g.value));
    const gone = [...new Map(read.flatMap((r) => r.gone).filter(everywhere).map((g) => [`${g.field}\0${g.value}`, g.words])).values()];
    if (gone.length > 0) findings.push({ rule: 'gone_value', severity: 'warning', path, message: `${what} cite ${gone.join(' et ')} : cette valeur n’existe plus dans la méthode. Corrigez la condition.` });
  };
  const onFields = (fields: readonly FieldDef[], base: string, owner: string, scope: { fields: FieldDef[]; states: WorkflowDef['states'] }) =>
    fields.forEach((f, j) => {
      if (f.visibleWhen) check(`${base}[${j}].visibleWhen`, `L’affichage de « ${f.label} » (${owner})`, [f.visibleWhen], [scope]);
      if (f.requiredWhen) check(`${base}[${j}].requiredWhen`, `L’obligation de « ${f.label} » (${owner})`, [f.requiredWhen], [scope]);
    });
  onFields(def.projectFields, 'projectFields', 'fiche projet', { fields: def.projectFields, states: [] });
  def.objectTypes.forEach((t, i) => {
    onFields(t.fields, `objectTypes[${i}].fields`, `type « ${t.label} »`, scopeOf(t));
    (t.rules ?? []).forEach((r, j) => check(`objectTypes[${i}].rules[${j}]`, `Le contrôle « ${r.message} » (type « ${t.label} »)`, [r.condition], [scopeOf(t)]));
    (t.rollups ?? []).forEach((r, j) => {
      const source = def.objectTypes.find((x) => x.key === r.typeKey);
      if (r.where && source) check(`objectTypes[${i}].rollups[${j}]`, `Le total « ${r.label} » (type « ${t.label} »)`, [r.where], [scopeOf(source)]);
    });
  });
  def.workflows.forEach((w, i) =>
    (w.transitions ?? []).forEach((t, j) => {
      const users = def.objectTypes.filter((x) => x.workflow === w.key && (!t.typeKeys || t.typeKeys.includes(x.key)));
      check(`workflows[${i}].transitions[${j}].conditions`, `Le passage vers « ${w.states.find((s) => s.key === t.to)?.label ?? t.to} »`, t.conditions ?? [], users.map(scopeOf));
    }),
  );
  def.views.forEach((v, i) => {
    if (v.showWhen) check(`views[${i}].showWhen`, `La vue « ${v.label} »`, [v.showWhen], def.objectTypes.filter((t) => v.typeKeys.includes(t.key)).map(scopeOf));
  });
}

export function simulateMethod(def: MethodDefinition): SimulationReport {
  const findings: SimulationFinding[] = [];
  def.workflows.forEach((_, wi) => analyzeWorkflow(def, wi, findings));

  const formulas = (fields: MethodDefinition['projectFields'], base: string, owner: string) =>
    fields.forEach((f, j) => {
      if (!f.formula) return;
      for (const issue of checkExpression(f.formula, { self: f, fields })) {
        if (issue.severity !== 'error') continue;
        findings.push({ rule: 'formula_problem', severity: 'warning', path: `${base}[${j}].formula`, message: `Formule de « ${f.label} » (${owner}) : ${issue.message}` });
      }
    });
  formulas(def.projectFields, 'projectFields', 'fiche projet');
  def.objectTypes.forEach((t, i) => formulas(t.fields, `objectTypes[${i}].fields`, `type « ${t.label} »`));

  const conditional = (fields: MethodDefinition['projectFields'], base: string, owner: string, typeLabel: string, states: WorkflowDef['states']) =>
    fields.forEach((f, j) => {
      for (const [member, never] of [['visibleWhen', 'ne s’affichera jamais'], ['requiredWhen', 'ne sera jamais obligatoire']] as const) {
        const c = f[member];
        if (!c) continue;
        // Un champ disparu bloque déjà la publication : une seule alerte suffit.
        if (unknownFields(c, fields).length > 0) continue;
        const reasons = impossibleReasons([c], { typeLabel, fields, states, fromState: null });
        if (reasons.length) findings.push({ rule: 'field_condition', severity: 'warning', path: `${base}[${j}].${member}`, message: `« ${f.label} » (${owner}) ${never} : sa condition est impossible. ${reasons.join(' ')}` });
      }
    });
  conditional(def.projectFields, 'projectFields', 'fiche projet', 'Fiche projet', []);

  def.objectTypes.forEach((t, i) => {
    const states = def.workflows.find((w) => w.key === t.workflow)?.states ?? [];
    conditional(t.fields, `objectTypes[${i}].fields`, `type « ${t.label} »`, t.label, states);
    (t.rules ?? []).forEach((r, j) => {
      const reasons = impossibleReasons([r.condition], { typeLabel: t.label, fields: t.fields, states, fromState: null });
      if (reasons.length === 0) return;
      findings.push({
        rule: 'impossible_rule',
        severity: 'warning',
        path: `objectTypes[${i}].rules[${j}]`,
        message:
          r.severity === 'error'
            ? `Le contrôle bloquant « ${r.message} » (type « ${t.label} ») n’est jamais satisfait : aucun élément de ce type ne pourra être enregistré. ${reasons.join(' ')}`
            : `L’alerte « ${r.message} » (type « ${t.label} ») sera toujours affichée : sa condition n’est jamais satisfaite. ${reasons.join(' ')}`,
      });
    });
    if (t.form) analyzeForm(t, i, findings);
    if (!def.views.some((v) => v.typeKeys.includes(t.key))) {
      findings.push({
        rule: 'type_without_view',
        severity: 'info',
        path: `objectTypes[${i}]`,
        message: `Les éléments de type « ${t.label} » n’apparaissent dans aucune vue : ils ne seront visibles qu’au travers d’autres modules.`,
      });
    }
  });

  // Total (D-611) dont la condition ne peut plus être vraie, par exemple après le retrait d'un statut.
  def.objectTypes.forEach((t, i) =>
    (t.rollups ?? []).forEach((r, j) => {
      const source = def.objectTypes.find((x) => x.key === r.typeKey);
      if (!r.where || !source) return;
      const why = impossibleReasons([r.where], { typeLabel: source.label, fields: source.fields, states: def.workflows.find((w) => w.key === source.workflow)?.states ?? [], fromState: null });
      if (why.length > 0) findings.push({ rule: 'empty_rollup', severity: 'warning', path: `objectTypes[${i}].rollups[${j}]`, message: `Le total « ${r.label} » ne comptera jamais rien : sa condition est impossible. ${why.join(' ')}` });
    }),
  );

  def.views.forEach((v, i) => {
    const p = `views[${i}]`;
    if (v.showWhen) {
      const { showWhen } = v;
      const reasons = v.typeKeys.map((k) => {
        const t = def.objectTypes.find((x) => x.key === k);
        return impossibleReasons([showWhen], { typeLabel: t?.label ?? k, fields: t?.fields ?? [], states: def.workflows.find((w) => w.key === t?.workflow)?.states ?? [], fromState: null });
      });
      if (reasons.length > 0 && reasons.every((r) => r.length > 0)) findings.push({ rule: 'unusable_view', severity: 'warning', path: `${p}.showWhen`, message: `La vue « ${v.label} » ne montrera jamais rien : sa condition est impossible. ${reasons[0]!.join(' ')}` });
    }
    if (v.kind === 'list' && v.columns && v.columns.length === 0) {
      findings.push({ rule: 'unusable_view', severity: 'warning', path: `${p}.columns`, message: `La vue liste « ${v.label} » n’affiche aucune colonne.` });
    }
    if (v.kind === 'kanban') {
      const type = def.objectTypes.find((t) => v.typeKeys.includes(t.key));
      const workflow = type?.workflow ? def.workflows.find((w) => w.key === type.workflow) : undefined;
      if (workflow && workflow.states.length < 2) {
        findings.push({
          rule: 'unusable_view',
          severity: 'warning',
          path: p,
          message: `La vue Kanban « ${v.label} » repose sur des statuts qui n’ont qu’un seul statut : les cartes n’ont aucun autre statut où passer. Les colonnes du tableau, elles, restent libres.`,
        });
      }
      // Tableau libre (D1B, E1) : information seulement ; la règle de cohérence de la vue reste à `method-validation.ts`.
      if (boardMode(def, v).mode === 'free') findings.push({ rule: 'free_board', severity: 'info', path: p, message: FREE_BOARD_MESSAGE });
    }
  });

  // Prérequis de jalon jamais remplissables (UC-12, stu-T1) : même règle que les conditions de transition impossibles.
  // Hors prérequis (`…checks[j]`), ce que `milestoneProblems` rend est un « à vérifier » de la méthode (SM-24, SM-29 Demande DA) : règle propre.
  goneValueFindings(def, findings);
  for (const p of milestoneProblems(def)) findings.push({ rule: /\.checks\[\d+\]/.test(p.path) ? 'impossible_condition' : 'method_check', severity: 'warning', path: p.path, message: p.message });

  // Deux champs de même nom (D-877) : rien ne les distingue sur la fiche, dans les colonnes ni dans le choix des données.
  const sameNamed = (fields: readonly FieldDef[], base: string, owner: string) => {
    const seen = new Set<string>();
    fields.forEach((f, j) => {
      const name = foldText(f.label.trim());
      if (name !== '' && seen.has(name)) findings.push({ rule: 'method_check', severity: 'warning', path: `${base}[${j}].label`, message: `Deux champs portent le même nom, « ${f.label.trim()} » (${owner}) : rien ne les distingue à l’écran.` });
      seen.add(name);
    });
  };
  sameNamed(def.projectFields, 'projectFields', 'fiche du projet');
  def.objectTypes.forEach((t, i) => sameNamed(t.fields, `objectTypes[${i}].fields`, `type « ${t.label} »`));

  // Deux étapes de même nom (STU-07) : « à vérifier », sur la seconde et les suivantes, qui renvoient à la première.
  for (const idx of duplicateStepLabels(def).values()) {
    const first = idx[0]!;
    for (const i of idx.slice(1)) {
      findings.push({
        rule: 'method_check',
        severity: 'warning',
        path: `phases[${i}].label`,
        message: `L’étape ${i + 1} s’appelle « ${def.phases[i]!.label.trim()} », comme l’étape ${first + 1} : donnez-lui un nom différent pour les distinguer.`,
      });
    }
  }

  // Rôles de projet (ADR-R7, chantier R) : rôle jamais référencé, phases sans pilote quand des rôles existent.
  const roles = def.projectRoles ?? [];
  roles.forEach((r, i) => {
    if (!projectRoleUsed(def, r.key)) {
      findings.push({ rule: 'project_role', severity: 'warning', path: `projectRoles[${i}]`, message: `Le rôle de projet « ${r.label} » n’est cité par aucune étape, aucun jalon ni aucun passage.` });
    }
  });
  findings.push(...reservedWithoutDelegateFindings(def));
  if (roles.length > 0) {
    def.phases.forEach((ph, i) => {
      if (!ph.ownerRole) findings.push({ rule: 'project_role', severity: 'info', path: `phases[${i}].ownerRole`, message: `L’étape « ${ph.label} » n’a pas de rôle pilote.` });
    });
  }

  return { findings, warnings: findings.filter((f) => f.severity === 'warning').length };
}
