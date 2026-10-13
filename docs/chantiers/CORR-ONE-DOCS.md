# ONE-DOCS — Documents ONE, original conservé et aperçu texte avec pertes

- **Branche** : `codex/resolution-one-docs`
- **UC** : UC-23 à UC-28
- **État** : actif ; moment A/B favorable du 13 octobre 2026, verdict indépendant « aucun chevauchement trouvé » transmis par COORD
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

## Vérifications restantes avant qualification

Composant/corpus ENGINE final et manifeste qualifié ; cinq tests API réels (multipage, tableaux, corruption, encre refusée, nouvelle version/synchronisation), parcours Electron réel (import du dossier, erreur visible, pages/pertes, recherche et relance), contre-revue et assemblage COORD. La matrice et les compteurs de formats restent inchangés. Windows n'est pas qualifié.

## Interfaces et exclusions

COORD garde contrats publics, catalogue, runner partagé, packaging, contrôle licences, registre et intégration. Aucun autre chantier ne les modifie. Aucun nouveau modèle Notes, export ONE ni éditeur. Le moteur Rust existant doit être repris. Les domaines SheetJS autorisés ne constituent pas une preuve de téléchargement réussi. win32 reste désactivé tant que la qualification réelle est incomplète. ODB/MPP restent partiels.

## Résultats attendus

Provenance/version/licences/empreintes exactes ; fichiers fictifs redistribuables ; tests réels nominal/erreurs/pertes/permissions/révocation selon lot ; aucune case couverte sans preuve. Revue indépendante A/B/C et régressions sur assemblage nécessaires.
