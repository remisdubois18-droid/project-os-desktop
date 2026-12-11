> Bilan de reprise du 2026-12-05 (D-282), rédigé par un relecteur indépendant en lecture seule pour la coordination. *(Orchestrateur, D-282.)*

# Bilan de reprise du chantier CF (familles de connecteurs)

J'ai travaillé en lecture seule : aucun fichier modifié, rien poussé, ni vitest ni construction lancés.

**Arbre lu.** `/home/user/wt-i72` est sur la branche `integ-d274c`, tête `dc9159bc3`. `origin/main` (`c08da9a7e`) en est un ancêtre. Les commits en plus touchent SD et EQUIPE-DROITS, plus 6 lignes du registre, et aucun fichier de la zone CF. Tous les constats sont faits à `c08da9a7e` (`git show`).

**Repères.** [V] vérifié dans le code ou les documents · [D] décision du propriétaire · [H] hypothèse · [P] proposition · [O] point ouvert.

---

## 1. Objectif d'origine

Donner à ProjectOS au moins un connecteur testé pour chaque famille d'outils (R-26, UC-39) : messagerie, agendas, fichiers, connaissance (wiki), gestion de projet, développement (forges, Git), contacts et annuaires (CardDAV, LDAP).

Le chantier devait aussi construire le socle commun : sources REST décrites, valeurs reçues gardées en empreinte, OAuth, écriture dans les deux sens, ajout d'un outil par l'administrateur, réseau d'entreprise, partage des écritures en équipe et libellé « vérifié ».

---

## 2. Ce qui est réellement sur `origin/main`

Tout ce qui suit est « testé sur serveur simulé » au mieux. Aucun connecteur n'est « vérifié » : aucune entrée du catalogue n'a d'attribut `verification` [V].

Les essais n'ont pas été rejoués ici. La dernière vérification complète consignée est g90 (`STATUS.md`) : vitest 24 973 réussis, 0 échec ; e2e 830 réussis, 0 échec.

| Famille | Fait [V] | Preuves (fichiers et essais) |
|---|---|---|
| **Messagerie** | IMAP/SMTP (chantier M), courriel Microsoft 365 par Graph (CONN-M365 et M365-2), messagerie du projet (BAO-9, CF-COURRIEL-SUITES) | `connectors/mail-service.ts`, `mail-wire.ts`, `microsoft/**`, `oauth*.ts` ; essais `connectors-mail.test.ts`, `conn-m365-*.test.ts` (5 d'intégration, 5 unitaires) ; e2e `connectors-mail.spec.ts` (compte et refus seulement), `conn-m365-ecrans.spec.ts`, `cf-courriel-suites-envoi.spec.ts` |
| **Agendas** | Fichier ICS en sortie et en entrée, CalDAV, agenda Outlook (Microsoft 365) | `ics.ts`, `calendar.ts`, `caldav.ts` ; essais `connectors.test.ts`, `connectors-calendar-import.test.ts`, `connectors-caldav.test.ts` ; e2e `connectors.spec.ts`, `w3-6-connecteurs-reseau.spec.ts` (CalDAV) |
| **Fichiers** | Tableur d'échange CSV et XLSX local, WebDAV/Nextcloud | `files.ts`, `spreadsheet.ts`, `xlsx-sheet.ts`, `remote.ts` ; e2e `connectors.spec.ts`, `connectors-webdav.spec.ts`, `w3-6-connecteurs-fichiers.spec.ts` |
| **Gestion de projet** | Moteur des sources REST (CF1a), valeurs reçues en empreinte (CF-Ta) | `descriptor.ts`, `paging.ts`, `rate-limit.ts`, `sources/rest.ts` ; intégrations `89194cf6` et `4366493c` ; essai `connectors-valeurs-recues.test.ts` |
| | Lecture seule de Redmine, GitLab, OpenProject, Azure DevOps Server (CONN-S2b à S3c-2), Jira Cloud avec JQL et projet exigé, Trello avec clé et jeton (CONN-JT et JT2) ; garde « compte partiel » à la création (CONN-S2a) | `descriptors/index.ts` (9 descripteurs) ; essais `connectors-{redmine,gitlab,openproject,azure-devops-server}.test.ts`, `conn-jt-jira`, `conn-jt2-trello`, `connectors-compte-partiel.test.ts` ; e2e `connectors-sources.spec.ts` (Redmine de bout en bout), `conn-jt-jira.spec.ts`, `conn-jt2-trello.spec.ts` |
| | Profils d'import par fichier pour 9 outils (module des imports, hors zone CF) | `src/core/imports/profiles.ts` |
| **Développement** | Rien en dehors des tickets GitLab. L'entrée « GitHub, GitLab » reste « conçu ». Le genre `git` est refusé partout | `catalog/github.ts`, `sources/git.ts` ; témoin `connectors-usage-guard-git.test.ts` |
| **Connaissance** | Rien : entrée `confluence-notion` « conçu » | `catalog/confluence.ts` |
| **Contacts et annuaires** | Rien en réseau : CardDAV et LDAP « conçu ». Leurs modules refusent, de même que celui des flux RSS | `sources/{carddav,ldap,feed}.ts` ; témoins `connectors-usage-guard-{carddav,ldap,feed}.test.ts` |
| **Socle commun** | Rapprochement sûr et références uniques (CF-E1a), bandeau d'équipe (CF-E0), cible d'accès (CF-E1b), barrière de version `connectors.0006_barriere_familles` et règle d'usage `usable.ts` (CF0), libellé « vérifié » calculé (CF-V, partie code) ; OAuth PKCE générique, repris par Microsoft 365 | `usable.ts`, `catalog.ts` (`verificationComplete`), essai `connectors-verification.test.ts` |

**Branches non intégrées.**
- `origin/claude/chantier-cf-connecteurs` n'a que 3 commits de plus que main, dont une note de pause sans code.
- Aucune branche ne contient de code pour CardDAV, LDAP, GitHub, Confluence, Google, ni pour `rekeyLinks` (`git log --all`).
- Les commits « orphelins » trouvés sous `src/core/connectors` viennent d'anciennes lignes d'historique dont le contenu est déjà sur main (imapflow, agenda entrant).

---

## 3. Reste réel, famille par famille

**A. Impasse réelle dans le produit : CF-Tb « Réinitialiser la comparaison » (gestion de projet, toutes sources).**
- [V] Quand la clé de comparaison d'une connexion manque ou est illisible dans le coffre, le service refuse toute analyse (`service.ts:440-475`). Ses propres messages citent les cas : « autre session ou autre poste », « coffre créé, migré ou retiré ». L'écran ne propose aucune sortie : `linkKey` n'apparaît nulle part dans `src/renderer`.
- [V] Depuis CONN-S2b (2026-10-26), des sources sont activables (Redmine, Jira…). Une connexion Redmine peut donc rester bloquée sans issue.
- D-CF-12 est respectée à la lettre, puisque CF-Ta était intégrée avant. Mais la fiche posait aussi CF-Tb comme condition préalable, et elle a été sautée.
- UC-39. Taille 0,4 à 0,7 unité [H]. Risque : coffre et secrets. Aucun compte réel n'est nécessaire. Détail de construction prêt dans la fiche (§3.5, 13 défauts nommés joués sur prototype).

**B. Réseau d'entreprise (CF-R : proxy et certificats du système).**
- [V] Les connecteurs appellent le `fetch` de Node par `boundedFetch(fetch, …)` (`remote.ts:184`), sans proxy ni magasin de certificats du système.
- [H] Derrière le proxy d'une structure, tous les connecteurs réseau échoueraient. Sa taille (0,8 à 1,5) est donnée en §5.
- Fichiers touchés : `types.ts`, `backend-app.ts`, `main.ts`, qui sont communs, et le transport d'AP, dont le bilan se fait en parallèle.
- Essai réel : seul le propriétaire peut le faire, sur le réseau de la structure et sous Windows.

**C. Développement.**
- GitHub (CF1b), tickets d'un dépôt : cible décidée par D-39 [D], jamais construite. [H] Le moteur sait déjà lire la pagination `link-header` et un jeton Bearer. Taille 0,3 à 0,6.
- Git, lecture des références (CF7) : tranche facultative selon la fiche.
- **GLPI**, aussi cible de D-39 [D] : rien n'existe, ni profil de fichier ni descripteur. [H] Son API ouvre d'abord une session, ce que le moteur actuel ne sait sans doute pas faire : il faut d'abord une étude de faisabilité.
- Essai réel : un compte GitHub et une instance GLPI, au propriétaire.

**D. Contacts et annuaires (CF3 CardDAV, CF3b LDAP en lecture seule).**
- Décidés « dès la sortie » le 18 octobre (D-CF-7) [D], absents du recadrage du 25 octobre.
- Données personnelles. Bibliothèque LDAP à évaluer avant adoption. Serveurs simulés hors de la zone (DT-3).
- Taille 2,0 à 3,1. Essai réel sur l'annuaire de la structure.

**E. Connaissance (CF4 : publier les comptes rendus vers Confluence, puis Notion).**
- D-CF-8 [D], mais en conflit avec RC-6 [D] : « projectOS ne sert plus a la diffusion ».
- Taille 2,2 à 3,2. Écrit dans l'outil d'un tiers. Compte réel nécessaire.

**F. Messagerie et agendas Google, et messagerie par OAuth (CF5b, CF6 Google).**
- Prévus par Q-CF-E (a) [D], retirés par RC-12 [D] (« pour sa on a pas besoin de l'intégré ») pour Outlook, Teams, Planner, Slack et Google Agenda.
- Seul Microsoft 365 a été repris (D-253), et il est fait.
- Taille 1,9 à 3,7.

**G. Ajouter soi-même un outil (CF-S, CF-D, CF-F, CF-X, CF-IA).**
- Décidé « à la sortie » par Q-CF-C (a) [D], avant le recadrage (RC-1 : « j'ai vu trop grand pour mon budget »).
- Taille 5,4 à 8,7.
- Risque de sécurité : un fichier de description venu de l'extérieur dit à quelle adresse envoyer le secret.
- CF-XC (connecteurs à code) n'est pas réalisable : les extensions à code sont désactivées sous Windows et macOS (REV-IA-5 a).

**H. Ce qui attend EQUIPE-DROITS (ne pas lancer).**
- CF-G : qui crée et règle les connexions, et « importer exige Modification sur toutes les rubriques » (D-275 (17)).
- La grille fine (REV-DR-11) est arrêtée par D-275 : la tranche est donc à réécrire, et non à construire telle quelle.

**I. Ce qui attend SD (ne pas lancer).**
- CF8 : écritures des connecteurs partagées en équipe, 3,4 à 5,4.
- CF-WK, CF-RC : réglages des connexions communs à l'équipe.
- CF-W et CF-W2 : écrire et créer chez l'outil, D-CF-5 et Q-CF-D [D], 3,1 à 4,5 plus un supplément par outil. Ils dépendent de CF-WK.

**J. Libellé « vérifié » (CF-V, exécution).**
- Il faut une exécution hébergée sous Windows, payante, avec l'accord du propriétaire sur un coût chiffré (D-281).

**K. Essais sur comptes réels (seul le propriétaire peut les permettre).**
- Jira Cloud, Trello, GitHub.
- Microsoft 365 : locataire d'essai et application déclarée par le service informatique.
- Redmine, GitLab, OpenProject, Azure DevOps Server, GLPI.
- IMAP/SMTP, Nextcloud/CalDAV.

Rappel : rien de tout cela ne rend obligatoire un serveur, un cloud ou un abonnement. Tous les connecteurs restent facultatifs.

**L. Restes documentaires et de registre [V].**
- La ligne UC-39 de `STATUS.md` dit encore « API Jira, Trello, Graph… conçues ».
- La fonction `UC39.valeurs-recues` (CF-Ta, `4366493c`) est absente du registre.
- La ligne CF du registre est « actif », alors que son texte dit « en pause ».
- Le contrat `connectors.ts` est attribué à CONN-M365, qui est clos.
- Le commentaire de `catalog/github.ts` (« `gitlab.ts` n'a encore aucune entrée ») est périmé.
- Les points 12, 14 et 17 de la fiche (`ECARTS.md`, guide 12, `DELIVERY_PLAN.md`) ne sont pas faits.
- Les commits cités par la fiche pour CF-E1a, CF-E0, CF0, CF-E1b et CF-C ne se résolvent pas dans ce clone, mais le code est présent.

---

## 4. Décisions du propriétaire nécessaires

Ces questions peuvent être posées ensemble, sur un seul écran. Pour chacune, la recommandation est le premier choix.

**Q1 — Annuaire et contacts.** Marc voudrait que Paul et Sophie entrent dans la liste des personnes d'Alpha en les lisant dans l'annuaire de la structure, plutôt qu'en les saisissant.
- **(a) Pas dans cette version (recommandé)** : liste tenue à la main ou par fichier. Raison : ce sont des données personnelles, il faut une bibliothèque à évaluer, l'essai n'est possible que sur votre annuaire, et le recadrage vise la gestion de projet.
- (b) LDAP en lecture seule seulement.
- (c) CardDAV et LDAP, comme décidé le 18 octobre.

**Q2 — Publier dans un wiki.** Après le comité d'Alpha, Marc publie le compte rendu directement dans le Confluence de la DSI.
- **(a) Non, abandonné (recommandé)** : vous avez dit le 25 octobre que ProjectOS prépare le texte à copier et ne diffuse plus. Écrire chez un autre outil est aussi le plus risqué.
- (b) Confluence seulement.
- (c) Confluence puis Notion.

**Q3 — Google et messagerie par OAuth.** Sophie utilise Gmail et Google Agenda.
- **(a) Abandonné (recommandé)** : c'est votre phrase du 25 octobre, et Microsoft 365 est fait.
- (b) Google Agenda seul.
- (c) Tout, comme décidé le 19 octobre.

**Q4 — Écrire dans l'outil.** Paul passe la tâche « Recette » d'Alpha à « Terminé » : le ticket Redmine doit-il passer à « Résolu » tout seul ?
- **(a) Plus tard, après la synchronisation (recommandé)** : lecture seule d'ici là. Raison : en équipe, ces écritures doivent passer d'un PC à l'autre, ce qui dépend de SD, en pause par D-281.
- (b) Jamais : ProjectOS lit seulement.
- (c) Maintenant, pour un PC seul.

**Q5 — Ajouter soi-même un outil.** Le service informatique de Marc utilise Kanboard, que ProjectOS ne connaît pas.
- **(a) Non dans cette version (recommandé)** : un outil s'ajoute par une petite tranche, comme Redmine, GitLab, Jira ou Trello, chacun en une session. Un fichier de description venu de l'extérieur pose un risque pour le secret.
- (b) Seulement un fichier de description validé par l'administrateur.
- (c) Tout : détection, IA, extensions.

**Q6 — Recette Windows payante pour l'étiquette « vérifié ».**
- **(a) Une seule exécution groupée à la fin, coût chiffré d'abord (recommandé).**
- (b) Pas maintenant.
- (c) Une exécution par connecteur.

**Ce que seul le propriétaire peut faire.**
- Dire si le réseau de la structure passe par un proxy (utile pour CF-R).
- Prêter des comptes réels (liste en 3.K).

**Ce que la coordination peut trancher seule, au plus prudent.**
- Les détails de CF-Tb : action réservée à l'administrateur, confirmation, et conflit à arbitrer plutôt qu'un écrasement silencieux.
- Le choix technique de CF-R (DT-2).
- Lancer GitHub et GLPI, cibles déjà décidées par D-39.
- Écrire comme abandonnés CF7, CF-E1c et CF-XC (facultatifs ou impossibles).
- Fermer O-1 : les outils sont désormais choisis par le propriétaire (D-39, D-43, D-44, D-253).
- Corriger le registre.
- Q3, en appliquant RC-12, plus récente que Q-CF-E, à faire confirmer d'un mot.

Q1, Q2, Q4 et Q5 reviendraient sur des décisions explicites du propriétaire : elles ne peuvent pas être tranchées sans lui.

**La pause « arrêt général » est-elle toujours justifiée ? Non, plus dans son ensemble.**
- **Origine** : le 25 octobre, pour des raisons de budget et de quota (RC-1, RC-3 « on stop pour le moment »), confirmée par D-214.
- **Levées depuis** :
  - travaux de l'orchestrateur dans la zone CF « en arrêt général » (CONN-S*, D-39 à D-44) ;
  - levée partielle par D-253 (Jira, Trello, Microsoft 365) ;
  - « ne te soucis pas des quota » (D-281) ;
  - « il faut qu'il soit finalisé » (D-282).
- **Le motif budget est tombé.** Seules les parties qui touchent les droits (H) et la synchronisation (I) doivent encore attendre.

---

## 5. Tranches prêtes à lancer

Les tailles sont en unités de la fiche [H]. Une unité correspond à peu près au lot CalDAV du chantier M.

**T1 — CF-Tb « Réinitialiser la comparaison ».** Niveau 3 (coffre et secrets). Taille 0,4 à 0,7. Aucune dépendance.
- Fichiers :
  - `src/backend/modules/connectors/{service,index,access}.ts` ;
  - `src/core/connectors/spreadsheet.ts` : base `rekeyed`, lue seulement avec une empreinte, près de la l. 334 ;
  - `src/renderer/features/connectors/SyncPanel.tsx`.
- Passages P-6 :
  - `src/core/contracts/api/connectors.ts`, `rekeyLinks` (entrées de méthode et de résultat près des l. 336 et 716) ;
  - `src/core/access/catalog.ts`, une ligne `a(...)` après la l. 663 ;
  - `src/backend/modules/sync/recovery-fields.ts`, une ligne de classement après la l. 257 (zone SD en pause : classement seulement).
- Essais rouges d'abord : `tests/integration/connectors-reinitialiser-comparaison.test.ts` (cas T-7, T-7 b, T-7 c, T-8 a de la fiche), `tests/unit-web/…` (W-4), e2e sur Redmine simulé (clé effacée, refus, réinitialisation, conflit arbitré). Chaque essai doit être rouge avec son défaut nommé (13 défauts listés en §3.5).
- Vérifications : `recovery-fields-inventory`, `connectors-acces-realignement`, `access*`, `acces-fuites-*`, `connectors*`, typecheck, frontières, `lint:overlaps`.

**T2 — CF-R, réseau d'entreprise.** Niveau 3 (TLS). Taille 0,8 à 1,5.
- Fichiers : un port `httpFetch` dans `src/backend/modules/types.ts`, fourni par `src/main/main.ts` ou `backend-app.ts`, et utilisé par `connectors/{remote,caldav}.ts`, `sources/rest.ts`, `microsoft/graph.ts`, `oauth.ts` ; certificats du système pour `mail-wire.ts` [H].
- Essais rouges : proxy local `CONNECT` et autorité de certification privée sous Linux (`tests/fixtures/connectors/tls/` existe déjà).
- Dépendances :
  - choix DT-2 par la coordination ;
  - ordre à fixer avec le bilan d'AP (`types.ts`, transport de `TECH.transport-http`) ;
  - intégration après T1 sur `connectors/index.ts`.
- Pour être « terminé », il faut un passage Windows (Q6) : sans lui, la tranche reste « intégré, Linux ».

**T3 — GitHub en lecture (github.com et GitHub Enterprise Server).** Niveau 1. Taille 0,3 à 0,6.
- Fichiers : `src/core/connectors/descriptors/github.ts` (nouveau), une ligne dans `descriptors/index.ts`, `src/core/connectors/catalog/github.ts` (séparer de GitLab et corriger le commentaire), `tests/fixtures/conn-github/github-server.ts`, `tests/integration/connectors-github.test.ts`, `tests/e2e/conn-github.spec.ts`.
- Étape 0 : faisabilité avec le moteur actuel ; arrêt si un contrat doit changer.
- Défauts nommés : demandes de fusion non écartées, deuxième page ignorée, jeton envoyé hors de l'origine ou suivi en redirection, chemin Enterprise faux.

**T4 — GLPI.** Niveau 1. Taille 0,2 à 0,4 pour l'étude, plus 0,3 à 0,6 si c'est faisable.
- Étape 0, note de faisabilité : `docs/chantiers/CONN-GLPI.md`.
- Si c'est faisable : `descriptors/glpi.ts`, `catalog/glpi.ts`, import dans `catalog.ts`, une ligne dans `descriptors/index.ts`, essais comme T3.
- Si l'ouverture de session n'est pas exprimable, on s'arrête : un chantier sur le moteur serait une décision du propriétaire.
- Peut tourner en parallèle de T3 ; l'intégration se fait l'une après l'autre (même ligne de `descriptors/index.ts`).

**T5 — Clôture documentaire.** Niveau 2. Après les réponses Q1 à Q5 et après T1 à T4.
- Fichiers :
  - `docs/STATUS.md` (ligne UC-39), `docs/coordination/ECARTS.md` (point 12), `docs/guide/12-connecteurs-assistants.md` (point 14 et phrase de T1) ;
  - registre : ligne CF, `UC39.valeurs-recues`, propriétaire du contrat, transferts vers EQUIPE-DROITS et SD ;
  - fiche CF : section « État de clôture » en tête ;
  - capacités des entrées abandonnées dans `catalog/{google,confluence,carddav,ldap}.ts`, si le propriétaire choisit de les dire « non prévu ».
- Vérifications : `node docs/guide/verifier-guide.mjs`, `npm run lint:overlaps`, essais du catalogue (`connectors-usage-guard-catalogue`, `connectors-verification`).

**Ordre.** T1, T3 et T4 peuvent partir en parallèle. T2 vient ensuite, après DT-2 et le bilan d'AP. T5 ferme le chantier.

---

## 6. Clôture

Le chantier CF peut être clos après T1 à T5, à condition d'être réduit.

- **Si le propriétaire répond (a) partout** :
  - familles écrites comme abandonnées pour cette version : Connaissance, Contacts et annuaires, Google et OAuth de messagerie, Git, ajout d'un outil par l'utilisateur, ainsi que CF7, CF-E1c et CF-XC ;
  - transferts : CF-G vers EQUIPE-DROITS ; CF8, CF-WK, CF-RC, CF-W et CF-W2 vers SD, ou vers un chantier ouvert après SD ;
  - les exécutions de CF-V vont à la recette Windows du propriétaire, et les essais réels à sa liste « ce que vous seul pouvez faire ».
- **Si une réponse est (b) ou (c)** : CF reste ouvert pour la ou les tranches concernées, avec les tailles données au §3.
- **Dans tous les cas** : UC-39 ne pourra pas être dit « vérifié sur compte réel » sans les comptes du propriétaire.
