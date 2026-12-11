# Relance 1 de la tranche v4-suites (moment C)

**Relecture indépendante de la coordination.** Faite en lecture seule sur `f12164345b4d10c1cc63b2e777396ff83b4d8663`.
- Verdict : « prête à intégrer », avec les passages P-D, P-B, P-E et P-G.
- Ces quatre passages sont appliqués par la coordination sur l'assemblage local. Ne les refais pas.

Ce qui reste à corriger dans tes fichiers, sur ta branche `claude/mandat-v4-suites` (mêmes règles, `consignes/COMMUN.md`), est
décrit ci-dessous.

## 1. F — remplacements en trop dans l'export anonymisé (défaut de la tranche, à corriger)

`anonymize.ts`, environ l. 780-790 (cliché du point) et l. 822-838 (historique).

**Le défaut.** Les valeurs relevées aux deux nouveaux points entrent dans la table générale de remplacement sans les gardes que le
fichier a déjà. De plus, les clés « personne » de l'historique sont lues sur la définition **courante**. Trois cas concrets :
- **Changement de type.** Une migration `type_changed` (date ou liste vers personne) consigne d'anciennes dates dans
  l'historique, par exemple « 2027-03-01 ». Elles sont alors relevées comme des noms et remplacées par « Personne N » partout dans
  l'export : échéances d'autres éléments, `report_date`…
- **Valeur bouche-trou.** « ? » ou « - » saisi puis remplacé dans un champ « personne » : tout « ? » isolé devient
  « Personne N ».
- **Responsable de type `text`.** Une valeur figée comme « Prestataire » est remplacée partout.

**Correction.**
- Aux deux nouveaux points de relevé, ne relève pas une valeur si `columnOnlyWord(v)` ou `NUMERIC.test(v)` (aides déjà présentes
  dans le fichier), ni une valeur qui a la forme d'une date.
- Pour l'historique, ne relève que les champs dont le type, **au moment de l'événement**, était « personne ». Si ce n'est pas
  lisible, garde la clé courante mais applique les mêmes gardes.

**Essais d'intégration à ajouter.**
- Une migration date → personne ne remplace aucune date de l'export.
- « ? » saisi puis remplacé ne remplace aucun « ? ».
- Le cas « Jean Dupont » reste vert.
- Ajoute une mutation pour chacun.

**À rejouer.** Toute la suite `tests/integration/` : 46 fichiers utilisent `anonymizeOthers`, par exemple
`backup-anonymisation`, `equipe-droits-5-historique`, `editeur-anonymisation`, `cal-*`, `res-pers*`, `bao21-visa-anonymise`.

## 2. E — recompte silencieux dans un sous-cas

`bao16-dashboard.ts`, environ l. 48 et 54. Si `access.myPermissions` échoue, `report.list` n'est pas lu : les éditions sont
comptées et l'export ne dit rien.

**Correction.** Dans ce cas, applique la même phrase que l'écran pour une lecture échouée, par exemple
`editionsUnread ||= progressShown && !mine`. Ajoute un essai.

## 3. D — une seule règle, une fois P-D posé

La coordination pose P-D : la fenêtre reçoit les rôles de `PhasesTab` et de `ClosurePanel`.

**Correction.** Dans `DecisionRequestDialog.tsx`, remplace la branche `several` par la règle exacte de l'écran : rôles `?? []`,
puis `providedIds[0] ?? openCarrierIds[0]`.
- Retire le texte « plusieurs documents le portent » s'il ne sert plus.
- Adapte l'essai j3b correspondant.
- Écris dans ta note la phrase corrigée du guide 15 si elle change.

## Fin

1. Rejoue :
   - tes essais ;
   - toute la suite d'intégration ;
   - la suite unit-web complète, avec l'historique complet ;
   - `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps` ;
   - ton e2e.
2. Mets ta note à jour dans une section « Relance 1 » : commandes, résultats chiffrés, commits avec leur hash complet.
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut.
