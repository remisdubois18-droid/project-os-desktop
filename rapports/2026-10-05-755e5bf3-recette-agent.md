# Project OS — recette Windows du 5 octobre 2026

## Corrections revérifiées

Toutes les dix corrections RW sont revérifiées sous Windows. Cela ne signifie pas que tous les tests actuels ni tous les parcours de la mission passent. Aucun changement de code produit ou de test, aucun test ajouté/sauté/affaibli ; aucun patch produit à publier. Les corrections portent seulement sur les pilotes externes de recette et les fichiers fictifs.

| Correction | Verdict | Constat et preuve |
| --- | --- | --- |
| RW-K-1 | OK | sync-move-leave réussit dans les trois suites e2e (sources, paquet, installée), sortie dépend du coffre. |
| RW-K-2 | OK | sync-relance-lk3 réussit, aucune EPERM de retrait du dossier temporaire dans cette correction. |
| RW-O-1 | OK | point-package : arrêt réel, verrou libéré, redémarrage réussis. |
| RW-O-2 | OK | point-package : battement réussit indépendamment. |
| RW-O-3 | OK | point-package : cible lien-depot/../neuf-lien refusée code64. |
| RW-R-1 | OK | save-dialog-export-target : garde Windows lecture seule réussit ; ne confondre avec les autres tests POSIX C5 encore en échec. |
| RW-R-2 | OK | Mesure avec vraie écriture et deux colonnes exécutée ; résultat performance ÉCART à P2-2. |
| RW-N-1 | OK | Deux charges passent isolées et dans suite complète, délais120s ; durées ci-dessous. |
| RW-Q-1 | OK | 17 tests actuels dans les quatre fichiers Windows deux postes, tous effectivement exécutés ; aucun ignoré, liste intégrale ci-dessous (périmètre historique annoncé16). |
| RW-Q-2 | OK | import-utf16 et parcours5-extension passés après redémarrage, pas de WORKSPACE_NOT_OPEN. |

Preuves : [rw-unitaires.txt](2026-10-05-755e5bf3-journaux/rw-unitaires.txt), [rw-unitaires.json](2026-10-05-755e5bf3-journaux/rw-unitaires.json), [sources.txt](2026-10-05-755e5bf3-journaux/sources.txt), [paquet.txt](2026-10-05-755e5bf3-journaux/paquet.txt), [installee.txt](2026-10-05-755e5bf3-journaux/installee.txt), [qualite.txt](2026-10-05-755e5bf3-journaux/qualite.txt). Les trois fichiers ciblés unitaires cumulent 51 tests réussis.

## En-tête et portée

Début : 2026-10-05 vers 01:33 Europe/Paris (+02:00). Fin des contrôles/rapport : 05/10/2026 08:25:10 Europe/Paris. Révision exacte **755e5bf3e2058c116f634cc6a5e236ed10998d15**, branche source `claude/cool-curie-c6snmd`, version affichée native **0.8.0**, ancien témoin **95d065a3 (0.7.0)**. N07=**17**. Publication uniquement sur `claude/recette-windows`, aucune demande de fusion.

Windows 10 Famille 22H2, build19045,64bits,fr-FR ; Ryzen 7 5800X, 8 cœurs / 16 threads ; 31.93 Gio RAM visible ; 454.0 Gio libres C: au départ. Node 24.21.0, npm 11.19.0, Git 2.55.0, PowerShell 7.6.5 (pilotes également exécutés sous Windows PowerShell 5.1). Word/Excel/PowerPoint 16.0.17932.21000 ; Edge 154.0.4258.53. LibreOffice absent ; Visio/Draw/MSProject non disponibles pour les parcours prévus. Documents local, pas OneDrive, aucun lecteur réseau constaté.

Installateur `Project-OS-Setup-0.8.0.exe` : **112746770 octets**, non signé (`NotSigned`). SHA256 **87C763E27B5B3449426C412168386CB9B5A4624CF039207C0DE39C880FDDE26E**. Application installée393243347octets ; app.asar SHA256 **96F8B0F5B70FA973998E593F5EE74BF90ADA0272CFA1EFE378A5A8B4D0E96283** identique à l’asar du paquet.

Les parcours utilisent réellement l’exécutable installé, des profils fictifs séparés et les deux variables PROJECT_OS_USER_DATA/PROJECT_OS_WORKSPACES_DIR. Playwright pilote les écrans installés ; les dialogues natifs de choix/enregistrement sont simulés. Certaines opérations de préparation/inspection passent par l’API publique de l’application : indiqué dans les lignes. Office COM crée/ouvre/modifie de vrais fichiers ; ses résultats restent des indices, la fidélité et l’absence de réparation sont HUMAIN. Le contrôle Windows natif a réellement lu À propos et Word au chemin long ; capture Windows native indisponible (FrameArrived/délai), arbres texte conservés. Aucun service IA/transcription/messagerie contacté ; serveur de synchronisation uniquement loopback.

Les vrais documents Office ont parfois des métadonnées de compte : ils restent privés, tout comme les traces ZIP, fichiers des espaces, coffre, installateur et jetons. Les journaux publiés sont des **copies anonymisées**, jamais les originaux bruts ; balise `<COMPTE_ANONYMISE>` conserve la structure des chemins. Captures publiées contrôlées visuellement, largeur<=1600. Aucune prétention d’anonymisation des originaux.

## Résumé par phase

| Phase | OK | ÉCART | BLOQUÉ | HUMAIN | NON FAIT |
| --- | --- | --- | --- | --- | --- |
| Phase 0 | 4 | 1 | 0 | 1 | 0 |
| Phase 1 | 8 | 1 | 0 | 0 | 0 |
| Phase 2 | 3 | 2 | 0 | 0 | 0 |
| Phase 3 | 98 | 2 | 8 | 18 | 3 |
| Phase 4 | 7 | 1 | 0 | 2 | 3 |

Les comptes portent sur une ligne par numéro de mission (P0:6, P1:9 avec paquet et trace, P2:5, chaque ligne A–N et W). Les tests individuels, corrections RW et essais intermédiaires ne sont pas additionnés à ces nombres. Les NON FAIT conditionnels figurent dans le total ; ils ne sont pas des succès.

Écarts prioritaires :

- **9 tests unitaires/intégration actuels échouent de façon reproductible**, deux fichiers, C5/Windows. Cela bloque option B complète ; détails exacts et pile ci-dessous. Les autres étapes ont été poursuivies séparément. Ces échecs ne prouvent pas à eux seuls une fuite ou une perte de données.
- **QA04** : l’action validée par l’assistant UI n’est pas rattachée à la réunion source ; échec attendu enregistré, pas une réussite fonctionnelle.
- **Portefeuille** : seuil200ms dépassé dès12000 objets après écriture, plusieurs appels à30000.
- **M6** CSV journal : codes internes à la place de libellés français lisibles.
- **W2** création espace très long : message générique sans explication de limite ; document au chemin346 ouvre Word en mode protégé.
- **L2** accord de l’extension affiché Accord de l’espace au lieu de Propre à ce poste dans ce profil individuel.
- Organisation du dossier de recette différente du chemin proposé (P0-4), sans impact produit.

Aucune perte de données fictives sauvegardées constatée dans les contrôles de reprise/migration/désinstallation ; aucune exécution de code d’extension activée ; aucun refus d’accès contourné constaté. Cette phrase est limitée aux opérations effectivement exécutées, notamment E5–E12 et une partie K10 restent non vérifiés.

## Phase 0 — préparation

| N° | Action faite | Attendu | Observé | Verdict | Preuve/capture |
| --- | --- | --- | --- | --- | --- |
| P0-1 | État poste | Inventaire, micro confirmé | Windows/Office/hardware relevés ; seul micro virtuel actif, vrai microphone non confirmé. | HUMAIN | [environnement-initial.json](2026-10-05-755e5bf3-journaux/environnement-initial.json) |
| P0-2 | Outils | Node24/npm/Git | Node 24.21.0/npm 11.19.0/Git 2.55.0 disponibles, aucune installation. | OK | [environnement-initial.json](2026-10-05-755e5bf3-journaux/environnement-initial.json) |
| P0-3 | Installation existante | Relever sans ouvrir données, avertir | 0.8.0 existante, profil habituel présent ; remplacement expressément approuvé par propriétaire, sauvegarde conseillée. | OK | [installation.json](2026-10-05-755e5bf3-journaux/installation.json) |
| P0-4 | Dossier de travail | %USERPROFILE%/ProjectOS-recette/date | Dossier utilisé dans Documents/Codex/date/files-pasted… avec work et outputs ; organisation diffère, tous profils isolés dans ce dossier autorisé. | ÉCART | [environnement-initial.json](2026-10-05-755e5bf3-journaux/environnement-initial.json) |
| P0-5 | Clone neuf/révision | Tête >=fbb7ca0, version>=0.8 | Clone neuf branche produit 755e5bf3, ancêtre fbb7ca0, version 0.8.0. | OK | [option-b-exit.json](2026-10-05-755e5bf3-journaux/option-b-exit.json) |
| P0-6 | Lanceurs isolés | Deux variables/BOM | Profils A/B puis sous-profils dédiés ; chaque script définit les deux variables ; PowerShell UTF8 BOM. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) |

## Phase 1 — vérification automatisée

| N° | Action faite | Attendu | Observé | Verdict | Preuve/capture |
| --- | --- | --- | --- | --- | --- |
| P1-1 | Dépendances | npm ci | 330 paquets, code0, ~11 s. | OK | [option-b-console.txt](2026-10-05-755e5bf3-journaux/option-b-console.txt) |
| P1-2 | Types/frontières | Réussite | Deux vérifications réussies ; types ~4 s, frontières ~1 s. | OK | [option-b-console.txt](2026-10-05-755e5bf3-journaux/option-b-console.txt) |
| P1-3 | Unitaires/intégration | Aucun échec | 2745 : 2667 passés, 9 échoués, 69 ignorés ; 254 fichiers : 248 passés,2 échoués,4 ignorés. 9 mêmes échecs après relance isolée unique par fichier et seconde suite complète. | ÉCART | [complet-verbeux.txt](2026-10-05-755e5bf3-journaux/complet-verbeux.txt) |
| P1-4 | E2E sources | 97 passés,1 ignoré | 97/1/0 ; 378 s de commande, ~6.2 min tests. | OK | [sources.txt](2026-10-05-755e5bf3-journaux/sources.txt) |
| P1-5 | Construction | Installateur prêt | Code0 ; 46.5 s ; corpus468 empreintes vérifiées, package sans tests. | OK | [construction.txt](2026-10-05-755e5bf3-journaux/construction.txt) |
| P1-6 | Installation | Application installée | /S réel code0, 9.5 s ; signature NotSigned ; sha identique paquet/installée. | OK | [installation.json](2026-10-05-755e5bf3-journaux/installation.json) |
| P1-7 | E2E installée | 97 passés,1 ignoré | 97/1/0 ; 371.9 s commande, ~6.1 min tests. | OK | [installee.txt](2026-10-05-755e5bf3-journaux/installee.txt) |
| P1-8 | E2E paquet | 97 passés,1 ignoré | 97/1/0 ; 366.2 s commande, ~6.1 min tests. | OK | [paquet.txt](2026-10-05-755e5bf3-journaux/paquet.txt) |
| P1-9 | Trace option B | Rapport brut intégral | Script produit inchangé stoppe au premier échec (unitaires). Sortie et verification-windows.txt conservées ; étapes suivantes lancées séparément, sans faire passer option B au vert. | OK | [option-b-console.txt](2026-10-05-755e5bf3-journaux/option-b-console.txt) |

### Échecs reproductibles : les neuf assertions

Relance isolée **une seule fois par fichier en échec** : sync-magasin-espace40tests(15réussis/8échecs/17ignorés), sync-historique-poste8tests(7réussis/1échec). Seconde suite complète verbeuse : mêmes2667/9/69,353.97s (contre355.61s au premier passage). Aucun patch produit.

#### U1 — K-14 : historique propre au poste retiré de la copie, plages gardées sans contenu MC50-C-1, C-2, MC49-C-5 : dossiers propres au poste retirés de la copie par comparaison étroite ; nom court refusé à la déclaration

Fichier `integration/sync-historique-poste.test.ts`. Verdict **ÉCART** aux trois observations (suite initiale, fichier isolé, seconde suite).

```text
AssertionError: expected [ 'Enregistrés', 'Enregistrés' ] to deeply equal [ 'ENREGISTRÉS', 'Enregistrés', …(1) ]
    at C:/Users/<COMPTE_ANONYMISE>/Documents/Codex/2026-10-04/files-pasted-by-the-user-tu/work/recette-2026-10-05/depot/tests/integration/sync-historique-poste.test.ts:217:38
    at file:///C:/Users/<COMPTE_ANONYMISE>/Documents/Codex/2026-10-04/files-pasted-by-the-user-tu/work/recette-2026-10-05/depot/node_modules/vitest/dist/chunks/run.C5UmxDPh.js:2783:20
```

#### U2 — C5 : magasin des contenus de l’espace (FilesPort) MC48-K-1 à K-3, K-8, K-10, K-12, K-14 : liens, voisin `files-x`, cible lien ou dossier, segment occupé, longueur, message

Fichier `integration/sync-magasin-espace.test.ts`. Verdict **ÉCART** aux trois observations (suite initiale, fichier isolé, seconde suite).

```text
AssertionError: expected 438 to be 384 // Object.is equality
    at C:/Users/<COMPTE_ANONYMISE>/Documents/Codex/2026-10-04/files-pasted-by-the-user-tu/work/recette-2026-10-05/depot/tests/integration/sync-magasin-espace.test.ts:210:43
    at processTicksAndRejections (node:internal/process/task_queues:104:5)
    at file:///C:/Users/<COMPTE_ANONYMISE>/Documents/Codex/2026-10-04/files-pasted-by-the-user-tu/work/recette-2026-10-05/depot/node_modules/vitest/dist/chunks/run.C5UmxDPh.js:2783:20
```

#### U3 — C5 : magasin des contenus de l’espace (FilesPort) MC49-K-1 : temporaire remplacé par un lien pendant la copie : refus, mode et contenu du fichier extérieur intacts

Fichier `integration/sync-magasin-espace.test.ts`. Verdict **ÉCART** aux trois observations (suite initiale, fichier isolé, seconde suite).

```text
AssertionError: expected 438 to be 384 // Object.is equality
    at C:/Users/<COMPTE_ANONYMISE>/Documents/Codex/2026-10-04/files-pasted-by-the-user-tu/work/recette-2026-10-05/depot/tests/integration/sync-magasin-espace.test.ts:315:44
    at processTicksAndRejections (node:internal/process/task_queues:104:5)
    at file:///C:/Users/<COMPTE_ANONYMISE>/Documents/Codex/2026-10-04/files-pasted-by-the-user-tu/work/recette-2026-10-05/depot/node_modules/vitest/dist/chunks/run.C5UmxDPh.js:2783:20
```

#### U4 — C5 : magasin des contenus de l’espace (FilesPort) MC50-K-3, K-4 : temporaire remplacé par un lien dur ; lien posé à la cible après le renommage ; homonyme jamais retiré ; dépôt sous `files/` lien

Fichier `integration/sync-magasin-espace.test.ts`. Verdict **ÉCART** aux trois observations (suite initiale, fichier isolé, seconde suite).

```text
AssertionError: expected 438 to be 384 // Object.is equality
    at C:/Users/<COMPTE_ANONYMISE>/Documents/Codex/2026-10-04/files-pasted-by-the-user-tu/work/recette-2026-10-05/depot/tests/integration/sync-magasin-espace.test.ts:503:43
    at processTicksAndRejections (node:internal/process/task_queues:104:5)
    at file:///C:/Users/<COMPTE_ANONYMISE>/Documents/Codex/2026-10-04/files-pasted-by-the-user-tu/work/recette-2026-10-05/depot/node_modules/vitest/dist/chunks/run.C5UmxDPh.js:2783:20
```

#### U5 — C5 : magasin des contenus de l’espace (FilesPort) MC50-K-5, K-6, C-3, CO-3 : message échappé et tronqué ; modes ; FIFO non bloquante ; segment de 255 octets ; noms affichés

Fichier `integration/sync-magasin-espace.test.ts`. Verdict **ÉCART** aux trois observations (suite initiale, fichier isolé, seconde suite).

```text
AssertionError: expected 292 to be 256 // Object.is equality
    at C:/Users/<COMPTE_ANONYMISE>/Documents/Codex/2026-10-04/files-pasted-by-the-user-tu/work/recette-2026-10-05/depot/tests/integration/sync-magasin-espace.test.ts:573:54
    at processTicksAndRejections (node:internal/process/task_queues:104:5)
    at file:///C:/Users/<COMPTE_ANONYMISE>/Documents/Codex/2026-10-04/files-pasted-by-the-user-tu/work/recette-2026-10-05/depot/node_modules/vitest/dist/chunks/run.C5UmxDPh.js:2783:20
```

#### U6 — C5 : magasin des contenus de l’espace (FilesPort) MC51-K-6 : magasin remplacé pendant le dépôt

Fichier `integration/sync-magasin-espace.test.ts`. Verdict **ÉCART** aux trois observations (suite initiale, fichier isolé, seconde suite).

```text
Error: EPERM: operation not permitted, rename 'C:\Users\<COMPTE_ANONYMISE>\Documents\Codex\2026-10-04\files-pasted-by-the-user-tu\work\recette-2026-10-05\temp\pos-test-MVDfiq\espace\files\.contents' -> 'C:\Users\<COMPTE_ANONYMISE>\Documents\Codex\2026-10-04\files-pasted-by-the-user-tu\work\recette-2026-10-05\temp\pos-test-MVDfiq\dehors\magasin'
    at renameSync (node:fs:1073:11)
    at C:/Users/<COMPTE_ANONYMISE>/Documents/Codex/2026-10-04/files-pasted-by-the-user-tu/work/recette-2026-10-05/depot/tests/integration/sync-magasin-espace.test.ts:670:9
    at processTicksAndRejections (node:internal/process/task_queues:104:5)
    at file:///C:/Users/<COMPTE_ANONYMISE>/Documents/Codex/2026-10-04/files-pasted-by-the-user-tu/work/recette-2026-10-05/depot/node_modules/vitest/dist/chunks/run.C5UmxDPh.js:2783:20
```

#### U7 — C5 : magasin des contenus de l’espace (FilesPort) MC52-K-4 (M5) : parent du magasin (`files/`) remplacé par un lien pendant la copie : chemin réel comparé, refus

Fichier `integration/sync-magasin-espace.test.ts`. Verdict **ÉCART** aux trois observations (suite initiale, fichier isolé, seconde suite).

```text
Error: EPERM: operation not permitted, rename 'C:\Users\<COMPTE_ANONYMISE>\Documents\Codex\2026-10-04\files-pasted-by-the-user-tu\work\recette-2026-10-05\temp\pos-test-gUdXwL\espace\files' -> 'C:\Users\<COMPTE_ANONYMISE>\Documents\Codex\2026-10-04\files-pasted-by-the-user-tu\work\recette-2026-10-05\temp\pos-test-gUdXwL\dehors\files-deplace'
    at renameSync (node:fs:1073:11)
    at C:/Users/<COMPTE_ANONYMISE>/Documents/Codex/2026-10-04/files-pasted-by-the-user-tu/work/recette-2026-10-05/depot/tests/integration/sync-magasin-espace.test.ts:911:9
    at processTicksAndRejections (node:internal/process/task_queues:104:5)
    at file:///C:/Users/<COMPTE_ANONYMISE>/Documents/Codex/2026-10-04/files-pasted-by-the-user-tu/work/recette-2026-10-05/depot/node_modules/vitest/dist/chunks/run.C5UmxDPh.js:2783:20
```

#### U8 — C5 : magasin des contenus de l’espace (FilesPort) MC53-K-4 : composant de plus de 255 octets : `PosError`, jamais une erreur Node brute

Fichier `integration/sync-magasin-espace.test.ts`. Verdict **ÉCART** aux trois observations (suite initiale, fichier isolé, seconde suite).

```text
TypeError: Cannot read properties of null (reading 'name')
    at isPos (C:/Users/<COMPTE_ANONYMISE>/Documents/Codex/2026-10-04/files-pasted-by-the-user-tu/work/recette-2026-10-05/depot/tests/integration/sync-magasin-espace.test.ts:1145:60)
    at C:/Users/<COMPTE_ANONYMISE>/Documents/Codex/2026-10-04/files-pasted-by-the-user-tu/work/recette-2026-10-05/depot/tests/integration/sync-magasin-espace.test.ts:1153:14
    at file:///C:/Users/<COMPTE_ANONYMISE>/Documents/Codex/2026-10-04/files-pasted-by-the-user-tu/work/recette-2026-10-05/depot/node_modules/vitest/dist/chunks/run.C5UmxDPh.js:1628:35
    at file:///C:/Users/<COMPTE_ANONYMISE>/Documents/Codex/2026-10-04/files-pasted-by-the-user-tu/work/recette-2026-10-05/depot/node_modules/vitest/dist/chunks/run.C5UmxDPh.js:2783:26
    at file:///C:/Users/<COMPTE_ANONYMISE>/Documents/Codex/2026-10-04/files-pasted-by-the-user-tu/work/recette-2026-10-05/depot/node_modules/vitest/dist/chunks/run.C5UmxDPh.js:3319:20
    at new Promise (<anonymous>)
```

#### U9 — C5 : magasin des contenus de l’espace (FilesPort) MC54-L-1 : magasin remplacé par un autre **vrai** dossier pendant la copie (même chemin) : identité changée, refus

Fichier `integration/sync-magasin-espace.test.ts`. Verdict **ÉCART** aux trois observations (suite initiale, fichier isolé, seconde suite).

```text
Error: EPERM: operation not permitted, rename 'C:\Users\<COMPTE_ANONYMISE>\Documents\Codex\2026-10-04\files-pasted-by-the-user-tu\work\recette-2026-10-05\temp\pos-test-IKJZG1\espace\files\.contents' -> 'C:\Users\<COMPTE_ANONYMISE>\Documents\Codex\2026-10-04\files-pasted-by-the-user-tu\work\recette-2026-10-05\temp\pos-test-IKJZG1\dehors\magasin-deplace'
    at renameSync (node:fs:1073:11)
    at C:/Users/<COMPTE_ANONYMISE>/Documents/Codex/2026-10-04/files-pasted-by-the-user-tu/work/recette-2026-10-05/depot/tests/integration/sync-magasin-espace.test.ts:1197:9
    at processTicksAndRejections (node:internal/process/task_queues:104:5)
    at file:///C:/Users/<COMPTE_ANONYMISE>/Documents/Codex/2026-10-04/files-pasted-by-the-user-tu/work/recette-2026-10-05/depot/node_modules/vitest/dist/chunks/run.C5UmxDPh.js:2783:20
```

Interprétation prudente : 438=0666 au lieu384=0600 et292=0444 au lieu256=0400 (attentes POSIX sous Windows) ; trois EPERM lors de renommages de dossiers ouverts ; test Unicode/casse attend trois noms mais NTFS n’en énumère que deux ; MC53K4 appelle isPos sur null après une tentative de composant>255octets sans l’erreur attendue. À distinguer des défauts de sécurité : aucun correctif de garde n’a été appliqué par l’agent. Les avertissements DEP0137 descripteurs ne sont pas comptés comme nouveaux échecs. Échecs sans capture GUI exploitable : journaux textuels et piles sont les preuves ; ne pas fabriquer une capture de l’application pour une assertion hors interface.

### Essais ignorés

Les69 ne sont pas tous les31 annoncés par la mission. Le détail exhaustif des noms figure dans [essais-ignores.json](2026-10-05-755e5bf3-journaux/essais-ignores.json).

| Fichier | Ignorés | Raison/garde relevée |
| --- | --- | --- |
| integration/backup.test.ts | 2 | Modes POSIX 700/400 et umask : garde win32. |
| integration/formats-libreoffice.test.ts | 25 | 25 essais réels LibreOffice réservés Linux ; absent ici. |
| integration/hosting-certificat.test.ts | 1 | Point HTTPS autosigné/génération shell réservé Linux. |
| integration/hosting.test.ts | 1 | Commande/variables de processus /proc, garde non-Linux. |
| integration/portfolio-bench.test.ts | 2 | Benchmarks opt-in non demandés dans la suite complète. |
| integration/portfolio-perf.test.ts | 3 | Ancien benchmark opt-in désactivé ; pas référence de cette recette. |
| integration/sync-contenus-point.test.ts | 1 | Certificat changé, garde openssl absent du PATH de test. |
| integration/sync-epinglage.test.ts | 5 | 5 HTTPS Linux/sh, épinglage réel Windows non vérifié. |
| integration/sync-magasin-espace.test.ts | 17 | 17 gardes Windows/POSIX, root/getuid, socket/liens/proc. |
| integration/sync-review-m2r2.test.ts | 1 | Cas sans IPv6 ignoré puisque IPv6 disponible. |
| unit/dist-dossier-perime.test.ts | 3 | 3 scripts factices POSIX gardés win32. |
| unit/formats-conversion.test.ts | 3 | Modes POSIX et sous-suite convertisseur plateforme ; détail noms dans annexe. |
| unit/formats-plat.test.ts | 3 | LibreOffice CONVERTS absent, 3 cas. |
| unit/formats-robustesse-7.test.ts | 1 | Fixture externe Candy.otp absente. |
| unit/migrations-frozen.test.ts | 1 | Écriture empreintes de diffusion opt-in MIGRATIONS_FINGERPRINTS_OUT absent. |

### Durées des commandes

| Commande | Début Paris | Fin Paris | Durée s | Sortie |
| --- | --- | --- | --- | --- |
| charges | 2026-10-05T01:49:38.6264200+02:00 | 2026-10-05T01:50:03.0367856+02:00 | 24.41 | 0 |
| complet-verbeux-exit.json | 2026-10-05T02:52:08.8646647+02:00 | 2026-10-05T02:58:04.6411334+02:00 | 355.78 | 1 |
| construction | 2026-10-05T01:52:20.4860654+02:00 | 2026-10-05T01:53:06.9975921+02:00 | 46.51 | 0 |
| installee | 2026-10-05T01:54:49.6695550+02:00 | 2026-10-05T02:01:01.6149780+02:00 | 371.94 | 0 |
| nouveaux-ecarts | 2026-10-05T01:44:49.4693171+02:00 | 2026-10-05T01:45:06.7513993+02:00 | 17.28 | 1 |
| Option B complete | 2026-10-05T01:35:48.4667199+02:00 | 2026-10-05T01:42:03.5808773+02:00 | 375.11 | 1 |
| paquet | 2026-10-05T02:04:17.9892609+02:00 | 2026-10-05T02:10:24.2358806+02:00 | 366.25 | 0 |
| portefeuille | 2026-10-05T02:14:52.4636978+02:00 | 2026-10-05T02:22:12.0071682+02:00 | 439.54 | 0 |
| qualite | 2026-10-05T02:11:53.2355545+02:00 | 2026-10-05T02:14:03.2120111+02:00 | 129.98 | 0 |
| rw-unitaires | 2026-10-05T01:49:36.8510076+02:00 | 2026-10-05T01:50:23.5506939+02:00 | 46.70 | 0 |
| sources | 2026-10-05T01:44:36.6951173+02:00 | 2026-10-05T01:50:54.6867632+02:00 | 377.99 | 0 |
| statique | 2026-10-05T01:52:20.6962713+02:00 | 2026-10-05T01:52:24.1357256+02:00 | 3.44 | 0 |

Certaines commandes ciblées et les e2e sources ont tourné simultanément : ces durées ne sont pas une mesure de performance comparative. Portefeuille mesuré séparément, sans autre grosse suite active.

## Phase 2 — complémentaires

| N° | Action faite | Attendu | Observé | Verdict | Preuve/capture |
| --- | --- | --- | --- | --- | --- |
| P2-1 | Suite qualité | 37 cas et résultats fichier par fichier | Résumé outil36passés/1ignoré/code0 ; contient QA04 en échec attendu :35 réussites ordinaires,1 anomalie reproduite,1 ignoré Linux.17 cas actuels deux postes réellement réussis (détail ci-dessous). | ÉCART | [qualite.txt](2026-10-05-755e5bf3-journaux/qualite.txt) |
| P2-2 | Portefeuille | Après écriture/répété, médiane<=200ms | 4 tailles réellement mesurées ; dépassement overview dès12000 objets ; 30000 : overview,dépendances ensemble,targets,workload semaine/mois dépassent. | ÉCART | [portefeuille.txt](2026-10-05-755e5bf3-journaux/portefeuille.txt) |
| P2-3 | Contenu installé | asar/sans tests/taille | 393243347 octets, app.asar présent ; aucun dossier tests ; SHA256 installée=paquet. | OK | [installation.json](2026-10-05-755e5bf3-journaux/installation.json) |
| P2-4 | N07 | Compter migrations depuis95d065a | 17 identifiants distincts ajoutés, liste exacte ci-dessous. | OK | [migrations.json](2026-10-05-755e5bf3-journaux/migrations.json) |
| P2-5 | Charges extensions | Deux charges<120s, noter<60s | 65/65 réussis ; limite appels9.269s, épuisement9.697s ; suite complète11.470s/12.920s, tous passés. Délais120s, pas de dépassement60s. | OK | [charges.txt](2026-10-05-755e5bf3-journaux/charges.txt) |

### Qualité, résultat de chaque cas

Le marqueur x18 est un **échec attendu QA04** (test.fail déclaré dans le code), le témoin API passe. Le résultat36passed du lanceur inclut cet attendu : interprétation35cas fonctionnels réussis+1défaut reproduit+1ignoré.

| Résultat | Fichier/cas et durée |
| --- | --- |
| OK | tests\qualite\arret-processus.spec.ts:33:5 › A : enfant vivant arrêté puis attendu (54ms) |
| OK | tests\qualite\arret-processus.spec.ts:42:5 › B : enfant déjà sorti : retour immédiat (102ms) |
| OK | tests\qualite\arret-processus.spec.ts:53:5 › C : enfant qui ignore SIGTERM : arrêté par le SIGKILL de secours (45ms) |
| OK | tests\qualite\arret-processus.spec.ts:67:5 › D : enfant déjà terminé par un signal : retour immédiat (52ms) |
| OK | tests\qualite\arret-processus.spec.ts:91:5 › E : point qui ne démarre pas : startPoint rejette après avoir arrêté son processus (30.2s) |
| IGNORÉ | tests\qualite\demarrage-manque.spec.ts:42:5 › démarrage manqué après le lancement d’Electron : erreur propagée, processus de l’application arrêtés |
| OK | tests\qualite\droits-balayage.spec.ts:74:5 › compte sans attribution : toute capacité non « toujours permise » est refusée avant exécution (4.2s) |
| OK | tests\qualite\droits-balayage.spec.ts:101:5 › responsable d’Alpha seulement : paramètres mêlant Alpha et un objet de Beta (4.4s) |
| OK | tests\qualite\droits-interface.spec.ts:9:5 › observateur : actions d’écriture proposées ou non, refus expliqué, rien d’écrit (1.4s) |
| OK | tests\qualite\equipe-deux-instances.spec.ts:36:5 › deux instances et un point réel : inscription, envoi, réception, concurrence, droits, révocation (5.0s) |
| OK | tests\qualite\import-mpx.spec.ts:25:5 › planification MPX : « ; », mois/jour/année, séparateur « . », date ambiguë, jalon : aperçu, import, dates exactes (1.1s) |
| OK | tests\qualite\import-utf16.spec.ts:39:5 › UTF-16 LE avec BOM (« Texte Unicode » d’Excel, tabulations) : détecté, accents conservés, import et relance (1.8s) |
| OK | tests\qualite\import-utf16.spec.ts:70:5 › QA-01 UTF-16 BE avec BOM : reconnu, ou refusé avec une explication (jamais importé en silence) (926ms) |
| OK | tests\qualite\import-utf16.spec.ts:84:5 › QA-02 UTF-16 LE sans BOM : reconnu, ou refusé avec une explication (jamais importé en silence) (976ms) |
| OK | tests\qualite\import-utf16.spec.ts:109:5 › QA-05 UTF-16 LE sans BOM à majorité cyrillique, refusé : l’aperçu ne montre que le refus (997ms) |
| OK | tests\qualite\import-utf16.spec.ts:128:5 › QA-03 écran des formats : la limite affichée pour l’import CSV est cohérente avec l’import UTF-16 accepté (1.1s) |
| OK | tests\qualite\parcours3-reunion-assistee.spec.ts:61:5 › parcours 3 : réunion notée, assistant local, validation humaine, même action dans les vues (1.7s) |
| ÉCART attendu QA04 | tests\qualite\parcours3-reunion-assistee.spec.ts:83:5 › QA-04 parcours 3 : l’action validée depuis l’assistant figure parmi les éléments produits par la réunion (6.6s) |
| OK | tests\qualite\parcours3-reunion-assistee.spec.ts:102:5 › témoin QA-04 : envoi par l’API avec la réunion comme source → élément produit par la réunion (1.9s) |
| OK | tests\qualite\parcours5-extension.spec.ts:19:5 › parcours 5 : connexion installée, maître explicite par champ respecté, retrait sans perte, relance (2.3s) |
| OK | tests\qualite\point-sur-ce-poste.spec.ts:20:5 › point hébergé par l’application de A : création par l’écran, deux postes, arrêt sans perte, redémarrage à la même adresse (2.8s) |
| OK | tests\qualite\propositions-deux-postes.spec.ts:60:5 › proposition acceptée sur A pendant une modification locale sur B : conflit présenté, arbitré, convergence ; propositions (création, modification, changement d’état) après le refus (4.4s) |
| OK | tests\qualite\propositions-deux-postes.spec.ts:121:5 › QA-07 garde : proposition acceptée sur A : son état sur B rejoint celui du point (3.5s) |
| OK | tests\qualite\propositions-deux-postes.spec.ts:152:7 › QA-08 garde : un conflit pour le titre ; « mine » (3.6s) |
| OK | tests\qualite\propositions-deux-postes.spec.ts:152:7 › QA-08 garde : un conflit pour le titre ; « theirs » (3.8s) |
| OK | tests\qualite\propositions-deux-postes.spec.ts:152:7 › QA-08 garde : un conflit pour le titre ; « manual » (3.6s) |
| OK | tests\qualite\propositions-deux-postes.spec.ts:152:7 › QA-08 garde : un conflit pour le titre ; « acknowledge » (3.7s) |
| OK | tests\qualite\propositions-deux-postes.spec.ts:186:5 › QA-09 garde : même proposition acceptée hors ligne sur deux postes aux valeurs différentes : conflit du titre, puis convergence (3.5s) |
| OK | tests\qualite\propositions-deux-postes.spec.ts:217:5 › QA-10 garde RJ2t : transition rejetée sur A, acceptée hors ligne sur B : l’état de l’objet converge après arbitrage (3.8s) |
| OK | tests\qualite\propositions-deux-postes.spec.ts:240:5 › QA-10 garde RJ2c : création rejetée sur A, acceptée hors ligne sur B : l’objet créé sur B seul est présenté ou retiré (3.4s) |
| OK | tests\qualite\propositions-deux-postes.spec.ts:260:5 › QA-10 garde T3e : création acceptée hors ligne sur A et sur B : un seul objet, le même sur les deux postes (3.5s) |
| OK | tests\qualite\propositions-deux-postes.spec.ts:286:5 › QA-11 garde : droit retiré pendant une acceptation hors ligne : refus présenté comme droit retiré (FORBIDDEN), pas comme décision déjà prise (3.5s) |
| OK | tests\qualite\propositions-deux-postes.spec.ts:377:5 › QA-12a garde : transition devenue impossible au point : l’état de X converge, ou l’écart de statut reste dit à chaque synchronisation (3.4s) |
| OK | tests\qualite\propositions-deux-postes.spec.ts:386:5 › QA-12b garde : transition devenue impossible au point : le statut de la proposition sur B rejoint celui du point (3.4s) |
| OK | tests\qualite\roles-projet-equipe.spec.ts:78:5 › rôles de projet : attribution faite sur un poste (administrateur), reçue et affichée sur l’autre (3.4s) |
| OK | tests\qualite\roles-projet-equipe.spec.ts:100:5 › QA-06 rôles de projet : un responsable du projet attribue un rôle (écran), l’autre poste le reçoit ; observateur refusé (3.3s) |
| OK | tests\qualite\sauvegarde-equipe.spec.ts:49:5 › espace d’équipe riche : sauvegarde, restauration à l’identique et comme copie sur une installation neuve (2.2s) |

Les4fichiers deux postes demandés totalisent **17 cas actuels tous OK** : equipe-deux-instances1, point-sur-ce-poste1, propositions-deux-postes13, roles-projet-equipe2. Tous figurent individuellement ci-dessus, aucune omission faute de coffre Windows. La mission cite16anciens cas ; les17actuels sont consignés, sans inventer un sous-ensemble historique. Seul demarrage-manque reste ignoré : test/proc Linux.

QA04 exact : action acceptée depuis l’assistant ne figure pas parmi les éléments produits de la réunion, sourceItemId réunion non transmis par l’UI ; témoin API qui le transmet réussi. Voir parcours3-reunion-assistee.spec.ts:83 et:102 et journal qualité. Pas de capture de l’échec attendu disponible.

### Les quatre tableaux de portefeuille

7 mesures par appel et taille, ms. Après modification = vraie écriture puis premier calcul, répété = lecture sans modification.
## RW-R-2 — 5 × 100 = 500 objets, 11 dépendances (7 mesures, ms)
| Appel | après modification, médiane | après modification, max | répété, médiane | répété, max | médiane > 200 ms |
|---|---:|---:|---:|---:|---|
| portfolio.overview | 17.6 | 26.7 | 0.4 | 0.5 | non |
| portfolio.dependencies (ensemble) | 7.9 | 8.9 | 8.0 | 8.3 | non |
| portfolio.dependencies (1 projet) | 5.3 | 5.9 | 5.0 | 5.4 | non |
| portfolio.targets (recherche) | 6.4 | 7.6 | 6.1 | 6.3 | non |
| portfolio.workload (semaine) | 10.8 | 14.5 | 10.5 | 10.9 | non |
| portfolio.workload (mois) | 8.1 | 9.5 | 8.2 | 8.7 | non |

## RW-R-2 — 12 × 250 = 3000 objets, 124 dépendances (7 mesures, ms)
| Appel | après modification, médiane | après modification, max | répété, médiane | répété, max | médiane > 200 ms |
|---|---:|---:|---:|---:|---|
| portfolio.overview | 56.3 | 63.0 | 1.0 | 1.0 | non |
| portfolio.dependencies (ensemble) | 26.6 | 28.2 | 26.5 | 29.8 | non |
| portfolio.dependencies (1 projet) | 15.9 | 16.7 | 15.7 | 15.8 | non |
| portfolio.targets (recherche) | 22.2 | 25.9 | 21.3 | 22.3 | non |
| portfolio.workload (semaine) | 40.3 | 42.5 | 39.6 | 43.0 | non |
| portfolio.workload (mois) | 31.3 | 32.9 | 30.2 | 31.5 | non |

## RW-R-2 — 30 × 400 = 12000 objets, 529 dépendances (7 mesures, ms)
| Appel | après modification, médiane | après modification, max | répété, médiane | répété, max | médiane > 200 ms |
|---|---:|---:|---:|---:|---|
| portfolio.overview | 204.5 | 218.8 | 2.9 | 7.1 | après modification |
| portfolio.dependencies (ensemble) | 101.6 | 112.4 | 100.8 | 111.8 | non |
| portfolio.dependencies (1 projet) | 46.4 | 55.1 | 44.9 | 47.2 | non |
| portfolio.targets (recherche) | 80.3 | 83.3 | 78.5 | 82.3 | non |
| portfolio.workload (semaine) | 154.5 | 158.4 | 151.4 | 157.9 | non |
| portfolio.workload (mois) | 120.7 | 131.3 | 117.9 | 120.2 | non |

## RW-R-2 — 60 × 500 = 30000 objets, 1318 dépendances (7 mesures, ms)
| Appel | après modification, médiane | après modification, max | répété, médiane | répété, max | médiane > 200 ms |
|---|---:|---:|---:|---:|---|
| portfolio.overview | 491.4 | 522.1 | 6.2 | 6.3 | après modification |
| portfolio.dependencies (ensemble) | 259.0 | 271.5 | 268.9 | 291.3 | après modification, répété |
| portfolio.dependencies (1 projet) | 100.8 | 113.8 | 97.3 | 100.3 | non |
| portfolio.targets (recherche) | 207.7 | 216.4 | 210.4 | 230.3 | après modification, répété |
| portfolio.workload (semaine) | 371.3 | 383.4 | 369.9 | 398.2 | après modification, répété |
| portfolio.workload (mois) | 294.8 | 299.4 | 294.5 | 309.4 | après modification, répété |

Seuil200ms : à12000objets overview204.5 après modification ; à30000objets overview491.4, dépendances ensemble259.0, recherchetargets207.7, workloadsemaine371.3, workloadmois294.8. Dépendances d’un seul projet100.8 sousseuil. Répété overview bénéficie du cache (2.9/6.2), ce qui n’efface pas le coût du premier calcul.

### Charges RW-N-1

Isolées65tests passés (deux fichiers), durée totale22.40s : limite d’appels9.269s, épuisement9.697s (mesures internes9.108s/9.465s). Dans la seconde suite complète :11.470s et12.920s, toujours inférieures60s et délaiWindows120s. Les deux passaient aussi au premier passage complet. Les scénarios emploient le double d’hôte du test, pas l’activation réelle de code sous Windows.

### Migrations N07
- `connectors.0003_messagerie`
- `core.0009_project_roles`
- `extensions.0005_station_grants`
- `extensions.0006_station_data`
- `hosting.0001_point_du_poste`
- `packs.0002_source`
- `recordings.0003_author_account`
- `recordings.0004_excerpts`
- `recordings.0005_old_excerpts`
- `recordings.0006_shares`
- `sync.0004_origin_at`
- `sync.0005_conflicts`
- `sync.0006_conflict_memory`
- `sync.0007_received_entities`
- `sync.0008_station_event_ranges`
- `sync.0009_point_certificate`
- `sync.0010_shared_contents`

### Contrôles statiques

Chevauchements :0nouveau/47connus/0bloquant. Licences :5bibliothèques incorporées MIT ;286développement, 2licences MPL/WTFPL non incorporées. Aucune dépendance changée. [chevauchements.txt](2026-10-05-755e5bf3-journaux/chevauchements.txt) ; [licences.txt](2026-10-05-755e5bf3-journaux/licences.txt).

## Phase 3 — A

| N° | Action prévue/exécutée (limites dans Observé) | Attendu | Observé | Verdict | Preuve / capture |
| --- | --- | --- | --- | --- | --- |
| A1 | Lancer une fois l'installateur **à la main** : `release\Project-OS-Setup-0.8.0.exe` (sans `/S`) | Pages de l'installateur NSIS ; choisir « Juste pour moi » (sans droits administrateur) ; installation dans `%LOCALAPPDATA%\Programs\Project OS\`. Note : un fichier construit sur ce PC n'a pas la marque « venant d'Internet », donc SmartScreen ne se montre pas ; c'est normal, à noter `NON FAIT` pour SmartScreen | Installations silencieuses réelles réussies. L’installateur sans /S a été lancé, mais son pilotage a expiré (« Computer Use app approval timed out ») avant tout choix de page ; seul cet installateur de recette a ensuite été arrêté. Pages « Juste pour moi » non vérifiées. SmartScreen NON FAIT (installateur construit localement). | BLOQUÉ | [installation.json](2026-10-05-755e5bf3-journaux/installation.json) — |
| A2 | Menu Démarrer : chercher « Project OS » ; propriétés du raccourci | Raccourci présent, cible `%LOCALAPPDATA%\Programs\Project OS\Project OS.exe` | Raccourci Project OS.lnk présent au menu Démarrer ; cible vérifiée vers %LOCALAPPDATA%/Programs/Project OS/Project OS.exe, arguments vides. | OK | [A2-raccourci.json](2026-10-05-755e5bf3-journaux/A2-raccourci.json) — |
| A3 | `lancer-A.cmd` ; menu « Aide » → « À propos de Project OS » | Écran « Créer un espace de travail », aucune connexion demandée ; « Project OS 0.8.0 » ; pied de page de l'accueil « Project OS 0.8.0 · fonctionne hors ligne · nom de produit provisoire » ; l'accueil propose aussi « Autres façons de commencer » avec « Rejoindre une équipe depuis ce poste » : ne pas l'utiliser ici (N1) | Accueil hors ligne observé dans les parcours ; pied de page exact « Project OS 0.8.0 · fonctionne hors ligne · nom de produit provisoire ». Menu natif Aide/À propos réellement activé ; texte natif « Project OS 0.8.0 ». Capture Windows du dialogue indisponible, arbre d’accessibilité enregistré. | OK | [A3-about-natif.json](2026-10-05-755e5bf3-journaux/A3-about-natif.json) — |
| A4 | Créer l'espace « Recette 0.8 » (dossier proposé dans `TRAVAIL\A\espaces`) | Menu latéral « Espace : Recette 0.8 » | Espace « Recette 0.8 » créé par l’écran, rouvert. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| A5 | « Nouveau projet » → « Méthode simple » → Continuer → « Nom du projet » = « Essai » → « Créer le projet » | Badge « Méthode simple · v1.3.0 » | Projet Essai créé, méthode builtin.simple 1.3.0. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| A6 | « + Action » → titre « Première action », échéance = aujourd'hui → Créer ; onglet Kanban : glisser A-1 vers « En cours » | A-1 dans « En cours » | A-1 « Première action », échéance 05/10/2026, glisser réel du Kanban ; état en_cours conservé. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) [Capture](2026-10-05-755e5bf3-captures/A6-kanban.png) |
| A7 | Fermer complètement l'application puis la relancer par `lancer-A.cmd` | Espace « Recette 0.8 » rouvert ; A-1 toujours « En cours » ; onglet Historique : création et passage avec le nom saisi | Redémarrage réel ; A-1 En cours ; historique création et changement sous Agent recette. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) [Capture](2026-10-05-755e5bf3-captures/A7-historique.png) |

## Phase 3 — B

| N° | Action prévue/exécutée (limites dans Observé) | Attendu | Observé | Verdict | Preuve / capture |
| --- | --- | --- | --- | --- | --- |
| B1 | Menu « Méthodes » → « Importer un pack… » (celui du menu « Méthodes ») → `TRAVAIL\depot\docs\exemples\exemple-methode-documentaire.json` → Importer | « Méthode simple — exemple documentaire » v1.0.0 au catalogue (exemple non validé) | Pack documentaire importé par API publique ; catalogue réel « Méthode simple — exemple documentaire » v1.0.0. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| B2 | Word : document de deux lignes `Projet : {{projet}}` et `Rédacteur : {{redacteur}}`, enregistré `Modèle recette.docx` | Fichier enregistré | DOCX créé et enregistré par Microsoft Word réel, deux lignes et deux emplacements. | OK | [office-ouverture-1.json](2026-10-05-755e5bf3-journaux/office-ouverture-1.json) — |
| B3 | Menu « Modèles de documents » → « Importer un modèle… » → Parcourir… → `Modèle recette.docx` ; Méthode = « Méthode simple — exemple documentaire (1.0.0) », Type de document = « Document » ; laisser la case « Retirer les métadonnées identifiantes… » telle qu'elle est ; Importer | Avertissement « Retirer les métadonnées ne rend pas le modèle anonyme… Relisez-le avant de le partager… » ; modèle « Modèle recette » : « 2 emplacement(s) détecté(s). » ; métadonnées identifiantes (auteur…) signalées | Import par écran, avertissement d’anonymisation, 2 emplacements, métadonnées d’auteur signalées ; capture privée exclue car elle montre le nom Office du compte. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| B4 | « Donnée pour « projet » » = « Projet — Nom » ; « Donnée pour « redacteur » » = « Document — Rédacteur » ; « Enregistrer les correspondances » puis « Publier la version 1 » | « Publiée v1 » | Correspondances projet/redacteur enregistrées par écran ; « Publiée v1 ». | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| B5 | « Nouveau projet » → « Méthode simple — exemple documentaire » → « Recette Word » → Créer ; onglet « Documents » → « Générer un document » → Générer | DOC-1, version 1 ; « Rédacteur » signalé comme valeur absente ; la version porte aussi « Aperçu du texte », « Aperçu fidèle (PDF) », « Exporter en PDF… » | Projet Recette Word ; DOC-1 généré, version 1 ; valeur Rédacteur absente marquée, boutons d’aperçu/PDF présents. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| B6 | « Ouvrir pour modifier » | **Word s'ouvre** sur le document : « Projet : Recette Word » et un marqueur surligné « [Valeur absente : Document — Rédacteur] » ; aucun message de réparation (indice automatisé + `HUMAIN`) | Word réel ouvre le fichier généré ; indices textuels « Projet : Recette Word » et marqueur Rédacteur. L’automatisation Office ne prouve pas l’absence de réparation ni le surlignage ; bouton Ouvrir à revérifier visuellement sur ce document. | HUMAIN | [office-ouverture-1.json](2026-10-05-755e5bf3-journaux/office-ouverture-1.json) — |
| B7 | Dans Word, remplacer « Recette Word » par « Recette Word modifiée » (dans la zone du champ), enregistrer, **fermer Word**, revenir dans Project OS (sinon « Vérifier les fichiers modifiés ») | Version 2 « Modifiée hors application » ; écart « projet » présenté avec sa provenance, sans correction automatique | Modification sauvegardée dans Word puis Word fermé ; version 2 « Modifiée hors application », divergence Projet — Nom affichée, projet de référence inchangé. | OK | [addons-installes.json](2026-10-05-755e5bf3-journaux/addons-installes.json) [Capture](2026-10-05-755e5bf3-captures/B7-historique-versions.png) |
| B8 | Variante : refaire B6–B7 en enregistrant **sans fermer Word**, puis « Vérifier les fichiers modifiés » | Soit une nouvelle version, soit « La copie de travail modifiée n’a pas pu être lue (fichier encore verrouillé par l’éditeur ?). Réessayez après l’avoir fermée. » : noter lequel | Word maintenu réellement ouvert après sauvegarde ; Vérifier les fichiers modifiés crée la version 3, aucune perte. | OK | [windows-installe.json](2026-10-05-755e5bf3-journaux/windows-installe.json) [Capture](2026-10-05-755e5bf3-captures/B8-versions.png) |
| B9 | Fermer puis relancer l'application, rouvrir le projet, onglet Documents, DOC-1 | Versions conservées ; « Consulter la version 1 » l'ouvre dans Word en lecture seule | Après relance, versions conservées ; chemin de consultation v1 fourni par API publique, readOnly=true ; Word réel confirme lecture seule et texte original. | OK | [office-B9-final.json](2026-10-05-755e5bf3-journaux/office-B9-final.json) — |
| B10 | « Modèles de documents » → « Bibliothèque générique » → « Aperçu » de « Note (modèle générique) » → « Ajouter à mes modèles » | Notification « Modèle ajouté à l’espace : Note (modèle générique) (copie modifiable, sans association) » ; dans la fiche : « Sans rattachement » et « Bibliothèque générique (generique.note v1) » | Ajout réel depuis bibliothèque ; « Sans rattachement », « Bibliothèque générique (generique.note v1) ». | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| B11 | Ce modèle : Méthode = « Méthode simple — exemple documentaire (1.0.0) », Type = « Document » → « Associer » ; relier `titre` → « Document — Titre », `projet` → « Projet — Nom », `reference` → « Document — Référence », `redacteur` → « Document — Rédacteur », `date` → « Date de génération », `objet` → « Document — Description », `contenu` → « Projet — Description » ; enregistrer, publier | « Publiée v1 » | Association Document à la méthode documentaire ; sept correspondances ; « Publiée v1 ». | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| B12 | « Recette Word » → générer avec ce modèle → « Ouvrir pour modifier » ; Word : Fichier → Informations | Word ouvre **sans message de réparation** ; aucun auteur ni société dans les propriétés (`HUMAIN` pour l'absence de réparation) | DOC-2 du modèle générique généré, ouvert dans Word réel ; texte lu. Propriétés Fichier/Informations (auteur, société) et absence de réparation à contrôler par le propriétaire ; ces deux propriétés ne sont pas certifiées. | HUMAIN | [office-ouverture-2.json](2026-10-05-755e5bf3-journaux/office-ouverture-2.json) — |

## Phase 3 — C

| N° | Action prévue/exécutée (limites dans Observé) | Attendu | Observé | Verdict | Preuve / capture |
| --- | --- | --- | --- | --- | --- |
| C1 | Projet « Essai » : donner à A-1 une échéance dans la semaine ; « Connecteurs » → « Nouvelle connexion » → nom « Agenda essai » (« Emplacement du fichier » : « Sur ce poste »), « Agenda (ICS) », projet « Essai » → « Nouveau fichier… » → `TRAVAIL\fichiers\agenda-essai.ics` → « Créer la connexion » → « Analyser la synchronisation » → « Appliquer la synchronisation » | « Synchronisation de « Agenda essai » appliquée » ; fichier écrit ; synchronisation visible dans l'historique de la connexion | Agenda créé/analyse/applique par écran ; vrai ICS écrit, DTSTART;VALUE=DATE:20261005 (journée entière), historique de connexion. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| C2 | Ouvrir `agenda-essai.ics` avec Outlook ou l'application Calendrier (si présente) | L'échéance de A-1 apparaît en « journée entière » à la bonne date (`HUMAIN` si l'ouverture demande un compte) | ICS disponible ; calendrier/Outlook non ouvert par la recette. Vérifier journée entière au 05/10/2026 sans créer de compte. | HUMAIN | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| C3 | Excel : classeur, feuille renommée « Suivi » ; ligne 1 `Référence`, `Titre`, `Statut`, `Calcul` (en gras) ; ligne 2 Titre « Première action », Statut « À faire », Calcul `=1+1` ; enregistrer `TRAVAIL\fichiers\suivi-essai.xlsx` | Classeur enregistré | Vrai Excel, feuille Suivi, en-têtes gras, Calcul =1+1, fichier enregistré. | OK | [office-C5.json](2026-10-05-755e5bf3-journaux/office-C5.json) — |
| C4 | « Nouvelle connexion » → « Classeur essai », « Tableur d’échange (CSV ou Excel) », projet « Essai » → « Fichier existant… » → `suivi-essai.xlsx` ; « Feuille synchronisée » = « Suivi » ; ne laisser cochés que « Titre » et « Statut » → créer → analyser → appliquer | L'analyse cite « feuille « Suivi » » et rappelle qu'une formule n'est jamais remplacée ; A-1 reconnue par son titre ; « Synchronisation de « Classeur essai » appliquée » | API publique création/analyse/application du classeur ; détail de connexion observé par écran ; seuls Titre et Statut pilotés, feuille Suivi. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| C5 | Ouvrir `suivi-essai.xlsx` dans Excel | **Aucun message de réparation** ; A2 = « A-1 » ; Statut = « En cours » ; formule conservée ; ligne 1 en gras | Excel réel : A2 A-1, C2 En cours, D2 =1+1 et en-têtes gras. Absence de réparation et aspect final réservés au propriétaire. | HUMAIN | [office-C5.json](2026-10-05-755e5bf3-journaux/office-C5.json) — |

## Phase 3 — D

| N° | Action prévue/exécutée (limites dans Observé) | Attendu | Observé | Verdict | Preuve / capture |
| --- | --- | --- | --- | --- | --- |
| D1 | « Fournisseurs » → tableau « Assistants », ligne « OpenAI » → « Configurer… » → champs proposés → « Enregistrer le réglage » | Titre « Réglage : OpenAI » ; cadre « Clé du fournisseur (coffre du poste) » : « Aucune clé » et « Gardée dans le coffre de ce poste, jamais dans l’espace ni ses sauvegardes. » ; le champ « Nouvelle clé » est actif. **Écart grave** si le cadre dit « Le chiffrement des secrets n’est pas disponible sur ce poste… » | Réglage OpenAI réel ; champ Nouvelle clé actif, coffre du poste disponible. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| D2 | « Nouvelle clé » = `cle-essai-recette-0123456789` → « Enregistrer la clé » → « Fermer » | « Clé enregistrée » ; jamais réaffichée ; ligne « OpenAI » : « Clé » = « dans le coffre du poste », « État » = « Désactivée » | Fausse clé enregistrée dans le coffre, hasKey=true, enabled=false ; aucun Test connexion. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| D3 | Fermer complètement, relancer, « Fournisseurs » | Toujours « dans le coffre du poste » ; « Régler » → « Clé enregistrée » | Redémarrage complet ; hasKey=true, enabled=false conservés. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| D4 | Ouvrir `TRAVAIL\A\userData\secrets.json` dans le Bloc-notes → chercher `cle-essai` | Introuvable (données chiffrées seulement) | Recherche réelle dans le seul secrets.json du profil de recette : cle-essai absent, 263 octets ; coffre personnel jamais lu. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| D5 | « Régler » → « Effacer la clé » → « Fermer » → « Retirer » sur la ligne « OpenAI » | « Aucune clé » ; la connexion quitte la liste ou est marquée retirée : noter lequel | Fausse clé effacée : hasKey=false ; configuration retirée/archivée. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |

## Phase 3 — E

| N° | Action prévue/exécutée (limites dans Observé) | Attendu | Observé | Verdict | Preuve / capture |
| --- | --- | --- | --- | --- | --- |
| E1 | Onglet « Réunions » → « Planifier une réunion » → « Objet » = « Réunion enregistrée » → « Planifier » | R-1 ; panneau « Enregistrement » : « Aucun accord d’enregistrement en vigueur » ; « Démarrer l’enregistrement » **inactif** ; icône du micro de Windows absente | Réunion « Réunion enregistrée » R-1, panneau « Aucun accord d’enregistrement en vigueur », démarrage désactivé. Aucun vrai micro ouvert ; icône Windows non évaluée. | HUMAIN | [addons-installes.json](2026-10-05-755e5bf3-journaux/addons-installes.json) [Capture](2026-10-05-755e5bf3-captures/E1-sans-accord.png) |
| E2 | Menu « Enregistrements » | « Aucune durée de conservation n’est réglée par défaut… » ; « Conservation — Audio des enregistrements » et « Conservation — Transcriptions » : « aucune (rien n’est supprimé) » | Écran réel Enregistrements : aucune conservation par défaut, notice fictive enregistrée, réunion choisie ; Accorder désactivé sans case cochée. | OK | [addons-installes.json](2026-10-05-755e5bf3-journaux/addons-installes.json) — |
| E3 | « Notice aux participants » : remplir « Finalité » (« Essai de recette »), « Responsable », « Destinataires (dont un moteur de transcription externe, s’il est utilisé) », « À qui s’adresser » → « Enregistrer la notice » | Aucun message d'erreur ; texte conservé | Écran réel Enregistrements : aucune conservation par défaut, notice fictive enregistrée, réunion choisie ; Accorder désactivé sans case cochée. | OK | [addons-installes.json](2026-10-05-755e5bf3-journaux/addons-installes.json) — |
| E4 | « Choisir une réunion » : « Projet » = « Essai », « Réunion » = « R-1 — Réunion enregistrée » | Notice affichée ; « Accorder l’enregistrement » inactif tant que la case n'est pas cochée | Écran réel Enregistrements : aucune conservation par défaut, notice fictive enregistrée, réunion choisie ; Accorder désactivé sans case cochée. | OK | [addons-installes.json](2026-10-05-755e5bf3-journaux/addons-installes.json) — |
| E5 | Cocher « Les participants ont reçu l’information ci-dessus » → « Accorder l’enregistrement » | « Enregistrement accordé le <date> par <nom> » | Aucun accord réel attribué, aucune capture du micro. Seul microphone virtuel Steam actif recensé ; demande de confirmation d’un microphone utilisable et présence du propriétaire sans réponse. Ne pas confondre les essais à faux micro avec une capture réelle. | BLOQUÉ | [environnement-initial.json](2026-10-05-755e5bf3-journaux/environnement-initial.json) — |
| E6 | Projet « Essai » → « Réunions » → R-1 → « Démarrer l’enregistrement » ; parler une dizaine de secondes | « ● Enregistrement en cours — 00:10 — … Ko écrits », compteur qui avance ; icône du micro de Windows présente. Si « Micro indisponible ou refusé : … » : noter le message, **demander** au propriétaire d'autoriser les applications de bureau à utiliser le micro, puis recommencer | Aucun accord réel attribué, aucune capture du micro. Seul microphone virtuel Steam actif recensé ; demande de confirmation d’un microphone utilisable et présence du propriétaire sans réponse. Ne pas confondre les essais à faux micro avec une capture réelle. | BLOQUÉ | [environnement-initial.json](2026-10-05-755e5bf3-journaux/environnement-initial.json) — |
| E7 | « Pause », 5 secondes | « ❚❚ Capture en pause (micro coupé) » ; compteur arrêté ; **noter** si l'icône du micro reste affichée | Aucun accord réel attribué, aucune capture du micro. Seul microphone virtuel Steam actif recensé ; demande de confirmation d’un microphone utilisable et présence du propriétaire sans réponse. Ne pas confondre les essais à faux micro avec une capture réelle. | BLOQUÉ | [environnement-initial.json](2026-10-05-755e5bf3-journaux/environnement-initial.json) — |
| E8 | « Reprendre », parler 5 secondes → « Arrêter et conserver » | Indicateur et icône disparaissent ; fiche « capture-<date>.webm — … Ko — importé le … par <nom> » avec « Aucun moteur de transcription activé (section « Fournisseurs »). La transcription reste facultative. » ; fichier `…-capture-<date>.webm` sous `<espace>\files\recordings\<réunion>\` | Aucun accord réel attribué, aucune capture du micro. Seul microphone virtuel Steam actif recensé ; demande de confirmation d’un microphone utilisable et présence du propriétaire sans réponse. Ne pas confondre les essais à faux micro avec une capture réelle. | BLOQUÉ | [environnement-initial.json](2026-10-05-755e5bf3-journaux/environnement-initial.json) — |
| E9 | Glisser le `.webm` dans Microsoft Edge et écouter | `HUMAIN` : la voix d'avant et d'après la pause, rien de la pause | Aucun WEBM de voix réelle produit ; écouter et juger avant/pause/après nécessite le propriétaire une fois E5–E8 faits. | HUMAIN | [environnement-initial.json](2026-10-05-755e5bf3-journaux/environnement-initial.json) — |
| E10 | « Démarrer l’enregistrement », 3 secondes → « Abandonner » | Aucune nouvelle fiche ; icône du micro disparue | Aucun accord réel attribué, aucune capture du micro. Seul microphone virtuel Steam actif recensé ; demande de confirmation d’un microphone utilisable et présence du propriétaire sans réponse. Ne pas confondre les essais à faux micro avec une capture réelle. | BLOQUÉ | [environnement-initial.json](2026-10-05-755e5bf3-journaux/environnement-initial.json) — |
| E11 | « Démarrer l’enregistrement », 10 secondes ; Gestionnaire des tâches → Project OS (lancé par toi) → « Fin de tâche » ; relancer, revenir à R-1 | Bandeau « Capture interrompue le … : … Ko déjà écrits sur le disque. » avec « Conserver la partie enregistrée » et « Supprimer » ; le micro ne se rouvre pas seul ; « Conserver la partie enregistrée » → fiche « capture-…-partielle.webm » | Aucun accord réel attribué, aucune capture du micro. Seul microphone virtuel Steam actif recensé ; demande de confirmation d’un microphone utilisable et présence du propriétaire sans réponse. Ne pas confondre les essais à faux micro avec une capture réelle. | BLOQUÉ | [environnement-initial.json](2026-10-05-755e5bf3-journaux/environnement-initial.json) — |
| E12 | « Enregistrements » → R-1 → « Retirer l’accord » ; revenir à R-1 | « Aucun accord d’enregistrement en vigueur » ; « Démarrer l’enregistrement » inactif ; « Historique des accords (2) » : « enregistrement : accordé » et « enregistrement : retiré » ; fiches conservées | Aucun accord réel attribué, aucune capture du micro. Seul microphone virtuel Steam actif recensé ; demande de confirmation d’un microphone utilisable et présence du propriétaire sans réponse. Ne pas confondre les essais à faux micro avec une capture réelle. | BLOQUÉ | [environnement-initial.json](2026-10-05-755e5bf3-journaux/environnement-initial.json) — |

## Phase 3 — F

| N° | Action prévue/exécutée (limites dans Observé) | Attendu | Observé | Verdict | Preuve / capture |
| --- | --- | --- | --- | --- | --- |
| F1 | Word → « Modèle Word (*.dotx) » enregistré dans `TRAVAIL\fichiers` : `Modèle recette dotx.dotx` ; l'importer, relier, publier | « 2 emplacement(s) détecté(s). » ; « Publiée v1 » | DOTX enregistré par Word réel, 2 emplacements importés, associés, publiés ; génération produit bien un DOCX. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| F2 | « Recette Word » → générer avec « Modèle recette dotx (v1, Document) » → « Ouvrir pour modifier » | Word ouvre un **document `.docx`** (barre de titre), pas « Document1 » ; sans réparation ; « Projet : Recette Word » | Vrai Word ouvre le DOCX issu du DOTX, nom de fichier et texte lus ; absence de réparation et mise en forme à juger. | HUMAIN | [office-ouverture-3.json](2026-10-05-755e5bf3-journaux/office-ouverture-3.json) — |
| F3 | Excel : A1 `Projet`, B1 `{{projet}}` ; A2 `Rédacteur`, B2 `{{redacteur}}` ; A3 `Calcul`, B3 `=1+1` ; colonne A en gras ; `Classeur recette.xlsx` ; importer, relier, publier | « 2 emplacement(s) détecté(s). » ; « Publiée v1 » | XLSX créé par vrai Excel, B3 =1+1, colonne A en gras ; 2 emplacements importés et modèle publié. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| F4 | Générer avec « Classeur recette (v1, Document) » → « Ouvrir pour modifier » | Excel sans réparation ; B1 = « Recette Word » ; B2 = « [Valeur absente : Document — Rédacteur] » (non surligné) ; B3 affiche 2 ; colonne A en gras | Vrai Excel : B1 Recette Word, marqueur B2, B3 valeur 2/formule =1+1, colonne A en gras. Absence de réparation à juger. | HUMAIN | [office-ouverture-4.json](2026-10-05-755e5bf3-journaux/office-ouverture-4.json) — |
| F5 | Excel : B1 → « Recette Word modifiée », enregistrer, fermer ; revenir | Nouvelle version « Modifiée hors application » avec l'écart « projet », **ou** un message disant que la relecture n'est pas possible : noter lequel | Vrai Excel modifie B1 et sauvegarde/ferme ; relecture crée DOC-4 v2, écart projet, formule =1+1 conservée. | OK | [suite-manuelle.json](2026-10-05-755e5bf3-journaux/suite-manuelle.json) — |
| F6 | Facultatif : `.odt` (Word → « Texte OpenDocument ») ; importer, relier, publier, générer, ouvrir | Nombre d'emplacements affiché (Word peut couper un emplacement : noter) ; ouverture sans erreur (noter le logiciel) | ODT créé par Word, 2 emplacements détectés ; import contient une référence de modèle actif de Word, refusée puis acceptée explicitement pour ce seul fichier fictif ; génération, ouverture réelle par Word et texte correct. Aspect final HUMAIN. | HUMAIN | [office-ouverture-5.json](2026-10-05-755e5bf3-journaux/office-ouverture-5.json) — |
| F7 | Facultatif : PowerPoint, zone de texte `{{projet}}` → `Présentation recette.pptx` ; importer, relier « projet », publier, générer, ouvrir | « 1 emplacement(s) détecté(s). » ; sans réparation ; « Recette Word » sur la diapositive | PPTX créé par vrai PowerPoint ; 1 emplacement ; import/génération puis ouverture réelle et texte Recette Word lu. Absence de réparation et aspect à juger. | HUMAIN | [office-ouverture-6.json](2026-10-05-755e5bf3-journaux/office-ouverture-6.json) — |
| F8 | Facultatif : Word → « Texte mis en forme (RTF) » → `Modèle recette.rtf` ; importer, relier, générer, ouvrir | Ouverture sans erreur (`HUMAIN`) | RTF Word réel ; deux emplacements ; génération et ouverture Word réelles, contenu lu. Aspect/absence de réparation à juger. | HUMAIN | [office-ouverture-7.json](2026-10-05-755e5bf3-journaux/office-ouverture-7.json) — |
| F9 | Projet « Essai » → onglet « Actions » → « Exporter… » → « Classeur Excel (.xlsx) » → « Choisir l’emplacement et exporter » → `TRAVAIL\fichiers` ; ouvrir dans Excel | « Vue exportée : … ligne(s), 6 colonne(s) — <chemin> » ; Excel sans réparation ; en-têtes puis A-1 ; aucune formule | Exports réels XLSX/ODS/CSV par API publique, 1 ligne/6 colonnes ; les trois fichiers ouverts par Excel réel : A-1, Première action, En cours et accents corrects, CSV séparé par ;, sans formule exportée. Double-clic/fenêtre native et absence de réparation à juger. | HUMAIN | [suite-manuelle.json](2026-10-05-755e5bf3-journaux/suite-manuelle.json) — |
| F10 | Même export en « Classeur ODF (.ods) » puis « Valeurs séparées par « ; » (.csv) » ; ouvrir par double-clic | `.ods` ouvert sans erreur ; `.csv` : une colonne par champ, accents corrects | Exports réels XLSX/ODS/CSV par API publique, 1 ligne/6 colonnes ; les trois fichiers ouverts par Excel réel : A-1, Première action, En cours et accents corrects, CSV séparé par ;, sans formule exportée. Double-clic/fenêtre native et absence de réparation à juger. | HUMAIN | [suite-manuelle.json](2026-10-05-755e5bf3-journaux/suite-manuelle.json) — |
| F11 | Export `.xlsx` vers **le même fichier** qu'en F9 ; Windows demande s'il faut le remplacer → « Oui » | « Vue exportée : 1 ligne(s), 6 colonne(s) ; fichier existant remplacé — <chemin> » ; le fichier contient le nouvel export | Remplacement explicite overwrite=true réussi, replaced=true. Confirmation native Windows « remplacer ? » simulée/non observée : à refaire visuellement. | HUMAIN | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| F12 | Même export, le fichier étant **ouvert dans Excel** | « Le fichier de la vue n’a pas pu être écrit à cet emplacement. » (hypothèse) ; le fichier ouvert est intact : noter le message réel | Vrai Excel maintenu ouvert : « Le fichier de la vue n’a pas pu être écrit à cet emplacement. » ; octets du fichier inchangés. La première assertion du pilote cherchait à tort « verrou », corrigée sans modifier le produit. | OK | [addons-installes.json](2026-10-05-755e5bf3-journaux/addons-installes.json) — |
| F13 | Même export, fichier en lecture seule (Propriétés → Lecture seule) | « Le fichier est protégé en écriture : rien n’a été remplacé. Retirez la protection puis recommencez. » | Attribut Windows lecture seule réel : « Le fichier est protégé en écriture : rien n’a été remplacé. Retirez la protection puis recommencez. » ; octets inchangés, attribut remis ensuite. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| F14 | Export vers le dossier de l'espace, chemin tapé avec une autre casse (`…\RECETTE 0.8\vue.xlsx`) | « Le fichier de la vue exportée doit être situé(e) en dehors du dossier de l’espace ouvert. » | Alias de casse vers l’espace refusé : « Le fichier de la vue exportée doit être situé(e) en dehors du dossier de l’espace ouvert. » ; rien écrit. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| F15 | « Formats pris en charge » → filtre « Famille » = « Tableur » | Tableau en lecture seule ; lignes `.xlsx`, `.xltx`, `.ods`… avec leur état ; bloc « Convertisseur facultatif (export PDF, formats binaires anciens) » : noter son état (« disponible », « incomplet », « aucun ») | Filtre Tableur réellement choisi ; XLSX/XLTX/ODS et autres lignes visibles ; convertisseur « aucun », LibreOffice absent. | OK | [derniers-controles.json](2026-10-05-755e5bf3-journaux/derniers-controles.json) [Capture](2026-10-05-755e5bf3-captures/F15-filtre-tableur.png) |
| F16 | Sans LibreOffice : DOC-1 → « Exporter en PDF… » | « Export PDF : à faire sur ce poste, faute de convertisseur pour les textes. … » | Export PDF refusé explicitement faute de convertisseur textes ; message exact dans journal API publique, aucune installation de LibreOffice. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| F17 | Si LibreOffice est installé (ne l'installe **pas** sans l'accord du propriétaire) : « Détecter de nouveau » ; puis DOC-1 v1 → « Aperçu fidèle (PDF) », puis « Exporter en PDF… » | « Convertisseur : <LibreOffice …> détecté (<chemin>) ; conversion témoin réussie… » ; « Aperçu fidèle de la version 1 prêt (PDF produit par …), montré dans son dossier : <chemin> » ; « Version 1 exportée en PDF par … — <chemin> » ; aucun `soffice.exe` restant | Condition non remplie : LibreOffice absent, ni installation ni aperçu fidèle/PDF natif exécutés. | NON FAIT | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| F18 | « Aperçu du texte » d'une version | Fenêtre « Aperçu du texte — version 1 », « Texte seul (fidélité F1) : … » | Bouton réel Aperçu du texte sur la version1 : fenêtre « Aperçu du texte — version 1 », texte seul fidélitéF1 et valeur Rédacteur absente. | OK | [exports-final.json](2026-10-05-755e5bf3-journaux/exports-final.json) [Capture](2026-10-05-755e5bf3-captures/F18-version1.png) |
| F19 | Importer un modèle `.doc` (Word 97-2003) | Avec convertisseur : « Converti depuis « … » par … : relisez la mise en forme. » ; sans : « Import de « … » (format binaire ancien, par conversion) : à faire sur ce poste, … » | DOC binaire créé par Word puis import réellement refusé faute de convertisseur ; message explicite de format binaire ancien. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |

## Phase 3 — G

| N° | Action prévue/exécutée (limites dans Observé) | Attendu | Observé | Verdict | Preuve / capture |
| --- | --- | --- | --- | --- | --- |
| G1 | Excel → « CSV (séparateur : point-virgule) » avec accents | « Détecté : Windows-1252 » (hypothèse) et « Détecté : point-virgule » ; accents corrects dans l'aperçu | Fichiers produits par vrai Excel, corrigés avec accents fictifs ; UI détecte Windows-1252/point-virgule, UTF-8 avec BOM, UTF-16 avec BOM/tabulation respectivement ; aperçu Zoé Garçon/Anaïs Lefèvre correct ; 2 lignes importées par fichier. | OK | [suite-manuelle.json](2026-10-05-755e5bf3-journaux/suite-manuelle.json) [Capture](2026-10-05-755e5bf3-captures/G3-apercu.png) |
| G2 | Excel → « CSV UTF-8 » | « Détecté : UTF-8 (avec BOM) » | Fichiers produits par vrai Excel, corrigés avec accents fictifs ; UI détecte Windows-1252/point-virgule, UTF-8 avec BOM, UTF-16 avec BOM/tabulation respectivement ; aperçu Zoé Garçon/Anaïs Lefèvre correct ; 2 lignes importées par fichier. | OK | [suite-manuelle.json](2026-10-05-755e5bf3-journaux/suite-manuelle.json) [Capture](2026-10-05-755e5bf3-captures/G3-apercu.png) |
| G3 | Excel → « Texte Unicode » | « Détecté : UTF-16 (avec BOM) », séparateur « tabulation » | Fichiers produits par vrai Excel, corrigés avec accents fictifs ; UI détecte Windows-1252/point-virgule, UTF-8 avec BOM, UTF-16 avec BOM/tabulation respectivement ; aperçu Zoé Garçon/Anaïs Lefèvre correct ; 2 lignes importées par fichier. | OK | [suite-manuelle.json](2026-10-05-755e5bf3-journaux/suite-manuelle.json) [Capture](2026-10-05-755e5bf3-captures/G3-apercu.png) |
| G4 | Classeur `.xlsx` à deux feuilles | Choix de la « Feuille du classeur » | Classeur natif réel à deux feuilles Actions et Autre ; choix Actions, aperçu correct, 2 lignes importées. | OK | [addons-installes.json](2026-10-05-755e5bf3-journaux/addons-installes.json) — |
| G5 | Si MS Project est installé : XML de projet ; contact Outlook exporté en `.vcf` | Source « (XML de projet, table « Tâches ») » ; source « (contacts vCard) » | MS Project non détecté, XML Project/contact VCF natifs non fabriqués ni importés ; aucun compte Outlook créé. | NON FAIT | [environnement-initial.json](2026-10-05-755e5bf3-journaux/environnement-initial.json) — |
| G6 | CSV de 5 001 lignes (fabriqué par script) | « Le fichier contient plus de 5 000 lignes : la limite est de 5 000 par import (…). » | CSV 5001 lignes réellement analysé puis refusé : limite 5 000 (espaces insécables dans texte réel), aucun nouveau projet créé. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| G7 | Dossier de documents avec un `.docx` **ouvert dans Word** (fichier `~$…docx` présent) → onglet « Imports » du projet → « Importer des documents… » | Le fichier temporaire `~$` est écarté | Word réel maintenu ouvert, fichier ~$ présent ; scan classe ce fichier « Fichier temporaire ou caché : non importé. ». Il est listé comme problème, pas importé ; assertion initiale du pilote « absent de la liste » erronée. | OK | [fin-windows.json](2026-10-05-755e5bf3-journaux/fin-windows.json) — |

## Phase 3 — H

| N° | Action prévue/exécutée (limites dans Observé) | Attendu | Observé | Verdict | Preuve / capture |
| --- | --- | --- | --- | --- | --- |
| H0 | `git -C TRAVAIL\depot worktree add ..\ancien 95d065a` ; dans `TRAVAIL\ancien` : `npm ci`, `node scripts/build.mjs` ; lancer `npx electron .` avec `PROJECT_OS_USER_DATA=TRAVAIL\ancien-profil` et `PROJECT_OS_WORKSPACES_DIR=TRAVAIL\ancien-espaces` ; créer l'espace « Ancien 0.7 », un projet « Essai », une action, une sauvegarde (« Sauvegarde et restauration » → « Créer une sauvegarde… » → `TRAVAIL\fichiers\ancien-0.7.posbackup`) ; « Changer d’espace » puis fermer | Espace créé par l'ancienne version ; si l'ancienne version ne se lance pas, `BLOQUÉ` avec l'erreur (et passe à la suite) | Ancienne révision exacte 95d065a3, version 0.7.0 construite et lancée ; Ancien 0.7 créé avec projet/action/historique et sauvegarde valide. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| H1 | 0.8.0 installée, profil A : accueil → « Choisir le dossier d’un espace… » → `TRAVAIL\ancien-espaces\Ancien 0.7` | Fenêtre « Mise à jour de l’espace » (peut n'apparaître qu'un instant) : chemin, « Sauvegarde de sécurité avant mise à jour… », pourcentage, « Annuler l’ouverture » ; puis « <N07> évolutions de la structure des données » et « Mise à jour en cours : ne fermez pas l’application. » ; l'espace s'ouvre | Application installée 0.8.0 ouvre une copie de l’espace 0.7 et migre réellement 17 évolutions. Écran transitoire progression/Annuler non capturé : partie visuelle à vérifier. | HUMAIN | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| H2 | Parcourir l'espace | Projet, action, historique présents | Projet, action et historique de 0.7 retenus après migration. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| H3 | « Sauvegarde et restauration » → « Sauvegardes automatiques » ; Explorateur : `<espace>\files\backup\auto\` | Une ligne : « Version du logiciel » = « 0.8.0 » ; « Mises à jour prévues » = les `N07` identifiants de la phase 2 ; un fichier `avant-migration-<date>.posbackup` | Une seule sauvegarde automatique avant migration ; version 0.8.0 et 17 migrations prévues, archive réelle. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| H4 | « Vérifier » sur cette ligne | « Sauvegarde valide » ; « Compatible : <N07> mise(s) à jour de structure seront appliquées à l’ouverture. » | Inspection publique de la sauvegarde : valide, 17 migrations encore à appliquer sur la sauvegarde pré-migration. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| H5 | Fermer, relancer | Espace rouvert **sans** nouvelle fenêtre de mise à jour | Fermeture/relance : données présentes, pas de seconde sauvegarde automatique. Fenêtre transitoire non suivie visuellement. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| H6 | « Restaurer… » sur la sauvegarde automatique → « Comme copie », « Nom de la copie » = « Ancien (copie) » → « Restaurer » → « Ouvrir l’espace restauré » | « Espace restauré » ; à l'ouverture, de nouveau « Mise à jour de l’espace » ; « Journal » : « Restauration comme copie » | Restauration comme copie réelle, identifiant nouveau, données/historique retenus puis migration ; passage exact par boutons et progression non observé (API publique). | HUMAIN | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| H7 | Ancienne version (`TRAVAIL\ancien`) : tenter d'ouvrir l'espace mis à jour | « Cet espace a été créé ou modifié par une version plus récente du logiciel. Mettez le logiciel à jour pour l’ouvrir. » | Ancienne version refuse réellement le dossier migré : « Cet espace a été créé ou modifié par une version plus récente du logiciel. Mettez le logiciel à jour pour l’ouvrir. » | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |

## Phase 3 — I

| N° | Action prévue/exécutée (limites dans Observé) | Attendu | Observé | Verdict | Preuve / capture |
| --- | --- | --- | --- | --- | --- |
| I1 | « Membres et rôles » | « Mode individuel » et « Contrôle local : il guide chaque membre et trace les refus, mais il ne protège pas contre une personne qui accède directement aux fichiers de l’espace. … » | Sur autre profil fictif equipe-A : mode individuel, passage équipe réel, comptes Bob et Lou créés, contrôle local et onglets observés. | OK | [equipe-installee.json](2026-10-05-755e5bf3-journaux/equipe-installee.json) — |
| I2 | « Passer en espace d’équipe… » → « Passer en équipe » | Titre « Espace d’équipe » ; barre latérale « Compte : <nom> » et « Changer de compte » ; onglets « Mes permissions », « Comptes », « Rôles », « Attributions », « Aperçu des permissions » | Sur autre profil fictif equipe-A : mode individuel, passage équipe réel, comptes Bob et Lou créés, contrôle local et onglets observés. | OK | [equipe-installee.json](2026-10-05-755e5bf3-journaux/equipe-installee.json) — |
| I3 | « Comptes » → « Nouveau compte » = « Bob » → « Créer le compte » ; idem « Lou » | Bob et Lou dans « Comptes » | Sur autre profil fictif equipe-A : mode individuel, passage équipe réel, comptes Bob et Lou créés, contrôle local et onglets observés. | OK | [equipe-installee.json](2026-10-05-755e5bf3-journaux/equipe-installee.json) — |
| I4 | « Rôles » → « Nouveau rôle… » → « Nom du rôle » = « Lecteur contributeur », « Partir de » = « Observateur — … » → « Créer le rôle » → « Capacité » = « Créer un objet » → « Ajouter la permission » → « Enregistrer le rôle » | Rôle listé avec « « Créer un objet » (items.create) » | Lecteur contributeur créé depuis Observateur avec permission items.create. | OK | [equipe-installee.json](2026-10-05-755e5bf3-journaux/equipe-installee.json) [Capture](2026-10-05-755e5bf3-captures/I4-role.png) |
| I5 | « Attributions » : Bob, « Lecteur contributeur », « Portée » « Projet « Essai » » → « Attribuer » ; Lou : rôle « Responsable de projet » sur « Essai » | Lignes « … le projet « Essai » » | Bob Lecteur contributeur / Lou Responsable de projet, portées projet Essai attribuées. | OK | [equipe-installee.json](2026-10-05-755e5bf3-journaux/equipe-installee.json) — |
| I6 | « Choisir mon compte » = Bob → « Utiliser ce compte » | « Compte courant : Bob » ; onglets d'administration masqués | Compte Bob choisi ; administration masquée. | OK | [equipe-installee.json](2026-10-05-755e5bf3-journaux/equipe-installee.json) — |
| I7 | Projet « Essai » → « + Action » → Créer ; puis « Nouveau projet » | Action créée ; projet refusé : « Opération refusée : le compte « Bob » n’a pas la permission « Créer un projet » (projects.create) sur … — … Demandez-la à une personne qui gère les droits de l’espace. » | Bob crée Action de Bob ; nouveau projet refusé par écran : manque permission « Créer un projet » (projects.create), sans écriture interdite. Message intégral dans preuve. | OK | [equipe-installee.json](2026-10-05-755e5bf3-journaux/equipe-installee.json) [Capture](2026-10-05-755e5bf3-captures/I7-refus.png) |
| I8 | Revenir à votre compte → « Aperçu des permissions » ; « Journal » | « Permissions effectives » ; « Règles et limites du contrôle des droits » ; journal : « Refus d’accès · Refus : « Créer un projet » (projects.create) » | Aperçu permissions puis journal refus Bob « Créer un projet » ; règles et limites présentes. | OK | [equipe-installee.json](2026-10-05-755e5bf3-journaux/equipe-installee.json) [Capture](2026-10-05-755e5bf3-captures/I8-refus-journal.png) |
| I9 | « Quitter ce compte » | « Aucun compte choisi sur ce poste : les opérations sont refusées. » ; liste des projets vide | Quitter ce compte : bandeau réel exact « Aucun compte choisi sur ce poste : les opérations sont refusées. » ; liste projets vide, API FORBIDDEN. Un message détaillé différent dans le panneau Projets ne contredit pas ce bandeau. | OK | [libelles-final.json](2026-10-05-755e5bf3-journaux/libelles-final.json) [Capture](2026-10-05-755e5bf3-captures/I9-sans-compte.png) |
| I10 | Choisir de nouveau votre compte ; fermer, relancer | Compte courant conservé | Administrateur Agent recette rechoisi puis application fermée/relancée ; compte conservé. | OK | [equipe-installee.json](2026-10-05-755e5bf3-journaux/equipe-installee.json) — |

## Phase 3 — J

| N° | Action prévue/exécutée (limites dans Observé) | Attendu | Observé | Verdict | Preuve / capture |
| --- | --- | --- | --- | --- | --- |
| J1 | Menu « Point sur ce poste » | Titre « Point de synchronisation sur ce poste » ; « État du point : aucun point sur ce poste » suivi de « (testé (tests automatisés du dépôt) ; Windows et installation chez un exploitant : non vérifiés) » | Point sur ce poste : aucun point au départ, avertissement « testé (tests automatisés du dépôt) ; Windows et installation chez un exploitant : non vérifiés ». | OK | [equipe-installee.json](2026-10-05-755e5bf3-journaux/equipe-installee.json) — |
| J2 | « Dossier du point » = `TRAVAIL\Point d’essai`, « Joignable depuis » = « ce poste seulement (essais) », « Port » vide → « Créer et démarrer le point » | Cadre « Jeton d’amorçage du point » affiché une fois ; « J’ai noté le jeton » ; « Adresse à configurer sur les postes » = `http://127.0.0.1:<port>`, « Chiffrement » = « aucun (ce poste seulement) », « Jeton d’amorçage » = « dans le coffre de ce poste » ; état « en marche » ; aucune invite du pare-feu (sinon capture, et « Annuler » : W12) | Point réel créé par écran, bind 127.0.0.1, jeton montré une fois puis masqué et coffre disponible, état en marche ; jeton jamais enregistré dans un fichier de preuve. | OK | [equipe-installee.json](2026-10-05-755e5bf3-journaux/equipe-installee.json) — |
| J3 | « Arrêter le point » ; « Archive à créer » = `TRAVAIL\fichiers\point.zip` → « Sauvegarder » | État « arrêté » ; « Dossier du point sauvegardé (N fichiers). » | Arrêt réel puis archive du point sauvegardée, compte de fichiers relevé dans preuve. | OK | [equipe-installee.json](2026-10-05-755e5bf3-journaux/equipe-installee.json) — |
| J4 | Fermer l'application ; Gestionnaire des tâches | Aucun processus « Project OS » restant ; `point-admin.lock` retiré du dossier du point en quelques secondes | Instance de recette fermée et verrou du point libéré ; anciennes autres instances fictives ont été nettoyées ensuite. État global sans Project OS confirmé en clôture ; Gestionnaire des tâches non piloté. | OK | [cloture.json](2026-10-05-755e5bf3-journaux/cloture.json) — |
| J5 | Relancer ; « Point sur ce poste » → « Démarrer le point » | « arrêté » au retour (aucun démarrage automatique), puis « en marche » à la **même adresse**, sans renouveler le jeton (relu dans le coffre) | Relance : point arrêté (pas de redémarrage automatique), puis démarrage à la même adresse, amorçage relu dans le coffre. | OK | [equipe-installee.json](2026-10-05-755e5bf3-journaux/equipe-installee.json) — |
| J6 | Gestionnaire des tâches : « Fin de tâche » sur le **processus du point** (enfant de Project OS) | « arrêté sur une erreur » avec un bandeau d'erreur ; redémarrage possible | Fin de tâche réelle du processus enfant identifié par PID/parent/point.js/profil fictif : « arrêté sur une erreur », « Le point s’est arrêté de façon inattendue (code 1). » ; redémarrage même adresse. | OK | [arrets-reels.json](2026-10-05-755e5bf3-journaux/arrets-reels.json) [Capture](2026-10-05-755e5bf3-captures/J6-erreur-point-sans-chemin.png) |
| J7 | « Restaurer un dossier de point » : archive de J3 vers un dossier vide → « Restaurer » | « Dossier du point restauré (N fichiers). » | Archive du point restaurée par API publique vers dossier vide puis réutilisée ; données du point conservées. | OK | [equipe-installee.json](2026-10-05-755e5bf3-journaux/equipe-installee.json) — |
| J8 | Menu « Mise en place de l’équipe » → « Faire de cet espace un espace d’équipe » : étape 1 « Sauvegarder l’espace maintenant… » | « Sauvegarde créée et vérifiée : <chemin> » | Sauvegarde espace par écran Mise en place, archive réellement inspectée valide. | OK | [equipe-installee.json](2026-10-05-755e5bf3-journaux/equipe-installee.json) — |
| J9 | Étape 3 : « Adresse du point » = adresse de J2, profil « Sur un poste de l’équipe » → « Enregistrer l’adresse du point » | « Adresse enregistrée : <url> (…) » | Adresse locale enregistrée par écran, profil Sur un poste de l’équipe. | OK | [equipe-installee.json](2026-10-05-755e5bf3-journaux/equipe-installee.json) — |
| J10 | Étape 4 : « Émettre le jeton… » pour Lou → « Copier le jeton » | Fenêtre « Jeton du compte Lou », « Ce jeton n’est affiché qu’une seule fois … » ; « Jeton copié : il sera effacé du presse-papiers dans 60 s, à la fermeture de cette fenêtre ou de l’application, s’il s’y trouve encore. » ; garde le jeton dans `TRAVAIL\jetons.txt` pour N5 (fichier de travail, à supprimer à la fin) | Émission réelle Lou, affichage unique et copie vers presse-papiers natif, jeton gardé uniquement en mémoire du pilote ; pas de jetons.txt créé. | OK | [equipe-installee.json](2026-10-05-755e5bf3-journaux/equipe-installee.json) — |
| J11 | « J’ai remis le jeton » | « Le jeton copié a été effacé du presse-papiers. » ou « Le presse-papiers ne contenait plus le jeton copié : rien n’a été effacé. » ; `HUMAIN` : Win+V, l'historique du presse-papiers garde-t-il le jeton ? | J’ai remis le jeton réellement cliqué ; presse-papiers courant effectivement effacé si encore égal au jeton. Historique Win+V non lu pour éviter les données du propriétaire ; à vérifier humainement. | HUMAIN | [equipe-installee.json](2026-10-05-755e5bf3-journaux/equipe-installee.json) — |
| J12 | Émettre un jeton pour Bob, puis « Révoquer… » → « Révoquer le jeton » | « Jeton de Bob révoqué : le point refuse désormais ce jeton. … » | Bob émis/révoqué ; tentative K4 reçoit HTTP 403. | OK | [equipe-installee.json](2026-10-05-755e5bf3-journaux/equipe-installee.json) — |
| J13 | Étape 5 : « Jeton du compte de ce poste » = jeton de **votre** compte (émis à l'étape 4) → « Enregistrer le jeton sur ce poste » → « Inscrire ce poste au point » | Champ **actif** (sous Linux de test il est désactivé faute de coffre) ; « Jeton : jeton enregistré sur ce poste. Inscription : poste inscrit. » | Champ actif, jeton admin enregistré et poste inscrit : texte exact « Jeton : jeton enregistré sur ce poste. Inscription : poste inscrit. » | OK | [equipe-final.json](2026-10-05-755e5bf3-journaux/equipe-final.json) — |
| J14 | Lire la note de limite | « Limite de cette version : les entités du noyau et les droits de l’équipe sont synchronisés ; les fichiers (documents, pièces jointes, enregistrements) ne le sont pas encore. … » | Limite noyau/droits synchronisés et fichiers non partagés par défaut affichée ; texte complet dans preuve. | OK | [equipe-installee.json](2026-10-05-755e5bf3-journaux/equipe-installee.json) — |

## Phase 3 — K

| N° | Action prévue/exécutée (limites dans Observé) | Attendu | Observé | Verdict | Preuve / capture |
| --- | --- | --- | --- | --- | --- |
| K1 | B (accueil) : « Rejoindre une équipe depuis ce poste » ; tout vide → « Rejoindre l’équipe » | « Paramètres refusés » : « Jeton : au moins 24 caractères, tel qu’il a été remis. » et « Dossier où placer l’espace rejoint : obligatoire. » | Adresse du point : obligatoire.<br>Jeton : au moins 24 caractères, tel qu’il a été remis.<br>Dossier où placer l’espace rejoint : obligatoire. | OK | [equipe-final.json](2026-10-05-755e5bf3-journaux/equipe-final.json) — |
| K2 | B : Adresse `http://serveur.exemple`, jeton de 24 caractères, dossier quelconque | « HTTPS exigé hors de ce poste : le jeton ne part jamais en clair (http seulement vers localhost, 127.x.x.x ou [::1]). » | HTTPS exigé hors de ce poste : le jeton ne part jamais en clair (http seulement vers localhost, 127.x.x.x ou [::1]). | OK | [equipe-final.json](2026-10-05-755e5bf3-journaux/equipe-final.json) — |
| K3 | B : Adresse `http://127.0.0.1:9` | « Point injoignable : … » | Point injoignable : Serveur injoignable. | OK | [equipe-final.json](2026-10-05-755e5bf3-journaux/equipe-final.json) — |
| K4 | B : Jeton révoqué de Bob (J12) | « Le point refuse de fournir son état (HTTP …). » | Le point refuse de fournir son état (HTTP 403). | OK | [equipe-final.json](2026-10-05-755e5bf3-journaux/equipe-final.json) — |
| K5 | B : Adresse de J2, profil « Sur un poste de l’équipe », jeton de Lou, dossier `TRAVAIL\B\espaces\Équipe recette` → « Rejoindre l’équipe » | « Téléchargement de l’espace… » puis espace ouvert ; **noter** s'il apparaît « … ce poste n’est pas inscrit … » (attendu sous Linux sans coffre, pas forcément sous Windows) | B-validation isolé rejoint réellement le point avec Lou ; espace ouvert, coffre natif disponible, inscription automatique observée (pas de message Linux coffre indisponible). | OK | [equipe-final.json](2026-10-05-755e5bf3-journaux/equipe-final.json) — |
| K6 | B : Barre latérale → « Membres et rôles » → « Choisir mon compte » = Lou → « Utiliser ce compte » ; « Point de synchronisation » | « poste inscrit depuis le … » et « jeton enregistré sur ce poste pour cette adresse » (sinon inscrire depuis cet écran avec le jeton de Lou) | Lou choisi, poste inscrit et jeton enregistré pour adresse du point. | OK | [equipe-final.json](2026-10-05-755e5bf3-journaux/equipe-final.json) — |
| K7 | A : Créer A-1 dans « Essai » → « Point de synchronisation » → « Synchroniser maintenant » | « N opération(s) envoyée(s), 0 refusée(s) par le point, 0 reçue(s) et appliquée(s). » | Création réelle sur A puis UI synchroniser sur A/B : même action reçue ; référence A-3 (A-1 Bob et A-2 d’une tentative préalable occupaient déjà les premières références), pas une fausse A-1. | OK | [equipe-final.json](2026-10-05-755e5bf3-journaux/equipe-final.json) [Capture](2026-10-05-755e5bf3-captures/K8-action-recue.png) |
| K8 | B : « Synchroniser maintenant » | « … N reçue(s) et appliquée(s). » ; A-1 visible dans « Essai » sous la même référence | Création réelle sur A puis UI synchroniser sur A/B : même action reçue ; référence A-3 (A-1 Bob et A-2 d’une tentative préalable occupaient déjà les premières références), pas une fausse A-1. | OK | [equipe-final.json](2026-10-05-755e5bf3-journaux/equipe-final.json) [Capture](2026-10-05-755e5bf3-captures/K8-action-recue.png) |
| K9 | B puis A : B modifie A-1 ; B puis A synchronisent | Modification reçue sur A ; historique signé « Lou » | Modification titre réelle par Lou sur B, reçue A ; historique attribué Lou. | OK | [equipe-final.json](2026-10-05-755e5bf3-journaux/equipe-final.json) — |
| K10 | A puis B : A : réunion R-1 et un document dans « Essai » ; synchroniser des deux côtés | **Limites attendues** : réunion absente sur B ; fichier du document absent sur B (non synchronisés dans cette version) | Réunion R-1 créée réellement sur A, absente sur B après synchronisation (limite attendue). La partie document dans ce même projet n’a pas été exécutée ; essais automatiques ne remplacent pas ce parcours. | NON FAIT | [equipe-final.json](2026-10-05-755e5bf3-journaux/equipe-final.json) — |
| K11 | A, B : A et B modifient le titre de A-1 sans synchroniser ; A synchronise, puis B | Sur B : « Conflits de synchronisation », carte « même champ modifié sur deux postes », « Valeurs en conflit » | Conflit réel même champ titre sur deux postes ; « Conflits de synchronisation », carte et valeurs affichées. | OK | [equipe-final.json](2026-10-05-755e5bf3-journaux/equipe-final.json) [Capture](2026-10-05-755e5bf3-captures/K11-conflit.png) |
| K12 | B : Choisir « Garder celle du point » (ou « Garder la mienne », « Saisir… ») puis synchroniser les deux | Titre identique sur A et B ; les deux valeurs dans l'historique | Choix Garder celle du point par écran ; titres convergent, valeurs concurrentes dans historique. | OK | [equipe-final.json](2026-10-05-755e5bf3-journaux/equipe-final.json) — |
| K13 | A puis B : A : « Arrêter le point » ; B : synchroniser, créer une action ; A : « Démarrer le point » ; B : synchroniser | Refus pendant l'arrêt (« Point injoignable : … ») ; rien de perdu ; l'action de B part au redémarrage | Point arrêté, B « Point injoignable : Serveur injoignable. » ; action hors ligne conservée puis envoyée/reçue après reprise. | OK | [equipe-final.json](2026-10-05-755e5bf3-journaux/equipe-final.json) — |
| K14 | B (Lou) : « Point de synchronisation » | Cadres « Point déménagé à une nouvelle adresse » et « Sortie de ce poste de l’équipe » avec « Réservé aux comptes qui ont la permission « … » : le compte utilisé ici ne l’a pas. … » | Lou voit les cadres réservés avec absence de permissions administration ; textes exacts dans preuve. | OK | [equipe-final.json](2026-10-05-755e5bf3-journaux/equipe-final.json) — |
| K15 | B : Choisir votre compte administrateur sur B (s'il existe sur ce poste ; sinon `NON FAIT`) → « Faire quitter l’équipe à ce poste… » → « Quitter l’équipe » | Liste des conséquences avant ; puis « Ce poste a quitté l’équipe : … ; N opération(s) non envoyée(s) gardée(s) ici, présentée(s) au journal. » | Administrateur choisi sur B, conséquences lues puis départ réel : nœud détaché ; 0 opération non envoyée gardée ici, 0 contenu partagé retiré. | OK | [equipe-final.json](2026-10-05-755e5bf3-journaux/equipe-final.json) — |

## Phase 3 — L

| N° | Action prévue/exécutée (limites dans Observé) | Attendu | Observé | Verdict | Preuve / capture |
| --- | --- | --- | --- | --- | --- |
| L1 | « Extensions » → « Installer une extension… » → « Parcourir… » → `lecture.posext` | « Rapport d’inspection » : « Signée par « Éditeur de démonstration » », « Code : un fichier (code/main.js) » | Extension Ed25519 signée de démonstration inspectée par écran ; code/main.js déclaré. | OK | [addons-installes.json](2026-10-05-755e5bf3-journaux/addons-installes.json) — |
| L2 | Accorder « Lire des données », choisir la portée → « Installer l’extension » | Installée ; accord marqué « Propre à ce poste » | Permission data.read accordée sur objets action du projet Essai. Texte réel « Accord de l’espace », attendu « Propre à ce poste ». Profil individuel non inscrit au point : g.node absent ; différence de libellé/périmètre à réconcilier avec le scénario, exécution toujours refusée. | ÉCART | [libelles-final.json](2026-10-05-755e5bf3-journaux/libelles-final.json) [Capture](2026-10-05-755e5bf3-captures/L2-accord-espace.png) |
| L3 | Lire la région « Exécution isolée » | « **Aucun environnement isolé vérifié sur ce poste :** Windows : l’isolation des extensions à code n’est pas encore vérifiée par la recette Windows (lot X4) ; leur exécution n’y est pas activée, le code de l’extension n’est pas exécuté, aucun repli. Les extensions de contenu restent utilisables. » | Région réelle : « Aucun environnement isolé vérifié sur ce poste : Windows : l’isolation des extensions à code n’est pas encore vérifiée par la recette Windows (lot X4) ; leur exécution n’y est pas activée, le code de l’extension n’est pas exécuté, aucun repli. Les extensions de contenu restent utilisables. » | OK | [addons-installes.json](2026-10-05-755e5bf3-journaux/addons-installes.json) [Capture](2026-10-05-755e5bf3-captures/L4-refus-windows.png) |
| L4 | « Exécuter » | « Échec explicite : Exécution impossible : Windows : l’isolation … » ; « Activité » : « Refusée : aucun environnement isolé vérifié ». **Écart grave** si le code s'exécute | Clic réel Exécuter : refus explicite Windows, Activité « Refusée : aucun environnement isolé vérifié », 0 appel accepté. Aucune activation du code. | OK | [addons-installes.json](2026-10-05-755e5bf3-journaux/addons-installes.json) [Capture](2026-10-05-755e5bf3-captures/L4-refus-windows.png) |
| L5 | Installer une extension **de contenu** (guide `docs/guide/11-extensions.md`) | Installation normale | Extension de contenu fictive installée normalement via API publique, ajout d’une méthode, écran vérifié. | OK | [addons-installes.json](2026-10-05-755e5bf3-journaux/addons-installes.json) — |

## Phase 3 — M

| N° | Action prévue/exécutée (limites dans Observé) | Attendu | Observé | Verdict | Preuve / capture |
| --- | --- | --- | --- | --- | --- |
| M1 | Projet « Recette Word » → « Dépendances » → dépendance vers une action d'« Essai » → « Exporter le graphe (.vsdx)… » | Nom proposé « Dépendances Recette Word.vsdx » ; « Graphe exporté : N élément(s), M dépendance(s) — <chemin> » ; ouverture dans Visio ou LibreOffice Draw : `HUMAIN` | Export réel projet VSDX valide ; options du vrai dialogue consignées : nom proposé « Dépendances Recette Word.vsdx ». Ouverture dans Visio/Draw à juger sur poste équipé. | HUMAIN | [exports-final.json](2026-10-05-755e5bf3-journaux/exports-final.json) — |
| M2 | « Portefeuille » → « Dépendances » → même bouton | Nom « Dépendances du portefeuille.vsdx » | Export réel portefeuille VSDX ; nom proposé réellement relevé dans les options du dialogue « Dépendances du portefeuille.vsdx ». Dialogue Windows simulé, fichier exporté réel. | OK | [exports-final.json](2026-10-05-755e5bf3-journaux/exports-final.json) — |
| M3 | Projet amont → « Historique » | « Dépendance entrante » : « Un élément <…> dépend désormais de <…> » | Historique amont réel Dépendance entrante, texte correct ; capture fraîche sans toast ni chemin personnel. | OK | [exports-final.json](2026-10-05-755e5bf3-journaux/exports-final.json) [Capture](2026-10-05-755e5bf3-captures/M3-historique-sans-chemin.png) |
| M4 | « Méthodes » → copier « Méthode par phases » → brouillon → onglet « Phases » → rôles « Chef de projet » et « Sponsor » (« Ajouter le rôle ») ; « Rôle pilote de la phase 1 » = Chef de projet, « Rôle décideur du jalon de la phase 1 » = Sponsor ; enregistrer, publier | Version publiée | Copie méthode par phases, rôles Chef de projet et Sponsor, phase 1 pilote/décideur configurés, publication par écran. | OK | [addons-installes.json](2026-10-05-755e5bf3-journaux/addons-installes.json) — |
| M5 | Projet sur cette méthode → « Phases et jalons » → « Rôles du projet » → « Personne du rôle « Sponsor » » = « Dominique Durand » → « Enregistrer » | « Rôle « Sponsor » attribué à Dominique Durand » ; « Décideur attendu du jalon : Sponsor (Dominique Durand) … » ; « Pilote : Chef de projet (non attribué). » | Projet à rôles ; Sponsor Dominique Durand enregistré ; « Pilote : Chef de projet (non attribué). Décideur attendu du jalon : Sponsor (Dominique Durand) ; une décision par une autre personne reste possible et est tracée. » | OK | [addons-installes.json](2026-10-05-755e5bf3-journaux/addons-installes.json) [Capture](2026-10-05-755e5bf3-captures/M5-roles-projet.png) |
| M6 | « Journal » → « Exporter en CSV… » ; ouvrir dans Excel | Libellés lisibles (« Reprise de l’espace », « Restauration comme copie », « Clé enregistrée », « Capture démarrée »…) ; accents corrects ; séparateur « ; » | CSV réellement exporté puis ouvert dans Excel ; séparateur ; et accents corrects, mais colonne Action contient les codes internes « key_set », « key_deleted », etc., au lieu des libellés français. csvHumanLabels=false dans preuve. Capture journal UI publiée, pas de capture Excel exploitable. | ÉCART | [suite-manuelle.json](2026-10-05-755e5bf3-journaux/suite-manuelle.json) [Capture](2026-10-05-755e5bf3-captures/M6-journal.png) |

## Phase 3 — N

| N° | Action prévue/exécutée (limites dans Observé) | Attendu | Observé | Verdict | Preuve / capture |
| --- | --- | --- | --- | --- | --- |
| N-a | « Recette 0.8 » : menu « Point de synchronisation » | « Point de synchronisation de l’équipe » ; « Espace individuel : rien n’est activé (aucun point de synchronisation ; passage en équipe dans « Membres et rôles »). » ; ligne « État : testé sur serveur simulé : … » (normal pour un espace individuel) | Point de synchronisation de l’équipe affiché en espace individuel, aucun point activé, statut serveur simulé et limite explicitée. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| N-b | « Fournisseurs » → cadre « Transcription » | « Transcription locale (moteur à choisir) » à l'état « conçu », sans bouton ; « Le moteur local n’est pas encore disponible : une évaluation des candidats est en cours … aucun n’est choisi à ce jour. » | Transcription locale moteur à choisir, état conçu et sans activation ; pas de moteur local disponible. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| N-c | « Packs d’éléments » | Boutons « Importer un pack… » et « Créer un pack… » | Boutons Importer un pack… et Créer un pack… présents. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| N-d | « Connecteurs » → « Messagerie » → « Nouveau compte de messagerie » (serveur fictif `imap.exemple.invalid`) → « Créer le compte » → « Mot de passe (d’application) » = `faux-mot-de-passe` → « Enregistrer dans le coffre » ; **ne pas cliquer « Tester »** | Badge « Mot de passe enregistré » (coffre disponible sous Windows) : noter le texte exact | Compte serveur imap.exemple.invalid fictif, mot de passe factice dans coffre Windows ; badge réel exact « Mot de passe enregistré ». Aucun Tester/lire/envoyer. | OK | [derniers-controles.json](2026-10-05-755e5bf3-journaux/derniers-controles.json) [Capture](2026-10-05-755e5bf3-captures/N-d-coffre.png) |

## Phase 4 — Windows

| N° | Action | Attendu | Observé | Verdict | Preuve / capture |
| --- | --- | --- | --- | --- | --- |
| W1 | Espace « Essai accentué été » dans `TRAVAIL\A\espaces\Dossier avec espaces et accents éèà` ; projet + action ; fermer, relancer | Rouvert, données présentes | Espace et chemin accentués/spaces : projet/action conservés après fermeture/relance. | OK | [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json) — |
| W2 | Espace dont le chemin complet dépasse 200 caractères ; un document au titre long → « Ouvrir pour modifier » | Fonctionne, ou message clair ; jamais de plantage ni de perte : noter le comportement exact (Word compris) | Chemin espace 201 caractères, document 346 caractères : génération/persistance réelles ; bouton Ouvrir réellement cliqué, Word affiche « DOC-1D~1 - Mode protégé - Word » et marqueur Rédacteur. Édition en mode protégé non activée. Essai supplémentaire espace 333 caractères : « Erreur interne inattendue. L’opération n’a pas été enregistrée. » sans message explicatif de limite ; ni plantage ni perte des autres espaces observés. | ÉCART | [libelles-final.json](2026-10-05-755e5bf3-journaux/libelles-final.json) [Capture](2026-10-05-755e5bf3-captures/W2-message-generic.png) |
| W3 | Créer un espace nommé « CON » (puis « Aux ») | Noter le message ou le comportement exact (aucun traitement des noms réservés n'est prévu pour ce cas) | CON puis Aux : espaces réellement créés et rouverts, projet conservé ; aucun refus de nom affiché (comportement demandé à relever). | OK | [windows-installe.json](2026-10-05-755e5bf3-journaux/windows-installe.json) — |
| W4 | Restaurer une sauvegarde contenant un fichier `nul.txt` (fabriquée comme dans `tests/integration/backup.test.ts`, voir le fichier d'outils) | « Cette sauvegarde contient un fichier dont le nom est réservé par Windows (…) : elle ne peut pas être restaurée sur ce poste. Rien n’a été modifié. … » | Archive valide fabriquée avec nul.txt, manifeste/hash actualisés ; inspection puis restauration refuse nom réservé Windows, rien restauré. | OK | [addons-installes.json](2026-10-05-755e5bf3-journaux/addons-installes.json) — |
| W5 | Si Documents est synchronisé par OneDrive : espace sous `Documents\ProjectOS-recette-onedrive` (à supprimer à la fin) | Noter tout avertissement, verrou ou fichier en conflit | Documents n’est pas redirigé OneDrive ; aucun dossier OneDrive créé. | NON FAIT | [environnement-initial.json](2026-10-05-755e5bf3-journaux/environnement-initial.json) — |
| W6 | Double-clic rapide deux fois sur `lancer-A.cmd` | Une seule fenêtre, ou message clair ; jamais deux écritures concurrentes | Deux démarrages rapprochés réels du même profil : les deux processus supplémentaires quittent code 0, une seule fenêtre ; pas de double écriture concurrente observée. | OK | [fin-windows.json](2026-10-05-755e5bf3-journaux/fin-windows.json) — |
| W7 | « Fin de tâche » sur Project OS (lancé par toi) pendant qu'un espace est ouvert ; relancer | Espace rouvert ; reprise guidée s'il est question de verrou ; rien de perdu de ce qui était enregistré | Vrai PID principal Electron identifié depuis le profil isolé (différent du PID lanceur Playwright), arrêté de force puis relancé ; espace ouvert et action sauvegardée conservée. Le journal recherché « Reprise » renvoie une création, donc ne pas affirmer une ligne Reprise vérifiée. | OK | [arrets-reels.json](2026-10-05-755e5bf3-journaux/arrets-reels.json) — |
| W8 | Mise en veille 1 minute, application ouverte, puis réveil | Utilisable, aucune erreur | Mise en veille non exécutée ; confirmation demandée au propriétaire sans réponse, session de travail laissée intacte. | HUMAIN | [environnement-fin.json](2026-10-05-755e5bf3-journaux/environnement-fin.json) — |
| W9 | Désinstaller (Paramètres → Applications → Project OS) ; vérifier que `TRAVAIL\A\espaces` est intact ; réinstaller `release\Project-OS-Setup-0.8.0.exe` ; rouvrir | Espaces jamais supprimés ; tout se rouvre | Désinstallation/réinstallation silencieuses réelles (écran Paramètres non piloté) : executable absent entre les deux, 34 fichiers d’espace identiques par SHA256, asar réinstallé identique ; relance réelle ensuite, projets et A-1 En cours, 3 versions DOC-1 présentes. | OK | [W9-desinstallation-reinstallation.json](2026-10-05-755e5bf3-journaux/W9-desinstallation-reinstallation.json) — |
| W10 | Mise à l'échelle 150 % (seulement si le propriétaire l'accepte) ; trois écrans | Textes lisibles, rien de coupé (captures) | 150 % non appliqué, pas d’accord obtenu ; trois écrans et lisibilité à vérifier par propriétaire. | HUMAIN | [environnement-fin.json](2026-10-05-755e5bf3-journaux/environnement-fin.json) — |
| W11 | `%APPDATA%\Project OS` **n'a pas été créé ni modifié** par ta recette (compare avec la phase 0) | Isolation tenue | Profil habituel déjà présent au départ ; uniquement métadonnées du dossier racine comparées : dates création/modification identiques. Aucun contenu du profil personnel lu ; comparaison de tous fichiers volontairement non faite. Variables isolées posées à chaque lancement. | OK | [cloture.json](2026-10-05-755e5bf3-journaux/cloture.json) — |
| W12 | Invite du pare-feu Windows pendant J ou K | Capture ; ne réponds pas à la place du propriétaire : « Annuler » pour un point sur `127.0.0.1`, et note si l'essai réussit quand même | Point fonctionnel sur 127.0.0.1 ; aucune invite pare-feu capturée. Surveillance constante des fenêtres natives non assurée : pas de preuve définitive d’absence d’invite ; aucun réglage/règle modifié. | NON FAIT | [equipe-installee.json](2026-10-05-755e5bf3-journaux/equipe-installee.json) — |
| W13 | Lecteur réseau (si disponible) : espace dans un dossier du lecteur | Bandeau « Espace rangé dans un dossier réseau. Il s'utilise par une seule personne à la fois… » | Aucun lecteur réseau disponible dans PSDrive ; condition non remplie. | NON FAIT | [environnement-fin.json](2026-10-05-755e5bf3-journaux/environnement-fin.json) — |

## Limites, incidents de pilotage et données personnelles

Les erreurs initiales marquées ÉCART dans les pilotes JSON ne sont **pas automatiquement des défauts produit** : champs incorrects, alertes en double, faux refus d’une fixture sans accent, classeur dont Excel avait renommé la feuille pendant les SaveAs, ancien fichier export déjà existant, lecture native Office mal typée, mauvais PID lanceur Playwright. Ces essais restent dans les preuves ; le rapport retient la preuve ultérieure effectivement observée. Le code produit et ses tests n’ont pas été modifiés.

Le premier essai d’arrêt forcé de Word a été rejeté par le contrôle automatique d’approbation : preuve d’appartenance du processus insuffisante, risque pour un document non enregistré. Cette action n’a pas été exécutée ni contournée ; les autres contrôles ont continué avec nouvelles instances COM et fermeture de seuls fichiers fictifs identifiés. Une fenêtre Document1 issue du premier pilote Word reste potentiellement ouverte malgré la demande de fermeture native : ne pas affirmer qu’elle a été enregistrée/fermée.

En revanche l’arrêt forcé de J6/W7 a ensuite porté sur des processus Project OS identifiés à nouveau (profil, PID Electron réel, parent et point.js), après refus préventif du pilote sur mauvais PID ; point arrêté et application de recette fermée en fin de mission. Aucun programme du propriétaire arrêté.

Les dates du dossier racine du profil habituel sont restées identiques aux contrôles ; aucune lecture de ses fichiers, pas de scan/hachage de ses contenus. Ce constat limité ne remplace pas une comparaison fichier par fichier.

## À faire avec le propriétaire

1. **Sauvegarder ses propres espaces avant de les rouvrir avec0.8.0** : une migration peut empêcher leur ouverture par une version plus ancienne. Les essais actuels portent seulement sur les espaces fictifs.
2. Utiliser le lanceur A isolé fourni, vérifier qu’il ouvre Recette0.8. Ouvrir Recette Word / Documents / DOC-1 / Ouvrir pour modifier ; vérifier absence de réparation et surlignage du Rédacteur absent. Pour version1 utiliser Consulter (lecture seule). Ouvrir aussi DOC-2 générique et Fichier/Informations, vérifier auteur/société vides.
3. Ouvrir les autres documents fictifs (DOC-3DOTX→DOCX, DOC-4XLSX, DOC-5ODT, DOC-6PPTX, DOC-7RTF) ; vérifier présentation, formules/gras et absence de réparation. Ouvrir suivi-essai.xlsx, vérifier A2A-1, C2Encours, D2=1+1, en-têtegras. Ouvrir actions-recette-finale.xlsx/ods/csv, vérifier colonnes et accents. Ne pas publier ces fichiers Office bruts.
4. Ouvrir agenda-essai.ics dans le calendrier déjà disponible ; vérifier événement en journée entière le05/10/2026, sans créer de compte.
5. Confirmer un vrai micro utilisable et être présent. Dans Enregistrements, relire la notice fictive, choisir Essai/Réunion enregistrée, informer les participants, cocher puis accorder. Démarrer10s de voix, Pause5s, Reprendre5s, Arrêter et conserver. Vérifier indicateurs/icône Windows. Écouter WEBM dans Edge : voix avant/après, rien pendant pause. Tester abandon et interruption/reprise partielle seulement dans ce profil isolé. Retirer l’accord ensuite, démarrage désactivé et historique2accords. Aucun de ces sons n’a été capturé par l’agent.
6. **Win+V** : vérifier vous-même si l’historique garde le jeton fictif après effacement du presse-papiers courant ; ne pas montrer/copier vos anciennes entrées personnelles.
7. Contrôler les pages NSIS Juste pour moi et raccourci, la confirmation native de remplacement d’export, la progression de migration ; ces étapes ne sont pas certifiées par les dialogues simulés.
8. Si souhaité, autoriser puis essayer mise en veille1min et150% sur3écrans avec profils fictifs ; vérifier lisibilité/reprise. Si Windows montre une invite de pare-feu pour le point localhost, ne pas autoriser un accès réseau sans décision consciente ; les règles n’ont pas été modifiées. Visio/Draw pourVSDX seulement sur poste équipé ; aucun logiciel additionnel installé.
9. Terminer la partie document non partagé de K10 ; ce rapport n’en revendique pas le résultat. Jugement d’ensemble et validation d’usage reviennent au propriétaire.

## Recette de nuit

Contrôle formel réalisé **après la première publication** à 2026-10-05T08:23:26.1206476+02:00. Le rapport brut de phase1 contient le nom du compte Windows. Résultat imposé par la mission : **BLOQUÉ — « nom du compte dans le rapport de nuit »**. Le fait que la copie publiée manuellement soit anonymisée ne corrige pas le script automatique qui publie le brut.

| Point §0.3 | Verdict | Observé |
| --- | --- | --- |
| 1 confidentialité | BLOQUÉ | nom du compte dans le rapport de nuit ; match réel dans verification-windows.txt brut. |
| 2 clone dédié | NON FAIT | Dépend du passage du contrôle1 ; ProjectOS-nuit non créé. |
| 3 droits | NON FAIT | Pas de contrôle depuis un clone nuit ; dry-run publication manuelle réussi sur branche rapports. |
| 4 tâche02:00 | NON FAIT | Installer-nuit non lancé, aucune tâche créée/modifiée par cette recette. |
| 5 premier essai | NON FAIT | Aucun Start-ScheduledTask, aucune heure/LastTaskResult/commit nocturne à inventer. |
| 6 conditions | OK | Conditions transmises ci-dessous, aucun réglage système changé. |
| 7 rapport | OK | Présente section et publication du constat, aucun premier essai nocturne. |

Si la coordination corrige la fuite puis installe ultérieurement la tâche : session Windows ouverte (verrouillée suffit), PC allumé ou en veille, minuteurs de réveil autorisés par le propriétaire ; chaque nuit remplace la version installée, sauvegarder avant ouverture des espaces personnels ; retrait par Unregister-ScheduledTask ProjectOS-Recette. Ces conditions ne signifient pas qu’une tâche existe maintenant.

## Preuves et publication

- [option-b-console.txt](2026-10-05-755e5bf3-journaux/option-b-console.txt)
- [option-b-exit.json](2026-10-05-755e5bf3-journaux/option-b-exit.json)
- [complet-verbeux.txt](2026-10-05-755e5bf3-journaux/complet-verbeux.txt)
- [essais-ignores.json](2026-10-05-755e5bf3-journaux/essais-ignores.json)
- [retest-sync-magasin-espace.txt](2026-10-05-755e5bf3-journaux/retest-sync-magasin-espace.txt)
- [retest-sync-historique-poste.txt](2026-10-05-755e5bf3-journaux/retest-sync-historique-poste.txt)
- [rw-unitaires.txt](2026-10-05-755e5bf3-journaux/rw-unitaires.txt)
- [rw-unitaires.json](2026-10-05-755e5bf3-journaux/rw-unitaires.json)
- [charges.txt](2026-10-05-755e5bf3-journaux/charges.txt)
- [sources.txt](2026-10-05-755e5bf3-journaux/sources.txt)
- [installee.txt](2026-10-05-755e5bf3-journaux/installee.txt)
- [paquet.txt](2026-10-05-755e5bf3-journaux/paquet.txt)
- [construction.txt](2026-10-05-755e5bf3-journaux/construction.txt)
- [installation.json](2026-10-05-755e5bf3-journaux/installation.json)
- [qualite.txt](2026-10-05-755e5bf3-journaux/qualite.txt)
- [portefeuille.txt](2026-10-05-755e5bf3-journaux/portefeuille.txt)
- [chevauchements.txt](2026-10-05-755e5bf3-journaux/chevauchements.txt)
- [licences.txt](2026-10-05-755e5bf3-journaux/licences.txt)
- [migrations.json](2026-10-05-755e5bf3-journaux/migrations.json)
- [environnement-initial.json](2026-10-05-755e5bf3-journaux/environnement-initial.json)
- [environnement-fin.json](2026-10-05-755e5bf3-journaux/environnement-fin.json)
- [profil-habituel-metadata-avant.json](2026-10-05-755e5bf3-journaux/profil-habituel-metadata-avant.json)
- [parcours-installes.json](2026-10-05-755e5bf3-journaux/parcours-installes.json)
- [suite-manuelle.json](2026-10-05-755e5bf3-journaux/suite-manuelle.json)
- [addons-installes.json](2026-10-05-755e5bf3-journaux/addons-installes.json)
- [windows-installe.json](2026-10-05-755e5bf3-journaux/windows-installe.json)
- [equipe-installee.json](2026-10-05-755e5bf3-journaux/equipe-installee.json)
- [equipe-final.json](2026-10-05-755e5bf3-journaux/equipe-final.json)
- [arrets-reels.json](2026-10-05-755e5bf3-journaux/arrets-reels.json)
- [fin-windows.json](2026-10-05-755e5bf3-journaux/fin-windows.json)
- [derniers-controles.json](2026-10-05-755e5bf3-journaux/derniers-controles.json)
- [libelles-final.json](2026-10-05-755e5bf3-journaux/libelles-final.json)
- [A3-about-natif.json](2026-10-05-755e5bf3-journaux/A3-about-natif.json)
- [A2-raccourci.json](2026-10-05-755e5bf3-journaux/A2-raccourci.json)
- [W2-ouverture-interface.json](2026-10-05-755e5bf3-journaux/W2-ouverture-interface.json)
- [W2-word-natif.json](2026-10-05-755e5bf3-journaux/W2-word-natif.json)
- [W9-desinstallation-reinstallation.json](2026-10-05-755e5bf3-journaux/W9-desinstallation-reinstallation.json)
- [office-ouverture-1.json](2026-10-05-755e5bf3-journaux/office-ouverture-1.json)
- [office-ouverture-2.json](2026-10-05-755e5bf3-journaux/office-ouverture-2.json)
- [office-ouverture-3.json](2026-10-05-755e5bf3-journaux/office-ouverture-3.json)
- [office-ouverture-4.json](2026-10-05-755e5bf3-journaux/office-ouverture-4.json)
- [office-ouverture-5.json](2026-10-05-755e5bf3-journaux/office-ouverture-5.json)
- [office-ouverture-6.json](2026-10-05-755e5bf3-journaux/office-ouverture-6.json)
- [office-ouverture-7.json](2026-10-05-755e5bf3-journaux/office-ouverture-7.json)
- [office-C5.json](2026-10-05-755e5bf3-journaux/office-C5.json)
- [office-B9-final.json](2026-10-05-755e5bf3-journaux/office-B9-final.json)
- [office-F10-xlsx.json](2026-10-05-755e5bf3-journaux/office-F10-xlsx.json)
- [office-F10-ods.json](2026-10-05-755e5bf3-journaux/office-F10-ods.json)
- [office-F10-csv.json](2026-10-05-755e5bf3-journaux/office-F10-csv.json)
- [office-M6-journal.json](2026-10-05-755e5bf3-journaux/office-M6-journal.json)
- [exports-final.json](2026-10-05-755e5bf3-journaux/exports-final.json)
- [charges-exit.json](2026-10-05-755e5bf3-journaux/charges-exit.json)
- [complet-verbeux-exit.json](2026-10-05-755e5bf3-journaux/complet-verbeux-exit.json)
- [construction-exit.json](2026-10-05-755e5bf3-journaux/construction-exit.json)
- [installee-exit.json](2026-10-05-755e5bf3-journaux/installee-exit.json)
- [nouveaux-ecarts-exit.json](2026-10-05-755e5bf3-journaux/nouveaux-ecarts-exit.json)
- [paquet-exit.json](2026-10-05-755e5bf3-journaux/paquet-exit.json)
- [portefeuille-exit.json](2026-10-05-755e5bf3-journaux/portefeuille-exit.json)
- [qualite-exit.json](2026-10-05-755e5bf3-journaux/qualite-exit.json)
- [rw-unitaires-exit.json](2026-10-05-755e5bf3-journaux/rw-unitaires-exit.json)
- [sources-exit.json](2026-10-05-755e5bf3-journaux/sources-exit.json)
- [statique-exit.json](2026-10-05-755e5bf3-journaux/statique-exit.json)
- [cloture.json](2026-10-05-755e5bf3-journaux/cloture.json)
- [controle-confidentialite-nuit.json](2026-10-05-755e5bf3-journaux/controle-confidentialite-nuit.json)

Copie anonymisée du rapport option B : [2026-10-05-755e5bf3-option-b.txt](2026-10-05-755e5bf3-option-b.txt). Originaux privés conservés dans journaux ; dossiers de recette laissés en place. Les captures dont le toast montre un chemin nominatif (M3/J2…) et la capture B3 avec auteur Office ne sont pas publiées. Pas de correctif .patch puisqu’aucun code produit changé. Les tableaux donnent des constats et des vérifications restantes, aucune validation à la place du propriétaire.
