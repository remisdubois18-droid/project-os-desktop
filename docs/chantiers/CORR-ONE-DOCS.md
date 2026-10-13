# ONE-DOCS — Documents ONE, original conservé et aperçu texte avec pertes

- **Branche** : `codex/resolution-one-docs`
- **UC** : UC-23 à UC-28
- **État** : intégré localement ; qualification composée Linux sur 1fb695ab et revue C indépendante favorable le 13 octobre 2026 ; sous-ensemble partiel, FORMATS relançable
- **Responsable fonctionnel** : FORMATS, sous-lot délégué borné ; COORD conserve l’intégration et les interfaces communes
- **Base** : d5d20c1a, corrections intégrées
- **Autorisation** : arbitrages explicites du propriétaire, 13 octobre 2026 ; preuve externe AUTORISATIONS.json. Aucun coût supplémentaire ni affaiblissement du sandbox autorisé.

## Fichiers attribués après revue A/B

- `src/backend/modules/documents/one.ts`
- `src/backend/modules/documents/service.ts`
- `src/backend/modules/documents/index.ts`
- `src/renderer/features/documents/PreviewFileAction.tsx`
- `tests/unit/documents-one.test.ts`
- `tests/integration/documents-one.test.ts`
- `tests/e2e/documents-one.spec.ts`
- `docs/formats/LECTEUR_ONE.md`
- `docs/chantiers/CORR-ONE-DOCS.md`

La présente fiche est le journal du sous-lot ; aucune nouvelle fiche ONE-DOCS concurrente n'est créée.

## Journal de réalisation

- 2026-10-13 : proposition de moment A dans `resolution-fonc002-fonc004-2026-10-13/preuves/proposition-one-docs-a.md`, accords ENGINE/COORD sur union fermée, pertes et quotas. Attribution limitée reçue après revue favorable. Le schéma central, le runner stdin et le réexamen d'accès restent à COORD.
- Préparation Documents en cours : octets capturés avant `await`, empreinte et nom source internes, refus explicite du chemin synchrone ONE, sauvegarde/relecture asynchrones dédiées, restauration de la copie de travail si une écriture ONE est annulée. Aucun test de couverture ni statut de format annoncé avant moteur/corpus réels.
- 2026-10-13, pré-livraison demandée par COORD : branchements et tests prêts, version intermédiaire conservée pour revue. Contrats/ports COORD consommés séparément : `aa5c8003` (schéma), `ca7ce667` (stdin), `c4f6398c` (statut), `cc2bffe6` (réexamen d'accès), `6ecd6376` (chemins), `643f44fe` (empreintes injectées au build). Ils ne font pas partie du commit produit DOCS.

## Vérifications exécutées à la pré-livraison

Preuves externes : `/workspace/resolution-fonc002-fonc004-2026-10-13/preuves/`, fichiers `.log` et `.json` associés, incluant les premiers échecs.

- `one-docs-prelivraison-1` : **92 tests réussis**, dont 33 essais ONE de stockage/wrapper/API avec doubles et 59 régressions Documents ; **5 essais ONE réels filtrés**, non exécutés en attente du composant ENGINE. Les doubles ne constituent pas une preuve de lecture ONE.
- `one-docs-types-3` : typage Node et web **réussi**. `git diff --check` sans erreur.
- Premier essai `one-docs-stockage-1` : 9 refus à l'initialisation car le contrat API `oneStatus` n'était pas encore livré ; son intégration a levé ce prérequis, sans retirer de test.
- `one-docs-courses-3` : premier témoin de retrait de permission simulé en SQL brut ne déclenchait pas l'invalidation du cache Access. Le témoin a été corrigé pour effectuer un vrai retrait via l'API de l'administrateur, puis revenir au compte initial avant la fin de lecture ; `courses-4` prouve le refus `FORBIDDEN`, en plus des changements de session/acteur. Aucun contrôle produit n'a été affaibli.
- Après pré-livraison : la revalidation s'applique également aux refus du lecteur avant de rendre leurs pertes structurées, puisqu'elles dérivent de la source. `one-docs-revalidation-refus-1` : **10 tests API de courses réussis**, 5 tests réels toujours filtrés ; témoin supplémentaire compte changé + rejet du lecteur → conflit, aucune restitution du diagnostic dérivé ni écriture.

## Vérification avec le moteur réel

- ENGINE `0de8c738` repris séparément (local `ff1df42a`), puis copie autorisée du seul artefact ignoré `build/one/linux-x64`. Manifeste SHA-256 `431ccfeece3697eba6843a65610972b3054d547d74240c9b6e87ca82ef3a25a5`, binaire `c99c7eb8d652559533d69d536e4d47ab3641e51c3e400131aef090852029b875`, identiques aux empreintes livrées.
- `one-docs-reel-api-1` : **39/39 réussis**, sans filtrage ni saut sur Linux x64 : 24 unitaires et 15 intégrations, dont cinq avec le moteur réel (multipage Unicode, ordre des cellules du tableau, source tronquée, encre refusée, synchronisation puis nouvelle version). Index, pertes, recherche, réouverture, conservation des sources et des anciennes versions vérifiés.
- `one-docs-reel-build-1` : build application/point **réussi**, empreinte canonique du manifeste intégrée par le port COORD.
- `one-docs-reel-electron-3` : **1/1 parcours réel réussi**. Import de dossier : un document créé et un fichier tronqué refusé ; pages/pertes visibles, HTML affiché comme texte, recherche, octets originaux exacts et relance. Capture examinée et copiée dans les preuves : `one-docs-reel-pages-pertes.png`.
- Les passages Electron `-1` et `-2` ont échoué sur les sélecteurs du test (nom accessible « Dossier » inclut l'indication obligatoire ; deux boutons « Fermer »). Seuls les sélecteurs ont été corrigés ; les assertions métier sont conservées, logs et répertoires de traces initiaux préservés. Aucune modification produit n'a été nécessaire après `b755dde4` pour les essais réels.
- `one-docs-types-4` : Node/web réussis après revalidation des diagnostics ; les 59 régressions Documents de la pré-livraison n'ont aucune modification produit ultérieure hors cette revalidation contrôlée.
- Vérification finale après les deux sélecteurs et la documentation : `one-docs-types-5` (Node/web) et `one-docs-boundaries-2` **réussis**, `git diff --check` sans erreur.

Restent la contre-revue et l'assemblage COORD. La matrice et les compteurs de formats restent inchangés dans ce lot. Le corpus synthétique ne prouve pas toutes les variantes OneNote ; Windows n'est pas qualifié. Les quotas natifs, licences et lecture indépendante du corpus sont prouvés dans ENGINE ; leur distribution finale reste à COORD.

## Interfaces et exclusions

COORD garde contrats publics, catalogue, runner partagé, packaging, contrôle licences, registre et intégration. Aucun autre chantier ne les modifie. Aucun nouveau modèle Notes, export ONE ni éditeur. Le moteur Rust existant doit être repris. Les domaines SheetJS autorisés ne constituent pas une preuve de téléchargement réussi. win32 reste désactivé tant que la qualification réelle est incomplète. ODB/MPP restent partiels.

## Résultats attendus

Provenance/version/licences/empreintes exactes ; fichiers fictifs redistribuables ; tests réels nominal/erreurs/pertes/permissions/révocation selon lot ; aucune case couverte sans preuve. Revue indépendante A/B/C et régressions sur assemblage nécessaires.

## Reprise ciblée du 13 octobre 2026 — P-6 et revue B

DOCS reprend seulement la ligne documents.previewFile de src/backend/modules/documents/index.ts pour transmettre la version déjà résolue au lecteur des autres formats. COORD est seul responsable du port optionnel dans src/backend/modules/documents/conversions.ts. Revalidation ONE après await intacte.

Revue B indépendante favorable sur ce découpage ; première non-régression : 4 279 réussis, 8 échecs, 35 ignorés, preuves conservées. Aucun test actif pendant cette édition.

## Actualisation documentaire COORD — P-6, 13 octobre 2026

COORD reprend uniquement docs/formats/LECTEUR_ONE.md pour actualiser le statut ancien en attente à partir des revues et du vrai paquet. Aucune modification du lecteur ni de sa couverture. Revue indépendante favorable.

## Actualisation P-10 par COORD — P-6, 13 octobre 2026

COORD reprend uniquement l’état documentaire de cette fiche et les lignes correspondantes du registre/README : intégration locale qualifiée sur 1fb695ab, revue indépendante composée favorable. Aucun changement de code, de responsable ni de couverture. FORMATS reste relançable, FONC-002 partielle ; WIN-X4 reste actif et non qualifié.
