/** Phrase d'ajout lue (D-563) : ce que l'écran en dit, sans aucun appel (la petite fenêtre d'ajout n'en a pas le droit, D-747). */
import type { QuickAdd, QuickPart } from '../../../core/domain/quick-add';

export const partOf = <K extends QuickPart['kind']>(read: QuickAdd, kind: K) => read.parts.find((p): p is Extract<QuickPart, { kind: K }> => p.kind === kind);
export const NEEDS_PROJECT = 'Une tâche personnelle n’a pas de responsable : ajoutez « # » et le nom d’un projet.';
export const needsProject = (read: QuickAdd): boolean => !!partOf(read, 'person') && !partOf(read, 'project');
