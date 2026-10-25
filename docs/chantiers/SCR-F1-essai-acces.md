# SCR-F1 — Mise à jour de l'essai d'accès aux canaux de réunion

- **Branche** : `claude/scr-f1-essai-acces` (depuis `claude/scr-integration`)
- **UC** : UC-30, UC-32, UC-36 (essai d'accès)
- **État** : terminé, poussé — lancé le 2026-10-25 par ORCH
- **Source** : `docs/revue/VERIFICATION_SCR_2026-10-25.md` (deux échecs nouveaux, côté test seulement).
- **Estimation** [H] : 20-40 lignes, 0,5 h.

## Mission

Deux essais de `tests/integration/acces-canaux-reunion.test.ts` échouent parce que le comportement voulu a changé ; corrige **le test**, jamais l'assertion de sécurité :
1. **G1** (~ligne 970) : la méthode `meetings.exportMinutes` (ajoutée par SCR-A5, `src/core/access/catalog.ts:271`) n'est pas classée dans `CHANNELS` (liste fermée voulue). Classe-la comme la lecture d'un compte rendu publié (droit `meetings`, portée `item('meetingId')`) et vérifie dans le catalogue que c'est bien sa classe réelle ; si le classement exact te paraît faux, écris-le en demande au coordinateur sans l'inventer.
2. **C8** (~ligne 802, `items.transition … to: 'tenue'`) : le contrôle de clôture de SCR-A2 (`src/core/meetings/closure.ts`) refuse la clôture quand des présences ne sont pas qualifiées. Dans le test, qualifie la présence des participants (`meetings.updateParticipant`) avant la transition, sans affaiblir ce que l'essai prouve (accès). Ajoute si utile un cas qui prouve le refus avec présences inconnues.
Lance le fichier seul, puis les essais d'accès et de réunions voisins (`tests/integration/acces-*.test.ts`, `meetings*.test.ts`) pour vérifier qu'il n'y a pas d'autre échec nouveau.

## Fichiers attribués (seuls modifiables)

- `tests/integration/acces-canaux-reunion.test.ts`
- `docs/chantiers/SCR-F1-essai-acces.md`

## Journal

2026-10-25 — Fiche écrite par ORCH.
2026-10-25 — G1 : `meetings.exportMinutes` classé `minutes` dans CHANNELS (catalogue : lecture, droit `meetings`, `item('meetingId')`, vérifié).
2026-10-25 — C8 : refus de clôture avec présences inconnues prouvé, puis présences qualifiées via `meetings.updateParticipant` avant `tenue` ; aucune assertion de sécurité modifiée.
2026-10-25 — Vérifié : fichier seul 34/34 ; `acces-*` + `meetings*` 25 fichiers, 290/290 ; `npm run typecheck` sans erreur.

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
