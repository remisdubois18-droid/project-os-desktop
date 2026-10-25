# Vérification V3 de l'assemblage SCR (tête a19d9216) — 2026-10-25

Chantier SCR-V3. Assemblage : `claude/scr-integration` (a19d9216, F4 intégrée), branche de travail `claude/scr-v3-verification-finale`. Linux x64, Node 22.22.0, `npm ci --ignore-scripts`. Référence : `VERIFICATION_FINALE_SCR_2026-10-25.md` (7 échecs vitest OneNote, 1 e2e OneNote, `meetings.spec.ts:17`). La base n'a pas été ré-exécutée. Les sorties brutes sont restées dans le scratchpad de la session, hors dépôt.

## Résultat

- **Vitest : 7 échecs, tous OneNote (les 7 connus). Aucun échec nouveau.**
- **E2E : 170 essais sur les 121 fichiers de `tests/e2e` : 163 passés, 2 échoués, 5 ignorés.**
  - `documents-one.spec.ts:18` : OneNote, connu.
  - **`studio.spec.ts:23` : échec NOUVEAU** (voir ci-dessous). Rejoué seul : même échec, reproductible.
- `meetings.spec.ts:17` passe désormais (correctif SCR-F4 confirmé).

## Commandes et sorties

| Commande | Résultat |
|---|---|
| `npm ci --ignore-scripts` | ok |
| `npm run typecheck` | exit 0 |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes » |
| `node scripts/controle/check-overlaps.mjs --statique` | exit 0, « aucun chevauchement trouvé » |
| `node scripts/build.mjs` | exit 0 (`dist/`, 26 paquets) |
| `npx vitest run` (complet, résumé final lu) | Test Files : 4 échoués, 588 passés, 3 ignorés (595). Tests : **7 échoués**, 6 310 passés, 5 « expected fail », 141 ignorés (6 463). 800 s |
| `node scripts/run-e2e.mjs --reporter=list` (tous les fichiers) | 163 passés, 2 échoués, 5 ignorés (13,2 min, 1 worker) |

## Échecs vitest (7), connus : lecteur OneNote facultatif absent

`tests/integration/documents-one.test.ts` (4), `tests/integration/formats-pieces.test.ts` (faux ONE), `tests/unit/formats-pieces.test.ts` (ONE lecteur asynchrone), `tests/unit/formats-matrix.test.ts` (preuves ONE manquantes).

## Échec e2e nouveau : `tests/e2e/studio.spec.ts:23`

- Erreur : violation du mode strict Playwright à `tests/e2e/studio.spec.ts:79` : `getByRole('button', { name: 'Ajouter une condition' })`, dans le groupe « Transition En cours → En validation », trouve deux boutons.
- Cause : SCR-A1 (commit 1b4571b) a ajouté, dans `src/renderer/features/studio/WorkflowsEditor.tsx:145`, le bouton « Ajouter une condition sur les objets liés ». Le nom accessible Playwright est une recherche de sous-chaîne (non exacte) : il correspond désormais aussi à ce bouton. Le comportement de l'application est voulu ; le défaut est dans le sélecteur du test.
- Pas de correctif : `tests/e2e/studio.spec.ts` ne figure pas parmi les 100 fichiers modifiés par SCR (`git diff --name-only origin/claude/orchestration-base...HEAD`). Changer le libellé du bouton serait la mauvaise réponse.
- **Demande consignée** : au responsable des e2e du Studio, remplacer à la ligne 79 par `{ name: 'Ajouter une condition', exact: true }` (et contrôler tout autre sélecteur non exact du même libellé dans `tests/e2e`).

## Ignorés (5) : composants facultatifs absents ici

`extensions-host.spec.ts:293` (bac à sable réel, utilisateur non root désigné absent), `imports-access.spec.ts:25` (Access), `imports-odb.spec.ts:24` ×2 (ODB, bwrap interne), `vault.spec.ts:89` (trousseau DPAPI, Windows).

## Limites

- Le test `studio.spec.ts:23` s'arrête à la ligne 79 : les étapes suivantes du parcours (simulation, nouvelle version) ne sont pas prouvées de bout en bout tant que le sélecteur n'est pas corrigé.
- Composants facultatifs (OneNote, Access/ODB, bac à sable, DPAPI/Windows) non qualifiés ici.
- La base n'a pas été ré-exécutée ; la comparaison s'appuie sur le rapport précédent.
- Vitest et e2e ont été lancés l'un après l'autre (pas de charge concurrente).
