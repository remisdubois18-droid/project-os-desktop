# Résolution FONC-002 / FONC-004 — preuves du 13 octobre 2026

ONE et XLSB sont intégrés et vérifiés sous Linux avec des limites explicites.
FONC-002 reste partielle ; FONC-004 reste ouverte et les extensions à code
sous Windows demeurent désactivées.

## Composants et compatibilité

| Objet | Résultat prouvé | Limites conservées |
|---|---|---|
| ONE | Lecteur existant réutilisé ; sept sections binaires fictives redistribuables ; texte/pages/pertes, refus, original, index et relance ; vrai paquet Electron | F1 Linux x64 ; aucun éditeur, rendu complet, ONEPKG, OneNote Microsoft ou Windows qualifié |
| XLSB | SheetJS CE officiel 0.20.3 embarqué hors ligne ; export réel, contrôle des valeurs/types, ouvertures LibreOffice Linux indépendantes, API/UI/refus/destination protégée | F2 ; petits XLSX/XLTX sans formules ; 8 feuilles, 10 000 cellules/positions, 1 million de caractères ; consentement aux pertes, fonctions complexes refusées ; Excel/Windows non qualifiés |
| Extensions Windows | Workflow manuel enregistré ; 27 parcours fonctionnels préparés ; précontrôle réel SKIPPED sans runner | Zéro test Windows effectué ; dix tentatives natives NOT_TESTED ; qualification impossible et activation interdite à ce stade |

La matrice conserve 123 opérations : 115 couvertes et 8 partielles, aucune
« à faire ». ONE et XLSB représentent trois des huit opérations partielles ;
les cinq autres limites ODB/MPP sont maintenues. ODB reste un lecteur facultatif
Linux Debian 13 amd64 ; MPP binaire reste non pris en charge.

## Licences et provenance

L’exception MPL-2.0 concerne uniquement `onenote_parser` et
`onenote_parser-macros` 2.0.0, révision
`fa4d7a044324af3bfe68727704a9789a08b36a3c`. Le graphe verrouillé de 62 crates,
les identités, notices et empreintes sont dans
[scripts/components/one/README.md](scripts/components/one/README.md) et ses manifests.
Le seul correctif amont retire une impression Debug sur stdout ; les sources
avant/après et le patch sont identifiés. Les sources correspondantes et avis
MPL sont livrés dans `resources/one/linux-x64/sources` et `licenses`.
Les obligations MPL §§3.1–3.5 sont documentées pour le Larger Work commercial
propriétaire ; aucune exception générale MPL ni restriction supplémentaire sur
les fichiers couverts n’est ajoutée. Le lecteur n’est pas réécrit à partir de zéro.

SheetJS provient du Git HTTPS officiel `git.sheetjs.com/sheetjs/sheetjs.git`,
tag v0.20.3, commit `8a7cfd47bde8258c0d91df6a737bf0136699cdf8`, sous Apache-2.0.
Le tag n’est pas signé : origine HTTPS et empreintes sont vérifiées, sans prétendre
à une signature. Moteur SHA256
`1a0fb062ee9781b13f6687371b202aaefc53b6ce55b530c027e01f9c087b77db` ;
worker SHA256 `34a684ae4bdb02211595f4e78be07ae1d68092a8443303521b05cdc3b0ded92b`.
Sources épinglées et avis sont embarqués, aucun téléchargement au runtime.
Voir [DEPENDENCIES](docs/DEPENDENCIES.md) et [SheetJS](scripts/sheetjs/README.md).

## Résultats réellement exécutés

| Preuve | Résultat |
|---|---|
| `non-regression-complete-1` | 4 279 PASS, 8 FAIL, 35 SKIP ; première reprise, conservée |
| `non-regression-complete-2`, source 909e5df7 | Backend : 4 289 PASS, 35 SKIP ; Electron : 137 PASS, 2 SKIP, 1 FAIL (ancienne attente ONE « à faire ») ; commande verify exit 1 conservée |
| `formats-entete-matrice-reelle` | 13 PASS avec composants réels et ODB confiné ; matrice générée, pas modifiée à la main |
| `integration-formats-electron-final-1`, source 1fb695ab | Scénario complet ODT/Formats : 1 PASS, sans suppression des assertions ODB/MPP/31 ; ONE/XLSB partiels et limites vérifiés |
| `integration-formats-types-lint-licences-final-1` | Typage, frontières, contrôle statique et licences : exit 0 |
| `bundles-distribues-final-identity.json` | Dix fichiers distribués identiques à 909e5df7 ; seules des sourcemaps exclues du paquet diffèrent |
| `paquet-linux-resolution-build-1` | Paquet a794eed8 construit et inspecté, 723 empreintes de tests contrôlées |
| `paquet-linux-resolution-access-odb-1` | Vrai paquet : Access/ODB, annulation et persistance PASS |
| `paquet-linux-one-xlsb-2` | Vrai paquet `app.isPackaged` : huit étapes ONE/XLSB/refus/destination/redémarrage PASS |

Qualification composée : **4 289 tests métier réussis / 35 ignorés** et
**138 parcours Electron distincts réussis / 2 ignorés**, avec reprise du seul
scénario périmé, requalification de la matrice et identité des bundles.
Aucun verify rouge n’est rebaptisé vert. La contre-revue indépendante conserve
les sources, traces, identités et limites de chaque étape.

Le premier smoke ONE/XLSB (`-1`) a échoué avant lancement sur un chemin de socket
Chromium trop long ; seul son TMPDIR privé a été raccourci. Son résultat rouge
et l’ancienne trace Formats restent conservés. Dans la recette empaquetée,
certains glyphes CJK/emoji ne sont pas rendus malgré des données/DOM/index
exacts ; la cause précise n’est pas établie. Playwright `--no-sandbox` ne
qualifie pas le sandbox Chromium de distribution. L’installation ODB extérieure
est fictive ; son confinement intérieur produit reste obligatoire.

## Windows et clôture restante

[PR #2](https://github.com/remisdubois18-droid/project-os-desktop/pull/2)
a enregistré le workflow manuel dans main, sans publication générale du code
applicatif. La source Windows est 01c36495 sur `codex/resolution-windows-x4`.
[Précontrôle Actions](https://github.com/remisdubois18-droid/project-os-desktop/actions/runs/38382371516) :
SKIPPED, aucun runner alloué, `cost_authorized=false`, zéro essai Windows.

Le quota gratuit n’est pas vérifiable ; le coût éventuel d’un unique job
windows-2022 de 30 minutes sans nouvelle tentative attend l’arbitrage déjà
demandé. Silence ne vaut pas autorisation. L’autorisation de sécurité déjà
donnée couvre les essais : l’instrumentation native manquante doit être
complétée dans les attributions annoncées avec revue indépendante et essais
réels. L’observateur de token en consultation ne prouve aucune des dix
opérations natives. Même 27 parcours fonctionnels réussis ne suffiraient pas
à qualifier. Une VM Windows 11 non administrateur n’est pas disponible.
Les protections ne sont pas affaiblies et Windows n’est pas activé.

Les preuves et livrables sont dans
`/workspace/resolution-fonc002-fonc004-2026-10-13/`. L’audit et la livraison
précédente restent immuables. Le brouillon cloud a sauvegardé install_script,
start_skill et le retrait des deux domaines SheetJS temporaires ; il faut
le revoir/enregistrer puis publier dans les paramètres de l’environnement.
Ce n’est ni une application à la machine active ni une restauration vérifiée.
