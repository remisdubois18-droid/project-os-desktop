/**
 * Méthode fournie « vierge » : point de départ minimal, sans phase ni livrable.
 * Configuration de produit, modifiable par copie dans « Méthodes ». Toute modification publiée doit changer la version
 * (les versions publiées sont immuables dans les espaces) : avant de modifier, figer la version courante dans
 * `blank-<version>.ts` (définition autonome, en littéral) et l'ajouter au catalogue.
 *
 * 1.0.0 : une action à deux statuts (définition figée dans `blank-1.0.0.ts`).
 * 1.1.0 : le type « Document » (fichiers rangés) avec un suivi à deux états, sans cycle imposé.
 * 1.2.0 : les rubriques du procès-verbal de mise en production et du dossier d'exploitation, facultatives et repliées.
 *
 * Version courante : 1.2.0 (définition autonome dans `blank-1.2.0.ts`).
 */
import { blankMethod_1_2_0 } from './blank-1.2.0';

export const blankMethod = blankMethod_1_2_0;
