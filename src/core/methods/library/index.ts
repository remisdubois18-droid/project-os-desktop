/**
 * Bibliothèque des méthodes prêtes à l'emploi (REV-PI-4, décisions Q-STU-1 à Q-STU-7 ; tranches stu-T3a et stu-T3b).
 * Ces méthodes ne sont **jamais installées d'office** (Q-STU-6) : l'administrateur les ajoute à l'espace depuis
 * « Méthodes ». Clés dans l'espace réservé `pret.` (aucune méthode d'espace ne peut le prendre).
 *
 * Chaque version est un fichier figé `<nom>-<version>.ts`, définition littérale autonome : une fois livrée, elle ne change
 * plus (empreinte épinglée, `tests/unit/stu-bibliotheque.test.ts`) ; une évolution est une nouvelle version, ajoutée ici.
 * Valeurs d'exemple, modifiables après ajout (en copiant la méthode) ; aucune règle d'organisation.
 */
import type { MethodDefinition } from '../../contracts/method';
import { cycleV_1_0_0 } from './cycle-v-1.0.0';
import { etapes_1_0_0 } from './etapes-1.0.0';
import { flux_1_0_0 } from './flux-1.0.0';
import { iterationsCourtes_1_0_0 } from './iterations-courtes-1.0.0';
import { agile_1_0_0 } from './agile-1.0.0';
import { agilepm_1_0_0 } from './agilepm-1.0.0';
import { cinqTemps_1_0_0 } from './cinq-temps-1.0.0';
import { hybride_1_0_0 } from './hybride-1.0.0';
import { safe_1_0_0 } from './safe-1.0.0';
import { services_1_0_0 } from './services-1.0.0';

/** Préfixe réservé des clés de la bibliothèque. */
export const METHOD_LIBRARY_PREFIX = 'pret.' as const;

export interface MethodLibraryEntry {
  definition: MethodDefinition;
  /** Idée de la méthode en une phrase, montrée avant l'ajout. */
  idea: string;
}

/** Une entrée par version ; la plus récente d'une clé en premier. */
export const METHOD_LIBRARY: readonly MethodLibraryEntry[] = [
  { definition: etapes_1_0_0, idea: 'Projet découpé en étapes ; à chaque fin d’étape, un comité vérifie que le projet reste justifié et décide de poursuivre.' },
  { definition: iterationsCourtes_1_0_0, idea: 'Produit construit par sprints courts : carnet de produit, objectif de sprint, revue et rétrospective.' },
  { definition: flux_1_0_0, idea: 'Travail en flux continu sur un tableau, sans itérations fixes ; on limite le travail en cours et on améliore le flux.' },
  { definition: cycleV_1_0_0, idea: 'Exigences, conception et réalisation, puis vérification en miroir par les tests jusqu’à la recette.' },
  { definition: services_1_0_0, idea: 'Mise en service et vie d’un service : engagements de service, changements arbitrés, incidents et problèmes, démarrage accompagné.' },
  { definition: agile_1_0_0, idea: 'Vision partagée, carnet ordonné par la valeur, itérations courtes terminées par une démonstration, versions livrées régulièrement.' },
  { definition: cinqTemps_1_0_0, idea: 'Initialisation, planification, exécution avec maîtrise des écarts, clôture ; lots de travaux, parties prenantes, changements arbitrés.' },
  { definition: agilepm_1_0_0, idea: 'Date et budget tenus, contenu ajusté : exigences classées par importance, périodes de durée fixe, revue avec le métier, six étapes de l’idée au bilan.' },
  { definition: safe_1_0_0, idea: 'Plusieurs équipes qui livrent ensemble : cycle de planification commun, dépendances suivies, démonstration commune ; niveau projet et équipes d’équipes seulement.' },
  { definition: hybride_1_0_0, idea: 'Cadrage, conception et recette validés par jalons ; réalisation en itérations courtes sur un carnet ordonné.' },
];

export { agile_1_0_0, agilepm_1_0_0, cinqTemps_1_0_0, cycleV_1_0_0, etapes_1_0_0, flux_1_0_0, hybride_1_0_0, iterationsCourtes_1_0_0, safe_1_0_0, services_1_0_0 };
