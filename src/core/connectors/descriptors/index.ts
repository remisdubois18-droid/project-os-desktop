/**
 * Descripteurs de sources REST **fournis** avec l'application (fiche `connecteurs-familles` §2.4, « Rangement »).
 * **Liste vide en CF1a** : aucun descripteur n'est livré, aucune entrée de catalogue n'en porte, aucune source n'est
 * activable. CF1b puis chaque sous-lot de CF2 y ajoutent une ligne (un fichier `descriptors/<id>.ts` par descripteur),
 * une tranche à la fois. Un descripteur n'est offert que si une entrée **activable** du catalogue porte son identifiant
 * et sa version (`descriptor-source.ts` côté service, `source-choice.ts` côté écran).
 */
import type { RestSourceDescriptor } from '../descriptor';

export const PROVIDED_DESCRIPTORS: readonly RestSourceDescriptor[] = [];
