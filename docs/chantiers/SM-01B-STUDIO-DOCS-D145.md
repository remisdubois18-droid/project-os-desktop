# SM-01B-STUDIO-DOCS-D145 — Documents du Studio mis à jour des réponses du propriétaire du 2026-11-04 (D-145)

- **Branche** : `claude/sm-01b-studio-docs-d145` (depuis la tête de `claude/scr-integration` ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `SM-01B-STUDIO-DOCS-D145` (suite du lot SM-01, partie documents ; SM-01 est clos, D-141).
- **UC** : aucun UC construit ; documents de conception du Studio de méthodes.
- **Décisions** : **D-145 (elle prime sur tout)**, D-139, D-136 (3), D-133.
- **Estimation** : 4 à 8 $ [H]. Documents seulement.

## Ce qu'il faut reporter (D-145, mot pour mot dans `docs/DECISIONS.md`)

1. **Changement de version d'un projet** (suite de D-139 Q-MIGRATION) : « non applicable : projet géré sous la version x.x » est validé par le **Responsable de projet** du projet (l'Administrateur s'il n'y en a pas ; seul sur son poste, la personne elle-même) ; une étape ajoutée **avant** l'étape en cours, choisie « à compléter », est **rattrapée sans revenir en arrière** (ses documents deviennent attendus au prochain point de validation) ; un « non applicable » **peut redevenir « à compléter »** par la même personne (historique des deux décisions) ; à la clôture, un « non applicable » validé **compte comme fait** (visible au bilan avec la mention de la version). Ces réponses ferment les questions 5 (a) à (d) des « Demandes au coordinateur » de SM-01 ; (e) (stockage) reste au lot SM-26.
2. **Méthodes de référence** : les dix (ordre de D-139) sont **visibles d'office** dans la galerie (rubrique « Fournies avec Project OS ») et au choix de méthode d'un projet ; aucune imposée, la « Méthode simple » reste proposée par défaut ; « Agile itératif » et « Hybride : jalons et itérations » **gardées** ; textes écrits **avec nos mots, sources citées** (Scrum Guide compris, aucun texte repris). Ferment les questions 6 et 9 et le point A3 de SM-01.
3. **Durées d'étape des nouvelles versions** : **au choix dans chaque méthode** (« jours de travail » ou « jours du calendrier » ; marqueur d'unité des durées, nom technique `durationUnit` proposé par SM-01) ; les versions déjà publiées restent en jours du calendrier (D-136 (3)). Ferme la question 7 de SM-01 (une copie d'une v1 ne change pas d'unité d'elle-même : c'est le choix de la personne qui écrit la méthode ; à écrire comme règle du contrat v2, défaut proposé « jours du calendrier » pour ne rien changer en silence — **proposition d'ORCH [P]**, à dire au propriétaire).
4. **Version installée chez le propriétaire** : aucune → premier essai Windows en installation neuve ; la mise à jour depuis une version précédente (§43, §44) se vérifie sur une version interne. Ferme la question 10 et la ligne de fait ARB-E-05.

## Mission

**Étape 0** : SHA ; lis D-145, `docs/studio/phase0/COHERENCE_V2.md` (fin : réponses), la fiche `docs/chantiers/SM-01-STUDIO-COORDINATION.md` (Demandes au coordinateur), les documents attribués ; écris au journal, document par document, les passages à changer.

**Étape 1** : reporte les quatre points dans les documents attribués (modèle de données et contrat v2 : `durationUnit` ; règles de migration de projet ; lots concernés : SM-12 galerie, SM-13 contrat v2, SM-26 migration, SM-31/32/36/37/38 méthodes de référence, SM-33 durées, critères d'acceptation et estimations si elles changent ; questions marquées répondues avec leur trace), sans changer ce qui ne dépend pas de D-145. Tailles des documents tenues (budgets de `ARBITRAGE.md`).

**Étape 2 — contrôle** : relis la cohérence des documents attribués entre eux et avec D-145 (un agent indépendant qui cherche à réfuter, outil Agent) ; ajoute une section « Report de D-145 » à `docs/studio/phase0/COHERENCE_V2.md` (verdict, écarts restants). Écris en « Demandes au coordinateur » la liste des changements que la **maquette** (`docs/studio/maquette/studio-maquette.html`, tenue par SM-03 en ce moment) et le **parcours** (`docs/studio/STUDIO_PARCOURS.md`, idem) doivent recevoir : ORCH les fera faire après SM-03.

## Fichiers attribués (seuls modifiables)

- `docs/studio/STUDIO_TARGET_ARCHITECTURE.md`, `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, `docs/studio/STUDIO_CURRENT_STATE.md`, `docs/studio/phase0/ARBITRAGE.md`, `docs/studio/phase0/COHERENCE_V2.md`.
- `docs/studio/STUDIO_DEVELOPMENT_STATUS.md` (uniquement les rubriques « Décisions prises », « Hypothèses », « À faire » et la matrice ; la section des mesures et relevés est tenue par SM-02 en ce moment ; passage accordé le 2026-11-04 par ORCH).
- `docs/chantiers/SM-01B-STUDIO-DOCS-D145.md` (cette fiche).

**Jamais** : `docs/studio/STUDIO_PARCOURS.md` et `docs/studio/maquette/**` (SM-03 les tient), `src/**`, `tests/**`, le registre, `docs/DECISIONS.md`.

## Journal

(Une ligne par étape.)

2026-11-04 — **Accord d'ORCH avant lancement** (D-146, demande du propriétaire « lance le lot pour mettre à jour les documents du Studio »). SM-02 (section des mesures de STATUS) et SM-03 (parcours, maquette) tournent en parallèle : n'y touche pas. Enchaîne SANS demander de validation ; arrête-toi à la fin prouvée et poussée. Une proposition d'ORCH n'est jamais écrite comme une décision du propriétaire. Pousse souvent.

2026-11-04 — **Étape 0** : branche `claude/sm-01b-studio-docs-d145` déjà présente à `b23c85c17e0d6341027715601838360a2100f433`, tête de `origin/claude/scr-integration` (la branche locale du même nom est restée à `b5f282f`). Lus : `CLAUDE.md`, cette fiche, D-139, D-145, D-146, `COHERENCE_V2.md`, la fiche SM-01. Passages à changer : cible §4.1 (durées), §8 (Q-MIGRATION, cas d), §12 (méthodes, livraison, Scrum), §13 ; plan SM-12, SM-13, SM-26, SM-31, SM-32, SM-33, §6 ; état actuel (décisions, Q-MIGRATION, durées, version installée) ; arbitrage ARB-I-01, ARB-I-02, ARB-E-05, ARB-R-23, ARB-R-40, SM-12, SM-13, SM-26, SM-32, SM-33, SM-36, réponses, points ouverts ; STATUS (décisions, À faire, hypothèses, matrice).

2026-11-04 — **Étape 1 faite** (deux commits poussés) : D-145 reporté dans les cinq documents ; tailles tenues par retrait de doublons (voir « Limites »).

2026-11-04 — **Étape 2 faite** : relecture indépendante (4 bloquants, 7 non bloquants ; bloquants corrigés), section « Report de D-145 » dans `COHERENCE_V2.md`, demandes ci-dessous.

2026-11-04 — **Intégration et clôture par ORCH (D-148)** : vérification sur le produit assemblé : typecheck, frontières, chevauchements verts ; vitest complet (seul échec permanent `formats-matrix`) ; aucun fichier de `src/` modifié, e2e complet non rejoué (produit inchangé). Demandes A et B confiées à SM-03B ; C.1 : questions de SM-01 fermées par D-145 ; C.2 : dit au propriétaire (D-146) ; C.3 : un seul responsable de l'affichage d'office des dix méthodes, le lot SM-31 ; C.5 : restent ouverts. Chantier clos.

## Demandes au coordinateur

**A. Parcours (`docs/studio/STUDIO_PARCOURS.md`, après SM-03)**
1. Galerie (ligne 74) : la rubrique « Fournies avec Project OS » montre les dix méthodes de référence d'office (ordre de D-139), plus les méthodes fournies ; aucune « sur demande » pour elles ; texte « aucune imposée ».
2. Création de projet : le choix de méthode liste les dix d'office ; « Méthode simple » reste proposée par défaut.
3. Changement de version : « Non applicable » validé par le Responsable de projet (Administrateur à défaut ; seul sur son poste, la personne elle-même), nom et date à l'historique ; étape ajoutée avant l'étape en cours « à compléter » : rattrapée sans retour, documents attendus au prochain point ; action pour repasser un « non applicable » en « à compléter » (les deux décisions visibles) ; clôture avec un « non applicable » validé, bilan avec la mention de la version.
4. Éditeur de méthode : réglage « jours de travail » / « jours du calendrier » par méthode (défaut proposé [P] : jours du calendrier) ; une méthode existante garde le calendrier.
5. Section « Réponses du propriétaire » (ligne 312) : ajouter D-145 ; retirer les questions fermées ; la ligne de fait ARB-E-05 est réglée (aucune version installée : essai Windows en installation neuve).

**B. Maquette (`docs/studio/maquette/studio-maquette.html`)**
1. Mêmes écrans qu'au A.1 à A.4 : galerie avec les dix, choix de méthode du projet, écran de changement de version avec « Non applicable » validé (nom, date) et retour à « À compléter », réglage de l'unité des durées.
2. Retirer tout « chef de projet » hors citation ; plus aucune mention de « sur demande » pour les dix.
3. Rejouer la maquette (script analysé, console propre, pas de défilement horizontal à 400 px).

**C. À inscrire par ORCH (registre, `DECISIONS.md`)**
1. Fermer les questions 5 (a) à (d), 6, 7, 9, 10 et le point A3 de la fiche SM-01 (D-145) ; 5 (e) reste à SM-26.
2. [P, à dire au propriétaire] défaut « jours du calendrier » pour une copie de v1 (ARB-R-40) ; nom `durationUnit` ('calendar'|'work').
3. Un seul responsable pour le mécanisme d'affichage d'office des dix (SM-31 le propose [P]) ; `src/core/methods/library/**` reste à COORD jusqu'à ce lot.
4. STATUS, tête (ligne 9, « reste une ligne de fait à poser ») : hors rubriques accordées, à corriger.
5. Restent [O] : Q-STU-7 (relecture des méthodes neuves), livrable 21 « à confirmer », amendement de D-133, étude du §8, avis juridique des marques.

## Limites

- Documents seulement ; rien construit ni exécuté hors `wc -m` et recherches de texte.
- Tailles : pour tenir les budgets, des détails redondants ont été retirés (exemple chiffré de durée de la cible, quelques phrases de provenance) ; rien qui dépende de D-145.
- Les corrections de la relecture n'ont pas eu de seconde relecture indépendante.
- Parcours, maquette, mesures de STATUS non touchés.

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Restitution : fichiers modifiés, passages changés, contrôle fait, verdict, limites.
