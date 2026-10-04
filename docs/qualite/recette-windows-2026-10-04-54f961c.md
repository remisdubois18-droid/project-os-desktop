<!-- Rapport de recette Windows transmis par le propriétaire le 2026-10-04 (fichier RAPPORT.md de son dossier `outputs\recette-windows-54f961c`), reproduit sans modification de fond par la coordination. Seule retouche : le nom du compte Windows est remplacé par `<compte>` (6 occurrences). Les liens relatifs (journaux, captures, fichiers) visent le dossier local du propriétaire et ne sont pas publiés ici. Suites de la coordination : `docs/qualite/recette-windows-2026-10-04-suites.md`. -->

# Recette Windows de Project OS Desktop — 4 octobre 2026

**Verdict : ÉCART. La recette n'est pas entièrement validée.** Les contrôles ont réellement été exécutés sur ce PC Windows. Après accord explicite du propriétaire, l'installation 0.8.0 a remplacé 0.7.0 le 4 octobre à 15:09. Les 98 parcours sur l'application installée sont terminés : **96 réussis, 1 échoué, 1 ignoré**, comme sur les sources et le paquet. Les autres échecs initiaux restent ouverts. La préparation de la transcription est terminée ; la mesure refuse de commencer avec le réseau actif.

## Révision et protection des données

| Élément | Valeur constatée |
|---|---|
| Dépôt | https://github.com/remisdubois18-droid/project-os-desktop.git |
| Branche testée | `claude/cool-curie-c6snmd` |
| Commit exact | `54f961c268ab558e5f9e13f4c469190a6be48467` |
| Version | `0.8.0` dans `package.json`, paquet construit, installation et interface |
| État de main récupéré | `a168adf8427a559e741becfef18a616d7f05581e` : conception, pas l'application |
| Copie de travail | `C:\Users\<compte>\Documents\Codex\2026-10-04\files-pasted-by-the-user-tu\work\project-os-desktop-recette` |
| Rapport et preuves | Ce dossier `outputs\recette-windows-54f961c`, hors fichiers suivis |

Un clone Git ordinaire neuf a été utilisé, sans worktree. L'authentification GitHub existante a permis la récupération. Aucune clé n'a été demandée ou révélée. Aucun fichier AGENTS.md applicable n'a été trouvé. CLAUDE.md, README.md, DEVELOPMENT.md, VERIFICATION_WINDOWS.md, AUTOMATISATION.md, RECETTE_WINDOWS_AGENT.md, les outils de recette et les registres/revues de coordination pertinents ont été lus, ainsi que les trois scripts Windows avant exécution. Les preuves antérieures de septembre portent sur d'autres révisions et ne sont pas comptées comme des réussites de cette recette.

Les profils, espaces et fichiers temporaires ont été dirigés vers `work\recette-isolee`. Aucun espace personnel ni sauvegarde personnelle n'a été ouvert, copié ou migré. La présence du profil habituel a seulement été vérifiée, sans lire son contenu : `%APPDATA%\Project OS` était absent avant et après les premiers contrôles et après l'installation autorisée. L'installation est restée en **0.7.0 pendant la première phase**, puis a été remplacée par **0.8.0 après accord explicite**. Les versions ont été lues dans `resources\app.asar` sans lancer l'application sur ses données personnelles ; les propriétés de l'exécutable donnent la version Electron, pas celle du produit.

Les seuls binaires de l'ancienne installation ont été copiés dans `work\recette-isolee\ancien-007\application` pour créer des données fictives. Leur commit n'est pas connu. Empreinte SHA-256 de l'ancien `app.asar` : `BDBCBC5AA3A83046846076725FA92711FE8803F747556D51674EA8030B198655`.

Le code applicatif, les tests, dépendances déclarées et fichiers de verrouillage n'ont pas été modifiés. Les pilotes supplémentaires sont hors du clone. `git diff --exit-code` donne 0 et `git status --porcelain` est vide : voir [integrite-finale.json](journaux/integrite-finale.json). Aucun rapport n'a été poussé ou publié ; aucune recette nocturne n'a été programmée. Les instances de l'application, Word et Excel lancées par la recette ont été fermées par leurs numéros de processus propres : [preuve de fermeture](journaux/fermeture-instances-recette.json).

## Poste effectivement testé

| Élément | Configuration |
|---|---|
| Windows | Windows 10 Famille 64 bits, 22H2, build 10.0.19045 |
| Langue / fuseau | fr-FR / Europe-Paris ; heures des journaux en +02:00 |
| Processeur | AMD Ryzen 7 5800X, 8 cœurs, 16 fils ; AVX et AVX2 disponibles, AVX-512 absent |
| Mémoire | 32 Gio ; aucun réglage de démarrage ou limitation mémoire |
| Stockage | C: SSD NVMe 1 To, environ 168 Gio libres au début ; disque SATA HDD 1 To également présent |
| Alimentation / protections | Secteur, mode Utilisation normale, Windows Defender conservé |
| Git | 2.55.0.windows.3, `D:\Git\cmd\git.exe` |
| Node / npm | v24.21.0 / 11.19.0 ; Node satisfait `engines >=22.13` et la recommandation 24 du dépôt |
| PowerShell | Hôte 7.6.5 ; lanceurs du dépôt exécutés avec Windows PowerShell 5.1.19041.7725 |
| Office | Word, Excel, PowerPoint 16.0.17932.21000, ProPlus2024Volume |
| Documents | `C:\Users\<compte>\Documents`, sans redirection OneDrive constatée |
| Micro relevé | Seulement les périphériques virtuels Steam Streaming ; aucun micro physique confirmé |

Les processus Electron et Office ont été réellement lancés sur Windows, pas dans une simulation Linux. Le contexte isolé des commandes avait d'abord un autre compte et un accès réseau limité ; les opérations nécessaires ont été exécutées dans le contexte autorisé de l'utilisateur. Aucune modification globale de Git `safe.directory`, ni désactivation TLS ou des protections Windows.

## Résultats des étapes

Les nombres de la table désignent des tests, pas des fichiers. Les relances ciblées répètent une partie des tests : elles ne doivent pas être additionnées au premier passage.

| Étape exécutée | Réussis | Échoués | Ignorés | Code / durée | Preuve |
|---|---:|---:|---:|---|---|
| Dépendances reproductibles `npm ci --no-audit --no-fund` | OK | — | — | 0 / 7 s | verification-windows.txt |
| Types `npm run typecheck` | OK | — | — | 0 / 6 s | verification-windows.txt |
| Frontières `npm run lint:boundaries` | OK | — | — | 0 / 1 s | verification-windows.txt |
| Unitaires/intégration, passage initial | 2 614 | 7 | 48 | 1 / 361,95 s | sources-sortie-tests.txt |
| Relance des cinq fichiers en échec, un worker | 111 | 5 | 0 | 1 / environ 70 s | retest.txt et retest.json |
| Parcours Electron sur les sources | 96 | 1 | 1 | 1 / 7,7 min | e2e-sources.txt |
| Relance isolée de sync-move-leave | 0 | 1 | 0 | 1 | e2e-retest.txt |
| Construction installateur Windows | OK | — | — | 0 / environ 59 s | construction.txt |
| Parcours sur `release\win-unpacked` | 96 | 1 | 1 | 1 / 6,2 min | e2e-paquet.txt |
| Installation silencieuse autorisée | OK | — | — | 0 / 12,1 s | installation-exit.json |
| Parcours sur application installée | 96 | 1 | 1 | 1 / 7,1 min | e2e-installee.txt et e2e-installee-exit.json |
| Version installée et écran d'accueil isolé | OK | — | — | 0 | application-installee.json et interface-installee.json |
| Suite complémentaire qualité | 13¹ | 18 | 1 | 1 / 53 s | qualite.txt |
| Relance qualité de quatre fichiers | 4 | 17 | 0 | 1 / 17,5 s | qualite-retest.txt |
| Relance isolée parcours5-extension | 0 | 1 | 0 | 1 | parcours5-retest.txt |
| Chevauchements statiques `npm run lint:overlaps` | OK | — | — | 0 | frontieres-chevauchements.txt |
| Licences `npm run licenses` | OK | — | — | 0 | licences.txt |
| Portefeuille : quatre tailles explicitement activées | 4 | 0 | 0 | 0 / 429,73 s | portefeuille.txt |
| Reprise du portefeuille avec tableaux visibles | 4 | 0 | 0 | 0 / 412,25 s | portefeuille-mesures.txt |

¹ La suite qualité contient un test marqué `test.fail()` qui reproduit l'anomalie connue QA-04. Il compte dans les résultats acceptés du testeur parce que son échec était attendu ; cela ne prouve pas que le défaut fonctionnel a disparu.

Le script documenté a été réellement exécuté avec son option existante `-SansInstallateur`, après le refus d'autorisation de son mode avec remplacement. Il s'arrête au premier échec, pendant les tests unitaires : son [verification-windows.txt](journaux/verification-windows.txt) est donc **en échec**. Les autres contrôles ont ensuite été exécutés séparément pour continuer le travail indépendant. Aucun texte « toutes les vérifications ont réussi » n'a été ajouté.

Les 48 tests ignorés du premier passage sont conservés comme ignorés, notamment les essais LibreOffice réels limités à Linux et le benchmark désactivé par défaut. Le benchmark a ensuite été activé et exécuté. Le parcours Electron ignoré est celui réservé à Linux et à un utilisateur distinct du point. Le parcours qualité ignoré concerne la sémantique Unix d'arrêt par signal. Ces exclusions ne sont pas des réussites Windows.

Les chevauchements ont 0 bloquant nouveau, 0 bloquant connu, **47 sujets de revue** ; seule l'analyse statique a été exécutée. Les licences des cinq composants embarqués sont MIT. Les 286 paquets de développement ne sont pas déclarés distribués par ce contrôle.

## Échecs et diagnostic

### Tests unitaires et intégration

Le premier passage comporte 252 fichiers : 244 réussis, 5 en échec, 3 ignorés. La relance porte sur les mêmes cinq fichiers sans changement de code, avec `--maxWorkers=1`, et les mêmes limites de temps : 116 tests, 111 réussis et 5 échoués.

| Test | Observation exacte / relance | Interprétation prudente |
|---|---|---|
| extensions-code, vers ligne 390 | 500 appels : délai 20 000 ms dépassé ; passe avec un worker | Sensibilité à la concurrence/au disque. Le passage initial n'est pas validé rétrospectivement. |
| extensions-writes, vers ligne 692 | Épuisement : délai 20 000 ms dépassé ; passe avec un worker | Même limite ; environnement de charge, pas une preuve que le scénario initial était réussi. |
| point-package:85 | Arrêt SIGTERM : attendu `0`, reçu `null` ; reproduit | Hypothèse Unix dans le test ; le comportement d'arrêt/du verrou Windows reste à traiter. |
| point-package, battement | Code 2 : « Premier démarrage du point : l’archive de sauvegarde de l’espace d’équipe est exigée (état initial). » ; reproduit | Essai dépendant de l'état préparé par le précédent, arrêté trop tôt. Ne pas compter comme un nouveau défaut indépendant certain. |
| point-package:210 | Cible factice `lien-depot/../neuf-lien` : attendu code `64`, reçu `0` ; reproduit | Écart du garde de destination du script de construction sous Windows à examiner. Le test emploie exclusivement un dépôt factice ; aucune destination personnelle n'a été utilisée. |
| sync-relance-lk3, nettoyage backend:38 | `EPERM, Permission denied` en retirant le dossier temporaire ; reproduit | Verrou de fichier/ressource non fermée sous Windows, dans le nettoyage. Cause exacte à confirmer ; ne pas déclarer la synchronisation entièrement validée. |
| save-dialog-export-target:51 | Mode attendu `0600` (384), reçu `0666` (438) ; reproduit | Assertion de permissions POSIX non transposable telle quelle à NTFS ; ce test ne prouve pas les ACL Windows. |

Erreurs, piles et noms complets : [passage initial](journaux/sources-sortie-tests.txt), [relance détaillée](journaux/retest.txt), [résultat structuré](journaux/retest.json).

### Parcours Electron

Un seul échec identique sur les sources, lors de sa relance, dans le paquet Windows et dans l'application installée : `sync-move-leave.spec.ts:136`.

- Attendu : « nœud de ce poste illisible ici : non détaché au point ».
- Reçu : « Ce poste a quitté l’équipe : aucun nœud à détacher ; 1 opération(s) non envoyée(s) gardée(s) ici, présentée(s) au journal ; 0 copie(s) de contenus partagés reçue(s) retirée(s) de ce poste. »

Le commentaire du test suppose un coffre indisponible ; sur ce poste Windows, le coffre fonctionne. Cela indique une attente de test liée à Linux, à confirmer par les développeurs. L'écart est conservé, pas corrigé ni ignoré. Les autres 96 parcours ont réellement réussi, notamment création de projet/action, vues et redémarrage, documents/export, sauvegarde/restauration, conversion Windows et capture avec **faux micro**. Les fenêtres natives de sélection/enregistrement sont simulées par les tests et ne prouvent pas la totalité de l'expérience Windows.

### Suite qualité

Les 18 échecs initiaux se décomposent en :

- **16 créations de chemins invalides**, dans equipe-deux-instances, propositions-deux-postes et roles-projet-equipe. `sA.root.split('/').pop()` conserve tout le chemin Windows contenant des antislashs ; il produit une destination avec `C:\...\C:\...` et `mkdir` renvoie ENOENT. Ces essais échouent avant les scénarios à deux postes. Les 16 erreurs se reproduisent lors de la relance.
- **2 appels trop précoces après redémarrage** : import-utf16:58 et parcours5-extension:81 renvoient `WORKSPACE_NOT_OPEN`. Les deux reproduisent l'erreur dans leurs relances respectives. Le pilote appelle l'API dès que la fenêtre est disponible, sans attendre la fin de réouverture de l'espace. C'est une cause probable de synchronisation du test ; aucune perte de données n'est démontrée par ce message. Le pilote supplémentaire, qui attend le menu latéral, réussit la réouverture de ses propres données fictives.

Le test QA-04 attendu en échec reste une anomalie connue du parcours concerné. En revanche, `point-sur-ce-poste` a réellement réussi avec deux instances Windows et un point local : création à l'écran, arrêt, conservation et redémarrage à la même adresse. Ce succès local ne remplace ni les 16 essais bloqués par leurs chemins, ni un essai entre deux PC/serveur HTTPS. Les autres résultats et l'état des droits sont dans [qualite.txt](journaux/qualite.txt).

## Construction et installation

`npm run dist:win` a produit un paquet x64 et l'installateur NSIS :

`C:\Users\<compte>\Documents\Codex\2026-10-04\files-pasted-by-the-user-tu\work\project-os-desktop-recette\release\Project-OS-Setup-0.8.0.exe`

- Taille : **112 732 174 octets**.
- SHA-256 : **12F2B2FCCDDCDC5CF3261A7FED2ADA608EAB6C04230239B96DBB6F745ECA09D3**.
- Signature Authenticode : **NotSigned** constaté, malgré les lignes « signing » de l'outil de construction.
- Inspection du paquet réussie : app.asar conforme et aucun fichier d'essai embarqué, 465 empreintes de fichiers d'essai comparées.

Le paquet 0.8.0 non installé totalise **392 999 454 octets**, avec `resources\app.asar`. Avant remplacement, l'installation 0.7.0 totalisait 389 152 467 octets et son app.asar gardait exactement l'empreinte relevée au début : [contrôle avant remplacement](journaux/controle-installations-final.json). L'installation **0.8.0** totalise maintenant **393 170 791 octets**, désinstalleur inclus. Son app.asar est identique à celui du paquet construit, SHA-256 `DA8C79F2C717FD66E74EB7B1899F7B0DE4C29F68CBC72BDDE79922150E92C98B`, ce qui relie l'installation à l'artefact de cette recette : [installation-controle.json](journaux/installation-controle.json).

Le contrôle automatique d'autorisation avait refusé le remplacement lors de la première phase. Le propriétaire a ensuite répondu « oui je valide le remplacement ». L'empreinte de l'installateur approuvé a été revérifiée, puis son lancement `/S` a réussi, code **0**, de **15:08:56 à 15:09:08 +02:00**. Aucun processus Project OS existant n'était ouvert avant remplacement. Les anciens résultats sont conservés dans [RAPPORT-AVANT-INSTALLATION.md](RAPPORT-AVANT-INSTALLATION.md) ; les échecs initiaux ne sont pas effacés.

Le raccourci Menu Démarrer existe et cible `C:\Users\<compte>\AppData\Local\Programs\Project OS\Project OS.exe`. Une instance de cet exécutable a été lancée dans un nouveau profil fictif : l'écran de création d'espace et le pied de page **Project OS 0.8.0** ont été observés, [capture](captures/application-installee.png), puis cette instance a été fermée. Les parcours installés sont lancés avec `PROJECT_OS_E2E_EXECUTABLE` visant exactement cet exécutable ; ils sont distincts des parcours précédents sur `release\win-unpacked`. Les pages NSIS interactives et SmartScreen sur un téléchargement restent non vérifiés : le remplacement approuvé a utilisé l'installation silencieuse documentée. Voir les [consignes de reprise](VALIDATIONS-RESTANTES.md).

La suite installée a terminé à **15:17:31**, code **1**, avec **96 réussites, 1 échec et 1 ignorance**. Aucun nouvel écart par rapport aux passages précédents : l'échec est la même assertion de coffre dans `sync-move-leave`. Le résumé original [verification-windows.txt](journaux/verification-windows.txt) n'a pas été réécrit : son échec unitaire reste authentique. Le fichier [e2e-installee-exit.json](journaux/e2e-installee-exit.json) porte le nom interne de cas `e2e-paquet`, réutilisé par le pilote ; sa cible réelle est l'exécutable installé, consignée dans [provenance du passage](journaux/e2e-installee-provenance.json). Les traces et contextes de ce passage sont conservés dans `e2e-installee-preuves`.

## Essais complémentaires sur données fictives

L'interaction graphique a été tentée avec l'outil Windows : la fenêtre et sa version 0.8.0 ont été relevées et des champs remplis. La capture WGC et le clic ont échoué (« FrameArrived timed out », « coordinate input geometry is unavailable »). Le relais documenté Playwright/Electron a ensuite été utilisé ; ses appels publics et attentes de l'interface sont explicités dans les preuves. L'accès graphique à Word a expiré (« Computer Use app approval timed out »).

| Essai | Verdict | Preuve et limites |
|---|---|---|
| Création espace/projet/action et vues | OK dans les tests automatisés | Parcours sources et paquet ; ne prouve pas les fenêtres natives simulées |
| Fermeture et réouverture | OK pour les espaces fictifs contrôlés | Suites Electron et pilote supplémentaire après attente de fin d'ouverture |
| Migration réelle 0.7 vers 0.8 sur copie | OK | Ancienne application copiée, espace fictif créé avec elle, sauvegarde inspectée, copie ouverte par 0.8 ; projet/action conservés |
| Sauvegarde avant migration | OK | Une sauvegarde automatique créée et inspectée comme valide |
| Restauration comme copie | OK | Nouvel identifiant d'espace, noms/projet/action conservés, fermeture/réouverture réussies |
| Refus de retour à 0.7 | OK | L'ancienne application refuse la copie migrée avec WORKSPACE_TOO_NEW |
| Coffre Windows | OK dans le périmètre fictif | DPAPI disponible, clé fictive absente en clair du fichier chiffré, conservée après fermeture ; fournisseur désactivé, aucun test réseau réel |
| DOCX généré, XLSX/ODS/CSV exportés | OK pour la génération | Modèle synthétique ; exports de 6 colonnes, 1 ligne, non tronqués, empreintes consignées |
| Word et Excel natifs | HUMAIN pour le contenu | Fenêtres réellement ouvertes : « Document genere recette - Mode de compatibilité - Word » et « actions - Excel » ; pas de preuve de contenu/fidélité/absence de réparation |
| Modification dans Word | NON FAIT | Accès graphique Office indisponible ; procédure exacte dans le document de reprise |
| Micro physique | BLOQUÉ | Aucun périphérique physique confirmé, aucune capture physique effectuée ; tests avec source audio simulée seulement |
| Agenda réel, lecteur réseau, services externes | BLOQUÉ | Accès non fournis ; aucun compte créé, dépense engagée ou donnée personnelle transmise |

La migration observée demande **16 mises à jour de structure** depuis l'installation 0.7.0 utilisée, dont les trois ajouts `recordings.0004_excerpts`, `.0005_old_excerpts`, `.0006_shares`. La liste complète, le chemin de la sauvegarde automatique et celui de la copie restaurée sont dans [complements.json](journaux/complements.json). Cela met à jour l'ancien nombre documentaire de 13 sans attribuer arbitrairement un commit à l'installation 0.7.

Le premier pilote complémentaire avait interrogé trop tôt l'espace au redémarrage. Seul ce pilote extérieur au dépôt a été corrigé pour attendre le menu latéral ; ses résultats initiaux restent dans complements-premier-passage.json. La première génération DOCX a échoué parce que le modèle d'essai n'existait pas encore. La création du modèle par Word COM n'a pas abouti ; seules les instances lancées pour cette tentative ont été arrêtées. Après création du modèle synthétique, la génération et les exports ont réussi. `complements.json` conserve cette tentative initiale en ÉCART : le pilote agrégé peut donc garder un code 1 malgré la génération ultérieure OK. Il ne faut pas supprimer cet historique ou l'attribuer à un défaut de génération démontré.

Fichiers utilisables pour la reprise : [document généré](fichiers/Document%20genere%20recette.docx), [XLSX](fichiers/actions.xlsx), [ODS](fichiers/actions.ods), [CSV](fichiers/actions.csv), [modèle synthétique](fichiers/Modele%20synthetique.docx), [sauvegarde fictive 0.7](fichiers/ancien-007.posbackup), [capture du projet fictif](captures/document-genere.png). Le [lanceur isolé](lancer-recette.cmd) ouvre uniquement le profil « Recette Office ».

## Mesure du portefeuille

Le scénario du dépôt a été activé avec les quatre tailles `5x100,12x250,30x400,60x500`, SQLite et API réelles, sept mesures après échauffement. Les quatre tests passent dans chacun des deux passages. Le premier passage a retenu le résumé, mais pas les sorties console des tests réussis avec Vitest 5. La reprise utilise ses options officielles `--disableConsoleIntercept --silent=false` pour recueillir les tableaux, sans modifier le test ; elle termine avec le code 0 en 412,25 secondes.

Ce benchmark teste le service, pas le temps de rendu complet de la fenêtre. Son assertion porte sur le nombre de lignes, pas sur le seuil de référence de 200 ms. Le poste a 32 Gio et des applications ouvertes ; les essais ne constituent pas une mesure d'un poste de 8 Go ni un protocole de laboratoire isolé. Une brève relance qualité s'est exécutée pendant la génération de données du premier passage ; ne pas considérer celui-ci comme une mesure sous charge strictement exclusive.

| Projets × objets par projet | Objets | Dépendances | Génération (s) | overview médiane (ms) | overview max (ms) | dépendances globales médiane (ms) | charge semaine médiane (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|
| 5 × 100 | 500 | 16 | 3,4 | 0,4 | 0,5 | 7,6 | 10,2 |
| 12 × 250 | 3 000 | 115 | 17,6 | 0,9 | 1,0 | 26,3 | 41,7 |
| 30 × 400 | 12 000 | 510 | 77,4 | 2,6 | 2,7 | 100,8 | 146,1 |
| 60 × 500 | 30 000 | 1 311 | 289,7 | 6,6 | 8,0 | 261,8 | 385,5 |

**Limite importante vérifiée dans le service :** `portfolio.overview` utilise un cache tant que la base, la date et le filtre sont identiques. L'appel d'échauffement le remplit et les sept mesures profitent du cache. Les médianes affichées sont donc des temps d'appels répétés, inférieurs à 200 ms ; elles ne mesurent pas le premier calcul après modification. Les tableaux de décomposition et des huit appels sont conservés intégralement dans [portefeuille-mesures.txt](journaux/portefeuille-mesures.txt). À 30 000 objets, plusieurs autres appels dépassent 200 ms. La comparaison directe avec les anciennes références documentaires Linux de 229 et 537 ms n'est pas établie pour le même état de cache et le même commit ; aucune conclusion globale « performance corrigée » n'est donnée.

## Transcription locale : préparation réussie, mesure bloquée

La trousse a été exportée **du commit exact testé**, conservée dans [trousse-stt-54f961c.zip](trousse-stt-54f961c.zip), puis extraite dans le chemin court sans espace ni accent :

`C:\Users\<compte>\Documents\Codex\stt54f961c\tests\fixtures\recordings\stt-eval\windows`

SHA-256 du ZIP : `AC0857F390BC1CDEF6827822C13EE65BF2D14BE1A2985E1E1AF728D45974F2E4`.

`1-preparer.cmd` a réellement téléchargé et préparé Python portable 3.12.10 depuis sa source officielle, les dépendances épinglées et les cinq candidats : Parakeet v3, Canary 180m, whisper.cpp turbo, Vosk français et Vosk français petit. Les 13 artefacts sont déclarés prêts avec contrôles d'empreintes conformes ; le corpus commun est prêt. Prévision de la trousse : environ 3 398 Mo de téléchargements et 8,5 Go de travail. Les 48 phrases synthétiques et les voix/extraits autorisés fournis par la trousse sont préparés. Aucun enregistrement personnel ni transcription personnelle n'a été ajouté ou lu ; aucun corpus de réunions réel de 30 minutes n'est disponible dans cette copie neuve.

La première préparation a échoué car Windows PowerShell 5.1 héritait d'un PSModulePath de PowerShell 7 sans ses modules système : `Get-FileHash` introuvable. Le contrôle a arrêté la préparation avant utilisation. Correction **de session seulement** : ajout des dossiers de modules Windows PowerShell standards. La reprise passe, code 0 ; aucun script de la trousse ou contrôle d'empreinte n'a été affaibli. pip a gardé `--require-hashes --no-deps` et les distributions binaires ; TLS reste actif.

`2-mesurer.cmd` a été lancé et retourne **1** avant la mesure : « Le réseau semble actif (...) ; carte réseau qui porte la route : “Ethernet”. Coupez-le, puis relancez “2-mesurer”. » Le refus hors ligne n'a pas été contourné. Aucune transcription, mesure de vitesse/précision ou note de gêne n'est obtenue ; aucun JSON de résultats de transcription n'a été créé. `3-essai-manuel.cmd` n'a pas été lancé : il demande cinq minutes de travail et le ressenti du propriétaire.

Le relevé matériel a, lui, été exécuté : [stt-materiel.json](journaux/stt-materiel.json). AVX-512 est absent, AVX2 présent, 32 Gio installés, secteur, SSD et Windows Defender. Aucun réglage de démarrage Windows, plafond mémoire, réseau ou protection n'a été modifié. La reprise exige de couper physiquement le réseau, répondre au questionnaire « poste tel quel », respecter les deux périodes de 60 secondes sans toucher au poste, puis effectuer le relevé humain. Avec deux heures d'audio, le protocole complet peut durer environ une journée par configuration. Un corpus uniquement synthétique donnera une comparaison limitée pour les réunions françaises. Les consignes complètes sont dans [VALIDATIONS-RESTANTES.md](VALIDATIONS-RESTANTES.md).

Les futurs enregistrements/transcriptions doivent rester hors lecture de l'assistant dans les répertoires protégés de la trousse. Seuls les JSON partageables de `travail\resultats` pourront être relus après mesure ; aucune publication automatique.

## Commandes réellement exécutées et journaux

Les commandes produit ci-dessous ont été exécutées depuis la racine du clone. Les pilotes extérieurs posent les variables d'isolation et récupèrent les codes de retour natifs. Leurs fichiers `*-exit.json` donnent dates de début/fin et codes ; les lanceurs STT ont des fichiers `*-exit.txt`.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\windows\verifier-windows.ps1 -SansInstallateur
# Ce script a réellement exécuté npm ci, typecheck, lint:boundaries et npm test,
# puis s'est arrêté au code 1. Les suites suivantes ont été lancées séparément.
npm run test:e2e
npm run dist:win
node scripts/run-e2e.mjs tests/e2e/sync-move-leave.spec.ts
# Paquet construit, NON installé :
$env:PROJECT_OS_E2E_EXECUTABLE = '<clone>\release\win-unpacked\Project OS.exe'
node scripts/run-e2e.mjs
# Après accord du propriétaire, remplacement et parcours installés :
Start-Process -FilePath '<clone>\release\Project-OS-Setup-0.8.0.exe' -ArgumentList '/S' -WindowStyle Hidden -Wait -PassThru
$env:PROJECT_OS_E2E_EXECUTABLE = 'C:\Users\<compte>\AppData\Local\Programs\Project OS\Project OS.exe'
node scripts/run-e2e.mjs
# Suite qualité sur les sources construites, sans variable de paquet :
node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts
node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts equipe-deux-instances.spec.ts import-utf16.spec.ts propositions-deux-postes.spec.ts roles-projet-equipe.spec.ts
node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts parcours5-extension.spec.ts
npx vitest run tests/integration/extensions-code.test.ts tests/integration/extensions-writes.test.ts tests/integration/point-package.test.ts tests/integration/sync-relance-lk3.test.ts tests/unit/save-dialog-export-target.test.ts --maxWorkers=1 --reporter=verbose --reporter=json --outputFile='<journaux>\retest.json'
npm run lint:overlaps
npm run licenses
$env:PORTFOLIO_BENCH='1'
$env:PORTFOLIO_BENCH_SIZES='5x100,12x250,30x400,60x500'
npx vitest run tests/integration/portfolio-perf.test.ts --maxWorkers=1
npx vitest run tests/integration/portfolio-perf.test.ts --maxWorkers=1 --disableConsoleIntercept --silent=false
# Dans la trousse exportée, sans contournement du refus de réseau :
1-preparer.cmd
2-mesurer.cmd
```

Autres opérations réalisées : clone et récupération des références avec Git existant, lecture du matériel/versions, empreintes et inspection app.asar, pilote complémentaire sur anciennes/nouvelles applications et fichiers fictifs, ouverture native des DOCX/XLSX fictifs. Les wrappers ne font pas partie du produit et ne sont pas présentés comme ses tests officiels.

Les preuves sont conservées localement :

- [verification-windows.txt](journaux/verification-windows.txt) : rapport authentique du script, arrêté aux tests.
- [codes-retour.json](journaux/codes-retour.json) et [INVENTAIRE-PREUVES.json](INVENTAIRE-PREUVES.json) : codes des étapes, dates et inventaire local des preuves.
- [sources-console.txt](journaux/sources-console.txt), [sources-sortie-tests.txt](journaux/sources-sortie-tests.txt), sources-exit.json : premier passage. **Limite de collecte** : Start-Transcript n'a pas retenu toute la sortie native ; le second fichier conserve les échecs et totaux recueillis, pas un journal exhaustif de chaque test réussi. Le rapport n'invente pas la sortie manquante.
- [retest.txt](journaux/retest.txt), [retest.json](journaux/retest.json) : relance un worker, noms et piles complets.
- [e2e-sources.txt](journaux/e2e-sources.txt), [e2e-retest.txt](journaux/e2e-retest.txt), [e2e-paquet.txt](journaux/e2e-paquet.txt) : chaque parcours et ses totaux.
- [construction.txt](journaux/construction.txt), [installateur.json](journaux/installateur.json) : construction, taille, signature et empreinte.
- [installation-exit.json](journaux/installation-exit.json), [application-installee.json](journaux/application-installee.json), [installation-controle.json](journaux/installation-controle.json), [e2e-installee.txt](journaux/e2e-installee.txt) : remplacement autorisé, version réelle, contenu et parcours installés.
- [qualite.txt](journaux/qualite.txt), [qualite-retest.txt](journaux/qualite-retest.txt), [parcours5-retest.txt](journaux/parcours5-retest.txt) : résultats de qualité.
- `e2e-sources-preuves`, `e2e-paquet-preuves`, `qualite-preuves` : traces et contextes copiés avant les relances qui remplacent les dossiers de sortie. `captures\parcours-paquet` : captures produites par les tests ; `captures\document-genere.png` : projet fictif.
- `e2e-installee-preuves` : traces et contextes du passage sur l'installation 0.8.0 ; [integrite-apres-installation.json](journaux/integrite-apres-installation.json) : clone intact et profil habituel toujours absent.
- [complements.json](journaux/complements.json), [office-document.json](journaux/office-document.json), [interface.txt](journaux/interface.txt) : migration/coffre/documents et limites de l'interaction native.
- [portefeuille.txt](journaux/portefeuille.txt), [portefeuille-mesures.txt](journaux/portefeuille-mesures.txt) : benchmark et tableaux.
- [stt-preparation.txt](journaux/stt-preparation.txt), [stt-preparation-reprise.txt](journaux/stt-preparation-reprise.txt), [stt-etat-preparation.json](journaux/stt-etat-preparation.json), [stt-mesure.txt](journaux/stt-mesure.txt) : préparation, contrôles et refus hors ligne.

## Suite nécessaire et recette nocturne

Les développeurs doivent traiter les erreurs reproductibles et les attentes Unix des tests, puis relancer les fichiers concernés et enfin la recette complète sans masquer le premier passage. Le remplacement autorisé par le propriétaire est effectué ; ses espaces personnels n'ont pas été ouverts. Ils doivent être sauvegardés avant toute réouverture personnelle avec 0.8, car leur migration empêche un retour direct à 0.7.

La reprise humaine courte couvre Word/Excel, un micro physique et la mise hors ligne préalable à la transcription. Les étapes détaillées et résultats attendus sont prêts dans [VALIDATIONS-RESTANTES.md](VALIDATIONS-RESTANTES.md).

`installer-nuit.ps1` et `nuit.ps1` ont été examinés, pas exécutés. Aucune tâche ProjectOS-Recette existante n'a été trouvée. La procédure prévoit 02:00, réveil possible et durée maximale de trois heures ; elle récupère la branche, utilise `checkout -f -B`, remplace l'installation et pousse des rapports sur GitHub. Avant activation future : clone dédié jetable, environnement Git/Node/npm dans la session planifiée, session/alimentation/réveil appropriés, autorisation explicite pour le remplacement répété **et** la publication, droits de poussée vérifiés séparément. L'authentification de lecture observée ne prouve pas ces droits. L'interdiction actuelle de publication empêche d'activer cette procédure telle quelle.
