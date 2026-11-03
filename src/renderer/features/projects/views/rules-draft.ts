/**
 * Brouillon d'une règle automatique dans l'éditeur (T12a) : conversion règle ↔ choix des listes, sans React (testée sans importer un `.tsx`). Le brouillon n'est
 * qu'un état d'écran ; la règle est jugée par le noyau (`validateRuleSpec`) puis par le serveur, qui refuse en entier ce qui est hors bornes.
 */
import type { RuleRecord } from '../../../../core/contracts/api/rules';
import { ONLY_CHOICES, THEN_CHOICES, WHEN_CHOICES } from '../../../../core/domain/automation-rule-text';
import type { RuleSpec } from '../../../../core/domain/automation-rules';

export type WhenKind = (typeof WHEN_CHOICES)[number]['kind'];
export type OnlyKind = (typeof ONLY_CHOICES)[number]['kind'];
export type ThenKind = (typeof THEN_CHOICES)[number]['kind'];
export interface Draft {
  name: string;
  when: { kind: WhenKind; ref: string };
  only: { kind: OnlyKind; ref: string }[];
  then: { kind: ThenKind; ref: string; text: string }[];
}

export const needsColumn = (k: string): boolean => k === 'arrives' || k === 'column-is' || k === 'column-not' || k === 'move';
export const needsLabel = (k: string): boolean => k === 'labelAdded' || k === 'label-has' || k === 'label-not' || k === 'label-add' || k === 'label-remove';

/** Déclencheurs d'échéance (T12c) : la règle agit à l'ouverture de l'application, pas à l'occasion d'un geste. */
export const isDueKind = (k: string): boolean => k === 'dueIn' || k === 'dueToday' || k === 'overdue';

export function toSpec(d: Draft): unknown {
  const when =
    d.when.kind === 'arrives'
      ? { kind: 'arrives', column: d.when.ref }
      : d.when.kind === 'labelAdded'
        ? { kind: 'labelAdded', label: d.when.ref }
        : d.when.kind === 'dueIn'
          ? { kind: 'dueIn', days: Number(d.when.ref) }
          : d.when.kind === 'dueToday' || d.when.kind === 'overdue'
            ? { kind: d.when.kind }
            : { kind: 'done' };
  const only = d.only.map((c) => {
    if (c.kind === 'notDone') return { kind: 'notDone' };
    if (c.kind === 'column-is' || c.kind === 'column-not') return { kind: 'column', column: c.ref, is: c.kind === 'column-is' };
    return { kind: 'label', label: c.ref, has: c.kind === 'label-has' };
  });
  const then = d.then.map((a) => {
    if (a.kind === 'move') return { kind: 'move', column: a.ref };
    if (a.kind === 'label-add' || a.kind === 'label-remove') return { kind: 'label', mode: a.kind === 'label-add' ? 'add' : 'remove', label: a.ref };
    if (a.kind === 'done-on' || a.kind === 'done-off') return { kind: 'done', done: a.kind === 'done-on' };
    if (a.kind === 'comment') return { kind: 'comment', text: a.text };
    return { kind: 'archive' };
  });
  return { when, only, then };
}

export function toDraft(rule: RuleRecord | null): Draft {
  if (!rule || !rule.spec) return { name: rule?.name ?? '', when: { kind: 'arrives', ref: '' }, only: [], then: [{ kind: 'done-on', ref: '', text: '' }] };
  const s: RuleSpec = rule.spec;
  return {
    name: rule.name,
    when:
      s.when.kind === 'arrives'
        ? { kind: 'arrives', ref: s.when.column }
        : s.when.kind === 'labelAdded'
          ? { kind: 'labelAdded', ref: s.when.label }
          : s.when.kind === 'dueIn'
            ? { kind: 'dueIn', ref: String(s.when.days) }
            : s.when.kind === 'dueToday' || s.when.kind === 'overdue'
              ? { kind: s.when.kind, ref: '' }
              : { kind: 'done', ref: '' },
    only: s.only.map((c) => (c.kind === 'notDone' ? { kind: 'notDone' as const, ref: '' } : c.kind === 'column' ? { kind: c.is ? ('column-is' as const) : ('column-not' as const), ref: c.column } : { kind: c.has ? ('label-has' as const) : ('label-not' as const), ref: c.label })),
    then: s.then.map((a) => {
      if (a.kind === 'move') return { kind: 'move' as const, ref: a.column, text: '' };
      if (a.kind === 'label') return { kind: a.mode === 'add' ? ('label-add' as const) : ('label-remove' as const), ref: a.label, text: '' };
      if (a.kind === 'done') return { kind: a.done ? ('done-on' as const) : ('done-off' as const), ref: '', text: '' };
      if (a.kind === 'comment') return { kind: 'comment' as const, ref: '', text: a.text };
      return { kind: 'archive' as const, ref: '', text: '' };
    }),
  };
}

