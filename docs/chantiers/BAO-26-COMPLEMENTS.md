# BAO-26 — Petits compléments : estimation à trois points, jalons ponctuels, glisser une date dans le calendrier, nivellement de la charge

- **Préalables** :
  - étapes 1 et 2 : aucun (l'étape 2 attend la réponse à la question 1 seulement pour les méthodes fournies) ;
  - étape 3 : **GANTT-LIENS intégré** (D-258 : il tient `critical-path.ts`, `successor-shift.ts` et `projects/gantt/**` pendant la vague) ;
  - étape 4 (nivellement) : **toutes les étapes de BAO-5 et de BAO-4, et GANTT-LIENS, intégrés** (ordre réel sur `workload.ts` :
    BAO-5 étape 1, BAO-4 étape 2, BAO-5 étape 2 — `docs/chantiers/BAO-5-RESSOURCES.md` l. 166-178) ; BAO-2 intégré d'abord si
    possible (feuilles seules) ; à lancer comme une **seconde session** (voir « Mission »).
  - **Ordre de lancement (coordination, 2026-11-19)** : les étapes 1 et 2 partent d'abord.
- **Branche** : `claude/bao-26-complements` (étape 4 : branche propre à la seconde session, nommée par la coordination)
- **UC** : UC-18 (charge : estimation, nivellement ; « aucun seuil de charge imposé », R-12) ; UC-16 (calendrier et frise : même
  élément, même identifiant dans toutes les vues) ; UC-09 (jalons composés dans le Studio) ; UC-15 (prochain jalon au tableau de
  bord). D'après `docs/USE_CASES.md` l. 22, 33, 34, 36.
- **État** : actif — session lancée le 2026-11-19 (D-259) ; étapes 1 (estimation à trois points) et 2 (jalons ponctuels) intégrées par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relues ; étape 3 intégrée (D-262) ; étape 4 (lissage de la charge) livrée sur `claude/bao-26-lissage` le 2026-11-27 (D-273), intégrée ; relance 1 de l'étape 4 (D-274) livrée sur la même branche le 2026-11-27, à intégrer
- **Niveau du modèle** : **niveau 1, Opus 5.5, effort moyen (confirmé par la coordination le 2026-11-19)**, pour les deux
  sessions. Raison : passages bornés dans des écrans de la coordination, gestes souris et clavier annulables, et (étape 4) un
  calcul de nivellement sur la charge, les marges et les calendriers. Aucun sujet de sécurité ni de donnée personnelle.
- **Mission** : Réponse du propriétaire (2026-11-19, D-259, mot pour mot) : « Maintenant aussi », pour le groupe des outils
  secondaires (analyse, valeur acquise, petits compléments, congés avec motif). Source : ligne BAO-26 du relevé
  `docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md` (l. 55) : « Petits compléments : estimation à trois points, jalons ponctuels,
  glisser une date dans le calendrier, nivellement de la charge » ; taille « petit à gros (nivellement) » ; valeur ★. Constats
  vérifiés au moment A (tête `4963815d`) :
  - **estimation à trois points** : rien dans le produit (`git grep -i "trois points|optimist|pessimist"` dans `src/` : seulement
    la fusion à trois points des réunions et des connecteurs, sans rapport). Le moteur de formules du noyau sait déjà la calculer
    (`src/core/domain/expressions.ts` l. 20-60 : `add`, `mul`, `div`, `round`).
  - **jalons ponctuels** : le trait `milestone` existe (`src/core/contracts/method.ts` l. 287) et il est déjà lu par le tableau de
    bord (`core/domain/cockpit.ts` l. 149-175 : « prochain jalon »), les rappels (`core/reminders/compute.ts` l. 169-213), le
    portefeuille et le Gantt (`projects/gantt/gantt-model.ts` l. 40-43, `isMilestoneType`). Mais **aucune méthode fournie ni de
    la bibliothèque n'a de type jalon** (`git grep "'milestone'"` : aucune méthode) ; le tableau de bord dit alors « La méthode du
    projet ne définit pas de jalons. » (`CockpitView.tsx` l. 347-348) ; la frise dessine un jalon comme une barre d'un jour
    (`TimelineView.tsx` l. 150-163, aucune lecture du trait).
  - **glisser une date dans le calendrier** : la vue Calendrier n'a aucun glisser (`CalendarView.tsx`, 223 lignes : un clic ouvre
    la fiche, l. 107-117).
  - **nivellement** : rien. La charge signale les surcharges (`core/finance/workload.ts` l. 485-500) sans rien proposer.

  Quatre étapes, **dans cet ordre, chacune livrable seule** :
  1. **Estimation à trois points (petit).** Une aide du Studio « Estimation à trois points » ajoute à un type du brouillon trois
     champs nombre (optimiste, probable, pessimiste), un champ calculé « Charge estimée » = arrondi de (O + 4 × P + Pe) ÷ 6, un
     champ calculé « Écart type » = arrondi de (Pe − O) ÷ 6, et un contrôle « optimiste ≤ probable ≤ pessimiste », qui ne
     s'applique **que si les trois champs sont remplis** (une carte sans estimation s'enregistre). Si le
     brouillon a un bloc de charge pour ce type, l'aide **propose** (case à cocher, décochée) d'y prendre « Charge estimée »
     comme champ de charge. Tout reste de la configuration de méthode : aucune table, aucune méthode d'API.
  2. **Jalons ponctuels (petit).** Une aide du Studio « Type Jalon » ajoute un type de trait `milestone` (un titre, une date de
     rôle `date`, un responsable facultatif, deux états « Prévu » et « Atteint »). La frise dessine un élément de ce trait comme
     un **point** à sa date (losange), avec « jalon » dans son nom accessible ; le calendrier marque « Jalon » sur sa pastille.
     Rien ne change pour les jalons d'étape (UC-20). Les méthodes fournies ne changent pas sans réponse (question 1).
  3. **Glisser une date dans le calendrier (petit, après GANTT-LIENS).** Une pastille se glisse sur un autre jour, à la souris
     **et au clavier**. La date écrite est celle que la vue montre (rôle date, sinon échéance). Si l'élément a aussi un début, sa
     durée en jours de travail est gardée, comme dans le Gantt. Un message propose « Annuler ». Aucune date d'un autre élément ne
     bouge d'elle-même (question 2).
  4. **Nivellement de la charge (gros) — seconde session, après BAO-5, BAO-4 et GANTT-LIENS.** Sur un projet, un calcul **propose**
     de repousser des éléments pour que la charge de chaque personne tienne dans sa capacité, d'abord dans leur marge. La personne
     voit la liste (avant, après, raison), coche ce qu'elle accepte, et applique en une seule action annulable. Rien n'est
     appliqué seul. Rien n'avance jamais. Les surcharges qu'on ne peut pas résoudre sont dites. Le nivellement du portefeuille
     (capacité partagée) est hors mission.

## Résultats attendus

- Étape 1 :
  - Aide pure du Studio (`src/core/studio-extras/three-point.ts` ou équivalent attribué) : elle rend un brouillon complet modifié,
    validé par `validateMethodDefinition`. Essai `tests/unit/bao26-trois-points.test.ts` : champs ajoutés, clés libres choisies
    sans collision, formule exacte, contrôle exact, bloc de charge inchangé si la case est décochée, changé si elle est cochée,
    refus clair si le type n'existe pas. Valeurs de la formule vérifiées sur le moteur réel (`applyFormulas`) avec des valeurs
    écrites à la main (O = 2, P = 4, Pe = 12 → 5 ; écart type 1,7 avec un chiffre après la virgule).
  - E2E `tests/e2e/bao26-trois-points.spec.ts` : dans le Studio, appliquer l'aide, publier, créer un projet, saisir 2, 4, 12 dans
    une carte : « Charge estimée » vaut 5 ; avec la case cochée, l'onglet Charge compte 5.
  - Contrôle : il ne s'applique que si les trois champs sont remplis. Essai : une carte sans aucune estimation, ou avec une
    seule, s'enregistre ; avec les trois, un ordre faux est refusé avec la phrase.
- Étape 2 :
  - Aide pure « Type Jalon » : `tests/unit/bao26-jalon.test.ts` (type valide, trait `milestone`, date de rôle `date`, deux états
    avec leurs catégories, clé libre).
  - Frise : un élément de trait `milestone` est dessiné comme un point, nom accessible « R-3 Mise en service, jalon le 12 mars
    2027 » ; un élément ordinaire reste une barre (essai `tests/unit-web/bao26-*.test.tsx`). Calendrier : mot « Jalon » sur la
    pastille. Tableau de bord : « prochain jalon » rempli (e2e `tests/e2e/bao26-jalons.spec.ts`, avec relance).
  - Le point et le mot « Jalon » suivent le **trait `milestone` seulement**. Essai : un type à seul rôle `date` sans le trait
    (une réunion, une décision datée) reste une barre, sans le mot.
  - Rejoue sans changement les e2e de la frise et du Gantt (`plan-pdf-frise`, `cal-planning-comptes`, `bao3-gantt`, `phases`).
- Étape 3 :
  - Souris : glisser une pastille d'un jour à un autre écrit la date par `items.update` avec `rev` ; « Annuler » remet l'ancienne
    valeur (relue avant, jamais écrasée si elle a changé depuis). Clavier : Alt + ← / → déplace d'un jour, Alt + ↑ / ↓ d'une
    semaine, annonce dans une zone `aria-live` ; « Annuler » atteignable au clavier. E2E `tests/e2e/bao26-calendrier.spec.ts`
    (souris et clavier, relance, la Liste et le Planning montrent la même date sous le même identifiant).
  - Élément avec début et échéance : la durée en jours de travail de la personne responsable (sinon de l'équipe, avec la mention)
    est gardée ; essai `unit-web` sur un week-end et un jour fermé.
  - Dépose sur un jour non travaillé de la personne responsable : permise, avec une phrase (D-136 (4) : une date n'est jamais
    déplacée par le produit). Projet clos, copie, compte sans droit `items.update` : pas de glisser, pas de raccourci, une phrase ;
    aucun appel refusé inscrit au Journal.
  - Successeurs : si des liens ne sont plus respectés, le message le dit et offre « Repousser les suivantes » (question 2) par
    l'aide de GANTT-LIENS ; le tout reste une seule action annulable.
  - L'écran et le guide disent : « dans le calendrier, les suivantes ne bougent que par le bouton » (dans le Gantt, elles sont
    repoussées dans le même geste : `docs/chantiers/GANTT-LIENS-TYPES.md` l. 76).
- Étape 4 (seconde session) :
  - Aide pure de nivellement : `tests/unit/bao26-nivellement.test.ts`, valeurs **écrites à la main** : deux tâches en surcharge
    la même semaine, la moins critique repoussée dans sa marge ; aucune marge : proposée à part, « repousse la fin du projet » ;
    élément terminé, annulé, jalon d'étape jamais proposé ; demi-journées ; capacité réduite des jours non travaillés ; surcharge
    impossible à résoudre dite ; résultat stable (même entrée, même proposition) ; borne du nombre d'éléments déplacés.
  - Écran : liste des propositions (élément, avant, après, raison, « dans sa marge » ou « repousse la fin »), cases, « Appliquer » ;
    une seule action annulable ; e2e avec relance et contrôle de l'onglet Charge après application (plus de surcharge).
- Toutes étapes : au moins trois mutations tuées par étape ; `npm run typecheck`, `npm run lint:boundaries` et les essais touchés
  verts ; guide mis à jour.

## Fichiers attribués (seuls modifiables)

- `src/core/studio-extras/**` (aides pures du Studio des étapes 1 et 2 ; dossier nouveau)
- `src/core/leveling/**` (étape 4 ; dossier nouveau)
- `src/renderer/features/complements/**` (module d'interface : emplacements du Studio, onglet ou bouton du nivellement)
- `src/renderer/features/projects/calendar-move/**` (étape 3 : glisser, clavier, annulation ; dossier nouveau)
- `src/renderer/features/projects/milestones/**` (étape 2 : dessin du point de la frise, mot « Jalon » ; dossier nouveau)
- `tests/unit/bao26-*.test.ts`
- `tests/integration/bao26-*.test.ts`
- `tests/unit-web/bao26-*.test.ts`
- `tests/unit-web/bao26-*.test.tsx`
- `tests/e2e/bao26-*.spec.ts`
- `tests/fixtures/bao26/**`
- `docs/chantiers/BAO-26-COMPLEMENTS.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/renderer/features/registry.ts` : une ligne d'import et `complementsFeature,` à la fin de `FEATURES` (après `peopleFeature`,
  l. 55 aujourd'hui ; d'autres chantiers de la vague s'ajoutent au même endroit, l'orchestrateur fixe l'ordre). Rien d'autre.
- `docs/guide/03-methodes-studio.md` : une section nouvelle « Estimation à trois points et type Jalon » à la fin du chapitre.
  BAO-11, BAO-12, BAO-14, BAO-15 et BAO-19 ajoutent aussi une section en fin de ce chapitre : ajouts seuls, l'orchestrateur
  fusionne.
- `docs/guide/04-projets-vues.md` : une section nouvelle « Glisser une date dans le calendrier » sous la section du Calendrier
  (l. 947 et suivantes), sans modifier une phrase existante ; **pas** dans la section « Le Gantt » (GANTT-LIENS l'écrit).
- `docs/guide/06-risques-budget.md` (étape 4) : une section nouvelle « Lisser la charge » à la fin de « Charge et capacité »
  (l. 58-86). BAO-4 et BAO-5 écrivent aussi dans ce chapitre : ajouts seuls, l'orchestrateur fusionne.

## Passages bornés

- `src/renderer/features/projects/views/CalendarView.tsx` (zone COORD, `UC16.multi-vues`), en **deux temps** (le même bouton
  est touché par les deux étapes) :
  - **étape 2 seulement** : un import, et dans le bouton de la pastille (l. 107-117) le mot « Jalon » de
    `projects/milestones/`. Rien d'autre à cette étape : ni `draggable`, ni dépose, ni clavier, ni zone `aria-live` ;
  - **étape 3 seulement** (après GANTT-LIENS) : les lignes d'import ; dans `dayCell` (l. 97-131), sur le `<td>` (l. 100), les
    gestionnaires de dépose fournis par `projects/calendar-move/` ; sur le bouton de la pastille (l. 107-117), `draggable`, les
    gestionnaires de glisser et de clavier ; une zone `aria-live` et le message « Annuler » rendus par un composant de
    `calendar-move/`, à la fin du rendu.
  Le clic qui ouvre la fiche (`ctx.openItem`, l. 111) ne change pas.
  Aucune autre ligne. Aucune logique de date écrite dans ce fichier.
- `src/renderer/features/projects/views/TimelineView.tsx` (zone COORD), étape 2 seulement : les lignes d'import, et dans le rendu
  d'une ligne (l. 140-163) une classe et un nom accessible de jalon pour un élément de trait `milestone` (fonction de
  `projects/milestones/`). La période reste celle de `planningSpan` (l. 59). Aucune autre ligne ; l'impression de la frise
  (`core/documents/timeline-print.ts`) n'est pas touchée (limite à écrire : le PDF garde une barre d'un jour).
- `src/renderer/components/icons.tsx` (zone COORD), seulement si une icône manque : des lignes d'export nommées nouvelles.
- **Aucun** passage sur `src/core/finance/workload.ts`, `src/renderer/features/finance/**`, `src/core/domain/critical-path.ts`,
  `src/core/domain/successor-shift.ts` ni `src/renderer/features/projects/gantt/**` : lecture et import seulement (voir l'ordre
  ci-dessous). Un besoin de les changer devient une demande.

## Règles de la session (communes aux chantiers de D-259)

- Lis `CLAUDE.md`, puis `docs/ARCHITECTURE_GUARDRAILS.md`, `docs/CONTRACTS.md` (§ 7 et journal § 8), et cette fiche.
- Pars de `claude/scr-integration` ; travaille et pousse **seulement** sur ta branche (ci-dessus). Commits en français,
  terminés par les deux lignes d'attribution de la session. Aucun identifiant de modèle dans le dépôt.
- **Ne modifie que les fichiers attribués.** Un fichier « partagé » ne reçoit que **tes propres ajouts** (lignes
  nouvelles, jamais une ligne existante modifiée), annoncés au journal de cette fiche ; l'orchestrateur les fusionne.
  Tout autre besoin (contrat d'un autre, fichier d'un autre chantier, `src/main/**`, `preload`, `backend-app.ts`,
  `src/backend/modules/types.ts`, `package.json` hors ligne attribuée) : écris une **demande** dans la section
  « Demandes au coordinateur » et continue le reste.
- Essais **rouges d'abord** (garde la sortie), puis verts ; prouve au moins trois mutations tuées. `npm run typecheck`,
  `npm run lint:boundaries` et les essais touchés doivent passer ; e2e seulement par
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs`. Un seul vitest à la fois.
- Aucune dépendance obligatoire à un serveur, un cloud ou une IA pour les fonctions essentielles. Toute dépendance
  nouvelle : licence évaluée et écrite avant adoption (produit sous licence propriétaire, R-09 et R-25 : pas de GPL ni
  d'AGPL dans le produit). Le produit ne lit jamais une variable d'environnement d'essai.
- Ne touche jamais `.github/` ; aucun workflow GitHub ; aucune exécution facturable.
- Tu ne prends aucune décision métier à la place du propriétaire : un choix ouvert va en « Questions au propriétaire ».
- Fin : journal de la fiche tenu (fichiers, preuves, limites, demandes), guide mis à jour s'il est attribué ; ne touche
  ni `docs/DECISIONS.md`, ni `docs/STATUS.md`, ni le registre (l'orchestrateur les tient à l'intégration).

## Précisions du moment A pour BAO-26

**Ordre sur les fichiers communs pendant la vague (à respecter)**

- `src/core/finance/workload.ts` (charge) est visé par **BAO-5** (ressources : plusieurs personnes ou un pourcentage par tâche,
  taux) et **BAO-4** (temps passés, reste à faire). Ordre réel, écrit dans leurs fiches : **BAO-5 étape 1, BAO-4 étape 2, BAO-5
  étape 2** (`docs/chantiers/BAO-5-RESSOURCES.md` l. 166-178), jamais deux en même temps. **BAO-26 vient en dernier et ne
  modifie jamais ce fichier** : l'étape 4 part après **toutes** les étapes de BAO-5 et de BAO-4 et après GANTT-LIENS, et
  importe ses fonctions exportées (`computeWorkloadDetailed`, `distributeLoadDetailed`, `periodOf`, `workloadDaysResolver`)
  telles qu'elles sont alors. Si elles ne suffisent pas, demande.
- Plusieurs personnes par tâche (BAO-5) : la durée d'un élément repoussé est gardée sur le calendrier de la **personne
  responsable**, sinon de l'équipe avec la mention, comme GANTT-LIENS (`docs/chantiers/GANTT-LIENS-TYPES.md` l. 291).
- Gantt et chemin critique : **GANTT-LIENS** tient `src/core/domain/critical-path.ts`, `src/core/domain/link-timing.ts`,
  `src/core/domain/successor-shift.ts` et `src/renderer/features/projects/gantt/**` pendant la vague (CH-128). Les étapes 3 et 4
  partent **après son intégration** et n'en font que des imports. `successor-shift.ts` et `link-timing.ts` n'existent pas encore
  à la base : c'est GANTT-LIENS qui les crée.
- BAO-2 (sous-tâches) change le modèle des éléments (parent, cumuls) : BAO-2 est intégré avant l'étape 4 si possible, et elle
  ne nivelle alors que les éléments feuilles ; sinon, elle l'écrit en limite.
**Étape 1 — estimation à trois points : réutiliser le moteur de formules (CH-12)**

- Champ calculé : `formula` d'un champ (`src/core/contracts/method.ts` l. 86, `Expression` l. 195-197) ; évaluation par
  `applyFormulas` / `formulaOrder` (`src/core/domain/expressions.ts` l. 111-165). N'écris **aucun** calcul de la moyenne en dehors
  de la formule.
- Contrôle « O ≤ P ≤ Pe » : conditions de comparaison entre champs (`otherField`, `method.ts` l. 108, 165) dans les contrôles du
  type ; lis comment le Studio les construit (`src/core/studio/condition-builder.ts`, `rule-editing.ts`) **sans les modifier**.
  **Piège** : une comparaison entre deux champs est « Faux si l'un des deux est vide » (`method.ts` l. 107-108) : écrit seul, le
  contrôle bloquerait toute carte sans estimation. Le contrôle ne s'applique que si les trois champs sont remplis (condition
  composée avec `filled` et `not`) ; essai : une carte sans aucune estimation, ou avec une seule, s'enregistre.
- Écart type à un chiffre après la virgule : `round` accepte `digits` (`src/core/domain/expressions.ts` l. 54-58).
- Emplacement du Studio : `studioInserts` (`src/renderer/features/types.ts` l. 66-85), cible `types`, comme
  `providers/index.tsx` l. 32 ou `packs/index.tsx` l. 15. Le module rend un brouillon complet validé ; le Studio l'applique comme
  une modification ordinaire (rien d'enregistré avant « Enregistrer »).
- Bloc de charge : `modules.finance.workload.types[].loadField` (`src/core/contracts/api/finance.ts` l. 45-63). **Piège** : un
  champ de charge calculé ne peut plus être saisi à la main ; dis-le dans l'aide avant la case à cocher.
- Libellés et clés : français, clés libres (`src/core/studio/ids.ts`). Unité affichée : celle du bloc de charge s'il existe.

**Étape 2 — jalons ponctuels**

- Trait `milestone` déjà réservé (`method.ts` l. 287, « réservé : jalons (UC-20) ») : aucune modification du contrat.
- **Frise et mot « Jalon » : trait `milestone` seulement** (`type.traits.includes('milestone')`, une ligne, pas de nouvelle
  aide). `isMilestoneType` (`projects/gantt/gantt-model.ts` l. 40-44) **n'est pas employée ici** : elle rend vrai aussi pour
  tout type à seul rôle `date` (une réunion ou une décision datée recevrait le losange et le mot « Jalon »). Essai : un type à
  seul rôle `date` sans le trait reste une barre, sans le mot.
- Un type à ce trait sort de certains rappels (`src/core/reminders/board-cards.ts` l. 69, `compute.ts` l. 213) : dis-le dans
  l'aide « Type Jalon » et au guide.
- Tableau de bord, rappels, portefeuille et Gantt lisent déjà le trait : ne les touche pas ; l'e2e vérifie l'effet.
- Méthodes fournies (`src/core/methods/builtin/*.ts`, zone COORD, versions figées par `tests/unit/builtin-frozen.test.ts`) :
  **aucune modification** sans réponse à la question 1. Les versions 1.4.0 et 1.5.0 de « simple » sont réservées (en-tête de
  `simple.ts` l. 11-16).

**Étape 3 — glisser dans le calendrier**

- Date montrée par la vue : `dateOf(def, i, 'date', 'due')` (`views/common.ts`, appelée dans `CalendarView.tsx` l. 59). Écris
  **cette** clé, lue par le rôle réel du type, jamais une clé devinée.
- Réutilise sans recopier (imports seulement) : `planMove` (`projects/gantt/gantt-model.ts` l. 166), `dropShift`
  (`projects/gantt/gantt-dates.ts` l. 76), `writeDates` et `undoChange` (`projects/gantt/gantt-write.ts` l. 49-64, 88), le calendrier
  par personne (`projects/gantt/gantt-row-days.ts`) — dans leur état **après** GANTT-LIENS : si GANTT-LIENS renomme `planMove`,
  `dropShift`, `writeDates` ou `undoChange`, suis-les. Annulation : modèle `undoRun`
  (`projects/views/automation-undo.ts`). Successeurs : le plan pur de `src/core/domain/successor-shift.ts` (GANTT-LIENS), jamais
  un second calcul.
- Jours de travail : `calendarFor` (`core/domain/workcal-resolve.ts`) et les mots de `core/domain/workday-words.ts` ; aucune
  nouvelle façon de compter (`addWorkdays`, `countWorkdays`, `core/domain/workdays.ts` l. 265-285).
- Filtre commun (`use-shared-filter.ts`) : un élément masqué ne se glisse pas ; le glisser ne change pas le filtre.
- Droits : `projectWritable`, `isCopy`, `permissionFor('items.update', projectId)` (`components/permissions.ts` l. 70-80). Aucun
  appel « pour voir » : un appel refusé s'inscrirait au Journal en équipe (défaut trouvé à D-257).
- Accessibilité : glisser seul ne suffit pas (clavier obligatoire). Alt + flèches sert déjà au Kanban, dans une autre vue :
  garde le même geste pour la même idée (déplacer) et dis-le au guide.

- Successeurs : dans le Gantt, les suivantes sont repoussées dans le même geste (GANTT-LIENS) ; ici, seulement par le bouton
  « Repousser les suivantes » (question 2). Les deux comportements coexistent : écris au guide et à l'écran « dans le
  calendrier, les suivantes ne bougent que par le bouton ».
**Étape 4 — nivellement (seconde session)**

- Aide pure dans `src/core/leveling/` : entrée = éléments, liens, calendriers, résultat de `computeWorkloadDetailed`, marges de
  `critical-path.ts` ; sortie = propositions (élément, dates avant et après, raison, « dans la marge » ou non) et surcharges
  restantes. Aucune horloge, aucune exception, résultat stable.
- Règles proposées (écrites à l'écran et au guide) : seulement repousser, jamais avancer (comme D-258) ; jamais un élément
  terminé ou annulé, un jalon, un élément d'un autre projet, un élément sans date ; d'abord dans la marge libre, puis dans la
  marge totale ; au-delà, proposé à part et décoché (« repousse la fin du projet », question 3) ; durée gardée en jours de
  travail de **son** calendrier ; successeurs repoussés par `successor-shift.ts` ; borne du nombre d'éléments déplacés.
- Application : une écriture par élément (`items.update` avec `rev`), une seule action annulable (modèle de GANTT-LIENS,
  « Écritures, une seule action annulable ») ; échec en cours : dire ce qui est écrit, garder « Annuler » pour cette partie. Il
  n'existe pas d'écriture groupée atomique : ne crée pas de méthode (limite à écrire ; demande si nécessaire).
- Où : un bouton « Proposer un lissage » dans un panneau du module `complements`, disponible quand la méthode a un bloc de charge
  (même règle que l'onglet Charge, `features/finance/index.tsx` l. 13-35, à lire sans modifier).

**Inventaires et listes figées à tenir**

- Aucune méthode d'API, aucune table, aucune migration dans ce chantier : **rien** à ajouter dans
  `src/backend/modules/sync/recovery-fields.ts`, `tests/integration/recovery-fields-inventory.test.ts`,
  `tests/integration/f3b-garde-inventaire.test.ts`, `tests/unit/migrations-frozen.test.ts`,
  `tests/integration/connectors-portees.test.ts`, `src/core/access/catalog.ts`, ni dans l'export anonymisé
  `src/backend/modules/backup/anonymize.ts`. Si un besoin de méthode apparaît, arrête-toi et écris une demande.
- `tests/unit/presets-sans-assistant.test.ts` : non concerné (aucune lecture nouvelle).
- Essais d'autres chantiers à rejouer, qui peuvent rougir : e2e du Calendrier (`T8-VUES`, `TL3C-EXPORT-VUES`), de la frise
  (`plan-pdf-frise`, `cal-planning-*`, `t8-planning-echelle-couloirs`), du Gantt (`bao3-gantt`, `gantt-liens*`), du Studio
  (`studio.spec.ts`), du tableau de bord (« prochain jalon »). S'il en devient un rouge pour une raison légitime, écris une
  demande : l'orchestrateur l'adapte.
- Fin : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-26`.


**Lancement de l'étape 4 (D-273, 2026-11-27, ORCH)**

- Préalables remplis : BAO-5 étapes 1 et 2, BAO-4 étape 2 et ses relances, GANTT-LIENS et BAO-2 intégrés et vérifiés (D-260, D-262,
  D-267) ; étape 3 de ce chantier intégrée (D-262). Seconde session, **niveau 1, Opus 5.5, effort moyen** ; branche
  `claude/bao-26-lissage` (nommée par la coordination), depuis la tête de `claude/orch-sauvegarde`. *(Orchestrateur, D-273.)*
- La consigne ci-dessus date du 2026-11-19 : la session relit chaque numéro de ligne cité sur sa base ; s'il a bougé, elle garde le
  même contenu borné et le dit au journal. `src/core/finance/workload.ts` et `critical-path.ts` sont **lus, jamais modifiés**.
  *(Orchestrateur, D-273.)*
- Guide 06 : fichier partagé avec la session BAO-8 des années (section « Par année et par nature »), en même temps : n'écrire que la
  section du lissage, aucune phrase d'une autre section. Questions 106 à 108 appliquées en attendant (non bloquantes). *(Orchestrateur, D-273.)*

## Demandes au coordinateur

(aucune pour l'instant)

## Questions au propriétaire

1. **Ajouter l'estimation à trois points et un type « Jalon » aux méthodes fournies ?** Cela fait une nouvelle version de
   « Simple » (1.7.0 au moins) et de « Par phases ». Proposition appliquée en attendant : les méthodes fournies ne changent pas ;
   les deux sont proposés par une aide du Studio, qu'on applique à sa propre méthode.
2. **Glisser une date dans le calendrier : repousser aussi les tâches qui suivent, comme dans le Gantt ?** Proposition appliquée
   en attendant : seule la date glissée change ; si des liens ne sont plus respectés, un bouton « Repousser les suivantes » le
   propose (une seule action annulable), jamais de lui-même.
3. **Lissage de la charge : peut-il proposer de repousser la fin du projet ?** Proposition appliquée en attendant : il propose
   d'abord dans les marges ; ce qui repousse la fin est montré à part, décoché, et la personne choisit.
4. **Lissage : un élément déjà commencé peut-il être repoussé ?** (règle non écrite à la fiche ; étape 4, 2026-11-27) Proposition
   appliquée en attendant (choix prudent) : non — un élément dont le début est avant le jour de l'écran n'est jamais proposé (raison
   « déjà commencé ») ; de même, un élément suivi par une tâche d'un autre projet ou sans dates, ou dont le repoussement pousserait un
   jalon, n'est pas repoussé (le lien ne serait pas vérifié). Proposé à l'écran et au guide ; à confirmer ou à élargir. **Répondue** (D-274, réponse 7) : une tâche commencée n'est proposée que dans sa marge libre ; appliqué à la relance 1 de l'étape 4.

## Journal

2026-11-19 — fiche écrite au moment A (D-259).
2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.
2026-11-19 — session lancée (étapes 1 et 2). `check-overlaps --statique --chantier BAO-26` avant le premier changement :
« aucun chevauchement trouvé » (avertissements UC_PARTAGE UC-16 et UC-18 seulement, connus).
2026-11-19 — **étape 1 (estimation à trois points) livrée sur la branche**, poussée seule. UC-18 (estimation de charge),
UC-11 (formule et contrôle de la méthode). Fichiers : `src/core/studio-extras/three-point.ts` (aide pure),
`src/renderer/features/complements/{index.tsx,ThreePointInsert.tsx,complements.css}` (emplacement `types`, ordre 40),
`tests/unit/bao26-trois-points.test.ts`, `tests/e2e/bao26-trois-points.spec.ts` ; partagés (ajouts seuls) :
`src/renderer/features/registry.ts` (import + `complementsFeature,` après `peopleFeature`),
`docs/guide/03-methodes-studio.md` (section « Estimation à trois points et type Jalon », partie étape 1). Preuves :
essai unitaire rouge d'abord (module absent : « Test Files 1 failed, no tests »), puis 7/7 verts ; mutations tuées 5/5
(poids 4→3 : 2 échecs ; garde `filled` retirée : 1 ; écart type sans décimale : 1 ; case ignorée : 1 ; P < Pe strict : 1) ;
`npm run typecheck` et `npm run lint:boundaries` verts ; unit-web touchant le registre (8 fichiers, 75 essais) verts ;
`node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` : `bao26-trois-points` vert
(Studio → publication → carte sans estimation enregistrée → ordre faux refusé avec la phrase → 2, 4, 12 : « Charge
estimée » 5, écart type 1,7 → onglet Charge « 5 j » → relance) ; `studio.spec` (3) et `packs.spec` (1) rejoués verts.
Choix de mise en œuvre : juge `validateMethodDefinition` en ne retenant que les problèmes **nouveaux** (comme
`applyFormulaToDraft`) ; si le type a un formulaire en sections, une section « Estimation à trois points » est ajoutée ;
l'ancien champ de charge reste dans le type quand la case est cochée. Limite : la fiche affiche « 1.7 » (point décimal) pour
tout champ calculé, comportement existant hors de ce chantier.
2026-11-19 — **étape 2 (type Jalon, jalons ponctuels) livrée sur la branche**, poussée seule. UC-09 (type composé dans le
Studio), UC-16 (frise et calendrier : même élément, même référence), UC-15 (prochain jalon au tableau de bord). Fichiers :
`src/core/studio-extras/milestone-type.ts` (aide pure : type de trait `milestone`, champ `date` de rôle `date`, responsable
facultatif de rôle `assignee`, workflow propre « Prévu » (todo) / « Atteint » (done), vues choisies — frise et calendrier
proposées cochées) ; `src/renderer/features/complements/MilestoneTypeInsert.tsx` (emplacement `types`, ordre 41), `index.tsx`,
`complements.css` ; `src/renderer/features/projects/milestones/{milestone-marks.ts,MilestoneWord.tsx,milestones.css}` (trait
`milestone` seulement, `isMilestoneType` non employée) ; essais `tests/unit/bao26-jalon.test.ts`,
`tests/unit-web/bao26-jalons.test.ts`, `tests/e2e/bao26-jalons.spec.ts`. Passages bornés : `TimelineView.tsx` (une ligne
d'import ; dans le rendu d'une ligne, `point`, l'infobulle et le nom accessible de jalon, la classe `is-milestone` — les deux
lignes `title`/`label` modifiées sont l. 139-140, juste avant le bloc l. 140-163 cité ; `planningSpan` inchangé ; le losange est
tracé en CSS sur le bouton existant, sans changer sa position ni sa largeur) ; `CalendarView.tsx` (un import et
`<MilestoneWord>` dans le bouton de la pastille ; ni glisser, ni clavier, ni `aria-live`). Partagé (ajouts seuls) :
`docs/guide/03-methodes-studio.md` (partie « type Jalon » de la section). Preuves : essais rouges d'abord (aide absente :
« Cannot find module » ; vues d'avant : 2 échecs sur 3 dans `bao26-jalons`), puis verts (3 + 3) ; mutations tuées 6/6 (règle
`isMilestoneType` à la place du trait : 3 échecs ; classe `is-milestone` retirée : 1 ; mot « Jalon » partout : 1 ; nom accessible
sans « jalon » : 2 ; « Atteint » en catégorie active : 1 ; rôle `due` au lieu de `date` : 1) ; `npm run typecheck`,
`npm run lint:boundaries` verts ; `node scripts/build.mjs` puis e2e `bao26-jalons` vert (Studio → publication → prochain
jalon au tableau de bord → point de la frise nommé « J-1 Mise en service, jalon le … » → « Jalon J-1 Mise en service » au
calendrier, réunion du même jour sans le mot → relance) ; e2e rejoués verts (21/21) : `plan-pdf-frise`,
`cal-planning-comptes`, `cal-planning-references`, `bao3-gantt` (3), `phases`, `cockpit`, `t8-calendrier-semaine` (3),
`t8-planning-echelle-couloirs` (4), `tl3c-export-vues` (6) ; `bao26-trois-points`, `studio.spec` (3) et `packs.spec` rejoués
verts à l'étape 1.
2026-11-19 — **suites complètes** sur la branche (étapes 1 et 2) : `npx vitest run tests/unit-web` : 323 fichiers, 3 364 essais
verts ; `npx vitest run tests/unit` : 853 fichiers verts, 2 ignorés, **4 en échec (14 essais), tous du composant OneNote
facultatif** (`formats-matrix`, `formats-pieces`, `one-wasm-component`, `one-wasm-parity` : « Module absent
build/one/win32-x64/project-os-one.wasm », composant non préparé dans ce conteneur), sans lien avec BAO-26.
`node scripts/controle/check-overlaps.mjs --statique --chantier BAO-26` à la fin : « aucun chevauchement trouvé »
(avertissements UC_PARTAGE UC-16 et UC-18 seulement).

**Bilan de la session (étapes 1 et 2)** — UC couverts : UC-18 (estimation), UC-11 (formule et contrôle de méthode), UC-09,
UC-16, UC-15. Étapes livrées sur la branche : 1 et 2 (chacune poussée seule) ; étapes 3 et 4 non commencées (attendent
GANTT-LIENS, et BAO-5, BAO-4 pour l'étape 4). Aucune méthode fournie modifiée ; aucune méthode d'API, table ni migration.
Limites : la fiche d'un élément affiche un champ calculé décimal avec un point (« 1.7 »), comportement existant ; l'export PDF de
la frise (`core/documents/timeline-print.ts`, non touché) dessine encore un jalon comme une barre d'un jour ; la fenêtre
« +N autres » du calendrier (`CalendarDayDialog.tsx`, hors passage) n'écrit pas « Jalon » ; dans une méthode à étapes,
l'encart « Prochain jalon » reste celui du jalon d'étape (comportement existant) ; l'aide « Type Jalon » ne rend pas la date
obligatoire (un jalon sans date va dans « Non planifiés ») ; essais seulement sous Linux, jamais par une personne. Décisions
ouvertes : questions 1 à 3 ci-dessus (inchangées).

## Relance 1 (2026-11-19) — corrections de la relecture adverse indépendante (« à corriger (léger) »)

Étapes 3 et 4 : non commencées (toujours non permises). Aucun fichier hors attribution touché ; registre, STATUS, DECISIONS et
§ 8 de `CONTRACTS.md` laissés à l'orchestrateur. Les échecs du lecteur OneNote (`build/one` absent) n'ont pas été touchés.

**Point 1 — contrôle O ≤ P ≤ Pe modifiable dans le Studio : fait.**
- `src/core/studio-extras/three-point.ts` : `orderCondition(k, lower, upper)` (l. 93) rend maintenant, « à plat »,
  `any[not filled O, not filled P, not filled Pe, lower lte upper]` ; `addThreePointEstimate` crée **deux** règles :
  `estimation_trois_points` (O ≤ P) et `estimation_trois_points_suite` (P ≤ Pe), même sens et même garde « trois champs remplis ».
  `THREE_POINT_RULE_MESSAGE` est remplacé par `THREE_POINT_RULE_MESSAGES` (l. 31 : deux phrases ; les deux s'affichent si les deux
  ordres sont faux). `ThreePointKeys` gagne `ruleLikelyPessimistic`.
- `tests/unit/bao26-trois-points.test.ts` : essai « contrôles… chaque ordre faux avec sa phrase » (dont les deux ordres faux à la
  fois) et essai « chaque contrôle est à plat » (`toBuilder` lit chaque contrôle en `or` de quatre lignes : trois « n'est pas
  renseigné » et un « est inférieur ou égal à » entre champs). `tests/e2e/bao26-trois-points.spec.ts` : 5/4/12 → seule la phrase
  O ≤ P ; 9/5/1 → les deux phrases ; puis 2/4/12 enregistre.
- Guide `docs/guide/03-methodes-studio.md` : « deux contrôles… s'ouvrent et se modifient dans le constructeur simple ».
- Essai rouge d'abord (sortie gardée) : `Test Files 1 failed … Tests 4 failed | 4 passed (8)` ; vert : `9 passed (9)`.
  Mutations tuées : forme imbriquée rétablie (1 échec : essai « à plat »), sens `lte` inversé (2 échecs).
- Non fait : je n'ai pas ouvert l'écran du Studio pour y voir le contrôle ; la preuve est `toBuilder` (la fonction même qui
  décide de l'offre « Remplacer par le constructeur simple »), pas un parcours à la souris.

**Point 2 — mineurs.**
- *Jalon avec début et échéance* : écrit en limite au guide (`docs/guide/03-methodes-studio.md`, fin de la section, l. 611 et
  suivantes). Constat : la frise place alors le losange au **milieu** de la période (`TimelineView.tsx` l. 141-156, losange centré
  sur la barre) alors que le nom accessible et l'infobulle donnent l'échéance. Non corrigé (hors consigne) ; conseil au guide :
  ne renseigner que la date.
- *`ThreePointInsert.tsx`* : l. 26 `hasThreePointEstimate(type)` (nouvelle fonction pure, `three-point.ts` l. 69, règle
  `estimation_trois_points*`) ; bannière d'avertissement (`data-three-point-already`) et bouton **grisé** (`disabled={already || …}`).
  L'aide pure reste permissive (ses clés `_2` sont testées). Essai rouge : `Tests 1 failed | 8 passed (9)` (fonction absente) ;
  mutation (préfixe changé) tuée ; e2e : après un premier ajout, avertissement visible et bouton grisé.
- *`useMemo`* : le défaut était `block` dans les dépendances (objet neuf à chaque rendu : la mémoire ne servait jamais) ;
  l. 25-28 les dépendances sont `already` et `hasBlock` (booléens). Je n'ai pas trouvé de `useMemo` à « ≈ l. 339 » (le fichier a
  130 lignes, `TimelineView.tsx` 309) : j'ai pris celui-ci ; à confirmer par la relecture si c'en était un autre. Celui de
  `MilestoneTypeInsert.tsx` (l. 17, 22) sert déjà (dépendances stables).
- *`newObjectType`* : fait pour le type (`milestone-type.ts` l. 55 : clé, préfixe unique et structure de base du Studio ; le reste
  est surchargé). `newWorkflow` **non repris** : il impose trois états (« À faire / En cours / Terminé ») et le jalon en a deux ;
  on n'en garderait que la clé, ce qui n'est pas une réutilisation.

**Commandes exécutées (décomptes recopiés de la sortie).**
- Correction d'une erreur de mon début de session : `node_modules` était absent, mon premier `npm run typecheck` n'avait donc pas
  réellement tourné ; installé par `npm ci --ignore-scripts` (Electron sans binaire téléchargé), puis tout rejoué.
- `npm run typecheck` : sortie 0 (fin). `npm run lint:boundaries` : « Frontières d'architecture : conformes. »
- `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-26` : « aucun chevauchement trouvé » (début et fin ;
  avertissements UC_PARTAGE UC-16 et UC-18 seulement, connus).
- `npx vitest run` (un à la fois) : `bao26-trois-points` 9/9 ; `bao26-jalon` 3/3 ; `unit-web/bao26-jalons` 3/3 ; `builtin-frozen` 5/5.
- `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` : `bao26-trois-points` + `bao26-jalons` +
  `studio.spec` : « 5 passed (26.2s) ».
- Non rejoué cette fois : les suites complètes `tests/unit` et `tests/unit-web` ; seuls les fichiers touchés l'ont été.

## Étape 3 (2026-11-20, vague D-262) — glisser une date dans le calendrier

Session lancée sur `claude/bao-26-complements`, partie de `claude/scr-integration` (`a8d14f0`, qui contient déjà les étapes 1 et 2 et la
relance 1). GANTT-LIENS intégré : `successor-shift.ts`, `link-timing.ts`, `gantt-shift.ts` présents et seulement importés. Étape 4 non
commencée (attend BAO-4 étape 2 et BAO-5 étape 2). `check-overlaps --statique --chantier BAO-26` au début et à la fin : « aucun chevauchement
trouvé » (avertissements UC_PARTAGE UC-16 et UC-18 seulement, connus).

**UC servis** : UC-16 (calendrier : même élément, même référence dans le Calendrier, la Liste et le Planning ; date changée dans la vue).

**Fichiers.**
- Nouveaux (attribués) : `src/renderer/features/projects/calendar-move/calendar-move-plan.ts` (plan pur : `shownDateKey` lit la clé du rôle
  `date`, sinon `due`, comme `dateOf(def, i, 'date', 'due')` ; `planCalendarMove` : la date montrée prend exactement le jour visé ; si elle
  est la fin (`dueKeyOf`) et que le début est écrit, le début est décalé de `workdayGap` jours de travail par `shiftWorkdays`, à travers
  `planMove` du Gantt ; jours non lus : jours du calendrier, dit ; `keyDelta` : Alt + ← / → ±1 jour, Alt + ↑ / ↓ ±7) ;
  `calendar-move-messages.ts` (phrases) ; `use-calendar-move.tsx` (gestionnaires de glisser, de dépose et de clavier, droit `items.update`
  lu sans trace par `decisionFor` seulement pour un projet modifiable et non copié, écriture `writeDates` avec `rev`, annulation
  `undoChange`, successeurs par `successorWrites` → `planSuccessorShift`, écrits par `writeShift` seulement au bouton « Repousser les
  suivantes », annulation unique `{ kind: 'shift', steps: [geste, ...suivantes] }`, zone `aria-live`, focus rendu à la pastille dans sa
  nouvelle case, sinon à « Annuler ») ; `calendar-move.css` ; essais `tests/unit-web/bao26-calendrier.test.ts`,
  `tests/e2e/bao26-calendrier.spec.ts`.
- Passage borné `src/renderer/features/projects/views/CalendarView.tsx` (+6 lignes, 1 modifiée) : une ligne d'import ; **une ligne d'appel
  du crochet** `const move = useCalendarMove(ctx);` (avec une ligne de commentaire) juste après `late` — non citée mot pour mot par la
  fiche, mais nécessaire pour que les gestionnaires et le message partagent un état ; sur le `<td>` de `dayCell`,
  `{...move.cellProps(iso)}` ; sur le bouton de la pastille, `{...move.chipProps(i)}` (`draggable`, glisser, clavier,
  `aria-keyshortcuts`) ; `{move.bar}` à la fin du rendu. Le clic `ctx.openItem(i.id)` est inchangé ; aucune logique de date dans la vue
  (essai de source).
- Partagé (ajout seul) : `docs/guide/04-projets-vues.md`, section nouvelle « Glisser une date dans le calendrier » insérée après le
  dernier paragraphe de la section du Calendrier (« Ce qui est gardé »), avant « Le Gantt » ; aucune phrase existante modifiée.

**Commandes exécutées (sorties réelles).**
- `npm run typecheck` : sortie 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
- Essai rouge d'abord (module `calendar-move/` retiré et `CalendarView.tsx` remis à la base) : `npx vitest run
  tests/unit-web/bao26-calendrier.test.ts` → « Test Files 1 failed (1) / Tests no tests » (import introuvable). Premier passage avec le
  code : « Tests 1 failed | 13 passed (14) » — vrai défaut trouvé : une copie gardait le glisser si un droit lu plus tôt restait en
  mémoire ; corrigé (`can = !copy && writable && droit`), puis « 14 passed (14) ».
- Mutations tuées 6/6 (`calendar-move-plan.ts`) : date montrée alignée au lieu d'être gardée telle quelle (2 échecs) ; écart en jours
  du calendrier au lieu de jours de travail (3) ; Alt + ↑ d'un jour au lieu d'une semaine (1) ; jour non travaillé jamais signalé (2) ;
  type à rôles date et échéance : échéance écrite à la place de la date montrée (1) ; échéance lue avant la date (1).
- Voisins unit-web et unit (un vitest à la fois) : `bao26-calendrier`, `bao26-jalons`, `t8-calendrier-ecrans`, `t8-calendrier-textes`,
  `gantt-liens-ecran`, `gantt-liens-suites-bao3`, `bao3-bascule-gantt`, `onglets-projet-garde` et les 19 essais `tests/unit` qui lisent le
  guide : « Test Files 28 passed (28) / Tests 319 passed (319) ».
- `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` : `bao26-calendrier` + `bao26-jalons` +
  `t8-calendrier-semaine` (3) + `tl3c-export-vues` (6) + `gantt-liens` + `bao3-gantt` (3) : « 15 passed (45.6s) » ; puis
  `bao26-calendrier` seul avec la partie « projet clos » ajoutée : « 1 passed ». Parcours e2e : A-1 (8 → 12 mars 2027) glissée au 17 →
  début au 11 (durée gardée, jours de l'équipe), phrase « 1 suivante ne respecte plus son lien : A-2. Dans le calendrier, les suivantes
  ne bougent que par le bouton. » ; A-2 inchangée ; « Repousser les suivantes » → A-2 au 18-19 ; un seul « Annuler » remet A-1 et A-2 ;
  clavier Alt + → (vendredi → samedi : permis, phrase du jour non travaillé, focus sur la pastille), « Annuler » par Entrée, Alt + ↓
  (une semaine) ; Liste « Actions » et Planning : A-1 au 19/03/2027 ; relance : gardé ; projet clos : `draggable="false"`, aucun
  `aria-keyshortcuts`, dépose refusée, Alt + → dit la phrase, aucune date écrite.
- Erreurs de ma part corrigées en route : l'essai était d'abord en `.test.tsx` (non pris par vitest : « No test files found ») ; une
  attente de l'e2e était fausse (début au 10 calculé avec un jour fermé qui n'existe que dans l'essai unitaire ; le produit donnait 11,
  juste).

**Limites.**
- Le glisser de l'e2e envoie les événements HTML du glisser (`dragstart`, `dragover`, `drop`, `dragend`) aux vrais éléments : le glisser
  natif de Playwright ne passe pas dans Electron (`dragTo` n'a rien déclenché ; aucun autre e2e du dépôt ne l'emploie). Le geste réel
  à la souris n'a pas été fait par une personne.
- Compte d'équipe sans droit `items.update` : couvert par le code (même branche que la copie et le projet clos) et l'essai de rendu (droit
  inconnu ou absent : rien de glissable), **pas** par un e2e en équipe ; l'absence de refus inscrit au Journal repose sur `decisionFor`
  (aucun appel « pour voir »), non relue dans un Journal réel.
- Successeurs : le plan prend **tous** les éléments du projet (pas seulement les types du calendrier) ; une suivante sans date de rôle
  est « non déplacée » avec sa raison. Phases (jalons d'étape) non lues ici.
- Un type à rôles `date` **et** `due` dont la date est renseignée : seule la date montrée change, sans durée gardée (le début se rapporte
  à l'échéance).
- Phrases des dates en `JJ/MM/AAAA` (comme le Gantt). Essais seulement sous Linux. Suites complètes `tests/unit` et `tests/unit-web` non
  rejouées (fichiers touchés et voisins seulement).

**Demandes au coordinateur** : aucune nouvelle. **Questions au propriétaire** : question 2 inchangée (proposition appliquée : bouton
« Repousser les suivantes », jamais d'eux-mêmes).

## Relance 1 de l'étape 3 (2026-11-20) — réserves mineures de la relecture indépendante (« conforme avec réserves »)

Partie de la tête de `claude/bao-26-complements` (`97b9a26`). Seules les quatre réserves sont traitées.

**Corrections.**
1. Liens non lus (`links.data` vaut `null` : pas le droit `links.list`, ou liens pas encore lus) : la phrase du geste dit désormais
   « Dépendances non lues : suivantes non vérifiées. », sans bouton ; « Repousser les suivantes » dit la même phrase si les liens
   deviennent illisibles entre-temps (au lieu de ne rien faire). `REPORT_DEPS_UNREAD` de BAO-15 n'est **pas** réemployé : il vit dans
   `src/renderer/features/changes/ReportSection.tsx` de la branche `claude/bao-15-changements`, non intégrée ici, et parle de successeurs
   « non repoussés » ; phrase propre `DEPS_UNREAD` (`calendar-move-messages.ts`), à rapprocher à l'intégration si le coordinateur le veut.
2. Contrôle des suivantes : il reçoit la période de planning de l'élément **après** le geste (`spanAfterMove` → `planningSpan`, la même
   lecture que « Repousser les suivantes »), et non plus `start = end = date` pour un type à rôles `date` et `due` dont la date est
   renseignée (cas qui pouvait annoncer à tort des suivantes en retard). Phrases et offre du bouton sorties dans une fonction pure
   `successorsReport` (`calendar-move-plan.ts`) pour être essayées.
3. Essai « droit refusé » ajouté (`rights.value = false` : phrase `READONLY_RIGHTS`, rien de glissable, aucun raccourci).
4. `dropShift` du Gantt n'est pas réemployé parce qu'il ramène la date déposée au jour de travail suivant, ce que D-136 (4) interdit
   ici (la date prend exactement le jour visé, la vue le dit) ; le plan passe par `planMove` avec son propre décalage.

**Écart au passage borné, à accepter par le coordinateur** : `CalendarView.tsx` l. 54-55 porte deux lignes que la fiche ne cite pas
— le commentaire `// Glisser une date (BAO-26, étape 3) : …` et l'appel `const move = useCalendarMove(ctx);`. Sans cet appel unique, les
gestionnaires des cases, ceux des pastilles et la zone du message ne partageraient pas un même état. Aucune logique de date n'y est écrite.

**Fichiers modifiés** : `src/renderer/features/projects/calendar-move/calendar-move-plan.ts` (`spanAfterMove`, `successorsReport`),
`calendar-move-messages.ts` (`DEPS_UNREAD`), `use-calendar-move.tsx` (emploi des deux fonctions ; `pushSuccessors` dit `DEPS_UNREAD`),
`tests/unit-web/bao26-calendrier.test.ts` (4 essais), cette fiche. `CalendarView.tsx` non touché dans cette relance.

**Commandes exécutées (sorties réelles).**
- Rouge d'abord : `npx vitest run tests/unit-web/bao26-calendrier.test.ts` → « Tests 3 failed | 15 passed (18) » (`spanAfterMove is not a
  function`, `successorsReport is not a function`) ; l'essai « droit refusé » passait déjà (couverture manquante, pas un défaut).
  Avec le code : « Tests 18 passed (18) ».
- Mutations tuées 5/5 : période = date montrée seule (l'ancien défaut, 2 échecs) ; liens non lus sans phrase (l'ancien défaut, 1) ;
  bouton non offert quand des suivantes sont en retard (1) ; champs d'avant le geste gagnant sur ceux du geste (1) ; droit refusé sans
  phrase de refus dans `use-calendar-move.tsx` (1).
- `npm run typecheck` : sortie 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
- Voisins (un vitest) : `bao26-calendrier`, `bao26-jalons`, `t8-calendrier-ecrans`, `t8-calendrier-textes`, `gantt-liens-ecran`,
  `gantt-liens-suites-bao3`, `bao3-bascule-gantt`, `tests/unit/onglets-projet-garde` : « Test Files 8 passed (8) / Tests 79 passed (79) ».
- `node scripts/build.mjs` (sortie 0) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao26-calendrier.spec.ts` :
  « 1 passed (6.6s) ».

**Limites.** La phrase des liens non lus est couverte par l'essai pur de `successorsReport`, pas par un e2e en équipe sans `links.list`.
Pour un type à rôles `date` et `due`, une suivante déjà en retard avant le geste sera annoncée après un geste sur la date seule (la période
de planning n'a pas changé) : c'est l'état réel des liens, non une conséquence du geste. Suites complètes non rejouées.

### 2026-11-27 — annonce P-6 de la coordination (D-274)

Le chapitre 6 du guide reçoit en même temps des ajouts de BAO-4 (« Personnes », « Temps passés ») et de BAO-22 (« Analyses du projet ») ; aucune phrase de « Lisser la charge » n'est touchée. *(Orchestrateur, moment A, D-274.)*

## Étape 4 (2026-11-27, vague D-273) — lissage (nivellement) de la charge, seconde session

Branche `claude/bao-26-lissage`, partie de la tête de `claude/orch-sauvegarde` (`b379be8`). Seule l'étape 4 est faite. `workload.ts`,
`critical-path.ts`, `successor-shift.ts`, `link-timing.ts`, `projects/gantt/**` et `features/finance/**` : **lus et importés, jamais modifiés**.

**Machine (vérifiée au début)** : `node_modules` présent (320 entrées), binaire d'Electron prêt (`node_modules/electron/dist`), `build/one`
(`linux-x64`, `win32-x64`) et `build/access` (`project-os-access.jar`…) présents, Bubblewrap à `/usr/bin/bwrap`.

**Numéros de ligne relus sur la base** : la surcharge de `workload.ts` citée l. 485-500 est aujourd'hui l. 573-583 (même contenu) ; la règle de
l'onglet Charge (`features/finance/index.tsx` l. 13-35) est l. 13-36 ; « Charge et capacité » du guide 06 (l. 58-86) est l. 337-365 ; `registry.ts`
porte déjà `complementsFeature` (étape 1), non touché.

**UC servis** : UC-18 (charge : nivellement proposé, jamais imposé ; R-12 aucun seuil imposé : seules les capacités saisies servent).

**Fait, point par point (fiche, « Résultats attendus », étape 4).**
1. *Aide pure* `src/core/leveling/leveling.ts` (`proposeLeveling`, `levelTasksOf`, `LEVEL_MAX` = 50, `LEVEL_HORIZON` = 130 jours de travail) et
   `src/core/leveling/messages.ts` (règles, mots des marges et des raisons). Entrée : la charge (`computeWorkloadDetailed(...).summary`, telle que
   `finance.workload` la rend), les éléments, les liens, le calendrier de l'équipe, celui de la personne responsable de chaque élément, le résolveur
   `workloadDaysResolver` (calendrier de chaque ressource, capacité d'une période réduite) ; marges par `criticalPath` ; suivantes par
   `planSuccessorShift` ; nouvelle répartition par `distributeLoadDetailed` ; décalage par `shiftWorkdays` (durée gardée en jours de travail de
   **son** calendrier). Aucune horloge (le jour de l'écran est un paramètre), aucune exception, ordres fixés (résultat stable). Charge des éléments qui
   ne bougent pas : lue dans la charge, jamais recomptée.
   Règles : seulement repousser ; jamais terminé, annulé, jalon (`isMilestoneType` du Gantt, passé par l'écran), sans début ou sans fin, déjà commencé
   (question 4), parent (BAO-2 : feuilles seules), charge sur d'autres dates que le planning ; d'abord marge libre (passe 1a), puis marge totale
   (passe 1b, suivantes repoussées, fin inchangée), puis à part « repousse la fin du projet » (passe 2, calculée après les autres, décochée,
   question 3) ; « la moins critique d'abord » = plus grande marge totale, puis référence ; le plus petit repoussement qui fait tenir la période,
   sinon celui qui la réduit le plus ; jamais une surcharge créée ou aggravée ailleurs ; borne de 50 éléments déplacés (suivantes comprises).
2. *Essai* `tests/unit/bao26-nivellement.test.ts` (15 essais), valeurs écrites à la main (mars-avril 2027) : deux tâches en surcharge la même
   semaine (la moins critique repoussée dans sa marge libre, au lundi 8, durée gardée) ; ordre « la moins critique » quand les deux ont de la marge ;
   marge libre avant marge totale ; marge totale avec la suivante repoussée ; aucune marge : « repousse la fin du projet » à part ; terminé, annulé,
   jalon, commencé, parent, sans début jamais proposés (raisons dites) ; suivante terminée : refus ; demi-journées (vendredi matin) ; capacité réduite
   (absence du lundi au mercredi : capacité 2 j) ; surcharge impossible dite ; « aucun jour où le repousser » ; borne (6 tâches, `max` 2) ; stable
   (deux appels et ordre inversé : égaux) ; jours de l'équipe non lus, charge non configurée ; règles de l'écran présentes au guide mot pour mot.
   Chaque proposition est recomptée par `computeWorkloadDetailed` sur les dates écrites : plus de surcharge.
3. *Écran* : onglet **« Lissage »** du module `complements` (`projectTabs`, groupe pilotage, ordre 32 ; disponible avec un bloc de charge, même règle
   que l'onglet Charge, recopiée en trois lignes dans `complements/index.tsx` car non exportée) — la fiche dit « un panneau du module » : un onglet est
   le seul emplacement de projet du contrat `features/types.ts` pour un panneau. Fichiers : `LevelingTab.tsx` (bouton « Proposer un lissage »,
   tableau « Dans les marges » puis « Repoussent la fin du projet (décochées…) » : élément et suivantes, avant, après, raison, marge, case ;
   « Surcharges qui restent » ; « Appliquer les propositions cochées » ; zone `aria-live` et « Annuler »), `leveling-writes.ts` (écritures :
   `planMove` du Gantt sur l'élément le plus récent ; rien d'écrit si un élément a changé depuis la proposition), `leveling-messages.ts`,
   `leveling-undo.ts` (message et annulation gardés par projet : **défaut trouvé par l'e2e**, « Annuler » disparaissait après un passage par l'onglet
   Charge), `complements.css`. Lectures existantes seulement : `finance.workload`, `links.list` (`callIfAllowed`), `workcal.get` (sous
   `decisionFor`, comme `loadTeamCalendar`), droit `items.update` par `decisionFor` (copie, projet clos : aucune lecture de droit). Écriture : une
   par élément (`writeShift` : `items.update` avec `rev`), une seule annulation (`{ kind: 'shift' }`, `undoChange`) ; échec en cours : la phrase
   de GANTT-LIENS (`shiftStopped`) dit ce qui est écrit et « Annuler » garde cette partie. Aucune méthode d'API, table, migration, ni inventaire touché.
4. *E2E* `tests/e2e/bao26-lissage.spec.ts` (jour réel, calendrier posé par l'essai) : proposer → A-2 « dans sa marge libre » cochée, A-4
   « repousse la fin du projet » décochée, rien d'écrit → appliquer → A-2 seule écrite, onglet Charge « Surcharges (1) » (Eve) → « Annuler » →
   « Surcharges (2) » → proposer, cocher A-4, appliquer → « 2 éléments repoussés : A-2, A-4 » → onglet Charge « Surcharges (0) » → relance : dates
   gardées, « Surcharges (0) », nouveau lissage « rien à lisser ».
5. *Essai unit-web* `tests/unit-web/bao26-lissage.test.ts` (5) : cochées seulement, élément puis suivantes, clés réelles et valeurs d'avant ;
   élément changé depuis : rien d'écrit ; calendrier qui ne redonne pas la date montrée : rien d'écrit ; phrases.
6. *Guide* (partagé, ajout seul) : `docs/guide/06-risques-budget.md`, sous-section nouvelle « ### Lisser la charge » à la fin de « Charge et
   capacité », avant « Ressources : taux, affectations et coût » ; aucune phrase d'une autre section touchée (la section « Par année et par nature »
   de BAO-8 n'est pas touchée).

**Commandes exécutées (sorties réelles).**
- Rouge d'abord : `npx vitest run tests/unit/bao26-nivellement.test.ts` avec `src/core/leveling` retiré → « Test Files 1 failed (1) / Tests no
  tests ». Premier passage avec le code : « Tests 1 failed | 11 passed (12) » — erreur **de mon attendu** (le lundi de Pâques, 29 mars 2027, est
  férié : la capacité de la semaine est 0,8 j, le produit avait raison) ; attendu corrigé, puis « 12 passed », puis 15 avec les essais ajoutés.
  `tests/unit-web/bao26-lissage.test.ts` : module retiré → « Cannot find module … / Tests no tests » ; avec le code « 5 passed (5) ».
- Mutations tuées (aide pure, 7 sur 8) : la plus critique d'abord (1 échec, après ajout d'un essai : elle survivait d'abord) ; commencé non
  exclu (1) ; capacité réduite ignorée (2) ; suivante non repoussable acceptée (1) ; marge totale sans passer par la libre (1, après ajout d'un
  essai : elle survivait d'abord) ; nouvelle surcharge permise (4) ; borne dépassée d'un (1). Survivante : ordre des raisons non trié (équivalente
  ici : la charge rend déjà les contributions dans l'ordre des références). Écritures, 4 sur 4 : décochées écrites (1), suivantes oubliées (3),
  changement depuis non vu (1), date différente écrite (1). Écran, par l'e2e : propositions « repousse la fin » cochées par défaut → « expect(locator).
  not.toBeChecked() failed … 1 failed ».
- `npm run typecheck` : sortie 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
- Voisins (un vitest à la fois) : `tests/unit` — `bao26-*`, `bao8-mots-outil`, `onglets-projet-garde`, `cal-mots-depart` et les essais qui lisent
  le guide : « Test Files 29 passed (29) / Tests 484 passed (484) » ; `tests/unit-web` — `bao26-*`, essais du registre et des onglets, `bao5-ecran` :
  « Test Files 34 passed (34) / Tests 358 passed (358) ».
- `node scripts/build.mjs` (sortie 0) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` : `bao26-lissage` seul d'abord « 1 failed »
  (l'« Annuler » perdu, corrigé), puis vert ; final : `bao26-lissage`, `risks`, `cal-charge-jours`, `bao5-ressources`, `onglets-plus`,
  `coord-d268-onglets`, `bao26-calendrier`, `bao26-trois-points` : « 13 passed (41.0s) ».
- `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-26` à la fin : « Verdict : aucun chevauchement trouvé » (avertissements
  UC_PARTAGE UC-16 et UC-18 seulement, connus). Aucune branche distante ne porte un autre lissage (`git branch -r`).

**Limites.**
- Lissage d'un projet seulement ; la capacité partagée du portefeuille n'est pas lissée (hors mission).
- Le calcul se fait sur le poste avec les jours de travail **que lit le compte** (`workcal.get`) ; le serveur compte la charge avec tous les
  jours. Si le compte ne lit pas les jours d'une personne, ceux de l'équipe servent : l'onglet Charge peut différer légèrement après application.
  Les alias de la liste des personnes (RES-PERS) ne sont pas suivis pour trouver le calendrier d'une ressource (nom de la charge tel quel).
- Un élément suivi par une tâche d'un autre projet ou sans dates n'est jamais repoussé (`planSuccessorShift` les garde toujours) ; une suivante
  jalon refuse le repoussement (question 4).
- Pas d'écriture groupée atomique (comme le Gantt) : un échec en cours laisse la partie écrite, dite, annulable.
- « Annuler » est gardé dans la mémoire de la fenêtre : une relance l'oublie (comme le Gantt et le calendrier).
- Heuristique gloutonne (une période à la fois, le moins critique d'abord) : elle ne cherche pas le lissage optimal ; les propositions qui repoussent la
  fin sont calculées en supposant appliquées celles des marges.
- Pas d'essai en équipe (compte sans `items.update` ou sans `links.list`) : couvert par le code et la phrase, pas par un e2e. Essais sous Linux
  seulement, jamais par une personne. Suites complètes `tests/unit` et `tests/unit-web` non rejouées (fichiers touchés et voisins).

**Demandes au coordinateur** : aucune. À accepter à l'intégration : onglet « Lissage » plutôt qu'un panneau (aucun autre emplacement de projet dans
le contrat), et la règle `hasWorkloadBlock` recopiée en trois lignes (non exportée par `features/finance/index.tsx`, que BAO-26 ne modifie pas).
**Questions au propriétaire** : 3 (inchangée, appliquée) et 4 (nouvelle, ci-dessus).


## Relance 1 de l'étape 4, lancement (moment A, ORCH)

Préparée par la coordination (CTRL-5, moment A) d'après la relecture indépendante de l'étape 4 (« conforme avec réserves », aucun
bloquant, huit mineurs ; arbre relu `da35488df`) ; consigne relue au niveau 2 (« prête avec corrections », quatre corrections faites). Base : la tête de `claude/orch-sauvegarde`, qui contient l'étape 4 intégrée.
*(Orchestrateur, moment A, D-274.)*

- **Niveau 1, Opus 5.5, effort moyen** : aide pure et écran de vos fichiers ; écriture déjà contrôlée (`items.update` avec `rev`) ; aucun
  droit, aucune méthode, aucune table. **UC** : UC-18. Branche `claude/bao-26-lissage`. *(Orchestrateur, moment A, D-274.)*

**Réponse du propriétaire (D-274, réponse 7, mot pour mot)** : à « Le lissage peut-il proposer de repousser cette tâche déjà
commencée ? » : « Oui dans le cas ou cela n’impacte pas les autres taches ou la deadline du projet ». **Lecture de la coordination** : une
tâche déjà commencée n'est proposée **que dans sa marge libre** (aucune suivante repoussée, fin du projet inchangée). *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. **Tâche déjà commencée (réponse 7)** : elle n'est plus exclue. Elle n'entre que dans la passe 1a (marge libre) ; jamais dans la passe de
   la marge totale, ni dans celle qui repousse la fin du projet. Le décalage garde sa durée en jours de travail, comme les autres. La ligne
   de la proposition le dit : « Déjà commencée : repoussée dans sa marge libre, sans toucher aux suivantes ni à la fin du projet. ».
   **Choix de la coordination (m7, prudent)** : une tâche est « commencée » si son début est avant le jour de l'écran **ou** si son état est
   de catégorie `active` (`STATE_CATEGORIES` de `src/core/contracts/method.ts` l. 230 ; `blocked` n'est pas une catégorie mais un drapeau
   d'état, il ne compte que pour un état de catégorie `active`) ; l'un ou l'autre suffit. Le guide le dit. **Implémentation attendue**
   (relecture) : dans `trial`, une tâche commencée est refusée (`'stop'`) si la marge n'est pas `'free'` ou si `finish` est `null` ;
   la ligne `started` de `exclusion()` (l. 268) disparaît, et une commencée sans marge est dite `no_room` dans les surcharges qui restent.
2. **m1** : deux essais écrits à la main tuent M7 (suivante déjà commencée acceptée, `leveling.ts` l. 321) et M8 (suivante jalon acceptée,
   l. 320) : une suivante commencée ou jalon n'est jamais repoussée ; si le décalage en demandait une, la tâche n'est proposée que si elle
   tient dans sa marge libre, sinon pas du tout.
3. **m2** : les cas limites des sondes de la relecture entrent dans la suite : boucle de liens (élément de la boucle non proposé, calcul
   poursuivi) ; suivante sans charge sur le calendrier d'une autre personne (repoussée de ses jours à elle) ; lien vers un autre projet
   (jamais repoussé) ; calendrier propre (durée gardée en jours de travail).
4. **m3** (**choix de la coordination**) : avec `items.update` « partiel », le lissage reste en lecture seule, avec une phrase exacte :
   « Votre compte ne peut modifier que certains éléments de ce projet : le lissage ne propose rien. ». La permission entière
   (`yes`, `partial`, `no`) est passée à l'écran : `LevelingTab.tsx` l. 100-107 la réduit aujourd'hui à un booléen. **La question 4 de
   l'étape 4** (« déjà commencé » exclu) est remplacée par la réponse 7 : le dire au journal.
5. **m4** (**choix de la coordination**, lecture stricte de « rien n'est proposé sur un élément non modifiable ») : quand le compte ne peut
   rien appliquer (droit absent ou partiel, copie, projet clos), **aucune proposition n'est calculée ni affichée** : ni cases, ni bouton ;
   seule la phrase qui dit pourquoi.
6. **m5** : quand les jours de la personne ne sont pas lus, la ligne porte la mention, sur le modèle de `ShiftTask.mention`
   (`successor-shift.ts` l. 37 ; la phrase ci-dessous diffère de `teamFallback` du Gantt) ; l'écran sait que les jours de la personne
   sont illisibles par le droit `workcal.people` lu par `decisionFor` (lecture existante : `workloadDaysResolver` ne le dit pas
   aujourd'hui) ; `LevelProposal` reçoit un champ de mention dans `leveling.ts` : « Calculé sur
   les jours de l'équipe : ceux de la personne ne sont pas lisibles par votre compte. ».
7. **m6 et m7 au guide** (section « Lisser la charge ») : éléments pris dans une boucle de liens hors du chemin critique (fin du
   projet peut-être sous-estimée, proposition alors classée « repousse la fin », donc décochée) ; règle de « commencée » du point 1.
8. **m8 (CH-12)** : passage borné **CH-261** sur `src/core/finance/workload.ts` : une aide pure exportée
   `isOverload(load: number, capacity: number | null): boolean` (même règle que l. 573 : `capacity !== null && load > capacity + 1e-9`),
   employée à la l. 573, et rien d'autre dans ce fichier ; `leveling.ts` l. 232-235 l'importe au lieu de sa copie et appelle
   `isOverload(roundAmount(l), cap)`. La même règle est aussi recopiée dans `src/core/portfolio/workload.ts` l. 247 : hors passage,
   ajoutée à la réunion future des copies par la coordination. La copie de
   `hasWorkloadBlock` (`complements/index.tsx` l. 15-18) **reste** : trois autres copies existaient avant vous (`finance`, `timesheets`,
   `resources`) ; leur réunion est une demande de la coordination, faite plus tard (la session BAO-4 en cours touche `timesheets/index.tsx`).

**Fichiers** : les vôtres de l'étape 4 (`src/core/leveling/**`, `src/renderer/features/complements/LevelingTab.tsx`, `leveling-*.ts`,
`complements.css`), essais `bao26-*`, guide 06 (section « Lisser la charge » : ajouts, et remplacement des deux phrases qui disent « un
élément déjà commencé » (l. 407-408) et « le lissage se lit et ne s'applique pas » (l. 419) ; `LEVEL_RULES` de `messages.ts` l. 9 et
`readOnlySentence` de `leveling-messages.ts` changent avec elles), cette fiche ; passage CH-261 ci-dessus. Jamais
`critical-path.ts`, `successor-shift.ts`, `features/finance/**`, `projects/gantt/**`, les contrats. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** : `bao26-nivellement.test.ts` (points 1 à 3 et 8, valeurs à la main : tâche du 2 au 12 mars, jour de l'écran
5 mars, marge libre de 2 jours → repoussée de 2 jours au plus ; marge libre nulle → non proposée ; état « en cours » avec début le 9 mars →
traitée comme commencée ; `finish` nul → commencée non proposée) ; **attentes adaptées volontairement** (rouges avant correction, sortie au
journal) : `bao26-nivellement.test.ts` l. 172-195 (A-2 commencée) et l. 296-301 (règles du guide), `bao26-lissage.test.ts` l. 64-65
(phrases de lecture seule) ; `bao26-lissage.test.ts` (unit-web, points 4 à 6) ; e2e `bao26-lissage` rejoué. Essais de la charge rejoués
(`finance.spec.ts`, essais `workload`). *(Orchestrateur, moment A, D-274.)*

**Mutations** : (n1) tâche commencée admise dans la marge totale ; (n2) tâche commencée qui repousse une suivante ; (n3) état de catégorie
`active` ignoré ; (n4) propositions affichées sans droit ; (n5) mention de l'équipe absente ; (n6) `isOverload` avec `>=`. Chacune tuée, sortie au
journal ; M7 et M8 de la relecture tuées aussi. *(Orchestrateur, moment A, D-274.)*

**Dépendances** : aucune ; en même temps que les sessions D-274 en cours (aucun fichier commun). *(Orchestrateur, moment A, D-274.)*

## Relance 1 de l'étape 4 — journal de la session (2026-11-27, D-274)

Branche `claude/bao-26-lissage`, partie de la tête de `claude/orch-sauvegarde` (`857448d`). UC servi : UC-18.

**Machine (vérifiée au début)** : `node_modules` présent (320 entrées), Electron prêt (`node_modules/electron/dist`), `build/one` (`linux-x64`, `win32-x64`),
`build/access` (`project-os-access.jar`, `jackcess-5.0.3.jar`…), Bubblewrap à `/usr/bin/bwrap`. Clone superficiel : `git fetch --deepen=2000 origin
claude/orch-sauvegarde` fait, `990da057` lisible (`git cat-file -t` : `commit`). `check-overlaps --statique --chantier BAO-26` au début : « Verdict : aucun
chevauchement trouvé » (avertissements UC_PARTAGE UC-16 et UC-18 seulement, connus).

**Numéros de ligne relus** : la règle de surcharge de `workload.ts` est bien l. 573 (`judged !== null && load > judged + 1e-9`) ; `exclusion()` `started`
l. 268, suivantes l. 320-321, `over` l. 232-235 de `leveling.ts` : conformes à la consigne ; phrases du guide l. 407-408 et l. 419 : conformes.

**Fait, point par point (« Attendu » de la relance).**
1. *Tâche déjà commencée (réponse 7)* : la ligne `started` de `exclusion()` a disparu (et la raison `started` de `LevelExclusion` / `EXCLUSION_WORDS`, qui
   ne sert plus). « Commencée » = début (d'avant le lissage) avant le jour de l'écran **ou** état de catégorie `active` (ensemble `started`, calculé une
   fois). Dans `trial`, une commencée est refusée (`'stop'`) si la marge n'est pas `'free'` ou si `finish` est `null` ; une commencée sans marge libre
   utile est dite `no_room` sous « Surcharges qui restent ». `LevelProposal.started` ; la ligne affiche `LEVEL_STARTED_NOTE` (« Déjà commencée :
   repoussée dans sa marge libre, sans toucher aux suivantes ni à la fin du projet. »). La durée est gardée en jours de travail (même `shiftWorkdays`).
   **La question 4 de l'étape 4 (« déjà commencé » exclu, proposition prudente) est remplacée par la réponse 7 du propriétaire (D-274).**
2. *m1* : une suivante commencée (même règle, ensemble `started`) ou jalon n'est jamais repoussée (`'stop'`) ; essais M7 et M8 écrits à la main.
3. *m2* : boucle de liens (éléments de la boucle non proposés, B-1 proposée), suivante sans charge sur les jours de Dan (absent le jeudi 11 : repoussée au
   vendredi 12), lien vers un autre projet (jamais repoussé), calendrier propre (Claire du lundi au jeudi : 4 de ses jours au lieu de 5).
4. *m3* : la permission entière (`yes`, `partial`, `no`) est passée à l'écran ; « partiel » : « Votre compte ne peut modifier que certains éléments de
   ce projet : le lissage ne propose rien. » (`readOnlySentence(copy, writable, permission)`, `leveling-access.ts` `levelingAccess`).
5. *m4* : sans droit entier, copie ou projet clos : le bouton « Proposer un lissage » n'est pas rendu, `propose()` ne calcule rien, et
   `LevelingProposals` (rendu extrait de `LevelingTab.tsx`) ne rend **rien** (ni ligne, ni case, ni bouton) ; seule la phrase. Droit pas encore lu :
   rien, sans phrase. Phrases (choix prudent, même forme que celle de la consigne) : « Copie partielle : le lissage ne propose rien. », « Ce projet
   n’est pas modifiable : le lissage ne propose rien. », « Votre compte ne peut pas modifier les éléments de ce projet : le lissage ne propose rien. ».
6. *m5* : `LevelTask.mention`, `LevelMove.mention` (donc `LevelProposal` et chaque suivante ; pour une suivante, celle rendue par `planSuccessorShift`,
   `ShiftTask.mention`) ; `levelTasksOf(..., mentionOf)`. L'écran lit `workcal.people` par `decisionFor` et la personne de l'écran par
   `readScreenScope` (lectures existantes, comme `loadDueDays` et le Gantt) ; règle `levelMentionOf` = `dueDaysFrom(...).ok` (pas de recopie de la règle
   D-136 Q2). Phrase `LEVEL_TEAM_MENTION` : « Calculé sur les jours de l’équipe : ceux de la personne ne sont pas lisibles par votre compte. ».
7. *m6 et m7 au guide* : section « Lisser la charge » de `docs/guide/06-risques-budget.md` (seule section touchée) : règle de « commencée » (nouvelle
   règle de `LEVEL_RULES`, aussi à l'écran), boucles de liens (`LEVEL_GUIDE_LOOPS`), mention, phrases de lecture seule ; remplacées : la règle qui
   disait « un élément déjà commencé » (l. 407-408), « le lissage se lit et ne s’applique pas » (l. 419), et l'exemple de raison « déjà commencé »
   (devenu « a des sous-éléments »).
8. *m8, passage CH-261* : `src/core/finance/workload.ts` : `export function isOverload(load, capacity)` ajoutée (avant `computeWorkloadDetailed`) et
   employée à la l. 573 (`const overload = isOverload(load, judged);`) ; rien d'autre dans ce fichier. `leveling.ts` l'importe :
   `over = isOverload(roundAmount(l), capacityOf(...))`. La copie de `hasWorkloadBlock` reste (consigne).

**Fichiers** : `src/core/leveling/leveling.ts`, `src/core/leveling/messages.ts`, `src/renderer/features/complements/LevelingTab.tsx`,
`leveling-messages.ts`, `leveling-access.ts` (nouveau), `LevelingProposals.tsx` (nouveau, dans `complements/**` attribué), `tests/unit/bao26-nivellement.test.ts`,
`tests/unit-web/bao26-lissage.test.ts`, `docs/guide/06-risques-budget.md` (section du lissage seulement), cette fiche ; passage CH-261 sur
`src/core/finance/workload.ts`. `complements.css` non touché. Aucune méthode d'API, table, migration, inventaire, droit ni rôle.

**Commandes exécutées (sorties réelles).**
- Rouge d'abord : `npx vitest run tests/unit/bao26-nivellement.test.ts` avec les essais nouveaux et les attentes adaptées (A-2 commencée l. 172-195,
  règles du guide l. 296-301) : « Tests 9 failed | 21 passed (30) ». `tests/unit-web/bao26-lissage.test.ts` (attentes l. 64-65 adaptées, essais
  nouveaux) : modules `leveling-access` / `LevelingProposals` absents → « Test Files 1 failed (1) / Tests no tests ».
- Erreur **de mon attendu** (témoin sans jour de l'écran) : j'attendais A-1 dans sa marge totale ; le produit fait d'abord la passe « marge libre »
  (A-1 de 2 jours, réduite), puis B-1 dans sa marge totale (12 jours, du 17 au 22 mars, recompté à la main : S2 et S3 pleines) : attendu corrigé.
- Vert : `bao26-nivellement` « Tests 30 passed (30) » ; `bao26-lissage` « Tests 11 passed (11) ».
- Mutations (chacune appliquée puis retirée, sur les deux fichiers d'essai) : n1 commencée admise dans la marge totale — tuée (2 échecs) ; n2 commencée
  qui repousse une suivante — tuée (3) ; n3 catégorie `active` ignorée — tuée (2) ; n4a propositions rendues sans droit (`if (!can) return null`
  retiré) — tuée (1) ; n4b droit partiel accepté — tuée (1) ; n5a mention absente du noyau — tuée (1) ; n5b mention absente de l'écran — tuée (1) ;
  n6 `isOverload` avec `>=` — tuée (17) ; M7 suivante commencée acceptée — tuée (1) ; M8 suivante jalon acceptée — tuée (1). Survivante :
  `|| finish === null` retiré de la garde des commencées — **équivalente** : `criticalPath` ne rend `finish` nul que si aucune tâche n'est planifiée,
  et l'élément est alors déjà exclu (« hors du calcul des marges ») ; la garde est gardée comme la consigne la demande.
- `npm run typecheck` : sortie 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
- Essais de la charge (un vitest) : `tests/unit/{bao4-charge-reste,bao5-charge,cal-charge-jours,cal-charge-pret,finance,res-pers-charge}`,
  `tests/integration/{finance,bao4-charge,cal-charge-serveur,coord-d268-charge,cal-charge-fuites}` et les deux `bao26` : « Test Files 13 passed (13) /
  Tests 185 passed (185) ». Voisins : `tests/unit/bao26-*`, essais qui lisent le guide, `onglets-projet-garde` : « Test Files 19 passed (19) / Tests
  234 passed (234) » ; `tests/unit-web/bao26-*`, `ui-sombre-clair-identique`, essais du registre et des onglets : « Test Files 12 passed (12) / Tests
  177 passed (177) ».
- `node scripts/build.mjs` (sortie 0) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao26-lissage.spec.ts
  tests/e2e/finance.spec.ts tests/e2e/cal-charge-jours.spec.ts tests/e2e/bao5-ressources.spec.ts tests/e2e/onglets-plus.spec.ts
  tests/e2e/coord-d268-onglets.spec.ts` : « 11 passed (38.2s) » (e2e `bao26-lissage` rejoué sans changement).
- `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-26` à la fin : « Verdict : aucun chevauchement trouvé » (UC_PARTAGE UC-16 et
  UC-18 seulement, connus).

**Limites.**
- Les droits partiels, la copie et le projet clos sont essayés en unit-web (`levelingAccess`, rendu de `LevelingProposals`), pas par un e2e en équipe ;
  la mention des jours de l'équipe de même (`levelMentionOf`), pas par un e2e avec un compte sans `workcal.people`.
- La règle `isOverload` est aussi recopiée dans `src/core/portfolio/workload.ts` l. 247 : hors passage, non touchée (réunion future par la coordination).
- La garde `finish === null` des commencées n'est pas tuable par le calcul réel (voir mutation survivante).
- Le reste des limites de l'étape 4 est inchangé (portefeuille non lissé, pas d'écriture groupée atomique, « Annuler » oublié à la relance, heuristique
  gloutonne). Essais sous Linux seulement, jamais par une personne ; suites complètes `tests/unit` et `tests/unit-web` non rejouées.

**Choix prudents écrits comme propositions** : les trois phrases de lecture seule autres que « partiel » (même forme que la phrase de la consigne) ;
droit pas encore lu : rien n'est montré, sans phrase.
**Demandes au coordinateur** : aucune. **Questions au propriétaire** : aucune nouvelle ; la question 4 est close par la réponse 7 (D-274).

