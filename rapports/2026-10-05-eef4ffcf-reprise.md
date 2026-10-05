# Reprise de recette Windows — 2026-10-05 — eef4ffcf

Révision vérifiée : **eef4ffcf7403ee294eb2a1f2214b54d1a3cc7fcb**, clone neuf de `claude/cool-curie-c6snmd`, postérieure à ec39a26. Produit 0.8.0 ; N07 = **18**. Aucun changement au produit ni aux tests ; état Git propre après les essais. Période documentée : réponse initiale à 19:58, Option B à 20:10–20:17, suite jusqu’à 20:41, contrôles complémentaires ensuite ; heures Europe/Paris. Édition du rapport : 2026-10-05T19:28:58.345Z.

## Corrections du 2026-10-05 revérifiées

| N° | Action | Attendu | Observé | Verdict | Preuve |
|---|---|---|---|---|---|
| RW2-K-1 | sync-historique-poste MC50-C-1 | Réussi ; point final conservé distinct | Réussi. copie-2/files contient exactement « enregistrés. » et « ｅｎｒｅｇｉｓｔｒéｓ ». Le premier dossier reste distinct. | OK | [corrections-observees.json](2026-10-05-eef4ffcf-preuves/corrections-observees.json) |
| RW2-K-2 | Modes du magasin | Lecture seule 0444 ; écriture 0666 | Essais réussis ; modes Windows effectivement observés 444 et 666. | OK | [corrections-observees.json](2026-10-05-eef4ffcf-preuves/corrections-observees.json) |
| RW2-K-3 | Renommage pendant copie | Essais réussis ; relever EPERM/accepté | MC51-K-6 : EPERM ; MC52-K-4 M4 : accepté, M5 : EPERM ; MC54-L-1 : EPERM. Essais réussis. | OK | [corrections-observees.json](2026-10-05-eef4ffcf-preuves/corrections-observees.json) |
| RW2-K-4 | Composant de 300 caractères | Refus partout avec le même message | MC53-K-4 réussit. Contrôle complémentaire : VALIDATION partout et motif commun, mais préfixes différents (Lecture / Nettoyage / Dépôt / Écriture). Écart de libellé à l’attente littérale « même message ». | ÉCART | [composant-300.json](2026-10-05-eef4ffcf-preuves/composant-300.json) |
| MC50-K-3 | Crochets après les anciens premiers échecs | Réussis ou message exact | Les assertions de protection contre liens et substitutions sont atteintes et réussissent ; les sous-cas réservés POSIX restent ignorés sous Windows. | OK | [reverification-cible.txt](2026-10-05-eef4ffcf-preuves/reverification-cible.txt) |
| MC50-K-5 | Segment de 255 octets | Réussi | Réussi ; le segment est traité sans l’ancien arrêt prématuré. | OK | [reverification-cible.txt](2026-10-05-eef4ffcf-preuves/reverification-cible.txt) |
| MC48-K-1 | Suite du scénario de nettoyage | Réussie | Assertions après l’ancien premier échec atteintes et réussies ; limites liées aux modes POSIX distinguées dans le journal. | OK | [reverification-cible.txt](2026-10-05-eef4ffcf-preuves/reverification-cible.txt) |
| QA-04 | Réunion assistée, suite qualité | Réussie sans échec attendu | Réussie normalement dans la suite qualité : 36 réussis, 1 ignoré, 0 échec ; pas de marque test.fail pour QA-04. | OK | [qualite.txt](2026-10-05-eef4ffcf-preuves/qualite.txt) |
| M6 / EC-59 | Export CSV réel du journal | Action française ; codes internes en dernière colonne | 56 lignes ; séparateur ; ; Action « Clé enregistrée » ; dernière colonne « Code de l’action » avec key_set. Ouvert dans Excel ; verdict visuel non reçu. | OK | [W2-interface-M6.json](2026-10-05-eef4ffcf-preuves/W2-interface-M6.json) |
| W2 / EC-60 | Chemins longs, registre lu seulement | Message clair, jamais erreur interne | LongPathsEnabled = 1. Créations 238/250/333 refusées clairement. Ouverture 238 : INTERNAL, reproduit sur copie et profil neufs puis dans l’interface. Ouvertures 250/333 et restauration 333 : VALIDATION. | ÉCART | [windows-corrections.json](2026-10-05-eef4ffcf-preuves/windows-corrections.json) ; [capture](2026-10-05-eef4ffcf-captures/W2-238-erreur-interne.png) |
## Périmètre et protection des données

La reprise suit le document transmis par le propriétaire. Ses instructions directes « oui je valide le remplacement » puis « je te laisse faire toi même les sauvegardes tu es en capacité de le faire » autorisent le remplacement et la sauvegarde personnelle préalable. Cette dernière instruction déroge, pour cette seule sauvegarde, à l’interdiction documentaire de copier ses espaces. **Un espace enregistré** a été sauvegardé : copie de fichiers vérifiée par empreintes et archive .posbackup, contrôlée puis restaurée et ouverte comme copie avec la version précédemment installée. Les originaux sont restés identiques. La sauvegarde et son inventaire privé restent exclusivement sur ce PC. Cela ne prétend pas couvrir d’éventuels espaces non enregistrés ailleurs.

Tous les essais du produit utilisent des profils et espaces fictifs séparés via PROJECT_OS_USER_DATA et PROJECT_OS_WORKSPACES_DIR. Aucun service IA, transcription ou messagerie n’a été testé avec un compte réel. Les indices Office automatisés ne remplacent pas les réponses du propriétaire. La disponibilité annoncée (« Oui, je suis disponible. ») ne vaut pas verdict visuel.

Poste : Microsoft Windows 10 Famille, build 19045, 64 bits, fr-FR ; AMD Ryzen 7 5800X 8-Core Processor              ; mémoire 31.9 Gio ; C: libre 455.2 Gio au relevé. Node v24.21.0, npm 11.19.0, git version 2.55.0.windows.3. Application installée : 393376010 octets, resources/app.asar présent, 0 dossier tests.

Empreinte SHA-256 installateur : `A63E0C060CE4A270CFD7182DAE6966C3920007EE553FDB94D92D89EE4EA14F1E`. Empreinte app.asar paquet et installation : `420737C0FD85EDA1F0877D58E802187F1C5FADAAAAB8E86BB6F0667EC3010D4C`, identiques. [installation-controlee.json](2026-10-05-eef4ffcf-preuves/installation-controlee.json) ; [migrations.json](2026-10-05-eef4ffcf-preuves/migrations.json).

## Partie 1 — Vérifications automatiques

| N° | Action | Attendu | Observé | Verdict | Preuve |
|---|---|---|---|---|---|
| 1a-1 | npm ci | Réussi | Réussi (9 s) | OK | [verification-windows-complet.txt](2026-10-05-eef4ffcf-preuves/verification-windows-complet.txt) |
| 1a-2 | Types | Réussi | Réussi (5 s) | OK | [verification-windows-complet.txt](2026-10-05-eef4ffcf-preuves/verification-windows-complet.txt) |
| 1a-3 | Frontières d’architecture | Réussi | Réussi (1 s) | OK | [verification-windows-complet.txt](2026-10-05-eef4ffcf-preuves/verification-windows-complet.txt) |
| 1a-4 | Unitaires et intégration | Aucun échec | 2839 essais : 2769 réussis, 1 échec, 69 ignorés ; 269 fichiers : 264 réussis, 1 échec, 4 ignorés ; 369,02 s. | ÉCART | [option-b-complet-console.txt](2026-10-05-eef4ffcf-preuves/option-b-complet-console.txt) |
| 1a-5 | E2E sources | Aucun échec | 103 essais : 102 réussis, 1 ignoré, 0 échec ; 383.2 s | OK | [e2e-sources.txt](2026-10-05-eef4ffcf-preuves/e2e-sources.txt) |
| 1a-6 | E2E paquet | Aucun échec | 103 essais : 102 réussis, 1 ignoré, 0 échec ; 392.4 s | OK | [e2e-paquet.txt](2026-10-05-eef4ffcf-preuves/e2e-paquet.txt) |
| 1a-7 | E2E installee | Aucun échec | 103 essais : 102 réussis, 1 ignoré, 0 échec ; 401.7 s | OK | [e2e-installee.txt](2026-10-05-eef4ffcf-preuves/e2e-installee.txt) |
| 1a-8 | Suite qualité | Aucun échec | 37 essais : 36 réussis, 1 ignoré, 0 échec ; 167.6 s | OK | [qualite.txt](2026-10-05-eef4ffcf-preuves/qualite.txt) |
| 1a-9 | Construction installateur | Réussie | Réussie ; 44.3 s | OK | [construction-installateur.txt](2026-10-05-eef4ffcf-preuves/construction-installateur.txt) |
| 1a-10 | Installation silencieuse après sauvegarde | Réussie | Code 0 ; 12.2 s ; empreintes paquet/installé identiques | OK | [installation.txt](2026-10-05-eef4ffcf-preuves/installation.txt) |
| 1b | Rejeu ciblé des corrections | Aucun échec | 58 essais : 40 réussis, 1 échec, 17 ignorés. Seul échec : workspace-chemin-long. | ÉCART | [reverification-cible.txt](2026-10-05-eef4ffcf-preuves/reverification-cible.txt) |
| 1d | K10 document et réunion | Absents sur B selon les limites annoncées | Document réel créé sur A après jonction de B ; fichier et métadonnées absents sur B après synchronisation des deux postes. Réunion absente sur B. Point réel sur boucle locale, deux instances installées ; arrêté ensuite. | OK | [K10-document.json](2026-10-05-eef4ffcf-preuves/K10-document.json) ; [capture](2026-10-05-eef4ffcf-captures/K10-poste-B.png) |
Le script Option B s’arrête à l’unique échec unitaire (code 1). Les étapes suivantes ont été exécutées séparément, sans affaiblir les tests. L’attente historique « 97 réussis + 1 ignoré » ne reflète plus cette révision : elle comporte cinq essais supplémentaires, tous exécutés. Le premier lancement sans installation, interrompu pendant les unités à l’arrivée de l’autorisation de sauvegarde, n’est pas compté comme une suite terminée.

Échec exact : `tests/integration/workspace-chemin-long.test.ts:26`, « nom de dossier trop long : création et ouverture expliquent la cause (pas “Erreur interne inattendue”) ». L’erreur retourne VALIDATION, mais le test attend `details.code = ENAMETOOLONG` et Windows retourne `ENOENT`. Échec reproduit dans le rejeu ciblé. Ce défaut d’attente/message est distinct du défaut INTERNAL observé à 238 caractères dans l’application installée.

## Partie 1 — W2, messages exacts et traces laissées

| N° | Action | Attendu | Observé | Verdict | Preuve |
|---|---|---|---|---|---|
| W2-créer-238 | workspace.create ; 238 caractères | Réussite ou refus explicite, sans erreur interne | VALIDATION : L’espace n’a pas pu être créé dans ce dossier. La base de données de l’espace n’a pas pu être créée à cet emplacement. Le chemin du dossier est long (238 caractères) : choisissez un emplacement plus proche de la racine du disque ou un nom plus court. Dossiers/fichiers dans la destination : [] Parents créés encore présents : xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx, xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx\xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx | OK | [windows-corrections.json](2026-10-05-eef4ffcf-preuves/windows-corrections.json) |
| W2-créer-250 | workspace.create ; 250 caractères | Réussite ou refus explicite, sans erreur interne | VALIDATION : L’espace n’a pas pu être créé dans ce dossier. La base de données de l’espace n’a pas pu être créée à cet emplacement. Le chemin du dossier est long (250 caractères) : choisissez un emplacement plus proche de la racine du disque ou un nom plus court. Dossiers/fichiers dans la destination : [] Parents créés encore présents : xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx, xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx\xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx | OK | [windows-corrections.json](2026-10-05-eef4ffcf-preuves/windows-corrections.json) |
| W2-créer-333 | workspace.create ; 333 caractères | Réussite ou refus explicite, sans erreur interne | VALIDATION : L’espace n’a pas pu être créé dans ce dossier. La base de données de l’espace n’a pas pu être créée à cet emplacement. Le chemin du dossier est long (333 caractères) : choisissez un emplacement plus proche de la racine du disque ou un nom plus court. Dossiers/fichiers dans la destination : [] Parents créés encore présents : xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx, xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx\xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx, xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx\xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx\xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx | OK | [windows-corrections.json](2026-10-05-eef4ffcf-preuves/windows-corrections.json) |
| W2-ouvrir-238 | workspace.open ; 238 caractères | Réussite ou refus explicite, sans erreur interne | INTERNAL : Erreur interne inattendue. L’opération n’a pas été enregistrée. Dossiers/fichiers dans la destination : [{"path":"files","directory":true},{"path":"project-os-workspace.json","directory":false},{"path":"workspace.sqlite","directory":false}] | ÉCART | [windows-corrections.json](2026-10-05-eef4ffcf-preuves/windows-corrections.json) ; [capture](2026-10-05-eef4ffcf-captures/W2-238-erreur-interne.png) |
| W2-ouvrir-250 | workspace.open ; 250 caractères | Réussite ou refus explicite, sans erreur interne | VALIDATION : L’espace n’a pas pu être ouvert dans ce dossier. La base de données de l’espace n’a pas pu être ouverte à cet emplacement. Le chemin du dossier est long (250 caractères) : choisissez un emplacement plus proche de la racine du disque ou un nom plus court. Dossiers/fichiers dans la destination : [{"path":"files","directory":true},{"path":"project-os-workspace.json","directory":false},{"path":"workspace.sqlite","directory":false}] | OK | [windows-corrections.json](2026-10-05-eef4ffcf-preuves/windows-corrections.json) |
| W2-ouvrir-333 | workspace.open ; 333 caractères | Réussite ou refus explicite, sans erreur interne | VALIDATION : L’espace n’a pas pu être ouvert dans ce dossier. La base de données de l’espace n’a pas pu être ouverte à cet emplacement. Le chemin du dossier est long (333 caractères) : choisissez un emplacement plus proche de la racine du disque ou un nom plus court. Dossiers/fichiers dans la destination : [{"path":"files","directory":true},{"path":"project-os-workspace.json","directory":false},{"path":"workspace.sqlite","directory":false}] | OK | [windows-corrections.json](2026-10-05-eef4ffcf-preuves/windows-corrections.json) |
| W2-restaurer-333 | backup.restore ; 333 caractères | Réussite ou refus explicite, sans erreur interne | VALIDATION : La restauration a échoué : Dossier ou fichier introuvable : le support a peut-être été retiré ou le lecteur réseau déconnecté. Dossiers/fichiers dans la destination : [] | OK | [windows-corrections.json](2026-10-05-eef4ffcf-preuves/windows-corrections.json) |
La restauration à 333 caractères refuse sans écrire dans la destination, mais le message évoque un support retiré plutôt que la longueur du chemin. Les deux ou trois dossiers intermédiaires laissés après les créations refusées sont détaillés dans le journal ; la destination finale est vide. Pour les ouvertures, files, project-os-workspace.json et workspace.sqlite étaient déjà présents dans la copie déplacée. Aucun original personnel n’est concerné. Les messages API ont des apostrophes droites ; l’interface utilise des apostrophes typographiques, visibles dans [W2-interface-M6.json](2026-10-05-eef4ffcf-preuves/W2-interface-M6.json).

Motif commun RW2-K-4, exact : « un nom de dossier du chemin de l’espace dépasse la longueur admise par le système (255 caractères sous Windows, 255 octets ailleurs) ; raccourcissez ce nom. ». Préfixes exacts : « Lecture du magasin des contenus : », « Nettoyage du magasin des contenus : », « Dépôt de "source.txt" : », « Écriture du fichier : ».

## Partie 2 — B1 à B12, C1 à C5, F1 à F11

| N° | Action | Attendu | Observé | Verdict | Preuve |
|---|---|---|---|---|---|
| B1 | Importer méthode documentaire | Catalogue 1.0.0 | Import réel réussi | OK | [parcours-installes.json](2026-10-05-eef4ffcf-preuves/parcours-installes.json) |
| B2 | Créer modèle dans Word | Deux emplacements | Créé avec Word natif ; utilisé à B3 | OK | [parcours-installes.json](2026-10-05-eef4ffcf-preuves/parcours-installes.json) |
| B3 | Importer modèle Word | 2 emplacements ; avertissement métadonnées | 2 détectés ; avertissement et métadonnées affichés. Capture contenant une identité Office exclue de la publication. | OK | [parcours-installes.json](2026-10-05-eef4ffcf-preuves/parcours-installes.json) |
| B4 | Relier et publier | Publiée v1 | Publiée v1 dans l’interface | OK | [parcours-installes.json](2026-10-05-eef4ffcf-preuves/parcours-installes.json) |
| B5 | Générer DOC-1 | v1 ; rédacteur absent | DOC-1 v1 ; une valeur absente ; aperçus et PDF proposés | OK | [parcours-installes.json](2026-10-05-eef4ffcf-preuves/parcours-installes.json) |
| B6 | Ouvrir document Word | Pas de réparation ; marqueur surligné | Word natif a ouvert la copie en lecture seule avec alertes actives pour la présentation. Aucun verdict humain reçu. | HUMAIN | [human-lot-word.json](2026-10-05-eef4ffcf-preuves/human-lot-word.json) |
| B7 | Modifier, enregistrer, fermer Word | v2 externe ; divergence sans correction | Sauvegarde native Word ; v2 Modifiée hors application ; nom du projet inchangé | OK | [relecture-word.json](2026-10-05-eef4ffcf-preuves/relecture-word.json) ; [capture](2026-10-05-eef4ffcf-captures/B7-versions.png) |
| B8 | Enregistrer en laissant Word ouvert | Version ou refus clair | v3 externe créée pendant que Word restait ouvert | OK | [windows-installe.json](2026-10-05-eef4ffcf-preuves/windows-installe.json) |
| B9 | Relancer ; consulter v1 | Versions conservées ; lecture seule | 3 versions conservées ; v1 ouverte dans Word, ReadOnly=true, texte original | OK | [relecture-word.json](2026-10-05-eef4ffcf-preuves/relecture-word.json) |
| B10 | Copier Note générique | Sans rattachement | Copie modifiable générique ajoutée | OK | [parcours-installes.json](2026-10-05-eef4ffcf-preuves/parcours-installes.json) |
| B11 | Associer et publier Note | Publiée v1 | Association et publication réelles | OK | [parcours-installes.json](2026-10-05-eef4ffcf-preuves/parcours-installes.json) |
| B12 | Générer et ouvrir Note ; Informations | Sans réparation ; auteur/société vides | Génération réussie ; Word ouvert avec alertes actives. Réponse auteur/société et absence de réparation non reçue. | HUMAIN | [human-lot-word.json](2026-10-05-eef4ffcf-preuves/human-lot-word.json) |
| C1 | Synchroniser agenda ICS | Fichier et historique | agenda-essai.ics réellement écrit ; date fictive 2026-10-05 | OK | [parcours-installes.json](2026-10-05-eef4ffcf-preuves/parcours-installes.json) |
| C2 | Ouvrir ICS dans calendrier | Journée entière, bonne date | Ouverture par application associée demandée ; pas de verdict humain reçu, aucun compte connecté | HUMAIN | [ouvertures-par-defaut.json](2026-10-05-eef4ffcf-preuves/ouvertures-par-defaut.json) |
| C3 | Créer suivi Excel | En-têtes, formule =1+1 | Classeur réel créé avec Excel | OK | [human-lot-excel.json](2026-10-05-eef4ffcf-preuves/human-lot-excel.json) |
| C4 | Analyser puis appliquer | A-1 reconnue ; formule conservée | Connexion réelle appliquée ; A2 A-1, C2 En cours, D2 =1+1 | OK | [parcours-installes.json](2026-10-05-eef4ffcf-preuves/parcours-installes.json) |
| C5 | Ouvrir suivi Excel | Sans réparation ; formule et gras | Excel a ouvert le fichier ; valeurs et formule confirmées par indice COM. Pas de jugement visuel reçu. | HUMAIN | [human-lot-excel.json](2026-10-05-eef4ffcf-preuves/human-lot-excel.json) |
| F1 | Créer/importer DOTX | 2 emplacements, v1 | 2 emplacements, publié et généré en docx | OK | [parcours-installes.json](2026-10-05-eef4ffcf-preuves/parcours-installes.json) |
| F2 | Ouvrir docx issu de DOTX | Document nommé ; sans réparation | Document nommé ouvert dans Word ; absence de réparation non jugée | HUMAIN | [human-lot-word.json](2026-10-05-eef4ffcf-preuves/human-lot-word.json) |
| F3 | Créer/importer XLSX | 2 emplacements, v1 | 2 détectés, publié et généré | OK | [parcours-installes.json](2026-10-05-eef4ffcf-preuves/parcours-installes.json) |
| F4 | Ouvrir XLSX généré | Valeurs, calcul 2, gras, sans réparation | Excel natif : B1 Recette Word ; B2 marqueur absent ; B3 2, formule =1+1. Gras et réparation sans verdict humain. | HUMAIN | [human-lot-excel.json](2026-10-05-eef4ffcf-preuves/human-lot-excel.json) |
| F5 | Modifier XLSX et relire | Version externe ou refus explicite | v2 externe créée ; B1 modifiée ; formule conservée | OK | [office-F5-modification.json](2026-10-05-eef4ffcf-preuves/office-F5-modification.json) ; [capture](2026-10-05-eef4ffcf-captures/F5-relecture-excel.png) |
| F6 | ODT : importer/générer/ouvrir | Emplacements ; ouverture correcte | Généré puis ouvert dans Word natif. Jugement visuel non reçu. | HUMAIN | [parcours-installes.json](2026-10-05-eef4ffcf-preuves/parcours-installes.json) ; [human-lot-word.json](2026-10-05-eef4ffcf-preuves/human-lot-word.json) |
| F7 | PPTX : importer/générer/ouvrir | 1 emplacement ; texte ; sans réparation | 1 détecté ; généré puis ouvert dans PowerPoint natif avec alertes. Verdict non reçu. | HUMAIN | [human-lot-ppt.json](2026-10-05-eef4ffcf-preuves/human-lot-ppt.json) |
| F8 | RTF : importer/générer/ouvrir | Ouverture sans erreur | Généré puis ouvert dans Word natif ; verdict humain non reçu | HUMAIN | [human-lot-word.json](2026-10-05-eef4ffcf-preuves/human-lot-word.json) |
| F9 | Exporter XLSX et ouvrir | 1 ligne ; 6 colonnes ; sans réparation | Export réel ; Excel ouvert, A-1 présente ; réparation sans réponse humaine | HUMAIN | [parcours-installes.json](2026-10-05-eef4ffcf-preuves/parcours-installes.json) ; [human-lot-excel.json](2026-10-05-eef4ffcf-preuves/human-lot-excel.json) |
| F10 | Exporter ODS/CSV, ouvrir | Champs séparés, accents, sans erreur | Exports réels ; ODS ouvert dans Excel, CSV ouvert par association ; verdict visuel non reçu | HUMAIN | [parcours-installes.json](2026-10-05-eef4ffcf-preuves/parcours-installes.json) ; [ouvertures-par-defaut.json](2026-10-05-eef4ffcf-preuves/ouvertures-par-defaut.json) |
| F11 | Remplacer export existant | Confirmation Windows puis fichier remplacé | Dialogue natif affiché, sans réponse propriétaire ; fermé via l’API de notre seule instance. Remplacement réel du fichier fictif effectué ensuite par API publique ; cette partie technique réussit. Confirmation native non validée. | HUMAIN | [F11-dialogue-natif.json](2026-10-05-eef4ffcf-preuves/F11-dialogue-natif.json) ; [F11-remplacement-api.json](2026-10-05-eef4ffcf-preuves/F11-remplacement-api.json) |
## Partie 2 — Contrôles réservés au propriétaire

| N° | Action | Attendu | Observé | Verdict | Preuve |
|---|---|---|---|---|---|
| A1 | Pages NSIS natives | Choix juste pour moi ; emplacement | Deux pages effectivement lues : installation personnelle existante puis dossier AppData/Local/Programs/Project OS. Fermeture sans installer à la main ; installation silencieuse effectuée ensuite. Réponse visuelle propriétaire non reçue. | HUMAIN | [pages-installateur.json](2026-10-05-eef4ffcf-preuves/pages-installateur.json) |
| SmartScreen | Invite Windows | Propriétaire décide | Installateur construit localement ; pas de marque Internet constatée lors de ce parcours | NON FAIT | Document §A1 |
| H1 | Progression avant migration | Propriétaire décrit progression | 30 000 fichiers fictifs et retrait d’une seule migration de la base d’essai, selon opening-progress.spec.ts ; phase « Sauvegarde de sécurité avant mise à jour… », 0 %, puis espace ouvert. Ce n’est pas un nouvel espace créé réellement par 0.7.0. Réponse humaine non reçue. | HUMAIN | [H1.json](2026-10-05-eef4ffcf-preuves/H1.json) ; [capture](2026-10-05-eef4ffcf-captures/H1-phase.png) |
| E5–E12 | Vrai micro et écoute | Micro physique confirmé, présence et écoute | Aucune confirmation d’un vrai micro non Steam reçue ; aucune capture réelle démarrée. Les E2E utilisent seulement leurs dispositifs simulés. | HUMAIN | Question propriétaire restée sans réponse |
| J11 | Historique Win+V | Propriétaire ouvre lui-même Win+V | Valeur exclusivement fictive copiée, délai 60 s ; appel après 65 s retourne cleared=false (ne prouve pas à lui seul l’effacement automatique). Historique jamais lu ; réponse humaine non reçue. | HUMAIN | [J11.json](2026-10-05-eef4ffcf-preuves/J11.json) |
| M6-visuel | Journal dans Excel | Colonnes et accents jugés par propriétaire | Ouvert avec Excel ; données techniques françaises correctes ; verdict visuel non reçu | HUMAIN | [human-lot-excel.json](2026-10-05-eef4ffcf-preuves/human-lot-excel.json) |
| W8 | Veille une minute | Consentement explicite | Aucun accord reçu ; réglage non changé | NON FAIT | Document de reprise, facultatif |
| W10 | Affichage 150 % | Consentement explicite | Aucun accord reçu ; réglage non changé | NON FAIT | Document de reprise, facultatif |
| W12 | Pare-feu | Décision propriétaire | Aucune invite observée dans le contrôle K10, point limité à 127.0.0.1 ; aucun réglage changé | NON FAIT | [K10-document.json](2026-10-05-eef4ffcf-preuves/K10-document.json) |
Chaque ligne HUMAIN signifie **HUMAIN — non fait** pour le jugement réservé au propriétaire. Aucune réponse de fond n’a été reçue aux questions sur les documents, le calendrier, le micro, les pages NSIS, F11, H1 ou Win+V à la clôture de cette édition. Les seules réponses initiales sont conservées mot pour mot dans [reponses-proprietaire.json](2026-10-05-eef4ffcf-preuves/reponses-proprietaire.json).

## Recette de nuit

| N° | Action | Attendu | Observé | Verdict | Preuve |
|---|---|---|---|---|---|
| Nuit-0 | Publication initiale | Rapport avant la nuit | Commit 373872e7067f13f6a8ae8b4705d0f965f98ac282 publié sur claude/recette-windows | OK | Rapport et preuves anonymisés |
| Nuit-1 | Copie masquée de la phase 1 | Code 0 ; compte et poste absents | Code 0 ; compte présent dans copie : False ; poste présent : False. Brut conservé localement. | OK | [nuit-controle.json](2026-10-05-eef4ffcf-preuves/nuit-controle.json) |
| Nuit-2 | Clone dédié | Clone autonome de coordination | Clone neuf ProjectOS-nuit ; révision f8f649db3d36f8f13d60321348ad60023d120676 | OK | [nuit-controle.json](2026-10-05-eef4ffcf-preuves/nuit-controle.json) |
| Nuit-3 | Droits de publication | Sans mot de passe | Push dry-run réussi, aucune saisie de secret | OK | [nuit-controle.json](2026-10-05-eef4ffcf-preuves/nuit-controle.json) |
| Nuit-4 | Installation de tâche | 02:00 ; réveil ; limite 3 h | WakeToRun=True ; limite PT3H ; prochaine exécution 2026-10-06T02:00:00.0000000+02:00 | OK | [nuit-controle.json](2026-10-05-eef4ffcf-preuves/nuit-controle.json) |
| Nuit-5a | Premier essai réel | Fin de tâche observée | Lancement 2026-10-05T21:13:07.9516585+02:00 ; fin observée 2026-10-05T21:27:52.1032363+02:00 ; LastTaskResult=1 ; révision f8f649db3d36f8f13d60321348ad60023d120676. Le rapport du script indique un échec des tests unitaires, donc arrêt avant E2E et installation nocturnes. Le script ne conserve pas la sortie détaillée de ces tests. | ÉCART | [nuit-suivi.json](2026-10-05-eef4ffcf-preuves/nuit-suivi.json) ; [nuit-verification.txt](2026-10-05-eef4ffcf-preuves/nuit-verification.txt) |
| Nuit-5b | Publication automatique | Commit nocturne et DERNIER modifié | Commit ce2e0147504bbba49e9b653ebdfd5e124e1c197c ; sujet « Recette Windows nocturne 2026-10-05-2127 sur f8f649db : ÉCHEC » ; DERNIER changé : true ; fichiers rapports/2026-10-05-2127-f8f649db.txt. | OK | [nuit-premier-essai.json](2026-10-05-eef4ffcf-preuves/nuit-premier-essai.json) |
| Nuit-5c | Confidentialité publiée | Compte/poste/email absents ; auteur neutre | Compte présent=false ; poste présent=false ; adresse réelle présente=false ; auteur neutre=true ; copie de rapport vérifiée=true. | OK | [nuit-premier-essai.json](2026-10-05-eef4ffcf-preuves/nuit-premier-essai.json) |
| Nuit-6 | Conditions de fonctionnement | Expliquées sans changer alimentation | Session ouverte, PC allumé ou en veille, minuteurs de réveil à autoriser par le propriétaire ; sauvegarde avant première ouverture personnelle après nouvelle version ; retrait possible. | OK | Section Recette de nuit du rapport |
La tâche est autorisée par la mission et l’accord antérieur de remplacement répété. Conditions : session Windows ouverte (verrouillée possible), PC allumé ou en veille ; le réveil dépend des minuteurs autorisés dans les options d’alimentation, sans modification de ces options par l’agent. Chaque nuit peut remplacer l’application ; sauvegarder les espaces avant leur première ouverture avec une nouvelle version. Retrait possible par `Unregister-ScheduledTask ProjectOS-Recette`.

## Clôture et remise

| N° | Action | Attendu | Observé | Verdict | Preuve |
|---|---|---|---|---|---|
| C-1 | Sauvegarde personnelle avant remplacement | Copies vérifiées, originales intactes | Un espace enregistré : copie et archive .posbackup restaurée comme copie ; inventaire privé exclu. | OK | [sauvegarde-confirmee.json](2026-10-05-eef4ffcf-preuves/sauvegarde-confirmee.json) |
| C-2 | Instances fictives et point | Fermer les essais et arrêter le point | Fenêtres Project OS de nos pilotes fermées ; point K10 arrêté ; présentations Office correctes fermées. Application conservée installée. | OK | [cloture-reprise.json](2026-10-05-eef4ffcf-preuves/cloture-reprise.json) |
| C-3 | Premier pilote Word mal encodé | Fermer son message sans arrêter un programme du propriétaire | Seul le message Word signalant Document Word gÃ©nÃ©rÃ©.docx reste ouvert ; clic OK demandé au propriétaire, sans réponse. Aucun arrêt forcé d’Office. | HUMAIN | [cloture-reprise.json](2026-10-05-eef4ffcf-preuves/cloture-reprise.json) |
| C-4 | Preuves partageables | Masquage, limites, archive | Copies UTF-8 contrôlées, moins de 5 Mo ; captures inspectées, moins de 20 Mo et largeur ≤1600 ; archive locale du rapport et des preuves, aucun Office ni sauvegarde personnelle. | OK | Contrôle de publication local et archive remise |
## Décompte des constats de cette édition

| Tableau | OK | ÉCART | BLOQUÉ | HUMAIN | NON FAIT |
|---|---:|---:|---:|---:|---:|
| Corrections du 2026-10-05 revérifiées | 8 | 2 | 0 | 0 | 0 |
| Partie 1 — Vérifications automatiques | 10 | 2 | 0 | 0 | 0 |
| Partie 1 — W2, messages exacts et traces laissées | 6 | 1 | 0 | 0 | 0 |
| Partie 2 — B1 à B12, C1 à C5, F1 à F11 | 16 | 0 | 0 | 12 | 0 |
| Partie 2 — Contrôles réservés au propriétaire | 0 | 0 | 0 | 5 | 4 |
| Recette de nuit | 8 | 1 | 0 | 0 | 0 |
| Clôture et remise | 3 | 0 | 0 | 1 | 0 |

Ce décompte porte sur les lignes des tableaux, dont certaines se recoupent : le même échec unitaire est vu dans Option B et son rejeu, le même W2 figure dans la synthèse et le détail. Il ne s’agit pas de défauts indépendants supplémentaires.

## Ce qui reste au propriétaire

- Word : décrire toute demande de réparation et le marqueur surligné ; ouvrir Fichier → Informations sur la Note générique et lire auteur/société ; regarder DOTX, ODT et RTF.
- Excel : décrire réparation/gras/formules de suivi-essai.xlsx et du classeur généré ; regarder les exports XLSX/ODS/CSV et le journal en français.
- PowerPoint : regarder le texte généré et toute réparation.
- Calendrier : confirmer que agenda-essai.ics place A-1 le 5 octobre 2026 en journée entière ; ne pas créer de compte pour la recette.
- Micro : confirmer un vrai micro non Steam et sa présence, puis reprendre E5–E12 avec écoute de E9.
- Win+V : ouvrir lui-même et dire si la valeur fictive y reste après le délai ; l’agent n’ouvre pas cet historique.
- Dialogues : juger pages NSIS, confirmation de remplacement F11 et progression H1. Donner ensuite son jugement d’usage ; aucun verdict global n’est attribué par l’agent.

## Limites des outils et preuves

L’interface Project OS a été pilotée avec Playwright sur l’application installée et, pour des compléments techniques, ses API publiques. Les pages NSIS et les fenêtres Office ont été ouvertes réellement. Le contrôle natif Windows a permis de lire les pages NSIS et le dialogue F11, mais les captures natives ont échoué (FrameArrived timed out), puis les clics du dialogue désactivant sa fenêtre parent ont été indisponibles faute de géométrie. Aucune capture Office/NSIS artificielle n’est fournie. Les captures publiées proviennent de Project OS et ont été inspectées ; celles comportant un compte Office ou un chemin privé ont été exclues.

Erreurs des pilotes, corrigées sans toucher au produit : encodage BOM PowerShell des noms accentués ; sélection de la fiche DOC-1 avant ses versions ; apostrophe typographique dans les étiquettes de création ; configuration du point avant émission d’un jeton dans le pilote K10 ; préchargement Node par URL file:. Les journaux finaux priment sur ces premières tentatives. L’échec final « pilote » dans windows-corrections.json est une ancienne mauvaise étiquette, corrigée par W2-interface-M6.json ; il n’ajoute pas un défaut du produit.

Les copies textuelles publiques sont converties depuis leurs encodages d’origine (dont UTF-16LE des consoles PowerShell) vers UTF-8, sans NUL, puis masquées. Aucun installateur, fichier Office, archive personnelle, inventaire privé, jeton ou trace complète de navigation n’est publié.
