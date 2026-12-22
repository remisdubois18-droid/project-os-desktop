# Consigne de chantier — Apparence et cohérence visuelle

Suite de l'audit complet du 21/12/2026. Consigne préparée par la coordination le 22/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `apparence` · vague 3, « Consolider »
- Branche : `claude/audit2112-apparence`, partie de `main` à jour
- Modèle et effort : Opus 5.6, effort moyen. Niveau 2 : toutes les feuilles de style sont touchées, sans changement de données.
- But : Une seule charte, écrite et suivie par le code : peu de tailles de texte, une palette, des dates écrites d'une seule façon.

## Ordre conseillé

1. **Écrire la charte d'abord** (DSA-07) : l'apparence « claire et aérée » choisie par le propriétaire (D-374, D-375) est la référence. La charte la décrit, elle ne la remplace pas.
2. **Tailles et graisses** : ERG-13 et DSA-06 sont le même sujet. Une échelle courte en variables, rien sous 12 px, et un contrôle automatique dans les vérifications du dépôt.
3. **Feuilles de style** : RCI-12 (confié à ce chantier) : un seul fichier de variables, des couches CSS à la place du préfixe `html`. Procède feuille par feuille ; compare des captures avant et après, en clair et en sombre.
4. **Couleurs, icônes, détails** : DSA-18, DSA-13, DSA-19, DSA-21, DSA-22, STU-19, NOV-20.
5. **Dates** : ERG-21, par une seule fonction d'affichage.

Le rangement des feuilles ne doit rien changer à l'écran par lui-même : sépare dans tes envois ce qui range et ce qui change l'apparence.

## Fichiers

Attribués à ce chantier :

- src/renderer/styles.css, apparence.css, relecture.css, ecrans.css, simplicite.css, simplicite-s4.css, l'ordre des imports de `main.tsx`, et les feuilles de style des écrans
- src/renderer/components/icons.tsx, les notifications, la fonction d'affichage des dates
- docs/ergonomie/ (la charte)

Partagés avec un autre chantier (zone limitée) :

- src/renderer/accessibilite.css appartient à Accessibilité : elle doit rester chargée de façon à l'emporter sur l'apparence. Dis dans la demande quelle couche lui est réservée.
- `ItemEditor.tsx` et le Studio : classes et icônes seulement.

À ne pas modifier : src/backend/, src/main/, la logique des écrans.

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

### DSA-06 — Moyenne, effort estimé M

- Constat : Plus de 40 tailles de texte et 9 graisses ; des libellés à 10 px malgré la règle interne « jamais sous 12 px ».
- Preuve relevée (21/12) : grep : 46 déclarations font-size distinctes ; styles.css:607 ; capture 04 regardée.
- Correction proposée par l'expert : Échelle de 6 tailles et 3 graisses en jetons, plancher de 12 px contrôlé par stylelint.

### DSA-07 — Moyenne, effort estimé L

- Constat : La charte citée par le code (docs/ergonomie/CHARTE.md) n’existe pas ; espacements en pixels, six feuilles qui se surchargent.
- Preuve relevée (21/12) : styles.css:11, 88, 100 et icons.tsx:7 ; fichier absent du dépôt et de l’historique.
- Correction proposée par l'expert : Rédiger la charte (jetons, composants, états) ; couches CSS @layer au lieu du préfixe html.
- **Note de la coordination** : ce sont les couches CSS qui comptent, pas leur nombre. N'introduis aucun outil ni composant nouveau sans l'avoir évalué (licence, taille).

### ERG-13 — Moyenne, effort estimé M

- Constat : 24 tailles de texte relevées, de 9,9 à 28 px ; 697 textes sur 4 787 font moins de 12 px.
- Preuve relevée (21/12) : mesures.jsonl (88 écrans), total recalculé ; styles.css (51 règles de taille).
- Correction proposée par l'expert : Échelle de 5 tailles dans les variables du thème (12, 14, 16, 20, 24 px) ; rien sous 12 px.

### RCI-12 — Mineure, effort estimé M

- Constat : Sept feuilles de style empilées par lot, priorité forcée par un préfixe html et variables de thème en double.
- Preuve relevée (21/12) : main.tsx:4-16 ; apparence.css : 136 règles préfixées html ; search-s8.css:14 emploie --muted-text non définie.
- Correction proposée par l'expert : Un seul fichier de variables ; couches CSS au lieu du préfixe html ; fusion des feuilles de lot.

### DSA-13 — Mineure, effort estimé S

- Constat : Le même rouge signifie priorité haute, retard et, dans le Gantt, chemin critique.
- Preuve relevée (21/12) : apparence.css:221 ; capture 04 regardée (A-6).
- Correction proposée par l'expert : Rouge réservé au retard et au blocage ; priorité en pastille neutre avec icône.
- **Note de la coordination** : changer le sens d'une couleur se voit partout. Vérifie ce que dit D-374 ; si la charte actuelle réserve déjà le rouge, corrige ; sinon propose au propriétaire, avec une capture avant et après.

### DSA-18 — Mineure, effort estimé S

- Constat : Bleus de repli hors palette à côté de l’indigo ; deux jetons utilisés mais jamais définis.
- Preuve relevée (21/12) : kanban-select.css:5, search.css:12, board-models.css:7 ; search-s8.css:14 ; NativeMergePanel.tsx:290.
- Correction proposée par l'expert : Définir --accent en clair ; définir ou remplacer --muted-text et --color-warning.

### DSA-19 — Mineure, effort estimé S

- Constat : Deux systèmes d’icônes mêlés (lucide et caractères ▸ ▾ ✓ ⌕) ; aucune icône dans le menu du projet.
- Preuve relevée (21/12) : grep : 25 caractères Unicode ; simplicite-s4.css:7-8 ; captures 06 et 02.
- Correction proposée par l'expert : Ajouter Search, ChevronRight, Check… dans icons.tsx et remplacer les caractères.

### DSA-21 — Mineure, effort estimé S

- Constat : Fiche d’un élément : colonne de droite tassée, boutons désactivés pâles sans raison donnée.
- Preuve relevée (21/12) : Capture 20 regardée ; styles.css:286 (opacité 0,55).
- Correction proposée par l'expert : Écart de 16 px entre sections ; style désactivé dédié avec aide reliée par aria-describedby.

### DSA-22 — Mineure, effort estimé S

- Constat : Frise du planning : titres des barres posés sur des hachures, noms coupés, bouton d’export dans la grille.
- Preuve relevée (21/12) : Capture 11 regardée.
- Correction proposée par l'expert : Fond plein sous le texte des barres ; colonne des noms élargie ; export rangé dans « Exporter… ».

### ERG-21 — Mineure, effort estimé S

- Constat : Dates écrites de quatre façons : 20/12/2026, 18 décembre 2026, 21/12/2026 02:19 et « dd/mm/yyyy » dans les champs.
- Preuve relevée (21/12) : Captures b-ma-journee-mon-travail, g10-rappels et g07 ; parcours.txt.
- Correction proposée par l'expert : Une seule fonction d’affichage des dates ; champ de date en « jj/mm/aaaa ».
- **Note de la coordination** : « jj/mm/aaaa » dans un champ dépend du système : vérifie ce que montre Windows avant de conclure.

### NOV-20 — Mineure, effort estimé S

- Constat : Les notifications empilées recouvrent la colonne droite de la fiche ouverte.
- Preuve relevée (21/12) : Capture 20-fiche-action.
- Correction proposée par l'expert : Fermeture seule après 4 s, une seule à la fois, hors des champs.
- **Note de la coordination** : les notifications ont été placées hors du pied des fenêtres (D-423) : garde ce comportement et son essai. Une notification qui porte une action « Annuler » ne disparaît pas en 4 secondes.

### STU-19 — Mineure, effort estimé S

- Constat : « Enregistrer le brouillon » et « Publier… » sont tous deux en bleu principal.
- Preuve relevée (21/12) : Capture s3-04.
- Correction proposée par l'expert : Un seul bouton principal selon l’état du brouillon.
