# W4-6-MOTS-REFUS — Listes vides et refus d’import en mots simples

**Statut** : clos (intégré dans g48, D-224, 2026-11-14 ; constats de la revue de g48 : `docs/chantiers/revue-2026-11-14-g48-vague4.md`). **Branche** : `claude/w4-6-mots-refus`, créée depuis la tête extraite `claude/scr-integration` (`4eb3bae1`). **État** : poussée ; vérifications complètes jouées dans le conteneur Linux (résultats en Restitution).

Points pris : voir `docs/DECISIONS.md` D-222 et `docs/chantiers/revue-2026-11-13-g47-vague3.md` (colonne « Lot »).

## Fichiers attribués

`src/renderer/features/my-work/**`, `tests/*/w4-6-*` ; plus l’état vide de `src/renderer/features/projects/ProjectsPage.tsx`, les messages de `src/backend/modules/connectors/files.ts`, `src/backend/modules/imports/service.ts`, `src/backend/modules/extensions/service.ts`, le rôle d’alerte des écrans qui les affichent, les essais qui épinglent ces textes, et le seul bloc « Demande 1 » de `tests/e2e/w3-1-parcours-sans-ia.spec.ts`.

## Étape 0 — points pris

1. Demande 1 de W3-1 et constat `essais-e2e-123-8` (revue g47) : « Mon travail » et « Projets » (filtre « Actifs ») disent « Aucun projet pour l’instant » / « Créer mon premier projet » alors qu’il reste des projets clôturés ou archivés.
2. Observation 1 de W3-6 : refus d’un fichier à octets nuls écrit en jargon (connecteur par fichier, import).
3. Observation 2 de W3-6 : ce refus, à l’écran du connecteur par fichier, n’est pas annoncé par un lecteur d’écran.
4. Observation 3 de W3-6 : refus d’un fichier d’extension illisible (« archive ZIP attendue, endommagée ou tronquée »).
5. Observation de W3-1 : un bouton grisé ne dit pas pourquoi (« Créer le projet » sans nom, « Enregistrer la décision » sans motif).

Aucun point écarté : chacun a rougi pour la bonne raison avant son correctif.

## Journal

**Point 1 — listes vides quand tout est clôturé ou archivé.** Preuve reprise de la Demande 1 (fiche W3-1) : après clôture puis archivage du seul projet, les deux écrans invitent à créer un « premier projet ». Essai rouge (commit `0a9837d`) : `tests/e2e/w4-6-listes-vides.spec.ts` (trois essais) et le `test.fixme` « Demande 1 » de `tests/e2e/w3-1-parcours-sans-ia.spec.ts`, dont le `fixme` est retiré et le commentaire corrigé (seuls `tranche1.spec.ts:29` et `ux-personnalisation.spec.ts:45` épinglent le titre, tous deux sur un espace sans aucun projet) : 3 rouges sur 4, le quatrième (espace vraiment vide) vert d’emblée, comme voulu. Correctif (commit `4c38ab6`) : `MyWorkPage.tsx` et `ProjectsPage.tsx` choisissent le titre, le bouton et le texte selon l’existence d’autres projets ; `my-work/data.ts` lit les projets clôturés et archivés **seulement** quand il n’y a aucun projet actif (`otherCount`, champ facultatif de `MyWork`, aucun appel de plus dans le cas courant). Textes : « Aucun projet actif pour l’instant », « Vos projets clôturés ou archivés restent dans « Projets ». », bouton « Créer un projet », plus un chemin vers eux (« Voir mes projets clôturés ou archivés » dans « Mon travail », « Voir tous mes projets » dans « Projets »). Mutation constatée : c’est l’état d’avant correctif, joué et constaté rouge au commit `0a9837d` (3 essais rouges, messages d’échec sur le titre et le bouton). Garde : `tranche1.spec.ts` et `ux-personnalisation.spec.ts` rejoués verts.

**Point 2 — refus de fichier illisible en mots simples.** Essai rouge (commit `046f08d`) : essai neuf `tests/unit/w4-6-refus-mots.test.ts` (texte exact, aucun mot technique dans le message, détail technique présent dans `details`), et réalignement sur le **texte exact** des essais qui épinglaient « octets nuls » : `tests/unit/connectors-guards.test.ts` (MC12-M-3 et MC11-R-2, l’attente lâche `/octets nuls/` et `/UTF-16/` remplacée par l’égalité au texte), `tests/integration/imports-utf16.test.ts` (`stringContaining` remplacé par l’égalité), `tests/e2e/imports-refus.spec.ts` (`getByText(/octets nuls/)` remplacé par le texte exact). Correctif (commit `31e8784`) : `connectors/files.ts`, `imports/service.ts`, `extensions/service.ts` (point 4). Nouveaux textes, rassemblés dans `tests/helpers/w4-6-textes.ts` :
- connecteur par fichier : « Ce fichier ne peut pas être lu : son contenu ne ressemble pas à du texte ordinaire. Ouvrez-le dans votre tableur, puis enregistrez-le en « CSV UTF-8 » ou « CSV (séparateur : point-virgule) ». » (`details.technique` : « Octets nuls (UTF-16 sans marque au motif ambigu, ou fichier binaire). ») ;
- import : « Ce fichier ne peut pas être lu : son contenu ne ressemble pas à du texte ordinaire (peut-être un autre format de fichier). Il n’est pas importé. Ouvrez-le dans votre tableur, puis enregistrez-le en « CSV UTF-8 ». » (le détail technique reste en commentaire du code : la liste `problems` du contrat d’import ne porte que du texte).
Mutation constatée : correctif retiré (`git stash` des seuls fichiers de `src`), 3 essais rouges sur 6 ; correctif remis, 43 verts.
Même point, suite : le refus voisin d’un fichier d’échange **reconnu** en UTF-16 disait encore « Ce fichier est en UTF-16 » (`files.ts:198`). Essai rouge (commit `d04bb5f`) : cas atteint par un fichier d’une seule ligne en idéogrammes avec marque (aucun octet nul dans les 4 096 premiers octets), rouge sur le texte attendu. Correctif : « Ce fichier est enregistré dans une autre façon d’écrire le texte, que Project OS ne lit pas ici. Ouvrez-le dans votre tableur, puis enregistrez-le en « CSV UTF-8 » ou « CSV (séparateur : point-virgule) ». », détail technique (`Texte utf-16le…`) dans `details`.

**Point 3 — refus annoncé par un lecteur d’écran.** Essai rouge (commit `ab2527d`) : essai neuf `tests/e2e/w4-6-refus-alerte.spec.ts`, qui exige `role="alert"` portant le texte exact, au connecteur par fichier et à l’import. Rouge pour la bonne raison : l’écran de l’import l’avait déjà (`Problems`, `ImportWizard.tsx:402`), l’écran du connecteur non (paragraphe `connectors-warning`). Correctif (commit `03b1602`) : `ConnectionForm.tsx`, `role="alert"` sur ce paragraphe (rien d’autre changé). Mutation constatée : rôle retiré, essai du connecteur rouge, essai de l’import vert ; rôle remis, les deux verts.

**Point 4 — extension illisible.** Même essai rouge que le point 2 (commit `046f08d`) : `tests/integration/extensions.test.ts:83` réaligné de `/archive ZIP attendue/` sur le **texte exact**. Correctif (commit `31e8784`) : « Ce fichier n’est pas une extension Project OS que l’on peut lire : il est abîmé, incomplet ou d’un autre format. Demandez-en une nouvelle copie à la personne qui vous l’a remise. », `details.technique` = « Archive ZIP attendue, endommagée ou tronquée. ». Mutation : comprise dans celle du point 2 (essai rouge sans le correctif). L’essai e2e `w3-6-extensions.spec.ts` (refus lisible, aucune installation) reste vert.

**Point 5 — boutons grisés qui disent pourquoi.** Faisable sans fonction neuve : `FormField` relie déjà son aide au champ par `aria-describedby`, et le bouton est relié à la même aide. Essais rouges (commit `a73491c`) : `tests/unit-web/w4-6-boutons-grises.test.ts` (fenêtre de décision, rendu statique : 3 rouges sur 4, le quatrième — approbation sans motif exigé, bouton actif et sans explication — vert d’emblée) et `tests/e2e/w4-6-boutons-grises.spec.ts` (« Créer le projet » : description accessible attendue, vide au départ). Correctif (commit `7132bd6`) : `PhasesTab.tsx` (aide « Remplissez « Motif du refus » pour pouvoir enregistrer la décision. », variante « Réserves », « Commentaire » ; bouton relié à l’aide du champ manquant) et `NewProjectWizard.tsx` (aide « Donnez un nom au projet pour pouvoir le créer. » sur l’étape « nom », bouton relié ; ni la ligne `autoFocus` ni les lignes `confirm` ne sont touchées). L’aide disparaît dès que le champ est rempli, et le bouton n’est plus relié à rien. Mutation constatée : c’est l’état d’avant correctif, joué et constaté rouge au commit `a73491c`.

## Demandes

1. **Mot à choisir (présentation).** Les textes des listes vides et des refus ci-dessus sont une proposition de la session, conforme au correctif écrit dans la fiche W3-1 pour le point 1 ; le propriétaire peut les reformuler. Aucune règle métier n’en dépend.
2. **Chemin vers les projets clôturés depuis « Mon travail ».** Le bouton « Voir mes projets clôturés ou archivés » mène à « Projets », qui s’ouvre sur le filtre « Actifs » : la personne doit encore choisir « Clôturés », « Archivés » ou « Tous ». Ouvrir « Projets » directement sur un filtre demandé exigerait un paramètre de navigation (`src/renderer/shell/navigation.tsx`, hors des fichiers de ce lot) : **Demande à ORCH** plutôt que modification hors lot.
3. **Détail technique d’un refus d’import.** Le contrat `ImportPreview.problems` ne porte que des phrases : le détail technique du refus d’import reste en commentaire du code, non affichable sous « Détails » comme pour les refus `PosError`. Un champ de détail dans ce contrat serait un changement de contrat : non fait, Demande.

## Restitution

**UC touchés** : UC-06 (import : refus lisible), UC-38 (extension : refus lisible), UC-39 (connecteur par fichier : refus lisible et annoncé), UC-04 et UC-09 (boutons de création de projet et de décision de jalon), UC-15 et UC-16 (« Mon travail » et « Projets » : listes vides).

**Fichiers modifiés** (tous dans les fichiers attribués) :
- `src/backend/modules/connectors/files.ts`, `src/backend/modules/imports/service.ts`, `src/backend/modules/extensions/service.ts` (messages seulement, plus `details` technique pour les deux refus `PosError`) ;
- `src/renderer/features/connectors/ConnectionForm.tsx` (rôle d’alerte seulement) ;
- `src/renderer/features/my-work/MyWorkPage.tsx`, `src/renderer/features/my-work/data.ts`, `src/renderer/features/projects/ProjectsPage.tsx` (état vide) ;
- `src/renderer/features/projects/PhasesTab.tsx`, `src/renderer/features/projects/NewProjectWizard.tsx` (texte d’aide et `aria-describedby` seulement) ;
- essais : neufs `tests/e2e/w4-6-listes-vides.spec.ts`, `tests/e2e/w4-6-refus-alerte.spec.ts`, `tests/e2e/w4-6-boutons-grises.spec.ts`, `tests/unit/w4-6-refus-mots.test.ts`, `tests/unit-web/w4-6-boutons-grises.test.ts`, `tests/helpers/w4-6-textes.ts` ; réalignés sur le texte exact `tests/unit/connectors-guards.test.ts`, `tests/integration/imports-utf16.test.ts`, `tests/integration/extensions.test.ts`, `tests/e2e/imports-refus.spec.ts` ; `fixme` retiré du seul bloc « Demande 1 » de `tests/e2e/w3-1-parcours-sans-ia.spec.ts`.

Aucun contrat de `src/core/contracts/**` changé, aucune migration, aucun essai affaibli ni supprimé : les quatre essais réalignés passent d’une attente lâche (`/octets nuls/`, `/UTF-16/`, `/archive ZIP attendue/`, `stringContaining`) au **texte exact**, donc plus stricte.

**Vérifications exécutées** (conteneur Linux, tête `2a4e1e7` + fiche) :
- `npm run typecheck` : 0 ; `npm run lint:boundaries` : conformes ; `npm run lint:overlaps` : aucun chevauchement.
- `npx vitest run` complet : 15 657 réussis, 19 échecs, 147 ignorés, 1 échec attendu ; les 19 échecs sont tous des échecs connus de ce conteneur : `formats-matrix` (preuve ODB), `documents-one`, `formats-pieces`, `one-wasm-component`, `one-wasm-parity` (outils absents). Aucun essai de ce lot n’échoue.
- `node scripts/build.mjs` puis `node scripts/run-e2e.mjs` complet : 621 réussis, 11 ignorés, 2 échecs, 1 non joué : `documents-one.spec.ts` (outils absents, connu) et `f1b-signature-fichier.spec.ts` (instable connu, le second essai du fichier est le non joué). Les essais `w4-6-*`, `tranche1`, `ux-personnalisation`, `imports-refus`, `w3-6-*` et « Demande 1 » de W3-1 sont verts. Le `fixme` de la « Demande 2 » de W3-1 reste en place (hors lot).


**Limites** :
- Rien n’a été vu par une personne : tout est constaté par des essais automatiques, captures comprises.
- Rien n’a été joué sous Windows : conteneur Linux seulement.
- Le refus du connecteur par fichier affiche le message simple ; son détail technique est dans `details` et n’est pas encore montré par l’écran (aucun « Détails » sur ce paragraphe) : la personne a le conseil utile, l’assistance n’a pas le détail à l’écran.
