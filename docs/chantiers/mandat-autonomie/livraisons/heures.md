# Livraison heures — heures de réunion dans l'agenda exporté (mandat D-288, vague 11, CH-385)

- Branche `claude/project-thread-56i6ke` (branche désignée par la session du fil, COMMUN § 6), base
  `b5ab4550c8292f3a16dad4af14beec9e7d36fe79`. Registre : CH-385. Écart couvert : **L2bis-A4**, partie sans messagerie (D-306 : l'invitation
  par courriel, iMIP, n'en fait pas partie).
- Statut : **livré sur la branche, non intégré**. « Terminé » attend l'intégration et la vérification sur le produit assemblé.
- Données fictives dans tous les essais (Claire, COPIL du partenaire, serveur CalDAV simulé).

## Ce que le chef de projet peut faire

Claire donne une heure de début et de fin à une réunion, en la planifiant (dialogue **Planifier une réunion**) ou ensuite dans le bloc
**Horaire** d'**Avant la séance** ; sans heures, la réunion reste « journée entière ». L'heure apparaît dans la liste des réunions et dans
« Avant la séance ». L'agenda exporté (fichier ICS ou CalDAV) reprend ces heures dans le fuseau du poste ; une réunion déplacée remplace
l'ancienne entrée, sans doublon.

## Lignes couvertes et preuves

| Critère de la consigne | Preuve |
| --- | --- |
| 1. Heures facultatives ; fin avant le début refusée à l'écran, dite | e2e `tests/e2e/mandat-heures.spec.ts` (dialogue et « Avant la séance ») ; intégration `tests/integration/mandat-heures.test.ts` (refus, rien d'écrit) ; unitaire (`meetingHoursSchema`) |
| 2. ICS : `DTSTART`/`DTEND` avec fuseau, fuseau du poste lu, même `UID`, `SEQUENCE` qui monte, sans doublon | unitaire `tests/unit/mandat-heures-ics.test.ts` (15 essais : mise en forme été et hiver, `VTIMEZONE` Paris, Tokyo, Sydney, UTC, échappement, relecture, plan déplacé deux fois) ; intégration (fichier ICS : réunion déplacée deux fois, SEQUENCE 0, 1, 2 ; poste à New York) ; e2e (fichier relu, SEQUENCE 0, 1, 2) |
| 2. CalDAV | intégration, serveur CalDAV simulé : heures publiées, `VTIMEZONE` dans la ressource, heures changées → une seule écriture `PUT` avec `If-Match` sur la même ressource, SEQUENCE 1 |
| 3. Heure dans la liste et « Avant la séance » | e2e (ligne de la liste « 15/12/2026, 14 h 00 – 15 h 30 », ligne `data-hours-line`) ; intégration (`meetings.list`, `meetings.get`) |

Non couvert : import dans un vrai Outlook, Exchange ou Google Agenda, ni CalDAV réel (Q12, catégorie (c)) ; export lancé par l'API dans
l'e2e (`connectors.analyse` puis `connectors.apply`), pas par les boutons de l'écran des connexions (déjà couverts par `connectors.spec.ts`).

## Changements visibles

- Dialogue **Planifier une réunion** : champs **Heure de début** et **Heure de fin** (masqués pour une réunion prévue par la méthode et pour
  un type sans date) ; message « L’heure de fin doit être après l’heure de début. » ; **Planifier** inactif tant que la saisie est refusée ;
  une seule heure : « Indiquez l’heure de début et l’heure de fin, ou aucune des deux (journée entière). ».
- **Avant la séance** : bloc **Horaire** (« 14 h 00 – 15 h 30 » ou « Journée entière : aucune heure de début ni de fin. »), bouton
  **Modifier l’horaire**. Le fuseau n'est nommé (« (fuseau Europe/Paris) ») que si la réunion a été réglée dans un autre fuseau que le poste.
- Liste des réunions : l'horaire après la date ; même jour, tri par heure de début après les journées entières.
- Journal : « Horaire : … » dans l'événement `meetings.access_changed`, horaire dans le résumé de la planification.
- Agenda exporté : réunion à heures en `DTSTART;TZID=…`/`DTEND;TZID=…` avec un `VTIMEZONE` par fuseau, `TRANSP:OPAQUE` (le créneau est
  occupé) ; fuseau UTC en `Z` ; lignes de l'analyse « 22/10/2026, 14 h 00 – 15 h 00 (Europe/Paris) ». Journée entière, échéances et jalons
  inchangés (même empreinte qu'avant : aucune `SEQUENCE` ne monte pour eux).

## Contrat et migration

- Contrat `src/core/contracts/api/meetings.ts`, **ajout seul** : `MEETING_TIME_PATTERN`, `MEETING_HOURS_ORDER_REFUSAL`, `MeetingHours`,
  `meetingHoursSchema`, `MeetingHoursColumns`, `meetingHoursOfRow`, `meetingHoursLabel` ; champ facultatif `hours` dans
  `MeetingSummary`, `MeetingDetail`, `MeetingAccess` ; paramètre facultatif `hours` (`start`, `end`, `timeZone`) de `meetings.schedule`
  et de `meetings.setAccess` (absent : inchangé ; `null` : retiré ; sinon fin après le début) ; **relance 1** : `modality` et
  `accessLink` de `meetings.setAccess` deviennent facultatifs (absents : inchangés). Aucune méthode nouvelle (catalogue des droits
  inchangé).
- **Fuseau porté par l'opération (relance 1)** : l'écran lit le fuseau du poste (`Intl`) et l'envoie avec les heures ; la partie locale le
  juge connu au poste d'origine seulement et le reprend tel quel au rejeu sur un autre poste (jamais relu ni refusé là-bas).
- Ligne proposée pour `docs/CONTRACTS.md` § 8 : « 2026-12-11 — mandat D-288, heures (CH-385) : `meetings.ts`, ajout seul : heures d'une
  réunion (`MeetingHours`, `meetingHoursSchema`, `meetingHoursLabel`, `meetingHoursOfRow`), `hours` facultatif (avec le fuseau du poste
  d'origine, repris tel quel au rejeu) dans `meetings.schedule`, `meetings.setAccess`, `MeetingSummary`, `MeetingDetail`, `MeetingAccess` ;
  `modality` et `accessLink` facultatifs dans `meetings.setAccess` (absents : inchangés) ; `meeting_details` (heures) lue en SQL par le
  module connecteurs pour l'agenda exporté. »
- Migration **`meetings.0010_hours`** (ajout seul) : `start_time`, `end_time`, `time_zone` dans `meeting_details` (table répliquée : les
  heures voyagent avec la réunion), contraintes : trois valeurs ensemble ou toutes NULL, `HH:MM`, fin après le début. Empreinte attendue
  dans `tests/unit/migrations-frozen.test.ts` (liste `INTEGRATED`, à poser par la coordination) :
  `'meetings.0010_hours': '4dbca06c583e4fd8352d28c188e179b0d131f2cc6edbec2fce23db100eee0428'`.

## Fichiers modifiés

- Attribués : `src/core/contracts/api/meetings.ts`, `src/backend/modules/meetings/service.ts`, `src/backend/modules/meetings/migrations.ts`,
  `src/core/connectors/ics.ts`, `src/core/connectors/calendar.ts`, `src/backend/modules/connectors/caldav.ts`,
  `src/renderer/features/meetings/MeetingsTab.tsx`, `src/renderer/features/meetings/BeforeSession.tsx`,
  `docs/guide/12-connecteurs-assistants.md` (« Publier un agenda »).
- Essais neufs : `tests/unit/mandat-heures-ics.test.ts`, `tests/integration/mandat-heures.test.ts`,
  `tests/integration/mandat-heures-deux-postes.test.ts` (relance 1), `tests/e2e/mandat-heures.spec.ts`.
- Passage accordé par la coordination (commit séparé « Passage demandé », voir plus bas) : `src/backend/modules/connectors/service.ts`.

## Commandes et résultats

- Préparation COMMUN § 6 complète (historique complet, `npm ci`, Electron, Access, Rust 1.90.0 et lecteur ONE natif et wasm, bubblewrap,
  `node scripts/build.mjs`) : réussie.
- Essais rouges sur la base (arbre jetable `git worktree` à `b5ab4550c`, essais neufs seuls) : **19 rouges sur 21** ; les 2 verts sont les
  témoins de non-régression (« journée entière inchangée », « empreinte inchangée »).
- Sur la branche : `npx vitest run tests/unit/mandat-heures-ics.test.ts tests/integration/mandat-heures.test.ts` : 21 sur 21.
- Voisins (`connectors-caldav`, `connectors-calendar-import`, `connectors`, `mandat-croise-s36a2-r3-avant`, `mandat-r3-avant`,
  `mandat-ti-invitation`, `meetings*` en intégration ; `connectors-ics-read`, `connectors`, `mandat-r3-avant`, `mandat-ti-invitation`,
  `meetings*` en unitaire ; `mandat-r3-avant-ecrans`, `mandat-ti-invitation-ecrans`, `meetings-pieces-indisponibles` en unit-web) : verts,
  sauf `migrations-frozen` (complétude, empreinte à poser, attendu).
- `npx vitest run tests/unit/` : 11 870 réussis, 49 sautés, **1 échec : `migrations-frozen` (complétude, `meetings.0010_hours`)**, attendu.
- `npm run typecheck` : vert. `npm run lint:boundaries` : « conformes ». `npm run lint:overlaps` : « aucun chevauchement trouvé ».
- e2e (`node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichier> --trace off`) : `mandat-heures.spec.ts`
  1 réussi ; voisins `mandat-r3-avant-seance.spec.ts` 1 réussi, `mandat-ti-invitation.spec.ts` 1 réussi, `meetings.spec.ts` 3 réussis.

## Mutations (une à la fois, restaurée ensuite)

| Mutation | Résultat |
| --- | --- |
| M1 `icsZonedProperty` écrit toujours en `Z` | 6 rouges |
| M2 heures retirées de l'empreinte du plan | **survit** : la description de l'événement porte l'horaire, l'empreinte change quand même (seconde garde) |
| M3 contrat : fin égale au début acceptée | 2 rouges |
| M4 `VTIMEZONE` : `DTSTART` d'observance avec le décalage d'après | 3 rouges |
| M5 fuseau du poste remplacé par « Europe/Paris » | 1 rouge (poste à New York) |
| M6 fuseau inconnu non écarté | 1 rouge |
| M7 `TRANSP:OPAQUE` retiré | 1 rouge |
| M8 heures non écrites à la planification | 5 rouges |
| M9 CalDAV : heure de début ignorée dans la comparaison | **survit** : un changement d'heure monte aussi la `SEQUENCE`, comparée (seconde garde) |

## Relance 1 (moment C de la coordination, 2026-12-11)

- Fuseau porté par l'opération : `meetingHoursSchema` porte `timeZone` (lu par l'écran), jugé connu à l'origine seulement, repris tel quel
  au rejeu ; la partie locale ne lit plus son propre fuseau. Essai `mandat-heures-deux-postes` : A (Paris) planifie puis déplace, B rejoue
  réglé sur New York : même fuseau sur A, le point et B, tables répliquées identiques.
- `meetings.setAccess` : `modality` et `accessLink` facultatifs ; le bloc « Horaire » n'envoie que `hours`. Essai : une modalité changée
  depuis par un autre geste n'est pas écrasée ; le Journal ne dit que l'horaire.
- Les 8 essais d'intégration de la relance sont rouges sur la tête précédente `9db8ec05d` (paramètres refusés, fuseau absent) et verts ici.
- Mutations de la relance : fuseau remplacé par celui du poste au rejeu → 2 rouges ; modalité absente remise à « non précisée » → 1 rouge ;
  fuseau non jugé à l'origine → 1 rouge.
- Rejoués après la relance : essais neufs (23 sur 23, plus l'essai à deux postes), voisins (119 sur 119), `typecheck`, `lint:boundaries`,
  `lint:overlaps` (aucun chevauchement), e2e `mandat-heures.spec.ts` et `mandat-r3-avant-seance.spec.ts` verts.

## Commits

- `d001250673ae16a9e1f68fda211352c121a372b9` : tranche (code, essais unitaires et d'intégration) ;
- `a6de65b4e617918654d6d63fa3f94015085a1c12` : e2e, guide 12, corrections de la relecture indépendante ;
- commit de la note, commit de la relance 1, mise à jour de la note, puis, en fin de branche, le commit « Passage demandé »
  (`connectors/service.ts`) ; leurs hashs complets sont dans le message de fin du fil.

## Choix de la session, à confirmer

1. **Heures dans `meeting_details`** (compléments de la réunion, comme la modalité), pas dans les champs de la méthode : aucune méthode ni
   pack touché ; l'agenda les lit à part.
2. **Début et fin ensemble** : une heure seule est refusée (une fin absente donnerait une réunion de durée nulle dans Outlook). Fin le même
   jour, après le début : **une réunion qui passe minuit n'est pas possible** (voir « Limites »).
3. **Fuseau gardé avec les heures** : celui du poste où l'écran les a posées, envoyé avec l'opération (relance 1) ; redonner les heures
   depuis un poste d'un autre fuseau enregistre ce nouveau fuseau (c'est un vrai changement, la `SEQUENCE` monte). Un fuseau inconnu du
   poste qui exporte : réunion exportée en journée entière, jamais devinée.
4. **`TZID` avec `VTIMEZONE`** (une observance par changement d'heure, lue dans la base des fuseaux du poste par `Intl`, sans règle écrite à
   la main) plutôt qu'une heure convertie en UTC : le fichier relu montre l'heure de Paris ; fuseau UTC en `Z`.
5. **Heures par `meetings.setAccess`** (paramètre facultatif) plutôt qu'une méthode nouvelle : aucune ligne de droits, de domaines ni de
   récupération à toucher. L'événement du Journal reste `meetings.access_changed` ; il ne dit la modalité que si elle est envoyée ou change
   (le bloc « Horaire » n'envoie que les heures).
6. Réunion prévue par la méthode (réunion de départ) : pas d'heures au dialogue ; elles se posent ensuite dans « Avant la séance ».
7. Invitation `.ics` importée : son heure reste dans la description (comportement de ti-invitation inchangé) ; elle ne remplit pas les champs
   d'heure, faute d'heure de fin dans `MeetingInvitation`.

## Passages demandés à la coordination

- `src/backend/modules/connectors/service.ts` (fichier de x-c-connecteurs en vague 11), appel `planCalendar` (l. 1529 sur la base) : un import
  (`meetingHoursOfRow`, `MeetingHours`, `MeetingHoursColumns`) et l'argument `meetingHours`, lu en SQL dans `meeting_details` (même règle
  que les autres lectures inter-modules, aucun import du module réunions ; aucune exception de frontière nécessaire, contrairement à ce
  qu'annonçait ma demande). **Accord de la coordination** ; posé dans le dernier commit de la branche, « Passage demandé », à garder ou à
  rejouer après x-c-connecteurs. Sans lui, les heures n'atteignent ni l'ICS ni CalDAV.
- `tests/unit/migrations-frozen.test.ts` : empreinte de `meetings.0010_hours` ci-dessus.
- Registre : inscrire ce passage sous CH-385 (CTRL-5).
- `src/core/meetings/invitation.ts` l. 204 (commentaire « aucun champ d'heure dans la fiche ») : devenu inexact, à reformuler par son
  responsable (« l'heure d'une invitation reste dans la description ; les champs d'heure ne sont pas remplis »).

## Phrases du guide pour la coordination

- Guide 09 (`docs/guide/09-reunions-enregistrements.md`), paragraphe de planification d'une réunion : « Vous pouvez donner une **heure de
  début** et une **heure de fin** à la réunion (facultatives : sans elles, la réunion dure la journée entière). Une fin qui n’est pas après le
  début est refusée. L’heure se change ensuite dans **Avant la séance**, bloc **Horaire**, et apparaît dans la liste des réunions. »
- Guide 09, même paragraphe, limite : « Une réunion ne peut pas passer minuit : l’heure de fin est celle du même jour, après l’heure de
  début. Pour une séance qui se prolonge au-delà de minuit, planifiez deux réunions. »
- Guide 09, tableau d'état : « Heures de réunion reprises par l’agenda exporté — L2bis-A4 | Vérifié sous Linux (e2e `mandat-heures.spec.ts`,
  fichier ICS) ; CalDAV sur serveur simulé seulement ; aucun vrai Outlook ni Exchange essayé ».

## Questions pour le propriétaire

Aucune bloquante. Les choix 2 (début et fin ensemble, pas de réunion après minuit) et 7 (heure d'une invitation non reprise dans les champs)
peuvent être confirmés en une phrase.

## Limites

- **Pas de réunion qui passe minuit** : la fin est le même jour que le début, après lui (contrat, contrainte de la migration, écran). Une
  séance de 22 h à 1 h est refusée avec « L’heure de fin doit être après l’heure de début. » ; il faut la planifier en deux réunions.
- **Écart préexistant constaté, hors tranche** : `meetings.schedule` horodate l'objet réunion à l'instant de l'écriture et non à celui de
  l'opération ; au rejeu sur un autre poste, `items.created_at` et `updated_at` diffèrent d'environ une milliseconde (tables `items` non
  identiques). Constaté aussi sur la base `b5ab4550c`, sans heures. L'essai à deux postes fixe donc l'horloge, comme
  `mandat-jalons-suites-deux-postes.test.ts`. À confier au responsable du module réunions.
- **Q12** : aucun poste Windows ni fichier Office réel joué ; aucun import dans Outlook, Exchange ou Google Agenda, aucun serveur CalDAV réel.
- Les heures qui n'existent pas ou sont ambiguës le jour d'un changement d'heure (2 h 30 fin mars à Paris) ne sont pas signalées à l'écran ;
  le `TZID` laisse l'agenda lecteur les résoudre.
- Le `VTIMEZONE` liste une observance par changement d'heure des années des réunions (pas de `RRULE`) : valide, plus long si les réunions
  s'étalent sur plusieurs années.
- `LAST-MODIFIED` reste la date de modification de l'objet réunion : il ne bouge pas quand seules les heures changent (la `SEQUENCE` monte).
- Relecture indépendante (agent en lecture seule) : aucun bloquant ; corrigés : mise en forme unique de l'horaire, e2e commité, commentaire
  déplacé, fuseau de fin dans `calendarStateKey`, champs d'heure masqués pour un type sans date, libellé « (fuseau …) ». Non retenus : ceux
  écrits sous « Limites » et « Choix » ci-dessus (portée de la tranche).
