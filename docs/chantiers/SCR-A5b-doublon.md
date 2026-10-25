# SCR-A5b — Export du compte rendu : une seule pièce par version et format

- **Branche** : `claude/scr-a5b-doublon` (depuis `claude/scr-integration`)
- **UC** : UC-32
- **État** : actif — lancé le 2026-10-25 par ORCH (vague 5, en parallèle)
- **Source** : limites du journal de `docs/chantiers/SCR-A5-export.md`
- **Estimation** [H] : 0,5-1 h

## Mission

Limite signalée par SCR-A5 : deux « Ranger dans la réunion » simultanés de la même version et du même format pourraient créer deux pièces jointes. Rends l'opération idempotente et sûre : une seule pièce `CR-<référence>-v<n>.<ext>` par version et format, la seconde demande rend la pièce existante (ou une erreur claire), y compris en exécutions concurrentes. Essai d'intégration qui lance deux rangements en parallèle. Ne change ni l'export vers un chemin choisi ni les formats.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/meetings/minutes-export.ts`
- `tests/integration/scr-a5b-doublon.test.ts`
- `docs/chantiers/SCR-A5b-doublon.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A).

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
