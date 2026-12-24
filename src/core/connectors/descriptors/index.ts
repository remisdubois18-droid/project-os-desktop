/**
 * Descripteurs de sources REST **fournis** avec l'application (fiche `connecteurs-familles` §2.4, « Rangement »).
 * **Vide en CF1a** ; CONN-S2b y a ajouté Redmine (`redmine.ts`). Chaque sous-lot suivant ajoute une ligne (un fichier
 * `descriptors/<id>.ts` par descripteur), une tranche à la fois. Un descripteur n'est offert que si une entrée **activable** du catalogue porte son identifiant
 * et sa version (`descriptor-source.ts` côté service, `source-choice.ts` côté écran).
 */
export const PROVIDED_DESCRIPTORS: readonly RestSourceDescriptor[] = [REDMINE_DESCRIPTOR, GITLAB_DESCRIPTOR, OPENPROJECT_DESCRIPTOR, AZURE_DEVOPS_SERVER_DESCRIPTOR, JIRA_DESCRIPTOR, JIRA_JQL_DESCRIPTOR, TRELLO_CARDS_DESCRIPTOR, TRELLO_LISTS_DESCRIPTOR, TRELLO_BOARDS_DESCRIPTOR, GITHUB_DESCRIPTOR, GLPI_DESCRIPTOR, GLPI_LOGIN_DESCRIPTOR, JIRA_DATA_CENTER_DESCRIPTOR, AZURE_DEVOPS_SERVICES_DESCRIPTOR, ASANA_DESCRIPTOR, TODOIST_DESCRIPTOR];

/** Lus pour retrouver l'identifiant qu'un autre descripteur demande ou rend : l'analyse le montre à côté du nom. */
export const LOOKUP_DESCRIPTORS: ReadonlySet<string> = new Set([TRELLO_LISTS_DESCRIPTOR.id, TRELLO_BOARDS_DESCRIPTOR.id]);

import type { RestSourceDescriptor } from '../descriptor';
import { REDMINE_DESCRIPTOR } from './redmine';
import { GITLAB_DESCRIPTOR } from './gitlab';
import { OPENPROJECT_DESCRIPTOR } from './openproject';
import { AZURE_DEVOPS_SERVER_DESCRIPTOR } from './azure-devops-server';
import { JIRA_DESCRIPTOR } from './jira';
import { JIRA_JQL_DESCRIPTOR } from './jira';
import { TRELLO_CARDS_DESCRIPTOR } from './trello-cards';
import { TRELLO_LISTS_DESCRIPTOR } from './trello-lists';
import { TRELLO_BOARDS_DESCRIPTOR } from './trello-boards';
import { GITHUB_DESCRIPTOR } from './github';
import { GLPI_DESCRIPTOR, GLPI_LOGIN_DESCRIPTOR } from './glpi';
import { JIRA_DATA_CENTER_DESCRIPTOR } from './jira-data-center';
import { AZURE_DEVOPS_SERVICES_DESCRIPTOR } from './azure-devops-services';
import { ASANA_DESCRIPTOR } from './asana';
import { TODOIST_DESCRIPTOR } from './todoist';
