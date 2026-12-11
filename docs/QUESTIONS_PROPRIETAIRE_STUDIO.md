# Questions au propriétaire — fin du Studio de méthodes (SM-34)

Rassemblées le 2026-11-12 par SM-34 (D-211). **Une question à la fois, avec ses options et ma recommandation.** Une recommandation n’est pas une décision : rien n’est tranché ici à la place d’un humain. Les réponses du propriétaire se consignent dans `docs/DECISIONS.md` (comme D-139).

Légende : **[V]** vérifié (lu ou exécuté), **[P]** proposition d’ORCH, **[O]** point ouvert.

## Q1 — Thème sombre (SM-29 R4, D-210)

- **Constat [V]** : l’application n’a qu’un thème clair ; le plan (§31) suppose aussi un thème sombre.
- **Options** : (a) créer un thème sombre dans un lot à part (estimation non faite) ; (b) retirer l’exigence du plan et le dire dans les notes de version ; (c) garder le thème clair et ne rien promettre.
- **Recommandation [P]** : (b), tant qu’aucune personne n’en a besoin : un thème sombre touche tous les écrans et demande un contrôle de contraste complet (l’instrument existe, `tests/e2e/helpers/sm29-releves.ts`).
- **Ce que ça change** : (a) ouvre un lot ; (b) et (c) ne changent pas le produit.

## Q2 — Marques et éditions des méthodes de référence (n° 20 de `docs/juridique/POINTS_A_VALIDER_LICENCE.md`)

- **Constat [V]** : les méthodes prêtes à l’emploi portent un nom du type « (inspirée de PRINCE2®) » et une phrase de marque (aucun texte officiel, aucun logo) ; leur texte est écrit avec un vocabulaire générique (SM-31, SM-32, SM-36).
- **Ce qui n’est pas vérifié [O]** : (1) si cet usage des marques PRINCE2®, ITIL® (PeopleCert), PMBOK® (PMI), AgilePM®, SAFe® est permis dans un logiciel distribué ; (2) l’édition citée : PRINCE2 7, PMBOK 8e édition (novembre 2025, d’après des sources de tiers), ITIL 4 (ITIL 5 annoncée par des tiers, non vérifiée) ; la date exacte de la 8e édition n’est pas établie. Aucune validation juridique n’est annoncée.
- **Options** : (a) faire relire le point n° 20 par un conseil juridique avant la livraison ; (b) livrer sous le nom de pratique (« Étapes », « Cinq temps »…) sans aucune marque ; (c) livrer en l’état, risque accepté et écrit.
- **Recommandation [P]** : (a) avant toute diffusion hors du propriétaire ; en attendant, (b) est le repli sans risque : changer le nom affiché ne touche ni la clé ni les projets.
- **Ce que ça change** : (b) renomme des cartes de la galerie et des descriptions (jamais les clés `pret.*`, donc aucun projet existant).

## Q3 — Question rendue obligatoire par une règle de la méthode : bloquer le passage ? (SM-22 D6)

- **Constat [V]** : une règle « Si… alors… » peut rendre une question du projet obligatoire ; l’écran le montre ; **le passage d’étape ne la bloque pas** (jamais bloquante pour l’enregistrement, ni pour le passage) ; ADR-0025.
- **Options** : (a) ne jamais bloquer (état actuel) ; (b) bloquer le passage tant que la question est vide, avec une exception justifiée possible comme pour un document ; (c) la montrer comme prérequis « à vérifier » sans bloquer.
- **Recommandation [P]** : (c) : une règle de méthode s’applique à la conduite du projet, pas à la saisie ; cela reste réversible.
- **Ce que ça change** : (b) ajoute un contrôle au passage d’étape (lot de code, essais neufs) ; (c) un texte de plus.

## Q4 — Points ouverts des décisions D-196 à D-210 qui demandent une décision métier

Chacun est une question séparée ; la recommandation [P] est la solution la moins risquée, non appliquée.

| # | Point ouvert (décision) | Options | Recommandation |
|---|---|---|---|
| Q4-1 | Quelle empreinte d’un modèle de document fait foi quand plusieurs versions publiées coexistent (D-196, constat 2) | (a) celle de la version du projet ; (b) la plus récente publiée | (a) : cohérent avec la version épinglée d’un projet |
| Q4-2 | Une réunion tenue dans une autre étape compte-t-elle, comme un document (D-198) | (a) oui, comme un document (état actuel) ; (b) non | (a), pour rester symétrique avec les documents |
| Q4-3 | Retirer un point détache ses réunions et ses documents sans le dire à l’écran (D-198, D-201) | (a) le dire avant, avec confirmation ; (b) refuser tant qu’il en a | (a) |
| Q4-4 | Une filiation déclarée par un fichier de méthode importé sert les modèles de la méthode d’origine sans confirmation (D-200) | (a) confirmer à l’import ; (b) garder (même espace, import réservé aux administrateurs de méthodes) | (b) puis (a) si l’import d’un autre espace devient courant |
| Q4-5 | Retirer une option ou changer le type d’une question lue par une règle : non refusé, la règle devient sans effet avec avertissement (D-201) | (a) refuser (comme pour retirer la question) ; (b) garder l’avertissement | (a) : cohérent avec le refus de retirer la question |
| Q4-6 | Un point rattaché à un document mais non appliqué n’est jamais contrôlé alors que l’écran dit « demandé pour … » (D-201 D8, g33 constat 2) | (a) changer le texte de l’écran ; (b) contrôler quand même | (a) |
| Q4-7 | SAFe : l’équipe d’équipes est, dans le cadre d’origine, le niveau programme ; seule la coordination de base est portée (D-206) | (a) garder ; (b) lancer l’étude programme de SM-37 | (a) ; (b) est un lot à part (`docs/studio/references/ETUDE_PROGRAMME_PORTEFEUILLE.md`) |
| Q4-8 | Un document pour la fin du projet (`phase: null`) mène à l’onglet des étapes sans repère sur l’élément (D-210) | (a) ouvrir « Champs du projet » ou la clôture ; (b) garder | (a), lot de code étroit |
| Q4-9 | En équipe, un poste qui n’a pas encore reçu le fichier d’un modèle verrait la publication refusée (« modèle abîmé », non reproduit) (D-210) | (a) reproduire avant de décider ; (b) distinguer « absent » de « abîmé » | (a), sur deux postes réels : ne se reproduit pas dans le conteneur |
| Q4-10 | `projects.migrate` et `revertMigration` sans la garde de prêt de F3B (D-206, limite déjà classée) | (a) ajouter la garde ; (b) garder la limite | (a) (copie prêtée en lecture seule : un changement de version ne devrait pas s’écrire) |

## Q5 — Visibilité d’office des méthodes de référence au format 2 (ARB-R-11)

- **Constat [V]** : la galerie ne montre d’office que les six méthodes de référence du format 1 ; AgilePM, SAFe et les versions 2.0.0 des six ne sont pas listées d’office (D-206). ARB-R-11 : « aucune version v2 publiée dans un espace réel avant la livraison ».
- **Proposition de SM-34 [P]** : les montrer d’office **à la livraison**, si la recette du §45 est verte ; une carte « pas encore dans l’espace » n’écrit rien dans l’espace. Voir l’état dans `docs/chantiers/SM-34-STUDIO-RELEASE.md`.
- **Options** : (a) les montrer d’office ; (b) les laisser derrière « Plus d’options » jusqu’à une relecture humaine des contenus ; (c) ne rien changer.
- **Recommandation [P]** : (b) tant que personne n’a relu les contenus de ces méthodes (aucune personne ne les a vues) ; (a) ensuite.

## Q6 — Mises à jour de dépendances (`docs/studio/AUDIT_DEPENDANCES_SM34.md`)

- **Constat [V]** : 0 critique, 0 haute ; 9 alertes (6 moyennes, 3 basses) toutes dans l’outil de construction, rien de livré. Retards : Electron 44.10.2 → 44.11.1 (même branche), React 19.3.0 → 19.3.1, Vite 8.3.5 → 8.3.8.
- **Options** : (a) un lot d’ORCH de mise à jour des correctifs avec essai Windows ; (b) attendre la sortie d’`electron-builder` 27 ; (c) ne rien faire.
- **Recommandation [P]** : (a) avant la diffusion, sur Windows 11.

## Q7 — Numéro de version du produit

- **Constat [V]** : `package.json` : 0.9.0 ; aucune étiquette git.
- **Options** : (a) 0.10.0 (une fonction majeure, pas encore « 1.0 ») ; (b) 1.0.0 après l’essai Windows ; (c) 0.9.1.
- **Recommandation [P]** : (a) maintenant ; (b) quand la recette humaine sous Windows et par une personne non informaticienne est faite. Non appliqué : le numéro de version est une décision d’ORCH et du propriétaire.

## Q8 — Pour ORCH : clôture des sessions de domaine en pause (registre)

- **Constat [V]** : SD, CF, PIL, SEC, SAV restent `actif` au registre faute de décision de clôture trouvée ; SD et CF sont « en pause » (« arrêt général maintenu », `DECISIONS.md`). K reste `actif` pour une fonction (`UC42.epinglage-point`, CH-56).
- **Options** : (a) les clore, leur travail non terminé passant à COORD ; (b) les relancer dans un lot ultérieur ; (c) les laisser en pause avec leur ligne.
- **Recommandation [P]** : (c) jusqu’à ce que le propriétaire décide de la suite de l’équipe, de la synchronisation et des connecteurs : ce n’est pas une décision du Studio.

## Q9 — Essai par une personne non informaticienne (recette §45, §48)

- **Constat [V]** : la recette « utilisateur débutant » et « utilisateur expert » demande une personne ; aucune ne l’a faite. Test A en 7 actions mesuré par le parcours e2e (SM-30), pas par une personne.
- **Options** : (a) organiser une séance de 45 minutes avec le guide `docs/guide/studio/README.md` ; (b) la reporter après la livraison.
- **Recommandation [P]** : (a) avant la diffusion : c’est la seule preuve d’ergonomie du Studio.

## Q10 — Preuve du format ODB sur Linux (FIN-D Demande 2, D-215)

- **État (2026-12-05, D-282)** : **volet règle répondu par D-267 (4)** (preuve écartée hors du profil Debian 13, comme pour Access) ; **volet preuve renvoyé à P1, répondu par D-284 (a) : preuve en session cloud, tranche T-D d'ODB-FINALISATION** (prouver l'import avant la diffusion) ; lecteur sous Windows : P2, ouvert. Voir `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` (a).5 et le bilan `docs/chantiers/bilans-2026-12-05/ODB.md` § 4.

- **Constat [V]** : l'import ODB n'est accepté par le produit que sur le profil Debian 13 amd64 (LibreOffice Base 25.2, Bubblewrap 0.12.0). Le conteneur de travail (Ubuntu 24.04) ne peut pas produire la preuve : c'est l'échec connu de `formats-matrix`. La décision est déjà ouverte dans `docs/formats/ODB.md` (« Exigence de la preuve sur Linux x64 »).
- **Options** : (a) écarter la preuve ODB hors du profil Debian 13 que le produit exige lui-même (ce que FIN-D proposait), en le disant dans la matrice ; (b) garder la preuve exigée et la produire sur une machine Debian 13 avant la diffusion ; (c) retirer l'import ODB de la matrice « couverte ».
- **Recommandation [P]** : (b) si une machine Debian 13 est disponible ; sinon (a), dit dans la matrice et à l'écran. Non appliqué : la décision est au propriétaire.
