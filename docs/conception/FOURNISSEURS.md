# Fournisseurs remplaçables — connecteurs vers des outils, audio et transcription, assistants IA (R-04, R-18, R-19)

Tenu par la coordination. Créé le 2026-09-27, mis à jour le 2026-09-28. Sources : `docs/coordination/reponses/REP-20260927-2150-R-04.md`,
`REP-20260927-2150-R-18.md`, `REP-20260927-2150-R-19.md`, puis `REP-20260928-0615-R-23.md` (partielle),
`REP-20260928-0615-R-26.md`, `REP-20260928-0615-R-27.md`. **Rien de ce document n'est implémenté** au-delà de l'état
décrit en section 2. Aucun fournisseur n'est imposé ; la liste de la section 4.3 est une liste d'intégration révisable.

## 1. Besoins confirmés par le propriétaire

- **R-18** : connecteurs **par fichiers et** connexions à des **outils** ; architecture extensible. **Précisé le
  2026-09-28 (R-26)** : « tous » = **plateforme extensible et catalogue de connecteurs** couvrant toutes les familles
  d'outils, standards et modules ajoutables **sans modifier le cœur** ; catalogue initial concret (messagerie,
  agendas, fichiers, connaissance, gestion de projet, développement) à capacités explicites (import, export,
  synchronisation, conflits, authentification selon les API) ; ajouter un outil reste possible ; comptes choisis dans
  l'application ; aucun identifiant nécessaire pour concevoir et tester (serveurs simulés) ; **un connecteur non testé
  n'est jamais affiché fonctionnel**.
- **R-04** : engager l'**audio et la transcription**. Ne pas figer un fournisseur. **Précisé partiellement le
  2026-09-28 (R-23)** : transcription **locale et externe, au choix** ; moteurs substituables et réglages de
  confidentialité. **Précisé le 2026-09-28 (R-31)** : accord **avant de commencer l'enregistrement** et accord
  **distinct avant tout envoi de l'audio à un moteur externe** ; choix **tracés** ; informations utiles **visibles**
  pour les personnes concernées ; **espace de réglages** où le **responsable de l'espace** définit **séparément** les
  durées de conservation de l'audio et de la transcription, puis les consulte et les applique ; durées personnalisées
  conformes aux obligations applicables et **justifiées par la finalité** ; **aucun « minimum légal » universel codé** ;
  l'application aide au paramétrage sans prétendre garantir seule la conformité de tous les secteurs ; **aucun
  enregistrement ni envoi externe par défaut** ; l'accord de l'utilisateur de Project OS ne remplace pas les
  obligations envers les participants enregistrés.
- **R-19** : application **complète sans IA obligatoire** ; assistants **facultatifs**, intégration « prête à
  brancher », **fournisseur choisi par l'utilisateur**. **Précisé le 2026-09-28 (R-27)** : « les plus connus » ; aucune
  version de modèle figée (liste dynamique si possible, saisie explicite en complément, matrice de capacités) ; réglage
  du fournisseur et du modèle, test de connexion, clés dans le coffre du poste, données envoyées explicites, coûts et
  limites présentés ; aucune dépendance du produit à l'IA.
- Principes conservés : aucune dépendance obligatoire à un serveur, un cloud, un abonnement ou une IA pour les
  fonctions essentielles (D-07, D-08) ; toute proposition qui modifie l'état officiel exige une validation humaine.

## 2. État actuel du code (vérifié le 2026-09-27 ; mis à jour le 2026-09-28 à l'intégration de M, `e716b89`, puis de sa mission 2, `f523345`)

- **2026-09-28, mission 2 de M (ADR-0018)** : module `recordings` (accords, import d'un audio, conservation séparée
  sans durée par défaut), transcription externe par `providers.transcribe` avec jeton d'accord à usage unique,
  extraction d'actions en propositions ; capture du micro et moteur local : plus tard.

- **2026-09-28** : P1, P2 et P5 intégrés (chantier M, ADR-0016) : catalogue des fournisseurs et des connecteurs,
  coffre par `ctx.secrets` (secret lié à son origine et, pour WebDAV, à l'identifiant : jamais envoyé ailleurs, « à
  ressaisir » sinon), transport HTTP unique borné, connecteur WebDAV (CSV, XLSX, ICS), politique d'écriture RC-04,
  assistants par protocole avec aperçu confirmé et propositions ; transcription « conçue » seulement (P3, P4 à venir,
  R-31). Le texte ci-dessous décrit l'état au 2026-09-27.
- Connecteurs par fichiers (UC-39) : tableur d'échange CSV ou XLSX bidirectionnel, agenda ICS sortant ; système
  maître par champ, conflits tranchés, analyse sans écriture. Aucun connecteur réseau.
- Réunions (UC-29 à UC-35) : comptes rendus saisis, propositions validées par un humain. Aucun enregistrement audio,
  aucune transcription.
- Aucun assistant IA, aucun fournisseur de modèle.
- Extensions déclaratives seulement (voir `EXTENSIONS_CODE.md`).

## 3. Architecture commune proposée : un contrat par capacité, des fournisseurs interchangeables

- **Capacités** : « connecteur d'outil », « enregistrement audio », « transcription », « assistant ». Chaque capacité a
  un contrat stable dans le noyau (entrées, sorties, erreurs, consentements requis), comme `DocumentFormatAdapter`
  pour les documents.
- **Fournisseurs** : implémentations interchangeables d'une capacité, fournies avec l'application ou par une extension
  (exécution isolée et permissions explicites : `EXTENSIONS_CODE.md`). L'utilisateur choisit le fournisseur, peut le
  remplacer ou le désactiver sans perdre les données de base (UC-40, parcours « Extension » de `USE_CASES.md`).
- **Local ou externe** : chaque fournisseur déclare s'il envoie des données hors du poste, lesquelles et où ;
  l'écran le dit avant activation ; rien n'est envoyé sans consentement.
- **Comptes et secrets** : identifiants des services externes gardés dans le coffre du système (jamais dans l'espace
  ni dans le dépôt), par utilisateur.
- **Écritures dans l'état officiel : deux régimes distincts** (résolution technique de cohérence du 2026-09-28,
  section 3.1) — les sorties d'IA restent des propositions validées par un humain (D-08) ; les connecteurs et
  automatismes non IA agissent par permission et politique explicites, via le noyau.

### 3.1 Portée de D-08 et régime des écritures (résolution technique de cohérence, 2026-09-28)

La version du 2026-09-27 de ce document appliquait « uniquement des propositions validées humainement » à toute
écriture d'un fournisseur. C'était une généralisation de D-08 au-delà de sa portée ; elle aurait limité des
connecteurs, imports et automatismes explicitement configurés par l'utilisateur. Relecture de la portée exacte :

- **D-08** : « Toute proposition **IA** qui modifie l'état officiel exige validation humaine ». **ADR-0005** met à
  disposition un mécanisme générique de propositions (réunion, import, IA) ; il ne rend pas ce mécanisme obligatoire
  pour toute écriture. Les connecteurs par fichiers actuels (UC-39) écrivent déjà après analyse et confirmation de
  l'utilisateur, via le noyau, avec historique.
- **Sorties d'IA** (assistants, transcription résumée, extraction automatique d'actions) : **propositions** soumises
  à validation humaine, source et auteur de la validation conservés (D-08, inchangé).
- **Connecteurs, imports et automatismes non IA configurés par l'utilisateur** : **actions autorisées** par une
  permission (catalogue R-21) et une **politique explicite** de la connexion (sens, système maître par champ, types
  d'objets et champs concernés, fréquence) ; exécutées **par le noyau** (mêmes contrôles de droits, de révision et de
  validation de la méthode qu'une saisie), **tracées** dans l'historique avec le connecteur et le compte,
  **réversibles quand c'est possible** (lot annulable, copie de la version précédente d'un fichier), et avec
  **confirmation des opérations sensibles** (suppressions, écrasement d'une valeur modifiée des deux côtés, envoi de
  données hors du poste pour la première fois, élargissement du périmètre).
- Aucune interdiction métier n'est ajoutée : un utilisateur peut aussi choisir, pour un connecteur, de passer par des
  propositions à valider ; c'est une option de la politique, pas une règle.

## 4. Par capacité

### 4.1 Connecteurs d'outils (R-18, R-26)

Même moteur que les connecteurs par fichiers (correspondances, maître par champ, conflits tranchés, analyse sans
écriture, reprise), avec un **transport** par connecteur. Un connecteur est un **module ajoutable** (fourni avec
l'application ou par une extension exécutable, `EXTENSIONS_CODE.md`) qui déclare ses capacités ; le cœur ne change
pas pour en ajouter un.

**Capacités déclarées par connecteur** : import ; export ; synchronisation (sens, maître par champ) ; détection et
arbitrage des conflits ; authentification (aucune, identifiant et mot de passe d'application, jeton, OAuth 2.0 selon
l'API) ; objets échangés (messages, événements, fichiers, pages, tâches, tickets…) ; limites (quotas, pagination).

**État affiché** (jamais « fonctionnel » sans test) : `conçu` → `testé sur serveur simulé` (test automatisé du dépôt)
→ `vérifié sur un compte réel` (recette consignée). Seul un connecteur au moins testé sur serveur simulé peut être
activé ; l'écran montre l'état.

**Catalogue initial proposé** (concrétisation révisable ; standards d'abord, puis API d'outils répandus) :

| Famille | Par standard (priorité) | Outils répandus (API propre, ensuite) | Objets |
|---|---|---|---|
| Messagerie | IMAP, SMTP | Microsoft 365 (Graph), Gmail | messages → actions, décisions, pièces |
| Agendas | CalDAV, iCalendar (ICS, déjà en export) | Microsoft 365 (Graph), Google Agenda | réunions, échéances, jalons |
| Fichiers | WebDAV (dont Nextcloud) | OneDrive, SharePoint, Google Drive, Dropbox | documents et pièces, versions |
| Connaissance | — | Confluence, Notion, wikis à API | pages ↔ documents, comptes rendus |
| Gestion de projet | CSV, XLSX (déjà en place) | Jira, Trello, Planner, GitLab et GitHub (tickets) | tâches, jalons, statuts |
| Développement | Git (dépôts) | GitHub, GitLab | tickets, demandes de fusion, versions |
| Contacts, annuaires | CardDAV, LDAP | Microsoft 365, Google | personnes, ressources (avec R-21) |

Le catalogue est une liste de départ, pas une limite ; son ordre de réalisation est fixé par le chantier au lot P2,
standards d'abord (un standard couvre plusieurs outils). Pour la sortie (R-30) : plateforme extensible et catalogue
initial **vérifié**, pas l'ensemble des outils existants.

### 4.2 Audio et transcription (R-04, R-23, R-31)

Enregistrement local facultatif et visible (UC-30) ; transcription par un **moteur substituable** choisi par
l'utilisateur : **local** (sans envoi) **ou externe** (avec envoi annoncé), confirmé le 2026-09-28. Contrat commun
aux moteurs (audio en entrée, segments horodatés, langue, locuteurs si disponibles, erreurs, données envoyées
déclarées). **Réglages de confidentialité** : moteur, envoi externe autorisé ou non, accord requis, durée de
conservation de l'audio et de la transcription. Règles décidées le 2026-09-28 (R-31, section 1) ; mise en œuvre
proposée (choix réversibles de la coordination) :

- **Accord d'enregistrement** : demandé à l'utilisateur qui lance l'enregistrement, pour une réunion donnée, après
  affichage des informations (finalité, moteur prévu, conservation en vigueur, personnes à informer) ; rien n'est
  enregistré sans cet accord ; l'enregistrement en cours reste visible.
- **Accord d'envoi externe** : distinct, demandé **à chaque envoi** à un moteur externe (fournisseur, données
  envoyées, localisation si le fournisseur la déclare) ; un moteur local n'envoie rien.
- **Traçabilité** : chaque accord, refus, envoi et application de la conservation est un événement d'historique
  (qui, quand, pour quelle réunion, avec quels réglages).
- **Informations aux personnes concernées** : notice que l'organisation rédige et adapte ; l'application en fournit
  les champs (finalité, responsable, conservation, moteur interne ou externe, contact), l'affiche avec la réunion et
  rappelle qu'elle doit être communiquée aux participants ; elle n'en fournit pas le texte juridique.
- **Conservation** : deux réglages distincts (audio, transcription), **sans durée par défaut** (« non définie »,
  rappel au responsable) ; justification associée à chaque durée ; application **explicite** avec aperçu de ce qui sera
  supprimé et trace ; application automatique seulement si le responsable l'active ; aucune valeur réglementaire
  codée ; l'écran rappelle que les obligations dépendent de l'usage et du secteur.
- **Responsable de l'espace** : compte qui détient la capacité « régler et appliquer la conservation » du catalogue
  des permissions (chantier K) ; aucun rôle imposé ; en mode individuel, le propriétaire de l'espace.

**Moteur local livré (décision R-34 du 2026-09-29)** : l'installateur final contient le moteur et au moins un modèle
de transcription utilisable hors ligne, sans téléchargement après l'installation. Les candidats sont d'abord évalués
(mission 3 de M) et présentés au propriétaire avec, pour chacun : taille ajoutée à l'installateur, besoins en
processeur et en mémoire, GPU éventuel, vitesse, qualité en français, fonctionnement sous Windows, licences du
programme et du modèle ; aucun plafond de ressources n'est fixé à sa place ; le propriétaire choisit ; sans compromis
acceptable, les options lui sont présentées avant tout changement de l'exigence. **Précisé le 2026-09-29
(REP-20260929-1200-R-34)** : le modèle livré est utilisable hors ligne sur un ordinateur Windows bureautique courant,
sans GPU dédié ; le choix ne se fait pas sur les seules mesures Linux : l'évaluation est complétée sur un poste Windows
représentatif (notamment 8 Go de mémoire, processeur sans AVX-512), avec de vrais enregistrements de réunions en
français, même corpus et même méthode pour tous les candidats (qualité, durée, mémoire maximale, charge du processeur,
effet sur les applications bureautiques utilisées en même temps, taille de l'installateur, fonctionnement sans
téléchargement) ; résultats, limites et recommandation argumentée présentés avant l'intégration. Le résumé ou
l'extraction d'actions par une IA produisent des propositions (D-08).

**Mise en œuvre (CH-58/CH-T, livrée le 2026-10-10, choix réversible)** : le moteur embarqué est
**sherpa-onnx** (Apache-2.0, runtime ONNX MIT) avec **Whisper « small » int8** (MIT) et le VAD **Silero** (MIT) —
recommandation de l'évaluation de la mission 3 de M. Le fournisseur `transcription-local` (protocole
`local-sherpa`) n'a ni adresse ni clé : l'auto-test du moteur remplace le test de connexion (présence des fichiers,
chargement, inférence sur un silence généré) et l'activation exige son succès plus l'accord. Chaque transcription
suit le même accord tracé à usage unique que l'envoi externe, avec la destination « ce poste (moteur embarqué,
aucune donnée envoyée) » ; l'audio est décodé dans l'écran (WAV 16 kHz mono), confiné dans
`files/recordings/.local-stt/` le temps de l'inférence et toujours effacé ; l'exécution est isolée dans un processus
de travail borné (une transcription à la fois, 4 h/460 Mio max, délai réglable). L'installateur embarque runtime et
modèles (`resources/engine/`, `extraResources` ; Windows x64 — autres plateformes non embarquées). **Limite** : la
qualité et la vitesse en français sur poste bureautique représentatif restent à mesurer en recette (R-34) ; le
modèle retenu peut changer sans casser le contrat (modèle substituable).

### 4.3 Assistants IA (R-19, R-27)

Assistants Projet, Réunion, Administration (UC-41), **désactivés par défaut**, réponses sourcées quand c'est
possible ; leurs sorties qui modifieraient l'état officiel sont des **propositions validées** (D-08).

**Liste d'intégration** (concrétisation technique révisable, 2026-09-28) : OpenAI, Anthropic Claude, Google Gemini,
Mistral, Microsoft Azure/Foundry, xAI/Grok, DeepSeek ; en local : Ollama, LM Studio ; **adaptateur générique** pour
toute API compatible.

- **Adaptateurs par protocole** : API compatible OpenAI (couvre aussi les points d'accès compatibles déclarés par
  Mistral, xAI, DeepSeek, Ollama, LM Studio et d'autres, à vérifier par fournisseur), API Anthropic, API Gemini, API
  Azure ; chaque fournisseur est une **description** (point d'accès, authentification, liste des modèles, capacités),
  pas du code dans le cœur.
- **Modèles jamais figés** : liste lue auprès du fournisseur quand son API le permet, saisie explicite en complément ;
  **matrice de capacités** par modèle (texte, entrées d'images ou de sons, appels d'outils, contexte, sorties
  structurées), déclarée ou mesurée, jamais supposée.
- **Réglages** : fournisseur, modèle, **test de connexion**, clés dans le **coffre du poste** (jamais dans l'espace ni
  le dépôt), **données envoyées** affichées avant l'envoi, **coûts et limites** présentés à partir des informations du
  fournisseur ou saisis (jamais inventés ; « inconnu » si non disponible).
- **Tests** : serveurs simulés par protocole, sans clé réelle ; un fournisseur est « vérifié » seulement après une
  recette avec un compte réel fourni par l'utilisateur.
- Documentation de référence transmise par le propriétaire : voir `REP-20260928-0615-R-27.md`.

## 5. Plan de livraison proposé (sans date)

| Lot | Contenu | Précondition |
|---|---|---|
| P1 | Contrats de capacités et registre de fournisseurs ; coffre des secrets ; politique et permissions des écritures (section 3.1) ; écran de choix et de consentement | ce document |
| P2 | Connecteurs d'outils : transport réseau, serveurs simulés de test, premiers connecteurs du catalogue (standards d'abord) | P1 (R-26 répondue) |
| P3 | Audio : enregistrement local, accords tracés, notice aux participants, réglages de conservation consultables et appliqués (section 4.2) | P1 (R-23, R-31 répondues) ; capacité de conservation au catalogue de K |
| P4 | Transcription : un moteur local et un moteur externe, substituables | P3 (choix du moteur confirmé, R-23) |
| P5 | Assistants : contrat, adaptateurs par protocole, liste de modèles, test de connexion, matrice de capacités, propositions validées | P1 (R-27 répondue) |

**Relance nécessaire** : chantier « Fournisseurs » (P1, puis P2 et P5 ; P3 et P4 selon R-31). État au 2026-09-28 vers
09:4xZ : P1, P2 et P5 livrés sur la branche du chantier M (mission 1), non intégrés (relance 1 en cours) ; P3 et P4
non commencés.
