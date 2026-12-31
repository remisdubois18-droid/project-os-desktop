/** Mise en forme lisible des événements d'historique d'un projet (onglet Historique, cockpit, fiche d'un objet). */
import type { FieldValue, HistoryEvent, Item, LinkEnd, MethodVersionRecord } from '../../../core/contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { RULE_SUMMARY } from '../../../core/domain/automation-rule-text';
import { timingChangeText } from '../../../core/domain/link-timing';
import { formatDateFr } from '../../../core/domain/dates';
import { CONSTRAINT_LABELS, type ConstraintType } from '../../../core/domain/task-constraint';
import { pausesText, readPauses } from '../../../core/domain/task-pauses';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import { REPLACEMENT_END_LABEL } from '../../../core/portfolio/dependencies';
// BAO-8, relance 1 de 4a (D-271, CH-218) : données de l'outil d'une ligne budgétaire, nommées par leur libellé.
import { historyValue, toolFieldDef, toolFields } from '../../../core/domain/tool-fields';
import { KIND_LABELS } from '../../../core/journal/kind-labels';
import { ACTION_LABELS as JOURNAL_ACTION_LABELS, KIND_ACTION_LABELS, MODULE_ACTION_LABELS, flowNameOf, journalActionText } from './action-labels';
import { parentChangeText, parentRefsOf } from './wbs/wbs-history';
import { isPurgedEventData, PURGED_EVENT_LABEL } from '../../../core/trash';
import { isLinkField, linkedIds } from '../../../core/domain/link-fields';
import { projectSheetFields } from '../../../core/vat';

export const ACTION_LABELS: Record<string, string> = {
  created: 'création',
  updated: 'modification',
  transitioned: 'changement de statut',
  deleted: 'suppression',
  restored: 'restauration',
  accepted: 'proposition acceptée',
  policy_applied: 'proposition appliquée par une politique',
  rejected: 'proposition rejetée',
  // Décision locale remplacée par celle du point : la proposition revient « en attente » (K-15, MC18-R-3).
  reset_from_point: 'décision remise en attente (décision reçue du point)',
  role_assigned: 'rôle de projet (attribution ou retrait)',
  migrated: 'changement de version de la méthode',
  migration_reverted: 'annulation du changement de version',
  left_behind_decided: 'élément resté derrière le projet tranché',
  'imports.reverted': 'annulation d’import',
  milestone_decided: 'décision de jalon',
  milestone_proof: 'preuve gardée avec une décision de jalon',
  milestone_planned: 'planification de jalon',
  baseline_captured: 'nouvelle référence',
  closed: 'clôture',
  reopened: 'réouverture',
  archived: 'archivage',
  unarchived: 'sortie des archives',
};

/** Origine d'une proposition (`sourceKind`) : table unique du noyau (Demande BAO-16-R5), réexportée pour les écrans. */
export { PROPOSAL_SOURCE_LABELS } from '../../../core/journal/proposal-sources';

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/**
 * Libellé d'action : actions du noyau, sinon libellé du Journal en minuscule initiale (une seule table des actions à libeller, MC26-COORD-7),
 * sinon nom du module, de la même table que le Journal (D-1517 : `survey.answered` → « sondage »). Une action inconnue ne montre jamais son code.
 */
export function actionLabel(ev: HistoryEvent): string {
  // Libellé propre au genre d'élément d'abord (partage des transcriptions, demande M-17).
  const byKind = KIND_ACTION_LABELS[ev.entityKind]?.[ev.action];
  if (byKind) return lowerFirst(byKind);
  if (ACTION_LABELS[ev.action]) return ACTION_LABELS[ev.action]!;
  const journal = ev.action === 'access.station_policy_set' ? journalActionText(ev.action, ev.entityKind, ev.changes) : JOURNAL_ACTION_LABELS[ruleSkipped(ev) ? 'rules.skipped' : ev.action];
  if (journal) return lowerFirst(journal);
  const module = ev.action.includes('.') ? MODULE_ACTION_LABELS[ev.action.split('.')[0]!] : undefined;
  return module ? lowerFirst(module) : 'autre changement';
}

/** Ligne d'une règle qui n'a pas pu agir. Les anciennes ont été écrites sous « appliquée » : leur résumé fait foi, le Journal ne se réécrit pas. */
const ruleSkipped = (ev: HistoryEvent): boolean =>
  ev.action === 'rules.skipped' || (ev.action === 'rules.applied' && (ev.data as { summary?: unknown } | null)?.summary === RULE_SUMMARY.skippedRule);

/** Résumé en français fourni par un module dans `data.summary`, s'il existe. */
export function moduleSummary(ev: HistoryEvent): string | null {
  // Événement d'un objet supprimé définitivement (D-326) : sa ligne reste, son contenu est effacé.
  if (isPurgedEventData(ev.data)) return PURGED_EVENT_LABEL;
  const summary = (ev.data as { summary?: unknown } | null)?.summary;
  if (!(typeof summary === 'string' && summary.trim())) return null;
  // T12 : la ligne de la règle (lue par qui lit le projet entier) dit son nom, si elle en a un ; celle de la carte ne le porte pas (leçon 1).
  const name = (ev.data as { Règle?: unknown } | null)?.Règle;
  if (typeof name === 'string' && name.trim()) {
    if (ruleSkipped(ev)) return `${summary} : « ${name} »`;
    return ev.action === 'rules.applied' ? `${summary} : par la règle « ${name} »` : summary;
  }
  const flow = flowNameOf(ev);
  return flow ? `${summary} : « ${flow} »` : summary;
}

/**
 * Ajoute « par l'automatisme « … » » à ce qu'un automatisme a écrit. Son nom vient de sa trace (`flows.fired`, même `correlationId`, écrite juste
 * après), déjà dans la liste : rien n'est lu en plus. `events` : du plus récent au plus ancien. Un statut le dit déjà dans son commentaire.
 */
export function withFlowNames(events: readonly HistoryEvent[], describe: (ev: HistoryEvent) => string): (ev: HistoryEvent) => string {
  const latest = new Map<string, string | null>();
  const by = new Map<string, string>();
  for (const ev of events) {
    if (!ev.correlationId) continue;
    const flow = latest.get(ev.correlationId);
    if (ev.action.startsWith('flows.')) latest.set(ev.correlationId, ev.action === 'flows.fired' ? flowNameOf(ev) : null);
    else if (flow && ev.action !== 'transitioned') by.set(ev.id, flow);
  }
  return (ev) => (by.has(ev.id) ? `${describe(ev)}, par l’automatisme « ${by.get(ev.id)} »` : describe(ev));
}

/** Changement de statut, jalon ou clôture passé par exception justifiée (même règle que le filtre `derogations` de `history.list`). */
export function isDerogation(ev: HistoryEvent): boolean {
  const data = ev.data as { derogation?: unknown; kind?: unknown } | null;
  if (ev.action === 'milestone_decided' || ev.action === 'closed') return data?.kind === 'derogation';
  return ev.action === 'transitioned' && !!data?.derogation;
}

/**
 * Ligne d'un événement de lien (dépendance du projet ou dépendance entrante). `byId` : objets du projet courant ;
 * `projectName` : projets visibles. La cible est résolue dans le projet, sinon par la charge `data.toEnd`
 * (extrémité de remplacement, L5-4 — la charge seule, marquée ; jamais de nom ni de statut de projet cible).
 */
export function linkEventDetail(
  ev: HistoryEvent,
  byId: ReadonlyMap<string, Pick<Item, 'id' | 'ref' | 'title'>>,
  projectName: ReadonlyMap<string, string>,
  projectId: string,
): { subject: string; targetId: string | null; detail: string } {
  const data = (ev.data ?? {}) as { fromId?: string; toId?: string; kind?: string; toEnd?: LinkEnd };
  const end = data.toEnd;
  // Lien d'un autre projet visant ce projet (EC-14) : l'aval n'est jamais nommé (projet masqué : « d’un autre projet »).
  if (ev.projectId !== projectId) {
    const target = data.toId ? byId.get(data.toId) : undefined;
    const from = ev.projectId ? projectName.get(ev.projectId) : undefined;
    const what = target ? `${target.ref} « ${target.title} »` : end ? `${end.ref} « ${end.title} »` : 'un élément de ce projet';
    const where = from ? `du projet « ${from} »` : 'd’un autre projet';
    const suffix = !target && end ? ` (${REPLACEMENT_END_LABEL})` : '';
    return {
      subject: 'Dépendance entrante',
      targetId: target?.id ?? null,
      detail: ev.action === 'deleted' ? `Un élément ${where} ne dépend plus de ${what}${suffix}` : `Un élément ${where} dépend désormais de ${what}${suffix}`,
    };
  }
  // Lien du projet : l'aval est un objet du projet ; la cible est un objet (détenu) ou la charge servie — non ouvrable.
  const dependency = data.kind !== undefined ? data.kind === 'depends_on' : true;
  const verb = dependency ? 'dépend' : 'est lié';
  const undone = dependency ? 'ne dépend plus' : 'n’est plus lié';
  const from = data.fromId ? byId.get(data.fromId) : undefined;
  const to = data.toId ? byId.get(data.toId) : undefined;
  const fromLabel = from ? `${from.ref} « ${from.title} »` : 'un élément';
  const toLabel = to ? `${to.ref} « ${to.title} »` : end ? `${end.ref} « ${end.title} »` : 'un élément qui n’est plus dans ce projet';
  const target = /^un /.test(toLabel) && dependency ? `d’${toLabel}` : `${dependency ? 'de' : 'à'} ${toLabel}`;
  const suffix = !to && end ? ` (${REPLACEMENT_END_LABEL})` : '';
  return {
    subject: dependency ? 'Dépendance' : 'Lien',
    targetId: from?.id ?? null,
    detail:
      ev.action === 'deleted'
        ? `${fromLabel} ${undone} ${target}${suffix}`
        : // GANTT-LIENS : type ou décalage changés (« R-14 dépend de R-12 : début → début, + 2 jours (avant : fin → début, 0 jour) »).
          ev.action === 'updated' && timingChangeText(ev.changes)
          ? `${fromLabel} ${verb} ${target}${suffix} : ${timingChangeText(ev.changes)}`
          : `${fromLabel} ${verb} ${target}${suffix}`,
  };
}

/** Clé de l'outil du budget (`fields.outil_depassement_*`) : sa définition, même hors type budgétaire (CH-232). */
const toolFieldOf = (field: string) => (field.startsWith('fields.') ? toolFieldDef(field.slice('fields.'.length)) : undefined);

/** Avancement réel d'un élément (D-333) : changements inscrits par `items.setProgress`. */
const ACTUAL_LABELS: Record<string, string> = { percentComplete: '% achevé', actualStart: 'Début réel', actualEnd: 'Fin réelle', constraintType: 'Contrainte de date', constraintDate: 'Date de la contrainte', deadline: 'Date limite', startHalf: 'Commence l’après-midi', endHalf: 'Finit à midi', pauses: 'Interruptions' };

const CORE_LABELS: Record<string, string> = { title: 'Titre', phase: 'Étape', state: 'Statut' };

type ItemNames = ReadonlyMap<string, Pick<Item, 'ref' | 'title'>>;

/** Champ « lien » : chaque élément nommé, jamais son identifiant, pour pouvoir retrouver un ancien choix (D-478) ; `null` : autre sorte de champ. */
function referenceText(def: FieldDef | undefined, v: unknown, itemsById: ItemNames | undefined): string | null {
  if (!def || !isLinkField(def) || !itemsById) return null;
  return linkedIds(v)
    .map((id) => {
      const linked = itemsById.get(id);
      return linked ? `${linked.ref} « ${linked.title} »` : 'un élément supprimé';
    })
    .join(', ');
}
const phaseLabel = (def: MethodDefinition, v: unknown) => def.phases.find((p) => p.key === v)?.label ?? String(v);

/** Nom et valeur d'un champ changé, pareils dans la fiche et dans l'historique du projet : jamais le code d'un champ (D-1517). */
function fieldReader(def: MethodDefinition, type: ObjectTypeDef | undefined, typeKey: string, itemsById: ItemNames | undefined) {
  const wf = findWorkflow(def, typeKey);
  const defs = [...(type?.fields ?? []), ...toolFields(def, typeKey)];
  // BAO-8, relance 2 de 4a (CH-232) : repli sur la liste unique des clés de l'outil (type qui n'est plus budgétaire).
  const fieldOf = (field: string) => defs.find((f) => `fields.${f.key}` === field) ?? toolFieldOf(field);
  const label = (field: string) => (CORE_LABELS[field] ?? ACTUAL_LABELS[field] ?? fieldOf(field)?.label ?? 'Autre information');
  const value = (field: string, v: unknown) => {
    if (field === 'startHalf' || field === 'endHalf') return v ? 'oui' : 'non';
    if (field === 'pauses') return pausesText(readPauses(typeof v === 'string' ? v : null) ?? []) || 'aucune';
    if (v === null || v === undefined || v === '') return field === 'percentComplete' ? '0 %' : '(vide)';
    // D-333 : avancement réel (`items.setProgress`), hors des champs de la méthode.
    if (field === 'percentComplete') return `${String(v)} %`;
    if (field === 'constraintType') return CONSTRAINT_LABELS[v as ConstraintType] ?? String(v);
    if (field === 'actualStart' || field === 'actualEnd' || field === 'constraintDate' || field === 'deadline') return formatDateFr(String(v)) || String(v);
    if (field === 'state') return findState(wf, String(v))?.label ?? String(v);
    if (field === 'phase') return phaseLabel(def, v);
    const known = fieldOf(field);
    return referenceText(known, v, itemsById) ?? (historyValue(known, v as FieldValue) || String(v));
  };
  return { label, value };
}

/** Détail d'un événement de la fiche d'un objet (historique local ou réponse du point, copies comprises). */
export function describeItemEvent(ev: HistoryEvent, type: ObjectTypeDef | undefined, method: MethodVersionRecord, typeKey: string, itemsById?: ItemNames): string {
  const summary = moduleSummary(ev);
  if (summary) return summary;
  const { label, value } = fieldReader(method.definition, type, typeKey, itemsById);
  switch (ev.action) {
    case 'created':
      return 'Création';
    case 'transitioned': {
      const c = ev.changes[0];
      const data = ev.data as { comment?: string; derogation?: { reason: string }; reserved?: string } | null;
      // Champs demandés ou remplis par le passage (D-596), après le statut.
      const filled = ev.changes.slice(1).map((x) => ` ; ${label(x.field)} : ${value(x.field, x.before)} → ${value(x.field, x.after)}`).join('');
      if (data?.derogation) return `Statut : ${value('state', c?.before)} → ${value('state', c?.after)} — exception justifiée : « ${data.derogation.reason} »${filled}${data.reserved ? ` ; ${data.reserved}` : ''}`;
      return `Statut : ${value('state', c?.before)} → ${value('state', c?.after)}${data?.comment ? ` — « ${data.comment} »` : ''}${filled}${data?.reserved ? ` ; ${data.reserved}` : ''}`;
    }
    case 'updated':
      // BAO-2 : un changement de parent s'écrit avec les références de l'événement, jamais l'identifiant.
      return ev.changes
        .map((c) => (c.field === 'parentId' ? parentChangeText(c, parentRefsOf(ev.data)) : `${label(c.field)} : ${value(c.field, c.before)} → ${value(c.field, c.after)}`))
        .join(' ; ');
    case 'deleted':
      return 'Suppression';
    case 'restored':
      return 'Restauration';
    case 'reordered':
      return (ev.data as { place?: string } | null)?.place === 'planning' ? 'Ligne rangée dans le planning' : 'Carte déplacée dans sa colonne';
    case 'migrated':
    case 'migration_reverted': {
      const d = ev.data as { fromVersion?: string; toVersion?: string } | null;
      const what = ev.changes.map((c) => `${label(c.field)} : ${value(c.field, c.before)} → ${value(c.field, c.after)}`).join(' ; ');
      return `${ev.action === 'migrated' ? `Changement de version ${d?.fromVersion ?? ''} → ${d?.toVersion ?? ''}` : 'Annulation du changement de version'}${what ? ` (${what})` : ''}`;
    }
    default: {
      const label = actionLabel(ev);
      return label.charAt(0).toUpperCase() + label.slice(1);
    }
  }
}

const PROJECT_LABELS: Record<string, string> = { name: 'Nom', code: 'Code', description: 'Description', status: 'Statut', currentPhase: 'Étape' };
/** Ce qui a changé dans un projet, par son libellé (D-1517) : un champ que la méthode n'a plus se dit « autre information », jamais son code. */
function projectChanges(ev: HistoryEvent, def: MethodDefinition): string {
  const sheet = projectSheetFields(def);
  const labelOf = (field: string): string => {
    const phase = /^phases\.(.+)\.plannedEnd$/.exec(field)?.[1];
    if (phase) return `Fin prévue de l’étape « ${def.phases.find((p) => p.key === phase)?.label ?? 'supprimée'} »`;
    const role = /^roles\.([^.]+)/.exec(field)?.[1];
    if (role) return `Rôle « ${def.projectRoles?.find((r) => r.key === role)?.label ?? 'supprimé'} »`;
    return PROJECT_LABELS[field] ?? sheet.find((f) => `fields.${f.key}` === field)?.label ?? 'Autre information';
  };
  return [...new Set(ev.changes.map((c) => labelOf(c.field)))].join(', ');
}

export function describeProjectEvent(ev: HistoryEvent, method: MethodVersionRecord, itemsById: ReadonlyMap<string, Pick<Item, 'id' | 'ref' | 'title' | 'typeKey'>>): { subject: string; detail: string } {
  const def = method.definition;
  if (ev.entityKind === 'project') {
    const projectSummary = moduleSummary(ev);
    if (projectSummary) return { subject: 'Projet', detail: projectSummary };
    if (ev.action === 'migrated' || ev.action === 'migration_reverted') {
      const c = ev.changes.find((x) => x.field === 'methodVersion');
      return { subject: 'Projet', detail: `Version de méthode ${String(c?.before)} → ${String(c?.after)}` };
    }
    return { subject: 'Projet', detail: ev.action === 'created' ? 'Création du projet' : ev.changes.length > 0 ? projectChanges(ev, def) : actionLabel(ev) };
  }
  const data = (ev.data ?? {}) as { ref?: string; title?: string; comment?: string; derogation?: { reason: string; unmetConditions?: string[] }; reserved?: string; fromId?: string; toId?: string; kind?: string; toEnd?: { ref?: string; title?: string } };
  const item = itemsById.get(ev.entityId);
  if (ev.entityKind === 'link') {
    // Extrémités résolues à la lecture (lot L5-4) : objet détenu d'abord, sinon la charge servie par le lien
    // (`data.toEnd`) marquée — référence et titre seuls ; jamais de nom ni de statut de projet cible.
    const label = (id: string | undefined, end?: { ref?: string; title?: string }) => {
      const it = id ? itemsById.get(id) : undefined;
      if (it) return { text: `${it.ref} « ${it.title} »`, charge: false };
      if (end?.ref) return { text: `${end.ref} « ${end.title ?? ''} »`, charge: true };
      return null;
    };
    const from = label(data.fromId);
    const to = label(data.toId, data.toEnd);
    const dependency = data.kind === 'depends_on';
    const mark = (t: { text: string; charge: boolean } | null) => (t ? `${t.text}${t.charge ? ` (${REPLACEMENT_END_LABEL})` : ''}` : 'un élément');
    const verb = dependency
      ? (ev.action === 'deleted' ? 'ne dépend plus de' : 'dépend de')
      : ev.action === 'deleted'
        ? 'n’est plus lié à'
        : 'est lié à';
    // GANTT-LIENS : type ou décalage changés, avant et après.
    const timing = ev.action === 'updated' ? timingChangeText(ev.changes) : null;
    return { subject: dependency ? 'Dépendance' : 'Lien', detail: `${mark(from)} ${verb} ${mark(to)}${timing ? ` : ${timing}` : ''}` };
  }
  const type = item ? findType(def, item.typeKey) : undefined;
  const subject = `${item?.ref ?? data.ref ?? KIND_LABELS[ev.entityKind] ?? ev.entityKind}${item ? ` « ${item.title} »` : data.title ? ` « ${data.title} »` : ''}`;
  const summary = moduleSummary(ev);
  if (summary) return { subject, detail: summary };
  const { label: nameOf, value } = fieldReader(def, type, item?.typeKey ?? '', itemsById);
  const changeText = (c: HistoryEvent['changes'][number]) => `${nameOf(c.field)} : ${value(c.field, c.before)} → ${value(c.field, c.after)}`;
  if (ev.action === 'transitioned' && item) {
    const wf = findWorkflow(def, item.typeKey);
    const c = ev.changes[0];
    return {
      subject,
      detail:
        `${findState(wf, String(c?.before))?.label ?? c?.before} → ${findState(wf, String(c?.after))?.label ?? c?.after}` +
        (data.derogation
          ? ` — EXCEPTION JUSTIFIÉE : « ${data.derogation.reason} »${data.derogation.unmetConditions?.length ? ` (conditions non remplies : ${data.derogation.unmetConditions.join(' ; ')})` : ''}`
          : data.comment
            ? ` — « ${data.comment} »`
            : '') +
        ev.changes.slice(1).map((x) => ` ; ${changeText(x)}`).join('') +
        (data.reserved ? ` ; ${data.reserved}` : ''),
    };
  }
  if (ev.action === 'updated') {
    return {
      subject,
      detail: ev.changes
        .map(changeText)
        .join(' ; '),
    };
  }
  return { subject, detail: actionLabel(ev) };
}
