/**
 * Champs remplis plus tard par un autre geste (D-1108) : « Levée le » par « Lever… », « Payée le » par le paiement. À la création d'un élément, ils sont
 * rangés sous « Plus de champs ». Deux sources : les réglages de modules de la méthode, qui désignent ces champs, et la description du champ quand la
 * méthode l'écrit elle-même (« Rempli par « … » »).
 */
import type { FieldDef, MethodDefinition } from '../contracts/method';

/** Noms, dans les réglages de modules, des champs écrits par un geste qui vient après la création. */
const LATER_SETTINGS: ReadonlySet<string> = new Set(['spotField', 'liftedField', 'trainedOnField', 'lastCheckField', 'lastReviewField', 'paymentDateField', 'retentionReleasedField', 'oldReturnedField', 'receivedField', 'receivedOnField', 'proofSentField', 'outcomeField']);
const FILLED_BY = /^Remplie? par «/;

function collect(node: unknown, typeKey: string, found: Set<string>, depth = 0): void {
  if (typeof node !== 'object' || node === null || depth > 8) return;
  const block = node as Record<string, unknown>;
  if (block.typeKey === typeKey) {
    for (const [name, value] of Object.entries(block)) if (LATER_SETTINGS.has(name) && typeof value === 'string') found.add(value);
  }
  for (const child of Object.values(block)) collect(child, typeKey, found, depth + 1);
}

/** Clés des champs de ce type à ranger sous « Plus de champs » à la création ; jamais un champ obligatoire. */
export function filledLater(def: Pick<MethodDefinition, 'modules'>, type: { key: string; fields: readonly FieldDef[] }): ReadonlySet<string> {
  const found = new Set<string>();
  collect(def.modules, type.key, found);
  return new Set(type.fields.filter((f) => !f.required && (found.has(f.key) || FILLED_BY.test(f.description ?? ''))).map((f) => f.key));
}
