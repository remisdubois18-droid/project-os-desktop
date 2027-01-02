# Registre des décisions — version 0.1

Ce registre évite de transformer une ancienne proposition en exigence confirmée. Les décisions ci-dessous proviennent des arbitrages exprimés dans la conversation ; les choix d'implémentation restent à instruire.

> **Index (D-381).** Chaque ligne donne l'identifiant, le début de la décision et un lien vers son détail dans
> `docs/decisions/`, recopié tel quel. Pour une nouvelle décision : ajoutez sa ligne complète ici, puis lancez
> `node scripts/docs/decouper-decisions.mjs`, qui range le détail et raccourcit la ligne ; `npm run lint:docs` (lancé
> par les vérifications GitHub) refuse une ligne de plus de 1 000 caractères.
>
> **Sur la branche `version-2`** (mode équipe et fonctions nouvelles), chaque chantier écrit seulement
> `docs/decisions/D-<numéro>.md`, sans toucher à ce fichier : la coordination de la branche ajoute la ligne d'index.
> Dix chantiers qui ajoutent une ligne au même endroit se gêneraient à chaque fusion.

## Décisions de produit confirmées

Les premières décisions confirmées (D-01 à D-356), les arbitrages du 13 au 25 octobre 2026 et les décisions de décembre 2026
jusqu'à D-512 sont rangés, tels quels, dans
[decisions/REGISTRE_ANCIEN.md](decisions/REGISTRE_ANCIEN.md) ; les décisions D-513 à D-815 dans
[decisions/REGISTRE_ANCIEN_2.md](decisions/REGISTRE_ANCIEN_2.md). Le tableau continue sous « Recadrage du propriétaire ».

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

Voir Questions ouvertes (archivé : `git show 934b5fc74:docs/OPEN_QUESTIONS.md`). Toute nouvelle décision doit préciser sa date, sa motivation, ses conséquences et les alternatives examinées. Une proposition technique n'est pas validée par sa simple présence dans ce dépôt.



## Décisions depuis le recadrage

### Recadrage du propriétaire (2026-10-25)

Détail et lecture de la coordination : `git show 934b5fc74:docs/revue/RECADRAGE_2026-10-25.md`. Réponses mot pour mot dans ce fichier (RC-1 à RC-7).
En bref : arrêt général maintenu ; grille des droits, équipe complète (SD) et connecteurs par familles (CF) en pause ; droits réduits
aux chefs de projet (relais en modification ou lecture) et au PMO ou à la DSI en lecture ; ProjectOS prépare la communication à
copier-coller au lieu de diffuser ; accès à ses projets depuis n'importe quel PC avec son compte.
| D-816 | Un document créé d’office par la méthode reçoit tout de suite son fichier, tiré du modèle rattaché | Demande du propriétaire de lancer la suite, détails choisis par la session, réversibles, 2026-12-29. [détail](decisions/D-816.md) |
| D-817 | Un montant changé après l’accord d’une commande ou d’une facture redemande l’accord | Demande du propriétaire de lancer la suite, détails choisis par la session, réversibles, 2026-12-29. [détail](decisions/D-817.md) |
| D-818 | Une facture se paie en une ou plusieurs fois, chaque paiement compte à sa date | Demande du propriétaire de lancer la suite, détails choisis par la session, réversibles, 2026-12-29. [détail](decisions/D-818.md) |
| D-819 | Les étapes d’un déroulé sont dans « Ma journée » et les rappels ; un déroulé se prépare depuis une vague | Demande du propriétaire de lancer la suite, détails choisis par la session, réversibles, 2026-12-29. [détail](decisions/D-819.md) |
| D-820 | Une salle ou un matériel se réserve à plusieurs dates en une fois, ou pour toute une série de réunions | Demande du propriétaire de lancer la suite, détails choisis par la session, réversibles, 2026-12-29. [détail](decisions/D-820.md) |
| D-821 | Une réservation suit sa réunion quand celle-ci change de jour ou d’heures, et s’annule avec elle | Demande du propriétaire de lancer la suite, détails choisis par la session, réversibles, 2026-12-29. [détail](decisions/D-821.md) |
| D-822 | « Rappels » prévient la personne quand une de ses réservations à venir est en conflit | Demande du propriétaire de lancer la suite, détails choisis par la session, réversibles, 2026-12-29. [détail](decisions/D-822.md) |
| D-830 | La recherche générale trouve aussi les fournisseurs, les salles, le matériel et les déroulés | Demande du propriétaire (terminer la 0.10.6 au plus vite), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-830.md) |
| D-831 | Un fournisseur, une salle ou un déroulé trouvé s'ouvre à sa place | Demande du propriétaire (terminer la 0.10.6 au plus vite), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-831.md) |
| D-832 | Une étape de déroulé qui approche s’annonce à son responsable, à l’écran et par une notification du poste | Choix du propriétaire (« Oui » à la proposition du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-832.md) |
| D-833 | Un déroulé pas encore lancé suit sa vague de déploiement quand elle change de date | Choix du propriétaire (« Oui » à la proposition du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-833.md) |
| D-840 | Après une coupure de courant, un Espace de travail dont la marque « ouvert » ne se lit plus se reprend depuis l’accueil | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-840.md) |
| D-841 | « Supprimer définitivement » finit toujours par retirer les fichiers de l’élément, même après un arrêt ou s’ils sont retenus | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-841.md) |
| D-842 | Un geste confirmé à l’écran ne se perd plus lors d’une coupure de courant | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-842.md) |
| D-843 | La base d’un Espace de travail ouvert ne porte que les règles automatiques de l’application | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-843.md) |
| D-844 | Un fichier abîmé du poste, une base vide ou un disque plein ne laissent plus la personne sans issue | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-844.md) |
| D-845 | Ce qui a été masqué une fois dans une conversation le reste jusqu’à sa fin | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-845.md) |
| D-846 | Les noms et les montants de toutes les rubriques sont reconnus avant un envoi à une IA | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-846.md) |
| D-847 | Une donnée est reconnue quels que soient les signes avec lesquels elle est écrite | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-847.md) |
| D-848 | Une réponse d’assistant douteuse est signalée, ou n’est pas reprise | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-848.md) |
| D-849 | Le code de ChatGPT ne vaut que pour une ouverture de Project OS | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-849.md) |
| D-850 | Un événement d’agenda qui ne se lit pas ne bloque plus les autres | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-850.md) |
| D-851 | Un texte venu d’ailleurs se lit comme il est écrit, sans signe caché | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-851.md) |
| D-852 | Des messages conformes, des adresses possibles, un enregistrement compté une seule fois | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-852.md) |
| D-853 | L’import reconnaît une colonne d’abord par son nom exact | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-853.md) |
| D-854 | L’archive dit ce qu’elle laisse, et une connexion abîmée se refuse clairement | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-854.md) |
| D-855 | L'annuaire des fournisseurs, dans une équipe, se modifie seulement par qui a accès aux achats, et la fiche dit qui l'a changée | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-855.md) |
| D-856 | Une ligne du Journal que l'application relit comme une vérité demande la Modification sur la rubrique de l'élément qu'elle cite | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-856.md) |
| D-857 | Une réservation suit l'identité stable de la personne qui l'a faite, pas son nom affiché | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-857.md) |
| D-858 | Une colonne qui nomme une personne ne porte jamais le nom d'un autre membre quand elle est écrite | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-858.md) |
| D-859 | Noms de personne plus sûrs, et une nouvelle entrée qui ne se bloque plus sur un fichier d'échange abîmé | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-859.md) |
| D-860 | Une copie repart sans ce qui est déjà arrivé : accord donné, paiement, étape faite, matériel remis | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-860.md) |
| D-861 | Les déroulés et les réservations suivent leur élément, ou sont nommés comme laissés | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-861.md) |
| D-862 | Un déroulé suit l'opération qu'il prépare quand elle est reportée, et se tait quand elle est annulée | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-862.md) |
| D-863 | Une seule règle de retard pour une ligne de déploiement, et un seul compte des jours restants | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-863.md) |
| D-864 | Une vague qui change de date, ou qui se termine, dit ce que deviennent ses lignes | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-864.md) |
| D-865 | La valeur acquise calcule le prévu sur une référence du planning | Choix du propriétaire (« Tout corriger » sur l’audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-865.md) |
| D-866 | Un avenant ou un marché pas encore signé ne compte pas comme signé, et une facture payée va jusqu’au bout | Choix du propriétaire (« Tout corriger » sur l’audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-866.md) |
| D-867 | L’argent à demander et le coût d’une demande vont à leur place | Choix du propriétaire (« Tout corriger » sur l’audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-867.md) |
| D-868 | Dates cohérentes : fin après début, sprints qui se croisent, échéance un jour de travail | Choix du propriétaire (« Tout corriger » sur l’audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-868.md) |
| D-869 | Le compte rendu donne le statut d’une décision que le registre ne dit pas encore prise | Choix du propriétaire (« Tout corriger » sur l’audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-869.md) |
| D-870 | La recette du Cycle en V et de la Méthode par phases montre les exigences, leurs essais et leurs résultats | Choix du propriétaire (« Tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-870.md) |
| D-871 | Chaque méthode fournie qui suit des échéances montre « En retard » au tableau de bord | Choix du propriétaire (« Tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-871.md) |
| D-872 | « Équipes d’équipes agiles » distingue « Dépendances entre équipes » et « Dépendances » | Choix du propriétaire (« Tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-872.md) |
| D-873 | L’achat et les travaux suivent la remise et la réception, et une fin ne précède plus son début | Choix du propriétaire (« Tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-873.md) |
| D-875 | Une règle « est ajouté » agit : l’élément visé est absent au départ du projet | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-875.md) |
| D-876 | Les champs calculés comptent comme le tableur, au centime près | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-876.md) |
| D-877 | Des noms qui se distinguent, et un choix retiré qui n’efface que lui | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-877.md) |
| D-878 | Les trois écarts rares des calculs d’un classeur produit | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-878.md) |
| D-880 | Un fichier abîmé ne devient pas la version en cours d’un document ; la page propose de le rétablir | Choix du propriétaire (« Tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-880.md) |
| D-881 | Toute ancienne version d’un document se reprend comme version en cours, sans rien effacer | Choix du propriétaire (« Tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-881.md) |
| D-882 | Une donnée vide s’écrit « À compléter », rien ou un tiret, au choix ; rien d’office dans une liste ou un en-tête | Choix du propriétaire (« Tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-882.md) |
| D-883 | Un long tableau généré répète ses titres sur chaque page, dans Word et dans Excel | Choix du propriétaire (« Tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-883.md) |
| D-884 | L’export Visio d’un schéma garde les formes, les places, les couleurs et les couloirs | Choix du propriétaire (« Tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-884.md) |
| D-890 | Quand un membre annule la réservation d'un autre, l'auteur de la réservation en est prévenu | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-890.md) |
| D-891 | Une réservation portant sur une salle ou un matériel mis hors service est signalée à son auteur | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-891.md) |
| D-892 | Quand deux fiches fournisseurs finissent par porter le même nom, l'écran propose de les réunir, sans le faire de lui-même | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-892.md) |
| D-893 | En équipe, poser la marque « échéance déjà traitée » ou « heure déjà passée » d’un automatisme demande les mêmes droits que de le déclencher : la Modification de tout ce que l’automatisme écrit, et le Pilotage s’il envoie un message | Choix du propriétaire (« tout corriger », audit du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-893.md) |
| D-895 | L’export du Journal en CSV laisse l’application répondre et s’annule | Correction de l’audit de vitesse du 29/12 lancée par la coordination, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-895.md) |
| D-896 | Une écriture, puis l’écran affiché, passent avant les lectures qui attendent | Correction de l’audit de vitesse du 29/12 lancée par la coordination, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-896.md) |
| D-897 | La rubrique « Temps » affiche ses longues listes par tranches de 200 | Correction de l’audit de vitesse du 29/12 lancée par la coordination, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-897.md) |
| D-898 | « Déploiement » s’ouvre sur ses premières vagues ; les vagues finies et les suivantes sont repliées | Correction de l’audit de vitesse du 29/12 lancée par la coordination, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-898.md) |
| D-910 | Dans le Studio, toute liste se range à la souris, par une poignée | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-910.md) |
| D-911 | La fiche d’un élément et celle du projet se composent à la souris, sur la fiche elle-même | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-911.md) |
| D-912 | Une vue se montre pendant qu’on la règle, avec des lignes d’exemple | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-912.md) |
| D-913 | Un nom se change sur place, d’un double-clic ou avec F2 | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-913.md) |
| D-914 | Champ, type, vue, document, réunion et validation se copient d’un bouton | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-914.md) |
| D-915 | Un champ s’ajoute depuis la fiche d’un élément ou celle du projet, sans passer par le Studio | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-915.md) |
| D-920 | Le filtre d’un projet porte sur toutes les informations, avec « et » ou « ou » entre les conditions | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-920.md) |
| D-921 | Une vue enregistrée d’une liste ou de la galerie garde aussi le filtre | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-921.md) |
| D-922 | « Toutes les tâches » a un affichage en liste, à trier et à corriger sur place | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-922.md) |
| D-923 | La liste de « Toutes les tâches » a ses propres vues enregistrées | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-923.md) |
| D-930 | Un fichier glissé dans l’application est un contenu reçu de l’extérieur | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-930.md) |
| D-931 | Un courriel déposé se lit : objet, expéditeur, date, texte et pièces jointes | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-931.md) |
| D-932 | Un dépôt peut devenir une tâche avec date, responsable et pièces | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-932.md) |
| D-940 | Dans le Gantt, vingt gestes s’annulent et se rétablissent | Choix du propriétaire (audit de marché du 29/12, MA-10), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-940.md) |
| D-941 | Chacun choisit les colonnes du tableau du planning | Choix du propriétaire (audit de marché du 29/12, MA-11), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-941.md) |
| D-942 | Plusieurs barres du Gantt se déplacent d’un seul geste | Choix du propriétaire (audit de marché du 29/12, MA-10), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-942.md) |
| D-943 | Le Gantt s’imprime en PDF avec ses dépendances, son chemin critique et sa référence | Choix du propriétaire (audit de marché du 29/12, MA-12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-943.md) |
| D-944 | « Vérifier le planning » dit ce qui le fragilise | Choix du propriétaire (audit de marché du 29/12, MA-12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-944.md) |
| D-945 | Les lignes du planning se rangent et se décalent | Choix du propriétaire (audit de marché du 29/12, MA-10), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-945.md) |
| D-950 | Une campagne de recette se déroule : ses tests passent l’un après l’autre dans une seule fenêtre | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-950.md) |
| D-951 | Un test en échec propose son anomalie déjà remplie | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-951.md) |
| D-960 | Dans un schéma, plusieurs formes se choisissent, se copient, s’alignent et se suppriment ensemble | Demande du propriétaire (améliorations du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-960.md) |
| D-961 | Une procédure se dessine avec une palette à glisser, un « + » qui crée la suite et un texte écrit sur la flèche | Demande du propriétaire (améliorations du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-961.md) |
| D-962 | Un contrôle signale les étapes oubliées d’une procédure | Demande du propriétaire (améliorations du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-962.md) |
| D-963 | Une procédure se crée depuis un tableau d’étapes collé | Demande du propriétaire (améliorations du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-963.md) |
| D-970 | Une question d’un formulaire ou d’un sondage se pose selon la réponse à une autre | Choix du propriétaire (améliorations du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-970.md) |
| D-971 | La page d’un formulaire et les questions d’un sondage se montrent avant l’envoi | Choix du propriétaire (améliorations du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-971.md) |
| D-972 | Les questions se déplacent à la souris | Choix du propriétaire (améliorations du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-972.md) |
| D-973 | La page d’un formulaire garde les réponses en cours quand on la recharge | Choix du propriétaire (améliorations du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-973.md) |
| D-980 | Un automatisme s’essaie avant d’agir : il est joué pour de vrai, puis tout est annulé | Choix du propriétaire (« lance tous les chantiers », 29/12, chantier 8), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-980.md) |
| D-981 | Un nouvel automatisme peut s’enregistrer sans être actif | Choix du propriétaire (« lance tous les chantiers », 29/12, chantier 8), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-981.md) |
| D-982 | Le relevé dit quelle partie a joué, et la liste signale deux automatismes qui semblent s’enchaîner | Choix du propriétaire (« lance tous les chantiers », 29/12, chantier 8), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-982.md) |
| D-990 | « Nouveau projet » demande quel est le projet, avant la méthode | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-990.md) |
| D-991 | Les modèles de projet se choisissent dans « Nouveau projet », sous leur type | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-991.md) |
| D-992 | Un modèle se compose sur un planning : barres à glisser, durée au bord droit, titres tapés l’un après l’autre | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-992.md) |
| D-993 | Un enchaînement se dessine en tirant le rond d’une barre jusqu’à une autre ligne | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-993.md) |
| D-994 | Un modèle de projet reprend les réunions | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-994.md) |
| D-995 | Un modèle de projet reprend les automatismes | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-995.md) |
| D-1000 | Dans la liste d’un projet, un bloc de cases se choisit comme dans un tableur | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1000.md) |
| D-1001 | Un tableau copié d’un tableur se colle sur des lignes existantes | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1001.md) |
| D-1002 | La première ligne d’un bloc se recopie vers le bas | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1002.md) |
| D-1010 | Projet interdit aux IA en ligne, d’une case dans sa fiche | Chantier demandé par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1010.md) |
| D-1011 | Ce qui part et ce qui est masqué se voit à chaque question | Chantier demandé par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1011.md) |
| D-1012 | Mots toujours masqués, choisis par projet | Chantier demandé par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1012.md) |
| D-1013 | Une réponse de l’IA est comparée aux éléments qu’elle cite | Chantier demandé par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1013.md) |
| D-1014 | Un automatisme se décrit en une phrase, l’IA le propose, la personne le règle | Choix du propriétaire (améliorations du 29/12, MA-34), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1014.md) |
| D-1015 | Un formulaire se décrit en une phrase, l’IA le propose, la personne le corrige | Choix du propriétaire (améliorations du 29/12, MA-34), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1015.md) |
| D-1016 | Les encarts d’un rapport se décrivent en une phrase, la personne garde ceux qu’elle veut | Choix du propriétaire (améliorations du 29/12, MA-34), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1016.md) |
| D-1020 | Un seul tableau dit si chaque connexion marche, depuis quand, et quoi faire sinon | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1020.md) |
| D-1021 | Un élément illisible n’arrête plus la lecture des autres, dans un fichier d’agenda, un outil ou un agenda relié | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1021.md) |
| D-1022 | « M’envoyer un courriel de test » vérifie l’envoi avant le premier vrai message | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1022.md) |
| D-1023 | Project OS prévient qu’un agenda ou un outil relié a changé, sans rien appliquer | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1023.md) |
| D-1030 | Un commentaire commencé se retrouve après un arrêt | Choix du propriétaire (« lance tous les chantiers », 29/12, chantier 13), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1030.md) |
| D-1031 | Une pièce jointe retirée passe par la corbeille | Choix du propriétaire (« lance tous les chantiers », 29/12, chantier 13), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1031.md) |
| D-1032 | Une sauvegarde se fait et se dit incomplète, au lieu d’être refusée, quand une pièce manque | Choix du propriétaire (« lance tous les chantiers », 29/12, chantier 13), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1032.md) |
| D-1033 | Un essai de coupure de courant se rejoue d’une commande | Choix du propriétaire (« lance tous les chantiers », 29/12, chantier 13), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1033.md) |
| D-1040 | En équipe, une trace d'exécution d'un automatisme de tableau Kanban demande les mêmes droits que d'exécuter cet automatisme | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1040.md) |
| D-1041 | « Fournisseurs et marchés » et « Matériel et salles » ont un journal commun : qui a changé quoi, et quand, dans toute l'équipe | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1041.md) |
| D-1042 | Un administrateur de l'équipe lit l'état du dossier partagé : envois abîmés, ordinateurs muets, taille et qui occupe la place | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1042.md) |
| D-1043 | Une ancienne version de document que chacun a reçue quitte le dossier de l'équipe trente jours plus tard | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1043.md) |
| D-1050 | Essayer une variante du planning, comparer, reprendre un choix | Choix du propriétaire (audit de marché du 29/12, MA-18), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1050.md) |
| D-1051 | Chance de tenir la date de fin | Choix du propriétaire (audit de marché du 29/12, MA-19), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1051.md) |
| D-1052 | Charge sous le Gantt, lissage et essai entre projets | Choix du propriétaire (audit de marché du 29/12, MA-20), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1052.md) |
| D-1053 | Jalons qui glissent, valeur acquise à une date passée | Choix du propriétaire (audit de marché du 29/12, MA-21), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1053.md) |
| D-1060 | Un objectif du portefeuille peut avancer tout seul, avec ses projets | Améliorations du 29/12 lancées par le propriétaire (chantier 16), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1060.md) |
| D-1061 | Un objectif dit le gain prévu, et note le gain obtenu | Améliorations du 29/12 lancées par le propriétaire (chantier 16), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1061.md) |
| D-1062 | Le portefeuille garde les périodes où l’on ne met rien en production | Améliorations du 29/12 lancées par le propriétaire (chantier 16), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1062.md) |
| D-1063 | Une vue réunit les mises en production à venir de tous les projets | Améliorations du 29/12 lancées par le propriétaire (chantier 16), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1063.md) |
| D-1064 | Deux mises en production au même moment se signalent, ainsi qu’une période interdite | Améliorations du 29/12 lancées par le propriétaire (chantier 16), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1064.md) |
| D-1065 | Une version a une fin prévue, à la vitesse de l’équipe, absences comptées | Améliorations du 29/12 lancées par le propriétaire (chantier 16), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1065.md) |
| D-1066 | Ce qui entre ou sort en cours de route d’un sprint ou d’une version se voit | Améliorations du 29/12 lancées par le propriétaire (chantier 16), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1066.md) |
| D-1070 | La salle se choisit et se réserve dès la planification d’une réunion | Choix de la session, réversible, chantier demandé par le propriétaire, 2026-12-29. [détail](decisions/D-1070.md) |
| D-1071 | Les notes de réunion ont des listes et des cases, et s’enregistrent seules | Choix de la session, réversible, chantier demandé par le propriétaire, 2026-12-29. [détail](decisions/D-1071.md) |
| D-1072 | Une page à lire avant la réunion, en PDF | Choix de la session, réversible, chantier demandé par le propriétaire, 2026-12-29. [détail](decisions/D-1072.md) |
| D-1073 | Les voix d’un enregistrement se séparent sur l’ordinateur, la personne donne les noms | Choix de la session, réversible, chantier demandé par le propriétaire, 2026-12-29. [détail](decisions/D-1073.md) |
| D-1074 | La recherche générale trouve ce qui s’est dit et ouvre le passage | Choix de la session, réversible, chantier demandé par le propriétaire, 2026-12-29. [détail](decisions/D-1074.md) |
| D-1075 | Une vidéo .mp4 s’importe et se transcrit | Choix de la session, réversible, chantier demandé par le propriétaire, 2026-12-29. [détail](decisions/D-1075.md) |
| D-1076 | Les réserves se notent en cliquant sur le plan | Choix de la session, réversible, chantier demandé par le propriétaire, 2026-12-29. [détail](decisions/D-1076.md) |
| D-1077 | Une visite a des points conformes ou non conformes | Choix de la session, réversible, chantier demandé par le propriétaire, 2026-12-29. [détail](decisions/D-1077.md) |
| D-1078 | Les photos d’une visite s’ajoutent en une fois | Choix de la session, réversible, chantier demandé par le propriétaire, 2026-12-29. [détail](decisions/D-1078.md) |
| D-1080 | Dans une page, « @ » cite une fiche du projet : tâche, risque, jalon, livrable ou tout autre élément | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1080.md) |
| D-1081 | La fiche d'un élément montre « Cité dans » : les pages du projet qui la citent par « @ » | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1081.md) |
| D-1082 | Une page de suivi pour une personne qui n'a pas Project OS : un fichier `.html` à ouvrir dans un navigateur, récrit au même endroit d'un geste | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1082.md) |
| D-1083 | Un document d'un projet peut se montrer dans la page Documents de tous les projets, sous « Communs à tous les projets » | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1083.md) |
| D-1084 | Le texte des images et des PDF scannés se trouve par la recherche | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1084.md) |
| D-1085 | La page **Charte** la donne d'un coup à tous les modèles déjà écrits dans Project OS | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1085.md) |
| D-1086 | Tout élément du tableau blanc accepte plusieurs lignes, comme les notes : formes et textes libres compris | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1086.md) |
| D-1087 | Pendant qu'un document se met en pages (visionneuse, aperçu d'un modèle, aperçu fidèle, export en PDF), l'écran dit depuis quand et jusqu'à quand | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1087.md) |
| D-1090 | Une formule s’écrit comme dans un tableur, ou se construit avec des listes | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1090.md) |
| D-1091 | Un projet revient à la version d’avant de sa méthode même s’il a été modifié depuis | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1091.md) |
| D-1092 | Des couleurs selon une condition, choisies par chaque personne, les mêmes dans la liste, le Kanban, le Planning et le Calendrier | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1092.md) |
| D-1093 | Une liste fait le total de ses colonnes de nombres, à son pied et pour chaque groupe | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1093.md) |
| D-1100 | Le plan du jour dit le temps libre qui reste | Choix du propriétaire (chantier « Au quotidien », 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1100.md) |
| D-1101 | « Faire le point sur la semaine » réunit ce qui est fait, en retard et à venir | Choix du propriétaire (chantier « Au quotidien », 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1101.md) |
| D-1102 | Un projet d’exemple s’ouvre puis s’efface pour de bon | Choix du propriétaire (chantier « Au quotidien », 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1102.md) |
| D-1103 | La personne choisit des rubriques favorites, en haut du menu | Choix du propriétaire (chantier « Au quotidien », 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1103.md) |
| D-1104 | Une tâche se dicte, lue par l’ordinateur seul | Choix du propriétaire (chantier « Au quotidien », 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1104.md) |
| D-1105 | Une fiche se suit et a un lien à copier | Choix du propriétaire (chantier « Au quotidien », 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1105.md) |
| D-1106 | L’icône de la barre des tâches propose trois gestes | Choix du propriétaire (chantier « Au quotidien », 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1106.md) |
| D-1107 | « Tous les lundis » se comprend dans l’ajout rapide | Choix du propriétaire (chantier « Au quotidien », 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1107.md) |
| D-1108 | Les premiers pas durent plus longtemps, les fiches de création sont plus courtes | Choix du propriétaire (chantier « Au quotidien », 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1108.md) |
| D-1109 | « Annuler » et « Rétablir » valent dans tous les éditeurs où l’on compose | Choix du propriétaire (chantier « Au quotidien », 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1109.md) |
| D-1110 | Un événement a sa rubrique « Invités et programme » | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1110.md) |
| D-1111 | Le programme d’un événement se lit dans une grille, une colonne par salle | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1111.md) |
| D-1112 | Les invités sont des données personnelles : leur nom reste dans leur champ | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1112.md) |
| D-1113 | Une convocation ou une invitation part une personne à la fois | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1113.md) |
| D-1114 | Une session de formation se convoque depuis « Formations » | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1114.md) |
| D-1115 | La fiche du projet liste ce qui reste à faire avant la clôture | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1115.md) |
| D-1116 | Une exigence peut demander plusieurs preuves | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1116.md) |
| D-1120 | Sauvegarder, restaurer et contrôler une grosse base se fait dans un programme à part | Chantier 22 lancé par la coordination, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1120.md) |
| D-1121 | Le contrôle du Journal rend la main à l’application pendant qu’il lit | Chantier 22 lancé par la coordination, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1121.md) |
| D-1122 | Les longues listes s’affichent par tranches de 200 ; les alertes d’achats se regroupent par sujet | Chantier 22 lancé par la coordination, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1122.md) |
| D-1123 | Chaque écran a un seuil de vitesse, contrôlé à la demande sur un gros espace | Chantier 22 lancé par la coordination, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1123.md) |
| D-1124 | Un projet de 5 000 éléments ou plus conseille de le clôturer, puis de l’archiver | Chantier 22 lancé par la coordination, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1124.md) |
| D-1125 | La signature Windows se fait sur le poste du propriétaire, sur l’installateur fabriqué par GitHub | Chantier 22 lancé par la coordination, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1125.md) |
| D-1130 | « Emporter ma journée » écrit une page à relire sur un téléphone, sans réseau | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1130.md) |
| D-1131 | « Noter avec un téléphone… » : une page à remplir pendant une visite, dont les notes reviennent dans le projet après relecture | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1131.md) |
| D-1140 | Claude et ChatGPT proposent des changements, la personne accepte chacun | Chantier demandé par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1140.md) |
| D-1141 | Une demande déposée reste sur le poste jusqu’à l’acceptation | Chantier demandé par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1141.md) |
| D-1142 | Proposer n’apprend rien de plus à l’application que lire | Chantier demandé par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1142.md) |
| D-1150 | La TVA se règle par projet : suivre en HT, en TTC, ou ne pas la gérer | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1150.md) |
| D-1151 | Un montant écrit n’est jamais réécrit : il se convertit à la lecture | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1151.md) |
| D-1152 | Une fiche peut dire autre chose que le projet | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1152.md) |
| D-1153 | Une facture se paie et un accord se donne en TTC | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1153.md) |
| D-1154 | L’argent à recevoir et les risques n’ont pas de TVA à eux | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1154.md) |
| D-1160 | « Annuler » et « Rétablir » valent aussi dans les modèles Word, Excel et PowerPoint | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1160.md) |
| D-1161 | Dans un modèle Word, la page, l’allure et l’en-tête se défont à leur rang parmi le texte | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1161.md) |
| D-1162 | Un modèle de message se défait ligne par ligne | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1162.md) |
| D-1165 | « Toutes les tâches » a ses propres couleurs selon une condition, les mêmes dans la liste, le Kanban, le calendrier et le planning communs | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1165.md) |
| D-1166 | La liste de « Toutes les tâches » fait le total de ses colonnes de nombres, à son pied et pour chaque groupe | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1166.md) |
| D-1167 | Le total d’une colonne de montants compte en HT ou en TTC, comme le budget du projet | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1167.md) |
| D-1168 | L’export d’une vue emporte les couleurs et les totaux de l’écran | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1168.md) |
| D-1169 | Exportée depuis son affichage en liste, « Toutes les tâches » donne la liste de l’écran | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1169.md) |
| D-1170 | Objectifs, gains, périodes interdites et types comptés : communs aux administrateurs de l’équipe | Petits restes du 29/12 lancés par le propriétaire (reste 28), forme choisie par la session, réversible, 2026-12-30. [détail](decisions/D-1170.md) |
| D-1175 | Une flèche d’un schéma se trace droite ou à angle droit, à l’écran comme dans les exports | Demande du propriétaire (petits restes du 29/12), forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1175.md) |
| D-1180 | Une image du guide peut venir de l’essai qui prouve la fonction, et le total des images va jusqu’à 4 Mio | Améliorations du 29/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-29. [détail](decisions/D-1180.md) |
| D-1185 | Le menu d’un projet montre d’abord les rubriques courantes ; « Voir N de plus » ouvre les autres | Demande du propriétaire (simplifier par scénarios), forme choisie par la session, réversible, 2026-12-30. [détail](decisions/D-1185.md) |
| D-1186 | Dans la fiche d’un élément, une partie vide est repliée sur son titre | Demande du propriétaire (simplifier par scénarios), forme choisie par la session, réversible, 2026-12-30. [détail](decisions/D-1186.md) |
| D-1187 | Ce qui n’a encore rien à montrer ne prend pas de place : RAID, matrice, encarts du tableau de bord | Demande du propriétaire (simplifier par scénarios), forme choisie par la session, réversible, 2026-12-30. [détail](decisions/D-1187.md) |
| D-1188 | Fiche projet : les réglages rares sont sous « Autres réglages du projet » | Demande du propriétaire (simplifier par scénarios), forme choisie par la session, réversible, 2026-12-30. [détail](decisions/D-1188.md) |
| D-1189 | La question « Où garder une copie ? » tient d’abord en une phrase | Demande du propriétaire (simplifier par scénarios), forme choisie par la session, réversible, 2026-12-30. [détail](decisions/D-1189.md) |
| D-1200 | Une connexion (fichier partagé ou serveur) n’est contactée qu’après avoir été enregistrée sur cet ordinateur | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1200.md) |
| D-1201 | Le relevé des noms du Journal, dans une copie sans noms, se fait en un temps qui suit la longueur du texte | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1201.md) |
| D-1205 | Les notes d'une réunion écrites par plusieurs personnes en même temps gardent les phrases de chacune | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1205.md) |
| D-1206 | Tous les ordinateurs d'une équipe montrent le même contenu, même quand Project OS change de version entre deux envois | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1206.md) |
| D-1207 | Dans une équipe, un administrateur choisit qui tient l'annuaire des fournisseurs, et ceux qui suivent des achats sont prévenus de chaque changement | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1207.md) |
| D-1208 | Dans un projet partagé, une ligne du Journal demande le droit du geste qu'elle raconte | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1208.md) |
| D-1209 | Le Journal des choses communes reste dans l'ordre des faits, même quand l'horloge d'un ordinateur retarde | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1209.md) |
| D-1210 | Les réservations faites avant l'équipe restent à leur auteur, qui peut les montrer. L'avis d'annulation dit toujours l'état réel | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1210.md) |
| D-1211 | Prendre un nom que porte déjà un autre membre de l'équipe se fait en le sachant | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1211.md) |
| D-1212 | Une heure ou une durée illisible n'entre pas dans un déroulé partagé, et n'arrête pas les étapes du jour | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1212.md) |
| D-1213 | Un envoi abîmé après coup dans le dossier partagé se remet tout seul, et l'état du dossier dit ce qui a vraiment été relu | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1213.md) |
| D-1214 | Une même réponse de formulaire classée par deux personnes avant d'échanger se dit, et ses deux fiches se fusionnent | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1214.md) |
| D-1215 | Un avoir s’ajoute sur la facture qu’il corrige et vient en moins dans les achats et le budget | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1215.md) |
| D-1216 | Avec la TVA gérée, un écart d’un centime dû à l’arrondi n’est plus un dépassement | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1216.md) |
| D-1217 | Un élément déplacé vers un autre projet garde ses paiements et sa TVA | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1217.md) |
| D-1218 | La valeur acquise compte chaque paiement le jour où il est fait | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1218.md) |
| D-1219 | Une facture payée sans ligne de budget prend celle de sa commande, sinon le budget la signale | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1219.md) |
| D-1220 | Programmes et choix selon le budget disent les projets en HT et en TTC | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1220.md) |
| D-1221 | Un paiement, une livraison ou une retenue rendue ne se date plus d’un jour à venir | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1221.md) |
| D-1222 | Dupliquer un projet laisse ses factures de côté, sauf si la personne les coche | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1222.md) |
| D-1223 | Montants lus partout de la même façon, paiements lisibles, bonne devise dans les fichiers | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1223.md) |
| D-1225 | « Ma journée » montre tout ce qui est ouvert au nom de la personne, avec ou sans échéance | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1225.md) |
| D-1226 | Une mise en production ou une session de formation de plusieurs jours compte jusqu'à son dernier jour | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1226.md) |
| D-1227 | Une copie repart aussi sans les faits saisis à la main : motif d'une décision, résultat d'un test, bilan, constat, date réelle | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1227.md) |
| D-1228 | Un modèle de projet garde ce que le projet avait, et prévient quand il commence avant le premier jour | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1228.md) |
| D-1229 | L'échéance montrée d'un site à déployer est celle de sa prochaine étape, partout | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1229.md) |
| D-1230 | Un élément déplacé, fusionné ou répété garde le partage du travail et ce que la personne y a posé pour elle | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1230.md) |
| D-1231 | Une échéance ou une fin placée avant le début est refusée aussi dans le Tableau libre, le Kanban et le Management de projet | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1231.md) |
| D-1232 | Dans un projet en Cycle en V, on prépare une campagne, on déroule ses tests un par un, et chaque cas de test prend le résultat noté | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1232.md) |
| D-1235 | Le plan d’une référence se calcule avec les éléments et l’arbre de la référence, jamais avec la liste d’aujourd’hui | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1235.md) |
| D-1236 | L’import d’un planning Microsoft Project donne aux jalons leur propre type, laisse de côté les tâches désactivées et annonce les demi-journées | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1236.md) |
| D-1237 | Un lien posé sur une tâche découpée compte partout comme dans le Gantt, et un choix partiel qui ne tient plus une dépendance le dit avant d’être écrit | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1237.md) |
| D-1238 | Une date imposée réduit la marge comme une date limite, et une opportunité sans tâche liée compte dans la chance de tenir la date | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1238.md) |
| D-1239 | Le fichier envoyé à Microsoft Project porte les jours de travail de l'équipe (audit du 30/12/2026, PL-05) | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1239.md) |
| D-1240 | Une fermeture ou un congé ajouté après coup ne raccourcit plus une tâche en silence (audit du 30/12/2026, PL-07) | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1240.md) |
| D-1241 | Le Gantt d'un planning de 3 000 tâches s'ouvre en deux à trois secondes (audit du 30/12/2026, PL-09 et VIT-17) | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1241.md) |
| D-1242 | Trois écrans du planning et du portefeuille disent enfin ce qu'ils taisaient (audit du 30/12/2026, PL-13, PL-14 et PL-15) | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1242.md) |
| D-1245 | Demande d’accès : une fiche qui décrit la personne est rendue entière, avec ses paroles, même si elle n’est pas dans la liste | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1245.md) |
| D-1246 | Un son ou une transcription se supprime sans attendre la durée de conservation ; le son se copie dans un fichier | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1246.md) |
| D-1247 | La notice aux participants dit aussi la base légale, les droits et la durée de conservation réellement réglée | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1247.md) |
| D-1248 | Modèles RGPD : une seule page du guide, ouverte aussi depuis « Durées de conservation » | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1248.md) |
| D-1249 | Un fichier produit qui reprend du texte écrit par une IA porte une marque dans ses propriétés | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1249.md) |
| D-1250 | L’installateur construit est ouvert et refusé s’il contient un module non déclaré ; les avis des modules et des dictionnaires sont livrés | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1250.md) |
| D-1251 | Son des réunions : 6 mois proposés, comptés à partir du compte rendu publié ; sans compte rendu, à partir de l’ajout | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1251.md) |
| D-1252 | Licence de Project OS : tous droits réservés, dans le dépôt et dans l’application ; les logiciels libres gardent la leur | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1252.md) |
| D-1255 | La transcription en ligne suit les modèles et la limite de chaque service | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1255.md) |
| D-1256 | La page « Ma journée » reprend les réunions de l’écran, avec leur lieu et l’heure d’ici | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1256.md) |
| D-1257 | La page de visite ouverte deux fois ne perd plus de notes | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1257.md) |
| D-1258 | Un enregistrement coupé est annoncé à la réouverture | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1258.md) |
| D-1259 | Une visite notée au téléphone se marque comme faite, et une date de levée trop ancienne est signalée | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1259.md) |
| D-1260 | Programme et accueil : horaires, croisements et recherche plus justes | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1260.md) |
| D-1261 | Notes de réunion : « Annuler », copie de secours et lien d’accès | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1261.md) |
| D-1265 | Avant un envoi à une IA en ligne, les noms écrits dans un titre ou dans une liste de personnes sont aussi remplacés | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1265.md) |
| D-1266 | Une IA installée sur le poste a le temps de charger son modèle, de réfléchir et de répondre | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1266.md) |
| D-1267 | GLPI : une connexion se répare seule quand c’est possible, et dit quoi vérifier quand rien n’est trouvé | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1267.md) |
| D-1268 | Un élément envoyé vers un outil sans réponse n’est plus créé en double à la lecture suivante | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1268.md) |
| D-1269 | Les accents et les adresses d’un courriel sont lus juste, quelle que soit la messagerie d’origine | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1269.md) |
| D-1270 | Quand la sécurité choisie pour une messagerie n’est pas la bonne, le message dit laquelle prendre | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1270.md) |
| D-1271 | Une connexion surveillée dont le mot de passe est refusé n’est plus relue toute seule, et « Rappels » le dit | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1271.md) |
| D-1272 | Un refus du proxy de l’organisation n’est plus pris pour un refus du serveur | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1272.md) |
| D-1275 | Un texte calculé s’écrit comme à l’écran, jamais avec les valeurs internes de l’application | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1275.md) |
| D-1276 | Après « Disposer automatiquement », une flèche ne passe plus derrière une étape d’une procédure | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1276.md) |
| D-1277 | La page d’un formulaire garde la saisie en cours à deux endroits de l’onglet, et remet la plus récente | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1277.md) |
| D-1278 | Dans un modèle Word, une donnée ne se place plus dans un lien, et « Annuler » survit à une première couleur de titre | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1278.md) |
| D-1279 | Trois petits écarts des documents et des retours de version sont corrigés | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1279.md) |
| D-1280 | « Exporter les données » lit tout au même instant | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1280.md) |
| D-1281 | Une restauration n’est dite faite qu’une fois sur le disque | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1281.md) |
| D-1282 | Ce qu’une restauration coupée laisse derrière elle est retiré à la suivante, ou signalé | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1282.md) |
| D-1283 | Sur un disque trop plein, le message dit la vraie raison et la place à libérer | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1283.md) |
| D-1284 | Le petit fichier `project-os-workspace.json` absent ou abîmé se refait d’un clic, d’après les données | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1284.md) |
| D-1285 | Les fenêtres se lisent toutes de la même façon : un titre, un seul bouton plein | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1285.md) |
| D-1286 | « Exporter… » est au bout de la ligne du titre, sur toutes les rubriques | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1286.md) |
| D-1287 | Portefeuille : toutes les vues sont dans le menu de gauche, sous leur vrai nom | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1287.md) |
| D-1288 | La recherche connaît les gestes récents, et l’annonce d’une version y mène | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1288.md) |
| D-1289 | Ce qu’une rubrique montre se crée depuis cette rubrique | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1289.md) |
| D-1290 | Planning : un menu « Analyser », le même dans les quatre affichages | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1290.md) |
| D-1291 | Listes : la recherche d’abord, les filtres ensuite, et la liste se voit dans une petite fenêtre | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1291.md) |
| D-1292 | Créer un élément : même titre, mêmes boutons, mêmes mots | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1292.md) |
| D-1293 | Fiche d’un élément : l’essentiel tient plus haut | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1293.md) |
| D-1294 | Ma journée se règle en entier, et les liens du menu disent ce qu’ils font | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1294.md) |
| D-1295 | Les titres de colonnes et les dates restent en vue quand on descend | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1295.md) |
| D-1296 | Ctrl + Z annule les derniers gestes dans les listes et les calendriers | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1296.md) |
| D-1297 | Clic droit dans un texte : couper, copier, coller et corriger un mot | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1297.md) |
| D-1298 | « Enregistrer et quitter » quand on change d’écran avec une saisie en cours | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1298.md) |
| D-1299 | Recette : chaque nombre d’anomalies ouvre la liste de ces anomalies | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1299.md) |
| D-1300 | Le programme a son propre dossier, et l’installateur ne retire que ses propres fichiers | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1300.md) |
| D-1301 | La place est contrôlée avant de commencer, et la copie après | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1301.md) |
| D-1302 | L’application ouverte est reconnue par le dossier exact de son programme | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1302.md) |
| D-1303 | Un fichier tenu laisse l’ancienne version entière, et une installation silencieuse n’attend jamais un clic | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1303.md) |
| D-1304 | « Pour tous les comptes » va dans Program Files, et l’assistant dit ce qu’il va remplacer | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1304.md) |
| D-1305 | Un seul français dans l’assistant, et la case des réglages posée au bon moment | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1305.md) |
| D-1306 | La mise à jour depuis l’application ne reste jamais bloquée, et dit quand elle n’a pas abouti | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1306.md) |
| D-1310 | Sous Linux, une touche Alt employée dans un raccourci ne mène plus le clavier dans le menu « Fichier » | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1310.md) |
| D-1311 | « Ouvrir l’Espace de travail restauré », depuis les Paramètres, ouvre vraiment cet Espace de travail | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1311.md) |
| D-1312 | Le procès-verbal de recette montre la campagne : ses vérifications, ses anomalies et ses réserves | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1312.md) |
| D-1313 | Le clavier suit l’écran qui s’ouvre | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1313.md) |
| D-1314 | Une fenêtre se présente en une phrase : le lecteur d’écran dit son titre, puis ce qu’elle va faire | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1314.md) |
| D-1315 | Une annonce par geste : rien n’est dit deux fois, rien n’est dit sans raison | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1315.md) |
| D-1316 | Une explication utile se lit à l’écran, pas seulement dans une bulle ouverte à la souris | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1316.md) |
| D-1317 | Petits écarts entre ce que l’écran dit et ce qu’il fait, vus pendant la relecture du guide | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1317.md) |
| D-1320 | Effacer définitivement relit le Journal une seule fois | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1320.md) |
| D-1321 | Une année mal tapée ne fige plus le planning, et la saisie prévient | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1321.md) |
| D-1322 | Une très grosse corbeille se vide et un projet de plus de 33 000 liens s’ouvre | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1322.md) |
| D-1323 | Un gros échange d’équipe laisse passer les gestes de la personne | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1323.md) |
| D-1324 | Une case vide copiée en dernier reste une case vide | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1324.md) |
| D-1325 | La « Date à tenir » se garde quand on quitte le champ, sans refaire le calcul | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1325.md) |
| D-1326 | Le jour affiché est celui de l’ordinateur, même juste après minuit | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1326.md) |
| D-1327 | Les règles récentes sans essai en ont un | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1327.md) |
| D-1328 | Les mesures de vitesse ouvrent aussi le Gantt et le Réseau, et effacent un projet | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1328.md) |
| D-1329 | Ranger par groupe ne recopie plus les listes, et une copie de code en moins | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1329.md) |
| D-1330 | Une facture électronique (Factur-X) se lit sur le poste, depuis son PDF ou son fichier XML | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1330.md) |
| D-1331 | Une facture lue se relit avant d’être ajoutée ; seul ce qui s’écrit pareil est reconnu | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1331.md) |
| D-1332 | Le montant d’une facture lue s’écrit dans la base du projet, avec sa TVA exacte ; un avoir vient en moins | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1332.md) |
| D-1333 | Aucune donnée bancaire n’est lue dans une facture électronique ; le fichier joint reste tel que reçu | Décision du propriétaire, 2026-12-30. [détail](decisions/D-1333.md) |
| D-1335 | Le taux d’une personne peut changer à une date ; chaque travail est compté au taux de son jour | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1335.md) |
| D-1336 | Un taux qui changerait le coût de temps déjà notés le dit avant d’être enregistré | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1336.md) |
| D-1340 | Un journal de chantier note chaque journée | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1340.md) |
| D-1341 | La journée se note dans une seule fenêtre | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1341.md) |
| D-1342 | Le journal s’exporte en PDF ou en Excel | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1342.md) |
| D-1343 | « Travaux et aménagement » 1.3.0 contient le journal | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1343.md) |
| D-1345 | Un abaque est une sorte de modèle : une grille de charges par taille et par complexité | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1345.md) |
| D-1346 | La charge s’estime depuis la fiche, avec un abaque, et remplit une fois le champ | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1346.md) |
| D-1347 | Le détail d’une estimation est gardé en commentaire de la fiche | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1347.md) |
| D-1350 | Avis automatiques d’un canal quand un élément change : coupés d’office, accord sur un exemple, messages groupés | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1350.md) |
| D-1351 | Canal « Autre outil (webhook) » : un message en JSON vers l’adresse choisie | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1351.md) |
| D-1355 | Claude et ChatGPT proposent de relier deux éléments, la personne accepte | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1355.md) |
| D-1356 | Claude et ChatGPT proposent de remplir les autres champs d’un élément | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1356.md) |
| D-1360 | Les ordinateurs d'une équipe comparent ce qu'ils montrent, et l'écran dit quand deux d'entre eux diffèrent | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1360.md) |
| D-1361 | « État du dossier partagé » dit la version de Project OS de chaque ordinateur, et qui doit la mettre à jour | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1361.md) |
| D-1362 | « Reprendre ce texte » remet un ancien texte depuis une ligne de l'Historique | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1362.md) |
| D-1363 | Un projet se partage avec l'équipe depuis sa propre page | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1363.md) |
| D-1365 | L'avancement noté compte dans la charge : une tâche de 10 jours faite à 80 % n'en compte plus que 2 | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1365.md) |
| D-1366 | Une tâche du début d'un grand planning se déplace, même si plus de 200 tâches la suivent | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1366.md) |
| D-1367 | Un projet peut avoir ses propres jours de travail | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1367.md) |
| D-1368 | Une tâche peut durer une demi-journée, ou quelques heures arrondies à la demi-journée | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1368.md) |
| D-1369 | Un projet prêté avant une mise à jour de l'application peut être rendu après | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1369.md) |
| D-1375 | Quand la même personne est dans deux sessions de formation en même temps, Project OS le dit. Il ne refuse rien | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1375.md) |
| D-1376 | La date demandée à la création d'un événement sert enfin : elle date l'étape de l'événement et se lit sur le tableau de bord | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1376.md) |
| D-1377 | Dans « Services et changements », un incident dit quand il est signalé, quand il doit être résolu et quand il l'a été | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1377.md) |
| D-1378 | La page de suivi d'un déploiement montre les vagues et les sites | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1378.md) |
| D-1379 | Avant de terminer une campagne de tests, Project OS dit ce qu'il y reste. Un test abandonné n'est plus proposé | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1379.md) |
| D-1380 | La recherche trouve aussi une réservation par son motif, les formulaires, vos rappels et les modèles de projet | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1380.md) |
| D-1381 | Un temps étonnant se signale avant l'enregistrement. Il n'est pas refusé | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1381.md) |
| D-1382 | Dans une liste, les choix multiples et les personnes se modifient sur place, sur une ligne ou sur plusieurs | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1382.md) |
| D-1383 | « Fait depuis le dernier point » dit aussi ce qui commence, ce qui est rouvert et ce qui a quitté le projet | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1383.md) |
| D-1384 | Deux choses se disent avant ou pendant le geste : une réservation qui reste après une suppression, et une décision déjà prise avec une date à venir | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1384.md) |
| D-1385 | Depuis une fiche, on passe à la suivante sans revenir à la liste ; et la fiche peut se poser à côté de la page | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1385.md) |
| D-1386 | Dans une liste, les colonnes se rangent et s’élargissent à la souris ; tri et groupes sur plusieurs colonnes | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1386.md) |
| D-1387 | Dans les calendriers, une barre se prend par tous ses jours, se tire par ses bords ou se crée en glissant | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1387.md) |
| D-1388 | Un encart range par un champ de la méthode, et compte un champ « nombre » ou le temps passé | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1388.md) |
| D-1389 | Un clic droit ouvre le même menu partout ; l’Arbre se range à la souris, dans l’ordre du Gantt | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1389.md) |
| D-1390 | On répond à un commentaire, on le marque comme réglé, et une adresse s’ouvre d’un clic, sur confirmation | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1390.md) |
| D-1391 | L’heure s’écrit dans la phrase d’ajout, et « Ma journée » se montre aussi en heures | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1391.md) |
| D-1392 | Les prédécesseurs se tapent dans le tableau du Gantt | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1392.md) |
| D-1393 | On revient à la page précédente, et un second projet se regarde à côté du premier, en lecture | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1393.md) |
| D-1394 | « Jalons qui glissent » marche sans référence, d’après l’historique | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1394.md) |
| D-1395 | La réponse d’une IA de ce poste, ou d’un compte ChatGPT, se lit pendant qu’elle s’écrit | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1395.md) |
| D-1396 | Project OS compte lui-même les éléments d’un projet et donne ces nombres à l’IA | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1396.md) |
| D-1397 | Project OS conseille un modèle selon la mémoire du poste et mesure le temps de réponse d’une IA locale | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1397.md) |
| D-1398 | Le texte d’un courriel rejoint l’action proposée, et un message Outlook joint à un autre se lit directement | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1398.md) |
| D-1399 | Une messagerie reliée peut annoncer ses nouveaux messages, et la fenêtre de l’agenda explique le mot de passe d’application | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1399.md) |
| D-1400 | Ce qui s’écrit est gardé toutes les quelques secondes, dans tous les écrans | Améliorations de l’audit du 30/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-30. [détail](decisions/D-1400.md) |
| D-1401 | Un formulaire, un sondage, une analyse ou un modèle interrompu se reprend d’un clic | Améliorations de l’audit du 30/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-30. [détail](decisions/D-1401.md) |
| D-1402 | Dans un classeur exporté, un nombre et une date sont de vraies valeurs | Améliorations de l’audit du 30/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-30. [détail](decisions/D-1402.md) |
| D-1403 | Une base abîmée se récupère dans un nouvel Espace de travail | Améliorations de l’audit du 30/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-30. [détail](decisions/D-1403.md) |
| D-1404 | Trois refus sans issue : fichier étranger dans le verrou, CSV « sep=; », disque des réglages plein | Améliorations de l’audit du 30/12 lancées par le propriétaire, forme choisie par la session, réversible, 2026-12-30. [détail](decisions/D-1404.md) |
| D-1405 | Le compte rendu publié s’enregistre en PDF, sans modèle ni autre logiciel | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1405.md) |
| D-1406 | L’accueil d’un événement se tient sur un téléphone, accompagnants comptés | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1406.md) |
| D-1407 | Une réunion propose aussi un risque ou une réserve, note les présents entendus et numérote sa série | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1407.md) |
| D-1408 | Visites : plan agrandi, compte rendu plus court, réserve en double signalée | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1408.md) |
| D-1409 | Sons d’une réunion : pas de doublon, sous-titres abîmés lus, enregistrements réunis | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1409.md) |
| D-1410 | Une commande sans montant prend, d’un clic, le total de ses articles | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1410.md) |
| D-1411 | La clôture propose aussi les factures à payer et l’argent encore à recevoir | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1411.md) |
| D-1412 | « Par année » dit d’où vient un payé plus grand que le coût final de sa rangée | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1412.md) |
| D-1413 | Noter plus que la somme attendue se dit dans la fenêtre, sans rien bloquer | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1413.md) |
| D-1414 | Le classeur « Marchés de tous les projets » affiche chaque montant avec la devise de son projet | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1414.md) |
| D-1415 | Ce qui est nouveau porte un point dans les menus, et « Toutes les fonctions » dit tout ce que fait Project OS | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1415.md) |
| D-1416 | « Rechercher ou demander » propose aussi les gestes de la page ouverte : exporter, imprimer, filtrer | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1416.md) |
| D-1417 | Une rubrique d’un projet précis se garde en favori : « Budget » de tel projet | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1417.md) |
| D-1418 | Des lignes plus serrées dans les listes, au choix | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1418.md) |
| D-1419 | Une fiche décrit les modèles d’écran, et un essai les fait respecter | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1419.md) |
| D-1420 | Dix calculs de plus dans une formule, des dates dans `MIN` et `MAX`, et des nombres écrits « 1 000 » | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1420.md) |
| D-1421 | Une condition du Studio compare un calcul, pas seulement un champ | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1421.md) |
| D-1422 | Dans un document Word produit, les colonnes d’un tableau rempli par une liste prennent la place de leur contenu | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1422.md) |
| D-1423 | Une grande procédure se range sur plusieurs rangées, et son PDF se lit | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1423.md) |
| D-1424 | Un retour de version dit quels choix restent de côté, et cinq petites remarques de l’audit sont corrigées | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1424.md) |
| D-1425 | L’installateur demande à l’application de se fermer elle-même, et la saisie en cours est gardée | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1425.md) |
| D-1426 | Un raccourci que la personne a enlevé ne revient pas, même à une installation à la main | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1426.md) |
| D-1427 | Après une mise à jour réussie, l’application dit une fois quelle version est en place | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1427.md) |
| D-1428 | La recette Windows essaie l’installateur lui-même, pas seulement l’application installée | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1428.md) |
| D-1429 | Pas de paquet MSI. Le guide de la DSI donne à la place un script de démarrage prêt à l’emploi | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1429.md) |
| D-1430 | Une photo jointe perd le lieu de la prise de vue, sauf réglage de l’ordinateur | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1430.md) |
| D-1431 | Durées au choix pour les invités, les réponses, les envois et l’assistant d’un projet qui dure | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1431.md) |
| D-1432 | « Tout ce qui la concerne » cherche aussi les courriels et les téléphones de la personne | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1432.md) |
| D-1433 | Fiche du registre des traitements écrite en Word d’après les réglages de l’ordinateur | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1433.md) |
| D-1434 | L’avis livré nomme les parties de Chromium sous licence LGPL ou MPL et l’adresse de leurs sources | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1434.md) |
| D-1435 | Les chemins du guide se suivent dans le menu de départ | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1435.md) |
| D-1436 | Une douzaine de raccourcis sont joués avec de vraies frappes, sous Windows | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1436.md) |
| D-1437 | Une date tapée au clavier est la date voulue | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1437.md) |
| D-1438 | Les images du Départ rapide montrent le menu de départ | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1438.md) |
| D-1439 | Ce qui manquait au guide est écrit, là où l’on en a besoin | Audit du 30/12, choix de la session, réversible. [détail](decisions/D-1439.md) |
| D-1440 | Un projet gelé garde aussi ses sons, ses transcriptions et sa corbeille ; un projet en cours se gèle | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1440.md) |
| D-1441 | L'effacement automatique d'un son est annoncé à l'écran au moins sept jours avant | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1441.md) |
| D-1442 | « Annuler ce lot » dit le travail ajouté depuis l'import, et attend qu'il ait été lu | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1442.md) |
| D-1443 | Anciennes réponses lues par l'index ; un invité qui porte d'autres fiches n'est pas effacé | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1443.md) |
| D-1445 | Les essais ne vieillissent plus avec le calendrier | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1445.md) |
| D-1446 | Une question à la base ne relit pas toute une table pour chaque ligne | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1446.md) |
| D-1447 | Les sessions de formation qui se croisent se cherchent jour par jour | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1447.md) |
| D-1448 | Un installateur d'essai part d'un code dont les vérifications sont vertes | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1448.md) |
| D-1449 | Les listes se rangent par groupe sans être recopiées, et les fichiers trop longs se découpent | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1449.md) |
| D-1450 | Refuser le démarrage avec Windows retire vraiment l'inscription, et une désactivation faite dans Windows tient | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1450.md) |
| D-1451 | La version en place reste entière jusqu'à ce que la nouvelle soit copiée et contrôlée | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1451.md) |
| D-1452 | Windows 10 et 11 en 64 bits sont demandés, et l'installateur le dit avant toute question | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1452.md) |
| D-1453 | La désinstallation n'efface les réglages et les clés du poste que par la case de l'assistant | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1453.md) |
| D-1454 | Chaque version remise à quelqu'un est déclarée, et un essai le vérifie | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1454.md) |
| D-1455 | Une facture augmentée après son paiement redevient à payer, pour la différence seulement | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1455.md) |
| D-1456 | L’argent déjà payé ne sort plus du budget sans un mot | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1456.md) |
| D-1457 | Au tableau de bord, « Factures à payer » donne ce qui reste à payer | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1457.md) |
| D-1458 | L’export du tableau de bord donne la bonne devise aux factures à payer | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1458.md) |
| D-1459 | Quand la TVA est gérée, chaque montant dit s’il s’écrit en HT ou en TTC | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1459.md) |
| D-1460 | Le budget dit aussi ce qui reste à payer hors de ses lignes | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1460.md) |
| D-1461 | Deux factures du même fournisseur avec le même numéro se signalent | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1461.md) |
| D-1462 | Deux cas d’argent à vérifier reçoivent une alerte | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1462.md) |
| D-1463 | La valeur acquise dit ce qu’elle ne compte pas | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1463.md) |
| D-1464 | Le texte ordinaire d’une facture électronique n’est plus abîmé | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1464.md) |
| D-1465 | Une demande de changement reportée sur un élément découpé repousse ses sous-éléments, jamais ses dates propres | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1465.md) |
| D-1466 | Hors du projet aussi, un élément découpé a les dates de ses sous-éléments | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1466.md) |
| D-1467 | Une tâche qui a épuisé son temps prévu sans être finie reste dans la charge, pour la part qui n’est pas faite | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1467.md) |
| D-1468 | Un planning qui fait l’aller et retour avec Microsoft Project garde le décalage des liens qui partent d’un jalon | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1468.md) |
| D-1475 | Un agenda relié par l’adresse d’un serveur se choisit sur chaque ordinateur | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1475.md) |
| D-1476 | Une exécution planifiée d’extension s’accorde sur chaque ordinateur | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1476.md) |
| D-1477 | La récupération d’un Espace de travail relit seulement les tables écrites comme une liste de colonnes | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1477.md) |
| D-1480 | Des jours de travail enregistrés n’effacent plus ceux qu’une autre personne vient de noter | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1480.md) |
| D-1481 | Le même fichier de téléphone importé par deux personnes : un avis, et une seule fiche gardée | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1481.md) |
| D-1482 | En équipe, les jours d’une personne se notent par elle ou un administrateur, et elle apprend qui les a changés | Applique D-136. [détail](decisions/D-1482.md) |
| D-1483 | Dans un projet partagé, chaque nom d’auteur est celui de la personne qui a fait le geste | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1483.md) |
| D-1484 | Des jours de travail illisibles n’entrent plus dans l’équipe, et l’écran dit où les régler | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1484.md) |
| D-1485 | Un modèle installé sur le poste, mais qui s’exécute ailleurs, est traité comme une IA en ligne, quel que soit son nom | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1485.md) |
| D-1486 | Un agenda surveillé qui ne se lit plus est annoncé dans « Rappels » | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1486.md) |
| D-1487 | Dans une question à une IA en ligne, un prénom ou un nom seul désigne la bonne personne, ou le doute est dit | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1487.md) |
| D-1488 | Pendant une panne de l’outil, un avis automatique est réessayé trois fois au plus, puis ce qui reste incertain est compté | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1488.md) |
| D-1489 | Une réponse d’IA coupée ou mal écrite reste lisible, et la réflexion du modèle ne se montre jamais | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1489.md) |
| D-1490 | « Générer depuis une liste » écrit chaque cellule comme le classeur l’affiche | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1490.md) |
| D-1491 | Un tableau dont le texte a été réduit reste modifiable dans Project OS, et un nombre ne se sépare plus de son unité | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1491.md) |
| D-1492 | Un montant s’écrit de la même façon à l’écran et dans un document | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1492.md) |
| D-1493 | La description d’une fiche arrive mise en forme dans un document, sans ses signes | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1493.md) |
| D-1494 | Des nombres qui s’accordent, et des messages qui disent la vraie cause | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1494.md) |
| D-1495 | Un horaire écrit avec sa pause garde sa vraie fin ; la pause laisse un trou | Audit du 31/12 (FO-12), demande du propriétaire (toutes les corrections), forme choisie par la session, réversible, 2026-12-31. [détail](decisions/D-1495.md) |
| D-1496 | Une anomalie qui dit son exécution compte dans la campagne de cette exécution seulement ; change un point de D-291 | Audit du 31/12 (FO-13), demande du propriétaire (toutes les corrections), forme choisie par la session, réversible, 2026-12-31. [détail](decisions/D-1496.md) |
| D-1497 | Les dates d’une carte et d’une réserve suivent leur statut ; une colonne prend sa limite dans la fiche du projet | Audit du 31/12 (FO-14, FO-15), demande du propriétaire (toutes les corrections), forme choisie par la session, réversible, 2026-12-31. [détail](decisions/D-1497.md) |
| D-1498 | Journal de chantier : la fiche dit ce qui est à vérifier ; un incident suivi reste reconnu | Audit du 31/12 (FO-17, FO-18), demande du propriétaire (toutes les corrections), forme choisie par la session, réversible, 2026-12-31. [détail](decisions/D-1498.md) |
| D-1499 | La recherche trouve les sondages, jamais leurs réponses | Audit du 31/12 (FO-16), demande du propriétaire (toutes les corrections), forme choisie par la session, réversible, 2026-12-31. [détail](decisions/D-1499.md) |
| D-1500 | Une personne se reconnaît quel que soit l’ordre de ses mots, et un tableau d’invités se colle tel quel | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1500.md) |
| D-1501 | Un envoi à plus de 100 personnes se fait en plusieurs fois, et une adresse manquante ne bloque plus les autres | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1501.md) |
| D-1502 | Le lien d’une réunion s’écrit sans « https:// », et le lieu d’une invitation reçue est repris | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1502.md) |
| D-1503 | Une date écrite dans un fichier ou un message est celle de l’ordinateur | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1503.md) |
| D-1504 | Les mots d’une réunion et d’une visite disent ce qui est sûr | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1504.md) |
| D-1505 | « Ma journée » montre d'abord le travail du jour | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1505.md) |
| D-1506 | Un geste trouvé par la recherche mène à la page qui le porte | Idem. [détail](decisions/D-1506.md) |
| D-1507 | Entrée ouvre la première réponse | Idem. [détail](decisions/D-1507.md) |
| D-1508 | « Charge partagée » ne doute plus d'une personne connue | Idem. [détail](decisions/D-1508.md) |
| D-1509 | Le titre garde sa place, un retard s'écrit en court et en ambre | Idem. [détail](decisions/D-1509.md) |
| D-1510 | Une rubrique porte le nom de ce qu'elle contient | Idem. [détail](decisions/D-1510.md) |
| D-1511 | Le contenu principal d'abord, un seul défilement par page | Idem. [détail](decisions/D-1511.md) |
| D-1512 | L'application reste utilisable sur la moitié d'un écran | Idem. [détail](decisions/D-1512.md) |
| D-1513 | Les mots, les comptes et l'enregistrement disent la même chose partout | Idem. [détail](decisions/D-1513.md) |
| D-1514 | Un seul geste principal par page, un départ plus léger | Idem. [détail](decisions/D-1514.md) |
| D-1515 | Les fichiers produits se lisent avec un lecteur d’écran : PDF balisés, vrais titres et langue dans les fichiers Word | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1515.md) |
| D-1516 | À 400 %, aucune des cinq parties ne défile de côté | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1516.md) |
| D-1517 | Une action se nomme pareil dans le Journal et dans l’Historique d’un projet, jamais par son code | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1517.md) |
| D-1518 | Une longue fenêtre dit ce qui sera perdu, et le clavier ne se perd plus après un geste | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1518.md) |
| D-1519 | Le guide dit où cliquer quand une rubrique ou un cadre est replié, et l’écran dit partout le même mot | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1519.md) |
| D-1520 | Un logiciel déjà contenu dans un composant livré est déclaré avec lui, et la construction refuse celui qui ne l’est pas | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1520.md) |
| D-1521 | La fiche du registre dit les incidents de chantier, les demandeurs, les fournisseurs d’un projet et ce qui est à la corbeille | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1521.md) |
| D-1522 | Une page pour téléphone s’efface par « Tout effacer », et tous les textes le disent de la même façon | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1522.md) |
| D-1523 | La notice aux participants n’a plus de base légale d’office : l’organisation la choisit | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1523.md) |
| D-1524 | Un brouillon ne survit pas à ce qu’il écrivait, et « Tout ce qui la concerne » montre les réponses aux commentaires qui nomment la personne | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1524.md) |
| D-1525 | Une ligne importée qui nomme plusieurs personnes ne crée plus une personne qui n’existe pas | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1525.md) |
| D-1526 | L’aperçu prévient quand une tâche du planning importé avait été interrompue puis reprise | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1526.md) |
| D-1527 | L’export vers Microsoft Project écrit toutes les personnes d’une tâche partagée, avec leur part | Audit du 31/12, corrections demandées par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1527.md) |
| D-1530 | Un tableau Trello ou Planner se reprend en entier depuis un simple fichier | Fonction demandée par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1530.md) |
| D-1531 | Chaque colonne reçoit un statut proposé, que la personne peut changer | Fonction demandée par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1531.md) |
| D-1532 | Une seconde reprise n’ajoute que les cartes nouvelles, et tout s’annule ensemble | Fonction demandée par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1532.md) |
| D-1533 | Un export de Trello donné à l’import ordinaire mène à la reprise | Fonction demandée par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1533.md) |
| D-1534 | L’ordre du jour et du mois se choisit pour un plan Planner | Fonction demandée par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1534.md) |
| D-1535 | Le Portefeuille a une vue « Budget par année » : tous les projets additionnés, une ligne par année | Fonction demandée par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1535.md) |
| D-1536 | L’argent reçu et attendu se range par année, et le reste à financer est le prévu moins l’argent accordé de la même année | Fonction demandée par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1536.md) |
| D-1537 | Les rapports ont un rangement « Année du budget », qui donne les montants mêmes du budget des projets | Fonction demandée par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1537.md) |
| D-1538 | Un rangement par mois se lit au mois, au trimestre ou à l’année, au choix ; un tableau détaillé a ses totaux | Fonction demandée par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1538.md) |
| D-1540 | Dix registres se trient par leurs titres | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1540.md) |
| D-1541 | Un clic droit sur une ligne de registre ouvre un menu | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1541.md) |
| D-1542 | Des lignes de registre choisies par leurs cases changent ensemble | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1542.md) |
| D-1543 | Les six registres restants se trient par leurs titres | Fonction demandée par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1543.md) |
| D-1544 | Les autres tableaux qu'on parcourt se trient par leurs titres | Suite de D-1543, tableaux choisis par la session, réversible. [détail](decisions/D-1544.md) |
| D-1545 | Un rapport se dépose tout seul dans un dossier, en PDF ou en Excel, chaque semaine ou chaque mois | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1545.md) |
| D-1546 | Un dépôt de rapport manqué se lit dans « Rappels » et se réessaie tout seul | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1546.md) |
| D-1550 | Une version montre son travail fait et son travail prévu, au fil des jours | Fonction demandée par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1550.md) |
| D-1551 | Les éléments créés et terminés se comptent par mois | Fonction demandée par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1551.md) |
| D-1555 | Une tâche peut être interrompue, puis reprise, sans être coupée en deux tâches | Fonction demandée par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1555.md) |
| D-1556 | Pour les calculs, une interruption est une période de jours fermés dans le calendrier de cette tâche seulement | Fonction demandée par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1556.md) |
| D-1557 | Une interruption part vers Microsoft Project et en revient | Fonction demandée par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1557.md) |
| D-1558 | L'interruption d'une tâche se voit partout où sa barre est dessinée | Fonction demandée par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1558.md) |
| D-1560 | Le journal de chantier se remplit sur un téléphone, photos comprises | Fonction demandée par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1560.md) |
| D-1561 | Les journées du téléphone complètent le journal sans rien écraser | Fonction demandée par le propriétaire, forme choisie par la session, réversible. [détail](decisions/D-1561.md) |
| D-1562 | Le même journal repris par deux personnes se réduit à une journée | Correction, forme choisie par la session, réversible. [détail](decisions/D-1562.md) |
| D-1565 | « Placer mes tâches » donne une heure aux tâches du jour qui n’en ont pas | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1565.md) |
| D-1566 | L’application peut prévenir à l’heure d’une tâche du plan du jour, éteint au départ | Audit du 31/12, choix de la session, réversible. [détail](decisions/D-1566.md) |
| D-1570 | L’assistant qui propose des actions lit aussi un fichier Word, PDF ou un courriel, et l’écran dit que tout texte convient | Fonction demandée par le propriétaire le 31/12 (FF-19), forme choisie par la session, réversible, 2026-12-31. [détail](decisions/D-1570.md) |
| D-1571 | D’un fichier Word donné à l’IA, une ligne de tableau reste une ligne | Fonction demandée par le propriétaire le 31/12 (FF-19), forme choisie par la session, réversible, 2026-12-31. [détail](decisions/D-1571.md) |
| D-1572 | Une citation de l’IA se retrouve même si les fins de ligne diffèrent | Fonction demandée par le propriétaire le 31/12 (FF-19), forme choisie par la session, réversible, 2026-12-31. [détail](decisions/D-1572.md) |
