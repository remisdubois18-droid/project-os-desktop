# Vérification Windows — automatisable vs humain

Ce document sépare, pour la vérification sous Windows, ce qu'une commande peut juger de ce qu'un
humain doit exécuter et juger. Il reprend l'état documenté dans `docs/VERIFICATION_WINDOWS.md` et le
met à jour pour l'assemblage courant. Règles :

- **aucune ligne du tableau humain ne peut être cochée par un script** : la raison est donnée ;
- un résultat automatisé vert ne vaut jamais validation d'une ligne humaine ;
- la recette humaine complète de `docs/VERIFICATION_WINDOWS.md` (option A, sections 0 à 11, écrite
  pour 0.7.0) **n'a jamais été exécutée** ; elle sert de matière à cette liste, à relire avec la
  version courante — les écrans peuvent avoir changé depuis 0.7.0 ;
- la recette d'agent `docs/RECETTE_WINDOWS_AGENT.md` et ses outils
  `docs/RECETTE_WINDOWS_OUTILS.md` couvrent déjà la partie exécutable par un agent ; cette liste garde
  ce qui reste humain (oreille, Office, micro, presse-papiers, pare-feu, deux PC) et le jugement
  final.

## a) Automatisable

Tout ce tableau se lance depuis la racine du dépôt, sous PowerShell. Pour `npm`, utilisez
`npm.cmd`. Environnement requis hors des lanceurs : `D:\Git\usr\bin` dans le `PATH` et
`ELECTRON_RUN_AS_NODE` supprimé (sinon échecs `spawnSync openssl/unzip ENOENT` et e2e non joués —
échec d'environnement, pas du produit).

| Point | Commande ou test existant | Limite honnête |
|---|---|---|
| Types TypeScript (backend + rendu) | `npm.cmd run typecheck` | Les types ne prouvent pas le comportement. |
| Frontières d'architecture | `npm.cmd run lint:boundaries` | Ne prouve pas l'absence de tout couplage non déclaré. |
| Contrôle statique des chevauchements de chantiers | `npm.cmd run lint:overlaps` | Statique : ne détecte pas un chevauchement de données à l'exécution. |
| Licences des dépendances | `npm.cmd run licenses` | Contrôle la liste, pas la conformité juridique. |
| Matrice des formats pris en charge | `npm.cmd run formats:matrice` | Déclaration : ne prouve ni l'ouverture ni la réparation dans Office. |
| Tests unitaires et d'intégration (Vitest) | `npm.cmd test` | Dont `tests/integration/collaboration-l7-preuve.test.ts` (parcours collaboratif complet **en boucle locale**, cinq backend, point HTTP réel local). Des essais sont ignorés sous Windows par nature (POSIX/Linux) ou par choix (épinglage d'un point HTTPS réel, 5 essais sautés — choix MC44-O-2). |
| Parcours e2e Playwright sur l'application construite | `npm.cmd run test:e2e` | Source audio simulée ; aucun Office ; aucun coffre réel ; deux instances d'un **même** poste, jamais deux PC. |
| Suite complète | `npm.cmd run verify` ou `DEVIN-VERIFIER.cmd` | Vert au commit `5aac9c15` sous Windows : sortie 0, 3 097 vitest réussis / 72 ignorés / 0 échec, 108 e2e réussis / 1 ignoré / 0 échec (`docs/coordination/LIVRAISONS.md`, MC117). Rejoué le 2026-10-10 sur la branche de stabilisation (CH-L/CH-P/CH-T) : 3 207 vitest réussis / 72 ignorés / 0 échec, 115 e2e réussis / 1 ignoré / 0 échec. À rejouer sur chaque nouvelle tête. |
| Construction de l'installateur Windows | `npm.cmd run dist:win` | Sous Windows : direct. Sous Linux + Wine : l'installateur se construit (`docs/VERIFICATION_WINDOWS.md`, § Cloud) mais **l'application n'est pas observable sous Wine** — construction ≠ exécution prouvée. |
| Recette automatisée sur poste Windows | `powershell -ExecutionPolicy Bypass -File scripts\windows\verifier-windows.ps1` | Option B de `docs/VERIFICATION_WINDOWS.md` : installe silencieusement puis rejoue les e2e sur l'application installée. Rapportée réussie le 2026-09-30 sur `09cba6d` (1 843 tests, 76 e2e ×2) **avec des corrections locales** — à rejouer sur la tête courante. Ne remplace pas les sections humaines : audio simulé, aucun secret au coffre, ni Word ni Excel, espace à mettre à jour simulé. |
| Contrôle des captures du guide | `node scripts/check-captures.mjs` | Existence, signature image, dimensions, poids, référencement, doublons. **Ne juge pas le contenu** : la relecture reste humaine (`docs/guide/CAPTURES_A_RELIRE.md`). |
| Vérifications du guide | `node docs/guide/verifier-guide.mjs` | Contrôle la forme du guide ; pas le sens ni la lisibilité des images. |
| **À scripter** — contrôle de l'installateur produit (empreinte, taille, somme de contrôle publiée) | `node scripts/split-installer.mjs` produit les morceaux + `assembler-installateur.cmd` ; pas de script dédié « vérifier l'exe » | À scripter si l'équipe veut un contrôle reproductible de l'artefact distribué. |
| **À scripter** — désinstallation propre (fichiers et clés retirés) | aucune couverture connue | À scripter si requis ; l'option B laisse l'application installée. |

## b) Humain obligatoire

| Point | Pourquoi l'automatisation ne peut pas le juger | Référence |
|---|---|---|
| **Installateur sur un Windows réel** | Wine construit l'exe mais ne l'exécute pas de façon observable ; l'installation silencieuse de l'option B ne croise ni SmartScreen (« Exécuter quand même », installateur non signé) ni le remplacement d'une version installée ni l'expérience du menu Démarrer. | Option A §1 ; § « session Cloud » |
| **Microsoft Word réel** | L'option B n'ouvre jamais Word. Seul Word réel juge : ouverture sans message de réparation, marqueurs surlignés, « [Valeur absente : …] », métadonnées retirées (Fichier → Informations), relecture d'une modification hors application, ouverture de la version 1 en lecture seule, formats `.dotx` et `.odt`. | Option A §2, §3, §10 (étapes 8–18, 50–53, 58) |
| **Microsoft Excel réel** | Idem : aucun e2e n'ouvre Excel. Seul Excel réel juge : classeur synchronisé ouvert sans réparation, formule conservée (jamais remplacée), mise en forme conservée, export `.xlsx` ouvert sans réparation, `.ods`/`.csv` avec accents corrects, refus d'écraser un fichier existant (écart connu EC-51 : à constater, pas à corriger). | Option A §5, §10 (étapes 21–23, 54–57, 60–62) |
| **PowerPoint réel** (facultatif) | Idem pour `.pptx` : ouverture sans réparation, emplacement rempli. | Option A §10 (étape 59) |
| **Micro réel** | L'option B utilise une **source audio simulée** : elle ne peut pas juger la capture physique, l'icône du micro de Windows (présence, persistance en pause, disparition), ni la qualité à l'oreille à la réécoute. L'accord avant capture, l'indicateur, la pause, l'abandon, la capture interrompue par « Fin de tâche » puis « Conserver la partie enregistrée » sont des faits physiques. | Option A §9 (étapes 38–49) ; décision R-31 |
| **Lecteur réseau réel** | Il faut un vrai partage (lettre réseau ou `\\serveur\partage`) et, pour le verrou, un **second PC** qui voit ce partage : un chemin local ou simulé ne prouve ni le bandeau « Espace rangé dans un dossier réseau » ni le panneau « Espace ouvert sur un autre poste » avec reprise. | Option A §6 (étapes 24–25) |
| **Coffre des secrets Windows** | L'option B **ne garde aucun secret dans le coffre**. Seul un Windows réel avec `safeStorage`/DPAPI prouve : clé enregistrée puis jamais réaffichée, « dans le coffre du poste » après fermeture complète et relance, `secrets.json` sans la clé en clair, effacement. | Option A §7 (étapes 26–30) ; M-4 |
| **Mise à jour d'un espace d'une version précédente** | L'option B **simule** l'espace à mettre à jour. Seul un espace réellement créé par une version antérieure prouve la sauvegarde de sécurité dans `files\backup\auto`, la fenêtre de progression, les « N évolutions de la structure des données » et l'ouverture finale. | Option A §0, §8 (étapes 31–37) |
| **Deux PC physiques** | Deux instances locales partagent pile réseau, disque et horloge : elles ne prouvent ni le LAN réel (pare-feu, résolution, MTU) ni le HTTPS + certificat autosigné + épinglage SHA-256 entre machines, ni des systèmes de fichiers distincts. | `docs/VERIFICATION_DEUX_PC.md` (18 étapes) |
| **Captures du guide** | Le contrôle automatique juge le format et le référencement, jamais la lisibilité, le cadrage ni l'exactitude des données d'exemple. | `docs/guide/CAPTURES_A_RELIRE.md` |
| **ICS dans un agenda réel** (facultatif) | L'échéance « journée entière » doit apparaître dans la Calendrier de Windows ou Outlook. | Option A §4 (étapes 19–20) |
| **Écarts à constater** | Plusieurs étapes demandent explicitement de **noter** le comportement réel (icône micro en pause ; relecture après modification Excel ; nombre d'emplacements `.odt`/`.pptx` ; message de remplacement EC-51) : le verdict est humain. | Option A §9–10 (étapes 44, 57, 58, 59, 62) |

## c) Checklist humaine — ordre réel d'exécution

Exécutez les lignes dans l'ordre. Chaque ligne : action, résultat attendu, verdict. Prérequis déjà
obtenus par la partie automatisable : `npm.cmd run verify` vert sur le commit vérifié, installateur
`Project-OS-Setup-<version>.exe` construit sur ce commit (`npm.cmd run dist:win`).

| # | Action | Résultat attendu | Verdict |
|---|---|---|---|
| 1 | Installer `Project-OS-Setup-<version>.exe` sur le PC cible ; si « Windows a protégé votre ordinateur » : **Informations complémentaires → Exécuter quand même** | Installation dans votre profil, sans droits administrateur ; aucun espace existant touché | ☐ PASS ☐ FAIL |
| 2 | Lancer « Project OS » depuis le menu Démarrer ; menu **Aide → À propos de Project OS** | Écran d'accueil (ou espace rouvert) ; la version affichée est celle du commit construit | ☐ PASS ☐ FAIL |
| 3 | Créer un espace de recette neuf ; créer un projet, une action, la passer en « En cours » ; fermer complètement puis relancer | Espace rouvert automatiquement ; l'action est toujours « En cours » ; l'historique montre les deux faits | ☐ PASS ☐ FAIL |
| 4 | Word : importer `exemple-methode-documentaire.json` et un modèle `.docx` à marqueurs `{{projet}}`/`{{redacteur}}` ; publier ; générer un document ; « Ouvrir pour modifier » | **Word s'ouvre** sans message de réparation ; valeurs remplies ; « [Valeur absente : Document — Rédacteur] » surligné | ☐ PASS ☐ FAIL |
| 5 | Word : modifier le document, enregistrer, fermer, revenir ; rouvrir la version 1 | Version 2 « Modifiée hors application » avec écart présenté (sans correction automatique) ; la version 1 s'ouvre **en lecture seule** | ☐ PASS ☐ FAIL |
| 6 | Word : « Bibliothèque générique » → modèle ajouté, associé, publié, généré ; Fichier → Informations dans Word | Ouverture **sans message de réparation** ; propriétés sans auteur ni société | ☐ PASS ☐ FAIL |
| 7 | Excel : classeur `suivi-essai.xlsx` (formule + gras) ; connexion « Tableur d'échange » ; analyser, appliquer ; rouvrir dans Excel | Aucun message de réparation ; référence et statut à jour ; **formule conservée** ; gras conservé | ☐ PASS ☐ FAIL |
| 8 | Excel : exporter une vue en `.xlsx`, `.ods`, `.csv` et ouvrir chacun ; retenter l'export `.xlsx` sur le même nom | Excel sans réparation ; `.csv` : accents corrects ; le remplacement est **refusé** et le fichier existant intact (écart connu EC-51 : noter le message) | ☐ PASS ☐ FAIL |
| 9 | (Facultatif) Formats `.dotx`, `.odt`, `.pptx` : importer, relier, publier, générer, ouvrir | Chaque format s'ouvre dans le logiciel correspondant sans réparation ; noter le nombre d'emplacements détectés | ☐ PASS ☐ FAIL ☐ NON FAIT |
| 10 | Micro : rédiger la notice, accorder l'enregistrement (case cochée), démarrer, parler, pause, reprise, « Arrêter et conserver » ; réécouter le `.webm` dans Edge ; tester « Abandonner » puis capture interrompue par « Fin de tâche » | Aucune capture sans accord ; indicateur + icône micro de Windows pendant la capture ; pause sans son à la réécoute ; abandon sans fiche ; « Capture interrompue » avec « Conserver la partie enregistrée » audible ; **noter si l'icône micro persiste en pause** | ☐ PASS ☐ FAIL |
| 11 | Lecteur réseau : créer un espace sur le partage depuis le PC 1 ; « Fin de tâche » pour laisser le verrou ; ouvrir le même espace depuis le PC 2 qui voit le partage | Bandeau « dossier réseau » ; panneau « Espace ouvert sur un autre poste » (nom du PC 1) ; « Reprendre l'espace sur ce poste » inactif avant la case cochée ; « Reprise de l'espace » au journal | ☐ PASS ☐ FAIL ☐ PAS DE PARTAGE |
| 12 | Coffre : « Fournisseurs » → OpenAI → « Nouvelle clé » (valeur d'essai) ; fermer complètement, relancer ; ouvrir `%APPDATA%\Project OS\secrets.json` ; effacer la clé | « Clé enregistrée » puis jamais réaffichée ; « dans le coffre du poste » après relance ; la clé **introuvable** dans `secrets.json` ; « Aucune clé » après effacement. (Écart à signaler si « chiffrement des secrets non disponible sur ce poste ».) | ☐ PASS ☐ FAIL |
| 13 | (Si un espace d'une version précédente existe) Ouvrir une **copie** de cet espace avec la version vérifiée | Fenêtre « Mise à jour de l'espace » : sauvegarde de sécurité dans `files\backup\auto`, progression, « N évolutions de la structure des données » ; ouverture complète ; jamais sur l'original | ☐ PASS ☐ FAIL ☐ NON FAIT |
| 14 | Deux PC : exécuter `docs/VERIFICATION_DEUX_PC.md` en entier (18 étapes : installation, épinglage HTTPS réel, jonction, écritures dans les deux sens, invitée, pièce jointe, fusion du brouillon, CONFLICT, coupure réseau, point arrêté/relancé, moteur local auto-testé puis transcription **hors ligne**, partages de transcription et d'audio, conservation portée et arrêts, propositions extraites publiées) | Toutes les étapes de la recette à PASS | ☐ PASS ☐ FAIL |
| 15 | Captures du guide : relire les dix lignes de `docs/guide/CAPTURES_A_RELIRE.md` et juger chaque point de relecture | Chaque capture jugée lisible, cadrée et exacte (ou écart noté pour la coordination) | ☐ PASS ☐ FAIL |
| 16 | (Facultatif) Agenda ICS : connecter « Agenda (ICS) », synchroniser, ouvrir le fichier dans Calendrier/Outlook | L'échéance apparaît en « journée entière » à la bonne date | ☐ PASS ☐ FAIL ☐ NON FAIT |

**Transmettre à la coordination** : les numéros de ligne en FAIL avec le message exact (une capture
suffit), les notes des étapes 8, 9, 10 (comportements à constater), et le verdict global. Une ligne
FAIL bloque la conclusion « vérifié sous Windows » ; « NON FAIT » et « PAS DE PARTAGE » ne valent
pas PASS — le point reste ouvert.
