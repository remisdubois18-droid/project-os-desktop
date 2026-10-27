# Code exigé par défaut en équipe (UC-36, décision D-50) — conception

- **Chantier** : CONC-UC36-CODE-DEFAUT. **Nature** : conception seule, aucun code, aucun essai modifié ni lancé.
- **Base** : branche `claude/scr-integration`, tête vérifiée au démarrage `3524984eb9e4a81af33bc2be9ceff278ff13f4d5` (identique à `origin/claude/scr-integration`).
- **Décision de départ (confirmée)** : D-50 — « Oui, par défaut en équipe » : un code est exigé dès qu'un espace d'équipe ou plusieurs comptes existent sur le poste ; retirable en connaissance de cause avec avertissement ; usage individuel inchangé.
- **Légende** : **[lu]** constaté dans le code ou la doc à la tête ci-dessus · **[déduit]** conséquence d'une lecture, non essayée · **[proposé]** ma proposition · **[ouvert]** décision ou fait qui manque.
- **Sources lues** : `docs/ARCHITECTURE_GUARDRAILS.md`, `docs/revue/PASSE_COMPLETE_2026-10-27.md` (UC-36, décision 7), `docs/DECISIONS.md` (D-50), `src/backend/modules/access/{service,pin,index,migrations}.ts`, `src/core/access/catalog.ts`, `src/core/contracts/api/access.ts`, `src/renderer/features/access/MembersPage.tsx`, `src/renderer/features/team-setup/*`, `src/backend/app/{secrets,vault,backend-app}.ts`, `src/backend/sync-server/authority.ts`, `src/backend/modules/sync/service.ts`. `docs/conception/COLLABORATION.md` n'a **pas** été relu en entier (307 lignes) : seul le code fait foi ici ; à croiser avant construction **[ouvert]**.

---

## 1. État réel

### 1.1 Comment un compte est « authentifié » aujourd'hui

- **[lu]** Il n'existe **ni mot de passe de compte ni session**. Un compte d'équipe est une ligne `access_accounts` (nom, actif, note) ; « être » ce compte sur un poste = une ligne `access_local_choices (profile_id → account_id)` dans la base de l'espace, table **propre au poste** (jamais répliquée, `index.ts` `stationTables`).
- **[lu]** `access.selectAccount` est une capacité `always` (`catalog.ts:669`) : tout appelant, même sans compte choisi, peut choisir **n'importe quel compte actif**. Le seul obstacle est le code local facultatif (CH-96, SEC-B-15).
- **[lu]** Le code local : empreinte scrypt (N = 2^15) dans le coffre du poste, clé `access/pin.<id du compte>`, jamais dans l'espace ; marqueur non secret `pin_required.<id>` dans `access_station_settings` pour qu'un coffre vide ne libère pas le compte ; temporisation 250 ms doublée jusqu'à 30 s, **en mémoire de session seulement** (`service.ts:356-358`, `pinFailures`).
- **[lu]** Le code n'est vérifié **qu'au changement de compte** : `selectAccount` ne contrôle rien si `before.id === account.id` (`service.ts:2921-2923`). Le choix mémorisé **survit à la fermeture** de l'application : à la réouverture, l'espace reprend sur le compte choisi, **sans code**. `status()` / `callerAccount()` ne font que vérifier que le vérificateur n'a pas disparu du coffre.
- **[lu]** Le mode individuel (`team = 0`) : aucun compte, toutes les capacités au poste ; `callerAccount` rend `null`. Après `disableTeam`, comptes, rôles et attributions sont conservés mais inertes.
- **[lu]** `enableTeam` crée (ou réactive) le compte du profil du poste, lui donne un rôle « Administrateur » copié du préréglage, **le choisit d'office** (`access_local_choices`) et trace `access.team_enabled`. Aucun code n'est demandé ni posé. Seul appelant côté interface : `EnableTeamDialog` (`MembersPage.tsx:54`). L'assistant `team-setup` « Passer en équipe » (`PromoteWizard`) ne fait que **lire** `access.status` / `access.accounts` et renvoyer vers l'écran Membres ; l'assistant « Rejoindre » (`JoinWizard`) appelle `sync.join` et ne choisit aucun compte.
- **[lu]** Le **point de synchronisation** authentifie autrement : un jeton par compte (titulaire confirmé, `token_account`), qui garde l'autorité réelle des opérations envoyées. Le code local et le jeton sont deux mécanismes indépendants ; le code ne remplace pas le jeton. `service.ts:1953` : « Le choix du compte n'est pas authentifié (LIMIT_NOTICE) ».
- **[lu]** Limite écrite à l'écran (`LIMIT_NOTICE`) : le contrôle local « ne protège pas contre une personne qui accède directement aux fichiers de l'espace ».

### 1.2 Ce que la configuration permet déjà

- **[lu]** « Authentification requise » existe sous la forme de la **politique du poste** `require_code` (`access_station_settings`, valeur `'1'`) : un compte **sans** code ne peut pas être choisi tant qu'il n'en a pas posé un (erreur `accountCode: 'setup-required'`, invitation et non blocage destructif) ; un compte **avec** code l'exige toujours, politique ou non.
- **[lu]** **Valeur par défaut actuelle : désactivée** (`false`, ligne absente de la table ; `AccessStatus.requireCode` « `false` par défaut », contrat `access.ts:241`). Écran : case « Exiger un code pour choisir un compte sur ce poste » (`MembersPage.tsx:411`).
- **[lu]** **Qui peut la changer : tout appelant.** `access.setStationPolicy` est `always` (`catalog.ts:675`) ; la case n'est conditionnée que par `team` à l'affichage. Elle se décoche sans avertissement, sans raison, avec une simple trace `access.station_policy_set` (avant/après). Même un poste « sans compte choisi » peut la modifier **[déduit]** (garde `always` ne regarde pas le compte).
- **[lu]** Poser le **premier** code d'un compte est libre (`setAccountCode`, bloc `if (previous)` seul exige une preuve) : le texte de l'écran le dit (« le premier code posé déclare le compte comme étant le vôtre »). Changer ou retirer un code existant exige le code actuel **ou** la capacité « Modifier ou désactiver un compte » (`callerCanManageAccounts`), tracé ; message de code oublié déjà présent (`SelectCodeDialog`).
- **[lu]** Sans coffre utilisable (`vault` état `none`), `setAccountCode` rend `UNSUPPORTED` ; le coffre applicatif verrouillé rend l'invite de déverrouillage ; aucun repli en clair silencieux. Les e2e appellent `ensureTestVault(page)` avant tout code (`tests/e2e/app.ts:115`).
- **[lu]** Constat de la passe complète (UC-36 « partiel ») : « le compte se choisit dans une liste sans authentification (code local facultatif, désactivé par défaut) » ; décision n°7 posée au propriétaire, tranchée par D-50.

### 1.3 Constats qui cadrent la règle (importants)

1. **[lu → déduit]** Un code « par défaut » **au choix de compte seulement** ne protège pas le cas courant d'un poste partagé : la session du compte précédent reste ouverte au redémarrage (§1.1). L'exigence de D-50 est ambiguë : « un code est exigé » au choix, ou aussi à la reprise ? → **décision O1** (§4.4).
2. **[lu]** Le premier code est « revendiqué » par la première personne qui le pose : avec l'exigence par défaut, un compte **sans code** (nouveau compte créé par un administrateur, compte existant au rattrapage) peut être pris par **n'importe quelle personne du poste**, y compris le compte administrateur d'un poste déjà en équipe. L'exigence rend cette prise visible (invitation) mais ne l'empêche pas. → **décision O2**.
3. **[lu]** Le serveur du point lui-même appelle `access.selectAccount` sans code (`authority.ts:2507`, préparation de l'archive : choisit le premier compte actif de l'espace du point). Toute règle dérivée de « team ⇒ code » **casserait** ce chemin si elle n'est pas bornée au poste interactif.
4. **[lu]** `Rejoindre une équipe` fait restaurer un espace **sans données du poste** (`restoreWithoutStationData`, tables `stationTables` retirées) : aucun code, aucun choix, aucune politique ne vient du point. Un poste qui rejoint arrive donc toujours « sans code ».

---

## 2. Règle proposée

### 2.1 Déclencheur exact — **[proposé]**

- **Déclencheur unique : `team = 1` dans l'espace ouvert** (réglage répliqué `access_settings.team`).
- Les deux critères de D-50 (« espace d'équipe » *ou* « plusieurs comptes ») se **ramènent au même** : des comptes n'ont d'effet qu'en équipe ; en mode individuel, des comptes conservés après `disableTeam` sont inertes (**[lu]**). Je ne retiens donc pas « plus d'un compte actif » comme déclencheur séparé : un espace d'équipe n'ayant qu'un compte (celui qui vient de passer en équipe) doit déjà avoir son code, sinon la porte est ouverte dès le second compte. **[ouvert, confirmation O3]**.
- **Usage individuel inchangé** : `team = 0` → aucune exigence dérivée, aucune demande, aucun bandeau, aucun changement de parcours (un espace individuel n'a ni compte ni sélection).
- **Exigence effective** `codeRequired(espace)` = `team == 1` **ET** pas de dérogation explicite sur ce poste (§2.4) **ET** pas dans le chemin interne du point (constat 3, §2.6). Elle remplace la lecture seule de `require_code = '1'` ; les codes déjà posés restent exigés quoi qu'il arrive (comportement actuel conservé).
- **Portée : par poste** (comme aujourd'hui, table `access_station_settings`) ; la dérogation est **locale au poste**, jamais répliquée.

### 2.2 Moment de la demande — **[proposé]**

| Moment | Comportement proposé |
|---|---|
| **Passage en équipe** (`EnableTeamDialog`) | Un seul écran, deux champs « Code de votre compte » et confirmation, **atomiques avec** le passage : `enableTeam` puis `setAccountCode` ; si le code n'a pas pu être posé (coffre absent ou verrouillé), le passage en équipe **n'est pas effectué en silence sans code** : l'écran explique et propose de déverrouiller/créer le coffre (§3.5). Aucun deuxième écran de code. |
| **Création d'un compte** (`createAccount`) | Le compte naît **sans code**. Par défaut, il ne peut être choisi qu'après pose d'un premier code (invitation actuelle `setup-required`). Voir O2 pour la prise par un tiers : option A (code provisoire posé par l'administrateur, à changer) ou option B (code d'invitation à usage unique). |
| **Choix d'un compte** (`selectAccount`) | Inchangé dans le mécanisme (épreuve avant toute écriture, temporisation, trace des refus) ; l'exigence ne dépend plus d'un réglage à cocher. |
| **Reprise après redémarrage** | Dépend de O1. Recommandation : le compte mémorisé est **reverrouillé à chaque lancement** (voir §2.3 pour le coût et l'alternative minimale). |
| **Premier lancement après mise à jour** (poste déjà en équipe sans code) | Rattrapage non bloquant, §2.3. |
| **Rejoindre une équipe** | Après `sync.join`, aucun compte n'est choisi (**[lu]**) : le premier choix de compte exige la pose d'un code (exigence dérivée) ; l'assistant ajoute une étape finale « Choisir mon compte et définir mon code » au lieu de renvoyer à Membres. Le jeton du compte reste exigé par ailleurs (inchangé). |

### 2.3 Poste déjà en équipe sans code — **[proposé]**

Principe : **ne jamais enfermer dehors un poste existant ; ne jamais laisser silencieusement ouvert**.

1. **Aucune migration destructrice** : la règle est **calculée** (`team` + absence de dérogation), pas écrite. Aucune ligne n'est ajoutée à la migration ; un poste ne « bascule » pas, il se lit autrement. Le schéma de `access_station_settings` ne change pas (clé texte).
2. **Au premier lancement après mise à jour** : le compte déjà choisi **continue de travailler** (pas de blocage de données), mais un **bandeau persistant et une invite modale** à l'ouverture de l'espace demandent à ce compte de définir son code : « Un code est désormais demandé en équipe sur ce poste. Définissez le vôtre. » Boutons : « Définir mon code », « Plus tard ». « Plus tard » ne dure que la session ; le bandeau revient à chaque lancement.
3. **Changer de compte = bloquant** pour les comptes sans code (invitation à en poser un, comportement actuel). Un compte sans code ne peut donc plus être pris par simple clic ; mais voir O2 (prise du compte par le premier venu).
4. **Historique ancien** : une ligne `require_code = '0'` existante ne signifie **pas** « retrait en connaissance de cause » (l'ancienne case se décochait sans avertissement). **Elle est lue comme absente** : l'exigence dérivée s'applique ; une dérogation n'existe que par la **nouvelle** clé `code_waiver` (§2.4) posée après l'avertissement. Une ligne `'1'` est conservée telle quelle.
5. **Administrateur sans code après rattrapage** : même invitation, jamais de blocage de l'administration, pour éviter le cas « tous les administrateurs enfermés » (§5.2).

### 2.4 Retrait de l'exigence « en connaissance de cause » — **[proposé]**

- **Qui** : un compte qui détient « Modifier ou désactiver un compte » (la capacité déjà utilisée pour la récupération d'un code oublié, `callerCanManageAccounts`), **et** qui prouve son identité par **son propre code** (re-saisie), sauf si le poste n'a aucun code défini (alors la dérogation reste possible, avec le même avertissement, pour ne pas bloquer un poste dépourvu de coffre). `access.setStationPolicy` sort de la catégorie `always` pour ce sens (retrait) ; **l'activation reste libre** pour tout compte (renforcer ne se refuse pas).
- **Quoi** : une clé `code_waiver` dans `access_station_settings` (valeur JSON : identifiant du compte, date, raison) — propre au poste, **jamais répliquée**, jamais un secret. La dérogation **ne retire aucun code déjà posé** ; elle supprime seulement l'invitation/obligation de poser un code pour les comptes qui n'en ont pas.
- **Texte d'avertissement exact** (boîte de dialogue, titre en `h2`, focus initial sur « Garder l'exigence ») :
  - Titre : **« Retirer l’exigence de code sur ce poste ? »**
  - Corps : **« Aujourd’hui, choisir un compte de cet espace d’équipe demande un code. Si vous retirez cette exigence, toute personne qui utilise cet ordinateur pourra ouvrir n’importe quel compte qui n’a pas de code, y compris un compte administrateur, et agir sous son nom. Le Journal de l’espace gardera la trace de ce retrait (qui, quand, pour quelle raison). Les codes déjà définis restent demandés. Cette protection ne vaut que dans l’application : elle n’empêche pas d’ouvrir directement les fichiers de l’espace. »**
  - Case obligatoire : **« Je comprends que n’importe quel utilisateur de ce poste pourra agir sous le nom d’un compte sans code. »**
  - Champ obligatoire : **« Raison du retrait »** (texte libre, 1 à 500 caractères, ex. « poste personnel, une seule personne »).
  - Si l'administrateur a un code : **« Votre code »** (preuve).
  - Boutons : **« Garder l’exigence »** (par défaut) · **« Retirer l’exigence »** (désactivé tant que la case, la raison et le code ne sont pas remplis).
- **Journalisation** : action `access.station_policy_set` conservée, avec `changes: [{ field: 'codeRequirement', before: 'exigé', after: 'retiré' }]` et `data: { summary: 'Exigence de code retirée sur ce poste par « X » : « raison »', reason, acknowledged: true }` ; refus (mauvais code, capacité absente) tracés par `access.denied`. La **remise** de l'exigence trace `before: 'retiré', after: 'exigé'`. Jamais le code.
- **Visibilité durable** : tant que la dérogation existe, l'écran Membres et le cadre (compte courant) affichent un pastille-bandeau **« Sans code sur ce poste — retiré par X le … »** ; elle s'efface à la remise de l'exigence.

### 2.5 Code oublié — **[proposé]** (aucun contournement caché)

- **Voie unique, déjà en place et conservée** : un autre compte qui détient « Modifier ou désactiver un compte » retire ou réinitialise le code (`clearAccountCode` / `setAccountCode`), **tracé** (action `access.account_code_set` / `…cleared`, avec l'auteur). Le compte concerné repasse « sans code » et doit en poser un neuf au prochain choix.
- **Ajouts proposés** : (a) texte de l'écran de saisie plus direct — « Code oublié ? Demandez à un administrateur de l'espace de le réinitialiser (Membres et rôles, onglet Comptes, « Code… »). Vous en définirez un nouveau. » ; (b) la réinitialisation par un tiers exige la **re-saisie du code de l'administrateur** (cohérent avec §2.4) ; (c) la réinitialisation est inscrite au Journal avec le nom des deux comptes.
- **Si plus aucun administrateur ne connaît son code** : le produit **n'offre aucune porte dérobée** (conforme à l'existant). Les issues légitimes, à valider **[ouvert]**, sont : rejoindre à nouveau l'équipe depuis le point (copie neuve sans données du poste, jeton du compte requis), restaurer une sauvegarde (idem, **[déduit]** de `restoreWithoutStationData`), ou intervention technique sur le coffre du poste (qui reste ce que dit `LIMIT_NOTICE`). Ce point mérite une ligne du guide d'administration **[proposé]** et la décision O5.
- **Note de renvoi (UC36-C6-CLE, 2026-10-27)** : ce paragraphe est **complété** par `INVITATION_ET_CLE_RECUPERATION_2026-10-27.md` §3 (décision D-52, O5) : une troisième issue explicite existe, la **clé de récupération** que l'administrateur range lui-même (créée à la demande, empreinte seule gardée, usage unique avec rotation forcée, tracée au Journal, révocable). Le produit continue de n'offrir **aucun passe-partout caché** ; la perte de la clé n'est pas rattrapable par le produit. Livrée par C6 ; texte utilisateur dans `docs/guide/13-comptes-equipe.md`.

### 2.6 Chemins internes à ne pas casser — **[proposé]**

- Le chemin de préparation de l'archive du point (`authority.ts:2507`) et tout appel **hors poste interactif** (rejeu `replayed`, écriture de service) ne passent pas par la sélection interactive : l'exigence dérivée ne s'applique qu'à `selectAccount` appelé par l'interface/API du poste, pas au serveur du point qui prépare son espace. Choix technique à instruire : paramètre interne de contexte (jamais exposé à l'API), à confirmer en revue du code par IDENTITE **[ouvert]**.

---

## 3. Effets

### 3.1 Essais qui supposent la sélection libre (comptage par recherche de texte, **aucun essai lancé**)

Recherche `selectAccount` / `enableTeam` à la tête `3524984e`. Les effets sont à **confirmer par exécution** lors de la construction.

- **Intégration (`tests/integration/*.test.ts`)** : **156** fichiers appellent `selectAccount`, **186** `enableTeam`. Ils créent des comptes puis les choisissent sans code ; sous l'exigence dérivée ils échoueraient sur `setup-required`. Dont, nominalement, le noyau du sujet : `access-pin`, `access`, `access-compte-attendu`, `audit-identity-vault`, `access-review-m2`, `sec-b17-journal-compte`, et les familles `acces-*`, `access-*`, `sync-*`, `connectors-*`, `meetings-*`, `recordings*`, `sec-*`, `stu-*`, `providers-*`, `extensions-*`, `documents-*`, `imports-*`, `copies-*`, `partage-projet*`, `checklists*`, `communications*`, `pil-*`, `portfolio-*`, `backup-*`, `ui-preferences`, `baselines-cost`, `capture-precablage`, `history-amont`, `link-ends-remise`, `dossier-partage-realignement`, `collaboration-l7-preuve`. Liste exhaustive reproductible : `grep -rl selectAccount tests/integration`.
- **E2E (`tests/e2e`)**, `selectAccount` : `access-consequences-reach`, `connectors-equipe-bandeau`, `copie-partielle`, `extensions-panels-droit`, `pil-boutons-droits`, `pil-mon-travail`, `pil-voir-tout`, `sec2b-import-dossier`, `sec2c-journal`, `stu-partage-import`, `sync-capacites`, `sync-conflicts`, `sync-dossier-recuperation`, `sync-move-leave`, `uc08-copie-regle`, `uc08-lecture-limitee`, `ux-droits-sans-trace`. S'y ajoutent ceux qui ne font qu'`enableTeam` : `barre-laterale-compte`, `pil-champ-personne`, `meetings-invite`, `recordings-shares`. **Directement concerné** : `access-code.spec.ts` (« défaut inchangé » → à réécrire).
- **Qualité (`tests/qualite`)** : `reinscription-poste`, `roles-projet-equipe`, `point-sur-ce-poste`, `aides` (assistant partagé), `droits-interface`, `droits-balayage`, `coffre-restart`, `sauvegarde-equipe`, `equipe-deux-instances`.
- **Unitaires** : `tests/unit/access.test.ts` (catalogue : `access.selectAccount` et `setStationPolicy` figurent dans la liste « toujours permises » — **à modifier** si `setStationPolicy` quitte `always`), `tests/unit/rejeu-auteur-distinct.test.ts`, `tests/unit/sync-fichiers-geres.test.ts` ; **unitaires web** : `ux-changement-compte`, `compte-attendu-client`, `audit-identity-copies`, `pil-champ-personne` (états `hasCode`).
- **Fixture** : `tests/fixtures/extensions/windows-qualification/cases.ts`.
- **Constructions directes** : 22 fichiers font `new BackendApp(...)` sans passer par l'aide `testEnv()` ; 326 utilisent `makeApp(`.
- **Essais du code lui-même à réviser** : `tests/integration/access-pin.test.ts` (test « défaut inchangé : sans code, la sélection reste libre ; `hasCode` et `requireCode` à faux » et « politique code exigé… retrait libère ») — ils décrivent l'**ancien** défaut et devront affirmer le nouveau.

**Stratégie proposée pour ne pas modifier 150+ fichiers** : (a) **intégration** — l'aide partagée `tests/helpers/backend.ts` (`testEnv().makeApp`) fixe une option de construction du backend, `codeRequirement: 'by-team' | 'off'`, dont le défaut **produit** est `'by-team'` et que l'aide d'essai place à `'off'` ; le processus principal (Electron) ne la passe jamais, et un test garde le défaut produit ; les 22 constructions directes sont à instruire une à une **[ouvert]**. (b) **e2e** — l'application réelle n'a pas cette option : une aide `teamOn(page)` dans `tests/e2e/app.ts` / `tests/qualite/aides.ts` enchaîne `enableTeam` puis `setStationPolicy` avec l'avertissement reconnu (chemin **réel**), appelée dans chaque fichier concerné (1 ligne par fichier, ~30 fichiers), sauf les e2e dédiés au nouveau défaut. Aucune règle de sécurité n'est affaiblie dans le produit ; l'écart est borné au harnais, visible, relu par IDENTITE.

### 3.2 Parcours « Rejoindre une équipe »

Constat 4 (§1.3) : l'espace rejoint arrive sans code ni choix. Proposé : étape finale « Choisir mon compte » dans `JoinWizard` avec pose du code ; le jeton reste la preuve côté point. Fichiers hors du périmètre de cette session : `src/renderer/features/team-setup/**` (propriétaire à confirmer au registre, §4.2). Essais : `team-setup.spec.ts` (cité par le STATUS), `sync-join-reduit`, `sync-dossier-recuperation*`, `reinscription-poste`.

### 3.3 Comptes d'essai du serveur simulé

Le « serveur simulé » côté équipe est le **vrai** serveur du point exécuté en essai (`src/backend/sync-server`). `authority.ts:2507` choisit un compte sans code (constat 3) ; les essais de synchronisation (`sync-*`, ~45 fichiers en intégration) créent des comptes puis les choisissent. Même traitement que §3.1 ; le chemin interne du point est protégé par §2.6, pas par le harnais.

### 3.4 Coffre et trousseau

- Le code n'existe que dans le coffre du poste ; **aucune écriture dans l'espace n'est ajoutée** (seul un marqueur non secret `pin_required.*` et, pour la dérogation, la clé `code_waiver`, déjà dans une table propre au poste).
- **Poste sans coffre** (`vault` à l'état `none`, Linux sans trousseau, ou verrouillé) : exiger un code qu'on ne peut pas ranger **enfermerait** l'équipe. Règle proposée : si aucun coffre n'est utilisable, l'écran Membres l'explique (« Ce poste ne peut pas conserver de code : choisissez un coffre dans Paramètres › Coffre ») et propose, par le même parcours que l'acceptation de risque du coffre déjà tracée (CH-87), de continuer **sans** code — journalisé comme une dérogation. Jamais de repli silencieux. Instruction fine à faire avec IDENTITE/coffre **[ouvert]**.
- **Coffre verrouillé au lancement** : l'invite de déverrouillage existe (`vaultLockedError`) ; l'ordre « déverrouiller le coffre, puis demander le code » doit être un seul enchaînement pour éviter un **double écran** (§5.4).
- **Remplacement du coffre** : le marqueur `pin_required.*` empêche qu'un coffre vide libère un compte (comportement conservé) ; la règle dérivée s'y ajoute sans le modifier.

### 3.5 Migration

**Aucune écriture destructrice, aucune migration de schéma** pour la règle elle-même (calcul, §2.3). Une migration n'est nécessaire que si on ajoute à `AccessStatus` un champ calculé — c'est un contrat, pas une table. Test de non-régression à écrire : un espace d'équipe d'avant la mise à jour s'ouvre, garde son compte choisi, ses données, ses codes existants, et le bandeau de rattrapage apparaît.

### 3.6 Accessibilité de l'écran

À livrer avec les textes : dialogue `role="dialog"` avec libellés liés (`FormField`), focus initial sur le bouton sûr, erreurs annoncées (`role="alert"`) et temporisation lisible (« Réessayez dans N secondes »), pas de couleur seule pour le bandeau (texte + pastille), champs `type="password"` avec `autocomplete="off"` comme aujourd'hui, ordre de tabulation logique, aucune perte de saisie sur erreur. Passage clavier seul à vérifier par e2e. La case de reconnaissance et la raison sont des champs étiquetés, pas des infobulles.

---

## 4. Tranches (≤ 3)

Estimations **[H]** en dollars de session, à réviser à la construction ; toutes passent par `docs/chantiers/controle/PROCEDURE.md` (moment A) avant lancement.

### 4.1 Contrats partagés touchés

- `src/core/contracts/api/access.ts` : `AccessStatus` (ajout : `codeRequirement { effective, source: 'team-default'|'station'|'waived', waivedBy?, waivedAt?, reason? }` et `needsOwnCode`), `access.setStationPolicy` (ajout : `acknowledged`, `reason`, `secret` de preuve ; **compatibilité** : l'ancien appel `{ requireCode }` reste valide pour activer).
- `src/core/access/catalog.ts` : `access.setStationPolicy` sort de `always` pour le retrait (autre ligne, même méthode) ; l'essai unitaire du catalogue le verrouille.
- `src/backend/modules/sync/recovery-fields.ts` : la méthode reste « station » (aucun changement attendu, à vérifier).
- Aucune migration de schéma ; aucun nouveau secret.

**Responsables** : le registre inscrit `UC36.comptes-droits` à **IDENTITE** (`codex/corrections-identite`, zone `src/backend/modules/access/**`, `src/core/access/**`, `src/renderer/features/access/**`) ; l'historique mentionne K pour le contrat d'origine. **[ouvert]** : le registre dit « actif » sur IDENTITE ; la construction suppose un **passage accordé** par ORCH (P-6) ou une relance IDENTITE (P-7). `team-setup` : à inscrire (je n'ai pas trouvé son responsable dans les lignes lues). Un seul responsable modifie `access.ts` à la fois.

### 4.2 Découpage

| Tranche | Contenu | Fichiers (indicatifs) | Essais | Coût [H] |
|---|---|---|---|---|
| **C1 — Noyau de la règle** | Exigence dérivée (`codeRequired`), clé `code_waiver`, avertissement/retrait/remise tracés, retrait réservé à la capacité de gestion + preuve du code, `AccessStatus.codeRequirement`, chemin interne du point exclu, option de construction pour le harnais | `src/backend/modules/access/service.ts`, `src/backend/app/backend-app.ts` (option), `src/core/contracts/api/access.ts`, `src/core/access/catalog.ts`, `src/backend/sync-server/authority.ts` (si paramètre interne) | **écrits d'abord, constatés rouges** : `access-pin` (nouveau défaut, dérogation, ancien `'0'` lu comme absent, code oublié, tous-admins-sans-code), `access.test.ts` (catalogue), nouveau `access-code-defaut-equipe.test.ts`, `tests/helpers/backend.ts` | 2–3 $ |
| **C2 — Écrans et rattrapage** | Dialogue d'avertissement, bandeau « sans code », invite de rattrapage au lancement, pose du code au passage en équipe (un écran), étape « Choisir mon compte » de Rejoindre, textes du code oublié, accessibilité | `src/renderer/features/access/MembersPage.tsx`, `src/renderer/features/team-setup/JoinWizard.tsx`, `src/renderer/shell/WorkspaceLayout.tsx` (bandeau), feuilles de style | e2e `access-code.spec.ts` (réécrit), `team-setup.spec.ts`, nouvel e2e « poste existant sans code → rattrapage », unitaires web `ux-changement-compte` | 2–3 $ |
| **C3 — Adaptation des essais** | Aide `teamOn(page)` / `makeApp` à `'off'`, ~30 e2e/qualité, 22 constructions directes, `tests/unit/access.test.ts`, `access-pin.test.ts` | `tests/helpers/backend.ts`, `tests/e2e/app.ts`, `tests/qualite/aides.ts`, fichiers de §3.1 | passe e2e ciblée deux fois (`node scripts/build.mjs` puis `node scripts/run-e2e.mjs <fichier>`) sur les 17 e2e + `reinscription-poste`, `coffre-restart` | 2–4 $ |

Total [H] **6–10 $** (hors verrou de reprise O1 : +2–3 $ — `callerAccount` + écran de reprise — et hors option B d'O2 : +2 $).

### 4.3 Preuve exigée (rappel CLAUDE.md)

Aucune tranche n'est « terminée » sans l'application assemblée : e2e `access-code` réécrit (code exigé d'office après `enableTeam`), rattrapage d'un espace d'équipe d'avant mise à jour (fixture), retrait avec avertissement tracé au Journal, code oublié réinitialisé par un second administrateur, poste sans coffre.

### 4.4 Décisions qui reviennent au propriétaire (en plus de D-50)

- **O1 — Reprise après redémarrage** : D-50 vise-t-il le **choix** d'un compte ou aussi la **reprise** de la session mémorisée ? *Recommandation : reverrouiller à chaque lancement* (sinon le défaut ne protège pas l'ordinateur laissé ouvert). Alternative minimale : choix seulement, limite écrite à l'écran.
- **O2 — Prise d'un compte sans code** : (A) l'administrateur pose un **code provisoire** à la création (réutilise `setAccountCode`) que la personne remplace ; (B) **code d'invitation** à usage unique ; (C) statu quo « premier arrivé ». *Recommandation : A à court terme, B si la menace « collègue sur le même poste » est retenue.*
- **O3 — Déclencheur** : confirmer « `team = 1` » comme seul déclencheur (les comptes n'agissant qu'en équipe).
- **O4 — Poste sans coffre** : autoriser la poursuite sans code (journalisée comme dérogation) ou exiger un coffre avant tout passage en équipe ?
- **O5 — Plus aucun administrateur ne connaît son code** : accepter que la seule issue soit « rejoindre à nouveau / restaurer » (copie neuve sans code), ou prévoir une clé de récupération remise à l'administrateur au passage en équipe ?
- **O6 — Qui retire** : la capacité « Modifier ou désactiver un compte » suffit-elle, ou faut-il un rôle dédié ?
- **O7 — Ancienne case décochée** : confirmer que les postes qui avaient explicitement décoché sont **réexaminés** (lecture comme « absent ») et non respectés d'office.
- **Coordination** : passage ou relance IDENTITE (P-6/P-7) ; responsable de `team-setup` ; accord sur l'option de harnais de test.

---

## 5. Relecture adversariale de cette conception

### 5.1 Contournements

1. **Retrait silencieux par un tiers** (aujourd'hui : un clic de n'importe qui, sans trace utile) → traité : capacité de gestion + preuve du code + avertissement + raison + trace + pastille durable (§2.4). **Reste** : un administrateur sans code (rattrapage) peut dériver sans preuve ; borné par le même avertissement et la trace.
2. **Prise du premier code** (constat 2) → **non traité sans O2**. C'est le contournement principal : l'exigence par défaut ne protège pas un compte jamais codé contre le premier venu.
3. **Reprise sans code** (§1.3 point 1) → **non traité sans O1**.
4. **Force brute par redémarrage** : la temporisation est en mémoire ; relancer l'application remet le compteur à zéro. Scrypt (~100 ms) borne le débit mais non le nombre. Proposé : persister le compteur dans `access_station_settings` (clé propre au poste) **[ouvert]**, à chiffrer dans C1 si retenu.
5. **Accès aux fichiers** : toujours contournable (`LIMIT_NOTICE`) ; la limite doit rester affichée **dans l'avertissement** (fait, §2.4).
6. **Dérogation re-posée par un autre poste** : impossible, la clé n'est pas répliquée ; en revanche un administrateur sur un poste A ne peut pas lever l'exigence sur B. Voulu.
7. **Ligne `'1'` sans coffre** : un poste dont le coffre est remplacé garde `pin_required.*` : comportement protecteur conservé.

### 5.2 Verrouillage de tous les administrateurs

- Risque : tous oublient leur code. Aggravé par l'exigence par défaut (plus de codes, donc plus d'oublis).
- Atténuations : jamais de blocage de l'administration par le rattrapage ; une seconde personne administrateur recommandée (message au passage en équipe) ; issue légitime limitée à « rejoindre/restaurer » (O5). **[déduit]** que ces issues réinitialisent bien les codes : **à prouver** par un essai en C1 avant d'écrire la promesse dans le guide.
- Garde à ajouter : le retrait ou la désactivation du **dernier** compte pouvant gérer les comptes est déjà refusé (`assertManageable`, appelée à la désactivation dans `updateAccount` — **[lu]** l'appel, son détail non relu) ; pas de garde analogue pour « code de tous les administrateurs perdu » (impossible à détecter, le produit ne connaît pas les codes).

### 5.3 Compte désactivé

- **[lu]** `selectAccount` refuse un compte désactivé avant toute épreuve de code ; `status()` ne liste que les actifs. Conséquence à tester : un compte désactivé **avec** code, réactivé plus tard, garde son code (le vérificateur reste au coffre) ; un compte désactivé sans code ne peut pas voir son code posé (non listé) — cohérent.
- **Réactivation** (`updateAccount active:true`) : l'exigence dérivée s'applique au prochain choix ; pas de cas particulier.
- **Compte courant désactivé alors qu'il est choisi** : `syncActor` retombe sur le profil ; l'invite de rattrapage ne doit pas s'afficher pour un compte inactif.

### 5.4 Double écran de code

- Risques repérés : (1) passage en équipe puis invite de rattrapage immédiate → évité par la pose atomique (§2.2) ; (2) coffre verrouillé → déverrouillage puis code → un seul enchaînement, la 2ᵉ invite est supprimée si le code vient d'être posé ; (3) étape « Choisir mon compte » de Rejoindre suivie de l'invite du bandeau → l'invite ne s'affiche que si le compte courant n'a toujours pas de code ; (4) reprise au lancement (O1) + déverrouillage du coffre → ordre fixe : coffre d'abord (il porte les vérificateurs), code ensuite.

### 5.5 Autres points

- **Régression silencieuse du harnais** : l'option `'off'` des essais pourrait masquer une cassure de l'exigence par défaut → un essai garde le défaut produit (`'by-team'`) et un contrôle statique vérifie que ni `src/main` ni les préférences utilisateur ne peuvent la fixer **[proposé]**.
- **Jeton du point vs code local** : un code local ne rend pas un poste autoritaire ; le point continue de revalider par jeton. Ne pas laisser croire à l'utilisateur que le code protège les données du point (texte de l'avertissement conforme).
- **Texte** : tous les libellés ci-dessus sont en français clair, sans identifiant technique ; `setup-required` / `required` ne s'affichent jamais.
- **Limites de ce document** : lecture seule ; aucune commande de test lancée ; comptages de fichiers par recherche de texte, non par exécution ; `COLLABORATION.md` non relu en entier ; comportement de `restoreWithoutStationData` pour la restauration de sauvegarde **déduit**, non essayé ; état du coffre à la création d'un espace neuf (invite spontanée ou non) non vérifié.
