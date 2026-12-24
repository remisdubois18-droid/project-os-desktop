# Chantiers de l'audit complet du 21/12/2026

Audit de la version 0.9.1 (construction 6a4c7e5, fusion de la demande 144) : 183 constats retenus, aucun critique,
15 majeurs. Rapport complet : document « Audit complet de Project OS Desktop (version 0.9.1) »
(https://claude.ai/artifact/2YpPrhq5TbRyQP7FqBY8to).

Ce dossier porte les consignes versionnées des chantiers lancés par la coordination (D-292 : un chantier = une
conversation). Chaque chantier a sa consigne dans `consignes/<code>.md`, sa branche `claude/audit2112-<code>`, sa
conversation et sa demande de modification en brouillon. La coordination relit, intègre et vérifie ; elle ne code pas
les chantiers.

## Chantiers lancés le 21/12/2026

Tous partent de `main` à `6a4c7e51267ead754fec465ac89bc702b09c5670`. Le modèle et l'effort suivent la grille de
`CLAUDE.md`.

| Code | Chantier | Vague | Modèle, effort | Pourquoi ce niveau |
|---|---|---|---|---|
| `chiffrement` | Chiffrement et secrets | 1 | Opus, élevé | Sécurité et données chiffrées (Opus plutôt que Fable pour la sécurité) |
| `fiabilite` | Fiabilité des données | 1 | Opus, élevé | Risque de perte ou d'écrasement de données |
| `fichiers-recus` | Fichiers et contenus reçus | 1 | Opus, élevé | Sécurité des fichiers venus de l'extérieur |
| `essais-fabrication` | Essais et fabrication | 1 | Opus, élevé | Intégrité de ce qui est livré |
| `premiers-pas` | Premiers pas et aide | 2 | Opus, moyen | Développement courant, sans risque pour les données |
| `navigation` | Navigation et organisation des écrans | 2 | Opus, moyen | Réorganisation d'écrans, sans risque pour les données |
| `studio-editeur` | Studio : éditeur de méthode (refonte) | 2 | **Fable, élevé (niveau 3, cas b : refonte de module)** | Refonte de l'éditeur de méthode |
| `studio-assistant` | Studio : assistant, galerie, modèles et méthodes fournies | 2 | Opus, élevé | Modifie les méthodes fournies, migrées dans les projets |
| `installation` | Installation, sauvegarde et exploitation | 2 | Opus, élevé | Conservation et effacement des copies de sécurité |
| `durcissement` | Durcissement de l'application | 3 | Opus, élevé | Sécurité (garde des chemins, débogage) |
| `donnees-personnelles` | Données personnelles et confidentialité | 3 | Opus, élevé | Données personnelles |
| `qualite-code-1` | Qualité du code, tranche 1 (barrière d'erreur, journal) | 3 | Opus, moyen | Comportement global, sans changement de données |

Durcissement, Données personnelles et la tranche 1 de Qualité du code sont de la vague 3 dans le rapport, mais leurs
fichiers ne croisent pas ceux des vagues 1 et 2 : ils avancent en même temps. Les trois gestes rapides de la vague 1
sont dedans : RCI-02 (`qualite-code-1`), SAP-04 (`durcissement`), la montée d'Electron de EFC-05
(`essais-fabrication`).

## Partage des fichiers et ordre

Chaque consigne liste ses fichiers attribués, partagés (zone limitée) et interdits. Les points de contact :

- **Fiche d'une action (`ItemEditor.tsx`)** : Fiabilité d'abord (RCI-01, RCI-03, tranche 1 livrée en premier), puis
  Navigation (disposition, boutons, notification de suppression).
- **Tableau de bord** : Fiabilité (affichage d'une lecture en échec, tranche 1), puis Navigation (ERG-11).
- **`backup/archive.ts`** : Chiffrement (zone de la clé), Fiabilité (déplacement de `renameWithRetrySync`),
  Durcissement (appel de `cleanStaleTemps`).
- **Page Sauvegarde** : Chiffrement (mot de passe de la copie), Installation (programmation, liste des copies).
- **`PackDialogs.tsx`** : Fichiers reçus (import), Studio assistant (case de signature de l'export).
- **`main.ts`** : Durcissement responsable ; changements courts de Fiabilité, Premiers pas, Qualité du code et
  Installation.
- **`docs/guide/NOUVEAUTES.md`** : chaque chantier ajoute ses lignes ; la coordination règle les conflits.

Constats déplacés par rapport au plan du rapport, pour éviter deux chantiers sur le même fichier : NOV-05 (Navigation →
Studio assistant), NOV-16 (Navigation → Premiers pas), FSE-13 (Installation → Qualité du code, tranche 1), FDP-15
(partagé : verrou → Fiabilité, « Votre nom » → Premiers pas), NOV-10 point 3 (→ Navigation), EFC-05 montée d'Electron
(Composants tiers → Essais et fabrication). RCI-13 est retiré : contredit par la contre-vérification (l'essai témoin
« thème clair identique » échouait quand l'historique manquait ; il est remplacé depuis par le contrôle de la charte).

## Chantiers gardés pour plus tard

| Chantier | Raison |
|---|---|
| Accessibilité | Feuilles de style et composants communs touchés par Navigation et Studio |
| Apparence et cohérence visuelle | Même raison ; jetons de couleur et de taille communs |
| Qualité du code, suite | Code mort et analyseur (RCI-07, RCI-08) touchent beaucoup de fichiers : après intégration des autres |

Un audit ciblé des vagues 1 et 2 est prévu une fois leurs demandes intégrées, avant la vague 3 restante.

## Lots suivants, lancés le 22/12/2026

Choisis parce qu'ils ne dépendent ni des neuf questions de l'étude « Espace de travail et projets » (n° 167), ni de la
demande 166 (sauf `verrouillage`, `composants-tiers` et `interface-app`, ouverts après elle). Un fil par chantier, ouvert par la coordination du
projet. Modèle et effort selon la grille de `CLAUDE.md` ; « Opus » veut dire Opus 5.6
(`claude-opus-5-6`) depuis le 22/12/2026, choix du propriétaire, pour les sessions comme pour les sous-agents.

| Code | Chantier | Constats | Modèle, effort | Pourquoi ce niveau |
|---|---|---|---|---|
| `mots-messages` | Mots et messages | NOV-04, 08, 21, 22 ; STU-12, 20, 21, 22 ; FSE-03, 04, 12, 14 ; FDP-13, 14 ; puis « Espace de travail » et « volets » en seconde demande | Opus 5.6, moyen | Textes de presque tous les écrans, sans changement de données |
| `fiches-vues` | Fiches et vues transverses | RCD-19 à l'écran, ERG-15, NOV-11, ERG-14, ERG-19, reste d'ERG-12, montants par `formatMoney` ; ERG-07 en proposition | Opus 5.6, moyen | Développement courant, sans changement de structure |
| `outils-rgpd` | Outils RGPD | FDP-08 A, FDP-09 A et B | Opus 5.6, élevé | Données personnelles, effacement définitif |
| `verrouillage` | Verrouillage de l'Espace de travail | FDP-04 | Opus 5.6, élevé | Sécurité, risque de perdre une saisie |
| `methodes-format-2` | Méthodes au format 2 | STU-05 | Opus 5.6, élevé | Méthodes enregistrées et leur compatibilité |
| `composants-tiers` | Composants tiers et mises à jour | EFC-06, EFC-09, EFC-13, SAP-14 ; EFC-07 en proposition ; Dependabot 146 à 148 | Opus 5.6, élevé | Intégrité de ce qui est livré |
| `interface-app` | Interface servie par `app://` | SAP-11 | Opus 5.6, élevé | Sécurité, confiance de toutes les fenêtres |
| `fiche-enregistrement` | Fiche d'un élément : tout s'enregistre seul | ERG-07 (D-478) ; ouvert après la fusion de la demande 170 | Opus 5.6, élevé | Risque de perdre ou d'écraser une saisie |
| `verification-corrections` | Vérifier les corrections des vagues 1 à 3 déjà dans `main` | Constats des douze premiers chantiers, en lecture seule | Opus 5.6, élevé | Points de données et de sécurité ; ouvre la voie à Accessibilité, Apparence et Qualité du code suite |
| `corrections-verification` | Corriger les défauts trouvés par la vérification | V-01 (anciennes notes en clair), V-02 (mot de passe d'un espace repris ailleurs), V-03 (gel pendant la copie), V-09 (poste évincé qui écrit de nouveau) ; passe devant les autres | Opus 5.6, élevé | Données exposées, accès à l'espace, effacement |
| `corrections-donnees` | Corriger les défauts importants : données et exploitation | V-04, 07, 08, 11, 13, V-22 (données) ; ouvert après la fusion de la demande 180 | Opus 5.6, élevé | Sauvegardes, fichiers en clair, saisie d'une autre personne |
| `corrections-ecrans` | Corriger les défauts importants : écrans et parcours | V-05, 06 (STU-04), 10, 12, 14 à 21, V-22 (écrans) ; ouvert après la fusion de la demande 180 | Opus 5.6, moyen | Règles métier sur plusieurs écrans, sans changement de structure |
| `accessibilite` | Accessibilité | DSA-01 à 05, 08 à 12, 14 à 17, 23 ; ERG-04, 18 ; ouvert après `verification-corrections` | Opus 5.6, moyen | Développement courant sur plusieurs écrans |
| `apparence` | Apparence et cohérence visuelle | DSA-06, 07, 13, 18, 19, 21, 22 ; ERG-13, 21 ; NOV-20 ; STU-19 ; RCI-12 ; en même temps qu'Accessibilité | Opus 5.6, moyen | Feuilles de style seules, sans données |
| `qualite-code-2` | Qualité du code, suite | RCI-04, 06 à 11 ; RCD-06, 11, 14, 15, 20 ; FSE-05 ; en trois tranches | Opus 5.6, élevé | Retrait de code et lectures communes à tous les écrans |
| `restes-securite` | Restes de l'audit : sécurité et essais jamais joués | V-21 (empreintes de Java et du moteur de transcription, WebRTC en TCP) ; FDP-12 en proposition ; EFC-04 | Opus 5.6, élevé | Sécurité de ce qui est lancé sur le poste |
| `documents-types` | Restes de l'audit : documents types utiles dès la première fois | NOV-01 point 5, STU-08 pour la Méthode par phases, deux textes de V-21 | Opus 5.6, moyen | Règles métier et méthode fournie, sans changement de structure |
| `lectures-en-echec` | Reste de RCI-03 | Une lecture en échec se voit toujours, avec « Réessayer » | Opus 5.6, moyen | Beaucoup d'écrans, une réponse commune, sans changement de données |
| `lecture-isolee` | Reste de SAP-06 | OneNote et Excel binaire lus à part, dans un bac à sable (sans consigne versionnée) | Opus 5.6, élevé | Fichiers reçus de l'extérieur |
| `accord-envoi` | Trouvé à l'intégration de la 233 | L'aperçu d'un courriel, d'une invitation ou d'un dépôt reste valable assez longtemps, sans jamais permettre un double envoi | Opus 5.6, moyen | Envoi vers l'extérieur, qui ne s'annule pas |

Fichiers séparés entre ces chantiers : voir la section « Fichiers » de chaque consigne. Ordre d'intégration prévu :
`fiches-vues`, `methodes-format-2`, première demande de `mots-messages`, `outils-rgpd`, `verrouillage`, puis la seconde
demande de `mots-messages` (nouveaux mots), qui touche presque tous les fichiers.

Journal du 22/12/2026 (heure universelle), un fil du projet par chantier :

| Code | Conversation | Ouvert vers | Consigne lue à la révision |
|---|---|---|---|
| `fiches-vues` | session_01FeHsbirzrvGXGq7E3Yndzn | 11 h 45 | 8dff69064 |
| `methodes-format-2` | session_01FeHsbiey4qpHjs3SFxchi7 | 11 h 45 | 8dff69064 |
| `mots-messages` | session_01FeHsbhWDvZdVuFCa8cyyge | 11 h 45 | 8dff69064 |
| `outils-rgpd` | session_01FeHsbj4ywWcF3ebMUdi21N | 11 h 50 | 035a0e427 |
| `verrouillage` | session_01FeHsbhAewZcxmn5cj8u43P | 12 h 18 | 2ef1955d0 |
| `composants-tiers` | session_01FeHsbhGwDokhkzaVKvZe4y | 12 h 18 | 2ef1955d0 |
| `interface-app` | session_01FeHsbmBSvwu7jBBDBzm8P4 | 12 h 18 | 2ef1955d0 |
| `fiche-enregistrement` | session_01FeHsbm2tEeKS2eR7zmt92E | 15 h 02 | cd16c3dd1 |
| `verification-corrections` | session_01FeHsbmcFSZtsvwg56fhFRV | 16 h 23 | 8bc0d9a7a |
| `accessibilite`, `apparence`, `qualite-code-2` | un fil chacun | 17 h 01 | c8931f1bf |
| `corrections-verification` | session_01FeHsbkCygiVY2DGjFY125M | 17 h 06 | c2330c3ec |
| `corrections-donnees`, `corrections-ecrans` | un fil chacun | 17 h 27 | d876b3d30 |
| `dossiers-projet-1`, `essai-dossier-partage` | un fil chacun | 18 h 02 | d6705619b et ed21d5dec |
| `cle-secours` | session_01FeHsbjdKd4WgjiUQSDHwrp | 18 h 53 | 0873f6db6 |
| `etat-depose` | un fil | 20 h 01 | 645f89f8d |
| `restes-securite`, `documents-types` | un fil chacun | 20 h 03 | 35d1efe7f |
| `partage-coupe` | un fil | 20 h 20 | 0aa88e3b6 |
| `sauvegarde-ensemble` | un fil | 20 h 48 | 0dbfe89bf |
| `mots-finaux`, lecture isolée des fichiers reçus | un fil chacun | 23/12, 3 h 01 | 86b98e7e1 |
| `lectures-en-echec`, `cle-des-projets` | un fil chacun | 23/12, 3 h 10 | 90daf9d9b |
| `sauvegarde-partage` | un fil | 23/12, 4 h 28 | copie dans le dossier du projet, versée au dépôt avec le lot 12 |

Résultat de la vérification (demande 181, `VERIFICATION.md`) : 120 lignes contrôlées, 82 réglées, 27 en partie, 1 non réglée
(STU-04), 8 écartées par décision, 2 confiées ailleurs. Défauts trouvés V-01 à V-23, répartis entre `corrections-verification`
(V-01 à 03, 09), `corrections-donnees` et `corrections-ecrans`. Les restes sans chantier ont le leur depuis le 22/12 au soir :
`restes-securite` et `documents-types`. Reste l'ancien titre encore nommé quand on supprime une fiche aussitôt après l'avoir renommée (demande 185,
réglé par la demande 188). Relevé par la demande 184 et confié à `corrections-donnees` : sur un poste dont l'espace a été
repris, « Sauvegarder » dit un échec alors que l'archive est bonne, et le réglage de la sauvegarde programmée change avant le refus. À refaire aussi à la clôture, une fois l'apparence
intégrée : les captures du guide (elles montrent encore l'ancienne barre du haut).

## Un dossier par projet (D-485)

Le propriétaire a répondu le 22/12/2026 aux neuf questions de l'étude `docs/conception/ESPACE_DE_TRAVAIL_ET_PROJETS.md` (demande 167).
Tranches de la section 10 de l'étude, dans l'ordre prévu :

| Code | Contenu (tranche de l'étude) | Attend | Modèle, effort |
|---|---|---|---|
| `dossiers-projet-1` | Contrat du dossier, ses états ; documents, comptes rendus et pièces jointes lisibles dans le dossier, déplacés et ramenés (2, 3) | Rien | Opus 5.6, élevé |
| `essai-dossier-partage` | Essai automatique sur un vrai partage Windows, sans le poste du propriétaire | Rien | Opus 5.6, moyen |
| `cle-secours` | Clé de secours à imprimer, pour l'Espace de travail d'abord (8, FDP-11) | `corrections-verification` intégré (même fichier de clé) | Opus 5.6, élevé |
| `etat-depose` | Clé du projet, état déposé, dépôt automatique, « tenu par » (4, 5), en deux demandes | `dossiers-projet-1` étape B et `cle-secours` dans `main` (l'étape C ne touche pas les mêmes fichiers) | Opus 5.6, élevé |
| `partage-coupe` | Un dossier partagé qui ne répond plus ne bloque plus l'application (défauts de la demande 194) | `dossiers-projet-1` étape C et demande 194 dans `main` | Opus 5.6, élevé |
| `sauvegarde-ensemble` | Sauvegarde et restauration de l'ensemble, dernière copie jamais retirée (7) | `dossiers-projet-1` étape C dans `main` | Opus 5.6, élevé |
| `magasin-chiffre` | Anciennes versions chiffrées et gardées une fois (9) | `etat-depose` pour la clé, `partage-coupe` et `sauvegarde-ensemble` | Opus 5.6, élevé |
| `reprise-projet` | Reprendre un projet depuis son dossier (6), mot de passe d'un projet | `etat-depose`, demandes A et B | Opus 5.6, élevé |
| `cle-des-projets` | Renouveler la clé des projets : une ancienne sauvegarde n'ouvre plus les copies à venir (limite de D-505) ; D-506 | Demande 217 dans `main` | Opus 5.6, élevé |
| `sauvegarde-partage` | Une sauvegarde vers un partage ne bloque plus l'application : dernier reste de `partage-coupe` ; page de choix acceptée le 23/12 (archive finie sur le poste, puis posée par le programme à part) ; à vérifier à la relecture : le refus « il manque de la place sur ce poste » propose une issue, et la copie apportée part au verrouillage et à la fermeture | Demande 225 dans `main` (fait), et la 224 avant de toucher à l'archive | Opus 5.6, élevé |
| `mots-finaux` (seconde demande de `mots-messages`) | « Espace de travail », « volets », nom de l'export (1) ; puis guide, RGPD et exploitation (10) | Tout ce qui précède | Opus 5.6, moyen |

Puis l'essai avec le propriétaire, sur un de ses projets et son lecteur réseau (question 8). Fils ouverts le 22/12/2026 à 18 h 02
(heure universelle), consignes à la révision ed21d5dec : `dossiers-projet-1` et `essai-dossier-partage`.

Recette Windows du 22/12 (passage 51081609176, branche de la demande 175) : installateur construit et installé, moteur de
transcription livré vérifié, 129 parcours refusés sur 919 sur l'application installée. Cause : l'aide des essais installés
« choisissait » tout le dossier temporaire, ce que la règle des chemins refuse depuis SAP-03. L'aide autorise maintenant le
chemin refusé, un par un, par la confirmation du produit ; les parcours refusés se rejouent sans Windows avec
`PROJECT_OS_E2E_COMME_INSTALLE=1` (profil simulé, règle des chemins entière).

Second passage le 22/12 (51112944383, version c64edbf2a, avant les demandes 183 à 185) : installation, transcription par le
moteur livré, fusibles et désinstallation réussis ; 930 parcours verts, 74 ignorés avec leur motif, 2 refusés ; seconde passe
avec LibreOffice : 15 verts, 1 ignoré. Les deux refus, confiés au fil des corrections d'écran : une phrase de 29 mots dans
« Types de fichiers lus » sur un poste sans Office ni LibreOffice ; un essai du verrouillage qui lit, sous Windows, un fichier
du profil tenu par l'application. Un passage de contrôle reste à faire sur l'ensemble assemblé.

## Gestes et décisions réservés au propriétaire

- Réglages de GitHub : protéger `main` (statuts exigés, base à jour ou file de fusion, pas de poussée forcée) —
  EFC-03 ; activer les alertes Dependabot et le signalement privé des failles — EFC-05.
- Décisions ouvertes : mot de passe de la copie (NOV-03, D-371) ; certificat de signature de l'installateur (FAB-02) ;
  notions d'espace et de projet à redéfinir, dont dépendent la clé de secours (FDP-11) et le chiffrement du magasin de
  fichiers (FDP-03, RCD-13, FSE-10). Décisions prises le 21/12 : voir « Suivi de la coordination ».

Les chantiers posent ces questions dans leur conversation, avec une proposition courte ; ils ne les tranchent pas.

## Journal des lancements

Rempli au lancement : conversation, révision de la consigne, branche.

Lancés le 21/12/2026 vers 12 h 22 (heure universelle) par la conversation de la coordination
(session_01FeHsbkhsVWLNg2SX4A1jYb). Consigne lue à la révision `63c6f768c351fe4755aefe40f5dc49deb34458f9` de la
branche `claude/inspiring-gates-gb69ps` ; code parti de `main` à `6a4c7e51267ead754fec465ac89bc702b09c5670`.

| Code | Conversation | Branche | Modèle, effort |
|---|---|---|---|
| `chiffrement` | session_01FeHsbjqNB1GwifWMC9WBrY | `claude/audit2112-chiffrement` | Opus, élevé |
| `fiabilite` | session_01FeHsbiS9e2mzRoZxbSwYiV | `claude/audit2112-fiabilite` | Opus, élevé |
| `fichiers-recus` | session_01FeHsbiLMtDjoPdmA4awfPY | `claude/audit2112-fichiers-recus` | Opus, élevé |
| `essais-fabrication` | session_01FeHsbjTgC4wWpommcAkTbB | `claude/audit2112-essais-fabrication` | Opus, élevé |
| `premiers-pas` | session_01FeHsbm7NrYMsGtrsHyEvUF | `claude/audit2112-premiers-pas` | Opus, moyen |
| `navigation` | session_01FeHsbh5fZYpgxZRy9W2Kaz | `claude/audit2112-navigation` | Opus, moyen |
| `studio-editeur` | session_01FeHsbkV1qQwwC4Tfamagrr | `claude/audit2112-studio-editeur` | Fable, élevé (niveau 3, cas b) |
| `studio-assistant` | session_01FeHsbji57pqT3N3NcMwDKA | `claude/audit2112-studio-assistant` | Opus, élevé |
| `installation` | session_01FeHsbhRebVrRHk87oA7BzE | `claude/audit2112-installation` | Opus, élevé |
| `durcissement` | session_01FeHsbmat5wJLsKhEhLe64o | `claude/audit2112-durcissement` | Opus, élevé |
| `donnees-personnelles` | session_01FeHsbhxawk41rWZKB5p7bg | `claude/audit2112-donnees-personnelles` | Opus, élevé |
| `qualite-code-1` | session_01FeHsbioH82karcYqD3K4ou | `claude/audit2112-qualite-code-1` | Opus, moyen |

Lancement suivant, le 21/12/2026 à 16 h 13 (heure universelle) : étude `etude-espace-projets`, session
session_01FeHsbkR2ifXaKahadbRVTD, branche `claude/etude-espace-projets`, Fable, effort élevé (niveau 3, cas c et b),
consigne lue à la révision 3f0fa24. Créée mais pas démarrée : limite de sessions simultanées atteinte. Avec l'accord du
propriétaire, six sessions terminées (chiffrement, fichiers-recus, premiers-pas, durcissement, studio-assistant,
qualite-code-1 ; aucun travail non poussé) ont été archivées, puis la relance de l'étude demandée.

Message de lancement des douze chantiers (le même pour tous, au nom et au niveau près) : lire `CLAUDE.md` et la consigne à la révision
ci-dessus, partir de `main`, ne pas fusionner la branche de la coordination, pousser sur la branche du chantier, suivre
la consigne (constats, ordre, fichiers, décisions à ne pas trancher, essais, relecture par un sous-agent Opus distinct,
demande en brouillon, compte rendu), poser les questions de décision au propriétaire dans la conversation, en français
simple. Navigation : fiche d'une action et tableau de bord après la tranche 1 de Fiabilité. Fiabilité : livrer cette
tranche 1 en premier.

## Passation et intégration

Le 21/12/2026 à 16 h 21 (heure universelle), à la demande du propriétaire, la coordination passe de la conversation
session_01FeHsbkhsVWLNg2SX4A1jYb (presque pleine) à la conversation session_01FeHsbhvM1UtUXypNUfimCm, même modèle
(Opus 5.5), même effort, mêmes règles. Les chantiers encore ouverts envoient leurs comptes rendus à la nouvelle
conversation ; aucun n'a été relancé ni doublé. Une session de chantier ne peut pas écrire à la nouvelle coordination
(« ressource introuvable ») : la coordination lit les conversations des chantiers, qui n'écrivent plus à aucune coordination. Les chantiers suivent le niveau de leur consigne (tableau ci-dessus).

Intégration dans `main` (fusion d'une demande toute verte ; les demandes sans conflit de fichiers sont assemblées
ensemble sur une branche d'intégration, vérifiée par GitHub avant fusion) :

| Demande | Chantier | État | Décisions reportées |
|---|---|---|---|
| n° 156 | Fiabilité, tranche 1 | Fusionnée le 21/12 (0a3d1a1) | — |
| n° 151, 153, 155, 157 | Qualité du code 1, Fichiers reçus, Durcissement, Premiers pas | Fusionnées le 21/12 par la demande 162 (ea9c7e8) | D-464 (types refusés), D-465 (SAP-03, FDP-04, SAP-11), D-466 (accueil, aide) |
| n° 150, 154, 158, 159 | Chiffrement, Installation, Studio assistant, Données personnelles | Fusionnées le 21/12 par la demande 163 (54afca2) | D-467 à D-470 |
| n° 149, 161 | Studio éditeur, Fiabilité suite | Fusionnées le 21/12 par la demande 164 (40ecb89) | D-471 (FDP-15 et A-6, arrondi, RCD-19), D-472 (Annuler / Rétablir) |
| n° 160 | Navigation | Fusionnée le 21/12 par la demande 165 (f8c53d4) | D-473 (réunion, Planning, Portefeuille, « Choisir un projet ») |
| n° 152 | Essais et fabrication, avec la correction de la copie de secours à la fermeture (SAP-01, chantier Données personnelles) et la montée de `plist` (GHSA-rwwr-mcmf-whxp) | Fusionnées le 22/12 par la demande 166 (2ef1955) | D-474 (P1, P2, P4, couverture) |
| n° 169 | Mots et messages, première demande | Fusionnée le 22/12 par la demande 170 (cd16c3d) | D-475 (lexique unique, « changement de version ») |
| n° 171 | Méthodes au format 2 et signature (STU-05) | Fusionnée le 22/12 par la demande 170 (cd16c3d) | D-476 (tout brouillon au format 2) |
| n° 172 | Fiches et vues (RCD-19, ERG-12, ERG-14, ERG-15, ERG-19, NOV-11, montants) | Fusionnée le 22/12 par la demande 170 (cd16c3d) ; ERG-07 décidé (D-478), chantier à part | D-477 (ajuste D-454, code du projet devant la référence, colonnes des risques, deux décimales) |
| n° 174 | Interface servie par `app://` (SAP-11) | Fusionnée le 22/12 par la demande 177 (8bc0d9a) | D-479 |
| n° 173 | Outils RGPD (FDP-08 A, FDP-09 A et B) | Fusionnée le 22/12 par la demande 177 (8bc0d9a) | D-480 (délais 30, 7 et 30 jours confirmés par le propriétaire) |
| n° 176 | Verrouillage de l'Espace de travail (FDP-04) | Fusionnée le 22/12 par la demande 177 (8bc0d9a) | D-481 (remplace D-316 sur ce point) |
| n° 175 | Composants tiers, licences et avis de mise à jour (EFC-06, 07, 09, 13, SAP-14, Dependabot 146 à 148) | Fusionnée le 22/12 par la demande 177 (8bc0d9a) | D-482, D-483 (LibreOffice et eSpeak NG retirés, choix du propriétaire) |
| n° 178 | Fiche d'un élément : tout s'enregistre seul (ERG-07) | Fusionnée le 22/12 par la demande 180 (267795d94), relue par la coordination (notification d'une saisie perdue sans contenu quand l'espace est fermé) | D-478 |
| n° 179 | Aide des essais de l'application installée, téléchargement borné de LibreOffice, trois consignes | Fusionnée le 22/12 (c8931f1) | aucune |
| n° 181 | Vérification des corrections : `VERIFICATION.md` et trois essais qui montrent V-01 à V-03 | Fusionnée le 22/12 par la demande 182 (ce28b972f) avec les deux consignes `corrections-donnees` et `corrections-ecrans` | aucune |
| n° 167 | Étude « Espace de travail et dossiers de projet », avec les réponses du propriétaire | Fusionnée le 22/12 par la demande 182 (ce28b972f) ; aucun code | D-485 |
| n° 183 | Accessibilité : grand zoom, repères, clavier, taille du texte (DSA-01 à 05, 08 à 12, 14 à 17, 23 ; ERG-04, 18) | Fusionnée le 22/12 par la demande 182 (ce28b972f), relue par la coordination (code, écrans à 100, 150, 200 et 400 %). Conformité non déclarée : contrôle RGAA et lecteur d'écran à faire par une personne | D-484 |
| n° 184 | Défauts sérieux de la vérification (V-01, V-02, V-03, V-09, essai de V-22) | Fusionnée le 22/12 par la demande 182 (ce28b972f), code relu en entier par la coordination. Non essayé sur un vrai partage réseau | D-486 |
| n° 185 | Défauts d'écran et de parcours de la vérification (V-05, 06, 10, 12, 14 à 22) | Fusionnée le 22/12 par la demande 182 (ce28b972f), code relu en entier par la coordination. Non essayé sur un vrai Windows | aucune |
| n° 185, suite | Deux refus du passage Windows 51112944383 : phrases du convertisseur absent, fichiers tenus relus application fermée | Fusionnée le 22/12 par la demande 189 (5260a0c4a), relue ; à confirmer par le prochain passage Windows | aucune |
| n° 187 | Données et sauvegardes (V-04, 07, 08, 11, 13, essais de V-22, suite de V-09) | Fusionnée le 22/12 par la demande 189 (5260a0c4a), code relu en entier par la coordination. Non essayé sur un vrai Windows ni sur un vrai partage réseau | D-487 |
| n° 190 | Suite de V-01 : anciennes notes de réunion que rien ne peut reprendre, montrées, copiées ou supprimées une à une par la personne | Fusionnée le 22/12 par la demande 193 (c1e7dd866), code relu en entier par la coordination. Non essayé sur un vrai Windows | D-486 (choix de la coordination, que le propriétaire peut changer) |
| n° 186, étape A | Dossier propre à un projet : contrat, fiche d'identité, états, choix et reprise du dossier, sans écran | Fusionnée le 22/12 par la demande 189 (5260a0c4a), code relu en entier, contrat accepté ; l'étape B continue sur la même demande | D-485 |
| n° 186, étape B | Documents d'un projet dans son dossier : déplacement contrôlé, retour, carte « Dossier du projet », sauvegarde, effacement ; dossiers acceptés sur le poste seulement | Fusionnée le 22/12 par la demande 193 (c1e7dd866), code relu en entier, cinq corrections demandées puis relues. Non essayé sur un vrai Windows. | D-485 |
| n° 186, étape C | Pièces jointes des cartes et des réunions, comptes rendus validés, lisibles dans le dossier du projet | Fusionnée le 22/12 par la demande 198 (ed4ab696c), code relu en entier, trois corrections demandées puis relues (notes de réunion jamais retenues par un dossier muet). Non essayé sur un vrai Windows | D-485 |
| n° 191 | Apparence et cohérence visuelle (DSA-06, 07, 13, 18, 19, 21, 22 ; ERG-13, 21 ; NOV-20 ; STU-19 ; RCI-12) | Fusionnée le 22/12 par la demande 193 (c1e7dd866), code et captures avant et après relus par la coordination. Non essayé sur un vrai Windows | D-488 |
| n° 192 | Clé de secours à imprimer (FDP-11) | Fusionnée le 22/12 par la demande 193 (c1e7dd866), chiffrement et code relus par la coordination, après deux relectures d'un relecteur distinct. Ni vraie imprimante ni vrai Windows | D-489 |
| n° 188 | RCI-07, RCI-09, RCD-20 : écrans sans comptes ni droits, aides communes réunies, Échap dès l'ouverture d'une fenêtre | Fusionnée le 22/12 par la demande 198 (ed4ab696c), code du moteur, aides communes, tableau, Gantt et copies relus par la coordination ; le reste par deux relecteurs du chantier. Reprise avec la fin de la 191 (ff8e0183c) : une fenêtre compte comme ouverte tant qu'elle n'a pas rendu le focus, parcours à l'appui | D-491 |
| n° 194 | Essai sur un vrai partage Windows (D-485, question 8) : flux lancé à la main, constats, douze règles ; neuf défauts du produit décrits | Fusionnée le 22/12 par la demande 198 (ed4ab696c), code et constats relus par la coordination. Rien dans `src/`. Un parcours (`f2-partage-dossier`) rouge avant tout accès au partage : écran de 1024 x 768 de la machine GitHub, menu de gauche replié depuis ERG-04 ; l'essai règle sa taille d'écran comme la recette Windows | D-490 |
| n° 196 | NOV-01 point 5, STU-08 : rubriques vides dites « À compléter : … », annoncées avant de générer ; Méthode par phases 1.12.0 (procès-verbal 8 rubriques sur 8, dossier d'exploitation 15 sur 16) | Fusionnée le 22/12 par la demande 201 (431337181), code relu en entier. Deux conflits avec la 188 (droits retirés) réglés à l'intégration. Parcours complets de la 201 (51178861509) : 7 parties vertes sur 8 ; le volet « Formulaire » du type « Document » dépassait 2,5 hauteurs d'écran (3,1), ramené à 2,46 en repliant les longues listes de champs. Word, Excel et PowerPoint réels non essayés | D-493 |
| n° 197 | Clé de chaque dossier de projet et copie complète chiffrée : format, écriture, lecture (`etat-depose`, demande A), sans effet à l'écran | Fusionnée le 22/12 par la demande 201 (431337181), format et code relus en entier par la coordination, chiffrement relu avant par un second relecteur. À mesurer avant le dépôt automatique : 2,7 s et 1,4 Gio près des bornes. Non essayé sous Windows | D-492 |
| n° 195 | Moteur de transcription, Java et lecteurs contrôlés avant leur lancement, fenêtres sans aucune sortie réseau, essais ODB, Java et OneNote joués à chaque demande (SAP-09, SAP-10, EFC-04, V-21) | Fusionnée le 22/12 par la demande 201 (431337181), code relu en entier par la coordination, relu avant par un second relecteur. Un conflit avec la 188 (une seule fonction d'empreinte) réglé à l'intégration. FDP-12 (extension limitée à un projet) attend la réponse du propriétaire. Nouvelle étape de la recette Windows (compte des essais de droits) jamais jouée | D-494 |
| n° 199 | RCD-11 : restes du mode équipe retirés du moteur (environ 5 900 lignes nettes), messages sans administrateur ni équipe, bulletins anonymes effacés avec leur projet (`qualite-code-2`, deuxième demande) | Fusionnée le 22/12 par la demande 201 (431337181), code relu par la coordination, relu avant par un second relecteur. Un conflit (plafonds de taille) réglé à l'intégration. Confié à la demande suivante du même chantier : trois colonnes d'identifiant de profil encore lisibles dans l'export anonymisé ; « moi » reconnu par sa fiche dans les temps passés. À poser au propriétaire : un « Non applicable » validé sous un autre profil ne se rouvre pas (D-145) | D-495 |
| n° 200 | Dossiers partagés atteints par un programme à part, arrêté dès qu'il se tait ; messages justes quand un partage coupe ; restes d'une coupure retirés (`partage-coupe`, première demande) | Fusionnée le 23/12 par la demande 203 (31c853380), code relu en entier par la coordination, relu avant par un second relecteur, raccord de la clé d'un projet (197) relu deux fois. Vrai partage Windows (passage 51168059144) : 6 parties vertes sur 7, la septième est le menu replié à 1024 x 768, réglé depuis. Parcours complets (51187698572) : 6 parties vertes sur 8 ; « Formulaire » du Studio, déjà corrigé par la 201, et « grand zoom », où l'essai donnait le focus au menu avant qu'il ne reparaisse (reproduit 12 fois sur 25, attente ajoutée). Parcours complets avec la 202 (51193289676) : 8 parties vertes sur 8. Deux conditions de livraison confiées à la demande suivante du chantier (D-496) | D-496 |
| n° 202 | Sauvegarde de l'ensemble : dossiers des projets compris, dernière copie d'un projet absent gardée, contenu identique écrit une fois, rappel par projet (`sauvegarde-ensemble`, demande A) | Fusionnée le 23/12 par la demande 203 (31c853380), code relu en entier par la coordination, relu avant par un second relecteur. Demandé puis relu : un reste de notre numéro ne part que s'il date d'avant le lancement ; relevé des dossiers par le programme de la 200. Trois choix à montrer au propriétaire, le premier est construit. Une copie abandonnée car trop lente se termine en fond. Non essayé sous Windows | D-497 |
| n° 204 | Copie complète et chiffrée d'un projet, déposée toute seule dans son dossier, avec son état et ses gestes à l'écran (`etat-depose`, demande B) | Fusionnée le 23/12 par la demande 205 (a9d2b068d), code relu en entier par la coordination, relu deux fois avant par un second relecteur. Demandé puis relu : une copie publiée après coup est de nouveau suivie, donc retirée après un effacement définitif. Défaut trouvé par GitHub et corrigé avant la fusion : la copie s'arrêtait à tort quand la recherche préparait son index au même moment. Parcours complets de la 205 (51201440734) : 8 parties vertes sur 8. Ni Windows ni vrai serveur essayés | D-498 |
| n° 206 | RCI-08, RCD-06, RCD-15 : règles de justesse en erreur, imports en cercle refusés, contrat des documents et lecture Word découpés ; « moi » suivi dans les temps passés ; noms oubliés de l'export anonymisé remplacés (`qualite-code-2`, troisième demande) | Fusionnée le 23/12 par la demande 205 (a9d2b068d), code relu par la coordination (fichiers découpés comparés ligne à ligne avec l'original), relu avant par un second relecteur. Fuite ancienne corrigée : le nom de la personne à qui un projet est prêté sortait en clair de l'export anonymisé ; un essai refuse maintenant toute colonne « par qui » non traitée. Reste : « moi » reconnu par le nom du profil dans les jours de travail et le choix du responsable. Proposée, non faite : mise en forme automatique du code | aucune (complète D-426) |
| n° 207 | Dossiers partagés, deuxième demande (`partage-coupe`) : un enregistrement est noté dans un carnet chiffré avant de toucher au dossier, et rien n'est perdu ni doublé après une coupure ; un projet donné ou rendu pendant une coupure part au retour du dossier | Fusionnée le 23/12 par la demande 209 (87c7421a5), huit parties de parcours sur huit, code relu en entier par la coordination, relu trois fois avant par un second relecteur ; le dernier lot de corrections (86be6b3af) et la marque « venu d'Internet » (e52a2843e) relus par la coordination. Lève les deux conditions de livraison de la 200. Quatre points demandés à la relecture, tous traités : rien ne revient dans le dossier d'un projet effacé, le carnet part avec lui, 500 documents (première liste : 5,9 s puis 2,8 s, plus long arrêt : 5,9 s puis 0,2 s), chaque enregistrement mené deux fois écrit les mêmes fichiers. Restent directs, pour la troisième demande : importer un fichier choisi sur un serveur coupé, changer le dossier des documents, exporter. À contrôler sur le vrai partage : que la date de création d'un dossier y reste stable. Ni Windows ni vrai serveur essayés | D-499 |
| n° 208 | RCI-04, RCI-06, RCI-10, RCI-11, FSE-05 : longues listes par tranches de 200, lectures communes et relues seulement quand une écriture les concerne, lecture lente dite avec « Réessayer », Kanban et éditeur de méthodes découpés ; « moi » suivi dans les jours de travail et le choix d'une personne (`qualite-code-2`, quatrième demande) | Fusionnée le 23/12 par la demande 209 (87c7421a5), huit parties de parcours sur huit, code relu par la coordination (lectures communes ligne à ligne, Kanban découpé comparé à l'original), relu avant par deux relecteurs. Avec 3 000 éléments : ouverture du Kanban 2,0 s puis 0,5 s, de la Liste 1,1 s puis 0,4 s. Le Planning n'est pas découpé (composant externe). Non essayé : Windows, un vrai espace rempli depuis longtemps | aucune (complète D-426) |
| n° 210 | Reprendre un projet depuis son dossier, sur un ordinateur neuf, un second poste ou chez un collègue (`reprise-projet`, demande A) | Fusionnée le 23/12 par la demande 215 (86b98e7e1), code relu en entier par la coordination, trois corrections demandées et faites ; quatre relectures indépendantes avant. Deux choix du propriétaire du 23/12. La clé du projet ne change pas encore (demande B). Windows et vrai serveur non essayés | D-502 |
| n° 211 | FDP-12, fin : une extension qui demande à la fois la lecture des données et le réseau ne lit qu'un seul projet à la fois ; accord nouveau pour un autre projet, accords trop larges sans effet et dits à l'écran (`restes-securite`) | Fusionnée le 23/12 par la demande 215 (86b98e7e1), code relu en entier par la coordination, relu avant par un second relecteur ; 11 contrôles GitHub verts sur 11. Choix du propriétaire du 23/12. La règle limite ce qui est lu, pas ce qui part. Essayée avec un remplaçant du programme isolé ; sous Windows, les extensions à code restent désactivées | D-504 |
| n° 212 | STU-08, suite : champs du procès-verbal de mise en production et du dossier d'exploitation dans la Méthode vierge et les dix méthodes prêtes à l'emploi ; la page Méthodes ajoute la version la plus récente (`documents-types`) | Fusionnée le 23/12 par la demande 215 (86b98e7e1), code relu en entier par la coordination (égalité stricte du reste de chaque méthode prouvée par essai). Choix du propriétaire du 23/12. Vrais Word, Excel et PowerPoint non essayés | D-503 |
| n° 213 | Magasin chiffré de l'Espace de travail : format, clé, table « à qui sert chaque contenu », originaux des pièces jointes chiffrés, effacement et sauvegarde à travers lui (`magasin-chiffre`, demande 1, première moitié) | Fusionnée le 23/12 par la demande 215 (86b98e7e1), format et code relus en entier par la coordination, relus avant par un second relecteur. Les originaux déjà là restent en clair jusqu'à la demande 2 ; sans mot de passe, la clé se lit dans la base. Windows non essayé | D-500 |
| n° 214 | La clé de secours imprimée ouvre aussi les sauvegardes, même sur un ordinateur neuf (`sauvegarde-ensemble`, demande B, chantier fini) | Fusionnée le 23/12 par la demande 216 (73502c026), code relu en entier par la coordination, dernières corrections comprises ; deux relectures indépendantes avant. Réponse du propriétaire du 23/12. Windows, vraie imprimante et lecteur d'écran non essayés | D-501 |
| n° 217 | Mot de passe d'un projet, pour le partager par son dossier, et « Changer la clé du projet » (`reprise-projet`, demande B, chantier fini) | Fusionnée le 23/12 par la demande 219 (527975d56), code relu en entier par la coordination, derniers ajustements compris ; deux relectures indépendantes avant. Textes accordés à la D-501 : la feuille de secours ouvre aussi une ancienne sauvegarde. Windows et vrai serveur non essayés | D-505 |
| n° 218 | Renouveler la clé des projets : une ancienne sauvegarde n'ouvre plus les copies à venir ; dossiers mis à jour un par un, projets qui perdent leur mot de passe nommés avant et après (`cle-des-projets`, chantier fini) | Fusionnée le 23/12 par la demande 228 (45091a860), code relu en entier par la coordination (troisième lecture), quatre retouches demandées et faites, dont deux courses étroites fermées ; deux relectures indépendantes avant. Limites écrites : les copies déjà faites et les documents en clair restent lisibles pour la personne écartée. Windows et vrai serveur non essayés | D-506 |
| n° 220 | Suite de SAP-06 : sections OneNote (Windows) et conversion XLSB dans une page en bac à sable, comme les PDF ; aucune reprise hors de cette page dans l'application installée ; la page cachée ne retient plus la fermeture (`lecture-isolee`) | Fusionnée le 23/12 par la demande 225 (7d17c30c5), code relu en entier par la coordination, corrections d'après relecture comprises ; une relecture indépendante avant. Jamais essayé sous Windows, seul système où la lecture OneNote isolée sert : à couvrir par la recette finale | D-507 |
| n° 222 | RCI-03, fin : une lecture en échec se voit toujours, avec « Réessayer » ; une liste non lue n'est plus dite vide, une valeur non lue n'est plus enregistrée comme vide (`lectures-en-echec`, chantier fini) | Fusionnée le 23/12 par la demande 226 (6ad46fbbc), code relu en entier par la coordination (deux commentaires replacés au-dessus de leur fonction), relu avant par un second relecteur. Parcours complets (51240733200) : sept parties sur huit vertes ; la huitième, un démarrage de plus de 10 s, verte quatre fois en local | D-508 |
| n° 223 | Dossiers partagés, troisième et dernière demande (`partage-coupe`, chantier fini) : fichier choisi, export et changement du dossier des documents passent par le programme à part ; un contrôle automatique refuse tout accès direct ; essais refusés sous Windows corrigés | Fusionnée le 23/12 par la demande 225 (7d17c30c5), code relu en entier par la coordination ; trois relectures indépendantes avant (14 points, tous corrigés). Le nouveau contrôle, joué avec la 220, a demandé une exception pour le texte du programme XLSB, qui ne lit que son dossier provisoire. Second essai sur un vrai partage bon sous Windows (51243724638) ; partie « tests » sous Windows lancée (51243727783) | D-490, D-496, D-499, aucune nouvelle |
| n° 224 | Magasin chiffré, demande 1, seconde moitié : versions, modèles et fichiers d'origine des documents gardés chiffrés dans l'Espace de travail ; fichiers mis de côté cités, donc sauvegardés (`magasin-chiffre`) | Fusionnée le 23/12 par la demande 226 (6ad46fbbc), code relu en entier par la coordination, raccord avec la 223 et ses corrections compris ; deux relectures indépendantes avant. Un dossier commun des documents garde ses versions lisibles : elles lui sont prêtées en clair, dans le dossier privé du poste, le temps de la copie. Limite écrite : la clé du magasin ne change jamais. Restent les demandes 2 (fichiers déjà là), 3 (dossier du projet) et 4 (son et imports). Windows non essayé | D-500, suite |
| n° 227 | Une sauvegarde vers un dossier partagé ne fige plus l'application : archive finie et relue sur le poste, puis posée par le programme à part ; contrôle, restauration et rotation par le même chemin (`sauvegarde-partage`, chantier fini) | Fusionnée le 23/12 par la demande 228 (45091a860), conception et code relus en entier par la coordination ; une relecture indépendante avant (un point bloquant, huit à corriger, tous corrigés). Essai sur un vrai partage, Windows et Linux (51265093978) : neuf parties vertes sur neuf. Raccord avec la 229 : le dossier de travail du poste porte le numéro du processus, comme les autres. Durées à 2 Go non mesurées sous Windows | D-509 |
| n° 229 | Magasin chiffré, demande 2 : les originaux, anciennes versions et modèles d'avant sont chiffrés tout seuls après l'ouverture ; « Fichiers gardés sans usage » à la page Sauvegarde ; empreintes simples retirées des réglages du poste ; dossiers temporaires retirés après un arrêt brutal (`magasin-chiffre`) | Fusionnée le 23/12 par la demande 228 (45091a860), code relu en entier par la coordination, corrections d'après relecture comprises ; deux relectures indépendantes avant. Le fichier en clair ne part qu'une fois la copie chiffrée relue et vidée sur le disque. Vu au passage : la fenêtre « Espace restauré » demandait un mot de passe sans champ (corrigé à l'intégration) ; `sauvegarde-ensemble.spec.ts:49` rouge une fois : la fenêtre proposée dépend de la copie du projet, déposée ou non au moment de la sauvegarde ; l'essai l'attend maintenant et suit ce chemin, le plus courant ; un projet effacé pendant l'absence de son dossier peut y laisser un document, demandé à la demande 3. Windows, vrai serveur et coupure de courant non essayés | D-500 |
| n° 230 | Magasin chiffré, demande 3 : les versions enregistrées des documents sont aussi dans le dossier du projet, chiffrées, une par fichier (`.project-os/versions/`) ; un autre ordinateur qui reprend le projet les retrouve ; un document effacé pour de bon en emporte ses fichiers (`magasin-chiffre`) | Fusionnée le 23/12, directement (1e50791fd), code relu en entier par la coordination, trois relectures indépendantes avant ; contrôles et huit parties des parcours verts. Règle vérifiée : une version encore citée ne quitte jamais le dossier avant que son contenu soit relu ici. Corrigé avec elle : un projet effacé pendant l'absence de son dossier n'y laisse plus de document ; « Erreur interne inattendue » au premier geste après l'ouverture sur un projet qui a son dossier (défaut de `main`). Windows : passage ciblé sur le contenu de la demande 232 ; vrai serveur et milliers de versions non mesurés | D-500 |
| n° 231 | Magasin chiffré, demande 4 et dernière : le son des réunions est chiffré dès l'enregistrement, morceau par morceau ; les fichiers importés aussi ; ceux d'avant après l'ouverture (`magasin-chiffre`, chantier fini) | Fusionnée le 23/12 par la demande 232 (73b8a2525), code relu en entier par la coordination, les corrections d'après relecture comprises ; une relecture indépendante avant. Vérifié : un son supprimé ne retient plus son contenu (`RELEASED_BY`), un accord retiré pendant le rangement n'en laisse rien, un numéro de morceau ne sert qu'une fois. Corrigé à l'intégration : les essais de reprise d'une base LibreOffice (passerelle ODB, rouge sur GitHub) et Access, ignorés sans leur composant, cherchaient encore le fichier importé en clair ; une capture gardée dans une version d'avant aurait montré la note de son interruption comme une perte de son. Restent en clair un enregistrement interrompu d'avant, tant qu'il n'est ni gardé ni supprimé, et un très ancien import sans empreinte. Windows, vraie coupure, vrai moteur de transcription et très gros son non essayés | D-500 |
| n° 221 | Mots finaux : « Espace de travail » en entier, « volets » pour les huit parties du menu d'un projet, « archive du projet (à lire) » pour l'export ; guide, RGPD et exploitation, avec « Où sont mes données ? » (`mots-finaux`, seconde demande de `mots-messages`, chantier fini) | Fusionnée le 23/12 par la demande 233 (ff6afb889), en dernier, code relu en entier par la coordination, relectures indépendantes avant. Passage complet des parcours : six parties vertes sur huit, deux refus dus aux essais, qui cherchaient l'ancien nom du menu (`bao-16-imprimer`) et la version 1.14.0 de la Méthode simple (`ux-gains-rapides`) ; corrigés à l'intégration et rejoués. Main repris après chaque lot, jusqu'à la 232. Un essai refuse les anciens mots dans l'application et la partie locale. Reste : les 108 captures du guide, liste dans la demande, après le chantier d'apparence | D-510 |
| n° 235 | L'aperçu d'un courriel, d'une invitation ou d'un dépôt dans Microsoft 365 reste valable dix minutes, pour un seul envoi ; avant, il était refusé dès que l'horloge changeait de minute (`accord-envoi`, chantier fini) | Assemblée le 23/12, code relu en entier par la coordination, surtout le risque de double envoi : deux clics, deux fenêtres, réponse perdue, horloge reculée, redémarrage. Une relecture indépendante avant (six remarques, toutes traitées). Vrai compte Microsoft 365 et Windows non essayés. Une invitation dont l'aperçu est plus ancien que la dernière partie pour la même réunion est refusée | D-511 |
| n° 252 | Captures du guide avec la nouvelle apparence (demandes 238 à 246, D-513 à D-520), relues une par une ; le guide décrit la barre de gauche telle qu'elle est | Fusionnée le 24/12 (faf3d30fb), 11 contrôles GitHub verts sur 11. Relire les 108 images a montré cinq petits défauts, corrigés avec elles : page Sauvegarde qui disait « Aucune sauvegarde » après une sauvegarde faite à la main, ou « active » une programmation arrêtée ; coin de page noir sans carte graphique ; mention affichée barrée ; date de la frise cachée. Une relecture indépendante (quatre remarques, trois corrigées). Neuf écrans du guide restent sans image (`docs/guide/CAPTURES_A_RELIRE.md`) | aucune |
| recette Windows 51143965909 | Quatre parcours refusés sur 946, version f7542c638 | Réglés le 22/12 à l'intégration : texte tapé juste après l'enregistrement d'un compte rendu perdu (vrai défaut, reproduit avec Ctrl+S) ; essai qui lisait un fichier tenu par l'application. Les deux autres (Échap dès l'ouverture d'une fenêtre, focus de « Déplacer toutes les cartes ») sont verts 12 fois sur 12 ici depuis la demande 188 ; à confirmer par le prochain passage | aucune |
| recette Windows 51178865552 | Un parcours refusé sur 955, version ea19abe23 (contenu de la 201 avant ses deux dernières corrections) | Installateur construit et installé, transcription réelle réussie, 954 parcours verts, puis 15 sur 15 avec LibreOffice, désinstallation sans reste. Le refusé est le volet « Formulaire » du Studio, trop haut, déjà corrigé dans la 201. Les quatre refusés du passage précédent sont verts. Les essais de droits Windows sont dans l'autre partie de la recette, non lancée ici | aucune |
| recette Windows 51222127954 | Essais unitaires et droits seuls, première fois depuis l'audit, version 87c7421a5 (demande 209) : 91 refusés, 25 235 verts | Un vrai défaut, réglé le 23/12 à l'intégration : dès qu'un projet avait son dossier, un fichier sain sur quatre environ était dit illisible sous Windows (arrondi d'une date, reproduit sous Linux, essai `partage-coupe-dates`). Environ 70 refus viennent de l'aide « serveur muet » des essais, qui ne reconnaissait pas un chemin de Windows : corrigée. Les autres tiennent à des essais écrits pour Linux (barres obliques, délais, marque « venu d'Internet », profondeur de pile) : à reprendre par `partage-coupe`, puis à rejouer une fois sur le contenu final | – |
| recette Windows 51243727783 | Essais unitaires et droits, version 3a74cb990 (contenu de la 225) : 18 refusés, 25 677 verts, au lieu de 91 au passage précédent | Un vrai défaut, cause de quatre refus, réglé le 23/12 à l'intégration : sous Windows, le dossier créé pour un document qui n'est finalement pas gardé restait, vide (préfixe « \\\\?\\ » rendu par `mkdir`, essai `partage-dossier-cree`). Les quatorze autres tiennent à l'essai : nom court du dossier de la machine (10), attribut que Windows ne change pas, dossier renommé pendant qu'un fichier est ouvert, geste lu avant sa fin, machine plus lente. Tous corrigés, puis rejoués seuls (passage 51256212369, `vitest_files`, permis depuis au lancement manuel) : 360 verts, le vrai défaut n'y est plus ; deux refus tenaient encore à l'essai, corrigés. À rejouer une fois avec tout le contenu final | – |
| partage 51243724638 | Second essai sur un vrai partage, version 3a74cb990 (demande 225) | Windows : l'application entière répond en 5 ms au plus pendant une coupure, et tout ce qu'elle dit est juste. Linux : la sauvegarde vers le partage échoue, défaut connu depuis le premier essai, confié à `sauvegarde-partage`. Détail : `docs/conception/DOSSIER_RESEAU_ESSAIS.md` | D-490 |
| Windows, essais ciblés 51271110280 | Essais de la 218, de la 227 et de la 229 sous Windows, version cbb62457a (demande 228) : 504 verts, 4 ignorés, 1 refusé | Le refus tenait à l'essai (`partage-coupe-sauvegarde`) : il cherchait un chemin de Windows dans un texte où ses barres obliques sont doublées. Corrigé, rejoué avant la fusion. Même passage sur la version d'avant (51265892859) : deux refus, eux aussi dus aux essais, corrigés |
| Windows, essais ciblés 51308009870 | Essais de la 231 et de la 232 sous Windows, version 763bd8833 : 779 verts, 10 ignorés, aucun refus | Son des réunions et fichiers importés chiffrés, imports Access et gestion des modèles compris |
| recette Windows 51293589378 | Application installée, version 45091a860 (demande 228) : 969 parcours verts, 79 ignorés, 1 refusé, puis 15 sur 15 avec LibreOffice | Un vrai défaut, réglé à l'intégration : dans « Sauvegarde programmée », ce qui était tapé avant la fin de la lecture du réglage était remplacé par le réglage enregistré, et « Enregistrer » gardait l'ancienne valeur. La lecture peut durer 0,8 s quand le dossier de sauvegarde ne répond pas. Refus rejoué sous Linux avec une lecture ralentie, vert avec la correction : le formulaire attend le réglage. Même tour : le parcours `sav4-bandeau` demandait une sauvegarde d'essai plus longue que ses vérifications (300 Mo passaient en 2,6 s sur un poste rapide), elle pèse maintenant 1 Go |
| recette Windows 51325032507 | Application installée, version 2ad80b848 (`main` ff6afb889, à des essais près) : 969 parcours verts, 79 ignorés, 2 refusés, puis 15 sur 15 avec LibreOffice ; installation et désinstallation bonnes | Deux petits défauts, reproduits sous Linux et réglés à l'intégration. (1) Le même parcours de la sauvegarde programmée qu'au passage précédent : la première correction ne suffisait pas. Les champs s'ouvraient un instant avant de reprendre le réglage enregistré, et une saisie faite à cet instant était effacée (une fois sur vingt sur une machine ralentie) ; ils se remplissent maintenant avant de s'ouvrir, et le parcours tape à l'instant exact de l'ouverture (6 rouges sur 6 avant, 6 verts sur 6 après, puis 40 sur 40 en ralenti). (2) `mandat-rd-0e` : l'écran d'un enregistrement se vidait avant que le son soit gardé, puis montrait un instant « restée ouverte » ; il dit maintenant « Le son est en train d'être gardé… » jusqu'au bout, et si la toute fin n'a pas pu être écrite |
| recette Windows 51325063379 | Essais unitaires et droits, même version : 8 refusés, 25 891 verts, au lieu de 18 au passage précédent | Aucun défaut du produit : essais écrits pour Linux ou pas remis à jour. Barres obliques de la garde des lectures (3) ; changement du dossier des documents, joué sous Windows seulement, qui cherchait encore les versions en clair (4, reproduits ici avec des liens à la place des jonctions ; vérifié aussi que rien n'est lu à travers un lien avec les versions chiffrées) ; espace livré en 0.9.0, dont les fichiers passaient en chiffré pendant l'essai (1). Deux minimums d'essais de droits baissés : leurs trois essais portaient sur le dossier d'un lot d'import, retiré par la 231. À rejouer avec la recette d'après le chantier d'apparence |
| recette Windows 51476481597 | Application installée avec la nouvelle apparence, version 81a9a2782 (`main`, avant la 252) : 971 parcours verts, 80 ignorés, aucun refus, puis 15 sur 15 avec LibreOffice ; installation et désinstallation bonnes | Premier passage sans aucun refus. Les deux refus du passage précédent sont verts. Un parcours ignoré de plus : `accord-envoi`, qui avance l'horloge de l'application, ce que la version installée ne permet pas | aucune |
| recette Windows 51476500237 | Essais unitaires et droits, même version : 3 refusés, 25 989 verts, au lieu de 8 au passage précédent | Aucun défaut du produit, une seule cause : un travail de fond de l'application, prévu quelques secondes après l'ouverture, tombait au milieu d'un essai ralenti. Chiffrement des anciens fichiers pendant un changement du dossier des documents (2), copie déposée dans le dossier d'un projet pendant son retour (1). Les trois sont rejoués ici en avançant ce travail. Dans l'application, l'appel de l'écran retient le chiffrement jusqu'à sa fin : un essai le garde (rouge 3 fois sur 3 sans cette protection). Le retour d'un projet reste juste, et ne laisse rien, sous une copie de fond permanente. L'outil commun des essais (`tests/helpers/backend.ts`) ne laisse plus partir ce travail de lui-même | aucune |
| Relevé à l'intégration, réglé | Accord d'un envoi (courriel, invitation, dépôt dans Microsoft 365) : il vaut pour la minute d'horloge de son aperçu | Trouvé le 23/12 par un essai rouge de la 233, dont la minute a changé entre l'aperçu et l'envoi (`conn-m365-suite`). Dans l'application, un aperçu demandé à 10 h 00 min 55 s est refusé cinq secondes plus tard, alors que le message parle d'« un aperçu de plus d'une minute ». Rien ne part à tort : il faut redemander l'aperçu. Réglé par la demande 235 (`accord-envoi`, D-511) : l'aperçu vaut dix minutes. L'aide `minute.ts`, qui faisait partir douze fichiers d'essais du début d'une minute, est retirée |
| fabrication 51236488345 | Premier passage du flux « Fabrication de l'installateur » (OPS-N04), version 73502c026 (demande 216) | Réussi en une fois : composant OneNote préparé sous Ubuntu, contrôlé sous Windows, puis les deux installateurs, léger et complet, et leur attestation de provenance. Fichiers d'essai non signés, gardés 7 jours, jamais remis. Ils ne sont pas installés par ce flux : la recette Windows finale le fera |

Vague 2, réglages d'assemblage faits par la coordination : guide de la sauvegarde (12 caractères de la n° 150 et
« garder les 10 dernières » de la n° 154 réunis, sans trace de conception, D-466) ; `BackupPage.tsx` (contrôle du mot de
passe de la n° 150 et attente de la lecture du réglage de la n° 154) ; `STATION_ONLY_TABLES` (deux tables gardées) ;
essai de la sauvegarde en retard de la n° 154 mis au mot de passe exigé d'un nouvel espace (n° 150) ; fausse alerte
gitleaks de la n° 150 (mot de passe d'essai) inscrite par son empreinte dans `.gitleaksignore`.

Lots suivants, seconde intégration, réglages d'assemblage faits par la coordination : `STATION_ONLY_TABLES` (tables des n° 173 et 176
réunies) ; la table des saisies mises à l'abri (n° 176) ajoutée aux mots et aux données propres au poste de « Tout ce qui la
concerne » (n° 173) ; `main.ts` (raccords des n° 174 et 176) ; écran du mot de passe (« Détails » de la n° 169, message de
verrouillage de la n° 176) ; phrase de la page Documents (n° 169 et 175).

Numéros de décision : D-463 est pris (repli sur LibreOffice, demande 143) ; l'audit du 21/12 commence à D-464.

Vague 3 : le parcours `ux-gains-rapides` attendait encore la Méthode simple 1.13.0 (montée en 1.14.0 par la n° 158) ;
corrigé dans la demande 164. Avant la n° 152, les parcours d'écran ne tournaient pas sur GitHub : deux autres parcours
cassés par la n° 151 (`f1-premier-ecran`, bas de « Créer l'espace » à 777 px pour 768 ; `res-pers-personnes`,
« Moi (nom) » en tête de liste, voulu par NOV-10) ont été réparés par le chantier Essais et fabrication (n° 152).
Une exception de vulnérabilité devenue inutile (GHSA-c6wh-w8c3-cv3g, `glob`) rendait « contrôles et tests unitaires »
rouge sur `main` ; la n° 160 (et la n° 152) retirent sa ligne.

## Suivi de la coordination

Demandes en brouillon rendues (relecture de la coordination et intégration à faire) :

| Code | Demande | Remarques de la coordination |
|---|---|---|
| `chiffrement` | n° 150 | Questions tranchées (voir plus bas) : copie autonome gardée, fichier d'échange laissé en clair, rien à coder de plus. Touche aussi la page Sauvegarde et le bandeau de rappel (zones distinctes de la n° 154). |
| `essais-fabrication` | n° 152 | 16 vérifications sur 16 vertes au dernier passage ; Electron 44.13.3. Décisions tranchées (voir plus bas) ; à compléter par le chantier : lot de parcours « de fumée », procédure de remise par GitHub, composant de mesure de la couverture. |
| `qualite-code-1` | n° 151 | — |
| `fichiers-recus` | n° 153 | Nouvelle table propre au poste `documents.0007_marque_origine_modeles` (créée vide). ATQ-03 point 1 tranché : refus à l'ajout des types qui lancent un programme, à coder ; complément de D-377. |
| `installation` | n° 154 | Complète, vérifiée sur GitHub (7736cec ; un premier envoi était parti d'une ancienne tête, corrigé sans réécriture) : « garder les 10 dernières » proposé pour un nouveau réglage, règle dite à l'écran ; pas de réglages imposés par la DSI. À reporter : le nouveau défaut change D-30, REV-DE-1 et la copie proposée par D-371 pour les nouveaux réglages. FSE-07 déjà traité par Premiers pas. |
| `fiabilite` | n° 156 (tranche 1) | Navigation part du commit 06c3205. Tranches 2 et 3 : seconde branche `claude/audit2112-fiabilite-suite` accordée par le propriétaire, demande séparée à intégrer après la n° 156. FDP-15, RCD-19 et arrondi tranchés (voir plus bas). |
| `premiers-pas` | n° 157 | ERG-17 (message en double) et FSE-07 (confirmation du dossier synchronisé) ajoutés à la demande de la coordination. NOV-10 point 4 passé à Navigation. « Votre nom » reste facultatif. |
| `studio-assistant` | n° 158 | Méthode simple 1.14.0 (1.13.0 figée). |
| `durcissement` | n° 155 | SAP-03 point 1 tranché par le propriétaire (refuser un dossier trop large). FDP-04 : le propriétaire a choisi le verrouillage, qui change D-316 ; non codé (touche la garde des saisies, le préchargement et les réglages), plan dans la demande. `scripts/build.mjs` touché aussi par les n° 153 et Essais et fabrication : à assembler avec soin. |
| `donnees-personnelles` | n° 159 | Nouvelle table propre au poste `meetings.0012_unsaved_copies`. Conflit attendu avec la n° 153 sur la même ligne de `backup/export.ts` (`STATION_ONLY_TABLES` : garder les deux tables) et dans `tests/unit/migrations-frozen.test.ts` (garder les deux empreintes). Propositions RGPD (FDP-08 à FDP-10) dans une nouvelle page RGPD du dossier d'exploitation, créée par la demande. Lecture de « tout ce qui est obligatoire » confirmée, avec l'effacement automatique en plus (chantier suivant). |

Nouveaux mots (« Espace de travail », « volets ») et étude en cours signalés le 21/12 aux chantiers encore ouverts,
avec la consigne de ne rien renommer avant le lot dédié. Fiabilité : tranches 2 et 3 poussées après confirmation du
propriétaire dans la conversation du chantier, demande n° 161 (dépend de la n° 156).

Demandes rendues ensuite : Studio éditeur (n° 149, niveau 3 cas b ; 179 parcours verts ; à reprendre pour
« Annuler / Rétablir ») ; Navigation (n° 160, tranche 1 ; surveille ses vérifications GitHub avec l'accord du
propriétaire, sans fusionner ; tranche 2 en attente de la tranche 1 de Fiabilité). Fiabilité attend que le
propriétaire confirme lui-même, dans la conversation du chantier, l'envoi de la seconde branche : le chantier ne pousse
pas une nouvelle branche sur la seule foi d'un message d'une autre session.

Points ajoutés ou déplacés en cours de route par la coordination : ERG-17 (message en double de l'accueil) et FSE-07
(confirmation) → Premiers pas ; NOV-10 point 4 → Navigation ; signal « importée d'un fichier » de la n° 153 à garder
dans la liste des versions de MigrationPanel (NOV-18) → Navigation.

Réponses du propriétaire rapportées par les chantiers (données dans leur conversation, à reporter dans
`docs/DECISIONS.md` à l'intégration) :

- Premiers pas : onglet « État de vérification » retiré ; guide sans trace de conception ; « Votre nom » et « Restaurer
  une sauvegarde… » visibles sur l'accueil (écarts assumés à D-431).
- Durcissement : SAP-03, refuser l'accès au contenu d'un dossier trop large (racine du disque, dossier personnel) ; FDP-04, verrouiller l'espace (changement de D-316, à écrire dans une nouvelle décision).
- Données personnelles : mentions de santé masquées sans bloquer l'envoi ; lieu de traitement des IA affiché seul (pas de case « hors Union européenne », pas de réglage DSI) ; RGPD « tout ce qui est obligatoire » (lecture confirmée ci-dessous).
- Chiffrement : copie de sécurité autonome gardée (D-315 maintenue).
- Navigation : bloc d'outils de réunion replié sauf en Tenue (revient sur D-370) ; « + Action » dans Planning (revient
  en partie sur D-443) ; Portefeuille ouvert sur « Vue d'ensemble » (revient en partie sur D-348) ; page « Choisir un
  projet » gardée. Numéros de décision à attribuer à l'intégration.
- Studio assistant : NOV-05, garder toutes les rubriques de la Méthode simple (D-443 inchangée) ; STU-05, conversion
  au format 2 dans un prochain chantier ; RCD-10 plus tard.

Réponses du propriétaire données dans la conversation de la coordination le 21/12/2026, transmises aux chantiers (à
reporter dans `docs/DECISIONS.md` à l'intégration) :

- Orientation : l'outil sert d'abord à son seul propriétaire ; plus tard, plusieurs chefs de projet avec un portefeuille
  commun. Le propriétaire veut redéfinir avec la coordination les notions d'espace, de projet, etc. avant toute suite
  qui en dépend. En attendant, les chantiers finissent leur travail en cours, sans nouveau chantier sur ces notions.
- Chiffrement : fichier d'échange d'un projet (FDP-01) laissé en clair pour l'instant ; clé de secours (FDP-11) et
  chiffrement du magasin de fichiers (FDP-03, RCD-13, FSE-10) en suspens, liés à la redéfinition des notions.
- Fichiers reçus : refus à l'ajout sur une carte des types .chm, .iso, .img, .vhd, .vhdx, .xll, .rdp, .msix, .appx
  (complète D-377 ; aucune fonction de l'application ne s'en sert).
- Fiabilité : seconde branche accordée ; FDP-15, retirer le nom de l'ordinateur du fichier de verrou et montrer plutôt
  le nom du compte (modifie A-6, sous réserve de la reprise sur le même poste, D-379) ; RCD-19, code du projet devant la
  référence dans les vues qui mélangent les projets ; montants du budget arrondis ligne par ligne avant addition.
- Essais et fabrication : P1, lot court de parcours vérifié à chaque demande (recette Windows non rendue obligatoire) ;
  P2, remise fabriquée par GitHub avec attestation d'origine, `npm run dist:win` en secours ; P4, pas de contrôle
  programmé (D-365 inchangée), alertes Dependabot à activer par le propriétaire ; ajout de `@vitest/coverage-v8`
  autorisé dans la n° 152 (décision de la coordination, EFC-14).
- Durcissement : SAP-11 (interface servie par `app://`) en chantier à part, après l'intégration de cet audit.
- Installation : nouveau réglage de sauvegarde programmée proposé à « garder les 10 dernières » (réglages existants
  inchangés) ; pas de réglages imposés par la DSI.
- Premiers pas : « Votre nom » reste facultatif.
- Studio éditeur : boutons « Annuler / Rétablir » (comme Word et Excel) au lieu de « Défaire / Refaire », choisi en
  sachant que « Annuler » ferme aussi une fenêtre sans rien faire.
- Redéfinition (même jour) : chaque projet doit pouvoir avoir son propre dossier, pas forcément au même endroit pour
  chaque projet ; l'espace de travail, un seul dossier de préférence ailleurs que les projets, contient ce dont
  l'application a besoin (méthodes…). Mots : « Espace de travail », toujours en entier ; « volets » pour les huit
  parties du menu d'un projet (remplace « espaces » de D-443). Une étude sans code est lancée (consigne
  [`etude-espace-projets`](consignes/etude-espace-projets.md)) avant toute décision de construction.
- Données personnelles : trames livrées à faire relire par le délégué à la protection des données ; chantier suivant
  avec FDP-08 option A, FDP-09 option A et l'effacement automatique à la fin de la durée de conservation (FDP-09
  option B) ; pseudonymisation de l'historique écartée.

Lots nouveaux à confier plus tard : contenu des pages de rubriques à rendre dynamique (suite de NOV-05 : pas de long
texte quand il n'y a aucune donnée) → Mots et messages ou Navigation ; conversion des méthodes au format 2 (STU-05) ;
NOV-01 point 5 (marqueur du noyau) ; lecture des OneNote, XLSB et de la transcription dans un cadre fermé (fait, voir
« Suite de SAP-06 » ci-dessous) ; outils RGPD (FDP-08 option A, FDP-09 options A et B : rappel et effacement automatique) ; code du projet devant la
référence dans les écrans (RCD-19), après les demandes de Fiabilité et de Navigation ; interface servie par `app://`
(SAP-11) ; étude « Espace de travail et dossiers de projet » (lancée, avant FDP-11 et FDP-03) ; nouveaux mots « Espace de
travail » et « volets » à l'écran et dans l'aide (Mots et messages, après Navigation) ; verrouillage de l'espace (FDP-04), après la tranche 2 de Fiabilité, qui pose la garde commune des saisies.

Suite de SAP-06 (23/12/2026) : les sections OneNote sous Windows et la conversion XLSB tournent dans des fenêtres cachées en bac
à sable, comme les PDF (`src/main/sealed-page.ts`) ; sous Linux, OneNote reste confiné par Bubblewrap. La transcription locale
n'est pas déplacée : le son reçu (MP3, M4A…) est décodé par la fenêtre de l'application, déjà en bac à sable
(`decodeAudio.ts`) ; le moteur ne reçoit qu'un son brut 16 bits produit par elle, contrôlé avant d'être écrit
(`localWavProblem`), avec un modèle vérifié par empreinte. Limite restante, proposée en l'état : ce moteur est un module
natif, qui ne se charge pas dans une page ; son processus garde les droits du compte.
Autre limite : la fenêtre qui décode le son est celle de l'application, qui a accès à l'Espace de travail ouvert ; un décodage dans
une page isolée n'a pas été essayé.

Défauts nouveaux relevés par les chantiers, inscrits dans `docs/STATUS.md` (« Limites connues ») par la vague 5 : Points d'avancement,
« Fermer » le panneau du diaporama puis « Diffuser… » très vite peut afficher « modifié entre-temps » au lieu d'ouvrir la
fenêtre (enregistrement du diaporama lancé deux fois sur la même révision ; relevé par Essais et fabrication, n° 152).
Parcours `extensions-host` : la ligne « requêtes du processus isolé coupées » a manqué deux fois sur GitHub (22/12, passages 51065267624
et 51071809064). Cause établie : l'hôte comptait les requêtes coupées par numéro de processus ; une requête émise avant que le
processus de la fenêtre isolée existe portait le numéro 0 et n'arrivait pas au journal (elle était bien coupée, rien ne sortait).
Corrigé dans la demande 170 : compte tenu par fenêtre ; l'essai émet une requête dès la création de la fenêtre et exige les deux.
Mesure de la couverture des essais : composant ajouté par la n° 152 (accord de la coordination).
