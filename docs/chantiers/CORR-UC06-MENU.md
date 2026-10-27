# CORR-UC06-MENU — Assistant d'import : menu « Profil d'outil » sans entrée neutre, aperçu coupé

- **Branche** : `claude/corr-uc06-menu` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-06
- **État** : corrigé et poussé le 2026-10-27 (défauts 9, 10 et 11 en partie ; voir « Demandes au coordinateur ») — lancé par ORCH (vague 34, correction des défauts de la revue d'écrans V11c et de la passe qualité V11q)
- **Estimation** [H] : 1,5 à 3 $

## Mission

La revue V11c (profil Redmine piloté de bout en bout) a relevé, dans l'assistant d'import :

1. (mineur, à risque) Le menu « Profil d'outil » est **prérempli sur « Jira »** sans entrée neutre : appliquer sans regarder applique Jira (les colonnes de Jira ne sont d'ailleurs pas vérifiées à la source, voir `docs/STATUS.md` UC-06). Ajouter une entrée neutre par défaut (« — Choisir un outil — ») qui n'applique aucun profil ; un profil n'est appliqué que sur choix explicite. Captures : `uc06-01-1-correspondances-avant-profil`, `uc06-02-menu-profil-outil`.
2. (mineur) Aperçu : tableau large à défilement horizontal, la colonne « Détails » est coupée à droite ; la décision d'une ligne « Inchangée » affiche tout de même « Mettre à jour (proposé) ». Capture : `uc06-05-apercu-premier-export`, `uc06-08-apercu-second-export`. Corrige l'affichage (largeur ou retour à la ligne de « Détails ») et la décision affichée pour une ligne inchangée **si la lecture du code montre que c'est un défaut d'affichage et non l'action réelle** ; sinon écris ce que tu as trouvé dans « Demandes au coordinateur » sans rien changer.
3. (mineur) Paragraphe d'explication du profil dense, petit et gris ; « Priorité » est « Ne pas importer » tout en affichant « Proposé : Priorité » (capture `uc06-03-profil-applique-haut`). Lisibilité seulement.

**Première étape** : lis `tests/e2e/imports-profils.spec.ts`, `tests/unit/imports-profils.test.ts` et les composants ; essais d'écran écrits d'abord (menu neutre par défaut, aucun profil appliqué sans choix) constatés rouges puis verts ; e2e `imports-profils.spec.ts` et `imports.spec.ts` rejoués verts, deux passes ; pilote `pilote-20-import` relancé, captures 01-1, 02, 03, 05, 08 relues.

**Hors mission** : `src/core/imports/profiles.ts` et les colonnes des profils, `mapping.ts`, `convert.ts`, `plan.ts`, les contrats `imports`, la réplication des imports.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/imports/SavedMappingBar.tsx` (uniquement le menu « Profil d'outil » et son texte d'explication ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/renderer/features/imports/ImportWizard.tsx` (uniquement l'aperçu : largeur de « Détails » et décision affichée d'une ligne inchangée)
- `tests/unit-web/import-profil-neutre.test.ts` (nouveau), `tests/e2e/imports-profils.spec.ts` (uniquement les cas touchés)
- `docs/chantiers/CORR-UC06-MENU.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après `docs/revue/VERIFICATION_V11C_2026-10-27.md` et `VERIFICATION_V11Q1_2026-10-27.md`.

2026-10-27 — Essai `tests/unit-web/import-profil-neutre.test.ts` écrit d'abord, 4 échecs constatés ; menu neutre « — Choisir un outil — » (valeur vide, « Appliquer le profil » inactif tant qu'aucun outil n'est choisi) ; texte d'explication scindé en trois paragraphes lisibles (taille normale pour la consigne) ; aperçu : « Détails » à la ligne et colonnes moins larges, libellé « Mettre à jour (rien à modifier) » pour une ligne inchangée. e2e `imports-profils` (3) et `imports` (4) verts en deux passes ; pilote `pilote-20-import` relancé, captures 01-1, 02, 03, 05, 08 relues (non commitées).
Lecture du code (défaut 10, décision) : `plan.ts` propose « update » pour toute ligne rapprochée ; sans changement de valeur le statut devient « Inchangée » et rien n'est écrit (résultat `unchanged`). L'action réelle est donc bien « aucune écriture » : défaut d'affichage seulement, corrigé par le libellé.

## Demandes au coordinateur

- **Aperçu du second export (`uc06-08`)** : « Détails » reste coupé à droite (défilement horizontal) : la largeur totale du tableau dépend de `imports.css` (`min-width` des colonnes, `select { width: auto }`), hors attribution. Sur le premier export, « Détails » est lisible en entier. À traiter par le responsable de `imports.css` (réduire `.imports-preview .imports-col-*` ou passer le tableau en retour à la ligne).
- **Défaut 11, 2e partie** (« Priorité » = « Ne pas importer » avec « Proposé : Priorité » sous le menu) : c'est le tableau des correspondances de `ImportWizard.tsx` (étape 2), hors du périmètre attribué (aperçu seulement) ; non modifié. Le fait est exact (le profil Redmine ne reconnaît pas « Priorité » comme destination, la suggestion générique la propose) mais la présentation prête à confusion.
- Défaut 12 (boutons « Annuler ce lot… » grisés) : hors mission, non traité.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- **Preuve visuelle** : les défauts viennent de la revue d'écrans V11c (`docs/revue/VERIFICATION_V11C_2026-10-27.md`, captures citées dans `docs/revue/captures-v11/`, scripts de pilotage dans `docs/revue/captures-v11/scripts/`, lancés par `xvfb-run -a -s "-screen 0 1600x1000x24" npx playwright test -c docs/revue/captures-v11/scripts/playwright.config.ts pilote-<NN>`). Après correction, relance le pilote concerné, **lis** les nouvelles captures (outil de lecture d'images) et dis ce qui a changé. Ne committe pas de nouvelles captures (dossier hors attribution) : décris-les dans la fiche. Ce n'est pas une recette humaine.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
