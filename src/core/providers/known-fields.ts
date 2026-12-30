/**
 * Champs d'une méthode dont la valeur est à masquer avant un envoi à une IA, quel que soit le module qui les lit (D-846) : tout nombre qui dit
 * une somme d'argent, tout texte qui nomme des personnes, tout titre d'un élément qui en est une (D-1265). Le nom d'un champ suffit : une méthode d'équipe ou un module nouveau n'a rien à
 * déclarer. L'essai `masquage-champs-relies` échoue dès qu'un champ d'une méthode fournie n'est rangé d'aucun côté.
 */
import type { FieldValues } from '../contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../contracts/method';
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

/** Texte long qui liste des personnes (« Participants », « Contacts ») : seules celles écrites comme un nom y sont prises (D-1265). */
export const isPeopleList = (field: FieldDef): boolean => field.type === 'longtext' && (PEOPLE_WORDS.test(foldText(field.label)) || /\bparties prenantes\b/.test(foldText(field.label)));

const COMPANY_TYPE = /\b(?:fournisseurs?|prestataires?|clients?|clientes?)\b/;
const PERSON_TYPE = /\b(?:parties? prenantes?|membres?|candidats?|candidates?|stagiaires?|benevoles?|inscrits?|inscrites?|elus?|elues?|acteurs?)\b/;
/**
 * Ce que dit le titre d'un élément de ce type : une personne (« Partie prenante »), une entreprise qui peut être une personne
 * (« Fournisseur »), ou ni l'une ni l'autre (D-1265).
 */
export function titleNames(type: Pick<ObjectTypeDef, 'label'>): 'person' | 'company' | null {
  const label = foldText(type.label);
  return COMPANY_TYPE.test(label) ? 'company' : PERSON_TYPE.test(label) || PEOPLE_WORDS.test(label) ? 'person' : null;
}

/* ------------------------------------------------------------------------------------------------ Noms d'une saisie libre */

/** Ce qui sépare un nom d'un autre, ou d'une précision, dans une saisie libre (« Jean Martin et Mia Durand », « Mia Durand (achats) »). */
const NAME_BREAK = /[,;:/&()|\r\n]|\s[-–—]\s|\s(?:et|ou)\s/u;
const NAME_WORD = /^(?:\p{Lu}[\p{L}'’-]*|(?:de|du|des|la|le|van|von|der|di|da|del|el|ben|d['’]\p{Lu}[\p{L}'’-]*))$/u;
/** Mots d'une organisation : la saisie désigne une entreprise ou un service, qui ne sont pas masqués. */
const ORGANISATION = new Set(
  ('agence association assurance assurances banque bureau cabinet clinique college comite commune communaute conseil departement direction ecole entreprise equipe equipes etablissement etablissements ' +
    'associations caisse chambre federation fondation garage gendarmerie groupe hopital imprimerie lycee metropole ministere mutuelle police pole prefecture region sarl sas service services societe syndicat ' +
    'syndicats transports tresorerie tous toutes universite ville').split(' '),
);
/** Mots d'un service, d'un rôle ou d'un accueil : jamais le nom d'une personne. */
const NOT_A_PERSON = new Set(
  ('accueil achat achats acteurs administratif administration agence agent agents assistance astreinte atelier bureau cabinet cellule centre chef clientele clients comite commercial commerciale commerciaux ' +
    'citoyens collaborateurs communication comptabilite conseil contact depot direction directeur directrice division elus enfants equipe equipes exploitation facturation familles financier fournisseurs general generale gestion groupe habitants informatique ' +
    'interne juridique livraison logistique maintenance marketing medias metier metiers parents partenaires planning pole presse prestataires production projet projets public qualite reception regie relation relations responsable ressources ' +
    'humaines riverains salaries secretariat section securite service services siege site societe standard support technicien technicienne technique techniques travaux unite usagers utilisateurs vente ventes').split(' '),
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

const isOrganisation = (n: string): boolean => foldText(n).split(/[^\p{L}]+/u).some((w) => ORGANISATION.has(w));

export function namesOf(raw: string): NamesFound {
  const found = namesWritten(raw);
  // La saisie entière compte pour chacune de ses parties : « Service achats et Mia Durand » garde la personne.
  return { people: found.filter((n) => looksLikePerson(n) && !isOrganisation(n)), whole: found.filter((n) => !looksLikePerson(n) && !isOrganisation(n)) };
}

/** Ce qui sépare deux noms dans une liste : ponctuation, signes d'une liste, d'un tableau ou d'une adresse, chiffres, fin de phrase. */
const LIST_BREAK = /[,;:/&()|\r\n\t<>«»"“”*_~#=[\]{}+@•·▪►\d]|(?<=\p{L}{2})[.!?…]|\s[-–—]|[-–—]\s/u;
/**
 * Une à trois initiales devant un nom de famille (« J. Martin », « J.-P. Martin »), en tête d'un morceau ou après « et », « avec »… Le nom finit le
 * morceau, ou un de ces mots le suit : « Bâtiment B. Prévoir un badge » n'en donne pas.
 */
const INITIALS = /(?:^\s*|\s(?:et|ou|avec|pour|par|de|à)\s+)(?:\p{Lu}\.[ -]?){1,3}(\p{Lu}[\p{L}'’-]+)(?=\s*$|\s+(?:et|ou|avec|pour|par|de|à|\p{Lu}[\p{L}'’-]*)(?!\p{L}))/gu;
/** Particule (« de », « van ») ; « d’Ormesson » porte le nom avec elle. */
const PARTICLE = /^\p{Ll}+$/u;
/** Ce qui porte souvent le nom de quelqu'un sans le désigner (« Lycée Jean Moulin »). */
const NAMED_AFTER = new Set('association associations cabinet clinique college ecole entreprise fondation garage gymnase hopital imprimerie lycee mediatheque musee residence societe stade theatre universite'.split(' '));
/** Titres qui sont aussi des noms de famille : « Paul Maître » et « Jean Maire » se lisent en entier. */
const TITLE_OR_NAME = new Set(['maire', 'maitre']);
/** En plus des mots d'un service, ceux qui entourent un nom dans une liste : civilité, présence, verbe, organisme. */
const AROUND_A_NAME = new Set(
  ('m mr mm mme mmes mlle mlles madame monsieur mademoiselle mesdames messieurs docteur dr maitre me professeur pr maire ' +
    'present presents presente presentes excuse excuses excusee excusees absent absents absente absentes participants participantes invites invitees contacts liste membres personnes copie ' +
    'appeler avertir confirmer consulter contacter convier convoquer demander ecrire informer inviter joindre prevenir relancer rencontrer remercier solliciter voir avec sauf selon pour par ' +
    'action actions adjoint adjointe agglomeration anciens ancienne assistant assistante bibliotheque caserne combattants credit credits compte croix delegue deleguee departemental departementale departements dsi elu elue finances habitat intercommunal intercommunale logement logements structure maison ' +
    'maitrise mission municipal municipale municipaux nationale national naturel oeuvre office ouvrage parc pays pompiers poste president presidente publiques publics quartier referent referente regional regionale rendu reseau reseaux reunion sante sapeurs secours social sociale sociaux ' +
    'syndical syndicale syndicales territoire territoires territorial territoriale travail urbaine urbain usager val voirie').split(' '),
);
/** Mot qui ne fait pas un nom à deux avec son voisin (« Anne Le » de « Anne Le Goff »). */
const ARTICLE = /^(?:d[eu]s?|l[ae]s?|van|von|der|di|da|del|el|ben)$/iu;
const SMALL_WORDS = new Set('le la les un une des ce cette ces dans tous toutes il elle ils elles nous vous on en au aux'.split(' '));
const NAME_WORDS_MAX = 4;

export interface PeopleWritten {
  /** Noms entiers, tels qu'écrits. */
  names: string[];
  /** Leurs mots : chacun se reconnaît seul, avec une capitale. */
  words: string[];
}

/** Suites de mots écrits comme un nom, dans un morceau de texte : un mot de service, d'organisme ou de civilité en sépare deux. */
function nameRuns(piece: string): string[][] {
  const runs: string[][] = [[]];
  for (const word of piece.split(/\s+/u)) {
    const plain = foldText(word);
    if (NAMED_AFTER.has(plain)) runs.push([word]);
    else if (NAME_WORD.test(word) && ((TITLE_OR_NAME.has(plain) && runs.at(-1)!.length === 1) || ![NOT_A_PERSON, ORGANISATION, AROUND_A_NAME].some((s) => s.has(plain)))) runs.at(-1)!.push(word);
    else runs.push([]);
  }
  return runs.flatMap((run) => {
    if (NAMED_AFTER.has(foldText(run[0] ?? ''))) return [];
    const first = run.findIndex((w) => !PARTICLE.test(w));
    const last = run.findLastIndex((w) => !PARTICLE.test(w));
    return last - first >= 1 ? [run.slice(first, last + 1)] : [];
  });
}

/**
 * Personnes d'un titre ou d'une liste, écrites comme un nom (« Mia Durand <mia@…> », « DURAND Mia », « J. Durand », « Mme Durand ») : une
 * organisation, un groupe (« Direction », « Riverains ») ou une phrase ne donne rien (D-1265).
 */
export function peopleWritten(raw: string): PeopleWritten {
  const text = raw.normalize('NFC');
  const pieces = text.split(LIST_BREAK);
  const runs = pieces.flatMap(nameRuns);
  // Trois mots ou plus : un nom composé, ou un nom suivi d'autre chose (« Paul Roy Zoé Vauquelin ») ; deux mots voisins en sont aussi un.
  const pairs = runs.flatMap((run) => (run.length < 3 ? [] : run.slice(1).flatMap((w, i) => (ARTICLE.test(w) || ARTICLE.test(run[i]!) ? [] : [`${run[i]!} ${w}`]))));
  const names = [...runs.filter((run) => run.length <= NAME_WORDS_MAX).map((run) => run.join(' ')), ...pairs];
  const surnames = [...pieces.flatMap((piece) => [...piece.matchAll(INITIALS)].map((m) => m[1]!)), ...civilityNames(text)].filter((n) => !SMALL_WORDS.has(foldText(n)) && !NOT_A_PERSON.has(foldText(n)) && !AROUND_A_NAME.has(foldText(n)));
  return { names: [...new Set([...names, ...surnames])], words: [...new Set(runs.flat())] };
}

const fieldLabels = (f: FieldDef): string[] => [f.label, ...(f.options ?? []).map((o) => o.label)];

/** Mots des libellés d'une méthode (types, états, champs, choix) : le mot « Action » d'« Action Logement » n'est pas un nom (D-1265). */
export function labelWords(method: MethodDefinition): Set<string> {
  const labels = [
    ...method.objectTypes.flatMap((t) => [t.label, t.pluralLabel, ...t.fields.flatMap(fieldLabels)]),
    ...method.projectFields.flatMap(fieldLabels),
    ...method.workflows.flatMap((w) => [w.label, ...w.states.map((x) => x.label)]),
    ...method.phases.map((x) => x.label),
  ];
  return new Set(labels.flatMap((l) => foldText(l).split(/[^\p{L}]+/u)).filter(Boolean));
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
