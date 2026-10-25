# SCR-F2 — Refus de clôture : message affiché une seule fois

- **Branche** : `claude/scr-f2-message-cloture` (depuis `claude/scr-integration`)
- **UC** : UC-30, UC-32
- **État** : actif — lancé le 2026-10-25 par ORCH (vague 6, en parallèle)
- **Source** : `docs/revue/E2E_SEANCE_2026-10-25.md`
- **Estimation** [H] : 10-30 lignes, 0,5 h.

## Mission

Défaut E3-1 de `docs/revue/E2E_SEANCE_2026-10-25.md` : le refus de clôture affiche deux fois la même phrase (titre de la bannière puis puce identique). Cause probable : `src/backend/modules/meetings/service.ts:1257` lève l'erreur avec `reasons: [reason]` identique au `message`, et `ErrorBanner` (`src/renderer/components/ui.tsx:49-60`) affiche le message en titre et chaque raison en puce. Corrige à la source : `reasons` ne doit contenir que des raisons distinctes du message (ou être vide) ; **ne modifie pas `ui.tsx`** (fichier commun). Le message nominatif des participants (« La présence de ces N participants n'est pas qualifiée : … ») doit rester intact. Essai : l'erreur de clôture n'a pas de raison identique au message ; essais de clôture existants (`scr-a2-cloture`, `scr-a2b-hook`, `acces-canaux-reunion`, `meetings*.test.ts`) toujours verts.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/meetings/service.ts`
- `tests/integration/scr-f2-message.test.ts`
- `docs/chantiers/SCR-F2-message-cloture.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A).
2026-10-25 — Correction : `assertClosureAllowed` lève `TRANSITION_BLOCKED` avec `reasons: []` (le message nominatif reste intact) ; essai `scr-f2-message.test.ts` (échoue sans la correction, passe avec). Vérifié : tsc sans erreur, `lint:boundaries` conforme, 46 essais ciblés verts (scr-f2, scr-a2-cloture, scr-a2b-hook, acces-canaux-reunion, meetings-closure). ESLint non exécutable (pas de config v9 dans le dépôt).

## Demandes au coordinateur

(aucune)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 000 tests) : `npx tsc --noEmit` (ou le typecheck du dépôt), le lint, les essais ciblés que tu ajoutes ou touches, et les essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucun code Exempleville/DSI dans le noyau ; réserve, remarque, acteur = pack de méthode, hors de ce chantier. Les méthodes prêtes à l'emploi (empreintes figées) ne changent pas.
- Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
