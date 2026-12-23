# Lecture des sections OneNote dans Documents

État : lot ONE-DOCS intégré localement et contre-revu sous Linux x64 le 13 octobre 2026, avec recette du vrai paquet Electron concluante. Les 39 essais ONE de stockage/protocole/courses/API passent, dont cinq avec le vrai moteur et les sections binaires fictives ; le parcours Electron d'import, d'aperçu et de relance passe également. Les 59 régressions Documents antérieures restent réussies. La qualification porte sur ce corpus et ces comportements, sans promesse de lecture de toutes les variantes OneNote.

Un fichier `.one` est importé comme document du projet. Project OS conserve le fichier entier, octet pour octet, et ses versions antérieures. Le lecteur local prépare un texte pour la recherche et l'action « Aperçu du texte ». Les pages restent séparées ; Project OS ne devient pas un éditeur OneNote.

La lecture F1 conserve les paragraphes et les libellés de liens sous forme de texte. Elle ne montre pas leur mise en forme, les images ni les pièces jointes. Les limites réellement constatées sont affichées dans l'aperçu et dans la note de version. Les cibles des liens ne sont jamais activées. Les auteurs techniques ne sont pas ajoutés à l'index, mais l'original les conserve éventuellement : un import n'anonymise pas ce fichier.

Le tableau binaire fictif est lu cellule par cellule dans l'ordre vérifié ; la perte de sa mise en page est signalée. L'encre, les équations, les contenus inconnus ou les avertissements du parseur entraînent un refus explicite de la lecture entière ; aucun aperçu partiel ne doit être présenté comme complet. Un fichier illisible ou protégé n'est pas identifié comme déchiffrable. Les collections `.onetoc2` et `.onepkg` ne sont pas prises en charge.

L'original fourni au lecteur et celui conservé par Documents proviennent de la même capture par descripteur, limitée à 16 Mio. Au-delà de 16 Mio (taille relevée sans suivre les liens), le fichier est conservé sans lecteur, sans texte extrait, avec la mention « texte non extrait : fichier trop gros pour le lecteur » (D-SD-14 A, 19 octobre 2026). Une lecture asynchrone ne relit pas le chemin source avant l'enregistrement. Les droits, le compte et l'espace actif sont réexaminés avant toute écriture ou restitution du texte.

Une modification faite dans l'éditeur du poste suit la synchronisation Documents. Si sa lecture échoue, la copie modifiée reste intacte et l'ancienne version consultable ; aucune nouvelle version faussement indexée n'est créée. Une modification simultanée de la copie ou de la version entraîne un conflit à réessayer.

Confinement (revue du 2026-10-14, zone 4 ; décision 11A du propriétaire, 2026-10-15) : sous Linux, chaque appel du lecteur passe par Bubblewrap, avec le même modèle que le lecteur ODB — aucun réseau, aucun fichier de l'hôte (seuls la copie privée du lecteur, le chargeur et deux bibliothèques du système sont montés, en lecture seule), aucune capacité, environnement vidé. Bubblewrap (`/usr/bin/bwrap`, paquet « bubblewrap », 0.8 ou plus) doit être installé ; sans lui, ou si le système interdit les espaces de noms utilisateur, le statut est « indisponible » (`SANDBOX_UNAVAILABLE`) avec explication et rien n'est lancé. Vérifié le 2026-10-15 avec Bubblewrap 0.9.0 (Ubuntu 24.04) : sonde et lecture réelles, et témoins d'isolement `tests/unit/one-isolation.test.ts`. Aucun filtre seccomp ni plafond cgroup.

Le composant doit être préparé avec l'application, avec son manifeste, ses licences et ses sources couvertes par MPL-2.0. Son manifeste est comparé à une empreinte intégrée au build de l'application, puis tous ses fichiers sont vérifiés. Aucun téléchargement n'est réalisé à l'import. Son absence, une empreinte différente ou des limites natives indisponibles produisent un diagnostic, jamais un import vide réussi. Le statut Windows ne peut pas être déduit des essais Linux.

Les preuves du lot sont conservées dans `resolution-fonc002-fonc004-2026-10-13/preuves/` : `one-docs-reel-api-1` (39 tests), `one-docs-reel-build-1` et `one-docs-reel-electron-3` (parcours réel), avec la capture `one-docs-reel-pages-pertes.png`. Les deux premières tentatives Electron ont révélé des sélecteurs de test incorrects ; leurs logs et traces sont conservés. Les tests de stockage utilisant de simples octets fictifs sont distincts et ne constituent pas une preuve de lecture ONE. Les essais de quotas natifs et de lecture indépendante du corpus appartiennent au lot ENGINE.

Le composant testé vient du lot ENGINE `0de8c738` : moteur `onenote_parser` 2.0.0, révision `fa4d7a044324af3bfe68727704a9789a08b36a3c`, manifeste SHA-256 `431ccfeece3697eba6843a65610972b3054d547d74240c9b6e87ca82ef3a25a5`, binaire SHA-256 `c99c7eb8d652559533d69d536e4d47ab3641e51c3e400131aef090852029b875`. Windows reste indisponible jusqu'à qualification propre ; le packaging final et les compteurs de formats relèvent de COORD.

Recette du paquet : `paquet-linux-one-xlsb-2` et `revue-paquet-one-xlsb-addendum-2.md` prouvent le statut disponible, les pages, pertes, refus, original, index et redémarrage avec `app.isPackaged=true`. Certains glyphes CJK/emoji ne sont pas rendus dans cette recette alors que données, texte DOM et index restent exacts ; la cause visuelle précise n’est pas établie. Cette limite ne devient pas une qualification de rendu Microsoft/Windows.

## Windows : lecteur WebAssembly sans import (tranche W3b, décision D-57)

**Statut : construit et qualifié sous Linux (module et hôte), non exécuté sous Windows.** Le lecteur reste inactif sous
Windows dans le produit : la levée de l'inactivité relève de la tranche W3d, après la recette hébergée. Aucun essai n'a été
exécuté sous Windows ; rien ici ne qualifie Windows.

**Ce que le confinement est, sans l'édulcorer.** Sous Windows, le lecteur est un module WebAssembly exécuté dans l'application
par une fenêtre cachée **en bac à sable** (SAP-06, audit du 21/12/2026 : `src/main/sealed-page.ts`, page
`src/renderer/sealed/one-page.ts`), sans Node, sans réseau et sans accès aux fichiers ; elle reçoit les octets de la section,
jamais un chemin. **Le moteur d'exécution WebAssembly n'est pas une frontière du système d'exploitation** : un défaut du moteur
(V8) laisserait le code dans le bac à sable de Chromium, comme pour une page web, et la sécurité suit celle de la version
d'Electron livrée. Avant SAP-06, ce processus avait tous les droits du compte (niveau accepté par D-57). Sous Node (essais), la
même lecture tourne dans un processus séparé, sous le modèle de permissions de Node. Ce que le confinement apporte réellement :

- **le module ne déclare aucun import** (il ne peut appeler ni fichier, ni réseau, ni horloge, ni processus : il n'a aucune
  fonction hôte) ; la liste d'imports et le plafond de mémoire sont lus dans l'en-tête du module **avant toute instanciation**,
  puis revérifiés par la page (ou le processus) qui l'exécute ; l'objet d'import fourni à l'instanciation est vide ;
- **plafond de mémoire écrit dans le module** : 512 Mio (mémoire maximale de 8 192 pages, `--max-memory` du lien) ; un dépassement
  arrête le module (piège), qui est un échec fermé. Ce plafond ne compte ni le code, ni la pile du moteur ;
  l'application arrête aussi la page entière au-delà de 1 Gio ;
- **plafond de temps tenu par l'hôte, pas par le module** : 8 s, au-delà desquelles la fenêtre et son processus sont détruits, même occupés ;
  il n'y a pas de quota de CPU comparable à celui de Linux ;
- **processus séparé** (jamais le processus principal ni un fil de celui-ci), **détruit après chaque lecture** ;
- **entrée bornée** : 16 Mio, et 16 Mio + 1 octet est refusé (`INPUT_LIMIT`) ; sortie bornée à 8 Mio ;
- **aucun repli non confiné** : module absent, altéré, avec un import, sans plafond de mémoire, ou qui piège à la sonde →
  statut `COMPONENT_*` / `LIMITS_UNAVAILABLE` / `PROBE_FAILED`, jamais une lecture sans ces plafonds.

La décision 11A (Bubblewrap obligatoire, sans repli) **reste vraie et limitée à Linux** ; D-57 est une décision distincte pour
Windows. Le module n'utilise pas WASI : l'hôte WASI de Node a planté (SIGSEGV) dès 8 Mio d'entrée dans l'essai de conception ;
l'hôte écrit lui-même la section dans la mémoire du module.

**Parité avec le lecteur Linux qualifié (D-57 : exigée).** La cause d'écart constatée à la conception était la largeur de
pointeur : `FileNodeChunkReference::data_location()`/`data_size()` (`stp_value as usize`, `cb_value as usize`, et les
accesseurs de `FileChunkReference64`/`64x32`) tronquaient des valeurs de 64 bits en 32 bits, si bien que le module acceptait
des fichiers malformés que le natif refuse. Le correctif est un patch du parseur, `scripts/components/one/patches/pointer-width-conversions.patch`
(MPL-2.0, publié avec les sources, appliqué au build avec contrôle des empreintes avant/après). Sur 12 000 mutants déterministes
(graines 123456789 et 987654321), le module sans le patch s'écartait du natif sur 89 ; avec le patch, **0 écart** (même sortie
octet pour octet, donc même code d'erreur) ; le natif patché rend les mêmes résultats que le natif d'origine sur 14 007 entrées.

Reproduire : `node scripts/one/prepare-wasm.mjs --rustc <rustc 1.90.0>` (seul accès réseau, archive épinglée dans
`scripts/one/wasm-toolchain.json`), puis `node scripts/one/build.mjs --target wasm --cargo … --rustc …` (hors ligne) vers
`build/one/win32-x64` ; `npx vitest run tests/unit/one-wasm-component.test.ts tests/unit/one-wasm-parity.test.ts`.
Mesures et limites de cette tranche : `git show fb9fcbcf9:docs/chantiers/ONE-W3B-WASM.md`.
