# Vérification de levée — moment A des missions 2 de K, L, M, N (version 3)

Relecture indépendante, en lecture seule, faite le 2026-09-28 (P-5). Je n'ai rien modifié, rien commité et rien poussé
dans le dépôt ni dans l'arbre `wt-ec25`. Mes essais ont été écrits et exécutés dans le bloc-notes
(`scratchpad/gen/a2c/`), hors de l'arbre.

Objet relu : le commit local `fa2a2db` (branche `coord-ec25`, non poussée), posé sur `d705e04`. Il porte la version 3
des missions (`docs/chantiers/controle/revue-2026-09-28-moment-A-missions2-KLMN.md`, ci-après « v3 ») et les
pré-câblages. J'ai vérifié que ce commit a exactement le contenu que j'avais relu dans l'arbre de travail avant qu'il
soit commité : mêmes statistiques par fichier (21 fichiers, +1134/−9), arbre propre par rapport à `fa2a2db`, même
empreinte pour `copyFileAtomic`.

## Verdicts

Vocabulaire demandé : « aucun chevauchement trouvé », « chevauchement accepté », « chevauchement à résoudre ».
`PROCEDURE.md` (P-3) prévoit « vérification incomplète » à la place de « chevauchement accepté ». Aucun des deux ne
s'applique ici.

| Chantier | Verdict | Parties bloquées (P-4) | Condition ou correction |
|---|---|---|---|
| K | **aucun chevauchement trouvé** | aucune | Écrire la section « Mission 2 » et les attributions dans la fiche de K à son intégration, puis rejouer `--chantier K` : les 5 constats FICHIER_HORS_ATTRIBUTION doivent disparaître (vérifié par simulation). |
| L | **aucun chevauchement trouvé** | aucune | Même condition pour `src/core/presentations/**` et `src/core/spreadsheets/**` (2 constats). |
| M | **aucun chevauchement trouvé** | aucune | La coordination corrige `copyFileAtomic` (A2c-1) avant de pousser le pré-câblage, ou au plus tard avant l'intégration de M. M ne doit pas le corriger lui-même : le fichier est en lecture seule pour lui. Précisions A2c-3 et A2c-4 à ajouter à sa mission. |
| N | **chevauchement à résoudre** | `data.write` au-delà de la **création** (modification, transition, suppression) : A2c-2 | Préciser le texte de D2-8 et du point 1 de N avant son lancement. Le reste de la mission est libre : `data.write` en propositions de création, `files.choose`, `network.hosts`, plafond, suffixes, mode équipe. |
| **Global** | **chevauchement à résoudre** | la seule partie ci-dessus (N) | Une précision de texte (A2c-2) et une correction de code de la coordination (A2c-1). Tout le reste peut partir dans l'ordre écrit par la v3. |

## Faits vérifiés

- **Têtes après `git fetch origin`**, avec le nombre de commits non intégrés :

  | Branche | Tête | Commits non intégrés |
  |---|---|---|
  | coordination | `d705e04` | — |
  | K | `9f89b97` | 11 |
  | L | `7c0d97e` | 16 |
  | M | `3ccf5bb` | 0 |
  | N | `e9030c8` | 18 |
  | A à J, CTRL | — | 0 |

- **Chemins nouveaux** : absents de l'assemblage et des branches K, L, M, N (`git ls-tree -r --name-only`). Chemins
  cherchés :
  - `api/{sync,recordings}.ts` ;
  - `src/{core,backend/modules,renderer/features}/{sync,recordings}/` ;
  - `src/backend/sync-server/`, `src/core/{presentations,spreadsheets}/` ;
  - `documents/{pptx,odp,ods,xlsx}.ts` ;
  - `tests/{unit,integration}/{sync,recordings}*`, `tests/e2e/{sync,recordings}*`, `tests/fixtures/recordings/`.

  Seul voisin trouvé : `src/core/connectors/spreadsheet.ts`, le moteur de synchronisation du tableur d'échange de M.
  C'est une fonction différente de celle des modèles de classeurs de L (information).
- **Symboles nouveaux**, sans homonyme sur aucune branche : `copyFileAtomic`, `sha256File`,
  `syncModule`/`recordingsModule`, `syncFeature`/`recordingsFeature`, `syncParams`/`recordingsParams`, méthodes
  `sync.*` et `recordings.*`. Il n'existe nulle part d'horodatage logique hybride, ni de classification des adresses
  privées.
- **Fichiers partagés touchés par le pré-câblage** (`api/index.ts`, les deux registres, `util/files.ts`,
  `util/hash.ts`, `tests/unit/files.test.ts`, `CONTRACTS.md`, `ECARTS.md`, registre, fiche M) : aucune des branches K,
  L, N ne les modifie depuis sa base commune. `git merge-tree --write-tree fa2a2db` avec chacune des branches K, L, N :
  aucun conflit.
- **Contrôle automatique** exécuté dans `wt-ec25`, avant et après le commit (même résultat) :
  - `--statique` : 0 bloquant ; 7 constats « à examiner » (5 FICHIER_HORS_ATTRIBUTION pour K, 2 pour L) ;
    information sur CH-33, CH-08, CH-35 et CH-37 (tous deux « corrigé sur branche ») ; verdict « aucun chevauchement
    trouvé ».
  - `--chantier K` : 5 FICHIER_HORS_ATTRIBUTION (`api/sync.ts`, `src/core/sync/**`, `src/backend/sync-server/**`,
    `src/backend/modules/sync/**`, `src/renderer/features/sync/**`), plus CH-35 ; « aucun chevauchement trouvé ».
  - `--chantier L` : 2 FICHIER_HORS_ATTRIBUTION, plus CH-37 (« corrigé sur branche ») ; « aucun chevauchement
    trouvé ».
  - `--chantier M` : rien à examiner ; `--chantier N` : CH-35 seulement. Tous deux : « aucun chevauchement trouvé ».
- **Simulation des attributions de K et de L** : copie de `fa2a2db` par `git archive`, fiches K, L et N prises sur
  leurs branches, puis ajout des motifs de la mission 2 de K et de L. `--statique --racine` donne 0 bloquant et 0
  ATTRIBUTION_DOUBLE, et les 7 FICHIER_HORS_ATTRIBUTION disparaissent.
- **Constats FICHIER_HORS_ATTRIBUTION de K et de L : acceptables.** Les lignes sont à l'état `prévu`, et la v3
  (l.4-6) interdit de lancer une mission avant d'avoir écrit sa fiche et rejoué le contrôle. Écrire ces fiches
  maintenant sur l'assemblage entrerait en conflit avec les fiches modifiées sur les branches. Ces constats ne
  bloquent pas `npm run check`, et la simulation montre qu'ils disparaissent sans créer de double attribution. N n'en
  a pas : sa ligne UC38.extensions-x3 renvoie aux fichiers de sa mission 1.
- **Tests de la copie atomique** : `npx vitest run tests/unit/files.test.ts` donne 1 fichier, 11 tests réussis (7
  anciens et 4 nouveaux).
- **Vérification complète** : je ne l'ai pas relancée, comme demandé. Son journal
  (`scratchpad/gen/verify_precablage.log`) indique 86 fichiers réussis et 1 ignoré, 926 tests réussis et 4 ignorés,
  55 e2e réussis, `EXIT 0`.

## Tableau A2b → état

Références : lignes de la v3 (« v3 l.x »), du registre (« reg. l.x ») et du code de `fa2a2db`.

| A2b | État | Preuve (fichier:ligne) et remarque |
|---|---|---|
| G-1 | **traité** | D2-1 v3 l.47-58 nomme `endpoint.ts` (`checkEndpoint` :30, `isLoopbackHost` :20, `destinationLabel` :51, `originOf` :57, `hostOf` :67), `secret-binding.ts` (`bindSecret` :17, `readBoundSecret` :29) et `status.ts` (:13-29). Registre : `TECH.transport-http` complété (reg. l.184) et `TECH.etats-integration` créé (reg. l.185). K point 4 (v3 l.122-125) utilise `checkEndpoint`, `boundedFetch`, `bindSecret` et `ctx.secrets` : la clé `sync/<nom>` est conforme à la vue de coffre par module (`modules/types.ts:67-72`). N point 3 (v3 l.200-205) utilise `checkEndpoint`, `originOf`, `hostOf`, `fetchFn` et `scrubSecrets`. Reste le fichier de classification des adresses privées, non nommé (A2c-6, mineur). |
| G-2 | **traité** | Ordre écrit (v3 l.38-43). K point 2 après N (v3 l.41-42, l.103). N point 4 après K (v3 l.193). `scopeContains` n'existe que sur la branche K (`src/core/access/delegation.ts:37`). |
| G-3 | **traité** | Fichiers vides : `api/sync.ts:9-13`, `api/recordings.ts:10-14`, `modules/{sync,recordings}/index.ts`, `features/{sync,recordings}/index.tsx`. Inscrits dans `api/index.ts:21-22,48-49`, `modules/registry.ts` (+2) et `features/registry.ts` (+2). Attribution de `api/sync.ts` à K (reg. l.175, v3 l.133-134) et de `api/recordings.ts` à M (fiche M l.132). Vérification complète réussie (journal de la coordination). |
| K-1 | **traité** | Noms fixés dans D2-10 (v3 l.96-99). Précision demandée à K au point 2 (v3 l.118-119). Intégration de M conditionnée à cette précision (fiche M, point 4). Pas de dépendance circulaire : sur la branche K, le test d'exhaustivité ne fait que *lister* les précisions sans méthode (`tests/unit/access.test.ts:56-58`, `orphans`). K peut donc écrire la précision avant que le contrat de M soit intégré. Remarque : sur la branche K, la règle par défaut n'est pas accordée par une permission « écriture » large (`access.test.ts:61-78`). Le risque décrit par A2b-K-1 est donc moindre, et la précision reste utile. |
| K-2 | **traité** | D2-5 v3 l.73-76 ; K point 3 v3 l.120-121 ; critère « aucun identifiant de poste créé » v3 l.131 ; EC-46 écrit (`ECARTS.md:56`). |
| K-3 | **traité** | D2-4 v3 l.69-72. Le modèle existe : `tests/integration/backup-interruptions.test.ts:12,14,103,142` (`buildSync`, `spawn`). |
| L-1 | **traité** | D2-1 v3 l.56-58 et L point 2 v3 l.146-151 imposent : lecture par `imports/xlsx.ts` ; corpus par `tests/fixtures/imports/xlsx-builder.ts:47` (`writeXlsx`) ; forme `CsvParseResult` (`src/core/imports/csv.ts:26`) ; extension de `active-content.ts` (aujourd'hui limité à `word/`, branche L l.95-96) sans second détecteur. |
| L-2 | **traité (engagement)** | L-5 recopiée au point 5 de N (v3 l.208-209) ; préalable de L (v3 l.140). L-5 est encore « en attente d'une réponse » sur la branche L (`L-formats.md:186-199`) : la réponse est prévue à l'intégration de L. `plan.ts` n'appartient qu'à N ; K et M n'en ont qu'une copie de l'assemblage. |
| L-3 | **traité** | CH-37 « corrigé sur branche » (reg. l.262, fait dans `d705e04`). `--chantier L` ne le signale plus qu'« à examiner ». |
| M-1 | **partiel** | `copyFileAtomic` (`util/files.ts:62-109`) et `sha256File` (`util/hash.ts:14-28`) existent et leurs tests réussissent. La lecture en flux est réelle (voir plus bas). Mais deux copies simultanées vers la même cible violent « cible jamais remplacée » et « rien de créé » (A2c-1). |
| M-2 | **traité** | D2-7 v3 l.84-87 ; ligne UC31.transcription (reg. l.154, types de `catalog.ts`, envoi par `providers.*`) ; fiche M point 2. Précision de sécurité à ajouter : A2c-3. |
| M-3 | **traité** | D2-6 v3 l.77-83 est conforme au code : `providers/service.ts:694-701` appelle `this.s.proposals.create` avec `sourceKind: 'ai'` et `sourceId` = `sourceItemId`. Une réunion est un `Item` (`api/meetings.ts:6`) : « source = la réunion » est donc exprimable sans nouveau contrat. L'affichage dans l'examen de la réunion est hors mission et reste un pré-câblage à venir. Mineur : le choix « contrôle à l'entrée (`providers.run`) suffisant, P5 inchangé » n'est écrit qu'implicitement (« comme l'assistant P5 aujourd'hui »). Voir aussi A2c-4. |
| M-4 | **traité** | D2-2 v3 l.61-62 ; fiche M points 1 et 4. `meetings.get` rend `MeetingDetail.meeting: Item` (`api/meetings.ts:170-172`), qui porte le projet. |
| M-5 | **traité** | Limites de M (v3 l.179-183) : moteur externe seul activable, moteur local en mission 3, application automatique hors mission. |
| M-6 | **traité** | Limite écrite (D2-2 v3 l.63-66 ; fiche M, « Limites à écrire »). |
| N-1 | **traité en retirant la partie** | D2-8 v3 l.88-91 ; EC-47 (`ECARTS.md:57`) ; hors mission de N (v3 l.212). Nouveau constat sur ce que couvre une « proposition » : A2c-2. |
| N-2 | **traité** | D2-9 v3 l.92-95 ; point 4 reformulé (v3 l.206-207). Écart de traçabilité : ce choix n'est pas reporté dans `REGISTRE_DECISIONS.md` (A2c-5). |
| A2 partiels (L-6, M-7, N-1, N-4, N-6, N-7) | **traités** | L : v3 l.156-159. M : v3 l.184-186 et point 2 (« l'écran le signale »). N-1 : libellé « Lire », v3 l.199. N-4 : D-08, v3 l.210-211. N-6 : v3 l.200-205. N-7 : v3 l.215-216. G-6 (EC-44 dans l'ADR de K) : v3 l.108-109. |

Pré-câblages attendus par la contre-revue (l.124-142) : tous faits ou planifiés, sauf `meetings/access.ts`. Il était
donné comme « à pousser » et il a disparu sans mention (A2c-7, information).

## `copyFileAtomic` (question 3)

Faits vérifiés par des essais dans le bloc-notes (`scratchpad/gen/a2c/*.mjs`, sur le code de `wt-ec25` compilé par
esbuild) :

- **Lecture en flux réelle.** Des morceaux de 1 Mio sont lus par `FileHandle.read`. Copie de 256 Mio : mémoire
  résidente de 47 Mo avant, pic à 55 Mo ; la boucle d'événements a tourné 1 684 fois pendant la copie. L'empreinte et
  la taille sont exactes.
- **Descripteurs fermés** dans tous les cas d'échec essayés : 21 avant, 21 après. Cas essayés : `maxBytes` dépassé,
  source absente, source qui est un dossier, temporaire occupé par un dossier.
- **`maxBytes`** : exactement `maxBytes` octets passent, un octet de plus est refusé (`VALIDATION`,
  `details.maxBytes`). Au plus `maxBytes` octets sont écrits dans le temporaire, qui est ensuite retiré.
- **Aucune fuite de temporaire** en cas d'échec, dans un appel isolé. Un temporaire laissé par une copie interrompue
  est remplacé. Un dossier portant le nom du temporaire n'est jamais supprimé.
- **Défaut (A2c-1)** : deux copies simultanées vers la même cible, dans le même processus. Le dispatcher ne
  sérialise pas les appels asynchrones (`api/dispatcher.ts:57-94`). Reproduit trois fois de suite :
  1. A (24 Mio) démarre ;
  2. B (64 Mio) démarre alors que le temporaire de A existe : B **supprime le temporaire de A** (`files.ts:72`), puis
     crée le sien ;
  3. A termine et **renomme le temporaire de B** en cible (`files.ts:100-101`) : A rend `{ size: 24 Mio, sha256(A) }`
     comme un succès ;
  4. B continue d'écrire dans ce fichier, devenu la cible, puis reçoit `CONFLICT` (« rien n'a été remplacé »).

  Résultat : la cible contient les 64 Mio de B, avec l'empreinte déclarée de A. Si B dépasse `maxBytes`, la cible
  garde **40 Mio tronqués** de B, A rend encore son succès, et B répond « rien n'a été copié ». Ce cas contredit
  l'en-tête de la fonction (`files.ts:55-61`).
- **Points mineurs** :
  - `maxBytes: NaN` désactive la limite sans erreur (essai : 3 Mio copiés).
  - Le dossier parent est créé avant le `try` et reste après un échec (`files.ts:67` ; le test l.147 l'attend). « Rien
    n'est créé » n'est donc vrai que pour le fichier.
  - Une erreur de `mkdirSync` n'est pas convertie en `failure`.
  - `readOnly` : `chmod` après le renommage (`files.ts:102`). Si `chmod` échoue, la cible existe alors qu'un échec est
    rendu. Même schéma dans `writeFileAtomic` (`files.ts:43-44`).
  - Une erreur de `close` (`files.ts:94`) peut masquer l'erreur d'origine.
  - Aucun test ne couvre la limite exacte, une cible apparue pendant la copie, ni deux copies simultanées.

## Nouveaux constats

| Id | Type | Preuve | Constat | Correction proposée |
|---|---|---|---|---|
| A2c-1 | Défaut d'une fonction commune (`TECH.ecriture-atomique`, COORD). Il pourrait provoquer une seconde copie écrite par M. | `src/backend/util/files.ts:68,72,77,100-101` ; essais `race2.mjs` et `race3.mjs` ci-dessus | Le temporaire porte un nom fixe et un temporaire existant est supprimé sans condition. Avec des appels asynchrones qui s'entrelacent, une copie peut publier le fichier d'une autre : empreinte et taille déclarées fausses, cible tronquée, messages d'échec inexacts. Il n'y a pas de risque entre processus, puisque l'espace est verrouillé, mais je ne l'ai pas éprouvé. | **Coordination, avant de pousser le pré-câblage** (sinon avant l'intégration de M) : un temporaire propre à chaque appel (`${target}.${randomUUID()}${TEMP_SUFFIX}`), et jamais de suppression du temporaire d'une autre copie ; publication par `linkSync(temp, target)` (`EEXIST` → `CONFLICT`) puis `unlinkSync(temp)`, au lieu de `existsSync` suivi de `renameSync`, pour qu'aucune cible ne soit jamais remplacée ; refus d'un `maxBytes` non fini ou négatif ; `chmod` du temporaire avant publication ; en-tête précisé (« aucun fichier créé ») ; tests : deux copies simultanées, limite exacte, cible apparue pendant la copie. M ne modifie pas ce fichier (fiche M l.138-139). |
| A2c-2 | Seconde implémentation probable (N contre `UC33.propositions-noyau`, COORD) et sécurité | `proposals.create` (`api/core.ts:220-227`) et `Proposal.payload` (`entities.ts:442-452`) ne portent qu'une **création** (`targetTypeKey`, `title`, `fields`). Registre : UC33.propositions-noyau appartient à COORD (reg. l.157). Sur la branche N, `permissions.ts:33` décrit `data.write` comme « Créer, **modifier ou faire avancer** des objets » ; courtier : `permissions.ts:45-49`. `sourceKind` est libre (`core.ts:222`) ; les réunions listent leurs propositions par `sourceKind` et `sourceId` (`meetings/service.ts:278,312`). | D2-8 (« toute écriture d'une extension est une proposition ») et le point 1 de N ne disent pas qu'une proposition du noyau ne peut que créer. Pour modifier ou faire avancer un objet, N serait amené à écrire un second mécanisme de propositions (patchs stockés dans le module Extensions, écran d'examen propre), c'est-à-dire la seconde implémentation que D2-6 veut empêcher. De plus, si l'extension fournit elle-même `sourceKind` et `sourceId`, elle peut se faire passer pour une IA ou pour une réunion. | Écrire dans D2-8 et au point 1 de N : « `data.write` = propositions de **création** par `proposals.create` seulement ; `sourceKind` (`extension`) et `sourceId` fixés par le courtier, jamais par l'extension ; modification, transition et suppression par une extension refusées dans cette mission, avec un message clair ; aucune autre forme de proposition dans le module Extensions ; libellé et description de `data.write` alignés ». Si l'on veut des modifications : la coordination pré-câble d'abord une proposition de modification dans le noyau. Seule cette partie est bloquée (P-4). |
| A2c-3 | Précision R-31 (M, sans chevauchement) | `modules/types.ts:60-61` : pas de méthode « interne », tout appel imbriqué est public ; D2-7 v3 l.84-87 : l'accord est tracé par `recordings` | `providers.transcribe` sera une méthode publique de l'API. Un appel direct, depuis l'interface ou par une autre voie, enverrait de l'audio à un moteur externe sans l'accord tracé par `recordings`. R-31 exige pourtant un accord distinct, tracé, avant *tout* envoi. | Écrire dans la mission de M : `providers.transcribe` ne reçoit qu'une référence d'enregistrement, jamais un chemin libre, et refuse sans un accord tracé pour cet envoi (jeton ou empreinte émis par `recordings`) ; critère : un appel direct sans accord est refusé (test). |
| A2c-4 | Risque interne à M (seconde logique d'extraction) | `api/providers.ts:69` : `text` limité à 20 000 caractères ; fiche M, point 3 | Une réunion d'une heure dépasse vraisemblablement 20 000 caractères de transcription (hypothèse : de l'ordre de 50 000). Sans consigne, M pourrait écrire une extraction parallèle dans `recordings`. | Écrire : extension du contrat de M (limite ou découpage dans P5), doublons contrôlés par `recordings`, aucune seconde logique d'extraction. Aucun autre chantier n'est touché. |
| A2c-5 | Statuts contradictoires (P-10) | `ECARTS.md:14` : EC-04, responsable « non attribué (P3, P4 : après la mission 1 du chantier M) » ; reg. l.153-154 : UC30 et UC31 attribués à M, `prévu`, et citant EC-04 ; reg. l.170 : « `UC31.transcription` et EC-04 restent non attribués d'ici là » ; `REGISTRE_DECISIONS.md:292-303` (R-29) | EC-04 contredit le registre. D2-9 s'écarte, temporairement, du « choix en vigueur » de R-29 (« chaque utilisateur autorise les accès sur son poste ») : c'est un choix délégué, mais il n'est pas écrit à l'endroit que consulte le propriétaire. EC-46 et EC-47, dont le responsable est la coordination, n'ont pas de ligne au registre (pratique déjà suivie pour EC-44 et EC-45). | Responsable d'EC-04 : « M (mission 2 : UC30.enregistrement, UC31.transcription, prévu) » ; texte de UC40.fournisseurs mis à jour ; ajouter une « Suite » à R-29 (D2-9, choix réversible de la coordination, révisable par le propriétaire) ; lignes EC-46 et EC-47 au registre, ou exception écrite. |
| A2c-6 | Mineur : fonction commune à venir, pas encore nommée | v3 l.204-205 (« un seul fichier de N ») ; reg. l.198 (« fichiers de la mission 1 ») ; `transport.ts:47-53` (`FetchLike` minimal) | La classification des adresses privées et de lien local, ainsi que la `fetchFn` qui contrôle l'adresse résolue, seront écrites par N. K (client du point) ou M (connecteurs réseau) pourront en avoir besoin. Sans fichier nommé ni ligne au registre, elles risquent d'être réécrites. | À l'intégration de N, nommer le fichier et l'inscrire au registre (fonction lisible par tous, responsable N), comme `TECH.transport-http`. |
| A2c-7 | Information (traçabilité) | Contre-revue l.33 et l.131 ; `src/backend/modules/meetings/access.ts` absent de `d705e04` et de `fa2a2db` ; v3 muette | Le pré-câblage `resolveMeetingsAccessTarget` a été abandonné sans mention. M n'en a plus besoin (D2-2 : table propre). L'en-tête de `api/meetings.ts:10` est périmé (« question A6 non arbitrée »). | Écrire l'abandon (ou le report) dans la v3 ; rafraîchir l'en-tête du contrat Réunions à la prochaine intervention de la coordination. |
| A2c-8 | Information | `backup/export.ts:80-90` (`readRangeChunks` et `createHash`, avec progression et annulation) | Empreinte en flux déjà écrite dans la sauvegarde. Ce n'est pas une double implémentation concurrente : la sauvegarde a besoin de la progression et de l'annulation, et les modules ne peuvent pas s'importer. | Aucune action ; le nouveau code utilise `sha256File` et `copyFileAtomic`. |

**Réponse à la question 2.** La v3 ne crée **aucune attribution double** : contrôle automatique, simulation et
`ls-tree` le montrent. Elle laisse un **risque de seconde implémentation**, pour N (A2c-2). Les autres risques sont
internes à un même responsable (A2c-4) ou mineurs (A2c-6).

## Décisions D2-6, D2-8, D2-9, D2-10 (question 4)

- **D2-6** : cohérente avec D-08 et RC-01 (sorties d'IA en propositions validées) et avec le code de P5
  (`providers/service.ts:694-701`). Le module Réunions garde `meetings.createProposal` pour les notes humaines
  (`api/meetings.ts:290-297`), avec la règle d'en-tête « ce qui sort d'une réunion passe par une proposition »
  (`api/meetings.ts:8-9`). « Jamais par le service d'un autre module » vise bien les modules : `this.s.proposals` est
  le noyau. À écrire (mineur) : le contrôle à l'entrée de `providers.run` suffit.
- **D2-8** : cohérente avec RC-01 et RC-04. La règle 5 garde les propositions comme régime par défaut, et
  l'application par politique attend la liste des opérations sensibles (EC-47). Le choix est plus prudent,
  réversible, et il est technique. Défaut de portée : A2c-2.
- **D2-9** : R-29 est **déléguée** à la coordination (`REGISTRE_DECISIONS.md:292`) et la contre-revue proposait ce
  choix (A2b-N-2). Aucune décision n'est prise à la place du propriétaire. Mais le choix en vigueur de R-29 (accord
  par poste) est suspendu en mode équipe jusqu'à EC-46 : il faut l'écrire dans R-29 (A2c-5).
- **D2-10** : cohérente avec RC-03 (K seul responsable des précisions, demande transmise) et avec R-31 (« responsable
  de l'espace » = compte qui détient la capacité du catalogue de K, sans rôle imposé ; relance K prévue par R-31). La
  nature « administration, portée espace » est un classement technique, pas un rôle imposé.
- **Décisions du propriétaire** : aucune n'est tranchée à sa place.
  - D2-2 laisse ouverte la question des sauvegardes déjà faites.
  - D2-5 et EC-46 ne sont pas tranchées.
  - Aucun minimum légal ni aucune durée par défaut n'est codé (R-31).
  - Le moteur local de transcription (R-23 : « local et externe au choix ») est reporté en mission 3 et écrit comme
    limite : c'est un séquencement, pas un renoncement. Le propriétaire doit en être informé à la restitution.

## Serveur, cloud, abonnement, IA (question 5)

Aucune dépendance obligatoire n'est introduite :

- **Point de synchronisation** : facultatif ; rien n'est activé pour un espace individuel (v3 l.127-131).
- **Transcription** : facultative (R-19). Jusqu'à la mission 3, seul un moteur externe est activable : c'est une
  limite écrite, et le compte rendu saisi à la main reste complet.
- **Extraction d'actions** : faite par P5, facultatif.
- **`network.hosts`** : accordé seulement de façon explicite, en HTTPS.
- **`copyFileAtomic`** : purement locale.
- **Dépendances** : `package.json` n'est pas modifié et ne déclare aucune dépendance d'exécution.

## Commandes exécutées

- `git fetch origin` ; `git rev-parse` et `git rev-list --count` sur toutes les branches `claude/*`.
- `git -C wt-ec25 status`, `diff`, `ls-files --others` ; après l'avis de la coordination : `log d705e04..coord-ec25`,
  `show --stat fa2a2db`, `diff --stat d705e04 fa2a2db`, `diff fa2a2db` (vide).
- `git ls-tree -r --name-only` sur l'assemblage et sur K, L, M, N ; `git grep` des symboles nouveaux, de
  `scopeContains`, `templateExtensions`, `inspectFile`, `data.write`, `proposals.create`, `createHash` et
  `readRangeChunks`.
- `git diff --name-only <base>..origin/<K|L|N>` sur les fichiers partagés ; `git merge-tree --write-tree --name-only
  fa2a2db origin/claude/<K|L|N>`.
- Dans `wt-ec25` : `node scripts/controle/check-overlaps.mjs --statique`, puis `--chantier K`, `L`, `M`, `N` ;
  `--statique` rejoué après le commit.
- `node scripts/controle/check-overlaps.mjs --statique --racine scratchpad/gen/a2c/sim` : simulation des attributions
  de la mission 2 de K et de L.
- `npx vitest run tests/unit/files.test.ts` dans `wt-ec25` : 11 tests réussis.
- esbuild de `util/files.ts` vers le bloc-notes, puis `node race.mjs`, `race2.mjs` (trois fois), `race3.mjs`,
  `mem.mjs`, `fds.mjs`.
- Lecture du journal `scratchpad/gen/verify_precablage.log`.

## Non vérifié

- **Fusion à blanc avec tests** (`npm run verify`) de `fa2a2db` avec les branches K, L, N : seulement la fusion
  textuelle. C'est un moment A, et la vérification relève du moment C de chaque chantier.
- **`npm run verify` sur `fa2a2db`** : pas relancé, comme demandé. Je cite le journal de la coordination.
- **`copyFileAtomic` sous Windows** (renommage, verrous de fichiers, `chmod`) : non essayé. La concurrence entre deux
  processus n'a pas été éprouvée non plus : j'ai supposé qu'elle est empêchée par le verrou de l'espace.
- **Contrôle de l'adresse résolue par une `fetchFn`** (N point 3) : je n'ai pas vérifié qu'il est faisable. Hypothèse
  plausible : une `fetchFn` sur `node:https` avec un crochet `lookup` suffit à `FetchLike` (`transport.ts:47-51`),
  sans nouvelle dépendance.
- **Taille réelle d'une transcription d'une heure** (A2c-4) : c'est une estimation.
- **Réponse effective à L-5 et contenu futur des fiches K, L, N** : ils seront écrits à leur intégration et devront
  être relus au lancement (rejouer `--chantier`).
