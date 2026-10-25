# SCR-A5 — Export du compte rendu en fichier

- **Branche** : `claude/scr-a5-export` (depuis `claude/scr-integration` après fusion de SCR-A2)
- **UC** : UC-32, UC-23, UC-25
- **État** : réalisé et poussé le 2026-10-25, en attente d'intégration par ORCH (aucune pull request)
- **Source** : `docs/revue/ESSAI_SEANCE_CR_2026-10-25.md` point 4 et A5 (le Word/PDF de PIL est mis de côté ; DOCX reporté).
- **Estimation** [H] : 100-150 lignes, 2-3 h.

## Mission

Décision du propriétaire (2026-10-25) : **les deux** — une copie du compte rendu publié rangée comme pièce jointe de la réunion **et** la possibilité de l'enregistrer à un chemin choisi sur le PC (règle R-41 : jamais écrit dans l'espace sans ce choix pour l'export ; la pièce jointe suit le circuit existant des pièces jointes de réunion).

1. Fonction pure `minutesPrintDocument(titre, version, sections)` → `PrintDocument` (`src/core/documents/print-html.ts`, `printHtml`) : HTML autonome lisible (sections, version, date, auteur de publication) ; source = **version publiée** uniquement.
2. Opération `meetings.exportMinutes({ meetingId, version, targetPath? })` : sans `targetPath`, range le HTML comme pièce jointe de la réunion (`files.stage` puis `meetings.addAttachment`, nom `CR-<référence>-v<n>.html`, une seule pièce par version et format) ; avec `targetPath`, écrit par `prepareExportTarget` / `writeExportFile` (`src/backend/util/export-target.ts`). Réutilise ces fonctions, n'en réécris pas.
3. Droits : ranger = « Modifier » sur la réunion ; exporter = lire la réunion ; clé du catalogue d'accès ajoutée (une ligne, `src/core/access/catalog.ts`, passage accordé).
4. Écran : deux boutons dans `MinutesPanel.tsx` (« Ranger dans la réunion », « Enregistrer sous… »).
5. Essais : unitaire du HTML (échappement, sections) ; intégration : publier puis exporter, pièce jointe présente et lisible, exportation vers un chemin choisi hors espace, refus d'un chemin dans l'espace, refus sans version publiée.

Hors périmètre : DOCX/PDF (reporté), migration de marquage des pièces générées, envoi par messagerie.

## Fichiers attribués (seuls modifiables)

- `src/core/meetings/minutes-print.ts`
- `src/backend/modules/meetings/minutes-export.ts`
- `src/backend/modules/meetings/index.ts`
- `src/core/contracts/api/meetings.ts`
- `src/core/access/catalog.ts` (uniquement la clé de `meetings.exportMinutes`)
- `src/renderer/features/meetings/MinutesPanel.tsx`
- `tests/unit/minutes-print.test.ts`
- `tests/integration/scr-a5-export.test.ts`
- `docs/chantiers/SCR-A5-export.md`

## Journal

2026-10-25 — Fiche lancée par ORCH (moment A ; A2 intégrée et vérifiée : typecheck, lint:boundaries, 68 essais ciblés).
2026-10-25 — SCR-A5 réalisée : `minutes-print.ts` (pur), `minutes-export.ts`, opération `meetings.exportMinutes` (contrat, gestionnaire, clé du catalogue : lecture sur la réunion), deux boutons par version publiée dans `MinutesPanel`. Vérifié : `npm run typecheck`, `npm run lint:boundaries`, 6 essais nouveaux + 44 essais existants des réunions et de l'accès verts. Relecture adversariale faite (code mort retiré).
Limites : DOCX/PDF non faits (hors périmètre) ; le rangement exige « Modifier » par le circuit `addAttachment` (réunion annulée ou projet clos : refus) ; deux rangements simultanés de la même version pourraient créer deux pièces (non traité) ; écran non essayé dans l'application assemblée (seul le typecheck le couvre).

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
