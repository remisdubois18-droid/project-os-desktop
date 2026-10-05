# Vérification ciblée de levée : chantier K, relance LIV-20261004-0730-K (règles de nom : MC50-C-1, C-2, C-3, CO-3, relecteur C)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.
- Date : 2026-10-04, de 08:50Z à 09:10Z environ.
- Têtes vérifiées : K `81b6e86` (corrections MC50, 07:32:04Z) et `4446d78` (compte rendu, 07:56:10Z), avec la coordination `bf4eba1` (moitiés isolées de paires UTF-16, 07:50:49Z), sur la fusion d'essai `5d426c0` (K `4446d78` + `coord-k21` `3c7262b`). Fichiers lus : `src/backend/modules/sync/station.ts`, `src/backend/content-store/store.ts` (`displayName`, refus des dossiers propres au poste, borne en octets), `src/core/contracts/capture.ts` (`withoutInvisibleChars`, `isSafeFileRefName`), `src/core/domain/archive-paths.ts` (`portableFileName`), `src/backend/workspace/layout.ts`, les deux fichiers de test de K, fiche `docs/chantiers/K-collaboration.md` (K-21, journal 07:26Z et 07:56Z), `docs/CONTRACTS.md` §9 point 9.
- Périmètre : règles de nom appliquées par K. Sécurité du magasin (MC50-K-1 à K-6, BR-1) : autre relecteur.
- Méthode : worktree jetable `$SP/rv51-c` (détaché sur `5d426c0`), `HOME`/`XDG_*` vers `$SP/gen/mc51/home-c2`, `TMPDIR=$SP/gen/mc51/tmp`, `npm_config_cache=$SP/gen/mc36/npm-cache`. Essais dans un fichier de test non versionné du worktree ; copie intégrale (sorties et sources) dans `$SP/gen/mc51/essais-c.txt`. Dépôt principal non modifié (`git status --short` vide).

## Commandes et résultats exacts

| N° | Commande | Résultat |
|---|---|---|
| T1 | `npx vitest run --no-cache tests/integration/sync*.test.ts tests/unit/contrat-c5.test.ts` | **18 fichiers, 257 tests réussis, 0 échec** (08:53:44Z, 50 s) |
| T2 | `npx vitest run --no-cache tests/unit/archive-paths.test.ts tests/unit/contrat-c5.test.ts` (lot `bf4eba1`) | 2 fichiers, 23 tests réussis |
| T3 | `node scripts/build.mjs` puis `node scripts/run-e2e.mjs tests/e2e/sync-move-leave.spec.ts` (dossier temporaire par défaut : le chemin du socket sous `$SP` est trop long, constaté en MC50) | build exit 0 ; **1 réussi** (12,2 s) |
| E1a | Balayage de tous les points de code : `resolvedFilesSegment(narrow(c)) !== resolvedFilesSegment(c)` (`narrow` copiée de `station.ts`) | **0** : ce que le retrait étroit confond, le magasin le confond aussi |
| E1b, E1d | Points de code non ASCII dont l'image étroite est faite de lettres ASCII ; variantes par lettre de `recordings` | 11 (`ß`, `ı`, `ſ`, U+212A, ligatures U+FB00 à U+FB06) ; pour `recordings` seuls `ı` (pour `i`) et `ſ` (pour `s`) s'ajoutent à la casse : **2304 noms retirés**, tous de nom résolu `recordings` (donc refusés par le magasin) |
| E1e | `materialize` réel (déclaration `recordings`) sur 66 de ces noms (dont `Recordings`, `RECORDINGS`, `recordingſ`, `recordıngs`, 60 tirés au hasard) | **0 accepté**, rien écrit dans `files/` |
| E1f | Face à face `materialize` / retrait étroit | Les cinq noms de la relance : refusés par le magasin, **gardés** par le retrait ; `Recordings`, `recordingſ`, `recordıngs` : refusés et **retirés** ; `RECORDİNGS` : accepté et gardé ; `recordings.`, `recordings `, `rec` U+200C `ordings`, `recordings` U+200B, `RECORD~1` : refusés et gardés |
| E1g | `removeStationData` avec une déclaration **NFD** `enregistrés` | Retirés : formes NFC, NFD, majuscules (4) ; gardé : `Enregistrés` U+FE0F |
| E2 | Parcours du produit : `recordings.importAudio` (le module écrit `files/recordings/<réunion>/`), 12 dossiers de l'utilisateur, `backup.create`, `openPointWorkspace`, puis `sync.register` et **`sync.join`** d'un second poste ; au point, avant la jonction, `recordings`, `Recordıngs` et `ｒｅｃｏｒｄｉｎｇｓ-point` posés directement | 1er passage : la sauvegarde refuse `RECORDINGS/compte-rendu.txt` et `Recordings/compte-rendu.txt` (règle de casse de `listManagedFiles`, essai corrigé). 2e passage : état initial du point = les 8 gardés attendus ; `recordings` (module), `Recordings`, `RECORDINGS`, `recordingſ`, `recordıngs` absents. Poste qui rejoint : mêmes 8 + `ｒｅｃｏｒｄｉｎｇｓ-point`, contenus lisibles ; `recordings` et `Recordıngs` du point absents. Origine intacte |
| E3a | `displayName` et `stage` réels | `rapport` U+FE0F `.txt` → `rapport.txt` ; `coo` U+00AD `pération.pdf` → `coopération.pdf` (aussi par `stage`) ; `❤️.png`, `😀️.png`, `漢︀字.txt`, `ᠠ᠋.txt` inchangés ; `a\ud800b.txt` → `ab.txt` ; `con` U+00AD `.txt` → `con_.txt` ; jointures retirées (`👨👩👧.jpg`, choix MC49-C-11) |
| E3b | 300 000 noms aléatoires (graine 20261004 ; lettres, combinants, ignorables, sélecteurs, emoji, idéogrammes, mongol, substituts isolés, contrôles, sens d'écriture, blancs, interdits de Windows, points ; 10 % de 240 à 320 caractères) | `isSafeFileRefName(displayName(n))` faux : **0** ; longueur hors 1..255 : 0 ; `fileRefSchema` refusé : 0 ; non idempotent : 0 ; moitié isolée : 0 ; `fichier` alors qu'une lettre ou un chiffre restait : 0 |
| E3c | `portableFileName` seule, 100 000 noms, bornes 1 à 12 | moitiés isolées : 0 ; longueur au-delà de la borne : 0 |
| M | `python3 essais-c-mut.py` (8 mutations, 08:57:21Z → 08:58:09Z) | 6 détectées sur 8 (voir « Mutations ») ; `git status` des fichiers suivis vide après restauration |

## Points de la relance

| Point | État | Preuve |
|---|---|---|
| 1. MC50-C-1 : retrait étroit dans `removeStationData` | **fait** | [V] `station.ts:140-148` : `narrow = name.normalize('NFC').toUpperCase().toLowerCase()`, appliquée à la déclaration et au nom présent ; import de `resolvedFilesSegment` retiré. Conforme au choix R-42 et à `CONTRACTS.md` §9 point 9. [V] E2, parcours réel (état initial du point **et** poste qui rejoint) : `ｒｅｃｏｒｄｉｎｇｓ`, `ℝecordings`, `rec` U+00AD `ordings`, `recordings` U+FE0F, ` recordings` gardés ; `Recordings`, `recordingſ`, `recordıngs` (et `RECORDINGS`) retirés ; le dossier réellement écrit par le module (`files/recordings/<réunion>/`) retiré. [V] Asymétrie voulue tenue : le magasin refuse toujours largement (`store.ts:241` et `:364` inchangés par `81b6e86`) ; E1f : les cinq noms gardés sont refusés par `materialize`. [V] Aucun nom à la fois accepté par `materialize` et retiré : E1a (0 point de code), E1d (2304/2304), E1e (0/66). [V] Aucun dossier propre au poste réel oublié sous Windows (casse : `RECORDINGS`, `ı`, `ſ` retirés) ni sous macOS NFD (`recordings` est ASCII ; déclaration NFD : E1g). Seul reste un cas HFS+ hypothétique, conséquence voulue du choix (MC51-C-2) |
| 2a. MC50-C-2 : test d'une déclaration non ASCII | **en partie** | [V] `sync-historique-poste.test.ts:209-217` : déclaration `enregistrés`, forme NFD, majuscules et pleine chasse ; détecte M4 (sans NFC). [V] Mais la déclaration est en minuscules NFC : son repli n'est pas vu ; M1 (magasin) et M2 (`station.ts`) toujours **non détectées** ; aucun test du magasin avec une déclaration non ASCII. Équivalentes pour toute déclaration en minuscules NFC, dont la seule réelle (`recordings`). MC51-C-1 |
| 2b. MC50-C-3 : segment de 255 octets accepté et écrit | **fait** | [V] `sync-magasin-espace.test.ts:607-611` (`é` × 127 + `a`, 255 octets, écrit et relu). [V] M3 (`> 254`) **détectée** |
| 3. MC50-CO-3 : `displayName` par `withoutInvisibleChars` | **fait** | [V] `store.ts:91-94` : `portableFileName(withoutInvisibleChars(name), 'fichier', 255)`, l'ancienne liste `INVISIBLE_OR_CONTROL` supprimée (seule source de la règle : le contrat). [V] E3a : les deux noms de la relance ne deviennent plus `fichier` (aussi par `stage`). [V] E3b : 300 000 noms aléatoires, toujours sûrs, bornés, conformes à `fileRefSchema`, idempotents, jamais de moitié isolée. [V] `bf4eba1` vérifié dans l'ensemble : `withoutInvisibleChars` retire les moitiés isolées, `portableFileName` ne coupe jamais une paire (E3c) ; T2 réussi. Test de K : `sync-magasin-espace.test.ts:612-617` ; M8 détectée |
| 4. Fiche : K-21 plus « en attente » | **fait** | [V] `K-collaboration.md:430-431` : « Statut : **répondue** (LIV-20261004-0520-K, moment C MC48 : option (a) … conditionné aux relances MC49 et MC50) ». Seule autre question « en attente » de la fiche : K-15 (sans rapport) |
| 5. Régressions | **aucune** | [V] T1 : 257/257 (18 fichiers ; 249 en MC50, les nouveaux tests de K et de la coordination compris). [V] T3 : `sync-move-leave.spec.ts` 1/1. [V] T2 : 23/23 |
| 6. Mutations ciblées | **6 détectées sur 8** | Voir « Mutations » ; les deux non détectées sont équivalentes pour la déclaration réelle |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| MC51-C-1 | mineur (test) | MC50-C-2 fait à la lettre mais pas dans son but : la déclaration non ASCII testée (`enregistrés`) est déjà en minuscules NFC, son propre repli n'est donc pas vu. [V] M1 (`store.ts:241`, `d.toLowerCase()`) et M2 (`station.ts:141`, `d.toLowerCase()`) restent non détectées (15/15 et 8/8 réussis), comme en MC50. Aucun test du magasin avec une déclaration non ASCII. Sans effet aujourd'hui : seule déclaration réelle `recordings` | Déclarer `ENREGISTRÉS` (majuscules et NFD) dans les deux tests : le dossier `enregistrés` retiré de la copie, `materialize('files/enregistrés/x')` refusé |
| MC51-C-2 | information [H] (limite du choix R-42, pas une régression) | Sans retrait d'ignorables, un dossier de l'utilisateur dont le nom ne diffère de `recordings` que par un ignorable de HFS+ (U+200C à U+200F, U+202A à U+202E, U+206A à U+206F, U+FEFF) est gardé (E1f : `rec` U+200C `ordings` gardé). [H] Sur un volume HFS+ (macOS ancien, disque externe), ou dans un dossier ext4 insensible à la casse d'un noyau Linux ancien, l'écriture du module dans `files/recordings` aboutirait dans ce dossier : ses enregistrements partiraient alors dans l'état initial du point et chez les postes qui rejoignent. Il faut que l'utilisateur ait créé ce nom avec un caractère invisible ; le magasin refuse de le créer. Comportement identique avant `475269f` (`toLowerCase`). Non reproductible sous ext4 sensible à la casse | Décision de la coordination : écrire cette limite au contrat (§9 point 9), ou retirer les seuls ignorables de HFS+ dans `narrow` (option (a) de MC50-C-1). La sauvegarde ne les arrête pas : [V] `isSafeArchivePath` (`archive-paths.ts:43-47`) ne refuse que U+0000 à U+001F et `:*?"<>|` |
| MC51-C-3 | information (reprise de MC50) | Le retrait reste sans message. [V] `authority.ts:772` et `sync/index.ts:335` ignorent `removed.fileDirs`. Sur une origine Linux, un dossier `Recordings` créé par l'utilisateur (nom plausible) est donc retiré du point et des postes qui rejoignent sans qu'il le sache (E2). Le retrait est voulu (même dossier sous Windows et macOS) | [P] Nommer les dossiers retirés dans le compte rendu de l'état initial et de la jonction |
| MC51-C-4 | information (test) | [V] `sync-historique-poste.test.ts:198-217` crée dans un même dossier des noms confondus par APFS et NTFS (`Recordings`, `recordingſ`, `recordıngs` ; `Enregistrés`, sa forme NFD, `ENREGISTRÉS`). Le test ne passe donc que sur un système de fichiers sensible à la casse et à la normalisation (Linux, seul employé aujourd'hui) | [P] Sauter ces cas après une sonde (création de `a` puis `A`) quand le système de fichiers les confond |
| MC51-C-5 | information (hors périmètre : sauvegarde) | [V] E2, 1er passage : la règle de casse de `listManagedFiles` (`archive.ts:178`, `toLowerCase` du chemin entier) refuse `RECORDINGS/x` à côté de `Recordings/x`. Elle laisse pourtant passer `recordings/x` à côté de `recordingſ/x`, ou une forme NFC à côté de sa forme NFD, que macOS ou Windows confondraient à la restauration | Au responsable de la sauvegarde, si la coordination le juge utile : même repli que `narrow` (NFC, majuscules puis minuscules) |

## Mutations

Script `essais-c-mut.py` (source dans `essais-c.txt`). Une mutation n'est appliquée que si son motif est trouvé exactement une fois. Elle est détectée si au moins un test échoue (rapport JSON de vitest). Chaque fichier est restauré par `git checkout -- <fichier>`. M1 à M3 rejouent les mutations de la revue MC50 (M2 adaptée au nouveau code). M4 à M8 visent la comparaison étroite et `displayName`.

| N° | Mutation | Tests lancés | Résultat |
|---|---|---|---|
| M1 | `store.ts:241` : déclarations repliées par `d.toLowerCase()` au lieu de `resolvedFilesSegment` | `sync-magasin-espace` | **non détectée** (15/15) ; équivalente pour `recordings` (MC51-C-1) |
| M2 | `station.ts:141` : `wanted` par `d.toLowerCase()` au lieu de `narrow` | `sync-historique-poste` | **non détectée** (8/8) ; équivalente pour `recordings` et `enregistrés` (MC51-C-1) |
| M3 | `store.ts:360` : `Buffer.byteLength(seg, 'utf8') > 254` | `sync-magasin-espace` | **détectée** (segment de 255 octets refusé) |
| M4 | `narrow` sans `normalize('NFC')` | `sync-historique-poste` | **détectée** (forme NFD non retirée) |
| M5 | `narrow` par `normalize('NFC').toLowerCase()` (sans les majuscules) | `sync-historique-poste` | **détectée** (`recordingſ`, `recordıngs` non retirés) |
| M6 | `narrow` par NFKC au lieu de NFC | `sync-historique-poste` | **détectée** (pleine chasse et `ℝ` retirés) |
| M7 | `narrow` avec retrait des ignorables | `sync-historique-poste` | **détectée** (`recordings` U+FE0F et U+00AD retirés) |
| M8 | `displayName` : ancienne liste de K au lieu de `withoutInvisibleChars` | `sync-magasin-espace` | **détectée** (`fichier` au lieu de `rapport.txt`) |

## Vérité du compte rendu (partie noms)

- [V] Heures du journal : accusé titré 07:26Z, commit `ea0177d` à 07:26:08Z ; compte rendu titré 07:56Z, commit `4446d78` à 07:56:10Z. Conformes. Tests annoncés à 07:31Z et 07:43Z, avant les commits `81b6e86` (07:32:04Z) et `583321f` (07:43:20Z) ; `verify` de 07:45:49Z à 07:55:59Z, avant le compte rendu.
- [V] « `sync-magasin-espace` (15 tests) et `sync-historique-poste` (8 tests) » : 15 et 8 relevés dans les rapports JSON des mutations.
- [V] MC50-C-1, C-2, C-3, CO-3, K-21 : les faits annoncés sont exacts (code et tests cités, E1 à E3). Les mutations de K pour ces points (retrait large rétabli, sans NFC, limite 254, liste propre) coïncident avec M4, M3 et M8, toutes détectées ici.
- Nuance (information) : « gardés dans l'état initial » désigne un test qui appelle `removeStationData` sur une copie restaurée, sans passer par `openPointWorkspace` ni `sync.join`. E2 vérifie le parcours réel, avec le même résultat.
- Non vérifié ici (hors périmètre) : mutations 21/21 de K, `npm run verify`, `check-overlaps`, points de sécurité.

## Verdict : levée sous réserves

MC50-C-1 est fait et efficace sur le parcours réel du produit (état initial du point, poste qui rejoint) :

- les cinq dossiers de l'utilisateur de la relance sont gardés ;
- `Recordings`, `recordingſ`, `recordıngs` et le dossier réellement écrit par le module sont retirés ;
- l'asymétrie « refuser large, retirer étroit » est tenue. Aucun nom n'est à la fois accepté par `materialize` et retiré (balayage complet des points de code, 2304 noms retirés tous refusés).

Je n'ai trouvé aucun oubli de dossier propre au poste sous Windows ou macOS APFS. MC50-C-3, CO-3 (300 000 noms aléatoires sans défaut) et la fiche (K-21) sont faits. Les tests `sync*` et `contrat-c5` passent (257/257), ainsi que l'e2e `sync-move-leave`. 6 mutations sur 8 sont détectées.

Aucun constat bloquant. Réserves :

- MC51-C-1 (mineur, test) : MC50-C-2 n'est fait qu'en partie. Le repli de la déclaration n'est pas testé (M1 et M2 non détectées), sans effet pour la déclaration réelle.
- MC51-C-2 (information) : limite HFS+ hypothétique, conséquence du choix R-42, à écrire ou à trancher par la coordination.

## Suites données par la coordination (2026-10-04)

- Intégré dans l'assemblage `633000b` : K `4446d78` (fusion `8c92272`), puis la branche de la coordination `coord-k21` (`bf4eba1`, `e291f0d`, `3c7262b` ; fusion `23e7f8a`), arbre identique à l'essai `5d426c0` ; puis `633000b` (coordination : commentaires, contrat de `FilesPort` et deux assertions de test seulement, suites MC51-BR et MC51-CO, après les revues) ; `npm run verify` de 09:15Z à 09:25Z sur `633000b` : 2709 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0. **`ModuleContext.files` est branché** ; aucun module ne l'appelle encore.
- Levés : MC50-C-1 (parcours réel jusqu'au poste qui rejoint ; aucun nom à la fois accepté par `materialize` et retiré), MC50-C-3, MC50-CO-3 (`displayName` par `withoutInvisibleChars`, 300 000 noms sans défaut) ; fiche de K à jour.
- MC51-C-1 (test d'une déclaration en majuscules et NFD) : relancé à K (LIV-20261004-0930-K). **MC51-C-2, choix R-42** : limite écrite au contrat dans ce moment (HFS+ ignore certains caractères invisibles ; l'utilisateur devrait avoir créé lui-même un tel dossier ; APFS, NTFS, ext4 non concernés). MC51-C-3, C-4 : informations acceptées. MC51-C-5 (règle de casse de `listManagedFiles`, sauvegarde) : point ouvert, examiné par la coordination avec MC51-K-10.
