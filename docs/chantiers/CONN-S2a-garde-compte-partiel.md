# CONN-S2a — Garde « compte partiel » des connecteurs

- **Branche** : `claude/conn-s2a-garde-compte-partiel` (depuis `claude/scr-integration` (tête `f752b543` ou plus récente))
- **UC** : UC-39, UC-36
- **État** : lancé le 2026-10-26 par ORCH (vague 19)
- **Source** : `docs/revue/cadrages/REVUE_CONN-L1.md` (constat 2, session S2a) ; fiche CF (CF-G « aucune création par un connecteur dans un domaine que le compte ne voit pas en entier »)
- **Estimation** [H] : 3 à 5 $.

## Mission

Aujourd'hui l'import refuse de créer des éléments pour un compte qui ne voit qu'une partie du projet (`partialAccount`, `src/backend/modules/imports/service.ts:15,534,601-605,1207,1266` ; `imports/reads.ts:21`, `ReadDecider`) ; les connecteurs n'ont **aucune garde équivalente** (`git grep partialAccount` : seulement `imports/`). Ajoute la même garde à **tout point où un connecteur crée un élément** (source entrante, tableur local, WebDAV, agenda ICS entrant) en **réutilisant** `ReadDecider` d'`imports/reads.ts` sans le modifier : la ligne concernée est refusée avec un motif en français, **rien n'est créé**, les mises à jour d'éléments que le compte peut modifier restent permises. Un compte qui voit tout le projet est inchangé. **Première étape obligatoire** : établis par un essai si le cas « compte partiel » est atteignable en v1 (la grille des droits est mise de côté, RC-2/RC-16 ; mais l'historique filtré et la règle « pour modifier il faut voir » existent) ; s'il est inatteignable, prouve-le par un essai et arrête-toi sans code. Ne modifie ni `src/core/contracts/api/connectors.ts`, ni `sources/rest.ts`, ni `usable.ts`, ni `src/core/access/catalog.ts`, ni `recovery-fields.ts`.

**Zone CF — passage accordé par ORCH (moment B de la procédure, ligne de registre inscrite, dérogation écrite dans la fiche CF)** : CF est en arrêt général (RC-3) et n'a aucun commit non intégré sur ces fichiers ; on ne réveille pas la session CF.

**Preuve exigée** : essai d'intégration avec un compte partiel (création refusée avec motif, mise à jour permise, compte complet inchangé) ; `tests/integration/connectors.test.ts` et `connectors-calendar-import.test.ts` verts **sans modification** ; `typecheck`, `lint:boundaries`. Pas de suite complète.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/connectors/service.ts` (uniquement le point de création d'éléments par un connecteur ; passage accordé le 2026-10-26 par ORCH, P-6 ; CF en arrêt général, aucun commit non intégré sur ce fichier)
- `src/backend/modules/connectors/files.ts` (uniquement si un second point de création y existe ; passage accordé le 2026-10-26 par ORCH, P-6 ; même réserve)
- `tests/integration/connectors-compte-partiel.test.ts` (uniquement ce fichier nouveau)
- `docs/chantiers/CONN-S2a-garde-compte-partiel.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A). Dérogation à CF-G écrite dans `docs/conception/propositions-2026-10-17/connecteurs-familles.md` (note datée) ; la garde étroite ci-dessus remplace la partie « compte partiel » de CF-G pour le premier lot ; CF-Tb reste une limite écrite (coffre illisible : recréer la connexion à la main). Parallèle à E4, E5a, E5b (autres zones).
2026-10-26 — Étape 1 : essai de sonde ; le cas est atteignable (compte `items.get` à règle + `items.create`/`update`/`transition` : l'analyse propose « create »). Pas d'arrêt.
2026-10-26 — Étape 2 : `tests/integration/connectors-compte-partiel.test.ts` (3 essais) ; rouge constaté (création proposée à un compte partiel).
2026-10-26 — Étape 3 : garde dans `service.ts` (`analyseFull`, `partialFor`, `PARTIAL_CREATE_REFUSED`) : tous les chemins (tableur, WebDAV, ICS entrant, source) passent par `writeSheetRow`/`analyseFull`. Vert ; `connectors.test.ts`, `connectors-calendar-import.test.ts`, `connectors-lecteur-partiel.test.ts` verts sans modification ; typecheck et lint:boundaries conformes. `files.ts` non modifié (aucun second point de création).

## Demandes au coordinateur

- `ReadDecider` (`imports/reads.ts`) n'est pas importable depuis `connectors/` (`lint:boundaries` : un module n'importe pas un autre). Le critère `allOfType` est donc refait en 8 lignes dans `service.ts` (`partialFor`, décision `items.get` à blanc au nom du compte qui écrit). Si une copie `connectors/reads.ts` (comme `portfolio/`, `extensions/`) ou un emplacement commun est préféré, à décider (fichier hors attribution).

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes pour prouver la stabilité).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module (incident de P4C avec `tests/unit/migrations-frozen.test.ts`).
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle sauf si la mission le dit.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
