# 1. Installer et démarrer

Cas d’usage : UC-01, UC-04, UC-05. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `0a52027`) |
|---|---|
| Installateur Windows (version de recette 0.8.0) | Construit, non signé ; **Windows non vérifié** (recettes complètes par un agent faites le 2026-10-04 et le 2026-10-05, voir le [sommaire](README.md) ; Word, Excel, micro réel et dialogues natifs restent au propriétaire) |
| Premier lancement sans serveur, sans compte, sans IA — UC-01 | Vérifié sous Linux (sources et application empaquetée) |
| Choisir une méthode fournie ou vierge — UC-04 | Vérifié sous Linux (e2e `tranche1.spec.ts`) |
| Créer un projet, avec paramètres avancés facultatifs — UC-05 | Vérifié sous Linux (e2e `tranche1.spec.ts`) ; aide contextuelle minimale |
| Gains rapides du lot U1 (ergonomie) | `STATUS.md`, paragraphe sur l’ergonomie : « Vérifié sous Linux (e2e `ux-gains-rapides.spec.ts`, `ux-droits-sans-trace.spec.ts`, essais unitaires de U) » ; **Windows non vérifié** |

Project OS Desktop s’utilise **sur votre PC, sans serveur, sans abonnement et sans IA**.

## Installer sous Windows — Windows non vérifié

La version de recette est livrée en morceaux (`Project-OS-Setup-<version>.exe.part1` à `.partN` ; leur nombre dépend de
la taille de l’installateur) avec un script `assembler-installateur.cmd`.

1. Placez les fichiers dans un même dossier et double-cliquez `assembler-installateur.cmd` : le script vérifie
   qu’il ne manque aucun morceau, reconstitue l’installateur et vérifie son empreinte.
2. Lancez `Project-OS-Setup-<version>.exe`. L’installateur **n’est pas signé** : si Windows affiche « Windows a protégé
   votre ordinateur », cliquez **Informations complémentaires**, puis **Exécuter quand même**. L’installation se fait
   dans votre profil, sans droits d’administrateur.
3. Lancez « Project OS » depuis le menu Démarrer.

> Ces étapes sont celles de la recette humaine Windows (option A), **pas encore faite**. L’installation silencieuse de
> l’option B, elle, a été exécutée une fois par le propriétaire (Windows 10, 2026-09-30 ; voir le [sommaire](README.md)).
> La recette Windows de la version 0.8.0 est décrite dans [`RECETTE_WINDOWS_AGENT.md`](../RECETTE_WINDOWS_AGENT.md) :
> elle est exécutée par un agent sur le PC du propriétaire, qui constate et signale ; rien n’est validé par lui. Elle a
> été faite le 2026-10-04, puis de nouveau le 2026-10-05 (installation silencieuse réussie les deux fois ; résultats
> résumés dans le [sommaire](README.md)).
> Si vous avez un espace créé avec une version précédente, lisez d’abord la section 0 de
> [`VERIFICATION_WINDOWS.md`](../VERIFICATION_WINDOWS.md) : un espace mis à jour ne s’ouvre plus avec l’ancienne
> version.

## Premier lancement : créer un espace

Au premier lancement, l’écran **Créer un espace de travail** s’affiche. Aucune connexion n’est demandée.

![Écran d’accueil](images/01-accueil.webp)

Renseignez **Nom de l’espace**, **Dossier de l’espace** (un dossier est proposé) et, si vous le souhaitez, **Votre
nom** (il signe l’historique ; modifiable plus tard par « Modifier mon nom »). Cliquez **Créer l’espace**. Le nom de
l’espace apparaît dans le menu latéral. L’espace est détaillé au [chapitre 2](02-espace-sauvegarde.md).

L’accueil propose aussi d’autres façons de commencer, dont **Rejoindre une équipe** à partir d’un point de
synchronisation : voir le [chapitre 13](13-comptes-equipe.md) (fonction non prouvée de bout en bout).

Les messages de l’application s’affichent en notifications, en bas à droite. Une erreur reste ouverte jusqu’à ce que
vous la fermiez ; les trois plus récentes sont affichées, les plus anciennes sont comptées. Les autres messages
disparaissent seuls, trois au plus à la fois. Dès deux notifications, **Tout fermer** les ferme ensemble.

## Créer un premier projet

1. **Nouveau projet**.
2. Choisissez une méthode (**Méthode simple** est présélectionnée). Le contenu de chaque méthode est résumé (types d’éléments, phases). Méthodes fournies :
   - **Méthode simple** : actions, décisions, réunions, sans phase imposée ;
   - **Méthode par phases** : phases Cadrage → Réalisation → Clôture, livrables et jalons ;
   - **Méthode vierge** : aucune phase imposée, à compléter.

   Ces méthodes sont des points de départ, pas des règles : vous pouvez les copier et les modifier (chapitre 3).

![Choix de la méthode](images/02-choix-methode.webp)

3. **Continuer**, puis **Nom du projet** : le nom seul suffit.
4. Facultatif : **Description** et les champs de la fiche du projet prévus par la méthode (par exemple objectif,
   responsable, dates), affichés directement ; **Paramètres avancés** ne garde que le **Code du projet** et la
   **Version de la méthode**.
5. **Créer le projet**. Le projet s’ouvre sur son **Tableau de bord** ; un badge rappelle la méthode et sa version (par
   exemple « Méthode simple · v1.3.0 »). Le projet reste sur cette version tant que vous n’acceptez pas une migration.
   Tant que le projet est vide, le tableau de bord propose **Commencez par** : ajouter un premier élément, planifier
   une réunion, compléter la fiche du projet.

La suite : [projets, actions et vues](04-projets-vues.md).
