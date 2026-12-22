# Consigne de chantier — Accessibilité

Suite de l'audit complet du 21/12/2026. Consigne préparée par la coordination le 22/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `accessibilite` · vague 3, « Consolider »
- Branche : `claude/audit2112-accessibilite`, partie de `main` à jour
- Modèle et effort : Opus 5.6, effort moyen. Niveau 2 : développement courant sur plusieurs écrans, sans changement de données.
- But : L'application reste utilisable au grand zoom, au clavier, en couleurs forcées et avec un lecteur d'écran.

## Ordre conseillé

1. **Grand zoom** : ERG-04, DSA-01, DSA-02 ont la même cause et se corrigent ensemble. Mesure à 1366 × 768 aux zooms 100, 150, 200 et 400 %.
2. **Repères d'état** : DSA-03, DSA-12, DSA-04, DSA-15.
3. **Titres, ordre et clavier** : DSA-05, DSA-14, DSA-16, DSA-10, DSA-17, ERG-18.
4. **Champs** : DSA-09, DSA-11.
5. **Réglage et documents** : DSA-23, DSA-08.

Étends les essais axe existants (D-336, D-380) aux écrans et aux tailles que tu corriges : un défaut corrigé ne doit pas pouvoir revenir sans bruit.

## Fichiers

Attribués à ce chantier :

- src/renderer/accessibilite.css (toutes les règles de style ajoutées ici, y compris celles qui portent sur un écran d'un autre chantier)
- src/renderer/shell/ (barre de gauche, barre des parties, titre de la fenêtre) et le menu du projet
- les attributs d'accessibilité (rôle, nom, description, ordre) dans tous les écrans, par des changements courts
- la page « Raccourcis » de l'Aide, la rubrique Apparence des Paramètres (taille du texte)

Partagés avec un autre chantier (zone limitée) :

- `KanbanView.tsx` et les cartes : seulement l'ordre des arrêts au clavier. Son découpage appartient à Qualité du code, suite.
- `ItemEditor.tsx` : attributs seulement ; l'enregistrement appartient à `fiche-enregistrement`.

À ne pas modifier : les autres feuilles de style (Apparence), src/backend/, src/main/ sauf le menu Affichage (DSA-23, ERG-18).

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à jour au lancement (avec la fusion de la demande 177). Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`) et au moins une fois juste avant de rendre.
- Le contrôle des corrections déjà faites (`verification-corrections`) note l'état réel de tes constats : lis `VERIFICATION.md`, à côté du suivi, s'il est dans `main`.
- Avant de corriger un constat, **vérifie qu'il est toujours vrai** dans le code de `main` (les demandes 149 à 177 en ont déjà corrigé une partie, même sans le dire). S'il ne l'est plus, dis-le dans ton compte rendu avec la preuve.
- La « correction proposée » vient de l'expert de l'audit. C'est une piste, pas un ordre : garde-la si elle tient, adapte-la si le code montre mieux, et explique tout écart.
- **Ne tranche aucune décision du propriétaire.** Quand une correction contredit une décision écrite (`docs/decisions/D-*.md`, `docs/DECISIONS.md`) ou en demande une nouvelle, arrête-toi sur ce point : écris une proposition courte (deux options au plus, avec avantages et risques, en français simple) dans la demande de modification et pose la question au propriétaire dans cette conversation. Continue les autres points en attendant.
- Ne touche pas aux réglages de GitHub (protection de branche, alertes, secrets) : ce sont des gestes du propriétaire.
- **Fichiers** : ne modifie que les fichiers attribués à ton chantier (section « Fichiers »). Un fichier « partagé » se modifie seulement dans la zone indiquée, par des changements courts. Si tu dois sortir de ce périmètre, dis-le dans le compte rendu et garde le changement le plus petit possible.
- Données : aucune perte possible des données existantes. Toute évolution de format reste lisible pour les espaces et fichiers déjà créés (essai de compatibilité à l'appui).
- Aucun secret, mot de passe ou clé dans le code ni dans les essais (valeurs d'essai générées).
- Pas de `npm audit fix`.
- Essais : ajoute ou mets à jour les essais de chaque correction, puis lance les contrôles (`npm run typecheck`, `lint`, `lint:boundaries`, `lint:taille`, `lint:docs`) et les essais des modules touchés. La suite Vitest complète tourne sur GitHub à chaque demande : inutile de la refaire en local. Pour un changement visible à l'écran, ajoute ou adapte un parcours `tests/e2e/` et lance-le dans l'application assemblée (`npm run build` puis `node scripts/run-e2e.mjs tests/e2e/<fichier>.spec.ts --trace off`, qui passe par un écran virtuel sous Linux). Une capture ou un essai simulé ne suffit pas.
- Changement visible par la personne qui utilise l'application : une ligne en français simple dans `docs/guide/NOUVEAUTES.md`, à la fin de la section « 0.9.1 — en préparation » (les conflits de cette section seront réglés à l'intégration).
- `docs/STATUS.md` : ne le modifie que si l'état d'un cas d'usage change.
- Relecture : avant de conclure, fais relire ton différentiel complet par un sous-agent Opus 5.6 distinct, qui n'a pas écrit le code (règle de `CLAUDE.md` pour les niveaux 2 et 3 qui touchent aux données, à la sécurité ou à l'architecture). Corrige ce qu'il trouve de fondé.
- Livraison : pousse ta branche et ouvre **une demande de modification en brouillon** vers `main` (titre en français, corps qui suit le modèle du dépôt s'il existe). Ne la fusionne pas : l'intégration est faite par la coordination après relecture.
- Quota : pas d'essai programmé ni récurrent, pas de passage complet répété sans raison, une seule relance d'un contrôle GitHub.
- Numéro de décision : n'en prends pas toi-même ; la coordination les attribue à l'intégration (écris le texte proposé dans la demande).
- Compte rendu final (dans la demande et dans cette conversation), en français simple, sans jargon : constats traités (avec la référence), fichiers modifiés, commandes de vérification lancées et leurs résultats, limites, décisions encore ouvertes, puis les trois lignes de `CLAUDE.md` (niveau, modèle et effort, vérifications).
- Le rapport d'audit complet : https://claude.ai/artifact/2YpPrhq5TbRyQP7FqBY8to (document « Audit complet de Project OS Desktop (version 0.9.1) »). Les textes utiles sont recopiés ci-dessous.

## Constats à traiter

### DSA-01 — Moyenne, effort estimé M

- Constat : À 400 % de zoom (320 px), le tableau de bord et la barre des parties défilent de côté ; Studio et Paramètres sortent de l’écran.
- Preuve relevée (21/12) : Sonde de zoom : barre des parties 539 px pour 320 visibles (revérifié) ; capture 18b regardée.
- Correction proposée par l'expert : Sous 480 px : grille du tableau de bord en une colonne, barre des parties remplacée par un bouton « Parties ». Essai à 320 px.

### DSA-02 — Moyenne, effort estimé M

- Constat : À 200 % de zoom, le premier écran ne montre que l’en-tête et les barres d’outils ; aucune carte du Kanban.
- Preuve relevée (21/12) : Capture 19 regardée ; première carte du tableau de bord à 358 px sur 400.
- Correction proposée par l'expert : Sous 720 px : étapes sur une ligne repliable, outils regroupés sous « Outils », phrases d’aide retirées de la barre.

### DSA-03 — Moyenne, effort estimé S

- Constat : La rubrique ouverte, la partie active et les filtres enfoncés ne se repèrent qu’à une teinte de fond presque invisible.
- Preuve relevée (21/12) : apparence.css:148, 170, 181 ; fond 1,13 à 1,27:1, bordure 1,58:1 (recalculé).
- Correction proposée par l'expert : Trait de 3 px à gauche de la rubrique active, soulignement de la partie active, bordure et coche sur les filtres enfoncés.

### DSA-05 — Moyenne, effort estimé S

- Constat : Kanban, Actions et Planning portent le même titre de fenêtre et aucun titre de rubrique ; le tableau de bord, lui, a deux h1.
- Preuve relevée (21/12) : Sonde revérifiée : title identique sur 4 rubriques, h1 unique sauf au tableau de bord.
- Correction proposée par l'expert : Titre de fenêtre « Rubrique — Projet — Project OS », un h2 visible par rubrique, annonce discrète après un choix du menu.

### DSA-08 — Moyenne, effort estimé M

- Constat : Aucun audit RGAA par une personne, aucun essai avec un lecteur d’écran, aucune déclaration d’accessibilité.
- Preuve relevée (21/12) : docs/STATUS.md:177-180 le dit lui-même.
- Correction proposée par l'expert : Parcours NVDA sous Windows sur 5 gestes, grille RGAA sur 10 écrans, docs/ACCESSIBILITE.md.
- **Note de la coordination** : un essai avec un vrai lecteur d'écran et une déclaration officielle reviennent à une personne. Prépare la grille et le mode d'emploi du parcours NVDA en cinq gestes ; n'écris nulle part que l'application est conforme.

### DSA-12 — Moyenne, effort estimé S

- Constat : En couleurs forcées de Windows, barres d’avancement vides, repères de retard effacés, liens devenus texte simple.
- Preuve relevée (21/12) : Capture 08 regardée ; ecrans.css:43 seule règle générale.
- Correction proposée par l'expert : Sous forced-colors : barres en Highlight, bordure gauche pleine au lieu de l’ombre, liens soulignés.

### ERG-04 — Moyenne, effort estimé M

- Constat : La barre de gauche garde 256 px jusqu’à 720 px de large et ne se masque pas ; au zoom de 150 %, le Kanban montre 2,4 colonnes sur 5.
- Preuve relevée (21/12) : styles.css:706-716 ; sonde c-tailles (tailles.txt) ; captures z150-kanban et t-1024x768-04-kanban.
- Correction proposée par l'expert : Bouton « Masquer le menu » retenu par poste ; repli automatique sous 1200 px de large.
- **Note de la coordination** : le menu du projet et les cinq parties ont été choisis par le propriétaire (D-348, D-443). Le repli change la place, pas le contenu ni l'ordre.

### DSA-04 — Mineure, effort estimé S

- Constat : Des liens d’action placés près d’un texte (« Pourquoi ? », « Changer… », « Modifier mon nom ») ne sont soulignés qu’au survol.
- Preuve relevée (21/12) : styles.css:294-295 ; indigo contre texte 2,82:1 en clair, 2,34:1 en sombre.
- Correction proposée par l'expert : Soulignement permanent de .link-button et .sidebar-link, sauf titres d’éléments en liste.

### DSA-09 — Mineure, effort estimé S

- Constat : Mot de passe trop court à l’accueil : champ non marqué invalide, message affiché deux fois et lu trois fois.
- Preuve relevée (21/12) : ui.tsx:86 ; Welcome.tsx:415-431 ; sonde revérifiée : aria-invalid absent.
- Correction proposée par l'expert : Poser aria-invalid sur l’input ; indicateur de robustesse réduit à « Refusé ».
- **Note de la coordination** : les messages d'erreur ont été revus par la demande 169 : pars du texte de `main`.

### DSA-10 — Mineure, effort estimé S

- Constat : La zone du Gantt prend le focus sans nom, sans rôle et sans contour visible.
- Preuve relevée (21/12) : Sonde 08 : arrêt sur un div de dates, contour absent.
- Correction proposée par l'expert : role=region, aria-label, contour :focus-visible, lien vers le tableau des éléments.

### DSA-11 — Mineure, effort estimé S

- Constat : L’icône calendrier des champs de date garde un contour orange de 2,4:1 ; le champ affiche « dd/mm/yyyy ».
- Preuve relevée (21/12) : Capture 24 regardée ; main.ts:65 force déjà la langue fr, sans effet sur ce texte sous Linux.
- Correction proposée par l'expert : Contour var(--focus) sur ::-webkit-calendar-picker-indicator ; vérifier le format sous Windows, sinon aide « jj/mm/aaaa ».

### DSA-14 — Mineure, effort estimé S

- Constat : Titres sautés (h1 puis h3) sur 5 écrans, tableaux sans titre, légende du RAID nommée sur un div muet.
- Preuve relevée (21/12) : axe : heading-order, empty-table-header ; RaidRiskMatrix.tsx:139.
- Correction proposée par l'expert : h2 de rubrique, caption sr-only, role=group sur la légende.

### DSA-15 — Mineure, effort estimé S

- Constat : Cibles trop petites : boutons radio de 13 px au Planning, liens de 17 à 20 px, commandes des cartes.
- Preuve relevée (21/12) : axe target-size : 22 éléments ; apparence.css:327.
- Correction proposée par l'expert : Boutons à bascule de 32 px ; min-height 24 px sur liens et commandes de carte.

### DSA-16 — Mineure, effort estimé S

- Constat : « Rappels », en haut à droite, n’est atteint qu’après tout le menu de gauche.
- Preuve relevée (21/12) : Sonde 02 : 13e arrêt ; position fixe rendue après la barre latérale.
- Correction proposée par l'expert : Placer le bouton dans le DOM juste après la recherche.

### DSA-17 — Mineure, effort estimé M

- Constat : Parcours au clavier long : 3 arrêts par carte Kanban, 107 dans la galerie des méthodes.
- Preuve relevée (21/12) : Sonde 04 : 44 arrêts pour 8 cartes, 107 pour Méthodes.
- Correction proposée par l'expert : Focus itinérant et flèches dans les grilles ; un seul bouton par carte, le reste sous « Plus ».

### DSA-23 — Mineure, effort estimé M

- Constat : Aucun réglage de taille du texte dans Apparence ; le zoom n’existe que dans le menu Affichage et au clavier.
- Preuve relevée (21/12) : Capture 15 regardée ; main.ts:431-433 ; menu visible (revérifié).
- Correction proposée par l'expert : Choix « Taille du texte » gardé avec le thème ; rappel de Ctrl + + dans l’Aide.

### ERG-18 — Mineure, effort estimé S

- Constat : Un seul raccourci clavier global (Ctrl + K) ; l’Aide n’en liste aucun hors du Gantt.
- Preuve relevée (21/12) : WorkspaceLayout.tsx:166-174 ; GanttView.tsx:829.
- Correction proposée par l'expert : Ajouter N, Ctrl + S et Ctrl + 1 à 5 ; page « Raccourcis » dans l’Aide.
- **Note de la coordination** : vérifie qu'aucun raccourci n'entre en conflit avec la saisie ni avec Windows. Ctrl + S n'a plus de sens dans la fiche d'un élément, où tout s'enregistre seul (D-478).
