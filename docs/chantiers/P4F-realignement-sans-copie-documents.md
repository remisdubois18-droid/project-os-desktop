# P4F — Dossier partagé : le réalignement ne recrée plus de copie locale des documents (défaut D1 de P4E)

- **Branche** : `claude/p4f-realignement-sans-copie-documents` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-25, UC-42
- **État** : réalisé le 2026-10-26, poussé sur la branche (en attente d'intégration par ORCH)
- **Source** : défaut D1 de `docs/chantiers/P4E-dossier-copie-realignement.md` (essai `it.fails` dans `tests/integration/dossier-partage-realignement.test.ts`) ; décision D-44 (dossier partagé) ; `docs/chantiers/P4B-dossier-partage.md` (limite « copie locale inutilisée »)
- **Estimation** [H] : 2 à 5 $.

## Mission

**Défaut établi par P4E** : après un réalignement de la copie locale sur la portée du compte (R-48), la copie du poste **recrée `files/documents/**`** dans l'espace local pour le projet gardé (documents et modèles), même avec un « Dossier des documents » réglé pour cet espace et même si la copie locale avait été retirée avant. Cause établie : le point sert l'état réduit avec les fichiers de documents de son propre espace. Effets : (a) la lecture ne change pas (le réglage décide) ; (b) la copie parasite est sauvegardée et vieillit en silence ; (c) elle **masque un réglage manquant** : l'espace s'ouvre sur elle sans rien dire.

**Correction proposée par P4E, à vérifier avant de l'adopter** : dans la préparation du réalignement (`src/backend/modules/sync/realign.ts`, éventuellement `reduced.ts`), ne pas reporter ni installer `files/documents/**` pour un poste dont le réglage `documentsFolders[idEspace]` est posé (même logique que `skipDocuments` de `src/backend/workspace/integrity.ts`). Ne change rien pour un poste sans réglage. Le réglage du poste est lisible par le service d'espace (voir comment `documentsFolderOf` est passé au gestionnaire d'espaces, `backend-app.ts`) : n'ajoute le câblage que s'il manque, en une ligne.

**Hors mission** : tout changement du point (`sync-server/**`), de la réplication des documents entre postes, du format du journal, de la règle d'écriture du dossier partagé, la restauration en copie (P4G).

**Première étape** : lis `P4E-dossier-copie-realignement.md` (D1) et l'essai `dossier-partage-realignement.test.ts`, puis `realign.ts`, `reduced.ts`, `integrity.ts` (`skipDocuments`). Si la correction proposée ne suffit pas ou touche une migration ou le format du journal, **arrête** et écris pourquoi.

**Preuve exigée** : l'essai `it.fails` de P4E passé en `it` et vert (c'est le rouge d'abord : il est « attendu en échec » sur la base) ; un second essai : sans réglage du dossier, le réalignement garde le comportement actuel (copie locale servie, rien ne change) ; essais voisins `sync-realign*.test.ts`, `documents-dossier-*.test.ts`, `backup-dossier-documents.test.ts` verts ; `typecheck`, `lint:boundaries`. Pas de suite complète.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/sync/realign.ts`, `src/backend/modules/sync/reduced.ts` (uniquement le report de `files/documents/**` pour un poste dont le dossier est réglé ; zone SD, passage accordé le 2026-10-26 par ORCH, P-6)
- `src/backend/app/backend-app.ts` (uniquement une ligne de câblage du réglage, si elle manque)
- `tests/integration/dossier-partage-realignement.test.ts` (passage de l'essai `it.fails` à `it`, un essai de plus), essais voisins `tests/integration/sync-realign*.test.ts` (uniquement si une attente épinglait la copie recréée)
- `docs/guide/08-documents-modeles.md` (uniquement la phrase sur la copie locale inutilisée après réalignement)
- `docs/chantiers/P4F-realignement-sans-copie-documents.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B) après la fusion de P4E (`3c8b0b65`). Parallèle à P4G et REP-IMP-2 (fichiers disjoints sauf `backend-app.ts`, une ligne chacun au plus).

2026-10-26 — Lecture de la fiche P4E, de l'essai, de `realign.ts` / `reduced.ts` / `integrity.ts`. Cause confirmée : la copie préparée est restaurée depuis l'archive du point avec ses `files/documents/**`. `reduced.ts` et `backend-app.ts` inchangés (le réglage est lisible par `ctx.app.settings`, aucun câblage).
2026-10-26 — Correction dans `realignWorkspaceInner` : si `documentsFolders[idEspace]` est posé, `files/documents` de la copie préparée est retiré avant le report (compté dans `servedFilesDropped`). Sans réglage : inchangé. Ni migration ni format du journal touchés.
2026-10-26 — Essais : `it.fails` passé en `it` (rouge constaté sur la base, vert corrigé) ; essai ajouté « sans réglage » ; voisins `sync-realign*`, `documents-dossier-*`, `backup-dossier-documents` verts ; typecheck et lint:boundaries conformes. Guide 08 mis à jour.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » et continue sans.
- Aucune règle de sécurité n'est affaiblie. Aucun code Exempleville/DSI dans le noyau. Messages en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
