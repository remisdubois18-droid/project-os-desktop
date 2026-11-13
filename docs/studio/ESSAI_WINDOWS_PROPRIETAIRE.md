# Essai sous Windows par le propriétaire — Studio de méthodes

Préparé par ORCH à la clôture du Studio (D-212). Rien de ce qui suit n'a été fait par une personne ni sous Windows : c'est l'essai qui reste. Compter environ 1 h 30. Noter chaque écart (capture d'écran, phrase exacte, étape) dans un fichier texte : il suffit de le donner à ORCH, qui en fera un lot de corrections.

## 0. Avant de commencer

1. **Sauvegarder l'espace existant** s'il y en a un : menu **Sauvegarde et restauration** → **Créer une sauvegarde…**, puis **Vérifier une sauvegarde…** doit répondre « valide ». La procédure complète de retour arrière est dans `docs/exploitation/RETOUR_ARRIERE_STUDIO.md`.
2. **Obtenir l'installateur** : sur un poste Windows 11 avec Node.js, depuis la branche `main` : `npm ci`, puis `npm run dist:win`. L'installateur est `release/Project-OS-Setup-<version>.exe` (par utilisateur, sans droits d'administrateur).
3. Installer **par-dessus** la version actuelle (essai de mise à jour), puis, si possible, sur un second compte Windows vierge (essai d'installation propre).

## 1. Mise à jour depuis la version d'avant le Studio

- [ ] L'espace existant s'ouvre ; projets, documents, historique et Journal sont tous là.
- [ ] Les méthodes déjà publiées sont inchangées (même nom, même version) ; un projet existant garde sa méthode et sa version.
- [ ] Aucun message en anglais, aucun mot « Phase » à l'écran (on dit « Étape »), « Statut » pour l'état d'une carte.

## 2. Parcours du guide (une page = un geste), `docs/guide/studio/`

Pour chaque page, faire le geste décrit, puis cocher : ça marche, les mots sont clairs, rien n'est coupé à l'écran.

- [ ] 01 — Créer une méthode avec l'assistant « Créer ma méthode » (7 pages). L'essai s'ouvre tout seul à la fin ; rien n'est publié.
- [ ] 02 — Ajouter une étape.
- [ ] 03 — Ajouter un document attendu (et une réunion attendue).
- [ ] 04 — Créer une règle de la méthode (onglet « Règles de la méthode ») : la phrase « En clair : Si … alors … » se lit sans syntaxe.
- [ ] 05 — Essayer sa méthode : deux scénarios côte à côte, différences écrites ; aucun projet créé.
- [ ] 06 — Publier : la liste des problèmes dit « bloquant » ou « à vérifier » ; chaque bouton mène à l'élément.
- [ ] 07 — Créer une nouvelle version.
- [ ] 08 — Passer un projet à la nouvelle version : les éléments nouveaux restés derrière se tranchent « À compléter » ou « Non applicable » ; rien n'est perdu ; [Annuler la migration] revient en arrière.

## 3. Points que seul un essai réel peut juger

- [ ] **Clavier seul** : tout le parcours 01 à 06 au clavier (Tab, Entrée, Échap), le focus toujours visible.
- [ ] **Petit écran** : fenêtre à 1366 × 768 et zoom Windows à 150 % : aucun défilement horizontal.
- [ ] **Signature d’un fichier de méthode** : à l’export, cocher « Signer avec la clé de ce poste » (message « Pack exporté et signé : … ») ; importer le fichier sur un autre poste (« Importer un fichier » → « Lire le pack ») : la ligne « Signature » écrit « Signé par <nom>, personne reconnue sur ce poste » ou « … que ce poste ne connaît pas. Vérifiez qui l’a fait avant d’importer. » ; sur le poste exportateur : « Signé par cet ordinateur ». (UC-13)
- [ ] **Partage de projet (espace individuel, sans équipe)** : menu « Partage de projets » → bloc « Dossier partagé » → « Choisir le dossier partagé » (renvoie au réglage « Dossier des documents ») : un dossier de Documents (variante : partage réseau) → « Donner un projet » : « Projet à donner » = Essai → « Donner le projet » ; sur un second poste, même dossier partagé → « Ouvrir un projet du dossier partagé » → « Reprendre » ; puis « Rendre le projet ». Attendu : fichier rangé dans le dossier partagé, projet visible sur le second poste ; noter ce que l’écran dit du prêt ; en espace d’équipe, ces gestes sont remplacés par la phrase « Dans un espace d’équipe, les projets se partagent par les droits et le point de synchronisation. » (UC-42)
- [ ] **Antivirus / SmartScreen** : noter tout avertissement à l'installation ou au premier lancement.
- [ ] **Lenteur** : noter tout geste qui prend plus d'une seconde.

## 4. Une personne non informaticienne (recommandé, 45 minutes)

Lui donner seulement `docs/guide/studio/README.md` et lui demander de créer une méthode, de l'essayer et de la publier. Noter où elle hésite, sans l'aider.

## 5. Les questions qui restent à trancher

Elles sont dans `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md` (thème sombre, marques et éditions des méthodes de référence, question rendue obligatoire par une règle, visibilité des méthodes au format 2, mises à jour de dépendances, numéro de version, essai par une personne non informaticienne). Une réponse par question suffit ; ORCH applique.
