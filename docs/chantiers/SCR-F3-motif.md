# SCR-F3 — Motif de correction affiché seulement quand il y a quelque chose à publier

- **Branche** : `claude/scr-f3-motif` (depuis `claude/scr-integration`)
- **UC** : UC-30, UC-32
- **État** : terminé, poussé — lancé le 2026-10-25 par ORCH (vague 6, en parallèle)
- **Source** : `docs/revue/E2E_SEANCE_2026-10-25.md`
- **Estimation** [H] : 10-30 lignes, 0,5 h.

## Mission

Défaut E3-2 de `docs/revue/E2E_SEANCE_2026-10-25.md` : après une première publication, le champ « Motif de la correction * » reste affiché et obligatoire alors que « Aucune différence : rien à publier » et que le bouton est désactivé. Cause probable : `isCorrection` suffit à montrer le champ (`src/renderer/features/meetings/MinutesPanel.tsx:163`) sans tenir compte de `nothingToPublish` (`:51`). Corrige : le champ n'apparaît (et n'est obligatoire) que s'il y a une différence à publier ; la règle « motif obligatoire dès la 2e version » côté service ne change pas. Essai de composant (unit-web) pour les deux cas ; ne touche à aucun autre comportement du panneau (export, génération, empreinte).

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/meetings/MinutesPanel.tsx`
- `tests/unit-web/minutes-motif.test.ts`
- `docs/chantiers/SCR-F3-motif.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A).
2026-10-25 — SCR-F3 : `MinutesPanel.tsx` n'affiche le champ « Motif de la correction » que si `isCorrection && !nothingToPublish` ; règle du service inchangée. Essai `tests/unit-web/minutes-motif.test.ts` (3 cas : 1re publication, version sans différence, brouillon modifié). Vérifié : sans le correctif le cas « sans différence » échoue ; `npm run typecheck`, `lint:boundaries` et `tests/unit-web` OK.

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
