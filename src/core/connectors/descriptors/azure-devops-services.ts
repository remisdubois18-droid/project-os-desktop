/**
 * Descripteur **Azure DevOps en ligne** (Azure DevOps Services ; D-585, UC-39) : même flux de rapport que le serveur sur site
 * (`azure-devops-server.ts`), sur `https://dev.azure.com/<organisation>`. Adresse, paramètres et réponse relus le 2026-12-24
 * dans la description publiée par Microsoft (`MicrosoftDocs/vsts-rest-api-specs`, `wit/7.1`). Aucun compte réel essayé.
 */
import type { RestSourceDescriptor } from '../descriptor';
import { AZURE_DEVOPS_SERVER_DESCRIPTOR } from './azure-devops-server';

export const AZURE_DEVOPS_SERVICES_DESCRIPTOR: RestSourceDescriptor = {
  ...AZURE_DEVOPS_SERVER_DESCRIPTOR,
  id: 'azure-devops-services-work-items',
  version: 1,
  label: 'Azure DevOps en ligne : éléments de travail',
  baseUrl: { suggested: null, hint: 'Adresse de votre organisation (par exemple https://dev.azure.com/mon-organisation), sans le projet.' },
  tokenHint: 'Identifiant : un mot quelconque non vide (par exemple « pat »). Jeton : votre jeton d’accès personnel (Paramètres utilisateur, Jetons d’accès personnels), en lecture des éléments de travail. Rien n’est écrit dans Azure DevOps.',
  resource: { ...AZURE_DEVOPS_SERVER_DESCRIPTOR.resource, query: { ...AZURE_DEVOPS_SERVER_DESCRIPTOR.resource.query, 'api-version': '7.1' } },
  docsUrl: 'https://github.com/MicrosoftDocs/vsts-rest-api-specs',
  checkedAgainst: 'description de l’API 7.1 publiée par Microsoft, lue le 2026-12-24 ; aucun compte réel essayé',
};
