/** Mise en forme lisible des événements d'historique d'un projet (onglet Historique, cockpit). */
import type { FieldValue, HistoryEvent, Item, MethodVersionRecord } from '../../../core/contracts/entities';
import { displayValue } from '../../../core/domain/fields';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import { ACTION_LABELS as JOURNAL_ACTION_LABELS, KIND_ACTION_LABELS } from './action-labels';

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
  migrated: 'migration de méthode',
  migration_reverted: 'annulation de migration',
  'imports.reverted': 'annulation d’import',
  milestone_decided: 'décision de jalon',
  milestone_planned: 'planification de jalon',
  baseline_captured: 'nouvelle référence',
  closed: 'clôture',
  reopened: 'réouverture',
  archived: 'archivage',
  unarchived: 'sortie des archives',
};

/**
 * Libellé d'action : actions du noyau, sinon libellé du Journal en minuscule initiale (une seule table des actions à
 * libeller, MC26-COORD-7), sinon nom du module (`meetings.agenda_added` → « réunion »).
 */
const MODULE_LABELS: Record<string, string> = {
  meetings: 'réunion',
  backup: 'sauvegarde',
  studio: 'méthode',
  data: 'données',
  documents: 'document',
  risks: 'risques',
  finance: 'budget et charge',
  portfolio: 'portefeuille',
  imports: 'import',
  access: 'comptes et droits',
  providers: 'fournisseurs',
  sync: 'point de synchronisation',
  recordings: 'enregistrements',
};

/** Origine d'une proposition (`sourceKind`), telle qu'affichée (fiche d'un objet, tableau de bord). */
export const PROPOSAL_SOURCE_LABELS: Record<string, string> = {
  meeting: 'réunion',
  import: 'import',
  ai: 'assistant',
  connector: 'connecteur',
  extension: 'extension',
};

/** Genres d'éléments des modules sans objet du noyau (historique d'un projet ; demandes K-1, M-1, K-8, M-5). */
const MODULE_KIND_LABELS: Record<string, string> = {
  access_account: 'Compte',
  access_role: 'Rôle',
  access_assignment: 'Attribution',
  access_denial: 'Refus d’accès',
  provider: 'Fournisseur',
  provider_run: 'Envoi à un assistant',
  sync_point: 'Point de synchronisation',
  recording: 'Enregistrement',
  recording_consent: 'Accord d’enregistrement',
  recording_transcript: 'Transcription',
  recording_retention: 'Conservation des enregistrements',
  recording_share: 'Partage de transcription',
  recording_share_grant: 'Demande de partage',
  recording_share_authorization: 'Autorisation de partage',
  recording_share_gap: 'Écart avec le point',
  element_pack: 'Pack d’éléments',
};
export function actionLabel(ev: HistoryEvent): string {
  // Libellé propre au genre d'élément d'abord (partage des transcriptions, demande M-17).
  const byKind = KIND_ACTION_LABELS[ev.entityKind]?.[ev.action];
  if (byKind) return byKind.charAt(0).toLowerCase() + byKind.slice(1);
  if (ACTION_LABELS[ev.action]) return ACTION_LABELS[ev.action]!;
  const journal = JOURNAL_ACTION_LABELS[ev.action];
  if (journal) return journal.charAt(0).toLowerCase() + journal.slice(1);
  const module = ev.action.includes('.') ? ev.action.split('.')[0]! : '';
  return MODULE_LABELS[module] ?? ev.action;
}

/** Résumé en français fourni par un module dans `data.summary`, s'il existe. */
export function moduleSummary(ev: HistoryEvent): string | null {
  const summary = (ev.data as { summary?: unknown } | null)?.summary;
  return typeof summary === 'string' && summary.trim() ? summary : null;
}

export function isDerogation(ev: HistoryEvent): boolean {
  return ev.action === 'transitioned' && !!(ev.data as { derogation?: unknown } | null)?.derogation;
}

export function describeProjectEvent(ev: HistoryEvent, method: MethodVersionRecord, itemsById: Map<string, Item>): { subject: string; detail: string } {
  const def = method.definition;
  if (ev.entityKind === 'project') {
    const projectSummary = moduleSummary(ev);
    if (projectSummary) return { subject: 'Projet', detail: projectSummary };
    if (ev.action === 'migrated' || ev.action === 'migration_reverted') {
      const c = ev.changes.find((x) => x.field === 'methodVersion');
      return { subject: 'Projet', detail: `Version de méthode ${String(c?.before)} → ${String(c?.after)}` };
    }
    return { subject: 'Projet', detail: ev.action === 'created' ? 'Création du projet' : ev.changes.map((c) => c.field).join(', ') };
  }
  const data = (ev.data ?? {}) as { ref?: string; title?: string; comment?: string; derogation?: { reason: string; unmetConditions?: string[] }; fromId?: string; toId?: string; kind?: string; toEnd?: { ref?: string; title?: string } };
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
    const mark = (t: { text: string; charge: boolean } | null) => (t ? `${t.text}${t.charge ? ' (hors de la copie détenue)' : ''}` : 'un élément');
    const verb = dependency
      ? (ev.action === 'deleted' ? 'ne dépend plus de' : 'dépend de')
      : ev.action === 'deleted'
        ? 'n’est plus lié à'
        : 'est lié à';
    return { subject: dependency ? 'Dépendance' : 'Lien', detail: `${mark(from)} ${verb} ${mark(to)}` };
  }
  const type = item ? findType(def, item.typeKey) : undefined;
  const subject = `${item?.ref ?? data.ref ?? MODULE_KIND_LABELS[ev.entityKind] ?? ev.entityKind}${item ? ` « ${item.title} »` : data.title ? ` « ${data.title} »` : ''}`;
  const summary = moduleSummary(ev);
  if (summary) return { subject, detail: summary };
  if (ev.action === 'transitioned' && item) {
    const wf = findWorkflow(def, item.typeKey);
    const c = ev.changes[0];
    return {
      subject,
      detail:
        `${findState(wf, String(c?.before))?.label ?? c?.before} → ${findState(wf, String(c?.after))?.label ?? c?.after}` +
        (data.derogation
          ? ` — DÉROGATION : « ${data.derogation.reason} »${data.derogation.unmetConditions?.length ? ` (conditions non remplies : ${data.derogation.unmetConditions.join(' ; ')})` : ''}`
          : data.comment
            ? ` — « ${data.comment} »`
            : ''),
    };
  }
  if (ev.action === 'updated') {
    return {
      subject,
      detail: ev.changes
        .map((c) => {
          const f = type?.fields.find((x) => `fields.${x.key}` === c.field);
          const label = c.field === 'title' ? 'Titre' : f?.label ?? c.field;
          const show = (v: unknown) => (v === null || v === undefined ? '(vide)' : displayValue(f, v as FieldValue) || String(v));
          return `${label} : ${show(c.before)} → ${show(c.after)}`;
        })
        .join(' ; '),
    };
  }
  return { subject, detail: actionLabel(ev) };
}
