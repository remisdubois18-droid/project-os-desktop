# P4E — Dossier partagé : essai de réalignement à deux postes et message de la restauration en copie

- **Branche** : `claude/p4e-dossier-copie-realignement` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-25, UC-42
- **État** : livré et poussé le 2026-10-26 (essai vert avec 1 défaut connu `it.fails` ; guide complété ; 2 demandes au coordinateur)
- **Source** : décision D-44 (propriétaire, 2026-10-26 : « garder le refus et faire l'essai ») ; `docs/chantiers/P4B-dossier-partage.md` (points ouverts O2 et O3)
- **Estimation** [H] : 1,5 à 3 $.

## Mission

Deux points ouverts de P4B, **sans changement de comportement du produit** :

1. **O3 — réalignement avec un dossier réglé** : écris un essai d'intégration à deux postes qui prouve (ou met en défaut) que, après un **réalignement de la copie locale** sur la portée du compte (R-48, `src/backend/modules/sync/` ; voir `tests/integration/sync-realign.test.ts` pour le montage), un espace dont le **Dossier des documents** est réglé garde : le réglage du poste (clé = identifiant d'espace, conservé par le réalignement), l'accès aux fichiers de documents du dossier (lecture d'un document ouvert avant et après), l'absence de copie locale parasite, et qu'un poste dont le réglage manque après réalignement est dit clairement. Si l'essai révèle un **défaut**, **ne corrige pas le produit** (zone de synchronisation) : consigne le défaut, la trace et une correction proposée dans « Demandes au coordinateur », et rends un essai marqué comme défaut connu (`it.fails` ou équivalent du dépôt, avec référence à la fiche) plutôt qu'un essai rouge.
2. **O2 — restauration en copie** : le refus existe déjà (`src/backend/modules/backup/archive.ts` : « … une copie (nouvel espace) ne peut pas les retrouver. Restaurez sans créer de copie. Rien n'a été restauré. ») et son essai aussi (`tests/integration/backup-dossier-documents.test.ts`). Vérifie que l'écran de restauration (`src/renderer/features/backup/RestoreBackupDialog.tsx`) **affiche ce message tel quel** et ne laisse pas cocher « comme copie » sans prévenir pour une sauvegarde dont les documents sont dans le dossier partagé ; consigne le constat. Ajoute au guide `docs/guide/08-documents-modeles.md` (section du Dossier des documents) deux phrases : une sauvegarde d'un espace dont les documents sont dans le dossier partagé ne se restaure pas « comme copie » ; la restauration à l'identique et l'ouverture du dossier sur un poste neuf (réglage à l'accueil) sont les chemins prévus. Si l'écran ne prévient pas, **n'y touche pas** (`RestoreBackupDialog.tsx` n'est pas attribué) : demande au coordinateur.

**Hors mission** : tout changement de `sync/**`, `backup/archive.ts`, des contrats, de la règle d'écriture du dossier partagé ; restauration en copie qui reprendrait le dossier (refusée par le propriétaire).

**Première étape** : lis `P4B-dossier-partage.md`, `P4C-dossier-poste-neuf.md`, `P4D-dossier-accueil.md`, `tests/integration/documents-dossier-poste-neuf.test.ts` et `tests/integration/sync-realign.test.ts`.

**Preuve exigée** : l'essai d'intégration de l'item 1 écrit d'abord ; typecheck, `lint:boundaries` ; essais voisins (`documents-dossier-*.test.ts`, `sync-realign*.test.ts`, `backup-dossier-documents.test.ts`) verts. Pas d'e2e, pas de suite complète.

## Fichiers attribués (seuls modifiables)

- `tests/integration/dossier-partage-realignement.test.ts` (nouveau)
- `docs/guide/08-documents-modeles.md` (uniquement deux phrases dans la section du Dossier des documents ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/chantiers/P4E-dossier-copie-realignement.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B), sur validation du propriétaire (D-44). Parallèle à tous les autres chantiers de la vague (fichiers disjoints).
2026-10-26 — P4E, lecture : fiches P4B/P4C, `documents-dossier-poste-neuf.test.ts`, `sync-realign.test.ts` (montage point + deux postes), `folder.ts`, `station-folder.ts`, `manager.ts`. Base `7086fbb` = tête de `claude/scr-integration`.
2026-10-26 — P4E, essai écrit d'abord (`tests/integration/dossier-partage-realignement.test.ts`) : montage A (administrateur) / point / B (Noor, Alpha+Beta, un document par projet) ; B règle le dossier partagé, perd Beta, `syncNow` → réalignement. Constaté : réglage conservé, document d'Alpha relu dans le dossier avant/après (même chemin, mêmes octets, intact), document de Beta illisible pour Noor mais fichiers du dossier intacts, dossiers de préparation absents. Écart constaté : copie locale de documents recréée (D1) → essai `it.fails`. Réglage manquant : refus d'intégrité (voir information) puis réouverture avec le dossier : vert.
2026-10-26 — P4E, O2 : lecture de `RestoreBackupDialog.tsx` et `archive.ts` l. 939-941 : constat consigné (D2), écran non touché. Guide 08 : deux phrases ajoutées dans la limite « sauvegarde » du Dossier des documents.
2026-10-26 — P4E, vérifications : `npm run typecheck` et `lint:boundaries` conformes ; essais voisins verts (`documents-dossier-*`, `sync-realign*`, `backup-dossier-documents`, le nouvel essai) : 7 fichiers, 51 verts + 1 défaut connu attendu. Relecture adversariale du diff faite.

## Demandes au coordinateur

- **D1 — défaut connu (sync, hors mission : non corrigé)** : après un réalignement, la copie du poste **recrée `files/documents/**`** dans l'espace local pour le projet gardé (documents et modèles), même avec un « Dossier des documents » réglé et même si la copie locale avait été retirée avant. Cause établie : le point sert l'état réduit avec les fichiers de documents de son propre espace (le point garde ses documents en local ; P4B limite « copie locale inutilisée »). Effets : (a) lecture inchangée (le réglage décide) ; (b) la copie parasite est sauvegardée et vieillit en silence ; (c) elle masque un réglage manquant : l'espace s'ouvre sur elle sans rien dire. Trace : `it.fails` « défaut connu : aucune copie locale de document ne réapparaît… » dans `tests/integration/dossier-partage-realignement.test.ts`. Correction proposée : dans la préparation du réalignement (`sync/realign`), ne pas reporter ni servir `files/documents/**` pour un poste dont le réglage `documentsFolders[idEspace]` est posé (comme `skipDocuments` de `integrity.ts`). Le jour où elle est faite, l'essai devient vert sous `it.fails` : le passer en `it`.
- **D2 — écran de restauration (O2) : n'avertit pas avant coup (`RestoreBackupDialog.tsx`, non attribué, non touché)** : le message du service s'affiche tel quel (bandeau « Restauration impossible » + texte complet, `ErrorBanner`), mais seulement **après** la validation : « Comme copie » est le mode présélectionné, et `backup.inspect` ne dit pas que les documents sont dans le dossier partagé (`BackupInspection` n'a aucun champ). Proposition : champ facultatif `sharedDocuments` dans `BackupInspection` (contrat `backup.ts`, `archive.ts`) puis, dans l'écran, présélectionner « À l'identique » et afficher la phrase du refus à côté de « Comme copie » quand il est non nul.
- Information (sans demande) : après réalignement sans réglage ni copie locale, l'ouverture est refusée par l'intégrité (`WORKSPACE_INVALID`, `missing_file`, `document_versions`, chemin sous `files/documents/`) ; le texte ne nomme pas le réglage, mais c'est le signal sur lequel l'accueil (P4D) demande le dossier ; rouvrir avec `documentsFolderPath` fonctionne (essai).

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes pour prouver la stabilité).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module (incident de P4C avec `tests/unit/migrations-frozen.test.ts`).
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle sauf si la mission le dit.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
