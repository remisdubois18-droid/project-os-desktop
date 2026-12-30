/**
 * D-846 : aucun champ d'une méthode fournie ne reste hors du masquage sans que quelqu'un l'ait décidé. Un nombre est une somme d'argent, ou il est
 * dans la liste ci-dessous ; un texte court nomme des personnes, ou il n'en a pas l'air. Un champ nouveau fait échouer cet essai : rangez-le.
 */
import { expect, it } from 'vitest';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import type { FieldDef, MethodDefinition } from '../../src/core/contracts/method';
import { isMoneyField, isPeopleList, isPeopleText, moneyValues, titleNames } from '../../src/core/providers/known-fields';

const definitions = (): MethodDefinition[] => [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((m) => m.definition)];
const champs = (): { m: MethodDefinition; type: string | null; f: FieldDef }[] =>
  definitions().flatMap((m) => [...m.projectFields.map((f) => ({ m, type: null, f })), ...m.objectTypes.flatMap((t) => t.fields.map((f) => ({ m, type: t.key, f })))]);

/** Nombres qui ne disent pas une somme d'argent. */
const AUTRES_NOMBRES = [
  'Charge (j)',
  'Contrôle tous les (mois)',
  'Criticité',
  'Dont refusée',
  'Durée (jours calendaires)',
  'Durée de traversée (jours)',
  'Durée d’un sprint (jours)',
  'Durée d’une itération (jours)',
  'Durée d’une période de développement (jours)',
  'Délai si le risque arrive (jours)',
  'Estimation (jours)',
  'Estimation (points)',
  'Heures perdues à cause du temps',
  'Impact sur le délai (jours)',
  'Itérations par cycle de planification',
  'Jours facturés',
  'Limite de travail en cours (cartes)',
  'Nombre d’accompagnants',
  'Nombre d’équipes',
  'Places',
  'Places par session',
  'Preuves demandées',
  'Préavis (jours)',
  'Prévenir avant la fin (jours)',
  'Quantité',
  'Quantité livrée',
  'Résolu en (jours)',
  'Température la plus basse (°C)',
  'Température la plus haute (°C)',
  'Tolérance de coût (%)',
  'Tolérance de délai (jours)',
  'À refaire après (mois)',
];

it('chaque nombre d’une méthode fournie est un montant, ou rangé ici', () => {
  const autres = new Set(champs().filter(({ m, type, f }) => f.type === 'number' && !isMoneyField(m, type, f)).map(({ f }) => f.label));
  expect([...autres].sort()).toEqual([...AUTRES_NOMBRES].sort());
});

/** Textes courts qui ne nomment personne. */
const AUTRES_TEXTES = [
  'Ancien matériel à reprendre',
  'Ce qui est mis en production',
  'Cible',
  'Communication',
  'Convention ou contrat',
  'Courriel', // masqué par sa forme
  'Créneau de bascule',
  'Durée',
  'Endroit sur le plan',
  'Fenêtre de mise en production',
  'Fournisseur',
  'Horaire',
  'Horaires',
  'Indicateur',
  'Lieu',
  'Lieu des travaux',
  'Lieu ou service',
  'Mesure constatée',
  'Motif du refus',
  'Numéro',
  'Numéro de facture',
  'Numéro de facture ou de demande',
  'Numéro de série',
  'Numéro du bon de livraison',
  'Objet',
  'Organisation',
  'Origine',
  'Public attendu',
  'Raison du blocage',
  'Reprise par l’exploitation',
  'Résultat attendu',
  'Signe avant-coureur',
  'Version mise en production',
  'Équipe',
  'Équipe qui attend',
  'Équipe qui fournit',
  'Équipes concernées',
];

it('chaque texte court nomme quelqu’un, ou est rangé ici', () => {
  const courts = champs().filter(({ f }) => f.type === 'text');
  expect([...new Set(courts.filter(({ f }) => isPeopleText(f)).map(({ f }) => f.label))].sort()).toEqual(['Nom', 'Payeur', 'Personnes consultées', 'Pour qui', 'Remis à']);
  expect([...new Set(courts.filter(({ f }) => !isPeopleText(f)).map(({ f }) => f.label))].sort()).toEqual([...AUTRES_TEXTES].sort());
});

/** Textes longs qui listent des personnes (D-1265) : un champ voisin d'une méthode nouvelle doit être rangé ici ou là. */
it('chaque texte long qui liste des personnes est reconnu', () => {
  const longs = champs().filter(({ f }) => f.type === 'longtext');
  const libelles = (dedans: boolean) => [...new Set(longs.filter(({ f }) => isPeopleList(f) === dedans).map(({ f }) => f.label))].sort();
  expect(libelles(true)).toEqual(['Contacts', 'Matériel et personnes nécessaires', 'Participants', 'Parties prenantes', 'Personnes concernées', 'Pour qui']);
  expect(libelles(false).filter((l) => /person|contact|particip|invit|intervenant|signataire|destinataire|à qui|parties/i.test(l))).toEqual([]);
});

it('chaque type d’élément dont le titre nomme quelqu’un est reconnu', () => {
  const types = (quoi: 'person' | 'company' | null) => [...new Set(definitions().flatMap((m) => m.objectTypes.filter((t) => titleNames(t) === quoi).map((t) => t.label)))].sort();
  expect(types('person')).toEqual(['Invité', 'Partie prenante']);
  expect(types('company')).toEqual(['Fournisseur']);
  // Le nom de l'inscrit est dans un champ ; un groupe à accompagner n'est pas une personne.
  expect(types(null).filter((l) => /person|contact|particip|invit|intervenant|inscri|agent|membre|groupe|candidat|stagiaire/i.test(l))).toEqual(['Groupe à accompagner', 'Inscription']);
});

it('une méthode d’équipe n’a rien à déclarer : le nom ou l’unité du champ suffit', () => {
  const m = definitions()[0]!;
  const f = (label: string, more: Partial<FieldDef> = {}) => ({ key: 'x', label, type: 'number', ...more }) as FieldDef;
  expect(isMoneyField(m, null, f('Coût de la maquette'))).toBe(true);
  expect(isMoneyField(m, null, f('Valeur', { unit: '€' }))).toBe(true);
  expect(isMoneyField(m, null, f('Tolérance de coût (%)'))).toBe(false);
  expect(isMoneyField(m, null, f('Jours facturés'))).toBe(false);
  expect(moneyValues(m, null, [f('Prix')], { x: 48_513 })).toEqual([48_513]);
  expect(moneyValues(m, null, [f('Prix')], { x: 5 })).toEqual([]);
});
