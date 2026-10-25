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
| Support et service informatique | GLPI, ServiceNow, Jira Service Management | API REST | faible à moyen |

## Règle posée par le propriétaire le 2026-10-25 [D, mot pour mot : « cette partie la correspond a projectOS donc sa fait doublon je vais pas intégré un outil dans mon outil qui me concurrence ? »]

La famille **« Portefeuille (PPM) »** (Planview, Clarity, ServiceNow SPM, Project Online) est **retirée** : elle fait le métier de ProjectOS
(portefeuille, UC-21). Règle de tri qui en découle [C] : on connecte ProjectOS aux outils **où vivent des données que ProjectOS ne
remplace pas** (tickets du service informatique, agenda et messagerie, tableurs, sources de données, outils d'équipes techniques) ;
on ne branche pas un outil dont ProjectOS fait déjà le travail. Pour les kanban, plannings et Gantt généralistes, qui recoupent en
partie ProjectOS, la connexion sert de **passerelle de lecture ou d'import** (récupérer l'avancement d'une équipe qui travaille ailleurs,
ou migrer des projets existants), pas de cohabitation durable ; le propriétaire arbitre outil par outil.

## Seconde règle du propriétaire, 2026-10-25 [D, mot pour mot : « pour sa on a pas besoin de l'intégré dans l'outil directmeent car les entreprises on déja tout d'installer de leur côté »]

La famille **« Messagerie, agenda, équipes »** (Outlook, Teams, Planner, Slack, Google Agenda) est **retirée** : les entreprises ont déjà
ces outils, et la communication prête à copier-coller (RC-6, RC-9) suffit à y envoyer l'information. Effet [C] : plus aucune connexion
interactive (OAuth) à construire, ce qui lève le point ouvert sur Microsoft 365 et Google. Restent seulement les échanges **par fichier**
déjà livrés (agenda ICS, CSV, XLSX), qui ne coûtent rien.

## Recommandation de la coordination [C]

1. **Gratuit : fichiers.** Tout outil qui exporte en CSV, XLSX, ICS ou XML de projet se branche déjà.
2. **Premier lot (2 à 3 outils) via le REST générique**, à choisir par le propriétaire parmi ceux que son entreprise utilise vraiment.
   Les libres et auto-hébergés (OpenProject, Redmine, GLPI) sont les moins chers et sans abonnement ; Jira ou Azure DevOps ensuite.
3. **Microsoft 365 et Google : retirés** (voir la seconde règle).
4. Le reste du plan de CF (familles de connecteurs) reste gelé.
