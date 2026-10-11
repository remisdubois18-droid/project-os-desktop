# Recette humaine du lot UI — checklist exécutable

| | |
|---|---|
| Source | Section 5 « Recette prévue » du cahier `docs/ergonomie/LOT_UI_INTUITIF_2026-10-11.md` (scénarios R01–R16 repris à l'identique) |
| Assemblage | branche `devin/ui-tranche-d` (tranches A–C du lot UI + tranche D, CH-76) |
| Statut | **Préparée, non exécutée.** Chaque scénario se termine par un constat à remplir par la personne qui recette ; aucun résultat n'est préjugé. |
| Ce qu'elle n'est pas | Ni une validation WCAG, ni un test d'utilisabilité (« Mesurer l'intuitivité » reste une étape séparée du cahier), ni la recette Windows complète du produit (`docs/VERIFICATION_WINDOWS.md`). |

## 0. Préparer l'essai (à faire une fois)

1. **Jamais les espaces personnels.** Profils et espaces de test uniquement : le lanceur place déjà le profil et
   les espaces sous `.git/devin-local/` (`.git/devin-local/profil`, `.git/devin-local/espaces`). Si vous lancez
   l'application autrement, fixez `PROJECT_OS_USER_DATA` et `PROJECT_OS_WORKSPACES_DIR` vers un dossier de test
   sous `.git/devin-local/`. Ne jamais supprimer `.git/devin-local/espaces` : il peut contenir du travail de test
   persistant.
2. Construire puis lancer l'application assemblée (`npm.cmd run build`, puis `DEVIN-LANCER.cmd` ou
   `node dist/main/main.js` avec les variables ci-dessus). Vérifier que la fenêtre s'ouvre sur un profil de test.
3. Fenêtre de référence : bureau 1366×768, zoom 100 % sauf mention contraire d'un scénario.
4. Pour chaque scénario : cocher **Conforme** ou **Écart**, noter le constat exact (message, capture éventuelle).
   Un constat vide vaut « non exécuté ».

## 1. Scénarios R01–R16

### R01 — Sans serveur/IA : méthode simple, projet, action

> Attendu (cahier) : **choix clair, un objet, prochaine étape.**

- Prérequis : aucun — l'application ne doit demander ni serveur, ni compte, ni IA.
- Étapes :
  1. Créer un espace de test (nom + dossier sous `.git/devin-local/espaces`).
  2. Au panneau « Choisissez votre menu », choisir « Décider plus tard » puis **Nouveau projet** → méthode simple →
     nom → **Créer le projet**.
  3. Sur le tableau de bord vide, suivre « Commencez par » : créer une action (titre + échéance).
- Constat : le choix de la méthode est-il clair ? Un seul objet créé ? La prochaine étape est-elle proposée ?
  ☐ Conforme ☐ Écart — note : ______

### R02 — Personnalisée, requis, cinq niveaux, vue mixte

> Attendu : **requis/labels respectés, aucun seuil imposé.**

- Prérequis : une méthode personnalisée (copie de la méthode simple adaptée dans « Méthodes », ou méthode
  d'exemple importée : champ de fiche obligatoire, cotation à cinq niveaux, une vue mixte).
- Étapes :
  1. Créer un projet sur cette méthode : l'assistant nomme-t-il les champs obligatoires (et pas « seul le nom ») ?
  2. Ouvrir une fiche d'élément : les libellés sont ceux de la méthode ; la cotation montre les cinq niveaux dans
     l'ordre de la méthode.
  3. Vérifier qu'aucun seuil ni couleur « universel » n'est imposé (les seuils affichés sont ceux de la méthode).
- Constat : ☐ Conforme ☐ Écart — note : ______

### R03 — Saisie → fond/Échap/Annuler/rubrique/espace/fermeture application

> Attendu : **protection ; absence = défaut bloquant de tranche.**

- Prérequis : un projet ouvert.
- Étapes :
  1. Ouvrir une fiche, modifier un champ sans enregistrer.
  2. Tenter successivement : clic sur le fond du dialogue ; **Échap** ; **Annuler** ; changer de rubrique
     (menu latéral) ; « Changer d'espace ».
  3. À chaque tentative : une **confirmation explicite** doit demander de quitter ou rester — jamais de fermeture
     silencieuse avec perte. La confirmation est **binaire** (quitter / rester) : elle ne propose pas « enregistrer ».
  4. Fermeture de l'application pendant une saisie : voir la limite L5 ci-dessous.
- Constat : protection présente à **chaque** chemin testé ? (l'absence sur un seul est un défaut bloquant)
  ☐ Conforme ☐ Écart — note : ______

### R04 — Invalide/refus/conflit

> Attendu : **saisie gardée, erreur/focus utiles, aucun faux succès.**

- Étapes :
  1. Soumettre un formulaire avec un champ obligatoire vide : le message nomme le champ, le focus va à l'erreur,
     la saisie est conservée.
  2. Tenter une transition de statut refusée par la méthode : la raison est affichée (« Selon la version
     enregistrée : » en cours de saisie), rien n'est enregistré silencieusement, aucun message de succès.
- Constat : ☐ Conforme ☐ Écart — note : ______

### R05 — Clavier/onglets/replis/confirmation

> Attendu : **focus logique, cachés ignorés.**

- Étapes :
  1. Au clavier seul : Tab/Shift+Tab à travers un dialogue ouvert — l'ordre est logique, le focus est visible.
  2. Ouvrir les onglets du projet au clavier (flèches gauche/droite entre onglets — un seul onglet dans la
     tabulation, les autres atteints par les flèches).
  3. Ouvrir un repli (par exemple « Détails par projet » du portefeuille, « Aperçu des rubriques » du panneau de
     premier lancement) : les éléments cachés ne prennent pas le focus tant que le repli est fermé.
  4. Échap sur un dialogue : la demande de confirmation prend le focus.
- Constat : ☐ Conforme ☐ Écart — note : ______

### R06 — Créer Liste, modifier Kanban, lire Planning/Calendrier

> Attendu : **même identité/valeurs, filtre/source conservés.**

- Étapes :
  1. Créer une action dans la vue Liste (famille **Travail**) ; noter sa référence (A-N).
  2. La déplacer dans le Kanban : même référence, mêmes valeurs.
  3. La lire dans Planning et Calendrier : même identité, échéance cohérente, marque « En retard » le cas échéant.
  4. Filtrer la liste, ouvrir la fiche, fermer : le filtre est conservé dans la session (repère UI-10 — voir L6).
- Constat : ☐ Conforme ☐ Écart — note : ______

### R07 — 25 retards et 25 décisions

> Attendu : **tous atteignables ; total/périmètre clairs.**

- Prérequis : un espace de test avec ≥ 25 éléments en retard et ≥ 25 décisions en attente (sur un ou deux
  projets — créer en masse est accepté, l'essai mesure l'écran, pas la saisie).
- Étapes :
  1. « Mon travail » : chaque encart tronque à douze lignes et propose « Voir les N éléments ».
  2. Ouvrir le dialogue : **tous** les éléments sont listés (faites défiler jusqu'au bout) ; le périmètre est
     rappelé ; le total « N éléments » est exact.
  3. Rechercher par référence, titre et projet ; filtrer par projet ; vérifier « N éléments affichés sur M » ;
     « Réinitialiser les filtres » rend la liste entière.
  4. Recherche sans résultat : « Aucun élément ne correspond aux filtres. » — distinct du vide réel.
  5. Ouvrir un élément depuis la liste : le dialogue se ferme, la fiche s'ouvre dans son projet.
- Constat : ☐ Conforme ☐ Écart — note : ______

### R08 — Lecteur/valideur/partiel, compte changé en chargement

> Attendu : **aucune donnée précédente ou refus dû au rendu.**

- Prérequis : un espace d'équipe de test avec plusieurs comptes aux droits différents (lecteur, valideur,
  périmètre partiel) — la préparation de cet espace fait partie du constat si elle est bloquante.
- Étapes :
  1. Ouvrir successivement avec chaque compte : les rubriques et actions suivent les droits réels ; un accès
     refusé est expliqué, pas un écran vide muet.
  2. Changer de compte pendant qu'une page charge : aucune donnée du compte précédent ne s'affiche, aucun refus
     inscrit au Journal pour une simple lecture abandonnée.
- Constat : ☐ Conforme ☐ Écart — note : ______

### R09 — Copie/méthode inconnue/invité/point absent

> Attendu : **lecture seule ; périmètre exact.**

- Étapes :
  1. Ouvrir une copie de projet (invité) : lecture seule affichée ; le périmètre montré est exactement celui
     transmis (réunion zonée avec compte rendu remis, éléments produits lisibles).
  2. Projet dont la méthode est inconnue : l'écran le dit et reste en lecture.
  3. Point de synchronisation absent : la limite est annoncée, pas un échec silencieux.
- Constat : ☐ Conforme ☐ Écart — note : ______

### R10 — Aide hors ligne pendant saisie

> Attendu : **pertinente ; saisie/focus conservés.**

- Étapes :
  1. Dans une fiche d'élément avec champs de risque ou de budget, commencer une saisie non enregistrée.
  2. Ouvrir **Comprendre les champs** : le dialogue s'ouvre **par-dessus** la fiche (pas de navigation) ;
     les libellés et rôles nommés sont ceux de la méthode ; l'exemple générique est marqué « Exemple ».
  3. Refermer : la saisie et le focus sont conservés.
  4. Couper le réseau : l'aide reste fonctionnelle (contenu hors ligne).
- Constat : ☐ Conforme ☐ Écart — note : ______

### R11 — Réunion manuelle, notes, valider action

> Attendu : **suites liées, action dans Travail.**

- Étapes :
  1. Planifier une réunion (famille **Réunions**) : les trois zones « Avant — préparation »,
     « Pendant — notes », « Après — compte rendu et suites » sont nommées.
  2. Saisir participants et notes (zone Pendant) ; proposer une action sur un point.
  3. Publier le compte rendu (zone Après), examiner la proposition : **Accepter**.
  4. Vérifier : l'action acceptée apparaît dans les vues de la famille **Travail** sous sa référence, et la
     suite est liée à la réunion.
- Constat : ☐ Conforme ☐ Écart — note : ______

### R12 — 30 projets/recherche/totaux mixtes/dépendance limitée

> Attendu : **filtrage/exclusions/source exacts.**

- Prérequis : ~30 projets de test (méthodes variées ; certains clôturés/archivés pour les exclusions).
- Étapes :
  1. **Portefeuille** → Indicateurs : la synthèse « Priorités par projet » vient en premier (5 colonnes).
  2. Rechercher par nom et code ; cocher des filtres de signal ; le compteur « N projets affichés sur M » est
     exact ; « Réinitialiser » rend tout.
  3. Les totaux du portefeuille affichent leur périmètre (« … projets retenus par le filtre du portefeuille
     (actifs / actifs, clôturés et archivés) ») ; les exclusions sont comptées à part ; la recherche ne modifie
     pas les totaux.
  4. Un indicateur sans objet dit « Non applicable » avec l'explication ; chaque valeur ouvre le **projet
     source** sur le bon onglet.
  5. Dépendance dont la cible est limitée : l'élément masqué est dit sans fuite de contenu.
- Constat : ☐ Conforme ☐ Écart — note : ______

### R13 — Document/version/convertisseur absent/export existant

> Attendu : **action réelle, limite, remplacement confirmé.**

- Prérequis : un projet avec un type documentaire (méthode d'exemple) et un modèle publié.
- Étapes :
  1. Générer un document ; ouvrir la version dans l'éditeur du poste ; revenir : la modification externe est
     proposée en nouvelle version.
  2. Convertisseur absent (poste sans LibreOffice) : « Aperçu fidèle (PDF) » / « Exporter en PDF… » affichent le
     refus tel quel ; rien n'est écrit ; l'état « aucun » est visible dans « Formats pris en charge ».
  3. Exporter vers un fichier existant : le remplacement est **confirmé** avant d'écraser.
  4. Version passée : « Consulter » l'ouvre en lecture seule ; « validée », « altérée », origine et provenance
     restent lisibles (voir cahier UI-15 pour le détail attendu).
- Constat : ☐ Conforme ☐ Écart — note : ______

### R14 — Taille/zoom UI-12, textes/tableaux longs

> Attendu : **commandes/avertissements accessibles.**

- Étapes (combiner avec la section 2 ci-dessous) :
  1. Fenêtre réduite (< ~720 px) : la barre latérale se replie derrière **Menu ▾** ; Échap/voile replient.
  2. Zoom 150 % puis 200 % : les commandes et avertissements restent atteignables ; le texte n'est pas
     rapetissé ; les tableaux défilent dans leur cadre.
  3. Textes longs et tableaux larges : défilement dans le cadre du tableau, repères figés lisibles.
- Constat : ☐ Conforme ☐ Écart — note : ______

### R15 — Sauvegarder, fermer, rouvrir profil test

> Attendu : **données persistantes ; filtres session non promis.**

- Étapes :
  1. Créer projet + éléments ; définir un filtre de vue et un sous-onglet ; quitter l'application proprement.
  2. Rouvrir le **même** profil de test : données et historique présents ; le projet rouvre sur son état stable.
  3. Vérifier que les repères de session (dernier sous-onglet, filtre de vue) ne sont **pas** restaurés après un
     arrêt complet — ils ne sont promis que pour la session (voir L6).
  4. Sans choix de menu enregistré, le panneau de premier lancement réapparaît (voir L4).
- Constat : ☐ Conforme ☐ Écart — note : ______

### R16 — Types/frontières/chevauchements/tests/e2e après intégration

> Attendu : **résultats exacts sans échec masqué.**

- Étapes (à exécuter dans le dépôt, environnement de l'agent) :
  1. `npx.cmd tsc -p tsconfig.web.json` → 0 erreur.
  2. `node scripts/check-boundaries.mjs` → conforme.
  3. `node scripts/check-overlaps.mjs --statique` → conforme (ou signaux expliqués un à un).
  4. `npx.cmd vitest run tests/unit-web` → tous réussis, aucun retiré ni affaibli.
  5. `node scripts/run-e2e.mjs ux-mon-travail-liste` → réussi sur l'application construite.
- Constat : ☐ Conforme ☐ Écart — note : ______

## 2. Limites visuelles à inspecter explicitement

| # | Point à inspecter | Constat attendu |
|---|---|---|
| L1 | Fenêtre 1366×768 | Toutes les commandes et avertissements restent atteignables ; rien n'est tronqué hors cadre. |
| L2 | Zoom 150 % puis 200 % | Texte lisible (pas rapetissé), défilements dans les cadres prévus, commandes accessibles. |
| L3 | Fenêtre ~320 px (reflow) | Contenu utilisable sans défilement horizontal de la page ; le menu replié **Menu ▾** suffit. |
| L4 | Panneau de premier lancement | Aperçus **repliés par défaut** (hauteur ~200 px mesurée : 189 px) ; « Décider plus tard » ne persiste rien — **le panneau réapparaît à la prochaine ouverture** tant qu'aucun choix n'est enregistré ; « Essentiel » marqué « Conseillé pour débuter ». |
| L5 | Fermeture native de la fenêtre | **Non couverte par la recette e2e** : la garde de sortie s'exerce dans le rendu ; la fermeture native (croix de la fenêtre) est un point à constater à la main — un dialogue natif de sauvegarde n'est pas promis. |
| L6 | Repères de session | Dernier sous-onglet et options de vue repris dans la session ; **non persistants après un arrêt complet** — c'est le comportement promis, pas un défaut. Effacés aussi au changement de projet ou de compte. |
| L7 | Confirmation de sortie | **Binaire** (quitter / rester) — l'ancien dialogue à trois boutons (« enregistrer » inclus) n'est plus le comportement de référence : ne pas le réclamer comme écart. |
| L8 | Cibles tactiles | Les boutons principaux gardent une cible d'environ 24–36 px (barre latérale, onglets, boutons de fiche) — mesure à l'œil/règle, pas de certification. |
| L9 | Aperçus UI-08 compacts | Chaque modèle du panneau tient sur une ligne ; l'aperçu s'ouvre au clic (« Aperçu des rubriques ») et reflète les droits réels — vérifier qu'un clic montre bien les rubriques du modèle. |

## 3. Restitution attendue

Pour chaque scénario et chaque limite : **Conforme / Écart / Non exécuté**, avec le constat exact (message relevé,
capture). Les résultats se séparent en **réussis / échoués / ignorés / non exécutés** — aucun échec n'est masqué en
retirant un scénario. Consigner la version (`git rev-parse --short HEAD`), l'OS, la fenêtre et le zoom utilisés.
La recette est humaine : elle constate, elle ne valide pas au nom du produit.
