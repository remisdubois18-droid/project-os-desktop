# Glossaire de l'interface — un mot par notion

> **Historique, remplacé par [`docs/guide/LEXIQUE.md`](../guide/LEXIQUE.md)** (audit du 18/12/2026, chantier U4, MOT-15).
> Ce fichier n'est plus tenu à jour : plusieurs lignes ne décrivent plus l'application (« étape » pour À faire / En cours, « compte »,
> « point de synchronisation », « onglet » sous l'en-tête du projet). Seul le tableau « Mots remplacés à l'écran » reste lu par
> l'essai `tests/unit-web/a1-glossaire.test.ts`. Pour écrire un texte, suivre le LEXIQUE.

- Chantier U — Ergonomie, version 2, 2026-10-05 (corrections MC69-UA-15, UA-16).
- Statut : **proposition** de libellés de référence pour l'interface (R-50 Q6, constats 23 et 34 de l'audit). U
  l'applique dans ses fichiers ; les autres écrans changent par demande à leur responsable ; les libellés des méthodes
  figées ne changent qu'avec une nouvelle version de méthode (coordination). Aucun terme n'est une règle métier.

| Notion | Mot retenu à l'écran | Mots à ne plus employer à l'écran | Remarque |
|---|---|---|---|
| Position d'un élément dans le cycle de sa méthode (À faire, En cours, Terminé…), qui se change dans la fiche de l'élément | **étape** | workflow, état, statut (non unifiés : « Demandes » 7 de M1) | **proposé** (K-LIBRE, M1, 2026-10-30) : l'étape n'est **pas** la colonne du tableau ; la carte la montre en texte (« Étape « En cours » ») |
| Colonne d'un tableau Kanban | **colonne** | étape | **proposé** : les colonnes sont libres et propres au tableau ; déplacer une carte ne change jamais son étape (D-64, D-66) |
| Type d'élément ou méthode dont les éléments n'ont pas d'étapes | **sans étapes** | tableau libre | **proposé** (K-LIBRE, Demande 3) : « tableau libre » reste dans les textes de K-LIBRE tant que le propriétaire n'a pas tranché ; passage accordé par ORCH le 2026-10-30 |
| Ce que contient un projet (action, décision, réunion, risque…) | **élément** | objet, objet de travail, entité | « objet » reste dans le code et l'API ; l'écran dit « élément » |
| Sorte d'élément définie par la méthode | **type d'élément** | type d'objet, trait | « trait » n'apparaît jamais à l'écran |
| Façon de travailler d'un projet | **méthode** | méthodologie, template | « Méthode simple », « Méthode par phases » : noms fixés par les méthodes fournies |
| Écran de conception des méthodes | **Méthodes** (rubrique) | Studio | « Studio » reste un nom interne ; l'écran dit « dans Méthodes » |
| Ensemble réutilisable d'éléments de méthode | **éléments réutilisables** (au singulier : « un ensemble d'éléments réutilisables ») | pack, pack d'éléments, bibliothèque | mot validé par le propriétaire le 18/12/2026 (D-462) ; « bibliothèque » ne désigne jamais un ensemble ; la **collection** de l'espace s'appelle « Éléments réutilisables » (bouton de la page Méthodes) ; un fichier de méthode exporté se dit « fichier de méthode », jamais « pack » (MC74-G-1) |
| Modèles de documents neutres, hors des méthodes : les modèles fournis par l'application et la collection de l'espace | **bibliothèque générique** (écrans des modèles de documents : panneau « Modèles fournis », origine « Bibliothèque générique », destination « Bibliothèque générique de l'espace ») | — | désigne les deux : l'origine d'un modèle venu des modèles fournis, et la collection de l'espace ; distincte des éléments réutilisables ; toujours « bibliothèque générique » ou « éléments réutilisables », jamais « bibliothèque » seul quand les deux peuvent se confondre (MC75-UA-4, MC76-UB-1, proposition de U) |
| Disposition de départ du menu et de « Mon travail » | **modèle** (« Essentiel », « Complet », modèle d'équipe) | template, mode | « mode » seulement dans la phrase « deux modes, Essentiel et Complet » de l'Aide |
| Modèle de document (Word, tableur) | **modèle de document** | gabarit | toujours avec « de document » pour le distinguer du modèle d'interface |
| Entrée du menu de gauche | **rubrique** | section, onglet | |
| Entrée sous l'en-tête d'un projet | **onglet** | — | un onglet peut afficher une vue de la méthode |
| Liste, Kanban, Planning, Calendrier… définis par la méthode | **vue** | affichage | ce sont des vues de la méthode (`views[]`) ; « type d'affichage » désigne seulement leur genre (`kind` : liste, kanban, planning, calendrier) |
| Encart du tableau de bord ou de « Mon travail » | **encart** | carte, widget | |
| Échéance passée d'un élément ouvert | **en retard** | dépassé, overdue | toujours le mot, pas seulement la couleur |
| Personne qui utilise un espace d'équipe | **compte** | utilisateur, profil | « profil » : nom du poste en espace individuel (« Modifier mon nom ») |
| Serveur de l'équipe | **point de synchronisation** (« le point ») | serveur, nœud | |
| Ordinateur | **poste** | machine, PC, nœud | |
| Coffre à mots de passe du poste | **coffre de ce poste** | keychain, stockage sécurisé | |
| Proposition d'un assistant ou d'un import à valider | **proposition** | suggestion | |
| Trace des actions | **historique** (d'un projet), **journal** (de l'espace) | log, audit | |
| Copie de sauvegarde de l'espace | **sauvegarde** | backup, export complet | « .posbackup » seulement dans « Détails techniques » |
| État de vérification d'une fonction | **état de vérification** | statut de recette, couverture | Aide › État de vérification |

## Écarts connus, par responsable (MC69-UA-16)

| Écart | Où | Responsable | Suite |
|---|---|---|---|
| groupes « Objets » et « Studio (packs de méthodes) » du catalogue des droits | `git show fda7c56dd^:src/core/access/catalog.ts` (retiré) | K | demande à la coordination (transmission du guide du ton) |
| « Type d'objet à importer », « Types d'objets » | `features/imports/**`, Studio | R, coordination | même demande |
| « Studio » dans les textes (« À enrichir dans le Studio ») | Studio, packs | coordination, G | même demande |

## Mots remplacés à l'écran (D-59 ; chantier A1-MENU-SIMPLE)

Mots du jargon interne qui ne doivent plus figurer dans le **menu, l'accueil, l'aide intégrée et les titres de rubriques**
des fichiers d'A1. Statut **provisoire** : ces choix sont ceux d'ORCH du 2026-10-28 ; le propriétaire n'a pas encore relu la
liste et peut en renverser un à tout moment. Seuls les mots au statut « validé » sont appliqués et contrôlés
(`tests/unit-web/a1-glossaire.test.ts` lit ce tableau). « pack » est tranché (D-462 : « éléments réutilisables »). Restent **proposés, non appliqués** : « jeton »,
« coffre », « fournisseur » (leurs remplaçants attendent le propriétaire). Les libellés internes d'un autre écran se traitent
par le chantier de cet écran ; « poste » reste le mot de l'ordinateur (tableau ci-dessus).

| Mot ou tournure | Remplacement | Où A1 l'applique | Statut |
|---|---|---|---|
| Studio | Méthodes | aide, accueil ; sauf le nom de la partie « Studio » de la barre du haut, choisi par le propriétaire le 2026-12-15 (D-348) | validé (provisoire) |
| workflow, workflows | statuts | aide, textes du menu | validé (provisoire) |
| dérogation | exception justifiée | aide | validé (provisoire) |
| clé technique | nom court de la méthode | aide | validé (provisoire) |
| trait | usage | aide | validé (provisoire) |
| opérande | valeur comparée | aide | validé (provisoire) |
| nœud | poste | aide, menu | validé (provisoire) |
| empreinte | code de contrôle | aide, accueil | validé (provisoire) |
| portée | périmètre | aide | validé (provisoire) |
| capacité | droit | aide | validé (provisoire) |
| disposition (du menu) | réglages d'affichage | menu, aide | validé (provisoire) |
| Connecté localement | Vous êtes | pied du menu | validé (provisoire) |
| Fournisseurs (rubrique) | Services d’IA | menu, messages qui citent la rubrique (D-340) | proposé |
| Coffre des secrets | Coffre à mots de passe | menu, accueil, messages (D-340) | proposé |
| Formats pris en charge | Types de fichiers lus | menu, messages (D-340) | proposé |
| Disques montés dans un dossier | Dossiers à autoriser | menu, messages (D-340) | proposé |
| Plus (groupe du menu) | Réglages et outils | menu « Personne seule » (D-340) ; sans objet depuis les cinq parties (D-348) | proposé |


## Mots du partage de projet (F2-DEPOT-DOSSIER, rubrique « Partage de projets »)

Mots que l'écran « Partage de projets » emploie. Statut **proposé** : le propriétaire ne les a pas relus ; aucun n'est appliqué par
un contrôle (`tests/unit-web/a1-glossaire.test.ts` ne lit que les mots « validés »). Mots que le propriétaire doit relire :
« Partage de projets », « dossier partagé », « Enregistrer un projet dans le dossier partagé », « Ouvrir un projet du dossier
partagé », « fichier du projet », « Mon nom », « Garder ce nom », « Changer mon nom (une seule fois) », « retrouvé dans le dossier
partagé », « seulement sur un autre poste », « enregistré avec une autre version de Project OS », « Déjà sur ce poste ».

| Mot ou tournure | Remplacement | Où F2 l'applique | Statut |
|---|---|---|---|
| paquet, archive de projet | fichier du projet | écran, guide, messages de refus | proposé |
| Archiver (une carte, une colonne), Éléments archivés | Archiver | écran du tableau, guide ; seul mot pour mettre de côté, restaurable, jamais supprimé ; l'objet est toujours nommé (« Archiver la carte ») ; ne pas confondre avec « Supprimer » (corbeille) | proposé |
| dossier d'échange, boîte de dépôt | dossier partagé | écran, guide | proposé |
| déposer, dépôt (geste 1) | Enregistrer un projet dans le dossier partagé | bouton et titre du bloc | proposé |
| importer, appliquer un fichier (geste 2) | Ouvrir un projet du dossier partagé, puis Reprendre | titre du bloc, bouton | proposé |
| fabriqué (un fichier) | enregistré | écran, phrases de refus | proposé |
| profil, identité, session | Mon nom | bloc « Mon nom » | proposé |
| verrou du nom | « une seule fois » | fenêtre du nom, bloc « Mon nom » | proposé |
| doublon, hash, empreinte du fichier | code de contrôle | écran, guide | proposé |

## Partage de projets — relais d'un projet (F3, proposé : à relire par le propriétaire)

| Concept | Mot affiché | Où | Statut |
|---|---|---|---|
| passer un projet à quelqu'un | Donner un projet | titre du bloc, bouton « Donner le projet » | proposé |
| ce qui voyage dans un don | Voir ce qui voyage | bouton | proposé |
| projets donnés ou prêtés par ce poste | Prêts en cours | titre du bloc | proposé |
| projet chez l'autre personne | Chez Marie jusqu'au … | bandeau de la fiche du projet, liste | proposé |
| projet prêté par quelqu'un | Prêté par Paul | bandeau, liste | proposé |
| appliquer un fichier de don ou de retour | Reprendre | bouton du détail d'un fichier | proposé |
| raison d'une reprise sans l'accord | motif | champ « Pourquoi reprenez-vous ce projet ? » | proposé |
| rendre un prêt | Rendre le projet | bouton de la liste | proposé |
| changer la date de fin de ce poste | Prolonger | bouton, fenêtre | proposé |
| mettre fin à un don ou un prêt de ce poste | Reprendre la main | bouton, fenêtre du motif | proposé |
| résumé de la mise à jour | Pendant votre absence | titre dans le détail d'un fichier | proposé |
| garder le projet d'ici quand le retour est refusé | Gardez votre version | phrase de refus | proposé |

## Partage de projets — confirmation avant modification et fin de prêt (F3B, proposé : à relire par le propriétaire)

| Concept | Mot affiché | Où | Statut |
|---|---|---|---|
| demande avant de modifier un projet que l'on a donné | « Ce projet est chez Marie » / « Vous avez donné ce projet à Marie » | titre de la fenêtre | proposé |
| accepter de modifier | Modifier quand même | bouton de la fenêtre | proposé |
| renoncer | Ne rien modifier ; « Rien n'a été modifié. » | bouton, message | proposé |
| durée de la confirmation (D-91) | Valable 2 minutes pour ce projet. | dernière phrase de la fenêtre, bandeau de la fiche | proposé |
| message de fin de prêt, rendu | « Un fichier du dossier partagé dit que Marie vous a rendu le projet … » | bandeau de lancement | proposé |
| message de fin de prêt, repris | « Un fichier du dossier partagé dit que Léa a repris le projet … » | bandeau de lancement | proposé |
| ouvrir la rubrique depuis le message | Voir | bouton du bandeau | proposé |
| retirer le message | Fermer | bouton du bandeau | proposé |
| (mots interdits à l'écran) | verrou, bloqué, gel, relais, paquet, empreinte, accord | — | proposé |

## Partage de projets — signature des fichiers et personnes reconnues (F1B, proposé : à relire par le propriétaire)

| Concept | Mot affiché | Où | Statut |
|---|---|---|---|
| fichier fait par cet ordinateur | « Signé par vous » | ligne de la liste, aperçu | proposé |
| fichier d'une personne reconnue | « Signé par Paul — reconnu » | ligne de la liste, aperçu | proposé |
| fichier d'une personne inconnue | « Signature d'une personne que cet ordinateur ne connaît pas » (« fichier non reconnu ») | ligne de la liste, aperçu | proposé |
| fichier d'avant la signature | « Sans signature : fait avant la signature » | ligne de la liste, aperçu | proposé |
| fichier modifié ou faux | « Signature fausse : ce fichier a été modifié ou n'est pas ce qu'il prétend être » | ligne de la liste, aperçu | proposé |
| personne retirée | « Personne que vous ne reconnaissez plus » | ligne de la liste, aperçu | proposé |
| les personnes dont on reconnaît les fichiers | Personnes reconnues | titre du bloc de « Partage de projets » | proposé |
| reconnaître une personne (aucun code à recopier, D-88) | Reconnaître cette personne ; « C'est bien cette personne » | bouton de l'aperçu, bouton de la fenêtre | proposé |
| identifiant court de l'ordinateur d'une personne | « repère de son ordinateur » (12 signes par groupes de quatre) | fenêtre de reconnaissance, bloc des personnes | proposé |
| voir le repère de cet ordinateur | Le repère de mon ordinateur | bouton, fenêtre | proposé |
| ne plus faire confiance à une personne | Ne plus reconnaître | bouton, confirmation qui nomme la personne | proposé |
| (mots interdits à l'écran) | clé, empreinte, jeton, hash, certificat, Ed25519, SHA, signature numérique, identifiant | — | proposé |


## Colonnes, listes à cocher, vues, favoris et recherche (AIDE-T6-T10, proposé : à relire par le propriétaire)

Mots que l'écran emploie déjà (relevés dans les fichiers `*-messages.ts` des chantiers T6 à T10) ; aucun mot de l'écran n'est changé.
Statut **proposé** : aucun n'est appliqué par un contrôle.

| Notion | Mot affiché | Mots à ne pas employer | Remarque |
|---|---|---|---|
| Ranger les cartes d'une colonne | **Trier…** (« Ranger les cartes » ; « Colonne triée ») | classer, ordonner | le tri range vraiment les cartes ; « Annuler » rétablit l'ordre d'avant ; une carte glissée après le tri garde sa place (T6) |
| Rendre une colonne étroite | **Replier la colonne**, **Tout replier sauf la première**, **Tout déplier** | réduire, masquer, cacher | replier ne masque rien et ne change aucun nombre ; ce n'est pas le « filtre » du tableau (T6) |
| Dupliquer une colonne | **Copier la colonne…** (« Seulement la colonne », « La colonne avec ses cartes ») | dupliquer, cloner | distinct de « Copier la carte » (T6) |
| Ajouter une colonne entre deux autres | **Ajouter une colonne à gauche…**, **Ajouter une colonne à droite…** | insérer | « Insérer » reste le mot du fichier de suivi, pas de l'écran (T6) |
| Changer la place d'une colonne | **Déplacer à gauche**, **Déplacer à droite**, glisser l'en-tête, Alt + Maj + flèche | — | les cartes ne bougent pas (T6) |
| Suite de cases d'une carte | **Liste à cocher** (« Nouvelle liste », « Créer la liste ») | checklist, to-do | une carte porte plusieurs listes ; « liste à cocher » n'est pas une « liste » de projets ou d'éléments (T7) |
| Une ligne d'une liste à cocher | **case** (« Nouvelle case… », repère « Cases 2/5 ») | tâche, sous-tâche, point | une case cochée n'est jamais « en retard » ; une case ne termine pas la carte (T7) |
| Texte d'une carte avec gras, titres, puces | **Description** (barre « Mise en forme de la description », « Voir la mise en forme ») | texte riche, éditeur, markdown | le texte saisi est gardé tel quel ; ni image, ni lien cliquable (T7) |
| Vue Calendrier par jours | **Semaine** (à côté de **Mois**) | hebdo | « Aujourd'hui » ramène au jour de repère (T8) |
| Réglage du Planning : taille des graduations | **Échelle du temps** (« Automatique », « Par jour », « Par semaine », « Par mois ») | zoom, granularité | (T8) |
| Réglage du Planning : lignes par groupe | **Regrouper par** (« Aucun regroupement », « Responsable », « Étiquette », « Colonne ») | couloir, swimlane | le mot « couloir » n'est jamais écrit à l'écran (T8) |
| Colonne de la vue Liste | **Étiquettes** | tags, mots-clés | suit les étiquettes du tableau ; ne change ni tri ni filtre (T8) |
| Nombres de cartes sur le tableau de bord | **Répartition des cartes du tableau** (« Par colonne », « Par responsable », « Par étiquette ») | statistiques, graphique | nombres propres au tableau : ils ne changent ni l'avancement ni les rappels (T8) |
| Raccourci personnel vers un projet | **Favori** (« Favoris », « Mettre en favori », « Retirer des favoris ») | épingle, marque-page | vu par la personne seule ; ne change rien au projet ; ce n'est pas un état du projet (T9) |
| Derniers projets ouverts | **Récents** (« Vider les récents ») | historique | « historique » reste la trace des actions d'un projet (T9) |
| Trouver un projet dans la page Projets | **Chercher un projet** | filtrer | cherche le nom et le code du projet ; distinct de « Rechercher » (T9) |
| Recherche dans tout l'espace | **Rechercher** (bouton de la barre de gauche ; Ctrl + K) | recherche globale, requête | cherche projets, cartes, réunions et commentaires ; distinct de « Chercher un projet » et du filtre d'une vue ; « recherche globale » reste un nom de chantier (T10) |
| Limiter ce qu'un tableau montre | **filtre** | recherche | le filtre d'une vue ne cherche pas dans les autres projets (TL3) |
