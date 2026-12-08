# Relance 1 de la tranche l4-4b (moment C de la vague 5)

**Contexte.** La coordination a relu en lecture seule, sur `93d2dc1330af41bac91d3838fc6f4fea5f4b5c47`, et rendu le verdict
« prête avec corrections ». Le noyau est juste, le contrat se fait par ajout seul, les fichiers sont tous dans l'attribution et la
fusion à blanc est propre. Tu restes sur `claude/mandat-l4-4b`, avec les mêmes fichiers et les mêmes règles
(`consignes/COMMUN.md`).

## À corriger (bloquant)

**C1. Élément de départ en retard : la fenêtre dit « rien à comparer » alors qu'une charge change.**

Où : `src/core/portfolio/dependency-slip.ts`, environ l. 425-440 (`slipScenarioRequests`), et `DependencySlipDialog.tsx`, environ
l. 29.

Le reste en retard d'un élément est « non planifié ». Ses contributions de groupe n'ont pas de personne
(`SharedContribution` sans `resource`). `slipCarriedLoad` le rend donc avec `resource: ''`, et aucune demande ne part pour cette
unité.

Exemple, aujourd'hui 08/12 :
1. La Fibre (Marc, 5 j) avait son échéance le 04/12 et n'est pas terminée.
2. Aucun aval lu ne bouge.
3. Un glissement de 3 jours de travail la fait finir le 09/12 : Marc porte alors 5 j planifiés.
4. La fenêtre affiche « Aucune personne ne porte de charge sur les éléments déplacés : rien à comparer ».

Correction, dans l'ordre de préférence :
- **(a)** Prends aussi comme porteur la personne nommée d'un élément déplacé dont la charge d'aujourd'hui est non planifiée ou
  en retard. C'est le champ responsable de l'élément, lu par la même règle que la charge. Fais une demande pour son unité, pour
  que sa charge après glissement soit montrée.
- **(b)** Si (a) n'est pas sûr, dis la vérité : « la charge après glissement n'est pas comparée : aujourd'hui, elle n'est portée
  par aucune personne planifiée (non planifiée ou en retard) ». Ne dis jamais « rien à comparer » dans ce cas.

Ajoute un essai unitaire et un essai unit-web pour l'élément en retard, avec une mutation. Corrige aussi la limite dans ta note :
ce cas ne se limite pas à « un élément daté sans personne ».

## À corriger aussi (non bloquants)

1. **N1.** Si la lecture de la charge d'aujourd'hui échoue, la section du haut dit « non lue par votre compte » et celle du bas
   « a échoué ». Appuie-toi sur l'état d'échec (`outcome.after === 'failed'`, ou l'équivalent pour la lecture du haut) pour dire
   la même chose aux deux endroits.
2. **N5. Essais manquants.**
   - Une personne qui porte de la charge **seulement après** le glissement : la mutation « `carriersOf` sur l'état actuel seul »
     doit rougir.
   - L'élément en retard de C1.
   - En intégration, les bornes doivent vérifier le code ou le message du refus, et non un `toThrow()` générique.
3. **N6. Phrase du guide 07, dans ta note.**
   - Utilise les apostrophes typographiques (’) du guide.
   - Ajoute : un compte qui ne lit pas tous les projets voit une comparaison calculée sur ses seuls projets.
   - Indique les l. 99-100 du guide 07 à remplacer, pour que le guide ne contredise pas le produit.
4. **N8.** Avec deux unités, mets le nom de l'unité dans le titre et dans le nom accessible de chaque comparaison.
5. **N2, N3, N7. Dans ta note, sans code.**
   - Le recoupement entre `carriersOf` et `slipCarriedLoad` (sens d'import).
   - Le serveur fait confiance aux dates d'un `slip`, ce qui est sans effet puisque rien n'est écrit. Écris-le dans la ligne
     proposée pour `CONTRACTS.md`.
   - L'écart à la consigne : `slip` est un type à part et `writes` vaut `[]`. Ce sont des choix à confirmer.

## Fin

1. Rejoue :
   - tes essais, puis les voisins `mandat-l4-4-*`, `mandat-l4-2-*` et `mandat-l4-3-*` ;
   - la suite unit-web complète, avec l'historique complet ;
   - `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps` ;
   - ton e2e.
2. Ajoute à ta note une section « Relance 1 ».
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut.
