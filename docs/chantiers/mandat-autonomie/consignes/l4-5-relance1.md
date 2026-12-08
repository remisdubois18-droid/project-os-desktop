# Relance 1 de la tranche l4-5 (moment C de la vague 5)

La coordination a fait une relecture indépendante, en lecture seule, de la tête
`925fffbdfb0639678326aec48b992aed8b919c71`. Verdict : « prête avec corrections ».

Points jugés justes :
- les écritures ;
- « Annuler » ;
- le message ;
- les parts d'affectation ;
- le périmètre ;
- les fusions.

Tu restes sur `claude/mandat-l4-5`, avec les mêmes fichiers et les mêmes règles (`consignes/COMMUN.md`).

## À corriger (bloquant)

**C1. Règle des candidats recopiée (CH-12).**

`handover.ts`, environ l. 98-102 (`assigneeField`) et l. 155 (`citing`), refait `item.fields[key] === person` au lieu d'appeler
`designatedOn`.

Écart réel. `ROLE_TYPES.assignee` accepte un champ `text`. Exemple : un « Responsable » texte qui vaut « Paul ».
- La relève le propose et le réaffecte.
- `designatedOn` ne désigne pas Paul.
- Après la relève, « Ce qui me concerne » de Marie (S12-d) ne montre pas l'action.

Correction, sans toucher `designation.ts` : passe par `designatedOn`. Par exemple :
`designatedOn({ typeKey: item.typeKey, subject: { fields: { [key]: item.fields[key] } } }, person, def)`.
- Utilise cet appel pour le responsable et pour les champs à revoir.
- Retire la copie.
- Un responsable de type texte n'est jamais coché : liste-le « à revoir dans la fiche ». C'est le choix prudent.
- Ajoute un essai et une mutation.

**C2. Une action décochée exprès se recoche après une relecture, puis est écrite.**

`HandoverDialog.tsx`, environ l. 218 : `reload` remet tout coché, après « Réaffecter » et après « Annuler ».

Scénario :
1. Claire décoche A-4.
2. A-7 est refusée.
3. La liste est relue : A-4 est cochée de nouveau.
4. « Réaffecter » reprend A-4 contre son choix.

Correction :
- garde l'ensemble des actions décochées par la personne (`useRef`) ;
- remets-le à zéro quand la personne choisie change ;
- ne recoche jamais une action décochée.

Ajoute un essai unit-web : décocher A-4, refuser A-7, relire, puis vérifier que A-4 reste décochée.

## À corriger aussi (non bloquants)

1. **Refus de droit jamais reconnu.** `refusalWhy` teste `/^Accès refusé/`, alors que le serveur écrit « Opération refusée : … »
   (`core/access/decision.ts`) ou « Modification refusée : … » (`access/service.ts`). Reconnais ces deux formes et vérifie-le par
   un essai avec le message réel.
2. **Noms rognés et alias.** La ligne de charge regroupe des alias et des noms rognés (`workload.ts`, `personResolver`), par
   exemple « P. Durand » ou « Paul » suivi d'une espace. La relève les omet sans rien dire.
   - Dis-les, comptés et non cochés : « 1 action au nom approchant « P. Durand » : à revoir dans la fiche ».
   - N'écris rien pour eux.
3. **Accords.**
   - « les actions suivantes : » doit s'accorder avec une seule action.
   - « repris par … » doit s'accorder en « reprises ».
   - La légende « Actions de … à réaffecter » doit aussi s'accorder.
   - Passe par `plural()`.
4. **« Fermer » pendant l'écriture.** Rends « Fermer » inactif pendant l'écriture, pour ne pas perdre « Annuler ».
5. **Essais.**
   - S11-a : vérifie le motif du verrou.
   - Ajoute l'enchaînement `people.list` illisible → avertissement affiché.
   - En intégration, vérifie que les parts restent identiques après une relève.
6. **Note.** Écris comme limites :
   - les appels non gardés (`projects.get`, `items.get`) ;
   - l'hypothèse d'un `resourceField` différent du responsable.

## Fin

1. Rejoue :
   - tes essais et les voisins de ta consigne ;
   - la suite unit-web complète, avec l'historique complet ;
   - `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps` ;
   - ton e2e.
2. Ajoute à ta note une section « Relance 1 ».
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut.
