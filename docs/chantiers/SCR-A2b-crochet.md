# SCR-A2b — Crochet « après transition » et génération du brouillon à la clôture

- **Branche** : `claude/scr-a2b-crochet` (depuis `claude/scr-integration`)
- **UC** : UC-30, UC-32
- **État** : actif — lancé le 2026-10-25 par ORCH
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

## Demandes au coordinateur

(aucune)

2026-10-25 — ORCH : demande 1 accordée (session.ts et manager.ts, ajouts minimes ci-dessus) ; conception de la demande 2 approuvée, y compris l'essai de rejeu sur un autre poste.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 000 tests) : `npx tsc --noEmit` (ou le typecheck du dépôt), le lint, les essais ciblés que tu ajoutes ou touches, et les essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucun code Exempleville/DSI dans le noyau ; réserve, remarque, acteur = pack de méthode, hors de ce chantier. Les méthodes prêtes à l'emploi (empreintes figées) ne changent pas.
- Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
