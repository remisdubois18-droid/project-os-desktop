/**
 * Descripteurs de sources REST **fournis** avec l'application (fiche `connecteurs-familles` §2.4, « Rangement »).
 * **Vide en CF1a** ; CONN-S2b y a ajouté Redmine (`redmine.ts`). Chaque sous-lot suivant ajoute une ligne (un fichier
 * `descriptors/<id>.ts` par descripteur), une tranche à la fois. Un descripteur n'est offert que si une entrée **activable** du catalogue porte son identifiant
 * et sa version (`descriptor-source.ts` côté service, `source-choice.ts` côté écran).
 */
export const PROVIDED_DESCRIPTORS: readonly RestSourceDescriptor[] = [REDMINE_DESCRIPTOR, GITLAB_DESCRIPTOR, OPENPROJECT_DESCRIPTOR, AZURE_DEVOPS_SERVER_DESCRIPTOR, JIRA_DESCRIPTOR];

import type { RestSourceDescriptor } from '../descriptor';
import { REDMINE_DESCRIPTOR } from './redmine';
import { GITLAB_DESCRIPTOR } from './gitlab';
import { OPENPROJECT_DESCRIPTOR } from './openproject';
import { AZURE_DEVOPS_SERVER_DESCRIPTOR } from './azure-devops-server';
import { JIRA_DESCRIPTOR } from './jira';
