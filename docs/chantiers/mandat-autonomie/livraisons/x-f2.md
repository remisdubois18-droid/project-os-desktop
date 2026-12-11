# Livraison X-F2 — « Mon travail » : jalons à surveiller ; parcours au clavier ; petit écran ; trois profils rejoués (mandat D-288, extension F, vague 2)

Branche `claude/mandat-x-f2`, base `7a2401a84`. UC concernés : UC-15 (cockpit, prochain jalon), UC-20 (jalons), UC-21 (dépendances).
Décisions de rattachement : D-288 (extension F, situation 33), R-50 Q2 et R-51 (écran d'arrivée, encarts), ADR-U1, SM-29 (accessibilité,
petit écran), D-255/D-256 et lot 1 L1-A (règle de dépendance du Gantt), MC19-K-8/MC21-K-4 (masquage), D-PIL-3 (« Ce qui me concerne »).

## Lignes du registre

| Ligne | Avant | Livré | Preuve (U unitaire, E e2e) |
|---|---|---|---|
| EXT-F-3 | « quel jalon risque de glisser » : seulement dans « Rappels », le Gantt, le portefeuille | Encart **Jalons à surveiller** dans « Mon travail » : jalons dépassés ou proches, sortie de l'étape courante dépassée ou proche, jalons **menacés par un prédécesseur en retard** ; chaque ligne : projet, responsable, raison, date prévue ; le prédécesseur (objet bloquant) s'ouvre depuis la ligne | U `tests/unit/mandat-f-jalons.test.ts` (10), U `tests/unit-web/mandat-f-jalons.test.ts` (9), E `tests/e2e/mandat-f-jalons.spec.ts` |
| S33-a | aucun e2e clavier sur « Mon travail », une décision ou une action | Parcours au **clavier seul** (Tab, Entrée, Échap) : décisions à prendre, objet bloquant, action suivante ; erreur (motif = description accessible du bouton), annulation (« Quitter sans enregistrer ? »), refus de droit (alerte), geste permis ; noms accessibles et ordre de tabulation vérifiés. **Lecteur d'écran réel : à qualifier** | E `tests/e2e/mandat-s33-clavier.spec.ts` |
| S33-b | débordement vérifié pour le Studio seulement | « Mon travail » (deux modes, encart des jalons et ses prédécesseurs), fiche d'un jalon, centre « Rappels », recherche globale : 1024×640, 1366×768, 1920×1080 et zoom 200 % sans défilement horizontal ni contrôle hors fenêtre (sonde de l'instrument rejouée). Aucun défaut trouvé, aucun CSS changé. **Windows 125/150 % : à qualifier** | E `tests/e2e/mandat-s33-petit-ecran.spec.ts` |
| EXT-F-4b | aucun e2e n'enchaîne les trois profils | Auteur (nouvelle version publiée au Studio), chef de projet (projet, action en retard, jalon, décision confiée), décideur (décision prise depuis « Mon travail ») rejoués sur un même espace d'équipe ; écrans traversés et ressaisies comptés. **Essai humain : à qualifier** (protocole X-F1) | E `tests/e2e/mandat-f-trois-profils.spec.ts` |

## Une seule règle

- `computeMilestoneWatch` (`src/core/reminders/compute.ts`) prend les lignes de `computeReminders` (groupe « Jalons », plus un jalon que
  « En retard » a pris parce que son type le date par une échéance) : même horizon (`SOON_DAYS` jours de travail), même calendrier que le
  centre « Rappels ». Aucune seconde règle de retard ni d'horizon.
- « Menacé » = jalon ouvert, aval d'une arête de `portfolio.dependencies` portant un conflit `upstream_overdue`, `upstream_after_start` ou
  `upstream_after_due` (`LATE_PREDECESSOR_KINDS`). Les conflits sont ceux du module (`buildEdges`, règle du Gantt du lot 1), lus par l'API ;
  `src/core/portfolio/dependencies.ts` n'est ni recopié ni modifié. Le texte affiché est mot pour mot celui de l'onglet « Dépendances ».
- `compute.ts` : deux aides sorties du corps de `computeReminders` sans changement de règle (`plannedDateOf`, `workFor`) pour servir les
  deux calculs ; `calendarOfPersons` (mémo de `calendarFor`, même résolution que le chargeur des rappels) ; `hasItemTrait` (trait
  « jalon » ou « réunion » d'un élément par son type), **seul prédicat de trait** : `computeReminders`, `computeMilestoneWatch` et
  `my-work/data.ts` (`watchOf`, faut-il lire les dépendances) l'appellent, aucun ne refait `findType(…).traits.includes(…)` (reprise après
  relecture). Il reste distinct de `isMilestoneType` (Gantt), qui compte aussi un type à seul rôle « date » : changer l'un pour l'autre
  changerait les rappels.
- Les jours de travail sont lus comme le centre de rappels (`loadCalendarsByProject`, un `workcal.get`, toujours permis).

## Changements visibles (justifiés et testés)

- Nouvel encart **Jalons à surveiller** dans « Mon travail », placé juste après « Décisions à prendre » quand la disposition enregistrée
  ne le connaît pas (sinon à la place choisie ; masquable par « Personnaliser »). Le dialogue « Personnaliser » montre le même ordre.
  Justification : D-288, extension F, « quel jalon risque de glisser » dès l'ouverture. Tous les jalons sont affichés (pas de « Voir les
  N éléments » : `MyWorkFullList` n'est pas attribué à la tranche).
- Ligne : « Projet · responsable : X · dépassé|proche|menacé par un prédécesseur en retard · prévu le JJ/MM/AAAA » ; sans responsable :
  « responsable non renseigné » ; sans date : « date non planifiée » ; sortie d'étape : « Projet · sortie d'étape · … » (le décideur est
  dit dans « Décisions à prendre »). Sous la ligne : « Prédécesseur en retard : A-1 Titre » (bouton qui ouvre la fiche) et le motif.
- Notes de l'encart : dépendances non lues faute de droit (« Jalons menacés non vérifiés pour N projet(s) : votre compte ne lit pas les
  dépendances. ») ou en erreur ; étapes non lues ; jours de travail non lus (proximité en jours du calendrier).
- « Ce qui me concerne » (**choix de la session, à confirmer**) : jalon dont la personne est responsable (nom exact, même comparaison que
  `designatedOn`) ou sortie d'étape dont elle est le décideur attendu. Ces lignes comptent pour le mode d'arrivée, comme les décisions en
  X-F1 (`hasWatching`, à côté de `hasDeciding`) : une personne dont seul un jalon est à surveiller arrive sur « Ce qui me concerne » au
  lieu de « Tous mes projets » avec la note de repli. Une phrase dit combien d'autres jalons sont dans « Tous mes projets ».
  `hasMine`, `designatedOn` et la grille des droits sont inchangés. Affichage seulement.
- Chargement de l'écran : `loadMyWork(…, { stageExits: true, milestones: true })` ajoute un `workcal.get` et, **pour un projet qui a un
  jalon et si le droit est acquis** (lu sans trace), un `portfolio.dependencies`. `phases.overview` reste un seul appel (partagé avec X-F1).
  Les autres appelants (`loadMyWork()` sans `milestones`) gardent leur suite d'appels.
- Guide `docs/guide/04-projets-vues.md`, § « Mon travail » : un paragraphe ajouté.

Aucun contrat (`src/core/contracts/api/*`), aucune migration, aucune bibliothèque nouvelle. Aucun droit changé.

## Accès limité

- Un prédécesseur que le compte ne lit pas arrive masqué (même projet) ou réduit (autre projet) par `maskDependencyOverview` : la tranche
  ne retient **que** les arêtes dont les deux extrémités sont en clair (`nature` absente ou `real`). Le genre d'un conflit masqué reste dans
  la réponse (MC21-K-4) mais ne fait rien apparaître : ni ligne, ni titre, ni nom de projet (U et E : Carla ne voit ni « Mise en service des
  bornes » ni « Commander les bornes » ni « Réseau des bornes »).
- Compte sans `portfolio.dependencies` : aucun appel, note dite, aucun refus au Journal (E : Eli).
- Copie partielle : rien (comme les rappels), aucun appel.

## Relevés des parcours (EXT-F-4b, Electron sous Linux)

| Profil | Gestes | Changements d'écran | Ressaisies | Écrans |
|---|---|---|---|---|
| Auteur de méthode | 5 | 5 | 0 | Méthodes → Nouvelle version → éditeur v1.1.0 → Publier → éditeur |
| Chef de projet | 24 | 11 | 0 | Projets → Nouveau projet (méthode, informations) → projet → 3 fiches de création → projet → Mon travail |
| Décideur | 5 | 4 | 0 | Mon travail → fiche de la décision (sur la page du projet) → projet → Mon travail |

**Constat** (comportement observé, hors des fichiers de la tranche) : quand le décideur ouvre une décision depuis « Mon travail », la fiche
s'ouvre sur la page du projet ; la fermer le laisse sur le projet, pas sur « Mon travail » (un geste de plus pour revenir). Même chose au
clavier (S33-a). Proposition à porter à la coordination : retour à l'écran d'origine à la fermeture (`ProjectPage`/navigation, non attribués).

Clavier (S33-a) : 170 appuis sur Tab pour tout le parcours, aucun clic sur un contrôle (seul geste de souris : poser le point de départ en
haut de la page). Ordre relevé : « Ce qui me concerne » | « Tous mes projets » | A-1 (En retard) | D-2 | D-1 (Décisions à prendre) | J-1 |
« Prédécesseur en retard : A-1 … » (Jalons à surveiller). Refus de droit dit : « Opération refusée : le compte « Nina Roche » n'a pas la
permission « Modifier un objet » … ».

## Vérifications exécutées

- Rouge sur la base (`src/` remis à `7a2401a84` par `git stash`, essais de la tranche gardés) : unitaires `tests/unit/mandat-f-jalons.test.ts`
  et `tests/unit-web/mandat-f-jalons.test.ts` : 17 échecs sur 18 (le seul réussi : « autres appelants : aucune lecture des jours de travail
  ni des dépendances », vrai aussi avant) ; e2e `mandat-f-jalons`, `mandat-s33-clavier`, `mandat-s33-petit-ecran`, `mandat-f-trois-profils` :
  4 échecs sur 4 (encart absent).
- Vert sur la branche : `npm run typecheck` sans erreur ; `npm run lint:boundaries` conforme ; `npm run lint:overlaps` aucun chevauchement ;
  vitest : les deux fichiers de la tranche et tous les fichiers qui importent `reminders/compute`, `my-work/data`, `my-work/MyWorkPage` ou
  `sm22-atelier` (plus `a4-rappels-notification`, `reminder`) : **66 fichiers, 729 essais sur 729** ; e2e après construction : les 4 de la
  tranche et `mandat-f-mon-travail`, `pil-mon-travail`, `ux-mon-travail-liste`, `ux-personnalisation`, `mt-semaine-encart`,
  `uc08-lecture-limitee`, `pil-champ-personne`, `w4-6-listes-vides`, `t10-comptes-limites`, `pil-voir-tout`, `a4-rappels`,
  `sm29-petit-ecran` : **25 sur 25**.
- Mutations (l'essai unitaire rougit à chaque fois, puis restauration ; `git diff -- src/` vide après) : M1 extrémités masquées retenues ;
  M2 jalon pris par « En retard » ignoré ; M3 amont annulé compté comme menace ; M4 aval non-jalon retenu ; M5 dépendances lues sans le
  droit ; M6 responsable comparé sans la casse ; M7 mode d'arrivée sans les jalons ; M8 échec des dépendances tu ; M9 encart toujours à la
  fin ; M10 copie partielle lue ; R7 (relecture) jalon du jour compté « dépassé »
  (`line.days < 0` → `<= 0`). 11 sur 11 rouges. Aucune mutation e2e jouée (coût de construction) : les règles sont tenues par l'unitaire.
- Parcours d'écran : geste du chef de projet (E jalons, E trois profils) ; panne (U : dépendances et jours de travail en échec ; E : responsable
  retiré, date effacée) ; accès limité (U et E : compte sans les dépendances, prédécesseur d'un projet illisible ; aucun refus au Journal).

## Limites et points ouverts

- **Lecteur d'écran réel** (NVDA, Narrateur) : non disponible sous Linux ; noms accessibles, rôles, descriptions et ordre de tabulation
  vérifiés ; ce qu'un lecteur dit réellement est **à qualifier** sur un poste Windows.
- **Windows** (mise à l'échelle 125 et 150 %) : à qualifier ; vérifié sous Linux (Electron assemblé).
- **Essai humain** des trois profils : à qualifier (protocole `PROTOCOLE-ERGONOMIE-F.md`) ; le relevé automatisé ne mesure ni abandon ni
  compréhension.
- Menace **directe** seulement : un jalon qui dépend d'une tâche elle-même en attente d'un amont en retard n'est pas signalé (pas de
  propagation transitive) ; le Gantt du projet la montre.
- Jalon = type de trait « jalon » (comme les rappels) ; le Gantt dessine aussi en losange un type daté par une seule date sans ce trait :
  il n'entre pas dans l'encart.
- Encart « Bloqués » (option de S33-a, `cockpit.blocked`) non ajouté : l'objet bloquant d'un jalon est donné par son prédécesseur en retard.

## Reprise après relecture indépendante (2026-12-07)

| Réserve | Suite | Preuve |
|---|---|---|
| Frontière « dépassé / proche » non fixée (mutation R7 laissait 18 essais verts) | **Appliquée.** Essai ajouté dans `tests/unit/mandat-f-jalons.test.ts` : jalon prévu la veille → `overdue` (−1) ; jalon et sortie d'étape prévus aujourd'hui → `soon` (0), comme `computeReminders` où « dépassé » veut dire `dayNumber(date) < base`. Pas de défaut du code : l'essai manquait. | Vert sur la branche (10 sur 10) ; sous R7 : 1 échec sur 19 (cet essai), puis `compute.ts` restauré |
| Seconde enveloppe `calendarOfPersons` / `calendarFn` | **Juste, hors de mes fichiers.** `calendarFn` est une fermeture locale non exportée de `src/renderer/features/reminders/data.ts` (non attribué) : la tranche ne pouvait ni l'importer ni la retirer. La règle (`calendarFor`) reste unique ; l'enveloppe du noyau est la bonne place. Passage exact pour la coordination ci-dessous. | — |
| Trait « jalon » testé trois fois | **Appliquée.** `hasItemTrait` exporté de `compute.ts`, appelé par `computeReminders` (`hasTrait`), `computeMilestoneWatch` (`isMilestone`) et `watchOf` (`hasMilestone`) ; import de `findType` retiré de `my-work/data.ts`. Même expression, comportement et écran inchangés : e2e non rejoués. | `npm run typecheck` sans erreur ; `lint:boundaries` conforme ; `lint:overlaps` aucun chevauchement ; vitest : fichiers de la tranche et voisins (imports de `reminders/*`, `my-work/data`, `my-work/MyWorkPage`, `sm22-atelier`, `a4-rappels-notification`, noms en « reminder »/« rappel ») : 58 fichiers, 692 essais sur 692 |

**Pour la coordination (à inscrire au registre avant l'intégration)** : dans `src/renderer/features/reminders/data.ts` (vers les lignes 67-79),
supprimer la fermeture `calendarFn` et écrire
`const calendarOf: CalendarOfPerson | null = calendars ? calendarOfPersons(calendars, today) : null;` puis
`carriedOf.set(id, cals ? calendarOfPersons(cals, today) : null);`, avec `calendarOfPersons` importé de `../../../core/reminders/compute`
(et les imports devenus inutiles, `calendarFor`, `WorkCalendar`, retirés s'ils ne servent plus). Même mémo par nom, même `asOf` : aucun
changement de comportement attendu ; essais à rejouer : `a4-rappels*`, `reminder*`.
