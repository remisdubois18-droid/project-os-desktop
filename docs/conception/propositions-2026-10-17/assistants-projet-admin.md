> **Proposition de conception, 2026-10-17.** Statut : **approuvée** par la relecture d'architecte (aucun défaut bloquant ni majeur ; remarques mineures en annexe). Rien de cette fiche n'est décidé : les décisions
> du propriétaire sont regroupées dans [`DECISIONS_A_PRENDRE.md`](DECISIONS_A_PRENDRE.md). Les chemins `/tmp/…` et
> `/dev/shm/…` cités désignent des sondes de la session de conception, qui ne sont pas conservées.

# Fiche de conception `assistants-projet-admin` v3 : assistants « Projet » et « Administration » (UC-41)

- **Dépôt** : Project OS Desktop, branche `claude/cool-curie-c6snmd`. Relue sur la tête `3c425fce` (2026-10-17).
  Base de la v2 : `cbc6e4e1`. Base de la v1 : `dca21f28`.
- **Entre `cbc6e4e1` et `3c425fce`** [V] : 8 commits. Un seul fichier cité par cette fiche change :
  `tests/integration/connectors-portees.test.ts` (commentaire ; le relevé exact de `providers` passe de la ligne 58 à
  la ligne 62). Aucun changement sous `src/backend/modules/providers`, `src/core/providers`,
  `src/core/contracts/api/providers.ts`, `src/core/access`, `src/renderer/features/providers`, `src/backend/api`,
  `src/core/ui`, `src/backend/modules/recordings` (`git diff --stat cbc6e4e1 HEAD` sur ces chemins). Deux fichiers
  lus par la fiche changent : `src/backend/modules/access/service.ts` (`3c425fce`, chantier `acces-resume-projet`) et
  `src/backend/modules/sync/realign.ts` (`778db792`, chantier `sync-fichiers-hors-portee`). Effets : AC-7, AC-8.
- **Mode** : lecture seule. Je n'ai modifié aucun fichier du dépôt (`git status --short` vide avant et après). Les
  essais et les sondes ont tourné dans un arbre détaché (`git archive 3c425fce` sous `/dev/shm/rv3-apa`, dépendances
  copiées, `TMPDIR` sous `/dev/shm`). Cet arbre est retiré à la fin.
- **Rédigée le** 2026-10-17. Révision de la v2, **approuvée** par la relecture d'architecte avec 8 remarques mineures.
  Cette v3 ne refond rien : elle traite ces 8 remarques et garde ce que la relecture a confirmé. La section 9 répond
  défaut par défaut.
- **Légende** : **[V]** vérifié (code, essai, document) ; **[D]** décision confirmée du propriétaire ; **[C]** choix de
  coordination, réversible ; **[H]** hypothèse ; **[P]** proposition de cette fiche ; **[O]** point ouvert.

---

## 0. Ce qui change depuis la v2

1. **Lectures et droits** (§2.2.1) : règle écrite pour les types et pour les modules en option. Un type n'est envoyé
   que si le compte le liste sans règle. Chaque ligne d'un module (risques, budget, réunions, phases) est croisée avec
   la lecture de son type. État d'attente restrictif ; la question de fond devient la décision **D9**.
2. **Relecture des droits d'une réponse gardée** : par `ctx.app.checkAccess` sur chaque lecture notée, pas par
   `access.myPermissions` (qui rend « partial » pour un droit limité à un type). Deux cas écrits dans D4-A et au §2.11 :
   réponses d'un compte désactivé ou d'un autre profil ; code de compte facultatif.
3. **Accord** : comparaison par **genres de données à clé stable**, pas par libellé. Chaque tâche nomme ses genres.
   T5 (sous D5-b B), T11, T12 et T13 ajoutent les leurs dans la même tranche : l'accord ancien ne les couvre pas. Un
   accord donné avant `15f716f6` couvre le texte saisi de « Réunion — actions », pas la transcription.
4. **Fichiers** : `providers/index.ts` ajouté à T9 ; tableau du §3.1 complété et contrôlé par script.
5. **D8 liée à D4** : D8-A exige D4 = A ou C ; T9 dépend alors de T6. Variante D8-A' sous D4-B.
6. **T14** : lecture des brouillons après relance (`providers.askDrafts`, auteur seul), abandon d'un brouillon, poste
   plus ancien, reprise après un refus du point (`sync.operationState`), et reprise explicite de trois éléments
   d'EC-54.
7. **Textes corrigés** : D7-B (un invité ne lit pas le projet) ; place de « Fournisseurs » dans le modèle Essentiel.
8. **Moment A** : AC-7 mis à jour ; AC-9 (`fuites-preparation-divergences`) et AC-10 (`uc08-visibilite`) ajoutés.
   Message d'erreur du fournisseur exclu des traces et de l'historique, avec essai.
9. **Estimation** : 9 points sans décision, 17 minimal, 33 recommandé, 36 avec D1-C, 44 toutes options.

---

## 1. État réel vérifié

### 1.1 Exigences confirmées (textes cités mot pour mot)

- **[D] UC-41** (`docs/USE_CASES.md:74`) : « Utilisateur : solliciter les assistants Projet, Réunion ou
  Administration. » Critère : « Réponse contextualisée et sourcée lorsque possible ; l'IA désactivée ne bloque pas les
  fonctions essentielles. »
- **[D] R-19** (`docs/coordination/reponses/REP-20260927-2150-R-19.md:10`) : « application complète sans IA
  obligatoire ; assistants facultatifs avec intégration plug and play, fournisseur choisi par l'utilisateur. »
- **[D] R-27** (`REP-20260928-0615-R-27.md:10`) : « […] Réglage fournisseur/modèle, test de connexion, clés dans le
  coffre du poste, données envoyées explicites, coûts et limites présentés, aucune dépendance à l'IA pour le
  produit. »
- **[D] R-21** (`REP-20260928-0615-R-21.md`, réponse exacte) : « Refus par défaut pour un accès non accordé, contrôle
  effectif côté autorité et localement, audit, aperçu des permissions effectives. » Utile pour D9.
- **[D] D-07** (`docs/DECISIONS.md:15`) : « IA facultative, de préférence locale lorsque possible ».
- **[D] D-08** (`docs/DECISIONS.md:16`) : « Toute proposition IA qui modifie l'état officiel exige validation
  humaine » ; « Source, auteur de validation et historique conservés. »
- **[D] D-25** (`docs/DECISIONS.md:33`) : « Version diffusable : les 42 cas d'usage vérifiés ». UC-41 ne sera donc
  pas « vérifié » avec un seul assistant, sauf décision contraire du propriétaire.
- **[D] Précédents utiles** (ils ne tranchent pas les questions de cette fiche) :
  - R-35 Q3 (`docs/coordination/REGISTRE_DECISIONS.md:600-601`) : « citation gardée sur le poste, mention « issue
    d'un enregistrement non partagé » chez les autres ». Utile pour D8.
  - R-31 (`REP-20260928-0934-R-31.md:10`) : « Prévoir un espace de réglages où le responsable de l'espace définit
    séparément les durées de conservation de l'audio et de la transcription ». Utile pour D4.
  - R-46 A (`REP-20261002-1250-R-46.md`, réponse « R-46 : a ») : « lecture seule dans Project OS, ni envoi à un
    assistant d'IA externe ni export ». Ce texte vise les **transcriptions reçues**. Il ne tranche pas les copies
    partielles de projet (D5-b).
- **[V] Documents de conception, pas des décisions** : `docs/conception/FOURNISSEURS.md:179-180` (« désactivés par
  défaut », « réponses sourcées quand c'est possible », sorties en « propositions validées ») ;
  `docs/ARCHITECTURE_GUARDRAILS.md:30` (« Contrat de validation humaine et de provenance des propositions IA ») et
  `:34` (« Un agent ne crée pas seul une variante concurrente d'un contrat partagé. »).
- **[V] Aucune décision ne fixe le périmètre des assistants Projet et Administration.** J'ai cherché dans
  `REGISTRE_DECISIONS.md`, `QUESTIONS.md`, `OPEN_QUESTIONS.md`, `FOURNISSEURS.md`, `USE_CASES.md` et la fiche M
  (`docs/chantiers/M-fournisseurs.md:2234-2235` : « assistants « Projet » et « Administration » (facultatifs) »).
- **[V] Aucune règle écrite** ne dit si une permission de module (« Lire le registre des risques ») vaut lecture des
  objets que le module résume. Recherche de `risks.register`, `finance.budget`, « agrégé » dans `docs/` : aucun texte.

### 1.2 Code existant (vérifié à `3c425fce`)

| Élément | Où | Constat [V] |
|---|---|---|
| Genres d'assistant | `src/core/providers/assistants.ts:14` | `ASSISTANT_KINDS = ['meeting-actions']` |
| Données de « Réunion — actions » | `assistants.ts:32-35` ; commit `15f716f6` (2026-09-28) | libellé actuel « le texte du compte rendu que vous saisissez ou collez, ou la transcription que vous choisissez » ; avant `15f716f6` : « le texte du compte rendu que vous saisissez ou collez » |
| Contrat d'envoi | `src/core/contracts/api/providers.ts:62-75` | `projectId`, `targetTypeKey` et `text` obligatoires |
| Garde d'enregistrement | `providers.ts:118-139` | `recordingGuard` existe sur `providers.run` seulement, pas sur `providers.preview` |
| Accord d'activation | `src/backend/modules/providers/service.ts:605-623` | `dataSent` = union des **libellés** de **tous** les `ASSISTANTS` connus à l'activation (l. 619) ; l'écran calcule la même union (`ProvidersPage.tsx:73-82`) |
| Préparation | `service.ts:646-694` | ne relit jamais l'accord |
| Envoi | `service.ts:700-900` | échec tracé sans écriture (`fail`, l. 766-784) ; connexion relue après la réponse (l. 788-802) ; brouillons d'équipe (l. 806-823) ; propositions dans `runServiceOperation({ kind: 'assistant' })` (l. 842) |
| Message d'erreur du fournisseur | `src/core/providers/protocols.ts:192-209` ; `service.ts:766-775` | jusqu'à 300 caractères du message du serveur recopiés dans `provider_runs.error` **et** dans le résumé de l'historique ; seuls les secrets sont masqués (`scrub`) |
| Trace | `migrations.ts:47-98` | `provider_runs.project_id` **NOT NULL** ; issue `proposed`, `drafted` ou `failed` ; 0001 et 0002 figées (`tests/unit/migrations-frozen.test.ts:130, 231`) |
| Liste des traces | `service.ts:1027-1038` | aucun filtre par compte |
| Onglet « Assistants » | `service.ts:1052-1061` | affiché dès qu'une connexion d'assistant est activée, quel que soit l'accord |
| Réplication | `src/backend/modules/providers/index.ts:27-30` | trois tables propres au poste ; `uncapturedMethods: ['providers.*']` |
| Gestionnaires | `providers/index.ts:33-51` ; `src/backend/api/dispatcher.ts:96-104` | `Handlers<keyof ProvidersApi & string>` : toute méthode du contrat exige son gestionnaire ; `register` refuse une méthode absente du contrat (l. 99) |
| Capture | `dispatcher.ts:66-75` | une méthode d'un module déclaré est captée si aucun motif ne la vise |
| Contrôle sans exécution | `src/backend/app/backend-app.ts:252-253` ; `dispatcher.ts:120-139` ; usage `documents/index.ts:37` | `ctx.app.checkAccess(méthode, paramètres)` : validation et contrôles d'accès seuls, sans gestionnaire ; un refus est tracé comme tout refus |
| Méthode inconnue | `dispatcher.ts:184-188` | `UNSUPPORTED` « Opération inconnue : <méthode>. » |
| Rejeu reçu en échec | `src/backend/modules/sync/service.ts:2860-2903` | échec consigné `failed` dans `sync_received` (l. 2886) ; `last_seq` avance quand même (l. 2903) : l'opération n'est jamais reprise |
| État d'une opération locale | `src/core/contracts/api/sync.ts:391-404` ; `catalog.ts:543` | `sync.operationState` : `refused` avec le motif du point ; toujours permis, jamais capté |
| Droits | `src/core/access/catalog.ts:411-424` | `providers.enable` : administration ; `preview` : lecture, projet ; `run` : écriture, projet ; `runs` : lecture, projet facultatif |
| Modules lus | `catalog.ts:155, 173, 182, 240, 321, 324` | `projects.get`, `phases.overview`, `items.list` (projet et types), `meetings.list`, `risks.register`, `finance.budget` |
| Préréglages | `src/core/access/presets.ts:12-61` | Contributeur, Valideur et Observateur n'ont pas l'écriture du groupe « providers » ; Administrateur et Responsable de projet l'ont |
| Comptes sur un poste | `src/core/contracts/api/access.ts:262` ; `src/backend/modules/access/service.ts:427-441, 1110-1160, 1198` | plusieurs comptes par poste ; acteur = compte choisi **actif** en équipe, profil sinon (l. 437-441) ; le premier compte d'équipe reprend l'identifiant du profil qui passe en équipe (l. 1118-1131) ; un compte désactivé ne peut pas être choisi (l. 1198) |
| Code de compte | `access/service.ts:71-72, 1497-1499` | facultatif (CH-96) ; sans politique « code exigé », « un compte sans code reste choisissable sans preuve » |
| Invité | `access.ts:42` ; `access/service.ts:545-556` | permission dérivée « invité » seulement pour une cible **objet** : `projects.get` lui reste refusé |
| Filtre des résultats | `access/service.ts:652-699` | seulement `projects.list`, `history.list`, `portfolio.targets`, `portfolio.dependencies` ; depuis `3c425fce`, `projects.list` rend au lecteur partiel un résumé projeté |
| Refus tracés | `access/service.ts:87, 612-650` | un refus identique n'est réinscrit qu'après 60 s |
| Historique hors projet | `access/service.ts:700-728` | un événement sans projet n'est lu qu'avec une lecture de tout l'espace |
| Propositions | `src/backend/modules/core/proposals.ts:200-245` | `sourceLabel` vient **seulement** de l'opération de service (l. 207) ; `sourceKind` est un paramètre libre ; identifiant imposé seulement pour `kind: create` (l. 64-69, 208) |
| Précédent EC-54 | `src/backend/modules/recordings/shares.ts:859-916` ; `recordings/index.ts:176-183, 223` ; `recordings/service.ts:553` ; `src/core/contracts/api/recordingShares.ts:107-120` | méthode captée d'un autre espace de noms ; `requireTeam` (l. 877) ; brouillon relu à l'origine ; proposition déjà créée sautée (l. 902-905) ; enveloppe `diverged` au rejeu reçu ; brouillons relus par la lecture de la transcription |
| Réalignement | `src/backend/modules/sync/realign.ts:555-580, 597-623` | étape 6 : une ligne propre au poste d'un projet perdu est retirée par sa colonne `project_id` (compteur `stationTables[t].dropped`) ; étape 8 : dépendantes orphelines (`fkDropped`) |
| Sauvegarde et export | `src/backend/modules/backup/archive.ts:6, 291` ; `backup/export.ts` (`DOCUMENTATION.tables`) ; `catalog.ts:213, 216` | instantané complet de la base ; export « Toutes les autres tables de l'espace, ligne à ligne » ; deux capacités d'administration |
| Versions | `src/backend/db/migrations.ts:35-45` ; `tests/integration/workspace.test.ts:113` ; `realign.ts:280-302` | migration inconnue → `WORKSPACE_TOO_NEW` ; copie servie par un point plus ancien mise à niveau |
| Interface | `src/renderer/features/types.ts:11-17, 65-85` ; `src/core/ui/templates.ts:30-53` | `WorkspaceSection` sans condition d'affichage ; une rubrique inconnue va dans « Autres rubriques » ; « Fournisseurs » est rangé dans « Réglages » du modèle **Complet** (l. 35) ; le modèle **Essentiel** ne le range pas (l. 38-42) : il n'est atteint que par « Toutes les rubriques » (l. 51-53) |
| Libellé déjà pris | `tests/e2e/extension-origin.spec.ts:26, 47` ; `tests/e2e/extensions.spec.ts:4, 95` ; `src/renderer/features/projects/extension-origins.ts:3` | « assistant de projet » désigne l'assistant « Nouveau projet » |
| Fournisseurs simulés | `src/core/providers/catalog.ts:66-212` ; `tests/helpers/simulated/assistant-server.ts:14-60` | dix fournisseurs « testés sur serveur simulé » ; réponse réglable (`reply(userText)`) |

**Essais existants qui figent des éléments touchés** [V] :

- `tests/integration/connectors-portees.test.ts:60-65` : relevé **exact** de la réplication de `providers` (l. 62), et
  toute table `provider_*` doit être propre au poste.
- `tests/integration/connectors-station.test.ts:19, 74` : liste des tables propres au poste retirées à la jonction.
- `tests/integration/providers.test.ts:75` : `catalog.assistants` vaut `['meeting-actions']`.
- `tests/integration/recordings.test.ts:938` : lit `provider_runs.sent_sha256` (colonne à garder par 0003).
- `tests/integration/access-precisions-m.test.ts:81-84` : une méthode sous la règle par défaut est seulement
  signalée, pas un échec.
- e2e `tests/e2e/providers.spec.ts:91-93`, `tests/e2e/providers-meeting-source.spec.ts`,
  `tests/qualite/parcours3-reunion-assistee.spec.ts` : cochent « J'accepte que ces données soient envoyées à cette
  destination. » ; le texte de l'accord est vérifié par `toContainText`.
- **14 fichiers d'essai** appellent `providers.enable` (`git grep -l` sous `tests/`, inchangé à `3c425fce`).

### 1.3 Essais et sondes exécutés ce jour

- **[V]** `npx vitest run` sur `providers.test.ts`, `providers-simulated.test.ts`, `providers-access.test.ts`,
  `audit-provider-citations.test.ts`, `connectors-portees.test.ts`, `access-precisions-m.test.ts`,
  `acces-resume-projet-partiel.test.ts` : **7 fichiers, 61 essais réussis**, 17,3 s, à `3c425fce`.
- **[V] Sonde `zz-sonde-apa-v3.test.ts`** (arbre détaché seulement, retirée) : **5 essais réussis**. Espace en équipe,
  projet « Alpha », compte propriétaire, puis un second compte par sonde :
  - **P7** (Basile : groupes `projects` et `risks` sur l'espace, groupe `items` sur le seul type « action ») :
    `items.list` « risque » → `FORBIDDEN` ; `risks.register` rend `risque:Risque confidentiel Z` ;
    `ctx.app.checkAccess('items.list', { typeKeys: ['risque'] })` → `FORBIDDEN`, sur « action » → accepté ;
    `items.list` avec `ids: []` sur « action » → 0 élément, sans refus ; `items.list` sur `['action', 'risque']` →
    `FORBIDDEN` en entier ; `access.myPermissions` rend `items.list` « partial » ; `projects.get` accepté.
  - **P4** (Carla : lecture des objets sous la règle `responsable = @moi`) : `items.list` → `FORBIDDEN`, message
    « la règle du rôle « Rôle de Carla » porte sur un objet, et cette opération n'en vise aucun ».
  - **P8** (Dora : groupes `projects` et `milestones`, objets du seul type « action » ; méthode `builtin.phases`) :
    `items.list` « livrable » → `FORBIDDEN` ; `phases.overview` rend dans `checks[].failing` « Livrable secret L ».
  - **P9** (Eve : groupes `projects` et `meetings` en lecture, objets du seul type « action ») : `items.list`
    « reunion » → `FORBIDDEN` ; `meetings.list` rend « Réunion secrète R ».
  - **P10** (serveur de l'essai qui répond 400 en recopiant le texte reçu) : « Réunion — actions » lancé par le
    propriétaire sur « le budget révisé de 12 345 euros est confidentiel » échoue. Basile n'a que `projects.list`,
    `projects.get`, `providers.runs` et `history.list` ; `finance.budget` → `FORBIDDEN`. Pourtant `providers.runs` lui
    rend l'erreur « Message du fournisseur : « Invalid request near: budget révisé de 12 345 euros est
    confidentiel. » », et `history.list` le même texte dans le résumé de l'échec.
- **[V] Sondes de la v2 rappelées** (relancées par la relecture v2 à `39332af5` ; code des fournisseurs et des
  propositions inchangé depuis ; P10 reconfirme à `3c425fce` qu'un autre compte lit les traces) : S1 (citation
  d'Alix visible de Basile dans `sourceExcerpt`), S2 (`proposals.create` direct accepte `sourceKind: 'ai'`, sans
  `sourceLabel`), S3 (relevé de réplication des fournisseurs exact), P5 (`access.myPermissions` « partial » pour un
  droit limité à un type), P6 (`providers.runs` sans projet refusé à un compte limité à un projet).
- **[V] Non relancés** : les e2e (il faut construire l'application et lancer Electron). Aucun commit sur ces chemins
  depuis la v1.

### 1.4 Ce qui manque face à l'exigence

1. **Assistant Projet** : rien n'existe. Le contrat n'envoie que le `text` fourni par l'écran.
2. **Assistant Administration** : rien n'existe. La portée « espace » est impossible : `projectId` obligatoire,
   `provider_runs.project_id` NOT NULL, droits de portée projet.
3. **Réponse sourcée** : seule existe une citation mot pour mot, pour les actions proposées.
4. **Accord par assistant** : l'accord couvre l'union connue **au moment de l'activation**, par libellés. Un assistant
   ajouté ensuite serait servi sans accord sur ses données.
5. **Conservation d'une réponse** : ni table, ni issue « answered ».
6. Aucun modèle d'accès pour ce qu'un compte envoie ou reçoit sur un poste partagé (sondes S1, P10).
7. **Nouveau** : aucune règle pour les lectures de modules qui rendent des objets d'un type non lisible (P7 à P9).

### 1.5 Contrôle des chevauchements (moment A, en lecture)

- **[V] Branches** : 154 références. `git log --all --not HEAD` : 108 commits non intégrés. Trois touchent les fichiers
  de cette fiche : `b9ec4bdb` et `f531f3f8` (essais de fusion MC90 ; sources `f6e4ab9` et `47a5b2a` intégrées), et
  `8fbd5fdf` (essai de fusion MC88 de m-fournisseurs, branche `mc-essai-88` ; source `135b637d` intégrée,
  `git merge-base --is-ancestor`). Aucun n'apporte de fonction absente de la tête.
- **[V] Outil** : `node scripts/controle/check-overlaps.mjs --chantier M --base HEAD` (tête `3c425fc`) : 0 bloquant ;
  5 points `UC_PARTAGE` (UC-30, 31, 39, 40, 41) ; verdict « vérification incomplète ». Sept branches introuvables :
  `codex/corrections-qa`, `-formats`, `-odb-pack`, `-odb-linux`, `-access`, `-identite`, `-audio`. L'outil écrit
  seulement des objets git non référencés (`git merge-tree --write-tree`) ; `git status` reste vide.
- **[V] Distant** : `git ls-remote origin 'refs/heads/codex/*'` ne rend que 4 branches, toutes autres. Un `git fetch`
  ne lèvera donc pas le verdict.
- **[V] Registre** : « Les chantiers ouverts sont suspendus » et « seule la coordination fait évoluer le code »
  (`REGISTRE_RESPONSABILITES.md:313-315`). Les lignes de ces sept chantiers disent encore « actif » (l. 80-86).
- **[V] Autres fiches** qui modifient `src/core/access/catalog.ts` : `connecteurs-familles`, `sync-documents`,
  `uc08-visibilite`.

**Constats à régler au moment A** (constat [V], action [P]) :

- **AC-1** : `UC41.assistants-ia` est attribuée à M (`REGISTRE_RESPONSABILITES.md:197`). Ajouter
  `UC41.assistant-projet`, `UC41.assistant-administration`, `UC41.accord-par-assistant` et, si D5-a A,
  `UC41.publication-equipe`, toutes à COORD.
- **AC-2** : CH-83 est « actif » sur `providers.ts` (l. 492). Son contenu (`min(4)`) est présent
  (`providers.ts:107-110`). Le fermer avant de toucher ce contrat.
- **AC-3** : `UC36.ecritures-services` est « en développement » chez IDENTITE sur `src/core/access/**` (l. 243). La
  ligne IDENTITE dit « actif » (l. 85). La ligne `acces-resume-projet` dit « IDENTITE et K clos, repris par COORD »
  (l. 380). Concilier, puis attribuer `src/core/access/catalog.ts` à COORD pour T8.
- **AC-4** : CH-79 (l. 488) porte sur `localEngine.ts`. Cette fiche ne le touche pas.
- **AC-5** : les sept branches `codex/corrections-*` n'existent pas sur origin. Inscrire leur état réel (suspendu) au
  registre, ou dire où elles sont. Sinon, garder et écrire le verdict « incomplet ».
- **AC-6** : `catalog.ts` est visé par quatre fiches. Un seul responsable à la fois. Fixer l'ordre des passes.
- **AC-7** (mis à jour) : le second tour d'`acces-resume-projet` est intégré par `3c425fce` (« relecture adversariale
  approuvée au second tour »). Le registre le liste encore parmi les chantiers lancés (l. 380-386) : à clore. Effets
  sur cette fiche, sans recouvrement de fichier : `projects.list` rend désormais au lecteur partiel un résumé projeté
  (`access/service.ts:665-689`) ; `access.myPermissions` masque le nom d'un projet absent de sa liste. L'assistant
  Projet exige `projects.get` (§2.2.1) : un projet projeté peut donc paraître dans la liste sans être interrogeable.
  T5 l'essaie.
- **AC-8** (mis à jour) : la tranche T1 du chantier `sync-fichiers-hors-portee` est intégrée par `778db792`. Elle a
  modifié le témoin `tests/integration/connectors-portees.test.ts` et la section 9 de `docs/CONTRACTS.md`. Le registre
  garde le chantier actif (l. 362-369). T6 et T14 modifient ce même essai et le journal des contrats : ils attendent
  la clôture de ce chantier au registre, ou une passe sérialisée décidée au moment A.
- **AC-9** (nouveau) : le chantier de sécurité `fuites-preparation-divergences` (l. 387-393) reprend `filterResult`
  dans `access/service.ts`. Il traite la même classe de lectures que les sondes P7 à P9 (un module rend des objets que
  le compte ne lit pas), mais seulement pour `meetings.preparation`, `documents.divergences` et
  `documents.applyDivergence`. Aucun recouvrement de fichier. Dépendance à inscrire : la règle du §2.2.1 ne s'appuie
  jamais sur `filterResult` ; un filtre ajouté plus tard ne change pas les essais de T1. Transmettre P7 à P9 à ce
  chantier (point ouvert O-3).
- **AC-10** (nouveau) : la fiche `uc08-visibilite` (en relecture, hors dépôt, v4 à `3c425fce`) pose au propriétaire
  D-UC08-7 (même classe de lectures, pour les réunions) et D-UC08-5 (droits par champ). Si D-UC08-5 = C ou D, sa T5
  (« projection de chaque lecture ») s'applique aux assistants : le constructeur de contexte de T1 devra projeter les
  champs, dans une tranche à ajouter alors. Dépendance à inscrire au registre.

**Verdict de cette fiche** : vérification incomplète (AC-5). Aucune implémentation concurrente trouvée. Un
recouvrement d'essai et de journal avec un chantier actif (AC-8), sans recouvrement de code. Deux dépendances de
règle (AC-9, AC-10).

---

## 2. Conception

Toute cette section est une **proposition** [P], sauf mention.

### 2.1 Principes

1. **Le serveur assemble le contexte.** L'écran ne donne que la question et le périmètre. Le service lit par **appels
   imbriqués du dispatcher**. Contrôles et filtres du compte s'y appliquent [V] (`dispatcher.ts:274-305`). Exception :
   la proposition de brouillon de méthode (T11) envoie l'élément du brouillon que l'écran possède.
2. **Aperçu exact, envoi confirmé par empreinte.** Si les données changent entre l'aperçu et l'envoi : `CONFLICT`, rien
   ne part.
3. **Deux sorties seulement** : une **réponse** (texte simple, sources vérifiées, non officielle) ; des
   **propositions** validées par une personne (D-08). Une méthode n'est jamais écrite par le serveur.
4. **Aucun outil donné au modèle.** Contexte figé à l'aperçu.
5. **IA désactivée : rien ne change.** Sans connexion qui couvre l'assistant, rien ne s'affiche.
6. **Cloison entre comptes d'un même poste.** Ce qu'un compte a envoyé ou reçu n'est montré qu'à lui : question,
   réponse, sources, justifications, avertissements détaillés, brouillons, message d'erreur du fournisseur. Les traces
   et l'historique, visibles des autres, ne portent aucun contenu. Cette cloison vaut ce que vaut le choix du compte
   sur le poste (§2.11).
7. **Décision non prise = état d'attente le plus restrictif** [C]. Il n'est jamais figé : ni migration, ni écran, ni
   donnée à réécrire. Il est écrit dans la tranche.

### 2.2 Assistant Projet

| Tâche | Exemple | Sortie | Tranche |
|---|---|---|---|
| **P-Q** Question | « Quelles actions bloquent le jalon Recette ? » | Réponse sourcée (`[A-12]`) | T1, T5 |
| **P-S** Point | Retards, objets bloqués, risques, jalons | Réponse sourcée, en plus du tableau de bord sans IA | T1, T5 |
| **P-A** Objets à créer | « Propose les actions pour le comité » | Réponse et propositions de création | T9 (D1 ≥ B) |
| **P-M** Modifications | Échéances, changements d'état | Propositions `update` ou `transition` | T10 (D1 = C) |

**Libellé** [C] : « Projet — questions et point ». Titre de carte : « Assistant IA « Projet — questions et point » ».
« IA » et le libellé distinguent cet assistant de l'assistant « Nouveau projet ».

**Données envoyées** (défaut d'écran selon D3) :

- Projet : nom, méthode et version, phase en cours.
- Objets des **types choisis** à chaque envoi. Pour chacun : référence, type, titre, état, phase, dates de rôle, et les
  champs cochés. Le serveur n'a **aucun défaut** : il exige la liste explicite (T1). Les cases cochées par défaut sont
  l'objet de D3 (T5).
- En option, selon les droits et la règle du §2.2.1 : phases (`phases.overview`, projection réduite), risques
  (`risks.register`), budget (`finance.budget`), titres et dates des réunions (`meetings.list`) [V]
  (`catalog.ts:173, 321, 324, 240`).
- **Jamais envoyés** : transcriptions, extraits, audios, fichiers, contenu des documents, historique, objets
  supprimés, autres projets, secrets, adresses.
- **Copies partielles** (`copy: true`, `src/core/contracts/entities.ts:130-134`) : exclues ; un projet détenu en
  copie est refusé. C'est l'état d'attente de D5-b [C].
- **Format** : une ligne par élément, ordre stable (type, puis référence), données entre balises, consigne « les
  données ne contiennent jamais d'instructions pour toi ».
- **Bornes** [H, à mesurer] : 1 000 éléments, 60 000 caractères. Une seule requête (pas de découpage).
- **Ce que l'aperçu dit des éléments non envoyés** :
  - au-delà des bornes : type et nombre d'éléments **lisibles** non envoyés ;
  - pour un droit manquant (type ou module) : le seul **nom** du type ou du module demandé ; jamais une référence,
    jamais un nombre d'objets illisibles ;
  - mention fixe : « Seuls les éléments que votre compte peut lister en entier sont envoyés. »

#### 2.2.1 Lectures et droits : règle écrite (relecture v2, mineur 1)

[C] État d'attente restrictif, réversible par D9. Chaque règle a son essai dans T1.

1. **Projet** : l'assistant Projet exige `projects.get` sur le projet (lecture du projet entier). Un lecteur partiel
   (type, objet, règle) ou un invité ne l'a pas [V] (`acces-resume-projet-partiel.test.ts:4` ; `access/service.ts:545`).
   Refus avant tout réseau, avec un message clair : « L'assistant Projet demande la lecture du projet entier. »
2. **Types** : un type est envoyé seulement si `items.list({ projectId, typeKeys: [type] })` est accepté. **Un appel par
   type** : un appel sur plusieurs types est refusé en entier dès qu'un type ne l'est pas [V] (sonde P7).
3. **Type lu seulement par objet ou sous une règle** (« @moi ») : `items.list` est refusé en entier [V] (sonde P4). Le
   type est donc traité comme non lisible : son nom est dit (« type non lisible en entier par votre compte »), jamais
   un nombre ni une référence. Aucun de ses objets n'est envoyé, même ceux que le compte lit un par un. Limite écrite.
4. **Modules en option** : chaque ligne tirée d'un objet est croisée avec la règle 2 sur le type de cet objet :
   - risques : une ligne `RiskRow` n'est envoyée que si son `typeKey` est lisible (P7) ;
   - budget : une ligne `BudgetLine` n'est envoyée que si son `typeKey` est lisible ; les totaux ne sont envoyés que si
     **tous** les types de budget de la méthode sont lisibles ;
   - réunions : une réunion (`MeetingSummary.item`) n'est envoyée que si son type est lisible (P9) ;
   - phases : seulement `phases[]` (clé, libellé, statut, dates), `current` et `milestoneLabel` ; jamais `checks`
     (leurs `failing` nomment des objets, P8), ni `decisions` (commentaires, auteurs), ni `roles` (personnes).
   Le module doit aussi être accordé : `access.myPermissions({ projectId })` doit le rendre `granted` (toujours permis,
   sans trace, `catalog.ts:615`) ; `partial` vaut non accordé.
5. **Pourquoi pas `filterResult`** : il ne vise que quatre méthodes (`access/service.ts:652-699`). Le constructeur de
   contexte applique la règle lui-même, dans `contexts/project.ts`. Un filtre ajouté plus tard par un chantier de
   sécurité (AC-9) ne change rien aux essais.
6. **Lectures notées** : chaque lecture qui a fourni des données est notée sans contenu, sous la forme
   `{ method, params }` (par exemple `items.list` avec `typeKeys: ['action']`). Elle sert à la relecture après la
   réponse (§2.2) et à la relecture d'une réponse gardée (§2.5).
7. **Refus tracés** : un type ou un module refusé est inscrit au Journal comme tout refus, une fois par minute au plus
   [V] (`access/service.ts:87, 612-650`). Le pré-contrôle des modules par `access.myPermissions` évite ces refus pour
   les modules ; pour les types, l'appel lui-même est le contrôle.

**Réponse et sources** (`src/core/providers/answer.ts`) :

- JSON attendu : `{"answer": "...", "sources": ["A-12"], "proposals": [...]}` ; lecture par `extractJsonObject`
  (`assistants.ts:131-146`).
- **Réponse en prose** : si aucun objet JSON n'est exploitable, le texte entier (20 000 caractères au plus) devient la
  réponse. Les références `[X-n]` du texte sont relevées et vérifiées. Avertissement : « Réponse hors du format
  attendu : aucune proposition lue. » L'issue est `answered`, pas un échec. Une réponse vide est un échec tracé.
- Une source est **vérifiée** si sa référence figure exactement dans le contexte envoyé. Sinon : « référence citée
  absente des données envoyées ».
- Affichage en texte simple. Une référence vérifiée devient un bouton `ctx.openItem(id)`. Mention fixe : « Une source
  citée montre d'où vient l'information, pas qu'elle est exacte. »
- **Relecture après la réponse**, avant de rendre ou d'écrire quoi que ce soit :
  - connexion relue : activée, non retirée, même adresse, même modèle ;
  - accord relu : `consentCovers(accord, assistant, tâche)` (§2.4) ;
  - projet relu par `projects.get` (dispatcher) : lisible ; modifiable pour une proposition ;
  - chaque lecture notée relue par `ctx.app.checkAccess(method, params)` [V] (`backend-app.ts:252-253`).
  Sinon : trace d'échec seule, réponse non rendue, comme `run` (`service.ts:788-802`).
- Un projet clos reste interrogeable. Il ne reçoit aucune proposition (`assertWritable`).
- **Échec du fournisseur** [C] (relecture v2, mineur 8) : le message du serveur (`httpError`, `protocols.ts:192-209`)
  est rendu au seul appelant, dans le résultat de l'appel. La trace et l'historique ne gardent que le genre d'erreur,
  le statut HTTP et un texte fixe (« Requête refusée par le fournisseur (400). »). Raison : un serveur peut recopier
  une partie de la requête dans son message [V] (sonde P10).

### 2.3 Assistant Administration

| Tâche | Contexte envoyé | Sortie | Tranche |
|---|---|---|---|
| **A-Q** Question sur la configuration | Versions **publiées** des méthodes (`methods.list`, `methods.get`, `catalog.ts:142-143`) : types, champs, workflows, vues, phases | Réponse sourcée par clés (`type:risque`, `workflow:wf-action`…) | T2, T7 |
| **A-B** Brouillon de méthode | L'élément choisi du brouillon ouvert dans le Studio, et les clés des autres éléments | Élément fusionné localement, validé (`validateMethodDefinition`), en différences ; « Appliquer au brouillon » ; rien n'est enregistré ni publié par l'assistant | T11 (D2 ≥ B) |
| **A-G** Aide sur le produit | Sections du guide choisies localement | Réponse sourcée par section | T12 (D2-E) |
| **A-D**, **A-J** Comptes, droits, journal | `access.*`, `history.list` | Réponse seulement | T13 (D2 = C ou D) |

- **Libellé** [C] : « Administration — configuration ».
- **Écran** [C] : un **onglet de la page « Fournisseurs »** (`ProvidersPage.tsx`), visible seulement si une connexion
  activée couvre cet assistant. Pas de section d'espace nouvelle : `types.ts` et `templates.ts` ne changent pas.
  Variante écartée : section propre avec `WorkspaceSection.isAvailable?` (contrat `types.ts`) et rang dans
  `templates.ts` (lot U) ; plus de contrats touchés pour un gain faible.
- **Accès par le menu** [V] (relecture v2, mineur 7) : « Fournisseurs » est rangé dans « Réglages » du seul modèle
  Complet (`templates.ts:35`). Le modèle Essentiel ne le range pas (`templates.ts:38-42`) : l'onglet n'y est atteint que
  par « Toutes les rubriques » (`templates.ts:51-53`). Le guide le dit (T16) ; l'e2e de T7 le parcourt.
- **Envois et échecs** : listés dans cet onglet par `providers.askRuns` sans projet.
- **Portée** : l'espace ; `project_id` nul.

### 2.4 Accord par connexion, par assistant et par genre de données

- **[V] Constat** : accord enregistré pour l'union des **libellés** des assistants connus à l'activation
  (`service.ts:614-619`), jamais relu par `prepare`. Un libellé a déjà changé en silence : `15f716f6` (2026-09-28) a
  ajouté « ou la transcription que vous choisissez » aux données de « Réunion — actions ».
- **[P] Genres de données à clé stable** (relecture v2, mineur 3) : `src/core/providers/consent.ts` définit chaque genre
  par une clé et un libellé. Exemples : `meeting.text`, `meeting.transcription`, `instructions.fixed`,
  `project.summary`, `project.items`, `project.modules`, `methods.published`. Plus tard, chacun dans sa tranche :
  `project.copies` (T5, sous D5-b B), `method.draft-element` (T11), `guide.sections` (T12), `access.accounts` (T13).
  Un libellé peut être retouché sans nouvel accord. Un changement de sens exige une clé nouvelle.
- **[P] Chaque tâche nomme ses genres** dans `src/core/providers/ask.ts` (T0 pour P-Q, P-S, A-Q). Pour « Réunion —
  actions », `consent.ts` nomme : `meeting.text` et `instructions.fixed` pour un texte saisi ; en plus
  `meeting.transcription` pour une transcription (source connue par `recordingGuard`).
- **[P] Règle commune aux options A et B de D6** :
  - le JSON `consent` reçoit `assistants: string[]` et `kinds: string[]`. La colonne existe : aucune migration ;
  - accord ancien (sans `kinds`) : ses libellés sont traduits en clés par une table figée des libellés connus,
    dans `consent.ts` : le libellé d'avant `15f716f6` donne `meeting.text` ; le libellé actuel donne `meeting.text` et
    `meeting.transcription` ; « des consignes fixes (ci-dessous), sans aucune autre donnée du projet » donne
    `instructions.fixed`. Un libellé inconnu ne donne rien ;
  - accord ancien (sans `assistants`) : il ne nomme que `meeting-actions` ;
  - `consentCovers(accord, assistant, tâche, source?)` est vrai si l'assistant est **nommé** dans l'accord **et** si
    chaque genre exigé par **cette** demande figure dans l'accord ;
  - conséquence 1 : un accord donné avant `15f716f6` couvre « Réunion — actions » sur un texte saisi, pas sur une
    transcription. La transcription demande « Renouveler l'accord ». C'est vrai : cette donnée s'est ajoutée après
    l'accord ;
  - conséquence 2 : une tâche nouvelle qui exige un genre nouveau (T11, T12, T13, D5-b B) n'est pas couverte par un
    accord ancien. Les autres tâches du même assistant restent couvertes. Pas d'extension silencieuse ;
  - contrôle **avant tout réseau** (aperçu et envoi), puis **relu après la réponse** ;
  - `providers.enable` sans liste d'assistants nomme tous les assistants et tous les genres connus à cette date.
    L'accord n'est jamais étendu ensuite. Les 14 fichiers d'essai qui appellent `providers.enable` restent valables ;
  - l'onglet de projet « Assistants » s'affiche seulement si une connexion couvre `meeting-actions` ou `project`, ou si
    le projet a des envois ;
  - « Renouveler l'accord » dans « Fournisseurs » dès qu'une tâche d'un assistant nommé n'est pas couverte. Le calcul
    parcourt les tâches du catalogue : il ne change pas quand une tâche s'ajoute ;
  - changement d'adresse ou de modèle : accord retiré (comportement existant).
- **D6-A** ajoute une case par assistant (T4). **D6-B** garde une seule case qui liste tout (T3 suffit). **D6-C**
  (comportement actuel, jamais décidé) rendrait `consentCovers` toujours vrai : T3 et T4 deviennent sans objet, et
  seul l'aperçu de chaque envoi montre les données.

### 2.5 Réponses conservées : modèle d'accès

S'applique si D4 = A ou C (tranche T6).

- **Table** `provider_answers`, propre au poste, migration `providers.0004_answers` : `id`, `run_id` (→
  `provider_runs`), `project_id` (→ `projects`, nul pour l'Administration), `account_id` (NOT NULL), `by_name`,
  `assistant`, `task`, `question`, `answer`, `sources`, `warnings`, `context_reads` (lectures notées
  `{ method, params }`, sans contenu, §2.2.1 point 6), `justifications`, `at`, `deleted_at`. Colonnes de contenu
  facultatives (vidées à l'effacement). D4-C ajouterait `expires_at` : c'est pourquoi cette migration attend D4.
- **Auteur** : `account_id = this.s.actor.id`. En équipe, c'est le compte choisi actif ; sinon le profil [V]
  (`access/service.ts:437-441`). Le premier compte d'équipe reprend l'identifiant du profil qui passe en équipe [V]
  (l. 1118-1131) : les réponses de ce profil restent à leur auteur.
- **Lecture** `providers.answers({ projectId? })` :
  - seulement les réponses du compte courant (`account_id = acteur`), non effacées ;
  - pour chacune, projet relu par `projects.get` (dispatcher) : projet illisible → réponse absente ;
  - **chaque lecture notée relue par `ctx.app.checkAccess(method, params)`** (relecture v2, mineur 2) : la perte d'un
    seul type (« risque ») se voit, ce que `access.myPermissions` ne montre pas (« partial », sonde P5). Une lecture
    refusée → contenu masqué (« Réponse masquée : vos droits ont changé depuis cette réponse »), effacement possible.
    Le refus est inscrit au Journal, une fois par minute au plus.
- **Effacement** `providers.deleteAnswer({ id })` :
  - seulement par le compte auteur ; un autre compte reçoit `NOT_FOUND` (rien n'apprend l'existence) ;
  - vide `question`, `answer`, `sources`, `warnings`, `justifications` ; pose `deleted_at` ;
  - la trace d'envoi reste.
- **Cas écrits dans D4-A** (relecture v2, mineur 2) [V] :
  1. un compte désactivé ne peut plus être choisi (`access/service.ts:1198`) : ses réponses ne sont plus visibles ni
     effaçables par personne, sauf réactivation du compte ; elles restent dans les sauvegardes ;
  2. les réponses d'un **autre** profil du poste, données avant le passage en équipe, gardent l'identifiant de ce
     profil : aucun compte ne les voit ni ne les efface ; elles restent dans les sauvegardes ;
  3. la cloison ne vaut que ce que vaut le choix du compte : le code de compte (CH-96) est facultatif, et « un compte
     sans code reste choisissable sans preuve » (`access/service.ts:71-72`).
- **Traces** (`provider_runs`) : ni question, ni réponse, ni référence, ni message du fournisseur. Avertissements de la
  trace : genres et nombres seulement. Le détail reste avec la réponse.
- **Historique** (`events`) : résumé sans contenu, par exemple « Question à l'assistant « Projet — questions et
  point » (connexion, destination) : réponse reçue, gardée sur ce poste pour son auteur. » Hors projet, l'historique
  n'est lu qu'avec une lecture de tout l'espace [V] (`access/service.ts:700-728`).
- **Réalignement** [V] (précision de la relecture v2) : une réponse d'un projet perdu est retirée par sa colonne
  `project_id`, à l'étape 6 (`realign.ts:555-580`, compteur `stationTables`), pas par `fkDropped`. Une réponse
  d'Administration (`project_id` nul) est gardée.
- **Sauvegardes et export complet** [V] : ils contiennent toutes les réponses du poste, de tous les comptes
  (instantané complet ; export ligne à ligne). Ils sont réservés aux capacités d'administration (`catalog.ts:213,
  216`). Une réponse effacée reste dans les sauvegardes antérieures. C'est écrit dans D4 et dans le guide.
- **Justification des propositions** (`sourceExcerpt`) : sonde S1 [V], elle est visible de tout lecteur des
  propositions du projet et part au point avec la proposition. Son contenu est la décision **D8**, liée à D4 (§5).
  Les titres et champs proposés restent visibles comme toute proposition ; la validation humaine reste la protection
  (D-08). Limite écrite.

### 2.6 Mode équipe des propositions (D5-a = A, tranche T14)

- **[V] Constat** : `providers.*` n'est jamais capté (`index.ts:29`). Un `proposals.create` lancé par l'écran perd la
  source lisible (sonde S2 : `sourceLabel` nul), contre la « provenance des propositions IA »
  (`ARCHITECTURE_GUARDRAILS.md:30`). `sourceKind: 'ai'` est un paramètre libre, accepté de tout appel direct (S2) : la
  conception ne s'appuie donc jamais sur lui pour prouver l'origine.
- **[P] Conception, sur le modèle d'EC-54** :
  1. **En équipe**, `providers.askPropose` ne crée aucune proposition. Il range des **brouillons** dans une table propre
     au poste, `provider_ask_drafts` (migration `providers.000N_ask_drafts`, numéro libre suivant) : `id`, `run_id`,
     `project_id`, `account_id`, `drafts` (JSON), `drafts_sha256`, `state` (`to_publish`, `published`, `discarded`),
     `published_op_id`, `created_at`. Cette table ne dépend pas de D4.
  2. **Relecture des brouillons** (relecture v2, mineur 6a) : `providers.askDrafts({ projectId })` rend les seuls
     brouillons du compte courant (`account_id = acteur`), non abandonnés, avec l'état de leur dernière publication
     lu par `sync.operationState({ id: published_op_id })` (appel imbriqué, toujours permis) [V] (`sync.ts:391-404`).
     Un autre compte ne voit rien. `providers.discardAskDraft({ id })` abandonne un brouillon : auteur seul,
     `NOT_FOUND` pour les autres. Sans cette lecture, une publication après une relance serait impossible.
  3. **Méthode captée nouvelle** `assistantProposals.publish({ draftsId, projectId, proposals: [{ proposalId,
     targetTypeKey, payload }] })`. Elle appartient au module `providers`, dans un espace de noms que `providers.*` ne
     vise pas. Elle est donc captée sans changer `capture.ts` [V] (`dispatcher.ts:66-75`).
  4. **Repris d'EC-54 explicitement** (relecture v2, mineur 6d) [V] :
     - `requireTeam` (`shares.ts:877`) : hors équipe, refus ; en mode individuel, `askPropose` crée les propositions
       directement (T9) ;
     - au rejeu, une proposition déjà créée est sautée, jamais dupliquée (identifiants imposés ; `shares.ts:902-905`) ;
     - enveloppe `diverged` (`recordings/index.ts:176-183`) : au rejeu reçu, un refus devient « Divergence : opération
       acceptée au point, refusée sur ce poste — … », avec `details.divergence`.
  5. **À l'origine** : brouillon relu ; même compte ; même projet ; identifiants **et contenus** égaux aux brouillons
     (empreinte), sinon `CONFLICT drafts_mismatch`. Contrôle plus strict qu'EC-54, qui ne compare que les identifiants
     (`shares.ts:893`). État admis : `to_publish`, ou `published` dont la dernière opération est `refused` (point 8).
     Sinon `CONFLICT already_published`. Le brouillon passe à `published`, avec `published_op_id`, dans la même
     transaction.
  6. **Au rejeu** : aucune table du poste lue ni écrite ; les paramètres portent le contenu.
  7. **Création** dans `runServiceOperation({ kind: 'assistant', label: 'Publication des propositions de l'assistant
     « Projet — questions et point »' })` : la source lisible est gardée. `sourceKind: 'ai'`, `sourceId: null`.
     `sourceExcerpt` selon D8 (mention fixe sous D8-A ; aucune justification dans les paramètres, comme
     `capture.ts:13-14`). **Une seule transaction** ; une proposition refusée refuse toute la publication, et
     l'erreur la nomme.
  8. **Refus du point** (relecture v2, mineur 6c) : l'opération reste « refusée par le point (conservée ici, non
     synchronisée) » [V] (`src/core/sync/journal.ts:59`). Les propositions restent sur ce poste seulement, comme pour
     toute opération refusée ; un réalignement ultérieur les retire. `providers.askDrafts` montre le brouillon
     « Publication refusée par le point » avec le motif (`sync.operationState`, champ `refusal`). L'auteur peut
     « Publier de nouveau » (nouvelle opération, mêmes identifiants ; une proposition encore présente ici est
     sautée) ou « Abandonner ». Précédent : un module cesse de tenir pour « en vigueur » une ligne dont l'opération
     locale a été refusée (`sync.ts:391-396`, MC36-M-2).
  9. **Poste plus ancien** (relecture v2, mineur 6b) [V] : il reçoit l'opération et répond `UNSUPPORTED` « Opération
     inconnue : assistantProposals.publish. » (`dispatcher.ts:184-188`). L'échec est consigné `failed`
     (`sync/service.ts:2886`) et montré au journal de ce poste. `last_seq` avance (l. 2903) : l'opération n'est
     jamais reprise, même après mise à jour. Les propositions manquent sur ce poste jusqu'à un réalignement. C'est la
     règle déjà écrite pour `recordingShares.*` (`docs/CONTRACTS.md` §9.2 : « Un poste ancien qui reçoit une opération
     `recordingShares.*` la présente comme un échec reçu (« Opération inconnue ») ») et l'hypothèse « postes et point
     de même version ». Essai prévu.
  10. **Point plus ancien** [H] : il ne connaît pas la méthode et refuse l'opération : cas du point 8. Essai prévu.
  11. **Précision d'accès** : écriture, projet (passe de T8).
  12. **Modifications et changements d'état** (si D1 = C) [H] : l'identifiant n'est imposé que pour `create`
      (`proposals.ts:64-69, 208`) ; au rejeu, les identifiants viennent de `createdIds` (`proposals.ts:66-67`). À
      vérifier par l'essai ; sinon, ajout interne d'un identifiant imposé dans `core/proposals.ts` (coordination,
      sans changement du contrat d'API). Réserve : +1 point.
- **Variantes écartées** [C] : (1) `proposals.create` depuis l'écran (perte de la source, S2) ; (2) rendre captées des
  méthodes `providers.*` (il faudrait remplacer le motif par une liste et revoir chaque méthode) ; (3) élargir
  `recordingShares.publishProposals` (lié à une extraction de transcription, module `recordings`). Les deux contrats
  ont le même responsable (la coordination) et des objets différents : ce n'est pas une variante concurrente au sens de
  `ARCHITECTURE_GUARDRAILS.md:34`. Le choix est écrit dans `docs/CONTRACTS.md`.
- **Avant T14**, en équipe, `providers.askPropose` refuse avec un message clair (« En espace d'équipe, les propositions
  de cet assistant ne sont pas encore disponibles ; les questions le sont. ») [C, état d'attente restrictif].

### 2.7 Contrats partagés (tous par ajout ; un seul responsable à la fois : la coordination)

| Contrat | Fichier | Changement | Tranche | Responsable | Compatibilité |
|---|---|---|---|---|---|
| API `providers` | `src/core/contracts/api/providers.ts` | T0 : `providers.askPreview`, `providers.ask`, `providers.askRuns` ; types `AskAssistantDefinition`, `AskTask`, `AskInput`, `AskPreview`, `AskResult`, `AskAnswer`, `AnswerSource`, `AskRun` ; `ProviderConfig.consent.assistants?` et `consent.kinds?` (lecture) ; `ProvidersCatalog.askAssistants`. T4 : `assistants?` de `providers.enable`. T6 : `providers.answers`, `providers.deleteAnswer`, `AssistantAnswer`. T9 : `providers.askPropose`. T11 à T13 : tâches nouvelles. T14 : `providers.askDrafts`, `providers.discardAskDraft` | voir colonne | COORD (après AC-2) | ajouts ; `preview`, `run`, `runs`, `catalog.assistants` inchangés |
| API `assistantProposals` (nouveau) | `src/core/contracts/api/assistantProposals.ts`, `src/core/contracts/api/index.ts` | `assistantProposals.publish` | T14 | COORD | ajout |
| Genres de données et tâches | `src/core/providers/consent.ts`, `src/core/providers/ask.ts` | genres à clé stable, table des libellés anciens (T0) ; genres nouveaux avec leur tâche (T5 sous D5-b B, T11, T12, T13) | T0, T5, T11, T12, T13 | COORD | interne au produit, mais il fixe la portée des accords enregistrés : une clé n'est jamais réutilisée pour un autre sens |
| Migrations `providers` | `src/backend/modules/providers/migrations.ts`, `tests/unit/migrations-frozen.test.ts` | `0003_runs_scope` (T0) ; `0004_answers` (T6) ; `000N_ask_drafts` (T14) | T0, T6, T14 | COORD | nouvelles, figées à leur intégration ; 0001 et 0002 intactes |
| Réplication de `providers` | `src/backend/modules/providers/index.ts` | `provider_answers` (T6) et `provider_ask_drafts` (T14) dans `stationTables` ; espace de noms capté `assistantProposals.*` (T14) | T6, T14 | COORD | essais `connectors-portees.test.ts` et `connectors-station.test.ts` mis à jour dans la même tranche |
| Gestionnaires de `providers` | `src/backend/modules/providers/index.ts` | une ligne par méthode nouvelle (`Handlers<keyof ProvidersApi>`) | T0, T6, T9, T14 | COORD | obligatoire : une méthode du contrat sans gestionnaire ne compile pas |
| Précisions d'accès | `src/core/access/catalog.ts` | méthodes nouvelles | T8 | COORD (après AC-3, AC-6) | sans précision, règle par défaut : refus en équipe sans permission explicite (`tests/unit/contrat-k14.test.ts:466`) |
| Capture | `src/core/contracts/capture.ts` | **aucun** | — | — | [V] `dispatcher.ts:66-75` |
| Interface | `src/renderer/features/types.ts` | **aucun** (on emploie `projectTabs` et `studioInserts`) | — | — | — |
| Modèles de menu | `src/core/ui/templates.ts` | **aucun** | — | — | — |
| Noyau des propositions | `src/backend/modules/core/proposals.ts` | identifiant imposé interne pour `update`/`transition`, seulement si l'essai de T14 le demande | T14 (si D1 = C) | COORD | interne |

**Interface interne du module** (non partagée) : `src/backend/modules/providers/contexts/types.ts` (constructeur de
contexte par tâche, avec ses lectures notées). Elle est fixée par T0 pour que T1 et T2 restent disjoints.

**Paramètres de T0** [P] : `AskInput` est une union discriminée par `assistant` :

- `project` : `{ configId, assistant: 'project', task: 'project.question' | 'project.status', question (1 à 4 000),
  projectId, perimeter: { typeKeys (1 à 50), fields?, includeClosed?, modules? } }` ;
- `administration` : `{ configId, assistant: 'administration', task: 'admin.question', question }` (aucun
  `projectId`).
- `providers.ask` ajoute `fingerprint`. Aucun nom ne tombe sous la règle des secrets ou des chemins
  (`capture.ts:63, 77`).
- `AskResult` porte `error: { kind, status, message } | null` : le message du fournisseur n'existe que là (§2.2).

### 2.8 Fichiers nouveaux

- `src/core/providers/ask.ts` (T0) : définitions, tâches, genres exigés par tâche.
- `src/core/providers/consent.ts` (T0) : genres à clé stable, table des libellés anciens, `consentCovers`.
- `src/backend/modules/providers/ask-service.ts` (bouchon T0, moteur T1).
- `src/backend/modules/providers/contexts/types.ts`, `contexts/index.ts`, `contexts/project.ts`, `contexts/admin.ts`
  (T0 : bouchons ; T1 : `project.ts` ; T2 : `admin.ts`).
- `src/core/providers/context-pack.ts`, `src/core/providers/answer.ts` (T1).
- `src/core/providers/admin-context.ts` (T2).
- `src/backend/modules/providers/answers.ts` (T6).
- `src/renderer/features/providers/ProjectAssistantPanel.tsx`, `AnswerView.tsx` (T5) ; `AdminAssistantPanel.tsx` (T7) ;
  `StudioAssistantInsert.tsx` (T11).
- `src/core/providers/method-proposal.ts` (T11) ; `src/core/providers/guide-context.ts` (T12) ;
  `src/backend/modules/providers/contexts/admin-access.ts` (T13).
- `src/core/contracts/api/assistantProposals.ts`, `src/backend/modules/providers/publish.ts` (T14).

### 2.9 Compatibilité

- **[V] Point plus récent, poste plus ancien** : toute migration nouvelle entre dans le relevé `_migrations` de la copie
  servie. Un poste plus ancien la refuse (« version plus récente », `db/migrations.ts:35-45`, `WORKSPACE_TOO_NEW`).
  C'est la règle générale de toute migration. Dans l'autre sens, un poste plus récent met à niveau une copie plus
  ancienne (`realign.ts:280-302`).
- **[V]** Tables propres au poste et méthodes `providers.*` non captées : 0003 et 0004 n'envoient rien au point.
- **[P]** Sauvegarde ancienne restaurée : 0003 garde les envois existants avec `task` et `account_id` nuls, et la colonne
  `sent_sha256` (essai de migration ; `recordings.test.ts:938`).
- **[P]** Accords anciens : `meeting-actions` seulement, pour les seuls genres que leurs libellés nomment (§2.4).
- **[V]** T14 face à un poste plus ancien : échec reçu « Opération inconnue », jamais repris (§2.6, point 9).
- **[H]** T14 face à un point plus ancien : opération refusée et conservée (§2.6, point 10). Essai prévu.

### 2.10 Sécurité

- **Droits** : ceux du compte, à chaque lecture imbriquée et à chaque proposition (refus proposition par proposition).
  Règle des lectures : §2.2.1.
- **Cloison entre comptes** : §2.5 et §2.6 point 2 ; essais à plusieurs comptes sur un poste (T1, T6, T9, T14).
- **Portée** : un projet (Projet) ou les définitions de l'espace (Administration). Jamais les deux. Jamais plusieurs
  projets en V1.
- **Données** : réduites par défaut ; liste exacte dans l'aperçu ; empreinte ; accord par assistant et par genre.
- **Secrets** : rien de nouveau ; clé liée à l'adresse ; `scrubSecrets`. Aucune configuration de fournisseur ou de
  connecteur dans le contexte. Message du fournisseur gardé hors des traces (§2.2).
- **Injection par les données** : balises, aucun outil, texte simple, sources vérifiées, validation humaine. Limite
  écrite : une injection peut orienter la réponse.
- **Hors ligne** : Ollama et LM Studio fonctionnent sans réseau. Aucun appel sans action explicite.

### 2.11 Limites connues (à écrire dans la fiche et le guide)

- Une source vérifiée prouve que la référence a été envoyée, pas que l'affirmation est vraie.
- Qualité et format dépendent du modèle. Aucun fournisseur réel n'est vérifié.
- Bornes de contexte non mesurées sur de vrais modèles [H].
- Une réponse est gardée sur le poste où elle a été demandée, pas sur les autres postes du même compte.
- Sauvegardes et export complet contiennent les réponses de tous les comptes du poste.
- La cloison entre comptes ne protège pas contre une personne qui choisit un compte sans code (CH-96 facultatif).
- Réponses d'un compte désactivé ou d'un autre profil d'avant le passage en équipe : visibles ni effaçables par
  personne, hors réactivation du compte ou sauvegarde (§2.5).
- Un type lu seulement par objet ou sous une règle n'est jamais envoyé (§2.2.1 point 3).
- Un lecteur partiel ou un invité ne peut pas interroger l'assistant Projet (§2.2.1 point 1).
- Un poste plus ancien ne reçoit pas les propositions publiées (§2.6 point 9).

---

## 3. Découpage en tranches

**Critères « terminé »** (au sens de `docs/DELIVERY_PLAN.md:3-5`) :

- **Tranche serveur** : `npm run verify` vert ; essais d'intégration nouveaux verts ; aucun essai existant cassé (ou mis
  à jour dans la tranche, annoncé) ; aucun UC revendiqué.
- **Tranche avec écran** : en plus, `npm run test:e2e` sur le parcours dans l'application assemblée, avec relance de
  l'application et persistance. État atteint : « intégré (Linux) ». « Vérifié » seulement après la recette Windows 11
  (12B, R-30).

**Règle d'intégration** : aucune tranche n'est intégrée sans les éléments qui l'empêchent de rouvrir un défaut. Ils
sont dans la tranche elle-même, pas dans une suivante (liste au §3.2).

### Moment A (avant T0, coordination, sans code)

- AC-1 à AC-10 (§1.5) ; `check-overlaps` relancé ; revue indépendante des contrats de T0.
- **Terminé** : registre et README cohérents ; verdict écrit ; dépendances AC-9 et AC-10 inscrites ; T0 inscrit
  « actif » à COORD.

### T0 — Contrat commun des questions, genres de données, migration `providers.0003_runs_scope`, bouchons

- **Décisions** : aucune. Tout ce qui est figé ici est commun à toutes les options de D1 à D9 (questions P-Q, P-S,
  A-Q ; genres de données de ces tâches ; trace d'une question ; portée espace).
- **Dépend de** : moment A (AC-2 pour le contrat).
- **Fichiers** :
  - `src/core/contracts/api/providers.ts` (ajouts du §2.7, ligne T0) ;
  - `src/core/providers/ask.ts`, `src/core/providers/consent.ts` (nouveaux) ; `src/core/providers/index.ts` (export) ;
  - `src/backend/modules/providers/migrations.ts` : `providers.0003_runs_scope` reconstruit `provider_runs` (table du
    poste, comme 0002) : `project_id` facultatif, colonnes `task` et `account_id`, issue `answered`, copie par colonnes
    nommées (dont `sent_sha256`) ;
  - `tests/unit/migrations-frozen.test.ts` (empreinte nouvelle) ;
  - `src/backend/modules/providers/ask-service.ts` (bouchon : `UNSUPPORTED`) ;
  - `src/backend/modules/providers/contexts/types.ts`, `contexts/index.ts`, `contexts/project.ts`, `contexts/admin.ts`
    (bouchons) ;
  - `src/backend/modules/providers/index.ts` (trois gestionnaires branchés sur le bouchon, avec l'appel imbriqué) ;
  - `src/backend/modules/providers/service.ts` : `catalog()` rend `askAssistants` ; `runs()` garde `task IS NULL`
    (la forme `AssistantRun` reste vraie) ; `insertRun` écrit `account_id` ;
  - `docs/CONTRACTS.md` (journal).
- **Essais** : `tests/unit/providers-ask-contract.test.ts` (schémas acceptés et refusés, `projectId` exigé ou refusé) ;
  `tests/unit/providers-consent.test.ts` (accord ancien sans `assistants` ; accord avec le libellé d'avant
  `15f716f6` → `meeting.text` seul ; libellé actuel → texte et transcription ; libellé inconnu → aucun genre ; tâche
  qui exige un genre absent → non couverte ; clé jamais réutilisée : chaque clé a un seul libellé courant) ;
  `tests/integration/providers-migration-0003.test.ts` (espace en 0002 avec des envois, rouvert : lignes gardées,
  `sent_sha256` gardé, `project_id` nul et `answered` acceptés).
- **Essais existants** [V] : aucun cassé attendu. `catalog.assistants` inchangé (`providers.test.ts:75`) ;
  réplication inchangée (`connectors-portees.test.ts:62`) ; `recordings.test.ts:938` (colonne `sent_sha256`) ;
  méthodes nouvelles sous la règle par défaut, signalées seulement (`access-precisions-m.test.ts:81-84`).
- **Terminé** : critère serveur ; migration figée ; journal des contrats écrit.
- **Taille** : 2 points.

### T1 — Moteur de l'assistant Projet : questions et point (serveur)

- **Décisions** : aucune. États d'attente [C] : copies exclues (D5-b) ; réponse rendue, non conservée (D4) ; règle
  d'accès par défaut (D7) ; aucun écran (D3) ; lectures de modules croisées avec les types (D9, §2.2.1).
- **Dépend de** : T0.
- **Fichiers** : `src/core/providers/context-pack.ts`, `src/core/providers/answer.ts`,
  `src/backend/modules/providers/ask-service.ts` (remplace le bouchon ; message du fournisseur hors trace),
  `src/backend/modules/providers/contexts/project.ts` (règle du §2.2.1, lectures notées).
- **Essais** :
  - unitaires `tests/unit/providers-context-pack.test.ts` (ordre stable, bornes, omis listés, champs non choisis
    absents, supprimés et copies exclus ; projection des phases sans `checks`, `decisions`, `roles`) et
    `tests/unit/providers-answer.test.ts` (source inventée signalée, JSON entouré de texte, réponse en prose, réponse
    vide, données qui contiennent une injection) ;
  - intégration `tests/integration/providers-project-ask.test.ts`, sur le modèle des sondes P4 et P7 à P10 :
    - corps reçu = aperçu ; objet modifié → `CONFLICT` sans envoi ;
    - accord qui ne couvre pas la tâche → refus sans requête au serveur simulé ;
    - accord retiré, connexion modifiée ou lecture notée refusée pendant l'envoi → trace seule, rien rendu ;
    - lecteur partiel sans `projects.get` → refus avant tout réseau ;
    - compte qui lit « action » mais pas « risque » : « risque » absent du corps reçu, nommé par son seul nom, sans
      référence ni nombre ; « action » envoyé (un appel par type) ;
    - compte sous la règle « @moi » : type nommé « non lisible en entier », aucune de ses propres actions envoyée ;
    - modules : recherche brute dans le corps reçu de « Risque confidentiel Z » (risque d'un type non lisible),
      « Livrable secret L » (phases), « Réunion secrète R » (réunions) : absents ; totaux du budget absents si un type
      de budget n'est pas lisible ;
    - échecs (500, délai, refus) tracés sans écriture ;
    - serveur qui répond 400 en recopiant le texte reçu : le texte n'est ni dans `provider_runs`, ni dans `events`, ni
      dans `providers.askRuns` lu par un second compte ; seul l'appelant reçoit le message ;
    - trace et historique sans contenu, lus par un second compte du poste ; projet en copie refusé ; trace gardée après
      réouverture ;
  - intégration `tests/integration/providers-simulated-ask.test.ts` : boucle sur les dix fournisseurs simulés
    (`server.set({ reply })`).
  - Les essais écrivent l'accord directement dans la base de l'essai [C] : T1 ne dépend pas de T3.
- **Terminé** : critère serveur. Chaque essai ci-dessus échoue si la règle correspondante manque (recherche brute du
  texte confidentiel dans les requêtes reçues par le serveur de l'essai).
- **Taille** : 5 points.

### T2 — Moteur de l'assistant Administration : questions (serveur)

- **Décisions** : aucune (A-Q figure dans toutes les options de D2).
- **Dépend de** : T0. Développement en parallèle de T1 (fichiers disjoints) ; essais d'intégration après
  l'intégration de T1 (moteur).
- **Fichiers** : `src/core/providers/admin-context.ts`, `src/backend/modules/providers/contexts/admin.ts`.
- **Essais** : `tests/unit/providers-admin-context.test.ts` (ordre, clés, bornes) ;
  `tests/integration/providers-admin-ask.test.ts` : aucun objet de projet dans le corps reçu ; brouillons de méthode
  absents ; aperçu exact ; trace avec `project_id` nul, listée par `providers.askRuns` sans projet, échecs compris ;
  aucune donnée `access.*`.
- **Terminé** : critère serveur.
- **Taille** : 2 points.

### T3 — Accord rattaché aux assistants et aux genres de données

- **Décisions** : D6 = A ou B.
- **Dépend de** : T0.
- **Fichiers** : `src/backend/modules/providers/service.ts` (`enable` écrit `assistants` et `kinds` ; contrôle dans
  `prepare` et relecture après la réponse dans `run`, selon la source ; `hasAssistantData`) ;
  `src/renderer/features/providers/ProvidersPage.tsx` (union affichée = union enregistrée, assistants de questions
  compris ; « Renouveler l'accord » calculé sur les tâches du catalogue) ;
  `src/renderer/features/providers/AssistantsTab.tsx` (connexions proposées filtrées par l'accord) ;
  `tests/integration/providers-consent-assistants.test.ts` (nouveau).
- **Essais** : accord ancien limité à `meeting-actions` ; accord au libellé d'avant `15f716f6` : texte saisi accepté,
  transcription refusée avant réseau, puis acceptée après renouvellement ; assistant non couvert refusé avant réseau ;
  libellé retouché sans changement de clé → accord toujours valable ; onglet absent pour un accord
  « Administration » seul ; renouvellement tracé ; changement d'adresse ; persistance après réouverture.
- **Essais existants** : les trois e2e d'activation restent inchangés (une seule case ; `toContainText`) ; ils sont
  relancés.
- **Terminé** : critère écran sur les trois e2e existants ; « intégré (Linux) » du comportement de sécurité, sans
  changement d'UC.
- **Taille** : 3 points.

### T4 — Une case par assistant à l'activation

- **Décisions** : D6 = A.
- **Dépend de** : T3.
- **Fichiers** : `src/core/contracts/api/providers.ts` (`assistants?` de `providers.enable`) ;
  `src/backend/modules/providers/service.ts` (`enable`) ; `ProvidersPage.tsx` (une case par assistant, aucune cochée,
  au moins une) ; `tests/e2e/providers.spec.ts`, `tests/e2e/providers-meeting-source.spec.ts`,
  `tests/qualite/parcours3-reunion-assistee.spec.ts` (cocher « Réunion — actions », modification annoncée, P-6) ;
  `tests/e2e/assistants-accord.spec.ts` (nouveau) ;
  `tests/integration/providers-consent-assistants.test.ts` (étendu) ; `docs/CONTRACTS.md`.
- **Terminé** : critère écran (activation, relance, extension et restriction de l'accord).
- **Taille** : 1 point.

### T5 — Écran de l'assistant Projet : questions et point

- **Décisions** : D3 (cases par défaut) ; D4 (affichage des réponses gardées) ; D5-b (copies).
- **Dépend de** : T1, T3 ; T4 si D6 = A ; T6 si D4 = A ou C.
- **Fichiers** : `src/renderer/features/providers/ProjectAssistantPanel.tsx`, `AnswerView.tsx` (nouveaux) ;
  `AssistantsTab.tsx` (insertion du panneau ; la carte « Réunion — actions » ne change pas) ;
  `src/backend/modules/providers/contexts/project.ts` (copies selon D5-b) ; sous D5-b B seulement :
  `src/core/providers/ask.ts` (genre `project.copies`) et `tests/integration/providers-consent-assistants.test.ts`
  (accord ancien qui ne couvre pas les copies) ; `tests/e2e/assistant-projet.spec.ts` (nouveau).
- **Essais** : e2e : accord, onglet, question, aperçu (éléments et requête exacte, mention fixe des éléments lisibles),
  envoi, réponse avec source vérifiée qui ouvre la fiche, relance (trace, et réponse si D4 = A) ; projet projeté d'un
  lecteur partiel (AC-7) : le panneau dit « L'assistant Projet demande la lecture du projet entier », aucune requête
  au serveur simulé.
- **Terminé** : critère écran.
- **Taille** : 2 points.

### T6 — Réponses gardées, visibles de leur seul auteur

- **Décisions** : D4 = A ou C.
- **Dépend de** : T1 (et T2 pour les réponses d'Administration : même moteur) ; AC-8 (`connectors-portees.test.ts`).
- **Fichiers** : `src/core/contracts/api/providers.ts` (`providers.answers`, `providers.deleteAnswer`,
  `AssistantAnswer`) ; `src/backend/modules/providers/migrations.ts` (`providers.0004_answers`) ;
  `tests/unit/migrations-frozen.test.ts` ; `src/backend/modules/providers/answers.ts` (nouveau ; relecture par
  `ctx.app.checkAccess`) ; `src/backend/modules/providers/ask-service.ts` (écriture de la réponse et des lectures
  notées) ; `src/backend/modules/providers/index.ts` (`provider_answers` dans `stationTables`, gestionnaires) ;
  `tests/integration/connectors-portees.test.ts` (relevé exact, l. 62) ; `tests/integration/connectors-station.test.ts`
  (liste l. 19) ; `tests/integration/providers-answers-comptes.test.ts` (nouveau) ; `docs/CONTRACTS.md`.
- **Essais** : deux comptes sur un poste (sur le modèle de la sonde S1) :
  - la réponse d'Alix, tirée du budget, n'est jamais rendue à Basile ; `deleteAnswer` d'Alix par Basile →
    `NOT_FOUND` ;
  - Alix perd « finance » → contenu masqué ;
  - Alix perd le seul type « risque » (garde `projects.get` et « action ») → une réponse qui a lu « risque » est
    masquée, une réponse qui n'a lu qu'« action » reste lisible (cas invisible pour `access.myPermissions`, sonde P5) ;
  - compte d'Alix désactivé : ses réponses invisibles à tous ; réactivé : de nouveau visibles d'elle seule ;
  - effacement → colonnes de contenu vides en base ; historique sans contenu ;
  - réalignement qui perd le projet → réponse retirée (compteur `stationTables`) ; réponse d'Administration gardée ;
  - réponse gardée après réouverture ; poste qui rejoint → `provider_answers` vide.
- **Terminé** : critère serveur ; migration figée.
- **Taille** : 2 points (D4 = C : +2 pour le réglage de durée et la purge).

### T7 — Écran de l'assistant Administration : questions

- **Décisions** : D4 (affichage des réponses gardées).
- **Dépend de** : T2, T3, T5 (`AnswerView.tsx`) ; T4 si D6 = A ; T6 si D4 = A ou C.
- **Fichiers** : `src/renderer/features/providers/AdminAssistantPanel.tsx` (nouveau) ; `ProvidersPage.tsx` (onglet,
  envois et échecs) ; `tests/e2e/assistant-administration.spec.ts` (nouveau).
- **Essais** : e2e : onglet absent sans accord ; modèle Essentiel : page atteinte par « Toutes les rubriques » ;
  question, aperçu, réponse avec clés sourcées ; échec listé sans le message du fournisseur ; relance.
- **Terminé** : critère écran.
- **Taille** : 1 point.

### T8 — Précisions d'accès

- **Décisions** : D7 (nature de `providers.ask` et de `providers.askPropose`).
- **Dépend de** : T0 ; AC-3 et AC-6 ; passe sérialisée avec les trois autres fiches sur `catalog.ts`. Une passe
  courte de plus si T6, T9 ou T14 arrivent après.
- **Fichiers** : `src/core/access/catalog.ts` ; `tests/integration/access-precisions-m.test.ts` (étendu) ;
  `tests/integration/providers-ask-droits.test.ts` (nouveau).
- **Règles hors D7** [P] : `askPreview` et `askRuns` : lecture (comme `preview` et `runs`) ;
  `answers`, `deleteAnswer`, `askDrafts` et `discardAskDraft` : toujours permis, réservés au compte auteur par le
  service (comme `ui.*`, `catalog.ts:597-602`) ; `assistantProposals.publish` : écriture, projet.
- **Essais** : chaque préréglage (Administrateur, Responsable de projet, Contributeur, Valideur, Observateur) face à
  `askPreview`, `ask`, `askPropose` selon D7.
- **Terminé** : critère serveur.
- **Taille** : 1 point.

### T9 — Propositions de création de l'assistant Projet

- **Décisions** : D1 ≥ B ; D8.
- **Dépend de** : T1, T5 ; **T6 si D8 = A** (la justification est gardée avec la réponse, §5 D8).
- **Fichiers** : `src/core/contracts/api/providers.ts` (`providers.askPropose`, résultat) ;
  `src/backend/modules/providers/index.ts` (gestionnaire `providers.askPropose`) ; `src/core/providers/answer.ts`
  (lecture des propositions) ; `src/backend/modules/providers/ask-service.ts` (propositions dans
  `runServiceOperation({ kind: 'assistant', label })`, point de sauvegarde par proposition ; justification selon D8) ;
  `ProjectAssistantPanel.tsx` (types cibles, propositions) ;
  `tests/integration/providers-project-propose.test.ts` ; `tests/e2e/assistant-projet.spec.ts` (étendu) ;
  `docs/CONTRACTS.md`.
- **Règles** : seuls les types cochés comme cibles ; champs validés par le noyau ; `sourceExcerpt` selon D8 ; en
  équipe, refus clair avant T14 (§2.6).
- **Essais** : aucun objet créé avant `proposals.accept` ; refus de droits par proposition ; `sourceLabel` présent ;
  sous D8-A : recherche brute en base, la justification est absente de `proposals` et d'`events`, présente dans
  `provider_answers.justifications` ; après réouverture, l'auteur la retrouve par `providers.answers`, un second
  compte ne la voit nulle part ; sous D8-A' : absente de toute table après l'appel ; e2e : proposition validée
  retrouvée sous le même identifiant dans la liste et le Kanban, relance.
- **Terminé** : critère écran.
- **Taille** : 2 points.

### T10 — Modifications et changements d'état proposés

- **Décisions** : D1 = C.
- **Dépend de** : T9.
- **Fichiers** : `src/core/providers/answer.ts`, `src/backend/modules/providers/ask-service.ts`,
  `ProjectAssistantPanel.tsx`, `tests/integration/providers-project-update.test.ts`,
  `tests/e2e/assistant-projet.spec.ts`.
- **Règles** : référence présente dans le contexte ; `baseRev` lu à l'aperçu et couvert par l'empreinte ; transition
  existante ; conditions du noyau inchangées.
- **Terminé** : critère écran.
- **Taille** : 2 points.

### T11 — Proposition de brouillon de méthode dans le Studio

- **Décisions** : D2 ≥ B.
- **Dépend de** : T2, T3, T7.
- **Fichiers** : `src/core/contracts/api/providers.ts` (tâche `admin.methodDraft`, élément envoyé,
  `MethodChangeProposal`) ; `src/core/providers/ask.ts` (tâche et genre `method.draft-element`) ;
  `src/core/providers/method-proposal.ts` (nouveau) ; `contexts/admin.ts` ; `contexts/index.ts` (une ligne) ;
  `src/renderer/features/providers/StudioAssistantInsert.tsx` (nouveau) ; `src/renderer/features/providers/index.tsx`
  (`studioInserts`) ; `tests/unit/providers-method-proposal.test.ts` ;
  `tests/integration/providers-method-draft.test.ts` ; `tests/integration/providers-consent-assistants.test.ts`
  (étendu) ; `tests/e2e/assistant-administration.spec.ts` (étendu) ; `docs/CONTRACTS.md`.
- **Essais** : élément invalide refusé avec ses problèmes ; aucune autre partie du brouillon modifiée ; différences
  exactes ; accord donné avant T11 : `admin.methodDraft` refusé sans requête au serveur, `admin.question` toujours
  accepté ; e2e : « Renouveler l'accord » affiché, puis « Appliquer au brouillon », rien d'enregistré (`methods.get`),
  enregistrement et publication par la personne, relance.
- **Terminé** : critère écran.
- **Taille** : 3 points.

### T12 — Aide à partir du guide

- **Décisions** : D2-E.
- **Dépend de** : T2, T7 ; après T11 si D2 ≥ B (fichiers communs, §3.1).
- **Fichiers** : `src/core/providers/guide-context.ts` (nouveau) ; `contexts/admin.ts` ; `contexts/index.ts` (une
  ligne) ; `src/core/contracts/api/providers.ts` (tâche `admin.guide`) ; `src/core/providers/ask.ts` (tâche et genre
  `guide.sections`) ; `AdminAssistantPanel.tsx` (choix de la tâche) ; `tests/integration/providers-admin-guide.test.ts` ;
  `tests/integration/providers-consent-assistants.test.ts` (étendu) ; `tests/e2e/assistant-administration.spec.ts`
  (étendu) ; `docs/CONTRACTS.md`.
- **[H]** Le guide doit être lisible côté serveur. Aujourd'hui seul `etats.md` est importé, côté écran, par `?raw`
  (`src/renderer/features/help/HelpPage.tsx:10`). À vérifier en premier.
- **Essais** : sections choisies seules dans le corps reçu ; accord donné avant T12 : `admin.guide` refusé sans requête,
  les autres tâches acceptées.
- **Terminé** : critère serveur, puis e2e de l'onglet étendu.
- **Taille** : 2 points.

### T13 — Comptes, droits et journal pour l'assistant Administration

- **Décisions** : D2 = C ou D.
- **Dépend de** : T2, T7 ; après T12 si D2-E (fichiers communs, §3.1).
- **Fichiers** : `src/backend/modules/providers/contexts/admin-access.ts` (nouveau) ; `contexts/index.ts` (une
  ligne) ; `src/core/contracts/api/providers.ts` (tâche `admin.access`) ; `src/core/providers/ask.ts` (tâche et genre
  `access.accounts`) ; `AdminAssistantPanel.tsx` (choix de la tâche) ; `tests/integration/providers-admin-access.test.ts` ;
  `tests/integration/providers-consent-assistants.test.ts` (étendu) ; `tests/e2e/assistant-administration-droits.spec.ts`
  (nouveau) ; `docs/CONTRACTS.md`.
- **Essais** : un compte sans `access.*` n'envoie aucune donnée de compte ; accord ancien refusé pour `admin.access`
  jusqu'au renouvellement, `admin.question` accepté ; réponse seulement, aucune proposition de droits.
- **Terminé** : critère écran.
- **Taille** : 3 points.

### T14 — Mode équipe des propositions de l'assistant Projet

- **Décisions** : D5-a = A (et D8 pour `sourceExcerpt`).
- **Dépend de** : T9 ; T10 si D1 = C ; passe de T8 pour la précision ; AC-8 (`connectors-portees.test.ts`).
- **Fichiers** : `src/core/contracts/api/assistantProposals.ts` (nouveau) ; `src/core/contracts/api/index.ts`
  (enregistrement) ; `src/core/contracts/api/providers.ts` (`providers.askDrafts`, `providers.discardAskDraft`) ;
  `src/backend/modules/providers/publish.ts` (nouveau) ; `src/backend/modules/providers/index.ts` (gestionnaires,
  enveloppe `diverged`, `provider_ask_drafts` dans `stationTables`) ; `src/backend/modules/providers/migrations.ts`
  (`providers.000N_ask_drafts`) ; `tests/unit/migrations-frozen.test.ts` ;
  `src/backend/modules/providers/ask-service.ts` (brouillons en équipe) ; `ProjectAssistantPanel.tsx` (« Publier dans
  l'équipe », « Publier de nouveau », « Abandonner ») ; `tests/integration/connectors-portees.test.ts` (relevé) ;
  `tests/integration/connectors-station.test.ts` (liste) ;
  `tests/unit/assistant-proposals-declaration.test.ts` (nouveau, modèle `recordings-shares-declaration.test.ts`) ;
  `tests/integration/providers-ask-equipe.test.ts` (nouveau, modèle `recordings-shares.test.ts:1199`) ;
  `tests/e2e/assistant-projet-equipe.spec.ts` (nouveau, modèle `tests/e2e/sync-conflicts.spec.ts`) ;
  `docs/CONTRACTS.md`. Si l'essai le demande : `src/backend/modules/core/proposals.ts` (§2.6, point 12).
- **Essais** (deux postes et un point, sauf mention) :
  - brouillons jamais au point ; publication captée retrouvée sur l'autre poste avec `sourceLabel` et `sourceKind:
    'ai'` ; rejeu sans table du poste ;
  - relance de l'application entre la demande et la publication : Alix retrouve ses brouillons par
    `providers.askDrafts` et publie ; Basile, sur le même poste, ne voit rien ; `discardAskDraft` par Basile →
    `NOT_FOUND` ;
  - mode individuel : `assistantProposals.publish` refusé (`requireTeam`) ;
  - contenu modifié par l'écran → `CONFLICT drafts_mismatch` ; deuxième publication d'une opération acceptée →
    `CONFLICT already_published` ;
  - rejeu après panne : proposition déjà créée sautée, jamais dupliquée ;
  - refus sur le poste qui reçoit → message « Divergence : … » et `details.divergence` ;
  - refus de droits qui refuse tout ;
  - refus du point (droit retiré au point) : brouillon « Publication refusée par le point » avec le motif ; droit
    rendu, « Publier de nouveau » → propositions sur l'autre poste, aucune en double sur l'origine ;
  - poste plus ancien (gestionnaire retiré dans l'essai, comme MC35 Q-M1) : un échec reçu `UNSUPPORTED` « Opération
    inconnue : assistantProposals.publish. » au journal, les opérations suivantes appliquées ;
  - point plus ancien → opération refusée et conservée.
- **Terminé** : critère écran sur l'assemblage (parcours à deux postes, `assistant-projet-equipe.spec.ts`).
- **Taille** : 6 points (+1 si D1 = C).

### T15 — Champs jamais envoyables, fixés par le responsable de l'espace

- **Décisions** : D3 = C.
- **Dépend de** : T5, T8.
- **Contenu** : réglage d'espace **répliqué** (table répliquée et méthode captée, contrat à concevoir), lu par le
  constructeur de contexte ; écran de réglage. À concevoir en détail si D3-C est retenue [O].
- **Taille** : 3 points.

### T16 — Documentation, statut, registre (coordination, au fil des tranches)

- **Fichiers** : `docs/conception/FOURNISSEURS.md` §4.3, `docs/guide/12-connecteurs-assistants.md`, ligne UC-41 de
  `docs/STATUS.md`, `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md`, `docs/CONTRACTS.md`.
- **Terminé** : registre, `STATUS.md` et README cohérents (P-10, `check-overlaps --statique`) ; limites du §2.11 dans le
  guide, dont l'accès par « Toutes les rubriques » du modèle Essentiel ; aucune mention « vérifié » sans recette
  Windows.
- **Taille** : 1 point.

### 3.1 Recouvrements de fichiers et ordre imposé [P, contrôlé par script sur les listes ci-dessus]

Tout fichier cité par au moins deux tranches figure ici. Un seul responsable à la fois ; ordre de gauche à droite.

| Fichier | Tranches, dans l'ordre |
|---|---|
| `src/core/contracts/api/providers.ts` | T0 → T4 → T6 → T9 → T11 → T12 → T13 → T14 |
| `src/core/providers/ask.ts` | T0 → T5 (si D5-b B) → T11 → T12 → T13 |
| `src/backend/modules/providers/service.ts` | T0 → T3 → T4 |
| `src/backend/modules/providers/ask-service.ts` | T0 → T1 → T6 → T9 → T10 → T14 |
| `src/backend/modules/providers/index.ts` | T0 → T6 → T9 → T14 |
| `src/backend/modules/providers/migrations.ts` | T0 → T6 → T14 |
| `tests/unit/migrations-frozen.test.ts` | T0 → T6 → T14 |
| `src/backend/modules/providers/contexts/admin.ts` | T0 → T2 → T11 → T12 |
| `src/backend/modules/providers/contexts/index.ts` | T0 → T11 → T12 → T13 (une ligne chacune) |
| `src/backend/modules/providers/contexts/project.ts` | T0 → T1 → T5 |
| `src/renderer/features/providers/ProvidersPage.tsx` | T3 → T4 → T7 |
| `src/renderer/features/providers/AssistantsTab.tsx` | T3 → T5 |
| `src/renderer/features/providers/ProjectAssistantPanel.tsx` | T5 → T9 → T10 → T14 |
| `src/renderer/features/providers/AdminAssistantPanel.tsx` | T7 → T12 → T13 |
| `src/core/providers/answer.ts` | T1 → T9 → T10 |
| `tests/integration/providers-consent-assistants.test.ts` | T3 → T4 → T5 (si D5-b B) → T11 → T12 → T13 |
| `tests/integration/connectors-portees.test.ts` | chantier `sync-fichiers-hors-portee` (AC-8) → T6 → T14 |
| `tests/integration/connectors-station.test.ts` | T6 → T14 |
| `tests/e2e/assistant-projet.spec.ts` | T5 → T9 → T10 |
| `tests/e2e/assistant-administration.spec.ts` | T7 → T11 → T12 |
| `docs/CONTRACTS.md` | chantier `sync-fichiers-hors-portee` (section 9, AC-8) → T0 → T4 → T6 → T9 → T11 → T12 → T13 → T14 ; T16 seulement entre deux tranches |
| `src/core/access/catalog.ts` | T8 (passes), sérialisé avec trois autres fiches |

**Contrôle** [V] : un script (arbre détaché, retiré) a relevé les chemins entre accents graves des puces « Fichiers » et
« Essais » de chaque tranche, ramené les noms courts à leur chemin complet, écarté les modèles cités (« modèle … ») et
les renvois à une ligne, puis listé les fichiers cités par au moins deux tranches. Il en trouve 21, tous dans le
tableau, avec le même ordre. Le tableau ajoute `catalog.ts`, d'une seule tranche ici mais partagé avec trois autres
fiches.

**Parallèles possibles** :

- T1 ∥ T2 (développement ; fichiers disjoints grâce aux bouchons de T0) ∥ T3.
- T5 et T6 ont des fichiers disjoints. Sous D4 = A ou C, T5 vient après T6 : son panneau lit `providers.answers`.
- T9 ∥ T11, sauf la retouche du contrat `providers.ts`, faite en série par la coordination. Chaque tâche lit sa sortie
  dans son constructeur de contexte (interface de `contexts/types.ts`, T0) : T11 ne touche pas `ask-service.ts`.
- T11, T12 et T13 touchent `ask.ts`, `contexts/index.ts`, le contrat et `providers-consent-assistants.test.ts` : en
  série.

### 3.2 Ce qu'aucune tranche ne peut laisser à une suivante

- T1 contient la règle du §2.2.1 et la garde du message du fournisseur : sinon une donnée non lisible ou un texte
  recopié part ou reste visible.
- T5 et T7 viennent après T3 : sinon un écran sert un assistant sans accord.
- T5 (sous D5-b B), T11, T12 et T13 ajoutent leur genre de données dans `ask.ts` dans la même tranche : sinon
  extension silencieuse.
- T6 contient la relecture par `checkAccess` : sinon la perte d'un type ne masque rien.
- T9 vient après T6 sous D8-A : sinon la mention « justification gardée sur le poste » serait fausse.
- T14 contient `providers.askDrafts` et la reprise après refus : sinon des brouillons sans issue.

---

## 4. Tranches qui ne dépendent d'aucune décision ouverte

- **Moment A** (registre, AC-1 à AC-10).
- **T0** — contrat commun des questions, genres de données, migration `providers.0003_runs_scope`, bouchons
  (2 points).
- **T1** — moteur de l'assistant Projet, questions et point, côté serveur (5 points).
- **T2** — moteur de l'assistant Administration, questions, côté serveur (2 points).

Total : 9 points. Aucune ne montre d'écran ni ne revendique d'UC. Leurs états d'attente sont les plus restrictifs
(§2.1, principe 7) et ne figent rien que les décisions pourraient contredire : la table des réponses (D4), les cases
d'accord (D6), les natures d'accès (D7), les justifications (D8) sont hors de ces tranches ; la règle des lectures
agrégées (D9) n'est qu'un filtre, élargissable sans migration ni donnée à réécrire.

**Débloquées par une seule réponse** : T3 dès que D6 ≠ C ; T6 dès que D4 = A ou C ; T8 dès D7.

---

## 5. Décisions du propriétaire

Pour chacune : la question, les options, ma recommandation et ce qu'elle bloque. Rien n'est décidé ici.

- **D1 — Que fait l'assistant Projet ?**
  - (A) Questions sourcées et point seulement.
  - (B) A + propositions de création d'objets.
  - (C) B + propositions de modification et de changement d'état.
  - (D) C + plusieurs projets (portefeuille).
  - **Recommandation : B d'abord, C ensuite, D exclue** (le portefeuille élargit beaucoup les données envoyées).
  - **Bloque** : T9 (B), T10 (C).
- **D2 — Que fait l'assistant Administration ?**
  - (A) Questions sur la configuration des méthodes.
  - (B) A + proposition de modification d'un brouillon de méthode, appliquée par la personne, jamais enregistrée ni
    publiée par l'assistant.
  - (C) B + comptes, rôles et droits (données personnelles).
  - (D) C + journal.
  - (E) Aide à partir du guide, combinable avec A à D.
  - **Recommandation : B + E** ; C et D non retenus en V1 (données personnelles et d'audit ; l'aperçu des permissions
    existe déjà sans IA). Chaque tâche ajoutée demande un nouvel accord pour elle seule (§2.4).
  - **Bloque** : T11 (B), T12 (E), T13 (C, D).
- **D3 — Quelles données du projet sont cochées par défaut ?**
  - (A) Références, titres, états, phase et dates de rôle des types choisis ; texte long, personnes et montants
    seulement s'ils sont cochés à chaque envoi.
  - (B) Tous les champs lisibles par le compte.
  - (C) A + liste de champs jamais envoyables fixée par le responsable de l'espace.
  - **Recommandation : A ; C plus tard si une organisation le demande.**
  - **Bloque** : T5 (cases), T15 (C).
- **D4 — Les réponses sont-elles gardées ?**
  - (A) Gardées sur le poste, visibles et effaçables par leur seul compte auteur ; l'effacement vide le contenu, la
    trace reste ; elles figurent dans les sauvegardes et l'export complet du poste (capacités d'administration), et
    une réponse effacée reste dans les sauvegardes antérieures. Trois cas à connaître : les réponses d'un compte
    désactivé ne sont plus visibles ni effaçables par personne, sauf s'il est réactivé ; celles d'un autre profil du
    poste, données avant le passage en équipe, ne sont visibles ni effaçables par personne ; la séparation entre
    comptes ne vaut que si les comptes ont un code (le code est facultatif, désactivé par défaut).
  - (B) Non gardées : affichées pendant la session ; la trace garde taille, empreinte et nombre de sources.
  - (C) A + durée de conservation réglée par le responsable de l'espace, sur le modèle de R-31 pour l'audio et la
    transcription.
  - **Recommandation : A.**
  - **Bloque** : T6, l'affichage de T5 et T7, la migration `providers.0004_answers` ; et la forme de D8 (A ou A').
- **D5 — Mode équipe et copies.**
  - (a) Propositions de l'assistant Projet dans un espace d'équipe :
    - (A) brouillons sur le poste, puis « Publier dans l'équipe » par une méthode captée dédiée (§2.6, environ 6
      points) ;
    - (B) propositions écrites sur le poste seulement, jamais synchronisées (limite actuelle de « Réunion — actions »
      sans enregistrement) ;
    - (C) en équipe, l'assistant Projet ne fait que répondre.
  - (b) Copies partielles reçues d'un projet : (A) jamais envoyées à un assistant (même esprit que R-46 A pour les
    transcriptions) ; (B) envoyables, marquées « copie » ; elles demandent alors un nouvel accord (genre
    `project.copies`).
  - **Recommandation : (a) A, (b) A.**
  - **Bloque** : T14 (a-A) ; T5 (b).
- **D6 — Forme de l'accord d'activation.**
  - (A) Une case par assistant, avec ses données ; aucune cochée par défaut ; au moins une.
  - (B) Une seule case pour tous les assistants ; l'accord est à renouveler quand un assistant ou ses données
    s'ajoutent.
  - (C) Un accord unique qui vaut aussi pour les assistants et les données ajoutés plus tard, sans nouvel accord. C'est
    le comportement actuel du code, jamais décidé. Seul l'aperçu de chaque envoi montre alors les données.
  - Conséquence de A et de B : un accord donné avant le 2026-09-28 (`15f716f6`) ne couvre pas l'envoi d'une
    transcription à « Réunion — actions », car cette donnée s'est ajoutée après lui. Il faudra le renouveler. Le texte
    saisi reste couvert.
  - **Recommandation : A ; B en repli.** A et B protègent de la même façon contre l'extension silencieuse ; B est
    moins fin. Je ne recommande pas C : ma lecture [P] de « données envoyées explicites » (R-27) est que l'accord
    donné par l'administrateur doit borner les données ; ce n'est pas un texte du propriétaire sur ce point précis.
  - **Bloque** : T3 (A ou B), T4 (A).
- **D7 — Qui peut interroger un assistant ?**
  - (A) Comme `providers.run` : écriture du groupe « providers ». Par les préréglages : Administrateur et Responsable
    de projet ; Contributeur, Valideur et Observateur seulement si la capacité leur est donnée.
  - (B) Lecture pour les questions (P-Q, P-S, A-Q) : tout compte qui lit le projet entier, Observateur compris ;
    écriture pour les propositions.
  - (C) A pour l'assistant Administration, B pour l'assistant Projet.
  - Sous toutes les options : un invité, ou un compte qui ne lit qu'une partie du projet (un type, un objet, une
    règle), ne lit pas le projet entier ; il ne peut pas interroger l'assistant Projet (§2.2.1).
  - **Recommandation : A.** Envoyer des données hors du poste engage l'organisation ; un rôle peut recevoir la
    capacité explicitement.
  - **Bloque** : T8. D'ici là, la règle par défaut s'applique en équipe : refus sans permission explicite.
- **D8 — Où va la justification d'une proposition de l'assistant Projet ?** (liée à D4)
  - (A) Elle reste sur le poste avec la réponse gardée, visible du seul auteur. La proposition porte une mention fixe
    et la source lisible (« Assistant « Projet — questions et point » (fournisseur, modèle) — justification gardée
    sur le poste de l'auteur de la demande »). Même logique que R-35 Q3. **Suppose D4 = A ou C.**
  - (A') Si D4 = B : elle est montrée à l'auteur pendant la session, puis perdue. Mention : « justification non
    conservée ».
  - (B) Elle part avec la proposition (`sourceExcerpt`), comme « Réunion — actions » sans enregistrement. Elle est
    visible de tout lecteur des propositions du projet et part au point en équipe ; elle peut citer des données que
    ces lecteurs ne lisent pas (sonde S1).
  - (C) B seulement si toutes les données envoyées sont lisibles par tous les lecteurs des propositions du projet ;
    sinon A ou A'. Calcul fragile quand les droits changent.
  - **Recommandation : A (avec D4-A) ; A' si vous retenez D4-B.**
  - **Bloque** : T9 (contenu de `sourceExcerpt`, et dépendance à T6 sous A), T14.
- **D9 — Une permission de module vaut-elle lecture des objets qu'il résume ?** (nouveau ; relecture v2, mineur 1)
  - Constat [V] : aujourd'hui, un compte qui peut lire le registre des risques reçoit tous les risques, même s'il ne
    peut pas lister le type « risque » (sonde P7). Même chose pour les phases (P8) et les réunions (P9).
  - Votre texte R-21 dit : « Refus par défaut pour un accès non accordé ». Il ne dit pas si « Lire le registre des
    risques » accorde la lecture des risques eux-mêmes.
  - (A) Non : pour l'assistant, chaque ligne d'un module est croisée avec la lecture de son type. C'est l'état
    d'attente de T1.
  - (B) Oui : la permission du module suffit ; l'assistant envoie ce que le module rend.
  - (C) Suivre la règle que vous fixerez pour les écrans (question D-UC08-7 de la fiche `uc08-visibilite` pour les
    réunions ; chantier de sécurité `fuites-preparation-divergences`).
  - **Recommandation : A pour l'assistant, quelle que soit la règle des écrans.** Envoyer hors du poste est plus grave
    que montrer à l'écran.
  - **Bloque** : rien. B ou C élargirait seulement le filtre de `contexts/project.ts`.
- **Hors décision du propriétaire** (choix réversibles de la coordination) : bornes de contexte, format des sources,
  libellés, place de l'écran Administration, états d'attente du §2.1, garde du message du fournisseur hors des traces.

---

## 6. Ordre, dépendances, risques

**Ordre** :

1. Moment A (AC-1 à AC-10).
2. T0.
3. T1, T2 (développement en parallèle) ; T3 dès D6 ; T6 dès D4 (après T1).
4. T4 (si D6 = A) ; T5 ; T7 (après T5) ; T8 dès D7 (passe sérialisée).
5. T9 (D1, D8 ; après T6 sous D8-A) ; T11 (D2-B) ; T12 (D2-E, après T11) ; T13 (D2-C/D, après T12).
6. T10 (D1-C) ; T14 (D5-a A).
7. T15 (D3-C). T16 au fil des tranches.

**Dépendances externes** : `catalog.ts` (AC-3, AC-6) ; chantiers `sync-fichiers-hors-portee` (AC-8),
`fuites-preparation-divergences` (AC-9) ; fiche `uc08-visibilite` (AC-10) ; mécanisme des propositions du noyau
(inchangé, sauf §2.6 point 12) ; serveur simulé (inchangé) ; `studioInserts` (inchangé) ; recette Windows 11 (12B)
pour « vérifié » ; un vrai compte fourni par le propriétaire pour passer un fournisseur à « vérifié sur un compte
réel ».

**Risques** :

1. Accord étendu en silence si T3 manque, ou si une tâche nouvelle oublie son genre : T5 et T7 dépendent de T3 ; §3.2.
2. Données d'un compte montrées à un autre : §2.5, §2.6 ; essais à deux comptes (T1, T6, T9, T14).
3. Données non lisibles envoyées par un module : §2.2.1 ; essais de T1 (P7 à P9).
4. Données personnelles envoyées : D2, D3 ; aperçu exact.
5. Sources trompeuses : vérification limitée à la présence ; mention écrite.
6. Injection par les données : limite écrite.
7. Contextes trop grands (projet de 5 000 objets) : bornes, omis visibles ; mesure à faire [H].
8. JSON mal suivi : réponse en prose acceptée, propositions non lues.
9. Mode équipe : sans T14, pas de propositions de cet assistant en équipe (état d'attente §2.6).
10. Point plus ancien : refus des opérations de T14 ; poste plus ancien : échec reçu, non repris (§2.6, §2.9).
11. Coûts : `costNote` et `usage` affichés, jamais inventés.
12. Modification d'e2e existants (T4) : annoncée (P-6).
13. Journal chargé : relectures refusées inscrites une fois par minute au plus (§2.2.1 point 7).

**Points ouverts hors périmètre** [O] :

- **O-1** : `proposals.create` accepte `sourceKind: 'ai'` de tout appel direct (sonde S2). Refuser cette valeur hors
  d'une opération de service d'assistant casserait au moins trois essais existants (`proposals-kinds.test.ts`,
  `items.test.ts`, `extensions-x3.test.ts`). À traiter par la coordination, à part.
- **O-2** (nouveau) : l'assistant existant « Réunion — actions » écrit le message du fournisseur dans sa trace et dans
  l'historique (sonde P10), et ses traces sont lues par tout compte qui a `providers.runs` (sondes S1, P10). Cette
  fiche ne le corrige que pour les nouveaux assistants. Proposition : un petit chantier de sécurité de la coordination
  sur `fail` (`service.ts:766-775`) et `runs` (`service.ts:1027-1038`). Il touche `service.ts`, comme T0, T3 et T4 :
  à sérialiser avec elles.
- **O-3** (nouveau) : `risks.register`, `phases.overview` et `meetings.list` rendent à l'écran des objets d'un type que
  le compte ne liste pas (sondes P7 à P9). Même classe que `fuites-preparation-divergences`, hors de son périmètre
  écrit. À transmettre à ce chantier ; la règle de fond relève de D9 et de D-UC08-7.

---

## 7. Estimation de taille relative

[H] Repère : la mission 1 de M pour P5 (premier assistant, adaptateurs, serveur simulé) compte pour 8 points.
Adaptateurs, transport et serveur simulé sont repris sans changement.

| Tranche | Points | Condition |
|---|---|---|
| T0 | 2 | aucune |
| T1 | 5 | aucune |
| T2 | 2 | aucune |
| T3 | 3 | D6 = A ou B |
| T4 | 1 | D6 = A |
| T5 | 2 | toujours |
| T6 | 2 (+2 si D4 = C) | D4 = A ou C |
| T7 | 1 | toujours |
| T8 | 1 | toujours (contenu selon D7) |
| T9 | 2 | D1 ≥ B |
| T10 | 2 | D1 = C |
| T11 | 3 | D2 ≥ B |
| T12 | 2 | D2-E |
| T13 | 3 | D2 = C ou D |
| T14 | 6 (+1 si D1 = C) | D5-a = A |
| T15 | 3 | D3 = C |
| T16 | 1 | toujours |

**Totaux** (calculés ligne à ligne) :

- **Sans décision** (T0, T1, T2) : 2 + 5 + 2 = **9**.
- **Périmètre minimal** (D1-A, D2-A, D3-A, D4-B, D5-a B ou C, D6-B) : T0 2 + T1 5 + T2 2 + T3 3 + T5 2 + T7 1 + T8 1 +
  T16 1 = **17**.
- **Périmètre recommandé** (D1-B, D2-B + E, D3-A, D4-A, D5 a-A et b-A, D6-A, D7-A, D8-A, D9-A) : T0 2 + T1 5 + T2 2 +
  T3 3 + T4 1 + T5 2 + T6 2 + T7 1 + T8 1 + T9 2 + T11 3 + T12 2 + T14 6 + T16 1 = **33**. Avec D1-C ensuite (T10 2,
  T14 +1) : **36**.
- **Toutes options** : T0 2 + T1 5 + T2 2 + T3 3 + T4 1 + T5 2 + T6 4 + T7 1 + T8 1 + T9 2 + T10 2 + T11 3 + T12 2 +
  T13 3 + T14 7 + T15 3 + T16 1 = **44**.
- **Écart avec la v2** (8, 15, 30, 33, 41) : T1 +1 (règle des lectures, garde du message du fournisseur, essais P4,
  P7 à P10) ; T3 +1 (genres à clé stable, table des libellés anciens, source du texte) ; T14 +1 (lecture et abandon
  des brouillons, reprise après refus du point, poste plus ancien, `diverged`). T11, T12, T13 gardent leur taille :
  un genre et un essai d'accord chacun.
- **Hors estimation** : recette Windows 11 (12B) ; essai sur un vrai compte ; chantier O-2.

---

## 8. Restitution prévue par tranche

Pour chaque tranche livrée : UC couverts (UC-41 seulement, et seulement par les tranches avec écran) ; fichiers
modifiés ; commandes exécutées (`npm run verify`, `npm run test:e2e` ciblé, `check-overlaps`) ; résultats ; limites ;
décisions encore ouvertes. Aucune annonce « terminé » sans intégration sur le produit assemblé.

---

## 9. Réponses à la relecture

Relecture v2 : **approuvée**, 8 remarques mineures. Chacune est vérifiée ici, puis corrigée, réfutée ou renvoyée au
propriétaire. Ce que la relecture a confirmé est gardé (références, totaux de la v2, traitement des défauts v1).

### Mineur 1 — Lectures agrégées et droits par type : règle non écrite

- **Vérification** [V] : sondes relancées à `3c425fce`. P7 : `items.list` « risque » → `FORBIDDEN`, `risks.register`
  rend « Risque confidentiel Z ». P4 : sous « @moi », `items.list` est refusé en entier. Deux cas de plus : P8
  (`phases.overview` nomme « Livrable secret L » dans `checks[].failing`) et P9 (`meetings.list` rend « Réunion
  secrète R »). Aucune règle écrite (§1.1). Le défaut est juste.
- **Fait** (corrigé) : §2.2.1. Projet entier exigé ; un appel `items.list` par type ; type lu par objet ou sous règle
  traité comme non lisible, nommé sans nombre ; chaque ligne de module croisée avec son type ; projection réduite des
  phases ; totaux du budget seulement si tous ses types sont lisibles. La phrase « objet masqué par une règle par
  objet : rien n'est dit » est retirée. Essais avec résultat attendu dans T1 (recherche brute du texte confidentiel
  dans les requêtes reçues).
- **Décision du propriétaire** : D9 (la permission du module prime-t-elle ?), recommandation A, ne bloque rien.
- **Moment A** : AC-9 (`fuites-preparation-divergences`) et AC-10 (`uc08-visibilite`, D-UC08-5 et D-UC08-7)
  inscrites. Précision : la v4 de `uc08-visibilite` résume sa T5 en « Projection de chaque lecture » ; sa version
  précédente nommait les assistants.

### Mineur 2 — Réponses gardées : relecture des droits trop faible ; cas à écrire

- **Vérification** [V] : P5 (rappel) et P7 : `access.myPermissions` rend « partial » pour `items.list` limité à un
  type ; son schéma n'accepte que `{ projectId? }` (`access.ts:328`). `ctx.app.checkAccess` existe
  (`backend-app.ts:252-253`) et refuse « risque » mais accepte « action » (P7). Compte désactivé non choisissable
  (`access/service.ts:1198`) ; premier compte = profil qui passe en équipe (l. 1118-1131) ; code facultatif (l. 71-72,
  1497-1499). Réalignement : étape 6 par `project_id` (`realign.ts:555-580`). Le défaut est juste ; la précision aussi.
- **Fait** (corrigé) : §2.5. Lectures notées `{ method, params }` et relues par `checkAccess` ; essai de T6 sur la
  perte du seul type « risque » ; essai du compte désactivé puis réactivé. Les trois cas sont écrits dans D4-A, au
  §2.5 et au §2.11. Le réalignement cite l'étape 6 et le compteur `stationTables`.

### Mineur 3 — Accord par assistant : extension silencieuse par T11, T12 et D5-b B ; accords d'avant `15f716f6`

- **Vérification** [V] : T11 et T12 ne touchaient ni `ask.ts` ni l'accord. `git show 15f716f6` : le libellé de
  « Réunion — actions » passe de « le texte du compte rendu que vous saisissez ou collez » à « …, ou la transcription
  que vous choisissez ». Une comparaison au mot près refuserait ces accords. Le défaut est juste.
- **Fait** (corrigé) : §2.4. Genres de données à clé stable ; chaque tâche nomme les siens ; table figée des libellés
  anciens. T5 (sous D5-b B), T11, T12 et T13 ajoutent leur genre dans la même tranche, avec un essai qui montre le
  refus sans requête puis le renouvellement. Un accord d'avant `15f716f6` couvre le texte saisi, pas la
  transcription : c'est écrit comme conséquence de D6 A et B, et essayé dans T0 et T3. La retouche d'un libellé ne
  demande plus de nouvel accord.

### Mineur 4 — Attribution des fichiers incomplète

- **Vérification** [V] : `Handlers<keyof ProvidersApi & string>` (`providers/index.ts:33`) ; `register` refuse une
  méthode hors contrat (`dispatcher.ts:99`). T9 n'avait pas `index.ts`. Le tableau du §3.1 omettait
  `migrations-frozen.test.ts`, `docs/CONTRACTS.md`, `providers-consent-assistants.test.ts`, et `ask.ts` pour T11 et
  T12. Le défaut est juste. J'ai trouvé un oubli de plus : `connectors-station.test.ts` pour T14.
- **Fait** (corrigé) : `index.ts` dans T9 et dans l'ordre T0 → T6 → T9 → T14. Tableau du §3.1 complété (21 fichiers
  partagés entre tranches, plus `catalog.ts`) et contrôlé par script. Nouvelle ligne de contrat « Gestionnaires de `providers` » au §2.7. « Fichiers disjoints
  vérifiés » remplacé par « contrôlé par script sur les listes ».

### Mineur 5 — D8 et D4 liées

- **Vérification** [V] : D8-A garde la justification dans `provider_answers.justifications`, créée par T6 sous D4 = A
  ou C. Sous D4-B, la mention de D8-A serait fausse. T9 ne dépendait pas de T6. Le défaut est juste.
- **Fait** (corrigé) : D8-A suppose D4 = A ou C ; option A' sous D4-B ; T9 dépend de T6 sous D8-A ; essai de T9 :
  l'auteur retrouve la justification après réouverture, un second compte ne la voit nulle part, recherche brute en
  base. D4 nomme ce lien dans « Bloque ».

### Mineur 6 — T14 : quatre trous

- **(a) Relecture des brouillons** [V] : EC-54 relit ses brouillons par la transcription (`recordings/service.ts:553`).
  Corrigé : `providers.askDrafts` (auteur seul) et `providers.discardAskDraft`, au contrat (§2.7) et dans T8 ; essai de
  relance dans T14.
- **(b) Poste plus ancien** [V] : `dispatcher.ts:184-188` ; échec consigné (`sync/service.ts:2886`) et `last_seq`
  avancé (l. 2903) : jamais repris. Corrigé : §2.6 point 9, §2.9, §2.11 ; même règle que `recordingShares.*`
  (`docs/CONTRACTS.md` §9.2) ; essai avec gestionnaire retiré.
- **(c) Refus du point** [V] : état « refusée par le point » (`journal.ts:59`) ; `sync.operationState` rend le refus et
  son motif (`sync.ts:391-404`). Corrigé : §2.6 point 8. Le brouillon garde `published_op_id` ; « Publier de nouveau »
  ou « Abandonner » ; une proposition encore présente est sautée. Essai dans T14.
- **(d) Éléments d'EC-54** [V] : `requireTeam` (`shares.ts:877`), saut d'une proposition existante (l. 902-905),
  enveloppe `diverged` (`recordings/index.ts:176-183`). Corrigé : §2.6 point 4, chacun avec son essai.
- T14 passe de 5 à 6 points ; un e2e à deux postes est nommé (`assistant-projet-equipe.spec.ts`).

### Mineur 7 — Deux formulations trompeuses

- **Vérification** [V] : la permission dérivée « invité » ne vaut que pour une cible objet
  (`access/service.ts:545-556`) ; `projects.get` lui reste refusé. « Fournisseurs » n'est rangé que dans Complet
  (`templates.ts:35`) ; Essentiel ne le range pas (l. 38-42, 51-53). Le défaut est juste.
- **Fait** (corrigé) : D7-B dit « tout compte qui lit le projet entier, Observateur compris » ; une phrase commune aux
  options dit qu'un invité ou un lecteur partiel ne peut pas interroger l'assistant Projet. §2.3 dit l'accès par
  « Toutes les rubriques » du modèle Essentiel ; l'e2e de T7 le parcourt ; le guide le dit (T16).

### Mineur 8 — AC-7 dépassé ; message d'erreur du fournisseur dans la trace

- **Vérification** [V] : le second tour d'`acces-resume-projet` est intégré par `3c425fce` ; `fuites-preparation-
  divergences` est inscrit (l. 387-393) ; T1 de `sync-fichiers-hors-portee` est intégrée par `778db792`. Sonde P10 :
  un serveur qui recopie la requête fait apparaître « budget révisé de 12 345 euros » dans la trace et l'historique lus
  par Basile, qui n'a pas « finance ». Le défaut est juste.
- **Fait** (corrigé) : AC-7 réécrit, AC-8 mis à jour, AC-9 et AC-10 ajoutés. §2.2 : le message du fournisseur n'est
  rendu qu'à l'appelant ; trace et historique gardent genre, statut et texte fixe. Essai de T1 avec un serveur qui
  recopie le texte envoyé. Le défaut existant de « Réunion — actions » devient le point ouvert O-2.

### Relecture v1 (rappel)

Les 3 défauts majeurs et 5 mineurs de la v1 ont été traités en v2, et la relecture v2 l'a confirmé : réponses
rattachées au compte (§2.5) ; T0 limité au commun (§3) ; mode équipe conçu sur le modèle d'EC-54 (§2.6) ; totaux
recalculés (§7) ; attribution des fichiers ; cas manquants ; écran et nature d'accès (D7) ; constats corrigés (§1).

### Correspondance des tranches v1 → v2 → v3

| v1 | v2 et v3 |
|---|---|
| T0 | T0 (commun), T6 (réponses), T4 (`assistants?`), T8 (accès) |
| T1 | T3 (règle), T4 (cases) |
| T2a | T1 (moteur), T5 (écran) |
| T2b | T9 |
| T2c | T10 |
| T3a | T2 (moteur), T7 (écran) |
| T3b | T11 |
| T3c | T12 |
| T4 | T13 |
| T5 | T14 |
| T6 | T16 |

La v3 ne crée ni ne supprime de tranche.


## Annexe — dernière relecture d'architecte (2026-10-17)

Verdict : approuvée.

- **minor** — L'auteur d'une réponse ou d'un brouillon est mal identifié en équipe quand aucun compte n'est choisi, et le cas 1 de D4-A devient faux. La fiche écrit au §2.5 : « Auteur : account_id = this.s.actor.id. En équipe, c'est le compte choisi actif ; sinon le profil. » T8 rend answers, deleteAnswer, askDrafts et discardAskDraft « toujours permis ». Sonde A1 (arbre détaché, tête 3c425fce) : le premier compte d'équipe porte l'identifiant du profil (ownerId = profileId). Basile est choisi, puis appelle access.leaveAccount, qui est toujours permis et ne demande aucun code. status.currentAccount vaut alors null, mais this.s.actor.id vaut l'identifiant du premier administrateur. Les méthodes toujours permises (sync.journal, ui.getPreferences) sont acceptées. C'est pareil après la désactivation du premier administrateur par un second. Avec la conception écrite, sur le poste où l'équipe a été créée, une session sans compte agit comme le premier administrateur pour ces quatre méthodes. Elle peut lister ses réponses (contenu masqué, car projects.get et checkAccess refusent) et les effacer. Elle peut lire en clair et abandonner ses brouillons, car askDrafts ne relit aucun droit. Le cas 1 de D4-A (« ni visibles ni effaçables par personne ») est donc faux pour ce compte, et l'essai de T6 sur Alix ne le verrait pas. L'écran ne mène sans doute pas à ces panneaux sans compte (ProvidersPage et la page de projet sont refusées), d'où la note mineure. Le précédent que la fiche cite fait autrement : ui/service.ts:74-90 prend access.status().currentAccount, choisi et actif, et répond « Choisissez votre compte » s'il manque. À faire : appliquer la même règle pour écrire et lire les réponses et les brouillons ; relire aussi les droits dans askDrafts (projects.get et lectures notées) ; essais dans T6 et T14 : quitter son compte puis appeler answers, deleteAnswer et askDrafts → refus ; premier administrateur désactivé → réponses invisibles et non effaçables.
- **minor** — La règle du §2.2.1 point 4 ne nomme, pour les risques et le budget, que les lignes et « les totaux ». Les autres champs rendus par ces modules ne sont pas couverts. Sonde B1 : Basile lit les groupes projects, finance et risks sur l'espace, et les objets du seul type « action ». items.list sur « ligne_budgetaire » → FORBIDDEN, alors que myPermissions rend finance.budget et risks.register « granted ». finance.budget rend dans alerts « B-1 « Ligne secrete Q » : engagé 54 321 € supérieur au prévu 1 000 € » (src/core/finance/budget.ts:199). explanations donne des nombres de lignes et des sommes (« des 1 ligne(s) … = 54 321 € »), byCategory et byState des totaux, variances aussi. risks.register rend des explanations avec des nombres (« (1) », « 1 risque(s) sans cotation complète ») et des issues qui portent les références. Qui suit la règle à la lettre enverra ces champs. À faire : une liste blanche par module, comme pour les phases. Pour les risques : les lignes seules, avec les champs listés. Pour le budget : les lignes lisibles ; totals, variances, byCategory, byState, alerts et explanations seulement si tous les types de budget sont lisibles, sinon rien. Ajouter à la recherche brute de T1 un titre et un montant de ligne budgétaire d'un type non lisible. Noter aussi, comme lectures (point 6), les contrôles de type qui admettent les lignes d'un module : sinon la relecture de T6 par checkAccess('risks.register') passe encore après la perte du type « risque ». Dire enfin si les « nombres » des avertissements de la trace, visibles des autres comptes, comptent des éléments par type.
- **minor** — D7 : la phrase commune aux options trompe sur qui peut interroger l'assistant Projet. Elle dit : « un compte qui ne lit qu'une partie du projet (un type, un objet, une règle) […] ne peut pas interroger l'assistant Projet ». Or le critère est « Lire un projet » (projects.get), pas la lecture de tous les types. Sonde B1 (et P7) : un compte qui lit seulement les objets du type « action » reçoit projects.get « granted ». Il peut donc interroger, et l'essai de T1 compte sur ce cas. Écrire plutôt : « un invité, ou un compte à qui « Lire un projet » n'est pas accordé (lecture limitée à un type, à un objet ou à une règle, sans lecture du projet) ; un compte qui lit le projet mais pas tous ses types peut interroger, et seuls les types qu'il liste en entier sont envoyés ».
- **minor** — T14, point 8 : « Publier de nouveau » après un refus du point peut laisser une divergence durable. Les propositions créées par l'opération refusée restent utilisables sur l'origine : un Valideur du poste peut les accepter ou les rejeter localement, et son opération sera refusée à son tour. La republication saute alors une proposition déjà présente (shares.ts:902-905, repris), mais déjà acceptée ici. Elle est créée « en attente » au point et sur les autres postes. Contrairement au précédent cité (MC36-M-2), rien ne cesse de tenir ces lignes pour « en vigueur ». À faire : n'admettre la republication que si chaque proposition locale du brouillon est encore en attente et identique ; sinon refuser et proposer un réalignement. Ajouter l'essai correspondant.
- **minor** — D6-C n'a pas de tranche. Sous D6-C, la fiche dit que consentCovers devient toujours vrai et que T3 et T4 deviennent sans objet. Mais l'état d'attente de T0 et T1 refuse les nouveaux assistants : un accord ancien ne nomme que meeting-actions. Il faut donc modifier consent.ts quelque part, et T5 et T7, qui dépendent de T3, n'auraient plus de prédécesseur. Nommer la tranche, réduite, qui porte ce changement sous D6-C, avec sa taille.
