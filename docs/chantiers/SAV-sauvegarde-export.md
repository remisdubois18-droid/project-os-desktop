# Chantier SAV — Sauvegarde programmée et export

Créée le 2026-10-23 par la coordination ; tenue ensuite par la session du chantier (branche `claude/chantier-sav-sauvegarde-export`).
C'est l'état de reprise si la session s'arrête.

> **LIVRÉ, NON BRANCHÉ — intégré le 2026-10-25 par P8a** (branche `claude/p8a-sauvegarde-integration`, fichiers repris de
> `claude/chantier-sav-sauvegarde-export` sans l'historique). Repris : `backup/{schedule,schedule-store,synced-folder,archive}.ts`
> et leurs essais. Aucun branchement : rien dans `backup/index.ts`, le contrat, l'écran ni le minuteur (P8b).
> - **Intégrée avant** : SAV-1 (export chiffré par défaut ou en clair après avertissement, `f36593d4`).
> - **Livrées, intégrées, non branchées** : SAV-2 (`schedule-store.ts`), SAV-3 (`schedule.ts`, `publishOnReservedName` dans
>   `archive.ts`), SAV-5 (rotation, recette Windows O-10 à faire), SAV-6 (`synced-folder.ts`).
> - **Non commencées** : branchement de SAV-2 à SAV-6 (D-23, P8b), SAV-1b (D-19 à D-21), SAV-4, SAV-7 (D-4), SAV-8, SAV-9, SAV-10 (D-28).
> - **Mise à jour du 2026-11-18 (D-254)** : barre d’avancement d’un passage programmé en tête des autres écrans de l’espace du passage (§ 4.A 6, demande du propriétaire, D-253) ; `BackupProgress.workspaceId` ; « Annuler » refusé depuis un autre espace. Intégré et vérifié sous Linux ; limite de D-252 levée.
> - **Mise à jour du 2026-11-18 (D-252)** : champ `scheduled` de `BackupProgress` fait (mention « Sauvegarde programmée » dans l’avancement, § 4.A 6) ; nom `backup.schedule_failed` aligné sur le code dans cette fiche. Restent SAV-1b (zone du point, en pause), SAV-7 (hors v1), SAV-8 (après la grille), SAV-10 (après l’hébergement).
> - **Mise à jour du 2026-11-17 (D-251)** : écart « fraîcheur » tranché par le propriétaire : option (b), une sauvegarde chiffrée faite à la main compte (lecture du journal comme au § 4.A 8), le rappel reste lié à une programmation réglée (pas de rappel « jamais sauvegardé » sans programmation : la phrase du § 4.A 8 sur l’espace jamais sauvegardé ne s’applique qu’avec un réglage) ; « Annuler » par un autre compte sur le même poste gardé tel quel (option (a)). Limites écrites : en équipe, les sauvegardes à la main du poste qui a créé l’équipe parviennent aux autres postes par l’état initial du point (rappel plus tôt, jamais plus tard) ; une ligne datée dans le futur recompte quand l’heure l’atteint ; une sauvegarde dont l’espace a été fermé pendant la copie n’est pas inscrite, donc ne compte pas.
> - **Mise à jour du 2026-11-17 (D-250)** : branchement P8b fait ; **SAV-4** faite (refus qui nomme la sauvegarde programmée, annulation réservée à qui a le droit, une ligne de journal par série d’échecs, sans chemin ni cause ; essai `tests/integration/backup-schedule-sav4.test.ts`) ; **D-3** livrée (emplacement `moduleBanners` en tête de tout écran, rappel de fraîcheur déplacé, e2e `sav4-bandeau`) : **[O-7] levé** ; **SAV-9** faite (guide ch. 2). Restent SAV-1b, SAV-7, SAV-8 (après la grille), SAV-10 (après l’hébergement). Écarts notés, non tranchés : la fraîcheur sans programmation (§ 4.A 8 contre le contrat `BackupFreshness`), les dates futures ignorées, le champ `scheduled` de `BackupProgress`, le nom `backup.scheduled_failed` (le code dit `backup.schedule_failed`).
> - Décisions du propriétaire O-8, O-9, O-11 (2026-10-25) à reporter dans `DECISIONS.md` en D-30 (D-29 existe déjà).
> - Historique de la pause du 2026-10-25 : dernier commit de code `bf9b55de`.

- **UC** : UC-03, UC-02, UC-36

UC-03 : sauvegarder, exporter, restaurer. UC-02 : seulement l'avertissement « dossier synchronisé » (REV-DE-3 e). UC-36 :
réservation à l'administrateur (REV-DE-3 a, déjà en place côté serveur).

Légende : [V] vérifié dans le code ou par un essai rejoué ici ; [D] décision du propriétaire ; [P] proposition de SAV ;
[H] hypothèse ; [O] point ouvert.

## Origine

Revue complète du propriétaire du 2026-10-20 (`docs/revue/REVUE_2026-10-20.md`) et plan de reprise validé le 2026-10-23
(`docs/revue/PLAN_REPRISE_2026-10-20.md`) : chantier (b) 5 du plan : sauvegarde programmée, export au choix chiffré ou en clair, avertissement OneDrive, réservations à l'administrateur (REV-DE-1 à 3). Zone proposée : `src/backend/modules/backup/**` sauf `audit.ts` (SEC le temps de la fuite du Journal), `src/renderer/features/backup/**`.

## État

- 2026-10-23 : fiche v1 (`ffbea6ed`) **refusée** par la relecture hostile (2 bloquants, 9 majeurs, 8 mineurs, § 12).
- 2026-10-23 : fiche v2 : conception du stockage et de la publication refaite, droits resserrés,
  chevauchements DATA, U, SEC déclarés ; tour 2 : approuvée sous réserve.
- 2026-10-23 : **fiche v2.1** (cette version) : réserves du tour 2 intégrées (§ 12). **Prête pour l'inscription** ; aucun code
  avant l'inscription de la zone et la levée des chevauchements (§ 6). Zone inscrite au registre par la coordination
  après approbation ; d'ici là, SAV ne modifie que cette fiche.

## 1. Décisions qui s'appliquent

| Réf. | Contenu | Effet sur SAV |
|---|---|---|
| REV-DE-1 [D] | « Sauvegarde programmée (Recommandé) ». Option présentée : dossier choisi une fois (clé USB, disque réseau), rythme (« par exemple chaque vendredi, ou à la fermeture »), mot de passe gardé dans le coffre du PC, bandeau si la dernière sauvegarde réussie date de plus de 7 jours, rien d'effacé « sauf si Marc choisit garder les 10 dernières » (R-14), mot de passe redemandé sur un autre PC, **« coût à chiffrer avant de construire »** (`domaine-A-2026-10-20.md` l. 395-399). | § 4.A. Le § 7 tient lieu du chiffrage demandé ; il est présenté à la coordination avant SAV-2. |
| REV-DE-2 [D] | « Sauvegarde chiffrée, export au choix (Recommandé) » : sauvegarde toujours chiffrée ; export chiffré par défaut ou « en clair » après un avertissement. | § 4.B. |
| REV-DE-3 a [D] | En équipe, sauvegarder, tout exporter et restaurer réservés à l'Administrateur : ligne « Sauvegardes et exports » de la grille, fermée par défaut aux autres modèles ; vérifier une sauvegarde reste ouvert à tous. | Serveur : déjà vrai [V]. Méthodes nouvelles réservées aussi (§ 4.D). Ligne de la grille : **dépend du contrat de la grille** (§ 6, D-1). |
| REV-DE-3 c [D] | Pas de clé de secours en v1 ; « aucune récupération possible » reste dit. | Aucun moyen de relire le mot de passe gardé (§ 4.A.9). |
| REV-DE-3 e [D] | Dossier proposé pour un nouvel espace synchronisé par OneDrive ou semblable : le logiciel le dit et propose un dossier du PC. | § 4.C. |
| REV-DE-3 b, f | « Créer un projet » ; recette Windows | Hors SAV (consigne de lancement). |
| REV-DE-3 d | Fichier importé homonyme ignoré et signalé (sens de « rattacher », SEC-4). | Hors SAV par la consigne de lancement, alors que le plan (b) 5 le citait : **[O-4]** à confirmer par la coordination (SEC, qui tient l'import). |
| R-14 [D] | Restaurer comme copie ; aucun effacement automatique sans choix explicite. | Rotation seulement si choisie, seulement sur les fichiers écrits par la programmation (§ 4.A.7). |
| CH-85, CH-87 [D, 11 oct.] | Sauvegardes et exports chiffrés POSENC ; coffre chiffré sur tout poste ; secrets en clair permis **sous acceptation tracée** (`vault.ts` l. 1049-1058). | Refuser la programmation sans coffre chiffré est un **choix de SAV** [P] (§ 4.A.3), pas une conséquence de CH-87. L'export en clair (REV-DE-2) remplace pour l'export seul le « mot de passe obligatoire » du 11 oct. |
| R-41, EC-51 [D] | Un fichier existant n'est remplacé que sur confirmation ; jamais un fichier de l'espace. | Export inchangé ; la programmation ne remplace **jamais** rien (§ 4.A.5). |
| EC-61 bis [D] | Export avec autres comptes anonymisés, au choix. | Gardé pour les deux formes d'export. |
| REV-DR-8, REV-PI-5 b [D] | « Pour modifier, il faut voir » ; boutons absents sans droit. | § 4.D, tranche à part après le contrat de la grille. |
| REV-IA-3 [D] | Le Journal suit la grille (fuite à fermer par SEC). | `audit.ts`, les méthodes `backup.audit*` (schémas, types, gestionnaires) restent à SEC. |
| Plan de reprise (d) [D, validé 2026-10-23] | « STU, SAV, PIL : fiche d'abord, relue, **après le contrat de la grille** ». | [H] Lecture de SAV, **à confirmer par la coordination** : seuls les droits (D-1, SAV-8, et la nature `admin` de `freshness` et `scheduleGet`, qui dépend du sens de « Voir » et « Modifier » dans la grille) attendent ce contrat ; le reste n'en dépend pas (§ 7). |

## 2. État réel vérifié (2026-10-23, tête `eb3b7ab`)

Essais rejoués [V] : `npx vitest run tests/integration/backup tests/unit/backup tests/integration/vault tests/unit/vault
tests/unit/appvault tests/integration/audit-identity-vault tests/unit/save-dialog-export-target tests/integration/access-exports-l18`
→ **19 fichiers, 295 essais réussis, 0 échec** (78 s ; rejoué à l'identique par la relecture, 76 s). Aucun e2e rejoué.
Contrôle automatique `node scripts/controle/check-overlaps.mjs --chantier SAV` sur la v1 : « vérification incomplète »
(fiche illisible pour l'outil) ; à rejouer sur la v2 (§ 12).

| Sujet | Constat [V] | Source |
|---|---|---|
| Sauvegarde manuelle | `backup.create` : POSENC avec mot de passe (≥ 8). Sans mot de passe, seul un nom `*.posbackup` est refusé : **tout autre nom produit une archive complète en clair**, appelable depuis l'interface (instantanés internes ; e2e `team-setup.spec.ts` l. 208). Archive écrite dans un temporaire du dossier de destination, relue, puis publiée par `renameWithRetrySync` qui **remplace** un fichier existant (seul un dossier du même nom est refusé). Inscrite au journal `backup.created` (`encrypted` dans `data`), y compris pour l'instantané en clair. | `backup/index.ts` (gestionnaire `backup.create`), `archive.ts` l. 170, 272-278, 395 |
| Sauvegarde automatique | Avant migration seulement, `files/backup/auto/`, clé d'espace au coffre (`backup/auto-<id>`) ; repli en clair sous risque accepté ; jamais effacée. | `index.ts` l. 40-205 |
| Sauvegarde programmée | **N'existe pas** ; absente des 124 branches distantes (`git grep`, hors `hosting`). | — |
| Planificateur voisin | `hosting/backup-schedule.ts` (O) : sauvegarde planifiée **du point**, minuteur 5 min application ouverte, aucun rattrapage, archive roulante, état dans une table propre au poste ; fichiers du poste sous `settingsDir/hosting/`. Autre objet, gabarit réutilisable. | `hosting/backup-schedule.ts`, `service.ts` l. 418, 571-626 |
| Export | `backup.exportData` toujours chiffré (`kind: 'export'`), en flux, anonymisation au choix, destination par `prepareExportTarget` (R-41) ; nom proposé en `.json` alors que le contenu est une enveloppe POSENC. | `contracts/api/backup.ts` l. 60-77, `export.ts` l. 418-529, `BackupPage.tsx` l. 93 |
| Journal | `backup.auditQuery`, `auditFacets`, `auditExportCsv`, `auditIntegrity` : gestionnaires dans `index.ts`, schémas et types dans `backup.ts` ; **domaine SEC** (fuite REV-IA-3, plan (a) l. 17 cite aussi `backup/index.ts`). | `index.ts` l. 391-415 ; `backup.ts` l. 15-25, 86-102, 179-216 |
| Droits | `backup.create/restore/exportData` : `admin` ; `inspect`, `listAutomatic` : lecture ; `progress`/`cancel` toujours permis. **Tous les modèles de rôle ont la lecture sur tout l'espace** : une méthode en lecture du groupe `backup` est lisible par un Observateur. Méthode absente du catalogue : fermée en équipe par défaut. L'écran ne masque aucun bouton. | `catalog.ts` l. 213-219 ; `presets.ts` l. 10 ; `access/decision.ts` l. 73-76 |
| Appels internes | `ctx.app.call` passe par les contrôles d'accès (déjà employé par `extensions`, `hosting`) ; un refus inscrit `access.denied` au journal, dédoublonné seulement sur 60 s. `backup.*` n'est jamais capté ; `password` est un paramètre secret. | `dispatcher.ts` l. 122-143, 274-285 ; `access/service.ts` l. 117, 830-865 ; `capture.ts` l. 55, 77 |
| Coffre | Coffre actif : applicatif déclaré, sinon trousseau, sinon clair accepté ; changer de coffre ou `vault.forget` rend les clés de l'ancien invisibles. Coffre applicatif verrouillé à chaque démarrage : `get`/`keys` lèvent `vaultLocked`. Chaque `set` réécrit tout le coffre applicatif avec une dérivation scrypt (≈ 1 s, synchrone). `available()` est vrai aussi en clair accepté et verrouillé ; l'état exact se lit par `vault.status`, qui n'existe qu'avec un `VaultManager`. | `vault.ts` l. 182-191, 223, 379-412, 538-546, 685-690, 753-756, 822 ; `secrets.ts` l. 127 ; `backend-app.ts` l. 193 |
| Raisons d'archive | `BACKUP_REASONS = ['manual', 'before-migration']`, contrôlées à la lecture : une valeur nouvelle rendrait l'archive illisible par une version plus ancienne. | `src/core/backup/format.ts` l. 30 |
| Opération longue | Une seule à la fois (`OperationTracker`) ; message de refus générique. `hosting.createLocal` et le passage en équipe appellent `backup.create`. | `operation.ts` l. 57-62 ; `hosting/service.ts` l. 397 ; `team-setup/PromoteWizard.tsx` l. 159 |
| Ouverture | `onSessionOpen` est appelé **avant** le rattachement de la session ; `app.onWorkspaceChanged` existe. Le processus du point crée aussi un `BackendApp` (`desktop: false`). | `workspace/manager.ts` l. 117 ; `backend-app.ts` l. 261, 354 ; `sync-server/main.ts` l. 36-44 |
| Dossier proposé | `Documents/Project OS/<nom>` ; aucune détection d'un dossier synchronisé ; seul le dossier réseau est signalé. La restauration propose un dossier et s'ouvre aussi depuis l'accueil **sans espace**. | `backend-app.ts` l. 548-553 ; `network.ts` ; `RestoreBackupDialog.tsx` l. 63 ; `Welcome.tsx` l. 212 |
| Bandeau | Un module peut déjà afficher un panneau sur « Mon travail » (écran d'arrivée) et la liste des projets par `modulePanels` (placement `workspace`). | `my-work/MyWorkPage.tsx` l. 320 ; `features/types.ts` |
| Fermeture | `will-quit` n'attend qu'une ouverture en cours ; aucun crochet de module à la fermeture. | `main.ts` l. 297-320 |
| Registre | `backup/archive.ts`, `index.ts` attribués à **DATA** (actif, branche `codex/corrections-access` absente du dépôt) par `CORR-DATA.md` l. 20-22 et la ligne `UC03.sauvegarde` ; `crypto.ts` et `archive.ts` encore prévus pour DATA (l. 832). `src/renderer/features/backup/**` confié à **U** (actif) par CH-48 (l. 753), `BackupPage.tsx` encore à U (l. 832). En-tête de `backup.ts` : « responsable : Chantier A » (clos). | `REGISTRE_RESPONSABILITES.md` l. 84, 114, 753, 832 |

## 3. Ce qui manque

1. Sauvegarde programmée : réglage une fois, exécution sans y penser, échecs visibles, rotation au choix (REV-DE-1).
2. Bandeau des 7 jours (REV-DE-1).
3. Export en clair après avertissement, chiffré par défaut (REV-DE-2).
4. Détection d'un dossier synchronisé et proposition d'un dossier du PC (REV-DE-3 e).
5. Boutons absents sans droit sur l'écran des sauvegardes (REV-DE-3 a, REV-PI-5 b).

## 4. Conception proposée

### 4.A Sauvegarde programmée [P sauf mention]

1. **Où vivent le réglage et l'état.** Fichier du module **sur le PC** : `<settingsDir>/backup/programmation.json`, écrit de
   façon atomique et privée (`writePrivateFileDurable`, 0600, comme `settings.json` ; précédent : `settingsDir/hosting/`).
   Une entrée par espace, clé = identifiant d'espace, avec : dossier de l'espace (chemin réel), compte qui a programmé,
   dossier de destination, rythme, `keep`, état (`lastSuccessAt`, `lastAttemptAt`, `lastError`, série d'échecs, prochaine
   échéance), liste des fichiers écrits (§ 4.A.7). Rien de secret. Raisons : propre au PC (lettre de la clé USB) ; **jamais
   dans une sauvegarde, l'export ou la synchronisation** ; aucune migration ; lisible coffre verrouillé ; écritures fréquentes
   sans réécrire le coffre. Le fichier n'est **pas** dans le dossier de l'espace.
2. **Mot de passe** : seul dans le coffre, clé `backup/schedule-pw-<id d'espace>` (motif de clé accepté par `KEY_PATTERN`),
   écrit **seulement** au réglage ou au changement de mot de passe, jamais pendant un passage. Avant chaque passage, il est lu :
   `vaultLocked` → état « coffre verrouillé » ; absent (changement de coffre, `vault.forget`, autre PC) → état « mot de passe
   introuvable dans le coffre de ce PC : ressaisissez-le » ; jamais de sauvegarde sans chiffrement.
3. **Coffre requis** [P, choix de SAV] : le réglage n'est accepté que si `vault.status` dit trousseau du système ou coffre
   applicatif déverrouillé. Coffre en clair sous risque accepté : refus, avec la marche à suivre pour créer un coffre
   applicatif (toujours possible) — un mot de passe de sauvegarde en clair sur le disque du PC qui porte aussi l'espace
   annulerait l'intérêt du chiffrement. Sans `VaultManager` (essais, processus du point) : coffre de l'application tel quel.
   Effet écrit à l'écran : sous Linux sans trousseau, ou avec un coffre applicatif, il faut **déverrouiller le coffre à chaque
   démarrage**, sinon rien n'est sauvegardé (le bandeau finit par le dire).
4. **Rythmes.** v1 : « chaque jour à HH:MM », « chaque semaine, le <jour> à HH:MM » (jours 1 = lundi … 7 = dimanche, ISO) ;
   proposé par défaut : **chaque vendredi à 12:00** [P]. Heure locale du PC ; changement d'heure : une heure qui n'existe pas
   (passage à l'heure d'été) est reportée à la première minute valide, une heure en double n'est faite qu'une fois.
   **Rattrapage** : une échéance manquée est faite au premier passage suivant, une seule fois quel que soit le nombre
   d'échéances manquées. « À la fermeture » : tranche à part (SAV-7), dépend d'un crochet hors zone (D-4).
5. **Exécution et publication.**
   - Minuteur interne (gabarit de `hosting/backup-schedule.ts` : 5 min, application tenue faiblement, jamais de tâche du
     système), armé **seulement** si `ctx.app.opts.desktop` est vrai (pas dans le processus du point), créé hors de tout appel.
     Premier passage **2 minutes après** l'ouverture d'un espace (abonnement `app.onWorkspaceChanged`, pas `onSessionOpen`,
     appelé avant le rattachement).
   - Le passage appelle `backup.scheduleRunNow` par `ctx.app.call` (méthode `admin`, contrôlée comme un geste de l'écran) ; le
     gestionnaire fait tout le travail : aucun champ « programmée » ajouté à `backup.create`, donc rien à forger depuis l'écran.
   - **Compte** : avant l'appel, le passage vérifie que le compte actif est **celui qui a programmé** (comme les exécutions
     planifiées des extensions, `extensions/service.ts` l. 1574) ; sinon rien n'est appelé (aucun `access.denied`), état
     « en attente du compte qui a programmé ». Un refus d'accès réel (droit retiré) met l'état « non autorisé » et suspend les
     tentatives jusqu'à un nouveau réglage, un changement de compte ou une réouverture : au plus **une** ligne `access.denied`
     par ouverture.
   - **Jamais d'écrasement**, sans dépendre des liens physiques (refusés par une clé FAT/exFAT ou un partage ; le repli de
     `publishWithoutReplace` contrôle puis renomme et **remplace** un fichier apparu entre-temps, prouvé par la sonde du
     tour 2) : nom `<nom de l'espace> <AAAA-MM-JJ HHhMMmSS> <8 derniers caractères de l'id d'espace> (programmée).posbackup`
     (nom portable ; les 8 premiers d'un UUID v7 ne sont qu'un horodatage) ; **au moment de la publication seulement**,
     réservation du nom par création exclusive (`open(…, 'wx')`, fichier vide) — nom pris : ` (2)`, ` (3)`… sur la réservation,
     sans refaire l'archive — puis renommage du temporaire **sur notre réservation**, avec les nouvelles tentatives de
     `renameWithRetrySync` (antivirus). Une réservation vide laissée par un arrêt brutal est retirée au passage suivant
     (seulement si vide et présente dans l'état). Option `publish` ajoutée à `createArchive` (`publishOnReservedName`) ; la sauvegarde manuelle garde
     son comportement. Raison du manifeste gardée à `manual` (compatibilité, § 2) ; la programmation se lit dans le nom et le
     journal (`backup.scheduled_created`, `{ fileName, size }` : nom aligné sur le code, D-252).
   - **État écrit pour l'espace sauvegardé** (identifiant pris au début), même si l'espace courant a changé à la fin.
   - **Mode équipe** : la sauvegarde copie la réplique de ce PC, qui peut être en retard sur le point ; l'écran le dit.
6. **Une opération longue à la fois.** Pas de préemption : si une sauvegarde programmée est en cours, le message
   de refus des autres opérations dit « une sauvegarde programmée est en cours (x %) : annulez-la depuis « Sauvegarde et
   restauration » ou attendez sa fin » (message de `operation.ts`, repris par `hosting.createLocal`, le passage en équipe et
   l'export CSV du journal, qui rendent l'erreur telle quelle) ; l'indicateur de progression est visible dans l'écran et dans
   le panneau du bandeau avec « Annuler ». Annuler une sauvegarde programmée la **reporte à l'échéance suivante** (pas de
   nouvelle tentative 30 min plus tard). Si une autre opération est en cours au moment de l'échéance, le passage attend le
   suivant. `BackupProgress` reçoit un champ `scheduled: boolean` pour écrire ce message et l'indicateur. **Annulation** :
   `backup.cancel` reste toujours permise pour l'opération qu'on a lancée ; pour une sauvegarde **programmée**, seul un compte
   qui a le droit de sauvegarder l'annule (contrôle dans le gestionnaire, sans changer le catalogue) ; un autre compte reçoit
   un refus explicite. Limite connue : la copie de la base (`VACUUM INTO`) et la dérivation scrypt (≈ 1 s) sont synchrones et
   figent brièvement l'interface à chaque passage, comme une sauvegarde manuelle.
7. **Rotation** (« garder les N dernières » ; le propriétaire a cité « les 10 dernières » ; N de 1 à 99 et « tout garder » par
   défaut sont des propositions [P]). Après une sauvegarde programmée **réussie et relue**, sont effacées seulement les plus
   anciennes **de la liste des fichiers écrits par la programmation pour cet espace et ce dossier**. Pour chaque fichier, la
   liste garde nom, taille, date, **sel et préfixe de nonce de l'en-tête POSENC** (tirés au sort par fichier,
   `crypto.ts` l. 105-113). Un fichier n'est effacé que si : dossier de destination inchangé et pas un lien ni une jonction
   (chemin réel égal au chemin enregistré), fichier ordinaire (pas un lien), même taille, en-tête `kind: 'posbackup'` avec le
   même sel et le même préfixe, identité **revérifiée sous le nom de mise à l'écart** juste avant l'effacement. Identité réfutée
   (autre fichier sous ce nom) : retiré de la liste **sans être effacé** ; seulement reportée (plafond de 20 effacements par
   passage, erreur, fichier absent, autre dossier) : **gardé dans la liste**. Liste bornée à 200 (`SCHEDULE_FILES_MAX`) ; au-delà,
   les plus anciennes sortent de la liste sans effacement (révisé le 2026-10-25 : la borne N + 20 rendait des fichiers
   orphelins, § SAV-5). N compte les sauvegardes **présentes** à l'identité prouvée (révisé le 2026-10-25, O-9). Un effacement qui échoue (fichier retenu, `EBUSY`,
   clé retirée) ne met pas la sauvegarde en échec : le fichier reste dans la liste et sera retenté après la réussite suivante. Jamais une sauvegarde manuelle, d'un autre espace, d'un autre PC, renommée ou
   étrangère. Chaque effacement au journal (`backup.pruned`, nom). Baisser N : l'écran demande confirmation (« 8 sauvegardes
   seront effacées après la prochaine réussite ») ; rien n'est effacé avant la sauvegarde suivante réussie.
8. **Bandeau des 7 jours.** Dernière sauvegarde réussie = la plus récente de : journal de l'espace (`events`, action
   `backup.created` avec `data.encrypted = true`, `entity_id` = identifiant de l'espace courant ; lecture SQL simple, sans
   `audit.ts`) et `lastSuccessAt` du réglage. Ne comptent pas : instantané interne en clair, sauvegarde automatique avant
   mise à jour, sauvegardes de l'espace d'origine d'une copie (autre identifiant). Copie restaurée à l'identique : elle hérite
   des lignes antérieures à la sauvegarde restaurée (le bandeau vient donc plus tôt, jamais plus tard). Copie restaurée
   « comme copie » (nouvel identifiant, date de création conservée) : l'âge se compte depuis `backup.restored_as_copy`, texte
   « Cette copie n'a pas encore été sauvegardée ». Bandeau si plus de 7 jours, ou jamais sauvegardé et espace créé (ou copie
   restaurée) il y a plus de 7 jours ; seuil fixe (décision). Texte : « Dernière sauvegarde
   réussie il y a 12 jours » / « Cet espace n'a jamais été sauvegardé » + cause si la programmation échoue (« clé USB absente
   depuis mardi ») + « Sauvegarder maintenant » / « Programmer » ; « Plus tard » le masque jusqu'au prochain démarrage.
   Affiché par `modulePanels` (placement `workspace`) : « Mon travail » et liste des projets, **sous la liste, en bas de
   page** — ce n'est pas un vrai bandeau : REV-DE-1 ne sera déclaré « fait » qu'avec l'emplacement en tête d'écran (D-3) ;
   d'ici là, limite écrite. Méthode réservée (§ 4.D) ; l'écran lit d'abord `access.myPermissions` (toujours permise) et
   **n'appelle pas** `backup.freshness` ni `scheduleGet` sans le droit : aucun `access.denied` en parcourant les écrans.
9. **Pas de clé de secours (REV-DE-3 c).** Aucun moyen de relire le mot de passe ; l'écran dit « Notez ce mot de passe
   ailleurs : sur un autre PC il sera demandé, aucune récupération n'est possible » et demande « J'ai noté le mot de passe ».
   Changer le mot de passe ne vaut que pour les sauvegardes suivantes.
10. **Dossier de destination** choisi par `shell.chooseDirectory`, doit exister, refusé dans l'espace (`refuseInsideDirectory`).
    Remarques non bloquantes : même disque que l'espace ; dossier synchronisé (§ 4.C : la sauvegarde chiffrée part dans le
    nuage) ; dossier réseau.
11. **Retirer la programmation** : efface l'entrée et le mot de passe du coffre ; aucun fichier de sauvegarde effacé.
12. **Échecs** (dossier absent, disque plein, droits du système, coffre) : cause en clair, nouvelle tentative toutes les
    30 minutes [P] application ouverte ; **une** ligne de journal par série (`backup.schedule_failed`, première après une
    réussite). Rien de partiel à destination (temporaire supprimé ; essais d'interruption existants).
13. **Contenu des lignes de journal** : le Journal est lisible par tout compte qui lit l'espace (`catalog.ts` l. 207) et rend
    `data` en entier ; `backup.created` y porte déjà le chemin. Les actions nouvelles n'y mettent **ni dossier, ni chemin, ni
    cause** : `backup.schedule_set` (`{ rhythm, keep }`), `backup.schedule_cleared` (`{}`), `backup.schedule_failed`
    (`{ kind: 'destination' | 'disk' | 'vault' | 'access' | 'other' }`), `backup.pruned` (`{ count }`) ; le passage
    programmé inscrit `backup.scheduled_created` (`{ fileName, size }`, jamais le chemin ; nom aligné sur le code, D-252).
    La cause détaillée reste dans l'état
    réservé (`scheduleGet`). Le chemin déjà inscrit par la sauvegarde manuelle relève de SEC (rangement des événements
    `backup.*` sous la ligne « Sauvegardes et exports », REV-IA-3) : demande D-8.
14. **Fichier de réglage** : une seule instance de l'application par session du système (`main.ts` l. 170) écrit
    `programmation.json` ; protection sous Windows par l'héritage des droits NTFS du dossier des réglages (CH-102), pas par
    le mode 0600. Fichier illisible : copie gardée à côté (`programmation.illisible-<date>.json`), état « réglage illisible »
    affiché, rien n'est sauvegardé ni effacé jusqu'à un nouveau réglage. Profil du poste réinitialisé (nouvel identifiant) :
    état « autre compte » expliqué (« le profil de ce PC a changé : confirmez la programmation »).

### 4.B Export au choix (REV-DE-2) [P sauf mention]

- Écran : « Chiffré (recommandé) » coché par défaut, ou « En clair ». « En clair » ouvre un avertissement à confirmer : « Le
  fichier sera lisible par quiconque l'obtient. Il contient toutes les données de l'espace, y compris celles des autres
  comptes (sauf noms anonymisés si vous cochez la case) et des données propres à ce PC. » ; « Exporter en clair » / « Annuler ».
- Contrat : `backup.exportData` reçoit **soit** `password`, **soit** `plain: true` ; ni l'un ni l'autre, ou les deux :
  `VALIDATION`, rien écrit. Un oubli de mot de passe ne produit jamais un fichier en clair.
- En clair : même document `project-os/export` v1, écrit en flux par l'**aide commune** `streamExportFile`
  (`export-target.ts`, R-41 : « aucune seconde écriture atomique »), comme l'export chiffré. Demande D-9 au responsable de
  l'aide (R, ligne `UC25.remplacer-export`) : option de temporaire privé avec marqueur (processus et nom du poste) et
  nettoyage des temporaires orphelins sur le modèle de `cleanStaleTemps` (jamais celui d'un autre poste encore vivant).
  Limite écrite d'ici là : après un arrêt brutal, un temporaire **en clair** peut rester dans le dossier de destination ;
  l'avertissement le dit. `ExportResult.encrypted: false` ; journal `data.exported` avec `encrypted` dans les deux cas.
- Noms proposés : chiffré `… export.posexport` (n'est pas du JSON lisible ; filtre « Export chiffré Project OS »), en clair
  `… export.json`. L'ouverture d'un `.posexport` par Project OS n'est pas prévue (inchangé).
- Hors périmètre : export CSV du journal (SEC) [O-1].
- **Sauvegarde toujours chiffrée (REV-DE-2)** : aujourd'hui `backup.create` sans mot de passe sous un nom autre que
  `.posbackup` écrit une archive complète en clair, et l'interface peut l'appeler directement (§ 2) — ce qui contourne
  l'avertissement de l'export en clair. Correction proposée (tranche SAV-1b) : l'archive en clair n'est acceptée que pour un
  **appel imbriqué** (`depth ≥ 1`, `workspace/call-context.ts` l. 89 : `hosting.createLocal`, `hosting.createPoint`) ou dans
  le processus du point (`desktop: false`, `sync-server/authority.ts` l. 554-561) ; un appel direct de l'écran sans mot de
  passe est refusé (`VALIDATION`). Effet : l'e2e `team-setup.spec.ts` l. 207-208 (chantier P) doit passer par
  une archive chiffrée déchiffrée dans l'essai (`hosting.createPoint` n'existe pas) — demande D-7. [O-6] à confirmer par la coordination (comportement dont dépendent
  d'autres chantiers).

### 4.C Dossier synchronisé (REV-DE-3 e) [P]

- Fonction `detectSyncedFolder(path, { env, platform, home, resolve, exists })` → `null` ou `{ service, root }` dans
  `src/backend/modules/backup/synced-folder.ts`. Le dossier proposé pour un nouvel espace **n'existe pas encore** : la
  fonction prend **le plus proche parent existant**, en calcule le chemin réel (seul accès au système de fichiers, injecté
  pour les essais ; jamais de liste d'un dossier, jamais le chemin réel rendu à l'appelant), puis compare **le texte** de ce
  chemin aux racines connues : chemin sous une racine OneDrive (`%OneDrive%`,
  `%OneDriveCommercial%`, `%OneDriveConsumer%`, dossiers `OneDrive`/`OneDrive - <organisation>` du profil, « Documents »
  redirigé compris) ; Dropbox, Google Drive (« Mon Drive », « My Drive »), iCloud Drive, Nextcloud, ownCloud, pCloud, Box
  reconnus par leur dossier racine sous le profil ou leur variable. Jamais d'exception ni de réseau. Limites écrites : service
  non reconnu non signalé ; bibliothèques SharePoint synchronisées (dossier au nom de l'organisation sous le profil, hors
  `%OneDriveCommercial%`) reconnues seulement si leur racine est sous un dossier « <organisation> » déclaré par OneDrive [H].
- Dossier du PC proposé : `<profil>/Project OS/<nom>` s'il n'est pas lui-même synchronisé ; sinon avertissement seul.
- Méthode `backup.checkDirectory({ path, name? })` → `{ synced, alternative }`, **toujours permise** (réglage du poste, sans
  donnée de l'espace, utilisable sans espace ouvert) : employée par la restauration (zone SAV, ouverte aussi depuis l'accueil)
  et par la programmation ; et, pour la création d'un espace, par `Welcome.tsx` (demande D-2, sans changer `core.ts` ni
  `backend-app.ts`). Jamais un refus.
- [H] Jamais essayé sous un vrai Windows avec OneDrive : recette sur VM Windows 11 (REV-DE-3 f).

### 4.D Réservation à l'administrateur et boutons absents [P]

- Méthodes nouvelles **toutes `admin`** du groupe « Sauvegardes et exports » (réglage, lecture du réglage, retrait, lancement,
  fraîcheur pour le bandeau), sauf `checkDirectory` (toujours permise). Lecture du réglage en `admin` : le dossier, le rythme
  et `lastError` ne sont pas montrés à un Observateur (tous les modèles lisent tout l'espace, § 2).
- **Dès SAV-2 et SAV-4** (sans attendre la grille) : l'écran lit `access.myPermissions` et n'appelle une méthode réservée
  que si le compte l'a ; essai : zéro `access.denied` pour un Observateur qui parcourt « Mon travail », la liste des projets et
  l'écran des sauvegardes.
- `BackupPage` : en équipe, cartes « Sauvegarder », « Restaurer », « Exporter », « Programmer » **absentes** pour un compte
  sans le droit (lu par `access.myPermissions`), phrase « réservé à l'administrateur de l'espace » ; « Vérifier » reste. Le
  serveur reste la seule barrière. Tranche SAV-8, **après le contrat de la grille** (ligne « Sauvegardes et exports »).

## 5. Contrat proposé (`src/core/contracts/api/backup.ts`, additif) [P]

Ajouts seulement, dans des blocs séparés des méthodes `backup.audit*` (SEC) :

```ts
'backup.scheduleGet': noParams,                       // réglage et état sur ce PC (admin)
'backup.scheduleSet': z.strictObject({
  directory: filePath,
  rhythm: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('daily'), time: hhmm }),
    z.strictObject({ kind: z.literal('weekly'), day: z.number().int().min(1).max(7), time: hhmm }),
  ]),
  keep: z.number().int().min(1).max(99).nullable(),   // null = tout garder
  password: backupPassword.optional(),                // requis au premier réglage ou si introuvable au coffre
  passwordNoted: z.literal(true),
}),
'backup.scheduleClear': noParams,
'backup.scheduleRunNow': noParams,                    // passage programmé (minuteur) ou « Lancer maintenant »
'backup.freshness': noParams,                         // { lastSuccessAt, days, due } (admin)
'backup.checkDirectory': z.strictObject({ path: filePath, name: z.string().trim().max(120).optional() }),
// backup.exportData : password facultatif + plain: z.literal(true).optional(), exactement l'un des deux
// BackupProgress : champ `scheduled: boolean` (message de refus et indicateur, § 4.A.6)
// backup.create sans mot de passe : réservé aux appels imbriqués et au processus du point (SAV-1b, [O-6])
```

`BackupSchedule` : `configured`, `directory`, `rhythm`, `keep`, `nextDueAt`, `lastSuccessAt`, `lastAttemptAt`, `lastError`,
`state: 'ok' | 'due' | 'running' | 'failing' | 'vault-locked' | 'vault-unusable' | 'password-missing' | 'moved' |
'other-account' | 'not-allowed'`, `synced`. Mot de passe jamais rendu ; paramètre secret. Actions de journal nouvelles :
`backup.schedule_set`, `backup.schedule_cleared`, `backup.schedule_failed`, `backup.scheduled_created`, `backup.pruned`
(libellés : D-5).

## 6. Zone, chevauchements et demandes

**Chevauchements à résoudre avant l'inscription (P-1, P-4)** :

| Avec | Fichiers | Proposition |
|---|---|---|
| DATA (actif au registre ; branche `codex/corrections-access` absente) | `backup/archive.ts`, `backup/index.ts` (`CORR-DATA.md` l. 20-22, ligne `UC03.sauvegarde`), `archive.ts` et `crypto.ts` (l. 832) | Retirer ces chemins de DATA et déplacer `UC03.sauvegarde` vers SAV (ligne déplacée, DATA prévenue). |
| U (actif, CH-48) | `src/renderer/features/backup/**`, `BackupPage.tsx` (l. 832), essais `tests/unit-web/backup-autos-chargement.test.ts`, `backup-annulation-reste.test.ts` | Transfert de `features/backup/**` et de ces deux essais à SAV (moment B) ; `tests/e2e/resilience.spec.ts` reste à U, SAV écrit son propre e2e. |
| Coordination (lignes `UC03.export-complet`, `UC03.restaurer-copie`, registre l. 237-238) | `backup/export.ts`, `contracts/api/backup.ts`, `features/backup/RestoreBackupDialog.tsx` | Lignes déplacées vers SAV (fonctions intégrées, SAV les reprend avec leurs essais). |
| A (clos ; ligne `UC03.flux-zip64`, registre l. 115) | `backup/operation.ts`, `backup/stream-zip.ts`, `backup.progress`, `backup.cancel` | Ligne déplacée vers SAV (SAV modifie `operation.ts` : message de refus, marqueur `scheduled`, annulation réservée). |
| R (ligne `UC25.remplacer-export`, registre l. 279) | `src/backend/util/export-target.ts` | Reste à R / coordination ; SAV l'emploie sans le modifier ; option de temporaire privé demandée (D-9). |
| COORD (ligne TECH.ecriture-atomique) | `src/backend/util/files.ts` | Non modifié : la réservation de nom est écrite dans `archive.ts` (zone SAV). |
| SEC (actif) | `backup/audit.ts` ; dans `index.ts` les gestionnaires `backup.audit*` ; dans `backup.ts` les schémas et types `backup.audit*` | `audit.ts` à SEC. `index.ts` et `backup.ts` : fichiers **partagés par passage**, ordre fixé par la coordination (proposé : passage de SEC pour la fuite du Journal d'abord s'il est prêt, sinon SAV-1 d'abord, chaque passage annoncé dans les deux fiches) ; SAV ne touche à aucune ligne `audit*`. Modifications du contrat au journal des contrats de la coordination. |

## Fichiers attribués

Proposés, **à inscrire par la coordination** (rien n'est modifié avant) :

- `src/backend/modules/backup/anonymize.ts`, `src/backend/modules/backup/archive.ts`, `src/backend/modules/backup/crypto.ts`, `src/backend/modules/backup/export.ts`, `src/backend/modules/backup/operation.ts`, `src/backend/modules/backup/schema.ts`, `src/backend/modules/backup/stream-zip.ts`
- fichiers nouveaux du module : `src/backend/modules/backup/schedule.ts`, `src/backend/modules/backup/schedule-store.ts`, `src/backend/modules/backup/synced-folder.ts`
- `src/backend/modules/backup/index.ts` seulement par passage avec SEC, hors gestionnaires `backup.audit*`
- `src/core/contracts/api/backup.ts` seulement par passage avec SEC, hors schémas et types `backup.audit*`
- `src/renderer/features/backup/**` (après transfert depuis U)
- essais : `tests/unit/backup-schedule*.test.ts`, `tests/integration/backup-schedule*.test.ts`, `tests/unit/backup-dossier-synchronise.test.ts`, `tests/integration/backup-export-clair*.test.ts`, `tests/unit-web/backup-*.test.ts`, `tests/e2e/sauvegarde-programmee.spec.ts`, `tests/e2e/export-au-choix.spec.ts`
- `docs/chantiers/SAV-sauvegarde-export.md`

**Demandes à la coordination (P-9)** :

| Id | Fichier (responsable) | Demande | Bloque |
|---|---|---|---|
| D-0 | registre, `CORR-DATA.md`, CH-48 | Résoudre les trois chevauchements ci-dessus ; mettre l'en-tête « responsable » de `backup.ts`/`index.ts` à SAV. | inscription |
| D-1 | `src/core/access/catalog.ts` (**file de la coordination** : `sd-T1c` → `uc08-RJ` → …, registre l. 574) et **contrat de la grille** (COORD) | Un rang dans la file ; précisions (texte § 9) ; ranger les méthodes dans la ligne « Sauvegardes et exports » ; garder `backup.inspect` (« Vérifier ») ouvert à tous sous la grille (REV-DE-3 a). Sans précision, la règle par défaut ferme déjà en équipe (sûr) mais `checkDirectory` serait refusée en équipe. | SAV-8 ; `checkDirectory` en équipe |
| D-2 | `src/renderer/shell/Welcome.tsx` (COORD / U) | Appeler `backup.checkDirectory` sur le dossier proposé à la création et afficher l'avertissement + « Utiliser <dossier du PC> ». SAV fournit le composant d'affichage dans `features/backup/` (exporté, comme `RestoreBackupDialog`). | création d'espace (SAV-6) |
| D-3 | `features/types.ts` (COORD) + `shell/WorkspaceLayout.tsx` (U) | Confort : emplacement de bandeau de module au-dessus de tout écran. | non |
| D-4 | `src/main/main.ts`, `src/backend/modules/types.ts`, `backend-app.ts` (COORD) | Crochet de fermeture avec progression et « Fermer sans sauvegarder ». | SAV-7 seulement |
| D-5 | `src/core/journal/action-labels.ts` (COORD) | Libellés : « Programmation de la sauvegarde », « Programmation retirée », « Échec de la sauvegarde programmée », « Ancienne sauvegarde effacée (garder les N dernières) ». | libellés du Journal |
| D-6 | `docs/guide/02-espace-sauvegarde.md`, `docs/STATUS.md` (COORD / S) | Mise à jour après intégration ; texte fourni par SAV. | — |
| D-7 | `tests/e2e/team-setup.spec.ts` (P) | Produire l'archive initiale par `hosting.createPoint` ou avec un mot de passe, si [O-6] est accepté. | SAV-1b |
| D-8 | SEC (Journal, REV-IA-3) | Ranger les événements `backup.*` sous la ligne « Sauvegardes et exports » : le chemin de `backup.created` est aujourd'hui lisible par tout compte qui lit le Journal. | — (fuite existante, signalée) |
| D-9 | `src/backend/util/export-target.ts` (R / COORD) | Option de temporaire privé avec marqueur et nettoyage des orphelins pour `streamExportFile`. | limite levée de SAV-1 |
| D-10 | `docs/chantiers/README.md` (COORD) | Ligne SAV : UC-03, UC-02, UC-36. | — |

**Lignes proposées au registre (moment A, étape 3), état `prévu`, responsable SAV** :
`UC03.sauvegarde-programmee` (SAV-2 à SAV-5, SAV-7), `UC03.export-au-choix` (SAV-1), `UC03.sauvegarde-toujours-chiffree`
(SAV-1b), `UC02.dossier-synchronise` (SAV-6), `UC03.boutons-absents` (SAV-8) ; lignes déplacées : `UC03.sauvegarde`,
`UC03.flux-zip64`, `UC03.export-complet`, `UC03.restaurer-copie`.

## 7. Tranches (chiffrage demandé par REV-DE-1)

Chaque tranche : contrôle `check-overlaps --chantier SAV`, essais capables d'échouer (chacun vu **rouge** avant correction ou
sur un défaut injecté puis retiré), relecture hostile par un agent distinct (Opus 5.5, xhigh ; sécurité au moins high),
`npm run check` complet puis e2e de la tranche, commit titré par l'identifiant, branche poussée. Estimations **avec** un tour
de relecture et de reprise par tranche.

| Id | Contenu | Essais principaux (doivent pouvoir échouer) | Estim. |
|---|---|---|---|
| **SAV-1** | Export au choix : contrat (`password` XOR `plain`), écriture en clair par `streamExportFile`, journal `encrypted`, écran (choix + avertissement), extension `.posexport`. | ni l'un ni l'autre / les deux → `VALIDATION`, rien écrit ; en clair : JSON parsable dont les sections égalent celles d'un export chiffré **fait juste avant sur une copie figée** (journal comparé hors des lignes `data.exported`) ; anonymisé : noms et identifiants des autres comptes absents des sections structurées et des colonnes d'auteur (portée garantie par CH-67, pas le texte libre) ; remplacement non confirmé → `CONFLICT` ; annulation → ni fichier ni temporaire ; e2e : export en clair impossible sans l'avertissement. | 1 j |
| **SAV-1b** | Sauvegarde toujours chiffrée (si [O-6] accepté) : archive en clair seulement pour un appel imbriqué ou le processus du point. | appel direct sans mot de passe vers `x.zip` → `VALIDATION`, rien écrit ; `hosting.createLocal` et l'état initial du point fonctionnent toujours ; e2e `team-setup` adapté (D-7). | 0,5 j |
| **SAV-2** | Réglage : contrat, `programmation.json`, mot de passe au coffre, refus sans coffre chiffré, dossier refusé dans l'espace, retrait, états `moved`, `password-missing`, `vault-locked`. | clair accepté → refus, rien gardé ; coffre applicatif verrouillé → `vault-locked`, réglage lisible ; bascule trousseau → coffre applicatif, puis `vault.forget` → `password-missing` ; mot de passe absent de la réponse, du journal et de `programmation.json` (recherche de la chaîne) ; dossier dans l'espace (lien compris) → refus ; deux espaces séparés ; copie à l'identique ailleurs → `moved` ; Observateur → `scheduleGet` refusé. | 1,5 j |
| **SAV-3** | Exécution : minuteur (application de bureau seulement), premier passage différé, échéances et rattrapage, changement d'heure, compte qui a programmé, publication sans remplacement, état de l'espace sauvegardé. | horloge injectée : vendredi 11:59 rien, 12:00 une, 12:05 rien ; trois échéances manquées → une ; 2026-10-25 (heure d'hiver) et 2027-03-28 (heure d'été) ; **fichier créé au nom cible pendant l'écriture jamais remplacé**, avec échec du lien physique injecté (`EPERM`, `EISDIR`) et sans ; réservation vide d'un arrêt simulé retirée, réservation non vide jamais touchée ; nom pris → ` (2)` sans refaire l'archive ; aucun écrit avec un autre compte actif et **zéro** `access.denied` ; droit retiré → une seule `access.denied` par ouverture ; fichier relu par `backup.inspect` ; minuteur absent avec `desktop: false`. | 1,5 j |
| **SAV-4** | Échecs, priorité, bandeau : série d'échecs, nouvelle tentative, message de refus des autres opérations, annulation qui reporte, `backup.freshness`, panneau `modulePanels`. | dossier supprimé → `failing`, une ligne de journal pour deux échecs, réussite au retour ; `hosting.createLocal` pendant un passage → message qui nomme la sauvegarde programmée ; annulation → aucune tentative avant l'échéance suivante ; bandeau à 7 j + 1 min, pas à 6 j 23 h ; instantané en clair, sauvegarde automatique et sauvegarde de l'espace d'origine (copie) **ignorés** ; Observateur → `freshness` refusé côté serveur, et **zéro** `access.denied` en parcourant les écrans (l'écran n'appelle pas) ; annulation d'une programmée par un compte sans droit → refus ; copie restaurée : âge compté depuis la restauration ; lignes de journal sans chemin ni cause (recherche du dossier dans `events`) ; `programmation.json` corrompu → état « réglage illisible », copie gardée, rien effacé. | 2 j |
| **SAV-5** | Rotation « garder les N dernières ». | N = 2, quatre passages → deux plus récents restent ; manuelle, étrangère, POSENC étrangère **de même taille**, autre espace dans le même dossier : jamais effacés ; dossier remplacé par un lien ou une jonction → rien effacé ; échec → rien effacé ; baisse de N → rien avant la réussite suivante ; `backup.pruned`. | 1 j |
| **SAV-6** | Dossier synchronisé : `synced-folder.ts`, `backup.checkDirectory`, restauration, programmation, composant pour D-2. | table de chemins Windows et Linux (OneDrive personnel et professionnel, Documents redirigé, Dropbox, faux positif « OneDrive-notes » hors profil, casse, lien, **dossier proposé inexistant sous une racine OneDrive**) ; proposition seulement si non synchronisée ; e2e restauration avec `OneDrive` simulé. | 1 j |
| **SAV-7** | « À la fermeture » (après D-4). | fermeture → sauvegarde puis sortie ; « Fermer sans sauvegarder » → sortie, rien de partiel ; échec → fermeture jamais bloquée. | 1 j |
| **SAV-8** | Boutons absents (après le contrat de la grille et D-1). | compte sans droit en équipe : cartes absentes, « Vérifier » présente ; usage seul : tout présent. | 0,5 j |
| **SAV-9** | Intégration : texte du guide (D-6), `npm run verify` sur l'assemblage, fiche, registre. | suite complète verte. | 0,5 j |
| **SAV-10** | Archive d'état initial sans données du poste pour `sd-HEBERGE` (D-28), après SAV-2 à SAV-6 et SAV-1b ; contenu écrit par SD. | à écrire avec SD : l'archive ne contient aucune donnée du poste ; refus hors de l'appelant prévu. | à chiffrer |

Ordre : SAV-1 (après le passage de SEC sur `backup.ts` et `index.ts`, ou avant lui selon [O-5]) → SAV-1b (si [O-6]) → SAV-2 →
SAV-3 → SAV-4 → SAV-5 → SAV-6 ; SAV-7 et SAV-8 dès leurs dépendances levées ; SAV-9 ; SAV-10 quand `sd-HEBERGE` est validée (D-28).
Total ≈ **10,5 jours** de session, hors attente des demandes.

## 8. Limites, risques, hypothèses

- [H] Rien ne tourne application fermée ou espace fermé : le rattrapage et le bandeau sont les seuls recours ; aucune tâche
  planifiée du système (comme le planificateur du point).
- Coffre applicatif ou Linux sans trousseau : déverrouillage à chaque démarrage, sinon pas de sauvegarde (dit à l'écran).
- `VACUUM INTO` synchrone : bref figement à l'échéance sur un gros espace (existe déjà pour la sauvegarde manuelle).
- Lettre de la clé USB qui change sous Windows : « dossier introuvable » jusqu'à un nouveau choix.
- En équipe : copie de la réplique du PC, éventuellement en retard sur le point.
- [H] Détection OneDrive non essayée sous Windows (pas de VM dans le cloud).

## 9. Texte prêt pour D-1 (catalogue)

```ts
'backup.scheduleGet': a('Lire la programmation de la sauvegarde', 'backup'),
'backup.scheduleSet': a('Programmer la sauvegarde de l’espace', 'backup'),
'backup.scheduleClear': a('Retirer la programmation de la sauvegarde', 'backup'),
'backup.scheduleRunNow': a('Lancer la sauvegarde programmée', 'backup'),
'backup.freshness': a('Date de la dernière sauvegarde réussie', 'backup'),
'backup.checkDirectory': always('Signaler un dossier synchronisé', 'backup', 'Examine un dossier de ce poste (OneDrive ou semblable), sans lire les données de l’espace.'),
```

## 10. Points ouverts

- [O-1] Export CSV du journal en clair au choix : à proposer à SEC.
- [O-2] Valeurs par défaut (vendredi 12:00, « tout garder », 30 min entre deux tentatives, « Plus tard » jusqu'au prochain
  démarrage, `.posexport`) : choix réversibles de SAV, signalés à la restitution.
- [O-3] « À la fermeture » dépend de D-4 ; refusé, il reste quotidien et hebdomadaire.
- [O-4] REV-DE-3 d (homonyme à l'import) : cité dans le plan (b) 5, exclu par la consigne de lancement ; à confirmer pour SEC.
- [O-5] Ordre de passage avec SEC sur `index.ts` et `backup.ts`.
- [O-6] Sauvegarde complète en clair réservée aux appels internes (SAV-1b, REV-DE-2) : comportement dont dépendent P et O.
- [O-7] REV-DE-1 n'est « fait » qu'avec le bandeau en tête d'écran (D-3) ; d'ici là le panneau en bas de page est une limite.
- [O-8] **Tranchée le 2026-10-25** (propriétaire, « Garder + message ») : les entrées gelées après une incohérence de dates
  restent gelées pour toujours, jamais effacées ; **l'écran** (branchement SAV-5) affiche « N anciennes sauvegardes ne seront
  pas effacées automatiquement : vous pouvez les supprimer vous-même ». Pas de bouton « reprendre », pas de version 2 de l'état.
- [O-9] **Tranchée le 2026-10-25** (propriétaire, « Les présentes ») : N compte les sauvegardes **présentes** sur la clé
  branchée (« N par clé » avec deux clés en alternance ; N restent même après un effacement à la main). Comportement actuel.
- [O-10] Recette Windows de la rotation : lecture seule (`0o444`), FAT32 et exFAT (liens refusés, renommage), `.efface-*`.
- [O-11] **Tranchée le 2026-10-25** (propriétaire, « Ne pas y toucher ») : les sauvegardes sorties de la liste de 200 ne
  sont jamais effacées par le logiciel, qui n'efface que ce qu'il a écrit et suit encore ; la personne les supprime elle-même.
  Comportement actuel. À dire à l'écran au passage de « tout garder » à « garder N » quand la liste a atteint 200 (branchement).

## 12. Relecture hostile

- **Tour 1 (v1, `ffbea6ed`)** : agent distinct, Opus 5.5 xhigh, lecture seule. Verdict **« fiche refusée »**. Bloquants :
  (1) réglage et état dans le coffre (disparition au changement de coffre, illisible verrouillé, scrypt à chaque écriture) ;
  (2) publication qui remplace un fichier existant. Majeurs : § 2 faux sur les bandeaux ; fiche illisible pour le contrôle ;
  chevauchements DATA, U, SEC non déclarés ; mauvais compte et `access.denied` en série ; lecture du réglage ouverte à un
  Observateur ; priorité entre opérations ; bandeau comptant l'instantané en clair et les copies ; dépendance au contrat de
  la grille ; restauration sans méthode pour le dossier synchronisé. Mineurs 12 à 19 (§ 2, étiquettes [D]/[P], CH-87,
  rotation, temporaire en clair, minuteur, essais, estimations). Repris dans la v2 ; le tour 2 a montré que six reprises étaient insuffisantes (ci-dessous).
- **Contrôle automatique sur la v2** : `node scripts/controle/check-overlaps.mjs --chantier SAV --base origin/claude/cool-curie-c6snmd`
  (la base par défaut de l'outil, `devin/preparation-locale` `6d2fb07`, est périmée : elle imputait à SAV 442 commits déjà
  intégrés). Résultat : 2 bloquants (U `features/backup/**`, DATA `archive.ts`) et 7 à examiner (DATA `index.ts`,
  coordination `UC03.export-complet` et `UC03.restaurer-copie`, UC-02/03/36 partagés), **tous déclarés au § 6** ; aucun
  autre. Verdict de l'outil « vérification incomplète » à cause des fiches d'autres chantiers sans section « Fichiers
  attribués » (CF, SD, UC08, SEC, STU, PIL) : le chevauchement avec SEC n'est donc pas détectable par l'outil, il est déclaré
  à la main (§ 6). Le motif de K `tests/unit/sync*.test.ts` attrapait l'essai de la v2 : renommé
  `backup-dossier-synchronise.test.ts`.
- **Tour 2 (v2, `2d16c922`)** : agent distinct, Opus 5.5 xhigh, lecture seule, avec une sonde sur `publishWithoutReplace`
  (lien refusé : le repli remplace un fichier apparu entre-temps ; `EISDIR` sans repli). Verdict **« fiche approuvée sous
  réserve des corrections listées »**, aucun bloquant. Majeurs : (1) publication dépendant des liens physiques → réservation
  de nom par création exclusive (§ 4.A.5) ; (2) temporaire d'export propre au module, doublon de l'aide commune R-41 →
  `streamExportFile` + D-9 (§ 4.B) ; (3) réserve du réglage à l'administrateur contournée par le Journal → lignes sans chemin
  ni cause + D-8 (§ 4.A.13) ; (4) `access.denied` en série depuis l'écran → lecture de `access.myPermissions` avant l'appel dès
  SAV-2 (§ 4.A.8, 4.D) ; (5) détection sur un dossier inexistant → plus proche parent existant (§ 4.C) ; (6) sauvegarde en
  clair encore possible depuis l'écran → SAV-1b et [O-6] (§ 4.B). Mineurs 7 à 16 : chevauchements A, R et COORD, file de
  `catalog.ts`, lignes « prévu » (§ 6) ; 8 derniers caractères de l'id ; noms ` (2)` à la publication ; copie restaurée ;
  panneau en bas de page [O-7] ; fichier illisible, instance unique, NTFS (§ 4.A.14) ; annulation réservée, figement scrypt,
  `BackupProgress.scheduled` (§ 4.A.6) ; bornes et échec d'effacement (§ 4.A.7) ; « Vérifier » ouvert sous la grille,
  interprétation [H] de la dépendance, ordre avec SEC, UC du README (D-1, § 1, § 7, D-10). **Tous intégrés dans la v2.1.**
- **v2.1** : corrections du tour 2 seulement ; le verdict « approuvée sous réserve » porte sur ces corrections. Les
  tranches de code feront chacune l'objet de leur propre relecture.

### Moment A de SAV-1 (2026-10-23)

- Contrôle `check-overlaps --chantier SAV --base origin/claude/cool-curie-c6snmd` : 8 `HORS_ATTRIBUTION` et 3 `MODIF_CONCURRENTE`
  **faux positifs** : le commit `5e12c9e7` de cette branche est une recopie par erreur du commit de coordination `70102898`
  (même arbre `56645f63`, même parent, même patch-id ; erreur de SAV : `--amend` après une fusion en avance rapide ; la
  réécriture forcée a été refusée, la fusion `3e5087e4` rattache `70102898` ; effet net nul, vérifié par la revue).
  Proposition à CTRL/COORD : ignorer dans l'outil les commits dont le patch-id est déjà dans l'assemblage.
- Revue indépendante (agent distinct, Opus 5.5 xhigh, lecture seule) : **« vérification incomplète »**. Aucune seconde
  implémentation de l'export en clair dans aucune branche ; `export-target.ts` non modifié ailleurs ; SEC ne touche pas
  `backup.ts`. Constats à trancher par la coordination (demandes D-11 à D-14) :
  - **D-11 (NOUVEAU-2)** : SEC-2c est **déjà construite** sur la branche SEC (`ece3bdc1`, `68297d69`, tête `3d187b4f`) et modifie
    `backup/index.ts` (l. 32 et l. 391-420, gestionnaires `backup.audit*`), alors que l'ordre O-5 (publié à 15:48, après ces
    commits) met SAV-1 d'abord. Ordre à confirmer et livrer aux deux sessions. SAV-1 ne touche ni la l. 32 ni les l. 388-420, ni
    la signature ou le comportement de `writePosencExport` (appelée par `backup.auditExportCsv`) ; fusion à blanc avec SEC au
    moment C.
  - **D-12 (NOUVEAU-3)** : `src/backend/modules/backup/reads.ts` (nouveau, SEC-2c) tombe dans la zone SAV telle qu'inscrite
    (`backup/**` sauf `audit.ts`, `integrity.ts`) ; proposition : à SEC en C-3 comme `audit.ts`, retiré de la zone SAV. SAV n'y
    touche pas.
  - **D-13 (NOUVEAU-4)** : état réel de DATA à inscrire (branche `codex/corrections-access` jamais poussée ; rien d'attendu après
    `88be8801`, ancêtre de l'assemblage ; `index.ts` inchangé depuis) — c'est ce point qui rend la vérification incomplète.
  - **D-14 (NOUVEAU-6)** : `STATUS.md` l. 50 donne UC-03 à « A (intégré) » ; à aligner sur les lignes passées à SAV.
- **Parties bloquées (P-4)** : intégration de `backup/index.ts` jusqu'à D-11 et D-13. **Parties libres** : contrat (hors
  `audit*`), `export.ts`, `features/backup/**`, essais nouveaux. SAV-1 se construit sur la branche en évitant les lignes de SEC ;
  `tests/e2e/resilience.spec.ts` (U) est rejoué sans modification ; l'extension `.posexport` reste dans `features/backup/` et
  dans l'appel de `prepareExportTarget` (option `extension`), pas dans `src/core/backup/format.ts`.

### SAV-1 — construction et relecture (2026-10-23)

- Construite (`5437881c`), relue (agent distinct, Opus 5.5 xhigh, lecture seule, sondes et mutations) : **« approuvée sous
  réserve »**, aucun bloquant ; corrections intégrées dans le commit suivant :
  - journal `data.exported` d'un export **en clair** sans chemin (nom seul) : le Journal est lisible par tout compte qui lit
    l'espace (le chemin des exports chiffrés et des sauvegardes reste, comme avant : D-8 étendue à `data.exported`) ;
  - un export en clair nommé `.posexport` ou `.posbackup` est refusé (il paraîtrait chiffré) ; l'export chiffré garde le libre
    choix du nom (appelants existants en `.json`) ;
  - essais : Observateur refusé (`FORBIDDEN`, rien écrit) ; égalité clair / chiffré déchiffré sur un document de plus de 3 blocs
    d'écriture ; contrat seul (`tests/integration/backup-export-clair-contrat.test.ts`, 12 cas) ; e2e : en-tête POSENC vérifié, « Annuler »
    contrôlé après l'export suivant, mot de passe saisi effacé en passant au clair ;
  - écran : mot de passe effacé au passage au clair ; bouton de confirmation désactivé pendant une opération ; motif
    « .project-os-tmp » nommé dans l'avertissement ; commentaires d'`export.ts`, `crypto.ts` et du contrat corrigés.
- Essais vus rouges : 4 des 5 essais d'intégration et l'e2e sur le code d'origine ; le refus « ni l'un ni l'autre » sur une
  mutation qui retire les deux barrières ; journal sans chemin et extensions réservées sur une mutation chacun.
- **Limites écrites** : un remplacement confirmé garde les droits du fichier remplacé (0600 seulement à la création, Linux) ;
  sous Windows, droits hérités du dossier ; temporaire en clair possible après un arrêt brutal **ou** si sa suppression
  échoue après la publication par lien (`publishWithoutReplace`), à ajouter à D-9 ; le dialogue n'annonce pas son texte aux
  lecteurs d'écran (`Modal` sans `aria-describedby`, `components/ui.tsx` de U : D-17) ; l'extension n'est que proposée par la
  fenêtre (Linux GTK n'en ajoute pas).
- Échecs de la suite complète **sans lien** avec SAV-1 : 7 essais du lecteur OneNote facultatif (`documents-one`,
  `formats-pieces` ×2, `formats-matrix`), identiques sur l'assemblage `70102898` seul (arbre temporaire) : composant non préparé
  dans ce conteneur.

**Demandes nées de SAV-1** :

| Id | Fichier (responsable) | Demande |
|---|---|---|
| D-8 (étendue) | SEC (Journal) | Le chemin de `data.exported` (export chiffré) et de `backup.created` est lisible par tout compte qui lit le Journal. |
| D-9 (étendue) | `util/files.ts`, `util/export-target.ts` (COORD / R) | Temporaire resté si sa suppression échoue après `publishWithoutReplace` (second nom du même contenu en clair). |
| D-15 | `tests/qualite/params.ts` (Q) | Le générateur de paramètres saute les champs facultatifs ; un objet raffiné (`backup.exportData`) n'est plus sondé par `droits-balayage.spec.ts` (« non sondé », sans échec). Essayer les littéraux facultatifs quand l'objet est refusé. Le refus est couvert par l'essai SAV-1 en attendant. |
| D-16 | `docs/formats/POSENC.md` (COORD) | L. 4-5 : l'export JSON n'est en POSENC que s'il est chiffré (REV-DE-2). |
| D-17 | `src/renderer/components/ui.tsx` (U) | `Modal` : `aria-describedby` vers le corps du dialogue. |
| D-18 | journal des contrats (COORD) | Inscrire la modification de `backup.exportData` (`password` facultatif, `plain`, `.refine`). |

**Texte pour le guide (D-6), section « Exporter » de `docs/guide/02-espace-sauvegarde.md`** (remplace le premier paragraphe) :

> Menu **Sauvegarde et restauration**, carte **Exporter les données** : fichier JSON reprenant tout l'espace (méthodes,
> projets, objets, liens, propositions, historique et tables des modules) **ainsi que les journaux du poste** (opérations de
> synchronisation, tests et exécutions des assistants, envois des connecteurs, appels d'extensions — aucun secret de coffre
> n'y figure jamais). À ne pas confondre avec la sauvegarde `.posbackup`, toujours complète et toujours chiffrée, qui sert à
> restaurer l'espace. Deux formes au choix :
>
> - **Chiffré par un mot de passe (recommandé, par défaut)** : choisissez un mot de passe de l'export (8 caractères minimum,
>   confirmé), puis **Exporter les données (chiffré)…** ; fichier `.posexport` (enveloppe POSENC), illisible sans son mot de
>   passe, aucune récupération possible.
> - **En clair, lisible par un autre logiciel** : **Exporter les données en clair…**, puis confirmez l'avertissement. Le
>   fichier `.json` est lisible par quiconque l'obtient ; il contient les données de tous les comptes (cochez
>   l'anonymisation pour remplacer leurs noms) et des données propres à ce PC. Si l'application s'arrête pendant l'écriture,
>   supprimez le fichier temporaire « … .project-os-tmp » resté dans le dossier choisi. Le Journal note l'export sans dire
>   où il a été rangé.

### Moment A de SAV-1b (2026-10-24) — **en attente**

Revue indépendante (agent distinct, Opus 5.5 xhigh, lecture seule ; la première tentative du 2026-10-23 s'est arrêtée sur une
limite d'usage) : **« chevauchement à résoudre »**. Aucun code de SAV-1b n'est écrit. Constats :

- **D-19 (C-3, moment B)** : le refus d'une archive en clair au premier niveau dans l'application de bureau casserait, outre
  `tests/e2e/team-setup.spec.ts` (P, passage inscrit), quatre e2e lancés par `npm run verify` et la recette Windows —
  `tests/e2e/connectors-equipe-bandeau.spec.ts` l. 86 (CF), `tests/e2e/uc08-copie-regle.spec.ts` l. 98 (UC08/U),
  `tests/e2e/access-consequences-reach.spec.ts` l. 215 et `tests/e2e/copie-partielle.spec.ts` l. 131 (CORR-QA) — et la suite
  qualité de Q (`tests/qualite/aides.ts` l. 279, `roles-projet-equipe.spec.ts` l. 58, `coffre-restart.spec.ts` l. 33,
  `equipe-deux-instances.spec.ts` l. 65), qui créent toutes `etat-initial.zip` par `backup.create` sans mot de passe depuis le
  pont de l'application. Demande : étendre le passage C-3 de SAV-1b à ces fichiers (annonce à CF, UC08/U, QA, Q), avec **une
  aide d'essai commune** (archive chiffrée puis `decryptPayload` vers le `.zip`) à un emplacement fixé par la coordination,
  plutôt que six recopies ; ou les faire adapter par leurs responsables avant l'intégration.
- **D-20 (C-5, décision à compléter)** : après SAV-1b, l'application de bureau n'a plus aucun moyen de produire, à un endroit
  choisi, l'archive complète en clair qu'un **point distant** attend (`POS_SYNC_ARCHIVE`, restaurée sans mot de passe :
  `sync/station.ts`, `authority.ts`) ; `docs/exploitation/POINT_SYNCHRONISATION.md` l. 41, 130, 157-158 dit d'amorcer un point
  distant avec une `.posbackup` de l'écran, qui y serait refusée (défaut antérieur à SAV [H], non rejoué). O-6 a été acceptée
  sans examiner ce cas. Pistes : mot de passe accepté par le point pour l'archive initiale (zone SD/O) ; ou geste « archive
  initiale pour un point » réservé, avec avertissement. À trancher avant de déclarer REV-DE-2 « fait » ; question au
  propriétaire seulement si la coordination la juge nécessaire.
- **D-21 (C-2)** : la table d'ordre de passage exige que SAV-1 soit **intégrée** avant que SAV-1b touche `index.ts` et
  `backup.ts`. Demande : SAV-1b peut-elle s'empiler sur SAV-1 sur la branche, ou attend-elle l'intégration ? (avec D-11 :
  ordre SEC-2c / SAV ; SEC a de son côté une demande D-SEC-10 d'ordre inverse.) Fusions à blanc SAV × SEC : sans conflit.
- **C-4** : la ligne `UC03.sauvegarde-toujours-chiffree` cite `archive.ts` ; le changement porte en réalité sur
  `index.ts` (gestionnaire), `backup.ts` (commentaire), un essai et les e2e de D-19. `hosting.createPoint` n'existe pas
  (erreur de la fiche, corrigée ici) : seule la voie « archive chiffrée puis déchiffrée » est possible pour les essais.
- **C-6 (retenu pour la construction)** : lire la profondeur par le port public `session.callInfo().depth`, pas
  `call-context.ts` ; essai `desktop: true` (refus au premier niveau, `hosting.createLocal` qui passe) et `desktop: false`.
- **D-12** : `backup/reads.ts` a disparu de la tête SEC (`3dabf50f`) ; la demande est sans objet si SEC le confirme.

### Décisions du propriétaire sur la rotation (2026-10-25)

Posées par la session SAV (AskUserQuestion, option recommandée en premier), réponses du propriétaire : O-8 « Garder +
message », O-9 « Les présentes », O-11 « Ne pas y toucher » (§ 10). **À reporter par la coordination dans `docs/DECISIONS.md`**
(demande **D-29**), avec D-22. Le code de `2bd8c80b` applique déjà ces trois choix ; le message de l'écran (O-8, O-11) est à
faire au branchement de SAV-5.

### Décision du propriétaire sur le chiffrage (2026-10-24)

Question posée par SAV (AskUserQuestion, 2026-10-24 vers 21:30Z, après l'annonce de la coordination « le chiffrage est présenté
au propriétaire ») : « Sauvegarde programmée […] environ 6 jours de travail pour le cœur […] et 10,5 jours pour tout le chantier.
On construit ? » — options « Oui, construire (Recommandé) », « Rappel seulement », « Attendre ». **Réponse du propriétaire, mot pour
mot : « Oui, construire (Recommandé) »** (avec les réglages par défaut proposés : chaque vendredi à 12:00, tout garder). REV-DE-1
(« coût à chiffrer avant de construire ») est donc levé pour SAV-2 à SAV-5. **À reporter par la coordination dans `docs/DECISIONS.md`**
(SAV ne modifie pas ce fichier) : demande D-22.

Réponses de la coordination du 2026-10-24 (`REP-20261024-INTEGRATION-STU-SAV-PIL.md`) : SAV-1 intégrée (`f36593d4`) ; D-11 SAV
d'abord ; D-12 sans objet ; D-13 rien attendu de DATA (CH-111) ; D-14 fait ; « poursuis SAV-2 » (SAV-1b reste en attente de
D-19 à D-21, sans réponse à ce jour).

Moment A de la partie libre de SAV-6 (revue indépendante, 2026-10-24) : « chevauchement à résoudre » limité à la remontée vers le
plus proche parent existant : **réutiliser `realPathOf` de `src/backend/util/paths.ts`** (COORD), ne pas réécrire la boucle ;
`suggestLocalAlternative` part du nom déjà nettoyé par `workspace.suggestDirectory` (pas de second `sanitizeFileName`) ; fonction
pure sans import d'un autre fichier du module ; limites à écrire (casse sous macOS, racine qui est un lien).

### Moment A de SAV-2 (2026-10-24)

Revue indépendante (agent distinct, Opus 5.5 xhigh, lecture seule) : **« chevauchement à résoudre »**, uniquement sur l'ordre de
passage. Aucune autre implémentation de la programmation (ni `programmation.json`, ni `backup.schedule*`, ni `schedule-pw`, sur
aucune branche ni dans l'historique). Appeler `vault.status` par `ctx.app.call` est un usage légitime (méthode toujours permise,
jamais captée, sans valeur de secret ; même définition « utilisable » que `VaultManager.state()` ; sans `VaultManager`, ne capter
que la méthode inconnue ; ne jamais rendre `vaultPath`). Employer `callIfAllowed` / `isAllowed`
(`src/renderer/components/permissions.ts`) sans les modifier.

- **D-23 (ORD-1)** : la règle O-20 (une tranche ne commence sur un fichier en file que si la précédente est intégrée) et la
  rangée `backup/index.ts`, `backup.ts` (`SAV-1` → `SAV-1b` → `SAV-2`) bloquent SAV-2 sur ces deux fichiers tant que SAV-1b
  attend D-19 à D-21. La consigne « poursuis SAV-2 » est venue du message programmé de la coordination du 2026-10-24 à 20:43Z ;
  elle n'est écrite ni dans `REP-20261024-INTEGRATION-STU-SAV-PIL.md` ni dans la table. Demande : réécrire la rangée, par exemple
  `SAV-1` ✔ → `sec-SEC-2c` (livrée, non intégrée) → `SAV-2` → `SAV-3` … → `SAV-1b` (après D-19 à D-21). SAV-2 placera ses
  gestionnaires loin du bloc `audit*` (après `backup.listAutomatic`).
- **CAT-1** : le rang « `SAV-2` (six clés) » de la file de `catalog.ts` n'est pas utilisé par SAV-2 (aucune précision écrite par SAV).
- **D-22** rappelée : reporter l'accord du propriétaire dans `docs/DECISIONS.md`.
- **Construit en attendant (parties libres)** : `schedule-store.ts` (réglage et état sous `settingsDir/backup/`), lecture de l'état
  du coffre, clé du mot de passe ; `synced-folder.ts` (partie libre de SAV-6) ; leurs essais. Aucun branchement dans `index.ts`,
  `backup.ts`, l'écran ni `Welcome.tsx`.

### SAV-2 et SAV-6, parties libres — relecture (2026-10-24)

Construction `35f89436` ; relecture hostile (agent distinct, Opus 5.5 xhigh, lecture seule, 28 mutations sur copies) :
**« approuvée sous réserve »**, aucun bloquant ; corrections dans le commit suivant :

- **Lecture du réglage** : fichier absent → vide ; erreur du système (droits, antivirus, dossier à la place du fichier) →
  l'erreur remonte, rien n'est renommé ; **version plus récente → lecture seule** (rien rendu ni modifié, `CONFLICT` « mettez
  le logiciel à jour ») ; JSON invalide → gardé à côté sous un nom unique (date + aléa), renommage avec reprises, remis en place
  si l'écriture du fichier neuf échoue ; **entrées validées une à une** (une entrée invalide ne fait perdre que son espace).
  Règle écrite : tout champ ajouté fait passer la version à 2.
- **Indication « illisible » par espace** (`clearedFor`) : le réglage d'un espace ne la lève pas pour les autres.
- **Identifiants d'espace** : motif des clés du coffre, `__proto__`, `constructor`, `prototype` refusés ; `Map` interne.
- **Schéma prêt pour SAV-3 et SAV-5** : `host` (nom de la machine : un profil itinérant qui suit la personne ne sauvegarde pas
  sans confirmation), `files[].directory`, `pendingReservation`, `update(id, configuredAt attendu, …)` (un passage tardif
  n'écrit rien dans un réglage refait), liste des fichiers rognée à 200 ; dates ISO et chemins absolus exigés ; erreurs de
  validation rendues en `PosError`.
- **État du coffre** : plus de comparaison de textes d'erreur ; l'appelant dit si `vault.status` est enregistrée
  (`ctx.app.dispatcher.methods()`).
- **Dossier synchronisé** : bibliothèques SharePoint (`<profil>\<organisation>\<bibliothèque>`, organisation tirée de
  `OneDrive - <organisation>`) ; règle « ..x » de `util/paths.ts` ; profil comparé tel quel et résolu ; chemin relatif ou UNC →
  `null` sans résolution (aucun accès au serveur) ; casse ignorée sous macOS aussi pour `Library`/`CloudStorage` ;
  proposition bornée (100), prudente (erreur → `null`), nom fourni accepté, « (n) » existant retiré.
- **Limites écrites** (en-tête de `synced-folder.ts`) : MEGA, Sync, Tresorit, Proton Drive, pCloud en lecteur virtuel, Google
  Drive en dossier miroir, Dropbox hors du profil, « Bureau et Documents » d'iCloud ; SharePoint seulement si l'organisation
  est connue par une variable de OneDrive.
- **Décision de conception (constat 20)** : pour la **destination** de la sauvegarde programmée, un dossier synchronisé est
  seulement **signalé** (une archive chiffrée dans le nuage est une copie hors du PC valable) ; la proposition d'un dossier du
  PC est réservée au dossier d'un **espace** (création, restauration).
- Essais : 10 (magasin) et 37 (détection) ; mutations rejouées : 8 sur 8 du magasin et 7 sur 7 de la détection détectées
  (version future acceptée, schéma non strict, borne, droits du dossier, erreur de lecture, passage tardif, indication par
  espace, identifiants ; comparaison brute ou résolue de la variable, variable relative, « ..x », profil résolu, SharePoint,
  UNC).
**Relecture ciblée des corrections (`dffaddf9`, 2026-10-24)** : « corrections approuvées sous réserve », aucun bloquant
(42 mutations, 29 tuées). Repris dans le commit suivant :
- indication « illisible » levée aussi par un retrait ou une prise d'acte (`acknowledge`), jamais montrée à un espace né après
  l'incident (`get(id, since)`), retirée pour tous au-delà de 1000 prises d'acte (jamais un refus) ;
- `suggestLocalAlternative` garde le nom entier (« Projets (2026) ») et refuse un nom qui n'est pas un seul nom de dossier ;
- `update` ne change que l'état (dernière réussite, tentative, erreur, série, réservation, fichiers) ; le réglage est repris de
  l'entrée courante ; `set` refuse un réglage d'un autre poste (`host`) ;
- mise de côté : remise en place avec reprises, erreur `PosError` explicite, essai par échec injecté ; toute version numérique
  supérieure à 1 en lecture seule ; chemins absolus de Windows exigés avec lecteur ou partage (`isPortableAbsolute`) ; dates par
  `z.iso.datetime()` ;
- SharePoint : ni « OneDrive - Personal », ni une organisation dont OneDrive est hors du profil ; code mort retiré ; Google
  Drive seulement à la racine d'un lecteur (rétabli) ; « // » filtré sous Windows seulement ; limites écrites (lecteur réseau
  attribué résolu, `\\?\`, dossier local au nom de l'organisation) ;
- 13 mutations nouvelles, 13 tuées ; 56 essais.
- **Point ouvert pour SAV-3** : comparer `host` sans tenir compte de la casse et demander confirmation à l'écran s'il diffère.
- Couplage accepté : `schedule-store.ts` importe `renameWithRetrySync` d'`archive.ts` (même module, déjà chargé) plutôt
  qu'une seconde copie ; déplacement vers `util/files.ts` à proposer à la coordination si un autre module en a besoin.
- **D-24** (COORD, `util/files.ts`) : temporaires `<fichier>.tmp-<pid>` de `writePrivateFileDurable` laissés par un arrêt
  brutal jamais retirés (mineur 12).
- Contrôle des chevauchements de cette construction : `--base 68f61cc46` (fusion de l'assemblage dans la branche) : 0 bloquant.

### SAV-3, parties libres (2026-10-24)

Moment A (revue indépendante, Opus 5.5 xhigh, lecture seule) : **« chevauchement à résoudre »** limité à l'**intégration** de
la publication par réservation dans `archive.ts` : fonction transversale de COORD (`TECH.ecriture-atomique`) réécrite sous
une forme que `publishWithoutReplace` n'offre pas (aucune dépendance aux liens physiques, nom libre « (n) ») — **D-25** :
la coordination inscrit le partage (entrée CH « accepté ») ou reprend la fonction dans `util/files.ts` ; et elle signale à SD
(`sd-T3e`, fiche `sync-documents.md`) qu'`archive.ts` est à SAV (CH-110) — **D-26**. Réutilisations obligatoires appliquées :
`portableFileName` et `isPortableSegment` (`core/domain/archive-paths.ts`), `ScheduleRhythm`/`HHMM` de `schedule-store.ts`.
Aucun calcul d'échéance existant (extensions et point : intervalle fixe, sans heure locale ni rattrapage).

Construit, sans toucher `index.ts` ni `backup.ts` (D-23) :
- `schedule.ts` : `slotOn` (heure locale ; heure absente → première minute valide), `lastSlot`, `nextSlot`, `isDue` (rattrapage
  unique, échéance antérieure au réglage ignorée, nouvelle tentative 30 min après un échec, annulation qui reporte),
  `scheduledFileName` (nom portable, fin de l'identifiant) ; aucun champ nouveau dans le réglage ;
- `archive.ts` : `publishOnReservedName` (réservation `wx`, « (n) » au moment de la publication, renommage sur la réservation
  avec reprises, réservation vide retirée en cas d'échec, annonce de la réservation à l'appelant) et option `publish` de
  `createArchive` (la sauvegarde manuelle garde le renommage qui remplace, confirmé par la fenêtre d'enregistrement) ;
- essais `tests/integration/backup-schedule-echeances.test.ts` (14, fuseau Europe/Paris, changements d'heure du 2026-10-25 et
  du 2027-03-28, publication réelle par `createArchive` puis `backup.inspect`) ; mutations : 11 sur 11 détectées.

**Relecture hostile de SAV-3, parties libres (`075aff6e`, 2026-10-24)** : « approuvée sous réserve », aucun bloquant (sondes
dans 8 fuseaux dont Lord Howe, Santiago, Beyrouth, Kolkata : calcul juste ; 24 processus simultanés sur un même nom : 24 noms
distincts ; autres appelants de `createArchive` inchangés). Repris dans le commit suivant :
- **Règle d'écriture de l'état** (en-tête de `schedule.ts`, à appliquer par le branchement) : `lastAttemptAt` n'est écrit qu'à
  la **fin** d'une tentative avec son issue ; un arrêt brutal ou une fermeture n'écrit rien (la sauvegarde reste due) ; seule
  une annulation demandée par la personne reporte à l'échéance suivante ; une sauvegarde manuelle ne compte pas.
- **Dates dans le futur** (horloge avancée puis corrigée) ou illisibles : ignorées au-delà de 10 min (`FUTURE_SLACK_MS`) —
  la programmation ne se coupe jamais en silence ; même règle à appliquer au bandeau (SAV-4).
- **Tentatives espacées** selon la série d'échecs : 30 min, 1 h, 2 h, puis 4 h au plus (disque plein, archive trop grande pour
  une clé FAT32).
- **Réglage refait après un échec** (lettre de clé changée) : l'échéance non couverte reste due.
- Rythme et heure validés (erreur explicite) ; recherche sur 15 jours (fuseau qui saute un jour) ; nom : NFC, caractères
  invisibles et d'inversion d'affichage retirés (D-27 : à signaler au responsable de `core/domain/archive-paths.ts`), `at` =
  heure de création, l'appelant enregistre le nom final ; réservation : nom suivant sur EPERM, EACCES, EBUSY ; limites écrites
  (fichier vide possible après un arrêt brutal entre réservation et état ; renommage sur réservation, antivirus, OneDrive, SMB
  à la recette Windows ; changement de fuseau pris au redémarrage). Écart de la fiche corrigé : l'option s'appelle `publish`.
- Essais : 25 (dont processus enfants dans quatre fuseaux, bornes, annonce de la réservation, annonce qui lève, dernier nom
  libre, longueur) ; mutations : 12 détectées sur 13 (la 13e, « date illisible », est équivalente).
- **D-27** (COORD, `core/domain/archive-paths.ts`) : `portableFileName` garde U+202E, la largeur nulle et DEL.
- **D-28** (COORD, SD ; reçue le 2026-10-25, REP-20261025-INTEGRATION-NUIT et message de la coordination, demande 22 de SD) :
  archive d'état initial **sans données du poste** pour `sd-HEBERGE` (serveur commun installé ailleurs), dans la zone
  `backup/**`. **Inscrite** comme tranche **SAV-10** (§ 7), au rang demandé, **après SAV-2 à SAV-6** : rien ne demande qu'elle
  passe avant (`sd-HEBERGE` attend encore la validation du propriétaire, l'attribution de `hosting/**` et la lecture de
  REV-EQ-2 et 3). Elle suit aussi SAV-1b (même famille : archive pour un usage interne, jamais une sauvegarde de la
  personne). Contenu exact (tables et fichiers exclus, chiffrement, appelant) à écrire par SD, recopié ici par la
  coordination ; construite seulement quand `sd-HEBERGE` est validée.

### SAV-5, partie libre (2026-10-24)

Moment A (revue indépendante, Opus 5.5 xhigh, lecture seule) : **« aucun chevauchement trouvé »** ; aucune rotation « N
dernières » ailleurs (O : archive roulante unique ; réalignement : sauvegardes automatiques gardées ; dossier de récupération
de SD : effacement demandé, dans l'espace) ; réutiliser `realPathOf`, `isWithinDirectory`, `peekPosencHeader`, un seul
`unlink`, jamais d'effacement récursif ; aucune décision ne contredit l'effacement sur choix explicite.

Construit dans `schedule.ts` : `pruneScheduledFiles` (rien si « tout garder » ; seulement les fichiers de la liste de l'état,
les plus anciens au-delà de N ; effacement seulement si le dossier réel est le même et n'est pas un lien, fichier ordinaire,
hors de l'espace, même taille, en-tête POSENC `posbackup` de même sel et même préfixe de nonce, inchangé entre le contrôle et
l'effacement ; sinon sorti de la liste sans effacement ; dossier changé ou clé retirée : rien effacé, liste gardée ; échec
d'effacement : gardé dans la liste ; liste bornée à N + 20). Le branchement (appel après une réussite relue, ligne
`backup.pruned`, confirmation à l'écran quand on baisse N) attend D-23.

Essais (première version) : 10 ; la fiche annonçait « 10 sur 12 mutations détectées, les 2 autres équivalentes » sans les
nommer — affirmation retirée (relecture : 6 survivantes sur 16, dont une non équivalente).

**Relecture hostile (`307482ba`, 2026-10-24) : tranche REFUSÉE.** Bloquant B1 : la sauvegarde qui vient d'être écrite pouvait
être effacée quand l'horloge du poste recule (ordre par `createdAt` en chaîne, rien ne protégeait le fichier écrit) ; M1 : une
entrée en double effaçait tout ; M2 : `join(dossier, nom)` sans contrôle du nom pouvait effacer hors du dossier ; M3 : un
fichier mis en lecture seule par la personne était effacé ; M4 : essais et fiche surestimés. Refait dans le commit suivant :
- `justWritten` passée par l'appelant, **jamais effacée**, et exigée **en dernier** dans la liste ; ordre = **ordre de la liste**
  (ordre réel d'écriture), jamais l'horloge ; dates qui contredisent cet ordre, postérieures à `now` + 10 min ou illisibles,
  entrée en double (casse repliée sous Windows et macOS) : **rien n'est effacé ni retiré** (`anomaly` rendue, à signaler) ;
- nom exigé : un seul nom de fichier portable, sans séparateur ni `:` ni `..`, et dossier du chemin assemblé égal au dossier
  réel ; sinon sorti de la liste sans effacement ;
- fichier **en lecture seule** : jamais effacé (`protectedFiles`), sorti de la liste ;
- effacement par **mise à l'écart** sous un nom aléatoire du même dossier puis vérification appareil et nœud avant `unlink`
  (fenêtre de course réduite au renommage) ; effacement refusé : le fichier reprend son nom et reste dans la liste ;
- erreur passagère (fichier retenu, droits, clé retirée) : gardé dans la liste ; absent alors que le dossier est là, ou
  identité non prouvée : sorti de la liste ; au plus 20 effacements par passage ; `keep` contrôlé (1 à 99) ; comptes calculés
  sur la liste finale (`kept` et `dropped` disjoints) ;
- limites écrites (copie conforme sur une autre clé au même chemin ; deux clés en alternance) ; conditions du branchement
  (lire `keep` dans `store.update`, ajouter le fichier une seule fois, journal `backup.pruned`, rotation sous le verrou « une
  opération longue à la fois », message « pour garder une sauvegarde, renommez-la ou mettez-la en lecture seule »).
- Essais : 31 (horloge reculée et avancée, sauvegarde absente ou pas en dernier, formats ISO mélangés, doublons, 8 noms
  hostiles, espace, lecture seule, lien parent, effacement refusé, fichier remplacé après la mise à l'écart, plafond par passage
  sur 25 copies, borne, comptes) ; mutations rejouées : 18 lancées, 17 détectées ; survivante équivalente : le filtre explicite
  de `justWritten` parmi les candidats (déjà exclue par la règle « en dernier » et N ≥ 1).
- **Nouvelle relecture hostile demandée** avant tout branchement.

**Seconde relecture hostile (`cc357e44`, 2026-10-25)** : agent distinct, Opus 5.5 xhigh, lecture seule, 10 sondes sur de vraies
sauvegardes, 35 mutations (12 survivantes). Verdict **« approuvée sous réserve des corrections listées »**, aucun bloquant ;
B1 et M1 à M3 de la première relecture confirmés corrigés sous Linux. Majeurs et reprises (commit suivant) :
1. **Remise en place qui écrasait un fichier** (`renameSync(parked, path)`, sonde S3) → remise en place par
   `publishWithoutReplace` (jamais de remplacement ; nom pris → « nom (récupéré).ext », puis « (récupéré 2) »…), renommages
   refaits sur erreur passagère (`renameWithRetrySync`, publication refaite de même).
2. **Mise à l'écart sans trace ni reprise** (S4, S4b, S5) → nom de mise à l'écart `.efface-<12 hex>-<nom d'origine>` ;
   **chaque passage commence par reprendre** les `.efface-*` du dossier : remis sous leur nom, sans remplacement, ou sous un nom
   voisin visible ; **rien n'y est effacé** (sauf le second nom d'un fichier déjà remis en place : même fichier, aucune donnée
   perdue) ; la rotation qui suit l'efface s'il le faut, après les mêmes contrôles. Résultat : champ `parked` (`restored`,
   `renamed`, `extra-link-removed`, `stuck` à signaler). Fonctionne aussi en « tout garder ».
3. **Anomalie qui bloquait pour toujours** (S1) → seule la **suite cohérente qui finit la liste** est tournée ; les entrées
   d'avant la dernière incohérence sont **gelées** (`frozen`, jamais effacées) et `anomaly` le dit ; la rotation reprend
   d'elle-même sur les sauvegardes suivantes (essais sur deux passages : pile du BIOS puis horloge corrigée ; date future).
   Aucune cohérence exigée en « tout garder ». Contrat écrit : `now` pris **après** l'écriture. **[P]**, décision ouverte
   (O-8) : prise d'acte « reprendre la rotation » pour les entrées gelées.
4. **Borne N + 20 et plafond qui rendaient des fichiers orphelins** (S8 : 150 sur un passage « tout garder » → « garder
   10 ») → borne N + 20 supprimée : une entrée **seulement reportée** (plafond, erreur, absente, autre dossier) reste dans la
   liste ; seule la borne de 200 s'applique (`list-full`, les plus anciennes). Essai : arriéré de 70, « garder 10 » → 3
   passages, 10 restent, aucun orphelin.
5. **Deux clés en alternance** (S6 : entrées de l'autre clé sorties dès le premier passage) → un fichier **absent** alors que
   le dossier est là est **gardé** (`kept`, `absent`) et effacé quand sa clé revient. Sémantique écrite : **« N en tout »**
   (avec deux clés au même chemin, chacune garde à peu près N/2 sauvegardes). **[P]**, décision ouverte (O-9) : « N par clé »
   demanderait l'identité du volume dans l'état (version 2 du magasin).
6. **Numéro de nœud sur FAT32 et exFAT** (hypothèse non vérifiée) → le contrôle ne s'appuie **plus du tout** sur `dev`/`ino` :
   identité de contenu (taille, type, sel, préfixe de nonce, écriture permise) relue sur un seul descripteur ouvert sans
   suivre de lien, **sous le nom d'origine puis sous le nom de mise à l'écart** ; c'est ce second nom qui est effacé. Reste à
   vérifier sous Windows (recette, O-10) : lecture seule rendue en `0o444` par libuv (un fichier protégé serait sinon effacé,
   l'effacement de libuv ignorant l'attribut), refus de `linkSync` sur FAT32 (repli de `publishWithoutReplace`), `.efface-*`
   visible mais sans extension.
7. **Essais insuffisants** → 49 essais (18 nouveaux : casse repliée, course de même taille, document pris sous le nom
   d'origine pendant la course, remise en place impossible puis reprise, arrêt brutal, document de la personne mis à l'écart,
   second nom, autre type d'en-tête, en-tête illisible, erreur de lecture inconnue, tube nommé, fichier absent puis revenu,
   arriéré de 70, borne de 200, deux passages après incohérence, noms à caractère de contrôle et trop longs) ; mutations
   nommées ci-dessous.
- Mineurs repris : code mort `TRANSIENT` retiré ; `safeName` refuse les caractères de contrôle, `*?"<>|`, et plus de 200 octets
  (un nom à octet nul n'est plus « à refaire » pour toujours) ; points d'injection d'essai sortis de la signature publique
  (`pruneScheduledFilesForTests`, convention `…ForTests` du dépôt) ; en-tête lu sur le descripteur des attributs ;
  attributs en `bigint` ; comparaison du dossier par `relative()` (racine d'un partage) ; résultats nommés par dossier **et**
  nom ; `kept` donne la raison (`cap`, `error`, `absent`, `elsewhere`).
- Non repris, écrit : verrou macOS (`uchg`) → renommage refusé, rien effacé, reste « à refaire » (`error`) au lieu de
  « protégé » ; montage réseau en lecture seule → tout « protégé » (sorti de la liste, rien effacé) ; erreur d'E/S pendant
  la lecture de l'en-tête → normalisée en en-tête invalide par `readPosencHeader`, l'entrée sort de la liste (rien effacé).
- Limites écrites : les sauvegardes sorties de la liste de 200 (en « tout garder » notamment) ne sont plus jamais tournées
  (décision ouverte O-11) ; une sauvegarde effacée à la main reste « absente » dans la liste jusqu'à en sortir par
  l'ancienneté ; course résiduelle entre la seconde vérification et l'effacement (quelques microsecondes ; il faut un acteur
  qui écrive un fichier de même identité sous un nom aléatoire).
- Mutations sur `1772afec` (copie isolée du dépôt, `--bail=1`) : m01 à m29 rejouées, **25 détectées** ; survivantes : m22
  (`isFile` retiré : masqué par la taille, équivalente sous Linux), m23 (contrôle du lien retiré : `O_NOFOLLOW` le double sous
  Linux, utile sous Windows), m28 (condition du « second nom ») et m29 (sortie de la liste après une course) : essais
  ajoutés au commit suivant. Série arrêtée à m29 par la contre-relecture (code modifié).

**Contre-relecture ciblée (`1772afec`, 2026-10-25)** : agent distinct, Opus 5.5 xhigh, lecture seule, 16 sondes. Verdict
**« approuvée sous réserve des corrections listées »**, aucun bloquant ; majeurs 3, 4, 5 corrigés, 1, 2, 6, 7 partiels.
Défauts nouveaux et reprises (commit suivant) :
- **A (majeur)** : une erreur passagère à la seconde vérification (sous le nom de mise à l'écart) faisait sortir l'entrée →
  `other` : sortie ; `protected` : protégée ; `error` : remise en place, gardée ; `absent` (repris par un autre passage) :
  gardée, **rien remis en place**.
- **B (majeur)** : la remise en place dépendait encore des liens physiques (repli de `publishWithoutReplace` qui remplace ;
  `EISDIR` probable sur FAT32 sous Windows, sans repli) → remise en place par **`publishOnReservedName`** (réservation
  exclusive du nom, renommage sur notre réservation vide ; nom pris : « (2) », « (3) »…), sans lien physique.
- **C (majeur)** : reprises synchrones sans plafond (9 essais, 1,8 s par fichier refusé) → mise à l'écart **sans reprises**
  (un fichier verrouillé est refusé tout de suite) ; au plus `ROTATION_MAX_FAILURES` = 3 échecs coûteux (effacement ou
  remise en place refusés) par passage, le reste attend (`cap`) ; les mises à l'écart réussies comptent dans le plafond de 20.
- D : second nom dont l'effacement échoue → `stuck`, plus de troisième nom ; E : plafond de reprise compté après le contrôle
  « fichier ordinaire » ; F : l'entrée **suit** sa sauvegarde remise sous un nom voisin (aussi à la reprise) ; I : même sel
  sous deux noms = doublon, et une candidate de même sel qu'une entrée gelée est gelée ; J : protégé découvert à la seconde
  vérification rangé en `protectedFiles` ; L : second nom exigé de même nœud **et** même taille.
- **H** (proposition du relecteur pour O-9, reprise [P]) : **N compte les sauvegardes présentes** (identité prouvée, en
  remontant depuis la plus récente ; `justWritten` compte toujours). Une sauvegarde effacée à la main ne fait plus baisser
  le nombre réel gardé, et deux clés au même chemin gardent chacune N sauvegardes (« N par clé ») sans identité de volume.
- Écrits comme limites : G (deux passages simultanés sur un dossier partagé : effacement annoncé par les deux, aucune
  perte) ; K (dossier lu en entier à chaque passage) ; reprise limitée au dossier de destination actuel.
- Essais : 63 (14 nouveaux : seconde vérification en erreur, absente, protégée ; budget d'échecs ; mise à l'écart refusée
  sans reprise ; second nom refusé ; mise à l'écart liée à un autre fichier ; dossiers `.efface-*` ; entrée qui suit son
  nom voisin, à l'effacement refusé et à la reprise ; sauvegardes effacées à la main ; deux clés ; même sel ; course).

**Vérification des reprises (`2e18afff`, 2026-10-25)** : agent distinct, Opus 5.5 xhigh, lecture seule, 11 sondes. Verdict
**« approuvée sous réserve des corrections listées »**, aucun bloquant ; A, B, D, E, I, J, L corrigés ; C et F partiels ;
H juste (jamais plus d'effacements : les candidates sont toujours un sous-ensemble de l'ancienne règle). Reprises (commit
suivant) :
- **Majeur 1** (une lecture manquée dans la fenêtre des N faisait sortir jusqu'à N entrées, orphelines) et **majeur 2**
  (jusqu'à 99 lectures d'en-tête par passage, téléchargement possible d'un fichier « en ligne seulement ») → la fenêtre
  compte sur les **attributs seuls** (`presentAt` : fichier ordinaire, même taille, inscriptible), **sans lecture ni sortie
  de la liste** ; la double preuve complète reste pour les candidates. Risque accepté, écrit : un fichier étranger de même
  nom et même taille compte comme présent (une sauvegarde de moins gardée, jamais la sauvegarde écrite effacée). Une erreur
  d'E/S pendant la lecture de l'en-tête donne « erreur » (gardée), plus « autre fichier ».
- Mineur 3 (C incomplet : remises réussies après reprises non comptées, 28 s mesurées) → **budget de temps** de 2 s par
  passage (`ROTATION_TIME_BUDGET_MS`), vérifié avant chaque mise à l'écart et chaque reprise ; une opération commencée va à
  son terme (au plus 1,8 s de reprises en plus).
- Mineur 4 (F incomplet) → après toute remise sous un nom voisin, l'entrée le suit si l'identité y est prouvée.
- Mineurs 5 à 7 écrits comme limites (réservation vide après un arrêt brutal ; contenu écrit dans la réservation pendant la
  remise en place ; deux copies mises à l'écart en même temps).
- Mutations sur `2e18afff` (copie isolée, 38 nommées) : survivantes n03 (doublon de nom à sel différent) et n21 (document
  repris sous un nom voisin) → essais ajoutés ; n10 sans objet (la fenêtre ne sort plus rien) ; n23 (`nlink` du second nom)
  équivalente sous Linux. Essais : 70.
- Mutations sur `2bd8c80b` (11 ciblées sur ces reprises, copie isolée) : 6 détectées d'emblée ; survivantes p02 (taille),
  p03 (inscriptible), p11 (lien) dans la fenêtre des N, p08 (suivi d'un nom voisin non vérifié), p10 (budget de la
  reprise) → essais ajoutés (`bf9b55de`). **Rejeu des 9 survivantes des deux séries** (p02, p03, p08, p10, p11, n03, n21,
  n27, n28) avec les essais finaux : **9 sur 9 détectées**. Restent équivalentes sous Linux : m22/m23 (type et lien doublés
  par la taille et `O_NOFOLLOW`), n23 (`nlink` du second nom). Essais : 76 ; suite « sauvegarde » : 369, verte.

### État de livraison des tranches (pour la coordination, 2026-10-25)

| Tranche | État | Ce qui est livré | Ce qui attend |
|---|---|---|---|
| SAV-2 (partie libre) | **livrée** | `schedule-store.ts` (magasin du réglage, hors coffre), relu (approuvé sous réserve) puis corrigé | branchement dans `index.ts`, `backup.ts`, écran : D-23 |
| SAV-3 (parties libres) | **livrée** | `schedule.ts` (échéances, nom des fichiers) et `publishOnReservedName` dans `archive.ts`, relus puis corrigés | idem (D-23), D-25 |
| SAV-5 (partie libre) | **livrée** (sous réserve de la recette Windows, O-10) | `pruneScheduledFiles` dans `schedule.ts` : trois relectures hostiles et une vérification, toutes reprises ; 70 essais | branchement D-23 ; recette Windows (lecture seule, FAT32, exFAT) |
| SAV-6 (partie libre) | **livrée** | `synced-folder.ts` (dossier synchronisé, dossier local proposé), relu puis corrigé | écran d'accueil (D-2), D-23 |

## Journal

- 2026-10-23 : lectures obligatoires et revue ; état réel relevé ; 295 essais rejoués, verts ; fiche v1 poussée (`ffbea6ed`).
- 2026-10-23 : relecture hostile tour 1 : refusée ; contrôle automatique : vérification incomplète (format) ; fiche v2.
- 2026-10-23 : fusion de l'assemblage `976bcdce` ; contrôle sur la bonne base ; relecture tour 2 : approuvée sous réserve ;
  fiche v2.1 (corrections intégrées). Remise à la coordination pour l'inscription de la zone et les demandes D-0 à D-10.
- 2026-10-23 : zone inscrite (`70102898`) ; moment A de SAV-1 : vérification incomplète (D-11 à D-14), construction de SAV-1
  sur la branche, intégration d'`index.ts` en attente.
- 2026-10-23 : SAV-1 construite (`5437881c`), relue (approuvée sous réserve), corrections intégrées ; suite complète et e2e
  du domaine rejoués (§ SAV-1).
- 2026-10-24 : moment A de SAV-1b : chevauchement à résoudre (D-19 à D-21) ; SAV-1b en attente, aucun code écrit.
- 2026-10-24 : SAV-1 intégrée par la coordination ; accord du propriétaire pour construire SAV-2 à SAV-5 ; moment A de SAV-2.
- 2026-10-24 : moment A de SAV-2 : chevauchement à résoudre (ordre de passage, D-23) ; parties libres construites.
- 2026-10-24 : parties libres de SAV-2 et SAV-6 construites (`35f89436`), relues (approuvées sous réserve), corrigées.
- 2026-10-24 : moment A de SAV-3 (partie libre) ; `schedule.ts` et la publication par réservation construits.
- 2026-10-24 : SAV-3 (parties libres) relue (approuvée sous réserve), corrigée.
- 2026-10-24 : moment A de SAV-5 (partie libre) : aucun chevauchement ; rotation construite.
- 2026-10-25 : SAV-5 refusée à la relecture (B1, M1 à M4), refaite ; nouvelle relecture lancée.
- 2026-10-25 : seconde relecture de SAV-5 : approuvée sous réserve ; majeurs 1 à 7 repris ; contre-relecture lancée.
- 2026-10-25 : contre-relecture puis vérification de SAV-5 : approuvées sous réserve, reprises ; SAV-5 (partie libre) livrée ;
  assemblage `08b92ae4` fusionné ; D-28 (archive pour `sd-HEBERGE`) inscrite comme SAV-10.
- 2026-10-25 : décisions du propriétaire sur la rotation (O-8, O-9, O-11) ; demande D-29 (report dans DECISIONS.md).

2026-11-04 — **Annonce d'ORCH (P-6) : passage accordé à CAL-JOURS-DE-TRAVAIL, lot CAL-c** (D-150 ; jours de chaque personne) pour `src/backend/modules/backup/audit.ts` (`ENTITY_KIND_LABELS`) et `src/backend/modules/backup/anonymize.ts` (liste d'anonymisation des noms des jours de personnes).

2026-11-16 — **Annonce d’ORCH (P-6) : passage accordé à D233-DISQUE-SANS-LETTRE, étape 1, session 1b-α** (D-233 ; décision du propriétaire du 2026-11-15, section D-226, point 14, option (c), « en laissant le choix ») pour `src/core/access/catalog.ts` (trois entrées seulement : `workspace.mounts`, `workspace.allowMount`, `workspace.forgetMount` ; droits `r` et `w`, jamais `always` ; `tests/unit/access.test.ts` non touché), « uniquement » ce que `docs/chantiers/D233-DISQUE-SANS-LETTRE.md` écrit dans « Fichiers attribués ». Le chantier en pause « grille des droits » (UC08) n'est pas touché ; catalog.ts reçoit trois entrées par un passage étroit annoncé, avant les tranches en pause (précédent D-152). Se replacent après elle sur ce fichier : `cf-CF-Tb`, `uc08-RJ`, puis, « à leur tour », `uc08-T1a`, `uc08-T1g-n`, `uc08-T2a` (UC08), `ap-T6` (rang peut-être sans objet : `AP-T6-REPONSES`, close, a déjà touché `catalog.ts`), `ap-T9`, `ap-T15`, `ap-T14` (AP), `sd-T3`, `sd-T3d`, `sd-T11`, `sd-T4`, `sd-T4p` (SD, à leur moment A), les tranches de CF qui s’y inscrivent, `SAV-2` (rang peut-être sans objet : il n’est pas utilisé par SAV-2, CAT-1 de sa fiche), `sec-SEC-2a-cat` et `pil-PIL-CR-2`. Les autorisations vivent dans `settings.json` du poste : jamais dans la base de l’espace, jamais dans une sauvegarde ; seules les traces (chemin dans l’espace, jamais absolu) restent dans l’historique sauvegardé. Sur `src/core/journal/action-labels.ts` (COORD) : `D233-DISQUE-SANS-LETTRE` étape 1 (1b-α, deux libellés `workspace.mount_*`) passe avant les libellés de `SAV-2` et `SAV-4` (SAV en pause), qui se replacent après (précédent D-152) ; une écriture à la fois.

2026-11-16 — **Annonce d’ORCH (P-6) : passage accordé à D233-DISQUE-SANS-LETTRE, étape 1, session 1c** (avenant D-234 ; décision du propriétaire du 2026-11-16, point 17 (a) : « tout compte du poste ») pour `src/core/access/catalog.ts` (seulement les trois entrées déjà annoncées le 2026-11-16 pour D-233, `workspace.mounts`, `workspace.allowMount` et `workspace.forgetMount`, qui reçoivent la marque `anyAccount` (lecture d’ORCH de cette réponse, réversible, à confirmer : tout compte actif choisi sur ce poste ; retrait et liste ouverts de même), et une phrase du commentaire du champ `anyAccount` ; jamais `always` : plafond 85 de `tests/unit/access.test.ts` inchangé, fichier non touché), « uniquement » ce que `docs/chantiers/D233-DISQUE-SANS-LETTRE.md` écrit dans « Fichiers attribués », session 1c. La session part de `99f011aa`, en deux parties (serveur, puis écran), et elle est intégrée au même moment C que 1b-α et 1b-β. Le chantier en pause « grille des droits » (UC08) n'est pas touché ; catalog.ts : les trois entrées workspace.mounts, workspace.allowMount et workspace.forgetMount reçoivent la marque anyAccount, par un passage étroit annoncé, avant les tranches en pause (précédent D-152 ; D-234). Rangs inchangés : les tranches nommées dans l’annonce du 2026-11-16 (D-233) se replacent après elle.

2026-11-16 — **Annonce d’ORCH (P-6) : passage étroit de `D235-COURSE-DROITS`** (D-236) sur `src/renderer/features/backup/index.tsx` : une ligne (`backup.freshness` épinglé au compte du statut lu par le bandeau) et son importation ; aucune autre ligne ; détail dans `docs/chantiers/CORR-IDENTITE.md`.

### 2026-11-27 — annonce de la coordination (P-6, D-274)

- La fonction `UC03.boutons-absents` (tranche SAV-8) est **transférée à EQUIPE-DROITS**, étape 3a (CH-265 sur `BackupPage.tsx` et `common.tsx`) : les cartes suivent la décision actuelle du droit, sans attendre le contrat de la grille. *(Orchestrateur, moment A, D-274.)*
- Le Journal (`backup/audit.ts`) appellera la règle des lignes d'accès de l'étape 1a (CH-263). *(Orchestrateur, moment A, D-274.)*

### 2026-11-27 — annonce P-6 de la session BAO-16, lot D du nettoyage des textes (D-274, CH-245)

- **Passage borné fait** sur `src/backend/modules/backup/schedule.ts`, branche `claude/bao-16-nettoyage-d` : seulement le nom de
  l'espace dans `scheduledFileName` (ancienne constante `INVISIBLE` et son commentaire, l. 182-197) et une ligne d'import
  (`withoutInvisibleChars` de `src/core/contracts/capture.ts`, non touchée). Le nom de l'espace passe par : NFC, regroupement des
  blancs en une espace, règle des noms de fichiers, puis `portableFileName`. Détail et preuves : journal de
  `docs/chantiers/BAO-16-EXPORTS-IMPRESSION.md`, titre « lot D ».
- **Rien d'autre n'est touché** : `CONTROL_OR_RESERVED` et `safeName` (garde des noms déjà inscrits), la rotation, le passage,
  `backup/audit.ts`, l'écran des sauvegardes, les essais `backup-*` et `sav-*` (rejoués, non modifiés). Les sauvegardes déjà
  inscrites restent tournées (essai `tests/integration/bao-16-nettoyage-d.test.ts`).
- **Rappel (R11)** : la branche `claude/chantier-sav-sauvegarde-export` porte une version ancienne de `schedule.ts`. Toute reprise
  de SAV part de l'assemblage, jamais de cette branche ; sinon ce passage serait perdu.
- La note D-27 (« `portableFileName` garde U+202E, la largeur nulle et DEL ») reste vraie pour `portableFileName` ; le nom d'une
  sauvegarde programmée n'en dépend plus (la règle des noms de fichiers passe avant).
