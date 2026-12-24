/** Texte d'une contrainte de date (D-555), le même dans la fiche, le planning et l'historique : « Commencer exactement le 04/01/2027 ». */
import { formatDateFr } from '../../../core/domain/dates';
import { CONSTRAINT_LABELS, type TaskConstraint } from '../../../core/domain/task-constraint';

export const constraintText = (c: TaskConstraint): string => (c.date === null ? CONSTRAINT_LABELS[c.type] : `${CONSTRAINT_LABELS[c.type]} ${formatDateFr(c.date)}`);
