# 3. Méthodes et Studio

Cas d’usage : UC-07 à UC-14. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `1cd89de0`) ; lignes des tranches STU : réponses de la coordination citées dans la cellule ; exception, ligne UC-08 : limites tirées de `DECISIONS.md` des 2026-10-18 et 2026-10-19, citées dans la cellule |
|---|---|
| Catalogue des méthodes, copie, nouvelle méthode | Vérifié sous Linux (e2e `studio.spec.ts`) |
| Types d’objets, champs, relations — UC-07 | Vérifié sous Linux (e2e `studio.spec.ts`) |
| Sections de formulaire, fiche projet, vues, tableau de bord — UC-08 | Vérifié sous Linux (e2e `studio-2.spec.ts`, `forms.spec.ts`, `project-form.spec.ts`, `dashboard.spec.ts`) ; **limites décidées le 2026-10-18** (D-UC08-2, D-UC08-5, D-UC08-6, D-UC08-7, D-UC08-8, D-UC08-ACC, `DECISIONS.md`, 2026-10-18 ; précisées le 2026-10-19 par Q-RO, Q-PART, Q-DES, Q-VIS, Q-COPY, Q-ACC-W, Q-RO-IA, Q-DES-W, `DECISIONS.md`, 2026-10-19) : droits par champ non prévus pour l’instant (un compte qui lit un élément en lit tous les champs ; un compte qui peut le modifier peut en modifier tous les champs, sauf les champs calculés) ; vue réservée à des rôles non prévue pour l’instant (le masquage d’une vue dont aucun type n’est lisible : conçu, non disponible ; une capacité « voir la vue » pourra s’ajouter plus tard) ; compte rendu d’une réunion : tout lecteur qui voit le compte rendu le voit en entier ; il nomme les éléments (référence, titre et faits clés — responsable, échéance, date — au moment de la préparation), y compris ceux que ce lecteur ne peut pas lire ; le titre d’un élément repris à l’ordre du jour ou visé par une proposition reste visible au lecteur de la réunion, sans ouvrir l’élément sauf s’il y est désigné (D-UC08-8) ; « Préparer le compte rendu » reste ouvert à tout rédacteur de la réunion, qui peut relire le titre et les faits clés actuels d’éléments qu’il ne lit pas ; lecture seule du lecteur partiel : conçu, non disponible sur le poste qui détient le projet, où le noyau doit l’imposer à un compte de portée partielle au sens du code (lecture limitée à un type ou à des objets, sans « Lire un projet »), sauf sur les actions où il est désigné (D-UC08-2, Q-PART) ; la copie partielle reçue sur un autre poste est déjà en lecture seule (vérifié sous Linux, e2e `copie-partielle.spec.ts`, vert sur l’application assemblée, CH-93) ; un rédacteur de réunion à portée partielle garde les écritures de sa réunion selon ses rôles, ce qui reste permis, sauf le rejet d’une proposition pour un rédacteur limité aux réunions (Q-RO) ; ce rejet, décidé par Q-RO : conçu, non disponible ; refus de l’acceptation d’une proposition : conçu, non disponible ; ce rédacteur peut faire extraire par l’assistant les actions de la transcription de sa réunion et publier ces propositions selon ses rôles, ce qui reste permis (Q-RO-IA) ; refus de l’acceptation de ces propositions et de toute autre demande à l’assistant : conçu, non disponible ; sur une action où il est désigné, un compte de portée partielle en modifie les champs et en change l’état selon ses rôles, ce qui reste permis (Q-DES-W) ; refus de la supprimer et de créer un élément : conçu, non disponible ; accès des personnes désignées : conçu, non disponible (est désignée une personne citée dans tout champ « personne » d’un élément de type action, Q-DES ; en mode « demande d’accès », elle voit dans « Mon travail » la référence et le titre de l’action avec la demande, Q-VIS ; l’action ouverte lui est copiée sur son poste en lecture seule, Q-COPY ; elle ne la modifie pas depuis une copie partielle mais depuis un poste qui détient le projet, Q-ACC-W ; en mode « lecture et modification », elle en modifie les champs et en change l’état, sans la supprimer ni créer d’élément, Q-DES-W) ; réserves : Windows non vérifié, deux postes non vérifiés, recette humaine non faite |
| États et transitions, modèles de workflow, transitions limitées à certains types — UC-10 | Vérifié sous Linux (e2e `studio.spec.ts`, `workflow-models.spec.ts`, `transition-scope.spec.ts`) |
| Formules, contrôles, dérogations — UC-11 | Vérifié sous Linux (e2e `studio.spec.ts`, `rules.spec.ts`) |
| Simulation — UC-12 | Vérifié sous Linux (e2e `studio.spec.ts`) |
| Publication, versions, dépréciation, packs de méthode — UC-13 | Vérifié sous Linux (e2e `studio.spec.ts`, `method-deprecation.spec.ts`) |
| Packs d’éléments (workflows, formulaires) — UC-13 | Vérifié sous Linux (e2e `packs.spec.ts`) ; dernière relance levée selon `STATUS.md` (« relance 5 intégrée le 2026-09-30 (levée) ») ; **limites** : « aucune e2e n’installe une vraie extension qui apporte un pack (MC11-G-3) » ; « chemin absolu du fichier encore écrit dans l’historique d’un import fait par la personne (MC11-G-2, relance de G) » |
| Blocs de modules Risques, Budget, Réunions | Vérifié sous Linux (e2e `studio-2.spec.ts`) ; conditions « objets liés » et sections « liste d’objets » : décrites d’après le code de l’écran, parcours non rejoué à l’écran pour ce texte |
| Migration d’un projet vers une nouvelle version — UC-14 | Vérifié sous Linux (e2e `migration.spec.ts`) |
| Passage d’un projet à une copie de sa méthode — UC-14 (stu-T4) | Intégré le 2026-10-25, non fini (REP-20261025-POINT-0534 : modèles de documents de l’ancienne méthode, STU-5 b ; droit « voir tout le projet » non exigé, STU-19) ; e2e `stu-migration-copie.spec.ts` sous Linux ; reprise du tableau de bord personnel (stu-T4-c) : branche STU, non intégrée |
| Brouillon modifié ailleurs : jamais écrasé en silence, choix proposé (stu-T5a, sur un poste) | Intégré le 2026-10-25 (REP-20261025-POINT-0534) ; e2e `stu-brouillon-conflit.spec.ts` sous Linux (l’écriture « ailleurs » y est simulée : sur un poste, aucun parcours ne modifie aujourd’hui un brouillon ouvert) ; **limite** : entre deux PC, aucun choix n’est proposé et les deux PC peuvent garder des versions différentes du brouillon |
| Garde de sortie du Studio (brouillon modifié : confirmation avant de quitter, nouveau clic sur **Méthodes** = retour au catalogue) | `STATUS.md`, paragraphe sur l’ergonomie : « Studio branché sur la garde de sortie … non vérifié sous Windows » |

Une **méthode** décrit ce que contient un projet : types d’éléments (actions, décisions, risques…), champs,
formulaires, états et transitions, phases, vues, tableau de bord et modules. Le **Studio** permet de la modifier
**sans programmer**.

## Le catalogue

Menu **Méthodes**. Chaque version est « Publiée » (figée) ou en brouillon ; les méthodes fournies portent la mention
« Fournie ». Une colonne indique combien de projets utilisent chaque version.

![Catalogue des méthodes](images/studio-01-catalogue.webp)

Pour partir d’une méthode existante : **Copier « … »**, donnez un **Nom de la méthode**, **Créer le brouillon**. Pour
partir de rien : **Nouvelle méthode**. Une méthode publiée ne se modifie jamais : on crée une **Nouvelle version**.

Tant que le brouillon a des modifications non enregistrées, l’éditeur l’indique (« Modifications non enregistrées ») ;
quitter l’écran — autre rubrique, projet, ou **Changer d’espace** — demande alors une confirmation. Un nouveau clic
sur **Méthodes** revient au catalogue (non vérifié sous Windows).

La zone « Validation de la méthode » signale les erreurs en continu ; cliquer sur une erreur amène au champ en cause.

## Méthodes prêtes à l’emploi

> Chantier STU, tranches stu-T3a et stu-T3b : intégrées (2026-10-24 et 2026-10-25). Essais automatiques sous Linux
> (`stu-bibliotheque`) ; jamais essayé par une personne ni sous Windows.

**Méthodes prêtes à l’emploi…** (en haut du catalogue) présente des méthodes complètes, inspirées des approches les plus
utilisées : **Étapes contrôlées (inspirée de PRINCE2®)**, **Scrum : itérations courtes**, **Kanban : flux continu**,
**Cycle en V**, **Services et changements (inspirée d’ITIL®)**, **Agile itératif**, **Management de projet (inspirée du
PMBOK® Guide)** et **Hybride : jalons et itérations**. Chacune apporte actions, décisions, réunions (avec leurs propres types de réunion), documents, risques,
budget, charge, phases et jalons, et quelques éléments de départ proposés à la création d’un projet (voir plus bas). Aucune n’est installée
d’office : un compte qui a le droit d’importer une méthode (par défaut l’administrateur) clique sur **Ajouter à l’espace** ; l’ajout est définitif (une version ajoutée peut être dépréciée, puis remise en
service) et partagé avec les autres postes en équipe. Au catalogue, son origine est **Prête à l’emploi**.

Toutes les valeurs sont des exemples : pour les adapter, **copiez** la méthode (une méthode prête à l’emploi ne reçoit
pas de nouvelle version dans l’espace, comme une méthode fournie). Les clés commençant par `pret.` sont réservées à ces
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

Au Studio, onglet **Modules**, section **Éléments de départ** : **Type du nouvel élément de départ**, **Titre du nouvel élément
de départ** et **Ajouter l’élément de départ** ; pour chacun, la phase, le type de réunion, des valeurs d’exemple et
**Proposé coché à la création d’un projet**. Un élément de départ ne nomme aucune personne et ne fixe aucune date. Leurs
problèmes empêchent la publication de la méthode ; une méthode importée qui en contient est ajoutée avec un avertissement. Un
élément ou une propriété venus d’une version plus récente du logiciel sont conservés tels quels et ignorés.

## Types d’objets et champs

Onglet **Types d’objets** : **Nouveau type d’objet**, puis, pour un type, **Libellé du nouveau champ**, **Type du
nouveau champ** (texte, nombre, date, liste, personne, référence…) et **Ajouter le champ**. Chaque champ a ses options
(obligatoire, valeur par défaut, bornes).

![Champ ajouté](images/studio-02-champ.webp)

**Champ calculé (formule)** : un éditeur guidé compose la formule (opérations, champs), signale les incohérences (par
exemple multiplier un texte) et montre un **aperçu** avec des valeurs d’exemple.

![Formule et aperçu](images/studio-09-formule.webp)

### Formulaires en sections

**Organiser en sections** regroupe les champs d’un type en sections (repliables). Les champs non placés vont dans
« Autres informations ». L’aperçu du formulaire est affiché. Dans le projet, une section repliée s’ouvre d’elle-même
si un de ses champs est en erreur.

![Sections du formulaire](images/studio2-01-sections.webp)

La **fiche projet** s’organise de la même façon (onglet **Champs du projet**, « Mise en page de la fiche projet »).

![Sections de la fiche projet](images/ec10-01-studio.webp)

## États et transitions (workflows)

Onglet **Workflows** : ajoutez des états (avec leur catégorie : à faire, en cours, terminé…), réordonnez-les, ajoutez
des transitions (**Depuis**, **Vers**) et, si besoin, des **conditions** (par exemple « Responsable est renseigné »).
Une transition peut exiger un commentaire ou autoriser une dérogation, et peut être **limitée à certains types**
quand plusieurs types partagent le workflow.

![Transition conditionnée](images/studio-03-transition.webp)

Un nouveau workflow peut partir d’un **modèle de départ** (par exemple « Rédaction et relecture ») : il est **copié**
dans la méthode puis librement modifiable. Ces modèles sont des propositions, pas des règles validées.

![Modèle de workflow copié](images/ec37-01-modele-copie.webp)

### Conditions sur les objets liés

Sous les conditions d’une transition, le bloc **Objets liés** pose une règle sur *d’autres* objets reliés à celui qui change
d’état. Exemple : pas de clôture d’une réunion tant qu’il reste une réserve bloquante ouverte. **Ajouter une condition
sur les objets liés** puis :

- **Type d’objet lié** (réserve, action…, selon les types de votre méthode) ;
- **Relié par** : un lien (genre de lien à indiquer) ou un champ « référence » de l’objet lié ;
- **Règle** : « aucun objet ne doit être dans ces états », « au moins un nombre d’objets » (**Nombre minimum**) ou « chaque
  objet a un champ renseigné » (**Champ à renseigner**) ;
- **États des objets liés** (aucun coché : tous) ;
- **Message d’explication** (« {n} » est remplacé par le nombre d’objets concernés).

Quand la condition n’est pas remplie, la transition est refusée avec ce message ; si elle est dérogeable, **Déroger…**
reste possible avec une justification. Les types, états et genres de lien sont ceux de **votre** méthode : le noyau n’en
impose aucun.

## Contrôles et dérogations

Un **contrôle** empêche une saisie incohérente (par exemple « L’échéance ne peut pas précéder la date de début. ») ou
affiche une alerte au tableau de bord. Quand la méthode l’autorise, une transition bloquée peut être franchie par
**Déroger…**, avec une justification obligatoire, inscrite à l’historique.

![Dérogation tracée](images/10-derogation.webp)

## Vues et tableau de bord

Onglet **Vues** : ajoutez des vues (liste, Kanban, planning, calendrier), choisissez les types et les colonnes.
Onglet **Tableau de bord** : **Composer le tableau de bord** (encarts à ajouter, retirer, ordonner ; liste d’une vue
filtrée par état).

![Tableau de bord composé](images/ec13-01-studio.webp)

## Modules

Onglet **Modules** : Risques, Budget et charge, Réunions. Chaque module est « Non configuré » par défaut. **Partir de
l’exemple recommandé** remplit des valeurs marquées « Valeurs d’exemple non validées » : ce sont des exemples, à
adapter. Les seuils incohérents sont refusés.

![Module Risques](images/studio2-03-risques.webp)

### Sections de compte rendu qui listent des objets

Dans le bloc **Réunions**, chaque type de réunion a ses **Sections du compte rendu**. Pour une section, la **Nature**
« Liste d’objets d’un type » fait lister dans le compte rendu les objets d’un type de votre méthode. Réglez :

- **Type d’objet listé** ;
- **États retenus** (aucun coché : tous les états) ;
- **Champs affichés dans la ligne du compte rendu** : ceux que vous cochez sont ajoutés à la ligne de chaque objet, avec leur libellé ;
- **Genre de lien** (facultatif) : vide, la section reprend les objets de l’ordre du jour de la réunion ; sinon, ceux reliés par ce genre de lien.

Changer le type remet à zéro les états et champs choisis. Une section de cette nature sans type est refusée.
Les objets saisis en séance (chapitre [Réunions](09-reunions-enregistrements.md)) rejoignent l’ordre du jour et donc ces listes.

## Simuler

Onglet **Simulation** : l’application signale les états inaccessibles, les impasses, les conditions impossibles. Le
simulateur interactif montre, pour un exemple, quelles transitions sont autorisées ou bloquées et pourquoi.

![Simulation](images/studio-04-simulation.webp)

## Publier et versionner

**Enregistrer le brouillon**, puis **Publier…** : la publication est **irréversible** et affiche la simulation et
l’**impact sur les modèles de documents** (une correspondance cassée demande une confirmation explicite).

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

Une version peut être **dépréciée** (avec un motif) : elle n’est plus proposée pour les nouveaux projets. **Remettre
en service** annule la dépréciation.

![Version dépréciée](images/studio-04-depreciation.webp)

## Partager une méthode ou des éléments

- **Méthode entière** : **Exporter…** produit un pack (`.json`) ; **Importer un pack…** dans un autre espace montre un
  aperçu. Une méthode déjà présente n’est jamais remplacée en silence.

![Aperçu de l’import d’un pack](images/studio-08-apercu-import.webp)

- **Packs d’éléments** (menu **Packs d’éléments**) : partagez seulement des workflows ou des formulaires. **Créer un
  pack…** depuis une méthode, **Exporter…**, puis **Importer un pack…** ailleurs ; au Studio, « Insérer un formulaire
  (ou un workflow) depuis un pack d’éléments » montre ce que fera l’insertion avant de l’appliquer.

![Insertion d’un formulaire depuis un pack](images/packs-03-insertion-formulaire.webp)

## Migrer un projet vers une nouvelle version

Dans le projet, onglet **Fiche projet**, **Examiner la migration vers …** présente l’impact : nouveaux champs, états à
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
l’historique des migrations nomme les deux méthodes. **Annuler la migration** rend la méthode, la version et la phase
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
