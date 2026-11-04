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

## Demandes au coordinateur

## Limites

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Restitution : fichiers modifiés, passages changés, contrôle fait, verdict, limites.
