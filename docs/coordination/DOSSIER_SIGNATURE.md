# Signer l'installateur Windows de Project OS : options, coûts, conséquences

Dossier d'information pour le propriétaire (écart EC-18, question R-47). Préparé le **2026-10-02** pour la coordination
par un agent de recherche en lecture seule, relu et publié tel quel par la coordination. Ce document **ne prend aucune
décision et n'engage aucun achat** (R-24 : « Ne lance aucun achat de certificat »).

**Comment lire les repères**

- **(V)** vérifié dans le dépôt ou par une commande le 2026-10-02 ;
- **(F)** fait tiré d'une source datée (liste des sources en fin de document, notée [S1], [S2]…) ;
- **(E)** estimation de la coordination (calcul ou déduction, à confirmer) ;
- **(A)** avis ou proposition de la coordination, pas une décision ;
- **(?)** information introuvable, contradictoire ou non vérifiable ici.

Limite de la recherche : depuis cet environnement, les sites de Microsoft Learn, des autorités de certification et de
SignPath étaient bloqués. Les pages Microsoft ont été lues dans leur **source publique officielle sur GitHub**
(dépôts `MicrosoftDocs`, même texte, date de révision indiquée). Les **prix des vendeurs** viennent d'extraits de
moteur de recherche : ils sont signalés « relevé indirect » et **doivent être revérifiés sur le site du vendeur avant
tout achat**.

---

## 0. L'essentiel en dix lignes

1. Signer ne fait **pas** disparaître l'alerte « Windows a protégé votre ordinateur » dès le premier jour : depuis 2024,
   même un certificat « EV » (le plus cher) doit gagner une réputation au fil des téléchargements (F) [S1][S2][S3].
2. Signer apporte : le **nom de l'éditeur vérifié** à la place de « Éditeur inconnu », l'exécution sur les PC où
   **Smart App Control** ou une politique d'entreprise bloque le non-signé, et la vérification des mises à jour (F) [S2][S15].
3. Pour un **particulier en France**, le service le moins cher de Microsoft (Artifact Signing, ~10 $/mois) n'est **pas
   ouvert** : les particuliers doivent résider aux États-Unis ou au Canada. Il est ouvert aux **organisations de l'UE** (F) [S5].
4. Un particulier peut acheter un certificat **OV/IV** (environ 130 à 300 $ par an) ; son **nom figure publiquement** dans
   chaque fichier signé (F) [S1][S10][S19].
5. Les offres gratuites ou presque (SignPath Foundation, Certum Open Source) exigent un **projet open source**. C'est
   incompatible avec la licence propriétaire choisie (R-25), sauf si vous changez cette décision (F)(V).
6. Le **Microsoft Store (format MSIX)** signe gratuitement et supprime l'alerte, mais impose une fiche publique, des
   mises à jour gérées par le Store et une construction sous Windows (F) [S1][S4][S12].
7. Aucune de ces options ne rend Project OS dépendant d'un service **pour fonctionner** : le service en ligne
   éventuel intervient **au moment de signer**, pas au moment d'utiliser (F)(E).
8. **Avis de la coordination :** (a) usage personnel ou quelques collègues : ne rien acheter ; (b) équipe ou
   organisation : faire signer ou autoriser l'application par son service informatique, sinon un certificat ;
   (c) public : signer, avec la voie qui correspond à votre statut (détail au § 6).

---

## 1. Situation actuelle du projet (vérifiée dans le dépôt, lecture seule)

| Élément | Constat | Repère |
|---|---|---|
| Application | Electron « Project OS », `package.json` : version **0.7.0**, `"license": "UNLICENSED"`, `"private": true` | (V) |
| Outil de construction | electron-builder **26.15.3** installé (version stable courante sur npm ; la 27 est en « alpha », 27.0.0-alpha.9 du 2026-09-26) | (V) [S14] |
| Installateur | NSIS, **par utilisateur** (pas de droits administrateur), `signAndEditExecutable: false` (aucune signature, aucune métadonnée d'éditeur dans l'exécutable) | (V) `electron-builder.yml` |
| Mises à jour | `publish: null` : aucun fichier `latest.yml`, aucune mise à jour automatique ; pas de dépendance `electron-updater` | (V) |
| Construction | Dans le Cloud (Linux + Wine) ou sous Windows (ADR-0009) | (V) |
| Recette | La procédure Windows décrit déjà l'alerte « Windows a protégé votre ordinateur » → **Informations complémentaires → Exécuter quand même**, et publie l'empreinte SHA-256 de l'installateur | (V) `docs/VERIFICATION_WINDOWS.md` |
| Dépôt GitHub | `remisdubois18-droid/project-os-desktop` : **privé**, compte **personnel** (type « User »), aucune licence déclarée | (V) API GitHub, 2026-10-02 |

Décisions en vigueur (V) (`docs/coordination/REGISTRE_DECISIONS.md`, `ECARTS.md`) :

- **R-05** : « Project OS » nom provisoire ; **mises à jour manuelles au début** ; nom final et signature à préciser.
- **R-24** : vous choisirez le nom définitif et **trancherez la signature avant la diffusion** ; cela ne bloque pas le
  développement ; **aucun achat de certificat**. Fait constaté le 2026-09-30 : votre **poste professionnel refuse
  toute application non signée** ; pour des postes gérés, trois voies citées : certificat du commerce, service de
  signature, ou signature interne par le service informatique.
- **R-25** : **licence propriétaire d'utilisation** (vous gardez les droits sur le code).
- **R-37** : installateur de recette **non signé** (aucun achat).
- **R-01** : pas de diffusion avant une application finie, avec travail d'équipe.
- **EC-18** « Installateur signé, mises à jour » : ouvert, responsable **propriétaire**.
- Règle du projet : aucune dépendance obligatoire à un serveur, un cloud, un abonnement ou un modèle d'IA pour les
  fonctions essentielles.

---

## 2. Comprendre en cinq minutes

### 2.1 La signature de code (Authenticode)

Une signature Authenticode est un **sceau numérique** apposé sur un fichier `.exe`. Il est fabriqué avec une **clé
privée** (un secret que seul l'éditeur détient) et accompagné d'un **certificat** délivré par une **autorité de
certification** (entreprise reconnue par Windows) après vérification de l'identité de l'éditeur.

| Ce que la signature prouve (F) [S11] | Ce qu'elle ne prouve pas (F)(E) |
|---|---|
| Qui a signé (nom vérifié par l'autorité) | Que le logiciel est sûr, sans défaut ou sans virus |
| Que le fichier n'a pas été modifié depuis la signature | Que l'éditeur est honnête ou compétent |
| La date de signature, si un horodatage est ajouté | Que Windows n'affichera aucune alerte (voir 2.2) |

### 2.2 SmartScreen, réputation, Smart App Control

- **SmartScreen** (Microsoft Defender) contrôle les fichiers **téléchargés** (marqués « venant d'Internet ») selon deux
  signaux : la **réputation de l'éditeur** (fichier signé ? certificat connu ?) et la **réputation du fichier**
  (ce fichier précis a-t-il déjà été téléchargé sans problème ?). Un fichier neuf, même signé, peut déclencher une
  alerte jusqu'à accumuler assez d'historique. Il n'existe **ni seuil connu ni procédure** pour accélérer côté
  particulier : « plusieurs semaines et des centaines d'installations » sont évoquées (F) [S2].
- Un fichier **non signé** repart de zéro **à chaque nouvelle version** ; un fichier signé avec la même identité peut
  hériter de la réputation du certificat (F) [S2].
- (?) Deux pages Microsoft divergent : l'une dit que la réputation peut se bâtir sur le certificat [S2], l'autre
  qu'elle est « exclusivement fondée sur l'empreinte du fichier » [S3].
- Changer de certificat ou de clé (renouvellement) peut faire **perdre la réputation acquise** (F, sources tierces) [S2][S20].
- **Smart App Control** (Windows 11) peut remplacer SmartScreen : il **bloque les fichiers non signés** sans bonne
  réputation, **pour tous les exécutables**, pas seulement les téléchargés, et sans bouton « Exécuter quand même »
  (F) [S2][S23]. Un fichier signé par une autorité reconnue est autorisé (F) [S23].
- Dans une entreprise, le service informatique peut **interdire le contournement** de l'alerte, ou n'autoriser que
  certains éditeurs (F) [S2]. C'est vraisemblablement le cas de votre poste professionnel (E).
- Un fichier copié depuis une clé USB ou un partage interne ne porte généralement pas la marque « venant d'Internet »
  et échappe à SmartScreen, mais pas à Smart App Control (E, non testé ici ; Microsoft cite les « emplacements intranet
  de confiance » [S2]).

### 2.3 Ce que voit la personne qui installe

| Cas | Premier téléchargement d'une nouvelle version | Sources |
|---|---|---|
| Non signé (aujourd'hui) | « Windows a protégé votre ordinateur », éditeur **inconnu**, clic « Exécuter quand même » ; peut être **impossible** sur un poste géré ou avec Smart App Control | (V)(F) [S2] |
| Auto-signé | **Comme non signé** pour toute personne qui n'a pas installé le certificat | (F) [S1][S2] |
| Certificat OV/IV ou Artifact Signing | Alerte possible, mais **nom de l'éditeur vérifié** affiché ; disparaît avec la réputation | (F) [S1][S2] |
| Certificat EV | **Comme OV depuis 2024** (plus de passe-droit immédiat) | (F) [S1][S2][S3] |
| Microsoft Store (MSIX) | **Aucune alerte** : le paquet est signé par Microsoft | (F) [S1][S2] |

L'installateur actuel s'installe **dans le profil de l'utilisateur** : il ne déclenche pas la fenêtre « Voulez-vous
autoriser… » (contrôle de compte) qui afficherait aussi l'éditeur (E).

### 2.4 Trois règles récentes à connaître

1. **Clé privée sur matériel depuis le 1er juin 2023**, même pour OV : la clé doit être créée et conservée dans un
   module matériel certifié. Trois formes sont admises : **jeton USB** (ou carte à puce), **module de sécurité dans le
   cloud**, ou **service de signature** (F) [S10] § 6.2.7.4. Conséquence : on ne reçoit plus un simple fichier `.pfx`
   à copier sur un serveur de construction.
2. **Validité maximale de 460 jours** pour tout certificat émis **à partir du 1er mars 2026** (avant : 39 mois)
   (F) [S10] § 6.3.2, scrutin CSC-31. Les autorités l'appliquent dès fin février 2026 avec 459 jours (F, relevé
   indirect) [S18][S21]. Conséquence : il faut **refaire la vérification d'identité et changer de certificat environ
   tous les 15 mois**, avec un risque de perte de réputation à chaque fois (E).
3. **EV ne donne plus de réputation immédiate depuis 2024** : Microsoft a retiré ce traitement à la mise à jour de son
   programme de racines de confiance (F) [S1][S3]. Microsoft juge que payer un EV pour éviter SmartScreen « n'est plus
   justifié » (F) [S1]. (?) Microsoft ne donne pas de date précise ; des sources tierces citent mars 2024.

### 2.5 Horodatage et expiration

L'**horodatage** est une contre-signature d'un service de temps (gratuit, en ligne au moment de signer) qui atteste
la date de la signature. **Avec horodatage**, la signature reste valable **après l'expiration** du certificat, et même
après une révocation si la date de signature précède la date de révocation retenue par l'autorité (F) [S11][S10]
§ 4.9.6. **Sans horodatage**, la signature devient invalide à l'expiration : les versions déjà diffusées seraient
traitées comme mal signées (E). electron-builder horodate par défaut (F) (V, code installé [S13]). Avec Artifact
Signing, les certificats ne vivent que **72 heures** : l'horodatage y est indispensable (F) [S6].

---

## 3. Les options, une par une

Pour chaque option : **qui**, **vérification d'identité**, **prix indicatif**, **matériel**, **effet SmartScreen**,
**electron-builder**, **service en ligne au moment de signer**. Aucune option ne crée de dépendance **à l'usage** de
Project OS (E).

### A. Ne pas signer (statu quo)

- Qui : tout le monde. Prix : 0. Matériel : aucun. Service en ligne : aucun.
- SmartScreen : alerte forte à chaque version ; blocage possible sur postes gérés ou avec Smart App Control ;
  Microsoft le déconseille pour une diffusion publique (F) [S1][S2].
- electron-builder : configuration actuelle (V).
- Compléments gratuits déjà en place ou possibles : publier l'**empreinte SHA-256** (déjà fait en recette (V)), qui
  permet de vérifier que le fichier reçu est intact s'il est transmis par un canal de confiance (E).

### B. Certificat auto-signé, ou certificat interne d'une organisation

- **Auto-signé** : gratuit, mais Windows le traite **comme une absence de signature** chez toute personne qui ne l'a
  pas installé manuellement comme « racine de confiance » (F) [S1][S2]. Demander à des tiers d'installer une racine
  de confiance est une mauvaise pratique de sécurité (A). **N'aide pas pour une diffusion.**
- **Variante utile : certificat interne du service informatique** d'une organisation, déployé sur ses postes par
  stratégie de groupe ou Intune (F) [S1][S4]. Coût nul pour vous ; **valable seulement sur les postes de cette
  organisation**. C'est la troisième voie déjà citée dans R-24 (V). Le service informatique peut aussi autoriser
  l'application par empreinte, version par version (E).

### C. Microsoft Artifact Signing (anciennement « Trusted Signing », Azure)

- **Qui** (F) [S5] (révision du 2026-05-21) : organisations des États-Unis, du Canada, de l'**Union européenne**, du
  Royaume-Uni et de quelques autres pays ; **particuliers : États-Unis et Canada uniquement**. Un particulier en France
  n'est **pas éligible** à ce jour.
- **Entreprise individuelle (micro-entreprise) en France** (?) : la voie « Organisation » demande un **nom légal**, un
  **identifiant d'entreprise** (SIREN), un **site web** et une **adresse électronique sur un domaine appartenant à
  l'entité** (F) [S5]. Des forums Microsoft rapportent un auto-entrepreneur espagnol orienté vers cette voie, mais
  aussi l'échec d'une entreprise individuelle belge ; l'exigence de **3 ans d'existence** (période de test) est dite
  levée par certains, toujours appliquée selon d'autres [S9]. **Résultat incertain.**
- Identité : pièce officielle et justificatif d'adresse ; 1 à 20 jours ouvrés ; **renouvellement périodique** de la
  vérification (alerte 60 jours avant) (F) [S5][S7].
- **Prix** : formule Basic **9,99 $ par mois** (5 000 signatures), Premium 99,99 $ par mois (F, relevé indirect)
  [S8] ; « environ 10 $ par mois » selon Microsoft [S1][S2]. Il faut un **abonnement Azure payant** (pas d'essai
  gratuit) (F) [S7]. Soit environ **120 $ par an** hors taxes (E), plus un nom de domaine et un site pour une
  organisation (E).
- Matériel : **aucun** ; la clé reste chez Microsoft (F) [S1].
- SmartScreen : comme OV, réputation progressive (F) [S1][S2].
- electron-builder : version 26 installée, `win.azureSignOptions` passe par un module PowerShell de Microsoft, prévu
  pour Windows ((V) code [S13] ; (?) fonctionnement sous Linux non vérifié). Version 27 (alpha) : `win.sign` de type
  `azure`, annoncé fonctionnel sous Linux via Wine (F) [S12]. Autre voie : outil libre **jsign** (licence Apache 2.0)
  appelé par une fonction de signature personnalisée (`signtoolOptions.sign`) ; il gère Artifact Signing depuis Linux
  (F) [S22].
- Service en ligne au moment de signer : **oui** (Azure + horodatage) (F) [S12].

### D. Certificat OV ou IV chez une autorité de certification

« OV » = organisation vérifiée ; « IV » = individu vérifié, c'est-à-dire une **personne physique** (les règles du
secteur prévoient ce cas (F) [S10]).

| Autorité ou offre | Pour qui | Prix indicatif (relevé indirect, à revérifier) | Garde de la clé |
|---|---|---|---|
| Fourchette Microsoft | — | **150 à 300 $ par an** (OV) (F) [S1] | jeton ou cloud |
| Certum « Standard Code Signing » dans le cloud (Pologne, UE) | particuliers et entreprises | à partir de **209 € par an** [S18] | cloud SimplySign |
| SSL.com IV | particuliers | **129 $ par an** + service cloud eSigner **à partir de 15 $ par mois**, ou jeton YubiKey (prix non vérifié) [S19] | cloud ou jeton |
| Sectigo OV (revendeurs) | particuliers et entreprises | environ **210 à 225 $ par an**, plus le jeton ou le cloud [S20] | jeton ou cloud |
| DigiCert OV | surtout entreprises | environ **400 à 440 $ par an** [S20] | jeton ou cloud |
| GlobalSign OV | surtout entreprises | entre Sectigo et DigiCert (?) prix non trouvé [S20] | jeton ou cloud |

- Identité : pièce d'identité, justificatif d'adresse, parfois appel vidéo ou attestation notariée (F, relevé
  indirect) [S18]. Le **nom légal** de la personne, et souvent sa **ville et son pays**, apparaissent dans chaque
  fichier signé (F) [S5][S18] (E pour les autres autorités).
- Validité : 459 à 460 jours au plus, puis nouvelle vérification ; les offres pluriannuelles imposent une réémission
  (F) [S10][S21].
- SmartScreen : nom vérifié, réputation progressive (F) [S1].
- electron-builder 26 : avec un **jeton USB**, sélection par nom ou empreinte, **sous Windows seulement** ; un fichier
  `.pfx` fonctionne sous Linux mais n'est plus délivré pour un certificat public depuis 2023 ((V) code [S13], (F)
  [S10]). Depuis Linux : fonction de signature personnalisée avec **osslsigncode** ou **jsign** (jetons PKCS#11,
  eSigner, SimplySign) (F) [S22][S12]. La version 27 (alpha) ajoute `pkcs11` pour Linux (F) [S12].
- Service en ligne au moment de signer : jeton USB → seulement l'horodatage ; offre cloud → **oui**.
- Conséquence pratique (E) : un jeton USB ne peut pas être branché sur la machine Cloud qui construit aujourd'hui
  l'installateur. Il faudrait **signer sur votre PC** ou confier un accès cloud à la chaîne de construction.

### E. Certificat EV

- Pour les **organisations** seulement, y compris les entreprises individuelles selon les règles du secteur
  (F) [S10] ; pas pour un particulier.
- Prix : **400 $ et plus par an** selon Microsoft [S1] ; à partir d'environ 240 $ chez SSL.com (relevé indirect) [S19].
- Jeton matériel ou HSM obligatoire (F) [S12].
- SmartScreen : **identique à OV depuis 2024** (F) [S1][S2][S3]. **Aucun intérêt particulier pour Project OS** (A),
  sauf si un client l'exige par contrat.

### F. Certum « Open Source Code Signing »

- Pour les **personnes physiques** qui développent un **projet open source actif et public**, avec la mention
  « Open Source Developer » dans le certificat. Le certificat est **révoqué** s'il signe un logiciel diffusé
  commercialement (F, relevé indirect) [S18].
- Prix : **49 €** (cloud SimplySign) ou **69 €** (avec carte et lecteur) (F, relevé indirect) [S18]. (?) Durée
  probable : un an.
- **Incompatible avec la licence propriétaire (R-25) et le dépôt privé** (V).

### G. SignPath Foundation (gratuit pour l'open source)

- Conditions (F, relevé indirect) [S17] : **licence approuvée par l'OSI** sans double licence commerciale, **aucun
  composant propriétaire**, **dépôt public**, projet **déjà publié** et activement maintenu, rôles d'équipe,
  authentification forte, **politique de signature publiée**, construction sur une chaîne vérifiée (GitHub Actions…).
- Le certificat est au nom de **« SignPath Foundation »**, pas au vôtre (F, relevé indirect) [S17].
- Service en ligne au moment de signer : **oui** (SignPath + GitHub).
- **Incompatible avec R-25 et le dépôt privé** (V). Rendre le code open source est **votre décision de licence**, avec
  des conséquences sur la commercialisation ; ce dossier ne la recommande pas.

### H. Microsoft Store (format MSIX)

- Compte développeur **gratuit** pour un **particulier** (pièce d'identité et selfie) comme pour une **entreprise**
  depuis 2025 (F) [S16]. (?) La documentation electron-builder mentionne encore 19 $ : elle n'est pas à jour.
- Paquet **MSIX** : Microsoft le **re-signe gratuitement**, **aucune alerte SmartScreen**, mises à jour **par le Store**
  (F) [S1][S2][S4]. Un installateur `.exe` soumis au Store doit en revanche être **signé par vous** et hébergé sur
  **votre** adresse web : aucun gain (F) [S1][S4].
- Contraintes (F) [S4][S12] : le paquet MSIX (cible `appx` d'electron-builder) **se construit sous Windows seulement**
  ((V) code [S13]) ; certification par Microsoft ; fiche publique ; mises à jour par le Store, pas par electron-updater.
  (E) Une politique de confidentialité sera probablement demandée, car Project OS a des connecteurs réseau.
- Points techniques à vérifier (E) : comportement d'Electron dans le conteneur MSIX (dossier des données du poste),
  passage d'une installation NSIS à MSIX, postes d'entreprise où le Store est bloqué.
- Service en ligne : **le Store pour publier et installer** ; l'application installée fonctionne hors ligne (E).
  C'est une dépendance de **distribution**, pas de fonctionnement.

### I. Pistes secondaires

- **winget** (gestionnaire de paquets de Windows) : accepterait des installateurs non signés et éviterait l'alerte
  SmartScreen. Ces informations viennent toutefois de sources faibles (tickets GitHub de projets tiers, non
  vérifiés) ; il faudrait aussi une adresse de téléchargement publique. Smart App Control bloquerait toujours un
  fichier non signé (?)(E).
- **Point commun à toutes les options signées** (F)(E) : il faut signer **tous** les exécutables (l'application,
  le désinstalleur et l'installateur), car Smart App Control contrôle chacun d'eux [S2]. electron-builder le fait
  lorsque la signature est configurée dans la construction [S12]. Il faudra aussi passer `signAndEditExecutable` à
  `true` (V).

---

## 4. Les mises à jour (deuxième moitié d'EC-18)

| Voie | Serveur nécessaire ? | Confidentialité | Lien avec la signature |
|---|---|---|---|
| **1. Manuelle** (aujourd'hui, R-05) : nouvel installateur transmis, installé par-dessus | Non | Rien ne sort du poste | Non signé : alerte à chaque version (F) [S2] |
| **2. Avis de nouvelle version** facultatif (A) : l'application lit un petit fichier de version en ligne et affiche « une version x est disponible », sans rien télécharger | Un simple fichier en ligne | L'adresse IP et la version sont visibles du serveur (E) ; désactivable | Aucun |
| **3. Automatique** avec electron-updater (licence MIT) : téléchargement et installation de la nouvelle version | Oui : GitHub Releases, un dossier web (fournisseur « generic ») ou un stockage S3 (F) [S15] | L'application contacte un serveur à chaque vérification (E) ; doit rester **désactivable** et ne jamais bloquer l'application hors ligne (A, règle du projet) | Voir ci-dessous |

Points clés de la voie 3 :

- Le dépôt étant **privé**, GitHub Releases imposerait un **jeton GitHub sur chaque poste**, ce qu'electron-builder
  déconseille (F) [S15]. Il faudrait un **dépôt public de publication séparé** ou un **dossier web** que vous
  alimentez vous-même (F)(E).
- Sous Windows, electron-updater vérifie que la mise à jour téléchargée est **signée par le même éditeur**
  (`publisherName`). **Si l'application n'est pas signée, cette vérification est sautée** avec un simple avertissement.
  Ce comportement est déprécié : la future version 28 le traitera comme un échec (F) [S15], code `NsisUpdater.ts`.
  Sans signature, l'intégrité ne reposerait donc que sur HTTPS et l'empreinte publiée sur le même serveur (E).
  **Avis : pas de mise à jour automatique sans signature** (A).
- electron-builder 27 (alpha) ajoute des **manifestes de mise à jour signés** (clé Ed25519 gratuite, gérée par vous)
  (F) [S15]. Cette piste n'est pas mûre au 2026-10-02 (alpha) (V) [S14].
- Une organisation peut héberger le dossier de mise à jour sur un **serveur interne** (E).

---

## 5. Tableau comparatif

Prix : relevés le 2026-10-02, hors taxes sauf mention ; « relevé indirect » = à revérifier chez le vendeur.

| Option | Particulier en France ? | Coût indicatif | Matériel | SmartScreen au 1er téléchargement | Nom affiché | En ligne pour signer | electron-builder 26 depuis Linux |
|---|---|---|---|---|---|---|---|
| A. Non signé | oui | 0 | — | alerte forte ; blocage possible | « Éditeur inconnu » | non | oui (actuel) |
| B. Auto-signé | oui | 0 | — | comme non signé | non reconnu | non | oui |
| B'. Certificat interne d'une organisation | via l'organisation | 0 pour vous | celui du service informatique | aucune alerte sur ses postes (E) | l'organisation | selon l'organisation | signature par le service informatique |
| C. Artifact Signing | **non** (particulier) ; (?) micro-entreprise | ~10 $/mois (~120 $/an) + abonnement Azure | aucun | réputation progressive | vous ou votre entité | **oui** | via jsign (fonction personnalisée) ; natif en v27 alpha |
| D. OV/IV | **oui** (IV, Certum, Sectigo…) | ~130 à 300 $/an ; renouvellement tous les ~15 mois | jeton USB ou cloud | réputation progressive | votre nom légal | cloud : oui ; jeton : horodatage seul | cloud : jsign ou osslsigncode ; jeton : sous Windows ou fonction personnalisée |
| E. EV | non (organisation) | 240 à 400 $ et plus par an | jeton ou HSM | **comme OV** | l'organisation | idem D | idem D |
| F. Certum Open Source | oui, **si open source** | 49 à 69 € | cloud ou carte | réputation progressive | « Open Source Developer » + votre nom | cloud : oui | idem D |
| G. SignPath Foundation | oui, **si open source** | 0 | aucun | réputation progressive | « SignPath Foundation » | **oui** (+ GitHub) | chaîne SignPath |
| H. Store MSIX | oui | 0 | aucun | **aucune alerte** | votre nom d'éditeur Store | **oui** (Store) | **non** : MSIX construit sous Windows |

---

## 6. Recommandation par profil (avis de la coordination, rien n'est décidé)

**(a) Usage personnel ou quelques collègues**

- Avis : **ne rien acheter**. Garder l'installateur non signé, la mise à jour manuelle et l'empreinte SHA-256 publiée.
  Expliquer le clic « Informations complémentaires → Exécuter quand même ».
- Limite (F) : sur un PC avec Smart App Control ou une politique d'entreprise, comme votre poste professionnel,
  l'application **ne s'installera pas**. Dans ce cas, demander une exception au service informatique ou passer au
  profil (b).
- Coût : 0.

**(b) Diffusion à une équipe ou une organisation**

- Avis, premier choix : si les postes appartiennent à **une organisation dotée d'un service informatique**, lui
  demander de **signer avec son certificat interne ou d'autoriser l'application** (option B'). C'est gratuit pour vous
  et adapté aux postes gérés. Vous gardez le code ; l'organisation engage sa propre identité.
- Sinon (plusieurs organisations, pas de service informatique) : certificat **OV/IV** (option D), environ 130 à
  300 $ par an. Si vous avez ou créez une **structure** dans l'UE, Artifact Signing (C) revient moins cher, mais
  l'éligibilité d'une micro-entreprise est incertaine.
- Mises à jour : manuelles, ou automatiques facultatives depuis un **serveur interne**, **seulement si l'application
  est signée**.

**(c) Diffusion publique**

- Avis : **signer** (F) : Microsoft déconseille le non-signé pour le public [S1], et Smart App Control le bloque.
  Choisir la voie selon votre statut :
  1. **Structure dans l'UE** (société, association, micro-entreprise acceptée) → **Artifact Signing**, environ 120 $
     par an, sans matériel.
  2. **Particulier** → certificat **IV/OV dans le cloud** (Certum, SSL.com…), environ 130 à 300 $ par an. Votre
     **nom légal sera public**.
  3. En complément ou à la place : **Microsoft Store (MSIX)**, gratuit et sans alerte, si vous acceptez la fiche
     publique, les mises à jour par le Store et une construction sous Windows.
- À écarter (A) : **EV** (aucun gain SmartScreen depuis 2024). SignPath et Certum Open Source restent hors de portée
  tant que la licence est propriétaire (R-25).
- Dans tous les cas, attendre quelques semaines d'alertes « non reconnu » au lancement, sauf par le Store (F) [S2].
- Mise à jour automatique facultative possible, avec signature, depuis un dépôt public de publication ou un dossier
  web. Elle doit pouvoir être désactivée.

**Qui détient la clé ?** Avis : signer engage **votre identité**. La coordination ne doit ni détenir vos
identifiants ni signer à votre place sans votre accord explicite. Deux montages possibles : (1) la coordination
construit l'installateur et **vous signez sur votre PC** ; (2) vous configurez vous-même des secrets de signature
dans une chaîne de construction que vous contrôlez.

---

## 7. Questions à trancher, et ce que fera la coordination ensuite

| # | Question pour vous | Si vous répondez… | La coordination fera ensuite (proposition, rien n'est lancé) |
|---|---|---|---|
| Q1 | **Qui doit installer** Project OS : vous seul, quelques collègues, une organisation précise, le public ? À quelle échéance ? | (a) | Passer ADR-0009 à « acceptée » pour le non-signé ; compléter la notice d'installation (alerte, empreinte SHA-256) ; EC-18 consigné « non signé, choix du propriétaire » |
| | | (b) ou (c) | Selon Q2 à Q5 ci-dessous |
| Q2 | Les postes visés sont-ils **gérés par un service informatique** ? Accepterait-il de **signer** ou d'**autoriser** l'application ? | oui | Préparer un dossier technique pour ce service (empreintes, fichiers à signer, test) ; rendre la signature configurable dans la construction (`signAndEditExecutable: true` + fonction de signature), sans aucun secret dans le dépôt |
| Q3 | **Sous quelle identité** publier : votre nom de personne physique (public dans chaque fichier) ou une structure (existante ? à créer ?) ? Le choix d'un statut juridique vous appartient. | particulier | Option D, ou H si le Store est retenu |
| | | structure UE | Option C (vérifier l'éligibilité réelle avant toute dépense), sinon D |
| Q4 | Acceptez-vous un **coût récurrent** (environ 10 $ par mois, ou 130 à 300 $ par an) et un **compte en ligne** utilisé seulement pour publier une version ? | non | Rester sur A, B' ou H |
| Q5 | Préférez-vous **signer vous-même** chaque version (jeton USB ou compte cloud sur votre PC) ou confier des secrets à une chaîne automatisée que vous contrôlez ? | vous-même | Fournir un installateur prêt à signer et une procédure pas à pas sous Windows ; vérifier ensuite la signature (`Get-AuthenticodeSignature`, `osslsigncode verify`) |
| | | automatisé | Ajouter une fonction de signature (jsign ou electron-builder 27 une fois stable) lisant des variables d'environnement ; tests de construction signée ; recette Windows par vous |
| Q6 | **Microsoft Store** envisageable (fiche publique, politique de confidentialité, mises à jour par le Store) ? | oui | Ouvrir un chantier MSIX avec fichiers attribués (contrôle des chevauchements, `PROCEDURE.md`) : construction sous Windows, essai du conteneur MSIX, données du poste ; votre compte Store reste à votre nom |
| Q7 | **Mises à jour** : manuelles seulement, avis de nouvelle version, ou automatiques facultatives ? Hébergées où ? Activées par défaut ou non ? | avis ou automatique | Chantier dédié : electron-updater (licence MIT, revue `npm run licenses`), réglage désactivable, fonctionnement hors ligne testé, `publish` configuré ; automatique **seulement avec signature** |
| Q8 | **Licence** : maintenez-vous la licence propriétaire (R-25) ? (L'open source ouvrirait SignPath ou Certum Open Source ; c'est votre décision de licence.) | maintenue | Options F et G écartées |
| | | changée | Revoir R-25 avec un professionnel du droit, rendre le dépôt public, puis dossier SignPath ; rien avant votre décision écrite |

Dans tous les cas, la coordination mettra à jour `docs/DELIVERY_PLAN.md`, ADR-0009, EC-18 et
`docs/VERIFICATION_WINDOWS.md` après votre choix. Le produit ne sera déclaré signé qu'après une **construction signée
vérifiée sur un vrai Windows**.

---

## 8. Glossaire

- **Authenticode** : format de signature des fichiers Windows (`.exe`, `.msi`…).
- **Autorité de certification (AC, CA)** : entreprise reconnue par Windows qui vérifie une identité et délivre un
  certificat (Sectigo, DigiCert, GlobalSign, SSL.com, Certum…).
- **Certificat** : « carte d'identité » numérique qui relie un nom à une clé publique.
- **Clé privée** : secret qui sert à signer ; quiconque la détient peut signer en votre nom.
- **Jeton USB, HSM, module matériel** : appareil qui garde la clé privée sans jamais la laisser sortir (HSM : version
  serveur ou cloud).
- **OV / IV / EV** : niveaux de vérification : organisation, individu, vérification étendue (organisations).
- **SmartScreen** : filtre de Microsoft Defender qui avertit avant d'ouvrir un fichier téléchargé peu connu.
- **Réputation** : confiance accumulée par un fichier ou un certificat au fil des installations sans incident.
- **Smart App Control** : protection de Windows 11 qui bloque les applications non signées et inconnues.
- **Marque « venant d'Internet »** (Mark of the Web) : étiquette posée par le navigateur sur un fichier téléchargé.
- **Horodatage** : preuve de la date de signature, qui garde la signature valable après l'expiration du certificat.
- **Révocation** : annulation d'un certificat par l'autorité, par exemple en cas de vol de la clé.
- **CA/Browser Forum** : instance qui fixe les règles communes des autorités de certification.
- **NSIS** : outil qui fabrique l'installateur actuel `Project-OS-Setup-x.y.z.exe`.
- **MSIX / AppX** : format de paquet de Windows utilisé par le Microsoft Store.
- **electron-builder / electron-updater** : outils libres qui fabriquent l'installateur et gèrent les mises à jour
  automatiques.
- **osslsigncode, jsign** : outils libres pour signer des fichiers Windows depuis Linux.
- **PKCS#11** : interface standard pour dialoguer avec un jeton ou un HSM.
- **Empreinte SHA-256** : « code-barres » unique d'un fichier, qui permet de vérifier qu'il n'a pas été modifié.
- **Wine** : logiciel qui exécute des programmes Windows sous Linux ; il sert à construire l'installateur dans le Cloud.

---

## 9. Sources (toutes consultées le 2026-10-02)

- [S1] Microsoft, « Code signing options for Windows app developers », révisé le 2026-04-20 —
  https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options (lu via
  https://github.com/MicrosoftDocs/windows-dev-docs, `hub/apps/package-and-deploy/code-signing-options.md`)
- [S2] Microsoft, « SmartScreen reputation for Windows app developers », 2026-05-04 —
  https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation (même dépôt source)
- [S3] Microsoft, « Current status of Windows app distribution features », 2026-04-17 —
  https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/distribution-feature-status
- [S4] Microsoft, « Choose a distribution path for your Windows app », 2026-05-29 —
  https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/choose-distribution-path
- [S5] Microsoft, « Quickstart: Set up Artifact Signing », 2026-05-21 —
  https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart (source :
  https://github.com/MicrosoftDocs/azure-docs, `articles/artifact-signing/quickstart.md`)
- [S6] Microsoft, « Artifact Signing certificate management », 2026-09-30 —
  https://learn.microsoft.com/en-us/azure/artifact-signing/concept-certificate-management
- [S7] Microsoft, FAQ Artifact Signing, 2026-05-14 — https://learn.microsoft.com/en-us/azure/artifact-signing/faq ;
  renouvellement : `how-to-renew-identity-validation.md` (même dépôt)
- [S8] Azure, page produit Artifact Signing (Basic 9,99 $/mois, Premium 99,99 $/mois ; relevé indirect) —
  https://azure.microsoft.com/en-us/products/artifact-signing
- [S9] Microsoft Q&A (forums de questions-réponses, 2026 ; réponses non officielles, lues par extraits de moteur de
  recherche) : auto-entrepreneur espagnol
  https://learn.microsoft.com/en-sg/answers/questions/5916694/organization-identity-validation-for-a-spanish-sel ;
  exigence de 3 ans après la mise à disposition générale
  https://learn.microsoft.com/en-au/answers/questions/5979123/artifact-signing-organization-identity-validation et
  https://learn.microsoft.com/en-us/answers/questions/5977141/azure-artifact-signing-trusted-signing-is-a-us-llc ;
  échecs de validation d'entreprises individuelles (dont une belge, selon le résumé du moteur)
  https://learn.microsoft.com/en-au/answers/questions/6003254/artifact-signing-organization-identity-validation ;
  particuliers hors États-Unis et Canada
  https://learn.microsoft.com/en-nz/answers/questions/5810735/cant-create-a-new-trusted-signing-individual-ident
- [S10] CA/Browser Forum, « Baseline Requirements… Code Signing Certificates », version 3.11.0 du 2026-06-16, §§ 6.2.7.4,
  6.3.2, 4.9.6, définitions — https://cabforum.org/working-groups/code-signing/requirements/ (source :
  https://github.com/cabforum/code-signing, `docs/CSBR.md`)
- [S11] Microsoft, « Time Stamping Authenticode Signatures » (2018) —
  https://learn.microsoft.com/en-us/windows/win32/seccrypto/time-stamping-authenticode-signatures
- [S12] electron-builder, « Code Signing for Windows », « Windows », « AppX » (documentation de la branche principale,
  v27) — https://www.electron.build/docs/features/code-signing ,
  https://www.electron.build/docs/win , https://www.electron.build/docs/appx (source :
  https://github.com/electron-userland/electron-builder, `website/docs/`)
- [S13] Code d'electron-builder 26.15.3 installé dans le dépôt (V) :
  `node_modules/app-builder-lib/out/codeSign/windowsSignAzureManager.js`, `windowsSignToolManager.js`,
  `targets/AppxTarget.js`, `scheme.json`
- [S14] Registre npm, electron-builder (latest 26.15.3 ; next 27.0.0-alpha.9 du 2026-09-26) et electron-updater
  (licence MIT) — https://registry.npmjs.org/electron-builder
- [S15] electron-builder, « Auto Update » — https://www.electron.build/docs/features/auto-update ; source
  `packages/electron-updater/src/NsisUpdater.ts` (vérification `publisherName`)
- [S16] Microsoft, « Free developer registration for individual developers » (2025-08-07) et « Open a developer
  account » (2025-09-17) — https://learn.microsoft.com/en-us/windows/apps/publish/partner-center/open-a-developer-account ;
  blog Windows du 2025-09-10 —
  https://blogs.windows.com/windowsdeveloper/2025/09/10/free-developer-registration-for-individual-developers-on-microsoft-store/
- [S17] SignPath Foundation, conditions (relevé indirect) — https://signpath.org/terms.html ; vérification de
  l'origine des constructions : https://docs.signpath.io/trusted-build-systems/github
- [S18] Certum (relevé indirect) : https://shop.certum.eu/open-source-code-signing-on-simplysign.html ,
  https://shop.certum.eu/open-source-code-signing.html ,
  https://shop.certum.eu/standard-code-signing-in-the-cloud.html ,
  https://support.certum.eu/en/code-signing-required-documents/
- [S19] SSL.com (relevé indirect) : https://www.ssl.com/products/software-integrity/code-signing/iv/ ,
  https://www.ssl.com/guide/esigner-pricing-for-code-signing/ ,
  https://www.ssl.com/products/software-integrity/code-signing/ev/
- [S20] Revendeurs et comparatifs (relevé indirect, 2026) : https://sslinsights.com/digicert-vs-sectigo-code-signing/ ,
  https://www.ssl2buy.com/sectigo-code-signing-certificate.php ,
  https://certera.com/code-signing/digicert-code-signing-certificate , https://my-ssl.com/learn/unknown-publisher-warning
- [S21] DigiCert, « Moving to 459-day validity for public Code Signing certificates » (relevé indirect) —
  https://knowledge.digicert.com/alerts/code-signing-certificates-459-day-validity
- [S22] jsign (Apache 2.0) — https://github.com/ebourg/jsign ; osslsigncode — https://github.com/mtrojnar/osslsigncode
- [S23] Microsoft, FAQ Smart App Control (relevé indirect) —
  https://support.microsoft.com/en-us/windows/security/threat-malware-protection/smart-app-control-frequently-asked-questions
