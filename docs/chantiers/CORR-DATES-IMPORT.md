# CORR-DATES-IMPORT — Import : avertir quand une date à barre oblique est ambiguë (jour/mois gardé)

- **Branche** : `claude/corr-dates-import` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-06
- **État** : lancé le 2026-10-27 par ORCH (vague 36, d'après les réponses du propriétaire à la passe complète : décisions D-47)
- **Estimation** [H] : 1,5 à 3 $

## Mission

**Décision du propriétaire (D-47, 2026-10-27)** : « Garder jour/mois et avertir ». Aujourd'hui `parseDate` (`src/core/domain/values.ts`, l. 55) lit toujours `JJ/MM/AAAA` : une date d'un export américain « 10/09/2026 » (9 octobre) devient le 10 septembre **sans aucun avertissement** (seuls les jours supérieurs à 12 sont refusés). La règle ne change pas ; elle devient **visible**.

À faire : dans l'aperçu de l'assistant d'import, quand une colonne de **dates à barre oblique** contient au moins une valeur dont les deux nombres sont ≤ 12 et différents (donc lisible dans les deux sens), afficher un **avertissement non bloquant et bien visible** (bandeau d'aperçu et, par ligne concernée, l'avertissement de ligne existant) : « Dates lues jour/mois/année : N dates (par exemple « 10/09/2026 » = 10 septembre) pourraient être mois/jour dans votre export. Vérifiez avant d'appliquer. » Le texte dit aussi quoi faire (corriger le fichier en AAAA-MM-JJ). Utilise le **canal d'avertissements existant** (`warnings` / `ImportRowWarning` de `plan.ts`) sans modifier le contrat partagé. Ne change ni `parseDate`, ni `convert.ts` (règle commune CH-06/CH-31), ni les profils. Une colonne dont toutes les valeurs ont un jour > 12 ou un format AAAA-MM-JJ n'émet rien. Mets à jour la phrase du guide sur les dates (`docs/guide/10-import.md`, vers les lignes 99-102).

Preuve : essais unitaires écrits d'abord et constatés rouges (colonne ambiguë → avertissement ; colonne non ambiguë → rien ; AAAA-MM-JJ → rien ; compte et exemple corrects), e2e `imports.spec.ts` et `imports-profils.spec.ts` rejoués verts, pilote `pilote-20-import` relancé avec un export dont les dates sont ambiguës (capture lue).

**Hors mission** : `parseDate`, `convert.ts`, `profiles.ts`, `mapping.ts`, les contrats partagés (`contracts/api/imports.ts`), le choix du format par l'utilisateur (non retenu par le propriétaire).

## Fichiers attribués (seuls modifiables)

- `src/core/imports/plan.ts` (uniquement l'émission de l'avertissement de date ambiguë dans le canal d'avertissements existant ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/core/domain/values.ts` (uniquement l'ajout d'une fonction exportée `isAmbiguousSlashDate` ; `parseDate` inchangée)
- `src/renderer/features/imports/ImportWizard.tsx` (uniquement l'affichage du bandeau d'avertissement dans l'aperçu)
- `tests/unit/imports-dates-ambigues.test.ts` (nouveau), `tests/e2e/imports.spec.ts` (uniquement un cas ajouté)
- `docs/guide/10-import.md` (uniquement les phrases sur les dates)
- `docs/chantiers/CORR-DATES-IMPORT.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après `docs/revue/PASSE_COMPLETE_2026-10-27.md`.

2026-10-27 — CORR-DATES-IMPORT : essais `tests/unit/imports-dates-ambigues.test.ts` écrits (rouges : fonction absente, aucun avertissement), puis `isAmbiguousSlashDate` (values.ts), avertissement par colonne de dates (plan.ts), bandeau « Attention aux dates » (ImportWizard.tsx), cas e2e ajouté, phrase du guide. Essais unitaires verts (113 sur les fichiers d'import), typecheck Node et interface, lint des frontières et des chevauchements verts, e2e `imports` (5) et `imports-profils` (3) verts en deux passes. Pilote `pilote-20-import` relancé avec un export Redmine aux dates à barre oblique (fixture modifiée le temps de l'essai, puis rétablie ; captures régénérées non commitées) : capture `uc06-05-apercu-premier-export` lue : bandeau orange « Attention aux dates » au-dessus du tableau, deux textes (colonne « Début » : 3 dates, « 01/09/2026 » = 1 septembre 2026 ; colonne « Echéance » : 1 date), même texte sous « Détails » de chaque ligne concernée, import non bloqué (4 à créer).

## Demandes au coordinateur

- **Code d'avertissement dédié (contrat partagé, hors attribution)** : l'avertissement de date ambiguë réutilise le code existant `method_rule` de `IMPORT_WARNING_CODES` faute de code propre ; un code `ambiguous_date` dans `src/core/contracts/api/imports.ts` serait plus net (le bandeau reconnaît aujourd'hui le texte par son préfixe `AMBIGUOUS_DATES_PREFIX`). À décider par le responsable du contrat.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- **Preuve visuelle** : les défauts viennent de la revue d'écrans V11c (`docs/revue/VERIFICATION_V11C_2026-10-27.md`, captures citées dans `docs/revue/captures-v11/`, scripts de pilotage dans `docs/revue/captures-v11/scripts/`, lancés par `xvfb-run -a -s "-screen 0 1600x1000x24" npx playwright test -c docs/revue/captures-v11/scripts/playwright.config.ts pilote-<NN>`). Après correction, relance le pilote concerné, **lis** les nouvelles captures (outil de lecture d'images) et dis ce qui a changé. Ne committe pas de nouvelles captures (dossier hors attribution) : décris-les dans la fiche. Ce n'est pas une recette humaine.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.