# ONE-W3B-WASM — Lecteur OneNote sous Windows, voie C : lecteur WebAssembly sans import (tranche W3b)

- **Branche** : `claude/one-w3b-wasm` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-23 à UC-28 (import et aperçu OneNote)
- **État** : lancé le 2026-10-27 par ORCH (vague 46). **Décision D-57 du propriétaire** : voie « C d'abord, A si nécessaire » ; le moteur d'exécution n'est pas une frontière du système (niveau accepté pour ONE sous Windows, texte de limite au guide, décision distincte de 11A qui reste limitée à Linux) ; **parité du parseur exigée** (correctif des conversions du natif, pas d'écart accepté). Décision D-55 (extensions à code : inchangée).
- **Estimation** [H] : 10 à 22 $ (`docs/conception/ONE_WINDOWS_2026-10-27.md` §5 W3b). Arrête et écris l'état en tête de cette fiche à 33 $.

## Mission

Lis `CLAUDE.md`, **`docs/conception/ONE_WINDOWS_2026-10-27.md` en entier** (essai exécuté ; annexes A et B = le code jetable de l'essai, à reprendre proprement), `docs/chantiers/CONC-ONE-WIN.md`, `docs/chantiers/CORR-ONE-ENGINE.md`, `docs/chantiers/CORR-ONE-DOCS.md`, `docs/formats/LECTEUR_ONE.md`, `docs/formats/COMPOSANTS_FACULTATIFS.md`, `docs/DEPENDENCIES.md`, `docs/conception/PLAN_WINDOWS_2026-10-27.md` (lot W3), puis le code : `scripts/one/**`, `scripts/components/one/**`, `src/core/documents/one.ts`, `src/backend/modules/documents/one.ts`, `src/backend/util/one-isolation.ts`, `tests/unit/one-*.test.ts`, `tests/unit/formats-matrix.test.ts`.

Préparation d'un conteneur neuf (`CLAUDE.md` + conception) : `apt-get update -qq && apt-get install -y -qq bubblewrap`, `rustup toolchain install 1.90.0 --profile minimal` puis `rustup target add wasm32-unknown-unknown --toolchain 1.90.0`, `node scripts/one/build.mjs --cargo … --rustc …` (voir ce que font les sessions V13), `npm ci --ignore-scripts`.

À faire, dans cet ordre :
1. **Essais d'abord, constatés rouges** (§5 W3b) : (1) le contrat accepte `osLimits.kind: 'wasm-memory'` ; (2) `loadComponent` accepte `win32-x64` avec un manifeste wasm ; (3) le module lu à travers l'hôte rend les attendus des **sept fichiers fictifs** ; (4) piège mémoire → échec fermé ; (5) délai dépassé → arrêt du processus hôte ; (6) module avec **un import** (fabriqué) → refusé à la vérification du manifeste, **avant** toute instanciation ; (7) module d'une empreinte différente → refusé ; (8) corpus de fuzz déterministe (graine fixe) : aucune panique de l'hôte, aucun piège non traité ; (9) **parité** : sur le corpus de mutants de l'essai (graines 123456789 et 987654321, et au moins 10 000 mutants au total), **aucun écart non expliqué** entre le natif Linux qualifié et le module (le natif refuse ⇔ le module refuse, même code d'erreur).
2. **Parité du parseur (D-57 : exigée)** : établis **quelle conversion** (`as usize` de valeurs 64 bits, voir `onestore/shared/file_blob.rs:92-93,113` et les autres dizaines d'occurrences de `engine/crates/parser/src/`) fait refuser le natif 64 bits (`UnexpectedEof`) alors que la cible 32 bits accepte ; corrige par des conversions vérifiées (`usize::try_from`) dans un **patch du parseur** sous `scripts/components/one/patches/` (même licence MPL-2.0, publié avec les sources comme le patch existant) ; **requalifie sur Linux** : les essais ONE existants, les sept fichiers et le corpus restent aux mêmes résultats (le natif ne doit pas devenir plus permissif ni refuser un fichier valide). Si le patch change un résultat qualifié, **arrête** et écris-le en « Demandes ».
3. **Construction du module** : forme 2 de la conception (bibliothèque `wasm32-unknown-unknown`, **zéro import**, l'hôte écrit les octets dans la mémoire du module ; **pas de WASI** : Node plante dès 8 Mio d'entrée par `fd_read`) ; plafond de mémoire dans le module (`--max-memory=536870912`) ; chaîne épinglée hors ligne : ajoute l'épinglage du composant `rust-std` pour `wasm32-unknown-unknown` (URL, SHA-256) dans un fichier `scripts/one/wasm-toolchain.json` comme pour la cible Windows existante ; la construction du produit reste **hors ligne** après épinglage ; licences des composants ajoutés sous `scripts/components/one/licenses/`.
4. **Hôte** : **processus séparé** (`utilityProcess` d'Electron ou `child_process.fork`, jamais le processus principal ni un Worker de celui-ci) ; plafond de temps de 8 s comme aujourd'hui ; processus détruit après chaque lecture ; échec fermé sur piège, sur dépassement, sur entrée de plus de 16 Mio (`INPUT_LIMIT`) ; **aucun repli non confiné** (Q4) : module invalide ou absent → statut `COMPONENT_*`/`SANDBOX_UNAVAILABLE`, jamais une lecture sans plafonds. **Mesure le comportement dans le Node de l'Electron du dépôt** (version annoncée 44.7.0 ; points ouverts de la conception) : lecture d'une entrée de 16 Mio et refus à 16 Mio + 1, sans plantage ; écris le résultat.
5. **Contrat et chargement** : `src/core/documents/one.ts` (nouvelle valeur `osLimits.kind: 'wasm-memory'`, triple), `src/backend/modules/documents/one.ts` (chemin wasm par plateforme ; le chemin Bubblewrap de Linux **ne change pas**, `one-isolation.ts` inchangé en principe). **La levée de l'inactivité de ONE sous Windows n'est PAS dans cette tranche** (W3d, après la recette hébergée W1) : sous Windows, le lecteur reste inactif ; le chemin wasm est exercé par des essais qui passent la plateforme en **paramètre** de la fonction interne (jamais par une variable d'environnement de contournement dans le produit).
6. **Texte de limite au guide** (D-57, Q5) : dans `docs/formats/LECTEUR_ONE.md` et `docs/formats/COMPOSANTS_FACULTATIFS.md`, une section « Windows » qui dit sans l'édulcorer : le moteur d'exécution WebAssembly n'est **pas** une frontière du système d'exploitation (un défaut du moteur serait une évasion) ; plafond de mémoire dans le module, plafond de temps par l'hôte ; module sans aucun import ; 11A (Bubblewrap obligatoire) reste vraie et limitée à Linux.
7. **Relecture adversariale de ton propre diff** (une seule) ; ne touche ni à `qualification-one-windows.yml`, ni à `electron-builder.yml`, ni à `formats-matrix.test.ts` (W3c/W3d).

Preuve : essais rouges puis verts, sorties citées (mesures : temps, mémoire, nombre de mutants, écarts) ; `npm run typecheck` des deux projets ; lint des frontières ; `one-*`, `documents-one*`, `formats-matrix`, `migrations-frozen`, essais du composant ; e2e `documents-one*.spec.ts` rejoués en deux passes après `node scripts/build.mjs` (Linux, Bubblewrap : **inchangés**). **Statut visé : « construit et qualifié sous Linux (module et hôte), non exécuté sous Windows »** ; jamais « vérifié sous Windows » (aucun poste Windows ici).

**Hors mission** : W3c (rejeu hébergé et sort de `qualification-one-windows.yml`), W3d (installateur, levée de l'inactivité, exception de `formats-matrix`), W3e (recette humaine), voie A (lanceur AppContainer).

## Fichiers attribués (seuls modifiables)

- `scripts/one/**` (cible wasm, `lib.rs`, `wasm-toolchain.json`, construction), `scripts/components/one/**` (patch de conversions, licences ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/core/documents/one.ts`, `src/backend/modules/documents/one.ts` (uniquement le contrat et le chemin wasm ; passage accordé le 2026-10-27 par ORCH, P-6), `src/backend/util/one-wasm-host.ts` (nouveau)
- `tests/unit/one-wasm-*.test.ts` (nouveaux), `tests/unit/one-*.test.ts` existants (uniquement ce que le contrat élargi change)
- `docs/formats/LECTEUR_ONE.md`, `docs/formats/COMPOSANTS_FACULTATIFS.md`, `docs/DEPENDENCIES.md` (uniquement la section Windows / les composants ajoutés)
- `docs/chantiers/ONE-W3B-WASM.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après D-57 et `docs/conception/ONE_WINDOWS_2026-10-27.md` §5.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.

