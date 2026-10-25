# Outils de gestion de projet à connecter — liste établie le 2026-10-25

Demande du propriétaire (RC-8) : « tous les logiciels lié a la gestion de projet, comme les kanban, planning, grantt, etc... fait moi
la liste de tout ceux que tu trouves ». **Statut : proposition de la coordination [P], établie de mémoire, sans recherche en ligne ;
les capacités d'API, les formes d'authentification et les prix sont à vérifier outil par outil avant toute construction [N].**

## Ce qui existe déjà dans ProjectOS [V, `docs/STATUS.md` UC-06 et UC-39, `src/backend/modules/connectors/sources/`]

- Échange de fichiers : CSV et XLSX (import et export bidirectionnel), agenda ICS, contacts VCF.
- Import de planning : MPX et XML de projet (Microsoft Project) ; **le `.mpp` binaire n'est pas pris en charge**.
- Sources réseau : REST générique (CF1a), flux, Git, CardDAV, LDAP. Authentification par clé ou jeton simple. **L'authentification
  interactive de type OAuth (Microsoft 365, Google, Atlassian Cloud) n'est pas établie comme couverte : à vérifier [O].**

## Les outils, par famille

| Famille | Outils | Voie de connexion probable | Coût de reprise [H] |
|---|---|---|---|
| Kanban et tâches | Trello, Asana, monday.com, ClickUp, Notion (bases), Airtable, Wrike, Basecamp, Teamwork, Zoho Projects, Todoist | API REST (GraphQL pour monday.com) avec clé ou jeton ; sinon export CSV | faible par outil via le REST générique |
| Planning et Gantt | Microsoft Project (fichiers XML / MPX), GanttProject (`.gan`), ProjectLibre, Primavera P6 (XER / XML), TeamGantt, Smartsheet, Excel | fichiers (déjà là pour MPX et XML) ; API pour Smartsheet | nul à faible |
| Agile et développement | Jira, Azure DevOps, GitHub Projects et Issues, GitLab, Linear, YouTrack | API REST ; Git déjà là | faible à moyen |
| Libres, auto-hébergés | OpenProject, Redmine, Taiga, Kanboard, Planka, Wekan, Leantime | API REST ou JSON-RPC, sans abonnement | faible par outil |
| Portefeuille (PPM) | Planview, Clarity (Broadcom), ServiceNow SPM, Project Online / Project Server (retrait annoncé par l'éditeur, à vérifier) | API lourdes, souvent sous contrat | élevé |
| Support et service informatique | GLPI, ServiceNow, Jira Service Management | API REST | faible à moyen |
| Messagerie, agenda, équipes | Outlook, Teams, Planner et To Do (Microsoft Graph), Slack (webhooks), Google Agenda | OAuth interactif (Microsoft, Google) : **chantier à part** ; Slack et ICS plus simples | moyen à élevé |

## Recommandation de la coordination [C]

1. **Gratuit : fichiers.** Tout outil qui exporte en CSV, XLSX, ICS ou XML de projet se branche déjà.
2. **Premier lot (2 à 3 outils) via le REST générique**, à choisir par le propriétaire parmi ceux que son entreprise utilise vraiment.
   Les libres et auto-hébergés (OpenProject, Redmine, GLPI) sont les moins chers et sans abonnement ; Jira ou Azure DevOps ensuite.
3. **Microsoft 365 (Outlook, Teams, Planner)** : seulement si l'authentification interactive est nécessaire ; c'est un chantier à part.
4. Le reste du plan de CF (familles de connecteurs) reste gelé.
