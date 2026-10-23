# Réparation des tables coupées du registre — travail sauvegardé à la pause du 2026-10-20

Chantier de la coordination (tâche ouverte le 2026-10-20), **arrêté à la demande du propriétaire** (pause générale du
2026-10-20, vers 16:30Z) avant toute modification du registre. Rien n'est appliqué : ces fichiers conservent le travail fait.

- Défaut ancien : la table « Chevauchements connus » est coupée par une ligne vide après CH-59, et la table des
  responsabilités est coupée à la rangée `ERGO.echelles-seuils`. `npm run lint:overlaps` ne lit donc qu'une partie du
  registre (limite écrite dans le registre).
- `reparation-des-tables.patch` : réparation minimale des deux tables, mesurée sur une copie jetable de `e6403753`
  (non appliquée).
- `lint-avant.txt`, `lint-tables-reparees.txt` : sorties de `npm run lint:overlaps` sur cette copie, avant et après réparation.
- `mesure-et-analyses.md` : les 27 bloquants révélés par la réparation, et les analyses terminées avant l'arrêt
  (10 entrées : dérive du texte ou vrai chevauchement, correction proposée). Les autres lots d'analyse n'étaient pas finis.

Reprise : analyser les entrées restantes, puis n'appliquer la réparation que si chaque bloquant a une correction
justifiée, sans masquer un vrai chevauchement ; sinon garder les tables en l'état et inscrire ce qui les tranche.
