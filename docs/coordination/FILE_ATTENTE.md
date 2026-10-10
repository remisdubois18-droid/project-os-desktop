# File d'attente des lots

Convention des lignes de lot (une ligne par lot, dans `## Lots`) :

- `- [ ] texte` : lot en attente, sera proposé par la relance automatique.
- `- [x] texte` : lot fait (préciser date/commit de clôture si possible).
- `- [!] texte` : lot bloqué, décision humaine requise — mettre la question en fin de ligne.
  Dès qu'une telle ligne existe, la relance s'interrompt.

Ce fichier est lu par le hook Stop `.devin/hooks/relance.mjs` (déclaré dans `.devin/hooks.v1.json`) :
quand Devin s'arrête, le hook relance automatiquement sur le premier lot `- [ ]`.
Plafond : 5 relances par session (surchargeable par `DEVIN_RELANCE_MAX`), compteur dans
`.git/devin-local/relance/<session_id>.count`.
Coupe-circuit manuel : créer le fichier `.git/devin-local/relance/STOP` (le supprimer pour réarmer).

## Lots

- [x] Exemple : vague MC118–MC122 (clôturée le 2026-10-10 02:10, commit 78f5e11a)
