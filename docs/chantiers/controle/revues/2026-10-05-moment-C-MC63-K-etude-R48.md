# Revue indépendante de l'étude ADR-K11 (R-48) : chantier K, livraison LIV-20261004-2355-K (moment C MC63)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.
- Date : 2026-10-05 (vers 01:00Z à 01:40Z). Relecteur : k (identifiants MC63-K-n).
- Têtes vérifiées : K `f2b515e` (accusé `453b5b3`, étude `f2b515e` ; fusion `62d43be` de l'assemblage `c6f25a2`) ; assemblage `f485ab8`. Le code est identique entre `62d43be` et `f485ab8` (`git diff --stat 62d43be f485ab8 -- src` : vide) : les faits que l'étude dit « vérifiés à `62d43be` » valent pour `f485ab8`.
- Étude relue : `docs/chantiers/K-collaboration.md` à `f2b515e`, lignes 8445 à 8684 (section « ADR-K11 », placée dans le journal de la fiche).
- Méthode : lecture seule (`git show`, `git grep` sur `f485ab8`), aucun worktree, aucune construction, aucun test, aucune mutation (documentation seule). Légende : [V] vérifié (fichier:ligne à `f485ab8`), [H] hypothèse, [P] proposition du relecteur. Gravités : **bloquant** = empêche de présenter l'étude au propriétaire en l'état (l'intégration de la fiche, documentation seule, n'est pas en cause) ; réserve ; mineur ; information.
- Essais : `$SP/gen/mc63/essais-k.txt` (commandes et sorties).

## Commandes et résultats exacts

| Commande | Résultat |
|---|---|
| `git log --format='%h %cI %s' c6f25a2..f2b515e` | `f2b515e 23:58:06Z` étude ; `453b5b3 23:52:31Z` accusé ; `62d43be 23:52:29Z` fusion ; `b371240 19:11:19Z` accusé LIV-20261004-1910-K (2026-10-04) |
| `git diff --stat c6f25a2 f2b515e` | `docs/chantiers/K-collaboration.md` seul, +245 (dont +241 pour `f2b515e`) |
| `git diff --stat 62d43be f485ab8 -- src` | vide (même code) |
| `git grep` `pull`, `snapshot`, `accountReadsProject` dans `sync-server/authority.ts` | `pull(after)` l. 612, requête l. 616 sans compte ; `snapshot()` l. 194 = `backup.create` l. 200 ; décision de lecture des contenus l. 655 |
| `git grep "source: 'received' })" sync/service.ts` | l. 1375 : chaque opération reçue est **rejouée par sa méthode** sur le poste |
| `git grep` portées et lectures partielles (`decision.ts`, `access/service.ts`) | portées `type` et `object` (`decision.ts:33-34`) ; `readsWithin` l. 548 ; `maskDependencies` l. 497 ; `readsProjectDependencies` l. 518 ; refus « Projet introuvable » l. 831 et l. 1017 |
| `git grep` liens entre projets et clés étrangères | `CROSS_PROJECT_LINK_KINDS = ['depends_on']` (`entities.ts:480`) ; `links.to_id … REFERENCES items` (`core/migrations.ts:105`) ; `PRAGMA foreign_keys = ON` (`db/sqlite.ts:47`) ; `PRAGMA foreign_key_check` (`sync/station.ts:125`) |
| `git show f485ab8:src/backend/modules/core/migrations.ts` l. 74-79 | `ref_counters.project_id TEXT NOT NULL` : aucun compteur sans projet |
| `git grep` réunions (`meetings/service.ts`, `migrations.ts`, `core/meetings/minutes.ts`) | lien vers un objet du projet à l'ajout d'un point d'ordre du jour (l. 498) ; objet décision créé et lien `decided_in` (l. 824) ; `get` rend `proposals` et `produced` (l. 368-369) ; compte rendu construit avec titres et faits des objets (l. 865 ; `minutes.ts:83-97`) ; `meeting_agenda.item_id REFERENCES items`, `meeting_proposals.proposal_id REFERENCES proposals` |
| `git grep "'meetings.addParticipant'" catalog.ts` | l. 235 : capacité d'**écriture** du groupe « meetings » sur la réunion |
| `git show …/hosting/service.ts` l. 2-3 | « point de synchronisation lancé sur ce poste » (O) |
| `git grep "nulle part ailleurs" modules/types.ts` | l. 248 : retrait d'historique admis dans la copie d'état initial et l'espace rejoint « et nulle part ailleurs : l'historique reste en ajout seul partout » |
| `git grep "managedFiles:" 'src/backend/modules/*/index.ts'` | aucun module ne déclare encore de fichiers gérés |
| `git grep -i "items.move\|moveToProject\|changeProject" src/core/contracts/api` | aucune méthode de déplacement d'un objet entre projets |
| `git grep "deviendront opaques" docs/CONTRACTS.md` | l. 441 : « si le propriétaire demande une réplication partielle, les identifiants répliqués du partage deviendront opaques » |
| `git diff c6f25a2 f2b515e \| grep -c check-overlaps` | 0 (contrôle des chevauchements non consigné pour cette poussée) |
| `$SP/gen/mc63/overlaps-K.log` (coordination) | 0 bloquant ; 3 « à examiner » `UC_PARTAGE` (UC-36, UC-37, UC-42), déjà connus |
| `git -C /home/user/project-os-desktop status --short` (fin) | vide |

## Couverture de la demande

| Point de LIV-20261004-2355-K | État | Preuve (fiche à `f2b515e`) et réserve |
|---|---|---|
| (a) Modèle de réplication partielle : filtre au point ou au poste, perte d'accès, retrait des copies | **en partie** | Filtre au point, l. 8500-8503 ; portées, l. 8505-8515 ; opérations, l. 8517-8528 ; état initial réduit, l. 8530 ; perte d'accès, l. 8534-8545 ; gain d'accès, l. 8547-8549. Manquent : application sur un poste partiel (MC63-K-1), droits plus fins que le projet (K-2), objets entre projets (K-3), historique en ajout seul (K-5), cohérence du curseur (K-6), poste qui héberge le point (K-7), résilience (K-10). |
| (b) Réunions vers lecteurs et invités ; ce que voit un invité | **en partie** | L. 8558-8582. « La réunion seule » ne tient pas avec les liens, propositions et comptes rendus actuels (K-4) ; pièces jointes hors de portée de l'invité au point (K-4). |
| (c) Participant relié à un compte, noms libres gardés | **couvert** (réserve K-8) | L. 8584-8591 (`meetings.0002`, `account_id` facultatif). « Invité = participant » est une règle métier tranchée en [P] (K-8). |
| (d) Effets sur l'existant : journal, conflits, C5, R-46, droits, point (O), migration | **en partie** | Tableau l. 8593-8606, complet en forme. Manquent : route des contenus pour l'invité (K-4), finesse des droits (K-2), point hébergé sur un poste (K-7), réunions locales jamais envoyées (K-11). |
| (e) Lots : fichiers, responsables, migrations, tests, risques | **en partie** | L. 8608-8622. Manquent les fichiers du noyau (COORD : `links`, `projects`, `events`), l'écran de réunion de la coordination (`MeetingView.tsx`), `backup/audit.ts` et la dépendance au reste de C5 (K-9, K-12). Reprise du module des réunions : M proposé, la coordination en alternative (l. 8619-8622). |
| (f) Chiffrage (moments C) | **présent, non plausible en l'état** | L. 8624-8643 (15 à 24 moments C). Il ne compte pas K-1 à K-7, et la borne basse paraît intenable (K-9). |
| (g) Questions au propriétaire, dont enregistrements des invités ; reprise du module des réunions | **en partie** | Q-1 à Q-9, l. 8645-8666 : Q-1 répond à la question exigée. Manquent au moins six questions métier (K-2, K-3, K-4, K-7, K-8, K-5 copies déjà faites). |

## Exactitude technique

| Affirmation de l'étude (ligne) | Vérification à `f485ab8` | Verdict |
|---|---|---|
| Le tirage `pull(after)` rend toutes les opérations appliquées, sans compte (8462-8465) | `authority.ts:612-623` : `SELECT seq, op, refs FROM sync_authority_log WHERE status = 'applied' AND seq > ?` ; aucun compte en paramètre (`SyncAuthority.pull`, l. 65) | exact |
| `snapshot()` = archive de sauvegarde entière (8466) | `authority.ts:194-204` (`backup.create`) | exact |
| `entities` rempli au rejeu depuis les événements de la transaction (8467-8468) | `authority.ts:562-587` (`tx.notices`) | exact |
| `events.project_id` et index `events_project` (8469) | `core/migrations.ts:137`, `:145` | exact |
| `accountReadsProject` (`access/service.ts:337`), employé par le point pour les contenus (8471-8472) | `service.ts:337-340` ; `authority.ts:655` | exact |
| Portées `workspace | project | type | object` (8473) | `decision.ts:30-34` | exact. L'étude cite ces portées, puis bâtit son modèle sur la seule décision `projects.get` (voir K-2). |
| Réunion = ligne `items` (`meetings/service.ts:412`) et tables propres ; participants sans compte ; une migration ; pièces sous `files/meetings/` ; comptes rendus immuables (8475-8479) | `service.ts:412` ; `meetings/migrations.ts:11-93` (`name TEXT NOT NULL`, déclencheurs l. 90-93) ; `service.ts:675` | exact |
| Module des réunions sans déclaration de réplication, méthodes jamais captées (8480-8481) | `meetings/index.ts:45-51` (pas de `replication`) ; `dispatcher.ts:77` (`undeclared`) | exact |
| « Les réunions écrites après l'état initial ne vont donc vers aucun autre poste » (8481) | Vrai pour les écritures `meetings.*`. Faux pour `items.create`, `items.update` et `items.delete` d'une réunion déjà au point : ce sont des méthodes du noyau, captées, sans exclusion des types réunion dans `core/items.ts` | **en partie** (K-12). L'« écart de documentation » de `CONTRACTS.md` §9.1 (1) (8485-8487) n'est donc que partiel. |
| Réunion de l'état initial copiée chez tous ceux qui rejoignent (8483-8484) | `removeStationData` ne retire que les tables propres au poste (`station.ts:85-104`) | exact |
| Tables répliquées déclarées : noyau, accès, enregistrements ; autres modules non déclarés (8488-8494) | `core/index.ts:15-29` ; `access/index.ts:70-71` ; `recordings/index.ts:68`, `:99-106`. `extensions`, `hosting` et `sync` ne déclarent que des données propres au poste | exact, à une nuance près |
| La concordance prend l'empreinte de toutes les lignes, sans notion de projet (8495-8496) | `concordance.ts:21-32` | exact |
| « compteurs de références sans projet », de portée espace (8506-8507), et compteurs dans le résidu Q-6 (8606, 8660) | `ref_counters.project_id TEXT NOT NULL` (`core/migrations.ts:74-79`) | **faux** (K-12) |
| Opération sur plusieurs projets : « déplacement d'un objet de A vers B » (8524-8528) | Aucune méthode de déplacement dans `src/core/contracts/api` ; seul cas réel : `links.create` de genre `depends_on` (`links.ts:77`), dont l'événement ne porte que le projet source (`links.ts:98-104`) | **cas inexistant aujourd'hui** ; le vrai cas, les liens, n'est pas traité (K-3) |
| Fichiers par empreinte « rattachés à un projet par la ligne qui les désigne » (8599) | `ManagedFilesDeclaration.projectColumn` est facultatif (`types.ts:299-303`) ; `meeting_attachments` n'a pas de colonne projet ; aucun module ne déclare encore de `managedFiles` | **incomplet** : il faut une colonne ou une règle de projet pour les pièces jointes (K-4) |
| Écrans des réunions au chantier C (8616) | `src/renderer/features/meetings/MeetingView.tsx` : COORD (registre, ligne `UC30.ecran-reunion`) | **en partie** (K-12) |
| `recording_share_grants.meeting_id` (8620) | `recordings/migrations.ts:268-272` | exact |
| `CONTRACTS.md` §9.1 (1) décrit la réunion « copiée comme tout objet de projet sur tous les postes » (8485) | `CONTRACTS.md:433-436` ; même paragraphe, l. 440-441 : identifiants du partage **rendus opaques** en cas de réplication partielle, conséquence que l'étude ne reprend pas | exact, mais incomplet (K-13) |
| Référence du chiffrage : K-14 sur MC28 à MC37, C5 sur MC47 à MC58 (8626-8628) | Registre : `TECH.contrat-k14-c5` (MC30 et suivants), `UC42.fichiers-c5` (MC48 à MC56, avec un reste ouvert) | plausible |

Conclusion : les faits de l'état actuel (§0) sont exacts dans l'ensemble, sauf trois inexactitudes mineures. Les manques se trouvent dans la conception, pas dans le constat.

## Solidité de la conception

1. **Où filtrer, et quelle confiance accorder.** [V] Le point n'est pas aveugle : il embarque le même backend et rejoue tout (`authority.ts:1-6`). Il peut donc calculer la portée de chaque opération, et le filtre au point est faisable. Le poste n'est cru que pour le **retrait** : un poste modifié, hors ligne ou restauré d'une ancienne sauvegarde garde ses copies. L'étude le dit pour le poste hors ligne seulement (8544-8545, Q-5). Il faut écrire la garantie réelle : *aucune donnée nouvelle n'est remise hors de la portée ; le retrait de ce qui a déjà été remis est coopératif* (K-5).
2. **Application sur un poste partiel : le trou principal.** [V] Le poste applique ce qu'il reçoit en **rejouant la méthode** (`sync/service.ts:1375`). Ce rejeu lit tout le contexte dont a besoin le gestionnaire. Or :
   - `access.assign` et la validation des rôles exigent que le projet existe (`access/service.ts:1017`, `:831`). Une opération de droits, de portée « espace », échoue donc sur un poste qui n'a pas le projet. C'est le cas de l'opération même qui **donne** l'accès à un projet absent, et ce poste ne recalculera jamais sa portée (8536-8537) ;
   - les méthodes des réunions chargent le projet et sa méthode (`service.ts:395-411`). Elles créent des liens vers des objets du projet (l. 498), des objets décision (l. 817-824), des propositions. Or la règle de remise (8521-8522) envoie à l'invité toute opération qui touche « l'une de ses réunions ». L'invité reçoit donc des paramètres qui portent du contenu du projet : titre et champs d'une décision acceptée. Ces opérations ne peuvent pas être rejouées sans le projet.
   
   Le « retrait synthétique » (8524-8528) ne couvre que la sortie d'un objet. L'étude ne dit nulle part comment un poste partiel applique une opération dont le gestionnaire sort de sa portée (MC63-K-1).
3. **Unité de portée et modèle de droits.** [V] UC-36 accorde des lectures par type, par objet et sous condition (`decision.ts:30-62`, `:205-236`). `readsWithin` fait figurer un projet dans la liste d'un compte qui n'en lit qu'un type ou un objet (`service.ts:548-557`). La règle (c) du masque des dépendances (MC24-K-1, `service.ts:487-523`) montre en clair des objets d'un projet que le compte ne lit pas. Le modèle « le compte lit P » (`projects.get`) laisse ces comptes soit sans rien, ce qui fait régresser UC-36 et MC24-K-1, soit avec tout le projet, ce qui contredit l'esprit de R-48. Dans un projet lu, les objets cachés par une règle (« @moi ») restent copiés. Rien de cela n'est dit ni demandé (K-2).
4. **Objets entre projets** (dépendances, portefeuille, historique). [V] Un lien `depends_on` vise un objet d'un autre projet, avec une clé étrangère (`core/migrations.ts:105`) et `foreign_keys = ON`. L'état initial réduit pour un lecteur de A seulement casse cette clé, et `removeStationData` refuse alors l'état initial (`station.ts:125-129`). L'historique des dépendances entrantes (`history.ts:43-48`) et le graphe du portefeuille perdent l'autre extrémité. Que montrer d'un objet de B à un lecteur de A ? C'est une question métier absente (K-3).
5. **Invités sans accès au projet.** [V] La « réunion seule » suppose la ligne `projects` de P : `items.project_id` et `meeting_details.project_id` y renvoient par clé étrangère, et le gestionnaire lit la méthode du projet. Elle suppose aussi de traiter `meeting_agenda.item_id → items` et `meeting_proposals.proposal_id → proposals`. Le **compte rendu publié** contient déjà les titres et faits des décisions et actions (`minutes.ts:83-97`), et `meetings.get` rend les objets produits et les propositions (`service.ts:368-369`). La question Q-3 ne peut donc pas être posée à part de « compte rendu publié » (8568). Enfin, la route des contenus ne sert que les lecteurs du projet (`authority.ts:655`) : l'invité recevrait `404` sur les pièces jointes (K-4).
6. **Perte d'accès.** [V] Retirer les `events` d'un projet sur un espace ouvert (8538) contredit le contrat : retrait admis dans la copie d'état initial « et nulle part ailleurs » (`types.ts:248`). Cela contredit aussi le contrôle d'intégrité du journal (`backup.auditIntegrity`, relevé `sync_station_event_ranges`). Les sauvegardes et exports déjà faits sur le poste gardent les données (K-5).
7. **Cohérence causale.** Le curseur du poste est unique et global (`pull(after)`). L'étude propose, pour un projet gagné, un état partiel « au numéro n », puis une reprise « après n pour ce projet » (8547-8549), donc des curseurs par projet. Elle ne règle ni les opérations qui touchent plusieurs portées entre le curseur du poste et n, ni l'ordre entre l'opération de droits et l'état du projet (K-6).
8. **Point hébergé sur un poste** (O). Le poste qui héberge le point détient tout l'espace, ce qui contredit R-48 (b) pour son utilisateur. L'étude écrit « `hosting.*` sans changement [H] » (8602) sans le dire (K-7).
9. **Résilience.** Aujourd'hui, chaque poste est une copie complète. Après R-48, le point devient la seule copie complète, souvent sur un poste (O), et sa sauvegarde devient vitale. L'étude rattache cette « seule copie complète » à R-46 F (8502-8503), alors que R-46 F est une limite de confidentialité, pas de durabilité (K-10).
10. **Migration des espaces d'équipe existants.** L'étude traite les réunions copiées par l'ancien état initial (8617). Elle ne traite pas les réunions créées localement depuis, jamais envoyées (journal : « module sans synchronisation déclarée », `journal.ts:65`), qui pourront entrer en collision de références (`UNIQUE (project_id, ref)`). Comme aucun espace réel n'est en équipe (R-46 E), on pourrait ne pas migrer : il suffirait de refuser la mise à niveau et de faire rejoindre de nouveau (K-11).
11. **Coût et risques.** Le chiffrage (15 à 24) ne compte pas les points 2 à 9. Les pièces jointes par C5 dépendent du reste ouvert de C5 (registre `UC42.fichiers-c5` : « présence au point avant l'envoi et le rejeu (K) ; variantes `fileRef` des méthodes des modules (non attribuées) »). Les réunions seraient le **premier** module à déclarer des `managedFiles`. Il faudrait vérifier, méthode par méthode, que chaque méthode des réunions donne le même résultat au rejeu. [H] La borne basse est intenable ; le chiffrage est à refaire après les corrections (K-9).

## Questions métier, décisions R-46 et R-48, principe sans serveur

- **Questions non tranchées** : Q-1 à Q-9 sont bien posées et restent ouvertes. Q-4 et Q-6 ajoutent une recommandation de K, ce qui est admis. Deux règles métier sont pourtant **tranchées en [P]** :
  - « invité = participant relié à un compte » (8590, choix R-42 n° 8) : participer revient à recevoir un accès, et toute personne qui écrit la réunion peut donner cet accès (K-8) ;
  - la liste de ce que voit l'invité, reprise de l'hypothèse de la coordination (8566-8570) : la décision R-48 la dit « à confirmer avec l'étude » (REP-20261004-2330-R-48), il faut donc la poser en question explicite (K-4).
- **R-46** : respectée. Enregistrements et transcriptions restent aux lecteurs (Q-1). R-46 C est réemployée au retrait. R-46 D est étendue aux invités, conformément au registre (§ R-48, « Suite »). R-46 F est rappelée, mais pour un autre sens (point 9). La promesse écrite de `CONTRACTS.md:440-441` (identifiants du partage rendus opaques) n'est pas reprise (K-13).
- **R-48** : respectée dans le principe (filtre au point, réunion chez lecteurs et invités, Q-1 posée). Exceptions : le poste qui héberge le point (K-7) et les comptes aux droits plus fins que le projet (K-2).
- **Aucune dépendance obligatoire à un serveur ou à un cloud** : respecté. Le mode équipe exige déjà un point, qu'un poste peut héberger (O), et l'espace individuel est inchangé (8586). La conséquence de durabilité (point 9) est à dire.

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| MC63-K-1 | **bloquant** | **Rejeu sur un poste partiel non conçu.** Le poste applique en rejouant la méthode (`sync/service.ts:1375`). Les opérations de droits de portée « espace » échouent sans le projet (`access/service.ts:1017`, `:831`), y compris celle qui donne l'accès. Les opérations des réunions remises à l'invité (8521-8522) lisent ou écrivent le projet (`meetings/service.ts:395-411`, `:498`, `:817-824`) et portent du contenu du projet dans leurs paramètres. L'étude ne prévoit que le retrait synthétique (8524-8528). | Dire, pour chaque portée, comment le poste applique ce qu'il reçoit. Projet entier : rejeu inchangé. Portée partielle (invité, droits qui citent un projet absent) : remise par le point des **lignes résultantes** filtrées, ou rejeu toléré sans projet, avec son effet sur la concordance. Scinder les méthodes des réunions qui écrivent des objets du projet. Ajouter les tests (opération de droits sur projet absent, `acceptProposal` vu d'un invité). Refaire le chiffrage. |
| MC63-K-2 | réserve | **Unité « lit le projet » plus étroite que le modèle de droits.** Portées `type`, `object` et règles (`decision.ts:30-62`, `:205-236`) ; `readsWithin` (`access/service.ts:548-557`) ; règle (c) du masque des dépendances (`:487-523`, MC24-K-1). Ces comptes ne reçoivent rien (régression d'UC-36), ou reçoivent tout le projet. | Définir la portée face à ces droits. Ajouter la question : « un compte qui ne lit qu'un type ou quelques objets d'un projet reçoit-il le projet entier, rien, ou ces objets seulement ? Les objets cachés par une règle dans un projet lu restent-ils copiés ? » Dire ce que devient la règle (c). |
| MC63-K-3 | réserve | **Objets entre projets.** Clé étrangère `links.to_id → items` (`core/migrations.ts:105`) avec `foreign_keys = ON` ; état initial réduit refusé par `foreign_key_check` (`station.ts:125-129`) ; dépendances entrantes dans l'historique (`history.ts:43-48`) ; graphe du portefeuille. Le cas du déplacement (8524) n'existe pas, celui des liens n'est pas traité. | Extrémité de remplacement, ou clé étrangère retirée (migration du noyau, COORD). Ajouter la question : « que voit un lecteur de A d'un objet de B dont A dépend ? ». Ajouter un lot et un responsable (COORD). |
| MC63-K-4 | **bloquant** | **« La réunion seule » ne tient pas en l'état.** Clés étrangères vers `projects`, `items` et `proposals` (`meetings/migrations.ts:12-13`, `:25`, `:60`) ; compte rendu publié qui contient décisions et actions (`minutes.ts:83-97`) ; `meetings.get` qui rend objets produits et propositions (`service.ts:368-369`) ; route des contenus réservée aux lecteurs du projet (`authority.ts:655`) ; aucune colonne projet dans `meeting_attachments`. | Préciser la ligne `projects` minimale reçue par l'invité, et demander au propriétaire s'il voit le nom du projet. Fusionner Q-3 avec « compte rendu publié ». Dire comment `meetings.get` et `preparation` sont réduits pour l'invité. Étendre la décision de la route des contenus au port d'invitation. Ajouter la colonne ou la règle de projet des pièces jointes. Poser en question explicite la liste de ce que voit l'invité (hypothèse de la coordination « à confirmer »). |
| MC63-K-5 | réserve | **Perte d'accès.** Le retrait des `events` d'un espace ouvert (8538) contredit le contrat (`types.ts:248`) et le contrôle d'intégrité du journal. Les copies déjà faites (sauvegardes, exports du poste) ne sont pas mentionnées. Le retrait est coopératif. | [P] Perte d'accès = **nouvel état initial réduit**, par le chemin `sync.join` et `restoreWithoutStationData`, en gardant les opérations non envoyées : il n'y a pas de retrait en place. Sinon, un nouveau contexte de numéros retirés, écrit au contrat. Ajouter la question : « les sauvegardes et exports déjà faits ne peuvent pas être retirés : l'acceptez-vous ? ». |
| MC63-K-6 | réserve | **Cohérence causale au gain d'accès.** Le curseur global unique (`authority.ts:612-623`) contredit la reprise « après n pour ce projet » (8547-8549). Les opérations à plusieurs portées entre le curseur du poste et n ne sont pas réglées, ni l'ordre entre l'opération de droits et l'état du projet. | Même mécanisme que K-5 (nouvel état initial réduit à chaque changement de portée), ou règle écrite du curseur avec les tests d'ordre correspondants. |
| MC63-K-7 | réserve | **Point hébergé sur le poste d'un membre** (`hosting/service.ts:2-3`) : ce poste détient tout l'espace, contrairement à R-48 (b) pour son utilisateur. L'étude écrit « sans changement [H] » (8602). | Le dire, et ajouter la question : « qui peut héberger le point : un compte qui lit tout l'espace, ou une machine dédiée ? ». Ajouter un avertissement à l'écran d'hébergement (O). |
| MC63-K-8 | réserve | **Invitation = droit donné par toute personne qui écrit la réunion.** `meetings.addParticipant` est une capacité d'écriture (`catalog.ts:235`). « Invité = participant » est tranché en [P] (8590, choix R-42 n° 8). Une permission de portée `object` sur une réunion existe déjà dans UC-36 (registre `UC36.comptes-droits`, M2R2-K-3) et n'est pas comparée. | Ajouter les questions : « qui peut inviter ? Ajouter un membre comme participant lui donne-t-il l'accès ? ». Comparer la permission dérivée avec une attribution de portée `object` existante. |
| MC63-K-9 | réserve | **Chiffrage non plausible en l'état** (8624-8643) : il ne compte ni K-1 à K-7, ni les fichiers du noyau (COORD), ni la dépendance au reste de C5 (registre `UC42.fichiers-c5`), ni le fait que les réunions seraient le premier module à déclarer des `managedFiles`. | Refaire le chiffrage après les corrections, avec ces postes et une fourchette d'incertitude. Indiquer la dépendance du lot L4 au reste de C5. |
| MC63-K-10 | réserve | **Résilience** : le point devient la seule copie complète. L'étude le rattache à tort à R-46 F (8502-8503), qui est une limite de confidentialité. | Le dire au propriétaire : sauvegarde du point (O, UC-03) devenue essentielle ; projets sans poste lecteur présents seulement au point. |
| MC63-K-11 | mineur | **Réunions locales jamais envoyées** (`journal.ts:65`, `dispatcher.ts:77`, `:211`) absentes de la migration (8603, 8617) ; risque de collision de références. | [P] Comme aucun espace réel n'est en équipe (R-46 E) : refuser la mise à niveau des espaces d'équipe d'avant le protocole 2 et faire rejoindre de nouveau, à décider par la coordination. |
| MC63-K-12 | mineur | **Inexactitudes** : compteurs de références « sans projet » (8506, 8606, 8660) contre `ref_counters.project_id NOT NULL` ; « aucun autre poste » (8481) faux pour `items.*` ; écran de réunion attribué à C (8616) contre `MeetingView.tsx`, qui est à la COORD ; lots sans fichiers du noyau (COORD) ni `backup/audit.ts`. | Corriger ces lignes et compléter la colonne « Fichiers (responsable) ». |
| MC63-K-13 | mineur | **Identifiants opaques** : `CONTRACTS.md:440-441` prévoit des identifiants du partage rendus opaques si la réplication devient partielle ; l'étude repose la question (Q-6, « non chiffré »). | Dire si la réplication partielle rend cette mesure sans objet (partages remis aux seuls lecteurs, à qui R-46 D donne la date), ou l'inscrire dans un lot. |
| MC63-K-14 | mineur | **Procédure** : contrôle des chevauchements non consigné pour `453b5b3` et `f2b515e` (pratique antérieure : fiche l. 8313 et suivantes). Étude rangée dans le journal, absente de la section « ADR proposées » (l. 564). | Consigner le contrôle à l'heure réelle ; ajouter un renvoi à ADR-K11 dans « ADR proposées ». |
| MC63-K-15 | information | Une opération sans événement n'a pas de portée définie (8517-8519). | Portée par défaut prudente (aucune remise hors du poste d'origine), écrite. |
| MC63-K-16 | information | Contrôle des chevauchements : 3 signaux `UC_PARTAGE` (UC-36, UC-37, UC-42) préexistants, sans lien avec l'étude. | Aucune. |

## Mutations

Sans objet : la livraison est de la documentation seule, sans code ni garde-fou à muter.

## Vérité du compte rendu

| Entrée du journal (fiche) | `git log --format='%h %cI'` | Verdict |
|---|---|---|
| `### 2026-10-04T19:11Z — LIV-20261004-1910-K reçu` (l. 8441) | `b371240 2026-10-04T19:11:19+00:00` | concordant |
| `### 2026-10-04T23:52Z — LIV-20261004-2355-K reçu` (l. 8443) | `453b5b3 2026-10-04T23:52:31+00:00` (fusion `62d43be` 23:52:29Z ; livraison consignée `c6f25a2` 23:51:45Z) | concordant |
| `### 2026-10-04T23:58Z — ADR-K11 …` (l. 8445) | `f2b515e 2026-10-04T23:58:06+00:00` | concordant |

- Nombres : +245 lignes annoncées par la coordination = `git diff --stat c6f25a2 f2b515e` (+2 `b371240`, +2 `453b5b3`, +241 `f2b515e`) : exact. « Fichiers : cette fiche seulement » : exact. « Vérifié à `62d43be` » : même code que `f485ab8`. « Aucun essai exécuté » : cohérent avec une étude.
- Accusé réduit à une ligne : fait. Fusion de l'assemblage : faite (`c6f25a2`, plus récent que `5b3ee88`).
- **Écart** : le contrôle des chevauchements exigé avant chaque poussée n'est pas consigné (MC63-K-14).
- Information : l'étude a été écrite en cinq à six minutes après la réception (23:52Z à 23:58Z). Cela explique la profondeur limitée de (a), (b) et (f).
- Renommage ADR-K9 → ADR-K11 justifié (ADR-K9 et ADR-K10 déjà pris, l. 1242 et 1394) et laissé à la coordination (8451-8453) : correct.

## Verdict : **non recevable** (à reprendre par K avant présentation)

Raison : les deux promesses centrales de l'étude ne tiennent pas avec le mécanisme décrit.
- « Un poste ne reçoit que ce que ses comptes lisent » ne tient pas, parce que le poste rejoue les méthodes et que l'étude ne dit pas comment un poste partiel applique ce qu'il reçoit (MC63-K-1).
- « L'invité voit la réunion seule » ne tient pas non plus : clés étrangères vers le projet, compte rendu qui contient des objets du projet, contenus réservés aux lecteurs (MC63-K-4).
- Le chiffrage repose sur ce mécanisme (MC63-K-9).
- La liste des questions au propriétaire manque d'au moins six questions métier (K-2, K-3, K-4, K-5, K-7, K-8).

Le présenter en l'état ferait décider le propriétaire sur un coût et un périmètre incomplets.

À garder tel quel : la structure (a) à (g) ; le constat §0, exact à trois détails près (K-12) ; le filtre au point ; la portée par opération calculée au rejeu ; l'état initial réduit ; Q-1 à Q-9 ; la proposition de M pour reprendre les réunions ; le respect de R-46, de R-48 et du principe sans serveur obligatoire.

À reprendre : K-1 à K-10. Les corrections K-11 à K-14 sont simples. Ensuite, une vérification ciblée indépendante avant présentation.

## Suites données par la coordination (2026-10-05)

- **Non intégré** : verdict « non recevable », deux bloquants (MC63-K-1 rejeu sur un poste partiel ; MC63-K-4 « la réunion seule » pour l'invité). La fiche de K (`f2b515e`) reste hors de l'assemblage ; l'étude n'est pas présentée au propriétaire en l'état.
- Relance LIV-20261005-0120-K : reprendre ADR-K11 sur MC63-K-1 à K-10 (bloquants et réserves), corriger K-11 à K-14, garder ce que la revue juge solide (structure (a) à (g), filtre au point, portée par opération calculée au rejeu, état initial réduit, Q-1 à Q-9, reprise des réunions par M) ; ajouter les questions métier manquantes (K-2, K-3, K-4, K-5, K-7, K-8) sans les trancher ; refaire le chiffrage avec une fourchette d'incertitude.
- Ensuite : vérification ciblée indépendante de levée, puis présentation au propriétaire seulement si l'étude est recevable. Aucun code ni migration d'ici là (R-48).
- Choix réversible de la coordination (R-42), si K le reprend : pour MC63-K-11, aucun espace réel n'étant en équipe (R-46 E), refuser la mise à niveau des espaces d'équipe antérieurs au nouveau protocole et faire rejoindre de nouveau est acceptable.
