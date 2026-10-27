# Lecteur OneNote sous Windows : conception et essai de faisabilité (CONC-ONE-WIN, lot W3a)

- **Chantier** : `CONC-ONE-WIN`, branche `claude/conc-one-win`, tête vérifiée au démarrage : **`11839fb60168c95d4b3b5037ebee85baa79ccfe6`** (`git rev-parse HEAD`, « Décision D-54 (Windows), fiche CONC-ONE-WIN et registre »).
- **Décision servie** : D-54 (le propriétaire veut OneNote sous Windows). Lot W3a de `docs/conception/PLAN_WINDOWS_2026-10-27.md` §3.
- **Nature** : conception et essai exécuté dans le conteneur Linux. **Aucun fichier du produit, aucun essai, aucun workflow, aucune dépendance du dépôt n'a été modifié.** Tout l'essai est dans le répertoire temporaire de la session ; les commandes et les sorties sont citées ci-dessous (annexe A) et les deux fichiers de code écrits pour l'essai sont reproduits (annexe B).
- **UC** : UC-23, UC-25. Aucun UC n'est clos par ce document.
- **Légende** : **[lu]** relevé dans un fichier ou un document ; **[déduit]** conclusion tirée de lectures ou de résultats ; **[proposé]** proposition de ce document ; **[V]** vérifié par une exécution de cette session (commande citée) ; **[ouvert]** ni les sources ni l'essai ne tranchent ; **[H]** estimation chiffrée.
- **Ce que ce document ne fait pas** : il ne décide rien (sécurité, périmètre, coût). Il n'a rien exécuté sous Windows : tout ce qui concerne l'option A reste **non testé**.

---

## 0. Résumé

1. **Option C (WebAssembly) : faisable techniquement, et plus petite que prévu** [V]. Le parseur `onenote_parser` épinglé compile en `wasm32` avec la chaîne Rust 1.90.0 déjà épinglée, hors ligne, depuis les sources et le `Cargo.lock` du dépôt (22 à 31 s). Sous la forme « bibliothèque `wasm32-unknown-unknown` », le module (**700 868 octets**) a **zéro import** : il ne peut appeler ni fichier, ni réseau, ni horloge, ni processus, parce que le module ne déclare aucune fonction hôte [V]. Il lit les **sept fichiers fictifs** et rend, pour chacun, exactement le résultat attendu du dépôt (7/7) [V].
2. **Trois obstacles réels, tous mesurés** :
   - **(a) Le code actuel ne tourne pas tel quel en wasm** : `limits::install()` répond « indisponible » hors Linux et Windows ; le module compilé sans changement refuse toute lecture (`LIMITS_UNAVAILABLE`) [V]. Il faut modifier `scripts/one/src/` (code du produit) : cette mission ne le fait pas.
   - **(b) Le parseur ne se comporte pas pareil en 32 bits** [V] : sur 2 000 fichiers fictifs corrompus, **15 (0,75 %)** sont refusés par le binaire natif x86-64 (`UnexpectedEof`) alors que le module wasm les accepte ou les classe autrement. La **cause est la largeur de pointeur 32 bits, pas WebAssembly** : le même parseur compilé en x86 32 bits natif donne le même résultat que le wasm sur les quatre fichiers reproduits. Le wasm est ici **plus permissif** que la référence qualifiée ; il faut un correctif du parseur (conversions vérifiées) ou une acceptation écrite.
   - **(c) L'hôte Node de la session plante** [V] : avec le modèle WASI (`fd_read` sur stdin), Node 22.22.0 est tué par un SIGSEGV (code 139) dès **8 Mio** d'entrée (4 Mio passent). Le modèle « zéro import », où l'hôte écrit les octets dans la mémoire du module, lit 16 Mio sans incident [V]. Conclusion de conception : **ne pas utiliser WASI** ; ne pas prétendre que le Node d'Electron 44.7.0 se comporte pareil (**[ouvert]**, non essayé).
3. **Limites du confinement C** : WebAssembly n'est pas une frontière du système d'exploitation. Le module n'a aucune autorité ambiante ; il ne s'échappe que par un défaut du moteur V8. La mémoire (512 Mio) se plafonne **dans le module** [V] ; le temps se plafonne par l'hôte (arrêt d'un Worker pendant une boucle infinie : 1 008 ms [V]).
4. **Option A (AppContainer + Job Object)** : non testable ici. Les noms d'API et de fonctionnalités `windows-sys` 0.61.2 nécessaires **se compilent** pour `x86_64-pc-windows-msvc` (`cargo check`) [V, compilation seulement]. Aucun comportement n'a été observé.
5. **Recommandation chiffrée [proposé]** : **C d'abord, puis A seulement si le propriétaire veut une frontière du système d'exploitation** (ou si UC-38/X4 exige de toute façon le lanceur Windows). Coût [H] de C complet : 20 à 40 $ ; A ensuite : 20 à 40 $ de plus (partagé avec X4). Les valeurs ne remplacent pas les 25 à 60 $ du plan avant accord ; elles les révisent (§5).
6. **Décisions de sécurité à écrire (le propriétaire décide)** : que devient 11A si C s'applique à Windows (§4.1).

---

## 1. Ce qui a été lu

- **[lu]** Fiche `docs/chantiers/CONC-ONE-WIN.md` et `docs/conception/PLAN_WINDOWS_2026-10-27.md` en entier (§1.4, §3 lot W3, §5).
- **[lu]** `docs/formats/LECTEUR_ONE.md`, `docs/formats/COMPOSANTS_FACULTATIFS.md` en entier ; `scripts/one/Cargo.toml`, `README.md`, `windows-toolchain.json`, `src/main.rs`, `src/limits.rs`, `build.mjs` en entier ; `src/backend/modules/documents/one.ts` et `src/core/documents/one.ts` par les passages utiles (lignes 69-130, 180-215 et 90-178) ; `src/backend/util/one-isolation.ts` par son interface (lignes 1-60, signatures) ; le workflow `qualification-one-windows.yml` en entier ; `docs/conception/EXTENSIONS_CODE.md` lignes 60-90 et 170-180 ; `scripts/check-package.mjs:200-225`, `scripts/one-manifest-pins.mjs:70-100`, `electron-builder.yml` (sections `extraResources` et `win`), `tests/unit/formats-matrix.test.ts:78-100`.
- **[lu]** La décision 11A figure dans `docs/DECISIONS.md:111` et `docs/coordination/reponses/REP-20261015-R-53.md` (« 1B, 2B, 3B, 4C, 5C, 6A+B, 7A, 8C, 9A, 10A, 11A, 12B »). Je n'ai **pas** relu le libellé exact de la question 11 dans `coordination/REGISTRE_DECISIONS.md` : sa formulation précise est **[ouvert]** ; ce que je cite de 11A vient de `COMPOSANTS_FACULTATIFS.md` et de `LECTEUR_ONE.md`.
- **Non lu** : `src/backend/util/external-process.ts` (lanceur commun) autrement que par ses appelants ; `scripts/one/qualify-windows.mjs` et `prepare-windows.ps1` (je m'appuie sur le plan et le workflow) ; les tests `tests/unit/one-*.test.ts` ; le détail du parseur amont au-delà des endroits cités.
- **Contrôle des chevauchements (CTRL-5)** [lu/V] : `git branch -a` ne montre que `claude/scr-integration` et cette branche (locale et distante). Le registre inscrit la ligne `CONC-ONE-WIN` (actif) et, pour ONE, `FMT.one-composant` (intégré, branche `codex/qualification-one-windows`) et `TECH.one-confinement` (intégré, Bubblewrap). Aucun autre chantier Windows concurrent n'est visible dans le registre lu (recherche des mots « lanceur », « windows », « ONE » seulement, **pas** lecture complète des 570+ lignes).

---

## 2. Option C : lecteur compilé en WebAssembly (essai exécuté)

### 2.1 Ce qui existait et ce qui a été constaté

- **[lu]** Le composant est un binaire Rust (`project-os-one`) qui lit une section sur stdin, appelle `Parser::new_with_fs(DenyFs).parse_section_buffer(...)` (`scripts/one/src/main.rs`, fonction `read_section`), et sort un JSON `project-os-one/1`. `native-fs` est désactivé dans `Cargo.toml` (`default-features = false`) ; les neuf méthodes `FileSystem` sont refusées.
- **[V]** Les dépendances de la version épinglée compilent en `wasm32` sans modification : `bytes`, `encoding_rs`, `time`, `uuid`, `lru`, `typed-path`, `serde_json`, `thiserror`, etc. (liste de compilation §A.3). `wasm-bindgen` et `js-sys` sont vendorisés mais **ne sont pas compilés** (aucune fonctionnalité `js`). Aucun `std::fs` n'est appelé hors de `DenyFs`.
- **[V]** Premier constat : compilé tel quel pour `wasm32-wasip1`, le module répond `{"error":{"code":"LIMITS_UNAVAILABLE"}...}` pour `--capabilities` comme pour `--read-section` (§A.4) : la branche `#[cfg(not(any(target_os = "linux", windows)))]` de `limits.rs` retourne `Err`. Le linker a même supprimé `fd_read` (import absent) puisque le code après l'échec est inatteignable.

### 2.2 Deux formes essayées

| | Forme 1 : commande WASI (`wasm32-wasip1`) | Forme 2 : bibliothèque (`wasm32-unknown-unknown`, `cdylib`) |
|---|---|---|
| Modifications nécessaires dans l'essai | `limits.rs` : une branche `target_family = "wasm"` qui répond « installé » (annexe B.1) | idem + un `lib.rs` dérivé de `main.rs` avec trois exports (annexe B.2) |
| Taille du module | 750 915 o | **700 868 o** |
| Imports du module [V] | `args_get`, `args_sizes_get`, `fd_read`, `fd_write`, `random_get`, `environ_get`, `environ_sizes_get`, `proc_exit` | **aucun** (`[]`) |
| Exports [V] | `memory`, `_start`, `__main_void` | `memory`, `po_alloc`, `po_read_section`, `po_out_ptr`, `__data_end`, `__heap_base` |
| Hôte | `node:wasi`, **sans aucun `preopen`** (aucun dossier), `env: {}` | `WebAssembly.Instance(module, {})` : objet d'import vide |
| Entrée 8, 12, 16 Mio [V] | **SIGSEGV de Node (code 139)** | lecture correcte |
| `path_open` / sockets / horloge | non importés | non importés |

**[déduit]** La forme 1 n'a pas d'API fichier ni réseau non plus (aucun import `path_*` ni `sock_*`), mais elle garde une surface WASI (stdin/stdout/aléa/arguments/environnement) et l'hôte WASI de Node a planté ; la **forme 2 est la seule à retenir** pour une conception. Elle suppose que l'hôte écrit l'entrée dans la mémoire du module (`po_alloc`), appelle `po_read_section`, et relit la sortie JSON, puis rejette le module (une instance neuve par appel).

### 2.3 Résultats mesurés

- **Compilation** [V] : `rustup toolchain install 1.90.0 --profile minimal` 19,8 s ; cibles `wasm32-wasip1` et `wasm32-unknown-unknown` installées sans erreur ; `cargo build --locked --offline --release --target …` 22,9 s (wasip1, première fois) et 31,2 s (cdylib avec `--max-memory`) ; build natif de référence 33,9 s (binaire 1 058 080 o, taille voisine de celle du doc, 1 056 704 o, sans les mêmes options de chemin).
- **Sept fichiers fictifs** [V], mêmes entrées que `scripts/one/build.mjs` et les essais : `probe`, `multipage`, `page-levels`, `table`, `unsupported-ink`, `unsupported-unknown`, `unsupported-warning` (`tests/fixtures/formats/one/*.one`, avec `*.expected.json`).
  - Forme 1 : sortie **identique octet pour octet** à celle du binaire natif sur les 7 et égale aux attendus (`isDeepStrictEqual`) ; codes de sortie 0 (4 lectures) et 2 (3 refus attendus).
  - Forme 2 : 7/7 égaux aux attendus du dépôt ; durée 0,4 à 1,6 ms par lecture (10,3 ms pour la première, échauffement) ; mémoire du module 1,1 à 1,2 Mio. Compilation du module par Node : 6,5 ms (forme 1).
- **Entrées volumineuses** [V], octets aléatoires : 8 Mio → `UNREADABLE_OR_UNSUPPORTED_SECTION`, 15 ms, mémoire 17,2 Mio ; 16 Mio (limite exacte) → même refus, 24 ms, 33,2 Mio ; 16 Mio + 1 → `INPUT_LIMIT`, 10 ms. Le binaire natif donne les mêmes codes. **Ce ne sont pas des sections valides de grande taille** : aucune section valide de 16 Mio n'existe dans le corpus (§6).
- **Plafond mémoire** [V] : module compilé avec `-C link-arg=--max-memory=536870912` (512 Mio, même plafond que `limits.rs`). Sonde `--test-memory` (allocations de 16 Mio en boucle, `test-probes`) : le module s'arrête par un piège `unreachable` avec le message `memory allocation of 16777216 bytes failed`, mémoire atteinte 521 273 344 o (≈ 497 Mio), 1,47 s ; **l'hôte survit**. Sur le module de la forme 2 : `memory.grow(8192)` est refusé (`RangeError`) tandis que `grow(1)` est accepté. **Le plafond est donc écrit dans le module épinglé**, pas dans l'hôte.
- **Plafond de temps** [V, forme 1 avec `test-probes`] : sonde `--test-cpu` (boucle infinie) exécutée dans un `Worker` ; `worker.terminate()` après 1 s a arrêté l'exécution (« killedAfterMs » 1 008). **[déduit]** Le même mécanisme vaut pour la forme 2 (non répété sur elle, qui n'a pas de sonde) ; Electron 44.7.0 n'a pas été essayé.
- **Différentiel natif / wasm sur fichiers corrompus** [V] : voir 2.4.

### 2.4 Le parseur n'est pas indépendant de la largeur de pointeur

- **[V]** Premier essai (forme 1, 600 mutants de quatre fichiers valides, graine 123456789) : 595 identiques, **5 différents**. Second essai (forme 2, **2 000** mutants, graine 987654321, 500 par fichier ; types de corruption : 1 à 8 octets au hasard, troncature, 4 octets inversés, 3 plages de 8 octets à 0x00 ou 0xFF) : 1 985 identiques, **15 différents**, **0 piège wasm, 0 signal du binaire natif**, durée maximale 6 ms, mémoire maximale 1,19 Mio. Dans les 15 cas, le **natif refuse** (`UNREADABLE_OR_UNSUPPORTED_SECTION`) et le wasm **accepte ou classe autrement** (lecture réussie ou `UNSUPPORTED_CONTENT`).
- **[V]** Le natif sans les quotas (build de contrôle) refuse pareil : ce n'est pas un effet de `RLIMIT_AS`. L'erreur du parseur est `UnexpectedEof` (impression de contrôle, build jetable).
- **[V]** Reproduction en **x86 32 bits natif** (`i686-unknown-linux-musl`, ELF 32 bits, exécuté sur le noyau 64 bits) : sur les quatre fichiers conservés (`diff-page-levels-0`, `diff-page-levels-126`, `diff-probe-147`, `diff-table-24`), le binaire 32 bits **donne les mêmes résultats que le module wasm**, différents du natif 64 bits. Sur `table.one` et `probe.one` valides il lit normalement.
- **[déduit]** Le parseur convertit des tailles ou des positions de 64 bits en `usize` (`as usize`, plusieurs dizaines d'occurrences dans `engine/crates/parser/src/`, p. ex. `onestore/shared/file_blob.rs:92-93,113`). En 32 bits, une valeur ≥ 2³² est tronquée au lieu d'échouer. **La cause exacte (quelle conversion) n'est pas identifiée** : **[ouvert]**.
- **[déduit]** Conséquences : (1) le wasm est **plus permissif** que la référence qualifiée sur des fichiers déjà malformés ; ce n'est pas une corruption de mémoire (Rust sûr, module borné), mais la garantie « refus atomique d'un fichier illisible » (`LECTEUR_ONE.md`) n'est pas la même ; (2) pour les deux cas comparés au résultat attendu du fichier d'origine (`table-24`, `probe-147`), le texte extrait par le wasm est **identique**, ce qui suggère un octet ignorable que le natif juge fautif, pas une extraction erronée ; pour les 13 autres écarts (dont `page-levels-126`, classé `UNSUPPORTED_CONTENT`), **[ouvert]** ; (3) un correctif (conversions `usize::try_from`) est un **patch du parseur MPL**, à tenir dans `scripts/components/one/patches/` comme le patch existant, et à **requalifier sur Linux**.

### 2.5 Ce qui bloque, par point demandé

| Point | Constat |
|---|---|
| Dépendances qui exigent une API hôte | **Aucune** dans la forme 2 (imports `[]`). Forme 1 : `random_get` (graine des `HashMap`), arguments, environnement. Les `HashMap` du parseur ne déterminent pas l'ordre de sortie : l'extracteur utilise `BTreeMap` (`main.rs`) ; **[déduit]**, non prouvé par un second passage avec une autre graine. |
| `std::fs` | Le parseur n'y touche que par `DenyFs` ; `native-fs` est coupé. Aucun appel système de fichier n'est importé. |
| Allocation | Plafonnée dans le module (512 Mio, §2.3). L'allocation en échec **arrête** le module (piège) ; l'hôte doit traiter le piège comme un échec fermé. |
| Horloge | Aucun import `clock_time_get` dans les deux formes. Les durées sont celles de l'hôte. |
| Quotas actuels (`limits.rs`) | Absents du wasm : le contrat exige `osLimits.kind` ∈ `posix-rlimit` / `windows-job-object` (`src/core/documents/one.ts:118`) et `one.ts:208` n'accepte **que** `posix-rlimit` pour la sonde. Une valeur `wasm-memory` (nom proposé) est à ajouter au contrat. |
| Panique | `panic = "abort"` + `set_hook` vide : en wasm, la panique est un piège `unreachable` ; l'hôte l'attrape. Aucun message dérivé du document ne sort. |
| Hôte | Node 22.22.0 (cette session) : WASI instable à partir de 8 Mio (§2.2). Electron 44.7.0 : version de Node **non établie ici** ; à mesurer. |

---

## 3. Option A : AppContainer + Job Object (non testable ici)

**Rien de ce qui suit n'a été exécuté.** Les descriptions viennent de la connaissance générale des API Windows, sauf l'item marqué [V].

### 3.1 Mécanisme précis

1. **Profil** : un AppContainer par installation (nom fixe dérivé de l'identité du produit), créé avec `CreateAppContainerProfile` (ou retrouvé par `DeriveAppContainerSidFromAppContainerName` s'il existe), supprimé à la désinstallation. Ne demande pas l'élévation.
2. **Capacités vides** : `SECURITY_CAPABILITIES { AppContainerSid, Capabilities = NULL, CapabilityCount = 0 }`. Sans capacité `internetClient` ni `privateNetworkClientServer`, le pare-feu du système bloque le réseau du processus. Il reste à vérifier la boucle locale (**[ouvert]**, comportement connu pour être restreint, non éprouvé).
3. **ACL du dossier du binaire** : l'AppContainer ne lit que ce que son SID (ou « ALL APPLICATION PACKAGES ») peut lire. Le dossier `resources\one\…` doit donner **lecture et exécution** à l'identifiant de l'AppContainer (`SetEntriesInAclW` puis `SetNamedSecurityInfoW`) ; le dossier de l'utilisateur et du profil ne reçoivent rien. `System32` est lisible par défaut. **Piège connu** : l'installation par utilisateur de NSIS (`perMachine: false`) place le binaire sous `%LOCALAPPDATA%` ; les ACL par défaut ne donnent pas l'accès à l'AppContainer sur les parents ; il faut aussi le droit de **traverser** les dossiers parents (`SeChangeNotifyPrivilege` couvre la traversée sous NTFS pour les jetons ordinaires ; pour un AppContainer, ce point est **[ouvert]**). Option de repli de conception : copier le binaire vers un dossier de travail temporaire que l'application ACL pour l'AppContainer, comme le fait déjà `one-isolation.ts` pour Bubblewrap (« copie privée du lecteur »).
4. **Création du processus** (`windows-sys`) : `STARTUPINFOEXW` + `InitializeProcThreadAttributeList` + `UpdateProcThreadAttribute` avec `PROC_THREAD_ATTRIBUTE_SECURITY_CAPABILITIES`, `PROC_THREAD_ATTRIBUTE_HANDLE_LIST` (seuls les trois tubes hérités) et `PROC_THREAD_ATTRIBUTE_JOB_LIST` (le Job est donné **à la création**, sans fenêtre où le processus échappe aux quotas) ; `CreateProcessW` avec `EXTENDED_STARTUPINFO_PRESENT`. Entrée, sortie et erreur par tubes anonymes (`CreatePipe`) ; aucun répertoire de travail utile, environnement vidé.
5. **Job Object** : `CreateJobObjectW` + `SetInformationJobObject` comme `limits.rs` (mémoire 512 Mio, CPU 5 s, un processus actif, `KILL_ON_JOB_CLOSE`), posé **par le parent** et non plus par le processus lui-même. Les Jobs imbriqués sont permis depuis Windows 8 ; le cas « le Job parent refuse » est le deuxième motif de l'INCOMPLETE actuel (§3.4).
6. **Fonctionnalités `windows-sys` à épingler** (compilation vérifiée [V], §A.8) : `Win32_Foundation`, `Win32_Security`, **`Win32_Security_Isolation`**, **`Win32_Security_Authorization`**, `Win32_System_Threading`, `Win32_System_JobObjects`, **`Win32_System_Pipes`**, `Win32_Storage_FileSystem`. Aujourd'hui le dépôt épingle seulement `Win32_Foundation`, `Win32_Security`, `Win32_System_JobObjects`, `Win32_System_Threading` (`scripts/one/Cargo.toml`). **[V]** Les fonctions `CreateAppContainerProfile`, `DeriveAppContainerSidFromAppContainerName`, `DeleteAppContainerProfile`, `SetNamedSecurityInfoW`, `SetEntriesInAclW`, `InitializeProcThreadAttributeList`, `UpdateProcThreadAttribute`, `CreateProcessW`, `CreateJobObjectW`, `AssignProcessToJobObject`, `IsProcessInJob`, `CreatePipe`, les types `SECURITY_CAPABILITIES`, `STARTUPINFOEXW`, `EXPLICIT_ACCESS_W` et les constantes `PROC_THREAD_ATTRIBUTE_*` **se résolvent** dans `windows-sys` 0.61.2 (`cargo check --target x86_64-pc-windows-msvc`, 1,39 s, sans édition de liens). Cela ne prouve aucun comportement.

### 3.2 Lanceur partagé avec X4 et responsable unique (CTRL-5)

- **[lu]** Le plan W3 le dit : « un seul responsable pour le lanceur Windows partagé avec X4 » ; `EXTENSIONS_CODE.md:73-80` nomme le conteneur d'application sans capacité réseau pour le processus d'extension.
- **[proposé]** Un module **`scripts/windows/…` ou `src/backend/util/windows-container.ts`** (chemin à fixer au registre) qui expose : création du profil, ACL d'un dossier, lancement d'un exécutable dans l'AppContainer avec Job, tubes et plafonds. Trois consommateurs possibles : ONE (W3), les extensions à code (W5/X4), l'ODB s'il existe un jour sous Windows (non prévu). **Responsable unique à inscrire** : une ligne `TECH.lanceur-windows-confine` au registre, **avant** toute attribution de W3b ou W5. Aucun des fichiers de ONE n'est alors partagé ; ONE n'appelle que l'interface.
- **[ouvert]** Qui est ce responsable (COORD ? le chantier W3 lui-même ?) : décision de coordination, hors de cette mission. Je n'ai pas modifié le registre (hors fichiers attribués).

### 3.3 Essai Windows qui prouverait A

Sur un compte standard jetable, comme X4 (`CORR-WIN-X4.md`), avec un binaire témoin (`test-probes`) qui tente chacune des actions ci-dessous **dans l'AppContainer** et rend un résultat fermé :

1. **Refus de lecture hors du dossier** : ouvrir un fichier créé par le test dans le profil de l'utilisateur → `ACCESS_DENIED` ; lire le dossier du binaire → permis.
2. **Refus d'écriture** : créer un fichier dans le profil, dans `%TEMP%`, dans le dossier du binaire → refus.
3. **Refus réseau** : `connect` TCP vers un écouteur de boucle locale lancé par le test et vers une adresse externe → échec ; **témoin positif** : le même code hors AppContainer réussit.
4. **Refus par le Job parent** : le test s'exécute lui-même dans un Job qui interdit les Jobs imbriqués ou fixe une limite plus basse ; le lanceur doit **refuser** de démarrer (échec fermé) et non tourner non confiné.
5. **Quotas** : mémoire (sonde `--test-memory`), CPU (`--test-cpu`), enfant (`--test-child`, déjà dans `main.rs` sous `cfg(windows)`).
6. **Attestation du compte standard** : rapport signé par le harnais qui prouve `IsUserAnAdmin == false` et le jeton du processus (groupes), pour lever `STANDARD_ACCOUNT_NOT_ATTESTED`. **Les deux raisons de l'INCOMPLETE** [lu] sont donc `STANDARD_ACCOUNT_NOT_ATTESTED` (point 6) et `JOB_REFUSAL_NOT_TESTED` (point 4).
7. **Désinstallation** : profil et ACL supprimés (aucune trace `CreateAppContainerProfile` persistante).

Chaque ligne a un témoin **positif** et un **négatif** (CLAUDE.md : « maquette ou test simulé ne clôt pas »). Exécution sur `windows-2022` (Server) = diagnostic, **pas** Windows 11 (plan §1.3).

### 3.4 Risques sous Windows Famille

- **[déduit]** AppContainer et Job Objects existent dans toutes les éditions de Windows 10/11 ; ils ne dépendent pas de Pro/Enterprise (contrairement à Windows Sandbox, option D, absente de Famille [lu, plan §1.4]). Aucun essai sous Famille n'a été fait : **[ouvert]**.
- Risques à constater : Defender ou un antivirus qui bloque ou retarde un exécutable non signé lancé dans un AppContainer (signature 7A : aucune) ; ACL qui échouent sur un dossier d'un autre volume ou un profil itinérant ; création du profil refusée sur un poste géré par une stratégie ; profil qui subsiste après une désinstallation brutale ; comportement avec « Contrôle intelligent des applications » (Smart App Control) pour un `.exe` secondaire (plan §1.2).
- **Coût de maintenance** : du code natif `unsafe` (appels FFI) à relire par une revue indépendante B/C, comme X4.

---

## 4. Recommandation, décisions de sécurité, licences, effets

### 4.1 Recommandation chiffrée [proposé]

| Voie | Fournit | Reste à prouver | Coût [H] (session) | Minutes hébergées [H] |
|---|---|---|---|---|
| **C seule** | Lecture OneNote sous Windows, confinement par capacités du moteur ; même artefact pour toutes plateformes | Parité du parseur (§2.4), comportement dans le Node d'Electron, refus des entrées hostiles, rejeu sous Windows | **20 à 40 $** (W3b-C 10 à 22 ; W3c-C 4 à 8 ; W3d 3 à 6 ; relecture/ajustements 3 à 4) | 15 à 40 min (un rejeu e2e et unitaire `windows-2022`) |
| **A seule** | Binaire natif confiné par le système | Tout le §3.3 sous Windows ; lanceur partagé à écrire ; revue B/C | **25 à 60 $** (valeur du plan ; je ne la corrige pas faute d'essai) | 60 à 200 min (plan) |
| **C puis A** | C d'abord ; A en défense en profondeur et mutualisée avec X4 | les deux | **C 20 à 40 $ + A 20 à 40 $ marginal** (le lanceur est mutualisé avec X4) | C 15 à 40, puis A 40 à 150 |

**Recommandation : C d'abord, A conditionnelle.** Motifs : (1) C est la seule voie **testée** ici ; (2) elle supprime les deux raisons actuelles de l'INCOMPLETE (compte standard, refus par le Job parent), puisqu'il n'y a plus de processus natif Windows à qualifier pour ONE ; (3) elle est testable pour l'essentiel **en session Cloud Linux** (corpus, fuzz, plafonds) ; (4) elle n'exige pas le lanceur partagé, donc ne dépend pas d'un responsable unique à désigner pour W5/X4. Ce qui reste faible : **ce n'est pas une frontière du système d'exploitation** (§0 point 3) ; si le propriétaire exige que « un défaut du moteur V8 ne livre pas le poste », il faut A (ou le processus utilitaire d'Electron avec son bac à sable, **[ouvert]**, non étudié).

**Exécution de C dans l'application** [proposé] : dans un **processus séparé** (`utilityProcess` d'Electron ou `child_process.fork`), jamais dans le processus principal ni dans un Worker de celui-ci, car un plantage de l'hôte (§2.2) ou un plafond non tenu tuerait l'application. Le processus séparé tient le plafond de temps (8 s, comme aujourd'hui) et se détruit après chaque lecture. Ce choix est lui aussi à fixer en W3b.

### 4.2 Décisions de sécurité à écrire (le propriétaire décide ; je ne tranche pas)

- **Rappel** [lu] : 11A = « Bubblewrap obligatoire sans repli » ; elle **ne dit rien des autres plateformes** (`COMPOSANTS_FACULTATIFS.md`).
- **Q1. Si C s'applique à Windows seulement** : écrire une décision distincte, p. ex. « Windows : le lecteur WebAssembly sans import tient lieu de confinement, sans repli ; Linux : Bubblewrap inchangé (11A) ». 11A reste vraie telle quelle.
- **Q2. Si C remplace Bubblewrap partout** : 11A est **remplacée** (pas complétée) ; le comportement de lecture change sur Linux (§2.4 : 0,75 % de fichiers corrompus acceptés autrement) ; il faut refaire la qualification Linux et les essais `one-isolation`. **Je ne le propose pas** : le gain (un seul chemin) ne compense pas la perte d'une frontière du système d'exploitation déjà prouvée sur Linux.
- **Q3. Parité du parseur** : accepter par écrit que le wasm soit plus permissif sur des fichiers déjà corrompus, **ou** exiger le correctif des conversions (patch MPL à publier avec les sources). Je recommande le correctif, parce que « refus atomique » est une promesse de `LECTEUR_ONE.md`.
- **Q4. Absence de repli** : si le module wasm est invalide ou absent, le statut doit rester `COMPONENT_*`/`SANDBOX_UNAVAILABLE`, jamais une lecture sans plafonds. À écrire avec la décision.
- **Q5. Documentation de la limite** : « le moteur d'exécution WebAssembly n'est pas une frontière du système » doit figurer au guide, sans l'édulcorer (sinon on promet plus que ce qui est prouvé).

### 4.3 Licences

- **Parseur** : MPL-2.0 [lu : `docs/DEPENDENCIES.md`, `engine/Cargo.toml`]. Les sources effectives et le patch sont déjà distribués avec le composant ; un patch de conversions s'ajouterait à `scripts/components/one/patches/` sous la même licence.
- **`windows-sys` 0.61.2 et `windows-link` 0.2.1** : champ `license = "MIT OR Apache-2.0"` dans leurs `Cargo.toml` vendorisés [V : `grep` dans `vendor/`]. L'**avis livré** correspondant n'a pas été vérifié dans `scripts/components/one/licenses/` (le dossier contient `windows-sys-0.61.2` et `windows-link-0.2.1` [V : `ls`]) : **[ouvert]**, contenu non relu. Pour C, `windows-sys` n'est pas nécessaire.
- **Chaîne WebAssembly** : la bibliothèque standard Rust `wasm32-unknown-unknown` a les licences MIT/Apache-2.0 déjà couvertes par `licenses/rust-std-1.90.0` (Apache-2.0, MIT, BSD-2-Clause, exception LLVM, Unicode-3.0) [lu : liste du dossier]. La cible `wasm32-wasip1` embarque **wasi-libc** : licence **non lue** ici (**[ouvert]**) ; la forme 2 l'évite. Le composant `rust-std-wasm32-unknown-unknown` n'est pas dans `windows-toolchain.json` : **à épingler** (URL, SHA-256) comme pour la cible Windows. `rustup` l'a téléchargé de `static.rust-lang.org` pendant l'essai (réseau ouvert) ; la construction du produit doit rester **hors ligne** après épinglage.
- **Code de l'hôte** : `node:wasi` (non retenu), `WebAssembly` : API du moteur, aucune licence supplémentaire.

### 4.4 Effets sur l'installateur, `formats-matrix` et l'activation

- **`electron-builder.yml`** [lu] : `win.extraResources` ne contient que `sherpa-onnx` ; `linux.extraResources` porte `build/one/linux-x64` → `one/linux-x64`. Pour C : une entrée `win.extraResources` `build/one/win32-x64` → `one/win32-x64` (le même artefact wasm peut porter les deux cibles, ou un seul dossier `wasm` si le manifeste est étendu). **[lu]** `scripts/check-package.mjs:201-222` accepte déjà `win32-x64` : cible `win32-x64` si un `.exe` est présent, **un seul dossier** sous `resources/one`, empreinte du manifeste contre `pins['win32-x64']`. `scripts/one-manifest-pins.mjs:70-90` boucle déjà sur `['linux-x64','win32-x64']`. L'infrastructure d'empaquetage est donc **prête** pour une cible Windows ; il manque le manifeste préparé et le contrat (`manifest.target.triple`, `osLimits.kind`).
- **`src/backend/modules/documents/one.ts`** [lu] : `loadComponent` (ligne 119-120) refuse tout sauf `linux/x64` ; ligne 128 impose `triple === 'x86_64-unknown-linux-gnu'` ; ligne 208 impose `posix-rlimit`. Les trois sont à élargir **par plateforme** et le chemin Bubblewrap (`one-isolation.ts`) reste Linux seulement.
- **`tests/unit/formats-matrix.test.ts`** [lu] : `OPTIONAL_COMPONENT_PROOFS` (lignes 86-91) écarte `formats:one:import` et `formats:one:preview` quand la plateforme n'est pas Linux x64 (`LINUX_X64_ONLY`). Si ONE devient actif sous Windows, **l'exception doit disparaître pour `win32-x64`** : sans quoi la matrice continuerait d'écarter une preuve devenue exigible (`COMPOSANTS_FACULTATIFS.md` le dit). Effet direct : les essais de preuve ONE doivent **passer sous Windows** (recette hébergée) avant de lever l'exception, et `FORMATS_PROOF_STRICT=1` les exigera.
- **`PLATFORM_ACTIVATION`** [lu] : constante des **extensions à code** (`src/core/extensions/platform.ts`, utilisée par `src/main/extension-host/*`) ; le lecteur ONE ne la lit pas (sa condition est `process.platform` dans `one.ts`). **[déduit]** Ce chantier **n'a aucun effet** sur `PLATFORM_ACTIVATION.win32.active=false` ; la levée de l'inactivité de ONE est une autre condition, dans `one.ts`. Si A et X4 partagent un lanceur, W5 reste séparé et ne s'active pas ici.
- **Qualification** [lu] : `qualification-one-windows.yml` et `qualify-windows.mjs` sont écrits pour le **binaire natif** (31 essais natifs, deux motifs INCOMPLETE). Avec C, ce flux ne s'applique plus à Windows ; un nouveau flux (ou la recette hébergée existante) porte la preuve. **[ouvert]** : sort du workflow (garder en diagnostic, supprimer, ou adapter), à décider en W3c.

---

## 5. Tranches W3b à W3e révisées par l'essai [proposé]

Le plan (§3 lot W3) comptait W3b 15-35 $, W3c 5-15 $ + 10-40 min, W3d 3-6 $, total 25-60 $. L'essai ramène **C** à : W3b 10-22 $, W3c 4-8 $ (+ 15-40 min), W3d 3-6 $, soit **17 à 36 $, arrondis à 20 à 40 $ avec la marge**. [H] **toutes**, sans appui chiffré hors des mesures de cette session (build 20-35 s, essais en secondes) ; **réviser si une tranche dépasse 1,5 fois**.

**Condition préalable commune** : ajouter au registre (CTRL-5) l'attribution de `scripts/one/**`, `scripts/components/one/**` (patch éventuel), `src/backend/modules/documents/one.ts`, `src/core/documents/one.ts`, `src/backend/util/one-isolation.ts` (inchangé en principe), `tests/unit/one-*.test.ts` et `tests/unit/formats-matrix.test.ts`, `electron-builder.yml`, `docs/formats/LECTEUR_ONE.md`, `docs/formats/COMPOSANTS_FACULTATIFS.md`. Aujourd'hui ces fichiers appartiennent à `FMT.one-composant` et `TECH.one-confinement` (intégrés) ; une nouvelle ligne `FMT.one-wasm` les reprend, sans recopie.

### W3b — Implémentation de C (essais rouges d'abord)

- **Essais écrits d'abord, constatés rouges** : (1) le contrat accepte `osLimits.kind: 'wasm-memory'` ; (2) `loadComponent` accepte `win32-x64` avec un manifeste wasm ; (3) le module wasm lu à travers l'hôte rend les attendus des sept fichiers ; (4) piège mémoire → échec fermé ; (5) délai dépassé → arrêt du processus hôte ; (6) module avec **un import** (fabriqué) → refusé à la vérification du manifeste (la liste d'imports est vide, vérifiée avant toute instanciation) ; (7) module d'une empreinte différente → refusé ; (8) corpus de fuzz déterministe (graine fixe) : aucune panique de l'hôte, aucun piège non traité.
- **Fichiers** : `scripts/one/` (cible `wasm32-unknown-unknown`, `lib.rs`, build épinglé), `scripts/one/windows-toolchain.json` ou nouveau fichier d'épinglage `wasm-toolchain.json` (SHA-256 du `rust-std` wasm32), `scripts/components/one/patches/` (si patch de conversions), `src/core/documents/one.ts` (nouvelle valeur de contrat, triple), `src/backend/modules/documents/one.ts` (chemin wasm par processus séparé), éventuellement un nouveau `src/backend/util/one-wasm-host.ts`.
- **Preuve** : sept fichiers = attendus ; différentiel natif/wasm sur le corpus de fuzz **sans écart non expliqué** (ou écarts listés et acceptés par écrit) ; plafonds de temps et de mémoire observés ; **aucun import** dans le module.
- **Coût [H]** : 10 à 22 $. **Dépendances** : décisions §4.2 Q1, Q3, Q4 ; choix du processus hôte.

### W3c — Qualification

- **En Cloud Linux** : tout l'essai de ce document, rejoué en essais versionnés ; fuzz élargi (≥ 10 000 mutants, graines fixes) ; essais de plafonds ; **conservation** des essais existants sous Linux (Bubblewrap inchangé).
- **Sur `windows-2022`** (diagnostic, non Windows 11) : un rejeu des essais ONE et de l'e2e `documents-one` sous le Node d'Electron, **dans la recette W1** si elle est déjà lancée ; pas de compte standard à attester pour C (aucun processus natif de lecture).
- **Coût [H]** : 4 à 8 $ ; 15 à 40 min hébergées (inclus dans W1 si regroupé).

### W3d — Paquet Windows et levée de l'inactivité

- **Fichiers** : `electron-builder.yml` (`win.extraResources`), `scripts/check-package.mjs` (aucune modification attendue, §4.4), `tests/unit/formats-matrix.test.ts` (retrait de l'exception pour `win32-x64`), `src/backend/modules/documents/one.ts` (condition de plateforme).
- **Ordre** : **W1 verte avant la levée** (plan §3, dépendances) ; ne pas ajouter `build/one` aux ressources `win` avant. Aucune modification de `DISTRIBUTED_VERSIONS`.
- **Coût [H]** : 3 à 6 $.

### W3e — Recette humaine

- Import de sections fictives `.one` sur le Windows 11 de recette (plan W2) : aperçu du texte, pertes affichées, refus d'un fichier hostile fictif, relance de l'application, original conservé. Durée humaine ≈ 1 à 2 heures ajoutées à W2 [H]. Coût de session : 1 à 3 $ pour trier.

### Si le propriétaire retient A (seule ou après C)

W3b-A 15 à 35 $ (plan), W3c-A 5 à 15 $ + 10 à 40 min (plan), plus la revue B/C. Les essais du §3.3 sont à écrire d'abord, rouges. **Prérequis : responsable unique du lanceur** (§3.2).

---

## 6. Relecture adversariale de cette conception et de cet essai

1. **Sept fichiers fictifs ne prouvent pas la robustesse.** Les sept fichiers sont des sections fabriquées par le projet (`generate-fixtures.py`) ; ils ne contiennent ni encre réelle, ni images, ni pièces jointes, ni versions OneNote variées. Le différentiel de fuzz est **réel mais statistique** (2 000 mutants de quatre fichiers, mutations d'octets, pas de grammaire) : il a trouvé la divergence 32/64 bits, ce que les sept fichiers valides ne montrent pas ; il **ne couvre pas** les fichiers valides volumineux, les tailles proches des plafonds (256 pages, 10 000 blocs, 100 000 nœuds, profondeur 64) ni des déclarations de taille hostiles construites à la main.
2. **La reprise des essais existants** [proposé] : les essais de plafonds (`--test-read input|pages|blocks|text|depth|nodes|output`, sonde `--test-cpu`, `--test-memory`) vivent dans `main.rs` sous `test-probes`. Pour C, on **conserve** l'extracteur et ses plafonds de lecture à l'identique (ils sont dans le module) et on rejoue les mêmes cas à travers l'hôte : (a) plafonds logiques → mêmes codes d'erreur que le natif ; (b) mémoire/temps → pièges et arrêt du processus hôte (vérifiés ici sur des sondes) ; (c) un nouveau corpus de **fuzz déterministe** versionné (graine fixe, mutants recréés par le test, pas de fichiers stockés), comparé au natif sur Linux : les écarts sont **listés**, jamais ignorés. Les 31 essais natifs Windows de `qualify-windows.mjs` visent le Job Object natif et **ne sont pas repris** pour C.
3. **Le confinement n'est pas celui d'un processus.** Un module sans import est confiné par le moteur : tant que V8 n'a pas de défaut d'évasion, il n'a aucune autorité. La sécurité de V8 dépend de la version d'Electron et de ses mises à jour ; ce risque est identique à celui du moteur JavaScript de l'application et **n'est pas nouveau**, mais il n'était pas là pour le lecteur Linux, qui est dans un espace de noms. Si l'application garde V8 à jour (politique de mise à jour d'Electron : **[ouvert]**, non relevée), C est défendable ; sinon A s'impose.
4. **Un hôte qui plante est un échec de sécurité.** Le SIGSEGV de Node 22 avec WASI montre qu'un composant que l'on croit isolé peut tuer l'hôte. D'où le processus séparé et le rejet de WASI. **Le Node d'Electron 44.7.0 n'a pas été essayé** : la version de Node et le comportement de `WebAssembly` y sont **[ouverts]**. Un essai ultérieur doit instancier le module dans le vrai processus utilitaire.
5. **La divergence 32/64 bits est probablement générale.** J'ai montré qu'elle existe ; je n'ai pas identifié la conversion fautive ni prouvé que tous les écarts conservent le texte (2 écarts seulement comparés au texte attendu). Il faut un patch et sa requalification Linux avant de parler de parité. **Aucun correctif n'a été écrit** (hors périmètre).
6. **Ce que l'essai n'a pas mesuré** : mémoire de pointe du processus hôte (j'ai la taille de la mémoire linéaire du module, pas la RSS de Node), temps de démarrage d'un `utilityProcess`, comportement sous un antivirus Windows, comportement des sections réelles de plusieurs Mio, effet de `--max-memory` sur une section légitime de grande taille (plafond atteint → échec fermé, à qualifier), déterminisme de la sortie entre deux instances (une seule passe par fichier).
7. **Biais de l'essai** : les plafonds de la forme 2 ne sont pas les mêmes mécanismes que ceux de `limits.rs` (nominalement 512 Mio d'espace d'adressage, 5 s de CPU) : la mémoire linéaire wasm ne compte pas le code ni la pile du moteur ; la limite de CPU est du temps réel côté hôte. Ces différences sont acceptables mais **ne sont pas équivalentes** ; la documentation devra dire « plafond de mémoire du module, délai de l'hôte ».
8. **Option A : rien n'est observé.** Les affirmations sur l'ACL du dossier, la traversée des parents, la boucle locale et Defender sont des **hypothèses de connaissance générale**. Un seul fait est vérifié : les noms d'API se compilent. Une revue Windows réelle peut renverser une cellule.
9. **Chiffres de coût** : fourchettes [H] sans base historique autre que les mesures de temps de cette session ; ne pas les citer comme engagement.
10. **Registre** : je n'ai pas lu les 570+ lignes du registre ni exécuté `scripts/controle/check-overlaps.mjs` ; je n'ai donc pas prouvé l'absence de chevauchement pour les chemins listés en §5. À faire avant d'attribuer W3b (procédure `docs/chantiers/controle/PROCEDURE.md`).

---

## 7. Décisions qui restent au propriétaire

| # | Question | Recommandation [proposé] |
|---|---|---|
| 1 | Choisir la voie : **C d'abord**, A seule, ou C puis A | C d'abord ; A seulement si une frontière du système est exigée ou si X4/UC-38 est retenu |
| 2 | Écrire la décision de sécurité Windows (Q1) et dire si 11A reste limitée à Linux | Q1 : décision distincte pour Windows, 11A inchangée ; Q2 (remplacer Bubblewrap partout) : non |
| 3 | Parité du parseur : exiger le correctif des conversions, ou accepter un wasm plus permissif (Q3) | Exiger le correctif (promesse de refus atomique) |
| 4 | Accepter « le moteur d'exécution n'est pas une frontière du système » comme niveau de confinement de Windows pour ONE, avec son texte au guide (Q5) | Oui si V8 reste à jour ; sinon A |
| 5 | Désigner le **responsable unique du lanceur Windows** (CTRL-5), seulement si A est retenu ou si W5 avance | Ne pas le faire pour C seule |
| 6 | Autoriser la dépense de W3b et l'attribution des fichiers de §5 | Après les points 1 à 3 |
| 7 | Conserver, adapter ou retirer `qualification-one-windows.yml` si C est retenu | Conserver en diagnostic jusqu'à la fin de W3c, puis décider |
| 8 | Autoriser un rejeu hébergé pour W3c (décision R-53 par lancement), ou le grouper avec W1 | Grouper avec W1 |

---

## Annexe A. Commandes exécutées et résultats exacts

Répertoire de travail : `/tmp/claude-0/-home-user-project-os-desktop/988dc08c-e6c4-59a7-9309-745021844844/scratchpad` (désigné `$S`), hors du dépôt. Conteneur : Linux x86-64, Node 22.22.0, `rustup 1.28.2`, chaîne `stable` active par défaut.

**A.1 Chaîne** — `rustup toolchain install 1.90.0 --profile minimal` : durée réelle **19,789 s** (`1.90.0-x86_64-unknown-linux-gnu installed - rustc 1.90.0 (1159e78c4 2025-09-14)`). `rustup target add wasm32-wasip1 wasm32-unknown-unknown --toolchain 1.90.0` : sortie « downloading 2 components » ; `rustup target list --toolchain 1.90.0 --installed` : `wasm32-unknown-unknown`, `wasm32-wasip1`, `x86_64-unknown-linux-gnu`. Aucun message d'erreur : les cibles **s'installent dans le conteneur**.

**A.2 Sources** (copie de travail, jamais dans le dépôt) : `tar -xzf scripts/components/one/sources/onenote-parser-fa4d7a0-patched.tar.gz` et `cargo-vendor-locked.tar.gz` ; copie de `scripts/one/Cargo.toml`, `Cargo.lock`, `src/` ; `.cargo/config.toml` identique à celui de `build.mjs` (`replace-with = "vendored-sources"`). 60 caisses dans `vendor/`.

**A.3 Construction** (`CARGO_HOME` vide dans la copie, `CARGO_NET_OFFLINE=true`, `RUSTC` = rustc 1.90.0) :
- natif : `cargo build --locked --offline --release --jobs 2` → `Finished release in 33.93s`, `target/release/project-os-one` 1 058 080 o ;
- wasip1, sources inchangées : `… --target wasm32-wasip1` → `Finished release in 22.92s` (3 avertissements « constante inutilisée »), module 97 535 o ;
- wasip1, après patch `limits.rs` (B.1) → 2,00 s, **750 915 o** ;
- wasip1 + `--features test-probes` + `RUSTFLAGS="-C link-arg=--max-memory=536870912"` → 29,77 s ;
- `wasm32-unknown-unknown` (bin, avec le patch B.1) → 22,15 s, module **71 374 o, imports `[]`**, exports `memory, main, __data_end, __heap_base` (module inutile : stdin non pris en charge) ;
- cdylib (B.2) avec `--max-memory=536870912` → 31,22 s, **700 868 o**.

**A.4 Module wasip1 non modifié** : `node runwasi.mjs … probe.one --read-section` → `{"code":2,…,"stdout":"{\"error\":{\"code\":\"LIMITS_UNAVAILABLE\"},\"losses\":[],\"ok\":false,\"protocol\":\"project-os-one/1\"}\n"}` ; `--capabilities` : même réponse.

**A.5 Sept fichiers** (`node compare.mjs`, forme 1) : pour chacun, code natif = code wasm (0 pour `probe`, `multipage`, `page-levels`, `table` ; 2 pour les trois `unsupported-*`), `==attendu true` des deux côtés et `natif==wasm (octets) true` ; durée wasm 12,7 à 18,3 ms, mémoire 1 245 184 o, appel natif 3,0 à 5,9 ms (`spawnSync`). Forme 2 (`node zero.mjs fixtures`) : `imports [] exports memory,po_alloc,po_read_section,po_out_ptr,__data_end,__heap_base` ; 7/7 `==attendu true`, 0,4 à 10,3 ms, 1,1 à 1,2 MiB.

**A.6 Limites** :
- `node runwasi.mjs … --test-memory` (module max 512 Mio) → `{"code":-1,"trap":"RuntimeError: unreachable","ms":1471.8,"memBytes":521273344,"stdout":"","stderr":"memory allocation of 16777216 bytes failed\n"}` ;
- `node --no-warnings cpu.mjs …` (Worker + `terminate()` à 1 s, sonde `--test-cpu`) → `{"killedAfterMs":1008,"state":"terminated"}` ;
- entrées aléatoires (forme 1), `runwasi.mjs` : 1, 2, 4 Mio → code de sortie de Node 0 ; **8, 12, 16 et 16 Mio + 1 → `Segmentation fault`, code 139** ;
- forme 2, `node zero.mjs big sz8.bin sz16.bin sz17.bin` : 8 Mio → `UNREADABLE_OR_UNSUPPORTED_SECTION` 15 ms 17,2 MiB ; 16 Mio → même refus 24 ms 33,2 MiB ; 16 Mio + 1 → `INPUT_LIMIT` 10 ms 17,1 MiB ;
- `memory.grow(8192)` → `RangeError` (« grow refusé ») ; `grow(1)` accepté ; mémoire initiale 17 pages.

**A.7 Fuzz différentiel** : `fuzz.mjs` (forme 1, graine 123456789, 600 mutants) → `same 595, diff 5, natSig 0, wasmTrap 0` en 4,08 s ; `fuzz2.mjs` (forme 2, graine 987654321, 2 000 mutants) → `same 1985, diff 15, wasmTrap 0, natSignal 0, maxMs 6,06, maxMemMiB 1,1875, natUnreadable 15`. Sur les quatre fichiers enregistrés, octets modifiés : `page-levels-0` (1754 et 6169), `page-levels-126` (421, 3770, 3953, 6130), `probe-147` (115, 2559, 3283), `table-24` (5051 : `00`→`99`). Sans quotas, le natif refuse pareil (build `w2`). Avec impression de l'erreur : `ERR Error { kind: UnexpectedEof }` pour les quatre. Build `i686-unknown-linux-musl` : `file` → « ELF 32-bit LSB executable, Intel 80386 » ; sorties `{"losses":[{"count":1,"kind":"RICH_FORMATTING_NOT_RENDERED"}],"ok":true,…` pour `page-levels-0`, `probe-147`, `table-24`, `{"error":{"code":"UNSUPPORTED_CONTENT"},…` pour `page-levels-126` : **identiques au wasm**. `table.one` et `probe.one` valides : lecture normale.

**A.8 Option A, compilation seulement** : `rustup target add x86_64-pc-windows-msvc --toolchain 1.90.0` puis `cargo check --offline --target x86_64-pc-windows-msvc` sur une caisse jetable utilisant `windows-sys =0.61.2` avec les fonctionnalités listées au §3.1 point 6 → `Checking windows-link v0.2.1 / windows-sys v0.61.2 / ac-check v0.0.0` puis `Finished dev profile in 1.39s`. **Rien n'a été lié ni exécuté.**

**A.9 Dépôt** : `git status --short` à la fin ne montre que les deux fichiers attribués (§ fin).

## Annexe B. Code écrit pour l'essai (jetable, hors dépôt)

**B.1** `limits.rs` : ajout avant la branche finale, et exclusion de `wasm` de celle-ci :
```rust
#[cfg(target_family = "wasm")]
pub fn install() -> Result<Installed, &'static str> {
    Ok(Installed { report: json!({"installed":true,"kind":"wasm-sandbox","memoryBytes":MEMORY,"cpuSeconds":CPU}) })
}
#[cfg(not(any(target_os = "linux", windows, target_family = "wasm")))]
pub fn install() -> Result<Installed, &'static str> { Err("LIMITS_UNAVAILABLE") }
```
**B.2** `lib.rs` : le contenu de `main.rs` jusqu'à `fn main()` (sans `mod limits;`), plus :
```rust
static mut OUT: Vec<u8> = Vec::new();
#[unsafe(no_mangle)]
pub extern "C" fn po_alloc(n: usize) -> *mut u8 { let mut v = Vec::<u8>::with_capacity(n); let p = v.as_mut_ptr(); std::mem::forget(v); p }
#[unsafe(no_mangle)]
pub extern "C" fn po_read_section(ptr: *const u8, len: usize) -> usize {
    let input = unsafe { std::slice::from_raw_parts(ptr, len) };
    let value = read_section(input, LIMITS).unwrap_or_else(|c| failure(c, vec![]));
    let mut bytes = serde_json::to_vec(&value).unwrap();
    if bytes.len() + 1 > LIMITS.output { bytes = serde_json::to_vec(&failure("OUTPUT_LIMIT", vec![])).unwrap(); }
    unsafe { let out = &mut *std::ptr::addr_of_mut!(OUT); *out = bytes; out.len() }
}
#[unsafe(no_mangle)]
pub extern "C" fn po_out_ptr() -> *const u8 { unsafe { (&*std::ptr::addr_of!(OUT)).as_ptr() } }
```
et `[lib] crate-type = ["cdylib"]` dans `Cargo.toml`. **Ce code est un brouillon d'essai** : `static mut`, `unwrap` et la fuite de `po_alloc` ne sont pas acceptables dans le produit (une instance neuve par lecture masque la fuite, rien de plus).

**B.3** Hôte de la forme 2 (le cœur) :
```js
const inst = new WebAssembly.Instance(module, {});            // aucun import
const p = inst.exports.po_alloc(buf.length);
new Uint8Array(inst.exports.memory.buffer, p, buf.length).set(buf);
const n = inst.exports.po_read_section(p, buf.length);
const out = Buffer.from(new Uint8Array(inst.exports.memory.buffer, inst.exports.po_out_ptr(), n)).toString('utf8');
```
(La mémoire est relue **après** l'appel : `memory.buffer` peut avoir été remplacé par un `grow`.)
