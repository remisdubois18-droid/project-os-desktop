# SCR-A3 — Section de compte rendu « liste des objets d'un type »

- **Branche** : `claude/scr-a3-section-par-type` (depuis `claude/orchestration-base`)
- **UC** : UC-32 (compte rendu par type de réunion)
- **État** : actif — lancé le 2026-10-25 par ORCH (`session_0135WLGnCEnWVgubsVypGtC6`)
- **Source** : `docs/revue/ESSAI_SEANCE_CR_2026-10-25.md` point 3 et A3 ; `docs/chantiers/TABLEAU_DE_BORD.md`.
- **Estimation** [H] : 80-120 lignes, 1,5-3 h d'agent.

## Mission

Le compte rendu a huit natures de section (`src/core/contracts/api/meetings.ts:34`) et la configuration d'une section est `{key, kind, title}` (`src/core/meetings/config.ts:30-34`). Ajouter une nature `items` avec options `{typeKey, states?, linkKind?}` : la section liste, dans le brouillon généré, les objets du projet de ce type **reliés à la réunion** (ref, titre, état, faits clés via `keyFactsParts`, `src/core/meetings/minutes.ts:38-47`). Ainsi « réserves ouvertes » ou « remarques » devient de la configuration d'un type de réunion, sans code propre à une méthode.

Décision du propriétaire : le lien réunion ↔ objets est la **table des liens** (`links`, genre par défaut `meetings.agenda_item`, `AGENDA_LINK_KIND` dans `src/backend/modules/meetings/service.ts:53`). Charge les objets par les opérations publiques existantes (`links.list`, `items.get`/liste) du module, avec les droits du compte ; ne recopie pas de logique de SCR-A1 (condition de transition).

À faire :
1. Contrat + configuration (`config.ts`, `contracts/api/meetings.ts`) : nature `items` validée, anciennes configurations inchangées et toujours lisibles ; format versionné si nécessaire.
2. Rendu pur dans `minutes.ts` (déterministe, sans IA) ; chargement des objets dans la génération du brouillon (`generateMinutes`, `service.ts` ~1180-1233 : **seulement cette fonction**).
3. Studio : saisie des options de la section dans l'éditeur du type de réunion (`ModulesEditor.tsx`).
4. Essais unitaires du rendu et essai d'intégration : un type de réunion avec une section `items` produit un brouillon qui liste les objets liés, et omet les autres.

Hors périmètre : empreinte de la source et refus de publication (SCR-A4, **ne touche pas** `publishMinutes` ni la migration), export en fichier, génération à la clôture, pack de méthode.

## Fichiers attribués (seuls modifiables)

- `src/core/meetings/config.ts`
- `src/core/meetings/minutes.ts`
- `src/core/meetings/examples.ts`
- `src/core/contracts/api/meetings.ts`
- `src/backend/modules/meetings/service.ts` (fonction de génération du brouillon seulement)
- `src/renderer/features/studio/ModulesEditor.tsx`
- `src/renderer/features/meetings/MinutesPanel.tsx` (seulement si l'affichage l'exige)
- `tests/unit/minutes-items.test.ts`
- `tests/integration/scr-a3-minutes-items.test.ts`
- `docs/chantiers/SCR-A3-section-par-type.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A : aucune nature `items` sur les 127 branches ; `UC32.compte-rendu` de C, clos, cédé en passage à SCR-A3).

2026-10-25 — SCR-A3 : nature `items` (options `{typeKey, states?, linkKind?}`) dans le contrat, la configuration (validation : options obligatoires pour `items`, interdites ailleurs), le rendu pur (`minutes.ts`), `generateMinutes` (lecture via `links.list` + `items.list`) et le Studio (`ModulesEditor.tsx`). Essais : `tests/unit/minutes-items.test.ts`, `tests/integration/scr-a3-minutes-items.test.ts`. `tsc` node+web propres, `lint:boundaries` conforme, 13 fichiers d'essais ciblés verts (145 essais). Relecture adversariale faite.

## Demandes au coordinateur

(aucune) — Limites : le type et les états visés ne sont pas recoupés avec la méthode à la validation du bloc (`validateMethodBlock` n'a pas la méthode) ; un type inconnu donne une section vide. Aucun format versionné ajouté : une méthode utilisant `items` est refusée (bloc invalide → configuration par défaut) par une version antérieure de l'application. `examples.ts` inchangé (exemples génériques sans `items`).

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 000 tests) : `npx tsc --noEmit` (ou le typecheck du dépôt), le lint, les essais ciblés que tu ajoutes ou touches, et les essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucun code Exempleville/DSI dans le noyau ; réserve, remarque, acteur = pack de méthode, hors de ce chantier. Les méthodes prêtes à l'emploi (empreintes figées) ne changent pas.
- Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
