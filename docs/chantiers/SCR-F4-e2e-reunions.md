# SCR-F4 — Adapter l'e2e des réunions à la console de séance

- **Branche** : `claude/scr-f4-e2e-reunions` (depuis `claude/scr-integration`)
- **UC** : UC-30
- **État** : actif — lancé le 2026-10-25 par ORCH (vague 7)
- **Source** : `docs/revue/VERIFICATION_FINALE_SCR_2026-10-25.md` (échec nouveau `tests/e2e/meetings.spec.ts:17`).
- **Estimation** [H] : 10-30 lignes, 0,5 h.

## Mission

`tests/e2e/meetings.spec.ts:17` (« réunion manuelle … ») échoue de façon reproductible : la ligne 89 attend le point n° 2 de `li.meetings-point` avec une zone de texte saisissable, or la console de séance (SCR-S1, `SessionPanel.tsx:25`, `SessionConsole.tsx`) n'affiche plus que le point courant avec Précédent / Suivant ; c'est un comportement **voulu**. Adapte le **test** (jamais le produit) : cliquer « Suivant » avant de saisir les points 2 et 3 et revenir au besoin, contrôler les assertions suivantes qui lisent les trois points, sans affaiblir ce que le test prouve. Lance le fichier via `node scripts/build.mjs` puis `node scripts/run-e2e.mjs tests/e2e/meetings.spec.ts` (et `tests/e2e/scr-seance-compte-rendu.spec.ts` pour vérifier qu'aucun autre parcours n'est affecté).

## Fichiers attribués (seuls modifiables)

- `tests/e2e/meetings.spec.ts`
- `docs/chantiers/SCR-F4-e2e-reunions.md`

## Journal

2026-10-25 — Fiche écrite par ORCH.
2026-10-25 — `meetings.spec.ts` adapté à la console de séance : « Suivant » / « Précédent » avant chaque saisie ou proposition, point courant vérifié (`[data-console-current]`), points non courants contrôlés cachés ; relecture après redémarrage point par point. Aucune assertion retirée. Build + 3 fichiers e2e : 6/6 passés.

## Demandes au coordinateur

(aucune)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 000 tests) : `npx tsc --noEmit` (ou le typecheck du dépôt), le lint, les essais ciblés que tu ajoutes ou touches, et les essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucun code Exempleville/DSI dans le noyau ; réserve, remarque, acteur = pack de méthode, hors de ce chantier. Les méthodes prêtes à l'emploi (empreintes figées) ne changent pas.
- Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
