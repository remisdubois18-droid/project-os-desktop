/**
 * Création d'une méthode par questions (E1-METHODE-GUIDEE, tranche guidée d'UC-07, sans relations) : fonctions pures.
 *
 * Les réponses (`GuidedAnswers`) sont bornées par `validateAnswers` ; `buildGuidedDraft` en tire une définition ordinaire,
 * que l'éditeur actuel ouvre telle quelle (« mode expert », sans perte). La définition n'est revalidée ici par aucune règle de
 * méthode : `validateMethodDefinition` et `simulateMethod` restent les seules juges (voir `tests/unit/e-methode-questions.test.ts`).
 * Aucun identifiant n'est créé (une méthode se désigne par sa clé et sa version, que l'écran calcule) et le résultat ne dépend
 * que des réponses.
 *
 * Choix de forme d'ORCH, réversibles (fiche E1-METHODE-GUIDEE) : un type par genre, de la forme de « Méthode simple » 1.6.0
 * (copiée ici, jamais importée : les versions fournies sont figées) ; le genre principal est le premier coché parmi actions,
 * « autre chose », décisions ; un tableau libre n'a ni flux, ni échéance, ni début (sinon ses cartes seraient « en retard »
 * pour toujours : elles ne peuvent pas être terminées).
 */
import type { Issue } from '../contracts/errors';
import type { FieldDef, FieldType, MethodDefinition, ObjectTypeDef, RolesDef, TransitionDef, ViewDef, WorkflowDef, WorkflowStateDef } from '../contracts/method';
import { METHOD_FORMAT, METHOD_FORMAT_VERSION } from '../contracts/method';
import { foldText } from '../domain/text';
import { pushTo } from '../domain/grouping';
import { newField, uniqueFieldKey, uniqueKey, uniqueRefPrefix } from './editing';
import { startFromRecommended } from './module-blocks';
import { FREE_BOARD_MESSAGE } from './simulation';
import { workflowFromModel, workflowModel } from './workflow-models';

/* ------------------------------------------------------------------------------------------------------- Réponses */

/** Ce que la personne veut suivre (page 2). « autre chose » prend jusqu'à trois noms. */
export type GuidedGenre = 'action' | 'autre' | 'decision' | 'reunion' | 'document' | 'risque';
/** Façons de voir le genre principal (page 6). */
export type GuidedView = 'list' | 'kanban' | 'calendar' | 'timeline';
/** Sorte d'une étape écrite à la main (page 3). */
export type StageKind = 'todo' | 'active' | 'blocked' | 'done' | 'cancelled';
/** Informations proposées par une case (page 4). */
export type StandardInfo = 'description' | 'responsable' | 'echeance' | 'debut' | 'priorite' | 'lieu' | 'participants';
/** Sortes d'information que l'on peut ajouter (page 4). « Référence à un élément » reste en mode expert. */
export type InfoKind = 'text' | 'longtext' | 'number' | 'date' | 'boolean' | 'enum' | 'person' | 'url';

export interface CustomStage {
  name: string;
  kind: StageKind;
}

/**
 * Comment avance une sorte d'élément :
 * - `default` : les étapes proposées pour cette sorte ;
 * - `model` : l'un des modèles d'étapes (`WORKFLOW_MODELS`) ;
 * - `custom` : étapes écrites, « dans l'ordre » (on avance et on revient d'un pas) ou « librement » ;
 * - `free` : tableau libre (aucune étape ; chaque projet crée ses colonnes) ; réservé au genre principal.
 */
export type StagePlan = { kind: 'default' } | { kind: 'model'; modelId: string } | { kind: 'custom'; ordered: boolean; stages: CustomStage[] } | { kind: 'free' };

export interface ExtraInfo {
  name: string;
  kind: InfoKind;
  required: boolean;
  /** Choix d'une liste (sorte `enum` seulement). */
  choices: string[];
}

export interface KindChoices {
  stages?: StagePlan;
  /** Cases cochées ; absent : les informations proposées pour cette sorte. */
  infos?: StandardInfo[];
  extra?: ExtraInfo[];
}

export interface GuidedAnswers {
  name: string;
  description: string;
  genres: GuidedGenre[];
  /** Noms de « autre chose » (un à trois), lus si `genres` contient `autre`. */
  otherNames: string[];
  /** Noms des sortes de documents ; vide : un seul « Document ». Lus si `genres` contient `document`. */
  documentNames: string[];
  views: GuidedView[];
  /** Choix par sorte d'élément (clés de `kindList`). */
  kinds: Record<string, KindChoices>;
}

export function emptyAnswers(): GuidedAnswers {
  return { name: '', description: '', genres: [], otherNames: [], documentNames: [], views: ['list'], kinds: {} };
}

/** Clé d'une sorte d'élément : `action`, `autre:0`…, `decision`, `reunion`, `document`, `risque`. */
export type KindId = string;

const MAX_OTHERS = 3;
const MAX_STAGES = 12;
const MAX_EXTRA = 20;
const MAX_DOCUMENTS = 10;
const MAX_LABEL = 120;

/** Sortes d'élément choisies, dans l'ordre où la méthode les range. */
export function kindList(a: GuidedAnswers): KindId[] {
  const out: KindId[] = [];
  if (a.genres.includes('action')) out.push('action');
  if (a.genres.includes('autre')) a.otherNames.forEach((_, i) => out.push(`autre:${i}`));
  for (const g of ['decision', 'reunion', 'document', 'risque'] as const) if (a.genres.includes(g)) out.push(g);
  return out;
}

const isOther = (kind: KindId): boolean => kind.startsWith('autre:');

/** Genre principal : le premier coché parmi actions, « autre chose », décisions ; il reçoit les pages 3, 4 et 6. */
export function mainKind(a: GuidedAnswers): KindId | null {
  return kindList(a).find((k) => k === 'action' || isOther(k) || k === 'decision') ?? null;
}

export function kindLabel(a: GuidedAnswers, kind: KindId): string {
  if (isOther(kind)) return (a.otherNames[Number(kind.slice(6))] ?? '').trim();
  return { action: 'Action', decision: 'Décision', reunion: 'Réunion', document: 'Document', risque: 'Risque' }[kind] ?? kind;
}

export function kindPluralLabel(a: GuidedAnswers, kind: KindId): string {
  if (isOther(kind)) return kindLabel(a, kind);
  return { action: 'Actions', decision: 'Décisions', reunion: 'Réunions', document: 'Documents', risque: 'Risques' }[kind] ?? kind;
}

/** Cases proposées à la page 4 pour une sorte d'élément. */
export function offeredInfos(kind: KindId): StandardInfo[] {
  if (kind === 'decision') return ['description'];
  if (kind === 'reunion') return ['lieu', 'participants', 'description'];
  if (kind === 'document') return ['description', 'responsable', 'echeance'];
  if (kind === 'risque') return [];
  return ['description', 'responsable', 'echeance', 'debut', 'priorite'];
}

/** Cases cochées d'office. */
export function defaultInfos(kind: KindId): StandardInfo[] {
  if (kind === 'action' || isOther(kind)) return ['description', 'responsable', 'priorite', 'debut', 'echeance'];
  return offeredInfos(kind);
}

export function defaultStages(): StagePlan {
  return { kind: 'default' };
}

export function stagesOf(a: GuidedAnswers, kind: KindId): StagePlan {
  return a.kinds[kind]?.stages ?? defaultStages();
}

/** Vrai si cette sorte d'élément est le tableau libre de la méthode. */
export function isFreeBoard(a: GuidedAnswers, kind: KindId): boolean {
  return kind === mainKind(a) && stagesOf(a, kind).kind === 'free' && (kind === 'action' || isOther(kind));
}

/** Cases cochées, hors celles qui n'ont pas de sens (un tableau libre n'a ni échéance ni début). */
export function infosOf(a: GuidedAnswers, kind: KindId): StandardInfo[] {
  const offered = offeredInfos(kind);
  const wanted = a.kinds[kind]?.infos ?? defaultInfos(kind);
  const free = isFreeBoard(a, kind);
  return offered.filter((i) => wanted.includes(i) && !(free && (i === 'echeance' || i === 'debut')));
}

/** Cases proposées à la page 4 pour la sorte donnée : un tableau libre ne montre ni Échéance ni Début. */
export function shownInfos(a: GuidedAnswers, kind: KindId): StandardInfo[] {
  const free = isFreeBoard(a, kind);
  return offeredInfos(kind).filter((i) => !(free && (i === 'echeance' || i === 'debut')));
}

const FREE_BOARD_NO_DATE = 'Un tableau libre n’a pas d’échéance : le calendrier et le planning n’auraient rien à montrer.';
const NO_DATE_CHOSEN = 'Choisissez d’abord une information de date (échéance ou début).';

export interface ViewAvailability {
  available: boolean;
  reason?: string;
}

/** Vues du genre principal : le calendrier et le planning sont grisés, avec la raison, tant qu'aucune date n'est choisie. */
export function viewAvailability(a: GuidedAnswers): Record<GuidedView, ViewAvailability> {
  const out: Record<GuidedView, ViewAvailability> = { list: { available: true }, kanban: { available: true }, calendar: { available: true }, timeline: { available: true } };
  const main = mainKind(a);
  if (main === null) return out;
  let blocked: string | null = null;
  if (isFreeBoard(a, main)) blocked = FREE_BOARD_NO_DATE;
  else if (main !== 'decision' && !infosOf(a, main).some((i) => i === 'echeance' || i === 'debut')) blocked = NO_DATE_CHOSEN;
  if (blocked !== null) {
    out.calendar = { available: false, reason: blocked };
    out.timeline = { available: false, reason: blocked };
  }
  return out;
}

/* ---------------------------------------------------------------------------------------------------- Vérification */

const sameName = (x: string) => foldText(x).trim().replace(/\s+/g, ' ');
const quoted = (x: string) => `« ${x} »`;

function standardLabels(kind: KindId, infos: readonly StandardInfo[]): string[] {
  const labels: Record<StandardInfo, string> = {
    description: 'Description',
    responsable: kind === 'document' ? 'Rédacteur' : 'Responsable',
    echeance: 'Échéance',
    debut: 'Début',
    priorite: 'Priorité',
    lieu: 'Lieu',
    participants: 'Participants',
  };
  const out = infos.map((i) => labels[i]);
  if (infos.includes('responsable') && kind !== 'document') out.push('Responsable');
  if (kind === 'decision') out.push('Décideur', 'Date de décision');
  if (kind === 'reunion') out.push('Date');
  return out;
}

/** Noms des types de la méthode, dans l'ordre : sert à repérer deux éléments de même nom. */
function typeNames(a: GuidedAnswers): { raw: string; path: string }[] {
  const out: { raw: string; path: string }[] = [];
  for (const k of kindList(a)) {
    if (k === 'document') {
      const named = a.documentNames.map((n) => n.trim()).filter((n) => n !== '');
      if (named.length === 0) out.push({ raw: 'Document', path: 'genres' });
      named.forEach((n) => out.push({ raw: n, path: 'documentNames' }));
    } else out.push({ raw: kindLabel(a, k), path: isOther(k) ? 'otherNames' : 'genres' });
  }
  return out;
}

function checkStages(kind: KindId, plan: StagePlan, a: GuidedAnswers, out: Issue[]): void {
  const path = `kinds.${kind}.stages`;
  if (plan.kind === 'free') {
    if (kind !== mainKind(a) || !(kind === 'action' || isOther(kind))) out.push({ path, message: 'Un tableau libre n’est possible que pour des actions ou « autre chose ».' });
    return;
  }
  if (plan.kind === 'model') {
    if (!workflowModel(plan.modelId)) out.push({ path, message: 'Ce modèle de statuts n’existe pas.' });
    return;
  }
  if (plan.kind !== 'custom') return;
  const { stages } = plan;
  if (stages.length < 2) out.push({ path, message: 'Écrivez au moins deux statuts.' });
  if (stages.length > MAX_STAGES) out.push({ path, message: 'Douze statuts au plus par sorte d’élément : gardez les plus utiles.' });
  const seen = new Set<string>();
  for (const s of stages) {
    const name = s.name.trim();
    if (name === '') out.push({ path, message: 'Un statut n’a pas de nom.' });
    else if (name.length > MAX_LABEL) out.push({ path, message: `Le nom du statut ${quoted(name.slice(0, 30))}… est trop long (120 signes au plus).` });
    else if (seen.has(sameName(name))) out.push({ path, message: `Deux statuts portent le même nom : ${quoted(name)}.` });
    seen.add(sameName(name));
  }
  if (!stages.some((s) => s.kind === 'done' || s.kind === 'cancelled')) {
    out.push({ path, message: 'Un statut doit être de la sorte « Terminée » ou « Abandonnée » : sans lui, rien ne peut être clos.' });
  }
  if (!stages.some((s) => s.kind === 'todo' || s.kind === 'active' || s.kind === 'blocked')) {
    out.push({ path, message: 'Un statut doit être de la sorte « Pas commencée », « En cours » ou « Bloquée » : une carte doit pouvoir démarrer.' });
  }
}

function checkExtra(kind: KindId, label: string, a: GuidedAnswers, out: Issue[]): void {
  const extra = a.kinds[kind]?.extra ?? [];
  const path = `kinds.${kind}.extra`;
  if (extra.length > MAX_EXTRA) out.push({ path, message: `Vingt informations ajoutées au plus pour « ${label} ».` });
  const seen = new Set(standardLabels(kind, infosOf(a, kind)).map(sameName));
  for (const e of extra) {
    const name = e.name.trim();
    if (name === '') {
      out.push({ path, message: `Une information de ${quoted(label)} n’a pas de nom.` });
      continue;
    }
    if (name.length > MAX_LABEL) out.push({ path, message: `Le nom de l’information ${quoted(name.slice(0, 30))}… est trop long (120 signes au plus).` });
    if (seen.has(sameName(name))) out.push({ path, message: `Deux informations de ${quoted(label)} portent le même nom : ${quoted(name)}.` });
    seen.add(sameName(name));
    if (e.required && kind === 'document') {
      out.push({ path, message: 'Une information d’un document ne peut pas être obligatoire : l’ajout d’un document ne la demande pas.' });
    }
    if (e.kind === 'enum') {
      const choices = e.choices.map((c) => c.trim());
      if (choices.some((c) => c === '')) out.push({ path, message: `Un choix de la liste ${quoted(name)} est vide.` });
      const filled = choices.filter((c) => c !== '');
      const choiceSeen = new Set<string>();
      for (const c of filled) {
        if (choiceSeen.has(sameName(c))) out.push({ path, message: `Deux choix de la liste ${quoted(name)} sont identiques : ${quoted(c)}.` });
        choiceSeen.add(sameName(c));
      }
      if (choiceSeen.size < 2) out.push({ path, message: `La liste de choix ${quoted(name)} demande au moins deux choix.` });
    }
  }
}

/** Contrôle des réponses : messages en français clair, un par défaut. Une réponse sans message donne une méthode sans alerte. */
export function validateAnswers(a: GuidedAnswers): Issue[] {
  const out: Issue[] = [];
  const name = a.name.trim();
  if (name === '') out.push({ path: 'name', message: 'Donnez un nom à votre méthode.' });
  else if (name.length > MAX_LABEL) out.push({ path: 'name', message: 'Le nom de la méthode est trop long (120 signes au plus).' });
  if (a.description.trim().length > 5000) out.push({ path: 'description', message: 'La description est trop longue (5 000 signes au plus).' });
  if (a.genres.length === 0) out.push({ path: 'genres', message: 'Choisissez au moins une chose à suivre.' });

  if (a.genres.includes('autre')) {
    if (a.otherNames.length === 0) out.push({ path: 'otherNames', message: 'Donnez un nom à « autre chose ».' });
    if (a.otherNames.length > MAX_OTHERS) out.push({ path: 'otherNames', message: '« Autre chose » accepte trois noms au plus.' });
    if (a.otherNames.some((n) => n.trim() === '')) out.push({ path: 'otherNames', message: 'Un des noms de « autre chose » est vide.' });
  }
  if (a.genres.includes('document')) {
    if (a.documentNames.length > MAX_DOCUMENTS) out.push({ path: 'documentNames', message: 'Dix sortes de documents au plus.' });
    if (a.documentNames.some((n) => n.trim() === '')) out.push({ path: 'documentNames', message: 'Un nom de document est vide.' });
  }
  const names = new Set<string>();
  for (const n of typeNames(a)) {
    if (n.raw.length > MAX_LABEL) out.push({ path: n.path, message: `Le nom ${quoted(n.raw.slice(0, 30))}… est trop long (120 signes au plus).` });
    if (names.has(sameName(n.raw))) out.push({ path: n.path, message: `Deux éléments portent le même nom : ${quoted(n.raw)}.` });
    names.add(sameName(n.raw));
  }

  const main = mainKind(a);
  for (const kind of kindList(a)) {
    if (kind === 'risque') continue;
    const label = kindLabel(a, kind);
    checkStages(kind, stagesOf(a, kind), a, out);
    checkExtra(kind, label, a, out);
  }
  // Un genre qui n'est pas coché ne peut pas porter un tableau libre.
  for (const [kind, choices] of Object.entries(a.kinds)) {
    if (choices.stages?.kind === 'free' && !kindList(a).includes(kind)) out.push({ path: `kinds.${kind}.stages`, message: 'Un tableau libre n’est possible que pour des actions ou « autre chose ».' });
  }
  if (main !== null) {
    if (isFreeBoard(a, main)) {
      if (a.views.includes('calendar') || a.views.includes('timeline')) out.push({ path: 'views', message: FREE_BOARD_NO_DATE });
    } else if (a.views.length === 0) {
      out.push({ path: 'views', message: `Choisissez au moins une façon de voir vos ${kindPluralLabel(a, main).toLowerCase()}.` });
    }
  }
  return out;
}

/* ----------------------------------------------------------------------------------------------------- Étapes */

type FlowBody = Omit<WorkflowDef, 'key' | 'label'>;

/** Étapes proposées pour une décision, une réunion, un document : la forme de « Méthode simple » 1.6.0. */
const DECISION_FLOW: FlowBody = {
  initial: 'a_instruire',
  states: [
    { key: 'a_instruire', label: 'À instruire', category: 'todo' },
    { key: 'prise', label: 'Prise', category: 'done' },
    { key: 'abandonnee', label: 'Abandonnée', category: 'cancelled' },
  ],
  transitions: [
    {
      from: ['a_instruire'],
      to: 'prise',
      label: 'Enregistrer la décision',
      conditions: [
        { op: 'filled', field: 'decideur' },
        { op: 'filled', field: 'date_decision' },
      ],
    },
    { from: ['a_instruire'], to: 'abandonnee', label: 'Abandonner', commentRequired: true },
    { from: ['prise', 'abandonnee'], to: 'a_instruire', label: 'Rouvrir', commentRequired: true },
  ],
};
const MEETING_FLOW: FlowBody = {
  initial: 'planifiee',
  states: [
    { key: 'planifiee', label: 'Planifiée', category: 'todo' },
    { key: 'tenue', label: 'Tenue', category: 'done' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
};
const DOCUMENT_FLOW: FlowBody = {
  initial: 'en_cours',
  states: [
    { key: 'en_cours', label: 'En cours', category: 'active' },
    { key: 'termine', label: 'Terminé', category: 'done' },
  ],
};
const DEFAULT_MODEL = 'suivi-blocage';

function customWorkflow(existing: readonly { key: string }[], label: string, plan: Extract<StagePlan, { kind: 'custom' }>): WorkflowDef {
  const used: string[] = [];
  const states: WorkflowStateDef[] = plan.stages.map((s) => {
    const key = uniqueKey(s.name, used);
    used.push(key);
    const category = s.kind === 'blocked' ? 'active' : s.kind;
    return { key, label: s.name.trim(), category, ...(s.kind === 'blocked' ? { blocked: true } : {}) };
  });
  const initial = states.find((s) => s.category === 'todo' || s.category === 'active')!.key;
  const flow: WorkflowDef = { key: uniqueKey(label, existing.map((w) => w.key)), label, initial, states };
  if (!plan.ordered) return flow;
  // « Dans l'ordre » : on avance et on revient d'une étape ; l'abandon est possible de partout et se rouvre au départ.
  const chain = states.filter((s) => s.category !== 'cancelled');
  const transitions: TransitionDef[] = [];
  for (let i = 0; i + 1 < chain.length; i++) {
    transitions.push({ from: [chain[i]!.key], to: chain[i + 1]!.key, label: chain[i + 1]!.label });
    transitions.push({ from: [chain[i + 1]!.key], to: chain[i]!.key, label: chain[i]!.label });
  }
  const cancelled = states.filter((s) => s.category === 'cancelled');
  for (const c of cancelled) transitions.push({ from: '*', to: c.key, label: c.label });
  if (cancelled.length > 0) transitions.push({ from: cancelled.map((c) => c.key), to: initial, label: 'Rouvrir', commentRequired: true });
  return { ...flow, transitions };
}

function workflowFor(kind: KindId, plan: StagePlan, label: string, existing: readonly { key: string }[]): WorkflowDef | null {
  if (plan.kind === 'free') return null;
  const asWorkflows = existing as readonly WorkflowDef[];
  if (plan.kind === 'custom') return customWorkflow(existing, label, plan);
  const key = uniqueKey(label, existing.map((w) => w.key));
  if (plan.kind === 'model') {
    const model = workflowModel(plan.modelId) ?? workflowModel(DEFAULT_MODEL)!;
    return workflowFromModel(asWorkflows, model, label);
  }
  const body = kind === 'decision' ? DECISION_FLOW : kind === 'reunion' ? MEETING_FLOW : kind === 'document' ? DOCUMENT_FLOW : null;
  if (body === null) return workflowFromModel(asWorkflows, workflowModel(DEFAULT_MODEL)!, label);
  return { key, label, ...structuredClone(body) };
}

/* ------------------------------------------------------------------------------------------------ Construction */

/** Clé et version provisoires : l'écran les remplace par celles qu'il calcule (`updateDraft` impose `{ ...définition, key, version }`). */
export const PROVISIONAL_METHOD_KEY = 'user.methode';
export const PROVISIONAL_METHOD_VERSION = '1.0.0';

const FIELD_TYPE_OF: Record<InfoKind, FieldType> = {
  text: 'text',
  longtext: 'longtext',
  number: 'number',
  date: 'date',
  boolean: 'boolean',
  enum: 'enum',
  person: 'person',
  url: 'url',
};

function standardFields(kind: KindId, infos: readonly StandardInfo[]): { fields: FieldDef[]; roles: RolesDef } {
  const has = (i: StandardInfo) => infos.includes(i);
  const fields: FieldDef[] = [];
  const roles: RolesDef = {};
  const description = () => {
    if (!has('description')) return;
    fields.push({ key: 'description', label: 'Description', type: 'longtext' });
    roles.description = 'description';
  };
  if (kind === 'decision') {
    description();
    fields.push({ key: 'decideur', label: 'Décideur', type: 'person' }, { key: 'date_decision', label: 'Date de décision', type: 'date' });
    return { fields, roles: { date: 'date_decision', assignee: 'decideur', ...roles } };
  }
  if (kind === 'reunion') {
    fields.push({ key: 'date_reunion', label: 'Date', type: 'date', required: true });
    if (has('lieu')) fields.push({ key: 'lieu', label: 'Lieu', type: 'text' });
    if (has('participants')) fields.push({ key: 'participants', label: 'Participants', type: 'longtext' });
    description();
    return { fields, roles: { date: 'date_reunion', ...roles } };
  }
  if (kind === 'document') {
    if (has('responsable')) {
      fields.push({ key: 'redacteur', label: 'Rédacteur', type: 'person' });
      roles.assignee = 'redacteur';
    }
    if (has('echeance')) {
      fields.push({ key: 'echeance', label: 'Échéance', type: 'date' });
      roles.due = 'echeance';
    }
    description();
    return { fields, roles };
  }
  description();
  if (has('responsable')) {
    fields.push({ key: 'responsable', label: 'Responsable', type: 'person' });
    roles.assignee = 'responsable';
  }
  if (has('priorite')) {
    fields.push({
      key: 'priorite',
      label: 'Priorité',
      type: 'enum',
      defaultValue: 'normale',
      options: [
        { key: 'basse', label: 'Basse' },
        { key: 'normale', label: 'Normale' },
        { key: 'haute', label: 'Haute' },
      ],
    });
    roles.priority = 'priorite';
  }
  if (has('debut')) {
    fields.push({ key: 'debut', label: 'Début', type: 'date' });
    roles.start = 'debut';
  }
  if (has('echeance')) {
    fields.push({ key: 'echeance', label: 'Échéance', type: 'date' });
    roles.due = 'echeance';
  }
  return { fields, roles };
}

function extraField(fields: readonly FieldDef[], info: ExtraInfo, kind: KindId): FieldDef {
  const type = FIELD_TYPE_OF[info.kind];
  const field = newField(fields, info.name, type);
  if (type === 'enum') {
    const used: string[] = [];
    field.options = info.choices
      .map((c) => c.trim())
      .filter((c) => c !== '')
      .map((label) => {
        const key = uniqueKey(label, used);
        used.push(key);
        return { key, label };
      });
  }
  if (info.required && kind !== 'document') field.required = true;
  return field;
}

/** Colonnes d'une liste, dans l'ordre de « Méthode simple » : repère, titre, étape, puis les champs usuels présents. */
const LIST_FIELDS = ['responsable', 'decideur', 'redacteur', 'priorite', 'date_reunion', 'date_decision', 'lieu', 'echeance'];

interface Built {
  def: MethodDefinition;
  /** Pluriel du genre principal dont l'échéance a été ajoutée pour le calendrier ou le planning ; `null` sinon. */
  addedDueFor: string | null;
  /** Vrai si le calendrier faisait partie des vues demandées quand l'échéance a été ajoutée. */
  addedDueForCalendar: boolean;
  main: ObjectTypeDef | null;
  typesByKind: Map<KindId, ObjectTypeDef[]>;
}

function lower(label: string): string {
  return label.charAt(0).toLowerCase() + label.slice(1);
}

function compute(a: GuidedAnswers): Built {
  const kinds = kindList(a);
  const main = mainKind(a);
  const wantsRisks = kinds.includes('risque');
  const named = a.documentNames.map((n) => n.trim()).filter((n) => n !== '');

  const objectTypes: ObjectTypeDef[] = [];
  const workflows: WorkflowDef[] = [];
  const typesByKind = new Map<KindId, ObjectTypeDef[]>();
  // Clés et préfixes déjà pris : les types fixes d'abord, puis le type du module Risques, avant les noms libres.
  const fixed: Record<string, { key: string; prefix: string }> = {
    action: { key: 'action', prefix: 'A' },
    decision: { key: 'decision', prefix: 'D' },
    reunion: { key: 'reunion', prefix: 'R' },
    document: { key: 'document', prefix: 'DOC' },
  };
  const takenKeys: string[] = kinds.filter((k) => k !== 'risque' && !isOther(k) && !(k === 'document' && named.length > 0)).map((k) => fixed[k]!.key);
  const takenPrefixes: string[] = kinds.filter((k) => k !== 'risque' && !isOther(k) && !(k === 'document' && named.length > 0)).map((k) => fixed[k]!.prefix);
  const reservedWorkflows: { key: string }[] = wantsRisks ? [{ key: 'risque' }] : [];
  if (wantsRisks) {
    takenKeys.push('risque');
    takenPrefixes.push('RQ');
  }
  let addedDueFor: string | null = null;
  let addedDueForCalendar = false;
  let mainType: ObjectTypeDef | null = null;

  const addType = (kind: KindId, label: string, fixedIds: { key: string; prefix: string } | null, description?: string) => {
    const plural = isOther(kind) || (kind === 'document' && !fixedIds) ? label : kindPluralLabel(a, kind);
    const key = fixedIds ? fixedIds.key : uniqueKey(label, takenKeys);
    const refPrefix = fixedIds ? fixedIds.prefix : uniqueRefPrefix(label, takenPrefixes);
    if (!fixedIds) {
      takenKeys.push(key);
      takenPrefixes.push(refPrefix);
    }
    const infos = infosOf(a, kind);
    const { fields, roles } = standardFields(kind, infos);
    for (const e of a.kinds[kind]?.extra ?? []) if (e.name.trim() !== '') fields.push(extraField(fields, e, kind));
    const plan = stagesOf(a, kind);
    const free = isFreeBoard(a, kind);
    const flow = workflowFor(kind, free ? { kind: 'free' } : plan.kind === 'free' ? defaultStages() : plan, `Statuts : ${plural}`.slice(0, MAX_LABEL), [...workflows, ...reservedWorkflows]);
    if (flow) workflows.push(flow);
    const traits: ObjectTypeDef['traits'] =
      kind === 'decision' ? ['decision'] : kind === 'reunion' ? ['meeting'] : kind === 'document' ? ['document'] : kind === 'action' || (isOther(kind) && kind === main) ? ['action'] : [];
    const type: ObjectTypeDef = { key, label, pluralLabel: plural, refPrefix, ...(description ? { description } : {}), traits, fields };
    if (kind === 'reunion') type.titleLabel = 'Sujet';
    if (flow) type.workflow = flow.key;
    if (Object.keys(roles).length > 0) type.roles = roles;
    objectTypes.push(type);
    pushTo(typesByKind, kind, type);
    if (kind === main) mainType = type;
  };

  for (const kind of kinds) {
    if (kind === 'risque') continue;
    if (kind === 'document') {
      if (named.length === 0) addType(kind, 'Document', fixed.document!, 'Un fichier rangé dans le projet, ou un document rempli depuis un modèle ; chaque nouvelle version est gardée.');
      else for (const n of named) addType(kind, n, null);
    } else addType(kind, kindLabel(a, kind), isOther(kind) ? null : fixed[kind]!);
  }

  // Vues du genre principal ; le calendrier et le planning exigent un champ date (ajouté s'il manque).
  const views: ViewDef[] = [];
  const viewKeys: string[] = [];
  const viewKey = (base: string) => {
    const key = uniqueKey(base, viewKeys);
    viewKeys.push(key);
    return key;
  };
  const columnsOf = (type: ObjectTypeDef, withState: boolean): string[] => ['ref', 'title', ...(withState ? ['state'] : []), ...LIST_FIELDS.filter((k) => type.fields.some((f) => f.key === k))];
  let dashboard: MethodDefinition['dashboard'];
  const mt = mainType as ObjectTypeDef | null;
  if (mt && main !== null) {
    const free = isFreeBoard(a, main);
    const wants = (v: GuidedView) => a.views.includes(v);
    if (wants('list')) views.push({ key: viewKey('liste'), label: mt.pluralLabel, kind: 'list', typeKeys: [mt.key], columns: columnsOf(mt, !free) });
    if (wants('kanban') || free) views.push({ key: viewKey('kanban'), label: 'Kanban', kind: 'kanban', typeKeys: [mt.key] });
    if (!free) {
      const roles = mt.roles ?? {};
      const needDue = (wants('calendar') && !roles.date && !roles.due) || (wants('timeline') && !roles.start && !roles.due && !roles.date);
      if (needDue) {
        const existing = mt.fields.find((f) => f.key === 'echeance');
        const key = existing && existing.type === 'date' ? existing.key : (() => {
          const f: FieldDef = { key: uniqueFieldKey('Échéance', mt.fields), label: 'Échéance', type: 'date' };
          mt.fields.push(f);
          return f.key;
        })();
        mt.roles = { ...roles, due: key };
        addedDueFor = mt.pluralLabel;
        addedDueForCalendar = wants('calendar');
      }
      if (wants('timeline')) views.push({ key: viewKey('planning'), label: 'Planning', kind: 'timeline', typeKeys: [mt.key] });
      if (wants('calendar')) {
        const meetings = typesByKind.get('reunion') ?? [];
        views.push({ key: viewKey('calendrier'), label: 'Calendrier', kind: 'calendar', typeKeys: [mt.key, ...meetings.map((t) => t.key)] });
      }
    } else {
      const kanban = views.find((v) => v.kind === 'kanban')!;
      dashboard = {
        cards: [
          { kind: 'view', view: kanban.key, label: mt.pluralLabel, limit: 10 },
          { kind: 'builtin', key: 'activite' },
          ...(kinds.includes('decision') ? [{ kind: 'builtin' as const, key: 'decisions' as const }] : []),
          ...(kinds.includes('reunion') ? [{ kind: 'builtin' as const, key: 'prochaine-reunion' as const }] : []),
        ],
      };
    }
  }
  for (const t of objectTypes) {
    if (t === mt) continue;
    views.push({ key: viewKey(`${t.key}_liste`), label: t.pluralLabel, kind: 'list', typeKeys: [t.key], columns: columnsOf(t, !!t.workflow) });
  }

  let def: MethodDefinition = {
    format: METHOD_FORMAT,
    formatVersion: METHOD_FORMAT_VERSION,
    key: PROVISIONAL_METHOD_KEY,
    version: PROVISIONAL_METHOD_VERSION,
    name: a.name.trim(),
    description: a.description.trim(),
    projectFields: [],
    objectTypes,
    workflows,
    phases: [],
    views,
    ...(dashboard ? { dashboard } : {}),
  };
  // Risques : l'exemple recommandé du module (valeurs « non validées », dites à relire), ajouté en dernier.
  if (wantsRisks) def = startFromRecommended(def, 'risks');
  return { def, addedDueFor, addedDueForCalendar, main: mt, typesByKind };
}

/**
 * Libellés des étapes d'une sorte d'élément, tels que la méthode les aura (page des étapes) ; `null` si elle n'en a pas
 * (tableau libre) ou si les réponses actuelles ne permettent pas de les calculer.
 */
export function stageLabels(a: GuidedAnswers, kind: KindId): string[] | null {
  try {
    const built = compute(a);
    const type = built.typesByKind.get(kind)?.[0];
    const flow = type ? built.def.workflows.find((w) => w.key === type.workflow) : undefined;
    return flow ? flow.states.map((s) => s.label) : null;
  } catch {
    return null;
  }
}

/** Définition de méthode rendue par les réponses (clé et version provisoires). Les réponses sont supposées valides. */
export function buildGuidedDraft(a: GuidedAnswers): MethodDefinition {
  return compute(a).def;
}

/* ---------------------------------------------------------------------------------------------------- Récapitulatif */

/** Remarque sur le tableau de bord d'un tableau libre, dite à la page 3 et au récapitulatif (après `FREE_BOARD_MESSAGE`). */
export const FREE_BOARD_DASHBOARD_NOTE = 'Le tableau de bord ne compte donc ni cartes terminées ni cartes en retard pour ce tableau : ces cartes n’ont pas d’échéance.';
export const RISKS_NOTE = 'Risques : le module propose des valeurs d’exemple à relire (échelles, seuils) avant de vous en servir.';

function enumerate(items: readonly string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} et ${items[items.length - 1]}`;
}

/** Le récapitulatif de la page 7, en phrases sans jargon. */
export function describeAnswers(a: GuidedAnswers): string[] {
  const built = compute(a);
  const { def } = built;
  const kinds = kindList(a);
  const lines: string[] = [`Votre méthode s’appelle ${quoted(a.name.trim())}.`];
  if (a.description.trim() !== '') lines.push(`Elle sert à : ${a.description.trim()}`);

  const suivi = kinds.map((k) => {
    if (isOther(k)) return quoted(kindLabel(a, k));
    if (k === 'document') {
      const named = a.documentNames.map((n) => n.trim()).filter((n) => n !== '');
      return named.length > 0 ? `des documents (${named.join(', ')})` : 'des documents';
    }
    return `des ${kindPluralLabel(a, k).toLowerCase()}`;
  });
  lines.push(`Vous suivrez : ${enumerate(suivi)}.`);

  const main = mainKind(a);
  for (const k of kinds) {
    if (k === 'risque') continue;
    const type = built.typesByKind.get(k)?.[0];
    if (!type) continue;
    const plural = kindPluralLabel(a, k);
    const isMain = k === main;
    if (isMain && isFreeBoard(a, k)) {
      lines.push(`Pour vos ${lower(plural)}, vous utilisez un tableau libre : vous créez vos colonnes dans chaque projet.`, FREE_BOARD_MESSAGE, FREE_BOARD_DASHBOARD_NOTE);
    } else {
      const flow = def.workflows.find((w) => w.key === type.workflow);
      const plan = stagesOf(a, k);
      const how = plan.kind === 'custom' ? (plan.ordered ? ', dans l’ordre' : ', librement') : '';
      if (flow) lines.push(`Vos ${lower(plural)} avancent par statuts${how} : ${flow.states.map((s) => s.label).join(', ')}.`);
    }
    const labels = type.fields.map((f) => f.label);
    if (labels.length > 0) lines.push(`Pour chaque ${lower(kindLabel(a, k))}, vous remplirez : ${labels.join(', ')}.`);
  }

  if (main !== null) {
    const names: Record<GuidedView, string> = { list: 'liste', kanban: 'tableau (Kanban)', calendar: 'calendrier', timeline: 'planning' };
    const chosen = (['list', 'kanban', 'calendar', 'timeline'] as const).filter((v) => def.views.some((x) => x.kind === (v === 'list' ? 'list' : v) && x.typeKeys.includes(built.main!.key)));
    if (chosen.length > 0) lines.push(`Vous verrez vos ${lower(kindPluralLabel(a, main))} en : ${enumerate(chosen.map((v) => names[v]))}.`);
  }
  if (built.addedDueFor !== null) {
    lines.push(`Une information « Échéance » est ajoutée à vos ${lower(built.addedDueFor)} pour que ${built.addedDueForCalendar ? 'le calendrier' : 'le planning'} puisse les placer.`);
  }
  if (kinds.includes('risque')) lines.push(RISKS_NOTE);
  lines.push('Rien n’est publié : vous obtenez un brouillon, que vous pourrez essayer et modifier avant de le publier.');
  return lines;
}
