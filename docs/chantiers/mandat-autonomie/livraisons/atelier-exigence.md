# Livraison atelier-exigence — proposer une exigence depuis une réunion (mandat D-288, suite de S16)

- Branche `claude/project-thread-3bjywz` (branche désignée par la session, COMMUN § 6), base `2150dc24c` (tête de
  `claude/project-thread-iqhw7p`, tranche atelier, elle-même partie de `claude/mandat-autonomie-cp` `6a8f3df18`).
- Demande du propriétaire (2026-12-10, fil de la coordination) : « lance une tranche pour une exigence ». Pas de consigne
  versionnée : la coordination a donné la méthode (essais rouges, code, mutations, e2e, relecture, note, push). **Ligne au registre
  et inscription des fichiers à faire par la coordination** (CTRL-5).
- Données fictives dans tous les essais (Marie Martin, Léa Test).
- Statut : **livré et essayé sur la branche, passage des réunions compris** (posé ici à la demande de la coordination, voir plus bas) :
  le geste depuis la synthèse est visible sur la tête de branche. « Terminé » attend l'intégration et la vérification sur le produit
  assemblé par la coordination.

## Ce que le chef de projet peut faire

Dans un projet dont la méthode déclare un type d'exigence (Cycle en V 2.3.0 et Agile à échéance fixe 1.3.0 le font d'office) :

- **Depuis une note de réunion** : le bouton devient « Proposer une action, une décision ou une exigence » ; la fenêtre offre
  Action, Décision et Exigence (l'action reste présélectionnée) ; une exigence montre ses propres champs (critère de vérification…).
- **Depuis la synthèse d'un sondage clos** : « Proposer une action ou une exigence depuis la synthèse » ; la
  fenêtre offre Action et Exigence, jamais Décision (un vote n'en est pas une). Extrait prérempli, sans nom, comme pour l'action.
- Rien n'est écrit avant « Enregistrer la proposition » ; acceptée dans l'onglet « Propositions », l'exigence existe (réf. EX-…),
  sans lien « décidé en ».

Sans type d'exigence déclaré : rien ne change (actions et décisions, libellés d'avant).

## Décision prise dans cette tranche

**Comment reconnaître une exigence.** Aucun usage (trait) « exigence » n'existe dans le format des méthodes. Choix retenu, carte de
décision au propriétaire (recommandé, puis confirmé par lui : « il faut prendre la solution la plus propre ») : le type d'exigence est
celui que la méthode **déclare** dans le rôle « Exigences » de « Recette et qualité » (`modules.quality.requirements.typeKey`), la
déclaration que lit déjà la matrice de traçabilité. Une seule déclaration, aucun nom de type codé, aucun changement du format des
méthodes. Écartés : un nouvel usage dans le format des méthodes (déclaration en double) ; reconnaître le nom « exigence » (règle de
méthode codée dans le noyau).

**Méthodes fournies modifiées en place.** Le propriétaire : « aujourd'hui j'ai rien d'utilisé ou figé donc il faut prendre la solution
la plus propre ». Cycle en V 2.3.0 et AgilePM 1.3.0 (les deux seules méthodes fournies dont la dernière version a un type Exigence)
déclarent donc `quality.requirements = { typeKey: 'exigence' }`, sans nouvelle version. Empreintes réépinglées
(`stu-bibliotheque`, `mandat-ch-rd-m-methodes`), référence du Studio régénérée par `scripts/fixtures/regenerer-reference-studio.mjs`
avec deux lignes dans `ECARTS.md` (seule l'empreinte change dans les deux fichiers de référence). **Acceptée par la coordination**
(relance 1 : ces versions ne sont ni sur `main` ni étiquetées ; la décision est inscrite par elle dans `DECISIONS.md`). L'en-tête des
deux fichiers le dit : la règle « figée » vaut à partir de la première livraison de la version.

### Méthodes modifiées en place : effets sur un espace de recette qui avait déjà ces versions

Effets relevés par la relecture de la coordination (non rejoués dans cette tranche) pour un espace créé avant ce changement, où
Cycle en V 2.3.0 ou AgilePM 1.3.0 a déjà été ajouté depuis la bibliothèque :

- l'espace garde la définition enregistrée à l'ajout, **sans** le rôle « Exigences » : `meetings.createProposal` d'une exigence y est
  refusé avec le message générique (« Une réunion ne peut proposer que des actions, des décisions ou des exigences… »), sans dire
  que la méthode de l'espace est l'ancienne définition ;
- **aucune migration** : le numéro de version est le même, la migration de version ne se propose pas ;
- **réimport** de la nouvelle définition sous la même clé et la même version : refusé (`CONFLICT`, `key_taken`) ;
- un fichier `.posprojet` exporté d'un espace à jour est refusé par un espace ancien avec « mettez à jour ».

**Consigne : recréer ces espaces de recette** (nouvel espace, puis « Ajouter à l'espace » de la méthode). Aucun espace de
production n'existe (rien n'était en usage au 2026-12-10, phrase du propriétaire).

## Lignes couvertes et preuves

| Exigence | Preuve |
|---|---|
| Règle commune : type du rôle déclaré, jamais deviné par le nom ; bloc invalide ou type « réunion » : aucun | unit `mandat-atelier-exigence` |
| Natures rangées (action, décision, exigence) : l'action reste présélectionnée | unit ; unit-web (rendu de `ProposalDialog`, `selected`) ; e2e (`toHaveValue('action')`) |
| Type à la fois exigence et décision : jamais offert depuis une synthèse | unit (cas construit) |
| Partie locale : exigence acceptée seulement si déclarée ; autre type refusé, message qui nomme les trois natures | intégration `mandat-atelier-exigence` (4 essais) |
| Acceptation : exigence créée, origine = la proposition, aucun lien « décidé en » | intégration ; e2e étape 5 (`meetings.acceptProposal`) |
| Fenêtre depuis une note : exigence offerte si déclarée, absente sinon | unit-web `mandat-atelier-exigence-ecrans` |
| Synthèse : action ou exigence, libellés selon les natures offertes ; aucune nature, aucun geste | unit-web (`surveyNatures`, rendu des boutons et de la carte) |
| Parcours complet (synthèse → Exigence → Annuler : rien ; → Enregistrer : en attente, extrait ; → acceptée : EX-…) | e2e `mandat-atelier-exigence` |
| Geste offert seulement avec le droit, sur une réunion modifiable, avec un type proposable | unit-web `mandat-atelier-passage` |

## Fichiers modifiés

- `src/core/meetings/proposable.ts` (neuf) : `ProposalNature`, `requirementTypeKey`, `proposalNatures`, `proposableTypes`,
  `offeredNatures`, `naturesPhrase`.
- `src/backend/modules/meetings/service.ts` : `proposableType` seulement (règle commune, message).
- `src/renderer/features/meetings/common.ts` : `proposableTypes` réexporté du noyau.
- `src/renderer/features/meetings/ProposalDialog.tsx` : `origin.traits` devient `origin.natures` (prop de la tranche atelier).
- `src/renderer/features/meetings/SessionPanel.tsx` : nom accessible des boutons « Proposer … » selon les natures offertes
  (inchangé pour une méthode sans exigence : « une action ou une décision »).
- `src/renderer/features/surveys/MeetingSurveysPanel.tsx`, `SummaryView.tsx` : natures action et exigence, `surveyNatures`,
  `proposeWords`.
- `src/core/methods/library/cycle-v-2.3.0.ts`, `agilepm-1.3.0.ts` : rôle « Exigences ».
- Guides : `03-methodes-studio.md`, `05-phases-jalons.md`, `09-reunions-enregistrements.md` (section « Proposer des actions et des
  décisions »).
- Essais neufs : `tests/unit/mandat-atelier-exigence.test.ts`, `tests/integration/mandat-atelier-exigence.test.ts`,
  `tests/unit-web/mandat-atelier-exigence-ecrans.test.ts`, `tests/e2e/mandat-atelier-exigence.spec.ts`. Essais adaptés :
  `mandat-atelier-ecrans` (`natures`), `mandat-ch-rd-m-methodes`, `stu-bibliotheque`, `mandat-j2b-preuve` (bloc des deux méthodes),
  référence du Studio (`tests/fixtures/studio-reference/`).

## Commandes exécutées et résultats

Environnement préparé selon COMMUN § 6 (toutes les étapes réussies). L'environnement a redémarré pendant la première passe complète
unitaire et intégration : elle a été relancée (résultats ci-dessous).

- Essais rouges sur la base : unit et intégration → **2 fichiers rouges** (module absent ; 2 essais d'intégration rouges, 2 verts qui
  décrivent l'existant) ; unit-web → **9 rouges, 15 verts**.
- Après le code et les suites de la relecture : les 6 fichiers de la tranche et voisins directs → **67 réussis sur 67**.
- `npm run typecheck` → 0 ; `npm run lint:boundaries` → « conformes » ; `npm run lint:overlaps` → « aucun chevauchement trouvé ».
- Méthodes : `stu-bibliotheque`, `sm36-methodes`, `sm31-methodes-reference`, `mandat-ch-rd-m-methodes`, `d1b-methode-tableau-libre`
  → **360 réussis** ; `regenerer-reference-studio.mjs` → « Référence mise à jour : 2 fichier(s) ».
- e2e (`node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off`), d'abord **passage appliqué dans
  l'arbre de travail, hors commit** :
  - `mandat-atelier-exigence`, `mandat-atelier` → **2 réussis sur 2** ;
  - voisins `mandat-b4-dossier-seance`, `mandat-r2-seance`, `mandat-r2-source`, `meetings`, `proposals`, `sondages-reunion`,
    `sondages-synthese`, `w3-1-parcours-sans-ia`, `w3-3-reunion-assistee` → **21 réussis sur 21** ;
  - puis **passage posé** (tête `faaf00cd2`) : `mandat-atelier-exigence`, `mandat-atelier`, `mandat-r2-seance`, `mandat-r2-source`,
    `meetings`, `proposals`, `sondages-reunion`, `sondages-synthese` → **14 réussis sur 14**.
- `tests/unit-web/` complet, tête `faaf00cd2` (passage posé) → **531 fichiers, 5 365 réussis**. Une passe précédente (avant
  `2a7453b77`) avait trouvé 7 rouges dans `meetings-pieces-indisponibles` (contexte d'essai sans méthode) : corrigé.
- `tests/unit/` et `tests/integration/` complets, en quatre parts `--shard`, lancés sur `d6ad4a5dd` (les commits suivants ne touchent
  que l'interface et ses essais) → **27 541 réussis, 2 échecs attendus, 130 ignorés, 16 échecs de préparation** (part 1 :
  `one-wasm-component`, `documents-one`, `formats-pieces` unit et intégration ; composant OneNote wasm et Bubblewrap absents après le
  redémarrage de l'environnement). Après `apt-get update && apt-get install bubblewrap` et
  `node scripts/one/build.mjs --target wasm …` (manifeste `dd5c7078…1386`, celui de D-228), ces quatre fichiers rejoués seuls →
  **79 réussis sur 79**.
- Après le passage : `npm run typecheck` → 0 ; `lint:boundaries` → « conformes » ; `lint:overlaps` → « aucun chevauchement trouvé ».

## Mutations (une à la fois, quatre fichiers de la tranche, puis restauration)

| # | Mutation | Résultat |
|---|---|---|
| M1 | type d'exigence jamais reconnu | 13 rouges |
| M2 | un type « réunion » accepté comme exigence | 1 rouge |
| M3 | filtre par natures « au moins une » au lieu de « toutes » | 1 rouge |
| M4 | natures non rangées (ordre de la méthode) | 2 rouges |
| M5 | partie locale : ancienne règle action ou décision | 1 rouge |
| M6 | partie locale : tout type accepté | 2 rouges |
| M7 | synthèse : décision proposée aussi | 3 rouges |
| M8 | synthèse : action seule | 3 rouges |
| M9 | fenêtre qui ignore `origin.natures` | 3 rouges |
| M10 | libellé des boutons figé « une action » | 1 rouge |
| M11 | phrase des natures sans « ou » | 1 rouge |
| M12 | geste du panneau sans garde des natures | 1 rouge (essai qui lit le source : le rendu du panneau demande l'API) |
| P1 | garde du passage : droit « partiel » accepté | 1 rouge |
| P2 | garde du passage : réunion non modifiable acceptée | 1 rouge |
| P3 | garde du passage : méthode sans type proposable acceptée | 1 rouge |
| P4 | panneau : geste offert sans `propose` | 1 rouge |

## Commits

- `af49512d1` — essais (rouges sur la base).
- `741576bab` — code, méthodes, empreintes et référence du Studio.
- `6c356c8ae` — suites de la relecture indépendante.
- `d6ad4a5dd` — guides 03, 05, 09 ; `2a7453b77` — libellé de séance sûr sans méthode dans le contexte (régression trouvée par
  la suite unit-web complète : `meetings-pieces-indisponibles`, 7 rouges, verts après).
- `faaf00cd2` — passage des réunions posé, suites de la relecture d'atelier.
- Cette note.

## Relecture indépendante (agent Opus en lecture seule, sans mes conclusions)

Retenu et corrigé : essais qui prenaient Cycle en V 2.3.0 pour une méthode sans rôle (devenus faux après l'ajout du rôle) ; essai
`mandat-j2b-preuve` qui figeait le bloc qualité ; passage de la tranche atelier périmé (`traits`, garde `hasAction`) : mis à jour
ci-dessous ; **le type « Exigence » étant le premier de Cycle en V, la fenêtre s'ouvrait sur « Exigence »** : natures rangées, l'action
reste présélectionnée ; type à la fois exigence et décision offert depuis une synthèse : exclu ; guides 03, 05 et 09 devenus faux ;
noms accessibles « Proposer une action ou une décision » de la séance : suivent les natures ; essai du panneau qui ne lisait que le
source : remplacé par `surveyNatures` essayé sur des méthodes (la liaison au geste reste lue dans le source) ; e2e qui acceptait par
`proposals.accept` : `meetings.acceptProposal` et absence de lien « décidé en » ; origine de l'élément créé vérifiée.

Non retenu, avec la raison :

- *Studio, « Recette et qualité » (`QualityInsert.tsx`) : les choix ne reprennent pas le bloc existant ; déclarer « Cas de test » sur
  un brouillon tiré de Cycle en V retirerait le rôle « Exigences » sans le dire* : défaut antérieur, hors des fichiers de la tranche ;
  écrit en limite, à confier à une tranche du Studio.
- *Message de refus quand le bloc « Recette et qualité » est invalide* : il dit qu'une réunion ne propose que des actions, décisions ou
  exigences, sans dire que le bloc est invalide. Le Studio refuse déjà de publier un bloc invalide ; écrit en limite.

## Passage des réunions : posé dans cette branche

À la demande de la coordination (fil d'orchestration, 2026-12-11 : « pour éviter deux copies, je te l'attribue »), le passage décrit
dans `livraisons/atelier.md` est **posé dans cette branche** (commit `faaf00cd2`), adapté aux natures et avec les suites de la relecture
d'atelier :

- `src/renderer/features/types.ts` : `MeetingProposalSource` (`label`, `excerpt`, `excerptLabel`, `natures: readonly ProposalNature[]`)
  et `MeetingPanelContext.propose?` (ajouts seuls).
- `src/renderer/features/meetings/MeetingView.tsx` (`MeetingContent`) : droit lu par `permissionFor('meetings.createProposal', …)`,
  `propose` remis aux panneaux par la garde pure `meetingProposeOffered` (`common.ts` : droit « yes », réunion modifiable, au moins un
  type proposable) ; rendu de `ProposalDialog` avec `origin={{ excerptLabel, natures }}`.
- Suites de la relecture d'atelier : (1) `MeetingSurveysPanel.tsx` importe `MeetingProposalSource` de `../types` et lit `ctx.propose`
  directement (`SurveyProposalSource` et `offeredPropose` supprimés) ; (2) `proposeGate` reçoit `offered: !!propose` ; (3) essai
  unit-web `mandat-atelier-passage` de la garde : droit « no », « partial » ou non lu, réunion non modifiable, méthode sans type
  proposable → aucun geste (la liaison dans `MeetingContent` est lue dans le source : le rendu statique ne lit pas les droits) ;
  (4) phrase du guide ci-dessous ; (5) titre de la fenêtre sans guillemets imbriqués : « Proposer depuis « Sondage Bilan de l'atelier —
  question Un commentaire ? » » (l'extrait garde ses guillemets).

Ligne proposée pour `docs/CONTRACTS.md` § 8 :

> `MeetingPanelContext.propose?(source: MeetingProposalSource)` (atelier, S16 ; atelier-exigence) : ouvre `ProposalDialog` depuis un
> panneau de réunion avec un extrait, son libellé et les natures proposées (`ProposalNature` : action, décision, exigence) ; absent sans
> droit `meetings.createProposal`, sur une réunion non modifiable ou sans type proposable.

## Phrases du guide pour la coordination

Les phrases du guide 09 proposées par la tranche atelier (section « Sondage d'une réunion ») deviennent, point 5 :

> 5. **Sondage clos** : **Proposer une action depuis la synthèse** (**Proposer une action ou une exigence depuis la synthèse** si la
>    méthode du projet déclare un type d'exigence). La synthèse s'ouvre ; chaque réponse choisie porte un bouton du même nom. Il ouvre
>    la fenêtre **Proposer** de la réunion, avec l'extrait déjà rempli : le sondage, la question et la réponse choisie, sans le nom
>    des répondants.
>    Rien n'est enregistré tant que vous n'avez pas cliqué **Enregistrer la proposition**. Une décision ne peut pas être proposée
>    ainsi : un résultat de sondage n'est pas une décision.

## Limites

- Q12 : aucun poste Windows ; essais sous Linux, application construite.
- Le nom accessible des boutons de séance (`SessionPanel.tsx`) avec « exigence » n'a pas d'essai propre ; le cas sans exigence est
  couvert par les essais existants (`session-console`, e2e des réunions), restés verts.
- Studio : déclarer un autre rôle de « Recette et qualité » réécrit tout le bloc (défaut antérieur, voir la relecture).
- Accès limité non joué (V1 sans comptes, garde dans le passage).

## Relance 1 (coordination, moment C : « prête avec corrections »)

Base `e87b1b15d`. Corrections :

1. En-tête de `cycle-v-2.3.0.ts` et `agilepm-1.3.0.ts` : modification en place du 2026-12-10, accord du propriétaire, règle « figée »
   à partir de la première livraison (commentaire seul : empreintes inchangées, essais des méthodes verts).
2. Note : effets sur un espace de recette existant et consigne de recréation (section ci-dessus).
3. `SessionPanel.tsx` : conversion de type de `ctx.method` retirée ; l'essai `meetings-pieces-indisponibles` reçoit un contexte complet
   (`method: { definition: simpleMethod }`).
4. e2e `mandat-atelier-exigence`, étape 5 : acceptation par l'onglet « Propositions » de la réunion (bouton « Accepter » de la carte ;
   la fenêtre des réunions n'a pas de bouton « Valider »), ligne « Acceptée EX-… » vérifiée, puis l'exigence relue par l'API.
5. `proposalSource` : « Sondage : Bilan de l'atelier — question : Un commentaire ? » (essais unit-web et e2e alignés).

Vérifications de la relance : `npm run typecheck` → 0 ; `lint:boundaries` → « conformes » ; `lint:overlaps` → « aucun chevauchement
trouvé » ; `tests/unit-web/` complet → **531 fichiers, 5 365 réussis** ; voisins unit et intégration (`mandat-atelier-exigence`,
`mandat-ch-rd-m-methodes`, `stu-bibliotheque`, `mandat-j2b-preuve`, `proposals-kinds`, `sm02-reference`) → **335 réussis** ; e2e
`mandat-atelier-exigence`, `mandat-atelier`, `mandat-r2-seance`, `mandat-r2-source`, `meetings`, `proposals`, `sondages-reunion`,
`sondages-synthese` → **14 réussis sur 14**.

## Questions pour le propriétaire

Aucune nouvelle. La modification en place des deux méthodes fournies repose sur sa phrase du 2026-12-10 ; la coordination peut
préférer des versions nouvelles (voir « Décision prise »).
