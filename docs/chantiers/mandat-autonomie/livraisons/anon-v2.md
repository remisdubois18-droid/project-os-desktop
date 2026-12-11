# Livraison — tranche anon-v2 (mandat D-288, vague 8, CH-362)

- **Statut : livré, relance 1 appliquée** (`consignes/anon-v2-relance1.md`), à intégrer et à vérifier par la coordination sur le produit assemblé. Un essai existant est rouge, comme
  prévu : la complétude de `migrations-frozen` attend le passage P1.
- **Base :** `5e40bbc290206923873307c606a75af15d54bc79` (branche `claude/mandat-autonomie-cp`).
- **Branche :** `claude/mandat-anon-v2`. Relance 1 : `origin/claude/mandat-autonomie-cp` (tête
  `a072a5b719ee600987b57900993f09b3582b4dbd`) fusionnée par `9bddd46a1adc4a77e5d606d6fad421130a220e4d`, sans réécriture. Aucune autre
  branche n'a été fusionnée.
- **Historique :** complet. `git fetch --unshallow origin` a été fait, et `git cat-file -e 990da057^{commit}` réussit.

## Ce que le chef de projet peut faire

Claire publie le compte rendu « texte parlé » d'un COPIL, puis la conservation efface la transcription. Elle exporte ensuite ses
données en mode anonymisé : « Paul Durand », qui parlait dans le VTT, n'est écrit nulle part, ni dans le brouillon, ni dans sa base de
génération, ni dans les versions publiées. Les noms écrits seulement dans les rôles du projet ne sortent pas en clair non plus :
titulaire d'un rôle, titulaire et délégataire d'une absence, titulaire absent nommé par un visa « par délégation de … ». Les libellés
des rôles restent.

## Lignes couvertes et preuves

UC-03 et UC-32. Ce sont la suite P1 d'anon-intervenants et la suite de j4b (`given_as`, `role_assignments`).

| Ligne (consigne § 5) | Preuve |
| --- | --- |
| VTT importé, brouillon, publication, conservation, export anonymisé : nom absent partout | intégration `mandat-anon-v2.test.ts`, cas 1. Le témoin en clair montre la transcription vide et « Paul Durand » dans `sections`, `generated_sections` et la version publiée. Dans l'export anonymisé, aucun de « Paul Durand », « Paul », « Durand », « Marie Martin ». La correspondance est la même dans la colonne et dans le texte. Aussi e2e `mandat-anon-v2.spec.ts` |
| Régénération après une seconde importation : union des intervenants | cas 2. La liste vaut `Marie Martin, Paul Durand, Zoé Roux, Speaker 2, 1`, sans vide ni doublon. Une correction manuelle garde « Paul Durand » dans une section : il est quand même remplacé à l'export |
| Rôles du projet et absence : titulaire et délégataire absents | cas 4 (rôles tenus) et cas 5 (rôles passés à Inès Moreau et Hugo Bernard ; Marie Martin et Luc Petit ne sont plus écrits que comme titulaire et délégataire relevés dans l'absence) |
| `given_as` : nom absent | cas 7 (visa par délégation réel) et cas 8 (relevé posé en base, seul endroit où « Agathe Leroy » est écrite) |
| Libellés gardés | cas 2 : « Speaker 2 » et « 1 » restent dans la colonne et dans le texte. Cas 4 et 7 : « Responsable du budget », « Suppléant » et les dates d'absence restent |
| Intervenant vide : rien | cas 2 : le passage sans intervenant n'ajoute rien à la liste |
| Mode « notes » : aucune liste | cas 3 (garde verte aussi sur la base, sans valeur de rouge) |
| Relecture, point 1 : un brouillon régénéré en mode « notes » ne garde plus la liste et ne fait voyager aucun nom tiré de la voix | cas 3 bis. `speakers` vaut NULL dans le brouillon et dans la version publiée. Le fichier du projet en clair (`projectfile.build`) est lisible (témoin « COPIL du partenaire ») et ne contient pas « Paul Durand » |
| Forme inattendue des rôles | cas 6 : JSON illisible et valeurs qui ne sont pas des textes. L'export ne tombe pas. C'est une garde, pas un essai rouge |
| Parcours d'écran | e2e, sur l'application construite. Claire importe le VTT par l'écran, pose les repères, génère, publie, règle la conservation à un jour depuis « Enregistrements », puis l'applique trois jours plus tard. Le harnais avance l'horloge du processus principal ; le produit ne lit aucune variable. Elle exporte ensuite en anonymisé et en clair depuis « Sauvegarde et restauration ». Pannes : l'aperçu avant l'échéance ne propose rien à supprimer, et la fenêtre d'enregistrement annulée n'écrit rien et n'affiche aucune erreur |

**Rouges d'abord, sur la base** (seul le fichier d'essai neuf est ajouté). 6 cas sont rouges. Les deux cas de l'étape 1 tombent sur la
colonne absente ; les quatre cas de l'étape 2 tombent sur `not.toContain('Marie Martin' | 'Agathe Leroy')`. Le cas « mode notes » est
vert : c'est une garde. Les cas 3 bis et 6 ont été ajoutés après coup : 3 bis après la relecture, et il est rouge par mutation ; 6 est
une garde.

**Non couvert :**
- Accès limité : la tranche ne touche aucun droit. L'export anonymisé reste réservé à qui peut tout lire.
- Rejeu d'une opération (reçue, locale ou au point) : aucun essai. Voir les choix et les limites.

## Changements visibles

- Export anonymisé :
  - les intervenants du texte parlé sont remplacés même après la conservation ;
  - les titulaires et délégataires des rôles du projet sont remplacés ;
  - le titulaire absent de `given_as` est remplacé.
- Les numéros « Personne N » peuvent changer par rapport à la base, parce que plus de noms sont relevés. Ces numéros n'étaient déjà pas
  stables d'un export à l'autre.
- Rôles (relance 1, R2) : un titulaire écrit comme un mot courant ou un nom de service (« DSI », « Direction ») est relevé, donc
  remplacé partout où ce mot est écrit (« Validation DSI » devient « Validation Personne N ») ; un titulaire fait d'un mot gardé
  (« Ma », « Le », « De ») reste en clair (`columnOnlyWord`). Essai : cas « mot courant ». Dit au guide 02.
- Dossier du projet (relance 1, R1) : la liste cachée des intervenants n'y est plus. Rien d'autre ne change dans le dossier.
- Rien ne change à l'écran ni dans l'export complet. Seule exception : les deux colonnes `speakers` apparaissent dans les tables
  ligne à ligne.
- Effet induit, sans code : les noms de `sync_ops.params.absenceRecord` (tranche jalons-suites) sont ceux des rôles du projet ; ils
  sont relevés par la boucle de cette tranche, donc remplacés aussi là où l'export les garde.
- Le guide 02 est mis à jour.

## Règles (une seule implémentation chacune)

- **Intervenants gardés** : `unionSpeakers` dans `meetings/service.ts`.
  - Ce sont les mêmes passages que `classifySpoken` et `joinSegments` : texte non vide, intervenant porté par le passage et non vide.
  - L'ordre est celui d'apparition. La liste précédente vient d'abord, puis les nouveaux intervenants.
  - La liste n'est écrite que si le brouillon reste protégé comme texte parlé (`drafted_spoken = 1`, posé par `writeDraftedChoice`,
    règle Q-1 existante). Sinon elle vaut NULL.
  - Un libellé est gardé dans la liste. C'est l'export qui ne le relève pas.
- **Relevé à l'export** : la même boucle (`buildExportAnonymizer`, étape 3) et les mêmes gardes (`speakerLabel`, puis `loggedName`).
  Il n'y a pas de seconde passe. `PERSON_NAME_JSON_COLUMNS` porte désormais des **chemins**.
  - Syntaxe : des pas séparés par « . ». Un pas est une clé ; `*` prend chaque valeur d'un objet ; `[]`, collé derrière ou seul,
    prend chaque élément d'une liste. Un pas est lu par `jsonPathValues`.
  - Forme exacte :

```ts
export const PERSON_NAME_JSON_COLUMNS = {
  recording_transcripts: { segments: ['[].speaker'] },
  meeting_minutes_drafts: { speakers: ['[].speaker'] },
  meeting_minutes: { speakers: ['[].speaker'] },
  projects: { role_assignments: ['*.person', '*.absences[].holder.person', '*.absences[].delegates[].person'] },
  doc_review_reviewers: { given_as: ['delegations[].holder'] },
};
```

  - `projects` n'est pas une table ligne à ligne de l'export : c'est une section structurée, et `Project` ne porte pas
    `role_assignments`.
    - Les noms des rôles sortaient en clair par l'historique (« Rôle « … » attribué à Marie Martin », « délégataire prévu : Luc
      Petit »).
    - Sa colonne est donc lue en base (`structuredJson`), puis passe par la même boucle.
    - Toute la table `projects` est lue, et pas seulement `data.projects`. Cela relève plus, jamais moins.

## Contrat, migration, droit

- **Contrat** : aucun.
- **Migration** : `meetings.0009_minutes_speakers`, en ajout seul.
  - `ALTER TABLE meeting_minutes_drafts ADD COLUMN speakers TEXT;`
  - `ALTER TABLE meeting_minutes ADD COLUMN speakers TEXT;`
  - Une version déjà publiée garde NULL, car le déclencheur refuse toute mise à jour.
- **Droit** : aucun.
- `generateMinutes` et `publishMinutes` gardent leurs paramètres : rien n'est à faire dans `profiles.ts` ni dans `recovery-fields.ts`.

## Fichiers modifiés

- `src/backend/modules/meetings/migrations.ts` : étape `meetings.0009`.
- `src/backend/modules/meetings/service.ts` :
  - nouvelle fonction pure `unionSpeakers` ;
  - `generateMinutes` : écriture de `speakers`, à l'origine et au rejeu local, jamais au rejeu reçu ;
  - `publishMinutes` : recopie de la liste.
- `src/backend/modules/backup/anonymize.ts` : `PERSON_NAME_JSON_COLUMNS` (chemins), `jsonPathValues`, lecture en base des colonnes
  JSON d'une section structurée.
- `tests/integration/sav-anon-inventaire.test.ts` : classement des colonnes neuves ; `given_as` passe de `limite` à traité ;
  constante figée.
- `tests/integration/mandat-anon-v2.test.ts` et `tests/e2e/mandat-anon-v2.spec.ts` : nouveaux fichiers.
- `docs/guide/02-espace-sauvegarde.md` : la limite est corrigée, et une phrase sur les rôles est ajoutée. Relance 1 : phrase sur le
  dossier du projet, phrase sur les titulaires écrits comme un mot courant ou un mot gardé.
- Relance 1, extension d'attribution :
  - `src/core/backup/dossier.ts` : `DOSSIER_WITHHELD_COLUMNS` et son commentaire seulement ;
  - `src/backend/modules/backup/project-dossier.ts` : le compte de `notCarried.meeting_access_links` seulement (l. 357 à 359) ;
  - `tests/unit/mandat-s36a2-relecture.test.ts` : attente de la constante figée.
- Cette note.

## Commandes exécutées et résultats

| Commande | Résultat |
| --- | --- |
| `npx vitest run tests/integration/mandat-anon-v2.test.ts`, sur la base (fichier d'essai seul) | 6 rouges, 1 vert (garde) |
| idem, après le correctif | 9/9 verts (historique : le fichier compte aujourd'hui 11 cas, tous verts) |
| `npx vitest run tests/integration/sav-anon- tests/integration/mandat-anon-intervenants.test.ts tests/integration/mandat-anon-v2.test.ts tests/integration/mandat-r1-sources.test.ts tests/integration/mandat-r2-seance.test.ts tests/integration/mandat-j4a tests/integration/mandat-j4b tests/unit/mandat-j4a tests/unit/mandat-j4b tests/unit-web/mandat-j4a tests/integration/f1a- tests/unit/f1a- tests/unit/migrations-frozen.test.ts` | 38 fichiers : 661 verts, 3 sautés (plate-forme), **1 rouge attendu** (complétude de `migrations-frozen`, passage P1) |
| Les 51 fichiers d'essai qui citent `generateMinutes`, `publishMinutes` ou `meeting_minutes` | 51 fichiers, 530/530 verts |
| Les 30 fichiers d'essai qui lisent `docs/guide` | 30 fichiers, 404/404 verts |
| Recette finale, après la correction de la relecture : les 51 + 30 fichiers ci-dessus et les voisins `sav-anon-*`, `mandat-j4a-*`, `mandat-j4b-*`, `f1a-*`, `migrations-frozen` | 111 fichiers : 1500 verts, 3 sautés (plate-forme), **1 rouge attendu** (passage P1) |
| `npm run typecheck` | sans erreur |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes. » |
| `npm run lint:overlaps` (mode statique) | « aucun chevauchement trouvé » |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-anon-v2.spec.ts tests/e2e/mandat-anon-intervenants.spec.ts --trace off` | 2/2 verts |
| Relance 1 : `npx vitest run tests/unit/` | 790 fichiers : 11634 verts, 49 sautés, **1 rouge attendu** (complétude de `migrations-frozen`, non touché, comme demandé) |
| Relance 1 : les fichiers qui emploient `anonymizeOthers` (`grep -rl anonymizeOthers tests` en rend **51**, et non 52 comme l'écrivait la consigne de la relance 1), plus le § 5 (`mandat-anon-intervenants`, `mandat-r1-sources`, `mandat-r2-seance`, `mandat-j4a-*`, `mandat-j4b-*`, `f1a-*`), `mandat-croise-s36a2-r3-avant`, `mandat-s36a2-*` et les 51 fichiers des comptes rendus | 113 fichiers : 1258 verts, 1 sauté |
| Relance 1 : `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps` | sans erreur ; conformes ; aucun chevauchement |
| Relance 1 : reconstruction, puis e2e `mandat-anon-v2`, `mandat-anon-intervenants`, `mandat-s36a1-dossier-projet`, `mandat-s36a2-dossier-relu` | 4/4 verts |

## Mutations

Chaque mutation a été faite seule, puis le code a été restauré et vérifié par `cmp`.

| Mutation | Effet |
| --- | --- |
| M1 : entrées `speakers` retirées de la constante | 3 rouges : les cas 1 et 2, et l'inventaire. En e2e, après reconstruction (avec aussi l'entrée des rôles retirée) : rouge sur « Paul Durand » |
| M2 : union oubliée (liste précédente ignorée) | 1 rouge (cas 2) |
| M3 : entrée `projects.role_assignments` retirée | 3 rouges : les cas 4 et 5, et l'inventaire |
| M4 : entrée `given_as` retirée | 3 rouges (rejouée à la relance 1, avec l'inventaire) : cas 8, et dans `sav-anon-inventaire` « chaque colonne … classée » (`given_as` n'est plus classé) et « classement attendu … D-258 et D-259 » (constante figée) |
| M5 : chemin des délégataires retiré | 3 rouges (rejouée à la relance 1) : cas 5, cas « mot courant », et la constante figée de `sav-anon-inventaire` |
| M6 : chemin du titulaire de l'absence retiré | 3 rouges (rejouée à la relance 1) : mêmes trois essais que M5 |
| M7 : lecture en base de la section structurée retirée | 2 rouges (cas 4 et 5) |
| M8 : recopie à la publication retirée | 1 rouge (cas 1) |
| M9 : écriture de `speakers` retirée | 4 rouges (rejouée à la relance 1) : cas 1, 2, 3 bis et R1 (dossier) |
| M10 : garde `drafted_spoken` retirée (liste toujours gardée) | 1 rouge (cas 3 bis). Avec les assertions sur la colonne neutralisées, le fichier du projet contient « Paul Durand » : la fuite est réelle sans la garde |
| R1-M1 (relance 1) : entrée `meeting_minutes: ['speakers']` retirée de `DOSSIER_WITHHELD_COLUMNS` | 2 rouges (rejouée à la relance 2) : cas R1 (`dossier.json` porte la liste) et `tests/unit/mandat-s36a2-relecture.test.ts`, qui fige la constante |
| R1-M2 (relance 1) : `notCarried.meeting_access_links` compté sur toutes les colonnes retenues | 1 rouge (cas R1 : le compte n'est plus celui des liens) |

Les décomptes M1 à M3 et M7, M8, M10 sont ceux du moment où la mutation a été jouée (avant les cas ajoutés ensuite). Les cas ajoutés
après coup (3 bis, R1, « mot courant ») n'ont pu que rougir davantage.

## Reprise après relecture indépendante

Un agent en lecture seule a relu le diff, avec la consigne et sans mes conclusions. Il n'a relevé aucun bloquant.

1. **Retenu : une fuite par le fichier du projet.**
   - Constat : un brouillon parlé, régénéré en mode « notes », n'est plus protégé (`drafted_spoken = 0`). Il voyageait alors avec
     `speakers`, donc avec des noms tirés de la voix que son texte n'écrit plus.
   - Correction : la liste n'est gardée que tant que le brouillon est protégé ; sinon elle vaut NULL. La publication recopie NULL.
   - Preuves : cas 3 bis et mutation M10.
2. **Retenu : la note manquait.** La voici.
3. **Écrit, non changé : la valeur ne voyage pas avec l'opération.**
   - Le transport ne demanderait que le champ du contrat (`'meetings.generateMinutes'` est un `z.strictObject`), sur le modèle de
     `mergedSections` : le service écrit déjà ses champs dans les paramètres validés. La consigne interdit ce fichier à la tranche
     (voir le passage P3). *(Relance 1 : la mention de `JOURNAL_ADDABLE_KEYS` était fausse et est retirée.)*
   - En pratique, la synchronisation exige un espace d'équipe, où le texte parlé n'est jamais repris (`TEAM_NOTES_ONLY`). `speakers`
     reste donc NULL sur tous les postes, et les tables répliquées restent identiques.
4. **Retenu : phrase du guide inexacte** (« le brouillon les reçoit à sa prochaine génération »). Elle est corrigée.
5. **Écrit : portée plus large du relevé des rôles.** La lecture porte sur toute la table `projects`. Voir « Règles ».
6. **Non retenu comme essai : le comportement au rejeu.** Aucun essai à deux postes n'a été ajouté. En V1, le poste est seul (D-289),
   et en équipe la liste reste NULL (point 3). C'est écrit dans les limites.
7. **Écrit : les vérifications de `sav-anon-inventaire` relisent la constante.** C'est le rôle de cet inventaire (classement figé). Les
   cas réels sont dans `mandat-anon-v2`, comme pour anon-intervenants.
8. **Retenu : « Marie Martin » participante.** Elle ne prouve rien pour l'étape 1. La preuve des rôles est apportée à l'étape 2, et le
   cas 3 bis couvre la régénération en mode « notes ».

## Relance 1

| Point | Fait | Preuve |
| --- | --- | --- |
| Fusion | `origin/claude/mandat-autonomie-cp` fusionnée (`9bddd46a1`) | — |
| R1 | Liste des intervenants retenue du dossier du projet ; compte des liens d'accès inchangé (voir P2) | cas R1 de `mandat-anon-v2` ; mutations R1-M1 et R1-M2 rouges |
| R2 | Note : P2 réécrit, réplication de `publishMinutes`, point 3 de la reprise corrigé, décomptes des mutations rejoués, changement visible des rôles (note, guide 02, essai), `absenceRecord`, limites | cas « mot courant » ; essais du guide |

Commandes de la relance 1 : voir « Commandes exécutées », lignes « Relance 1 ».

## Relance 2 (note seulement)

Fusion de `origin/claude/mandat-autonomie-cp` (tête `c2b323dbd`), puis note : décompte de R1-M1 rejoué (2 rouges), hashes complets,
mots gardés cités au choix 4, ligne « 9/9 » datée, 51 fichiers `anonymizeOthers`, limite du littéral de `project-dossier.ts`. Aucun
changement de code. L'empreinte de `meetings.0009`, `docs/formats/DOSSIER.md` et le commentaire de `WITHHELD_NOT_CARRIED_KEY` sont
tenus par la coordination sur l'assemblage.

## Commits

- `5573a02f4493eeb85ba3f04747347eb8e3784964` : étape 1 (intervenants gardés avec le compte rendu).
- `e31e605bad972659526d409c17f814e31c9b7266` : étape 2 (noms des rôles du projet).
- `e696413923beea74c1afbf21184118bb1b0b4650` : parcours e2e.
- `4ce442f61560d8f8effc929cd38893038bf70a90` : e2e, modificateur `override` (typecheck).
- `8ec0b38f6bd5554c16d10d1fd9e22c8e45032de9` : reprise après relecture et note.
- Relance 1 :
  - `9bddd46a1adc4a77e5d606d6fad421130a220e4d` : fusion de `origin/claude/mandat-autonomie-cp` ;
  - `b06fdc0c9d745c55644248abe68bf3aeade1e4c2` : R1 (dossier du projet) ;
  - `09f2d1465272683a60eb9ed26a9ffcec6c79173a` : R2, changement visible des rôles (essai, guide 02) ;
  - `58d60e35c77253ccd14ca6a03d80e143b84aa225` : R2, note ;
  - `f1ed3def11fd44f635dacc73d58f31b9210b3836` : résultats de la recette dans la note.
- Relance 2 : fusion de `origin/claude/mandat-autonomie-cp` (`c2b323dbd`), puis note seule (aucun changement de code). Hash de la tête
  donné dans le message de fin de session.

## Choix de la session, à confirmer

1. **Rejeu.**
   - Au rejeu reçu (`replaySource === 'received'`), `generateMinutes` n'écrit jamais `speakers` : le poste garde sa valeur.
   - Au rejeu reçu de `publishMinutes`, la version publiée recopie la liste **locale** du brouillon du poste qui reçoit
     (`publishMinutes`, lecture de `meeting_minutes_drafts.speakers`). Effet nul en V1 : poste seul (D-289), et en équipe tout reste
     NULL (`TEAM_NOTES_ONLY`).
   - Au rejeu local ou au point, la valeur est recalculée à partir des transcriptions du poste (union avec la valeur en place).
   - Rien n'est transporté, faute de champ de contrat (passage P3).
2. **Liste vidée quand le brouillon cesse d'être protégé** (régénération en mode « notes » qui ne garde rien du texte parlé). C'est le
   choix prudent pour le fichier du projet. Le prix : si Claire avait recopié à la main le nom d'un intervenant dans ses notes, ce nom
   est une saisie libre comme une autre, et l'export ne le relève plus (limite générale).
3. **Libellés gardés dans la liste.** « Speaker 2 » et « 1 » sont gardés tels quels dans `speakers` ; seul l'export décide de ne pas
   les relever. Ainsi, une règle des libellés qui changerait plus tard s'appliquerait aussi aux listes déjà gardées.
4. **Même garde des libellés pour les rôles** (consigne). Un titulaire appelé exactement comme un libellé générique (« Salle ») ou de
   moins de deux lettres n'est pas relevé. Un titulaire fait d'un petit mot gardé (`columnOnlyWord` : « Ma », « Le », « De », « Du »…, un seul signe, un nombre d'un à trois chiffres, « true », « null ») n'est pas relevé non plus et reste en clair.

## Passages demandés à la coordination

- **P1 : empreinte de `meetings.0009`.**
  - Fichier : `tests/unit/migrations-frozen.test.ts`, liste `INTEGRATED`, après `'meetings.0008_access_private_notes'`.
  - Ligne à ajouter : `'meetings.0009_minutes_speakers': '727e98533afa604c9b9301143bc7bd72d9035c6b73e768dcfb850089e855b4d5',`
  - Vérification : la ligne a été ajoutée temporairement (186 verts, 1 sauté), puis le fichier a été restauré.
- **P2 : fichier du projet et dossier S36-a** (réécrit à la relance 1, R1, selon le choix de la coordination).
  - **Fichier du projet** : la colonne `speakers` voyage, comme ses tables, déjà classées « projet ». `f1a-*` reste vert. Le poste qui
    reçoit le fichier garde ainsi de quoi relever ces noms dans son propre export anonymisé. Un brouillon qui porte une liste ne
    voyage jamais (il est protégé comme texte parlé, cas 3 bis).
  - **Variante stricte non viable** : déclarer `speakers` dans `replication.stationColumns` ferait échouer la remise à NULL
    (`nullStationColumns`, `sync/station.ts`, et `sync/realign.ts`) sur `meeting_minutes`, dont le déclencheur
    `meeting_minutes_no_update` refuse toute mise à jour ; et elle rouvrirait la fuite chez le receveur.
  - **Dossier du projet (S36-a, lu par des tiers, D-308)** : fait dans cette branche (extension d'attribution).
    `DOSSIER_WITHHELD_COLUMNS` retient `meeting_minutes.speakers` et `meeting_minutes_drafts.speakers`. La seconde table est reprise
    au dossier (toutes les tables collectées le sont) ; un brouillon repris n'y porte jamais de liste, elle est donc retenue par
    prudence seulement. Ni `dossier.json`, ni l'index, ni aucune autre entrée ne porte la liste (lecteur indépendant `zipfile`).
  - **Compte `meeting_access_links`** : il ne compte toujours que les liens d'accès. `withholdColumns` compte toutes les colonnes
    retenues ; `project-dossier.ts` (l. 357, désormais 357 à 359) compte donc les liens à part, par la même fonction appelée sur
    `{ meeting_details: ['access_link'] }`. La liste des intervenants, invisible dans l'application, n'est pas comptée : son retrait
    n'ôte rien au lecteur. Essai : cas R1 (`meeting_access_links: 1` avec un lien et une version publiée) ; mutation R1-M2.
  - Essais existants adaptés (attentes nommées) : `tests/unit/mandat-s36a2-relecture.test.ts`, constante figée.
    `tests/integration/mandat-croise-s36a2-r3-avant.test.ts` n'a pas eu besoin d'être changé (son projet n'a aucune liste ; le compte
    des liens y reste 1).
- **P3 : transport de la valeur au rejeu (facultatif, hors V1, D-289).**
  - `src/core/contracts/api/meetings.ts`, `'meetings.generateMinutes'` : ajouter
    `speakers: z.array(z.strictObject({ speaker: z.string().max(500) })).max(500).optional()`. Comme `mergedSections`, ce champ est
    refusé de l'appelant.
  - Le service l'écrit dans les paramètres, et le rejeu le pose tel quel.
  - Ligne proposée pour `docs/CONTRACTS.md` § 8 :
    `| … | src/core/contracts/api/meetings.ts (mandat D-288, anon-v2, CH-362) | meetings.generateMinutes.speakers? (écrit par le service, refusé de l'appelant ; transporté au rejeu) | Additif |`
- **Aucun essai existant n'est devenu faux**, en dehors de P1.

## Phrases du guide pour la coordination

Aucune : le guide 02 m'est attribué, et il est modifié dans cette branche.

## Questions pour le propriétaire

Aucune nouvelle. Les choix 1 et 2 ci-dessus peuvent être confirmés à l'intégration.

## Limites

- Un brouillon généré, ou une version publiée, avant cette mise à jour garde `speakers` à NULL.
  - Une fois sa transcription supprimée, un intervenant qui n'est ni un compte ni un participant, et qu'aucun autre texte gardé ne
    relève, reste en clair dans ce texte.
  - C'est écrit au guide 02.
- Rejeu reçu : la valeur n'est ni transportée ni recalculée (choix 1). Aucun essai à deux postes n'a été joué.
- Un nom corrigé avant publication (retiré du texte) reste dans la liste cachée de la version publiée, qui est immuable. Il n'est
  visible nulle part, ne sort pas du dossier (R1), et sert seulement au relevé de l'export anonymisé.
- Un prêt en cours à travers la mise à jour risque « changé ici » au retour (général à toute colonne ajoutée à une table du fichier
  du projet ; non essayé).
- `project-dossier.ts` (l. 358) écrit le littéral `{ meeting_details: ['access_link'] }` pour compter les seuls liens d'accès : il
  répète une entrée de `DOSSIER_WITHHELD_COLUMNS`. Une colonne de lien ajoutée plus tard à la constante ne serait pas comptée sans
  changer aussi cette ligne. Écrit comme limite (relance 2) : la ligne n'était pas dans mon extension d'attribution.
- Un nom saisi à la main dans un texte libre, sans être un intervenant, un participant, un compte ou un titulaire, reste tel quel. C'est
  la limite générale d'`anonymize.ts`.
- **Q12 :** aucun poste Windows ni fichier Office réel n'a été joué. Les essais ont tourné sous Linux, avec Electron et des données
  fictives.
