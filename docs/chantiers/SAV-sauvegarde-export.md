# Chantier SAV — Sauvegarde programmée et export

Créée le 2026-10-23 par la coordination ; tenue ensuite par la session du chantier (branche `claude/chantier-sav-sauvegarde-export`).
C'est l'état de reprise si la session s'arrête.

**UC** : UC-03 (sauvegarder, exporter, restaurer) ; UC-02 pour le seul avertissement « dossier synchronisé » (REV-DE-3 e) ;
UC-36 pour la réservation à l'administrateur (REV-DE-3 a, déjà en place, à garder).

Légende : [V] vérifié dans le code ou par un essai rejoué ici ; [D] décision du propriétaire ; [P] proposition de SAV ;
[H] hypothèse ; [O] point ouvert.

## Origine

Revue complète du propriétaire du 2026-10-20 (`docs/revue/REVUE_2026-10-20.md`) et plan de reprise validé le 2026-10-23
(`docs/revue/PLAN_REPRISE_2026-10-20.md`) : chantier (b) 5 du plan : sauvegarde programmée, export au choix chiffré ou en clair, avertissement OneDrive, réservations à l'administrateur (REV-DE-1 à 3). Zone proposée : `src/backend/modules/backup/**` sauf `audit.ts` (SEC le temps de la fuite du Journal), `src/renderer/features/backup/**`.

## État

- 2026-10-23 : session lancée ; fiche de conception v1 rédigée (cette version), **avant tout code**. Relecture hostile :
  voir § 12. Zone inscrite au registre par la coordination après la fiche ; d'ici là, SAV ne modifie que cette fiche.

## 1. Décisions qui s'appliquent

| Réf. | Contenu (mot pour mot ou lecture de la coordination) | Effet sur SAV |
|---|---|---|
| REV-DE-1 [D] | « Sauvegarde programmée (Recommandé) » : dossier choisi une fois (clé USB, disque réseau), rythme (par exemple chaque vendredi, ou à la fermeture), mot de passe gardé dans le coffre du PC, bandeau si la dernière sauvegarde réussie a plus de 7 jours, rien d'effacé sauf « garder les N dernières » (R-14). Sur un autre PC, le mot de passe reste demandé. | Fonction nouvelle (§ 4.A). |
| REV-DE-2 [D] | « Sauvegarde chiffrée, export au choix (Recommandé) » : sauvegarde toujours chiffrée ; export chiffré par défaut ou en clair après un avertissement. | § 4.B. |
| REV-DE-3 a [D] | En équipe, sauvegarder, tout exporter et restaurer réservés à l'administrateur ; vérifier une sauvegarde reste ouvert à tous. | État actuel gardé [V] ; s'étend aux méthodes nouvelles ; boutons absents sans droit (§ 4.D). |
| REV-DE-3 c [D] | Pas de clé de secours en v1 ; l'écran continue de dire « aucune récupération possible ». | Rien à construire ; aucun moyen de relire le mot de passe gardé (§ 4.A.8). |
| REV-DE-3 e [D] | Dossier proposé pour un nouvel espace synchronisé par OneDrive ou semblable : le logiciel le dit et propose un dossier du PC. | § 4.C. |
| REV-DE-3 b, d, f | « Créer un projet », fichier importé homonyme, recette Windows | **Hors SAV** (autres sessions). |
| R-14 [D] | Restaurer comme copie ; aucun effacement automatique sans choix explicite. | Rotation seulement si « garder les N dernières » est choisi, et seulement sur les fichiers que la programmation a écrits (§ 4.A.6). |
| D-02 [D] | Sauvegarde, export, restauration font partie du socle. | — |
| CH-85, CH-87 [D, 11 oct.] | Sauvegardes et exports chiffrés POSENC (scrypt + AES-256-GCM, crypto standard de Node) ; coffre chiffré sur tout poste, repli en clair seulement sous acceptation tracée. | Le mot de passe programmé n'est gardé que dans un coffre **chiffré** (§ 4.A.3). L'export en clair (REV-DE-2) remplace pour l'export seul le « mot de passe obligatoire » du 11 oct. (choix technique jamais présenté, `domaine-A-2026-10-20.md` thème 4). |
| R-41, EC-51 [D] | Un fichier existant n'est remplacé que si la personne l'a confirmé ; jamais un fichier de l'espace. | Repris tel quel pour l'export ; la programmation n'écrase jamais rien (noms uniques). |
| EC-61 bis [D] | Export avec autres comptes anonymisés, au choix. | Gardé pour les deux formes d'export. |
| REV-DR-8, REV-PI-5 b, REV-DO-3 [D] | « Pour modifier, il faut voir » ; boutons absents sans droit. | § 4.D. |
| REV-IA-3 [D] | Le Journal suit la grille (fuite du Journal à fermer par SEC). | `backup/audit.ts` et `backup.audit*` restent à SEC ; SAV n'y touche pas. |

## 2. État réel vérifié (2026-10-23, tête `eb3b7ab`)

Essais rejoués ici [V] : `npx vitest run tests/integration/backup tests/unit/backup tests/integration/vault tests/unit/vault
tests/unit/appvault tests/integration/audit-identity-vault tests/unit/save-dialog-export-target tests/integration/access-exports-l18`
→ **19 fichiers, 295 essais réussis, 0 échec** (78 s, Linux, `TMPDIR` dans le scratchpad). Aucun e2e rejoué pour la fiche.

| Sujet | Constat [V] | Source |
|---|---|---|
| Sauvegarde manuelle | `backup.create` : POSENC v1 avec mot de passe (≥ 8 car.) ; sans mot de passe seulement une archive interne `.zip` (point de synchronisation). Archive écrite dans un temporaire `.posbackup-en-cours-*` **du dossier de destination**, relue, puis renommée ; temporaires orphelins nettoyés. Inscrite au journal `backup.created`. | `src/backend/modules/backup/index.ts` (handler `backup.create`), `archive.ts` l. 59, 272-403 |
| Sauvegarde automatique | Seulement avant une migration (`beforeMigrate`), dans `files/backup/auto/` de l'espace, chiffrée par une clé d'espace tirée au sort gardée dans le coffre (`backup/auto-<id>`) ; repli en clair seulement sous risque accepté. Jamais effacée. | `index.ts` l. 40-205 |
| Sauvegarde programmée | **N'existe pas.** Aucune recherche ne la trouve dans les ~120 branches distantes (`git grep` « sauvegarde programm », `backup.schedule`, `scheduledBackup` : aucun résultat hors `hosting`). | — |
| Planificateur voisin | `hosting/backup-schedule.ts` (chantier O) : sauvegarde planifiée **du point de synchronisation**, minuteur interne toutes les 5 min pendant que l'application est ouverte, jamais de tâche du système, aucun rattrapage, archive roulante unique. Même gabarit dans `extensions/scheduler.ts`. Autre objet (dossier du point), **pas un doublon** ; gabarit réutilisable. | `src/backend/modules/hosting/backup-schedule.ts`, `service.ts` l. 571-626 |
| Export | `backup.exportData` : JSON `project-os/export` v1 **toujours chiffré** (mot de passe obligatoire, `kind: 'export'`), écrit en flux ; option d'anonymisation ; destination par `prepareExportTarget` (R-41). Aucun outil ne le déchiffre hors de Project OS. | `contracts/api/backup.ts` l. 60-77, `export.ts` l. 418-529, `util/export-target.ts` |
| Export CSV du journal | `backup.auditExportCsv`, chiffré, gestionnaire dans `index.ts` mais **domaine du Journal (SEC)**. | `index.ts` (handler) |
| Droits | `backup.create`, `backup.restore`, `backup.exportData` de nature `admin` ; `backup.inspect`, `backup.listAutomatic` en lecture ; `progress`/`cancel` toujours permis. REV-DE-3 a est donc **déjà vrai** côté serveur. L'écran ne masque aucun bouton. | `src/core/access/catalog.ts` l. 213-219 ; `features/backup/BackupPage.tsx` |
| Coffre | Interface `SecretStore` (`get/set/delete/keys/available`), vue limitée au module (`backup/…`) ; état du coffre lisible par `vault.status` (toujours permis) : trousseau OS, coffre applicatif verrouillé ou non, risque accepté. Le coffre applicatif se reverrouille à chaque arrêt. | `src/backend/app/secrets.ts`, `vault.ts` l. 753-756, `catalog.ts` l. 127 |
| Raisons d'archive | `BACKUP_REASONS = ['manual', 'before-migration']`, vérifiées à la lecture du manifeste : une valeur nouvelle rendrait l'archive illisible pour une version plus ancienne. | `src/core/backup/format.ts` l. 30 |
| Dossier proposé | `Documents/Project OS/<nom>` (`defaultWorkspacesDir`, `main.ts`) ; `suggestDirectory` dans `backend-app.ts` ; **aucune détection** de OneDrive ou d'un service semblable ; seul le dossier réseau est signalé (`workspace/network.ts`). La restauration propose aussi un dossier (`RestoreBackupDialog.tsx` l. 63). | `backend-app.ts` l. 548-553, `network.ts` |
| Bandeaux | L'interface n'a pas d'emplacement de bandeau pour un module ; les seuls bandeaux d'espace sont dans `shell/WorkspaceLayout.tsx` (U). `modulePanels` (placement `workspace`) n'apparaît que sur la liste des projets, pas sur « Mon travail » (écran d'arrivée par défaut). | `features/types.ts`, `WorkspaceLayout.tsx` l. 285 |
| Fermeture | `main.ts` (`will-quit`) n'attend que l'annulation d'une ouverture ; aucun crochet de module à la fermeture d'un espace ou de l'application. | `src/main/main.ts` l. 297-320, `modules/types.ts` (`BackendModule`) |
| Registre | Ligne `UC03.sauvegarde` encore au nom de DATA, branche `codex/corrections-access` « en développement » — **branche absente** du dépôt distant. Contrat `backup.ts` encore annoncé « responsable : Chantier A » (clos). | `REGISTRE_RESPONSABILITES.md` l. 114 ; en-tête de `backup.ts` |

## 3. Ce qui manque (périmètre de SAV)

1. Sauvegarde programmée : réglage une fois, exécution sans y penser, échecs visibles, rotation au choix (REV-DE-1).
2. Bandeau « dernière sauvegarde réussie il y a plus de 7 jours » (REV-DE-1).
3. Export en clair après avertissement, chiffré par défaut (REV-DE-2).
4. Détection d'un dossier synchronisé et proposition d'un dossier du PC (REV-DE-3 e).
5. Boutons absents sans droit sur l'écran des sauvegardes (REV-DE-3 a + REV-PI-5 b).

## 4. Conception proposée

### 4.A Sauvegarde programmée [P sauf mention]

1. **Où vit le réglage.** Dans le **coffre du PC**, vue du module (`backup/…`), une entrée par espace :
   `backup/schedule-<id d'espace>` (réglage et état, JSON non secret) et `backup/schedule-pw-<id d'espace>` (mot de passe seul).
   Raisons : le réglage est propre au PC (lettre de la clé USB, coffre) ; il ne doit **ni voyager dans les sauvegardes, ni dans
   l'export ligne à ligne, ni être synchronisé** — une table de la base y serait copiée (`export.ts` reprend toutes les tables) ;
   aucune migration, donc aucune sauvegarde de sécurité imposée à l'ouverture ni incompatibilité avec une version plus ancienne ;
   aucune déclaration de réplication. Le réglage garde le **dossier de l'espace** (chemin réel) : une copie restaurée « à
   l'identique » ailleurs (même identifiant) ou un espace déplacé ne sauvegarde pas tant qu'on n'a pas confirmé le réglage
   (« à vérifier : l'espace a changé de dossier »). Alternative écartée : table propre au poste dans la base (copiée par les
   sauvegardes et l'export) ; `settings.json` du poste (fichier de la coordination, non chiffré).
2. **Rythmes.** v1 : « chaque jour à HH:MM », « chaque semaine, le <jour> à HH:MM » ; par défaut **chaque vendredi à 12:00**
   (le PC est en général allumé). « À la fermeture » : tranche à part (SAV-6), elle exige un crochet de fermeture hors zone.
   Heure locale du PC. **Rattrapage** : une échéance manquée (PC éteint, espace fermé) est faite au premier passage suivant,
   une seule fois quel que soit le nombre d'échéances manquées. Écart assumé avec le planificateur du point (pas de rattrapage) :
   « sans y penser » le demande ici.
3. **Mot de passe.** Saisi deux fois au réglage (≥ 8 caractères, même règle que la sauvegarde manuelle) ; gardé **seulement**
   si le coffre est chiffré et utilisable (trousseau du système ou coffre applicatif déverrouillé). Coffre en clair sous risque
   accepté : réglage refusé avec un message qui dit comment créer un coffre applicatif (toujours possible) — un mot de passe de
   sauvegarde en clair sur le disque contredirait REV-DE-1 et CH-87. Coffre applicatif verrouillé au moment d'une échéance :
   rien n'est tenté, l'état dit « en attente : coffre verrouillé » et l'écran propose de le déverrouiller (geste existant).
4. **Exécution.** Minuteur interne du module, gabarit de `hosting/backup-schedule.ts` (toutes les 5 minutes pendant que
   l'application est ouverte, jamais de tâche du système, application tenue faiblement) **et** un passage à l'ouverture de
   l'espace. Le passage appelle `backup.create` par `ctx.app.call` : mêmes contrôles d'accès que l'écran (le compte actif doit
   avoir le droit, § 4.D), même suivi de progression et même bouton « Annuler » (`backup.progress`/`backup.cancel`), une seule
   opération longue à la fois (si une autre est en cours, l'échéance attend le passage suivant). Le fichier est écrit sous un
   nom unique `<nom de l'espace> <AAAA-MM-JJ HHhMM> (programmée).posbackup` (nom portable, suffixe ` (2)` si le nom existe) :
   **jamais d'écrasement**. Raison du manifeste gardée à `manual` (une raison nouvelle rendrait l'archive illisible pour une
   version plus ancienne, § 2) ; la programmation se lit dans le nom du fichier et dans le journal (`backup.created` avec
   `data.scheduled: true`). Le contrat de `backup.create` reçoit pour cela un champ interne facultatif (§ 5).
5. **Échecs.** Dossier absent (clé retirée), disque plein, droit refusé, mot de passe absent du coffre, compte sans le droit :
   état « échec » avec la cause en clair, nouvelle tentative toutes les 30 minutes pendant que l'application est ouverte ;
   **une** ligne de journal par série d'échecs (`backup.scheduled_failed`, première après une réussite), pas une par tentative.
   Rien de partiel à destination (temporaire supprimé, essais `backup-interruptions` existants). Un espace fermé pendant la
   copie : la sauvegarde va à son terme ou est annulée proprement, comme aujourd'hui.
6. **Rotation (R-14).** Par défaut « tout garder ». Au choix « garder les N dernières » (N de 1 à 99 ; 10 proposé à la
   sélection). Après une sauvegarde programmée **réussie et relue**, sont effacées seulement les plus anciennes des
   sauvegardes **que la programmation a écrites** pour cet espace : liste tenue dans le réglage (nom, taille, date) ; un
   fichier n'est effacé que s'il est dans la liste, **dans le dossier choisi** (chemin réel, aucun lien suivi), de même taille,
   et porte un en-tête POSENC lisible. Jamais une sauvegarde manuelle, un fichier renommé ou d'un autre logiciel. Chaque
   effacement au journal (`backup.pruned`, nom du fichier). Réduire N n'efface rien tout de suite : seulement après la
   sauvegarde suivante réussie.
7. **Bandeau des 7 jours.** « Dernière sauvegarde réussie » = la plus récente de : journal de l'espace (`backup.created`,
   manuelle ou programmée, lu en SQL sur `events`, sans toucher `audit.ts`) et état du réglage. Bandeau si elle date de plus
   de 7 jours, ou si l'espace n'a **jamais** été sauvegardé et a plus de 7 jours. Texte : « Dernière sauvegarde réussie il y a
   12 jours » ou « Cet espace n'a jamais été sauvegardé » + « Sauvegarder maintenant » / « Programmer la sauvegarde » ;
   « Plus tard » le masque jusqu'au prochain démarrage. Montré seulement à qui peut sauvegarder (usage seul : la personne ;
   équipe : le compte qui a le droit). Les sauvegardes automatiques avant mise à jour **ne comptent pas** (restent sur le PC).
   Seuil fixe de 7 jours en v1 (décision). Emplacement : voir § 6 (demande D-3).
8. **Pas de clé de secours (REV-DE-3 c).** Aucun moyen de relire le mot de passe gardé ; l'écran de réglage dit « Notez ce mot
   de passe ailleurs : sur un autre PC, il sera demandé et il n'existe aucune récupération » et demande de cocher « J'ai noté
   le mot de passe ». Changer le mot de passe ne vaut que pour les sauvegardes suivantes (l'écran le dit).
9. **Dossier de destination.** Choisi par la fenêtre du système (`shell.chooseDirectory`), doit exister, refusé dans le dossier
   de l'espace (règle commune `refuseInsideDirectory`). Remarques non bloquantes : même disque que l'espace (« une panne du
   disque emporterait les deux ») ; dossier synchronisé (§ 4.C : la sauvegarde est chiffrée, la remarque dit seulement que
   le fichier part dans le nuage) ; dossier réseau (signalé, accepté).
10. **Retirer la programmation** : efface le réglage et le mot de passe du coffre ; aucun fichier de sauvegarde n'est effacé.

### 4.B Export au choix (REV-DE-2) [P sauf mention]

- Écran : choix « Chiffré (recommandé) » coché par défaut, ou « En clair ». Choisir « En clair » ouvre un avertissement à
  confirmer : « Le fichier sera lisible par quiconque l'obtient. Il contient toutes les données de l'espace, y compris celles
  des autres comptes, sauf si vous cochez l'anonymisation. » ; boutons « Exporter en clair » / « Annuler ».
- Contrat : `backup.exportData` accepte **soit** `password`, **soit** `plain: true` (l'un ou l'autre, jamais les deux, jamais
  aucun : refus `VALIDATION`) — un oubli de mot de passe ne produit jamais un fichier en clair.
- En clair : même document JSON `project-os/export` v1, écrit en flux par l'aide commune (`streamExportFile`) dans un
  temporaire puis renommé ; `ExportResult.encrypted: false` ; journal `data.exported` avec `encrypted: false`. Noms proposés
  différents : `… export (chiffré).json` / `… export.json` ; l'en-tête du fichier chiffré ne change pas.
- Hors périmètre : l'export CSV du journal (`backup.auditExportCsv`, domaine SEC) reste chiffré ; à proposer à SEC [O-1].
- La sauvegarde (`backup.create`) reste **toujours** chiffrée pour une destination `.posbackup` (inchangé).

### 4.C Dossier synchronisé (REV-DE-3 e) [P]

- Fonction pure `detectSyncedFolder(path, env, platform)` → `null` ou `{ service, root }` : chemin réel sous une racine
  OneDrive (`%OneDrive%`, `%OneDriveCommercial%`, `%OneDriveConsumer%`, dossiers `OneDrive*` du profil, y compris
  « Documents » redirigé par OneDrive) ; Dropbox, Google Drive (« Mon Drive »/« My Drive »), iCloud Drive, Nextcloud, ownCloud,
  pCloud, Box reconnus par leur nom de dossier racine sous le profil ou par leur variable. Jamais d'exception, jamais de
  réseau. Limite écrite : un service non reconnu n'est pas signalé.
- Dossier du PC proposé à la place : `<profil>\Project OS\<nom>` (le dossier du profil n'est pas redirigé par OneDrive), à
  condition qu'il ne soit pas lui-même synchronisé ; sinon aucune proposition, seulement l'avertissement.
- Où : (1) création d'un espace (accueil, `workspace.suggestDirectory`) ; (2) restauration (dossier proposé par
  `RestoreBackupDialog`, zone SAV) ; (3) remarque non bloquante sur le dossier de la sauvegarde programmée. Jamais un refus.
- [H] Comportement sous un vrai Windows avec OneDrive jamais essayé : à la recette sur VM Windows 11 (REV-DE-3 f).

### 4.D Réservation à l'administrateur et boutons absents [P]

- Méthodes nouvelles : réglage, retrait et lancement immédiat de la programmation de nature `admin`, groupe « Sauvegardes et
  exports » ; lecture de l'état et du bandeau en lecture (`backup`). Sans précision au catalogue, elles tomberaient dans la
  règle par défaut (fermée en équipe sauf permission explicite) : sûr, mais libellé générique — demande D-1.
- `BackupPage` : en équipe, les cartes « Sauvegarder », « Restaurer », « Exporter » et « Programmer » sont **absentes** pour
  un compte sans le droit (lu par `access.myPermissions`), avec une phrase « réservé à l'administrateur de l'espace » ;
  « Vérifier une sauvegarde » reste. Le contrôle serveur reste la seule barrière (l'écran ne fait qu'afficher).
- Passage programmé : il agit **au nom du compte actif du PC**. Sur un PC partagé où un autre compte est choisi, l'échéance
  est refusée par le contrôle d'accès et l'état le dit (« en attente d'un compte qui a le droit de sauvegarder ») ; jamais de
  droit supplémentaire pour le minuteur.

## 5. Contrat proposé (`src/core/contracts/api/backup.ts`, additif) [P]

Seul SAV modifie ce contrat pendant le chantier (demande D-0). Ajouts, rien de retiré :

```ts
'backup.scheduleGet': noParams,                       // lecture : réglage et état sur ce PC
'backup.scheduleSet': z.strictObject({
  directory: filePath,
  rhythm: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('daily'), time: hhmm }),
    z.strictObject({ kind: z.literal('weekly'), day: z.number().int().min(1).max(7), time: hhmm }),
  ]),
  keep: z.number().int().min(1).max(99).nullable(),   // null = tout garder
  password: backupPassword.optional(),                // requis au premier réglage, sinon garde l'actuel
  passwordNoted: z.literal(true),
}),
'backup.scheduleClear': noParams,
'backup.scheduleRunNow': noParams,                    // lancement immédiat, mêmes contrôles qu'une échéance
'backup.freshness': noParams,                         // lecture : dernière sauvegarde réussie, bandeau dû ou non
// backup.exportData : password devient facultatif + plain: z.literal(true).optional(), l'un XOR l'autre
// backup.create : champ interne `scheduled: z.literal(true).optional()` (nom de journal), sans effet sur le fichier
```

Résultats : `BackupSchedule` (`configured`, `directory`, `rhythm`, `keep`, `nextDueAt`, `lastSuccessAt`, `lastAttemptAt`,
`lastError`, `state: 'ok' | 'due' | 'failing' | 'vault-locked' | 'vault-unusable' | 'moved' | 'not-allowed'`,
`synced: { service } | null`) ; `BackupFreshness` (`lastSuccessAt`, `days`, `due: boolean`). `ExportResult.encrypted` déjà
présent. Le mot de passe n'est jamais rendu ; il est un paramètre secret (`SECRET_PARAM`, jamais journalisé ni capté).
Nouvelles actions de journal : `backup.schedule_set`, `backup.schedule_cleared`, `backup.scheduled_failed`, `backup.pruned`
(libellés : demande D-5).

## 6. Zone exacte et demandes hors zone

**Zone demandée (P-1, un seul responsable)** :

- `src/backend/modules/backup/**` **sauf** `audit.ts` (SEC) ; le gestionnaire `backup.auditExportCsv` d'`index.ts` reste du
  domaine SEC (SAV n'y touche pas, conflit textuel seulement si SEC modifie `index.ts`) ;
- `src/core/contracts/api/backup.ts` (contrat du module ; en-tête « responsable » à mettre à jour) ;
- `src/renderer/features/backup/**` ;
- fichiers nouveaux : `src/backend/util/synced-folder.ts` (détection, utilisée aussi hors du module) ; essais
  `tests/unit/backup-schedule*.test.ts`, `tests/integration/backup-schedule*.test.ts`, `tests/unit/synced-folder.test.ts`,
  `tests/integration/backup-export-clair*.test.ts`, `tests/e2e/sauvegarde-programmee.spec.ts` ;
- reprise de la ligne `UC03.sauvegarde` du registre (DATA, branche absente) : à **déplacer** vers SAV par la coordination.

**Demandes (à la coordination, P-9)** :

| Id | Fichier (responsable) | Demande | Bloque |
|---|---|---|---|
| D-0 | `backup.ts` (contrat) | SAV seul responsable du contrat pendant le chantier. | SAV-1 |
| D-1 | `src/core/access/catalog.ts` (file UC08 / contrat de la grille COORD) | 5 précisions : `backup.scheduleSet`, `scheduleClear`, `scheduleRunNow` → `a(…, 'backup')` ; `scheduleGet`, `freshness` → `r(…, 'backup')`. Texte prêt en § 9. À ranger dans la future ligne « Sauvegardes et exports » de la grille. | non (règle par défaut sûre) ; libellés justes à SAV-2 |
| D-2 | `src/backend/app/backend-app.ts`, `src/core/contracts/api/core.ts`, `src/renderer/shell/Welcome.tsx` (COORD, U) | Avertissement « dossier synchronisé » à la création d'un espace : soit passage accordé à SAV pour ces trois fichiers le temps de SAV-5, soit SAV livre le patch et la coordination l'applique. Recommandé : passage (une tranche, additif : nouvelle méthode `workspace.checkDirectory` plutôt que changer le résultat de `suggestDirectory`). | SAV-5 (partie création) |
| D-3 | `src/renderer/features/types.ts` (contrat COORD) + `src/renderer/shell/WorkspaceLayout.tsx` (U) | Emplacement de bandeau pour un module (`workspaceNotices`) au-dessus du contenu, à côté de `NetworkShareNotice`. En attendant : bandeau dans l'écran des sauvegardes et panneau d'accueil (`modulePanels`, placement `workspace`). | bandeau visible partout (SAV-3) |
| D-4 | `src/main/main.ts`, `src/backend/modules/types.ts`, `backend-app.ts` (COORD) | Crochet `beforeClose` (espace ou application) avec progression et « Fermer sans sauvegarder », pour le rythme « à la fermeture ». | SAV-6 seulement |
| D-5 | `src/core/journal/action-labels.ts` (COORD) | Libellés : `backup.schedule_set` « Programmation de la sauvegarde », `backup.schedule_cleared` « Programmation retirée », `backup.scheduled_failed` « Échec de la sauvegarde programmée », `backup.pruned` « Ancienne sauvegarde effacée (garder les N dernières) ». | libellés du journal |
| D-6 | `docs/guide/02-espace-sauvegarde.md`, `docs/STATUS.md` (COORD / S) | Mise à jour après intégration ; SAV fournit le texte. | — |

## 7. Tranches

Chaque tranche : moment de chevauchement (`check-overlaps --chantier SAV`), essais capables d'échouer (chacun vérifié
**rouge** sur le code avant correction, ou par un défaut injecté puis retiré), relecture hostile par un agent distinct
(Opus 5.5, xhigh ; sécurité au moins high), `npm run check` complet puis e2e de la tranche, commit titré par l'identifiant,
branche poussée.

| Id | Contenu | Essais principaux (doivent pouvoir échouer) | Estimation |
|---|---|---|---|
| **SAV-1** | Export au choix : contrat (`password` XOR `plain`), écriture en clair en flux, journal `encrypted: false`, écran (choix + avertissement), libellés « JSON lisible » corrigés. | Aucun des deux → `VALIDATION`, rien écrit ; les deux → `VALIDATION` ; `plain` → fichier JSON parsable égal au contenu déchiffré de l'export chiffré du même espace (hors `exportedAt`) ; anonymisation en clair : aucun nom d'un autre compte dans le fichier ; remplacement non confirmé → `CONFLICT` ; annulation → aucun fichier ni temporaire ; e2e : avertissement obligatoire avant l'export en clair. | 0,5 j |
| **SAV-2** | Réglage de la programmation : contrat, stockage au coffre, refus sans coffre chiffré, dossier refusé dans l'espace, retrait, état `moved`. | Coffre en clair accepté → refus, rien gardé ; coffre verrouillé → erreur dédiée ; mot de passe absent du résultat et du journal (recherche de la chaîne dans `events` et la réponse) ; dossier dans l'espace (lien compris) → refus ; deux espaces, réglages séparés ; copie à l'identique dans un autre dossier → `moved`, aucune sauvegarde. | 1 j |
| **SAV-3** | Exécution : minuteur + passage à l'ouverture, rattrapage unique, nom unique, échecs et nouvelle tentative, journal, bandeau (`backup.freshness`) dans l'écran et l'accueil, boutons absents en équipe. | Horloge injectée : vendredi 11:59 rien, 12:00 une sauvegarde, 12:05 rien ; trois échéances manquées → une seule ; clé retirée (dossier supprimé) → `failing`, une seule ligne de journal pour deux échecs, réussite après retour du dossier ; compte sans droit → rien écrit, état `not-allowed` ; opération manuelle en cours → échéance reportée ; fichier relu par `backup.inspect` avec le mot de passe ; bandeau à 7 j + 1 min, pas à 6 j 23 h ; sauvegarde automatique ignorée par le bandeau. | 1,5 j |
| **SAV-4** | Rotation « garder les N dernières ». | N = 2, quatre passages → deux fichiers restent, les plus récents ; sauvegarde manuelle et fichier étranger du même dossier jamais effacés ; fichier de la liste remplacé (taille différente) ou lien → gardé ; échec de la sauvegarde → rien effacé ; N réduit → rien effacé avant la réussite suivante ; journal `backup.pruned`. | 0,5 j |
| **SAV-5** | Dossier synchronisé : `synced-folder.ts`, remarque restauration et programmation ; création d'espace selon D-2. | Table de chemins Windows et Linux (OneDrive personnel et professionnel, Documents redirigé, Dropbox, faux positif « OneDrive-notes » hors profil, casse, lien) ; proposition `<profil>\Project OS` seulement si non synchronisée ; e2e restauration avec variable `OneDrive` simulée. | 1 j |
| **SAV-6** | Rythme « à la fermeture » (après D-4). | Fermeture → sauvegarde puis sortie ; « Fermer sans sauvegarder » → sortie immédiate, rien de partiel ; échec → la fermeture n'est jamais bloquée. | 1 j (hors attente de D-4) |
| **SAV-7** | Intégration : guide (texte pour D-6), suite complète `npm run verify`, fiche et registre. | Suite complète verte sur l'assemblage. | 0,5 j |

Ordre : SAV-1 (indépendante, petite, prouve la chaîne de livraison) → SAV-2 → SAV-3 → SAV-4 → SAV-5 → SAV-6 → SAV-7.
Total ≈ 6 jours de travail de session, hors attente des demandes.

## 8. Limites, risques, hypothèses

- [H] Le minuteur ne tourne que **quand l'application est ouverte avec cet espace** : un PC jamais allumé ne sauvegarde pas ;
  le bandeau des 7 jours est la seule alerte. Aucune tâche planifiée du système (comme le planificateur du point).
- [H] Un seul espace ouvert à la fois : la programmation d'un espace fermé attend sa réouverture (rattrapage).
- Coffre applicatif : verrouillé à chaque démarrage, la programmation attend le déverrouillage ; avec le trousseau du système,
  aucune saisie.
- Une sauvegarde programmée pendant le travail occupe le disque et le processeur (archive en flux, l'interface reste réactive,
  EC-25) ; elle est annulable.
- Dossier de destination sur clé USB : les noms de fichier restent portables (`isPortableSegment`).
- [H] Détection OneDrive non essayée sous un vrai Windows (pas de VM dans le cloud) : limite écrite jusqu'à la recette.
- Sous Windows, la lettre de la clé USB peut changer : le réglage échouera (« dossier introuvable ») jusqu'à un nouveau choix.

## 9. Texte prêt pour D-1 (catalogue)

```ts
'backup.scheduleGet': r('Lire la programmation de la sauvegarde', 'backup'),
'backup.scheduleSet': a('Programmer la sauvegarde de l’espace', 'backup'),
'backup.scheduleClear': a('Retirer la programmation de la sauvegarde', 'backup'),
'backup.scheduleRunNow': a('Lancer la sauvegarde programmée maintenant', 'backup'),
'backup.freshness': r('Date de la dernière sauvegarde réussie', 'backup'),
```

## 10. Points ouverts

- [O-1] Export CSV du journal en clair au choix (même règle que REV-DE-2) : à proposer à SEC, qui tient le Journal.
- [O-2] Valeurs par défaut proposées (vendredi 12:00, « tout garder », 30 min entre deux tentatives, « Plus tard » jusqu'au
  prochain démarrage) : choix réversibles de SAV, signalés dans la restitution ; aucune question au propriétaire sauf
  objection de la coordination.
- [O-3] Rythme « à la fermeture » dépend de D-4 ; s'il est refusé, il reste les rythmes quotidien et hebdomadaire.

## 11. Fichiers attribués

En attente de l'inscription par la coordination (§ 6). D'ici là : cette fiche seule.

## 12. Relecture hostile

(à compléter)

## Journal

- 2026-10-23 : lecture des documents obligatoires et de la revue ; état réel relevé (§ 2) ; 295 essais du domaine rejoués,
  verts ; fiche v1 rédigée.
