# D-U1

## Décision

La tâche, geste numéro un (audit du 18/12/2026, chantier U1 : TRV-04, PIL-03, TRV-15, GES-08, PAR-12, PAR-01). Un seul mot à l'écran pour le travail à faire : **« Tâche »**, comme l'espace « Tâches » du menu du projet (D-443, nom gardé). L'espace « Tâches » s'ouvre sur la liste des tâches ; la fiche de création montre d'abord qui fait quoi pour quand ; « Mon travail » porte « Ajouter une tâche ». Choix de la session (réversible), à confirmer par le propriétaire : le mot « Tâche » plutôt qu'« Actions » pour l'espace, que D-443 a nommé.

## Conséquence

**[Livré]**
- Méthodes fournies **simple 1.14.0** et **par phases 1.12.0** : le type « Action » devient « Tâche » / « Tâches », la vue liste « Liste des tâches », le circuit « Suivi des tâches », les messages des contrôles disent « tâche ». Clés inchangées (`action`, `actions`, références A-…). Les 1.13.0 et 1.11.0 restent fournies et figées : un projet existant garde « Action » tant qu'il n'est pas passé à la nouvelle version (« Changer de version », passage sans perte).
- Espace « Tâches » (`projectNavGroups`) : la première vue liste dont tous les types portent le trait « action » passe en tête, dans toutes les méthodes (méthode par phases : Liste des tâches, Livrables, Kanban, Calendrier). Le bouton bleu y dit « + Tâche ».
- Recherche (D-444) : le geste « Ajouter une tâche » (mots voisins : action, nouvelle, créer) mène à la liste des tâches du projet affiché ; hors d'un projet, « Ajouter une tâche à un projet » mène à « Mon travail ».
- Fiche d'une tâche (`quickEntryLayout`, `ItemEditor`) : pour un type de tâche (trait « action ») sans mise en page déclarée qui nomme un responsable ou une échéance, sous le titre : Responsable, Échéance (ou date), Priorité, Début, puis les champs obligatoires ; étape, « Quel jalon compte l'élément ? », description (et sa barre de mise en forme) et champs calculés (durée) sous « Plus de détails », replié à la création, déplié en modification quand l'un d'eux est rempli ou en erreur. Rien n'est masqué. Les autres types (risque, décision, livrable…) gardent la mise en page de leur méthode : un risque garde probabilité et impact en vue. À la création, sous le responsable vide : « Aucun responsable choisi pour l'instant. »
- PAR-01 : chaque saisie de la fiche part de l'état à jour du formulaire ; une personne ajoutée à la liste puis l'échéance remplie aussitôt ne fait plus perdre le responsable.
- « Mon travail » : bouton bleu « Ajouter une tâche » (seul bouton bleu de la page, D-434) ; un projet actif : la fiche s'ouvre tout de suite ; plusieurs : on choisit le projet, puis la même fiche. Type créé : le premier type « action » de la méthode du projet.
- En-tête du projet : « 14 éléments dans le projet » (le nombre compte tout le projet, pas la rubrique affichée).

**[Vérifié]** `tests/unit-web/u1-tache-geste-numero-un.test.ts` ; `tests/e2e/u1-tache-geste-numero-un.spec.ts` (1366 × 768 ; la course PAR-01 reproduite : avec l'ancien code, une fois sur deux le responsable est perdu ; corrigé, gardé trois fois de suite) ; essais Vitest et e2e existants mis à jour au nouveau mot.

**[Limites]** Les méthodes de la bibliothèque (`pret.*`) et les méthodes des personnes disent toujours « Action » : leur liste des tâches ouvre bien l'espace, mais le mot n'est pas changé (nouvelles versions à faire si le propriétaire confirme). Les projets existants gardent « Action » jusqu'à leur changement de version. La barre de mise en forme de la description reste visible dès que « Plus de détails » est ouvert (pas seulement quand on écrit dedans). « Début » reste dans le premier bloc, à côté de l'échéance. Aucun essai avec de vraies personnes ; Windows non vérifié (format de date « jj/mm/aaaa » de PAR-12 à vérifier sous Windows en français).
