# F7c — E2E du réglage du dossier partagé de l'entreprise (P4B)

- **Branche** : `claude/f7c-e2e-dossier-partage` (depuis `claude/scr-integration`)
- **UC** : UC-02, UC-23
- **État** : livré et poussé le 2026-10-25 (e2e vert 2 fois de suite, aucun défaut produit constaté) — en attente de la revue de la coordination
- **Source** : `docs/revue/VERIFICATION_V5B_2026-10-25.md` (« Sans aucun e2e : dossier partagé de l'entreprise »), `docs/chantiers/P4B-dossier-partage.md` (limites : « pas d'essai e2e de l'écran lui-même »)
- **Estimation** [H] : 2-3 h d'agent.

## Mission

CLAUDE.md : « un écran seul ou un test simulé ne clôt pas un cas d'usage ». Le réglage « Dossier des documents » de P4B (`src/renderer/features/documents/FolderSettings.tsx`, méthodes `documents.getFolder/setFolder/checkFolder`) n'a que des essais d'intégration. Écris **un e2e Electron** (`tests/e2e/documents-dossier-partage.spec.ts`), sur le modèle des e2e existants de documents (`documents.spec.ts`, `documents-exemple.spec.ts`) et de `sauvegarde-programmee.spec.ts` pour le choix d'un dossier sans dialogue natif (regarde comment ils contournent `shell.chooseDirectory` ; n'invente pas de pont de test sans l'avoir trouvé dans le code). Parcours : ouvrir l'écran de réglage → régler un dossier temporaire (« partage ») → créer ou importer un document → vérifier **sur le disque** que le fichier est dans ce dossier et que l'écran le dit → contrôler un dossier inaccessible (message en français clair) → retirer le réglage → l'état revient à « copie locale ». Si le parcours révèle un défaut du produit : **ne le corrige pas**, consigne-le (reproduction minimale) dans « Demandes au coordinateur » ; l'essai reste vert sur ce qui marche et le défaut est décrit à part. Si le dialogue natif ou l'écran rend le parcours impossible à automatiser, dis exactement quelle partie n'est pas couverte.

## Fichiers attribués (seuls modifiables)

- `tests/e2e/documents-dossier-partage.spec.ts` (uniquement ce fichier nouveau, pour le réglage « Dossier des documents » ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/chantiers/F7c-e2e-dossier-partage.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A). F7d renomme en parallèle le paramètre `folder` en `folderPath` des méthodes `documents.setFolder`/`checkFolder` : l'e2e passe par l'écran, il n'est pas touché ; si tu appelles ces méthodes directement, ne le fais pas (utilise l'écran).

2026-10-25 — F7c : `tests/e2e/documents-dossier-partage.spec.ts` écrit (parcours par l'écran uniquement, aucun appel direct à `documents.setFolder/checkFolder`). Dialogue natif contourné comme `documents.spec.ts` (`dialog.showOpenDialog` simulé dans le processus principal, pont existant, rien inventé).
2026-10-25 — Vérifié : `npm ci`, `node scripts/build.mjs`, `node scripts/run-e2e.mjs tests/e2e/documents-dossier-partage.spec.ts` : 1/1 vert, relancé une seconde fois : 1/1 vert (stable) ; `tsc -p tsconfig.node.json` sans erreur. Suite complète non lancée (consigne).

## Couverture (UC-02, UC-23)

Modèle publié → écran « Dossier des documents » (état par défaut : copie locale) → dossier situé dans l'espace refusé (message en français, réglage inchangé) → dossier « partage » réglé (1 fichier copié, empreinte vérifiée, « joignable », vérifié sur le disque) → document généré : copie de travail et version 1 dans le partage, aucun fichier dans l'espace → l'écran dit « pas inclus dans les sauvegardes » → partage renommé : « dossier injoignable », bandeau « rien n'est écrit dans l'espace à la place », génération refusée (« …dans le dossier des documents, qui est injoignable »), rien écrit dans l'espace, pas de second document → partage rétabli, contrôle « joignable » → « Ranger de nouveau les documents dans l'espace » : état « copie locale », fichiers du document de nouveau dans l'espace, rien supprimé dans le partage.

Non couvert : dialogue natif réel (simulé), Windows (UNC, droits d'un vrai partage, casse, chemins longs), deux postes sur le même partage (intégration seulement), ouverture d'un document par l'éditeur du poste depuis le partage, sauvegarde/restauration avec dossier réglé (intégration seulement).

## Demandes au coordinateur

Aucune demande. Aucun défaut du produit révélé par le parcours. Remarque (non-défaut) : `node scripts/build.mjs` exige `npm ci` préalable dans un conteneur neuf ; `eslint` direct sur le fichier échoue sur la configuration du dépôt (migration ESLint), `tsc` passe.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>`.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Ne jamais affaiblir une assertion de sécurité : si un refus attendu n'a plus lieu par décision voulue, déplace l'assertion sur une écriture qui reste interdite et prouve-le par une sonde avant/après.
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
