# SEC-D1 — La porte d'accès interne `BackendApp.dispatcher` n'est plus publique

- **Branche** : `claude/sec-d1-dispatcher-prive` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : transversal (UC-06, UC-42)
- **État** : lancé le 2026-10-26 par ORCH (vague 29)
- **Source** : décision D-46 (propriétaire, 2026-10-26 : « dans le prochain lot ») ; limite relevée par la revue adversariale de REP-IMP-2 (constat « Seul sync rejoue n'est pas étanche : BackendApp.dispatcher est public, ce qui contourne la garde REPLAY_ONLY et le CapturePort ») et par REP-IMP-3 (demande 4)
- **Estimation** [H] : 1,5 à 3 $; arrêt à 5 $.

## Mission

`BackendApp.dispatcher` (`src/backend/app/backend-app.ts:85`, `readonly dispatcher = new ApiDispatcher()`) est public : tout code qui détient l'application peut appeler `app.dispatcher.replay(...)`, `setGuards`, `setResultFilters`, `invoke` et contourner ainsi `REPLAY_ONLY_METHODS` (seule `invoke` le refuse) et le port de capture. L'écran, lui, n'atteint que `invoke` par l'IPC (`pos:invoke`) : l'impact réel est limité au code du processus principal. **Mission** : réduire cette surface sans changer le comportement.
1. Rends `dispatcher` **privé** à `BackendApp` (de préférence champ privé du langage `#dispatcher` ; sinon `private` TypeScript, en le disant). Les points d'entrée dont le reste du produit a besoin passent par des **méthodes étroites** de `BackendApp` qui existent déjà ou que tu ajoutes (par exemple `invoke(method, params, options)` qui délègue au dispatcher) ; `replay` reste atteignable **seulement** par le port de capture que `BackendApp` fournit au module `sync` (ligne `replay: (op) => this.dispatcher.replay(op)`).
2. Les essais qui lisent `app.dispatcher` aujourd'hui (liste de départ : `tests/integration/connectors-portees.test.ts`, `sync-portees-coordination.test.ts`, `capture-precablage.test.ts`, `extensions.test.ts`, `recordings.test.ts`, `imports-replication-durcissement.test.ts`, `sync-portees-declarees.test.ts`, `tests/unit/sync-capacites-declarations.test.ts`, plus `git grep -n "\.dispatcher\b" tests src`) passent par **un seul assistant d'essai** `tests/helpers/backend-internals.ts` (`dispatcherOf(app)`), qui est le seul endroit du dépôt à contourner la confidentialité, avec un commentaire qui dit pourquoi. Aucun fichier de `src/` n'en dépend.
3. **Garde d'étanchéité** : un essai qui parcourt `src/**` et échoue si un fichier autre que `backend-app.ts` accède à `.dispatcher` d'une `BackendApp` (le motif existe déjà dans `tests/unit/capture-declarations.test.ts:177` pour les modules ; étends-le à tout `src/`, hors `backend-app.ts`, en gardant les exceptions justifiées une à une).
4. **Écris dans le guide technique et dans la fiche ce que la mesure garantit et ne garantit pas** : confidentialité vérifiée à la compilation et par essai (et à l'exécution si `#dispatcher`), **pas** une barrière contre un code malveillant déjà exécuté dans le processus principal (il possède de toute façon l'application).

## Fichiers attribués (seuls modifiables)

- `src/backend/app/backend-app.ts` (uniquement l'accès au dispatcher et, au besoin, une méthode `invoke` étroite ; passage accordé le 2026-10-26 par ORCH, P-6)
- `tests/helpers/backend-internals.ts` (nouveau), `tests/unit/backend-dispatcher-prive.test.ts` (nouveau : garde d'étanchéité)
- `tests/integration/connectors-portees.test.ts`, `tests/integration/sync-portees-coordination.test.ts`, `tests/integration/capture-precablage.test.ts`, `tests/integration/extensions.test.ts`, `tests/integration/imports-replication-durcissement.test.ts`, `tests/integration/sync-portees-declarees.test.ts`, `tests/unit/sync-capacites-declarations.test.ts`, `tests/unit/capture-declarations.test.ts` (uniquement les lignes qui accèdent à `app.dispatcher`)
- `docs/chantiers/SEC-D1-dispatcher-prive.md`
- Le test d'intégration des enregistrements (zone M) accède au dispatcher par une conversion de type : **ne le modifie pas** ; si la confidentialité choisie le casse, écris la demande dans « Demandes au coordinateur » et continue.
- Si un autre fichier du code source que `backend-app.ts` appelle le dispatcher, ne le modifie pas : écris la demande dans « Demandes au coordinateur » et continue.

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B). Parallèle à E2E-ELEC et SCR-E6 (fichiers disjoints). Preuve exigée : `npx tsc` (node et web) propre, `npm run lint:boundaries`, `npx vitest run tests/unit tests/integration/sync tests/integration/capture tests/integration/imports tests/integration/acces tests/integration/connectors-portees tests/integration/extensions tests/integration/recordings` verts (le comportement ne change pas), l'essai d'étanchéité rouge d'abord (en rendant un accès illicite temporaire) puis vert ; pas de suite complète.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » et continue sans.
- Aucune règle de sécurité n'est affaiblie. Aucun code Exempleville/DSI dans le noyau. Messages en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
