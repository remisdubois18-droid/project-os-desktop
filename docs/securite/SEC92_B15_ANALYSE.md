# SEC-92 / SEC-B-15 — Analyse décisionnelle : choix du compte sur un poste sans authentification

> Document d'aide à la décision produit (chantier CH-92, agent SEC-DECIDE). Aucun changement de code.
> Constat d'origine : `docs/securite/SEC-B_AUTORISATION.md` (SEC-B-15, « conçu, non construit ; limite
> documentée »), `docs/securite/REGISTRE_CONSTATS.md` ligne 35, `docs/securite/SEC01_CLOTURE.md` §6
> (« décisions encore ouvertes »).
> **La décision finale appartient au propriétaire** ; ce document ne fait que présenter les faits vérifiés
> dans le code, les options réalistes et une recommandation technique motivée.

## 1. Ce qui est vérifié dans le code (faits)

### 1.1 Le choix du compte n'exige aucune preuve

- `access.selectAccount` est une capacité **`always`** (`src/core/access/catalog.ts:601` : « Choisir son
  compte sur ce poste ») : aucune permission n'est requise, seul le mode équipe et l'état actif du compte
  sont contrôlés.
- Implémentation : `src/backend/modules/access/service.ts:913-940`. La méthode vérifie que l'espace est en
  mode équipe, que le compte existe et qu'il est **actif**, puis écrit dans `access_local_choices`
  (`profile_id → account_id`), bascule `session.actor` sur ce compte et trace `access.account_selected`
  (résumé « Compte « X » choisi sur ce poste (profil du poste « … ») »).
- `access_local_choices` est une **table propre au poste** : `stationTables: ['access_local_choices']` dans
  `src/backend/modules/access/index.ts:72`. Elle n'est jamais répliquée ni sauvegardée au point. Le
  commentaire de migration dit « donnée propre au poste, jamais un secret »
  (`src/backend/modules/access/migrations.ts:52-57`).
- `access.account_selected` fait partie des événements **propres au poste**
  (`isStationEvent`, `src/core/sync/journal.ts:89-92`) : le choix est tracé localement mais ne quitte pas
  le poste.
- `access.selectAccount`, `access.leaveAccount`, `access.enableTeam`, `access.disableTeam` sont dans
  `uncapturedMethods` (`index.ts:73`) : ces appels ne produisent jamais d'opération de synchronisation.

### 1.2 Ce que le choix commande : l'identité locale complète du compte

- `syncActor` (`service.ts:338-342`) : en mode équipe, `session.actor` devient le compte choisi.
  Conséquences en chaîne :
  - **Autorisation locale** : `check()` (garde `guardApi` avant chaque gestionnaire) décide pour
    `callerAccount(profile.id)` = le compte choisi (`service.ts:279-283, 398-484`). Toutes les permissions
    du compte choisi s'appliquent aux appels locaux — lectures comme écritures, y compris les capacités
    d'administration (`access.*`, `sync.configure`, `hosting.*`) si le compte les détient.
  - **Filtrage des lectures** : `filterResult` filtre `projects.list`, `history.list`, les dépendances et
    les cibles pour le compte choisi (`service.ts:524-549`).
  - **Attribution** : l'historique local inscrit le compte choisi comme auteur des écritures
    (`syncActor`), et les opérations capturées portent `account_id` = compte choisi.
- En particulier, un imitateur qui choisit un **compte administrateur** obtient localement toute son
  autorité : créer/désactiver des comptes, attribuer et modifier des rôles (dans la limite de la délégation —
  « on n'accorde que ce qu'on détient », `assertDelegation`, qui passe pour un compte tout-permissions),
  configurer ou oublier le point (`sync.configure`, `sync.forget`, `sync.leave` — capacités `a`), et même
  revenir au mode individuel (`access.disableTeam`, refusé seulement si le poste est inscrit au point,
  `index.ts:28-36`).

### 1.3 Ce que le choix ne commande PAS : l'autorité réseau

La frontière réseau est tenue par le **jeton de compte**, pas par le choix local :

- **Émission d'opérations** : `syncNow` n'envoie que les opérations dont `account_id` égale le
  **titulaire confirmé du jeton** (`sender = sendingHolder()`, `service.ts:773-789` ; filtre
  `mine = rows.filter(r => r.account_id === sender)`, `service.ts:2331`). Le titulaire n'est confirmé que
  si le secret de nœud du coffre (`{node, accountId, tokenSha}`) correspond à l'empreinte du jeton actuel
  du coffre — un jeton changé suspend le titulaire jusqu'à confirmation par le point
  (`unconfirmHolder`/`confirmHolder`, `service.ts:700-703, 866-891`). Les écritures faites sous un **autre**
  compte que le titulaire restent `pending` indéfiniment, visibles au journal, jamais émises.
- **Le point revérifie l'auteur** : `POST /v1/ops` refuse toute opération dont `op.accountId` diffère du
  compte du jeton (`authority.ts:853` : « Opération du compte « X » envoyée avec le jeton du compte « Y » :
  refusée »). Défense en profondeur : même si le poste essayait d'émettre sous un autre compte, le point
  refuse.
- **Inscription** : `sync.register` envoie `expectedAccountId` = compte choisi ; le point refuse si ce
  n'est pas le compte du jeton (`service.ts:1660-1678`, `authority.ts:288-291`).
- **Lectures à la demande** (`sync.remoteHistory`, `sync.fetchContent`, `sync.fetchCopyAttachment`) :
  `requireTokenHolder` exige compte choisi = titulaire du jeton (ou aucun compte choisi) — `FORBIDDEN`
  sinon (`service.ts:1458-1464`).
- **Exécution de la file des modules** : `runOutbox` n'exécute un élément que si
  `account_id === titulaire === compte choisi` (`service.ts:819-820`).
- **Réception de contenus/copies** : décidée pour le compte choisi seulement s'il est le titulaire
  confirmé (`service.ts:713, 741-765`).

### 1.4 Ce qu'un imitateur local peut donc réellement faire — inventaire honnête

Poste de travail ouvert, espace d'équipe ouvert, attaquant qui utilise l'application (même session OS) :

| Action | Possible ? | Détail |
|---|---|---|
| Choisir n'importe quel compte actif | **Oui** | `always`, aucune preuve (`catalog.ts:601`) |
| Lire ce que le compte choisi peut lire dans la copie locale | **Oui** | `check`/`filterResult` décident pour le compte choisi ; borné par le contenu de la copie locale (une copie réduite ne contient que ce que le titulaire du jeton a reçu) |
| Écrire localement au nom du compte choisi | **Oui** | Appliqué sous les droits du compte choisi, attribué à son nom dans l'historique local |
| Agir en administrateur local | **Oui** si un compte tout-permissions est choisi | comptes, rôles, attributions, `access.disableTeam` (si poste non inscrit), `sync.forget` |
| Faire **émettre** des écritures vers le point | **Seulement sous le compte titulaire du jeton** — que l'imitateur peut choisir librement | En pratique : sur un poste synchronisé, l'utilisateur local dispose de toute l'autorité du jeton présent dans le coffre, simplement en choisissant ce compte. C'est le comportement voulu (le coffre+poste = la preuve), mais ça signifie que le choix local n'ajoute aucune barrière |
| Faire émettre des écritures sous un compte **différent** du titulaire | **Non** | `mine` les retient `pending` (poste) ; le point les refuserait de toute façon (`authority.ts:853`) |
| Lire le jeton du poste / l'exfiltrer | **Non** | aucune API ne rend le jeton ; `tokenFor` ne fait que l'employer (`service.ts:1254-1263`) |
| Émettre/révoquer des jetons de compte | **Non** | `sync.issueAccountToken`/`revokeAccountToken` exigent la **valeur** du jeton d'amorçage en paramètre (`service.ts:3416-3425`) ; elle n'est pas lue depuis le coffre par l'API |
| Consulter l'historique point (`sync.remoteHistory`) ou récupérer des contenus | **Non** sous un autre compte que le titulaire | `requireTokenHolder` (`service.ts:1458`) |
| Sabotage doux : effacer/remplacer le jeton | **Oui** | `sync.clearToken`/`sync.setToken` sont `always` (`catalog.ts:501-502`) — suspend le titulaire, bloque la synchronisation jusqu'à correction (déni de service réversible, pas une élévation) |
| Lire le journal de synchronisation | Oui, filtré au compte choisi | B-17 corrigé par CH-80 (`service.ts:3309-3378`) |

**Limite de fond** : tout cela est *inférieur* à ce que permet déjà l'accès direct aux fichiers de
l'espace (SQLite non chiffré, documents en clair) — limite documentée partout : `LIMIT_NOTICE`
(`service.ts:59-60`), guide §13 (« le contrôle des droits est local et sans authentification »),
`docs/chantiers/K-collaboration.md` (« Aucune authentification locale dans C2 … quiconque accède aux
fichiers contourne tout contrôle local »), `SEC01_MODELE_MENACES.md` (« autre compte local / OS compromis
: hors de portée applicative »).

**Le cas qui reste réellement couvert par B-15** : l'abus *à travers l'application* par une personne qui
a accès à la session applicative mais **pas** aux fichiers directement — poste partagé sous la même
session Windows, machine laissée déverrouillée, utilisateur occasionnel (famille, collègue). Un tel
utilisateur peut en deux clics agir sous un compte administrateur : lire l'ensemble filtré des projets,
écrire au nom de ce compte (attribution trompeuse dans l'historique local *et* propagée au point si le
compte choisi est le titulaire du jeton), modifier les droits de l'équipe, désinscrire le poste.

### 1.5 Positions existantes (confirmées)

- **Décision de conception K (documentée)** : pas d'authentification locale ; « un code local facultatif
  pourra s'ajouter, stocké dans le coffre du poste (`ctx.secrets`, clés `access/…`), jamais dans l'espace »
  (`docs/chantiers/K-collaboration.md`, section C2, lignes 676-679 et ligne 24).
- **Guide utilisateur §13** : « contrôle local, sans authentification » affiché à l'écran.
- **CH-87 (POSVAULT) intégré** : coffre applicatif disponible sur tout poste (trousseau OS, `.posvault` à
  mot de passe, coffre déclaré, ou acceptation de risque tracée). Le coût de stockage d'une preuve locale
  est donc désormais faible : `ctx.secrets` accepte des clés `access/…` (convention
  `src/backend/app/secrets.ts`), jamais répliquées.

## 2. Options

### Option A — Statu quo documenté

Garder le modèle actuel : le choix du compte est une **commodité d'attribution**, pas une barrière ; la
vraie frontière est le jeton du point + la session OS + les fichiers.

- **Fichiers touchés** : documentation seule — préciser dans `docs/guide/13-comptes-equipe.md` et
  `docs/securite/SEC-B_AUTORISATION.md` l'inventaire §1.4 (ce qui est émettable ou non, ce qui est tracé).
  Aucun code.
- **Effort** : **S**.
- **UX** : inchangée ; honnêteté maximale à condition que le texte dise clairement « n'importe qui sur
  cette session peut agir sous n'importe quel compte, y compris émettre sous le compte du jeton ».
- **Ce qui est arrêté** : rien de plus qu'aujourd'hui.
- **Ce qui reste** : l'abus applicatif décrit en §1.4 (imitation de compte en session partagée,
  attribution trompeuse, administration locale usurpée).

### Option B — Verrou par code/mot de passe local par compte

Exiger une preuve locale pour choisir certains comptes : un **vérificateur** (empreinte scrypt/POSENC du
code, jamais le code en clair) stocké dans le coffre du poste sous `access/…` — exactement le placement
anticipé par K-collaboration.md lignes 676-679.

- **Fichiers touchés (estimation)** : `src/backend/modules/access/service.ts` (vérification dans
  `selectAccount`, nouvelles méthodes `access.setLocalCode`/`access.clearLocalCode`), `index.ts`
  (branchement `ctx.secrets`), `src/core/contracts/api/access.ts` (contrat), `src/core/access/catalog.ts`
  (nouvelles capacités `always`), `src/renderer/features/access/**` (invite de code à la sélection,
  gestion du code), `src/backend/app/secrets.ts` (commentaire de convention), tests
  `tests/unit/access*.test.ts` + intégration, `docs/guide/13-comptes-equipe.md`.
- **Effort** : **M** (la mécanique est simple ; les questions de produit dominent — voir §3).
- **UX** : invite à la sélection d'un compte protégé ; friction sur poste partagé (justifiée) ; aucun
  changement pour un poste mono-utilisateur si le code est **opt-in par compte**.
- **Ce qui est arrêté** : l'imitation *via l'application* d'un compte protégé — le scénario poste partagé /
  machine déverrouillée. L'attribution trompeuse et l'administration usurpée sont arrêtées pour les
  comptes protégés.
- **Ce qui reste** : (a) l'accès direct aux fichiers — inchangé, toujours hors de portée ; (b) les comptes
  **non protégés** restent choisissables (un compte invité ou sans code ne change rien) ; (c) le problème
  de **première prise** : rien ne peut prouver localement *qui* a le droit de poser le premier code d'un
  compte (sur un poste partagé, un imitateur peut poser le code avant le légitime) — il faut une règle de
  pose (administrateur qui émet le code au moment de `createAccount` ? pose libre au premier choix avec
  avertissement tracé ?) ; (d) un code oublié exige un chemin de réinitialisation qui ne réintroduise pas
  le contournement (par exemple : présence du jeton du compte dans le coffre, ou action d'un compte
  administrateur — mais l'administrateur local est lui-même non authentifié…).
- **Interaction POSVAULT** : si le coffre applicatif est **verrouillé**, la vérification est impossible —
  deux politiques : refuser le choix tant que le coffre n'est pas déverrouillé (le rejeu paresseux
  `vaultLocked` de CH-87 ouvre l'invite), ou dégrader au comportement actuel (documenté). Sous acceptation
  de risque (pas de chiffrement), le vérificateur reste stockable en clair — c'est un *vérificateur*
  (empreinte), pas un secret : acceptable, à documenter.

### Option C — Verrouillage de session / ré-authentification périodique

Au-delà de la pose d'un code : verrouiller la session applicative (inactivité, fermeture de l'application,
verrouillage manuel) et exiger le code pour déverrouiller — c'est Option B **plus** une machine à états de
verrouillage (écran verrouillé, minuteur d'inactivité, éventuellement re-preuve avant les actions
sensibles).

- **Fichiers touchés (estimation)** : tout Option B + état de session (`backend-app.ts`/session),
  minuteur côté application, écran de verrouillage (`src/renderer/**`), politique de re-preuve par
  méthode, tests e2e.
- **Effort** : **M-L**.
- **UX** : réinvite périodique — coût réel sur poste dédié mono-utilisateur ; valeur maximale précisément
  sur le poste partagé / laissé déverrouillé.
- **Ce qui est arrêté** : l'usage d'une session déjà ouverte par un passant (fenêtre d'exposition réduite
  à l'inactivité tolérée) ; cumulé à B, couvre aussi « l'utilisateur a choisi son compte puis s'est absenté ».
- **Ce qui reste** : identique à B pour l'accès fichiers ; la complexité supplémentaire (états
  verrouillé/déverrouillé, re-preuves) est du risque produit.

### Variante D (signalée, non recommandée seule) — Lier le choix à la possession du jeton

Restreindre `selectAccount` au compte titulaire du jeton présent dans le coffre (le poste n'offrirait que
« son » compte). Rejetée comme option principale : casse les postes **non synchronisés** (aucun jeton),
multi-comptes légitimes sans jeton propre, et le cas « poste d'un couple » ; mais elle est utile comme
*règle complémentaire* — c'est déjà le comportement effectif pour l'émission (§1.3) et pour
`requireTokenHolder`.

## 3. Interactions

- **Poste multi-comptes** : plusieurs comptes peuvent se succéder sur le même profil (`access_local_choices`
  est par profil, un seul choix à la fois). Avec Option B : chaque compte a son propre code *sur ce poste* —
  le code est une donnée du poste (coffre), jamais répliquée : le même compte peut avoir des codes
  différents sur deux postes, ou aucun. À décider : faut-il que la **pose** du code soit une action
  d'administration (traçable, `a`) ou une action du compte (`always` avec avertissement de première pose) ?
  La première est plus sûre (pas de course de première prise), la seconde plus simple.
- **Comptes invités** : un compte invité à des réunions est un `access_accounts` ordinaire — choisissable
  comme les autres. Le code par compte couvre aussi les invités si l'équipe le veut ; sans code, la surface
  d'un compte invité reste étroite (lectures `GUEST_READ_METHODS`).
- **Poste partagé / famille** : c'est *le* scénario de B-15. Deux hygiènes orthogonales : comptes OS
  séparés (recommandation première, hors produit) ou code applicatif (Option B). Le code n'a de valeur que
  si les comptes protégés ont un code — l'écran doit montrer quels comptes sont verrouillés sur ce poste.
- **Point de synchronisation** : inchangé — le jeton reste la preuve réseau. Aucune option de ce document
  ne modifie le protocole ni le point. Attention de cohérence : si Option B protège le compte du titulaire
  du jeton, le code verrouille aussi *l'usage* du jeton par l'application (choisir le compte exige le code)
  — bénéfice réel sur poste partagé.
- **Coffre indisponible/verrouillé (POSVAULT)** : avec Option B, une invite de déverrouillage paresseux
  existe déjà (`vaultLocked` → mot de passe puis rejeu, `api/client.ts` — CH-87). Sans coffre utilisable du
  tout : politique à choisir (refus du choix protégé vs dégradation documentée).
- **Sauvegarde/restauration** : `access_local_choices` et le coffre ne sont ni sauvegardés ni restaurés —
  une restauration ne transporte ni choix ni codes locaux ; rien à ajouter.
- **`access.disableTeam`** : aujourd'hui, choisir un compte tout-permissions permet de revenir au mode
  individuel sur un poste non inscrit (contournement total du contrôle local, borné à ce poste car non
  capté). Option B ferme ce chemin si le compte administrateur a un code — argument en faveur de B pour les
  espaces où l'abus local est crédible.

## 4. Arbre de décision

```
Le scénario « un utilisateur de la session applique les droits d'un autre compte »
est-il dans le modèle de menaces ?
│
├─ Non (postes dédiés, sessions OS séparées, confiance entre utilisateurs de la session)
│    → Option A (statu quo documenté). Clarifier le texte existant suffit.
│
├─ Oui, mais seulement contre l'usage applicatif (pas contre l'accès fichiers/OS)
│    │
│    ├─ Friction minimale exigée, risque ciblé (poste partagé occasionnellement)
│    │    → Option B, code **opt-in par compte** : protéger au moins les comptes
│    │      administrateurs et le compte titulaire du jeton.
│    │
│    └─ Poste réellement partagé / laissé déverrouillé en usage courant
│         → Option B + C (code + verrouillage de session sur inactivité/fermeture).
│
└─ Oui, y compris contre l'accès aux fichiers de l'espace
     → Hors de portée de ce constat : exige le chiffrement de l'espace au repos
       (décision produit distincte, non couverte ici).
```

## 5. Recommandation technique (la décision reste au propriétaire)

**Option B en variante « code local opt-in par compte »** est le meilleur rapport protection/coût
maintenant que CH-87 fournit un coffre sur tout poste :

1. Elle ferme exactement le résidu significatif de §1.4 (imitation applicative en session partagée)
   sans prétendre plus — le texte devra rester honnête : « le code protège l'usage dans l'application,
   pas les fichiers de l'espace ».
2. Le placement (`ctx.secrets`, clés `access/…`) est **déjà la décision d'architecture écrite** pour ce
   cas dans `K-collaboration.md` ; POSVAULT le rend réalisable partout.
3. Coût M maîtrisé ; aucun changement de protocole, de réplication ni du point.
4. Sous-décisions à trancher par le propriétaire : (a) pose du code par l'administrateur du compte à la
   création (recommandé : pas de course de première prise) ou libre à la première sélection ; (b) comptes
   concernés (au minimum les comptes détenant `access.*`/`hosting.*` et le compte titulaire du jeton) ;
   (c) comportement coffre verrouillé/indisponible (recommandé : refus lisible, déverrouillage paresseux) ;
   (d) chemin de réinitialisation (recommandé : réémission d'un code par un compte détenant la capacité
   `access.updateAccount` — acceptant que l'administrateur local puisse réinitialiser, ce qui borne B à la
   menace « non-administrateur »).
5. Option C peut être planifiée ensuite si le scénario « session laissée ouverte » se confirme — elle n'a
   de sens que posée sur B.
6. Option A reste défendable si le propriétaire confirme que le scénario de session partagée est accepté
   comme limite (le texte `LIMIT_NOTICE` le dit déjà, mais gagnerait à expliciter « émission possible sous
   le compte du jeton »).

## 6. Vérification associée

- Lecture seule du code (chemins cités dans le document) ; aucun test produit exécuté — changement
  documentaire uniquement.
- Les faits de §1 ont été vérifiés à HEAD `3c0a819d` (branche `devin/sec-decisions`).

## 7. Mise en œuvre (CH-96, livrée sur `devin/sec-b15`)

Décision du propriétaire : **les trois modes sont offerts** (« on laisse le choix à l'utilisateur, on propose
les 3 options ») — opt-in par compte, politique du poste « code exigé », aucun code (défaut inchangé).

- **Épreuve** : `access.selectAccount` vérifie le code avant tout changement (`assertCodeForSelect`) ; erreurs
  `VALIDATION` à sous-type `details.accountCode` : `required`, `invalid` (+ `retryAfterMs`), `throttled`
  (+ `retryAfterMs`), `setup-required` (invitation douce, pas un blocage), `unexpected`, `unreadable`.
- **Conservation** : empreinte scrypt seule (`pin.ts` : N = 2^15, r = 8, p = 1 — paramètres POSENC recopiés,
  modules isolés) dans le coffre du poste, clé `access/pin.<id du compte>` — par identifiant, jamais par nom
  (homonymes distincts). Rien dans l'espace, le journal, les exports ni la synchronisation ; paramètres
  `secret`/`currentSecret` exclus de la capture (`SECRET_PARAM`), méthodes déclarées non captées.
- **Politique du poste** : `access_station_settings` (migration `access.0002_station_settings`, table propre au
  poste) ; un compte sans code est invité à le définir à la sélection — le gestionnaire aussi.
- **Temporisation** : progressive en mémoire de session (250 ms ×2 par échec, bornée à 30 s, table bornée à
  100 comptes) — philosophie CH-95, sans toucher `vault.ts` ; échecs tracés en `access.denied`.
- **Code oublié** : pas de porte dérobée — un compte détenant « Modifier ou désactiver un compte » retire ou
  réinitialise le code (`access.clearAccountCode`/`access.setAccountCode`), tracé
  (`access.account_code_cleared`, mention « par un compte qui peut modifier les comptes »).
- **Coffre verrouillé** : `details.vaultLocked` propagé — l'interface déverrouille paresseusement puis réessaie ;
  `hasCode` rendu `null` (indéterminé), jamais un repli « pas de code » par défaut.
- **Sous-décisions du §5 tranchées** : (a) pose libre à la première déclaration (le compte se déclare lui-même —
  écrit dans l'écran ; la politique invite chacun à la pose) ; (b) tous comptes concernés au choix
  (opt-in) ou tous (politique) ; (c) verrouillé → déverrouillage paresseux ; (d) réinitialisation par la
  capacité de gestion des comptes — la borne « non-administrateur » du constat est écrite.
- **Vérifié** : `tsc` 0 ; `lint:boundaries` conforme ; 14 essais ajoutés verts (5 unitaires `pin`, 9
  intégration) + essais voisins 95/95 ; e2e `access-code.spec.ts` vert (9 s) ; aucun code en clair dans
  l'espace, le journal ou le coffre au-delà de l'empreinte.
- **Résidu assumé** (inchangé) : l'administrateur local peut réinitialiser — la protection vise
  l'imitation applicative par un non-administrateur ; les fichiers restent hors de portée (chiffrement de
  l'espace : décision distincte).
