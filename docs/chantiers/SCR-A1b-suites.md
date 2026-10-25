# SCR-A1b — Suites de SCR-A1 : validation de la condition « objets liés », tableur, contrat

- **Branche** : `claude/scr-a1b-suites` (depuis `claude/scr-integration`)
- **UC** : UC-10
- **État** : livré sur la branche, en attente d'intégration (2026-10-25) — voir Journal et Demandes au coordinateur
- **Source** : « Demandes au coordinateur » de `docs/chantiers/SCR-A1-condition-objets-lies.md` (demandes 1 à 4), reprises ici en un petit chantier.
- **Estimation** [H] : 60-100 lignes, 1 h.

## Mission

1. `src/core/domain/method-validation.ts` : valider qu'une condition `linked` cite un type existant, un champ `reference` de ce type (ou un genre de lien valide), des états du workflow de ce type, et qu'elle n'apparaît que dans les conditions de transition (ailleurs elle échoue toujours : « non évaluable » — la méthode doit être refusée à la validation avec un message clair).
2. `src/backend/modules/connectors/service.ts` (~ligne 1251, appel de `planSheetSync`) : passer `projectLinks` (liens du projet) pour que la condition `linked` par genre de lien fonctionne dans le tableur ; un seul appel, rien d'autre dans ce fichier.
3. `docs/CONTRACTS.md` : entrée au journal du contrat (condition `linked`, additive, formatVersion inchangé).
4. Vérifier que `src/core/packs/remap.ts` et `src/core/studio/condition-builder.ts` (touchés par A1) restent cohérents : export/import de pack avec une condition `linked` conserve les clés du type lié ; essai.

Question laissée au propriétaire, ne pas trancher : droits — les objets liés illisibles par le compte comptent dans le contrôle (choix actuel de A1).

## Fichiers attribués (seuls modifiables)

- `src/core/domain/method-validation.ts`
- `src/backend/modules/connectors/service.ts` (uniquement l'appel à `planSheetSync`)
- `src/core/packs/remap.ts`
- `src/core/studio/condition-builder.ts`
- `docs/CONTRACTS.md`
- `tests/unit/method-validation-linked.test.ts`
- `tests/integration/scr-a1b-linked-sheet.test.ts`
- `docs/chantiers/SCR-A1b-suites.md`

## Journal

2026-10-25 — Fiche écrite par ORCH. `connectors/service.ts` : passage accordé (CF en arrêt général, appel à `planSheetSync` seulement).
2026-10-25 — `method-validation.ts` : validation de `linked` (type, champ `reference`, états, champ `filled`, `count` ≥ 1) dans les transitions ; refus hors transition (contrôles, prérequis de jalon/clôture, formules `if`).
2026-10-25 — `connectors/service.ts` : un seul ajout, `projectLinks: this.s.links.list({ projectId })` à l'appel de `planSheetSync`.
2026-10-25 — `docs/CONTRACTS.md` : entrée au journal (additif, `formatVersion` inchangé).
2026-10-25 — `remap.ts` et `condition-builder.ts` : aucun changement nécessaire (clés du type lié conservées) ; essai d'export/lecture/remappage de pack dans `tests/unit/method-validation-linked.test.ts`.
2026-10-25 — Essais : `tests/unit/method-validation-linked.test.ts` (4), `tests/integration/scr-a1b-linked-sheet.test.ts` (1, échoue sans le correctif de `service.ts`). Relecture adversariale faite (2 retouches).

## Demandes au coordinateur

1. **`src/core/packs/format.ts`** (hors liste) : `workflowElementIssues` contrôle un workflow de pack seul, dans une méthode d'essai de clé `pack.essai` où le type lié n'existe pas. Pour ne pas refuser tout pack contenant une condition `linked`, `method-validation.ts` saute la vérification des citations (type, état, champ) pour cette clé (constante `PACK_PROBE_KEY`). Mieux : que `format.ts` passe une option explicite à la validation, puis retirer ce repérage par clé. Responsable : UC10.studio-workflows (registre).
2. **Question de droits laissée au propriétaire** (non tranchée) : les objets liés illisibles par le compte comptent dans le contrôle (choix actuel de SCR-A1).

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 000 tests) : `npx tsc --noEmit` (ou le typecheck du dépôt), le lint, les essais ciblés que tu ajoutes ou touches, et les essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucun code Exempleville/DSI dans le noyau ; réserve, remarque, acteur = pack de méthode, hors de ce chantier. Les méthodes prêtes à l'emploi (empreintes figées) ne changent pas.
- Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
