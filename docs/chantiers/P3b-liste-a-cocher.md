# P3b — Liste à cocher libre sur une action

- **Branche** : `claude/p3b-liste-a-cocher` (depuis `claude/scr-integration`)
- **UC** : UC-31, transversal
- **État** : actif — lancé le 2026-10-25 par ORCH (vague 13)
- **Source** : `CADRAGE_P3-RAPPELS.md` + `REVUE_P3-RAPPELS.md` ; RC-14, RC-15
- **Estimation** [H] : 5-8 h d'agent.

## Mission

RC-14/RC-15. Au lancement, après ouverture d'un espace, si un élément est en retard ou une décision attendue (valeurs de `computeCockpit` via `loadMyWork`, aucune règle nouvelle, projets lisibles seulement), le shell appelle `shell.notifyDesktop {overdue, decisions}` (entiers bornés, aucun texte). Le processus principal compose « N éléments en retard, M décisions attendues » (nombres seulement), émet une `Notification` Électron, une fois par lancement ; clic = fenêtre au premier plan. Réglage « Rappels de bureau » dans `settings.json` (`.default(true)`, ancien fichier relu sans perte), jamais synchronisé. Notification non prise en charge : `{shown:false}`, dit à l'écran. Ni mail, ni service, ni planification, ni modification de `MyWorkPage.tsx`/`data.ts`. Preuve exigée : essai unitaire (texte, entiers, garde par lancement, ancien `settings.json`), essai du contrat/catalogue de droits, e2e Électron avec double injecté (retard → appel unique), typecheck, lint:boundaries. Dire : affichage OS non vérifié.

Décision par défaut retenue (non bloquante) : table répliquée `checklist_items` (portée projet, patron `meeting_agenda`), plutôt qu'un champ de méthode. P1a est intégrée ; les fichiers partagés ne se modifient qu'en ajout.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/checklists/**`
- `src/core/contracts/api/checklists.ts`
- `src/renderer/features/checklists/**`
- `tests/integration/checklists.test.ts`
- `tests/integration/checklists-deux-postes.test.ts`
- `tests/e2e/checklist.spec.ts`
- `src/backend/modules/registry.ts` (uniquement une ligne ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/access/catalog.ts` (uniquement les entrées `checklist.*` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/access/partial-write.ts` (uniquement les entrées `checklist.*` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/sync/recovery-fields.ts` (uniquement les entrées `checklist.*` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/contracts/api/index.ts` (uniquement l'export ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/journal/action-labels.ts` (uniquement les libellés ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/renderer/features/projects/ItemEditor.tsx` (uniquement le bloc « Liste à cocher » et le compteur ; passage accordé le 2026-10-25 par ORCH, P-6)
- `tests/unit/migrations-frozen.test.ts` (uniquement la migration `checklists.0001` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/CONTRACTS.md` (uniquement la ligne du journal ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/chantiers/P3b-liste-a-cocher.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A ; mission corrigée par la contre-revue indépendante lorsqu'elle existe). Passages accordés (P-6) sur les fichiers de chantiers à l'arrêt ; P1a, P3a, P8a sont intégrées dans `claude/scr-integration` ; COM-1a est en cours et partage `catalog.ts`, `CONTRACTS.md`, `migrations-frozen.test.ts` : modifications en ajout seulement, la coordination résout les conflits d'ajout.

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
