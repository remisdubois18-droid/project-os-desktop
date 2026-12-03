# SD-CONTENUS-EMPREINTE — Un contenu du magasin d'un poste n'est rendu, par son empreinte, qu'à un compte qui le lit

- Chantier inscrit le 2026-12-03 par la coordination (D-274 ; constat C1 de la relecture du moment C de l'étude
  SD-REALIGNEMENT-REFUSE) ; consigne ci-dessous, relue au moment A ; passage CH-299 au registre. *(Orchestrateur, moment A, D-274.)*

## Correctif SD-CONTENUS-EMPREINTE, lancement (moment A, ORCH)

> **Constat de départ (tête `16def6714`, branche `claude/orch-sauvegarde`)** [Résultat vérifié par la relecture, mesuré] : dans le
> montage de l'étude SD-REALIGNEMENT-REFUSE (`tests/integration/sd-realign-refuse-monde.ts` : poste O d'avant, compte Noor, accès
> à Beta retiré, réalignement refusé), Noor appelle **au premier niveau** `cardfile.add({ itemId: <objet d'Alpha>, fileRef: {
> sha256: <empreinte du fichier joint de Beta>, size: 55, fileName: 'pris.txt' }, projectId: <Alpha> })` : **servi**, `state:
> 'available'`, le fichier est posé sous `files/cards/<objet d'Alpha>/…` avec les octets de Beta ; même chose par
> `meetings.addAttachment` (forme `fileRef`) sur une réunion d'Alpha ; au cycle suivant, le poste dépose ces octets au point sous
> Alpha (`PUT /v1/contents/<empreinte>` → 200). Cause : le magasin local des contenus est lu **par empreinte, sans décision
> d'accès** (`src/backend/modules/cardfiles/service.ts` l. 213-218 ; `src/backend/modules/meetings/service.ts` l. 903-905) ; la
> garde ne vérifie que la carte ou la réunion cible (`src/core/access/catalog.ts` : `sources: ['sourcePath']` couvre `sourcePath`,
> pas `fileRef`). Même racine, en moins grave : `sync.fetchContent` (`src/backend/modules/sync/service.ts` l. 1611-1616) répond
> `present` sans requête pour un contenu du magasin, quel que soit le compte (signe d'existence). Condition : connaître
> l'empreinte (64 caractères) et la taille, rendues par `documents.get` tant que le compte lisait le projet. [Supposé] La voie ne
> dépend pas du réalignement refusé : tout poste dont le magasin tient un contenu que le compte courant ne lit pas (fenêtre
> ordinaire d'un cycle, autre compte choisi sur le même poste) est concerné. La forme `fileRef` est la forme **transportée et
> rejouée** ; à l'origine, l'écran ne l'envoie jamais (`grep -rn fileRef src/renderer` : vide) : la forme `sourcePath` dépose le
> fichier au magasin puis rappelle la forme `fileRef` par `outsideOperation` (`cardfiles/service.ts` l. 191-194).
> *(Orchestrateur, moment A, D-274.)*

- **⚠️ Niveau 3 : Fable 5.2, effort moyen.** Raison : fuite d'octets d'un projet à un compte qui ne le lit pas. Branche
  `claude/sd-contenus-empreinte`, partie de `claude/orch-sauvegarde` (tête du lancement). **UC** : UC-42 (reste « non vérifié »),
  UC-37, UC-08. Passage **CH-299**. *(Orchestrateur, moment A, D-274.)*
- **Au début et à la fin** : `node scripts/controle/check-overlaps.mjs --statique --chantier SD-CONTENUS-EMPREINTE` ; relever sur
  la tête chaque ligne citée et écrire au journal celles qui ont bougé ; chercher dans les branches non intégrées (`git fetch
  --all` puis `git log --all --grep fileRef`, `--grep materialize`) un travail en cours sur ces lignes. Session en cours à ne pas
  toucher : EQUIPE-DROITS S3a-1b (relance) sur `src/backend/modules/access/**` et des essais d'intégration nommés. *(Orchestrateur, moment A, D-274.)*

## Fichiers attribués

- `src/backend/modules/cardfiles/service.ts` (forme `fileRef` à l'origine)
- `src/backend/modules/meetings/service.ts` (forme `fileRef` de `meetings.addAttachment` à l'origine)
- `src/backend/modules/sync/service.ts` (`fetchContent` seulement)
- l'aide commune, à un seul endroit (voir point 1), et ses essais
- `tests/integration/sd-contenus-empreinte*` (nouveaux)
- `docs/chantiers/SD-CONTENUS-EMPREINTE.md` (sous « Journal de SD-CONTENUS-EMPREINTE » seulement)

## Attendu

**Attendu**, un commit par point *(Orchestrateur, moment A, D-274.)*

1. **Essais rouges d'abord** (`tests/integration/sd-contenus-empreinte.test.ts`, aides de montage **copiées** de
   `tests/integration/sd-realign-refuse-monde.ts`, jamais importées) : la fuite mesurée ci-dessus, par `cardfile.add` et par
   `meetings.addAttachment` en forme `fileRef` ; **et** le même geste dans la fenêtre ordinaire, sans réalignement refusé (accès
   retiré, avant le cycle qui réaligne) ; et, si le montage le permet sans effort, un second compte choisi sur le même poste
   (`access.selectAccount`). Attente après correctif : refus, **même message que pour un contenu absent du magasin** (« Le contenu
   de la pièce jointe n'est pas sur ce poste : ajoutez le fichier depuis la carte. » pour une carte ; message équivalent pour une
   réunion) — jamais un message qui dise que le contenu existe ; rien d'écrit (ni ligne, ni fichier, ni opération à envoyer).
2. **Le correctif, à l'origine seulement** (jamais sous `replayed` : le rejeu applique une opération acceptée par le point), en
   mode équipe (en mode individuel, rien ne change). Règle : à l'origine, la forme `fileRef` n'est acceptée que si (a) le contenu
   vient d'être déposé au magasin **par cet appel** (la forme `sourcePath` qui rappelle la forme `fileRef`), ou (b) le compte
   courant **lit** au moins un objet qui désigne ce contenu (une pièce de carte, une pièce de réunion, une version de document… :
   la liste des tables qui portent une empreinte est celle que la synchronisation connaît déjà, `src/backend/modules/sync/contents.ts`
   — la lire, ne pas en écrire une seconde, CH-12). **Une seule aide commune** pour « ce compte peut-il obtenir ce contenu par son
   empreinte ? », appelée par `cardfile.add`, `meetings.addAttachment` et `sync.fetchContent` ; dire au journal où elle vit et
   pourquoi. Proposer la forme de (a) (jeton de dépôt, marque de l'appel en cours…) et la justifier ; jamais une variable
   d'environnement d'essai lue par le produit. `sync.fetchContent` : même aide avant `present` **et** avant la requête au point
   (un compte qui ne lit aucun objet désignant le contenu reçoit `NOT_FOUND`, comme un contenu absent du point).
3. **Aucune régression** : les parcours légitimes restent verts — pièce ajoutée depuis un fichier du poste (carte, réunion) ;
   « Récupérer » une pièce indisponible d'un projet lu ; rejeu d'une opération reçue (pièce posée par la passe de réception) ;
   copie ou duplication d'une carte qui porte des pièces si elle passe par `fileRef` (le dire) ; mode individuel. Chercher tous
   les appelants internes de `cardfile.add`, `meetings.addAttachment` et `sync.fetchContent` en forme `fileRef` (`grep -rn
   "fileRef" src/backend`) et dire, pour chacun, s'il passe par (a), par (b), ou s'il est un rejeu.
4. **Mutations** : la décision retirée de chacun des trois appelants (un essai rougit chacun) ; (a) accordé sans marque de dépôt
   (un essai rougit) ; message distinct pour « existe mais non lisible » (un essai rougit).

**Essais** : nouveaux seulement, sauf l'attente de l'étude SD-REALIGNEMENT-REFUSE qui décrivait l'état d'avant, s'il y en a une
(la nommer au journal et la changer, annonce P-6). **Lecture seule** : `src/core/access/**`, `src/backend/modules/access/**`,
`src/backend/modules/sync/contents.ts` (lu, jamais recopié), les contrats. **Jamais** : un contrat (demande), une migration,
`.github/`. Si le correctif exige de changer un contrat ou le catalogue (`sources` de `cardfile.add`), s'arrêter et le demander.
*(Orchestrateur, moment A, D-274.)*

**Rejeu** : les nouveaux essais ; `tests/integration/sd-realign-refuse*` ; les essais existants des pièces de carte, des pièces de
réunion et de la récupération des contenus (`grep -l "cardfile\.\|addAttachment\|fetchContent" tests/integration`) ;
`tests/unit/access.test.ts` ; un vitest à la fois ; `npm run typecheck` ; `npm run lint:boundaries` ; contrôle des chevauchements
au début et à la fin. Si un e2e couvre l'ajout d'une pièce depuis un fichier, le rejouer après `node scripts/build.mjs` par
`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>`. Aucune exécution GitHub. *(Orchestrateur, moment A, D-274.)*

**Rapport final** : UC, fichiers, la fuite (rouge avant, refus après, message), l'aide commune et ses appelants, chaque parcours
légitime rejoué, mutations, commandes et sorties réelles, limites, demandes. Pousser la branche. *(Orchestrateur, moment A, D-274.)*

### Journal de SD-CONTENUS-EMPREINTE

