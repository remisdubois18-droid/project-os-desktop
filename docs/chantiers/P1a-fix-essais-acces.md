# P1a-fix — Essais d’accès en échec après P1a + P3a : retard de test ou régression ?

- **Branche** : `claude/p1a-fix-essais-acces` (depuis `claude/scr-integration`)
- **UC** : UC-36, UC-08
- **État** : actif — lancé le 2026-10-25 par ORCH (vague 13)
- **Source** : Vérification ORCH de l'assemblage après fusion de P1a, P3a, P8a (6 échecs)
- **Estimation** [H] : 1-3 h d'agent.

## Mission

Six essais échouent sur l'assemblage `claude/scr-integration` (tête après fusion de P1a, P3a, P8a). Pour CHACUN, détermine avec preuve (fichier:ligne, comparaison avec le comportement avant P1a : `git stash`/worktree sur `claude/scr-integration~` ou lecture du diff `git diff 933ad7fc..HEAD`) s'il s'agit d'un **test en retard** sur un changement voulu ou d'une **régression de sécurité/comportement du produit**, puis corrige en conséquence : (1) `tests/unit/access.test.ts` « liste des méthodes toujours permises » : 66 > plafond 65 (P3a ajoute `shell.notifyDesktop`, toujours permise, poste sans donnée d'espace : relever le plafond à la valeur juste et vérifier que P1a n'ajoute aucune méthode « toujours permise » en plus) ; (2) `tests/integration/access.test.ts` « parcours complet » : la liste des rôles contient maintenant les 3 rôles système `systeme-lecture`, `systeme-modification`, `systeme-proprietaire` (changement voulu de P1a : adapter l'attente) ; (3) « refus par défaut : un compte sans attribution… » ; (4) « anti-blocage, rôle attribué non supprimable… » (message « Changement refusé : le projet «… » au lieu d'une erreur VALIDATION attendue) ; (5) « appels imbriqués d'un module… » ; (6) `tests/integration/acces-copies.test.ts` « sans port stationCopies : refus partout, copies ignorées » : un refus FORBIDDEN attendu n'a plus lieu. Les cas (3), (4), (5), (6) sont PRIORITAIRES : un refus qui disparaît peut être une fuite introduite par `anyAccount`/le rôle Propriétaire (P1a). Si c'est une régression produit, corrige le produit dans les fichiers de P1a (liste ci-dessous) avec un essai qui échoue avant/passe après, sans affaiblir la règle de sécurité ; si c'est un retard de test, adapte le test sans affaiblir l'assertion de sécurité. Rends le tableau : essai, verdict (retard / régression), preuve, correctif. Lance ensuite `tests/integration/acces*`, `access*`, `partage-projet*`, `tests/unit/access*` et le e2e `partage-projet` (build d'abord).



## Fichiers attribués (seuls modifiables)

- `tests/integration/access.test.ts` (uniquement la mise à jour des attentes après le partage de projet ; passage accordé le 2026-10-25 par ORCH, P-6 ; chantier d'origine à l'arrêt, sans commit non intégré sur ce fichier)
- `tests/integration/acces-copies.test.ts`
- `tests/unit/access.test.ts` (uniquement la mise à jour des attentes après le partage de projet ; passage accordé le 2026-10-25 par ORCH, P-6 ; chantier d'origine à l'arrêt, sans commit non intégré sur ce fichier)
- `src/core/access/decision.ts` (uniquement correctif de régression éventuel du partage de projet (P1a), avec essai rouge puis vert ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/access/catalog.ts` (uniquement correctif de régression éventuel du partage de projet (P1a), avec essai rouge puis vert ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/access/sharing.ts` (uniquement correctif de régression éventuel du partage de projet (P1a), avec essai rouge puis vert ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/access/service.ts` (uniquement correctif de régression éventuel du partage de projet (P1a), avec essai rouge puis vert ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/access/sharing.ts` (uniquement correctif de régression éventuel du partage de projet (P1a), avec essai rouge puis vert ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/access/index.ts` (uniquement correctif de régression éventuel du partage de projet (P1a), avec essai rouge puis vert ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/core/projects.ts` (uniquement correctif de régression éventuel du partage de projet (P1a), avec essai rouge puis vert ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/chantiers/P1a-fix-essais-acces.md`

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
