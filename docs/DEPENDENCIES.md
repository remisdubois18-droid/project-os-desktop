# Dépendances, licences et modèles IA

Contrôle automatique : `npm run licenses` (licences permissives reconnues, avec la seule exception ONE ciblée décrite ci-dessous).
Versions exactes de ce qui est livré : la liste des composants produite à chaque construction (dernière section) ; les tableaux
ci-dessous gardent la version relue au moment de l'adoption.
Les modèles de transcription locale optionnelle Whisper et Silero sont inventoriés plus bas ; leur présence ne vaut pas qualification de qualité ou de vitesse.

## Composants distribués dans le logiciel

### Lecteur ONE : exception ciblée du 13 octobre 2026

Le propriétaire autorise uniquement `onenote_parser` et `onenote_parser-macros`
2.0.0 sous MPL-2.0, révision amont
`fa4d7a044324af3bfe68727704a9789a08b36a3c` de
<https://github.com/msiemens/onenote.rs>. Le lecteur existant est compilé sans
`native-fs` ni `onepkg`. Seul changement amont : suppression du `println!` de
diagnostic dans `crates/parser/src/onestore/desktop/file_node/mod.rs`, avec erreur
de parsing inchangée. Patch SHA-256
`ee162f93eb6984c2710e57e5e4673bd036f370a504e8c0c14efe47019382e2a4`.

Le composant distribué fournit `licenses/MPL-2.0.txt` (SHA-256
`1f256ecad192880510e84ad60474eab7589218784b9a50bc7ceee34c2b91f1d5`),
les sources correspondantes modifiées dans
`sources/onenote-parser-fa4d7a0-patched.tar.gz` (SHA-256
`52b709fdf18d7d28a2fcdf2ce9a72593b483dbb589ee3ba31d74e4b2c84ff6ca`),
les sources des macros, le patch, le lockfile et la recette de construction.
`sources/cargo-dependencies.json` inventorie les 62 packages du graphe : version,
licence, origine, checksum verrouillé et emplacement des sources et notices.
Voie Windows (WebAssembly, D-57) : un second patch du parseur, `patches/pointer-width-conversions.patch` (SHA-256
`23ff9a05a51bae37c24869f2fe7cad11349826217aad05ba7d53b135c85a6d35`, MPL-2.0, publié avec les sources et appliqué au build avec contrôle des empreintes avant/après dans
`manifest-source.json`), remplace des conversions `as usize` de valeurs 64 bits par des conversions vérifiées ; les résultats
64 bits sont inchangés. Le module est compilé avec le composant `rust-std` de `wasm32-unknown-unknown` 1.90.0 (épinglé dans
`scripts/one/wasm-toolchain.json`, SHA-256 `cbcd4ea55884e9c3d8d72e1497c70e9ed18c4a824d4d0f049006a245229d11af`, identique à celui du
manifeste signé du canal) ; ses notices (COPYRIGHT, LICENSE-APACHE, LICENSE-MIT) sont sous `licenses/rust-std-wasm32-1.90.0/`,
la bibliothèque `dlmalloc` étant déjà inventoriée dans `licenses/rust-std-1.90.0/COPYRIGHT-library.html`. Aucune dépendance
Cargo n'est ajoutée : le graphe de 62 packages et son verrouillage sont inchangés (variante `scripts/one/wasm/Cargo.lock` : mêmes
versions, sans libc ni windows-sys).

Les dépendances restantes restent soumises à des licences permissives ; Zlib et
Unicode-3.0 sont vérifiées dans les notices locales et reconnues seulement pour
ce composant. L'ancienne écriture `MIT/Apache-2.0` de core_detect 1.0.0 est
interprétée sous MIT ou Apache-2.0 uniquement au checksum audité.

La MPL §3.3 autorise l'intégration dans un logiciel propriétaire plus large.
Ses §3.1–3.2 imposent la source couverte correspondante, accessible sous MPL,
et l'information du destinataire ; §3.4 impose le maintien des notices ; §3.5
autorise vente et support au nom du distributeur. Les fichiers distincts de
Project OS conservent leur statut propriétaire. Aucune interdiction générale
de redistribution du produit ne restreint les droits MPL sur les sources
couvertes. La fourniture locale des sources évite de dépendre d'un dépôt privé
ou d'une disponibilité réseau. Toute modification future de fichiers couverts
doit rester dans cet inventaire et dans les sources livrées.

`PERMISSIVE` n'inclut toujours pas MPL-2.0. Les contrôles refusent une autre
identité MPL, une autre version/révision, une source ou notice absente/altérée.
Les empreintes des manifestes sont figées dans le programme construit ; un
manifeste auto-réécrit ne peut pas qualifier un composant à l'exécution. Cette
exception juridique ne constitue aucune preuve de compatibilité ONE : les
capacités sont documentées séparément dans `docs/formats/LECTEUR_ONE.md`.

Prérequis du système (décision 11A, 2026-10-15) : sous Linux, le lecteur ONE ne
s'exécute que confiné par Bubblewrap (`/usr/bin/bwrap`, paquet « bubblewrap »,
LGPL-2.0-or-later), comme le lecteur ODB. Bubblewrap n'est ni copié ni livré par
Project OS : il est appelé comme programme séparé du système, ce qui n'emporte
aucune obligation de redistribution pour le produit.

### SheetJS Community Edition : export XLSB local

Version officielle 0.20.3, Apache-2.0, sans dépendances runtime npm. Source
<https://git.sheetjs.com/sheetjs/sheetjs.git>, tag `v0.20.3`, objet de tag
`f30a4dfd4c994f2c1ce57f6cb0281917bca76e7f`, commit
`8a7cfd47bde8258c0d91df6a737bf0136699cdf8`. Le tag n'est pas signé.
La provenance repose sur le transport HTTPS officiel avec vérification TLS
et les empreintes figées, sans affirmation de signature cryptographique.
Le CDN a refusé le téléchargement dans cette session ; la récupération réelle
provient de Git officiel, vers lequel renvoie le README GitHub de SheetJS.

La distribution `xlsx.mjs` est conservée intacte (SHA-256
`1a0fb062ee9781b13f6687371b202aaefc53b6ce55b530c027e01f9c087b77db`),
avec LICENSE (SHA-256
`4d2a38ac35cda06a555c84074a819d413339cd3691b822cae50f8f322fe01f64`),
avis SheetJS et provenance. Aucun fichier NOTICE racine n'existe dans ce tag.
La passerelle `worker.mjs` est un fichier Project OS distinct, pas une modification
de SheetJS ; son identité est également figée dans le code et le contrôleur de paquet.
`node scripts/sheetjs/prepare.mjs` prépare `build/sheetjs` hors ligne à partir des
sources locales vérifiées. Les six fichiers préparés sont livrés dans
`resources/sheetjs`, sans cache de téléchargement ni besoin réseau à l'utilisation.
Depuis le 2026-10-14, `npm run build` les prépare à chaque construction et le contrôle
du paquet les exige.

Exécution (SAP-06, audit du 21/12/2026) : dans l'application, la conversion tourne dans une fenêtre
cachée **en bac à sable** (`src/main/sealed-page.ts`, `src/main/received-file-hosts.ts`), sans Node, sans
réseau et sans accès aux fichiers. Elle reçoit les octets du classeur, jamais un chemin, et rend des
octets que la partie locale recontrôle. Délai de 30 s, mémoire plafonnée, aucun dossier de travail. Le
moteur et `worker.mjs` ne sont servis à cette page que si leurs empreintes sont celles de l'application.
Sous Node (essais), la même conversion tourne dans un processus séparé, sous le modèle de permissions
de Node.

Apache-2.0 permet l'intégration commerciale propriétaire sous réserve de conserver
le texte de licence, les notices pertinentes et les indications de modifications
éventuelles. Les copies amont intactes conservent leurs mentions ; leurs espaces
et sauts de ligne d'origine ne sont pas corrigés au détriment des empreintes.
La compatibilité et les pertes sont établies séparément : profil XLSX/XLTX borné,
formules refusées, contrôles de valeurs et structures, ouverture LibreOffice réelle,
aucune qualification Excel déduite de la licence.

### Autres composants

Le code applicatif est regroupé par esbuild/Vite. Les composants optionnels natifs
et de transcription conservent leurs ressources et notices propres décrites ci-dessous.

| Composant | Version | Licence | Rôle | Revue |
|---|---|---|---|---|
| Electron (Chromium + Node) | 44.13.3 | MIT (+ licences Chromium fournies dans `LICENSES.chromium.html`) | Shell desktop — épinglé exactement (politique « versions fixées exactement ») ; montée 44.4.5 → 44.7.0 pour les backports de correctifs amont (SEC-H-4, décision propriétaire actée) ; 44.7.0 → 44.10.2 (même majeure) le 2026-11-04 pour GHSA-jr5w-w6x2-84p9 (certificats intermédiaires eMudhra, faille haute), chantier MAJ-DEPENDANCES-SECURITE (D-144) ; 44.10.2 → 44.13.0 (même majeure, même Chromium 152.0.7977.169, Node 24.24.0, quatre correctifs de sécurité de FFmpeg) le 2026-12-16, OPS-N03 de l'audit du 16/12 (chantier B8) ; 44.13.0 → 44.13.2 (même Chromium, trois correctifs FFmpeg de plus) le 2026-12-17, chantier F4 (D-387) ; 44.13.2 → 44.13.3 (même Chromium, un correctif FFmpeg de plus : lecture Ogg) le 2026-12-21, audit du 21/12 (EFC-05), Dependabot le signale dans une demande à part, rouge par construction : il se monte à la main avec ses sources. Branche 44 corrigée jusqu'au 2027-03-02 environ ; suivi par Dependabot (`.github/dependabot.yml`) | 2026-12-16 |
| Dictionnaires Hunspell du correcteur (`fr-FR-3-0.bdic`, `en-US-10-1.bdic`, archive `hunspell_dictionaries.zip` d'Electron v44.10.2) | Electron 44.10.2 | fr-FR : MPL-2.0 (Dicollecte/Grammalecte) ; en-US : licence SCOWL (permissive) ; avis des auteurs, texte de la MPL 2.0 et textes de l'archive livrés à côté | **Données distribuées** dans `resources/dictionaries` (SEC-03, audit du 2026-12-11) : le correcteur ne télécharge plus rien chez Google ; fichiers non modifiés, empreintes dans `resources/dictionaries/NOTICE.txt` ; copyleft MPL limité aux fichiers eux-mêmes | 2026-12-11 |
| React, React DOM, scheduler | 19.3 / 0.28 | MIT | Interface | 2026-09-26 |
| zod | 4.6.7 | MIT | Validation des contrats ; 4.6.5 → 4.6.7 le 2026-11-04 (GHSA-mrhx-c7xc-m3w5, mémoire sur collections bornées surdimensionnées, faille haute) | 2026-11-04 |
| better-sqlite3-multiple-ciphers (SQLite 3.54.1 avec SQLite3 Multiple Ciphers 2.7.1) | 13.2.0 | MIT (paquet) ; SQLite : domaine public ; SQLite3 Multiple Ciphers : MIT | Base locale **chiffrée** (D-315, constat SEC-01) : remplace `node:sqlite`, qui ne chiffre pas ; seul `backend/db/sqlite.ts` l'importe ; module natif N-API précompilé fourni par le paquet npm (aucune compilation, indépendant de la version d'Electron), embarqué dans `resources/sqlite` et contrôlé par `scripts/check-package.mjs` | 2026-12-14 |
| koffi | 3.5.1 | MIT (sources liées `node-addon-api` et `node-api-headers` : MIT) | Appel des fonctions d'identification de Windows (`secur32.dll`) auprès d'un proxy (D-749) ; module natif N-API précompilé du paquet `@koromix/koffi-win32-x64`, embarqué dans `resources/koffi`, contrôlé par `scripts/check-package.mjs` et par empreinte avant chargement ; son JavaScript n'est pas employé. Seul `backend/util/windows-login.ts` s'en sert | 2026-12-27 |
| lucide-react | 1.52.0 | ISC (icônes dérivées de Feather : MIT, dans le même fichier de licence) | Icônes du menu et des pages (Q-22) ; seul `renderer/components/icons.tsx` l'importe | 2026-10-06 |
| Node.js pour Windows (`node.exe`) | 24.24.0 | MIT (texte joint) | Petit serveur d'équipe (D-541) seulement, à part de l'application : exécutable officiel non modifié, fixé par son empreinte dans `scripts/build-team-server.mjs` | 2026-12-24 |
| node-diff3 | 3.2.1 | MIT | Fusion à trois points du brouillon partagé (R-48, lot L4) ; noyau ou backend | 2026-10-06 |
| fflate | 0.8.4 | MIT | Réduit les envois de l'équipe avant leur chiffrement (D-683), avec les mêmes octets sur tout ordinateur ; sans dépendance ; seul `backend/modules/team/keys/compact.ts` l'importe. Sa version fait partie du format : ne pas la monter seule | 2026-12-27 |
| imapflow (+ 24 dépendances) | 2.2.6 | MIT ; dépendances MIT ou ISC, `@zone-eu/mailsplit` sous « MIT OR EUPL-1.1+ » (utilisé sous MIT) | Client IMAP des connecteurs de messagerie ; seul `backend/modules/connectors/` l'importe | 2026-10-06 |
| ~~nodemailer~~ | — | — | **Retiré le 2026-12-15** (audit INT-04, US-021, D-353) : jamais importé (le client SMTP du projet, `mail-wire.ts`, est gardé sur réponse M-18 : la bibliothèque remettait le message aux destinataires acceptés quand un autre est refusé, contraire au « tout ou rien ») ; `npm ls nodemailer` vide ; plus permis nulle part (`scripts/dependency-scopes.mjs`). La revue Q-23 ci-dessous le cite encore : texte daté, laissé tel quel | 2026-12-15 |
| pdfjs-dist | 6.4.299 | Apache-2.0 | **Distribué (SCR-E5c, D-42), regroupé dans `dist/` par la construction ; déclaré en `devDependencies` depuis D-226** (déclaré en `dependencies`, il était copié une seconde fois dans `app.asar` et l’inspection du paquet refusait l’installateur ; garde `tests/unit/paquet-sans-dependance-execution.test.ts`) : rend une diapositive à la fois (PDF dérivé par LibreOffice facultatif) en image fixe dans la console de séance ; seul `renderer/components/viewer/` l'importe (moteur de rendu partagé par la console de séance et par la visionneuse de l'onglet Documents, B1-VISIONNEUSE-DOCUMENTS, D-59 ; même paquet, même licence, aucune dépendance nouvelle ; poids de l'interface regroupée avant et après le déplacement, mesuré le 2026-10-28 par `node scripts/build.mjs` : `index.js` 2 416 425 → 2 417 120 octets, worker inchangé à 1 264 342 octets) ; poids mesuré par E5a : +1,62 Mio (module +0,41 Mio, worker 1,21 Mio en fichier séparé, chargé depuis `file:`) ; sa dépendance facultative `@napi-rs/canvas` (binaires natifs, MIT) est installée par `npm ci` mais **jamais regroupée ni livrée** (exclue de la fermeture dans `scripts/licences-lib.mjs`, `NOT_BUNDLED`) ; voir `git show fb9fcbcf9:docs/revue/ESSAI_PDFJS_2026-10-26.md`. Contient core-js, le décodeur Brotli et qcms (MIT), déclarés dans `scripts/contenus-paquets.mjs` (D-1520) | 2026-10-26 |
| echarts (+ zrender, tslib) | 6.1.0 (zrender 6.1.0, tslib 2.3.0) | Apache-2.0 (echarts, `NOTICE` livré ; contient du code de d3 sous BSD-3-Clause, `licenses/LICENSE-d3` livré) ; zrender BSD-3-Clause ; tslib 0BSD | **Distribué (BAO-6, D-255), regroupé dans `dist/`, déclaré en `devDependencies`** : graphiques en barres (onglet « Budget », encart « Budget » du tableau de bord, avancement du portefeuille) ; import découpé et français dans le seul `renderer/components/chart/echarts-setup.ts`, chargé à la demande (morceau séparé) ; voir la revue BAO-6 ci-dessous | 2026-11-18 |
| SVAR React Gantt `@svar-ui/react-gantt` (+ 30 copies de dépendances : 24 paquets `@svar-ui/*`, dont `lib-react` et `lib-dom` en deux versions, et `date-fns`) | 2.8.3 | MIT (édition gratuite ; texte lu dans le paquet installé, revue ci-dessous) ; toutes les dépendances MIT | Vue Gantt du Planning (BAO-3, D-255, D-256) ; **déclaré en `devDependencies`** comme pdfjs-dist (D-226) ; seul `renderer/features/projects/gantt/` l'importe ; aucune fonction de l'édition PRO employée (chemin critique et marges calculés par le noyau, `core/domain/critical-path.ts`) | 2026-11-18 |
| Lexical `lexical`, `@lexical/rich-text`, `@lexical/list`, `@lexical/history` (+ 10 dépendances : 8 paquets `@lexical/*`, `@preact/signals-core`, `@types/trusted-types`) | 0.53.0 (signals-core 1.14.5, trusted-types 2.0.7) | MIT (texte lu dans chaque paquet installé, revue ci-dessous) ; toutes les dépendances MIT | Éditeur de texte riche de la description d'une carte (EDITEUR, D-255, D-258) ; **déclaré en `devDependencies`** comme pdfjs-dist (D-226) ; seul `renderer/components/rich-editor/` l'importe ; ni `@lexical/react`, ni `@lexical/link`, ni `@lexical/markdown`, ni `@lexical/yjs` installés | 2026-11-19 |
| React Flow `@xyflow/react` (+ 19 dépendances : `@xyflow/system`, `zustand`, `use-sync-external-store`, `classcat`, neuf paquets d3, six `@types/d3-*`) | 12.12.1 (`@xyflow/system` 0.0.84) | MIT (texte lu dans le paquet installé, revue ci-dessous) ; dépendances MIT, ISC (huit paquets d3) et BSD-3-Clause (`d3-ease`) | Canevas des schémas : carte d'idées et procédure (SCHEMAS, D-255, D-258) ; **déclaré en `devDependencies`** comme pdfjs-dist (D-226) ; seul `renderer/components/diagram/` l'importe, avec sa feuille `dist/style.css` (aucune police, aucune adresse) ; le format de la brique n'est jamais rangé (modèle du produit, `core/diagrams/`) | 2026-11-19 |
| dagre `@dagrejs/dagre` (+ `@dagrejs/graphlib`) | 3.1.3 (`@dagrejs/graphlib` 4.0.6) | MIT (texte lu dans le paquet installé, revue ci-dessous) | Disposition automatique des schémas (arbre de la carte d'idées, procédure de gauche à droite) ; **déclaré en `devDependencies`** ; seul `renderer/components/diagram/` l'importe ; les positions calculées sont rangées dans le modèle du produit | 2026-11-19 |
| Liste française de 2 048 mots de BIP-39 (`bip-0039/french.txt` du dépôt `bitcoin/bips`, la même que dans `trezor/python-mnemonic`) | fichier d'empreinte SHA-256 `ebc3959ab7801a1df6bac4fa7d970652f1df76b683cd2f4003c941c63d517e59` | MIT (« Copyright (c) 2013-2016 Pavol Rusnak » ; avis repris dans `resources/LOGICIELS-LIBRES.txt`) | Mots de la clé de secours à imprimer (D-485, question 4) : liste seule, recopiée dans `src/backend/workspace/recovery-words.ts` ; ni code ni paquet ; ordre figé, contrôlé par `tests/unit/cle-de-secours.test.ts` | 2026-12-22 |

**Revue du 2026-10-06 (décision Q-23 du propriétaire : bibliothèques reprises si on a le droit de les utiliser et
qu'elles sont reconnues ; rapport `coordination/reponses/REP-20261006-1347-R-52-Q23.md`).** Faits vérifiés par la
coordination dans le pré-câblage :
- versions et licences lues sur le registre npm et dans les paquets installés ; `npm run licenses` contrôle toute la
  fermeture des dépendances de chaque composant distribué : ordinaires, facultatives et pairs installées, chaque copie
  installée (sauf celles d'`electron`, qui servent à télécharger son binaire) ; `MIT-0` ajouté à la liste des licences
  permissives ; expression SPDX lue avec ses parenthèses (`AND` avant `OR`, `WITH` examiné à la main) ; règles
  communes dans `scripts/licences-lib.mjs` (revue Q23-1, Q23-2) ;
- **contrôle après regroupement** (`scripts/bundle-net.mjs`, appelé par `scripts/build.mjs` ; revues Q23-3, Q23B-1 à
  Q23B-3) : tout paquet de `node_modules` regroupé dans le processus principal, le preload, l'interface (Vite) et les
  deux entrées du point (`git show 2eb71cdc4^:src/backend/point-admin/launcher.ts` (retiré), `cli.ts`, analysées avec les options de
  `git show a2534fbfa^:scripts/build-point.mjs` (retiré), sans écriture) doit appartenir à cette fermeture, sous licence permissive ; un import
  direct depuis `src/` doit être permis à la couche de l'importateur et, pour une bibliothèque à portée, au fichier
  importateur (`scripts/dependency-scopes.mjs`), quelle que soit la forme d'import ; la construction échoue sinon ;
- **avis de licence** (revue Q23-4) : `dist/THIRD_PARTY_NOTICES.txt`, écrit à chaque construction avec le texte de
  licence et fichiers `NOTICE` de chaque paquet regroupé (branche MIT pour une double licence), empaqueté avec `dist/`
  (dans `app.asar`) ; Electron et Chromium gardent leurs fichiers à côté de l'exécutable ;
- `npm audit` : aucune alerte nouvelle (les 10 alertes existantes concernent les outils de construction) ;
- (revue datée du 2026-10-06 ; nodemailer, cité ci-dessous, a été retiré le 2026-12-15, D-353)
- publications récentes : lucide-react 2026-10-04, imapflow 2026-10-06, nodemailer 2026-10-05, node-diff3 2026-06-03 ;
- assemblage : imapflow, nodemailer et node-diff3 regroupés par esbuild dans un essai (format CommonJS, Node 22),
  chargés et appelés sans erreur ; environ 2,2 Mo de plus pour le processus principal quand la messagerie les importe ;
  lucide-react : seules les icônes importées entrent dans le paquet de l'interface ;
- types : publiés par les quatre paquets (nodemailer 10 publie les siens ; `@types/nodemailer`, ajouté puis retiré à la
  revue Q23-5, visait l'API 8.x) ; un essai de compilation des quatre imports passe ; imapflow s'emploie avec
  `logger: false` ou un journal du projet, jamais un transport pino (cassé une fois regroupé, revue Q23-7).
Réputation [H, non mesurée ici : l'API des téléchargements npm est inaccessible depuis la session] : lucide-react et
nodemailer sont parmi les bibliothèques les plus employées de leur domaine ; imapflow est publié par l'auteur de
nodemailer ; node-diff3 est petit (aucune dépendance) et entretenu. Les versions sont fixées exactement : toute montée
de version repasse par cette revue.

**Revue de SVAR React Gantt du 2026-11-18 (chantier BAO-3 ; évaluation `git show fb9fcbcf9:docs/conception/BRIQUES_LIBRES_2026-11-18.md` § 2.2,
reconfirmée sur le paquet réellement installé par `npm install --save-dev --save-exact @svar-ui/react-gantt@2.8.3`).**
- **Version épinglée** : 2.8.3 exactement (publiée le 2026-11-17, dernière version au registre le 2026-11-18 ; même version
  que l'évaluation, aucune raison d'en choisir une autre). Intégrité npm `sha512-8dVJwjvertuYThof82IVL70UAuxfQ0m8pX4RWlyBs330sN5GeTy9WlPnSn0tkYJDOQ3ZAAGkyeU66NBoL5VNtA==`.
- **Licence lue** : `node_modules/@svar-ui/react-gantt/license.txt`, « MIT License », « Copyright (c) 2025 XB Software
  Sp. z o.o », texte MIT standard ; SHA-256 `fea7a9fb3122f697765242e0e61c9313024b10c82f5cc1ea8d67e7f63de899d6` ; champ
  `license` du `package.json` : `MIT`. Aucune clause ajoutée, aucune mention à afficher à l'écran.
- **Licences transitives** (lues dans chaque `package.json` installé ; `npm run licenses` contrôle la fermeture) : 31 copies
  installées, **toutes MIT** — `@svar-ui/` comments-locales 2.6.2, core-locales 2.6.2, editor-locales 2.7.0,
  filter-locales 2.6.2, filter-store 2.6.2, gantt-data-provider 2.8.3, gantt-locales 2.8.3, gantt-store 2.8.3,
  grid-data-provider 2.7.6, grid-locales 2.7.6, grid-store 2.7.6, lib-data-provider 1.7.4, lib-dom 0.14.2 (et 0.12.2
  en trois copies imbriquées), lib-react 1.3.0 (et 1.3.1 en deux copies imbriquées), lib-state 1.10.1, react-comments
  2.6.2, react-core 2.6.2, react-editor 2.7.1, react-filter 2.6.2, react-gantt 2.8.3, react-grid 2.7.7, react-menu
  2.6.2, react-tasklist 2.6.2, react-toolbar 2.6.2, tasklist-locales 2.6.2 ; `date-fns` 3.6.0 (MIT, Sasha Koss et
  Lesha Koss). Pair : `react` et `react-dom` `>=18`, satisfait par React 19.3 du produit (aucune copie de React ajoutée).
  Fichiers de licence (compte exact, relance 1 de BAO-3) : 30 copies `@svar-ui/*` installées, soit 25 noms et 27
  `nom@version`. **15 noms** portent un `license.txt` MIT (XB Software, quatre empreintes : l'année et un point final
  changent). **10 noms (12 `nom@version`) n'en portent aucun**, leur champ `license` dit MIT : comments-locales 2.6.2,
  core-locales 2.6.2, filter-locales 2.6.2, grid-locales 2.7.6, tasklist-locales 2.6.2, grid-data-provider 2.7.6,
  lib-data-provider 1.7.4, lib-dom 0.14.2 et 0.12.2, lib-react 1.3.0 et 1.3.1, lib-state 1.10.1. Parmi eux, **7
  `nom@version` sont livrés** (regroupés dans le code construit) : core-locales 2.6.2, grid-locales 2.7.6, lib-dom 0.12.2
  et 0.14.2, lib-react 1.3.0 et 1.3.1, lib-state 1.10.1 ; les cinq autres ne sont pas regroupés et n'entrent pas dans
  l'avis. Pour ces paquets (`borrowsSvarLicense` de `scripts/licences-lib.mjs` : tout paquet `@svar-ui/*` déclaré MIT, règle
  élargie par D-387 car la liste fermée « nom@version » rendait rouge chaque montée corrective ; passage accordé à BAO-3), `dist/THIRD_PARTY_NOTICES.txt` reprend le texte MIT de XB Software lu dans
  `@svar-ui/react-gantt/license.txt` (SHA-256 `fea7a9fb…99d6`), avec la mention de cette reprise ; essais
  `tests/unit/bao3-avis-licence.test.ts` et `tests/e2e/bao3-gantt.spec.ts` (avis construit). L'écart « 7 » (fiche) /
  « 10 » (ce paragraphe) venait de là : 10 noms sans fichier installés, 7 `nom@version` sans fichier livrés.
- **Édition PRO exclue** : aucun paquet PRO ni commercial de SVAR n'est installé (garde `tests/unit/bao3-garde-licence.test.ts`
  sur `package-lock.json`). Le paquet gratuit déclare pourtant dans ses types des fonctions de l'édition PRO
  (`criticalPath`, `schedule`, `baselines`, `slack`, calendriers, export par un service en ligne `url`) et porte
  `"productTrial": true` dans son `package.json` : le code du produit n'emploie aucune de ces propriétés (même garde,
  sur les sources de `projects/gantt/`) ; chemin critique et marges viennent du noyau.
- **Polices et requêtes réseau** : la feuille complète (`@svar-ui/react-gantt/all.css`) et celle de `@svar-ui/react-core`
  chargent Open Sans et Roboto sur `cdn.svar.dev` ; les composants de thème `Willow`, `WillowDark` et `Material` de
  `@svar-ui/react-core` posent un lien vers `https://cdn.svar.dev/fonts/wxi/wx-icons.css` ; l'éditeur de
  `@svar-ui/react-editor` charge CodeMirror sur `cdn.svar.dev` et TinyMCE sur `cdnjs.cloudflare.com`. Le produit
  n'importe **que** `@svar-ui/react-gantt/style.css` (aucune `@font-face`, aucune adresse extérieure, vérifié) et le seul
  composant `Gantt` ; aucun thème, aucun éditeur. Les variables de SVAR sont redéfinies sur les jetons du produit dans
  `projects/gantt/gantt.css` ; les polices restent celles du produit. Contrôles : aucune chaîne `cdn.svar.dev` dans
  `dist/` après construction, et l'e2e de la vue relève toute requête qui ne vise pas le poste.
- **Traduction** : le Gantt n'a pas de français (`en`, `cn`) ; libellés écrits dans `projects/gantt/gantt-messages.ts`.

**Revue de Lexical du 2026-11-19 (chantier EDITEUR ; réponse du propriétaire « Lexical », D-255 ; étude
`git show fb9fcbcf9:docs/conception/EDITEUR_RICHE_2026-11-18.md` § 5.2 ; relue sur les paquets réellement installés par
`npm install --save-dev --save-exact lexical@0.53.0 @lexical/rich-text@0.53.0 @lexical/list@0.53.0 @lexical/history@0.53.0`).**
- **Version épinglée** : 0.53.0 exactement pour les quatre paquets déclarés (`npm view lexical dist-tags` le 2026-11-19 :
  `latest` 0.53.0 ; publiée le 2026-10-28). Intégrité npm (verrou) : `lexical`
  `sha512-yAJJJsIkkfKVemlxC+akk1hJR+P7Zqzch+uTAJ1Wqq6H0o0TkjjaxCyaELd8M9OzWX07f9WOU6RJSyutcVewUw==` ; `@lexical/rich-text`
  `sha512-Hz7Ari2IbuY/BEO/Q4wMToPClvOCjEoKSNdhFCJePDfdnGUVSMOXLl4SGvKgC7aQB302Pc5hTysLPuS8XwxlSw==` ; `@lexical/list`
  `sha512-wW+ufz4W40v+/fk2F98yxS8fXfmP1qOrEf5EPCmmV+lqxZ3FEPgN0JwPv8XUPF6/IaC8SyndT9eZgf4mJ1HCrQ==` ; `@lexical/history`
  `sha512-MyNM9jSVLlloKTrka+3X6tRtjAruzsSKkvezq/R/mvsjlXoxLW/6bi4QE0RZtba8Ma4ZwZs6/gpmN4O1P9T+EQ==`.
- **Paquets déclarés : quatre, moins que la fiche n'en prévoyait.** `@lexical/react` et `@lexical/link` ne sont **pas
  installés** : l'éditeur branche Lexical lui-même sur une zone React (`createEditor`, `registerRichText`, `registerList`,
  `registerHistory`) et porte son propre nœud de lien, qui n'écrit jamais d'attribut `href`. Effet mesuré sur la fermeture
  installée : 14 paquets au lieu de 35 ; `yjs`, `lib0`, `isomorphic.js`, `@floating-ui/*`, `tabbable`, `@lexical/markdown`,
  `@lexical/yjs`, `@lexical/table`, `@lexical/code-core` et `@lexical/link` ne sont plus dans `node_modules`.
- **Licence lue, paquet par paquet** (champ `license` du `package.json` installé et fichier `LICENSE` de chaque paquet) :
  les **12 paquets Lexical** — `lexical`, `@lexical/a11y`, `@lexical/clipboard`, `@lexical/dragon`, `@lexical/extension`,
  `@lexical/history`, `@lexical/html`, `@lexical/internal`, `@lexical/list`, `@lexical/rich-text`, `@lexical/selection`,
  `@lexical/utils`, tous en 0.53.0 — déclarent `MIT` et portent le **même** fichier `LICENSE` : « MIT License », « Copyright
  (c) Meta Platforms, Inc. and affiliates. », texte MIT standard, SHA-256
  `da6d3703ed11cbe42bd212c725957c98da23cbff1998c05fa4b3d976d1a58e93` (le même fichier que React, déjà livré). Aucune
  clause ajoutée, aucun brevet, aucune mention à afficher à l'écran. (12 = `lexical` et 11 paquets `@lexical/*`.)
- **Dépendances tierces** (2) : `@preact/signals-core` 1.14.5, `MIT`, « The MIT License (MIT) », « Copyright (c)
  2022-present Preact Team », SHA-256 `a11fc89e4c6b118854c7a667734a0b2e6bf2af5e45c6686de31adbccc8f3ae8d` (tiré par
  `@lexical/extension`) ; `@types/trusted-types` 2.0.7, `MIT`, « Copyright (c) Microsoft Corporation. », SHA-256
  `c2cfccb812fe482101a8f04597dfc5a9991a6b2748266c47ac91b6a5aae15383` (déclarations de types seulement, tiré par
  `@lexical/clipboard` ; aucun code exécutable). Pair **facultative** de chaque paquet Lexical : `typescript` `>=5.2`
  (outil de développement déjà présent, Apache-2.0, jamais regroupé ; `npm run licenses` le suit comme pair installée).
- **Paquets importés par le produit** : `lexical`, `@lexical/rich-text`, `@lexical/list`, `@lexical/history`, dans
  `src/renderer/components/rich-editor/` seulement (`SCOPED_EXTERNAL`, `npm run lint:boundaries`, contrôle après
  regroupement). **Jamais importés par le code du produit** : `@lexical/html`, `@lexical/clipboard` (lecture de
  `text/html` et du format interne `application/x-lexical-editor`), `@lexical/markdown`, `@lexical/yjs` ; garde
  `tests/unit/editeur-balayage.test.ts`. `@lexical/html` et `@lexical/clipboard` restent dans la fermeture parce que
  `@lexical/rich-text` et `@lexical/list` en dépendent : ils peuvent être regroupés, leur lecture de HTML est coupée par
  les gestionnaires de l'éditeur (priorité la plus haute, `text/plain` seulement).
- **Cadence** : 15 versions mineures en 12 mois (étude § 5.3), série 0.x : chaque version peut casser. Version exacte sans
  `^` ni `~` ; toute montée de version repasse par cette revue et par les essais de l'éditeur.
- **Réseau** : aucune adresse extérieure appelée par ces paquets (BAO-0 § 2.4, étude) ; aucune police, aucune feuille de
  style livrée par Lexical.
- **Paquet construit** (mesures du 2026-11-19, `node scripts/build.mjs`, Vite) : 12 paquets regroupés, tous dans le
  morceau de l'éditeur, chargé à la demande à la première fiche ouverte (`RichEditorCore-*.js`) — `lexical`,
  `@lexical/a11y`, `clipboard`, `dragon`, `extension`, `history`, `html`, `list`, `rich-text`, `selection`, `utils`, et
  `@preact/signals-core` ; `@lexical/internal` et `@types/trusted-types` n'y entrent pas. `dist/THIRD_PARTY_NOTICES.txt`
  reprend le texte MIT de chacun (« Copyright (c) Meta Platforms, Inc. and affiliates. » ; Preact Team). Aucune chaîne
  `Lexical.dev` dans `dist/` (Vite prend la version de production), ni `yjs`, ni convertisseur Markdown : essai
  `tests/e2e/editeur-produit-construit.spec.ts`. `@lexical/html` et `@lexical/clipboard` sont regroupés (tirés par
  `@lexical/rich-text`) sans être importés par le produit : aucun de leurs lecteurs de HTML n'est atteint (gestionnaires de
  l'éditeur à la priorité la plus haute, essais de collage, de dépôt et de format interne forgé dans
  `tests/e2e/editeur-description.spec.ts`).
- **Poids** (JavaScript, `gzip -9`) : premier chargement `index-*.js` 3 776 032 → 3 781 188 octets (983 556 → 985 645
  compressés, **+2,0 Kio** : le lien en lecture et la bascule) ; morceau de l'éditeur 273 545 octets (**85 341 compressés,
  83,3 Kio**), feuille 1 037 octets. L'étude annonçait +92,5 Kio avec `@lexical/react` et `@lexical/markdown`.

**Revue de React Flow et de dagre du 2026-11-19 (chantier SCHEMAS ; étude `git show fb9fcbcf9:docs/conception/SCHEMAS_2026-11-18.md` § 2.1, § 3.4,
§ 4 et § 5, reconfirmée sur les paquets réellement installés par `npm install --save-dev --save-exact --ignore-scripts
@xyflow/react@12.12.1 @dagrejs/dagre@3.1.3` ; aucun script de paquet exécuté).**
- **Versions épinglées** : `@xyflow/react` **12.12.1** exactement (dernière 12.x, du 2026-11-02 ; la 13, parue le 2026-11-16, change
  l'API et n'a pas un mois : étude § 4), intégrité npm
  `sha512-g41OHmP+GL5wDBQKpgYt8AF6RlB4CrABtiStXhCMqdItK6gPdSpsuDk8V0YtdyvIvMPTjDJvkuLkz0JbSYu5Cw==` ; `@dagrejs/dagre` **3.1.3**
  exactement, intégrité `sha512-X4aUTwOReZvthaZWOVHqlJ52/ZdhZFEM4+Lh/uR4XooUSLE6p71bcy7MPGzYnNUcNh+nj+i/qJQpCMIdQnSmrg==`.
- **Licence de `@xyflow/react` 12.12.1, lue** : `node_modules/@xyflow/react/LICENSE`, « MIT License », « Copyright (c) 2019-2025
  webkid GmbH », texte MIT standard ; SHA-256 `023119ac20fb1c8c9930abe0bcd196989a1960388529a96fc43cebf96f07c9ff` ; champ `license` :
  `MIT`. Aucune clause ajoutée. **Mention à l'écran** : le texte MIT n'en impose aucune ; le composant affiche par défaut un lien
  « React Flow » vers `https://reactflow.dev`, que `proOptions.hideAttribution` retire ; les auteurs demandent un abonnement à qui
  la retire, sans en faire une condition de licence. Le produit **garde la mention** et n'emploie pas `proOptions` (question 1 de
  la fiche SCHEMAS, au propriétaire) ; le lien n'ouvre rien (le produit refuse toute fenêtre nouvelle).
- **Licence de `@dagrejs/dagre` 3.1.3, lue** : `node_modules/@dagrejs/dagre/LICENSE`, « Copyright (c) 2012-2014 Chris Pettitt »,
  texte MIT standard ; SHA-256 `6a349742a6cb219d5a2fc8d0844f6d89a6efc62e20c664450d884fc7ff2d6015` ; champ `license` : `MIT`.
- **Fermeture : 22 paquets ajoutés au verrou** (lus un à un dans `node_modules`, champ `license` et fichier de licence ; tous
  reconnus par `isPermissive` ; `npm run licenses` contrôle la fermeture) — **MIT, 13** : `@xyflow/react` 12.12.1 et
  `@xyflow/system` 0.0.84 (même `LICENSE`, `023119ac…c9ff`) ; `@dagrejs/dagre` 3.1.3 et `@dagrejs/graphlib` 4.0.6 (même `LICENSE`,
  `6a349742…6015`) ; `zustand` 4.5.7 (Paul Henschel, `c1e6e266563517467b1bf874817d23e426f3149252bd7d42758cd697514b8417`) ;
  `use-sync-external-store` 1.7.0 (Meta Platforms, `da6d3703ed11cbe42bd212c725957c98da23cbff1998c05fa4b3d976d1a58e93`) ; `classcat`
  5.0.5 (Jorge Bucaran, `LICENSE.md`, `f101c761d255d0dddc77dd8a9327733b03d381798ec54a1bb718367207b48a8e`) ; six paquets de types
  tirés en dépendances d'exécution par `@xyflow/system`, sans code livré : `@types/d3-color` 3.1.3, `@types/d3-drag` 3.0.7,
  `@types/d3-interpolate` 3.0.4, `@types/d3-selection` 3.0.12, `@types/d3-transition` 3.0.9, `@types/d3-zoom` 3.0.9 (Microsoft,
  même `LICENSE`, `c2cfccb812fe482101a8f04597dfc5a9991a6b2748266c47ac91b6a5aae15383`). **ISC, 8** (famille d3, « Copyright
  2010-2026 Mike Bostock », même `LICENSE`, `2a6d2d5f32ba0b755ddbc1c833f766e30cdbe6ebe9a6d4e3e24427721f0b63d3`) : `d3-color` 3.1.1,
  `d3-dispatch` 3.0.2, `d3-drag` 3.0.1, `d3-interpolate` 3.0.2, `d3-selection` 3.0.1, `d3-timer` 3.0.2, `d3-transition` 3.0.2,
  `d3-zoom` 3.0.1. **BSD-3-Clause, 1** : `d3-ease` 3.0.2 (« Copyright 2010-2026 Mike Bostock, Copyright 2001 Robert Penner »,
  `82f2a38e51f9013690c0cea086e901b33e51b5f0c3ba837941d7a58073c72917` ; ce paquet n'est **pas** sous ISC, contrairement au reste de la
  famille). Pairs : `react` et `react-dom` (React 19.3 du produit, aucune copie ajoutée) ; `immer` est un pair facultatif de
  `zustand`, non installé. Aucun paquet GPL, AGPL ni à licence non reconnue.
- **Requêtes réseau, code dynamique** : recherche de `eval(`, `new Function(`, `WebAssembly`, `fetch(`, `XMLHttpRequest`,
  `new Worker(`, `importScripts`, `sendBeacon`, `WebSocket`, `EventSource` dans tous les fichiers `.js`, `.mjs`, `.cjs` des seize
  paquets de code : **aucun résultat**. La politique de contenu de la fenêtre (`src/renderer/index.html`) ne change pas.
- **Polices et feuilles** : `@xyflow/react/dist/style.css` (SHA-256
  `7ed5ae87a6c9bd664fce1802ce33fbe84faaefe33e21c82be35529df06e0c686`) n'a ni `url(`, ni `@font-face`, ni `@import`, ni adresse ; les
  polices restent celles du produit. dagre n'a pas de feuille.
- **Alertes** : `npm audit` du 2026-11-19, avant et après l'ajout : 6 alertes « moderate » dans les deux cas, toutes dans la chaîne
  d'`electron-builder` (outil de construction, non distribué) ; aucune ne touche un des 22 paquets ajoutés.
- **Paquets écartés** (réponses du propriétaire, étude § 3) : aucun `tldraw`, `@tldraw/*`, `@excalidraw/*`, `mind-elixir` ni
  `bpmn-js` n'est installé ; garde `tests/unit/schemas-t2-garde-paquets.test.ts` (verrou et sources).
- **Avis de licence construit** (constaté après `node scripts/build.mjs`, 2026-11-19) : `dist/THIRD_PARTY_NOTICES.txt` cite 15 des 16 paquets de
  code (66 paquets regroupés, 51 avant) ; `@dagrejs/graphlib` n'a pas d'entrée à lui, car le fichier ESM de `@dagrejs/dagre` 3.1.3 contient déjà
  son code (aucun `import` de `@dagrejs/graphlib` dans `dist/dagre.esm.js`) : même auteur, même texte MIT, même empreinte que l'avis de dagre.
  Les six `@types/d3-*` ne portent aucun code et ne sont pas regroupés. Le canevas et la disposition sont deux morceaux chargés à la demande
  (`DiagramCanvas`, 188 Kio ; `layout`, 48 Kio, non compressés), hors du morceau principal ; essai `tests/e2e/schemas-t2-carte.spec.ts`.
- **Portée** : `SCOPED_EXTERNAL` (`scripts/dependency-scopes.mjs`) borne `@xyflow/react`, sa feuille et `@dagrejs/dagre` à
  `renderer/components/diagram/` ; aucune entrée dans `LAYER_EXTERNAL`.

## Outils de développement (non distribués)

| Outil | Licence | Rôle |
|---|---|---|
| TypeScript 7 | Apache-2.0 | Contrôle des types |
| Vite 8, @vitejs/plugin-react | MIT | Construction de l'interface |
| esbuild | MIT | Construction du processus principal et du preload |
| Vitest | MIT | Tests unitaires et d'intégration |
| Playwright | Apache-2.0 | Tests de bout en bout Electron |
| oxlint 1.98.0 (et son binaire `@oxlint/binding-*` propre à chaque système) | MIT | Analyse courte du code (`npm run lint`, D-426) : hooks React, code inatteignable, `finally` dangereux, désactivations inutiles ; préféré à ESLint parce que typescript-eslint 8 ne lit pas TypeScript 7 ; aucune dépendance, rien de livré |
| gitleaks 8.30.1 (binaire officiel, empreinte SHA-256 fixée dans `.github/workflows/securite.yml`) | MIT | Recherche de secrets dans les commits d'une PR ou d'un push sur main (D-426) ; téléchargé par le flux GitHub seulement, jamais installé dans le dépôt |
| axe-core 4.14.1 | MPL-2.0 | Mesure d'accessibilité dans les e2e (D-336) : injecté dans la fenêtre de l'application pendant les essais seulement (`tests/e2e/helpers/accessibilite.ts`) ; ni regroupé ni livré, aucune dépendance ; la MPL ne vise que ses propres fichiers, non modifiés |
| electron-builder | MIT | Empaquetage et installateur NSIS |
| Wine (session Cloud uniquement, paquet Ubuntu) | LGPL-2.1 | Génération du désinstalleur NSIS sous Linux ; non distribué |
| LibreOffice 24.2.7.2 (MSI officiel, ouvrier jetable de la recette Windows) | MPL-2.0 (parties sous LGPL-3.0 ou ultérieure) | Installé par `scripts/windows/installer-libreoffice.ps1` pour les essais de conversion de la recette (D-227) ; signature et propriétés contrôlées ; ni livré ni redistribué : le produit se sert du LibreOffice déjà installé sur le poste |
| Rust 1.90.0 (archives officielles du canal, ouvrier Ubuntu de la recette) | MIT ou Apache-2.0 | Construction du composant OneNote WebAssembly pour les essais de la recette (`scripts/windows/installer-chaine-rust.mjs`, empreintes lues dans le manifeste du canal épinglé) ; la chaîne n’est pas livrée |

Paquets transitifs de développement à licence non permissive (signalés par `npm run licenses`) : `lightningcss`
(MPL-2.0), `truncate-utf8-bytes` (WTFPL) — non distribués.

**Revue BAO-6 du 2026-11-18 (Apache ECharts 6.1.0, réponse du propriétaire D-255 : graphiques « ECharts » ; évaluation de
`git show fb9fcbcf9:docs/conception/BRIQUES_LIBRES_2026-11-18.md` § 2.1 et § 4 point 6, non refaite).** Lu dans les paquets installés par
`npm install --save-dev --save-exact echarts@6.1.0` :
- `echarts` 6.1.0 (publié le 2026-05-19) : `package.json` « Apache-2.0 » ; `LICENSE` = texte Apache-2.0 complet, suivi de la
  section « Apache ECharts Subcomponents » : quatre fichiers sources embarquent du code de d3.js sous BSD-3-Clause, texte dans
  `licenses/LICENSE-d3` (« Copyright 2010-2016 Mike Bostock ») ; `NOTICE` = « Apache ECharts / Copyright 2017-2026 The
  Apache Software Foundation / This product includes software developed at The Apache Software Foundation ». Dépendances :
  `zrender` 6.1.0 (publié le 2026-05-04) : « BSD-3-Clause », `LICENSE` « Copyright (c) 2017, Baidu Inc. » ; `tslib` **2.3.0**
  (copie propre à echarts et à zrender, pas la 2.9.1 déjà présente) : « 0BSD », `LICENSE.txt` « Copyright (c) Microsoft
  Corporation ». Aucune licence copyleft ; `npm run licenses` vert (echarts, zrender, tslib « OK »).
- **Conditions du § 4 d'Apache-2.0** (a à d), remplies par l'avis livré `dist/THIRD_PARTY_NOTICES.txt` (écrit à chaque
  construction, empaqueté dans `app.asar`) : (a) copie de la licence : le `LICENSE` d'echarts y est repris ; (b) mention
  des fichiers modifiés : **aucun fichier du paquet n'est modifié** (regroupé tel quel ; ne jamais corriger un fichier du
  paquet) ; (c) **sans objet** : le § 4 c) ne vise que la forme source d'une œuvre dérivée distribuée ; seul le morceau minifié (forme objet)
  est livré, les cartes `.map` étant exclues du paquet (`electron-builder.yml`) ; l'avis `THIRD_PARTY_NOTICES.txt` reprend tout de même les textes
  (`LICENSE` et `NOTICE` d'echarts, `LICENSE` de zrender et de tslib, texte de d3) ; les en-têtes des fichiers source ne
  sont **pas** conservés dans le morceau minifié (relance 1 : 0 occurrence de « Licensed to the Apache Software
  Foundation » dans `echarts-setup-*.js`) ; (d) `NOTICE` : repris tel quel. Le texte BSD-3-Clause de d3 (`licenses/LICENSE-d3`, sous-dossier) n'était pas
  lu par `licenseTexts` (fichiers de la racine seulement) — pire, le dossier `licenses/` portait le préfixe cherché et la
  lecture échouait (`EISDIR`) : passage borné dans `scripts/licences-lib.mjs` (fichiers seulement, puis les licences du
  sous-dossier `licenses/` après celles de la racine), essai `tests/unit/bao-6-echarts-adoption.test.ts` (rouge, puis
  vert ; vérifié aussi dans l'avis produit par la construction).
- **Portée** (`scripts/dependency-scopes.mjs`) : `echarts/core`, `echarts/charts`, `echarts/components`,
  `echarts/renderers` et `echarts/lib/i18n/langFR.js` (module ESM du français dans le paquet), permis dans le seul
  `renderer/components/chart/echarts-setup.ts` ; `echarts` entier refusé partout (toute la bibliothèque entrerait). Modules
  enregistrés : barres, grille, info-bulle, légende, accessibilité (motifs), repère (`MarkLineComponent`, pour
  l'enveloppe), rendu SVG.
- **Exécution** : aucune requête réseau (graphiques dessinés en SVG dans la page, morceau servi par `app:`, prouvé par
  `tests/e2e/bao-6-graphiques.spec.ts`) ; `npm audit` : aucune alerte sur echarts, zrender ni tslib (6 alertes modérées
  avant comme après, outils de construction).
- **Poids mesuré** par `node scripts/build.mjs` le 2026-11-18 : `index.js` 3 700 120 → 3 710 984 octets (+10 864 ;
  gzip 961 901 → 965 768) — enveloppe, modèles et chargeur, sans ECharts ; morceau séparé `echarts-setup-*.js`
  537 035 octets (gzip 179 390), chargé au premier graphique affiché seulement ; feuille de style 128 072 → 129 319 octets.
- **Alternatives écartées par D-255** (évaluation du 2026-11-18, § 2.1) : Chart.js 4.6.1 + react-chartjs-2 (MIT, plus léger,
  dessin sur `canvas`, accessibilité entièrement à la main), Recharts 3.11.0 (MIT, composants React, dépend de Redux
  Toolkit et immer), uPlot 1.6.32 (courbes seulement, plus de version depuis 2025-03) ; le propriétaire a choisi « ECharts ».

Fichiers d'essai tiers (non distribués, tests seulement) : trois `.vsd` du projet libvisio (MPL-2.0, révision `49fb9d3a`), sous `tests/fixtures/formats/tiers/libvisio/` avec `COPYING.MPL` et `PROVENANCE.md` ; décisions R-44 et R-45 ; revue de licence `docs/formats/ECHANTILLONS_TIERS.md` ; absents du paquet construit (vérifié, test `formats-tiers`).

## Règles d'adoption d'un nouveau composant

0. **Reprise d'abord** (décision R-52 du propriétaire, 2026-10-05) : avant d'écrire une fonction qu'une bibliothèque
   éprouvée fait déjà, chercher une bibliothèque compatible et écrire pourquoi elle est reprise ou non ; les règles 1 à 4
   restent la grille de choix. Inventaire du 2026-10-05 : présenté au propriétaire avant toute adoption.
1. Fonction réelle et nécessité (éviter une dépendance pour quelques lignes de code).
2. Licence du code **et** des données/modèles distribués ; permissive tant que le modèle de licence du produit n'est
   pas arbitré (point A3). Copyleft fort (GPL/AGPL) exclu des composants distribués sans décision explicite.
3. Fonctionnement hors ligne, activité du projet, sécurité, taille.
4. Consigner la revue ici (date, version, licence, alternatives) et ajouter le paquet à la liste `SHIPPED` de
   `scripts/licences-lib.mjs` (lue par `scripts/check-licenses.mjs`) s'il est distribué.

## Candidats notés pour les vagues suivantes (non adoptés, à évaluer)

Inventaire complet du 2026-10-05 (décision R-52) : `git show fb9fcbcf9:docs/chantiers/controle/analyse-2026-10-05-inventaire-bibliotheques.md`
(licences vérifiées sur le registre npm ; reprises proposées, code maison à garder, licences à faire décider par le
propriétaire). **À écarter** : `xlsx` publié sur npm (0.18.5, failles « high »), `expr-eval` (faille « critical »),
`exceljs` (aucune publication depuis 2023-10-19).

| Besoin | Candidats | Point d'attention |
|---|---|---|
| Documents DOCX (UC-23..28) | **Aucune dépendance adoptée** : utilitaire ZIP partagé + analyseur XML maîtrisé (chantier D) ; candidats écartés : docxtemplater (modules payants), `docx`, JSZip | Formats à arbitrer (A4) : autres formats par adaptateur `DocumentFormatAdapter` |
| Éditeur Office intégré (UC-26) | OnlyOffice (AGPL), Collabora (MPL) | Position antérieure : licence jugée incompatible avec une distribution fermée, ouverture avec l'éditeur du poste. **Revue par le propriétaire le 2026-10-19 (Q-SD-17, `DECISIONS.md`)** : un serveur de coédition libre et gratuit fourni avec l'installateur, ONLYOFFICE ou Collabora au choix de l'administrateur, et un connecteur vers un serveur existant. Non adopté tant que l'avis juridique (diffusion d'un composant AGPL ou MPL à côté d'un produit propriétaire, D-16 ; conditions de l'article 7 d'ONLYOFFICE) et l'évaluation technique (Windows, mémoire, taille de l'installateur) ne sont pas faits (`git show fb9fcbcf9:docs/conception/COEDITION_LICENCES.md`) |
| Transcription locale (UC-31) | **Adopté (CH-58/CH-T, 2026-10-10)** : sherpa-onnx `sherpa-onnx-node` 1.13.8 + `sherpa-onnx-win-x64` (Apache-2.0) + ONNX Runtime (MIT) + modèle Whisper « small » int8 (MIT) + VAD Silero (MIT) — moteur et VAD embarqués dans l'installateur (`resources/engine/`), bibliothèque `sherpa-onnx-c-api.dll` prise dans la construction officielle sans synthèse de la parole depuis le 2026-12-22 (voir plus bas) ; modèle Whisper **non livré** depuis D-334 : téléchargé au premier usage (Hugging Face, auteur de sherpa-onnx) ou copié depuis un dossier, empreintes de `LOCAL_STT_MODEL_MANIFEST` ; construction par `scripts/fetch-local-stt.mjs` depuis l'archive officielle GitHub k2-fsa ; candidat écarté : whisper.cpp (MIT) | ≈ 25 Mo dans l'installateur, ≈ 358 Mo par poste au premier usage ; processus de travail isolé ; aucun réseau ; qualité/vitesse en français à constater en recette (R-34) |
| Séparation des voix (UC-31) | **Adopté (D-1073, 2026-12-29)** : aucun composant de code nouveau (sherpa-onnx fait le calcul) ; deux modèles livrés dans `resources/engine/voices/`, ≈ 27 Mio : pyannote segmentation 3.0 int8 (MIT) et WeSpeaker ResNet34-LM VoxCeleb (CC BY 4.0, attribution dans `scripts/components/notices/wespeaker-voxceleb.txt`), pris par `scripts/fetch-local-stt.mjs` avec empreintes vérifiées | Calcul sur le poste seulement ; aucune empreinte de voix gardée ; qualité non mesurée sur une vraie réunion en français |
| Diagramme de Gantt avancé | SVAR React Gantt (MIT ; édition PRO payante), frappe-gantt (MIT), dhtmlx-gantt (MIT depuis la 10.x, « Community Edition » ; édition PRO payante ; export par un service en ligne à ne pas utiliser) — inventaire du 2026-10-05 | Vue planning actuelle sans dépendance ; besoin à décider (U4) |
| Archive de sauvegarde (UC-03) | **Aucune dépendance adoptée** : moteur ZIP en flux sur `node:zlib` (`modules/backup/stream-zip.ts`, chantier A, relance du 2026-09-26) ; `util/zip.ts` réservé aux petits fichiers Office (réponse A-7) | ZIP64 pris en charge (au-delà de 4 Gio ou de 65 535 fichiers), mémoire bornée ; anciennes archives (sans ZIP64) toujours lues |

## Lecteur .mpp — revue du 2026-11-18 (IMP-MPP, D-253)

MPXJ **16.11.0**, LGPL-2.1-or-later, JAR officiel Maven Central **non modifié**, est le
composant facultatif retenu pour lire les plannings `.mpp` binaires de MS Project.
Dépendances Java retenues, toutes Apache-2.0 : POI 5.5.1, commons-io 2.21.0,
commons-collections4 4.5.0, commons-math3 3.6.1, SparseBitSet 1.3, log4j-api 2.24.3,
commons-codec 1.20.0, rtfparserkit 1.16.0. Le lecteur tourne dans un **processus Java
séparé** (runtime Java 21 livré depuis D-341, sinon Java 21+ du poste) ; le produit ne lit qu’un fichier
JSON, sans lien avec le code de MPXJ.

**Distribué depuis D-341** (réponse du propriétaire à IMP-MPP-Q1, 2026-12-15) dans `resources/mpp` de
l’installateur Windows : JAR épinglés par SHA-256, source de MPXJ (`sources/`), source de la passerelle (`src/`), textes
LGPL-2.1 et Apache-2.0, avis de tiers et `REMPLACER-MPXJ.txt`. Remplaçabilité (LGPL § 6) : un `mpxj.jar` déposé par la
personne dans `<réglages du poste>/composants/mpp/` remplace le MPXJ livré ; seule son empreinte n’est pas figée (chaque
lecture qui l’emploie la note au journal technique). Les bibliothèques Java ne sont pas des paquets npm : hors de la liste `SHIPPED` de
`scripts/licences-lib.mjs`, contrôlées par `scripts/check-package.mjs` (`inspectMppComponent`). Les droits
de modification et d’ingénierie inverse pour déboguer (LGPL 2.1 § 6) sont accordés par l’avis `LOGICIELS-LIBRES.txt` livré
(D-361) ; la licence de Project OS y renvoie (`LICENSE`, D-1252).
Sans le composant (paquet Linux), le produit refuse un `.mpp` avec la conduite à tenir (enregistrer en XML).

Alternatives : XML de projet et MPX déjà lus sans dépendance ; écarter MPXJ (Q1,
option c). Détail : `docs/formats/MPP.md`, § 1.

## Runtime Java livré — D-341 (2026-12-15)

Eclipse Temurin **21.0.13+9** (Adoptium), binaires officiels non modifiés puis réduits par `jlink` (sélection de modules), archives Windows x64 et Linux x64 téléchargées depuis
les publications GitHub d'Adoptium et épinglées par SHA-256 (`scripts/prepare-java.mjs`, identiques aux `.sha256.txt`
publiés). Licence : GPLv2 avec l'exception « Classpath » (et l'« Assembly Exception » d'OpenJDK) : redistribution
permise avec les textes, copiés par `jlink` dans `legal/` et contrôlés par `scripts/check-package.mjs`. Runtime réduit à
9 modules (`java.base`, `java.desktop`, `java.logging`, `java.prefs`, `java.scripting`, `java.sql`, `java.xml`,
`jdk.charsets`, `jdk.unsupported`, relevés par `jdeps` sur Jackcess, MPXJ et POI), sans compilateur ni débogueur :
49 Mo sous Windows. **Distribué** dans `resources/java` ; il ne sert qu'aux lecteurs Access et `.mpp`, lancés dans un
processus séparé. Alternative écartée : réécrire la lecture Access en JavaScript (`mdb-reader`, MIT) : un lecteur à
requalifier, et `.mpp` aurait gardé besoin de Java. Sources (GPLv2 § 3) : publiées au même endroit que l'installateur
(voir « Sources des logiciels libres livrés — D-361 » ci-dessous).

## Lecteur Access — revue du 2026-10-12

**Depuis D-341** : le lecteur est livré dans l'installateur Windows avec le runtime Java ci-dessus ; « Java installé
séparément » ci-dessous ne vaut plus que pour les sources sans `npm run prepare:composants`.


Jackcess **5.0.3**, Apache-2.0, JAR officiel Maven Central inchangé (1 383 603 octets),
est le composant facultatif retenu pour lire les tables locales MDB/ACCDB. Java 21+
est installé séparément sur le poste, jamais distribué avec Project OS. Aucune
dépendance Java facultative n’est incluse : pas de POI, pilote JDBC/ODBC, UCanAccess
ni module de déchiffrement. La passerelle borne les entrées/sorties, refuse les tables
liées et les expressions ; les colonnes non prises en charge restent explicites.

Alternatives écartées : UCanAccess ajouterait SQL et un moteur HSQLDB inutile pour
l’import de tables ; Microsoft ACE exige Windows et une installation distincte.
Jackcess a été testé sur MDB 2000/2003 et ACCDB 2007/2010/2019 synthétiques, avec
valeurs typées et témoins de tables liées. Cela ne qualifie pas toute base Access.

Préparation explicite : `npm run prepare:access` (JDK 21+, réseau Maven Central
uniquement pour le premier téléchargement). Le script épingle SHA256 moteur/source
dans les notices, compile la seule passerelle puis teste réellement MDB et ACCDB
avant de remplacer le composant précédent. `npm run licenses` et le contrôle du
paquet vérifient les empreintes et avis sous `build/access` / `resources/access`.
Les textes complets sont livrés à côté des JAR. La dépendance est hors du bundle JS
et du graphe npm : le contrôle spécifique complète le contrôle npm existant.

Composant non préparé ou Java absent : import Access indisponible, affiché comme tel
par le diagnostic de capacité. Aucun téléchargement ni installation à l’import.
Les bases vides techniques du JAR officiel sont conservées ; aucun corpus Project OS
ni générateur de fixture n’est embarqué. Essais Windows encore non réalisés.

## LibreOffice : plus livré (décision du propriétaire, 2026-12-22)

Livré de D-341 (2026-12-15) au 2026-12-22 dans l'installateur Windows, LibreOffice en est retiré : Word, Excel et PowerPoint du
poste font l'aperçu fidèle, l'export PDF, les diapositives et l'import des anciens formats. Un LibreOffice installé à part reste
employé en premier (dessins, Visio, Publisher ; postes sans Office). `build/installer.nsh` retire la copie posée par une version
antérieure ; `scripts/check-package.mjs` refuse un paquet qui en contient une. Les sources publiées pour les versions déjà
remises restent en ligne (offre de trois ans).

## Sources des logiciels libres livrés — D-361 (2026-12-15)

Décision du propriétaire (carte du 2026-12-15, « Oui, fais les deux » ; consigne : « rester dans les règles et ne pas être
attaquable juridiquement »).

- **Sources publiées en ligne** (GPLv2 § 3 ; LGPL 2.1 § 4 et 6 ; MPL-2.0 § 3.2 ; D-382) : publication GitHub
  `sources-tierces-<clé>` du dépôt public, faite par le workflow « Sources des logiciels libres »
  (`.github/workflows/sources-tierces.yml`) à chaque fusion dans main qui touche la liste épinglée ; la clé est l'empreinte
  de cette liste (`scripts/publier-sources-tierces.mjs`), l'avis livré donne l'adresse et un essai exige qu'elle soit à
  jour. Publication en 3 archives `.tar` (Java, Electron, dictionnaires ; ≈ 200 Mo, chacune
  sous la limite de 2 Gio de GitHub) avec l'index et `SHA256SUMS`, extraites ensemble elles redonnent le dossier ci-dessous.
  `node scripts/prepare-sources-tierces.mjs` assemble `release/sources-tierces/` (≈ 200 Mo, 15 fichiers,
  `SOURCES-TIERCES.txt` et `SHA256SUMS`) :
  - sources Temurin 21.0.13+9 (empreinte identique au `.sha256.txt` d'Adoptium) ; l'index donne la commande `jlink` ;
  - FFmpeg d'Electron (`ffmpeg.dll`, LGPL) : arbre `chromium/third_party/ffmpeg` à la révision `2b68d2ba` que fixe le DEPS
    de Chromium 152.0.7977.169 (configuration de construction comprise), plus les neuf correctifs FFmpeg et les réglages de
    construction d'Electron v44.13.3 ;
  - dictionnaires Hunspell de Chromium (révision `cccf64a8`) d'où viennent les `.bdic` livrés.
  Les archives de chromium.googlesource.com changent à l'octet d'un téléchargement à l'autre : elles sont épinglées par
  l'empreinte de leur contenu (`tarContentDigest`, recoupée avec `tarfile` de Python). Le dossier se dépose **au même
  endroit** que l'installateur ; `npm run update:sign` refuse de signer sans lui, complet, intact et à l'index de cette
  version (`checkSourcesTierces`) ; l'aiguillage d'essai `PROJECT_OS_SOURCES_TIERCES_TEST_PINS` est refusé avec une clé
  inscrite dans `trusted-keys.ts`. Aucun `tar` du système n'est appelé pour préparer ou contrôler (poste Windows).
- **Avis livré** `resources/LOGICIELS-LIBRES.txt` (racine de `resources` du paquet Windows, exigé au contenu exact par
  `scripts/check-package.mjs`) : logiciels sous licence à réciprocité livrés, autres avis (Electron, Chromium), où sont
  les sources, **offre écrite** d'une copie sur demande pendant au moins trois ans (pour qui a reçu Project OS autrement
  que depuis l'endroit de publication), droits accordés pour les bibliothèques LGPL (remplacement, modification pour son
  propre usage dans cette mesure, ingénierie inverse pour déboguer : LGPL 2.1 § 6, LGPL 3 § 4). Il prime sur toute
  stipulation contraire de la licence de Project OS (`LICENSE`, D-1252), qui y renvoie.
- **À faire au moment de publier** : une adresse de contact de l'éditeur visible là où Project OS est publié (l'offre
  écrite y renvoie).
- **Parties de Chromium sous LGPL ou MPL** (D-1434) : nommées dans l'avis et sous « Chromium » dans la liste des composants, avec
  l'adresse de leurs sources, sans copie. Tri entre version Windows et autres systèmes : `scripts/chromium-parties.mjs`, à relire
  à chaque montée d'Electron (l'essai `chromium-parties-d1434` le demande).
- **Points ouverts** : paquet Linux : avis non livré (pas de diffusion
  Linux prévue) ; texte à faire relire par un professionnel du droit avec la licence de Project OS.

## Liste des composants et avis de licence livrés — audit du 21/12/2026 (EFC-06, EFC-13)

- **Liste des composants** : `npm run build` écrit `dist/composants.cdx.json` (CycloneDX 1.6, `scripts/composants-livres.mjs`,
  aucun outil ajouté). Elle réunit les paquets npm réellement assemblés (versions du verrou, empreintes, licences) et ce que npm
  ne voit pas : Electron, Chromium, Node et FFmpeg, moteur SQLite, Java, lecteurs `.mpp`, Access et OneNote,
  bibliothèques contenues dans sherpa-onnx et ONNX Runtime, modèles de parole, dictionnaires, polices, programme d'installation. Livrée dans
  `resources/` et publiée à côté de l'installateur (`release/Project-OS-Setup-<version>.cdx.json`).
- **Textes de licence** : `resources/THIRD_PARTY_NOTICES.txt`, complété par `scripts/components/notices/` pour les composants
  natifs. Les deux fichiers, `LOGICIELS-LIBRES.txt` et la licence de Project OS (`LICENCE-PROJECT-OS.txt`, copie de `LICENSE`, D-1252) se
  lisent dans l'Aide, onglet « Licences ».
- **Intérieur de l'installateur** (RGL-06, D-1250) : electron-builder ajoute au programme d'installation, et au désinstallateur,
  six modules que le dossier de l'application ne montre pas : `System`, `nsDialogs` (NSIS), `StdUtils` et `nsis7z`
  (LGPL-2.1), `UAC` (zlib), `WinShell` (gratuit). Ils sont déclarés avec leur empreinte dans `scripts/composants-livres.mjs` ;
  `scripts/check-installer.mjs`, lancé par `scripts/dist-win.mjs`, ouvre chaque installateur construit et le fait retirer s'il contient un
  autre programme. Une montée d'electron-builder qui change un module demande donc de relever sa version, sa licence et ses sources.
- **Contrôle** : `scripts/check-package.mjs` refuse un paquet sans ces fichiers, avec une liste différente de celle de la
  construction, ou avec un fichier de `resources/` qui n'appartient à aucun composant déclaré. Une montée de version de sherpa-onnx ou du moteur
  SQLite oblige à relire les versions de leurs parties (essai `composants-livres.test.ts`).
- **eSpeak NG (GPL-3.0 ou ultérieure) retiré** (décision du propriétaire, 2026-12-22) : la `sherpa-onnx-c-api.dll` du paquet npm le
  contient avec toute la synthèse de la parole, dont Project OS ne se sert pas. `scripts/fetch-local-stt.mjs` prend à la place celle
  de la construction officielle de k2-fsa sans synthèse (`sherpa-onnx-v1.13.8-win-x64-shared-MT-Release-no-tts`, archive et
  fichier épinglés par SHA-256, `SHERPA_WINDOWS`, lue sans le `tar` du poste : `scripts/bzip2.mjs`) ; `electron-builder.yml` écarte celle de npm et `scripts/check-package.mjs` refuse
  toute autre empreinte. Les 137 fonctions que demande `sherpa-onnx.node` y sont toutes ; les deux bibliothèques ONNX Runtime
  sont identiques. Une montée de sherpa-onnx oblige à relever les deux empreintes. Preuve d'exécution : étape « Real
  transcription » de la recette Windows (portée « installateur »). Le paquet Linux, non diffusé, garde la bibliothèque de npm.

## Modèle de transcription : adresses et contrôle — audit du 21/12/2026 (EFC-09)

Les trois fichiers viennent d'une **révision figée** du dépôt Hugging Face de l'auteur de sherpa-onnx
(`8f3c18b358db4d1f2fc1eae49d75cd20989e4309`, relevée le 2026-12-22). Si elle ne répond pas ou rend un autre contenu,
l'application prend l'archive officielle des publications GitHub de sherpa-onnx (≈ 610 Mio, extraite par le `tar` du système). Le `tar` de Windows 10 et des
premiers Windows 11 ne lit pas ce format : l'application le vérifie avant de télécharger, et propose alors la copie depuis un
dossier.
Tailles et empreintes sont contrôlées dans les deux cas, puis relues une fois par lancement avant usage dans l'application
installée ; un modèle modifié n'est pas employé.
