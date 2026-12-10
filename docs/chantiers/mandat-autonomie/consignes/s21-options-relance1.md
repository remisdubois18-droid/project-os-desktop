# Relance 1 de la tranche s21-options (moment C, CH-367)

Consigne de la coordination, après la relecture indépendante de ta branche `claude/mandat-s21-options` (tête `296e39dfe`).
Verdict : **prête avec corrections**, aucun point bloquant. Le cœur est juste : aucune écriture, calculs réemployés (mêmes chiffres que
l'aperçu seul), décision par le chemin existant, fichiers du § 2, aucune feuille de style touchée.

**Choix de la coordination (réversibles)** :
- Q-S21-a : le rôle qui approuve reste la lettre « A » de la matrice RACI (aucune autre règle n'existe pour une demande).
- Q-S21-b : la trace « non retenue » est le statut « Rejetée » et son motif, posés par la personne sur la fiche ; aucun lien nouveau.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de `consignes/s21-options.md`. Commence par
fusionner `origin/claude/mandat-autonomie-cp` dans ta branche (fusion, jamais de réécriture). Un commit par point au moins. Rejoue ce
que chaque point touche, puis tout le § 5 de ta consigne, `npm run lint:boundaries` (conforme attendu) et tout `tests/unit/`.

**Extension d'attribution (CH-367)** : `src/core/stakeholders/recommended.ts`, fonction `recommendedRaci` seulement (R1) ; attentes
nommées des essais existants qui citent la liste des lignes de la matrice de l'exemple.

## R1. Le rôle qui approuve n'apparaît jamais avec les méthodes fournies (C1)

Aucune méthode fournie ne règle de matrice RACI ; l'exemple recommandé ne prend que les types « action » et « livrable »
(`recommended.ts:238-241`) ; le Studio n'a pas d'éditeur guidé des types d'activité RACI. Projet « par phases », deux demandes : « Qui
approuve » dit toujours « La matrice RACI ne couvre pas ce type de demande » ; l'e2e n'atteint « Marie Martin » qu'en réécrivant la
méthode par l'API (`mandat-s21-options.spec.ts:46-55`).
- Dans `recommendedRaci`, ajoute aux lignes de l'exemple les types qui portent le trait `change` (même borne de 20). L'exemple ne
  remplit aucune lettre : la personne choisit qui approuve, projet par projet (aucune règle métier inventée).
- Essais : l'exemple appliqué à « Méthode par phases » donne une ligne pour les demandes de changement ; la phrase « matrice RACI sur
  … » de `recommendedStakeholderAdditions` le dit. Rejoue `tests/unit/**recommended*`, `**module-blocks*` et les essais du Studio qui
  lisent ces additions.
- e2e : la lettre « A » posée par l'écran de la matrice (et non plus par l'API), si l'écran le permet ; sinon garde l'API et dis-le.
- Note et guide 05 : dis comment faire apparaître le rôle (exemple recommandé appliqué, lettre « A » dans la matrice du projet).

## R2. « Non retenue » au conditionnel (C2)

`optionsDecision` (`report-plan.ts:286-294`) classe « non retenue » toute demande en attente comparée à une demande approuvée ; la paire
n'est pas gardée et peut être quelconque. L'écran oriente alors une décision sur une déduction. Forme retenue, par exemple : « C-1 est
approuvée ; C-5 reste « En instruction ». Si C-5 était une autre option de la même demande, rejetez-la sur sa fiche pour garder la
trace « non retenue ». » Même retouche dans la cellule (`ReportSection.tsx:449`), pour deux demandes approuvées (`:332`), et dans le
guide 05 (l. 446-448). Essais unit-web et e2e à jour.

## R3. Mineurs retenus

- C3 : la rangée « Écart au budget » répète le montant : renomme-la « Prévu et enveloppe » (ou dis l'écart actuel et l'écart après
  l'option en réemployant `budgetVariances`, `report-budget.ts:320`, sans copie).
- C4 : `loading` ignore `reportedLinks` et `dueDays` (`ReportSection.tsx:568`) : ajoute-les ; essai si simple.
- C6 : projet non modifiable : une phrase comme `REPORT_READONLY` au lieu d'inviter à décider ; « pour votre compte » dans la phrase
  d'enveloppe de la comparaison.
- C7 : lecture en échec : la roue tourne sans fin. Dis l'échec par la phrase que les autres sections emploient, si elle existe ; sinon
  écris la limite.
- C8 : `useMemo` sur la paire et les données lues pour `compareOf` (`:577`).
- L'écran dit que la paire choisie n'est pas gardée (changement d'onglet, relance) : une demi-phrase à `COMPARE_RULE_NOTE`.

## R4. Note et guide 05

- Limites : deux options en attente comptent toutes deux dans le cumul « en attente » (`core/changes/impacts.ts:126`) jusqu'au rejet
  de l'une ; la demande d'origine n'est reliée à aucune option (C5). Une phrase au guide 05.
- Q-S21-a et Q-S21-b : réponses ci-dessus.
- Tu tiens le guide 05 : la coordination y posera à l'intégration les phrases de jalons-suites et de suites-libelles ; ne les
  écris pas, mais ne réécris pas non plus leurs sections (« Rôles de projet — information seulement », PV de mise en production).

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
