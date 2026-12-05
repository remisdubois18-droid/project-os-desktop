> Bilan de reprise du 2026-12-05 (D-282), rédigé par un relecteur indépendant en lecture seule pour la coordination. *(Orchestrateur, D-282.)*

# Bilan de reprise : chantier SAV (sauvegarde programmée et export)

J'ai tout lu sans rien modifier, et je n'ai lancé ni vitest ni construction. J'ai travaillé sur l'arbre `/home/user/wt-i72` (tête `dc9159bc3`). La référence est `origin/main` (`c08da9a7e`). Sur toute la zone SAV, les fichiers d'essais cités, `Welcome.tsx`, `leave-guard.ts` et `main.ts`, ces deux têtes sont identiques.

Légende : **[V]** vérifié dans le code ou dans l'historique git · **[D]** décision du propriétaire · **[H]** hypothèse · **[P]** proposition.

## 1. Objectif d'origine

- Chaque espace doit être sauvegardé sans qu'on y pense : une sauvegarde chiffrée vers un dossier choisi une fois, à un rythme réglé, avec des échecs visibles, un rappel au-delà de 7 jours et la rotation « garder les N dernières » seulement si on la choisit (REV-DE-1).
- L'export complet doit être chiffré par défaut, ou en clair après un avertissement ; une sauvegarde doit toujours être chiffrée (REV-DE-2) ; un dossier synchronisé (OneDrive ou semblable) doit être signalé (REV-DE-3 e) ; ces gestes sont réservés à l'administrateur en équipe (REV-DE-3 a).

## 2. Fait : ce qui est réellement sur `origin/main`

Tous les commits cités sont des ancêtres d'`origin/main` [V].

| Tranche | Preuve |
|---|---|
| **SAV-1** export au choix | `backup/index.ts` l. 392-438 (mot de passe ou `plain`, jamais les deux ; nom en clair `.posexport`/`.posbackup` refusé ; Journal sans chemin pour un export en clair). Commits `746f42ea`, intégration `f36593d4`. Essais `tests/integration/backup-export-clair*.test.ts`, e2e `tests/e2e/export-au-choix.spec.ts`. |
| **SAV-2, 3, 5, 6** (fonctions de base) | `backup/schedule-store.ts`, `schedule.ts` (échéances, rattrapage, `publishOnReservedName`, rotation `pruneScheduledFiles`), `synced-folder.ts`. Intégration P8a `8a46ba57f`. Essais `backup-schedule-{store,echeances,rotation}`, `tests/unit/backup-dossier-synchronise.test.ts`. |
| **Branchement** (P8b) | Contrat `backup.schedule{Get,Set,Clear,RunNow}` et `backup.freshness` (`contracts/api/backup.ts` l. 100-129) ; gestionnaires (`index.ts` l. 462-467) ; minuteur réservé à l'application de bureau ; carte « Sauvegarde programmée ». Commit `8b5e23bbe` ; essais `backup-schedule-run.test.ts`, e2e `sauvegarde-programmee.spec.ts`. |
| **Messages O-8 / O-11** (P8c) | `BackupPage.tsx` l. 266-276 (`frozenCount`, `listFullCount`) ; commit `f7edde198`. |
| **SAV-4 + bandeau en tête d'écran (D-3)** | Commits `000780c2`, `b25fbff9`, `a7c643b7`, `71576b43`. Le refus d'une autre opération nomme la sauvegarde programmée. Une sauvegarde programmée ne s'annule qu'avec le droit de sauvegarder (`index.ts` l. 443-460). Le Journal ne porte qu'une ligne `backup.schedule_failed {kind}` par série d'échecs. Le bandeau passe par `moduleBanners`. |
| **D-251** (sauvegarde chiffrée à la main comptée), **D-252** (`BackupProgress.scheduled`), **D-254** (barre en tête, `workspaceId`) | Commits `0dd474f8`/`558bb20c`, `d67618b7`/`a94222fe`, `0e999dc9`/`58ed0c32`/`d2bb0de5`. Essais `backup-schedule-sav4`, `sav4b-*`, `sav-barre-tete-*`, `sav4-annulation-refusee`, e2e `sav4-bandeau` (7 cas). |
| **SAV-9** guide | `6bc3cd50` (ch. 2). |
| **SAV-8** cartes absentes sans le droit | **Faite par EQUIPE-DROITS**, étape 3a, après le transfert du 2026-11-27. `BackupPage.tsx` l. 333-339 et 496-546 ; commits `bcffed849`, `a80af0834` ; essai `tests/unit-web/equipe-droits-3a-sauvegardes.test.ts` ; ligne `UC03.boutons-absents` « intégré ». |
| **Catalogue des droits** | `catalog.ts` l. 296-307 : méthodes `backup.schedule*` et `freshness` en `admin` ; `backup.inspect` (« Vérifier ») reste ouverte en lecture. |
| **Demande D-8** (chemin de la sauvegarde lisible dans le Journal) | Close dans les faits : un événement sans projet n'est rendu qu'à l'administrateur (SEC-5, `audit.ts` l. 8 et 919-920) [V, lecture]. |

Les suites vertes viennent des vérifications complètes écrites dans D-251, D-252 et D-254 ; je ne les ai pas rejouées (consigne).

**Branches non intégrées** [V] : `origin/claude/chantier-sav-sauvegarde-export` a 19 commits hors `main`, mais rien d'inédit. Ses écarts avec `main` sont des versions plus anciennes de `schedule.ts`, `archive.ts` et de l'essai de rotation. Elle ne doit plus servir de base (R11). Aucune autre branche récente (depuis le 2026-11-15) ne touche les fichiers des tranches proposées ci-dessous. `orch-sauvegarde` ne touche pas la zone.

## 3. Reste réel

### SAV-1b : une sauvegarde est toujours chiffrée (UC-03, REV-DE-2)

- **Ce que c'est** : aujourd'hui, un appel direct de `backup.create` sans mot de passe vers un nom `.zip` écrit une archive **complète en clair**. Ce trou s'atteint par le pont de l'application, pas par les boutons de l'écran. [V] `index.ts` l. 328-371 : seul un nom `.posbackup` est refusé, aucune garde de profondeur d'appel.
- **Correctif** [P] : refuser l'archive en clair quand l'appel vient directement de l'écran, dans l'application de bureau. La profondeur se lit par `session.callInfo().depth` ; `desktop` vient de `ctx.app.opts`.
- **Appelants légitimes, non touchés** [V] : `hosting/service.ts` l. 400 (appel imbriqué, archive `etat-initial-<id>.zip`, l. 421) et `sync-server/authority.ts` l. 564 et 571 (processus du serveur commun, `desktop: false`). Aucun écran n'appelle sans mot de passe (`BackupPage.tsx` l. 390, `PromoteWizard.tsx` l. 178).
- **Ce qui casserait** [V] : 9 e2e qui passent par le pont avec `desktop: true` et 4 fichiers qualité. La liste a grossi depuis D-19.
  - e2e : `access-consequences-reach` l. 215, `connectors-equipe-bandeau` l. 87, `copie-partielle` l. 131, `d233-reception-signal` l. 78, `d2a-kanban-etiquettes-filtres` l. 1008, `documents-dossier-poste-neuf` l. 60, `fin-a-collaboration` l. 76, `team-setup` l. 247, `uc08-copie-regle` l. 100.
  - qualité : `tests/qualite/aides.ts` l. 324, `coffre-restart` l. 33, `equipe-deux-instances` l. 69, `roles-projet-equipe` l. 60.
  - Non touchés : les essais d'intégration et les e2e en processus (`testEnv`), qui tournent avec `desktop: false` (`tests/helpers/backend.ts` l. 29).
- **Ancien point D-20 (serveur commun distant)** : il ne dépend pas de SAV-1b. Par lecture du code, non rejoué : le serveur restaure l'archive sans mot de passe (`authority.ts` l. 2622-2630 → `sync/station.ts` l. 613), et l'écran ne produit déjà que des `.posbackup` chiffrées. La procédure de `docs/exploitation/POINT_SYNCHRONISATION.md` (l. 130 et 157) ne marche donc pas aujourd'hui. De plus, la l. 38 dit `.posbackup` alors que le code écrit `.zip`. **C'est de la synchronisation : ce point attend SD.**
- **Demande D-21** : sans objet, SAV-1 est intégrée depuis le 2026-10-24.
- **Taille** : petite pour le code (une dizaine de lignes), moyenne au total (13 fichiers d'essais d'autres responsables, à adapter par passage). **Risque** moyen : un e2e d'équipe oublié casserait, et `team-setup.spec.ts` est déjà connu instable. C'est un sujet de sécurité ; il ne touche aucun fichier des droits ni de SD.

### SAV-7 : sauvegarde « à la fermeture » (UC-03)

- **Rien n'est fait** [V] : le rythme n'accepte que `daily` et `weekly` (`backup.ts` l. 115-116, `schedule-store.ts` l. 64-66) ; aucun crochet de fermeture côté module (D-4).
- **Existant réutilisable** [V] : une garde de fermeture de fenêtre (SM-10).
  - `main.ts` l. 309-318 : la fenêtre demande à l'écran, avec une réponse attendue en 3 s.
  - `preload.ts` l. 27-50 et `renderer/components/leave-guard.ts` l. 117-200 : `registerClosePresenter`.
  - Limite : « Quitter » depuis le menu et l'arrêt du PC passent par `before-quit`, qui contourne cette garde (`main.ts` l. 535-560).
- **Déjà couvert sans SAV-7** [V] : une échéance manquée est rattrapée 2 minutes après l'ouverture suivante (`schedule.ts` l. 711 et 1209-1213), et le rappel s'affiche au-delà de 7 jours.
- **Statut de « hors v1 »** : c'était une recommandation du cadrage d'ORCH (`docs/revue/cadrages/CADRAGE_P8-SAUVEGARDE.md` l. 80), jamais une décision du propriétaire. REV-DE-1 citait « à la fermeture » comme exemple de rythme.
- **Taille et risque** :
  - « proposer à la fermeture » (fermeture par la croix seulement) : moyen ;
  - rythme complet avec le menu « Quitter » : gros, il touche `main.ts`. Risque élevé sur le chemin de fermeture, déjà utilisé par le Studio et les formulaires.

### SAV-8 : boutons absents sans le droit

Fait par EQUIPE-DROITS (voir § 2). La ligne SAV du registre (« restent … SAV-8 (grille) ») est périmée.

### SAV-10 : archive d'état initial sans données du poste, pour le serveur commun hébergé ailleurs (`sd-HEBERGE`, D-28)

- Aucun code [V]. Le contenu exact devait être écrit par SD, qui ne l'a jamais écrit (`sync-documents.md` demande 22, l. 6747-6752).
- `sd-HEBERGE` est décidé (D-CH-3, « Kit d'installation ») mais pas construit, et SD est en pause (D-282).
- **Synchronisation : attend.** Taille à chiffrer (SD comptait 1 cycle).

### Autres restes trouvés

- **SAV-6b : le dossier synchronisé n'est pas signalé à la création ni à la restauration d'un espace** (UC-02, UC-03, REV-DE-3 e [D]).
  - [V] La détection n'est utilisée que pour le dossier de la sauvegarde programmée (`schedule.ts` l. 58 et 860-861).
  - `Welcome.tsx` l. 58 et `RestoreBackupDialog.tsx` l. 145 n'appellent que `workspace.suggestDirectory`.
  - La méthode `backup.checkDirectory` n'existe sur aucune branche.
  - La ligne `UC02.dossier-synchronise` (P8a, « intégré ») est donc **sur-déclarée**.
  - Enjeu [H] : sous Windows avec un « Documents » redirigé vers OneDrive, le dossier proposé par défaut (`Documents/Project OS/<nom>`) tombe dans OneDrive.
  - Taille moyenne ; risque faible à moyen (passage sur `Welcome.tsx`, zone U ; OneDrive réel non essayable ici).
  - Point de droits à surveiller : une méthode nouvelle sans ligne au catalogue suit la règle par défaut (administrateur seul en équipe). Elle passe sans espace ouvert [V] (`access/index.ts` l. 172-175). En équipe, l'écran doit lire le droit avant d'appeler (comme `decisionFor`), sinon il faudrait une ligne au catalogue, ce qui toucherait la zone des droits.
- **SAV-5b : aucune confirmation quand on baisse N** (§ 4.A 7 [P], au nom de R-14 : pas d'effacement sans choix explicite).
  - [V] Le bouton d'enregistrement appelle `scheduleSet` directement (`BackupPage.tsx` l. 88-95) ; aucun texte « N sauvegardes seront effacées après la prochaine réussite ».
  - Il faut ajouter au contrat le nombre de sauvegardes suivies encore présentes (champ facultatif dans `ScheduleView`, `backup.ts` l. 263-290).
  - Petit ; risque faible.
- **Écarts mineurs [P] non faits** [V] :
  - Pas de case « J'ai noté le mot de passe ». L'écran dit déjà « aucune récupération possible. Notez-le ailleurs » (l. 199), ce qui satisfait REV-DE-3 c.
  - La phrase « en équipe, la sauvegarde copie la réplique de ce PC, qui peut être en retard sur le serveur commun » n'est ni à l'écran ni dans le guide. Elle touche la synchronisation par son sens : elle attend SD, ou se limite au guide.
- **Documentation périmée** [V] :
  - D-22 (accord du propriétaire « Oui, construire (Recommandé) » du 2026-10-24) n'a jamais été reporté dans `docs/DECISIONS.md`.
  - D-30 dit encore « messages O-8 et O-11 : point ouvert » alors qu'ils sont faits (P8c).
  - L'en-tête de la fiche SAV (l. 12 : « SAV-4, SAV-9 non commencées ») est périmé.
  - La ligne SAV du registre est périmée (SAV-8).
  - `UC03.sauvegarde-toujours-chiffree` cite `archive.ts`, alors que le changement porte sur `index.ts` (constat C-4 de la fiche).
- **Hors zone SAV, déjà écrits comme limites** [V] (à garder comme limites ou à confier à la coordination ou à U, pas des restes de SAV) :
  - D-9 : un temporaire d'export en clair peut rester après un arrêt brutal (`export-target.ts` l. 154-170, aucun nettoyage).
  - D-17 : `Modal` sans `aria-describedby` (`components/ui.tsx`).
  - D-24 : temporaire `.tmp-<pid>` de `util/files.ts` l. 408.
- **Recette Windows** (O-10 et dossier synchronisé) :
  - [V] L'essai de rotation a été adapté après la recette Windows unique (`f42f42b3a`, D-226).
  - [H] Il a donc tourné sur NTFS ; clé USB FAT32/exFAT, partage SMB, OneDrive réel et antivirus restent non éprouvés. Cela demande le poste du propriétaire (précédent D-248).
- **SAV-ANON-COURRIELS** : sous-chantier clos (D-280) ; ses questions Q1 à Q5 sont déjà dans les décisions ouvertes du propriétaire (n° 15 à 19).

**Ce qui attend (droits ou synchronisation)** : SAV-10 ; le serveur distant (ancien D-20) ; la phrase « réplique en retard ». SAV-6b seulement si une ligne au catalogue devenait nécessaire.

## 4. Décisions du propriétaire nécessaires

**Q1 – Sauvegarde à la fermeture (SAV-7).** Exemple : Paul a programmé la sauvegarde du projet Alpha chaque vendredi à 12:00. Il ferme ProjectOS à 11:30. Faut-il sauvegarder au moment où il ferme ?
- **(a) Non : la sauvegarde manquée est faite 2 minutes après la prochaine ouverture, et le rappel s'affiche au-delà de 7 jours (recommandé).** Raison : le besoin est couvert sans retarder la fermeture ni toucher l'arrêt du logiciel.
- (b) Proposer seulement : si une sauvegarde est due quand Paul ferme la fenêtre, le logiciel demande « Sauvegarder maintenant ? », avec « Fermer sans sauvegarder ». Le menu « Quitter » et l'arrêt du PC ne sont pas couverts.
- (c) Rythme « à chaque fermeture » complet, menu « Quitter » compris. La fermeture peut prendre une à plusieurs minutes sur un gros espace.

La coordination peut trancher seule (a) au plus prudent : c'est réversible, et « à la fermeture » n'était qu'un exemple dans REV-DE-1. Il faut le dire au propriétaire.

**Q2 – Amorcer un serveur commun installé ailleurs (ancien D-20). À poser seulement à la reprise de SD, avec `sd-HEBERGE`.** Exemple : Marc installe le serveur commun de l'équipe Alpha sur une machine à part. Au premier démarrage, ce serveur doit lire l'archive de l'espace, mais l'écran ne produit que des sauvegardes chiffrées.
- **(a) Le serveur accepte la sauvegarde chiffrée et demande son mot de passe au premier démarrage (recommandé).** Raison : aucune copie complète en clair ne traîne sur une clé ou un serveur.
- (b) Un geste réservé à l'administrateur, « Archive pour le serveur commun », qui produit un fichier en clair après un avertissement.
- (c) Pas de serveur distant avant `sd-HEBERGE`.

C'est de la synchronisation : elle attend. La coordination peut seulement ajouter dès maintenant à `POINT_SYNCHRONISATION.md` une note signalant que la procédure actuelle ne fonctionne pas (constat par lecture du code, non rejoué). C'est à elle de choisir.

**Ce que la coordination peut trancher seule, au plus prudent :**
- lancer SAV-1b : O-6 est déjà acceptée, D-21 est sans objet, D-19 se règle par une aide d'essai commune, D-20 est détaché vers SD ;
- transférer SAV-10 à SD (ligne « prévu », responsable SD) ;
- concevoir SAV-6b sans toucher au catalogue ;
- ajouter la confirmation de la baisse de N (SAV-5b) ;
- garder tel quel l'absence de la case « J'ai noté le mot de passe » ;
- clore le chantier en renvoyant la recette Windows aux décisions ouvertes du propriétaire (précédent D-248).

## 5. Proposition de tranches [P]

Tous les chemins sont dans le dépôt. Chaque tranche suit le même déroulé : moment A, `node scripts/controle/check-overlaps.mjs --chantier <id>`, essais vus rouges d'abord, relecture adverse, `npm run check` puis ses e2e, moment C sur l'assemblage.

**C0 – Contrat (coordination, niveau 1).** Une seule personne modifie le contrat ; cette tranche passe avant B, C et D.
- Fichiers : `src/core/contracts/api/backup.ts` et `docs/CONTRACTS.md` (journal § 8).
- Contenu : `backup.checkDirectory({ path, name? })` qui rend `{ synced, alternative }` ; champ facultatif `trackedCount?` dans `ScheduleView` ; commentaire de `backup.create` (« sans mot de passe : appels internes seulement »).
- Essais : schéma accepté ou refusé (essai unitaire du contrat), typecheck.

**T-A – SAV-1b-1 : aide d'essai et adaptation des essais (niveau 2, Sonnet).** Aucune dépendance ; peut tourner en parallèle de C0, B et C.
- Fichiers : `tests/e2e/helpers/archive-initiale.ts` (nouveau : sauvegarde chiffrée par le pont, puis `decryptPayload` de `backup/crypto.ts` vers un `.zip`), les 9 e2e et les 4 fichiers qualité listés au § 3, par passages annoncés (P-6) à leurs responsables, la plupart clos.
- Rouge d'abord : injecter localement le refus de T-D (copie jetable) ; les 13 fichiers sont rouges avant l'adaptation et verts après, avec le refus et sans lui.
- Vérifications : ces 9 e2e en deux passes, les 4 parcours qualité là où un coffre existe.

**T-B – SAV-6b : dossier synchronisé à la création et à la restauration (niveau 1, Opus).** Dépend de C0.
- Fichiers :
  - `src/backend/modules/backup/index.ts` : un nouveau gestionnaire, après `backup.listAutomatic`, loin du gestionnaire `backup.create` et des lignes `audit*` ;
  - `src/renderer/features/backup/SyncedFolderNotice.tsx` (nouveau) et `RestoreBackupDialog.tsx` ;
  - `src/renderer/shell/Welcome.tsx` (passage, zone U) ;
  - `docs/guide/01-installer-demarrer.md` et `docs/guide/02-espace-sauvegarde.md` ;
  - essais `tests/integration/sav-6b-dossier-synchronise.test.ts`, `tests/unit-web/sav-6b-avis-dossier.test.ts`, `tests/e2e/sav-6b-dossier-synchronise.spec.ts`.
- Pas de `catalog.ts` : en équipe, l'écran lit le droit avant d'appeler, sans aucun `access.denied`.
- Essais (rouges sur le code actuel) : un dossier sous `~/Dropbox` d'un profil simulé (`HOME` du bac à sable e2e) donne l'avertissement et le bouton « Utiliser <dossier du PC> », à l'accueil et à la restauration ; aucun avertissement hors d'un dossier synchronisé ; un Observateur ne produit aucun refus au Journal.

**T-C – SAV-5b : confirmation avant de baisser N (niveau 1).** Dépend de C0 ; peut tourner en parallèle de B.
- Fichiers : `src/backend/modules/backup/schedule.ts` (calcul de `trackedCount` dans la vue, sans nouvelle version du fichier de réglage) et `src/renderer/features/backup/BackupPage.tsx` (passage déjà ouvert par CH-265, à refermer) ; essais `tests/integration/sav-5b-garder-n.test.ts`, `tests/unit-web/sav-5b-confirmation.test.ts`.
- Essais (rouges d'abord) :
  - de « tout garder » à « garder 2 » avec 5 présentes : la confirmation annonce le nombre ; « Annuler » n'envoie aucun `scheduleSet` ;
  - en montant N : pas de confirmation ;
  - une sauvegarde effacée à la main n'est pas comptée ;
  - les sauvegardes gelées ne sont jamais annoncées comme effacées.

**T-D – SAV-1b-2 : refus de l'archive en clair au premier niveau (niveau 3, Fable : sécurité).** Dépend de T-A et T-B intégrées (même fichier `index.ts`, règle O-20) et de C0.
- Fichiers : `src/backend/modules/backup/index.ts` (gestionnaire `backup.create` seulement) ; `tests/integration/sav-1b-toujours-chiffree.test.ts` ; `tests/e2e/sav-1b-sauvegarde-chiffree.spec.ts`.
- Essais :
  - `desktop: true`, appel direct sans mot de passe vers `x.zip` : `VALIDATION`, aucun fichier ni temporaire écrit ;
  - `hosting.createLocal` produit toujours son archive ;
  - `desktop: false` : le clair reste permis (processus du serveur commun) ;
  - avec mot de passe : la sauvegarde réussit ;
  - mutations à tuer : sans le contrôle de profondeur, sans le contrôle `desktop` ;
  - e2e : refus par le pont, message en mots simples.
- Vérifications : `npm run verify`, plus les 13 essais de T-A.

**T-E – SAV-7, seulement si Q1 vaut (b) ou (c) (niveau 1).**
- Pour (b) : `src/renderer/components/leave-guard.ts` (passage : un présentateur « tâche avant fermeture »), `src/renderer/features/backup/index.tsx`, `src/renderer/features/backup/CloseBackupDialog.tsx` (nouveau).
- Pour (c) : en plus `src/main/main.ts` et `src/backend/modules/types.ts` (D-4, coordination), et le rythme `close` dans le contrat et `schedule-store.ts` (version 2 du fichier).
- Essais : fermeture avec une sauvegarde due → dialogue ; « Fermer sans sauvegarder » ferme sans rien laisser de partiel ; un échec ne bloque jamais la fermeture ; les gardes des formulaires et du Studio restent prioritaires.
- Dépendances : T-B et T-C intégrées.

**T-F – Clôture documentaire (coordination).** Après T-D.
- `docs/DECISIONS.md` : reporter D-22 ; corriger la colonne « Où » de D-30 ; écrire le choix de Q1.
- Fiche SAV : en-tête et état final.
- Registre : lignes du § 6 ; CH-110, CH-111 et CH-265 à « résolu ».
- `docs/STATUS.md` (UC-02, UC-03) et le guide ch. 2.
- Recette Windows (O-10, OneDrive) à reporter dans `DECISIONS_OUVERTES_PROPRIETAIRE.md` (d).

**Ordre** : C0 et T-A en parallèle, puis T-B et T-C en parallèle, puis T-D, puis T-F (et T-E si elle est retenue).

## 6. Clôture

Oui, le chantier SAV peut être clos après C0, T-A, T-B, T-C, T-D et T-F, à trois conditions :
- Q1 est tranchée ; avec (a), aucune tranche T-E ;
- SAV-10 est transférée à SD ;
- la recette Windows est renvoyée au propriétaire comme limite écrite.

**Lignes de fonctions du registre :**
- `UC03.sauvegarde-toujours-chiffree` (SAV) : de « prévu » à **« intégré »** après T-D, en corrigeant les fichiers en `backup/index.ts`.
- `UC02.dossier-synchronise` (P8a) : corriger tout de suite en « en développement » (seule la fonction de détection est livrée), puis **« intégré »** après T-B, avec SAV comme responsable.
- `UC03.sauvegarde-programmee` (P8b) : reste « intégré » ; mettre à jour la note (SAV-5b fait, choix de Q1 ; retirer « SAV-7 après D-4 » si (a)).
- Déjà « intégré », aucun changement : `UC03.sauvegarde`, `UC03.flux-zip64`, `UC03.export-complet`, `UC03.export-au-choix`, `UC03.boutons-absents` (EQUIPE-DROITS). `UC03.restaurer-copie` reste « vérifié ».
- Nouvelle ligne pour SD : l'archive d'état initial sans données du poste (ex-SAV-10), « prévu », responsable SD, avec le serveur distant (Q2).
- Ligne de chantier **SAV** : de « actif » à **« clos »**.
