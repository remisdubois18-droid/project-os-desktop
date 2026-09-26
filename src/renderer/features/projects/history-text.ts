/** Mise en forme lisible des événements d'historique d'un projet (onglet Historique, cockpit). */
import type { FieldValue, HistoryEvent, Item, MethodVersionRecord } from '../../../core/contracts/entities';
import { displayValue } from '../../../core/domain/fields';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';

export const ACTION_LABELS: Record<string, string> = {
  created: 'création',
  updated: 'modification',
  transitioned: 'changement de statut',
  deleted: 'suppression',
  restored: 'restauration',
  accepted: 'proposition acceptée',
  rejected: 'proposition rejetée',
  migrated: 'migration de méthode',
  migration_reverted: 'annulation de migration',
};

export function isDerogation(ev: HistoryEvent): boolean {
  return ev.action === 'transitioned' && !!(ev.data as { derogation?: unknown } | null)?.derogation;
}

export function describeProjectEvent(ev: HistoryEvent, method: MethodVersionRecord, itemsById: Map<string, Item>): { subject: string; detail: string } {
  const def = method.definition;
  if (ev.entityKind === 'project') {
    if (ev.action === 'migrated' || ev.action === 'migration_reverted') {
      const c = ev.changes.find((x) => x.field === 'methodVersion');
      return { subject: 'Projet', detail: `Version de méthode ${String(c?.before)} → ${String(c?.after)}` };
    }
    return { subject: 'Projet', detail: ev.action === 'created' ? 'Création du projet' : ev.changes.map((c) => c.field).join(', ') };
  }
  const data = (ev.data ?? {}) as { ref?: string; title?: string; comment?: string; derogation?: { reason: string; unmetConditions?: string[] } };
  const item = itemsById.get(ev.entityId);
  const type = item ? findType(def, item.typeKey) : undefined;
  const subject = `${item?.ref ?? data.ref ?? ev.entityKind}${item ? ` « ${item.title} »` : data.title ? ` « ${data.title} »` : ''}`;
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
  return { subject, detail: ACTION_LABELS[ev.action] ?? ev.action };
}
