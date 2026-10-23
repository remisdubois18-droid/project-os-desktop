# Licence de Project OS — points à faire valider par un professionnel du droit

Préparé par la coordination le 2026-09-28 à partir de la décision R-25 du propriétaire
(`docs/coordination/reponses/REP-20260928-0934-R-25.md`).

**Ce document n'est ni un texte de licence ni un avis juridique.** C'est une liste de questions à soumettre, avant
toute diffusion, à un professionnel du droit choisi par le propriétaire. Les références de textes sont des pistes à
vérifier, pas des conclusions. La coordination ne rédige pas de licence définitive (consigne du propriétaire).

## 1. Orientation décidée par le propriétaire (R-25, 2026-09-28)

- Licence **propriétaire d'utilisation**, compatible avec une distribution **gratuite ou payante**.
- Usage **individuel** et usage **interne d'une équipe sur plusieurs postes**, **sans abonnement obligatoire**.
- Le propriétaire **conserve les droits** sur le logiciel et son code. **Redistribution**, **revente sous un autre nom**
  et **commercialisation d'une version dérivée** soumises à son **autorisation**, **sous réserve des droits impératifs
  applicables**.
- Les utilisateurs **conservent leurs données, documents, workflows et packs** et peuvent les **exporter**.
- **Prix, support et mises à jour** définis **séparément**.

Décisions liées : R-09 (licence propriétaire, aucune licence open source appliquée au produit) ; R-24 (nom définitif et
signature de l'installateur choisis par le propriétaire avant la diffusion).

## 2. Faits techniques utiles à l'examen (vérifiés le 2026-09-28 sur la branche de référence, commit `1bf81ba`)

- Application de bureau (Electron) installée par utilisateur sous Windows ; version de travail 0.6.0, non diffusée.
- Données enregistrées **sur le poste**, dans un dossier par espace de travail ; aucun serveur de l'éditeur ; aucune
  télémétrie ni appel réseau vers l'éditeur dans le code intégré (recherche dans `src/`).
- Services externes **choisis et configurés par l'utilisateur** seulement (en cours de développement) : connecteurs vers
  des outils, assistants d'IA, moteurs de transcription, hébergement de la collaboration (R-22) ; clés et comptes de
  l'utilisateur.
- Exports existants : sauvegarde complète (ZIP), export de l'espace (JSON documenté), CSV, packs de méthode,
  extensions déclaratives, documents générés (DOCX, formats ouverts en cours).
- Composants tiers distribués dans l'installateur : Electron (contient Chromium et ses composants, avec le fichier
  `LICENSES.chromium.html`), React, react-dom, scheduler, zod — tous sous licence MIT selon `npm run licenses`
  (2026-09-28). Outils de développement non distribués (dont des licences MPL-2.0 et WTFPL signalées « à examiner si
  distribué »). `package.json` : `"license": "UNLICENSED"`, `"private": true`.
- Code écrit en grande partie par des sessions d'assistance par IA, sous la direction du propriétaire (historique Git).

## 3. Points à valider

| # | Sujet | Questions à trancher |
|---|---|---|
| 1 | Titulaire des droits | Qui est l'éditeur (personne physique ou société) ? Comment établir et documenter la titularité des droits sur un code produit avec une assistance par IA (protection par le droit d'auteur, conditions d'utilisation des outils employés) ? Lien avec l'identité exigée pour signer l'installateur (R-24). |
| 2 | Forme et acceptation | Contrat de licence d'utilisation : mode d'acceptation (installation, écran d'accord) ; langue (texte en français pour les utilisateurs en France, à vérifier) ; un texte unique pour la distribution gratuite et payante, ou deux variantes ? |
| 3 | Étendue de l'usage permis | Définir « usage individuel », « équipe » et « usage interne » ; nombre de postes ou d'utilisateurs ; entités liées, prestataires et sous-traitants travaillant pour l'équipe ; durée (perpétuelle ou non) ; territoire ; usage hors ligne. |
| 4 | Réserves et autorisations | Rédaction des interdictions (redistribution, revente sous un autre nom, version dérivée commercialisée) et de la procédure d'autorisation ; articulation avec les **droits impératifs** de l'utilisateur légitime (en France, à vérifier : article L122-6-1 du Code de la propriété intellectuelle — copie de sauvegarde, observation du fonctionnement, interopérabilité ; directive 2009/24/CE) ; épuisement du droit de distribution pour des copies payantes (jurisprudence de la Cour de justice de l'Union sur la revente de licences, à examiner). |
| 5 | Données et contenus des utilisateurs | Clause affirmant que les données, documents, workflows, packs et extensions créés par les utilisateurs leur appartiennent et restent exportables, y compris après la fin de la licence ; statut des formats d'échange (`project-os/…`, `.posext`) : un tiers peut-il les lire ou les produire librement ? |
| 6 | Protection des données personnelles | Rôle de l'éditeur au sens du RGPD quand il n'opère aucun service (a priori aucun traitement par l'éditeur ; l'organisation utilisatrice est responsable de ses traitements) ; ce qui change si l'éditeur propose un jour un hébergement ou un support accédant aux données. |
| 7 | Audio et transcription (R-31) | Formulation des avertissements : l'application aide au paramétrage (accords, informations, conservation) sans garantir seule la conformité ; l'accord de l'utilisateur ne remplace pas les obligations envers les participants ; responsabilités de l'organisation et du fournisseur de transcription externe. |
| 8 | Services tiers choisis par l'utilisateur | Fournisseurs d'IA, connecteurs, moteurs de transcription, hébergeurs (R-22) : leurs conditions s'appliquent entre l'utilisateur et eux ; coûts et clés à la charge de l'utilisateur ; absence de garantie de l'éditeur sur ces services et sur un hébergeur non testé. |
| 9 | Extensions et packs de tiers | Responsabilité pour une extension exécutant du code ou un pack créé par un tiers (R-17, R-29) ; portée de la signature affichée (identité et intégrité, pas une garantie de contenu). |
| 10 | Composants tiers | Obligations d'attribution des licences MIT et des composants de Chromium : avis à inclure dans l'installateur et dans « À propos » (présence de `LICENSES.chromium.html` dans l'installateur construit : à vérifier) ; règle pour toute dépendance future distribuée. |
| 11 | Garanties et responsabilité | Limitations et exclusions selon que l'utilisateur est consommateur ou professionnel ; régimes impératifs (garantie légale de conformité des contenus numériques pour les consommateurs, clauses abusives, déséquilibre significatif entre professionnels, à vérifier) ; cas de la distribution gratuite. |
| 12 | Mises à jour et sécurité | « Mises à jour définies séparément » face aux obligations éventuelles de fournir les mises à jour nécessaires à la conformité (consommateurs) et aux obligations de sécurité des produits comportant des éléments numériques (règlement (UE) 2024/2847 sur la cyberrésilience : applicabilité, gestion des vulnérabilités, calendrier, à examiner). |
| 13 | Prix, paiement, support | Conditions générales de vente séparées pour la version payante ; droit de rétractation pour un contenu numérique ; contenu et durée du support. |
| 14 | Durée et fin | Résiliation, effets de la fin de licence (arrêt d'usage, conservation et export des données par l'utilisateur). |
| 15 | Droit applicable et juridiction | Choix du droit et du tribunal ; règles protectrices du pays de résidence d'un consommateur. |
| 16 | Nom et marque (R-24) | Recherche d'antériorité avant le choix du nom définitif ; dépôt éventuel ; « Project OS » est un nom provisoire de test. |
| 17 | Chiffrement | Fonctions de chiffrement (coffre des secrets du poste, chiffrement de la copie locale envisagé) : formalités éventuelles de mise sur le marché ou d'exportation (a priori usage courant, à confirmer). |
| 18 | Serveur de coédition fourni (Q-SD-17) | Un serveur de coédition libre et gratuit doit être fourni avec l'installateur, au choix de l'administrateur entre ONLYOFFICE Docs (AGPL v3 avec conditions additionnelles de l'article 7) et Collabora Online CODE (MPL 2.0 et parties tierces) ; évaluation technique : `docs/conception/COEDITION_SERVEUR_FOURNI.md`. Pour chaque serveur et chaque forme, quelles obligations et sont-elles compatibles avec la licence propriétaire du produit (D-16, D-29) ? **F2a** (paquet officiel non modifié dans l'installateur de Project OS, programme séparé) : l'inclusion forme-t-elle un agrégat (AGPL §5) ou un « Larger Work » (MPL §3.3) ? quelle source correspondante offrir, où et combien de temps (AGPL §6, MPL §3.2) ? **F2b** (installateur compagnon livré à côté) : les obligations sont-elles les mêmes qu'en F2a ? **F1** (téléchargement chez l'éditeur, à la demande de l'administrateur) : Project OS « transmet »-il le serveur, et que doit-il encore afficher ? **F3** (version modifiée : marque, réglages, correctifs) : faut-il l'écarter (AGPL §13, mention de modification exigée par ONLYOFFICE) ? Quelles mentions de l'article 7 d'ONLYOFFICE afficher dans l'écran de coédition, et quel usage des noms « ONLYOFFICE » et « Collabora » est permis ? Quelles licences et quels droits de redistribution pour les prérequis embarqués (OpenSSL, runtimes Visual C++, distribution Linux pour WSL) et pour les composants tiers du serveur lui-même (par exemple Hunspell, en tri-licence MPL 1.1/GPL 2.0/LGPL 2.1, dans ONLYOFFICE ; bibliothèques que les binaires de Collabora « may be statically linked against ») ? Le connecteur de T13 vers un serveur AGPL existant crée-t-il un lien qui change la licence du produit (note T12, §5) ? Q-SD-17 tient-elle lieu de la « décision explicite » qu'exige la règle 2 de `DEPENDENCIES.md` pour un composant AGPL ou MPL distribué, et quelle exception bornée (version, empreinte, sources) faut-il, sur le modèle de R-FONC002-ONE ? Voir aussi la rangée n° 10 (« Composants tiers » : « règle pour toute dépendance future distribuée ») et la rangée n° 12 (« Mises à jour et sécurité » : règlement (UE) 2024/2847, gestion des vulnérabilités) : livrer un serveur dans l'installateur rend-il le diffuseur comptable des vulnérabilités de ce composant, et une mise à jour seulement par un nouvel installateur de Project OS suffit-elle ? |
| 19 | Fichiers d'essai tiers (R-44, R-45) | Fichiers d'essai de projets libres gardés dans `tests/` seulement (jamais dans l'installateur ; vérifié à chaque construction par `scripts/check-package.mjs`, qui refuse tout fichier du paquet au contenu d'un fichier de `tests/`, moment C MC26) : licence établie par la déclaration du projet plutôt que fichier par fichier ; contenu d'un gabarit d'éditeur commercial ; propriétés portant le nom de leurs auteurs ; effet d'une diffusion future du dépôt (MPL 2.0 : texte de la licence et accès à la forme source à joindre). R-45 (2026-10-01, « a ») : les trois `.vsd` de libvisio acceptés tels quels dans les tests ; reste à examiner avant toute diffusion du dépôt. (Numérotée 17 du 2026-10-01 au 2026-10-20, en doublon de « Chiffrement » ; citée « point 17 » par `docs/coordination/reponses/REP-20261001-1850-R-45.md`.) |
| 20 | Noms des méthodes prêtes à l'emploi inspirées de référentiels connus (REV-PI-4, Q-STU-1) | Le logiciel propose des méthodes **inspirées** de pratiques connues, écrites avec un vocabulaire générique, sans aucun texte des manuels officiels ni du Guide Scrum. Par choix du propriétaire du 2026-10-23, leur nom affiché contient une mention courte « (inspirée de PRINCE2®) » (de même ITIL®, PeopleCert, et PMBOK® Guide, PMI) et leur description commence par « PRINCE2® est une marque déposée de PeopleCert ; cette méthode n'est ni affiliée ni approuvée par PeopleCert ; aucun texte officiel n'est repris. » (1) Ces mentions sont-elles un usage permis d'une marque pour désigner l'objet du produit (règlement (UE) 2017/1001, art. 14 ; CPI, art. L. 713-6), dans un logiciel vendu ou distribué gratuitement (D-29), ou faut-il une licence du titulaire (programme payant de PeopleCert) ? (2) Si elle n'est pas permise, quelle forme l'est (description seulement, aucune mention) ? (3) Les termes « Scrum », « sprint », « carnet de produit », « Kanban », « cycle en V » sont-ils libres ? Le Guide Scrum est sous CC BY-SA 4.0 : sans aucune phrase reprise, aucune obligation n'en découle-t-elle ? (4) Les méthodes exportées par les utilisateurs (D-29) peuvent-elles circuler avec ces mentions ? Portée d'un repli si l'avis est défavorable : une nouvelle version de chaque méthode retire la mention, mais la version 1.0.0 reste dans les espaces où elle a été ajoutée (dépréciable, non supprimable), les projets épinglés sur elle la gardent jusqu'à leur migration, et les copies et packs exportés gardent la mention (fiche STU, §2 ; rangée insérée par la coordination le 2026-10-23, demande STU-1). |

## 4. Après validation

Le texte validé sera ajouté au dépôt (fichier de licence, écran d'accord, mention dans « À propos »), `package.json` et
l'installateur mis à jour en conséquence, et la version diffusable ne sera construite qu'ensuite
(`docs/DELIVERY_PLAN.md`, préalables de la diffusion).
