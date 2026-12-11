# Livraison jalon-ferme — jalon posé un jour non travaillé signalé sur la frise (mandat D-288, vague 11, CH-390)

- Branche `claude/project-thread-x4yxv7` (branche désignée par la session du fil, COMMUN § 6), base
  `b5ab4550c8292f3a16dad4af14beec9e7d36fe79` (`claude/mandat-autonomie-cp`).
- Origine : écart 2 de x-t-essais (S07-c, classe b). Choix provisoire de la coordination, en attente de la réponse du propriétaire
  (question 2 de x-t-essais) : la frise signale le jalon comme « Mon travail » le fait déjà.
- Statut : **livré sur la branche, non intégré**. « Terminé » attend l'intégration et la vérification sur le produit assemblé.
- Données fictives (Claire, « Équipement des écoles »).

## Ce que le chef de projet peut faire

Sur la frise du Planning, un jalon ponctuel posé un jour où l'on ne travaille pas (week-end, fermeture de l'équipe, jour non travaillé
de la personne responsable) porte le mot **« Jour non travaillé »** devant son titre ; son infobulle et son nom accessible le disent
(« J-1 Livraison du fournisseur, jalon le 3 mars 2027, jour non travaillé »). La date n'est jamais déplacée (D-136 (4)).

## Règle et réemploi (critère 1)

- **Même règle que « Mon travail ».** « Mon travail » dit « tombe un jour non travaillé » quand `reminderWork(...).off`, c'est-à-dire
  `!isWorkday(calendrier, date)` (aucune demi-journée travaillée), sur les jours de la personne responsable, sinon de l'équipe.
  La frise lit la réponse que la partie locale de l'application rend déjà pour les hachures (`planning.workdays`, `planningDays` →
  `offPartOf`, même calendrier résolu par `calendarFor`, même choix responsable/équipe par `assigneeOf`) : un jour y est `part: 'day'`
  exactement quand `isWorkday` est faux. `milestoneOffDay` (`milestone-marks.ts`) ne fait que chercher la date du jalon dans ces plages.
  Aucune seconde règle des jours travaillés ; l'écran ne calcule aucun jour.
- Équivalence **prouvée** sur tous les jours de mars 2027, pour l'équipe et pour Claire (fermeture d'un jour, fermeture d'une
  demi-journée — non signalée, comme dans « Mon travail » —, week-end, rythme de Claire du lundi au jeudi) : 62 cas.
- `asOf` diffère (début de la fenêtre lue côté frise, aujourd'hui côté « Mon travail ») : sans effet, `calendarFor` n'en dépend que pour
  une personne sans période de rythme, dont le rythme est alors le même à toute date (relecture, `workcal-resolve.ts`).
- **Échelles.** À l'échelle « par jour », rien ne change (mêmes lectures). Aux échelles « par semaine » et « par mois », les jours sont
  maintenant lus **pour le seul signal des jalons**, sur la fenêtre du premier au dernier jalon dessiné (au plus 1 200 jours) ; rien n'est
  grisé ni hachuré et aucune phrase des jours n'est écrite, comme avant. Sans jalon ponctuel dessiné : aucune lecture, comme avant.
  Le droit est lu sans trace et l'appel ne part que sur « oui » : aucun refus au Journal.

## Autres vues (critère 2)

- **Gantt** (`GanttView.tsx`, non attribué) : la règle s'y applique déjà sans nouveau calcul — `calOf(id)` donne le calendrier de la ligne
  (personne responsable, sinon équipe). Signal **non posé** (fichier hors attribution) ; passage proposé ci-dessous.
- **Feuille de route du portefeuille** (`src/renderer/features/portfolio/roadmap/`) : aucun calendrier de travail n'y est lu ; le signal
  demanderait une lecture nouvelle des jours de chaque projet. **Reste ouvert**, non fait.
- **Frise imprimée** (`TimelinePrintDialog`, export PDF) : le signal n'y est pas porté (le guide dit déjà « la barre ne distingue ni le
  retard ni les jours non travaillés »). Reste ouvert.

## Lignes couvertes et preuves

| Ligne | Preuve |
|---|---|
| S07-c frise : jalon posé sur le jour fermé signalé (mot visible, nom accessible, infobulle) | U `tests/unit-web/mandat-jalon-ferme.test.ts` ; E `tests/e2e/mandat-x-t-s07.spec.ts` essai 2 (inversé : attend le signal), cliché `mandat-jalon-ferme-frise` |
| Même règle que « Mon travail » | U (équivalence sur 62 cas) ; E essai 2 (« Mon travail » et frise, même date) |
| Panne : fermeture retirée → plus de signal | E essai 1 (après `workcal.setTeam` vide, retour à la frise) |
| Jours non lus (droit refusé, échec, lecture en cours) : rien n'est dit | U |
| Échelle « par semaine » : signal dit, aucune hachure ni colonne grisée | U ; E essai 2 |
| Frise de plus de 1 200 jours (« par mois ») : lecture bornée aux jalons | U |
| Jalon d'une personne (Claire) | U |
| Accès limité | non rejoué : V1 sans comptes (D-291 Q25) ; la lecture reprend le chemin existant des hachures (droit `planning.workdays`, couvert par `cal-planning-*`) |

## Changements visibles

- Frise : mot « Jour non travaillé » (pastille d'avertissement) devant le titre d'un jalon ponctuel posé un jour non travaillé ;
  « , jour non travaillé » ajouté au nom accessible et à l'infobulle du point (avant « , en retard »).
- Aucun autre changement à l'échelle « par jour ». Aux échelles « par semaine » et « par mois », une lecture des jours en plus quand un
  jalon est dessiné (relue, comme les hachures, à chaque écriture du projet ou des jours de travail), sans effet visible hors du signal.

## Contrat et migration

Aucun changement de contrat, aucune migration.

## Fichiers modifiés

- `src/renderer/features/projects/milestones/milestone-marks.ts` (`MILESTONE_OFF_WORD`, `milestoneOffDay`, paramètre `off` de
  `milestoneTimelineName` et `milestoneTimelineTitle`, rétrocompatible) ;
- `src/renderer/features/projects/milestones/MilestoneWord.tsx` (`MilestoneOffWord`) ;
- `src/renderer/features/projects/views/TimelineView.tsx` ;
- `tests/e2e/mandat-x-t-s07.spec.ts` (essai « écart constaté » remplacé par l'attente du signal ; panne de l'essai 1 complétée) ;
- `tests/unit-web/mandat-jalon-ferme.test.ts` (nouveau) ;
- cette note.

Aucune feuille de style touchée : la pastille réemploie `badge badge-warning` et `overdue-tag-compact` ; l'écart et le non-rétrécissement
sont en style en ligne.

## Commandes exécutées et résultats

- Préparation COMMUN § 6 complète (`git fetch --unshallow`, `npm ci`, Electron après 3 tentatives, Access, Rust 1.90.0, ONE natif et wasm,
  bubblewrap, `node scripts/build.mjs`) ; `git cat-file -e 990da057^{commit}` réussi.
- Rouges d'abord, sur la base : `npx vitest run tests/unit-web/mandat-jalon-ferme.test.ts` → **5 rouges, 2 verts** (les deux verts sont des
  gardes : « rien n'est dit sans jours lus » et « aucune lecture par semaine sans jalon »). e2e S07 avec le signal coupé (équivalent de la
  base) → **2 rouges** (« Received: …, jalon le 3 mars 2027 »).
- Après code et relecture : `mandat-jalon-ferme` **9/9** ; voisins unitaires et d'intégration (`bao26-*`, `cal-planning-*`, `sm09-frise`,
  `t8-*`, `ux-mon-travail-*`, `milestone-suggestion`, `mandat-x-t-s07`, `t8-sans-effet`) : **31 fichiers, 387 essais verts**.
- e2e (`node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <spec> --trace off`, un à la fois) :
  `mandat-x-t-s07` 2/2, `bao26-jalons` 1/1, `bao26-calendrier` 1/1, `sm09-frise-etapes` 12/12, `t8-planning-echelle-couloirs` 4/4,
  `t8-comptes-limites` 2/2, `cal-planning-comptes` 1/1, `cal-planning-references` 1/1, `ux-mon-travail-liste` 3/3,
  `milestone-suggestion` 1/1 (les cinq premiers rejoués verts après les corrections de relecture).
- `npm run typecheck` : vert. `npm run lint:boundaries` : « conformes ». `npm run lint:overlaps` : « aucun chevauchement trouvé ».

## Mutations (une à la fois, restaurée après)

| Mutation | Essai qui rougit |
|---|---|
| `milestoneOffDay` compte aussi une demi-journée | U équivalence (1 rouge) |
| `milestoneOffDay` rend toujours faux (signal coupé) | U (3 rouges) ; E S07 (2 rouges) |
| Lecture réservée à l'échelle « par jour » | U « par semaine » (1 rouge) |
| Hachures et plages des barres hors de l'échelle « par jour » | U « par semaine » (1 rouge) |
| Borne de plage stricte (`from < date`) | U (3 rouges) |
| Fenêtre lue = toute la frise hors « par jour » | U « frise de plus de 1 200 jours » (1 rouge) |

## Commits

- `34c5fb742ffd60114bd0b3602dbf0e12d139ea32` — signal sur la frise, essais, e2e S07-c inversé.
- `ac32cb69a1252fe6050540f9523c3a3a868756d5` — suites de la relecture (fenêtre bornée aux jalons, `MilestoneOffWord`, essais).
- Commit de cette note : voir la tête de branche dans le message de fin du fil.

## Relecture indépendante (agent en lecture seule)

Retenu : fenêtre de lecture bornée aux jalons hors « par jour » (le signal ne s'éteignait plus sur une frise de plus de 1 200 jours) ;
mot visible porté par `MilestoneWord.tsx` ; variable `days` masquante renommée ; essais d'un jalon de Claire et d'une frise longue.

Non retenu, avec la raison :

- *Phrase d'explication aux échelles « par semaine » et « par mois » quand les jours des responsables sont refusés ou en échec* : les
  phrases existent dans `timeline-messages.ts` (non attribué) et parlent des hachures ; rien de faux n'est dit (l'écran se tait). Passage
  proposé ci-dessous.
- *Commentaire d'en-tête de `use-plan-days.ts`* (« Pas de lecture hors de l'échelle « par jour » ») devenu inexact : fichier non attribué,
  passage demandé.
- *Date jugée* : la frise juge `end` (`planningSpan` : échéance, sinon date, sinon début), « Mon travail » juge `roleDate(date, due, start)`.
  Pour le type Jalon du Studio (seul rôle date) c'est la même date ; pour un type `milestone` fait à la main qui porterait date **et**
  échéance différentes, les deux écrans différaient déjà sur la date écrite (« jalon le … »). Hors du périmètre ; signalé.
- *Calendrier d'une personne selon le compte* : en espace d'équipe, `planning.workdays` lit les jours de toutes les personnes (exception
  D-175 des hachures) alors que « Mon travail » se limite aux personnes que le compte lit. Sans effet pour le chef de projet seul (D-289) ;
  hérité des hachures.

## Choix de la session, à confirmer

1. Le mot visible est « Jour non travaillé », en pastille d'avertissement devant le titre (comme « En retard »), la date restant la date
   du jalon (aucun déplacement proposé).
2. Aux échelles « par semaine » et « par mois », les jours sont lus pour le seul signal des jalons (une lecture de plus, sans trace au
   Journal), plutôt que de ne rien dire hors de l'échelle « par jour ».
3. Une demi-journée travaillée n'est pas signalée (même règle que « Mon travail »).

## Passages demandés à la coordination

1. `src/renderer/features/projects/views/use-plan-days.ts`, deux commentaires devenus inexacts hors de l'échelle « par jour » :
   - en-tête, phrase « Pas de lecture hors de l'échelle « par jour » (le composant n'active la lecture que là) ni pour une fenêtre de plus
     de 1 200 jours. » → « Hors de l'échelle « par jour », le composant ne demande la lecture que pour le signal des jalons ponctuels, sur la
     fenêtre du premier au dernier jalon dessiné (jalon-ferme, CH-390) ; jamais pour une fenêtre de plus de 1 200 jours. » ;
   - commentaire de `usePlanDays`, « Jours lus pour la fenêtre dessinée ; `null` tant qu'ils ne sont pas lus, et quand la lecture n'est pas
     demandée (`enabled` faux). » → « Jours lus pour la fenêtre demandée par le composant (la fenêtre dessinée à l'échelle « par jour », celle
     des jalons ponctuels dessinés aux autres échelles) ; `null` tant qu'ils ne sont pas lus, et quand la lecture n'est pas demandée
     (`enabled` faux). »
2. `src/renderer/features/projects/gantt/GanttView.tsx` (facultatif, décision de la coordination) : signaler le losange d'un jalon posé un
   jour non travaillé avec `!isWorkday(calOf(id), date)` (calendrier déjà résolu de la ligne) et les mots de `milestone-marks.ts`
   (`MILESTONE_OFF_WORD`, suffixe « , jour non travaillé »). Raison : critère 2, la règle y est déjà atteignable sans nouveau calcul.
3. `src/renderer/features/projects/views/timeline-messages.ts` et `TimelineView.tsx` (facultatif) : aux échelles « par semaine » et
   « par mois », dire quand les jours des responsables n'ont pas été lus (refus ou échec) que les jalons ne sont pas signalés. Raison :
   relecture, point 2.

## Phrases du guide pour la coordination

- Guide `docs/guide/04-projets-vues.md`, paragraphe « **Planning : échelle du temps et regroupement.** », après la phrase « À l'échelle
  « Par semaine » ou « Par mois », rien n'est grisé. », ajouter :
  « **Jalon posé un jour non travaillé.** Un jalon (losange) dont la date tombe un jour où l'on ne travaille pas — jours de la personne
  responsable, sinon ceux de l'équipe : week-end, fermeture, férié — porte le mot « Jour non travaillé » devant son titre, à toutes les
  échelles ; son infobulle le dit aussi (« jalon le 3 mars 2027, jour non travaillé »). C'est la même règle que « Mon travail » (« tombe un
  jour non travaillé ») ; un jour où l'on travaille une demi-journée n'est pas signalé. La date n'est jamais déplacée. Si les jours de
  travail ne se lisent pas depuis ce poste, ou si les jalons s'étalent sur plus de 1 200 jours, rien n'est signalé. »

## Questions pour le propriétaire

Aucune nouvelle. La question 2 de x-t-essais (emplacement et mots du signal) reste celle de la coordination ; le choix pris ici est
décrit ci-dessus.

## Limites

- Q12 : aucun poste Windows ni fichier Office réel joué ; vérifié sous Linux (Electron, xvfb).
- Aux échelles « par semaine » et « par mois », si les jalons dessinés s'étalent sur plus de 1 200 jours (du premier au dernier), la lecture
  n'est pas demandée (`TimelineView.tsx`, `enabled` faux) : aucun jalon n'est signalé et rien ne le dit.
- Feuille de route du portefeuille, Gantt et frise imprimée : signal non posé (voir « Autres vues »).
- Calendrier par lieu (écart 3 de x-t-essais) : hors de cette tranche ; le site fermé est joué comme fermeture de l'équipe.
