# SCR-A2b — Crochet « après transition » et génération du brouillon à la clôture

- **Branche** : `claude/scr-a2b-crochet` (depuis `claude/scr-integration`)
- **UC** : UC-30, UC-32
- **État** : CODE ET ESSAIS FAITS (2026-10-25), poussé, en attente d'intégration par ORCH. Lancé le 2026-10-25 par ORCH
- **Source** : demande 1 de `docs/chantiers/SCR-A2-cloture.md` ; décision du propriétaire D3 (le compte rendu se génère tout seul à la clôture, en brouillon, l'humain valide ensuite).
- **Estimation** [H] : 60-120 lignes, 2-3 h. Sujet sensible (noyau + réplication) : vérifie avant de coder.

## Mission

La transition « tenue » est `items.transition` (noyau). Le module réunions n'a aucun point d'accroche après elle ; l'écran génère le brouillon à l'ouverture de l'onglet (palliatif de SCR-A2). Ajouter un crochet générique `afterItemTransition` (ou équivalent déjà conforme à l'architecture : lis d'abord `src/backend/modules/types.ts`, le dispatcher et la capture/réplication) que le module `meetings` utilise pour appeler la génération existante du brouillon (`generateMinutes`) quand une réunion passe à « tenue » et qu'il n'existe ni brouillon ni version publiée.

Exigences (non négociables) :
1. La génération est une écriture **normale** : captée et répliquée comme les autres, **sans doublon entre postes** (clôture rejouée par la synchronisation = pas de seconde génération ; lis comment `items.transition` est rejouée avant de choisir). N'utilise pas `filterApiResult`.
2. Un échec de génération **n'annule pas** la clôture ; il est visible (message) et relançable par le bouton existant.
3. Retire le palliatif de `MinutesPanel.tsx` (génération à l'ouverture) seulement quand le crochet est prouvé ; sinon laisse-le.
4. Essais : clôture → brouillon présent sans ouvrir l'écran ; clôture rejouée → toujours un seul brouillon ; échec simulé de génération → clôture réussie ; réunion déjà avec version publiée → pas de brouillon automatique.
5. Si le crochet exige de modifier un contrat partagé au-delà des fichiers attribués : arrête, écris la demande, ne contourne pas.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/core/items.ts` (uniquement l'appel au crochet après transition)
- `src/backend/modules/types.ts` (uniquement le type du crochet)
- `src/backend/modules/meetings/index.ts`
- `src/backend/modules/meetings/service.ts` (uniquement l'appel de génération à la clôture)
- `src/renderer/features/meetings/MinutesPanel.tsx`
- `src/backend/workspace/session.ts` (uniquement le champ `itemTransitionHooks` et l'option du constructeur)
- `src/backend/workspace/manager.ts` (uniquement la ligne de `startSession`)
- `tests/integration/scr-a2b-hook.test.ts`
- `docs/chantiers/SCR-A2b-crochet.md`

## Journal

2026-10-25 — Fiche lancée par ORCH (moment A ; A5 intégrée et vérifiée : typecheck, lint:boundaries, 61 essais ciblés). `items.ts` : passage accordé (DATA, K, R en arrêt, aucun commit non intégré).

2026-10-25 — A2b : lecture de `items.transition`, du dispatcher (`execute` : gardes puis gestionnaire puis filtres, ces deux phases hors opération), de la capture (`session.tx`, `newEntityId`, rejeu) et de `generateMinutes`. Conclusion : le crochet doit s'exécuter dans la transaction de `items.transition` ; il exige `session.ts` et `manager.ts` (hors périmètre). Arrêt, aucun code écrit.

2026-10-25 — Reprise : crochet codé. `types.ts` (`ItemTransitionHooks`, `BackendModule.afterItemTransition`), `session.ts` (champ + option), `manager.ts` (une ligne), `items.ts` (appel après `record`, dans le `tx`), `meetings/index.ts` + `service.ts` (`generateMinutesOnClosure` : sous-`tx` par `generateMinutes`, échec → événement `meetings.minutes_generation_failed`). Essais `tests/integration/scr-a2b-hook.test.ts` : 5 verts (clôture → brouillon ; échec simulé → clôture réussie ; version publiée → rien ; autre transition/objet → rien ; rejeu entre deux postes et le point → un brouillon partout). Palliatif de `MinutesPanel.tsx` retiré après ces essais. Limite : si la génération échoue sur un poste seulement au rejeu, les brouillons divergent (jamais deux brouillons) ; le bouton « Générer » corrige.

## Demandes au coordinateur

1. **Transmettre le crochet du module à la session (bloquant).** Le noyau (`core/items.ts`) n'a aucun accès aux modules : les points d'accroche existants (`validateMethodBlock`, `hasProjectData`, `viewColumnValues`) sont rassemblés par `src/backend/workspace/manager.ts` (`startSession`, l. 111-113) et passés au constructeur de `WorkspaceSession` (`src/backend/workspace/session.ts`, l. 91-120). Le crochet doit suivre le même chemin. Fichiers à ajouter au périmètre : `src/backend/workspace/session.ts` (champ `itemTransitionHooks` + option du constructeur, ~4 lignes) et `src/backend/workspace/manager.ts` (une ligne de plus dans `startSession`, ~1 ligne). Alternative écartée : un registre global dans `items.ts` (état partagé entre sessions, contournement de l'architecture).
2. **Conception prévue, une fois le périmètre élargi** (≈ 60-80 lignes) :
   - `types.ts` : `BackendModule.afterItemTransition?(session, e: { item, from, to })`, appelé dans la transaction de `items.transition`, après `record`, donc **captée avec la transition** (une seule opération, pas de `filterApiResult`).
   - `meetings` : si la réunion passe à une catégorie « done », qu'il n'existe ni brouillon ni version publiée, appeler `generateMinutes` dans un sous-`tx` (point de sauvegarde) ; en cas d'échec, seul ce sous-`tx` est annulé, la clôture reste valide, un événement `minutes_generation_failed` (message en français) est inscrit, et le bouton « Générer » existant relance.
   - Pas de doublon : `meeting_minutes_drafts` a pour clé `meeting_id` ; la génération est sautée si un brouillon ou une version existe, donc un rejeu (autre poste, ou clôture rejouée) ne crée rien de plus. `generateMinutes` n'appelle pas `newEntityId`, donc aucune divergence d'identifiants au rejeu.
   - Risque à prouver par essai : à la clôture rejouée sur un autre poste, la génération y est refaite localement (contenu issu de l'état local) ; un échec d'un seul côté créerait un écart de brouillon, jamais deux brouillons.
   - `MinutesPanel.tsx` : palliatif retiré seulement après les 4 essais exigés (clôture → brouillon sans ouvrir l'écran ; clôture rejouée → un seul brouillon ; échec simulé → clôture réussie ; version publiée → pas de brouillon).

2026-10-25 — ORCH : demande 1 accordée (session.ts et manager.ts, ajouts minimes ci-dessus) ; conception de la demande 2 approuvée, y compris l'essai de rejeu sur un autre poste.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 000 tests) : `npx tsc --noEmit` (ou le typecheck du dépôt), le lint, les essais ciblés que tu ajoutes ou touches, et les essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucun code Exempleville/DSI dans le noyau ; réserve, remarque, acteur = pack de méthode, hors de ce chantier. Les méthodes prêtes à l'emploi (empreintes figées) ne changent pas.
- Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
