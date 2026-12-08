# Relance 1 de la tranche l3-5b (moment C de la vague 5)

La coordination a fait une relecture indépendante en lecture seule de `3e475072935118102614e53f5248fc02c847fa79`. Verdict :
« prête avec corrections ».

Points vérifiés et conformes :
- le filtre des porteurs ;
- l'extension, lue avant tout export ;
- la règle unique `expectedDocumentCarriers` ;
- l'avertissement ;
- le comportement par défaut ;
- les pannes ;
- l'accès limité.

Tu restes sur `claude/mandat-l3-5b`, avec les mêmes fichiers et les mêmes règles (`consignes/COMMUN.md`).

## À corriger (bloquant)

**B1. Une seconde diffusion du même point, dans le même format, range l'édition dans le porteur sans avertissement.**

Où : `DiffuseDialog.tsx`, environ l. 94, 98 et 107, avec `editionDocument` (`diffuse-steps.ts`, environ l. 67 ; règle de l3-4b :
même format, même document).

Scénario :
1. Claire diffuse le point du 14/01 en Word et coche « Rapport de comité ».
2. Elle rouvre « Diffuser… » sur ce même point, toujours en Word. `editionDocument` rend le porteur C, donc `documentId = C`.
3. La fenêtre montre la case **décochée** et la phrase « nouvelle version du document de la dernière édition », sans
   l'avertissement de j2.
4. « Diffuser » crée la version 3 du porteur, sans `checkCarrier` : si le porteur a été archivé entre-temps, l'import est refusé
   **après** l'écriture du fichier.

Correction :
- Si aucune case n'est cochée et que le document par défaut est un porteur connu, traite-le comme le porteur coché :
  - case cochée et grisée, avec la phrase « rangée comme nouvelle version de « Rapport de comité » (déjà choisi pour ce point) » ;
  - avertissement de j2 ;
  - `checkCarrier` avant l'export ;
  - `carrier` transmis à `diffuseReport`.
- Pour savoir si c'est un porteur indépendamment des droits, calcule `expectedDocumentCarriers(def, docs.list.map((d) => d.item))`
  dans `DiffuseFor`.
- Si le compte n'a plus le droit d'importer sur ce porteur, ne propose pas ce document par défaut. Retombe sur un nouveau
  document, et dis-le.

Ajoute :
- un essai d'intégration « seconde diffusion du même point au même format » ;
- un essai unit-web, avec la case grisée et l'avertissement ;
- une mutation.

Complète aussi la phrase du guide 04 proposée dans ta note.

## À corriger aussi (non bloquants)

1. Remets la documentation de `readCarriers` au-dessus de `readCarriers`, et non au-dessus de `CARRIER_RIGHTS`.
2. Lis l'extension avec `normalizedExtension` du noyau au lieu de `documentExtension`. Un fichier sans extension n'est pas proposé
   (choix prudent) : écris-le.
3. Si `detail.workingCopy` signale une copie de travail en cours (verrouillée par Word, par exemple), refuse avant l'export.
   Sinon, écris-le comme limite (Q12).
4. Ajoute à ta note deux limites : le coût des lectures `documents.get` (une par porteur, à chaque ouverture) et les droits
   essayés par des doubles.

## Fin

1. Rejoue :
   - tes essais et les voisins de ta consigne ;
   - la suite unit-web complète, avec l'historique complet ;
   - `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps` ;
   - ton e2e.
2. Ajoute à ta note une section « Relance 1 ».
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut.
