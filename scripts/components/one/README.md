# Provenance du composant ONE

L'exception MPL est limitée à `onenote_parser` et `onenote_parser-macros` 2.0.0,
révision `fa4d7a044324af3bfe68727704a9789a08b36a3c` du dépôt
https://github.com/msiemens/onenote.rs (source effective épinglée indiquée
dans la fiche de livraison). Les empreintes exactes sont dans
`manifest-source.json` et `sources/cargo-dependencies.json`. Le code amont livré
porte sa licence MPL-2.0 intégrale ; le seul patch retire l'impression Debug de
FileNode invalide. Les octets avant/après, le patch et les sources effectives
complètes des deux crates sont disponibles sans téléchargement séparé.

Un second patch, `patches/pointer-width-conversions.patch` (MPL-2.0), rend le parseur indépendant de la largeur de pointeur
(conversions `usize::try_from` à la place de `as usize` pour des valeurs 64 bits) afin que le module WebAssembly 32 bits refuse
ce que le binaire 64 bits refuse. Il s'applique à l'archive ci-dessus au moment de la construction (`stage: "build"` dans
`manifest-source.json`, empreintes avant/après vérifiées) ; l'archive reste donc inchangée et le patch est publié avec les
sources. Les notices de la bibliothèque standard `wasm32-unknown-unknown` sont sous `licenses/rust-std-wasm32-1.90.0/`.

L'archive `sources/onenote-parser-fa4d7a0-patched.tar.gz` contient le workspace
source nécessaire des deux crates, licences et manifests. Les macros procédurales
et les entrées auxquelles elles s'appliquent sont fournies sous MPL : ce sont les
sources préférées pour modifier les expansions générées. Elles ne s'appliquent
pas aux fichiers métier propriétaires de Project OS. MPL 2.0 §§3.1–3.4 autorise
le Larger Work sous d'autres conditions, y compris commerciales, en conservant
la disponibilité des sources couvertes, leur licence et leurs notices ; aucune
restriction supplémentaire n'est imposée sur ces fichiers couverts.

`sources/cargo-vendor-locked.tar.gz` fournit les sources de toutes les dépendances
registry verrouillées, avec leurs contrôles `.cargo-checksum.json`. Le graphe de
62 crates inclut les dépendances conditionnelles Windows : il est volontairement
plus large que les seuls objets liés sur Linux. Chaque entrée donne son identité,
licence déclarée, archive, SHA-256, révision pour les deux crates MPL et notices.
Les 60 autres crates sont permissives. Les alternatives MIT sont retenues lorsqu'elles
existent ; les clauses supplémentaires BSD-3-Clause d'encoding_rs et Unicode-3.0
d'unicode-ident sont conservées. ryu peut être utilisé sous Apache-2.0 ; foldhash
sous Zlib. Tous les textes fournis, y compris les alternatives, sont conservés.
libc 0.2.177 et windows-sys 0.61.2 sont MIT OU Apache-2.0, windows-link 0.2.1 aussi.

`licenses/rust-std-1.90.0/` fournit COPYRIGHT-library.html et les textes de licence
du runtime Rust distribué dans l'exécutable. Le compilateur n'est pas redistribué.
Les bibliothèques système liées dynamiquement ne sont pas copiées. La qualification
Windows, y compris sa liaison et ses quotas, reste à exécuter sur cette plateforme.

`sources/build.json` est généré au build et contient compilateur, contrôles natifs,
plafonds et référence au graphe. Les archives ne contiennent ni corpus personnel,
ni répertoire de quarantaine, ni compilateur, ni cache utilisateur. La seule sonde
distribuée est écrite entièrement à partir des constantes fictives du générateur.
