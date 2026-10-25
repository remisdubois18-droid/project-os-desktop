# SCR-V — Vérification complète de l'assemblage séance + compte rendu

- **Branche** : `claude/scr-v-verification` (depuis `claude/scr-integration`)
- **UC** : UC-10, UC-30, UC-31, UC-32 (preuve d'intégration, CLAUDE.md « Restitution »)
- **État** : actif — lancé le 2026-10-25 par ORCH
- **Estimation** [H] : 1-2 h d'agent surtout d'attente de tests.

## Mission

Prouver ou infirmer que l'assemblage `claude/scr-integration` (SCR-A1, A1b, A2, A2b, A3, A4, A5) ne casse rien.
1. `npm ci --ignore-scripts` si besoin ; `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`.
2. **Suite complète** (`npm run test` ou la commande de test du dépôt) sur l'assemblage **et** sur sa base `claude/orchestration-base` ; compare : seuls comptent les échecs **nouveaux** sur l'assemblage (les échecs d'environnement connus — Windows, micro, LibreOffice, réseau — sont listés à part avec preuve qu'ils échouent aussi sur la base).
3. Essais e2e des réunions (`tests/e2e/meetings.spec.ts` et ceux qui touchent la clôture, le compte rendu, les transitions) si l'environnement le permet (Playwright et Chromium sont préinstallés ; n'installe rien) ; dis clairement ce qui n'a pas pu tourner et pourquoi.
4. Pour chaque régression nouvelle : la cause (fichier:ligne), et le correctif **minimal** s'il est dans un fichier déjà modifié par ces chantiers (`git diff --name-only origin/claude/orchestration-base...HEAD`) ; sinon seulement la demande au coordinateur.
5. Écris `docs/revue/VERIFICATION_SCR_2026-10-25.md` : commandes, comptes (passés/échoués/ignorés), liste des échecs nouveaux vs connus, limites. Rien d'inventé : colle les sorties réelles résumées.

## Fichiers attribués (seuls modifiables)

- `docs/revue/VERIFICATION_SCR_2026-10-25.md`
- `docs/chantiers/SCR-V-verification.md`
- correctifs de régression : uniquement dans les fichiers déjà modifiés par SCR-A1 à SCR-A5 (voir `git diff --name-only`), journalisés dans la fiche

## Journal

2026-10-25 — Fiche écrite par ORCH.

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
