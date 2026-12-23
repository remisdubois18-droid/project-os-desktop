# Vérification des corrections de l'audit du 21/12/2026

Chantier `verification-corrections`, le 22/12/2026. Lecture seule : aucun code du produit n'a été changé.

- **Révision** : tous les résultats sont établis sur `main` à `5b9b6e156` (demande 177 comprise). La demande 179, arrivée pendant le
  contrôle (`c931d5677`), ne change que des essais et de la documentation : le produit est le même.
- **Machine** : Linux, application construite et lancée. Rien n'a été essayé sur un vrai Windows.
- **Qui** : `chiffrement`, `fiabilite` et `fichiers-recus` contrôlés directement ; les neuf autres chantiers par quatre lectures séparées
  (Opus 5.6). Le constat « non réglé » et les défauts V-01 à V-11, V-13 et V-15 ont été refaits ensuite, sauf la partie écran de V-05.

## En bref

120 lignes contrôlées (un constat partagé entre deux chantiers compte deux fois) :

| État | Nombre |
|---|---|
| Réglé | 82 |
| Réglé en partie | 27 |
| Non réglé | 1 (STU-04) |
| Écarté par décision du propriétaire | 8 |
| Confié à un autre chantier | 2 |

Trois défauts sérieux ont été signalés sans attendre ce document : **V-01**, **V-02** et **V-03**. Un essai montre chacun d'eux.

Les 15 constats majeurs :

| Constat | État |
|---|---|
| FDP-02, RCI-01, FSE-01, STU-01, NOV-02, NOV-06 | réglés |
| NOV-01, NOV-03, ERG-01, RCI-02, EFC-01 | réglés en partie |
| RCD-03, FDP-01 (D-467), NOV-05 (D-470) | écartés par décision |
| NOV-04 | hors de la liste à contrôler : confié à `mots-messages`, dont une seconde demande reste à faire |

## Comment lire les tableaux

- « Retrait : 2 rouges » : la correction a été retirée dans une copie de travail, l'essai a été relancé et deux essais ont échoué. C'est la
  preuve que l'essai surveille bien la correction. Tout a été remis en place ensuite. « Mutation » veut dire la même chose.
- « Sonde » : un parcours écrit pour ce contrôle, non gardé dans le dépôt.
- « E2e » : un parcours joué dans l'application assemblée. `studio/` désigne `src/renderer/features/studio/`.
- Sans mention de retrait, l'essai est vert mais rien ne prouve ici qu'il échouerait sans la correction.
- « Reste prévu » : annoncé par le chantier. « Non prévu » : trouvé pendant ce contrôle.

## Constats contrôlés

### `chiffrement`

| Constat | État | Preuve | Reste à faire |
|---|---|---|---|
| FDP-02 (majeur) | réglé | 12 caractères au moins et mots courants refusés pour la copie, l’export, la programmation (`contracts/api/backup.ts:35`). `audit2112-chiffrement` vert. Retrait de la règle : 4 rouges ; mots courants acceptés : 2 ; contrat sans règle : 2. Une copie faite avec 8 caractères se restaure toujours. | Une programmation réglée avant, avec un mot de passe court, continue sans invite à le changer. |
| RCD-03 (majeur) | écarté par décision (D-467) | La copie de sécurité reste autonome, choix du propriétaire. | Rien. |
| ERG-17 | réglé | Même règle partout, bouton grisé expliqué. Mêmes essais et retraits que FDP-02 ; e2e `vault` et `w3-4-c-coffre-programmee` verts. | Rien. |
| SAP-05 | réglé | `contracts/api/vault.ts:47`. Règle retirée : 2 rouges. Un coffre à 8 caractères s’ouvre, se dit faible et change de mot de passe sans perdre ses secrets. | Rien. |
| SAP-07 | réglé | `modules/core/handlers.ts:48` : création sans mot de passe refusée dans l’application de bureau. Retrait : 1 rouge. | Rien. |
| EFC-12 | réglé | `main/updates/verify.ts:50` : clé de publication périmée refusée. Retrait : 1 rouge (`d338-mise-a-jour`). | Créer les vraies clés : geste du propriétaire. |
| FDP-01 (majeur) | écarté par décision (D-467) | Fichier d’échange d’un projet laissé en clair « pour l’instant ». | À reprendre avec la définition de l’espace de travail. |
| FDP-03 | écarté par décision (D-467) | En suspens jusqu’à la définition de l’espace et des projets. | Idem. |
| RCD-13 | écarté par décision (D-467) | Idem. | Idem. |
| FSE-10 | écarté par décision (D-467) | Idem. | Idem. |
| FDP-11 | écarté par décision (D-467) | Clé de secours en suspens. | Idem. |
| NOV-03 (majeur) | réglé en partie | Règle des 12 caractères et boutons grisés expliqués : faits (voir FDP-02, ERG-17). | Quel mot de passe demander pour la copie : décision ouverte du propriétaire. |

### `fiabilite`

| Constat | État | Preuve | Reste à faire |
|---|---|---|---|
| RCI-01 (majeur) | réglé | `item-merge.ts:26`, `ItemEditor.tsx:433`. Essai unitaire et e2e verts. Conflit jamais vu : 5 rouges ; confirmation retirée puis application reconstruite : e2e rouge. | La fiche change avec la demande 178 (D-478) : à revoir à son intégration. |
| RCI-03 | réglé en partie | Tableau de bord, fiche, clôture et risque disent l’échec avec « Réessayer ». E2e vert, rouge si l’encart est retiré. | Prévu : environ 220 autres lectures n’ont pas ce bandeau. |
| FSE-01 (majeur) | réglé | `manager.ts:436` et `:832`. Mot de passe demandé avant de toucher au verrou ; verrou remis si l’ouverture échoue. Remise retirée : 1 rouge ; les deux protections retirées : 2 rouges ; e2e vert. | Voir V-02 et V-09. Trou d’essai : V-22. |
| RCD-02 | réglé en partie | `session.ts:324`. Écriture refusée après une reprise ; retrait : 1 rouge. Renommage et mise à l’abri refusés aussi (sonde). | **Non prévu** : le changement de mot de passe échappe au contrôle (V-02). |
| RCI-05 | réglé | Garde posée par `useFormDraft` et sur la feuille de temps. E2e vert ; rouge avec l’une ou l’autre garde retirée. | Rien. |
| RCD-07 | réglé | `util/files.ts:29`. Sans nouvel essai : 3 rouges. | Antivirus réel sous Windows non essayé. |
| FSE-09 | réglé | `app/settings.ts:180`. Copie de secours ignorée : 2 rouges, et e2e rouge. | Rien. |
| RCD-01 | réglé | `activity-data.ts:86` : « moi » vient de la fiche. Retrait : 1 rouge. Identifiants de personnes : écartés (D-319). | Rien. |
| RCD-04 | réglé | `extensions/service.ts:108`. Retrait : 1 rouge. | Rien. |
| RCD-12 | réglé | `session.ts:154`. Date universelle remise : 1 rouge. | Rien. |
| RCD-16 | réglé | `finance/format.ts:8`, `finance/budget.ts:46`. Chaque retrait : 1 rouge. | Rien. |
| RCD-17 | réglé | `file-checks.ts:236`. Interruption non notée : 1 rouge. | Rien. |
| RCD-18 | réglé | `manager.ts:556`, `:579`. Contrôle précoce et contrôle final retirés ensemble : 1 rouge ; le précoce seul suffit à refuser. | Trou d’essai : V-22. |
| RCD-19 | réglé | `qualified-ref.ts:12`. Retrait : 3 rouges. Employé dans les écrans par `fiches-vues` (D-477). | Rien. |
| FDP-15 (verrou) | réglé | Identifiant de poste tiré au hasard : `fiabilite-fdp15-identifiant-poste` 4/4. | `backup/operation.ts:153` écrit encore le nom de l’ordinateur dans son propre fichier (lu). |

### `fichiers-recus`

| Constat | État | Preuve | Reste à faire |
|---|---|---|---|
| STU-01 (majeur) | réglé | `PackDialogs.tsx:163`, `:321`, `studio/packs.ts:419`. Origine toujours garantie : 8 rouges ; nom court déjà pris admis : 1 ; saisie du nom non exigée : e2e rouge. | Rien. |
| ATQ-01 | réglé | `zip.ts:294`, `pptx-outbound.ts:110`, `:178`. Retraits : 1, 2 et 4 rouges. | Rien. |
| ATQ-02 | réglé | `origin-mark.ts:57`, `:77`. Zone du modèle ignorée : 3 rouges ; les deux transmissions retirées : 4. | Vraie marque de Windows non essayée ici. |
| ATQ-03 | réglé en partie | `cardfiles/service.ts:181`, `:205`. Types : 1 rouge et e2e rouge sans les deux contrôles ; nom inversé : 1 rouge. Types refusés : D-464. | Prévu : pièces de réunion et import de documents gardent leur règle (D-377) ; un nom à l’affichage inversé y passe encore. |
| ATQ-04 | réglé | `node-process-host.ts:60` : plafond de mémoire. Retrait : 1 rouge. Le réglage `isEvalSupported` n’existe plus dans la version livrée. | Rien. |
| SAP-06 | réglé en partie | `pdf-text-host.ts:91`, `:128`. E2e vert ; rouge sans bac à sable, et rouge si les sorties sont permises. | OneNote (Windows) et export XLSB : suite faite après cette vérification, voir la note du [README](README.md), « Suite de SAP-06 ». |

### `essais-fabrication`

| Constat | État | Preuve | Reste à faire |
|---|---|---|---|
| EFC-01 (majeur) | réglé en partie | `scripts/ci/construction-reproductible.mjs` lancé : 3 constructions identiques (362 fichiers), idem en CI. Mutation de `vite.config.mts` : rouge ; mutation de la date : `efc01-construction-reproductible.test.ts` rouge. `efc01-fabrication-flux.test.ts` vert. | Flux `fabrication-installateur.yml` actif mais 0 passage, donc 0 attestation, 0 étiquette v*. Premier essai prévu avant la première remise (D-474, demande 152). Le `.exe` lui-même n'est pas reproductible (limite écrite). |
| EFC-02 | réglé en partie | `efc02-attentes-fixes.test.ts` 4/4 ; registre des parcours instables et fumée en place (fumée verte sur `main`). « Parcours d'écran » complet vert sur f1a48808f et b9e43d578 (même contenu que `main`). | La recette Windows reste rouge : V-23. Elle n'est pas obligatoire (D-474). |
| EFC-03 | réglé en partie | `merge_group` dans `verifications.yml` et `securite.yml`. API : `main` `protected:false`, aucune règle. | Geste du propriétaire : protéger `main`. |
| EFC-04 | réglé en partie | Lecteur .mpp exigé et exécuté en CI (12/12), plafond des essais ignorés vert. | Jamais exécutés dans le contrôle bloquant : ODB (24), droits Windows (38 + 5), Java livré (4), OneNote natif (9). Prévu (limites de la demande 152). |
| EFC-05 | réglé en partie | Electron 44.13.3, dernière de sa branche. `check-audit.mjs` conforme, une exception datée. `.github/SECURITY.md` présent. | API : alertes Dependabot désactivées, signalement privé désactivé. Gestes du propriétaire. Pas de contrôle périodique (D-365, D-474). |
| EFC-10 | réglé en partie | `tests/e2e/app.ts` : `--no-sandbox` seulement en root ou sur demande explicite. Passages complets verts sur GitHub (non root). | Échantillon sur le paquet Linux absent (limite écrite). `extensions-applied.spec.ts:284` et `print-port.spec.ts:69` gardent `--no-sandbox`. |
| EFC-11 | réglé | `docs/guide/NOUVEAUTES.md` dit que les étiquettes commencent à 0.9.1. Lecture seule. | Étiquettes anciennes non reconstituées. |
| EFC-14 | réglé | `playwright.config.ts:10` (`forbidOnly`), `efc14` vert, couverture sans seuil (D-474) verte en CI. | Rien. |
| EFC-15 | réglé | `efc15-environnements.test.ts` vert ; ubuntu-24.04, Node 24.24.0, CodeQL `security-extended`. | Rien. |
| FSE-08 | réglé | `docs/exploitation/RECETTE_WINDOWS_11.md:39-58`, incidents 4.1 à 4.8. Lecture seule. | Jamais exécutée : aucun résultat noté. Il faut un poste Windows 11. |
| RCD-08 | réglé | `rcd08-espace-livre-090.test.ts:92` et `sm21-mise-a-jour` verts. Une ligne perdue à la mise à jour : rouge. | Limites écrites : fichiers des documents non comparés octet par octet, retour non rejoué avec l'exécutable 0.9.0. « Ajouter l'espace de chaque version remise » n'est écrit que dans l'en-tête de l'essai, pas dans `REMISE_INSTALLATEUR.md`. |

### `premiers-pas`

| Constat | État | Preuve | Reste à faire |
|---|---|---|---|
| NOV-02 (majeur) | réglé | `src/core/ui/how-to.ts` (12 fiches), `src/renderer/features/help/`, `gestures.ts:190`. `audit2112-premiers-pas` vert. Sonde : aide, budget, ajouter une tâche, note de cadrage… donnent un résultat hors projet. Mutation (fiches retirées de la recherche) : 2 essais rouges dans `audit2112-premiers-pas.test.ts`. | Prévu et annoncé : pas de capture dans les fiches, pas de bouton « ? » par page (remplacé par l'ouverture de la fiche liée depuis 4 pages). Une fiche périmée : V-21. |
| NOV-16 | réglé | Même mutation. Sonde : 11 recherches dans un projet mènent toutes au bon écran. | Rien. |
| NOV-09 | réglé | Sonde : 98 mots à l'étape 1 (381 à l'audit), 4 méthodes visibles, 10 repliées, aucun numéro de version. `audit2112-premiers-pas` vert. Pas de mutation. | Rien. |
| ERG-08 | réglé | Sonde : 3 champs à l'étape 2 (17 à l'audit), cadrage replié (`NewProjectWizard.tsx:787`). `audit2112-premiers-pas` vert. Pas de mutation. | Rien. |
| NOV-10 points 1, 2, 4 | réglé | `Welcome.tsx:510`, `PersonInput.tsx:114`, `ItemEditor.tsx:653`. Sonde : « Moi (Claire Martin) ». `audit2112-premiers-pas` et `audit2112-navigation` verts. Pas de mutation. | Nom complet Windows non lu (annoncé) : « jdupont » donne « Jdupont », modifiable. |
| FDP-15, partie « Votre nom » | réglé | `main.ts:442`, `src/core/domain/account-name.ts` ; essai unitaire lancé, vert. Champ visible, facultatif (D-466). Pas de mutation. | Partie verrou : chantier Fiabilité, non regardée. |
| NOV-15 | réglé | `node docs/guide/verifier-guide.mjs --sans-images` lancé : vert (27 pages sans trace de conception, 23 extraits du produit retrouvés). Recherche des motifs cités dans les chapitres : aucun. « Créer mon espace » existe (`Welcome.tsx:495`). | Rien. |
| NOV-23 | réglé | `audit2112-premiers-pas` vert : « Afficher le mot de passe », « Mot de passe oublié ? » après un refus. Pas de mutation. | L'ouverture d'office au 5e refus (`Welcome.tsx:76`, `:726`) est seulement lue. |
| FSE-15 | réglé | Sonde : sauvegarde faite, puis poste neuf : bouton visible sans défiler, « À l'identique » coché d'office, espace rouvert sous son nom « Espace DSI », les 2 projets présents. Mutation de `defaultRestoreAsCopy` : 1 essai rouge. | Le dossier proposé finit par « (restauré) ». Trou d'essai : V-22. |

### `navigation`

| Constat | État | Preuve | Reste à faire |
|---|---|---|---|
| NOV-06 (majeur) | réglé | `BeforeSession.tsx:472`. Sonde : 1 298 px, 1,53 écran (4 576 px à l'audit). Mutation (bloc micro ouvert, application reconstruite) : `audit2112-navigation` rouge ligne 77 ; vert après retour. | Rien. Repli des outils : D-473. |
| ERG-02 | réglé | Même page : 24 boutons et 5 champs (41 et 15 à l'audit). | Rien. |
| NOV-07 | réglé en partie | `src/core/meetings/minutes.ts:274`. Points sans note repris, rubriques vides en grisé, « Valider le compte rendu » : `audit2112-navigation` vert. Mutation (ancien filtre) : 3 essais rouges dans `audit2112-compte-rendu.test.ts`. | Une note peut encore manquer : V-05 (non prévu). Il faut un clic avant d'écrire (prévu, annoncé). |
| NOV-12 | réglé | Sonde : une ligne = 850 px, 1 écran, 6 boutons (2 774 px à l'audit) ; phrase de tête et lien vers l'enveloppe. `audit2112-navigation` et `audit2112-budget-tete` verts. Pas de mutation. | Le lien n'ouvre pas la section Cadrage (annoncé). Voir V-19. |
| NOV-13 | réglé en partie | Sonde : la partie s'ouvre sur « Vue d'ensemble du portefeuille ». La page « Choisir un projet » avec un seul projet est gardée par décision : D-473. | La couleur d'état et la date du dernier point sont seulement dans « Détails par projet », replié, dont le titre ne parle pas de météo (`IndicatorsPanel.tsx:425-454`). Le chantier a jugé le point déjà fait. |
| NOV-18 | réglé | Sonde : « Votre méthode est à jour », 12 versions antérieures repliées ; page de 1 566 px (1 909 à l'audit). `audit2112-navigation` et `audit2112-migration-versions` verts. Pas de mutation. | Voir V-21. |
| ERG-06 | réglé | Sonde : « + Action » en haut du Planning. `audit2112-navigation` vert. Pas de mutation. | Voir V-21. |
| ERG-12 | réglé | Sonde : 5 colonnes, traitement en 3e ; les autres se cochent (D-477). `audit2112-navigation` vert en 1024 × 768. Pas de mutation. | Page de 2,09 écrans avec 3 risques. |
| ERG-11 | réglé | `audit2112-navigation` : 1,00 écran en 1280 × 720 ; sonde : 1 écran en 1440 × 900, compteur dit une fois, prochaine action différente de celle en retard. `audit2112-prochaine-action` vert. Pas de mutation. | Voir V-19. |
| NOV-17 | réglé en partie | Sonde : 17 boutons sur une fiche simple (30 à l'audit). `audit2112-navigation` vert. Pas de mutation. | Les deux façons d'enregistrer restent : prévu, voir ERG-07. |
| ERG-03 | réglé | `ItemEditor.tsx:764`. Responsable et échéance sous le titre, mise en forme seulement pendant la saisie ; création : 4 boutons (13 à l'audit). `audit2112-navigation` vert. Pas de mutation. | « Archiver » reste hors de « Plus d'options ». |
| ERG-07 | confié à un autre chantier : `fiche-enregistrement` | Dans main : le statut s'enregistre aussitôt, les champs avec « Enregistrer », maintenant grisé quand il n'y a rien à garder (sonde et `audit2112-navigation`). | D-478, demande 178 : ouverte, en brouillon, non fusionnée. Non évaluée. |
| NOV-19 | réglé | `ItemEditor.tsx:540-575`. Essai d'intégration écrit pour l'occasion, vert : supprimer ne change que la ligne de l'élément et l'historique, le reste de la base est identique. Sonde : « Annuler », cliqué depuis un autre écran, ramène champs, liens, commentaires, pièce jointe et cases. | Voir V-15 et V-22. |
| ERG-05 | réglé | Doublon de NOV-19 : mêmes preuves. | Idem. |
| NOV-10 point 3 | réglé | `audit2112-navigation` : ordre Titre, Responsable, Échéance. Pas de mutation. | Rien. |

### `studio-editeur`

| Constat | État | Preuve | Reste à faire |
|---|---|---|---|
| ERG-01 (majeur) | réglé en partie | `studio/DraftEditor.tsx:795,837` (bascule simple / avancée), `studio/settings-groups.ts:2`. `studio-editeur-refonte.spec.ts:56` vert ; mutation rouge sur la bascule (la « Frise des étapes » reste affichée), pas sur les hauteurs. Mesures « Méthode par phases » 1.11.0 : vue simple 1,5 écran et 4 champs ; Étapes 2 écrans et 30 champs (avant 17,3 et 397) ; Champs du projet 2,2 et 2 (avant 9,4 et 152) ; Vues 1,2 et 29 (avant 6,8 et 273). | Des fiches restent longues : jusqu'à 5,7 écrans et 92 champs. Reste **non prévu** : l'essai mesure la version 1.0.0 (V-18). |
| STU-11 | réglé | `studio/FieldsEditor.tsx:5` : un champ par ligne, ouvert à la demande. Mesuré : 93 commandes sur la page « Champs du projet » (Méthode simple) contre 262, et vue simple par défaut. | Rien. |
| NOV-14 | réglé | `studio/AdaptList.tsx:2`, `studio/MethodViewer.tsx:296`. `studio-editeur-refonte` vert ; sonde : brouillon de la Méthode simple ouvert sur 1 écran, 6 entrées dans « Ce que vous pouvez adapter ». | Rien. |
| DSA-20 | réglé | `studio/MethodViewer.tsx:340`, `studio/MethodVersions.tsx:2`. `dsa20-lecture-methode` (e2e et unitaire) vert ; mesuré : page de 864 px contre 9 746, un seul bouton principal. | Rien. |
| ERG-10 | réglé | `studio/studio-editeur.css:7`, `DraftEditor.tsx:200`. `studio-editeur-refonte` vert (barre dans la fenêtre après défilement). | Rien. |
| STU-09 et « Annuler / Rétablir » (D-472) | réglé | `DraftEditor.tsx:355,728-732`, `studio/undo-history.ts`. `studio-editeur-gestes.spec.ts:36` vert, mutation rouge. Sonde : 3 séries de 75 modifications au hasard sur tous les onglets, 2 enregistrements au milieu, puis tout annuler (62 à 67 pas) : brouillon **identique** à l'origine ; tout rétablir : identique à l'état final. | Rien. |
| STU-03 | réglé | `studio/FieldsEditor.tsx:90,113`, `studio/RulesEditor.tsx:117`. `studio-editeur-gestes` vert. | Rien. |
| STU-07 | réglé | `studio/StepPanel.tsx:85`, `src/core/studio/simulation.ts:391`. `stu-07-etapes-meme-nom` et `studio-editeur-gestes` verts. | Rien. |
| STU-17 | réglé | `mandat-studio-suites.test.ts` (bloc STU-17) vert. À l'écran : valeur vide et règle qui se vise elle-même signalées sous la règle. | Détail : dans la sonde, la valeur vide n'était pas comptée dans le total « à vérifier ». |
| STU-18 | réglé | `studio/StepPanel.tsx:132`, `studio/StepMeetings.tsx:42`. `studio-editeur-gestes` vert. | Rien. |
| ERG-20 | réglé | `studio/StepPanel.tsx:103`, `studio/StepPoints.tsx:18`. `studio-editeur-gestes` vert. | Rien. |
| RCI-05, côté Studio | réglé | `DraftEditor.tsx:191,197`. `studio-garde-sortie.spec.ts:20` et `sm10-problemes-publication.spec.ts:148,199,223,272` verts, mutation rouge. Sonde : autre rubrique, lien direct de la recherche Ctrl+K, « Changer d'espace », croix, menu « Quitter » : tous retenus ; « Enregistrer » en quittant : le nom est relu après relance. | Rien. |

### `studio-assistant`

| Constat | État | Preuve | Reste à faire |
|---|---|---|---|
| NOV-01 (majeur) | réglé en partie | `src/renderer/features/documents/DocumentsTab.tsx:125,165` (bouton principal « Créer un livrable (note de cadrage…) »). `stu-assistant-parcours.spec.ts:46` vert, mutation rouge ; `nov01-note-cadrage-chemin` et `a2-documents-premier-projet` verts. | Point 5 : le document écrit encore « [Valeur absente : …] » (`src/core/documents/wordml.ts:72`). Reste **prévu** (reporté dans le README du dossier). |
| NOV-05 (majeur) | écarté par décision (D-470, qui garde D-443) | Texte de D-470 lu. Compté : toujours 8 volets et 21 rubriques. | La suite (pages vides sans long texte) n'est confiée à aucun chantier (V-20). |
| STU-08 | réglé | `src/core/methods/builtin/simple-1.14.0.ts:167,174`. `stu08-methode-simple-modeles` vert : procès-verbal 7 rubriques sur 8 (avant 2), dossier d'exploitation 14 sur 16 (avant 4). | « Méthode par phases » restait à 3 sur 8 et 5 sur 16 : complétée depuis (demande 196), comme les onze autres méthodes fournies (demande 212, D-503). |
| STU-02 | réglé en partie | `studio/WizardPages.tsx:365-374`. `stu-assistant-parcours.spec.ts:133` vert, mutation rouge. Sonde : réponses complètes toutes gardées dans le brouillon ; réponses incomplètes : avertissement et « Revenir à mes réponses ». | Le texte « À quels projets s'applique-t-elle ? » se perd sans avertissement (V-12). Reste **non annoncé** hors d'un commentaire du code. |
| STU-16 | réglé | `studio/WizardPages.tsx:232`. `stu-assistant` vert ; à l'écran : 2 modèles utilisables, aucun grisé, une phrase pour les 4 autres. | Rien. |
| STU-06 | réglé en partie | `src/core/studio/gallery.ts:102,146,444`. `stu-galerie-assistant` vert. À l'écran : copie avertie avec un autre nom proposé ; deux cartes de même nom disent leur origine. | Import et « Nouveau projet » non couverts (V-17), alors que la consigne disait « à l'import ». Reste **non prévu**. |
| STU-10 | réglé | `src/core/studio/gallery.ts:326`. `stu-assistant-parcours` et `stu-galerie-assistant` verts. | Rien. |
| STU-13 et ERG-09 | réglé | `src/core/studio/gallery.ts:124`. `stu-galerie-assistant` vert ; à l'écran « Partir de » propose 4 méthodes, les anciennes versions sur demande. | Rien. |
| STU-14 | réglé | `src/renderer/features/documents/TemplatesPage.tsx:379,390`. `stu-assistant-parcours` vert. | Rien. |
| ERG-16 | réglé | `TemplatesPage.tsx:390-396`, `mots-modeles.ts:72-76` : exemples fournis montrés d'office quand l'espace n'a aucun modèle. `stu-assistant-parcours` vert. | Rien. |
| ERG-22 | réglé | `src/core/studio/gallery.ts:48`. `stu-galerie-assistant` vert ; à l'écran « Nouvelle méthode ▾ ». | Rien. |
| STU-04 | **non réglé** | `src/core/domain/migration.ts:58-67`, `src/renderer/features/projects/MigrationPanel.tsx:390`. `stu04-migration-statuts` vert et mutation rouge, mais sur une méthode inventée à deux statuts restants. Cas de l'audit refait dans l'application : « Bloquée » toujours présélectionnée. Seul le libellé du champ (« Priorité ») est corrigé. | V-06. |
| STU-05 | confié à un autre chantier : `methodes-format-2` (D-476), déjà dans `main` | `stu05-conversion-format2`, `stu05-preparer-ecrans`, `stu05-preparer-signature` (e2e) verts : la correction est faite. | Rien. |
| RCD-10 | écarté par décision (D-470, « plus tard ») | Texte de D-470 lu ; aucun code attendu. | À reprendre un jour. |

### `installation`

| Constat | État | Preuve | Reste à faire |
|---|---|---|---|
| RCD-09 | réglé | `src/backend/modules/backup/auto-copies.ts`. `audit2112-copies-securite.test.ts` 7/7, `audit2112-installation.spec.ts` 2/2. Rotation retirée : 2 rouges ; effacement sans preuve de réussite : 3 rouges. Une mise à jour ratée n'efface rien. | Voir V-11 (places prises par les tentatives ratées). |
| FSE-11 | réglé | Même code et mêmes essais que RCD-09. | Rien d'autre. |
| FSE-02 | réglé en partie | `audit2112-sauvegarde-en-retard.test.ts` 4/4, parcours vert. `missed` retiré : 4 rouges ; rattrapage retiré : 2 rouges. Dix copies par défaut : D-468. | Réenregistrer le réglage annule le rattrapage : V-04. **Non prévu.** |
| FSE-06 | réglé | `docs/exploitation/GUIDE_DSI.md` présent, cohérent à la lecture avec `build/installer.nsh`. Installation et retrait silencieux : code 0 dans la recette GitHub. Réglages imposés : écartés (D-468). | Commandes du guide jamais jouées à la main sous Windows (dit dans le guide). |
| FSE-07 | réglé | `shell/Welcome.tsx:70-74, 156-165`, `backup/synced-folder.ts:189`. `sav-6b-dossier-synchronise.spec.ts` 2/2. Contrôle de la case retiré puis reconstruction : 1 rouge. Proposition d'un dossier synchronisé remise : `backup-dossier-synchronise.test.ts` 1 rouge sur 43. | Rien. |
| NOV-03 (majeur) | voir `chiffrement` | Compté une seule fois, au premier tableau. | Idem. |

### `durcissement`

| Constat | État | Preuve | Reste à faire |
|---|---|---|---|
| SAP-04 | réglé | `src/main/trust.ts:152-190`, `src/main/main.ts:93-99`. Paquet simulé lancé avec `--no-sandbox`, puis avec `--remote-debugging-port` : message en français, sortie 1. Mutations : option retirée de la liste, 2 rouges ; refus neutralisé, 2 rouges ; `app.exit` retiré, 1 rouge (`main-trust.test.ts`). | Rien. |
| SAP-02 | réglé | `src/core/contracts/path-access.ts:163-166, 210`, `src/backend/util/paths.ts:17-42`, `src/main/shell-handlers.ts:166, 207, 239`. e2e `sec-n11-chemins-choisis` 2/2. Mutations : `projectfile.inspect` hors garde, 4 rouges ; contrôle réseau de `backup.checkDirectory`, 2 rouges ; contrôle réseau de `isWithinAnyRoot`, 2 rouges. | Rien dans le code. Vrai chemin `\\serveur` non essayé. |
| SAP-03 | réglé (D-465) | `src/backend/app/path-grants.ts:155-169`, `path-access.ts:58`. Mutations : dossier trop large accepté, rouge ; accord non lié au geste, 7 rouges ; accords gardés en changeant d'espace, 1 rouge. Sonde dans l'application : un accord donné avant ou pendant le verrouillage est refusé pendant et après (`src/backend/process/service.ts:172`). | Rien. |
| FDP-05 | réglé en partie | Arrêt brutal : `src/backend/modules/documents/conversions.ts:49`, `src/main/main.ts:794`. Mutations : ménage neutralisé, rouge ; appel retiré, rouge. Sonde dans l'application : dossier d'un processus disparu retiré à la relance. Verrouillage pendant une conversion : l'application attend la fin, puis tout est effacé. | Non prévu : « Changer d'espace » pendant une conversion laisse le PDF en clair (V-07). |
| FDP-12 | réglé (D-504, demande 211, après cette vérification) | `src/core/extensions/manifest.ts:234`, `permissions.ts:227`. Mutation : avertissement retiré, 1 rouge (`fdp12-extension-lecture-reseau.test.ts`). | Manquait à cette vérification : limiter la lecture à un projet. Fait depuis, choix du propriétaire du 23/12. Les appels sont tracés au journal des appels de l'extension (`broker.ts:774`, lu). |
| SAP-09 | réglé en partie | `src/main/trust.ts:40`, `main.ts:797`, `localEngine.ts:183`, empreintes fixées par `scripts/build.mjs:45-57`. Paquet simulé : module SQLite modifié d'un octet, puis absent, l'application refuse de le charger et le dit ; intact, elle démarre. Mutations : comparaison SQLite retirée, 1 rouge ; comparaison de `stt-worker.js` retirée, 1 rouge. | Non prévu : le moteur `sherpa-onnx-node` (`src/backend/stt-worker.ts:70`) et Java (`java-runtime.ts:35`) sont lancés sans contrôle d'empreinte. Retirer l'appel du contrôle dans `spawnWorker` ne fait rougir aucun essai. Installation pour tous : possible et décrite dans `GUIDE_DSI.md`, pas proposée par défaut. |
| SAP-10 | réglé en partie | `src/main/trust.ts:65`, `main.ts:549, 700`. Mutation : `https` laissé passer, 2 rouges. Sonde : `fetch`, image et UDP bloqués (0 reçu). | Non prévu : `RTCPeerConnection` reste présent et sort encore par TCP (V-21). Le réglage WebRTC n'est couvert par aucun essai (recherche dans `tests/`). |
| SAP-11 | réglé, par `interface-app` (D-479, dans main) | `src/main/interface-protocol.ts`, `main.ts:62, 343, 603`, `electron-builder.yml:36`, `scripts/check-package.mjs:198`. e2e `sap11-interface-app` 3/3. Mutations : contrôle du chemin retiré, 1 rouge ; fusible remis, 1 rouge. | Rien dans le code. Fusible du vrai installateur non contrôlé ici. |
| EFC-08 | réglé | Mêmes preuves que SAP-09 pour SQLite et `stt-worker.js`, les deux fichiers du constat. | Signature des fichiers : attend le choix du certificat (dit dans `electron-builder.yml:169-173`). |
| FDP-04 | réglé, par `verrouillage` (D-481, dans main) | `src/main/workspace-lock.ts`, `src/backend/app/backend-app.ts:859`, `src/renderer/components/typing-shelter.ts:62`. e2e `fdp04-verrouillage` 6/6. Mutation : saisie non gardée, 3 rouges (`fdp04-mise-a-l-abri.test.ts`). Sondes dans l'application : texte rendu mot pour mot, accents et `<b>` compris. Gras et listes perdus : annoncé dans le guide. | Le bon élément n'est pas nommé (V-13), ni la bonne personne (V-08). |

### `donnees-personnelles`

| Constat | État | Preuve | Reste à faire |
|---|---|---|---|
| SAP-01 | réglé en partie | Nouvelles saisies : `src/renderer/features/meetings/common.ts:104`, copie dans la base chiffrée. e2e `sap01-copie-secours` 3/3. Mutations : écriture en clair rétablie, 1 rouge ; attente de fermeture retirée, 2 rouges. Sonde : rien en clair pour une nouvelle saisie. | Non prévu : les anciennes notes restent lisibles dans le profil (V-01). |
| SAP-13 | réglé | `src/main/secret-clipboard.ts:38-46`. Mutation : marques retirées, 2 rouges (`sap13-presse-papiers-windows.test.ts`). | À essayer sur un vrai Windows (Windows + V). |
| FDP-06 | réglé (D-469 : masquer sans bloquer) | `src/core/providers/anonymize.ts:245-332, 848`. e2e `fdp06-sante-secrets` 1/1. Mutation : masquage retiré, 13 rouges. | Rien. Noms sans civilité : limite déjà acceptée. |
| FDP-07 | réglé en partie | `src/core/providers/catalog.ts:396`, `ProcessingPlace` (aujourd'hui `src/renderer/components/processing-place.tsx`). Mutations : autre adresse non signalée, 1 rouge ; Chine non dite, 2 rouges ; bloc vide, 1 rouge. Case à cocher et réglage DSI : écartés par D-469. | Non prévu : deux aperçus ne disent pas le lieu, dont celui de la voix (V-14). |
| FDP-08 | réglé, par `outils-rgpd` (D-480, dans main) ; pseudonymisation écartée par décision (D-469) | `src/backend/modules/people/everything.ts:247`. Mutations : note privée exportée, 1 rouge ; Journal non lu, 2 rouges (`fdp08-tout-ce-qui-la-concerne.test.ts`). | Rien. |
| FDP-09 | réglé en partie (par `outils-rgpd`, D-480) | `src/backend/modules/retention/service.ts:409-468`. e2e `fdp09-durees-conservation` 1/1. Mutations : projet non relu après la copie, rouge ; rappel non exigé, 3 rouges ; date de clôture changée ignorée, 1 rouge ; projets actifs admis, 3 rouges. Sondes : projet rouvert pendant la copie, espace fermé, horloge avancée de 3 ans puis remise : projet gardé. | **Non prévu** : « Geler » ou « Retirer la règle » refusé pendant la copie, puis projet effacé (V-03). |
| FDP-10 | réglé, option A (D-469) | `docs/exploitation/RGPD.md` : trois trames livrées. Lu seulement, aucun essai possible. | Trames à faire relire par le délégué à la protection des données (prévu). Le bouton « Exporter la fiche du registre » (option B) n'est pas construit ; aucune phrase ne l'écarte nommément. |

### `qualite-code-1`

| Constat | État | Preuve | Reste à faire |
|---|---|---|---|
| RCI-02 (majeur) | réglé en partie | `src/renderer/main.tsx:24`, `shell/WorkspaceLayout.tsx:455`, `components/ui.tsx:298`. `audit2112-barriere-erreur.spec.ts` 2/2 ; barrières fenêtre et écran retirées puis reconstruction : 1 rouge ; remis : 2/2. Vert aussi sur l'application installée sous Windows. | Onglet de projet en panne : voir V-10. **Non prévu.** Aucun parcours du dépôt n'essaie un onglet de projet ni une fenêtre de dialogue. |
| RCD-05 | réglé | `api/dispatcher.ts`, `core/domain/error-trace.ts`. `audit2112-journal-erreurs.test.ts` 7/7 ; trace retirée : 1 rouge. | Rien. |
| FSE-13 | réglé | `src/main/crash-log.ts`. Mêmes essais ; arrêt normal non noté : 1 rouge. Parcours vert ici et sur l'application installée sous Windows. | Fin de session Windows non essayée. |

## Défauts trouvés, du plus grave au moins grave

« Reproduit » : le geste a été refait. « Lu » : la cause a été vue dans le code, le geste n'a pas été refait.

Suite donnée au 22/12/2026 : V-01, V-02, V-03, V-09 et le premier point de V-22 corrigés par la demande 184 ; V-05, V-06, V-10, V-12, V-14, V-15,
V-17 à V-20, les points d'écran de V-21 et les deux derniers de V-22 corrigés par la demande 185, V-16 déjà réglé par D-478 et gardé par un
parcours ; V-04, V-07, V-08, V-11, V-13 et le reste de V-22 corrigés par la demande 187. Le point 5 de NOV-01 et la Méthode par phases
(STU-08) réglés par la demande 196. WebRTC en TCP, contrôle d'empreinte de Java et du moteur de transcription (V-21) et essais jamais joués
(EFC-04 : ODB, Java, OneNote) réglés par la demande 195 ; les essais de droits Windows sont comptés par la recette Windows depuis cette demande. Le texte ci-dessous décrit l'état trouvé, avant ces corrections.

### Sérieux : donnée lisible, accès perdu ou effacement non voulu

**V-01. D'anciennes notes de réunion restent lisibles en clair sur le poste** (SAP-01). Reproduit dans l'application.
- Geste : avec une note non enregistrée laissée par une version précédente, ouvrir l'espace puis la réunion, fermer, relancer.
- Résultat : la note est bien reprise dans l'espace chiffré, mais son texte se lit toujours dans `Local Storage/leveldb` du profil, même après
  trois autres lancements. `NOUVEAUTES.md` (lignes 344 à 347) dit pourtant ces copies « effacées ». Même chose pour un profil d'avant `app://`.
- Cause : `features/meetings/common.ts:169` et `main/interface-storage.ts:90` marquent la valeur comme effacée, le fichier n'est pas réécrit.
- Corrigé (demande 184) : essai `tests/e2e/sap01-anciennes-notes-effacees.spec.ts`. Une ancienne note non reprise fait attendre le nettoyage.
  Suite (demande 190) : une note que rien ne peut reprendre est montrée à la personne, qui la copie ou la supprime.

**V-02. Mot de passe changé alors que l'écran dit « pas enregistré »** (effet de bord entre RCD-02 et le changement de mot de passe).
Reproduit par l'API réelle, deux postes simulés.
- Geste : le poste B reprend l'espace ouvert sur le poste A ; A change le mot de passe.
- Résultat : A lit « Ce que vous venez de faire n'a pas été enregistré », mais l'ancien mot de passe n'ouvre plus l'espace, seul le nouveau
  l'ouvre. Avec « renouveler la clé », B ne peut en plus plus écrire. Les projets sont conservés.
- Cause : `backend-app.ts`, `setWorkspacePassword` écrit le fichier de clé avant tout contrôle du verrou.
- Corrigé (demande 184) : essai `tests/integration/fse01-mot-de-passe-espace-repris.test.ts`.

**V-03. « Geler » un projet est refusé, puis le projet est effacé** (FDP-09). Reproduit par l'API réelle.
- Geste : pendant la copie de sécurité qui précède un effacement à échéance, demander « Geler » ou « Retirer la règle ».
- Résultat : « Un effacement est en cours : attendez sa fin. Rien n'a changé. », puis le projet est effacé. Rouvrir le projet au même moment
  l'arrête bien. La copie chiffrée reste 30 jours.
- Cause : `retention/service.ts:235` refuse le geste pendant toute la copie.
- Corrigé (demande 184) : essai `tests/integration/fdp09-gel-pendant-copie.test.ts`.

### Importants

**V-04. Réenregistrer la sauvegarde programmée annule la sauvegarde en retard** (FSE-02). Reproduit dans l'application. Code antérieur à l'audit.
- Geste : laisser passer une échéance ; depuis le bandeau, ouvrir le réglage, passer de 10 à 9 copies, enregistrer.
- Résultat : le bandeau disparaît, aucune sauvegarde n'est faite avant l'échéance suivante (une semaine dans l'essai).
- Cause : `backup/schedule.ts:1191-1212`. Contournement : « Sauvegarder maintenant ».
- Corrigé (demande 187) : essai `tests/integration/audit2112-sauvegarde-en-retard.test.ts`.

**V-05. La note d'un point « incertain » manque dans le compte rendu validé** (NOV-07). Reproduit dans l'application. Antérieur à l'audit.
- Geste : méthode « Agile itératif », réunion de planification ; écrire une note, cocher « Point incertain », valider le compte rendu.
- Résultat : le point et sa note n'y sont pas, sans avertissement. La note reste dans la réunion. Mesuré : 27 types de réunion sur 34 dans les
  méthodes prêtes à l'emploi, ceux sans rubrique « Points incertains ».
- Cause : `core/meetings/minutes.ts:274` et `:277`.

**V-06. Changer de version propose encore « Bloquée » pour les actions « En cours »** (STU-04, non réglé). Reproduit.
- Geste : copier la Méthode simple, retirer « En cours », publier, puis « Examiner le passage » dans un projet.
- Résultat : « Bloquée » est déjà choisie. Vérifié sur 12 listes de statuts des méthodes fournies : retirer « En cours » propose « Bloquée ».
- Cause : `core/domain/migration.ts:65-66` prend le seul statut restant de la même catégorie, et ces deux statuts sont seuls dans la leur.
  L'essai existant emploie une méthode inventée qui n'a pas ce cas.

**V-07. Un aperçu PDF peut rester en clair si l'on change d'espace pendant sa fabrication** (FDP-05). Reproduit, conversion ralentie pour l'essai.
- Geste : « Aperçu fidèle (PDF) », puis « Changer d'espace » avant la fin.
- Résultat : le PDF s'écrit dans le dossier temporaire après la fermeture. D'après le code, le lancement suivant l'enlève.
- Cause : `documents/conversions.ts:194`.
- Corrigé (demande 187) : essai `tests/integration/audit2112-apercu-espace-ferme.test.ts`.

**V-08. Une saisie mise à l'abri est montrée à une autre personne** (FDP-04). Reproduit par l'API réelle, deux postes simulés.
- Geste : Alice écrit, l'espace se verrouille ; Bob, qui connaît le mot de passe, ouvre le même espace.
- Résultat : le bandeau dit à Bob « Vous étiez en train d'écrire » et montre le texte d'Alice. L'auteur n'est pas gardé
  (`LockingBanner.tsx:46`, `ui/unsaved.ts:18-30`).
- Corrigé (demande 187, D-487) : essai `tests/integration/fdp04-verrouillage-espace.test.ts`.

**V-09. Un poste évincé peut de nouveau écrire quand l'autre a fermé** (FSE-01, RCD-02). Reproduit par l'API réelle.
- Geste : B reprend l'espace de A, travaille, ferme ; A écrit.
- Résultat : l'écriture de A passe sans avertissement, sans verrou posé, et un troisième poste peut ouvrir sans être prévenu. Tant qu'un autre
  poste tient l'espace, A est bien refusé : aucune perte constatée.
- Cause : `lock.ts:332-351` ne conclut pas quand le dossier du verrou a disparu, pour supporter une coupure du réseau.
- Corrigé (demande 184) : essais `fiabilite-fse01-reprise-verrou.test.ts` et `verrou-evince-coupure.test.ts`.

**V-10. Un onglet de projet en panne bloque tout le projet** (RCI-02). Reproduit dans l'application, panne provoquée.
- Geste : faire échouer l'affichage de l'onglet Historique, quitter le projet, le rouvrir.
- Résultat : le menu du projet disparaît et le projet se rouvre sur l'onglet en panne, jusqu'à la relance de l'application.
- Cause : pas de protection autour de l'onglet (`ProjectPage.tsx:129`, `:404`).

**V-11. Des mises à jour ratées prennent les trois places de copies** (RCD-09, FSE-11). Reproduit en essai d'intégration.
- Geste : deux mises à jour réussies, puis une troisième ratée deux fois avant de réussir.
- Résultat : les trois copies gardées montrent le même état ; les deux plus anciennes sont effacées. L'état d'avant la dernière mise à jour est
  toujours gardé.
- Corrigé (demande 187) : essai `tests/integration/audit2112-copies-securite.test.ts`.

**V-12. Le texte « À quels projets s'applique-t-elle ? » se perd sans avertissement** (STU-02). Reproduit dans l'application.
- Geste : « Créer ma méthode », remplir le nom et ce seul texte, « Préciser davantage ».
- Cause : `studio/WizardPages.tsx:47` et `:374`.

### Gênes

**V-13. Une saisie retrouvée ne dit pas à quel élément elle appartient** (FDP-04). Reproduit. Elle donne le nom du projet et du champ, pas celui de
l'action ; « Ouvrir la page » n'ouvre pas la fiche (`LockingBanner.tsx:14-21`).
Corrigé (demande 187) : essai `tests/unit-web/fdp04-mise-a-l-abri.test.ts`.

**V-14. Le lieu de traitement manque avant deux envois** (FDP-07). Voix : reproduit en essai d'écran (`TranscribeStep.tsx:162-182`). Résumé de compte
rendu : lu (`MinutesAiSummary.tsx:116-119`). `NOUVEAUTES.md` l'annonce dans chaque aperçu.

**V-15. « Voir les éléments supprimés » ne marche qu'une fois** (NOV-19). Reproduit. Supprimer une action et suivre le lien ; revenir aux actions, en
supprimer une autre, suivre le lien : l'écran ne change plus. Vient de la correction (`ProjectPage.tsx:281`).

**V-16. Supprimer une fiche perd la saisie non enregistrée sans le dire** (NOV-19). Reproduit. « Annuler » ramène l'élément sans cette saisie. À revoir
avec la demande 178.

**V-17. Deux méthodes de même nom restent possibles à l'import** (STU-06). Reproduit. Aucun avertissement dans l'aperçu ; « Nouveau projet » dit la méthode
importée « méthode de l'espace » (`PackDialogs.tsx`, `NewProjectWizard.tsx:724`).

**V-18. Des fiches des réglages avancés restent très longues, et l'essai ne le voit pas** (ERG-01). Mesuré : jusqu'à 5,7 écrans et 92 champs dans la Méthode
par phases ; 107 fiches sur 132 dépassent la limite de l'essai, qui mesure l'ancienne version 1.0.0.

**V-19. Des alertes sont repliées sans signal** (NOV-12, ERG-11). « Alertes de prévision » du budget sous « Détail des calculs » (vu) ; cartes Budget et Risques sous
« Voir le détail » sans nombre d'alertes (lu, `CockpitView.tsx:756`).

**V-20. Une page vide garde son long texte, et personne n'est chargé de la suite** (NOV-05). Mesuré : « Communications » fait 1 145 px et 263 mots sans donnée.

### Mineurs

**V-21.** Points sans conséquence immédiate :
- une valeur perdue s'affiche en code (« haute » au lieu de « Haute ») au changement de version (`MigrationPanel.tsx:421`, reproduit) ;
- l'aide dit « Publiez-le » alors que le bouton s'appelle « Valider le compte rendu » (`how-to.ts:74`, lu) ;
- « Votre méthode est à jour » s'afficherait aussi si la lecture des versions échoue (lu) ;
- au Planning, un filtre qui cache tout donne un message qui invite à ajouter une date (lu) ;
- la page peut encore joindre le réseau par WebRTC en TCP, si du code étranger y entrait (reproduit) ;
- le moteur de transcription `sherpa-onnx-node` et Java sont lancés sans contrôle d'empreinte (lu) ;
- un poste évincé (V-09) écrit encore ses sauvegardes programmées, dites en échec et jamais limitées en nombre (reproduit ; corrigé, demande 184) ;
- `tests/e2e/PARCOURS_INSTABLES.md` dit encore `extensions-host` « à traiter » ; `REMISE_INSTALLATEUR.md` ne rappelle pas d'ajouter l'espace d'essai
  de chaque version remise (lu).

**V-22. Des corrections qui marchent, mais qu'aucun essai ne protège seule.** Correction retirée, essais restés verts :
- le mot de passe vérifié avant la reprise d'un verrou (`manager.ts:436`), car la remise du verrou rattrape le cas (essai ajouté, demande 184) ;
- le contrôle précoce d'une base d'un autre espace (`manager.ts:556`, `:579`), car le contrôle final rattrape le cas ;
- le contrôle du verrou à la fin d'un geste en lot (`session.ts:345`) : une sonde l'a trouvé bon ;
- « Annuler » après une suppression : le parcours ne lit que le message ;
- l'accueil d'un poste neuf qui propose la restauration (`Welcome.tsx:810`).

**V-23. Aucune recette Windows verte depuis les corrections.** La dernière terminée (passage 51081609176) a 129 parcours en échec sur 919, surtout à cause de
l'outil d'essai, corrigé depuis (demandes 177 et 179). Une nouvelle recette (51112944383) était en cours pendant ce contrôle : son résultat est à lire.
Résultat lu le 22/12 à 18 h 35 (heure universelle) : installation et transcription réussies, 930 parcours verts, 2 refusés, corrigés depuis par la suite de la
demande 185.
Passage 51178865552, terminé le 22/12 à 23 h 27 (heure universelle), sur l'ensemble assemblé de la demande 201 : 954 parcours verts, 1 refusé, déjà corrigé dans
cette même demande ; 15 sur 15 avec LibreOffice ; transcription réelle réussie. Reste à lancer avant la remise : la partie des essais unitaires et des droits Windows.

## Effets de bord entre corrections

| Rencontre | Résultat |
|---|---|
| Garde de sortie contre une fermeture | Bon. Studio : autre rubrique, lien direct, « Changer d'espace », croix et « Quitter » retiennent la saisie. Verrouillage : saisie mise à l'abri, texte intact ; gras et listes perdus, comme annoncé. Restes : V-08, V-13. |
| Verrouillage contre une sauvegarde ou un enregistrement en cours | Bon : retardé jusqu'à la fin (`fdp04-verrouillage`, verts). |
| Lecture en échec contre une écriture | Bon : une fiche dont la relecture échoue garde la saisie, et une version dépassée est refusée. Lu dans le code, avec les essais RCI-01 et RCI-03. |
| Mot de passe contre une sauvegarde programmée | Bon : après un changement de mot de passe, avec ou sans clé renouvelée, la sauvegarde programmée se fait et se restaure (sonde). |
| Mot de passe contre une reprise par un autre poste | **V-02.** |
| Menu contre un lien direct | Bon pour 11 recherches sur 11. Reste : V-15. |
| Durée de conservation contre un gel | **V-03.** |

## Constats laissés aux trois chantiers suivants

État relevé sur la même révision, par une mesure dans l'application ou une recherche dans le code. « Vrai » : le constat tient toujours.

### Accessibilité

| Constat | État | Mesure |
|---|---|---|
| DSA-01 | vrai en partie | À 400 % (320 px), la barre des parties fait toujours 539 px. Plus rien ne dépasse de côté dans le tableau de bord ; au Kanban, si. |
| DSA-02 | vrai | À 200 %, première carte du Kanban à 403 px pour un écran de 384 px ; celle du tableau de bord à 302 px. |
| DSA-03 | vrai | Rubrique et partie actives : seulement un fond pâle, sans trait ni bordure. |
| DSA-04 | vrai | « Modifier mon nom », « Changer de projet » : aucun soulignement au repos. |
| DSA-05 | vrai en partie | Le tableau de bord n'a plus qu'un titre principal. Le titre de fenêtre reste le même sur quatre rubriques ; Kanban, Actions et Planning n'ont pas de titre de rubrique. |
| DSA-08 | vrai | Aucune grille ni déclaration dans `docs/`. |
| DSA-09 | vrai en partie | Le message n'apparaît plus qu'une fois. Le champ n'est toujours pas marqué invalide, même après « Créer l'espace ». |
| DSA-10 | à revérifier | La zone du Gantt est nommée. L'arrêt au clavier à l'intérieur n'a pas été rejoué. |
| DSA-11 | vrai | Aucune règle pour l'icône du calendrier. Format non vérifié sous Windows. |
| DSA-12 | vrai | Toujours une seule règle générale pour les couleurs forcées, plus une pour les jalons. |
| DSA-14 | vrai en partie | La légende du RAID est toujours un bloc sans rôle. Les autres écrans n'ont pas été repassés. |
| DSA-15 | vrai | Boutons radio du Planning : 13 px. Commandes des cartes : 18 et 20 px de haut. |
| DSA-16 | vrai | « Rappels » est le 17e arrêt sur 25. |
| DSA-17 | vrai | Trois arrêts par carte du Kanban. |
| DSA-23 | vrai | Aucun réglage de taille du texte. |
| ERG-04 | vrai | Menu de gauche de 256 px à tous les zooms, aucun bouton pour le masquer. |
| ERG-18 | vrai | Ctrl + K reste le seul raccourci global cité par l'aide. |

### Apparence et cohérence visuelle

| Constat | État | Mesure |
|---|---|---|
| DSA-06, ERG-13 | vrai | 45 écritures de taille et 9 graisses dans les feuilles. À l'écran : 11 à 13 tailles par page, la plus petite à 10,1 px ; 53 textes sur 117 sous 12 px au Kanban. |
| DSA-07 | vrai | La charte (`CHARTE.md`) n'existe pas dans `docs/ergonomie`, le code la cite toujours. |
| DSA-13 | vrai | Priorité haute, retard et chemin critique emploient la même couleur (`apparence.css:221`, `gantt.css:44`). |
| DSA-18 | vrai | Trois bleus de repli ; `--muted-text` et `--color-warning` jamais définis. |
| DSA-19 | vrai | Une trentaine de caractères employés comme icônes. |
| DSA-21 | vrai en partie | Boutons désactivés toujours à 55 % d'opacité ; plusieurs disent maintenant pourquoi (ERG-17). Colonne de droite non mesurée. |
| DSA-22 | non mesuré | À regarder à l'écran. |
| ERG-21 | vrai | Quatre fonctions de date différentes, plus des appels directs. |
| NOV-20 | vrai | Même place et mêmes règles : trois messages à la fois, en bas à droite. Capture non refaite. |
| STU-19 | vrai en partie | « Enregistrer le brouillon » n'est bleu que s'il y a quelque chose à garder ; les deux boutons sont alors encore bleus. |
| RCI-12 | vrai | Sept feuilles empilées, 135 règles préfixées `html` (133 au début des chantiers). |

### Qualité du code, suite

| Constat | État | Mesure |
|---|---|---|
| RCI-07 | vrai | 72 textes « Votre compte » dans l'interface ; `permissions.ts` répond toujours oui. |
| RCI-08, RCD-06 | vrai | Famille de justesse éteinte, 57 avertissements au plafond. Activée : 796 alertes, essais et scripts compris. Aucun outil de mise en forme. Six blocs d'erreur vides dans `src/backend`. |
| RCD-11 | vrai | 385 mentions d'un compte dans 61 fichiers de `src/`, nombre inchangé depuis le début des chantiers ; `capture.ts` toujours là. |
| RCD-14 | vrai | 2 839 renvois à une décision hors interface (2 776 à l'audit). |
| RCD-15 | vrai | Les quatre mêmes fichiers au-delà de 1 500 lignes. |
| RCD-20 | vrai | 12 copies locales de `plural`, dont une qui traite zéro autrement (`desktop-reminders.ts:25`). |
| RCI-04 | vrai | Aucun délai dans `api/client.ts` ni dans le pont. |
| RCI-06 | vrai | `useQuery` relit toujours à chaque écriture par défaut. |
| RCI-09 | vrai | Six crochets d'écriture et trois `formatSize`. |
| RCI-10 | vrai | `KanbanView.tsx` 1 537 lignes et 24 états ; `DraftEditor.tsx` 34 états. |
| RCI-11 | vrai | Aucune virtualisation. Les colonnes du Kanban ne sont dessinées qu'à la demande (D-399, déjà là à l'audit). Temps non remesuré. |
| FSE-05 | vrai (lu) | « Mon travail » se relit à chaque écriture, sans regroupement. Temps non remesuré. |

## Ce qui n'a pas été vérifié

- **Windows réel** : antivirus, marque « venu d'Internet », presse-papiers, verrouillage de session, chemins `\\serveur`, dossiers synchronisés. Pour V-02,
  le renouvellement de la clé pourrait échouer sous Windows quand un autre poste tient la base.
- **Installateur réel** et flux de fabrication : jamais lancés ici.
- **Deux ordinateurs** : les postes sont simulés sur la même machine.
- **Lecteur d'écran**, thème sombre, autres tailles d'écran que celles citées.
- **Demande 178** (enregistrement automatique de la fiche) : non évaluée.
- La suite complète n'a pas été relancée ici, comme demandé. Sur GitHub, les contrôles de `5b9b6e156` sont verts.

## Essais ajoutés

Trois essais montraient V-01, V-02 et V-03 tant que ces défauts existaient. La demande 184 les a corrigés et remplace ces essais par les
siens, nommés plus haut : ils échouent si une correction est retirée.
