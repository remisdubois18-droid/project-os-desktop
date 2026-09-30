# Chantier Q — Qualité : chasse aux anomalies sur le produit assemblé

- **Branche** : `claude/chantier-q-qualite` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : transversal (UC-01 à UC-42, lecture seule du produit) ; décision R-39
- **État** : prévu (moment A de la vague 7 : `docs/chantiers/controle/revue-2026-09-30-moment-A-vague7.md`)
- **Dépend de** (lecture seule) : tout le produit ; aides e2e `tests/e2e/app.ts`, `tests/helpers/**`.

## Principes (décidés)

- **Aucune correction** dans les fichiers des autres : chaque anomalie est une fiche (identifiant `QA-nn`, étapes,
  attendu, obtenu, preuve, commit testé, responsable selon le registre, gravité) transmise à la coordination, qui la
  livre au responsable.
- Un test qui prouve une anomalie est marqué `test.fail()` : la suite reste verte et se retourne à la correction.
- Tester la **tête de la coordination** (fusionnée régulièrement) ; aucun réseau réel ; ne jamais conclure « cas
  d'usage vérifié » ; aucune règle propre à une organisation.
- `npm run typecheck` avant chaque poussée (`tests/**` est dans le typage : une erreur casserait `npm run check` pour
  tous).

## Mission (vague 7)

1. Configuration Playwright propre (`tests/qualite/playwright.config.ts`), lancée par
   `node scripts/build.mjs && node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts` (hors `verify`).
2. Parcours exploratoires par famille de cas d'usage (projets, Studio, documents, réunions, risques et budget,
   portefeuille, import, extensions, connecteurs, comptes et droits en mode équipe, sauvegarde), en priorité : droits en
   mode équipe, import UTF-16, parcours 3 et 5 de `STATUS.md`.
3. Registre `docs/qualite/ANOMALIES.md` et un rapport par passage (`docs/qualite/passage-<date>.md`).

**Critères** : `npm run typecheck` et `npm run verify` verts ; chaque anomalie a sa preuve rejouable.

## Fichiers attribués (seuls modifiables)

- `tests/qualite/**`
- `docs/qualite/**`
- `docs/chantiers/Q-qualite.md`

## Demandes au coordinateur

(les fiches d'anomalies ; aucune autre)

## Journal

- 2026-09-30 : fiche créée par la coordination (moment A de la vague 7, décision R-39).
