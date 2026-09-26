# Chantier A — Résilience de l'espace : sauvegarde, export, restauration, journal d'audit

- **Branche** : `claude/chantier-a-resilience` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-03 (complet), UC-37 (écran d'audit, intégrité) ; parcours transversal 4 « Résilience »
- **Dépend de** (lecture seule) : format d'espace (`src/backend/workspace/layout.ts`), session et services du noyau,
  crochet `beforeMigrate`, API `shell.*`, `workspace.*`, `history.list`

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/backup.ts` (contrat du module, méthodes `backup.*` ; ajouter aussi les méthodes du journal
  sous le préfixe `backup.` ou demander un contrat `audit`)
- `src/core/backup/**` (logique pure : format d'archive, manifeste, vérifications)
- `src/backend/modules/backup/**`
- `src/renderer/features/backup/**`, `src/renderer/features/history/**`
- `tests/unit/backup*.test.ts`, `tests/integration/backup*.test.ts`, `tests/integration/audit*.test.ts`,
  `tests/e2e/resilience.spec.ts`
- `docs/chantiers/A-resilience.md`
- `package.json` / `package-lock.json` uniquement pour ajouter une bibliothèque d'archive après revue de licence

## Résultats attendus

1. **Sauvegarde** (`backup.create`) : archive unique (extension proposée `.posbackup`) contenant un instantané cohérent
   de la base (`VACUUM INTO`), l'arborescence `files/`, un manifeste (`project-os/backup` v1 : identifiant et nom de
   l'espace, date, version du logiciel, migrations appliquées, empreinte SHA-256 de chaque fichier). Verrou exclu.
2. **Inspection** (`backup.inspect`) : lecture et contrôle d'une archive sans rien modifier (format, empreintes,
   compatibilité des migrations, résumé : projets, objets, date).
3. **Restauration** (`backup.restore`) : dans un dossier vide ou inexistant, jamais par-dessus un espace ; contrôle
   complet **avant** toute écriture définitive (extraction temporaire, empreintes, `quick_check`, migrations connues) ;
   en cas d'échec, rien ne subsiste et l'espace courant n'est pas touché. Ouverture ensuite par `workspace.open`.
4. **Export lisible** (`backup.exportData`) : export JSON documenté de toutes les données (méthodes, projets, objets,
   liens, propositions, historique) pour « quitter l'outil avec ses données » (D-02).
5. **Sauvegarde automatique avant migration** via `beforeMigrate` (emplacement à documenter, exclu des sauvegardes) ;
   un échec de sauvegarde annule l'ouverture.
6. **Écran « Sauvegarde et restauration »** (section d'espace) : sauvegarder (dialogue d'enregistrement), vérifier,
   restaurer dans un nouveau dossier, exporter, liste des sauvegardes automatiques.
7. **Écran « Journal »** (section d'espace, UC-37) : tous les événements de l'espace, filtres (projet, type d'élément,
   auteur, période, texte), pagination, détail avant/après, export CSV. Lecture seule.

## Critères de validation

- Intégration : sauvegarde → restauration avec une **nouvelle installation** (nouveau dossier de réglages) → données
  identiques via l'API (projets, objets avec champs/état/révision/provenance, liens, propositions, méthodes y compris
  brouillons, nombre et dernier numéro d'événements) et fichiers identiques.
- Archives invalides refusées avec un message explicite, sans laisser de dossier et sans altérer l'espace ouvert :
  archive tronquée, octet modifié, format inconnu, migration inconnue (version plus récente).
- `beforeMigrate` : sauvegarde créée avant une nouvelle migration de module ; échec → ouverture annulée.
- e2e `resilience.spec.ts` : données créées → sauvegarde depuis l'écran (dialogue simulé via
  `electronApp.evaluate`) → fermeture → restauration dans un nouveau dossier → ouverture → données visibles dans les
  vues ; journal filtré par projet et par auteur.
- `npm run verify` vert.

## Demandes au coordinateur

1. **Accueil — entrée « Restaurer une sauvegarde… »** (`src/renderer/shell/Welcome.tsx`, coordination). Sur une
   installation neuve, l'écran de restauration n'est accessible qu'après création d'un espace quelconque (contournement
   utilisé dans l'e2e). Proposition : un bouton sur l'accueil ouvrant `RestoreBackupDialog` (exporté par
   `src/renderer/features/backup/index.tsx`, `import { RestoreBackupDialog } from '../features/backup'`). Le dialogue
   fonctionne sans espace ouvert (`backup.inspect`, `backup.restore`, `workspace.open` n'exigent pas de session).
   Compatibilité : additif.
2. **Clé du cadre de l'espace** (`src/renderer/App.tsx`) : `key={workspace.id}` ne remonte pas les vues quand on ouvre
   la copie restaurée de l'espace courant (même identifiant, autre dossier). Proposition :
   ``key={`${workspace.id}:${workspace.directory}`}``. Contournement en place : le dialogue ferme l'espace avant
   d'ouvrir une copie de même identifiant.
3. **Lecture directe des tables du noyau** : le journal (`backup.audit*`) et le résumé de sauvegarde lisent en SQL,
   en lecture seule, `events`, `items`, `projects`, `proposals`, `method_versions`, `workspace_meta`, `_migrations`
   (aucune écriture). `history.list` ne propose pas les filtres auteur/période/texte/type. À arbitrer : accepter ce
   couplage en lecture, ou déplacer les filtres dans le contrat `history.*` (le module basculerait dessus), ou créer
   un contrat `audit` distinct pour les méthodes `backup.audit*`.
4. **Documentation partagée** à mettre à jour par la coordination à l'intégration : `docs/STATUS.md` (UC-03, UC-37,
   parcours 4), `docs/ARCHITECTURE.md` §6 (ligne « Données exportables, restaurables… » : preuve =
   `backup.test.ts`, `resilience.spec.ts`), `docs/DEPENDENCIES.md` (ligne « Archive de sauvegarde » : **aucune
   dépendance adoptée**, ZIP écrit avec `node:zlib`), `docs/ARCHITECTURE.md` §4 (emplacement `files/backup/auto/`).
5. Observation (hors périmètre) : l'inspection d'une sauvegarde faite depuis `npm start` / e2e affiche « Version du
   logiciel 0.0 » (valeur `appVersion` fournie par le processus principal) ; à vérifier sur l'application empaquetée.

## Journal

- 2026-09-26 — fiche créée par la coordination.
- 2026-09-26 — **Étape 1 : backend** (session chantier A). Base constatée verte (`npm run verify` : 39 tests, 3 e2e).
  Fait : format `project-os/backup` v1 (`src/core/backup/format.ts`), CSV (`src/core/backup/csv.ts`), codec ZIP sans
  dépendance (`node:zlib`), `backup.create/inspect/restore/exportData/listAutomatic`, sauvegarde automatique
  `beforeMigrate` (sous `files/backup/auto/`), journal `backup.auditQuery/auditFacets/auditExportCsv/auditIntegrity`.
  Vérifié : `npm run check` → 8 fichiers, 60 tests verts (dont `backup.test.ts`, `audit.test.ts`,
  `backup-format.test.ts`). Reste : écrans Sauvegarde et Journal, e2e `resilience.spec.ts`, compte rendu.
- 2026-09-26 — **Étape 2 : écrans et e2e**. Fait : section « Sauvegarde et restauration » (sauvegarder, vérifier,
  restaurer dans un nouveau dossier, exporter, sauvegardes automatiques), dialogue `RestoreBackupDialog` exporté,
  section « Journal » (filtres projet/type/auteur/période/texte, pagination, détail avant/après, export CSV, intégrité),
  e2e `tests/e2e/resilience.spec.ts`. Vérifié : `npm run verify` → 60 tests, 4 e2e verts ; `npm run licenses` OK.
  Reste : fusion de la coordination, compte rendu final.
- 2026-09-26 — **Étape 3 : fusion et durcissement**. Fusion de `origin/claude/cool-curie-c6snmd` (f55f5c4, UC-11
  et UC-15) : e2e adapté (le projet s'ouvre sur « Tableau de bord »). Refus explicites ajoutés : entrée en double ou
  en conflit de casse dans une archive ; fichiers de l'espace en conflit de casse à la création.

## Compte rendu final (2026-09-26)

Statut honnête : **réalisé et vérifié sur la branche `claude/chantier-a-resilience`** (qui contient la dernière branche
de coordination fusionnée) ; **pas encore intégré** au sens de `CONTRACTS.md` §6 (fusion par la coordination et tests
sur l'assemblage de référence à faire). Non vérifié sous Windows.

### UC couverts

| UC | Couverture | Preuve |
|---|---|---|
| UC-03 | Sauvegarder (archive unique vérifiée), vérifier, restaurer dans un nouveau dossier sur une installation propre, exporter en JSON lisible, sauvegarde automatique avant migration. « Déplacer » = déplacer le dossier de l'espace (déjà possible, hors code) ; « importer » = restaurer une sauvegarde | `tests/integration/backup.test.ts`, `tests/e2e/resilience.spec.ts` |
| UC-37 | Écran « Journal » : tous les événements, filtres projet / hors projet / type d'élément / auteur / période / texte, pagination, détail avant/après, export CSV, contrôle d'intégrité ; lecture seule | `tests/integration/audit.test.ts`, `tests/e2e/resilience.spec.ts` |

### Décisions de conception (propositions du chantier, réversibles)

- **Format d'archive** `.posbackup` = ZIP standard (deflate, noms UTF-8), écrit et lu par un codec interne sur
  `node:zlib` (`src/backend/modules/backup/zip.ts`) : **aucune dépendance ajoutée**, rien à ajouter à `SHIPPED`.
  Contenu : `project-os-backup.json` (manifeste `project-os/backup` v1 : espace, date, auteur, version du logiciel,
  motif, migrations appliquées et en attente, résumé chiffré, taille et SHA-256 de chaque entrée),
  `project-os-workspace.json`, `workspace.sqlite` (instantané `VACUUM INTO`), `files/…`. Verrou et
  `files/backup/auto/` exclus. Décompressée par n'importe quel outil ZIP, l'archive redonne un dossier d'espace.
- **Création** : fichier temporaire voisin de la destination, relecture complète (CRC, SHA-256, `quick_check`,
  cohérence du résumé), puis renommage ; destination refusée dans le dossier de l'espace ouvert ; événement
  `backup.created` inscrit au journal (après l'instantané, donc absent de l'archive).
- **Restauration** : cible inexistante ou dossier vide uniquement (`WORKSPACE_EXISTS` sinon), jamais dans l'espace
  ouvert ; extraction complète dans un dossier temporaire voisin, contrôle de toutes les entrées (chemins sûrs, aucune
  entrée en trop, manquante ou en double, CRC, SHA-256), du manifeste d'espace, de la base (`quick_check`, identité,
  migrations = manifeste, résumé) et de la compatibilité (`WORKSPACE_TOO_NEW` si migration inconnue) ; renommage
  final ; en cas d'échec, suppression du temporaire et des dossiers parents créés. L'espace restauré garde
  **l'identifiant** de l'espace sauvegardé et n'est pas ouvert automatiquement (bouton « Ouvrir l'espace restauré »).
  Aucun événement n'est ajouté à l'espace restauré (historique identique à la sauvegarde).
- **Sauvegarde automatique** (`beforeMigrate`) : `files/backup/auto/avant-migration-<horodatage>.posbackup` dans le
  dossier de l'espace ; échec → `INTERNAL` explicite, ouverture annulée, rien de migré. Toutes conservées (pas de
  purge automatique).
- **Export JSON** `project-os/export` v1 : `workspace`, `methods` (toutes versions, brouillons compris, définition et
  empreinte), `projects`, `items` (supprimés compris), `links`, `proposals`, `events` (ordre croissant), `files`
  (inventaire chemin/taille/SHA-256 ; contenu dans la sauvegarde) ; clé `documentation` décrivant chaque partie ;
  événement `data.exported`.
- **Journal CSV** : séparateur `;`, BOM UTF-8, colonnes `N°, Date (UTC), Auteur, Projet, Genre, Type d'objet,
  Élément, Action, Changements, Données, Identifiant de l'élément` ; cellules commençant par `= + - @` préfixées
  d'une apostrophe (anti-injection de formules).
- **Intégrité du journal** : présence des déclencheurs `events_no_update` / `events_no_delete` et continuité des
  numéros (`sqlite_sequence`). C'est un **contrôle**, pas une preuve cryptographique : une personne qui modifie la
  base hors de l'application peut supprimer les protections (détecté tant que la numérotation trahit la suppression).

### Fichiers créés ou modifiés (tous attribués au chantier)

- `src/core/contracts/api/backup.ts` (contrat : 9 méthodes `backup.*`)
- `src/core/backup/format.ts`, `src/core/backup/csv.ts`
- `src/backend/modules/backup/index.ts`, `archive.ts`, `zip.ts`, `export.ts`, `audit.ts`
- `src/renderer/features/backup/index.tsx`, `BackupPage.tsx`, `RestoreBackupDialog.tsx`, `common.tsx`, `backup.css`
- `src/renderer/features/history/index.tsx`, `JournalPage.tsx`, `history.css`
- `tests/unit/backup-format.test.ts`, `tests/integration/backup.test.ts`, `tests/integration/audit.test.ts`,
  `tests/e2e/resilience.spec.ts`
- `docs/chantiers/A-resilience.md`
- Aucun changement de `package.json` / `package-lock.json`.

### Commandes exécutées et résultats (branche fusionnée avec f55f5c4)

- `npm run verify` → types OK, frontières conformes, **12 fichiers / 81 tests verts**, **6 e2e verts** dont
  `resilience.spec.ts` (Electron réel sous xvfb, deux installations, dialogues natifs simulés par
  `electronApp.evaluate`, relance de l'application).
- `npm run licenses` → composants distribués inchangés et permissifs.
- Critères de la fiche : restauration sur nouvelle installation avec données identiques via l'API (projets, objets
  avec champs/état/révision/provenance, liens, propositions, méthodes y compris brouillons, historique complet) et
  fichiers identiques ✔ ; archives tronquée, octet modifié, contenu falsifié, entrée ajoutée, en double, chemin
  dangereux, format inconnu, format plus récent, fichier texte ou vide, migration inconnue : refus explicite, aucun
  dossier restant, espace ouvert intact ✔ ; `beforeMigrate` : sauvegarde avant nouvelle migration, restaurable avec
  l'ancienne version, échec → ouverture annulée ✔ ; e2e demandé ✔.

### Limites

- Pas de ZIP64 : 4 Go par fichier et pour l'archive, 65 535 fichiers (refus explicite au-delà). Chaque fichier est
  chargé en mémoire le temps de sa compression / vérification.
- Opérations synchrones dans le processus principal : une grosse sauvegarde fige l'interface pendant sa durée
  (indicateur affiché avant l'appel). Pas de barre de progression.
- Inspection : extraction de contrôle de la base dans le dossier temporaire du système, supprimée ensuite.
- Recherche texte du journal : insensible à la casse pour les lettres non accentuées seulement (`LIKE` SQLite) ;
  libellés de champs affichés par leur clé (`echeance`) dans le détail du journal.
- Journal consultable par toute personne de l'espace : les droits (UC-36) ne sont pas implémentés.
- Restauration depuis l'accueil non disponible (demande n° 1). Non vérifié sous Windows (chemins, renommage).

### Questions ouvertes (pour vous)

1. Identité d'un espace restauré : conserver l'identifiant d'origine (choix actuel, cohérent avec « restaurer ») ou
   proposer aussi « restaurer comme copie » avec un nouvel identifiant, pour éviter deux espaces de même identité ?
2. Conservation des sauvegardes automatiques : toutes gardées aujourd'hui ; faut-il une purge (ex. N dernières) ?
3. Le journal (UC-37) doit-il être réservé à un rôle « responsable » quand les droits (UC-36) existeront ?
