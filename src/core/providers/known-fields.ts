/**
 * Champs d'une méthode dont la valeur est à masquer avant un envoi à une IA, quel que soit le module qui les lit (D-846) : tout nombre qui dit
 * une somme d'argent, tout texte court qui nomme des personnes. Le nom d'un champ suffit : une méthode d'équipe ou un module nouveau n'a rien à
 * déclarer. L'essai `masquage-champs-relies` échoue dès qu'un champ d'une méthode fournie n'est rangé d'aucun côté.
 */
import type { FieldValues } from '../contracts/entities';
import type { FieldDef, MethodDefinition } from '../contracts/method';
import { shownField } from '../domain/amount-fields';
import { foldText } from '../domain/text';
import { civilityNames } from './anonymize';

const MONEY_UNIT = /[€$£]|\b(?:eur|euros?|usd|gbp|chf|dollars?|francs?)\b/i;
const MONEY_WORDS = /\b(?:montants?|prix|couts?|budgets?|budgetaires?|enveloppes?|acomptes?|avances?|penalites?|retenues?|factures?|devis|tarifs?|honoraires?|depenses?|recettes?|subventions?|salaires?|loyers?|solde|remises?|economies?|gains?|plafond|net a payer|deja recu|deja paye)\b/;
/** Un nombre qui compte autre chose, même si son nom parle d'argent (« Tolérance de coût (%) », « Jours facturés »). */
const COUNTED = /%|\b(?:jours?|mois|heures?|semaines?|points?|nombre|quantites?)\b|\(j\)/;

export function isMoneyField(method: MethodDefinition, typeKey: string | null, field: FieldDef): boolean {
  if (field.type !== 'number') return false;
  const shown = typeKey === null ? field : shownField(method, typeKey, field);
  if (shown.format === 'amount' || (shown.unit && MONEY_UNIT.test(shown.unit))) return true;
  if (shown.format) return false;
  const label = foldText(field.label);
  return MONEY_WORDS.test(label) && !COUNTED.test(label);
}

const PEOPLE_WORDS = /\b(?:personnes?|pour qui|remis a|payeurs?|contacts?|interlocuteurs?|interlocutrices?|responsables?|participants?|participantes?|intervenants?|intervenantes?|referents?|referentes?|signataires?|auteurs?|beneficiaires?|demandeurs?|demandeuses?|decideurs?|pilotes?|animateurs?|animatrices?|formateurs?|formatrices?|invites?|noms?)\b/;

/** Texte court qui nomme des personnes (« Personnes consultées », « Remis à »). */
export const isPeopleText = (field: FieldDef): boolean => field.type === 'text' && !field.format && PEOPLE_WORDS.test(foldText(field.label));

/* ------------------------------------------------------------------------------------------------ Noms d'une saisie libre */

/** Ce qui sépare un nom d'un autre, ou d'une précision, dans une saisie libre (« Jean Martin et Mia Durand », « Mia Durand (achats) »). */
const NAME_BREAK = /[,;:/&()|\r\n]|\s[-–—]\s|\s(?:et|ou)\s/u;
const NAME_WORD = /^(?:\p{Lu}[\p{L}'’-]*|(?:de|du|des|la|le|van|von|der|di|da|del|el|ben|d['’]\p{Lu}[\p{L}'’-]*))$/u;
/** Mots d'une organisation : la saisie désigne une entreprise ou un service, qui ne sont pas masqués. */
const ORGANISATION = new Set(
  ('agence association assurance assurances banque bureau cabinet clinique college comite commune communaute conseil departement direction ecole entreprise equipe equipes etablissement etablissements ' +
    'garage groupe hopital imprimerie lycee metropole ministere mutuelle pole prefecture region sarl sas service services societe syndicat transports tous toutes universite ville').split(' '),
);
/** Mots d'un service, d'un rôle ou d'un accueil : jamais le nom d'une personne. */
const NOT_A_PERSON = new Set(
  ('accueil achat achats administratif administration agence agent agents assistance astreinte atelier bureau cabinet cellule centre chef clientele clients comite commercial commerciale commerciaux ' +
    'communication comptabilite conseil contact depot direction directeur directrice division equipe equipes exploitation facturation financier general generale gestion groupe informatique ' +
    'interne juridique livraison logistique maintenance marketing metier metiers planning pole production projet projets public qualite reception regie relation relations responsable ressources ' +
    'humaines secretariat section securite service services siege site societe standard support technicien technicienne technique techniques travaux unite usagers utilisateurs vente ventes').split(' '),
);

/** Noms d'une saisie libre : la saisie entière, le nom sans sa civilité, et chaque partie d'au moins deux mots. */
export function namesWritten(raw: string): string[] {
  const parts = raw.split(NAME_BREAK).map((p) => p.trim()).filter((p) => /\S\s+\S/u.test(p));
  return [raw.trim(), ...civilityNames(raw), ...parts].filter(Boolean);
}

/** Deux à quatre mots écrits comme un nom de personne (« Mia Durand », « DURAND Mia ») : chacun de ses mots se reconnaît alors seul. */
export function looksLikePerson(written: string): boolean {
  const words = written.trim().split(/\s+/);
  return words.length >= 2 && words.length <= 4 && words.every((w) => NAME_WORD.test(w)) && !words.some((w) => NOT_A_PERSON.has(foldText(w)));
}

export interface NamesFound {
  /** Personnes : reconnues en entier, ou par un seul de leurs mots. */
  people: string[];
  /** Autres désignations : reconnues en entier seulement. */
  whole: string[];
}

export function namesOf(raw: string): NamesFound {
  const found = namesWritten(raw);
  const organisation = (n: string) => foldText(n).split(/[^\p{L}]+/u).some((w) => ORGANISATION.has(w));
  // La saisie entière compte pour chacune de ses parties : « Service achats et Mia Durand » garde la personne.
  return { people: found.filter((n) => looksLikePerson(n) && !organisation(n)), whole: found.filter((n) => !looksLikePerson(n) && !organisation(n)) };
}

/** Plus petite somme reconnue sans « € » : en dessous, elle se confond avec un nombre de jours, de lots ou de personnes. */
const MONEY_MIN = 100;
/** Sommes d'un élément, ou de la fiche du projet (`typeKey` nul). */
export function moneyValues(method: MethodDefinition, typeKey: string | null, fields: readonly FieldDef[], values: FieldValues): number[] {
  return fields.flatMap((f) => {
    const v = isMoneyField(method, typeKey, f) ? values[f.key] : null;
    return typeof v === 'number' && Number.isFinite(v) && Math.abs(v) >= MONEY_MIN ? [v] : [];
  });
}
