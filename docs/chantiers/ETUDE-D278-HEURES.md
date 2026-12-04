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
