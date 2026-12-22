/**
 * Contrôle d'une liaison dès son choix (STU-12, audit du 21/12/2026) : les mêmes règles que la validation du service, appliquées aux
 * liaisons à l'écran, avant l'enregistrement. Logique pure. Les problèmes du fichier (sans emplacement) restent ceux du service : ils
 * ne dépendent d'aucun choix.
 */
import type { Binding, BindingIssue, TemplateSlot } from '../../../core/contracts/api/documents';
import type { MethodDefinition } from '../../../core/contracts/method';
import { reservedMinutesIssues, validateMinutesBindings } from '../../../core/documents/minutes-sources';
import { validateBindings } from '../../../core/documents/sources';

export function liveIssues(
  saved: BindingIssue[],
  bindings: Binding[],
  slots: TemplateSlot[],
  target: { def: MethodDefinition; docTypeKey: string } | { minutesFormat: string } | null,
): BindingIssue[] {
  if (!target) return saved;
  const computed = 'def' in target ? ordinaryIssues(bindings, slots, target) : validateMinutesBindings(bindings, slots, { format: target.minutesFormat });
  return [...saved.filter((i) => i.slot === null), ...computed.filter((i) => i.slot !== null)];
}

function ordinaryIssues(bindings: Binding[], slots: TemplateSlot[], target: { def: MethodDefinition; docTypeKey: string }): BindingIssue[] {
  const reserved = reservedMinutesIssues(bindings);
  return [...reserved, ...validateBindings(bindings, slots, target).filter((i) => !reserved.some((r) => r.slot === i.slot))];
}
