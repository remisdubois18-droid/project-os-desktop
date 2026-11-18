# CONN-M365 — Outlook et Microsoft 365 (agenda, invitations, courriel)

- **Branche** : `claude/conn-m365`
- **UC** : UC-39, UC-29, UC-32
- **État** : actif — session lancée le 2026-11-18 (moment A du 2026-11-18, D-253) ; tranche poussée, à intégrer et à vérifier par l’orchestrateur
- **Niveau du modèle** : **niveau 3, Fable 5.2** (jetons de connexion : sécurité), signalé au propriétaire
- **Mission** : Relier l'outil à Outlook et Microsoft 365 par Microsoft Graph : connexion **OAuth 2.0 avec PKCE** par le navigateur du système et une adresse de retour locale (bibliothèques officielles de Microsoft sous licence MIT, à évaluer), identifiant d'application **configurable** (déclaré par le service informatique de l'organisation, jamais codé en dur), jetons gardés au coffre chiffré, jamais en clair ni au journal, révocation et déconnexion ; **lecture de l'agenda** (événements d'une période → proposés comme réunions du projet, avec accord) ; **invitation Outlook** et **envoi d'un courriel** depuis le compte de la personne, avec aperçu exact et accord, par un panneau de réunion (voir les précisions du moment A). Essais contre un **serveur Graph simulé** et un faux fournisseur d'identité ; aucun vrai compte. Levée de la pause des connecteurs pour Microsoft 365 seulement (décision du propriétaire du 2026-11-18, D-253).

## Résultats attendus

Connexion, agenda, invitation et courriel essayés sur serveur simulé ; refus nets sans connexion ; guide ch. 12 ; liste exacte de ce que le service informatique doit déclarer (permissions demandées, adresse de retour).

## Fichiers attribués (seuls modifiables)

- `src/core/connectors/catalog/microsoft-graph.ts`
- `src/core/connectors/microsoft/**`
- `src/backend/modules/connectors/microsoft/**`
- `src/backend/modules/connectors/oauth*.ts`
- `src/renderer/features/connectors/microsoft/**`
- `src/core/contracts/api/connectors.ts`
- `tests/unit/conn-m365-*.test.ts`
- `tests/integration/conn-m365-*.test.ts`
- `tests/e2e/conn-m365-*.spec.ts`
- `tests/fixtures/conn-m365/**`
- `docs/chantiers/CONN-M365-OUTLOOK.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- src/core/access/catalog.ts (entrées des méthodes nouvelles seulement)
- docs/guide/12-connecteurs-assistants.md (une section « Outlook et Microsoft 365 »)

## Règles de la session (communes aux chantiers de D-253)

- Lis `CLAUDE.md`, puis `docs/ARCHITECTURE_GUARDRAILS.md`, `docs/CONTRACTS.md` (§ 7 et journal § 8), et cette fiche.
- Pars de `claude/scr-integration` ; travaille et pousse **seulement** sur ta branche (ci-dessus). Commits en français,
  terminés par les deux lignes d'attribution de la session. Aucun identifiant de modèle dans le dépôt.
- **Ne modifie que les fichiers attribués.** Un fichier « partagé » ne reçoit que **tes propres ajouts** (lignes
  nouvelles, jamais une ligne existante modifiée), annoncés au journal de cette fiche ; l'orchestrateur les fusionne.
  Tout autre besoin (contrat d'un autre, fichier d'un autre chantier, `src/main/**`, `preload`, `backend-app.ts`,
  `src/backend/modules/types.ts`, `package.json` hors ligne attribuée) : écris une **demande** dans la section
  « Demandes au coordinateur » et continue le reste.
- Essais **rouges d'abord** (garde la sortie), puis verts ; prouve au moins trois mutations tuées. `npm run typecheck`,
  `npm run lint:boundaries` et les essais touchés doivent passer ; e2e seulement par
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs`. Un seul vitest à la fois.
- Aucune dépendance obligatoire à un serveur, un cloud ou une IA pour les fonctions essentielles. Toute dépendance
  nouvelle : licence évaluée et écrite avant adoption (produit sous licence propriétaire, R-09 et R-25 : pas de GPL ni
  d'AGPL dans le produit). Le produit ne lit jamais une variable d'environnement d'essai.
- Ne touche jamais `.github/` ; aucun workflow GitHub ; aucune exécution facturable.
- Tu ne prends aucune décision métier à la place du propriétaire : un choix ouvert va en « Questions au propriétaire ».
- Fin : journal de la fiche tenu (fichiers, preuves, limites, demandes), guide mis à jour s'il est attribué ; ne touche
  ni `docs/DECISIONS.md`, ni `docs/STATUS.md`, ni le registre (l'orchestrateur les tient à l'intégration).

## Précisions du moment A pour CONN-M365

- **OAuth générique et réutilisable** (décision technique de l'orchestrateur) : ce chantier reprend la tranche CF5 de la
  session CF (OAuth 2.0 avec PKCE, état de l'autorisation, adresse de retour locale) dans `src/backend/modules/connectors/oauth*.ts`,
  pour qu'elle serve plus tard à Google et Atlassian ; CF5b (messagerie par OAuth) et CF6 (Microsoft) lui sont transférées
  (fiche CF annotée ; Planner n'est plus la première ressource : l'agenda et le courriel Outlook le remplacent).
- **Réutilise** l'aperçu exact, l'accord, l'empreinte et la trace d'envoi de `src/backend/modules/connectors/mail-service.ts`,
  et l'agenda entrant à confirmation (`UC39.agenda-entrant` : `calendar.ts`, `ics.ts`) : aucun second mécanisme.
- **Bornes** : pas de bouton dans les onglets Réunions ou Communications (zone en pause et chantier BAO-9) ; l'invitation et
  l'envoi d'un compte rendu passent par un panneau inscrit au point d'extension `meetingPanels` (`src/renderer/features/types.ts`).
- **Ouverture du navigateur** : aucune méthode ne le permet aujourd'hui (`shell.ts` n'a que `openPath`) et `src/main/**`,
  `types.ts`, `backend-app.ts` te sont interdits. Écris dès le départ la **demande M365-D1** (méthode d'ouverture d'une adresse
  d'autorisation, limitée à une liste d'hôtes), et construis tout derrière une interface injectée, essayée avec un faux.
- Passages bornés permis, annoncés : inscription des gestionnaires dans `src/backend/modules/connectors/index.ts` ; ajout à
  `src/backend/modules/connectors/migrations.ts` (et l'empreinte dans `tests/unit/migrations-frozen.test.ts`) ; une ligne de
  dépendance dans `package.json` pour la bibliothèque officielle de Microsoft (licence évaluée et écrite d'abord).

## Précisions communes du moment A (revue indépendante du 2026-11-18)

- **Inventaires des écritures** (`tests/integration/recovery-fields-inventory.test.ts`, `tests/integration/f3b-garde-inventaire.test.ts`) :
  toute méthode nouvelle doit y être classée. Tu peux ajouter **les seules entrées de tes méthodes nouvelles** dans
  `src/backend/modules/sync/recovery-fields.ts` (passage borné, annoncé au journal) ; rien d'autre dans `sync/**`.
- **Catalogue des droits** `src/core/access/catalog.ts` : tes entrées dans un bloc commenté à ton nom de chantier, aucune
  ligne existante modifiée, **aucun groupe nouveau** dans `ACCESS_GROUPS` (la grille des droits est en pause).
- **Contrats** : par dérogation au § 7 de `docs/CONTRACTS.md` (D-253), seul le chantier à qui un contrat est attribué le
  modifie ; il écrit dans sa fiche le texte de sa ligne de journal, que l'orchestrateur verse au § 8 à l'intégration.
- `docs/formats/MATRICE.md` est **généré** : ne le modifie pas ; l'orchestrateur le régénère à l'intégration.
- **Feuilles de style** : aucune couleur codée en dur nouvelle ; seulement les variables de `src/renderer/styles.css`
  (le thème sombre, UI-SOMBRE, est intégré en dernier).
- Réutilise l'existant avant d'écrire : cherche la fonction voisine (aide unique, CH-12) et dis dans ton rapport ce que tu as repris.

## Demandes au coordinateur

Chaque demande dit ce qui manque, pourquoi ce chantier ne l'a pas fait lui-même, et le changement exact proposé.

### M365-D1 — Ouverture de l'adresse d'autorisation dans le navigateur du système (écrite dès le départ)

- **Besoin** : `shell` n'a que `openPath` ; `src/main/**`, `preload`, `backend-app.ts` et `modules/types.ts` ne sont pas attribués.
- **Ce qui existe déjà de ce côté** : l'interface injectée `OAuthBrowser { open(url): Promise<void> }` et son installation
  `setOAuthBrowser(...)` (`src/backend/modules/connectors/oauth-browser.ts`), essayées avec un faux. `openAuthorization` ne remet à
  l'interface qu'une adresse `https` (ou `http` sur la boucle locale) dont l'hôte est exactement l'hôte du point de connexion du
  compte, sans identifiant dans l'adresse.
- **Demandé** : (1) une méthode du processus principal qui ouvre une adresse par `shell.openExternal`, **bornée à une liste
  d'hôtes** tenue par le processus principal (par défaut `login.microsoftonline.com` ; les hôtes des nuages nationaux saisis par
  l'organisation devront y entrer par une décision explicite, pas par le compte lui-même), `https` seulement, refus de tout le
  reste ; (2) au lancement, `setOAuthBrowser({ open })` branché sur cette méthode (une ligne dans `backend-app.ts` ou `main.ts`).
- **Sans elle** : rien n'est bloqué. `connectors.m365Connect` rend `pending.opened = false` et l'écran affiche l'adresse à ouvrir
  ou à copier (parcours prévu par la conception, § 2.7 de `connecteurs-familles`).

### M365-D2 — Inscription des deux écrans (fichiers du module d'interface « connectors », non attribués)

- `src/renderer/features/connectors/index.tsx` : `import { microsoftMeetingPanels } from './microsoft';` et, dans
  `connectorsFeature`, la ligne `meetingPanels: microsoftMeetingPanels,` (clé `connectors-m365`, ordre 30, après la transcription
  et les propositions des assistants).
- `src/renderer/features/connectors/ConnectorsPage.tsx` : `import { MicrosoftPanel } from './microsoft';` et `<MicrosoftPanel />`
  juste après `<MailPanel />` (l. 218).
- **Sans elle** : les écrans compilent (`tsc -p tsconfig.web.json`) mais ne sont pas visibles ; aucun parcours à l'écran n'a pu
  être joué (pas d'e2e, voir « Limites »). Aucun bouton n'est ajouté dans les onglets Réunions ou Communications.

### M365-D3 — Garde « un accord ne sert qu'une fois » partagée avec la messagerie

- `mail-service.ts` (non attribué) garde en privé la réservation de l'accord (`RESERVED`), le refus après un envoi déjà fait et
  l'accord consommé par une issue inconnue ; son envoi appelle `smtpSend` directement. Ce chantier **reprend** de la messagerie
  le message exact (`buildMessage`), le contrôle d'adresse (`validAddress`), la marque `OUTCOME_UNKNOWN`, l'empreinte
  (`checksumOf`) et les formes du contrat (`MailSendPreview`, `MailSendTrace`), mais il a dû **rejouer** la garde dans
  `microsoft/service.ts` (`deliver`), sur sa propre table de traces. Les mêmes règles sont essayées des deux côtés.
- **Demandé** : sortir la garde dans une aide commune (réservation par empreinte, lecture de la trace, issue inconnue) que les
  deux services appellent ; ou ouvrir dans `MailService` un point d'envoi par transport. Un seul responsable la modifie.

### M365-D4 — Passage de l'entrée du catalogue à « testé sur serveur simulé »

- `src/core/connectors/catalog/microsoft-graph.ts` est attribué, mais deux essais du catalogue qui ne le sont pas figent son état :
  `tests/unit/connectors-policy.test.ts:84` exige une preuve nommée `tests/integration/connectors…` (les essais de ce chantier
  s'appellent `conn-m365-*`), et `tests/unit/connectors-verification.test.ts:135` fige le libellé « conçu » de `microsoft-graph`.
- **Laissé en l'état** : `status: 'designed'`, `evidence: null` (les capacités déclarées, elles, sont à jour). Les deux essais
  du chantier disent l'attendu de l'intégration.
- **Demandé**, en un seul geste : `status: 'simulated'`, `evidence: 'tests/integration/conn-m365-outlook.test.ts'` ; motif de
  `connectors-policy.test.ts` élargi à `/^tests\/integration\/conn(ectors)?-/` ; ligne `['microsoft-graph', TESTED]` (libellé
  « testé sur serveur simulé ») dans `connectors-verification.test.ts` ; puis dans `tests/unit/conn-m365-core.test.ts` l'attendu
  `['simulated', 'tests/integration/conn-m365-outlook.test.ts', 'testé sur serveur simulé']`. Jamais « vérifié » : aucun compte réel.
- À décider avec ce passage : faut-il que `connectors.m365Create` refuse tant que l'entrée n'est pas activable (R-26) ? Non fait
  ici, pour ne pas rendre les essais dépendants de l'état du catalogue.

### M365-D5 — Deux fichiers d'essai d'autrui touchés (annonce, procédure P-6)

- `tests/integration/connectors-portees.test.ts` : la ligne qui fige `replication.stationTables` du module reçoit les deux tables
  nouvelles (une ligne modifiée, un commentaire ajouté). Sans cela, toute table nouvelle du module fait échouer cet essai ;
  la migration étant un passage accordé, sa déclaration de portée et cet attendu en sont la suite obligée. **À valider.**
- `tests/integration/f3b-garde-inventaire.test.ts` : une instruction **ajoutée** (aucune ligne modifiée) classe
  `connectors.m365InviteSend` et `connectors.m365MailSend` avec `connectors.mailSend` (passage par `assertWritable`).

### M365-D6 — Points de câblage et de suivi laissés à la coordination

- **Historique des comptes** : ~~les événements du genre `m365_account` ne sont pas déclarés propres au poste~~ — **fait à la
  relance 1 (I3)** : la vie du compte (`m365_account`, sans projet) est déclarée propre au poste (`stationEventKinds`) ; le
  résumé d'un envoi a son propre genre `m365_send`, dans le projet. Voir « Relance 1 ».
- **Libellés d'historique** : pour ne pas toucher `src/core/journal/action-labels.ts`, les actions existantes sont reprises
  (`secret_set` pour une connexion, `secret_cleared` pour une déconnexion, `sent`/`send_failed` pour une invitation comme pour
  un courriel) ; le résumé dit le détail. Des libellés propres (« Compte connecté », « Invitation envoyée ») seraient plus justes.
- **Fermeture de l'espace** : réglé dans le chantier (`MicrosoftService.dispose`, appelé par `WorkspaceSession.close`). Reste : une
  annulation pendant l'échange du code n'interrompt pas la demande en cours (ses jetons sont jetés, jamais conservés).
- **Texte pour le journal des contrats (§ 8 de `docs/CONTRACTS.md`)** :
  `| 2026-11-18 | src/core/contracts/api/connectors.ts (douze méthodes neuves connectors.m365Accounts, m365Create, m365Archive, m365Connect, m365Disconnect, m365Test, m365Agenda, m365InvitePreview, m365InviteSend, m365MailPreview, m365MailSend, m365Sends ; types M365Account, M365State, M365AgendaReading, M365InvitePreview, M365SendTrace) (chantier CONN-M365 ; UC-39, UC-29, UC-32 ; D-253) | **Outlook et Microsoft 365 par Microsoft Graph.** Compte du poste relié par OAuth 2.0 avec PKCE (identifiant d'application saisi par l'organisation ; jetons au coffre du poste, jamais rendus par l'API) ; agenda d'une période écrit en .ics puis proposé par l'agenda entrant existant ; invitation et courriel avec aperçu exact, accord (consent: true) et empreinte ; trace sans le texte. | Additif (aucune méthode ni type existant modifié) |`
- **Registre, `STATUS.md`, `DECISIONS.md`, `docs/formats/MATRICE.md`** : non touchés, comme convenu.
- **Vérificateur du guide** : `node docs/guide/verifier-guide.mjs` sort en code 1 dans ce dépôt cloné sans historique complet
  (« référence a7e7ec32 : commit inconnu de git ») ; cause indépendante de ce chantier, la section ajoutée n'a donc pas été
  contrôlée par lui.

### M365-D7 — Libellés des genres d'historique `m365_account` et `m365_send` (relance 1)

- **Besoin** : les deux genres écrits par ce chantier n'ont pas de libellé ; le journal affiche la clé brute.
  `src/renderer/features/history/JournalPage.tsx:78` (table des libellés de genre de l'écran « Journal ») et
  `src/backend/modules/backup/audit.ts:142` (même table côté export du journal) ne sont pas attribués.
- **Demandé**, dans les deux tables (et dans `journal-kinds.ts` si c'est lui la source commune), après `mail_account` :
  `m365_account: 'Compte Microsoft 365',` et `m365_send: 'Envoi par Microsoft 365',`.
- Lié (déjà dit en M365-D6) : actions reprises (`secret_set`, `secret_cleared`, `sent`, `send_failed`) faute de pouvoir toucher
  `src/core/journal/action-labels.ts`.

### M365-D8 — Export anonymisé : colonnes des tables Microsoft 365 (relance 1)

- **Besoin** : `src/backend/modules/backup/anonymize.ts:84` (`PERSON_NAME_TABLE_COLUMNS`, non attribué) ne connaît pas les deux
  tables. `created_by`, `updated_by` et `by_name` sont déjà pseudonymisées par la liste générale ; restent en clair
  dans un export anonymisé : l'adresse et le nom de la personne, le libellé du compte (souvent un nom), les destinataires.
- **Demandé** : `connector_m365_accounts: new Set(['username', 'display_name', 'label']),` et, pour
  `connector_m365_sends`, le pseudonymage de `recipients` (liste JSON d'adresses ; constat voisin, hors de ce chantier : `anonymize.ts` ne
  cite pas non plus `recipients` pour `connector_mail_sends`) ; à vérifier aussi : `subject` (objet libre, peut
  nommer une personne), `tenant` et `client_id` (identifient l'organisation), `owner_id` (identifiant de compte, à ranger
  avec `PERSON_ID_COLUMN`). Ces tables sont propres au poste : la demande ne vaut que si l'export anonymisé les emporte.
- **Non vérifié ici** : aucun essai de l'export anonymisé n'a été écrit ni lancé par ce chantier sur ces tables.

### M365-D9 — Suites de la relance 1 à valider (annonce, procédure P-6)

- `src/backend/modules/connectors/index.ts:41` : une ligne **ajoutée** dans la déclaration de réplication du module,
  `stationEventKinds: [...M365_STATION_EVENT_KINDS]` (et l'import), suite de l'ordre I3 ; même bloc que le passage annoncé
  pour `stationTables`. `tests/integration/connectors-portees.test.ts:60` : l'attendu figé de cette déclaration reçoit
  `stationEventKinds: ['m365_account']` (une ligne modifiée, un commentaire ajouté). **À valider.**
- `src/backend/modules/connectors/migrations.ts:237` : migration **ajoutée** `connectors.0008_m365_evenement_cree` (deux
  `ALTER TABLE … ADD COLUMN` sur `connector_m365_sends`) ; `tests/unit/migrations-frozen.test.ts` : empreinte
  `7de9d8c20a3680448c0905adeea04d3170eebb96f8d8dad07aa4941503bb666e`. `0007` n'est pas modifiée.
- **Texte pour le journal des contrats (§ 8)**, à verser avec la ligne de M365-D6 :
  `| 2026-11-18 | src/core/contracts/api/connectors.ts (connectors.m365Agenda : paramètre includeSensitive ; M365AgendaReading : withheld, alreadyInProject, entries, choices ; type M365AgendaEntry ; M365SendTrace : eventId, eventICalUId) (chantier CONN-M365, relance 1) | **Agenda Outlook : confidentialité, choix ligne à ligne, pas de doublon.** Événements privés, personnels ou confidentiels écartés par défaut ; l'analyse rendue ne retient aucun événement nouveau (choix à passer à connectors.analyse puis connectors.apply) ; l'événement créé par une invitation envoyée depuis une réunion du projet n'est pas reproposé. | Additif pour les types ; **changement de comportement** de connectors.m365Agenda (méthode non intégrée) : l'empreinte rendue ne vaut qu'avec `choices` |`

## Questions au propriétaire

1. **Qui peut relier son compte Microsoft 365 et envoyer ?** Aujourd'hui : nature « administration », comme la messagerie (choix
   prudent, réversible), et **seul le compte Project OS qui a relié le compte s'en sert**. Un compte personnel devrait-il pouvoir
   être relié par toute personne qui a le droit d'écrire dans un projet ? (La grille des droits est en pause : aucun groupe ajouté.)
2. **La trace d'un envoi doit-elle être vue de l'équipe ?** Aujourd'hui la table des traces est propre au poste ; le résumé de
   l'envoi (auteur, destinataires, objet, jamais le texte) entre dans l'historique du projet.
3. **Révocation côté Microsoft** : la plateforme d'identité de Microsoft ne propose pas de retrait jeton par jeton ; « Déconnecter »
   efface les jetons du poste et le guide renvoie au service informatique pour retirer l'autorisation de l'application. Est-ce
   suffisant, ou faut-il demander au service informatique une procédure écrite à joindre au guide ?
4. **Compte rendu envoyé par courriel** : le panneau envoie le texte que la personne colle (texte brut, sans pièce jointe). Faut-il
   préremplir avec le compte rendu de la réunion et joindre le document (zone des réunions en pause, chantier BAO-9) ?
5. **Essai sur un compte réel** : aucun n'a été fait. Qui fournit un annuaire d'essai et l'application déclarée pour la recette ?
6. *(relance 1)* **Confidentialité de l'agenda** : par défaut sont écartés les événements « privé », « personnel » **et**
   « confidentiel » d'Outlook (choix prudent de ce chantier, réversible ; la relecture ne demandait que « privé »), et une case
   permet de les lire. Faut-il garder les trois, et faut-il garder cette case ?
7. *(relance 1)* **Résumé d'un envoi dans l'historique du projet** : il cite l'adresse de l'expéditeur et celles des
   destinataires, et il est partagé avec le projet (c'est la question 2, vue du côté de l'historique). À confirmer.

## Évaluation de la bibliothèque officielle de Microsoft (licence écrite avant toute adoption)

- **Candidates** : `@azure/msal-node` (connexion ; licence MIT, d'après son dépôt public — non installée, non relue ligne à ligne
  dans cette session) et `@microsoft/microsoft-graph-client` (appels Graph ; MIT de même).
- **Décision technique de ce chantier : aucune des deux n'est adoptée ; aucune dépendance ajoutée, `package.json` non touché.**
  Raisons : (1) le moment A demande un OAuth **générique**, réutilisable pour Google et Atlassian, que MSAL ne couvre pas ;
  (2) la conception retenue (§ 2.1 de `connecteurs-familles`) tient avec `fetch`, `node:crypto` et `node:http`, déjà là ;
  (3) MSAL tient son propre cache de jetons, alors que la règle ici est « coffre du poste seulement, écrit avant usage après une
  rotation » — il aurait fallu l'envelopper et prouver qu'il n'écrit rien ailleurs ; (4) les quatre appels Graph du chantier
  passent par le transport borné unique du produit (délai, taille, aucune redirection suivie).
- **Réversible** : si la recette sur compte réel révèle un comportement que seule MSAL traite (accès conditionnel, courtier
  d'authentification de Windows), l'adoption se rejoue derrière `OAuthProvider`, licence relue à ce moment-là.

## Journal

- 2026-11-18 : fiche écrite et chantier lancé par l’orchestrateur (D-253).
- 2026-11-18 (session CONN-M365) : tranche construite et poussée sur `claude/conn-m365`. Contrôle des chevauchements
  (`--statique --chantier CONN-M365`) avant le premier changement et à la fin : « aucun chevauchement trouvé », deux points
  « à examiner par la revue » déjà présents au départ (fichier de contrat cité par COORD et CONN-S2c).

### Restitution de la tranche

**UC couverts (sur serveur simulé seulement)** : UC-39 (connexion OAuth, lecture de l'agenda), UC-29 (invitation Outlook depuis
une réunion), UC-32 (courriel depuis le compte de la personne). Aucun n'est clos : rien n'a été joué sur le produit assemblé.

**Décisions techniques prises ici (réversibles)** [Proposition tant que non intégrée] :
- OAuth générique dans `oauth.ts`, `oauth-store.ts`, `oauth-browser.ts` (reprise de CF5) : PKCE S256, écoute sur 127.0.0.1 seul,
  un passage, `state` comparé en temps constant, `Host` et chemin contrôlés, 5 minutes ; coffre « v2 » lié à l'application et aux
  deux origines. Écart avec la conception CF5 : l'adresse de retour a un **chemin fixe** (et non `/oauth/<aléa>`), car Microsoft
  exige une adresse déclarée à l'identique ; l'aléa est porté par `state`. Adresse déclarée : `http://localhost` (port ignoré par
  Microsoft, d'après sa documentation consultée le 2026-11-18).
- Compte Microsoft 365 **du poste**, hors projet, **lié au compte Project OS qui l'a créé** (`owner_id`) ; tables
  `connector_m365_accounts` et `connector_m365_sends` propres au poste (migration `connectors.0007_microsoft_365`, qui fait
  barrière : une version plus ancienne refuse l'espace).
- État « reconnexion nécessaire » rangé dans la colonne `auth_state` (et non dans le coffre, qui vient d'échouer).
- Agenda : relevé écrit dans un `.ics` choisi par la personne, hors de l'espace, puis **agenda entrant existant** inchangé
  (`ConnectorService.create`, `analyseAny`, puis `connectors.apply`) ; `service.ts` n'est pas modifié.
- Permissions au plus juste selon deux usages cochés ; adresses de connexion et de Graph réglables (nuages nationaux), en https
  sauf boucle locale.

**Repris de l'existant (CH-12)** : `boundedFetch`, `scrubSecrets`, `checkEndpoint`, `originOf`, `isLoopbackHost` ; `buildMessage`,
`validAddress`, `OUTCOME_UNKNOWN` de `mail-wire.ts` ; `checksumOf`, `sha256` ; `escapeText`, `foldLine`, `icsTimestamp`, `parseIcs`
de `ics.ts` ; `writeFileAtomic`, `isWithinDirectory` ; `requireRev` ; `ConnectorService` (agenda entrant) ; classes de style
existantes (`connectors-fieldset`, `connectors-check`, `connectors-actions`, `connectors-mail-preview` : aucune feuille de style
ni couleur nouvelle).

**Fichiers attribués créés ou modifiés** :
- `src/core/connectors/catalog/microsoft-graph.ts` (capacités ; état laissé « conçu », M365-D4)
- `src/core/connectors/microsoft/config.ts`, `events.ts`, `invitation.ts`
- `src/backend/modules/connectors/oauth.ts`, `oauth-store.ts`, `oauth-browser.ts`
- `src/backend/modules/connectors/microsoft/graph.ts`, `service.ts`, `handlers.ts`
- `src/renderer/features/connectors/microsoft/index.tsx`, `MicrosoftPanel.tsx`, `MicrosoftMeetingPanel.tsx`, `shared.ts`
- `src/core/contracts/api/connectors.ts` (douze méthodes et cinq types, additif)
- `tests/unit/conn-m365-core.test.ts`, `tests/unit/conn-m365-oauth.test.ts`, `tests/integration/conn-m365-outlook.test.ts`,
  `tests/fixtures/conn-m365/simulated-m365.ts`
- `docs/chantiers/CONN-M365-OUTLOOK.md`

**Fichiers partagés (ajouts seuls, annoncés)** : `src/core/access/catalog.ts` (bloc « CONN-M365 », douze entrées, groupe
`connectors` existant, aucun groupe nouveau) ; `docs/guide/12-connecteurs-assistants.md` (section « Outlook et Microsoft 365 —
simulé seulement », insérée avant « Fournisseurs » ; tableau d'état du haut non touché).

**Passages bornés (annoncés)** : `src/backend/modules/connectors/index.ts` (import, `...microsoftHandlers(ctx)`, et les deux tables
ajoutées à `stationTables` — suite obligée de la migration) ; `src/backend/modules/connectors/migrations.ts`
(`connectors.0007_microsoft_365`) ; `tests/unit/migrations-frozen.test.ts` (empreinte
`c5e29f67680fb61a00c307d224c0be2f82bffec6e2ab84d73a92986890f86f2c`) ; `src/backend/modules/sync/recovery-fields.ts` (**dix** entrées
`connectors.m365*` — Create, Archive, Connect, Disconnect, Test, Agenda, InvitePreview, InviteSend, MailPreview, MailSend — et
une constante de motif ; `m365Accounts` et `m365Sends`, lectures, n'y figurent pas ; compte corrigé à la relance 1). **Hors liste, annoncés en M365-D5** : `tests/integration/connectors-portees.test.ts`
(une ligne), `tests/integration/f3b-garde-inventaire.test.ts` (un ajout). `package.json` : non touché.

**Essais rouges d'abord** : sortie gardée avant le code de l'OAuth et du service — `tests/unit/conn-m365-oauth.test.ts` et
`tests/integration/conn-m365-outlook.test.ts` en échec (« Cannot find module '…/connectors/oauth' »), un essai du catalogue en
échec ; « Test Files 3 failed (3) ; Tests 1 failed | 8 passed (9) ». Écart dit : les trois fichiers du cœur pur
(`config.ts`, `events.ts`, `invitation.ts`) ont été écrits **avant** leurs essais (8 essais verts dès la première exécution).

**Mutations tuées (10 sur 10 ; neuf rejouées sur l'état final)**, chacune rétablie après l'essai : `state` non contrôlé au retour local ; en-tête `Host` non
contrôlé (elle **survivait** d'abord : l'essai a été durci avec le bon `state`, puis elle est tuée) ; jeton du coffre relu pour
un compte « à reconnecter » ; empreinte de l'aperçu non comparée à l'envoi ; lien suivant d'une autre origine accepté ; accord
déjà servi non refusé ; jetons rendus pour une autre application ou origine ; navigateur ouvert sur un hôte non permis ; usage
non coché accepté ; propriétaire du compte non contrôlé.

**Relecture de sécurité indépendante (lecture seule, même jour)** : aucun défaut bloquant ; quatre majeurs et huit mineurs,
corrigés dans le commit suivant : renouvellement dépassé par une déconnexion ou une reconnexion qui réécrivait le coffre (compteur
de génération) ; ancien jeton renvoyable après redémarrage si le coffre **et** l'espace refusaient l'écriture (le compte est
maintenant marqué dans l'espace **avant** l'envoi, la marque levée après l'écriture du coffre ; marque impossible : pas d'envoi) ;
accord redevenu utilisable si la trace échouait après un envoi abouti (accord consommé dès la réponse de Graph) ; adresse
illisible au retour local (réponse 400, plus d'exception non gérée) ; propriétaire contrôlé avant le partage d'un renouvellement ;
adresse d'autorisation rendue au seul propriétaire ; deux connexions simultanées ; fichier du relevé recontrôlé juste avant
l'écriture et borné en taille ; écoutes fermées à la fermeture de l'espace (`dispose`) ; réservation des accords au niveau du
processus ; codes d'erreur masqués. **Non prouvé par un essai** : l'accord consommé quand la trace échoue (panne de base non
simulée) et les deux connexions simultanées. **Accepté et dit** : si la réponse d'un renouvellement se perd après traitement par
Microsoft, l'appel suivant renvoie l'ancien jeton (inhérent au protocole) et aboutit à « reconnexion nécessaire ».

**Commandes exécutées et résultats** [Résultat vérifié, 2026-11-18, Linux, Node du conteneur] :
- `npm run typecheck` : code 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes ».
- `node scripts/controle/check-overlaps.mjs --statique --chantier CONN-M365` (avant et après) : « aucun chevauchement trouvé ».
- `npx vitest run tests/unit/conn-m365-core.test.ts tests/unit/conn-m365-oauth.test.ts tests/integration/conn-m365-outlook.test.ts`
  (état final) : 3 fichiers, **44 essais réussis, 0 échoué, 0 ignoré**.
- Essais d'inventaire et de portée touchés (`recovery-fields-inventory`, `f3b-garde-inventaire`, `connectors-portees`,
  `migrations-frozen`, `history-libelles`, `connectors-policy`, `connectors-verification`, `connectors-contract`,
  `connectors-mail`, `connectors-calendar-import`, `connectors-access`…) : réussis.
- `npx vitest run` (suite complète : unitaires, interface, intégration ; lancée **avant** les corrections de la relecture) :
  1 559 fichiers réussis, 7 en échec, 5 ignorés ; 17 243 essais réussis, 20 échoués, 184 ignorés. Les 7 fichiers en échec :
  `one-wasm-component`, `one-wasm-parity`, `formats-matrix`, `formats-pieces` (unitaire et intégration), `documents-one` —
  composants facultatifs absents de ce conteneur (module wasm OneNote, Access), sans rapport avec ce chantier ;
  `sync-dossier-recuperation` — un identifiant tiré au hasard contenait « 4242 », valeur que l'essai cherche : réussi au
  rejeu, signalé comme essai instable. **La suite complète n'a pas été rejouée après les corrections de la relecture** : seuls
  les essais du chantier, les inventaires et le contrôle de types l'ont été.
- Mutations : script rejoué sur l'état final, tuées.
- Non exécutés : `node scripts/build.mjs`, e2e (`run-e2e.mjs`), `npm run verify`, `node docs/guide/verifier-guide.mjs` (code 1
  pour une cause étrangère, voir M365-D6).

**Limites** [Résultat vérifié pour ce qui est essayé ; le reste est dit non fait] :
- **Aucun compte Microsoft réel**, aucun annuaire réel : les réponses de Microsoft (formes des erreurs, accès conditionnel,
  consentement d'administrateur, comptes personnels) ne sont pas observées. Le faux serveur est écrit d'après la documentation
  publique, pas d'après un échange réel.
- **Aucun e2e, aucun parcours à l'écran** : les écrans ne sont pas inscrits (M365-D2) et le navigateur n'est pas ouvert par le
  produit (M365-D1). Les composants sont vérifiés par le seul contrôle de types. `node scripts/build.mjs` et `run-e2e.mjs` non lancés.
- Agenda : heures dans le fuseau du poste ; bornes de la période comptées en UTC par Graph ; lieu versé dans la description ;
  participants non repris ; 2 000 événements au plus par relevé (au-delà : refus, rien n'est écrit) ; un événement annulé est
  « signalé » par l'agenda entrant, jamais créé ; le relevé remplace le fichier précédent du même nom s'il vient de Project OS.
- Envois : texte brut, pas de pièce jointe ; une réponse 5xx de Graph est tenue pour une issue inconnue (accord consommé).
- Jetons : après un échec d'écriture du coffre qui suit une rotation, ils ne vivent que dans la mémoire de la session ; au
  redémarrage, reconnexion. Un retrait de compte avec un coffre verrouillé laisse l'ancienne valeur dans le coffre (elle ne sert
  plus : le compte retiré refuse tout appel ; l'écran le dit et « Déconnecter » l'efface une fois le coffre déverrouillé).
- Passage en équipe : essayé pour le compte qui active l'équipe (il garde son compte Microsoft 365) ; les autres cas de
  changement d'identifiant de compte ne sont pas essayés.

**Décisions encore ouvertes** : les cinq questions au propriétaire ci-dessus ; les demandes M365-D1 à M365-D6.

### Relance 1 (2026-11-18)

Départ : branche `claude/conn-m365` extraite à `e7d863c`. Contrôle des chevauchements (`--statique --chantier CONN-M365`) au
début et à la fin : « aucun chevauchement trouvé », les deux mêmes points « à examiner par la revue » qu'au lancement.

**Fait de branche à connaître** [Résultat vérifié] : la branche distante portait un commit que l'arbre extrait n'avait pas
(`a73be19`, « essais des corrections, résultats au journal »). Il corrigeait déjà le défaut de l'accord par une autre voie
(réservation libérée une fois la trace « envoyé » écrite). Il a été **fusionné** (commit de fusion `25ebc2d`, sans réécriture
d'historique) ; les deux corrections cohabitent ; le conflit de la fiche (point « Fermeture de l'espace » de M365-D6) est résolu
en gardant son texte. Le constat de l'orchestrateur (2 échecs sur 24) correspond à `e7d863c`, pas à `a73be19`.

**Constat de l'orchestrateur — 2 échecs sur 24** [Résultat vérifié]
- Reproduit sur `e7d863c` : « Tests 2 failed | 22 passed (24) », aux lignes **530 et 596** de l'essai (invitation et courriel ;
  la ligne 566 citée attend, elle, « Accord déjà consommé » et passait).
- Cause : l'issue « envoyé » **était** inscrite ; elle n'était pas relue. Après un envoi abouti, la réservation en mémoire
  passait à « consommé », état commun avec l'issue inconnue, et il était lu **avant** la trace : le second envoi recevait le
  message de l'issue inconnue. **L'essai était juste, le produit faux.**
- Corrigé dans le produit : trois états distincts `sending | sent | unknown` (`microsoft/service.ts:153`, `:834`, `:891`, `:901`),
  message de l'accord servi en un seul endroit (`:819`) ; plus, venu de `a73be19`, la réservation libérée après l'écriture de
  la trace. Essai non modifié sur ce point.

**I1 — agenda : tout l'agenda d'un seul accord** [fait ; écran vérifié par le seul contrôle de types]
- `sensitivity` demandée à Graph (`microsoft/service.ts:683`) et lue (`core/connectors/microsoft/events.ts:61`) ; tri avant toute
  écriture (`events.ts:99`, `service.ts:708`) : tout événement non « normal » (privé, personnel, confidentiel, ou valeur
  inconnue tenue pour privée) est **écarté par défaut** — ni écrit dans le `.ics`, ni rendu par l'API ; seul son nombre est dit
  (`withheld`). Paramètre `includeSensitive` pour les lire sur demande (contrat, `connectors.ts:392`).
- Choix ligne à ligne : l'analyse rendue ne retient **aucun** événement nouveau (`service.ts:729`, `choices` au contrat
  `connectors.ts:857`) ; son empreinte ne vaut qu'avec ces choix, donc `connectors.apply` sans choix est refusé. La personne
  passe une ligne à `create`, refait `connectors.analyse`, puis confirme. Aucun second mécanisme : ce sont les `choices` de
  l'agenda entrant.
- Date et heure : `entries` (contrat `connectors.ts:861`, `service.ts:734`), montrées à l'écran par `agendaWhen`
  (`events.ts:157`). Écran : case « Retenir » par ligne, colonne « Date et heure », mention des écartés, accord qui dit le
  nombre retenu (`MicrosoftPanel.tsx:164`, `:226`, `:243-262`).
- Essai existant modifié (le comportement demandé change) : « relevé paginé… » attendait deux réunions retenues d'office ; il
  attend maintenant zéro, puis le choix des deux lignes. Dit ici parce qu'un essai a été changé.

**I2 — invitation puis relevé = doublon** [fait]
- Réponse de `POST me/events` lue : `id` et `iCalUId` gardés dans la trace (`service.ts:880` ; colonnes `event_id`,
  `event_ical_uid`, migration ajoutée `connectors.0008_m365_evenement_cree`, `migrations.ts:237` ; contrat `M365SendTrace`,
  `connectors.ts:898`). Une réponse sans identifiant laisse la trace sans lien (essayé).
- Au relevé, l'événement créé par une invitation envoyée **depuis une réunion encore présente du projet** est exclu et compté
  (`service.ts:635`, `alreadyInProject`). Une invitation hors réunion reste proposable (essayé). Choix : **exclure**, pas lier.

**I3 — vie du compte hors du poste** [fait ; deux fichiers hors liste touchés, annoncés en M365-D9]
- Deux genres : `m365_account` (vie du compte, sans projet, `service.ts:259`) déclaré propre au poste
  (`microsoft/handlers.ts:17`, `connectors/index.ts:41`) ; `m365_send` (résumé d'envoi, dans le projet, `service.ts:65`, `:264`).
- Preuve : `tests/integration/conn-m365-station.test.ts` (nouveau) — point neuf et poste qui rejoint : 0 ligne dans
  `connector_m365_accounts` et `connector_m365_sends`, 0 événement `m365_account`, ni l'identifiant d'application ni
  l'annuaire nulle part dans l'historique reçu ; le résumé de l'envoi y est ; le poste d'origine garde ses 6 événements.
  `connectors-station.test.ts` (non attribué) n'a pas été modifié.

**Mineurs**
- Renouvellement en cours : `ready()` attend sa fin puis relit la ligne (`service.ts:488`), employé par le relevé et par les
  aperçus et envois (devenus asynchrones). Essayé, y compris le renouvellement qui échoue pendant l'attente.
- `::1` : **non écrit, limite dite** (`oauth.ts:191`, guide). Ce conteneur n'a pas d'IPv6 (`listen(…, '::1')` →
  `EAFNOSUPPORT`) : une seconde écoute n'aurait pas pu être essayée. Effet : « connexion refusée » dans un navigateur qui ne
  joindrait `localhost` que par `::1` ; rien ne fuit.
- Heures de l'invitation : une réunion n'a **pas d'heure** dans Project OS (champ de date seul). `invitationDefaults`
  (`core/connectors/microsoft/invitation.ts:71`, `MicrosoftMeetingPanel.tsx:25`) reprend le jour, et l'heure seulement si la
  valeur en porte une ; sinon les heures sont vides et à saisir — plus de « 09:00–10:00 » inventé.
- Journal : « onze entrées » → dix (ci-dessus) ; « Fermeture de l'espace » de M365-D6 corrigé.
- Demandes ajoutées : M365-D7 (libellés des genres), M365-D8 (export anonymisé), M365-D9 (suites à valider, texte du § 8).
- Guide ch. 12 : section « Outlook et Microsoft 365 » mise à jour (confidentialité, choix ligne à ligne, doublon, heures, `::1`).

**Non fait, comme demandé** : inscription des écrans (D2), catalogue « simulé » (D4), validation des essais d'autrui (D5).
Questions 1 à 5 inchangées ; deux questions ajoutées (6 et 7).

**Essais rouges d'abord** (sorties gardées pendant la session, hors dépôt) : `conn-m365-outlook` avant le code d'I1, d'I2 et de
l'attente — « Tests 4 failed | 23 passed (27) » ; `conn-m365-station` avant I3 — « Tests 2 failed (2) ». **Écart dit** : les
aides pures (`selectAgendaEvents`, `agendaWhen`, `invitationDefaults`) ont été écrites avec leurs essais unitaires, verts dès
la première exécution.

**Mutations, rejouées sur l'état fusionné — 9 tuées, 2 qui survivent, dites** : tuées : trace « envoyé » relue comme issue
inconnue ; événements non « normaux » non écartés ; `sensitivity` non demandée ; événement d'invitation non exclu ; identifiants
non gardés ; lignes retenues d'office ; pas d'attente du renouvellement ; genre du compte non déclaré propre au poste ; résumé
d'envoi sous le genre du compte. **Survivent** : (a) l'état « envoyé » en mémoire relu comme issue inconnue — depuis la fusion,
il ne sert que si la trace échoue après un envoi abouti, panne **non simulée** (il était tué avant la fusion) ; (b) la
condition SQL `meeting_id IS NOT NULL` — équivalente, la boucle qui suit écarte déjà une trace sans réunion.

**Commandes exécutées et décomptes recopiés des sorties** [Résultat vérifié, Linux, conteneur de la session]
- `npm ci` : 375 paquets (l'arbre n'avait pas de `node_modules`).
- `npm run typecheck` (état fusionné) : code 0, aucune erreur. `npm run lint:boundaries` : code 0, « Frontières
  d’architecture : conformes. »
- `npx vitest run tests/unit/conn-m365-core.test.ts tests/unit/conn-m365-oauth.test.ts tests/integration/conn-m365-outlook.test.ts tests/integration/conn-m365-station.test.ts`
  (état fusionné) : « Test Files 4 passed (4) ; Tests 53 passed (53) » — 0 échoué, 0 ignoré.
- `npx vitest run tests/integration/connectors-portees.test.ts tests/integration/connectors-station.test.ts tests/unit/migrations-frozen.test.ts tests/integration/recovery-fields-inventory.test.ts tests/integration/f3b-garde-inventaire.test.ts tests/integration/sync-historique-poste.test.ts`
  (état fusionné) : « Test Files 6 passed (6) ; Tests 200 passed | 1 skipped (201) » — 0 échoué.
- `npx vitest run` (suite complète, **avant** la fusion de `a73be19` ; 1 796 s) : « Test Files 6 failed | 1561 passed | 5
  skipped (1572) ; Tests 19 failed | 17256 passed | 1 expected fail | 184 skipped (17460) ». Les 6 fichiers en échec :
  `documents-one`, `formats-pieces` (unitaire et intégration), `formats-matrix`, `one-wasm-component`, `one-wasm-parity` —
  lecteur OneNote (module wasm) et matrice des formats ; **cause non examinée ici**, aucun de ces fichiers ne touche ce
  chantier (la session précédente les attribuait à des composants facultatifs absents du conteneur). **La suite complète n'a
  pas été rejouée après la fusion** (deux lignes de `service.ts` et la fiche) : seuls les dix fichiers ci-dessus l'ont été.
- Non exécutés : `node scripts/build.mjs`, e2e (`run-e2e.mjs`) — écrans non inscrits (M365-D2), aucun parcours à l'écran ;
  `node docs/guide/verifier-guide.mjs` ; aucune exécution GitHub Actions ; `.github/` non touché.

**Limites nouvelles** : écrans vérifiés par le contrôle de types seulement ; aucun compte réel (la présence de `sensitivity`
et de `iCalUId` dans les réponses de Graph vient de la documentation, pas d'un échange observé) ; un événement sans
`sensitivity` est tenu pour normal ; une invitation dont Graph ne rend pas l'identifiant n'est pas reconnue au relevé ; le
rapprochement d'un événement et de sa ligne d'analyse se fait par position et titre (sans titre identique : pas de date
montrée, jamais devinée) ; l'intégration sur le produit assemblé reste à faire par l'orchestrateur.
