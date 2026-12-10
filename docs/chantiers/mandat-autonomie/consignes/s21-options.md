# Consigne de la tranche s21-options (mandat D-288, comparer deux options d'une demande, vague 8)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` : historique complet, feuilles de style, méthode.

- Branche : `claude/mandat-s21-options`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/s21-options.md`.
- Taille : M (un commit par étape au moins : règle pure ; écran).
- Passage au registre : CH-367.
- Cadrage : `docs/chantiers/mandat-autonomie/cadrage/v8-inventaire-reste.md` (A12) ; SUIVI, registre détaillé, ligne S21 ; notes
  `livraisons/x-d.md`, `livraisons/x-d2.md` (impacts, écarts au budget) ; guide 05 l. 252-322 environ. Cette consigne prévaut.

**Décisions** : D-288 ; D-290 Q10 (effet d'une économie, x-d2) ; rien n'est écrit avant la décision d'une personne habilitée.

**Tranches parallèles.** anon-v2, kanban-focus, jalons-suites, doc-i, suites-libelles, seance-points : fichiers disjoints. Ne touche pas
à `src/renderer/features/projects/**`, `src/backend/modules/core/**`.

## 1. Titre, geste, lignes couvertes

**Titre.** « Comparer côte à côte deux options d'une demande urgente, sans rien écrire avant la décision ».

**Geste.** Une demande de changement urgente arrive (situation 21). Dans **Impacts et fins réelles** (onglet des changements), Claire
décrit deux options (A : décaler la recette de deux semaines ; B : renfort externe de 8 000 €). Project OS les montre **côte à côte** :
effet sur le planning (jalons repoussés, fin du projet), effet sur le budget (montant, ligne touchée, écart au budget), rôle qui approuve
chaque option (règle existante), et ce qui manque pour décider. Rien n'est écrit tant qu'une option n'est pas choisie par la décision
existante ; l'option retenue suit le chemin actuel (aperçu puis application) ; l'autre reste tracée « non retenue ».

**Lignes couvertes.** S21. UC-15, UC-16.

## 2. Fichiers attribués

- `src/core/changes/report-plan.ts`, `report-budget.ts`, `impacts.ts` : une règle pure neuve de comparaison de deux options (par exemple
  `compareOptions`), qui **réemploie** les calculs existants d'un aperçu (aucune copie, CH-12).
- `src/renderer/features/changes/ReportSection.tsx`, `report.ts`, `ChangesTab.tsx` : saisie des deux options, vue côte à côte, choix.
- Contrat : seulement si une option doit être gardée (attendu : options dans les données existantes de la demande ; sinon, ajout seul
  au contrat des changements, à justifier dans la note, avec le passage `CONTRACTS.md` § 8).
- `docs/guide/05-phases-jalons.md` : un paragraphe dans la partie des changements.
- Essais neufs `tests/unit/mandat-s21-options*.test.ts`, `tests/unit-web/mandat-s21-options*.test.ts`,
  `tests/integration/mandat-s21-options*.test.ts`, e2e `tests/e2e/mandat-s21-options.spec.ts`.
- Note `docs/chantiers/mandat-autonomie/livraisons/s21-options.md`.

## 3. Règles

- Lecture seule tant qu'aucune option n'est choisie : aucun appel d'écriture (essai qui le prouve).
- Mêmes chiffres que l'aperçu d'une option seule (essai croisé) ; montants en euros, jours de travail selon le calendrier du projet.
- Rôle approbateur : la règle existante, jamais recopiée.

## 5. Recette

Essais rouges d'abord. Unitaire (deux options : planning et budget ; option sans effet ; données manquantes dites) ; unit-web (vue côte à
côte, accessible au clavier, aucune couleur seule) ; intégration (aucune écriture avant le choix ; choix → chemin existant ; option non
retenue tracée) ; e2e situation 21 ; mutations (écriture avant choix ; chiffres différents de l'aperçu seul). Voisins :
`changements-report-planning`, `mandat-x-d*`, `changes*`.

## 6. Contrat, migration, droit, taille

Attendu : aucun contrat, aucune migration, aucun droit. **Taille : M.**

## Fin

1. Rejoue le § 5, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`.
2. Écris ta note (lignes couvertes, fichiers, commandes et résultats chiffrés, choix à confirmer, passages, limites).
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut.
