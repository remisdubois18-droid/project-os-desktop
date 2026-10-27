# Lecteur ONE facultatif

Le composant lit une section binaire `.one` reçue sur stdin et produit le protocole
`project-os-one/1` défini uniquement dans `src/core/documents/one.ts`. Il utilise
`onenote_parser` 2.0.0, révision `fa4d7a044324af3bfe68727704a9789a08b36a3c`,
avec le seul patch documenté dans `scripts/components/one/patches/` : suppression
d'une impression Debug sur stdout. Le comportement et l'erreur du parseur restent
identiques pour ce cas. Les sources effectives fournies incluent ce changement.

## Construction hors ligne

Prérequis de développement : Node, tar, chaîne Rust **1.90.0** pour la cible native
et éditeur de liens de la plateforme. Aucun compilateur ni cache personnel n'entre
dans le composant distribué. Depuis la racine du dépôt :

```sh
node scripts/one/build.mjs --cargo /chemin/cargo --rustc /chemin/rustc
npx vitest run tests/unit/one-component.test.ts tests/unit/one-contract.test.ts
```

Les deux archives épinglées de `scripts/components/one/sources/` et Cargo.lock
permettent de compiler avec un CARGO_HOME vide et `--locked --offline`. Aucun accès
réseau ni installation n'a lieu au démarrage de l'application. `--work` conserve
un répertoire de construction explicite ; `--out` choisit une sortie **vide**.
Le composant sort dans `build/one/<platform>-<arch>/`. Une sortie déjà remplie est
refusée pour préserver le précédent résultat. Le build exécute les capacités et
la lecture de `probe.one`, et compare le résultat complet aux attendus rédigés.
La qualification de chaque cible est explicite dans le manifeste source ; un
simple cross-build ne la confère pas. Windows reste non qualifié sans exécution.

## Périmètre de lecture

Ordre des pages, PageLevel i32 exact (métadonnée, jamais dimension CSS), titres et
paragraphes Unicode sont conservés. Les cellules d'un tableau sont parcourues
ligne par ligne ; sa perte de mise en page est comptée. Le texte reste du texte,
y compris les chaînes qui ressemblent à du HTML. Il n'y a ni export ONE ni moteur
Notes, ni lecture d'archives onepkg. Mise en forme, listes, liens actifs, images,
pièces jointes, étiquettes et auteur donnent des pertes fermées et comptées. Encre,
mathématiques, objets inconnus et avertissements du parseur provoquent un refus
atomique sans pages. Ni diagnostic amont libre ni métadonnée d'auteur ne sortent.

Avant stdin et le parseur, Linux installe et relit RLIMIT_AS (512 Mio), RLIMIT_CPU
(5 s) et RLIMIT_CORE (0). Windows installe et vérifie un Job Object : mémoire du
processus 512 Mio, CPU 5 s, un processus actif, kill-on-close. Une impossibilité
d'installer ces limites est un refus. Le parent impose 8 s de temps réel, les
plafonds des flux et la destruction des descendants via son runner commun.
Ces quotas et `DenyFs` ne constituent pas à eux seuls un bac à sable du système. La
seule API du parseur est `parse_section_buffer` avec les neuf méthodes FileSystem
refusées ; native-fs est désactivé. Depuis la décision 11A du propriétaire
(2026-10-15), l'application lance en outre chaque appel du binaire sous Linux par
Bubblewrap (`src/backend/util/one-isolation.ts`, même modèle que le lecteur ODB) :
espaces de noms utilisateur, réseau, processus, IPC et nom d'hôte séparés, aucune
capacité, `--disable-userns`, racine tmpfs en lecture seule ne contenant que la copie
privée du binaire, le chargeur ELF, `libc.so.6` et `libgcc_s.so.1`, ni `/proc` ni
`/dev`, environnement vidé. Bubblewrap (`/usr/bin/bwrap`, 0.8 ou plus, appartenant à
root) est donc requis sur le poste ; sans lui, ou si le système refuse les espaces
de noms utilisateur, la lecture est indisponible (`SANDBOX_UNAVAILABLE`), sans repli
non confiné. Aucun filtre seccomp ni plafond cgroup n'est posé (même limite qu'ODB).

Le feature Cargo `test-probes` permet seulement des limites d'extraction réduites
et des boucles d'épuisement CPU/mémoire pour la recette. Il est absent du binaire
distribué. Les plafonds de lecture sont 16 Mio d'entrée, 8 Mio de sortie, 256 pages,
10 000 blocs, 1 Mio de texte UTF-8, profondeur 64 et 100 000 nœuds. Un arrêt du
processus ou une sortie incomplète est un échec, jamais un aperçu partiel.

## Sources et redistribution

Voir `scripts/components/one/README.md`. Le manifeste préparé inventorie binaire,
sonde, attendus, notices, archives des sources effectives, graphe Cargo et patch.
Il n'accorde aucune exception MPL aux autres composants du produit.

## Variante WebAssembly (Windows, décision D-57)

`node scripts/one/prepare-wasm.mjs --rustc <rustc 1.90.0>` installe le composant `rust-std` de `wasm32-unknown-unknown` épinglé
par `wasm-toolchain.json` (URL officielle, taille et SHA-256 vérifiées ; seul accès réseau de cette voie). Puis
`node scripts/one/build.mjs --target wasm --cargo … --rustc …` (hors ligne) produit `build/one/win32-x64/project-os-one.wasm` :
bibliothèque `cdylib` sans aucun import (`wasm/`), mêmes sources de lecture que le binaire natif (`src/reader.rs`), plafond de
mémoire de 512 Mio écrit au lien (`--max-memory`), correctif de parité du parseur appliqué au build par `apply-patch.mjs`.
Le build instancie le module, vérifie l'absence d'import, le plafond de mémoire et la sonde réelle. Le module est lu par l'hôte
`src/backend/util/one-wasm-host.ts`. `fuzz-corpus.mjs` recrée le corpus de mutants déterministe des essais de parité.
Le moteur WebAssembly n'est pas une frontière du système d'exploitation (`docs/formats/LECTEUR_ONE.md`, « Windows »).
