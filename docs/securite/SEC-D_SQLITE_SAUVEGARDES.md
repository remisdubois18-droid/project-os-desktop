# SEC-D — SQLite, espace, sauvegardes, fichiers locaux

> Rapport de l'auditeur SEC-D — lecture seule, aucune exécution. Surface : `src/backend/{db,workspace,content-store,app,api}`, modules backup/sync/recordings, `src/core/{backup,contracts,domain}`.

## Constats

| Id | Titre | Sévérité | Type | Emplacement | Propriétaire |
|---|---|---|---|---|---|
| SEC-D-1 | Identifiants SQL dynamiques non cités issus du schéma d'une base potentiellement hostile (noms de tables/colonnes interpolés dans `SELECT`/`INSERT`) | moyenne | injection SQL (identifiants) | `sync/service.ts:1592`, `sync/realign.ts:150,172`, `sync/scopes.ts:131-135,164`, `sync-server/authority.ts:959,993,1401` | R |
| SEC-D-2 | Objets de schéma hostiles (déclencheurs, vues) préservés par restauration/jointure ; `integrity()` ne contrôle que les **noms** des déclencheurs de protection, pas leur SQL | moyenne | exécution SQL persistante / faux positif d'intégrité | `sync/station.ts:109-131`, `backup/audit.ts:270-271,309`, `db/migrations.ts` | R |
| SEC-D-3 | Aucune borne absolue de taille décompressée à la restauration (borne = espace libre + taille déclarée par l'attaquant ; `freeSpace` null silencieux) | faible-moyenne | bombe de décompression | `backup/archive.ts:188-195,469-486`, `stream-zip.ts:362` | R |
| SEC-D-4 | `.posbackup` sans authenticité (manifeste+SHA-256 recalculables — anti-corruption, pas anti-falsification) | faible-moyenne | décision produit à documenter | `core/backup/format.ts:54-75`, `archive.ts:534-538` | COORD → R |
| SEC-D-5 | Aucun durcissement ACL Windows ; modes POSIX restrictifs seulement sur le magasin de contenus (espace ~0755, fichiers ~0666/0644 selon umask) | faible-moyenne | confidentialité locale — **corrigé** (CH-102 : ACL NTFS « compte courant + SYSTEM » sur espace, réglages du poste et dossiers de point ; `docs/securite/SEC102_ACL_NTFS.md`) | `util/acl.ts`, `workspace/manager.ts`, `main.ts`, `hosting/service.ts`, `point-admin/archive.ts` | COORD → R |
| SEC-D-6 | Confinement par lien symbolique absent des écritures hors magasin (`files/**` via `writeFileAtomic`/`copyFileAtomic`/`createAppendWriter`) | faible | écriture hors espace | `util/files.ts:23-51,67-114,140-215,243-255` | R |
| SEC-D-7 | Entrées API résiduelles non bornées + pas de borne de charge utile sur l'IPC principal | faible | défense en profondeur | `contracts/api/common.ts:10-17`, `core.ts:88,136,189`, `shell.ts:8`, `main.ts:187-194` | R |
| SEC-D-8 | `settings.json` sans mode restrictif | très faible | divulgation mineure | `app/settings.ts` | R |
| SEC-D-9 | Manifeste d'espace et autres écritures directes sans `fsync` (`writeFileSync`+`renameSync`) | faible | durabilité | `workspace/manager.ts:156-158`, `recordings/shares.ts:1067` | R |
| SEC-D-10 | Transactions imbriquées sans SAVEPOINT (échec interne capturé → commit externe inclut le travail partiel) | faible | robustesse | `db/sqlite.ts:96-122`, `workspace/session.ts:227` | R |

## Protections confirmées

- Liaison de paramètres (liste blanche de types, une instruction par `prepare`) ; `foreign_keys`, `busy_timeout`, `journal_mode=DELETE`, `synchronous=FULL`, `secure_delete` ; `quick_check` à l'ouverture et à la restauration.
- Schémas Zod stricts par méthode (~622 contraintes), dispatcher validant méthode + accès.
- Archives : flux 256 Kio, ZIP64 strict, répertoire central borné et recoupé, CRC/SHA-256 vs manifeste, `isSafeArchivePath` (anti-`..`, `\`, noms réservés, doublons), staging voisin + cible vide + « restore as copy », sauvegarde auto avant migration.
- `sync.join` : HTTPS hors boucle, épinglage avant envoi du jeton, `boundedFetch`, préparation + échange atomique avec retour arrière.
- Magasin de contenus : SHA-256 validé, ascendance POSIX, `lstat` anti-liens, staging, dossiers 0700/fichiers 0400.
- Écritures atomiques : tmp exclusif + fsync + rename sans remplacement.
- Enregistrements : whitelist d'extensions + signature magique, confinement realpath, jetons d'envoi à usage unique en transaction.
- Secrets : `safeStorage`, refus `basic_text`, 0600, hors espace/sauvegarde/Git.

## Points ouverts

1. **Chiffrement au repos des données métier** : tout en clair (base, fichiers, audio, sauvegardes) ; seuls les secrets d'app sont chiffrés — **décision COORD requise** vs modèle de menace (poste mono-utilisateur + chiffrement disque ?).
2. Lecture par un autre utilisateur Windows : ACL NTFS « compte courant + SYSTEM » posées depuis CH-102 sur l'espace, les réglages du poste et les dossiers de point (SEC-D-5 implémenté — `docs/securite/SEC102_ACL_NTFS.md`) ; résidu : un autre administrateur local peut prendre possession, et hors NTFS la confidentialité reste à l'emplacement.
3. `.git/devin-local/` : sous `.git/` (jamais commité) ; pas de données d'espace ni secrets persistants observés ; `profil/settings.json` contient le nom de profil réel (local, non publié).
4. Fixtures `tests/fixtures/connectors/tls/serveur-essai.{crt,key}` : clé de test documentée, à surveiller.
