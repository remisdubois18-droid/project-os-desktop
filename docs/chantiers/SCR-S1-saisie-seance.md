# SCR-S1 — Saisie rapide en séance, affichage de champs au compte rendu, panneau console

- **Branche** : `claude/scr-s1-saisie` (depuis `claude/scr-integration`)
- **UC** : UC-30, UC-32, UC-33
- **État** : actif — lancé le 2026-10-25 par ORCH
- **Source** : `docs/revue/ESSAI_SAISIE_SEANCE_2026-10-25.md` (M1 option A, M2, console découpage 1) ; décisions du propriétaire du 2026-10-25.
- **Estimation** [H] : 270-400 lignes, 4-5 h. Découpe en commits successifs (M1, M2, console) pour pouvoir t'arrêter proprement.

## Décisions du propriétaire (2026-10-25)

1. Saisie : **bouton dans l'écran de séance** (option A) : « Saisir un objet… » par point ; formulaire du type choisi (réutilise `FieldInput`), `items.create`, puis `meetings.addAgendaPoint { itemId }` : l'objet devient son propre point de l'ordre du jour, relié par le lien existant `meetings.agenda_item`. Aucun contrat, aucune migration pour M1.
2. Acteur : **liste de valeurs** + option **`fields: string[]`** de la section `items` (SCR-A3) pour afficher des champs choisis, avec leur libellé, dans la ligne du brouillon (M2). Le rôle `assignee` existant garde son comportement.
3. Console : **panneau** dans l'étape « Tenue » de la même fenêtre (point courant, point suivant, minuteur, Précédent/Suivant, notes du point, accès à « Saisir un objet… » et « Proposer… ») ; point courant en état local, aucune donnée nouvelle. Second écran : hors périmètre.
4. Diapositives : seulement **ouvrir le `.pptx` joint** (existe déjà) ; rien à construire.

Hors périmètre : catégories de remarques par acteur (contenu de pack DSI, à valider par le propriétaire), lien au point (option B), élargir `proposableType`.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/meetings/SessionPanel.tsx`
- `src/renderer/features/meetings/MeetingView.tsx`
- `src/renderer/features/meetings/SessionConsole.tsx`
- `src/renderer/features/meetings/QuickObjectDialog.tsx`
- `src/renderer/features/meetings/meetings.css`
- `src/core/meetings/config.ts`
- `src/core/meetings/minutes.ts`
- `src/core/contracts/api/meetings.ts` (uniquement l'option `fields` de la section `items`)
- `src/backend/modules/meetings/service.ts` (uniquement le chargement des champs affichés des objets d'une section `items`)
- `src/renderer/features/studio/ModulesEditor.tsx` (uniquement la saisie de l'option `fields`)
- `tests/unit/minutes-items-fields.test.ts`
- `tests/unit-web/session-console.test.ts`
- `tests/integration/scr-s1-saisie.test.ts`
- `docs/chantiers/SCR-S1-saisie-seance.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A ; fichiers de SCR-A2/A3/A5/A6/E2 clos repris ici ; `meetings/**` et `core/meetings/**` : passages accordés aux chantiers C, K, U à l'arrêt).
2026-10-25 — M1 (saisie rapide) : `QuickObjectDialog` + boutons « Saisir un objet… » par point et sur les notes générales ; essai d'intégration `scr-s1-saisie` vert ; typecheck vert.
2026-10-25 — M2 (champs affichés) : option `fields` (contrat, schéma, `minutes.ts`, saisie au Studio) ; le service n'a pas besoin de changer (les champs des objets sont déjà lus et dans l'empreinte). Essais `minutes-items-fields` (5) et `scr-s1-saisie` verts.
2026-10-25 — Console (découpage 1) : `SessionConsole` (point courant/suivant, minuteur, Précédent/Suivant ; tous les points restent montés, un seul visible) dans l'étape « Tenue » ; relecture adversariale : « Saisir un objet… » masqué quand l'ordre du jour est figé (objet créé sans pouvoir être inscrit). Essai `session-console` vert. Fichiers non modifiés : `MeetingView.tsx`, `service.ts` (inutiles). Étape poussée sur `claude/scr-s1-saisie`.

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
