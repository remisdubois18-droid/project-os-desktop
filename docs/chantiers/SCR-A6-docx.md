# SCR-A6 — Export Word (DOCX) du compte rendu

- **Branche** : `claude/scr-a6-docx` (depuis `claude/scr-integration`)
- **UC** : UC-32, UC-23, UC-25
- **État** : actif — lancé le 2026-10-25 par ORCH
- **Source** : `docs/revue/ESSAI_SEANCE_CR_2026-10-25.md` point 4 (A6) ; A5 a livré l'export HTML.
- **Estimation** [H] : 80-150 lignes, 1,5-3 h.

## Mission

Ajouter le format Word à l'export de SCR-A5 : même opération `meetings.exportMinutes` avec un paramètre de format (`html` par défaut, `docx`), mêmes deux destinations (pièce jointe de la réunion, chemin choisi, règle R-41), source = version publiée uniquement. Réutilise le moteur DOCX existant (`src/backend/modules/documents/docx.ts`, `src/core/documents/wordml-build.ts`) ; n'en écris pas un second. Nom `CR-<référence>-v<n>.docx`. Contenu : titre, version, date, sections dans l'ordre, tableaux de listes (sections `items` de SCR-A3) lisibles.
Preuve : le DOCX produit est relu par le lecteur DOCX du dépôt (texte et sections retrouvés), s'ouvre sans erreur de structure (paquet OOXML valide : types de contenu, relations) ; l'ouverture dans Word lui-même n'est pas testable ici — dis-le. Deux boutons/format à l'écran (`MinutesPanel.tsx`) : choix du format. PDF : hors périmètre.

## Fichiers attribués (seuls modifiables)

- `src/core/meetings/minutes-print.ts`
- `src/core/meetings/minutes-docx.ts`
- `src/backend/modules/meetings/minutes-export.ts`
- `src/core/contracts/api/meetings.ts` (uniquement le paramètre de format de `meetings.exportMinutes`)
- `src/renderer/features/meetings/MinutesPanel.tsx`
- `tests/unit/minutes-docx.test.ts`
- `tests/integration/scr-a6-docx.test.ts`
- `docs/chantiers/SCR-A6-docx.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A ; SCR-A5 close, ses fichiers repris ici).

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
