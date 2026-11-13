# AUD-7-SYNC-ENREGISTREMENTS — audit avant diffusion : synchronisation et enregistrements

- **Branche** : `claude/aud-7-sync-enregistrements` (depuis `e496d375`, tête de FIN-A non encore intégrée : tête d’intégration `43fbdd8e` plus FIN-A). **Décision** : D-216 (audit avant diffusion). Aucun UC neuf : UC-42 et les UC de synchronisation et d’enregistrements déjà livrés.
- **État** : actif (Étape 0 faite le 2026-11-13).

## Périmètre (fichiers que ce lot peut corriger)

`src/backend/modules/sync/**`, `src/backend/sync-server/**`, `src/core/sync/**`, `src/renderer/features/sync/**`, `src/renderer/features/connectors/SyncPanel.tsx`, `src/backend/modules/recordings/**`, `src/core/recordings/**`, `src/renderer/features/recordings/**`, leurs essais (dont `tests/**/fin-a-*`, `tests/integration/sync-k14-contrat.test.ts` : renforcés, jamais affaiblis), essais neufs `tests/**/aud-7-*`.

Hors périmètre (une Demande, jamais un correctif) : autres domaines AUD (AUD-1 à AUD-6, AUD-8), `src/core/contracts/**` (sauf ajout indispensable annoncé), grille des droits, équipe complète (SD), connecteurs par familles (CF), méthodes fournies figées, migrations (sauf indispensable).

## Parcours à éprouver

Espace d’équipe et point (inscription, cycle, départ, changement de point, certificat, dossier de récupération, conflits, divergences reçues) ; fichiers joints par empreinte entre deux postes ; même compte sur un second poste ; compte en lecture ; enregistrement d’une réunion (avis, accord, mesure, arrêt, conservation, purge) ; transcription (moteur simulé) ; partage d’un enregistrement (publication, réception, retrait d’accord, purge).

## Angles (D-216)

1. Lecture du code des parcours et de leurs cas limites (vide, très long, accents, doublons, suppression puis annulation, projet clos ou archivé, lecture seule, coffre verrouillé, espace rouvert, relance).
2. Essais existants du domaine : trous prouvés par mutation.
3. Parcours à l’écran en e2e (Electron réel).
4. Mots à l’écran (anglais, clé technique, « Phase », « (s) », « dérogation », apostrophe droite), erreurs muettes, refus faits à l’écran mais pas au serveur, données perdues.
Arrêt : deux passes de recherche de suite sans trouvaille neuve.

## Étape 1 — constats de la revue adverse d’ORCH sur FIN-A

1 `flagConsentWithdrawn` resté en file ; 2 « Fichiers » : refusé compté deux fois, modèle refusé mal dit ; 3 `last_files` jamais effacé au départ ou changement de point, phrase « depuis l’ouverture » inexacte ; 4 D-3 `statusLabel` ; 5 essais de FIN-A qui restent verts code cassé ; 6 élément `recordingShares.purge` enfilé : effet et anomalie éventuelle.

## Journal

(un défaut par ligne : preuve, essai, commit, mutation)

- **AUD-7.1 (constat 1 d’ORCH)** — reproduit : retrait d’accord (élément enfilé) puis arrêt ou purge, ou « accord retiré » reçu, avant le cycle : l’élément restait en file, `CONFLICT not_active` rejoué à chaque cycle. Essai rouge `fin-a-accord-retire.test.ts` (3 essais, élément resté en file : bonne raison), commit `8e8c3b1`. Correctif : `changeState` (`recordings/shares.ts`) retire l’élément sans refus quand le partage n’est plus dans l’état de départ (vaut aussi pour `retire`). Mutation (branche désactivée) : 3 essais rouges, puis annulée. Commit de correctif `0dad7c7` (intitulé « AUD-1 » par erreur de numéro : lire AUD-7.1).
- **AUD-7.2 (constat 2 d’ORCH)** — reproduit : un dépôt refusé `403 no_write_access` était compté « en attente » **et** « refusé » (`last_files.pending = 1`, `denied = 1`), essai rouge `tests/integration/aud-7-fichiers-refuses.test.ts` (deux postes, vrai point ; commit `AUD-7.2 : essai rouge`). Correctif : `summarizeFiles` (`core/sync/files-summary.ts`) : `pending = |filesPending \ filesDenied|` ; modèles de document refusés comptés à part (`deniedTemplates`, **ajout additif et facultatif au contrat `SyncFilesSummary`, annoncé**) et dits « ne peut pas déposer de modèle dans l’espace de l’équipe » au lieu de « n’écrit pas dans le projet ». Mutations constatées rouges puis annulées : filtre `pending` retiré (3 rouges), `denied` sans soustraction des modèles (1), compteur `missing` permuté (1), accord de « gardé tel quel » (1), pluriel de « reçus » (1). Couvre aussi le constat 5 pour `fin-a-fichiers-phrases` (phrases complètes pour 1 et 2 de chaque compteur) et le cas non nul de `fin-a-fichiers-etat`.
- **AUD-7.3 (constat 3 d’ORCH)** — reproduit : `last_files` survivait au départ du point (`sync.leave`) et à la copie d’un espace inscrit ailleurs (`ensureCopy`) : la carte « Fichiers » montrait l’ancien cycle. Essai rouge `tests/integration/aud-7-fichiers-depart.test.ts` (2 essais, valeur gardée : bonne raison). Correctif : `last_files` ajouté aux deux `DELETE FROM sync_state` (`sync/service.ts`) ; phrase de `SyncPage.tsx` « Aucun cycle de synchronisation encore enregistré pour cet espace » (la valeur persiste après réouverture : l’ancienne phrase était fausse) ; commentaire du contrat corrigé. Mutation (clé retirée des deux listes) : 2 essais rouges, puis rétablie. Changement de point par `movePoint` (même point, autre adresse) : `last_files` conservé, voulu (c’est le même point).
- **AUD-7.4 (constat 4 d’ORCH, D-3)** — `statusLabel` disait « fichiers non synchronisés (C5) », faux depuis F2. Vérifié pour l’audio : `recordingShares.publish` accepte la sorte `audio` (`audio_until_c5` n’est plus émis, contrat `recordingShares.ts`) ; l’audio ne quitte donc le poste que par un partage explicite. Essai rouge : assertion de `sync-k14-contrat.test.ts` (l. 96-98) mise à jour avec la phrase vraie (1 rouge), commit `AUD-7.4 : essai rouge`. Correctif (`sync/service.ts`) : « … conflits (C3, C4) ; fichiers joints synchronisés par empreinte (C5) ; l’audio d’un enregistrement reste sur le poste tant qu’il n’est pas partagé » ; assertion de `tests/e2e/sync.spec.ts` mise à jour dans le même lot (essai du domaine). Mutation : l’ancienne phrase rétablie = essai rouge (l’état rouge du commit d’essai). e2e `sync.spec.ts` rejoué en fin de lot.
- **AUD-7.5 (constat 5 d’ORCH, `fin-a-accord-retire`)** — trous prouvés par mutation puis comblés (`tests/integration/fin-a-accord-retire.test.ts`, 3 essais ajoutés : seconde réunion, partage d’un autre auteur, retrait → nouvel accord → retrait). Mutations constatées **vertes avant** (revue d’ORCH, confirmée par construction : aucun essai n’avait ces cas) et **rouges après** : filtre `meeting_id` neutralisé (1 rouge), filtre de l’auteur neutralisé (1 rouge), garde de doublon `queued.has` supprimée (1 rouge), puis annulées. Les deux autres essais de FIN-A (`fin-a-fichiers-etat`, `fin-a-fichiers-phrases`) : voir AUD-7.2 (cas non nul de dépôt refusé ; phrases complètes 1 et 2 de chaque compteur ; mutations rouges).
- **AUD-7.6 (constat 6 d’ORCH, élément `recordingShares.purge`)** — partiellement prouvé. Ne se reproduit pas : sans point (rien n’est présenté, aucun cycle), et à deux postes avec le vrai point (élément joué, file et `sync_outbox_attempts` vides après deux cycles) — essais ajoutés, verts. Se reproduit : quand la ligne du partage a disparu avant le cycle, `purge` refusait `NOT_FOUND` à chaque cycle (anomalie permanente). Preuve **simulée** : ligne supprimée en SQL, comme le ferait un réalignement qui retire une copie hors portée ; le parcours réel (perte de lecture du projet par le compte de l’auteur) n’a pas été joué. Essai rouge (commit `AUD-7.5 : essai rouge`, nom de commit à lire AUD-7.6), correctif minimal `purge` (`recordings/shares.ts`) : élément retiré sans refus ; le résultat n’est pas lu par l’exécuteur (retour `null` coulé en `RecordingShare`, choix à revoir si un autre appelant apparaît). Mutation (garde désactivée) : 1 rouge, puis annulée. Enfilage non retiré.

## Demandes

(aucune pour l’instant)
