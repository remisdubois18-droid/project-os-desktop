/**
 * Projet d'exemple (D-1102) : un petit projet neutre, dans la « Méthode simple », pour voir les écrans remplis avant de créer le sien. Les dates
 * partent d'aujourd'hui et tombent un jour de travail : ni week-end ni jour férié (D-1294). Ce sont des éléments ordinaires : rien ne les distingue des vrais, sauf l'identifiant du projet gardé dans les réglages.
 */
import type { FieldValues } from '../contracts/entities';
import { addDays } from './dates';
import { holidayDates } from './public-holidays';

export const EXAMPLE_NAME = 'Projet d’exemple : aménager une salle';
export const EXAMPLE_CODE = 'EXEMPLE';
export const EXAMPLE_METHOD = 'builtin.simple';

export interface ExampleItem {
  typeKey: string;
  title: string;
  fields: FieldValues;
  /** Statut à donner après la création ; absent : celui de départ. */
  to?: string;
}

const isRest = (date: string): boolean => [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay()) || holidayDates(Number(date.slice(0, 4))).includes(date);

export function exampleProject(today: string, me: string | null): { name: string; description: string; items: ExampleItem[]; meeting: { title: string; date: string } } {
  /** Le jour voulu, ou le jour de travail voisin : après pour une date à venir, avant pour une date passée. L'ordre des dates est gardé. */
  const day = (n: number) => {
    let date = addDays(today, n);
    while (isRest(date)) date = addDays(date, n < 0 ? -1 : 1);
    return date;
  };
  const mine: FieldValues = me ? { responsable: me } : {};
  return {
    name: EXAMPLE_NAME,
    description: 'Transformer une pièce vide en salle de réunion : travaux légers, mobilier, écran, puis ouverture aux équipes.',
    items: [
      { typeKey: 'action', title: 'Mesurer la pièce et dessiner le plan', fields: { ...mine, debut: day(-9), echeance: day(-6) }, to: 'terminee' },
      { typeKey: 'action', title: 'Demander deux devis pour le mobilier', fields: { ...mine, priorite: 'haute', debut: day(-5), echeance: day(-1), description: 'Une table pour huit personnes, huit chaises, un meuble bas.' }, to: 'en_cours' },
      { typeKey: 'action', title: 'Faire vérifier les prises électriques', fields: { ...mine, echeance: today } },
      { typeKey: 'action', title: 'Choisir l’écran et son support', fields: { ...mine, debut: day(1), echeance: day(5) } },
      { typeKey: 'action', title: 'Repeindre les murs', fields: { debut: day(6), echeance: day(10) } },
      { typeKey: 'action', title: 'Installer le mobilier et essayer la salle', fields: { priorite: 'haute', debut: day(13), echeance: day(16) } },
      { typeKey: 'decision', title: 'Acheter ou louer l’écran ?', fields: { date_limite: day(4), options_etudiees: 'Acheter : plus cher au départ. Louer : remplacement compris.' } },
      { typeKey: 'risque', title: 'Le mobilier arrive en retard', fields: { probabilite: 'possible', impact: 'modere', strategie: 'reduire', plan_traitement: 'Garder les anciennes chaises jusqu’à la livraison.' } },
    ],
    meeting: { title: 'Point d’avancement', date: day(2) },
  };
}
