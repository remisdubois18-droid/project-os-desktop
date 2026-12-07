# Suivi du mandat D-288 — autonomie du chef de projet (registre des écarts)

Reprise par une autre session : lire `MANDAT-2026-12-07.md` (texte intégral), `../MANDAT-AUTONOMIE.md` (fiche, fichiers attribués,
journal), puis ce suivi. Légende des preuves : **L** code lu · **U** essai unitaire · **I** intégration · **E** essai d'écran (e2e
Electron) · **W** installation Windows · **H** recette humaine. États : `ouvert`, `en cours`, `livré (branche)`, `vérifié (Linux)`,
`à qualifier` (matériel, service ou personne manquant).

## Révisions
- Base de travail : `claude/orch-sauvegarde` `ea8516a99` (2026-12-05). `main` publiée : `c08da9a7e` (2026-12-04).
- Révision auditée par le propriétaire (« audit repris le 6 décembre », 358 réussites) : **non nommée dans le mandat** ; le PDF n'a pas
  été fourni. Hypothèse de travail : l'audit porte sur `main` `c08da9a7e` ou sur `ea8516a99` ; chaque constat est donc reproduit sur
  la base de travail avant d'être corrigé.

## Registre des écarts
| N° | Source | Geste du chef de projet | Point d'entrée actuel | Sortie externe | Critère d'acceptation | Preuve | État |
|---|---|---|---|---|---|---|---|
| L1-A | Lot 1.1 | Lire la même règle de dépendance au Gantt et au portefeuille | Gantt du projet ; onglet Dépendances du portefeuille | aucune | Cas A/B du mandat : 1 jour de retard dans les deux vues ; B au mercredi 9 : aucun conflit ; jalons, jours chômés, calendrier individuel, informations manquantes ou masquées | L, U, I, E (`mandat-l1-dependances`) | livré sur branche (`claude/mandat-l1a`), à intégrer : rien n'est encore vérifié sur le produit assemblé |
| L1-B | Lot 1.2 | Créer un projet avec sa réunion de lancement sans doublon | Assistant de création de projet, éléments de départ | aucune | Échec du rattachement, nouvel essai, réouverture : exactement une réunion, dans la bonne phase | à produire | en cours |

| L1-A | Lot 1.1 | Lire la même règle de dépendance au Gantt et au portefeuille | Gantt du projet ; onglet Dépendances du portefeuille | aucune | Cas A/B du mandat : 1 jour de retard dans les deux vues ; B au mercredi 9 : aucun conflit ; jalons, jours chômés, calendrier individuel, informations manquantes ou masquées | à produire | en cours |
| L1-B | Lot 1.2 | Créer un projet avec sa réunion de lancement sans doublon | Assistant de création de projet, éléments de départ | aucune | Échec du rattachement, nouvel essai, réouverture : exactement une réunion, dans la bonne phase | L, U, I, E (Linux) : `mandat-l1-reunion-unique` (unit-web, intégration, e2e) | livré (branche `claude/mandat-l1b`) : relu, **à intégrer** (moment C et intégration par la coordination ; non vérifié sur le produit assemblé) |
