# 3. Méthodes et Studio

Cas d’usage : UC-07 à UC-14. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `a7e7ec32`) ; lignes des tranches STU : réponses de la coordination citées dans la cellule ; exception, ligne UC-08 : limites tirées de `DECISIONS.md` des 2026-10-18 et 2026-10-19, citées dans la cellule |
|---|---|
| Catalogue des méthodes, copie, nouvelle méthode | Vérifié sous Linux (e2e `studio.spec.ts`) |
| Types d’objets, champs, relations — UC-07 | Vérifié sous Linux (e2e `studio.spec.ts`) |
| Sections de formulaire, fiche projet, vues, tableau de bord — UC-08 | Vérifié sous Linux (e2e `studio-2.spec.ts`, `forms.spec.ts`, `project-form.spec.ts`, `dashboard.spec.ts`) ; **limites décidées le 2026-10-18** (D-UC08-2, D-UC08-5, D-UC08-6, D-UC08-7, D-UC08-8, D-UC08-ACC, `DECISIONS.md`, 2026-10-18 ; précisées le 2026-10-19 par Q-RO, Q-PART, Q-DES, Q-VIS, Q-COPY, Q-ACC-W, Q-RO-IA, Q-DES-W, `DECISIONS.md`, 2026-10-19) : droits par champ non prévus pour l’instant (un compte qui lit un élément en lit tous les champs ; un compte qui peut le modifier peut en modifier tous les champs, sauf les champs calculés) ; vue réservée à des rôles non prévue pour l’instant (le masquage d’une vue dont aucun type n’est lisible : conçu, non disponible ; une capacité « voir la vue » pourra s’ajouter plus tard) ; compte rendu d’une réunion : tout lecteur qui voit le compte rendu le voit en entier ; il nomme les éléments (référence, titre et faits clés — responsable, échéance, date — au moment de la préparation), y compris ceux que ce lecteur ne peut pas lire ; le titre d’un élément repris à l’ordre du jour ou visé par une proposition reste visible au lecteur de la réunion, sans ouvrir l’élément sauf s’il y est désigné (D-UC08-8) ; « Préparer le compte rendu » reste ouvert à tout rédacteur de la réunion, qui peut relire le titre et les faits clés actuels d’éléments qu’il ne lit pas ; lecture seule du lecteur partiel : conçu, non disponible sur le poste qui détient le projet, où le noyau doit l’imposer à un compte de portée partielle au sens du code (lecture limitée à un type ou à des objets, sans « Lire un projet »), sauf sur les actions où il est désigné (D-UC08-2, Q-PART) ; la copie partielle reçue sur un autre poste est déjà en lecture seule (vérifié sous Linux, e2e `copie-partielle.spec.ts`, vert sur l’application assemblée, CH-93) ; un rédacteur de réunion à portée partielle garde les écritures de sa réunion selon ses rôles, ce qui reste permis, sauf le rejet d’une proposition pour un rédacteur limité aux réunions (Q-RO) ; ce rejet, décidé par Q-RO : conçu, non disponible ; refus de l’acceptation d’une proposition : conçu, non disponible ; ce rédacteur peut faire extraire par l’assistant les actions de la transcription de sa réunion et publier ces propositions selon ses rôles, ce qui reste permis (Q-RO-IA) ; refus de l’acceptation de ces propositions et de toute autre demande à l’assistant : conçu, non disponible ; sur une action où il est désigné, un compte de portée partielle en modifie les champs et en change l’état selon ses rôles, ce qui reste permis (Q-DES-W) ; refus de la supprimer et de créer un élément : conçu, non disponible ; accès des personnes désignées : conçu, non disponible (est désignée une personne citée dans tout champ « personne » d’un élément de type action, Q-DES ; en mode « demande d’accès », elle voit dans « Mon travail » la référence et le titre de l’action avec la demande, Q-VIS ; l’action ouverte lui est copiée sur son poste en lecture seule, Q-COPY ; elle ne la modifie pas depuis une copie partielle mais depuis un poste qui détient le projet, Q-ACC-W ; en mode « lecture et modification », elle en modifie les champs et en change l’état, sans la supprimer ni créer d’élément, Q-DES-W) ; réserves : Windows non vérifié, deux postes non vérifiés, recette humaine non faite |
| États et transitions, modèles de workflow, transitions limitées à certains types — UC-10 | Vérifié sous Linux (e2e `studio.spec.ts`, `workflow-models.spec.ts`, `transition-scope.spec.ts`) |
| Formules, contrôles, dérogations — UC-11 | Vérifié sous Linux (e2e `studio.spec.ts`, `rules.spec.ts`) |
| Simulation — UC-12 | Vérifié sous Linux (e2e `studio.spec.ts`) |
| Publication, versions (archiver, restaurer), packs de méthode — UC-13 | Vérifié sous Linux (e2e `studio.spec.ts`, `sm11-versions.spec.ts`, `method-deprecation.spec.ts`) |
| Packs d’éléments (workflows, formulaires) — UC-13 | Vérifié sous Linux (e2e `packs.spec.ts`) ; dernière relance levée selon `STATUS.md` (« relance 5 intégrée le 2026-09-30 (levée) ») ; **limites** : « aucune e2e n’installe une vraie extension qui apporte un pack (MC11-G-3) » ; « chemin absolu du fichier encore écrit dans l’historique d’un import fait par la personne (MC11-G-2, relance de G) » |
| Blocs de modules Risques, Budget, Réunions | Vérifié sous Linux (e2e `studio-2.spec.ts`) ; conditions « objets liés » et sections « liste d’objets » : décrites d’après le code de l’écran, parcours non rejoué à l’écran pour ce texte |
| Migration d’un projet vers une nouvelle version — UC-14 | Vérifié sous Linux (e2e `migration.spec.ts`) |
| Passage d’un projet à une copie de sa méthode — UC-14 (stu-T4) | Intégré le 2026-10-25, non fini (REP-20261025-POINT-0534 : modèles de documents de l’ancienne méthode, STU-5 b ; droit « voir tout le projet » non exigé, STU-19) ; e2e `stu-migration-copie.spec.ts` sous Linux ; reprise du tableau de bord personnel (stu-T4-c) : branche STU, non intégrée |
| Brouillon modifié ailleurs : jamais écrasé en silence, choix proposé (stu-T5a, sur un poste) | Intégré le 2026-10-25 (REP-20261025-POINT-0534) ; e2e `stu-brouillon-conflit.spec.ts` sous Linux (l’écriture « ailleurs » y est simulée : sur un poste, aucun parcours ne modifie aujourd’hui un brouillon ouvert) ; **limite** : entre deux PC, aucun choix n’est proposé et les deux PC peuvent garder des versions différentes du brouillon |
| Garde de sortie du Studio (brouillon modifié : confirmation avant de quitter, nouveau clic sur **Méthodes** = retour à la galerie des méthodes) | `STATUS.md`, paragraphe sur l’ergonomie : « Studio branché sur la garde de sortie … non vérifié sous Windows » |

> **Mots.** Les écrans de « Méthodes » (l’assistant, l’essai, la publication **et l’éditeur habituel**) disent « étape » (pour une grande étape de la méthode), « statut » (pour l’état d’une carte),
> « éléments », « nom court », « usage », « exception justifiée », « code de contrôle » et « valeur 1 », « valeur 2 » (au lieu
> de « workflow », « objet », « clé technique », « trait », « dérogation », « empreinte » et « opérande »). Les raisons de
> refus d’un passage rendues par le moteur partagé, les écrans des packs d’éléments, la fiche d’un élément, l’historique et les
> décisions de jalon les disent aussi. **Ce ne sont pas encore tous les mots** : l’aide, les méthodes fournies, les écrans de
> documents et les écrans d’administration (droits, synchronisation, connecteurs, extensions, portefeuille, import de fichiers)
> gardent les leurs (« objet », « workflow »…). Ces mots sont des choix de
> l’équipe de conception, que le propriétaire n’a pas relus et que personne n’a encore essayés à l’écran. La liste des mots
> employés, leur statut et leurs limites sont dans [le glossaire des méthodes](../ergonomie/GLOSSAIRE_METHODES.md).

Une **méthode** décrit ce que contient un projet : types d’éléments (actions, décisions, risques…), champs,
formulaires, états et transitions, étapes, vues, tableau de bord et modules. Le **Studio** permet de la modifier
**sans programmer**.

## La galerie des méthodes

> Chantier SM-12 : essais automatiques sous Linux (`sm12-galerie`, e2e `sm12-galerie.spec.ts`) ; **jamais regardé par une
> personne ni essayé sous Windows**. L’image ci-dessous montre l’ancien écran (un tableau) : elle est à refaire.

Rubrique **Méthodes** (partie **Studio**). Chaque méthode a **une carte**, rangée dans une rubrique :

- **Fournies avec Project OS** : les méthodes fournies (Méthode simple, Méthode par phases, Méthode vierge, Tableau libre),
  puis les méthodes de référence (voir « Méthodes prêtes à l’emploi ») ;
- **Méthodes de l’espace** : celles que vous avez créées ou copiées, brouillons compris ;
- **Importées** : celles qui viennent d’un fichier (rubrique absente s’il n’y en a pas) ;
- **Archivées** (repliée) : les méthodes de l’espace ou importées dont toutes les versions sont archivées.

Une carte dit l’état et la version (« Publiée · version 1.0.0 », avec « · Brouillon 1.1.0 en cours » s’il y en a un), les étapes
(« 3 étapes : Cadrage → Réalisation → Clôture »), le nombre de points de validation (les étapes qui ont une sortie) et
« Utilisée par 1 projet » (les projets que votre compte peut lire, corbeille exclue, toutes versions de la méthode). Les
documents et les réunions attendus n’y figurent pas encore. Si le contenu d’une méthode ne peut pas être lu, sa carte le dit
(« Le contenu de cette méthode n’a pas pu être lu. ») et garde ses boutons.

![Catalogue des méthodes (ancien écran, image à refaire)](images/studio-01-catalogue.webp)

Les boutons d’une carte agissent sur la version qu’elle décrit ; chacun n’apparaît que si votre compte en a le droit (un
bouton absent n’est jamais grisé) :

- **Utiliser** ouvre la création d’un projet avec cette méthode et cette version déjà choisies (« Retour » permet d’en
  changer) ;
- **Ouvrir** montre la version ; **Retour aux méthodes** ramène à la galerie ;
- **Copier** crée une méthode à vous à partir de celle-ci (l’originale ne change pas) ;
- **Plus ▾** range **Nouvelle version** (jamais pour une méthode fournie ni prête à l’emploi), **Exporter la version…** et
  **Archiver…** (motif obligatoire) ;
- une méthode archivée montre **Ouvrir** et **Restaurer**.

Un compte en lecture seule garde **Ouvrir**, **Utiliser** et **Exporter la version…**.

### Créer une méthode : quatre chemins

Le bandeau **Créer une méthode**, en haut, propose selon vos droits :

- **Adapter une méthode existante (recommandé)** : choisissez la méthode de départ dans **Partir de**, donnez un **Nom de
  la méthode**, puis **Créer le brouillon** ;
- **Créer avec un assistant** : quelques questions (voir « Créer ma méthode par questions ») ;
- **Importer un fichier** : une méthode exportée depuis Project OS (voir « Partager une méthode ou des éléments ») ;
- **Créer une méthode vide** : un nom, puis **Créer le brouillon**.

Le **Nom court de la méthode** et le **Numéro de version** sont rangés sous **Plus d’options** de la fenêtre ; ils s’affichent
d’eux-mêmes s’ils sont en erreur. Une méthode publiée ne se modifie jamais : on crée une **Nouvelle version**. Un brouillon
dont vous n’avez plus besoin s’**archive** : rien n’est effacé, il se restaure (voir « Versions : archiver et restaurer »).

### Plus d’options : toutes les versions

En bas de la page, **Plus d’options** (replié) garde le tableau **Toutes les versions** : une ligne par version, avec les
colonnes Méthode, Version, **État** (Brouillon, Publiée ou Archivée), Origine, Projets et les gestes **Consulter**, **Copier**,
**Nouvelle version**, **Exporter**, **Modifier** et **Archiver** un brouillon. C’est le seul endroit de la page qui montre le
nom court d’une méthode.

Tant que le brouillon a des modifications non enregistrées, l’éditeur l’indique (« Modifications non enregistrées ») ;
quitter l’écran — autre rubrique, projet, ou **Changer d’espace** — demande alors une confirmation. Un nouveau clic
sur **Méthodes** revient à la galerie (non vérifié sous Windows).

La zone « Validation de la méthode » signale les erreurs en continu ; cliquer sur une erreur amène au champ en cause.

## Créer ma méthode en sept pages

> Chantier SM-25 (guide ajouté par SM-29) : essais automatiques sous Linux ; **jamais essayé par une personne**, ni sous Windows.

**Créer ma méthode** ouvre une fenêtre en sept pages. Le fil dit où vous en êtes (« Page 2 sur 7 », avec le titre de la page) :
**Nom de la méthode**, **Les étapes**, **Les validations**, **Les documents attendus**, **Les réunions attendues**,
**Les niveaux**, **Les règles de la méthode**. « Retour » garde vos réponses. Une étape retirée à la page 2 emporte sa
validation, ses documents et ses réunions : l’écran le dit. **Préciser davantage** ouvre l’assistant par questions décrit
plus bas. **Créer et essayer ma méthode** crée le brouillon et ouvre directement **Essayer ma méthode** ; rien n’est publié.

## Créer ma méthode par questions

> Chantier E1-METHODE-GUIDEE : intégré sur la branche du chantier, essais automatiques sous Linux
> (`e-methode-questions`, `e-methode-assistant`, e2e `e-methode-assistant.spec.ts`) ; **jamais essayé par une personne** :
> la simplicité des questions et des mots est un jugement de lecture, pas une mesure. Pas encore vérifié sous Windows. Le
> bouton n’est offert qu’aux comptes qui ont le droit d’écrire un brouillon.

**Créer avec un assistant** (deuxième chemin du bandeau « Créer une méthode ») ouvre la fenêtre « Créer ma méthode », qui pose quelques questions, une page à la fois, puis crée un
**brouillon ordinaire**. Rien n’est publié. « Retour » ne perd aucune réponse ; « Annuler » demande une confirmation si
vous avez déjà répondu à quelque chose. Le fil d’étapes (« Étape 2 sur 7 ») dit où vous en êtes, et « Suivant » reste
grisé, avec la raison écrite dessous, tant que la page n’est pas complète.

1. **Le nom** : « Comment s’appelle votre méthode ? » et, si vous voulez, « À quoi sert-elle ? ». Le logiciel choisit tout
   seul le nom court de la méthode (il ne vous le demande jamais) et la version 1.0.0.
2. **Ce que vous suivez** : des actions, des décisions, des risques, des documents, des réunions, « autre chose » (jusqu’à
   trois noms). Les risques reprennent l’exemple du module Risques : ses valeurs sont **à relire** avant de vous en servir.
3. **Les statuts** : « Des statuts fixes » (l’un des cinq modèles, ou « Écrire mes statuts » : pas commencé, en cours,
   bloqué, terminé, abandonné, « dans l’ordre » ou « librement ») ou « Un tableau libre : je crée mes colonnes dans
   chaque projet ». Les autres choses que vous suivez reçoivent des statuts proposés, que **Changer** remplace.
4. **Les informations** : pour chaque sorte d’élément, description, responsable, échéance, début, priorité (cases) et
   **Ajouter une information** (texte, nombre, date, oui ou non, liste de choix, personne, lien ; « obligatoire », sauf pour
   un document, dont l’ajout ne demande aucune valeur). Une décision a toujours un décideur et une date de décision ; une
   réunion a toujours une date.
5. **Les documents** (si vous en suivez) : les sortes de documents, par exemple « Compte rendu » ou « Rapport ». Vos modèles
   s’importent ensuite dans « Modèles de documents ».
6. **Les vues** : liste, tableau (Kanban), calendrier, planning. Le calendrier et le planning sont grisés, avec la raison,
   tant qu’aucune date n’est choisie et toujours pour un tableau libre créé par l’assistant.
7. **Récapitulatif** : « Voici votre méthode » en phrases, puis **Créer le brouillon**.

Le brouillon s’ouvre dans l’éditeur habituel, qui devient le **mode expert** (un bandeau le dit) : tout ce que
l’assistant a préparé s’y modifie, onglet par onglet, et un brouillon retouché à la main s’enregistre et se relance comme
un autre. **Il n’y a pas de retour de l’éditeur vers les questions** : pour refaire l’assistant, archivez le brouillon et
recommencez.

**Un tableau libre créé par l’assistant** n’a ni statuts, ni échéance, ni début : une carte sans statuts ne peut pas être terminée, elle serait
« en retard » pour toujours si elle avait une échéance. Le tableau de bord ne compte donc ni cartes terminées ni cartes en
retard pour ce tableau, et le calendrier, le planning et le « modèle d’exemple » de tableau de suivi des documents ne lui
sont pas proposés. Vous pouvez ajouter une échéance en mode expert, en sachant l’effet sur les retards.

Le « Tableau libre » **fourni avec le logiciel** (version 1.2.0) est une autre méthode : il a un responsable, un début et une
échéance facultatifs, un Calendrier et un Planning. Ces dates ne changent ni l’avancement ni le tableau de bord (voir « Un
tableau avec dates et responsable » dans le guide des projets).

**Ce que l’assistant ne règle pas** (mode expert) : les liens entre éléments (le champ « référence à un élément »), les
étapes et jalons, les rôles de projet, les contrôles de cohérence, les formules, le budget et la charge, les éléments de
départ, le tableau de bord composé (sauf pour le tableau libre). Il ne pose aucune limite de cartes (réglage du projet).
La création écrit **une seule** opération (**créer le brouillon** avec sa définition), que le Journal garde comme pour un
brouillon fait à la main. Si deux postes créent en même temps une méthode du même nom avant de se synchroniser, le point garde
la création arrivée la première ; celle de l'autre poste est refusée, **mais ce poste garde son brouillon, sous une autre
identité que celle du point** : ses modifications suivantes peuvent remplacer le brouillon de l'équipe, et ses « Nouvelle
version » sont refusées par le point. Ne créez pas la même méthode sur deux postes (la correction côté service est demandée au
coordinateur).

## Méthodes prêtes à l’emploi

> Chantier STU, tranches stu-T3a et stu-T3b : intégrées (2026-10-24 et 2026-10-25). Essais automatiques sous Linux
> (`stu-bibliotheque`) ; jamais essayé par une personne ni sous Windows.

**Méthodes prêtes à l’emploi…** (rubrique « Méthodes prêtes à l’emploi : à ajouter si vous le souhaitez » de la galerie) présente des méthodes complètes, inspirées des approches les plus
utilisées : **Étapes contrôlées (inspirée de PRINCE2®)**, **Scrum : itérations courtes**, **Kanban : flux continu**,
**Cycle en V**, **Services et changements (inspirée d’ITIL®)**, **Agile itératif**, **Agile à échéance fixe**, **Équipes d’équipes agiles**, **Management de projet (inspirée du
PMBOK® Guide)** et **Hybride : jalons et itérations**. Chacune apporte actions, décisions, réunions (avec leurs propres types de réunion), documents, risques,
budget, charge, étapes et jalons, et quelques éléments de départ proposés à la création d’un projet (voir plus bas). Aucune n’est installée
d’office : un compte qui a le droit d’importer une méthode (par défaut l’administrateur) clique sur **Ajouter à l’espace** ; l’ajout est définitif (une version ajoutée peut être archivée, puis restaurée) et partagé avec les autres postes en équipe. Dans le tableau « Toutes les versions », son origine est **Prête à l’emploi**.

**Versions nouvelles « Registre des documents »** (D-264, D-265). Chacune de ces méthodes a des versions nouvelles (2.1.0 pour Étapes contrôlées, Management de projet, Scrum, Kanban, Cycle en V et Services et changements ; 1.1.0 pour Agile itératif, Agile à échéance fixe, Équipes d’équipes agiles et Hybride) : elles portent la vue « Registre des documents » à la place de la vue « Documents ». Des versions plus récentes encore (2.2.0 pour les six premières, 1.2.0 pour les quatre autres ; D-271) gardent cette vue et nomment les montants d’une dépense du budget « Montant commandé » et « Montant payé » (au lieu de « Montant engagé » et « Montant réalisé ») ; les clés des champs ne changent pas. Les versions les plus récentes (2.3.0 pour les six premières, 1.3.0 pour les quatre autres ; D-294) ajoutent un type d’élément **Réserve** (statuts Ouverte, Bloquante, Levée ; un champ de description) et le rôle « réserves » de « Recette et qualité » (Cycle en V 2.3.0 et Agile à échéance fixe 1.3.0 déclarent en plus le rôle « exigences », pour qu’une réunion puisse proposer une exigence) : après un « Validé avec réserves », la fenêtre **Suivre ces réserves ?** s’ouvre sans passer par le Studio (voir le [chapitre 5](05-phases-jalons.md)). Elles ne sont pas installées d’office non plus : l’administrateur les ajoute par **Méthodes prêtes à l’emploi…**. Les anciennes versions restent proposées, sans changement ; un projet existant garde sa version jusqu’à ce qu’une personne la change par la migration de version, qui conserve ses éléments et ses vues.

**Méthodes de référence dans la galerie** (SM-12). Six de ces méthodes ont d’office une carte dans « Fournies avec Project
OS », dans cet ordre : Étapes contrôlées (inspirée de PRINCE2®), Management de projet (inspirée du PMBOK® Guide), Scrum :
itérations courtes, Kanban : flux continu, Cycle en V, Services et changements (inspirée d’ITIL®). Aucune n’est imposée : la
« Méthode simple » reste proposée par défaut à chaque nouveau projet. **Limites** : la carte se **voit** d’office, mais la
méthode ne **sert** à un projet qu’après **Ajouter à l’espace** sur sa carte (même droit et même effet que dans la fenêtre :
ajout définitif, partagé avec les autres postes ; la phrase est écrite au-dessus des cartes) ; sans ce droit, la carte se lit
sans bouton ; « Nouveau projet » ne propose pas une méthode qui n’a pas été ajoutée ; quatre autres méthodes de référence
prévues n’existent pas encore et n’ont pas de carte ; ces six méthodes figurent aussi dans la fenêtre « Méthodes prêtes à
l’emploi ». « Agile itératif » et « Hybride : jalons et itérations » ne s’ajoutent que par cette fenêtre.

Toutes les valeurs sont des exemples : pour les adapter, **copiez** la méthode (une méthode prête à l’emploi ne reçoit
pas de nouvelle version dans l’espace, comme une méthode fournie). Les noms courts commençant par `pret.` sont réservées à ces
méthodes. ITIL®, PRINCE2® (PeopleCert) et PMBOK® (Project Management Institute) sont des marques de leurs titulaires ; ces méthodes n’en reprennent aucun
texte et ne sont ni affiliées ni approuvées.

## Éléments de départ

> Chantier STU, tranche stu-T7 : intégrée le 2026-10-25. Essais automatiques sous Linux (`stu-depart`) ;
> jamais essayé par une personne ni sous Windows.

Une méthode peut proposer des **éléments de départ** : documents à rédiger, premières actions, première réunion… À la création
d’un projet, une **étape 3 « Éléments de départ »** les liste, cochés sauf ceux que la méthode propose décochés : décochez ceux
dont vous n’avez pas besoin, renseignez la date d’une réunion ou une personne si on vous la demande, puis **Créer les
éléments cochés**. Le projet est déjà créé à cette étape : **Passer cette étape** ne crée rien de plus. Un élément qui ne peut
pas être créé (droit manquant, valeur refusée) est signalé avec sa raison, sans annuler le projet ni les autres éléments ;
**Réessayer les éléments en échec** le recrée. Une méthode sans éléments de départ garde un assistant en deux étapes.
Une réunion de départ absente du projet (étape quittée sur un échec, décochée, ou projet créé avant) reste proposée dans le projet, rubrique **Réunions**,
**Planifier une réunion**, champ **Réunion prévue par la méthode** : elle y est créée dans son étape prévue, et jamais une seconde
fois, même si une réponse s’est perdue (la réunion déjà créée est retrouvée).

Au Studio, onglet **Modules**, section **Éléments de départ** : **Type du nouvel élément de départ**, **Titre du nouvel élément
de départ** et **Ajouter l’élément de départ** ; pour chacun, l’étape, le type de réunion, des valeurs d’exemple et
**Proposé coché à la création d’un projet**. Un élément de départ ne nomme aucune personne et ne fixe aucune date. Leurs
problèmes empêchent la publication de la méthode ; une méthode importée qui en contient est ajoutée avec un avertissement. Un
élément ou une propriété venus d’une version plus récente du logiciel sont conservés tels quels et ignorés.

## Types d’éléments et champs

Onglet **Types d’éléments** : **Nouveau type d’élément**, puis, pour un type, **Libellé du nouveau champ**, **Type du
nouveau champ** (texte, nombre, date, liste, personne, référence…) et **Ajouter le champ**. Chaque champ a ses options
(obligatoire, valeur par défaut, bornes).

**Libellé au pluriel** : à l’ajout d’un type, le Studio propose le pluriel de son libellé (« Contribution » → « Contributions »,
« Bureau » → « Bureaux », « Ligne budgétaire » → « Lignes budgétaires », « Demande de changement » → « Demandes de changement » ; un
sigle comme « PV » ne change pas). Ce n’est qu’une proposition : corrigez-la dans **Libellé au pluriel** si elle ne convient pas. Elle
ne suit pas un renommage du libellé fait ensuite, et un type existant n’est jamais modifié. Le pluriel sert aux vues, aux étapes, aux
jalons et à la création d’un projet. Un préfixe invariable reste tel quel (« Avant-projet » → « Avant-projets »).

![Champ ajouté](images/studio-02-champ.webp)

**Champ calculé (formule)** : un éditeur guidé compose la formule (opérations, champs), signale les incohérences (par
exemple multiplier un texte) et montre un **aperçu** avec des valeurs d’exemple.

![Formule et aperçu](images/studio-09-formule.webp)

**Onglet « Analyses »** : dans le même onglet, la case **« Onglet « Analyses » dans les projets de cette méthode »** donne aux projets de
la méthode la rubrique « Analyses » (SWOT, Ishikawa, Pareto, matrice de décision ; voir le chapitre 6, « Analyses du projet »). Elle est utile
pour une méthode complète et peut alourdir une méthode simple. La **copie** d’une méthode prête à l’emploi garde l’onglet : la case y
arrive cochée ; décochez-la si les projets de la copie n’en ont pas besoin. La copie d’une autre méthode reprend la case telle quelle.

### Formulaires en sections

**Organiser en sections** regroupe les champs d’un type en sections (repliables). Les champs non placés vont dans
« Autres informations ». L’aperçu du formulaire est affiché. Dans le projet, une section repliée s’ouvre d’elle-même
si un de ses champs est en erreur.

![Sections du formulaire](images/studio2-01-sections.webp)

La **fiche projet** s’organise de la même façon (onglet **Champs du projet**, « Mise en page de la fiche projet »).

![Sections de la fiche projet](images/ec10-01-studio.webp)

## Frise des étapes

Un brouillon de méthode s’ouvre sur sa **frise des étapes** : la suite des étapes d’un projet, de gauche à droite (de haut en bas
dans une fenêtre étroite). Cliquez une étape, ou placez-vous dessus et appuyez sur **Entrée** : son panneau s’affiche dessous
(documents à fournir, points de validation, réunions de départ, activités) et le curseur se place sur son titre. **Échap** vous
ramène à l’étape de la frise.

- **Ajouter une étape** : une étape neuve est ajoutée à la fin ; son nom est sélectionné, tapez le vôtre.
- **Renommer** : champ « Nom de l’étape » du panneau.
- **Déplacer** : boutons « Déplacer l’étape plus tôt » et « Déplacer l’étape plus tard », ou **Alt + flèches** sur l’étape, ou
  glisser-déposer. Le logiciel annonce « Étape déplacée en position 3 sur 4 ».
- **Dupliquer l’étape** : la copie suit l’étape d’origine, avec son contenu et sa propre clé interne.
- **Retirer l’étape…** : une confirmation liste ce qui cite l’étape (point de validation, éléments attendus, éléments de départ) et
  rappelle que les projets qui suivent une version publiée ne changent pas. Juste après, **Annuler le retrait** remet l’étape à sa
  place.

Une étape neuve ou dupliquée (ajoutée par la frise ou par l’onglet « Étapes ») ne reprend **jamais** la clé interne d’une étape d’une
version antérieure de la méthode ni de la méthode dont elle est la copie, ni celle d’une étape retirée pendant votre session, ni une
clé que le brouillon cite encore : un projet qui suit une ancienne version garde ainsi le sens de ses étapes. Si la clé d’une étape
retirée a été reprise entre-temps, **Annuler le retrait** la remet quand même, sous une clé neuve, et le dit (ce qui la citait avant
ne lui est plus rattaché). Le nom court de la méthode ne se montre que dans les réglages détaillés ; les problèmes de la méthode, eux, sont toujours listés en français en haut de l’éditeur, sans chemin technique (certains messages du noyau citent encore une clé interne ; voir « Vérifier et publier »). « Rétablir l’étape … de la version 1.0.0 » n’existe pas encore.

Sans le droit d’écrire un brouillon, la frise et le panneau se lisent seulement : aucun bouton d’édition. Les neuf onglets d’avant
(Général, Champs du projet, Types d’éléments, Statuts, Vues, Tableau de bord, Étapes, Modules, Simulation) sont rangés sous
**Plus d’options**, puis **Réglages détaillés**, avec les mêmes noms et le même contenu. L’onglet « Étapes » y règle toujours
les prérequis des jalons ; le bouton « Ouvrir les réglages de l’étape » y mène directement. Un seul mot par chose : une **étape**
est une grande étape de la méthode (la frise, l’onglet « Étapes », le jalon) ; un **statut** est l’état d’une carte ou d’un élément
(l’onglet « Statuts » en règle la liste). Déplacer une carte dans un tableau ne change jamais son statut ni l’étape du projet.
Aucune capture nouvelle n’accompagne cette section ; les captures plus anciennes montrent encore l’ancien mot « Étapes »
(`CAPTURES_A_RELIRE.md`).

## États et transitions (statuts)

Onglet **Statuts** : ajoutez des statuts (avec leur catégorie : à faire, en cours, terminé…), réordonnez-les, ajoutez
des transitions (**Depuis**, **Vers**) et, si besoin, des **conditions** (par exemple « Responsable est renseigné »).
Une transition peut exiger un commentaire ou autoriser une exception justifiée, et peut être **limitée à certains types**
quand plusieurs types partagent les mêmes statuts.

![Transition conditionnée](images/studio-03-transition.webp)

De nouveaux statuts peuvent partir d’un **modèle de départ** (par exemple « Rédaction et relecture ») : il est **copié**
dans la méthode puis librement modifiable. Ces modèles sont des propositions, pas des règles validées.

![Modèle de statuts copié](images/ec37-01-modele-copie.webp)

### Conditions sur les éléments liés

Sous les conditions d’une transition, le bloc **Éléments liés** pose une règle sur *d’autres* éléments reliés à celui qui change
de statut. Exemple : pas de clôture d’une réunion tant qu’il reste une réserve bloquante ouverte. **Ajouter une condition
sur les éléments liés** puis :

- **Type d’élément lié** (réserve, action…, selon les types de votre méthode) ;
- **Relié par** : un lien (genre de lien à indiquer) ou un champ « référence » de l’élément lié ;
- **Règle** : « aucun élément ne doit être dans ces statuts », « au moins un nombre d’éléments » (**Nombre minimum**) ou « chaque
  élément a un champ renseigné » (**Champ à renseigner**) ;
- **Statuts des éléments liés** (aucun coché : tous) ;
- **Message d’explication** (« {n} » est remplacé par le nombre d’éléments concernés).

Quand la condition n’est pas remplie, la transition est refusée avec ce message ; si elle permet une exception justifiée, **Exception justifiée…**
reste possible avec une justification. Les types, statuts et genres de lien sont ceux de **votre** méthode : le noyau n’en
impose aucun.

## Contrôles et exceptions justifiées

Un **contrôle** empêche une saisie incohérente (par exemple « L’échéance ne peut pas précéder la date de début. ») ou
affiche une alerte au tableau de bord. Quand la méthode l’autorise, une transition bloquée peut être franchie par
**Exception justifiée…**, avec un motif obligatoire, inscrit à l’historique.

![Exception justifiée tracée (la capture montre l’ancien mot « dérogation »)](images/10-derogation.webp)

## Points de validation

Dans le panneau d’une étape, la liste **Points de validation** règle ce qu’il faut décider avant de passer à l’étape suivante,
en plus du jalon de sortie. **Ajouter un point de validation** crée un point ; chaque point a un libellé, une description facultative,
des prérequis et l’un de **deux niveaux**, écrits en toutes lettres :

- **Pour information** : le point n’arrête rien. Il n’a pas d’exception justifiée (le réglage n’est même pas proposé).
- **Obligatoire** : l’étape ne se passe pas tant que le point n’est pas décidé. Le réglage **Exception justifiée permise** se
  fait **point par point** : il n’est montré que pour un point obligatoire.

Un point neuf est « Obligatoire ». **Monter**, **Descendre** et **Retirer** changent l’ordre ou enlèvent le point (le retrait
détache aussi ce qui le citait). Passer un point à « Pour information » est refusé, par une phrase qui nomme le document, tant
qu’un document obligatoire le demande ; la vérification avant publication refuse aussi cette combinaison. Tout se fait au clavier.

Pour chaque document attendu, la liste **Preuve exigée au jalon** choisit ce que le passage vérifie : **Déclaration simple** (par
défaut : un statut « fait » suffit, comme avant), **Pièce obligatoire**, **Version identifiée** ou **Visas nominatifs** ; pour les visas,
cochez les **rôles du projet** qui doivent viser et la **version visée** (la version courante ou la version validée). Une pièce ne se
dépose que sur une sorte de document ; des visas sans rôle, ou un rôle absent de la méthode, bloquent la publication. Le réglage ne
vaut que pour la version que vous publiez (mandat D-288, lot 2).

Sous les rôles et la version visée, la case **Un visa « Favorable avec réserves » ne suffit pas** demande un visa favorable sans
réserve : non cochée (par défaut, comme avant), un visa avec réserves fait preuve ; cochée, il ne la fait pas, et le chef de projet
voit le manque et l’endroit où agir. Un visa « Défavorable » ne fait jamais preuve. La case n’existe qu’au niveau **Visas nominatifs** ;
une méthode qui porterait ce réglage à un autre niveau est refusée à la vérification. Les méthodes fournies ne le portent pas
(mandat D-288, tranche j2b ; décision D-291, Q14). Un poste équipé d’une version plus ancienne de Project OS refuse une version de
méthode qui porte ce réglage.

Dès qu’un jalon a un rôle décideur (sortie d’étape dans l’onglet **Étapes** des réglages, point de validation ou clôture sous
**Décideurs attendus**), l’**Approbation** se choisit : **Rôle indicatif** (par défaut, comme avant) ou **Approbation réservée au rôle**,
avec les cases **Délégataires prévus** ; une approbation réservée sans décideur, ou un délégataire inconnu, en double ou égal au
décideur, bloque la publication, et retirer le décideur retire aussi ce réglage (mandat D-288, tranche J3).
Les délégataires prévus d’un jalon réservé valent aussi pour le visa exigé du rôle décideur sur un document contrôlé à ce jalon :
pendant une absence déclarée du titulaire, le visa du délégataire nommé dans l’absence compte à sa place (chapitre 5, « Visa par
délégation au jalon »). Un jalon indicatif, ou un rôle de visa qui ne décide pas ce jalon, n’a aucun délégataire de visa.
Un jalon réservé sans aucun délégataire prévu est signalé « à vérifier » par l’essai de la méthode (« si le titulaire est absent,
personne ne pourra décider ») ; ce signalement ne bloque jamais la publication (mandat D-288, tranche jalons-suites).

La **couleur de l’étape** se choisit dans une liste de huit couleurs nommées (Bleu, Vert, Orange, Rouge, Violet, Gris, Turquoise,
Rose) ou « Aucune » ; le nom est toujours écrit à côté de l’échantillon, jamais l’échantillon seul. Une couleur que la liste ne
connaît pas s’affiche « Couleur personnalisée ».

Poser un point ou une couleur n’oblige à rien : une méthode qui n’en a aucun garde sa forme d’avant, et les projets existants ne
changent pas. La décision des points, côté projet, est décrite au chapitre 5 (Étapes et jalons).

## Règles de la méthode : comparer un nombre ou une date

> Mandat D-288, tranche studio-suites : livrée sur sa branche, pas encore intégrée. Vérifiée sous Linux (essais automatiques
> `mandat-studio-suites`, e2e `mandat-s05-methode-adaptable`), sur des données fictives ; non qualifiée sous Windows, jamais essayée
> par une personne.

Les règles de la méthode « Si… alors… » sont décrites au chapitre 5 (« Règles de la méthode »). Dans la ligne **Si**, la liste
**Comparaison** dépend du type de la question choisie :

- une question **nombre** : « est », « est inférieur à », « est inférieur ou égal à », « est supérieur à », « est supérieur ou égal à » ;
  la valeur se saisit à la française (« 40 000 », « 12,5 ») et s’enregistre comme un nombre ; la ligne **En clair** l’écrit « 40 000 » ;
- une question **date** : « est », « est avant le », « est au plus tard le », « est après le », « est au plus tôt le », avec un champ
  date ; la ligne **En clair** écrit la date JJ/MM/AAAA ;
- une question **à liste** : « est » et « au moins » ; toute autre question : « est ».

**Sans réponse** à la question, une comparaison (« inférieur », « supérieur », « avant », « après »…) est **fausse** : la règle ne
s’applique pas tant que la réponse manque. L’écran le redit sous la règle. Si le type de la question change après coup (un nombre
devenu un texte), la comparaison reste affichée et une phrase sous la règle dit qu’elle ne s’applique pas ; rien ne bloque.
Exemple : « Si « Montant estimé » est inférieur à « 40 000 », alors « Délibération budgétaire » est retiré » : à 20 000 la délibération
est retirée ; à 40 000, à 60 000 ou sans réponse, elle reste demandée.

## Vues et tableau de bord

Onglet **Vues** : ajoutez des vues (liste, Kanban, planning, calendrier), choisissez les types et les colonnes. Quand une
vue Kanban n’affiche que des types sans statuts, une remarque rappelle que c’est un **tableau libre** : la méthode ne fixe
pas de statuts pour ces cartes. Dans tous les projets, les colonnes du tableau sont à la personne qui l’utilise, et déplacer une
carte ne change jamais son statut ni ne la termine.
Onglet **Tableau de bord** : **Composer le tableau de bord** (encarts à ajouter, retirer, ordonner ; liste d’une vue
filtrée par état).

![Tableau de bord composé](images/ec13-01-studio.webp)

## Modules

Onglet **Modules** : Risques, Budget et charge, Réunions. Chaque module est « Non configuré » par défaut. **Partir de
l’exemple recommandé** remplit des valeurs marquées « Valeurs d’exemple non validées » : ce sont des exemples, à
adapter. Les seuils incohérents sont refusés.

![Module Risques](images/studio2-03-risques.webp)

### Sections de compte rendu qui listent des éléments

Dans le bloc **Réunions**, chaque type de réunion a ses **Sections du compte rendu**. Pour une section, la **Nature**
« Liste d’éléments d’un type » fait lister dans le compte rendu les éléments d’un type de votre méthode. Réglez :

- **Type d’élément listé** ;
- **Statuts retenus** (aucun coché : tous les statuts) ;
- **Champs affichés dans la ligne du compte rendu** : ceux que vous cochez sont ajoutés à la ligne de chaque élément, avec leur libellé ;
- **Genre de lien** (facultatif) : vide, la section reprend les éléments de l’ordre du jour de la réunion ; sinon, ceux reliés par ce genre de lien.

Changer le type remet à zéro les statuts et champs choisis. Une section de cette nature sans type est refusée.
Les éléments saisis en séance (chapitre [Réunions](09-reunions-enregistrements.md)) rejoignent l’ordre du jour et donc ces listes.

## Simuler

Onglet **Simulation** : l’application signale les statuts inaccessibles, les impasses, les conditions impossibles. Le
simulateur interactif montre, pour un exemple, quelles transitions sont autorisées ou bloquées et pourquoi.
Les constatations de gravité « Information » (par exemple « Tableau libre ») n’empêchent jamais la publication.

![Simulation](images/studio-04-simulation.webp)

### Essayer ma méthode

> Chantier E1-METHODE-GUIDEE : intégré, essais automatiques sous Linux (`e-methode-essai`, `e-methode-essai-parite`, e2e
> `e-methode-essai.spec.ts`) ; jamais essayé par une personne ni sous Windows.

**Essayer ma méthode** (en haut de l’éditeur d’un brouillon) ouvre un **projet d’essai** : il n’existe qu’à l’écran, rien
n’est enregistré, aucun projet n’est créé, et fermer la fenêtre fait tout disparaître. Il travaille sur la définition
affichée, enregistrée ou non, et ne demande que le droit de lecture. Vous y ajoutez des cartes, vous les faites passer d’un
statut à l’autre, vous voyez les passages refusés avec **la raison que donne le logiciel lui-même** (commentaire obligatoire,
exception justifiée, condition non remplie), les compteurs (terminées, abandonnées, ouvertes, en retard, bloquées, cartes par
colonne) et, pour un tableau libre, vous créez des colonnes et vous y placez les cartes (seul le nombre de cartes par colonne
est compté).

L’essai joue **les mêmes règles que le logiciel pour les passages, les champs, les contrôles du type et les colonnes
libres** : un essai automatique rejoue le même scénario dans l’essai et dans le vrai moteur, sur quatre méthodes. **Il ne montre
pas** : les étapes et jalons, les modules, les liens entre éléments et les conditions sur les éléments liés (l’écran dit « n’est pas essayée ici »), les droits, les rappels, les actions automatiques à la clôture, les vues Planning et Calendrier ; son tableau est
simplifié (pas de glisser, pas d’ordre manuel ; il range les cartes par statut pour montrer les passages, alors que dans un vrai
projet les colonnes sont libres et ne changent jamais le statut). Les raisons de refus d’un passage
sont celles du moteur partagé, dans les mêmes mots que les autres textes de « Méthodes » (« élément », « statuts »). L’onglet
**Simulation** reste utile pour les alertes de la méthode ; chacun renvoie à l’autre.

Dans l’onglet **Scénarios**, chaque point de validation dit aussi le **rôle qui décide** (« non précisé par la méthode » s’il
n’y en a pas), et la section **Indicateurs de ce projet** dit, pour chaque indicateur du portefeuille, s’il sera calculable ou
« non applicable » avec la raison (le projet est alors exclu des totaux, jamais compté comme zéro) ; pour chaque encart du tableau
de bord, s’il sera calculable ou s’il restera affiché vide ou à 0, car le tableau de bord du projet montre toujours ses encarts.
Ils dépendent de la méthode et non des réponses (mandat D-288, tranche l3-2 : essais automatiques sous Linux, jamais essayé par
une personne ni sous Windows).

## Publier et versionner

**Enregistrer le brouillon**, puis **Publier…** : la fenêtre de publication dit en clair que la publication est
**irréversible** : une fois publiée, la version ne peut plus être modifiée ; pour la faire évoluer, vous créez une nouvelle
version, et vos projets actuels ne changent pas. Un champ **Note de version (facultatif)** permet de dire ce qui change : elle
est montrée sur la page de la version, avec le nom de la personne qui a publié et la date, et ne peut plus être modifiée. Elle affiche aussi la simulation et l’**impact sur les modèles de documents** (une correspondance cassée
demande une confirmation explicite). Si vous n’avez pas encore essayé la méthode **telle qu’elle est maintenant**, un rappel le
dit avec **Essayer d’abord** (il ferme cette fenêtre et ouvre l’essai) : il revient dès que vous modifiez la méthode après
l’essai, et il ne bloque jamais la publication. Publier est réservé aux administrateurs : un compte qui n’a pas ce droit
ne voit pas **Publier…** (le bouton est absent, pas grisé), sauf dans **Essayer ma méthode** : le bouton y reste affiché à un compte sans ce droit (Demande D-3, hors du lot SM-10, du ressort de SM-23) ; la fenêtre qu’il ouvre n’a alors aucun bouton de publication et rien n’est publié.

### Vérifier et publier

> Chantier SM-10 : essais automatiques sous Linux (`sm10-*`, `sm10-problemes-publication`) ; jamais regardé par une personne
> ni essayé sous Windows. Les contrôles des documents, des points de validation et des réunions (lot SM-24) sont dans la
> même liste ; chaque ligne mène à l’élément concerné (lot SM-29).

En haut de l’éditeur, la zone **Validation de la méthode** donne une seule liste, avec un seul comptage : « **6 problèmes
détectés : 1 bloquant, 5 à vérifier** » (« 1 problème détecté » au singulier). Chaque ligne commence par ⛔ **Bloquant** ou
⚠ **À vérifier** (l’icône n’est pas lue par un lecteur d’écran : le mot dit la même chose), puis la phrase, puis un bouton qui
mène à l’élément : **Aller à l’étape**, **Aller au document**, **Aller à l’élément**. Un clic met cet élément au point
(clavier : Tab jusqu’au bouton, Entrée). Quand il y a des problèmes, le bouton **Vérifier la méthode (6 problèmes)** de l’en-tête de l’éditeur mène à cette liste et lui donne le focus. L’onglet **Simulation** emploie les mêmes mots (**Bloquant**, **À vérifier**, **Information**). Aucun chemin technique n’est affiché, et les messages de validation sont en
français (ceux de l’enregistrement refusé aussi). Limite : certains messages du noyau citent encore une clé interne, par
exemple « Colonne inconnue : responsable. » ou « Le contrôle « r1 » utilise un champ inconnu : charge_test. » ; ils attendent
une Demande au propriétaire de la validation. Dans la zone de validation de l’éditeur, la phrase « Validation : aucune erreur bloquante. » n’apparaît que sans aucun
problème (la fenêtre de publication, elle, la montre dès qu’aucun problème n’est bloquant, au-dessus des points à vérifier) ; avec des points à vérifier, seule la phrase de comptage (« 1 problème détecté : 0 bloquant, 1 à vérifier ») est
affichée. Quand deux problèmes ont le même texte, une précision les distingue : « (étape 2) », « (type 2, champ 1) », sinon
« (1 sur 2) » ; la même précision se lit dans l’onglet Simulation, l’onglet Modules et la fenêtre de publication.

- **Bloquant** : la méthode ne peut pas être publiée (erreur de structure, configuration d’un module invalide, condition de
  jalon qui ne peut jamais être remplie, contrôle bloquant jamais satisfait).
- **À vérifier** : un point probable de défaut (alerte de simulation) ; il n’empêche pas de publier.

Dans la fenêtre de publication, le bouton dit ce qui reste à vérifier : **Publier définitivement la version 1.0.0** quand il
n’y a rien, **Publier définitivement la version 1.0.0 malgré 5 points à vérifier** (ou « malgré 1 point à vérifier ») sinon.
Il remplace l’ancienne case « J’ai pris connaissance… » : cliquer le bouton vaut confirmation. S’il y a un bloquant, le
bouton est désactivé et la phrase **Corrigez le problème bloquant avant de publier.** apparaît, suivie de la liste des
bloquants : chaque ligne a son propre **Voir le problème** ; la fenêtre se ferme et l’élément de cette ligne est mis au point. Un brouillon qui a une erreur de structure (un nom vide, par exemple) ne
s’enregistre pas : corrigez-le d’abord.

**Retour aux méthodes** (anciennement « Retour au catalogue ») quitte l’éditeur ; avec des modifications non enregistrées,
une confirmation demande si l’on quitte sans enregistrer. **Fermer la fenêtre** de l’application avec un brouillon modifié
ouvre un dialogue à trois choix : **Enregistrer** (la fenêtre se ferme seulement si l’enregistrement réussit ; sinon le dialogue se ferme, la fenêtre reste ouverte et l’erreur s’affiche dans l’éditeur), **Quitter sans enregistrer** (le brouillon
enregistré reste tel qu’il était) ou **Annuler** (on reste) ; pendant l’enregistrement, les trois boutons sont grisés et Échap, la croix ou un clic à côté ne ferment pas le dialogue. Après **Annuler** ou Échap, le focus revient au champ que vous aviez quitté. Rien n’est jamais enregistré automatiquement. Sans modification,
la fenêtre se ferme directement. Les autres formulaires gardés (les fiches, l’assistant « Nouveau projet »…) posent la même question à la fermeture de la fenêtre, dans un autre dialogue, « Quitter sans enregistrer ? », avec
d’autres boutons : **Continuer la saisie**, **Abandonner les modifications** et, si chaque saisie sait s’enregistrer, **Enregistrer et fermer**. Les libellés
diffèrent donc de ceux du Studio (Enregistrer, Quitter sans enregistrer, Annuler). Limite : ce parcours n’a pas été essayé sous Windows.

**Archiver un brouillon** : un seul geste, un seul libellé : **Archiver** dans le tableau « Toutes les versions » (sous « Plus d’options » ; après une confirmation : « Archiver le
brouillon « … » v1.0.0 ? Il quitte la liste des méthodes ; rien n’est effacé : vous pourrez le restaurer depuis « Brouillons
archivés ». Les versions publiées ne sont pas touchées. »), **Archiver ce brouillon…** dans l’éditeur (une fenêtre avec un
**Motif (facultatif)**) et dans l’essai (confirmation simple, sans motif). Le geste n’est offert qu’aux comptes qui ont le droit
d’écrire un brouillon ; une version publiée ne s’archive pas ainsi (voir plus bas).

Si le brouillon a été enregistré ailleurs depuis que vous l’avez ouvert, **Enregistrer le brouillon** et **Publier…**
n’écrasent ni ne publient rien : la fenêtre **Brouillon modifié ailleurs** propose **Garder la mienne** (vos
modifications remplacent l’autre version), **Prendre l’autre version** (vos modifications non enregistrées sont
abandonnées), **Copier la mienne dans un nouveau brouillon** (vos modifications vont dans la version suivante de la
méthode ; le brouillon ouvert reprend l’autre version) ou **Décider plus tard** (vos modifications restent à l’écran ; le
choix revient au prochain enregistrement). C’est une protection : sur un même poste, aucun parcours ne modifie
aujourd’hui un brouillon pendant qu’il est ouvert.

**Limite entre deux PC** : si deux PC modifient le même brouillon puis se synchronisent, aucun choix n’est encore
proposé et chacun peut garder une version différente du brouillon. Ne modifiez pas le même brouillon sur deux PC ; en
cas de doute, faites-le publier depuis un seul PC.

![Impact avant publication](images/studio2-04-impact.webp)

Après publication, les projets existants **restent sur leur version**. Une nouvelle version n’affecte que les
nouveaux projets, ou ceux que vous migrez.

![Versions et projets](images/studio-07-versions.webp)

### Versions : archiver et restaurer

> Chantier SM-11 : essais automatiques sous Linux (`sm11-*`) ; jamais regardé par une personne ni essayé sous Windows.

- **Archiver une version** : sur la page d’une version publiée, **Archiver la version 1.0.0…** (réservé aux administrateurs ;
  absent sans ce droit) demande un **motif** obligatoire. La version n’est plus proposée pour les nouveaux projets ni comme
  cible d’un changement de version ; son contenu ne change pas, et les projets qui l’utilisent continuent. La page montre
  « Archivée le … par … : motif ». **Restaurer** la rend de nouveau proposée.
- **Version actuelle · Brouillon** : la page d’une version rappelle la dernière version publiée et le brouillon en cours.
- **Liste « Versions »** (SM-12) : quand la méthode a plusieurs versions, la page les liste — les brouillons d’abord
  (« 2.2.0 · Brouillon », **Ouvrir le brouillon**), puis les versions de la plus récente à la plus ancienne (« 2.1.0 · Publiée »,
  « 1.0.0 · Archivée le … par … : motif ») — avec **Ouvrir** pour les autres versions et **Restaurer** pour une autre version
  archivée. C’est par elle qu’on rejoint le brouillon d’une méthode déjà publiée.
- **Brouillons archivés** : un brouillon archivé n’est jamais effacé. La section repliée **Brouillons archivés (n)**, dans la
  galerie et sur la page d’une méthode, annonce où il sera rendu : « Il sera restauré en version 2.3.0. » Si cette version
  existe déjà, ou si une version plus récente a été publiée, il prend la mineure suivante : « Il sera restauré en version 2.4.0 :
  la version 2.3.0 existe déjà. » La place d’un brouillon archivé est libérée : on peut recréer ou importer la même version.
- **Une méthode dont le brouillon est archivé** garde son nom court réservé : créer une nouvelle méthode du même nom donne un
  nom court libre (par exemple `…_2`), sans erreur ; un nom court **saisi à la main** qui est celui d’un brouillon archivé est
  refusé (« Ce nom court est déjà pris par un brouillon archivé : restaurez-le depuis « Brouillons archivés », ou choisissez un
  autre nom court ») : changez aussi le nom court, il ne suit plus le nom une fois saisi. La réserve ne vaut que sur le poste qui
  connaît l'archive : si un autre poste crée au même moment une méthode sous ce nom court, sa création est acceptée au point ;
  la restauration du brouillon archivé est alors **refusée** (« appartient à une autre méthode ») et l'archive reste conservée,
  non restaurable, jusqu'à la gestion des collisions par identité (SM-18). Le poste qui crée en même temps ne reçoit pas
  l'archivage de l'autre.
- **Journal** : **Archivage** et **Restauration** (versions et brouillons) et **Brouillon archivé** sont inscrits ; les anciennes
  lignes « Dépréciation », « Remise en service » et « Brouillon supprimé » ne changent pas.
- **Droits : un rôle qui accordait « Supprimer un brouillon de méthode » par capacité** (sans l'accorder par nature « écriture »)
  ne donne plus l'archivage ni la restauration à l'écran : ajoutez-lui « Archiver un brouillon de méthode » et « Restaurer un
  brouillon de méthode archivé » dans la grille des droits. Rien ne le fait automatiquement.
- **Mise à jour à sens unique** : la première ouverture d’un espace avec cette version ajoute la table des brouillons archivés.
  Une sauvegarde automatique est faite avant. Un espace mis à jour ne se rouvre plus avec la version précédente (seul retour : la
  copie faite avant, au prix du travail fait depuis), et un fichier du projet fabriqué par un poste à jour est refusé par un
  poste plus ancien (« version plus récente de Project OS que la vôtre »).
- **Équipe aux versions mêlées (règle R-ANCIEN)** : mettez à jour **le point d’abord, puis tous les postes**, avant de créer ou
  copier une méthode. Un point plus ancien refuse durablement **toute création de méthode** faite par un poste à jour (vide,
  copie, assistant, ou nouvelle version d'une méthode créée depuis la mise à jour : l'opération porte l'identité de la méthode),
  les modifications qui suivent, les archivages, les restaurations et les publications avec note ou empreinte. Un poste plus
  ancien ne reçoit ni ces méthodes, ni leurs publications, ni les projets créés avec elles (« Ce poste doit être mis à jour pour
  créer ce projet »), ni les archivages ; il peut modifier un brouillon archivé ailleurs (ses modifications sont alors refusées).
  Le fichier du projet est refusé **dans les deux sens** entre un poste à jour et un poste « avant Studio ». Un poste qui
  modifie un brouillon que l'équipe a archivé garde ce brouillon (ses modifications sont refusées au point, l'archivage reçu
  n'est pas appliqué chez lui) ; si l'équipe le restaure puis le publie, la publication n'est pas appliquée chez lui plutôt que
  de figer un autre contenu. Un archivage fait pendant
  qu’un autre poste modifie le même brouillon est refusé au point : le poste qui a archivé garde son archive, l’équipe garde le
  brouillon modifié. Limite : cette règle est déduite de la lecture du code, non essayée sur un point réellement plus ancien.

![Version archivée (image de l’ancien écran « dépréciée », à refaire)](images/studio-04-depreciation.webp)

## Partager une méthode ou des éléments

- **Méthode entière** : **Exporter la version…** (sous « Plus ▾ » d’une carte) ou **Exporter…** (page d’une version) produit un
  fichier (`.json`) ; **Importer un fichier** (bandeau « Créer une méthode ») dans un autre espace ouvre la fenêtre « Importer
  un pack de méthode », qui montre un aperçu. Le bouton est offert à un compte qui peut lire un fichier de méthode et
  l’importer, en partage (droit « Importer une définition de méthode ») ou sur ce poste seulement (la fenêtre le dit alors). Une méthode déjà présente n’est jamais remplacée en silence.
- **Le fichier porte le nom de la personne qui exporte**, avec la date et le nom du logiciel ; **Exporter sans mon nom** le laisse
  vide. Un nom écrit dans la méthode elle-même (description, textes) y reste.
- **Avant d’importer, l’aperçu dit « Ce qui change »** par rapport à la version précédente de la même méthode, et rien n’est écrit
  tant que vous n’avez pas validé. Un fichier d’une méthode au format 2 garde aussi son origine (la note de version, « À quels
  projets », la filiation) : s’il vient de la même méthode que celle de l’espace, il s’ajoute comme **nouvelle version** ; s’il vient
  d’une autre méthode qui porte le même nom court, la fenêtre demande un autre nom court. Un modèle de document que la méthode attend et qui
  n’est pas dans l’espace est signalé « à vérifier » ; un modèle qui n’a pas le contenu attendu bloque l’import.
- **Fichier refusé** : « Le fichier est abîmé ou a été modifié : il n’est pas importé. Rien n’a été modifié. » ; ou, pour un fichier
  d’une version plus récente de Project OS : « Cette méthode a été créée par une version plus récente de Project OS : mettez Project
  OS à jour pour l’importer. Rien n’a été modifié. » Une ligne est ajoutée au journal technique du poste (jamais le nom ni le chemin
  du fichier).

![Aperçu de l’import d’un pack](images/studio-08-apercu-import.webp)

- **Packs d’éléments** (bouton **Packs d’éléments** en haut de la page **Méthodes**) : partagez seulement des statuts ou des formulaires. **Créer un
  pack…** depuis une méthode, **Exporter…**, puis **Importer un pack…** ailleurs ; au Studio, « Insérer un formulaire
  (ou des statuts) depuis un pack d’éléments » montre ce que fera l’insertion avant de l’appliquer.

![Insertion d’un formulaire depuis un pack](images/packs-03-insertion-formulaire.webp)

## Migrer un projet vers une nouvelle version

Dans le projet, rubrique **Fiche projet**, **Examiner la migration vers …** présente l’impact : nouveaux champs, statuts à
faire correspondre, valeurs perdues à confirmer, usages retirés (les éléments sont conservés), modèles de documents
à revoir.

![Impact d’une migration](images/11-migration-impact.webp)

**Migrer vers la version …** applique la migration, avec un instantané. **Annuler la migration** revient en arrière
tant que le projet n’a pas été modifié depuis.

### Passer à une copie de sa méthode

> Chantier STU, tranche stu-T4 : intégrée le 2026-10-25 ; reprise du tableau de bord (stu-T4-c) sur la branche du chantier. Essais automatiques sous Linux
> (`stu-migration-copie`) ; jamais essayé par une personne ni sous Windows.

Un projet peut passer à une **copie** de sa méthode faite dans l’espace (par exemple une copie de la Méthode simple
retouchée pour votre organisation). Dans **Fiche projet**, la section **Changer pour une copie de cette méthode** liste
les copies qui en descendent, même par copies successives ; **Examiner le passage à « … »** montre le même impact
qu’une migration, puis **Passer à « … »** l’applique. Les éléments, leurs valeurs et leur historique sont gardés ;
l’historique des migrations nomme les deux méthodes. **Annuler la migration** rend la méthode, la version et l’étape
d’origine tant que rien n’a changé. Si vous aviez personnalisé le tableau de bord de la méthode d’origine et
qu’aucun projet n’utilise encore la copie, votre disposition est reprise pour la copie (l’examen l’annonce ; vos projets de
la méthode d’origine gardent la leur) et un bandeau invite à la revoir ; une annulation du passage ne la retire pas
(**Revenir à la méthode** dans le tableau de bord le fait). Sur un poste en mode « poste », la disposition reprise reste sur ce
poste. Un projet ne passe jamais à une méthode sans lien avec la sienne, ni de la copie
vers la méthode d’origine autrement que par cette annulation. Limites : les modèles de documents de l’ancienne méthode
ne servent plus au projet (l’écran le dit) ; une copie importée d’un autre espace n’est pas proposée ; en équipe, le
point de synchronisation doit être mis à jour avant les postes ; seule la disposition du tableau de bord de la personne
qui fait le passage est reprise (les autres comptes retrouvent celui de la méthode sur ce projet) ; le droit « voir tout le
projet » n’est pas encore exigé pour changer de méthode (demande STU-19, confiée à PIL).

### Estimation à trois points et type Jalon

> Chantier BAO-26, étape 1 (estimation à trois points) : intégrée et vérifiée sur le produit assemblé (Linux, vérification complète du 2026-11-20) ; Windows non vérifié.
> Essais automatiques sous Linux (`bao26-trois-points`) ; jamais essayée par une personne.

Dans un brouillon de méthode, onglet **Types d’éléments**, l’encart **Estimation à trois points** ajoute à un type de
votre choix :

- trois champs nombre à saisir : **Optimiste**, **Probable** et **Pessimiste** ;
- deux champs calculés : **Charge estimée** = (optimiste + 4 × probable + pessimiste) ÷ 6, arrondie à l’unité, et
  **Écart type** = (pessimiste − optimiste) ÷ 6, à un chiffre après la virgule ;
- deux contrôles bloquants : optimiste ≤ probable, et probable ≤ pessimiste (si les deux ordres sont faux, les deux phrases
  s’affichent). Ils ne s’appliquent que si les trois valeurs sont saisies : une carte sans estimation, ou avec une ou deux
  valeurs seulement, s’enregistre. Chacun s’ouvre et se modifie dans le constructeur simple des contrôles, comme les autres.

Exemple : 2, 4 et 12 donnent une charge estimée de 5 et un écart type de 1,7.

Si la méthode a un bloc de charge pour ce type (**Budget et charge**), une case, décochée au départ, propose de prendre
**Charge estimée** comme champ de charge. Un champ de charge calculé ne se saisit plus à la main : la charge du type est
alors toujours la charge estimée. L’ancien champ de charge reste dans le type (retirez-le vous-même si vous n’en voulez
plus). L’unité du bloc de charge est rappelée dans l’aide de chaque champ.

Un type qui porte déjà une estimation à trois points (une règle « estimation_trois_points… ») ne peut pas la recevoir une seconde
fois : l’encart le dit et le bouton reste grisé.

Tout reste dans la méthode : les champs, la formule et les contrôles se modifient ensuite comme les autres, et rien n’est
enregistré avant **Enregistrer le brouillon**. Les méthodes fournies ne contiennent pas l’estimation : appliquez l’encart à
votre copie (question ouverte au propriétaire). Limite : la fiche affiche l’écart type avec un point décimal (« 1.7 »),
comme tout champ calculé aujourd’hui.

> Chantier BAO-26, étape 2 (type Jalon) : intégrée et vérifiée sur le produit assemblé (Linux, vérification complète du 2026-11-20) ; Windows non vérifié. Essais
> automatiques sous Linux (`bao26-jalon`, `bao26-jalons`) ; jamais essayée par une personne.

Dans le même onglet, l’encart **Type Jalon** ajoute un type « Jalon » : un point de repère daté du projet, avec un titre,
un champ **Date**, un **Responsable** facultatif et ses propres statuts, **Prévu** (à faire) et **Atteint** (terminé).
Cochez les vues qui montreront les jalons : la frise (**Planning**) et le **Calendrier** sont cochés d’office, les autres
non. Le type, ses statuts et ses champs se modifient ensuite comme les autres.

Dans le projet :

- la frise dessine un jalon comme un **point** (losange) à sa date ; son nom pour les lecteurs d’écran dit « …, jalon le
  12 mars 2027 » ;
- le calendrier écrit **Jalon** devant sa référence ;
- le tableau de bord montre le **prochain jalon** prévu (au lieu de « La méthode du projet ne définit pas de jalons ») ;
  dans une méthode à étapes, cet encart reste celui du jalon de l’étape en cours ;
- les rappels le placent dans le groupe **Jalons** quand sa date approche ou est dépassée ; il ne figure ni parmi les
  échéances proches, ni parmi les rappels des cartes du Kanban.

Seuls les types qui portent le trait « jalon » sont dessinés ainsi : une réunion ou une décision datée reste une barre,
sans le mot « Jalon ». Les jalons d’étape (décisions de passage d’une étape à la suivante) ne changent pas. Limites :
l’export PDF de la frise dessine encore un jalon comme une barre d’un jour ; si l’élément de ce type a aussi un début et une
échéance, la frise le place au milieu de cette période (le losange est centré sur la barre) alors que son nom accessible et
son infobulle donnent l’échéance : pour un jalon, ne renseignez que la date.

## Exemple : un jalon budgétaire et une consultation

> Mandat D-288, tranches s05 et studio-suites : studio-suites pas encore intégrée (la règle sur le nombre, le bouton du type
> « Réunion » et le pluriel proposé en viennent). Essais automatiques sous Linux (`mandat-s05-methode-adaptable`), sur des données
> fictives ; jamais essayé par une personne ni sous Windows.

Claire, cheffe de projet, est aussi l’autrice de la méthode « Aménagement de quartier » 1.0.0 (quatre étapes : Cadrage, Études,
Travaux, Réception). Deux projets la suivent : « Square des Tilleuls » et « Rue des Écoles ». Elle prépare une version 1.1.0, sans
rien programmer, puis la donne au seul premier projet. Dans la 1.0.0, onglet **Champs du projet**, la fiche porte « Montant
estimé » (nombre) ; chaque projet y répond à sa création (60 000 pour le square, 20 000 pour la rue).

1. **Méthodes**, bouton **Nouvelle version** de la ligne « Aménagement de quartier » v1.0.0, puis **Créer le brouillon** : la 1.1.0
   est un brouillon, la 1.0.0 ne bouge pas.
2. **Types d’éléments** : « Contribution » dans **Nouveau type d’élément**, puis **Ajouter le type** ; le libellé au pluriel « Contributions » est proposé. Puis trois champs :
   « Canal » (liste), « Date » (date) et « Avis » (texte long). Onglet **Vues** : une vue « Contributions » qui n’affiche que ce
   type.
3. Frise des étapes : **Ajouter une étape**, nommée « Consultation », puis **Déplacer l’étape plus tôt** jusqu’à la deuxième place.
   Placez une étape nouvelle après l’étape où en sont vos projets : rien de nouveau ne reste alors derrière eux à la migration.
   Dans son panneau, **Ajouter une réunion** « Réunion publique », facultative. Si la méthode n’a pas encore de sorte « réunion »,
   l’écran le dit ; à côté, **Ajouter le type « Réunion »** ajoute au brouillon le type « Réunion » (pluriel « Réunions », usage
   « Réunion », statuts « À faire », « En cours », « Terminé »), puis la réunion demandée, et l’écran dit « Type « Réunion » ajouté au
   brouillon (usage « Réunion ») ». Si un type nommé « Réunion » existe déjà sans cet usage, aucun second type n’est ajouté : cochez
   son usage « Réunion » dans **Types d’éléments**.
4. Onglet **Étapes** des réglages détaillés : **Ajouter le rôle** « Responsable du budget », puis « Suppléant ».
5. Panneau de l’étape « Cadrage » : **Ajouter un point de validation** « Arbitrage budgétaire ». Choisissez son **Rôle décideur**
   (« Responsable du budget »), puis **Approbation réservée au rôle** et le délégataire prévu « Suppléant ». Sans décideur,
   l’approbation réservée n’est pas proposée ; retirer le décideur retire aussi la réservation.
6. Même panneau : **Ajouter un document** « Délibération budgétaire », obligatoire, demandé pour « Arbitrage budgétaire », avec la
   preuve **Visas nominatifs** et la case du rôle « Responsable du budget ». Tant qu’aucun rôle n’est coché, la validation compte
   un problème bloquant : **Publier…** ouvre la fenêtre, mais **Publier définitivement** reste grisé.
7. Onglet **Règles de la méthode** : la règle « Petit montant ». Question « Montant estimé », comparaison « est inférieur à »,
   valeur « 40 000 » : si le montant est inférieur à 40 000, alors « Arbitrage budgétaire » est retiré et « Délibération
   budgétaire » est retiré. Sans réponse, ou à 40 000 tout juste, la règle ne s’applique pas.
8. Onglet **Tableau de bord** : **Composer le tableau de bord**, puis l’encart **Liste de la vue « Contributions »**.
9. **Essayer ma méthode** : un scénario à 20 000, un autre à 60 000. Le point et la délibération n’apparaissent que dans le second,
   avec le rôle qui décide. Rien n’est écrit.
10. **Publier…**, puis, dans « Square des Tilleuls » seul, **Fiche projet**, **Examiner la migration vers 1.1.0** et **Migrer vers
    la version 1.1.0**. « Rue des Écoles » reste en 1.0.0, sans le point ni le type « Contribution ».

Dans « Square des Tilleuls », rubrique **Étapes et jalons** : Claire écrit Marie Martin pour « Responsable du budget » et Luc Petit
pour « Suppléant » (**Enregistrer** sur chaque ligne). Elle crée la délibération depuis sa ligne (**Créer ce document**), y dépose
la version 1 et la passe à « Terminé ». Tant que le visa manque, le point dit « visa de Marie Martin (« Responsable du budget »)
manquant sur la version 1 » et sa décision ne propose que « Refusé ». Dans la fiche de la délibération, elle ouvre un circuit de
visa, inscrit le visa reçu de Marie Martin avec sa source, puis valide le point. Sur un poste seul, la personne du poste décide ;
l’historique garde la décision.

Limites constatées :

- une règle de la méthode ne vise qu’un point d’étape, jamais une sortie d’étape ni la clôture : le jalon budgétaire est donc un
  point d’étape ;
- aucun écran ne règle « ce point ne s’applique que si une règle l’ajoute » : la règle dit donc « est retiré » sous le seuil ;
- le jalon budgétaire est un document visé et une décision humaine : il ne lit pas les montants du module Budget.
