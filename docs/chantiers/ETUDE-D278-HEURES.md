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


- 2026-12-04 — **Lancement** : une première session (22:49Z, `session_01FeHsbmWjYfZ477KWhyBSvK`) n'a jamais démarré (référence de
  commit fausse donnée par la coordination) ; relancée à 23:36Z (`session_01FeHsbh8rnw78ifmry6T9HK`, base `34d96f6f1`, niveau 3, Fable
  5.2), après la fin de « tout le reste » (D-281). *(Orchestrateur, D-281.)*

- **2026-12-05 — Moment C** : relecture indépendante (niveau 3, Fable 5.2) « conforme avec réserves », aucune ne change un verdict :
  3 fichiers, tous attribués, rien dans `src/` ; 8 essais rejoués verts ; constats M1 à M14 relus avec leurs attentes ; hypothèses
  séparées. Réserves reprises par la coordination : (R1) au réalignement, la ligne `resources.assign` d'Alpha garde ses paramètres
  (élément, personne, pourcentage) au journal de synchronisation du poste de Paul : écart de plus, porté au volet (3) avec M7, à SD ;
  (R2) « 0,4 s » et « 1 200 € » sont **observé** et **déduit**, pas mesurés par une attente ; (R3) montage ambigu (9 j des deux
  côtés) : à lever à la première tranche ; (R4) « D-278 (1) vraie par construction avec a1 » se lit « attendu, à vérifier au
  lancement » ; (R5) la proposition c ne part qu'après la réponse à Q5 ; (R6) l'option d'abord recommandée pour Q5 retirait quelque
  chose du dossier de récupération sans le choix de la personne, contre D-SD-9 A : remplacée par « mis de côté chez Paul, avec un
  message » ; (R7) Q2 est déjà décidée (D-265, question 16). *(Orchestrateur, moment C, D-281.)*
- **Tranchées par la coordination, au plus prudent (D-267)** : **Q2** : la note suit les heures dans le projet, lue par Paul et le
  responsable seulement (D-265) ; **Q4** : au retrait, le responsable choisit d'un seul geste la personne qui reprend tout, annulable,
  ou plus tard ; tant que personne n'est choisi, Alpha affiche « à réattribuer » ; **Q6** : au retour de Paul, ses heures faites sont là,
  les tâches restent à qui les a reprises ; rien d'automatique. **Posées au propriétaire** : Q1 (qui voit les heures de Paul en
  équipe) et Q5 fusionnée avec Q3 (heures saisies hors ligne et pas encore reçues quand l'accès est retiré). *(Orchestrateur, D-281.)*

