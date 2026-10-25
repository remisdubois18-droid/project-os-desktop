# SCR-F5 — Sélecteur de l'e2e du Studio après le bouton « objets liés »

- **Branche** : `claude/scr-f5-e2e-studio` (depuis `claude/scr-integration`)
- **UC** : UC-10, UC-07 (Studio)
- **État** : actif — lancé le 2026-10-25 par ORCH (vague 9)
- **Source** : `docs/revue/VERIFICATION_V3_SCR_2026-10-25.md` (échec nouveau `tests/e2e/studio.spec.ts:23`).
- **Estimation** [H] : 5-15 lignes, 0,3 h.

## Mission

`tests/e2e/studio.spec.ts:79` cherche `getByRole('button', { name: 'Ajouter une condition' })` ; SCR-A1 a ajouté `src/renderer/features/studio/WorkflowsEditor.tsx:145` un bouton « Ajouter une condition sur les objets liés » : la recherche par nom est une sous-chaîne, elle trouve maintenant deux boutons (violation du mode strict). Le comportement du produit est voulu : corrige **le test** avec `{ name: 'Ajouter une condition', exact: true }`, et contrôle tout autre sélecteur non exact du même libellé dans `tests/e2e` (liste-les ; ne modifie que `studio.spec.ts` ; si un autre fichier est touché, écris la demande). Lance `node scripts/build.mjs` puis `node scripts/run-e2e.mjs tests/e2e/studio.spec.ts` et vérifie que les étapes suivantes du parcours (simulation, nouvelle version) passent.

## Fichiers attribués (seuls modifiables)

- `tests/e2e/studio.spec.ts`
- `docs/chantiers/SCR-F5-e2e-studio.md`

## Journal

2026-10-25 — Fiche écrite par ORCH.
2026-10-25 — `studio.spec.ts:79` : sélecteur rendu exact (`exact: true`). Aucun autre sélecteur « Ajouter une condition » dans `tests/e2e`. `npm ci`, `node scripts/build.mjs` puis `node scripts/run-e2e.mjs tests/e2e/studio.spec.ts` : 3 réussis sur 3, dont le parcours 2 en entier (simulation et nouvelle version comprises).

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
