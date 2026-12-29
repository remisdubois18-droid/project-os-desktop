/** Annuler et rétablir d'une composition (classeur ou présentation), sur la pile commune (D-1109, D-1160). */
import { useCallback, useState } from 'react';
import type { TemplateDesign } from '../../../../core/contracts/api/documents-template-editor';
import { jsonEqual } from '../../../../core/domain/canonical';
import { tracked, trackChange, trackStep, type History, type UndoStep } from '../../../components/undo/undo-history';

export interface Steps<T> {
  value: T;
  history: History<T>;
  /** `field` : case en cours de frappe ; absent, le changement est une étape à lui seul. */
  change: (next: T, field?: string) => void;
  /** Rend l'état obtenu, ou `null` s'il n'y avait rien à défaire. */
  step: (kind: UndoStep) => T | null;
}

export function useSteps<T>(start: T): Steps<T> {
  const [trace, setTrace] = useState(() => tracked(start));
  const change = useCallback((value: T, field?: string) => {
    const at = Date.now();
    setTrace((t) => trackChange(t, value, field ?? null, at));
  }, []);
  const step = (kind: UndoStep): T | null => {
    const next = trackStep(trace, kind);
    if (next === trace) return null;
    setTrace(next);
    return next.now;
  };
  return { value: trace.now, history: trace.history, change, step };
}

const partsOf = (d: TemplateDesign): readonly unknown[] => (d.kind === 'xlsx' ? d.sheets : d.slides);

/** Vrai si, sur cette diapositive, plus d'un bloc a changé de contenu ou de rang : le bloc choisi, connu par son rang, n'est plus sûr. */
export function blocksMoved(before: TemplateDesign, after: TemplateDesign, slide: number): boolean {
  const of = (d: TemplateDesign) => { const s = d.kind === 'pptx' ? d.slides[slide] : undefined; return s?.kind === 'free' ? s.blocks : []; };
  const [a, b] = [of(before), of(after)];
  return a.length !== b.length || a.filter((x, i) => !jsonEqual(x, b[i])).length > 1;
}

/** Feuille ou diapositive à montrer après `before` devenu `after` : celle qui a changé ; `current` si elle a changé aussi, ou si aucune n'a changé. */
export function changedPart(before: TemplateDesign, after: TemplateDesign, current: number): number {
  const [a, b] = [partsOf(before), partsOf(after)];
  const changed = (i: number) => !jsonEqual(a[i] ?? null, b[i] ?? null);
  if (a.length === b.length && changed(current)) return current;
  const first = Array.from({ length: Math.max(a.length, b.length) }, (_, i) => i).find(changed);
  return Math.min(first ?? current, b.length - 1);
}
