# Consigne de la tranche decision-motif (mandat D-288, motif dans la fenêtre de décision, vague 7 bis)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` : historique complet, feuilles de style, méthode.

- Branche : `claude/mandat-decision-motif`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/decision-motif.md`.
- Taille : S (un commit au moins, plus la note).
- Passage au registre : CH-356.
- Cadrage : `docs/chantiers/mandat-autonomie/cadrage/v7-studio.md`, § 2 « D4 » et § 3 « Tranche B decision-motif » ; Demande D4 de
  `docs/chantiers/mandat-autonomie/livraisons/s05.md`. Cette consigne prévaut ; les numéros de ligne sont à revérifier.

**Décisions** : D-288 (le chef de projet comprend chaque refus à l'écran) ; aucune règle de décision changée.

**Tranches parallèles.** j4b (CH-355), r2-source (CH-357), r3-avant (CH-358), s36a2 (CH-359), anon-intervenants (CH-360) avancent en
même temps sur des fichiers disjoints. Ne touche pas à `src/core/domain/obligations.ts`, `src/backend/modules/core/phases.ts`,
`ExpectedDocuments.tsx`, `DecisionRequestDialog.tsx` (j4b : tu **importes** `missingTexts`, tu ne la modifies pas), `src/renderer/features/docreviews/**`,
ni aux guides 05 et 08 (j4b) : ta phrase du guide 05 va dans ta note.

## 1. Titre, geste du chef de projet, lignes couvertes

**Titre.** « Pourquoi « Validé » n'est pas proposé : le motif dit dans la fenêtre de décision ».

**Geste** (cadrage § 2, D4). **Étapes et jalons** → **Décider le point « Arbitrage budgétaire »…** : sous « Décision », un bloc
**Pourquoi « Validé » n'est pas proposé** reprend la phrase écrite sous le point (documents manquants, visa manquant) ou, pour une
approbation réservée à un autre compte, la phrase du noyau (`approval.reason`). Même bloc pour **Décider le jalon…** (prérequis, points
obligatoires non décidés) et pour la clôture (`ClosurePanel.tsx`), même règle. Aucun bloc quand « Validé » est proposé.

**Lignes couvertes.** Demande D4 de s05 ; S05 (suite). UC-20.

## 2. Fichiers attribués

- `src/renderer/features/projects/PhasesTab.tsx` : `DecisionDialog` (propriété du motif, bloc rendu) et ses deux appels (point, jalon)
  **seulement**.
- `src/renderer/features/projects/decision-why.ts` (nouveau, pur) : lignes du motif, par `missingTexts` et `approval.reason`
  (imports seulement).
- `src/renderer/features/projects/ClosurePanel.tsx` : le même bloc à la clôture.
- `tests/unit-web/mandat-decision-motif.test.ts` (nouveau) : point bloqué par un document, approbation réservée, jalon avec points
  manquants, clôture, aucun bloc si « Validé » est proposé, texte identique à celui écrit sous le point.
- `tests/e2e/mandat-s05-methode-adaptable.spec.ts` : étape 6c seulement (le motif lu dans la fenêtre), ou un e2e neuf
  `tests/e2e/mandat-decision-motif.spec.ts` (dis lequel).
- Note `docs/chantiers/mandat-autonomie/livraisons/decision-motif.md`.

## 3. Règles

- Une seule source de texte : `missingTexts` (importée, non modifiée) et `approval.reason`. Aucune copie (CH-12).
- Les décisions proposées restent les mêmes (`pointKinds`, `exitKinds` inchangées) ; aucun appel ni aucune écriture de plus.
- Bloc relié au groupe « Décision » (`aria-describedby`), texte jamais porté par la seule couleur ; garde UI-SOMBRE (feuille nouvelle
  seulement si nécessaire, attribuée ici : `decision-why.css`).

## 5. Recette

Essais rouges d'abord. Unit-web ci-dessus ; e2e (étape 6c ou neuf) ; mutations : bloc vide, bloc rendu quand « Validé » est proposé,
texte recopié au lieu de `missingTexts`. Voisins : unit-web `mandat-j3-approbation-ecrans`, `w4-6-boutons-grises` ; e2e `sm14-points`,
`phase-roles`, `mandat-j3-go-mep`, `mandat-ch-rd-reserves`, `mandat-ch-rd-m-methodes`, `mandat-s05-methode-adaptable`, `phases`.

## 6. Contrat, migration, droit, taille

Aucun contrat, aucune migration, aucun droit. **Taille : S.**

## Fin

1. Rejoue tout ce que demande le § 5, avec l'historique complet, puis `npm run typecheck`, `npm run lint:boundaries`,
   `npm run lint:overlaps`.
2. Écris ta note (lignes couvertes, fichiers, commandes et résultats chiffrés, phrase du guide 05, limites).
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut.
