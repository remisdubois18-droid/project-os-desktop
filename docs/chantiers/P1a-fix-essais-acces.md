# P1a-fix — Essais d’accès en échec après P1a + P3a : retard de test ou régression ?

- **Branche** : `claude/p1a-fix-essais-acces` (depuis `claude/scr-integration`)
- **UC** : UC-36, UC-08
- **État** : terminé le 2026-10-25 (6/6 qualifiés, aucune régression produit) — lancé par ORCH (vague 13)
- **Source** : Vérification ORCH de l'assemblage après fusion de P1a, P3a, P8a (6 échecs)
- **Estimation** [H] : 1-3 h d'agent.

## Mission

Six essais échouent sur l'assemblage `claude/scr-integration` (tête après fusion de P1a, P3a, P8a). Pour CHACUN, détermine avec preuve (fichier:ligne, comparaison avec le comportement avant P1a : `git stash`/worktree sur `claude/scr-integration~` ou lecture du diff `git diff 933ad7fc..HEAD`) s'il s'agit d'un **test en retard** sur un changement voulu ou d'une **régression de sécurité/comportement du produit**, puis corrige en conséquence : (1) `tests/unit/access.test.ts` « liste des méthodes toujours permises » : 66 > plafond 65 (P3a ajoute `shell.notifyDesktop`, toujours permise, poste sans donnée d'espace : relever le plafond à la valeur juste et vérifier que P1a n'ajoute aucune méthode « toujours permise » en plus) ; (2) `tests/integration/access.test.ts` « parcours complet » : la liste des rôles contient maintenant les 3 rôles système `systeme-lecture`, `systeme-modification`, `systeme-proprietaire` (changement voulu de P1a : adapter l'attente) ; (3) « refus par défaut : un compte sans attribution… » ; (4) « anti-blocage, rôle attribué non supprimable… » (message « Changement refusé : le projet «… » au lieu d'une erreur VALIDATION attendue) ; (5) « appels imbriqués d'un module… » ; (6) `tests/integration/acces-copies.test.ts` « sans port stationCopies : refus partout, copies ignorées » : un refus FORBIDDEN attendu n'a plus lieu. Les cas (3), (4), (5), (6) sont PRIORITAIRES : un refus qui disparaît peut être une fuite introduite par `anyAccount`/le rôle Propriétaire (P1a). Si c'est une régression produit, corrige le produit dans les fichiers de P1a (liste ci-dessous) avec un essai qui échoue avant/passe après, sans affaiblir la règle de sécurité ; si c'est un retard de test, adapte le test sans affaiblir l'assertion de sécurité. Rends le tableau : essai, verdict (retard / régression), preuve, correctif. Lance ensuite `tests/integration/acces*`, `access*`, `partage-projet*`, `tests/unit/access*` et le e2e `partage-projet` (build d'abord).



## Fichiers attribués (seuls modifiables)

- `tests/integration/access.test.ts` (uniquement la mise à jour des attentes après le partage de projet ; passage accordé le 2026-10-25 par ORCH, P-6 ; chantier d'origine à l'arrêt, sans commit non intégré sur ce fichier)
- `tests/integration/acces-copies.test.ts`
- `tests/unit/access.test.ts` (uniquement la mise à jour des attentes après le partage de projet ; passage accordé le 2026-10-25 par ORCH, P-6 ; chantier d'origine à l'arrêt, sans commit non intégré sur ce fichier)
- `src/core/access/decision.ts` (uniquement correctif de régression éventuel du partage de projet (P1a), avec essai rouge puis vert ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/access/catalog.ts` (uniquement correctif de régression éventuel du partage de projet (P1a), avec essai rouge puis vert ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/access/sharing.ts` (uniquement correctif de régression éventuel du partage de projet (P1a), avec essai rouge puis vert ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/access/service.ts` (uniquement correctif de régression éventuel du partage de projet (P1a), avec essai rouge puis vert ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/access/sharing.ts` (uniquement correctif de régression éventuel du partage de projet (P1a), avec essai rouge puis vert ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/access/index.ts` (uniquement correctif de régression éventuel du partage de projet (P1a), avec essai rouge puis vert ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/core/projects.ts` (uniquement correctif de régression éventuel du partage de projet (P1a), avec essai rouge puis vert ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/chantiers/P1a-fix-essais-acces.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A ; mission corrigée par la contre-revue indépendante lorsqu'elle existe). Passages accordés (P-6) sur les fichiers de chantiers à l'arrêt ; P1a, P3a, P8a sont intégrées dans `claude/scr-integration` ; COM-1a est en cours et partage `catalog.ts`, `CONTRACTS.md`, `migrations-frozen.test.ts` : modifications en ajout seulement, la coordination résout les conflits d'ajout.

2026-10-25 — Session P1a-fix. Méthode : worktree `933ad7fc` (avant P1a) : les 3 fichiers d'essais (40 essais) y passent tous ; sur la tête, 6 échouent. Lecture du diff `933ad7fc..HEAD` sur `decision.ts`, `catalog.ts`, `projects.ts`. Cause unique des refus disparus : l'indicateur `anyAccount` (`src/core/access/catalog.ts` : `projects.list`, `projects.create`, `methods.list`, `methods.get`) et sa branche `src/core/access/decision.ts:239-246`, limitée à une cible d'espace (`target.projectId === null`) et à un compte actif choisi (les cas « aucun compte » et « compte désactivé » sortent avant). Voulu par RC-16 (cadrage JSON, contre-revue problème 3). Aucun changement de produit. Essais adaptés en gardant (et en ajoutant) les assertions de sécurité.

2026-10-25 — Vérifié : `tsc` (node + web) et `lint:boundaries` propres ; 40/40 sur `tests/unit/access.test.ts`, `tests/integration/access.test.ts`, `acces-copies.test.ts` ; 52 fichiers / 455 essais sur `tests/integration/acces*`, `access*`, `partage-projet*`, `tests/unit/access*`, `recovery-fields-inventory`, `partage-projet`, `sec2f*` : tout passe sauf les 2 essais de `sec2f-nom-projet-liste` (hors fichiers attribués, voir Demandes) ; e2e `partage-projet` après `node scripts/build.mjs` : 1/1.

## Tableau de qualification

| # | Essai | Verdict | Preuve | Correctif |
|---|---|---|---|---|
| 1 | `tests/unit/access.test.ts` « méthodes toujours permises » (66 > 65) | **Retard** | Diff catalogue `933ad7fc..HEAD` : une seule entrée `always(` ajoutée, `shell.notifyDesktop` (P3a, `catalog.ts:140`). Les 3 méthodes de partage sont `a(...)` (administration) et `anyAccount` n'est pas `always`. | Plafond 66 ; assertions ajoutées : `shell.notifyDesktop` présente, aucune méthode `access.*Share*/*Owner*` « toujours permise ». |
| 2 | `access.test.ts` « parcours complet » (liste des rôles) | **Retard** | Migration `access.0003` : `systeme-lecture`, `systeme-modification`, `systeme-proprietaire` (changement voulu P1a). | Attente : un seul rôle `administrateur` + exactement ces 3 identifiants, 4 rôles en tout. Deux autres attentes du même essai, masquées derrière la première : `projects.create` par Bob désormais permis (RC-16) → on vérifie qu'il en est propriétaire (`projectShares.ownerId`) et que Bêta reste fermé ; `items.delete` « partial » (accordé sur Gamma, jamais sur Alpha). |
| 3 | `access.test.ts` « refus par défaut… » | **Retard** (refus de la liste levé, par décision ; pas de fuite) | `decision.ts:239-246`. Sonde : un compte sans attribution reçoit `projects.list` = `[]`, `projects.get`, `items.list`, `history.list` restent FORBIDDEN, sans compte choisi tout reste refusé (aussi `projects.create`). | `projects.list` attendue vide ; refus de fiche, objets, historique conservés ; `myPermissions` : les seules capacités accordées sans attribution sont exactement `methods.get`, `methods.list`, `projects.create`, `projects.list`. |
| 4 | `access.test.ts` « anti-blocage… » | **Retard** | L'administrateur reçoit aussi `Propriétaire` des 2 projets existants (3 attributions). `assignments[0]` n'est plus forcément celle de l'administrateur. | Attribution de l'administrateur retrouvée par `roleId` ; 3 attributions attendues ; ajouté : retirer l'attribution du dernier Propriétaire est refusé (`service.ts:3576`, « n’aurait plus de propriétaire »), le refus d'anti-blocage administrateur est conservé. Le message « Changement refusé : le projet… » est la garde voulue, pas une régression. |
| 5 | `access.test.ts` « appels imbriqués… » | **Retard** | `methods.get` est `anyAccount` (cadrage JSON, mission P1a ; l'assistant de création en a besoin). | `methods.get` accordée, et les refus du compte courant sont prouvés sur `projects.get`, `history.list`, `methods.createDraft`. |
| 6 | `acces-copies.test.ts` « sans port `stationCopies` » | **Retard** (pas de fuite) | Même cause ; la liste reste filtrée par `filterResult` (`access/service.ts:1117`). Sans port, ni la copie reçue ni le projet réel n'apparaissent. | `projects.list` attendue `[]` (copie ignorée) ; `projects.get`/`items.get` toujours FORBIDDEN, repli du gestionnaire inchangé. |
| 7 (hors liste) | `sec2f-nom-projet-liste` (2 essais) | **Retard** | Sonde sur les 6 comptes du scénario « ne liste pas » : 5 restent masqués (Ole, Ned, Dee, Rob, Pia) ; seule Tia (lit les actions d'Alpha sans la capacité `projects.list`) est listée et voit le nom, et `projects.list` lui rend bien Alpha : la règle SEC-9 « nom montré ⟺ listé » tient. Quinn (fiche lue sans « Lister ») est listé de même. | Non modifié (fichier non attribué) : voir Demandes. |

## Demandes au coordinateur

- `tests/integration/sec2f-nom-projet-liste.test.ts` (fichier non attribué) : 2 essais à adapter par leur responsable. Essai « compte qui ne liste pas le projet » : sortir **Tia** de la liste des comptes masqués et la placer avec Ivy/Kim (listée, nom affiché, `projects.list` rend Alpha) ; essai « fiche lue sans Lister les projets » (Quinn) : attendre `listed: true`. Les cinq autres comptes masqués restent à `[false, false]` : ne pas affaiblir.
- `tests/e2e/access.spec.ts` et `tests/e2e/uc08-lecture-limitee.spec.ts` : non rejoués ici, déjà signalés par P1a (refus de « Créer un projet » / « Lister les projets » levé par RC-16).

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 000 tests) : `npx tsc --noEmit` (ou le typecheck du dépôt), le lint, les essais ciblés que tu ajoutes ou touches, et les essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucun code Exempleville/DSI dans le noyau ; réserve, remarque, acteur = pack de méthode, hors de ce chantier. Les méthodes prêtes à l'emploi (empreintes figées) ne changent pas.
- Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
