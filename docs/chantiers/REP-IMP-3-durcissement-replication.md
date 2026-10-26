# REP-IMP-3 — Réplication des imports : durcissement après la revue adversariale d'ORCH

- **Branche** : `claude/rep-imp-replication-imports-3` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-06, UC-42
- **État** : lancé le 2026-10-26 par ORCH (vague 24)
- **Source** : revue adversariale du merge REP-IMP-2 (`0526e998`) menée par ORCH le 2026-10-26 (quatre revues indépendantes, 27 constats bruts dont 12 défauts distincts ci-dessous, chaque constat cité par un ou plusieurs relecteurs avec scénario) ; `docs/chantiers/REP-IMP-replication-imports.md` (étape 0, résultat de la reprise REP-IMP-2) ; décision D-44
- **Estimation** [H] : 10 à 16 $ ; arrêt à 20 $.

## Mission

REP-IMP-2 a livré la réplication des imports (`imports.execute` journalisée sous `imports.apply`, rejouée sur les autres postes) mais la revue a trouvé des défauts réels. Pour **chaque** défaut ci-dessous : écris d'abord un essai qui le **reproduit** (rouge) ; si tu ne parviens pas à le reproduire, **ne corrige pas**, consigne la tentative et la raison dans le journal (« non reproduit : … ») ; sinon corrige au plus juste et passe l'essai au vert. Ordre de priorité : P1 (A, B, C, F, G), P2 (D, E, H, I), P3 (J, K, L). Aucune migration, aucun changement du format de `sync_ops`, aucun changement de `dispatcher.ts` ni du mécanisme `journalUnder` sauf demande écrite au coordinateur.

**P1 — perte ou divergence de données**
- **A. Droits** (`src/core/access/catalog.ts` ~l.374-377, `service.ts` `declareReplication`) : `imports.execute` est accordée par capacité, mais le rejeu exige la capacité distincte `imports.apply` ; un rôle qui liste `imports.execute` par capacité importe en local et se fait refuser au point (divergence permanente, message incompréhensible). Corrige pour que **le droit exigé au rejeu soit exactement celui d'`imports.execute`** (par exemple en faisant valoir à `imports.apply` la capacité d'`imports.execute` dans le catalogue ou la garde), et ne journalise pas sous `imports.apply` ce que l'auteur ne pourrait pas faire rejouer. Essai : rôle par capacité `imports.preview` + `imports.execute` sans `imports.apply`, montage point + A + B, l'import voyage.
- **B. Révision stricte** (`service.ts` ~l.818-820, 989, 1025-1029) : une seule ligne « mettre à jour » dont l'élément a changé ailleurs fait échouer **tout** le lot au point et sur chaque poste, sans conflit enregistré ; `imports.revert` est alors refusé chez l'importateur. **Règle voulue** (cohérente avec les conflits C4 des autres modifications, à adopter après lecture de `src/backend/modules/sync/` et `src/core/sync/`) : un lot rejoué n'échoue jamais en entier à cause d'une ligne ; la ligne dont l'élément a changé est traitée **par le mécanisme de conflits existant** si l'API de `sync` le permet depuis un rejeu sans changer le contrat, sinon **ignorée et comptée dans le compte rendu du lot** (« N lignes non appliquées : élément modifié depuis l'aperçu »), jamais silencieusement ; les autres lignes s'appliquent. Dis dans le journal quel mécanisme tu as retenu et pourquoi. Essai : modification concurrente sur B avant la réception, lot reçu, les autres lignes présentes, la ligne signalée.
- **C. Deux lignes « mettre à jour » du même élément** (`service.ts` ~l.989) : l'aperçu les accepte, l'exécution est refusée en `CONFLICT` sur le poste importateur (la révision figée à l'aperçu ne suit pas l'avancement dans le lot). Compare avec `git show 9ac724c0:src/backend/modules/imports/service.ts` : si l'import d'avant REP-IMP-2 l'acceptait, **rétablis ce comportement** ; sinon refuse-le **à l'aperçu** avec un message clair.
- **F. Doublons de clé externe** (`service.ts` ~l.801) : deux postes qui importent le même export avant de se synchroniser produisent des doublons de `externalKey` (le rejeu applique aveuglément les décisions « créer »). Au rejeu, une ligne « créer » dont `(externalSource, externalKey)` existe déjà dans le projet est **ignorée et comptée** (même compte rendu que B), jamais dupliquée.
- **G. Annulation rejouée tout-ou-rien** (`service.ts` ~l.1261) : un élément modifié sur B empêche l'annulation de tous les éléments du lot sur B, sans conflit. Au rejeu de `imports.revert`, annule ce qui peut l'être, **ignore et compte** le reste (même compte rendu), jamais d'échec du lot entier.

**P2 — contrat, taille, confidentialité**
- **D. Borne de 4 Mio** (`service.ts` ~l.941-957) : mesurée sur les seuls paramètres, un lot juste en dessous est accepté puis **jamais envoyé** (opération complète trop grande) sans alerte ; et la borne s'applique dès l'équipe activée **même sans point ni inscription** (rien ne serait journalisé). Mesure l'opération **telle que le journal l'écrira**, avec **la même condition** que le journal (pas de borne quand rien n'est journalisé), vérifie la limite d'envoi réelle (`maxOpsBodyBytes`, 200 opérations par envoi) et garde le refus explicite avant toute écriture.
- **E. Bornes du schéma `imports.apply`** (`src/core/contracts/api/imports.ts` ~l.135) : une clé externe de plus de 500 caractères ou un libellé de provenance de plus de 2000 passent l'aperçu mais sont refusés en équipe avec « Paramètres invalides pour la méthode de journalisation ». Aligne l'aperçu et le schéma (valide ou tronque explicitement **à l'aperçu**, avec message), de sorte qu'un plan accepté à l'aperçu soit toujours journalisable.
- **H. Confiance du rejeu** : au rejeu, (1) la garde « compte partiel » (SEC-1/SEC-3, pas de création par import) doit s'appliquer comme à l'exécution ; (2) l'identifiant d'élément du plan doit être rattaché au projet cible et **contrôlé en lecture avant** le contrôle de révision (aucune fuite de ref, de révision ou d'existence d'éléments cachés) ; (3) vérifie si les conditions 2 et 3 de la règle 5 de `docs/CONTRACTS.md` (décisions confirmées distinctement, auteur de la confirmation) sont ré-imposées ou si le plan est cru tel quel ; si le plan est cru tel quel, dis-le au guide et à `CONTRACTS.md` avec la raison (rejeu sous les droits de l'auteur) plutôt que d'inventer une règle.
- **I. Fichier source d'un lot antérieur à l'inscription** (`src/backend/modules/imports/index.ts` ~l.60) : vérifie si le fichier source d'un lot importé avant l'inscription du poste (colonnes exclues comprises) voyage au point puis aux autres postes, contrairement à la décision 4 et au guide. Si c'est reproduit, **il ne doit pas voyager** (aucune colonne exclue ne quitte le poste).
- **J. Minimisation du plan journalisé** (`service.ts` ~l.975, 1105) : le plan contient toutes les lignes (non importées comprises), le nom du fichier, son sha256, la valeur brute d'une cellule en erreur et les correspondances de valeurs d'une colonne **exclue**. Ne journalise que ce qui est nécessaire au rejeu et au compte rendu ; le guide dit exactement ce qui est partagé.

**P3 — cohérence**
- **K. Heures d'écriture** (`src/backend/workspace/session.ts` ~l.138) : les éléments de l'importateur différeraient systématiquement de ceux du point et de B (horodatages), donc fausse divergence de concordance. Vérifie ; si reproduit, fais porter l'heure par le plan.
- **L. Annulation d'un lot antérieur à la version** (`index.ts` ~l.52) : en équipe, elle crée une opération `imports.revert` que le point refuse (`NOT_FOUND`). Rends-la locale ou claire ; documents-le.
- Mises à jour de `docs/CONTRACTS.md` (statut périmé), du guide `10-import.md`, et un essai pour chacun des chemins nouveaux les plus risqués (rejeu d'une ligne signalée, doublon, annulation partielle).

**Hors mission** : `dispatcher.ts`, `call-context.ts`, `capture.ts`, `journal.ts` (mécanisme déjà fusionné et jugé conforme : refus de l'appel direct, même module, capturable, une fois, avant écriture ; ne le réécris pas), rendre `BackendApp.dispatcher` privé (demande au coordinateur : il est public et contourne la garde `REPLAY_ONLY` — décris l'impact, ne le change pas), réplication des fichiers sources (C5), profils d'import.

**Première étape** : lis `docs/chantiers/REP-IMP-replication-imports.md` en entier, les tests `tests/unit/dispatcher-journaliser-sous.test.ts` et `tests/integration/imports-replication-deux-postes.test.ts` (montage), puis `service.ts` (`applyBatch`, `apply`, `applyWrite`, `declareReplication`, `revert`). Un seul propriétaire de `service.ts` : toi.

**Preuve exigée** : pour chaque défaut A à L, une ligne du journal : « reproduit (essai rouge `<nom>`) puis corrigé » ou « non reproduit : <tentative> » ; essais à deux postes pour A, B, F, G ; essais d'import, de capture, de sync, d'accès voisins verts : `npx vitest run tests/unit/imports tests/integration/imports tests/integration/sync tests/integration/capture tests/integration/acces tests/unit/dispatcher-journaliser-sous tests/unit/migrations-frozen tests/unit/capture-declarations tests/unit/recovery-fields-inventory` ; `typecheck`, `lint:boundaries`. Pas de suite complète.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/imports/service.ts`, `src/backend/modules/imports/index.ts` (uniquement les correctifs des défauts A à L ci-dessus ; zone H/DATA clos, passage accordé le 2026-10-26 par ORCH, P-6)
- `src/core/contracts/api/imports.ts` (uniquement les bornes de `imports.apply` et, si E l'exige, de l'aperçu ; sans retirer ni renommer de champ), `src/core/imports/plan.ts` (uniquement les bornes de la clé externe et du libellé, si E l'exige)
- `src/core/access/catalog.ts` (uniquement les lignes d'`imports.apply` et d'`imports.execute`), `tests/unit/access.test.ts` et `tests/integration/acces-canaux-reunion.test.ts` (uniquement ces lignes)
- `src/backend/workspace/session.ts` (uniquement l'heure d'écriture d'une opération rejouée, si K est reproduit), `src/backend/modules/sync/recovery-fields.ts` (uniquement les lignes de l'import)
- Essais : `tests/integration/imports-replication-deux-postes.test.ts` (ajouts), `tests/integration/imports-replication-durcissement.test.ts` (nouveau), `tests/unit/imports-apply-*.test.ts` (nouveaux), `tests/integration/imports-cle-externe-deux-postes.test.ts` (si une attente change)
- `docs/guide/10-import.md`, `docs/CONTRACTS.md` (une ligne du journal), `docs/chantiers/REP-IMP-replication-imports.md` (uniquement une ligne du journal), `docs/chantiers/REP-IMP-3-durcissement-replication.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B) d'après la revue adversariale (workflow de quatre relecteurs ; la vérification contradictoire des constats se poursuit côté ORCH : tout ce qui s'avère non reproductible est à consigner « non reproduit »). Parallèle à V7a, V7b1, V7b2 (vérifications sans correctif, fichiers disjoints).

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » et continue sans.
- Aucune règle de sécurité n'est affaiblie. Aucun code Exempleville/DSI dans le noyau. Messages en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
