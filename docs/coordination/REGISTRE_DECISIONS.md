# Registre des décisions

Mis à jour le 2026-09-27 (22:1xZ) par la coordination, après vos décisions du soir (rapports `reponses/REP-20260927-2150-*`, `-2200-R-03`, `-2203-R-02`, `-2203-R-03`, `-2206-*`), puis le 2026-09-28 (vers 06:30Z) après vos réponses du matin (rapports `reponses/REP-20260928-0615-*`), puis le 2026-09-28 (vers 09:4xZ) après vos réponses à R-22, R-24, R-25 et R-31 (rapports `reponses/REP-20260928-0934-*`), puis le 2026-09-29 (vers 07:3xZ) après votre décision de clôture des missions 2 de K, L, M, N (R-32, rapport `reponses/REP-20260929-0725-R-32.md`), puis le 2026-09-29 (vers 08:1xZ) après vos décisions R-33 (lancement des missions) et R-34 (transcription locale dans l'installateur final) (rapports `reponses/REP-20260929-0810-R-33.md`, `-R-34.md`), puis le 2026-09-29 (vers 12:0xZ) après votre précision de R-34 (poste Windows bureautique courant ; rapport `reponses/REP-20260929-1200-R-34.md`), puis le 2026-09-29 (vers 22:2xZ) après vos décisions R-35 (partage de l'audio et des transcriptions entre postes : choix de l'utilisateur), R-36 (extension qui écrit et accède au réseau : un avertissement suffit) et R-37 (nouvel installateur de recette) (rapports `reponses/REP-20260929-2215-R-35.md`, `-R-36.md`, `-R-37.md`), puis le 2026-09-30 (vers 12:5xZ) après vos choix sur les précisions de R-35, sur R-38 et sur M-8 (rapports `reponses/REP-20260930-1255-R-35.md`, `-R-38.md`, `-M-8.md`), puis vers 13:2xZ après votre décision R-39 (rapport `reponses/REP-20260930-1325-R-39.md`), puis vers 14:3xZ après vos décisions R-40 et R-41 (rapports `reponses/REP-20260930-1430-R-40.md`, `-R-41.md`). Protocole, boîte de questions et historique des réponses :
`docs/coordination/README.md`, `QUESTIONS.md`, `reponses/`. **Aucune recommandation ci-dessous n'est une décision** : l'état d'un
sujet ne devient « confirmé » que sur votre réponse explicite. États : **proposé** (recommandation en attente de
votre réponse), **confirmé par vous**, **reporté** (rien n'est construit tant que vous n'avez pas répondu).
« Bloquant » signifie bloquant pour une sortie (diffusion d'une version), pas pour la poursuite du développement.

## Déjà confirmé par vous (consignes explicites)

- Aucune dépendance obligatoire à un serveur, un cloud, un abonnement ou une IA pour les fonctions essentielles.
  Articulation avec R-03 (2026-09-27) : le travail d'équipe sur plusieurs postes passe par un point de synchronisation
  **au choix** (hébergement local de l'équipe ou cloud, aucun des deux obligatoire) ; un usage individuel reste sans
  serveur ; l'autonomie hors ligne est conservée.
- Aucune règle métier propre à une organisation dans le noyau : une méthodologie d'organisation reste un pack
  facultatif (consignes de `CLAUDE.md` et `docs/DECISIONS.md`). Ces consignes ne limitent jamais ce que l'utilisateur
  peut créer ou importer (R-16).
- Pas de GitHub Actions : construction dans le Cloud, vérification d'exécution sur votre PC (2026-09-26).
- Pas de règle métier d'une organisation, de seuils de risques ou de budget, de droits multi-utilisateurs, d'audio ou de
  transcription, ni de nom commercial figés sans votre réponse (2026-09-26). En application, les versions de
  méthodes fournies qui contenaient des seuils et statuts d'exemple ont été **retirées avant toute diffusion**
  (`CONTRACTS.md`, 2026-09-26). Suite du 2026-09-27 au soir : vous avez répondu pour les seuils (R-06 : aucun seuil
  imposé), les droits (R-03), l'audio (R-04) et le nom provisoire (R-05) ; la règle métier d'une organisation reste
  hors du noyau.
- **Principe directeur — « l'outil ne doit pas limiter l'utilisateur »** (2026-09-26T23:57Z, confirmé le
  2026-09-27T00:26Z). Une limite technique devient un écart à résoudre (`ECARTS.md`) ; elle ne réduit ni le cas
  d'usage ni la vision.
- **R-16 — Modèles documentaires anonymisés et sans appartenance** (réponse en vigueur
  `reponses/REP-20260927-0026-R-16.md`).
  - **Confirmé** (messages de 00:14Z et 00:26Z) :
    - un modèle générique existe sans être rattaché à une méthode, un pack, une organisation ni un projet ;
    - l'utilisateur peut le créer, l'importer, le prévisualiser, le copier, le conserver, l'archiver, le restaurer et
      le réutiliser, puis l'associer ou le personnaliser volontairement ;
    - aucun modèle utilisateur n'est retiré automatiquement quand un catalogue évolue.
  - **Choix techniques provisoires, révisables sans votre décision** (chantier D, `162ce8c`) :
    - les trois modèles d'exemple neutres ;
    - le retrait des métadonnées identifiantes coché par défaut à l'import (D-Q13 ; formulation initiale :
      « l'anonymisation appliquée par défaut à l'import », précisée le 2026-09-27 à la suite de votre contrôle ciblé) ;
    - la façon de changer l'association d'un modèle publié.
  - **Contrôle ciblé du propriétaire** (messages du 2026-09-27, reçus vers 07:00Z) :
    - l'intégration du chantier D et ses tests sont confirmés ; la mention « défaut à inverser » de `STATUS.md` était
      obsolète (corrigée) ;
    - **consigne** : retirer les métadonnées ne garantit pas que le contenu soit anonyme (texte libre, noms, logos,
      images) ; l'interface et la documentation distinguent « métadonnées retirées de la copie » d'un modèle
      entièrement anonymisé et invitent à relire le contenu visible avant partage ou ajout à la bibliothèque
      générique ;
    - les trois modèles fournis ont été contrôlés comme neutres ;
    - application par la coordination (dialogues d'import et de copie, fiche d'un modèle de la bibliothèque de
      l'espace, messages d'inspection) et écart restant consigné (`ECARTS.md`, EC-33).
  - Historique :
    - REP-20260927-0012-R-16 : formulation initiale, retirée par vous comme erreur de cadrage ;
    - REP-20260927-0014-R-16 : décision ;
    - REP-20260927-0026-R-16 : portée de la confirmation précisée.

    Critères ajoutés à UC-23 et UC-24 ; travaux livrés par le chantier D (LIV-20260927-D-R16), intégrés et vérifiés
    sur l'assemblage (`31c6089`, `f1b790d` ; `npm run verify`) ; ouverture dans Word non vérifiée (recette Windows).

## Décisions du propriétaire du 2026-09-27 au soir — confirmées

Chaque entrée sépare : **confirmé** (votre décision), **à préciser** (question de suivi, voir `QUESTIONS.md`),
**recommandation** de la coordination (pas une décision), **état du code** (version de travail 0.6.0, vérifié par
lecture) et **relance nécessaire** (travaux à venir). Aucune fonction nouvelle n'est livrée par ces consignations.
Les recommandations antérieures non retenues restent lisibles dans l'historique des rapports.

### R-01 — Version diffusée : application finie avec droits d'équipe — **confirmé**
- **Confirmé** : aucune diffusion avant une application finie ; droits d'équipe inclus ; le pilote individuel n'est
  pas le périmètre cible (la recommandation (a) de la coordination n'est pas retenue) ; jalon de sortie à revoir.
- **À préciser** : R-30 — validation de la définition révisée de la version diffusable (`docs/DELIVERY_PLAN.md`,
  « Feuille de route révisée »).
- **État du code** : 0.6.0 = version de travail individuelle, un poste à la fois par espace ; aucun droit.
- **Relance** : feuille de route révisée (faite) ; chantiers Collaboration, Formats, Fournisseurs, Extensions
  exécutables à lancer. Rapport : REP-20260927-2150-R-01.
- **Suite** : R-30 confirmée le 2026-09-28 (réponse du 2026-09-28, voir la section « Réponses du propriétaire du 2026-09-28 »).

### R-02 — Formats des suites Microsoft et LibreOffice — **confirmé, précisé**
- **Confirmé** : tous les formats des suites Microsoft et LibreOffice, pas seulement DOCX ; opérations attendues
  **importer, prévisualiser, générer, exporter** ; **l'édition directe dans Project OS n'est pas demandée** ;
  couverture large conservée ; matrice format × opération × fidélité ; **aucun format déclaré couvert sans test** ;
  modèles génériques sans appartenance toujours possibles.
- **À préciser** : R-20 — inventaire exact (notamment produits vendus à part des suites).
- **Recommandation** : matrice et plan `docs/conception/FORMATS.md` (lots FMT-0 à FMT-6).
- **État du code** : DOCX (import, génération, export de modèle testés ; prévisualisation en texte seul) ; XLSX et
  CSV pour les données ; ICS en export.
- **Relance** : chantier Formats. Rapports : REP-20260927-2150-R-02, REP-20260927-2203-R-02 (précision des
  opérations).
- **Suite** : R-20 confirmée le 2026-09-28 (réponse du 2026-09-28, voir la section « Réponses du propriétaire du 2026-09-28 »).

### R-03 — Comptes, rôles, travail d'équipe multi-postes — **confirmé, précisé**
- **Confirmé** : comptes et rôles ; droits d'équipe sans serveur imposé par défaut ; **les membres travaillent sur le
  même espace depuis plusieurs ordinateurs** (le verrou actuel « un utilisateur par espace sur un poste » ne répond
  pas à la cible) ; **choix entre hébergement local de l'équipe et hébergement cloud, aucun des deux obligatoire** ;
  comptes, rôles, synchronisation, travail hors ligne et conflits à concevoir, avec plan de livraison et décisions
  techniques restantes. Principes conservés sauf indication contraire : autonomie hors ligne, aucune dépendance
  obligatoire à un abonnement.
- **À préciser** : R-21 (matrice exacte des rôles et des droits) ; R-22 (hébergement cloud : qui l'exploite,
  exigences sur les données, condition « sans abonnement obligatoire »).
- **Recommandation** : `docs/conception/COLLABORATION.md` (copie locale complète sur chaque poste, point de
  synchronisation identique en local ou en cloud, espace individuel toujours sans serveur, conflits arbitrés et
  jamais perdus ; lots C1 à C7).
- **État du code** : aucun compte, aucun rôle, aucun contrôle d'accès ; verrou d'ouverture par poste (reprise guidée,
  EC-24).
- **Relance** : chantiers Collaboration (C1 à C5) et Hébergements (C6, C7). Rapports : REP-20260927-2150-R-03,
  REP-20260927-2200-R-03 (complément multi-postes), REP-20260927-2203-R-03 (choix de l'hébergement).
- **Suite** : R-21 confirmée le 2026-09-28 (réponse du 2026-09-28, voir la section « Réponses du propriétaire du 2026-09-28 ») ; R-22 reste ouverte.
- **Suite (2026-09-28, vers 09:4xZ)** : R-22 confirmée (section « Réponses du propriétaire du 2026-09-28, vers 09:34Z ») : R-03 n'a plus de question ouverte.

### R-04 — Audio et transcription — **confirmé (engagé)**
- **Confirmé** : audio et transcription engagés ; aucun fournisseur figé.
- **À préciser** : R-23 — moteur, local ou externe, consentement, conservation, confidentialité.
- **Recommandation** : `docs/conception/FOURNISSEURS.md` (lots P3, P4).
- **État du code** : aucun audio ; comptes rendus saisis (parcours sans transcription vérifié).
- **Relance** : chantier Fournisseurs. Rapport : REP-20260927-2150-R-04.
- **Suite** : R-23 répondue partiellement le 2026-09-28 (réponse du 2026-09-28, voir la section « Réponses du propriétaire du 2026-09-28 ») ; accord et conservation restent ouverts.
- **Suite (2026-09-28, vers 09:4xZ)** : accord et conservation confirmés par R-31 (section « Réponses du propriétaire du 2026-09-28, vers 09:34Z ») : R-04 n'a plus de question ouverte.

### R-05 — Nom et mises à jour — **confirmé (partiel)**
- **Confirmé** : « Project OS » provisoire ; mises à jour manuelles au début.
- **À préciser** : R-24 — nom final et signature du code.
- **État du code** : installateur non signé, mise à jour manuelle : conforme. Rapport : REP-20260927-2150-R-05.
- **Suite (2026-09-28, vers 09:4xZ)** : R-24 répondue : nom définitif et signature de l'installateur décidés par vous **avant la diffusion**, sans bloquer le développement ; aucun achat de certificat.

### R-06 — Aucun seuil imposé ; modèles de workflow prédéfinis au choix — **confirmé**
- **Confirmé** : aucun seuil imposé de risque, budget ou charge ; configuration libre ; choix possible de modèles
  de workflow prédéfinis.
- **À préciser** : R-28 — contenu des modèles prédéfinis (proposition générique de la coordination).
- **État du code** : aucun seuil dans les méthodes fournies (exemples appliqués seulement explicitement) ; **aucune
  bibliothèque de modèles de workflow** au Studio.
- **Relance** : coordination (écart EC-37). Rapport : REP-20260927-2150-R-06.
- **Suite (2026-09-27, vers 23:20Z)** : bibliothèque réalisée par la coordination (écart EC-37 fermé, vérifié sous
  Linux ; Windows non vérifié) : cinq modèles génériques proposés au Studio, copiés puis librement modifiables. Leur
  contenu reste une **proposition** soumise au propriétaire (R-28). La ligne « État du code » ci-dessus décrit l'état
  au moment de la décision et reste pour l'historique.
- **Suite** : R-28 confirmée le 2026-09-28 (les cinq modèles) (réponse du 2026-09-28, voir la section « Réponses du propriétaire du 2026-09-28 ») ; R-06 est traitée.

### R-07 — Aucun cycle documentaire imposé — **confirmé**
- **État du code** : conforme (cycle d'exemple appliqué seulement explicitement). Rapport : REP-20260927-2150-R-07.

### R-08 — Stack — **confirmé**
- **Confirmé** : Electron, TypeScript, React, SQLite. ADR-0001 et ADR-0002 confirmés. Rapport : REP-20260927-2150-R-08.

### R-09 — Licence propriétaire — **confirmé**
- **Confirmé** : licence propriétaire (contrôle du code et de la revente par des tiers) ; commercialisation ou
  distribution gratuite possibles ; **aucune licence open source appliquée au produit**.
- **À préciser** : R-25 — conditions pour le texte juridique, à rédiger avec un professionnel du droit avant
  diffusion (la coordination ne rédige pas de texte juridique).
- **État du code** : `package.json` : `UNLICENSED`, `private` ; composants tiers permissifs contrôlés par
  `npm run licenses` : conforme. Rapport : REP-20260927-2150-R-09.
- **Suite (2026-09-28, vers 09:4xZ)** : R-25 répondue : licence propriétaire d'utilisation ; points à faire valider par un professionnel du droit dans `docs/juridique/POINTS_A_VALIDER_LICENCE.md`.

### R-10 — Vérification Windows — **confirmé (consigne antérieure maintenue)**
- **Confirmé** : construction dans le Cloud, recette sur votre PC Windows ; **l'ouverture réelle dans Word reste un
  test non fait** (Excel aussi). Rapport : REP-20260927-2150-R-10.

### R-11 — Dates des jalons — **confirmé**
- **Confirmé** : dates facultatives et modifiables par projet ; un workflow prédéfini peut suggérer une date, que
  l'utilisateur garde libre de changer ; modifications tracées.
- **État du code** : date prévue facultative, modifiable tant que la phase n'est pas passée, tracée (conforme) ;
  **suggestion par un workflow prédéfini non implémentée**.
- **Relance** : coordination (écart EC-38). Rapports : REP-20260927-2150-R-11 (précisions demandées),
  REP-20260927-2206-R-11 (décision).
- **Suite (2026-09-27, vers 23:45Z)** : suggestion réalisée par la coordination (écart EC-38 fermé, vérifié sous
  Linux ; Windows non vérifié) : durée indicative facultative par phase déclarée par la méthode, date suggérée
  affichée avec son calcul, retenue seulement sur action de l'utilisateur, puis libre ; modifications tracées. Choix
  réversibles de la coordination : jours calendaires ; enchaînement des phases par la date prévue ou suggérée de la
  précédente. La ligne « État du code » ci-dessus décrit l'état au moment de la décision et reste pour l'historique.

### R-12 — Capacité par projet et partagée — **confirmé**
- **Confirmé** : les deux coexistent ; indication claire de celle utilisée.
- **État du code** : les deux existent ; chaque écran nomme la sienne **sans dire laquelle s'applique ni que l'autre
  existe** (indication incomplète).
- **Relance** : coordination (écart EC-36). Rapport : REP-20260927-2150-R-12.
- **Suite (2026-09-27, vers 23:00Z)** : indication réalisée par la coordination (écart EC-36 fermé, vérifié sous Linux ;
  Windows non vérifié) : chaque écran nomme la capacité qu'il applique et rappelle l'autre sans l'appliquer. La ligne
  « État du code » ci-dessus décrit l'état au moment de la décision et reste pour l'historique.

### R-13 — Types de réunion génériques et personnalisables — **confirmé**
- **État du code** : conforme (types déclarés par la méthode, exemples génériques modifiables). Rapport :
  REP-20260927-2150-R-13.

### R-14 — Restaurer comme copie ; aucune purge automatique sans choix explicite — **confirmé**
- **État du code** : aucune purge (conforme) ; restauration avec le **même identifiant** que l'original : « comme
  copie » **non implémenté**.
- **Relance** : coordination (écart EC-35). Rapport : REP-20260927-2150-R-14.
- **Suite (2026-09-27, vers 22:40Z)** : restauration comme copie réalisée par la coordination (écart EC-35 fermé,
  vérifié sous Linux par `npm run verify` ; Windows non vérifié). La ligne « État du code » ci-dessus décrit l'état au
  moment de la décision et reste pour l'historique. Présélection de « Comme copie » dans l'écran : choix de la
  coordination, réversible.

### R-15 — Packs créés et partagés par les utilisateurs, sans appartenance obligatoire — **confirmé**
- **Confirmé** : les utilisateurs créent, versionnent et partagent des packs de workflows, formulaires et modèles,
  sans appartenance obligatoire ; installation et évolution sans effacer ni imposer des éléments personnalisés.
- **État du code** : packs de méthode et extensions déclaratives (création, versions immuables, jamais de
  remplacement, désinstallation sans retrait) ; **packs à grain fin (workflow, formulaire) non implémentés**.
- **Relance** : écart EC-39. Rapports : REP-20260927-2150-R-15 (précisions demandées), REP-20260927-2206-R-15
  (décision). La question des sources officielles de packs d'organisation devient sans objet.

### R-17 — Extensions qui exécutent du code — **confirmé**
- **Confirmé** : la cible autorise des extensions qui exécutent du code, avec exécution isolée et permissions
  demandées explicitement ; aucun accès silencieux aux fichiers, au réseau ou aux données ; architecture et plan de
  vérification de sécurité à préparer.
- **À préciser** : R-29 — qui accorde les permissions ; signature d'éditeur exigée ou affichée.
- **Recommandation** : `docs/conception/EXTENSIONS_CODE.md` (processus isolé, courtier de capacités, écriture par
  propositions validées ; plan de vérification ; lots X1 à X4).
- **État du code** : extensions déclaratives seulement ; toute permission demandée est bloquante (règle maintenue
  jusqu'au lot X2).
- **Relance** : chantier Extensions exécutables (écart EC-40). Rapports : REP-20260927-2150-R-17 (précisions
  demandées), REP-20260927-2206-R-17 (décision).
- **Suite** : R-29 décidée par délégation le 2026-09-28 (réponse du 2026-09-28, voir la section « Réponses du propriétaire du 2026-09-28 ») ; la ligne « écriture par propositions validées » de la recommandation est corrigée (voir « Résolutions techniques de cohérence »).

### R-18 — Connecteurs par fichiers et vers des outils — **confirmé**
- **Confirmé** : connecteurs par fichiers et connexions à des outils ; architecture extensible.
- **À préciser** : R-26 — outils prioritaires, comptes, données échangées.
- **État du code** : connecteurs par fichiers (CSV, XLSX, ICS) ; aucun connecteur réseau.
- **Relance** : chantier Fournisseurs (P1, P2 ; écart EC-41). Rapport : REP-20260927-2150-R-18.
- **Suite** : R-26 confirmée et précisée le 2026-09-28 (réponse du 2026-09-28, voir la section « Réponses du propriétaire du 2026-09-28 »).

### R-19 — Application complète sans IA ; assistants facultatifs au fournisseur choisi — **confirmé**
- **À préciser** : R-27 — fournisseurs et conditions d'intégration.
- **État du code** : aucun assistant ; produit complet sans IA.
- **Relance** : chantier Fournisseurs (P1, P5 ; écart EC-42). Rapport : REP-20260927-2150-R-19.
- **Suite** : R-27 répondue le 2026-09-28 (réponse du 2026-09-28, voir la section « Réponses du propriétaire du 2026-09-28 »).

### CTRL-5 — Contrôle des chevauchements dans les consignes communes — **confirmé, appliqué**
- Consigne ajoutée à `CLAUDE.md` (section « Construction »). Rapport : REP-20260927-2150-CTRL-5.

## Réponses du propriétaire du 2026-09-28 — confirmées

Message reçu vers 06:15Z le 2026-09-28 ; il **autorise la poursuite du développement correspondant**. Chaque entrée
sépare : **confirmé** (votre réponse), **à préciser**, **choix technique réversible de la coordination** (pas une
décision de votre part), **état du code** (branche de référence, commit `8fe97c9`, vérifié par lecture) et **relance**.
Aucune fonction nouvelle n'est livrée par cette consignation. Rapports complets : `reponses/REP-20260928-0615-*`.

### R-20 — Inventaire des formats — **confirmé**
- **Confirmé** : oui aux formats supplémentaires (diagrammes, planification de projet, notes, publication), en plus
  des documents, tableurs et présentations ; matrice format × importer/prévisualiser/générer/exporter × fidélité
  maintenue ; aucun support prétendu sans preuve ; adaptateurs et corpus de tests à poursuivre.
- **Choix réversible** : ordre FMT-0 puis FMT-1 à FMT-3 ; produits hors suites dans FMT-6 ; formats binaires
  propriétaires par convertisseur facultatif ou bibliothèque à licence évaluée (`conception/FORMATS.md`).
- **État du code** : DOCX, XLSX et CSV (données), ICS (export) ; rien pour les produits hors suites.
- **Relance** : chantier Formats. Rapport : REP-20260928-0615-R-20.

### R-21 — Rôles et permissions — **confirmé** (« prévoir toutes les possibilités »)
- **Confirmé** : rôles et permissions personnalisables, **aucune liste fermée de rôles imposée** ; catalogue de toutes
  les capacités ; portées espace, projet, objet ; règles explicites ; préréglages modifiables (administrateur,
  responsable de projet, contributeur, valideur, observateur) proposés seulement comme aide ; un nouveau module ajoute
  ses permissions au catalogue ; **refus par défaut** ; contrôle effectif côté autorité et localement ; audit ; aperçu
  des permissions effectives ; ce n'est pas accorder tous les droits à chacun.
- **Choix réversible** : permission = capacité × portée × règle facultative ; rôle = ensemble nommé de permissions ;
  catalogue des capacités **déduit** de toutes les méthodes d'API, précisions tenues par le seul chantier K (précisé
  par **RC-03** ci-dessous, qui remplace « capacités déclarées par chaque module dans son contrat » ;
  `conception/COLLABORATION.md` §4).
- **État du code** : aucun compte, rôle ni contrôle d'accès.
- **Relance** : chantier Collaboration (C1, C2). Rapport : REP-20260928-0615-R-21.

### R-23 — Transcription — **confirmé partiellement**
- **Confirmé** : transcription **locale et externe au choix** ; moteurs substituables et réglages de confidentialité
  à concevoir.
- **À préciser (en clarification, non confirmé)** : accord avant enregistrement et avant envoi externe ; durée de
  conservation.
- **Choix réversible** : valeurs par défaut les plus prudentes tant que ces points ne sont pas décidés (rien
  d'enregistré ni d'envoyé sans action explicite, aucune suppression automatique).
- **État du code** : aucun audio, aucune transcription.
- **Relance** : chantier Fournisseurs (P3, P4). Rapport : REP-20260928-0615-R-23.
- **Suite (2026-09-29)** : moteur local précisé par R-34 (moteur et au moins un modèle hors ligne dans l'installateur final, après une évaluation présentée au propriétaire) ; R-34 précisée vers 12:00Z (modèle utilisable hors ligne sur un poste Windows bureautique courant, sans GPU dédié ; évaluation complétée sous Windows).
- **Suite (2026-09-28, vers 09:4xZ)** : la partie restante est confirmée par R-31 (section suivante) ; R-23 est entièrement répondue. Les « valeurs prudentes par défaut » ci-dessus deviennent une décision (« aucun enregistrement ni envoi externe par défaut »).

### R-26 — Connecteurs — **confirmé et précisé**
- **Confirmé** : « tous » = **plateforme extensible et catalogue de connecteurs** couvrant toutes les familles
  d'outils, standards et modules ajoutables sans modifier le cœur ; catalogue initial concret (messagerie, agendas,
  fichiers, connaissance, gestion de projet, développement) à capacités explicites (import, export, synchronisation,
  conflits, authentification selon les API) ; ajout d'un outil toujours possible ; comptes choisis dans
  l'application ; aucun identifiant nécessaire pour concevoir et tester sur serveurs simulés ; **un connecteur non
  testé n'est jamais affiché fonctionnel**.
- **Choix réversible** : catalogue initial de `conception/FOURNISSEURS.md` §4.1 (standards d'abord) ; états « conçu »,
  « testé sur serveur simulé », « vérifié sur un compte réel ».
- **État du code** : connecteurs par fichiers (CSV, XLSX, ICS) ; aucun connecteur réseau.
- **Relance** : chantier Fournisseurs (P1, P2). Rapport : REP-20260928-0615-R-26.

### R-27 — Assistants — **confirmé** (« les plus connus ») ; liste révisable
- **Confirmé** : « les plus connus » ; aucune version de modèle figée (liste dynamique si possible, saisie explicite
  en complément, matrice de capacités) ; réglage fournisseur et modèle, test de connexion, clés dans le coffre du
  poste, données envoyées explicites, coûts et limites présentés ; aucune dépendance du produit à l'IA.
- **Concrétisation technique révisable** (transmise avec la réponse) : OpenAI, Anthropic Claude, Google Gemini,
  Mistral, Microsoft Azure/Foundry, xAI/Grok, DeepSeek ; local : Ollama, LM Studio ; adaptateur générique pour les API
  compatibles.
- **État du code** : aucun assistant, aucun fournisseur.
- **Relance** : chantier Fournisseurs (P1, P5). Rapport : REP-20260928-0615-R-27.

### R-28 — Modèles de workflow — **confirmé**
- **Confirmé** : les cinq modèles génériques proposés, choix facultatif et personnalisable.
- **État du code** : en place (EC-37, `650cae2`). R-06 et R-28 : traitées. Rapport : REP-20260928-0615-R-28.

### R-29 — Octroi des permissions d'extension et signature — **décision déléguée à la coordination**
- **Délégué** (« je te laisse choisir ta recommandation ») ; **choix en vigueur**, révisable par vous : espace partagé
  — l'administrateur autorise l'installation et fixe un plafond de permissions, chaque utilisateur autorise les accès
  sur son poste dans ce plafond ; espace personnel — son propriétaire décide ; permissions fines, révocables,
  auditées ; aucune élévation silencieuse lors d'une mise à jour ; signature vérifiée et affichée, exigible par une
  politique d'équipe ou une liste d'éditeurs approuvés ; extension personnelle ou non signée possible sur consentement
  explicite, marquée non vérifiée, toujours isolée ; signature invalide ou paquet altéré refusés ; aucun catalogue
  central ni certificat commercial obligatoire pour les extensions personnelles ; la signature atteste identité et
  intégrité, l'isolation et les autorisations restent vérifiées ; les écritures passent par le noyau et ses droits.
- **État du code** : extensions déclaratives ; toute permission bloquante ; aucune signature vérifiée.
- **Relance** : chantier Extensions exécutables (X1 à X4). Rapport : REP-20260928-0615-R-29.
- **Suite (2026-09-28, choix réversible de la coordination, révisable par vous ; D2-9 des missions 2)** : tant qu'un
  poste n'a pas d'identité propre (écart EC-46), les accords des permissions X3 de la mission 2 (`data.write` en
  propositions de création, `files.choose`, `network.hosts`) restent au niveau de l'espace, comme ceux de X2 ; en
  mode équipe, l'écran d'accord affiche « accord valable pour tous les postes de l'espace ». L'accord par poste du
  choix en vigueur est donc suspendu en mode équipe jusqu'à EC-46 ; l'application par politique des écritures
  d'extension attend EC-47. Rapport : `docs/chantiers/controle/revue-2026-09-28-moment-A-missions2-KLMN.md`.

### R-30 — Version diffusable — **confirmé**
- **Confirmé** : les **42 cas d'usage vérifiés** avant diffusion ; versions de travail pour recette permises ; pour
  les connecteurs, plateforme extensible et catalogue concret vérifié, pas l'infinité des outils existants.
- **État du code** : 28 cas vérifiés sous Linux sans réserve ; 9 avec réserve ou seulement intégrés ; UC-31, UC-36,
  UC-40, UC-41 non commencés ; UC-42 en conception ; aucun cas vérifié sous Windows.
- **Relance** : `docs/DELIVERY_PLAN.md` (feuille de route validée) ; lancement des chantiers. Rapport :
  REP-20260928-0615-R-30.

## Réponses du propriétaire du 2026-09-28, vers 09:34Z — confirmées

Message relayé dans la session de coordination (heure exacte non disponible ; ID des rapports approximatif), avec la
consigne : la coordination reste unique, sur la branche et les chantiers existants ; Project OS reste une application
de bureau Electron, sans migration web. Chaque entrée sépare : **confirmé** (votre réponse), **choix technique
réversible de la coordination** (pas une décision de votre part), **état du code** (branche de référence, commit
`1bf81ba`, vérifié par lecture), **travaux restants** et **relance**. Aucune fonction nouvelle n'est livrée par cette
consignation. Rapports complets : `reponses/REP-20260928-0934-*`. Après ces réponses, **aucune question de suivi ne
reste ouverte**.

### R-22 — Hébergement de la collaboration — **confirmé**
- **Confirmé** : le choix appartient à la personne ou à l'équipe utilisatrice : hébergement **local ou cloud** et,
  pour le cloud, son **exploitant** ; **aucun** fournisseur, **aucune** infrastructure payante ni **aucun** abonnement
  imposés pour les fonctions essentielles ; la configuration rend compréhensibles les conséquences du choix sur la
  **localisation**, la **sécurité** et la **conservation** des données ; architecture **extensible**, **sans promettre
  la compatibilité** avec un hébergeur non testé.
- **Choix réversible** : un seul point de synchronisation, installable par l'équipe où elle le décide (poste, serveur
  local, exploitant cloud choisi) ; aucun service géré par l'éditeur requis ; profils d'hébergement décrits par leurs
  faits (où sont les données, qui les exploite, chiffrement, sauvegardes et conservation chez l'hébergeur, que devient
  l'espace si l'hébergement disparaît) et présentés avant le choix ; états « conçu », « testé », « vérifié » comme les
  connecteurs (R-26) ; mode individuel toujours sans serveur ; passage à un hébergement explicite et réversible.
- **État du code** : contrôle d'accès local intégré (chantier K, C1 et C2, `3af58a1`) ; synchronisation seulement
  conçue (ADR-0012, proposée) ; aucun point de synchronisation ni hébergement (C3 à C7 non commencés).
- **Relance** : chantier K (conception de la synchronisation, C3 à C5 ; hébergements C6, C7 ensuite). Rapport :
  REP-20260928-0934-R-22.

### R-24 — Nom et signature de l'installateur — **confirmé (décision finale avant diffusion)**
- **Confirmé** : « Project OS » reste un **nom provisoire de test** ; vous choisirez le nom définitif et trancherez la
  signature de l'installateur **avant la diffusion** ; cela ne bloque pas le développement ; **aucun achat de
  certificat**.
- **Fait constaté le 2026-09-30** (recette 0.7.0) : le poste de travail du propriétaire refuse toute application non
  signée, script d'assemblage compris. La recette se fait sur un autre poste ou avec une autorisation du service
  informatique ; pour un usage sur des postes gérés, la signature (certificat du commerce, service de signature, ou
  signature interne par le service informatique) sera à trancher par vous au titre de R-24 ; rien n'est engagé.
- **Choix réversible** : aucun renommage engagé avant votre choix ; au renommage, identifiants techniques des formats
  (`project-os/…`, `.posext`) conservés pour que les fichiers existants restent lisibles, reprise du dossier des données
  du poste (il dérive du nom), libellés mis à jour sous le contrôle des tests ; signature des extensions (R-29)
  indépendante de celle de l'installateur.
- **État du code** : installateur NSIS non signé (`signAndEditExecutable: false`), « Nom de produit provisoire » dans
  « À propos » : conforme.
- **Relance** : aucun chantier ; préalable de diffusion dans `docs/DELIVERY_PLAN.md`. Rapport : REP-20260928-0934-R-24.

### R-25 — Licence — **confirmé** (orientation choisie par délégation, sur proposition de la coordination)
- **Confirmé** : **licence propriétaire d'utilisation**, compatible avec une distribution gratuite ou payante ; usage
  individuel et usage interne d'une équipe sur plusieurs postes, **sans abonnement obligatoire** ; vous conservez les
  droits sur le logiciel et son code ; redistribution, revente sous un autre nom et commercialisation d'une version
  dérivée soumises à votre autorisation, **sous réserve des droits impératifs applicables** ; les utilisateurs
  conservent leurs données, documents, workflows et packs et peuvent les **exporter** ; prix, support et mises à jour
  définis séparément ; **aucune licence juridique définitive** rédigée par la coordination.
- **Choix réversible** : points à faire valider par un professionnel du droit listés dans
  `docs/juridique/POINTS_A_VALIDER_LICENCE.md` (liste de questions, pas un texte juridique) ; `package.json` garde
  `UNLICENSED` ; toute dépendance distribuée reste compatible avec une distribution propriétaire (revue de licence
  avant adoption, règle existante).
- **État du code** : aucun texte de licence ; `npm run licenses` exécuté le 2026-09-28 : composants distribués
  (Electron, React, react-dom, scheduler, zod) sous MIT ; export des données en place (sauvegarde, CSV, ZIP, packs,
  extensions déclaratives).
- **Relance** : aucun chantier ; texte validé par un professionnel du droit, préalable de diffusion
  (`docs/DELIVERY_PLAN.md`). Rapport : REP-20260928-0934-R-25.

### R-31 — Audio, transcription et conservation — **confirmé**
- **Confirmé** : accord **avant de commencer l'enregistrement** ; accord **distinct avant tout envoi de l'audio à un
  moteur externe** ; choix **tracés** ; informations utiles **visibles** pour les personnes concernées ; **espace de
  réglages** où le **responsable de l'espace** définit **séparément** les durées de conservation de l'audio et de la
  transcription, puis peut les **consulter** et les **appliquer** ; durées personnalisées conformes aux obligations
  applicables et **justifiées par la finalité** ; **aucun « minimum légal » universel codé** ; l'application aide au
  paramétrage sans prétendre garantir seule la conformité de tous les secteurs ; **aucun enregistrement ni envoi
  externe par défaut** ; l'accord de l'utilisateur de Project OS **ne remplace pas** les obligations envers les
  participants enregistrés.
- **Choix réversible** : accord d'enregistrement donné pour une réunion, après affichage des informations (finalité,
  moteur, conservation, personnes à informer) ; accord d'envoi externe demandé **à chaque envoi** (fournisseur, données
  envoyées, localisation si le fournisseur la déclare) ; les deux sont des événements d'historique ; notice aux
  participants rédigée par l'organisation, l'application fournit ses champs et rappelle de la communiquer, sans texte
  juridique ; conservation : deux réglages distincts **sans durée par défaut**, justification associée, application
  **explicite** avec aperçu de ce qui sera supprimé et trace, application automatique seulement si le responsable
  l'active ; « responsable de l'espace » = compte qui détient la capacité correspondante du catalogue de K (aucun rôle
  imposé).
- **État du code** : aucun enregistrement audio ni transcription (P3, P4 non commencés).
- **Relance** : chantier M (P3, P4, après sa relance 1) ; chantier K (capacité de réglage et d'application de la
  conservation, quand le module existera). Rapport : REP-20260928-0934-R-31.

- **Suite (2026-09-28, choix réversible de la coordination, révisable par vous)** :
  - **Envoi externe après le retrait de l'accord d'enregistrement** (revue de la mission 2 de M, M2-M-5 ; R-31 ne le
  dit pas) : lecture prudente retenue : tant que l'accord d'enregistrement d'une réunion est retiré, aucun envoi externe
  de son audio ou de sa transcription n'est possible, même avec un accord d'envoi ; l'aperçu d'envoi affiche l'état de
  l'accord d'enregistrement. **Effacement** : les données supprimées par la conservation sont écrasées dans la base de
  l'espace (effacement sécurisé activé par la coordination) ; un fichier audio supprimé l'est par le système de
  fichiers, sans écrasement des octets, de même que le journal de retour arrière de la base : limites écrites.
  - **Résultat reçu après le retrait de l'accord d'enregistrement** (revue de la relance 1 de la mission 2 de M,
  M2R1-M-2) : une transcription ou des propositions reçues après le retrait ne sont pas conservées ; la trace dit
  « reçu après le retrait : non conservé » ; un retrait arrête aussi les parties restantes d'un envoi en plusieurs
  parties (M2R1-M-1).
  - **Retrait puis nouvel accord pendant un envoi** (revue de la relance 2 de la mission 2 de M, M2R2-M-2) : un retrait
  enregistré entre le début d'un envoi et la réception de son résultat rend ce résultat non conservé, même si l'accord
  d'enregistrement est redonné avant la réception (l'ordre se lit sur l'ordre d'enregistrement des décisions, pas sur
  l'heure du poste). Le nouvel accord vaut pour les envois suivants.
  - **Donnée supprimée par la conservation pendant son envoi** (revues des relances 2 et 3 de la mission 2 de M,
  M2R2-M-3, M2R3-M-4) : règle uniforme : si l'audio ou la transcription envoyés sont supprimés par la conservation
  avant la réception du résultat, l'envoi s'arrête (parties restantes) et le résultat n'est pas conservé ; la trace dit
  « reçu après l'arrêt de l'envoi : non conservé » et en donne la cause (retrait, refus ou suppression).

## Décisions du propriétaire du 2026-09-29 — confirmées

Message relayé dans la session de coordination (heure exacte non disponible ; ID du rapport approximatif). Rapport
complet : `reponses/REP-20260929-0725-R-32.md`. Aucune fonction nouvelle n'est livrée par cette consignation.

### R-32 — Clôture des missions 2 des chantiers K, L, M et N — **confirmé** (périmètre des missions seulement)
- **Confirmé** : les missions 2 de K (UC-42 point de synchronisation, UC-36 précisions), L (FMT-3 : classeurs et
  présentations comme modèles, contenu actif, lecture bornée en partie), M (UC-30 et UC-31 selon R-31 : import d'un
  audio, accords, transcription externe, conservation) et N (UC-38, lot X3 partie 1) sont **closes le 2026-09-29**,
  conformément aux avis favorables des revues et aux travaux intégrés (dernier assemblage `7b75228`).
- **Portée, texte du propriétaire** : « Cette validation concerne uniquement le périmètre de ces missions. Elle ne
  vaut ni validation finale des chantiers, ni validation des 42 cas d'usage, ni autorisation de diffuser Project OS. »
  « Project OS reste une application desktop ; aucun déploiement payant ni diffusion n'est autorisé par ce message. »
- **Consignes jointes** : conserver dans `ECARTS.md` et dans les prochaines fiches toutes les limites et suites
  identifiées (synchronisation réelle entre postes, formats restants, capture audio et transcription locale, suite
  des extensions et leur revue de sécurité) ; préparer les missions suivantes selon la procédure de contrôle des
  chevauchements, en attribuant aussi le travail sur les packs autonomes de workflows et formulaires (EC-39).
- **Conséquences** : statuts des cas d'usage inchangés (`STATUS.md` : « clôture proposée » devient « close ») ;
  chantiers K, L, M, N à l'état `actif` (« relançable ») au registre ; toute mission 3 est un moment A (P-7) ; aucun
  lancement sans votre accord.

### R-33 — Lancement des missions 3 de K, L, M, N et de la mission 2 de G (EC-39) — **confirmé** (conditionnel ; développement seulement)
- **Confirmé** : lancement autorisé selon le périmètre du plan du moment A du 2026-09-29
  (`docs/chantiers/controle/revue-2026-09-29-moment-A-missions3.md`), **après** la vérification indépendante de la
  version 2, la levée de ses constats bloquants et les travaux préparatoires (pré-câblages) nécessaires à chaque
  mission ; démarrage dans l'ordre des dépendances (D3-9), sessions et branches existantes ; vérifications, préalables
  levés et lancements consignés avec leurs commits (`LIVRAISONS.md`, registre, README).
- **Réserve du propriétaire** : si la revue modifie sensiblement le périmètre ou révèle un nouveau risque majeur, le plan
  corrigé lui est présenté **avant** de lancer la partie concernée.
- **Portée** : développement seulement ; ni validation des 42 cas d'usage, ni diffusion, ni déploiement payant ;
  application desktop. Rapport : `reponses/REP-20260929-0810-R-33.md`.

### R-34 — Transcription locale : moteur et modèle hors ligne dans l'installateur final — **confirmé**
- **Confirmé (cible)** : l'**installateur final** contient le **moteur** et **au moins un modèle** de transcription
  utilisable **hors ligne**, **sans téléchargement supplémentaire** après l'installation.
- **D'abord une évaluation** (mission 3 de M), présentée au propriétaire pour **chaque candidat** : taille ajoutée à
  l'installateur, besoins en processeur et en mémoire, besoin éventuel de GPU, vitesse, qualité en français,
  fonctionnement sous Windows, licences du programme et du modèle. **Aucun plafond de ressources** fixé à la place du
  propriétaire. Si aucun candidat n'offre un compromis acceptable : résultats et options présentés **avant** de changer
  l'exigence.
- **Distinction** : la **cible** (R-34) est un produit livré ; la **mission 3 de M** est une **évaluation** et une
  présentation ; l'intégration dans l'installateur suit le choix du propriétaire (demande à la coordination pour la
  construction, revue de licence). Remplace, pour la cible, le choix réversible D3-7 « aucun modèle livré avec
  l'installateur » ; précise R-23 (moteur local). Mentions de licence des composants tiers : aussi dans les points à
  faire valider par un professionnel du droit avant diffusion (R-25). Rapport : `reponses/REP-20260929-0810-R-34.md`.
- **Précisé le 2026-09-29 (vers 12:00Z)** — rapport `reponses/REP-20260929-1200-R-34.md`, qui remplace le précédent
  en reprenant son contenu :
  - le modèle inclus dans l'installateur final est **utilisable hors ligne sur un ordinateur Windows bureautique
    courant, sans GPU dédié** ;
  - **aucun choix sur les seules mesures Linux** : M complète l'évaluation sur un **poste Windows représentatif**, avec
    de **vrais enregistrements de réunions en français** ;
  - candidats : **Canary** et **Parakeet** avec **sherpa-onnx** ; **whisper.cpp** et **Vosk** si leurs licences et
    leur intégration le permettent ;
  - **même corpus, même méthode** : qualité, durée de transcription, mémoire maximale, charge du processeur, effet sur
    l'usage simultané des applications bureautiques, taille de l'installateur, fonctionnement sans téléchargement
    après l'installation ; configuration à tester notamment : **8 Go** de mémoire, **sans AVX-512** ;
  - **résultats, limites et recommandation argumentée** présentés au propriétaire **avant** l'intégration du moteur et
    du modèle dans l'installateur ; le choix reste le sien ; les autres travaux des missions autorisées continuent.
  - Fait vérifié par la coordination : les sessions Cloud du projet sont Linux ; la mesure Windows se fait sur un poste
    fourni ou désigné par le propriétaire (trousse de mesure préparée par M), enregistrements réels gardés sur ce poste
    (R-31).

## Résolutions techniques de cohérence (coordination)

### RC-01 — Portée de D-08 : validation humaine des propositions d'IA, pas de toute écriture (2026-09-28)
- **Constat** (contrôle demandé par l'utilisateur le 2026-09-28) : `conception/FOURNISSEURS.md` §3 et
  `conception/EXTENSIONS_CODE.md` §3 (version du 2026-09-27) imposaient « uniquement des propositions validées
  humainement » à **toutes** les écritures des fournisseurs et des extensions. Or **D-08** vise « toute proposition
  **IA** qui modifie l'état officiel », et **ADR-0005** offre un mécanisme de propositions **disponible** (réunion,
  import, IA), sans le rendre obligatoire pour toute écriture. La généralisation aurait limité des connecteurs,
  imports et automatismes explicitement configurés par l'utilisateur (contraire au principe directeur).
- **Résolution** (technique, réversible, sans nouvelle règle métier) :
  - **sorties d'IA** : propositions validées par un humain (D-08 inchangée) ;
  - **connecteurs, imports, extensions et automatismes non IA** : actions autorisées par une **permission** (R-21) et
    une **politique explicite**, exécutées **par le noyau** (mêmes contrôles qu'une saisie), **tracées**,
    **réversibles quand c'est possible**, avec **confirmation des opérations sensibles** ; une politique peut aussi
    choisir de passer par des propositions.
- **Aucune interdiction métier inventée.** Documents corrigés : `conception/FOURNISSEURS.md` §3.1,
  `conception/EXTENSIONS_CODE.md` §3 et §3.1 et plan de vérification ; `docs/DECISIONS.md` (portée de D-08 annotée).

### RC-02 — Isolation des extensions : pas seulement un processus séparé (2026-09-28)
- **Constat** : la conception citait « un processus utilitaire en bac à sable ou un isolat JavaScript » ; un processus
  séparé qui garde les droits du poste n'isole pas.
- **Résolution** : exigences cumulées — interpréteur sans API hôte (seul canal : le courtier), bac à sable du système
  pour le processus hôte (droits réduits, pas de réseau propre), limites de ressources ; vérification d'une évasion
  simulée sous Windows (`conception/EXTENSIONS_CODE.md` §3 et §4). Choix exact consigné en ADR au lot X1.
- **Correction du 2026-09-28** (demandée par l'utilisateur ; précision technique de R-29, pas une nouvelle décision
  du propriétaire) : la première rédaction présentait le modèle de permissions de Node comme une alternative au bac à
  sable du système ; c'est inexact — sa documentation officielle (https://nodejs.org/api/permissions.html) indique
  qu'il ne constitue pas une garantie face à du code malveillant. Retiré comme alternative : il peut seulement
  s'ajouter en défense supplémentaire. La frontière de sécurité est une **isolation par le système d'exploitation**
  adaptée à chaque plateforme (bac à sable Chromium correctement configuré ou mécanisme Windows équivalent), avec
  réseau direct interdit par un mécanisme vérifiable et courtier de capacités ; choix et limites en ADR (X1) ;
  vérifications : refus des fichiers, du réseau, des sous-processus, de l'accès aux secrets, résistance après
  révocation ; **sans environnement isolé vérifié sur une plateforme, l'exécution échoue explicitement**, sans repli
  en processus Node ordinaire.

### RC-03 — Catalogue des capacités : déduit des méthodes, un seul responsable des précisions (2026-09-28)
- **Constat** (revue indépendante du moment A des chantiers K, L, M, N, NOUVEAU-KLMN-1) : `conception/COLLABORATION.md`
  §4, le choix réversible de R-21 et `DELIVERY_PLAN.md` disaient que chaque module déclare ses capacités dans son
  contrat, par un « contrat partagé » tenu par K, et qu'une méthode sans capacité déclarée est refusée ; la fiche de K
  déduisait le catalogue des méthodes de l'API, avec des règles de portée écrites par K. Deux emplacements pour la même
  déclaration, des modifications croisées certaines (chaque nouvelle méthode d'un autre chantier aurait fait échouer
  un test de K ou obligé ce chantier à écrire dans les fichiers de K), et une contradiction avec `CONTRACTS.md` (les
  contrats partagés sont tenus par la coordination).
- **Résolution** (technique, réversible, sans règle métier) :
  - **catalogue déduit** : une capacité = une méthode d'API ; le catalogue se déduit automatiquement de toutes les
    méthodes de `API_PARAM_SCHEMAS`. Un module « ajoute ses permissions au catalogue » (R-21) en ajoutant ses méthodes,
    sans autre déclaration ni modification du cœur ;
  - **un seul emplacement pour les précisions** (libellé, nature lecture, écriture ou administration, résolution de
    la portée à partir des paramètres, groupes de capacités, courte liste justifiée des méthodes toujours permises) :
    `src/core/access/**`, responsable **K** seul ;
  - **règle par défaut** d'une méthode sans précision : portée « espace », traitée comme une **écriture** (le cas le
    plus restrictif), accordée seulement par une permission explicite ; jamais permise par défaut en mode équipe ;
    **elle ne fait échouer le test d'aucune autre branche**. Le test d'exhaustivité de K vérifie que chaque méthode
    reçoit une règle (précisée ou par défaut) et **liste pour information** celles qui restent sous la règle par
    défaut ;
  - un chantier qui veut une portée plus fine pour ses méthodes (par projet, par objet) la **demande** (section
    « Demandes au coordinateur » de sa fiche) ; il n'écrit jamais dans `src/core/access/**` ; la coordination la
    transmet à K ou l'ajoute à l'intégration ;
  - une déclaration dans les contrats des modules pourra être proposée plus tard par K (ADR), de façon additive, sans
    rendre ces règles caduques.
- **Documents corrigés** : `conception/COLLABORATION.md` §4, choix réversible de R-21 ci-dessus, `DELIVERY_PLAN.md`
  (organisation des chantiers), fiches K, L, M et N. Le rapport REP-20260928-0615-R-21 n'est pas modifié (règle des
  rapports) : sa recommandation sur ce point est précisée par RC-03.

### RC-04 — Règle 5 des contrats alignée sur RC-01 (2026-09-28)
- **Constat** (même revue, NOUVEAU-KLMN-2) : la règle 5 de `CONTRACTS.md` (§2) imposait des propositions ou la
  confirmation de chaque application pour tout import ou synchronisation, alors que RC-01 prévoit, pour les
  connecteurs non IA, une action autorisée par permission et politique explicites.
- **Résolution** : la règle 5 garde ses deux régimes actuels (propositions ; confirmation ligne par ligne aux quatre
  conditions) comme **régime par défaut**, et gagne un troisième régime, **application par politique** (connecteur,
  import planifié, extension ou automatisme **non IA**) : politique explicite accordée par une permission, exécution
  par le noyau sans contourner aucune condition de transition, provenance et compte enregistrés, trace, réversible
  quand c'est possible, **confirmation des opérations sensibles** (désignées par la politique ; à défaut de choix,
  au minimum : suppression ou archivage d'un objet, écrasement d'une valeur modifiée des deux côtés, décision arrivant
  dans un état terminé ; plus celles de la conception du domaine, `conception/FOURNISSEURS.md` §3.1 et
  `conception/EXTENSIONS_CODE.md` §3.1 — valeurs prudentes par défaut, réversibles). Les sorties d'IA restent des propositions validées (D-08).
- **Document corrigé** : `CONTRACTS.md` §2 règle 5 et journal des contrats.

### R-35 — Partage de l'audio et des transcriptions entre les postes d'une équipe — **confirmé** (« il faut laisser le choix à l'utilisateur »)
- **Confirmé** : le partage entre postes n'est pas une règle fixée par le produit : c'est un **choix de l'utilisateur**
  (EC-52).
- **Modalités** (choix réversibles de la coordination, dans le cadre de R-31) : **non partagé par défaut** (la valeur
  prudente de REP-20260929-1545-K-12 devient la valeur par défaut) ; choix **explicite, tracé et réversible** ; audio et
  transcription choisis **séparément** ; une donnée partagée reste soumise à la **conservation** sur tous les postes et
  au point (suppression propagée) ; arrêter le partage n'efface pas sans le dire les copies déjà reçues.
- **Précision demandée** (non bloquante) : **qui choisit** — la personne qui enregistre, le responsable de l'espace, ou
  les deux (réglage de l'espace qui autorise, puis choix à chaque enregistrement). En attendant, l'ADR commune de K et
  M décrit les trois sans trancher.
- **Travaux** : ADR commune K (réplication, ADR-K7) et M (réglage et écrans), revue, contrat de la coordination, code ;
  l'audio dépend de la synchronisation des fichiers (lot C5) ; aucun partage avant intégration.
  Rapport : `reponses/REP-20260929-2215-R-35.md`.

### R-36 — Extension qui applique des écritures et accède au réseau — **confirmé** (un avertissement suffit)
- **Confirmé** : la combinaison `data.apply` + `network.hosts` **n'est pas interdite** ; l'utilisateur est **averti**
  (EC-53). D-08 inchangée : une extension qui déclare relayer une sortie d'IA n'obtient jamais `data.apply`.
- **Mise en œuvre** (choix réversible de la coordination, pour suivre « averti lors de l'écriture ») : avertissement à
  l'accord (en place) **et** au moment des écritures : compte rendu visible de chaque exécution qui a appliqué des
  écritures sans confirmation (nombre, objets, lien vers l'historique), avec rappel quand l'extension accède aussi au
  réseau ; rien n'est bloqué. Travaux : N. Votre réponse était formulée comme une question (« c'est bon je pense ? ») :
  elle est consignée comme un accord ; dites-le si vous l'entendiez autrement.
  Rapport : `reponses/REP-20260929-2215-R-36.md`.

### R-37 — Nouvel installateur de recette Windows — **confirmé**
- **Confirmé** : la coordination construit un **nouvel installateur Windows** pour votre recette **une fois les
  chantiers en cours finalisés**, et vous le remet avec la recette à jour (`docs/VERIFICATION_WINDOWS.md`).
- **Interprétation** (à corriger si vous l'entendez autrement) : « finalisés » = les relances poussées le 2026-09-29
  entre 16:11Z et 17:08Z revues, intégrées, `npm run verify` vert sur l'assemblage ; R-35, R-36 et la trousse R-34
  suivent dans une version ultérieure.
- **Rappels** : installateur **non signé** (aucun achat de certificat, R-24), nom provisoire, ni diffusion ni
  déploiement payant (R-33) ; moteur de transcription locale non inclus (R-34 : après votre choix).
  Rapport : `reponses/REP-20260929-2215-R-37.md`.

### R-35 (précisions du 2026-09-30) — Partage des enregistrements : qui choisit, qui reçoit, arrêt, retrait — **confirmé**
- **Q1** : **le responsable de l'espace autorise** le partage pour l'équipe, puis **la personne qui a enregistré
  choisit** à chaque réunion ; portée de l'autorisation **paramétrable** (« cela peut être les futurs, ancien, ou encore
  choisir un enregistrement unique tout doit être paramétrable ») ; **arrêt et suppression des copies partout : l'auteur
  ou le responsable**.
- **Q2** : copie **seulement aux personnes qui peuvent voir le projet** de la réunion ; perte du droit : **copie retirée
  de leur poste, annoncé**.
- **Q3** : transcription non partagée : **citation gardée sur le poste**, mention « issue d'un enregistrement non
  partagé » chez les autres ; **lignes d'historique des enregistrements retirées de l'historique commun**.
- **Q4** : **deux choix** à l'arrêt : « Arrêter » ou « Arrêter et faire supprimer les copies reçues ».
- **Q5** : retrait de l'accord après un partage : **plus de nouveau partage ; copies signalées « accord retiré » ;
  suppression partout proposée à l'auteur**.
- **Conséquence à connaître** : l'enregistrement d'une personne absente ou partie ne peut être partagé par personne
  d'autre (le responsable peut seulement arrêter ou faire supprimer). **Recommandation de la coordination** (pas une
  décision) : faire valider Q2, Q4 et Q5 par votre délégué à la protection des données avant toute mise en service.
- **Travaux** : K révise l'ADR-K8 et M écrit sa partie selon ces choix ; nouvelle revue ; contrat ; code.
  Rapport : `reponses/REP-20260930-1255-R-35.md`.

### R-38 — Clôture de la mission 2 du chantier G — **confirmé, sous condition**
- **Confirmé** : la mission 2 de G (packs d'éléments, EC-39) est close **dès que ses suites mineures (LG5) sont
  vérifiées et intégrées** par la coordination ; périmètre de la mission seulement (forme de R-32) ; Windows non
  vérifié ; limites gardées dans `ECARTS.md`. **Condition non remplie au 2026-09-30 vers 12:55Z.**
  Rapport : `reponses/REP-20260930-1255-R-38.md`.

### M-8 — Mesure Windows de la transcription locale (R-34) — **confirmé**
- **Confirmé** : mesure sur **votre PC personnel** ; **corpus mixte** (un vrai enregistrement d'environ 30 min, avec
  l'accord des personnes et une transcription de référence tapée à la main, un corpus public si sa licence le permet, les
  voix de synthèse de la trousse) ; mesure lancée par **une session Claude Code sur ce PC, limitée au dossier des
  résultats** ; **huggingface.co et alphacephei.com ouverts** aux sessions Cloud (réglage que vous faites dans les
  réglages réseau de l'environnement).
- **Écart avec R-34 précisée, choisi par vous** : poste non garanti représentatif, un seul enregistrement réel ; le
  rapport de M le dira. Restent à vous, au moment de la mesure : relire et transmettre les résultats ; installer ou non
  le runtime Visual C++ si la trousse le demande.
- **Travaux** : M prépare le mode d'emploi de la session locale et adapte la trousse au corpus mixte ; vérification
  ciblée de la coordination ; remise de la trousse.
  Rapport : `reponses/REP-20260930-1255-M-8.md`.

### R-39 — Échéance et parallélisme — **confirmé**
- **Confirmé** : l'outil est à rendre **dans 2 à 3 jours** ; **tout continue** (aucun gel), y compris ce qui n'a jamais
  été lancé ; la coordination peut **créer autant de chantiers et d'agents que nécessaire** pour le maximum de tâches en
  parallèle (« tout continuer tu peux créer autant d'agent qu'il faut il faut pouvoir avoir un maximum de taches en
  parallèle »).
- **Inchangé** : procédure de contrôle des chevauchements (moment A avant chaque lancement), coordinateur unique,
  application desktop, aucune dépendance obligatoire, aucun achat de certificat, aucune licence définitive, aucune
  diffusion sans votre décision (R-24, R-25, R-33) ; ce qui n'est pas fini ou pas vérifié à l'échéance est écrit comme
  limite.
  Rapport : `reponses/REP-20260930-1325-R-39.md` (correction : la réponse a été reçue vers 14:0xZ, et non vers 13:22Z comme l'indique le rapport ; le rapport publié n'est pas modifié).

### R-40 — Priorité du chantier K — **confirmé** (« Conflits d'abord »)
- **Confirmé** : K traite d'abord les **conflits** (C4 : détection, arbitrage, traçabilité) ; le code du partage des
  enregistrements (R-35) vient ensuite ; ce qui n'est pas fini à l'échéance est écrit comme limite.
  Rapport : `reponses/REP-20260930-1430-R-40.md`.

### R-41 — Export sous un nom existant (EC-51) — **confirmé** (« Remplacer si confirmé »)
- **Confirmé** : le fichier est **remplacé si la personne a confirmé** le remplacement dans la fenêtre d'enregistrement ;
  **jamais un fichier du dossier de l'espace**. Remplacement atomique et tracé (choix techniques de la coordination).
  Rapport : `reponses/REP-20260930-1430-R-41.md`.

### R-42 — Continuité et automatisation — **confirmé**
- **Confirmé** (message du propriétaire du 2026-09-30, `docs/AUTOMATISATION.md`, commit `36cdf33`) : « Une question
  technique n'arrête jamais le travail : prends le choix réversible le plus sûr, note-le au registre comme « choix
  réversible, à revoir », et continue. Ne me remonte que la licence, la signature, la diffusion, une dépense, les données
  réelles ou la validation finale. Réduis les accusés de réception et les journaux de livraison au strict nécessaire ;
  npm run verify et lint:overlaps restent obligatoires avant chaque fusion. » Réveil horaire de la coordination,
  recette Windows nocturne (`DERNIER.txt` de `claude/recette-windows`), vérifications Linux automatiques (faux micro,
  Ollama, deux instances pour UC-42, LibreOffice) ; rien déclaré vérifié sans preuve.
- **Mise en œuvre** : les choix techniques réversibles des chantiers et de la coordination sont inscrits ci-dessous,
  section « Choix réversibles, à revoir ».

### R-43 — Essai de sécurité X4-1 des extensions à code — **confirmé** (« je suis ta recommandation »)
- **Question remontée** : la revue indépendante de X4 (`revues/2026-09-30-revue-independante-X4.md`) a laissé une réserve
  ouverte, X4-1 (ligne « Droits du processus hôte » de `EXTENSIONS_CODE.md` §4) : prouver, par un essai hors du produit,
  que le confinement que `src/main/extension-host/probe.ts` vérifie sur le vrai processus de rendu isolé fait bien
  **refuser par le système** les actions interdites (lire un fichier de l'utilisateur, lire les réglages et le coffre des
  secrets, ouvrir une connexion réseau directe, lancer un sous-processus). L'essai commandé le 2026-10-01 **n'a pas pu
  être exécuté** : l'environnement Cloud de l'intervenant refuse la construction d'un bac à sable (rapport
  `revues/2026-10-01-essai-X4-1.md`, sources versées). Deux voies possibles : (1) faire mener l'essai sur un poste de
  recette Linux où la construction d'un bac à sable est autorisée, ou (2) décider que la preuve par les attributs du
  noyau lus sur le vrai processus avant chaque exécution (`probe.ts`) suffit sous Linux.
- **Recommandation de la coordination, présentée au propriétaire** : **voie (1)**, la plus prudente. Ne pas se contenter
  de `probe.ts`. `probe.ts` lit bien les attributs du confinement sur le vrai processus avant chaque exécution et refuse
  explicitement sans eux ; mais il **lit** l'état attendu, il ne **prouve pas** qu'une action interdite est effectivement
  bloquée par le système (seul l'essai de bout en bout l'établit). La preuve empirique vaut la peine d'être faite une
  fois, sur un poste autorisé, avec les sources déjà prêtes.
- **Décision du propriétaire (2026-10-01, « je suis ta recommandation »)** : la coordination suit sa recommandation, soit
  la **voie (1)**. **X4 reste « non fait »** et le **code d'extension reste non activé sous Windows et macOS** (échec
  explicite) tant que l'essai X4-1 n'a pas été réellement mené sur un poste de recette Linux où la construction d'un bac
  à sable est autorisée (commande de lancement en annexe de `revues/2026-10-01-essai-X4-1.md` ; sources sous
  `revues/2026-10-01-essai-X4-1/`). La preuve de pleine fidélité (code natif dans le vrai processus) et Windows restent,
  comme avant, du ressort de la recette Windows (revue X4, suites coordination du 2026-09-30).
- **Portée** : décision de méthode de vérification, pas une fonction nouvelle ; rien n'est modifié dans le produit. Elle
  **ne débloque pas** l'activation ; elle fixe ce qu'il faut encore faire pour lever la réserve X4-1.
- **Suite** : la coordination transmet la décision au chantier N (responsable de X4 sous Linux) ; `EXTENSIONS_CODE.md` et
  STATUS (UC-38) le disent. L'essai lui-même attend un poste de recette Linux autorisé (point ouvert, non technique au
  sens de R-42 : il demande un poste, pas un choix réversible).

### R-44 — Fichiers d'essai sous licence libre pour les formats binaires — **confirmé** (« a »)
- **Question** (demande L-13 du chantier L) : prouver la lecture des `.vsd`, `.pub`, `.one` et `.mpp` binaires sans
  échantillon dans le dépôt (LibreOffice ne sait pas en écrire ; aucune donnée réelle permise).
- **Décision du propriétaire (2026-10-01 vers 15:25Z, « a »)** : option **(a)**, recommandée : reprise de fichiers d'essai
  publiés par des projets libres (par exemple libvisio et libmspub, licence MPL 2.0), après une **revue de licence écrite par
  L dans `docs/formats/`, fichier par fichier** ; fichiers intacts avec leur mention de licence et de provenance ; **dans les
  tests seulement, jamais dans l'installateur** ; aucune donnée réelle. Rapport : `reponses/REP-20261001-1525-R-44.md`.
- **Suite** : transmise au chantier L (LIV-20261001-1525-L) ; la revue de licence et les fichiers seront relus par un
  relecteur indépendant au moment C qui les intègre ; un fichier sans licence claire n'est pas repris (limite écrite).

### R-45 — Trois fichiers d'essai `.vsd` de libvisio (R-44) — **confirmé** (« a »)
- **Question** (relectures MC20-L-1, L-2, MC21-L-1) : accepter les trois `.vsd` de libvisio repris par L, dont la licence vient de la déclaration du projet, faits avec des modèles ou gabarits Microsoft, et dont les propriétés portent le nom d'un contributeur public et une société.
- **Décision du propriétaire (2026-10-01 vers 18:50Z, « a »)** : option **(a)**, recommandée : fichiers **acceptés tels quels**, dans les tests seulement, jamais dans l'installateur ; conditions de R-44 maintenues. Rapport : `reponses/REP-20261001-1850-R-45.md`.
- **Suite** : transmise au chantier L (LIV-20261001-1850-L) ; `2220019` et `8da8c53` intégrés au moment C MC22 ; revue de licence complétée par L (MC21-L-1).

### R-46 — Transcriptions de réunion partagées en équipe : six précisions — **confirmé** (« a »)
- **Question** (revue indépendante de l'ADR-K8 révision 4, questions A à F) : usage d'une transcription reçue, retrait de l'accord, poste qui quitte l'équipe, titre et date de la réunion, espaces déjà passés en équipe, sauvegardes du point.
- **Décision du propriétaire (2026-10-02 vers 12:48Z, « a »)** : option **(a)**, recommandée : les six propositions sont acceptées : **A** copie reçue en lecture seule (ni envoi externe ni export) ; **B** plus de remise après le retrait de l'accord, copies reçues signalées « accord retiré », suppression partout demandable par l'auteur ; **C** transcriptions reçues retirées d'un poste qui quitte l'équipe, dit avant la confirmation ; **D** titre et date transmis aux seuls lecteurs du projet ; **E** aucun espace réel passé en équipe (aucune correction pour d'anciens passages) ; **F** limite des sauvegardes du point acceptée, dite à l'écran avant de partager. Rapport : `reponses/REP-20261002-1250-R-46.md`.
- **Suite** : `docs/CONTRACTS.md` §9 : les propositions appliquées « d'ici R-46 » deviennent des règles, sans changement de fond ; information à K et M à leur prochaine relance (aucune reprise de code demandée). Conseil maintenu : faire valider Q2, Q4 et Q5 de R-35 par votre délégué à la protection des données avant toute mise en service réelle.

### R-47 — Signature de l'installateur Windows et mises à jour — **confirmé** (« a » pour le moment)
- **Question** : signature de l'installateur et des mises à jour (EC-18), options (a) à (e) du dossier `DOSSIER_SIGNATURE.md`.
- **Décision du propriétaire (2026-10-04, peu avant 23:30Z)** : « r-47 pour le moment on fait a on verra par la suite comment sa évolue » : option **(a)** pour le moment : aucun achat, installateur non signé, mises à jour manuelles, empreinte SHA-256 donnée avec chaque installateur. À revoir à l'initiative du propriétaire si l'usage s'élargit. Rapport : `reponses/REP-20261004-2330-R-47.md`.
- **Suite** : EC-18 reste ouvert (« non signé, R-47 a ») ; avis maintenu : jamais de mise à jour automatique sans signature.

### R-48 — Réunions d'un espace d'équipe : qui les voit, où elles sont copiées — **confirmé** (projet + invités ; limite refusée, option b)
- **Question** : titre et date d'une réunion copiés sur tous les postes de l'équipe et seulement masqués à l'écran (MC32-M-7) : (a) accepter la limite ; (b) réplication partielle par projet.
- **Décision du propriétaire (2026-10-04, peu avant 23:30Z)** : « il faut que tout les membres lié au projet et a l'équipe et s'ils sont invité voit la réunion », précisé par deux choix : **« Projet + invités »** (lecteurs du projet, plus les membres de l'équipe invités à la réunion même sans accès au projet) et **« Je refuse »** la copie sur tous les postes : option **(b)**, chaque poste ne reçoit que les projets que ses comptes peuvent lire, et une réunion n'est copiée que chez ses lecteurs et invités. Rapport : `reponses/REP-20261004-2330-R-48.md`.
- **Suite** : étude de conception chiffrée demandée au chantier K (réplication partielle par projet, réunions synchronisées vers lecteurs et invités, participant relié à un compte), présentée au propriétaire avant toute construction ; R-46 D étendue aux invités ; point ouvert : les invités reçoivent-ils aussi enregistrements et transcriptions (aujourd'hui : non, R-46) ?
- **Choix du propriétaire sur l'étude ADR-K11 (2026-10-05, vers 09:00Z)** : rapport `reponses/REP-20261005-0900-R-48-choix.md`.
  - Invité : un collègue est invité par toute personne qui peut modifier la réunion (Q-18) ; il a la lecture seule (Q-2 ; Q-19 sans objet).
  - Ce que voit l'invité : un intitulé neutre pour les points repris d'un élément (Q-3), le compte rendu entier et les décisions et actions créées par la réunion (Q-14), le brouillon partagé avec les participants (Q-7), le nom du projet (Q-15). Pas d'enregistrements ni de transcriptions (Q-1). Une personne extérieure reste un nom (Q-8).
  - Accès partiel : le poste ne reçoit que sa partie, en lecture seule (Q-10) ; les éléments cachés par une règle ne sont pas copiés (Q-11).
  - Dépendances vers un projet non lu : titre et état de l'élément (Q-13, Q-12).
  - Limites acceptées : Q-6, Q-5, Q-16 (enregistrements personnels effacés), Q-20.
  - Poste partagé : seulement ce que lit le compte qui synchronise (Q-4).
  - Serveur : une machine ou un compte réservés à cet usage (Q-17).
  - Construction **en parallèle** de l'ergonomie, après contrôle des chevauchements (Q-9).
  - Coût estimé [H] : 33 à 54 cycles, plus Q-3, Q-7 et Q-11 non chiffrés. Suite : moment A de la construction avec K.
- **Q-21 — répondue le 2026-10-06 à 13:47Z : option (b)** (« Q-21 b » ; rapport `reponses/REP-20261006-1347-R-48-Q21.md`) : l'invité reçoit le compte rendu et le brouillon tels quels, titres compris ; l'intitulé neutre ne remplace le titre que dans la liste des points consultée avant la réunion ; aucun coût de plus (construction estimée à 38 à 65 cycles, hypothèse). Confirmation MC68-K-5 sans réponse explicite : fonctionnement actuel gardé (brouillon lisible aussi par les lecteurs du projet), choix réversible de la coordination (R-42), à confirmer par le propriétaire. Suite : moment A de la construction avec K. Texte de la question :
- **Question Q-21** (étude ADR-K11 v4 de K, intégrée au moment C MC68 ; formulation corrigée par la coordination, revue MC68-K-1). Le compte rendu d'une réunion reprend, en tête de chaque point, le titre de l'élément du projet inscrit à l'ordre du jour. Vous avez choisi un intitulé neutre pour l'invité (Q-3) et le compte rendu entier (Q-14). Pour l'invité :
  - **(a)** remplacer aussi ces titres d'en-tête par l'intitulé neutre, dans le compte rendu et le brouillon qu'il reçoit (les membres du projet gardent le compte rendu tel quel ; l'invité reçoit une copie signalée comme adaptée ; **2 à 3 cycles de plus** selon l'étude v5 de K, corrigé le 2026-10-05 vers 12:10Z, revue MC69-K-1 ; total de la construction : 40 à 68 cycles avec (a), 38 à 65 avec (b)) ;
  - **(b)** lui remettre le compte rendu et le brouillon tels quels, titres compris (l'intitulé neutre ne remplace alors le titre que dans la liste des points de la réunion qu'il consulte avant la réunion, pas dans le compte rendu ; aucun coût).

  Dans les deux cas, un titre que quelqu'un tape ou modifie à la main dans le texte (notes, compte rendu) reste lisible par l'invité. Limite de (a) (revue MC69-K-3) : si l'intitulé d'un point est modifié après la préparation du brouillon, l'ancien titre déjà écrit en tête du point n'est pas retrouvé et reste lisible par l'invité.
- **Confirmation demandée avec Q-21** (revue MC68-K-5) : le brouillon du compte rendu, partagé « avec les autres participants, invités compris » (Q-7), est aussi lisible par les lecteurs du projet qui ne participent pas à la réunion (c'est déjà le cas aujourd'hui pour tout lecteur du projet). L'autre choix, réserver le brouillon aux seuls participants, demanderait une autre conception, non chiffrée. Précision sans question : une personne limitée par une règle (« seulement mes éléments ») reçoit une copie partielle du projet en lecture seule ; elle ne peut plus modifier, depuis ce poste, même ses propres éléments (conséquence de Q-10 (ii)).

### R-49 — Recette Windows de nuit — **confirmé** (autorisée)
- **Décision du propriétaire (2026-10-04, peu avant 23:30Z)** : « recette de nuit je valide » : remplacement répété de l'installation de Project OS chaque nuit et publication automatique des rapports sur `claude/recette-windows`. Rapport : `reponses/REP-20261004-2330-R-49.md`.
- **Suite** : mise en place par l'agent de la prochaine recette, avec contrôle préalable du nom du compte dans le rapport publié (`docs/RECETTE_WINDOWS_AGENT.md` §0.3, `755e5bf`).

### R-50 — Ergonomie et design — **demande confirmée** (audit maintenant)
- **Demande du propriétaire (2026-10-04, peu avant 23:30Z)** : « il va falloir voir pour la partie design et utilisation si tout le reste est terminé car c'est pas intuitif pour le moment » ; précision : « Audit maintenant ». Rapport : `reponses/REP-20261004-2330-R-50.md`.
- **Suite** : audit d'ergonomie en lecture seule fait par un auditeur indépendant (2026-10-05) et publié : `docs/ergonomie/2026-10-05-audit/AUDIT.md` (48 constats : 6 bloquants pour un débutant, 29 gênants, 13 cosmétiques ; propositions R1 à R12, M1 à M7, L1 à L3 ; 10 questions au propriétaire). Aucun chantier de construction avant les choix du propriétaire.
- **Choix du propriétaire sur l'audit (2026-10-05, vers 09:00Z)** : rapport `reponses/REP-20261005-0900-R-50-choix.md`.
  - Gains rapides lancés (Q0).
  - Deux modes, « Essentiel » et « Complet » (Q1).
  - Écran « Mon travail » : retards, réunions de la semaine, décisions, propositions (Q2).
  - **Autre découpage (Q3)** : menus et tableaux de bord personnalisables par l'utilisateur, à partir de modèles prêts à l'emploi.
  - Mentions de vérification regroupées dans Aide › État de vérification (Q4).
  - Échelles et seuils de base proposés au propriétaire, qui les valide (Q5).
  - Vouvoiement, phrases courtes, exemples neutres (Q6).
  - Charte neutre à proposer (Q7).
  - **Q-22 (posée le 2026-10-05 vers 15:10Z, moment C MC72) — charte neutre proposée par le chantier U** (`docs/ergonomie/CHARTE.md`, captures côte à côte `docs/ergonomie/2026-10-05-charte/` : quatre écrans en option A et en option B, présentées au propriétaire sur la page « Charte Project OS » (https://claude.ai/artifact/UzxeZTXC42Qzfgm9rn2zQ4, privée) ; rien n’est appliqué à l’application) : (1) **option A** (base actuelle rangée : barre latérale sombre, bleu actuel ; proposition principale de U : la charte « range plus qu’elle ne change ») ou **option B** (barre latérale claire, bleu principal plus foncé #2b5797) ? (2) garder **« Project OS »** comme nom affiché en attendant le nom définitif ? (3) **icônes dans le menu** : oui ou non (si oui, bibliothèque sous licence permissive proposée avec sa revue de licence) ? Contrastes calculés conformes dans les deux options ; non vérifiés sous Windows. Sans réponse, rien n'est appliqué (les jetons techniques peuvent être ajoutés sans changer l'apparence).
  - **Q-22 — répondue le 2026-10-06 à 13:47Z** (rapport `reponses/REP-20261006-1347-R-50-Q22.md`) : « mettre des icones pour avoir quelque chose de visuel en plus du texte mais ne pas surcharger le menu et les pages, sur le style et charte graphique je n'ai rien pour le moment je te laisse carte blanche afin de me proposer le meilleur résultat visuel ». (3) **Icônes oui**, en plus du texte, sans surcharge (`lucide-react`, avec Q-23) ; (1) **carte blanche** : U choisit la combinaison qui donne le meilleur résultat visuel, l'applique et la présente avec captures avant et après (choix réversible de la coordination, R-42 ; règles « sans surcharge » dans le rapport) ; (2) [H] « Project OS » reste le nom affiché jusqu'au nom définitif.
  - Écrans prioritaires : Réunions, Portefeuille, Documents, Méthodes (Q8).
  - Construction directe, sans maquette (Q9), en un lot complet (Q10).
  - Choix réversible de la coordination (R-42) : la personnalisation est propre à chaque personne ; imposer un modèle à d'autres reste un point ouvert, présenté avec la construction. **Précisé par R-51** (ci-dessous) : la disposition suit la personne d'un poste à l'autre ; un modèle d'équipe se propose, jamais ne s'impose. Suite : moment A du chantier U (ergonomie).

### R-51 — Personnalisation de l'interface : portée, équipe, droits, ordre — **confirmé**
- **Questions de la coordination (2026-10-05, vers 09:40Z)**, posées pendant le moment A du lot d'ergonomie (quatre choix qui reviennent au propriétaire). Rapport : `reponses/REP-20261005-0945-R-51.md`.
- **Décisions du propriétaire** :
  - **Portée : « Me suit partout »** : la disposition d'une personne (menu, « Mon travail », tableaux de bord) est copiée par le serveur d'équipe sur ses autres postes.
  - **Équipe : « Proposer, jamais imposer »** : un responsable peut publier un modèle d'équipe ; chacun l'adopte puis le modifie pour lui.
  - **Droits : « Masquées par défaut »** : une rubrique qu'une personne ne peut pas utiliser est absente de son menu, toujours accessible dans « Toutes les rubriques » avec le refus expliqué ; masquer n'est pas une protection, les droits restent contrôlés par le noyau.
  - **Ordre : « Tout dans le même lot »** : menu, « Mon travail » et tableaux de bord des projets ensemble (l'option conseillée, « Mon travail d'abord », n'est pas retenue).
- **Ce qu'en tire la coordination [H]** : préférences rattachées au compte, stockées dans l'espace ; en espace individuel, elles restent dans l'espace et dans ses sauvegardes ; tant que la réplication partielle de R-48 n'est pas construite, tout l'espace est copié sur tous les postes de l'équipe, et la disposition d'une personne y est présente sans être affichée aux autres (à dire dans le guide). Portée « par compte » demandée à K dans le lot de contrat de R-48 (L0). Étude ADR-U1 du chantier U relue avant toute construction de la personnalisation ; coût non chiffré à ce jour.
- **Toujours visibles, même personnalisé** : compte et changement d'espace, Aide, « Toutes les rubriques » ; bandeaux (verrou, lecteur réseau, ouverture, saisie récupérée, conflits) ; refus expliqués, mentions R-26, accords d'enregistrement (R-31) ; avertissements de contenu actif (R-16) et d'irréversibilité ; notifications d'erreur ; panneaux d'extension.
- **Suite** : chantier U (ergonomie), fiche `../chantiers/U-ergonomie.md`, moment A du 2026-10-05.
- **Limite dite au propriétaire (2026-10-05, vers 12:30Z, compte rendu du moment C MC69)** : sur un poste partagé, la disposition d'une personne ne la suit que si son compte est celui qui synchronise ce poste (règle de remise de l'ADR-K11 v5 §4, MC69-K-6 ; choix réversible de la coordination). Rappel MC71-UC-8.

### R-52 — Durées réelles, reprise de bibliothèques existantes, rythme des moments C — **confirmé**
- **Question du propriétaire (2026-10-05, vers 16:35Z)** : pourquoi certaines fonctionnalités notent « deux semaines de code », alors qu'il était prévu de reprendre des outils déjà codés par d'autres. Réponse de la coordination : les semaines viennent des estimations de l'audit d'ergonomie (développeur humain, hypothèses) ; la durée réelle vient des allers-retours de relecture et des décisions en attente ; D-06 reste en vigueur dans les limites de D-16 (licence propriétaire : GPL et AGPL exclues), mais des blocs ont été écrits à la main alors que des bibliothèques permissives existent. Rapport : `reponses/REP-20261005-1650-R-52.md`.
- **Décision du propriétaire (vers 16:45Z)** : « Oui, Oui, je veux » : (1) estimations en durée réelle ; (2) inventaire de ce qui peut être repris d'une bibliothèque compatible, présenté avec la licence de chaque bibliothèque ; (3) relecture dès qu'un chantier pousse, au lieu d'attendre la minute 47.
- **Q-23 (posée le 2026-10-05 vers 17:15Z) — inventaire des bibliothèques** (`../chantiers/controle/analyse-2026-10-05-inventaire-bibliotheques.md` ; page « Bibliothèques à reprendre », https://claude.ai/artifact/MaK2iv6UPLqgyjVbDTwQEb, privée) : reprises proposées par la coordination : (1) messagerie `imapflow` (MIT) et `nodemailer` (MIT-0), chantier M, 4 à 6 cycles ; (2) fusion du brouillon partagé `node-diff3` (MIT), chantier K avec R-48, 1 à 2 cycles ; (3) PDF par `printToPDF` d'Electron (déjà inclus), chantier L, 2 à 3 cycles ; (4) icônes `lucide-react` (ISC), avec la réponse à Q-22 (3). Fonctions à trancher avant toute bibliothèque : planning interactif, calendrier semaine et jour, texte mis en forme, graphiques, graphe des dépendances à l'écran, écriture en direct à plusieurs. Écartées (sécurité ou abandon) : `xlsx` publié sur npm, `expr-eval`, `exceljs`. Licences MPL, LGPL, EPL et doubles : non nécessaires aujourd'hui. Rien n'est adopté avant la réponse.
- **Q-23 — répondue le 2026-10-06 à 13:47Z** (rapport `reponses/REP-20261006-1347-R-52-Q23.md`) : « on reprend tout ceux qu'on a le droit et surtout validé par les autres utilisateurs en terme de qualité et avis, le reste on developpe nous mêmes du coup ». Règle : une bibliothèque est reprise si on a le droit de l'utiliser (licence permissive, D-16 ; aucun module payant ; hors ligne) et si elle est reconnue (largement employée, entretenue, sans faille connue non corrigée) ; sinon, développement par le projet. Reprises : `lucide-react` (U), `node-diff3` (K, lot L4), `printToPDF` (L), `imapflow` et `nodemailer` (M). Fonctions à venir : bibliothèque reconnue d'abord quand elles sont construites (Gantt, calendrier semaine et jour, texte mis en forme, graphiques, graphe à l'écran) ; écriture en direct à plusieurs non demandée. Code maison déjà fait et essayé gardé quand aucune bibliothèque ne fait ce qu'il fait ou que le gain est faible (choix réversible de la coordination, R-42 ; liste dans le rapport). Paquets ajoutés par la coordination (pré-câblage, CH-13), puis livrés aux chantiers.
- **Suite** : règles 14 et 15 des chantiers (`../chantiers/README.md`) et règle 0 de `../DEPENDENCIES.md` ; inventaire demandé à un analyste indépendant ; guetteur des poussées dans la session de coordination (lecture toutes les minutes, regroupement de trois à dix minutes, un seul `verify` par intégration), routine horaire gardée en secours (une routine plus fréquente est refusée par la plateforme : intervalle minimal d'une heure, constaté le 2026-10-05 à 16:55Z).

### R-53 — Suites de la reprise du 2026-10-14 : douze sujets — **confirmé**
- **Réponse du propriétaire (2026-10-15)**, aux options présentées à sa demande (« Propose moi plusieurs réponse par sujet ouvert et dit moi ta recommandation ») : « 1B, 2B, 3B, 4C, 5C, 6A+B, 7A, 8C, 9A, 10A, 11A, 12B ». Toutes les recommandations de la coordination sont retenues. Rapport : `reponses/REP-20261015-R-53.md`.
- **Confirmé** : (1) jetons du point sans échéance : date limite à 90 jours ; (2) valeur égale au nom de compte du propriétaire : valeur fictive, historique non réécrit ; (3) fusibles Electron : `NODE_OPTIONS` coupé et application chargée depuis `app.asar` seulement (les composants de `resources/` restent hors archive), `RunAsNode` et inspection gardés, contrôle au paquetage ; (4) scrypt N = 2^17 pour les fichiers POSENC ; (5) recette de nuit Windows non réinstallée, lancée à la demande ; (6) qualification Windows : GitHub Actions Windows pour les essais automatiques, machine virtuelle Windows 11 locale pour l'installateur, l'audio et la recette ; (7) pas de signature, diffusion de test restreinte jusqu'à la qualification Windows ; (8) portée d'un objet disparu retrouvée par son opération de création, sinon retenu et poste réaligné ; (9) opération mixte : écart consigné au point, signal au tirage, réalignement du poste ; (10) règles de masquage appliquées à la liste des éléments produits d'une réunion pour ses invités, compte rendu envoyé ; (11) lecteur ONE confiné par Bubblewrap comme ODB ; (12) recette humaine sous Windows 11 après la qualification de l'installateur.
- **Fait** (essais rouges avant, verts après, sauf (2), simple substitution de donnée vérifiée par recherche dans l'arbre) : `89fc01a7` (1), `ca9fede8` et `81643bf6` (2 : valeur, puis son nom court 8.3), `52f7acea` (3), `1f3ed12a` et `641c5bed` (4 : `1f3ed12a` cassait quatre parcours e2e sous Electron, corrigé par `641c5bed`), `9297ffa4` (8), `49a6686a` (9), `b513e216` (10), `fe8dc924` (11) ; suites de la revue indépendante du même jour (19 constats retenus sur 28) : voir le rapport.
- **Précisions du propriétaire (2026-10-15, après le premier rapport)** : (8) « il faut régler le problème, aucune erreur dans l'application » — la seconde moitié de l'option C est appliquée : un objet disparu de portée introuvable (journal antérieur à `sync.0012`) est retenu pour les postes qui savent se réaligner, l'écart est consigné au point et le poste se réaligne ; (10) « on envoie le compte rendu » — brouillon et versions du compte rendu sont remis à tout invité, partiel compris (Q-21 (b) maintenu), la règle de masquage ne vaut que pour la liste des éléments produits ; (2) « il faut que ce soit propre » — plus aucune valeur réelle dans l'arbre (nom de compte, nom court 8.3, second nom de dossier de profil) ; pointe de `claude/recette-windows` corrigée par un commit non destructif (`c7bcfa4b`, choix du propriétaire parmi trois options) ; historique et autres branches non réécrits.
- **Non lancé** : aucune exécution GitHub Actions Windows (quota facturable, accord à chaque exécution ; proposition chiffrée dans le rapport) ; aucune tâche ni routine relancée ; machine virtuelle à fournir par le propriétaire.
- **Inchangé, réservé au propriétaire** : distribution, licence (relecture par un juriste), données réelles, validation finale.

## Choix réversibles, à revoir (R-42)

| Date | Choix | Auteur | Où |
|---|---|---|---|
| 2026-09-30 | ADR-K8 : retrait d'une portée d'autorisation = plus de nouveau partage, partages en cours listés à l'auteur et au responsable ; nouvel accord après un retrait = partage rouvert seulement pour les enregistrements faits après lui ; jeton refusé = copies masquées jusqu'à un jeton valable | coordination | `revues/2026-09-30-revue-ADR-K8-r3.md` (ADK9-8, ADK9-17) |
| 2026-09-30 | Vague 7 (revue du moment A) : P renvoie à « Membres et rôles » de K pour le passage en équipe (V7-01) ; pas de second test d'API (V7-02) ; O publie d'abord un contrat seul de `hosting.*`, et P attend ce contrat pour démarrer un point (V7-03) ; entrée « Rejoindre » dans la section de P, accueil plus tard (V7-04) ; R3 suspendu jusqu'à un mécanisme commun d'export (V7-08) ; R6 déclare les nouveaux formats hors des déclarations existantes, la coordination branche et régénère la matrice (V7-09) ; R2 par ajouts, R4 bancs nouveaux, R5 budget seulement (V7-11, V7-12) ; `ANOMALIES.md` de Q décrit et prouve, la coordination recopie dans `ECARTS.md` (V7-14) | coordination | `revues/2026-09-30-revue-moment-A-vague7.md` ; `revue-2026-09-30-moment-A-vague7.md` §8 |
| 2026-09-30 | R-41 (EC-51) : remplacement atomique, tracé ; si la plateforme ne demande pas, l'application demande avant de remplacer | coordination | `reponses/REP-20260930-1430-R-41.md` |
| 2026-09-30 | V7-08 (R-41) : mécanisme commun des exports = paramètre `overwrite` existant + aide nouvelle `src/backend/util/export-target.ts` (R, réutilise `writeFileAtomic`/`copyFileAtomic`) + méthode additive `shell.chooseSaveTarget` (`replaceConfirmed`) ; `shell.chooseSaveFile` inchangée ; migration de chaque export par son responsable | coordination | LIV-20260930-1540-R ; registre `UC25.remplacer-export` |
| 2026-09-30 | R-42 : vérification à deux instances (UC-42) confiée à Q (tests hors `verify`), vérification LibreOffice à L, micro simulé et Ollama à M | coordination | registre `UC42.verif-deux-instances`, `UC23.verif-libreoffice`, `UC30.verif-micro-simule` |
| 2026-09-30 | Réponses aux demandes O-1, O-2, P-1 à P-3, Q-1 à Q-4, R-1 à R-6, L-8 à L-11, M-9, S-1 et au contrat de G pour N | coordination | `reponses/REP-20260930-1845-VAGUE7.md` |
| 2026-09-30 | Réponses aux demandes R-7, L-12, M-10, M-11, Q-5 ; table de l'ADR-K8 qui fait foi = fiche de K à `b30795c` (remplace la réponse à MC10-M-2) ; accès prudent à la messagerie (administration) ; relecture X4 interne à N non comptée comme revue indépendante (MC11-N-1) ; S intégré par un commit écrasé | coordination | `reponses/REP-20260930-2130-MC11.md` |
| 2026-09-30 | Branchement des formats du lot R6 (NOUVEAU-V7-09) fait par L, responsable de la liste agrégée et de l'inventaire, avec autorisation ponctuelle sur `tests/unit/formats-coordination.test.ts` ; X4-1 (essai d'évasion par code natif) exigé avant de déclarer X4 fait | coordination | LIV-20260930-2210-L, LIV-20260930-2200-N ; `revues/2026-09-30-revue-independante-X4.md` |
| 2026-09-30 | Moment C MC12 : table de l'ADR-K8 « 404 → copie retirée » (MC12-K-6) ; QA-05 : un aperçu refusé ne montre que le refus (MC12-Q-1) ; S-2 option (a) ; chevauchements acceptés CH-40 (R, bloc `baselines.compare`) et CH-41 (N, fichiers demandés), renumérotés CH-42 et CH-43 le 2026-10-01 (doublons, MC17-EC58-8) ; O non intégré (MC12-O-1) | coordination | `revues/2026-09-30-moment-C-MC12-*.md` ; LIV-20260930-2345 |
| 2026-10-01 | Moment C MC13 : dix chantiers intégrés ; QA-06 (catalogue d'accès de `phases.assignRole`) livrée à K, gravité ramenée à mineure (MC13-Q-1) ; MC12-K-2 sans réalignement de révision accepté à revoir ; X4-3 : critère « tentative tracée » gardé | coordination | `revues/2026-10-01-moment-C-MC13-*.md` ; LIV-20261001-0045 |
| 2026-10-01 | Moment C MC14 : dix chantiers intégrés ; QA-07 (proposition acceptée au point restée rejetable sur un autre poste) gravité « majeure » gardée, livrée à K avec la régression MC14-K-1 ; `phases.assignRole` gardé dans le groupe `projects` choisi par K (demande R-8 de R, à revoir) ; lecture MPX et XML de projet à borner pendant l'analyse livrée à R (MC14-R-1 = MC14-L-1) ; N-10 répondue (état de X4 réécrit dans `EXTENSIONS_CODE.md`) ; contrôle d'alignement du guide gardé hors de `verify`, lancé par la coordination à chaque intégration (MC14-S-2, à revoir) | coordination | `revues/2026-10-01-moment-C-MC14-*.md` ; LIV-20261001-0125 |
| 2026-10-01 | Moment C MC15 : neuf chantiers intégrés (K, O, P, M, L, Q, N, G, S) ; **R non intégré** (non levée : borne de lignes de la lecture partagée qui coupe avant celle de L sans annonce, e2e de L en échec ; régression MC15-R-3) ; MC15-L-1 : R place sa borne de lignes au-dessus de celle de L et signale ses coupures, L les annoncera ensuite ; K-16 : option (b) gardée, (a) en écart EC-56 ; K-15 : méthode du noyau écrite par R, écriture directe de K acceptée d'ici là ; N-11 : X4-1 confié à un essai indépendant commandé par la coordination (piste B, confinement équivalent, hors du produit), piste A et Windows à un poste de recette ; EC-57 (lecture CSV quadratique) repris par la coordination ; tous ces choix réversibles, à revoir | coordination | `revues/2026-10-01-moment-C-MC15-*.md` ; LIV-20261001-0230 |
| 2026-10-01 | Moment C MC16 : K, O, P, M, Q, S, L, N, G et R intégrés (R levée sous réserves) ; EC-57 de la coordination intégré ; EC-58 intégré en partie (bornes du tableau lu), reste ouvert (MC16-EC58-1 : bornage des lignes avant le plan d'import) ; borne de colonnes à aligner sur les 500 correspondances du contrat d'import (MC16-EC58-4) ; **MC16-R-1** : R intégré avant que L affiche ses coupures (L ne peut lire `cut` qu'une fois R dans l'assemblage ; limite écrite dans `STATUS.md`, affichage en tête de la relance de L) ; **MC16-K-5** : écriture directe de K dans `events` acceptée provisoirement, comprise dans la méthode du noyau que R écrira (K-15) ; **N-12** : trace des accords propres au poste gardée dans l'historique commun (option a ; elle n'ouvre aucun droit) ; **L-13** : (2) écrivain `.vsdx` pur chez L (`src/core/formats/`), action d'export dans l'onglet « Dépendances » ajoutée par la coordination (F clos) après intégration de l'écrivain ; (3) export XML de projet (MSPDI) écrit par L sur la lecture de R désormais intégrée, après l'affichage des coupures ; (1) d'ici la réponse du propriétaire à R-44, limite écrite « lecture non prouvée faute d'échantillon » ; tous ces choix réversibles, à revoir | coordination | `revues/2026-10-01-moment-C-MC16-*.md`, `revues/2026-10-01-verification-EC57.md`, `…-EC58.md` ; LIV-20261001-0910 |
| 2026-10-01 | Moment C MC17 : K, O, P, M, R, L, Q, N, G, S intégrés ; suite d'EC-58 et P-8 de la coordination intégrées ; **MC17-L-1 / MC17-R-1** (test de L dépendant de la formulation de R) : corrigé par L dans son test (vérification de son annonce, pas du texte de R ; livraison ciblée LIV-20261001-1150-L) ; **R-9** : option (a), `recordedAs` facultatif dans `RecordInput` (`src/backend/workspace/session.ts`), **autorisation ponctuelle à R** de faire cet ajout ; **P-8** : copie d'un secret par le processus principal (`shell.copySecret`, `shell.clearCopiedSecret` ; empreinte seule ; effacement à 60 s, à la demande et à la fermeture, seulement si le secret est encore là), option plus prudente que (1) ; précision du catalogue des droits demandée à K (toujours permises, concernent le poste) ; **EC-46 fermé** (limite écrite) ; **EC-58** reste ouvert (emploi de `maxRecords` demandé à R puis à M) ; **MC17-S-2** : capture de N à refaire (défiler jusqu'au compte rendu) ; tous ces choix réversibles, à revoir | coordination | `revues/2026-10-01-moment-C-MC17-*.md`, `…-verification-EC58-suite.md`, `…-verification-P8.md` ; LIV-20261001-1150 (L, ciblée) et LIV-20261001-1200 |
| 2026-10-01 | Moment C MC18 : K, O, P, M, R, L, Q, N, G, S intégrés ; coordination intégrée (P-8 suite `7a21786`, EC-58 mineurs `5e3c24c`, `db66460`, export `.vsdx` des dépendances `1b3fa90` (L-13 (2)), lecture XLSX bornée `b6eb29a` + `53b688e`) ; **R-10 option (b)** : entrée CH-44 du registre (méthodes K-15 de R dans `proposals.ts`, `recordedAs` dans `session.ts`) ; **MC18-K-1 / MC18-Q-1** : proposition remise « en attente » par `resetReplicatedDecision` quand le point refuse une acceptation hors ligne, écart d'objet non réalignable gardé visible ; **MC18-R-2** : décision du point de même statut (autre opération) : rien n'est remplacé ; **MC18-S-1** : borne de colonnes de 500 dans `STATUS.md` (choix réversibles, R-42) | coordination | revues `revues/2026-10-01-moment-C-MC18-*.md`, `…-verification-coord-MC18.md`, `…-revue-export-vsdx.md` |
| 2026-10-01 | Moment C MC19 : K, O, P, M, R, L, Q, N, G, S intégrés ; coordination intégrée (export `.vsdx` : `8c997e9`, `78c288e` ; suites mineures `5764a44`, `ca10195` ; XLSX `47b9d5e` ; presse-papiers `1f4e9d4`) ; **MC19-R-2** : décision du point de même statut : rien n'est modifié si une opération du point est déjà portée ou si la décision locale vient d'une politique ; **MC19-L-1** : export du graphe déclaré couvert (marque `formats:vsdx:export`) ; **MC19-L-3** : une perte annoncée dans l'aperçu ne refuse pas l'export ; **MC19-K-8** : objet d'un projet non lisible masqué dans les dépendances et l'export ; **MC19-R-1 / M-5** : signal `blankTail` (classeur lu comme complet si seules des lignes sans valeur suivent la borne) (choix réversibles, R-42) | coordination | revues `revues/2026-10-01-moment-C-MC19-*.md`, `…-verification-coord-MC19.md` |
| 2026-10-01 | Moment C MC20 : K, O, P, M, Q, N, G, S intégrés ; L intégré sans `2220019` (fichiers tiers de R-44 : question R-45 au propriétaire) ; **R non intégré** (MC20-R-1 : perte silencieuse de valeurs dans un CSV à fin vide, même règle qu'au moment C MC15) ; coordination intégrée : **K-17** option (a) par un appel imbriqué de `portfolio.dependencies` (le module du portefeuille ne peut pas importer celui des droits) (`d7191dc`) ; `blankTail` de la lecture CSV (`4da4aa4`) ; **MC20-M-1** : refus d'écrire dans un classeur coupé gardé, mais lecture complète et réécriture fidèle d'une feuille sous une borne de taille (proposition 8 Mio) ; **MC20-K-4** : « prendre acte » suffit pour des valeurs réalignables ; K-16 : réponse du moment C MC15 rappelée (option (b), EC-56) (choix réversibles, R-42) | coordination | revues `revues/2026-10-01-moment-C-MC20-*.md` ; LIV-MC20 |
| 2026-10-01 | Moment C MC21 : O, P, M, R, Q, N, G, S intégrés (R : MC20-R-1 et MC19-R-1 levés ; M : MC20-M-1, M-2 levés) ; **K non intégré** (MC21-K-1 bloquant : un compte qui lit un objet ou un type d'un projet voyait en clair tous les objets liés de ce projet) ; **L en attente de R-45** (relance posée sur les fichiers tiers) ; **règle de masquage des dépendances** : une extrémité est en clair seulement si le compte peut lire cet objet (`items.get`), ou si elle appartient au projet demandé et que le compte a « Lire les dépendances » sur ce projet ; « Lire les dépendances » sur tout l'espace ne lève pas le masque des autres projets ; MC21-R-1 : un guillemet jamais refermé après la coupe reste refusé (sens prudent) (choix réversibles, R-42) | coordination | revues `revues/2026-10-01-moment-C-MC21-*.md` ; LIV-MC21 |
| 2026-10-01 | **R-45 confirmée** (« a ») : les trois `.vsd` d'essai de libvisio acceptés tels quels (tests seulement, conditions de R-44) | **propriétaire** | `reponses/REP-20261001-1850-R-45.md` |
| 2026-10-01 | Moment C MC22 : M, R, S intégrés (levée) ; L intégré avec `2220019` et `8da8c53` après R-45 (relance relue au moment C MC21, levée sous réserves ; MC21-L-1 en cours chez L) ; K, P, Q et la nouvelle relance de L reportés au moment C MC23 (poussés pendant la relecture) ; MC22-M-2 (colonne au-delà de GS) écrit comme limite (choix réversible, R-42) | coordination | revues `revues/2026-10-01-moment-C-MC22-*.md`, `…-MC21-L.md` ; LIV-MC22 |
| 2026-10-01 | Moment C MC23 : P, Q, L, M, R, S intégrés ; **K non intégré** (levée sous réserves, mais MC23-K-1 : la règle de masquage fixée au moment C MC21 laissait un compte qui lit les dépendances de tout l'espace voir les objets d'un projet qu'il ne lit pas en demandant l'onglet de ce projet) ; **règle de masquage corrigée** : une extrémité est en clair seulement si le compte peut lire cet objet (`items.get`), ou si elle appartient au projet demandé et que le compte peut lire ce projet (`projects.get`) ou a « Lire les dépendances » attribué sur ce projet précisément ; une permission sur tout l'espace ne lève jamais le masque d'un projet non lisible ; MC23-K-2 : le contexte (nom du projet) d'un objet lisible n'est pas masqué ; **L-16** : option (a), constat connu écrit comme retrait (CH-45) ; MC23-L-2 : `check-overlaps --chantier` insensible à la casse (`40cea59`) ; MC23-P-1 : copie en échec à ajouter à l'e2e de P (choix réversibles, R-42) | coordination | revues `revues/2026-10-01-moment-C-MC23-*.md` ; LIV-MC23 |
| 2026-10-01 | Moment C MC24 : P, M, L, Q, S, R intégrés ; **K non intégré** (non levée, MC24-K-1 : une permission sous condition sur un projet comptait comme « Lire les dépendances » attribué sur ce projet) ; **règle de masquage, forme définitive** (remplace celles des moments C MC21 et MC23) : une extrémité est en clair seulement si le compte peut lire cet objet (`items.get`), ou le projet de l'objet (`projects.get`), ou a « Lire les dépendances » attribué sans condition sur ce projet précisément ; une permission sur tout l'espace ou sous condition ne lève jamais le masque ; la règle ne dépend plus du projet demandé ; MC24-R-2 : un chemin court hors de `$SP` admis pour les seuls parcours Electron des relecteurs (socket), retiré à la fin ; outil de contrôle : valeur vide refusée (`17c0e1f`) (choix réversibles, R-42) | coordination | revues `revues/2026-10-01-moment-C-MC24-*.md` ; LIV-MC24 |
| 2026-10-01 | Moment C MC25 : **K intégré** (LK19 levée : règle de masquage définitive tenue), M, L, Q, S, P, R intégrés ; outil de contrôle des chevauchements : test de portée sur l'ensemble exact des constats (`4bc08b9`) ; MC25-L-1 : l'inspection du paquet construit (fichiers tiers absents) entre dans la recette de l'installateur de la coordination ; MC25-S-2 : seuil de poids des images du guide en Mio ; MC25-M-2 : `x:r` préfixé refusé (choix réversibles, R-42) | coordination | revues `revues/2026-10-01-moment-C-MC25-*.md` ; LIV-MC25 |
| 2026-10-01 | Moment C MC26 : K, M, Q (levée sous réserves, MC26-Q-1 : outil de test), S, P, R, L intégrés ; travaux de la coordination relus et intégrés : MC20-K-2 côté onglet (extrémité masquée par son seul libellé neutre, sans bouton ni projet), MC25-L-1 (inspection du paquet construit après `dist:win` et `dist:linux` ; règles : racine de `app.asar` limitée à `dist/` et `package.json`, aucun fichier au contenu d'un fichier de `tests/` à partir de 64 octets, aucun lien symbolique, dossier dépaqueté supprimé avant la construction, installateur retiré si refusé), MC18-R-3 et MC26-COORD-6 à -8 (une seule table des libellés d'historique, « Rôle de projet (attribution ou retrait) »), MC26-COORD-1, -12 (barre latérale relue au changement de compte ou de droits, vide quand la lecture est refusée), MC18-COORD-4, MC20-COORD-CSV-2 ; MC26-S-2 : `STATUS.md` précise que c'est « Lire les dépendances » sur tout l'espace ou sous condition qui ne lève jamais le masque ; MC18-M-5 (borne de cellules par enregistrement CSV) reporté : elle changerait les messages de refus de R et M (choix réversibles, R-42) | coordination | revues `revues/2026-10-01-moment-C-MC26-*.md` ; LIV-MC26 |
| 2026-10-02 | Moment C MC27 : M (MC26-M-1, `countText` = `formatCount`), Q (MC26-Q-1 : le lanceur arrête tout le groupe d'un passage interrompu), S (guide réaligné), K, P, R, L (accusés) intégrés, tous levés ; K-18 (échec intermittent de `providers.test.ts`, chantier M) : non reproduit, cause plausible dans l'outil de test (connexion fermée par le serveur simulé après 5 s d'inactivité sous charge), transmise à M avec une correction proposée dans l'outil de test seulement (choix réversible, R-42) | coordination | revues `revues/2026-10-02-moment-C-MC27-*.md` ; LIV-MC27 |
| 2026-10-02 | Moment C MC28 : M (K-18 corrigé dans l'outil de test : serveur simulé sans fermeture des connexions inactives, test de 12 s accepté), Q (limite d'un arrêt forcé du lanceur écrite), S (commit de référence du guide contrôlé), K, P, R, L (accusés) intégrés, tous levés ; lien `node_modules` des relecteurs vers le dépôt principal accepté (fichier passager de vite seulement, choix réversible, R-42) | coordination | revues `revues/2026-10-02-moment-C-MC28-*.md` ; LIV-MC28 |
| 2026-10-02 | Moment C MC29 : Q (`QA-07 garde` stabilisé : arbitrage attendu à l'écran, nombre arbitré vérifié ; numéro du groupe et dossier affichés par le lanceur), S (date et citations secondaires du guide contrôlées), M (fiche corrigée), K, P, R, L (accusés) intégrés, tous levés, aucune relance | coordination | revues `revues/2026-10-02-moment-C-MC29-*.md` ; LIV-MC29 |
| 2026-10-02 | Lot parallèle 1 (hors moment C) : écrans C7 (d) (changement de point) et C7 (e) (sortie d'un poste) attribués à K, dans ses propres fichiers `src/renderer/features/sync/**`, sur son contrat `sync.movePoint` / `sync.leave` (ADR-K10) ; aucune fiche ne les portait (K les donnait à P, la fiche de P à K) ; aucun transfert de fichier (choix R-42, réversible) | coordination | LIV-20261002-0940-K ; `check-overlaps --chantier K` : aucun chevauchement ; aucune branche n'appelait `sync.movePoint` ni `sync.leave` depuis l'interface (recherche du 2026-10-02 à 09:35Z) |
| 2026-10-02 | Revue indépendante de l'ADR-K8 révision 4 (K-14) : verdict « prête sous réserves » accepté ; choix techniques K14-1 à K14-14 retenus (R-42, réversibles), dont **ADK9-5 : dérogation `stationEventKinds` retenue** pour appliquer Q3 ; choix prudents d'ici R-46 (A à F) ; étape 0 confiée à M (LIV-20261002-1000-M) ; lot de contrat unique écrit par la coordination après EC-56, puis vérification ciblée indépendante | coordination | `revues/2026-10-02-revue-ADR-K8-r4.md` (Suites) ; question R-46 |
| 2026-10-02 | Lot parallèle 1, intégration : EC-56 (auteur d'historique distinct au rejeu ; revue levée sous réserves, réserves EC56-2 à EC56-6 traitées ; EC56-1 porté à K, écart ouvert jusqu'à son adoption) ; construction de l'installateur (MC26-COORD-P-13 levé, PKG-1 traité, `split-installer.mjs` limité à la version courante, `publish: null` : aucune mise à jour automatique, donc aucun `latest.yml`) ; bornes CSV/XLSX (MC18-M-5, MC19-M-8) **non intégrées** (revue non levée, IMP-1 bloquant : abandon du filtrage par espace de noms, borne par défaut de `parseCsv` pour tout appel ; choix R-42) | coordination | `revues/2026-10-02-revue-EC56.md`, `-revue-paquet-P13.md`, `-revue-bornes-CSV-XLSX.md` (Suites) |
| 2026-10-02 | Moment C MC30 : K (écrans C7 (d) et (e), levée sous réserves, MC30-K-1 à K-5 relancés) et M (K-14 étape 0 : citation propre au poste, compte auteur ; levée sous réserves, MC30-M-1 accès et MC30-M-2 relancés) intégrés ; **lot de contrat K-14 avec les contrats C5 publié** (vérification ciblée puis vérification de levée, réserves K14L et K14V traitées) ; choix R-42 : copie des citations anciennes par M, remplacement à l'origine par la coordination ; source du rejeu (`ReplayRequest.source`, `SessionCallInfo.replaySource`) ; titulaire du jeton exposé par K (`SyncNode.tokenAccountId`) ; MC30-M-2 : la conservation qui vide une transcription retire aussi ses citations (application prudente de R-31, réversible) | coordination | `revues/2026-10-02-moment-C-MC30-{K,M}.md`, `-verification-lot-K14.md`, `-verification-lot-K14-levee.md` ; `docs/CONTRACTS.md` §9 |
| 2026-10-02 | Bornes de lecture CSV et XLSX (MC18-M-5, MC19-M-8) intégrées après reprise et vérification de levée (levée) ; restes nommés dans EC-58 (IMP-6, IMPV-1), non bloquants | coordination | `revues/2026-10-02-revue-bornes-CSV-XLSX.md`, `-levee.md` |
| 2026-10-02 | Moment C MC35 : K (épinglage du certificat du point, API seulement, migration `sync.0009` figée ; source du rejeu `point`/`received`), M (suites MC34), L, Q (levée sous réserves), P, S (levée) intégrés. Choix réversibles : nom `received` de la source (MC35-KR-4, M-15) ; transitions vers l'avant seulement au rejeu reçu (MC35-M-1) ; dates d'effet d'un réglage portées par l'opération (MC35-M-2) ; écrans de saisie de l'empreinte demandés à K (configuration, déménagement) et à P (assistant « Rejoindre une équipe »), format avec ou sans deux-points | coordination | `revues/2026-10-02-moment-C-MC35-{K-epinglage,K-rejeu,M,L,P,Q,S}.md` ; `CONTRACTS.md` §9.1 point 11, §9.4 point 5 |
| 2026-10-03 | Moment C MC36 (commencé le 2026-10-02 vers 17:50Z, interrompu par une limite d'usage, repris le 2026-10-03 vers 16:50Z) : K (code générique K-14 tranches A et B, MC32-K-3, MC32-M-7, écrans de saisie de l'empreinte et normalisation partagée), M (MC35-M-1, M-2), L (MC35-L-1, L-2), O, P, Q, S intégrés ; contrôle d'intégrité du journal qui explique les lignes propres au poste retirées (coordination). Choix réversibles : `accountId` de `GET /v1/ops` dans un en-tête (MC36-KS-1) ; décision du point appliquée à une demande au rejeu reçu (MC36-M-1) ; ligne d'autorisation refusée au point plus en vigueur, lecture du refus exposée par K (MC36-M-2) ; même état reçu non signalé, état latéral du point appliqué (MC36-M-4) ; M-16 (a) : dates d'effet obligatoires ; exception de frontière nominative `audit.ts` → `sync/station.ts` (MC36-C-5) ; `projectId` exigé en lecture d'un contenu partagé, retrait immédiat après un dépôt sur un couple non actif (MC36-KP-6, KP-7) ; option `hideNotifications` de `shot()` (S-3) | coordination | `revues/2026-10-03-moment-C-MC36-{K-point,K-poste,K-suites,M,L,O,P,Q,S,COORD}.md` ; `CONTRACTS.md` §9.1 point 8, §9.4 point 5 |
| 2026-10-03 | Moment C MC37 : K, tranche C du code générique K-14 côté poste (`b182f61`), revu par deux relecteurs indépendants (dépôt et réception : non levée ; file et envois : levée sous réserves) ; **non intégré** : bloquants MC37-KD-1 (contenu arrêté ou purgé sur un autre poste redéposé au point) et MC37-KF-1 (régression des envois d'un poste au secret de nœud ancien, tenue pour bloquante par la coordination). Choix réversible : demande K-20, option (a) (un lecteur reçoit sa copie ; assertion de M remplacée après le branchement de K) | coordination | `revues/2026-10-03-moment-C-MC37-{K-depot,K-file}.md` ; journal de `CONTRACTS.md` |
| 2026-10-03 | Moment C MC38 : K (suites MC36 et MC37, tranche C du code générique K-14 côté poste ; bloquants MC37-KD-1 et KF-1 levés ; migration `sync.0010_shared_contents` figée), M, L, O, P, Q, S intégrés (huit revues : K deux fois, M, L, O levée sous réserves ; P, Q, S levée). Coordination : `eol=lf` du corpus des formats (MC38-L-1). Choix réversibles : retrait au point du contenu d'une publication refusée (MC38-K37-1) ; lien autorisation → opération par une lecture de K par identifiant créé (MC38-M-2) ; écart appliqué inscrit à l'historique avec un libellé propre, M-17 répondue (a) (MC38-M-1) | coordination | `revues/2026-10-03-moment-C-MC38-{K37,K36,M,L,O,P,Q,S}.md` ; journal de `CONTRACTS.md` |
| 2026-10-03 | Moment C MC39 : O, P, L intégrés (trois revues, levée). Coordination : libellés d'historique propres au genre d'élément pour le partage des transcriptions (réponse M-17 (a) ; les mêmes actions gardent leur sens ailleurs) ; note de recette Windows (MC39-L-2) | coordination | `revues/2026-10-03-moment-C-MC39-{O,P,L}.md` |
| 2026-10-03 | Moment C MC40 : M, L, O, P, Q, S intégrés (revues levées ; S sous réserves). **K levée mais retenue** : conflit entre chantiers K×P (MC40-S-3) — le message de K demandé par la coordination (MC38-P-4) fait échouer l'attente du parcours `team-setup` de P ; choix réversible (R-42) : P remplace son attente par une forme qui passe avant et après K, K et P intégrés ensemble au moment suivant, puis attente resserrée sur le message de K ; un changement de texte d'un message attendu par un autre chantier passe désormais par la coordination. Note de recette Windows corrigée (MC40-L-1) | coordination | `revues/2026-10-03-moment-C-MC40-{K,M,L,O,Q,S}.md` |
| 2026-10-03 | Moment C MC41 : K, P, M, S, O, Q, L intégrés (revues K, P, M, S levées) ; **intégration commune K×P faite** (MC40-S-3) ; suites dues maintenant que K `6835ace` est intégré : P resserre son attente, M fait MC36-M-2 et E3, O et S mettent à jour le message, Q relit `sync.operationState { createdId }`, K adapte la fin du message d'empreinte différente (MC40-K-7) en gardant les extraits attendus | coordination | `revues/2026-10-03-moment-C-MC41-{K,P,M,S}.md` |
| 2026-10-03 | Moment C MC42 : K, P, M, S, O, Q intégrés (revues K, P, S, O levées ; M levée sous réserves de performance, MC42-M-1). Choix réversibles (R-42) : **MC42-S-3** — au déménagement du point, un certificat non reconnu reçoit le message de MC38-P-4 (K d'abord, S et O citent ensuite) ; **MC42-M-1** — M limite ses relectures (issues définitives non relues, balayage après un cycle de K), lecture groupée côté K seulement si nécessaire | coordination | `revues/2026-10-03-moment-C-MC42-{K,P,M,S,O}.md` |
| 2026-10-04 | Moment C MC43 : K, M, S (tête revue `eaa8723`), O intégrés (K, S, O levées ; M levée sous réserve réduite MC43-M-1). Choix réversible (R-42) **MC43-M-1 (3)** : lecture groupée additive `sync.operationState({ createdIds })` ajoutée par K, employée par M ensuite. Règle rappelée : une tête poussée pendant la revue n'est pas intégrée (S `14fb993`, revue au moment suivant) | coordination | `revues/2026-10-03-moment-C-MC43-{K,M,S,O}.md` |
| 2026-10-04 | Moment C MC44 : K, M, S (dont `14fb993`), O intégrés (K, O levées ; M et S levées sous réserves). Choix réversibles (R-42) : **MC44-K-3** — lecture groupée en méthode distincte `sync.operationStates({ createdIds })` ; **MC44-M-4** — (a) K ne remet aucune copie d'une publication refusée localement, (b) M montre le partage refusé comme tel dans `list()`. Ligne UC-19 de `STATUS.md` corrigée (réserve MC11-R-1 levée depuis MC13) | coordination | `revues/2026-10-04-moment-C-MC44-{K,M,S,O}.md` |
| 2026-10-04 | Moment C MC45 : K, M, S, O intégrés (S, O levées ; K et M levées sous réserves). `sync.operationStates` annoncé à M. Choix réversible (R-42) : **MC45-M-4** — un partage connu refusé au point refuse aussi l'arrêt et la purge ; confirmation **MC45-M-2** (un seul balayage à la fois). Recette Windows : 6 essais ignorés attendus (point HTTPS réel, O et K) | coordination | `revues/2026-10-04-moment-C-MC45-{K,M,S,O}.md` |
| 2026-10-04 | Moment C MC46 : K, S, O intégrés (levées) ; **M `61178da` non intégré** : MC46-M-1 (course introduite par le refus d'arrêt et de purge d'un partage refusé, MC45-M-4 : un état final peut être quitté) tenu pour bloquant par la coordination, correctif local demandé ; l'assemblage garde M `c3fdc0b` | coordination | `revues/2026-10-04-moment-C-MC46-{K,M,S,O}.md` |
| 2026-10-04 | Moment C MC47 : K, S (levées), M `61178da` + `2f7e6c3` (levée sous réserves mineures, course MC46-M-1 corrigée) intégrés. Choix de M retenu (R-42) : **MC46-M-4** — état prudent : arrêt et purge refusés tant que l'issue d'une publication locale n'a pas pu être lue | coordination | `revues/2026-10-04-moment-C-MC47-{K,M,S}.md` |
| 2026-10-04 | Moment C MC48 : K (première tranche C5 : magasin et `FilesPort`, levée sous réserves, code inerte), M, S (levées) intégrés. **K-21** (choix R-42, option (a)) : attribution de `src/backend/content-store/**` à K confirmée ; branchement de `ModuleContext.files` par la coordination **après** les corrections de sécurité de K (MC48-K-1, -2, -3, -5, -7, -8) et le durcissement des règles d'alias de la coordination (MC48-K-4) | coordination | `revues/2026-10-04-moment-C-MC48-{K,M,S}.md` |
| 2026-10-04 | Moment C MC49 : K (corrections MC48 du magasin C5) et règles d'alias C5 de la coordination (`c590354`, MC48-K-4) intégrés, levées sous réserves, code inerte. Choix R-42 : mitigation POSIX de la course K-3 (refus de `materialize` si `files/` ou un parent est inscriptible par d'autres) ; règle du nom affiché figée avant le branchement (MC49-C-7) ; contrat corrigé (MC49-C-1 au futur, sélecteurs de variante précisés). Branchement K-21 toujours conditionné | coordination | `revues/2026-10-04-moment-C-MC49-{K,COORD}.md` |
| 2026-10-04 | Moment C MC50 : lot de la coordination `fe7fb64` (suites MC49-C du contrat C5) intégré, levé sous réserves ; K `502689f` levé sous réserves mais **non intégré** (MC50-C-1 : retrait silencieux de dossiers de l'utilisateur par `station.ts`, atteignable, tenu pour bloquant comme MC46-M-1). Choix R-42 : retrait des dossiers propres au poste par comparaison étroite (NFC, casse) ; mitigation POSIX révisée (chemin réel, dossiers inscriptibles par tous ou d'un autre compte refusés, groupe admis, limite écrite), à chaque dossier traversé et pour `stage` ; magasin en 0o400. Branchement K-21 préparé (`351bd48`, `60ca703`), revu, non intégré | coordination | `revues/2026-10-04-moment-C-MC50-{K,K-noms,COORD,COORD-K21}.md` |
| 2026-10-04 | Moment C MC51 : K (`4446d78`, magasin C5 durci, retrait étroit) et branche de la coordination `coord-k21` (suites MC50-CO, branchement K-21) intégrés, levés sous réserves ; **`ModuleContext.files` branché**. Choix R-42 : MC51-K-1 (lien d'un autre compte sur le chemin donné) non bloquant tant qu'aucun module n'appelle `ctx.files`, condition du premier consommateur ; `has` et `pathOf` contrôlent aussi les dossiers sûrs ; limite HFS+ écrite (MC51-C-2) | coordination | `revues/2026-10-04-moment-C-MC51-{K,K-noms,COORD,COORD-K21}.md` |
| 2026-10-04 | Moment C MC52 : K (`f1d5e56`) et suites MC51 de la coordination intégrés, levés sous réserves. Choix R-42 : MC52-K-1 (lien d'un autre compte derrière un lien de l'utilisateur) non bloquant tant qu'aucun module n'appelle `ctx.files`, contrôle du propriétaire de chaque lien rencontré demandé à K ; **partie MC51-C-5 retirée** avant l'intégration (revue MC52-CO-2 : elle aurait bloqué l'ouverture après une mise à jour d'un espace avec une paire NFC/NFD), point ouvert | coordination | `revues/2026-10-04-moment-C-MC52-{K,K-noms,COORD}.md` |
| 2026-10-04 | Moment C MC53 : K (`1aac8c9`) intégré, MC52-K-1 levé ; correctif MC52-CO-1 de la coordination intégré. Choix R-42 : réserves MC53-L-1 (marche arrêtée sur un élément absent) et L-2 (cible de lien non UTF-8) non bloquantes tant qu'aucun module n'appelle `ctx.files` ; une marche incomplète ne devra jamais admettre de lecture par le chemin donné ; cible illisible refusée ; hors Windows, chemin réel par la marche ou `realpathSync.native` (MC53-K-2) | coordination | `revues/2026-10-04-moment-C-MC53-{K,K-liens,COORD}.md` |
| 2026-10-04 | Moment C MC54 : K (`3cb7bfe`) intégré, MC53-L-1 et L-2 levés sous Linux. Choix R-42 : réserves MC54-L-1 (macOS, gardes par chaînes de chemin) et MC54-L-2 (= MC54-K-1, porté de mineur à réserve : mutation exploitable) non bloquantes tant qu'aucun module n'appelle `ctx.files` ; les gardes compareront l'identité des dossiers (`dev`, `ino`), jamais des chaînes ; contrat `FilesPort` précisé (commentaires) | coordination | `revues/2026-10-04-moment-C-MC54-{K,K-liens}.md` |
| 2026-10-04 | Moment C MC55 : K (`f2b94f2`), O (`87cacae`), R (`9b95d8b`), Q (`6cedd2d`) intégrés ensemble, aucun bloquant ; MC54-L-1 et L-2 levés : plus aucune réserve avant le premier consommateur de `ctx.files`. Suites de la recette Windows (RW-O-1 à 3, RW-R-1 et 2, RW-Q-1 et 2) corrigées et vérifiées sous Linux, à revérifier sous Windows. Choix R-42 : **R-11 (a)**, la mesure séparée du portefeuille reste dans le banc de R, le banc de F (clos) n'est pas modifié ; MC55-K-1 : identité relevée par le même `lstat` que le contrôle ; MC55-Q-5 : attendre la fin du point dans les essais à deux postes | coordination | `revues/2026-10-04-moment-C-MC55-{K,O,R,Q}.md` |
| 2026-10-04 | Moment C MC56 : K (`1ee5691`), O (`578161e`), R (`bb0a8db`), Q (`a8145db`), N (`e4459e9`) intégrés ensemble, tous levés, aucune réserve. Tous les écarts RW-* de la recette Windows du 2026-10-04 sont corrigés et vérifiés sous Linux ; RW-K-1 était un défaut réel du produit (message de sortie de l'équipe). Prompt de recette Windows : mesure du portefeuille par le banc RW-R-2 (`284eca8`). Restent à revérifier sous Windows par le propriétaire | coordination | `revues/2026-10-04-moment-C-MC56-{K,O,R,Q,N}.md` |
| 2026-10-04 | Moment C MC57 : K (`096503c`), O (`91b3193`), R (`f3bd46f`), Q (`80b1487`), N (`3c1d61d`) intégrés ensemble, tous levés, aucune réserve. Choix réversibles (R-42) : MC57-N-1 partagé (prompt de recette par la coordination, fiche par N) ; MC57-R-4 corrigé par la coordination ; informations K, R, Q laissées facultatives | coordination | `revues/2026-10-04-moment-C-MC57-{K,O,R,Q,N}.md` |
| 2026-10-04 | Moment C MC58 : K (`96c7205`), R (`4919a11`), N (`8eec9ec`) intégrés ensemble, tous levés, aucune réserve ; O (`57eaea8`) : accusé seulement, non revu. Correctif de la coordination EC-58 (`32eaa72`, `1a7edfe` : mesure au mieux de trois après un échec de durée du premier verify, revue levée). Choix réversible (R-42) : MC58-N-2, ordre des commandes laissé différent entre la fiche de N et le prompt de recette (le prompt fait foi pour la recette) ; MC58-R-4 déjà couvert par l'étape F12 de la recette | coordination | `revues/2026-10-04-moment-C-MC58-{K,R,N,COORD}.md` |
| 2026-10-04 | Moment C MC59 : Q (`28b4d9b`, passage 33 : gardes MC57-Q-1 à Q-3) intégré, levé, aucune réserve ; information MC59-Q-1 relayée | coordination | `revues/2026-10-04-moment-C-MC59-Q.md` |
| 2026-10-04 | Moment C MC60 : K (`389d981`), R (`5ff4651`), Q (`380b6f5`), N (`274638b`) intégrés ensemble, tous levés, aucune réserve. Choix réversible (R-42) : les informations restantes (MC60-K-1, K-2, R-1, R-2, Q-1) sont facultatives et peuvent rester en l'état sans nouvelle relance | coordination | `revues/2026-10-04-moment-C-MC60-{K,R,Q,N}.md` |
| 2026-10-04 | Moment C MC61 : R (fiche `1017339`) intégré, levé, aucune réserve ; K (`b371240`), Q (`efa16b6`) et N (`66f8a99`) n'ont poussé qu'un accusé, non revu. Choix réversible (R-42) : l'information MC61-R-1 est facultative et peut rester en l'état sans nouvelle relance | coordination | `revues/2026-10-04-moment-C-MC61-R.md` |
| 2026-10-04 | Moment C MC62 : R (fiche `c3c8e1d`, MC61-R-1 fait) intégré, levé, aucune réserve. Choix réversible (R-42) : les informations MC62-R-1 et R-2 sont facultatives et peuvent rester en l'état sans nouvelle relance | coordination | `revues/2026-10-04-moment-C-MC62-R.md` |
| 2026-10-05 | Moment C MC63 : étude ADR-K11 de K (`f2b515e`, R-48) **non recevable** (bloquants MC63-K-1 rejeu sur un poste partiel, MC63-K-4 « réunion seule » pour l'invité ; réserves K-2 à K-10) : non intégrée, non présentée au propriétaire ; relance à K. Choix réversible (R-42) : MC63-K-11 peut se régler en refusant la mise à niveau des espaces d'équipe antérieurs (aucun espace réel en équipe, R-46 E) | coordination | `revues/2026-10-05-moment-C-MC63-K-etude-R48.md` |
| 2026-10-05 | Moment C MC64 : étude ADR-K11 version 2 de K (`3d7d026`, R-48) **recevable sous réserves**, intégrée comme proposition (documentation seule). Choix de la coordination (R-42) : corrections MC64-K-2, K-3, K-4, K-5, K-7 demandées à K avant présentation au propriétaire ; K-1, K-6, K-8, K-9 à écrire dans l'étude ; relecture des lignes corrigées avant présentation | coordination | `revues/2026-10-05-moment-C-MC64-K-etude-R48-v2.md` |
| 2026-10-05 | Moment C MC65 : étude ADR-K11 version 3 consolidée de K (`522259a`, R-48) **recevable sous réserves**, intégrée comme proposition et présentée au propriétaire (questions Q-1 à Q-20, chiffrage de 27 à environ 67 moments C). Choix réversibles (R-42) : C-3 accepté ; C-1, C-2, C-4, C-5, C-6 tranchés au moment A de la construction ; MC65-K-1 à K-6 repris par K en tête des lots | coordination | `revues/2026-10-05-moment-C-MC65-K-etude-R48-v3.md` |
| 2026-10-02 | Moment C MC34 : **M intégré** (`50856e1` : migrations `recordings.0005` et `recordings.0006_shares` figées ; 16 gestionnaires `recordingShares.*` levés sous réserves, sans écran ni exécuteur de file de K), O et S intégrés (levée). Choix réversibles : test « méthodes livrées » de la coordination (M-14) ; exception bornée de M sur `contrat-k14.test.ts` (M-13, CH-47) ; liste d'états gardée dans la table propre au poste `recording_share_contents` (MC34-MG-2) ; marge de l'échéance 10 min / 5 min (MC34-M-6) ; « le point fait foi » au rejeu reçu, source posée par K (MC34-M-3) ; retrait de la ligne `published` d'un partage non actif par M, dépôt d'un partage actif seulement par K (MC34-M-4) ; captures de S gardées malgré les notifications, traitement dans `shot()` par la coordination plus tard (S-3) ; identifiants UUID v7 datés rattachés à R-48 (MC34-M-1, décision au propriétaire) | coordination | `revues/2026-10-02-moment-C-MC34-{M-gel,M-gestionnaires,O,S}.md` ; `CONTRACTS.md` §9.1, §9.4 |
| 2026-10-02 | Moment C MC33 : K (partie 2 de LIV-1330-K et réserves MC32 : levée), O (levée), S (levée), L (levée sous réserves), P (relance non levée, sans régression) intégrés ; **M non intégré** pour la troisième fois (levée sous réserves ; retrait des `CHECK` d'état de `recordings.0006`, dernier changement avant le gel). Choix réversibles : `tests/unit-web/sync*.test.ts` attribué à K (K-19) ; épinglage de l'empreinte du certificat du point livré par K avant son code générique K-14 (O-3, option (a)) ; aucune contrainte `CHECK` à liste de valeurs dans une table répliquée (MC33-M-3) ; échéance de conservation d'un partage comptée depuis le partage (MC33-M-1) ; `meetingId` vérifiable à l'origine seulement, contrôlé dans `items` au rejeu (MC33-M-5) ; parcours de P : le compte est choisi par le parcours comme par la personne, la jonction ne choisit pas de compte (MC33-P-1) ; voie `.cmd`/`.bat` du convertisseur gardée, limitée à un chemin désigné (MC33-L-3) ; troisième empreinte des migrations de données : texte de la migration (MC33-M-7, `INTEGRATED_SOURCES`) | coordination | `revues/2026-10-02-moment-C-MC33-{K,M,O,P,L,S}.md` ; `CONTRACTS.md` §9.1 |
| 2026-10-02 | Moment C MC32 : K (réserves MC31-K14C levées pour ce qui précède l'exécuteur de file ; levée sous réserves MC32-K-1, -2) et Q (vérifié par la coordination : levée) intégrés ; **M non intégré** pour la deuxième fois (levée sous réserves ; `recordings.0006` encore à changer avant le gel). Choix réversibles : titulaire du jeton gardé avec le nœud dans le coffre (MC32-K-1) ; titulaire inconnu → compte choisi en compte attendu, exécution sur titulaire confirmé, écriture locale jamais refusée (MC32-K-2) ; confirmation sans nouveau nœud à prévoir (MC32-K-3) ; `CHECK` de `covering_scope` retiré (MC32-M-4) ; `meetingId` dans la demande d'accord (MC32-M-2) ; portée invoquée vérifiable à l'origine seulement, limite écrite, référence de l'autorisation dans `publish` contrôlée au point (MC32-M-1) ; empreinte des migrations « lectures comprises » (MC32-M-3, `INTEGRATED_READS`) ; R-48 posée (MC32-M-7) | coordination | `revues/2026-10-02-moment-C-MC32-{K,M,Q}.md` ; `CONTRACTS.md` §9.1 |
| 2026-10-02 | Recette Windows par un agent sur le PC du propriétaire (demande du propriétaire du 2026-10-02) : prompt `docs/RECETTE_WINDOWS_AGENT.md` et outils `docs/RECETTE_WINDOWS_OUTILS.md`, établis d'après un audit indépendant en lecture seule (`revues/2026-10-02-audit-recette-windows.md`) ; **version relevée à 0.8.0** pour distinguer la construction de recette des installateurs 0.7.0 périmés (choix réversible) ; l'agent classe les étapes et ne valide rien ; jugement final au propriétaire | coordination | `VERIFICATION_WINDOWS.md` (en-tête) ; EC-01 |
| 2026-10-02 | Moment C MC31 : K (EC-56 adopté, suites MC30 : levée ; commit de contrat seul K-14 : levée sous réserves) et Q (balayage des droits : levée) intégrés ; **EC-56 fermé** ; **M non intégré** (levée sous réserves, mais `recordings.0005` et `recordings.0006` à corriger avant d'être figées). Choix réversibles : `tokenAccountId` effacé par `sync.setToken` et file suspendue jusqu'à confirmation (MC31-K14C-1) ; `flagConsentWithdrawn` rangé en lecture (MC31-K14C-3, au service de R-46 B) ; R-46 D couvre la date (MC31-M-1 : ni `meetingDate` ni date d'enregistrement dans les lignes répliquées ou les paramètres captés ; indication de portée calculée à l'origine) ; 0005 ne copie pas les citations d'une transcription déjà vidée (MC31-M-2, option (a)) ; contrainte `CHECK` de `kind` retirée de 0006 (MC31-M-7) ; exemption « non livrées » de Q retirée à la livraison des gestionnaires de M (MC31-Q-1) | coordination | `revues/2026-10-02-moment-C-MC31-K-EC56.md`, `-MC31-K-contrat-K14.md`, `-MC31-M.md`, `-MC31-Q.md` ; `CONTRACTS.md` §9.1 |
| 2026-10-02 | **R-46 confirmée** (« a ») : transcriptions partagées en équipe : copie reçue en lecture seule, plus de remise après retrait de l'accord, copies retirées à la sortie, titre et date aux seuls lecteurs du projet, aucun espace réel en équipe, limite des sauvegardes du point dite avant de partager | **propriétaire** | `reponses/REP-20261002-1250-R-46.md` |
| 2026-10-05 | R-50 Q3 : personnalisation des menus et tableaux de bord propre à chaque personne, à partir de modèles (« Essentiel », « Complet ») ; une entrée masquée reste accessible. **Précisé par R-51** (décision du propriétaire) : la disposition est rattachée au compte et suit la personne d'un poste à l'autre ; un modèle d'équipe se propose, jamais ne s'impose | coordination, puis propriétaire (R-51) | `reponses/REP-20261005-0900-R-50-choix.md`, `reponses/REP-20261005-0945-R-51.md` |
| 2026-10-05 | Demandes U-11 à U-13 (moment C MC71) : retour au catalogue du Studio au nouveau clic fait par la coordination, garde de sortie demandée à U ; refus `extensions.panels` transmis à N ; notification sans événement des préférences, option A avec `action` ; libellés du Journal du modèle d'équipe avec U3 ; pas d'exclusion des préférences des autres comptes dans l'export (écart EC-61) ; TON et GLOSSAIRE transmis après MC71-UC-14 ; conditions de construction de U3 (garde au rejeu, table du poste, migration qui enregistre un fait, accord de K avant la déclaration de réplication) | coordination | `reponses/REP-20261005-1415-U.md` ; revue `../chantiers/controle/revues/2026-10-05-moment-C-MC71-U.md` |
| 2026-10-05 | Moment C MC73 : lot U3 de U intégré (levée sous réserves) avec O, M, L, P, N, R, S et les accusés de K et G. Choix réversibles : migration `ui.0001_preferences` figée avec `ui_meta` propre au poste (MC72-U-2) ; **déclaration limitée** du module `ui` permise (`stationTables` `ui_station_preferences` et `ui_meta`, `uncapturedMethods` `ui.*`, forme de `hosting` et `extensions`), distincte de la déclaration de réplication qui attend l'accord écrit de K (MC73-UA-1, MC71-UC-4) ; garde de sortie à corriger par U avant le branchement du Studio (MC73-UB-1) ; U-14 (a) : exception nominative des frontières pour le texte du guide lu par l'Aide (`979e760`) ; U-15 (a) : essai de N rendu indépendant de l'écran d'arrivée, puis arrivée sur « Mon travail » (choix du propriétaire, R-50 Q2) | coordination | `../chantiers/controle/revues/2026-10-05-moment-C-MC73.md` ; `reponses/REP-20261005-1630-U.md` |
| 2026-10-05 | Moment C MC74 : relance MC73 de U levée (déclaration limitée, Aide › État de vérification, garde de sortie corrigée) avec les suites MC73 de L, M, R, O, G, N, P et les accusés de K et S. Choix réversibles : ligne `setLeaveGuard` de `CONTRACTS.md` mise d'accord avec la règle « même écran » (MC74-UC-2) ; e2e de la garde écrit par la coordination avec le branchement du Studio (MC74-UC-1, U-11) ; passage avec coffre de `extensions-panels-droit.spec.ts` demandé au relecteur à chaque moment C qui touche `ExtensionPanels.tsx` ou `panels-load.ts` (MC74-N-1) ; U peut basculer l'arrivée sur « Mon travail » (U-15, correction de N intégrée) | coordination | `../chantiers/controle/revues/2026-10-05-moment-C-MC74.md` |
| 2026-10-05 | Moment C MC75 : arrivée sur « Mon travail » (U, levée sous réserves MC75-UA-1) et suites MC74 de M, L, G, N intégrées avec les accusés de K, O, P, R, S, Q. Choix réversibles : un accusé (fiche seule) arrivé pendant les relectures est contrôlé par la coordination et intégré sans relecture séparée (Q) ; aucune livraison aux chantiers qui n'ont rien à faire (K, O, P, R, Q), pour ne pas relancer un cycle d'accusés ; `check-overlaps` demandé **après** la poussée (MC75-L-1, K-1) | coordination | `../chantiers/controle/revues/2026-10-05-moment-C-MC75.md` |
| 2026-10-05 | Moment C MC76 : G, M, N, U levés (réserves MC75-UA-1, L-1, N-1 levées), accusés L et S. Choix réversibles : U, arrivé pendant la relecture, ajouté au même moment C avec un second relecteur (un seul `npm run verify`) ; commits de fiche seule de M, N, G arrivés pendant le moment C ajoutés sans relecture ; livraisons à N (MC76-UB-2) et à U (mineurs, sans accusé séparé) seulement | coordination | `../chantiers/controle/revues/2026-10-05-moment-C-MC76.md` |
| 2026-10-05 | Moment C MC78 : suites de la reprise de recette Windows sur `eef4ffcf` (EC-60 : ouverture à 238 caractères expliquée, `ENOENT` d'un nom de dossier trop long rendu `ENAMETOOLONG` ; rapport de nuit qui nomme les essais en échec) intégrées sous réserves avec N (MC77-N-1). Choix réversibles : attente RW2-K-4 du document de recette précisée (même motif, préfixe propre à l'opération : pas un écart) ; règle du nom de dossier trop long copiée dans `fs-failure.ts` (la frontière du magasin interdit l'import), fonction partagée proposée à K (MC78-CO-4) ; réserves CO-1 et CO-2 prises par la coordination dans le correctif suivant ; aucune livraison à N | coordination | `../chantiers/controle/revues/2026-10-05-moment-C-MC78.md` ; `../qualite/recette-windows-2026-10-05-eef4ffcf-suites.md` |
| 2026-10-05 | Moment C MC79 : suites de MC78 intégrées sous réserves (EC-60 : base en lecture seule, disque plein, erreur d'entrée-sortie et sauvegarde préalable à une mise à jour expliquées ; recette de nuit : extrait des échecs, masquage du nom DNS du poste et des domaines). Choix réversibles : `SQLITE_READONLY` non traduit dans la sauvegarde (connexions en lecture seule du logiciel) ; `SQLITE_IOERR_NOMEM` laissé tel quel ; contrôle du masquage sans les marques ; noms de poste et de domaine de moins de 4 caractères masqués en mot entier ; longueur du chemin citée seulement pour une cause liée au chemin ; second relecteur sur le correctif de la réserve plutôt qu'un moment C de plus | coordination | `../chantiers/controle/revues/2026-10-05-moment-C-MC79.md` |
| 2026-10-06 | Moment C MC80 : essais de la sauvegarde préalable rendus justes sous Windows après la recette de nuit sur `cfcafd63` (assertions communes à tous les systèmes, cause exacte vérifiée hors Windows ; défaut simulé sur chemin court). Choix réversibles : les trois délais dépassés de la nuit (M, N) ne sont ni attribués ni relâchés avant une relance de jour ; heure de la recette de nuit proposée au propriétaire (03:30), sans changement sur son poste | coordination | `../chantiers/controle/revues/2026-10-06-moment-C-MC80.md` ; `../qualite/recette-windows-2026-10-05-eef4ffcf-suites.md` |
| 2026-10-06 | Moment C MC81 : défaut RW3-M-1 des contrôles visuels Windows corrigé par M (un seul accord d’enregistrement en vigueur : second « accordé » refusé dans la transaction, bouton « Accorder » retiré quand un accord est en vigueur), relu (levée) et intégré. Choix réversible R-42 de la coordination : refuser le second accord plutôt que tolérer les accords successifs ; les essais qui simulaient un accord remplacé passent par une écriture directe en base | coordination, M | `../chantiers/controle/revues/2026-10-06-moment-C-MC81.md` ; `../qualite/recette-windows-2026-10-06-cfcafd63-controles-visuels-suites.md` |
| 2026-10-06 | Moment C MC82 : M lit les propositions des assistants sous condition de droit (`callIfAllowed`), levé sous réserves et intégré ; la cause de l’échec intermittent de l’e2e `ux-droits-sans-trace` n’est pas établie (panneaux de M absents de l’essai). Choix réversibles R-42 : piste de la course dans « Mon travail » confiée à U, avec un essai rendu déterministe ; autres lectures de M sans contrôle du droit confiées à M ; une seule livraison à M pour MC81 et MC82 | coordination, M, U | `../chantiers/controle/revues/2026-10-06-moment-C-MC82.md` |
| 2026-10-06 | Moment C MC83 : suites de MC81 et MC82 de M relues (levée sous réserves) mais **non intégrées** : la garde de `recordings.meeting` au niveau du projet retire le panneau d’enregistrement à un compte dont le droit porte sur la réunion seule (régression, MC83-M-1). Choix réversible R-42 (précédent MC50) : corriger avant d’intégrer ; avec un droit `partial`, faire la lecture et n’afficher « ne peut pas lire » que pour `no` ou un refus | coordination, M | `../chantiers/controle/revues/2026-10-06-moment-C-MC83.md` |
| 2026-10-06 | Moment C MC84 : M (MC83-M-1 corrigé : état d’enregistrement lu avec un droit partiel) et U (chargements dépassés arrêtés au changement de compte, e2e `ux-droits-sans-trace` déterministe) levés et intégrés. Réponse à U-16 (REP-20261006-0845-U, R-42) : limite écrite pour l’instant ; garde par compte attendu dans le noyau proposée à K pour le moment A de la construction de R-48 ; lecture « sans trace si refusée » refusée | coordination, M, U | `../chantiers/controle/revues/2026-10-06-moment-C-MC84.md` ; `reponses/REP-20261006-0845-U.md` |
| 2026-10-06 | Moment C MC85 : suites de MC84 de U (arrêt des chargements à la sortie de l’écran essayé, droits d’un projet relus dans le `try` de « Réunions », limite exacte du changement de compte écrite, `projectRightsReader` sans appelant retiré) levées et intégrées. Choix réversible R-42 : aucune livraison (rien à faire) | coordination, U | `../chantiers/controle/revues/2026-10-06-moment-C-MC85.md` |
| 2026-10-06 | Réponses du propriétaire Q-21, Q-22, Q-23 (13:47Z) : brouillon partagé lisible aussi par les lecteurs du projet gardé tant que MC68-K-5 n'a pas de réponse explicite ; carte blanche sur la charte confiée à U (meilleur résultat visuel, appliqué puis présenté avec captures avant et après) et règles « sans surcharge » des icônes ; « reconnue » lu comme largement employée, entretenue, sans faille connue non corrigée ; double licence utilisée sous sa branche permissive ; code maison déjà fait et essayé gardé quand aucune bibliothèque ne fait ce qu'il fait ou que le gain est faible ; paquets ajoutés par la coordination (pré-câblage, CH-13) avant les livraisons | coordination | `reponses/REP-20261006-1347-R-48-Q21.md`, `…-R-50-Q22.md`, `…-R-52-Q23.md` |
| 2026-10-06 | Pré-câblage Q-23 (fusion `3aafef0`) : versions fixées ; contrôle des licences sur toute la fermeture des composants distribués (facultatives et pairs installées) ; contrôle après regroupement (paquet distribué, couche, portée) qui fait échouer la construction ; avis tiers `dist/THIRD_PARTY_NOTICES.txt` ; `lucide-react` dans `renderer/components/icons.tsx` seulement, par noms d'icônes ; `node-diff3` dans le noyau ou le backend ; `imapflow` et `nodemailer` dans `backend/modules/connectors/` | coordination | `../chantiers/controle/revues/2026-10-06-pre-cablage-Q23.md` |
| 2026-10-06 | Moment A de la construction de R-48 (fusion `7540b58`) : module des réunions confié à K pour la mission 4 (CH-49) ; autorisation ponctuelle de K pendant L0 sur `types.ts` (ajouts, commentaire de `stationEventKinds`) et `CONTRACTS.md` §9 ; C-5, C-6 acceptés ; C-7 option (A) en L5 ; L5 à L7 par moment B ; portée de toutes les tables par un champ distinct de `replication` (sans activer la capture d'un autre module), refus d'une table sans portée avec L2 ; U-16 (a) et accord ADR-U1 en L0 ; fusion du brouillon par `node-diff3` en L4 avec note d'étude ; U-11 fait par la coordination (fusion `57c4523`) | coordination | `reponses/REP-20261006-1400-K-R48.md` ; `../chantiers/controle/revues/2026-10-06-moment-A-K-R48.md`, `…-U11-coordination.md` |
| 2026-10-05 | Chantier U, lot U4 : écran du projet en six onglets (Synthèse, Travail, Pilotage, Réunions, Documents, Projet), proposition M3 de l'audit non décidée par le propriétaire ; présentée avec des captures avant et après, ajustable par la personnalisation (R-51) ; vues gardées en second niveau, vue « Registre des réunions » des méthodes figées ni retirée ni renommée | coordination | `../chantiers/U-ergonomie.md` (U4) ; revue `../chantiers/controle/revues/2026-10-05-moment-A-U.md` (NOUVEAU-UA-7) |
| 2026-10-01 | **R-44** (L-13 (1)) : option (a) : fichiers d'essai sous licence libre (MPL 2.0) repris par L après revue de licence fichier par fichier, dans les tests seulement, jamais dans l'installateur | **propriétaire** | `reponses/REP-20261001-1525-R-44.md` |
| 2026-10-19 | **CF-C** (D-CF-2, D-CF-3) : outils prioritaires des connecteurs, sur données d'usage publiques : Développement GitHub puis GitLab ; Gestion de projet Jira Cloud puis Trello ; Connaissance Confluence Cloud puis Notion (rang de Notion par adéquation, O-6) ; CF6 : Microsoft Planner (tâches, Graph REST) et Google Agenda (événements, CalDAV). Provisoire jusqu'à la lecture des pages primaires (O-1) ; aucun code à défaire si l'ordre change | coordination | `../conception/CONNECTEURS_PRIORITES.md` (`da565878`) |
| 2026-10-20 | Demandes des sessions de domaine : **O-19** levée (variante « accepté », CH-104, la demande nommait CH-103, identifiant déjà pris ; lignes `TECH.transport-http` et `TECH.etats-integration` à AP ; `tests/unit/xlsx-sheet.test.ts`, `tests/fixtures/connectors/**` à CF, `tests/fixtures/providers/**` à AP) ; **O-20** : une tranche est intégrée quand le registre la marque « intégré » avec l'empreinte de son commit d'intégration sur la branche de coordination, l'identifiant dans un message de commit n'est qu'un indice, les titres de commit des sessions portent l'identifiant de tranche ; **O-21** : `ap-T0p` sort de la file de `providers/service.ts` (`uc08-E2-b` → `ap-T3` → `ap-T4` → `ap-T5`), commentaires et contrôle d'origine de `send` à `ap-T3` ; **C-21** (UC08) : files corrigées selon UC08-SIMPLIFIER (ACC-1b, ACC-3, ACC-4 retirées ; T1a, T1c, T1g-n, T2a, T2b inscrites) ; rangée n° 18 du tableau juridique à SD | coordination | `../chantiers/controle/REGISTRE_RESPONSABILITES.md` (table « Fichiers partagés entre sessions : ordre de passage », section « Intégrations et demandes des sessions de domaine du 2026-10-20 ») |
| 2026-10-20 | Suites de la relecture du passage du 2026-10-20 (choix réversibles de la coordination) : **points 19 et 52 de la fiche `connecteurs-familles`** : `TECH.etats-integration` (`status.ts`, `PROVIDER_STATUSES`) reste à AP ; ligne nouvelle `UC39.libelle-verifie` à CF sur `src/core/connectors/catalog.ts` (libellé qualifié des connecteurs, D-CF-1, issue (a) « libellé seul ») ; commentaire de `status.ts` par la coordination à l'exécution de CF-V (C-3, annonce P-6 à AP) ; `UC39.connecteurs` et `TECH.xlsx-ecriture` passent de M à CF (reste du point 52 ouvert : `UC39.agenda-entrant`, aides `rest-server`) ; **file de `src/core/access/catalog.ts`** (C-21) : après `ap-T17` → `sd-T1c` → `uc08-RJ`, tranches d'UC08 (T1a → T1g-n → T2a) et d'AP (T6 → T9 → T15 → T14) « à leur tour », une à la fois dans l'ordre de leur moment A, aucun bloc imposé ; **CH-104** au lieu de CH-103 (série unique) ; essais `providers.test.ts` et `providers.spec.ts` sans tiret à AP ; limite écrite de la table « Chevauchements connus » (lue jusqu'à CH-59 seulement), réparation en chantier de la coordination ; limite écrite de la table des responsabilités (lue jusqu'à `UC30.conservation-audit` ; ligne `UC39.libelle-verifie` placée après `UC39.connecteurs`, donc lue), réparation jointe au même chantier de la coordination | coordination | `../chantiers/controle/REGISTRE_RESPONSABILITES.md` (ligne CF, table « Fichiers partagés entre sessions : ordre de passage », section « Intégrations et demandes des sessions de domaine du 2026-10-20 », « Chevauchements connus », note « Limite » sous la table des responsabilités) |
| 2026-10-20 | Points ouverts de la coordination levés (suite du passage du 2026-10-20, choix réversibles de la coordination) : **reste du point 52 de la fiche `connecteurs-familles`** : ligne `UC39.agenda-entrant` à CF (réalisée par M, responsable CF depuis le 2026-10-20) ; `tests/helpers/simulated/rest-server.ts` et `tests/helpers/simulated/rest-profiles/**` (fichiers nouveaux de CF1a) dans la zone CF, exclus de la puce `tests/helpers/simulated/**` de la fiche M ; entrée **CH-105** « accepté » placée avant CH-57 et CH-58 (exclusion non lue par le contrôle) ; la session CF place sa liste sous le titre « Fichiers attribués » avec `tests/unit/xlsx-sheet.test.ts`, `tests/fixtures/connectors/**`, `src/core/connectors/catalog.ts` et ces deux chemins (simulation : `lint:overlaps` code 0) ; CF1a et CF-V (partie code) ne sont plus retenues par le registre ; **`UC40.fournisseurs` et `UC41.assistants-ia`** : responsable AP depuis le 2026-10-20 (réalisées par M ; O-11, CH-104), moteur local de transcription gardé par M (`UC31.moteur-local`, `UC31.transcription`) | coordination | `../chantiers/controle/REGISTRE_RESPONSABILITES.md` (lignes M et CF, `UC39.agenda-entrant`, `UC40.fournisseurs`, `UC41.assistants-ia`, section « Intégrations et demandes des sessions de domaine du 2026-10-20 », « Chevauchements connus » CH-104 et CH-105), `../chantiers/M-fournisseurs.md` (« Fichiers attribués », responsable au registre) |

## Questions de suivi ouvertes (à préciser par vous)

**État au 2026-10-06 (vers 13:55Z) : aucune question ouverte** (Q-21, Q-22 et Q-23 répondues à 13:47Z : sections R-48, R-50 et R-52 ci-dessus) ; une confirmation non bloquante reste à votre main (MC68-K-5, brouillon partagé lisible aussi par les lecteurs du projet : fonctionnement actuel gardé d'ici là), ainsi que l'heure de la tâche de nuit sur votre poste (proposition 03:30, `docs/qualite/recette-windows-2026-10-05-eef4ffcf-suites.md`). Avant, **État au 2026-10-05 (vers 10:40Z) : une question ouverte, Q-21** (R-48 : compte rendu remis à un invité ; texte au § R-48 ci-dessus), avec une confirmation sur le brouillon partagé. Avant, **État au 2026-10-05 (vers 09:50Z) : aucune question ouverte** (R-51 répondue : personnalisation qui suit la personne, modèle d'équipe proposé jamais imposé, rubriques interdites masquées par défaut, tout dans le même lot). Avant, **État au 2026-10-05 (vers 09:00Z) : aucune question ouverte** (choix R-48 et R-50 du propriétaire consignés ; point ouvert non bloquant : qui peut imposer un modèle de menu ou de tableau de bord à d'autres, présenté avec la construction). Avant, **État au 2026-10-04 (vers 23:50Z) : aucune question ouverte** (R-47, R-48, R-49 et R-50 répondues le 2026-10-04 : sections ci-dessus). Avant, **État au 2026-10-02 (vers 14:20Z) : deux questions ouvertes, R-47 et R-48** (non bloquantes) :
- **R-48 — Réunions d'un espace d'équipe : titre et date copiés sur tous les postes** (constat MC32-M-7 de la relecture du moment C MC32 ; non bloquante ; données personnelles). Fait vérifié par la coordination : dans un espace d'équipe, chaque poste reçoit une copie complète du contenu synchronisé de l'espace (`items` du noyau, répliqué) ; une réunion est un objet de projet comme les autres : son titre et sa date sont donc **copiés sur tous les postes de l'équipe**, et seulement **masqués à l'écran** aux comptes qui ne lisent pas le projet (contrôle local, qui « ne protège pas contre une personne qui accède directement aux fichiers de l'espace »). Votre décision R-46 D (« titre et date transmis aux seules personnes qui peuvent lire le projet ») est tenue pour les **données du partage d'enregistrement** (titre et date seulement dans le contenu servi aux lecteurs), mais **pas pour l'objet réunion lui-même** : la proposition D, telle qu'écrite, laissait croire le contraire. **Complément du 2026-10-02 vers 16:30Z (relecture MC34, MC34-M-1)** : les identifiants des objets (UUID v7) portent leur heure de création ; l'identifiant d'un enregistrement, copié avec un partage sur tous les postes de l'équipe, redonne donc l'heure de l'enregistrement, comme l'identifiant et la date de la réunion copiés avec l'objet réunion : même limite, même décision (option (b) : identifiants du partage rendus opaques en plus). Options : **(a) recommandé pour cette version** : accepter cette limite, dite à l'écran du passage en équipe et dans le guide ; pour un périmètre confidentiel, utiliser un espace séparé ; (b) demander une **réplication partielle par projet** (chaque poste ne reçoit que les projets que ses comptes peuvent lire) : changement de conception important du travail en équipe (UC-42), à chiffrer par K, qui retarde la finalisation.
Et depuis le 2026-10-02 (vers 13:20Z) : **R-47** (signature et diffusion, non bloquante) :
- **R-47 — Signature de l'installateur Windows et mises à jour (EC-18)** (non bloquante pour le développement ; à trancher avant toute diffusion, R-24). Vous avez demandé le 2026-10-02 toutes les informations pour choisir : dossier `DOSSIER_SIGNATURE.md` (options, coûts relevés le 2026-10-02 à revérifier avant tout achat, effets sur l'alerte « Windows a protégé votre ordinateur », questions Q1 à Q8 et suites). Faits clés : signer ne supprime plus l'alerte dès le premier jour (même EV, depuis 2024) mais affiche votre nom vérifié et permet l'installation sur les PC qui bloquent le non-signé (Smart App Control, postes gérés comme votre poste professionnel) ; le service de Microsoft à ~10 $/mois n'est pas ouvert aux particuliers en France ; un particulier peut prendre un certificat IV/OV (~130 à 300 $/an, nom légal public dans chaque fichier) ; les offres gratuites exigent un projet open source (incompatible avec R-25) ; le Microsoft Store signe gratuitement (fiche publique, mises à jour par le Store). Réponses possibles : **(a) recommandé tant que l'application sert à vous et à quelques collègues** : rien acheter, installateur non signé, mises à jour manuelles, empreinte publiée ; (b) organisation dotée d'un service informatique : lui demander de signer ou d'autoriser l'application ; (c) diffusion publique en votre nom : certificat IV/OV ; (d) diffusion publique par une structure de l'UE : Microsoft Artifact Signing (éligibilité à vérifier) ; (e) Microsoft Store ; ou répondre aux questions Q1 à Q8 du dossier. Mise à jour automatique : **jamais sans signature** (avis), toujours désactivable.

Avant, **au 2026-10-02 (vers 12:48Z) : aucune question ouverte** (R-46 répondue : option (a), section R-46). Avant, **au 2026-10-02 (vers 10:00Z) : une question ouverte, R-46** (données personnelles, non bloquante) :
- **R-46 — Transcriptions de réunion partagées en équipe : six précisions** (non bloquante : aucun code de partage n'existe ; d'ici votre réponse, les propositions ci-dessous s'appliquent). Origine : revue indépendante de l'ADR-K8 révision 4 (`revues/2026-10-02-revue-ADR-K8-r4.md`, questions A à F). Rappel : la coordination recommande toujours de faire valider Q2, Q4 et Q5 de R-35 par votre délégué à la protection des données avant toute mise en service.
  - **A. Usage d'une transcription reçue** : une personne qui reçoit la transcription d'une réunion enregistrée par un collègue peut-elle l'envoyer à un assistant d'IA externe ou l'exporter ? L'accord d'envoi externe avait été donné par l'auteur, pour son enregistrement. Proposition : **lecture seule dans Project OS**, ni envoi ni export.
  - **B. Après le retrait de l'accord d'enregistrement** : le texte cesse-t-il d'être remis aux membres qui ne l'ont pas encore reçu ? Proposition : **oui** ; les copies déjà reçues sont signalées « accord retiré » et l'auteur peut demander leur suppression partout.
  - **C. Poste qui quitte l'équipe** : les transcriptions reçues sont-elles retirées de ce poste ? Proposition : **oui, retirées**, et le poste le dit avant la confirmation de la sortie.
  - **D. Titre et date de la réunion** : peuvent-ils être visibles de tous les postes de l'équipe, même des membres qui ne voient pas le projet ? Proposition : **non** ; ils ne sont transmis qu'aux personnes qui peuvent lire le projet.
  - **E. Espaces déjà passés en équipe** : information : aujourd'hui, au passage d'un espace en équipe, l'historique des enregistrements (titres de réunion, noms des personnes qui ont donné l'accord) et les citations jointes aux actions proposées partent vers le point, contrairement à votre choix Q3 ; la correction est en cours pour les nouveaux passages. Question : avez-vous déjà passé un espace réel en équipe ? Proposition : **si non, rien de plus** ; si oui, dites-le : une correction du point sera ajoutée.
  - **F. Sauvegardes du point** : une sauvegarde du dossier du point contient les transcriptions partagées à sa date ; la suppression partout ne l'atteint pas. Proposition : **accepter cette limite**, dite à l'écran avant de partager.
  - Réponses possibles : **(a) recommandé : accepter les six propositions** (pour E : « aucun espace réel en équipe ») ; (b) répondre point par point (par exemple « A non, B oui… »).

Avant, **au 2026-10-01 (vers 18:50Z) : aucune question ouverte** (R-45 répondue : option (a), section R-45). Avant, au 2026-10-01 (moments C MC20 et MC21) : une question ouverte, R-45 (licence et données, non bloquante) :
- **R-45 — Trois fichiers d'essai `.vsd` de libvisio repris par L au titre de R-44 : les accepter ?** Faits établis par la relecture (`revues/2026-10-01-moment-C-MC20-L.md`, MC20-L-1, L-2) : (1) les fichiers ne portent aucune mention de licence propre : la MPL 2.0 vient de la déclaration du projet (`README` et `COPYING.MPL` à sa racine), emplacement que la MPL admet (annexe A) ; (2) les trois fichiers ont été faits avec des modèles ou gabarits livrés avec Microsoft Visio ou Office (`Visio11…` : modèle TC010497201033, gabarits `BASFLO_M.VSS`, `XFUNC_M.VSS`, fait complété au moment C MC21) : des formes de Microsoft peuvent y être incorporées ; (3) leurs propriétés portent le nom d'un contributeur public du projet, une société (« TomTom ») et une date : données publiques mais réelles, non nettoyables (fichiers gardés intacts) ; (4) rangés dans les tests seulement, absents du paquet construit (vérifié), dépôt privé. Options : (a) **recommandé** : accepter les trois fichiers ainsi (licence du projet, fichiers publiés par The Document Foundation dans ses propres essais depuis 2019 ; L corrige sa revue) ; (b) les refuser : L les retire par un nouveau commit et `.vsd` garde la limite « lecture non prouvée faute d'échantillon » ; (c) vous fournissez un `.vsd` fictif fait avec Visio. D'ici la réponse, le commit de L (`2220019`) reste hors de l'assemblage.

Avant, **au 2026-10-01 (vers 15:25Z) : aucune question ouverte** (R-44 répondue : option (a), section R-44). Avant, au 2026-10-01 (vers 09:0xZ) : une question ouverte, R-44 (licence, non bloquante) :
- **R-44 — Fichiers d'essai sous licence libre pour prouver la lecture des formats Visio (`.vsd`), Publisher (`.pub`),
  OneNote (`.one`) et Project binaire (`.mpp`)** (demande L-13 du chantier L). Aucun échantillon n'existe dans le dépôt,
  LibreOffice ne sait pas en écrire et aucune donnée réelle n'est permise. Options : (a) **recommandé** : reprendre des
  fichiers d'essai publiés par des projets libres (par exemple ceux de libvisio et libmspub, licence MPL 2.0), après une
  revue de licence écrite par L dans `docs/formats/` (licence vérifiée fichier par fichier, fichiers intacts avec leur
  mention, rangés dans les tests, jamais dans l'installateur ; la MPL 2.0 s'applique fichier par fichier, ce que la revue
  de L doit confirmer) ; (b) le propriétaire fournit des fichiers fictifs faits avec les logiciels d'origine ; (c) aucune
  reprise : limite écrite « lecture non prouvée faute d'échantillon ». **D'ici la réponse : (c)** ; L continue le reste.

État au 2026-09-30 (vers 12:5xZ) : **aucune question de suivi ouverte** (R-35 précisée, R-38 et M-8 répondues). État au 2026-09-29 (vers 22:2xZ) : **une précision non bloquante** demandée : **R-35, qui choisit** le partage de
l'audio et des transcriptions (la personne qui enregistre, le responsable de l'espace, ou les deux). Rien n'est
partagé d'ici là (valeur par défaut).

État au 2026-09-28 (vers 09:4xZ) : **aucune question de suivi ouverte**. R-22, R-24, R-25 et R-31 ont été
répondues vers 09:34Z (section « Réponses du propriétaire du 2026-09-28, vers 09:34Z ») ; R-23 est ainsi entièrement
répondue. Le tableau ci-dessous est conservé pour l'historique (état au 2026-09-28 vers 06:30Z : répondues ce jour-là
R-20, R-21, R-26, R-27, R-28, R-30 ; R-29 décidée par délégation ; R-23 répondue partiellement). Le texte d'origine des
questions reste dans `QUESTIONS.md` et dans les rapports.

| Id | Précise | Question encore ouverte | Bloque |
|---|---|---|---|
| R-22 | R-03 | Hébergement cloud : qui l'exploite (vous, chaque équipe cliente, un prestataire) ; exigences de localisation, de sécurité et de conservation des données ; comment garantir qu'il ne crée pas de dépendance obligatoire à un abonnement | le déploiement cloud (C6), pas le point de synchronisation local |
| R-23 | R-04 | **Partie restante** : accord avant enregistrement et avant envoi externe ; durée de conservation (en clarification auprès de vous) | les valeurs définitives de P3 et P4 (valeurs prudentes par défaut en attendant) |
| R-24 | R-05 | Nom final ; signature de l'installateur (certificat, identité juridique de l'éditeur) | la diffusion |
| R-25 | R-09 | Conditions de la licence propriétaire à traduire en texte juridique (usages permis, revente par des tiers, gratuité ou vente, juridiction) ; professionnel du droit chargé de la rédaction | la diffusion |

Restent aussi à traiter avec vous (hors questions) : déploiements payants, comptes externes, texte juridique (à faire
valider par un professionnel du droit, R-25), accès à des données réelles ; avant la diffusion : nom définitif et
signature de l'installateur (R-24).

**Questions de suivi présentées le 2026-09-30 — toutes répondues le 2026-09-30 vers 12:50Z** (R-35 précisions, R-38 et M-8 : sections ci-dessus) ; texte d'origine gardé pour l'historique (revue de l'ADR-K8, `docs/chantiers/controle/revues/2026-09-30-revue-ADR-K8.md` ;
aucune n'est tranchée par la coordination ; rien n'est partagé d'ici là) :
- **R-35 / Q1, qui choisit** (précision déjà demandée), avec trois compléments : seulement l'auteur de l'enregistrement ou
  toute personne qui peut modifier la réunion ; qui peut arrêter un partage ou faire supprimer les copies partout ; si le
  responsable autorise le partage pour l'équipe, cela vaut-il pour les enregistrements à venir seulement (proposé) ou aussi
  pour les existants ?
- **R-35 / Q2, qui reçoit une copie** : seulement les membres qui peuvent lire le projet de la réunion (recommandé), ou tous
  les postes de l'équipe (copie cachée dans l'application mais présente sur leur ordinateur) ?
- **R-35 / Q3, quand la transcription n'est pas partagée** : la citation mot pour mot jointe à une action proposée par
  l'assistant part-elle avec la proposition, reste-t-elle sur le poste (recommandé), ou est-elle remplacée par une simple
  mention ? Les lignes d'historique des enregistrements sont-elles gardées dans l'historique commun ou retirées
  (recommandé : retirées) ?
- **R-35 / Q4, arrêter le partage** : seulement les nouveaux envois (copies déjà reçues gardées et signalées), ou aussi une
  option « arrêter et faire supprimer les copies reçues », dite et propagée ?
- **R-35 / Q5, retrait de l'accord d'enregistrement après un partage** : proposition prudente de la coordination, à
  confirmer : plus aucun nouveau partage ; copies existantes signalées « accord retiré », suppression proposée à l'auteur.
- **R-38, clôture de la mission 2 du chantier G** (packs d'éléments, EC-39) : **proposée** par la coordination, dans la
  forme de R-32 (périmètre de la mission seulement ; ni validation du chantier ni des cas d'usage ; ni diffusion ; limites
  conservées dans `ECARTS.md` ; Windows non vérifié). Toutes les réserves des revues sont levées (relance 5 :
  `docs/chantiers/controle/revues/2026-09-30-levee-relance5-mission2-G.md`).

## Hypothèses réversibles en vigueur (sans décision de votre part)

État actuel, **pas la cible** (décisions du soir) : DOCX seul pour les documents (cible R-02) ; un utilisateur par espace
sur un poste (cible R-03). Hypothèses : ressource = nom libre d'un champ personne (à rattacher aux comptes, R-03) ; version
de travail 0.6.0 sous le nom provisoire « Project OS » (nom provisoire confirmé, R-05 ; corrections du 2026-09-27 : ce
paragraphe citait encore 0.3.0, puis 0.5.0) ; installateur non signé (R-24 : décision avant la diffusion ; aucun achat de certificat) ; aucune valeur d'exemple (seuils, catégories, statuts) dans les méthodes
fournies ; onglet « Dépendances » pour toute méthode (REP-20260927-0020-F-7) ; tableau de bord d'un projet composé par
la méthode, pas par chaque utilisateur (écart EC-13, UC-08 : « l'administrateur compose … tableaux de bord »),
présentation seulement ; noms de fichiers réservés par Windows (`CON`, `NUL`, `COM1`…, liste de la documentation
Microsoft telle que connue, non consultable depuis l'environnement de développement : à confirmer en recette) : jamais
produits par le logiciel, acceptés dans une sauvegarde ou une extension, refusés seulement à la restauration sous
Windows avec un message explicite (revue de la coordination, NOUVEAU-C-1 à C-3) ; classeur XLSX d'un connecteur
(écart EC-30) : une seule feuille synchronisée, toujours nommée dans la connexion ; cellule à formule jamais remplacée ;
ligne retirée vidée entièrement sans décalage (annoncé avant confirmation) ; lignes ajoutées après la dernière ligne remplie ;
classeur qui contient des formules marqué pour être recalculé à l'ouverture après une écriture (revue NOUVEAU-D-8).

## Archive — options et recommandations soumises avant vos décisions (état au 2026-09-27, avant 21:50Z)

Conservées pour l'historique. **Ces recommandations ne sont pas des décisions** ; vos décisions en vigueur sont dans
la section « Décisions du propriétaire du 2026-09-27 au soir ». Recommandations non retenues : R-01 (a) pilote
individuel ; R-02 « DOCX d'abord » comme cible ; R-03 (a) V1 individuelle ; R-04 (a) pas d'audio en V1 ; R-17 (a)
déclaratives seulement ; R-19 (a) aucun assistant en V1.

### Les cinq décisions soumises en priorité (texte d'origine)

#### R-01 — Périmètre de la première version Windows — proposé — **bloquant**

- **Options.** (a) Pilote individuel et local : espaces, méthodes fournies (simple, par phases, vierge), Studio
  (formules comprises), vues, tableau de bord, jalons et clôture, changements et références, réunions sans audio,
  documents DOCX, sauvegarde et journal, portefeuille ; risques et budget seulement par configuration explicite.
  (b) La même chose sans le Studio (méthodes fournies seulement). (c) Attendre l'import (UC-06, en cours) et les
  droits (UC-36, voir R-03).
- **Recommandation.** (a), diffusée d'abord à vous seul puis à quelques pilotes : tout y est vérifié sous Linux, rien
  n'exige de serveur, de compte ni d'IA, et les manques (droits, audio, IA, connecteurs, extensions) ne gênent pas
  un usage individuel.
- **Conséquences.** Installateur non signé (alerte Windows, voir R-05) ; un utilisateur à la fois par espace ;
  aucune donnée ne quitte le poste.
- **Retour arrière.** Oui : périmètre élargi par versions suivantes ; les espaces se mettent à jour par migrations.
- **Préalable à toute sortie.** Recette Windows réussie (`VERIFICATION_WINDOWS.md`), y compris l'ouverture réelle des
  documents dans Word — **non vérifiée à ce jour**.

#### R-02 — Format documentaire prioritaire et sources des modèles officiels (A4, A7) — proposé / reporté

- **Options (format).** DOCX d'abord (fait, sans dépendance, autres formats par adaptateur) ; ODT ; Markdown ou PDF ;
  plusieurs formats dès la V1.
- **Recommandation.** Confirmer DOCX d'abord : Word est l'outil courant, le document généré reste un fichier Word
  standard et les données restent dans l'espace.
- **Sources des modèles officiels — reporté.** Il vous revient de désigner les fichiers validés (modèles de votre
  organisation). Tant qu'ils ne sont pas désignés, aucun modèle officiel ni pack d'organisation n'est construit ; les
  modèles génériques (R-16) restent toujours possibles.
- **Retour arrière.** Oui pour le format (adaptateur `DocumentFormatAdapter`). **Bloquant** : non pour une V1
  générique ; oui pour un pack d'organisation.

#### R-03 — Usage individuel local ou collaboration ; identité et droits (A5, UC-36) — proposé — bloquant pour un usage d'équipe

- **Options.** (a) V1 individuelle : un utilisateur par espace (verrou), nom saisi pour l'historique, pas de droits.
  (b) Espace sur un lecteur réseau, un seul utilisateur à la fois. (c) Comptes locaux et rôles déclarés dans la
  méthode, appliqués localement. (d) Serveur et synchronisation (UC-42), hors V1.
- **Recommandation.** (a) pour la V1, puis (c) conçu sans serveur. La préparation existe (identifiants UUID v7,
  journal en ajout seul, contrôle de révision). (b) déconseillé sans essai : SQLite sur un partage réseau expose à des
  problèmes de verrouillage.
- **Conséquences de (a).** Pas de contrôle d'accès : toute personne qui accède au dossier voit tout. Les questions
  suivantes restent ouvertes et suivront votre réponse : journal réservé à un rôle (A-3), publication des comptes rendus
  (C), ressource = nom libre d'un champ personne (E-5), capacité par projet ou partagée (F-4, R-12).
- **Retour arrière.** Oui : comptes et rôles ajoutables par migration, noms libres rattachables ensuite.

#### R-04 — Audio et transcription ; confidentialité et conservation (A6, UC-30 audio, UC-31) — reporté

- **Options.** (a) Pas d'audio en V1 (état actuel). (b) Enregistrement local sans transcription. (c) Transcription
  locale (ex. whisper.cpp, licence MIT, modèles volumineux). (d) Service de transcription externe.
- **Recommandation.** (a) en V1. Plus tard, (c) si vous le souhaitez : désactivée par défaut, consentement explicite
  enregistré, durée de conservation fixée par vous.
- **Conséquences.** Comptes rendus saisis à la main (le parcours sans transcription fonctionne et est vérifié).
- **Retour arrière.** Oui. **Bloquant** : non.

#### R-05 — Nom, signature du code, mise à jour (A8) — proposé — **bloquant pour une diffusion large**

- **Options.** Nom : « Project OS » (provisoire) ou autre. Signature : aucune (alerte SmartScreen) ou certificat de
  signature (coût annuel, identité juridique de l'éditeur). Mise à jour : manuelle (nouvel installateur) ou
  automatique (canal à héberger, donc un serveur de diffusion).
- **Recommandation.** Pilote sous le nom provisoire, non signé, mise à jour manuelle ; décider nom et signature avant
  toute diffusion au-delà de quelques pilotes.
- **Retour arrière.** Nom et signature modifiables avant diffusion large ; les identifiants techniques internes
  (`org.projectos.desktop`, formats `project-os/*`) sont à conserver pour ne pas casser les espaces existants.

### Autres sujets ouverts (texte d'origine)

| Id | Sujet | État | Options et recommandation | Conséquences / retour arrière | Bloquant |
|---|---|---|---|---|---|
| R-06 | Échelles et seuils des risques, budget, charge (E-1) | proposé | Exemple actuel (probabilité × impact sur 4 niveaux, niveaux dès 1/4/8/12, alerte budget à 90 %, catégories, cycle d'achat, jours par semaine) ; vos échelles ; ou aucune valeur par défaut. **Reco** : vos échelles si un référentiel existe, sinon aucune valeur par défaut et l'exemple proposé seulement à l'activation | Configuration de méthode : modifiable par nouvelle version ; projets existants inchangés jusqu'à migration explicite | non |
| R-07 | Cycle documentaire d'exemple ; nouvelle version d'un document validé (D-1, D) | proposé | Cycle d'exemple « En rédaction → À valider → Validé / Abandonné », vos statuts, ou aucun par défaut. Nouvelle version d'un document validé : aujourd'hui la version validée reste marquée, sans retour automatique à un état antérieur. **Reco** : aucun statut imposé ; la règle de re-validation vous revient (règle métier) | Statuts propres à chaque méthode ; les statuts historiques restent des faits, pas des statuts du noyau | non |
| R-08 | Stack (A1) | proposé | Electron, TypeScript, React, SQLite intégré (ADR-0001), éprouvé ici de bout en bout. **Reco** : confirmer | Installateur d'environ 110 Mo ; logique métier en TypeScript pur, portable ; changer de stack coûterait une réécriture de l'interface | oui |
| R-09 | Licence du produit (A3) | proposé | Composants permissifs uniquement (contrôlé par `npm run licenses`) ; licence du produit à choisir : usage interne, open source permissive, EUPL… **Reco** : décider avant toute diffusion hors de votre organisation | Conditionne aussi un éventuel éditeur Office intégré (souvent AGPL) | oui (diffusion externe) |
| R-10 | Vérification Windows (A2) | proposé | Construction dans le Cloud + recette sur votre PC (option A manuelle ou B automatisée) ; intégration continue Windows possible plus tard (Azure Pipelines). **Reco** : recette courte à chaque version candidate | Sans recette Windows, rien n'est annoncé comme vérifié sur Windows | oui |
| R-11 | Date prévue des jalons de phase (F-3) | proposé (implémenté, réversible) | Date facultative planifiée par projet, tracée, signalée au tableau de bord si dépassée ; alternatives : date issue d'un champ de projet, ou pas de date. **Reco** : garder | Colonne facultative ; fonction retirable sans perte de données | non |
| R-12 | Capacité par projet ou partagée (F-4) | proposé | Les deux coexistent et l'écran dit laquelle est utilisée. **Reco** : décider avec R-03 (ressources rattachées aux comptes) | Rattachement par migration | non |
| R-13 | Types de réunion par défaut (C) | proposé | Types génériques actuels du module, ou types plus riches (comité de pilotage, point d'équipe…). **Reco** : attendre vos types, sans règle propre à une organisation | Configuration de méthode | non |
| R-14 | Sauvegardes (A-1, A-2) | proposé | Espace restauré : même identifiant (actuel) ou copie avec nouvel identifiant ; sauvegardes automatiques : toutes gardées (actuel) ou purge des N plus anciennes. **Reco** : ajouter « restaurer comme copie » ; purge seulement au-delà d'un nombre que vous fixez | Réversible ; une purge supprime des fichiers : jamais sans votre accord | non |
| CTRL-5 | Consigne commune dans `CLAUDE.md` (contrôle des chevauchements, proposée par la session de contrôle) | proposé | Ajouter à la section « Construction » : « Avant de lancer, d'élargir ou d'intégrer un chantier, applique la procédure de contrôle des chevauchements (`docs/chantiers/controle/PROCEDURE.md`) ; chaque fonction a un seul responsable, inscrit au registre (`docs/chantiers/controle/REGISTRE_RESPONSABILITES.md`) ; cherche aussi dans les branches non intégrées avant d'affirmer qu'une fonction manque. » ; ou ne rien ajouter (la règle 12 des chantiers l'impose déjà aux sessions qui lisent `docs/chantiers/README.md`). **Reco** : ajouter, car toutes les sessions lisent `CLAUDE.md` | `CLAUDE.md` est votre document : la coordination ne le modifie pas sans votre réponse ; retirable à tout moment | non |
| R-17 | Extensions qui exécutent du code (UC-38) | proposé | (a) Extensions déclaratives seulement (contenu : méthodes, modèles) — V1 en cours, chantier I ; (b) code d'extension exécuté dans un processus isolé, avec permissions déclarées et accordées par vous ; (c) code signé par un éditeur de confiance. **Reco** : (a) pour la V1 ; (b) seulement si un besoin concret apparaît, après revue de sécurité | Exécuter du code tiers ouvre un risque sur les données du poste : rien n'est exécuté sans votre réponse. Contexte ajouté le 2026-09-27 (revue du moment C de I, C-I-6 ; écart EC-31) : le contenu actif d'un modèle DOCX (macros, objets incorporés, ressources externes) n'est jamais exécuté par l'application ; il est détecté, refusé sans confirmation explicite à l'import et bloquant pour une extension en attendant votre réponse | non |
| R-18 | Connecteurs : outils externes prioritaires, connexion réseau (UC-39) | proposé | Connecteurs par fichiers (tableur d'échange, agenda ICS) — V1 en cours, chantier J, sans réseau ; connecteur réseau vers un outil précis (messagerie, agenda d'entreprise, outil de gestion de projet…) : lequel, avec quel compte, quelles données échangées ? **Reco** : fichiers d'abord ; un connecteur réseau seulement pour un outil que vous désignez | Un connecteur réseau suppose un compte et un transfert de données hors du poste | non |
| R-19 | Assistants IA et fournisseurs de modèles (UC-40, UC-41) | reporté | (a) Aucun assistant IA en V1 ; (b) IA locale (modèle sur le poste, sans envoi de données) ; (c) service externe (abonnement, données envoyées). Dans tous les cas : désactivée par défaut, rien d'officiel sans validation humaine (D-08). **Reco** : (a) en V1, puis (b) si vous le souhaitez | Aucun fournisseur n'est choisi ni installé sans votre réponse ; le produit reste complet sans IA | non |
| R-15 | Packs d'organisation : méthodes et modèles (A7) | reporté | Rien n'est construit tant qu'une source officielle n'est pas désignée (voir R-02) ; les modèles génériques restent possibles (R-16) | — | non (V1 générique) |
