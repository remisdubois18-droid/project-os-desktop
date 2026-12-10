# Relance 1 de la tranche jalons-suites (moment C, CH-364)

Consigne de la coordination, après la relecture indépendante de ta branche `claude/mandat-jalons-suites` (tête `0f8da1462`).
Verdict : **prête avec corrections**, aucun point bloquant. Sur l'essentiel, la relecture est sûre : relevé calculé avant la
transaction au poste d'origine, jamais pris de l'appelant (seulement comparé, `CONFLICT` s'il diffère), jamais recalculé au rejeu ;
une seule règle des délégataires ; règles de décision et garde EXT-A-7 inchangées ; aucun `.css`.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de `consignes/jalons-suites.md`. Commence par
fusionner `origin/claude/mandat-autonomie-cp` dans ta branche (fusion, jamais de réécriture). Un commit par point au moins. Rejoue ce
que chaque point touche, puis tout le § 5 de ta consigne, `npm run lint:boundaries` (conforme attendu) et tout `tests/unit/`. Rejoue
aussi les e2e `mandat-f-jalons.spec.ts` et `mandat-f-trois-profils.spec.ts` (le nom `mandat-x-f1*` de ta consigne n'existe pas).

**Extension d'attribution (CH-364), acceptée et inscrite au registre** : `src/core/contracts/api/core.ts` (entrée `phases.assignRole`
seule : `absenceRecord?`, `absence.holder` et `.delegates` facultatifs, commentaire l. 476-479) ; dans `src/backend/modules/core/phases.ts`,
en plus de `roleViews` et `assignRole` : `writeAbsence`, `originAbsenceRecord`, `recordOf`, `AbsenceParam`, `AbsenceRecord`.

## R1. Essai : opération d'avant cette tranche, rejouée (C1)

Aucun essai ne rejoue une opération **sans** `absenceRecord` : l'essai « forme d'avant » appelle le noyau avec l'ancienne forme, donc
l'opération journalisée porte `absenceRecord` et le rejeu passe par `phases.ts:730`, jamais par `:731`. La mutation « l. 731 →
`return null` » ne rougit rien.
- Essai à deux postes : ôte `absenceRecord` de `sync_ops.params` avant l'envoi (ou rejoue la forme j4a telle qu'elle était journalisée),
  puis vérifie que le point, A et B concordent (titulaire, délégataires, texte de la colonne, empreintes répliquées).
- Mutation « `:731` → `return null` » : rouge attendu.

## R2. Essai : titulaire faux dans `absenceRecord`, délégataires justes (C2)

`staleHolder` (`phases.ts:846`) porte seul la garde. Retirée, un appel avec `absenceRecord.holder` faux serait accepté : l'origine
écrirait Marie, le point et les autres postes la personne envoyée.
- Essai : titulaire faux, délégataires justes → `CONFLICT`, rien d'écrit ni de journalisé.
- Mutation « `staleHolder` toujours faux » : rouge attendu.

## R3. Textes et code (remarques retenues)

- Les deux refus nouveaux disent « Relevé » (`phases.ts:737`, `:818`), mot retiré des textes visibles par j4a (C8) et j4b (R3). Forme
  retenue : « Titulaire et délégataires de l'absence manquants dans l'opération : rien n'a été appliqué. » (adapte la seconde au cas de
  l'appel interne). Essais à jour.
- `try { … } catch { return null; }` (`phases.ts:742-753`) avale toute erreur : ne rends `null` que sur une `PosError` (ou la classe
  d'erreur du service attendue), relance le reste. Essai ou mutation si simple.
- Commentaire du contrat `core.ts:476-479` : il dit encore que `holder` et `delegates` voyagent comme relevé. Aligne-le : c'est
  `absenceRecord` qui fait foi.
- `src/core/access/profiles.ts:417` : « l. 396-443 » est périmé (`assignRole` est aux l. 637-713). Mets la plage réelle (par exemple
  « noyau des jalons, l. 637-891 : … »), sans le mot « phase » (garde `equipe-droits-s2c-relecture-2b.test.ts:105`).
- `absenceRecord` accepté avec `absence.withdraw` ou sans `absence` (ignoré partout) : écris-le dans les limites de la note (aucun code
  exigé).

## R4. Note

- Ligne « Réplication » : « forme d'avant rejouée » est faux tant que R1 n'existe pas ; après R1, dis exactement ce que l'essai rejoue.
- « (6 essais en tout) » : le fichier en compte 7.
- Citation du Studio complète (« … Prévoyez un délégataire si besoin. »).
- Ligne du § 8 à proposer à la coordination : celle-ci (elle dit l'élargissement et le refus d'un poste ancien) :

```
| 2026-12-10 | `src/core/contracts/api/core.ts` (entrée `phases.assignRole` seule), `src/core/contracts/entities.ts` (chantier MANDAT-AUTONOMIE, vague 8, tranche jalons-suites, CH-364 ; EXT-A-4, EXT-A-6, EXT-A-10 ; D-297) | **Jalon réservé visible partout ; relevé de l'absence calculé au poste d'origine.** `ProjectRoleView.decides?` (points et clôture décidés par le rôle : `kind`, `phaseKey`, `pointKey`, `label`, `reserved` ; absent si le rôle n'en décide aucun) ; `ProjectRoleView.phases[].reserved?: true` (sortie à approbation réservée seulement) ; `phases.assignRole.absenceRecord?` (`{ holder, delegates }`, calculé au poste d'origine et ajouté à l'opération journalisée, `JOURNAL_ADDABLE_KEYS` de `src/backend/api/dispatcher.ts` ; envoyé par un appelant, seulement comparé, différent : `CONFLICT`) ; `phases.assignRole.absence.holder` et `.delegates` deviennent facultatifs (toute requête d'avant reste valable ; une opération d'avant est rejouée avec le relevé porté dans `absence`). Aucune migration. Un poste ou un point d'une version antérieure refuse une opération qui porte `absenceRecord` (R-ANCIEN, hors V1). | Additif ; élargissement (`holder`, `delegates` facultatifs) |
```

- Phrase du guide 05 (tenu par s21-options ; la coordination la posera) : place et texte exacts, dans la section « Rôles de projet —
  information seulement » (`05-phases-jalons.md:60`), nouveau paragraphe juste avant « **Absence du titulaire** » :

> Dans **Rôles du projet**, la colonne **Dans la méthode** dit ce que chaque rôle pilote et décide : le jalon de fin d'une étape,
> les points de validation et la clôture, suivis de « (approbation réservée) » quand la méthode lui réserve l'approbation (mandat
> D-288, tranche jalons-suites). Quand la fin de l'étape courante est réservée, **Mon travail → Décisions à prendre** le dit
> (« réservée à « Responsable du budget » ») et, pendant l'absence déclarée du titulaire, dit qui peut décider à sa place.

  Vérifie le texte contre l'écran réel avant de le proposer.
- Dis aussi : `sync_ops.params.absenceRecord` porte les noms du titulaire et des délégataires (comme `absence.holder` depuis j4a) ;
  la tranche anon-v2 relève ces noms dans l'export anonymisé.

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
