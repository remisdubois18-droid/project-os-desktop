/**
 * Appliquer un scénario de charge (mandat D-288, tranche l4-3 ; L4.9-g, EXT-C-c, S10-c ; UC-18, UC-21). Sans React, `call` et `decide` injectés,
 * ne lève jamais : chaque refus revient en phrase. Rien n'est recalculé ici : les écritures sont celles du moteur (`WorkloadScenarioOption.writes`).
 *
 * Ordre, avant toute écriture :
 * 1. le scénario montré doit être applicable : aucun changement refusé, au moins une écriture ;
 * 2. **nouvelle simulation** (même demande) : ses écritures doivent être identiques à celles du scénario montré (dates, personnes, parts, révisions) ;
 *    sinon rien n'est écrit et la nouvelle simulation est rendue pour être relue ;
 * 3. case D-274 : un report qui touche d'autres tâches ou la fin du projet pour un élément déjà commencé (réponse 7 du propriétaire) n'est appliqué
 *    que si la personne l'a cochée ;
 * 4. pour **chaque projet touché** : `projects.get`, projet modifiable (`projectWritable`, qui refuse aussi toute copie partielle ou rendue : la règle
 *    de `isCopy` y est comprise ; `copy-text.ts` n'est pas importé ici, il tire l'écran dans les essais du serveur), puis droit `items.update`
 *    (si des champs changent) et `resources.assign` (si des parts changent) lus sans trace (`decide`, comme le Gantt et le lissage) : seul « yes »
 *    vaut oui (« partial » vaut non, D-274 m3/m4) ;
 * 5. parts : les parts lues par `resources.project` doivent être celles d'avant de la simulation, et chaque personne d'après doit être dans la liste.
 *
 * Écritures : les champs par `writeShift` (`items.update` avec le `rev` de la simulation, un élément à la fois), puis les parts par `resources.assign`.
 * À l'écran, les écritures forment un seul lot (DATA-01, D-351) : au premier échec ou à une coupure, rien n'est écrit. Sans lot (essais), au
 * premier échec, tout ce qui a été écrit est défait (même règle que « Annuler ») et la phrase le dit élément par élément. Un seul « Annuler »
 * défait l'ensemble : chaque élément relu ; un élément changé depuis est gardé, et dit.
 *
 * Décision du comité (S10-c) : `decisionDraft` prépare le titre et le texte d'une décision (scénario, chiffres avant et après, projets et éléments
 * touchés cités par leur référence) ; elle n'est créée que par la fiche de création, au clic de la personne, dans le projet qu'elle choisit.
 */
import { codedRef } from '../../../core/domain/qualified-ref';
import type { WorkloadPeriodKind } from '../../../core/contracts/api/finance';
import type { SharedWorkload, WorkloadScenarioChange, WorkloadScenarioOption, WorkloadScenarioRequest, WorkloadScenarioResult, WorkloadScenarioWrite } from '../../../core/contracts/api/portfolio';
import type { ProjectResources, ResourceItem } from '../../../core/contracts/api/resources';
import type { Item, MethodVersionRecord, ProjectDetail } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { formatDateFr } from '../../../core/domain/dates';
import { projectWritable } from '../../../core/domain/project-writable';
import { scenarioFiguresText } from '../../../core/portfolio/workload-scenario';
import { undoChange, writeShift, type DatesUndo, type GanttCall, type ShiftWrite } from '../projects/gantt/gantt-write';
import { CHANGED_BY_HAND } from '../projects/gantt/gantt-messages';
import { atomicWhy, notSavedSentence, runAtomically, type Atomic } from '../../api/atomic';

/** Sous-ensemble de `call` employé ici (essais : un faux). */
export type ScenarioCall = GanttCall & {
  (method: 'portfolio.workload', params: { period: WorkloadPeriodKind; includeClosed: boolean; scenario: WorkloadScenarioRequest }): Promise<SharedWorkload>;
  (method: 'projects.get', params: { id: string }): Promise<ProjectDetail>;
  (method: 'resources.project', params: { projectId: string }): Promise<ProjectResources>;
  (method: 'resources.assign', params: { projectId: string; itemId: string; parts: { personId: string; percent: number }[] }): Promise<ResourceItem>;
  (method: 'items.list', params: { projectId: string }): Promise<Item[]>;
};
/** Droit d'une écriture : « yes », « partial » ou « no » (essais) ; à l'écran, toujours « yes » (`ALWAYS_YES`, V1 sans droits, D-428). */
export type ScenarioDecide = (method: string, projectId: string) => Promise<{ permission: string }>;
/** Décision de l'écran : le poste a tous les droits (V1 sans comptes ni droits, D-428). */
export const ALWAYS_YES: ScenarioDecide = async () => ({ permission: 'yes' });

/* ------------------------------------------------------------------ Phrases (une seule source : écran, essais, guide) */

export const APPLY_INTRO =
  'Appliquer écrit exactement ce que montre le scénario, après une nouvelle simulation : si les données ont changé depuis, rien n’est écrit. Un seul « Annuler » défait l’ensemble.';
export const NOT_APPLICABLE_REFUSED = 'Ce scénario contient un changement refusé : il ne peut pas être appliqué. Retirez ce changement, puis appliquez.';
export const NOTHING_TO_WRITE = 'Ce scénario ne change aucun élément : il n’y a rien à appliquer.';
export const NOT_RENDERED = 'La simulation n’a pas été rendue pour votre compte : rien n’est écrit.';
export const CHANGED_SINCE_SHOWN =
  'Les données ont changé depuis la simulation montrée : rien n’est écrit. La nouvelle simulation est affichée ; relisez-la avant d’appliquer.';
export const D274_CHECK =
  'Je confirme ce report : un élément déjà commencé est repoussé en touchant d’autres tâches ou la fin du projet (la réponse 7 du propriétaire, D-274, ne le permet sinon que sans les toucher).';
export const D274_REQUIRED = 'Rien n’est écrit : cochez d’abord la case qui confirme le report d’un élément déjà commencé (D-274).';
export const DECISION_NO_LINK = 'Les éléments sont cités par leur référence : aucun lien n’est créé.';

export const projectRefused = (name: string, why: string): string => `Rien n’est écrit : ${why} (« ${name} »).`;
export const WHY_NOT_WRITABLE = 'ce projet n’est pas modifiable (clos, archivé, ou copie)';
export const WHY_ITEMS = 'votre compte ne peut pas modifier tous les éléments de ce projet';
export const WHY_ASSIGN = 'votre compte ne peut pas affecter des personnes aux éléments de ce projet';
export const WHY_UNREAD = 'ce projet ne se lit pas';
export const partsChanged = (label: string): string => `Rien n’est écrit : les affectations de ${label} ont changé depuis la simulation. Simulez de nouveau.`;
export const personMissing = (name: string, label: string): string =>
  `Rien n’est écrit : « ${name} » n’est pas dans la liste des personnes ; sa part sur ${label} ne peut pas lui être donnée. Vérifiez le nom ou ajoutez la personne à la liste.`;

export const STALE_SIMULATION =
  'La simulation affichée ne correspond plus aux changements composés (la nouvelle simulation n’a pas abouti) : elle ne peut pas être appliquée. Retirez ou ajoutez un changement pour simuler de nouveau.';
export const DECISION_UNDONE = 'Scénario annulé : il n’y a plus de décision « retenu et appliqué » à consigner pour lui.';

/** Libellé d'un élément écrit : référence et projet. */
export const writeLabel = (w: Pick<WorkloadScenarioWrite, 'ref' | 'projectName' | 'projectCode'>): string => `${codedRef(w, w.ref)} (${w.projectName})`;

/** Bouton d'application : « Confirmer la reprise » pour un scénario fait de reprises du retard (EXT-C-c), sinon « Appliquer le scénario A ». */
export function applyLabel(changes: readonly WorkloadScenarioChange[], letter: string): string {
  return changes.length > 0 && changes.every((c) => c.kind === 'catchUp') ? 'Confirmer la reprise' : `Appliquer le scénario ${letter}`;
}

/** Le scénario demande-t-il la case D-274 (un report d'élément commencé qui touche d'autres tâches ou la fin du projet) ? */
export const needsD274 = (option: Pick<WorkloadScenarioOption, 'applied'>): boolean => option.applied.some((a) => a.warning !== null);

/** Demande de simulation pour les scénarios composés : B n'est envoyé que s'il a au moins un changement. */
export function scenarioRequest(resource: string, unit: string, options: readonly (readonly WorkloadScenarioChange[])[]): WorkloadScenarioRequest {
  const used = (options[1]?.length ?? 0) > 0 ? options : options.slice(0, 1);
  return { resource, unit, options: used.map((changes) => ({ changes: [...changes] })) };
}

/**
 * La simulation montrée (produite par `shownFor`) vaut-elle pour les changements composés à l'écran ? Faux si elle n'a pas encore été relue, ou si
 * la nouvelle simulation a échoué après un changement composé : l'ancienne reste affichée, mais ne s'applique pas.
 */
export function shownIsCurrent(shownFor: WorkloadScenarioRequest | null, composed: WorkloadScenarioRequest): boolean {
  return shownFor !== null && JSON.stringify(shownFor) === JSON.stringify(composed);
}

/** Peut-on proposer d'appliquer ce scénario ? `null` si oui, sinon la phrase. */
export function notApplicable(option: Pick<WorkloadScenarioOption, 'refused' | 'writes'>): string | null {
  if (option.refused.length > 0) return NOT_APPLICABLE_REFUSED;
  if (option.writes.length === 0) return NOTHING_TO_WRITE;
  return null;
}

/* ------------------------------------------------------------------ Annulation commune */

interface AssignPart {
  personId: string;
  percent: number;
}
export interface AssignUndo {
  projectId: string;
  itemId: string;
  label: string;
  written: AssignPart[];
  before: AssignPart[];
}
/** Une seule annulation pour tout le scénario : dates et personnes (`steps`, dans l'ordre d'écriture), puis parts (`assigns`). */
export interface ScenarioUndo {
  steps: DatesUndo[];
  assigns: AssignUndo[];
  labels: Record<string, string>;
}
export interface ScenarioUndoReport {
  restored: string[];
  kept: { label: string; why: string }[];
}

const why = (e: unknown): string => (typeof (e as { message?: unknown })?.message === 'string' ? (e as { message: string }).message : 'échec inattendu.');
const partsKey = (list: readonly AssignPart[]): string => JSON.stringify(list.map((p) => `${p.personId}\u0000${p.percent}`).sort());

async function undoAssign(call: ScenarioCall, u: AssignUndo): Promise<string | null> {
  const fresh = await call('resources.project', { projectId: u.projectId });
  const now = fresh.items.find((i) => i.itemId === u.itemId);
  if (!now) return 'l’élément ne se lit plus';
  const current = now.parts.flatMap((p) => (p.personId !== null ? [{ personId: p.personId, percent: p.percent }] : []));
  if (partsKey(current) !== partsKey(u.written)) return 'affectations changées depuis';
  await call('resources.assign', { projectId: u.projectId, itemId: u.itemId, parts: u.before });
  return null;
}

/** Défait un scénario appliqué : parts à rebours, puis dates et personnes à rebours ; ce qui a changé depuis est gardé et dit. Ne lève jamais. */
export async function undoScenario(call: ScenarioCall, undo: ScenarioUndo): Promise<ScenarioUndoReport> {
  const report: ScenarioUndoReport = { restored: [], kept: [] };
  const done = new Set<string>();
  for (const a of [...undo.assigns].reverse()) {
    try {
      const r = await undoAssign(call, a);
      if (r === null) done.add(a.label);
      else report.kept.push({ label: a.label, why: r });
    } catch (e) {
      report.kept.push({ label: a.label, why: why(e) });
    }
  }
  if (undo.steps.length > 0) {
    const r = await undoChange(call, { kind: 'shift', steps: undo.steps });
    if (!r.ok) for (const s of undo.steps) report.kept.push({ label: undo.labels[s.itemId] ?? s.itemId, why: r.why });
    else {
      const kept = new Set((r.value?.kept ?? []).map((k) => k.itemId));
      for (const k of r.value?.kept ?? []) report.kept.push({ label: undo.labels[k.itemId] ?? k.itemId, why: k.why === CHANGED_BY_HAND ? 'changé depuis' : k.why });
      for (const s of undo.steps) if (!kept.has(s.itemId)) done.add(undo.labels[s.itemId] ?? s.itemId);
    }
  }
  const keptLabels = new Set(report.kept.map((k) => k.label));
  report.restored = [...done].filter((l) => !keptLabels.has(l));
  return report;
}

export function undoText(r: ScenarioUndoReport): string {
  const restored = r.restored.length > 0 ? `Remis comme avant : ${r.restored.join(', ')}.` : 'Rien n’a été remis.';
  const kept = r.kept.length > 0 ? ` Gardés : ${r.kept.map((k) => `${k.label} (${k.why})`).join(', ')}.` : '';
  return `${restored}${kept}`;
}

/* ------------------------------------------------------------------ Application */

export interface ApplyAsk {
  period: WorkloadPeriodKind;
  includeClosed: boolean;
  /** La demande qui a produit le scénario montré (mêmes scénarios, même ordre). */
  scenario: WorkloadScenarioRequest;
  /** Scénario choisi (0 : A, 1 : B). */
  index: number;
  /** Le scénario tel qu'il est montré à la personne. */
  shown: WorkloadScenarioOption;
  /** Case D-274 cochée. */
  confirmed: boolean;
}
export type ApplyOutcome =
  | { ok: true; text: string; undo: ScenarioUndo; written: WorkloadScenarioWrite[] }
  /** Refus avant toute écriture (`fresh` : la nouvelle simulation à relire), ou échec en cours, défait (`undone`). */
  | { ok: false; text: string; fresh?: WorkloadScenarioResult; undone?: ScenarioUndoReport };

const writesKey = (w: readonly WorkloadScenarioWrite[]): string => JSON.stringify(w);

/**
 * Applique un scénario montré, après toutes les vérifications ; au premier échec, défait ce qui a été écrit. Ne lève jamais.
 * `atomic` (l'écran : `withBatch`, DATA-01, D-351) : les vérifications se font avant le lot (droits lus hors lot), les écritures dans un seul lot ;
 * un échec ou une coupure annule tout, sans défaire à la main. Sans `atomic` (essais), défaite à la main comme « Annuler ».
 */
export async function applyScenario(call: ScenarioCall, decide: ScenarioDecide, ask: ApplyAsk, atomic?: Atomic<ScenarioCall>): Promise<ApplyOutcome> {
  const blocked = notApplicable(ask.shown);
  if (blocked) return { ok: false, text: blocked };
  // 2. Nouvelle simulation, même demande : elle doit dire exactement les mêmes écritures.
  let fresh: WorkloadScenarioResult | undefined;
  try {
    fresh = (await call('portfolio.workload', { period: ask.period, includeClosed: ask.includeClosed, scenario: ask.scenario })).scenario;
  } catch (e) {
    return { ok: false, text: `Rien n’est écrit : la nouvelle simulation a échoué (${why(e)}).` };
  }
  if (!fresh) return { ok: false, text: NOT_RENDERED };
  const option = fresh.options[ask.index];
  if (!option || option.refused.length > 0 || writesKey(option.writes) !== writesKey(ask.shown.writes)) return { ok: false, text: CHANGED_SINCE_SHOWN, fresh };
  // 3. Case D-274.
  if (needsD274(option) && !ask.confirmed) return { ok: false, text: D274_REQUIRED };
  const writes = option.writes;
  // 4. Chaque projet touché : lisible, modifiable, pas une copie, droits entiers.
  const projects = [...new Map(writes.map((w) => [w.projectId, w.projectName])).entries()];
  for (const [projectId, name] of projects) {
    const mine = writes.filter((w) => w.projectId === projectId);
    let detail: ProjectDetail;
    try {
      detail = await call('projects.get', { id: projectId });
    } catch {
      return { ok: false, text: projectRefused(name, WHY_UNREAD) };
    }
    if (!projectWritable(detail.project)) return { ok: false, text: projectRefused(name, WHY_NOT_WRITABLE) };
    if (mine.some((w) => Object.keys(w.fields).length > 0) && (await decide('items.update', projectId)).permission !== 'yes') return { ok: false, text: projectRefused(name, WHY_ITEMS) };
    if (mine.some((w) => w.parts) && (await decide('resources.assign', projectId)).permission !== 'yes') return { ok: false, text: projectRefused(name, WHY_ASSIGN) };
  }
  // 5. Parts : l'avant lu doit être celui de la simulation, chaque personne d'après doit être dans la liste.
  const assigns: { w: WorkloadScenarioWrite; written: AssignPart[]; before: AssignPart[] }[] = [];
  for (const [projectId] of projects) {
    const mine = writes.filter((w) => w.projectId === projectId && w.parts);
    if (mine.length === 0) continue;
    let res: ProjectResources;
    try {
      res = await call('resources.project', { projectId });
    } catch (e) {
      return { ok: false, text: `Rien n’est écrit : les affectations ne se lisent pas (${why(e)}).` };
    }
    const idOf = (name: string) => res.people.find((p) => p.name === name)?.personId ?? null;
    for (const w of mine) {
      const now = res.items.find((i) => i.itemId === w.itemId);
      const read = (now?.parts ?? []).map((p) => `${p.name ?? ''}\u0000${p.percent}`).sort();
      const expected = w.parts!.before.map((p) => `${p.resource}\u0000${p.percent}`).sort();
      if (!now || JSON.stringify(read) !== JSON.stringify(expected)) return { ok: false, text: partsChanged(writeLabel(w)) };
      const written: AssignPart[] = [];
      for (const p of w.parts!.after) {
        const id = idOf(p.resource);
        if (id === null) return { ok: false, text: personMissing(p.resource, writeLabel(w)) };
        written.push({ personId: id, percent: p.percent });
      }
      const before = now.parts.flatMap((p) => (p.personId !== null ? [{ personId: p.personId, percent: p.percent }] : []));
      assigns.push({ w, written, before });
    }
  }
  // Écritures : champs (dates, personne) par `writeShift`, puis parts par `resources.assign`.
  const labels = Object.fromEntries(writes.map((w) => [w.itemId, writeLabel(w)]));
  const shift: ShiftWrite[] = writes.filter((w) => Object.keys(w.fields).length > 0).map((w) => ({ item: { id: w.itemId, rev: w.rev }, fields: w.fields, before: w.before }));
  const undo: ScenarioUndo = { steps: [], assigns: [], labels };
  const write = async (c: ScenarioCall): Promise<{ label: string; why: string } | null> => {
    const r = await writeShift(c, shift);
    undo.steps = r.steps;
    if (r.failed) return { label: labels[r.failed.itemId] ?? r.failed.itemId, why: r.failed.why };
    for (const a of assigns) {
      try {
        await c('resources.assign', { projectId: a.w.projectId, itemId: a.w.itemId, parts: a.written });
        undo.assigns.push({ projectId: a.w.projectId, itemId: a.w.itemId, label: writeLabel(a.w), written: a.written, before: a.before });
      } catch (e) {
        return { label: writeLabel(a.w), why: why(e) };
      }
    }
    return null;
  };
  if (atomic) {
    let run: Awaited<ReturnType<typeof runAtomically<ScenarioCall, { label: string; why: string } | null>>>;
    try {
      run = await runAtomically(atomic, call, write, (f) => f === null);
    } catch (e) {
      // Lot qui n'a pas pu s'ouvrir : rien n'est écrit (« ne lève jamais »).
      return { ok: false, text: notSavedSentence(atomicWhy(e)) };
    }
    const { result: failed, rolledBack, why: lost } = run;
    if (rolledBack) return { ok: false, text: failed ? `Arrêt sur ${failed.label} : ${failed.why.replace(/[.\s]+$/, '')}. Rien n’a été écrit.` : notSavedSentence(lost ?? 'échec inattendu') };
    return { ok: true, text: appliedText(ask.index, writes), undo, written: writes };
  }
  const failed = await write(call);
  if (failed) {
    const undone = await undoScenario(call, undo);
    const nothing = undo.steps.length === 0 && undo.assigns.length === 0;
    return { ok: false, text: `Arrêt sur ${failed.label} : ${failed.why}. ${nothing ? 'Rien n’a été écrit.' : `Ce qui avait été écrit est défait. ${undoText(undone)}`}`, undone };
  }
  return { ok: true, text: appliedText(ask.index, writes), undo, written: writes };
}

const LETTERS = ['A', 'B'];
export function appliedText(index: number, writes: readonly WorkloadScenarioWrite[]): string {
  const byProject = new Map<string, string[]>();
  for (const w of writes) byProject.set(w.projectName, [...(byProject.get(w.projectName) ?? []), codedRef(w, w.ref)]);
  const list = [...byProject].map(([name, refs]) => `${name} : ${refs.join(', ')}`).join(' ; ');
  return `Scénario ${LETTERS[index] ?? index + 1} appliqué : ${writes.length} ${writes.length > 1 ? 'éléments écrits' : 'élément écrit'} (${list}). Un seul « Annuler » défait l’ensemble.`;
}

/* ------------------------------------------------------------------ Décision du comité (S10-c) */

export interface DecisionDraft {
  title: string;
  description: string;
}

/** Dernier scénario appliqué dans la fenêtre : son « Annuler » (tant qu'il reste à faire), la décision préparée, les projets touchés. */
export interface AppliedState {
  undo: ScenarioUndo | null;
  draft: DecisionDraft;
  projects: { id: string; name: string }[];
  /** Vrai après « Annuler » : la décision « retenu et appliqué » ne se consigne plus. */
  undone: boolean;
}

/** Après « Annuler » (même si un élément changé depuis a été gardé) : plus d'annulation, plus de décision « appliqué » à consigner. */
export const afterUndo = (s: AppliedState): AppliedState => ({ ...s, undo: null, undone: true });

/**
 * Titre et texte d'une décision qui consigne le scénario retenu (S10-c) : changements, chiffres de chaque personne avant et après, projets touchés
 * et éléments écrits cités par leur référence. Lu dans le scénario tel qu'il était montré au moment de l'application ; rien n'est créé ici.
 */
export function decisionDraft(a: { result: WorkloadScenarioResult; index: number; written: readonly WorkloadScenarioWrite[]; period: WorkloadPeriodKind; today: string }): DecisionDraft {
  const letter = LETTERS[a.index] ?? String(a.index + 1);
  const option = a.result.options[a.index]!;
  const lines: string[] = [];
  lines.push(`Scénario ${letter} retenu et appliqué le ${formatDateFr(a.today)} depuis le portefeuille (charge partagée, unité ${a.result.unit}).`);
  lines.push('Changements :');
  for (const x of option.applied) lines.push(`- ${x.text}`);
  for (const p of a.result.persons) {
    const before = p.figures[0];
    const after = p.figures[a.index + 1];
    if (!before || !after) continue;
    lines.push(`Chiffres de ${p.resource} — avant : ${scenarioFiguresText(before, a.result.unit, a.period)} Après : ${scenarioFiguresText(after, a.result.unit, a.period)}`);
  }
  lines.push('Projets touchés :');
  for (const proj of option.projects) {
    const refs = a.written.filter((w) => w.projectId === proj.projectId).map((w) => `${w.ref} ${w.title}`);
    const end = proj.endBefore === proj.endAfter ? 'fin du projet inchangée' : `fin du projet ${proj.endBefore ? formatDateFr(proj.endBefore) : 'aucune'} → ${proj.endAfter ? formatDateFr(proj.endAfter) : 'aucune'}`;
    lines.push(`- ${proj.projectName} (${end}) : ${refs.length > 0 ? refs.join(', ') : 'aucun élément écrit'}`);
  }
  lines.push(DECISION_NO_LINK);
  return { title: `Arbitrage de charge : scénario ${letter} retenu (${a.result.resource})`, description: lines.join('\n') };
}

/** Type « décision » de la méthode d'un projet et préremplissage de sa fiche ; sinon la phrase qui dit pourquoi. */
export function decisionPreset(def: MethodDefinition, draft: DecisionDraft): { typeKey: string; preset: { title: string; fields: Record<string, unknown> } } | { why: string } {
  const type = def.objectTypes.find((t) => t.traits.includes('decision'));
  if (!type) return { why: 'La méthode de ce projet n’a pas de type « décision » : rien ne peut y être consigné.' };
  const key = type.roles?.description ?? type.fields.find((f) => f.type === 'longtext')?.key ?? null;
  return { typeKey: type.key, preset: { title: draft.title, fields: key ? { [key]: draft.description } : {} } };
}

export const DECISION_RIGHT = 'Votre compte ne peut pas créer d’élément dans ce projet : choisissez-en un autre.';
export const DECISION_PROJECT_CLOSED = 'Ce projet n’est pas modifiable : choisissez-en un autre.';

/**
 * « Consigner la décision » (S10-c) : prépare la fiche de création d'une décision dans le projet choisi — droit `items.create` lu sans trace (seul
 * « yes »), projet modifiable, type « décision » de sa méthode, titre et texte préremplis. **N'écrit rien** : la décision n'est créée que lorsque la
 * personne enregistre la fiche (`ItemEditor`).
 */
export async function prepareDecision(
  call: ScenarioCall,
  decide: ScenarioDecide,
  projectId: string,
  draft: DecisionDraft,
): Promise<{ ok: true; typeKey: string; preset: { title: string; fields: Record<string, unknown> }; method: MethodVersionRecord; items: Item[] } | { ok: false; why: string }> {
  try {
    if ((await decide('items.create', projectId)).permission !== 'yes') return { ok: false, why: DECISION_RIGHT };
    const detail = await call('projects.get', { id: projectId });
    if (!projectWritable(detail.project)) return { ok: false, why: DECISION_PROJECT_CLOSED };
    const p = decisionPreset(detail.method.definition, draft);
    if ('why' in p) return { ok: false, why: p.why };
    const items = await call('items.list', { projectId });
    return { ok: true, typeKey: p.typeKey, preset: p.preset, method: detail.method, items };
  } catch (e) {
    return { ok: false, why: why(e) };
  }
}
