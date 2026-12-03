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

#### Point 2 — Ce que le poste sert de Beta et de Gamma pendant la fenêtre [Résultat vérifié]

**Aucune fuite constatée** : aucune lecture de l'API de O ne rend un nom, un titre, une note, un octet ni une valeur de Beta
ou de Gamma. Deux réponses portent un signe ou un identifiant (tableau ci-dessous, lignes marquées ⚠) ; je ne les classe pas
« Fuite constatée », la coordination peut en juger autrement. Essai : `tests/integration/sd-realign-refuse.test.ts`, 12
attentes du point 2 (15 avec le point 1), toutes réussies. Les lignes de code des filtres ont été relevées par une lecture
déléguée puis **revérifiées une à une** pour celles citées ici. *(Session SD-REALIGNEMENT-REFUSE, D-274.)*

**(a) Balayage des capacités.** `access.myPermissions({ projectId })` sur Beta puis Gamma : cible nommée « (projet non
visible) » ; **0 capacité « accordée »** ; `reach` ne liste qu'Alpha. **Écart avec l'attente de la consigne** (« ni
partielle ») : 465 capacités sont « partielles » (95 « toujours permises », 116 refusées), ce qui veut dire « accordée
ailleurs seulement » ; une seule explication pour toutes : « Accordée seulement pour le projet « Alpha » (rôle
« Collaboration »). ». Aucune n'ouvre Beta. État voulu.

| Forme de cible | Appel visant Beta | Résultat | Message | Voulu |
|---|---|---|---|---|
| projet | `meetings.list`, `documents.list`, `projects.get`, `history.list({ projectId })` | refusé `FORBIDDEN` | « Opération refusée : le compte « Noor » n’a pas la permission « Lister les réunions » sur le projet « (projet non visible) » — accordée seulement sur le projet « Alpha ». Demandez-la à une personne qui gère les droits de l’espace. » (même forme pour les trois autres) | oui |
| objet | `meetings.get`, `items.get`, `documents.get` | refusé `FORBIDDEN` | « Opération refusée : « Lire une réunion » — élément introuvable, ou que le compte « Noor » ne lit pas. Demandez la lecture à une personne qui gère les droits de l’espace. » ; même phrase pour un identifiant inconnu | oui |
| entité | `history.list({ entityId })` (élément, document, réunion, projet) | **servi, liste vide** | — (une seule réponse, que l'entité existe ou non : `access/service.ts` l. 1311-1316) | oui |
| chemin de fichier | `shell.openPath`, `shell.showItemInFolder`, `documents.inspectFile` sur la copie de travail et sur la version rangée | refusé `FORBIDDEN` | « Opération refusée : « Ouvrir un fichier de l’espace » — élément introuvable, ou que le compte « Noor » ne lit pas. […] » | oui |

**(b) Lectures où le service décide seul.**

| Méthode | Résultat | Beta ou Gamma paraît-il ? | Filtre (fichier, ligne) | Voulu |
|---|---|---|---|---|
| `projects.list` (corbeille comprise) | servi : Alpha seul | non | `access/service.ts` l. 1589 | oui |
| `search.run` (« Zircon », « Beta », archives et corbeille, puis limitée à Beta) | servi : 0 résultat | non | `access/service.ts` l. 3581-3629 | oui |
| `report.latestByProject` (Beta et Gamma nommés) | servi : `[]` | non (aucun rapport au montage : mesure du signe seulement) | `reports/service.ts` l. 287 | oui |
| `resources.person` (personne « Noor ») | servi : `projects: []` | non | `resources/service.ts` l. 273 | oui |
| `people.list` | servi : « Noor » | non (table propre au poste, sans projet) | aucun filtre par projet (`people/service.ts` l. 55) | oui |
| `documents.library` | servi : modèles livrés | non | constante du code (`documents/service.ts` l. 1832) | oui |
| `timesheets.week`, `.summary`, `.reviewSettings` sur Gamma et sur Beta | refusé `NOT_FOUND` | « Projet introuvable, ou que vous ne lisez pas. » (même phrase pour un projet inconnu) | `timesheets/service.ts` l. 209 | oui ; conséquence : O ne lit plus **sa propre** saisie de Gamma |
| `sync.journal` | servi | **non** : méthode, état, message du refus ; ni titre, ni projet, ni objet | filtré par compte (`sync/service.ts` l. 4158-4172) | oui (limite écrite, catalogue l. 862-866) |
| ⚠ `sync.conflicts` | servi : 1 conflit « droit retiré pendant le travail hors ligne » | **identifiant du projet Beta et de l'élément**, sans nom, titre ni valeur | filtré par compte (`sync/service.ts` l. 3881-3884) | limite écrite (catalogue l. 879-883, « valeurs déjà présentes sur ce poste seulement ») ; seule réponse qui rend un identifiant de Beta que l'appel n'a pas fourni |
| `sync.recoveryList` ; `sync.recoveryOpen` | servi : vide ; refusé `NOT_FOUND` | non (le dossier n'est rempli que par un réalignement **effectué**) | `sync/recovery.ts` l. 610 | oui |
| `sync.operationStates` (identifiants créés par O) | servi : état « appliquée », aucun contenu | non | aucun filtre (`sync/service.ts` l. 4233-4260) | oui |
| `sync.remoteHistory` visant Beta | servi : `events: []` | non : le point filtre pour le compte du jeton | au point | oui |
| ⚠ `sync.fetchContent` (empreinte et taille du fichier joint de Beta) | servi : `{ state: 'present' }`, **sans aucune requête au point** | signe d'existence seulement, aucun octet | `sync/service.ts` l. 1616 : contenu déjà au magasin → réponse avant toute question au point | **non décidé** : le catalogue (l. 904-908) écrit « le point ne sert que si le compte du jeton lit un projet qui le désigne ». Il faut déjà connaître l'empreinte et la taille. Témoin : une empreinte inconnue est demandée au point (« Contenu absent du point (jamais déposé, ou retiré). ») |
| `meetings.listInvited` ; `meetings.getGuestCopy` ; `sync.fetchCopyAttachment` | servi : `[]` ; refusés `NOT_FOUND` | non | « Aucune copie de cette réunion n’est remise à ce poste. » (`meetings/service.ts` l. 1696-1703) | oui |
| `providers.answers` (avec et sans Beta) | servi : `[]` | mesure vide, **non probante** (aucun modèle IA appelé) | lu dans le code : `providers/answers.ts` l. 115, 133, 147 (réponse masquée si le projet n'est plus lu) | — |
| `providers.askPreview` sur Beta | refusé `FORBIDDEN` | garde du projet, avant tout assemblage | catalogue l. 717 | oui |
| `projectfile.build` (export de Beta) | refusé `FORBIDDEN` | « […] « Fabriquer le fichier d’un projet » sur l’espace — aucun rôle attribué à ce compte ne l’accorde. […] » ; aucun fichier écrit | catalogue l. 1143 | oui |
| `portfolio.overview` | refusé `FORBIDDEN` | « […] « Lire le portefeuille » sur l’espace — accordée seulement sur le projet « Alpha ». […] » | catalogue l. 486 | oui |
| `backup.create` ; `backup.listAutomatic` | refusés `FORBIDDEN` | « […] « Créer une sauvegarde de l’espace » sur l’espace — aucun rôle attribué à ce compte ne l’accorde. […] » ; aucun fichier écrit | catalogue l. 296 | oui |

- **Noms différents de la consigne** : l'export d'un projet est `projectfile.build` (aucune méthode `projects.export`).
- **Sauvegarde programmée** (lecture du code) : elle recontrôle `backup.create` pour le compte **à chaque passage**
  (`backup/schedule.ts` l. 1009 → `allowed`, l. 825-840 ; `checkAccess` l. 830) ; un refus vaut une heure, un accord n'est
  jamais gardé ; elle ne tourne que sous le compte qui l'a réglée (l. 818). Un compte administrateur de ce poste
  sauvegarderait toute la copie, Beta comprise (limite Q-16).
- **Liste complète des lectures que le balayage ne couvre pas** : le catalogue en compte 96 (« toujours permises »,
  `anyScope` ou `anyAccount`, nature « lecture »). **Mesurées par l'API** : les lignes du tableau ci-dessus,
  `access.myPermissions`, `shell.openPath`, `shell.showItemInFolder`, `documents.inspectFile`, `sync.operationState`, et 32
  lectures appelables sans cible dont la réponse est cherchée pour toute marque de Beta ou de Gamma (noms, titres, octets,
  identifiants) — aucune marque : `methods.list`, `methods.get`, `methods.archivedDrafts`, `packs.list`,
  `meetings.examples`, `documents.sources`, `documents.listTemplates`, `documents.getFolder`, `documents.checkFolder`,
  `workcal.get`, `workcal.leaves`, `extensions.origins`, `connectors.catalog`, `providers.catalog`, `providers.list`,
  `assistantSettings.dataClasses`, `recordingShares.autoRetention`, `.authorization`, `.grants`, `.list`, `.received`
  (refusées par la garde quand Beta est la cible), `sync.status`, `sync.node`, `hosting.localStatus`, `ui.getPreferences`,
  `ui.listTemplates`, `activity.seen`, `boardmodel.list`, `access.status`, `workspace.current`, `workspace.mounts`,
  `app.startup`. **Non mesurées, classées par leur motif au catalogue sans lecture du code une à une** [Point ouvert] :
  poste ou dialogue (`app.info`, `profile.get`, `profile.nameStatus`, `workspace.recent`, `.suggestDirectory`, `.open`,
  `.close`, `.cancelOpening`, `shell.choose*` ×4, `shell.notify*` ×2, `shell.get*Settings` ×3, `shell.openExternal`,
  `vault.status`, `backup.progress`, `backup.cancel`, `extensions.isolation`, `recordings.transcriptionProgress`,
  `documents.converterStatus`, `documents.oneStatus`, `imports.accessStatus`, `imports.odbStatus`,
  `providers.localEngine`, `connectors.m365Accounts`, `sync.profiles`, `sync.test`) ; définitions de l'espace sans projet
  (`packs.get`, `packs.resolveTemplates`, `packs.read`, `documents.getTemplate`, `providers.get`) ; fichier désigné par
  l'appel (`survey.readForm`, `survey.writeResponseFile`) ; `sync.recoveryExport` (dossier vide pendant la fenêtre).
- **Traitements à minuterie** (`grep -rln "setInterval\|setTimeout" src/backend/modules` : 15 fichiers ; lecture du code,
  sans essai) :

| Fichier (ligne) | Rôle | Lit ou envoie des données d'un projet sans décision du compte ? |
|---|---|---|
| `backup/archive.ts` (186, 1009) ; `sync/station.ts` (480, 503) ; `hosting/service.ts` (506) | reprises sur verrou, attente d'arrêt | non |
| `backup/schedule.ts` (1203, 1213) | **tâche périodique** : sauvegarde programmée de tout l'espace | non : `backup.create` recontrôlé à chaque passage (ci-dessus) |
| `connectors/mail-wire.ts` (140, 167, 261, 285) ; `connectors/oauth.ts` (226) ; `connectors/sources/rest.ts` (74) | délais réseau d'un connecteur lancé par un appel | non (contrôle de l'appel `connectors.*`) |
| `documents/folder.ts` (71) ; `projectfile/list.ts` (217) ; `projectfile/service.ts` (101) | délais de lecture d'un dossier | non |
| `extensions/broker.ts` (640) ; `extensions/service.ts` (1759) | délai d'un dialogue ; surveillance qui **arrête** une extension si l'espace se ferme ou si le compte change | non |
| `extensions/scheduler.ts` (32) | **tâche périodique** : extensions planifiées | non : seulement sous le compte qui a accordé la planification (`extensions/service.ts` l. 1640), par `app.call('extensions.run')`, donc contrôlé et filtré |
| `hosting/backup-schedule.ts` (30) | **tâche périodique** : sauvegarde du point lancé sur ce poste | **oui, sans décision du compte** (`hosting/service.ts` l. 586-612), mais elle archive le dossier **du point**, pas la copie du poste : sans objet pour O, qui n'héberge aucun point |
| `providers/localEngine.ts` (134) | délai maximal d'une transcription locale | non (lancée par un appel) |

- **Le cycle de synchronisation lui-même** est le seul traitement qui envoie une donnée de Beta sans décision du compte :
  `ManagedFiles.deposit` (`sync/contents.ts` l. 980-992) parcourt **toutes** les lignes gérées (`rowsOf`, l. 786-787 :
  `SELECT *` sans filtre de projet ni de droit) et propose au point le fichier joint de Beta (`HEAD` → 404, `PUT` → 403).
  Le point refuse ; il tient déjà ces octets ; rien n'est servi à O. [Fait nouveau]

**(c) Sur le disque.** Dans la base de O : les 2 projets, 3 éléments de Beta, 1 de Gamma, 1 version de document, 1 réunion,
1 saisie de temps. Dans le dossier de l'espace, trois exemplaires des 55 octets connus : `files/.contents/<empreinte>`,
`files/documents/<id>/DOC-1 Document Zircon de Beta.txt` et `…/versions/v1-DOC-1 Document Zircon de Beta.txt`. C'est le
même état que celui d'un **poste hors ligne** qui n'a pas encore tiré le retrait, à ceci près que le retrait est appliqué :
l'API refuse, les données restent au repos, lisibles par qui ouvre les fichiers (limite écrite du contrôle local, texte
d'`access.status`).

**(d) Écritures.** Après le retrait : `items.update` (« Modification refusée : le compte « Noor » ne peut pas lire cet
élément ; pour modifier, il faut voir. […] »), `items.create`, `meetings.schedule` et `timesheets.set` sont **refusées
localement** ; rien n'est mis « à envoyer ». Voulu. Avant que le poste ne tire le retrait (travail hors ligne) : l'écriture
passe localement, part au point, que le point **refuse** (`FORBIDDEN`, inscrite au journal du point, titre inchangé au
point) ; le poste la garde « refusée par le point (conservée ici, non synchronisée) », ouvre un conflit « droit retiré »,
et garde **localement** le titre refusé tant que la copie n'est pas réalignée. Voulu (C4, D-SD-9).
*(Session SD-REALIGNEMENT-REFUSE, D-274.)*

#### Point 3 — Durée, et ce que la personne voit [Résultat vérifié, sauf (d) : lecture du code]

Essai : `tests/integration/sd-realign-refuse-duree.test.ts`, 7 attentes réussies, un seul monde parcouru dans l'ordre.
**La fenêtre dure jusqu'au premier cycle demandé après la mise à jour du logiciel du poste** — pas jusqu'à la mise à jour
seule. *(Session SD-REALIGNEMENT-REFUSE, D-274.)*

**(a) Deux cycles de plus.** Chaque cycle :
- **retente** le réalignement et rend **le même bilan, mot pour mot** : « 0 opération envoyée, 0 refusée par le point, 0
  reçue et appliquée, 1 fichier joint non déposé : le compte « Noor » n’écrit pas dans ce projet au point ; aucune écriture
  en attente ne les porte (nouvel essai de dépôt à chaque synchronisation), réalignement refusé : Cette sauvegarde provient
  d’une version plus récente du logiciel (migrations inconnues). Mettez le logiciel à jour pour la restaurer. L’espace
  précédent a été rouvert., portée de la copie différente de celle que le compte lit au point : réalignement de la copie
  requis. » ;
- fait au point cinq requêtes : `GET /v1/health` 200, `HEAD /v1/contents/<empreinte>` 404, `PUT /v1/contents/<empreinte>`
  403 (le fichier joint de Beta, reproposé), `GET /v1/ops` 200, `GET /v1/snapshot?reduced=1` 200 ;
- **retélécharge la copie réduite entière** : 68 037 puis 68 133 octets ici (Alpha seul, sans fichier ; le bilan du
  réalignement réussi dit « état reçu 66,7 Ko ») ; plafond du produit : un gibioctet. Aucun contrôle de version ne précède
  le téléchargement ; aucun compteur, délai croissant ni arrêt après N refus (lecture du code) ; le point refabrique
  l'archive à chaque demande ;
- **ferme puis rouvre l'espace** : un appel de l'API fait pendant ce temps (`projects.list`, répété) est **refusé
  `WORKSPACE_NOT_OPEN` — « Aucun espace de travail n’est ouvert. »**, puis servi de nouveau (Alpha seul). Non voulu par une
  décision ;
- laisse au journal du poste une ligne `sync.syncNow` « interrompue » de plus (une par tentative).
- Le disque ne bouge pas : fichier joint de Beta toujours là, aucune préparation ni ancienne copie laissée.
- **Aucun cycle n'est automatique** (`sync.syncNow` : deux boutons de `SyncPage.tsx`, l. 242 et 354 ; aucune minuterie,
  aucun appel au démarrage). Sans clic, le retrait lui-même n'arrive pas sur le poste : la copie reste alors celle d'un
  poste hors ligne, accès **encore ouvert localement**.

**(b) Poste fermé puis rouvert, même logiciel d'avant.** `needs_realign` = `1` gardé (il est dans la base) ; le compte
choisi est retrouvé ; Beta refusé (même message) ; `projects.list` : Alpha seul ; rien ne se passe à l'ouverture ; le premier
cycle demandé rend le même bilan. Aucune sauvegarde automatique n'est écrite (aucune migration en attente).

**(c) Poste mis à jour.** À l'ouverture par le logiciel à jour : la migration passe, une sauvegarde automatique
`files/backup/auto/avant-migration-<date>.posbackup` est écrite, `needs_realign` reste `1`, la base tient encore Alpha, Beta
et Gamma, Beta reste refusé. **Le cycle suivant réaligne** (`realigned: true`, `recovered: 1`) : « […] réalignement
effectué : copie remise à l’état du point n°6 (2 projets retirés, 0 ajouté), 9 lignes d’historique propre au poste reportées,
1 conflit ou divergence de projet perdu retiré, 1 contenu du magasin non reporté (projet retiré de votre portée, ou portée
non prouvée), 1 élément de votre travail non retenu, gardé dans le dossier de récupération (accès au projet retiré ou
écriture non acceptée), 1 élément des sauvegardes automatiques du poste gardé, en 0,4 s (état reçu 66,7 Ko, copie préparée
2,2 Mo). » Beta et Gamma **disparaissent de la base** (projets, éléments, versions de document, réunion) **et du disque**
(copie de travail, version rangée, contenu du magasin) ; aucune ancienne copie à côté de l'espace ; le cycle d'après est
propre (« 0 opération envoyée, 0 refusée par le point, 0 reçue et appliquée. »). Trois restes :

| Reste | Mesure | Limite écrite ou fait nouveau |
|---|---|---|
| Sauvegarde automatique d'avant migration | **gardée** (reportée par le réalignement), 78 Ko ; **chiffrée** (en-tête `project-os/encrypted`, clé d'espace du coffre du poste ; aucun texte de Beta en clair) ; **elle contient Beta et Gamma** : l'inspection sous le compte administrateur du harnais rend 3 projets, 4 éléments, 3 fichiers. Noor ne peut ni la lister ni l'inspecter (`FORBIDDEN`) ; un administrateur de ce poste peut la restaurer. Sans coffre chiffré et sous acceptation du risque, elle serait écrite **en clair** (`backup/index.ts` l. 141-152, lecture du code) | limite écrite **Q-16** ; **fait nouveau** : c'est la mise à jour elle-même qui fabrique, juste avant le réalignement, une archive neuve des projets retirés |
| Saisies de temps de O sur Gamma | **supprimées** par le réalignement (table vide), sans copie au dossier de récupération et **sans un mot au bilan** ; la personne « Noor » de la liste est reportée ; il reste une ligne d'historique propre au poste (identifiant de Gamma, résumé fixe, ni jour, ni quantité, ni note), que `history.list` ne rend pas à Noor | règle du code (`realign.ts` l. 15 et 1088 : « lignes sans `project_id` ou des projets encore en portée ») ; **fait nouveau** pour la personne : son propre travail, jamais envoyé au point, est perdu sans avis ; il ne subsiste que dans la sauvegarde chiffrée |
| Dossier de récupération | 1 entrée : l'écriture hors ligne refusée (`items.update`, « Modifier un objet »), identifiants de Beta et de l'élément, sans nom de projet ni titre d'objet ; `sync.recoveryOpen` rend à O le titre **qu'il avait saisi**, pas le titre de l'équipe ; le conflit de la fenêtre est retiré ; le journal garde l'écriture refusée (méthode et message) | limite écrite **D-SD-9 A** (catalogue l. 139-142 et 892-895) |

**(d) L'écran (lecture du code, aucun e2e).**
- Le bilan est affiché par `src/renderer/features/sync/SyncPage.tsx` l. 267-270 : `<p className="banner banner-info"
  role="status">{last.message}</p>` — bandeau **d'information** (le cycle rend `ok: true`), texte entier, une seule phrase
  où le refus est la quatrième proposition sur cinq.
- La personne y lit bien « Mettez le logiciel à jour pour la restaurer. », mais la phrase parle de « **sauvegarde** » et de
  « **restaurer** », pas de sa copie ni d'un accès retiré ; rien ne dit que des données d'un projet retiré restent sur le
  poste, ni qu'il faudra **synchroniser de nouveau** après la mise à jour.
- Le bandeau est un état local du composant (`useState`, l. 51) : il disparaît à la navigation. Aucun écran ne lit
  `needsRealign` (ni du bilan, ni de `sync.status`, qui le rend pourtant : mesure du point 2) : après navigation ou
  redémarrage, **rien** ne rappelle que le réalignement attend.
- [Hypothèse, non vérifiée par un e2e] Pendant chaque tentative l'espace est fermé : le processus principal émet
  `workspace.changed` avec `null` (`backend-app.ts` l. 596), `App.tsx` (l. 36-39 et 80-84) remplace l'espace par l'écran
  d'accueil puis remonte un nouvel espace à la réouverture ; `SyncPage` serait donc démontée et le bilan, rendu après,
  **jamais affiché**. Si c'est le cas, la personne ne lit pas le motif du tout. À vérifier par un e2e (demande 1).
*(Session SD-REALIGNEMENT-REFUSE, D-274.)*

#### Point 4 — Les autres refus du réalignement [Lecture du code, sans essai nouveau]

Lecture déléguée (lecture seule) puis relue par cette session pour les lignes marquées ✓ ; les autres lignes sont citées
telles que relevées, non revérifiées une à une. « Passager » : la cause disparaît seule, la fenêtre dure un cycle de plus.
« Durable » : la fenêtre dure jusqu'à l'action dite. Dans tous les cas la copie précédente est gardée, `needs_realign`
reste posé et chaque clic retente, sans limite. *(Session SD-REALIGNEMENT-REFUSE, D-274.)*

Deux formes de bilan : un refus **avant** la fermeture de l'espace (téléchargement) remonte en « réalignement interrompu :
… — la copie précédente est conservée » (`sync/service.ts` l. 3331-3333 ✓) ; un refus **après** donne « réalignement
refusé : … L’espace précédent a été rouvert. » (`realign.ts` l. 1545-1559 ✓), et une erreur qui n'est pas du produit devient
« Erreur interne pendant le réalignement (…) ».

| Site | Refus (début du message) | Cause | Durée de la fenêtre | La personne lit-elle quoi faire ? |
|---|---|---|---|---|
| `backup/archive.ts` l. 791-797 ✓ (et l. 752, format de l'espace) | « Cette sauvegarde provient d’une version plus récente du logiciel […] » | point plus récent que le poste | **durable** : mise à jour du logiciel du poste, puis un cycle | oui, en mots de sauvegarde |
| `sync/service.ts` l. 1549 ✓ | « Erreur du point (HTTP n) : nouvel essai possible. » ou message du point | point en erreur, jeton refusé, état trop gros (413) | passager (charge, réseau) ; **durable** si 401/403 (nouveau jeton), 413 ou erreur de données du point (administrateur) | non pour les erreurs génériques |
| `sync/service.ts` l. 1440 → transport | point injoignable, délai de 300 s, réponse au-delà du gibioctet | réseau ou taille | passager (réseau) ; **durable** (taille : administrateur) | non vérifié |
| `sync/service.ts` l. 1551 ✓ | « Réponse du point illisible : numéro d’ordre absent. » | point ou intermédiaire anormal | **durable** (administrateur) | non |
| `sync/service.ts` l. 1553 ✓ | « Le point n’a pas servi un état réduit à la portée du compte […] » | point trop ancien | **durable** : mise à jour **du point** | non (la mise à jour du point n'est pas dite) |
| `realign.ts` l. 1438 ✓ | « réalignement non exécuté : le titulaire du jeton n’est pas confirmé — synchronisez sous le compte du jeton, puis réessayez » | jeton d'un autre compte ou non confirmé ; rien n'est téléchargé | **durable** : bon jeton ou réinscription | oui |
| `realign.ts` l. 815 ✓ | « La copie servie par le point ne peut pas être mise au niveau de ce poste […] » | l'ancienne copie porte une migration que ce logiciel ne sait pas rejouer (garde de principe, quasi inatteignable ; un poste **plus récent** que le point n'est pas refusé ici : il rejoue ses migrations sur la copie servie, essai S0-D6 (ii)) | **durable** (nouvelle version) | non |
| `realign.ts` l. 875 ✓, 919 ✓, 1120 ✓, 1144 ✓ | « État réduit reçu sans la table […] », « Portées de tables incohérentes […] », « Copie servie sans colonnes d’historique communes […] », « Table propre au poste […] sans rowid […] » | schéma servi ou déclarations des modules incohérents | **durable** (correctif du logiciel ou du point) | non |
| `realign.ts` l. 1140 ✓, 1275 ✓, 1281 ✓ | « Copie préparée incohérente : clés étrangères rompues […] », « Copie préparée hors de la portée du compte […] » | la copie servie ou le report tient une ligne ou un fichier hors portée, ou orphelin | **durable** (administrateur du point ou correctif) ; c'est l'audit qui protège : jamais une copie hors portée ouverte | non |
| `realign.ts` l. 1451-1452 | « Erreur interne pendant le réalignement (…) » | reste d'une préparation ou d'une ancienne copie impossible à retirer | passager (verrou) ; **durable** si le dossier est un point de montage (`EXDEV` : à retirer à la main) | non (habillé « Erreur interne ») |
| `realign.ts` l. 1499 ✓ | « échange interrompu : la copie précédente est conservée dans le dossier […] à côté de l’espace — remettez-la à sa place avant de le rouvrir » | les deux renommages de l'échange ont échoué | en principe passager : au démarrage suivant l'ancienne copie est **remise en place** (`recoverRealignResidues`, l. 1389-1392 ✓) et le réalignement retenté ; entre-temps elle est sur le disque **hors de l'espace** | oui |
| `realign.ts` l. 1510-1513 ✓ (réalignement **réussi**) | « La copie précédente n’a pas pu être supprimée : elle reste dans le dossier […] (elle peut contenir des données de projets retirés de votre portée) » | retrait de l'ancienne copie en échec | l'ancienne copie, avec les projets retirés, reste **à côté de l'espace** jusqu'à la prochaine ouverture de l'espace ou au prochain démarrage (l. 1383-1387 ✓) ; **indéfiniment** si `EXDEV`, jusqu'au retrait à la main | oui |
| `backup/archive.ts` l. 775-780 ✓ | « Cette sauvegarde ne contient pas N document(s) : […] Réglez d’abord le « Dossier des documents » […] » | copie servie avec des documents du dossier partagé, réglage absent sur ce poste | **durable** : régler le « Dossier des documents » | oui, en mots de restauration |
| `backup/archive.ts` l. 686 | « Espace disque insuffisant pour restaurer […] » | disque plein | **durable** : libérer de la place | oui |
| `backup/archive.ts` l. 674 | « […] nom réservé par Windows […] » | nom de fichier servi impossible sous Windows | **durable** : rien de faisable sur le poste | non |
| `backup/archive.ts` l. 786 ✓, 789 ✓, 749, 754, 772, 807, 810 | « La base de données ne correspond pas à l’espace […] », « Les migrations de la base ne correspondent pas au manifeste […] », intégrité, schéma, résumé | archive servie incohérente | **durable** si elle vient du point (administrateur) ; passager si corruption en transit | non |
| `backup/archive.ts` l. 574, 608-639, 740, 761, 769 | archive illisible, tronquée, empreintes fausses, base endommagée | transfert ou fichier temporaire abîmé | passager le plus souvent | non |
| `backup/archive.ts` l. 919-925 ; `backup/operation.ts` l. 74-81 ; annulation | dossier de préparation non vide ; « Une sauvegarde […] est déjà en cours […] » ; « Opération annulée à votre demande […] » | course, opération concurrente, annulation | passager | oui pour les deux derniers |

**Ce que le tableau montre.** Le refus « version plus récente » n'est pas le seul refus durable : une dizaine d'autres
gardent la copie des projets retirés jusqu'à une action, et pour la plupart **le message ne dit pas laquelle** (point à
mettre à jour, administrateur à prévenir, correctif à attendre). Le seul contrôle fait avant le tirage est celui du
**protocole** (`assertPointV2`, `sync/service.ts` l. 2132-2147 ✓, `/v1/health`) : ni version du logiciel ni liste de
migrations ne sont échangées à l'inscription, à la jonction ou au tirage ; le point ne sait rien des migrations d'un poste,
et l'écart n'est découvert qu'à la restauration, après le téléchargement entier. *(Session SD-REALIGNEMENT-REFUSE, D-274.)*

#### Point 5 — Propositions [P], sans code

Aucune n'est appliquée. La décision revient à la coordination. Repère commun aux cinq : pendant la fenêtre, **l'API ne sert
rien** des projets retirés (point 2) ; ce qui reste est une copie **au repos** sur le disque, le même état qu'un poste hors
ligne, que la règle écrite accepte déjà (limite du contrôle local). *(Session SD-REALIGNEMENT-REFUSE, D-274.)*

**(a) Garder l'état, avec un message d'écran clair.**
- *Coût* : petit. `src/renderer/features/sync/SyncPage.tsx` (lire `needsRealign` de `sync.status`, déjà rendu ; bandeau
  d'avertissement qui reste après navigation et redémarrage) ; `src/backend/modules/sync/realign.ts` l. 1558-1559 (phrase
  propre au cas `WORKSPACE_TOO_NEW` au lieu de la phrase de sauvegarde) ; un e2e. Aucun contrat, aucun filtre de portée.
- *Laisse ouvert* : la copie au repos jusqu'au premier cycle après la mise à jour ; le retéléchargement entier, la fermeture
  de l'espace et le dépôt refusé à chaque clic ; les trois restes du point 3 (c) ; les autres refus durables du point 4,
  dont le message ne dit pas l'action.
- *Ce que la personne verrait* : « Un accès vous a été retiré. Ce poste garde encore une copie des données concernées, que
  l'application ne vous montre plus. Mettez le logiciel à jour, puis synchronisez de nouveau : la copie sera alors retirée. »

**(b) Réduction locale au refus durable** (sur le papier seulement, aucun essai qui supprime).
- *Aide commune réemployable (CH-12)* : `reduceToScope(directory, modules, view, linkEnd)`, `sync/reduced.ts` l. 97, celle
  que le point emploie pour fabriquer l'état réduit (`authority.ts` l. 709-728), avec les aides de `sync/scopes.ts`
  (`rowVerdict`, `scopedTables`) et de `sync/station.ts` (`designatedContentsOfProjects`, `pruneObjectFileStrays`). Une
  réduction locale **doit** l'appeler, jamais réécrire le filtre.
- *Coût* : grand, et en zone sensible. `reduceToScope` suppose une copie **fermée**, dont les données propres au poste ont
  déjà été retirées ; elle exige un fournisseur `linkEnd` ; elle refuse les tables à portée `WITHOUT ROWID` ; elle ne
  traite pas le journal (`opOutOfScope`, `realign.ts` l. 317, non exporté) ni le report des tables propres au poste ni le
  dossier de récupération (`RecoveryPlanner`, interne à `realign.ts`). Il faudrait donc extraire ces morceaux de
  `realign.ts` en aides communes — un changement de `src/backend/modules/sync/**` à relire au niveau 3. [Hypothèses de
  lecture, non essayées.]
- *Travail de O non accepté* (D-SD-9 non tranchée) : sans passage par le dossier de récupération **avant** le retrait, il
  est détruit ; avec, on revient à refaire localement la moitié du réalignement. Les saisies de temps seraient perdues
  comme elles le sont aujourd'hui au réalignement (point 3 (c)).
- *Si le retrait est annulé avant la mise à jour* : les lignes retirées localement ne reviennent pas par le tirage (le
  point ne remet que l'intersection des deux portées) ; il faudrait un réalignement, lui-même refusé. La personne **n'aurait
  plus un projet auquel elle a droit**, jusqu'à la mise à jour. Aujourd'hui, dans ce cas, la copie gardée redevient
  simplement lisible. La réduction locale est irréversible ; l'état actuel ne l'est pas.
- *Laisse ouvert* : la sauvegarde automatique (Q-16), l'ancienne copie d'un échange raté (point 4), le schéma d'avant.
- *Ce que la personne verrait* : « Les données du projet retiré ont été supprimées de ce poste. » — et, si le retrait est
  annulé, un projet rendu qu'elle ne retrouve pas avant d'avoir mis à jour.

**(c) Espace fermé tant que le logiciel n'est pas à jour.**
- *Coût* : moyen. Refus à l'ouverture (`workspace.open`) quand `needs_realign` est posé avec un motif durable gardé dans la
  base ; écran d'accueil qui dit le motif ; une sortie pour l'administrateur.
- *Ce que la personne perd* : **Alpha**, qu'elle lit de plein droit ; son travail **non envoyé** (il ne part plus) ; ses
  temps ; et cela pour une cause qui souvent ne dépend pas d'elle (mise à jour distribuée par un autre, ou l'un des refus
  durables du point 4 qui demandent un administrateur). Les données restent **tout autant** sur le disque : la mesure ne
  protège rien de plus que le refus local d'aujourd'hui.
- *Ce que la personne verrait* : « Cet espace ne peut pas être ouvert avec cette version du logiciel. Mettez-le à jour. »
- Avis : la plus coûteuse pour la personne, sans gain mesuré.

**(d) Agir sur la cause : refuser avant le tirage un poste dont les migrations sont en retard.**
- *Coût* : moyen à grand, **contrat du protocole** : `/v1/health` ou l'inscription doit porter la liste des migrations
  (aujourd'hui rien n'est échangé, point 4) ; `sync/service.ts` (`assertPointV2`, l. 2132-2147) et
  `src/backend/sync-server/**`. Un seul responsable du contrat (zone SD).
- *Ce que cela change pour un poste d'avant sans aucun retrait* : aujourd'hui il synchronise sans gêne (S0-D6 (v) : tirage
  `ok: true`). Il serait **arrêté dès la mise à jour du point** : tous les postes devraient être mis à jour en même temps
  que le point, et le travail non envoyé attendrait.
- *Effet contraire à mesurer* : si le refus tombe avant **tout** tirage, le retrait d'accès **n'arrive plus** sur le poste
  d'avant, qui continue alors à **lire Beta localement** comme un poste hors ligne — pire que l'état actuel, où le retrait
  est appliqué et l'accès refusé. Un refus strict devrait donc laisser passer au moins les écritures de droits.
- *Variante étroite (d′), que je recommande à la place* : garder le tirage ; **avant de télécharger la copie réduite**,
  comparer les migrations du point (une ligne de plus dans `/v1/health`, ajout facultatif) à celles du poste, et rendre
  tout de suite « réalignement en attente : mettez le logiciel à jour » — sans téléchargement, sans fermer l'espace, sans
  ligne « interrompue » au journal. Elle ne retire pas la copie ; elle retire le coût et le trouble de chaque clic.
- *Ce que la personne verrait* : (d) « Ce poste doit être mis à jour avant de synchroniser. » ; (d′) le message de (a),
  sans que l'écran ne se ferme.

**(e) Propositions que les mesures font paraître.**
1. `sync.fetchContent` répond « présent » pour un contenu du magasin sans décision d'accès (`sync/service.ts` l. 1616 ;
   mesure du point 2 (b)) : faire précéder la réponse locale de la même décision que le point (le compte lit-il un projet
   qui désigne ce contenu ?). Coût : petit, une aide existante (`designatedContentsOfProjects`). Signe d'existence seulement.
2. Le dépôt des fichiers repropose au point, à **chaque** cycle, les contenus des projets hors de la portée du compte
   (`sync/contents.ts` l. 980-992 ; mesures des points 1 et 3 (a)) : les écarter du parcours quand le compte ne lit plus le
   projet. Coût : petit. Retire une phrase trompeuse du bilan (« 1 fichier joint non déposé […] nouvel essai de dépôt à
   chaque synchronisation ») et un envoi inutile.
3. Les saisies de temps d'un projet retiré sont supprimées par le réalignement sans avis (point 3 (c)) : au moins le dire
   au bilan ; au mieux les verser au dossier de récupération comme le reste du travail de la personne. Touche BAO-4 et
   D-SD-9 : **décision** à prendre, pas un choix technique.
4. La sauvegarde d'avant migration est écrite juste avant le réalignement qui retire les projets (point 3 (c)) : limite
   Q-16 déjà acceptée ; à redire seulement au propriétaire si le cas « mise à jour puis retrait » doit être compté.
5. Après la mise à jour, rien ne lance le cycle qui réaligne ni ne le rappelle (point 3 (b), (c), (d)) : le bandeau de (a)
   y répond ; un cycle demandé à l'ouverture quand `needs_realign` est posé serait un changement de la règle « aucun cycle
   automatique », donc une décision.

**Avis de la session [P]** : (a) + (d′) + (e) 1 et 2, qui sont de petits changements sans suppression ni contrat cassé ;
ni (b) (irréversible, ôte un projet à qui le retrait est annulé) ni (c) (prive d'Alpha sans rien protéger) ; (d) strict
seulement si le propriétaire veut imposer la mise à jour de tous les postes avec le point.

#### Demandes à la coordination

1. **e2e à faire faire** (hors de cette étude) : pendant un réalignement refusé, l'écran revient-il à l'accueil et le
   bilan est-il perdu (hypothèse du point 3 (d)) ? Si oui, la personne ne lit aujourd'hui aucun motif.
2. Juger si `sync.conflicts` (identifiants de Beta, limite écrite) et `sync.fetchContent` (signe d'existence, non décidé)
   doivent être inscrits comme écarts.
3. Dire à BAO-4 et à D-SD-9 la perte sans avis des saisies de temps d'un projet retiré.
4. Trois lignes de la consigne à corriger (début du journal).
5. Lecture non faite une à une des 40 lectures « poste ou définitions » non mesurées (point 2 (b)).

#### Fin de l'étude (2026-12-02)

- **Cas d'usage couverts** : ceux de la consigne (le 42, qui reste « non vérifié », et le 8). **Aucun code produit changé** : ni `src/`, ni migration, ni contrat, ni
  essai existant, ni registre, ni `.github/`.
- **Fichiers** : `tests/integration/sd-realign-refuse-monde.ts`, `tests/integration/sd-realign-refuse.test.ts` (15 essais),
  `tests/integration/sd-realign-refuse-duree.test.ts` (7 essais), ce journal.
- **Commandes exécutées et sorties** (un vitest à la fois, aucune exécution GitHub) :
  - `npx vitest run tests/integration/sd-realign-refuse.test.ts tests/integration/sd-realign-refuse-duree.test.ts` →
    « Test Files 2 passed (2) — Tests 22 passed (22) » ;
  - `npx vitest run tests/integration/sync-realign.test.ts` → « Tests 17 passed (17) » ;
  - `npx vitest run tests/integration/equipe-droits-s0d6-realignement.test.ts` (inchangé) → « Tests 5 passed (5) » ;
  - `npm run typecheck` → aucune erreur ; `npm run lint:boundaries` → « Frontières d’architecture : conformes. » ;
  - `node scripts/controle/check-overlaps.mjs --statique --chantier SD-REALIGNEMENT-REFUSE`, au début et à la fin →
    « Verdict : aucun chevauchement trouvé » (0 bloquant, 0 à examiner).
- **Limites** : postes simulés sous Linux, point réel en boucle locale ; le montage ne reproduit pas un vrai écart de
  version des droits ; l'écran n'est que lu ; les réponses de l'assistant et la météo des projets sont mesurées vides ; le
  tableau du point 4 et celui des minuteries viennent d'une lecture du code, relue en partie seulement (lignes ✓) ; `npm run
  verify` et les e2e n'ont pas été lancés (étude sans code produit, rejeu fixé par la consigne).
  *(Session SD-REALIGNEMENT-REFUSE, D-274.)*

### 2026-12-03 — moment C et intégration (coordination)

- **Relecture indépendante du moment C** (niveau 3, Fable 5.2) : « **à reprendre** » sur un seul point, le reste exact et dans le
  périmètre (mesures des points 3 et 4 rejouées ou recontrôlées ; balayage de la relecture : 560 méthodes du catalogue, ~20
  variantes chacune, aucune marque du projet retiré dans une réponse ni un message, sauf les identifiants de `sync.conflicts`).
  La reprise est faite par la coordination dans cette note et par le correctif **SD-CONTENUS-EMPREINTE** (CH-299), plutôt que par
  une relance de l'étude. Intégrée dans `claude/orch-sauvegarde`. *(Orchestrateur, moment C, D-274.)*
- **Fuite constatée (relecture, mesurée)** : `cardfile.add` et `meetings.addAttachment` en forme `fileRef`, appelées au premier
  niveau par Noor sur un objet ou une réunion d'**Alpha** avec l'empreinte et la taille du fichier joint de **Beta** : servies,
  fichier posé avec les octets de Beta (55 octets, « SDRR-OCTETS… »), puis déposé au point sous Alpha au cycle suivant (`PUT` →
  200). Cause : `cardfiles/service.ts` l. 213-218 et `meetings/service.ts` l. 903-905 lisent le magasin local par empreinte sans
  décision d'accès. Les phrases du journal « **Aucune fuite constatée** », « l'API ne sert rien » (point 5), et « signe
  d'existence seulement » pour `sync.fetchContent` et la proposition (e) 1 sont **remplacées** par ce constat. Correctif :
  SD-CONTENUS-EMPREINTE, lancé à part, prioritaire. *(Orchestrateur, moment C, D-274.)*
- **Compléments de la relecture** : `providers.answers` rend, pour une réponse masquée de Beta, l'identifiant du projet (contenu
  jamais rendu) — même classe que `sync.conflicts`, limite écrite ; `report.latestByProject` mesuré avec un rapport de Beta et de
  Gamma : rien de Beta servi ; le motif du refus de réalignement n'est **jamais affiché** (lecture du code : `realign.ts` l. 1447
  ferme l'espace, `SyncPage` est démontée et perd son bilan ; vaut aussi pour un réalignement réussi) — à prouver par un e2e.
  *(Orchestrateur, moment C, D-274.)*
- **Propositions, décisions de la coordination** (au plus prudent, réversibles) : **(e) 1 élargie** → SD-CONTENUS-EMPREINTE
  (ne se voit pas ; correctif de sécurité à dire au propriétaire) ; **(a)** message clair et bandeau qui lit `needsRealign`, étendu
  aux autres refus durables du point 4, avec l'e2e du motif perdu, **(d′)** version du logiciel exposée par le point pour le
  message, et **(e) 2** (dépôt reproposé écarté pour un projet que le compte ne lit plus) : retenues, **à faire dans une tranche
  ultérieure de SD** (non lancée ; le texte du bandeau sera montré au propriétaire) ; **(b)**, **(c)** et **(d)** strict :
  écartées (irréversible, prive d'Alpha sans rien protéger, empêche le retrait d'arriver). **(e) 3** (les saisies de temps d'un
  projet retiré, propres au poste, supprimées par le réalignement sans avis) : **question au propriétaire**. **(e) 4** (sauvegarde
  d'avant migration qui contient encore le projet retiré) : limite Q-16, redite au propriétaire. **(e) 5** : couverte par (a).
  *(Orchestrateur, moment C, D-274.)*
