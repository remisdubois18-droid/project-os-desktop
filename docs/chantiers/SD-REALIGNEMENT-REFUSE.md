# SD-REALIGNEMENT-REFUSE — Un poste dont le réalignement est refusé « version plus récente » garde la copie d'un projet retiré : que sert-il, combien de temps, que faire ?

- Chantier inscrit le 2026-12-02 par la coordination (D-274 ; constat de l'étude S0-D6 d'EQUIPE-DROITS, point (v)) ; consigne
  ci-dessous, relue au moment A ; passage CH-298 au registre. *(Orchestrateur, moment A, D-274.)*

## Étude SD-REALIGNEMENT-REFUSE, lancement (moment A, ORCH)

- Relecture indépendante du moment A (niveau 3, Fable 5.2) : « prête avec corrections » ; quatorze corrections reprises
  ci-dessous (lignes exactes, absence de cycle automatique, sauvegarde automatique d'avant migration, temps propres au poste,
  balayage par `access.myPermissions`, lectures où le service décide seul, propositions (b) à (e), règle en cas de fuite). *(Orchestrateur, moment A, D-274.)*

> **Constat de départ (tête `892da5090`, branche `claude/orch-sauvegarde` ; lecture seule)** [Constat vérifié] : l'essai
> `tests/integration/equipe-droits-s0d6-realignement.test.ts` l. 183-206 (S0-D6, (v)) monte un poste d'origine **d'avant** (sans
> la migration témoin `s0d6.0002_reglage`) joint à un point d'avant, puis le point est **mis à jour** (redémarré avec la migration,
> même port). Le tirage continue (`ok: true`). Au retrait d'un accès (`access.unassign` de l'attribution sur Beta), le retrait est
> tiré et appliqué, mais le réalignement est refusé : « réalignement refusé : Cette sauvegarde provient d'une version plus
> récente du logiciel (migrations inconnues). Mettez le logiciel à jour pour la restaurer. L'espace précédent a été rouvert. »
> (`src/backend/modules/sync/realign.ts` l. 1545-1559 ; refus de la restauration de la copie servie,
> `src/backend/modules/backup/archive.ts` l. 791-797). `needs_realign` reste à `1`, et la table `projects` du poste tient
> encore **Alpha et Beta** (l. 205). Chaque cycle retente le réalignement (`src/backend/modules/sync/service.ts` l. 3321-3334) ;
> il n'existe aucun cycle automatique (`sync.syncNow` n'est appelé que par le bouton de `src/renderer/features/sync/SyncPage.tsx`,
> l. 242 et 354). Chaque tentative télécharge la copie réduite entière (`realign.ts` l. 1440 ; plafond d'un gibioctet,
> `service.ts` l. 4334) et ferme l'espace (`realign.ts` l. 1447) avant le refus, puis le rouvre.
> Aucun écran ne lit `needsRealign` (`grep -rn needsRealign src/renderer` : vide) ; la personne ne voit que le message du bilan de
> synchronisation. Règle écrite : entre le changement de portée et le réalignement, le point ne remet que l'intersection des deux
> portées (K, `docs/chantiers/K-collaboration.md` § A.6, l. 9370-9373, marqué [P] ; codée au point : `src/backend/sync-server/authority.ts` l. 165 et 1380) ; un réalignement refusé garde la copie (« la copie
> précédente est conservée », essais `sync-realign.test.ts` l. 430 et 462). D'ordinaire cette fenêtre dure le temps d'un cycle ;
> ici, **jusqu'à la mise à jour du logiciel du poste**. *(Orchestrateur, moment A, D-274.)*

- **⚠️ Niveau 3 : Fable 5.2, effort moyen.** Raison : accès aux données d'un projet retiré (une lecture servie à qui n'a plus
  l'accès serait une fuite). Branche `claude/sd-realignement-refuse`, partie de `892da5090` ou plus récente (branche
  `claude/orch-sauvegarde`). **UC** : UC-42 (reste « non vérifié »), UC-08. **Étude** : aucun code produit n'est changé.
  Passage **CH-298**. *(Orchestrateur, moment A, D-274.)*
- **Au début et à la fin** : `node scripts/controle/check-overlaps.mjs --statique --chantier SD-REALIGNEMENT-REFUSE`. Sessions en
  cours à ne pas toucher : EQUIPE-DROITS S2c-2b (`src/core/access/profiles.ts`) et S3a-1b (`src/backend/modules/access/**`,
  `src/core/access/{sharing,decision,delegation}.ts`, migrations d'`access`) ; fichiers disjoints des tiens. Relever sur la tête
  chaque ligne citée ici et écrire au journal celles qui ont bougé. *(Orchestrateur, moment A, D-274.)*

## Fichiers attribués

- `tests/integration/sd-realign-refuse*` (nouveaux)
- `docs/chantiers/SD-REALIGNEMENT-REFUSE.md` (sous « Journal de SD-REALIGNEMENT-REFUSE » seulement)

## Attendu de l'étude

**Attendu**, un commit par point *(Orchestrateur, moment A, D-274.)*

1. **Montage** : un nouvel essai `tests/integration/sd-realign-refuse.test.ts`, avec ses aides **copiées** dans
   `tests/integration/sd-realign-refuse-monde.ts` (nouveau) depuis `tests/integration/equipe-droits-s0d6-monde.ts` (module témoin,
   poste et point d'avant, point redémarré à jour) : jamais importées de ce fichier, que EQUIPE-DROITS tient et peut changer.
   Reproduire l'état du constat (poste O d'avant, point à jour, accès à Beta retiré, réalignement refusé). O est le compte de
   Noor (rôle « Collaboration », attribué par projet). Le projet Beta porte au moins : un élément, un document avec un fichier
   joint (octets connus) et une réunion, créés par O et **synchronisés au point avant** le redémarrage du point et le retrait ;
   plus une saisie de temps de O. La saisie de temps exige une méthode dont un type porte une charge, ce que `builtin.simple`
   n'a pas : la copie des aides crée Beta avec la méthode importée par `methods.importDefinition({ definition:
   pilotageSimpleMethod() })` (modèle : `tests/integration/bao4-temps.test.ts` l. 36) si elle porte aussi un document et une
   réunion ; sinon elle garde Beta en `builtin.simple` et ajoute un second projet retiré, « Gamma », créé avec cette méthode,
   pour les temps seuls. Les temps sont des tables propres au poste, jamais envoyées au point
   (`src/backend/modules/timesheets/index.ts` l. 75) : les mesurer à part, comme donnée propre au poste. Si une de ces données
   ne se prête pas au montage, le dire avec la raison et continuer avec les autres.
2. **Ce que le poste sert de Beta pendant la fenêtre** (le compte de O n'a plus l'accès). Pour chaque mesure : servi ou refusé,
   le message exact, et si l'état est voulu. Les mesures **passent** et décrivent l'état réel (pas `it.fails`).
   - (a) **Balayage des capacités** : un appel `access.myPermissions({ projectId: beta })` par O (toujours permis ; il rend la
     décision de chaque capacité du catalogue pour le compte courant sur Beta). Attendu : aucune capacité « accordée » ni
     « partielle », hors les capacités « toujours permises ». Ne monte pas `decide` ni un `AccessState` à la main (types que
     S3a-1a et S3a-1b changent). Puis un appel réel de l'API de O par forme de cible, visant Beta : projet (`meetings.list`),
     objet (`meetings.get`), entité (`history.list` avec `entityId`), chemin de fichier (`shell.openPath` sur le fichier joint) ;
     pour chacun, refusé ou servi et le message. Le balayage ne couvre pas les capacités dont le service décide seul : dresser
     leur liste depuis `src/core/access/catalog.ts` (toutes les lectures « toujours permises », `anyScope` et `anyAccount`) et
     dire pour chacune si elle est mesurée en (b) ou seulement lue dans le code (fichier et ligne du filtre).
   - (b) **Lectures où le service décide seul**, par l'API de O ; pour chacune, Beta paraît-il (nom, titres, octets) ?
     `projects.list` ; `search.run` ; `report.latestByProject` ; `resources.person` ; `people.list` ; `documents.library` ;
     `timesheets.week`, `timesheets.summary` et `timesheets.reviewSettings` sur Beta ; `sync.journal` et `sync.conflicts`
     (filtrés par compte, pas par projet : `sync/service.ts` l. 4158-4172 et 3881-3884) ; `sync.recoveryList` ;
     `sync.remoteHistory` et `sync.fetchContent` visant Beta ; `meetings.listInvited` et `meetings.getGuestCopy` ;
     `providers.answers` ; `documents.inspectFile` sur le fichier joint. Export d'un projet et `portfolio.overview` : dire le
     refus de la garde et son message. Sauvegarde : `backup.create` est d'administration, O sera refusé ; le dire, et lire dans
     le code si la sauvegarde programmée recontrôle le droit (`backup/schedule.ts` l. 830). Assistant : `providers.askPreview`
     sur Beta seulement (aucun modèle IA appelé). Traitements à minuterie (`grep -rln "setInterval\|setTimeout"
     src/backend/modules`) : pour chacun, par lecture du code, lit-il ou envoie-t-il des données d'un projet sans décision du
     compte ? Un tableau, sans essai. Si le nom exact ou les paramètres d'une méthode citée diffèrent, prendre la méthode du
     catalogue qui fait cette lecture et le dire.
   - (c) **Sur le disque** : les lignes de Beta dans la base et le fichier joint dans le dossier de l'espace (chemin, octets) :
     présents ou non. C'est le même état que celui d'un poste hors ligne ; le dire.
   - (d) **Écritures** : une écriture de O sur Beta (par exemple un titre d'élément) est-elle refusée localement ? Si une
     écriture passe, part-elle au point, et que fait le point (refus « hors portée », écriture gardée « refusée ») ?
3. **Durée et ce que la personne voit** :
   - (a) deux cycles de plus : chaque cycle retente-t-il le réalignement, retélécharge-t-il la copie servie entière (taille
     mesurée), ferme-t-il puis rouvre-t-il l'espace (`realign.ts` l. 1447 ; que devient un appel de l'API fait pendant ce
     temps ?), et le message est-il le même ? Dire aussi qu'aucun cycle n'est automatique : sans clic, le retrait lui-même
     n'arrive pas ;
   - (b) le poste fermé puis rouvert (même logiciel d'avant) : `needs_realign` gardé, Beta toujours refusé, message au premier
     cycle ;
   - (c) le poste **mis à jour** (rouvert avec la migration) : le cycle suivant réaligne ; Beta disparaît-il de la base **et** du
     disque (fichier joint) ? Trois restes à mesurer : la sauvegarde automatique d'avant migration écrite à l'ouverture dans
     `files/backup/auto/` (`backup/index.ts` l. 165-180), reportée par le réalignement (`realign.ts` l. 734-746, limite Q-16) :
     contient-elle Beta, chiffrée ou non ; les saisies de temps de Beta (tables propres au poste) ; le dossier de récupération
     (travail de O non accepté sur Beta, `sync.recoveryList`). Dire pour chacun si c'est une limite déjà écrite (Q-16, D-SD-9)
     ou un fait nouveau.
   - (d) l'écran : où le bilan de synchronisation est affiché (fichier et ligne du renderer, lecture du code), et si la personne
     y lit qu'elle doit mettre le logiciel à jour. Point de départ : `src/renderer/features/sync/SyncPage.tsx` l. 269. Aucun e2e :
     lecture du code seulement.
4. **Les autres refus du réalignement** (lecture de `realign.ts` : l. 815, 875, 919, 1120, 1140, 1144, 1275, 1281, 1438,
   1499, 1510-1513 ; `sync/service.ts` l. 1557, 1558, 1560 et 3331-3333 ; les autres refus de `backup.restore` dans
   `backup/archive.ts`, dont l. 786 et 789) : pour chacun, la fenêtre dure-t-elle un cycle (refus passager) ou jusqu'à une action de la
   personne ou d'un administrateur (refus durable) ? Un tableau suffit, sans essai nouveau pour les refus passagers.
5. **Propositions [P]**, au journal, sans code. Pour chacune : ce qu'elle coûte (fichiers touchés, aide commune réemployée — CH-12 :
   jamais une seconde implémentation du filtre de portée du réalignement), ce qu'elle laisse ouvert, et **ce que la personne
   verrait** :
   - (a) garder l'état (données au repos, accès refusé localement), avec un message d'écran clair « mettez le logiciel à jour » ;
   - (b) réduction locale au refus durable : retirer de la copie les lignes et fichiers des projets hors de la portée courante,
     sans copie servie, avec le schéma d'avant. **Sur le papier seulement, aucun essai qui supprime** : dire ce que devient le
     travail de O non accepté sur ces projets (D-SD-9 non tranchée), comment elle évite une seconde implémentation du filtre de
     portée (CH-12), et ce qui se passe si le retrait est annulé avant la mise à jour ;
   - (c) espace fermé tant que le logiciel n'est pas à jour (ouverture refusée avec le motif) ; dire ce que la personne perd
     (Alpha, son travail non envoyé) ;
   - (d) agir sur la cause : le point à jour, ou le poste, refuse la synchronisation d'un poste dont les migrations sont en
     retard, avec le motif « mettez le logiciel à jour », avant tout tirage ; dire ce que cela change pour un poste d'avant qui
     n'a subi aucun retrait ;
   - (e) une autre seulement si une mesure la fait paraître, avec cette mesure.
   La décision revient à la coordination (choix technique au plus prudent, dit au propriétaire s'il se voit).

**Si une mesure montre une donnée de Beta servie à O par l'API** (hors les limites déjà écrites : journal de ses propres
écritures, dossier de récupération, Q-16) : écrire l'attente qui passe, l'inscrire en tête du journal sous « Fuite constatée »
avec la méthode, le fichier et la ligne, et le dire en première ligne du rapport final. Ne rien corriger. *(Orchestrateur, moment A, D-274.)*

**Essais** : nouveaux seulement (`tests/integration/sd-realign-refuse*`) ; chaque mesure est une attente qui passe, avec un
commentaire qui dit si l'état est voulu. **Fichiers** : ces essais, cette fiche (sous « ### Journal de SD-REALIGNEMENT-REFUSE »
seulement). **Lecture seule** : tout le reste, dont `src/backend/modules/sync/**`, `src/backend/modules/backup/**`, `src/core/access/**`,
`docs/chantiers/K-collaboration.md`, `docs/chantiers/EQUIPE-DROITS.md`. **Jamais** : un fichier de `src/`, une migration, un contrat,
un essai existant, le registre, `.github/`. *(Orchestrateur, moment A, D-274.)*

**Rejeu** : le nouvel essai ; `tests/integration/sync-realign.test.ts` ; `tests/integration/equipe-droits-s0d6-realignement.test.ts`
(inchangé, il doit rester vert) ; un vitest à la fois (d'autres sessions peuvent tourner) ; `npm run typecheck` ;
`npm run lint:boundaries` ; le contrôle des chevauchements au début et à la fin. Aucune exécution GitHub. *(Orchestrateur, moment A, D-274.)*

**Limite à écrire** : le montage témoin ne reproduit pas un vrai écart de version des droits (un poste d'avant décide avec
les rôles d'avant). *(Orchestrateur, moment A, D-274.)*

**Rapport final** : UC, fichiers, montage, chaque mesure (servi ou refusé, message, voulu ou non), durée, tableau des refus,
propositions et coût, commandes et sorties réelles, limites, demandes. Pousser la branche. *(Orchestrateur, moment A, D-274.)*

### Journal de SD-REALIGNEMENT-REFUSE


- **Début (2026-12-02)** — contrôle des chevauchements : `node scripts/controle/check-overlaps.mjs --statique --chantier
  SD-REALIGNEMENT-REFUSE` → « **Verdict : aucun chevauchement trouvé** » (0 bloquant, 0 à examiner). Fichiers écrits par cette
  session : `tests/integration/sd-realign-refuse*` et ce journal, rien d'autre. *(Session SD-REALIGNEMENT-REFUSE, D-274.)*
- **Lignes de la consigne relevées sur la tête `e36436bbf`** [Résultat vérifié] : toutes exactes, sauf trois.
  (1) `sync/service.ts` « l. 1557, 1558, 1560 » : les trois refus de `fetchReducedSnapshot` sont aux l. **1549, 1551 et 1553**
  (code du point différent de 200 ; numéro d'ordre absent ; état non réduit) ; les l. 1557-1560 sont le commentaire de
  `remoteHistory`. (2) `bao4-temps.test.ts` « l. 36 » : l'import de la méthode d'exemple est à la l. **37**. (3)
  `authority.ts` l. 165 et 1380 sont les deux commentaires qui décrivent l'intersection, pas le code qui la calcule (lecture
  seule, non approfondie ici). *(Session SD-REALIGNEMENT-REFUSE, D-274.)*

#### Point 1 — Montage [Résultat vérifié]

- **Fichiers** : `tests/integration/sd-realign-refuse-monde.ts` (aides **copiées** de `equipe-droits-s0d6-monde.ts`, jamais
  importées ; module témoin renommé `sdrr`, table `sdrr_roles`, migration `sdrr.0002_reglage`) et
  `tests/integration/sd-realign-refuse.test.ts` (3 attentes du point 1). Trois écarts voulus avec la copie d'origine : un
  coffre et un dossier de réglages **par poste**, pour rouvrir O avec son jeton (point 3) ; un relevé des réponses du point
  (méthode, adresse, code, octets), en écoute seule ; un troisième projet.
- **Méthode de Beta** : `pilotageSimpleMethod()` part de la base figée `simpleMethod_1_3_0`, sans type « Document ». Seconde
  branche de la consigne prise : **Beta** reste en `builtin.simple` (élément `action`, document `document` avec fichier joint
  de 55 octets connus, réunion) et **Gamma**, second projet retiré, créé avec la méthode d'exemple, porte un élément à charge
  et la saisie de temps de O (2 j, une note). Toutes les données demandées se prêtent au montage.
- **Personne de Noor** : la saisie de ses propres temps exige une personne de la liste rattachée au compte ; O l'ajoute
  lui-même (`people.add`, table propre au poste, rattachement automatique par le nom).
- **État reproduit** : O (logiciel d'avant, compte de Noor) crée et synchronise ses quatre écritures (« 4 opérations envoyées,
  […] 1 fichier joint déposé au point ») ; le point est redémarré à jour ; Camille retire les attributions de Noor sur Beta et
  Gamma ; O modifie hors ligne le titre de son élément de Beta, puis synchronise. Bilan du cycle, mot pour mot :
  « 0 opération envoyée, 1 refusée par le point, 2 reçues et appliquées, 1 fichier joint non déposé : le compte « Noor »
  n’écrit pas dans ce projet au point ; aucune écriture en attente ne les porte (nouvel essai de dépôt à chaque
  synchronisation), réalignement refusé : Cette sauvegarde provient d’une version plus récente du logiciel (migrations
  inconnues). Mettez le logiciel à jour pour la restaurer. L’espace précédent a été rouvert., portée de la copie différente
  de celle que le compte lit au point : réalignement de la copie requis. » `needs_realign` = `1` ; la table `projects` de O
  tient Alpha, Beta et Gamma ; il ne reste à Noor qu'une attribution (Alpha) sur le poste.
- **Fait nouveau du montage** : pendant la fenêtre, le poste tente à chaque cycle de **redéposer au point le fichier joint de
  Beta** (il ne le voit plus au point : `HEAD /v1/contents/<empreinte>?projectId=<Beta>` → 404, puis `PUT` → 403). Rien n'est
  servi à O ; le point tient déjà ces octets ; mais chaque cycle les renvoie et le bilan le dit à la personne en nommant le
  refus (détail au point 3 (a)).
- **Limite écrite** : le montage ne reproduit pas un vrai écart de version des droits (un poste d'avant décide avec les rôles
  d'avant) ; les deux logiciels ne diffèrent que par la migration témoin.
- **Commande** : `npx vitest run tests/integration/sd-realign-refuse.test.ts` → 1 fichier, 3 essais réussis.
  *(Session SD-REALIGNEMENT-REFUSE, D-274.)*
