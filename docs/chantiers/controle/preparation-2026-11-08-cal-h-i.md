# Préparation des lots CAL-h et CAL-i (2026-11-08, ORCH ; brouillons NON lancés)

Brouillons écrits par un workflow de préparation (cartographie en lecture seule sur e8d6881d, puis deux relecteurs adverses par lot). **Non lancés** : CAL-h et CAL-i touchent le module des jours de travail, comme CAL-k (rythme daté de l'équipe, D-170) ; ils partent après l'intégration de CAL-k, une fois ces brouillons corrigés des défauts relevés ci-dessous. CAL-j part après CAL-i (Demande 5).

## CAL-h

### Décisions (brouillon)

## Décisions d'ORCH avant CAL-h (date et numéro à relever par ORCH, D-169 prévu ; réversibles)

**Conditions du lancement**
- CAL-h part de la tête où CAL-f est intégré, parce que F3 importe des fonctions de CAL-f.
- Aucun fichier n'est modifié en commun avec CAL-g ou CAL-i s'ils partent en même temps, hors cette fiche.
- CAL-h n'écrit que ses sous-sections : « Journal du lot CAL-h », « Demandes du lot CAL-h » (H1, H2…) et « Limites du lot CAL-h ».
- Rien de neuf côté serveur : aucune méthode, table, migration ou contrat, et le serveur ne change pas.
- `scripts/check-boundaries.mjs` n'est pas touché : il est réservé à CAL-g.
- Aucune lecture n'est ajoutée au tableau de bord.

### Planning : jours non travaillés grisés d'après le calendrier (D-136 Q1, Q2 (1), Q3, Q6, Q7)

- **En-tête : les jours de l'équipe.**
  - Base : ce qui ne nomme personne compte avec l'équipe (Q1 (1), fiche l.85), et tout compte lit ces jours (Q8).
  - Comprend le rythme, les fermetures, les fériés retenus et les jours « travaillés quand même ».
  - Calendrier : `calendarFor(null, calendriers, { asOf: aujourd'hui })`. C'est le projet porté (dès CAL-i), sinon l'équipe, sinon le lundi-vendredi de départ (Q3).
- **Chaque ligne : les jours de la personne nommée responsable**, sinon ceux de l'équipe.
  - Le responsable est donné par `assigneeOf` (`src/core/reminders/compute.ts:71`), la règle des rappels de CAL-e.
  - Les fermetures de l'équipe valent aussi pour elle, sauf un jour qu'elle a noté travaillé (Q1).
  - Base : Q2 (1) prévoit des « jours grisés sur la ligne de Claire au planning ».
  - Calendrier : `calendarFor(nom, calendriers, { asOf: aujourd'hui })`, mémorisé par nom ; chaque jour prend son propre rythme (CAL-r).
- **Plus de samedi ni de dimanche en dur.**
  - Le champ `Graduation.weekend` devient `off`, avec la partie de journée non travaillée.
  - La logique d'un jour vient de `workParts` et `isWorkday` (`workdays.ts`), importés et jamais modifiés. `timeline-scale.ts` ne fait que placer les jours en pixels.
- **Demi-journée** (Q6 (a)). *Proposition réversible* : la moitié de la case est grisée, le matin à gauche, l'après-midi à droite.
- **Où le grisé se voit.** *Proposition réversible, qui garde la règle d'avant* : seulement à l'échelle « par jour » (20 px ou plus). Aux échelles « par semaine » et « par mois », rien n'est grisé.
- **Dessin borné.** *Proposition réversible* :
  - une seule couche des jours de l'équipe sous toutes les lignes, les jours consécutifs fusionnés en plages ;
  - sur une ligne, seulement les jours où la personne diffère de l'équipe : grisé en plus, ou case rendue claire pour un jour « travaillé quand même » ;
  - un calcul par calendrier distinct, jamais un par ligne ;
  - un jour hors de 2000 à 2999 n'est pas grisé, et rien ne lève d'exception.
- **Jours non lus** (refus, échec, coffre verrouillé avec `callerChecked`) : rien n'est grisé, et l'écran le dit. On ne revient jamais au samedi et au dimanche (PD-4 : l'écran ne devine jamais).
- **Compte limité.** Il ne lit que ses propres jours (`workcal.get`, CAL-c ; le droit `workcal.people` est lu par `decisionFor`).
  - On suit le précédent D-162 : sa ligne est grisée avec ses jours, les lignes des autres avec ceux de l'équipe, et une phrase le dit.
  - Aucune lecture neuve des jours d'autrui.
  - **Point ouvert, Demande H1 prévue, à dire au propriétaire avec la livraison** : Q2 (1) annonce les jours de Claire « pour ceux qui lisent ce planning ». Pour un compte limité, il faudrait que le serveur lise les jours des personnes nommées dans un projet lu. C'est une règle de droit neuve, dans la zone de K, donc hors de ce lot.
- **Lecture des jours.**
  - Un crochet local neuf, `use-plan-days.ts`, enchaîne `decisionFor('workcal.get')`, puis `decisionFor('workcal.people')`, puis `loadCalendarsFor(compte décidé)` du crochet unique `renderer/api/workcal.ts` (D-121). C'est le même ordre que `loadDueDays` (CAL-f) et `reminders/data.ts` (CAL-e).
  - Il ne lève jamais d'exception, et il relit les jours à chaque changement `workcal.*` ou `access*`.
  - `TimelineView.tsx`, `timeline-scale.ts` et `timeline-messages.ts` n'appellent rien et n'importent aucun contrat (gardes de T8).
- **Ce que l'écran dit** (Q1 : « l'écran dit quels jours ont servi ») :
  - une phrase à l'échelle « par jour » : les jours de l'équipe en tête, ceux du responsable sur chaque ligne ;
  - la phrase du compte limité ;
  - la phrase des jours non lus.
  - Mots employés : « jours non travaillés », jamais « absence » (constat 1).
- **Aucun effet ailleurs** : rien n'est écrit, rien n'est exporté (`view-table.ts` inchangé), aucun nombre ne change. Le Calendrier n'a aujourd'hui aucune marque de week-end et n'est pas touché.

### Références : écarts « +N jours » en jours de travail (D-136 Q1 (1), Q3 (1) ; D-132 (2))

- **Nombre du projet passé en jours de travail : oui.** Q3 (1) l'annonce (fiche l.144 : « d'abord la règle (jeudi 6), puis les rappels, les boutons et les références »), et D-132 (2) dit « partout ».
- **Avec les jours de l'équipe, jamais ceux d'une personne.**
  - Q1 (1), mot pour mot dans la recommandation retenue (fiche l.85) : « Ce qui ne nomme personne (un prêt, les références) compte avec les jours de l'équipe ».
  - Tous les lecteurs voient le même nombre, et aucune donnée personnelle n'est exposée : aucune exception neuve à D-60 (14) ni à D-114.
- **Façon de compter.** *Proposition réversible*, même compte que « en retard de N jours » de CAL-e (`compute.ts:60`, `context.ts:80`) :
  - l'écart est le nombre de jours de travail de l'intervalle (date de la référence, date actuelle], date de la référence exclue ; il est négatif dans l'autre sens, et l'écart inverse est l'exact opposé ;
  - exemple : du lundi 1er au lundi 15 mars 2027, du lundi au vendredi, l'écart vaut +10 (+14 en jours du calendrier) ;
  - une date déplacée entre deux jours non travaillés donne « 0 jour de travail ».
- **Jalons.** Les dates prévues comparées (EC-27) suivent la même règle : c'est aussi un écart de référence.
- **Ce qui reste en jours du calendrier** (Q3) :
  - les dates elles-mêmes ;
  - la date suggérée et la durée indicative des jalons (R-11, D-133) ;
  - les formules ;
  - le champ « Impact sur le délai (jours) », qui est une donnée de méthode publiée ;
  - le champ `days` rendu par `baselines.compare`, avec un contrat et un serveur inchangés.
- **Où le calcul se fait.**
  - À l'écran, dans `BaselinesTab.tsx`, avec la fonction pure neuve `workdayGap` de `core/domain/baselines.ts`, à partir des deux dates déjà rendues.
  - Le serveur n'a rien à décider ici : aucune date n'est écrite et tout compte lit les jours de l'équipe (Q8). Il n'y a donc aucune exception de frontière.
- **Repli** (précédent CAL-e) : si les jours ne sont pas lus, ou si une date est hors de 2000 à 2999, l'écran affiche l'écart du serveur en jours du calendrier et le dit.
- **Mots** : « +10 jours de travail », « −1 jour de travail ». Une phrase précise que les écarts sont comptés en jours de travail de l'équipe et que les dates sont celles du calendrier.
- **Limite à écrire** : le rythme de l'équipe n'est pas daté (CAL-r). Un écart est donc recompté avec les jours de l'équipe connus aujourd'hui. L'instantané et le Journal ne sont jamais réécrits.

### F3 de CAL-f : « tombe un jour non travaillé » pour l'échéance qui se répète (D-136 Q4 (a), D-164)

- **F3 entre dans CAL-h sans recouper CAL-f.**
  - `use-due-repeat.ts` et `automation-due-messages.ts` sont hors de la liste de CAL-f (« Non attribués », fiche l.683), et CAL-f ne les modifie pas.
  - CAL-h importe seulement des fonctions de CAL-f, sans les modifier : `loadDueDays`, `planCard`, `NON_WORKDAY_PHRASE`, `dueNonWorkdayNote`, `DueDaysResult`.
  - **Condition** : CAL-f doit être intégré. Sinon, F3 reste une limite.
- **Règle appliquée.**
  - La cadence ne change pas (D-164).
  - Jours utilisés : ceux de la personne responsable de la carte, sinon ceux de l'équipe, par le même choix que CAL-f (`dueDaysFrom`).
  - Si l'échéance suivante tombe un jour non travaillé, le message après l'avance le dit, avec l'origine des jours. Rien n'est déplacé.
  - Jours non lus (compte limité pour la carte d'autrui, refus, échec) : rien de plus n'est dit. *Proposition réversible* : ici aucune date n'est comptée en jours de travail, donc rien n'est deviné.
  - Les jours se lisent avant `automation.beginRun`, et cette lecture ne lève jamais d'exception.
- **Non touchés** : `automation-due.ts`, `automation-dates.ts`, `DueRepeatSection.tsx`, et `DueOccurrencesDialog.tsx` (le passé n'est jamais recalculé, Q3).

### Commun

- **Phrase de transition** : elle revient à ORCH à l'intégration et n'est pas attribuée. Elle concerne `workdays-messages.ts`, `people-workdays-messages.ts`, `WorkDaysPage.tsx`, le guide 13 et la limite du guide 04 à `:844`.
- **Registre** : ORCH inscrit `CAL.planning-jours` (UC-16, UC-19) avant le lancement.
- **Annonces P-6** à écrire par ORCH :
  - COORD : T8 et T11, clos, et l'e2e d'UC-19 ;
  - U : CH-48 ;
  - R : CH-40 ;
  - PIL : `BaselinesTab.tsx` ;
  - S : guides 04 et 05.
- **UC** : UC-16 et UC-19, à ne dire « couverts » qu'une fois les essais passés.
- **Estimation** : 15 à 28 $ [H], hypothèse non calibrée. La fiche disait 12 à 22 $ ; s'y ajoutent les lignes par personne et F3.

### Attribution (brouillon)

- **CAL-h** (lancé le … à relever, D-169 prévu ; part après l'intégration de CAL-f ; passages à annoncer par ORCH (P-6), aucun encore annoncé : COORD pour T8 et T11 clos et pour l'e2e d'UC-19, U (CH-48), R (CH-40), PIL, S) :
  - planning :
    - `src/core/domain/timeline-scale.ts` (uniquement : `Graduation` avec `off` et la partie de journée au lieu de `weekend`, le paramètre facultatif de calendrier de `graduations`, et une fonction pure neuve des plages non travaillées ; n'importe que `dates` et `workdays` ; T8 clos, COORD) ;
    - `src/renderer/features/projects/views/TimelineView.tsx` (uniquement : la lecture par `use-plan-days.ts`, le grisé de l'en-tête, la couche de l'équipe, les plages de chaque ligne et la phrase ; T8 clos, COORD ; U, CH-48 ; TL3C intégré) ;
    - `src/renderer/features/projects/views/timeline-messages.ts` (uniquement les phrases neuves des jours non travaillés ; T8 clos, COORD) ;
    - `src/renderer/styles.css` (uniquement la règle `.timeline-day.weekend` de `:300`, remplacée, et les règles neuves des plages ; U, CH-48) ;
  - nouveau fichier de code : `src/renderer/features/projects/views/use-plan-days.ts` (ce chantier) ;
  - références :
    - `src/core/domain/baselines.ts` (uniquement une fonction pure neuve, `workdayGap` ; `snapshotItems`, `compareBaseline`, `snapshotMilestones` et `compareMilestones` inchangés ; R, CH-40 ; UC-19, COORD) ;
    - `src/renderer/features/projects/BaselinesTab.tsx` (uniquement : `gap()`, la lecture des jours de l'équipe, l'en-tête « Écart » et la phrase de l'écart ; R, CH-40 ; passage de PIL) ;
  - F3 de CAL-f :
    - `src/renderer/features/projects/views/use-due-repeat.ts` (uniquement la lecture des jours par `loadDueDays` avant l'avance et la phrase ajoutée au message ; T11 clos, COORD) ;
    - `src/renderer/features/projects/views/automation-due-messages.ts` (uniquement une phrase neuve, ou un paramètre facultatif de `dueAdvanced` ; T11 clos, COORD) ;
  - essais neufs : `tests/unit/cal-planning-jours.test.ts`, `tests/unit/cal-references-jours.test.ts`, `tests/unit-web/cal-planning-ecrans.test.ts`, `tests/unit-web/cal-echeance-repetee-jours.test.ts`, `tests/e2e/cal-planning-references.spec.ts`, `tests/e2e/cal-echeance-repetee-jours.spec.ts` ;
  - essais existants rendus faux (uniquement les assertions rendues fausses, relevées au journal avant modification) :
    - `tests/unit/t8-planning-domaine.test.ts` (`:49` et l'appel de `graduations` de ce cas ; T8 clos, COORD) ;
    - `tests/e2e/baselines.spec.ts` (`:89`, `:93`, `:105`, `:121`, `:122` : « +14 jours » devient « +10 jours de travail » ; dates écrites en dur, calendrier de départ ; UC-19, COORD) ;
    - `tests/unit-web/pil-boutons-droits.test.ts` (uniquement si le simulacre de `useQuery`, `:25-45`, doit reconnaître la lecture des jours ; PIL) ;
  - guide (S) :
    - `docs/guide/04-projets-vues.md` (uniquement la puce « Planning » de `:70`, le paragraphe « Planning : échelle du temps et regroupement » de `:948`, et une phrase de « L'échéance qui se répète » à `:797` ; jamais la limite de `:844`, ni les phrases de CAL-f) ;
    - `docs/guide/05-phases-jalons.md` (uniquement `:89-90`) ;
  - fiche : `docs/chantiers/CAL-JOURS-DE-TRAVAIL.md` (uniquement « Journal du lot CAL-h », « Demandes du lot CAL-h » (H1, H2…) et « Limites du lot CAL-h »).
  - **Non attribués** (un besoin d'y toucher est une Demande) :
    - domaine des jours et contrat : `src/core/domain/workdays.ts`, `src/core/domain/workcal-resolve.ts`, `src/renderer/api/workcal.ts`, `src/core/contracts/api/workcal.ts`, `src/backend/modules/workcal/**` ;
    - références côté serveur et contrat : `src/core/contracts/entities.ts`, `src/backend/modules/core/baselines.ts`, `src/backend/modules/core/handlers.ts`, `src/backend/modules/access/service.ts` ;
    - frontières : `scripts/check-boundaries.mjs` (CAL-g) ;
    - jalons et formules : `src/core/domain/phases.ts`, `src/core/contracts/method.ts`, `src/core/domain/expressions.ts` ;
    - importés seulement : `src/core/reminders/compute.ts` (`assigneeOf`) ; fichiers de CAL-f `src/core/domain/automation-steps.ts`, `src/renderer/features/projects/views/automation-run.ts`, `src/renderer/features/projects/views/use-automations.ts` ;
    - échéance qui se répète : `src/core/domain/automation-dates.ts`, `src/renderer/features/projects/views/automation-due.ts`, `src/renderer/features/projects/views/DueOccurrencesDialog.tsx`, `src/renderer/features/projects/DueRepeatSection.tsx` ;
    - vues et export : `src/renderer/features/projects/views/CalendarView.tsx`, `src/core/domain/view-table.ts` ;
    - phrase de transition (ORCH) : `src/renderer/features/workdays/workdays-messages.ts`, `src/renderer/features/workdays/people-workdays-messages.ts`, `src/renderer/features/workdays/WorkDaysPage.tsx`, `docs/guide/13-comptes-equipe.md`, `docs/guide/04-projets-vues.md:844` ;
    - essais (gardes, non modifiés) : `tests/integration/baselines.test.ts` (`:40` et `:64` restent vrais), `tests/integration/t8-sans-effet.test.ts`, `tests/unit/t8-sans-methode.test.ts`, `tests/unit-web/t8-planning-ecrans.test.ts`, `tests/unit-web/t8-planning-textes.test.ts`, `tests/integration/tl3-sans-effet.test.ts`, `tests/unit/t11-balayage.test.ts`, `tests/unit-web/t11-echeance-ecrans.test.ts`, `tests/e2e/t11-echeance.spec.ts`, `tests/e2e/t8-planning-echelle-couloirs.spec.ts`, `tests/e2e/t8-comptes-limites.spec.ts` ;
    - documents d'ORCH : `docs/STATUS.md`, `docs/DECISIONS.md`, `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md`.

### Essais (brouillon)

### Essais du lot CAL-h (rouges d'abord, constatés puis commités avant tout code)

**Règle commune**
- En unitaire, l'horloge est figée : dates écrites en dur, `today` passé en paramètre.
- En e2e, l'essai part du jour réel de l'application et pose lui-même son calendrier par `workcal.setTeam` et `workcal.setPerson`, comme `tests/e2e/cal-rappels-jours.spec.ts:42-51` :
  - sept jours sur sept ;
  - fériés de métropole retirés pour les années y−1, y et y+1 ;
  - fermetures placées autour de J.
- L'attendu est écrit d'après ce calendrier posé, jamais recalculé par la fonction essayée.

**1. `tests/unit/cal-planning-jours.test.ts`** (neuf). Rouge attendu : `graduations` ne prend pas de calendrier.
- Calendrier lundi-vendredi avec fériés, à partir du lundi 2026-11-02, sur 14 jours : jours non travaillés = 07, 08, **11** (Armistice), 14 et 15. Le code d'avant ne grise pas le 11.
- Sept jours sur sept, équipe fermée le mardi 2026-11-03 : seul le 03 est grisé.
- Un samedi « travaillé quand même » n'est pas grisé.
- Un mercredi après-midi non travaillé donne la partie `pm`.
- Sans calendrier : rien n'est grisé, ni le samedi ni le dimanche.
- Échelles « par semaine » et « par mois » : rien n'est grisé.
- Plages :
  - les jours consécutifs sont fusionnés (position et largeur en px) ;
  - Claire absente le jeudi 05 : une plage sur sa ligne ;
  - Claire qui travaille un jour fermé de l'équipe : une plage « travaillé » ;
  - personne dont les jours sont ceux de l'équipe : aucune plage ;
  - rythme qui change dans la fenêtre (périodes CAL-r, lundi à mercredi puis lundi à vendredi) : chaque jour prend son rythme.
- Bornes :
  - le nombre de plages ne dépasse pas le nombre de jours dessinés ;
  - une fenêtre qui touche 1999 ou 3000 ne lève aucune exception, et ces jours ne sont pas grisés.
- Aucune lecture de l'horloge (`Date` figée), et `timeline-scale.ts` n'importe que `dates` et `workdays`.
- Le calendrier posé par l'e2e (sept sur sept, fériés retirés, J+1 et J+2 fermés) est essayé pour les sept jours de la semaine, du lundi 2031-03-10 au dimanche 2031-03-16, et sur un 25 décembre et un lundi de Pâques.

**2. `tests/unit/cal-references-jours.test.ts`** (neuf). Rouge attendu : `workdayGap` n'existe pas.
- Calendrier lundi-vendredi avec fériés :
  - 2027-03-01 → 2027-03-15 : +10 ; et 2027-01-15 → 2027-01-29 : +10 ; les inverses : −10 ;
  - vendredi 2026-08-07 → lundi 2026-08-10 : +1 ;
  - samedi 2026-08-08 → dimanche 2026-08-09 : 0 ;
  - lundi 2026-08-10 → samedi 2026-08-08 : −1 ;
  - lundi 2027-05-03 → lundi 2027-05-10 : +4 avec l'Ascension du jeudi 6 mai, +5 sans ;
  - une fermeture de l'équipe dans l'intervalle retire un jour.
- L'écart inverse est l'exact opposé, vérifié sur un échantillon.
- Une date hors de 2000 à 2999 donne `undefined`.
- Aucune lecture de l'horloge.
- `compareBaseline` et `compareMilestones` ne changent pas : `days` vaut toujours 14 et 15, comme dans `tests/integration/baselines.test.ts:40,64`.

**3. `tests/unit-web/cal-planning-ecrans.test.ts`** (neuf).
- Phrases exactes de `timeline-messages.ts` ; aucun « (s) » ; aucun mot interdit par `t8-planning-textes.test.ts:35-41` ; jamais « absence ».
- `use-plan-days.ts`, avec des modules simulés :
  - ordre des lectures : `decisionFor('workcal.get')`, puis `decisionFor('workcal.people')`, puis `loadCalendarsFor` sous le compte décidé ;
  - droit refusé ou échec : jours « non lus », jamais d'exception ;
  - aucun `call(` direct.
- Compte limité (sa seule personne lue, `workcal.people` refusé) : la ligne d'une autre personne est grisée avec les jours de l'équipe ; la phrase du compte limité est affichée ; aucun jour d'autrui n'apparaît.
- `BaselinesTab`, comparaison fixe en rendu statique :
  - « +10 jours de travail » et la phrase des jours de l'équipe ;
  - jours non lus : « +14 jours » et la phrase « jours du calendrier » ;
  - date hors de 2000 à 2999 : cette ligne reste en jours du calendrier.

**4. `tests/unit-web/cal-echeance-repetee-jours.test.ts`** (neuf, F3).
- La phrase est ajoutée quand l'échéance suivante tombe un jour non travaillé de la personne responsable (origine « jours de Claire »), sinon de l'équipe.
- Rien n'est ajouté quand ce jour est travaillé, ou quand les jours ne sont pas lus.
- Mots vérifiés.
- Quand il n'y a rien à dire, le message de `dueAdvanced` reste celui d'avant (`t11-echeance-ecrans.test.ts:90-112` reste vert).
- Sur un noyau simulé, la lecture des jours précède `automation.beginRun`.

**5. `tests/e2e/cal-planning-references.spec.ts`** (neuf ; écran de 1280×813 ; clavier seul pour les réglages du Planning).
- Calendrier posé :
  - sept jours sur sept, fériés retirés ;
  - équipe fermée à J+1 et J+2, et du 2031-03-05 au 2031-03-06 ;
  - Claire, sans compte, absente à J+4 et « travaillé quand même » à J+2 ;
  - deux éléments de J−2 à J+8, l'un confié à Claire, l'autre sans responsable.
- Planning en « Automatique » (environ 35 jours, donc par jour) :
  - en-tête grisé exactement à J+1 et J+2 ;
  - ligne de Claire : J+4 grisé, J+2 clair ;
  - ligne sans responsable : aucune plage propre ;
  - phrase des jours affichée ;
  - en « Par semaine » : rien n'est grisé.
- Références, avec des dates en dur loin du jour réel :
  - échéance déplacée du 2031-03-03 au 2031-03-17 : « +12 jours de travail » ;
  - jalon déplacé du 2031-01-13 au 2031-01-27 : « +14 jours de travail ».
- Aucun refus n'est inscrit au Journal pendant l'essai.

**6. `tests/e2e/cal-echeance-repetee-jours.spec.ts`** (neuf, F3).
- Sept jours sur sept, fériés retirés, équipe fermée à J+7.
- Carte « Tableau libre » due à J, répétée chaque semaine : après « Terminé », le message contient « Échéance avancée au … » puis « tombe un jour non travaillé ».
- Carte due à J+1 : rien de plus.

**7. Assertions rendues fausses**, relevées au journal **avant** modification :
- `tests/unit/t8-planning-domaine.test.ts:49` : samedi et dimanche en dur ; ce cas passera un calendrier explicite.
- `tests/e2e/baselines.spec.ts:89,93,105,121,122` : « +14 jours » devient « +10 jours de travail ». Les dates sont écrites en dur (lundi → lundi et vendredi → vendredi en 2027), avec le calendrier de départ et aucun férié dans les intervalles : le résultat ne dépend pas du jour réel.
- `tests/unit-web/pil-boutons-droits.test.ts` : seulement si son simulacre de `useQuery` doit reconnaître la lecture des jours.

**8. Aucun e2e au jour réel ne devient faux**, d'après le relevé :
- `t8-planning-echelle-couloirs.spec.ts:81-87,129` compte les `.timeline-day` : aucun élément neuf ne porte cette classe ;
- `t11-echeance.spec.ts:64,111` utilise `toContainText` ;
- `t8-comptes-limites.spec.ts:160-185` : le nombre de refus ne change pas.

**9. Essais rejoués sans retouche.** Si l'un devient faux, l'assertion est relevée au journal et une Demande est écrite.
- Unitaires et intégration : `t8-*`, `tl3-sans-effet`, `tl3c-export-textes`, `ui-plural-unique`, `baselines.test.ts`, `baselines-cost.test.ts`, `t11-balayage`, `t11-echeance-*`, `t11-sans-effet`, `cal-*`, `access.test.ts`.
- e2e : `t8-*`, `tl3*`, `ux-gains-rapides`, `tranche1`, `tl1-tableau-libre-dates`, `baselines*`, `pil-boutons-droits`, `t11-echeance`, `m1-mots-refus`, `cal-*`.

**10. Preuve exigée :**
- typecheck, `lint:boundaries`, `lint:overlaps` ;
- `node scripts/controle/check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` à 0 bloquant ;
- vitest ciblé, puis complet par tranches ;
- `node scripts/build.mjs` ;
- e2e ciblés, puis e2e complet ;
- rejeu à une autre date système seulement si l'environnement le permet ; sinon, limite écrite.

### Défauts relevés par les relecteurs (à corriger avant lancement)

- **Écart des références recompté sur le passé avec le rythme d'équipe actuel, contraire à D-136 (3), présenté comme une simple limite** (moyenne) — Brouillon, « Références », puce « Limite à écrire » ; /home/user/project-os-desktop/src/core/domain/workcal-resolve.ts:151 (le rythme de l'équipe n'est pas daté : `baseInput` sert à tous les jours, passés compris) ; /home/user/project-os-desktop/docs/DECISIONS.md:144 (D-136 (3) : « passé et Journal jamais recalculés ») ; /home/user/project-os-desktop/docs/chantiers/CAL-JOURS-DE-TRAVAIL.md:31, :151 et :436 (CAL-r : « à reprendre avant CAL-g si la charge passée doit rester figée »). Correctif : Ne pas livrer ce comportement comme une simple limite. Deux voies : (a) faire d'abord dater le rythme de l'équipe (des périodes d'équipe comme CAL-r ; touche le contrat et le serveur, donc hors de CAL-h, par une Demande ou un lot préalable) ; (b) l'inscrire comme écart à D-136 (3), en point ouvert à dire au propriétaire avec la livraison (Demande H2, comme H1), avec un essai qui documente le changement d'un écart passé après un changement de rythme. Écrire la même limite pour le grisé des jours passés du Planning.
- **`styles.css` : remplacer la règle `.timeline-day.weekend` viole la règle « par ajouts seulement » de CH-48 et de U (actif), et c'est évitable** (basse) — Brouillon, ATTRIBUTION, « `src/renderer/styles.css` (uniquement la règle `.timeline-day.weekend` de `:300`, remplacée…) » ; /home/user/project-os-desktop/docs/chantiers/controle/REGISTRE_RESPONSABILITES.md:1246 (CH-48 : « `styles.css` modifiés par ajouts seulement, tout changement cassant par un moment B ») ; /home/user/project-os-desktop/docs/chantiers/U-ergonomie.md:250-253 (« par ajouts seulement ; un changement cassant (renommage, retrait…) passe par un moment B ») ; précédent T8 : /home/user/project-os-desktop/src/renderer/features/projects/views/timeline-scale.css:1 (« styles.css n'est pas touché »). Correctif : Retirer `src/renderer/styles.css` de la liste fermée et de l'annonce P-6 de U. Mettre les règles neuves (`off`, demi-case, plages, jour « travaillé ») dans un fichier CSS propre au Planning : par exemple `src/renderer/features/projects/views/timeline-days.css`, neuf, importé par `TimelineView.tsx`, sur le modèle de T8. Laisser `:300` tel quel : il n'a plus d'effet dès que l'écran n'émet plus la classe `weekend`. Signaler sa suppression à U ou à ORCH.
- **F3 : la phrase « tombe un jour non travaillé » manque quand l'avance est partielle alors que la carte suivante est écrite** (basse) — Brouillon, « F3 de CAL-f », « le message après l'avance le dit » ; essai 4 (seulement `dueAdvanced`) ; /home/user/project-os-desktop/src/renderer/features/projects/views/use-due-repeat.ts:100 (`duePartial(out.next ? out.nextDue : null, …)`) ; /home/user/project-os-desktop/src/renderer/features/projects/views/automation-due.ts:98 et :144 (la carte propre est créée avec `plan.due`, puis le statut passe à `partial`) ; /home/user/project-os-desktop/src/renderer/features/projects/views/automation-due-messages.ts:55. Correctif : Étendre la règle et l'attribution à `duePartial` quand `out.next` n'est pas nul (paramètre facultatif ou phrase ajoutée, comme pour `dueAdvanced`). Ajouter le cas « avance partielle, carte suivante un jour non travaillé » dans `tests/unit-web/cal-echeance-repetee-jours.test.ts`.
- **Demi-journées dans l'écart des références : règle métier non couverte par Q6, tranchée en silence et jamais essayée** (basse) — Brouillon, « Références », « Façon de compter » (même compte que `compute.ts:60`, donc `countWorkdays`) ; /home/user/project-os-desktop/src/core/domain/workdays.ts:265-270 (`countWorkdays` : une demi-journée compte 1) et :253-262 (`workWeightBetween` : 0,5) ; D-136 (6) et fiche l.34 et l.189 (1 pour une alerte, 0,5 pour la charge) ; essai 2 (aucun cas de demi-journée). Correctif : Écrire la règle dans « Façon de compter » : une demi-journée travaillée compte 1, comme « en retard de N jours ». La marquer proposition réversible, à dire au propriétaire avec la livraison. Ajouter à `tests/unit/cal-references-jours.test.ts` un cas avec rythme ou fermeture à demi-journée (+5 attendu).
- **`BaselinesTab.tsx` : la liste « uniquement » oublie les deux appels de `gap()`, leur condition `text-warning` et le passage du calendrier à `Comparison`** (basse) — Brouillon, ATTRIBUTION, « `src/renderer/features/projects/BaselinesTab.tsx` (uniquement : `gap()`, la lecture des jours de l'équipe, l'en-tête « Écart » et la phrase de l'écart…) » ; /home/user/project-os-desktop/src/renderer/features/projects/BaselinesTab.tsx:37 (`gap(days)` ne reçoit que le nombre du serveur), :99 (`Comparison({ comparison, ctx })`), :149 et :177 (`className={… days > 0 ? 'text-warning' …}` et `gap(m.days)` / `gap(ch.days)`). Correctif : Compléter la liste : « `gap()` et ses deux appels (:149, :177), avec leur condition `text-warning` calculée sur l'écart en jours de travail, et un paramètre de calendrier de `Comparison` (:99) ». Ajouter un cas « 0 jour de travail sans couleur d'alerte » à l'essai 3. Si `tests/unit-web/pil-boutons-droits.test.ts` doit être modifié, l'ajouter aussi à l'annonce P-6 de PIL : seul `BaselinesTab.tsx` y figure.
- **Numéro D-169 déjà pris et état de CAL-f périmé ; conditions de lancement contradictoires** (basse) — Brouillon : titre « Décisions d'ORCH avant CAL-h (… D-169 prévu …) » et ATTRIBUTION « D-169 prévu » ; /home/user/project-os-desktop/docs/DECISIONS.md:177 (D-169 = « CAL-f renvoyé en relance 2 », tête réelle `303b8d47`, pas `e8d6881d`) ; Brouillon « F3 … Condition : CAL-f doit être intégré. Sinon, F3 reste une limite » contre « CAL-h part de la tête où CAL-f est intégré ». Correctif : Écrire « D-170 prévu (à relever) ». Garder une seule condition : CAL-h part après l'intégration de la relance 2 de CAL-f, ou bien il part sans F3 et F3 reste une limite. À l'étape 0, revérifier sur la tête intégrée les noms importés (`loadDueDays`, `planCard`, `NON_WORKDAY_PHRASE`, `dueNonWorkdayNote`, `DueDaysResult`) et leur signature.
- **Compte limité au planning : le brouillon ne livre pas ce que le propriétaire a accepté en Q2 (1) et présente l'écart comme une règle de droit neuve** (moyenne) — Brouillon, section « Planning », puce « Compte limité » et Demande H1. Sources : /home/user/project-os-desktop/docs/chantiers/CAL-JOURS-DE-TRAVAIL.md:104-112 (Q2 (1), « Ce qui se verra », l.109 et l.111) ; :984 (Demande 23 (c)) ; :1056 (limites de CAL-c). /home/user/project-os-desktop/src/core/access/presets.ts:37 (rôle limité au projet où il est attribué). /home/user/project-os-desktop/src/core/access/catalog.ts:447-448 (`workcal.people`, droit de lecture sur tout l'espace).. Correctif : Avant le lancement, ORCH tranche la Demande 23 (c). Première voie : CAL-h ajoute une lecture serveur des jours non travaillés des personnes nommées sur les éléments lus d'un projet. Il faut alors une méthode, une ligne de catalogue et le passage de K et de COORD, et la condition « rien de neuf côté serveur » est retirée. Seconde voie : la décision écrite dans DECISIONS dit que la promesse de Q2 (1) n'est pas tenue pour un compte limité dans ce lot. Le propriétaire en est informé avant le lancement, pas avec la livraison, et UC-16 n'est pas dit couvert pour ce cas. Dans les deux voies, il faut cesser de présenter le manque comme une question de droit nouvelle : l'issue est déjà acceptée.
- **Phrase de F3 : les jours sont pris sur la carte cochée, pas sur la carte créée, qui peut recevoir un autre responsable par défaut** (moyenne) — Brouillon, section « F3 de CAL-f », puce « Jours utilisés : ceux de la personne responsable de la carte » (avec l'import de `planCard`). Code : /home/user/project-os-desktop/src/renderer/features/projects/views/automation-due.ts:140-142 (`runCardCopy` sur `item.fields`, `result.next = copy.item`) ; /home/user/project-os-desktop/src/core/domain/card-copy.ts:44 (champ nul omis) ; /home/user/project-os-desktop/src/core/domain/fields.ts:95 et :105 (champ vidé supprimé, valeur par défaut posée quand la clé manque) ; /home/user/project-os-desktop/src/renderer/features/projects/views/use-due-repeat.ts:99. Même défaut déjà confirmé sur CAL-f : /home/user/project-os-desktop/docs/chantiers/controle/revue-2026-11-08-calf-relance1.md:12 (constat 2).. Correctif : Écrire dans la règle : la personne est le responsable de la carte créée (`out.next`, champ du rôle « assignee »), sinon l'équipe. C'est le correctif demandé pour CAL-f en relance 2 (« prendre la personne sur la carte créée »). Ajouter à tests/unit-web/cal-echeance-repetee-jours.test.ts un cas : type avec responsable par défaut, ancienne carte au responsable vidé, absence de cette personne le jour de l'échéance suivante. La phrase attendue nomme ses jours.
- **Phrase de F3 : une date hors de 2000 à 2999 ou une avance partielle n'est pas prévue ; le message peut dire faussement que l'échéance n'a pas avancé** (basse) — Brouillon, section « F3 », puces « Règle appliquée » et Essai 4. Code : /home/user/project-os-desktop/src/renderer/features/projects/views/use-due-repeat.ts:99-102 (la branche `catch` remplace le message par `dueRefused` avec `run: null`) ; /home/user/project-os-desktop/src/core/domain/workdays.ts:113 (`RangeError` hors de 2000 à 2999) ; /home/user/project-os-desktop/src/core/domain/automation-dates.ts:106 (`advanceDates` sans borne à 2999).. Correctif : Écrire que le contrôle de l'échéance suivante ne lève jamais : hors de 2000 à 2999, rien n'est ajouté au message (même repli que `reminderWork`, compute.ts:55). Préciser si la phrase est aussi ajoutée au message `duePartial` quand la carte suivante existe. Ajouter les deux cas à l'essai 4.
- **Planning : une phrase générale ne dit pas, ligne par ligne, quels jours ont servi (Q1 : « l'écran dit quels jours ont servi »)** (basse) — Brouillon, section « Planning », puce « Ce que l'écran dit ». Sources : /home/user/project-os-desktop/docs/chantiers/CAL-JOURS-DE-TRAVAIL.md:29 (Q1) et :422 (précédent D-164 : l'origine des jours est dite sur chaque ligne, « jours de ‹nom› », « jours de l'équipe ») ; /home/user/project-os-desktop/src/core/domain/workcal-resolve.ts:141-148 (`calendarFor` revient à l'équipe sans le signaler sur la ligne).. Correctif : Dire l'origine sur chaque ligne d'après `ResolvedCalendar.origin`, par exemple dans l'aria-label de la barre ou une mention courte : « jours de Claire », « jours de l'équipe (aucun jour noté pour Bob) ». En compte limité, dire « jours de l'équipe (ceux de Claire ne se lisent pas depuis ce compte) ». Ajouter ces cas à tests/unit-web/cal-planning-ecrans.test.ts.
- **Numéro D-169 déjà pris ; CAL-f en relance 2 ; F3 sans fonction au registre** (basse) — Brouillon : en-tête « D-169 prévu » (décisions et attribution) et puce « Registre ». Sources : /home/user/project-os-desktop/docs/DECISIONS.md:177 (D-169 = « CAL-f renvoyé en relance 2 », tête réelle 303b8d47, trois commits après e8d6881d) ; /home/user/project-os-desktop/docs/chantiers/controle/REGISTRE_RESPONSABILITES.md:657 (`T11.echeance-repetee`, T11 clos) et :665 (`CAL.gestes-jours`, CAL-f actif, relance 2 avec passage sur `automation-undo.ts`).. Correctif : Prendre le prochain numéro libre (D-170 ou suivant). Écrire que CAL-h part après l'intégration de la relance 2 de CAL-f, et que la liste des fonctions importées est relue à l'étape 0. Inscrire F3 au registre : soit dans la description et les fichiers de `CAL.planning-jours`, soit dans une ligne propre (UC-16) qui cite `src/renderer/features/projects/views/use-due-repeat.ts` et `src/renderer/features/projects/views/automation-due-messages.ts`.

## CAL-i

### Décisions (brouillon)

## Décisions d'ORCH avant CAL-i (2026-11-08, D-169 ; réversibles)

D'après D-136 Q2 et Q5 (a). Précédents suivis :
- D-158 (le serveur décide) ;
- D-164 (l'écran ne devine jamais : il n'agit pas au lieu de deviner) ;
- D-142 (lecteur serveur unique `workcal/read.ts`, crochet unique `renderer/api/workcal.ts`, droit lu puis `decisionFor`/`callFor`, D-121) ;
- CAL-r (chaque jour prend son rythme) ;
- l'ordre de `calendarFor` de CAL-b.

Aucune règle métier neuve. Ce que Q5 ne couvre pas est soit une proposition prudente, soit un point à dire au propriétaire (non bloquant).

- **Base et ordre** :
  - CAL-i part de la tête de `claude/scr-integration` **après l'intégration de CAL-f** (il touche `use-automations.ts` et `use-open-repeats.ts`). Branche `claude/cal-i-pret-jours`.
  - CAL-j attend l'intégration de CAL-i et de la Demande 5 (même fichier `projectfile/relay.ts`, et dépendance logique).
- **Première étape, Demande 6** (avant tout autre code) :
  - essai rouge constaté et commité dans `tests/unit/f1a-classement-tables.test.ts`, puis correctif minimal de `classifyTables` (`select.ts:52-70`) ;
  - une table de portée `account` absente des exclusions de principe est classée `workspace` : jamais reprise. Les exclusions de principe passent toujours d'abord, donc `ui_preferences` reste `excluded` ;
  - aucun classement existant ne change (sonde : aucune table `account` reprise aujourd'hui).
- **Écrivain de la copie** :
  - `projectfile` **déclenche**, `workcal` **écrit**.
  - `giveProject` (`relay.ts:141-217`) passe à `depositProject` un crochet `prepare` (ajouté à `DepositRelay`, `shared.ts:83-93`). Ce crochet est appelé à la fin des contrôles de F2 (`shared.ts:146-155`), donc avant la fabrication.
  - Il appelle l'écrivain unique `src/backend/modules/workcal/lent.ts`, importé par une exception nominative `projectfile/relay.ts → workcal/lent.ts` (COORD).
  - **Prêt (date de fin)** : la copie est écrite ou remplacée, seulement si elle diffère de la copie en place.
  - **Don définitif** : toute copie antérieure est retirée, et rien ne voyage.
  - Le crochet rend une fonction de retour arrière. Elle est appelée si la fabrication, la ligne de relais ou le fichier échouent : un don refusé n'écrit rien (essais existants de `f3-donner`).
  - Ni « Rendre », ni « Enregistrer », ni « Exporter » n'écrivent la copie.
- **Contenu (dates seules)** :
  - **Équipe** : rythme, fermetures, jours travaillés quand même, fériés retirés, case Alsace-Moselle, et une marque « départ » si rien n'est réglé, pour que l'emprunteur compte bien lundi-vendredi comme le prêteur.
  - **Personnes** : celles dont le nom est écrit dans un champ de type « personne » d'un élément du projet non mis à la corbeille (archivés compris) **et** qui ont des jours chez le prêteur. Pour chacune : rythmes datés, jours non travaillés, jours travaillés quand même.
  - Règle des noms PD-5 ; entre homonymes, la personne à compte (D-156 (c)).
  - **Jamais** : compte, ligne retirée, qui ou quand, motif, date du jour de la copie.
  - Proposition : le rythme et les jours travaillés en font partie, puisque « Marie compte comme Paul » exige les mêmes données d'entrée.
- **Table, colonnes et migration** :
  - `workcal.0003_project_copies` (additive, figée), table `workcal_project_copies` :
    - `id` UUID ;
    - `project_id` (clé étrangère vers `projects`) ;
    - `kind` dans `team` ou `person` ;
    - `name` (`NULL` si et seulement si `kind = team`, 1 à 500 signes) ;
    - `data` (JSON valide, longueur bornée).
  - Index uniques partiels : `(project_id) WHERE kind = 'team'` et `(project_id, name) WHERE kind = 'person'`.
  - **Aucune autre colonne `*_id`** : `ID_NOT_A_ROW` (`verify.ts:55`) et `verify.ts` restent inchangés.
  - Pas de « relay », « signer » ni « project_file » dans le nom (`f1a-sans-migration.test.ts:31-35`).
  - Limite à écrire au guide 16 : un prêt est refusé entre postes de versions différentes (`verify.ts:90-110`, phrase avec le côté en retard). Les fichiers d'avant sont à refaire.
- **Portée** :
  - `project` par `project_id`, déclarée dans `tableScopes` et dans `replicatedTables` comme les autres tables de projet. C'est la seule portée que F1A sait reprendre ; `account` n'est jamais reprise après la Demande 6.
  - **Elle ne parvient à l'écran d'aucun lecteur partiel**, pour trois raisons :
    1. elle n'est écrite qu'en espace individuel (tout `projectfile.*` refuse l'équipe) ;
    2. elle n'est servie et utilisée que sur le poste qui **tient le projet par un prêt** : dernière ligne de `project_relays` de ce poste pour ce projet avec `role = holds` et `kind = lend`, ouverte ou rendue. C'est une table propre au poste, jamais répliquée, lue en lecture seule par `workcal/read.ts` (table absente = aucun prêt) ;
    3. **jamais en espace d'équipe**, où `project` vaut toujours `null` (même règle que `rules-due.ts:272`).
  - Résidu, à écrire comme limite : un espace individuel qui tient une copie puis passe en équipe la recopie sur le disque des postes qui lisent ce projet, jamais à leur écran. Essai `it.fails`, et Demande I1 à SD et K (« exclure cette table des copies servies à un compte qui ne lit pas tout l'espace »).
- **Calendrier porté** :
  - `workcal.get` accepte des paramètres facultatifs `{ projectId }`. Sans paramètre, la réponse est la même qu'aujourd'hui.
  - Le champ `project` (`WorkcalProjectCalendar`) est rempli seulement selon la règle ci-dessus, avec `account: null` et `updatedAt`/`updatedBy` à `null`.
  - Serveur : `readCalendarOf(db, nom, { asOf, projectId })`. Écran : `loadCalendarsFor(compte, projectId?)`.
  - **`calendarFor` et `calendarsOf` ne changent pas** : l'ordre reste personne de l'espace, puis personne portée, puis équipe portée, puis départ (précédent CAL-b, `cal-resolution.test.ts:140-152`).
  - Chaque jour prend son rythme (CAL-r : périodes copiées telles quelles).
  - **Copie illisible** (forme refusée par la lecture stricte) : erreur de lecture. Les consommateurs la traitent déjà comme « jours non lus » (PD-4, D-164) : la règle n'agit pas, les rappels le disent, l'échéance n'est pas posée. Jamais un repli silencieux sur les jours de l'emprunteur.
- **Consommateurs** : chacun nomme le projet. Le serveur décide, l'écran ne devine jamais.
  - `rule.claimFired` passe `project.id` (`rules/service.ts:389`).
  - `use-due-rules.ts:59` et le repli `rules-due.ts:320`.
  - `communications/data.ts:55`.
  - CAL-f : `loadDueDays` (`use-automations.ts`, appelée par `use-open-repeats.ts`).
  - **Rappels** : `ReminderProject` reçoit un `calendarOf` facultatif par projet (comme `BoardCardProject.calendarOf`). `reminders/data.ts` lit `projectfile.relays` une fois, hors équipe seulement, puis `workcal.get({ projectId })` pour chaque projet tenu par un prêt ouvert.
  - Aucune lecture ajoutée au tableau de bord.
- **« Voir ce qui voyage »** :
  - `ProjectFileGivePreview` reçoit un champ facultatif `workdays` (équipe réglée ou départ, noms des personnes dont les jours voyagent). Il est calculé par la même fonction que l'écrivain, sans rien écrire, et les noms passent par `displayText`.
  - `givePreviewView` reçoit l'information prêt ou don (la date de fin est remplie ou non ; l'aperçu se réinitialise déjà quand elle change).
  - Phrase pour un prêt : « Les jours de travail de votre équipe et les jours non travaillés de ‹noms›, nommés sur les cartes, voyagent avec ce prêt : dates seules, sans motif ; la personne qui le reçoit compte avec eux et ne peut pas les modifier ; ils restent dans sa copie après le retour. »
  - Phrase pour un don définitif : « Aucun jour de travail ne voyage avec un don définitif. »
- **Lecture seule chez l'emprunteur** : aucune méthode n'écrit la copie. `workcal.setTeam` et `workcal.setPerson` ne la touchent pas ; un prêt tenu ne se redonne pas. Aucun écran neuf : l'origine « jours du projet » existe déjà (CAL-f).
- **Journal** : aucun événement pour la copie. La trace du don `relay_given` suffit, et aucune date n'apparaît dans un événement.
- **Export anonymisé** : `workcal_project_copies.name` est ajouté à `PERSON_NAME_TABLE_COLUMNS` (SAV), avec un pseudonyme par forme exacte (D-157).
- **Raison de `projectfile.give`** (`recovery-fields.ts:452`, SD et K) : elle dit aussi la copie des jours de travail d'un prêt, écrite en espace individuel seulement.
- **Ordre et coordination avec CAL-g et CAL-h** :
  - Pendant son lot, CAL-i tient seul `src/core/contracts/api/workcal.ts`, `src/backend/modules/workcal/read.ts` et `src/renderer/api/workcal.ts`. CAL-g et CAL-h ne les modifient pas (un besoin passe par une Demande).
  - Signatures fixées ici : `readCalendarOf(db, nom, { asOf, projectId })`, `loadCalendarsFor(compte, projectId?)`, `workcal.get({ projectId })`.
  - Elles sont livrées au premier commit de CAL-i (étape 2a, sans effet tant que la table est vide) et intégrées seules par ORCH avant que CAL-g et CAL-h n'écrivent leurs lecteurs, qui passent alors le projet. Sinon, CAL-g et CAL-h écrivent la limite « un projet prêté compte la charge et le planning avec les jours de l'emprunteur », et la reprise se fait après eux.
  - `scripts/check-boundaries.mjs` et `docs/CONTRACTS.md` : une ligne par lot, intégrée dans l'ordre par ORCH ; ou les trois exceptions écrites d'avance par ORCH au lancement.
- **Points à dire au propriétaire** (non bloquants ; propositions réversibles) :
  - (a) rien ne voyage avec un **don définitif** (Q5 ne parle que du prêt) ;
  - (b) un homonyme de l'espace de l'emprunteur passe avant la personne portée (ordre de CAL-b) ; l'autre lecture de Q5 serait « la personne portée d'abord » ;
  - (c) la copie reste dans le projet du prêteur et part avec ses enregistrements ou exports ultérieurs du même projet (extension de la conséquence déjà dite à Q5) ;
  - (d) le résidu du passage en équipe d'un emprunteur (Demande I1).

### Attribution (brouillon)

- **CAL-i** (lancé le 2026-11-08, D-169, après l'intégration de CAL-f ; branche `claude/cal-i-pret-jours` ; passages accordés par ORCH, annonces P-6 à écrire par ORCH aux journaux de : F1A, F2 et F3B (clos), COORD, SAV, SD et K, S ; fonction `CAL.pret-jours` (UC-42, UC-15, UC-16, UC-36, UC-03) à inscrire au registre) :
  - **Étape 1, Demande 6** (F1A clos, passage) :
    - `src/backend/modules/projectfile/select.ts` (uniquement `classifyTables`) ;
    - `tests/unit/f1a-classement-tables.test.ts` (deux essais rouges ajoutés ; la liste des tables reprises reçoit `workcal_project_copies`).
  - **Ce chantier** :
    - `src/core/contracts/api/workcal.ts` : paramètres de `workcal.get`, commentaire de `project`, schéma strict de la copie ;
    - `src/core/domain/workcal-lent.ts` (neuf) ;
    - `src/backend/modules/workcal/migrations.ts` (uniquement `workcal.0003_project_copies`) ;
    - `src/backend/modules/workcal/index.ts` ;
    - `src/backend/modules/workcal/service.ts` (uniquement `get`) ;
    - `src/backend/modules/workcal/read.ts` ;
    - `src/backend/modules/workcal/lent.ts` (neuf, seul écrivain de la table) ;
    - `src/renderer/api/workcal.ts` (uniquement `loadCalendarsFor`) ;
    - `src/backend/modules/rules/service.ts` (uniquement `claimFired`, ligne `:389`) ;
    - `src/renderer/features/projects/views/use-due-rules.ts` (uniquement `readCalendars`) ;
    - `src/renderer/features/projects/views/rules-due.ts` (uniquement l'appel de repli `:320`) ;
    - `src/core/reminders/compute.ts` (uniquement `ReminderProject.calendarOf` et son usage) ;
    - `src/renderer/features/reminders/data.ts` (uniquement le calendrier par projet tenu par un prêt) ;
    - `src/renderer/features/communications/data.ts` (uniquement `:55`) ;
    - `src/renderer/features/projects/views/use-automations.ts` (uniquement `loadDueDays`) ;
    - `src/renderer/features/projects/views/use-open-repeats.ts` (uniquement les deux appels de `loadDueDays`) ;
    - `docs/chantiers/CAL-JOURS-DE-TRAVAIL.md` (uniquement les sous-sections « Journal du lot CAL-i », « Demandes du lot CAL-i » (I1, I2…), « Limites du lot CAL-i »).
  - **F2 et F3B (clos), passage** :
    - `src/backend/modules/projectfile/relay.ts` (uniquement `giveProject` et `givePreview`) ;
    - `src/backend/modules/projectfile/shared.ts` (uniquement le crochet `prepare` de `DepositRelay`, son appel à la fin des contrôles de F2 et son retour arrière) ;
    - `src/renderer/features/sharing/relay-messages.ts` (uniquement `givePreviewView`) ;
    - `src/renderer/features/sharing/GivePanel.tsx` (uniquement l'argument prêt ou don passé à `givePreviewView`).
  - **COORD** :
    - `src/core/contracts/api/projectfile.ts` (uniquement `ProjectFileGivePreview.workdays`, facultatif) ;
    - `scripts/check-boundaries.mjs` (uniquement l'exception `backend/modules/projectfile/relay.ts → backend/modules/workcal/lent.ts` ; non touché si ORCH l'écrit au lancement) ;
    - `docs/CONTRACTS.md` (une ligne).
  - **SAV** : `src/backend/modules/backup/anonymize.ts` (uniquement `PERSON_NAME_TABLE_COLUMNS`).
  - **SD et K** : `src/backend/modules/sync/recovery-fields.ts` (uniquement la raison de `projectfile.give`, `:452`).
  - **S** : `docs/guide/16-partage-de-projet.md` (uniquement « Donner un projet » `:99-114` et « Limites connues » `:280-…`).
  - **Essais neufs** :
    - `tests/unit/cal-pret-copie.test.ts` ;
    - `tests/integration/cal-pret-jours.test.ts` ;
    - `tests/integration/cal-pret-fichier.test.ts` ;
    - `tests/integration/cal-pret-fuites.test.ts` ;
    - `tests/unit-web/cal-pret-ecrans.test.ts` ;
    - `tests/e2e/cal-pret-jours.spec.ts`.
  - **Essais existants rendus faux ou listes étendues** (uniquement ces assertions, relevées au journal avant modification) :
    - `tests/integration/f3-donner.test.ts` (`:52-53`, « Aucune ligne du projet n'a changé » : la copie est désormais la seule différence) ;
    - `tests/integration/f3b-sans-effet.test.ts` (`:28-31`, corps du fichier avant et après le don) ;
    - `tests/integration/cal-workcal-portees.test.ts` (`:22`, `:42-56` : liste des tables, portées toutes « espace », toutes classées « espace ») ;
    - `tests/integration/cal-workcal-api.test.ts` (`:142-147` : la règle de détection « lecteur serveur unique » s'étend à `workcal_project_copies`) ;
    - `tests/unit/migrations-frozen.test.ts` (uniquement l'entrée `workcal.0003_project_copies`, après `:306`).
  - **E2e au jour réel** : aucun existant à réécrire (relevé ci-dessous). Le neuf pose un calendrier explicite autour du jour réel.
  - **Non attribués** (tout besoin passe par une Demande) :
    - `src/backend/modules/projectfile/verify.ts`, `apply.ts`, `take.ts`, `update.ts`, `service.ts`, `lent-guard.ts`, `end-notices.ts` ;
    - `src/core/contracts/project-file.ts`, `docs/formats/POSPROJET.md` ;
    - `src/core/domain/workcal-resolve.ts`, `src/core/domain/workdays.ts`, `src/core/domain/public-holidays.ts` ;
    - `src/core/domain/project-relay.ts`, `src/core/domain/relay-text.ts`, `src/core/domain/relay-guard.ts` (CAL-j) ;
    - `src/backend/modules/sync/**` (hors la raison ci-dessus), `src/backend/sync-server/**`, `src/backend/modules/access/**` ;
    - `src/core/access/catalog.ts`, `tests/unit/access.test.ts`, `tests/integration/f3b-garde-inventaire.test.ts`, `tests/integration/f1a-sans-migration.test.ts`, `tests/integration/f2-sans-migration.test.ts`, `tests/unit-web/f3-ecrans.test.ts`, `tests/unit/cal-resolution.test.ts` ;
    - `src/renderer/features/workdays/**`, `src/renderer/features/sharing/RelayBanner.tsx`, `src/renderer/features/sharing/OpenProjectPanel.tsx`, `src/renderer/components/ExportProjectPanel.tsx` ;
    - `src/core/reminders/board-cards.ts`, `src/renderer/features/projects/views/automation-run.ts` ;
    - les fichiers de CAL-g (`src/core/finance/workload.ts`, `src/core/portfolio/workload.ts`, `src/backend/modules/finance/service.ts`, `src/backend/modules/portfolio/service.ts`, `WorkloadTab.tsx`, `WorkloadPanel.tsx`) et de CAL-h (`src/core/domain/timeline-scale.ts`, `TimelineView.tsx`, `src/renderer/styles.css`, références) ;
    - `docs/guide/04-projets-vues.md`, `docs/guide/13-comptes-equipe.md`, `docs/USE_CASES.md`, `docs/STATUS.md`.

### Essais (brouillon)

### Étape 0 : listes énumérées par les essais (valeurs d'avant, à recopier au journal)

| Liste | Effet de CAL-i |
|---|---|
| `tests/unit/access.test.ts:178` (plafond 85 de méthodes toujours permises) et `:511` (groupes) | Inchangés : aucune méthode neuve ; `workcal.get` garde son statut |
| `RECOVERY_FIELDS` (`src/backend/modules/sync/recovery-fields.ts:192-194`) | Entrées `workcal.*` inchangées ; seule la raison de `projectfile.give` (`:452`) change de texte |
| `EXCEPTIONS` et `BY_SERVICE` de `tests/integration/f3b-garde-inventaire.test.ts:69-97` | Inchangées : aucune méthode d'écriture neuve |
| `tests/unit/migrations-frozen.test.ts:304-306` | +1 entrée : `workcal.0003_project_copies` |
| `tests/integration/f1a-sans-migration.test.ts:26-35` et `tests/integration/f2-sans-migration.test.ts:24` | Inchangés : la table est dans `workcal`, et son nom ne contient ni « relay », ni « signer », ni « project_file » |
| `DUE_METHODS` (`rules-due.ts:301`) | Inchangé |
| `t12-echeances-sans-effet.test.ts:74-75` | Inchangé : `workcal` n'est pas dans l'expression |
| `t8-sans-effet.test.ts:146-157` | Inchangé : `compute.ts` n'importe rien de T8 |
| `f3b-sans-effet.test.ts:28-31` | **Rendu faux** |
| `f3b-fin-sans-effet` | Rejoué |

**E2e au jour réel.** Relevé par `grep` dans `f1b-signature-fichier.spec.ts:34`, `f3-relais-projet.spec.ts:103`, `f3b-fin-de-pret.spec.ts:79`, `f3b-pret-confirmation.spec.ts:84` et `f3d-retour-lecture-seule.spec.ts:85-88` : `inDays` ne sert qu'à la date de fin du prêt (CAL-j). Aucune assertion « jours de travail », « dans N jours » ou « en retard de » sur un projet prêté. Les deux postes comptent du lundi au vendredi par défaut, donc la copie ne change aucun attendu. **Aucun e2e existant à réécrire pour CAL-i** ; à revérifier à l'étape 0, point 9.

### Étape 1a, Demande 6 : rouge d'abord, avant tout autre code

Fichier : `tests/unit/f1a-classement-tables.test.ts`.

1. « Une table de portée compte absente des exclusions de principe n'est jamais classée reprise. » Module d'essai `essai` et table `essai_compte (id, account_key)` de portée `account`. **Rouge aujourd'hui** : `kind: 'carried'` [VÉRIFIÉ par sonde].
2. « Toute table classée reprise est écrite par `collectProject` : aucune reprise sans requête. » **Rouge aujourd'hui** : `essai_compte` est reprise mais absente des tables collectées (`select.ts:308`) [VÉRIFIÉ]. Le commentaire de l'essai dit la conséquence : `verify.ts:110` rendrait `schema_differs`.

Les six essais existants restent verts, `ui_preferences` toujours `excluded`. Après le correctif, rejouer `f1a-*`, `f1b-*`, `f2-*` et `f3*`.

### Étape 1b : rouges de CAL-i, constatés et commités avant le code

Dates écrites en dur ; horloge injectée en intégration. Exemples tirés de Q5 et Q1 :
- le jeudi 2030-12-26 est fermé chez Paul et ouvert chez Marie ;
- Claire ne travaille pas du lundi 2026-08-10 au vendredi 2026-08-14 ;
- carte de Claire due le lundi 2026-08-17, règle « dans 3 jours ».

Avec les jours de Paul, la règle agit le jeudi 2026-08-06 (jeudi 6, vendredi 7, lundi 17 font 3). Avec les jours de Marie seule, elle n'agit que le jeudi 13. Ces nombres sont à recompter par la session et à écrire au journal.

- **`tests/unit/cal-pret-copie.test.ts`** (domaine pur, `workcal-lent.ts`) :
  - copie de l'équipe, réglée ou au départ ;
  - personnes = noms écrits dans un champ « personne » d'un élément non mis à la corbeille (archivés compris) et qui ont des jours ;
  - règle des noms PD-5 ; homonymes : la personne à compte ;
  - jamais compte, ligne retirée, qui ou quand, motif ;
  - rythmes datés copiés tels quels : un compte qui franchit un changement de rythme donne le même résultat chez Paul et sur la copie ;
  - lecture stricte : champ inconnu (« motif »), date hors 2000-2999, rythme vide, nom de plus de 500 signes → copie refusée ;
  - résumé de l'aperçu ;
  - `ReminderProject.calendarOf` l'emporte sur le calendrier commun.
- **`tests/integration/cal-pret-jours.test.ts`** (deux postes individuels, Paul et Marie) :
  - un prêt écrit la copie : une ligne pour l'équipe, une par personne. Aucun événement de plus que `relay_given` ;
  - `givePreview` n'écrit rien et rend `workdays` ;
  - un don définitif n'écrit aucune copie et retire l'ancienne ;
  - les refus (dossier non réglé, projet supprimé, `relay_busy`, `holding`) laissent l'empreinte identique ; un disque plein injecté rétablit la copie d'avant ;
  - chez Marie après « Reprendre » : `workcal.get({ projectId })` rend `project`. Sans paramètre, ou pour un autre projet : `null` ;
  - `readCalendarOf(db, 'Claire', { asOf, projectId })` est égal, jour par jour sur 2026 et 2030, au calendrier de Claire chez Paul ;
  - **`rule.claimFired` chez Marie le 2026-08-06 est accepté**, alors qu'il serait refusé avec les jours de Marie ;
  - chez Paul (`gave`) : `project` vaut `null`. Changer ses jours après le prêt change son compte, pas celui de Marie ;
  - lecture seule : `workcal.setTeam` et `workcal.setPerson` chez Marie ne touchent pas la copie ;
  - après « Rendre » : la copie reste (F3D), le retour est appliqué chez Paul sans aucune modification de la copie ;
  - un nouveau prêt met la copie à jour chez Marie ;
  - receveur `transfer` ou `takeover` : copie ignorée ;
  - copie illisible : erreur, et `claimFired` refuse (PD-4).
- **`tests/integration/cal-pret-fichier.test.ts`** :
  - fichier complet vérifié et appliqué entre deux postes à jour : jamais `schema_differs` ;
  - poste sans `workcal.0003` : `schema_differs`, avec le côté ;
  - fichiers forgés refusés comme « hostile » : ligne de copie d'un autre projet, `kind` inconnu, `data` qui n'est pas du JSON, personne sans nom, équipe nommée ;
  - JSON qui porte un « motif » : accepté par le fichier, mais la lecture le refuse, donc « jours non lus » ;
  - la table de copie est la seule différence de compte des tables (52 sur 64 au plus).
- **`tests/integration/cal-pret-fuites.test.ts`** (un chemin par essai) :
  1. compte limité qui lit le projet, après passage en équipe de l'espace de Marie : `workcal.get({ projectId })` donne `project` à `null` ;
  2. aucun événement ne contient une date ou un nom de la copie (`events.changes` et `events.data` des deux postes) ;
  3. export anonymisé : aucun nom de la copie en clair ;
  4. `portfolio.overview` est identique avant et après la reprise ; aucune lecture n'est ajoutée au tableau de bord ;
  5. un fichier ordinaire enregistré par Paul après le prêt porte la copie : essai qui constate la limite ;
  6. disque d'un lecteur partiel après passage en équipe : `it.fails` « attend la Demande I1 (SD et K) ».
- **`tests/unit-web/cal-pret-ecrans.test.ts`** :
  - `givePreviewView` : phrase du prêt avec les noms, phrase du don définitif, aucune ligne si `workdays` est absent (ancien serveur). L'essai de `f3-ecrans.test.ts:166-172` reste vert ;
  - les lecteurs nomment le projet : appels de `workcal.get` enregistrés pour le chargeur des rappels (seulement pour les projets tenus par un prêt, et `projectfile.relays` jamais en équipe), les messages, le tour des règles et `loadDueDays` ;
  - la fonction de l'essai e2e qui construit le calendrier, essayée pour les sept jours de la semaine.
- **`tests/e2e/cal-pret-jours.spec.ts`** (jour réel, calendrier explicite posé par l'essai) :
  - **Paul** : équipe sept jours sur sept, fériés retirés pour l'année précédente, l'année courante et la suivante, fermeture J+1 et J+2 ; Claire (sans compte) absente à J+3 ; carte de Claire due à J+4.
  - **Marie** : sept jours sur sept, fériés retirés, aucune fermeture.
  - Paul : « Voir ce qui voyage » avec une date de fin à J+20. La ligne cite Claire. Clavier seul, focus rendu, écran 1280×813.
  - Paul donne, Marie reprend.
  - Le centre de rappels de Marie dit « dans 2 jours de travail » (J et J+4). La carte est « proche » : 1 jour de travail après aujourd'hui, au plus 3. Avec les seuls jours de Marie, elle ne l'est pas (4).
  - Marie rend ; Paul reprend la mise à jour ; son compte est inchangé.

### Étape 3 : preuve

- `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`.
- Vitest ciblé : `cal-`, `f1a-`, `f1b-`, `f2-`, `f3`, `t12-echeances`, `corr-t12`, `a4-`, `tl1b-`, `communications`, `t11-`, `t7-`, `recovery-fields-inventory`, `capture-precablage`, `sync-portees-`, `sync-etat-reduit`, `sync-join-reduit`, `migrations-frozen`, `access`, `tl2-historique-api`, `backup` (anonymisation).
- Vitest complet en tranches. Seule la famille connue `formats-matrix` et lecteur OneNote ou ODB absent peut échouer.
- `node scripts/build.mjs`.
- E2e ciblés : `f1b-signature-fichier`, `f2-partage-dossier`, `f3-relais-projet`, `f3b-fin-de-pret`, `f3b-pret-confirmation`, `f3c-message-inconnu`, `f3d-retour-lecture-seule`, `partage-projet`, `cal-*`, `t12-echeances*`, `a4-rappels`, `tl1b-rappels-cartes`, `communications`, `t11-*`. Puis **e2e complet**.
- L'e2e n'est pas rejoué à une autre date système (limite). Rien sous Windows (D-62).

### Défauts relevés par les relecteurs (à corriger avant lancement)

- **Liste des personnes copiées incomplète : les noms des modèles de carte, des étapes « responsable » des boutons, des valeurs par défaut et des champs « responsable » de type texte ne voyagent pas** (moyenne) — Brouillon, « Contenu (dates seules) » > Personnes (« champ de type personne d'un élément du projet »). Code relu : /home/user/project-os-desktop/src/core/domain/method-validation.ts:289 (le rôle `assignee` accepte un champ `text`) ; /home/user/project-os-desktop/src/backend/modules/boards/migrations.ts:221-231 (`board_card_templates.fields`, hors `items`) ; /home/user/project-os-desktop/src/backend/modules/automations/migrations.ts:117-121 (`automation_card_repeats.template_id`) ; CAL-f (origin/claude/cal-f-gestes) src/renderer/features/projects/views/automation-run.ts:224 (`templateAssignee` : modèle, sinon valeur par défaut du champ) et :338 (`step.name` d'une étape « responsable »).. Correctif : Définir les personnes comme les noms écrits dans le champ du rôle `assignee` (personne ou texte) et dans les champs personne des éléments ; dans les `fields` des modèles de carte non archivés (`board_card_templates`) ; dans les étapes `assignee` nommées des boutons (`automation_buttons.spec`) ; dans la valeur par défaut du champ responsable de chaque type. Le tout passe par la même fonction pure (`src/core/domain/workcal-lent.ts`) pour l'écrivain et pour l'aperçu. Ajouter ces quatre cas à tests/unit/cal-pret-copie.test.ts, plus un essai d'intégration (répétition créée chez Marie, échéance égale à celle de Paul). Sinon, écrire la limite et l'ajouter aux points à dire au propriétaire.
- **Export anonymisé : le pseudonyme « par forme exacte » (D-157) ne s'obtient pas en touchant seulement `PERSON_NAME_TABLE_COLUMNS`** (moyenne) — Attribution SAV du brouillon : « /home/user/project-os-desktop/src/backend/modules/backup/anonymize.ts (uniquement PERSON_NAME_TABLE_COLUMNS) », alors que la décision veut « un pseudonyme par forme exacte (D-157) ». Code : anonymize.ts:84-89 (la table des colonnes) ; :187-189 (`orphan` écarte un nom égal à une identité connue après `norm`, en minuscules) ; :233-238 (le traitement par forme exacte n'existe que pour `workcal_people`) ; :262-269.. Correctif : Attribuer aussi, dans anonymize.ts, un bloc par forme exacte qui lit `workcal_project_copies.name`, sur le modèle de :233-238 : le nom est ajouté aux orphelins s'il n'est pas exactement connu. Dans tests/integration/cal-pret-fuites.test.ts, essai 3, ajouter le cas d'une variante de casse d'une identité connue.
- **Sur un projet prêté, l'écran ne dit pas quels jours ont servi (Q1, D-136 (1)) : les phrases des rappels, des règles et du guide restent fausses ou ambiguës** (moyenne) — Brouillon : « Aucun écran neuf : l'origine « jours du projet » existe déjà (CAL-f) ». Cela n'est vrai que pour les lignes de CAL-f. Fichiers non attribués : /home/user/project-os-desktop/src/renderer/features/reminders/reminders-model.ts:17-18 (`WORKDAYS_NOTE`, affichée par ReminderCenter.tsx:162) ; /home/user/project-os-desktop/tests/e2e/cal-rappels-jours.spec.ts:70 (phrase comparée mot pour mot) ; /home/user/project-os-desktop/src/renderer/features/projects/views/kanban-rules-messages.ts:89 (`DUE_EDITOR_NOTE`) ; /home/user/project-os-desktop/docs/guide/04-projets-vues.md:844 et :1141. Règle : fiche CAL l.29 (« l'écran dit quels jours ont servi »).. Correctif : Attribuer `WORKDAYS_NOTE` (ou une ligne d'origine « jours du projet prêté » par projet) dans reminders-model.ts. Attribuer aussi l'assertion tests/e2e/cal-rappels-jours.spec.ts:70, relevée au journal avant modification. Ajouter une phrase dans le guide 04 (règles et rappels) ou dans la section « Reprendre » du guide 16. Sinon, écrire la limite et une Demande, et la dire au propriétaire.
- **« Voir ce qui voyage » ne montre que des noms, alors que D-136 (5) veut les dates montrées avant le prêt** (moyenne) — Brouillon, « Voir ce qui voyage » : `workdays` contient « équipe réglée ou départ, noms des personnes », et la phrase ne cite aucune date. Décision : /home/user/project-os-desktop/docs/DECISIONS.md:144, D-136 (5) : « dates seules, en lecture seule, montrées avant le prêt » ; fiche CAL l.33 et l.179.. Correctif : Montrer dans l'aperçu les dates qui voyagent, calculées par la même fonction que l'écrivain et sans rien écrire. Pour l'équipe : fermetures, jours travaillés, fériés retirés, rythme. Pour chaque personne : jours non travaillés, rythmes datés. Une liste repliable suffit si elle est longue. Si ORCH garde le résumé par noms, l'ajouter aux « Points à dire au propriétaire ».
- **Lecture de `projectfile.relays` par le chargeur des rappels : l'e2e `m1-mots-refus` peut rougir, et il n'est pas relevé** (basse) — Brouillon : « reminders/data.ts lit projectfile.relays une fois, hors équipe seulement ». Essai non listé : /home/user/project-os-desktop/tests/e2e/m1-mots-refus.spec.ts:165-166 (liste blanche des lectures : methods.validate, access.status, access.myPermissions, projects.list, workcal.get). Précédent : fiche CAL l.993 et l.1079 (Demande 30 de CAL-e). Chargeur : /home/user/project-os-desktop/src/renderer/features/reminders/data.ts:55-62 (les jours sont lus avant `projects.list`).. Correctif : Écrire dans la décision que `projectfile.relays` n'est lu que si la liste contient au moins un projet actif, et hors équipe. Ajouter m1-mots-refus.spec.ts:165 au relevé de l'étape 0 et à l'e2e ciblé.
- **Numéro de décision déjà pris : D-169 est « CAL-f renvoyé en relance 2 »** (basse) — Brouillon : « Décisions d'ORCH avant CAL-i (2026-11-08, D-169 ; réversibles) » et « CAL-i (lancé le 2026-11-08, D-169 …) ». Registre des décisions : /home/user/project-os-desktop/docs/DECISIONS.md:177 (D-169 = CAL-f en relance 2, commit 303b8d47, postérieur à la tête citée e8d6881d).. Correctif : Numéroter le lancement D-170. Citer la tête réelle `303b8d47` dans la décision et à l'étape 0.
- **L'identifiant UUID v7 de chaque ligne de copie porte la date et l'heure de la copie, que le brouillon dit ne jamais copier** (basse) — Brouillon, « Table, colonnes et migration » : `id` UUID, et « Jamais : … qui ou quand, … date du jour de la copie ». Code : /home/user/project-os-desktop/src/core/domain/ids.ts:5-17 (`newId` écrit `Date.now()` dans les 6 premiers octets).. Correctif : Prendre un identifiant sans horodatage, accepté par `UUID_PATTERN` (ids.ts:19), par exemple un UUID aléatoire. Ne jamais le dériver du nom (empreinte en clair, relance 1 de CAL-c, point 4). Ajouter à cal-pret-copie une assertion sur la forme de l'identifiant.
- **Le rythme (temps partiel) et les jours travaillés voyagent au titre d'une « proposition » qui manque aux points à dire au propriétaire** (basse) — Brouillon : « Proposition : le rythme et les jours travaillés en font partie », absente de la liste (a) à (d) des « Points à dire au propriétaire ». Décision : /home/user/project-os-desktop/docs/DECISIONS.md:144, D-136 (5) (« les jours de l'équipe et les absences des personnes nommées »).. Correctif : Ajouter un point (e) : « le rythme et les jours travaillés quand même voyagent aussi, sans quoi Marie ne compte pas comme Paul ». Garder la proposition réversible.
- **Copie illisible dans les rappels : un calendrier par projet « facultatif » retombe en silence sur les jours de l'emprunteur** (basse) — Brouillon : « ReminderProject reçoit un calendarOf facultatif par projet (comme BoardCardProject.calendarOf) » et « Copie illisible … Jamais un repli silencieux sur les jours de l'emprunteur ». Code : /home/user/project-os-desktop/src/renderer/features/reminders/data.ts:65-73 (calendrier commun) et :166 (`boardProjects` reçoit le calendrier commun) ; /home/user/project-os-desktop/src/core/reminders/compute.ts:136.. Correctif : Donner à `ReminderProject.calendarOf` et `BoardCardProject.calendarOf` trois états : absent = calendrier commun ; `null` = jours non lus, compte en jours du calendrier, avec la phrase. Ajouter à tests/unit-web/cal-pret-ecrans.test.ts le cas d'une copie illisible dans le chargeur des rappels.
- **Étape 2a intégrée seule : si elle contient `workcal.0003_project_copies`, la migration est figée avant la relecture adverse de CAL-i** (basse) — Brouillon, « Ordre et coordination » : signatures « livrées au premier commit de CAL-i (étape 2a, sans effet tant que la table est vide) et intégrées seules par ORCH ». Règles : /home/user/project-os-desktop/src/backend/modules/workcal/migrations.ts:1 (« Ne jamais modifier une migration livrée ») ; /home/user/project-os-desktop/tests/unit/migrations-frozen.test.ts:300-306 (figée dès l'intégration).. Correctif : Écrire que 2a ne contient aucune migration : `read.ts` traite l'absence de la table comme « aucune copie », comme pour `project_relays`. Livrer la migration avec le lot complet, après sa relecture.
- **La lecture de `projectfile.relays` prévue dans le chargeur des rappels fait échouer `f1a-sans-migration.test.ts:89`, un fichier non attribué que l'étape 0 déclare « inchangé » ; d'autres essais sont exposés** (haute) — Brouillon, « Consommateurs → Rappels » : « reminders/data.ts lit projectfile.relays une fois, hors équipe seulement ». Le tableau d'étape 0 dit « f1a-sans-migration.test.ts:26-35 … Inchangés », et l'attribution range ce fichier parmi les non attribués. Fichiers : /home/user/project-os-desktop/tests/integration/f1a-sans-migration.test.ts:88-89 ; /home/user/project-os-desktop/src/renderer/features/reminders/data.ts:46-160 ; /home/user/project-os-desktop/tests/e2e/m1-mots-refus.spec.ts:164-166 ; les simulations d'appels de /home/user/project-os-desktop/tests/unit-web/{tl1b-chargement,t4-rappels-chargement,t7-rappels-cases-chargement,cal-rappels-ecrans,a4-rappels-chargement-partage}.test.ts (`default: return null`, `access.status` → `team: false`).. Correctif : Le mieux : laisser le serveur décider en un seul appel. `workcal.get` sans paramètre renverrait en plus la carte des calendriers portés des projets tenus par un prêt sur ce poste, vide en équipe, selon la même règle que `project`. L'écran ne lirait plus les relais, et `cal-rappels-ecrans.test.ts:72` garderait un seul appel à `workcal.get`. À défaut : attribuer `f1a-sans-migration.test.ts:89` (passage de F1A, uniquement l'ajout de `reminders/data.ts`) et `m1-mots-refus.spec.ts:165` (liste des lectures). Exiger aussi que les relais ne soient lus que s'il y a au moins un projet actif listé, et que le chargeur accepte une réponse qui n'est pas une liste. Inscrire ces essais dans « Essais existants rendus faux ».
- **Deux assertions existantes deviennent fausses et manquent à la liste fermée : `f3-donner.test.ts:82` et `f3b-sans-effet.test.ts:41-42`** (moyenne) — /home/user/project-os-desktop/tests/integration/f3-donner.test.ts:71-83, assertion `:82` (`expect(r.bodySha256).toBe(saved.bodySha256)`, « le don ne change pas le contenu du projet »). /home/user/project-os-desktop/tests/integration/f3b-sans-effet.test.ts:41-42 (`expect(confirmed).toEqual(before)`, dont `observed().body` vient de `projectfile.build`). Le brouillon ne cite que `f3-donner.test.ts:52-53` et `f3b-sans-effet.test.ts:28-31`, avec la mention « uniquement ces assertions ».. Correctif : Ajouter `f3-donner.test.ts:82` et `f3b-sans-effet.test.ts:41-42` aux assertions attribuées, relevées au journal avant modification. Réécriture proposée : « même corps hors `workcal_project_copies` », ou comparer les lignes collectées sans la table de copie.
- **Les personnes copiées sont choisies par « champ de type personne d'un élément » : des noms qui servent au compte sont oubliés (responsable en champ texte, modèles de cartes, étapes « responsable » des boutons) et l'emprunteur compte en silence autrement que le prêteur** (moyenne) — Brouillon, « Contenu → Personnes ». Fichiers : /home/user/project-os-desktop/src/core/domain/method-validation.ts:289 (`assignee: ['person', 'text']`) ; /home/user/project-os-desktop/src/backend/modules/rules/service.ts:387-389 et /home/user/project-os-desktop/src/core/reminders/compute.ts:71-74 (le nom est lu dans le champ du rôle `assignee`, quel que soit son type) ; /home/user/project-os-desktop/src/backend/modules/boards/migrations.ts:221-227 (`board_card_templates.fields`) ; branche CAL-f, `src/core/domain/automation-steps.ts:39,378,417` (étape `{kind:'assignee', who:'person', name}`, puis échéance comptée avec les jours de ce nom) et `src/renderer/features/projects/views/automation-open.ts:136-151` (carte créée d'un modèle). Fiche, l.212 et 214.. Correctif : Prendre les noms de tout champ de type personne, et aussi du champ désigné par `roles.assignee` de chaque type, quel que soit son type. Y ajouter les champs correspondants des modèles de cartes du projet et les noms des étapes `assignee`/`person` des boutons du projet. La phrase de l'aperçu devient « nommés dans le projet ». Ajouter trois essais rouges (responsable texte, modèle, bouton) à `cal-pret-copie.test.ts` et à `cal-pret-jours.test.ts`.
- **« Lecture seule chez l'emprunteur » est lu comme « invisible » : rien ne montre à Marie les jours qui comptent, ce qui tranche une question métier sans la dire au propriétaire** (moyenne) — Brouillon, « Lecture seule chez l'emprunteur : … Aucun écran neuf : l'origine « jours du projet » existe déjà (CAL-f) ». Réponses du propriétaire, /home/user/project-os-desktop/docs/chantiers/CAL-JOURS-DE-TRAVAIL.md:29 (Q1 : « l'écran dit quels jours ont servi ») et :32 (Q5 : « en lecture seule chez l'emprunteur »). Branche CAL-f, `src/renderer/features/projects/views/automation-run.ts:124` : seuls les boutons disent « jours du projet », sans le nom du prêteur ni de la personne. Les rappels, les messages et les règles ne disent aucune origine.. Correctif : Au minimum, ajouter un point (e) aux points à dire au propriétaire (« les jours portés comptent mais ne sont montrés nulle part chez l'emprunteur ») et écrire cette limite au guide 16. Mieux : une phrase en lecture seule pour un projet tenu par un prêt, par exemple sur la page Partage ou dans la note des rappels, « Ce projet compte avec les jours de travail portés par le prêt de ‹Paul› », en attribuant le fichier nécessaire.
- **L'essai de fuite n° 2 ne peut pas passer tel qu'il est écrit : les événements contiennent déjà, par conception, ces noms et ces dates** (basse) — Brouillon, `tests/integration/cal-pret-fuites.test.ts`, point 2 : « aucun événement ne contient une date ou un nom de la copie (events.changes et events.data des deux postes) ». Fichiers : /home/user/project-os-desktop/src/backend/modules/workcal/service.ts:160 (`workcal.team_set`, `changes` avec les dates, Q8) et :242 (`workcal.person_set`, `data.person` = le nom) ; /home/user/project-os-desktop/src/backend/modules/core/items.ts:252-258 (`created` : `data.fields`, avec responsable et échéance) et :291-317 (`updated` : `changes` sur `fields.*`). Ces événements d'élément voyagent dans le fichier.. Correctif : Vérifier un écart : les événements ajoutés par `givePreview`, `give`, `take`, la mise à jour et `handBack` (avant et après) ne contiennent ni une date ni un nom de la copie. Vérifier aussi qu'aucun événement `workcal.*` n'apparaît chez Marie. Ne jamais l'écrire sur « tous les événements ».
- **Dans `use-automations.ts`, l'appel de `loadDueDays` n'est pas attribué** (basse) — Attribution du brouillon : « use-automations.ts (uniquement loadDueDays) ». Branche `origin/claude/cal-f-gestes`, `src/renderer/features/projects/views/use-automations.ts` : définition à `:77`, appel à `:173` dans `boardWithDays`, avec les dépendances `[board, me]`.. Correctif : Écrire : « use-automations.ts (uniquement `loadDueDays` et son appel dans `boardWithDays`, vers :171-176) ». Relever les numéros de ligne à l'étape 0, après l'intégration de CAL-f.
- **Le numéro D-169 est déjà pris** (basse) — Brouillon : « Décisions d'ORCH avant CAL-i (2026-11-08, D-169 ; réversibles) » et « lancé le 2026-11-08, D-169 ». /home/user/project-os-desktop/docs/DECISIONS.md:177 : D-169 = « CAL-f renvoyé en relance 2 (2026-11-08) », dernière décision inscrite.. Correctif : Utiliser D-170, le prochain numéro libre, partout : décisions, attribution, registre, annonces P-6.
- **La coordination avec CAL-g et CAL-h laisse la reprise sans responsable et ne réserve ni les fichiers du module `workcal` ni le numéro de migration 0003** (basse) — Brouillon, « Ordre et coordination avec CAL-g et CAL-h » : la réservation exclusive ne couvre que le contrat, `read.ts` et `renderer/api/workcal.ts`, et la phrase « la reprise se fait après eux » ne désigne personne. Fiche, /home/user/project-os-desktop/docs/chantiers/CAL-JOURS-DE-TRAVAIL.md:230 (limite de CAL-r : rythme de l'équipe non daté, « à reprendre avant CAL-g »). /home/user/project-os-desktop/src/backend/modules/workcal/migrations.ts, index.ts:39,53-54, service.ts.. Correctif : Nommer le responsable et les fichiers de la reprise : une Demande I-x inscrite, ou un lot CAL-i2. Réserver à CAL-i, le temps de son lot, `workcal/migrations.ts`, `index.ts` et `service.ts`, ainsi que le numéro 0003. Écrire que toute autre migration `workcal` prendra 0004, après l'intégration de CAL-i.
- **Le rythme daté et les jours travaillés d'une personne partent hors de l'équipe sans être soumis au propriétaire** (basse) — Brouillon, « Contenu → Proposition : le rythme et les jours travaillés en font partie ». Ce point est absent des « Points à dire au propriétaire » (a) à (d). Fiche : :32 (D-136 (5) : « absences des personnes nommées ») et Q6 (c), vers la l.189 (le temps partiel y est traité comme une donnée personnelle).. Correctif : Ajouter un point (f) : « le rythme de chaque personne nommée voyage aussi (nécessaire pour compter comme le prêteur) ». Faire dire à la phrase de l'aperçu « les jours et le rythme de travail de ‹noms› ».
- **La copie est écrite sans événement : la dérogation à la règle 2 de CONTRACTS.md et le classement « sans effet répliqué » de `projectfile.give` ne sont pas nommés** (basse) — /home/user/project-os-desktop/docs/CONTRACTS.md:33 (règle 2 : « Aucune écriture hors transaction ni sans événement ») ; /home/user/project-os-desktop/src/backend/modules/projectfile/relay.ts:135-140 (dérogation déjà accordée, limitée au fichier) et :94, :219-221 (trace `relay_given` du poste, écrite après le fichier, qui peut échouer) ; /home/user/project-os-desktop/src/backend/modules/sync/recovery-fields.ts:24-25 (définition de `no-replicated-effect` : « n'écrit que des données propres au poste ») et :452 ; /home/user/project-os-desktop/tests/integration/f3b-garde-inventaire.test.ts:118-129 (`writeMethods` exclut ce classement).. Correctif : Nommer la dérogation à la règle 2 dans les décisions et dans la ligne ajoutée à CONTRACTS.md. Autre voie : écrire dans la même transaction un événement propre au poste (`project_relay_out`), sans date. Faire confirmer par SD et K, avant le lancement, que `projectfile.give` reste `station()`, avec le motif « aucune opération journalisée, refuse l'équipe ».

