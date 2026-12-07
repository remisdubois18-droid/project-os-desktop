# MANDAT-AUTONOMIE — Le chef de projet fait tout geste de gestion de projet dans Project OS (mandat du 2026-12-07)

- Chantier inscrit le 2026-12-07 par la coordination (ORCH), décision **D-288** (mandat du propriétaire, texte intégral :
  `docs/chantiers/mandat-autonomie/MANDAT-2026-12-07.md`). Suivi et registre des écarts : `docs/chantiers/mandat-autonomie/SUIVI.md`.
- **Branche de travail isolée** : `claude/mandat-autonomie-cp`, partie de `claude/orch-sauvegarde` `ea8516a99` (tout l'intégré non
  publié au 2026-12-05 ; `main` = `c08da9a7e`). Données fictives seulement. **Aucune mise en production** : décision distincte du
  propriétaire.
- Implémentation menée par la coordination (D-288 : « Prends en charge l'implémentation dans le dépôt »), par tranches ; chaque
  tranche : reproduction ou essais rouges d'abord, implémentation, relecture indépendante adverse, non-régression, parcours d'écran.
- Chantiers mis en pause sans livraison le 2026-12-05 (« stop arrête tous ») : CF-FIN E7-1, ODB-FIN T-E, CR-MODELE étape 3 ; leurs
  fichiers restent à leurs fiches. EQUIPE-DROITS et SD : en pause (D-281, D-282).

## Fichiers attribués

- **Lot 1, tranche L1-A (Gantt et portefeuille : même règle de dépendance)** : `src/core/domain/link-timing.ts`,
  `src/core/domain/critical-path.ts`, `src/core/portfolio/dependencies.ts`, `src/core/contracts/api/portfolio.ts` (genres de conflit,
  ajout seulement), `src/backend/modules/portfolio/service.ts` (passage des calendriers au calcul du portefeuille, si nécessaire),
  `src/renderer/features/portfolio/DependenciesTab.tsx` (libellés), essais nouveaux `tests/unit/mandat-l1-dependances.test.ts`,
  `tests/integration/mandat-l1-dependances.test.ts`, `tests/e2e/mandat-l1-dependances.spec.ts`, `docs/guide/07-portefeuille.md`
  (une phrase), ce journal et le suivi.
- **Lot 1, tranche L1-B (réunion de lancement créée une seule fois)** : `src/renderer/features/projects/NewProjectWizard.tsx`,
  `src/core/studio/starter-items.ts`, `src/backend/modules/meetings/service.ts` (création dans la bonne phase),
  `src/backend/modules/meetings/index.ts`, `src/core/contracts/api/meetings.ts` (`meetings.schedule` : phase facultative, ajout
  seulement), `src/renderer/features/meetings/QuickObjectDialog.tsx` (si le mécanisme y est partagé), essais nouveaux
  `tests/integration/mandat-l1-reunion-unique.test.ts`, `tests/unit-web/mandat-l1-reunion-unique.test.ts`,
  `tests/e2e/mandat-l1-reunion-unique.spec.ts`, ce journal et le suivi.
- `docs/CONTRACTS.md` § 8 : écrit par la coordination à chaque changement de contrat.

## Journal

### 2026-12-07 — ouverture
Révisions : `main` `c08da9a7e` ; `claude/orch-sauvegarde` `ea8516a99` (base) ; vérification complète g93 sur `d0f84ced7` (e2e 838/838 ;
vitest 1 rouge corrigé en CH-322, non rejoué en suite complète sur `ea8516a99`).

### 2026-12-07 — L1-A (Gantt et portefeuille : même règle de dépendance), branche `claude/mandat-l1a`
Reproduit sur la base `c45633769` : cas A/B du mandat, Gantt `lateLinks` = 1 jour, portefeuille 0 conflit (essai unitaire de
reproduction ; essai d'intégration rouge 5/9). Cause : le portefeuille comparait des dates civiles (`upstream.due > downstream.start`),
le Gantt compte en jours de travail, dates comprises (`linkGap`). Correctif : `dependencyGap` (`link-timing.ts`) seule règle, employée
par `critical-path.ts` et `portfolio/dependencies.ts` (période `planningSpan`, jalon `isMilestoneType`, jours de l'amont lus par le
serveur) ; liens typés : renvoi au Gantt gardé (D-258 Q2). Aucun genre de conflit ajouté, aucun contrat changé. Essais
`mandat-l1-dependances` (unitaire 23, intégration 9, e2e 1) ; détail et limites dans le compte de la piste.

### 2026-12-07 — L1-A, reprise après relecture indépendante (branche `claude/mandat-l1a`)
Compte rectifié : sur la base `c45633769`, l'essai unitaire de la piste donne 13 échecs sur 23 (et non 14), l'intégration 5 sur 9 ;
le cas du mandat est reproduit (Gantt 1 jour, portefeuille 0 conflit). Réserves traitées :
- droits sur les jours d'une personne (D-136 Q2) : essai d'intégration (espace d'équipe, Sophie ne lit qu'un projet) ; il rougit sous
  `const name = who` et sous le retrait de `sameName` (`portfolio/service.ts`, `edgeContext`) ;
- projet tenu par un prêt : essai d'intégration (jour fermé chez le prêteur, chômé pour le lien chez l'emprunteuse) ; il rougit quand
  `carried === 'carried'` est neutralisé ;
- texte affiché : `DEPENDENCY_RULES` et le guide 07 disent « si votre compte peut lire ses jours » et nomment les jours portés par un
  prêt (essai unitaire rouge, puis vert) ;
- e2e : la semaine du cas est repoussée tant que le lundi, le mardi ou le mercredi est chômé au calendrier de départ (mardi 1er mai 2029
  montré rouge avec l'ancien choix, sur un essai jetable).
Point ouvert, non appliqué : `isMilestoneType` existe encore en double (`link-timing.ts` et `gantt-model.ts`, gardé par un essai
d'égalité sur 7 formes). Le correctif tient en une ligne (`gantt-model.ts` réexporte la fonction du noyau), mais ce fichier n'est pas
attribué à la piste : il attend l'autorisation de la coordination.
État : livré sur branche, à intégrer (aucune vérification sur le produit assemblé).

### 2026-12-07 — L1-B : réunion de lancement créée une seule fois (branche `claude/mandat-l1b`)
- **Reproduit** sur la base `c45633769` : réunion de départ prévue en « Réalisation », projet en « Cadrage ». L'assistant appelait
  `meetings.schedule` puis `items.update` pour le rattachement. Un compte d'équipe qui peut planifier une réunion et créer un élément,
  mais pas modifier un élément, voyait deux essais « Non créé » laisser deux réunions (R-1, R-2), toutes deux en « Cadrage ».
- **Règle retenue : écriture atomique.** `meetings.schedule` reçoit l'étape facultative `phase` (ajout seulement), transmise à
  `items.create` dans la transaction de la planification : même contrôle d'étape (`resolvePhase`), même défaut (étape courante), même
  droit (celui de planifier). L'assistant n'envoie plus qu'un appel par élément (`createStarterItems`), sous une garde contre le double
  lancement ; un élément déjà créé n'est jamais renvoyé. `StarterRequest.thenPhase` est gardé, mais obsolète (lu par
  `tests/unit/stu-depart.test.ts`).
- Preuves : `tests/integration/mandat-l1-reunion-unique.test.ts` (6), `tests/unit-web/mandat-l1-reunion-unique.test.ts` (5), tous
  rouges sur la base et verts après ; `tests/e2e/mandat-l1-reunion-unique.spec.ts` (panne simulée dans le processus principal, pour
  l'essai seulement ; « Réessayer » ; application relancée) : rouge sur la base, vert après.
- **Nature des 11 rouges de la base (précision après relecture indépendante)** : ils sont **en partie mécaniques** et aucun ne
  reproduit le doublon lui-même. Unit-web : 3 par `TypeError: createStarterItems is not a function` (fonction absente de la base),
  1 parce que `starterRequest` ne porte pas `phase` dans les paramètres, 1 par lecture du source (`'items.update'` présent).
  Intégration : 1 par le schéma strict de `meetings.schedule` (refus générique de `phase`), 5 parce que la base n'envoie pas
  l'étape dans l'appel unique rejoué par l'essai (réunion en « Cadrage » au lieu de « Réalisation », ou `null` attendu) — l'essai
  n'envoie pas le second appel `items.update` de l'ancien parcours. Seul l'e2e rougit sur la base pour la raison métier : après
  « Réessayer », le dialogue reste visible (`toBeHidden` attendu). Le doublon (R-1 et R-2 en « Cadrage ») a été reproduit par un
  essai temporaire non versé de l'auteur, et de nouveau par le relecteur de son côté.
- Reprise après relecture : l'essai « double clic » ne rougissait sous la mutation « garde non posée » que par dépassement du délai
  de 20 s (la porte du faux client n'était ouverte qu'après `await b`). Il fait désormais courir `b` contre un minuteur nul, ouvre
  la porte avant toute assertion : sous la même mutation, échec d'assertion net en 5 ms (`expected 'en attente' to be null`).
- Ligne de contrat à écrire par la coordination (`docs/CONTRACTS.md` § 8) : voir le compte rendu de la tranche.
- Limites : l'étape « Éléments de départ » n'est pas reproposée après fermeture ou relance (comportement existant) ; `phase` n'est
  pas versé au dossier de récupération de la synchronisation (`sync/recovery-fields.ts`, hors piste, demande à la coordination).
