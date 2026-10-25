# SCR-A1c — Validation de condition « objets liés » dans les packs

- **Branche** : `claude/scr-a1c-packs` (depuis `claude/scr-integration`)
- **UC** : UC-10, UC-14
- **État** : terminé (à intégrer) — lancé le 2026-10-25 par ORCH (vague 5, en parallèle)
- **Source** : point ouvert de SCR-A1b (journal de `docs/chantiers/SCR-A1b-suites.md`)
- **Estimation** [H] : 0,5-1 h

## Mission

Dans `src/core/packs/format.ts`, `workflowElementIssues` contrôle un workflow de pack seul dans une méthode d'essai de clé `pack.essai` ; `method-validation.ts` saute donc les citations d'une condition `linked` pour cette clé (constante `PACK_PROBE_KEY`, SCR-A1b). Remplace ce repérage par clé par une **option explicite** passée à la validation (par exemple `skipLinkedCitations`), retire `PACK_PROBE_KEY`, et prouve par essai : un pack contenant une condition `linked` est accepté à l'import/export ; une méthode normale dont la condition `linked` cite un type ou un état inexistant est toujours refusée. Les empreintes de packs et méthodes prêtes à l'emploi ne changent pas.

## Fichiers attribués (seuls modifiables)

- `src/core/packs/format.ts`
- `src/core/domain/method-validation.ts`
- `tests/unit/method-validation-linked.test.ts`
- `tests/unit/packs-linked.test.ts`
- `docs/chantiers/SCR-A1c-packs.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A).
2026-10-25 — `PACK_PROBE_KEY` retiré ; option `ValidationOptions.skipLinkedCitations` ajoutée à `validateMethodDefinition`, passée uniquement par `workflowElementIssues`.
2026-10-25 — Essais ajoutés (`packs-linked`, `method-validation-linked`) ; typecheck, lint:boundaries, essais ciblés et `builtin-frozen` verts ; relecture adversariale faite (`forbidLinked` et contrôles de champs inchangés).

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
