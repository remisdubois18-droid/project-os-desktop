# AUD-2 : audit avant diffusion du domaine « projets » (D-216)

- **Branche** : `claude/aud-2-projets`, créée depuis la tête extraite `1404b236` (D-216) ; poussée sur elle seule, rien d’intégré.
- **Mission** : chercher les défauts **réels** du domaine « projets » sur le produit assemblé, un essai rouge par défaut, correctif minimal, mutation constatée. Aucune fonction neuve, aucun remaniement, aucun contrat changé (`src/core/contracts/**` intact), aucune migration.
- **Hors périmètre** (confirmé par le propriétaire le 2026-11-12) : grille des droits, équipe complète (SD), connecteurs par familles (CF) ; méthodes fournies figées ; fichiers d’un autre domaine AUD, de FIN-A et de FIN-D.

## Étape 0 — périmètre, parcours, angles

**Fichiers que cette session peut corriger** : module `core` hors Studio (`src/backend/modules/core/**` sauf `methods.ts`) ; `src/core/domain/**` sauf `method-validation.ts` et `method-reader.ts` ; modules `planning`, `workcal`, `boards`, `boardmodels`, `cardfiles`, `checklists`, `labels`, `rules`, `automations` (serveur et écrans) ; `src/renderer/features/projects/**` ; jours de travail ; corbeille de projet. Essais neufs : `tests/**/aud-2-*`.

**Parcours à éprouver** : créer un projet ; éléments et cartes ; étapes, points de validation et passage ; documents et réunions attendus ; jalons et dates en jours de travail ; tableaux Kanban ; règles automatiques et échéances ; clôture, archivage, corbeille.

**Angles** : (1) lecture du code et cas limites (valeur vide, très longue, accents, doublons, projet supprimé, clos ou archivé) ; (2) essais existants du domaine ; (3) parcours à l’écran en e2e ; (4) mots à l’écran (anglais, clé technique, « Phase », « (s) », « dérogation », apostrophe droite), refus faits à l’écran mais pas au serveur, données perdues.

## Résultats vérifiés

Constaté **par exécution sur le produit assemblé** (essais d’intégration sur l’API réelle, `tests/helpers/backend`) :

- **Écritures sur projet supprimé, clos ou archivé : aucun défaut.** Matrice jouée sur 26 méthodes d’écriture (colonnes, cartes, étiquettes, listes à cocher, règles, boutons, échéances répétées, commentaires, éléments, jalons) : toutes refusées côté serveur (`FORBIDDEN`) dans les trois états.
- Transitions d’état du projet (archiver / désarchiver / rouvrir hors du bon état, restaurer, rév. périmée) : refus corrects, phrases en français.
- Bornes d’entrée (nom de 201 signes, titre de 2 000 signes, nom de colonne avec saut de ligne, couleur hors palette, date impossible, fenêtre de planning inversée ou démesurée) : refusées.

## Journal des défauts (un par ligne : preuve, essai, commit, mutation)

| N° | Défaut (preuve) | Essai rouge | Correctif | Mutation |
|---|---|---|---|---|
| AUD-1 | Le Journal d’une référence écrit « (1 élément(s)) » (`baselines.capture`). | `tests/integration/aud-2-mots.test.ts` « AUD-1 » | `baselines.ts` : `plural` du noyau | correctif retiré : rouge |
| AUD-2 | Refus de migration : « (1 élément(s)) : correspondance requise », « supprime 1 valeur(s) ». | idem « AUD-2 » | `project-migration.ts` : `plural`, accord de « elle reste / elles restent » | rouge |
| AUD-3 | Plan de migration bloqué : « 1 élément(s) l’utilisent ». | idem « AUD-3 » ; l’essai existant `project-migration.test.ts` est mis au **texte exact corrigé** (même assertion, même structure) | `core/domain/migration.ts` | rouge |
| AUD-4 | **Annulé** : l’accord des contrôles de passage (« conforme(s) », « attendu(s) ») modifiait la sortie du moteur figée dans `tests/fixtures/studio-reference/*` (essai `sm02-reference`, Studio, référence gelée) et le texte épinglé de `sm14-confidentialite` : constaté rouge au vitest complet, correctif retiré, voir Demande 7. | — | — | — **(2026-11-13 : repris et corrigé par V2-2, élément 6.)** |
| AUD-5 | Onglet « Références » : « 1 élément(s) modifié(s), 1 ajouté(s), 1 retiré(s) » et fenêtre de création « (N élément(s)) ». | `tests/unit-web/aud-2-references.test.ts` | `BaselinesTab.tsx` : `plural` ; **la fenêtre de création n’a pas d’essai** (fermée au rendu statique) | rouge (écarts) |
| AUD-6 | Apostrophe droite : « son jalon n'est plus planifiable » (`phases.plan` sur étape passée) et infobulle « Rendue d'une copie reçue… ». | `aud-2-mots` « AUD-6 » | `phases.ts`, `ProjectsPage.tsx` ; **l’infobulle n’a pas d’essai** (page entière à simuler) | rouge (phrase serveur) |
| AUD-7 | Un projet nommé d’un seul espace sans chasse (U+200B), BOM, remplisseur… est créé et renommé : nom invisible dans la liste. Le titre vide est refusé, pas celui-ci. | `tests/integration/aud-2-noms-invisibles.test.ts` « AUD-7 » | `core/domain/text.ts` `isBlankText`, appelée par `projects.ts` (hors rejeu, comme les autres garde-fous d’origine) | rouge |
| AUD-8 | Même défaut pour le **titre d’un élément** (création et modification). | « AUD-8 » | `items.ts` | rouge |
| AUD-9 | Même défaut pour le **nom d’une étiquette** et d’une **colonne**. | « AUD-9 » | `labels.ts`, `board.ts` (domaine) | rouge |
| AUD-10 | Refus d’une fermeture à l’envers : « Fermeture à l'envers : 2026-05-10 > 2026-05-01. » (apostrophe droite, dates ISO, signe « > »). | `aud-2-mots` « AUD-10 » | `workdays.ts` : phrase française avec dates du pays | rouge |
| AUD-11 | Même défaut pour le **texte d’une case** et le **titre d’une liste à cocher**. | « AUD-11 » | `checklists/service.ts`, `checklist-lists.ts` | rouge |
| AUD-12 | Même défaut pour le **titre d’un bouton automatique** et les noms d’étiquette ou de responsable de ses gestes. | « AUD-12 » | `automation-steps.ts` | rouge |
| AUD-13 | Même défaut pour le **nom d’un modèle de tableau** et les textes de son contenu. | « AUD-13 » | `board-model.ts` | rouge |

Les règles de nom (`rule.create`) et les modèles de carte refusaient déjà les noms invisibles : AUD-7 à AUD-13 alignent le reste sur cette règle existante.

## Demandes (hors de mes fichiers, ou décision métier) — jamais corrigées ici

1. **Code projet : casse et accents (décision métier).** `projects.create` accepte « AL » puis « al », « É1 » puis « é1 » : deux codes qui se lisent pareil. Les étiquettes, elles, plient casse et accents. Proposition : comparer les codes pliés (`foldText`). À décider par le propriétaire avant tout correctif (des codes existants peuvent déjà se ressembler). **Sort (2026-11-13) : décision au propriétaire, `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` (ajouts de l’audit, ligne 2).**
2. **`src/backend/modules/core/handlers.ts` ligne 251** : « …depuis un poste qui l'a en entier. » (apostrophe droite). L’essai `tests/integration/sync-references-portees.test.ts:351` (FIN-A, hors de mon périmètre) épingle ce texte exact : le corriger demande de changer les deux ensemble. **Sort : traitée par V2-2 (élément 3, apostrophe ’ et essai mis au texte exact).**
3. **Méthodes fournies (figées) et références du Studio** : le texte des contrôles `message` dans `builtin.phases` et les fiches `tests/fixtures/studio-reference/*.json` contient « (s) » ; relève d’AUD-1 / méthodes figées, non touché. **Sort : décision au propriétaire, `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` (ligne 8).**
4. **Noms de colonnes en double** : « Doublon » et « doublon » coexistent (le contrat dit « les doublons sont permis ») : conforme à l’intention écrite, signalé seulement. **Sort : examinée par V2-2 (éléments 4 et 7), non corrigée : devient la Demande 1 de V2-2 (décision du propriétaire, pas encore inscrite dans `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md`).**
5. **`cardfile.add`, forme `sourcePath`** : le serveur accepte un chemin absolu quelconque du poste (le contrôle est celui de `isAttachable` et de la taille). Le chemin doit venir du sélecteur natif ; si on veut un contrôle serveur de provenance, c’est une décision de sécurité commune aux pièces jointes (hors AUD-2). **Sort : décision au propriétaire, `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` (ligne 3).**
6. **Messages techniques de `workdays.ts`** (« Rythme donné deux fois : weekdays ou weeks… », dates ISO dans « Début de fermeture invalide ») atteignables seulement par appel direct (l’écran les empêche) : seuls les deux plus visibles ont été repris (AUD-10). **Sort : traitée par V2-2 (élément 5) pour les dates atteignables par l’API ; « Rythme donné deux fois » non atteignable, laissé.**

7. **Contrôles de passage d’étape, « (s) » (relève du Studio/AUD-1)** : `src/core/domain/phases.ts` écrit « N sur M conforme(s). » et « N élément(s) pour M attendu(s). » ; ces textes sont enregistrés avec les décisions de jalon et figés dans la référence du Studio. Correctif prêt et essayé (accord au nombre, anciennes formes toujours reconnues par `isItemCheckDetail`) mais il exige de régénérer `tests/fixtures/studio-reference/*` (ligne d’`ECARTS.md`) et de changer `sm08-*`, `sm14-confidentialite` : à décider avec AUD-1. **Sort : traitée par V2-2 (élément 6, accord au nombre ; les décisions de jalon déjà enregistrées gardent l’ancien texte, reconnu).**

## Limites

- **Rien n’a été vu par une personne**, et **rien n’a été essayé sous Windows** : tout ce qui précède est exécuté sous Linux, en essais d’API, en rendu statique et en e2e Electron sous `xvfb`.
- Les parcours à l’écran ont été éprouvés par les specs e2e existantes du domaine (`phases`, `checklist`, `baselines`, `project-form`, `a5-projet-corbeille`, `cockpit`, `migration`, `milestone-suggestion` : 11 réussis) ; je n’ai pas écrit de nouveau e2e (les défauts trouvés se prouvent plus directement à l’API).
- Les dates et durées en jours de travail (`workcal`, `planning`) : relues, fenêtres et bornes essayées ; pas de défaut de calcul trouvé, mais pas d’audit exhaustif des calendriers à rythme de deux semaines.
- Deux passes de recherche de suite sans rien de neuf n’ont été atteintes que sur l’angle « mots à l’écran » et sur la matrice d’écritures ; les automatisations (règles en boucle, plafond horaire) n’ont été éprouvées qu’aux bornes d’entrée.

## Vérification finale

Sur la tête de la branche après annulation d’AUD-4 (Linux, conteneur ; `npm run typecheck` à 0) :

- **`npx vitest run`** : 1 417 fichiers (6 en échec, 1 408 réussis, 3 ignorés) ; 15 585 tests : **19 échecs**, 15 418 réussis, 147 ignorés, 1 échec attendu. Les 19 échecs sont tous des échecs connus du conteneur : `documents-one` (4), `formats-pieces` (1 d’intégration, 1 unitaire), `formats-matrix` (1), `one-wasm-component` (10), `one-wasm-parity` (2). Aucun autre.
- **`node scripts/run-e2e.mjs`** (après `node scripts/build.mjs`, Electron réel sous `xvfb`, 41,7 min) : **560 réussis, 1 échec, 7 ignorés**. L’échec est `documents-one.spec.ts` (« moteur ONE non disponible » dans le conteneur, échec connu). Aucun instable connu n’a échoué.
- Un premier vitest complet, avant l’annulation d’AUD-4, avait montré 2 échecs de plus (`sm02-reference`, `sm14-confidentialite`) : causés par AUD-4, annulé (Demande 7).
- Rien n’a été vu par une personne ; rien essayé sous Windows.
