# Registre des décisions — version 0.1

Ce registre évite de transformer une ancienne proposition en exigence confirmée. Les décisions ci-dessous proviennent des arbitrages exprimés dans la conversation ; les choix d'implémentation restent à instruire.

> **Index (D-381).** Chaque ligne donne l'identifiant, le début de la décision et un lien vers son détail dans
> `docs/decisions/`, recopié tel quel. Pour une nouvelle décision : ajoutez sa ligne complète ici, puis lancez
> `node scripts/docs/decouper-decisions.mjs`, qui range le détail et raccourcit la ligne ; `npm run lint:docs` (lancé
> par les vérifications GitHub) refuse une ligne de plus de 1 000 caractères.

## Décisions de produit confirmées

| ID | Décision | Conséquence |
|---|---|---|
| D-01 | Véritable logiciel desktop utilisable sur un PC | Pas de serveur obligatoire au démarrage. [détail](decisions/D-01.md) |
| D-02 | Usage local autonome et données maîtrisées | Sauvegarde, export et restauration font partie du socle. [détail](decisions/D-02.md) |
| D-03 | Méthodologies fournies mais totalement personnalisables sur le plan métier | Studio pour données, formulaires, workflow, règles et modèles. [détail](decisions/D-03.md) |
| D-04 | Un seul espace pour tous les usages du projet | Une même action ou décision alimente plusieurs vues. [détail](decisions/D-04.md) |
| D-05 | Extensions, connecteurs et fournisseurs remplaçables | Le noyau expose des contrats stables. [détail](decisions/D-05.md) |
| D-06 | Composants open source privilégiés | Vérifier licences et intégrabilité avant sélection. [détail](decisions/D-06.md) |
| D-07 | IA facultative, de préférence locale lorsque possible | Le produit essentiel reste utilisable sans IA. [détail](decisions/D-07.md) |
| D-08 | Toute proposition IA qui modifie l'état officiel exige validation humaine | Source, auteur de validation et historique conservés [détail](decisions/D-08.md) |
| D-09 | La méthodologie d'une organisation est une configuration possible du produit | Aucune phase ou règle propre à une organisation codée en dur dans le noyau. [détail](decisions/D-09.md) |
| D-10 | Possibilité future de collaboration | Prévoir la séparation des responsabilités sans imposer un serveur en V1 [détail](decisions/D-10.md) |
| D-11 | Nouveau dépôt de conception pour Project OS | Le code de l'application actuelle n'est pas importé automatiquement. [détail](decisions/D-11.md) |
| D-12 | Version diffusée = application finie, avec droits d'équipe  | Jalon de sortie revu (`DELIVERY_PLAN.md`) ; versions de travail non diffusées. [détail](decisions/D-12.md) |
| D-13 | Comptes et rôles  | Conception `git show 36ebb85d1:docs/conception/COLLABORATION.md`  [détail](decisions/D-13.md) |
| D-14 | Tous les formats des suites Microsoft et LibreOffice : importer, prévisualiser, générer, exporter  | Matrice `docs/conception/FORMATS.md` [détail](decisions/D-14.md) |
| D-15 | Stack Electron, TypeScript, React, SQLite (R-08, 2026-09-27) | H-01 et H-02 deviennent des décisions ; ADR-0001 et ADR-0002 confirmés. [détail](decisions/D-15.md) |
| D-16 | Licence propriétaire du produit, aucune licence open source appliquée  | Composants tiers à licences compatibles  [détail](decisions/D-16.md) |
| D-17 | Audio et transcription engagés, fournisseur non figé (R-04)  | `git show 36ebb85d1:docs/conception/FOURNISSEURS.md`, `git show 36ebb85d1:docs/conception/EXTENSIONS_CODE.md`. [détail](decisions/D-17.md) |
| D-18 | Aucun seuil ni cycle imposé (R-06, R-07)  | Écarts EC-35 à EC-39. [détail](decisions/D-18.md) |
| D-19 | Formats : en plus des suites, diagrammes, planification de projet, notes et publication  | `docs/conception/FORMATS.md` ; chantier Formats. [détail](decisions/D-19.md) |
| D-20 | Rôles et permissions personnalisables, sans liste fermée : catalogue de toutes les capacités, portées espace/projet/objet, règles explicites, préréglages seulement comme aide, refus par défaut, contrôle par l'autorité et … | `git show 36ebb85d1:docs/conception/COLLABORATION.md` §4  [détail](decisions/D-20.md) |
| D-21 | Transcription locale et externe au choix, moteurs substituables, réglages de confidentialité  | `git show 36ebb85d1:docs/conception/FOURNISSEURS.md` §4.2. [détail](decisions/D-21.md) |
| D-22 | Plateforme extensible et catalogue de connecteurs couvrant toutes les familles d'outils  | `git show 36ebb85d1:docs/conception/FOURNISSEURS.md` §4.1. [détail](decisions/D-22.md) |
| D-23 | Assistants : fournisseurs les plus connus, local et adaptateur générique  | `git show 36ebb85d1:docs/conception/FOURNISSEURS.md` §4.3. [détail](decisions/D-23.md) |
| D-24 | Extensions : administrateur (plafond) puis utilisateur (poste) accordent les permissions  | `git show 36ebb85d1:docs/conception/EXTENSIONS_CODE.md` §3.2. [détail](decisions/D-24.md) |
| D-25 | Version diffusable : les 42 cas d'usage vérifiés  | `docs/DELIVERY_PLAN.md`. [détail](decisions/D-25.md) |
| D-26 | Hébergement de la collaboration au choix de la personne ou de l'équipe : local ou cloud et, pour le cloud, son exploitant  | `git show 36ebb85d1:docs/conception/COLLABORATION.md` §3.1 ; lots C3 à C7. [détail](decisions/D-26.md) |
| D-27 | Audio et transcription : accord avant l'enregistrement, accord distinct avant tout envoi externe, choix tracés, informations visibles  | `git show 36ebb85d1:docs/conception/FOURNISSEURS.md` §4.2 ; lots P3, P4. [détail](decisions/D-27.md) |
| D-28 | « Project OS » reste un nom provisoire de test  | ADR-0009 ; préalable de diffusion (`docs/DELIVERY_PLAN.md`). [détail](decisions/D-28.md) |
| D-29 | Licence propriétaire d'utilisation, distribution gratuite ou payante  | Aucun texte juridique rédigé par la coordination  [détail](decisions/D-29.md) |
| D-30 | Rotation de la sauvegarde programmée, trois choix du propriétaire (2026-10-25) : O-8 « Garder + message » : les entrées gelées après une incohérence de dates restent gelées et ne sont jamais effacées, l'écran dit que … | `backup/schedule.ts` (`pruneScheduledFiles`), fiche SAV § 10  [détail](decisions/D-30.md) |
| D-31 | Création de projet (RC-16), confirmée par le propriétaire le 2026-10-26 : tout compte actif peut créer un projet et en devient propriétaire  | Comportement déjà en place (indicateur `anyAccount` de `projects.create`, `projects.list`, `methods.list/get`)  [détail](decisions/D-31.md) |
| D-32 | Liste à cocher d'une action (P3b), décision du propriétaire du 2026-10-26 : cocher une case exige le droit d'écriture sur le projet  | Comportement actuel conservé (`partial-write.ts` non modifié)  [détail](decisions/D-32.md) |
| D-33 | Dossier partagé de l'entreprise (P4B), poste neuf (O1), décision du propriétaire du 2026-10-26 : le dossier des documents se règle à l'accueil et à la jonction d'équipe, pour qu'aucun poste ne reste dans l'impasse (base … | Chantier P4C  [détail](decisions/D-33.md) |
| D-34 | Communications, 16 modèles standard (COM-1a, COM-1b), décision du propriétaire du 2026-10-26 : validés tels quels pour l'instant  | Les 16 modèles restent livrés par défaut et modifiables par chaque équipe  [détail](decisions/D-34.md) |
| D-35 | Fusion vers `claude/cool-curie-c6snmd`, décision du propriétaire du 2026-10-26 : pas encore  | L'assemblage reste sur `claude/scr-integration` et `claude/orchestration-base`  [détail](decisions/D-35.md) |
| D-36 | Pack de méthode SCR-P (réserve, remarque, catégories d'acteur du pack DSI pour la séance et le compte rendu), décision du propriétaire du 2026-10-26 : reste en brouillon non validé | Rien n'est activé  [détail](decisions/D-36.md) |
| D-37 | Droits de la condition de transition « objets liés » (SCR-A1), décision du propriétaire du 2026-10-26 : mêmes droits que les autres conditions de transition (modification des méthodes dans le Studio) | Aucune règle de droit nouvelle  [détail](decisions/D-37.md) |
| D-38 | Suite à cadrer en premier, choix du propriétaire du 2026-10-26 : connecteurs (premier lot)  | Cadrage puis contre-revue avant tout chantier (comme pour le plan v1)  [détail](decisions/D-38.md) |
| D-39 | Connecteurs, choix des outils (propriétaire, 2026-10-26) : tous les outils proposés sont retenus comme cible (GitHub, Jira, OpenProject/Redmine/GLPI, Excel/Project par fichiers) et le propriétaire exige « au minimum le … | Le top 5 est établi par recherche en ligne sourcée (workflow du 2026-10-26, `git show 36ebb85d1:docs/conception/CONNECTEURS_LEADERS_MARCHE_2026-10-26.md`) et soumis à la validation du propriétaire avant tout profil d'outil  [détail](decisions/D-39.md) |
| D-40 | Connecteurs, fichier d'export (propriétaire, 2026-10-26) : pas de vrai export à fournir  | Les écrans et rapports disent « essayé sur fichier fabriqué »  [détail](decisions/D-40.md) |
| D-41 | Connecteurs, numéro de ticket (propriétaire, 2026-10-26) : oui, ProjectOS mémorise le numéro de ticket de l'outil d'origine pour retrouver un ticket dont le titre a changé à la réimportation | Chantier S1b (clé externe dans la provenance d'import, deux contrats partagés, aucune migration SQL) après S1a [détail](decisions/D-41.md) |
| D-42 | Séance, écran public et diapositives (propriétaire, 2026-10-26) : oui à une fenêtre « Écran public » (nom du point en cours + chronomètre + écran noir, jamais de notes) et oui aux diapositives rendues dans la foulée  | Sessions E4 (écran public), E5a (essai pdf.js borné), E5b (dérivation du PDF d'une pièce jointe), puis E5c  [détail](decisions/D-42.md) |
| D-43 | Connecteurs, choix des outils après la recherche sourcée (propriétaire, 2026-10-26, `git show 36ebb85d1:docs/conception/CONNECTEURS_LEADERS_MARCHE_2026-10-26.md`) : profils d'import par fichier pour les cinq leaders Jira, Microsoft … | Tranches CONN-S1a (profils des cinq leaders), CONN-S2b (descripteur Redmine, URL d'instance saisie par le client) lancées  [détail](decisions/D-43.md) |
| D-44 | Suite des connecteurs et du dossier partagé (propriétaire, 2026-10-26, réponses à ORCH) : réplication des imports — « lancer un chantier de réplication » (les éléments créés par un import voyagent vers les autres … | Chantiers lancés le 2026-10-26 (vague 22) : REP-IMP, CONN-S3a, CONN-S3b, CONN-S3c, P4E [détail](decisions/D-44.md) |
| D-45 | Azure DevOps Server et documentation des outils (propriétaire, 2026-10-26) : « Autoriser les sites de documentation, puis reprise » — le propriétaire ajoute dans les réglages de l'environnement (Network access, Allowed … | Action du propriétaire en attente (au 2026-10-26 ~10:00Z les cinq hôtes testés répondent encore « injoignable » depuis ORCH)  [détail](decisions/D-45.md) |
| D-46 | Suite après la vérification V7 finale (propriétaire, 2026-10-26, réponses à ORCH) : grosse passe des 16 modèles de communication — « Plus tard » (les 16 modèles restent validés tels quels, sans relecture)  | Aucun chantier lancé  [détail](decisions/D-46.md) |
| D-47 | Suite de la passe complète du 2026-10-27 (propriétaire, réponses à ORCH) : collaboration entre plusieurs ordinateurs — « Tout corriger : conflits et documents » (les cinq conflits à deux postes A2, A3, A5, A6, RV1 et … | Chantiers lancés le 2026-10-27 : six corrections (dates, champ « Référence », notes d'une diapositive masquée, validation d'une proposition d'assistant, clôture et enregistrements, petits défauts) et trois chantiers de … [détail](decisions/D-47.md) |
| D-48 | Choix d'ORCH du 2026-10-27, tirés des recommandations des conceptions (à confirmer ou renverser par le propriétaire) : conflits à deux postes (`git show 36ebb85d1:docs/conception/COLLAB_CONFLITS_2026-10-27.md`) — on reprend A2, A3, … | Chantiers lancés : COLLAB-S1-ROLES, AP-P0-T3, AP-PREALABLES, CORR-RESTES-V36 [détail](decisions/D-48.md) |
| D-49 | Réponses du propriétaire à ORCH du 2026-10-27 (seconde série) : documents entre postes, version concurrente — « Version en attente (D-SD-1 A) » (le point attribue le numéro  | Chantiers à lancer dans l'ordre : COLLAB-S2 (A3 + A2), DOC-0 (sondes et contrats partagés, reprise évaluée de `claude/chantier-sd-documents`), puis COLLAB-S3 (A5) après la fusion de DOC-0 (mêmes fichiers de contrat), … [détail](decisions/D-49.md) |
| D-50 | Réponses du propriétaire à ORCH du 2026-10-27 (troisième série, restes de la passe complète) : notifications qui recouvrent des commandes — « Disparition automatique » (succès et informations se ferment seuls  | Chantiers : CORR-UX-NOTIFS-STATUT (les deux premiers, constat réel d'abord : le code retire déjà les succès et informations après 3,5 s), CONC-UC36-CODE-DEFAUT (conception du code par défaut en équipe et de ses effets … [détail](decisions/D-50.md) |
| D-51 | Choix d'ORCH du 2026-10-27 après les sondes DOC-0 (`git show 36ebb85d1:docs/revue/SONDES_DOC0_2026-10-27.md`), à confirmer ou renverser par le propriétaire : documents entre postes — DOC-0 est fusionné seul  | Chantiers : DOC-1A-DOCUMENTS, DOC-3-PACKS, COLLAB-S3-REFERENCES (vague 39)  [détail](decisions/D-51.md) |
| D-52 | Réponses du propriétaire à ORCH du 2026-10-27 (quatrième série, code par défaut en équipe, UC-36, `git show 36ebb85d1:docs/conception/CODE_PAR_DEFAUT_EQUIPE_2026-10-27.md` §4.4) : O1 reprise — « Redemander le code à chaque … | Chantiers : CONC-UC36-ADD (conception de la clé de récupération et du code d'invitation, avant construction), UC36-C1 (noyau de la règle : exigence dérivée, dérogation tracée), puis C2 (écrans et rattrapage), C3 … [détail](decisions/D-52.md) |
| D-53 | Choix d'ORCH du 2026-10-27 après la conception CONC-UC36-ADD (`git show 36ebb85d1:docs/conception/INVITATION_ET_CLE_RECUPERATION_2026-10-27.md` §6), tirés de ses recommandations, à confirmer ou renverser par le propriétaire : D-A … | Chantiers : UC36-C2 (écrans) et UC36-C3 (essais) lancés avec C1 fusionné  [détail](decisions/D-53.md) |
| D-54 | Réponses du propriétaire à ORCH du 2026-10-27 (cinquième série, préparation Windows 11, `git show 36ebb85d1:docs/conception/PLAN_WINDOWS_2026-10-27.md` §4) : recette hébergée W1 — « Oui, une recette complète » (une seule, lancée … | Chantiers : CONC-ONE-WIN (W3a) lancé [détail](decisions/D-54.md) |
| D-55 | Suite de D-54 : extensions à code sous Windows (UC-38) — le propriétaire a répondu « décidez » après une explication en termes simples  | Aucun chantier. [détail](decisions/D-55.md) |
| D-56 | Réponse du propriétaire à ORCH du 2026-10-27 (sixième série, version en attente, `git show 36ebb85d1:docs/conception/VERSION_EN_ATTENTE_2026-10-27.md` §4) : « Garder l'existant, reporter » — la voie livrée par DOC-1a (refus de … [détail](decisions/D-56.md) |
| D-57 | Réponses du propriétaire à ORCH du 2026-10-27 (sixième série, lecteur OneNote sous Windows, `git show 36ebb85d1:docs/conception/ONE_WINDOWS_2026-10-27.md` §7 décisions 1 à 4) : voie — « C d'abord, A si nécessaire » (module portable … [détail](decisions/D-57.md) |
| D-58 | Choix d'ORCH du 2026-10-27, à confirmer ou renverser par le propriétaire | Chantiers : C4 (reverrouillage, vague 46), mise à jour du guide `13-comptes-equipe.md` (poste rejoint) [détail](decisions/D-58.md) |
| D-59 | Réponses du propriétaire à ORCH du 2026-10-27 et 2026-10-28 (recentrage et inventaire des fonctions) | Plan global à valider : `git show 36ebb85d1:docs/conception/PLAN_GLOBAL_2026-10-28.md` [détail](decisions/D-59.md) |
| D-60 | Choix d'ORCH du 2026-10-28 (vague 47), réversibles, à confirmer ou renverser par le propriétaire [détail](decisions/D-60.md) |
| D-61 | Réponses du propriétaire à ORCH du 2026-10-29 : partage de projet entre chefs de projet | Le partage (axe F) peut être cadré puis construit dans l'ordre des tranches : T1 fichier du projet (fabriquer, vérifier, appliquer), T2 dépôt et lecture dans le dossier partagé du projet, T3 relais (dates, rappel, … [détail](decisions/D-61.md) |
| D-62 | Réponses du propriétaire à ORCH du 2026-10-29 : Kanban « à la Trello » et essai sous Windows | Un écart Trello / ProjectOS est établi puis soumis au propriétaire pour priorité  [détail](decisions/D-62.md) |
| D-63 | Autorisation durable du propriétaire à ORCH, 2026-10-29 | ORCH enchaîne : F1A (fichier du projet) et D3 (case Terminé) dès leurs fiches relues  [détail](decisions/D-63.md) |
| D-64 | Réponses du propriétaire à ORCH du 2026-10-29 : écart Kanban / Trello | Aucune tranche Trello lancée au moment de la décision [détail](decisions/D-64.md) |
| D-65 | Réponse du propriétaire à ORCH du 2026-10-29 : la case « Terminé » sur les projets à étapes | D3-CARTE-TERMINEE lancée sur ce périmètre  [détail](decisions/D-65.md) |
| D-66 | Précision du propriétaire à ORCH du 2026-10-29 : le Kanban est un outil facultatif qui ne fait jamais avancer le projet | D3-CARTE-TERMINEE en pause jusqu'à la réécriture de sa fiche  [détail](decisions/D-66.md) |
| D-67 | F1A (fichier du projet, première tranche du partage D-61) intégrée le 2026-10-29 — choix d'ORCH réversibles, à dire au propriétaire | F1A close (Linux). T2 et T3 à rédiger ; STATUS.md inchangé (36 / 5 / 1 = 42). [détail](decisions/D-67.md) |
| D-68 | D3 (coche « Terminé », simple repère du tableau, D-66) intégrée le 2026-10-29 | D3 close (Linux). K-LIBRE prend `boards.0004`, A5 prend `core.0013`. [détail](decisions/D-68.md) |
| D-69 | Réponse du propriétaire à ORCH du 2026-10-29 : le Kanban a ses propres rappels, indépendants du reste | TL1 : la fiche garde la voie « date seulement » pour sa livraison, TL1b suit juste après  [détail](decisions/D-69.md) |
| D-70 | F2 (dépôt et lecture du fichier du projet dans le dossier partagé) intégrée le 2026-10-29 | F2 close (Linux). T3 à rédiger. [détail](decisions/D-70.md) |
| D-71 | B4 (reprise de valeurs depuis un autre projet, cas 3 de B3) intégrée le 2026-10-29 | B4 close (Linux) [détail](decisions/D-71.md) |
| D-72 | A5 (supprimer un projet, restaurer depuis la fiche d'un élément supprimé) intégrée le 2026-10-29 | A5 close (Linux). Demande 14 : tranche A5b à rédiger. [détail](decisions/D-72.md) |
| D-73 | K-LIBRE (colonnes libres sur tous les projets) intégrée le 2026-10-30 — amende D-59 | K-LIBRE close (Linux). TL1 peut partir. [détail](decisions/D-73.md) |
| D-74 | M1, tranche 1 (mots simples dans le moteur partagé) intégrée le 2026-10-30 | M1 tranche 1 close ; tranche 2 à lancer. [détail](decisions/D-74.md) |
| D-75 | A5B (fiche d'un élément supprimé atteignable, bouton « Restaurer ») intégrée le 2026-10-30 | A5B close (Linux). [détail](decisions/D-75.md) |
| D-76 | TL1 (Tableau libre 1.2.0 : début, échéance, responsable ; « Nouveau tableau » ; « Échéance dépassée ») intégrée le 2026-10-30, première tranche de l'écart Trello (D-64, D-69) | TL1 intégrée ; suite de sécurité à lancer ; TL1b ensuite. [détail](decisions/D-76.md) |
| D-77 | F3 (relais de projet : Donner, Reprendre, Rendre) intégrée le 2026-10-30, tranche T3 du partage D-61 | F3 close (Linux) [détail](decisions/D-77.md) |
| D-78 | Suite de sécurité de TL1 intégrée le 2026-10-30 | TL1 close. Les rappels du Kanban (D-69) restent la tranche TL1b. [détail](decisions/D-78.md) |
| D-79 | M1, tranche 2 (mots simples dans les écrans, « exception justifiée », glossaires) intégrée le 2026-10-30, sauf la sous-étape 3d (documents) | M1 : reste la 3d (documents). [détail](decisions/D-79.md) |
| D-80 | TL1b (rappels et notification des cartes du tableau, propres au Kanban) intégrée le 2026-10-30, selon D-69 | TL1b close [détail](decisions/D-80.md) |
| D-81 | M1 (mots simples, tranches 1 et 2 et sous-étape 3d) close le 2026-10-30 | M1 close (Linux). [détail](decisions/D-81.md) |
| D-82 | CORR-VERSION-PROJET close le 2026-10-30 | CORR-VERSION-PROJET close (Linux). [détail](decisions/D-82.md) |
| D-83 | TL2 (menus du tableau et de la colonne) close le 2026-10-30 | TL2 close (Linux). [détail](decisions/D-83.md) |
| D-84 | TL3 (filtres complets du Kanban, un filtre commun aux quatre vues) lancée le 2026-10-30 ; choix d'ORCH, réversible, à dire au propriétaire | TL3 lancée. [détail](decisions/D-84.md) |
| D-85 | TL3 (filtres complets, un filtre commun aux quatre vues) intégrée et close le 2026-10-30 | TL3 close (Linux). [détail](decisions/D-85.md) |
| D-86 | T4a (« Archiver » les cartes du tableau) lancée le 2026-10-30 ; choix d'ORCH, réversibles, à dire au propriétaire | T4a lancée. [détail](decisions/D-86.md) |
| D-87 | Réponses du propriétaire à ORCH du 2026-10-31 (questions reposées) | Décisions du propriétaire. [détail](decisions/D-87.md) |
| D-88 | Réponses du propriétaire à ORCH du 2026-10-31 : signature des fichiers du projet (F1B) | Décisions du propriétaire. [détail](decisions/D-88.md) |
| D-89 | T4a (« Archiver » les cartes du tableau) intégrée le 2026-10-31 ; lot T4b (colonnes) à lancer | T4a intégrée (Linux). [détail](decisions/D-89.md) |
| D-90 | T4b (« Archiver » les colonnes) intégrée et T4-ARCHIVER close le 2026-11-01 | T4 close (Linux). [détail](decisions/D-90.md) |
| D-91 | F3B (confirmation avant modification pendant un prêt, message de fin de prêt) lancée le 2026-11-01 ; choix d'ORCH, réversibles, à dire au propriétaire | F3B lancée. [détail](decisions/D-91.md) |
| D-92 | TL3B (choix à l'export de la Liste) lancée le 2026-11-01 ; choix d'ORCH, réversibles, à dire au propriétaire | TL3B lancée. [détail](decisions/D-92.md) |
| D-93 | TL3B (choix à l'export de la Liste) intégrée et close le 2026-11-01 | TL3B close (Linux). [détail](decisions/D-93.md) |
| D-94 | Réponses du propriétaire à ORCH du 2026-11-01 : fin des questions de la signature (F1B) et export dans les quatre vues | Décisions du propriétaire. [détail](decisions/D-94.md) |
| D-95 | F3B (confirmation avant modification pendant un prêt, message de fin de prêt) intégrée et close le 2026-11-01 | F3B close (Linux). [détail](decisions/D-95.md) |
| D-96 | F1B (signature des fichiers du projet) lancée le 2026-11-01 | F1B lancée. [détail](decisions/D-96.md) |
| D-97 | TL3C (choix à l'export dans le Kanban, le Calendrier et le Planning) lancée le 2026-11-01 | TL3C lancée. [détail](decisions/D-97.md) |
| D-98 | TL3C (choix à l'export dans le Kanban, le Calendrier et le Planning) intégrée et close le 2026-11-01 | TL3C close (Linux). [détail](decisions/D-98.md) |
| D-99 | F1B (signature des fichiers du projet) intégrée et close le 2026-11-01 | F1B close (Linux). [détail](decisions/D-99.md) |
| D-100 | Réponse du propriétaire à ORCH du 2026-11-01 : suite du Kanban | Décision du propriétaire. [détail](decisions/D-100.md) |
| D-101 | T5a (copier une carte, choisir plusieurs cartes et agir) lancée le 2026-11-01 ; choix d'ORCH, réversibles, à dire au propriétaire | T5a lancée. [détail](decisions/D-101.md) |
| D-102 | T5a (copier une carte, choisir plusieurs cartes et agir) intégrée le 2026-11-01 ; lot T5b à lancer | T5a intégrée (Linux). [détail](decisions/D-102.md) |
| D-103 | T5b (coller plusieurs lignes en plusieurs cartes, modèles de carte) lancée le 2026-11-02 ; choix d'ORCH, réversibles, à dire au propriétaire | T5b lancée. [détail](decisions/D-103.md) |
| D-104 | T5b (coller plusieurs lignes, modèles de carte) intégrée et T5 close le 2026-11-02 | T5 close. [détail](decisions/D-104.md) |
| D-105 | T6a (replier, insérer, déplacer et glisser les colonnes) lancée le 2026-11-02 ; choix d'ORCH, réversibles, à dire au propriétaire | T6a lancée. [détail](decisions/D-105.md) |
| D-106 | Réponses du propriétaire à ORCH du 2026-11-02 : tri et copie d'une colonne (lots T6b et T6c) | T6b et T6c débloqués. [détail](decisions/D-106.md) |
| D-107 | T6b (trier une colonne) et T6c (copier une colonne) lancés le 2026-11-02, en une seule session, avant l'intégration de T6a ; choix d'ORCH, réversibles | T6b et T6c lancés. [détail](decisions/D-107.md) |
| D-108 | T6a (replier, insérer, déplacer et glisser les colonnes) intégrée le 2026-11-02 | T6a intégrée. [détail](decisions/D-108.md) |
| D-109 | T7 à T12 : le propriétaire demande de les lancer (« tu peux les lancer », 2026-11-02) ; fiches écrites et relues ; lancement par étapes, choix d'ORCH réversibles, à dire au propriétaire | T7c, T8, T9a lancés. [détail](decisions/D-109.md) |
| D-110 | T6b (trier une colonne) et T6c (copier une colonne) intégrées, T6 close le 2026-11-02 | T6 close. [détail](decisions/D-110.md) |
| D-111 | T10 (recherche globale), lots T10a et T10b, lancés le 2026-11-02 ; choix d'ORCH, réversibles, à dire au propriétaire | T10a et T10b lancés. [détail](decisions/D-111.md) |
| D-112 | Réponses du propriétaire à ORCH du 2026-11-02 : T7, T9, T11 et T12 | T7b, T9b, T11, T12 cadrés. [détail](decisions/D-112.md) |
| D-113 | Intégration groupée de T7c (description mise en forme), T8 (Calendrier en semaine, Planning échelle et couloirs, étiquettes en Liste, répartition sous le tableau de bord), T9a (favoris, récents, recherche d'un projet), … | T8 close ; T7c, T9a, T10a+b intégrés. [détail](decisions/D-113.md) |
| D-114 | CORR-UI-PORTEE lancée le 2026-11-02 ; choix d'ORCH, restrictif, réversible | CORR-UI-PORTEE lancée. [détail](decisions/D-114.md) |
| D-115 | T7a et T7b (plusieurs listes à cocher, progression, responsable et échéance par case, conversion en carte) lancés le 2026-11-02, en une session | T7a et T7b lancés. [détail](decisions/D-115.md) |
| D-116 | Faux refus au changement de compte : à corriger (réponse du propriétaire du 2026-11-02) | CORR-COURSE-COMPTE lancée. [détail](decisions/D-116.md) |
| D-117 | CORR-UI-PORTEE intégrée et close le 2026-11-02 | CORR-UI-PORTEE close. [détail](decisions/D-117.md) |
| D-118 | T7a et T7b (plusieurs listes à cocher, repère « Cases 2/5 », responsable et échéance par case, repère « 1 case en retard », conversion d'une case en carte) intégrés le 2026-11-02 | T7a et T7b intégrés. [détail](decisions/D-118.md) |
| D-119 | T11a (socle d'événements, boutons de carte et de tableau) et T10c (chercher dans les cases) lancés le 2026-11-02, en parallèle | T11a et T10c lancés. [détail](decisions/D-119.md) |
| D-120 | AIDE-T6-T10 lancée le 2026-11-02 ; choix d'ORCH, réversible | AIDE-T6-T10 lancée. [détail](decisions/D-120.md) |
| D-121 | CORR-COURSE-COMPTE intégrée et close le 2026-11-02 | CORR-COURSE-COMPTE close. [détail](decisions/D-121.md) |
| D-122 | Intégration groupée d'AIDE-T6-T10 (aide intégrée et glossaire), de T10c (la recherche trouve aussi les cases) et de T11a (boutons de carte et de tableau) le 2026-11-03 | AIDE-T6-T10 et T10 clos ; T11a intégré. [détail](decisions/D-122.md) |
| D-123 | T11b puis T11c (échéance qui se répète, cartes qui se répètent) en une session, et T9b (copier un tableau, modèles de tableau, galerie locale) lancés le 2026-11-03, en parallèle | T11b, T11c, T9b lancés. [détail](decisions/D-123.md) |
| D-124 | V15 (parcours de qualité avec un trousseau réel) passé le 2026-11-03 sur la tête `91ef472e` | V15 vert. [détail](decisions/D-124.md) |
| D-125 | T9b (copier un tableau libre avec ou sans ses cartes, modèles de tableau du poste et du compte, galerie locale) intégré le 2026-11-03 | T9b intégré. [détail](decisions/D-125.md) |
| D-126 | T11b (échéance qui se répète) et T11c (cartes qui se répètent) intégrés, T11 close le 2026-11-03 | T11 close. [détail](decisions/D-126.md) |
| D-127 | Lancés le 2026-11-03, en parallèle : T12a puis T12b (règles automatiques sur événement, plafond réglable, règles sautées), T9c (exporter un projet, imprimer en colonnes), l'étape des rappels des cases de T7 (P4) et … | Quatre lancements. [détail](decisions/D-127.md) |
| D-128 | CORR-PROJETFILE-LISTES et l'étape des rappels des cases de T7 intégrées le 2026-11-03 ; T7 close | T7 close ; CORR-PROJETFILE-LISTES close. [détail](decisions/D-128.md) |
| D-129 | Réponses du propriétaire à ORCH du 2026-11-03 : Journal des règles et fichier d'une personne non reconnue | F3C lancée. [détail](decisions/D-129.md) |
| D-130 | T12a et T12b (règles automatiques sur événement, plafond réglable, règles sautées) et T9c (exporter un projet, imprimer en colonnes) intégrés le 2026-11-03 ; T9 close | T9 close ; T12a et T12b intégrés. [détail](decisions/D-130.md) |
| D-131 | T12c (commandes sur échéance) lancé le 2026-11-03 | T12c lancé. [détail](decisions/D-131.md) |
| D-132 | Réponses du propriétaire du 2026-11-03 (points ouverts de T12c, prêt de projet) | Décisions du propriétaire. [détail](decisions/D-132.md) |
| D-133 | Mission « Studio de méthodes » du propriétaire, 2026-11-03 | Mission du propriétaire. [détail](decisions/D-133.md) |
| D-134 | T12c (commandes sur échéance) et F3C (message neutre, fichier d'une personne non reconnue) intégrés le 2026-11-03 ; T12 et F3C clos | T12, F3C clos (Linux). [détail](decisions/D-134.md) |
| D-135 | CORR-T12-REPRISE lancé le 2026-11-03 | CORR-T12-REPRISE lancé. [détail](decisions/D-135.md) |
| D-136 | Réponses du propriétaire du 2026-11-03 aux questions des fiches CAL-JOURS-DE-TRAVAIL (Q1 à Q8) et F3D-RETOUR-LECTURE-SEULE (Q1 à Q3) | Décisions du propriétaire. [détail](decisions/D-136.md) |
| D-137 | F3D-RETOUR-LECTURE-SEULE et CAL-a lancés le 2026-11-03 | F3D, CAL-a lancés. [détail](decisions/D-137.md) |
| D-138 | CORR-T12-REPRISE intégré et clos le 2026-11-03 | CORR-T12-REPRISE clos (Linux). [détail](decisions/D-138.md) |
| D-139 | Réponses du propriétaire du 2026-11-04 aux 8 questions de la Phase 0 du Studio | Décisions du propriétaire. [détail](decisions/D-139.md) |
| D-140 | SM-01-STUDIO-COORDINATION et CORR-MIGRATIONS-FIGEES lancés le 2026-11-04 | SM-01, CORR-MIGRATIONS-FIGEES lancés. [détail](decisions/D-140.md) |
| D-141 | F3D, CAL-a, CORR-MIGRATIONS-FIGEES et SM-01 (documents) intégrés le 2026-11-04 ; F3D, CORR-MIGRATIONS-FIGEES et SM-01 clos | F3D, CORR-MIGRATIONS-FIGEES, SM-01 clos ; CAL-a intégré (Linux). [détail](decisions/D-141.md) |
| D-142 | CAL-b et SM-02 lancés en parallèle le 2026-11-04 (demande du propriétaire : « vas-y lance CAL-b et SM-02 en parallèle ») | CAL-b, SM-02 lancés. [détail](decisions/D-142.md) |
| D-143 | Liste des jours fériés confirmée par le propriétaire le 2026-11-04 | Décision du propriétaire. [détail](decisions/D-143.md) |
| D-144 | Lots prêts du Studio lancés le 2026-11-04 (demande du propriétaire : « lance aussi les lots du Studio qui sont prêts »), et partie registre de SM-01 | SM-03, SM-05, MAJ-DEPENDANCES-SECURITE lancés ; STU, G clos. [détail](decisions/D-144.md) |
| D-145 | Réponses du propriétaire du 2026-11-04 aux questions restantes du Studio | Décisions du propriétaire. [détail](decisions/D-145.md) |
| D-146 | SM-01B-STUDIO-DOCS-D145 lancé le 2026-11-04 (demande du propriétaire : « lance le lot pour mettre à jour les documents du Studio ») | SM-01B lancé. [détail](decisions/D-146.md) |
| D-147 | Autonomie d'ORCH rappelée par le propriétaire le 2026-11-04 | Décision du propriétaire. [détail](decisions/D-147.md) |
| D-148 | SM-02, SM-03 et SM-01B intégrés et clos le 2026-11-04 ; SM-04 et SM-03B lancés par ORCH en autonomie (D-147) | SM-02, SM-03, SM-01B clos ; SM-04, SM-03B lancés. [détail](decisions/D-148.md) |
| D-149 | Lot CAL-b (contrat, stockage et droits des jours de travail) intégré le 2026-11-04 | CAL-b intégré (Linux) ; CAL reste actif. [détail](decisions/D-149.md) |
| D-150 | Lot CAL-c (jours de chaque personne) lancé le 2026-11-04 par ORCH en autonomie (D-147) | CAL-c lancé. [détail](decisions/D-150.md) |
| D-151 | SM-05 (journal technique local) et SM-03B (parcours et maquette à jour de D-145) intégrés et clos le 2026-11-04 | SM-05, SM-03B clos (Linux). [détail](decisions/D-151.md) |
| D-152 | Ordre de passage sur `access/service.ts` ; SM-08 et DOC-STATUS-2026-11 lancés le 2026-11-04 par ORCH en autonomie (D-147) | SM-08, DOC-STATUS lancés. [détail](decisions/D-152.md) |
| D-153 | SM-06 lancé le 2026-11-04 par ORCH en autonomie (D-147), avant la fin de l'intégration de SM-04 | SM-06 lancé. [détail](decisions/D-153.md) |
| D-154 | SM-09 et SM-37 lancés le 2026-11-04 par ORCH en autonomie (D-147) | SM-09, SM-37 lancés. [détail](decisions/D-154.md) |
| D-155 | MAJ-DEPENDANCES-SECURITE intégré et clos le 2026-11-04 par ORCH | MAJ-DEPENDANCES-SECURITE clos. [détail](decisions/D-155.md) |
| D-156 | SM-04 intégré et clos ; CAL-c renvoyé en relance 1 (2026-11-04, ORCH en autonomie, D-147) | SM-04 clos ; CAL-c en relance. [détail](decisions/D-156.md) |
| D-157 | SM-06, SM-08, CAL-c (lot c et relance 1), SM-37 et DOC-STATUS-2026-11 intégrés et clos (2026-11-05, ORCH en autonomie, D-147) | Groupe clos ; SM-09 en relance 1. [détail](decisions/D-157.md) |
| D-158 | CAL-d et SM-07 lancés ; Demande 24 de CAL-c confiée à ORCH (2026-11-05, ORCH en autonomie, D-147) | CAL-d, SM-07 lancés. [détail](decisions/D-158.md) |
| D-159 | Demande 24 de CAL-c faite et intégrée par ORCH (2026-11-05) | Demande 24 close. [détail](decisions/D-159.md) |
| D-160 | CAL-d, SM-07 et la relance 1 de SM-09 intégrés et clos (2026-11-05, ORCH en autonomie, D-147) | Groupe clos ; SM-10 à lancer. [détail](decisions/D-160.md) |
| D-161 | SM-10 lancé le 2026-11-05 par ORCH en autonomie (D-147) | SM-10 lancé. [détail](decisions/D-161.md) |
| D-162 | CAL-e lancé le 2026-11-05 par ORCH en autonomie (D-147) | CAL-e lancé. [détail](decisions/D-162.md) |
| D-163 | CAL-e intégré et clos ; SM-10 renvoyé en relance 1 (2026-11-05, ORCH en autonomie, D-147) | CAL-e clos ; SM-10 en relance 1. [détail](decisions/D-163.md) |
| D-164 | CAL-f et CAL-r lancés en parallèle le 2026-11-05 par ORCH en autonomie (D-147) | CAL-f, CAL-r lancés. [détail](decisions/D-164.md) |
| D-165 | SM-10 renvoyé en relance 2 (2026-11-05, ORCH en autonomie, D-147) | SM-10 en relance 2. [détail](decisions/D-165.md) |
| D-166 | CAL-r intégré et clos ; CAL-f renvoyé en relance 1 (2026-11-05, ORCH en autonomie, D-147) | CAL-r clos ; CAL-f en relance 1. [détail](decisions/D-166.md) |
| D-167 | Pause demandée par le propriétaire le 2026-11-05 (« on va mettre en pause … on reprendra demain en fin d'après-midi ») | Pause. [détail](decisions/D-167.md) |
| D-168 | Reprise du 2026-11-08 (« tu peux tout lancer les quota sont revenu a zero ») ; SM-10 renvoyé en relance 3 | SM-10 en relance 3. [détail](decisions/D-168.md) |
| D-169 | CAL-f renvoyé en relance 2 (2026-11-08, ORCH en autonomie) | CAL-f en relance 2. [détail](decisions/D-169.md) |
| D-170 | CAL-g lancé le 2026-11-08 par ORCH en autonomie (D-147) ; CAL-k (rythme daté de l'équipe) décidé, lancé après l'intégration de CAL-f | CAL-g lancé. [détail](decisions/D-170.md) |
| D-171 | SM-10 et CAL-f intégrés et clos (2026-11-08, ORCH en autonomie, D-147) | SM-10 clos ; CAL-f clos. [détail](decisions/D-171.md) |
| D-172 | CAL-k lancé le 2026-11-08 par ORCH en autonomie (D-147) | CAL-k lancé. [détail](decisions/D-172.md) |
| D-173 | SM-11 lancé le 2026-11-08 par ORCH en autonomie (D-147) | SM-11 lancé. [détail](decisions/D-173.md) |
| D-174 | CAL-g et CAL-k intégrés et clos (2026-11-08, ORCH en autonomie, D-147) | CAL-g clos ; CAL-k clos. [détail](decisions/D-174.md) |
| D-175 | CAL-h lancé le 2026-11-08 par ORCH en autonomie (D-147) | CAL-h lancé. [détail](decisions/D-175.md) |
| D-176 | SM-11 livré, renvoyé en relance 1 (2026-11-08, ORCH en autonomie, D-147) | SM-11 en relance 1. [détail](decisions/D-176.md) |
| D-177 | CAL-i lancé le 2026-11-08 par ORCH en autonomie (D-147) | CAL-i lancé. [détail](decisions/D-177.md) |
| D-178 | Essai qualité des droits : liste `anyAccount` mise à jour (2026-11-08, ORCH en autonomie, D-147) | Essai qualité des droits vert. [détail](decisions/D-178.md) |
| D-179 | SM-11 et CAL-h intégrés et clos (2026-11-08, ORCH en autonomie, D-147) | SM-11 clos ; CAL-h clos. [détail](decisions/D-179.md) |
| D-180 | CAL-i intégré et clos, avec la reprise H1 (2026-11-08, ORCH en autonomie, D-147) | CAL-i clos ; H1 faite. [détail](decisions/D-180.md) |
| D-181 | CAL-j lancé le 2026-11-08 par ORCH en autonomie (D-147) | CAL-j lancé. [détail](decisions/D-181.md) |
| D-182 | CAL-j intégré et clos ; tous les lots du chantier CAL-JOURS-DE-TRAVAIL intégrés (2026-11-08, ORCH en autonomie, D-147) | CAL-j clos ; chantier CAL : lots tous intégrés. [détail](decisions/D-182.md) |
| D-183 | Réponses du propriétaire du 2026-11-09 aux questions du bilan du chantier des jours de travail (D-182) | F2, (h), I5 et mots tranchés. [détail](decisions/D-183.md) |
| D-184 | Réponses du propriétaire du 2026-11-09 aux questions du lot CAL-l (QL-1 à QL-6) | QL-1 à QL-6 tranchées. [détail](decisions/D-184.md) |
| D-185 | CAL-l lancé le 2026-11-09 par ORCH (D-147), pour les réponses du propriétaire D-183 et D-184 | CAL-l lancé. [détail](decisions/D-185.md) |
| D-186 | CAL-l livré, renvoyé en relance 1 (2026-11-09, ORCH en autonomie, D-147) | CAL-l en relance 1. [détail](decisions/D-186.md) |
| D-187 | Relance 1 de CAL-l relue, CAL-l renvoyé en relance 2 (2026-11-09, ORCH en autonomie, D-147) | CAL-l en relance 2. [détail](decisions/D-187.md) |
| D-188 | SM-12 et SM-13 lancés le 2026-11-10 par ORCH en autonomie (D-147) | SM-12 et SM-13 lancés. [détail](decisions/D-188.md) |
| D-189 | CAL-l intégré et clos (2026-11-10, ORCH en autonomie, D-147) ; chantier CAL-JOURS-DE-TRAVAIL : tous ses lots intégrés | CAL-l clos ; SM-12 et SM-13 à reprendre. [détail](decisions/D-189.md) |
| D-190 | Réponses du propriétaire du 2026-11-10 (D-188 : délai) | Studio entier ; Windows à la fin ; fusion faite. [détail](decisions/D-190.md) |
| D-191 | Confirmation en bloc par le propriétaire (2026-11-10 : « les questions c'est bon ») | Choix confirmés. [détail](decisions/D-191.md) |
| D-192 | SM-12 et SM-13 intégrés et clos (2026-11-10, ORCH en autonomie, D-147) | SM-12 et SM-13 clos ; SM-14, SM-15, SM-16, SM-33 à lancer. [détail](decisions/D-192.md) |
| D-193 | SM-14, SM-15 et SM-16 lancés le 2026-11-10 par ORCH en autonomie (D-147), sous Sonnet (D-190) | SM-14, SM-15, SM-16 lancés. [détail](decisions/D-193.md) |
| D-194 | SM-14, SM-15 et SM-16 intégrés et clos (2026-11-10, ORCH en autonomie, D-147) | SM-14, SM-15, SM-16 clos. [détail](decisions/D-194.md) |
| D-195 | SM-17 et SM-33 intégrés et clos (2026-11-11, ORCH en autonomie, D-147) | SM-17, SM-33 clos. [détail](decisions/D-195.md) |
| D-196 | SM-18 intégré et clos (2026-11-11, ORCH en autonomie, D-147) | SM-18 clos. [détail](decisions/D-196.md) |
| D-197 | SM-19 et SM-21 lancés (2026-11-11, ORCH en autonomie, D-147) | SM-19, SM-21 lancés. [détail](decisions/D-197.md) |
| D-198 | SM-20 et SM-21 intégrés et clos (2026-11-11, ORCH en autonomie, D-147) | SM-20, SM-21 clos. [détail](decisions/D-198.md) |
| D-199 | SM-22 lancé (2026-11-11, ORCH en autonomie, D-147) | SM-22 lancé. [détail](decisions/D-199.md) |
| D-200 | SM-19 intégré et clos (2026-11-11, ORCH en autonomie, D-147) | SM-19 clos. [détail](decisions/D-200.md) |
| D-201 | SM-22 intégré et clos (2026-11-11, ORCH en autonomie, D-147) | SM-22 clos. [détail](decisions/D-201.md) |
| D-202 | SM-23, SM-24 et SM-25 lancés (2026-11-11, ORCH en autonomie, D-147) | SM-23, SM-24, SM-25 lancés. [détail](decisions/D-202.md) |
| D-203 | SM-26 lancé ; SM-23 et SM-25 en relance 1 (2026-11-11, ORCH en autonomie, D-147) | SM-26 lancé. [détail](decisions/D-203.md) |
| D-204 | SM-23, SM-24 et SM-25 intégrés et clos (2026-11-11, ORCH en autonomie, D-147) | SM-23, SM-24, SM-25 clos. [détail](decisions/D-204.md) |
| D-205 | SM-31 avec SM-32, et SM-36 lancés (2026-11-11, ORCH en autonomie, D-147) | SM-31/32 et SM-36 lancés. [détail](decisions/D-205.md) |
| D-206 | SM-26, SM-31, SM-32 et SM-36 intégrés et clos (2026-11-11, ORCH en autonomie, D-147) | SM-26, SM-31, SM-32, SM-36 clos. [détail](decisions/D-206.md) |
| D-207 | SM-27 lancé (2026-11-11, ORCH en autonomie, D-147) | SM-27 lancé. [détail](decisions/D-207.md) |
| D-208 | SM-27 intégré et clos (2026-11-12, ORCH en autonomie, D-147) | SM-27 clos. [détail](decisions/D-208.md) |
| D-209 | SM-29 et SM-30 lancés (2026-11-12, ORCH en autonomie, D-147) | SM-29, SM-30 lancés. [détail](decisions/D-209.md) |
| D-210 | SM-29 et SM-30 intégrés et clos (2026-11-12, ORCH en autonomie, D-147) | SM-29, SM-30 clos. [détail](decisions/D-210.md) |
| D-211 | SM-34 lancé (2026-11-12, ORCH en autonomie, D-147) | SM-34, SM-35 lancés. [détail](decisions/D-211.md) |
| D-212 | SM-34 et SM-35 intégrés et clos ; le Studio de méthodes est assemblé (2026-11-12, ORCH en autonomie, D-147) | SM-34, SM-35 clos ; essai Windows et réponses du propriétaire attendus. [détail](decisions/D-212.md) |
| D-213 | Chemin d'un document confiné à son dossier (2026-11-12, ORCH en autonomie, D-147) | Point ouvert de D-212 fermé. [détail](decisions/D-213.md) |
| D-214 | Fin de l'application : quatre lots lancés en parallèle (2026-11-12, consigne du propriétaire) | FIN-A, FIN-B1, FIN-B2, FIN-D lancés. [détail](decisions/D-214.md) |
| D-215 | FIN-B1, FIN-B2 et FIN-D intégrés et clos (2026-11-13, ORCH en autonomie, D-147, D-214) | FIN-B1, FIN-B2, FIN-D clos. [détail](decisions/D-215.md) |
| D-216 | Audit avant diffusion, par domaine, en parallèle (2026-11-13, consigne du propriétaire) | AUD-1 à AUD-5 lancés. [détail](decisions/D-216.md) |
| D-217 | Audit avant diffusion, suite : AUD-7 et AUD-8 lancés ; revue adverse de FIN-A confiée à AUD-7 (2026-11-13, ORCH en autonomie, D-147, D-216) | AUD-7, AUD-8 lancés ; AUD-6 sur la tête de D-215. [détail](decisions/D-217.md) |
| D-218 | Dossier du propriétaire avant diffusion (2026-11-13, ORCH en autonomie, D-147, D-216) | Dossier du propriétaire prêt  [détail](decisions/D-218.md) |
| D-219 | Audit avant diffusion intégré et clos : FIN-A, AUD-1 à AUD-8, vague 2 V2-1 à V2-7 (2026-11-13, ORCH en autonomie, D-147, D-216, D-217) | FIN-A, AUD-1 à AUD-8, V2-1 à V2-7 clos  [détail](decisions/D-219.md) |
| D-220 | Audit avant diffusion, vague 3 : parcours transversaux (2026-11-13, ORCH en autonomie, D-147, D-216 ; consigne du propriétaire « ne te limite pas sur le nombre d’agents, il faut que ce soit prêt demain ») | W3-1 à W3-6 lancés. [détail](decisions/D-220.md) |
| D-221 | Audit avant diffusion, vague 3 intégrée et close : six parcours transversaux W3-1 à W3-6 (2026-11-13, ORCH en autonomie, D-147, D-220) | W3-1 à W3-6 clos ; aucun état de cas d’usage ne change. [détail](decisions/D-221.md) |
| D-222 | Audit avant diffusion, vague 4 : suites de la vague 3 (2026-11-13, ORCH en autonomie, D-147, D-221 ; consigne du propriétaire « ne te limite pas sur le nombre d’agents, il faut que ce soit prêt demain ») | W4-1 à W4-7 lancés. [détail](decisions/D-222.md) |
| D-223 | Migration des secrets : le coffre l’emporte (décision du propriétaire du 2026-11-13, appliquée par ORCH) | Ligne 4 des ajouts de l’audit tranchée ; UC-03, UC-40. [détail](decisions/D-223.md) |
| D-224 | Audit avant diffusion, vague 4 intégrée et close : W4-1 à W4-7 et W5-1 (2026-11-14, ORCH en autonomie, D-147, D-222) | W4-1 à W4-7 et W5-1 clos ; aucun état de cas d’usage ne change. [détail](decisions/D-224.md) |
| D-225 | Recette Windows facturable lancée une fois sur la version finale (2026-11-14, accord du propriétaire du 2026-11-13) | Recette Windows lancée ; résultat attendu. [détail](decisions/D-225.md) |
| D-226 | Résultat de la recette Windows unique (D-225, run 43643654092 sur `949d7f71`, 2026-11-14) et correctifs (2026-11-15) | Défauts du produit sous Windows corrigés (paquet, lien)  [détail](decisions/D-226.md) |
| D-227 | Réponses du propriétaire aux questions de D-226 (2026-11-15) et deux tranches lancées par ORCH | Risque résiduel de `read.ts` ratifié  [détail](decisions/D-227.md) |
| D-228 | D-227 intégrée et vérifiée : liste du dossier partagé sûre sans `O_NOFOLLOW` et flux de recette Windows avec LibreOffice, OneNote et parts (2026-11-15, ORCH en autonomie, D-147) ; tranches de preuve et de portabilité … | D-227 intégrée et vérifiée sous Linux  [détail](decisions/D-228.md) |
| D-229 | Réponses du propriétaire (points 7, 8 et 1 de la section D-226) ; preuves de la recette, portabilité Windows et six correctifs du produit intégrés et vérifiés (2026-11-15, ORCH en autonomie, D-147) | Réponses du propriétaire appliquées  [détail](decisions/D-229.md) |
| D-230 | Seconde recette Windows facturable, ciblée, lancée une fois (2026-11-15, accord du propriétaire du même jour) | Jouée le 2026-11-15 (run 43733136882) : aucun défaut du produit  [détail](decisions/D-230.md) |
| D-231 | Seconde recette Windows dépouillée ; correctifs d’ORCH ; trois tranches de durcissement lancées (2026-11-15, ORCH en autonomie, D-147) | Recette dépouillée  [détail](decisions/D-231.md) |
| D-232 | Trois tranches de D-231 intégrées et vérifiées : réception, modèles et copie anonymisée jamais à travers un lien (2026-11-16, ORCH en autonomie, D-147) | Tranches intégrées et closes ; troisième recette Windows après D-233. [détail](decisions/D-232.md) |
| D-233 | Réponses du propriétaire aux points 9 à 14 de la section D-226 ; signal de réception et disque sans lettre lancés (2026-11-15 et 2026-11-16, ORCH en autonomie, D-147) | Tranches lancées ; intégration en D-234. [détail](decisions/D-233.md) |
| D-234 | Réponses du propriétaire aux points 12, 15, 16 et 17 de la section D-226 ; grille des niveaux d’agent ; moment A des tranches du changement de dossier, de l’import d’un document et de l’avenant du disque sans lettre ; … | Moment A versé ; tranches lancées ; intégration au moment C de D-234. [détail](decisions/D-234.md) |
| D-235 | Moment C de l’étape 1 du disque sans lettre et de l’import d’un document sans lien ; signal de réception clos ; moment A de l’étape 2 versé ; étape b du changement de dossier et étape 2 lancées (2026-11-16, ORCH en … | Étape 1 et import intégrés localement  [détail](decisions/D-235.md) |
| D-236 | Moment C du changement de dossier, de l’étape 2 du disque sans lettre, du modèle dans un ancien format et de la course des droits ; import d’un document sans lien clos (2026-11-16, ORCH en autonomie, D-147) | Tranches intégrées et vérifiées sous Linux ; recette Windows ensuite. [détail](decisions/D-236.md) |
| D-237 | Troisième recette Windows facturable lancée une fois (2026-11-16, ORCH en autonomie, D-147) | Recette lancée ; dépouillement à suivre. [détail](decisions/D-237.md) |
| D-238 | Troisième recette Windows dépouillée ; essais adaptés ; deux petits correctifs d’écran (2026-11-17, ORCH en autonomie, D-147) | Recette dépouillée ; essais adaptés ; question au propriétaire. [détail](decisions/D-238.md) |
| D-239 | Quatrième recette Windows facturable, ciblée, lancée une fois (2026-11-17, ORCH en autonomie, D-147) | Recette lancée ; dépouillement à suivre. [détail](decisions/D-239.md) |
| D-240 | Quatrième recette Windows dépouillée ; règle de place corrigée pour un disque monté dans un dossier (étape 3 de `D233-DISQUE-SANS-LETTRE`) (2026-11-17, ORCH en autonomie, D-147) | Correctif intégré et vérifié sous Linux ; cinquième recette à décider. [détail](decisions/D-240.md) |
| D-241 | Cinquième recette Windows facturable, ciblée, lancée une fois (2026-11-17, ORCH en autonomie, D-147) | Recette lancée ; dépouillement à suivre. [détail](decisions/D-241.md) |
| D-242 | Cinquième recette Windows dépouillée (2026-11-17, ORCH en autonomie, D-147) | Recette dépouillée  [détail](decisions/D-242.md) |
| D-243 | Sixième recette Windows facturable, ciblée, lancée une fois (2026-11-17, ORCH en autonomie, D-147) | Recette lancée ; dépouillement à suivre. [détail](decisions/D-243.md) |
| D-244 | Sixième recette Windows dépouillée (2026-11-17, ORCH en autonomie, D-147) | Recette dépouillée ; « Autoriser » toujours à éprouver. [détail](decisions/D-244.md) |
| D-245 | Septième recette Windows facturable, ciblée, lancée une fois (2026-11-17, ORCH en autonomie, D-147) | Recette lancée ; dépouillement à suivre. [détail](decisions/D-245.md) |
| D-246 | Septième recette Windows dépouillée : le parcours « Autoriser » d’un disque monté sans lettre éprouvé sous Windows réel (2026-11-17, ORCH en autonomie, D-147) | Recette dépouillée ; « Autoriser » éprouvé sous Windows réel. [détail](decisions/D-246.md) |
| D-247 | Six chantiers récents clos (2026-11-17, ORCH en autonomie, D-147) | Six chantiers clos. [détail](decisions/D-247.md) |
| D-248 | Sept chantiers anciens clos ; lignes périmées du registre corrigées (2026-11-17, ORCH en autonomie, D-147 ; accord du propriétaire « oui fait comme ta recommandation ») | Sept chantiers clos. [détail](decisions/D-248.md) |
| D-249 | Lignes ouvertes de la coordination mises à jour (2026-11-17, ORCH en autonomie, D-147 ; accord du propriétaire « oui fait comme ta recommandation ») | Registre à jour. [détail](decisions/D-249.md) |
| D-250 | Tranches non bloquées faites : fin de SAV-4, bandeau en tête d’écran (D-3), guide SAV-9 et AP-T16 (2026-11-17, ORCH en autonomie, D-147 ; accord du propriétaire « oui fait comme ta recommandation ») | Intégré et vérifié sous Linux. [détail](decisions/D-250.md) |
| D-251 | Réponses du propriétaire aux deux questions de D-250 (2026-11-17) : « 1 : oui, 2 : oui, fait comme ta recommandation » | Intégré et vérifié sous Linux. [détail](decisions/D-251.md) |
| D-252 | Nuit du 17 au 18 novembre (ORCH en autonomie, D-147 ; consigne du propriétaire : « continue jusqu’à demain […] n’attend plus de réponse de ma part pour avancer ») : mention « Sauvegarde programmée » dans l’avancement … | Intégré et vérifié sous Linux. [détail](decisions/D-252.md) |
| D-253 | Plan validé par le propriétaire le 2026-11-18, relevé de la boîte à outils et lancement en parallèle | Lancé. [détail](decisions/D-253.md) |
| D-254 | Barre de sauvegarde en tête d’écran intégrée et vérifiée (2026-11-18, ORCH en autonomie, D-147 ; validée par le propriétaire dans D-253 : « barre de sauvegarde en tête d’écran ») | Fait. [détail](decisions/D-254.md) |
| D-255 | Dix chantiers de D-253 intégrés et clos (sauf CONN-M365, écrans à inscrire) ; réponses du propriétaire du 2026-11-18 (ORCH, D-147) | Fait. [détail](decisions/D-255.md) |
| D-256 | Onze chantiers lancés d'après les réponses du 2026-11-18 (ORCH, D-147) | Intégré (D-257). [détail](decisions/D-256.md) |
| D-257 | Onze chantiers de D-256 intégrés et clos ; réponses du propriétaire du 2026-11-19 (ORCH, D-147) | Fait. [détail](decisions/D-257.md) |
| D-258 | Six suites de D-257 inscrites, relues et lancées (ORCH, D-147) | Fait. [détail](decisions/D-258.md) |
| D-259 | Boîte à outils : vingt et un chantiers inscrits, relus et lancés en parallèle, sauf trois en attente (ORCH, D-147) | Fait. [détail](decisions/D-259.md) |
| D-260 | Vingt-cinq chantiers de D-258 et D-259 intégrés et vérifiés sur le produit assemblé (étapes livrées) ; réponses du propriétaire des 2026-11-19 et 2026-11-20 ; chantier ONGLETS-PLUS inscrit (ORCH, D-147) | Fait. [détail](decisions/D-260.md) |
| D-261 | Valideur et temps passés : réponse du propriétaire ; relance 3 de BAO-4 lancée (ORCH, D-147) | Fait. [détail](decisions/D-261.md) |
| D-262 | Vague suivante : moment A et neuf étapes lancées en parallèle (ORCH, D-147, CTRL-5) | Fait (étapes de la vague 1 intégrées et vérifiées) ; vagues 2 et 3 en attente. [détail](decisions/D-262.md) |
| D-263 | Tableau blanc maison et sondages dans les réunions : deux fiches écrites, relues et répondues (ORCH, D-147, CTRL-5) | En cours. [détail](decisions/D-263.md) |
| D-264 | Vingt-quatre questions de la vague D-262 répondues une par une par le propriétaire (ORCH, D-147) | En cours. [détail](decisions/D-264.md) |
| D-265 | Questions nouvelles nées des réponses D-264, répondues par le propriétaire (ORCH, D-147) | En cours. [détail](decisions/D-265.md) |
| D-266 | Huit sessions de niveau 1 lancées en parallèle : relances D-264/D-265 et deux étapes de la vague 2 (ORCH, D-147, CTRL-5) | Fait le 2026-11-22 (intégré, vérifié et envoyé  [détail](decisions/D-266.md) |
| D-267 | Vague D-267 : réponses du propriétaire et moment A (ORCH, D-147, CTRL-5) | Fait le 2026-11-23 (intégré, vérifié et envoyé ; suites dans D-268). [détail](decisions/D-267.md) |
| D-268 | Vague D-268 : fuites corrigées par la coordination et suites de D-267, moment A (ORCH, D-147, CTRL-5) | Fait le 2026-11-24 (fuites closes pour la vague ; intégré, vérifié et envoyé). [détail](decisions/D-268.md) |
| D-269 | Budget (BAO-8) : réponses du propriétaire sur le budget complet, le coût final estimé, le reste à faire et les années (ORCH, D-147) | Réponses consignées le 2026-11-23  [détail](decisions/D-269.md) |
| D-270 | Budget (BAO-8), suite de D-269 : réponses du propriétaire aux questions 6 à 14 de l'étape 4 et à deux questions nées de la relecture (ORCH, D-147) | Réponses consignées le 2026-11-23  [détail](decisions/D-270.md) |
| D-271 | Budget (BAO-8), suite de D-270 : cause d'un dépassement intégrée à l'outil, alerte toujours (question 15 de l'étape 4a et questions 16 à 18 nées de la relecture) (ORCH, D-147) | Réponses 1 à 24 consignées (2026-11-24 à 26)  [détail](decisions/D-271.md) |
| D-272 | Lancements en parallèle de la session du budget (ORCH, D-147, CTRL-5) | Lancé le 2026-11-26  [détail](decisions/D-272.md) |
| D-273 | Quatre suites en parallèle après le moment C de D-271 et D-272 (ORCH, D-147, CTRL-5) | Intégré et vérifié le 2026-11-27. [détail](decisions/D-273.md) |
| D-274 | Tout ce qui peut l'être, en parallèle, choisi par le propriétaire ; « Équipe et droits » débloqué (ORCH, D-147, CTRL-5) | Décidé le 2026-11-27  [détail](decisions/D-274.md) |
| D-275 | Droits simples : trois droits (Lecture, Modification, Suppression), par rubrique, avec des profils ; la grille fine est arrêtée (remplace D-274 (1)) (ORCH, D-147, CTRL-5) | Décidé le 2026-12-01  [détail](decisions/D-275.md) |
| D-276 | Droits simples : profils d'exemple livrés ; la Modification d'aujourd'hui perd la suppression ; archiver demande la Suppression (ORCH, D-147, CTRL-5) [détail](decisions/D-276.md) |
| D-277 | Droits simples : les profils d'exemple sont ajoutés par un geste de l'administrateur, jamais par une migration (ORCH, D-147, CTRL-5) | Décidé le 2026-12-02  [détail](decisions/D-277.md) |
| D-278 | Retrait d'accès : les heures déjà faites restent dans le projet ; le reste à faire passe à qui reprend les fonctions (ORCH, D-147, CTRL-5) | Décidé le 2026-12-03  [détail](decisions/D-278.md) |
| D-279 | Droits simples : faire avancer une tâche qui se répète est une Modification (ORCH, D-147, CTRL-5) | Décidé le 2026-12-03  [détail](decisions/D-279.md) |
| D-280 | Priorité : finir la boîte à outils, l'écran et les nettoyages avant « droits et équipe » et la synchronisation (ORCH, D-147, CTRL-5) | Décidé le 2026-12-04  [détail](decisions/D-280.md) |
| D-281 | Ordre : tout le reste est fini avant de relancer « droits et équipe » et la synchronisation (ORCH, D-147, CTRL-5) | Décidé le 2026-12-04. [détail](decisions/D-281.md) |
| D-282 | Finaliser les sept anciens chantiers encore « actifs » avant les droits et la synchronisation (ORCH, CTRL-5) [détail](decisions/D-282.md) |
| D-283 | Sauvegarde programmée : construire (report d'un accord du propriétaire du 2026-10-24, demande D-22 du chantier SAV) (ORCH) [détail](decisions/D-283.md) |
| D-284 | Connecteurs, ODB et compte rendu par modèle : réponses du propriétaire aux questions groupées du 2026-12-05 (ORCH, D-282) | Décidé le 2026-12-05. [détail](decisions/D-284.md) |
| D-285 | GLPI 11 et suivants : connexion par la page de GLPI dans le navigateur (ORCH, D-284, CF-FINALISATION T7) | Décidé le 2026-12-05. [détail](decisions/D-285.md) |
| D-286 | Import `.odb` sous Debian 13 à jour (LibreOffice 26.8) : conduite tout de suite, puis qualification de 26.8 (ORCH, ODB-FINALISATION) | Décidé le 2026-12-05. [détail](decisions/D-286.md) |
| D-287 | Tout faire de A à Z avec ProjectOS avant l'essai Windows (ORCH, D-282) | Décidé le 2026-12-05. [détail](decisions/D-287.md) |
| D-288 | Mandat « autonomie du chef de projet de A à Z » (ORCH) | Décidé le 2026-12-07. [détail](decisions/D-288.md) |
| D-289 | Mandat D-288 : quatre arbitrages du propriétaire ; V1 = un poste Windows, pour le chef de projet seul, sans serveur (ORCH) | Décidé le 2026-12-07. [détail](decisions/D-289.md) |
| D-290 | Mandat D-288 : quatre arbitrages du propriétaire pendant la vague 3 (ORCH) | Décidé le 2026-12-07. [détail](decisions/D-290.md) |
| D-291 | Mandat D-288 : quatre arbitrages du propriétaire après la vague 3 (ORCH) | Décidé le 2026-12-07. [détail](decisions/D-291.md) |
| D-292 | Un chantier = une conversation (ORCH, CTRL-5) | Décidé le 2026-12-07. [détail](decisions/D-292.md) |
| D-293 | Mandat D-288 : deux arbitrages du propriétaire à la vague 5 (ORCH) | Tranches l3-6 (Kanban, choix par projet) et ch-rd (réserves suivies et tâches liées) : cadrage, consignes, une session chacune (D-292) [détail](decisions/D-293.md) |
| D-294 | Mandat D-288 : type « Réserve » dans les méthodes fournies (ORCH) | Tranche ch-rd-m : cadrage, consigne, une session (D-292), après l'intégration de ch-rd [détail](decisions/D-294.md) |
| D-295 | Mandat D-288 : une réserve ne compte pas dans l'avancement (ORCH) | Relance 1 de ch-rd-m (extension d'attribution CH-342). [détail](decisions/D-295.md) |
| D-296 | Mandat D-288 : état de la collecte sur l'écran public de la salle (ORCH) | Tranche r1-public (CH-347). [détail](decisions/D-296.md) |
| D-297 | Mandat D-288 : visa exigé d'un rôle donné par son délégataire (ORCH) | Tranche J4 (S04-b, S04-c), après l'intégration de s24a. [détail](decisions/D-297.md) |
| D-298 | Mandat D-288 : rôle affiché sur un visa passé (ORCH) | Tranche J4-b (vague 7 bis), avec D-301 dans la même migration. [détail](decisions/D-298.md) |
| D-299 | Mandat D-288 : note de réunion privée (ORCH) | Tranche r3-avant (RD-2g, vague 7 bis). [détail](decisions/D-299.md) |
| D-300 | Mandat D-288 : transcription et brouillon à la clôture (ORCH) | Tranche r2-source (RD-3a, vague 7 bis). [détail](decisions/D-300.md) |
| D-301 | Mandat D-288 : visa reçu inscrit après coup (ORCH) | Tranche J4-b (vague 7 bis), même migration que D-298. [détail](decisions/D-301.md) |
| D-302 | Mandat D-288 : forme du dossier exporté d'un projet (ORCH) | Tranche s36a1 (S36-a, vague 7) ; relecture d'un dossier chiffré : s36a2. [détail](decisions/D-302.md) |
| D-303 | Mandat D-288 : contenu du dossier exporté d'un projet (ORCH) | Tranche s36a1 (vague 7). [détail](decisions/D-303.md) |
| D-304 | Mandat D-288 : test du micro avant la séance (ORCH) | Tranche r3-micro (RD-1b, vague 7). [détail](decisions/D-304.md) |
| D-305 | Mandat D-288 : LibreOffice pour les fichiers Office reçus (ORCH ; Q2) | Lot 2 (T-MOTEURS close pour la V1  [détail](decisions/D-305.md) |
| D-306 | Mandat D-288 : messagerie visée en V1 (ORCH ; Q7) | Lot 2 bis (B-5, B-6, S13, S17), réunion chez un tiers (TI-0, TI-Teams). [détail](decisions/D-306.md) |
| D-307 | Mandat D-288 : signature électronique hors V1 (ORCH ; Q8) | Lot 2 (tranche 15, S24-c). [détail](decisions/D-307.md) |
| D-308 | Mandat D-288 : lien d'accès d'une réunion à l'export (ORCH) | Tranches r3-avant et s36a2 (vague 7 bis) ; aucun changement. [détail](decisions/D-308.md) |
| D-309 | Mandat D-288, vague 9 : réponses du propriétaire dans les fils de tranche (ORCH) | Décidé le 2026-12-10 ; inscrit à l'intégration de la vague 9. [détail](decisions/D-309.md) |
| D-310 | Mandat D-288, vagues 10 et 11 : réponses du propriétaire aux questions de fin de mandat (ORCH) | Décidé le 2026-12-11. [détail](decisions/D-310.md) |
| D-311 | Mandat D-288, vague 12 : réponses du propriétaire Q10 et Q11 (ORCH) | Décidé le 2026-12-11 ; inscrit à l'intégration de la vague 12. [détail](decisions/D-311.md) |
| D-312 | Suites de l'audit du 2026-12-11, étape 1 (corrections faisables sans poste Windows) | Décidé le 2026-12-11. [détail](decisions/D-312.md) |
| D-313 | Retrait du travail en équipe (V1 locale) | Décidé le 2026-12-11 (D-312), appliqué le 2026-12-12. [détail](decisions/D-313.md) |
| D-314 | Lot atomique de l'écran (constat DATA-01 de l'audit) | Décidé le 2026-12-12. [détail](decisions/D-314.md) |
| D-315 | Chiffrement des données de l'espace sur le poste (constat SEC-01 de l'audit) | Décidé le 2026-12-14. [détail](decisions/D-315.md) |
| D-316 | Rappels quotidiens application « fermée » (constat AUTO-01 de l'audit, EP-14, US-048) | Décidé le 2026-12-14. [détail](decisions/D-316.md) |
| D-317 | Registre unique des décisions (constat FUN-07 de l'audit, story US-032) | Décidé le 2026-12-14. [détail](decisions/D-317.md) |
| D-318 | Assistant IA avec Claude (chantier ASSISTANT-IA-CLAUDE, EP-15 de l'audit du 2026-12-11) | Décidé le 2026-12-14. [détail](decisions/D-318.md) |
| D-319 | Une personne, une fiche (constat DATA-02 de l'audit, US-011) | Décidé le 2026-12-14 (numéro attribué par la coordination). [détail](decisions/D-319.md) |
| D-320 | Demandes, programmes et arbitrages du portefeuille (constats FUN-02, FUN-03 et FUN-08 de l'audit) | Décidé le 2026-12-14. [détail](decisions/D-320.md) |
| D-321 | Un seul lieu par concept : doublons d'écrans retirés et Kanban qui suit le statut (audit du 2026-12-11, US-020 FUN-10 et US-029 UX-04) | Décidé le 2026-12-14. [détail](decisions/D-321.md) |
| D-322 | Recherche plein texte, PDF compris (constat FUN-09 de l'audit, US-038) | Lancé par la coordination le 2026-12-14 (« recherche plein texte » du périmètre validé par le propriétaire) [détail](decisions/D-322.md) |
| D-323 | Recalcul du planning à la manière de Microsoft Project (constat FUN-05 de l'audit, story US-051, EP-16) | Lancé par la coordination le 2026-12-14 (« planning avancé » du périmètre validé par le propriétaire) [détail](decisions/D-323.md) |
| D-324 | L'assistant IA propose des changements, la personne valide (suite d'ASSISTANT-IA-CLAUDE, D-318) | Décidé le 2026-12-14. [détail](decisions/D-324.md) |
| D-331 | Partie locale dans un processus séparé : la fenêtre ne se fige plus (constat ARCH-01 de l'audit, US-017) | Décidé le 2026-12-14. [détail](decisions/D-331.md) |
| D-325 | Coffre sans mode en clair et vérifications automatiques (audit du 2026-12-11 : SEC-05 / US-008, QA-02 / US-002, SEC-06 / US-003) | Lancé par la coordination le 2026-12-14 (chantier technique groupé de l'audit). [détail](decisions/D-325.md) |
| D-329 | Planning : écarts restants avec Microsoft Project, marges dessinées, planning de référence (suite de D-323, EP-16, UC-16, UC-19) | Lancé par la coordination le 2026-12-14 (suite de D-323). [détail](decisions/D-329.md) |
| D-333 | Planning : suivre le réel (pourcentage achevé, début réel, fin réelle), écart référence ↔ réel, recalcul qui respecte le réalisé ; marge et référence d'un jalon et d'un parent (suite de D-323 et D-329, EP-16, UC-16, … | Lancé par la coordination le 2026-12-14 (suite de D-329). [détail](decisions/D-333.md) |
| D-337 | Planning : échanger l'avancement avec Microsoft Project (export du Gantt en XML de projet, import du réel et de la référence), travail en retard reporté au recalcul, avancement saisi depuis la fiche (suite de D-333, … | Lancé par la coordination le 2026-12-14 (suite de D-333). [détail](decisions/D-337.md) |
| D-343 | Fichiers de code géants découpés par sous-domaine (constat ARCH-03 de l'audit du 2026-12-11, US-053, EP-16) [détail](decisions/D-343.md) |
| D-326 | Corbeille commune et suppression définitive (constats DATA-03 et DATA-05 de l'audit, US-015 et US-016) | Lancé par la coordination le 2026-12-14 (chantiers de l'audit). [détail](decisions/D-326.md) |
| D-328 | Une seule capacité par personne, sur sa fiche (constat DATA-04 de l'audit, US-012), et suites des limites de D-319 | Décidé le 2026-12-14 (numéro attribué par la coordination). [détail](decisions/D-328.md) |
| D-332 | Ouvrir la décision elle-même depuis le registre ; responsable proposé par l'assistant IA (limites de D-320 et de D-324) [détail](decisions/D-332.md) |
| D-330 | Essais allégés et documentation à jour (constats QA-04, QA-05 et DOC-01 de l'audit, US-024, US-025, US-022) | Décidé le 2026-12-14 ; complété le 2026-12-15. [détail](decisions/D-330.md) |
| D-340 | Menu par activité, mots simples, coffre proposé au moment où il sert, fichiers choisis par le dialogue du système (constats UX-01, UX-02, UX-03 de l'audit du 2026-12-11, US-044, US-045, US-046, EP-13) | US-044 avancée (test utilisateur à mener), US-045 et US-046 faites. [détail](decisions/D-340.md) |
| D-336 | Accessibilité mesurée des écrans principaux (constat ACC-01 de l'audit du 2026-12-11, US-047, EP-13) | US-047 avancée : mesure automatique en place et verte  [détail](decisions/D-336.md) |
| D-334 | Transcription locale : construction reproductible, installateur allégé, modèle au premier usage, mesure du vrai moteur (constat OPS-01 de l'audit, US-004) [détail](decisions/D-334.md) |
| D-344 | Masquage avant envoi à une IA mesuré ; prénom, parties de nom et noms annoncés par une civilité masqués ; aperçu exigé avant tout envoi (constat SEC-08 de l'audit du 2026-12-11, US-050, UC-41) | Lancé par la coordination le 2026-12-15. [détail](decisions/D-344.md) |
| D-346 | Vérifier les réponses d'une IA sur le vrai service, avec preuve datée (constat AI-01 de l'audit du 2026-12-11, US-043, UC-41) | Lancé par la coordination le 2026-12-15. [détail](decisions/D-346.md) |
| D-345 | Générer un document par ligne d'une liste (publipostage) ; l'édition des classeurs reste dans le tableur (constat FUN-12 de l'audit du 2026-12-11, US-052, UC-25) | Lancé par la coordination le 2026-12-15. [détail](decisions/D-345.md) |
| D-327 | Écrans chargés à la demande pour un démarrage plus rapide (constat ARCH-04 de l'audit, story US-018) [détail](decisions/D-327.md) |
| D-335 | RAID complet, budget à une seule source, mise en production (audit EP-10 : US-035 FUN-06, US-036 DATA-07, US-037 FUN-11) | Lancé par la coordination le 2026-12-14. [détail](decisions/D-335.md) |
| D-338 | Mise à jour de l'application sans serveur, avis de version signé et installateur contrôlé (constat SEC-04 de l'audit, partie « mise à jour » de US-006) | Choix de la session, consigne de la coordination  [détail](decisions/D-338.md) |
| D-342 | Moteur de base stable : plus aucune trace de `node:sqlite` (constat ARCH-02 de l'audit, US-014) [détail](decisions/D-342.md) |
| D-349 | Essai du paquet Windows sans runtime sherpa-onnx rendu indépendant du lecteur OneNote préparé [détail](decisions/D-349.md) |
| D-350 | Verrouillage contre les détournements : extensions non signées refusées par défaut, correcteur sans réseau dans toutes les sessions (US-005, US-007, US-056 de l'audit) [détail](decisions/D-350.md) |
| D-341 | Ouvrir les formats sans composant à installer (constat INT-02 de l'audit, US-040, EP-12) | Recette Windows par le propriétaire : ouvrir un `.accdb`, un `.one`, et projeter un `.pptx` en séance sur un poste avec Office sans LibreOffice ni Java [détail](decisions/D-341.md) |
| D-353 | Invitation envoyée par la messagerie du projet ; dépendance morte nodemailer retirée (constat INT-04 de l'audit du 2026-12-11, US-021) ; US-015 et US-045 constatées déjà faites | Lancé par la coordination le 2026-12-15 (chantiers de l'audit). [détail](decisions/D-353.md) |
| D-361 | Sources des logiciels libres livrés et droits LGPL (suite de D-341) | Relecture juridique avant diffusion ; adresse de contact à la publication. [détail](decisions/D-361.md) |
| D-356 | Méthodes prêtes à l’emploi proposées dans « Nouveau projet » ; au Studio, rubriques des modèles de documents fournis que la méthode ne remplit pas (suite de D-352) | Décidé le 2026-12-15. [détail](decisions/D-356.md) |
| D-355 | Transcription Teams téléchargée en Word importée comme les autres transcriptions (constat FUN-13 de l'audit du 2026-12-11, US-041, EP-12) [détail](decisions/D-355.md) |
| D-352 | Méthodes fournies complètes : parties prenantes, marchés et recette servis par défaut ; note de cadrage remplie par les deux méthodes ; un parcours e2e par méthode fournie (constats FUN-01, FUN-04 et QA-03 de l'audit du … | Décidé le 2026-12-15. [détail](decisions/D-352.md) |
| D-351 | Gestes en plusieurs écritures passés en un seul lot ; date d'un jalon protégée contre l'écrasement (constats DATA-01 et DATA-08 de l'audit du 2026-12-11, US-009 et US-010) [détail](decisions/D-351.md) |
| D-354 | Assistant « Tous les projets » et recherche par le sens, sans modèle (constat AI-02 de l'audit du 2026-12-11, US-049, UC-41) | Lancé par la coordination le 2026-12-15. [détail](decisions/D-354.md) |
| D-348 | Cinq parties dans l'application, menu de gauche propre à chaque partie, projet rangé en Piloter / Gouverner / Produire (demande du propriétaire du 2026-12-15 : « des parties bien distinctes ») | Choix du propriétaire du 2026-12-15 ; remplace la partie « menu » de D-340. [détail](decisions/D-348.md) |

## Faits historiques utiles, sans portée universelle

- Dans une ancienne méthodologie, le livrable autonome `Expression_Besoin` a été retiré et son contenu pertinent fusionné dans la Note de cadrage. Une ancienne référence à ce fichier ne rétablit pas le livrable.
- Les statuts documentaires historiques de l'application actuelle sont `Brouillon`, `À valider`, `Validé`, `Validé sous réserve`, `Refusé`. Ils ne deviennent pas des statuts universels du nouveau noyau.
- Les dossiers historiques `04_Lancement` et `06_REALISATION` appartiennent à cet ancien corpus. Leur nommage ne doit pas être changé au cours d'une éventuelle migration sans décision explicite.

## Pistes étudiées, non retenues comme décisions définitives

- SQLite pour la persistance locale. *Confirmé le 2026-09-27 (D-15).*
- Tauri, .NET, Electron ou autre framework desktop. *Electron confirmé le 2026-09-27 (D-15).*
- Bibliothèques précises pour Gantt, Office, audio, transcription ou IA.
- Format exact des packs de méthode, plugins et espaces de travail.
- Fournisseurs de modèles IA et leur mode de distribution.

## Hypothèses de travail adoptées pour avancer (non validées, 2026-09-26)

Pour construire la première tranche sans attendre, la coordination a retenu des hypothèses **réversibles**, prototypées
et documentées. Elles ne sont pas des décisions de l'utilisateur tant qu'elles ne figurent pas dans le tableau des
décisions confirmées ci-dessus.

| ID | Hypothèse | Référence | Réversibilité |
|---|---|---|---|
| H-01 | Stack Electron + TypeScript + React *(confirmée : D-15)* | ADR-0001 | Noyau et interface réutilisables ; backend Node à réécrire si Tauri, tout à réécrire si .NET |
| H-02 | SQLite intégré (`node:sqlite`), un dossier par espace *(SQLite confirmé : D-15 ; « un dossier par espace » à revoir avec la synchronisation, D-13)* | ADR-0002, ADR-0008 | Port `Db` : bascule `better-sqlite3` en un fichier |
| H-03 | Métamodèle : types configurables, traits, rôles, conditions déclaratives | ADR-0003 | Structurant : à valider avec le Studio (chantier B) |
| H-04 | API interne unique validée ; historique en ajout seul ; propositions validées par un humain | ADR-0004, ADR-0005 | Structurant, conforme à D-04, D-05, D-08 |
| H-05 | Installateur NSIS par utilisateur, non signé, sans mise à jour automatique *(mise à jour vérifiée ajoutée par D-338, désactivée tant qu'aucune clé de publication n'est posée ; nom provisoire et mises à jour manuelles confirmés, R-05 ; nom définitif et signature choisis par le propriétaire avant la diffusion, aucun achat de certificat, R-24 : D-28)* | ADR-0009 | Paramétrage de packaging |
| H-06 | Vérification Windows sur le poste de l'utilisateur (pas de GitHub Actions, confirmé le 2026-09-26) *(confirmée à nouveau, R-10)* | `VERIFICATION_WINDOWS.md` | Procédure |

Les méthodes fournies « simple », « par phases » et « vierge » sont des exemples génériques de produit, modifiables par
copie ; elles ne contiennent aucune règle propre à une organisation.

## Arbitrages à documenter avant la tranche concernée

Voir Questions ouvertes (archivé : `git show 36ebb85d1:docs/OPEN_QUESTIONS.md`). Toute nouvelle décision doit préciser sa date, sa motivation, ses conséquences et les alternatives examinées. Une proposition technique n'est pas validée par sa simple présence dans ce dépôt.



## Arbitrages ciblés du propriétaire — 13 octobre 2026

- **R-FONC002-ONE** : exception A3 exclusivement pour le lecteur ONE audité onenote_parser et onenote_parser_macros 2.0.0, révision fa4d7a044324af3bfe68727704a9789a08b36a3c, MPL-2.0. Provenance, graphe, notices et accès aux sources couvertes correspondantes obligatoires ; redistribution dans un Larger Work propriétaire à examiner sous MPL3.3 sans extension globale aux composants MPL. Compatibilité réelle et corpus fictif redistribuable requis avant adoption et déclaration de capacité. Moteur existant repris, pas de réécriture sans justification documentée.
- **R-FONC002-XLSB** : source officielle SheetJS CE Apache-2.0 figée et vérifiée, droits réseau temporaires git.sheetjs.com/cdn.sheetjs.com, intégration locale hors ligne, tests réels et pertes documentées. Aucun vieux npm vulnérable ni miroir tiers non vérifié.
- **R-FONC004-WINDOWS** : préparation et lancement de GitHub Actions Windows temporaires pour X4 autorisés pour cette campagne ; remplace exclusivement l’interdiction historique Actions H-06/R-10 dans cette portée. Sentinelles fictives et tentatives réelles d’accès aux fichiers, réseau, processus, secrets, permissions, révocation et courtier. Aucun sandbox affaibli ; win32 reste inactive avant qualification complète, VM11 non administrateur complémentaire si nécessaire. Aucun coût supplémentaire autorisé sans arbitrage nouveau ; refus API de lecture facturation ne prouve pas la gratuité.
- **Clôture** : preuves, matrice, inventaire de licences et FONC-002/004 ne changent qu’après vérifications concluantes. ODB et MPP restent explicitement partiels. Poursuite sans nouvelle sollicitation, sauf sécurité/licence/coût supplémentaire.

## Arbitrages du propriétaire — 15 octobre 2026 (R-53)

- Suites de la reprise du 14 octobre, douze sujets, toutes les recommandations de la coordination retenues : « 1B, 2B, 3B, 4C, 5C, 6A+B, 7A, 8C, 9A, 10A, 11A, 12B ». Détail : `coordination/REGISTRE_DECISIONS.md` (R-53) et `coordination/reponses/REP-20261015-R-53.md`.
- Le lecteur ONE ne s'exécute plus que confiné (Bubblewrap, sous Linux) : prérequis du système, sans repli non confiné.
- Qualification Windows : GitHub Actions Windows pour les essais automatiques, machine virtuelle Windows 11 locale pour l'installateur, l'audio et la recette humaine ; aucune signature, diffusion de test restreinte jusque-là. Chaque exécution Windows facturable attend l'accord du propriétaire.


## Arbitrages du propriétaire — 18 octobre 2026 (fiches de conception du 2026-10-17)

Réponses données dans la conversation, question par question
(`git show 36ebb85d1:docs/conception/propositions-2026-10-17/DECISIONS_A_PRENDRE.md`) :

| Code | Décision |
|---|---|
| D-SD-0 | A : documents, finances, portefeuille, imports et packs sont synchronisés entre les postes d'une équipe, chacun avec ses limites écrites [détail](decisions/D-SD-0.md) |
| I-1 | La synchronisation des capacités, intégrée le 2026-10-17 (`5b755ca9`), est gardée (cohérente avec D-SD-0 = A). |
| I-2 | A : reporter un écart d'un document dans la fiche du projet exige « Lire un projet » et « Modifier un projet ». |
| I-3 | A : un lecteur partiel voit le vrai statut d'un projet dans la liste des projets. |
| I-4 | A : en mode individuel, une ressaisie identique par l'API qui change l'heure et l'auteur d'une capacité est une limite acceptée. |
| I-5 | A : une saisie égale à la valeur du point, concurrente d'une autre écriture de la même capacité, est refusée sans conflit à arbitrer. |
| D-SD-1 | A : une version créée sur un poste en équipe reste « en attente » sans numéro jusqu'au point, puis prend son numéro dans l'ordre du point [détail](decisions/D-SD-1.md) |
| D-SD-2 | B : un compte en accès partiel qui lit un document en reçoit le fichier à la demande, en lecture seule (tranche T5)  [détail](decisions/D-SD-2.md) |
| D-SD-3 | A : un import en équipe au-delà de 4 Mio par opération est refusé avec une explication et un découpage proposé [détail](decisions/D-SD-3.md) |
| D-SD-4 | C : aucun espace d'équipe n'est encore utilisé sur plusieurs postes réels  [détail](decisions/D-SD-4.md) |
| D-SD-5 | Aucune limite de taille d'un document en usage individuel [détail](decisions/D-SD-5.md) |
| D-SD-6 | A : une version à contenu actif (macros, scripts) reçue d'un autre membre déclenche un avertissement avant sa première ouverture sur ce poste [détail](decisions/D-SD-6.md) |
| D-SD-7 | Le choix est laissé à l'administrateur de l'équipe entre la présence en direct (« Marie modifie ce document », versions parallèles signalées) et la coédition en direct par un connecteur facultatif (Microsoft 365, … [détail](decisions/D-SD-7.md) |
| D-SD-8 | A : l'invité d'une réunion reçoit en lecture seule les documents produits par la réunion (par exemple le fichier du compte rendu) [détail](decisions/D-SD-8.md) |
| D-SD-9 | A : le travail jamais accepté par le point (accès au projet perdu, écriture refusée) est gardé dans un dossier de récupération propre au poste, présenté à la personne, exportable et effaçable par elle  [détail](decisions/D-SD-9.md) |
| D-SD-10 | Les trois options restent possibles pour un modèle privé (sur le poste de son auteur  [détail](decisions/D-SD-10.md) |
| D-SD-11 | A : le fichier d'origine d'un import reste sur le poste qui importe  [détail](decisions/D-SD-11.md) |
| D-SD-12 | B : publier une nouvelle version d'un modèle exige d'être connecté au point. [détail](decisions/D-SD-12.md) |
| D-SD-13 | A : une validation faite pendant qu'une autre version arrive est refusée par le point  [détail](decisions/D-SD-13.md) |
| D-UC08-7 (1) | Une personne qui lit les réunions d'un projet, sans lire ses actions, voit le compte rendu en entier et le titre des éléments de la réunion ; elle n'ouvre pas un élément qui ne la concerne pas. Une personne désignée sur une action (responsable ou intervenante) doit pouvoir ouvrir cette action et ses documents liés : voir D-UC08-ACC. *2e phrase (« doit pouvoir ouvrir ») remplacée par UC08-DESIGNE-LIT puis par la grille, REV-DR-8 et REV-DR-12 (a) (2026-10-20).* |
| D-UC08-ACC | Accès d'une personne désignée sur une action qu'elle ne lit pas : le mode est choisi par l'administrateur ou par le créateur de la réunion, parmi trois : demande d'accès à l'administrateur, accès automatique en lecture, … [détail](decisions/D-UC08-ACC.md) |
| D-UC08-7 (2) | R1 : « Préparer le compte rendu » reste possible pour tout rédacteur de la réunion, même s'il ne lit pas tous les éléments repris. |
| D-UC08-8 | (b) avec la règle D-UC08-ACC : le titre d'un élément repris à l'ordre du jour ou visé par une proposition reste visible au lecteur de la réunion  [détail](decisions/D-UC08-8.md) |
| D-UC08-2 | Un compte qui ne lit qu'une partie d'un projet est en lecture seule partout, imposée par le noyau, sauf sur les actions où il est désigné (accès selon D-UC08-ACC) [détail](decisions/D-UC08-2.md) |
| D-UC08-3 | (c) : quand le compte ne peut certainement pas modifier un élément, les boutons de modification sont absents, avec une note qui l'explique (même règle que le menu, R-51) [détail](decisions/D-UC08-3.md) |
| D-UC08-5 | (A) : pas de droits par champ pour l'instant ; la limite est écrite. [détail](decisions/D-UC08-5.md) |
| D-UC08-6 | (A) : pas de vue réservée à des rôles pour l'instant  [détail](decisions/D-UC08-6.md) |
| D-CF-1 | A : pour la sortie, un connecteur est « vérifié » après un essai contre un serveur simulé, dans l'application assemblée, avec la recette Windows (le propriétaire assouplit ici, pour les connecteurs, la règle « un test … [détail](decisions/D-CF-1.md) |
| D-CF-2, D-CF-3 | Livrer d'abord les connecteurs des outils les plus utilisés (choix laissé à la coordination, sur des données d'usage publiques), et permettre d'en ajouter facilement de spécifiques (D-CF-10). |
| D-CF-4 | B : chaque organisation enregistre sa propre application OAuth et saisit son identifiant  [détail](decisions/D-CF-4.md) |
| D-CF-5 | Sens choisi par connexion par l'administrateur : lecture seule par défaut pour les tickets et les contacts, deux sens activables  [détail](decisions/D-CF-5.md) |
| D-CF-6 | B : avant la sortie, les écritures des connecteurs sont répliquées par le point comme les autres données  [détail](decisions/D-CF-6.md) |
| D-CF-7 | CardDAV et LDAP (annuaire d'entreprise, Active Directory) dès la sortie. [détail](decisions/D-CF-7.md) |
| D-CF-8 | B : publication vers le wiki page par page, trace exacte, reprise sans doublon. [détail](decisions/D-CF-8.md) |
| D-CF-10 | Project OS crée un connecteur à partir du nom de l'outil ou d'un lien : détection automatique sans IA (standards OpenAPI, CardDAV, WebDAV, RSS et catalogue d'outils connus), puis assistant IA facultatif pour un outil … [détail](decisions/D-CF-10.md) |
| D-CF-11 | A et B : un connecteur apporté par une extension est rejoué contre son profil simulé à l'installation, affiché avec son origine, puis « conçu » jusqu'à un test de connexion réussi et tracé [détail](decisions/D-CF-11.md) |
| D-CF-12 | B2, portée S1 : pour les nouvelles sources entrantes, la trace ne garde pas les valeurs reçues et la base des liens les garde en empreinte  [détail](decisions/D-CF-12.md) |
| D1 (assistants) | B : l'assistant Projet répond aux questions sourcées, fait le point et propose des créations d'objets acceptées ou refusées par la personne ; les modifications viendront ensuite ; pas de portefeuille. |
| D2 (assistants) | B + E : l'assistant Administration répond sur la configuration des méthodes, propose une modification d'un brouillon de méthode appliquée par la personne, et aide à partir du guide ; ni comptes, ni rôles, ni journal. |
| D3 (assistants) | Les données envoyées à l'IA sont choisies par l'administrateur ; par défaut, le minimum (références, titres, états, phase, dates), textes longs, personnes et montants seulement s'ils sont cochés. |
| D4 (assistants) | A : les réponses sont gardées sur le poste, visibles et effaçables par leur seul auteur, et figurent dans les sauvegardes. |
| D5 (assistants) | (a) A et (b) A : en équipe, propositions en brouillon puis « Publier dans l'équipe » ; les copies partielles reçues ne sont jamais envoyées. |
| D6 (assistants) | A : une case d'accord par assistant, aucune cochée d'avance ; un assistant ou une donnée ajoutés demandent un nouvel accord. |
| D7 (assistants) | Le droit d'interroger un assistant reste un droit attribuable dans les rôles ; le groupe « fournisseurs » est renommé à l'écran en un nom plus parlant, par exemple « Utilisation de l'IA ». |
| D8 (assistants) | A : la justification d'une proposition est gardée avec la réponse, visible de son seul auteur ; la proposition porte une mention fixe. |
| D9 (assistants) | A : un objet n'est envoyé à l'IA que si le compte lit cet objet ; un droit de module ne suffit pas. |

Méthode de travail choisie le même jour : les chantiers continuent par workflows (plusieurs agents en arbres isolés,
relecture adversariale) ; les autres décisions des fiches sont posées par lots dans la conversation.

## Arbitrages du propriétaire — 19 octobre 2026 (questions nées de la révision des fiches)

Réponses données dans la conversation (`git show 36ebb85d1:docs/conception/propositions-2026-10-17/DECISIONS_A_PRENDRE.md` §7) :

| Code | Décision |
|---|---|
| D-SD-14 | A : un fichier .one de plus de 16 Mio est accepté comme document, sans texte extrait, avec la mention « texte non extrait : fichier trop gros pour le lecteur » [détail](decisions/D-SD-14.md) |
| D-SD-15 | B : publier un modèle et enregistrer une nouvelle version d'un modèle existant exigent d'être connecté au point  [détail](decisions/D-SD-15.md) |
| D-SD-16 | A : en équipe, une décision de jalon, une clôture, une référence de base et un compte rendu publié restent possibles hors ligne mais « en attente du point »  [détail](decisions/D-SD-16.md) |
| Q-RO | (b) : un rédacteur de réunion à portée partielle garde les écritures de sa réunion (planifier, tenir, préparer et publier le compte rendu, rejeter une proposition), mais ne peut pas accepter une proposition, qui créerait ou modifierait un élément du projet. |
| Q-PART | (a) : seuls les comptes de portée partielle au sens du code (lecture limitée à un type ou à des objets, sans « Lire un projet ») sont en lecture seule selon D-UC08-2 ; les autres gardent ce que leur rôle permet. *Remplacée par REV-DR-9 (2026-10-20).* |
| Q-DOC | (a) : D-SD-8 prime ; l'invité reçoit en lecture seule les documents produits par la réunion, même si sa règle de masquage les cacherait. |
| Q-COPY | (a) : une action ouverte à la personne désignée (D-UC08-ACC) est copiée sur son poste, en lecture seule. *Remplacée par REV-DR-6 (2026-10-20).* |
| Q-DES | (b) : est désignée une personne citée dans tout champ « personne » d'un élément de type action. |
| Q-VIS | (a) : en mode « demande d'accès », la personne désignée voit dans « Mon travail » la référence et le titre de l'action, avec la demande d'accès. *Remplacée par REV-DR-12 (a) (2026-10-20) : sans objet, plus de demande d'accès.* |
| Q-ACC-W | (a) : une personne désignée ne modifie pas l'action depuis une copie partielle ; elle le fait depuis un poste qui détient le projet. *Remplacée par REV-DR-6 (2026-10-20).* |
| D-AP-1, D-AP-2 | C : les réponses et brouillons de l'assistant d'un projet qui quitte le poste restent sur le poste, masqués et effaçables par leur auteur, et redeviennent lisibles (et publiables) si le projet revient. |
| Q-CF-A | L'annuaire d'entreprise (LDAP, Active Directory) est en lecture seule en v1. |
| Q-CF-B | La recette Windows de D-CF-1 est la recette hébergée (GitHub Actions) ; la recette humaine sur Windows 11 seulement pour un connecteur qui ouvre des fichiers Office. |
| Q-CF-C | (a) : à la sortie, détection et catalogue, fichiers de réglages, extensions et assistant IA facultatif pour créer un connecteur. |
| Q-CF-D | (a) : « deux sens » comprend la création chez l'outil et la mise à jour, avec protection contre les doublons. |
| Q-CF-E | (a) : OAuth des outils web, messagerie par OAuth, Microsoft 365 et Google (première ressource par fournisseur) à la sortie. |

Réponses données dans la conversation le 19 octobre 2026 au soir (`DECISIONS_A_PRENDRE.md` §8) :

| Code | Décision |
|---|---|
| Q-RO-IA | (a) : un rédacteur de réunion à portée partielle peut faire extraire par l'assistant les actions de la transcription de sa réunion et publier ces propositions selon ses rôles ; il ne peut pas les accepter (Q-RO) ; toute autre demande à l'assistant lui est refusée. *Reportée par REV-DR-9 pour la v1 (2026-10-20) : l'IA ne travaille pas sur une copie partielle.* |
| Q-DES-W | (b) : sur une action où il est désigné, un compte de portée partielle modifie les champs et change l'état selon ses rôles, mais ne supprime ni ne crée ; le mode « lecture + modification » ouvre la même chose à une personne désignée qui ne lit pas l'action. |
| Q-SD-17 | Coédition des fichiers Office (D-SD-7, niveau 3), réponse du propriétaire : « je souhaite quelque chose intégré à l'outil dans l'installeur mais que cela reste gratuit et si on a déjà un serveur dans notre organisation … [détail](decisions/Q-SD-17.md) |

Réponses données dans la conversation le 20 octobre 2026 (`DECISIONS_A_PRENDRE.md` §9) :

| Code | Décision |
|---|---|
| Q-RO-SH | (a) : un rédacteur de réunion à portée partielle dont les rôles permettent de partager les enregistrements du projet partage la transcription ou l'audio de sa réunion, demande l'autorisation, arrête le partage et en … [détail](decisions/Q-RO-SH.md) |
| Q-DES-DOC | (b) : sur un document lié à une action où elle est désignée, une personne qui a le droit de modifier cette action modifie les champs et l'état du document et en dépose ou régénère une nouvelle version, sans l'archiver ni … [détail](decisions/Q-DES-DOC.md) |
| UC08-PERIMETRE | Tout garder : le périmètre de la fiche `uc08-visibilite` (sécurité et lecture seule, personnes désignées avec les trois modes, écrans) est construit en entier, dans l'ordre prévu (sécurité d'abord), sans report après la … [détail](decisions/UC08-PERIMETRE.md) |

## Arbitrages du propriétaire — sessions de domaine (à partir du 2026-10-20)

Depuis le 2026-10-20, chaque domaine a sa session Cloud, qui pose elle-même ses questions au propriétaire (choix du propriétaire) et
inscrit ses réponses **dans sa seule section** ci-dessous, mot pour mot, avec la date. La coordination les relit à l'intégration.

### Connecteurs (session `CF`, branche `claude/chantier-cf-connecteurs`)

| Code | Date | Décision |
|---|---|---|
| Q-CF-F | 2026-10-20 | Question : suite de CF1a après trois tours de relecture de la fiche (plan d'essais refusé deux fois) [détail](decisions/Q-CF-F.md) |

### Synchronisation des documents (session `SD`, branche `claude/chantier-sd-documents`)

| Code | Date | Décision |
|---|---|---|
| Q-SD-18 | 2026-10-20 | Question (cas (ii) de la fiche `sync-documents`, après T12b : verdicts ONLYOFFICE et Collabora « non établi » sur un point courant) : « Serveur de coédition fourni (ONLYOFFICE et Collabora) : on n'a pas pu vérifier … [détail](decisions/Q-SD-18.md) |
| Q-SD-19 | 2026-10-20 | Question : « Si l'essai confirme qu'il faut un administrateur du PC (pour ONLYOFFICE, ou pour activer WSL 2 pour Collabora), que préférez-vous pour chaque serveur ? » Réponse du propriétaire, mot pour mot : « Garder les … [détail](decisions/Q-SD-19.md) |
| Q-SD-20 | 2026-10-20 | Question de suivi de Q-SD-19 : « Précision sur votre choix « garder les deux serveurs, condition affichée » [détail](decisions/Q-SD-20.md) |
| Q-SD-21 | 2026-10-20 | Question : « Les versions gratuites des deux serveurs sont limitées par leurs éditeurs : ONLYOFFICE recommande au plus 20 utilisateurs connectés en même temps  [détail](decisions/Q-SD-21.md) |
| — | 2026-10-20 | Texte complet de la question de Q-SD-18 (abrégé « […] » plus haut), pour mémoire : « Serveur de coédition fourni (ONLYOFFICE et Collabora) : on n'a pas pu vérifier qu'aucun des deux fonctionne sur un PC Windows 10 ou 11 ordinaire qui héberge le point d'équipe. Ce qu'on sait : ONLYOFFICE demande un compte administrateur du PC à l'installation et à chaque mise à jour ; Collabora n'existe pas pour Windows et passe par le « Linux intégré à Windows » (WSL 2), qu'un administrateur doit activer une fois. Exemple : Mme Martin installe Project OS sur son PC de bureau sans être administratrice ; elle ne pourrait installer aucun des deux serveurs seule. Que fait-on maintenant ? » Elle ne parlait pas des limites des versions gratuites, d'où Q-SD-21. |
| Q-SD-22 | 2026-10-20 | Déclaration du propriétaire (après explication de l'avis juridique attendu pour le serveur fourni), mot pour mot : « Là, on complexifie trop le développement [détail](decisions/Q-SD-22.md) |
| Q-SD-23 | 2026-10-20 | Précision du propriétaire sur Q-SD-22, mot pour mot : « Ce que ProjectOS permet est par contre de proposer les solutions, de proposer une procédure pour pouvoir réaliser cette connexion, c'est tout [détail](decisions/Q-SD-23.md) |
| Q-SD-24 | 2026-10-23 | Question (fiche `sync-documents` v18.1, tranche `sd-FUITE-PC`, §4.3 point 30, relevée par la relecture hostile) : « Sur un PC partagé par plusieurs personnes, un document de l'équipe a été modifié directement dans Word, … [détail](decisions/Q-SD-24.md) |

### Visibilité selon les droits (session `UC08`, branche `claude/chantier-uc08-visibilite`)

| Code | Date | Décision |
|---|---|---|
| UC08-RJ-TOUS (I-n) | 2026-10-20 | Question : « Max lit tout le projet « Travaux », mais n'a le droit de modifier que les réunions. Lors du comité du 12 mars, une action a été proposée et Max veut la rejeter. […] Faut-il le lui permettre ? » Réponse : « Oui, pour tous (Recommandé) » : toute personne qui peut modifier une réunion peut en rejeter les propositions, qu'elle lise tout le projet (Max) ou seulement une partie (Rémi) ; l'acceptation ne change pas. |
| UC08-TEST-ASSIST (I-j) | 2026-10-20 | Question : « […] un bouton « Tester la connexion » d'un assistant, réglé pour tout l'espace de travail : il n'envoie aucune donnée d'aucun projet. Faut-il le laisser à Rémi, selon ses rôles dans l'espace ? » Réponse : « Oui, il reste permis (Recommandé) » : le test ne touche aucun projet ; la lecture seule du projet ne s'applique pas ; Rémi le garde si ses rôles dans l'espace le permettent. |
| UC08-TRANSCRIRE (I-l) | 2026-10-20 | Question : « Rémi a enregistré l'audio du comité du 12 mars et veut le transcrire en texte. […] Faut-il traiter la transcription comme une écriture normale de sa réunion, qu'il garde ? » Réponse : « Oui, il transcrit (Recommandé) » : transcrire fait partie de « tenir » sa réunion (Q-RO) ; selon ses rôles ; le service de transcription reste celui de l'espace. |
| UC08-MOI-PARTIEL (I-i) | 2026-10-20 | Question : « Carla a le droit de lire le projet « Travaux », mais seulement les éléments où elle est nommée (règle « @moi »). […] Faut-il compter Carla parmi eux ? » Réponse : « Oui, lecture seule (Recommandé) » : Carla est en lecture seule, sauf les exceptions déjà décidées (actions où elle est désignée, ses réunions). *Remplacée par REV-DR-9 et REV-DR-10 (2026-10-20).* |
| UC08-RELIRE-DOC | 2026-10-20 | Question : « Zoé est responsable de l'action « Rédiger le cahier des charges », liée au document « CDC » [détail](decisions/UC08-RELIRE-DOC.md) |
| UC08-REGEN | 2026-10-20 | Question : « Zoé ne lit que les « notes » du projet « Travaux » [détail](decisions/UC08-REGEN.md) |
| UC08-RO-IMPORT | 2026-10-20 | Question : « Carla ne lit qu'une partie du projet « Travaux » : elle y est donc en lecture seule (décisions D-UC08-2 et Q-PART) [détail](decisions/UC08-RO-IMPORT.md) |
| UC08-DESIGNE-LIT | 2026-10-20 | Question : « Zoé est désignée responsable de l'action « Commander les matériaux », mais ses droits ne lui permettent pas d'ouvrir cette action (elle ne lit que les réunions) [détail](decisions/UC08-DESIGNE-LIT.md) |
| UC08-E1-LIRE (Q-E1) | 2026-10-20 | Question : « Wil a le droit de modifier les actions du projet « Travaux », mais pas de les lire (c'est réglable dans les rôles). Quand il change le titre d'une action, le logiciel lui renvoie l'action entière, description comprise : il lit ce qu'il ne devrait pas lire. Que faire en première version ? » Réponse : « Lire pour modifier (Recommandé) » : même règle que pour Zoé, on ne modifie que ce qu'on peut lire ; Wil est refusé tant que ses rôles ne lui donnent pas aussi la lecture ; aucune fuite, une petite tranche de plus. |
| UC08-V18-SUITE | 2026-10-23 | Question : « La relecture de la fiche v18 confirme la partie « fuites », mais refuse la proposition de grille : par exemple, avec le modèle Secrétaire, la liste des éléments montrerait aussi les actions secrètes, et … [détail](decisions/UC08-V18-SUITE.md) |
| UC08-SIMPLIFIER | 2026-10-20 | Le propriétaire, de lui-même : « j'ai l'impression qu'on va beaucoup trop loin dans la gestion des droits ? » [détail](decisions/UC08-SIMPLIFIER.md) |

### Fuites restantes des modules (session `SEC`, branche `claude/chantier-sec-fuites-modules`)

| Code | Date | Décision |
|---|---|---|
| SEC-1 | 2026-10-20 | Question : un compte qui ne voit qu'une partie des objets importe un fichier  [détail](decisions/SEC-1.md) |
| SEC-2 | 2026-10-20 | Question : que doit voir, dans le journal d'activité des extensions, un compte qui lit le module mais pas tous les objets ? Réponse du propriétaire, mot pour mot : « Masquer ce qu'il ne lit pas (Recommandé) » — il voit … [détail](decisions/SEC-2.md) |
| SEC-3 | 2026-10-20 | Question (suite de SEC-1, après relecture) : une ligne sans référence porte le titre d'un objet caché au compte  [détail](decisions/SEC-3.md) |
| SEC-4 | 2026-10-20 | Question : l'import d'un dossier de documents (Word, PDF…) dans un projet peut créer, pour un compte qui ne voit qu'une partie des objets, une note de même nom qu'une note cachée (doublon)  [détail](decisions/SEC-4.md) |
| SEC-5 | 2026-10-23 | Question : le Journal de l'espace contient des événements sans projet (création d'un compte, changement de rôle, réglages, méthodes installées)  [détail](decisions/SEC-5.md) |
| SEC-6 | 2026-10-23 | Question : sous Windows ou macOS (extensions à code désactivées, REV-IA-5 a), que faire d'un paquet qui mélange contenu (méthode, modèles) et code ? Réponse du propriétaire, mot pour mot : « Refuser le paquet entier … [détail](decisions/SEC-6.md) |
| SEC-7 | 2026-10-23 | Question : dans SEC-4, que veut dire « rattacher » un fichier à un document que le compte voit déjà ? Réponse du propriétaire, mot pour mot : « Déjà présent, ignoré (Recommandé) » — le fichier est signalé déjà présent et n'est pas importé ; le document existant ne change pas. |
| SEC-8 | 2026-10-24 | Question : la correction du portefeuille (totaux faux et noms cachés supprimés pour un compte qui ne voit pas tout) le rend lent (jusqu'à 5 s au lieu d'un quart de seconde pour un compte à nombreuses permissions) tant … [détail](decisions/SEC-8.md) |
| SEC-9 | 2026-10-24 | Question : l'aperçu d'import doit-il afficher le nom d'un projet que le compte voit dans la liste des projets sans pouvoir l'ouvrir ? Options : « Afficher le nom (Recommandé) » (il le connaît déjà par la liste) ; « Le masquer ». Réponse du propriétaire, mot pour mot : « Afficher le nom (Recommandé) ». |

### Studio et méthodes complètes (session `STU`, branche `claude/chantier-stu-studio-methodes`)

Reportées par la coordination le 2026-10-23 (demande STU-11), d'après l'annexe A de la fiche `git show 36ebb85d1:docs/chantiers/STU-studio-methodes.md`
(v3.1) : questions posées par la session STU le 2026-10-23 avec l'outil de question à choix, options recommandées en premier.

| Code | Date | Décision |
|---|---|---|
| Q-STU-1 | 2026-10-23 | Question : « ITIL, PRINCE2 et PMBOK sont des marques déposées [détail](decisions/Q-STU-1.md) |
| Q-STU-2 | 2026-10-23 | Question : « Quelles méthodes complètes faut-il fournir ? (toutes avec actions, décisions, réunions, documents, risques, budget, charge, phases et jalons) » — options : « Les huit (Recommandé) », « Seulement les 4 citées », « Les 4 citées + Kanban et V ». Réponse du propriétaire : « Les huit (Recommandé) ». |
| Q-STU-3 | 2026-10-23 | Question : « Le 27 septembre, vous aviez demandé qu'aucun seuil ne soit figé dans les méthodes fournies [détail](decisions/Q-STU-3.md) |
| Q-STU-4 | 2026-10-23 | Question : « Pour être « opérationnel tout de suite » : à la création d'un projet, la méthode doit-elle proposer quelques éléments de départ (ex. « Rédiger la charte de projet », « Réunion de lancement ») ? » — options : « Oui, décochables (Recommandé) », « Non ». Réponse du propriétaire : « Oui, décochables (Recommandé) ». |
| Q-STU-5 | 2026-10-23 | Question : « Le 20 octobre vous avez acté « un seul type de réunion fourni, 3 exemples au Studio » [détail](decisions/Q-STU-5.md) |
| Q-STU-6 | 2026-10-23 | Question : « Les huit nouvelles méthodes : apparaissent-elles d'office dans tous les espaces (assistant de création avec 11 choix), ou l'administrateur les ajoute-t-il ? » — options : « D'office (Recommandé) », « Sur demande ». Réponse du propriétaire : « Sur demande ». |
| Q-STU-7 | 2026-10-23 | Question : « Le contenu de chaque méthode (types, états, prérequis des jalons, réunions, documents) contient des choix métier. Comment le valide-t-on avant de le livrer ? » — options : « Je relis une fiche par méthode (Recommandé) », « Relecture par l'IA suffit ». Réponse du propriétaire : « Relecture par l'IA suffit ». |

### Assistants (session `AP`, branche `claude/chantier-ap-assistants`)

| Code | Date | Décision |
|---|---|---|
| Q-AP-ADM | 2026-10-20 | Question : le refus de Q-RO-IA (« toute autre demande à l'assistant lui est refusée ») vaut-il aussi pour l'assistant Administration, qui ne lit aucune donnée de projet ? Question posée en entier : « Vous avez décidé … [détail](decisions/Q-AP-ADM.md) |
| Q-AP-1 | 2026-10-23 | Question posée : « Vous avez décidé que l'administrateur peut régler l'IA « une fois pour toute l'équipe », et que les clés d'API restent dans le coffre de chaque PC [détail](decisions/Q-AP-1.md) |
| Q-AP-2 | 2026-10-23 | Question posée : « Le choix « pour toute l'équipe » ou « PC par PC » se fait-il connexion par connexion, ou une fois pour tout l'espace ? Et vaut-il aussi pour les données envoyées à l'IA (textes longs, personnes, … [détail](decisions/Q-AP-2.md) |
| Q-AP-3 | 2026-10-24 | Précision de Q-AP-2 [détail](decisions/Q-AP-3.md) |
| Q-AP-4 | 2026-10-24 | Question posée : « Avec la « clé de l'espace », la clé d'API est envoyée (chiffrée) sur chaque PC des personnes qui ont le droit « Utilisation de l'IA » [détail](decisions/Q-AP-4.md) |
| Q-AP-5 | 2026-10-24 | Question posée : « Certains PC n'ont pas de coffre chiffré par le système (par exemple un Linux sans trousseau) : la clé y serait gardée moins bien protégée [détail](decisions/Q-AP-5.md) |
| Q-AP-6 | 2026-10-24 | Question posée : « Avec la « clé de l'espace », quand une personne reçoit le droit « Utilisation de l'IA » (ou ouvre l'application sur un nouveau PC), la clé doit lui être envoyée [détail](decisions/Q-AP-6.md) |
| Q-AP-7 | 2026-10-24 | Question posée : « Les connexions de transcription par un service externe (l'audio d'une réunion envoyé à un service en ligne pour être mis en texte) ont aussi une clé d'API [détail](decisions/Q-AP-7.md) |
| Q-AP-8 | 2026-10-24 | Question posée : « Vous avez décidé que la ligne « Utilisation de l'IA » est ouverte par défaut à l'Administrateur et au Responsable de projet seulement [détail](decisions/Q-AP-8.md) |

## Revue complète du propriétaire (2026-10-20)

Journal de la revue, réponses mot pour mot et lectures de la coordination : `git show 36ebb85d1:docs/revue/REVUE_2026-10-20.md` ; préparations
et verdicts par ancienne décision : `git show 36ebb85d1:docs/revue/droits-themes-2026-10-20.md`, `equipe-2026-10-20.md`, `domaine-A-2026-10-20.md`
à `domaine-F-2026-10-20.md`. Ces décisions priment sur les fiches de domaine en pause ; plan de reprise :
`git show 36ebb85d1:docs/revue/PLAN_REPRISE_2026-10-20.md`. Les anciennes décisions remplacées ou reportées portent une mention en italique.

### Droits

| Id | Réponse courte | Lecture de la coordination |
|---|---|---|
| REV-DR-1 | Principe bon, simplifier les rôles ou droits | Socle gardé, attribution simplifiée (REV-DR-3). |
| REV-DR-2 | « Il en manque » (modèles) | Voir REV-DR-4. |
| REV-DR-3 | Grille simple + mode personnalisation | Grille par domaine Aucun / Voir / Modifier + « seulement ce qui le concerne » ; l'administrateur modifie la grille (lignes, rôles). |
| REV-DR-4 | Modèles modifiables, créables, supprimables ; ajouter Intervenant, Secrétaire de comité, Direction / lecture synthèse, Gestionnaire financier | Neuf modèles ; remplace les cinq modèles de D-20. |
| REV-DR-5 | Revoir les réponses antérieures sur les droits | Reprise en 9 thèmes (`droits-themes-2026-10-20.md`). |
| REV-DR-6 | L'Intervenante modifie depuis son propre PC | Le serveur commun vérifie que c'est son action ; à chiffrer ; remplace Q-ACC-W et Q-COPY. |
| REV-DR-7 | Serveur commun vérifie les règles, en priorité | Premier chantier des droits en équipe. |
| REV-DR-8 | « Pour modifier, il faut voir », partout | Grille, personnalisation, serveur, génération de documents, envoi à l'IA. |
| REV-DR-9 | La grille fait foi partout | Plus de lecture seule à part ; v1 : pas d'IA sur une copie partielle ; coût à chiffrer. |
| REV-DR-10 | « Seulement ce qui le concerne » = ses éléments, réunions, documents liés | Faire avancer sans créer ni supprimer. |
| REV-DR-11 | Ligne « Importer et connecteurs », règle par domaine | Fermée par défaut sauf Administrateur et Responsable ; rien créé dans un domaine qu'on ne voit pas en entier. |
| REV-DR-12 | Bloc a à h acté | (a) trois modes et demande d'accès abandonnés ; (b) message clair sur le PC d'un collègue ; (c) CDC partiel reporté ; (d) brouillon du compte rendu lisible de qui voit les réunions ; (e) invité réunion par réunion ; (f) connexions réservées à l'administrateur ; (g) assistant Administration hors grille en v1 ; (h) pas de droits par champ. |

### Travail en équipe

| Id | Réponse courte | Lecture de la coordination |
|---|---|---|
| REV-EQ-1 | Connecteur seulement, aucun serveur de coédition fourni | Q-SD-22 et Q-SD-23 confirmées ; Q-SD-17 (serveur fourni) et Q-SD-18 à 21 sans objet. |
| REV-EQ-2 | Serveur commun : laisser le choix selon l'infrastructure | Machine dédiée allumée en permanence (démarrage sans le logiciel) ou PC d'un compte qui voit tout ou PC réservé ; remplace R-48 Q-17. |
| REV-EQ-3 | Serveur physique, VM, cloud ou VPS renseignable | Aucun hébergeur imposé (D-26 gardée). |
| REV-EQ-4 | Plusieurs PC par personne | Un jeton par PC, retirable ; remplace « un jeton par compte » (CH-97). |
| REV-EQ-5 | Bloc a à e acté, sauf essai multi-PC impossible aujourd'hui | Essai à deux vrais PC reporté jusqu'au matériel ; UC-42 non « vérifié » (B3 maintenu). |

### Réunions, comptes rendus et décisions

| Id | Réponse courte | Lecture de la coordination |
|---|---|---|
| REV-RE-1 | Accepter une proposition : géré par les droits et profils | Droit de la grille (« Valider » ou « Modifier » sur le domaine créé), « Modifier comprend Voir ». |
| REV-RE-2 | Enregistrer et transcrire : ligne à part | Ligne distincte de « Réunions ». |
| REV-RE-3 | Mesure de la transcription en français à la recette finale | Modèle intégré gardé ; R-34 et M-8 reportées. |
| REV-RE-4 | Compte rendu remis en Word ou PDF avec un modèle | Chantier nouveau. |
| REV-RE-5 | Bloc a à d acté | Publier = Modifier sur les réunions ; notice, conservation, partage = ligne administrateur ; un type de réunion fourni, 3 exemples au Studio ; DPO avant partage d'enregistrements réels. |

### Pilotage de projet

| Id | Réponse courte | Lecture de la coordination |
|---|---|---|
| REV-PI-1 | Case « Valider » sur la ligne Phases | Jalon, clôture, réouverture. |
| REV-PI-2 | Portefeuille suit la grille, Direction voit les chiffres | Totaux cohérents avec ce que le compte voit. |
| REV-PI-3 | Liste des comptes + saisie libre | Champ « personne ». |
| REV-PI-4 | Méthodes complètes (ITIL, PRINCE2, agile, Scrum…) prêtes à l'emploi | Méthodes **inspirées**, vocabulaire générique, licences et noms à valider (marques déposées) ; exemples modifiables, jamais règles du noyau (D-03, D-09). |
| REV-PI-5 | Bloc a à d acté | Référence de simple constat ; boutons absents sans droit ; « Mon travail » d'abord ce qui me concerne ; valider, clôturer, photographier exige de tout voir. |

### Démarrage et espaces

| Id | Réponse courte | Lecture de la coordination |
|---|---|---|
| REV-DE-1 | Sauvegarde programmée | Chantier nouveau. |
| REV-DE-2 | Sauvegarde chiffrée, export au choix | Mot de passe facultatif pour l'export lisible. |
| REV-DE-3 | Bloc a à f acté | Sauvegarde, export complet, restauration à l'administrateur ; ligne « Créer un projet » ; pas de clé de secours en v1 ; homonyme ignoré et signalé ; avertissement OneDrive ; paiement GitHub puis recette sur VM Windows 11. |

### Studio de conception

| Id | Réponse courte | Lecture de la coordination |
|---|---|---|
| REV-ST-1 | Changer de méthode vers une copie de sa méthode | — |
| REV-ST-2 | Réglable, par défaut selon les recommandations | Voir pour tous ; Modifier pour le Responsable ; publier, déprécier, importer pour l'Administrateur. |
| REV-ST-3 | Bloc a à g acté | Livrables, prérequis et clôture réglables ; boutons absents ; import de pack = ligne « Méthodes » ; partage en équipe ; publication connectée sans écrasement silencieux ; rôles de projet = information ; export « sans mon nom ». |

### Documents

| Id | Réponse courte | Lecture de la coordination |
|---|---|---|
| REV-DO-1 | Modèles gérés par Admin et Responsable, réglable | — |
| REV-DO-2 | Licence Office pour l'essai sur VM : attendre | — |
| REV-DO-3 | Bloc a à g acté | Générer exige de tout voir (PC et serveur, priorité) ; Carla dépose sans régénérer ni archiver (remplace « régénère » de Q-DES-DOC) ; fichier = ligne Documents, dossier = ligne Import ; jamais au nom d'un autre ; boutons absents ; copie temporaire et OneNote illisible signalés. |

### Administration, IA et extensibilité

| Id | Réponse courte | Lecture de la coordination |
|---|---|---|
| REV-IA-1 | Laisser le choix | Réglage commun à l'équipe ou PC par PC, au choix de l'administrateur ; secrets dans le coffre de chaque PC. |
| REV-IA-2 | À voir plus tard | Reporté ; un essai réel demande une clé d'API du propriétaire ou un moteur local ; aucune clé sans son accord. |
| REV-IA-3 | Le Journal suit la grille | Fuite du Journal de l'espace à fermer. |
| REV-IA-4 | Simplifier la v1 des assistants | Plan AP à réduire. |
| REV-IA-5 | Bloc a à d acté | Extensions à code désactivées sous Windows et macOS ; fichier = ligne Import, connexion = ligne administrateur ; « Utilisation de l'IA » ouverte à Admin et Responsable ; aucun prix estimé. |

### Chiffrages et grille (questions de la coordination, 2026-10-25)

Posées par la coordination le 2026-10-25 vers 07:40Z, options recommandées en premier ; réponses du propriétaire reprises telles
qu'il les a choisies.

| Id | Question (abrégée) | Réponse du propriétaire, mot pour mot | Effet |
|---|---|---|---|
| Q-UC08-COUT | Construire la grille des droits (Aucun / Voir / Modifier / « seulement ce qui le concerne », 9 modèles), 32 à 49 h d'agent ? | « Oui, dans l'ordre (Recommandé) » | UC08 construit G0 → G1a… : contrat, noyau, écran, puis conversion des espaces existants. |
| Q-GRILLE-MOTS | Mots de la troisième case de la grille (au-delà de « Modifier ») | « Valider / Publier (Recommandé) » | « Valider » sur les éléments et les phases, « Publier » sur Méthodes ; clé `validate` (C-34). |
| D-CH-1 | Ce que Carla (vue partielle) peut modifier depuis son PC en v1 | « Ses éléments et réunions (Recommandé) » | `sd-ECRIT-COPIE-a`, `-b`, `-c` (dépôt d'un document lié compris)  [détail](decisions/D-CH-1.md) |
| D-CH-2 | Documents en équipe : que garde-t-on pour la sortie ? | « Version allégée (Recommandé) » | 77 à 117 cycles avant la sortie  [détail](decisions/D-CH-2.md) |
| D-CH-3 | Façons de démarrer le serveur commun sans le logiciel (plusieurs choix possibles) | « Kit d'installation (Recommandé) » (seul choix coché) | `sd-HEBERGE` avec le kit seul  [détail](decisions/D-CH-3.md) |
| D-CH-4 | Qui peut retirer un PC de l'équipe ? | « Admin et la personne (Recommandé) » | L'administrateur, et la personne pour ses propres PC (`sd-JETON-PC`, 4,5 à 7 cycles) [détail](decisions/D-CH-4.md) |
| D-CH-5 | Carla peut-elle mettre le nom de Bruno à la place du sien sur une action qu'elle fait avancer ? | « Oui, comme les autres champs (Recommandé) » | « Faire avancer » comprend les personnes nommées  [détail](decisions/D-CH-5.md) |

Chiffrage de SD (`git show 36ebb85d1:docs/conception/propositions-2026-10-17/sync-documents-chiffrage-2026-10-23.md`) **validé** par ces réponses
(plan de reprise, (e) 4) : avant la sortie, options retenues, environ 117,5 à 183,5 cycles [H], à recalculer par SD avec D-CH-3
réduit au kit.

### Recadrage du propriétaire (2026-10-25)

Détail et lecture de la coordination : `git show 36ebb85d1:docs/revue/RECADRAGE_2026-10-25.md`. Réponses mot pour mot dans ce fichier (RC-1 à RC-7).
En bref : arrêt général maintenu ; grille des droits, équipe complète (SD) et connecteurs par familles (CF) en pause ; droits réduits
aux chefs de projet (relais en modification ou lecture) et au PMO ou à la DSI en lecture ; ProjectOS prépare la communication à
copier-coller au lieu de diffuser ; accès à ses projets depuis n'importe quel PC avec son compte.
| D-347 | GLPI : tickets d'un projet lus sans fichier, par la clé d'accès personnelle (US-042, constat INT-03 de l'audit du 2026-12-11, UC-39 ; suite de D-284, D-285 et de la conception de T7) | Décidé le 2026-12-15. [détail](decisions/D-347.md) |
| D-357 | Deux parcours e2e rouges sur `main` réparés (messagerie, OneNote) | Décidé le 2026-12-15. [détail](decisions/D-357.md) |
| D-358 | Microsoft 365 complété : connexion sans copier d’adresse, réunion Teams, documents OneDrive et SharePoint, tâches Planner (US-039, constat INT-01 de l’audit du 2026-12-11) | Décidé le 2026-12-15. [détail](decisions/D-358.md) |
| D-359 | Guides et textes d'aide alignés sur les cinq parties (suite de D-348) | Décidé le 2026-12-15. [détail](decisions/D-359.md) |
| D-362 | Méthodes fournies : textes alignés sur les cinq parties (suite de D-359) | Décidé le 2026-12-15. [détail](decisions/D-362.md) |
| D-360 | Toutes les suites d'essais repassées sur `main` après les fusions du 15/12 (PR 40 à 65) | Décidé le 2026-12-15. [détail](decisions/D-360.md) |
| D-363 | Écrans en double du menu du projet : registres des réunions et des marchés dans leur écran (suite de D-321 et D-348) | Décidé le 2026-12-15. [détail](decisions/D-363.md) |
| D-364 | Recette Windows sur machine GitHub et défauts révélés par Windows | Décidé le 2026-12-16. [détail](decisions/D-364.md) |
| D-365 | Filet de vérification sur GitHub, sans passage programmé (chantier B7 de l'audit du 16/12, QA-N02, QA-N05) | Décidé le 2026-12-16. [détail](decisions/D-365.md) |
| D-366 | Jalons et livrables (audit du 16/12/2026, chantier B6 : FUN-N14, FUN-N15) | Décidé le 2026-12-16. [détail](decisions/D-366.md) |
| D-367 | Affichage : menus et calendrier lisibles en thème sombre, une seule zone qui défile (chantier B1 de l'audit du 16/12/2026, constats ACC-N01 et UI-N01) | Décidé le 2026-12-16. [détail](decisions/D-367.md) |
| D-369 | Version traçable, moteur à jour, consignes justes (chantier B8 de l'audit du 2026-12-16 : OPS-N01, OPS-N03, ARCH-N05) | Passage à Electron 46 en janvier 2027  [détail](decisions/D-369.md) |
| D-368 | Espace protégé : une base en clair n'est plus acceptée, l'écran dit exactement ce que le mot de passe protège (chantier B3 de l'audit du 2026-12-16, constats SEC-N02 et SEC-N03) | Décidé le 2026-12-16. [détail](decisions/D-368.md) |
| D-372 | Ouverture tolérante : un fichier conservé abîmé ne ferme plus l'espace (audit du 16/12/2026, chantier B4, constat DATA-N01) | Décidé le 2026-12-16. [détail](decisions/D-372.md) |
| D-371 | Rappel de sauvegarde sans programmation : copie proposée à la création, puis « jamais sauvegardé » (chantier B5 de l'audit du 16/12/2026, constat DATA-N03 ; rouvre D-251 (1)) | Vérifié sous Linux sur la branche ; intégration à constater à la fusion. [détail](decisions/D-371.md) |
| D-373 | Défauts de la recette Windows du 16/12/2026 sur le poste du propriétaire | Décidé le 2026-12-16. [détail](decisions/D-373.md) |
| D-370 | Menu du projet et page de réunion plus courts (chantier B2 de l'audit du 16/12/2026, constats UX-N01 et UX-N02) | Décidé le 2026-12-16. [détail](decisions/D-370.md) |
| D-374 | Refonte visuelle « clair et aéré » (demande de rémis du 16/12/2026 : « on dirait une application des années 2000 ») | Décidé le 2026-12-16. [détail](decisions/D-374.md) |
| D-375 | Relecture du nouveau design écran par écran (suite de D-374, demande de rémis du 16/12/2026 : « un design irréprochable ») | Décidé le 2026-12-16. [détail](decisions/D-375.md) |
| D-376 | Trois remarques de design de rémis après l'installation de la 0.9.1 (17/12/2026) | Décidé le 2026-12-17. [détail](decisions/D-376.md) |
| D-378 | Extensions et assistant IA avant de confier l'outil à d'autres (audit du 16/12/2026, chantier C3, constats SEC-N16 et SEC-N14) | Décidé le 2026-12-17. [détail](decisions/D-378.md) |
| D-379 | Sûreté des données : verrou resté après un arrêt brutal, ouverture rapide quel que soit le volume, effacement définitif d'un projet, tâches de même nom d'un planning (audit du 16/12/2026, chantier C4, constats DATA-N02, … | Décidé le 2026-12-17. [détail](decisions/D-379.md) |
| D-380 | Guide aligné sur l'application locale et accessibilité mesurée sur un espace peuplé (audit du 16/12/2026, lot C, chantiers C6 et C8, constats ACC-N02, ACC-N04, ACC-N05, DOC-N01, DOC-N02) [détail](decisions/D-380.md) |
| D-377 | Fichiers reçus de l'extérieur : marque « venu d'Internet » gardée, avis avant d'ouvrir un contenu actif, types ouverts sur liste autorisée, Office jamais pour un document qui va chercher hors du poste (chantier C2 de … | Décidé le 2026-12-17. [détail](decisions/D-377.md) |
| D-381 | Registre des décisions découpé, contrats rangés, renvois vérifiés (audit du 16/12/2026, constat ARCH-N04) [détail](decisions/D-381.md) |
| D-382 | Sources des logiciels libres publiées en ligne automatiquement (suite de D-361) | [Demande du propriétaire, 2026-12-17] | Toute montée d'un composant livré change la clé : mettre à jour l'adresse de l'avis (l'essai le rappelle) [détail](decisions/D-382.md) |
| D-387 | Remise d'un installateur vérifiée (main, étiquette, sources en ligne, parcours d'écran), composants mis à jour sans retouche d'essai, Electron 44.13.2, journal technique utile au dépannage (audit du 17/12/2026, chantier F4) | [Demande du propriétaire, 2026-12-17] | Avant une remise : lancer « Parcours d'écran » sur main ; adresse de demande écrite des sources à confirmer par le propriétaire [détail](decisions/D-387.md) |
| D-383 | Quatre parcours d'écran rouges sur main réparés (audit du 17/12/2026, constat QA-R02) | [Chantier lancé par la coordination, 2026-12-17 ; choix de la session, réversibles] | Une rupture de l'interface se corrige dans le produit ; l'essai ne change que s'il décrit mal l'écran [détail](decisions/D-383.md) |
| D-386 | Raccords métier : dates contrôlées, demande qui remplit la fiche, PV de recette préparé, impacts des changements, participants de réunion, recherche, homonymes, projet clôturé en lecture, rappel avant clôture, réouverture au registre (audit du 17/12/2026, chantier F3) | Décidé le 2026-12-17. [détail](decisions/D-386.md) |
| D-385 | Sauvegarde et clé de l'espace sans impasse : pièce perdue sans copie déclarable, fichier de clé doublé d'une copie de secours (audit du 17/12/2026, chantier F2, DATA-R01 et DATA-N15) | Décidé le 2026-12-17. [détail](decisions/D-385.md) |
| D-388 | Masquage avant l'IA et texte des courriels en durée proportionnelle à la taille (audit du 17/12/2026, chantier F5, constat SEC-N19) | Décidé le 2026-12-17. [détail](decisions/D-388.md) |
| D-390 | Pièces reçues des cartes et des réunions traitées comme les documents : marque « venu d'Internet », avis avant un contenu actif, type non ouvrable montré dans son dossier (audit du 17/12/2026, lot G3, SEC-N17, SEC-R01) | Décidé le 2026-12-17. [détail](decisions/D-390.md) |
| D-389 | Icône du produit et propriétés de l'exécutable Windows sans signature ; alerte de Windows expliquée dans le guide (audit du 16/12/2026, chantier C1, OPS-N04) | Décidé le 2026-12-17. [détail](decisions/D-389.md) |
| D-384 | Premier écran : en-tête du projet resserré, une seule ligne d'outils par vue, aides longues repliées (audit du 17/12/2026, chantier F1, constats UI-R01, UX-R01) [détail](decisions/D-384.md) |
| D-391 | Accessibilité au clavier et à la voix : « Autre… » trouvé par son texte, curseur sur le premier champ des fenêtres et de l'accueil, historique atteignable au clavier (audit du 17/12/2026, lot G4, ACC-R01, ACC-N08) | Décidé le 2026-12-17. [détail](decisions/D-391.md) |
| D-394 | Disque plein, en lecture seule ou défaillant : code `STORAGE` et phrase qui dit quoi faire au lieu de « Erreur interne inattendue » (audit du 16/12/2026, lot D, DATA-N06) | Décidé le 2026-12-17. [détail](decisions/D-394.md) |
| D-392 | Écrans du quotidien : accueil sans erreur périmée, tableau de bord qui commence par les retards, planning ouvert sur aujourd'hui, bouton de création propre à la rubrique, élément créé montré, fiche et cartes du Kanban resserrées (audit du 16/12/2026, chantier C5) [détail](decisions/D-392.md) |
| D-393 | Budget générique dans les deux méthodes fournies (simple 1.12.0, par phases 1.10.0), sans seuil ; pièces d'achat reliées à une ligne (audit du 16/12/2026, chantier C7, FUN-N17) | Choix du propriétaire du 2026-12-17. [détail](decisions/D-393.md) |
| D-395 | Haut des écrans, suites de F1 et C5 : Gantt à l'échelle de la durée (jours, semaines au lundi, mois), diagramme sous 200 px avec l'annonce d'un geste flottante, aides secondaires de la fiche repliées (audits des 16 et 17/12/2026, UX-N10, UI-R01, UX-N08) | Décidé le 2026-12-17. [détail](decisions/D-395.md) |
| D-397 | Journal chaîné par empreinte (ligne réécrite ou ajoutée hors du logiciel signalée, empreinte de fin à noter) et gardes JSON dans la base, qui dispensent l'ouverture de relire toutes les valeurs JSON (audit du 16/12/2026, lot E, DATA-N12, DATA-N11) | Décidé le 2026-12-17. [détail](decisions/D-397.md) |
| D-441 | Création d'un espace sous Windows : type du disque relevé seulement si la pose des droits n'aboutit pas, plus de PowerShell lancée à chaque création (audit du 17/12/2026, G1) | Décidé le 2026-12-17. [détail](decisions/D-441.md) |
| D-396 | Sécurité du poste : fenêtre limitée aux fichiers de son interface, mot de passe de l'espace de 12 caractères sans mot de passe courant avec indicateur et délai après des essais manqués, clé renouvelable au changement de mot de passe, « Se souvenir sur ce poste » refusé sans protection du système (audit du 16/12/2026, lot D, SEC-N01, SEC-N08, SEC-N09, SEC-N10) | Décidé le 2026-12-17. [détail](decisions/D-396.md) |
| D-398 | Portefeuille sur de gros espaces : synthèse, dépendances, cibles et charge gardées tant que la base ne change pas  | Choix du propriétaire du 2026-12-17 (« Oui, optimiser maintenant »), volume visé : 60 projets de 500 objets [détail](decisions/D-398.md) |
| D-399 | Longues colonnes du Kanban : au-delà de la 40e carte, une carte n'est dessinée qu'à l'approche de l'écran (`content-visibility`), sauf pendant un glisser ou avec le focus  | Choix du propriétaire du 2026-12-17 (« Oui, optimiser maintenant »). [détail](decisions/D-399.md) |
| D-431 | Ouverture simplifiée, un seul chemin par écran (audit de simplicité du 17/12/2026, lot S1) : premier lancement en une carte « Créer mon espace » (dossier, nom et « Se souvenir » repliés), réouverture réduite à « Mes espaces » ou au mot de passe, le reste sous « Ouvrir un autre espace ou en créer un » ; espace vide à un seul bouton, copie proposée après le premier projet ; Mon travail sans « Nouveau projet » ni encart vide | Demande du propriétaire du 2026-12-17 (« il faut que chaque page serve une action précise… pour tous »). [détail](decisions/D-431.md) |
| D-398 | Portefeuille sur de gros espaces : synthèse, dépendances, cibles et charge gardées tant que la base ne change pas  | Choix du propriétaire du 2026-12-17 (« Oui, optimiser maintenant »), volume visé : 60 projets de 500 objets [détail](decisions/D-398.md) |
| D-399 | Longues colonnes du Kanban : au-delà de la 40e carte, une carte n'est dessinée qu'à l'approche de l'écran (`content-visibility`), sauf pendant un glisser ou avec le focus  | Choix du propriétaire du 2026-12-17 (« Oui, optimiser maintenant »). [détail](decisions/D-399.md) |
| D-440 | Gantt : échelle choisie à la main comme dans la Frise (Automatique, jours, semaines, mois), niveaux trop fins pour la durée grisés, liste sous la bascule « Frise \| Gantt » (limite de D-395) | Décidé le 2026-12-17. [détail](decisions/D-440.md) |
| D-420 | Données sûres après un arrêt brutal : fichiers sans propriétaire hors des sauvegardes et mis de côté après 24 h, gestes en plusieurs appels en lot, chemins longs sous Windows (audit du 16/12/2026, lot D, DATA-N04, DATA-N10, DATA-N14) | Décidé le 2026-12-17. [détail](decisions/D-420.md) |
| D-421 | Conservation des enregistrements : 12 mois proposés à la mise en route (modifiables, « sans limite » compris, rien avant validation), date d'effacement de chaque son et transcription, sauvegardes qui gardent ce qui a été effacé dites après chaque effacement définitif (audit du 16/12/2026, lot D, SEC-N15) | Choix du propriétaire du 2026-12-17. [détail](decisions/D-421.md) |
| D-422 | Écrans métier : « À venir (30 jours) » et rappels détaillés, réunion « À clore », décision prise en séance reliée à sa réunion, avancement limité au travail, recherche « Éléments » (audit du 16/12/2026, lot D, UX-N11, UX-N12, FUN-N20, FUN-N23, UX-N14) | Décidé le 2026-12-17. [détail](decisions/D-422.md) |
| D-423 | Retouches d'écrans et de textes du lot D : notifications au-dessus du pied des fenêtres, Liste sans coupure ni double défilement, repère actif en couleurs forcées, cibles de 24 px, textes d'un poste seul contrôlés, lexique et fiche en « élément », valeurs d'exemple signalées, date de recette en JJ/MM/AAAA (audit du 16/12/2026, lot D, UI-N03, UI-N05, ACC-N06, ACC-N07, DOC-N03, UX-N09, FUN-N25) | Décidé le 2026-12-17. [détail](decisions/D-423.md) |
| D-424 | Import d'un planning Microsoft Project (XML, MPX, `.mpp`) : liens entre tâches recréés dans le même lot, bilan « créés / ignorés » dans l'aperçu et après l'import (audit du 16/12/2026, lot D, DATA-N08) | Décidé le 2026-12-17. [détail](decisions/D-424.md) |
| D-425 | Chemins hors de l'espace liés à un choix de la personne : le moteur ne lit ou n'écrit hors de l'espace qu'un chemin choisi dans une fenêtre du système, ou tapé puis autorisé dans une fenêtre du processus principal ; liens symboliques refusés à l'ajout d'un document (audit du 16/12/2026, lot D, SEC-N11) | Décidé le 2026-12-17. [détail](decisions/D-425.md) |
| D-427 | Fiches d'exploitation (installer, mettre à jour, déplacer, désinstaller) et case « Effacer aussi les réglages » du désinstallateur, décochée par défaut (audit du 17/12/2026, constat OPS-N05) | Décidé le 2026-12-17 ; essais sur le script, non compilé ni exécuté sous Windows. [détail](decisions/D-427.md) |
| D-426 | Outils de qualité : déclarations inutilisées refusées, analyse courte du code (oxlint), exceptions d'architecture mortes refusées, essais de forgetRecent et rename, attentes d'état, mesures à la demande, vulnérabilités datées, CodeQL et gitleaks (audit du 16/12/2026, lot D, ARCH-N01, ARCH-N03, QA-N06, PERF-N01, SEC-N13) | Décidé le 2026-12-17. [détail](decisions/D-426.md) |
| D-434 | Un seul bouton bleu par page : l'en-tête du projet ne montre plus « + Action » sur une rubrique qui ne crée rien (fiche, historique, schémas, imports, éléments supprimés…) ni en double d'une page qui a son propre bouton … | Demande du propriétaire du 2026-12-17 (« chaque page serve une action précise ») [détail](decisions/D-434.md) |
| D-443 | Menu du projet en huit espaces bien distincts (Tableau de bord, Tâches, Planning, Risques et décisions, Réunions et communication, Budget et achats, Documents, Fiche projet) : seul l'espace ouvert montre ses rubriques ; remplace Piloter / Gouverner / Produire et le repli « Plus » ; méthodes fournies simple 1.13.0 et par phases 1.11.0 (audit de simplicité, lot S6) | Décidé le 2026-12-17. [détail](decisions/D-443.md) |
| D-444 | « Rechercher ou demander » : une seule entrée, dans la barre du haut et par Ctrl + K, pour aller directement à un geste (trouvé sans IA, chemin projet › espace › rubrique), trouver un élément ou passer la question à l'assistant branché (relue avant envoi) ; remplace le bouton « Rechercher » de la barre de gauche (audit de simplicité, lot S8) | Décidé le 2026-12-17. [détail](decisions/D-444.md) |
| D-430 | Assistant IA branché au choix sur le compte Claude (par Claude Code installé sur le poste, sans outil), le compte ChatGPT (« Sign in with ChatGPT », abonnement Plus ou Pro), une clé API Claude ou une IA du poste (Ollama, LM Studio) | Choix du propriétaire du 2026-12-17 (« Oui, via Claude Code du poste »). [détail](decisions/D-430.md) |
| D-437 | Pages plus simples, lots S3 et S5 de l'audit de simplicité du 17/12/2026 (« chaque page sert une action précise, sans superflu ») : une phrase sous le titre, le reste replié (`MoreHelp`, « Comment c’est calculé » pour … | Demande du propriétaire du 2026-12-17  [détail](decisions/D-437.md) |
| D-447 | Portefeuille (lot S4 de l'audit de simplicité du 17/12/2026) : la page s'ouvre sur « Projets à surveiller » seule  | Demande du propriétaire du 2026-12-17 (« chaque page serve une action précise »)  [détail](decisions/D-447.md) |
| D-448 | Méthodes (lot S4) : un seul bouton bleu « Nouvelle méthode… » qui déplie les quatre façons de créer (adapter, assistant, fichier, vide)  | Demande du propriétaire du 2026-12-17 ; choix de la session, réversibles [détail](decisions/D-448.md) |
| D-449 | Modèles de documents (lot S4) : un seul bouton « Ajouter un modèle… » qui propose d'où il vient (fichier, compte rendu de réunion — import ou modèle neutre —, exemple fourni)  | Demande du propriétaire du 2026-12-17 ; choix de la session, réversibles [détail](decisions/D-449.md) |
| D-450 | Pages à un seul chemin, suite du lot S4 (audit de simplicité du 17/12/2026) : Projets garde « Nouveau projet » seul en tête, tableau libre, copie et création depuis un modèle sous « Autres façons de créer », filtres … | Demande du propriétaire du 2026-12-17 (« il faut faire ça pour tous »)  [détail](decisions/D-450.md) |
| D-428 | Restes du mode équipe, lot 1 (audit du 16/12, ARCH-N02) : décision d'accès des services (`checkServiceWrite`, `authorizeServiceWrite`), `isTeamSpace`, lecteurs partiels, crochets `resolveAccessTarget` et `deploy/point/` retirés du moteur ; inventaire et plan des lots 2 (écran) et 3 | Décidé le 2026-12-18 (D-313). [détail](decisions/D-428.md) |
| D-451 | Recette Windows lancée à la main : suite Vitest répartie en 6 parts par défaut (entrée `vitest_shards`, 1 à 8), une seule part dépassant 110 min | Décidé le 2026-12-17. [détail](decisions/D-451.md) |
| D-452 | Parcours d'écran sous Windows : dossier temporaire près de la racine du disque, pour que l'avertissement « dossier profond » ne décale plus les écrans mesurés | Décidé le 2026-12-17. [détail](decisions/D-452.md) |
| D-453 | Essai des diapositives ouvert dans une session à part (fenêtre limitée à ses fichiers, D-396) ; état de l'écran et capture de chaque parcours en échec dans la recette Windows | Décidé le 2026-12-17. [détail](decisions/D-453.md) |
| D-454 | « Mon travail » en une colonne (audit de simplicité du 17/12/2026, §3 « Ma journée », reste du lot S1) : une liste unique « À faire aujourd’hui » remplace les encarts « En retard » et « À faire cette semaine » — retards … | Demande du propriétaire du 2026-12-17 (audit de simplicité)  [détail](decisions/D-454.md) |
| D-455 | Avertissement « dossier profond » discret (reste de l’audit de simplicité du 17/12/2026 ; point ouvert de D-451) : l’ancien bandeau, en tête de chaque écran, devient une pastille flottante en bas à gauche… | Demande du propriétaire du 2026-12-17 (audit de simplicité)  [détail](decisions/D-455.md) |
| D-460 | Restes du mode équipe nettoyés après D-428 : essais d'écran sur `call` seul, commentaires réécrits, neuf méthodes internes de rejeu retirées de l'API, neuf colonnes de compte écrites sans être lues retirées par trois migrations neuves | Décidé le 2026-12-18. [détail](decisions/D-460.md) |
| D-461 | Points ouverts de D-420, D-424 et D-425 validés par le propriétaire : « Vider… » les fichiers mis de côté (page Sauvegarde, « Autres gestes », confirmation, liens jamais suivis) et version bloquée par un fichier sans ligne mise de côté tout de suite ; réimport d'un planning à jour qui crée les liens manquants ; création, restauration d'un espace et dossier des documents refusés dans un dossier du système (racine d'un disque autre que le disque système acceptée pour le dossier des documents) ; accès aux chemins choisis : 2 heures après le choix ou le dernier usage, au plus 8 heures après le choix | Décidé par le propriétaire le 2026-12-18. [détail](decisions/D-461.md) |
| D-462 | Vocabulaire à l’écran : « Éléments réutilisables » (ex-« Packs d’éléments »), « fichier de méthode » (ex-« pack de méthode »), version de la méthode retirée de l’en-tête du projet, calculs des montants raccourcis, lexique validé | Demande du propriétaire du 2026-12-18 (« explicite pour tout le monde et simple »). [détail](decisions/D-462.md) |
| D-464 | Pièces jointes d'une carte (audit du 21/12/2026, chantier « Fichiers et contenus reçus », demande 153) : les types qui lancent un programme ou montent un disque (.chm, .iso, .img, .vhd, .vhdx, .xll, .rdp, .msix, .appx) … | Décidé par le propriétaire le 2026-12-21 (aucune fonction de l'application ne se sert de ces types) [détail](decisions/D-464.md) |
| D-465 | Durcissement (audit du 21/12/2026, demande 155) : SAP-03, un dossier trop large (racine d'un disque, dossier personnel, dossier de Windows) est refusé pour un accès à son contenu  | Décidé par le propriétaire le 2026-12-21 [détail](decisions/D-465.md) |
| D-466 | Premiers pas et aide (audit du 21/12/2026, demande 157) : onglet « État de vérification » retiré de l'Aide  | Décidé par le propriétaire le 2026-12-21. Code, guide et essais : demande 157. [détail](decisions/D-466.md) |
| D-467 | Chiffrement et secrets (audit du 21/12/2026, demande 150) : mots de passe de la sauvegarde, de l'export chiffré, de la programmation et du coffre à 12 caractères au moins, mots de passe courants refusés, comme celui de … | Décidé par le propriétaire le 2026-12-21. Code et essais : demande 150. [détail](decisions/D-467.md) |
| D-468 | Installation, sauvegarde et exploitation (audit du 21/12/2026, demande 154) : un nouveau réglage de sauvegarde programmée propose « Garder seulement les 10 dernières », dit à l'écran  | Décidé par le propriétaire le 2026-12-21. Code, guide et essais : demande 154. [détail](decisions/D-468.md) |
| D-469 | Données personnelles (audit du 21/12/2026, demande 159) : mentions de santé et valeurs de mots de passe masquées avant envoi à une IA, sans bloquer l'envoi  | Décidé par le propriétaire le 2026-12-21 [détail](decisions/D-469.md) |
| D-470 | Studio, assistant, galerie et méthodes fournies (audit du 21/12/2026, demande 158) : toutes les rubriques de la Méthode simple restent (NOV-05, D-443 inchangée)  | Décidé par le propriétaire le 2026-12-21. Code et essais : demande 158. [détail](decisions/D-470.md) |
| D-471 | Fiabilité des données, tranches 2 et 3 (audit du 21/12/2026, demande 161) : FDP-15, le verrou d'un espace ne porte plus le nom de l'ordinateur mais un identifiant de poste tiré au hasard, et le panneau de reprise montre … | Décidé par le propriétaire le 2026-12-21 [détail](decisions/D-471.md) |
| D-472 | Studio, éditeur de méthode refondu (audit du 21/12/2026, demande 149, niveau 3 cas b) : barre du haut fixe, et boutons « Annuler » et « Rétablir » (Ctrl+Z, Ctrl+Y) pour toute modification du brouillon, comme Word et … | Décidé par le propriétaire le 2026-12-21, en sachant que « Annuler » ferme aussi une fenêtre sans rien faire [détail](decisions/D-472.md) |
| D-473 | Navigation et organisation des écrans (audit du 21/12/2026, demande 160) : dans une réunion, le bloc « Enregistrement, transcription, sondages et envois » est replié sauf dans l'onglet « Tenue » (revient sur D-370, qui … | Décidé par le propriétaire le 2026-12-21, dans la conversation du chantier Navigation [détail](decisions/D-473.md) |
| D-474 | Essais et fabrication (audit du 21/12/2026, demande 152) : P1, un court lot de « parcours de fumée » tourne dans les vérifications de chaque demande (la recette Windows n'est pas rendue obligatoire)  | Décidé par le propriétaire le 2026-12-21 pour P1, P2 et P4  [détail](decisions/D-474.md) |
| D-475 | Mots et messages (audit du 21/12/2026, demande 169) : un lexique unique (`src/core/ui/lexique.ts`, repris dans `docs/guide/LEXIQUE.md`) porte les mots métier expliqués à l'écran et les mots bannis  | Choix du chantier dans le cadre de D-462 (« explicite pour tout le monde et simple »), réversible, à revoir par le propriétaire à l'écran [détail](decisions/D-475.md) |
| D-476 | Méthodes au format 2 (STU-05, audit du 21/12/2026, demande 171) : tout brouillon de méthode s'écrit au format 2, quelle que soit son origine  | Conversion décidée par le propriétaire le 2026-12-21 (D-470)  [détail](decisions/D-476.md) |
| D-477 | Fiches et vues (audit du 21/12/2026, demande 172) : « À faire aujourd'hui » compte et liste les éléments en retard et ceux du jour, les échéances des six jours suivants sont dans la même partie sous « Plus tard cette … | Choix du chantier dans le cadre de l'audit, réversible, à revoir par le propriétaire à l'écran [détail](decisions/D-477.md) |
| D-478 | Fiche d'un élément (audit du 21/12/2026, ERG-07) : tout s'enregistre seul  | Décidé par le propriétaire le 2026-12-22, dans la conversation du chantier Fiches et vues [détail](decisions/D-478.md) |
| D-479 | Interface servie par l'application (SAP-11, audit du 21/12/2026, demande 174) : l'interface est servie par `app://project-os/`  | Applique le choix du propriétaire du 2026-12-21 (D-465) [détail](decisions/D-479.md) |
| D-480 | Outils pour les données personnelles (FDP-08, FDP-09, audit du 21/12/2026, demande 173) : une personne peut être recherchée dans tout l'espace et ses données exportées dans un fichier chiffré  | Périmètre décidé par le propriétaire le 2026-12-21 (D-469)  [détail](decisions/D-480.md) |
| D-481 | Verrouillage de l'Espace de travail (FDP-04, audit du 21/12/2026, demande 176) : un espace dont le mot de passe est demandé à chaque ouverture se ferme, clé oubliée, quand la session de l'ordinateur se verrouille, à la … | Applique le choix du propriétaire du 2026-12-21 (D-465) et remplace sur ce point D-316  [détail](decisions/D-481.md) |
| D-482 | Composants livrés (EFC-06, EFC-09, EFC-13, SAP-14, audit du 21/12/2026, demande 175) : inventaire écrit à chaque construction (CycloneDX 1.6) et avis de licence complets, lisibles dans l'Aide  | Choix du chantier dans le cadre de l'audit, réversible [détail](decisions/D-482.md) |
| D-483 | LibreOffice et eSpeak NG ne sont plus livrés (EFC-07, audit du 21/12/2026, demande 175) : Word, Excel et PowerPoint du poste font l'aperçu, l'export PDF et les diapositives  | Décidé par le propriétaire le 2026-12-22, dans la conversation du chantier Composants tiers [détail](decisions/D-483.md) |
| D-484 | Menu et raccourcis (ERG-04, ERG-18, audit du 21/12/2026, demande 183) : le bouton « Menu » montre ou masque le menu de gauche à toute largeur  | Choix du chantier dans le cadre de l'audit, réversible [détail](decisions/D-484.md) |
| D-485 | Un dossier par projet | Lève le suspens de D-467 sur FDP-11 et FDP-03 [détail](decisions/D-485.md) |
| D-486 | Anciennes notes de réunion et poste dont l'espace a été repris (V-01, V-02, V-09, vérification de l'audit du 21/12/2026, demande 184) : le texte des anciennes notes quitte les fichiers du poste une fois toutes les … | Choix du chantier, réversible [détail](decisions/D-486.md) |
| D-487 | Saisie retrouvée d'une autre personne (V-08, vérification de l'audit du 21/12/2026, demande 187) : un texte non enregistré n'est montré qu'à la personne qui l'a tapé, sur son poste | Décidé par le propriétaire le 2026-12-22 [détail](decisions/D-487.md) |
| D-488 | Charte d'apparence (DSA-07, DSA-13, ERG-13, ERG-21, NOV-20, RCI-12, audit du 21/12/2026, demande 191) : `docs/ergonomie/CHARTE.md` fait foi et des essais la gardent | Choix de la coordination dans le cadre de l'audit, réversible [détail](decisions/D-488.md) |
| D-489 | Clé de secours à imprimer (D-485 question 4, FDP-11, demande 192) : un Espace de travail peut avoir une clé de secours imprimée de 13 mots, 12 tirés au hasard (132 bits) et un de contrôle | Applique la réponse du propriétaire du 2026-12-22 (option A) [détail](decisions/D-489.md) |
| D-490 | Accès à un dossier partagé (D-485 question 8, essai du 22/12/2026, demande 194) : tout code qui lit ou écrit dans un dossier choisi par la personne hors de l'Espace de travail suit les douze règles de … | Choix technique de la coordination, tiré des mesures [détail](decisions/D-490.md) |
| D-491 | Écrans sans compte ni droit, lectures en échec (RCI-07, audit du 21/12/2026, demande 188) : les écrans ne portent plus ni compte ni droit de Project OS, et un essai l'interdit  | Choix de la coordination dans le cadre de l'audit, suite de D-428, réversible [détail](decisions/D-491.md) |
| D-492 | Clé de chaque dossier de projet (D-485 questions 4, 5 et 6, demande 197) : la clé qui ferme la copie complète et les anciennes versions d'un projet est tirée au hasard, une par dossier  | Applique les réponses du propriétaire du 2026-12-22  [détail](decisions/D-492.md) |
| D-493 | Rubrique vide dans un document produit (NOV-01, STU-08, audit du 21/12/2026, demande 196) : elle se lit « À compléter : contexte » ou « À rédiger : contexte » | Choix de la coordination dans le cadre de l'audit, réversible  [détail](decisions/D-493.md) |
| D-494 | Composants livrés contrôlés, fenêtres sans réseau (SAP-09, SAP-10, V-21, audit du 21/12/2026, demande 195) : tout composant livré hors de la partie protégée et lancé par l'application est comparé avant à ses empreintes de construction, et aucune fenêtre n'a d'accès au réseau | Choix de la coordination dans le cadre de l'audit, réversible [détail](decisions/D-494.md) |
| D-495 | Derniers restes du mode équipe retirés du moteur (RCD-11, audit du 21/12/2026, demande 199) : une option, une branche ou une méthode que rien n'appelle est retirée, avec les essais qui ne couvraient qu'elle | Choix de la coordination dans le cadre de l'audit  [détail](decisions/D-495.md) |
| D-496 | Dossier partagé qui ne répond plus (D-490 règle 1, demande 200) : un dossier rangé hors de l'Espace de travail (dossier d'un projet, dossier partagé des projets, contrôles du dossier des documents) n'est atteint que par … | Choix technique de la coordination, réversible  [détail](decisions/D-496.md) |
| D-497 | Sauvegarde de l'ensemble (D-485 question 6, demande 202) : la sauvegarde programmée garde, en plus du nombre choisi, la dernière copie des fichiers d'un projet que les suivantes n'ont pas | Applique la réponse du propriétaire du 2026-12-22 (option A)  [détail](decisions/D-497.md) |
| D-498 | Copie d'un projet déposée toute seule dans son dossier (D-485, demande 204) : après 2 minutes sans changement, 30 minutes au plus de travail continu, en quittant le projet, au verrouillage (2 secondes au plus) et à la … | Applique les réponses du propriétaire du 2026-12-22 (option A)  [détail](decisions/D-498.md) |
| D-499 | Écrire dans un dossier partagé qui peut couper (D-490 règle 1, suite de D-496) : un enregistrement est noté dans un carnet chiffré de l'Espace de travail avant de toucher au dossier, et la base seule dit s'il a eu lieu | Choix technique de la coordination, réversible  [détail](decisions/D-499.md) |
| D-500 | Contenus gardés par l'application, chiffrés dans l'Espace de travail (D-485) : un seul magasin, une clé dans la base, des noms qui ne disent rien, une table de ce qui les cite. Première demande : contenus d'origine … | Choix de la coordination, réversibles  [détail](decisions/D-500.md) |
| D-501 | La clé de secours imprimée ouvre aussi les sauvegardes (D-485 question 6, demande 214) : toute sauvegarde chiffrée d'un Espace de travail qui a une clé de secours porte une enveloppe de plus, la clé du fichier fermée … | Réponse du propriétaire du 2026-12-23 (« Oui, les sauvegardes aussi ») [détail](decisions/D-501.md) |
| D-502 | Reprendre un projet depuis son dossier (D-485, tranche 6, demande 210) : le dossier et une preuve (clé de l'Espace de travail, mot de passe du projet ou feuille de secours) suffisent | Applique les réponses du propriétaire du 2026-12-22 (option A) et ses deux choix du 2026-12-23 (« Les retirer aussi », « Les garder sur ce poste ») [détail](decisions/D-502.md) |
| D-503 | Documents types : toutes les méthodes fournies (STU-08, demande 212) : la Méthode vierge (1.2.0) et les dix méthodes prêtes à l'emploi (2.4.0 ou 1.4.0) portent les champs facultatifs du procès-verbal de mise en … | Choix du propriétaire du 2026-12-23 (« Oui, toutes ») pour les champs  [détail](decisions/D-503.md) |
| D-504 | Extension qui lit et qui envoie (FDP-12, audit du 21/12/2026, demande 211) : une extension dont la version demande à la fois « Lire des données » et l'accès au réseau ne lit qu'un seul projet à la fois, jamais tout … | Choix du propriétaire du 2026-12-23 (« Un seul projet à la fois ») [détail](decisions/D-504.md) |
| D-505 | Mot de passe et clé d'un projet (D-485, tranche 6, demande 217) : « Partager ce projet… » donne au projet un mot de passe à lui, avec la même règle que celui de l'Espace de travail, ni gardé, ni écrit au Journal | Applique les réponses du propriétaire du 2026-12-22 (option A) [détail](decisions/D-505.md) |
| D-506 | Renouveler la clé des projets (D-485, suite de D-505, demande 218) : « Renouveler aussi la clé des données » change la clé des projets et celle de chaque dossier de projet, en une fois dans la copie rechiffrée de la base | Choix de la coordination, dans le cadre des réponses du propriétaire du 2026-12-22 (option A) [détail](decisions/D-506.md) |
| D-507 | Sections OneNote et conversion XLSB dans une page en bac à sable (suite de SAP-06, audit du 21/12/2026, demande 220) : sous Windows, une section OneNote reçue et, partout, la conversion d'un classeur en XLSB se font dans … | Choix de la coordination, qui renforce D-57 [détail](decisions/D-507.md) |
| D-508 | Lecture en échec toujours dite (RCI-03, audit du 21/12/2026, demande 222) : quand une partie d'un écran n'a pas pu être lue, l'écran le dit lui-même, sinon un encart commun le dit, avec « Réessayer » | Choix de la coordination [détail](decisions/D-508.md) |
| D-509 | Sauvegarde vers un dossier partagé (D-490, suite de D-496 et D-501, demande 227) : elle se prépare en entier sur le poste, puis se pose par le programme à part, sous son nom seulement une fois relue | Choix de la coordination [détail](decisions/D-509.md) |
| D-510 | Mots finaux (audit du 21/12/2026, demande 221) : « Espace de travail » s'écrit toujours en entier | Choix de la coordination, après l'étude `docs/conception/ESPACE_DE_TRAVAIL_ET_PROJETS.md` [détail](decisions/D-510.md) |
| D-511 | Accord d'un envoi (suite de l'audit du 21/12/2026, demande 235) : l'aperçu d'un courriel, d'une invitation ou d'un dépôt dans Microsoft 365 vaut dix minutes, tant que Project OS reste ouvert, et pour un seul envoi | Choix de la coordination, réversible (`ACCORD_MINUTES`, `src/backend/modules/connectors/accord.ts`) : assez pour relire un compte rendu joint, assez court pour qu'un aperçu oublié ne parte pas [détail](decisions/D-511.md) |
| D-512 | Aucune trace d'une ville ni d'une autre organisation réelle dans l'application, les méthodes, le guide, les essais et le dépôt, qui est public | Choix du propriétaire du 2026-12-23 (« il faut aucune trace de la ville […] ou autre ») [détail](decisions/D-512.md) |
| D-513 | Apparence « Frise » (23/12/2026) : une seule barre de gauche grise, la page posée dessus comme une feuille blanche ; bouton principal à l'encre ; un blocage est rouge avec une main et passe avant un retard, qui devient jaune ; le tableau de bord dessine les tâches en retard et à venir dans le temps | Choix du propriétaire (23/12/2026), parmi quatre maquettes [détail](decisions/D-513.md) |
| D-514 | Fiche d'un élément et cartes du Kanban de l'apparence « Frise » (suite de D-513) : la fiche montre d'abord le titre, le statut et ce qui bloque, puis les informations courtes en cases, et la colonne de droite raconte ; une carte se lit d'un coup d'œil et son responsable se choisit sans l'ouvrir | Demande du propriétaire (23/12/2026) ; dessin de détail au choix de la coordination, réversible [détail](decisions/D-514.md) |
| D-515 | Haut des écrans et listes de l'apparence « Frise » (suite de D-513) : dans un projet, la rubrique ouverte est écrite en grand et le nom du projet après elle ; les outils d'une vue n'ont plus de cadre ; dans une liste, le titre est en noir, le retard s'écrit en jours et le responsable a ses initiales | Choix de la coordination, réversible, d'après la demande du propriétaire (23/12/2026) : écrans moins chargés, information retrouvée en trois secondes [détail](decisions/D-515.md) |
| D-518 | Paramètres et Studio dans l'apparence « Frise » (suite de D-513) : une page de réglages est une suite de rubriques séparées par un trait, le nom à gauche et le réglage à droite ; la page de sauvegarde dit d'abord de quand date la dernière ; dans le Studio, les étapes d'une méthode sont une frise | Choix de la coordination, réversible, d'après la demande du propriétaire (23/12/2026) : écrans moins chargés, information retrouvée en trois secondes [détail](decisions/D-518.md) |
| D-520 | Planning (frise) et Calendrier de l'apparence « Frise » (suite de D-515) : un élément bloqué porte la main et le mot de son statut, en rouge, avant le retard ; un retard se dit en jours et, dans la frise, un trait jaune va de l'échéance à aujourd'hui | Choix de la coordination, réversible, d'après la règle du propriétaire (23/12/2026) : un blocage passe avant un retard [détail](decisions/D-520.md) |
| D-517 | Risques, Budget, Documents et Réunions d'un projet dans l'apparence « Frise » (suite de D-515) : la liste des risques, du plus critique au moins critique, avant la matrice ; les montants du budget en chiffres avec la part de l'enveloppe utilisée, et l'alerte d'une ligne juste après son objet ; la liste des documents sur toute la largeur tant qu'aucun n'est ouvert ; le jour, le délai et la prochaine réunion d'un coup d'œil | Choix de la coordination, réversible, d'après la règle du propriétaire (23/12/2026) : l'information se retrouve en trois secondes [détail](decisions/D-517.md) |
