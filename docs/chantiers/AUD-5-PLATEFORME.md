# AUD-5 — Audit avant diffusion du domaine « plateforme »

**Statut** : restitué (e2e : voir Restitution) (lancé le 2026-11-13, décision D-216, tête extraite `1404b236`). **Branche** : `claude/aud-5-plateforme`.
**Responsable** : une seule session (cette fiche). Aucun UC neuf : audit, essais rouges puis correctifs minimaux.

## Étape 0 — périmètre

Fichiers corrigeables : `access` (hors grille complète des droits), `vault`, `team-setup` (hors équipe complète SD), `hosting`, `shell`,
`backup`, `projectfile`, `extensions`, `providers` (backend, `src/core/**` correspondant, écrans), `src/backend/app/**`,
`src/backend/workspace/**`, `src/main/**`, `src/preload/**`, `src/renderer/features/{access,vault,team-setup,hosting,backup,extensions,providers,help,sharing}/**`,
essais neufs `tests/**/aud-5-*` et essais existants du domaine (rendus exacts, jamais affaiblis).
Hors périmètre : grille des droits, équipe complète (SD), connecteurs par familles (CF) (en pause, confirmé le 2026-11-12), méthodes fournies figées,
fichiers des autres domaines AUD, de FIN-A (synchronisation, enregistrements) et de FIN-D (documents, formats).

Parcours à éprouver : créer et ouvrir un espace ; comptes et code local ; coffre ; sauvegarde et restauration ; fichier du projet (donner, rendre, signature) ;
extensions (dont code isolé : `POS_E2E_SANDBOX_USER=ubuntu`) ; fournisseurs et assistants (serveur simulé) ; relance et fermeture ; erreurs d’espace
(disque plein, fichier verrouillé, espace trop récent).

Angles : (1) lecture du code et des cas limites ; (2) essais existants du domaine, trous prouvés par mutation ; (3) e2e Electron réel ;
(4) mots à l’écran (anglais, clé technique, « Phase », « (s) », « dérogation », apostrophe droite), erreurs muettes, refus seulement à l’écran, données perdues.
Arrêt : deux passes de recherche de suite sans rien de neuf.

Base de départ (avant toute modification) : `npx vitest run` sur les essais du domaine (124 fichiers) : 1482 réussis, 6 ignorés, 0 échec.

## Journal des défauts

Chaque ligne : preuve, essai rouge constaté pour la bonne raison (commité avant le correctif), correctif minimal, mutation (correctif retiré : rouge). `typecheck` à 0 à chaque commit.

| N° | Défaut (preuve) | Essai | Commit correctif | Mutation |
|----|-----------------|-------|------------------|----------|
| AUD-1 | « (s) » à l’écran du coffre, des extensions et des fournisseurs (`grep -rnE "\w\(s\)"`) | `tests/unit/aud-5-pluriels-plateforme.test.ts`, rouge `68d42c1` | `5d8d86b`, `54cf899` | rouge avant correctif |
| AUD-2 | « (s) » et « inattendu(e) » dans les textes du serveur (journal des extensions, fournisseurs, coffre, sauvegarde, contrôle du schéma) | `tests/unit/aud-5-pluriels-serveur.test.ts`, rouge `525ff15` | `15d2768` (essais existants mis au rendu exact) | rouge avant correctif |
| AUD-3 | Fermeture d’espace qui échoue (base ou verrou) : session fermée mais encore attachée, coffre non verrouillé à l’arrêt (`backend-app.ts` `detach`, `dispose`) | `tests/integration/aud-5-fermeture.test.ts`, rouge `ceabf19` | `5578bb4` | correctif retiré : rouge constaté |
| AUD-4 | Point local : coffre verrouillé annoncé « jeton illisible » (pas d’invite de déverrouillage ; `hosting/service.ts` `readToken`) | `tests/integration/aud-5-hebergement-coffre.test.ts`, rouge `17f77b6` | `5c54157` | correctif retiré : rouge constaté |
| AUD-5 | Écran Sauvegarde, coffre verrouillé : toutes les copies automatiques chiffrées « illisibles » (`backup/index.ts` `listAutomatic`) | `tests/integration/aud-5-sauvegarde-auto-coffre.test.ts`, rouge `1f86fb6` | `1898bd7` | rouge avant correctif |
| AUD-6 | Test de connexion d’un fournisseur, coffre verrouillé : échec enregistré (test invalidé) au lieu de l’invite (`providers/service.ts` `test`) | `tests/integration/aud-5-fournisseur-coffre-verrouille.test.ts`, rouge `a436364` | `ccb1ee5` | rouge avant correctif |
| AUD-7 | Retour d’un prêt refusé à l’écriture : message « n’a pas pu être donné » (`projectfile/shared.ts`) | `tests/integration/aud-5-rendre-refus-ecriture.test.ts`, rouge `f5e4f89` | `6a53230` | rouge avant correctif |
| AUD-8 | « Annuler » actif pendant une désactivation, désinstallation, installation ou création d’extension : la fenêtre se ferme, l’opération aboutit | `tests/unit-web/aud-5-annuler-pendant-operation.test.ts`, rouge `d3a3116` | `5f03ae3` | rouge avant correctif |
| AUD-9 | Modèles lus chez un fournisseur non bornés (600 entrées, id de 300 signes) : tout enregistrement suivant de la connexion refusé par le contrat | `tests/unit/aud-5-modeles-bornes.test.ts`, rouge `ec330e4` | `c4265af` | rouge avant correctif |
| AUD-10 | Deux demandes de déverrouillage simultanées : la première promesse n’était jamais résolue (`VaultGate`) | `tests/unit-web/aud-5-deverrouillage-simultane.test.ts` | `c4907bd` | mutation : jonction retirée, essai rouge (délai dépassé). Essai et correctif dans le même commit (fonction pure neuve) |
| AUD-11 | Sauvegarde ou vérification réussie déclarée échouée quand le retrait du dossier de travail est refusé (EPERM, EBUSY ; erreur système brute) | `tests/integration/aud-5-sauvegarde-nettoyage-refuse.test.ts`, rouge `7f1a928` | `4004a79` | rouge avant correctif |
| AUD-12 | Coffre verrouillé : un fichier de ce poste reconnu comme une autre personne (ligne `project_signers` pour la clé du poste) | `tests/integration/aud-5-reconnaitre-coffre-verrouille.test.ts`, rouge `fc04418` | `d17949f` | correctif retiré : rouge constaté |

Résultat vérifié : e2e des écrans touchés (fournisseurs, extensions, coffre, hébergement, verrou d’espace) : 14 réussis, 1 ignoré, avant les derniers correctifs.

## Demandes (non corrigées : hors fichiers, décision métier, ou contrat)

- **D-1 Grille des droits** : « accordée(s) », « refusée(s) », « toujours permise(s) » (`access/PermissionsTable.tsx:58-59`) ; « permission(s) » (`modules/access/service.ts:4437`), « autre(s) » (`core/access/delegation.ts:108`). Hors périmètre. **Sort (2026-11-13) : « permission(s) » traité par V2-5 (élément 5) ; « autre(s) » corrigé par ORCH à la revue de V2-5 (« et N autres ») ; la grille (`PermissionsTable.tsx:58-59`) reste, Demande D-10 de V2-5.**
- **D-2 Réunions** : « malgré n alerte(s) à vérifier » est écrit par `modules/meetings/service.ts:1106` et relu à l’identique par `access/service.ts:2644` et `backup/audit.ts:846` ; à changer ensemble par le responsable des réunions. **Sort : levée par V2-3 (élément 6).**
- **D-3 Migration des secrets écrasante** (décision) : `VaultManager.migrateSecrets` remplace une valeur déjà gardée dans le coffre par celle de `secrets.json` (clé `backup/auto-…` régénérée : copies faites depuis illisibles). Un essai de AUD-5 l’a prouvé (rouge) et un correctif « jamais d’écrasement » a été écrit puis **retiré** : `tests/integration/connectors-valeurs-recues.test.ts` (T-5 e, connecteurs) attend que « la clé A remplace B ». Décision à prendre : quelle valeur l’emporte. **Sort : décision au propriétaire, `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` (ajouts de l’audit, ligne 4) ; V2-4 ne l’a pas changée.**
- **D-4 Textes de validation en anglais** (« Too big: expected string… ») montrés par `ErrorBanner` pour une adresse > 2000, un libellé > 200, un motif > 1000, un manifeste (`description` > 2000). Un traducteur existe (`core/studio/issue-text.ts`, hors domaine). Correctif proposé : l’appliquer dans le répartiteur d’API (hors domaine). **Sort : non reproduite par V2-6 (élément 1) : les refus du schéma sont déjà traduits au point commun (AUD-8-4) ; reste la limite des phrases génériques qui ne nomment pas le champ (V2-6, R-4).**
- **D-5 Sauvegarde programmée** (`backup/schedule.ts:1060-1080`) : si l’écriture du réglage échoue après publication, la copie n’est ni comptée ni tournée et repart toutes les 5 minutes. Lu seulement, non rejoué. **Sort : traité par V2-4 (élément 3, reprise espacée au délai des échecs). Limite : des copies programmées non comptées restent possibles, espacées de 30 min à 4 h.**
- **D-6 Textes techniques** dans « Contrôles réalisés » (« POSENC v1 », « quick_check », « SHA-256 ») ; messages zlib anglais (`stream-zip.ts`), codes `ECONNREFUSED` (`providers/http.ts:24`), `ERR_…` (`extension-host/host.ts`). **Sort : traité par V2-4 (élément 4) pour « POSENC v1 », « quick_check », « SHA-256 » ; zlib non reproduit (détail seulement) ; `ECONNREFUSED` (`providers/http.ts`) et `ERR_…` (`extension-host/host.ts`) restent, hors de la liste de V2-4.**
- **D-7 Export sur disque plein** : `export-target.ts:151` perd la cause ENOSPC (les sauvegardes l’expliquent). **Sort : traité par V2-4 (élément 5, la cause « disque plein » est dite à l’export).**
- **D-8 Ouverture qui échoue** (`backend-app.ts:471-492`) : l’espace courant est fermé avant de savoir si l’ouverture réussit, et `lastWorkspace` est remis à null. Comportement possible voulu ; à trancher. **Sort : décision au propriétaire, `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` (ligne 5).**
- **D-9 Verrou périmé du même poste** (pid réutilisé, `workspace/lock.ts:130-141`) : aucune reprise confirmée possible. Lu seulement. **Sort : examinée par V2-4 (élément 6) : comportement voulu, épinglé par `tests/unit/workspace-lock.test.ts:82` ; une reprise confirmée pour un processus vivant du même poste serait une décision de sûreté, non prise.**
- **D-10 Réglages du poste illisibles** (`app/settings.ts:76-98`) : remplacés par les valeurs par défaut puis écrasés, sans copie ; échec d’écriture des réglages pendant `attach` (`backend-app.ts:422-453`). Lu seulement. **Sort : traité par V2-4 (élément 7 : copie `.illisible-…` des réglages, écriture des réglages pendant `attach`).**
- **D-11 Trace des assistants** : titre, échéance et responsable écrits par le modèle gardés dans `provider_runs.warnings` (`core/providers/assistants.ts:167-191`, `providers/service.ts:1055-1064`) ; le code le reconnaît comme « point ouvert » : décision de confidentialité. **Sort : décision au propriétaire, `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` (ligne 6).**
- **D-12 Divers lus, non rejoués** : mot de passe de sauvegarde non normalisé NFC (changerait la lecture des sauvegardes existantes : décision) ; sauvegardes automatiques avant migration jamais purgées ; `backup.cancel` « toujours permis » (grille) ; `publisher` du manifeste non rapproché du nom signé ; texte « Un enregistrement… » (`IN_PROGRESS`) mal adapté à un don ou un retour ; `readToken`/`tokenState` hébergement ; secrets en clair migrés par `revokeRisk` sans test d’existence ; relecture du modèle « mesuré » après un test long. **Sort : traités par V2-4 : le mot de passe de sauvegarde normalisé NFC (élément 8g, les deux formes ouvrent la même sauvegarde), le texte « Un enregistrement… » pour un don ou un retour (8a), le jeton d’hébergement quand le coffre est verrouillé (8b) ; restent Demandes : la purge des sauvegardes d’avant migration (fonction neuve), `backup.cancel` (grille), le `publisher` du manifeste et le modèle « mesuré » (fichiers hors liste).**

## Passes de recherche

Passe 1 (lecture du code, essais existants, grep des mots) : AUD-1 à AUD-12. Passe 2 (lecture indépendante par quatre lecteurs en lecture seule, constats revérifiés par moi : seuls ceux prouvés par un essai rouge sont corrigés) : AUD-3 à AUD-12. Une troisième passe sur les écrans (anglais, clés techniques, « Phase », « dérogation » à l’écran, apostrophe droite) n’a rien donné de neuf : « Phase » et apostrophes droites absents des textes d’écran du domaine ; « dérogation » n’apparaît qu’en commentaires. Une quatrième passe n’a pas été faite : **l’arrêt « deux passes de suite sans rien de neuf » n’est pas atteint**, par manque de temps ; les Demandes D-5 à D-12 sont des pistes non rejouées.

## Restitution

**Défauts corrigés** : AUD-1 à AUD-12 (voir le journal). **Demandes** : D-1 à D-12. Branche `claude/aud-5-plateforme`, poussée ; aucun contrat (`src/core/contracts/**`) modifié ; aucune migration.

**Résultats exacts** (conteneur Linux, Debian, `POS_E2E_SANDBOX_USER=ubuntu`) :
- `npm run typecheck` : 0 erreur à chaque commit.
- `npx vitest run` complet (tête avant les derniers ajustements d’essais) : 23 échecs, 15 428 réussis, 147 ignorés, 1 échec attendu sur 15 599. Échecs connus du conteneur : `documents-one` (4), `formats-pieces` (2 : intégration et unitaire), `formats-matrix` (1), `one-wasm-component` et `one-wasm-parity` (12). Quatre échecs venaient de mes changements de texte (essais existants qui attendaient « (s) » : `audit-lignes-poste` ×2, `recordings` unitaire ×1) ou de la migration des secrets (`connectors-valeurs-recues` T-5 e : correctif retiré, voir D-3). Ces fichiers relancés après correction : verts (`audit-lignes-poste`, `recordings`, `connectors-valeurs-recues`, `vault-migration`). **Le vitest complet n’a pas été relancé en entier après ces derniers ajustements.**
- `node scripts/run-e2e.mjs` complet : 560 réussis, 6 ignorés, 2 échecs : `documents-one` (échec connu du conteneur) et `extensions-host` (bac à sable) ; ce dernier attendait l’ancien texte « requête(s) … coupée(s) » : essai mis au rendu exact puis relancé seul : 2 réussis.
- Essais neufs de AUD-5 : tous verts avec leurs correctifs, rouges sans (sauf le retiré, D-3).

**Limites** : rien n’a été vu par une personne ; rien n’a été exécuté sous Windows (EPERM, EBUSY, DPAPI, NTFS non éprouvés, simulés par injection de pannes) ; aucun essai de focus (`f1b-signature-fichier`, `t6-inserer-colonne` : réussis dans ce passage). Les constats D-5 à D-12 sont lus dans le code, non rejoués. L’arrêt « deux passes de suite sans rien de neuf » n’est pas atteint.
