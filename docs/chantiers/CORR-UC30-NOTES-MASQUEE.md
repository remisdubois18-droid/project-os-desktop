# CORR-UC30-NOTES-MASQUEE — Séance : notes de l'orateur décalées après une diapositive masquée

- **Branche** : `claude/corr-uc30-notes-masquee` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-30
- **État** : lancé le 2026-10-27 par ORCH (vague 36, d'après les réponses du propriétaire à la passe complète : décisions D-47)
- **Estimation** [H] : 1,5 à 3 $

## Mission

La passe complète (UC-30, contre-vérifiée) a relevé : LibreOffice **n'exporte pas** une diapositive masquée dans le PDF (les images de la diapositive courante et de la suivante sont donc justes), mais `src/backend/modules/documents/pptx.ts` (lecture des notes, ≈ l. 208-224) compte **toutes** les diapositives de la présentation. Résultat : les notes de la diapositive masquée apparaissent sur la suivante et **chaque note suivante est décalée d'un rang**, sans avertissement ; les dernières diapositives n'ont plus de note. L'auditeur a reproduit avec `tests/fixtures/documents/note.pptx` en posant `show="0"` sur la diapositive 1.

À faire : dans la lecture des notes d'un `.pptx`, ne pas retenir les notes des diapositives masquées (attribut `show="0"` de `<p:sld>`) pour que la liste de notes suive les pages du PDF produit ; vérifie le même problème pour les présentations ODF (`.odp`, `.fodp` : `presentation:visibility="hidden"`) dans le lecteur qui fournit les notes à la console (cherche par `git grep` ; si le fichier n'est pas dans la liste ci-dessous, écris la demande). Garde le compteur « Diapositive i sur N » cohérent avec les pages visibles.

Preuve : essais unitaires écrits d'abord et constatés rouges (diapositive masquée au début, au milieu, à la fin ; deux masquées ; aucune masquée), avec une fixture construite par `pptx-builder.ts` (option « masquée ») ; e2e `meetings-slides.spec.ts` et `meetings-slide-page.spec.ts` rejoués verts (deux passes) ; `npm run typecheck` des deux projets.

**Hors mission** : la conversion LibreOffice, `public-screen.ts`, le champ `diapo`, le contrat de la séance.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/documents/pptx.ts` (uniquement la lecture des notes : ignorer les diapositives masquées ; passage accordé le 2026-10-27 par ORCH, P-6)
- `tests/fixtures/documents/pptx-builder.ts` (uniquement une option « diapositive masquée »)
- `tests/unit/pptx-notes-masquees.test.ts` (nouveau), `tests/e2e/meetings-slides.spec.ts` (uniquement un cas ajouté si utile)
- `docs/chantiers/CORR-UC30-NOTES-MASQUEE.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après `docs/revue/PASSE_COMPLETE_2026-10-27.md`.

2026-10-27 — Essais `tests/unit/pptx-notes-masquees.test.ts` écrits d'abord : 5 rouges sur 6 (le cas « aucune masquée » passait). Correction dans `slideNotes` (`pptx.ts`) : une diapositive dont `<p:sld show="0">` est ignorée. Option `hidden` ajoutée au constructeur de fixtures (le fichier réel est `tests/fixtures/formats/pptx-builder.ts`, et non `tests/fixtures/documents/` comme indiqué plus haut). Essais verts (9 avec `pptx-notes.test.ts`), `npm run typecheck` (Node et interface) propre, e2e `meetings-slides`, `meetings-slide-page`, `meetings-public-screen` verts en deux passes. Pas de cas e2e ajouté (la fixture e2e n'a pas de diapositive masquée ; la preuve est unitaire).

**ODF (`.odp`/`.fodp`)** : `git grep` ne trouve aucune lecture de notes pour l'ODF ; `notesOf` (`conversions.ts`) ne renvoie des notes que pour `.pptx`. Pour `.odp`/`.fodp` la console n'a donc pas de notes : aucun décalage possible, rien à corriger. Si l'on veut des notes ODF un jour, ce sera une fonctionnalité nouvelle (ignorer `presentation:visibility="hidden"`).

## Demandes au coordinateur

- Information : `conversions.ts` (`notesOf`, hors liste) n'a pas été touché ; il n'est pas nécessaire pour cette correction.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- **Preuve visuelle** : les défauts viennent de la revue d'écrans V11c (`docs/revue/VERIFICATION_V11C_2026-10-27.md`, captures citées dans `docs/revue/captures-v11/`, scripts de pilotage dans `docs/revue/captures-v11/scripts/`, lancés par `xvfb-run -a -s "-screen 0 1600x1000x24" npx playwright test -c docs/revue/captures-v11/scripts/playwright.config.ts pilote-<NN>`). Après correction, relance le pilote concerné, **lis** les nouvelles captures (outil de lecture d'images) et dis ce qui a changé. Ne committe pas de nouvelles captures (dossier hors attribution) : décris-les dans la fiche. Ce n'est pas une recette humaine.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
