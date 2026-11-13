# W3-1 : audit avant diffusion, vague 3 — parcours « sans IA », de l’installation à l’archivage (D-220)

- **Branche** : `claude/w3-1-parcours-sans-ia`, créée depuis la tête extraite `claude/scr-integration` (`96d9dddb`) ; poussée sur elle seule, rien d’intégré.
- **Mission** : jouer le parcours 1 de `docs/STATUS.md` (« Parcours transversaux de recette ») comme le ferait un chef de projet non informaticien, **par l’écran** (clics, clavier, champs) sur l’application Electron assemblée (`node scripts/build.mjs`, puis `node scripts/run-e2e.mjs`). Repère : `docs/guide/01` à `07`, `14`.
- **Hors périmètre** (confirmé par le propriétaire le 2026-11-12) : grille des droits, équipe complète (SD), connecteurs par familles (CF) ; méthodes fournies figées. Aucun contrat `src/core/contracts/**` touché, aucune migration, aucune fonction neuve.

## Étape 0 — parcours et écrans traversés

Essai durable : `tests/e2e/w3-1-parcours-sans-ia.spec.ts` (quatre essais) ; contrôles d’écran communs : `tests/e2e/helpers/w3-1-ecran.ts` (fichiers propres à W3-1).

**Essai 1 « parcours 1 »** (fenêtre 1366 × 768, un seul enchaînement, relance de l’application au milieu) :

1. Accueil et espace neuf : écran de création de l’espace, choix du menu « Personne seule », « Mon travail » vide.
2. Méthode fournie « Méthode par phases » (le choix se fait dans l’assistant « Nouveau projet »), projet guidé « Déploiement messagerie ».
3. Éléments et cartes : un livrable, une action (fenêtre de création, responsable, échéance), une carte ajoutée au Kanban par « + Ajouter une carte » (Entrée, Échap) ; vues Liste, Kanban, Planning, Calendrier. Clavier : Entrée ouvre la fenêtre, Tab reste dans la fenêtre, Échap la ferme et rend le focus au bouton.
4. Étapes et points de validation : jalon sans prérequis (refus avec motif obligatoire), livrable validé, jalon validé sans exception.
5. Document généré depuis le modèle d’exemple proposé par l’onglet Documents.
6. Réunion préparée (ordre du jour, point libre) et tenue sans enregistrement (participant, notes, deux propositions), examen (une décision et une action acceptées), compte rendu publié.
7. Décision prise (décideur, date) puis **relance de l’application** : étape, décision, actions, compte rendu, document retrouvés.
8. Balayage : onglets du projet (11), rubriques du menu (9), « Mon travail » avec un projet actif.
9. Jalon passé **par exception justifiée** (une action ouverte), jalon de clôture validé.
10. Clôture : les actions ouvertes bloquent (expliqué), on les termine, bilan, projet clôturé en lecture seule.
11. Archivage, liste « Archivés », recherche globale, Journal (54 événements, détails ouverts), « Mon travail ».
12. **Compte en lecture** sur le projet archivé : passage en équipe à l’écran, changement de compte à l’écran, aucune création offerte, aucun « Sortir des archives » ni « Rouvrir ».

**Essai 2 « erreurs »** : nom de projet vide ou blanc, code de projet déjà pris, échéance avant le début, « Quitter sans enregistrer ? » (Échap sur une saisie), réunion sans objet, recherche d’une lettre et sans résultat.

**Essai 3 « clavier »** : sept onglets du projet, 70 appuis sur Tab chacun, chaque contrôle atteint a un contour ou une ombre visible.

**Essai 4 « Demandes »** (deux `test.fixme`, voir plus bas).

À chaque écran, `controlerEcran` lit le texte affiché et échoue sur : « (s) », « dérogation », « Phase(s) », apostrophe droite dans un mot, clé technique (`builtin.`, `undefined`, `null`, codes d’erreur), valeur brute (snake_case, `closed`, `archived`), anglais courant ; il mesure aussi le défilement horizontal du document et de la zone de contenu. `fenetreOuverteVisible` vérifie qu’une fenêtre ouverte tient dans 1366 × 768 ; `focusVisible` vérifie le contour du focus.

**Décor par l’API (dit)** : seulement pour l’essai 1 final (comptes : `access.createAccount`, `access.createRole`, `access.assign`, la grille des droits étant hors périmètre) et pour les deux essais « Demandes » (clôture et archivage d’un projet). Tout le reste est joué par l’écran.

## Journal des défauts

| N° | Défaut (preuve) | Essai rouge | Correctif | Mutation |
|---|---|---|---|---|
| W3-1 | Le compte rendu de génération d’un document écrivait la clé technique de la méthode : « Modèle v1, méthode **builtin.phases** 1.3.0 · 3 emplacements remplis… » (onglet Documents, après « Générer »). | `w3-1-parcours-sans-ia.spec.ts` « parcours 1 » (contrôle d’écran « Document généré »), rouge constaté pour la bonne raison, commit « W3-1 : parcours sans IA, essai rouge… » | `src/renderer/features/documents/DocumentView.tsx` : « méthode « Méthode par phases » 1.3.0 » (nom de la méthode du projet) | même essai, correctif retiré : rouge (constaté avant le correctif, avec le même essai) ; vert avec |

## Demandes (preuve, essai rouge marqué `test.fixme`, correctif proposé)

1. **« Mon travail » (et « Projets » filtre « Actifs ») dit « Aucun projet pour l’instant » et propose « Créer mon premier projet » quand tous les projets sont clôturés ou archivés.** Preuve : après l’archivage de « Déploiement messagerie », « Mon travail » affiche « Aucun projet pour l’instant / Créer mon premier projet » ; la personne croit avoir perdu son projet. Essai : `w3-1-parcours-sans-ia.spec.ts` « Demande 1 » (`test.fixme`, constaté rouge). Correctif proposé : « Aucun projet actif pour l’instant. Vos projets clôturés ou archivés restent dans « Projets ». » avec un bouton « Créer un projet » quand il en existe d’autres. **Pas corrigé** : `activeCount` ne dit rien des autres projets (lecture de plus dans `data.ts`) et trois essais d’autres lots épinglent le titre actuel (`tranche1`, `ux-personnalisation`, essais W3 voisins) : à changer ensemble.
2. **Le Journal écrit des clés et des valeurs brutes.** Preuve : détail d’un événement d’archivage : « Champ **status** — Avant **closed** — Après **archived** » ; changement d’état d’une action : « État **a_faire** → **terminee** » ; passage d’étape : « **currentPhase** cloture → (vide) » ; décision : « **date_decision** », « **decideur** » ; réunion : « **agenda.01a1d421-….notes** » ; liste : « Lien · A-3 → R-1 **(produced_by)** » (**corrigé à l’intégration, D-221** : le Journal dit « issu de la réunion ») ; le bloc « Données de l’événement » est un JSON brut (volontaire, audit technique : toléré par l’essai). Essai : « Demande 2 » (`test.fixme`, constaté rouge). Correctif proposé : libeller champs et valeurs avec la méthode du projet, comme l’onglet Historique du projet le fait déjà (`history-text.ts`, `displayValue`). **Pas corrigé** : plus de deux fichiers (écran, lecture de la méthode de chaque projet) ; le CSV du Journal serait à vérifier avec.

## Constaté sans défaut (résultats vérifiés)

- Accueil, espace neuf, menu « Personne seule », assistant de projet, onglets, rubriques, Kanban, Planning, Calendrier, jalons, réunion, compte rendu, clôture, archivage, recherche, compte en lecture : aucun mot interdit, aucun défilement horizontal à 1366 × 768 (hors défilement propre du tableau Kanban), fenêtres de création, de jalon, de réunion, de génération, de clôture, de décision entièrement visibles.
- Les refus rencontrés sont en français et utiles : « L’échéance ne peut pas précéder la date de début. », « Le code projet « ES » est déjà utilisé. », « Le champ « Décideur » doit être renseigné. », « Tapez au moins deux lettres. » ; la saisie est gardée ; Échap sur une saisie non enregistrée pose la question « Quitter sans enregistrer ? ».
- Relance au milieu : étape, décision prise, actions, compte rendu figé, document retrouvés.
- Focus visible sur chaque contrôle atteint par Tab dans sept onglets.

## Observations, non corrigées (hors défaut prouvé)

- Un poste sans trousseau (le conteneur Linux) affiche en haut de chaque écran le bandeau « Aucun coffre chiffré en service… fichier « .posvault » existant… » : vocabulaire technique pour une personne non informaticienne ; propre à l’absence de trousseau (Windows : à voir à la recette).
- « Membres et rôles » (grille des droits, hors périmètre) écrit « 172 accordée(s), 0 accordée(s) ailleurs ou sous condition, 293 refusée( » : « (s) » ; à signaler au lot qui reprend la grille. L’écran n’est pas contrôlé par l’essai.
- L’écran « Méthodes » montre la clé de la méthode (« builtin.phases ») dans une colonne : voulu pour les auteurs de méthodes (toléré par l’essai).
- Un bouton désactivé (« Créer le projet » sans nom, « Enregistrer la décision » sans motif) ne dit pas pourquoi : l’astérisque du champ le laisse deviner.
- Les notifications empilées en bas à droite masquent le bas de l’écran (fermées par « Tout fermer »).
- « Mon travail » ne liste que les éléments en retard, pas les actions du jour : une action due aujourd’hui n’y figure pas (choix de conception, non vérifié auprès du propriétaire).
- Date : un champ de date garde le focus sur ses trois parties ; le contour n’y est pas mesurable de façon fiable (exclu de l’essai « clavier »).

## Limites

- **Rien n’a été vu par une personne**, **rien n’a été essayé sous Windows**, ni Word ou LibreOffice (l’ouverture et l’aperçu du document généré ne sont pas joués) ; tout est exécuté sous Linux, Electron sous `xvfb`.
- Non joué : calendrier à rythme de deux semaines, enregistrement audio, transcription, fournisseurs d’IA (hors du parcours sans IA), glisser-déposer réel d’une carte (couvert par `tranche1`, `d1a-kanban-ordre`), synchronisation à deux postes.
- Le compte en lecture est celui d’un espace d’équipe passé **sans code** (dérogation tracée du produit) ; le parcours avec code et clé de récupération n’est pas rejoué ici.

## Vérifications finales

Vérification faite par ORCH sur l’assemblage g47 (`integ-g47`, tête `5fe6c80c`, Linux, conteneur), la session du lot s’étant arrêtée avant ses suites complètes : `npm run typecheck`, frontières, chevauchements : 0 ; `npx vitest run` (10 tranches) : 15 743 réussis, 1 échec (`formats-matrix`, preuve ODB, connu), 73 ignorés, 1 échec attendu ; `node scripts/build.mjs` puis `node scripts/run-e2e.mjs` (12 tranches) : **616 réussis, 11 ignorés, 1 échec et 1 non joué** — l’échec est `f1b-signature-fichier` (instable connu : après la fermeture d’une fenêtre, le focus s’est posé sur le message d’état au lieu du bouton d’origine ; rejoué seul trois fois : 2 essais sur 2 réussis à chaque fois ; journaux résumés dans `docs/revue/VERIFICATION_G47_2026-11-13.md`), le non joué est le second essai du même fichier, en série après l’échec (réussi dans les trois reprises). Les essais de ce lot sont verts dans ce passage, sauf les essais `test.fixme` des Demandes 1 et 2, ignorés (rouges connus). Rien n’est vu par une personne ni sous Windows.
