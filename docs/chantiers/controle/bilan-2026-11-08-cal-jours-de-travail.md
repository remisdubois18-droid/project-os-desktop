# Bilan du chantier CAL-JOURS-DE-TRAVAIL (2026-11-08, ORCH, D-182)

Le chantier fait compter l'application en **jours de travail** : jours et rythme de l'équipe (datés), jours et absences de chaque personne (demi-journées), jours fériés légaux retirables, fermetures ; d'après les réponses du propriétaire D-132 et D-136 (Q1 à Q8). Fiche : `docs/chantiers/CAL-JOURS-DE-TRAVAIL.md`.

**État : tous les lots sont intégrés et vérifiés sur le produit assemblé (Linux, postes simulés).** Rien n'a été vu par une personne ; rien n'a été essayé sous Windows (D-62 : essai Windows de l'ensemble à la fin, point 8 de « Ordre recommandé »).

## Lots

| Lot | Ce qui compte en jours de travail | Lancé | Intégré | Registre |
| --- | --- | --- | --- | --- |
| CAL-a | Domaine pur : jours travaillés, compte des jours, ajout de jours | D-137 | D-141 | `CAL.domaine-jours` |
| CAL-b | Contrat, stockage et droits ; résolution unique du calendrier | D-142 | D-149 | `CAL.contrat-jours` |
| CAL-c | Jours et absences de chaque personne (relance 1) | D-150 | D-157 | `CAL.jours-personnes` |
| CAL-d | Règles d'échéance du tableau ; écran des jours de l'équipe | D-158 | D-160 | `CAL.echeances-jours` |
| CAL-e | Rappels du projet, rappels du tableau, messages | D-162 | D-163 | `CAL.rappels-jours` |
| CAL-f | Bouton « échéance dans N jours », échéance « N jours après » d'une carte qui se répète (relances 1 et 2) | D-164 | D-171 | `CAL.gestes-jours` |
| CAL-r | Calendrier à périodes : chaque jour prend le rythme en vigueur ce jour-là (Demande 21) | D-164 | D-166 | `CAL.rythme-periodes` |
| CAL-k | Rythme de l'équipe daté (le passé garde l'ancien) | D-172 | D-174 | `CAL.rythme-equipe` |
| CAL-g | Charge et capacité (demi-journée 0,5), charge partagée | D-170 | D-174 | `CAL.charge-jours` |
| CAL-h | Planning (en-tête, colonnes, barres des responsables), écarts des références, « tombe un jour non travaillé » de l'échéance qui se répète | D-175 | D-179 | `CAL.planning-jours` |
| CAL-i | Les jours voyagent avec un projet prêté (copie jamais servie par le point) ; reprise H1 par ORCH | D-177 | D-180 | `CAL.pret-jours` |
| CAL-j | Échéance et retard d'un prêt ; jour local du poste (Demande 5) | D-181 | D-182 | `CAL.pret-echeance` |

Chaque intégration : relecture adverse avant la vérification (relecteurs par angle, deux sceptiques par constat), correctifs d'ORCH avec essais rouges d'abord, vérification complète (typecheck, frontières, chevauchements, vitest, build, e2e complet). Comptes rendus : `docs/chantiers/controle/revue-2026-11-0*.md`.

## Ce qui reste en jours du calendrier (voulu ou en attente)

- **La cadence des répétitions « tous les N jours »** (cartes qui se répètent, échéance qui se répète) : **Demande F2, question au propriétaire** (faut-il « tous les N jours de travail » ?). La phrase de l'écran des jours de l'équipe et les guides 04 et 13 le disent (Demande J2).
- Les dates elles-mêmes, la préparation de réunion et les durées de phase (choix de Q3).
- Le retard d'un prêt dont la copie ne se lit pas, ou d'une date hors de 2000 à 2999 (la ligne le dit).

## Réponses du propriétaire du 2026-11-09 (D-183)

F2 : ajouter « tous les N jours de travail » aux nouvelles répétitions (les existantes gardent leur façon de compter) ; limite (h) : gardée telle quelle ; I5 : le portefeuille compte un projet emprunté avec les jours portés ; mots : « lundi à vendredi hors fériés, jours de départ » partout. Mise en œuvre : lot CAL-l (D-184).

## Questions posées au propriétaire le 2026-11-08 (répondues le 2026-11-09, voir ci-dessus)

1. **F2** — cadence « tous les N jours de travail » pour les nouvelles répétitions ; et calcul par le serveur pour un compte limité (aujourd'hui, la carte d'une autre personne reste sans échéance, avec la phrase).
2. **Limite (h), D-179** — qui lit le planning voit les jours non travaillés de la personne responsable d'un élément pendant sa période ; un compte qui écrit un élément peut y nommer une personne. Faut-il une borne (par exemple : seulement les comptes d'un projet où la personne est attribuée) ? Même propriété pour la charge (CAL-g).
3. **I5, D-180** — la charge partagée du portefeuille compte un projet emprunté avec les jours de l'espace de l'emprunteur : faut-il les jours portés ?
4. **Mots** — pour un poste sans réglage, un férié en semaine est dit « tombe un jour non travaillé (lundi à vendredi, jours de départ) » : ce sont les mots de tout le produit pour le calendrier de départ, fériés compris ; à garder ou à changer partout.

## À dire au propriétaire (propositions réversibles déjà en place)

- Période pleine = rythme habituel de la personne ; une personne qui travaille une semaine sur deux a une capacité nulle la semaine vide (CAL-g).
- Une date passée est permise pour un rythme ou une absence : les jours écoulés sont alors recomptés, et l'écran le dit ; retirer un rythme déjà commencé fait de même (CAL-k).
- La case Alsace-Moselle n'est pas datée ; les corrections du passé (fermeture, absence, férié) changent les nombres de ces jours.
- Un poste resté sur une version ancienne ne rattrape pas un rythme daté de l'équipe (mettre tous les postes à jour avant).
- Rien ne voyage avec un don définitif ; la copie d'un prêt est un instantané du jour du prêt ; l'archive d'état initial déposée chez l'exploitant porte la copie (CAL-i).
- Chez le prêteur, l'échéance du prêt compte avec les jours de son équipe ; chez l'emprunteur, avec les jours portés ; après un changement chez le prêteur, les deux postes peuvent dire deux nombres jusqu'au prochain prêt (CAL-j).

## Constats hors chantier, à reprendre par leur titulaire

- **J1** (F3, prêt) : les jours montrés d'un instant (« Donné à … le », « Rendu à … le », lignes fermées, « Pendant votre absence ») sont les jours **UTC** de l'instant : entre minuit et 1 h ou 2 h heure de Paris, la date dite est celle de la veille.
- **J3** (information) : d'autres « aujourd'hui » UTC hors du prêt (`asOf` de la charge, de l'accès, du portefeuille).
- **F1A** : au contrôle d'un fichier de projet reçu, un identifiant nul est sauté ; au moins huit tables l'acceptent (D-180).
- **SAV** : après un don définitif, l'export anonymisé garde des noms de personnes sans compte dans la charge et l'historique (D-180).

## Preuve de la dernière intégration (CAL-j)

Preuve sur le produit assemblé (`integ-g27`, tête `0eb4764b`) : typecheck 0 erreur, frontières conformes, aucun chevauchement ; vitest 13 930 réussis, 1 échec (`formats-matrix`, lecteur ODB absent, connu), 73 ignorés, 1 échec attendu ; build ; e2e complet 499 réussis, 6 ignorés, 1 échec de charge (`cal-pret-jours`, focus clavier après « Reprendre », rejoué seul 3 fois sur 3 vert).
