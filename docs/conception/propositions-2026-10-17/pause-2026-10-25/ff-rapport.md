# uc08-FF — rapport (UC-08)

**Commit** `7e64f4b61de539f02a07fc03b9ff0716aac95a34`, détaché sur `origin/claude/chantier-uc08-visibilite` (`4be1c471`). Rien n'est poussé. Seuls deux fichiers d'essai changent (+42 lignes). Aucun fichier de code n'est touché.

## Cas ajoutés

1. `tests/integration/acces-regeneration.test.ts`, bloc « raccourci » : **deux décisions d'un autre projet désignées (fiche, puis document)**.
   - Le premier identifiant désigné est une décision de « Autre » posée dans le champ `ref_decision` de la fiche (emplacement « responsable », qui précède « redacteur »). Le second est la décision de « Autre » désignée par le document.
   - Compte Obj : « Lire un projet », lecture des types note et action, écriture des notes, plus la lecture **par portée objet** de l'un des deux identifiants ou des deux.
   - Résultat attendu :
     - premier seul lu : refus unique `expectedRefusal('Obj')`, empreinte inchangée ;
     - second seul lu : réponse identique ;
     - les deux lus : génération acceptée.
2. `tests/integration/acces-acceptation-proposition.test.ts` :
   - Ajout du compte **Rht** dans `world()` : lecture des actions sous « état = à faire », et `items.transition` sur le type action.
   - Nouveau cas « garde (relecture d'ACCEPT-f, B7) ». Rht lit SECRETE à l'état « à faire ». Son appel direct `items.transition` vers « en cours » passe. Dans un second monde, `meetings.acceptProposal` (TRANS) est accepté : l'état passe à `en_cours`, rev +1, et un événement `proposal_accepted` est ajouté.

## Preuve des mutations [V]

Les mutations ont été appliquées par les scripts de `revf/`, avec le chemin adapté (`scratchpad/ff/mut_*.py`), puis le fichier a été rétabli avec `git checkout`.

- **S4** (`unresolved(id)` à la place de la sentinelle) : 2 cas rouges sur 27 (`scratchpad/ff/regen-S4.log`).
  - Le nouveau cas échoue **sur le fond**, ligne 472 : `expected { ok: true } to deeply equal { ok: false, code: 'FORBIDDEN', … }`. La génération est accordée à qui lit seulement le premier objet.
  - L'ancien cas « badfields » échoue toujours par INTERNAL.
- **B7** (lecture d'une transition décidée sur l'état visé) : 1 cas rouge sur 25, le cas Rht (`scratchpad/ff/acc-B7.log`).
  - L'appel direct (l. 477) passe.
  - `meetings.acceptProposal` (l. 481) lève le refus unique d'ACCEPT (FORBIDDEN, `proposal_acceptance`).

## Vérifications sur le code non muté [V]

- Les deux fichiers : 52/52 (26 + 1 et 24 + 1) — `scratchpad/ff/final.log`.
- `npm run typecheck` : sortie 0.
- `lint:boundaries` : conformes.
- `lint:overlaps` : aucun chevauchement.

## Limites et points ouverts

- Aucun défaut du code n'est révélé : les deux cas sont verts sur le code actuel.
- Les voisins n'ont pas été rejoués, car seuls les deux fichiers d'essai changent.
- n-1 reste confié à LIRE, min-5 à SD.
