# Rapport d’audit final du Studio (§57) — SM-34

**Méthode.** Revue indépendante par un agent distinct de celui qui a produit le travail, en **lecture seule**, consigne du §57 : ne pas chercher à confirmer, chercher ce qui démontre l’échec. Date : 2026-11-12, branche `claude/sm-34-studio-release`. Un défaut est « corrigé » (essai rouge d’abord, commit cité) ou « écrit » (laissé, avec la raison). Rien ici n’est validé par une personne. Les défauts sont ceux **prouvés** par l’auditeur (fichier:ligne lus ; plusieurs essais jetables exécutés) ; ce que je n’ai pas rejoué moi-même est dit.

**Verdict** : aucun défaut **bloquant** prouvé. Un important corrigé dans le code, deux importants de documentation corrigés, onze mineurs écrits.

## Défauts importants

| Id | Défaut | Preuve | Disposition |
|---|---|---|---|
| A-1 | `docs/studio/STUDIO_DEVELOPMENT_STATUS.md` dit « Aucun lot SM livré » et garde 50 « à faire » | ligne 13 ; `STATUS.md` liste SM-04 à SM-36 | **Corrigé** : bandeau « PÉRIMÉ » renvoyant à `STATUS.md`, D-190 à D-211 et la recette |
| A-2 | `STUDIO_ARCHITECTURE.md:87` et `:94` : numéros de ligne périmés (`catalog.ts:273`, `methods.ts:348-397`) ; « Q-RELAIS pas encore en place » est faux | `studio.exportPack` en `catalog.ts:291` ; `importDefinition` en `methods.ts:747` ; `projectfile/verify.ts:451` appelle `methods.relayIssues` | **Corrigé** (trois phrases). Les autres numéros de ligne de la page datent de la phase 0 : dit dans la page |
| A-3 | `add_days` rend « NaN-NaN-NaN » pour un nombre de jours démesuré (`expressions.ts:65-69`) | `add_days('2026-01-31', 1e9)` | **Corrigé** : `null` si le résultat n’est pas une date (intégration g42, D-212 : la borne de 100 000 jours, d’abord posée, est retirée — elle changeait le résultat de formules existantes). Essai `tests/unit/sm34-add-days-bornes.test.ts` : rouge d’abord (1 sur 3), vert ; l’état de départ tient lieu de mutation |

## Défauts mineurs — écrits, non corrigés

| Id | Défaut | Fichier | Pourquoi laissé |
|---|---|---|---|
| M-1 | « (s) » résiduel dans des textes d’écran : « élément(s) », « valeur(s) », « alerte(s) », « problème(s) de configuration » | `core/domain/migration.ts:151`, `backend/modules/core/project-migration.ts:240,244`, `renderer/features/studio/MethodViewer.tsx:293`, `ModulesEditor.tsx:104` | Une quinzaine d’essais épinglent ces phrases (intégration, `ui-plural-unique`, `e-methode-mots`) ; à corriger avec leurs essais par un lot de textes. Les fichiers figés de `tests/fixtures/studio-reference` en contiennent aussi : ils ne bougent pas. |
| M-2 | Apostrophe droite dans un message : « n'est plus planifiable » | `backend/modules/core/phases.ts:499` | Une occurrence ; même lot de textes |
| M-3 | Mot « Règle » seul dans une étiquette | `renderer/features/studio/WorkflowsEditor.tsx:80` | Il s’agit de la condition de passage, pas d’une règle de la méthode ; à renommer « Règle de passage » avec l’essai de mots |
| M-4 | « Étape 2 sur 7 » dans l’ancien assistant, alors que le nouveau dit « Page 2 sur 7 » ; « étape » désigne deux choses | `guided-flow.ts:100`, `CreateMethodWizard.tsx:507` | Même lot de textes |
| M-5 | Message tautologique à la validation : « La règle n° 1 lit une question absente… Cette question est lue par la règle n° 1 : modifiez-la d’abord. » | `method-validation.ts:703` | Les essais `sm22` et `sm24` épinglent le texte (décision D1) : à confirmer avant de le changer |
| M-6 | Clés techniques visibles dans des problèmes (« Clé de champ en double : title. », « Colonne inconnue : echeance. ») | `method-validation.ts:205,393`, `ProblemSummary.tsx:4` | Atteignable surtout par un fichier importé |
| M-7 | Messages sans issue : « Clé de méthode invalide. », « Cet archivage ne peut pas être appliqué ici », « Seule une version archivée peut être restaurée. » | `methods.ts:404,640,974` | Textes d’erreur du dorsal, essais à adapter |
| M-8 | Unité « Mo » contre « Mio » ; commentaire « 1,75 à 10 Mio » alors que la limite est de 5 Mio | `packs.ts:134,50`, `pack.ts:42` | Texte ; le chiffre qui fait foi est `METHOD_PACK_MAX_BYTES` |
| M-9 | Versions à très grands nombres : `bumpMinor('1.99999999999999999999999.0')` rend `1.1e+23.0` ; `compareSemver` rend 0 pour deux grands nombres voisins ; `parseSemver` lève une erreur brute | contrat `method.ts:31` (`SEMVER_PATTERN` sans borne) | **Contrat : jamais touché par ce lot.** Correctif proposé (borner à `\d{1,9}`) à faire par le responsable du contrat, avant un format 3 |
| M-10 | Code mort ou appelé seulement par des essais | `core/studio/index.ts` (barrel sans importeur), `simpleIssuesSentence` (`step-messages.ts:15`), `restoreStep` (`editing.ts:293`), `METHOD_STATE_LABELS` (`versions.ts:9`), branche inatteignable `strandedPhases` (`migration.ts:171-178`) | Supprimer demande de retoucher des fichiers clos et leurs essais ; à faire avec le lot de textes |
| M-11 | Dates « obligatoire le … » calculées en fuseau local (`obligations.ts:766-768`, `846-848`) : un jour d’écart possible entre deux postes de fuseaux différents | affichage seulement | Décision d’ORCH D-201 (jour local, essai `TZ=Europe/Paris`) : voulu, écrit |

## Soupçons non prouvés (non retenus comme défauts)

`wizard-flow.ts:148` (`buildWizardDefinition` appelé hors `try`, erreurs brutes possibles) ; `migration.ts:151` (les éléments à la corbeille comptent pour bloquer un type retiré : peut-être voulu) ; `project-migration.ts:102` (jointure interne qui pourrait masquer des décisions livrées dans le désordre par la réplication) ; `packs.ts:68-75` (course entre `existsSync` et `renameSync`, risque très faible). **À vérifier par un lot, non reproduits.**

## Vérifié sans défaut (par l’auditeur)

Migrations `core.0014` à `core.0017` (DDL seul, colonnes facultatives, déclencheurs cohérents, tables enregistrées) ; journal technique en liste blanche (aucun nom ni valeur) ; droits des API `methods.*` et `studio.*` au catalogue ; fichier de méthode non fiable (taille bornée avant lecture, garde JSON, empreinte) ; aucun `dangerouslySetInnerHTML`, `eval` ni `RegExp` dynamique dans le Studio ; méthodes fournies figées (`git diff 10a66ffd0 HEAD -- src/core/methods` vide) ; aucune dépendance ajoutée ; aucun TODO ni « non implémenté » dans le périmètre ; 1000 documents et 1000 règles valident en environ 55 ms ; aucun « Phase » résiduel à l’écran.

## Non vérifié

Rendu réel des écrans (focus, petit écran) hors relevés existants ; réplication en équipe des nouvelles tables ; exécution de `0014` à `0017` sur une base 0.9 peuplée **autrement que par l’espace de référence de SM-02** ; lecture exhaustive de `obligations.ts`, `phases.ts`, `method-diff.ts`, `simulation.ts` (échantillons) ; exactitude des essais cités par le guide du Studio (rejoués par l’e2e complet, voir la recette) ; licences au-delà de `npm run licenses`. L’auditeur n’a lancé ni vitest ni e2e (consigne).

## Autres limites

Un seul auditeur, un seul passage. Les onze mineurs sont des textes, du code mort ou des cas aux bornes ; aucun ne fait perdre une donnée. « Chaque défaut corrigé ou écrit » (critère 7) est tenu : les trois importants sont corrigés, les onze mineurs sont écrits avec leur raison.
