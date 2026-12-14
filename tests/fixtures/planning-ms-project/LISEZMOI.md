# Plannings de référence du recalcul (D-323, audit FUN-05)

Six plannings au format XML de Microsoft Project (MSPDI), écrits par un script, aucune donnée réelle. Calendrier
« Standard » (lundi à vendredi, 8 h à 17 h), début du projet le lundi 4 janvier 2027, tâches planifiées
automatiquement, durées en jours, décalages en jours (`LagFormat` 7, `LinkLag` en dixièmes de minute : 4 800 = 1 jour).

| Fichier | Ce qu'il éprouve |
|---|---|
| `01-chaine-simple.xml` | fin → début, deux branches parallèles, jalon final ; chemin critique A, B, D, E |
| `02-debut-debut-fin-fin.xml` | début → début + 3 j, fin → fin + 2 j, fin → début − 2 j (avance) |
| `03-debut-fin-jalons.xml` | début → fin, fin → début + 2 j, jalon avec décalage, tâche après un jalon |
| `04-contrainte-jour-ferme.xml` | contrainte « Ne pas commencer avant » (avec et sans prédécesseur), jour fermé le jeudi 14 |
| `05-deux-types-de-lien.xml` | une tâche tenue à la fois par un début → début et par un fin → fin |
| `06-recapitulative-jalon-debut.xml` | jalon en début → début et en début → fin (le jour même), tâche récapitulative liée en fin → début (ses sous-tâches suivent) puis prédécesseur d'une autre tâche (D-329) |

Les dates `Start` et `Finish` de chaque tâche sont **le résultat attendu**, compté à la main selon les règles de
Microsoft Project. L'essai `tests/unit/planning-recalcul.test.ts` place chaque tâche au début du projet, lance le
recalcul « dès que possible » du produit et compare.

**Contrôle dans Microsoft Project (à faire par une personne) :** ouvrir chaque fichier dans Microsoft Project
(Fichier > Ouvrir, type « Format XML »), laisser le calcul automatique, et comparer les colonnes Début et Fin
aux dates du tableau de l'essai. Microsoft Project recalcule les dates à l'ouverture : un écart serait une
différence de règle à corriger dans `src/core/domain/reschedule.ts` ou `link-timing.ts`. Ce contrôle n'a pas
encore été fait (aucun Microsoft Project dans l'environnement de construction).
