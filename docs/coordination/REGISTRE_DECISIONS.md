# Registre des décisions

Mis à jour le 2026-09-27 par la coordination. Protocole, boîte de questions et historique des réponses :
`docs/coordination/README.md`, `QUESTIONS.md`, `reponses/`. **Aucune recommandation ci-dessous n'est une décision** : l'état d'un
sujet ne devient « confirmé » que sur votre réponse explicite. États : **proposé** (recommandation en attente de
votre réponse), **confirmé par vous**, **reporté** (rien n'est construit tant que vous n'avez pas répondu).
« Bloquant » signifie bloquant pour une sortie (diffusion d'une version), pas pour la poursuite du développement.

## Déjà confirmé par vous (consignes explicites)

- Aucune dépendance obligatoire à un serveur, un cloud, un abonnement ou une IA pour les fonctions essentielles.
- Aucune règle métier propre à une organisation dans le noyau : une méthodologie d'organisation reste un pack
  facultatif (consignes de `CLAUDE.md` et `docs/DECISIONS.md`). Ces consignes ne limitent jamais ce que l'utilisateur
  peut créer ou importer (R-16).
- Pas de GitHub Actions : construction dans le Cloud, vérification d'exécution sur votre PC (2026-09-26).
- Pas de règle métier d'une organisation, de seuils de risques ou de budget, de droits multi-utilisateurs, d'audio ou de
  transcription, ni de nom commercial figés sans votre réponse (2026-09-26). En application, les versions de
  méthodes fournies qui contenaient des seuils et statuts d'exemple ont été **retirées avant toute diffusion**
  (`CONTRACTS.md`, 2026-09-26).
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

## Les cinq décisions à vous soumettre en priorité

### R-01 — Périmètre de la première version Windows — proposé — **bloquant**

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

### R-02 — Format documentaire prioritaire et sources des modèles officiels (A4, A7) — proposé / reporté

- **Options (format).** DOCX d'abord (fait, sans dépendance, autres formats par adaptateur) ; ODT ; Markdown ou PDF ;
  plusieurs formats dès la V1.
- **Recommandation.** Confirmer DOCX d'abord : Word est l'outil courant, le document généré reste un fichier Word
  standard et les données restent dans l'espace.
- **Sources des modèles officiels — reporté.** Il vous revient de désigner les fichiers validés (modèles de votre
  organisation). Tant qu'ils ne sont pas désignés, aucun modèle officiel ni pack d'organisation n'est construit ; les
  modèles génériques (R-16) restent toujours possibles.
- **Retour arrière.** Oui pour le format (adaptateur `DocumentFormatAdapter`). **Bloquant** : non pour une V1
  générique ; oui pour un pack d'organisation.

### R-03 — Usage individuel local ou collaboration ; identité et droits (A5, UC-36) — proposé — bloquant pour un usage d'équipe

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

### R-04 — Audio et transcription ; confidentialité et conservation (A6, UC-30 audio, UC-31) — reporté

- **Options.** (a) Pas d'audio en V1 (état actuel). (b) Enregistrement local sans transcription. (c) Transcription
  locale (ex. whisper.cpp, licence MIT, modèles volumineux). (d) Service de transcription externe.
- **Recommandation.** (a) en V1. Plus tard, (c) si vous le souhaitez : désactivée par défaut, consentement explicite
  enregistré, durée de conservation fixée par vous.
- **Conséquences.** Comptes rendus saisis à la main (le parcours sans transcription fonctionne et est vérifié).
- **Retour arrière.** Oui. **Bloquant** : non.

### R-05 — Nom, signature du code, mise à jour (A8) — proposé — **bloquant pour une diffusion large**

- **Options.** Nom : « Project OS » (provisoire) ou autre. Signature : aucune (alerte SmartScreen) ou certificat de
  signature (coût annuel, identité juridique de l'éditeur). Mise à jour : manuelle (nouvel installateur) ou
  automatique (canal à héberger, donc un serveur de diffusion).
- **Recommandation.** Pilote sous le nom provisoire, non signé, mise à jour manuelle ; décider nom et signature avant
  toute diffusion au-delà de quelques pilotes.
- **Retour arrière.** Nom et signature modifiables avant diffusion large ; les identifiants techniques internes
  (`org.projectos.desktop`, formats `project-os/*`) sont à conserver pour ne pas casser les espaces existants.

## Autres sujets ouverts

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

## Hypothèses réversibles en vigueur (sans décision de votre part)

DOCX d'abord ; un utilisateur par espace ; ressource = nom libre d'un champ personne ; date prévue des jalons
facultative ; version de travail 0.6.0 sous le nom provisoire « Project OS » (corrections du 2026-09-27 : ce paragraphe
citait encore 0.3.0, puis 0.5.0) ; installateur non signé ; aucune valeur d'exemple (seuils, catégories, statuts) dans les méthodes
fournies ; onglet « Dépendances » pour toute méthode (REP-20260927-0020-F-7) ; tableau de bord d'un projet composé par
la méthode, pas par chaque utilisateur (écart EC-13, UC-08 : « l'administrateur compose … tableaux de bord »),
présentation seulement ; noms de fichiers réservés par Windows (`CON`, `NUL`, `COM1`…, liste de la documentation
Microsoft telle que connue, non consultable depuis l'environnement de développement : à confirmer en recette) : jamais
produits par le logiciel, acceptés dans une sauvegarde ou une extension, refusés seulement à la restauration sous
Windows avec un message explicite (revue de la coordination, NOUVEAU-C-1 à C-3) ; classeur XLSX d'un connecteur
(écart EC-30) : une seule feuille synchronisée, toujours nommée dans la connexion ; cellule à formule jamais remplacée ;
ligne retirée vidée entièrement sans décalage (annoncé avant confirmation) ; lignes ajoutées après la dernière ligne remplie ;
classeur qui contient des formules marqué pour être recalculé à l'ouverture après une écriture (revue NOUVEAU-D-8).
