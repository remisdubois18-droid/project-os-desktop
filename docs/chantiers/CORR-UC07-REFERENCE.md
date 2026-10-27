# CORR-UC07-REFERENCE — Fiche projet : champ « Référence à un élément » inutilisable

- **Branche** : `claude/corr-uc07-reference` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-07
- **État** : corrigé en partie le 2026-10-27 (fiche d'un projet existant : fait ; création : champ facultatif expliqué, fait ; champ **obligatoire** : reste bloquant, demande ci-dessous) ; lancé le 2026-10-27 par ORCH (vague 36, d'après les réponses du propriétaire à la passe complète : décisions D-47)
- **Estimation** [H] : 2 à 4 $

## Mission

La passe complète (UC-07, contre-vérifiée) a relevé : un auteur de méthode peut ajouter au Studio un champ de la **fiche projet** de type « Référence à un élément » et le publier sans alerte. Ensuite le menu de ce champ est **vide** (seul choix « — ») dans la fiche projet (`ProjectSheet.tsx`, ≈ l. 84) comme dans l'assistant « Nouveau projet » (`NewProjectWizard.tsx`, ≈ l. 198 et 422) : ces deux écrans appellent `FieldInput` **sans** `referenceOptions` (l'éditeur d'élément, `ItemEditor.tsx` l. 139, le fait). S'il est obligatoire, le projet ne peut plus être créé.

À faire :
1. **Fiche d'un projet existant** : fournir les options (les éléments du projet du type visé, libellé « référence — titre », comme `ItemEditor.tsx`).
2. **Assistant « Nouveau projet »** : à la création, le projet n'a encore aucun élément ; un champ de référence ne peut donc rien proposer. Le champ doit être **facultatif et expliqué** (« À renseigner après la création, dans la fiche du projet ») et ne jamais bloquer la création. Si le champ est **obligatoire** dans la méthode, l'assistant ne doit pas bloquer non plus sur ce champ seul : dis-le clairement et laisse créer ; **ou** (si la lecture du code montre que c'est la bonne place) alerte à la **publication** dans le Studio. Choisis la solution qui ne change aucun contrat partagé et écris le choix et sa raison dans la fiche ; si elle exige un fichier hors liste, écris la demande.

Preuve : essais d'écran (nouveaux fichiers de `tests/unit-web/`, jamais d'import de `src/backend/`) écrits d'abord et constatés rouges ; e2e `tranche1.spec.ts` (création d'un projet) et un parcours de fiche projet rejoués verts ; `npm run typecheck` des **deux projets** avant de pousser.

**Hors mission** : `FieldInput.tsx`, les contrats partagés, le moteur du Studio, `ItemEditor.tsx`.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/projects/ProjectSheet.tsx` (uniquement les options des champs de référence ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/renderer/features/projects/NewProjectWizard.tsx` (uniquement le comportement et le texte du champ de référence à la création)
- `tests/unit-web/projet-champ-reference.test.ts` (nouveau)
- `docs/chantiers/CORR-UC07-REFERENCE.md` (cette fiche)

## Journal

2026-10-27 — Essais `tests/unit-web/projet-champ-reference.test.ts` écrits, rouges (5/5), puis verts ; fiche projet et assistant corrigés ; typecheck Node + interface propres ; e2e `tranche1` (4/4) et `project-form` (1/1) verts ; 59 essais voisins verts. Pas de captures prises (pilote non relancé).

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après `docs/revue/PASSE_COMPLETE_2026-10-27.md`.

## Solution retenue pour la création (et sa raison)

- **Choix** : champ expliqué dans l'assistant (« À renseigner après la création, dans la fiche du projet. »), sans menu vide. Aucun contrat partagé ni fichier hors liste modifié.
- **Raison** : le noyau (`projects.create`, `src/backend/modules/core/projects.ts` l. 235) applique `missingRequired` à tous les champs de la fiche projet, références comprises. Un champ de référence **obligatoire** ne peut donc pas être créé vide, et aucun élément n'existe à la création : « laisser créer » exigerait de changer le noyau (hors liste). L'alerte à la publication dans le Studio touche aussi des fichiers hors liste. Dans l'assistant, pour un champ obligatoire, le texte dit clairement que le projet ne peut pas être créé avec cette méthode et quoi faire (autre méthode, ou auteur qui le rend facultatif) ; le bouton reste bloqué comme avant (`requiredMissing`), mais l'écran l'explique.
- **Fiche d'un projet existant** : `projectReferenceOptions` (éléments du projet du type visé, « référence — titre », sans exclure d'élément : un projet n'est pas un élément).

## Demandes au coordinateur

- **Champ de référence obligatoire (reste de UC-07)** : pour qu'un tel champ ne bloque plus la création, il faut l'une de ces deux modifications hors liste : (a) `projects.create` n'exige pas les champs de type `reference` (ils se remplissent après la création) ; ou (b) le Studio avertit à la publication qu'un champ de fiche projet de type « Référence » ne peut pas être obligatoire (moteur du Studio / validation de méthode). À arbitrer par ORCH.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- **Preuve visuelle** : les défauts viennent de la revue d'écrans V11c (`docs/revue/VERIFICATION_V11C_2026-10-27.md`, captures citées dans `docs/revue/captures-v11/`, scripts de pilotage dans `docs/revue/captures-v11/scripts/`, lancés par `xvfb-run -a -s "-screen 0 1600x1000x24" npx playwright test -c docs/revue/captures-v11/scripts/playwright.config.ts pilote-<NN>`). Après correction, relance le pilote concerné, **lis** les nouvelles captures (outil de lecture d'images) et dis ce qui a changé. Ne committe pas de nouvelles captures (dossier hors attribution) : décris-les dans la fiche. Ce n'est pas une recette humaine.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
