# SCR-E3 — Parcours e2e de la séance et du compte rendu

- **Branche** : `claude/scr-e3-e2e` (depuis `claude/scr-integration`)
- **UC** : UC-30, UC-32
- **État** : actif — lancé le 2026-10-25 par ORCH (vague 5, en parallèle)
- **Source** : limite relevée par SCR-S1 et SCR-V : écrans jamais essayés
- **Estimation** [H] : 2-3 h

## Mission

Écrire et lancer un parcours de bout en bout (Playwright via `node scripts/run-e2e.mjs`, application réelle sous Linux) qui remplace l'essai à la main des écrans jamais essayés : créer une méthode d'essai avec type « Réserve » et une section de compte rendu `items` ; réunion avec participants ; saisie rapide d'une réserve en séance (SCR-S1) ; panneau console (point suivant, minuteur) ; clôture refusée tant que des présences ne sont pas qualifiées puis acceptée ; brouillon présent après clôture sans rien ouvrir ; publication ; export HTML et Word (pièce jointe + chemin choisi hors espace). Prends des captures dans le dossier d'essai si le gabarit des e2e le prévoit. **Tu ne corriges pas le produit** : chaque défaut trouvé est consigné avec cause probable (fichier:ligne), reproduction et capture dans `docs/revue/E2E_SEANCE_2026-10-25.md` ; les défauts seront traités par des sessions séparées. Dis clairement ce qui n'a pas pu être exercé.

## Fichiers attribués (seuls modifiables)

- `tests/e2e/scr-seance-compte-rendu.spec.ts`
- `docs/revue/E2E_SEANCE_2026-10-25.md`
- `docs/chantiers/SCR-E3-e2e.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A).
2026-10-25 — SCR-E3 : essai `scr-seance-compte-rendu.spec.ts` écrit et vert (3 passages) ; rapport `docs/revue/E2E_SEANCE_2026-10-25.md` (2 défauts mineurs, limites). Aucun fichier de `src/` modifié.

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
