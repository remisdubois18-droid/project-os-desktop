# CORR-T12-REPRISE — Les règles d'échéance font leur tour dès que la pause est levée ou que le projet revient

- **Branche** : `claude/corr-t12-reprise` (depuis la tête de `claude/scr-integration` ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `CORR-T12-REPRISE`.
- **UC** : UC-16 (Kanban : règles automatiques), UC-37 (Journal : une ligne par exécution, aucune ligne de refus inventée). Correction de comportement ; aucune règle neuve.
- **Décision** : **D-132 (5), confirmée par le propriétaire le 2026-11-03** (« Tout de suite ») : quand la personne **lève la pause** des automatisations, les règles d'échéance font leur tour **tout de suite**, sans attendre la prochaine ouverture de l'application ni le lendemain (plafond de 100 actions par heure inchangé). **D-132 (3)** : sur un projet prêté depuis ce poste, la règle **attend le retour** ; elle doit donc agir **dès que le projet est revenu** (retour appliqué, ou « Reprendre la main »), le jour même. Choix d'ORCH, réversible : la même reprise vaut pour un projet rouvert (clos puis rouvert) le même jour.
- **Estimation** : 4 à 8 $ [H]. Un seul lot.

## Constats (relus le 2026-11-03 sur la tête d'intégration `db5c93b3` ; rouvre-les avant de coder)

1. `src/renderer/features/projects/views/rules-due.ts`, `createDueTourGate()` (l. 286-316) : `once(projectId, who, day)` **consomme le tour du jour** dès qu'il est demandé, avant de savoir si le tour a pu agir. `src/renderer/features/projects/views/use-due-rules.ts`, `dueTourFor` (l. 45-72) appelle `gate.once(...)` puis `runDueTour(...)` ; un tour bloqué par la pause (`dueBlocker`, l. 90-92 de `rules-due.ts`), par la lecture seule ou par le prêt est donc **consommé pour la journée** : limite (e) du journal de T12c (« la règle reprend à la prochaine ouverture de l'application, ou le lendemain, non à la levée de la pause »).
2. Le pilote (`useDueRules`, `use-due-rules.ts` l. 79-92) ne relance un tour qu'au changement de jour (minuteur d'une minute qui ne lit que l'horloge).
3. La pause du projet se lève par `automation.setPaused` depuis deux écrans : `use-rules-state.ts` (l. 114, fenêtre « Règles automatiques… ») et `use-automations.ts` (l. 210-212, fenêtre « Automatisations… », pause du projet quand `buttonId` est absent). Les trois crochets sont montés par `KanbanView.tsx` (l. 180-184).
4. Guide `docs/guide/04-projets-vues.md` l. 842 : « elle reprend quand le projet est rendu » (vrai seulement à la prochaine ouverture) et rien sur la levée de la pause ; l. 840 : « les cartes restantes seront traitées à la prochaine ouverture » (plafond : **inchangé**, hors mission).

## Forme attendue (la session choisit la plus petite qui ferme le trou ; à confirmer à l'étape 0)

- **Un tour bloqué ne consomme pas le jour** : quand le tour n'a pas pu agir à cause de la pause, de la lecture seule ou du prêt (aucune écriture), le registre ne marque pas le jour comme fait pour ce projet et ce compte ; le tour suivant du même jour (nouvelle ouverture du Kanban du projet, ou signal ci-dessous) peut agir. Un tour qui a agi, ou qui n'avait rien à faire, ou que le plafond a coupé, reste consommé comme aujourd'hui.
- **Signal de levée de la pause** : après un `automation.setPaused` **réussi** avec `paused: false` pour le projet (pas pour un seul bouton), l'écran réveille le pilote des règles d'échéance du même projet, qui fait son tour aussitôt (même garde `enter`, mêmes droits lus sans trace, même `callFor`). Un signal d'écran en mémoire suffit (par exemple une fonction exportée par `use-due-rules.ts`) ; **aucun appel au noyau ajouté, aucune lecture ajoutée au tableau de bord**.
- **Retour d'un projet prêté** : aucun câblage dans les écrans du partage n'est demandé : comme le tour bloqué par le prêt n'a pas consommé le jour, la prochaine ouverture du Kanban du projet après le retour (ou après « Reprendre la main ») fait le tour. Si l'étape 0 montre que le Kanban reste monté pendant l'application du retour, écris-le en Demande au lieu de toucher aux écrans du partage.
- **La phrase « Règles d'échéance non appliquées sur N cartes »** reste dite **au plus une fois par projet, par compte et par jour** (pas à chaque ouverture du Kanban pendant une pause) ; rien n'est écrit au Journal (choix 6 de T12c inchangé).

## Mission

**Étape 0** (aucun code) : SHA ; relis la fiche `docs/chantiers/T12-AUTOMATISATION-2.md` (journal du lot T12c : choix 5 à 8, limites (e)), `rules-due.ts`, `use-due-rules.ts`, `use-rules-state.ts`, `use-automations.ts`, `KanbanView.tsx` l. 170-190, et les essais `tests/unit-web/t12-echeances-ecrans.test.ts`, `tests/integration/t12-echeances-*.test.ts`, `tests/e2e/t12-echeances*.spec.ts` ; écris au journal la forme retenue.

**Étape 1 — essais rouges d'abord** : `tests/unit-web/corr-t12-reprise.test.ts` (sans `.tsx` dans le projet node ; jour et minuteur injectés) : (a) tour bloqué par la pause, puis pause levée par l'écran : un second tour le **même jour** agit (les appels d'écriture partent une fois, la marque est réclamée) ; (b) tour bloqué par le prêt, puis le relais dit le projet rendu, nouvelle ouverture du Kanban le même jour : le tour agit ; (c) tour qui a agi : une nouvelle ouverture le même jour n'appelle aucune écriture ; (d) tour coupé par le plafond : inchangé (pas de nouveau tour le même jour) ; (e) la phrase de blocage n'est dite qu'une fois par jour malgré trois ouvertures pendant la pause ; (f) la levée de la pause d'**un seul bouton** ne réveille rien ; (g) compte changé entre-temps : le tour part sous le compte décidé (`callFor`), jamais un refus inscrit au Journal. `tests/e2e/corr-t12-reprise.spec.ts` (horloge de l'application fixée comme `t12-echeances.spec.ts`) : règle d'échéance active, pause posée, ouvrir le projet : rien n'agit ; lever la pause dans « Règles automatiques… » : l'effet est là **sans rouvrir l'application**, une seule fois ; rouvrir : rien de plus ; 1280×813 inchangé. Constate les essais rouges.

**Étape 2 — correction** ; essais verts ; rejoue les essais `t12-*` et `t11-*` (vitest et e2e).

**Étape 3 — preuve** : typecheck, lint:boundaries, lint:overlaps, vitest ciblé puis complet, e2e `t12-*`, `t11-*`, `tl2-*`, `corr-t12-reprise` puis **e2e complet**. Guide `docs/guide/04-projets-vues.md` : la phrase « elle reprend quand le projet est rendu » dit « dès que le projet est revenu, à la prochaine ouverture de son tableau » ; une phrase neuve : « Quand vous levez la pause, les règles d'échéance font leur tour tout de suite. » ; rien d'autre. Journal, limites.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/projects/views/rules-due.ts` (uniquement le registre des tours et ce qu'il compte comme fait ; fichier de T12, clos ; passage accordé le 2026-11-03 par ORCH).
- `src/renderer/features/projects/views/use-due-rules.ts` (uniquement le signal de reprise et le tour qu'il déclenche ; fichier de T12, clos ; passage accordé le 2026-11-03 par ORCH).
- `src/renderer/features/projects/views/use-rules-state.ts` et `src/renderer/features/projects/views/use-automations.ts` (uniquement l'appel du signal après une levée de pause réussie du projet ; fichiers de T12 et de T11, clos ; passage accordé le 2026-11-03 par ORCH).
- `docs/guide/04-projets-vues.md` (uniquement les deux phrases ci-dessus, section « Règles automatiques » ; fichier de S ; passage accordé le 2026-11-03 par ORCH, annonce au journal de S).
- Nouveaux : `tests/unit-web/corr-t12-reprise.test.ts`, `tests/e2e/corr-t12-reprise.spec.ts`.
- `docs/chantiers/CORR-T12-REPRISE.md` (cette fiche).

## Journal

(Une ligne par étape.)

2026-11-03 — **Accord d'ORCH avant lancement** (D-132 (3) et (5), D-135) : annonce P-6 écrite au journal de S (guide 04) ; T11 et T12 clos : cette entrée tient lieu d'annonce pour leurs fichiers. Aucun autre chantier ne touche ces fichiers en ce moment (CAL-JOURS-DE-TRAVAIL, qui changera plus tard le compte des jours de `automation-rules.ts`, attend cette correction). Enchaîne SANS demander de validation ; arrête-toi à la fin prouvée et poussée, ou si une décision manque réellement. Leçons : e2e COMPLET avant de livrer ; droit lu puis appel : `decisionFor`/`callFor` (D-121) ; aucune lecture ajoutée au tableau de bord ; jour injecté dans les essais, jamais d'essai dépendant du jour ; jamais d'essai qui fige des totaux de tout le produit ; pousse souvent, la machine peut redémarrer.

2026-11-03 — **Étape 0** : départ `eecede932903b2d17b8ed904b48db49c10baa817` (tête de `claude/scr-integration`). Constats 1 à 4 rouverts et confirmés dans le code. Forme retenue : `createDueTourGate` gagne `release` (rend le jour) et `saidOnce` (phrase de blocage une fois par jour) ; `runDueTour` appelle un rappel facultatif `onBlocked` (son résultat ne change pas) ; registre de réveil (`onDueWake`, `wakeAfterPause`) placé dans `rules-due.ts` plutôt que dans `use-due-rules.ts` pour éviter un import circulaire avec `use-automations.ts` ; `use-due-rules.ts` le ré-exporte. Le pilote est sorti de React (`startDueRules`) pour être essayé sans `.tsx`.
2026-11-03 — **Étape 1** : `tests/unit-web/corr-t12-reprise.test.ts` (7 cas) : rouges constatés sur (a), (b), (g) (commit `2ccfa2d`, coquille sans comportement) ; (c) à (f) verts d'emblée (comportement conservé). `tests/e2e/corr-t12-reprise.spec.ts` : rouge constaté sur le code d'avant (build à `2ccfa2d`) : le commentaire n'apparaît pas après la levée de la pause.
2026-11-03 — **Étape 2** : correction dans `rules-due.ts`, `use-due-rules.ts`, `use-rules-state.ts`, `use-automations.ts` ; essais verts. Un premier essai de forme (champ `blocked` dans le résultat) cassait 2 essais de `t12-echeances-api` : remplacé par le rappel `onBlocked`.
2026-11-03 — **Étape 3** : preuve (voir Limites) ; guide `04-projets-vues.md` : la phrase de reprise et la phrase neuve, rien d'autre.

2026-11-03 — **Intégration et clôture par ORCH (D-138)** : fusion sans conflit ; à l'intégration, typecheck rouge sur `tests/e2e/corr-t12-reprise.spec.ts` l. 45 (`window` inconnu dans le projet des essais : l'essai avait changé après le dernier typecheck de la session) → corrigé par ORCH comme les autres essais (`globalThis`) ; puis typecheck, frontières, chevauchements verts ; vitest complet : seul échec permanent `formats-matrix` (composant ODB absent) ; e2e complet **456 réussis, 6 ignorés, 0 échec** (dont `corr-t12-reprise`, `t12-*`, `t11-*`). Chantier clos.

## Demandes au coordinateur

## Limites

**Commandes et résultats exacts** (conteneur Linux, Electron installé au 2e essai de `ensure-electron.mjs`) :
- `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « conformes » ; `npm run lint:overlaps` : « aucun chevauchement trouvé ».
- `npx vitest run tests/unit-web/corr-t12-reprise.test.ts tests/integration/t12-echeances-api.test.ts tests/unit-web/t12-echeances-ecrans.test.ts` : 43 passés ; `t12-*` et `t11-*` d'écran : 82 passés (avant l'ajustement `onBlocked`, non rejoués en bloc ensuite, mais les trois fichiers ci-dessus l'ont été).
- `npx vitest run` (complet, code final hors guide) : seuls échecs = lecteur OneNote facultatif absent : `documents-one`, `formats-pieces` (×2), `formats-matrix`, `one-wasm-component`. Aucun autre.
- `node scripts/run-e2e.mjs tests/e2e/corr-t12-reprise.spec.ts tests/e2e/t12-*.spec.ts tests/e2e/t11-*.spec.ts tests/e2e/tl2-*.spec.ts` : 29 tests, 28 passés au premier passage ; l'échec était mon essai neuf (hauteur de colonne comparée alors qu'un commentaire s'ajoute : comparaison limitée à la largeur), puis 1 passé.
- `node scripts/run-e2e.mjs` (COMPLET, après tous les changements de code) : **454 passés, 7 ignorés, 1 échec : `documents-one.spec.ts` (lecteur OneNote facultatif absent, connu, non corrigé)**.

**Limites.** (1) Rien vu par une personne, rien sous Windows. (2) Le plafond de 100 actions/heure est inchangé : un tour coupé par le plafond reste compté pour le jour. (3) Le réveil est un signal d'écran en mémoire : il n'agit que si le Kanban du projet est monté sur ce poste ; une pause levée depuis un autre poste ne réveille rien ici (la règle agit à la prochaine ouverture). (4) Un réveil reçu pendant qu'un tour du même projet est en cours est ignoré (garde `enter`). (5) Retour d'un projet prêté : aucun câblage dans les écrans du partage ; la règle agit à la prochaine ouverture du Kanban, comme la fiche le prévoit (non essayé en e2e : l'essai (b) le prouve au niveau du pilote avec un relais simulé). (6) L'essai e2e ne compare que la largeur de colonne (la hauteur suit le contenu des cartes). (7) La fenêtre « Automatisations… » (pause du projet, `use-automations.ts`) est câblée mais prouvée seulement par le chemin de « Règles automatiques… » en e2e ; le signal est le même fonction.

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Aucune écriture du noyau ajoutée, aucune ligne de Journal ajoutée : seul le moment du tour change. Exécute réellement les vérifications. Pousse souvent : la machine peut redémarrer. Restitution : UC, fichiers, commandes et résultats, limites, décisions ouvertes ; jamais « terminé » sans preuve sur le produit assemblé.
