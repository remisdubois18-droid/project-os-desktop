# SM-01-STUDIO-COORDINATION — Documents du Studio cohérents et à jour des réponses du propriétaire

- **Branche** : `claude/sm-01-studio-coordination` (depuis la tête de `claude/scr-integration` ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `SM-01-STUDIO-COORDINATION` (lot SM-01 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, partie documents ; la partie registre reste à ORCH).
- **UC** : aucun UC construit ; documents de conception du Studio de méthodes (UC-04, UC-07 à UC-14 par la suite).
- **Décisions** : D-133 (mission, `docs/studio/MISSION_STUDIO.md`), **D-139 (réponses du propriétaire du 2026-11-04 aux 8 questions, elles priment sur tout)**, D-136 (3), D-132, D-64, D-66/D-69, D-60 (14), D-61, REV-ST-1 à 3, Q-STU-*.
- **Estimation** : 10 à 20 $ [H]. Documents seulement, aucun code.

## Contexte

La Phase 0 a produit six documents (`docs/studio/STUDIO_*.md`), l'arbitrage (`docs/studio/phase0/ARBITRAGE.md`), le contrôle de cohérence (`docs/studio/phase0/COHERENCE_V1.md` : verdict « cohérence partielle », 24 incohérences dont B3 bloquante, 9 exigences non couvertes) et une maquette (`docs/studio/maquette/studio-maquette.html`, publiée en page privée par ORCH). Les preuves sont dans `docs/studio/phase0/sondes/`. Les brouillons v0 (`docs/studio/brouillons-phase0/`) sont remplacés.

Le propriétaire a répondu aux 8 questions (D-139, fin de `COHERENCE_V1.md`). Trois réponses changent le plan :

1. **Q-VALIDATIONS** : « obligatoire » = « bloquant ». Deux niveaux : « pour information » et « obligatoire » ; l'exception justifiée reste un réglage de chaque point.
2. **Q-MIGRATION** : pas de mention automatique « sans objet ». Avant le changement de version, la liste des éléments nouveaux restés derrière le projet est montrée ; **pour chacun, le chef de projet choisit** « à compléter » (l'élément devient attendu) ou « non applicable : projet géré sous la version x.x », **validé par lui** (nom, date, trace).
3. **Q-DSI** : **aucune méthode DSI ni mention de la structure dans l'outil** ; la compétence « methodo-projet » n'est pas une source. Méthodes de référence livrées, dans cet ordre : **PRINCE2 7, PMBOK 8, Scrum, Kanban, Cycle en V, AgilePM, ITIL, SAFe, MSP, MoP**. Six existent déjà en partie (`src/core/methods/library/` : « Étapes contrôlées (inspirée de PRINCE2®) », « Management de projet (inspirée du PMBOK® Guide) », « Scrum : itérations courtes », « Kanban : flux continu », « Cycle en V », « Services et changements (inspirée d'ITIL®) ») ; AgilePM, SAFe, MSP et MoP sont à construire ; « Agile itératif » et « Hybride » restent (aucune suppression, §49, D-64 ; lecture d'ORCH à confirmer).

## Mission

**Étape 0** (aucune modification) : SHA ; lis la mission, D-139, `COHERENCE_V1.md` en entier, `ARBITRAGE.md`, les six documents ; écris au journal la liste de ce que tu vas changer.

**Étape 1 — réponses du propriétaire** : intègre D-139 dans les six documents, `ARBITRAGE.md` et la maquette (le mot « Statut » seul pour les états d'une carte ; « État » pour la colonne des versions de méthode) : modèle de données, règles du moteur, lots, critères d'acceptation, parcours, textes d'écran, questions (retirer les questions répondues, garder la trace des réponses).

**Étape 2 — méthodes de référence** : remplace les lots SM-31 et SM-32 (méthode DSI) par des lots « méthodes de référence » : (a) mise à niveau des six existantes vers les éditions demandées (PRINCE2 7, PMBOK 8) et au nouveau format quand il sert ; (b) AgilePM et SAFe neufs ; (c) MSP et MoP, qui demandent un niveau **programme** et **portefeuille** : relève dans le code ce qui existe (portefeuille, `portfolio/**`, dépendances entre projets) et écris un lot d'étude avant tout lot de construction. Règles de propriété intellectuelle (§9, CLAUDE.md) : contenu rédigé par nous, jamais copié d'un manuel ; marques citées selon Q-STU-1 (« Mention tout de suite », « inspirée de … ® ») ; licence de chaque source consultée écrite (par exemple le Scrum Guide sous CC BY-SA 4.0 : attribution) ; aucune source payante reproduite. La **non-régression** (§38) porte sur les 19 méthodes fournies (lot SM-02), plus sur une méthode DSI.

**Étape 3 — cohérence** : corrige B3 (une seule situation d'exemple E09, un seul comptage, une seule forme de texte, identiques dans le plan, le parcours et la maquette), les incohérences non bloquantes et les exigences non couvertes de `COHERENCE_V1.md` (ou écris « reporté, raison ») ; une seule légende ; une seule écriture des repères ; tailles des documents tenues (budgets de `ARBITRAGE.md`) ; la matrice §1 à §63 dans `STUDIO_DEVELOPMENT_STATUS.md` (exigence → lot → essai ou « reporté, raison »). La maquette : doctype et charset dans la copie du dépôt, export laissé au compte en lecture seule (D-133), import retiré au compte qui ne l'a pas, contrat de page conservé (la version publiée n'a pas de doctype).

**Étape 4 — contrôle** : refais le contrôle de cohérence des quatre éléments (§59) avec une relecture indépendante (un agent qui cherche à réfuter), et écris `docs/studio/phase0/COHERENCE_V2.md` (verdict, incohérences restantes, ce qui part). Un verdict « cohérence atteinte » seulement s'il ne reste aucune incohérence bloquante.

## Fichiers attribués (seuls modifiables)

- `docs/studio/STUDIO_CURRENT_STATE.md`, `docs/studio/STUDIO_TARGET_ARCHITECTURE.md`, `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, `docs/studio/STUDIO_PARCOURS.md`, `docs/studio/STUDIO_DEVELOPMENT_STATUS.md`, `docs/studio/STUDIO_ARCHITECTURE.md`.
- `docs/studio/phase0/ARBITRAGE.md` ; nouveau `docs/studio/phase0/COHERENCE_V2.md`.
- `docs/studio/maquette/studio-maquette.html`.
- `docs/studio/brouillons-phase0/*.md` (uniquement le bandeau « remplacé »).
- `docs/chantiers/SM-01-STUDIO-COORDINATION.md` (cette fiche).

**Jamais** : `src/**`, `tests/**`, le registre, `docs/DECISIONS.md` (ORCH les tient : écris les changements voulus en « Demandes au coordinateur »).

## Journal

(Une ligne par étape.)

2026-11-04 — **Accord d'ORCH avant lancement** (D-140). Enchaîne SANS demander de validation ; arrête-toi à la fin prouvée et poussée, ou si une décision manque réellement (une règle métier non décidée devient une question écrite en « Demandes au coordinateur », jamais une décision). D'autres chantiers tournent en parallèle sur d'autres fichiers (CORR-MIGRATIONS-FIGEES, intégration de F3D et CAL-a) : n'y touche pas. Pousse souvent : la machine peut redémarrer.

2026-11-04 — **Étape 0** (lecture seule, aucune modification de document). Base : `ec73877e7dd66f48c1837d5fb9ea69041920f3ac`, qui est aussi la tête de `origin/claude/scr-integration` (la branche locale `claude/scr-integration` est restée à `b5f282f`, plus ancienne). Lus : `CLAUDE.md`, cette fiche, D-139, `COHERENCE_V1.md` en entier, le plan, le parcours, le journal STATUS, les titres des autres documents. **Liste de ce qui va changer** :
- *Étape 1 (D-139)* : deux niveaux de point (« pour information », « obligatoire » = bloquant, exception justifiée par point) ; « fourni » = document réussi (réunion : tenue) ; obligation née après coup rappelée au prochain point ; migration volontaire : liste des éléments nouveaux restés derrière le projet, choix « à compléter » ou « non applicable : projet géré sous la version x.x » validé par le chef de projet (nom, date, trace), jamais de « sans objet » automatique ; mot « Statut » pour la carte, « État » pour la colonne des versions ; relais « repris avec avertissement » ; questions répondues retirées, réponses gardées mot pour mot. Documents touchés : les six `STUDIO_*.md`, `ARBITRAGE.md`, la maquette.
- *Étape 2* : SM-31 et SM-32 (méthode DSI) remplacés par des lots « méthodes de référence » (mise à niveau PRINCE2 7 et PMBOK 8 ; AgilePM et SAFe neufs ; étude programme et portefeuille, puis MSP et MoP) ; sources consultées avec URL et licence ; non-régression sur les 19 méthodes fournies ; plus aucune méthode DSI ni mention de la structure.
- *Étape 3* : B3 (une situation d'E09, un comptage, une forme de texte : plan, parcours, maquette) ; une légende (5 repères), un schéma de repères `ARB-I-/ARB-E-/ARB-R-`, version écrite « 1.0.0 » ; les incohérences non bloquantes et les exigences non couvertes de `COHERENCE_V1.md` ; budgets de signes ; matrice §1 à §63 (exigence → lot → essai ou « reporté, raison ») dans STATUS ; maquette : doctype, charset, export laissé à la lecture seule, import retiré à qui n'a pas le droit.
- *Étape 4* : relecture indépendante par un agent qui cherche à réfuter la cohérence des quatre éléments (§59), corrections, puis `docs/studio/phase0/COHERENCE_V2.md`.
- Les brouillons v0 ne reçoivent que le bandeau « remplacé ».

2026-11-04 — **Étapes 1 à 4 faites** (documents seulement ; `src/**`, `tests/**`, registre et `DECISIONS.md` non touchés). Étape 1 : D-139 intégré dans les six `STUDIO_*.md`, `ARBITRAGE.md`, la maquette. Étape 2 : lots SM-31/32 (DSI) remplacés par SM-31, SM-32, SM-36 (méthodes de référence), SM-37 (étude programme et portefeuille, avant tout code), SM-38 (MSP et MoP, conditionnel) ; sources et licences dans `ARBITRAGE.md` (aucune page d'éditeur lisible : limites écrites). Étape 3 : B3 réglée, légende et repères uniques, matrice §1–§63 dans STATUS, budgets tenus (CURRENT_STATE 44 981 ; TARGET 54 958 ; PLAN 59 980 ; PARCOURS 39 979 ; STATUS 15 992, budget relevé à 16 000 [P] ; ARCHITECTURE 19 980), maquette corrigée (doctype, charset, script analysé, console propre, pas de défilement à 400 px). Étape 4 : relecture indépendante (2 bloquants trouvés et corrigés), `docs/studio/phase0/COHERENCE_V2.md` : aucun bloquant connu, 10 non bloquants, réserves écrites. Commande de contrôle des tailles : `LC_ALL=C.UTF-8 wc -m docs/studio/STUDIO_*.md`.

2026-11-04 — **Intégration par ORCH (D-141)** : documents seulement ; chevauchements verts. Partie documents close ; la partie registre de SM-01 (STU, G, files) reste à ORCH.

## Demandes au coordinateur

Questions et demandes d'ORCH (aucune n'est tranchée par la session ; chacune est écrite dans les documents comme [O] ou [P]) :

**A. À inscrire dans `docs/DECISIONS.md` / le registre (ORCH)**
1. Amender l'engagement de D-133 (« les lots ne partent qu'après ces documents et les réponses… ») : les 8 questions sont répondues (D-139) ; reste à autoriser le départ de SM-02 à SM-08 avant la fin de SM-01 si ORCH le veut.
2. Inscrire au registre les lots SM-31, SM-32, SM-36, SM-37, SM-38 (SM-31/SM-32 changent de sens), réattribuer `library/**` (le chantier STU la tient : transfert avant SM-31, SM-32, SM-36, SM-38), ordonner les files 934, 937, 942, 943, 944, 948, 949 (voir plan §3.5), et statuer sur STU, G, UC08, uc08-LST et le patch G0.
3. Faire confirmer par le propriétaire : « Agile itératif » et « Hybride » restent (lecture d'ORCH de D-139) ; le livrable 21 du §58 devient « méthodes de référence » ; ARB-R-21 (relais) est inscrit [D] D-139.
4. Choix d'ORCH [P] à annoncer au propriétaire : versions écrites à trois nombres ; budget de STATUS relevé de 12 000 à 16 000 signes (matrice §1–§63 ligne par ligne) ; export gardé en lecture seule ; nom `durationUnit` ; réunions obligatoires non tenues comptées dans le refus d'un point « obligatoire » ; pluriel « bloquants ».

**B. Questions de règle métier (non décidées)**
5. Q-MIGRATION : (a) quel droit ou rôle est « le chef de projet » qui valide « non applicable » ? (b) une étape « à compléter » placée avant l'étape en cours : le projet y revient-il ou la rattrape-t-il sans revenir ? (c) un « non applicable » peut-il être repris en « à compléter » ? (d) comment la clôture traite-t-elle une étape « non applicable » validée (aujourd'hui `canClose` reste faux) ? (e) stockage (colonne ou table) : laissé à SM-26.
6. Forme de livraison des méthodes de référence : D-139 dit « de base dans l'outil » ; les six existantes sont `pret.*` (« sur demande », Q-STU-6). Les passer ou les créer en « fournies » (builtin) ?
7. Marqueur d'unité des durées (jours de travail, SM-13/SM-33) : une copie de v1 passe-t-elle en v2 d'office ? (touche le critère 5 de SM-13 et ARB-R-01.)
8. Étude des solutions existantes (§8 de la mission) : lot dédié ou report (écrit « reporté, raison : aucun composant adopté »).
9. Scrum : reprendre du texte du Guide (CC BY-SA 4.0, attribution) ou n'en reprendre aucun ; avis juridique sur les mentions de marque ; ouvrir les domaines des éditeurs pour vérifier les éditions (aucune page d'éditeur n'a pu être lue).
10. Ligne de fait ARB-E-05 à poser au propriétaire : « Quelle version de Project OS est installée sur votre PC (menu Aide, À propos), ou aucune ? »

## Limites

- Aucune page d'éditeur de méthode n'a pu être lue (réseau) : éditions MoP 4, AgilePM, licence SAFe, ITIL 5 non vérifiées ; Kanban et Cycle en V non étudiés.
- Branches non intégrées (CAL-a, F3D, uc08-LST) absentes du clone : chiffres repris de COHERENCE_V1, non rejoués.
- La maquette n'a été relue par aucune personne ; les corrections de la relecture n'ont pas eu de seconde relecture indépendante.

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Une proposition d'ORCH n'est jamais écrite comme une décision du propriétaire. Aucune méthode DSI, aucune mention de la structure, aucune « Expression_Besoin ». Restitution : fichiers modifiés, contrôles faits, verdict de cohérence, limites, décisions ouvertes.
