# Annexe — états des cas d’usage repris par le guide

Source : `docs/STATUS.md` au commit `094a86e4` (colonne « État », recopiée sans la modifier). La colonne « Mention du
guide » traduit cet état selon la légende du [sommaire](README.md). « Windows non vérifié » vaut pour **toutes** les
lignes, sauf mention datée contraire. Les parcours automatiques (option B de la recette) ont été exécutés **une fois** sur Windows 10 par le propriétaire le 2026-09-30, sur la base `09cba6d` avec des corrections locales depuis intégrées (76 e2e réussis sur les sources et sur l’application installée ; rapport du propriétaire, non rejoué par la coordination). Une **recette d’agent** du 2026-10-07 sur l’assemblage `afef7f9` a exercé sous Windows la suite qualité (36 réussis, 1 ignoré attendu, 0 échec) et les parcours d’équipe avec coffre réel DPAPI — inscription du poste, épinglage HTTPS dans l’assistant Rejoindre une équipe, panneau d’extension avec accord du poste (rapport local `rapports\q-afef7f9e\rapport.txt`, hors dépôt) ; les lignes concernées le précisent. La **recette humaine** (option A : Word, micro réel, coffre de Windows…) n’est **pas faite**, et les autres apports restent non vérifiés sous Windows. `STATUS.md` garde donc la mention « Windows non vérifié ».

| UC | Intitulé | État dans `STATUS.md` | Mention du guide | Chapitre |
|---|---|---|---|---|
| UC-01 | Installer et lancer | vérifié (Linux) | Lancement vérifié sous Linux ; installateur Windows construit, **Windows non vérifié** | [1](01-installer-demarrer.md) |
| UC-02 | Espace local | vérifié (Linux) | Vérifié sous Linux | [2](02-espace-sauvegarde.md) |
| UC-03 | Sauvegarde, export, restauration | vérifié (Linux) | Vérifié sous Linux ; export et sauvegarde contiennent les données de tous les comptes (limite écrite au chapitre 2, écart EC-61) | [2](02-espace-sauvegarde.md) |
| UC-04 | Choisir une méthode | vérifié (Linux) | Vérifié sous Linux | [1](01-installer-demarrer.md) |
| UC-05 | Créer un projet guidé/expert | vérifié (Linux) | Vérifié sous Linux (aide contextuelle minimale) | [1](01-installer-demarrer.md), [4](04-projets-vues.md) |
| UC-06 | Importer un projet | vérifié (Linux) pour CSV et XLSX ; `.vcf`, `.mpx`, XML de projet, Access `.mdb`/`.accdb` et ODB (Linux Debian 13 seulement) intégrés ; `.mpp` binaire non pris en charge, dit clairement (pièce et assistant d’import, vérifié Linux) | Vérifié sous Linux ; `.vcf`, `.mpx`, XML de projet, Access et ODB intégrés (ODB : Linux Debian 13 seulement) ; UTF-16 lu (avec BOM, ou sans BOM au motif net), prouvé hors e2e | [10](10-import.md) |
| UC-07 | Objets, champs, relations | vérifié (Linux) | Vérifié sous Linux | [3](03-methodes-studio.md) |
| UC-08 | Formulaires, vues, tableaux de bord | vérifié (Linux), hors visibilité réglée par vue ou par champ | Vérifié sous Linux (formulaires, vues, tableaux de bord). Limites décidées le 2026-10-18 (D-UC08-2, D-UC08-5, D-UC08-6, D-UC08-7, D-UC08-8, D-UC08-ACC, `DECISIONS.md`, 2026-10-18 ; précisées le 2026-10-19 par Q-RO, Q-PART, Q-DES, Q-VIS, Q-COPY, Q-ACC-W, Q-RO-IA, Q-DES-W, `DECISIONS.md`, 2026-10-19) : droits par champ non prévus pour l’instant (un compte qui lit un élément en lit tous les champs ; un compte qui peut le modifier peut en modifier tous les champs, sauf les champs calculés) ; vue réservée à des rôles non prévue pour l’instant (le masquage d’une vue dont aucun type n’est lisible : conçu, non disponible ; une capacité « voir la vue » pourra s’ajouter plus tard) ; compte rendu d’une réunion : tout lecteur qui voit le compte rendu le voit en entier ; il nomme les éléments (référence, titre et faits clés — responsable, échéance, date — au moment de la préparation), y compris ceux que ce lecteur ne peut pas lire ; le titre d’un élément repris à l’ordre du jour ou visé par une proposition reste visible au lecteur de la réunion, sans ouvrir l’élément sauf s’il y est désigné (D-UC08-8) ; « Préparer le compte rendu » reste ouvert à tout rédacteur de la réunion, qui peut relire le titre et les faits clés actuels d’éléments qu’il ne lit pas ; lecture seule du lecteur partiel : conçu, non disponible sur le poste qui détient le projet, où le noyau doit l’imposer à un compte de portée partielle au sens du code (lecture limitée à un type ou à des objets, sans « Lire un projet »), sauf sur les actions où il est désigné (D-UC08-2, Q-PART) ; la copie partielle reçue sur un autre poste est déjà en lecture seule (vérifié sous Linux, e2e `copie-partielle.spec.ts`, vert sur l’application assemblée, CH-93) ; un rédacteur de réunion à portée partielle garde les écritures de sa réunion selon ses rôles, ce qui reste permis, sauf le rejet d’une proposition pour un rédacteur limité aux réunions (Q-RO) ; ce rejet, décidé par Q-RO : conçu, non disponible ; refus de l’acceptation d’une proposition : conçu, non disponible ; ce rédacteur peut faire extraire par l’assistant les actions de la transcription de sa réunion et publier ces propositions selon ses rôles, ce qui reste permis (Q-RO-IA) ; refus de l’acceptation de ces propositions et de toute autre demande à l’assistant : conçu, non disponible ; sur une action où il est désigné, un compte de portée partielle en modifie les champs et en change l’état selon ses rôles, ce qui reste permis (Q-DES-W) ; refus de la supprimer et de créer un élément : conçu, non disponible ; accès des personnes désignées : conçu, non disponible (est désignée une personne citée dans tout champ « personne » d’un élément de type action, Q-DES ; en mode « demande d’accès », elle voit dans « Mon travail » la référence et le titre de l’action avec la demande, Q-VIS ; l’action ouverte lui est copiée sur son poste en lecture seule, Q-COPY ; elle ne la modifie pas depuis une copie partielle mais depuis un poste qui détient le projet, Q-ACC-W ; en mode « lecture et modification », elle en modifie les champs et en change l’état, sans la supprimer ni créer d’élément, Q-DES-W) ; réserves : Windows non vérifié, deux postes non vérifiés, recette humaine non faite | [3](03-methodes-studio.md), [4](04-projets-vues.md) |
| UC-09 | Phases, livrables, jalons, rôles | vérifié (Linux), rôles de projet compris | Vérifié sous Linux, rôles de projet compris | [5](05-phases-jalons.md) |
| UC-10 | États et transitions | vérifié (Linux), condition « objets liés » comprise | Vérifié sous Linux, condition « objets liés » comprise | [3](03-methodes-studio.md) |
| UC-11 | Règles, calculs, dérogations | vérifié (Linux) | Vérifié sous Linux | [3](03-methodes-studio.md) |
| UC-12 | Simuler une méthode | vérifié (Linux) | Vérifié sous Linux | [3](03-methodes-studio.md) |
| UC-13 | Publier, versionner, importer | vérifié (Linux) | Vérifié sous Linux (packs d’éléments : intégrés sous réserves) | [3](03-methodes-studio.md) |
| UC-14 | Migration de méthode | vérifié (Linux) | Vérifié sous Linux | [3](03-methodes-studio.md) |
| UC-15 | Cockpit | vérifié (Linux) | Vérifié sous Linux | [4](04-projets-vues.md) |
| UC-16 | Actions multi-vues | vérifié (Linux) | Vérifié sous Linux (ouverture d’un export dans Excel ou Calc non vérifiée) | [4](04-projets-vues.md) |
| UC-17 | Risques | vérifié (Linux), sur méthode configurée | Vérifié sous Linux, **seulement avec une méthode qui l’active** | [6](06-risques-budget.md) |
| UC-18 | Budget, achats, ressources | vérifié (Linux), sur méthode configurée | Vérifié sous Linux, **seulement avec une méthode qui l’active** | [6](06-risques-budget.md) |
| UC-19 | Changement majeur | vérifié (Linux), coût dans les références compris | Vérifié sous Linux, coût dans les références compris | [5](05-phases-jalons.md) |
| UC-20 | Valider un jalon | vérifié (Linux) | Vérifié sous Linux | [5](05-phases-jalons.md) |
| UC-21 | Portefeuille | vérifié (Linux) | Vérifié sous Linux | [7](07-portefeuille.md) |
| UC-22 | Clôturer et archiver | vérifié (Linux), archivage du projet compris | Vérifié sous Linux (clôture, bilan, lecture seule, réouverture, archivage du projet) | [5](05-phases-jalons.md) |
| UC-23 | Modèles documentaires | vérifié (Linux) pour DOCX, ODT, bibliothèque générique et contenu actif ; autres formats partiels selon `docs/formats/MATRICE.md` ; Word non vérifié | Vérifié sous Linux ; ouverture dans Word non vérifiée | [8](08-documents-modeles.md) |
| UC-24 | Lier modèle et champs | vérifié (Linux) | Vérifié sous Linux | [8](08-documents-modeles.md) |
| UC-25 | Générer un document | vérifié (Linux) | Vérifié sous Linux | [8](08-documents-modeles.md) |
| UC-26 | Ouvrir avec un éditeur | vérifié (Linux) avec ouverture système simulée | Vérifié sous Linux avec une ouverture système simulée ; ouverture dans Word et LibreOffice à vérifier sur Windows | [8](08-documents-modeles.md) |
| UC-27 | Statut, version, recherche | vérifié (Linux) | Vérifié sous Linux | [8](08-documents-modeles.md) |
| UC-28 | Divergence documentaire | vérifié (Linux) pour DOCX, ODT, XLSX et ODS ; présentations : limite dite à l’écran (non prises en charge) | Vérifié sous Linux (DOCX, ODT, XLSX, ODS) ; présentations : l’écran dit que les valeurs ne sont pas relues, et pourquoi | [8](08-documents-modeles.md) |
| UC-29 | Préparer une réunion | vérifié (Linux) | Vérifié sous Linux | [9](09-reunions-enregistrements.md) |
| UC-30 | Tenir une réunion | vérifié (Linux) sans audio ; enregistrement et capture du micro intégrés (Linux et Windows hébergé, faux périphérique Chromium ; micro réel non vérifié) | Vérifié sous Linux sans audio ; enregistrement (import audio) intégré ; capture du micro **simulée seulement** | [9](09-reunions-enregistrements.md) |
| UC-31 | Transcrire | moteur externe vérifié (Linux, serveur simulé) ; moteur local : parcours vérifié (Linux) avec travailleur factice ; moteur réel sans essai reproductible | **Simulé seulement** (moteur externe sur serveur simulé ; moteur local embarqué avec travailleur factice) ; moteur réel sans essai reproductible | [9](09-reunions-enregistrements.md) |
| UC-32 | Compte rendu par type | vérifié (Linux), manuel | Vérifié sous Linux (rédaction manuelle) | [9](09-reunions-enregistrements.md) |
| UC-33 | Examiner les propositions | vérifié (Linux) | Vérifié sous Linux | [9](09-reunions-enregistrements.md) |
| UC-34 | Source, doublons, contradictions | vérifié (Linux) | Vérifié sous Linux | [9](09-reunions-enregistrements.md) |
| UC-35 | Intégrer les éléments validés | vérifié (Linux) | Vérifié sous Linux | [9](09-reunions-enregistrements.md) |
| UC-36 | Comptes, rôles, droits | vérifié (Linux) pour le périmètre réduit du recadrage du 2026-10-25 ; grille complète des droits et équipe complète (SD) en pause | Vérifié sous Linux pour le périmètre réduit (contrôle local, sans authentification) ; grille complète des droits et équipe complète en pause | [13](13-comptes-equipe.md) |
| UC-37 | Historique | vérifié (Linux) | Vérifié sous Linux | [14](14-historique.md) |
| UC-38 | Extensions | vérifié (Linux), code isolé compris (bac à sable réel, compte non root) | Extensions déclaratives vérifiées sous Linux ; code isolé intégré sous Linux, **non activé sous Windows ni macOS** ; vérification de sécurité X4 **non faite** (R-43 : essai X4-1 sur un poste de recette Linux autorisé) | [11](11-extensions.md) |
| UC-39 | Connecteurs | vérifié (Linux) | Connecteurs par fichiers vérifiés sous Linux ; connecteurs réseau **simulés seulement** | [12](12-connecteurs-assistants.md) |
| UC-40 | Fournisseurs | vérifié (Linux) sur serveur simulé | Vérifié sous Linux sur serveur simulé ; coffre réel et fournisseurs réels non vérifiés | [12](12-connecteurs-assistants.md) |
| UC-41 | Assistants IA | vérifié (Linux) sur serveur simulé | Vérifié sous Linux sur serveur simulé (fournisseurs réels non vérifiés) | [12](12-connecteurs-assistants.md) |
| UC-42 | Collaboration multi-postes | en développement (C1 à C4, C6 et C7 (a) à (c) intégrés ; C7 (d)(e) : écrans intégrés (MC30) ; C5 (fichiers par empreinte) : contrats et protocole intégrés, sans écran ni synchronisation des fichiers ; partage des enregistrements : contrat de K intégré (MC31), tables (migrations figées) et 16 gestionnaires de M intégrés (MC34, levée sous réserves), sans écran du partage (API seulement) ; dépôt, réception des copies et exécuteur de file de K intégrés (MC38), file encore jamais remplie par M dans le produit (MC37-KF-7) ; EC-56 fermé (MC31)) | **Non prouvé de bout en bout** pour l’utilisateur : **Rejoindre l’équipe** ouvre l’espace ; inscription du poste exercée sous Windows (coffre réel DPAPI, recette du 2026-10-07, deux instances isolées sur un même poste) ; deux postes physiques non essayés entre eux | [13](13-comptes-equipe.md) |

## Fonctions intégrées le 2026-09-30 au soir

Ces fonctions ont d’abord été signalées absentes de `STATUS.md` (demande S-2) ; la coordination les y a inscrites
(`2b62bbc`, réponse LIV-20260930-2345-S). États recopiés au commit `094a86e4` :

| Fonction | Chantier | État dans `STATUS.md` | Preuve à l’écran | Limites écrites | Chapitre |
|---|---|---|---|---|---|
| Messagerie IMAP/SMTP | M | ligne UC-39 (« vérifié (Linux) » pour la ligne ; messagerie sur serveurs simulés) | e2e `connectors-mail.spec.ts` : création du compte et refus sans coffre | Serveurs simulés ; TLS exigé, jamais essayé avec un vrai serveur ; OAuth, pièces jointes non faits | [12](12-connecteurs-assistants.md) |
| Connecteur CalDAV | M | ligne UC-39 (« vérifié (Linux) » pour la ligne ; CalDAV sur serveur simulé) | aucune | Serveur simulé ; aucun serveur réel | [12](12-connecteurs-assistants.md) |
| Assistant sur une réunion source | M | UC-41 « intégré (Linux) » (QA-04) | e2e `providers-meeting-source.spec.ts` | Serveur d’assistant simulé ; Ollama non vérifié | [12](12-connecteurs-assistants.md) |
| Point de synchronisation sur ce poste | O | UC-42 « C6 intégré » | e2e `hosting.spec.ts` ; parcours qualité `point-sur-ce-poste` exercé sous Windows (recette du 2026-10-07, coffre DPAPI) | Écoute sur ce poste par défaut ; conteneur, systemd réels et deux postes physiques non vérifiés | [13](13-comptes-equipe.md) |
| Mise en place de l’équipe, jetons, révocation | P | UC-42 « C7 (a) à (c) intégrés » | e2e `team-setup.spec.ts`, réussi sous Windows avec coffre réel DPAPI (recette du 2026-10-07) | **Rejoindre l’équipe** réussi jusqu’à l’ouverture de l’espace, y compris depuis l’accueil ; inscription du poste exercée sous Windows (coffre DPAPI) et épinglage HTTPS exercé ; deux postes physiques non essayés entre eux | [13](13-comptes-equipe.md) |
| Rôles de projet | R | UC-09 « rôles de projet intégrés (Linux) » | e2e `phase-roles.spec.ts` (sans capture) | Information seulement, aucun droit | [5](05-phases-jalons.md) |
| Coût dans les références | R | UC-19 « coût dans les références intégré (Linux) » | e2e `baselines-cost.spec.ts` | Seulement avec le module Finances configuré | [5](05-phases-jalons.md) |
| Formats d’import `.vcf`, `.mpx`, MSPDI | R | UC-06 « formats du lot R6 intégrés (Linux) » | e2e `imports-formats-extra.spec.ts` (MPX) | — | [10](10-import.md) |

## Parcours transversaux (`STATUS.md`)

| Parcours | État dans `STATUS.md` |
|---|---|
| 1. Sans IA | Étapes vérifiées sous Linux ; installation sur Windows et ouverture réelle dans Word non vérifiées |
| 2. Méthode personnalisée | Vérifié (Linux) |
| 3. Réunion assistée | Partiel : capture du micro sur source simulée, transcription et assistant sur serveur simulé ; parcours enchaîné, moteur local, micro réel, fournisseurs réels et Windows non vérifiés |
| 4. Résilience | Vérifié (Linux) |
| 5. Extension | Partiel : étapes couvertes séparément sous Linux (fournisseur et WebDAV sur serveur simulé) ; parcours enchaîné non vérifié |

## Contradictions relevées dans `STATUS.md` (demande S-1)

**Réponse de la coordination (LIV-20260930-1845-S)** : les points 1 à 9 ci-dessous sont corrigés dans `STATUS.md` au
commit `09cba6d` (commit `215a029`) ; les états de ce guide sont recopiés depuis `STATUS.md` (aujourd’hui à `094a86e4`). Le point 10 (UTF-16) :
voir le point 10 ci-dessous (rectificatif LIV-20260930-2150-S). Liste conservée pour la traçabilité.

Le guide ne les tranche pas : il retient la mention **la plus prudente** et les signale à la coordination (demande
S-1 de la fiche `docs/chantiers/S-guide.md`). Elles recoupent l’inventaire du moment A de la vague 7 (§7, NOUVEAU-V7-13),
que la coordination corrige.

1. **UC-30** : l’état dit « audio importé (sans capture) » et la preuve dit « enregistrement audio absent (lot P3 …, non
   commencé) », « capture du micro … plus tard » ; la même ligne dit plus loin « capture du micro intégrée le
   2026-09-29 … e2e sous Linux avec une source audio simulée ». Guide : capture présentée comme « simulée seulement ».
2. **UC-31** : l’état dit « intégré (Linux), moteur externe testé sur serveur simulé » ; la preuve dit aussi « rien
   d’implémenté ». Guide : « simulé seulement ».
3. **UC-42** : « lots C1 à C7, non commencés » dans la même ligne que « réplication C3 intégrée le 2026-09-29 ». Guide :
   « conçu, non disponible » pour l’utilisateur (aucun écran pour rejoindre un espace) — mention de l’époque, remplacée
   depuis (l’assistant **Rejoindre une équipe** et son bouton **Rejoindre l’équipe** existent ; voir le tableau ci-dessus).
4. **Parcours 3** (« Réunion assistée ») : « transcription (A6) et assistance IA à venir », alors que UC-31 et UC-41
   sont à « intégré (Linux) » (sur serveur simulé).
5. **Parcours 5** (« Extension ») : « Non commencé », alors que UC-38, UC-39, UC-40 sont intégrés ou vérifiés.
6. **UC-15** : « Reste : tableaux de bord configurables (UC-08) », alors que UC-08 cite le tableau de bord composé par la
   méthode (EC-13) comme fait.
7. **UC-19** : « pas de coût consolidé tant que le module finance (chantier E) n’est pas intégré », alors que le
   chantier E est intégré (UC-18).
8. **Tranche T2** : « hors jalons, faute de type jalon fourni », alors que la méthode fournie « par phases » et UC-15
   citent le prochain jalon issu des phases.
9. **Tranche T1** : compte de tests (722 tests, 48 e2e) antérieur à l’état vérifié au commit `09cba6d` (voir la fiche S,
   journal).
10. **UC-06** : `STATUS.md` cite l’import CSV en UTF-16 comme couvert ; la matrice des formats (`docs/formats/MATRICE.md`)
    le dit refusé (correction prévue au §7 du moment A de la vague 7). Guide (rectificatif LIV-20260930-2150-S, vérifié dans `src/core/imports/encoding.ts`) : UTF-16 avec BOM lu (LE ou BE), sans BOM lu si le motif est net, motif ambigu refusé ; preuves hors e2e ; limite de l’écran « Formats pris en charge » corrigée (QA-03, `f8de8b3`).
