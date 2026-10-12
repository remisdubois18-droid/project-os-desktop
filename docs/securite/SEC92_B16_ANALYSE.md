# SEC-92 / SEC-B-16 — Analyse décisionnelle : jetons de compte sans expiration

> Document d'aide à la décision produit (chantier CH-92, agent SEC-DECIDE). Aucun changement de code.
> Constat d'origine : `docs/securite/SEC-B_AUTORISATION.md` (SEC-B-16, sévérité moyenne), registre
> `docs/securite/REGISTRE_CONSTATS.md` ligne 36, `docs/securite/SEC01_CLOTURE.md` §6 (« décisions encore
> ouvertes »).
> **La décision finale appartient au propriétaire** ; ce document ne fait que présenter les faits vérifiés
> dans le code, les options réalistes et une recommandation technique motivée.

## 1. Inventaire des identifiants (faits vérifiés)

Quatre familles d'identifiants interviennent dans la synchronisation. Une seule est un « jeton de session »
au sens usuel — et elle n'existe pas : il n'y a **pas de jeton de session applicatif** distinct ; la
« session » est `session.actor` (profil du poste ou compte choisi, voir SEC-B-15), sans jeton associé.

| Identifiant | Émis par | Validé où | Stocké où | Contenu / durée | Ce que permet un voleur |
|---|---|---|---|---|---|
| **Jeton d'amorçage** (bootstrap, « premier administrateur ») | `randomBytes(32)` à la création du point (`hosting.createLocal`, `hosting.renewBootstrapToken` → `newToken()`, `src/backend/modules/hosting/service.ts`) ; transmis au point par `POS_SYNC_TOKEN` | `server.ts:249,292` : `timingSafeEqual(digest(bearer), expected)` ; `expected` calculé au démarrage, `opts.token` **effacé** de la closure (SEC-F-11) ; variable d'environnement jamais écrite dans le dossier du point | Poste : coffre `hosting/bootstrap-<pointId>` ou **mémoire seulement** sans coffre (`hosting/service.ts:183-197`) ; Point : en mémoire (empreinte) uniquement | Jeton en clair, **sans `expiresAt`**, valable jusqu'au prochain démarrage avec une autre valeur (rotation possible **seulement point arrêté**, `renewBootstrapToken` exige l'arrêt — SEC-F-7) | Administrer le point : **émettre et révoquer les jetons de compte** (`POST /v1/tokens`, `/v1/tokens/revoke` — routes `who: 'bootstrap'`, `server.ts:210-218`). En pratique : se fabriquer un accès complet à n'importe quel compte, ou verrouiller toute l'équipe (révocation en masse). Ne permet pas de lire les opérations directement |
| **Jeton de compte** | `PointAuthority.issueToken` (`authority.ts:1683-1697`) : `randomBytes(32).toString('base64url')`, sous autorité du bootstrap | `accountOfToken` (`authority.ts:256-267`) **à chaque requête** : fichier relu, `timingSafeEqual` sur l'empreinte, `revokedAt` ignoré, état `active` du compte relu dans `access_accounts` (`server.ts:306-317` : compte désactivé → 403 partout) | Point : `jetons-des-comptes.json` dans le dossier du point (mode `0o600`, écriture atomique tmp+rename, `authority.ts:230-239`), **empreinte SHA-256 seulement** — jamais le jeton en clair, jamais dans l'espace ni les sauvegardes. Poste : coffre `sync/point-<espace>-<copie>` lié à l'origine du point (`bindSecret`, `service.ts:492-493,684`) | `{hash, accountId, accountName, issuedAt, revokedAt}` (`authority.ts:52-58`) — **pas de `expiresAt`** : valable jusqu'à révocation explicite, remplacement (un seul jeton actif par compte : l'émission révoque l'ancien, `authority.ts:1691-1693`) ou désactivation du compte | **S'authentifier au point comme ce compte** depuis n'importe quel appareil joignant le point : tirer les opérations dans sa portée (`pull`), déposer des opérations **rejouées sous l'identité du compte** (`push` — tout ce que le compte peut écrire), état initial réduit à sa portée (`snapshot`), historique filtré (`history`), contenus des projets lisibles/accessibles (`/v1/contents/*`), inscrire des nœuds (plafond 16 par compte), faire quitter des nœuds (`leave`). **Ne permet pas** : émettre/révoquer des jetons (bootstrap exigé), dépasser les droits du compte (le point rejoue sous le compte avec `decide()` complet), voir hors de sa portée |
| **Nœud** (identité d'un poste inscrit) | Attribué par le point à `POST /v1/register` (`newId()`, `authority.ts:300-330`) | Vérifié à `push` (le nœud doit être attribué **au compte du jeton**, `authority.ts:855`) et `pull` v2 (même contrôle, `authority.ts:897`) ; plafond `MAX_NODES_PER_ACCOUNT = 16` (`authority.ts:72, 296-298`) | Point : liste `nodes` du même `jetons-des-comptes.json` `{node, accountId, registeredAt}`. Poste : coffre `sync/node-<espace>-<copie>` = `{node, since, accountId, tokenSha}` (`service.ts:483-484, 1686`) | Pas une créance « bearer » : **sans jeton de compte valide, le nœud seul ne sert à rien** ; il lie les opérations (auteur, HLC) et la portée servie | Un nœud volé seul ne donne rien (le jeton reste exigé). Son rôle de sécurité : borner l'attribution des opérations et ancrer la portée servie — il ne transforme pas le jeton en créance liée à l'appareil |
| **Jeton « une seule fois » d'accord d'envoi** (`recordings.redeemSendConsent`) | Méthode `recordings.transcribe` (domaine réunions, hors sync) | Portée projet, à usage unique (`catalog.ts:486-491`) | Espace | Usage unique | Hors sujet ici — cité pour montrer que le motif « jeton à usage unique » existe ailleurs dans le produit ; **les jetons de compte ne sont PAS à usage unique** (même jeton réutilisé pour join, register, push, pull…) |

## 2. Lecture du risque

- Un jeton de compte dérobé (journal, presse-papiers — la copie n'est effacée que dans des cas précis,
  guide §13 ; sauvegarde du coffre ; poste perdu avec coffre lisible) reste **valide sans borne de temps**
  jusqu'à : révocation par l'administrateur (bootstrap), réémission d'un jeton pour ce compte, ou
  désactivation du compte. La détection du vol repose donc entièrement sur un acte humain.
- La fenêtre d'exposition est **infinie par construction** : sévérité réelle selon ce que le compte peut
  lire/écrire au point et la joignabilité du point (boucle locale seule vs réseau).
- Mitigations **déjà en place** : révocation **immédiate** (fichier relu à chaque requête) ; un seul jeton
  actif par compte ; état `active` du compte revérifié à chaque requête ; empreinte seule côté point ;
  `randomBytes(32)` (256 bits, non devinable) ; borne anti-essais par IP (5/60 s, `server.ts:255-276`) ;
  jeton lié à l'origine du point côté poste.
- **Non-mitigations** : rien ne lie le jeton à l'appareil ; rien ne le fait expirer ; rien ne limite la
  durée pendant laquelle un voleur peut inscrire des nœuds et aspirer la portée du compte.
- Le jeton d'amorçage a le même défaut en pire (il administre tous les comptes), mais sa rotation exige
  déjà l'arrêt du point (SEC-F-7, documenté) : son modèle « secret d'exploitation à rotation manuelle » est
  assumé. L'expiration automatique n'y est pas applicable en l'état (la valeur est figée au démarrage).

## 3. Options

### Option A — Statu quo documenté (durée de vie explicite, runbook de révocation)

- **Contenu** : documenter « le jeton vaut jusqu'à révocation ou remplacement ; un vol suspecté →
  réémission immédiate (révoque l'ancien) ou `revoke` » dans `docs/exploitation/POINT_SYNCHRONISATION.md`
  et le guide §13 ; éventuellement une recommandation d'hygiène (rotation périodique manuelle).
- **Compatibilité** : totale, aucun code.
- **Migration** : aucune.
- **Effort** : **S**.
- **UX** : inchangée ; l'administrateur porte toute la charge de réponse au vol.
- **Ce qui reste** : fenêtre d'exploitation illimitée d'un jeton dérobé.

### Option B — `expiresAt` + rotation roulante

- **Contenu** : ajouter `expiresAt` aux jetons émis (`authority.ts` : `TokenEntry` + `issueToken` +
  `accountOfToken` traite expiré comme révoqué) ; mécanisme de renouvellement **avant** échéance.
  Deux sous-variantes de renouvellement :
  - **B1 — rotation par l'administrateur** (bootstrap) : pas de nouvelle route ; l'écran « Mise en place de
    l'équipe » réémet périodiquement. Simple mais manuel — coût d'exploitation récurrent, oubli = compte
    coupé.
  - **B2 — auto-rotation par le poste** : nouvelle route `POST /v1/tokens/rotate` (who `'account'`) qui
    révoque le jeton présenté et en émet un nouveau pour le même compte ; le poste la joue au cycle de
    synchronisation quand l'échéance approche. C'est la rotation roulante proprement dite.
- **Compatibilité** :
  - **Format de fichier** : `TokenEntry.expiresAt` optionnel est additif — un point **ancien** lit le
    fichier et ignore le champ (parse JSON tolérant) → il continue d'accepter un jeton expiré. L'expiration
    n'est donc effective que sur point **à jour** ; un point ancien dégrade silencieusement (à documenter —
    les jetons ne « cassent » rien chez l'ancien, ils ne protègent simplement pas).
  - **Ancien fichier lu par un point nouveau** : entrées sans `expiresAt`. Politiques possibles :
    (a) absent = n'expire jamais (grand-père, compatible total) ; (b) absent = `issuedAt + TTL` (politique
    calculée **sans changement de format** — `issuedAt` existe déjà : variante « B0 » minimale où
    `accountOfToken` compare `issuedAt + TTL` à l'horloge, aucun champ ajouté, mais qui peut faire expirer
    d'un coup des jetons anciens au déploiement — exige période de grâce ou règle de grand-père).
  - **Poste ancien contre point nouveau** : le poste ne sait rien de l'expiration ; à l'échéance il reçoit
    le 403 `token_refused` existant → chemin UX déjà prévu (« ressaisissez le jeton », `tokenFor`). Avec
    B2 seul un poste **nouveau** sait auto-rotater ; un poste ancien fonctionne jusqu'à échéance puis
    demande une resaisie — **pas de casse**, dégradation douce.
  - **Poste nouveau contre point ancien** : `POST /v1/tokens/rotate` → 404 → repli statu quo (le poste
    abandonne l'auto-rotation pour ce point, à tracer). Jamais de blocage.
- **Migration** : aucune si `expiresAt` optionnel + grand-père ; si politique d'expiration forcée, un
  mécanisme de renouvellement en douceur (grâce) est nécessaire pour ne pas couper l'équipe au déploiement.
- **Effort** : B0/B1 = **S-M** (un contrôle temps dans `accountOfToken` + politique + doc/tests) ;
  B2 = **M** (route point, schéma contrat `core/sync`, déclencheur poste au cycle, gestion des décalages
  d'horloge poste/point — `clock_offset_ms` existe déjà, tests).
- **UX** : B1 ajoute une corvée périodique d'administrateur ; B2 est quasi invisible (renouvellement
  silencieux au cycle) sauf panne prolongée du point dépassant l'échéance → ressaisie.
- **Ce qui est arrêté** : la fenêtre d'exploitation d'un jeton volé devient bornée par le TTL restant
  (et la rotation roulante borne aussi la valeur d'un **ancien** jeton — si le voleur et le légitime
  coexistent, la course de rotation révèle/évince l'un des deux : signal de compromission exploitable).
- **Ce qui reste** : un vol exploité *pendant* la fenêtre TTL n'est pas empêché ; la détection reste
  humaine sauf à ajouter de la télémétrie (hors sujet).

### Option C — Liste de refus (deny-list)

- **Contenu** : liste explicite des empreintes refusées consultée par `accountOfToken`.
- **Lecture honnête** : `revokedAt` dans `jetons-des-comptes.json` joue **déjà** ce rôle — fichier relu à
  chaque requête, révocation immédiate. Une deny-list séparée n'ajouterait de valeur que pour :
  - révoquer un **jeton dont l'enregistrement est perdu/inaccessible** (fichier corrompu, jetons émis par
    un ancien dossier de point) ;
  - une **mise à mort globale** (epoch/generation du point : « refuser tout jeton émis avant T ») —
    réponse en un geste à un vol du dossier du point ou du bootstrap.
- **Compatibilité** : additive (nouveau champ/liste, ignorée par anciens points). Une mise à mort globale
  coupe tous les postes d'un coup : puissante mais brutale (ré-inscription + réémission pour toute
  l'équipe).
- **Migration** : aucune.
- **Effort** : deny-list simple = **S** (mais quasiment sans gain au-delà de `revokedAt`) ; epoch
  d'annulation = **M** (champ dans le fichier, contrôle à la validation, route ou `point-admin` pour poser
  l'epoch, doc de réponse à incident).
- **UX** : invisible au quotidien ; la mise à mort globale impose une remise de jetons à toute l'équipe.
- **Ce qui est arrêté** : scénarios de compromission en masse mieux couverts ; n'ajoute rien contre « un
  jeton volé utilisé tant qu'il est valide ».

## 4. Interactions

- **`reinscription-poste`** : `register` exige un jeton valide ; un jeton expiré ou refusé suit le chemin
  de refus existant — la réinscription n'est ni aidée ni cassée par l'expiration ; la réémission d'un
  jeton (B) déclenche côté poste la suspension `token_holder_unconfirmed` déjà prévue puis la
  reconfirmation (`confirmHolder`), sans nouveau nœud (MC32-K-3). Avec B2 (rotate automatique), le poste
  devra écrire le nouveau `tokenSha` dans le secret du nœud — le mécanisme `confirmHolder`/`setToken`
  couvre déjà ce cas : à prévoir dans la conception, pas un risque nouveau.
- **Jetons à usage unique** : les jetons de compte sont **multi-usages par conception** (join, register,
  push/pull continu). Passer à des jetons à usage unique exigerait un canal de distribution à chaque
  échange — hors de portée réaliste. Le motif existe ailleurs (`recordings.redeemSendConsent`) pour un
  usage distinct ; ne pas le transposer ici.
- **Jeton d'amorçage (admin)** : reste à rotation manuelle point arrêté (SEC-F-7) — sa compromission
  permet d'émettre un jeton de compte **valide** : l'expiration des jetons de compte borne *aussi* la
  durée de l'accès fabriqué via un bootstrap volé (sauf si le voleur réémet en continu — bootstrap =
  compromission de l'administration, toujours pire). Option C (epoch) est la seule qui révoque en masse
  après un vol du dossier du point.
- **Postes multiples par compte** : le même jeton sert à inscrire plusieurs postes (jusqu'à 16) — la
  rotation renouvelle **le** jeton du compte : tous les postes légitimes doivent recevoir le nouveau jeton
  (B1 : redistribution manuelle à chaque rotation ! B2 : chaque poste auto-rotate son propre jeton — mais
  « un seul actif par compte » signifie qu'un poste qui rotate **coupe les autres postes** du même compte.
  Conséquence de conception majeure : B2 exige soit des jetons **par nœud** (liant jeton↔poste, changement
  de modèle : N jetons actifs par compte), soit l'acceptation qu'un seul poste « pilote » la rotation.
  C'est le point d'architecture le plus déterminant de l'Option B — à trancher explicitement.)
- **Comptes invités** : leur portée est étroite ; l'expiration s'y applique pareil — un TTL unique suffit.
- **Horloges** : la comparaison `expiresAt` se fait à l'horloge du **point** (autorité) — dérive de
  l'horloge poste sans effet ; `clock_offset_ms` déjà mesuré pour l'affichage.

## 5. Arbres de décision

### 5.1 Choisir le niveau de contrainte

```
Un jeton de compte volé doit-il expirer de lui-même ?
│
├─ Non — la révocation manuelle suffit (petite équipe, point joignable rarement exposé,
│   runbook accepté)
│    → Option A.
│
├─ Oui — fenêtre bornée exigée
│    │
│    ├─ Acceptez-vous une rotation manuelle périodique (administrateur réémet) ?
│    │    ├─ Oui → B1 : expiresAt + réémission planifiée (pas de nouvelle route).
│    │    └─ Non → B2 : expiresAt + auto-rotation — et trancher le point « jetons par
│    │              nœud vs jeton unique par compte » (§4) : 
│    │              • N postes par compte tolèrent la coupure croisée → garder jeton unique,
│    │                un poste désigné rotate (fragile);
│    │              • sinon → jetons par nœud (modèle plus juste, coût M+).
│    │
├─ Vol du dossier du point / du bootstrap dans les menaces ?
│    └─ Oui → ajouter Option C-epoch (annulation globale) quelle que soit l'option retenue.
│
└─ Le point doit-il rester compatible avec d'anciens postes pendant la transition ?
     → Oui, partout : expiresAt additif + grand-père (rien ne casse, protection progressive).
```

### 5.2 Effet d'un parc mixte (résumé)

| Poste / Point | Ancien point | Nouveau point (expiresAt) |
|---|---|---|
| Ancien poste | Statu quo | Jeton expiré → 403 → resaisie manuelle (chemin UX existant, pas de casse) |
| Nouveau poste (B2) | Route `rotate` absente → repli statu quo, tracé | Auto-rotation transparente |

## 6. Recommandation technique (la décision reste au propriétaire)

1. **Option B avec `expiresAt` additif + grand-père** est la direction technique la plus saine : borne la
   fenêtre d'un vol sans casser ni le format de fichier ni le parc existant (ancien point = simplement
   pas d'expiration, dégradation documentée).
2. Pour le renouvellement, **B2 (route `rotate`) est supérieur à B1** dès qu'un compte a plusieurs postes —
   mais il impose de décider **jeton par nœud vs jeton unique par compte** (§4). Recommandation :
   - si la majorité des comptes a un seul poste inscrit : B2 avec jeton unique suffit (rotation pilotée
     par le poste, autres postes rares → resaisie documentée) — effort M ;
   - si le multi-poste par compte est courant : jetons par nœud (N jetons actifs par compte, révocation
     ciblée par poste — bonus de sécurité : révoquer un poste perdu sans couper les autres) — effort M-L
     mais modèle plus juste.
3. **Option A** est défendable si l'équipe accepte « jeton = mot de passe d'accès au point » avec runbook
   ; elle devrait alors au moins écrire la procédure de révocation d'urgence dans
   `POINT_SYNCHRONISATION.md` (aujourd'hui absente — SEC-F-7 note déjà le manque de procédure bootstrap).
4. **Option C** n'apporte presque rien au-delà de `revokedAt` **sauf** la variante epoch d'annulation
   globale, utile seulement si « vol du dossier du point » entre dans le modèle de menaces — à décider à
   part, compatible avec A ou B.
5. Ne pas toucher au jeton d'amorçage dans ce chantier : sa rotation à l'arrêt est documentée et son
   périmètre diffère (secret d'exploitation, pas créance réseau persistante par compte).

## 7. Vérification associée

- Lecture seule du code (chemins cités dans le document) ; aucun test produit exécuté — changement
  documentaire uniquement.
- Les faits de §1 ont été vérifiés à HEAD `3c0a819d` (branche `devin/sec-decisions`).

## 8. Statut — décision adoptée et implémentée (CH-97, branche `devin/sec-b16`)

Le propriétaire a acté : **« mono-poste par compte » — un jeton par compte suffit ; implémenter `expiresAt` +
rotation** (option B2 avec jeton unique par compte, recommandation §6 point 2 premier cas).

Implémentation (vérifiée, tests `tests/integration/sync-jetons-b16.test.ts`, 14 essais) :

- **émission** : `expiresAt = issuedAt + POS_SYNC_TOKEN_TTL_DAYS` (90 jours par défaut, 1–3650 réglable),
  fichier des jetons en format `v: 2` (migration idempotente posée à l'ouverture) ;
- **grand-père** : les jetons émis avant cette version, sans `expiresAt`, restent valables jusqu'à révocation,
  remplacement ou rotation — la rotation leur donne une échéance ; le point les annonce `x-pos-token-expires:
  never` au tirage et à l'inscription ;
- **rotation** : `POST /v1/tokens/rotate` par le titulaire du jeton — nouveau jeton à échéance, l'ancien refuse
  au-delà d'une grâce bornée de 30 s (`TOKEN_ROTATE_GRACE_MS`) ; une révocation décidée tue immédiatement,
  grâce comprise ; un seul jeton actif par compte reste la règle ;
- **échéance** : refus passé `expiresAt + 2 min` (`TOKEN_CLOCK_TOLERANCE_MS`, tolérance bornée poste ↔ point),
  motif normalisé `token_expired` (corps et en-tête `x-pos-reason`), message de ré-authentification au poste ;
- **poste** : émission et échéance apprises en en-têtes (`x-pos-token-issued`, `x-pos-token-expires`) et gardées
  dans `sync_state` ; renouvellement seul dans le dernier quart de la durée de vie (ou sous la marge d'horloge) ;
  nouveau jeton lié à la même origine dans le coffre, empreinte du nœud réécrite — le titulaire confirmé ne
  change pas ; point sans la route (`404`) : une seule tentative, synchronisation inchangée ; jeton expiré :
  erreur normalisée « demandez un nouveau jeton », jamais de boucle ;
- **jeton d'amorçage : inchangé** (point 5 de la recommandation) — pas d'échéance, rotation manuelle à l'arrêt.

Documentation exploitant : `docs/exploitation/POINT_SYNCHRONISATION.md` (variable `POS_SYNC_TOKEN_TTL_DAYS`,
§2 et §9). Registre : ligne SEC-B-16 de `REGISTRE_CONSTATS.md` passée « corrigé ».
