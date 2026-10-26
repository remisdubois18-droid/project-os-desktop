# Registre des décisions — version 0.1

Ce registre évite de transformer une ancienne proposition en exigence confirmée. Les décisions ci-dessous proviennent des arbitrages exprimés dans la conversation ; les choix d'implémentation restent à instruire.

## Décisions de produit confirmées

| ID | Décision | Conséquence |
|---|---|---|
| D-01 | Véritable logiciel desktop utilisable sur un PC | Pas de serveur obligatoire au démarrage. |
| D-02 | Usage local autonome et données maîtrisées | Sauvegarde, export et restauration font partie du socle. |
| D-03 | Méthodologies fournies mais totalement personnalisables sur le plan métier | Studio pour données, formulaires, workflow, règles et modèles. |
| D-04 | Un seul espace pour tous les usages du projet | Une même action ou décision alimente plusieurs vues. |
| D-05 | Extensions, connecteurs et fournisseurs remplaçables | Le noyau expose des contrats stables. |
| D-06 | Composants open source privilégiés | Vérifier licences et intégrabilité avant sélection. |
| D-07 | IA facultative, de préférence locale lorsque possible | Le produit essentiel reste utilisable sans IA. |
| D-08 | Toute proposition IA qui modifie l'état officiel exige validation humaine | Source, auteur de validation et historique conservés. *Portée relue le 2026-09-28 (résolution technique RC-01, `coordination/REGISTRE_DECISIONS.md`) : elle vise les sorties d'IA ; les écritures des connecteurs, imports, extensions et automatismes non IA sont autorisées par permission et politique explicites, exécutées par le noyau, tracées, réversibles quand c'est possible, opérations sensibles confirmées.* |
| D-09 | La méthodologie Exempleville est une configuration possible du produit | Aucune phase ou règle Exempleville codée en dur dans le noyau. |
| D-10 | Possibilité future de collaboration | Prévoir la séparation des responsabilités sans imposer un serveur en V1. *Révisée le 2026-09-27 par D-12 et D-13 : la collaboration fait partie de la version diffusée ; aucun hébergement n'est imposé.* |
| D-11 | Nouveau dépôt de conception pour Project OS | Le code de l'application actuelle n'est pas importé automatiquement. |
| D-12 | Version diffusée = application finie, avec droits d'équipe ; le pilote individuel n'est pas la cible (R-01, 2026-09-27) | Jalon de sortie revu (`DELIVERY_PLAN.md`) ; versions de travail non diffusées. |
| D-13 | Comptes et rôles ; un même espace depuis plusieurs ordinateurs ; hébergement au choix, local de l'équipe ou cloud, aucun obligatoire ; hors ligne conservé (R-03, 2026-09-27) | Conception `docs/conception/COLLABORATION.md` ; D-10 révisée : la collaboration fait partie de la version diffusée. |
| D-14 | Tous les formats des suites Microsoft et LibreOffice : importer, prévisualiser, générer, exporter ; pas d'édition directe ; aucun format couvert sans test (R-02, 2026-09-27) | Matrice `docs/conception/FORMATS.md`. |
| D-15 | Stack Electron, TypeScript, React, SQLite (R-08, 2026-09-27) | H-01 et H-02 deviennent des décisions ; ADR-0001 et ADR-0002 confirmés. |
| D-16 | Licence propriétaire du produit, aucune licence open source appliquée ; commercialisation ou distribution gratuite possibles (R-09, 2026-09-27) | Composants tiers à licences compatibles ; texte juridique avant diffusion. D-06 reste une règle de choix des composants. |
| D-17 | Audio et transcription engagés, fournisseur non figé (R-04) ; connecteurs par fichiers et vers des outils (R-18) ; assistants facultatifs, fournisseur au choix (R-19) ; extensions exécutant du code, isolées, permissions explicites (R-17) — 2026-09-27 | `docs/conception/FOURNISSEURS.md`, `docs/conception/EXTENSIONS_CODE.md`. |
| D-18 | Aucun seuil ni cycle imposé (R-06, R-07) ; dates de jalons facultatives, suggérables, tracées (R-11) ; capacités par projet et partagée indiquées (R-12) ; types de réunion génériques personnalisables (R-13) ; restauration comme copie, aucune purge automatique (R-14) ; packs d'utilisateurs sans appartenance obligatoire (R-15) — 2026-09-27 | Écarts EC-35 à EC-39. |
| D-19 | Formats : en plus des suites, diagrammes, planification de projet, notes et publication ; matrice format × opération × fidélité maintenue ; aucun support prétendu sans preuve (R-20, 2026-09-28) | `docs/conception/FORMATS.md` ; chantier Formats. |
| D-20 | Rôles et permissions personnalisables, sans liste fermée : catalogue de toutes les capacités, portées espace/projet/objet, règles explicites, préréglages seulement comme aide, refus par défaut, contrôle par l'autorité et localement, audit, aperçu des permissions effectives (R-21, 2026-09-28) | `docs/conception/COLLABORATION.md` §4 ; chantier Collaboration. *Cinq modèles remplacés par REV-DR-4 (2026-10-20) : neuf modèles, tous modifiables et supprimables ; attribution par grille simple et mode personnalisation (REV-DR-3).* |
| D-21 | Transcription locale et externe au choix, moteurs substituables, réglages de confidentialité ; accord et conservation encore ouverts (R-23 partielle, 2026-09-28 ; *complétée par D-27*) | `docs/conception/FOURNISSEURS.md` §4.2. |
| D-22 | Plateforme extensible et catalogue de connecteurs couvrant toutes les familles d'outils ; aucun connecteur non testé affiché fonctionnel ; tests sur serveurs simulés (R-26, 2026-09-28) | `docs/conception/FOURNISSEURS.md` §4.1. |
| D-23 | Assistants : fournisseurs les plus connus, local et adaptateur générique ; modèles jamais figés ; clés dans le coffre du poste ; données envoyées, coûts et limites présentés (R-27, 2026-09-28 ; liste d'intégration révisable) | `docs/conception/FOURNISSEURS.md` §4.3. |
| D-24 | Extensions : administrateur (plafond) puis utilisateur (poste) accordent les permissions ; aucune élévation silencieuse ; signature vérifiée et affichée, exigible par politique ; extension non signée sur consentement, marquée, isolée (R-29, décision déléguée à la coordination, 2026-09-28) | `docs/conception/EXTENSIONS_CODE.md` §3.2. |
| D-25 | Version diffusable : les 42 cas d'usage vérifiés ; versions de travail pour recette permises ; connecteurs : plateforme et catalogue concret vérifié (R-30) ; cinq modèles de workflow génériques confirmés (R-28) — 2026-09-28 | `docs/DELIVERY_PLAN.md`. |
| D-26 | Hébergement de la collaboration au choix de la personne ou de l'équipe : local ou cloud et, pour le cloud, son exploitant ; aucun fournisseur, infrastructure payante ni abonnement imposés pour les fonctions essentielles ; conséquences (localisation, sécurité, conservation) compréhensibles à la configuration ; architecture extensible, aucune compatibilité promise avec un hébergeur non testé (R-22, 2026-09-28) | `docs/conception/COLLABORATION.md` §3.1 ; lots C3 à C7. |
| D-27 | Audio et transcription : accord avant l'enregistrement, accord distinct avant tout envoi externe, choix tracés, informations visibles ; durées de conservation de l'audio et de la transcription définies séparément par le responsable de l'espace, justifiées par la finalité, consultables et appliquées ; aucun « minimum légal » universel codé ; aucun enregistrement ni envoi externe par défaut ; l'accord de l'utilisateur ne remplace pas les obligations envers les participants (R-31, 2026-09-28) | `docs/conception/FOURNISSEURS.md` §4.2 ; lots P3, P4. |
| D-28 | « Project OS » reste un nom provisoire de test ; nom définitif et signature de l'installateur choisis par le propriétaire avant la diffusion, sans bloquer le développement ; aucun achat de certificat (R-24, 2026-09-28) | ADR-0009 ; préalable de diffusion (`docs/DELIVERY_PLAN.md`). |
| D-29 | Licence propriétaire d'utilisation, distribution gratuite ou payante ; usage individuel et interne d'une équipe sur plusieurs postes sans abonnement obligatoire ; droits conservés par le propriétaire, redistribution, revente sous un autre nom et version dérivée commercialisée soumises à son autorisation, sous réserve des droits impératifs ; données, documents, workflows et packs des utilisateurs exportables ; prix, support et mises à jour séparés (R-25, 2026-09-28, orientation choisie par délégation) | Aucun texte juridique rédigé par la coordination ; points à valider : `docs/juridique/POINTS_A_VALIDER_LICENCE.md`. |
| D-30 | Rotation de la sauvegarde programmée, trois choix du propriétaire (2026-10-25) : **O-8 « Garder + message »** : les entrées gelées après une incohérence de dates restent gelées et ne sont jamais effacées, l'écran dit que ces anciennes sauvegardes ne seront pas effacées automatiquement et que la personne peut les supprimer ; **O-9 « Les présentes »** : N compte les sauvegardes présentes à l'identité prouvée dans le dossier (effacée à la main, une sauvegarde ne compte plus) ; **O-11 « Ne pas y toucher »** : les sauvegardes sorties de la liste de 200 ne sont jamais effacées par le logiciel, qui n'efface que ce qu'il a écrit et suit encore. Rotation seulement si la personne choisit N ; par défaut tout est gardé (REV-DE-1) | `backup/schedule.ts` (`pruneScheduledFiles`), fiche SAV § 10 ; messages d'écran O-8 et O-11 : point ouvert (fiche P8b) |
| D-31 | Création de projet (RC-16), confirmée par le propriétaire le 2026-10-26 : tout compte actif peut créer un projet et en devient propriétaire ; il ne voit ni ne modifie rien d'autre (projets des autres invisibles et fermés ; prouvé par sondes avant/après, `docs/chantiers/P1a-fix-essais-acces.md`). | Comportement déjà en place (indicateur `anyAccount` de `projects.create`, `projects.list`, `methods.list/get`) ; aucun retour en arrière. |
| D-32 | Liste à cocher d'une action (P3b), décision du propriétaire du 2026-10-26 : cocher une case exige le droit d'écriture sur le projet ; une personne simplement désignée sur l'action, à portée partielle, ne peut pas cocher. | Comportement actuel conservé (`partial-write.ts` non modifié) ; à rouvrir seulement si le propriétaire change d'avis. |
| D-33 | Dossier partagé de l'entreprise (P4B), poste neuf (O1), décision du propriétaire du 2026-10-26 : le dossier des documents se règle à l'accueil et à la jonction d'équipe, pour qu'aucun poste ne reste dans l'impasse (base reçue, sauvegarde restaurée sur un nouveau poste). | Chantier P4C ; O2 (restauration en copie) et O3 (réalignement avec dossier réglé) restent ouverts. |
| D-34 | Communications, 16 modèles standard (COM-1a, COM-1b), décision du propriétaire du 2026-10-26 : validés tels quels pour l'instant ; une « grosse passe » de relecture de tous les modèles et textes aura lieu quand tout le reste sera réglé. | Les 16 modèles restent livrés par défaut et modifiables par chaque équipe ; relecture générale à planifier. |
| D-35 | Fusion vers `claude/cool-curie-c6snmd`, décision du propriétaire du 2026-10-26 : pas encore ; attendre la fin du dossier partagé (P4C, P4D) et la « grosse passe » de relecture. | L'assemblage reste sur `claude/scr-integration` et `claude/orchestration-base` ; aucune fusion ni poussée vers `cool-curie` sans OK explicite. |
| D-36 | Pack de méthode SCR-P (réserve, remarque, catégories d'acteur du pack DSI pour la séance et le compte rendu), décision du propriétaire du 2026-10-26 : reste en brouillon non validé. | Rien n'est activé ; la dérogation et les catégories d'acteur restent à valider par le propriétaire ; le noyau n'embarque aucune règle propre à Exempleville (CLAUDE.md). |
| D-37 | Droits de la condition de transition « objets liés » (SCR-A1), décision du propriétaire du 2026-10-26 : mêmes droits que les autres conditions de transition (modification des méthodes dans le Studio). | Aucune règle de droit nouvelle ; à vérifier par lecture du catalogue lors de la grosse passe. |
| D-38 | Suite à cadrer en premier, choix du propriétaire du 2026-10-26 : connecteurs (premier lot) ; second écran et diapositives rendues de la séance. | Cadrage puis contre-revue avant tout chantier (comme pour le plan v1) ; installateur Windows et réveil des 8 sessions de domaine non retenus pour l'instant. |
| D-39 | Connecteurs, choix des outils (propriétaire, 2026-10-26) : tous les outils proposés sont retenus comme cible (GitHub, Jira, OpenProject/Redmine/GLPI, Excel/Project par fichiers) et le propriétaire exige « au minimum le top 5 des leaders du marché », avec **les modes sur site (on-premise)** et pas seulement les services en nuage ; Trello est cité mais son mode de connexion n'est pas pris en charge par le descripteur actuel. | Le top 5 est établi par recherche en ligne sourcée (workflow du 2026-10-26, `docs/conception/CONNECTEURS_LEADERS_MARCHE_2026-10-26.md`) et soumis à la validation du propriétaire avant tout profil d'outil ; une installation sur site impose une URL de base propre à chaque installation. |
| D-40 | Connecteurs, fichier d'export (propriétaire, 2026-10-26) : pas de vrai export à fournir ; les fichiers d'essai sont fabriqués d'après la documentation de chaque outil. | Les écrans et rapports disent « essayé sur fichier fabriqué » ; les noms de colonnes sont à confirmer sur un export réel lors d'une recette du propriétaire. |
| D-41 | Connecteurs, numéro de ticket (propriétaire, 2026-10-26) : oui, ProjectOS mémorise le numéro de ticket de l'outil d'origine pour retrouver un ticket dont le titre a changé à la réimportation. | Chantier S1b (clé externe dans la provenance d'import, deux contrats partagés, aucune migration SQL) après S1a. |
| D-42 | Séance, écran public et diapositives (propriétaire, 2026-10-26) : oui à une fenêtre « Écran public » (nom du point en cours + chronomètre + écran noir, jamais de notes) et oui aux diapositives rendues dans la foulée ; défauts retenus : D2 (a) public = point + chronomètre, D4 (a) diapositives et points indépendants, D6 (a) images fixes, pas d'animations. | Sessions E4 (écran public), E5a (essai pdf.js borné), E5b (dérivation du PDF d'une pièce jointe), puis E5c ; D3 (LibreOffice facultatif + pdf.js Apache-2.0) tranchée sous réserve que l'essai E5a confirme, sinon retour à « ouvrir le .pptx ». |

## Faits historiques utiles, sans portée universelle

- Dans la méthodologie Exempleville, le livrable autonome `Expression_Besoin` a été retiré et son contenu pertinent fusionné dans la Note de cadrage. Une ancienne référence à ce fichier ne rétablit pas le livrable.
- Les statuts documentaires historiques de l'application actuelle sont `Brouillon`, `À valider`, `Validé`, `Validé sous réserve`, `Refusé`. Ils ne deviennent pas des statuts universels du nouveau noyau.
- Les dossiers historiques `04_Lancement` et `06_REALISATION` appartiennent au corpus Exempleville. Leur nommage ne doit pas être changé au cours d'une éventuelle migration sans décision explicite.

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
| H-05 | Installateur NSIS par utilisateur, non signé, sans mise à jour automatique *(nom provisoire et mises à jour manuelles confirmés, R-05 ; nom définitif et signature choisis par le propriétaire avant la diffusion, aucun achat de certificat, R-24 : D-28)* | ADR-0009 | Paramétrage de packaging |
| H-06 | Vérification Windows sur le poste de l'utilisateur (pas de GitHub Actions, confirmé le 2026-09-26) *(confirmée à nouveau, R-10)* | `VERIFICATION_WINDOWS.md` | Procédure |

Les méthodes fournies « simple », « par phases » et « vierge » sont des exemples génériques de produit, modifiables par
copie ; elles ne contiennent aucune règle Exempleville.

## Arbitrages à documenter avant la tranche concernée

Voir [Questions ouvertes](OPEN_QUESTIONS.md). Toute nouvelle décision doit préciser sa date, sa motivation, ses conséquences et les alternatives examinées. Une proposition technique n'est pas validée par sa simple présence dans ce dépôt.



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
(`docs/conception/propositions-2026-10-17/DECISIONS_A_PRENDRE.md`) :

| Code | Décision |
|---|---|
| D-SD-0 | A : documents, finances, portefeuille, imports et packs sont synchronisés entre les postes d'une équipe, chacun avec ses limites écrites. |
| I-1 | La synchronisation des capacités, intégrée le 2026-10-17 (`5b755ca9`), est gardée (cohérente avec D-SD-0 = A). |
| I-2 | A : reporter un écart d'un document dans la fiche du projet exige « Lire un projet » et « Modifier un projet ». |
| I-3 | A : un lecteur partiel voit le vrai statut d'un projet dans la liste des projets. |
| I-4 | A : en mode individuel, une ressaisie identique par l'API qui change l'heure et l'auteur d'une capacité est une limite acceptée. |
| I-5 | A : une saisie égale à la valeur du point, concurrente d'une autre écriture de la même capacité, est refusée sans conflit à arbitrer. |
| D-SD-1 | A : une version créée sur un poste en équipe reste « en attente » sans numéro jusqu'au point, puis prend son numéro dans l'ordre du point. |
| D-SD-2 | B : un compte en accès partiel qui lit un document en reçoit le fichier à la demande, en lecture seule (tranche T5) ; jusque-là, l'objet seul. *Remplacée en partie par REV-DR-9 et REV-DR-10 (2026-10-20) : avec « Modifier, seulement ce qui le concerne », une nouvelle version d'un document lié est permise.* |
| D-SD-3 | A : un import en équipe au-delà de 4 Mio par opération est refusé avec une explication et un découpage proposé. |
| D-SD-4 | C : aucun espace d'équipe n'est encore utilisé sur plusieurs postes réels ; aucune reprise, limite écrite. |
| D-SD-5 | Aucune limite de taille d'un document en usage individuel. En équipe, tous les fichiers doivent pouvoir passer : chantier à prévoir (transfert qui reprend après une coupure, alerte de place sur le point). En attendant, au-delà de la borne actuelle du transport (128 Mio), le fichier reste sur son poste avec un message clair. |
| D-SD-6 | A : une version à contenu actif (macros, scripts) reçue d'un autre membre déclenche un avertissement avant sa première ouverture sur ce poste. |
| D-SD-7 | Le choix est laissé à l'administrateur de l'équipe entre la présence en direct (« Marie modifie ce document », versions parallèles signalées) et la coédition en direct par un connecteur facultatif (Microsoft 365, ONLYOFFICE ou Collabora), après évaluation des licences et du coût ; sans ce service, la présence en direct s'applique. |
| D-SD-8 | A : l'invité d'une réunion reçoit en lecture seule les documents produits par la réunion (par exemple le fichier du compte rendu). |
| D-SD-9 | A : le travail jamais accepté par le point (accès au projet perdu, écriture refusée) est gardé dans un dossier de récupération propre au poste, présenté à la personne, exportable et effaçable par elle ; rien n'est retiré sans son choix. |
| D-SD-10 | Les trois options restent possibles pour un modèle privé (sur le poste de son auteur ; synchronisé avec l'étiquette « hors bibliothèque » ; synchronisé et visible de son seul auteur) : l'administrateur fixe celles qui sont permises, l'auteur choisit dans ce cadre. |
| D-SD-11 | A : le fichier d'origine d'un import reste sur le poste qui importe ; seules les lignes importées et validées voyagent. |
| D-SD-12 | B : publier une nouvelle version d'un modèle exige d'être connecté au point. |
| D-SD-13 | A : une validation faite pendant qu'une autre version arrive est refusée par le point ; la personne revalide en connaissance de cause. |
| D-UC08-7 (1) | Une personne qui lit les réunions d'un projet, sans lire ses actions, voit le compte rendu en entier et le titre des éléments de la réunion ; elle n'ouvre pas un élément qui ne la concerne pas. Une personne désignée sur une action (responsable ou intervenante) doit pouvoir ouvrir cette action et ses documents liés : voir D-UC08-ACC. *2e phrase (« doit pouvoir ouvrir ») remplacée par UC08-DESIGNE-LIT puis par la grille, REV-DR-8 et REV-DR-12 (a) (2026-10-20).* |
| D-UC08-ACC | Accès d'une personne désignée sur une action qu'elle ne lit pas : le mode est choisi par l'administrateur ou par le créateur de la réunion, parmi trois : demande d'accès à l'administrateur, accès automatique en lecture, accès automatique en lecture et modification. Il couvre l'action et les documents qui lui sont liés. *Remplacée par REV-DR-12 (a) (2026-10-20) : trois modes et demande d'accès abandonnés, la grille les remplace.* |
| D-UC08-7 (2) | R1 : « Préparer le compte rendu » reste possible pour tout rédacteur de la réunion, même s'il ne lit pas tous les éléments repris. |
| D-UC08-8 | (b) avec la règle D-UC08-ACC : le titre d'un élément repris à l'ordre du jour ou visé par une proposition reste visible au lecteur de la réunion ; il n'ouvre pas l'élément, sauf s'il y est désigné. |
| D-UC08-2 | Un compte qui ne lit qu'une partie d'un projet est en lecture seule partout, imposée par le noyau, sauf sur les actions où il est désigné (accès selon D-UC08-ACC). *Remplacée par REV-DR-9 (2026-10-20) : la grille fait foi partout, plus de lecture seule imposée à part.* |
| D-UC08-3 | (c) : quand le compte ne peut certainement pas modifier un élément, les boutons de modification sont absents, avec une note qui l'explique (même règle que le menu, R-51). |
| D-UC08-5 | (A) : pas de droits par champ pour l'instant ; la limite est écrite. |
| D-UC08-6 | (A) : pas de vue réservée à des rôles pour l'instant ; une vue n'est masquée que si aucun de ses types n'est lisible ; une capacité « voir la vue » pourra s'ajouter plus tard. |
| D-CF-1 | A : pour la sortie, un connecteur est « vérifié » après un essai contre un serveur simulé, dans l'application assemblée, avec la recette Windows (le propriétaire assouplit ici, pour les connecteurs, la règle « un test simulé ne suffit pas » de `DELIVERY_PLAN.md`). D-CF-9 est sans objet. |
| D-CF-2, D-CF-3 | Livrer d'abord les connecteurs des outils les plus utilisés (choix laissé à la coordination, sur des données d'usage publiques), et permettre d'en ajouter facilement de spécifiques (D-CF-10). |
| D-CF-4 | B : chaque organisation enregistre sa propre application OAuth et saisit son identifiant ; aucun coût pour le propriétaire ; conception compatible avec un identifiant fourni plus tard. |
| D-CF-5 | Sens choisi par connexion par l'administrateur : lecture seule par défaut pour les tickets et les contacts, deux sens activables ; publication seule vers le wiki. |
| D-CF-6 | B : avant la sortie, les écritures des connecteurs sont répliquées par le point comme les autres données ; d'ici là, limite affichée et rapprochement sûr (CF-E0, CF-E1a, CF-E1b). |
| D-CF-7 | CardDAV et LDAP (annuaire d'entreprise, Active Directory) dès la sortie. |
| D-CF-8 | B : publication vers le wiki page par page, trace exacte, reprise sans doublon. |
| D-CF-10 | Project OS crée un connecteur à partir du nom de l'outil ou d'un lien : détection automatique sans IA (standards OpenAPI, CardDAV, WebDAV, RSS et catalogue d'outils connus), puis assistant IA facultatif pour un outil inconnu ; l'administrateur valide toujours avant usage. Les connecteurs à code passent par les extensions quand leur isolement Windows (X4) est validé. |
| D-CF-11 | A et B : un connecteur apporté par une extension est rejoué contre son profil simulé à l'installation, affiché avec son origine, puis « conçu » jusqu'à un test de connexion réussi et tracé. |
| D-CF-12 | B2, portée S1 : pour les nouvelles sources entrantes, la trace ne garde pas les valeurs reçues et la base des liens les garde en empreinte ; aucune source entrante activable avant cette règle. |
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

Réponses données dans la conversation (`docs/conception/propositions-2026-10-17/DECISIONS_A_PRENDRE.md` §7) :

| Code | Décision |
|---|---|
| D-SD-14 | A : un fichier .one de plus de 16 Mio est accepté comme document, sans texte extrait, avec la mention « texte non extrait : fichier trop gros pour le lecteur ». |
| D-SD-15 | B : publier un modèle et enregistrer une nouvelle version d'un modèle existant exigent d'être connecté au point ; créer un modèle reste possible hors ligne. |
| D-SD-16 | A : en équipe, une décision de jalon, une clôture, une référence de base et un compte rendu publié restent possibles hors ligne mais « en attente du point » ; ils ne sont écrits sur le poste qu'au retour du point, qui donne le numéro ; un refus est montré, et la personne garde son geste ou le verse au dossier de récupération. |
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
| Q-SD-17 | Coédition des fichiers Office (D-SD-7, niveau 3), réponse du propriétaire : « je souhaite quelque chose intégré à l'outil dans l'installeur mais que cela reste gratuit et si on a déjà un serveur dans notre organisation qu'on ait juste un connecteur à renseigner ou à connecter », et pour le serveur libre : « Les deux, au choix de l'admin » (ONLYOFFICE et Collabora). Lecture de la coordination, à confirmer par le propriétaire au besoin : (1) un serveur de coédition libre et gratuit est fourni avec l'installateur, au choix de l'administrateur entre ONLYOFFICE et Collabora ; (2) une organisation qui a déjà un serveur de coédition s'y branche par un connecteur à renseigner ; (3) Microsoft 365 n'est pas retiré : il reste à vérifier à la source (`docs/conception/COEDITION_LICENCES.md` §6) comme serveur existant d'une organisation ; (4) le propriétaire a été informé, avant de répondre, que la diffusion d'un serveur libre avec un produit propriétaire (D-16) impose des obligations de licence (AGPL pour ONLYOFFICE) et un avis juridique avant diffusion, et que la coédition simultanée dans l'application Word de bureau passe par le nuage de Microsoft. Remplace, pour la coédition, la ligne « Éditeur Office intégré (UC-26) » de `DEPENDENCIES.md` (OnlyOffice et Collabora écartés pour une distribution fermée), sous réserve de cet avis. *Remplacée par Q-SD-22, Q-SD-23 et REV-EQ-1 (2026-10-20) pour le serveur fourni ; la partie connecteur reste.* |

Réponses données dans la conversation le 20 octobre 2026 (`DECISIONS_A_PRENDRE.md` §9) :

| Code | Décision |
|---|---|
| Q-RO-SH | (a) : un rédacteur de réunion à portée partielle dont les rôles permettent de partager les enregistrements du projet partage la transcription ou l'audio de sa réunion, demande l'autorisation, arrête le partage et en supprime les copies, selon ses rôles ; le partage reste soumis à l'autorisation du responsable de l'espace. Un compte dont les rôles ne permettent pas ce partage reste refusé. |
| Q-DES-DOC | (b) : sur un document lié à une action où elle est désignée, une personne qui a le droit de modifier cette action modifie les champs et l'état du document et en dépose ou régénère une nouvelle version, sans l'archiver ni le supprimer ; les versions précédentes restent. *Le mot « régénère » est remplacé par REV-DO-3 (b) (2026-10-20) : déposer oui ; régénérer seulement si l'on voit tout ce que le modèle reprend (REV-DR-8) ; jamais archiver.* |
| UC08-PERIMETRE | Tout garder : le périmètre de la fiche `uc08-visibilite` (sécurité et lecture seule, personnes désignées avec les trois modes, écrans) est construit en entier, dans l'ordre prévu (sécurité d'abord), sans report après la première version. **Remplacée pour la première version par UC08-SIMPLIFIER** (décision du propriétaire dans la session UC08, 2026-10-20 ; section « Visibilité selon les droits » ci-dessous) ; texte d'origine gardé. |

## Arbitrages du propriétaire — sessions de domaine (à partir du 2026-10-20)

Depuis le 2026-10-20, chaque domaine a sa session Cloud, qui pose elle-même ses questions au propriétaire (choix du propriétaire) et
inscrit ses réponses **dans sa seule section** ci-dessous, mot pour mot, avec la date. La coordination les relit à l'intégration.

### Connecteurs (session `CF`, branche `claude/chantier-cf-connecteurs`)

| Code | Date | Décision |
|---|---|---|
| Q-CF-F | 2026-10-20 | Question : suite de CF1a après trois tours de relecture de la fiche (plan d'essais refusé deux fois). Réponse du propriétaire, mot pour mot : « Construire, corriger en route (Recommandé) » — option décrite : « Je construis CF1a et je corrige ces quatre essais et le défaut du quota pendant la construction. La relecture hostile du code vérifie que chaque essai échoue bien quand on injecte son défaut. Rien n'est livré à la coordination sans cette preuve. » |

### Synchronisation des documents (session `SD`, branche `claude/chantier-sd-documents`)

| Code | Date | Décision |
|---|---|---|
| Q-SD-18 | 2026-10-20 | Question (cas (ii) de la fiche `sync-documents`, après T12b : verdicts ONLYOFFICE et Collabora « non établi » sur un point courant) : « Serveur de coédition fourni (ONLYOFFICE et Collabora) : on n'a pas pu vérifier qu'aucun des deux fonctionne sur un PC Windows 10 ou 11 ordinaire qui héberge le point d'équipe. […] Que fait-on maintenant ? » Réponse du propriétaire, mot pour mot : « Décider sans essai ». (Note de la session : la question voulait dire « on n'a pu vérifier ni que l'un ni que l'autre fonctionne » ; la tournure « qu'aucun des deux » était maladroite.) Effet : pas d'essai préalable exigé avant de décider ; la décision suivante (Q-SD-19) vaut sur des faits non vérifiés par un essai. *Remplacée par REV-EQ-1 (2026-10-20) : sans objet, aucun serveur fourni.* |
| Q-SD-19 | 2026-10-20 | Question : « Si l'essai confirme qu'il faut un administrateur du PC (pour ONLYOFFICE, ou pour activer WSL 2 pour Collabora), que préférez-vous pour chaque serveur ? » Réponse du propriétaire, mot pour mot : « Garder les deux, condition affichée (Recommandé) » (option décrite : « Les deux restent au choix ; l'écran explique l'action à faire une fois par un administrateur et refuse l'installation tant qu'elle n'est pas faite. Reste gratuit. »). Lecture de la session, à confirmer au besoin : ONLYOFFICE et Collabora restent tous deux au choix de l'administrateur ; T13s-O et T13s-C peuvent être conçues avec une condition affichée (droits d'administrateur, WSL 2, virtualisation) ; l'avis juridique reste une condition humaine de T13 et T13s ; le cas (iv) (forme hors installateur) et le cas (v) (voie des correctifs) ne sont pas tranchés par cette réponse. *Remplacée par REV-EQ-1 (2026-10-20) : sans objet, aucun serveur fourni.* |
| Q-SD-20 | 2026-10-20 | Question de suivi de Q-SD-19 : « Précision sur votre choix « garder les deux serveurs, condition affichée ». Pour ONLYOFFICE installé sur un PC Windows, il faut un compte administrateur du PC non pas une seule fois, mais à l'installation ET à chaque mise à jour du serveur. Exemple : chaque fois qu'une correction de sécurité d'ONLYOFFICE sort, Mme Martin doit appeler le service informatique pour qu'un administrateur l'installe. Que préférez-vous ? » Réponse du propriétaire, mot pour mot : « Le garder, dire « à chaque mise à jour » (Recommandé) » (option décrite : « ONLYOFFICE reste au choix ; l'écran dit clairement qu'il faut un administrateur à l'installation et à chaque mise à jour, et l'administrateur choisit en connaissance de cause. »). *Remplacée par REV-EQ-1 (2026-10-20) : sans objet, aucun serveur fourni.* |
| Q-SD-21 | 2026-10-20 | Question : « Les versions gratuites des deux serveurs sont limitées par leurs éditeurs : ONLYOFFICE recommande au plus 20 utilisateurs connectés en même temps ; la version gratuite de Collabora est présentée comme faite « pour un usage domestique » (on a vu citer 10 documents et 20 connexions à la fois, non vérifié). Exemple : une équipe de 25 personnes qui ouvre toutes le compte rendu en réunion pourrait ne pas pouvoir s'y connecter en même temps. Que préférez-vous ? » Réponse du propriétaire, mot pour mot : « Fournir les deux, limites affichées (Recommandé) » (option décrite : « Les deux restent fournis gratuitement ; leurs limites sont écrites à l'écran de l'administrateur au moment du choix ; une organisation qui en a besoin branche une version payante ou son propre serveur par le connecteur. »). *Remplacée par REV-EQ-1 (2026-10-20) : sans objet, aucun serveur fourni.* |
| — | 2026-10-20 | Texte complet de la question de Q-SD-18 (abrégé « […] » plus haut), pour mémoire : « Serveur de coédition fourni (ONLYOFFICE et Collabora) : on n'a pas pu vérifier qu'aucun des deux fonctionne sur un PC Windows 10 ou 11 ordinaire qui héberge le point d'équipe. Ce qu'on sait : ONLYOFFICE demande un compte administrateur du PC à l'installation et à chaque mise à jour ; Collabora n'existe pas pour Windows et passe par le « Linux intégré à Windows » (WSL 2), qu'un administrateur doit activer une fois. Exemple : Mme Martin installe Project OS sur son PC de bureau sans être administratrice ; elle ne pourrait installer aucun des deux serveurs seule. Que fait-on maintenant ? » Elle ne parlait pas des limites des versions gratuites, d'où Q-SD-21. |
| Q-SD-22 | 2026-10-20 | Déclaration du propriétaire (après explication de l'avis juridique attendu pour le serveur fourni), mot pour mot : « Là, on complexifie trop le développement. Ce qu'il faut, c'est qu'on puisse avoir juste un connecteur vers des outils qui permettent la coédition. Et à partir de là, c'est l'utilisateur qui met en place son propre serveur ou autre et qui réalise juste la connexion de l'application au serveur. » Lecture de la session SD, à confirmer par le propriétaire au besoin : (1) **aucun serveur de coédition n'est fourni** avec Project OS ; remplace la partie « serveur fourni » de Q-SD-17 (lecture (1)) et rend sans objet Q-SD-18 à Q-SD-21 (choix entre ONLYOFFICE et Collabora, conditions et limites affichées) ; la tranche `sd-T13s` est retirée ; (2) **seul le connecteur** vers un outil de coédition que l'utilisateur ou son organisation met en place lui-même est construit (tranche `sd-T13`, Q-SD-17 lecture (2)) ; (3) Microsoft 365 reste un outil possible à vérifier (Q-SD-17 lecture (3), tranche `sd-T13m`) ; (4) l'évaluation T12b (`docs/conception/COEDITION_SERVEUR_FOURNI.md`) reste comme information, sans construction ; les questions juridiques propres à la diffusion d'un serveur (rangée n° 18 de `docs/juridique/POINTS_A_VALIDER_LICENCE.md`) deviennent sans objet pour le produit, sauf celle du lien entre le connecteur et un serveur AGPL (note T12, §5), qui reste à l'avis juridique pour T13. |
| Q-SD-23 | 2026-10-20 | Précision du propriétaire sur Q-SD-22, mot pour mot : « Ce que ProjectOS permet est par contre de proposer les solutions, de proposer une procédure pour pouvoir réaliser cette connexion, c'est tout. Ou avoir déjà un connecteur déjà développé, ou juste l'utilisateur à rentrer les données exactes avec la petite procédure qui lui permet de trouver les données, où trouver les données. » Lecture de la session SD, à confirmer par le propriétaire au besoin : Project OS (1) **présente les solutions** de coédition compatibles (par exemple ONLYOFFICE Docs, Collabora Online, Microsoft 365 si T13m le confirme), sans en installer aucune ; (2) livre **un connecteur déjà développé** par solution (tranche `sd-T13`, adaptateurs `onlyoffice-docs` et `collabora-wopi` ; Microsoft 365 par `sd-T13m`) ; (3) l'utilisateur n'a qu'à **saisir les données exactes** de son serveur (adresse, secret ou jeton selon la solution) dans un écran de réglage ; (4) une **courte procédure** affichée à côté de chaque champ lui dit **où trouver chaque donnée** (exemple : « l'adresse est celle que vous ouvrez dans le navigateur pour votre serveur ONLYOFFICE ; le secret JWT se trouve dans le fichier de configuration local.json de ce serveur, rubrique services.CoAuthoring.secret »), et un guide d'utilisation donne la procédure complète de connexion. Rien d'autre : aucune installation ni administration du serveur par Project OS. |
| Q-SD-24 | 2026-10-23 | Question (fiche `sync-documents` v18.1, tranche `sd-FUITE-PC`, §4.3 point 30, relevée par la relecture hostile) : « Sur un PC partagé par plusieurs personnes, un document de l'équipe a été modifié directement dans Word, sans passer par Project OS. Le logiciel ne peut pas savoir qui a tapé. Exemple : Olga et Marc utilisent le même PC ; le compte rendu a changé, mais personne ne l'a ouvert depuis Project OS. Que doit faire Project OS ? » Réponse du propriétaire, mot pour mot : « Ne rien enregistrer seul, demander (Recommandé) » (option décrite : « Project OS signale « document modifié hors du logiciel, auteur inconnu » et n'enregistre rien tout seul. Une personne qui a le droit de modifier peut choisir « Enregistrer comme nouvelle version » : la version est alors à son nom, avec la mention « modification faite hors du logiciel ». »). |

### Visibilité selon les droits (session `UC08`, branche `claude/chantier-uc08-visibilite`)

| Code | Date | Décision |
|---|---|---|
| UC08-RJ-TOUS (I-n) | 2026-10-20 | Question : « Max lit tout le projet « Travaux », mais n'a le droit de modifier que les réunions. Lors du comité du 12 mars, une action a été proposée et Max veut la rejeter. […] Faut-il le lui permettre ? » Réponse : « Oui, pour tous (Recommandé) » : toute personne qui peut modifier une réunion peut en rejeter les propositions, qu'elle lise tout le projet (Max) ou seulement une partie (Rémi) ; l'acceptation ne change pas. |
| UC08-TEST-ASSIST (I-j) | 2026-10-20 | Question : « […] un bouton « Tester la connexion » d'un assistant, réglé pour tout l'espace de travail : il n'envoie aucune donnée d'aucun projet. Faut-il le laisser à Rémi, selon ses rôles dans l'espace ? » Réponse : « Oui, il reste permis (Recommandé) » : le test ne touche aucun projet ; la lecture seule du projet ne s'applique pas ; Rémi le garde si ses rôles dans l'espace le permettent. |
| UC08-TRANSCRIRE (I-l) | 2026-10-20 | Question : « Rémi a enregistré l'audio du comité du 12 mars et veut le transcrire en texte. […] Faut-il traiter la transcription comme une écriture normale de sa réunion, qu'il garde ? » Réponse : « Oui, il transcrit (Recommandé) » : transcrire fait partie de « tenir » sa réunion (Q-RO) ; selon ses rôles ; le service de transcription reste celui de l'espace. |
| UC08-MOI-PARTIEL (I-i) | 2026-10-20 | Question : « Carla a le droit de lire le projet « Travaux », mais seulement les éléments où elle est nommée (règle « @moi »). […] Faut-il compter Carla parmi eux ? » Réponse : « Oui, lecture seule (Recommandé) » : Carla est en lecture seule, sauf les exceptions déjà décidées (actions où elle est désignée, ses réunions). *Remplacée par REV-DR-9 et REV-DR-10 (2026-10-20).* |
| UC08-RELIRE-DOC | 2026-10-20 | Question : « Zoé est responsable de l'action « Rédiger le cahier des charges », liée au document « CDC ». […] Un bandeau dit « Le fichier a été modifié hors de l'application » avec un bouton « Enregistrer comme nouvelle version ». Faut-il lui permettre ce bouton ? » Réponse : « Oui, c'est un dépôt (Recommandé) » : le bouton enregistre une nouvelle version ; les précédentes restent ; même résultat qu'un dépôt de version. |
| UC08-REGEN | 2026-10-20 | Question : « Zoé ne lit que les « notes » du projet « Travaux ». […] une régénération remplit le document avec TOUS les éléments du projet, y compris ceux que Zoé ne voit pas […]. Que faire ? » Réponse du propriétaire, mot pour mot : « si elle doit généré le CDC faut bien qu'elle puisse voir tous les éléments car sinon il serait incomplet par contre si on demande a une personne de remplir qu'une partie du cdc il faut qu'elle voit que la partie qui la concerne ». Reformulation reposée, réponse mot pour mot : « celui qui génère le CDC complet doit tout voir, et celui qui ne remplit qu'une partie ne voit que sa partie ». Question suivante (quand construire le remplissage d'une partie du CDC) : « Maintenant, dans cette fiche ». **Revu aussitôt par UC08-SIMPLIFIER** (ci-dessous) : le remplissage partiel est reporté après la première version. |
| UC08-RO-IMPORT | 2026-10-20 | Question : « Carla ne lit qu'une partie du projet « Travaux » : elle y est donc en lecture seule (décisions D-UC08-2 et Q-PART). Mais une autre session a fait décider (SEC-3) qu'un tel compte peut importer un fichier pour mettre à jour les éléments qu'il voit, et les connecteurs (par exemple une synchronisation avec un tableur) supposent qu'il peut les lancer. Pour Carla, qu'est-ce qui l'emporte ? » Réponse : « La lecture seule (Recommandé) » : sur ce projet, Carla ne peut ni importer un fichier ni lancer un connecteur ; la règle de SEC-3 reste vraie pour les autres comptes (à transmettre aux sessions SEC et CF par la coordination). *Remplacée par REV-DR-9 et REV-DR-11 (2026-10-20) : ligne « Importer et connecteurs ».* |
| UC08-DESIGNE-LIT | 2026-10-20 | Question : « Zoé est désignée responsable de l'action « Commander les matériaux », mais ses droits ne lui permettent pas d'ouvrir cette action (elle ne lit que les réunions). Aujourd'hui, si elle modifie l'état de l'action, le logiciel lui renvoie l'action entière, description comprise : elle lit ce qu'elle ne devrait pas lire. Que faire en première version ? » Réponse : « Il faut pouvoir la lire (Recommandé) » : Zoé ne modifie l'action où elle est désignée que si ses droits lui permettent aussi de la lire ; sinon l'administrateur lui donne la lecture (par exemple la règle « @moi ») ; aucune fuite. |
| UC08-E1-LIRE (Q-E1) | 2026-10-20 | Question : « Wil a le droit de modifier les actions du projet « Travaux », mais pas de les lire (c'est réglable dans les rôles). Quand il change le titre d'une action, le logiciel lui renvoie l'action entière, description comprise : il lit ce qu'il ne devrait pas lire. Que faire en première version ? » Réponse : « Lire pour modifier (Recommandé) » : même règle que pour Zoé, on ne modifie que ce qu'on peut lire ; Wil est refusé tant que ses rôles ne lui donnent pas aussi la lecture ; aucune fuite, une petite tranche de plus. |
| UC08-V18-SUITE | 2026-10-23 | Question : « La relecture de la fiche v18 confirme la partie « fuites », mais refuse la proposition de grille : par exemple, avec le modèle Secrétaire, la liste des éléments montrerait aussi les actions secrètes, et l'historique du projet montre tout à qui le voit. Comment continuer ? » Réponse : « Fuites d'abord + un tour (Recommandé) » — option décrite : « Je construis tout de suite les fuites déjà validées (LIRE, et la fuite de l'historique), et je corrige la proposition de grille avec un tour de relecture de plus. Aucune grille n'est construite avant que la relecture l'approuve et que la coordination valide le format. » |
| UC08-SIMPLIFIER | 2026-10-20 | Le propriétaire, de lui-même : « j'ai l'impression qu'on va beaucoup trop loin dans la gestion des droits ? ». Question : « Pour la gestion des droits, quelle ambition pour la première version ? » Réponse : « Simplifier (Recommandé) » — option décrite : « Je bouche toutes les fuites (sécurité). Un compte qui ne lit qu'une partie d'un projet est en lecture seule, avec une seule exception : modifier les champs et l'état de l'action où il est désigné. Je reporte après la première version : les écritures de réunion de Rémi, le partage d'enregistrements, les documents liés, les trois modes de désignation et le remplissage partiel du CDC. Environ la moitié des tranches en moins. » Change, pour la première version, UC08-PERIMETRE (« tout garder ») ; les décisions Q-RO (b), Q-RO-IA, Q-RO-SH, Q-DES-DOC, UC08-RELIRE-DOC et le mode « lecture + modification » de Q-DES-W restent acquises pour la suite, non construites en première version (à relire par la coordination). *Cœur (lecture seule du lecteur partiel avec une exception, liste des reports) remplacé par REV-DR-9 et REV-DR-10 (2026-10-20) ; « boucher toutes les fuites » reste valable, en priorité (REV-DR-7).* |

### Fuites restantes des modules (session `SEC`, branche `claude/chantier-sec-fuites-modules`)

| Code | Date | Décision |
|---|---|---|
| SEC-1 | 2026-10-20 | Question : un compte qui ne voit qu'une partie des objets importe un fichier ; une ligne « ACT-7 » est refusée si ACT-7 existe mais lui est caché, proposée en création si ACT-7 n'existe pas (indice d'existence). Réponse du propriétaire, mot pour mot : « Je comprend pas mais il ne faut pas de doublon ou de perte de données ». **Interprétation de la session (à confirmer par le propriétaire)** : l'option « comme s'ils n'existaient pas » est écartée (elle crée un second objet quand la ligne visait ACT-7) ; retenue : pour un compte partiel, toute référence qu'il ne lit pas, cachée ou inexistante, est refusée avec le même message, sans rien créer ni modifier ; le fichier source n'est pas touché, la ligne peut être reprise par un compte qui lit l'objet. |
| SEC-2 | 2026-10-20 | Question : que doit voir, dans le journal d'activité des extensions, un compte qui lit le module mais pas tous les objets ? Réponse du propriétaire, mot pour mot : « Masquer ce qu'il ne lit pas (Recommandé) » — il voit toutes les exécutions (date, extension, statut) ; pour une exécution qui a touché un objet ou un projet qu'il ne lit pas, cibles, écritures et message libre sont remplacés par une mention neutre. |
| SEC-3 | 2026-10-20 | Question (suite de SEC-1, après relecture) : une ligne sans référence porte le titre d'un objet caché au compte ; la refuser révèle l'objet, la créer fait un doublon. Option recommandée : « Pas de création par import » — pour un compte partiel, l'import ne fait que mettre à jour les objets qu'il voit ; toute ligne qui créerait un objet est refusée avec le même message ; il crée ses objets à l'écran, ou un compte qui voit tout fait l'import complet. Réponse du propriétaire, mot pour mot : « Pas de création par import (Recommandé) ». Confirme du même coup l'interprétation de SEC-1 (aucune création ni doublon pour un compte partiel). *Remplacée par REV-DR-11 (2026-10-20) : règle par domaine.* |
| SEC-4 | 2026-10-20 | Question : l'import d'un dossier de documents (Word, PDF…) dans un projet peut créer, pour un compte qui ne voit qu'une partie des objets, une note de même nom qu'une note cachée (doublon) ; même règle que SEC-3 ? Option recommandée : « Même règle » — pour ce compte, l'import d'un dossier ne fait que rattacher les fichiers aux documents qu'il voit ; un fichier qui créerait un document est refusé avec le même message. Réponse du propriétaire, mot pour mot : « Même règle (Recommandé) ». *Remplacée en partie par REV-DR-11 et REV-DO-3 (c) (2026-10-20) : règle par domaine ; le sens de « rattacher » reste à confirmer.* |
| SEC-5 | 2026-10-23 | Question : le Journal de l'espace contient des événements sans projet (création d'un compte, changement de rôle, réglages, méthodes installées) ; un compte non administrateur qui a le droit de lire le Journal doit-il les voir ? Réponse du propriétaire, mot pour mot : « Administrateur seul (Recommandé) » — les événements sans projet ne sont montrés qu'à l'administrateur ; les autres voient seulement les événements des projets et des éléments qu'ils voient. |
| SEC-6 | 2026-10-23 | Question : sous Windows ou macOS (extensions à code désactivées, REV-IA-5 a), que faire d'un paquet qui mélange contenu (méthode, modèles) et code ? Réponse du propriétaire, mot pour mot : « Refuser le paquet entier (Recommandé) » — message clair : ce paquet contient du code, désactivé sous Windows ; les paquets de contenu seul restent utilisables ; rien n'est installé à moitié. |
| SEC-7 | 2026-10-23 | Question : dans SEC-4, que veut dire « rattacher » un fichier à un document que le compte voit déjà ? Réponse du propriétaire, mot pour mot : « Déjà présent, ignoré (Recommandé) » — le fichier est signalé déjà présent et n'est pas importé ; le document existant ne change pas. |
| SEC-8 | 2026-10-24 | Question : la correction du portefeuille (totaux faux et noms cachés supprimés pour un compte qui ne voit pas tout) le rend lent (jusqu'à 5 s au lieu d'un quart de seconde pour un compte à nombreuses permissions) tant qu'une petite correction du module des droits (autre session) n'est pas faite. Options : « Intégrer tout de suite (Recommandé) » (fuite fermée maintenant, lenteur écrite comme limite, administrateur et mode individuel non ralentis) ; « Attendre la correction ». Réponse du propriétaire, mot pour mot : « Intégrer tout de suite (Recommandé) ». |
| SEC-9 | 2026-10-24 | Question : l'aperçu d'import doit-il afficher le nom d'un projet que le compte voit dans la liste des projets sans pouvoir l'ouvrir ? Options : « Afficher le nom (Recommandé) » (il le connaît déjà par la liste) ; « Le masquer ». Réponse du propriétaire, mot pour mot : « Afficher le nom (Recommandé) ». |

### Studio et méthodes complètes (session `STU`, branche `claude/chantier-stu-studio-methodes`)

Reportées par la coordination le 2026-10-23 (demande STU-11), d'après l'annexe A de la fiche `docs/chantiers/STU-studio-methodes.md`
(v3.1) : questions posées par la session STU le 2026-10-23 avec l'outil de question à choix, options recommandées en premier.

| Code | Date | Décision |
|---|---|---|
| Q-STU-1 | 2026-10-23 | Question : « ITIL, PRINCE2 et PMBOK sont des marques déposées. En attendant l'avis d'un juriste, quel nom affiche-t-on pour les méthodes fournies ? » — options : « Noms neutres (Recommandé) », « Mention tout de suite » (« Ex. « Gestion par étapes (inspirée de PRINCE2®, marque de PeopleCert, non affiliée) ». Plus parlant, mais risque juridique tant que l'avis manque. »), « Prendre une licence ». Réponse du propriétaire : « Mention tout de suite ». Effet : écart au plan de reprise (`PLAN_REPRISE_2026-10-20.md`, avis juridique « avant construction ») ; la construction n'attend pas l'avis, la question juridique reste posée (rangée n° 20 de `docs/juridique/POINTS_A_VALIDER_LICENCE.md`). |
| Q-STU-2 | 2026-10-23 | Question : « Quelles méthodes complètes faut-il fournir ? (toutes avec actions, décisions, réunions, documents, risques, budget, charge, phases et jalons) » — options : « Les huit (Recommandé) », « Seulement les 4 citées », « Les 4 citées + Kanban et V ». Réponse du propriétaire : « Les huit (Recommandé) ». |
| Q-STU-3 | 2026-10-23 | Question : « Le 27 septembre, vous aviez demandé qu'aucun seuil ne soit figé dans les méthodes fournies. Les nouvelles méthodes complètes peuvent-elles contenir des valeurs d'exemple (échelles des risques, alerte budget à 90 %, charge en jours) ? » — options : « Oui, marquées exemple (Recommandé) », « Non, modules vides ». Réponse du propriétaire : « Oui, marquées exemple (Recommandé) ». Effet : dérogation à R-06 pour les seules méthodes prêtes à l'emploi ; la Méthode simple reste sans valeur. |
| Q-STU-4 | 2026-10-23 | Question : « Pour être « opérationnel tout de suite » : à la création d'un projet, la méthode doit-elle proposer quelques éléments de départ (ex. « Rédiger la charte de projet », « Réunion de lancement ») ? » — options : « Oui, décochables (Recommandé) », « Non ». Réponse du propriétaire : « Oui, décochables (Recommandé) ». |
| Q-STU-5 | 2026-10-23 | Question : « Le 20 octobre vous avez acté « un seul type de réunion fourni, 3 exemples au Studio ». Une méthode complète (ex. Scrum) a naturellement plusieurs réunions (planification, point quotidien, revue, rétrospective). Que fait-on pour les nouvelles méthodes ? » — options : « Types propres à chaque méthode (Recommandé) », « Un seul type partout ». Réponse du propriétaire : « Types propres à chaque méthode (Recommandé) ». Effet : précise REV-RE-5 c ; Méthode simple et Méthode par phases gardent leur type unique. |
| Q-STU-6 | 2026-10-23 | Question : « Les huit nouvelles méthodes : apparaissent-elles d'office dans tous les espaces (assistant de création avec 11 choix), ou l'administrateur les ajoute-t-il ? » — options : « D'office (Recommandé) », « Sur demande ». Réponse du propriétaire : « Sur demande ». |
| Q-STU-7 | 2026-10-23 | Question : « Le contenu de chaque méthode (types, états, prérequis des jalons, réunions, documents) contient des choix métier. Comment le valide-t-on avant de le livrer ? » — options : « Je relis une fiche par méthode (Recommandé) », « Relecture par l'IA suffit ». Réponse du propriétaire : « Relecture par l'IA suffit ». |

### Assistants (session `AP`, branche `claude/chantier-ap-assistants`)

| Code | Date | Décision |
|---|---|---|
| Q-AP-ADM | 2026-10-20 | Question : le refus de Q-RO-IA (« toute autre demande à l'assistant lui est refusée ») vaut-il aussi pour l'assistant Administration, qui ne lit aucune donnée de projet ? Question posée en entier : « Vous avez décidé (Q-RO-IA) qu'un rédacteur de réunion qui ne voit qu'une partie d'un projet peut demander à l'assistant d'extraire les actions de SA réunion, et que « toute autre demande à l'assistant lui est refusée ». Ce refus vaut-il aussi pour l'assistant Administration, qui ne lit aucune donnée de projet ? Exemple : Camille ne voit que la réunion « Comité du 5 » du projet Voirie. Elle ouvre l'assistant Administration et demande « comment ajouter un rôle à un compte ? ». Que doit faire l'application ? » Options : « Refuser (Recommandé) » — « Le refus est total : Camille ne peut utiliser que l'extraction des actions de sa réunion, et l'assistant Administration lui est refusé lui aussi. C'est la lecture littérale de votre décision et la plus prudente ; on pourra l'ouvrir plus tard. » ; « Autoriser » — « Le refus ne vise que les demandes sur le projet. Camille garde l'assistant Administration si ses rôles le lui permettent, puisqu'il ne lit aucune donnée du projet Voirie. » Réponse du propriétaire, mot pour mot : « Autoriser » — option retenue : « Le refus ne vise que les demandes sur le projet. Camille garde l'assistant Administration si ses rôles le lui permettent, puisqu'il ne lit aucune donnée du projet Voirie. » |
| Q-AP-1 | 2026-10-23 | Question posée : « Vous avez décidé que l'administrateur peut régler l'IA « une fois pour toute l'équipe », et que les clés d'API restent dans le coffre de chaque PC. Une clé ne passe donc jamais d'un PC à l'autre : il faut la saisir sur chaque PC. Exemple : Marc (administrateur) règle « Mistral » pour toute l'équipe ; sur son PC, Léa voit l'assistant prêt, mais sans clé. Qui saisit la clé sur le PC de Léa ? » Options : « Léa elle-même (Recommandé) » — « Toute personne qui a le droit « Utilisation de l'IA » colle sur son propre PC la clé d'une connexion réglée par Marc. Elle ne peut rien changer d'autre (adresse, modèle, données envoyées). Marc lui donne la clé hors du logiciel ; Bruno, sans ce droit, ne voit pas le champ. » ; « Marc seulement » — « Marc ouvre son compte sur chaque PC et y saisit la clé lui-même. Pour dix PC, Marc passe dix fois. » ; « Au choix de Marc » — « Marc décide connexion par connexion : par exemple, Léa saisit la clé de « Mistral », mais seul Marc saisit celle d'« Azure ». » Réponse du propriétaire, mot pour mot : « Léa elle-même (Recommandé) ». Lecture à confirmer avec Q-AP-2 : la réponse à Q-AP-2 dit que les clés ne dépendent pas du PC. |
| Q-AP-2 | 2026-10-23 | Question posée : « Le choix « pour toute l'équipe » ou « PC par PC » se fait-il connexion par connexion, ou une fois pour tout l'espace ? Et vaut-il aussi pour les données envoyées à l'IA (textes longs, personnes, montants) ? Exemple : Marc veut « Mistral » pour toute l'équipe, et Léa veut en plus le moteur local « Ollama » sur son seul PC. » Options : « Par connexion (Recommandé) » ; « Tout l'espace, connexions » ; « Tout l'espace, tout ». Réponse du propriétaire (texte libre), mot pour mot : « Le réglage ou les clé ne dépendent pas du pc mais du compte ou de l'espace ». Réponse qui modifie REV-IA-1 (« secrets dans le coffre de chaque PC ») : précision demandée au propriétaire (Q-AP-3). |
| Q-AP-3 | 2026-10-24 | Précision de Q-AP-2. Question posée : « Vous avez répondu que « le réglage ou les clés ne dépendent pas du PC mais du compte ou de l'espace ». Cela change votre décision du 20 octobre (« clés dans le coffre de chaque PC ») : la clé devra voyager, chiffrée, d'un PC à l'autre par le serveur de l'équipe. Exemple : Marc saisit la clé « Mistral » sur son PC. Que se passe-t-il pour Léa, qui ouvre l'application sur un autre PC ? » Options : « Choix de Marc (Recommandé) » — « Pour chaque connexion, Marc choisit : « clé de l'espace » (il la saisit une fois, tous ceux qui ont le droit « Utilisation de l'IA » s'en servent sur tous les PC) ou « clé de chaque compte » (Léa saisit sa propre clé une fois et la retrouve sur tout PC où elle ouvre son compte). C'est la lecture de « du compte ou de l'espace ». » ; « Toujours l'espace » ; « Toujours le compte » ; « Garder « chaque PC » ». Réponse du propriétaire, mot pour mot : « Choix de Marc (Recommandé) ». Effet : remplace, pour les clés, la partie « secrets dans le coffre de chaque PC » de REV-IA-1 ; Q-AP-1 (« Léa elle-même ») vaut pour le mode « clé de chaque compte ». |
| Q-AP-4 | 2026-10-24 | Question posée : « Avec la « clé de l'espace », la clé d'API est envoyée (chiffrée) sur chaque PC des personnes qui ont le droit « Utilisation de l'IA ». Si quelqu'un perd ce droit, son PC a déjà reçu la clé : on peut l'effacer au prochain contact, mais pas être sûr qu'elle n'a pas été copiée avant. Exemple : Marc retire le droit à Bruno, qui quitte le service. Que fait l'application ? » Options : « Avertir Marc (Recommandé) » ; « Arrêter la connexion ». Réponse du propriétaire (texte libre), mot pour mot : « Elle est supprime et surtout l'outil ne permet pas de mettre une clé api sur l'emplacement car il a perdu ces droits ». |
| Q-AP-5 | 2026-10-24 | Question posée : « Certains PC n'ont pas de coffre chiffré par le système (par exemple un Linux sans trousseau) : la clé y serait gardée moins bien protégée. Faut-il y envoyer la clé de l'espace ? Exemple : Léa travaille sur un PC Linux sans trousseau. » Options : « Non (Recommandé) » ; « Oui, avec un avertissement » — « Le PC reçoit la clé ; Marc voit dans la liste des PC lesquels la gardent sans coffre chiffré. » Réponse du propriétaire, mot pour mot : « Oui, avec un avertissement ». |
| Q-AP-6 | 2026-10-24 | Question posée : « Avec la « clé de l'espace », quand une personne reçoit le droit « Utilisation de l'IA » (ou ouvre l'application sur un nouveau PC), la clé doit lui être envoyée. Exemple : Marc donne le droit à Chloé, nouvelle arrivée. Comment Chloé reçoit-elle la clé ? » Options : « Automatiquement (Recommandé) » — « Dès que le PC d'un administrateur se connecte, la clé est envoyée chiffrée au PC de Chloé, sans geste de Marc. Chloé peut utiliser l'assistant quelques minutes après. » ; « Marc valide chaque PC ». Réponse du propriétaire, mot pour mot : « Automatiquement (Recommandé) ». |
| Q-AP-7 | 2026-10-24 | Question posée : « Les connexions de transcription par un service externe (l'audio d'une réunion envoyé à un service en ligne pour être mis en texte) ont aussi une clé d'API. Suivent-elles la même règle que les assistants (clé de l'espace ou de chaque compte, au choix de l'administrateur) ? Exemple : Marc règle une transcription « Whisper en ligne ». » Options : « Même règle (Recommandé) » — « Marc choisit aussi « clé de l'espace » ou « clé de chaque compte » pour la transcription ; une seule façon de faire pour toutes les clés d'IA. » ; « Rester sur chaque PC ». Réponse du propriétaire, mot pour mot : « Même règle (Recommandé) ». |
| Q-AP-8 | 2026-10-24 | Question posée : « Vous avez décidé que la ligne « Utilisation de l'IA » est ouverte par défaut à l'Administrateur et au Responsable de projet seulement. Aujourd'hui, les autres rôles par défaut (Contributeur, Lecteur…) ne peuvent pas envoyer, mais peuvent voir l'aperçu de ce qui serait envoyé et l'historique des envois. Exemple : Bruno est Contributeur. Que garde-t-il ? » Options : « Rien (Recommandé) » — « Bruno ne voit ni l'assistant, ni l'aperçu, ni l'historique. Un administrateur peut lui ouvrir la ligne dans son rôle s'il le souhaite. » ; « Garder l'aperçu ». Réponse du propriétaire, mot pour mot : « Rien (Recommandé) ». |

## Revue complète du propriétaire (2026-10-20)

Journal de la revue, réponses mot pour mot et lectures de la coordination : `docs/revue/REVUE_2026-10-20.md` ; préparations
et verdicts par ancienne décision : `docs/revue/droits-themes-2026-10-20.md`, `equipe-2026-10-20.md`, `domaine-A-2026-10-20.md`
à `domaine-F-2026-10-20.md`. Ces décisions priment sur les fiches de domaine en pause ; plan de reprise :
`docs/revue/PLAN_REPRISE_2026-10-20.md`. Les anciennes décisions remplacées ou reportées portent une mention en italique.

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
| D-CH-1 | Ce que Carla (vue partielle) peut modifier depuis son PC en v1 | « Ses éléments et réunions (Recommandé) » | `sd-ECRIT-COPIE-a`, `-b`, `-c` (dépôt d'un document lié compris) ; créer ou supprimer depuis une copie après la v1. 19 à 30 cycles. |
| D-CH-2 | Documents en équipe : que garde-t-on pour la sortie ? | « Version allégée (Recommandé) » | 77 à 117 cycles avant la sortie ; gros fichiers, modèles qui voyagent, packs, présence, coédition après (47 à 65). |
| D-CH-3 | Façons de démarrer le serveur commun sans le logiciel (plusieurs choix possibles) | « Kit d'installation (Recommandé) » (seul choix coché) | `sd-HEBERGE` avec le kit seul ; ni installation du service par le logiciel, ni démarrage à l'ouverture de session. 6 à 9 cycles. |
| D-CH-4 | Qui peut retirer un PC de l'équipe ? | « Admin et la personne (Recommandé) » | L'administrateur, et la personne pour ses propres PC (`sd-JETON-PC`, 4,5 à 7 cycles). |
| D-CH-5 | Carla peut-elle mettre le nom de Bruno à la place du sien sur une action qu'elle fait avancer ? | « Oui, comme les autres champs (Recommandé) » | « Faire avancer » comprend les personnes nommées ; avertissement à l'écran ; historique gardé ; aucun droit par champ. |

Chiffrage de SD (`docs/conception/propositions-2026-10-17/sync-documents-chiffrage-2026-10-23.md`) **validé** par ces réponses
(plan de reprise, (e) 4) : avant la sortie, options retenues, environ 117,5 à 183,5 cycles [H], à recalculer par SD avec D-CH-3
réduit au kit.

### Recadrage du propriétaire (2026-10-25)

Détail et lecture de la coordination : `docs/revue/RECADRAGE_2026-10-25.md`. Réponses mot pour mot dans ce fichier (RC-1 à RC-7).
En bref : arrêt général maintenu ; grille des droits, équipe complète (SD) et connecteurs par familles (CF) en pause ; droits réduits
aux chefs de projet (relais en modification ou lecture) et au PMO ou à la DSI en lecture ; ProjectOS prépare la communication à
copier-coller au lieu de diffuser ; accès à ses projets depuis n'importe quel PC avec son compte.
