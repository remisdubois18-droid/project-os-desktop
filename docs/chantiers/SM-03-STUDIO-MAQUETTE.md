# SM-03-STUDIO-MAQUETTE — Maquette cliquable finale du parcours du Studio

- **Branche** : `claude/sm-03-studio-maquette` (depuis la tête de `claude/scr-integration` ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `SM-03-STUDIO-MAQUETTE` (lot SM-03 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, section « SM-03 », critères (1) à (11)).
- **UC** : aucun UC construit (§59, étape E de la mission). La maquette n'est ni construite ni livrée avec le produit.
- **Décisions** : D-133, D-139 (réponses du propriétaire : deux niveaux de point, « Statut », pas de méthode DSI, migration par décision du chef de projet), D-141 (`docs/studio/phase0/COHERENCE_V2.md`).
- **Estimation** : 8 à 15 $ [H]. Documents seulement.

## Mission

**Étape 0** : SHA ; lis la section SM-03 du plan, `docs/studio/STUDIO_PARCOURS.md`, `COHERENCE_V2.md` et la maquette `docs/studio/maquette/studio-maquette.html` ; écris au journal, critère par critère (1) à (11), ce qui est déjà vrai et ce qui manque (preuve : recherche de texte, ou Playwright déjà installé : `require('playwright')`, `chromium.launch()`).

**Étape 1** : corrige la maquette pour remplir les onze critères ; textes repris de `STUDIO_PARCOURS.md` ; aucune garantie que le produit ne tient pas ; aucun mot interdit (§4), aucune méthode DSI ni structure, aucune « Expression du besoin » ; exemple neutre « Méthode Atelier ».

**Étape 2 — preuve** : un script de contrôle hors suite (Playwright) qui suit les 14 flèches du §60 au clic, mesure l'absence d'erreur de console et de défilement horizontal à 400 px et 1280 px, en thème clair et sombre, `compatMode` « CSS1Compat », et compte les 7 boutons du Test A ; les scripts de la page s'analysent (`new Function`). Rends les résultats au journal. ORCH publie ensuite la page (sans doctype, contrat des pages publiées) : ne publie rien toi-même.

## Fichiers attribués (seuls modifiables)

- `docs/studio/maquette/studio-maquette.html`.
- `docs/studio/STUDIO_PARCOURS.md` (uniquement si un texte d'écran doit être aligné sur la maquette ; documents du Studio, SM-01 clos ; passage accordé le 2026-11-04 par ORCH).
- Nouveau : `docs/studio/maquette/controle-maquette.cjs` (script de contrôle hors suite).
- `docs/chantiers/SM-03-STUDIO-MAQUETTE.md` (cette fiche).

## Journal

(Une ligne par étape.)

2026-11-04 — **Accord d'ORCH avant lancement** (D-144, demande du propriétaire « lance aussi les lots du Studio qui sont prêts »). Enchaîne SANS demander de validation ; arrête-toi à la fin prouvée et poussée. D'autres lots tournent en parallèle sur d'autres fichiers (CAL-b, SM-02, SM-05, MAJ-DEPENDANCES-SECURITE) : n'y touche pas. Pousse souvent : la machine peut redémarrer.

2026-11-04 — **Étape 0** (SM-03, session ouverte sur la tête de `claude/scr-integration` = `b00b14e924b3369281c5ac43bd89710dce0e2799`, branche `claude/sm-03-studio-maquette` créée à ce SHA ; `npm ci --ignore-scripts` fait). Lu : fiche, section SM-03 du plan, D-139, `STUDIO_PARCOURS.md`, `COHERENCE_V2.md`, maquette (229 368 octets, une seule balise `<script>`). État **avant correction**, critère par critère, mesuré par recherche de texte sur le fichier et par Playwright (premier jet du script de contrôle) :
- (1) 14 flèches : **13 sur 14 vraies** au clic ; la flèche 1 (Studio → Nouvelle méthode) n'a pas de clic : le bandeau « Créer une méthode » est sur le même écran (écart de lecture, voir Limites). 
- (2) bandeau : vrai sur les 18 écrans, deux comptes. (3) ni « http », « fetch( » ni « <script src » : vrai (0 occurrence). (4) « Aller au contenu » premier arrêt, flèches, Alt + flèches (« Étape déplacée en position 3 sur 4 »), Échap rend le focus, gravité en icône + mot : vrai. (5) lecture seule : boutons absents, aucun champ grisé : vrai. 
- (6) **faux sur deux points** : le titre « Garanties » de l'écran de changement de version (E16) et « aucune règle inventée » (« règle » seul) dans la note de revue d'E09 ; aucun mot interdit (§4) sinon, aucune méthode DSI ni structure, aucune « Expression du besoin ». (7) vrai : le fichier n'est cité que par des documents, aucun fichier de construction. (8) vrai : « CSS1Compat ». 
- (9) Test A : 7 boutons comptés, vrai ; **défaut** : un « Suivant » refusé (nom vide) était compté (8 clics lus pour un parcours qui n'avançait pas), contraire à la règle de compte du parcours. (10) vrai : texte exact d'E09 (six lignes), E11, point « pour information », méthode vide, motif d'archivage. (11) vrai : textes d'export et de changement de version conformes à `STUDIO_PARCOURS.md`, aucune copie de sécurité promise.
2026-11-04 — **Étape 1** (fichier modifié : `studio-maquette.html`, +9 −3 lignes) : titre « Garanties » → « Ce qui est gardé » ; « aucune règle inventée » → « aucun exemple inventé » ; un clic refusé de l'assistant (« Suivant », « Créer et essayer ma méthode ») ne compte plus au Test A (le compteur est rendu à sa valeur et réaffiché). `STUDIO_PARCOURS.md` : aucun texte d'écran à aligner, non modifié.
2026-11-04 — **Étape 2, preuve** : `docs/studio/maquette/controle-maquette.cjs` (hors suite, Playwright, `chromium.launch()` sans option, maquette ouverte par `file://`, aucun réseau). Commande : `node docs/studio/maquette/controle-maquette.cjs` ; sortie 0 si tout passe. **Résultat vérifié (Linux, Chromium de la machine) : 168 vérifications réussies, 0 échec.** Détail : scripts de la page analysés par `new Function` ; ni `http`, `fetch(` ni `<script src` ; **quatre configurations** (clair et sombre × 400 px et 1280 px), chacune : `compatMode` « CSS1Compat », aucune erreur ni avertissement de console (18 écrans et parcours), aucun défilement horizontal (premier écran, 18 écrans × 2 comptes, fin du parcours), bandeau exact visible sur 18 écrans × 2 comptes ; **les 14 flèches du §60 au clic** (parcours continu par les vrais boutons, sans le fil de la maquette : assistant pages 2 à 7, essai, vérification, publication 1.0.0, nouveau projet, nouvelle version 1.1.0 publiée, projet A resté en 1.0.0, changement de version) ; **Test A : 7 boutons comptés**, « malgré 4 points à vérifier », carte publiée 5 étapes, 2 points, 3 documents, remplissage d'exemple non compté, « Suivant » refusé non compté, arrêt (« interrompu ») en quittant par le menu ; clavier (premier arrêt, flèches, Alt + flèches et annonce, Échap) ; lecture seule (aucun champ grisé, boutons de publication, d'archivage, d'import et d'édition absents, « Utiliser » et « Exporter la version… » présents) ; E09 six lignes exactes, 6 puis 5 problèmes après correction, E11 (bouton désactivé avec bloquant ; « malgré 5 points à vérifier »), point « pour information » accepté hors sortie et refusé comme sortie, « obligatoire » refuse le passage, méthode vide bloquante, motif d'archivage, texte d'export v1 ; texte rendu de 18 écrans × 2 comptes sans mot interdit ni « règle » seul. **Le script sait échouer** : 4 modifications de la maquette (bandeau changé, « Aller au contenu » renommé, mot interdit ajouté, bandeau caché) ont fait échouer 4, 4, 1 et 4 vérifications, chacune sur le bon critère.

2026-11-04 — **Intégration et clôture par ORCH (D-148)** : vérification sur le produit assemblé : typecheck, frontières, chevauchements verts ; vitest complet (seul échec permanent `formats-matrix`) ; aucun fichier de `src/` modifié, e2e complet non rejoué (produit inchangé). Report de D-145 dans la maquette : SM-03B. Chantier clos.

## Demandes au coordinateur

## Limites

- **Flèche 1 du §60** (Studio → Nouvelle méthode) : le bandeau « Créer une méthode » est sur l'écran du Studio ; le script vérifie sa présence, ses quatre chemins et sa visibilité, pas un clic. Une lecture stricte voudrait un bouton ; non ajouté (hors du croquis d'E01).
- **Rien relu par une personne** : la relecture humaine de la maquette (§59, étape E) reste à faire ; le script ne juge ni la clarté des phrases ni l'absence d'« exemple inventé » (critère 6, lu à la main : rien trouvé, hors dates d'historique de l'exemple du projet A, non définies par `STUDIO_PARCOURS.md`).
- Mesuré dans un seul navigateur (Chromium, Linux) ; ni Firefox, ni Windows, ni lecteur d'écran, ni 1024×640 / 1366×768 (lots d'écran). Les 4 modifications d'essai du script sont des essais de sensibilité, pas une preuve de couverture complète.
- « Rien n'est perdu » (E16) reprend le texte du parcours ; il n'est vrai dans le produit qu'avec SM-06 (M1 : date prévue omise de l'instantané) ; la maquette le dit dans sa note de revue.
- Publication de la page : non faite (ORCH).

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». La maquette est une maquette : jamais présentée comme une fonction du produit. Restitution : critères vérifiés et comment, limites.
