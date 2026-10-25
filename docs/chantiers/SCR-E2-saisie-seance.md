# SCR-E2 — Essai court : saisie en séance et console de séance

- **Branche** : `claude/scr-e2-saisie-seance` (depuis `claude/scr-integration`)
- **UC** : UC-30, UC-33 (essai en lecture, aucun code produit)
- **État** : terminé — lancé le 2026-10-25 par ORCH ; rapport et essai poussés
- **Estimation** [H] : 1-2 h, lecture et un essai Vitest.

## Mission

Le propriétaire veut reprendre de la première version (`docs/revue/COMPARAISON_FPD_V19600_2026-10-25.md`) la **saisie pendant la séance** : participants, décisions, actions, **réserves**, remarques par point et générales (catégorisées par acteur = pack de méthode facultatif, hors noyau), et une **console de séance**. Mesure sur le code réel (`SessionPanel.tsx`, `PreparationPanel.tsx`, `ReviewPanel.tsx`, `src/backend/modules/meetings/service.ts`, `items.create`, propositions UC-33) :
1. Ce qui existe déjà et couvre chaque saisie de la liste ci-dessus (fichier:ligne, exécuté quand possible) ; ce qui manque.
2. Pour chaque manque, le plus petit ajout générique (sans règle Exempleville dans le noyau), lignes et heures estimées, **deux options** si un choix existe (ex. saisie rapide d'un objet relié à un point de l'ordre du jour depuis l'écran de séance, avec la table des liens `meetings.agenda_item`).
3. Console de séance **sans diapositives** : ce qu'elle serait (second écran ? panneau ?) et le plus petit découpage ; diapositives : seulement 2 ou 3 options à bas coût (ex. ouvrir le `.pptx` dans l'application du poste, notes par diapositive saisies comme remarques) avec coût et limites ; ne conçois pas de moteur de rendu de diapositives.
4. Un essai Vitest `tests/integration/essai-saisie-seance.test.ts` qui prouve ce qui est possible aujourd'hui : créer en séance une réserve et une remarque reliées à un point d'ordre du jour, les voir dans le brouillon du compte rendu (section `items` de SCR-A3).
5. Rapport `docs/revue/ESSAI_SAISIE_SEANCE_2026-10-25.md` au format de `ESSAI_SEANCE_CR_2026-10-25.md` ([V] vérifié, [N], [H], [O]), avec décisions à poser au propriétaire (une par une, avec recommandation).

Aucun fichier de `src/` ne change.

## Fichiers attribués (seuls modifiables)

- `tests/integration/essai-saisie-seance.test.ts`
- `docs/revue/ESSAI_SAISIE_SEANCE_2026-10-25.md`
- `docs/chantiers/SCR-E2-saisie-seance.md`

## Journal

2026-10-25 — Fiche écrite par ORCH.
2026-10-25 — Mesure faite : lecture de SessionPanel, PreparationPanel, service des réunions, minutes ; essai `essai-saisie-seance.test.ts` (4 essais verts avec les deux essais voisins : 8/8).
2026-10-25 — Rapport `docs/revue/ESSAI_SAISIE_SEANCE_2026-10-25.md` écrit ; 6 décisions à poser au propriétaire. État : terminé, poussé, sans pull request.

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
