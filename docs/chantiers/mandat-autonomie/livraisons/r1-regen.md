# Livraison r1-regen — régénérer le brouillon du compte rendu sans perdre les corrections (mandat D-288, vague 6)

- Consigne : `docs/chantiers/mandat-autonomie/consignes/r1-regen.md` ; règles communes : `consignes/COMMUN.md`.
- Branche : `claude/mandat-r1-regen`. Base : `71988ef78e8e39a89adaaefe4d6ea26b84f84088`. Registre : CH-346.
- Lignes couvertes : **RD-3g**, **UC-32**.
- **Statut : livré sur la branche, non intégré.** Un passage (`index.ts:111`) est indispensable au fonctionnement : il est
  posé dans un commit isolé (`a9a0dbc7`), à garder ou reprendre par la coordination (voir « Passages »). La tranche n'est
  terminée qu'après intégration et vérification sur le produit assemblé.

## Ce que le chef de projet peut faire

Claire corrige le brouillon du compte rendu et enregistre. Quand la réunion change ensuite (note ajoutée, participante),
« Régénérer à partir de la réunion » reprend le nouveau texte **sans effacer sa correction**. Si la même phrase a changé des
deux côtés, Project OS montre les deux textes et Claire choisit, section par section.

## Ce qui est livré

- **Base durable** : migration `meetings.0006_minutes_generated_base` (colonne `generated_sections` de
  `meeting_minutes_drafts`, ajout seul). Elle est écrite à chaque génération, dans la même transaction, avec le texte
  généré. Elle est relue après fermeture et réouverture de l'espace.
- **Fusion de régénération** : `mergeRegeneratedSections` (`src/core/meetings/merge.ts`, fonction ajoutée ;
  `mergeMinutesSections` inchangée). Elle traite chaque cas du § 4.3, rend **toutes** les sections et **tous** les conflits,
  et garde l'ordre et les titres de la nouvelle génération, puis les sections gardées. `_sondages` reste hors fusion.
- **Service** (`generateMinutes` et ses aides) :
  - un conflit sans résolution renvoie `CONFLICT` sans rien écrire ; `details` = `{ rev, sections: [{ key, title, mine, theirs, base }] }` ;
  - `expectedRev` dépassée renvoie `CONFLICT` « Le brouillon a été modifié entre-temps. … » ;
  - résolutions `mine`, `theirs`, `remove`, `text` ;
  - journal `minutes_generated` : « Brouillon régénéré (Réunion) : 1 correction gardée, 1 section reprise », nombres en donnée ;
  - un brouillon ancien sans base est régénéré comme avant ;
  - « Sondages », clôture (`generateMinutesOnClosure`), refus des projets clôturés et empreinte de la source : comme avant.
- **Transport et rejeu** :
  - avant la capture, le service écrit dans les paramètres `mergedSections` (texte retenu), `generatedSections` (nouvelle
    base) et `expectedRev` (révision de départ) ;
  - au rejeu, ces valeurs sont posées telles quelles si la révision concorde. Si le texte est déjà présent, l'effet est tenu
    et l'événement est reproduit. Sinon : `CONFLICT`. Jamais de nouvelle fusion ni de nouvelle génération ;
  - une opération ancienne, sans ces paramètres, se rejoue comme avant (tout est remplacé, sans fusion) ;
  - si l'appelant envoie `mergedSections` ou `generatedSections` à l'origine : refus `VALIDATION`.
- **Écran** (`DraftEditor` seulement, plus `MinutesRegenerateConflicts.tsx` et `r1-regen.css`, neufs) :
  - « Régénérer » est grisé, avec « Enregistrez d'abord vos corrections », quand des corrections ne sont pas enregistrées ;
  - la confirmation dépend de la base : avec base, « Vos corrections enregistrées seront gardées quand c'est possible. En cas
    de doute, Project OS vous demandera. » ; sans base, le texte d'avant ;
  - la fenêtre de conflit montre les deux textes côte à côte et trois choix (« Retirer la section » quand la réunion ne la
    produit plus). Il n'y a aucun choix par défaut : « Appliquer » reste grisé tant qu'une section n'est pas tranchée.
    « Annuler » ne fait rien. La fenêtre s'utilise au clavier seul, et le focus revient au bouton d'origine (après
    « Annuler » comme après « Appliquer ») ;
  - une phrase d'état s'affiche, par exemple « 1 correction gardée, 1 section reprise de la réunion. ».

## Preuves

| Ligne | Preuve |
|---|---|
| Fusion, chaque cas du § 4.3, ordre, conflits multiples, `_sondages` | unitaire `tests/unit/mandat-r1-regen.test.ts` (13) |
| Geste, conflit puis résolutions, `expectedRev`, réouverture, brouillon ancien, type changé, Sondages, refus des paramètres transportés, projet clôturé, rejeu (capté, tel quel, effet tenu, divergé, ancien) | intégration `tests/integration/mandat-r1-regen.test.ts` (11) |
| Bouton grisé, confirmation selon la base, fenêtre (trois choix, « Retirer »), phrase d'état | unit-web `tests/unit-web/mandat-r1-regen-ecrans.test.ts` (8, rendu statique) |
| (a) geste ; (d) « Annuler » ; (b) « Garder ma correction » au clavier puis publication v1 ; (c) fermeture, réouverture, régénération | e2e `tests/e2e/mandat-r1-regen.spec.ts` (2 parcours) |

**Essais rouges d'abord** : prouvés sur la base, avec les seuls fichiers d'essai neufs, en deux temps.
- Unitaire et intégration, dans l'arbre de travail avant toute écriture de code : 22 rouges et 2 verts sur 24.
- Puis les trois fichiers ensemble dans un worktree jetable de `71988ef7` : 22 rouges, 2 verts, et le fichier unit-web
  rouge à l'import.
- Les 2 verts sont des refus déjà tenus par la base : paramètres inconnus refusés par le schéma strict, et projet clôturé.

**Non couvert** :
- l'accès limité, sans objet : aucune méthode ni aucun droit neuf ; V1 sans comptes (D-291 Q25) ;
- le rejeu « reçu » réel entre deux postes : il est seulement simulé (`capture.replay`), car il n'y a pas de rejeu reçu en V1 (D-289 Q4).

## Changements visibles

- La confirmation de régénération change de texte quand une base existe. La régénération garde alors les corrections au
  lieu de les remplacer. C'est le but de la tranche, et c'est essayé.
- « Régénérer » est grisé tant que des corrections ne sont pas enregistrées. Avant, elles étaient perdues sans le dire.
- Un conflit ouvre une fenêtre de choix. Avant, rien n'était demandé et tout était remplacé.
- Le message de succès donne le bilan. Le journal dit « Brouillon régénéré (…) : … » quand la régénération est fusionnée ;
  sinon, le libellé d'avant.
- Les brouillons anciens sans base ne changent pas de comportement.
- (Relance 1) Un **résumé rédigé par une IA**, entré dans le brouillon, est maintenant **gardé** à la régénération : sa
  section générée est vide, donc « leur = base » et la correction est gardée. Avant : vidé.
- (Relance 1) Une **correction faite en séance** puis enregistrée est gardée à la régénération (`tests/e2e/meetings.spec.ts`,
  l. 207-211 : « Relu en séance. » reste) ; la capture `c05-compte-rendu-publie` du guide 09 change en conséquence.
- (Relance 1) « Régénérer » est aussi grisé tant que le bandeau « corrections retrouvées » est là (non rétablies).

## Contrat et migration

- **Contrat, ajout seul** (`src/core/contracts/api/meetings.ts`) :
  - `meetings.generateMinutes` reçoit des paramètres facultatifs : `expectedRev`, `resolutions`, `mergedSections`,
    `generatedSections` ;
  - `MinutesDraft` gagne `regenerationBase?` et `regeneration?` ;
  - types neufs : `MinutesRegeneration`, `MinutesRegenerationConflictDetail`.
- `regenerationBase` n'est pas listé au § 4.4 : l'écran en a besoin pour choisir le texte de la confirmation. **À inscrire.**
- Le résultat de `generateMinutes` ne porte `regeneration` que si le bilan dit quelque chose. Une régénération à
  l'identique rend le brouillon seul, comme avant : l'essai `sondages-reunion-compte-rendu` compare le résultat à
  `meetings.get`.
- Ligne proposée pour `docs/CONTRACTS.md` § 8 :

  > | 2026-12-09 | `src/core/contracts/api/meetings.ts` : `meetings.generateMinutes` + `expectedRev?`, `resolutions?`, `mergedSections?`, `generatedSections?` (écrits par le service seul, refus à l'origine) ; `MinutesDraft.regenerationBase?` (vrai si le brouillon garde sa base de génération ; l'écran choisit le texte de la confirmation), `MinutesDraft.regeneration?` ; `MinutesRegeneration`, `MinutesRegenerationConflictDetail` ; constantes `MINUTES_SECTION_BODY_MAX`, `MINUTES_TRANSPORT_MAX_SECTIONS` (bornes du transport, tenues aussi à l'origine) (mandat D-288, r1-regen ; RD-3g, UC-32) | **Régénération qui garde les corrections.** Fusion à trois points par section contre le texte de la dernière génération (`meeting_minutes_drafts.generated_sections`) ; conflit → `CONFLICT` sans écriture, `details.sections` complet ; résolutions par section ; transport du texte retenu et de la base, rejeu posé tel quel. Brouillon ancien sans base : comme avant. | Additif. Migration `meetings.0006_minutes_generated_base` (colonne ajoutée, table répliquée). Aucune méthode ni droit neuf. |

- **Migration** `meetings.0006_minutes_generated_base` : DDL seul, aucune donnée lue. Empreintes (outil de
  `migrations-frozen.test.ts`) :
  - `INTEGRATED` : `'meetings.0006_minutes_generated_base': 'a6009b40da06c923299972116ff7fab562b8372bfb0c85867e862deb9e38379f'`
    (vérifié : avec cette ligne, `migrations-frozen` passe, 180 réussis et 1 sauté) ;
  - `INTEGRATED_SOURCES`, non nécessaire pour une migration sans boucle de données. Si la coordination la veut quand
    même : `90ebc18a194114effc01a4001dd181f7b28565a24cd19149bd96d86c25e83784`.

## Fichiers modifiés

- `src/core/meetings/merge.ts` : une fonction ajoutée, avec ses types.
- `src/backend/modules/meetings/service.ts` : `generateMinutes` et ses aides (`generatedBase`, `mergeRegeneration`,
  `writeGeneratedMinutes`, `recordGeneration`, `replayGeneratedMinutes`, `regenerationOf`, `withRegeneration`), plus
  `DraftRow` et `toDraft` (lecture de la colonne).
- `src/backend/modules/meetings/migrations.ts` : `meetings.0006`.
- `src/core/contracts/api/meetings.ts` : ajouts.
- `src/renderer/features/meetings/MinutesPanel.tsx` : `DraftEditor` seulement, imports compris. La partie export avec modèle
  n'est pas touchée.
- Fichiers neufs : `src/renderer/features/meetings/MinutesRegenerateConflicts.tsx`, `src/renderer/features/meetings/r1-regen.css`.
- **Hors attribution** : `src/backend/modules/meetings/index.ts:111`, une ligne, dans un commit isolé. Voir « Passages ».
- Essais neufs : les quatre fichiers `mandat-r1-regen*`.
- Cette note.

## Commandes exécutées (Linux, historique complet : `git fetch --unshallow`, `990da057` présent)

- `npx vitest run tests/unit/mandat-r1-regen.test.ts tests/integration/mandat-r1-regen.test.ts tests/unit-web/mandat-r1-regen-ecrans.test.ts …` :
  vert (24 + 8).
- Unitaires voisins (`c1-texte-parle`, `meetings-merge`, `migrations-frozen`, `minutes-*`, plus le mien) : 247 réussis,
  1 sauté, **1 rouge attendu** (`migrations-frozen`, complétude : passage ci-dessous).
- Intégration voisine (`meetings*`, `c1-*`, `sondages-reunion*`, `cr-modele-export`, `cr-modele-rendu`,
  `essai-saisie-seance`, `f1a-*`, `sav-anon-*`, `f3b-garde-inventaire`, `equipe-droits-g1a-sens-inchange`, plus le mien) :
  40 fichiers, 455 réussis, 1 sauté.
- unit-web (`mandat-r1-regen-ecrans`, `minutes-motif`, `c1-compte-rendu-choix`, `ui-sombre-clair-identique`) : 123 réussis.
- `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers> --trace off` :
  - mes 2 parcours plus `scr-seance-compte-rendu`, `c1-compte-rendu-choix`, `sondages-reunion`, `meetings`,
    `bao9-compte-rendu-smtp` et `mandat-b4-dossier-seance` : **13 réussis** ;
  - après la reprise de relecture : `mandat-r1-regen` et `meetings` rejoués, 5 réussis.
- `npm run typecheck` : propre. `npm run lint:boundaries` : « conformes ». `npm run lint:overlaps` (statique) : « aucun
  chevauchement trouvé ».

## Mutations (une à la fois, dans un worktree jetable ; restauration : 24 sur 24 verts)

| Mutation | Essais rouges |
|---|---|
| Base non écrite à la génération | 5 |
| Base lue en mémoire seulement | 8, dont la réouverture |
| Premier conflit seulement | 2 |
| « Mien = base » traité comme une correction | 4 |
| Rejeu qui refusionne | 2 |
| Écriture malgré un conflit | 3 |

Les mutations ont été rejouées sur le code repris après relecture, avec les mêmes résultats.

## Relecture indépendante (agent en lecture seule, diff et consigne, sans mes conclusions)

Corrigé :
- (1) la fenêtre plantait si une nouvelle liste de conflits revenait à la même révision : la clé suit maintenant la liste ;
- (3) le journal n'était pas reproduit au rejeu « effet déjà tenu » ;
- (4) `meeting_minutes_choice` (propre au poste) n'était plus écrit au rejeu transporté : rétabli comme avant ;
- (6) le focus n'était pas rendu après « Appliquer » : il l'est maintenant, et l'e2e le vérifie ;
- (8) le journal disait « 0 correction gardée, 0 section reprise » : il dit maintenant « aucun changement » ; « Garder » et
  « Prendre » ne rognent plus le texte.

Non retenu, avec la raison :
- **(2) Une section gardée par « Garder » (absente de la nouvelle génération) redemande « Garder / Retirer » à chaque
  régénération.** C'est voulu : l'autre choix (mettre la section gardée dans la base) la ferait retirer en silence à la
  régénération suivante, contraire à « aucun choix silencieux ». Choix à confirmer ci-dessous. Même raison pour une section
  corrigée hors base qui réapparaît : elle est comparée à une base vide et part en conflit, sauf texte identique.
- **(4 bis) Empreinte et mention du mode dans le journal recalculées au poste qui rejoue.** Comportement d'avant au rejeu ;
  `publishMinutes` compare de toute façon à l'empreinte calculée au poste. Pas de rejeu reçu en V1.
- **(5) La phrase « 1 correction gardée, 1 section reprise de la réunion » demande une participante ajoutée.** Dans
  le modèle réel, toutes les notes des points sont dans la seule section « Faits et échanges ». La correction de
  « Recette métier » et la note de « Planning » y sont fusionnées, et comptées comme « 1 correction gardée ». Les essais
  ajoutent Marie Martin aux participants pour obtenir aussi « 1 section reprise ». Sans elle, le message est
  « 1 correction gardée. », ce qui est exact. Écrit ici plutôt que maquillé.
- **(7)** La note manquait au moment de la relecture : c'est ce fichier. `index.ts` et `regenerationBase` : voir
  « Passages » et « Contrat ».

## Commits

- `a9a0dbc73040f322f345ec5a7ad62d4598233883` : passage `index.ts:111`, isolé.
- `a4eadc2d5e9dad5af1cca27443a4721dce59adce` : la tranche (code et essais).
- `2bfa1843109374973ba178f86c57f4ea609b68fb` : reprise après relecture.
- Le commit de cette note suit. Son hash complet est dans le message de fin de session.

## Choix de la session, à confirmer

Les lectures de la coordination sont retenues telles quelles :
- conflit : rien n'est écrit, choix par section ;
- section corrigée absente de la nouvelle génération : « Garder » ou « Retirer » ;
- section nouvelle : ajoutée ;
- « Sondages » : règle d'avant ;
- corrections non enregistrées : enregistrer d'abord ;
- brouillon ancien : comme avant ;
- rejeu : posé tel quel ; opération ancienne : comme avant.

S'y ajoutent ces choix de la session :
1. **Section gardée hors génération** : elle reste hors base, donc la question revient à chaque régénération (voir relecture, point 2).
2. **Une résolution qui vise une section qui n'est plus en conflit** (le texte de la réunion a changé entre-temps) :
   `CONFLICT` avec la liste à jour. Aucun choix appliqué en silence.
3. **Le transport a lieu à chaque génération, y compris la première et celle d'un brouillon ancien.** Au rejeu, le texte
   transporté est posé, sans régénération locale. Pour la première génération, `expectedRev` est absent : le rejeu exige
   qu'aucun brouillon n'existe, ou que le même texte soit déjà là. **Rejeu d'une première génération sur un poste qui a
   déjà un brouillon (texte différent) → `CONFLICT`** (avant : tout était remplacé).
4. **Classement du bilan.** `kept` : la correction reste telle quelle. `merged` : fusion ligne à ligne ou texte écrit par la
   personne. `taken` : nouveau texte de la réunion. `added` : section nouvelle. `removed` : section retirée. L'écran et le
   journal comptent « corrections gardées » = `kept` + `merged`, et « sections reprises » = `taken` + `added`.
5. **`MinutesDraft.regenerationBase`**, ajout au contrat non prévu au § 4.4 (voir « Contrat »).

## Passages demandés à la coordination

1. **`src/backend/modules/meetings/index.ts:111`** — **accepté par la coordination en relance 1 et inscrit à mon attribution
   (CH-346)**, gardé tel quel. Le texte devient
   `'meetings.generateMinutes': (p) => m().generateMinutes(p.meetingId, p),`. Sans ce changement, le service ne reçoit ni
   `expectedRev`, ni `resolutions`, et ne peut pas écrire le transport dans les paramètres captés. La ligne est posée dans
   le commit isolé `a9a0dbc7`, pour que les essais et l'e2e jouent : à garder (ou à reposer) à l'intégration.
2. **`tests/unit/migrations-frozen.test.ts`**, dans `INTEGRATED` :
   `'meetings.0006_minutes_generated_base': 'a6009b40da06c923299972116ff7fab562b8372bfb0c85867e862deb9e38379f',`.
   `INTEGRATED_SOURCES` : rien (voir plus haut).
3. **`src/core/access/profiles.ts:446`**, le texte de `meetings.generateMinutes` devient :
   `'meetings/service.ts, generateMinutes : crée le brouillon du compte rendu ou en refait le texte (`UPDATE` de sa ligne, `rev + 1`) ; le texte de la dernière génération est gardé avec le brouillon (`generated_sections`) et les corrections enregistrées sont fusionnées avec le nouveau texte, conflit → refus sans écriture ; brouillon ancien sans base : tout est remplacé ; contenu d’une chose qui garde son identifiant (critère borné R1) ; les versions publiées ne sont pas touchées.'`
   Les numéros de ligne sont retirés exprès : ils ont déjà vieilli.
4. **`src/backend/modules/sync/recovery-fields.ts:154`** (`'meetings.generateMinutes': none()`) : **reste juste.** Le
   texte retenu voyage maintenant dans les paramètres de l'opération (`sync_ops.params`), comme pour
   `meetings.saveMinutesDraft`, qui reste lui aussi `none`. Même limite écrite (l. 35-37).
5. **Anonymisation** (`src/backend/modules/backup/anonymize.ts`, `tests/integration/sav-anon-inventaire.test.ts`) : aucun
   essai `sav-anon-*` ne rougit avec la colonne neuve. `generated_sections` est un texte libre de même nature que
   `sections`, et doit recevoir le même traitement. Je n'ai trouvé aucun classement par colonne pour
   `meeting_minutes_drafts` dans `anonymize.ts` : la règle générale des textes s'applique. À confirmer par la coordination ;
   si un classement explicite existe ailleurs, y ajouter `generated_sections` comme `sections`.
6. **`tests/unit/f1a-classement-tables.test.ts`** : aucun changement attendu (pas de table neuve).
7. **`docs/CONTRACTS.md` § 8** : la ligne proposée plus haut.
8. **Registre** : transfert limité de `MinutesPanel.tsx` (`DraftEditor` seulement) déjà annoncé par la consigne ; fichiers
   neufs `MinutesRegenerateConflicts.tsx` et `r1-regen.css`.
9. Aucun autre essai existant n'est devenu faux. Les essais voisins sont verts, en particulier
   `sondages-reunion-compte-rendu` : il compare le résultat de `generateMinutes` à `meetings.get`, et reste juste parce
   qu'un bilan vide n'est pas rendu.

## Phrases du guide pour la coordination (guide 09, tenu par r1-sources)

- `docs/guide/09-reunions-enregistrements.md`, l. 148-151. Remplacer « Utilisez **Régénérer à partir de la réunion** puis
  **Confirmer la régénération** : les corrections faites à la main dans le brouillon sont alors remplacées. Les versions
  déjà publiées ne sont jamais touchées. » par :

  > Enregistrez d'abord vos corrections (tant qu'elles ne le sont pas, **Régénérer à partir de la réunion** est grisé), puis utilisez **Régénérer à partir de la réunion** et **Confirmer la régénération** : vos corrections enregistrées sont gardées et le nouveau texte de la réunion est repris. Si une même phrase a changé à la fois dans vos corrections et dans la réunion, Project OS montre les deux textes de la section : choisissez **Garder ma correction**, **Prendre le nouveau texte** ou **Écrire le texte** (**Retirer la section** si la réunion ne la produit plus), puis **Appliquer** ; **Annuler** ne change rien. Un message dit ensuite ce qui a été fait, par exemple « 1 correction gardée, 1 section reprise de la réunion ». Un brouillon préparé avant cette version est régénéré comme avant : ses corrections sont remplacées, et l'écran le dit. Les versions déjà publiées ne sont jamais touchées.

- Même guide, l. 186-188. Après « … qui applique le choix. », ajouter :

  > Vos corrections enregistrées dans le brouillon sont gardées à la régénération ; en cas de doute, Project OS vous demandera quel texte retenir. Un résumé rédigé par une IA, déjà repris dans le brouillon, est gardé lui aussi.

- Même guide, première phrase de remplacement ci-dessus (l. 148-151) : ajouter à la fin « Des corrections retrouvées
  après une fermeture inattendue doivent d'abord être rétablies et enregistrées, ou ignorées. »
- **Capture `c05-compte-rendu-publie`** (guide 09, l. 159, produite par `tests/e2e/meetings.spec.ts:219`) : elle change. La
  correction « Relu en séance. » faite dans « Faits et échanges » avant la régénération est maintenant gardée et figure
  dans la version publiée (avant : remplacée par le texte généré). À reprendre à l'intégration avec les autres captures.

## Questions pour le propriétaire

Aucune bloquante. Une à regrouper par la coordination : faut-il qu'une section gardée par « Garder » (et que la réunion ne
produit plus) cesse d'être redemandée aux régénérations suivantes ? Choix prudent retenu : elle est redemandée.

## Limites

- **Q12** : aucun poste Windows ni fichier Office réel joué. Essais sous Linux, Electron construit.
- Le rejeu entre postes est seulement simulé (`capture.replay`) : pas de rejeu reçu en V1 (D-289 Q4).
- L'essai d'écran unit-web est un rendu statique (pas de DOM) : les interactions (grisé dynamique, clavier, focus) sont
  prouvées par l'e2e.
- Captures d'écran : `test-results/screens/r1-regen-0*.png`, produites localement, non versionnées.

## Relance 1 (moment C, consigne `r1-regen-relance1.md` lue sur `1a481695`)

Verdict de la coordination : « prête avec corrections ». La ligne `index.ts:111` est acceptée et inscrite à CH-346.
Commits de la relance :
- `2ea18104df6f5305b465b3cd578c92a00449a9d9` : code et essais ;
- `e0a33acb36f6fc759f46910663bfd7871ca516a5` : note, état intermédiaire ;
- un dernier commit : cette section.

### Bloquants

**B1. Règle de fusion réutilisée.** Pour chaque section qui a une base, `mergeRegeneratedSections` appelle maintenant
`mergeMinutesSections` (CH-12, MA48-9). La seule règle propre à la régénération concerne la section corrigée sans base :
texte identique → ce texte, sinon conflit. Plus aucun appel direct à `node-diff3` hors de `mergeMinutesSections`.

Mutations qui touchent `mergeMinutesSections` :
- « mien = base » gardé comme correction : 6 rouges, dont 3 essais de régénération ;
- tout recouvrement compté comme conflit : 6 rouges, dont « fusion ligne à ligne » de la régénération et le geste
  d'intégration.

**B2. Marque du texte parlé gardée.**
- `drafted_spoken` est écrit après la fusion (`writeDraftedChoice`).
- La marque reste à 1 si elle l'était et que le texte écrit garde du texte de l'ancien brouillon : une section qui n'est
  pas celle de la nouvelle génération (gardée, fusionnée, résolue par `mine` ou `text`). C'est le choix prudent.
- Même règle au rejeu transporté.
- Essais d'intégration, espace individuel et espace d'équipe (mode forcé à « notes ») :
  - après « Garder ma correction » : `minutesSource.draftBase.spokenIncluded` vaut vrai, le fichier du projet ne reprend
    pas ce brouillon (`collectProject … notCarried.meeting_minutes_drafts` = 1) et la copie d'un invité non plus
    (`guestDocument(...).minutesDraft` = `null`) ;
  - après « Prendre le nouveau texte » : la marque suit la génération (0).
- Mutation « marque d'après la seule génération » : 2 rouges.
- Marque de départ : posée par écriture directe, comme `tests/integration/f1a-montage.ts`. Une vraie transcription
  demande le serveur simulé de C1, que cet essai n'a pas repris.

### Non-bloquants

1. **Bornes du transport tenues à l'origine.**
   - Constantes du contrat (ajout) : `MINUTES_SECTION_BODY_MAX` (200 000) et `MINUTES_TRANSPORT_MAX_SECTIONS` (60). Le
     schéma les utilise.
   - Le service refuse `VALIDATION` avant toute écriture : « La section « Faits et échanges » dépasse 200 000 caractères :
     raccourcissez les notes de la réunion avant de générer le brouillon. »
   - Essai d'intégration : rien n'est écrit.
2. **Corrections retrouvées non rétablies.** Tant que le bandeau est là, « Régénérer » est grisé, avec « Enregistrez
   d'abord vos corrections ». Essai unit-web avec une copie locale simulée ; mutation : 1 rouge.
3. **Changements visibles et guide.** Résumé par une IA gardé, correction faite en séance gardée, capture `c05` : écrits
   sous « Changements visibles » et « Phrases du guide ».
4. **Essais plus précis.**
   - Projet clôturé : le refus d'aujourd'hui est `FORBIDDEN` (refus du noyau, `projects.assertWritable`), pas `IMMUTABLE`.
     L'essai vise le code réel et le mot « clôturé ».
   - Réunion annulée : `IMMUTABLE` avec la phrase exacte, ajoutée.
   - e2e (b) au clavier seul : la fenêtre pose le focus sur le premier choix, Espace coche, Tab jusqu'à « Appliquer »,
     Entrée. Le focus revient au bouton d'origine.
5. **Journal du rejeu « effet déjà tenu ».** Limite écrite, non transportée. Dans cette branche, le rejeu écrit le libellé
   d'une génération simple (« Brouillon du compte rendu généré (…) »), sans les nombres. Le brouillon d'avant n'existe plus
   au poste : le bilan ne peut pas être recalculé, et le transporter demanderait un paramètre de plus au contrat.
   L'événement existe, ses nombres manquent. Pas de rejeu reçu en V1.
6. **Forme.**
   - Un seul import de `../../components/ui`.
   - Commentaire orphelin du bilan replacé au-dessus de `regenerationOf`.
   - Journal sans zéros (« 1 correction gardée », « aucun changement » si rien), comme l'écran.
7. **Note.**
   - `regenerationBase` et les constantes figurent dans la ligne de `CONTRACTS.md`.
   - Le texte de `profiles.ts:446` est complété (« brouillon ancien sans base : tout est remplacé »).
   - Les choix à confirmer sont complétés : « Garder » redemandé à chaque régénération, résolution périmée → `CONFLICT`,
     rejeu d'une première génération sur un poste qui a déjà un brouillon → `CONFLICT`.
   - Essais qui appellent `generateMinutes`, non rejoués au premier passage, puis rejoués :
     `collaboration-l7-preuve`, `scr-a2b-hook`, `scr-a3-minutes-items`, `scr-a4-fingerprint`, `scr-a5-export`,
     `scr-a5b-doublon`, `scr-a6-docx`, `scr-p-pack`, `scr-s1-saisie`, `acces-canaux-reunion`, `bao9-piece-smtp`,
     `conn-m365-piece`, `cf-courriel-suites-piece`, `coord-d267-docx-date`. Résultat : **14 fichiers, 94 réussis**.

### Commandes et résultats (Linux, historique complet)

- Mes essais : 15 unitaires, 16 d'intégration, 9 unit-web, tous verts. e2e `mandat-r1-regen` : **2 réussis**.
- e2e `mandat-r1-regen`, `meetings`, `scr-seance-compte-rendu`, `communications` : **7 réussis**.
  `tests/e2e/cr-modele-export.spec.ts` n'existe pas : seul l'essai d'intégration `cr-modele-export` porte ce nom, et il est
  vert dans la suite complète.
- `npx vitest run tests/unit/` : 773 fichiers, **11 417 réussis**, 49 sautés, **1 rouge attendu** (`migrations-frozen`,
  complétude). Avec l'empreinte proposée dans `INTEGRATED`, il passe (vérifié au premier passage, migration inchangée
  depuis).
- `npx vitest run tests/unit-web/` : 506 fichiers, **5 093 réussis**.
- `npx vitest run tests/integration/` : 1 070 fichiers (4 sautés), **10 287 réussis**, 2 échecs attendus (`expected fail`),
  81 sautés, **0 échec**.
- `npm run typecheck` : propre. `npm run lint:boundaries` : « conformes ». `npm run lint:overlaps` : « aucun chevauchement
  trouvé ».
- Mutations, une à une, dans un worktree jetable : M1 à M9 toutes rouges ; 47 sur 47 verts après restauration.

| Mutation | Rouges |
|---|---|
| Base non écrite | 5 |
| Base en mémoire | 10 |
| Premier conflit seul | 2 |
| Règle MA48-9 « mien = base » | 6 |
| Rejeu qui refusionne | 2 |
| Écriture malgré un conflit | 3 |
| Réglage MA48-9 | 6 |
| Marque du texte parlé | 2 |
| Bandeau ignoré | 1 |
