# Historique de la fiche `assistants-projet-admin` (UC-41)

Fichier compagnon de `docs/conception/propositions-2026-10-17/assistants-projet-admin.md`, créé avec la v14 de la fiche
(2026-10-23, session de domaine AP, tête `9969e0f5`). **La fiche fait foi** : rien ici n'est une règle active. Ce fichier
garde, déplacés **sans changement** depuis la v13 (commit `de282bd5`, avec la note de pause ajoutée par `d49f907a`), les
textes que la v14 retire des sections actives : la note de pause ; les anciens §0 ; l'état réel et le contrôle des
chevauchements détaillés de la v13 ; la conception gelée des tranches classées « après la v1 » (REV-IA-4) ; les
questions et demandes levées ; l'estimation de la v13 ; l'historique des relectures (§9) ; les réponses aux relectures
(§10) ; les contrôles automatiques des v12 à v13 (ancien §11) ; l'annexe de la relecture de la v12. La v14.1
(2026-10-24, tête `adbd4213`) y ajoute la partie M : les textes de la v14 qu'elle remplace (en-tête, §0, §2.6, T19, §4.4,
O-27, contrôle automatique du §11), copiés sans changement depuis `adbd4213`. La v14.2 (2026-10-24, tête `42794e68`)
ajoute la partie N, textes de la v14.1 qu'elle remplace (copiés depuis `81a06b9b`), et la partie O, traitement de la
relecture de la v14.1.

**Zone** : ce fichier relève de la section « Fichiers attribués (session AP, UC-41) » de la fiche, qui le cite.
**Rapport du constructeur d'`ap-T0p`** (`pause-2026-10-20/ap-T0p-rapport-constructeur.md`, cité en partie A) : hors
attribution, supprimé par le commit de livraison d'`ap-T0p` (`42794e68`) ; l'essentiel est au §11 de la fiche.
**Renvois internes** : les « §N », « l. N » et « registre l. N » des textes déplacés visent la v13 et le registre de
leur date (`e6403753` ou antérieur), non la v14. Correspondance : ancien §9 → partie I ; ancien §10 → partie J ; annexe
finale de la v13 → partie L. Les titres gardent leur niveau d'origine ; chaque partie de ce fichier est un titre de
premier niveau.

---

# A. Note de reprise après la pause du 2026-10-20 (tête de la v13)

## Reprise après la pause du 2026-10-20

Pause générale demandée par le propriétaire (message de la coordination, 2026-10-20 vers 16:30Z). Rien n'est perdu : tout est
commité et poussé sur `claude/chantier-ap-assistants`.

- **Tranches**
  - `ap-T17` : **intégrée** par la coordination (`bdf95890`) ; livrée par `80250b0c`.
  - `ap-T0p` : **construite, non relue**. Dernier commit : `f8ea7d5d` (« PAUSE (non livré) — ap-T0p »), qui ne livre rien.
    Fichiers : `src/core/contracts/api/providers.ts` et `src/backend/modules/providers/contexts/types.ts` (union `notSent`),
    `src/backend/modules/providers/index.ts` (en-tête), `tests/integration/providers-run-ledger.test.ts`,
    `tests/unit/providers-ask-contract.test.ts`, `tests/unit/providers-secret-confinement.test.ts` (nouveau). Vérifications du
    constructeur [V, non refaites] : 135 essais `providers*` verts, `typecheck`, `lint:boundaries`, `lint:overlaps` à 0, suite
    complète 5 387 passés et 10 échecs d'environnement connus ; défauts injectés, chacun détecté. Rapport complet :
    `pause-2026-10-20/ap-T0p-rapport-constructeur.md`.
  - `ap-T3` : non commencée ; attend l'intégration d'`uc08-E2-b` (file de `service.ts`) et celle d'`ap-T0p`.
  - Autres tranches : non commencées (ordre au §4.3).
- **À faire à la reprise, dans l'ordre**
  1. Relecture hostile d'`ap-T0p` (Opus 5.5, xhigh ; elle touche la sécurité). Points à juger : trous du confinement par analyse
     de texte (alias d'import, `import()` dynamique, déstructuration de `ctx`, `require`, réexport) ; faux positifs pour T1 et
     T2 ; lecture large du constructeur « nom `secrets` interdit hors de la construction des services dans `index.ts` » (à
     confirmer) ; union `notSent` et journal des contrats ; en-tête d'`index.ts` (`providers.transcribe`, `localEngine.ts` à M).
  2. Reprises éventuelles, puis commit de livraison « … (UC-41, tranche ap-T0p) » et ligne au §11.
  3. `ap-T3` après l'intégration d'`uc08-E2-b` ; `ap-T6` à son tour sur `catalog.ts` (§3.1).
- **Agents** : aucun en cours au moment de la pause. La relecture hostile d'`ap-T0p` venait d'être lancée et a été interrompue
  avant d'écrire quoi que ce soit : aucun constat à reprendre.
- **Relectures** : fiche v12 approuvée (mineurs traités en v12.1) ; v13 (report des décisions de coordination) non relue.
- **Questions au propriétaire en attente** : aucune (Q-AP-ADM répondue, `docs/DECISIONS.md`, section AP).
- **Messages de la coordination** : `c08a1ac9` et `e6403753` (avec le complément UC40/UC41) **sont appliqués** dans la v13
  (`de282bd5`). Reste à signaler à la coordination un écart : la limite de lecture de la table des responsabilités est
  `UC30.conservation-audit` (la ligne `ERGO.echelles-seuils` coupe la table, `overlaps-lib.mjs:128`), non
  `ERGO.echelles-seuils`.

# B. En-tête, §0 et §0.1 de la v13

> **Proposition de conception v13, révisée le 2026-10-20 par la session de domaine AP (UC-41), tête `e6403753`.** Statut :
> **v12 approuvée ; v13 = report des décisions de coordination, sans changement de conception hors T0p/T3.** La v12 (commit
> `f91f6b7c`) est approuvée par sa relecture ; ses 4 mineurs sont traités en v12.1 (`370eefdc`). Au passage `c08a1ac9`, la
> coordination a levé O-19 (entrée CH-104), accepté O-20 et O-21 et intégré `ap-T17` (`bdf95890`) ; la v13 les reporte
> (§0). Avant elle : intégration d'`ap-T0` par la coordination (`2f9d3406`), levée des demandes O-11 à O-16 et O-18
> (`28479a52`, O-16 option (a)) ; v11 approuvée par la relecture r3 (`a0c2629f`, annexe `58d17949` ; texte au §9.15,
> réponses au §10.2). Tranches : `ap-T17` **intégrée** ; **T0p en construction** (autre session, `src/` et `tests/`, non
> relue ici) ; T3 prête [P] après `uc08-E2-b` et T0p (§4.1). Questions au propriétaire : 1 posée par la session
> (Q-AP-ADM), répondue ; 0 ouverte (§4.4). Les chemins `/tmp/…` et `/dev/shm/…` cités désignent des sondes de sessions de
> conception, non conservées.

## Fiche de conception `assistants-projet-admin` v13 : assistants « Projet » et « Administration » (UC-41)

- **Dépôt** : v13 : tête relue `e6403753` (passages de la coordination du 2026-10-20 : `c08a1ac9`, puis `e6403753`), branche
  `claude/chantier-ap-assistants`. Pour la v12 : tête relue `25da0a15` (fusion de `origin/claude/cool-curie-c6snmd` dans
  `claude/chantier-ap-assistants`). La v11 est le commit `a0c2629f` (annexe r3 et puce `DECISIONS.md` :
  `58d17949`) ; la v10 le commit `426aa066` ; la v9 le commit `2ed0bf2c`. Depuis la v11 sont entrés : `ap-T0`
  (`2f9d3406`, 19 fichiers) et la levée des demandes (`28479a52` : registre, fiches M, IDENTITE, K, en-tête du contrat
  `providers`). **v12.1** (`370eefdc`) : tête relue `80250b0c` (T17 livrée par une autre session dans le même arbre, sur la branche
  AP) ; la v12 est le commit `f91f6b7c`, approuvée par sa relecture (4 mineurs, annexe finale). Ni la v12.1 ni la v13 ne
  touchent `src/core/access/catalog.ts` ni `tests/unit/access.test.ts`.
- **Mode** : révision documentaire par la session AP. Seul ce fichier est modifié ; aucun code du dépôt, et rien n'est
  commité. Une autre session construit en parallèle `ap-T0p` dans `src/` et `tests/` : cette révision n'y touche pas et ne
  relit pas son code. Commandes lancées pour la v13 : `npm run lint:overlaps` et `grep` (§11, « Contrôle automatique de la
  v13 »). Commandes de la v12 et de la v12.1, en lecture seule sur le dépôt : `git fetch --all --prune` ; P-8 (§1.5) ; `npm run lint:overlaps` ;
  `node scripts/controle/check-overlaps.mjs --chantier AP --base origin/claude/cool-curie-c6snmd` (résultats au §1.5,
  AC-21, et au §11). Mesures faites sur une **copie jetable** du dépôt dans le dossier de travail de la session (fiche v12
  validée dans la copie seulement ; défaut injecté) : activation de la zone, contrôle `--chantier AP` de la v12, rejeu des
  essais de T0.
- **Légende** : **[V]** vérifié (code, essai, document) ; **[D]** décision confirmée du propriétaire ; **[C]** choix de
  coordination, réversible ; **[H]** hypothèse ou interprétation ; **[P]** proposition de cette fiche ; **[O]** point
  ouvert.
- **Relu à `e6403753` pour la v13** [V, lecture] : registre `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md` (ligne AP
  l. 90 ; fonctions `UC41.*` l. 203-210 ; `TECH.transport-http` et `TECH.etats-integration` l. 223-224 ; table « Fichiers
  partagés entre sessions : ordre de passage » l. 557-579 ; section des intégrations du 2026-10-20 l. 581-678, dont O-19 (l. 599-611),
  les points levés (l. 623-641), O-20 et O-21 (l. 643-645), C-21 et la limite du contrôle l. 673-678 ; CH-104, CH-105, CH-57,
  CH-58 l. 720-723) ;
  `scripts/controle/overlaps-lib.mjs:128` (`isRow`) ; `uc08-visibilite.md` §4.3 (C-22, l. 1049-1050).
- **Relu à `25da0a15` pour la v12** [V, lecture] : `src/backend/modules/providers/service.ts` (`RunLedger` et ses types l. 147-254,
  `openAssistant` l. 755-769, `prepare` l. 771-812, `run()` l. 818-, `fail` l. 891-894, `insertRun` l. 1125-1148,
  `recordFailedRun` l. 1150-1171, `runLedger()` l. 1173-1225) ; `ask-service.ts` (44 lignes) ;
  `contexts/{types,index,project,admin}.ts` ; `src/core/providers/{ask,consent}.ts` ; `src/core/contracts/api/providers.ts`
  (l. 71-83, 85-117, 158-178, 205-218, 278, 293, 353-432) ; `providers/index.ts` ; `providers/migrations.ts:100-139` ;
  essais `providers-run-ledger`, `providers-ask-contract`, `providers-consent`, `providers-migration-0003`,
  `access-precisions-m` ; notes du constructeur d'`ap-T0`
  (`docs/chantiers/controle/notes/2026-10-20-notes-constructeurs.md:80-104`) ; registre (numéros de la v12) l. 90, 203-208, 543-559, 574,
  595-596 ; `docs/CONTRACTS.md:429` ; `M-fournisseurs.md:152-172` ; `CORR-IDENTITE.md:12` ; `K-collaboration.md:242` ;
  `scripts/controle/overlaps-lib.mjs:395-420, 821-837` ; `src/core/contracts/method.ts:446-476` ;
  `src/core/{finance,meetings,risks}/config.ts` ; `recordings/service.ts:1319-1354` ; `contracts/api/recordings.ts:353-358`.
- **Fiches voisines**, citées par section : `uc08-visibilite` v17 (au dépôt depuis `58745fc4` ; `df8988fc` sur sa branche),
  `connecteurs-familles` (v13, non relue), `sync-documents` (v16 relue ; v17.1 fusionnée en `128724b4`, non relue) ; fiches de chantier M (`M-fournisseurs.md`), IDENTITE
  (`CORR-IDENTITE.md`) et K (`K-collaboration.md`).
- **Repris des relectures, sans le refaire** : plafond de 61 règles « toujours permises » (`tests/unit/access.test.ts:108`,
  valeur validée) ; 16 fichiers d'essai appellent `providers.enable`.

## 0. Ce qui change depuis la v12.1 (v13)

La coordination a écrit, au passage `c08a1ac9` (2026-10-20), des décisions qui touchent la fiche. La v13 les **reporte** ;
elle ne change pas la conception hors T0p et T3. Les faits du registre sont relus à `e6403753` [V, lecture] ; ce que le
message de la coordination dit sans que le registre le porte est marqué [C]. Les renvois « registre l. N » du corps de la
fiche (§1 à §8 et §11) visent le registre à `e6403753` ; ceux des annexes et du §10 gardent la numérotation de leur date.
Rien n'est relancé sur le produit : la tranche `ap-T0p` est construite par une autre session.

1. **O-19 levée** [V, registre l. 599-611 ; CH-104 l. 720]. L'entrée du registre est **CH-104** (le numéro prévu par
   la demande était déjà pris). (a) La fiche M est réduite au moteur local de transcription ; elle garde en
   conditionnel le chemin `providers.transcribe` de `service.ts` et d'`index.ts`. (b) `TECH.transport-http` et
   `TECH.etats-integration` sont à AP ; `UC31.transcription` et `UC31.moteur-local` sont réécrites et restent à M.
   (d) Les puces de la fiche sont actives dans « Fichiers attribués », qui reçoit deux puces nouvelles (essais sans
   tiret, fixtures). L'ancienne section « en attente » ne contient plus de puce. **Tombent** : la règle d'attente d'O-19
   (§3), le constat manuel au moment A, et le point 4 de l'ancien §0 (proposition O-21). `UC40.fournisseurs` et
   `UC41.assistants-ia` sont à AP depuis `e6403753` (registre l. 201, 203, 636-641) : dernier point d'O-19, levé ; UC-40 est
   ajouté à la ligne « UC » de la section « Fichiers attribués ».
2. **O-20 acceptée** [V, registre l. 559-567]. Une tranche est **intégrée** quand le registre la marque « intégré » avec
   l'empreinte du commit d'intégration ; l'identifiant dans un message de commit n'est qu'un indice. Les titres de commit
   portent l'identifiant (`ap-T0p`, `ap-T3`…). §3 (règle de l'ordre), §4.3 (contrôle d'intégration).
3. **O-21 acceptée** [V, registre l. 643-645]. `ap-T0p` sort de la file de `service.ts`, qui devient `uc08-E2-b` →
   `ap-T3` → `ap-T4` → `ap-T5`. Les commentaires de `LedgerRequest.spec`, de `chatRequest` et de `runLedger()`, le contrôle
   d'origine de `send` et son essai passent à **T3**. **T0p** devient l'union de `notSent`, l'en-tête d'`index.ts` et les
   essais (épuration de `kept`, refus du registre, types, confinement de la clé) ; elle est **en construction**.
4. **`ap-T17` intégrée** (`bdf95890`, registre l. 587-588 ; ligne `UC41.libelle-groupe-ia`, l. 210). `sd-T1c` est la
   suivante sur `catalog.ts`.
5. **`catalog.ts` et `access.test.ts`** (C-21 d'UC08, choix réversible de la coordination) : `ap-T17` (intégrée) →
   `sd-T1c` → `uc08-RJ` ; ensuite T6 → T9 → T15 → T14 (AP) et T1a → T1g-n → T2a (UC08) passent « à leur tour », une seule à
   la fois, dans l'ordre des moments A, sans bloc imposé. `uc08-ACC-1b` est retirée : T6 ne l'attend plus.
6. **`TECH.etats-integration`** (`status.ts`, `PROVIDER_STATUSES`) reste à AP. Le libellé qualifié des connecteurs revient à
   CF (`UC39.libelle-verifie`, registre l. 200) ; la coordination met à jour le commentaire de `status.ts` à l'exécution de
   CF-V (C-3, annonce P-6 à AP).
7. **`ProvidersPage.tsx`** : `cf-CF-V` est retirée de la file. Ordre : `ap-T4` → `ap-T7` → CF-S → CF-D → CF-X → `ap-T15`.
8. **`secret-binding.ts`** [C] : CF5 le modifiera ; le point se règle au moment A de CF5. La fiche le garde en lecture
   seule ; l'essai de confinement de T0p l'interdit hors de `service.ts` (§3, T0p).
9. **UC08 (C-22)** [V, `uc08-visibilite.md` §4.3, l. 1049-1050] : O-17 est reprise dans `uc08-RO-2` ; AC-15 est limité aux
   demandes sur un projet (Q-AP-ADM). O-17 reste au §6 jusqu'à l'intégration de RO-2.
10. **Limite du contrôle automatique** [V, registre l. 322-327, 673-678 et 712 ; `overlaps-lib.mjs:128`] : un code 0 de
    `lint:overlaps` ne couvre pas les entrées que le contrôle ne lit pas (§3, « Limite du contrôle »).
11. **Renvois de ligne** : copie de la table d'ordre de passage refaite d'après le registre (§3.1) ; renvois mis à jour.

Le reste de la fiche est celui de la v12.1 (approuvée v12).

### 0.1 Ce qui changeait depuis la v11 (v12, puis v12.1), repris

Les points ci-dessous sont ceux des v12 et v12.1 ; la v13 en modifie quelques-uns, marqués « (v13 : … ) ».

**v12.1** (mineurs de la relecture de la v12, approuvée ; texte et traitement en annexe finale). Relu à `80250b0c` :
1. **O-19 réécrite** (défaut 1) : M garde ses trois fichiers du moteur local, en conditionnel ; une entrée « accepté »
   (CH-104), placée avant CH-57 et CH-58, sort le partage M–AP de leur couverture (variante : des `codes` sur CH-58).
   L'état cible complet, simulé sur une copie jetable, rend `npm run lint:overlaps` à code 0 ; recette exacte et
   résultat au §6. (v13 : O-19 est levée, sous le numéro CH-104.)
2. **Aperçu** (défaut 2) : contrôle nommé, `checkPreviewConsent` (T3) ; « une seule signature » (`checkConsent`) vaut pour
   l'envoi et la relecture. Le signal `consentGaps` n'est affiché que par l'écran de la réunion (`RecordingsPage.tsx`,
   AUDIO) : demande **O-22** (P-9). La voie du texte ne l'affiche pas.
3. **`spec`** (défaut 3) : passé **tel quel** à `send` ; `send` refuse une origine autre que celle de la connexion (une
   ligne, avec son essai) ; T1 vérifie qu'un second serveur ne reçoit rien ; clé témoin ajoutée à `providers-admin-ask`.
4. **T0p** (défaut 4) : proposition **O-21** de passer à T3 les commentaires et le contrôle d'origine, et de sortir T0p
   de la file de `service.ts` (v13 : acceptée, point 3 ci-dessus).
5. **T17 livrée** (`80250b0c`, §11 ; v13 : intégrée `bdf95890`) ; le libellé exact est « Utilisation de l’IA » (U+2019). D7 reste cité mot pour mot,
   avec l'apostrophe droite de `DECISIONS.md:141`.

Le reste de ce §0 décrit la v12.

La v11 (`a0c2629f`) est approuvée par la relecture r3, avec 4 défauts mineurs. Depuis, `ap-T0` est intégrée (`2f9d3406`)
et la coordination a levé les demandes O-11 à O-16 et O-18 (`28479a52`). La v12 reporte ces faits, relus au code de la tête
`25da0a15` :

1. **`ap-T0` intégrée ; T0p redéfinie** (§2.2.1, §2.7, §3 T0 et T0p). Le `RunLedger` livré
   (`service.ts:1173-1225`) fait déjà ce que la v11 demandait à la passerelle `AssistantGateway` de T0p : connexion sans
   la clé, requête avec la clé liée à l'adresse, envoi, relecture, épuration. `prepare` le partage par `openAssistant`
   (l. 755-769). La passerelle est abandonnée, ainsi que la réécriture de `prepare` et de `run()` et ses essais d'ordre des
   erreurs et d'empreinte. T0p devient « finitions du registre des envois » (1 point) : consigne sur `spec` et commentaire
   de `runLedger()` corrigé ; union discriminée de `notSent` ; essai de l'épuration de `kept` ; essais des refus de
   `connection` et de `chatRequest` ; essai de confinement de la clé. Elle garde sa place dans la file de `service.ts`
   (`uc08-E2-b` → `ap-T0p` → `ap-T3` → `ap-T4` → `ap-T5` ; v13 : sans `ap-T0p`, O-21). L'essai de non-régression Q-RO-IA de l'extraction
   passe à T3, première tranche qui change `prepare` et `run()`.
2. **Notes du constructeur d'`ap-T0`** (onze notes de fiche) et **quatre mineurs de la relecture de T0** : reportés ou
   écartés un à un (§10.1). Exemples : clés et genres par tâche (§2.4), `perimeter` et `question` (§2.7), compteurs d'`askRuns`
   (§2.2.1), migration 0003 (§3 T0), règle des cases d'accord de T4.
3. **Demandes levées** : O-11 à O-16 et O-18 sont retirées (§6, pour mémoire). La table du registre « Fichiers partagés
   entre sessions : ordre de passage » (l. 543-559 du registre de la v12 ; l. 557-579 à `e6403753`) est reportée au §3.1 et au
   §4.3, et remplace les ordres proposés par la fiche.
4. **Zone de la session** : la section « Fichiers attribués » porte désormais les contrats, `src/renderer/features/providers/**`,
   `parcours3` et les inventaires de SD, en plus de la fiche, de `catalog.ts` et d'`access.test.ts`. Quatre puces restent
   inactives, à cause d'un vrai blocage mesuré : `src/core/providers/**`, `src/backend/modules/providers/**`, les essais
   `providers-*` et les essais `connectors-*`. Activées, elles rendent `npm run lint:overlaps` à code 1 : 7 régressions
   de CH-57 et CH-58. La cause est double : les puces de la fiche M (l. 163-170) nomment toujours ces chemins sans
   condition, et des lignes de fonctions du registre les donnent encore à M. Demande **O-19** (§6 ; v13 : levée, puces actives).
   Résultats de la v12 :
   `npm run lint:overlaps` rend le code 0 ; `check-overlaps --chantier AP --base origin/claude/cool-curie-c6snmd` rend le
   code 2, « vérification incomplète », sans bloquant (§1.5 AC-21, §11).
5. **Mineurs de la relecture r3** (§10.2) :
   - (1) commande exacte et critère du contrôle d'activation (§3) ;
   - (2) l'aperçu refuse quand l'accord ne nomme pas l'assistant ou n'a pas les genres fixes de la tâche. Pour la source,
     qu'il ne connaît pas, il signale le manque (`consentGaps`, ajout au contrat) ; l'envoi décide. Essai « aperçu puis
     envoi d'une extraction avec un accord texte seul » dans T3. La relecture de l'accord n'a plus qu'une signature,
     `checkConsent` ;
   - (3) `modules` : seuls les blocs connus sont envoyés, relus par leur schéma ; §2.11 réécrit ; les témoins de
     dépréciation vérifient le filtre des versions ;
   - (4) O-17 complétée (renvois à I-AP-1 dans `uc08-visibilite`, recopie dans cette fiche-là).
6. **§11** : lignes `ap-T0` (intégrée par la coordination, `2f9d3406`, pour mémoire), T17 (v12 : en construction ; v13 : intégrée) et v12
   (à venir) ; v11 = `a0c2629f` et `58d17949`. Demande nouvelle **O-20** (non bloquante) : le contrôle d'ordre « `git log
   --grep` sur l'identifiant » trouve déjà `uc08-E2-b` dans `28479a52`, alors que la tranche n'est pas intégrée.
7. **Historique** : l'ancien §0 (v10 → v11) passe au §9.14, le texte de la relecture r3 au §9.15. Le §10 commence par les
   notes de T0 (§10.1) et les réponses à la r3 (§10.2), puis renumérote les suivantes.

# C. Ancienne zone en attente du contrôle automatique (v13, section inactive)

## Ancienne zone en attente du contrôle automatique (session AP, O-19 levée)

**Section volontairement inactive** [C] : son titre ne commence pas par « Fichiers attribués », aucun contrôle ne la lit
(`overlaps-lib.mjs:300`). Elle ne contient plus de puce depuis le passage `c08a1ac9` (2026-10-20) : **O-19 est levée** par la
coordination (variante « accepté », entrée **CH-104** du registre, placée avant CH-57 ; le numéro prévu par la demande était déjà pris). (a) Puces de
la fiche M réduites au moteur local de transcription, à ses essais et à `tests/helpers/simulated/**` une tranche à la fois ;
(b) `TECH.transport-http` et `TECH.etats-integration` rattachées à AP, `UC31.transcription` et `UC31.moteur-local` réécrites
et gardées à M ; (d) les quatre puces sont dans la section « Fichiers attribués (session AP, UC-41) » ci-dessus.
`UC40.fournisseurs` et `UC41.assistants-ia` sont à AP depuis `e6403753` (réalisées par M ; O-11, CH-104) : ce dernier point
d'O-19 est levé. Le chemin `providers.transcribe` de `service.ts` et d'`index.ts` reste à M, en conditionnel (une tranche à la fois, file de
`service.ts`).

# D. État réel et contrôle des chevauchements de la v13 (anciens §1.1 à §1.5)

### 1.1 Exigences confirmées (textes cités mot pour mot)

- **[D] UC-41** (`docs/USE_CASES.md:74`) : « Utilisateur : solliciter les assistants Projet, Réunion ou
  Administration. » Critère : « Réponse contextualisée et sourcée lorsque possible ; l'IA désactivée ne bloque pas les
  fonctions essentielles. »
- **[D] R-19** (`REP-20260927-2150-R-19.md:10`) : « application complète sans IA obligatoire ; assistants facultatifs
  avec intégration plug and play, fournisseur choisi par l'utilisateur. »
- **[D] R-27** (`REP-20260928-0615-R-27.md:10`) : « […] Réglage fournisseur/modèle, test de connexion, clés dans le
  coffre du poste, données envoyées explicites, coûts et limites présentés, aucune dépendance à l'IA pour le
  produit. »
- **[D] R-21** (`REP-20260928-0615-R-21.md`) : « Refus par défaut pour un accès non accordé, contrôle effectif côté
  autorité et localement, audit, aperçu des permissions effectives. »
- **[D] D-07** (`docs/DECISIONS.md:15`) : « IA facultative, de préférence locale lorsque possible ».
- **[D] D-08** (`docs/DECISIONS.md:16`) : « Toute proposition IA qui modifie l'état officiel exige validation
  humaine » ; « Source, auteur de validation et historique conservés. »
- **[D] D-25** (`docs/DECISIONS.md:33`) : « Version diffusable : les 42 cas d'usage vérifiés ». UC-41 ne sera pas
  « vérifié » avec un seul assistant, sauf décision contraire du propriétaire.
- **[D] R-48** (`docs/coordination/REGISTRE_DECISIONS.md:716`) : option (b), « chaque poste ne reçoit que les projets que
  ses comptes peuvent lire ». **[V] Portée réelle** : celle du seul **titulaire du jeton** du poste (§1.2) ; c'est la
  proposition Q-4 de K (`docs/chantiers/K-collaboration.md:8758`, « la portée du poste est-elle celle du **titulaire du
  jeton** ([P] : oui, seul compte authentifié), ou l'union des comptes employés sur le poste ? »), mise en oeuvre par le
  code ; ce n'est pas une décision du propriétaire.
- **[D] Précédents utiles** : R-35 Q3 (`REGISTRE_DECISIONS.md:600-601`) : « citation gardée sur le poste, mention
  « issue d'un enregistrement non partagé » chez les autres » ; R-31 (`REP-20260928-0934-R-31.md:10`) : « Prévoir un
  espace de réglages où le responsable de l'espace définit séparément les durées de conservation de l'audio et de la
  transcription » ; R-46 A (`REP-20261002-1250-R-46.md`) : « lecture seule dans Project OS, ni envoi à un assistant
  d'IA externe ni export » (vise les **transcriptions reçues**).
- **[D] Arbitrages du 18 octobre 2026** (`docs/DECISIONS.md:91-146`) : D1 à D9 des assistants, citées au §5. Autres
  arbitrages du même jour qui touchent cette fiche :
  - D-SD-4 (l. 107) : « C : aucun espace d'équipe n'est encore utilisé sur plusieurs postes réels ; aucune reprise,
    limite écrite. »
  - D-SD-9 (l. 112) : « A : le travail jamais accepté par le point (accès au projet perdu, écriture refusée) est gardé
    dans un dossier de récupération propre au poste, présenté à la personne, exportable et effaçable par elle ; rien
    n'est retiré sans son choix. »
  - D-UC08-2 (l. 121) : « Un compte qui ne lit qu'une partie d'un projet est en lecture seule partout, imposée par le
    noyau, sauf sur les actions où il est désigné (accès selon D-UC08-ACC). »
  - D-UC08-5 (l. 123) : « (A) : pas de droits par champ pour l'instant ; la limite est écrite. »
- **[D] Arbitrages du 19 octobre 2026** (`docs/DECISIONS.md:148-169`) qui touchent cette fiche :
  - **D-AP-1, D-AP-2** (l. 164) : « C : les réponses et brouillons de l'assistant d'un projet qui quitte le poste restent
    sur le poste, masqués et effaçables par leur auteur, et redeviennent lisibles (et publiables) si le projet revient. »
  - **Q-PART** (l. 158) : « (a) : seuls les comptes de portée partielle au sens du code (lecture limitée à un type ou à
    des objets, sans « Lire un projet ») sont en lecture seule selon D-UC08-2 ; les autres gardent ce que leur rôle
    permet. »
  - **Q-CF-C** (l. 167) : « (a) : à la sortie, détection et catalogue, fichiers de réglages, extensions et assistant IA
    facultatif pour créer un connecteur. » (CF-IA, qui dépend de T6, est donc dans la sortie.)
- **[D] Arbitrages du 19 octobre au soir et du 20 octobre 2026** (`docs/DECISIONS.md:171-185`) qui touchent cette fiche :
  - **Q-RO-IA** (l. 175) : « (a) : un rédacteur de réunion à portée partielle peut faire extraire par l'assistant les
    actions de la transcription de sa réunion et publier ces propositions selon ses rôles ; il ne peut pas les accepter
    (Q-RO) ; toute autre demande à l'assistant lui est refusée. » Effet : §2.2.1 point 1 bis ; essais de T1, T3, T5,
    T9, T14 ; pour l'assistant Administration, Q-AP-ADM (ci-dessous).
  - **Q-RO** (l. 157, 19 octobre) : « (b) : un rédacteur de réunion à portée partielle garde les écritures de sa réunion
    (planifier, tenir, préparer et publier le compte rendu, rejeter une proposition), mais ne peut pas accepter une
    proposition, qui créerait ou modifierait un élément du projet. » Effet : une proposition de l'assistant (T9, T14) est
    acceptée par `proposals.accept`, que RO-2 de `uc08-visibilite` refuse à ce compte ; cette fiche ne touche pas
    l'acceptation.
  - **UC08-PERIMETRE** (l. 185) : « Tout garder : le périmètre de la fiche `uc08-visibilite` (sécurité et lecture seule,
    personnes désignées avec les trois modes, écrans) est construit en entier, dans l'ordre prévu (sécurité d'abord), sans
    report après la première version. » Effet : les tranches de `uc08-visibilite` qui touchent des fichiers de cette fiche
    (E2-b : `providers/service.ts`, `AssistantsTab.tsx` ; RJ, ACC-1b : `catalog.ts` ; RO-1 et RO-2 : refus des méthodes
    de l'assistant au compte partiel) restent toutes au programme ; ordre au §3.1.
  - **Non reportés** [V, lecture des textes] : Q-RO-SH (l. 183 : partage d'une transcription ou de l'audio), Q-DES-W
    (l. 176 : écritures sur une action désignée) et Q-DES-DOC (l. 184 : document lié à une action désignée) ne visent ni
    l'assistant ni ses données ; aucune tranche de cette fiche n'en dépend.
- **[D] Décision de la session AP du 20 octobre 2026** (`docs/DECISIONS.md:216`, section « Assistants (session `AP`…) ») :
  - **Q-AP-ADM** (texte entier, complété par `dd2a295c` ; question, options et recommandation au §4.4) : décision
    « Autoriser » — option retenue : « Le refus ne vise que les demandes sur le projet. Camille garde l'assistant
    Administration si ses rôles le lui permettent, puisqu'il ne lit aucune donnée du projet Voirie. » Effet : §2.2.1
    point 1 bis ; champs envoyés (§2.3) ; essai de T2 ; §2.11.
- **[V] Documents de conception, pas des décisions** : `docs/conception/FOURNISSEURS.md:179-180` ;
  `docs/ARCHITECTURE_GUARDRAILS.md:30` et `:34`.

### 1.2 Code existant (relu à `4a291a08` pour la v8 ; lignes nouvelles ou corrigées relues à `84004abf`, [V] ; livraison d'`ap-T0` relue à `25da0a15`)

**Numéros de ligne** : `ap-T0` a déplacé les lignes de `providers/service.ts`, `contracts/api/providers.ts`,
`providers/index.ts` et `providers/migrations.ts`. Les lignes ci-dessous marquées « `ap-T0` » sont relues à `25da0a15`.
Les autres sont celles de `84004abf`. Correspondance à la tête [V] : `scrub` l. 580-583, `secretFor` l. 585-590,
`enable` l. 714-733, `openAssistant` l. 755-769, `prepare` l. 771-812 (`assertWritable` l. 774), `run()` l. 818-
(`fail` l. 891-894), `runs()` l. 1253-1262 ; contrat : `assistantInput` l. 71-83, `providers.preview` l. 158,
`providers.run` et `recordingGuard` l. 160-178. Depuis `84004abf`, ont aussi changé hors du module `providers` :
`access/service.ts`, `core/proposals.ts` et `core/handlers.ts` (`uc08-E2` et suivantes), `sync/**`, `documents/**`
(`git diff --stat 84004abf HEAD`). Leurs numéros cités ici et au §2 sont ceux de `84004abf` [H : non relus pour la v12 ;
à relire par la tranche qui s'en sert].

| Élément | Où | Constat [V] |
|---|---|---|
| Genres d'assistant | `src/core/providers/assistants.ts:14` | `ASSISTANT_KINDS = ['meeting-actions']` |
| Données de « Réunion — actions » | `assistants.ts:32-35` ; commit `15f716f6` (2026-09-28) | libellé actuel « le texte du compte rendu que vous saisissez ou collez, ou la transcription que vous choisissez » ; avant : « le texte du compte rendu que vous saisissez ou collez » |
| Contrat d'envoi | `src/core/contracts/api/providers.ts:62-75` | `projectId`, `targetTypeKey`, `text` obligatoires |
| Garde d'enregistrement | `providers.ts:118-139` | `recordingGuard` sur `providers.run` seulement |
| Accord d'activation | `providers/service.ts:613-633` | connexion `transcription` : `dataSent` = deux libellés fixes de l'audio (l. 622-626, selon `embedded`) ; connexion `assistant` : union des **libellés** de **tous** les `ASSISTANTS` connus à l'activation (l. 627) ; l'écran fait la même distinction (`ProvidersPage.tsx:74-83` depuis `cf-CF0`). Deux connexions de transcription au catalogue (`core/providers/catalog.ts:223, 240`) |
| Préparation | `service.ts:654-702` (aperçu l. 704-706) | ne relit jamais l'accord ; `assertWritable(project)` l. 664 |
| Envoi | `service.ts:708-934` (`run()`) | `fail` est une **fermeture locale** de `run()` (l. 778-792) : elle appelle `insertRun` (privé, l. 1021) et `scrub` (privé, l. 479-481) et écrit seulement `kept` ; propositions dans `runServiceOperation({ kind: 'assistant' })` |
| Message d'erreur du fournisseur (corrigé, intégré) | `protocols.ts:95-115`, `:259` ; `service.ts:778-792` ; essais `providers-message-garde` (unitaire et intégration) | `90850a5c` (registre l. 440-453) : seul `kept` est écrit dans `provider_runs.error` et l'historique |
| Trace | `providers/migrations.ts:47-98` | `provider_runs.project_id` NOT NULL `REFERENCES projects(id)` (l. 50) ; `config_id` `REFERENCES provider_configs(id)` ; 0001 et 0002 figées (`migrations-frozen.test.ts:130, 231`) |
| Liste des traces | `service.ts:1070-1081` ; `access/service.ts:1039-1047, 1321-1330` | aucun filtre par compte au module ; **depuis `e7c7ed4d`**, `filterResult` filtre `providers.runs` (`filterAssistantRun` : identifiants de propositions illisibles et avertissements qui citent leur titre retirés) |
| Réplication | `providers/index.ts:27-30` | trois tables propres au poste ; `uncapturedMethods: ['providers.*']` |
| Gestionnaires | `providers/index.ts:33-51` ; `api/dispatcher.ts:96-104` | toute méthode du contrat exige son gestionnaire |
| Méthode inconnue | `api/dispatcher.ts:183-187` | `UNSUPPORTED` « Opération inconnue : <méthode>. » |
| Capture | `dispatcher.ts:66-75` | méthode d'un module déclaré captée si aucun motif ne la vise |
| Contrôle sans exécution | `backend-app.ts:252-253` ; `dispatcher.ts:120-139` | `ctx.app.checkAccess(méthode, paramètres)` |
| Droits | `src/core/access/catalog.ts:419-424` | `providers.enable` : administration ; `preview` : lecture, projet ; `run` : écriture, projet ; `runs` : lecture, projet facultatif |
| Règle par défaut | `catalog.ts:1-8` | méthode sans précision : portée « espace », traitée comme une écriture, jamais permise par défaut en équipe |
| Groupe de droits | `catalog.ts:64` ; `PermissionsTable.tsx:5, 50, 158` | clé `providers` ; libellé « Fournisseurs et assistants » jusqu'à T17, « Utilisation de l’IA » (U+2019) depuis `80250b0c` (T17, relu à la tête) |
| Libellé du journal | `src/core/journal/action-labels.ts:130` | `MODULE_ACTION_LABELS.providers` = « Fournisseurs » (distinct du groupe de droits) |
| Préréglages | `src/core/access/presets.ts:10-58` | les cinq préréglages ont `reads` sur tout l'espace ; Contributeur, Valideur, Observateur n'ont pas l'**écriture** du groupe `providers` |
| Comptes sur un poste | `access/service.ts:643-647` (`syncActor`), `:2397-2412`, `:2347` | acteur = compte choisi **actif** en équipe, profil sinon ; le premier compte d'équipe reprend l'identifiant du profil ; « Compte désactivé : toutes ses opérations sont refusées… » |
| Précédent du compte choisi | `src/backend/modules/ui/service.ts:74-90` | en équipe sans compte choisi : `FORBIDDEN` « Choisissez votre compte… » ; au rejeu : `this.s.actor.id` |
| Invité | `core/contracts/api/access.ts:42` ; `access/service.ts:747-760` | permission « invité » seulement pour une cible objet |
| Portée d'un compte | `access/reach.ts:61-65` | `entire` seulement avec « Lire un projet » sans règle couvrante ; sinon `partial`, `guest` ou `none` |
| Propositions | `src/backend/modules/core/proposals.ts:138, 200-226` | `assertWritable` (l. 138) ; `sourceLabel` seulement de l'opération de service (l. 207) ; `sourceKind` paramètre libre |
| Précédent EC-54 | `recordings/shares.ts:859-916` ; `recordings/index.ts:223` | méthode captée d'un autre espace de noms ; `requireTeam` ; brouillon relu à l'origine (`already_published` l. 884) ; **une proposition déjà présente est sautée, à l'origine comme au rejeu** (l. 902) ; enveloppe `diverged` |
| Précédent d'un réglage d'espace répliqué | `recordings/index.ts:69, 116, 222` ; `recordings/shares.ts:214-218, 393-396, 812-832` ; `catalog.ts:458` | dernière ligne gagnante ; `requireTeam` (l. 817) ; réglage identique à l'origine : rien d'écrit ; heure qui ne dépasse pas l'en vigueur : `CONFLICT` à l'origine et au point (`checkedHere`, l. 393-396) |
| **Envoi : titulaire du jeton seulement** | `sync/service.ts:2562`, `:2666-2667`, `:837-853` | le cycle n'envoie que les opérations `pending` dont `account_id` est le titulaire confirmé (`mine = rows.filter((r) => sender !== null && r.account_id === sender)`, `sender = sendingHolder()`) ; titulaire inconnu : rien n'est envoyé |
| **Refus au point** | `sync-server/authority.ts:1289` | « Opération du compte … envoyée avec le jeton du compte … : refusée. » |
| Essai qui le fige | `tests/integration/sync-conflicts.test.ts:1281, 1291-1295` | « son opération attend son jeton (poste inscrit sous Lou) » ; puis `access.selectAccount`, `sync.setToken`, `sync.register`, renvoi explicite `sync.syncNow({ resend })` |
| **Changement de titulaire sur place** | `sync/service.ts:1956-1975` | la réinscription écrit le nouveau titulaire (l. 1956), efface la portée servie notée pour un autre compte (l. 1962-1971) et passe les opérations `pending` de l'ancien nœud à `local` / `old-node` (l. 1972 : « jamais renvoyée en silence », `journal.ts:76`) ; inscription d'origine **concordante** : les opérations `local` / `not-registered` deviennent `local` / `in-point-state` (l. 1975 ; « déjà dans l'état initial du point (inscription concordante) : rien à renvoyer », `journal.ts:80`) |
| Réalignement : quel compte | `sync/realign.ts:719, 763` ; `sync/service.ts:2030, 2380-2381, 2400-2408` | le réalignement suit la portée du seul **titulaire** : `kept` = projets de la copie servie au compte `accountId` ; `readableProjectsNow` rend `null` pour un autre compte ; `noteScopeChange` compare la portée du seul `holder`. Un autre compte qui perd l'accès ne déclenche rien ; le titulaire qui perd l'accès, ou un nouveau titulaire qui ne lit pas un projet, le retire du poste pour **tous** les comptes |
| Réalignement, étape 3 | `sync/realign.ts:849-866` | une opération `pending` (ou `local` `old-node`/`not-registered`) dont tous les objets sont d'une portée perdue devient `local` / `out-of-scope` ; son effet local n'est pas réappliqué |
| Réalignement, étape 6 | `sync/realign.ts:951-977` | une ligne d'une table propre au poste qui a une colonne nommée exactement **`project_id`** d'un projet perdu est retirée (l. 960-964) ; une table sans cette colonne est reportée entière |
| Réalignement, étape 8 | `sync/realign.ts:993-1012` | lignes dont une **clé étrangère** est rompue retirées |
| Titulaire lisible par un module | `core/contracts/api/sync.ts:118-139` ; `catalog.ts:513` ; `sync/service.ts:515-527, 837-853, 1009-1041` | `ctx.app.call('sync.node')` rend `tokenAccountId` (l. 138 : titulaire **confirmé**, `null` hors inscription ou avant confirmation), calculé par `holderOf` (compte de l'inscription gardé avec le nœud dans le coffre, valable seulement si le jeton actuel du coffre est celui de l'inscription et sans suspension, l. 515-527) ; `sync.node` est toujours permise. **Modèle de règle** : `sendingHolder()` (l. 837-853, même contrôle d'empreinte) trie les envois (l. 2562, 2667) ; `node().tokenAccountId` borne la portée comparée (`noteScopeChange`, l. 2400). **Pas** `requireTokenHolder` (l. 1698-1704) ni `tokenAccountIdOf` (`recordings/shares.ts:1210-1220`) : ils lisent `sync_state.token_account`, qui « peut venir d'une archive restaurée » (l. 2559-2561). Titulaire inconnu : `recordings/shares.ts:20-21` (« une écriture locale n'est jamais refusée faute de titulaire ») |
| État d'une opération | `core/contracts/api/sync.ts:97-104` | `sync.operationState` rend `state` (`open`, `pending`, `applied`, `refused`, `local`, `interrupted`, `unknown`) et le dernier refus, **sans le motif** d'un état `local` |
| Versions | `db/migrations.ts:35-45` ; `sync/realign.ts:684-706` | migration inconnue → `WORKSPACE_TOO_NEW` ; copie servie mise au niveau avant le report |
| Journal des opérations | `sync/index.ts:44-62` ; `core/sync/journal.ts:59` | `sync_ops` porte `account_id` et `params` ; « refusée par le point (conservée ici, non synchronisée) » |
| Sauvegarde et export | `backup/archive.ts:291` ; `backup/export.ts:41, 59-107` ; `catalog.ts:213, 216` | `backup.create` : instantané entier (`VACUUM INTO`) ; `backup.exportData` : toutes les tables ; deux capacités d'administration |
| Registre des risques, réunions | `contracts/api/risks.ts:79-95` ; `contracts/api/meetings.ts:188-197` | champs de `RiskRow` et `MeetingSummary` |
| Interface | `renderer/features/types.ts:11-17, 65-85` ; `core/ui/templates.ts:30-53` | « Fournisseurs » dans « Réglages » du seul modèle Complet ; Essentiel : « Toutes les rubriques » |
| Libellé déjà pris | `tests/e2e/extension-origin.spec.ts:26, 47` ; `extensions.spec.ts:4, 95` | « assistant de projet » = l'assistant « Nouveau projet » |
| Fournisseurs simulés | `core/providers/catalog.ts:66-212` ; `tests/helpers/simulated/assistant-server.ts:14-60` | dix fournisseurs « testés sur serveur simulé » |
| **Registre des envois (`ap-T0`)** | `providers/service.ts:147-254, 1123-1225` ; `ask-service.ts:24-31` ; `providers/index.ts:22-24` | `runLedger()` rend `connection`, `chatRequest`, `send`, `unchanged`, `scrub`, `insertRun`, `recordFailedRun` (fermetures sur les membres privés, qui restent privés) ; `connection` passe par `openAssistant` (l. 755-769), partagé avec `prepare` ; la clé n'est lue que par `chatRequest` (`secretFor`, l. 585-590) ; `AskService` reçoit le registre et `call`, jamais le coffre. Avant T0 (v8 à v11), tout était privé : aucun autre fichier ne pouvait envoyer ni épurer |
| **Contrat des demandes (`ap-T0`)** | `contracts/api/providers.ts:85-117, 205-218, 278, 293, 353-432` | `askPreview`, `ask`, `askRuns` (union discriminée par `assistant`) ; `AskPreview`, `AskRun` (sans contenu), `AskResult` ; `consent.assistants?`, `consent.kinds?` ; `ProvidersCatalog.askAssistants` ; trois méthodes `UNSUPPORTED` jusqu'à T1 et T2 (`ask-service.ts:17-43`) |
| **Tâches, genres, accord (`ap-T0`)** | `core/providers/ask.ts:17-92` ; `core/providers/consent.ts:22-113` | assistants `project`, `administration` ; tâches `meeting.actions` (sources `text`, `transcription`), `project.question`, `project.status`, `admin.question` ; six genres à clé stable ; table figée des libellés anciens ; `consentCovers` |
| **Trace, migration 0003 (`ap-T0`)** | `providers/migrations.ts:100-139` | `provider_runs` reconstruite : `project_id` facultatif (clé étrangère gardée), `task`, `account_id`, issue `answered`, `CHECK (task IS NOT NULL OR project_id IS NOT NULL)` (l. 129) ; `providers.runs` ne rend que `task IS NULL` (`service.ts:1259`) |
| Extraction des actions d'une transcription | `recordings/service.ts:1319-1322, 1332, 1342-1354` ; `catalog.ts:457, 487, 492` ; `recordings/shares.ts:859-916` | **existe** : `recordings.extractActions` (cible résolue à la réunion de la transcription) appelle `providers.preview` puis `providers.run` avec `assistant: 'meeting-actions'`, le texte de la transcription et `recordingGuard` (`defer: team` : brouillons en équipe, l. 1353-1354) ; publication par `recordingShares.publishProposals` (EC-54). Aucune tranche de cette fiche ne le remplace (Q-RO-IA, §2.2.1 point 1 bis) |
| `projects.get` et portée | `core/access/decision.ts:52-63, 224-235` ; `access/reach.ts:61-64` ; `core/access/targets.ts:138-144` | une cible `project('id')` n'a ni type ni sujet : une permission de portée « type » ou « objet » ne la couvre pas (l. 58-61), une permission sous règle échoue (« porte sur un objet, et cette opération n'en vise aucun », l. 229-231). `projects.get` est donc accordée exactement à la portée `entire` (même test, `reach.ts:61-64`), hors permission dérivée d'une copie, qu'exclut D5 (b) |

**Essais existants qui figent des éléments touchés** [V] : `connectors-portees.test.ts:60-65` (l. 62) ;
`connectors-station.test.ts:19` ; `providers.test.ts:75` ; `tests/integration/recordings.test.ts:938` ;
`tests/integration/access-precisions-m.test.ts` (à `25da0a15` : table attendue l. 21-70 ; méthode absente de l'API
seulement signalée, l. 73-77 ; trois méthodes de T0 exigées et précisées, l. 82-88 ; recensement de la règle par défaut,
information sans échec, l. 92-97) ; e2e `tests/e2e/providers.spec.ts:98-100`
(l. 91-93 avant `cf-CF0`), `providers-meeting-source.spec.ts:53`, `tests/qualite/parcours3-reunion-assistee.spec.ts:49` ;
`tests/unit/access.test.ts:108` (plafond 61) ; `acces-fuites-balayage-complet.test.ts` (appelle `providers.runs`,
`providers.preview`, `providers.enable` ; liste d'appels explicite, pas un relevé du catalogue) ;
`tests/integration/sync-conflicts.test.ts:1281` ; 16 fichiers d'essai appellent `providers.enable` (dont
`tests/e2e/recordings-micro.spec.ts` ; `access-precisions-m.test.ts` ne fait que le citer) [V, `grep -rl`].

### 1.3 Essais et sondes (v3, [V] au 2026-10-17, non relancés)

- Sondes P4, P7 de la v3 : refus d'un type par `items.list` (appel par type obligatoire). Sondes P8, P9 (`risks.register`,
  `phases.overview`, `meetings.list` rendaient des objets de types non lisibles) : **corrigées depuis** par
  `fuites-historique-listes`, intégré le 2026-10-19 (`e7c7ed4d`, registre l. 461-470) [V par lecture du registre et de
  `access/service.ts` ; non sondé de nouveau]. La règle des assistants n'en dépend pas (D9, AC-9).
- Sonde S2 : `sourceKind: 'ai'` accepté d'un appel direct (O-1). Sonde P10 : corrigée par `90850a5c`.
- **[H]** Aucune sonde n'a été relancée pour la v5 à la v12. Pour la v12, seuls les essais livrés par `ap-T0` ont été
  rejoués, sur une copie jetable (§3 T0).

### 1.4 Ce qui manque face à l'exigence

1. Assistant Projet et assistant Administration : contrat, genres, trace et bouchons livrés par `ap-T0` ; aucun moteur
   (les trois méthodes répondent `UNSUPPORTED`).
2. Réponse sourcée : seule existe une citation mot pour mot.
3. Accord par assistant : l'accord couvre l'union connue **à l'activation**, par libellés.
4. Conservation d'une réponse : aucune table (T6) ; l'issue « answered » existe dans la trace depuis `0003_runs_scope`.
5. Aucun modèle d'accès pour ce qu'un compte envoie ou reçoit sur un poste partagé.
6. Aucun réglage d'espace des données envoyées à l'IA (D3).
7. Libellé du groupe de droits à renommer (D7).
8. Le moteur des questions ne pouvait ni ouvrir une connexion ni lire une clé (tout était privé) : **comblé par
   `ap-T0`** (`RunLedger`, §1.2, §2.2.1) ; restent les finitions de T0p (union de `notSent`, essais, en construction) et,
   en T3, la consigne sur `spec` et le contrôle d'origine de `send`.

### 1.5 Contrôle des chevauchements (procédure P-8 refaite pour la v12 ; reportée à `e6403753` pour la v13)

Verdict [V] : **aucune implémentation concurrente** des fonctions de cette fiche. **Aucun code en cours** sur ses fichiers
hors `ap-T0p`, en construction par une autre session dans `src/` et `tests/` (non relue ici), et hors T17, livrée par une
autre session (`80250b0c`) et **intégrée** (`bdf95890`). Les recouvrements avec les fiches voisines suivent la table d'ordre
de passage du registre (§3.1, §4.3).

- **Branches, v13** [V, références locales, sans nouveau `git fetch`] : 13 branches `origin/*` ne sont pas ancêtres de la
  tête `e6403753` ; `git diff --name-only HEAD...<branche>` ne relève sur aucune d'elles un chemin qui contient
  `providers`, `access/catalog`, `access.test`, `AssistantsTab`, `ProvidersPage`, `recovery-fields`, `assert-writable`,
  `connectors-portees`, `connectors-station` ou `parcours3`. La branche de la session qui construit `ap-T0p` n'est pas
  visible dans ces références : le constat vaut pour les références présentes, non pour le travail en cours de cette
  session [H : à refaire au moment A de T3].
- **Branches, v12** [V] : `git fetch --all --prune` à `25da0a15` ; 122 branches à `origin`, 16 non ancêtres de la tête ;
  `git diff --name-only HEAD...<branche>` ne relève, sur aucune d'elles, un chemin qui contient `providers`,
  `access/catalog`, `access.test`, `migrations-frozen`, `access-precisions`, `AssistantsTab`, `ProvidersPage`,
  `recovery-fields`, `assert-writable`, `connectors-portees`, `connectors-station`, `parcours3`, cette fiche,
  `M-fournisseurs`, `CORR-IDENTITE` ou `K-collaboration`. Branches de session non intégrées : CF (`4cd5738a`), UC08
  (`df8988fc`, fiche v17 en brouillon), SEC (`f151749d`) ; la branche SD (`claude/chantier-sd-documents`) n'est pas encore
  poussée. La branche de M n'a aucun commit non intégré (`f6e4ab9`). Historique des P-8 précédentes (v9 : 119 branches,
  15 non intégrées ; v10 : 122 et 17) : aucune sur les fichiers de la fiche.
- **`mc30-essai`, `mc-essai-90`** (défaut g de la relecture v8) [V] : ces branches n'existent ni localement ni à `origin`
  (`git branch -a`, `git ls-remote origin` : aucune référence `mc*`) ; `git diff HEAD...mc30-essai --stat` et
  `git diff HEAD...mc-essai-90 --stat` ne peuvent pas être exécutés ici. Constat corrigé : selon la relecture de la v8
  (forme à trois points, dans le clone de la coordination), `mc30-essai` ne touche ni `providers/index.ts` ni
  `catalog.ts`, seule `mc-essai-90` (2026-10-06) les touche ; selon le registre (l. 512-513, P-8 du 2026-10-19),
  `git cherry HEAD mc-essai-90` n'y trouve aucun commit absent de la tête. Repris, non revérifié par cette session.
- **Arbres de travail** [V, `git worktree list`] : le seul arbre de ce clone est celui de la session.

- **AC-1** — fait (registre l. 204-210) : six fonctions `UC41.*` à AP (O-16, `28479a52`), « prévu », et
  `UC41.libelle-groupe-ia` (l. 210, intégrée `bdf95890`) ; `UC41.assistants-ia` reste à M (l. 203).
- **AC-2** — fait : CH-83 « intégré (`4ff8aae0`, consigné `f77c9ecb`) — statut corrigé le 2026-10-19 (moment A) »
  (l. 805). **CH-81** (défaut a de la relecture v8 : zone `src/core/contracts/api/**`) — fait de même : « intégré
  (consigné `f77c9ecb`) — statut corrigé le 2026-10-19 (moment A) » (l. 803 ; moment A de la seconde vague, l. 494 :
  « statuts de CH-78 à CH-87 et CH-102 corrigés »).
- **AC-3** — fait : `UC36.ecritures-services` « état concilié le 2026-10-19 (moment A de `ap-T0`, AC-3) […] attribution C-3
  de `src/core/access/catalog.ts` à COORD pour `ap-T0` (trois lignes du bloc providers) » (l. 256). Pour les tranches de
  la session, `catalog.ts` est un fichier partagé de la ligne AP (l. 90), une tranche à la fois.
- **AC-5** — inscrit : « seules quatre branches `codex/*` existent au dépôt, aucune `codex/corrections-*` ; P-8 ne peut pas
  les lire » (quatrième vague, l. 684).
- **AC-6** — inscrit : « `catalog.ts`, `providers/service.ts` : aucune autre tranche dessus ; `sd-T1c`, `uc08-ACC-1b` et
  `uc08-E2-b` attendent `ap-T0` » (quatrième vague, l. 684-686 ; état de la v12, `ap-T0` étant depuis intégrée). Recouvrements
  avec les fiches voisines, relus à `e6403753` (versions du dépôt) :
  - `uc08-visibilite` v16 (v17 au dépôt : **ACC-1b** retirée par C-21) : **E2-b** touche `providers/service.ts` (`run()`,
    avant `prepare`) et `AssistantsTab.tsx` (indice), « après E2 et `ap-T0` » ; **RJ** touche `catalog.ts` (après `ap-T17` et
    `sd-T1c`) ; **RO-1** (lancée le
    2026-10-20, `partial-write.ts`, aucun fichier de cette fiche) puis **RO-2** (`access/service.ts`) refusent au compte
    partiel les écritures `providers.*` et `assistantProposals.*` (classe `assistant`), sauf l'extraction (Q-RO-IA) ;
  - `sync-documents` v13 : **T1c** touche `catalog.ts` et `tests/unit/access.test.ts` ; **T0n** et T1c portent les
    inventaires de R-INV (§2.1 point 10) ;
  - `connecteurs-familles` v12 : `ProvidersPage.tsx` dans l'ordre « CF0 → CF-V → CF-S → CF-D → CF-X ; partagé avec la
    fiche `assistants-projet-admin` (T4, T7, T15 ; son point AC-13) : une tranche à la fois » (§3.4, l. 3085) ; v13 :
    `cf-CF-V` n'y touche plus (registre l. 574) ; CF0 intégrée ; `catalog.ts` ; entrées de `migrations-frozen.test.ts` « de l'intégrateur ».
- **AC-7, AC-8** — faits : `acces-resume-projet` « intégré le 2026-10-17 (`3c425fce`, clôture inscrite le 2026-10-19,
  AC-7) » (l. 415) ; `sync-fichiers-hors-portee` « intégré le 2026-10-17 (`778db792`, clôture inscrite le 2026-10-19,
  AC-8) » (l. 391). T6, T14 et T15 n'attendent plus AC-8.
- **AC-9** : `fuites-historique-listes` est **intégré** (`e7c7ed4d`) ; `providers.runs` y est filtré
  (`access/service.ts:1039-1047`). Cette fiche ne touche pas `access/service.ts` et ne s'appuie jamais sur
  `filterResult` (D9) : `askRuns` ne rend ni identifiant de proposition ni avertissement libre ; `answers` et
  `askDrafts` ne rendent que le contenu du compte, relu contre ses droits (§2.5, §2.6). Aucune entrée de filtre n'est
  donc ajoutée ; T1, T6, T9 et T14 portent un essai qui échoue si l'une de ces méthodes rend un identifiant, un titre ou
  une référence d'un objet que le compte appelant ne lit pas. T18 garde son essai unitaire sur la **sortie brute**.
- **AC-10** : D-UC08-5 [D] : pas de droits par champ ; le contrôle par champ vient du seul réglage d'espace de D3.
- **AC-11** : le dossier de récupération (D-SD-9) est conçu par `sync-documents` (§2.8, tranche **T1c** : table
  `sync_recovery_items`, liste des champs saisis `sync/recovery-fields.ts`, essai d'inventaire rouge si une méthode
  captée n'est pas classée). Depuis D-AP-1/D-AP-2 = C, cette fiche n'emploie **jamais** `recoverableStation` (tranche
  T1d) ni la sorte `station-row`. Elle touche `recovery-fields.ts` **seulement** si T1c est intégrée avant T14 ou T15
  (règle R-INV, §2.1 point 10) ; sinon T1c classe ses méthodes. File du registre : `sd-T1c` → `ap-T15` → `ap-T14`
  (l. 575) : T15 et T14 classent donc leurs méthodes.
- **AC-12** : `tests/unit/access.test.ts` (plafond, l. 108) est partagé avec les autres fiches (dont `sync-documents`
  T1c). Chaque tranche relève le plafond à la valeur courante **plus ses propres ajouts** et motive la hausse.
- **AC-13** : `ProvidersPage.tsx` : file du registre (l. 574), v13 : `ap-T4` → `ap-T7` → `cf-CF-S` → `cf-CF-D` → `cf-CF-X` →
  `ap-T15` (`cf-CF-V` retirée) ; CF0 intégrée ; T4, T7 et T15 de cette fiche entre les tranches CF, une à la fois, registre
  de la coordination relu avant chacune. T4, T7 et T15
  mettent leur écran dans des fichiers nouveaux et n'ajoutent dans `ProvidersPage.tsx` que leur point de montage [P].
- **AC-14** : CF-IA (`connecteurs-familles`, dans la sortie par Q-CF-C (a)) ajoute une tâche et un genre à `ask.ts` et
  `consent.ts` et emploie le stockage des réponses de **T6** ; elle s'intègre après T0, T3, T4 et T6, sans second
  stockage. Demande O-10 (transmise, registre l. 686).
- **AC-15** : la règle RO-1 de `uc08-visibilite` v16 (lancée le 2026-10-20, registre l. 538-545 ; branchée par RO-2, en
  file) refuse au compte de portée `partial` les écritures dont la méthode commence par `providers.` ou
  `assistantProposals.` (classe `assistant`, règle 8 : « Lecture seule : votre compte ne lit qu'une partie de ce projet
  ; seule l'extraction des actions de la transcription de votre réunion vous est permise auprès de l'assistant. »), sauf
  l'envoi imbriqué dans `recordings.extractActions` (règle 5) et `recordingShares.publishProposals` (règle 6) [V :
  lecture de RO-1]. Cette fiche refuse déjà ce compte (§2.2.1 points 1 et 1 bis) : les refus convergent, seul le message
  diffère ; une lecture (`askPreview`) passe RO-1 (règle 1) mais reste refusée ici. Q-PART (a) [D] : un compte qui lit
  le projet sans lire tous ses types n'est pas partiel ; RO-a ne le vise pas. **v13 (C-22)** [V, `uc08-visibilite.md`
  §4.3 ; l. 708-709] : le refus est **limité aux demandes sur un projet** (`providers.ask` et `askPreview` avec un projet) ;
  sur l'espace (assistant Administration), les méthodes restent hors du prédicat (Q-AP-ADM), et O-17 est reprise dans
  `uc08-RO-2`.
- **AC-16** : l'inventaire des appels `assertWritable` de `sync-documents` (tranche T0n, R-ECR-7a : essai
  `tests/integration/assert-writable-inventory{,.test}.ts`, 48 relevés, rouge sur tout relevé non classé ; motifs
  `assertWritable(` et `\b(project|fresh|current)\.status\b`) compte déjà `providers/service.ts:664` (l. 774 à la tête,
  depuis `ap-T0`) en `exception` (tables propres au poste). Un nouveau relevé de cette fiche (`ask-service.ts` en T9, `publish.ts` en T14 s'il en a
  un) est classé par la **seconde** des deux tranches intégrées (règle R-INV, §2.1 point 10).
- **AC-17 — chevauchement avec le chantier M : levé par la coordination** [V] (O-11, `28479a52` ; contrôle automatique :
  O-19, levée le 2026-10-20, CH-104). Encart de la fiche M (`M-fournisseurs.md:154-161`) : les zones `providers` « passent à la session de
  domaine **AP** […], **sauf** le moteur local de transcription (`src/backend/modules/providers/localEngine.ts`,
  `src/core/providers/localStt.ts`, `src/core/providers/transcription.ts`, chemin `providers.transcribe`) et la trousse
  R-34, qui restent à M ». Ligne AP du registre réécrite (l. 90) ; en-tête du contrat réécrit
  (`src/core/contracts/api/providers.ts:1-4`). **O-19 (levée)** [V, registre l. 599-611] : la fiche M est réduite au moteur
  local de transcription et garde en conditionnel le chemin `providers.transcribe` de `service.ts` et d'`index.ts` ;
  `TECH.transport-http` (l. 223) et `TECH.etats-integration` (l. 224) sont à AP ; `UC31.transcription` (l. 184) et
  `UC31.moteur-local` (l. 266) sont réécrites et restent à M. Annonce P-6 (rappel) : la session ne modifie jamais
  `localEngine.ts`, `localStt.ts`, `transcription.ts`, ni le chemin `providers.transcribe` de `service.ts` ; une tranche
  de M sur `service.ts` demande son rang à son moment A (registre l. 572).
- **AC-18 — `uc08-E2-b`, levé** [V] (O-13, O-21) : table d'ordre de passage du registre (l. 572) : « `src/backend/modules/
  providers/service.ts` (`run()`), `src/renderer/features/providers/AssistantsTab.tsx` | `uc08-E2-b` → `ap-T3` →
  `ap-T4` → `ap-T5` (O-13 : E2-b construite par UC08, d'abord) », `ap-T0p` étant sortie de la file par O-21. Une tranche
  ne commence qu'après l'intégration de la précédente, marquée « intégré » avec l'empreinte du commit d'intégration
  (l. 559-567, O-20). À `e6403753`, `uc08-E2-b` n'est pas marquée « intégré » au registre (« en file », l. 697).
- **AC-19 — fichiers hors zone, levé** [V] (O-12, O-14, O-15) : contrats `providers.ts`, `assistantProposals.ts`,
  `assistantSettings.ts` et leur ligne d'`index.ts` sont des fichiers partagés de la zone AP, journal par la coordination
  (ligne AP, l. 90) ; C-3 à AP pour `tests/qualite/parcours3-reunion-assistee.spec.ts` (tranche T4, même ligne) ;
  `connectors-portees`, `connectors-station`, `recovery-fields.ts` et `assert-writable-inventory.ts` ont leur file dans
  la table (l. 575-577) ; chemin d'`access-precisions-m.test.ts` corrigé (`tests/integration/`, l. 693).
- **AC-20 — fonctions `UC41.*`, levé** [V] (O-16, option (a)) : les six lignes sont à « AP | `claude/chantier-ap-assistants`
  | prévu » (registre l. 204-209) ; le libellé du groupe de droits (T17) est, depuis le 2026-10-20, détaché de
  `UC41.accord-par-assistant` (l. 206) dans `UC41.libelle-groupe-ia` (l. 210, AP, « intégré » `bdf95890`).
- **AC-21 — contrôle automatique** [V ; lecture seule sur le dépôt, mesures d'activation sur une copie jetable] :
  - **v9 à v11** : v9 et v10, code 0 avec la note « AP : aucune section » (vérification incomplète) ; zone entière
    activée en v10, code 1 (7 régressions de CH-57 et CH-58) ; v11, section active réduite à la fiche, `catalog.ts` et
    `access.test.ts` : code 0, 131 « à examiner ».
  - **v12, zone entière activée** (copie, fiche de la session et fiche M de la tête) : `check-overlaps --statique`, code 1,
    « chevauchement à résoudre » : 0 bloquant nouveau, **7 bloquants déjà connus**. Ce sont des régressions de CH-58 sur
    `src/core/providers/**`, les essais `providers-*` unitaires, d'intégration et e2e, et `connectors-portees` et
    `connectors-station` contre `tests/integration/connectors*.test.ts` de M ; et une régression de CH-57 sur
    `src/backend/modules/providers/**`. S'y ajoutent 132 « à examiner » et 1 information.
  - **v12, fiche M simulée** (copie seulement, pour préparer O-19) : puces de M réduites aux trois fichiers du moteur
    local, avec « seulement » → code 1, 8 bloquants. Trois sont des attributions conditionnelles M–AP couvertes par
    CH-58 ; cinq sont des `FICHIER_HORS_ATTRIBUTION` des lignes UC31.transcription, TECH.transport-http et
    TECH.etats-integration (registre à la v12 : l. 184, 221, 222 ; l. 184, 223, 224 à `e6403753`), dont les fichiers ne sont
    plus à M. Puces de M retirées → code 1, 7 bloquants : les mêmes cinq, et UC31.moteur-local (l. 264 ; l. 266 à `e6403753`) sur `src/core/providers/**` et
    `src/backend/modules/providers/**`. La fiche M seule ne suffit donc pas (O-19).
  - **v12.1, état cible complet d'O-19** (copie jetable à `f91f6b7c`, défaut 1 de la relecture de la v12) : recette au
    §6, O-19. Résultats :
    - variante « accepté » : `npm run lint:overlaps` → code 0, « aucun chevauchement trouvé » ; 0 bloquant, 134
      « à examiner », 9 informations. Parmi elles, sous l'entrée simulée (numérotée autrement dans la simulation, CH-104 au registre) : 3
      `ATTRIBUTION_DOUBLE` M–AP sur les fichiers du moteur local, et 5 `FICHIER_HORS_ATTRIBUTION` des lignes l. 184, 221 et
      222 de la v12 ;
    - variante « `codes` sur CH-58 » : code 0 ; 139 « à examiner » (les 5 `FICHIER_HORS_ATTRIBUTION` y restent), 4
      informations.
  - **v13, `e6403753`** : `npm run lint:overlaps` sur l'arbre de travail, code 0, 0 bloquant, 130 « à examiner », 7 informations
    (§11, « Contrôle automatique de la v13 ») ; zone complète active, sans simulation.
  - **v12, section active telle qu'écrite** (zone moins les quatre puces) : `npm run lint:overlaps` → code 0, « aucun
    chevauchement trouvé » (détail au §11).
  - **v12, `check-overlaps --chantier AP --base origin/claude/cool-curie-c6snmd`** : sur le dépôt, la commande lit la
    fiche **poussée** (v11, `25da0a15`) et non l'arbre de travail (`check-overlaps.mjs:249-264`). Résultat : code 2,
    « vérification incomplète », 0 bloquant, 5 « à examiner », 3 informations (`MODIF_CONCURRENTE` sur `DECISIONS.md` avec
    CF, UC08 et SEC), 8 vérifications non exécutées : les 7 branches `codex/*` de l'AC-5 et la branche SD, pas encore
    poussée. Sur la copie, fiche v12 validée sur la branche AP : code 2, 0 bloquant, 10 « à examiner » (les 5 du dépôt
    et les 5 de l'AC-23), 4 informations (les 3 du dépôt et le partage conditionnel K–AP), les mêmes 8 vérifications non
    exécutées.
- **AC-22 — partage avec IDENTITE et K, levé** [V] (O-18) : « partage du 2026-10-20 : `src/core/access/catalog.ts` est
  partagé, une tranche à la fois, avec les sessions de domaine (AP, SD, UC08, CF) selon la table » (`CORR-IDENTITE.md:12`) ;
  « `tests/unit/access.test.ts` (plafond) suit l'ordre de `catalog.ts` de la table » (`K-collaboration.md:242`). Le
  contrôle classe ces recouvrements « à examiner » (puces conditionnelles) ; aucune entrée « résolu » ne les couvre.
- **AC-23 (nouveau) — constats « à examiner » de la section active de la v12** [V, sortie du contrôle sur la copie] :
  - M–AP sur `src/core/contracts/api/providers.ts` et `src/renderer/features/providers/**` : puces de la fiche M non
    réécrites (O-19 ; levée, v13) ; transfert inscrit à l'encart et au registre (AC-17) ;
  - Q–AP sur `tests/qualite/parcours3-reunion-assistee.spec.ts` : C-3 à AP pour T4 (ligne AP, l. 90) ;
  - K–AP sur `src/backend/modules/sync/recovery-fields.ts` (et l'information « attribution conditionnelle partagée ») :
    module de synchronisation construit par SD (`K-collaboration.md:242`) ; file `sd-T1c` → `ap-T15` → `ap-T14`
    (registre l. 575) ;
  - `FICHIER_ATTRIBUE_AILLEURS` TECH.contrat-k14-c5 (registre l. 288) : responsabilité de la coordination sur
    `src/core/contracts/api/index.ts`. La puce de la session est conditionnelle : une ligne par contrat nouveau (T14,
    T15), journal par la coordination ;
  - inchangés depuis la v11 : IDENTITE et K (AC-22) ; `UC_PARTAGE` UC-41 (fiches de M, Q, S et AP).
- **AC-24 — quatre puces gardées inactives en v12 et v12.1, actives depuis `c08a1ac9`** [V] (AC-21) :
  `src/core/providers/**`, `src/backend/modules/providers/**`, essais `providers-*`, essais `connectors-portees` et
  `connectors-station`. Le contrôle bloquait tant que M les nommait (fiche et lignes de fonctions) et que CH-57 et CH-58 les
  couvraient. **O-19 est levée** (CH-104, placée avant CH-57) et les puces sont dans la section « Fichiers attribués » ; la
  règle d'attente du §3 tombe. Les chemins du moteur local de transcription restent à M.

# E. Conception gelée des tranches classées « après la v1 » (texte de la v13)

Classement de la v14 (REV-IA-4) : T9, T10, T11, T12, T14 et T18 sont après la v1 ; Q-RO-IA est reportée par REV-DR-9.
Les textes ci-dessous sont ceux de la v13, gardés pour la reprise après la v1 ; ils ne sont pas relus à `9969e0f5`.

## E.1 Point 1 bis de l'ancien §2.2.1 (Q-RO-IA, reportée)

   **Point 1 bis — compte de portée partielle et Q-RO-IA** [D] (`DECISIONS.md:175`) : « (a) : un rédacteur de réunion à
   portée partielle peut faire extraire par l'assistant les actions de la transcription de sa réunion et publier ces
   propositions selon ses rôles ; il ne peut pas les accepter (Q-RO) ; toute autre demande à l'assistant lui est
   refusée. »
   - **Ce qui est gardé existe déjà** [V] : l'extraction est `recordings.extractActions`
     (`recordings/service.ts:1342-1354`), qui appelle `providers.preview` et `providers.run` avec l'assistant
     `meeting-actions` ; la publication est `recordingShares.publishProposals` (`recordings/shares.ts:859-916`). Cette
     fiche ne crée, ne remplace ni ne modifie aucune de ces méthodes.
   - **Qui fait quoi** [C] : la règle de lecture seule et ses exceptions (refus de `providers.run` appelé directement,
     passage de l'envoi imbriqué dans l'extraction et de la publication de l'extraction de sa réunion, refus de
     l'acceptation) appartiennent à `uc08-visibilite` (RO-1 : `src/core/access/partial-write.ts`, lancée le 2026-10-20 ;
     RO-2 : branchement dans `access/service.ts`, en file) ; cette fiche n'y ajoute rien et n'importe pas
     `partial-write.ts`. Cette fiche tient, dans ses propres services, le refus des demandes **qu'elle crée**
     (`askPreview` et `ask` du Projet, `askPropose`, `assistantProposals.publish`) par le point 1, avant tout réseau et
     toute écriture, avec ses essais (T1, T9, T14) ; et elle garantit que ses changements du chemin d'envoi (T3) ne
     retirent pas l'extraction au rédacteur partiel (essai de non-régression de T3). Le prédicat de RO-2
     n'est jamais essayé ici.
   - **Assistant Administration** [D] Q-AP-ADM (`DECISIONS.md:216`) : « Autoriser » — option retenue : « Le refus ne
     vise que les demandes sur le projet. Camille garde l'assistant Administration si ses rôles le lui permettent,
     puisqu'il ne lit aucune donnée du projet Voirie. » Sa demande vise l'espace (`providers.ask` sans `projectId` :
     cible d'espace, `core/access/targets.ts:141-142`) ; son contexte ne lit que les méthodes publiées (§2.3) : un
     compte de portée `partial` sur un projet garde l'assistant Administration si ses rôles le permettent ; aucune
     donnée de projet n'est envoyée ni rendue (liste blanche des champs, §2.3). Essai à deux faces dans T2. RO-2 de
     `uc08-visibilite` ne le refuse pas non plus (« cible d'espace : hors prédicat », `uc08-visibilite.md:1162-1164`).

## E.2 Point 4 de l'ancien §2.2.1 (sources de modules, T18)

4. **Sources de modules : liste blanche par module, bornée par D3.** Un module n'est lu que si la source est cochée par
   l'administrateur **et** accordée au compte (`access.myPermissions` : `granted`, pas `partial`), **et** chaque ligne est
   croisée avec la lecture de son type. Champs envoyés, et seulement ceux-là :
   - **budget** (`BudgetLine`, `contracts/api/finance.ts:83-102`) : offerte **seulement avec** la classe « montants ».
     Champs : `ref`, `title`, `typeKey`, `stateLabel`, `planned`, `committed`, `actual`, `budgetCategory`,
     `budgetCategoryLabel`, `overruns`. Agrégats seulement si **tous** les types de budget sont lisibles ;
   - **réunions** (`MeetingSummary`, `meetings.ts:188-197`) : `item.ref`, `item.title`, `meetingTypeLabel`, `date`,
     `category` ; une réunion n'est envoyée que si son type est lisible [H : apport sur `items.list` à vérifier au début
     de T18 ; sinon la source est retirée] ;
   - **phases** : `phases[]` (clé, libellé, statut, dates), `current`, `milestoneLabel` ; jamais `checks`,
     `decisions`, `roles`.
   Les champs de classes sont classés par le **type de champ** de la méthode [H : à vérifier au début de T15 ; sinon,
   liste par classe dans `contexts/classes.ts`].

## E.3 Ancien §2.6

### 2.6 Mode équipe des propositions (D5 (a) = A, D-AP-2 = C, tranche T14)

[D] D5 : « (a) A et (b) A : en équipe, propositions en brouillon puis « Publier dans l'équipe » ; les copies partielles
reçues ne sont jamais envoyées. » [D] D-AP-2 : citée au §1.1 (C).

- **[V] Constat** : `providers.*` n'est jamais capté (`index.ts:29`) ; `sourceKind: 'ai'` est un paramètre libre : la
  conception ne s'appuie jamais dessus.
- **Conception, sur le modèle d'EC-54** :
  1. **En équipe**, `providers.askPropose` ne crée aucune proposition. Il range des **brouillons** dans
     `provider_ask_drafts` (migration `providers.000N_ask_drafts`), **sans clé étrangère** ni colonne `project_id` :
     `id`, `run_id`, **`scope_project_id`**, `account_id`, `drafts` (JSON : identifiant de proposition imposé, type
     cible, champs proposés ; **jamais la justification**), `drafts_sha256`, `state` (`to_publish`, `published`,
     `discarded`), `published_op_id`, `created_at`.
  2. **Relecture des brouillons** : `providers.askDrafts({ projectId })` rend les seuls brouillons du compte choisi,
     non abandonnés, avec l'état de leur dernière publication lu par `sync.operationState` et affiché ainsi :
     `pending` « Publication en attente d'envoi » ; `applied` « Publiée » ; `refused` « Publication refusée par le
     point » et son motif ; `local` « Publication non envoyée depuis ce poste » ; `interrupted` « Publication
     interrompue » ; `unknown` « État de la publication inconnu sur ce poste ». **Droits relus à chaque lecture**
     (`projects.get`, lectures notées par `checkAccess`) ; refus, ou projet absent du poste → brouillon masqué.
     `providers.discardAskDraft({ id })` : auteur seul, `NOT_FOUND` pour les autres. Aucune entrée de `filterResult`.
  3. **Méthode captée nouvelle** `assistantProposals.publish({ draftsId, projectId, proposals: [{ proposalId,
     targetTypeKey, payload }] })`, hors de `providers.*` [V].
  4. **Repris d'EC-54** [V] : `requireTeam` ; proposition déjà présente sautée, à l'origine comme au rejeu
     (`shares.ts:902`) ; enveloppe `diverged` au rejeu reçu. En mode individuel, `askPropose` crée les propositions
     directement (T9).
  5. **À l'origine** (jamais au rejeu) :
     - règle R-TIT (§2.1 point 11) : titulaire confirmé connu et différent du compte choisi → `FORBIDDEN` ;
     - **lecture du projet entier** (§2.2.1 point 1, Q-RO-IA) : `projects.get` relu pour le compte choisi ; sinon
       `FORBIDDEN` « L'assistant Projet demande la lecture du projet entier. », rien d'écrit, aucune opération ;
     - brouillon relu ; même compte ; même projet ; identifiants **et contenus** égaux (empreinte), sinon
       `CONFLICT drafts_mismatch` ;
     - **états admis** : `to_publish` ; `published` dont la dernière opération (`sync.operationState`) est `refused`,
       `local` ou `interrupted`. Motif : aucune de ces opérations ne repartira seule vers le point ; `refused`,
       `interrupted` et les états `local` `old-node`, `not-registered`, `out-of-scope` ou `too-large` n'y ont pas
       d'effet. **Exception** [V] : `local` / `in-point-state` (`sync/service.ts:1975` ; `journal.ts:80` : « déjà dans
       l'état initial du point (inscription concordante) : rien à renvoyer ») est une écriture faite sur le poste avant
       son inscription, **déjà présente dans l'état initial du point** : ses propositions y sont (même lecture que
       `sync-documents` v13, sorte `operation` du dossier : « état `local` pour toute raison sauf `in-point-state` »).
       `sync.operationState` ne rend pas le motif d'un état `local` (`contracts/api/sync.ts:97-104`) : ces opérations
       sont **admises** comme les autres ; la republication ne crée aucun doublon parce que chaque proposition déjà
       présente est sautée, sur le poste (contrôle ci-dessous) comme au rejeu au point et sur les autres postes (point
       4, `recordings/shares.ts:902`). Sinon (`open`, `pending`, `applied`, `unknown`) : `CONFLICT already_published` ;
     - **contrôle des propositions locales**, pour chaque proposition du brouillon : **absente** du poste → créée ;
       **présente, en attente et de charge utile identique** (effet local gardé d'une publication refusée) → sautée
       (point 4) ; **présente autrement** (acceptée, refusée ou modifiée, sur ce poste ou ailleurs : par exemple
       présente et acceptée dans la copie servie au retour du projet) → refus `CONFLICT drafts_diverged`, message neutre
       (défaut 8 de la relecture de la v9) : « Une proposition de ce brouillon existe déjà et n'est plus en attente : la
       publication ne la recrée pas. Ouvrez l'onglet Propositions du projet pour voir ce qu'elle est devenue avant de
       relancer une demande ; abandonnez ce brouillon si ses propositions y figurent déjà. » Le poste ne sait ni où ni
       quand la proposition a été traitée, ni si la publication a été appliquée au point ; une demande relancée crée des
       propositions sous de nouveaux identifiants, d'où le conseil de vérifier d'abord (aucun renvoi au réalignement).
  6. **Au rejeu** : aucune table du poste lue ni écrite.
  7. **Création** dans `runServiceOperation({ kind: 'assistant', label })` : source lisible gardée,
     `sourceKind: 'ai'`, `sourceId: null`, `sourceExcerpt` : **mention fixe** (D8). Une seule transaction ; une
     proposition refusée refuse toute la publication. **La justification n'entre dans aucun paramètre de l'opération
     captée** (`sync_ops.params`).
  8. **Refus du point, perte de l'accès, retour du projet** (D-AP-2 = C) :
     - *écriture refusée, projet lisible* : opération « refusée par le point (conservée ici, non synchronisée) » [V]
       (`journal.ts:59`) ; « Publier de nouveau » selon le point 5 ; le brouillon reste jusqu'à l'abandon ;
     - *entrée `operation` du dossier de récupération* (T1c de `sync-documents`) : pour `assistantProposals.publish`,
       `{ fields: [], counts: ['proposals'] }` (libellé, date, motif, nombre de propositions ; jamais leurs champs) ;
       classement par la règle R-INV ;
     - *projet qui quitte le poste* : `scope_project_id` hors de l'étape 6, aucune clé étrangère : brouillons de tous
       les comptes reportés, masqués, effaçables, dans les trois cas du §2.5 (titulaire qui perd l'accès, autre compte,
       changement de titulaire). Une publication `pending` au moment de la perte devient `local` / `out-of-scope`
       (`realign.ts:857-862`) ; ses propositions locales ne sont pas réappliquées ; une publication `refused` le reste ;
     - *retour du projet* : brouillons de nouveau lisibles pour leur auteur qui relit le projet ; **publiables** selon le
       point 5 : `to_publish`, `published`/`refused` et `published`/`local` sont admis ; les propositions absentes sont
       recréées sous leur identifiant ; si l'opération perdue avait en fait été appliquée au point sans accusé, ses
       propositions sont dans la copie servie, identiques et en attente : sautées, aucune en double ;
     - *changement de titulaire* : les publications `pending` de l'ancien nœud passent à `local` / `old-node`
       (`sync/service.ts:1972`) ; leur auteur, s'il n'est plus titulaire, ne peut plus publier (R-TIT) ; redevenu
       titulaire, il republie (état `local` admis). Un renvoi explicite de l'ancienne opération
       (`sync.syncNow({ resend })`) en plus d'une republication ne crée aucun doublon (saut du point 4) ;
     - *poste qui publiait avant son inscription* : la publication est `local` / `not-registered` ; à une inscription
       d'origine concordante, elle devient `local` / `in-point-state` (`sync/service.ts:1975`) : ses propositions sont dans
       l'état initial du point ; une republication est admise (point 5) et ne crée aucune proposition en double.
  9. **Poste plus ancien** [V] : échec reçu `UNSUPPORTED` « Opération inconnue : assistantProposals.publish. »
     (`api/dispatcher.ts:183-187`), inscrit `failed` et jamais repris (`sync/service.ts:2944-2975`).
  10. **Point plus ancien** [H] : opération refusée et conservée ; essai prévu.
  11. **Précision d'accès** : écriture, projet ; ligne de catalogue ajoutée par T14.
- **Avant T14**, en équipe, `askPropose` refuse (« En espace d'équipe, les propositions de cet assistant ne sont pas
  encore disponibles ; les questions le sont. »).
- **Variantes écartées** [C] : `proposals.create` depuis l'écran ; rendre captées des méthodes `providers.*` ;
  élargir `recordingShares.publishProposals` ; laisser une publication d'un compte non titulaire attendre son jeton
  (R-TIT).

## E.4 Tranches

### T9 — Propositions de création de l'assistant Projet

- **Décisions** : D1 = B, D8 = A, Q-RO-IA (a) [D]. **Dépend de** : T1, T5, T6 ; `catalog.ts` après `ap-T6` (l. 571) ; inventaire après `cf-CF8` (l. 576).
- **Fichiers** : `src/core/contracts/api/providers.ts` (`askPropose`) ; `providers/index.ts` ; `answer.ts` ;
  `ask-service.ts` (propositions dans `runServiceOperation({ kind: 'assistant', label })` ; `assertWritable` du projet à
  l'appel, comme `providers/service.ts:774`) ; `catalog.ts` (`askPropose` : écriture, projet) ;
  `ProjectAssistantPanel.tsx` ; `tests/integration/providers-project-propose.test.ts` ;
  `tests/e2e/providers-assistant-projet.spec.ts` ; `tests/integration/assert-writable-inventory.ts` (relevé de
  `askPropose`, `exception`, R-INV b : `sd-T0n` passe avant dans la file du registre, l. 557 ; zone SD).
  Journal des contrats : ligne proposée au §11 ; écrite par la coordination.
- **Règles** : seuls les types cochés comme cibles ; champs validés par le noyau ; `sourceExcerpt` = mention fixe
  « Assistant « Projet — questions et point » (fournisseur, modèle) — justification gardée sur le poste de l'auteur de la
  demande » ; justification dans `provider_answers.justifications` ; en équipe, refus clair avant T14.
- **Essais** : aucun objet créé avant `proposals.accept` ; objet créé après ; refus de droits par proposition ;
  `sourceLabel` présent ; recherche brute : justification absente de `proposals` et d'`events`, présente dans
  `provider_answers.justifications` ; après réouverture, l'auteur la retrouve, un second compte ne la voit nulle part ;
  `askRuns` d'un second compte sans identifiant de proposition (AC-9) ; projet clos → `askPropose` refusé ; compte de
  portée `partial`, rédacteur de sa réunion (Q-RO-IA) : `askPropose` refusé au service (message du §2.2.1 point 1) et par
  le dispatcher, aucune proposition, aucune requête ; **ligne de catalogue** : `providers.askPropose` de statut `precise`,
  nature `write`, cible `project` (l'essai échoue sinon), refusée à l'Observateur sans requête ; si T0n est intégrée,
  l'inventaire reste vert ; e2e : proposition validée retrouvée sous le même identifiant, relance.
- **Terminé** : critère écran. **Taille** : 2 points.

### T10 — Modifications et changements d'état proposés — REPORTÉE

[D] D1 : « les modifications viendront ensuite ». Non planifiée. Description conservée : références présentes dans le
contexte, `baseRev` couvert par l'empreinte, transitions existantes ; 2 points (+1 sur T14 pour l'identifiant imposé,
`core/proposals.ts:60-70, 208`). **[O] O-6** (non bloquant).

### T11 — Proposition de brouillon de méthode dans le Studio

- **Décisions** : D2 (B) [D]. **Dépend de** : T2, T3, T4, T7.
- **Fichiers** : `src/core/contracts/api/providers.ts` (tâche `admin.methodDraft`, `MethodChangeProposal`) ; `ask.ts`,
  `consent.ts` (genre `method.draft-element`) ; `method-proposal.ts` ; `contexts/admin.ts`, `contexts/index.ts` ;
  `StudioAssistantInsert.tsx` ; `features/providers/index.tsx` (`studioInserts`) ; `providers-method-proposal.test.ts` ;
  `providers-method-draft.test.ts` ; `providers-consent-assistants.test.ts` ;
  `tests/e2e/providers-assistant-administration.spec.ts`. Journal des contrats : ligne proposée au §11 ; écrite par la
  coordination.
- **Essais** : élément invalide refusé avec ses problèmes ; élément valide fusionné ; aucune autre partie modifiée ;
  différences exactes ; accord donné avant T11 : `admin.methodDraft` refusé sans requête, `admin.question` accepté ;
  après renouvellement : accepté ; e2e : « Renouveler l'accord », « Appliquer au brouillon », rien d'enregistré
  (`methods.get`), enregistrement et publication par la personne, relance.
- **Terminé** : critère écran. **Taille** : 3 points.

### T12 — Aide à partir du guide

- **Décisions** : D2 (E) [D]. **Dépend de** : T2, T7, T11.
- **Fichiers** : `guide-context.ts` ; `contexts/admin.ts`, `index.ts` ; `src/core/contracts/api/providers.ts`
  (`admin.guide`) ; `ask.ts`, `consent.ts` (genre `guide.sections`) ; `AdminAssistantPanel.tsx` ;
  `providers-admin-guide.test.ts` ; `providers-consent-assistants.test.ts` ;
  `tests/e2e/providers-assistant-administration.spec.ts`. Journal des contrats : ligne proposée au §11 ; écrite par la
  coordination.
- **[H]** Le guide doit être lisible côté serveur (aujourd'hui seul `etats.md` est importé, côté écran, par `?raw`,
  `HelpPage.tsx:10`) : à vérifier en premier ; s'il faut toucher `docs/guide/**` ou le paquetage (hors zone), moment B.
- **Essais** : sections choisies seules dans le corps reçu ; accord donné avant T12 : `admin.guide` refusé sans
  requête, accepté après renouvellement.
- **Terminé** : critère serveur, puis e2e. **Taille** : 2 points.

### T14 — Mode équipe des propositions de l'assistant Projet (D5 (a) A, D8 A, D-AP-2 C)

- **Décisions** : D5 (a) = A, D8 = A, D-AP-2 = C [D]. Aucune ouverte. Choix [C] : R-TIT (§2.1 point 11), états admis
  et contrôle des propositions locales (§2.6 point 5).
- **Dépend de** : T9 ; T5 ; T15 (ordre des contrats et des migrations) ; passe de `catalog.ts` et d'`access.test.ts` ;
  ordre de `recovery-fields.ts` et `assert-writable-inventory.ts` avec `sync-documents` (R-INV ; files du registre
  l. 575-576 : T14 après `ap-T15` et `ap-T9`) ; AC-8 fait.
- **Fichiers** : `src/core/contracts/api/assistantProposals.ts` (nouveau), `contracts/api/index.ts`, `providers.ts`
  (`askDrafts`, `discardAskDraft`) ; `publish.ts` ; `providers/index.ts` (gestionnaires, `diverged`,
  `provider_ask_drafts` en `stationTables`) ; `migrations.ts` (empreinte au §11) ; `ask-service.ts` ; `catalog.ts` ;
  `tests/unit/access.test.ts` (plafond +2) ; `ProjectAssistantPanel.tsx` (« Publier dans l'équipe », « Publier de
  nouveau », « Abandonner », états du §2.6 point 2) ; `connectors-portees.test.ts`, `connectors-station.test.ts` (zone CF) ;
  `tests/unit/providers-assistant-proposals-declaration.test.ts` ; `providers-ask-equipe.test.ts` ;
  `providers-publish-titulaire.test.ts` ; `tests/e2e/providers-assistant-projet-equipe.spec.ts` ; **si T1c est déjà
  intégrée** : `recovery-fields.ts` (classement d'`assistantProposals.publish` ; et, T15 étant intégrée avant,
  `providers.askDrafts` et `providers.discardAskDraft` en `'no-replicated-effect'`, R-INV a) et
  `providers-publish-recuperation.test.ts` ;
  **si T0n est déjà intégrée** : `assert-writable-inventory.ts` (relevé de `publish.ts` s'il en a un). Journal des
  contrats : ligne proposée au §11 ; écrite par la coordination.
- **Essais** (deux postes et un point ; Alix titulaire du jeton du premier poste, Basile non titulaire) :
  - brouillons jamais au point ; publication d'Alix retrouvée sur l'autre poste avec `sourceLabel` et `sourceKind: 'ai'`
    ; rejeu sans table du poste ;
  - justification absente de `sync_ops.params`, du point, d'`events` et de l'autre poste ; présente seulement dans
    `provider_answers.justifications` de l'auteur ;
  - relance entre la demande et la publication : Alix retrouve ses brouillons ; Basile ne voit rien ;
    `discardAskDraft` par Basile → `NOT_FOUND` ; `askDrafts` de Basile sans donnée des brouillons d'Alix (AC-9) ;
  - sans compte choisi : `askDrafts` et `discardAskDraft` refusés (au service, message exact) ; perte de `projects.get`
    ou d'un type lu → brouillons masqués, relus quand le droit revient ;
  - **R-TIT** : Basile, non titulaire, publie son brouillon → `FORBIDDEN` avec le message exact ; aucune ligne
    `sync_ops`, aucune proposition créée sur le poste, brouillon toujours `to_publish` ; rien sur l'autre poste après
    synchronisation (l'essai échoue si la publication est écrite) ; même brouillon après que Basile a posé son jeton et
    réinscrit le poste → publié, retrouvé sur l'autre poste ; poste non inscrit (titulaire `null`) : publication admise,
    opération `local` / `not-registered` ;
  - **titulaire lu par `sync.node`** (défaut f de la relecture v8) : `sync_state.token_account` réécrit au nom de Basile
    (comme après la restauration d'une archive) alors que le coffre garde l'inscription d'Alix → Basile toujours refusé,
    Alix admise (l'essai échoue si la règle lit `token_account`) ;
  - **publication avant l'inscription** (défaut e) : poste d'équipe non inscrit, Alix publie (`local` / `not-registered`) ;
    inscription d'origine concordante → `local` / `in-point-state` (`sync/service.ts:1975`) ; propositions dans l'état
    initial du point et sur l'autre poste après synchronisation ; `askDrafts` montre « Publication non envoyée depuis ce
    poste » ; « Publier de nouveau » admise ; chaque proposition une seule fois au point et sur l'autre poste (l'essai
    échoue si la republication est refusée ou crée un doublon) ;
  - **compte de portée `partial`** (Q-RO-IA) : `assistantProposals.publish` refusé à l'origine (message du §2.2.1
    point 1), aucune ligne `sync_ops`, aucune proposition ;
  - mode individuel : `publish` refusé (`requireTeam`) ; contenu modifié → `CONFLICT drafts_mismatch` ; publication
    `pending` → `CONFLICT already_published` ; publication `applied` → `CONFLICT already_published` ; rejeu après panne :
    proposition sautée ; refus sur le poste qui reçoit → « Divergence : … » ; refus de droits qui refuse tout ;
  - **refus du point, projet lisible** : « Publication refusée par le point » avec le motif ; « Publier de nouveau »
    admise, propositions locales identiques sautées, aucune en double au point ; un Valideur du poste accepte l'une
    d'elles → republication refusée `drafts_diverged` avec le message exact ;
  - **entrée `operation` du dossier** (portée par T14 si T1c est intégrée, sinon par T1c) : publication refusée puis
    réalignement ; recherche brute d'un titre proposé dans l'entrée et son export : absent ; nombre de propositions
    présent ;
  - **schéma** : `PRAGMA foreign_key_list('provider_ask_drafts')` vide ; aucune colonne `project_id` ;
  - **autre compte qui perd l'accès** : aucun réalignement ; brouillons de Basile présents, masqués, effaçables ; droit
    rendu → lisibles ;
  - **titulaire qui perd l'accès** (brouillons d'Alix `to_publish`, `published`/`refused`, et `published` hors ligne donc
    `pending` ; brouillon de Basile `to_publish` ; réalignement) : tous présents, masqués, effaçables ; la publication
    `pending` est `local` après le réalignement ; projet revenu → tous lisibles ; Alix republie `to_publish`,
    `published`/`refused` et `published`/`local` : chaque proposition une seule fois sur l'autre poste (l'essai échoue
    si un état admis par le §2.6 point 5 est refusé ou si une proposition est en double) ; Basile, non titulaire, reçoit
    `FORBIDDEN` (R-TIT) ;
  - **changement de titulaire** : Alix publie hors ligne (`pending`), Basile pose son jeton et réinscrit le poste →
    l'opération d'Alix passe à `local` / `old-node` ; `askDrafts` d'Alix montre « Publication non envoyée depuis ce
    poste » ; Alix, non titulaire, ne peut pas republier ; Alix redevient titulaire → republication admise ; renvoi
    explicite de l'ancienne opération en plus → aucune proposition en double ;
  - poste plus ancien : échec reçu « Opération inconnue » inscrit `failed`, non repris ; point plus ancien : opération
    refusée et conservée ;
  - **copie servie au retour du projet** (défaut 8 de la relecture de la v9) : la publication d'Alix est `pending` quand le
    projet quitte le poste, devient `local` / `out-of-scope` (`realign.ts:856-862`) ; elle avait en fait été appliquée au
    point sans accusé et le second poste a accepté l'une des propositions ; projet revenu : « Publier de nouveau » →
    `CONFLICT drafts_diverged` avec le message neutre exact du §2.6 point 5 ; aucune proposition créée ni en double au point
    (l'essai échoue si une proposition est recréée sous un nouvel identifiant) ;
  - **lignes de catalogue** (défaut 5), dans `providers-ask-equipe.test.ts` : `assistantProposals.publish` de statut
    `precise`, nature `write`, cible `project`, refusée à l'Observateur sans requête ni opération ; `providers.askDrafts`
    et `providers.discardAskDraft` de statut `always` ;
  - **R-INV** (défaut 7) : si T1c est intégrée, l'inventaire des champs saisis reste vert avec `providers.askDrafts` et
    `providers.discardAskDraft` classés `'no-replicated-effect'` (l'essai échoue si l'une manque) ; sinon T1c les classe ;
  - plafond de `access.test.ts` à la valeur courante +2.
- **Terminé** : critère écran sur l'assemblage (deux postes). **Taille** : 8 points [H].

### T18 — Sources de modules : budget, phases, réunions (D3 et D9)

- **Décisions** : D3 [D], D9 [D]. Lecture restrictive de D3 [C].
- **Dépend de** : T1, T15 ; T5 (écran). Dans l'ordre de la session, après T14 (fichier commun
  `ProjectAssistantPanel.tsx`, sans dépendance de fond).
- **Fichiers** : `contexts/modules.ts` ; `contexts/project.ts`, `contexts/classes.ts` ; `ask.ts`, `consent.ts` (trois
  genres) ; `src/core/contracts/api/assistantSettings.ts` (clés des sources, additif) ; `DataSettingsPanel.tsx` ;
  `ProjectAssistantPanel.tsx` ; `providers-project-modules.test.ts` ; `providers-modules-brut.test.ts` ;
  `tests/e2e/providers-assistant-modules.spec.ts`. Journal des contrats : ligne proposée au §11 ; écrite par la
  coordination.
- **Essais** : réglage par défaut, périmètre « action » seul : titres d'un risque, d'une ligne de budget, d'une phase
  non courante et d'une réunion lisibles absents ; périmètre « action », « risque », « budget » : références, titres et
  états présents, cotation, montants, catégorie, dépassements absents ; source « budget » refusée sans « montants »
  (`VALIDATION`) ; avec : champs listés présents, agrégats seulement si tous les types de budget sont lisibles ;
  « phases » : `checks`, `decisions`, `roles` absents ; « réunions » : `agendaCount`, `pendingProposals`,
  `minutesVersion`, champs libres absents ; recherche brute de « Réunion secrète R », « Ligne secrète Q », 54 321 € :
  absents, y compris des agrégats ; module accordé `partial` → rien ; source décochée → rien ; Alix perd « finance »
  après une réponse tirée du budget → réponse masquée, droit rendu → lisible ; perte du type entre l'aperçu et la
  réponse → réponse non rendue ; accord sans le genre du module → refus avant réseau ; essai unitaire sur la sortie
  brute des modules (hors `filterResult`) ; e2e : l'administrateur coche « phases », la personne envoie, relance.
- **Terminé** : critère écran. **Taille** : 2 points [H].

# F. Questions au propriétaire de la v12 (ancien §4.4)

### 4.4 Questions au propriétaire (v12)

**Une question posée, une réponse ; aucune ne reste ouverte.**

- **Q-AP-ADM**, posée par la session AP le 2026-10-20 (défaut majeur de la relecture de la v9) ; question entière,
  options et réponse inscrites à `docs/DECISIONS.md:216` (complétées par `dd2a295c`), citées mot pour mot :
  - **Question posée** : « Vous avez décidé (Q-RO-IA) qu'un rédacteur de réunion qui ne voit qu'une partie d'un projet peut
    demander à l'assistant d'extraire les actions de SA réunion, et que « toute autre demande à l'assistant lui est
    refusée ». Ce refus vaut-il aussi pour l'assistant Administration, qui ne lit aucune donnée de projet ? Exemple :
    Camille ne voit que la réunion « Comité du 5 » du projet Voirie. Elle ouvre l'assistant Administration et demande
    « comment ajouter un rôle à un compte ? ». Que doit faire l'application ? »
  - **Options** : « Refuser (Recommandé) » — « Le refus est total : Camille ne peut utiliser que l'extraction des actions
    de sa réunion, et l'assistant Administration lui est refusé lui aussi. C'est la lecture littérale de votre décision et
    la plus prudente ; on pourra l'ouvrir plus tard. » ; « Autoriser » — « Le refus ne vise que les demandes sur le
    projet. Camille garde l'assistant Administration si ses rôles le lui permettent, puisqu'il ne lit aucune donnée du
    projet Voirie. » La session recommandait « Refuser ».
  - **Réponse du propriétaire** [D], mot pour mot : « Autoriser » — option retenue : « Le refus ne vise que les demandes
    sur le projet. Camille garde l'assistant Administration si ses rôles le lui permettent, puisqu'il ne lit aucune donnée
    du projet Voirie. »
  - **Effets** : §2.2.1 point 1 bis ; champs envoyés par l'assistant Administration (§2.3), qui tiennent la prémisse
    « il ne lit aucune donnée du projet » ; essai à deux faces de T2 ; §2.11 ; §5. L'interprétation I-AP-1 de la v9 est
    supprimée.
  - **Remarque** [V] : l'exemple de la question (« comment ajouter un rôle à un compte ? ») porte sur les comptes et les
    rôles, que D2 exclut du périmètre de l'assistant Administration (« ni comptes, ni rôles, ni journal », §2.3) : la
    demande est admise au sens de Q-AP-ADM, mais l'assistant ne reçoit aucune donnée `access.*` (§2.3) et répond à partir
    des méthodes et, après T12, du guide.

Aucune autre question métier ne bloque une tranche : D1 à D9, D-AP-1, D-AP-2, Q-PART, Q-CF-C, Q-RO, Q-RO-IA et Q-AP-ADM
couvrent ce que les tranches construisent ; les choix restants sont techniques et réversibles ([C] du §5) ou des actes de
la coordination (O-17).

- **O-6** (rappel, non bloquant) : reprise de T10 (modifications proposées), à poser au propriétaire après l'intégration
  de T14, sur l'usage réel des créations proposées.

# G. Demandes et points ouverts levés, acceptés ou liés à l'après-v1 (ancien §6, extraits)

- **O-4 — demandes à `sync-documents`** (transmises, registre l. 545-546) : (a), (b) colonne `account_id` et présentation
  au seul auteur : reprises ; (c) sans objet (D-AP-1 = C) ; (d) classement d'`assistantProposals.publish`
  `{ fields: [], counts: ['proposals'] }`, par la seconde des deux tranches intégrées (R-INV a) ; (e) texte de T1d à
  corriger : la fiche `assistants` n'emploie jamais `recoverableStation` ; (f) inscrire dans l'inventaire de T0n les
  relevés futurs de cette fiche (`askPropose` en `exception`, `publish.ts` en `handled` s'il en a un), selon R-INV b ;
  (g) **nouveau** : classer aussi `providers.askDrafts` et `providers.discardAskDraft` en `'no-replicated-effect'` si T1c
  vient après T14.
- **O-6** (non bloquant) : reprise de T10. Recommandation [P] : la poser au propriétaire après l'intégration de T14,
  sur l'usage réel des créations proposées.
- **O-11 à O-16 et O-18 — levées par la coordination le 2026-10-20** (`28479a52`), pour mémoire [V] :
  - O-11 : zones `providers` transférées de M à AP, sauf le moteur local et la trousse R-34 (encart de la fiche M ; ligne
    AP du registre ; en-tête du contrat) ; le contrôle automatique a été levé ensuite (O-19) ;
  - O-12 : contrats partagés de la zone AP ;
  - O-13 : `uc08-E2-b` construite par UC08, avant `ap-T0p` ;
  - O-14 : chemin d'`access-precisions-m` corrigé (l. 574) ;
  - O-15 : C-3 de `parcours3` pour `ap-T4` ; essais `connectors-*` et fichiers de SD dans la table ;
  - O-16 option (a) : six fonctions `UC41.*` à AP ;
  - O-18 : partage inscrit dans `CORR-IDENTITE.md:12` et `K-collaboration.md:242`.

  Leur texte entier reste dans les versions précédentes (v11, `a0c2629f`).
- **O-19 — LEVÉE le 2026-10-20 par la coordination** (entrée **CH-104**, variante « accepté » ; le numéro prévu par la
  demande était déjà pris) [V, registre l. 599-611, 636-641 et 720]. Texte entier de la demande dans la v12.1 (`370eefdc`).
  - (a) Fiche M réduite au moteur local de transcription (`localEngine.ts`, `localStt.ts`, `transcription.ts`, ses essais,
    `tests/helpers/simulated/**` une tranche à la fois) ; le chemin `providers.transcribe` de `service.ts` et d'`index.ts`
    est gardé en conditionnel ;
  - (b) `TECH.transport-http` et `TECH.etats-integration` sont à AP ; `UC31.transcription` et `UC31.moteur-local` sont
    réécrites et restent à M ; `UC40.fournisseurs` et `UC41.assistants-ia` sont à AP depuis `e6403753` ;
  - (c) entrée CH-104 « accepté », placée avant CH-57 et CH-58 (la variante `codes` sur CH-58 n'est pas retenue) ;
  - (d) les quatre puces sont dans « Fichiers attribués », avec deux puces nouvelles (essais sans tiret, fixtures).
  Simulation de la v12.1 sur copie jetable : `npm run lint:overlaps` code 0 ; à `e6403753` sur le dépôt : voir §11.
  La règle d'attente (§3) et le constat manuel au moment A tombent. **Limite** : le contrôle ne lit CH-104, CH-57 et CH-58
  que parce qu'ils précèdent CH-59 (§3, « Limite du contrôle »).
- **O-20 — ACCEPTÉE** [V, registre l. 559-567 et 643] : une tranche est intégrée quand le registre la marque « intégré »
  avec l'empreinte du commit d'intégration ; l'identifiant dans un message de commit n'est qu'un indice ; les titres de
  commit portent l'identifiant (`ap-T0p`, `ap-T3`…). Voir §4.3.
- **O-21 — ACCEPTÉE** [V, registre l. 572 et 643-645] : `ap-T0p` sort de la file de `service.ts`, qui est `uc08-E2-b` →
  `ap-T3` → `ap-T4` → `ap-T5`. Les commentaires de `LedgerRequest.spec`, de `chatRequest` et de `runLedger()`, le contrôle
  d'origine de `send` et son essai passent à T3. T0p est l'union de `notSent`, l'en-tête d'`index.ts` et les essais
  (épuration de `kept`, refus du registre, types, confinement de la clé) ; elle est en construction. T3 reste à 2 points [H].

# H. Estimation de la v13 (ancien §7)

## 7. Estimation de taille relative

[H] Repère : la mission 1 de M pour P5 compte pour 8 points.

| Tranche | Points | Remarque |
|---|---|---|
| T0 | 2 | intégrée (`2f9d3406`) ; construite par la coordination |
| T0p | 1 | finitions du registre des envois (v12) ; avec O-21, les commentaires et le contrôle d'origine passent à T3, qui reste à 2 points [H] ; v10 et v11 : 2 (passerelle, réécriture de `prepare`), sans objet depuis `ap-T0` [H] |
| T1 | 5 | dont la portée d'`askRuns` |
| T2 | 2 | dont l'essai Q-AP-ADM |
| T3 | 2 | |
| T4 | 2 | |
| T5 | 2 | |
| T6 | 3 | catalogue, plafond, trois cas de réalignement |
| T6b | — | supprimée (D-AP-1 = C) |
| T7 | 1 | |
| T8 | 1 | essais seulement |
| T9 | 2 | |
| T10 | (2) | reportée, hors total |
| T11 | 3 | |
| T12 | 2 | |
| T13 | — | supprimée |
| T14 | 8 | v7 : 7 ; +1 pour R-TIT, états admis et contrôle des propositions locales [H] ; les essais ajoutés en v9 et v10 ne changent pas l'estimation [H] |
| T15 | 3 | |
| T16 | 1 | |
| T17 | 1 | |
| T18 | 2 | |

**Totaux** (calculés ligne à ligne) : serveur sans préalable d'écran (T0, T0p, T3, T1, T2, T8) :
2 + 1 + 2 + 5 + 2 + 1 = **13** ; avec T17 : 14 ; part de la session (sans T0) : 11, avec T17 : 12. Périmètre décidé :
2 + 1 + 5 + 2 + 2 + 2 + 2 + 3 + 1 + 1 + 2 + 3 + 2 + 8 + 3 + 1 + 1 + 2 = **43** (v10 et v11 : 44 ; −1 pour T0p). Reporté : T10,
2 points, plus 1 sur T14. Hors estimation : recette Windows 11 ; essai sur un vrai compte ; tranches de `sync-documents`.

# I. Historique des relectures (ancien §9)

## 9. Historique des relectures

### 9.1 Relecture de la v4 (non approuvée : 4 majeurs, 6 mineurs), traitée en v5

Majeurs : fiche décrivant `3c425fce` et non `dfacd919` ; D3 non respectée pour les modules ; D-SD-9 contredite par
l'étape 6 ; T8 cassait le plafond d'`access.test.ts`. Mineurs : `action-labels.ts:130` ; attribution des limites de D4 ;
T15 et §3.1 incomplets ; essais qui ne pouvaient pas échouer ; `enable` sans liste ; justification dans
`sync_ops.params`. Tous traités (v5, v6).

### 9.2 Annexe de la v3 (rappel)

Verdict « approuvée » avec 5 remarques mineures, reprises depuis la v4.

### 9.3 Correspondance des tranches

v5 → v6 : T3 serveur avant T1 et T2 ; T4 écran de l'accord ; T6 après D-AP-1 ; T6b conditionnelle ; T14 après D-AP-2 ;
T18 à trois sources. v7 → v8 : **T6b supprimée** ; T6 et T14 sans dépendance à T1d ; T14 à 8 points. v8 → v9 : **T0p
ajoutée** (passerelle de connexion, 1 point) ; T0 construite par la coordination ; ordre de la session T6 → T5 et
T15 → T14 → T18 ; essais nouveaux nommés `providers-*`. v9 → v10 : T0p à 2 points (lecture différée de la clé, essais
d'ordre des erreurs, d'empreinte et de non-régression Q-RO-IA) ; essai de T17 dans `access.test.ts` ; demandes
bloquantes O-11, O-13, O-15, O-16. v10 → v11 : section active « Fichiers attribués » réduite, zone proposée inactive
avec contrôle d'activation au moment A de T0p ; `checkConsent` dans T3 ; liste blanche des champs de T2 ; O-17, O-18.

### 9.4 Relecture de la v5 (non approuvée : 2 majeurs, 8 mineurs), traitée en v6

Majeurs : T6 « prête » alors que l'étape 6 retirait les réponses ; versement au dossier d'un contenu tiré du projet sans
décision. Traitement : questions D-AP-1 et D-AP-2 (tranchées C le 19 octobre). Mineurs (accord avant T4, essai de T6
impossible avant T18, citations, entrées `operation`, chevauchements, essai de T8, T18, « méthode et version ») :
corrigés en v6.

### 9.5 Relecture de la v6 (non approuvée : 1 majeur, 6 mineurs), traitée en v7

Majeur : (a) le dossier gardait déjà du contenu d'un projet perdu (sortes `working-copy`, `contents`) ; (b) le
réalignement suit le titulaire du jeton. Traitement : faits de D-AP-1 et D-AP-2 réécrits, essais titulaire et non
titulaire. Mineurs : sauvegardes et export ; connexions de transcription ; préréglages de T8 ; clés étrangères ;
R-INV et CF-IA après T6 ; citations par section, total de T8, « ni effaçables ». Tous corrigés en v7.

### 9.6 Texte de la relecture de la v7 (2026-10-19), reproduit

- **major** — Le modèle d'un poste à plusieurs comptes reste incomplet sur deux faits vérifiés. (i) Le poste n'envoie
  que les opérations du titulaire du jeton (`sync/service.ts:2666-2667` ; refus au point `authority.ts:1273` ; essai
  `sync-conflicts.test.ts:1281`) : `assistantProposals.publish` de Basile, non titulaire, n'atteint jamais l'équipe tant
  qu'Alix détient le jeton ; de même pour `setDataClasses` ; « droit rendu → lisibles et publiables » et la
  recommandation C de D-AP-2 sont faux pour un non-titulaire ; aucune limite, aucun message, aucun essai ; [H] les
  propositions locales de Basile peuvent être acceptées par Alix, dont l'acceptation part avant la publication. (ii) Le
  titulaire peut changer sur place (l. 1290-1293) ; la portée suit le nouveau titulaire ; ce troisième cas manque. R-48
  citée sans dire que la portée réelle est celle du seul titulaire (Q-4, `K-collaboration.md:8758`). À corriger : faits,
  options, refus ou attente pour T14, essais (non-titulaire, changement de titulaire), recommandation de D-AP-2.
- **minor** — La recommandation C n'était pas neutre ; elle disait « ne rend rien lisible après la perte de l'accès »,
  inexact pour les sauvegardes et exports ; manquaient : contenu sans limite de durée, auteur désactivé.
- **minor** — Sous C, la republication après réalignement n'était pas définie : propositions locales absentes (effet non
  réappliqué), refus « qui propose un réalignement » circulaire ; publication `pending` à la perte devenue `local` /
  `out-of-scope` (`realign.ts:851-866`), refusée pour toujours par `already_published` ; l'essai de T14 ne pouvait pas
  réussir pour deux des trois états.
- **minor** — Dépendance non déclarée envers T0n de `sync-documents` (`assert-writable-inventory`, 48 relevés,
  `providers/service.ts:664`) pour `ask-service.ts` (T1, T9) et `publish.ts` (T14) ; AC-11 disait « touche
  recovery-fields.ts dans tous les cas », contraire à R-INV.
- **minor** — Tête bougée (`e7c7ed4d`) : `fuites-historique-listes` intégré, `providers.runs` filtré par
  `filterAssistantRun` ; AC-9, O-3, §1.3 périmés ; vérifier si `askRuns` et `answers` exigent une entrée de filtre.

### 9.7 Ce qui avait changé de la v7 à la v8 (ancien §0 de la v8), reproduit

1. **D-AP-1 et D-AP-2 tranchées (C)** [D] (`DECISIONS.md:164`). Réponses et brouillons portent une colonne
   `scope_project_id` sans clé étrangère, que l'étape 6 du réalignement ne vise pas ; ils restent masqués et effaçables,
   et redeviennent lisibles (et publiables) quand le projet revient. **T6b est supprimée** (versement au dossier sans
   objet) ; `recoverableStation` n'est jamais employé par cette fiche ; T6 et T14 ne dépendent plus de T1d de
   `sync-documents`.
2. **Poste à plusieurs comptes : envoi réservé au titulaire du jeton** (défaut majeur). Fait écrit au §1.2 : le poste
   n'envoie que les opérations du titulaire, le point refuse les autres, et le titulaire peut changer sur place. Règle
   **R-TIT** [C] (§2.1 point 11) : « Publier dans l'équipe » (T14) et le réglage des données (T15) sont refusés à
   l'origine au compte choisi qui n'est pas le titulaire confirmé du jeton, avec un message clair. Essais ajoutés à T6,
   T14, T15 (compte non titulaire, changement de titulaire).
3. **Republication sous C définie** (mineur) : états admis et contrôle des propositions locales réécrits (§2.6 points 5
   et 8) ; essais de T14 alignés sur la conception.
4. **Dépendance envers l'inventaire `assertWritable` de `sync-documents` (T0n)** déclarée (mineur) : règle R-INV
   étendue (§2.1 point 10), AC-16, §3.1. AC-11 corrigé (`recovery-fields.ts` seulement si T1c est intégrée avant).
5. **Tête remise à jour** (mineur) : `fuites-historique-listes` intégré (`e7c7ed4d`) ; `providers.runs` filtré par
   `filterAssistantRun` ; AC-9, O-3 et §1.3 réécrits ; `askRuns`, `answers` et `askDrafts` n'ont pas besoin d'entrée de
   filtre, par construction, et un essai le prouve (T1, T6, T9, T14).
6. **Q-PART (a)** [D] (`DECISIONS.md:158`) ferme O-9 : un compte qui lit le projet mais pas tous ses types n'est pas
   « partiel » et garde ce que son rôle permet.
7. **Limites de C écrites** (mineur de la v7, devenu limite d'une décision) : contenu gardé sans limite de durée,
   lisible dans toute nouvelle sauvegarde ou tout nouvel export par l'administrateur, non effaçable si l'auteur est
   désactivé (§2.11).
8. **Tranches** : aucune tranche de **cette** fiche n'est intégrée. Les six tranches intégrées le 2026-10-19 sont
   d'autres fiches (`sd-T2b`, `sd-T6b`, `uc08-T0`, `uc08-T1e`, `cf-E1a`, `cf-E0` ; registre l. 465-468) ; attention aux
   homonymes (la T0 et la T6b intégrées ne sont pas celles de cette fiche). **T0 est prête dès le moment A fait** (§4.1).

### 9.8 Réponses à la relecture de la v7 (ancien §10 de la v8), reproduites

Relecture de la v7 : non approuvée, 1 défaut majeur et 4 mineurs (texte au §9.6). Chaque défaut a été vérifié au code
de la tête `4a291a08` (fichier et ligne) avant traitement. Les décisions du 19 octobre (D-AP-1, D-AP-2 = C ; Q-PART (a))
ont été appliquées en même temps.

| # | Gravité | Défaut | Verdict | Vérification et traitement |
|---|---|---|---|---|
| 1 (i) | majeur | Le poste n'envoie que les opérations du titulaire ; publication et réglage d'un non-titulaire jamais envoyés ; rien n'en est dit | **confirmé, corrigé** | [V] `sync/service.ts:2562` (`sender = sendingHolder()`), `:2666-2667` (`mine`), `:837-845` ; refus au point à `authority.ts:1289` (la l. 1273 citée par la relecture date d'avant `d7bd07e2`) ; essai `sync-conflicts.test.ts:1281`. Faits au §1.1 (R-48, Q-4) et au §1.2. Règle **R-TIT** [C] (§2.1 point 11) : à l'origine, `publish` et `setDataClasses` refusés (`FORBIDDEN`, message exact) quand `sync.node().tokenAccountId` (`contracts/api/sync.ts:138`) est connu et différent du compte choisi ; titulaire inconnu : pas de refus, comme `requireTokenHolder` (`sync/service.ts:1698-1704`) et `recordings/shares.ts:20-21`. Le refus est préféré à l'attente : il supprime le cas [H] des propositions locales acceptées avant la publication. Essais : T14 (non-titulaire refusé, rien écrit ni envoyé ; même brouillon publié après réinscription sous son jeton ; poste non inscrit admis) et T15 (administrateur non titulaire refusé). Limite au §2.11. La recommandation de D-AP-2 est sans objet (décision prise) ; la lecture de « publiables » est écrite au §4.2 |
| 1 (ii) | majeur | Le titulaire peut changer sur place ; troisième cas absent | **confirmé, corrigé** | [V] `sync-conflicts.test.ts:1291-1295` (`selectAccount`, `setToken`, `register`, renvoi explicite) ; `sync/service.ts:1956` (nouveau titulaire), `:1962-1971` (portée servie de l'ancien compte effacée), `:1974` (opérations `pending` de l'ancien nœud → `local` / `old-node`), `:2400-2408` (portée comparée pour le seul `holder`). Sous C [D], la colonne `scope_project_id` et l'absence de clé étrangère gardent les lignes quel que soit le titulaire. Troisième cas écrit au §2.5 et au §2.6 point 8 ; essais « changement de titulaire » dans T6 et T14 (publication `old-node`, republication par l'auteur redevenu titulaire, renvoi explicite sans doublon) |
| 2 | mineur | Recommandation C non neutre ; « ne rend rien lisible » inexact ; durée et auteur désactivé non dits | **sans objet pour la recommandation (D-AP-1, D-AP-2 = C décidées) ; limites corrigées** | La fiche ne recommande plus rien sur ces questions : elle cite la décision. Limites de C au §2.11 et au §2.10 : contenu sans limite de durée ; toute sauvegarde ou tout export fait après le départ du projet le rend lisible à l'administrateur, même s'il ne lit pas le projet ; un auteur désactivé ne peut pas l'effacer. La phrase « ne rend rien lisible » est retirée |
| 3 | mineur | Republication sous C non définie ; essai de T14 impossible pour deux états | **confirmé, corrigé** | [V] `realign.ts:849-866` (`pending` dont tous les objets sont perdus → `local` / `out-of-scope`, effet non réappliqué) ; `contracts/api/sync.ts:97-104` (`sync.operationState` sans motif) ; `shares.ts:902` (proposition présente sautée à l'origine comme au rejeu). §2.6 point 5 réécrit : états admis `to_publish`, `published` + `refused`/`local`/`interrupted` ; contrôle par proposition : absente → recréée, présente en attente et identique → sautée, présente autrement → `drafts_diverged` avec un message qui demande d'abandonner (plus de renvoi au réalignement). §2.6 point 8 : retour du projet et changement de titulaire. Essais de T14 réécrits pour les trois états et la non-duplication |
| 4 | mineur | Dépendance à T0n (`assert-writable-inventory`) non déclarée ; AC-11 contraire à R-INV | **confirmé, corrigé** | [V] `sync-documents` v11 (dépôt), §2.2 (inventaire R-ECR-7a, `providers/service.ts:664` en `exception`) et tranche T0n (fichiers `tests/integration/assert-writable-inventory{,.test}.ts`) ; `providers/service.ts:664` ; `core/proposals.ts:138` (contrôle du noyau). R-INV étendue en (b) (§2.1 point 10) : `ask` sans `assertWritable` [C] ; `askPropose` (T9) l'appelle, relevé `exception` ; `publish.ts` (T14) s'appuie sur le contrôle du noyau et, s'il a son propre relevé, le classe `handled`. AC-16, §2.7, §3.1, fichiers conditionnels de T9 et T14, O-4 (f). AC-11 corrigé : `recovery-fields.ts` seulement si T1c est intégrée avant |
| 5 | mineur | Tête bougée ; AC-9, O-3, §1.3 périmés ; entrée de filtre pour `askRuns` et `answers` ? | **confirmé, corrigé** | Fiche relue à `4a291a08` (au-delà de `e7c7ed4d`) ; liste des fichiers cités qui ont changé en tête de fiche ; numéros d'`access/service.ts` relus (`syncActor` l. 643-647, premier compte l. 2397-2412, invité l. 747-760, mode individuel l. 3173). [V] `access/service.ts:1039-1047, 1321-1330` : `providers.runs` filtré. AC-9, O-3 (clos), §1.3 réécrits. Pas d'entrée de filtre : `askRuns` ne rend aucun contenu ni identifiant de proposition, `answers` et `askDrafts` ne rendent que le contenu du compte relu contre ses droits ; essais qui échouent sinon dans T1, T6, T9, T14. `acces-fuites-balayage-complet.test.ts` est une liste d'appels explicite (pas un relevé du catalogue) : T0 le rejoue ; `runs()` garde `task IS NULL`, essai dans T0. `connecteurs-familles` relue dans sa version du dépôt et sa révision du jour |

**Aussi traité dans la v8** : décisions du 19 octobre (§0 points 1, 6 ; §4.2 ; §5) ; T6b supprimée ; Q-PART ferme O-9 ;
CF-IA dans la sortie (Q-CF-C) ; état des tranches : aucune tranche de cette fiche intégrée, T0 prête dès le moment A
fait, recouvrements avec `uc08-visibilite` E2 et ACC-1 et `sync-documents` T1c déclarés (§4.1).

**Ce que je n'ai pas vérifié moi-même** : aucune sonde exécutée (le cas [H] des propositions locales d'un non-titulaire
acceptées avant la publication, le déroulé réel d'un changement de titulaire et d'un retour de projet sont lus au code,
pas sondés) ; les révisions v12 des fiches voisines sont en cours de rédaction et peuvent encore changer leurs listes de
tranches prêtes ; le §3.1 n'est pas contrôlé par script ; le compte de 61 règles « toujours permises » est repris (le
plafond est relu).

### 9.9 Texte de la relecture de la v8 (2026-10-19), reproduit

Verdict : approuvée.
- **minor** : Le moment A de T0 et le contrôle de disjonction sont incomplets. T0 modifie `src/core/contracts/api/providers.ts`, `src/core/providers/**` et `src/backend/modules/providers/**`. Deux lignes du registre portent ces fichiers et la fiche ne les cite pas. (1) CH-81 (REGISTRE l. 565) est « actif » sur la zone `src/core/contracts/api/**` ; il est pourtant intégré par f77c9ecb, ancêtre de la tête. (2) UC31.moteur-local (l. 253 ; responsable M, « en développement », chantier M « actif » l. 70) couvre `src/core/providers/**` et `src/backend/modules/providers/**`. L'attribution C-3 (l. 450-454) ne vise que les zones des chantiers clos ; seul CH-83 est cité. À ajouter au « Terminé » du moment A, à AC-2 et AC-3 et à slicesReady : clore CH-81 au registre, puis concilier ou transférer la zone M pour les fichiers de T0 (procédure P-1 et P-6, décision CTRL-5).
- **minor** : Le critère « prête » est restreint (§4.1 l. 1111-1113 : « disjoints de toute autre tranche prête de cette liste »). D'autres fiches déclarent prêtes des tranches qui partagent des fichiers avec T0 : E2 de uc08 v12 (`providers/service.ts`), T1c de sync-documents v12 et ACC-1 de uc08 v12 (`catalog.ts`), CF0 de connecteurs-familles v12 (`migrations-frozen.test.ts`). CF0 n'est pas nommée. Le recouvrement est déclaré et l'ordre est imposé. Les fonctions et les blocs touchés sont distincts, donc ni risque de sécurité ni risque de perte de données. Mais T0 n'est prête que dans une vague qui exclut ces tranches. Il faut l'écrire dans le champ « tranche » de slicesReady : « après E2 si elle est lancée ; jamais en même temps que T1c, ACC-1 ou CF0 ». Il faut aussi accorder la convention de `migrations-frozen.test.ts` : connecteurs-familles en réserve l'entrée à l'intégrateur, cette fiche l'attribue à T0.
- **minor** : Aucun essai de T0 ne vérifie ses trois lignes de `catalog.ts` (nature et portée de `askPreview`, `ask`, `askRuns`). Une ligne absente ne produit qu'une information console (`access-precisions-m.test.ts:98-103`, règle par défaut). Une portée ou une nature fausse passerait tous les essais listés. Le contenu de `providers-ask-contract` n'est pas décrit non plus. Correction : ajouter les trois méthodes à la table attendue d'`access-precisions-m.test.ts` (fichier à ajouter à T0), ou faire ce contrôle dans `providers-ask-contract`.
- **minor** : L'interface `RunLedger` est trop étroite pour T1 et T2. La résolution de la connexion, le contrôle d'adresse, les délais et la clé (`secretFor`, privé, `providers/service.ts:484`) sont tous dans `prepare`, qui est privé (l. 654-702). `row`, `descriptor`, `options` (l. 213-229) et `scrub` (l. 479) sont aussi privés. Or T1 affirme « Pas `service.ts` » et T2 ne liste pas ce fichier. Les deux ne peuvent pas envoyer sans modifier `service.ts` ou dupliquer la gestion des clés liées à l'adresse, ce qui serait un risque de sécurité. Et T1 ∥ T2 se heurteraient sur `service.ts`. Deux corrections possibles : étendre RunLedger dès T0 (passerelle de connexion : réglage, clé, délai, épuration), ou ajouter `service.ts` à T1 et T2 et à l'ordre du §3.1. T1 et T2 ne sont pas prêtes.
- **minor** : §2.6 point 5 affirme « aucune de ces opérations n'a d'effet au point » pour les états admis. C'est inexact pour `local` / `in-point-state` (`sync/service.ts:1977`, `core/sync/journal.ts:79`) : ce sont des écritures d'un poste non inscrit, déjà présentes dans l'état initial du point. `sync.operationState` ne rend pas le motif (`contracts/api/sync.ts:97-104`), donc ces opérations sont admises. La republication reste sans doublon grâce au saut des propositions présentes, mais le motif écrit est faux et aucun essai de T14 ne couvre ce cas. T14 n'est pas prête.
- **minor** : Le précédent cité pour R-TIT est inexact. `requireTokenHolder` (`sync/service.ts:1698-1704`) lit `sync_state.token_account`, qui peut venir d'une archive restaurée (commentaire l. 2559-2560). Il ne refuse que si l'acteur est un compte d'accès. R-TIT lit `sync.node().tokenAccountId`, le titulaire confirmé. Le vrai modèle est `sendingHolder` / `node()` (l. 837-845, 2400), à citer à la place. Concerne T14 et T15, non prêtes.
- **minor** : §1.5 : `mc30-essai` ne touche ni `providers/index.ts` ni `catalog.ts` selon `git diff HEAD...mc30-essai`, la forme à trois points exigée par P-8. Seule `mc-essai-90` touche ces fichiers (2026-10-06). Le constat est inexact mais sans effet.

Synthèse du relecteur : Relecture de la fiche v8 sur la tête 4a291a08. Aucun fichier du dépôt n'est modifié. Aucune sonde n'a été lancée : la lecture du code suffit pour chaque point contrôlé.

**Décisions** : reprises fidèlement.
- D-AP-1 et D-AP-2 (l. 164), Q-PART (l. 158), Q-CF-C (l. 167) et D1 à D9 (l. 135-143) sont cités mot pour mot. D-SD-4, D-SD-9, D-UC08-2 et D-UC08-5 aussi.
- La lecture de « publiables » limitée au titulaire du jeton (R-TIT) est marquée [C]. Elle repose sur un fait du produit et sa limite est écrite (§2.11, §4.2). Elle ne trahit pas la décision.

**Défauts de l'annexe** : tous traités.
- Majeur (i) : le poste n'envoie que les opérations du titulaire, le point refuse les autres. Vérifié à `sync/service.ts:2562`, `:2666-2667` et `authority.ts:1289` (l. 1273 à dfacd919).
- Majeur (ii) : le titulaire peut changer sur place. Vérifié à `sync/service.ts:1956-1974`.
- Les quatre mineurs sont corrigés : limites de C, républication, dépendances aux inventaires (R-INV, AC-16), tête bougée (`access/service.ts:1039-1047`).

**Citations** : une trentaine de numéros de ligne relus, tous exacts. Notamment `realign.ts` (849-866, 951-977, 960, 993-1012), `contracts/api/sync.ts:98, 119, 138`, `shares.ts:20-21, 884, 902, 817, 393-396`, `providers/service.ts:613-634, 664, 778-792, 1021, 1070`, `catalog.ts:64, 213, 216, 419-424, 458, 513`, `access.test.ts:108`, le registre (l. 197, 243, 465-468, 567) et `4ff8aae0` ancêtre de la tête.

**T0 est réellement prête** dès le moment A fait.
- Aucune question ouverte.
- Aucun code en cours : seuls les trois arbres de documentation ; l'arbre d'audit du 14 octobre est périmé et déjà intégré.
- Intégrable seule :
  - la migration 0003 a pour précédent la reconstruction 0002 ;
  - l'étape 6 du réalignement garde un `project_id` nul (`realign.ts:961`) ;
  - la copie servie est mise au niveau avant le report (`realign.ts:692-706`) ;
  - `run()` reste inchangé et les bouchons répondent UNSUPPORTED ;
  - sans `projectId`, la cible d'accès retombe sur l'espace (`targets.ts:141-142`) ;
  - aucun essai ne recense le catalogue ou les gestionnaires d'une façon qui casserait (`acces-fuites-balayage-complet` est une liste explicite, plafond à 61) ;
  - les inventaires de sync-documents ne bloquent pas T0 : T0n identifie ses relevés par fichier et fonction, et T1c n'exige pas de classer `providers.*` avant T15.
- Essais capables d'échouer : texte témoin, garde du message du fournisseur, table figée des libellés, colonnes de la migration.

**Défauts restants** : 7 mineurs, aucun bloquant ni majeur. Les trois qui touchent T0 sont de la coordination ou des essais :
- le moment A oublie CH-81 et la zone M (UC31.moteur-local) ;
- les recouvrements avec E2, T1c, ACC-1 et CF0 sont déclarés mais le critère est restreint à « cette liste » ;
- les trois lignes de catalogue de T0 ne sont vérifiées par aucun essai.

Les autres visent des tranches non prêtes : RunLedger trop étroit pour T1 et T2, motif inexact sur `in-point-state`, précédent de R-TIT, constat `mc30-essai`.

Fichier relu : /tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/patches20/fiches/assistants-projet-admin.md

### 9.10 Ce qui avait changé de la v8 à la v9 (ancien §0 de la v9), reproduit

1. **Défauts mineurs de la relecture de la v8 traités** (texte au §9.9 ; réponses au §10) :
   - (a) **moment A d'`ap-T0`** : fait par la coordination (registre l. 539-553) ; CH-81 est « intégré (consigné
     `f77c9ecb`) — statut corrigé le 2026-10-19 (moment A) » (l. 654) ; la zone de `UC31.moteur-local` est conciliée
     **pour `ap-T0` seule** (l. 264). La v9 écrit cet état (§1.5), sans refaire le moment A, annonce (P-6) ce que la
     session touchera dans `providers/**` et demande à la coordination d'étendre la conciliation à la session (O-11) ;
   - (b) **recouvrements** repris du registre : `cf-CF0` intégrée ; condition « après `uc08-E2` » retirée (l. 506) ;
     `sd-T1c`, `uc08-ACC-1b`, `uc08-E2-b` attendent `ap-T0` (l. 544-545, 555-556). Critère « prête » élargi aux tranches
     des autres fiches (§4.1). Convention de `migrations-frozen.test.ts` accordée : **entrée de l'intégrateur** (§2.7) ;
   - (c) **lignes de catalogue de T0** : la coordination a ajouté à T0 la table attendue d'`access-precisions-m.test.ts`
     (registre l. 552 ; le fichier est au dépôt sous `tests/integration/`, O-14) ; contenu attendu de
     `providers-ask-contract` écrit (T0) ;
   - (d) **`RunLedger` trop étroit** : nouvelle tranche **T0p — passerelle de connexion**, première tranche de la session
     sur `providers/service.ts` après T0 : connexion, adresse, clé liée à l'adresse, délai, épuration et relecture après
     l'envoi exposés au moteur des questions par `AssistantGateway`, sans dupliquer la gestion des clés (§2.2.1). T1 et T2
     ne touchent plus `service.ts` ; T3 vient après T0p sur ce fichier. T1 et T2 sont prêtes [P] dès leurs tranches
     précédentes intégrées (§4.3) ;
   - (e) **§2.6 point 5** : les opérations `local` / `in-point-state` ont un effet au point (écritures d'un poste non
     inscrit, déjà dans l'état initial du point) ; elles sont admises ; la non-duplication vient du saut des propositions
     présentes. Essai ajouté à T14 ; limite au §2.11 ;
   - (f) **précédent de R-TIT** : `sendingHolder()` et `node().tokenAccountId` au lieu de `requireTokenHolder` (§1.2,
     §2.1 point 11) ; essai de T14 et T15 qui échoue si la règle lit `sync_state.token_account` ;
   - (g) **§1.5** : `mc30-essai` et `mc-essai-90` n'existent pas dans le dépôt partagé ; constat corrigé ; P-8 refaite sur
     toutes les branches d'`origin`.
2. **Décisions reportées** : Q-RO-IA (a) (`DECISIONS.md:175`), mot pour mot au §1.1 et au §5 ; règle au §2.2.1 point 1 bis
   (ce qui est gardé existe déjà : `recordings.extractActions` ; qui fait quoi avec `uc08-visibilite`, RO-1 et RO-2) ;
   essais dans T1, T3, T5, T9 et T14. Q-RO (b) (l. 157) et UC08-PERIMETRE (l. 185) reportés pour leur effet ; Q-RO-SH,
   Q-DES-W et Q-DES-DOC ne touchent pas les assistants (§1.1).
3. **D7** : T17 retient « Utilisation de l'IA » [C] (D7 dit « par exemple ») ; le libellé est encore « Fournisseurs et
   assistants » (`catalog.ts:64`) ; `cf-CF0` ne l'a pas changé (commit `5b6cd1a6` : « groupe non renommé : D7 à sa
   tranche »).
4. **Ordre de construction de la session AP après T0** (§4.3) : T17, T0p, T3, T1, T2, T4, T6, T5, T7, T8, T9, T11, T12,
   T15, T14, T18. Écarts à l'ordre proposé par la consigne : T0p ajoutée ; T6 avant T5 et T15 avant T14 (dépendances).
5. **Zone de la session** : fichiers des tranches confrontés à la ligne AP du registre (l. 90) ; essais nouveaux nommés
   `providers-*` [C] ; fichiers hors zone (contrats de `providers`, essais `connectors-*`, `tests/qualite/**`, inventaires
   de `sync-documents`) listés au §4.3 avec leur demande à la coordination (O-11 à O-15, §6).
6. **Livraisons** : la session AP ne modifie ni `docs/CONTRACTS.md`, ni `docs/STATUS.md`, ni le registre. Chaque tranche
   propose ses lignes dans la section « Livraisons à intégrer » (§11), écrites par la coordination.
7. **Questions au propriétaire** : aucune (§4.4). Une interprétation est signalée sans question bloquante (I-AP-1 :
   assistant Administration et compte partiel).
8. **Citations corrigées** : `sync/service.ts:1974` → 1972 (opérations `old-node`) ; `providers/service.ts:621-626` →
   622-627 ; `ProvidersPage.tsx:74-82` → 74-83 ; `providers.spec.ts:91-93` → 98-100 ; `parcours3-reunion-assistee.spec.ts`
   est sous `tests/qualite/` ; `access-precisions-m.test.ts` sous `tests/integration/`.
9. **Historique** : l'ancien §0 (v7 → v8) passe au §9.7, les réponses à la relecture de la v7 (ancien §10) au §9.8, le
   texte de la relecture de la v8 (ancienne annexe) au §9.9.

### 9.11 Texte de la relecture de la v9 (r1, 2026-10-20), reproduit

Fiche relue : `docs/conception/propositions-2026-10-17/assistants-projet-admin.md`, contenu identique dans l'arbre de travail et au commit
`2ed0bf2c` (branche `claude/chantier-ap-assistants`). Code relu à `84004abf` : `2ed0bf2c` ne change que la fiche. Écart avec la v8 :
`git diff 84004abf HEAD -- <fiche>`. Je n'ai modifié aucun fichier du dépôt. Seule commande d'écriture : `git fetch --all --prune`
(références distantes seulement).

##### Verdict : non approuvée

Il y a 1 défaut majeur et 10 mineurs. Aucun défaut bloquant.

Les numéros de ligne de la fiche renvoient à `assistants-projet-admin.md` au commit `2ed0bf2c`.

---

##### Défauts

###### 1. Majeur : I-AP-1 lit Q-RO-IA de façon contestable et la range en [H], au lieu d'en faire une question au propriétaire

- **Sections** : §2.2.1 point 1 bis (l. 475-478), §4.4 (l. 1469-1484), T2 (l. 1014), §4.3 ligne T2 (l. 1440), §2.11 (l. 835-836),
  en-tête (l. 5 : « Questions au propriétaire : 0 »).
- **Preuves** :
  - La décision ne pose aucune réserve sur la cible. `docs/DECISIONS.md:175` : « […] il ne peut pas les accepter (Q-RO) ; **toute autre
    demande à l'assistant lui est refusée.** » L'option posée au propriétaire dit la même chose
    (`DECISIONS_A_PRENDRE.md:891`). La fiche, elle, garde l'assistant Administration au rédacteur partiel, selon ses rôles. Elle
    choisit donc la lecture la plus permissive d'une phrase qui interdit.
  - L'appui invoqué, RO-2 et sa « cible d'espace : hors prédicat » (`uc08-visibilite.md:1162-1164`), ne lit pas Q-RO-IA. C'est le
    prédicat de la lecture seule de D-UC08-2, posé sur le projet de la cible. Quand `uc08-visibilite` traduit vraiment Q-RO-IA
    (I-j, l. 294-296), elle range `providers.ask` parmi les demandes refusées, en le qualifiant d'« écriture sur le projet ». Elle
    n'a pas examiné l'assistant Administration. Aucune fiche ni aucune décision ne tranche donc ce cas.
  - La fiche contredit sa propre règle. Au §2.1 point 8 (l. 364-365) : « Décision non prise = rien de construit qui la préjuge [C].
    Les choix de coordination prennent l'état le plus restrictif. » I-AP-1 retient l'état le moins restrictif, et T2 serait construite
    dessus (« rien (I-AP-1 signalée, non bloquante) », l. 1440).
  - Depuis le 2026-10-20, c'est la session AP qui pose ses questions au propriétaire et inscrit les réponses dans sa section
    (`DECISIONS.md:187-190` ; `docs/chantiers/README.md` l. 6-7 sur `origin/claude/cool-curie-c6snmd`). La section « Assistants
    (session AP) » est vide. « Signalée » ne renvoie donc à aucun canal réel.
  - Aucun essai ne fige la conduite choisie. T2 n'essaie aucun compte partiel (l. 1019-1021), T7 non plus. Le §2.11 (l. 835-836)
    ne dit pas qu'un compte partiel garde l'assistant Administration, alors que c'est le texte destiné au guide.
  - Précédent : la relecture de la v5 a classé en majeur un comportement fixé sans décision (versement au dossier, §9.4).
- **Correction attendue** :
  - Poser la question (par exemple Q-AP-1) au propriétaire, avec ses options :
    - (a) lecture de la fiche : refus projet par projet, Administration selon les rôles ;
    - (b) assistant Administration refusé à un compte de portée `partial` sur au moins un projet de l'espace ;
    - (c) autre bornage.
  - Accompagner la question d'une recommandation et d'un exemple.
  - D'ici la réponse, appliquer le §2.1 point 8 : T2 construit l'état restrictif, ou bien T2, T7, T11 et T12 passent « prêtes [P] après
    Q-AP-1 ».
  - Dans T2, ajouter un essai à deux faces qui fige la conduite retenue. Pour un compte partiel : refus avec message exact et aucune
    requête, ou bien demande admise sans aucune donnée de projet.
  - Mettre à jour le §2.11, l'en-tête (« Questions au propriétaire : 1 ») et le §5 (« Hors décision »).

###### 2. Mineur : chevauchement avec le chantier M plus large que ne le dit O-11, classé « non bloquant », et invisible au contrôle automatique

- **Sections** : AC-17 (l. 325-331), O-11 (l. 1589-1592), O-13 (l. 1599-1601), §4.3 ligne T0p (l. 1437), T0p « Dépend de »
  (l. 925-928).
- **Preuves** :
  - Le chantier M est « actif » (registre l. 70). Sa fiche attribue en « Fichiers attribués (seuls modifiables) » toute la zone AP
    (`docs/chantiers/M-fournisseurs.md:152-161`) :
    - `src/core/contracts/api/providers.ts` ;
    - `src/core/providers/**`, `src/backend/modules/providers/**`, `src/renderer/features/providers/**` ;
    - les essais `providers*` ;
    - `tests/helpers/simulated/**`.
  - O-11 ne vise que la fonction `UC31.moteur-local` (registre l. 264), conciliée « pour cette seule tranche » (`ap-T0`).
  - P-4 de `PROCEDURE.md` : « Un chevauchement à résoudre empêche d'attribuer ou d'intégrer la partie concernée. » O-11 ne peut donc
    pas être « non bloquant » ni seulement « recommandé ».
  - `node scripts/controle/check-overlaps.mjs --statique` signale « AP : aucune section « Fichiers attribués » ». Le contrôle ne voit
    donc pas la zone AP, et son verdict « aucun chevauchement trouvé » ne couvre pas ce cas.
  - `service.ts` et `AssistantsTab.tsx` relèvent aussi de la zone UC08 (« fichiers des tranches de la fiche », registre l. 89,
    tranche E2-b). Ni la ligne UC08 ni la ligne AP ne les classent comme partagés. `uc08-visibilite.md:1403` renvoie l'ordre de
    `service.ts` « au moment A » et ignore T0p.
  - La fiche dit pourtant elle-même « ordre fixé par la coordination (O-13) » (l. 927), puis « rien » dans la colonne « Ce qui la
    bloque encore » (l. 1437).
- **Correction attendue** :
  - Étendre O-11 à la fiche M : fichiers attribués et en-tête du contrat.
  - Faire de O-11 et O-13 des actes de coordination nommés qui bloquent T0p, et les tranches suivantes sur ces fichiers, selon le
    critère « prête [P] après X » du §4.1.
  - Ajouter à la fiche une section « Fichiers attribués » en puces, pour que `check-overlaps --chantier AP` voie la zone.

###### 3. Mineur : T0p, comportement « inchangé » de `prepare` non tenable tel qu'écrit, et essais qui ne peuvent pas échouer

- **Sections** : §2.2.1 (l. 519-534), T0p (l. 929-948), T3 (l. 969-973), T1 (l. 992-995), §3.2 (l. 1357-1360).
- **Preuves** :
  - (a) Ordre des contrôles. `openAssistant` lit la clé à l'ouverture (l. 522-524). `prepare`, lui, contrôle la connexion
    (`service.ts:658-662`), puis le projet, `assertWritable`, le type et la source (l. 663-673), et seulement ensuite la clé
    (l. 674-677). Un seul `openAssistant` en tête de `prepare` déplace les erreurs de clé avant celles du projet. Exemple : projet
    clos et clé absente donnent aujourd'hui l'erreur de `assertWritable` (l. 664), demain « Aucune clé enregistrée » (l. 677).
    L'inverse déplacerait les erreurs de connexion. La phrase « sans changer son comportement » (l. 531) n'est pas tenable sans une
    lecture différée de la clé.
  - (b) L'essai « empreinte d'aperçu identique avant et après » (l. 936-937) ne peut pas échouer. L'empreinte inclut `r.id` et le
    projet (`service.ts:689`), qui sont des identifiants aléatoires (`newId()`, l. 358). Aucune valeur de référence n'est donc
    possible, et l'essai compare le nouveau code à lui-même.
  - (c) Non-régression Q-RO-IA mal placée.
    - T0p réécrit `prepare` et `run()`, que `recordings.extractActions` emprunte (`recordings/service.ts:1332, 1354`). Or l'essai du
      rédacteur partiel n'est que dans T3, ce qui contredit la règle d'intégration (l. 849).
    - L'essai équivalent de T1 (l. 993-995) ne peut pas échouer par les changements de T1, qui ne touche ni `service.ts` ni
      `recordings`.
- **Correction attendue** :
  - Lire la clé au premier `build` ou `send` (ou ouvrir en deux temps), avec un essai : projet clos plus clé absente, ou liée à une
    autre adresse, donnent la même erreur qu'à la tête.
  - Empreinte : fixture à identifiants imposés et valeur relevée à la tête, ou bien recalcul par la formule écrite.
  - Porter l'essai de non-régression Q-RO-IA dans T0p ; T3 le rejoue.

###### 4. Mineur : confinement de la clé, essai lexical trop étroit, et branchement de la passerelle non attribué

- **Sections** : T0p, essai `providers-secret-confinement` (l. 945-948) ; §2.2.1 (l. 531-533) ; §3.1 ligne `providers/index.ts`
  (l. 1323).
- **Preuves** :
  - L'essai dispense `index.ts` en entier. Or `index.ts` tient `ctx.secrets` (`providers/index.ts:35`) et peut le remettre au
    moteur des questions sans qu'aucun des quatre noms surveillés n'apparaisse dans `ask-service.ts`.
  - `src/core/providers/**` n'est pas parcouru, alors que `readBoundSecret` y est exporté (`secret-binding.ts`) et que s'y trouvent
    `ask.ts`, `consent.ts` et `answer.ts`.
  - Ni T0p ni T1 ne listent `providers/index.ts`, qui doit remettre `AssistantGateway` au moteur. Ce branchement dépend de la forme
    réelle d'`ap-T0`, et la fiche ne le dit pas.
- **Correction attendue** :
  - Vérifier aussi que `ctx.secrets` n'apparaît qu'à la construction de `ProviderService` ; interdire les imports de `app/secrets` et
    de `secret-binding` hors de `service.ts` ; parcourir `src/core/providers/**`.
  - Nommer la tranche qui branche la passerelle, et son fichier.

###### 5. Mineur : le défaut (c) de la v8 n'est réglé que pour T0

- **Sections** : §2.7 ligne « Précisions d'accès » (l. 759) ; T8 (l. 1105-1107) ; essais de T9 (l. 1126-1132), T14 et T15 ;
  §3.1 (l. 1343).
- **Preuves** :
  - `access-precisions-m.test.ts` est fermé à la session. Pourtant T6, T9, T14 et T15 ajoutent des lignes de catalogue.
  - Aucun essai ne fige leur nature ni leur portée. Une ligne `askPropose` de nature `read`, ou de portée espace, passerait les essais
    de T9 (le refus « par proposition » porte sur l'écriture de service, pas sur la méthode). Même constat pour
    `assistantProposals.publish` et `dataSettings`.
- **Correction attendue** : dans l'essai `providers-*` de chaque tranche, vérifier `status`, `nature` et `target.kind`
  (comme `access-precisions-m.test.ts:74-75`), avec le refus d'un préréglage qui n'a pas le droit.

###### 6. Mineur : `askRuns` sans `projectId`, contenu de la liste non écrit (risque de fuite entre comptes)

- **Sections** : §2.2.1, « Avertissements de la trace » (l. 501-503) ; AC-9 (l. 292-297) ; essai T1 (l. 1006-1008).
- **Preuves** :
  - Précédent : sans `projectId`, `providers.runs` rend les traces de tous les projets (`service.ts:1070-1080`), et `filterResult`
    n'en retire que les propositions (`access/service.ts:1039-1047, 1321-1330`).
  - La fiche ne dit pas si une ligne d'`askRuns` porte `projectId` ou `by_name`, ni si les traces des projets que l'appelant ne lit
    pas sont exclues. Sur un poste partagé, Basile pourrait lister l'activité d'Alix sur un projet que seule Alix lit.
- **Correction attendue** : écrire la règle. Sans `projectId` : traces de l'assistant Administration et des projets lus en entier
  seulement, et jamais l'identifiant d'un projet non lu. Ajouter l'essai dans T1.

###### 7. Mineur : R-INV, T14 ne classe pas ses deux méthodes non captées

- **Sections** : §2.1 point 10 (l. 378-380), T14 « Fichiers » (l. 1186-1188).
- **Preuves** :
  - À partir de T15, `providers` déclare une table répliquée : chaque méthode non captée doit alors être classée,
    « une entrée par méthode » (`sync-documents.md:1603-1606`).
  - T14 vient après T15 et ajoute `providers.askDrafts` et `providers.discardAskDraft`, mais ne classe que
    `assistantProposals.publish`. Si T1c est déjà intégrée, l'inventaire devient rouge.
- **Correction attendue** : ajouter dans T14 les entrées `'no-replicated-effect'` des deux méthodes, ou bien écrire que T1c les classe.

###### 8. Mineur : `drafts_diverged` affirme des faits que le poste ne sait pas

- **Section** : §2.6 point 5 (l. 705-709).
- **Preuves** :
  - Scénario : la publication est `pending` quand le projet quitte le poste, puis passe `local` / `out-of-scope`
    (`realign.ts:856-862`). Elle avait en fait été appliquée au point sans accusé, et un autre poste a accepté une des
    propositions. Au retour du projet, la proposition est présente et acceptée dans la copie servie.
  - Le poste refuse alors avec « déjà été traitée sur ce poste alors que sa publication n'a pas été acceptée par le point », deux
    affirmations fausses. Le conseil « relancez la demande » recrée des propositions sous de nouveaux identifiants, donc des doublons.
- **Correction attendue** : message neutre, conseil de vérifier l'onglet Propositions avant de relancer, et cas ajouté aux essais de
  T14.

###### 9. Mineur : provenance non vérifiable au point, limite non écrite

- **Sections** : §2.6 points 6 et 7 ; §2.11.
- **Preuves** :
  - Au rejeu, `assistantProposals.publish` ne lit aucun brouillon (l. 710). Le point crée donc des propositions marquées
    `sourceKind: 'ai'`, avec la mention fixe, à partir des seuls paramètres. Un poste modifié peut ainsi publier des propositions
    « de l'assistant » qui n'en viennent pas.
  - O-1 ne vise que `proposals.create`.
- **Correction attendue** : écrire la limite au §2.11 et l'adosser à O-1 (D-08 reste tenue : l'acceptation reste humaine).

###### 10. Mineur : citations et inexactitudes

- §2.7 (l. 756) cite la convention de `connecteurs-familles` au « §3.4 ». La phrase citée est à la l. 3136, qui appartient au §3.5
  (le §3.4 commence l. 3029, le §3.5 l. 3102). Le renvoi « registre l. 488-489 » vise en fait la l. 492 (« entrée de l'intégrateur,
  une tranche à la fois »).
- « 15 fichiers qui appellent `providers.enable` » (l. 45, 608, 967-968) : il y en a 16 à la tête, dont
  `tests/e2e/recordings-micro.spec.ts`. Le « restent verts sans modification » de T3 doit le couvrir.
- `recordings.test.ts` est ambigu : il existe sous `tests/unit` et sous `tests/integration`. La l. 938 citée est dans
  `tests/integration`.
- La liste de rejeu de T0p omet `tests/integration/providers-access.test.ts` et `tests/unit/providers-textes.test.ts`.
- La justification « UC08-PERIMETRE : « sécurité d'abord » » (l. 926-927) étend la décision. Elle ordonne le périmètre de
  `uc08-visibilite`, pas un ordre entre fiches. À marquer [P].
- `MIGRATIONS_FINGERPRINTS_OUT` donne trois empreintes : SQL, lectures et texte (`migrations-frozen.test.ts:297-301`, tables
  `INTEGRATED_READS` l. 244 et `INTEGRATED_SOURCES` l. 264). Le §2.7 et le §11 parlent d'« l'empreinte » au singulier.
- §11 (l. 1852) : « Commit : à venir » est devenu `2ed0bf2c`.

###### 11. Mineur : P-1, fonctions UC41.* toujours à COORD

- **Section** : §11, « Mises à jour du registre proposées » (l. 1855).
- **Preuves** : les six fonctions UC41.* sont « COORD | `claude/cool-curie-c6snmd` | prévu » (registre l. 203-208), alors que la
  session AP les construit sur sa branche dès T0p. P-1 : « Une fonction qui change de mains change de ligne. »
- **Correction attendue** : demander leur transfert à AP, ou écrire que COORD en reste responsable et que AP construit pour elle.

---

##### Synthèse

**Vérifié** (lecture à `84004abf` ; fiche au commit `2ed0bf2c`) :
- **Décisions** : D1 à D9, Q-RO, Q-PART, D-AP-1/D-AP-2, Q-CF-C, Q-RO-IA, UC08-PERIMETRE, D-SD-4, D-SD-9, D-UC08-2 et D-UC08-5 sont
  cités mot pour mot. Comparaison faite par script contre `DECISIONS.md` ; numéros de ligne exacts.
- **Citations de code** : une cinquantaine de numéros relus, tous exacts, notamment :
  - `providers/service.ts:213-227, 479-489, 613-633, 654-702, 778-792, 806-810, 820-821, 1021, 1070-1081` ;
  - `sync/service.ts:515-527, 837-853, 1009-1041, 1698-1704, 1956-1975, 2400, 2559-2562, 2666-2667` ;
  - `realign.ts:849-866, 960` ; `journal.ts:59, 76, 80` ; `contracts/api/sync.ts:97-104, 138` ;
  - `catalog.ts:64, 93, 419-430, 457, 458, 487, 492, 513` ; `decision.ts:52-63, 224-235` ; `reach.ts:61-65` ; `targets.ts:141-142` ;
  - `access-precisions-m.test.ts:21-85` ; `access.test.ts:108` ; `recordings/shares.ts:20-21, 817, 884, 902, 1210-1220` ;
    `authority.ts:1289` ;
  - registre l. 90, 203-208, 264, 505-506, 539-556, 654, 656.
- **P-8** refait après `git fetch --all --prune` : 16 branches d'`origin` non ancêtres de la tête, dont la nouvelle
  `claude/chantier-cf-connecteurs` à `5500afbd`. Aucune ne touche `providers`, `access/catalog`, `migrations-frozen`, `access.test`,
  `access-precisions`, `AssistantsTab`, `ProvidersPage` ni `partial-write`.

**Bon dans la v9** :
- les sept défauts de la v8 sont traités ;
- R-TIT s'appuie désormais sur le bon modèle (`sendingHolder` / `node()`), avec un essai qui échoue si la règle lit `token_account` ;
- le cas `in-point-state` est corrigé et essayé ;
- le critère « prête » est élargi aux autres fiches ;
- la zone de la session et les fichiers hors zone sont recensés (O-11 à O-15) ;
- la section « Livraisons à intégrer » est présente ;
- l'ordre après T0 est cohérent entre §3.1, §4.3 et les tranches, sans dépendance circulaire ;
- la clé ne sort jamais de `service.ts` dans la conception de T0p.

**Ce qui empêche l'approbation** : le seul défaut majeur, I-AP-1. La fiche fixe elle-même, contre la lettre de Q-RO-IA et contre son
propre §2.1 point 8, qu'un rédacteur partiel garde l'assistant Administration. C'est une interprétation contestable d'une décision du
propriétaire : elle doit devenir une question au propriétaire, posée par la session AP, et l'état restrictif doit s'appliquer en
attendant.

**À corriger aussi** :
- le chevauchement avec le chantier M est plus large que O-11 ;
- la fiche n'a pas de section « Fichiers attribués », ce qui aveugle le contrôle automatique ;
- T0p est dite bloquée par « rien », alors qu'il lui faut O-11 et O-13 ;
- T0p a deux essais à revoir (empreinte, non-régression Q-RO-IA) et un ordre de contrôles à préserver.

**Ne bloquent pas** : T17 (prête dès `ap-T0` intégrée) et la conception de T0p sur le fond. **Non vérifié** : le contenu réel
d'`ap-T0`, qui n'est sur aucune branche poussée ; je n'ai lancé ni sonde ni essai.

### 9.12 Ce qui avait changé de la v9 à la v10 (ancien §0 de la v10), reproduit

1. **Défaut majeur de la relecture de la v9 (I-AP-1)** : la session a posé la question au propriétaire, qui a tranché.
   **Q-AP-ADM [D]** (`docs/DECISIONS.md:216`) : « Autoriser » — option présentée : « Le refus ne vise que les demandes sur
   le projet. Camille garde l'assistant Administration si ses rôles le lui permettent, puisqu'il ne lit aucune donnée du
   projet Voirie. » L'interprétation I-AP-1 est supprimée ; la règle est au §2.2.1 point 1 bis ; T2 porte l'essai à deux
   faces qui fige la conduite (compte partiel admis, aucune donnée de projet envoyée ni rendue) ; §2.11, §4.4, §5 et
   en-tête mis à jour.
2. **Mineurs de la relecture de la v9** (numérotés comme elle, 2 à 11 ; réponses au §10.1) :
   - (2) **zone de M et P-4** : O-11 couvre désormais les fichiers attribués de la fiche M
     (`docs/chantiers/M-fournisseurs.md:152-168`) et l'en-tête du contrat ; O-11, O-13 et la nouvelle O-16 sont
     **bloquantes** ; T0p et les tranches suivantes en dépendent (règle des demandes bloquantes, §3 ; §4.3). Zone de
     la session écrite au format de `check-overlaps`, mais **inactive** (titre « Zone proposée… ») : active, elle ferait
     passer le contrôle à « chevauchement à résoudre » (régressions de CH-57 et CH-58 entre AP et M) tant que la fiche M
     n'est pas mise à jour ; la coordination l'active dans le même commit que l'acte O-11 (AC-21, §11) ;
   - (3) **T0p** : la clé n'est plus lue à l'ouverture mais au premier `build` (ordre des erreurs de `prepare` gardé, essai
     dédié) ; essai d'empreinte qui peut échouer (aperçu normalisé sans identifiants aléatoires, empreinte recalculée par
     la formule de `service.ts:689`) ; essai de non-régression Q-RO-IA porté par T0p, rejoué par T3 ; T1 ne le porte plus ;
   - (4) **confinement de la clé** : essai élargi à `src/core/providers/**`, aux imports d'`app/secrets` et de
     `secret-binding`, et au seul passage de `ctx.secrets` dans `providers/index.ts` ; T0p nomme le branchement de la
     passerelle (`index.ts` ou constructeur d'`ask-service.ts`, selon `ap-T0`) ;
   - (5) **lignes de catalogue** de T6, T9, T14 et T15 vérifiées par l'essai `providers-*` de chaque tranche ;
   - (6) **`askRuns` sans `projectId`** : portée écrite (Administration et projets lus en entier seulement), essai dans T1 ;
   - (7) **R-INV** : T14 classe `providers.askDrafts` et `providers.discardAskDraft` (`'no-replicated-effect'`) ;
   - (8) **`drafts_diverged`** : message neutre ; cas de la copie servie au retour du projet essayé dans T14 ;
   - (9) **provenance au point** : limite écrite au §2.11, adossée à O-1 ;
   - (10) **citations** : convention de `migrations-frozen.test.ts` (`connecteurs-familles` §3.5 l. 3134-3136, registre
     l. 492) ; trois empreintes par migration ; 16 fichiers appellent `providers.enable` ;
     `tests/integration/recordings.test.ts:938` ; rejeu de T0p complété (`providers-access`, `providers-textes`) ; ordre
     E2-b avant T0p marqué [P] ;
   - (11) **P-1** : nouvelle demande bloquante O-16 (transfert des six fonctions `UC41.*` à AP, ou mention écrite que
     COORD en reste responsable et que AP construit pour elle).
3. **Taille** : T0p passe à 2 points [H] ; périmètre décidé 44 points (§7).
4. **T17** : son essai passe dans `tests/unit/access.test.ts` (fichier partagé de la ligne AP), hors des essais
   `providers*` que la fiche M s'attribue.
5. **Historique** : l'ancien §0 (v8 → v9) passe au §9.10 ; le texte de la relecture de la v9 est reproduit au §9.11 ; le
   §10 garde les réponses à la v8 (§10.2) sous les réponses à la v9 (§10.1) ; §11 : v9 = `2ed0bf2c`, ligne v10 « à venir ».

### 9.13 Texte du deuxième tour de relecture de la v10 (r2, 2026-10-20), reproduit

**Ce que j'ai relu.** La fiche est au commit `426aa066`. L'arbre de travail est propre et identique à ce commit (la v10 a été
commitée depuis la consigne, qui parlait d'une fiche non commitée sur `e9aec0ef`). Écart avec la v9 : `git diff 2ed0bf2c HEAD`.
J'ai aussi relu la décision Q-AP-ADM (`docs/DECISIONS.md:216`, commit `e9aec0ef`) et le code, inchangé depuis `84004abf`.

**Ce que j'ai lancé**, sans rien modifier dans le dépôt :
- `git fetch --all --prune` (références distantes seulement) ;
- `node scripts/controle/check-overlaps.mjs --statique` sur trois arbres, tous dans le dossier de travail :
  - le dépôt tel quel ;
  - une copie de la tête avec la section renommée « ## Fichiers attribués… » ;
  - une copie de `2ed0bf2c` (v9).
- une copie avec une section active réduite, pour vérifier la variante que je propose au défaut 1.

Les numéros de ligne de la fiche renvoient à `426aa066`.

##### Verdict : approuvée

Il n'y a ni défaut bloquant ni défaut majeur, et 6 défauts mineurs. Le défaut majeur de la r1 est levé : la session a posé la
question et le propriétaire a tranché (Q-AP-ADM). Les dix mineurs de la r1 sont corrigés, sauf le défaut 2, qui ne l'est qu'en
partie (voir l'avis sur P-4).

---

##### Avis demandé : la section « Zone proposée … à activer par la coordination », inactive, est-elle acceptable au regard de P-4 ?

**Réponse courte** : oui pour les chemins de M, à trois conditions. Mais pas telle quelle, parce qu'elle masque aussi les fichiers
de T17.

**Ce que j'ai mesuré** :

| Arbre | Code de sortie | Constats |
|---|---|---|
| Section inactive (tête) | 0 | note « AP : aucune section « Fichiers attribués » » ; seul changement par rapport à la v9 : `UC_PARTAGE UC-41` cite désormais AP (la puce `**UC**` est lue où qu'elle soit, `overlaps-lib.mjs:299`) |
| Section renommée « ## Fichiers attribués… » | 1 | 7 bloquants : régressions de CH-57 et CH-58, entre AP et M ; 13 « à examiner » nouveaux ; 1 information. Conforme à l'AC-21 |
| v9 (`2ed0bf2c`) | 0 | — |

**Pourquoi ce n'est pas contraire à P-4 pour les chemins de M** :
- P-4 interdit d'attribuer ou d'intégrer la partie concernée tant que le chevauchement n'est pas résolu. Une fiche qui décrit une
  zone n'intègre aucun code.
- La fiche rend O-11 bloquante pour toute tranche qui touche ces chemins (§3, règle des demandes bloquantes ; §4.3).
- Activer la section ne protège rien de plus que O-11. Cela rendrait seulement `npm run check` rouge pour tout l'assemblage,
  puisqu'une régression d'une entrée « résolu » bloque même si la puce est conditionnelle (`overlaps-lib.mjs:829-838`).
- Le chevauchement réel existe déjà de toute façon, entre la ligne AP du registre (l. 90) et la fiche M
  (`M-fournisseurs.md:152-161`). Le contrôle ne lit pas les zones des lignes du registre, seulement les fiches.

**Les trois conditions** :
1. **Le vert n'est pas une vérification.** Tant que la section est inactive, le contrôle rend un faux négatif pour AP. Au sens de
   P-3 et P-4, c'est une « vérification incomplète », et la fiche doit l'écrire dans ces termes. Elle le dit en substance
   (l. 91 : « C'est l'état réel (P-4) »), mais le §10.1 et le §11 disent l'inverse (défaut 2).
2. **L'activation doit être vérifiée avant la première tranche sur ces chemins.** Le moment A de T0p doit passer
   `check-overlaps --chantier AP` avec la section active. Aujourd'hui, l'activation n'est liée qu'au commit de l'acte O-11 (l. 83),
   et la règle des demandes bloquantes (l. 948-951) ne la contrôle pas.
3. **Rien de constructible avant O-11 ne doit être masqué.** C'est la condition qui manque (défaut 1).

---

##### Défauts

###### 1. Mineur : la section inactive masque aussi T17, et les chevauchements avec IDENTITE et K restent sans conclusion

- **Sections** : « Zone proposée » (l. 81-107), AC-21 (l. 381-395), T17 (l. 1436-1440), §4.3 ligne T17 (l. 1605), O-11 (l. 1786).
- **Preuves** :
  - T17 n'attend que O-16 (« sauf T17 », l. 1786 ; l. 1436, 1605). On peut donc la construire et l'intégrer avant O-11, c'est-à-dire
    pendant que la section est inactive. Or ses fichiers sont aussi attribués à deux chantiers actifs :
    - `src/core/access/catalog.ts` appartient à IDENTITE : chantier « actif » (registre l. 85), qui s'attribue `src/core/access/**`
      (`CORR-IDENTITE.md:11`). La conciliation ne visait que `ap-T0` : « attribution C-3 de `src/core/access/catalog.ts` à COORD
      pour `ap-T0` » (registre l. 254).
    - `tests/unit/access.test.ts` appartient à K : chantier « actif » (registre l. 68), qui s'attribue
      `tests/unit/access*.test.ts` (`K-collaboration.md:241`).
  - Avec la section active, le contrôle relève ces deux recouvrements en « à examiner ». L'AC-21 les énumère (l. 390-393) sans les
    conclure, alors que la consigne de revue exige « une conclusion écrite » pour chaque constat « à examiner ».
  - La fiche traite donc M en demande bloquante (P-4), mais pas IDENTITE ni K, pour une situation de même nature.
  - Le déplacement de l'essai de T17 dans `access.test.ts` (l. 1439-1440 : « hors des essais `providers*` que la fiche M
    s'attribue ») sort d'une zone attribuée pour en entrer dans une autre, sans le dire.
- **Correction attendue** :
  - Scinder la section en deux.
    - Une section active « ## Fichiers attribués (session AP, UC-41) », limitée à ce qui n'attend pas O-11 : la fiche,
      `src/core/access/catalog.ts` et `tests/unit/access.test.ts`, avec des puces conditionnelles (« seulement les lignes des
      tranches »).
    - Le reste dans la section inactive.
    - Vérifié sur une copie dans le dossier de travail : code 0 ; IDENTITE, K et les six `UC41.*` deviennent visibles en
      « à examiner ».
  - Conclure par écrit les recouvrements avec IDENTITE et K. Soit la ligne AP « partagés, une tranche à la fois » suffit, et il faut
    dire pourquoi M est traité autrement ; soit il faut une demande à la coordination dans la colonne de T17.
  - Inscrire les conditions 1 et 2 de l'avis ci-dessus.

###### 2. Mineur : incohérences internes laissées par le renommage tardif de la section

- **Preuves** :
  - §10.1 ligne 2 (l. 2314) : « Section « Fichiers attribués » ajoutée […] `check-overlaps --statique` voit désormais la zone et rend
    « chevauchement à résoudre » ».
  - §11 (l. 2376-2381) : « → « chevauchement à résoudre » (code 1) […] intégrer la v10 sans l'acte O-11 sur la fiche M rend
    `npm run lint:overlaps`, donc `npm run check`, rouge […] à défaut, garder la v10 sur la branche AP ».
  - Ces deux passages contredisent la l. 83 (« `npm run lint:overlaps` reste vert ») et la l. 384 (« sous son titre inactif, le
    contrôle rend code 0 »). J'ai vérifié : code 0. La coordination reçoit donc deux consignes d'intégration opposées.
  - La l. 87 (« le recouvrement avec la fiche M est désormais visible ») et les l. 88-92, écrites au présent, ne valent qu'une fois
    la section activée.
  - Le §5, « Hors décision » (l. 1722), parle des « puces conditionnelles de la section « Fichiers attribués » », titre qui
    n'existe plus.
  - La ligne « Fiche v10 » du §11 dit « à venir » : c'est `426aa066`. L'en-tête (l. 11-12) donne la tête `e9aec0ef`.
- **Correction attendue** : réécrire le §10.1 ligne 2 et le §11 pour l'état inactif. Le résultat est code 0, avec la note « AP :
  aucune section », soit une vérification incomplète. Le résultat de l'essai activé est à citer comme tel. Corriger aussi le §5 et
  le commit.

###### 3. Mineur : T3 contrôle l'accord « dans `openAssistant` », qui ne connaît pas les genres de la demande

- **Sections** : §2.2.1 (l. 589-598), §2.7 ligne `AssistantGateway` (l. 836), T3 (l. 1076-1077).
- **Preuves** :
  - `openAssistant(configId)` ne reçoit que la connexion. Or `consentCovers(accord, assistant, tâche, source?)` (l. 678-679) exige
    l'assistant, la tâche et les genres de cette demande.
  - Pour `prepare`, le genre `meeting.transcription` dépend de `recordingGuard` (`providers.ts:128-138`).
  - Pour le moteur des questions, les genres de T15 et T18 (classes et sources « laissées cochées à l'envoi », l. 636-639) ne sont
    connus qu'après l'assemblage du contexte, donc après `openAssistant`.
  - Tel qu'écrit, le contrôle de T3 ne peut pas porter sur ces genres. Si on l'ajoute dans `openAssistant`, il passe aussi avant les
    contrôles du projet (l. 663-673), à l'inverse de ce que T0p vient d'établir pour la clé.
- **Correction attendue** : définir dans T3 un contrôle `checkConsent(connexion, assistant, tâche, genres)`, appelé après
  l'assemblage du contexte et avant le premier `build`, et relu par `stillCurrent`. Garder `openAssistant(configId)` sans accord.

###### 4. Mineur : l'essai Q-AP-ADM de T2 nomme mal les droits, et son rejeu par RO-2 n'est pas transmis à `uc08-visibilite`

- **Sections** : T2 (l. 1144-1155) ; §6, points ouverts.
- **Preuves** :
  - Le rôle de Camille porte « Envoyer une demande à un assistant » (l. 1145, 1153). C'est le libellé de `providers.run`
    (`catalog.ts:423`), pas celui de `providers.ask` ni de `providers.askPreview`, dont T0 fixera le libellé.
  - Construit à la lettre, avec la capacité `providers.run`, l'essai refuserait la face « admise ». Construit avec le groupe
    `providers` en écriture, il passerait sans dire quel droit est essayé.
  - La l. 1154 met à la charge de « la seconde intégrée de T2 et de RO-2 » le rejeu par le dispatcher. Si RO-2 vient en second,
    c'est la session UC08 qui doit le faire. Aucune demande ne le lui transmet : rien au §6, pas d'O-xx vers `uc08-visibilite`
    (P-9 : « Une demande d'un chantier qui vise les fichiers d'un autre […] est recopiée […] dans la fiche du destinataire »).
- **Correction attendue** :
  - Nommer les capacités : `providers.askPreview` et `providers.ask` sur l'espace, et une lecture des méthodes. La face « refusée »
    retire `providers.ask` seul.
  - Ajouter une demande (O-17) à `uc08-visibilite` : « RO-2 rejoue `providers-admin-ask` (face Q-AP-ADM) si elle est intégrée
    après T2 ».

###### 5. Mineur : prémisse de Q-AP-ADM (« ne lit aucune donnée de projet ») non garantie par la conception ; question posée non tracée en entier

- **Sections** : §2.3 (l. 649-655), §2.2.1 point 1 bis (l. 533-539), T2 (l. 1148-1151), §4.4 (l. 1652).
- **Preuves** :
  - Le contexte de l'assistant Administration est décrit seulement comme « Versions publiées des méthodes (`methods.list`,
    `methods.get`) ». Ces méthodes rendent `projectCount`, « nombre de projets rattachés à cette version »
    (`entities.ts:94-95`), compté sur tous les projets du poste, Voirie compris (`core/methods.ts:44, 78`).
  - Elles rendent aussi `deprecation.by`, un nom de personne (`entities.ts:100`).
  - La recherche brute de T2 (nom, identifiant, références et titres de Voirie) ne peut pas détecter un compte de projets. Le
    propriétaire a autorisé « puisqu'il ne lit aucune donnée du projet Voirie » : c'est cette prémisse que la conception doit tenir.
  - Il n'y a pas de fuite vers Camille, car `methods.list` est déjà permise à toute portée (`catalog.ts:142`, `anyScope`). L'écart
    porte sur ce qui part chez le fournisseur.
  - Traçabilité : seule l'option retenue est au dépôt ; « Les autres options posées ne sont pas inscrites » (l. 1652). La session
    UC08 inscrit pourtant la question posée (branche `origin/claude/chantier-uc08-visibilite`, `DECISIONS.md`, entrées
    UC08-RJ-TOUS et suivantes).
- **Correction attendue** :
  - Lister les champs envoyés par T2 : définition publiée, clés, libellés ; ni `projectCount`, ni `deprecation`, ni auteurs.
  - Ajouter la valeur de `projectCount` à la recherche brute de T2.
  - Recopier au §4.4 la question telle que posée (options et recommandation), ou écrire qu'elle n'est pas retrouvable.

###### 6. Mineur : un cas de l'essai de portée d'`askRuns` ne peut pas échouer

- **Section** : T1 (l. 1126-1130).
- **Preuves** :
  - Le cas « Alpha retiré du poste par un réalignement → sa trace n'est plus rendue à Basile » est garanti par l'étape 6 du
    réalignement, pas par la règle d'`askRuns`.
  - `provider_runs` est une table propre au poste (`providers/index.ts:28`) et garde sa colonne `project_id` après 0003 (l. 978).
    L'étape 6 retire ses lignes d'un projet perdu (`realign.ts:960-964`).
  - La clause « ou qui n'est plus sur le poste » (l. 570) n'est donc jamais exercée.
- **Correction attendue** : retirer ce cas, ou le remplacer par un cas qui peut échouer. Par exemple : une trace de projet que la
  base garde mais que Basile ne lit plus en entier.

---

##### Défauts de la r1 : vérification de la correction

| r1 | Corrigé ? | Vérification |
|---|---|---|
| 1 majeur (I-AP-1) | **oui** | Question posée et réponse inscrite (`DECISIONS.md:216`, « Autoriser »), citée mot pour mot au §1.1, au §2.2.1 point 1 bis, au §4.2, au §4.4 et au §5. Essai à deux faces dans T2 ; §2.11 (l. 917-919) ; en-tête. La lecture « cible d'espace » est conforme à RO-2 (`uc08-visibilite.md:1162-1164`). Restent les défauts 4 et 5 |
| 2 (zone M, P-4) | **en partie** | O-11 étendue à la fiche M et à l'en-tête du contrat ; O-11, O-13 et O-16 bloquantes ; T0p « après T0, O-11, O-13, O-16 » (l. 1606). La section existe mais est inactive : le contrôle ne voit toujours pas la zone (code 0, note « aucune section »). Voir l'avis, et les défauts 1 et 2 |
| 3 (T0p) | **oui** | Lecture différée de la clé (l. 591-602), avec un essai d'ordre des erreurs qui suit l'ordre réel (`service.ts:658, 664, 676-677`). Empreinte : aperçu normalisé comparé à une référence, et recalcul par `checksumOf` (`util/hash.ts:9`, `service.ts:689`). Les deux peuvent échouer. Non-régression Q-RO-IA dans T0p (`providers-extraction-partielle`), rejouée par T3 |
| 4 (confinement) | **oui** | Parcours de `src/core/providers/**`, interdiction des imports d'`app/secrets` et de `secret-binding`, `ctx.secrets` limité aux l. 16-17 et 35. Les exceptions correspondent à l'état réel : seuls `index.ts:9,16,35`, `core/providers/index.ts:8` et `secret-binding.ts:29` nomment ces symboles hors de `service.ts`. Textes témoins négatifs. Branchement nommé (l. 608-611, §3.1) |
| 5 (catalogue) | **oui** | Lignes de T6, T9, T14 et T15 vérifiées (statut, nature, cible) avec le refus d'un préréglage. `presets.ts:21-24` exact |
| 6 (`askRuns`) | **oui** | Règle écrite (l. 564-570) et essai dans T1 ; un cas ne peut pas échouer (défaut 6) |
| 7 (R-INV) | **oui** | §2.1 point 10, fichiers et essais de T14, O-4 (g) |
| 8 (`drafts_diverged`) | **oui** | Message neutre (l. 784-790) ; essai « copie servie » dans T14 (l. 1381-1385), qui échoue si une proposition est recréée |
| 9 (provenance) | **oui** | §2.11 (l. 920-923), O-1 étendu |
| 10 (citations) | **oui** | §3.5 l. 3134-3136, registre l. 492, trois empreintes (l. 126, 244, 264, 297-301), 16 fichiers, `tests/integration/recordings.test.ts:938`, rejeu complété, E2-b marqué [P], v9 = `2ed0bf2c` |
| 11 (P-1) | **oui** | O-16 bloquante, avec deux options et une recommandation |

##### Synthèse

**Vérifié** :
- Q-AP-ADM est citée mot pour mot partout, et la règle qui en sort lui est fidèle.
- Les nouveaux numéros cités sont exacts, notamment :
  - `DECISIONS.md:216` ;
  - `overlaps-lib.mjs:290-310, 821-837` ;
  - registre l. 573-574 (CH-57, CH-58), `M-fournisseurs.md:152-161` ;
  - `providers/index.ts:9, 16-17, 35`, `secret-binding.ts:29` ;
  - `service.ts:658-689`, `presets.ts:21-24`, `util/hash.ts:9`.
- Le résultat de l'AC-21 est reproduit : 7 bloquants, 13 « à examiner » et 1 information une fois la section activée ; code 0
  inactive.
- P-8 refait : 122 références `origin`, 17 non intégrées, aucune sur les fichiers de la fiche.
- La v13 de CF, sur sa branche, ne fait plus toucher `ProvidersPage.tsx` par CF-V, comme la fiche le dit.
- Totaux du §7 justes (14, 44).

**À corriger** :
- L'avis P-4 : la section inactive est acceptable pour les chemins de M, à condition d'être tenue pour une vérification incomplète
  et activée avant T0p. Elle ne l'est pas pour T17, dont les fichiers (`catalog.ts`, `access.test.ts`) sont aussi attribués à
  IDENTITE et à K et resteraient invisibles au contrôle. Une section active réduite à ces fichiers garde le code 0 et les rend
  visibles (défaut 1).
- Le §10.1 et le §11 contredisent l'état inactif (défaut 2).
- Plusieurs points de conception et d'essai : l'accord de T3 contrôlé dans `openAssistant` (défaut 3), les droits de l'essai
  Q-AP-ADM et son rejeu par RO-2 non transmis (défaut 4), `projectCount` dans le contexte de l'assistant Administration et la trace
  de la question posée (défaut 5), un cas d'`askRuns` qui ne peut pas échouer (défaut 6).

**Non vérifié** : le contenu d'`ap-T0`, qui n'est sur aucune branche poussée ; je n'ai lancé ni sonde ni essai.

### 9.14 Ce qui avait changé de la v10 à la v11 (ancien §0 de la v11), reproduit

La v10 (`426aa066`) est approuvée par le deuxième tour de relecture (r2), avec 6 défauts mineurs ; la v11 les traite
(réponses au §10.1), chacun relu au code de la tête :

1. **Zone et contrôle automatique** : une section **active** « Fichiers attribués » réduite à ce qui n'attend pas O-11
   (la fiche, `catalog.ts`, `access.test.ts`, puces conditionnelles) ; le reste de la zone demeure dans la section inactive
   « Zone proposée… ». Recouvrements avec IDENTITE (`CORR-IDENTITE.md:11`) et K (`K-collaboration.md:241`) conclus par
   écrit (AC-22), demande O-18. Le code 0 de `lint:overlaps` est écrit comme une **vérification incomplète** pour la zone
   inactive ; **contrôle d'activation** au moment A de T0p (`check-overlaps --chantier AP`, zone complète active), règle
   du §3. `npm run lint:overlaps` relancé : code 0 (§11).
2. **Cohérence** : §10.2 (réponses à la v9), §11 et §5 réécrits pour l'état réel (section inactive, code 0) ; §11 :
   v10 = `426aa066`, ligne v11 « à venir ».
3. **T3** : contrôle d'accord à part, `checkConsent(connexion, assistant, tâche, genres)`, appelé après l'assemblage du
   contexte et avant le premier `build`, relu par `stillCurrent` ; `openAssistant` ne contrôle aucun accord (§2.2.1, §2.7).
4. **Essai Q-AP-ADM de T2** : droits nommés (`providers.askPreview`, `providers.ask` sur l'espace, lecture des méthodes) ;
   face refusée sans `providers.ask` seul ; demande **O-17** à `uc08-visibilite` (P-9) pour le rejeu par RO-2.
5. **Prémisse de Q-AP-ADM** : champs envoyés par l'assistant Administration listés (§2.3) ; `projectCount`,
   `deprecation` (dont `deprecation.by`) et toute donnée tirée des projets exclus ; essai capable d'échouer (liste blanche
   des champs, compte de projets et nom de personne témoins). La question entière, avec ses options et la recommandation
   de la session, est citée au §4.4 (`DECISIONS.md:216`, complétée par `dd2a295c`).
6. **Essai `askRuns`** : le cas « Alpha retiré du poste » (garanti par l'étape 6 du réalignement) est remplacé par la perte
   de « Lire un projet » sur Alpha, que seule la règle d'`askRuns` garantit (T1).
7. **Historique** : l'ancien §0 (v9 → v10) passe au §9.12 ; le texte de la relecture r2 est reproduit au §9.13 ; le §10
   range les réponses de la plus récente à la plus ancienne (§10.1 r2, §10.2 r1, §10.3 v8).

### 9.15 Texte de la relecture de la v11 (r3, 2026-10-20), reproduit

**Ce que j'ai relu.** La fiche est au commit `a0c2629f`. L'arbre de travail est propre ; la branche
`origin/claude/chantier-ap-assistants` est au même commit. Écart avec la v10 : `git diff 426aa066 HEAD`. J'ai aussi relu
`docs/DECISIONS.md:216`, complétée par `dd2a295c`. Le code n'a pas changé depuis `84004abf`.

**Ce que j'ai lancé**, sans rien écrire dans le dépôt :
- `git fetch --all --prune` (références distantes seulement) ;
- `npm run lint:overlaps` ;
- `node scripts/controle/check-overlaps.mjs --statique` ;
- `check-overlaps --chantier AP`, deux fois : sans base, puis avec `--base origin/claude/cool-curie-c6snmd` ;
- une copie du dépôt dans le dossier de travail, pour essayer la correction proposée au défaut 1.

Les numéros de ligne renvoient à la fiche au commit `a0c2629f`.

##### Verdict : approuvée

Il n'y a ni défaut bloquant ni défaut majeur, et il reste 4 défauts mineurs, pour l'annexe. Les 6 mineurs de la r2 sont corrigés
dans le texte, et chaque correction est vérifiée au code. Deux corrections ont toutefois produit chacune un défaut nouveau : le
défaut 1 (section active et contrôle d'activation) et le défaut 2 (`checkConsent` et aperçu).

---

##### Mesures demandées

| Commande | Code | Résultat |
|---|---|---|
| `npm run lint:overlaps` | 0 | « aucun chevauchement trouvé » |
| `check-overlaps --statique` | 0 | 0 bloquant ; 131 « à examiner », contre 123 avant. Les 8 nouveaux : IDENTITE sur `src/core/access/**`, K sur `tests/unit/access*.test.ts`, six `FICHIER_ATTRIBUE_AILLEURS` sur les fonctions `UC41.*`. La note « AP : aucune section » a disparu. Conforme au §11 |
| `check-overlaps --chantier AP`, sans base | 2 | base retenue par défaut : `origin/devin/preparation-locale` ; 2 825 « bloquants » `HORS_ATTRIBUTION`. Résultat sans valeur |
| `check-overlaps --chantier AP --base origin/claude/cool-curie-c6snmd` | 2 | **1 bloquant** : « AP modifie `docs/DECISIONS.md`, hors de ses fichiers attribués » ; 9 « à examiner », les mêmes que ci-dessus plus `UC_PARTAGE` ; 2 informations (`MODIF_CONCURRENTE` sur `DECISIONS.md`, avec UC08 et SEC) ; 7 « vérifications non exécutées » (branches `codex/*` absentes, AC-5) |

---

##### Défauts

###### 1. Mineur, introduit par la v11 : le contrôle d'activation ne peut pas réussir tel qu'écrit, et `docs/DECISIONS.md` manque à la section active

- **Sections** : §3, « Contrôle d'activation » (l. 997-1002) ; « Fichiers attribués » (l. 67-83) ; T0p (l. 1074) ; §4.3,
  ligne T0p (l. 1679).
- **Preuves** :
  - La règle exige que `check-overlaps --chantier AP` rende « aucun chevauchement trouvé » (code 0), « sinon T0p n'est pas
    lancée ». C'est impossible aujourd'hui, pour trois raisons :
    - **Branches `codex/*` absentes.** Les 7 « vérifications non exécutées » sur les branches `codex/*` donnent toujours
      « vérification incomplète » (code 2). La fiche les sait illisibles (AC-5).
    - **Base par défaut.** Sans `--base`, le contrôle compare à `origin/devin/preparation-locale` et rend 2 825 constats.
    - **`docs/DECISIONS.md`.** Depuis que la fiche a une section active, le contrôle vérifie aussi `HORS_ATTRIBUTION`
      (`overlaps-lib.mjs:688-690`, seulement quand des puces existent). La branche AP modifie `docs/DECISIONS.md` (`e9aec0ef`,
      `dd2a295c`), ce que le propriétaire permet : chaque session inscrit ses réponses « dans sa seule section »
      (`DECISIONS.md:187-190`). La section active ne le déclare pourtant pas.
  - Conséquences :
    - Le moment C de cette intégration (fiche et `DECISIONS.md`) rendra un bloquant.
    - Chaque nouvelle réponse inscrite par la session le rendra de nouveau.
    - À la lettre, T0p ne serait jamais lancée.
- **Correction attendue** :
  - Ajouter à la section active la puce « `docs/DECISIONS.md` : seulement la section « Assistants (session AP) », réponses
    du propriétaire mot pour mot ». Essayé sur une copie : `--statique` rend toujours code 0, sans aucun constat nouveau.
  - Écrire la commande exacte : `check-overlaps --chantier AP --base origin/claude/cool-curie-c6snmd`.
  - Écrire le critère attendu : aucun bloquant concernant AP ; « vérification incomplète » admise seulement pour les branches
    `codex/*` de l'AC-5, relevée par la revue.

###### 2. Mineur, introduit par la v11 : `checkConsent` ne connaît pas le genre « transcription » à l'aperçu, et l'effet sur les aperçus n'est pas écrit

- **Sections** : §2.2.1 (l. 620-627) ; T3 (l. 1122-1148).
- **Preuves** :
  - La fiche dit que `prepare` « connaît `meeting.text` ou `meeting.transcription` selon `recordingGuard` »
    (`contracts/api/providers.ts:128-138`), et l'essai de T3 l'utilise : « genre tiré de `recordingGuard`, connu avant
    `checkConsent` » (l. 1143-1144).
  - Or `recordingGuard` n'existe que sur `providers.run`. `providers.preview` prend `assistantInput` seul
    (`providers.ts:118`), et `recordings.previewExtraction` l'appelle sans garde (`recordings/service.ts:1321, 1332`).
  - À l'aperçu d'une extraction, `checkConsent` ne contrôle donc que `meeting.text`. Avec un accord ancien (texte seul),
    l'aperçu passe et l'envoi est refusé : l'aperçu n'est plus exact quant à l'accord (§2.1 point 2).
  - Plus largement, puisque `checkConsent` passe « avant le premier `build` », `providers.preview`,
    `recordings.previewExtraction` et `askPreview` deviennent refusés quand l'accord ne couvre pas la demande. C'est un
    changement de comportement de l'aperçu, qu'aucun essai ne décrit.
  - Signature incohérente : `stillCurrent(connection)` à la l. 617, `stillCurrent(connection, demande)` à la l. 627.
- **Correction attendue** :
  - Dire ce que fait l'aperçu :
    - soit il signale l'accord manquant sans refuser ;
    - soit il refuse, et le genre de la transcription est alors connu à l'aperçu, par un marqueur additif du contrat
      `providers.preview`, à faire passer par O-12.
  - Ajouter l'essai : aperçu puis envoi d'une extraction avec un accord texte seul.
  - Unifier la signature de `stillCurrent`.

###### 3. Mineur : liste blanche de l'assistant Administration presque complète, mais deux portes restent et la limite est surestimée

- **Sections** : §2.3 (l. 683-696), §2.11 (l. 960-962), T2 (l. 1193-1226).
- **Preuves** :
  - **Champs de méthode.** La liste exclut bien `projectCount` (`methods.ts:44, 78`), `deprecation`, les dates, `checksum`,
    les brouillons et les versions dépréciées. `origin` est une énumération (`method.ts:482`). Aucune API ne fabrique de
    méthode à partir d'un projet (`core.ts:83-104`). Aucun autre champ de `MethodVersionSummary` ne compte ni ne nomme un
    projet.
  - **Champs d'espace.** Le contexte n'en reçoit aucun, ni nom d'espace, ni comptes, ni journal (§2.3).
  - **Première porte : `definition.modules`.** C'est un enregistrement ouvert, `z.record(z.string(), z.unknown())`
    (`method.ts:474`). Seuls `finance`, `meetings` et `risks` y ont un schéma (`core/*/config.ts`). La liste blanche s'arrête
    aux clés du premier niveau et envoie ce bloc en entier, quel qu'en soit le contenu.
  - **Seconde porte : les textes libres.** `name`, `description` (5 000 caractères, `method.ts:451-452`), les libellés et les
    valeurs littérales des conditions et défauts (`method.ts:74, 99-102, 163`) sont écrits par l'administrateur et peuvent
    nommer un projet, par exemple une méthode « Voirie 2026 ». La conception tient « aucune donnée tirée d'un projet par le
    code ». Le §2.11 promet pourtant davantage : « cet assistant ne lit ni ne rend aucune donnée de projet » (l. 962).
  - **Témoins d'intégration.** « Zoé Témoin » et « Motif témoin Voirie » ne prouvent pas l'exclusion du champ
    `deprecation`. Une version publiée a toujours `deprecation: null` (`methods.ts:79-80`, remise à zéro à la remise en
    service, l. 409). Ces témoins ne peuvent donc échouer que si l'on envoie aussi les versions dépréciées. La preuve de la
    liste blanche est l'essai unitaire, qui est bien construit.
- **Correction attendue** :
  - N'envoyer de `modules` que les blocs de modules connus, relus par leur schéma, et écarter les clés inconnues.
  - Écrire au §2.11 : « aucune donnée tirée des projets ; les textes de configuration écrits par l'administrateur partent
    tels quels ».
  - Dire que les témoins de dépréciation vérifient le filtre des versions, pas celui des champs.

###### 4. Mineur : la demande O-17 ne demande pas à `uc08-visibilite` de retirer ses renvois à I-AP-1

- **Section** : O-17 (l. 1906-1910).
- **Preuves** : la v17 de `uc08-visibilite`, en brouillon sur sa branche `origin/claude/chantier-uc08-visibilite`
  (`780de184`), renvoie encore « pour l'assistant Administration » à « I-AP-1, v9 », aux l. 268-269, 1132, 1388 et 1493.
  I-AP-1 est supprimée depuis la v10 et remplacée par la décision Q-AP-ADM (`DECISIONS.md:216`).
- **Correction attendue** : compléter O-17 : remplacer I-AP-1 par Q-AP-ADM dans la fiche `uc08-visibilite`, en plus du rejeu
  de `providers-admin-ask`. Préciser aussi que la demande est à recopier dans la fiche **`uc08-visibilite`** (P-9) : « cette
  fiche » est ambigu.

---

##### Défauts de la r2 : vérification de la correction

| r2 | Corrigé ? | Vérification |
|---|---|---|
| 1 (T17 masquée ; IDENTITE et K) | **oui** | Section active réduite (l. 67-83) ; zone inactive tenue pour une vérification incomplète (l. 87-91, §3) ; AC-22 conclut les deux recouvrements avec des preuves exactes (`CORR-IDENTITE.md:11`, `K-collaboration.md:241`, registre l. 68, 85, 254) ; O-18 ; contrôle d'activation inscrit. `lint:overlaps` à 0. Mais le contrôle d'activation est impossible tel qu'écrit, et `DECISIONS.md` manque (défaut 1) |
| 2 (incohérences) | **oui** | §10.2 ligne 2, §11 et §5 réécrits pour l'état réel ; §11 : v10 = `426aa066` |
| 3 (accord de T3) | **oui** | `checkConsent(connexion, { assistant, task, kinds })` après le contexte, avant le premier `build` ; `openAssistant` sans accord ; essai d'ordre dans T3 (l. 1141-1144 : projet avant accord, accord avant la clé). Reste l'aperçu (défaut 2) |
| 4 (droits de l'essai, rejeu) | **oui** | `providers.askPreview` et `providers.ask` sur l'espace, plus `methods.list` et `methods.get` (`catalog.ts:142-143`) ; face refusée sans `providers.ask` seul ; O-17 (défaut 4) |
| 5 (prémisse de Q-AP-ADM, trace) | **oui** | Liste blanche au §2.3 ; essai unitaire d'égalité exacte des champs ; question entière et options à `DECISIONS.md:216`, citées mot pour mot au §4.4 (vérifié par script : toutes les citations y figurent) ; la recommandation « Refuser » est tracée. Restent deux portes (défaut 3) |
| 6 (essai `askRuns`) | **oui** | « Basile perd « Lire un projet » sur Alpha » : la trace reste en base, l'essai échoue si `projects.get` n'est pas relu ; la règle renvoie à l'étape 6 pour un projet parti (l. 588-590) |

##### Synthèse

**Vérifié** :
- Citations : `DECISIONS.md:216`, `entities.ts:85-107`, `methods.ts:44, 78-80`, `method.ts:446-476`, `catalog.ts:142-143, 423`,
  `providers.ts:128-138`, registre l. 68, 85, 90, 254.
- Q-AP-ADM est citée mot pour mot partout. La nouvelle remarque de la fiche est juste : l'exemple posé au propriétaire
  (« ajouter un rôle à un compte ») sort du périmètre de D2.
- P-8 refait : 122 branches d'`origin`, 17 non intégrées, aucune sur les fichiers de la fiche, ni sur `CORR-IDENTITE.md` ou
  `K-collaboration.md`. La branche UC08 est passée à `780de184` (v17 en brouillon, qui place E2-b avant T0p, dans le sens de
  O-13).

**Réponses aux trois points demandés** :
- **Liste blanche** : elle tient la prémisse pour tout champ calculé ou tiré d'un projet. Restent le bloc ouvert `modules` et les
  textes libres de l'administrateur (défaut 3).
- **`checkConsent`** : l'ordre connexion, projet, accord, clé est juste et essayé. L'aperçu ne connaît pas le genre
  « transcription » (défaut 2).
- **Section active** : `lint:overlaps` et `--statique` rendent 0 et voient désormais T17. Mais `--chantier AP` relève
  `docs/DECISIONS.md` en bloquant, et le contrôle d'activation exige un code 0 inatteignable (défaut 1).

**Non vérifié** : le contenu d'`ap-T0`, qui n'est sur aucune branche poussée ; je n'ai lancé ni sonde ni essai de produit.

# J. Réponses aux relectures (ancien §10)

## 10. Réponses aux relectures

### 10.1 Notes du constructeur d'`ap-T0` et mineurs de sa relecture : traitement de la v12

Source : `docs/chantiers/controle/notes/2026-10-20-notes-constructeurs.md:80-104` (section « assistants-projet-admin »,
`ap-T0` intégrée `2f9d3406`) : onze notes de fiche (l. 86-96 ; la consigne de la coordination en annonçait dix) et quatre
mineurs de la relecture (l. 100-103). Chaque note a été relue au code de la tête `25da0a15`.

| # | Note | Verdict | Vérification et traitement |
|---|---|---|---|
| N1 | §2.2.1 : décrire `RunLedger` tel que livré | **reportée** | [V] `service.ts:147-254, 1173-1225`. §2.2.1 réécrit (« Échec du fournisseur et registre des envois ») ; « T1 : Pas `service.ts` » reste vrai, et T2 non plus n'en a pas besoin |
| N2 | §2.7, ligne `RunLedger` | **reportée** | §2.7 : « registre des envois : connexion, requête avec clé liée à l'adresse, envoi, relecture, épuration, `insertRun`, `recordFailedRun` (extrait de `run()`) » ; ligne `AssistantGateway` retirée |
| N3 | §2.7, paramètres de T0 | **reportée** | [V] contrat l. 85-117 (`askPerimeter` l. 92-98). §2.7 et §3 T0 : `perimeter` 1 à 50 types, strict, élargi par T15 et T18 ; `question` obligatoire partout, `project.status` compris [C] |
| N4 | §2.4 et §2.7, clés écrites ; `source` pour T3 | **reportée** | [V] `ask.ts:17-26, 44-56` ; `consent.ts:89-99` (pas de source → `null` → faux). §2.4 ; T3 passe `transcription` avec `recordingGuard`, `text` sinon ; aperçu : §2.4 |
| N5 | §2.4, genres par tâche | **reportée** | [V] `ask.ts:46-55`. Phrase ajoutée au §2.4 |
| N6 | §2.2.1, compteurs d'`askRuns` | **reportée** | [V] contrat l. 391-403 : `counts { sentChars, warnings, proposals }`, `errorKind` seul, aucun nom d'auteur. §2.2.1 corrigé (la v11 disait « nom de l'auteur ») |
| N7 | §3 T0 : chemin d'`access-precisions-m`, contrôle strict ; `contexts/*` au §4.1 | **reportée** | [V] `tests/integration/access-precisions-m.test.ts:42-45, 82-88`. §3 T0 (fichiers livrés) ; §4.1 renvoie au §3 T0, qui liste `contexts/{types,index,project,admin}.ts` |
| N8 | §3 T0, migration 0003 | **reportée** | [V] `migrations.ts:100-139` (contrainte l. 129) ; `service.ts:878-879`. §3 T0 |
| N9 | §3 T0, essais | **reportée** | [V] lecture des quatre essais et rejeu sur une copie (48 essais verts). §3 T0 |
| N10 | T4 : cases d'accord et `askAssistants` dès T0 | **reportée, avec une règle** | [V] `service.ts:306` (`catalog()` rend `askAssistants`) ; `providers-run-ledger.test.ts:283`. Règle [P] : une case seulement pour un assistant dont le moteur est intégré ; T4 dépend de T1 et T2 (§2.4, §3 T4, §4.3) |
| N11 | §3.1, ordre d'`access-precisions-m` : T0 → T8 | **non reprise** | [V] §3 T8 : « T8 ne modifie plus ce fichier » depuis la v9 ; contrôle strict de T0 (l. 82-88). Écrit au §3.1 |
| m1 | Épuration de `kept` non essayée (défaut L3) | **confirmé ; dans T0p** | [V] rejeu sur une copie : avec `const kept = raw.kept` (`service.ts:1158`), `providers-run-ledger` et `providers-message-garde` restent verts (23 sur 23). Essai de T0p avec la clé dans `kept` (`protocols.ts:109`) |
| m2 | `notSent` : union discriminée | **confirmé ; dans T0p** | [V] contrat l. 374 ; `contexts/types.ts:40` ; aucun producteur. Union dans T0p, avant T1 ; essai de type (`@ts-expect-error`) |
| m3 | Commentaire de `runLedger()` inexact ; consigne sur `spec` | **confirmé ; dans T0p** | [V] l. 1174-1175 ; `providers-run-ledger.test.ts:217`. Commentaires dans T0p ; règle au §2.2.1 |
| m4 | Coordination : chemin au registre ; journal des contrats | **fait par la coordination** | [V] registre l. 574 (`tests/integration/access-precisions-m.test.ts`) ; `docs/CONTRACTS.md:429` (ligne du 2026-10-20 pour T0) |

### 10.2 Relecture de la v11 (r3, 2026-10-20) : réponses de la v12

Relecture de la v11 (commit `a0c2629f`) : **approuvée**, 4 défauts mineurs, aucun bloquant ni majeur (texte au §9.15).
Chaque défaut a été relu au code et aux documents de la tête `25da0a15`, après `ap-T0`.

| # | Gravité | Défaut | Verdict | Vérification et traitement |
|---|---|---|---|---|
| 1 | mineur | Contrôle d'activation impossible tel qu'écrit ; `DECISIONS.md` absent de la section active | **confirmé ; corrigé** | Puce `DECISIONS.md` ajoutée par le relecteur (`58d17949`), gardée. §3 : commande exacte `check-overlaps --chantier AP --base origin/claude/cool-curie-c6snmd` ; la commande lit la fiche poussée (`check-overlaps.mjs:249-264`) ; critère « aucun bloquant concernant AP » ; « vérification incomplète » admise seulement pour les branches `codex/*` de l'AC-5 et pour une branche de session pas encore poussée (SD) qui ne passe avant la tranche sur aucun fichier de la table. Résultat v12 : code 2, 0 bloquant, 8 vérifications non exécutées (7 `codex/*`, SD) (AC-21, §11) |
| 2 | mineur | `checkConsent` ne connaît pas la transcription à l'aperçu ; effet sur les aperçus non écrit ; signature de `stillCurrent` | **confirmé ; corrigé** | [V] contrat l. 158 (aperçu sans `recordingGuard`) et l. 168-178 ; `recordings/service.ts:1319-1332` ; `contracts/api/recordings.ts:354` ; deux formes historiques de `dataSent`, toutes deux avec les consignes fixes. §2.4 et T3 : l'aperçu refuse pour l'assistant et les genres fixes (comportement changé, décrit, aucun accord existant touché) et **signale** la source (`consentGaps`, ajout au contrat, sans toucher `recordings/service.ts`) ; l'envoi décide (source tirée de `recordingGuard`). Essai « aperçu puis envoi d'une extraction avec un accord texte seul ». `stillCurrent` n'existe plus : `unchanged(conn)` (livré) puis `checkConsent(accord, demande)`, une seule signature (§2.2.1) |
| 3 | mineur | Liste blanche : `modules` ouvert, textes libres, limite surestimée, témoins | **confirmé ; corrigé** | [V] `method.ts:451-452, 474, 74, 99-102, 163` ; `src/core/{finance,meetings,risks}/config.ts:102, 70, 82` ; `methods.ts:79-80, 409`. §2.3 : seuls les blocs `finance`, `meetings`, `risks`, relus par leur schéma ; autre bloc non envoyé, mention fixe ; textes de configuration envoyés tels quels. §2.11 : « aucune donnée tirée des projets ; les textes de configuration écrits par l'administrateur partent tels quels ». T2 : essai des blocs ; les témoins de dépréciation vérifient le filtre des versions, la liste blanche des champs est prouvée par l'essai unitaire |
| 4 | mineur | O-17 ne demande pas le retrait des renvois à I-AP-1 ; « cette fiche » ambigu | **confirmé ; corrigé** | [V] `origin/claude/chantier-uc08-visibilite` `df8988fc` (v17 en brouillon) : I-AP-1 l. 272, 1135, 1394, 1499 (la relecture citait 268-269, 1132, 1388, 1493 à `780de184`). O-17 (b) ajoutée ; recopie « dans la fiche `uc08-visibilite` » (§6) |

**Ce que je n'ai pas vérifié moi-même** : aucun essai de produit sur le dépôt. Sur une copie jetable : rejeu des essais
de T0, défaut L3 injecté, activation de la zone, simulation de la fiche M, contrôle `--chantier AP` de la fiche v12. Le
comportement de `checkEndpoint` pour l'adresse de l'essai des refus (lu au code, `endpoint.ts:47-48`, non essayé). Les
lignes de `access/service.ts` et de `core/proposals.ts`, changées depuis `84004abf` (`uc08-E2`) et citées au §1.2 et au §2,
ne sont pas relues (§1.2).

### 10.3 Deuxième tour de relecture de la v10 (r2, 2026-10-20) : réponses de la v11

Relecture de la v10 (commit `426aa066`) : **approuvée**, 6 défauts mineurs, aucun bloquant ni majeur (texte au §9.13).
Chaque défaut a été relu au code et aux documents de la tête `dd2a295c` avant traitement ; le code n'a pas changé depuis
`84004abf`.

| # | Gravité | Défaut | Verdict | Vérification et traitement |
|---|---|---|---|---|
| 1 | mineur | La section inactive masque aussi T17 ; recouvrements avec IDENTITE et K sans conclusion ; code 0 et activation non tenus | **confirmé ; corrigé** | [V] registre l. 85 (IDENTITE actif), l. 68 (K actif), l. 254 (C-3 de `catalog.ts` pour `ap-T0` seule) ; `CORR-IDENTITE.md:11` (`src/core/access/**`) ; `K-collaboration.md:241` (`tests/unit/access*.test.ts`) ; `overlaps-lib.mjs:300` (seule la première section « Fichiers attribués » est lue). Section active « Fichiers attribués » réduite à la fiche, `catalog.ts` et `access.test.ts` (puces conditionnelles) ; reste dans la section inactive. Recouvrements conclus (AC-22 : partage déjà inscrit à la ligne AP, aucun code en cours, constats « à examiner ») ; demande O-18. Code 0 écrit comme vérification incomplète pour la zone inactive ; contrôle d'activation au moment A de T0p (§3). `npm run lint:overlaps` : code 0 (§11) |
| 2 | mineur | §10.1, §11, §5 contredisent l'état inactif ; commit de la v10 | **confirmé ; corrigé** | §10.2 ligne 2 et §11 réécrits (section inactive : code 0 et note « AP : aucune section », vérification incomplète ; zone activée : code 1, mesure citée comme telle) ; §5 « Hors décision » ; §11 : v10 = `426aa066`, ligne v11 « à venir » ; en-tête : tête `dd2a295c` |
| 3 | mineur | Accord de T3 contrôlé « dans `openAssistant` », qui ne connaît pas les genres de la demande | **confirmé ; corrigé** | [V] `consentCovers(accord, assistant, tâche, source?)` (§2.4) ; `contracts/api/providers.ts:128-138` (`recordingGuard`) ; genres de T15 et T18 connus après le contexte (§2.2.2). `checkConsent(connexion, { assistant, task, kinds })` défini (§2.2.1), appelé après l'assemblage du contexte et avant le premier `build`, relu par `stillCurrent` ; `openAssistant` sans accord ; §2.7 et T3 alignés ; essai d'ordre dans T3 |
| 4 | mineur | Droits mal nommés dans l'essai Q-AP-ADM ; rejeu par RO-2 non transmis | **confirmé ; corrigé** | [V] `catalog.ts:423` (« Envoyer une demande à un assistant » = `providers.run`). T2 : capacités `providers.askPreview` et `providers.ask` sur l'espace, lecture des méthodes (`catalog.ts:142-143`) ; face refusée sans `providers.ask` seul (aperçu admis, envoi refusé). Demande O-17 à `uc08-visibilite` (P-9) |
| 5 | mineur | Prémisse de Q-AP-ADM non tenue (`projectCount`, `deprecation.by`) ; question posée non tracée | **confirmé ; corrigé** | [V] `entities.ts:94-95, 100` ; `backend/modules/core/methods.ts:44, 78-80` (compte sur tous les projets du poste) ; `method.ts:446-476`. §2.3 : champs envoyés par liste blanche ; `projectCount`, `deprecation`, dates, `checksum`, brouillons et versions dépréciées exclus. Essais de T2 : liste blanche exacte (unitaire) ; témoins `projectCount` = 7, « Zoé Témoin », « Motif témoin Voirie » absents (intégration). Question entière, options et recommandation de la session citées au §4.4 (`DECISIONS.md:216`, complétée par `dd2a295c`) |
| 6 | mineur | Un cas de l'essai de portée d'`askRuns` ne peut pas échouer | **confirmé ; corrigé** | [V] `providers/index.ts:28` (`provider_runs` propre au poste), `realign.ts:960-964` (étape 6 : lignes d'un projet perdu retirées). Cas remplacé : Basile perd « Lire un projet » sur Alpha, la trace reste en base mais n'est plus rendue, puis l'est de nouveau quand le droit revient (T1) ; la clause « ou qui n'est plus sur le poste » de la règle (§2.2.1) renvoie à l'étape 6 |

**Ce que je n'ai pas vérifié moi-même** : aucune sonde ni aucun essai de produit ; le contenu réel d'`ap-T0` ; la mesure de
la zone entière activée est reprise de l'arbre de travail de la v10 et de la relecture r2 (non refaite sur une copie) ;
le contrôle `--chantier AP` complet (branches, fusions à blanc) n'est pas lancé : il appartient au moment A de T0p.

### 10.4 Relecture hostile de la v9 (r1, 2026-10-20) : réponses de la v10

Relecture de la v9 (commit `2ed0bf2c`) : non approuvée, 1 défaut majeur et 10 mineurs (texte au §9.11). Chaque défaut a été
relu au code et aux documents de la tête `e9aec0ef` (fichier et ligne) avant traitement ; le code n'a pas changé depuis
`84004abf`.

| # | Gravité | Défaut | Verdict | Vérification et traitement |
|---|---|---|---|---|
| 1 | majeur | I-AP-1 : l'assistant Administration gardé au compte partiel par une interprétation [H] de Q-RO-IA, sans question au propriétaire | **confirmé ; question posée et tranchée** | La session a posé Q-AP-ADM le 2026-10-20 ; réponse inscrite à `docs/DECISIONS.md:216` : « Autoriser » (option : « Le refus ne vise que les demandes sur le projet. Camille garde l'assistant Administration si ses rôles le lui permettent, puisqu'il ne lit aucune donnée du projet Voirie. »). I-AP-1 supprimée. Citée mot pour mot au §1.1, §2.2.1 point 1 bis, §4.2, §4.4, §5. Essai à deux faces dans T2 (compte `partial` admis, recherche brute : aucune donnée de Voirie envoyée ni rendue ; assistant Projet refusé avec le message exact ; rôle sans le droit refusé ; rejeu par le dispatcher par la seconde intégrée de T2 et de RO-2). §2.11, en-tête (« 1 posée, répondue ; 0 ouverte »), §5 « Hors décision » mis à jour |
| 2 | mineur | Chevauchement avec M plus large qu'O-11 ; « non bloquant » contraire à P-4 ; zone AP invisible à `check-overlaps` ; T0p bloquée par « rien » | **confirmé ; corrigé** | [V] registre l. 70 (M actif) ; `M-fournisseurs.md:152-168` (contrat, trois zones `providers`, essais `providers*`, `tests/helpers/simulated/**`) ; `providers.ts:1-3` ; registre l. 89 (zone UC08), l. 264 ; `uc08-visibilite.md:1403-1404`. O-11 étendue à la fiche M et à l'en-tête du contrat ; O-11, O-13 et O-16 **bloquantes** ; règle des demandes bloquantes (§3) ; T0p « prête [P] après T0, O-11, O-13 et O-16 » (§4.3). Zone de la session écrite au format de `check-overlaps` (puces conditionnelles, `overlaps-lib.mjs:290-310`), sous un titre inactif : le contrôle rend code 0 avec la note « AP : aucune section », soit une **vérification incomplète** ; activée (essai fait), elle rendrait « chevauchement à résoudre » (7 régressions de CH-57 et CH-58 entre AP et M) tant que la fiche M n'est pas mise à jour (O-11). Activation par la coordination avec l'acte O-11 (AC-21, §11). [Ligne corrigée en v11 : la v10 disait « voit désormais la zone et rend « chevauchement à résoudre » ».] |
| 3 | mineur | T0p : ordre des contrôles de `prepare` changé ; essai d'empreinte qui ne peut pas échouer ; non-régression Q-RO-IA mal placée | **confirmé ; corrigé** | [V] `service.ts:658-662` (connexion), `:663-673` (projet, `assertWritable` l. 664, type, source), `:674-677` (clé) ; `:689` (empreinte avec `r.id` et projet) ; `newId()` l. 358 ; `recordings/service.ts:1332, 1354`. (a) Clé lue au premier `build`, `prepare` réécrit en deux temps ; essai « ordre des erreurs » (projet clos et clé absente ou liée à une autre adresse → erreur d'`assertWritable` de la tête). (b) Aperçu normalisé sans identifiants aléatoires, comparé à une référence relevée avant T0p ; empreinte recalculée par la formule de la l. 689 (`checksumOf`, `util/hash.ts:9`). (c) Essai de non-régression Q-RO-IA dans T0p (`providers-extraction-partielle`), rejoué par T3 ; retiré de T1 |
| 4 | mineur | Confinement de la clé trop étroit ; branchement de la passerelle non attribué | **confirmé ; corrigé** | [V] `providers/index.ts:9` (import de type `SecretStore`), `:16-17, 35` (`ctx.secrets` remis au service) ; `core/providers/index.ts:8` (`export * from './secret-binding'`), `secret-binding.ts:29`. Règle « Interdit » du §2.2.1 élargie : noms, imports d'`app/secrets` et de `secret-binding`, `src/core/providers/**` parcouru, `ctx.secrets` seulement à la construction du service ; textes témoins négatifs. Branchement : T0p, par le chemin qu'`ap-T0` donne à `RunLedger` (`index.ts` ou constructeur d'`ask-service.ts`, ajoutés à T0p ; §3.1) |
| 5 | mineur | Lignes de catalogue de T6, T9, T14, T15 non essayées | **confirmé ; corrigé** | [V] `access-precisions-m.test.ts:74-75` (contrôle `status`, nature, sorte de cible) ; `presets.ts:21-24` (Responsable de projet sans administration). Règle du catalogue complétée (§3) ; essais : T6 (`answers`, `deleteAnswer` `always`), T9 (`askPropose` `precise`, `write`, `project`, refusée à l'Observateur), T14 (`publish` `precise`, `write`, `project`, refusée à l'Observateur ; `askDrafts`, `discardAskDraft` `always`), T15 (`setDataClasses` `admin`, `workspace`, refusée au Responsable de projet ; `dataSettings` `read`) |
| 6 | mineur | `askRuns` sans `projectId` : portée non écrite | **confirmé ; corrigé** | [V] `service.ts:1070-1081` (`runs()` sans filtre de projet) ; `access/service.ts:1039-1047, 1321-1330` (filtre des seules propositions). Règle écrite au §2.2.1 (Administration et projets lus en entier seulement, jamais l'identifiant ni le nom d'un projet non lu ou parti) ; essai dans T1 (Alpha, Bêta, retrait d'Alpha) |
| 7 | mineur | R-INV : T14 ne classe pas `askDrafts` et `discardAskDraft` | **confirmé ; corrigé** | [V] `sync-documents.md:1601-1607` (« une entrée par méthode », `'no-replicated-effect'`). §2.1 point 10, fichiers et essais de T14, O-4 (g) |
| 8 | mineur | `drafts_diverged` affirme des faits que le poste ne sait pas | **confirmé ; corrigé** | [V] `realign.ts:856-862` (`pending` → `local` / `out-of-scope`). Message neutre au §2.6 point 5 (« existe déjà et n'est plus en attente », conseil de vérifier l'onglet Propositions avant de relancer) ; essai « copie servie au retour du projet » dans T14 |
| 9 | mineur | Provenance non vérifiable au point, limite non écrite | **confirmé ; corrigé** | [V] §2.6 point 6 (au rejeu, aucun brouillon lu) ; `recordings/shares.ts:909-916` (même mécanisme pour EC-54). Limite au §2.11 ; O-1 étendu ; D-08 rappelée |
| 10 | mineur | Citations et inexactitudes | **confirmé ; corrigé** | [V] `connecteurs-familles.md:3102` (§3.5) et l. 3134-3136 ; registre l. 492 ; 16 fichiers appellent `providers.enable` (`grep -rl` ; `access-precisions-m.test.ts` ne fait que le citer) ; `tests/integration/recordings.test.ts:938` ; rejeu de T0p complété (`tests/integration/providers-access.test.ts`, `tests/unit/providers-textes.test.ts`) ; « E2-b d'abord » marqué [P] ; trois empreintes par migration (`migrations-frozen.test.ts:126, 244, 264, 297-301`) au §2.7 et au §11 ; §11 : v9 = `2ed0bf2c` |
| 11 | mineur | P-1 : fonctions `UC41.*` toujours à COORD | **confirmé ; demande écrite** | [V] registre l. 203-208. La session ne modifie pas le registre : demande **O-16, bloquante** pour toute tranche (déplacer les lignes à AP [P, recommandé], ou écrire que COORD reste responsable et que AP construit pour elle) ; rattachement de T17 proposé à `UC41.accord-par-assistant` (AC-20) |

**Aussi traité dans la v10** : T0p à 2 points, périmètre 44 (§7) ; essai de T17 déplacé dans `tests/unit/access.test.ts`
(hors des essais `providers*` de la fiche M) ; §3.1 (T0p sur `index.ts` et `ask-service.ts` selon `ap-T0`) ; historique
(§9.10, §9.11).

**Ce que je n'ai pas vérifié moi-même** : aucune sonde ni aucun essai exécutés ; le contenu réel d'`ap-T0` (forme et
emplacement de `RunLedger`, bouchons) reste invisible : le branchement de T0p et la référence d'aperçu sont à relever à son
intégration ; les options de Q-AP-ADM autres que celle retenue ne sont pas inscrites au dépôt ; la lecture des puces
conditionnelles par `check-overlaps` est vérifiée en mode `--statique` seulement.

### 10.5 Relecture de la v8 (réponses de la v9, gardées)

Relecture de la v8 (2026-10-19) : approuvée, 7 défauts mineurs (texte au §9.9). Chaque défaut a été relu au code et au
registre de la tête `84004abf` (fichier et ligne) avant traitement. Les décisions du 19 octobre au soir et du 20 octobre
(Q-RO-IA, Q-RO, UC08-PERIMETRE) ont été reportées en même temps.

| # | Gravité | Défaut | Verdict | Vérification et traitement |
|---|---|---|---|---|
| 1 | mineur | Moment A de T0 incomplet : CH-81 et zone de `UC31.moteur-local` (M) non cités | **confirmé ; fait par la coordination ; état écrit** | [V] registre l. 654 (CH-81 « intégré (consigné `f77c9ecb`) — statut corrigé le 2026-10-19 (moment A) » ; correction faite au moment A de la seconde vague, l. 483), l. 264 (zone M conciliée « pour cette seule tranche »), l. 539-553 (moment A d'`ap-T0`). Le moment A n'est pas refait. §1.5 (AC-2, AC-17) ; annonce P-6 de la session ; demande O-11 pour étendre la conciliation à la session |
| 2 | mineur | Critère « prête » restreint ; recouvrements avec E2, T1c, ACC-1, CF0 ; convention de `migrations-frozen.test.ts` | **confirmé ; corrigé** | [V] registre l. 505-506 (« jamais en même temps que `sd-T1c` ou `uc08-ACC-1b` » ; condition « après `uc08-E2` » retirée, fichiers disjoints), l. 544-547 (`cf-CF0` intégrée, `migrations-frozen.test.ts` libre ; `sd-T1c`, `uc08-ACC-1b`, `uc08-E2-b` attendent `ap-T0`), l. 555-556. Critère élargi aux tranches d'autres fiches (§4.1). Convention accordée : entrée de l'intégrateur (§2.7, comme `connecteurs-familles` §3.4 et le registre l. 488-489, 551) ; aucune tranche de la session ne modifie ce fichier |
| 3 | mineur | Les trois lignes de catalogue de T0 ne sont vérifiées par aucun essai ; contenu de `providers-ask-contract` non décrit | **confirmé ; corrigé (la table par la coordination)** | [V] registre l. 552 (table attendue des trois méthodes ajoutée à T0) ; fichier réel `tests/integration/access-precisions-m.test.ts` : table l. 21-66, contrôle l. 67-76 ; l'information « règle par défaut » est l. 81-85 (la relecture citait l. 98-103) ; une ligne absente de `catalog.ts` donne `status` `default` et fait échouer `toBe('precise')` (l. 74). Valeurs attendues et contenu de `providers-ask-contract` écrits dans T0 ; chemin du registre : O-14 |
| 4 | mineur | `RunLedger` trop étroit pour T1 et T2 ; T1 ∥ T2 sur `service.ts` | **confirmé ; corrigé** | [V] `service.ts:213-227` (`row`, `descriptor`, `options`), `:479-481` (`scrub`), `:484-489` (`secretFor`), `:654-702` (`prepare`), tous privés ; relecture après l'envoi `:806-810`, `:820-821`. T0 n'est pas étendue (en construction par la coordination sur son périmètre inscrit, l. 548) : nouvelle tranche **T0p** (interface `AssistantGateway`, §2.2.1, §2.7), première de la session sur `service.ts`, avant T3 ; clé jamais lue hors de `service.ts` (essai `providers-secret-confinement`) ; `prepare` réécrit dessus, comportement inchangé. T1 et T2 ne touchent plus `service.ts` ; T2 suit T1 en série (moteur, `contexts/index.ts`) ; toutes deux prêtes [P] après leurs précédentes (§4.3) |
| 5 | mineur | §2.6 point 5 : « aucune de ces opérations n'a d'effet au point » faux pour `local` / `in-point-state` ; aucun essai | **confirmé ; corrigé** | [V] `sync/service.ts:1975` (la relecture citait 1977), `core/sync/journal.ts:80` (la relecture citait 79 : l. 79 est `not-registered`), `contracts/api/sync.ts:97-104` (aucun motif rendu), `sync/realign.ts:856` (`in-point-state` n'est pas renvoyable). Motif réécrit (exception `in-point-state` : effet déjà au point) ; état admis ; non-duplication par le saut des propositions présentes (`recordings/shares.ts:902`) ; §2.6 point 8 complété ; essai « publication avant l'inscription » dans T14 ; limite au §2.11 |
| 6 | mineur | Précédent de R-TIT inexact (`requireTokenHolder`) | **confirmé ; corrigé** | [V] `requireTokenHolder` lit `sync_state.token_account` (`sync/service.ts:1699-1701`) et ne refuse qu'un compte d'accès (l. 1701) ; commentaire l. 2559-2561 (« jamais `token_account`, qui peut venir d'une archive restaurée ») ; `sendingHolder` l. 837-853 (tri l. 2562, 2667) ; `node()` l. 1009-1041 avec `holderOf` l. 515-527 ; `noteScopeChange` l. 2400. Écarté aussi : `tokenAccountIdOf` (`recordings/shares.ts:1210-1220`), même lecture de `token_account`. §1.2 et §2.1 point 11 réécrits ; essais T14 et T15 qui échouent si la règle lit `token_account` |
| 7 | mineur | §1.5 : `mc30-essai` ne touche pas `providers/index.ts` ni `catalog.ts` | **constat corrigé ; non revérifiable ici** | [V] aucune branche `mc*` locale ni à `origin` (`git branch -a`, `git ls-remote origin`) : `git diff HEAD...mc30-essai --stat` et `HEAD...mc-essai-90` impossibles dans ce clone. Constat de la relecture et du registre (l. 501-502 : `git cherry` vide pour `mc-essai-90`) repris et marqués comme tels ; P-8 refaite sur les 119 branches d'`origin` après `git fetch --unshallow` : aucune branche non intégrée ne touche les fichiers de la fiche (§1.5) |

**Aussi traité dans la v9** : décisions Q-RO-IA, Q-RO, UC08-PERIMETRE (§1.1, §2.2.1 point 1 bis, §4.2, §5) ; D7 vérifié
pour T17 ; ordre de construction de la session (§4.3) ; zone de la session et fichiers hors zone (§3 « Règle de zone »,
§4.3, O-11 à O-15) ; règle des livraisons (§3) et section « Livraisons à intégrer » (§11) ; citations corrigées (§0
point 8) ; un seul bloc d'en-tête.

**Ce que je n'ai pas vérifié moi-même** : aucune sonde ni aucun essai exécutés (révision documentaire) ; le contenu réel
d'`ap-T0` (forme de `RunLedger`, bouchons, lignes de catalogue) n'est visible sur aucune branche poussée : T0p et le
contenu attendu de `providers-ask-contract` sont à relire contre son commit ; les branches `mc30-essai` et
`mc-essai-90` ; le comportement de `holderOf` après la restauration d'une archive (lu au code, non sondé) ; le déroulé
d'une inscription concordante avec une publication en attente (lu au code, non sondé) ; le §3.1 et le §4.3 ne sont pas
contrôlés par script ; le compte de 61 règles « toujours permises » est repris (le plafond est relu).

# K. Contrôles automatiques des v12, v12.1 et v13 (ancien §11, paragraphes)

**Contrôle automatique de la v12.1** [V] :
- `npm run lint:overlaps` sur l'arbre de travail du dépôt (v12.1, tête `80250b0c`) : code 0, « aucun chevauchement
  trouvé » ; 0 bloquant, 132 « à examiner », 1 information, comme pour la v12 (AC-23).
- État cible d'O-19 simulé sur une copie jetable : code 0 dans les deux variantes (recette et chiffres au §6, O-19).
- `check-overlaps --chantier AP --base origin/claude/cool-curie-c6snmd` n'est pas relancé pour la v12.1 : la zone et la
  section active n'ont pas changé depuis la v12 ; seul le texte de la fiche change.

**Contrôle automatique de la v12** [V] :
- `npm run lint:overlaps` (`check-overlaps.mjs --statique`) sur l'arbre de travail de la v12 → « aucun chevauchement
  trouvé » (code 0) : 0 bloquant. Les « à examiner » de la section active sont conclus en AC-23 : M–AP sur le contrat et
  sur `src/renderer/features/providers/**` ; Q–AP sur `parcours3` ; K–AP sur `recovery-fields.ts` ; TECH.contrat-k14-c5
  sur `contracts/api/index.ts` ; IDENTITE et K (AC-22) ; `UC_PARTAGE` UC-41. Une information : partage conditionnel
  K–AP de `src/backend/modules/sync/**`. Les six `FICHIER_ATTRIBUE_AILLEURS` des fonctions `UC41.*` de la v11 ont
  disparu (O-16 levée). **Portée** : ce code 0 ne vaut pas pour les quatre motifs en attente d'O-19, dont la vérification
  reste incomplète (AC-24).
- `node scripts/controle/check-overlaps.mjs --chantier AP --base origin/claude/cool-curie-c6snmd` :
  - sur le dépôt, il lit la fiche poussée (v11) : code 2, « vérification incomplète » ; 0 bloquant ; 5 « à examiner »
    (K et IDENTITE sur `access.test.ts` et `catalog.ts`, `UC_PARTAGE` UC-41) ; 3 informations (`MODIF_CONCURRENTE` sur
    `docs/DECISIONS.md` avec CF, UC08 et SEC, tous non intégrés) ; 8 vérifications non exécutées (7 branches `codex/*` de
    l'AC-5 ; `claude/chantier-sd-documents`, pas encore poussée) ;
  - sur la copie, avec la fiche v12 validée sur la branche AP : code 2, 0 bloquant ; 10 « à examiner » (les 5 ci-dessus
    et les 5 de l'AC-23) ; 4 informations (les 3 ci-dessus et le partage conditionnel K–AP de `sync/**`) ; les mêmes 8
    vérifications non exécutées.
- Critère du §3 : rempli (aucun bloquant qui concerne AP ; vérifications non exécutées des seules causes admises).
- L'intégration de la v12 laisse `npm run lint:overlaps`, étape de `npm run check`, à code 0 ; les autres étapes de
  `npm run check` ne dépendent pas de la fiche et n'ont pas été lancées (arbre partagé avec T17).

**Contrôle automatique de la v13** [V, lancé sur l'arbre de travail à `e6403753`] :
- `npm run lint:overlaps` : **code 0**, « aucun chevauchement trouvé » ; 0 bloquant nouveau, 0 bloquant déjà connu, 130
  « à examiner », 7 informations. Le constat `UC_HORS_FICHE` (« UC-40 confié à AP, absent de la ligne UC de sa fiche »),
  présent avant l'ajout d'UC-40 à la ligne « UC » de « Fichiers attribués », a disparu ; restent des `UC_PARTAGE` d'information
  pour UC-40 et UC-41.
- **Portée** : ce code 0 ne couvre ni les entrées de « Chevauchements connus » après CH-59 ni les lignes de responsabilités
  après `ERGO.echelles-seuils` (§3, « Limite du contrôle »). Le contrôle ne lit pas non plus le code de `ap-T0p`.
- `check-overlaps --chantier AP --base …` n'est pas relancé pour la v13.

# L. Annexe de la v13 : relecture de la v12 (2026-10-20), texte reçu, et traitement en v12.1

## Annexe — relecture de la v12 (2026-10-20), texte reçu

**Statut : approuvée (v12, `f91f6b7c`), mineurs traités en v12.1.** Le texte reçu est reproduit ci-dessous sans
changement, titres décalés d'un niveau ; le traitement suit.

### Texte de la relecture

Fiche relue à `f91f6b7c` (tête de `claude/chantier-ap-assistants`), écart `git diff 58d17949 HEAD`. Aucun fichier du dépôt
modifié ; `catalog.ts` et `access.test.ts` (T17, non commités) ni lus pour juger ni touchés. Simulations sur des copies
jetables du scratchpad, supprimées depuis.

**Verdict : approuvée** (aucun bloquant, aucun majeur ; 4 mineurs).

#### Défauts

##### 1. Mineur — O-19 : l'état cible demandé ne passe pas le contrôle (§6 O-19, l. 2096-2117 ; zone inactive l. 120-141)
- Preuve [V, simulé] : copie jetable dans l'état cible d'O-19 : puces de M réduites à `localEngine.ts`, `localStt.ts`,
  `transcription.ts` (« seulement le moteur local ») ; essais retirés des puces de M ; CH-58 réduit à ces trois fichiers
  plus `src/main/**`, sans `tests/**` ; quatre puces activées. Résultat : `npm run lint:overlaps` à **code 1**, avec
  3 « bloquants déjà connus » `[ATTRIBUTION_DOUBLE · CH-58]` : `localEngine.ts` / `src/backend/modules/providers/**`,
  `localStt.ts` / `src/core/providers/**`, `transcription.ts` / `src/core/providers/**`.
- Pourquoi : `applyKnown` prend la **première** entrée qui couvre le constat (`overlaps-lib.mjs:829-836`, `known.find`).
  Une entrée « résolu » rend le constat bloquant, même entre deux attributions conditionnelles (l. 404-412).
  `knownCovers` (l. 821-827) ne filtre par code que si l'entrée a des `codes`.
- Conséquences :
  - (c) « chemins réduits à ce qui reste à M (moteur local…) » laisse sous CH-58 exactement les fichiers partagés M–AP ;
  - (a) « ne visent plus aucun chemin de la zone AP » prendrait à M son propre moteur, que le registre lui garde
    (l. 264, UC31.moteur-local). Le constat `FICHIER_HORS_ATTRIBUTION` qui en sort serait couvert par CH-58, donc encore
    une régression.
- Correction attendue :
  - (a) M garde ses trois fichiers du moteur local, en conditionnel ;
  - (c) faire sortir le partage M–AP du moteur de CH-57 et CH-58, de l'une de deux façons :
    - des `codes` sur CH-58 qui excluent `ATTRIBUTION_DOUBLE` ;
    - une entrée « accepté » pour ce partage, inscrite **avant** CH-57 et CH-58 dans la table ;
  - demander à la coordination de simuler l'état cible complet (a + b + c + activation) avant le commit, avec le code 0
    attendu.

##### 2. Mineur — aperçu : `consentGaps` montré hors zone ou à tort, contrôle de l'aperçu sans fonction (T3 l. 1263-1271, 1281, 1298-1301 ; T4 l. 1411-1418 ; §2.4 l. 802-807)
- Preuve [V] :
  - L'aperçu de l'extraction est dans `RecordingsPage.tsx:255-263`, fichier de M et de CORR-AUDIO
    (`CORR-AUDIO.md:20`, `M-fournisseurs.md:183`). Ce fichier n'est ni dans la zone AP (fiche l. 104-113) ni dans les
    fichiers de T4.
  - Dans `AssistantsTab.tsx:183`, l'aperçu `providers.preview` est la voie du texte saisi. Avec un accord « texte seul »,
    l'envoi part (essai T3, l. 1300-1301), mais T4 montrerait « Votre accord ne couvre pas : la transcription d'une
    réunion… ». Ce message est faux pour cet écran.
  - Le refus « assistant et genres fixes seulement » de l'aperçu n'a pas de fonction nommée.
    `checkConsent(accord, { assistant: 'meeting-actions', task: 'meeting.actions' })` sans source lève toujours
    (`consent.ts:89-99, 106-113`). Un constructeur qui l'appellerait à l'aperçu refuserait donc tout aperçu
    d'extraction, ce qui contredit l. 1287-1289 et l'essai l. 1298-1299.
- Correction attendue :
  - nommer le contrôle de l'aperçu (fonction pure de T3, ou règle écrite à partir de `consentAssistants`, `consentKinds`
    et `askTask`) ;
  - réserver « une seule signature » à l'envoi et à la relecture ;
  - n'afficher l'écart de transcription que sur l'écran de la réunion, par une demande P-9 à M ou à AUDIO pour
    `RecordingsPage.tsx` ;
  - ne pas l'afficher sur la voie du texte (le texte saisi connaît sa source) ;
  - viser cet écran dans l'essai e2e de T4.

##### 3. Mineur — confinement de `spec` : l'adresse n'est pas tenue, T2 sans clé témoin (§2.2.1 l. 674-679 ; T0p l. 1206-1209, 1239-1243 ; T2 l. 1380-1382)
- Preuve [V] :
  - `send` (`service.ts:1210-1215`) appelle `sendHttp(spec, conn.timeoutMs)` sans comparer `spec.url` à la connexion.
    Un `spec.url` réécrit par le moteur entre `chatRequest` et `send` porterait donc la clé vers un autre hôte.
  - La règle dit « à passer à `send` seulement », pas « tel quel ».
  - L'essai lexical `providers-secret-confinement` ne voit que les noms du coffre.
  - La clé témoin de T1 (l. 1350-1351) vérifie les sorties, pas la destination.
  - `providers-admin-ask` (T2) n'a pas de clé témoin.
- Correction attendue :
  - règle : « passé tel quel à `send`, jamais modifié » ;
  - au choix :
    - `send` refuse un `spec` dont l'origine n'est pas celle de la connexion (une ligne de code ; la tranche reste à
      1 point et dans la file) ;
    - ou un essai T1 vérifie que le serveur simulé ne reçoit qu'à l'adresse de la connexion ;
  - ajouter la clé témoin à `providers-admin-ask`.

##### 4. Mineur — T0p attend `uc08-E2-b` pour des commentaires seulement (T0p l. 1188-1203 ; §4.3 l. 1879)
- Preuve [V] :
  - Le seul changement de T0p dans `service.ts` est un commentaire (fiche l. 1206-1209).
  - T3 touche `service.ts` juste après T0p dans la même file (registre l. 553), et précède T1 (§4.3).
  - L'argument (ii), « T1 et T2 ne touchent pas `service.ts` », vaut donc aussi si T3 porte ces commentaires.
  - `uc08-E2-b` n'est pas construite.
- Correction attendue [P] :
  - option : confier les commentaires (et le contrôle d'origine du défaut 3, s'il est retenu) à T3. T0p, réduite à
    l'union du contrat, l'en-tête d'`index.ts` et trois essais, sort alors de la file et devient constructible tout de
    suite, en parallèle de T17 ;
  - sinon : écrire pourquoi l'attente est préférée.

#### Points demandés

- **(a) T0p à 1 point** :
  - [V] taille juste : `runLedger()` (`service.ts:1177-1225`) fournit `connection` (sans clé, `openAssistant`
    partagée avec `prepare`), `chatRequest`, `send`, `unchanged`, `scrub`, `insertRun` et `recordFailedRun`, c'est-à-dire
    la passerelle prévue ;
  - [V] il reste L3 (`kept`), l'union de `notSent`, le commentaire inexact et les refus non essayés ;
  - [V] confinement : tenu pour T1 par la clé témoin. Les limites sont décrites au défaut 3.
- **(b) Zone en partie inactive** [V, mesuré] :
  - `npm run lint:overlaps` : code 0 (132 « à examiner », 1 information) ;
  - quatre puces activées : code 1, 7 régressions de CH-57 et CH-58 ;
  - puces de M retirées en plus : 7 `FICHIER_HORS_ATTRIBUTION` (registre l. 184, 221, 222, 264) ;
  - `--chantier AP --base origin/claude/cool-curie-c6snmd` : code 2, « vérification incomplète », 0 bloquant ;
  - garder les quatre puces inactives est conforme à P-4. La demande O-19 doit être corrigée (défaut 1).
- **(c) `modules` et accord** :
  - [V] liste blanche exacte : `finance`, `meetings`, `risks` (`module-blocks.ts:24`), relus par leurs validateurs ;
  - [V] « aucun aperçu permis à la tête refusé » est juste : le libellé des consignes existe depuis `917b778c`, et un
    accord sans `assistants` nomme `meeting-actions` ;
  - défaut 2.
- **(d) Ordre de passage** [V] :
  - §3.1 (l. 1731-1739) reprend mot pour mot les lignes 552, 553 et 555 à 559 du registre. La ligne 554
    (`access/service.ts`) est omise à juste titre ;
  - §4.3 (dernière colonne) s'accorde avec ces files pour T3, T4, T5, T6, T7, T9, T14 et T15.
  - O-20 (faux positif de `git log --grep`) : vérifié.
- **(e) Notes du constructeur** [V] :
  - N1 à N11 et m1 à m4 sont toutes traitées (l. 3058-3072) ;
  - N6 (« aucun nom d'auteur », contrat l. 391-403) est corrigé au §2.2.1 (l. 628-632) ;
  - N11 (T0 → T8) est écartée à bon droit : T8 ne modifie pas `access-precisions-m.test.ts` (l. 1496-1498). Ce fichier
    fige la nature et la portée (l. 43-45) ainsi que le statut, le groupe et le paramètre (l. 82-88) des trois méthodes.

#### Synthèse

Décisions confirmées :
- RunLedger livré ;
- Q-AP-ADM ;
- O-11 à O-18 levées.

Vérifié :
- mesures du contrôle ;
- reprise des notes ;
- files du registre.

Points ouverts :
- O-19, à réécrire avant que la coordination ne l'exécute (défaut 1) ;
- signal `consentGaps` et contrôle de l'aperçu, à préciser dans T3 et T4 (défaut 2) ;
- tenue de l'adresse de `spec` (défaut 3).

Hypothèse : taille de T0p [H]. Proposition : T0p hors de la file de `service.ts` (défaut 4).

Fiche approuvable : ces mineurs vont en annexe, avant le moment A de T0p et de T3.

### Traitement en v12.1

Chaque défaut a été relu au code et aux documents de la tête `80250b0c` avant traitement.

| # | Gravité | Défaut | Verdict | Vérification et traitement |
|---|---|---|---|---|
| 1 | mineur | O-19 : l'état cible demandé ne passe pas le contrôle | **confirmé ; corrigé** | [V] `overlaps-lib.mjs:253-259` (codes d'une entrée), `:404-412`, `:821-836` (première entrée qui couvre). O-19 réécrite (§6) : M garde son moteur local en conditionnel ; entrée « accepté » (CH-104 au registre) avant CH-57 (ou `codes` sur CH-58). État cible complet (a, c, d) simulé sur une copie jetable : `npm run lint:overlaps` code 0 dans les deux variantes. Recette et chiffres écrits dans O-19 et en AC-21 |
| 2 | mineur | `consentGaps` montré hors zone ou à tort ; contrôle de l'aperçu sans fonction | **confirmé ; corrigé** | [V] `RecordingsPage.tsx:255-263`, `CORR-AUDIO.md:20` ; `AssistantsTab.tsx:183` ; `consent.ts:89-99, 106-113`. Contrôle nommé `checkPreviewConsent` (T3, §2.2.1) ; `checkConsent` réservé à l'envoi et à la relecture ; `prepare` reçoit son moment d'appel. Affichage par le seul écran de la réunion : demande O-22 (P-9, AUDIO ou M). Rien sur la voie du texte. T4 : essai de la voie du texte, et de l'écran de la réunion si O-22 passe avant |
| 3 | mineur | `spec` : adresse non tenue, T2 sans clé témoin | **confirmé ; corrigé** | [V] `send` à `service.ts:1210-1215` sans comparaison d'origine. Règle « passé tel quel à `send`, jamais modifié » (§2.2.1) ; contrôle d'origine dans `send` par `originOf`, une ligne, avec son essai (T0p, ou T3 si O-21) ; essai T1 : un second serveur simulé ne reçoit rien ; clé témoin ajoutée à `providers-admin-ask` (T2) |
| 4 | mineur | T0p attend `uc08-E2-b` pour des commentaires seulement | **confirmé ; proposition écrite** | [V] registre l. 553 ; `uc08-E2-b` non construite. Proposition [P] **O-21** : commentaires et contrôle d'origine à T3, T0p hors de la file et constructible tout de suite. O-21 est acceptée au passage `c08a1ac9` (v13 : §0, §3 T0p et T3, §4.3) ; registre alors l. 553, aujourd'hui l. 572 |

**Aussi traité en v12.1** : T17 livrée (`80250b0c`, ligne au §11) ; libellé exact « Utilisation de l’IA » (U+2019) aux
endroits qui désignent la chaîne (§1.2, §2.11, T17, §5), D7 restant cité mot pour mot. **Non vérifié** : aucun essai
de produit relancé pour la v12.1, sauf `tests/unit/access.test.ts` (24 sur 24, à `80250b0c`). Les résultats de T17
autres que cet essai sont ceux du rapport du constructeur, transmis par la coordination.

---

# M. Textes de la v14 remplacés par la v14.1

Textes de la v14 (commit `adbd4213`, 2026-10-23) que la v14.1 (2026-10-24) remplace, après les réponses du propriétaire
à Q-AP-1, Q-AP-2 et Q-AP-3 (`docs/DECISIONS.md:239-241`). Copiés sans changement, sauf les titres, qui gardent leur
niveau et reçoivent la mention « (v14) ». Leurs renvois (« §N », « l. N », « registre l. N ») visent la v14 et le
registre à `9969e0f5`. **Aucun n'est une règle active** : la fiche v14.1 fait foi (§0, §2.6, T19, §4.4, O-27, O-31, §11).

## M.1 En-tête de la v14 (l. 1-7)

> **Proposition de conception v14, révisée le 2026-10-23 par la session de domaine AP (UC-41), tête `9969e0f5`.** Statut :
> **à relire par l'architecte.** La v14 réduit la fiche à la première version (v1) que le propriétaire a choisie (REV-IA-4,
> « Simplifier la v1 (Recommandé) ») et reporte les décisions de la revue du 2026-10-20 qui la touchent (REV-IA-1, REV-IA-2,
> REV-IA-5 c et d, REV-DR-9). Tranches : `ap-T0` et `ap-T17` **intégrées** ; `ap-T0p` **en reprise** après une relecture
> hostile non approuvée (autre session, code non relu ici) ; T3 prête [P] après T0p. Questions au propriétaire : deux
> nouvelles, écrites au §4.4 et non posées (Q-AP-1, Q-AP-2). L'historique (v4 à v13, relectures, réponses, annexes,
> conception gelée de l'après-v1) est dans le fichier compagnon `assistants-projet-admin-historique.md`.

## M.2 §0 de la v14

## 0. Ce qui change depuis la v13 (v14)

1. **Périmètre réduit à la v1** (REV-IA-4, §1.1). Classement de chaque tranche au §3.1. **Après la v1** : T9 (propositions
   de création), T11 (brouillon de méthode), T12 (aide à partir du guide), T14 (publication des propositions dans
   l'équipe), T18 (budget, phases, réunions), et T10, déjà reportée : 17 points sur 43, comme l'annonçait la revue.
   **En v1** : T0, T0p, T3, T1, T2, T4, T6, T5, T7, T8, T15, T16, T17, plus la tranche nouvelle T19. Leur conception figée
   pour l'après-v1 est gardée dans le compagnon (partie E) ; la fiche n'en garde qu'un résumé (§3.2).
2. **Q-RO-IA reportée** (REV-DR-9) : retirée de T1, T3 et T5 ; l'essai `providers-extraction-partielle` de T3 est retiré.
   La fiche ne fige plus rien sur l'extraction par un compte de portée partielle ; la fiche `uc08-visibilite` la refuse en
   v1 (§2.2.1, point 1).
3. **Tranche nouvelle T19** (REV-IA-1) : connexions d'IA réglées « pour toute l'équipe » ou « pour ce PC », clés dans le
   coffre de chaque PC. Le mode « PC par PC » est le code d'aujourd'hui [V] ; le mode « équipe » est à construire.
   Deux questions au propriétaire la bloquent (Q-AP-1 : qui saisit la clé ; Q-AP-2 : ce que couvre le choix), §4.4.
4. **T8 réécrite** (REV-IA-5 c) : essais des droits par défaut de la ligne « Utilisation de l'IA » dans les neuf modèles.
   Les défauts sont dans `src/core/access/presets.ts`, hors de la zone AP ; demande **O-26** à la coordination (§2.7, §6).
5. **REV-IA-5 d** : le code n'estime aucun prix [V, §1.2] ; pas de tranche nouvelle ; un essai le fige dans T1 et T3.
6. **REV-IA-2** : l'essai avec un vrai compte est reporté ; aucune connexion n'est « vérifiée sur un compte réel » en v1
   (§2.11).
7. **T6** sans colonne `justifications` (D8 suit les propositions, après la v1) ; **T15** sans sources de modules, sans
   dépendance à T8, T9 ni T14.
8. **`uc08-E2-b` intégrée** [V] : commit de tranche `5be81fe9`, intégration `45794a5f` sur `claude/cool-curie-c6snmd`
   (`git merge-base --is-ancestor`). T3 est débloquée sur `service.ts`. Le registre ne la marque pas encore « intégré »
   avec son empreinte (règle O-20) : demande **O-25**. Les numéros de ligne de `service.ts` sont relus (E2-b ajoute 14
   lignes au début de `run()`).
9. **Liste du 20 octobre** : corrections vérifiées une à une au §4.3 ; écart du contrôle automatique signalé (demande
   **O-23**).
10. **Relecture hostile d'`ap-T0p`** (non approuvée ; reprise dans une autre session, sur l'essai de confinement et
    l'en-tête d'`index.ts`) : règle « Interdit » du §2.2.1 réécrite selon la lecture large retenue ; renvois à
    `providers/index.ts` corrigés (+2 lignes après la reprise) ; vérifications du constructeur résumées au §11, sans renvoi
    au rapport, que la coordination supprime au commit de livraison ; demandes **O-24** (le coffre d'un module lisible par
    tout autre, `backend-app.ts:114`), **O-30** (annonce P-6 à M) ; **O-23** complétée (renvois `service.ts:1046` et
    `index.ts:60` du registre) ; ligne du journal proposée pour T0p corrigée (« v14 », non « v12 »).
11. **Écarts relevés dans les documents de la revue** (demande **O-29**) : le détail de REV-IA-4 (ce qui est en v1, ce qui
    vient après) n'est pas dans `docs/DECISIONS.md` (l. 325 : « Plan AP à réduire. ») mais dans
    `domaine-F-2026-10-20.md:344-349` ; D1, D2, D5 (a) et D8 (l. 135, 136, 139, 142) ne portent pas la mention « reportée
    après la v1 ». La lecture de REV-IA-1 figure parmi les lectures « à confirmer en fin de revue »
    (`PLAN_REPRISE_2026-10-20.md`, (e) 2) ; aucune trace de cette confirmation n'a été trouvée [O].
12. **Simplification** : la note de pause, les anciens §0 et §0.1, la section inactive « Ancienne zone en attente »,
    l'ancien §1.5 détaillé (AC-1 à AC-24), l'ancien §4.4, les demandes levées (O-11 à O-16, O-18 à O-21), l'estimation de
    la v13, les §9 et §10, les contrôles automatiques des v12 à v13 et l'annexe sont dans le compagnon. La section
    « Fichiers attribués » est gardée intacte ; seule sa première puce cite en plus le compagnon, pour qu'elle couvre les
    deux fichiers. Son paragraphe d'ouverture garde les renvois de la v13 (« §1.5 (AC-21) » : compagnon, partie D ;
    « §2.7 » : §2.8 de la v14). Le §11 est gardé.

## M.3 §2.6 de la v14

### 2.6 Connexions d'IA : pour toute l'équipe ou pour ce PC (REV-IA-1, T19) (v14)

[D] REV-IA-1 : « laissé le choix » ; lecture : « Réglage commun à l'équipe ou PC par PC, au choix de l'administrateur ;
secrets dans le coffre de chaque PC. »

- **Aujourd'hui** [V, §1.2] : chaque PC a ses connexions (tables propres au poste, méthodes non captées, retirées à la
  jonction) ; seul l'administrateur les règle (`catalog.ts:414-420`) ; la clé est dans le coffre du PC, liée à l'adresse.
  Le mode « PC par PC » est donc **déjà construit** : l'administrateur règle chaque PC en y ouvrant son compte.
- **Mode « équipe »** [P, à construire et à chiffrer, T19] :
  - une connexion « pour toute l'équipe » est une ligne **répliquée** de portée espace (table nouvelle, par exemple
    `provider_shared_configs`) : fournisseur, adresse, modèle, options sans clé (délai, jetons, version d'API, liaison non
    chiffrée acceptée, coûts saisis), activation et accord par assistant (§2.4) ; dernière ligne gagnante par révision ;
  - écritures par des méthodes **captées** hors de `providers.*` (espace `assistantSettings.*`, comme T15), réservées à
    l'administrateur (REV-DR-12 f, ligne de la grille : O-26), sous R-TIT ; le point vérifie le droit du compte, comme
    pour toute opération captée ;
  - sur chaque PC, la connexion d'équipe apparaît dans « Fournisseurs » et sert comme une connexion du poste ; elle n'est
    utilisable qu'avec une clé dans le coffre **de ce PC** (`providers/<connexion>`, liée à l'adresse) ; sans clé, le
    message existant : « Aucune clé enregistrée dans le coffre du poste pour cette connexion. » ; un moteur local
    (Ollama, LM Studio) n'a pas de clé ;
  - **la clé ne voyage jamais** (D-23, REV-IA-1) : ni dans la ligne répliquée, ni au point, ni dans les sauvegardes ;
  - qui saisit la clé sur le PC de Léa : **Q-AP-1** ; ce que couvre le choix (connexion par connexion ou espace entier,
    données envoyées) : **Q-AP-2** ;
  - « Tester la connexion » se fait sur chaque PC, avec sa clé (UC08-TEST-ASSIST) ;
  - changement d'adresse ou de modèle : accord retiré sur tous les PC ; la clé liée à l'ancienne adresse n'est plus
    envoyée (`secret-binding.ts`) ;
  - poste plus ancien : « Opération inconnue », jamais repris.
- **Choix de forme** [H, au moment A de T19] : table répliquée lue avec les tables du poste, ou projection locale dans
  `provider_configs` (qui garde la clé étrangère `provider_runs.config_id`). À trancher avec la mesure, sans changer le
  comportement décrit.
- **Même mécanisme pour les connexions et les extensions** : la question 1 de la revue couvrait aussi les connexions
  (CF) et les extensions (SEC) (`domaine-F-2026-10-20.md:289-307`, annexe C l. 499-501). Un seul contrat de « réglage
  d'équipe » est souhaitable avant T19 : demande **O-27** à la coordination.

## M.4 Tranche T19 de la v14

### T19 — Connexions d'IA pour toute l'équipe ou pour ce PC (REV-IA-1) — nouvelle (v14)

- **Décisions** : REV-IA-1 [D, lecture à confirmer : O], REV-DR-12 (f), D6, D-23 [D] ; R-TIT [C]. **Bloquée** par
  Q-AP-1 et Q-AP-2 (§4.4), par la ligne de la grille des méthodes nouvelles (O-26) et par le choix d'un mécanisme commun
  avec CF et SEC (O-27).
- **Dépend de** : T15 (contrat `assistantSettings.ts`, migrations, `catalog.ts`, `recovery-fields.ts`, dans cet ordre) ;
  T4 (cases d'accord réutilisées) ; `service.ts` (`openAssistant`, `secretFor`, `list`) : rang à demander dans la file de
  `service.ts` à son moment A ; `ProvidersPage.tsx` : rang à demander à son moment A.
- **Ce qui existe** [V] : le mode « PC par PC » (§2.6). La tranche n'y change rien.
- **Au moment A** : la clé reste lue par `service.ts` seul (`shared-connections.ts` ne nomme ni `secrets` ni
  `ProviderService`, règle « Interdit ») ; le texte des puces de `catalog.ts`, `connectors-*` et `recovery-fields.ts` de
  la section « Fichiers attribués » ajoute T19 (leurs motifs de chemins couvrent déjà ces fichiers).
- **Fichiers** [P] : `providers/migrations.ts` (`000N_shared_configs`) ; `providers/index.ts` (table répliquée de portée
  espace, méthodes captées) ; `providers/shared-connections.ts` (nouveau) ; `service.ts` (connexion d'équipe lue comme une
  connexion du poste ; clé du coffre de ce PC) ; `assistantSettings.ts`, `providers.ts` (portée d'une connexion) ;
  `catalog.ts` ; `recovery-fields.ts` ; `connectors-portees.test.ts`, `connectors-station.test.ts` ; `ProviderDialog.tsx`,
  `ProvidersPage.tsx` ; essais `tests/integration/providers-connexions-equipe.test.ts`,
  `tests/e2e/providers-connexions-equipe.spec.ts`.
- **Essais** [P] (deux postes et un point) : Marc crée une connexion « pour toute l'équipe » → elle apparaît sur le PC de
  Léa, sans clé : envoi refusé avec le message existant, aucune requête ; clé saisie selon Q-AP-1 → envoi admis ; la clé
  n'est ni dans `sync_ops`, ni au point, ni sur l'autre poste, ni dans une sauvegarde (recherche brute) ; changement
  d'adresse par Marc → accord retiré et clé non envoyée sur les deux PC ; Léa (non administratrice) ne peut ni créer ni
  modifier une connexion d'équipe (refus, aucune opération) ; R-TIT ; connexion « pour ce PC » : invisible sur l'autre
  poste ; poste plus ancien : « Opération inconnue » ; moteur local sans clé utilisable sur chaque PC.
- **Terminé** : critère écran sur l'assemblage (deux postes) ; l'essai à deux vrais PC reste reporté (REV-EQ-5).
  **Taille** : 5 points [H], à chiffrer au moment A.

## M.5 §4.4 de la v14 (questions écrites, non posées ; posées ensuite et répondues)

### 4.4 Questions au propriétaire (v14)

Deux questions, écrites ici pour la coordination ou la session qui les posera ; **non posées**. Elles bloquent T19 seule
(Q-AP-2 touche T15 seulement par son option 3).

**Q-AP-1 (REV-IA-1). Quand Marc règle l'IA « une fois pour toute l'équipe », qui saisit la clé d'API sur le PC de Léa ?**

Vous avez choisi de laisser à l'administrateur le choix entre un réglage pour toute l'équipe et un réglage PC par PC, et
les clés restent dans le coffre de chaque PC. Une clé ne voyage donc jamais d'un PC à l'autre : il faut la saisir sur
chaque PC. Exemple : Marc règle « Mistral » pour toute l'équipe ; sur son PC, Léa voit l'assistant prêt, mais sans clé.

1. **Léa elle-même (recommandé).** Toute personne qui a la ligne « Utilisation de l'IA » colle, sur son propre PC, la clé
   d'une connexion que Marc a réglée pour l'équipe ; elle ne peut rien changer d'autre (adresse, modèle, données
   envoyées, accord). Exemple : Marc remet la clé à Léa hors du logiciel ; Léa la colle une fois ; Bruno, sans la ligne,
   ne voit pas le champ. Léa pourrait aussi y mettre sa propre clé du même service.
2. **Marc seulement.** Marc ouvre son compte sur chaque PC et y saisit la clé. Exemple : pour dix PC, Marc passe dix fois.
3. **Au choix de Marc, connexion par connexion**, entre 1 et 2. Exemple : Léa saisit la clé de « Mistral », mais seul
   Marc saisit celle d'« Azure ».

**Q-AP-2 (REV-IA-1). Le choix « pour toute l'équipe » ou « PC par PC » se fait-il connexion par connexion ou une fois pour
tout l'espace, et vaut-il aussi pour les données envoyées ?**

Les données envoyées sont les cases de votre décision du 18 octobre : textes longs, personnes, montants. Exemple : Marc
veut « Mistral » pour toute l'équipe, et Léa veut en plus le moteur local « Ollama » sur son seul PC.

1. **Connexion par connexion ; les données envoyées valent toujours pour toute l'équipe (recommandé).** À la création
   d'une connexion, Marc choisit « pour toute l'équipe » ou « pour ce PC ». Exemple : « Mistral » pour l'équipe,
   « Ollama » sur le seul PC de Léa ; les cases « montants » ou « personnes » cochées par Marc valent sur tous les PC.
2. **Une fois pour tout l'espace, pour les connexions seulement.** Toutes les connexions sont d'équipe, ou toutes sont
   propres à chaque PC ; les cases des données valent partout. Exemple : en « PC par PC », Marc règle « Mistral » sur
   chacun des dix PC, mais coche « montants » une seule fois.
3. **Une fois pour tout l'espace, pour tout.** En « PC par PC », les connexions et les cases des données se règlent sur
   chaque PC. Exemple : Marc coche « montants » sur le PC de Léa seulement.

**Questions déjà répondues** : Q-AP-ADM (2026-10-20, « Autoriser ») ; texte entier dans `docs/DECISIONS.md:238` et dans le
compagnon (partie F). **Aucune autre question métier ne bloque une tranche de la v1** : les autres choix sont techniques
et réversibles ([C]) ou des actes de la coordination (§6).

## M.6 Demande O-27 de la v14

- **O-27 (nouveau) — à la coordination** : REV-IA-1 couvre aussi les connexions (CF) et les extensions (SEC) ; fixer un
  seul mécanisme de « réglage d'équipe » (table répliquée, méthodes captées, clé jamais répliquée, R-TIT) avant T19, et
  inscrire une ligne de fonction pour T19 au registre (par exemple `UC41.connexions-equipe`).

## M.7 Contrôle automatique de la v14 (ancien §11, paragraphe)

**Contrôle automatique de la v14** [V, arbre de travail à `9969e0f5`, fiche et compagnon non commités ; les contrôles des
v12, v12.1 et v13 sont dans le compagnon, partie K] :
- `npm run lint:overlaps` : **code 0**, « aucun chevauchement trouvé » ; 0 bloquant nouveau, 0 bloquant déjà connu, 130
  « à examiner », 7 informations, comme avant la révision (mesuré aussi sur la v13, même arbre). Les constats qui
  touchent AP sont ceux déjà conclus : partages avec K, Q et IDENTITE (`access.test.ts`, `recovery-fields.ts`,
  `parcours3`, `catalog.ts`), `TECH.contrat-k14-c5` sur `contracts/api/index.ts`, `UC_PARTAGE` UC-40 et UC-41, six
  informations `ATTRIBUTION_DOUBLE · CH-104` et le partage conditionnel K–AP de `sync/**`. Le chemin du compagnon,
  ajouté à la première puce, ne crée aucun constat.
- **Portée** : ce code 0 ne couvre ni les entrées de « Chevauchements connus » après CH-59 ni les rangées de la table des
  responsabilités après `UC30.conservation-audit` (§3, O-23) ; il ne lit pas le code d'`ap-T0p`.
- `check-overlaps --chantier AP --base origin/claude/cool-curie-c6snmd` n'est pas lancé : il lirait la fiche poussée
  (v13), pas cette révision non commitée.

---

# N. Textes de la v14.1 remplacés par la v14.2

Textes de la v14.1 (commit `81a06b9b`, 2026-10-24) que la v14.2 (2026-10-24, tête `42794e68`) remplace, après la
relecture hostile de la v14.1 (non approuvée ; partie O) et les réponses du propriétaire à Q-AP-4 à Q-AP-8
(`docs/DECISIONS.md:242-246`). Copiés sans changement, sauf les titres de section, qui gardent leur niveau et reçoivent la
mention « (v14.1) ». Leurs renvois visent la v14.1, et leurs numéros de `DECISIONS.md` sont ceux d'`adbd4213` ou de
`9969e0f5` (défaut m8 de la relecture). **Aucun n'est une règle active** : la fiche v14.2 fait foi.

## N.1 En-tête de la v14.1

> **Proposition de conception v14.1, révisée le 2026-10-24 par la session de domaine AP (UC-41), tête `adbd4213`.**
> Statut : **v14.1 : à relire par l'architecte.** La v14 (commit `adbd4213`) a réduit la fiche à la première version
> (v1) choisie par le propriétaire (REV-IA-4). La v14.1 reporte ses réponses à Q-AP-1, Q-AP-2 et Q-AP-3
> (`docs/DECISIONS.md:239-241`) : le réglage de l'IA est celui de l'espace, la clé est celle de l'espace ou de chaque
> compte, au choix de l'administrateur, et elle voyage chiffrée d'un PC à l'autre. T19 est réécrite et reste bloquée
> par une demande nouvelle à la coordination (O-31 : mécanisme commun de clés chiffrées). Tranches : `ap-T0` et `ap-T17`
> **intégrées** ; `ap-T0p` **en reprise** (autre session, code non relu ici) ; T3 prête [P] après T0p. Deux questions
> restantes, écrites au §4.4, non posées (Q-AP-4, Q-AP-5). L'historique est dans le fichier compagnon
> `assistants-projet-admin-historique.md` (textes remplacés de la v14 : partie M).

## N.2 §0 de la v14.1

## 0. Ce qui change depuis la v14 (v14.1)

Le §0 de la v14 (ce qui changeait depuis la v13) est dans le compagnon, partie M.2.

1. **Réponses du propriétaire** [D] : Q-AP-1 « Léa elle-même (Recommandé) », Q-AP-2 « Le réglage ou les clé ne dépendent
   pas du pc mais du compte ou de l'espace », Q-AP-3 « Choix de Marc (Recommandé) » (`docs/DECISIONS.md:239-241`). Elles
   sont citées mot pour mot au §4.4 et au §1.1, et retirées des questions ouvertes.
2. **Lecture retenue** [C, consigne de la coordination pour la v14.1] : le réglage d'une connexion (adresse, modèle,
   accord, données envoyées) est celui de **l'espace** ; la clé est **de l'espace** ou **de chaque compte**, au choix de
   l'administrateur, connexion par connexion ; Q-AP-1 vaut pour le mode « clé de chaque compte ». En équipe, le mode
   « PC par PC » de REV-IA-1 et ses « secrets dans le coffre de chaque PC » sont remplacés ; en usage individuel, rien ne
   change [P]. D-23 (« clés dans le coffre du poste ») et REV-IA-1 sont à annoter par la coordination (O-29 c, O-31 d).
3. **§2.6 et T19 réécrites** : connexions d'IA de l'espace ; **clés chiffrées pour leurs destinataires** [P] (clé de PC,
   enveloppes X25519, HKDF-SHA-256, AES-256-GCM dans `node:crypto`, serveur qui ne lit jamais la clé, destinataires,
   retrait, rotation, révocation, liaison à l'adresse conservée, vue de l'administrateur sans la clé, essais avec défauts
   injectés). Relu au code [V, §1.2] : aucun secret répliqué ni chiffré pour un destinataire, dans `src` et dans les 126
   branches distantes ; le point rejoue chaque opération et le poste garde ses paramètres en clair (`sync_ops.params`) ;
   un seul jeton par compte aujourd'hui ; REV-EQ-4 (« Un jeton par PC ») ni construite ni inscrite au registre.
4. **Demandes à la coordination** : **O-31** (nouvelle, bloquante pour T19) : un seul mécanisme de clés chiffrées pour
   AP, CF et SD, un responsable par part, un ordre, O-24 levée d'abord ; **O-27** réécrite (réglage de l'espace commun,
   sans les clés) ; **O-26** (b) (méthodes de clé de T19, « Ma clé » sous « Utilisation de l'IA ») et **O-29** (c)
   (annotations de REV-IA-1 et D-23) mises à jour.
5. **T15** : réglage d'espace confirmé par Q-AP-2 ; T15 n'attend plus Q-AP-2. **T4** : l'accord d'une connexion de
   l'espace est donné une fois par l'administrateur ; T4 ne construit pas le champ de clé (T19). **T7** : inchangée ; le
   message de clé absente vient du serveur.
6. **§2.11 Limites** : la clé n'est plus confinée au PC ; ce que cela change pour l'utilisateur et pour la sécurité.
7. **Ordre de la v1 (§4.2) et estimation (§7)** : T19 bloquée par O-26, O-27 et O-31, puis par le mécanisme commun
   (hors AP) ; part AP de T19 : 6 points [H] au lieu de 5 ; mécanisme commun : 5 à 8 points [H], hors AP.
8. **Questions restantes** (§4.4, non posées) : Q-AP-4 (clé déjà remise à un PC qui perd le droit) et Q-AP-5 (clé de
   l'espace sur un PC au coffre non chiffré), avec option recommandée.
9. **Compagnon, partie M** : en-tête, §0, §2.6, T19, §4.4, O-27 et contrôle automatique (§11) de la v14, copiés sans
   changement.
10. **Non relu** : le code d'`ap-T0p` et sa reprise (autre session, modifications non commitées dans l'arbre).

## N.3 Règle « Interdit » du §2.2.1 (v14 et v14.1)

- **Interdit** [C, lecture large retenue après la relecture hostile d'`ap-T0p`] : l'essai `providers-secret-confinement`
  (T0p ; il lit les sources de `src/backend/modules/providers/**` et de `src/core/providers/**`) refuse :
  - les noms `readBoundSecret`, `secretKey`, `SecretStore`, `secretFor` et les imports d'`app/secrets` ou de
    `secret-binding`, hors de `service.ts`, de `secret-binding.ts` et de sa réexportation par `core/providers/index.ts` ;
  - le nom `secrets` et les chaînes `'secrets'` et `'stored'` en accès par crochets, hors de la construction des services
    dans `providers/index.ts` (à `9969e0f5` : import de type `SecretStore` l. 14, `service` l. 22-23, `askService`
    l. 25-26, passage de `ctx.secrets` l. 45-46 ; **+2 lignes** après la reprise de l'en-tête d'`index.ts`). Le cœur
    garde un cas légitime, `transport.ts:144` (liste `secrets` de valeurs à masquer) [V pour la ligne ; la façon dont
    l'essai repris le traite n'est pas relue ici] ;
  - le nom `ProviderService` hors de `service.ts` et de `providers/index.ts` ;
  - `rawSecret` et `bindSecret` hors de `service.ts` (où ils servent l. 566 et 582) et de `secret-binding.ts`
    (l. 17, 43). Motif : `secrets.set(…, bindSecret(clé, autreOrigine))` lierait la clé à une autre adresse.

  C'est un contrôle de texte, non du compilateur : une écriture détournée peut lui échapper, la relecture de code reste
  nécessaire. Il contraint aussi les fichiers du moteur local de M (`localEngine.ts`, `localStt.ts`, `transcription.ts`) :
  annonce P-6 à M (O-30). Hors de la zone AP, tout module peut lire le coffre d'un autre module (O-24).

## N.4 §2.6 de la v14.1

### 2.6 Connexions d'IA de l'espace ; clé de l'espace ou de chaque compte, chiffrée pour ses destinataires (T19) (v14.1)

**Décisions** [D] : REV-IA-1, « Laisser le choix » (`DECISIONS.md:322`) ; Q-AP-2, mot pour mot : « Le réglage ou les clé
ne dépendent pas du pc mais du compte ou de l'espace » (l. 240) ; Q-AP-3 : « Choix de Marc (Recommandé) » (l. 241),
option décrite ainsi : « Pour chaque connexion, Marc choisit : « clé de l'espace » (il la saisit une fois, tous ceux qui
ont le droit « Utilisation de l'IA » s'en servent sur tous les PC) ou « clé de chaque compte » (Léa saisit sa propre clé
une fois et la retrouve sur tout PC où elle ouvre son compte). » ; Q-AP-1 : « Léa elle-même (Recommandé) » (l. 239), qui
vaut pour le mode « clé de chaque compte » (l. 241). Texte entier : §4.4.

**Lecture retenue** [C, consigne de la coordination pour la v14.1 ; annotations de REV-IA-1 et de D-23 : O-29 c, O-31 d] :

- le **réglage** d'une connexion (fournisseur, adresse, modèle, options, accord par assistant, et les données envoyées de
  T15) est celui de **l'espace** : le même sur tous les PC, pour tous les comptes ; seul l'administrateur le règle
  (REV-DR-12 f) ; en équipe, le mode « PC par PC » de REV-IA-1 n'existe plus ;
- la **clé** suit l'un de deux modes, choisi par l'administrateur **connexion par connexion** : « clé de l'espace » ou
  « clé de chaque compte » ; dans ce second mode, toute personne qui a « Utilisation de l'IA » saisit sa propre clé et
  ne change rien d'autre (Q-AP-1 : « Elle ne peut rien changer d'autre (adresse, modèle, données envoyées) ») ;
- un moteur local (Ollama, LM Studio) n'a pas de clé : une connexion de l'espace vers `localhost` vise le moteur de
  chaque PC, qui l'a ou ne l'a pas ;
- **usage individuel** (aucun serveur d'équipe) : rien ne change, la clé reste dans le coffre du PC (D-23, code
  d'aujourd'hui) [P].

**Ce que fait le code aujourd'hui** [V, §1.2] : connexions, essais et traces propres au poste, retirés quand un poste
rejoint l'équipe ; clé au coffre du poste, liée à l'adresse ; coffre jamais dans un espace, une sauvegarde ni un export ;
jeton de synchronisation au coffre, lui aussi lié à l'adresse. Le point rejoue chaque opération par le même backend, et
chaque poste garde les paramètres des opérations captées en clair (`sync_ops.params`) : une clé passée en paramètre
serait lue par le serveur. **Aucun mécanisme** de secret répliqué ou chiffré pour un destinataire n'existe, ni dans
`src`, ni dans les 126 branches distantes. Aujourd'hui, un compte n'a qu'un jeton, donc qu'un PC relié au serveur
(« mono-poste ») ; REV-EQ-4 n'est pas construite.

**Mécanisme proposé : clés chiffrées pour leurs destinataires** [P, à relire par SEC ; commun à AP, CF et SD, demande
**O-31**]. Le mot « PC » désigne un poste relié au serveur de l'équipe.

1. **Clé de PC.** À sa jonction, chaque PC crée une paire de clés X25519. La **clé privée** reste dans le coffre de ce PC,
   sous une clé réservée au socle, jamais lisible d'un module, de l'API ni de l'écran [P ; suppose O-24 levée, sinon tout
   module la lirait par `ctx.app['vault']`]. La **clé publique** est inscrite dans un **annuaire des PC** répliqué : PC,
   compte titulaire du jeton, empreinte courte, protection du coffre (« chiffré » ou « en clair »), date [P, part SD].
2. **Enveloppe.** La clé d'API est d'abord liée à son adresse (`bindSecret(clé, origine)`, inchangé), puis chiffrée
   **pour chaque PC destinataire** : X25519 avec une clé éphémère, HKDF-SHA-256, AES-256-GCM, tout dans `node:crypto`
   (aucune dépendance nouvelle ; Ed25519 et AES-256-GCM y servent déjà [V]). Donnée authentifiée : espace, connexion,
   version de la clé, mode, PC destinataire et, en mode compte, compte. Une enveloppe recopiée sur une autre connexion, un
   autre PC ou un autre compte ne s'ouvre pas.
3. **Le serveur ne lit jamais la clé.** La clé en clair n'entre que par une méthode **non captée** du poste
   (`providers.setSpaceKey`, `providers.setOwnKey`, dans `providers.*`, déjà non capté [V]) ; celle-ci chiffre sur place,
   puis appelle par le dispatcher la méthode **captée** `assistantSettings.putKeyEnvelopes`, dont les paramètres ne portent
   que des enveloppes [P ; capture d'un appel imbriqué à vérifier avec SD au moment A, H]. Le point, ses sauvegardes,
   l'état initial qu'il fournit, `sync_ops`, l'historique et le Journal ne gardent que des enveloppes. Le point n'est
   jamais destinataire.
4. **Destinataires.**
   - « clé de l'espace » : les PC des comptes qui ont « Utilisation de l'IA » sur l'espace ;
   - « clé de chaque compte » : les seuls PC du compte qui l'a saisie ; l'administrateur n'en est pas destinataire ;
   - au rejeu, le point refuse une opération qui adresse une enveloppe à un PC dont le compte n'a pas le droit, ou, en
     mode compte, à un PC d'un autre compte : il voit les destinataires, jamais la clé [P] ;
   - un PC dont le coffre est en clair (risque accepté, CH-87) ne reçoit pas la clé de l'espace [P, option recommandée de
     Q-AP-5] ; sa propre clé de compte y reste permise, à son risque, comme aujourd'hui.
5. **Remise à un destinataire nouveau** (droit ouvert, PC nouveau, PC qui rejoint). Seul un PC qui détient déjà la clé
   peut la chiffrer pour un autre. Mode espace : un PC d'administrateur (« Régler les connexions »), quand un
   administrateur y est le compte choisi et que le coffre est ouvert, sans geste ou par le bouton « Remettre la clé aux PC
   en attente » [P ; opération captée lancée sans geste à trancher avec SD : O-31 g]. Mode compte : un autre PC du même
   compte. En attendant, le PC affiche : « La clé de cette connexion arrivera quand un PC d'administrateur se connectera
   au serveur de l'équipe. » ; en mode compte : « Votre clé arrivera quand un autre de vos PC qui la connaît se connectera
   au serveur de l'équipe. Vous pouvez aussi la saisir de nouveau ici. »
6. **Usage.** À l'envoi, `secretFor` (`service.ts:586-590`) ouvre l'enveloppe adressée à ce PC (en mode compte : et au
   compte choisi) par une fonction du socle qui ne rend jamais la clé privée du PC, puis appelle `readBoundSecret` avec
   l'adresse de la connexion de l'espace. La clé n'existe en clair qu'en mémoire, le temps de l'envoi : jamais dans le
   coffre, une table, une trace, une sauvegarde ni un message. Un autre compte du même PC n'ouvre jamais l'enveloppe d'un
   compte (cloison, §2.1 point 6). Le droit « Utilisation de l'IA » reste contrôlé à chaque envoi par le dispatcher.
7. **Retrait d'un droit, d'un compte ou d'un PC** (REV-EQ-4 : jeton « retirable »). À sa synchronisation suivante, un PC
   d'administrateur retire les enveloppes des destinataires qui n'y ont plus droit (opération captée) ; reçue, cette
   opération retire l'enveloppe du PC concerné, qui ne peut plus l'ouvrir. Un PC éteint, ou un logiciel modifié, peut avoir
   gardé la clé : **seul un changement de clé chez le fournisseur l'annule à coup sûr**. L'administrateur voit : « La clé
   « Mistral » a été remise à 1 PC qui n'y a plus droit (PC de Bruno) : changez-la chez le fournisseur, puis saisissez la
   nouvelle. » Ce qui suit (avertir ou arrêter la connexion) : Q-AP-4, option recommandée « avertir ».
8. **Rotation.** L'administrateur (mode espace) ou la personne (mode compte) saisit une clé nouvelle : version n + 1,
   enveloppes pour les destinataires du moment, anciennes retirées ; une version dépassée n'est plus ouverte.
9. **Révocation et changement de mode.** « Retirer la clé » retire toutes les enveloppes de la connexion (mode espace) ou
   du compte (mode compte) : plus aucun envoi jusqu'à une clé nouvelle. Changer de mode retire les enveloppes de l'ancien
   mode ; en mode compte, chacun saisit ensuite la sienne.
10. **Liaison à l'adresse** (`bindSecret`, `secret-binding.ts`, lecture seule) **conservée** : l'origine est dans
    l'enveloppe chiffrée et authentifiée. Un changement d'adresse de la connexion de l'espace retire l'accord sur tous les
    PC et rend la clé « à ressaisir » (`SECRET_OTHER_ADDRESS`) : aucune requête ne part vers le nouvel hôte avec
    l'ancienne clé, même si le point a été modifié.
11. **Ce que voit l'administrateur** (`providers.keyRecipients`, lecture réservée à « Régler les connexions ») : mode,
    version, date et auteur de la saisie ; PC destinataires (nom, compte, empreinte courte, date de remise) ; PC en
    attente et motif (« aucun PC d'administrateur connecté », « coffre en clair ») ; PC qui l'ont reçue et n'y ont plus
    droit ; en mode compte, pour chaque compte, « clé saisie le … » ou « aucune clé ». **Jamais** la clé, un fragment, sa
    longueur ni une enveloppe. Historique et Journal sans clé (« clé de l'espace saisie », « remise à 3 PC », « retirée ») ;
    le message de `setKey` (« enregistrée dans le coffre du poste (jamais dans l’espace) », `service.ts:567`) reste celui
    de l'usage individuel.
12. **Connexions d'avant le travail en équipe** [P] : sur le PC d'origine, une connexion du poste reste utilisable sur ce
    seul PC, marquée « réglée sur ce PC seulement » ; l'administrateur la « partage avec l'équipe » en choisissant le mode
    de clé (la clé du coffre du PC est alors chiffrée pour les destinataires). Un PC qui rejoint perd ses connexions du
    poste, comme aujourd'hui.

**Forme des données** [P] : tables répliquées de portée espace : `provider_space_connections` (réglage sans clé, accord,
mode de clé, révision, dernière ligne gagnante) et `provider_key_envelopes` (connexion, mode, version, compte en mode
compte, PC destinataire, empreinte, enveloppe, auteur, date ; aucune colonne en clair). L'annuaire des PC est au mécanisme
commun (SD). Table répliquée lue avec `provider_configs`, ou projection locale qui garde la clé étrangère
`provider_runs.config_id` : à trancher au moment A, avec la mesure [H]. Écritures captées hors de `providers.*`
(`assistantSettings.*`), sous R-TIT ; poste plus ancien : « Opération inconnue », jamais reprise.

**Connexions de transcription** [H] : la réponse de Q-AP-2 est générale ; T19 vise les connexions d'assistant ; celles de
transcription (UC-31) suivraient le même mécanisme, dans une tranche coordonnée avec M (O-31 f).

**Même mécanisme ailleurs** : les connecteurs (CF) et les extensions (SEC) gardent aussi leurs secrets au coffre du poste
[V, §1.2]. Un seul mécanisme de réglage de l'espace (O-27) et un seul mécanisme de clés chiffrées (O-31) sont demandés
avant T19 ; aucune part n'est construite dans la seule zone AP.

## N.5 Tranche T0p de la v14.1

### T0p — Finitions du registre des envois — en reprise après relecture (v14.1)

- **État** : construite par une autre session, commit `f8ea7d5d` (« PAUSE (non livré) »), 6 fichiers [V, `git show
  --stat`] : `src/core/contracts/api/providers.ts`, `src/backend/modules/providers/contexts/types.ts`,
  `src/backend/modules/providers/index.ts` (en-tête), `tests/integration/providers-run-ledger.test.ts`,
  `tests/unit/providers-ask-contract.test.ts`, `tests/unit/providers-secret-confinement.test.ts` (nouveau) ; vérifications
  du constructeur résumées au §11. **Relecture hostile : non approuvée** ; reprise en cours dans une autre session, qui ne
  modifie que `providers-secret-confinement.test.ts` et l'en-tête d'`index.ts` (+2 lignes). Cette fiche ne relit pas le
  code. Hors de toute file (O-21, acceptée). Non intégrée tant que le registre ne la marque pas « intégré » avec son
  empreinte.
- **Périmètre attendu** (rappel) : `AskPreview.notSent` et `AskContext.notSent` en union discriminée (`limit` avec un
  nombre, `unreadable` avec `count` nul) ; en-tête d'`index.ts` ; essais : épuration de `kept` (défaut L3), refus du
  registre sans requête, types (`@ts-expect-error`), confinement de la clé selon la lecture large de la règle
  « Interdit » (§2.2.1).
- **Après la reprise** : nouvelle relecture, commit de livraison « … (UC-41, tranche ap-T0p) » (la coordination y supprime
  le rapport du constructeur, hors attribution), ligne au §11.
- **Taille** : 1 point.

## N.6 Tranche T19 de la v14.1

### T19 — Connexions d'IA de l'espace ; clé de l'espace ou de chaque compte (REV-IA-1, Q-AP-1 à Q-AP-3) — réécrite (v14.1)

- **Décisions** : REV-IA-1, Q-AP-1, Q-AP-2, Q-AP-3, REV-EQ-4, REV-DR-12 (f), D6 [D] ; D-23 remplacée pour les clés de l'IA
  en équipe [D, Q-AP-3 ; annotation O-31 d] ; lecture du §2.6 [C] ; mécanisme de clés chiffrées [P] ; R-TIT [C].
- **Bloquée** tant que la coordination n'a pas répondu à **O-31** (mécanisme commun de clés chiffrées : contrat,
  responsables, ordre), **O-27** (réglage de l'espace commun avec CF et SEC ; ligne de fonction) et **O-26** (lignes de la
  grille), puis tant que le mécanisme commun n'est pas intégré (hors AP) et qu'O-24 n'est pas levée. Le mode « clé de
  chaque compte » sur **plusieurs** PC attend en plus REV-EQ-4 ; sans elle, il marche sur le seul PC relié au compte.
  Q-AP-4 et Q-AP-5 (§4.4) ne bloquent pas : T19 peut partir avec leurs options recommandées, réversibles [C].
- **Dépend de** : T15 (contrat `assistantSettings.ts`, migrations, `catalog.ts`, `recovery-fields.ts`, dans cet ordre) ;
  T4 (cases d'accord) ; mécanisme commun (O-31) ; `service.ts` (`secretFor`, `setKey`, `list`) : rang à demander dans sa
  file au moment A ; `ProvidersPage.tsx` : rang à demander au moment A.
- **Ce qui ne change pas** : usage individuel (clé au coffre du PC, essais existants verts) ; la règle « Interdit »
  (§2.2.1) : la clé n'est lue que par `service.ts`.
- **Au moment A** : P-8 sur les branches (`git grep` des mots du mécanisme, comme au §1.2) ; `providers-secret-confinement`
  adapté pour admettre la fonction d'ouverture du socle dans `service.ts` seul et sa construction dans `providers/index.ts`
  (après la reprise d'`ap-T0p`, une tranche à la fois) ; texte des puces de « Fichiers attribués » pour `catalog.ts`,
  `connectors-*` et `recovery-fields.ts` : T19 ajoutée (leurs motifs couvrent déjà ces fichiers) ; ligne
  `UC41.connexions-espace` inscrite (O-27).
- **Fichiers** [P] : `providers/migrations.ts` (`000N_space_connections`, `000N_key_envelopes`) ; `providers/index.ts`
  (tables répliquées, méthodes captées) ; `providers/space-connections.ts`, `providers/space-keys.ts` (nouveaux ; ni
  `secrets`, ni `ProviderService`, ni `bindSecret`) ; `service.ts` (`secretFor` ouvre l'enveloppe ; `setSpaceKey`,
  `setOwnKey`, `clearSpaceKey`, `clearOwnKey`, `deliverPendingKeys`, `keyRecipients`) ; `assistantSettings.ts`,
  `providers.ts` ; `catalog.ts` ; `recovery-fields.ts` ; `connectors-portees.test.ts`, `connectors-station.test.ts` ;
  `ProviderDialog.tsx` (mode de clé), `ProvidersPage.tsx` (montage), `OwnKeyField.tsx` (« Ma clé »),
  `KeyRecipientsPanel.tsx` (destinataires) ; essais `tests/integration/providers-connexions-espace.test.ts`,
  `tests/integration/providers-cles-chiffrees.test.ts`, `tests/unit/providers-secret-confinement.test.ts` (adapté),
  `tests/e2e/providers-connexions-espace.spec.ts`.
- **Essais** [P] (deux postes et un point ; clé témoin cherchée en clair, en base64 et en hexadécimal). Chaque essai
  nomme le **défaut injecté** qui doit le faire échouer :
  1. clé de l'espace : Marc règle « Mistral », Léa (droit ouvert) envoie depuis son PC ; clé absente de la base et de
     `sync_ops` des deux postes, de la base, des opérations et des sauvegardes du point, de l'état initial, des
     `.posbackup` et exports des postes, de `events`, des traces et des messages ; présente dans le seul en-tête reçu par
     le serveur simulé du fournisseur. Défauts : enveloppe non chiffrée ; clé passée en paramètre de l'opération captée ;
  2. Bruno (droit fermé) : aucune enveloppe pour son PC ; envoi refusé sans requête ; opération forgée qui lui adresse une
     enveloppe : refusée au point. Défaut : contrôle des destinataires retiré du rejeu ;
  3. enveloppe recopiée sur une autre connexion, un autre PC ou un autre compte : non ouverte, aucune requête. Défaut :
     donnée authentifiée réduite à l'enveloppe ;
  4. adresse changée par Marc : accord retiré sur les deux PC, clé « à ressaisir », second serveur simulé sans requête.
     Défaut : `readBoundSecret` contourné ;
  5. clé de chaque compte : Léa saisit la sienne ; aucun PC de Marc n'en reçoit l'enveloppe ; un autre compte du PC de
     Léa ne s'en sert pas ; Bruno, sans le droit, ne voit pas le champ (Q-AP-1). Défauts : destinataires « tous les PC » ;
     ouverture sans contrôle du compte choisi ;
  6. droit retiré à Léa : enveloppes retirées à la synchronisation suivante d'un PC d'administrateur, envoi refusé,
     avertissement à l'administrateur (Q-AP-4, option recommandée) ; droit rendu : clé remise. Défaut : retrait oublié ;
  7. rotation : version dépassée jamais ouverte ; révocation : aucun envoi ; changement de mode : enveloppes de l'ancien
     mode retirées. Défaut : version non comparée ;
  8. PC qui rejoint : message d'attente exact ; clé remise après la synchronisation du PC de Marc ; PC au coffre en clair :
     pas de clé de l'espace (Q-AP-5, option recommandée). Défaut : protection du coffre ignorée ;
  9. vue de l'administrateur : clé et enveloppes absentes de `keyRecipients`, `list` et `get` (recherche brute). Défaut :
     enveloppe rendue ;
  10. R-TIT ; poste plus ancien : « Opération inconnue » ; usage individuel inchangé ; moteur local sans clé sur chaque
      PC ; connexion d'avant le travail en équipe utilisable sur son seul PC jusqu'à son partage.
- **Terminé** : critère écran sur l'assemblage (deux postes et un point) ; relecture adverse par SEC ; l'essai à deux
  vrais PC reste reporté (REV-EQ-5) ; UC-40 et UC-41 non « vérifiés » sans la recette Windows.
- **Taille** : **6 points [H]** pour la part AP (connexions de l'espace : 2 ; clés chiffrées, usage et retraits : 3 ;
  écrans : 1), à chiffrer au moment A. Hors AP, non comptés au §7 : mécanisme commun, 5 à 8 points [H] (O-31), et
  REV-EQ-4.

## N.7 §4.4 de la v14.1 (dont les brouillons de Q-AP-4 et Q-AP-5, posées ensuite sous un autre texte)

### 4.4 Questions au propriétaire (v14.1)

**Posées et répondues** (v14.1). Texte cité mot pour mot depuis `docs/DECISIONS.md`, section « Assistants (session
`AP`…) », une ligne par question. Les brouillons de la v14 (Q-AP-1 et Q-AP-2, non posées alors) sont dans le compagnon,
partie M.5. Ces trois questions ne sont plus ouvertes.

**Q-AP-1** (Qui saisit la clé sur le PC de Léa) — `docs/DECISIONS.md:239`, 2026-10-23 :

> Question posée : « Vous avez décidé que l'administrateur peut régler l'IA « une fois pour toute l'équipe », et que les
> clés d'API restent dans le coffre de chaque PC. Une clé ne passe donc jamais d'un PC à l'autre : il faut la saisir sur
> chaque PC. Exemple : Marc (administrateur) règle « Mistral » pour toute l'équipe ; sur son PC, Léa voit l'assistant
> prêt, mais sans clé. Qui saisit la clé sur le PC de Léa ? » Options : « Léa elle-même (Recommandé) » — « Toute
> personne qui a le droit « Utilisation de l'IA » colle sur son propre PC la clé d'une connexion réglée par Marc. Elle
> ne peut rien changer d'autre (adresse, modèle, données envoyées). Marc lui donne la clé hors du logiciel ; Bruno, sans
> ce droit, ne voit pas le champ. » ; « Marc seulement » — « Marc ouvre son compte sur chaque PC et y saisit la clé
> lui-même. Pour dix PC, Marc passe dix fois. » ; « Au choix de Marc » — « Marc décide connexion par connexion : par
> exemple, Léa saisit la clé de « Mistral », mais seul Marc saisit celle d'« Azure ». » Réponse du propriétaire, mot
> pour mot : « Léa elle-même (Recommandé) ». Lecture à confirmer avec Q-AP-2 : la réponse à Q-AP-2 dit que les clés ne
> dépendent pas du PC.

**Q-AP-2** (Ce que couvre le choix) — `docs/DECISIONS.md:240`, 2026-10-23 :

> Question posée : « Le choix « pour toute l'équipe » ou « PC par PC » se fait-il connexion par connexion, ou une fois
> pour tout l'espace ? Et vaut-il aussi pour les données envoyées à l'IA (textes longs, personnes, montants) ? Exemple :
> Marc veut « Mistral » pour toute l'équipe, et Léa veut en plus le moteur local « Ollama » sur son seul PC. » Options :
> « Par connexion (Recommandé) » ; « Tout l'espace, connexions » ; « Tout l'espace, tout ». Réponse du propriétaire
> (texte libre), mot pour mot : « Le réglage ou les clé ne dépendent pas du pc mais du compte ou de l'espace ». Réponse
> qui modifie REV-IA-1 (« secrets dans le coffre de chaque PC ») : précision demandée au propriétaire (Q-AP-3).

**Q-AP-3** (Précision de Q-AP-2 : la clé de l'espace ou de chaque compte) — `docs/DECISIONS.md:241`, 2026-10-24 :

> Précision de Q-AP-2. Question posée : « Vous avez répondu que « le réglage ou les clés ne dépendent pas du PC mais du
> compte ou de l'espace ». Cela change votre décision du 20 octobre (« clés dans le coffre de chaque PC ») : la clé
> devra voyager, chiffrée, d'un PC à l'autre par le serveur de l'équipe. Exemple : Marc saisit la clé « Mistral » sur
> son PC. Que se passe-t-il pour Léa, qui ouvre l'application sur un autre PC ? » Options : « Choix de Marc (Recommandé)
> » — « Pour chaque connexion, Marc choisit : « clé de l'espace » (il la saisit une fois, tous ceux qui ont le droit «
> Utilisation de l'IA » s'en servent sur tous les PC) ou « clé de chaque compte » (Léa saisit sa propre clé une fois et
> la retrouve sur tout PC où elle ouvre son compte). C'est la lecture de « du compte ou de l'espace ». » ; « Toujours
> l'espace » ; « Toujours le compte » ; « Garder « chaque PC » ». Réponse du propriétaire, mot pour mot : « Choix de
> Marc (Recommandé) ». Effet : remplace, pour les clés, la partie « secrets dans le coffre de chaque PC » de REV-IA-1 ;
> Q-AP-1 (« Léa elle-même ») vaut pour le mode « clé de chaque compte ».

**Effet dans la fiche** : §2.6 (lecture retenue et mécanisme), T15 (réglage de l'espace), T19 (réécrite), §2.11
(limites). La lecture « réglage de l'espace ; clé de l'espace ou de chaque compte, au choix de l'administrateur,
connexion par connexion » est celle de la consigne de la coordination [C] ; l'annotation de REV-IA-1 (l. 322) et de D-23
(l. 31) est demandée (O-29 c, O-31 d).

**Déjà répondue** : Q-AP-ADM (2026-10-20, « Autoriser ») ; texte entier dans `docs/DECISIONS.md:238` et dans le
compagnon (partie F).

**Questions restantes** : deux, écrites ici pour la coordination ou la session qui les posera ; **non posées**. Aucune ne
bloque une tranche : T19 peut partir avec l'option recommandée de chacune, réversible [C]. Elles ne valent qu'en équipe.

**Q-AP-4 (suite de Q-AP-3). Quand Marc retire à quelqu'un le droit « Utilisation de l'IA », que devient la clé de l'espace
déjà remise à son PC ?**

Le logiciel retire la clé de ce PC dès qu'il se connecte au serveur de l'équipe. Mais un PC resté éteint, ou un logiciel
modifié, peut l'avoir gardée : seul un changement de clé chez le fournisseur la rend inutile à coup sûr. Exemple : Marc
retire le droit à Bruno, qui a quitté le service ; le portable de Bruno est éteint dans un tiroir.

1. **Avertir Marc et lui proposer de changer la clé (recommandé).** L'IA continue de marcher pour les autres. Marc voit :
   « La clé « Mistral » a été remise au PC de Bruno, qui n'y a plus droit : changez-la chez Mistral, puis saisissez la
   nouvelle. » Exemple : Marc crée une nouvelle clé chez Mistral et la colle une fois ; l'ancienne ne marche plus nulle
   part, même sur le portable de Bruno.
2. **Arrêter la connexion pour tous jusqu'à une nouvelle clé.** Plus sûr, mais l'IA s'arrête pour toute l'équipe tant que
   Marc n'a pas saisi la nouvelle clé. Exemple : un retrait fait le vendredi soir laisse l'équipe sans assistant jusqu'au
   lundi.

**Q-AP-5 (suite de Q-AP-3). La clé de l'espace peut-elle être remise à un PC dont le coffre des secrets n'est pas
chiffré ?**

Sur un PC sans trousseau du système ni coffre protégé par un mot de passe, son utilisateur peut accepter de garder ses
secrets en clair (décision de sécurité CH-87). La clé de l'espace appartient à toute l'équipe ; sur ce PC, quiconque lit
le disque pourrait l'ouvrir. Exemple : Léa a accepté le coffre en clair sur son vieux portable ; Marc a réglé « Mistral »
avec une clé de l'espace.

1. **Non (recommandé).** Le portable de Léa ne reçoit pas la clé de l'espace. Léa voit : « Votre coffre n'est pas chiffré :
   la clé de l'équipe ne vous est pas remise. Choisissez un coffre chiffré dans les réglages de sécurité. » Marc voit ce
   PC « en attente : coffre en clair ». Exemple : Léa crée un coffre protégé par mot de passe ; la clé arrive à la
   connexion suivante d'un PC de Marc. Sa propre clé (mode « clé de chaque compte ») reste permise, à son risque.
2. **Oui, avec un avertissement à Marc.** Le portable reçoit la clé ; Marc voit « clé remise à un PC dont le coffre est en
   clair ». Exemple : Léa se sert de l'assistant tout de suite ; la clé est lisible par qui ouvre son disque.

**Pas d'autre question métier** : les autres choix de T19 (algorithmes, forme des tables, remise sans geste, connexions
de transcription, responsables) sont techniques et réversibles [P], [C] ou relèvent de la coordination (O-31).

## N.8 Demandes O-23 à O-31 de la v14.1

- **O-23 (nouveau) — à la coordination, non bloquante** : le message de commit `c08a1ac9` (« table des responsabilités
  coupée à ERGO.echelles-seuils ») et `notes/2026-10-20-reparation-tables/README.md:6-7` laissent croire que la rangée
  `ERGO.echelles-seuils` est lue. Elle ne l'est pas : `isRow` (`overlaps-lib.mjs:128`) exige une barre finale ; la
  dernière rangée lue est `UC30.conservation-audit` (registre l. 312), comme le disent les notes du registre l. 325-330 et
  678-681. À écrire ainsi dans la réparation. Mesure de la réparation sur une copie (`mesure-et-analyses.md:49, 127`) : un
  « à examiner » nouveau vise AP (`UC42.signal-realignement` cite un `service.ts` nu, compté comme fichier d'AP) ; ce
  n'est pas un chevauchement réel [H]. Même demande, renvois du registre à corriger : la table d'ordre de passage
  (l. 575) cite `service.ts:1046` et `index.ts:60` pour le chemin `providers.transcribe` ; à `9969e0f5`, `transcribe`
  est à `service.ts:1060` (E2-b a ajouté 14 lignes) et son gestionnaire à `index.ts:62` [V, `git show HEAD:… | grep -n`],
  l. 64 après la reprise de l'en-tête d'`ap-T0p` (+2 annoncé par sa relecture ; non mesuré ici, la reprise est en cours). Mieux vaut citer le nom (`transcribe`, `transcribeLocal`, le
  gestionnaire `providers.transcribe`) que la ligne.
- **O-24 (nouveau) — à la coordination et à SEC, hors tranche** : n'importe quel module peut lire les secrets d'un autre
  module. `ModuleContext.app` est la classe `BackendApp` (`src/backend/modules/types.ts:101`), dont le gestionnaire du
  coffre est un membre `private` (`src/backend/app/backend-app.ts:114`) ; `private` ne vaut qu'au typage et l'accès par
  crochets le contourne ; `VaultManager.store` est public (`src/backend/app/vault.ts:591`). Ainsi
  `ctx.app['vault']?.store.get('connectors/x')` compile [constat de la relecture hostile d'`ap-T0p`, non recompilé ici ;
  lignes relues, V]. L'essai de confinement de T0p ne couvre que les fichiers d'AP. Remède à choisir par la coordination
  (membre `#vault` réellement privé, ou `ModuleContext.app` typé par une interface sans le coffre), avec un essai.
  **v14.1** : préalable de T19 (O-31 c) : la clé privée de chaque PC, gardée au coffre, serait sinon lisible de tout
  module.
- **O-25 (nouveau) — au registre** : marquer `uc08-E2-b` « intégré `45794a5f` » (commit de tranche `5be81fe9`) dans la
  table d'ordre de passage (l. 575) ou dans une ligne de fonction, selon la règle O-20 ; condition formelle du départ de
  T3. Les notes de la coordination le disent déjà (`PLAN_REPRISE_2026-10-20.md`, l. 6-7 ; (d) AP point 4).
- **O-26 (nouveau) — au contrat de la grille (coordination)** : (a) méthodes de la ligne « Utilisation de l'IA »
  (proposé [P] : `preview`, `run`, `runs`, `askPreview`, `ask`, `askRuns` ; `catalog`, `list`, `get` à toute portée) ;
  (b) méthodes de « Régler les connexions » (proposé : `create`, `update`, `archive`, `setKey`, `clearKey`, `enable`,
  `disable`, `assistantSettings.setDataClasses`, et pour T19 : connexions de l'espace, `setSpaceKey`, `clearSpaceKey`,
  `deliverPendingKeys`, `keyRecipients`, `putKeyEnvelopes`, `dropKeyEnvelopes`) ; en v14.1, Q-AP-1 répondue : `setOwnKey`
  et `clearOwnKey` (« Ma clé », mode « clé de chaque compte ») sous « Utilisation de l'IA », jamais sous « Régler les
  connexions » ; (c) place de `providers.test`
  (UC08-TEST-ASSIST : « ligne de l'espace « Réglages de l'IA » », `droits-themes-2026-10-20.md:401`) ; (d) défauts des
  neuf modèles selon REV-IA-5 c, lecture « Aucun » pour les sept autres ; (e) si T6 et T15 doivent attendre le contrat de
  la grille sur `catalog.ts`.
- **O-27 (réécrite en v14.1) — à la coordination, bloquante pour T19** : REV-IA-1 et Q-AP-2 touchent aussi les
  connexions (CF) et les extensions (SEC). Fixer un seul mécanisme de **réglage de l'espace** (table répliquée de portée
  espace, méthodes captées hors de l'espace de méthodes du module, dernière ligne gagnante par révision, R-TIT, « Opération
  inconnue » sur un poste plus ancien, connexions d'avant le travail en équipe) avant T19 ; les **clés** n'en relèvent
  plus : O-31. Inscrire une ligne de fonction pour T19 (par exemple `UC41.connexions-espace`). Texte de la v14 :
  compagnon, partie M.6.
- **O-28 (nouveau) — à la coordination** : (a) `ProvidersPage.tsx` : laisser `ap-T15` passer avant `cf-CF-S` si elle est
  prête la première (même règle « à leur tour » que `catalog.ts`), car T15 n'y ajoute qu'un point de montage ; (b) T9 et
  T14, après la v1, restent inscrites dans les files de `catalog.ts`, `assert-writable-inventory.ts`,
  `recovery-fields.ts` et `connectors-*` : préciser qu'elles ne retiennent aucune tranche tant qu'elles ne sont pas
  lancées.
- **O-29 (nouveau) — à la coordination** : (a) écrire dans `docs/DECISIONS.md` (l. 325) le détail de REV-IA-4 ou un
  renvoi à `domaine-F-2026-10-20.md:344-349` ; (b) porter la mention « reportée après la v1 (REV-IA-4) » sur D1 (créations
  proposées), D2 (brouillon de méthode, guide), D5 (a) et D8 (l. 135, 136, 139, 142) ; (c) **réécrit en v14.1** : la
  lecture de REV-IA-1 n'a plus à être confirmée, Q-AP-2 et Q-AP-3 la modifient ; annoter REV-IA-1 (l. 322) : en équipe,
  « PC par PC » et « secrets dans le coffre de chaque PC » remplacés par Q-AP-2 et Q-AP-3 ; même annotation pour D-23
  (O-31 d).
- **O-30 (nouveau) — annonce P-6 à M, par la coordination** : l'essai `providers-secret-confinement` (T0p) lit aussi les
  fichiers du moteur local de transcription, qui restent à M (`src/backend/modules/providers/localEngine.ts`,
  `src/core/providers/localStt.ts`, `src/core/providers/transcription.ts`, CH-104) : une tranche de M qui y nommerait
  `secrets`, `SecretStore`, `ProviderService`, `rawSecret` ou `bindSecret` ferait échouer l'essai. À annoncer à M ; le
  cas échéant, M demande à AP d'adapter l'essai (une tranche à la fois). **v14.1** : T19 adapte aussi cet essai (§3.3).
- **O-31 (nouveau en v14.1) — à la coordination, bloquante pour T19** : **clés chiffrées pour leurs destinataires**,
  mécanisme commun. Q-AP-3 fait voyager les clés d'API de l'IA d'un PC à l'autre ; rien ne le permet aujourd'hui [V,
  §1.2 : aucun secret répliqué ni chiffré pour un destinataire, dans `src` et dans les 126 branches ; le point lit les
  paramètres des opérations captées]. Les connecteurs (CF) et le jeton de synchronisation (SD) gardent leurs secrets au
  coffre du poste. Le mécanisme touche SD (synchronisation, point), SEC (fuites, O-24, coffre) et CF (clés des
  connecteurs) : il ne doit pas être construit dans la seule zone AP. Demande :
  (a) **un seul mécanisme**, conçu une fois (proposition au §2.6) : clé de PC au coffre, annuaire des PC répliqué,
  enveloppe chiffrée pour un PC (X25519, HKDF-SHA-256, AES-256-GCM, `node:crypto`), donnée authentifiée (espace, objet,
  version, PC, compte), ouverture par une fonction du socle qui ne rend jamais la clé privée, contrôle des destinataires au
  rejeu par le point, retrait, version, historique sans clé ;
  (b) **un responsable par part** [C proposé] : contrat d'ouverture dans `ModuleContext` et clé de PC au coffre : la
  coordination (`TECH.coffre-secrets`, registre l. 222), avec IDENTITE pour `src/backend/app/vault.ts` (l. 194, 311) ;
  annuaire des PC, rejeu et contrôle des destinataires au point : SD (`src/backend/modules/sync/**`,
  `src/backend/sync-server/**`, `src/core/sync/**`, l. 88) ; usage pour les connexions d'IA : AP (T19) ; pour les
  connecteurs : CF, ensuite ; relecture adverse : SEC. Lignes de fonction nouvelles, par exemple `TECH.cles-chiffrees`
  et `UC41.connexions-espace` ;
  (c) **ordre** [P] : 1. contrat écrit, responsables nommés ; 2. O-24 levée ; 3. mécanisme commun et ses essais (défauts
  injectés : enveloppe en clair, clé en paramètre capté, destinataire non contrôlé) ; 4. T19 ; 5. connecteurs (CF).
  REV-EQ-4 (un jeton par PC) avant le mode « clé de chaque compte » sur plusieurs PC ;
  (d) annoter D-23 (l. 31) et la ligne `TECH.coffre-secrets` du registre (« jamais dans un espace ») : en équipe, les clés
  de l'IA sont dans l'espace, chiffrées pour leurs PC destinataires ; en usage individuel, rien ne change ;
  (e) dire qui construit REV-EQ-4 : aucune ligne au registre, aucun code dans les branches [V] ;
  (f) dire si les connexions de transcription (UC-31, M) suivent la même règle [H : oui, la réponse de Q-AP-2 est
  générale] et, si oui, dans quelle tranche ;
  (g) trancher : remise aux PC en attente par une opération captée lancée sans geste, sur un PC d'administrateur, ou par
  le seul bouton « Remettre la clé aux PC en attente » ;
  (h) taille [H] : 5 à 8 points hors AP (clé de PC et ouverture : 1 à 2 ; annuaire et contrôle au point : 3 ; essais à
  deux postes et un point, défauts injectés : 1 à 3).

## N.9 Contrôle automatique de la v14.1 (§11, paragraphe)

**Contrôle automatique de la v14.1** [V, arbre de travail à `adbd4213`, fiche et compagnon non commités ; le contrôle
de la v14 est dans le compagnon, partie M.7 ; ceux des v12 à v13, partie K] :
- `npm run lint:overlaps` : **code 0**, « aucun chevauchement trouvé » ; 0 bloquant nouveau, 0 bloquant déjà connu, 130
  « à examiner », 7 informations, comme avant la révision (mesuré sur le même arbre avant toute modification). Les
  constats qui touchent AP sont ceux de la v14 : partages avec K, Q et IDENTITE (`access.test.ts`, `recovery-fields.ts`,
  `parcours3`, `catalog.ts`), `TECH.contrat-k14-c5` sur `contracts/api/index.ts`, `UC_PARTAGE` UC-40 et UC-41, le
  partage conditionnel K–AP de `sync/**` et six informations liées à CH-104 : cinq `ATTRIBUTION_DOUBLE · CH-104` et une
  `FICHIER_HORS_ATTRIBUTION · CH-104` (`UC31.transcription`, `src/core/providers/catalog.ts`) ; la v14 les écrivait
  « six `ATTRIBUTION_DOUBLE` ». La section « Fichiers attribués » n'a pas changé.
- **Portée** : ce code 0 ne couvre ni les entrées de « Chevauchements connus » après CH-59 ni les rangées de la table des
  responsabilités après `UC30.conservation-audit` (§3, O-23) ; il ne lit pas le code d'`ap-T0p`.
- `check-overlaps --chantier AP --base origin/claude/cool-curie-c6snmd` n'est pas lancé : il lirait la fiche poussée
  (v14), pas cette révision non commitée.
- **Recherches de la v14.1** (§1.2) : `git grep -l -i -E "x25519|diffieHellman|createECDH|secret_envelopes|shared_secrets|sealed_key|wrapKey|enveloppe de clé|device_keys|station_keys"`
  sur `src` de chacune des 126 branches distantes : aucun fichier ; `git grep -E "jeton par (PC|poste)|REV-EQ-4"` sur
  `src` et `docs/conception` des mêmes branches : aucun fichier ; essai de `node:crypto` (X25519, HKDF-SHA-256,
  AES-256-GCM avec donnée authentifiée) sous Node 22.22.0 : déchiffrement juste. Aucun essai du produit lancé.

---

# O. Relecture hostile de la v14.1 (premier tour) et son traitement en v14.2

Relecture d'architecte de la v14.1 (`81a06b9b`), tête relue `937f72e7`, transmise par la coordination le 2026-10-24 :
**non approuvée**, 3 majeurs et 12 mineurs. Le rapport complet n'est pas dans le dépôt (dossier de travail de la
session) ; ce tableau en garde chaque défaut et son traitement. S'y ajoutent les points du troisième tour de la
relecture d'`ap-T0p` qui visent la fiche (m6-bis, m7, m8) et les décisions Q-AP-6 à Q-AP-8, arrivées pendant la
révision.

| Défaut | Constat de la relecture | Traitement en v14.2 | Où |
|---|---|---|---|
| M1 | Un appel imbriqué n'est pas une opération (`capture.ts:5-8`, `dispatcher.ts:200-245`) ; un paramètre `key` n'est pas un secret : la clé irait en clair dans `sync_ops.params` | clé reçue par une méthode de raison `secret` (paramètre `apiKey`) qui n'écrit rien et rend le lot ; dépôt par une opération captée de premier niveau ; remise et purge émises par le socle hors de tout appel (O-31 a) ; règle de nommage ; essai 1 avec les défauts « paramètre `key` » et « appel imbriqué » ; ligne du §1.2 corrigée (non captées de raison `declared` comprises) | §1.2, §2.1 point 14, §2.6 points 4 et 5, §2.8, §2.10, T19, O-31 a |
| M2 | `scrub`, `keyOf`, `hasKey`, le test et le message d'`update` lisent le coffre du poste | pour une connexion de l'espace, tous lisent la clé ouverte ou l'état de l'enveloppe ; essai 2 (fournisseur qui recopie la clé en clair, base64 et hexadécimal sur `ask`, `run`, `test`) ; transcription : O-32 | §1.2, §2.6 point 6, T19 essai 2 |
| M3 | Q-AP-4 et Q-AP-5, répondues après la v14.1, contredisent la conception | citées mot pour mot ; lecture de Q-AP-4 en (a) à (d), (c) et (d) à confirmer par Q-AP-9 ; Q-AP-5 : le PC au coffre en clair reçoit la clé, marqué ; essais 6 et 8 de la v14.1 réécrits (essais 9 et 10) | en-tête, §0, §2.6 points 2, 7, 11, §2.11, T19, §4.1, §4.4, §5, §6 |
| m1 | Destinataires « sur l'espace » : un Responsable attribué sur un projet en était exclu | au moins une portée (espace ou projet) ; essai 3 | §2.6 point 2, T19 |
| m2 | « Tout PC où elle ouvre son compte » réduit au PC du jeton | destinataires en couples (PC, compte) ; comptes ouverts publiés par l'annuaire ; R-TIT pour la saisie ; REV-EQ-4 ne bloque plus ; essai 8 | §2.6 points 1, 2, 5, §2.11, §4.2, T19 |
| m3 | Spécification incomplète ; authenticité non traitée ; « serveur aveugle » surestimé | HKDF avec étiquette de version et clés publiques, IV aléatoire de 96 bits, identifiants dans la donnée authentifiée reconstruite par celui qui ouvre, empreinte de la clé publique du PC ; signature Ed25519 du lot et des champs de la connexion ; épinglage à la première vue ; limites écrites (annuaire, droits, point sur un PC destinataire) ; essais 5 et 6 | §2.6 points 1, 3, 10, §2.11, O-31 a |
| m4 | Scellement attribué à personne | `seal`, `open`, `sign`, `verify` par le socle ; aucune primitive de `node:crypto` dans la zone AP, vérifiée par l'essai de confinement | §2.6 point 3, §2.8, T19, O-31 a, b |
| m5 | Questions métier cachées (O-31 f et g, O-26 d, Q-AP-2) | O-31 (g), O-31 (f) et O-26 (d) fermées par Q-AP-6, Q-AP-7 et Q-AP-8, posées par la coordination ; la lecture « réglage de l'espace » reste une lecture de Q-AP-2 avec Q-AP-3, sans question (consigne de la coordination), et l'exemple d'Ollama est traité | §2.6, §2.7, §4.4, O-26, O-31 |
| m6 | Trous des essais de T19 | coffre et réglages du destinataire fouillés ; fournisseur qui recopie ; auteurs forgés ; point jamais destinataire ; donnée authentifiée lue dans la ligne ; défauts nommés pour l'ancien essai 10 ; e2e du message « clé en attente » | T19 essais 1, 2, 4, 6, 12, 13 |
| m7 | Files du registre et zone pour T19 | demandes O-28 (c) à (f) : T19 dans les files, ordre interne d'AP sur `catalog.ts`, moment B pour les puces, annotations de `UC41.publication-equipe` et `UC41.modules-en-option` ; T9 ajoutée aux blocages de T15 | §3.3, §4.1, §4.2, T15, T19, O-28 |
| m8 | Numéros de ligne faux | renvois REV-* relus à `42794e68` (330, 331, 333, 334, 267, 270, 261-262, 279) ; préambule de « Fichiers attribués » (l. 204, 206-213, 560-582) ; `openAssistant` 760, `prepare` 772, `preview` 815 ; chemin d'O-23 ; `index.ts:62` mesuré | §1.1, préambule, §1.2, T3, O-23, O-29 |
| m9 | Citations du §3.1 non littérales | recopiées de `domaine-F-2026-10-20.md:344-348` | §3.1 |
| m10 | Incohérences internes | état de transition des connexions d'avant le travail en équipe ; `AnswerView.tsx` à T5 seule ; « PC d'administrateur » = titulaire du jeton ; en-tête et §0 à jour | §2.6 points 5 et 12, §3.3 |
| m11 | Portée du contrôle automatique non entière | fiches sans section « Fichiers attribués » nommées | §3, §11, O-23 c |
| m12 | Trois pertes de la simplification | refus tracé au Journal, premier administrateur désactivé, acteur pris dans `access.status().currentAccount` | §2.1 point 7, §2.5, T6 |
| m6-bis (T0p, 3ᵉ tour) | §2.2.1 en retard sur l'essai livré ; « +2 lignes » et « l. 64 » faux ; O-30 incomplète ; décision `#` absente de la fiche | §2.2.1 réécrit d'après l'essai livré ; en-tête de 12 lignes mesuré ; O-30 avec la liste des règles ; T3 porte la décision [C] des membres `#` et leur essai | §2.2.1, T0p, T3, O-30 |
| m7, m8 (T0p, 3ᵉ tour) | Liste des limites de l'en-tête de l'essai incomplète ; fermetures d'une ligne possibles | limites complétées et fermetures (`.cjs`, `\u` hors des chaînes, `app/vault` et chemins normalisés, import d'espace de noms de `./service`) en T3 ; voie de `spec` tenue par le contrôle d'origine | §2.2.1, T3 |

**Non repris** : aucun défaut n'est écarté. **Restent ouverts** : Q-AP-9 (non posée) ; O-26 (a, b, c, e), O-27, O-28,
O-31 et O-32 (coordination).
