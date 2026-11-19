# BAO-20 — Éditeur de texte riche (Lexical) — étude

- **Branche** : `claude/bao-20-editeur`
- **UC** : UC-23, UC-24, UC-32 (à préciser)
- **État** : actif depuis le 2026-11-18 (session lancée) ; étude écrite, **à relire par l'orchestrateur** avant toute construction
- **Niveau du modèle** : niveau 1, Opus 5.5, effort moyen
- **Mission** : Le propriétaire a choisi l'éditeur riche « Lexical » le 2026-11-18 (D-255). **Chantier d'étude seulement :
  aucun code produit, aucune dépendance ajoutée.** Étudier, avant toute construction : où mettre l'éditeur en premier ;
  format de stockage (Lexical JSON, Markdown, HTML assaini) et conversion de l'existant ; effet sur la réplication, la
  recherche, l'export en Word, ODT et PDF, l'anonymisation ; accessibilité ; licence et poids réels ; découpage en
  tranches ; questions au propriétaire. Livrable : le document d'étude `docs/conception/EDITEUR_RICHE_2026-11-18.md`,
  relu par l'orchestrateur avant toute construction.

## Résultats attendus

`docs/conception/EDITEUR_RICHE_2026-11-18.md`, avec :

1. **Inventaire** de tous les endroits où l'on saisit du texte long aujourd'hui (descriptions, notes de réunion, comptes
   rendus, sections de documents publiées, commentaires, communications, bilans…) : pour chacun, le fichier d'écran, la
   colonne ou le champ, la borne de taille, et comment le texte est **stocké, répliqué, exporté (Word, ODT, PDF, CSV,
   classeur), cherché, anonymisé** et remis aux invités. Chaque ligne cite fichier et ligne.
2. **Premier emplacement proposé** pour l'éditeur, avec ses raisons et ce qu'il ne couvre pas.
3. **Format de stockage** : comparaison Lexical JSON, Markdown (marques actuelles de T7c étendues), HTML assaini ;
   conversion de l'existant (aller et retour, perte éventuelle), version du format, lecture d'un texte d'avant.
4. **Effets** sur la réplication et la fusion, la recherche globale, les exports Word, ODT et PDF, l'anonymisation de
   l'export et des envois à l'IA, le fichier du projet signé, le document de l'invité.
5. **Accessibilité** (clavier, nom de la zone, lecteur d'écran, barre d'outils en français) ; **licence et poids réels**
   (paquets exacts, fermeture des licences, poids ajouté au paquet construit, cadence des versions 0.x).
6. **Découpage en tranches** (fichiers, contrats touchés, essais, dépendances entre tranches et avec PIL, IA-ANON,
   CONN-M365-2) ; **questions au propriétaire**.
7. Chaque affirmation marquée : décision confirmée, résultat vérifié [V], hypothèse [H], proposition, point ouvert.

Aucun fichier du produit modifié.

## Fichiers attribués (seuls modifiables)

- `docs/conception/EDITEUR_RICHE_2026-11-18.md`
- `docs/chantiers/BAO-20-EDITEUR-RICHE.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- aucun

## Passages bornés

- aucun : chantier d'étude. Les fichiers des autres zones (`src/**`, `tests/**`, `package.json`, `package-lock.json`,
  `docs/guide/**`, contrats) sont **lus**, jamais modifiés. Les maquettes jetables vont **hors du dépôt** (dossier
  temporaire de ta machine, comme BAO-0), jamais dans `src/`, `tests/` ni à la racine du dépôt.

## Règles de la session (communes aux chantiers de D-256)

- Lis `CLAUDE.md`, puis `docs/ARCHITECTURE_GUARDRAILS.md`, `docs/CONTRACTS.md` (§ 7 et journal § 8), et cette fiche.
- Pars de `claude/scr-integration` ; travaille et pousse **seulement** sur ta branche (ci-dessus). Commits en français,
  terminés par les deux lignes d'attribution de la session. Aucun identifiant de modèle dans le dépôt.
- **Ne modifie que les fichiers attribués.** Un fichier « partagé » ne reçoit que **tes propres ajouts** (lignes
  nouvelles, jamais une ligne existante modifiée), annoncés au journal de cette fiche ; l'orchestrateur les fusionne.
  Tout autre besoin (contrat d'un autre, fichier d'un autre chantier, `src/main/**`, `preload`, `backend-app.ts`,
  `src/backend/modules/types.ts`, `package.json` hors ligne attribuée) : écris une **demande** dans la section
  « Demandes au coordinateur » et continue le reste.
- Essais **rouges d'abord** (garde la sortie), puis verts ; prouve au moins trois mutations tuées. `npm run typecheck`,
  `npm run lint:boundaries` et les essais touchés doivent passer ; e2e seulement par
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs`. Un seul vitest à la fois.
- Aucune dépendance obligatoire à un serveur, un cloud ou une IA pour les fonctions essentielles. Toute dépendance
  nouvelle : licence évaluée et écrite avant adoption (produit sous licence propriétaire, R-09 et R-25 : pas de GPL ni
  d'AGPL dans le produit). Le produit ne lit jamais une variable d'environnement d'essai.
- Ne touche jamais `.github/` ; aucun workflow GitHub ; aucune exécution facturable.
- Tu ne prends aucune décision métier à la place du propriétaire : un choix ouvert va en « Questions au propriétaire ».
- Fin : journal de la fiche tenu (fichiers, preuves, limites, demandes), guide mis à jour s'il est attribué ; ne touche
  ni `docs/DECISIONS.md`, ni `docs/STATUS.md`, ni le registre (l'orchestrateur les tient à l'intégration).


## Précisions du moment A pour BAO-20

- **Étude seulement.** Aucune ligne de `src/`, `tests/`, `package.json` ni `package-lock.json`. La règle « essais rouges
  d'abord » et les mutations ne s'appliquent pas : il n'y a rien à essayer dans le produit. Les mesures (poids, axe,
  réseau, licences) se font dans un dossier jetable hors du dépôt ; chaque mesure écrite donne sa commande et sa sortie
  utile. Aucune installation dans l'arbre du produit.
- **Point de départ, à ne pas refaire** : `docs/conception/BRIQUES_LIBRES_2026-11-18.md` § 2.4 (l. 139-154 : Lexical
  0.53.0, MIT, 32 paquets, +116 Kio, aucune violation axe, aucune requête réseau, barre d'outils à écrire en français) et
  point juridique 5 (l. 222). Reprends ces mesures en citant la source ; ne mesure à nouveau que ce qui manque (poids des
  paquets réellement nécessaires : `@lexical/markdown`, `@lexical/html`, `@lexical/list`, `@lexical/rich-text`,
  `@lexical/history` ; dernière version au jour de l'étude).
- **Un texte riche existe déjà (T7c, à reprendre — règle CH-12)** : `src/core/domain/rich-text.ts` (en-tête l. 1-10 :
  « une façon d'écrire et d'afficher un texte, jamais un format » ; `parseRichText` l. 78, `renderPlain` l. 125,
  `normalizeRichText` l. 25), écran `src/renderer/features/projects/DescriptionField.tsx` (barre de marques et aperçu),
  `RichText.tsx` (rendu sans HTML), `rich-text-text.ts` (libellés), appelé par `ItemEditor.tsx:383`. Décision P6 de T7
  (`docs/chantiers/T7-LISTES-A-COCHER.md` l. 22, l. 111, l. 218 ; D-109) : marques lisibles dans le fichier du projet, les
  exports et les documents, ni lien, ni image, ni HTML. **Tout format autre que ce texte revient sur P6** : l'étude le dit
  et le met en question au propriétaire. Essais existants qui figent ce comportement : `tests/unit/t7-texte-riche.test.ts`,
  `t7-texte-riche-balayage.test.ts`, `tests/unit-web/t7-description-ecrans.test.ts`, `tests/e2e/t7-description.spec.ts`.
- **Comptes rendus (les « sections publiées »)** : sections `{ key, kind, title, body }` en texte brut
  (`src/core/contracts/api/meetings.ts:557-562`, `body` ≤ 200 000 signes) ; versions publiées figées remises telles
  quelles à l'invité (même fichier, l. 607-631) ; génération `src/core/meetings/minutes.ts` (`buildMinutes` l. 208,
  `minutesText` l. 230, `changedSections` l. 238) ; Word `src/core/meetings/minutes-docx.ts` (un paragraphe par ligne,
  l. 18-21 et 36-40) ; impression `minutes-print.ts` ; rangement `src/backend/modules/meetings/minutes-export.ts`
  (l. 43 et 59 : docx ou html). Le format des sections publiées est une **décision ouverte depuis le 2026-10-05** (BAO-0,
  question 3). Zone **PIL** (actif) : `UC32.compte-rendu-fichier` (Word, ODT, PDF depuis la version publiée, registre
  l. 664) ; aucune proposition de l'étude ne suppose un changement de ces fichiers sans passer par PIL.
- **Piège principal — fusion du brouillon partagé** : `src/core/meetings/merge.ts` (l. 1-14) fusionne à trois points
  **ligne à ligne** (`node-diff3`) le corps de chaque section. Un JSON sur une ligne fusionnerait mal ou serait toujours en
  conflit. Évalue ce point pour chaque format.
- **Réplication** : `src/backend/modules/sync/recovery-fields.ts` (l. 35 ; `projects.update` l. 93 ; `meetings.saveMinutesDraft`
  et `publishMinutes` l. 153-154) ; ne le modifie pas, décris l'effet.
- **Recherche globale** : `src/backend/modules/search/sources.ts` l. 23-27 (description du projet, `fields` des objets,
  `general_notes`, `notes` des points, commentaires) cherche dans le texte stocké : un format balisé ferait trouver les
  balises ou rater un mot coupé.
- **Anonymisation** : `src/backend/modules/backup/anonymize.ts` (l. 19-20 et 25-28) remplace des **sous-chaînes** dans
  tout le document ; un nom coupé en deux nœuds JSON ou deux balises n'est plus reconnu. Même question pour les envois à
  l'IA (AP-T15, `src/backend/modules/providers/**`) et pour le chantier IA-ANON de cette vague.
- **Exports et bornes** : CSV `src/core/domain/csv.ts` (l. 14-15, apostrophe de protection) ; classeur et PDF coupés à
  `MAX_CELL_CHARS` (`src/backend/modules/documents/export-view.ts` l. 100-107) ; ODT `src/backend/modules/documents/odt.ts` ;
  communications : corps ≤ 50 000 et copie texte ou HTML (`src/core/contracts/api/communications.ts` l. 23-25).
- **Autres zones de saisie à inventorier** (liste de départ, à compléter par `git grep -l '<textarea' -- src`) :
  `features/meetings/` (SessionPanel, MinutesPanel, ReviewPanel, MinutesAiSummary), `features/projects/` (CardComments,
  ClosurePanel, ProjectSheet, NewProjectWizard, PhasesTab), `features/communications/CommunicationsTab.tsx`,
  `features/studio/` (textes de méthode), `features/sharing/` (motifs). `src/renderer/features/connectors/panels/PagesPanel.tsx`
  est vide (publication vers un wiki prévue par CF) : il n'y a **aucun wiki** aujourd'hui.
- **UC à préciser** par l'étude : UC-32 (compte rendu) est certain si le premier emplacement est le compte rendu ; UC-30
  (notes de réunion) et UC-16 (description de carte, hypothèse de T7) sont candidats ; UC-23 et UC-24 seulement si le
  texte riche alimente les modèles et leurs emplacements. Écris le rattachement retenu et pourquoi.
- **Inventaires et listes figées** : aucun à toucher (aucune méthode nouvelle, aucun droit, aucune migration). L'étude
  **nomme** ceux qu'une construction future toucherait : `src/backend/modules/sync/recovery-fields.ts`,
  `tests/integration/recovery-fields-inventory.test.ts`, `tests/integration/f3b-garde-inventaire.test.ts`,
  `tests/unit/migrations-frozen.test.ts`, `tests/unit/t10-sources.test.ts`, `tests/integration/connectors-portees.test.ts`
  (si la publication vers un wiki est visée), `src/core/access/catalog.ts` (bloc commenté au nom du chantier, aucun groupe
  nouveau), `tests/unit/licences-lib.test.ts` et `npm run licenses`.
- **Chevauchements de la vague** : IA-ANON (texte envoyé à l'IA), RES-PERS2 (liste des personnes lue par
  l'anonymisation), CONN-M365-2 (compte rendu joint au courriel, depuis `minutes-export.ts`) ; PIL (actif) pour les
  comptes rendus. L'étude les cite comme dépendances de ses tranches, sans rien décider pour eux.
- Fin : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-20` (seule commande à lancer en plus des
  lectures et des mesures hors dépôt).

## Demandes au coordinateur

1. **UC de la fiche** : l'étude propose UC-16 (description de carte, premier emplacement), puis UC-30 (notes de réunion) et
   UC-32 (compte rendu) ; UC-23 et UC-24 ne sont pas rattachés (étude, § 2). À corriger dans l'en-tête et au registre à
   l'intégration.
2. **Demandes à transmettre** (étude, § 8) : T10 (recherche dans le texte sans marques) ; IA-ANON et RES-PERS2 (essai « nom
   coupé par une marque ») ; PIL (forme de `cr.sections` dans PIL-CR-1) ; module des réunions (listes générées sans lignes
   indentées qui cassent la liste) ; communications (deux découpages de marques coexistent).
3. **Six questions au propriétaire** à verser dans `DECISIONS_OUVERTES_PROPRIETAIRE.md` (étude, § 7), dont la question 2,
   qui revient sur P6 de T7 si une autre réponse que « garder les marques » est donnée.

## Questions au propriétaire

Écrites dans l'étude, § 7 (six questions). En bref : (1) premier emplacement (proposé : description des cartes, puis notes,
puis compte rendu) ; (2) garder les marques actuelles comme format (proposé : oui ; toute autre réponse revient sur P6) ;
(3) mise en forme des **nouvelles** versions publiées du compte rendu (anciennes jamais converties) ; (4) garder une saisie
« avec les marques » à côté de l'éditeur ; (5) marques gardées à l'export (P6) ; (6) étoiles tapées comme texte sans
échappement.

## Journal

2026-11-18 — fiche écrite au moment A (D-256).

2026-11-18 — **Étude écrite** (session BAO-20, branche `claude/bao-20-editeur` partie de `claude/scr-integration` à `558fa07`).
- **UC visés** (proposition) : UC-16 (premier emplacement : description de carte), puis UC-30, UC-32 ; UC-23 et UC-24 non
  rattachés.
- **Fichiers modifiés** : `docs/conception/EDITEUR_RICHE_2026-11-18.md` (nouveau) ; cette fiche. Aucun fichier du produit,
  aucune dépendance ajoutée, aucun fichier partagé.
- **Sources lues** : `CLAUDE.md`, `docs/ARCHITECTURE_GUARDRAILS.md`, `docs/CONTRACTS.md` § 7, `docs/USE_CASES.md` (UC-16,
  23, 24, 30, 32), `docs/DECISIONS.md` (D-255, D-256), `docs/conception/BRIQUES_LIBRES_2026-11-18.md` (§ 2.4, point
  juridique 5, annexe), fiche T7 (P6, étapes 12 à 15, limites), fiches PIL (§ 4.5), IA-ANON, CONN-M365-2, RES-PERS2,
  registre (l. 526, 528, 664) ; code cité dans l'étude (rich-text, DescriptionField, réunions, fusion, recovery-fields,
  recherche, anonymisation, exports, communications) ; inventaire des 52 `<textarea>` en deux relevés délégués,
  contrôlés par sondage.
- **Mesures** (hors dépôt, commandes dans l'annexe de l'étude) : Lexical 0.53.0 est la dernière version (2026-10-28) ;
  fermeture de 35 paquets, tous MIT (dont `yjs`, dépendance pair, non embarqué) ; +92,5 Kio compressés avec Vite 8.3.8
  (+147 Kio avec esbuild sans condition `production`) ; aller-retour par `@lexical/markdown` **non fidèle** aux marques
  T7c ; JSON de Lexical 11 fois plus gros que le texte.
- **Vérification** : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-20` avant le premier changement
  et à la fin : « aucun chevauchement trouvé », 0 bloquant, 0 à examiner, les deux fois.
- **Limites** : aucun essai d'écran ni de lecteur d'écran (axe repris de BAO-0) ; reprise de l'`id` par la zone de Lexical
  non essayée ; `ALTER TABLE` sur `meeting_minutes` (déclencheurs) non essayé ; mesures de poids sur une page d'essai, pas
  sur le produit assemblé ; estimations de durée [H].
- **Décisions ouvertes** : six questions au propriétaire (étude, § 7) ; cinq demandes à d'autres chantiers (§ 8) ; format des
  sections publiées (ouvert depuis le 2026-10-05) ; UC de la fiche à corriger.
