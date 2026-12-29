/** Phrases du journal commun de l'annuaire (D-1041). Le téléphone, le courriel et l'adresse d'une personne n'y sont pas recopiés. */
import { changedWords, isOlder, namesText, textOf, type HistoryStep, type Teller } from '../team/history';
import { SUPPLIER_DETAIL_LABELS } from './index';

const nameOf = (s: HistoryStep): string => textOf(s.after ?? s.before, 'name');

export const supplierTeller = (): Teller => (step, gesture) => {
  const { before, after, changed } = step;
  const name = nameOf(step);
  if (before === null) {
    // Ajoutées d'un même geste : une seule ligne.
    const added = gesture.filter((s) => s.before === null && isOlder(s) === isOlder(step));
    if (added[0] !== step) return null;
    const older = isOlder(step);
    if (added.length > 1) return `${added.length} fiches ${older ? 'mises en commun avec l’équipe' : 'ajoutées à l’annuaire'} : ${namesText(added.map(nameOf))}`;
    return `Fiche de « ${name} » ${older ? 'mise en commun avec l’équipe' : 'ajoutée à l’annuaire'}`;
  }
  if (after === null) {
    const kept = gesture.find((s) => s.before !== null && s.after !== null);
    return kept ? `Fiche de « ${name} » réunie avec « ${nameOf(kept)} »` : `Fiche de « ${name} » retirée de l’annuaire`;
  }
  const old = textOf(before, 'name');
  const words = changedWords(changed, { other_names: 'Autres écritures', ...SUPPLIER_DETAIL_LABELS });
  if (!changed.has('name')) return words.length > 0 ? `Fiche de « ${name} » modifiée (${words.join(', ')})` : null;
  return `Fiche de « ${old} » renommée « ${name} »${words.length > 0 ? `, et modifiée (${words.join(', ')})` : ''}`;
};
