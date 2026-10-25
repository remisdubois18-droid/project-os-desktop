# Cadrage P8-SAUVEGARDE — Sauvegarde programmée : brancher ce qui est construit

- Session de cadrage en lecture seule, 2026-10-25. Seul fichier écrit : celui-ci. Aucun test lancé, aucun code modifié.
- Repères : **[D]** décision du propriétaire · **[V]** vérifié par lecture/commande git ici · **[H]** hypothèse · **[P]** proposition · **[O]** point ouvert.
- Branche SAV lue : `origin/claude/chantier-sav-sauvegarde-export` (tête `f0c6c1ee`, absente en local : récupérée par `git fetch origin <branche>`). Assemblage : `origin/claude/scr-integration` (`52d73120`).

## 1. Décisions du propriétaire citées

- **Plan v1** [D, validé] : « Optionnel, hors total : sauvegarde programmée (SAV-2 à SAV-6, parties libres déjà construites et relues, à brancher), 5 à 8 % » (`PLAN_V1_RECADREE_2026-10-25.md` l. 25).
- **REV-DE-1** [D, 2026-10-20] : « Sauvegarde programmée (Recommandé) » : dossier choisi une fois, rythme, mot de passe gardé dans le coffre du PC, bandeau si la dernière sauvegarde réussie date de plus de 7 jours, rien d'effacé « sauf si Marc choisit garder les 10 dernières ».
- **O-8, O-9, O-11** [D, 2026-10-25] sur la rotation : « Garder + message », « Les présentes », « Ne pas y toucher » (fiche SAV, § « Décisions du propriétaire sur la rotation » ; **pas encore dans `docs/DECISIONS.md`** [V : `git grep SAV docs/DECISIONS.md` vide], c'est la demande D-29).
- **RC-1** : « j'ai vu trop grand pour mon budget » → mission réduite au branchement, pas de reprise de la fiche complète.
- **RC-7** : « j'accède à mes projets depuis n'importe quel pc » → le réglage et le mot de passe sont propres à chaque PC (cohérent avec la conception SAV : jamais dans une sauvegarde ni la synchronisation).
- **RC-2 / RC-16** : plus de grille de droits détaillée → la tranche SAV-8 (boutons absents selon la grille) est **sans objet pour la v1** [C].

## 2. Existe déjà

| Fonction | Preuve [V] |
|---|---|
| Sauvegarde manuelle chiffrée, export chiffré ou en clair après avertissement (SAV-1, intégrée) | `contracts/api/backup.ts` l. 42 (`backup.create`), l. 76-85 (`backup.exportData`, `password` XOR `plain`) ; handlers `backup/index.ts` l. 305, 361 |
| Sauvegarde automatique avant migration, listée | `backup/index.ts` l. 276 (`beforeMigrate`), l. 408 (`backup.listAutomatic`) |
| Écran des sauvegardes (page existante à enrichir) | `renderer/features/backup/BackupPage.tsx` l. 20 (387 lignes) |
| Gabarit de minuteur interne (5 min, app tenue faiblement, `unref`) | `hosting/backup-schedule.ts` l. 21-41, branché `hosting/index.ts` l. 61 |
| Emplacement de bandeau de module (panneaux « Mon travail »/projets) | `renderer/features/registry.ts` l. 73, `features/types.ts` l. 165 |
| Écoute du changement d'espace | `app/backend-app.ts` l. 261 (`onWorkspaceChanged`) ; `opts.desktop` l. 275 |

## 3. Manque

Commande : `git grep -n -E "scheduleRunNow|backup\.freshness|schedule-store|synced-folder"` sur les 127 branches `origin/*` (hors SAV et assemblage) → **aucun résultat de code** ; `git grep -E "backup\.(freshness|schedule|checkDirectory)" origin/claude/scr-integration -- src tests` → vide.

Sur l'assemblage il manque donc **tout** : les 3 modules, le contrat `backup.schedule*`/`freshness`/`checkDirectory`, les gestionnaires, le minuteur, l'écran, le bandeau.

**Sur la branche SAV, ce qui est construit est du calcul pur, pas l'exécution** [V : `grep -c "createArchive|ctx\.|setInterval|journal|audit"` = 0 dans les trois fichiers] :
- `schedule-store.ts` (364 l.) : magasin `programmation.json` hors coffre, `ScheduleStore` (`get/set/update/remove/acknowledge`), clé du mot de passe `schedulePasswordKey`, `scheduleVaultState` (lit `vault.status`).
- `schedule.ts` (635 l.) : `nextSlot`/`lastSlot`/`isDue` (heure locale, rattrapage unique, tentatives espacées), `scheduledFileName`, `pruneScheduledFiles` (rotation sûre).
- `synced-folder.ts` (181 l.) : `detectSyncedFolder`, `suggestLocalAlternative`.
- `archive.ts` (+71) : `publishOnReservedName` (publication sans remplacement), option `publish` de `createArchive`.

**Reste à écrire** (jamais construit, [V] par l'absence ci-dessus) : (a) le passage qui lit le mot de passe au coffre, appelle `createArchive` avec `publishOnReservedName`, met à jour l'état selon la « règle d'écriture » de `schedule.ts` l. 14-20, lance la rotation ; (b) le minuteur + premier passage 2 min après ouverture ; (c) contrat et gestionnaires ; (d) carte de réglage dans `BackupPage.tsx` ; (e) bandeau 7 jours ; (f) échecs visibles ; (g) journal (libellés D-5).

## 4. Branches non intégrées pertinentes

| Branche | Apport | Commits |
|---|---|---|
| `claude/chantier-sav-sauvegarde-export` | seule porteuse du code programmé | code : `35f89436`/`dffaddf9`/`359d1a7f` (SAV-2/6), `075aff6e`/`a98b9a45` (SAV-3), `307482ba`…`bf9b55de` (SAV-5, 3 relectures + mutations) ; fiche `801ce5ec`, `f0c6c1ee` |
| `hosting/backup-schedule.ts` (déjà intégré, chantier O) | autre objet (sauvegarde du *point*), gabarit seulement | — |

**Fusion** [V] : `git merge-tree --write-tree origin/claude/scr-integration origin/claude/chantier-sav-sauvegarde-export` → arbre `f13d080b`, **aucun conflit**. Le diff final contre l'assemblage = **9 fichiers, +3283/−11** (3 modules, `archive.ts`, 4 fichiers d'essais, la fiche). La branche porte beaucoup d'historique ancien : [P] ne pas la fusionner, **récupérer les 9 fichiers** (`git checkout origin/<branche> -- <fichiers>`) pour ne pas importer d'historique ni de fiche écrasée.

Essais fournis (fiche : « 76 essais verts » pour la rotation) : `tests/integration/backup-schedule-{echeances,rotation,store}.test.ts`, `tests/unit/backup-dossier-synchronise.test.ts`. **Non rejoués ici** (lecture seule) [O].

## 5. Mission proposée (≤ 1500 caractères)

**P8-SAUVEGARDE-1 — Sauvegarde programmée branchée.** Reprendre depuis la branche SAV les 9 fichiers livrés (modules, `archive.ts`, essais, sans fusionner l'historique) et rejouer leurs essais. Puis écrire le minimum qui rend la fonction utilisable : (1) contrat additif `backup.scheduleGet/Set/Clear/RunNow`, `backup.freshness` ; (2) gestionnaires dans `backup/index.ts` : mot de passe au coffre (refus si coffre en clair), passage = `createArchive` + `publishOnReservedName`, état écrit selon la règle de `schedule.ts`, rotation `pruneScheduledFiles` si N choisi, jamais d'effacement hors fichiers prouvés ; (3) minuteur 5 min (application de bureau seulement, premier passage 2 min après ouverture, rattrapage unique) sur le gabarit de `hosting/backup-schedule.ts` ; (4) carte « Sauvegarde programmée » dans `BackupPage.tsx` (dossier, rythme, N, mot de passe, état, échec lisible, avertissement dossier synchronisé via `synced-folder.ts`) ; (5) bandeau « dernière sauvegarde > 7 jours » en panneau de module. Hors mission : « à la fermeture » (SAV-7), grille (SAV-8), SAV-1b, SAV-10, écran d'accueil (D-2). **Preuve exigée** : essais d'intégration (horloge injectée : 3 échéances manquées → 1 sauvegarde ; archive relisible avec le mot de passe ; mot de passe absent de `programmation.json`, du journal et des réponses ; dossier retiré → état « échec » puis réussite au retour ; rotation N=2 n'efface ni manuelle ni étrangère) + 1 parcours bureau réellement joué (réglage → passage forcé → bandeau). Une relecture, suite complète une fois.

## 6. Fichiers à attribuer

**Attribués (zone propre)** : `backup/schedule.ts`, `schedule-store.ts`, `synced-folder.ts` (nouveaux), `backup/archive.ts` (déjà SAV : ligne `UC03.sauvegarde`/CH-110), les 4 essais ci-dessus, nouveaux essais `tests/integration/backup-schedule-run*.test.ts`, `tests/e2e/sauvegarde-programmee.spec.ts`, `docs/chantiers/SAV-sauvegarde-export.md`.

**Partagés à risque** (modifiés « par passage ») :

| Fichier | Responsable au registre | État du responsable |
|---|---|---|
| `backup/index.ts` | SAV par passage avec SEC (hors `backup.audit*`) ; DATA nommée sur `UC03.sauvegarde` | SAV en pause ; SEC en pause/bloquée ; DATA actif mais branche `codex/corrections-access` absente [V registre l. 84] |
| `core/contracts/api/backup.ts` | idem (SEC pour `audit*`) ; journal des contrats à la coordination | idem |
| `renderer/features/backup/BackupPage.tsx` | U (CH-48) → transfert à SAV prévu au moment B, **non fait** (ligne `UC03.boutons-absents` « prévu ») | U actif |
| `renderer/features/registry.ts`/`index` des features (bandeau) | COORD | actif |
| `core/journal/action-labels.ts` (libellés) | COORD (D-5) | actif |
| `docs/DECISIONS.md` (D-29), `REGISTRE_RESPONSABILITES.md` (ligne `UC03.sauvegarde-programmee` « prévu » → à mettre à jour) | COORD | actif |

Les deux fichiers `index.ts`/`backup.ts` sont la seule vraie zone de collision : la procédure CTRL-5 exige l'inscription du passage **avant** de lancer.

## 7. Décisions requises

| # | Question | Recommandation | Bloquant |
|---|---|---|---|
| 1 | Lancer ce chantier optionnel (5-8 %, hors total) maintenant ou après les points 1 à 4b du plan ? | Après les points 1 à 4b ; le garder en dernier ou le reporter si le quota manque | **Oui** (lancement) |
| 2 | Droits : garder `backup.schedule*` en `admin` (le défaut actuel de `backup.create`) puisque la grille est écartée ? | Oui, aucune ligne de grille ; rien à montrer/cacher en plus | Non |
| 3 | Refuser la programmation si le coffre est « en clair sous risque accepté » (choix de SAV, pas imposé par CH-87) ? | Oui, avec message de marche à suivre | Non |
| 4 | « À la fermeture » (SAV-7, exige le crochet D-4 dans `main.ts`/`backend-app.ts`) | Hors v1 : quotidien et hebdomadaire seulement | Non |
| 5 | Rythme par défaut : vendredi 12:00 ? | Oui | Non |
| 6 | Reporter O-8/O-9/O-11 dans `DECISIONS.md` (D-29) | Fait par la coordination avant le lancement | Non (documentaire) |
| 7 | Transfert de `BackupPage.tsx` de U à SAV (ou « passage » annoncé) | Passage annoncé, sans transfert complet | **Oui** (inscription CTRL-5) |

`peut_demarrer_sans_decision` : **non** (décisions 1 et 7).

## 8. Dépendances, estimation, risques

- **Dépendances** : aucune obligatoire sur d'autres chantiers du plan v1 ; pas besoin de SAV-7/D-4, de la grille, ni de SD. Souhaitable : intégrer d'abord les chantiers qui touchent `BackupPage.tsx`/`registry.ts` s'il y en a (aucun repéré dans le plan v1). SAV-1 est déjà intégrée [V].
- **Estimation [H]** : récupération + rejeu des essais ≈ 0,5 h ; contrat + gestionnaires + passage ≈ 500-800 lignes ; écran + bandeau ≈ 300-450 lignes ; essais ≈ 400-600 lignes ; **≈ 1 300-1 900 lignes, 6 à 10 h d'agent** (fourchette basée sur les 1 400 lignes de code déjà livrées pour les parties libres, hypothèse de ratio). Coût quota : le plan dit 5-8 %, cohérent [H].
- **Risques** :
  - La fiche dit « livrées, relues » : j'ai constaté que ce sont des briques pures ; la partie qui touche coffre, archive et journal n'a jamais tourné ensemble (**risque d'intégration réel**).
  - Essais non rejoués par moi ; compilation contre l'assemblage non vérifiée (les imports `util/files`, `util/paths`, `bounded-file`, `archive-paths` existent-ils tous à l'identique ? à contrôler en premier) [O].
  - **Dépend de Windows, non qualifiable ici** : recette O-10 (fichier en lecture seule `0o444`, FAT32/exFAT sans liens, `.efface-*`), renommage sur réservation (`MoveFileExW`), antivirus, OneDrive qui téléverse la réservation vide, partages SMB, trousseau Windows et déverrouillage du coffre à chaque démarrage. À marquer « non vérifié sous Windows » dans le compte rendu de la mission.
  - Coffre applicatif verrouillé au démarrage → rien n'est sauvegardé tant qu'il n'est pas déverrouillé : à dire à l'écran.
  - Aucune récupération du mot de passe (REV-DE-3 c).

## 9. Auto-critique

- **Fidélité aux RC** : citations reprises mot pour mot du plan et de REV-DE-1 ; RC-2/16 invoquées seulement pour écarter SAV-8, présenté comme lecture [C], pas comme décision.
- **« Manque » réellement absent** : j'ai d'abord pris la formule du brief (« parties construites ») pour de l'exécution ; la vérification a corrigé : les modules ne contiennent ni appel d'archive ni minuteur ni journal. Recherche faite sur toutes les branches `origin/*` : seule la branche SAV contient du code. La fiche annonce `backup.pruned` et les actions de journal « non branchées » : cohérent.
- **Fichiers complets** : j'ai ajouté `registry.ts` et `action-labels.ts`, oubliés dans la première liste ; l'e2e peut demander une adaptation de `tests/e2e/*` d'autres responsables (non vérifié) [O].
- **Limites** : estimations en lignes/heures = hypothèses ; essais non exécutés ; tête de l'assemblage lue sans lancer de build ; l'état exact de DATA (branche absente) vient du registre, non vérifié ailleurs.
- **Écart à signaler** : la fusion « propre » ne dit rien de la compilation ; d'où la consigne de récupérer les 9 fichiers et de rejouer typecheck + essais avant tout nouveau code.
