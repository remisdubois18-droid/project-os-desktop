# ETUDE-D278-HEURES — Retrait d'accès : les heures faites restent dans le projet, le reste à faire passe à qui reprend les fonctions

- Chantier inscrit le 2026-12-04 par la coordination, pour la **décision du propriétaire D-278** (2026-12-03) ; étude, aucun code
  produit ; consigne relue au moment A ; passage CH-305. *(Orchestrateur, moment A, D-280.)*

## Lancement (moment A, ORCH)

> **Constat de départ** [Constat vérifié] : les temps sont des **tables propres au poste**, jamais envoyées au point
> (`src/backend/modules/timesheets/index.ts` l. 75 : `stationTables`, `uncapturedMethods: ['timesheets.*']`). Au retrait d'un accès, le
> réalignement de la copie supprime sans avis les saisies du projet retiré (étude SD-REALIGNEMENT-REFUSE, point 3 (c), mesuré). D-278 :
> « les heures que paul a fait doivent être inscrite dans le projet et les heures par conter qu'il devait faire doivent être
> réatribuer à une personne qui reprend les fonctions de paul ». Lecture de la coordination (`docs/DECISIONS.md`, D-278) : heures
> **faites** gardées dans le projet, à son nom, lisibles par qui lit les temps du projet ; heures **prévues** (parts d'affectation,
> reste à faire, charge prévue) passées à la personne qui reprend ses fonctions, choisie par qui retire l'accès (ou plus tard) ; rien
> d'un projet retiré ne reste lisible par Paul. *(Orchestrateur, moment A, D-280.)*

- **⚠️ Niveau 3 : Fable 5.2, effort moyen.** Raison : données d'une personne, droits et synchronisation. Branche
  `claude/etude-d278-heures`, partie de `claude/orch-sauvegarde`. **UC** : UC-18 (temps passés), UC-08, UC-42. Passage **CH-305**.
  **Étude** : aucun fichier de `src/` n'est changé. *(Orchestrateur, moment A, D-280.)*

## Fichiers attribués

- `tests/integration/etude-d278-*` (nouveaux, mesures de l'état actuel)
- `docs/chantiers/ETUDE-D278-HEURES.md` (sous « Journal de ETUDE-D278-HEURES » seulement)

## Attendu

**Attendu**, un commit par point *(Orchestrateur, moment A, D-280.)*

1. **Où vivent aujourd'hui les heures** (lecture du code, fichier et ligne ; mesures par essais qui passent et décrivent l'état) :
   saisies (`timesheets_*`), visas et refus, reste à faire, réestimations, parts d'affectation et charge prévue (`resources`), totaux
   « réalisé » du budget et de la valeur acquise (BAO-24, coût des personnes) ; pour chacune : propre au poste ou répliquée ; qui la
   lit en équipe (un chef de projet voit-il les heures des autres, et comment, si elles ne quittent pas le poste de chacun ?) ; ce que
   devient chacune au retrait d'un accès et au réalignement ; ce que devient le **reste à faire** d'une personne retirée (BAO-4 D4,
   fusion de personnes ; BAO-5 « part d'une personne retirée »).
2. **Écarts avec D-278**, cas par cas (heures faites ; heures prévues ; visas ; reste à faire ; coût valorisé ; poste partagé par
   deux comptes ; personne qui retrouve l'accès plus tard) : « déjà conforme », « contraire », « sans objet aujourd'hui ».
3. **Propositions [P]** pour rendre la décision vraie, avec pour chacune le coût (modules, contrats, migrations, synchronisation),
   ce que la personne verrait, et ce qui reste ouvert. Au moins : (a) les heures **faites** quittent le poste vers le projet avant le
   retrait (réplication des saisies, ou d'un résumé par personne et par période, vers le point et les lecteurs des temps du projet ;
   dire la portée et qui lit) ; (b) un geste « Réattribuer le reste à faire » au retrait d'un accès ou depuis la page des ressources
   (choix de la personne qui reprend, aperçu, une seule écriture, réversible) ; (c) au minimum, jamais de suppression sans avis : le
   réalignement range les saisies retirées dans le dossier de récupération et le bilan le dit (petit, transitoire). Dire l'ordre
   recommandé et les tranches.
4. **Questions au propriétaire**, s'il en reste après l'étude, rédigées avec un exemple (prénoms : Paul, Marc, Sophie ; projet
   Alpha), deux à quatre options, une recommandée ; aucune posée par la session elle-même.

**Essais** : nouveaux seulement, attentes qui passent et décrivent l'état réel, commentaire « voulu » ou « contraire à D-278 ».
**Lecture seule** : tout `src/`, les fiches BAO-4, BAO-5, BAO-24, SD-REALIGNEMENT-REFUSE, EQUIPE-DROITS. **Jamais** : un fichier de
`src/`, une migration, un contrat, un essai existant, le registre, `.github/`. **Rejeu** : les nouveaux essais ; `npm run typecheck` ;
contrôle des chevauchements au début et à la fin ; un vitest à la fois. **Rapport** : UC, fichiers, état mesuré, écarts, propositions
et coût, questions au propriétaire, commandes et sorties réelles, limites. *(Orchestrateur, moment A, D-280.)*

### Journal de ETUDE-D278-HEURES


- 2026-12-04 — **Lancement** à 22:49Z (`session_01FeHsbmWjYfZ477KWhyBSvK`, base `c08da9a7e`, niveau 3, Fable 5.2), après la fin de « tout le reste » (D-281). *(Orchestrateur, D-281.)*

- 2026-12-04 — **Point 1 rendu : où vivent aujourd'hui les heures** (session de l'étude ; aucun fichier de `src/` changé).
  Contrôle des chevauchements au début : `node scripts/controle/check-overlaps.mjs --statique --chantier ETUDE-D278-HEURES` →
  « aucun chevauchement trouvé » (0 bloquant, 0 à examiner). Mesures : `tests/integration/etude-d278-etat.test.ts` (8 essais) sur
  le montage `tests/integration/etude-d278-monde.ts` (point réel en boucle locale, postes simulés ; Marc administrateur sur le
  poste A, Paul sur le poste P, Sophie ; projets Alpha et Beta, méthode d'exemple à charge). Statut de la preuve : « intégré
  (Linux), postes simulés » ; aucun parcours d'écran.

  **1.1 Constats vérifiés — lecture du code (fichier et ligne)**

  | Donnée | Table | Propre au poste ou répliquée | Référence |
  |---|---|---|---|
  | Saisies (élément, personne, jour, quantité, note) | `timesheets_entries` | propre au poste | `src/backend/modules/timesheets/index.ts` l. 27 et 75 ; `migrations.ts` l. 16-26, 51 |
  | Reste à faire réestimé (**par élément**, jamais par personne) | `timesheets_remaining` | propre au poste | idem ; `migrations.ts` l. 31-38 |
  | Réglage du visa, visas et refus | `timesheets_review_settings`, `timesheets_visas` | propres au poste | idem ; `migrations.ts` l. 62-84 |
  | Parts d'affectation, taux | `resources_assignments`, `resources_rates` | propres au poste | `src/backend/modules/resources/index.ts` l. 47-51 |
  | **Liste des personnes** (les temps et les parts désignent une personne par son identifiant dans cette liste) | `people`, `people_account_links` | **propre au poste** | `src/backend/modules/people/index.ts` l. 45 |
  | Personne en charge d'un élément (champ « Responsable », un **nom** en texte) et sa charge | `items.fields` | **répliquée** (élément du projet) | `timesheets/service.ts` l. 235-241 (`chargeName`) |
  | Capacité d'une ressource (par nom) | `finance_capacities` | répliquée, portée projet | `src/backend/modules/finance/index.ts` l. 83-85 |
  | Charge prévue (`finance.workload`) | calculée à la lecture | champ répliqué + parts et restes **du poste** | `finance/service.ts` l. 66-68 |
  | Coût réel de la valeur acquise (`finance.earnedValue`) | calculé à la lecture | saisies et taux **du poste** | `finance/earned-value.ts` l. 93 ; `timesheets/service.ts` l. 303 |

  - Le module l'écrit lui-même : « Un temps saisi sur un poste ne se voit pas sur un autre » (`timesheets/index.ts` l. 5-7), « tant
    que le partage en équipe est en pause (réponse du propriétaire, D-259) ».
  - **Qui lit les heures des autres** : `timesheets.week` d'une autre personne exige le droit `timesheets.setFor` (`service.ts`
    l. 349-352) ; `timesheets.summary` rend le détail par personne à ce même droit, le cumul par élément aux autres (l. 459-493).
    Ces règles ne s'appliquent qu'aux lignes **présentes sur le poste de qui lit**.
  - **Réalignement** : les lignes des tables propres au poste dont le `project_id` n'est plus en portée ne sont pas reportées
    (`src/backend/modules/sync/realign.ts` l. 15-16 et 1088-1115) ; elles sont seulement **comptées** (`report.stationTables`,
    l. 1114) dans l'événement technique `sync.realigned` (l. 1214) ; la phrase du bilan n'en dit rien (l. 758-762 : seul le
    dossier de récupération y est nommé). Le dossier de récupération a une sorte `station-row` **réservée et jamais écrite**
    (`src/core/contracts/api/sync.ts` l. 312-314 ; `sync/recovery.ts` l. 61 et 142 : « réservées aux tranches T1d, T2 et T3c »).
  - **Branches non intégrées** (cherché après `git fetch --all --prune`, par nom : `bao-4-temps-passes`, `bao-5-ressources`,
    `chantier-sd-documents`, `sd-contenus-empreinte`, `sd-realignement-refuse`) : sur chacune, `timesheets` déclare toujours
    `stationTables` et `station-row` n'apparaît que dans ses deux déclarations. Aucune réplication des temps ni rangement d'une
    ligne propre au poste n'existe ailleurs. Recherche par nom de branche seulement (586 branches distantes) : limite.

  **1.2 Constats vérifiés — mesures (essais qui passent)**

  | # | Situation | Mesure | Essai |
  |---|---|---|---|
  | M1 | Avant tout retrait | « Paul » a **deux identifiants** (un par poste) ; le point a 0 ligne dans les 5 tables, 0 personne, 0 taux, 0 opération `timesheets.*`, `resources.*`, `people.*` | 1 |
  | M2 | Paul a saisi 2 j sur Alpha sur son poste ; Marc a saisi 1 j pour Paul sur le sien | Marc lit **1 j** (le sien), jamais les 2 j de Paul ; le reste à faire réestimé par Paul (9 j) ne lui arrive pas ; son réglage de visa est « Pas de validation » alors que Paul a réglé « visa » | 1 |
  | M3 | Coût réel (valeur acquise) chez Marc, taux de Paul 400 € par j | **400 €** (1 j) ; les 2 j de Paul (800 €) manquent | 1 |
  | M4 | Marc retire l'accès de Paul à Alpha ; cycle suivant de P | réalignement en 0,4 s ; bilan : « … réalignement effectué : copie remise à l'état du point n°3 (1 projet retiré, 0 ajouté), … lignes d'historique propre au poste reportées … » ; **aucun mot** des temps ; `recovered: 0` ; dossier de récupération vide | 2 |
  | M5 | Tables de P après M4 | Alpha : saisies 2 → **0**, reste réestimé 1 → 0, réglage 1 → 0, visa 1 → 0, affectation 1 → 0 ; Beta (gardé) : 1 saisie gardée. Seule trace : des nombres (`dropped: 2, 1, 1, 1, 1`) dans l'événement `sync.realigned` | 2 |
  | M6 | Ce que Paul lit d'Alpha après M4 | rien : `timesheets.week`, `.summary`, `.reviewSettings`, `resources.project`, `finance.workload`, `history.list` refusés (« Projet introuvable, ou que vous ne lisez pas. ») ; Beta toujours lu | 2 |
  | M7 | Restes dans la **base** de P après M4 | historique propre au poste d'Alpha reporté : « Reste à faire réestimé : 9 j », « Affectations de A-1 : Paul 100 % » avec le titre « Recette » ; le journal de synchronisation garde 7 lignes (méthode, compte), sans jour, quantité ni note | 2 |
  | M8 | Chez Marc après M4 | rien ne change, rien ne signale : 1 j au nom de Paul, prévu 10 j à Paul, charge prévue « Paul 9 j », part « Paul 100 % », coût réel 400 € | 2 |
  | M9 | Marc rend l'accès à Paul | Alpha revient (« 0 projet retiré, 1 ajouté ») ; **les heures ne reviennent pas** : réalisé 0, reste calculé 10 j, « Pas de validation » | 3 |
  | M10 | Poste partagé, joint avec le jeton de **Sophie**, utilisé par Paul | pas de réalignement au retrait ; les 2 j de Paul **restent** sur ce poste ; Paul ne lit plus Alpha ; Sophie lit ses 2 j, à son nom, note comprise ; le point et Marc : 0 | 4 |
  | M11 | Poste partagé, joint avec le jeton de **Paul**, utilisé par Sophie | au retrait de Paul, Alpha quitte le poste **pour Sophie aussi** et ses 3 j saisis là sont supprimés, alors que son accès n'a pas changé (témoin : sur un poste à son jeton, elle lit Alpha, réalisé 0) | 5 |
  | M12 | « Sophie reprend » par une fusion de personnes | refusée : « « Paul » est liée à un compte de l'équipe : le nom du compte fait foi… » ; rien n'est écrit | 6 |
  | M13 | Marc retire Paul de **sa** liste des personnes | 1 j compté **sans nom** (`name: null`), proposé à l'effacement en bloc (`removedPeople`) ; coût réel 400 € → **0** (plus de taux) ; part « 100 % sans ressource », charge prévue « Sans ressource 9 j » — à personne | 7 |
  | M14 | Reprise à la main par Marc (champ « Responsable » → Sophie, puis part Sophie 100 %) | sur son poste : réalisé 1 j à Paul, prévu 10 j et reste 9 j à Sophie. Deux écritures par élément : le champ part à l'équipe (`pending` puis au point), la part reste sur le poste (`local`) | 8 |

  **1.3 Réponses aux questions du point 1**

  - **Un chef de projet voit-il les heures des autres ?** Non, sauf celles saisies **sur son propre poste** (par lui pour une
    autre personne, ou par un collègue qui utilise le même poste : M2, M10). Rien ne les lui apporte. C'est la limite écrite de
    BAO-4 (D-259), pas un défaut du réalignement.
  - **Au retrait d'un accès** : sur le poste de la personne retirée, tout ce qui porte le projet dans les cinq tables est
    supprimé au réalignement, sans copie et sans avis (M4, M5) ; ailleurs rien ne bouge (M8).
  - **Le reste à faire d'une personne retirée** : il n'existe pas « par personne ». Le reste à faire est celui d'un **élément** ;
    il « appartient » à la personne du champ « Responsable » (répliqué) et, sur chaque poste, aux parts d'affectation de ce poste.
    Fusion (BAO-4 D4) : déplace les heures **faites** vers la personne gardée, et elle est refusée pour une personne liée à un
    compte (M12). Personne retirée de la liste (BAO-5, question 6, non tranchée) : sa part reste comptée « sans ressource » (M13).
    Aucun geste ne passe le prévu d'une personne à une autre ; à la main, c'est deux écritures par élément (M14).

  **Hypothèses (non mesurées)** : (h1) un poste retiré qui ne synchronise plus jamais garde tout, heures comprises (suite de
  l'étude SD-REALIGNEMENT-REFUSE, non rejouée ici) ; (h2) une sauvegarde faite par Paul avant le retrait contient ses heures
  d'Alpha (limite écrite Q-16, non rejouée) ; (h3) à l'écran, la page « Synchronisation » affiche la phrase du bilan telle quelle
  (lecture du code par SD-REALIGNEMENT-REFUSE, point (d)).

- 2026-12-04 — **Point 2 rendu : écarts avec D-278, cas par cas** (session de l'étude). Les trois volets sont ceux de la lecture de
  la coordination (`docs/DECISIONS.md`, D-278) : (1) heures faites gardées dans le projet, au nom de Paul, lues par qui lit les
  temps du projet ; (2) heures prévues passées à qui reprend, sinon gardées à Paul **et signalées** ; (3) rien d'Alpha lisible par
  Paul. Tous les verdicts sont des constats vérifiés (mesure citée), sauf mention.

  | Cas | Verdict | Ce qui est mesuré |
  |---|---|---|
  | **Heures faites**, saisies par Paul sur son poste | **contraire** à (1) | jamais dans le projet (M1, M2) ; supprimées au réalignement sans avis ni copie (M4, M5) ; plus nulle part ensuite |
  | Heures faites, saisies par Marc pour Paul sur le poste de Marc | **déjà conforme** à (1), sur ce poste seulement | gardées, au nom de Paul, lues par Marc (M8) ; les autres lecteurs des temps d'Alpha, sur d'autres postes, ne les ont pas (M1) |
  | Heures faites, si Paul est ensuite retiré de la liste des personnes | **contraire** à (1) « à son nom » | comptées sans nom, proposées à l'effacement en bloc (M13) |
  | **Heures prévues** : champ « Responsable » et charge de l'élément | **déjà conforme** à « restent à Paul tant que personne n'est choisi » ; **contraire** à « le projet le signale » | inchangé chez tous, aucun signal (M8) |
  | Heures prévues : parts d'affectation | **contraire** à (2) | celles du poste de Paul supprimées (M5) ; celles du poste de Marc gardées à Paul sans signal (M8) ; aucun geste de reprise ; à la main, deux écritures par élément, dont une ne quitte pas le poste (M14) |
  | **Visas et refus**, réglage du visa | **contraire** à (1) pour ceux du poste de Paul ; **sans objet aujourd'hui** entre postes | supprimés avec le projet (M5) ; un visa posé chez Marc ne porte que sur les heures présentes chez Marc ; le réglage diffère d'un poste à l'autre (M2) |
  | **Reste à faire** réestimé | **contraire** à (2) | porté par l'élément, propre au poste : celui de Paul (9 j) est supprimé (M5), n'a jamais atteint Marc (M2) ; il ne « passe » à personne |
  | **Coût valorisé** (coût réel de la valeur acquise, coût prévu des personnes) | **contraire** à (1) par conséquence | ne compte que les heures et les taux du poste de qui lit : 400 € au lieu de 1 200 € (M3) ; tombe à 0 si Paul quitte la liste (M13) |
  | **Poste partagé**, jeton d'un compte qui garde l'accès | **déjà conforme** à (1) et (3) sur ce poste, par effet de bord | heures gardées, lues par Sophie, plus par Paul (M10) ; ni au point ni chez Marc |
  | Poste partagé, jeton de Paul | **contraire** à (1), et au-delà de D-278 | le retrait de Paul supprime du poste les heures de **Sophie**, qui garde pourtant son accès (M11) |
  | **Paul retrouve l'accès** plus tard | **contraire** à (1) | ses heures ne reviennent pas ; tableau à zéro (M9) |
  | (3) Rien d'Alpha lisible par Paul | **déjà conforme** par l'API ; **écart** dans le fichier de la base | toutes les lectures refusées (M6, M10) ; l'historique propre au poste garde le titre « Recette », « Reste à faire réestimé : 9 j », « Affectations de A-1 : Paul 100 % » (M7), non rendus par `history.list` |
  | Paul hors ligne, heures pas encore saisies ou poste jamais resynchronisé | **sans objet aujourd'hui** (rien n'est envoyé) ; deviendra un cas dès que les heures quitteront le poste | hypothèse h1, question Q3 |

  **Lecture d'ensemble [constat]** : le défaut que D-278 corrige n'est pas d'abord le réalignement. Les heures faites ne sont
  **jamais** « dans le projet » : elles sont dans le poste de qui les saisit, sous un identifiant de personne qui n'existe que sur
  ce poste. Le retrait d'accès ne fait que rendre visible cette limite en détruisant le seul exemplaire.
