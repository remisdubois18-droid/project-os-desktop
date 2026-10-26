# P4E — Dossier partagé : essai de réalignement à deux postes et message de la restauration en copie

- **Branche** : `claude/p4e-dossier-copie-realignement` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-25, UC-42
- **État** : lancé le 2026-10-26 par ORCH (vague 22)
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

- `tests/integration/documents-dossier-realignement.test.ts` (nouveau)
- `docs/guide/08-documents-modeles.md` (uniquement deux phrases dans la section du Dossier des documents ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/chantiers/P4E-dossier-copie-realignement.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B), sur validation du propriétaire (D-44). Parallèle à tous les autres chantiers de la vague (fichiers disjoints).

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes pour prouver la stabilité).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module (incident de P4C avec `tests/unit/migrations-frozen.test.ts`).
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle sauf si la mission le dit.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
