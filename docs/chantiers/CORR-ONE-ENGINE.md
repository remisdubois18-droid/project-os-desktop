# ONE-ENGINE — Lecteur ONE MPL ciblé, composant et corpus fictif

- **Branche** : `codex/resolution-one-engine`
- **UC** : UC-23 à UC-28
- **État** : intégré localement ; qualification composée Linux sur 1fb695ab et revue C indépendante favorable le 13 octobre 2026 ; sous-ensemble partiel, FORMATS relançable
- **Responsable fonctionnel** : FORMATS, sous-lot délégué borné ; COORD conserve l’intégration et les interfaces communes
- **Base** : d5d20c1a, corrections intégrées
- **Autorisation** : arbitrages explicites du propriétaire, 13 octobre 2026 ; preuve externe AUTORISATIONS.json. Aucun coût supplémentaire ni affaiblissement du sandbox autorisé.

## Fichiers attribués après revue A/B

- `scripts/one/**`
- `scripts/components/one/**`
- `tests/fixtures/formats/one/**`
- `tests/unit/one-component.test.ts`

## Attribution et interfaces

Responsabilité FORMATS, phase A puis revue A/B indépendante favorable et
autorisation COORD reçue avant code. Clone distinct `project-os-one-engine`,
branche `codex/resolution-one-engine`, base `ea5abe21`. Seuls chemins attribués :
`scripts/one/**`, `scripts/components/one/**`, `tests/fixtures/formats/one/**`,
`tests/unit/one-component.test.ts` et cette fiche. Aucun second parseur produit,
aucune modification Documents/Notes, de runner, de packaging commun, de matrice,
de contrat ou de dépendance npm. Les contrats COORD aa5c8003 et 6ecd6376 sont repris
pour compiler/tester, sous commits locaux 76e02a27 et 65de8e48 ; ils ne constituent
pas une livraison concurrente de contrat. DATA possède l'adoption Documents ;
COORD possède stdin borné, contrôle des licences et distribution.

Le protocole wire et le manifeste sont exactement ceux de
`src/core/documents/one.ts` : pages 0-based, PageLevel i32 exact, blocs paragraphes,
pertes fermées avec compte et page facultative, refus sans pages. Le manifeste
n'ajoute aucun champ parallèle : détails compilateur/patch/quotas dans
`sources/build.json`, graphe dans `sources/cargo-dependencies.json`.

## Composant et comportement réalisés

Seul `Parser::new_with_fs(DenyFs).parse_section_buffer` lit les octets de stdin.
`native-fs` et `onepkg` sont désactivés. Les neuf méthodes FileSystem refusent tout
accès. Aucune cible de fichier ou de réseau n'est donnée au parseur. Linux installe
et vérifie AS 512 Mio, CPU 5 s et CORE 0 avant stdin ; les limites préexistantes
plus basses sont conservées. Le code Windows prévoit un Job Object contrôlé mais
reste **non qualifié**. Les plafonds du contrat sont appliqués aux extractions et
sorties atomiques. Le parent impose temps réel 8 s, plafonds de flux et destruction
des descendants. Ces contrôles ne sont pas un sandbox OS complet.

Le texte Unicode, les titres, l'ordre des pages et les niveaux exacts sont conservés.
Tableau réel 2×2 aplati ligne par ligne avec une perte de mise en page comptée.
Encre, objets inconnus, avertissements, mathématiques et reconnaissance manuscrite
bloquent le résultat entier. Autres pertes fermées documentées dans le README.
Les huit types de pertes acceptées ne sont pas tous démontrés par un témoin réel
dans ce lot ; les trois refus encre/inconnu/avertissement, Unicode et tableau le sont.

Build natif **hors ligne** avec Rust 1.90.0, Cargo.lock et vendor fourni, CARGO_HOME
initialement vide. Préparation sans téléchargement au lancement de l'application.
`build.mjs` refuse une sortie déjà remplie ; il valide empreintes, capacités réelles
et lecture réelle de la sonde avec comparaison profonde. Le binaire de test avec
feature `test-probes` est séparé, jamais copié dans les ressources distribuées.

## Corpus et provenance

Sept fichiers binaires entièrement écrits par le sérialiseur de fixtures, sans
entrée binaire tierce ni quarantaine : probe, multipage, table, page-levels,
unsupported-ink, unsupported-unknown, unsupported-warning. Tous les textes, GUID,
auteurs et dates sont fictifs ; toutes les références auteur résolvent vers un
objet fictif. Aucune donnée personnelle historique ou espace libre d'un document
tiers n'est livré. Les attendus complets sont construits depuis ces constantes,
indépendamment du résultat du moteur. Le sérialiseur ne lit aucun format.

Structure MS-ONESTORE/MS-ONE contrôlée contre MS-ONESTORE v20250520 : en-tête,
références legacy nil, champ ignoré zéro, CRC de nom (vecteur publié Example.one),
références de fragments, longueurs de nodes, footer, allocations non superposées,
table de transaction et checksum. Une lecture indépendante résout le graphe complet
via Aspose.Note-FOSS-for-Python 0fd1cf7bcadb279a6dd73ddcba3d5241376badd3 : quatre
succès concordent, quatre cellules du vrai tableau vérifiées. Ce lecteur externe
n'est ni adopté ni redistribué. Son LICENSE indique MIT ; son pyproject mentionne
LicenseRef-Aspose-Split : ce décalage demeure une réserve pour une adoption, qui
n'est pas proposée. Les PDF des spécifications consultés ne sont pas redistribués.
Aucune ouverture dans Microsoft OneNote/Office Windows n'est revendiquée.

## Exception MPL ciblée et sources correspondantes

Accord utilisateur explicite limité à onenote_parser et onenote_parser-macros
2.0.0 au pin fa4d7a044324af3bfe68727704a9789a08b36a3c, dépôt
https://github.com/msiemens/onenote.rs. Le seul changement amont, autorisé par
COORD, retire l'impression stdout Debug de FileNode invalide, en conservant
exactement l'erreur et son comportement. Patch, empreintes avant/après et sources
effectives sont fournis. Audit : 160 fichiers source identiques au pin, un seul
fichier modifié ; aucun autre fichier ajouté à l'archive effective.

- Archive MPL effective : `sources/onenote-parser-fa4d7a0-patched.tar.gz`, SHA-256
  `52b709fdf18d7d28a2fcdf2ce9a72593b483dbb589ee3ba31d74e4b2c84ff6ca`.
- Patch : `patches/no-parser-stdout.patch`, SHA-256
  `ee162f93eb6984c2710e57e5e4673bd036f370a504e8c0c14efe47019382e2a4`.
- Vendor verrouillé : `sources/cargo-vendor-locked.tar.gz`, SHA-256
  `8bfdcd1d5298a0e3e63df9ac864a070d0158ec71901241556e09e96a72b99bb6`.

Le graphe inventorie 62 crates (dont les cibles conditionnelles Windows), exactement
deux MPL et 60 permissives ; chaque notice et source est hashée. Les checksums des
60 sources vendor sont relus contre Cargo. Les sources préférées des macros et de
leurs entrées couvertes par MPL sont livrées. Les mentions std Rust 1.90.0 sont
fournies, pas le compilateur. Liaison Linux observée : libgcc_s, libc et chargeur
système, aucun de ces binaires système copié. MPL §§3.1–3.4 et les conditions des
licences permissives sont conservées pour le Larger Work commercial propriétaire.
L'exception n'est pas généralisée aux autres identités MPL.

## Preuves reproductibles

Base B immuable pour les résultats : `/workspace/resolution-fonc002-fonc004-2026-10-13`.
Toutes les commandes significatives passent par son wrapper `diagnostics/run.py`
avec `CORRECTION_CHECKOUT=/workspace/project-os-one-engine`, nouveaux noms uniques.

- `one-offline-prepared-first`, `one-offline-prepared-v2`,
  `one-offline-prepared-qualified` : constructions hors ligne et sonde réelles.
- `one-native-qualification-first` : **27 tests Vitest réussis** (contrat et
  composant), **1 test Rust réussi** pour les neuf méthodes FileSystem ; les sept
  limites réduites empruntent le chemin réel, les essais CPU et mémoire épuisent
  réellement leurs quotas avant le timeout parent. Aucune simulation de binaire.
- `one-independent-structure-first` : sept structures contrôlées, quatre lectures
  complètes indépendantes, tableau exact.
- `one-upstream-debug-counterexample` : **rouge conservé**, l'ancien lecteur émet
  Debug avant JSON pour un FileNode de taille invalide ; `one-patched-debug-regression`
  : vert, seul JSON fermé générique et stderr vide.
- `one-system-observations-first` : contrôle positif lecture de fichier et HTTP
  observés par strace ; huit lectures natives ensuite, zéro syscall réseau et
  zéro accès à la cible fictive. Portée limitée à ces témoins, pas une preuve de
  sandbox universel.
- `one-effective-source-audit`, `one-qualified-final-tests`, `one-engine-typecheck` :
  contrôle des archives et checksums, reprise des tests sur artefact final, types.

Le contrôle `one-verbatim-notices-whitespace` reste rouge : blancs de fin et CRLF
des notices tierces copiées à octets identiques, ainsi que ligne de contexte vide
du patch unifié. Ils sont conservés pour préserver leurs empreintes/provenance ;
aucun contrôle fonctionnel ni aucune assertion n’a été désactivé. Le code écrit
pour ce lot passe le contrôle de blancs séparément.

## Livraison locale

Artefact préparé `build/one/linux-x64`, cible x86_64-unknown-linux-gnu qualifiée.
143 fichiers ; binaire 1 056 704 octets, SHA-256
`c99c7eb8d652559533d69d536e4d47ab3641e51c3e400131aef090852029b875`.
Manifeste SHA-256 `431ccfeece3697eba6843a65610972b3054d547d74240c9b6e87ca82ef3a25a5`.
Sonde distribuée **identique à la fixture canonique** `probe.one`, 4 044 octets,
SHA-256 `1904aaab235b8ae62362f72248bfeea33cba5b0001b7ba74e12a78be00cda6d9` : COORD
doit limiter son exception anti-corpus à cette sonde exacte sous manifeste épinglé.

Livraison locale seulement, sans push. API Documents, Electron, packaging et
campagne globale relèvent des lots DATA/COORD et de la contre-revue avant intégration.
La présente fiche ne déclare ni adoption globale, ni couverture ONE sans composant,
ni qualification Windows, ni résolution de tous les formats par ce seul lecteur.

## Reprise ciblée du 13 octobre 2026 — P-6 et revue B

Attribution FORMATS : tests/unit/formats-pieces.test.ts et tests/integration/formats-pieces.test.ts seulement pour les anciennes attentes ONE. Aucun lecteur synchrone fictif ; refus initial et absence de données après échec. Résolution unique conservée.

Revue B indépendante favorable sur ce découpage ; première non-régression : 4 279 réussis, 8 échecs, 35 ignorés, preuves conservées. Aucun test actif pendant cette édition.


## Annonce P-6 — reprise minimale E2E Formats et en-tête, 13 octobre 2026

Attribution temporaire FORMATS / ONE-ENGINE, dans le clone distinct basé sur Q909e5df7,
limitée aux trois chemins exacts suivants, sans édition produit avant verdict B définitif :

- `tests/e2e/formats.spec.ts` : corriger les deux anciennes attentes ONE pour la prise
  en charge partielle F1 et ses limites ; vérifier XLSB partiel F2 dans le scénario ODT
  complet existant, sans export simulé ; conserver ODB/MPP, les 31 formats et la séparation
  du tableau principal et des précisions techniques.
- `src/core/formats/matrix.ts` : une seule phrase de `renderMatrixMarkdown`, sur
  l'absence de qualification Microsoft/Windows, sans nier les preuves LibreOffice Linux.
- `docs/formats/MATRICE.md` : régénération uniquement par les 13 tests existants,
  avec composants réels et runtime ODB isolé ; aucune édition manuelle.

Aucun état, lecteur, protection, marque de preuve ou autre déclaration n'est modifié.
La responsabilité COORD du registre et du packaging reste inchangée ; COORD conserve
`docs/formats/LECTEUR_ONE.md` après son annonce DOCS. Q demeure immuable pendant sa
suite globale. Annonce et résultat sont livrés séparément ; types, matrice et E2E ciblé
précèdent la revue C indépendante et toute intégration. Les 15 constats historiques
restent classifiés sans nouveau constat de résolution par cette reprise.

## Actualisation P-10 par COORD — P-6, 13 octobre 2026

COORD reprend uniquement l’état documentaire de cette fiche et les lignes correspondantes du registre/README : intégration locale qualifiée sur 1fb695ab, revue indépendante composée favorable. Aucun changement de code, de responsable ni de couverture. FORMATS reste relançable, FONC-002 partielle ; WIN-X4 reste actif et non qualifié.

## Relance Windows du 13 octobre — COORD, moment A/B et P-6

Base Q690c6044, branche codex/qualification-one-windows, état prévu.
COORD annonce les chemins du sous-lot ONE-ENGINE avant édition :
- `scripts/one/windows-toolchain.json`
- `scripts/one/prepare-windows.ps1`
- `scripts/one/qualify-windows.mjs`
- `scripts/one/test-native.mjs`
- `scripts/one/src/main.rs` (uniquement sonde sous feature test-probes Windows)
- `tests/unit/one-component.test.ts`
- `docs/chantiers/CORR-ONE-ENGINE.md`

Proposition externe : qualification-complete-2026-10-13/preuves/proposition-one-windows-ab.md.
Aucune dépendance ni source MPL ajoutée ; quotas/protocole/qualifiedTargets et
packaging inchangés. Rust officiel1.90.0 MSVC épinglé et hashes exacts exigés.
Le lecteur Aspose externe présente une incohérence LICENSE/metadata : aucune
adoption ni redistribution nouvelle ; hashes fixtures et preuves historiques
indépendantes Linux préservés. N seul possède compte/Job, COORD seul workflow
et intégration. Négatif Job incompatible séparé soumis à B avant toute édition.
Aucune qualification Windows avant exécution réelle et revue C.

## COORD — annonce P6 workflow ONE Windows, moment B

COORD réserve exclusivement `.github/workflows/qualification-one-windows.yml`
pour la première compilation et les diagnostics natifs réels, sans attendre
le port de compte standard. Workflow manuel seul, un job windows-2022 au plus
30minutes, source SHA exact, coût/quota contrôlé selon autorisation antérieure,
actions/Node fixés, core.autocrlf=false avant checkout, npmci verrouillé.
Appels fixes prepare-windows.ps1 puis qualify-windows.mjs ; collecte seulement
JSON bornés/canoniques, sans build.log ni dump/profil/environnement.
Le compte runner administrateur est explicite : ni qualification non-admin
ni adoption Windows ni négatifJob déduits. Résultat INCOMPLETE reste nonnul.
Aucun second C#, aucune automaticité. Revue B avant création, C avant GitHub.

## Livraison autonome Windows CLI — ENGINE, 13 octobre 2026

Revue A/B favorable sur `961c01b1` (rapport externe
`qualification-complete-2026-10-13/preuves/revue-one-windows-moment-ab.md`,
empreinte `ba57b8dd7211725d3b0f86eb4808628402b38874759f951e35d94c3db427112b`).
Les sept chemins annoncés seulement sont repris. Les ajouts COORD au workflow,
au registre et à la présente fiche sont conservés ; ils ne font pas partie du
commit ENGINE. Aucun changement de source MPL, de Cargo, de `limits.rs`, de
contrat, de composant Linux préparé ou de `qualifiedTargets`.

Préparation du premier diagnostic, depuis un checkout propre au SHA revu :

```powershell
./scripts/one/prepare-windows.ps1 -WorkDirectory $work -EvidenceDirectory $preparationEvidence -SourceSha $sourceSha
node scripts/one/qualify-windows.mjs --work (Join-Path $work 'build') --component (Join-Path $work 'component') --preparation (Join-Path $preparationEvidence 'preparation.json') --evidence $diagnosticEvidence
```

Les trois répertoires sont neufs ; le chemin de travail doit être ASCII sans
espace pour le `RUSTFLAGS` du constructeur existant. `windows-toolchain.json`
épingle les trois archives officielles Rust 1.90.0 MSVC, leurs tailles/SHA256,
le compilateur exact et la notice std. Les archives ont été téléchargées et
vérifiées pendant la recherche ; la notice std Windows est identique aux octets
déjà distribués. Le script reconfirme ces empreintes avant extraction, initialise
uniquement le MSVC préinstallé par `vswhere`/`Enter-VsDevShell`, puis réutilise
`build.mjs` et `test-native.mjs` avec Cargo hors ligne/verrouillé. Il ne modifie
aucune installation globale. Sorties : `work/component` (Windows non qualifié),
`work/build/target-test/release/project-os-one.exe` et `preparation.json` borné.
Les journaux de compilation restent locaux/console CI ; ils ne sont pas des
artefacts de qualification à distribuer.

La sonde supplémentaire tente un seul enfant — le même exécutable avec
`--capabilities` — sous la feature `test-probes`, uniquement Windows. Le témoin
positif du même binaire précède la tentative. L’attente de la fin du seul enfant
et le Job existant conservé jusqu’à la sortie bornent son cycle de vie. Aucun
shell, breakaway ni processus arbitraire. Le binaire distribué refuse cette
option ; ses octets Linux reconstruits restent exactement
`c99c7eb8d652559533d69d536e4d47ab3641e51c3e400131aef090852029b875`.

Le diagnostic réutilise les tests existants, les schémas centraux et les sept
corpus aux empreintes vérifiées. Les observations CPU/mémoire/enfant sont
fermées, avec délai, code natif et refus des timeouts parent. Il exige les
31 résultats Windows attendus, sans test ignoré. Le seul fichier final à
collecter avec `preparation.json` est `qualification.json` ; le rapport Vitest
brut et les observations intermédiaires restent privés. Le statut maximal est
`INCOMPLETE` (exit 2), car le compte standard et le Job parent incompatible ne
sont pas attestés. Tout échec natif est `FAILED` (exit 1). Aucun reçu inventé du
port N n’est accepté : raccordement et négatif Job attendent leurs contrats et
attributions distincts. Aucun second lanceur de compte/Job.

Vérifications locales dans B4, sans exécution Windows :

- `one-win-local-build-1` : construction hors ligne, sonde réelle et manifeste
  Linux réussis ; binaire de production identique au précédent.
- `one-win-native-linux-regression-1` : un test Rust et 30 tests Vitest réussis,
  un test explicitement ignoré car Windows seulement. Les plafonds Linux sont
  réellement dépassés dans les sondes existantes, pas simulés.
- `one-win-guards-targeted-2` : les trois tests des paramètres et rapports fermés
  réussissent ; les autres sont hors de cette sélection, pas qualifiés par elle.
- `one-win-types-1` : typage Node réussi ; syntaxe Node et `git diff --check`
  réussis également.
- `one-win-native-stage-test-2` : étape de tests seule réussie après la dernière
  adaptation (30 réussis, un Windows ignoré), observations mémoire/CPU réelles
  conservées séparément ; aucune compilation requise dans cette étape.
- `one-win-cross-typecheck-2` : `cargo check --target x86_64-pc-windows-msvc
  --features test-probes --locked --offline` réussi avec la std Windows officielle.
  Cela contrôle les branches Windows et leurs types, pas la liaison MSVC ni leur
  exécution. Le premier essai rouge est conservé : la configuration vendor n’était
  pas trouvée depuis le répertoire de lancement ; le second la fournit explicitement,
  sans activer le réseau ni changer les sources.

PowerShell/MSVC natifs, comportement des Jobs et protocole sur Windows restent
à exécuter par COORD dans le job manuel borné. Aspose n’a pas été téléchargé,
installé ni adopté à nouveau ; sa preuve indépendante Linux et l’incohérence
MIT/LicenseRef restent historiques. Les quotas ne sont pas présentés comme un
sandbox OS complet. Aucune qualification du parcours Documents Windows,
d’Office, de Windows 11 ou d’un installateur n’est déduite de cette livraison.
