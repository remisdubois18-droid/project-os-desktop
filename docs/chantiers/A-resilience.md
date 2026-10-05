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


**Suivi au 2026-09-26 (session de durcissement)** : n° 1 traitée (bouton « Restaurer une sauvegarde… » sur
l'accueil, e2e adapté) ; n° 2 traitée (`App.tsx`, clé `id:dossier` ; le contournement du dialogue a été retiré) ;
n° 3 tranchée (lecture seule tolérée, `CONTRACTS.md`) ; n° 4 traitée ; n° 5 non vérifiée (application empaquetée).

6. **Lecteur réseau partagé par plusieurs PC — à ne pas présenter comme une collaboration sûre** (`ARCHITECTURE.md`
   §4, ADR-0008, `VERIFICATION_WINDOWS.md`, supports du pilote). Un même `workspace.sqlite` ouvert depuis plusieurs
   postes sur un partage SMB/NFS n'est pas un mode multi-utilisateur :
   - la documentation SQLite déconseille les systèmes de fichiers réseau : verrous de fichiers peu fiables (cache
     client, oplocks SMB), risque de **corruption de la base** en cas d'écritures concurrentes ou de coupure ;
   - le verrou applicatif `.project-os.lock` est consultatif : il empêche une seconde ouverture tant qu'il est présent,
     mais il n'est repris automatiquement que sur le **même** poste ; après un arrêt brutal du poste A, le poste B reste
     bloqué (« ouvert sur le poste A ») jusqu'à suppression manuelle — risque d'assistance au pilote, et risque de
     double ouverture si quelqu'un supprime le verrou alors que A est encore actif ;
   - les coupures réseau pendant une écriture ou une sauvegarde ne sont pas couvertes par les tests.
   Proposition de formulation : « Un espace peut être rangé sur un lecteur réseau pour **une seule personne à la
   fois** ; le travail à plusieurs sur un même espace n'est pas pris en charge (prévu avec la collaboration, UC-42).
   Sauvegardez régulièrement. » Proposition technique (noyau) : reprise guidée d'un verrou d'un autre poste (date,
   poste, confirmation explicite) ; avertissement à l'ouverture d'un espace situé sur un chemin réseau (`\\serveur`).
7. **Utilitaire ZIP partagé** (`src/backend/util/zip.ts`, coordination) : il reste sans ZIP64 et charge chaque
   entrée en mémoire. Le module de sauvegarde n'en dépend plus (moteur en flux `backup/stream-zip.ts`, ZIP64, lecture
   des archives existantes). Proposition : promouvoir `stream-zip.ts` en utilitaire partagé (le chantier D en
   profiterait pour les gros documents), ou garder les deux en documentant que `util/zip.ts` est réservé aux petits
   fichiers. Les tests du chantier A utilisent encore `util/zip.ts` pour fabriquer des archives « ancien format » :
   c'est la preuve de compatibilité ascendante, à conserver.
8. **Code d'erreur d'annulation** (`src/core/contracts/errors.ts`) : l'annulation est aujourd'hui signalée par
   `CONFLICT` avec `details.cancelled = true` (l'interface s'appuie sur ce détail). Proposition : code `CANCELLED`
   (additif) ; le module basculera dessus.
9. **Crochet `beforeMigrate` synchrone** (`src/backend/modules/types.ts`) : la sauvegarde automatique avant migration
   est désormais à mémoire bornée, mais elle **fige l'application pendant l'ouverture** (le contrat impose un appel
   synchrone), sans progression. Pour un gros espace (plusieurs Go), l'ouverture après mise à jour peut durer plusieurs
   minutes sans retour visuel. Proposition : variante asynchrone du crochet (ou ouverture asynchrone) et affichage
   « Sauvegarde de sécurité avant mise à jour… » sur l'écran d'ouverture.
10. **`VACUUM INTO` et backend dans le processus principal** : l'instantané de la base reste une opération SQLite
    synchrone (quelques centaines de millisecondes mesurées pour une petite base ; proportionnelle à la taille de la
    base). Seule la sortie du backend dans un `utilityProcess` (dette déjà listée dans `ARCHITECTURE.md` §8) la
    supprimerait.
11. **Journal des contrats** (`CONTRACTS.md` §8) : ajout additif au contrat de module `backup.*` de
    `backup.progress` et `backup.cancel` (types `BackupProgress`, `BackupOperationKind`) ; `DEPENDENCIES.md` ligne
    « Archive de sauvegarde » : ZIP64 désormais pris en charge, mémoire bornée.
12. **Décisions à prendre pour les hypothèses ci-dessous** (identité à la restauration, conservation des sauvegardes
    automatiques, permission du journal) : voir « Recommandations » ; aucune n'est activée.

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
- 2026-09-26 — **Étape 4 : durcissement avant le pilote Windows** (reprise de session). Fusion de
  `origin/claude/cool-curie-c6snmd` (bb42ffb, avance rapide : chantiers B et C intégrés, `zip.ts` déplacé en
  `src/backend/util/zip.ts`) ; base verte (`npm run verify` : 167 tests, 10 e2e). Mesures des risques sur le code
  intégré, moteur d'archive en flux, ZIP64, progression/annulation, reprise après arrêt brutal, messages d'erreur,
  6 tests de régression. Vérifié : `npm run verify` (voir compte rendu ci-dessous). Reste : décisions (Recommandations),
  demandes n° 6 à 12, exécution réelle sous Windows.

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
  `node:zlib` (`src/backend/modules/backup/zip.ts`, devenu `src/backend/util/zip.ts` ; remplacé pour les sauvegardes par `backup/stream-zip.ts` lors du durcissement) : **aucune dépendance ajoutée**, rien à ajouter à `SHIPPED`.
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
  Élément, Action, Changements, Données, Identifiant de l'élément, Code de l'action` ; cellules commençant par
  `= + - @` préfixées d'une apostrophe (anti-injection de formules). Depuis le 2026-10-05 (EC-59, coordination) :
  `Action` porte le libellé de l'écran du journal (`core/journal/action-labels.ts`), le code interne passe dans la
  dernière colonne.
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

> Les « Questions ouvertes » ci-dessus sont reprises, argumentées, dans « Recommandations » (section suivante).
> Les « Limites » du compte rendu précédent sont en partie levées : voir le compte rendu du durcissement.

## Recommandations (hypothèses soumises à décision — rien n'est activé)

### R1 — Identité d'un espace restauré : conserver l'identifiant (restauration normale)

- **Recommandation** : garder le comportement actuel — une restauration redonne *le même espace* (même identifiant
  d'espace et mêmes identifiants d'objets).
- Arguments : c'est le sens de « restaurer » (retour à un état antérieur du même espace) ; les références stables
  (A-12, identifiants cités dans des documents, des exports, un futur serveur de synchronisation UC-42) restent
  valables ; l'historique reste cohérent (mêmes numéros d'événements, mêmes auteurs) ; c'est vérifié par
  `backup.test.ts` (données identiques via l'API).
- Risque à accepter : si l'original et la copie restaurée continuent tous deux à vivre, deux espaces divergents
  portent la même identité. Aujourd'hui sans conséquence (pas de synchronisation, espaces récents indexés par
  dossier, cadre de l'interface indexé par `id:dossier`) ; demain, un serveur de synchronisation devra refuser ou
  signaler ce cas.
- Atténuation proposée (sans décision préalable, faisable dans le chantier A) : un avertissement dans le dialogue de
  restauration si un espace de même identifiant figure déjà parmi les espaces récents — nécessite que
  `workspace.recent` expose l'identifiant (demande noyau, additive).

### R2 — « Restaurer comme copie » : étude séparée, régénération cohérente des identifiants

- **Recommandation** : ne pas l'ajouter au chantier A en l'état ; ouvrir une étude dédiée.
- Changer seulement l'identifiant de l'espace ne suffit pas : les objets de deux espaces distincts garderaient les
  mêmes UUID et seraient confondus par une future fusion ou synchronisation. Une copie cohérente doit régénérer
  **tous** les identifiants et leurs références : projets, objets, liens (`from_id`, `to_id`), propositions
  (`result_item_id`, `source_id`), événements (`id`, `entity_id`, `project_id`, `correlation_id`, identifiants dans
  `data` et `changes`), instantanés de migration de projet, tables des modules (réunions, documents…), champs de
  méthode de type « référence » éventuels, chemins sous `files/` dérivés d'identifiants.
- Conséquence d'architecture : chaque module devrait déclarer ses colonnes d'identifiants (ex. crochet
  `remapIds(db, table de correspondance)` dans `BackendModule`) → **changement de contrat partagé**, à la main de la
  coordination. L'historique de la copie devrait porter un événement « copie de l'espace X du … ».
- Estimation : moyenne ; risque principal = une référence oubliée dans un module futur. Tests nécessaires :
  aucun identifiant commun entre original et copie, intégrité référentielle complète, fichiers retrouvés.

### R3 — Conservation des sauvegardes automatiques : configurable, 5 récentes comme hypothèse

- **Recommandation** : une conservation configurable **par espace**, avec pour hypothèse par défaut « les 5 plus
  récentes », appliquée uniquement aux sauvegardes automatiques de `files/backup/auto/` (jamais aux sauvegardes
  manuelles, qui sont hors de l'espace), exécutée seulement **après** la réussite et la relecture d'une nouvelle
  sauvegarde automatique, sans jamais supprimer la dernière ; option « tout conserver ».
- Arguments : sans purge, chaque mise à jour du logiciel ajoute une copie complète de l'espace dans l'espace lui-même
  (croissance non bornée, espace disque, lecteurs réseau) ; cinq couvrent plusieurs mises à jour successives, donc un
  retour en arrière au-delà d'une seule version.
- **Non activé** : la purge supprime des données ; elle attend votre décision. Pour stocker le réglage, il faut
  choisir entre une table du module (`backup_settings`, migration `backup.0001` — qui déclencherait elle-même une
  sauvegarde automatique à l'ouverture des espaces existants) et un réglage de méthode ou d'espace fourni par le noyau :
  à trancher avec la coordination.

### R4 — Permission dédiée pour le journal (UC-36)

- **Recommandation** : lors de UC-36, deux permissions distinctes de la lecture des projets : « consulter le journal
  de l'espace » et « exporter le journal » (le CSV contient des noms de personnes et des dates d'activité :
  données personnelles, à rapprocher du RGPD et de la politique de conservation) ; le contrôle d'intégrité reste
  visible de toute personne autorisée à consulter.
- L'historique d'un projet (onglet du projet) pourrait rester lié aux droits du projet ; le journal transversal
  (tous projets, méthodes, espace) relève d'un rôle de responsable ou d'administrateur.
- Aucune règle métier n'est codée ici : à décider au moment de la conception des rôles (arbitrage A5).

## Compte rendu — durcissement avant le pilote Windows (2026-09-26)

Statut honnête : **réalisé et vérifié sous Linux sur la branche `claude/chantier-a-resilience`** (base :
coordination `bb42ffb`, puis `7c61495` et `1aa8223`) ; **non intégré** (fusion par la coordination à faire) ; **Windows non vérifié** (aucune
exécution réelle sous Windows : chemins, renommages, antivirus, lecteurs réseau restent à éprouver lors du pilote).

### Risques examinés, mesures et corrections

Mesures sur un espace contenant un fichier de 300 Mo (script de mesure hors dépôt, backend réel, Node 22) :

| Risque | Avant (code intégré) | Après | Correction |
|---|---|---|---|
| Interface figée | 14 364 ms sans qu'aucun minuteur puisse s'exécuter (processus principal bloqué) | plus long blocage 268 ms (instantané `VACUUM INTO` et petits pas) ; dans Electron, navigation vers « Journal » pendant la sauvegarde en 188–205 ms | opérations asynchrones qui rendent la main entre deux blocs de 256 Kio ; progression `backup.progress` ; annulation `backup.cancel` ; une seule opération à la fois (`CONFLICT` explicite) |
| Mémoire | pic 678 Mo (≈ 2,2 × le fichier) | pic 107–111 Mo ; 109 Mo pour un fichier de 4,6 Go | lecture, compression, empreintes et écriture par blocs ; extraction en flux (`createInflateRaw`) |
| Plafond ZIP | refus au-delà de 4 Gio par fichier ou pour l'archive, 65 535 fichiers | ZIP64 écrit si nécessaire ; entrée de 4,6 Go sauvegardée et relue ; archives validées par `unzip -t` et `zipfile` (Python), y compris ZIP64 forcé | `backup/stream-zip.ts` ; lecture des archives v1 existantes inchangée (prouvée par les tests qui fabriquent des archives avec l'ancien rédacteur) |
| Interruption brutale d'une sauvegarde | temporaire `.posbackup-*` laissé indéfiniment | jamais d'archive partielle à destination (inchangé) ; restes marqués (processus, poste, date) et supprimés à l'opération suivante vers ce dossier | marqueur `.operation-project-os.json`, nettoyage des processus disparus |
| Interruption brutale d'une restauration | dossier temporaire contenant déjà manifeste et base : **ouvrable comme un espace incomplet** | le manifeste de l'espace est écrit en tout dernier : un reste interrompu n'est jamais pris pour un espace ; nettoyé à la restauration suivante | manifeste extrait sous `.partiel`, renommé après tous les contrôles |
| Interruption de la sauvegarde avant migration | restes dans `files/backup/auto/` | espace non migré et intact ; restes supprimés à la réouverture ; nouvelle sauvegarde puis migration à la relance | `onSessionOpen` + nettoyage dans le crochet |
| Archive invalide détectée tard | tailles et liste contrôlées après extraction | chemins, doublons, liste et tailles contrôlés **avant toute écriture** ; espace disque vérifié avant extraction | contrôle de structure préalable, `statfs` |
| Écriture défaillante | relecture complète après écriture | relecture sur le disque des octets compressés (SHA-256) et du répertoire central, `fsync` avant renommage | contrôle d'écriture |
| Messages d'erreur | message brut du système (`ENOSPC: …`) | messages français : disque plein, accès refusé, fichier verrouillé (antivirus), support en lecture seule, support retiré ou lecteur réseau déconnecté, chemin trop long, erreur d'entrée-sortie ; espace insuffisant chiffré avant restauration | `src/core/backup/errors.ts` |
| Verrous temporaires Windows | renommage échoue au premier `EPERM`/`EBUSY` | jusqu'à 8 nouveaux essais espacés | `renameWithRetry` (non éprouvé sous Windows) |
| Écran quitté pendant une opération | au retour, opération invisible et boutons réactivés (nouveau clic refusé) ; fermer le dialogue de restauration laissait l'opération finir en silence | l'écran suit toute opération en cours ; fermer le dialogue annule l'opération | interface |

### Fichiers modifiés (tous attribués au chantier A)

- Nouveaux : `src/backend/modules/backup/stream-zip.ts`, `src/backend/modules/backup/operation.ts`,
  `src/core/backup/errors.ts`, `tests/integration/backup-interruptions.test.ts`.
- Modifiés : `src/backend/modules/backup/archive.ts`, `index.ts`, `export.ts` ; `src/core/contracts/api/backup.ts`
  (ajouts additifs `backup.progress`, `backup.cancel`) ; `src/renderer/features/backup/BackupPage.tsx`,
  `RestoreBackupDialog.tsx`, `common.tsx`, `backup.css` ; `tests/integration/backup.test.ts` (appel asynchrone de
  `readArchiveManifest`) ; cette fiche.
- Non modifiés : `src/backend/util/zip.ts`, contrats partagés, noyau, registres (voir demandes n° 7 à 11).

### Tests de régression ajoutés (`tests/integration/backup-interruptions.test.ts`, 6 tests)

Les trois premiers tuent réellement (SIGKILL) un processus enfant exécutant le vrai backend, au milieu de
l'opération :

1. sauvegarde interrompue → aucune archive à destination ; relance : verrou orphelin repris, restes supprimés,
   nouvelle sauvegarde valide ;
2. restauration interrompue → aucun espace à la cible ; le reste n'est pas ouvrable (`WORKSPACE_INVALID`) ;
   nouvelle restauration propre, données présentes ;
3. sauvegarde automatique interrompue pendant l'ouverture → espace intact, non migré, historique identique ;
   restes supprimés ; relance : sauvegarde complète puis migration ;
4. écritures servies pendant une sauvegarde longue ; seconde opération refusée ; l'archive reflète l'instant du début ;
5. fermeture de l'espace pendant la sauvegarde → archive valide, espace rouvert intact, pas d'inscription au journal ;
6. annulation d'une restauration → rien sur le disque, espace ouvert inchangé et utilisable.

Ces tests échoueraient sur le code intégré précédent : dossier interrompu ouvrable, restes non nettoyés, aucune
requête servie pendant une sauvegarde. Exécutés trois fois de suite sans échec.

### Commandes exécutées et résultats

- `git merge origin/claude/cool-curie-c6snmd` (avance rapide sur `bb42ffb`), puis `npm ci`.
- `npm run verify` sur la base fusionnée, avant modification : 19 fichiers / 167 tests, 10 e2e — vert.
- Mesures avant/après (script hors dépôt, backend réel) : voir le tableau ci-dessus.
- `unzip -tq` et `python3 zipfile` (lecture en flux, SHA-256 comparés au manifeste) : archive normale, ZIP64 forcé,
  entrée de 4,6 Go — sans erreur.
- Contrôle dans Electron sous xvfb (script hors dépôt) : sauvegarde de 300 Mo avec progression visible, navigation
  pendant l'opération, retour à l'écran avec progression conservée, annulation sans fichier résiduel.
- Fusion de `origin/claude/cool-curie-c6snmd` arrivée entre-temps (`7c61495` : chantier E, UC-19, UC-09/20/22,
  onglets regroupés ; libellés ajoutés par la coordination dans `audit.ts` et `JournalPage.tsx`, sans conflit).
- `npm run verify` final sur la branche fusionnée (`7210700`) : types OK, frontières conformes,
  **26 fichiers / 225 tests verts, 15 e2e verts** (dont `resilience.spec.ts`) ; `npm run licenses` : composants
  distribués inchangés (electron, react, react-dom, scheduler, zod — MIT). Tests d'interruption relancés deux fois
  de plus sur cette base : verts.
- Dernière fusion avant envoi : `1aa8223` (méthodes fournies enrichies, demande E-1) ; `npm run verify` :
  **26 fichiers / 229 tests verts, 15 e2e verts** ; `npm run licenses` : 5 composants distribués, tous permissifs.

### Limites restantes

- Sauvegarde automatique avant migration : mémoire bornée mais **synchrone** (contrat du crochet), sans progression
  (demande n° 9). `VACUUM INTO` reste synchrone (demande n° 10).
- ZIP64 : prouvé pour une entrée de plus de 4 Gio ; une **archive** de plus de 4 Gio (positions > 4 Gio) et plus de
  65 535 fichiers ne sont prouvés que par la structure ZIP64 forcée sur une petite archive, pas par un essai réel.
- L'export JSON et l'export CSV du journal construisent encore leur contenu en mémoire (proportionnel au nombre
  d'événements, pas à la taille des fichiers) ; l'inventaire des fichiers de l'export est désormais par blocs.
- Fichiers modifiés pendant la copie : détecté seulement si leur taille change (refus explicite) ; une modification
  à taille constante après l'instantané de la base n'est pas détectée.
- Un dossier temporaire laissé par une sauvegarde interrompue vers un dossier qui n'est plus jamais réutilisé reste
  en place (nom explicite `.posbackup-en-cours-…`).
- Seconde restauration concurrente depuis deux instances distinctes vers la même cible : non traitée (une seule
  instance par poste ; l'autre poste verrait un dossier marqué récent qu'il ne supprime qu'après 24 h).
- **Windows** : rien n'a été exécuté sous Windows ; renommage avec nouveaux essais, `statfs`, chemins longs et
  messages d'erreur réels restent à vérifier au pilote (procédure `docs/VERIFICATION_WINDOWS.md`).

