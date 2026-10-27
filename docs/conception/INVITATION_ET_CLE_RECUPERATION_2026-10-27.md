# Code d'invitation (O2) et clé de récupération (O5) — conception

- **Chantier** : CONC-UC36-ADD. **Nature** : conception seule ; aucun code, aucun essai modifié ni lancé, aucune commande de test exécutée.
- **Base lue** : branche `claude/conc-uc36-add` créée sur la tête réelle `dd53e9dbb72b4ae386e6bbed89555d85bda980e6` (« Fusion T5 (jalon J1), décision D-52, fiches UC36-C1, CONC-UC36-ADD et CONC-WIN-PLAN, registre »). La conception précédente citait `3524984e` : la tête a avancé, ses constats sur `access/**` ont été **relus ici** et non repris de mémoire.
- **Décision de départ (confirmée)** : D-52 — O2 « code d'invitation à usage unique », O5 « clé de récupération remise à l'administrateur », O1 « redemander le code à chaque lancement ».
- **Légende** : **[lu]** constaté dans le code ou la doc à la tête ci-dessus · **[déduit]** conséquence d'une lecture, non essayée · **[proposé]** ma proposition · **[ouvert]** fait ou décision qui manque.
- **Sources lues** : `CLAUDE.md`, fiche `CONC-UC36-ADD`, `CODE_PAR_DEFAUT_EQUIPE_2026-10-27.md` (en entier), `DECISIONS.md` D-50/D-52, `UC36-C1-NOYAU.md`, `src/backend/modules/access/{service (passages cités),pin,index,migrations}.ts`, `src/backend/app/secrets.ts` (en-tête et interface), `src/backend/modules/sync/station.ts` (`restoreWithoutStationData`, `removeStationData`), `src/backend/modules/sync/service.ts` (`issueAccountToken`), `src/core/contracts/api/{access,sync}.ts` (passages), `src/core/contracts/capture.ts` (`SECRET_PARAM`), `src/core/access/catalog.ts` (lignes `access.*`), `src/backend/sync-server/authority.ts` (l. 2499-2507), `docs/securite/SEC-D_SQLITE_SAUVEGARDES.md` (extraits), `docs/guide/13-comptes-equipe.md` (code oublié). **Non relus en entier** : `vault.ts` (1073 lignes), `COLLABORATION.md`, `SEC-C_SECRETS.md`, `authority.ts`, `backup/index.ts`.

---

## 0. Résumé

| Sujet | Proposition | Coût [H] |
|---|---|---|
| **Invitation (C5)** | Code de 12 caractères (alphabet lisible de 31 signes, ≈ 59 bits), valable 72 h par défaut, **propre au poste** (jamais répliqué), empreinte scrypt **dans le coffre** + repère non secret dans les réglages du poste. Il sert à **revendiquer** un compte sans code : la personne y pose elle-même son code. Remplace « le premier arrivé » et la réinitialisation « l'administrateur choisit votre code ». | 2–3 $ |
| **Clé de récupération (C6)** | Clé aléatoire de 25 caractères (≈ 119 bits), affichée **une seule fois**, saisie de contrôle, **empreinte dans les réglages du poste (base), pas dans le coffre** (sinon un coffre perdu emporterait aussi la clé). Elle ne sert qu'à **reprendre un compte administrateur actif** de ce poste ; **à usage unique** (une nouvelle clé est émise à l'usage) ; tracée au Journal. | 3–4 $ |
| **Reverrouillage (C4)** | Séparer « compte mémorisé » et « compte déverrouillé pour cette session ». Le coût réel est dans les tâches de fond du lancement et les relances d'e2e, plus que dans l'écran. | 2–3 $ (D-52) à **3–4 $** |
| **Ordre** | C1 → C2 → C3 → **C5 → C6 → C4**. Un seul responsable des contrats à la fois (C5 et C6 partagent `access.ts`, `catalog.ts`, `service.ts`, `MembersPage.tsx` : **jamais en parallèle**). | total 7–10 $ |

**Trois constats nouveaux issus de la lecture du code** (importants, à ne pas perdre) :

1. **[lu]** `SECRET_PARAM = /^(secret|token|password|passphrase|apiKey)$|(Secret|Token|Password|Passphrase)$/` (`capture.ts:95`). Un paramètre nommé `recoveryKey` ou `invitationCode` **ne correspond pas** : il serait capté et écrit au Journal. Les paramètres neufs doivent se nommer `recoverySecret`, `invitationSecret`, `secret` (suffixe `Secret`). Un essai du catalogue doit le verrouiller (§4, C5/C6).
2. **[lu]** Aujourd'hui la réinitialisation d'un code oublié par un administrateur (`setAccountCode` par `callerCanManageAccounts`) **laisse l'administrateur choisir le code** de la personne : il le **connaît**. Avec l'invitation, la réinitialisation devient « l'administrateur émet une invitation, la personne choisit son code » : l'administrateur ne connaît plus jamais le code d'un autre (§2.6).
3. **[lu]** Le code et sa temporisation sont **propres au poste** (coffre du poste ; `pinFailures` en mémoire). Le jeton du compte au point est **un seul par compte** (« mono-poste par compte », `sync.ts` en-tête, CH-97). Un compte est donc, en pratique, utilisé depuis un poste ; l'invitation à usage unique propre au poste est cohérente avec cela et supprime toute la course entre deux postes (§2.3).

---

## 1. État réel utile à ces deux mécanismes

- **[lu]** Codes : empreinte scrypt (N = 2^15, sel 16 o) dans le coffre du poste, clé `access/pin.<id du compte>` ; repère non secret `pin_required.<id>` dans `access_station_settings` (table propre au poste, déclarée `stationTables`, `index.ts:100`) pour qu'un coffre vide ne libère pas le compte. Enregistrement illisible → `VALIDATION`, jamais « pas de code » (`pin.ts`). Les fonctions `makePinVerifier` / `verifyPin` valent pour **toute** chaîne : réutilisables sans nouvelle dépendance (recopiées volontairement dans le module à cause de `lint:boundaries`).
- **[lu]** Premier code libre : `setAccountCode` ne demande une preuve que `if (previous)` ; changement ou réinitialisation par un compte qui détient « Modifier ou désactiver un compte » (`callerCanManageAccounts`), tracé `access.account_code_set`. `clearAccountCode` : même chemin. **L'administrateur qui réinitialise fournit le nouveau code** (`p.secret`).
- **[lu]** `createAccount(name, note)` n'écrit que la ligne répliquée `access_accounts` ; le compte « naît sans code » et peut être choisi par tout appelant tant qu'aucune politique n'est active (`selectAccount` est `always`).
- **[lu]** Le coffre (`SecretStore`) : `set/get/delete/keys`, clés `<module>/<nom>` (`[A-Za-z0-9._:@-]{1,200}`), « jamais dans un espace de travail, une sauvegarde, un export ». Coffre verrouillé → `vaultLockedError` (invite de déverrouillage) ; sans coffre utilisable → écriture refusée explicitement, repli en clair seulement sous acceptation de risque tracée (CH-87). Un module n'atteint que ses clés `access/…`.
- **[lu]** Sauvegarde/restauration : `restoreWithoutStationData` restaure l'archive puis **supprime le contenu des tables `stationTables`** (dont `access_local_choices`, `access_station_settings`) : un poste qui rejoint arrive sans choix, sans repère de code, sans politique. **[déduit]** (non essayé) qu'une restauration ordinaire (`backup.restore` seul) **conserve** ces tables : repères `pin_required.*` restaurés, mais coffre vide → comptes verrouillés (`pinMissingError`) sans issue interne si aucun administrateur ne peut réinitialiser.
- **[lu]** `pinMissingError` renvoie vers « un autre compte autorisé à gérer les comptes » : si tous les administrateurs sont dans ce cas, **aucune issue interne** (c'est le trou que O5 comble).
- **[lu]** Le guide (`13-comptes-equipe.md:69`) écrit « il n'y a **pas de porte dérobée** » ; `LIMIT_NOTICE` ne parle pas de récupération.
- **[lu]** Point : `sync.issueAccountToken` rend le jeton **une seule fois**, émis par le premier administrateur avec le jeton d'amorçage ; `sync.join` enregistre le jeton ; le titulaire est confirmé par le point (`tokenAccountId`). Précédent pour « secret rendu une seule fois ».
- **[lu]** `authority.ts:2507` : le serveur du point appelle `access.selectAccount` sans code. Ce chemin interne reste hors des exigences (C1 §2.6).

---

## 2. Code d'invitation à usage unique (O2)

### 2.1 À quoi il sert — **[proposé]**

Prouver, à un poste donné, que la personne qui choisit un compte **sans code** est bien celle à qui l'administrateur l'a destiné, **avant** qu'elle pose son code. Il ferme le contournement n° 2 de la conception précédente (« premier arrivé »). Il ne remplace ni le code du compte ni le jeton du point.

Un compte **sans code** n'est choisissable que par :
1. l'**invitation** (ce chapitre) ;
2. le **jeton du compte** déjà confirmé à l'inscription du poste (§2.4) ;
3. la **dérogation** du poste (C1, O4) ;
4. le chemin interne du point.

Le compte **déjà choisi** sur le poste au rattrapage (C1 §2.3) pose son code librement, comme prévu en C1 : il est déjà « en séance » sur ce poste.

### 2.2 Forme — **[proposé]**

- **12 caractères, affichés en trois groupes de quatre** : `K7MQ-4XWD-9TNP`. Alphabet de **31 signes** sans `0 O 1 I L` : `23456789ABCDEFGHJKMNPQRSTUVWXYZ`. Entropie ≈ 59,5 bits (31^12). Suffisant ici parce que (a) la valeur est vérifiée **sur le poste** avec compteur d'échecs, (b) la fenêtre est courte, (c) le seul attaquant visé est « un collègue devant l'écran » (§2.7).
- **Génération** par tirage cryptographique du système (`randomBytes`) avec **rejet** pour éviter le biais de modulo (31 ne divise pas 256).
- **Saisie tolérante** : majuscules/minuscules et séparateurs (espace, tiret) ignorés ; aucun autre caractère « corrigé » en silence. Normalisation **avant** toute empreinte.
- **Durée de validité** : **72 heures par défaut**, au choix de l'administrateur parmi 24 h / 72 h / 7 jours / 30 jours (maximum). Horloge du poste (`this.s.now()`). **[ouvert]** : valeur par défaut (72 h recommandée : « le temps d'un week-end », assez court pour limiter une invitation oubliée dans un courriel).
- **Un seul actif par compte** : en émettre un nouveau invalide l'ancien.
- **Compteur d'échecs** : **5 échecs consécutifs rendent l'invitation caduque** (état `locked`), compteur **persistant** (dans le repère, §2.3) donc insensible au redémarrage — à la différence de `pinFailures` en mémoire (relevé sur le contournement n° 4 de la conception précédente). Réémission nécessaire ensuite.

### 2.3 Stockage et portée — **[proposé]**

- **Empreinte salée dans le coffre** : clé `access/invite.<id du compte>` = `makePinVerifier(code normalisé)` (scrypt, sel neuf). Le code n'est **jamais** écrit en clair : ni base, ni Journal, ni réponse conservée. Il n'est affiché qu'à l'émission (§2.5).
- **Repère non secret, propre au poste** : `access_station_settings`, clé `invite.<id du compte>` = JSON `{ issuedAt, expiresAt, issuedBy, state: 'pending'|'consumed'|'locked'|'revoked', failures }`. Aucune migration de schéma (clé texte, comme `pin_required.*` et `code_waiver`). Il permet d'afficher « invitation en attente jusqu'au … » sans lire le coffre et de **ne jamais libérer** un compte quand le coffre est remplacé (même logique que `pin_required`).
- **Propre au poste, jamais répliqué** (réponse à la question de la fiche). Raisons : (a) le code lui-même est propre au poste ; (b) une invitation répliquée imposerait un arbitre d'unicité entre postes — impossible hors ligne, sans point ; (c) le titulaire d'un jeton du point n'en a pas besoin (§2.4). **Conséquence acceptée** : l'invitation ne peut être consommée que **sur le poste où elle a été émise**. Pour un autre poste : jeton du point, ou nouvelle invitation émise **à ce poste**.
- **Coffre absent ou verrouillé à l'émission** : coffre verrouillé → invite de déverrouillage puis reprise (comportement existant). Sans coffre utilisable : l'émission est refusée avec un texte clair (« Ce poste ne peut pas garder de code : choisissez un coffre dans Paramètres › Coffre ») ; un poste en dérogation (O4) n'en a pas besoin.
- **Restauration d'une sauvegarde** : le repère (réglages du poste) revient, l'empreinte (coffre) **non** — jamais dans une sauvegarde. **[déduit]** L'invitation devient inutilisable (« illisible ») → réémission. C'est le comportement voulu : une archive ne ressuscite jamais une invitation.
- **Rejoindre une équipe** : les réglages du poste sont supprimés par `restoreWithoutStationData` → aucune invitation ne traverse la jonction. Voulu.

### 2.4 Relation avec le jeton du compte de « Rejoindre une équipe » — **[proposé]**

**Deux mécanismes, pas un.** Ils n'ont pas le même rôle :

| | Jeton du compte (point) | Invitation (poste) |
|---|---|---|
| Rôle | Autoriser les opérations d'un compte **auprès du point** | Autoriser la **première prise** d'un compte **sur ce poste** |
| Longueur | ≥ 24 caractères, collé, validité 90 jours | 12 caractères, tapé à la main, 72 h |
| Vérificateur | Au point (fichier hors de l'espace) | Au poste (coffre) |
| Existe sans point | Non | **Oui** |
| Émis par | Premier administrateur (jeton d'amorçage) | Compte qui peut gérer les comptes, sur ce poste |

Les fusionner forcerait soit un point pour tout, soit un jeton tapable à la main. **Pont proposé** : quand `sync.join` ou `sync.register` aboutit et que le point **confirme le titulaire** (`tokenAccountId`), le premier choix de ce compte sur ce poste est autorisé **sans invitation** (la jonction vaut preuve) et propose directement de poser le code (étape finale de `JoinWizard` déjà prévue en C2). **[ouvert]** : le contrôle exact (« titulaire confirmé = ce compte ») est à lire dans `sync/service.ts` avant C5 ; si le titulaire n'est pas lisible depuis `access`, l'invitation s'applique aussi après une jonction (dégradé sans danger : un administrateur en émet une).

### 2.5 Ce que voient l'administrateur et la personne — **[proposé]**

**Administrateur** (Membres et rôles › Comptes). À la création d'un compte en équipe, une case cochée par défaut : **« Remettre une invitation pour ce poste »**. Ligne du compte : « Sans code — invitation en attente jusqu'au 30/10 à 14:10 » / « Sans code — invitation expirée » / « Code défini ». Action **« Inviter… »** (aussi pour la réémission).

Dialogue d'émission (rôle `dialog`, focus initial sur « Fermer sans copier » ; l'invitation est une valeur de fait, jamais dans un champ modifiable) :
- Titre : **« Invitation pour Marie Dupont »**
- Code en grand, groupes lisibles, police à chasse fixe, bouton « Copier », bouton « Imprimer… ».
- Texte : **« Remettez ce code à Marie Dupont en main propre ou par un canal que vous maîtrisez. Il sert une seule fois, sur cet ordinateur, jusqu’au 30/10 à 14:10. Il ne s’affichera plus : si vous le perdez, émettez-en un autre. Vous ne connaîtrez jamais le code personnel de Marie Dupont : elle le choisira elle-même. »**
- Case obligatoire pour fermer : **« J’ai remis le code »** (sinon « Annuler l’invitation »).

**Personne invitée** (premier choix du compte sur ce poste). Au lieu de l'ancien message d'invitation à poser un code :
- Titre : **« Prendre le compte Marie Dupont »**
- Champs : **« Code d’invitation »** ; **« Choisissez votre code »** ; **« Confirmez votre code »** (6 caractères au moins recommandés ; le plancher du contrat reste 4 — **[ouvert]**, décision de longueur à part).
- Aide : **« Ce code d’invitation vous a été remis par un administrateur. Il ne sert qu’une fois. Une fois votre code choisi, vous seul pourrez ouvrir ce compte sur cet ordinateur. »**
- Erreurs (`role="alert"`, en français clair, sans `setup-required`) : « Ce code d’invitation n’est pas valable. Il reste N essais. » / « Cette invitation est expirée. Demandez-en une nouvelle à un administrateur. » / « Cette invitation est annulée après trop d’essais. Demandez-en une nouvelle. »

### 2.6 Consommation unique, course, rejeu — **[proposé]**

Nouvelle méthode `access.claimAccount { accountId, invitationSecret, secret }` (posée, tracée, **jamais captée**). Dans **une seule** transaction `this.write(...)` (même mécanisme que `selectAccount` / `setAccountCode`) :

1. compte actif, sans code, sans dérogation qui rende l'invitation inutile ; lire le repère `invite.<id>` : état `pending`, non expiré ;
2. `pinGate`-équivalent : si `failures >= 5` → refuser (état `locked`) ;
3. lire l'empreinte au coffre (`access/invite.<id>`) — absente/illisible → erreur claire, **jamais** « pas d'invitation = libre » ;
4. `verifyPin(normalisé, empreinte)` ; faux → `failures + 1` écrit **avant** de répondre, trace de refus `access.denied` (sans le code), délai ; vrai → suite ;
5. poser le code (`makePinVerifier(secret)` → `access/pin.<id>`, `pin_required.<id>`), marquer le repère `consumed`, **supprimer** l'empreinte du coffre, choisir le compte (`access_local_choices`), `access.account_claimed` au Journal ;
6. l'ordre « coffre d'abord, trace ensuite » de `setAccountCode` est conservé (« une trace sans code posé serait un mensonge »). **[ouvert]** : entre l'écriture du coffre et la transaction, un arrêt laisse un code posé et une invitation encore `pending` : au lancement suivant, `pin_required` existe et l'invitation devient sans objet (le compte a un code) → à tester explicitement en C5.

**Course** : un seul processus applicatif par poste et une seule transaction ; deux `claimAccount` simultanés (deux fenêtres) sont sérialisés par le verrou de base, le second voit `consumed`. **Entre deux postes** : sans objet, l'invitation n'existe qu'à un poste (§2.3). **Rejeu** : l'empreinte est supprimée et le repère est `consumed` ; la même valeur ne peut plus rien. **Expiration** : lue à chaque essai, jamais « nettoyée » en silence : un repère `pending` expiré affiche « expirée ».

**Réémission tracée** (`access.issueInvitation`) : exige « Modifier ou désactiver un compte » **et** la preuve du code de l'administrateur qui émet (comme le retrait de l'exigence, C1 §2.4) ; remplace l'invitation, écrit `access.invitation_issued` (qui, pour quel compte, échéance, « réémission » si une précédente existait), **jamais le code**. `access.revokeInvitation` : même droit. Une invitation consommée ne se réémet pas pour un compte qui a déjà un code : il faut d'abord **retirer** son code (`clearAccountCode`, tracé), ce qui le ramène à « sans code ».

**Changement de la réinitialisation** (constat 2) : `setAccountCode` par un gestionnaire **ne fixe plus le code d'un autre compte**. La réinitialisation = `clearAccountCode` (existant) + invitation. Le chemin `setAccountCode` par gestionnaire reste pour **son propre** compte. **Compatibilité [ouvert]** : des essais existants (`access-pin`, e2e `access-code`) exercent « Réinitialiser sans le code actuel » avec un code choisi par l'administrateur ; à décider avec le propriétaire (§5, D-A) — recommandation : le supprimer, car c'est la seule voie où un administrateur connaît le code d'un autre.

### 2.7 Compte créé hors ligne ; invitation perdue ou expirée — **[proposé]**

- **Hors ligne** : `createAccount` est local puis répliqué plus tard ; l'invitation est émise **sur le poste où l'administrateur travaille**. Marie invitée sur ce poste : la prise se fait là. Marie sur un autre poste : jeton du point (après réplication) ou invitation émise à ce poste-là. Message clair : « Cette invitation ne vaut que sur l’ordinateur où elle a été créée. »
- **Perdue / expirée / caduque** : l'administrateur ré-émet (une ligne de Journal « réémission »). Aucun contournement par le support.
- **Compte créé avant la mise à jour** (rattrapage C1) : comptes sans code existants → la ligne affiche « Sans code — inviter », rien n'est fait en silence.

### 2.8 Effet sur la réplication — **[déduit]**

Aucun : repère et empreinte sont propres au poste (réglages du poste + coffre). Seuls les événements du Journal (`access.invitation_issued`, `access.account_claimed`, …) sont répliqués, avec `entityKind: 'access_account'` (déjà utilisé) pour ne pas être retirés comme données du poste par `removeStationData` (qui retire des genres d'historique **déclarés** propres au poste ; **[déduit]** que `access_account` n'en fait pas partie, `stationDataOf` non relu : à confirmer en revue C5). Les méthodes sont à déclarer **non captées** (comme `access.setAccountCode`, `index.ts:95`) ; `capture-declarations` et `recovery-fields-inventory` à rejouer.

---

## 3. Clé de récupération (O5)

### 3.1 Ce qu'elle protège exactement — **[proposé]**

Une seule chose : **reprendre un compte administrateur de ce poste quand plus aucun administrateur n'en connaît le code** (oubli de tous ; coffre remplacé ou vidé ; sauvegarde restaurée sur un poste neuf, §1 **[déduit]**). Elle ne donne pas accès aux fichiers (limite inchangée), ne dépasse pas le poste et ne concerne **que des comptes actifs qui détiennent « toutes les capacités »** sur tout l'espace (même définition que `holdsAll` de `assertManageable`) : ce n'est pas un passe-partout pour un compte ordinaire (l'administrateur repris le réinitialisera par invitation).

**Portée : par poste.** Choix de ce document **[proposé]** : l'empreinte vit dans une clé de `access_station_settings`, donc **n'est pas répliquée** et ne traverse pas `sync.join`. Alternative : une clé par espace répliquée (une seule à ranger, mais chaque copie de l'espace porte l'empreinte et une régénération n'atteint les postes hors ligne qu'à la synchronisation). Voir D-B (§5).

### 3.2 Forme, affichage unique, vérification de saisie — **[proposé]**

- **25 caractères** du même alphabet de 31 signes, affichés en 5 groupes de 5 : `K7MQ4-XWD9T-NPA3R-H2CVB-6S8ZF`. 24 caractères tirés, **1 caractère de contrôle** (somme pondérée modulo 31) en fin : une faute de frappe est reconnue **avant** tout essai et **ne compte pas** comme un échec. Entropie ≈ 119 bits.
- **Génération en deux temps** : `access.generateRecoveryKey` renvoie la clé et la garde **en mémoire seulement**, 10 minutes, pour un seul appel de confirmation ; rien n'est écrit tant que la personne n'a pas confirmé. Fermer le dialogue = abandon (aucune empreinte écrite). La clé n'est ni réaffichable ni relisible par l'API après la confirmation (**affichage unique**).
- **Vérification** : « Saisissez le 2ᵉ et le 4ᵉ groupe de votre copie » (`access.confirmRecoveryKey { confirmSecret }` — nom en `…Secret`, §0 constat 1). Le tirage des groupes est fixé à la génération. Sans cette saisie exacte, pas d'activation. **Copier/coller** reste possible (on ne peut pas l'empêcher) ; c'est un contrôle de rangement, pas de sécurité.
- **Copie** : bouton « Copier » (presse-papiers, effacé automatiquement après 60 s — **[ouvert]** si l'API Electron du presse-papiers est joignable depuis l'interface actuelle) ; « Imprimer… » via la porte d'impression existante (`print-gate.ts`, à lire en C6) ; jamais d'enregistrement automatique dans un fichier de l'application.
- **Paramètres** : `recoverySecret`, `confirmSecret` (suffixe `Secret`) ⇒ jamais captés (`SECRET_PARAM`). La **réponse** de `generateRecoveryKey` contient la clé : à vérifier qu'aucune couche ne conserve les réponses d'API **[ouvert]**, comme pour `sync.issueAccountToken` (précédent à relire).

### 3.3 Stockage côté produit — **[proposé]**

- **Empreinte seulement**, via `makePinVerifier(clé normalisée)` (scrypt), dans **`access_station_settings`, clé `recovery_key`**, JSON `{ record, createdAt, createdBy, confirmedAt }` : **pas dans le coffre**. Raison : la panne que la clé rattrape est précisément un coffre perdu ou remplacé ; une empreinte dans le coffre disparaîtrait avec lui. Une empreinte de 119 bits ne se retrouve pas par calcul, la poser dans la base du poste n'affaiblit rien (qui lit la base peut de toute façon la modifier : `LIMIT_NOTICE`).
- **Sauvegarde** : l'empreinte est dans la sauvegarde ordinaire (tables du poste) — c'est ce qui rend la clé utile pour « poste restauré ». Elle n'est **pas** dans un poste qui rejoint (`removeStationData`) : voulu, ce poste a son jeton.
- La clé elle-même n'est **jamais** stockée par le produit, ni en mémoire après la confirmation.

### 3.4 Utilisation — **[proposé]**

Écran de saisie du code (et de la reprise, C4) : lien **« Je ne connais plus aucun code d’administrateur »** → dialogue « Utiliser la clé de récupération ».

`access.recoverAdministrator { accountId, recoverySecret, secret }` (nouvelle capacité **toujours permise**, comme `selectAccount`, car l'appelant n'a par définition aucun compte utilisable ; durcie par ce qui suit) :

1. compte actif, administrateur complet ; clé présente et confirmée ;
2. **temporisation persistante** : compteur d'échecs dans `access_station_settings` (clé `recovery_failures`), délai 250 ms doublé jusqu'à 15 min, **jamais de blocage définitif** (un blocage définitif donnerait à un passant le moyen d'interdire la récupération) ; contrôle de la somme de contrôle **avant** de compter ;
3. `verifyPin(normalisée, record)` ; échec → trace `access.denied` (compte visé, compteur), sans la valeur ;
4. succès, **dans une transaction** : poser le nouveau code choisi par le porteur pour ce compte (`access/pin.<id>` + `pin_required.<id>`), choisir ce compte sur le poste, **consommer** la clé (supprimer `recovery_key`), émettre immédiatement la **nouvelle** clé (même génération en deux temps ; non confirmée tant que non ressaisie, bandeau « Nouvelle clé à ranger »), `access.recovery_key_used` au Journal (compte visé, poste, heure, « clé remplacée »), sans valeur ;
5. nouveau code **choisi par le porteur** (jamais fixé par le produit), 6 caractères recommandés, double saisie.

**Effet sur les sessions ouvertes** : le compte choisi sur le poste devient l'administrateur repris (écrasement du choix, tracé `access.account_selected` comme d'habitude) ; `pinFailures` de ce compte remis à zéro ; invitations en attente **inchangées**. Autres postes : aucun effet (propre au poste), le Journal répliqué montre l'usage. **[ouvert]** : si une session de compte plus ancienne est déjà ouverte dans la même fenêtre, l'écran se recharge sur le nouveau compte (même effet que `selectAccount` aujourd'hui).

**Usage unique** : une clé vue par quelqu'un d'autre pendant l'incident ne doit pas rester valable ; l'usage est donc une rotation forcée.

### 3.5 Régénération, révocation, génération initiale — **[proposé]**

- **Au passage en équipe** (`EnableTeamDialog`, C2) : après la pose du code de l'administrateur, étape « Clé de récupération » avec le §3.2 ; « Plus tard » est permis mais laisse un bandeau « Aucune clé de récupération pour ce poste » visible pour qui peut gérer les comptes. **Poste en dérogation (O4)** : étape sautée (pas de code à rattraper).
- **Régénération** (`generateRecoveryKey` quand une clé existe) : exige le droit « toutes les capacités » (même définition que ci-dessus) **et** la preuve du code de l'appelant ; remplace l'empreinte à la **confirmation** seulement (une génération abandonnée garde l'ancienne clé valable) ; `access.recovery_key_replaced`.
- **Révocation** (`access.revokeRecoveryKey`) : mêmes conditions ; supprime l'empreinte ; `access.recovery_key_revoked`. Sans clé, on retombe sur l'existant (autre administrateur, rejoindre, restaurer).
- **Administrateur désactivé** : un compte désactivé n'est pas repris (§4.5) ; si le dernier administrateur est désactivé, `assertManageable` l'a déjà refusé.
- **Poste restauré** : la clé reste valable (§3.3) tant que son empreinte est dans la base restaurée.

### 3.6 Menaces et ce que dit l'écran — **[proposé]**

**Qui détient la clé a toute la puissance d'un administrateur de ce poste.** Texte du dialogue d'affichage (titre `h2`) :

- **« Votre clé de récupération »**
- **« Cette clé permet de reprendre un compte administrateur de cet ordinateur si plus personne ne connaît son code. Elle ne s’affiche qu’une seule fois. Quiconque la détient peut agir sous le nom d’un administrateur : rangez-la comme un double de clé, dans un coffre-fort ou un endroit fermé, et non dans le même ordinateur. L’application n’en garde pas de copie : si elle est perdue, vous devrez en créer une autre. Chaque utilisation est inscrite au Journal. Cette protection ne vaut que dans l’application : elle n’empêche pas d’ouvrir directement les fichiers de l’espace. »**
- Case : **« J’ai rangé cette clé hors de l’application »** ; saisie de contrôle (§3.2).

| Menace | Traitée par |
|---|---|
| Vol de la clé imprimée | Rangement hors poste ; usage = rotation + Journal visible + bandeau ; **reste** : le vol silencieux avant usage n'est pas détectable |
| Devinette à l'écran | 119 bits, somme de contrôle, temporisation persistante jusqu'à 15 min |
| Clé affichée deux fois | Impossible par l'API après confirmation ; régénérer en crée une autre et invalide la précédente à la confirmation |
| Utilisation silencieuse | `access.recovery_key_used` toujours inscrit, répliqué, bandeau d'information au compte suivant |
| Prise d'un compte non administrateur | Refusée (administrateur complet seulement) |
| Clé supprimée dans la base par un tiers | Hors modèle (accès fichiers = `LIMIT_NOTICE`) ; effet : retour à « pas de clé », pas d'ouverture |
| Faux sentiment de sécurité | L'écran dit la limite ; le guide aussi |

### 3.7 Pourquoi ce n'est pas une porte dérobée — conflit avec §2.5 de la conception précédente

La conception précédente écrivait « aucune porte dérobée » et laissait deux issues : un autre administrateur, ou « rejoindre/restaurer ». D-52 en ajoute une troisième, **explicite**. Ce qui distingue une porte dérobée d'une récupération :

| Porte dérobée | Clé de récupération (ce document) |
|---|---|
| Existe sans que l'utilisateur le sache | Créée à la demande, affichée avec avertissement, jamais par défaut silencieusement |
| Détenue par le produit, le fournisseur, un support | Détenue **par l'administrateur** ; le produit n'en garde que l'empreinte et ne peut pas la reconstituer |
| Réutilisable sans trace | **Usage unique**, rotation forcée, inscription au Journal, bandeau |
| Ne se révoque pas | Révocable et régénérable |
| Contourne la sécurité sans preuve | Exige une preuve (la clé) et se limite à un compte administrateur actif |

Ce qui change dans les textes (**à livrer par C6**, fichiers hors de ce chantier) :
- `docs/guide/13-comptes-equipe.md` §Code oublié : remplacer « il n'y a pas de porte dérobée » par « l'application ne garde aucun passe-partout caché ; trois voies, toutes tracées : un autre administrateur (invitation), la clé de récupération que *vous* avez rangée, rejoindre/restaurer » ; section « Clé de récupération » ; mention que la perte de la clé n'est **pas** rattrapable par le produit.
- `LIMIT_NOTICE` (`service.ts:114`) : ajouter une phrase — « Une clé de récupération, si elle a été créée, permet de reprendre un compte administrateur de ce poste ; elle n’est conservée que sous forme d’empreinte. » **Attention** : `LIMIT_NOTICE` est vérifié par des essais (texte exact probable) ; à modifier avec C6, pas avant.
- `CODE_PAR_DEFAUT_EQUIPE_2026-10-27.md` §2.5 : ajouter une note de renvoi « complétée par `INVITATION_ET_CLE_RECUPERATION_…` ».

---

## 4. Reverrouillage à chaque lancement (O1) et tranches C4, C5, C6

### 4.1 Coût réel du reverrouillage (C4) — **[lu]** puis **[déduit]**

**[lu]** (a) `callerAccount(profileId)` = `currentAccount(profileId)` (choix mémorisé dans `access_local_choices`) sauf rejeu ; il lève seulement `pinMissingError` si le vérificateur a disparu. (b) `selectAccount` ne vérifie rien si `before.id === account.id`. (c) `syncActor` retombe sur le **profil** quand aucun compte n'est choisi/actif. (d) `status()` calcule `currentAccount`, `canManage`, `selectableAccounts`. (e) `currentAccount(` apparaît 11 fois dans `service.ts` ; `callerAccount` / `syncActor` dans 7 autres fichiers de `src/`.

**[proposé]** Séparer deux notions :
- **compte mémorisé** (`access_local_choices`, inchangé) = « le dernier compte de ce poste » ;
- **compte déverrouillé pour cette session** = état **en mémoire du backend** (jamais écrit), vide à chaque démarrage.

`callerAccount(profile)` rend le compte **mémorisé seulement s'il est déverrouillé** (ou s'il n'a pas de code ET que la dérogation est active) ; sinon `null` → seules les capacités `always` passent (dont `selectAccount`, `recoverAdministrator`, `claimAccount`). `selectAccount` du même compte **déverrouille** (exige alors le code), contrairement à aujourd'hui. `status()` gagne `session: 'open' | 'locked'` et `rememberedAccount`. Le chemin interne du point (`authority.ts:2507`) marque la session déverrouillée sans code (paramètre interne de C1, §2.6).

**Écran de reprise** : au lancement d'un espace d'équipe avec compte mémorisé verrouillé, une porte plein écran « Reprendre en tant que Marie Dupont » (champ code, lien « Choisir un autre compte », lien « Je ne connais plus aucun code d'administrateur » → §3.4). Ordre fixe : **coffre d'abord (déverrouillage), code ensuite** (C1 §5.4). Un seul enchaînement, jamais deux écrans qui se superposent.

**Coûts cachés** (à instruire avant C4, **[ouvert]**) :
1. **Tâches de fond au lancement** — sauvegarde automatique, connecteurs planifiés, planifications d'extensions, envoi de synchronisation. Tant que personne n'a déverrouillé, `syncActor` rend le **profil** : les écritures de ces tâches seraient signées du profil du poste, non du compte. **[déduit]** que cela peut faire refuser leurs opérations au point (l'auteur ne correspond plus au jeton) ou changer l'auteur dans le Journal. Il faut lire chaque planificateur (`backup/`, `connectors/`, `extensions/`, `sync/`) : « s'exécute-t-il au nom du compte mémorisé sans session ? ». Recommandation de départ : ces tâches **attendent** la première reprise (pas d'auteur de substitution), avec un état visible « en attente de reprise ». C'est le gros du risque de C4.
2. **Essais qui redémarrent l'application** : `tests/e2e/documents-one.spec.ts` seul porte un mot de redémarrage évident dans `tests/e2e` ; **[ouvert]** `coffre-restart`, `equipe-deux-instances`, `reinscription-poste`, `sauvegarde-equipe` (qualité) supposent la reprise sans code. Comptage exact à faire par `grep -rln "launch(" tests/e2e tests/qualite` au démarrage de C4 (non exécuté ici).
3. **Intégration** : tout essai qui rouvre un `BackendApp` sur le même dossier et attend de continuer sous le même compte. L'option de construction de C1 (`codeRequirement: 'off'`) doit **aussi** couper le reverrouillage ; un essai garde le défaut produit.
4. **Poste de la démonstration / mono-utilisateur en équipe** : un seul administrateur retape son code à chaque lancement — c'est la décision D-52 ; à dire dans le guide.
5. **Dérogation (O4)** : aucun reverrouillage (aucun code).

**Fichiers (C4)** : `src/backend/modules/access/service.ts` (`callerAccount`, `selectAccount`, `status`, état de session), `src/core/contracts/api/access.ts` (`AccessStatus.session`, `rememberedAccount`), `src/backend/app/backend-app.ts` (option), `src/backend/sync-server/authority.ts` (paramètre interne déjà prévu en C1), `src/renderer/shell/WorkspaceLayout.tsx` ou un composant de porte (`src/renderer/features/access/ResumeGate.tsx`, nouveau), et, **sous réserve du point 1**, les planificateurs. **Estimation [H]** : 2–3 $ (D-52) pour le cœur + 1 $ de marge pour le point 1 si les planificateurs demandent un état « en attente » : **3–4 $**.

### 4.2 Contrats partagés touchés (C5 + C6)

- `src/core/contracts/api/access.ts` : `access.issueInvitation`, `access.revokeInvitation`, `access.claimAccount` (C5) ; `access.generateRecoveryKey`, `access.confirmRecoveryKey`, `access.recoverAdministrator`, `access.revokeRecoveryKey` (C6) ; `AccessStatus` : `invitation` (état par compte, sans valeur), `recoveryKey { present, confirmed, createdAt, createdBy }`.
- `src/core/access/catalog.ts` : `issueInvitation`, `revokeInvitation`, `generateRecoveryKey`, `revokeRecoveryKey` → **non** `always` (droit de gérer les comptes / « toutes les capacités ») ; `claimAccount`, `recoverAdministrator` → `always` (appelant sans compte).
- `src/backend/modules/access/index.ts` : méthodes **non captées**, `stationTables` inchangé.
- Aucune migration de schéma (clés texte de `access_station_settings`).
- **Responsable** : le registre inscrit `UC36.comptes-droits` à K et la zone `access/**` à **IDENTITE** ; **UC36-C1-NOYAU** (actif, passage accordé par ORCH, P-6) modifie en ce moment `service.ts`, `access.ts`, `catalog.ts`, `backend-app.ts`. **[ouvert]** : C4, C5, C6 supposent le **même passage** et **après** la fusion de C1 (un seul responsable de contrat à la fois, CLAUDE.md). Lancement de C5/C6 = moment A avec `docs/chantiers/controle/PROCEDURE.md` ; aucune vérification des chevauchements n'a été faite ici **[ouvert]** (je n'ai lu que les lignes du registre citées).

### 4.3 Tranches

| Tranche | Contenu | Fichiers | Essais (écrits d'abord, constatés rouges) | Coût [H] |
|---|---|---|---|---|
| **C4 — Reverrouillage** | §4.1 | `access/service.ts`, `contracts/api/access.ts`, `backend-app.ts`, `authority.ts`, porte de reprise (renderer), planificateurs selon l'instruction | unitaire état de session ; intégration : redémarrage ⇒ `callerAccount` nul ; `selectAccount` du même compte exige le code ; chemin interne du point intact ; e2e : relance de l'application → porte de reprise → saisie → travail | 3–4 $ |
| **C5 — Invitation** | §2 : repère + empreinte, émission, prise, réémission, révocation, pont du jeton, fin du « premier arrivé », suppression de la réinitialisation à code choisi (selon D-A) | `access/service.ts`, `pin.ts` (aide d'alphabet/normalisation si hors de `pin.ts` : **[ouvert]** nouveau fichier `access/invitation.ts`), `contracts/api/access.ts`, `catalog.ts`, `index.ts` (non capté), `MembersPage.tsx`, `SelectCodeDialog` (renderer), `JoinWizard.tsx`, `docs/guide/13-comptes-equipe.md` | catalogue : nom de paramètre `…Secret` verrouillé ; émission (forme, alphabet sans `0O1IL`, 12 signes, biais) ; prise (un code juste une fois, deux appels simultanés → un seul vainqueur, expirée, 5 échecs puis caduque, redémarrage ne remet pas le compteur à zéro) ; Journal sans valeur ; coffre absent/verrouillé/remplacé ; restauration ⇒ invitation inutilisable ; réémission invalide l'ancienne ; e2e : créer un compte → invitation → prendre le compte | 2–3 $ |
| **C6 — Clé de récupération** | §3 : génération en deux temps, contrôle, empreinte en base, utilisation (rotation), régénération, révocation, textes, guide, `LIMIT_NOTICE` | `access/service.ts`, `contracts/api/access.ts`, `catalog.ts`, `index.ts`, `MembersPage.tsx`, `EnableTeamDialog`, porte de reprise (si C4 déjà fusionnée), `docs/guide/13-comptes-equipe.md`, `LIMIT_NOTICE` et ses essais | clé jamais écrite avant confirmation ; abandon ⇒ aucune empreinte ; somme de contrôle ; usage ⇒ code posé + choix du compte + nouvelle clé + ancienne invalide ; refus pour compte non administrateur et pour compte désactivé ; compteur persistant ; coffre vidé ⇒ clé fonctionne ; sauvegarde restaurée ⇒ clé fonctionne ; jonction ⇒ pas de clé ; Journal sans valeur ; e2e : coffre perdu → clé → reprise | 3–4 $ |

**Ordre et dépendances** :
```
C1 (noyau, actif) → C2 (écrans) → C3 (essais, option 'off')
                                  ├→ C5 (invitation)  → C6 (clé)  → C4 (reverrouillage)
```
- **C5 avant C6** : C6 réutilise les aides de normalisation/empreinte/compteur persistant de C5 et la porte de choix de compte.
- **C4 en dernier** : plus grande surface d'essais (§4.1) ; l'option de harnais de C3 est son préalable ; la clé de récupération y trouve son point d'entrée (« Je ne connais plus aucun code »). C6 peut sortir **sans** C4 (lien depuis l'écran de choix de compte).
- **Aucun parallélisme** entre C5, C6 et C4 (mêmes fichiers) ; C2 et C3 peuvent chevaucher C5 seulement si le registre leur attribue des fichiers distincts **[ouvert]**.
- Total [H] **8–11 $** pour C4+C5+C6 (D-52 annonçait 2–3 + 2 + « à chiffrer » ; **C6 chiffré ici à 3–4 $**, C4 relevé de 1 $ pour les planificateurs).

---

## 5. Relecture adversariale de cette conception

**Contournement de l'invitation**
- *Deviner* : 59 bits, 5 essais, compteur persistant (redémarrer ne l'efface pas) → hors de portée. **Reste** : la fenêtre de 72 h peut être raccourcie par l'administrateur.
- *Voir par-dessus l'épaule / courriel / capture d'écran* : hors modèle ; mitigé par l'usage unique, la durée courte, l'avertissement.
- *Vider la base ou le coffre pour « libérer » le compte* : le repère non secret reste ; coffre remplacé ⇒ erreur claire, jamais libération (comme `pin_required`). Effacer le repère = accès fichiers = hors modèle (`LIMIT_NOTICE`).
- *Faire croire qu'il n'y a pas de code* (`secret` fourni à un compte sans code) : le refus honnête de `pinRefusedError` est conservé ; `claimAccount` a son propre chemin.
- *Administrateur qui s'invite lui-même* : il crée une invitation pour un autre compte puis la consomme → il choisit un code et **prend ce compte** ; **inchangé en puissance** (il peut déjà s'attribuer des rôles) mais désormais **tracé** (`account_claimed` + `invitation_issued` par le même auteur). Le Journal suffit à le détecter ; pas de blocage.
- *Rejeu d'un `claimAccount` capté* : la méthode n'est pas captée, l'empreinte est supprimée.
- *Horloge reculée* pour prolonger : accepté (accès à l'horloge = accès au poste) ; l'usage unique et les 5 essais restent.

**Double consommation / course** : deux fenêtres → transaction unique, second voit `consumed` ; deux postes → impossible par construction. **Point faible [ouvert]** : écriture du coffre puis de la base non atomique (§2.6 point 6) → à tester.

**Vol ou fuite de la clé de récupération** : voir tableau §3.6. Le risque **résiduel principal** est le vol *silencieux avant usage*, qui donne un administrateur sans que personne ne le sache jusqu'à l'usage ; le produit ne peut pas le détecter. D'où l'avertissement « comme un double de clé » et la rotation forcée.

**Clé affichée deux fois** : écartée par construction (génération en mémoire 10 min → confirmation → plus aucune lecture). *Faille possible* : la **réponse** de l'API contenant la clé conservée par une couche (journal d'appels, reprise après erreur de l'interface) → à vérifier contre `sync.issueAccountToken` en C6 **[ouvert]** ; un essai doit prouver qu'une relecture du journal d'appels ne contient pas la clé. *Autre* : si la fenêtre se ferme entre génération et confirmation, rien n'est actif ; on regénère.

**Administrateur désactivé** : `recoverAdministrator` refuse un compte inactif (« réactivez-le d'abord ») ; or réactiver exige un administrateur → si **tous** les administrateurs sont inactifs, plus d'issue interne. **[déduit]** que `assertManageable` l'empêche déjà à la désactivation (appel lu, détail non relu) ; un essai doit le confirmer. Un compte réactivé garde son code (§5.3 de la conception précédente) ; une invitation d'un compte désactivé n'est pas consommable.

**Poste restauré** : le coffre est vide mais la base restaurée porte `pin_required.*` et `recovery_key` ⇒ comptes verrouillés mais clé **valable** ⇒ reprise possible. Invitations en attente : repère présent, empreinte absente ⇒ à réémettre (message dédié). **[ouvert]** si la sauvegarde de l'espace *d'un autre poste* est restaurée, la clé de ce poste-là est restaurée aussi (un poste en reprend la clé d'un autre) : cohérent avec « qui a la sauvegarde a la base » mais à écrire.

**Reverrouillage × clé** : à la porte de reprise, un administrateur qui ne connaît plus son code a un lien vers la clé ; si **aucune** clé n'existe et qu'aucun autre administrateur ne peut réinitialiser, l'issue reste « rejoindre / restaurer » (inchangée) ; la porte l'explique.

**Double écran** : après `claimAccount`, le compte est déjà pourvu de son code → l'invite de rattrapage de C2 ne s'affiche pas (règle C1 §5.4 (3)) ; après `recoverAdministrator`, la clé neuve est présentée **dans le même dialogue**.

**Écarts avec la conception précédente à ne pas oublier** : §2.5 « (b) la réinitialisation par un tiers exige la re-saisie du code de l'administrateur » reste ; mais « code choisi par le gestionnaire » disparaît (D-A) ; C1 §4.4 O2 recommandait A à court terme : **D-52 a retenu B**, donc l'option A (code provisoire posé par l'administrateur) n'est plus nécessaire.

---

## 6. Décisions qui restent au propriétaire (liste courte, avec recommandation)

| N° | Question | Recommandation |
|---|---|---|
| **D-A** | Supprimer la réinitialisation « l'administrateur choisit le code d'un autre » (la remplacer par retrait + invitation) ? | **Oui.** Seule voie où un administrateur connaît un code d'autrui ; supprimer coûte quelques essais à réécrire. |
| **D-B** | Clé de récupération **par poste** (proposé) ou **une par espace** répliquée ? | **Par poste** pour la première livraison (même portée que les codes, aucun nouveau contrat répliqué). À revoir si une équipe compte beaucoup de postes administrateurs. |
| **D-C** | Durée par défaut de l'invitation : 24 h, **72 h**, 7 j ? | 72 h, choix à l'émission jusqu'à 30 jours. |
| **D-D** | Longueur minimale d'un code de compte (4 aujourd'hui) ? | 6 à la première pose (C5/C6), sans toucher aux codes existants. |
| **D-E** | La clé est-elle **obligatoire** au passage en équipe ou « plus tard » toléré (avec bandeau) ? | Tolérer « plus tard » avec bandeau permanent pour qui gère les comptes. |
| **D-F** | Les tâches de fond (sauvegarde, connecteurs, synchronisation) **attendent** la première reprise après lancement (C4) ? | Oui, avec un état visible « en attente de reprise » (à instruire en lisant chaque planificateur avant C4). |
| **D-G** | Jeton du point confirmé = preuve suffisante pour prendre le compte sans invitation ? | Oui si le titulaire est lisible depuis `access` (§2.4), sinon invitation aussi. |

Coordination : passage (P-6) accordé pour C4/C5/C6 **après** fusion de C1 ; responsable de `team-setup/JoinWizard` (C5) et de `docs/guide/13-comptes-equipe.md` à inscrire au registre.

---

## 7. Limites de ce document

- Conception seule, lecture seule : **aucune commande de test, de construction ni d'exécution** n'a été lancée ; aucun essai modifié ; aucun code.
- **Non vérifié par exécution** : tout ce qui est marqué **[déduit]** (notamment la conservation des tables du poste par une restauration ordinaire, le comportement des planificateurs sans compte, l'absence d'atomicité coffre/base, la non-conservation des réponses d'API).
- **Non relus en entier** : `vault.ts`, `SEC-C_SECRETS.md`, `backup/index.ts`, `authority.ts`, `COLLABORATION.md`, `print-gate.ts`, les planificateurs. Les chiffres (11 occurrences de `currentAccount(`, fichiers cités) viennent de recherches de texte, pas d'exécution.
- Aucun contrôle des chevauchements (`PROCEDURE.md`) n'a été exécuté ; C1 (`UC36-C1-NOYAU`, actif) touche les mêmes fichiers.
- Les coûts sont des estimations [H].
- Aucune règle métier Exempleville n'est introduite ; aucune dépendance nouvelle ; textes d'écran en français sans identifiant technique (les noms `access.*` et `…Secret` ne sont pas des textes d'écran).
