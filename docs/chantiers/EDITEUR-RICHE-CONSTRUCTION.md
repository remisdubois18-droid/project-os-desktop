# EDITEUR — Éditeur de texte riche (Lexical) dans la description des cartes, avec souligné et liens

- **Branche** : `claude/editeur-riche`
- **UC** : UC-16 (correction de la relecture de l'étude)
- **État** : actif — session lancée le 2026-11-19 (moment A, D-258) ; étapes 1 à 8 intégrées par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relues ; aucune étape suivante n'est inscrite à la fiche (décisions ouvertes : voir le journal)
- **Niveau du modèle** : niveau 3, Fable 5.2 (sécurité : liens ouverts depuis l'application et texte collé, cas d), signalé au propriétaire
- **Mission** : Construire l'éditeur riche étudié par BAO-20 (`docs/conception/EDITEUR_RICHE_2026-11-18.md`, intégrée à D-257),
  dans la **description d'une carte** seulement.
  - Réponses du propriétaire, mot pour mot :
    - « Lexical » (2026-11-18, D-255) ;
    - « Ajouter souligné et liens » (2026-11-19), à la question « garder le format actuel des descriptions — gras, italique,
      titre, puces —, sans souligné ni lien ? ». Cette réponse **revient sur D-109 P6 pour ces deux formats seulement** :
      le reste de P6 tient (texte lisible partout, ni image, ni HTML, marques gardées dans les exports).
  - Tranches de l'étude livrées ici :
    - **E0 — adoption** des paquets Lexical (version exacte, licence lue, portée limitée) ;
    - **E1 — conversion propre** entre les blocs de `parseRichText` et les nœuds Lexical, **sans `@lexical/markdown`** ;
    - **E2 — éditeur dans la description d'une carte** (UC-16) ; la lecture seule reste rendue par `RichText.tsx`.
  - **Extension de la grammaire T7c** : le **souligné** et les **liens**.
    - Une écriture en texte brut, lisible partout, sans HTML, sans collision avec les marques existantes. **Décidé par la
      coordination au moment A** : `++souligné++`, `[texte](https://…)`, `[texte](mailto:…)` ; une adresse nue reste du
      texte ; **`[texte](http://…)` est aussi un lien** (réponse du propriétaire, D-258, mot pour mot : « Oui, avec un avertissement ») : sa confirmation dit en plus « adresse non chiffrée ». Justification dans « Précisions ».
    - Liens limités à `https:`, `http:` (avec avertissement) et `mailto:` (retenu). Jamais `javascript:`, `file:`, `data:` ni autre.
    - Ouverture **confirmée** par une fenêtre qui montre l'adresse complète, posée par le processus principal (demande
      EDITEUR-D1 **accordée**, CH-129 ; passage borné ci-dessous).
    - Texte et liens collés : tout format hors grammaire est retiré ; aucun HTML n'est jamais gardé ; aucun `innerHTML`.
  - Effets à traiter ou à demander : recherche ; exports CSV, classeur, PDF (marques gardées comme P6) ; anonymisation (nom
    coupé par une marque) ; fichier signé ; document de l'invité.
  - Propositions de l'étude appliquées en attendant (§ 7, questions 1, 4, 5, 6) : la description d'abord ; un bouton
    « Modifier le texte avec ses marques » gardé ; marques gardées à l'export ; pas d'échappement.
  - Corrections de la relecture de l'étude :
    - Ctrl+U et le collage des formats hors grammaire sont **bloqués avant l'extension** ; ensuite seulement, Ctrl+U = souligné ;
    - les **51** `<textarea>` de `src/` sont recensés, **sans être touchés** (l'étude en comptait 52) ;
    - E2 passe par un **passage** sur `DescriptionField.tsx` (fichier de T7c, chantier clos).
  - **Hors mission** : notes de réunion (E3), compte rendu (E4), recherche et anonymisation sur le texte sans marques (E5),
    autres champs `longtext`, commentaires, communications.

## Résultats attendus

Chaque étape est livrable seule, dans cet ordre (un commit au moins par étape, essais rouges d'abord).

1. **E0 — Adoption.**
   - Version exacte `0.53.0` de chaque paquet (dernière au registre le 2026-11-19 : `npm view lexical dist-tags` → `latest`
     `0.53.0`). Paquets prévus : `lexical`, `@lexical/react`, `@lexical/rich-text`, `@lexical/list`, `@lexical/history`,
     `@lexical/link` (ajouté par rapport à l'étude, pour les liens), et `@lexical/utils` s'il est importé directement.
     **Ni `@lexical/markdown`, ni `@lexical/html`, ni `@lexical/yjs` importés.**
   - Licences lues **sur les paquets installés** (fermeture complète, `license` de chaque paquet, texte `LICENSE`,
     empreinte SHA-256) et écrites dans `docs/DEPENDENCIES.md` **avant** le commit qui ajoute les paquets.
   - Preuves : `npm run licenses` ; `tests/unit/licences-lib.test.ts` ; `npm run lint:boundaries` ; un e2e « produit
     construit » (`tests/e2e/editeur-*.spec.ts`) : aucune chaîne `Lexical.dev` ni `yjs` dans `dist/` (hors `.map`), avis
     MIT de Lexical présent dans `dist/THIRD_PARTY_NOTICES.txt`.
2. **E1 — Conversion** `src/renderer/components/rich-editor/marks-lexical.ts` (marques T7c ↔ nœuds Lexical).
   - Les quatre propriétés de l'étude (§ 3.2) : un texte **sans marque** ressort identique ; un texte **canonique** ressort
     identique et l'écriture est idempotente ; une entrée hostile (essais de T7c) ne produit ni lien, ni image, ni balise ;
     **rien n'est écrit tant que la personne n'a rien changé**.
   - Pertes connues écrites et essayées : lignes vides multiples réduites, liste numérotée renumérotée de 1, une seule
     marque par passage ; l'adresse d'un lien est réécrite **normalisée** à la première modification (le texte canonique
     porte l'adresse normalisée).
   - « Rien n'est écrit sans changement » repose sur un **changement de contenu fait par la personne** (saisie, geste,
     collage), pas sur la comparaison du texte sérialisé avec le texte stocké.
   - Garde : aucun import de `@lexical/markdown` ni de `@lexical/html` dans le dépôt.
   - Preuve : `tests/unit/editeur-conversion.test.ts` (éditeur Lexical sans DOM, `createEditor`), rouges d'abord, au moins
     trois mutations tuées.
3. **E2 — Éditeur dans la description, grammaire T7c inchangée.**
   - Dans la fiche d'une carte, la description s'écrit mise en forme (barre en français, raccourcis Ctrl+B et Ctrl+I). Le
     texte stocké est **le même** qu'avec T7c, au signe près.
   - **Ctrl+U ne fait rien** à cette étape. Tout autre format hors grammaire (barré, code, exposant, indice, surlignage,
     casse) est refusé.
   - **Collage, dépôt, insertion, copie** : seul `text/plain` est lu. Un collage, un dépôt ou un remplacement par le
     correcteur (gras, souligné, lien, image, tableau, script, style) ne garde aucun format hors grammaire ni aucun HTML.
     Copier et couper n'écrivent que `text/plain` (le texte avec ses marques). Détail des gestionnaires dans « Précisions ».
   - Bouton « Modifier le texte avec ses marques » : rend la zone de texte actuelle de T7c (barre de marques comprise). La
     bascule entre les deux modes **n'écrit rien**.
   - Valeur changée de l'extérieur (fiche ouverte, `items.update` d'un autre geste ou remplissage par l'assistant) :
     l'éditeur se recharge **sans appeler `onChange`** et sans entrer dans l'historique d'annulation.
   - Lecture seule (carte supprimée) : `RichText.tsx`, inchangé à cette étape.
   - Preuves : e2e `tests/e2e/editeur-description.spec.ts` : saisie, gras au clavier, Ctrl+U sans effet ; collage HTML
     piégé par le presse-papiers d'Electron ; dépôt HTML ; remplacement par le correcteur (`insertReplacementText`,
     correcteur actif, `src/main/main.ts` l. 286) ; collage d'un `application/x-lexical-editor` **forgé** avec un lien
     `javascript:` et un nœud barré → rien hors grammaire **ni dans le DOM ni dans `items.get`** ; valeur enregistrée
     relue par `items.get` ; fiche ouverte puis fermée sans changement → aucune écriture ; bascule de mode → aucune
     écriture ; remplissage par `items.update` puis par l'assistant, fiche ouverte → éditeur rechargé, aucune écriture ;
     Tab sort de la zone ; Échap et garde de sortie comme avant ; éditeur chargé à la demande (morceau séparé observé).
     E2e de T7c et d'IA-ANON verts après leurs passages (voir « Passages bornés »).
4. **Extension : souligné et liens** (noyau, conversion, éditeur, lecture).
   - Grammaire décidée (coordination, moment A) : `++souligné++` et `[texte](https://adresse)` /
     `[texte](mailto:nom@domaine.fr)`.
   - Une règle **pure** du noyau, `src/core/domain/rich-text-links.ts`, dit si une adresse est sûre et rend sa forme
     normalisée. Elle sert au découpage, à l'éditeur et au processus principal (passage EDITEUR-D1). Une seule règle.
   - Ctrl+U = souligné. Bouton « Lien » et Ctrl+K : une petite fenêtre demande l'adresse ; une adresse refusée est dite en
     clair (« Seules les adresses https:// et mailto: sont permises »).
   - Preuves : `tests/unit/editeur-grammaire.test.ts` et `tests/unit/editeur-liens-surs.test.ts` (table des adresses
     refusées et permises de « Précisions », rejouée aussi dans l'essai du gestionnaire de `src/main` ; temps borné sur
     100 000 signes hostiles, dont `[a` répété) ; `tests/unit/t7-texte-riche.test.ts` et
     `t7-texte-riche-balayage.test.ts` **verts sans changement** ; e2e (Ctrl+U, lien posé, lien refusé).
5. **Ouverture confirmée d'un lien.**
   - En lecture (`RichText.tsx`), un lien est un bouton au style de lien, **sans attribut `href`** dans le DOM. Le clic
     (ou Entrée) appelle `shell.openExternal`. Le **processus principal** rejuge l'adresse et pose la confirmation
     (`confirmOpenExternal`) : `message` = l'hôte seul (« Ouvrir exemple.fr ? », ou l'adresse de courriel pour `mailto:`) ;
     `detail` = l'adresse complète normalisée, jamais coupée ; fenêtre attachée à la fenêtre principale ; « Ne pas
     ouvrir » par défaut et pour Échap. **Une seule confirmation à la fois** : un appel pendant qu'une est ouverte rend
     `{ opened: false }`. Rien n'est ouvert sans « Ouvrir ». L'écran n'ajoute aucune seconde fenêtre.
   - Dans l'éditeur, un clic sur un lien n'ouvre rien (il place le curseur).
   - Preuves : e2e (`dialog.showMessageBox` et `shell.openExternal` remplacés par `app.evaluate` dans l'essai, comme
     `audit-formats.spec.ts` l. 41 ; le produit ne lit aucune variable d'essai) : « Ne pas ouvrir » → rien d'ouvert ;
     « Ouvrir » → `shell.openExternal` reçu une fois avec l'adresse normalisée ; message et détail exacts ; un lien dont le
     **texte ressemble à une adresse d'un autre hôte** (`[https://banque.fr](https://autre.fr)`) → la confirmation montre
     l'hôte réel `autre.fr` ; second clic pendant la confirmation → `{ opened: false }`. Essai unitaire de
     `confirmOpenExternal` et du gestionnaire avec de faux `dialog` et `shell` (table des adresses rejouée) ;
     `tests/unit-web/editeur-*.test.ts` (aucun `href`, nom accessible) ; adresse hostile écrite à la main
     (`[x](javascript:…)`, `[x](https://a.fr@b.fr)`) → texte, jamais un bouton.
6. **Effets, prouvés ou demandés.**
   - `tests/integration/editeur-voyage.test.ts` : une description avec `++souligné++` et un lien traverse le fichier signé
     (à l'octet près, second poste), l'export CSV (apostrophe devant un texte qui commence par `+`, `csv.ts` l. 14-15), le
     classeur et un document produit (`{{…}}`), marques gardées.
   - `tests/integration/editeur-anonymisation.test.ts` : **constats** de l'export anonymisé, sans changer `anonymize.ts` :
     `++Jean Dupont++` et `[Jean Dupont](https://…)` remplacés ; `++Jean++ Dupont` non remplacé ;
     `[Jean Dupont](mailto:jean.dupont@…)` : nom remplacé, adresse de courriel gardée en clair. Les deux limites vont en
     demande à **SAV-ANON-COURRIELS (CH-130)** (voir « Précisions », Effets).
   - Recherche : constat écrit (marques et adresses visibles dans l'extrait) et demande ; aucun changement de la recherche.
7. **Guide** : section « Description d'une carte » de `docs/guide/04-projets-vues.md` réécrite (éditeur, souligné, liens,
   confirmation, collage, bouton « avec ses marques », limites).
8. **Recensement** des 51 `<textarea>` (`git grep -n '<textarea' -- src`) écrit au journal de cette fiche, fichier et ligne,
   sans aucun changement de ces zones. Aucun essai ne fige ce nombre (d'autres chantiers en ajoutent).

## Fichiers attribués (seuls modifiables)

- `src/core/domain/rich-text-links.ts`
- `src/renderer/components/rich-editor/**`
- `tests/unit/editeur-*.test.ts`
- `tests/unit-web/editeur-*.test.ts`
- `tests/integration/editeur-*.test.ts`
- `tests/e2e/editeur-*.spec.ts`
- `tests/fixtures/editeur/**`
- `docs/chantiers/EDITEUR-RICHE-CONSTRUCTION.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `docs/DEPENDENCIES.md` : une ligne au tableau « Autres composants » (l. 107 et suivantes) et un paragraphe de revue de
  Lexical (version exacte, paquets importés, fermeture et licences lues, empreintes, `yjs` non regroupé, `Lexical.dev` absent
  du paquet construit, aucune requête réseau, cadence 0.x). Aucune ligne existante modifiée.

## Passages bornés

Fichiers de T7c (chantier T7-LISTES-A-COCHER, **clos** : la coordination accorde ces passages) :

- `src/core/domain/rich-text.ts` — **étape 4 seulement**.
  - Type `RichSpan` (l. 12) : deux genres de plus, `'u'` (souligné) et `'link'` (avec `href`, adresse normalisée).
  - `parseSpans` (l. 30-71) : lecture de `++…++` et de `[texte](adresse)`, l'adresse jugée par `rich-text-links.ts` ; une
    adresse refusée laisse **tout** le passage en texte. Garanties de l'en-tête gardées : structure plate, marque non
    fermée = texte, temps linéaire.
  - En-tête (l. 1-10) : la phrase « jamais un lien » devient « jamais un lien hors des adresses sûres » ; rien d'autre.
  - `renderPlain` (l. 122-132) : le texte d'un lien sans son adresse, le souligné sans `++`.
  - Inchangés : `normalizeRichText`, `parseRichText` (règles de blocs), `MAX_RICH_BLOCKS`.
- `src/renderer/features/projects/RichText.tsx` — étape 4 et 5 : `Spans` (l. 8-14) rend `u` par `<u>` et `link` par le
  composant de lien de `components/rich-editor/` ; une ligne d'import ; une ligne d'import de la feuille de style du dossier
  `rich-editor`. Jamais `<a`, jamais `href`.
- `src/renderer/features/projects/DescriptionField.tsx` — étape 3 : la branche modifiable (l. 61-100) rend l'éditeur de
  `components/rich-editor/` par défaut, et la zone de texte actuelle (barre et aperçu compris, inchangés) derrière le
  bouton « Modifier le texte avec ses marques ». La branche lecture seule (l. 58-60) et les propriétés du composant
  (l. 23-41) **ne changent pas** : `ItemEditor.tsx` n'est pas touché. Étape 4 : le geste « Souligné » dans `GESTURES`.
- `src/renderer/features/projects/rich-text-text.ts` — `RICH_HINT` (l. 14) réécrit (il dit aujourd'hui « ni lien
  cliquable ») ; `RichGesture` (l. 17) reçoit `'underline'` ; `MARKS` (l. 24, son type `Record<'bold' | 'italic', string>`
  compris) reçoit `underline: '++'` ; la condition de `applyGesture` (l. 30) inclut `'underline'` ; des constantes
  nouvelles pour la zone « avec ses marques » (libellé « Souligné »). Aucune autre ligne. Les libellés de l'éditeur
  vivent dans `rich-editor/` ou lui sont passés en propriétés : `components/` n'importe jamais `features/`.
- `tests/unit-web/t7-description-ecrans.test.ts` — seulement le bloc `it('garde les repères du champ…')` (l. 32-42) :
  élément qui porte l'`id`, libellés de la barre, phrase d'aide. Les autres blocs restent verts sans changement.
- `tests/e2e/t7-description.spec.ts` — seulement les lignes qui remplissent ou lisent la zone `#item-f-description`
  (l. 53-62, 96, 109, 118-129) : passer d'abord par « Modifier le texte avec ses marques », ou lire la zone de l'éditeur,
  pour garder le sens du parcours. Les attentes sur le texte enregistré ne changent pas. Accordé d'avance : seulement
  l'adaptation du geste.
- `tests/e2e/ia-anon-etape3.spec.ts` (IA-ANON, clos) — l. 118-123 seulement : lecture du champ `#item-f-description`
  (`toHaveValue`) adaptée à l'éditeur ; la marque « Rempli par l'assistant » et ses attentes ne changent pas. Accordé
  d'avance : seulement l'adaptation du geste.
- `tests/unit/t7-texte-riche.test.ts`, `t7-texte-riche-balayage.test.ts`, `tests/integration/t7-texte-riche-voyage.test.ts` :
  **aucun passage** ; ils doivent rester verts. S'ils rougissent, écris une demande. N'écris ni `<a ` ni `innerHTML`
  dans les fichiers que balaie `t7-texte-riche-balayage.test.ts`, **même en commentaire**.

Demande EDITEUR-D1 **accordée** (CH-129), étape 5. **Par exception à la règle `src/main/**` des « Règles de la session »**,
ces fichiers d'autres zones (COORD) sont permis, pour ce seul changement :

- `src/core/contracts/api/shell.ts` : une entrée `'shell.openExternal': z.strictObject({ url: z.string().min(1).max(2048) })`
  dans `shellParams`, et son résultat `{ opened: boolean }` dans le type des résultats. Rien d'autre.
- `src/main/shell-handlers.ts` : un gestionnaire `'shell.openExternal'` placé après `shell.openPath` (l. 111-124), et une
  fonction exportée et essayable `confirmOpenExternal(dialogs, window, href)` sur le modèle de `chooseSaveTarget`
  (l. 34-62 : `showMessageBox`, `defaultId` et `cancelId` sur « Ne pas ouvrir », `noLink`). Le gestionnaire rejuge l'adresse
  par `rich-text-links.ts`, refuse si une confirmation est déjà ouverte, confirme, puis appelle
  `shell.openExternal` avec **la forme normalisée qu'il a lui-même calculée**. **Aucun autre fichier de `src/main`.**
- `src/backend/modules/shell/index.ts` : une ligne `'shell.openExternal': unsupported` (comme l. 17-32).
- `src/core/access/catalog.ts` : un bloc commenté « EDITEUR » juste après l. 187, une entrée
  `'shell.openExternal': always('Ouvrir un lien dans le navigateur ou la messagerie du poste', 'workspace', POSTE)`. Aucun
  groupe nouveau.
- `tests/unit/access.test.ts` l. 165-178 : plafond des méthodes « toujours permises » = valeur lue à l'intégration + 1, et
  sa ligne de commentaire (« EDITEUR : `shell.openExternal`… »).
- Journal § 8 de `docs/CONTRACTS.md` et note à `docs/securite/SEC01_MODELE_MENACES.md` (surface nouvelle « adresse
  extérieure ouverte ») : **ne les modifie pas**. Écris le texte proposé au journal de cette fiche ; l'orchestrateur le verse.
- Le préload ne change pas (générique, `src/preload/preload.ts` l. 14-15).

Fichier partagé hors ajout :

- `docs/guide/04-projets-vues.md` — seulement la section « Description d'une carte » (l. 461-482, jusqu'avant « La case
  « Terminé » d'une carte »), réécrite. Les sections voisines (« Le Gantt » de BAO-3, autres) ne sont pas touchées.

Zone COORD (lignes nommées ; la coordination les fusionne à la main, comme BAO-6 et BAO-3 à D-256) :

- `package.json` : une ligne par paquet de l'étape 1 dans `devDependencies`, version exacte `0.53.0`, sans `^` ni `~`. Rien
  dans `dependencies` (règle de D-226, essai `paquet-sans-dependance-execution`).
- `package-lock.json` : seulement ce que `npm install --save-dev --save-exact` écrit pour ces paquets. Conflit attendu avec
  tout chantier de la vague qui ajoute un paquet : l'orchestrateur régénère le verrou à l'intégration.
- `scripts/licences-lib.mjs` : ajouter les noms des paquets importés dans le tableau `SHIPPED` (l. 13), rien d'autre.
- `scripts/dependency-scopes.mjs` : une ligne de commentaire et une entrée par paquet importé à la fin de `SCOPED_EXTERNAL`
  (avant `];`, l. 32), permise seulement sous `renderer/components/rich-editor/`. Les sous-chemins de `@lexical/react`
  (`@lexical/react/LexicalComposer`…) sont décrits par l'expression de l'entrée.
- `src/renderer/components/icons.tsx`, seulement si une icône manque : des lignes d'export nommées nouvelles.

## Règles de la session (communes aux chantiers de D-258)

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

## Précisions du moment A pour EDITEUR

**À lire d'abord**

- L'étude **en entier** : `docs/conception/EDITEUR_RICHE_2026-11-18.md` (§ 1.1, § 2, § 3.2, § 4, § 5, § 6 lignes E0 à E2,
  § 7) et sa fiche `docs/chantiers/BAO-20-EDITEUR-RICHE.md`. Ne refais pas ses mesures ; cite-les.
- Décision P6 de T7 : `docs/chantiers/T7-LISTES-A-COCHER.md` l. 22, 111, 218 (D-109). Le propriétaire n'y revient que pour
  le souligné et les liens.
- [V] `@lexical/link@0.53.0` dépend de `lexical`, `@lexical/a11y`, `@lexical/html`, `@lexical/utils`, `@lexical/internal`,
  `@lexical/extension` (`npm view`, 2026-11-19). `@lexical/html` entre donc dans la fermeture : il est **regroupé
  peut-être, jamais importé** par le code du produit. Vérifie ce que Vite regroupe réellement.

**Réutiliser l'existant (règle CH-12)**

- Grammaire : `parseRichText` (`src/core/domain/rich-text.ts` l. 78) est **la seule** grammaire. La conversion lit ses blocs
  et écrit les mêmes marques. Aucune seconde grammaire dans `rich-editor/`.
- Rendu en lecture : `RichText.tsx`. L'éditeur ne rend pas la lecture seule.
- Gestes de la zone « avec ses marques » : `applyGesture` (`rich-text-text.ts` l. 27-41), étendu par passage.
- Confirmation : modèle de `chooseSaveTarget` (`src/main/shell-handlers.ts` l. 34-62 : `showMessageBox`, bouton sûr par
  défaut `defaultId`/`cancelId`, textes en français), pour `confirmOpenExternal`. Dans l'écran, `Modal`
  (`components/ui.tsx` l. 196) pour la petite fenêtre qui demande l'adresse d'un lien : importé, jamais modifié.
- Adresse : `new URL` est permis dans le noyau (`src/core/providers/endpoint.ts` l. 38 le fait déjà).
- Ctrl+K est libre dans l'éditeur : la recherche globale ne le prend pas dans une zone `contenteditable`
  (`src/renderer/features/search/use-search.ts` l. 216-218, 226-230). Ne modifie pas ce fichier.
- Thème : jetons de `src/renderer/styles.css` seulement (clair et sombre) ; aucune ligne de `styles.css` ni de
  `features/projects/rich-text.css` n'est modifiée ; la feuille de l'éditeur vit dans `rich-editor/`.
- Chargement à la demande, comme la vue Gantt (`PlanningSwitch.tsx`, `lazy(() => import(...))`), prouvé par e2e ; poids
  mesuré au journal (JavaScript compressé ajouté au premier chargement et au morceau de l'éditeur).

**Grammaire du souligné et des liens (décidée par la coordination au moment A)**

- Règles communes, décidées :
  - une suite de `+` d'une longueur **autre que 2** n'est jamais une marque (`+++a+++` reste du texte) ;
  - la **première marque ouvrante, de gauche à droite**, l'emporte ; son contenu est du **texte brut**
    (`**[a](https://x)**` = du gras qui montre le lien écrit, sans lien) ;
  - un drapeau « introuvable » pour `[` (fermeture `](…)` absente), comme `strongGone` (`rich-text.ts` l. 33) : temps
    linéaire.

- **Souligné : `++texte++`.**
  - Le signe `+` n'est pas une marque de T7c. `++` s'écrit au clavier et se lit sans l'application (même convention que
    l'extension « insertion » de plusieurs outils Markdown).
  - Écarté : `__texte__`. Le `_` sert dans les noms de fichiers (`__init__.py`, `nom_de_fichier`), et surtout il est dans la
    classe des signes qui empêchent de reconnaître un nom à l'export anonymisé (`src/backend/modules/backup/anonymize.ts`
    l. 324 et 327 : `_` exclu avant et après). `__Jean Dupont__` **ne serait pas anonymisé** ; `++Jean Dupont++` l'est
    (`+` n'est pas dans la classe) [V lecture].
  - Écarté : `~~` (barré en Markdown, confusion) ; `<u>` (HTML, contraire à P6).
  - Collision à éviter : `C++`, `i++`. Règle : `++` n'ouvre que s'il n'est **pas précédé** d'une lettre ou d'un
    chiffre et s'il est suivi d'un signe non blanc ; il ne ferme que s'il est précédé d'un signe non blanc et **pas suivi**
    d'une lettre ou d'un chiffre. Essais : `C++ et C++` reste du texte ; `i++ ; j++` aussi.
  - Comme `**` : non vide, non fermé = texte, aucune imbrication, dans une ligne ou un paragraphe.
- **Lien : `[texte](adresse)`.**
  - Forme connue (Markdown, Trello, GitHub), lisible dans un CSV ou un document produit. Les signes `[`, `]`, `(`, `)` ne
    sont pas des marques de T7c.
  - Texte : non vide, sur une ligne, sans `]` ; texte brut (aucune marque interprétée dedans).
  - Adresse : sans blanc, sans `(`, `)`, `<`, `>`, `"`, accent grave, caractère de contrôle ; 2 048 signes au plus ;
    acceptée seulement si `rich-text-links.ts` la dit sûre. Sinon **tout** le passage reste du texte.
  - Une adresse nue (`https://exemple.fr` seul) **reste du texte** : aucun lien automatique. Les textes existants ne
    changent pas d'aspect, sauf ceux qui contiennent déjà `[x](https://…)` (voulu).
  - L'éditeur écrit l'adresse normalisée et code `(` et `)` en `%28` et `%29` (sinon le lien se casserait à la relecture).
- **Adresses sûres (`rich-text-links.ts`)** — règle décidée :
  - la chaîne **brute** est jugée **avant** `new URL` : refus si elle contient `\`, un blanc, un caractère de `CONTROLS`
    (`rich-text.ts` l. 22), ou dépasse 2 048 signes ;
  - `https:` : la chaîne doit commencer par `https://` exactement (casse ignorée) ; puis `new URL`, `protocol === 'https:'`,
    hôte non vide, `username` et `password` vides (`https://banque.fr@autre.fr` refusé : usurpation) ;
  - `http:` (réponse du propriétaire, D-258) : mêmes contrôles avec `http://` exact et `protocol === 'http:'` ; la confirmation
    ajoute « adresse non chiffrée » ;
  - `mailto:` : expression stricte sur la chaîne brute `^mailto:[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$` (ni `%`,
    `?`, `,`, `;`, `&`) ;
  - tout le reste refusé : `javascript:`, `file:`, `data:`, `vbscript:`, `blob:`, `about:`, `ftp:`,
    `smb:`, `//hôte`, adresse relative ;
  - forme normalisée = `URL.href` (un nom de domaine accentué devient `xn--…` : protection contre les lettres sosies). Le
    processus principal n'ouvre que la forme normalisée **qu'il a lui-même calculée**.
  - Table d'essais obligatoire (dans `editeur-liens-surs.test.ts` **et** dans l'essai du gestionnaire de `src/main`), en
    plus des refus ci-dessus : `https:\\x`, `https:/x`, `https:x`, `ht\ttps://x`, ` https://x`, `HTTPS://X`,
    `https://a%40b@c`, `https://@b.fr`, `https://é.fr` (→ `xn--`), `https://0x7f.1`, `https://%65x.fr`,
    `mailto:a@b.fr?body=x`, `mailto:a@b.fr%3Fsubject=x`, `MAILTO:a@b.fr`, `mailto:a@b.fr,c@d.fr`. Chaque attente
    (refus, ou forme normalisée exacte) est écrite à la main.
- **Une marque par passage** (structure plate de T7c) : appliquer un format retire les autres sur la sélection. Si des
  nœuds en portent plusieurs (cas imprévu), la conversion garde, dans l'ordre, lien, gras, italique, souligné ; essai.
- **Pas d'échappement** (question 6 de l'étude) : `**a**` ou `++a++` tapés comme texte redeviennent une marque à la
  relecture. Dis-le au guide. Tu peux, en option, transformer la frappe de `**a**` en gras (sans `@lexical/markdown`).

**Éditeur Lexical : pièges et gardes (sécurité, niveau 3)**

- Nœuds déclarés : paragraphe, texte, saut de ligne, titre (niveau 2 seulement, écrit `## `), liste et élément de liste, et
  lien (étape 4). Aucun autre (citation, code, tableau, image, nœud décoré).
- **Formats** : un gestionnaire de `FORMAT_TEXT_COMMAND` à la priorité la plus haute refuse tout format hors grammaire
  (étape 3 : tout sauf `bold` et `italic` ; étape 4 : plus `underline`). Ctrl+U, `formatUnderline` venu de `beforeinput`
  et les autres chemins passent tous par cette commande : vérifie-le par e2e.
- **Collage et dépôt** : gestionnaires de `PASTE_COMMAND` et `DROP_COMMAND` à la priorité la plus haute. Ils lisent
  **seulement** `text/plain`, jamais `text/html` ni `application/x-lexical-editor` (le format interne de Lexical, qu'il lit
  avant tout le reste). Le texte collé passe par la même lecture que E1 (`parseRichText` → nœuds) : ce qui est vu est ce
  qui sera stocké. Aucun `DOMParser`, aucun `$generateNodesFromDOM`.
- **Insertion** : gestionnaire de `CONTROLLED_TEXT_INSERTION_COMMAND` à la priorité la plus haute : un `InputEvent`
  n'apporte que `text/plain` (ou `event.data`), y compris le remplacement par le correcteur (`insertReplacementText`).
- **Transformations de nœud (défense en profondeur)** : `TextNode` → retire tout bit de format hors grammaire, `style`,
  `mode`, `detail` ; éléments → format (alignement), retrait et direction remis à zéro ; `FORMAT_ELEMENT_COMMAND` refusée.
- **Copier, couper** : `COPY_COMMAND` et `CUT_COMMAND` n'écrivent que `text/plain`, le texte avec ses marques, jamais
  `text/html` ni `application/x-lexical-editor`.
- **Vérifie ces chemins sur le code de Lexical 0.53.0 avant de coder** (quelles commandes portent réellement le collage,
  le dépôt, `beforeinput` et la copie) ; écris au journal ce que tu as lu.
- **Liens dans l'éditeur** : le nœud de lien de `@lexical/link` pose `href` dans le DOM. Remplace-le (nœud propre qui
  n'écrit pas `href`, ou garde prouvée) ; un clic dans l'éditeur n'ouvre rien. Toute création de nœud de lien passe par
  `rich-text-links.ts` ; une transformation de nœud défait tout lien dont l'adresse n'est pas sûre (défense en profondeur).
  N'emploie pas la création de lien au collage de `LinkPlugin` ni `AutoLinkPlugin`.
- **Indentation** : Tab sort de la zone (aucun greffon d'indentation) ; la commande d'indentation est refusée (pas de liste
  dans une liste).
- **Rien n'est écrit à l'ouverture** : `onChange` n'est appelé qu'après un **changement de contenu fait par la
  personne** (pas sur la comparaison du texte sérialisé avec le texte stocké). Une mise à jour de sélection seule
  n'appelle rien. Fiche ouverte puis fermée → aucune écriture, aucune garde de sortie (e2e).
- **Valeur venue de l'extérieur** : quand `value` diffère du dernier texte écrit par l'éditeur, l'éditeur se recharge sans
  appeler `onChange` et sans entrer dans l'historique d'annulation. La bascule entre les deux modes n'écrit rien.
- Accessibilité : la zone porte `id` (repris de `FormField`, l'erreur de champ y met le focus), `aria-labelledby`,
  `aria-describedby`, `aria-invalid` (l'étude, § 5.1, cite les propriétés acceptées) ; barre `role="toolbar"`, un seul arrêt
  de tabulation, flèches, `aria-pressed` selon la sélection ; libellés « Gras », « Italique », « Souligné », « Titre »,
  « Liste à puces », « Liste numérotée », « Lien », « Modifier le texte avec ses marques ». Pas d'axe-core : ne l'ajoute
  pas ; prouve les attributs par e2e ou `unit-web`.
- Aucun `innerHTML`, `dangerouslySetInnerHTML`, `insertAdjacentHTML`, `outerHTML`, `document.write` : essai de balayage
  propre `tests/unit/editeur-balayage.test.ts` sur `rich-editor/**` et `rich-text-links.ts` (même forme que
  `t7-texte-riche-balayage.test.ts` l. 17), plus l'absence d'import de `@lexical/markdown`, `@lexical/html`,
  `@lexical/yjs`, `@lexical/clipboard` et de lecture de `text/html`.
- La configuration `unit-web` n'a pas de DOM (rendu statique `renderToStaticMarkup`) et n'inclut pas `.test.tsx` (constat de
  BAO-3) : le comportement de l'éditeur se prouve par e2e ; la conversion, par `createEditor` sans DOM dans `tests/unit`.

**Ouverture d'une adresse : ce qui existe [V]**

- **Aucun `shell.openExternal`** dans `src/`. Le contrat `shell` (`src/core/contracts/api/shell.ts` l. 57-103) n'a que
  `openPath` pour ouvrir quelque chose, borné aux fichiers de l'espace (`src/main/shell-handlers.ts` l. 111-124).
- Protections de la fenêtre (`src/main/main.ts` l. 296-306) : `setWindowOpenHandler` → `deny` ; `will-navigate`,
  `will-redirect`, `will-frame-navigate` refusés hors de l'origine de confiance ; `sandbox`, `contextIsolation`,
  `nodeIntegration: false` (l. 279-291) ; politique de contenu (`src/renderer/index.html` l. 7). Un `<a href>` dans l'écran
  n'ouvrirait donc rien : ni navigation, ni fenêtre. Il faut une méthode du processus principal.
- Le préload est générique (`src/preload/preload.ts` l. 14-15, `invoke(method, params)`) : **aucun changement de préload**.
- Demande voisine toujours ouverte : **M365-D1** (`docs/chantiers/CONN-M365-OUTLOOK.md` l. 88-98) : ouvrir l'adresse
  d'autorisation de Microsoft, hôtes en liste fermée, `https` seulement ; interface `setOAuthBrowser` jamais appelée
  (`src/backend/modules/connectors/oauth-browser.ts` l. 1-30). Ne la touche pas ; la coordination peut servir les deux
  besoins par un même gestionnaire.
- `shell.*` est une méthode du poste (`STATION_METHOD_PATTERNS`, `src/core/contracts/capture.ts` l. 55) : jamais
  journalisée, hors des inventaires de réplication. L'adresse ouverte n'est donc écrite nulle part.
- **EDITEUR-D1 est accordée (CH-129)** : voir le passage borné « Demande EDITEUR-D1 ». La confirmation est **dans le
  processus principal** (décidé) : elle tient même si l'écran est compromis ; l'écran n'ajoute aucune seconde fenêtre.
  Textes de `confirmOpenExternal` : `title` « Ouvrir un lien », `message` = l'hôte seul (« Ouvrir exemple.fr ? ») ou
  l'adresse de courriel, `detail` = l'adresse complète normalisée et « Ce lien ouvre votre navigateur » (ou « votre
  messagerie »), boutons « Ouvrir » et « Ne pas ouvrir ».
- L'écran ne fait **aucun appel « pour voir »** : il appelle `shell.openExternal` seulement au clic de la personne ; en
  équipe, il passe par `permissionFor` / `callIfAllowed` (`src/renderer/components/permissions.ts` l. 72-87).
- Texte proposé, à écrire au journal de cette fiche pour l'orchestrateur : une ligne du journal § 8 de `docs/CONTRACTS.md`
  (méthode `shell.openExternal` ajoutée, paramètres, résultat, confirmation par le processus principal) et une note pour
  `docs/securite/SEC01_MODELE_MENACES.md` (surface « adresse extérieure ouverte », règle unique, confirmation dans le
  processus principal, une seule à la fois).

**Effets (à traiter ou à demander)**

- **Stockage, réplication, fichier signé** : aucun changement. La description reste dans `items.fields`
  (`recovery-fields.ts` l. 113 et 115 : `fields.*`, dernier qui écrit l'emporte par champ). Essai de voyage nouveau (étape 6).
- **Recherche** (`src/backend/modules/search/service.ts` l. 209) : le texte est lu avec ses marques. `++` et `[…](…)`
  apparaissent dans l'extrait de 120 signes ; un mot coupé par `++` n'est pas trouvé ; l'adresse d'un lien est cherchable.
  Le filtre du tableau fait de même (`src/renderer/features/projects/views/kanban-filter.ts` l. 106). **Demande** (E5, hors mission) : chercher dans
  `renderPlain`. Aucun changement ici.
- **Exports de vue** (proposition 5 de l'étude) : marques gardées. CSV : une description qui commence par `++` reçoit
  l'apostrophe de protection (`src/core/domain/csv.ts` l. 14-15) ; classeur et PDF coupés à 32 767 signes
  (`documents/export-view.ts` l. 100-107). Documents produits : marques en texte (`src/core/documents/wordml.ts` l. 139-148,
  `src/core/documents/odf.ts` l. 170-199). Le lien n'est **pas** rendu cliquable dans un document (hors mission).
- **Anonymisation de l'export** (`src/backend/modules/backup/anonymize.ts` l. 320-330, zone SAV, actif) : ne le modifie
  pas. Deux limites à écrire en **demande** : nom coupé par une marque (`++Jean++ Dupont`, `**Jean** Dupont`) ; adresse de
  courriel d'un lien `mailto:` gardée en clair (`[Jean Dupont](mailto:jean.dupont@…)`). La demande va à
  **SAV-ANON-COURRIELS (CH-130)**, même famille que les adresses des destinataires. L'essai de l'étape 6 **constate** ; il ne fige pas la fuite comme voulue (l'attente est écrite
  « limite connue », pour être retournée quand SAV corrigera).
- **IA** : la description ne part que si la classe `project.long-text` est cochée (`core/providers/data-classes.ts`) ; le
  masquage d'IA-ANON reconnaît le courriel d'un `mailto:` (`src/core/providers/anonymize.ts` l. 109, `EMAIL`). Aucun
  changement ; une ligne d'essai le constate.
- **Document de l'invité** : la description n'est pas dans le document d'une réunion (`guestMeetingDocumentSchema`,
  `core/contracts/api/meetings.ts` l. 607-631) ; un invité qui lit une carte (`items.get`) voit le rendu de `RichText.tsx`,
  liens compris, avec la même confirmation. Rien d'autre.
- **Communications** : second découpage de marques (`core/communications/render.ts` l. 89-119) ; ni souligné ni lien n'y
  sont ajoutés (hors mission).
- **Champs « Lien »** des méthodes (type `url`, `src/core/domain/fields.ts` l. 36, qui permet aussi `http:` et `file:`) :
  hors mission ; ils restent du texte saisi. Ne leur applique pas la règle nouvelle.

**Inventaires et listes figées**

- Aucune table, aucune migration, aucun module nouveau. Rien à ajouter dans :
  - `src/backend/modules/sync/recovery-fields.ts`, `tests/integration/recovery-fields-inventory.test.ts`,
    `tests/integration/f3b-garde-inventaire.test.ts` (`shell.*` est une méthode du poste) ;
  - `tests/unit/migrations-frozen.test.ts` ; `tests/integration/connectors-portees.test.ts` ;
  - `tests/unit/presets-sans-assistant.test.ts` (aucun assistant touché) ;
  - `src/backend/modules/backup/anonymize.ts` (aucune table nouvelle).
- Catalogue des droits : seulement par le passage EDITEUR-D1 (bloc commenté « EDITEUR », aucun groupe).
- Essais d'autres zones à rejouer (un rouge légitime → demande ; l'orchestrateur adapte) :
  - `tests/unit/licences-lib.test.ts` (cohérence `SCOPED_EXTERNAL` / `SHIPPED`), `tests/unit/paquet-sans-dependance-execution.test.ts`,
    `tests/unit/bundle-net.test.ts`, `tests/unit/b1-portee-pdfjs.test.ts`, `tests/unit/bao3-garde-licence.test.ts` (verrou) ;
  - `tests/unit/access.test.ts` : adapté par toi au passage EDITEUR-D1 (plafond + 1) ; l'orchestrateur recale la valeur à
    l'intégration ;
  - essais de mots : `tests/unit-web/e-methode-mots.test.ts`, `aud-1-mots`, `aud-8-mots`, et l'e2e `guide-captures.spec.ts`
    si la section du guide a une capture ;
  - e2e de la fiche d'une carte et du tableau : `t7-description.spec.ts` (après passage) et ceux qui ouvrent la fiche d'une
    carte et remplissent sa description : `ia-anon-etape3.spec.ts` (passage accordé, l. 118-123).
- Fin : `node scripts/controle/check-overlaps.mjs --statique --chantier EDITEUR`.

**Chevauchements de la vague (D-258)**

- SAV-ANON-COURRIELS (export anonymisé, zone SAV) : même famille de fuite (adresses de courriel). Aucun fichier commun :
  tes constats vont en demande, jamais dans `anonymize.ts`.
- IA-REF (champ « référence » rempli par l'assistant) : aucun fichier commun. Si l'assistant remplit une description, le lien
  qu'il écrit passe par la même règle et la même confirmation.
- GANTT-LIENS : le mot « lien » désigne là un lien entre éléments. Nomme tes symboles sans ambiguïté (`RichLink`,
  `richLink…`, « lien vers une adresse ») ; section du guide différente.
- SCHEMAS, SONDAGES : conflit possible seulement sur `package.json`, le verrou, `SHIPPED`, `SCOPED_EXTERNAL` et
  `docs/DEPENDENCIES.md` s'ils ajoutent un paquet. Le recensement des `<textarea>` ne fige rien.

## Relance D-267 (moment A, ORCH)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Arbre lu : `2b85a2cd`. Rien n'est construit ici. **Niveau 2,
essai seul** (aucun changement du produit). Source : D-266, « `editeur-description` (bouton « Souligné ») instable sous charge, à
rendre robuste ». *(Orchestrateur, moment A, D-267.)*

**UC** : UC-16 (preuve de l'éditeur de description) ; aucun UC clos. *(Orchestrateur, moment A, D-267.)*

**Ce qui est demandé (vérifié sur `2b85a2cd`)**

- `tests/e2e/editeur-description.spec.ts` l. 491-522 (essai « relance 1 : ce qui est vu est ce qui est stocké ») : après une
  sélection faite au clavier (`Shift+ArrowLeft`, l. 502 et 511), le Ctrl+U part (l. 503, 512, 518, 520) sans attendre que
  l'éditeur ait pris cette sélection ; puis le souligné est lu **une fois** (`expect(await underlined())`, l. 504, 513, 522). Une quatrième lecture unique, l. 543, est hors de la plage citée : la session la traite de même (même essai), et l'écrit au journal.
  *(Orchestrateur, moment A, D-267.)*
- Avant chaque Ctrl+U, attendre que la sélection de l'éditeur soit celle voulue (`expect.poll` sur le texte sélectionné, par exemple
  `window.getSelection()?.toString()`, égal à « union », puis à `'mot '`, **avec son espace finale** : les l. 510-511 (trois `ArrowLeft` puis quatre `Shift+ArrowLeft`
  dans « réunion mot fin ») sélectionnent « mot » suivi de l'espace, comme le dit le commentaire l. 507 ; l'essai prouve justement
  que seul « mot » est souligné). *(Orchestrateur, moment A, D-267.)*
- Remplacer les lectures uniques `expect(await underlined())` par `expect.poll(underlined).toEqual([...])`. *(Orchestrateur, moment A, D-267.)*
- Pour l. 504 (attendu `[]`), une attente qui réussit tout de suite ne prouve rien, et `aria-pressed="false"` (l. 505) n'est pas une
  preuve que le Ctrl+U a été traité : la preuve est portée par l'attente de la l. 513 (`['mot']`, qui exclut « union » : un Ctrl+U
  tardif sur « union » la ferait échouer), ou par une marque réellement produite par le Ctrl+U, si la session en trouve une.
  *(Orchestrateur, moment A, D-267.)*
- Ce sont des **attentes d'état**, pas des retentatives : ni `retries`, ni délai fixe, ni second Ctrl+U. *(Orchestrateur, moment A, D-267.)*

**Fichiers attribués** : `tests/e2e/editeur-description.spec.ts` (l. 491-543 seulement, essai « relance 1 ») et cette fiche. Aucun fichier du produit,
aucun passage borné. *(Orchestrateur, moment A, D-267.)*

**Essais attendus**

- Rejouer l'e2e seul (deux passes) puis **sous charge** (pendant un autre e2e ou une construction, trois passes) : vert à chaque fois.
  *(Orchestrateur, moment A, D-267.)*
- **Mutations (au moins trois)**, pour montrer que l'essai garde sa force : (1) Ctrl+U sur « union » qui souligne (essai rouge) ;
  (2) « mot » souligné avec son espace finale ; (3) frappe soulignée qui perd l'espace entre « deux » et « mots » — chacune faite
  dans le produit, une à la fois, constatée rouge, puis remise. *(Orchestrateur, moment A, D-267.)*

**Règles de la session (D-267)** *(Orchestrateur, moment A, D-267.)*

- Aucune dépendance nouvelle.
- Le produit ne lit jamais une variable d'environnement d'essai.
- Ni tolérance ni retentative dans les essais.
- Onglets d'un projet dans les e2e : seulement par `ongletProjet` / `ongletsProjet` (`docs/DEVELOPMENT.md`).
- Un seul titulaire par contrat.
- Pas de seconde implémentation d'une aide partagée (CH-12).
- `.github/`, `docs/DECISIONS.md`, `docs/STATUS.md` et le registre jamais touchés.
- Pas de `git stash`.
- Un seul vitest à la fois.
- e2e seulement par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`, après `node scripts/build.mjs`.

**Chevauchements** : aucun (fichier du chantier). *(Orchestrateur, moment A, D-267.)*

## Relance D-268 (moment A, ORCH) : relance 3

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Arbre lu : `2e4d14ff` (relance 2 intégrée). Rien n'est construit
ici. **Niveau 2, essais seuls** (aucun changement du produit). *(Orchestrateur, moment A, D-268.)*

**UC** : UC-16 (preuve de l'éditeur de description) ; aucun UC clos. *(Orchestrateur, moment A, D-268.)*

**Ce qui est demandé (vérifié sur `2e4d14ff`)** : deux règles de `$fitSelectionFormat` (`src/renderer/components/rich-editor/guards.ts`
l. 119-129), ajoutée par la relance 2, n'ont pas d'essai. *(Orchestrateur, moment A, D-268.)*

1. **Bords vides exclus** (l. 124-125) : un nœud dont la sélection ne couvre que la fin (début de la sélection à la fin du nœud)
   ou que le début (fin de la sélection au rang 0) ne compte pas. Essai : texte « ++ab++cd », sélection qui commence juste après
   « b » (fin du nœud souligné) et couvre « cd » : « Souligné » **non** enfoncé, et la frappe qui remplace la sélection n'est pas
   soulignée. Cas miroir pour l. 125 : sélection de « ab » qui finit au rang 0 du nœud suivant : « Souligné » enfoncé.
   *(Orchestrateur, moment A, D-268.)*
2. **Intersection des formats** (l. 127) : sur « **gras** normal », sélection de tout le texte : « Gras » **non** enfoncé ; sur
   « **gras** » seul : enfoncé. *(Orchestrateur, moment A, D-268.)*

- Où : dans les fichiers du chantier, au choix de la session (`tests/e2e/editeur-description.spec.ts`, ou `tests/unit-web/editeur-*.test.ts`
  si l'éditeur s'y monte réellement) ; attentes d'état seulement (`expect.poll` sur la sélection prise, puis sur `aria-pressed`),
  comme la relance 1. *(Orchestrateur, moment A, D-268.)*
- **Mutations (au moins deux, faites dans le produit, une à la fois, remises)** : (1) condition l. 124 retirée ; (2) condition l. 125
  retirée ; (3) `&` remplacé par `|` l. 127. Chacune constatée rouge. *(Orchestrateur, moment A, D-268.)*

**Fichiers attribués** : fichiers du chantier seulement (`tests/e2e/editeur-*.spec.ts`, `tests/unit-web/editeur-*.test.ts`, cette
fiche) ; aucun passage borné ; `guards.ts` n'est touché que le temps d'une mutation. *(Orchestrateur, moment A, D-268.)*

**Chevauchements** : aucun. *(Orchestrateur, moment A, D-268.)*

**Règles de la session (D-268)** *(Orchestrateur, moment A, D-268.)*

- Aucune dépendance nouvelle.
- Le produit ne lit jamais une variable d'environnement d'essai.
- Ni tolérance ni retentative dans les essais.
- Onglets d'un projet dans les e2e : seulement par `ongletProjet` / `ongletsProjet` (`docs/DEVELOPMENT.md`).
- Un seul titulaire par contrat.
- Pas de seconde implémentation d'une aide partagée (CH-12).
- `.github/`, `docs/DECISIONS.md`, `docs/STATUS.md` et le registre jamais touchés.
- Pas de `git stash`.
- Un seul vitest à la fois.
- e2e seulement par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`, après `node scripts/build.mjs`.

## Demandes au coordinateur

Écrites par la session du chantier le 2026-11-19 ; aucune n'est exécutée par elle.

1. **EDITEUR-D2 — `tests/e2e/forms.spec.ts` (zone d'un autre chantier, hors de mes passages) : rouge légitime.** Ce parcours
   rend la description obligatoire dans une section repliée d'une méthode tirée de `builtin.simple`, puis remplit
   `textarea[name="description"]` (l. 57, 66, 68). Depuis l'étape E2, la fiche s'ouvre sur l'éditeur riche : cette zone de
   texte n'existe plus que derrière « Modifier le texte avec ses marques ». Adaptation proposée (geste seulement, sens du
   parcours gardé), essayée à l'identique par mon propre parcours `tests/e2e/editeur-description.spec.ts` (« description
   obligatoire dans une section repliée ») :
   - l. 57 : `await expect(dialog.getByTestId('rich-editor-input')).toBeHidden();`
   - l. 66 : `await expect(dialog.getByTestId('rich-editor-input')).toBeVisible();`
   - l. 68 : `await dialog.getByTestId('rich-editor-input').fill('Ordre du jour et participants.');`
   **Second rouge légitime, même cause : `tests/e2e/w3-5-equipe-deux-postes.spec.ts` l. 338** (parcours 4, conflit sur un
   même champ) : `toHaveValue('Version du poste B')` sur `getByRole('textbox', { name: 'Description' })`, qui est maintenant
   la zone de l'éditeur (pas un champ de formulaire). Proposé : `toHaveText('Version du poste B')`. Le remplissage (l. 298,
   `fill`) marche tel quel. Ce parcours étant en série, ses 7 suivants ne sont pas joués tant que la ligne n'est pas adaptée.
   **Les deux adaptations ont été essayées sur des copies de travail, puis retirées** (fichiers rendus à leur état, `git
   checkout`) : `w3-5-equipe-deux-postes.spec.ts` et `forms.spec.ts` → 12 réussis, 0 échoué.
2. **EDITEUR-D3 — à SAV-ANON-COURRIELS (CH-130), export anonymisé (`src/backend/modules/backup/anonymize.ts`, non modifié).**
   Deux limites constatées par `tests/integration/editeur-anonymisation.test.ts` (attentes écrites « LIMITE CONNUE », à
   retourner à la correction) :
   - un nom **coupé par une marque** n'est pas remplacé : `++Jean++ Dupont` (comme `**Jean** Dupont` avant ce chantier) ;
   - l'**adresse de courriel d'un lien `mailto:`** reste en clair : `[Personne 1](mailto:jean.dupont@structure.example)` — le nom
     est remplacé, pas l'adresse. Même famille que les adresses des destinataires.
   Ce qui marche déjà (constaté) : `++Jean Dupont++`, `**Jean Dupont**` et `[Jean Dupont](https://…)` sont remplacés.
3. **EDITEUR-D4 — à la recherche (T10 ; tranche E5 de l'étude, hors mission).** La recherche globale et le filtre du tableau
   lisent la description **avec ses marques** (constat : `tests/integration/editeur-voyage.test.ts`, bloc « recherche ») :
   `++` et `[texte](adresse)` apparaissent dans l'extrait de 120 signes ; l'adresse d'un lien est cherchable ; un mot coupé par
   une marque (`**ré**union` ; corrigé en relance 1 : `ré++union++` n'est pas un souligné) n'est pas trouvé sous « réunion ». Proposé : chercher dans `renderPlain(texte)` (qui rend déjà
   le texte d'un lien sans son adresse et le souligné sans `++`). Aucun changement fait ici.
4. **EDITEUR-D5 — textes à verser par l'orchestrateur** (je ne modifie ni `docs/CONTRACTS.md` ni
   `docs/securite/SEC01_MODELE_MENACES.md`) : voir « Textes proposés » au journal.
5. **EDITEUR-D6 — écarts à la fiche, à confirmer ou à défaire par la coordination** (détail et raisons au journal, « Écarts ») :
   paquets adoptés (quatre au lieu de six ou sept : ni `@lexical/react`, ni `@lexical/link`) ; `![…](…)` reste du texte ; un
   « @ » dans la partie hôte d'une adresse est toujours refusé (`https://@b.fr` compris) ; l'`id` du champ est porté par
   l'enveloppe de la zone de saisie ; le titre se rend en `h3` ; message de la confirmation d'un courriel « Écrire à … ? » ;
   phrase de refus qui cite aussi `http://` ; ouverture d'un lien depuis la fenêtre « Lien » ; **aides ajoutées à
   `rich-text.ts` hors des lignes nommées par le passage** (`WORD`, `BLANK`, `signBefore`, `signAt`, `ADDRESS_STOP`,
   `underlineClose` ; en relance 1, le type importé `SafeRichLink` et la variable `addressLink` de `parseSpans`).
7. **EDITEUR-D8 — essai « relance 1 » : instable malgré les attentes d'état, cause probablement dans le produit (relance D-267).**
   Constats [V, sorties de cette session] : (a) après Ctrl+U sur « union » (sélection réellement prise), le bouton « Souligné »
   reste `aria-pressed="true"` alors que rien n'est souligné (échec constant dès que l'on attend la sélection de l'éditeur) ;
   (b) en rejouant, deux échecs différents, sans charge : Ctrl+U sur `'mot '` souligne « fin » au lieu de « mot » ; la frappe
   soulignée « deux mots » ne se souligne pas. Lecture [H] : l'éditeur relit la sélection du DOM à `selectionchange`, et le format
   « en attente » du curseur peut se perdre ou se poser sur une autre sélection si le clavier va plus vite. À examiner côté produit
   (hors de ma fiche, niveau 2 « essai seul »). Proposé : confier à un chantier produit l'état du format en attente.
   **Relance 2 (2026-11-23)** : cause trouvée dans `guards.ts` (format de la sélection laissé par la garde du souligné) et
   corrigée ; essai stable (10 à vide, 3 sous charge). Voir le journal du 2026-11-23. À clore par la coordination.

6. **EDITEUR-D7 — `tests/unit/access.test.ts`** : plafond des « toujours permises » passé de 85 à 86 (passage accordé) ; la
   valeur est à recaler à l'intégration si un autre chantier de la vague y touche.

## Questions au propriétaire

1. **[Répondu le 2026-11-19, D-258 : « Oui, avec un avertissement »]** Les adresses `http://` (sans « s »), fréquentes sur un
   intranet, deviennent des liens comme `https://` ; la confirmation posée par le processus principal ajoute « adresse non
   chiffrée » (dans `detail`, et le `message` garde l'hôte). Mêmes contrôles de la chaîne brute que pour `https://`
   (`http://` exact, casse ignorée, ni `\`, ni blanc, ni contrôle, 2 048 signes au plus, `username` et `password` vides).
   Essais : la table des adresses est rejouée avec `http://` ; la confirmation d'un lien `http://` montre l'avertissement,
   celle d'un lien `https://` ne le montre pas.

2. **[Ouvert, posé par la session du chantier le 2026-11-19]** **Où ouvre-t-on un lien d'une carte ?** Aujourd'hui, la fiche
   d'une carte modifiable s'ouvre sur l'éditeur, où un clic sur un lien n'ouvre rien (c'est voulu : on y écrit). Un lien
   s'ouvre donc par **Ctrl+K puis « Ouvrir le lien actuel »**, par le bouton « Voir la mise en forme » de la zone « avec ses
   marques », ou sur une carte supprimée (lecture seule). Faut-il en plus **afficher la description en lecture** (liens
   cliquables, avec la confirmation) quand on ouvre une fiche, et ne passer à l'éditeur qu'au clic sur « Modifier » ? Proposé :
   garder l'ouverture directe sur l'éditeur (une fiche sert d'abord à écrire) ; autre voie : lecture d'abord.
3. **[Ouvert]** **Une image écrite `![texte](adresse)` reste du texte**, sans lien (P6 : « ni image »). Proposé : oui. Autre
   voie : en faire un lien précédé d'un point d'exclamation (l'essai de T7c `t7-texte-riche.test.ts` devrait alors changer).

## Journal

2026-11-19 — fiche écrite au moment A (D-258).

2026-11-19 — fiche corrigée après la relecture indépendante du moment A (verdict « à corriger avant lancement ») :
grammaire décidée par la coordination, EDITEUR-D1 accordée (CH-129) en passage borné, collage et insertion (B2), règle des
adresses (B3), passages accordés d'avance (I1), valeur venue de l'extérieur (I2), confirmation (I3), `rich-text-text.ts`
(I4), pertes connues (I6), mineurs.
2026-11-19 — réponse du propriétaire « Oui, avec un avertissement » (liens `http://`) inscrite par la coordination (D-258).

### 2026-11-19 — session du chantier EDITEUR : étapes 1 à 8 livrées sur `claude/editeur-riche`

État de la fiche : **actif** (la session a tourné). Rien ici ne vaut intégration : l'orchestrateur intègre et vérifie sur le
produit assemblé. Repères : **[V]** vérifié par une commande de cette session ; **[H]** hypothèse ; **[P]** proposition ;
**[O]** ouvert.

**UC couvert** : UC-16 (description d'une carte), en partie : l'éditeur, le souligné, les liens et leur ouverture confirmée.

**Contrôle des chevauchements** : `node scripts/controle/check-overlaps.mjs --statique --chantier EDITEUR`, avant le premier
changement → « Verdict : aucun chevauchement trouvé », 0 bloquant, 1 point « à examiner par la revue » (UC-16 partagé entre
PIL, GANTT-LIENS, EDITEUR, SCHEMAS, sans découpage au registre). Résultat de fin : voir « Vérifications finales ».

#### Étapes livrées (un commit au moins par étape, essais rouges d'abord)

1. **E0 — Adoption** (commits `8d11da0` revue de licence, puis `6b4567f` paquets).
   - **Écart à la fiche [P]** : **quatre** paquets déclarés, `lexical`, `@lexical/rich-text`, `@lexical/list`,
     `@lexical/history`, tous en `0.53.0` exact. **Ni `@lexical/react` ni `@lexical/link`** : l'éditeur branche Lexical
     lui-même sur une zone React (`createEditor`, `registerRichText`, `registerList`, `registerHistory`) et porte son propre
     nœud de lien. Effet [V] : fermeture installée de **14 paquets au lieu de 35** (12 Lexical, `@preact/signals-core`,
     `@types/trusted-types`) ; `yjs`, `lib0`, `isomorphic.js`, `@floating-ui/*`, `tabbable`, `@lexical/markdown`,
     `@lexical/yjs`, `@lexical/table`, `@lexical/code-core`, `@lexical/link` **ne sont plus dans `node_modules`**. La garde
     « aucun import de `@lexical/markdown` » en devient plus forte. À confirmer par la coordination (EDITEUR-D6).
   - Licences **lues sur les paquets installés avant le commit d'adoption** (champ `license`, fichier `LICENSE`, empreinte
     SHA-256 de chacun) et écrites dans `docs/DEPENDENCIES.md` : 12 paquets Lexical, même `LICENSE` MIT (« Copyright (c) Meta
     Platforms, Inc. and affiliates. », `da6d3703…8e93`) ; `@preact/signals-core` 1.14.5 MIT (`a11fc89e…ae8d`) ;
     `@types/trusted-types` 2.0.7 MIT (`c2cfccb8…5383`). Pair facultative `typescript` (outil, Apache-2.0, jamais regroupé).
   - `SHIPPED` (quatre noms), `SCOPED_EXTERNAL` (une ligne de commentaire, quatre entrées, permises sous
     `renderer/components/rich-editor/` seulement).
2. **E1 — Conversion** (commit `cbba70a`) : `rich-editor/marks-text.ts` (écriture des marques, pure, sans Lexical) et
   `rich-editor/marks-lexical.ts` (blocs ↔ nœuds, `bindMarks`). `parseRichText` reste la seule lecture de la grammaire.
   - Le texte **canonique** est le point fixe de « lire puis écrire » (`canonicalMarks`).
   - `bindMarks` n'appelle `onChange` que si la mise à jour a **changé un nœud** et ne porte pas la marque de chargement ;
     une sélection seule, un chargement et un rechargement n'appellent rien (essai, et mutation tuée).
   - **Pertes connues, essayées** : lignes vides multiples réduites à une ; liste numérotée renumérotée de 1 ; une seule
     marque par passage (ordre : lien, gras, italique, souligné) ; **un bloc est séparé du suivant par une ligne vide**
     (`## Titre\ntexte` devient `## Titre\n\ntexte`) ; éléments de liste et titres vides retirés ; deux passages de même
     marque collés n'en font qu'un ; un retour à la ligne dans un titre ou un élément de liste devient une espace ; l'adresse
     d'un lien est réécrite normalisée.
3. **E2 — Éditeur dans la description** (commit `779d482`) : `rich-editor/RichEditor.tsx` (chargement à la demande, zone
   d'attente et repli si le morceau ne se lit pas), `RichEditorCore.tsx` (zone, barre), `guards.ts` (gardes), `labels.ts`,
   `rich-editor.css` ; passage sur `DescriptionField.tsx`.
4. **Extension : souligné et liens** (commit `efea82e`) : `core/domain/rich-text-links.ts` (règle pure, une seule), passage
   sur `core/domain/rich-text.ts` (`++…++`, `[texte](adresse)`), `RichLinkNode.ts`, `link-edit.ts`, Ctrl+U, Ctrl+K et
   fenêtre « Lien », lecture (`RichText.tsx`), geste « Souligné » de la zone « avec ses marques ».
5. **Ouverture confirmée d'un lien** : `shell.openExternal` (contrat, `src/main/shell-handlers.ts` : `confirmOpenExternal`,
   `createOpenExternal`, gestionnaire après `shell.openPath` ; module `shell` du backend ; catalogue des droits ; plafond de
   `access.test.ts`), `RichLinkButton.tsx` (bouton, jamais d'attribut d'adresse).
6. **Effets** : `tests/integration/editeur-voyage.test.ts`, `tests/integration/editeur-anonymisation.test.ts` (constats ;
   `anonymize.ts` et la recherche non modifiés) ; demandes EDITEUR-D3 et EDITEUR-D4.
7. **Guide** : section « Description d'une carte » de `docs/guide/04-projets-vues.md` réécrite (seule section touchée).
8. **Recensement des `<textarea>`** : ci-dessous.

#### Ce que j'ai lu dans Lexical 0.53.0 avant de coder les gardes [V lecture]

Fichiers lus : `node_modules/lexical/dist/Lexical.dev.js` et `node_modules/@lexical/rich-text/dist/LexicalRichText.dev.js`,
`node_modules/@lexical/clipboard/dist/LexicalClipboard.dev.js`.

- Table des événements de la racine (`Lexical.dev.js`, vers l. 22925) : `paste` → `PASTE_COMMAND` ; `copy` → `COPY_COMMAND` ;
  `cut` → `CUT_COMMAND` ; `drop` → `DROP_COMMAND` ; `dragstart` → `DRAGSTART_COMMAND` ; `beforeinput` → `onBeforeInput`.
- `onBeforeInput` (vers l. 22126-22283) : `insertFromPaste`, `insertFromPasteAsQuotation` → `PASTE_COMMAND` ;
  `insertFromDrop`, `insertFromYank`, `insertReplacementText` → `CONTROLLED_TEXT_INSERTION_COMMAND` **avec l'événement** ;
  `formatBold`, `formatItalic`, `formatUnderline`, `formatStrikeThrough` → `FORMAT_TEXT_COMMAND` ; `insertText` sans donnée
  mais avec `dataTransfer` : `getData('text/plain')` puis `insertRawText` (texte brut seulement).
- Raccourcis (`buildKeyDownShortcuts`, vers l. 22660) : Ctrl+B, Ctrl+I, Ctrl+U → `FORMAT_TEXT_COMMAND` (`bold`, `italic`,
  `underline`) ; Tab → `KEY_TAB_COMMAND` (le module de texte riche rend `false` : le navigateur déplace le focus).
- `registerRichText` (`LexicalRichText.dev.js`, l. 1400-1995) répond à **toutes** ces commandes à la priorité `EDITOR`. Pour
  `PASTE_COMMAND`, `DROP_COMMAND` et `CONTROLLED_TEXT_INSERTION_COMMAND` avec un événement, il appelle
  `$insertDataTransferForRichText`, qui lit dans l'ordre `application/x-lexical-editor`, `text/html`
  (`DOMParser`), puis `text/plain` (`LexicalClipboard.dev.js`, l. 271-435, 688). `DRAGSTART_COMMAND` écrit le format interne
  dans le glisser. `COPY_COMMAND` et `CUT_COMMAND` écrivent `text/html` et le format interne.
- `setRootElement` ne pose **pas** `contenteditable` : c'est à l'écran de le faire (constaté par l'essai : sans lui, rien ne
  se tape).
- Conséquence : mes gestionnaires sont à `COMMAND_PRIORITY_CRITICAL` et rendent `true` ; ceux de Lexical ne sont jamais
  atteints pour ces commandes. Une transformation de nœud ramène en plus tout nœud à la grammaire (défense en profondeur).

#### Gardes posées (`rich-editor/guards.ts`) et ce que les essais ont montré [V]

- `FORMAT_TEXT_COMMAND` : seuls `bold`, `italic`, `underline` (étape 4) ; poser un format retire les autres sur la
  sélection. `SET_TEXT_FORMAT_COMMAND`, `FORMAT_ELEMENT_COMMAND`, `INDENT_CONTENT_COMMAND`, `OUTDENT_CONTENT_COMMAND`,
  `INSERT_TAB_COMMAND` : refusées.
- `PASTE_COMMAND`, `DROP_COMMAND`, `CONTROLLED_TEXT_INSERTION_COMMAND` (événement) : `getData('text/plain')` seulement, puis
  la même lecture que E1 (`parseRichText` → nœuds). Un fichier déposé n'apporte rien. `DRAGSTART_COMMAND` : refusé (le
  navigateur joindrait le HTML de la sélection).
- `COPY_COMMAND`, `CUT_COMMAND` : `setData('text/plain', texte avec ses marques)` seulement.
- Transformations : `TextNode` (bits hors grammaire, une seule marque, ni style, ni mode, ni détail ; aucun format dans un
  lien) ; paragraphe, titre, liste, élément de liste (ni alignement, ni retrait, ni direction, ni style) ; titre ramené à
  l'unique niveau ; liste à cocher ramenée à une liste à puces ; pas de liste dans une liste ; saut de ligne dans un titre ou
  un élément de liste → espace ; **lien** : adresse rejugée par `rich-text-links.ts` et gardée normalisée, lien défait si
  l'adresse n'est pas sûre ou si son texte porte `]` ou autre chose que du texte.
- **Constat utile** : le remplacement réel d'Electron (`webContents.replace`, la commande d'édition du correcteur) n'émet
  **aucun `beforeinput`** : Chromium change le DOM lui-même, un `input` de type `insertReplacementText` suit, et Lexical
  relit le **texte** de la zone. `webContents.replaceMisspelling` est sans effet dans la fenêtre d'essai (aucun dictionnaire
  chargé sous xvfb) ; le chemin `beforeinput` du correcteur est donc joué par un événement fabriqué, avec un HTML piégé.
- **Mutations des gardes (produit reconstruit à chaque fois, e2e)** : collage laissé à Lexical → rouge ; insertion par
  événement laissée à Lexical → rouge ; copie laissée à Lexical → rouge ; dépôt laissé à Lexical → rouge ; formats : laisser
  passer la commande **seule** → vert (la transformation tient), retirer la transformation **seule** → vert (la commande
  tient), les deux → rouge : les deux couches tiennent chacune sans l'autre.

#### Extension de la grammaire : ce qui est écrit, et les précisions que j'ai dû prendre

- `++souligné++` : une suite de `+` d'une autre longueur que 2 n'est jamais une marque ; `++` n'ouvre que s'il n'est pas
  précédé d'une lettre ou d'un chiffre et s'il est suivi d'un signe non blanc ; il ne ferme que précédé d'un signe non blanc
  et non suivi d'une lettre ou d'un chiffre. `C++ et C++`, `i++ ; j++`, `+++a+++` restent du texte (essais).
- `[texte](adresse)` : texte non vide, sur une ligne, sans `]`, brut ; adresse sans blanc, `(`, `)`, `<`, `>`, `"`, accent
  grave, 2 048 signes au plus, jugée par `rich-text-links.ts` ; refusée, tout reste du texte. Une adresse nue reste du texte.
- Temps linéaire gardé : drapeau « introuvable » pour `++` ; pour `[`, la position du premier `]` (ou de la fin de ligne) et
  la fin de l'adresse sont gardées d'un crochet à l'autre, pour ne jamais relire deux fois le même passage (essais sur
  100 000 signes : `[a` répété, `[a](` répété, `[` répété, `++a` répété… chacun sous 1,5 s).
- **Précisions prises par la session (EDITEUR-D6, à confirmer)** :
  1. **`![texte](adresse)` reste du texte.** Sans cette règle, l'entrée hostile `![img](http://x/y.png)` de
     `tests/unit/t7-texte-riche.test.ts` (qui doit rester vert **sans changement**) serait devenue un lien précédé de `!`,
     puisque `http://` est permis. C'est aussi l'écriture d'une image, que P6 écarte. Question 3 au propriétaire.
  2. **Un « @ » dans la partie hôte est toujours refusé**, même vide devant (`https://@b.fr`). La règle écrite demandait
     `username` et `password` vides ; `new URL('https://@b.fr')` les rend vides, donc l'adresse aurait été permise. Je la
     refuse : un « @ » à cet endroit n'a pas d'usage honnête dans un lien.
  3. **`mailto:` en minuscules seulement** (`MAILTO:a@b.fr` refusé) : l'expression stricte de la fiche, prise à la lettre.
  4. **Forme normalisée** : `URL.href`, où `(`, `)` et l'accent grave sont en plus codés (`%28`, `%29`, `%60`), dans la règle
     elle-même : la forme normalisée ne contient ainsi aucun signe que la grammaire refuse, et elle est un point fixe
     (rejugée, elle rend la même). Constats de la table : `https://0x7f.1` → `https://127.0.0.1/` ; `https://%65x.fr` →
     `https://ex.fr/` ; `https://é.fr` → `https://xn--9ca.fr/` ; « а » cyrillique de `аpple.com` → `xn--pple-43d.com`.
  5. **Caractères de contrôle** : `normalizeRichText` (T7c) les retire du texte **avant** le découpage ; une adresse écrite
     avec un tel signe devient donc un lien vers l'adresse **sans** ce signe (essai). La règle des adresses, elle, refuse
     toute chaîne brute qui en porte (le processus principal ne reçoit jamais de texte normalisé).
  6. **Phrase de refus** : « Seules les adresses https://, http:// et mailto: sont permises. » (la fiche l'écrivait avant la
     réponse « Oui, avec un avertissement » sur `http://`).

#### Passages bornés : ce qui a été touché, exactement

- `src/core/domain/rich-text.ts` (étape 4) : en-tête (« jamais un lien hors des adresses sûres ») ; une ligne d'import de
  `rich-text-links.ts` ; type `RichSpan` (`'u'`, et `'link'` avec `href`) ; `parseSpans` ; **en plus des lignes nommées par
  la fiche**, des aides placées juste au-dessus de `parseSpans` (`WORD`, `BLANK`, `signBefore`, `signAt`, `ADDRESS_STOP`,
  `underlineClose`) ; `renderPlain` : son corps n'a pas changé (il rendait déjà `text` de chaque passage, donc le texte d'un
  lien sans son adresse et le souligné sans `++`), seul son commentaire le dit. `normalizeRichText`, `parseRichText` (règles
  de blocs), `MAX_RICH_BLOCKS` : inchangés.
- `src/renderer/features/projects/RichText.tsx` : `Spans` (`u` → `<u>`, `link` → `RichLinkButton`), une ligne d'import. La
  feuille du lien est importée par `RichLinkButton.tsx` lui-même (dans `rich-editor/`), pas par `RichText.tsx`.
- `src/renderer/features/projects/DescriptionField.tsx` : la branche modifiable rend `RichEditor` par défaut et la zone de
  T7c derrière le bouton ; **en plus** : deux lignes d'import, un état `marksMode` et un effet de focus placés avec les
  autres crochets (avant la branche lecture seule, comme React l'exige), un bouton « Modifier le texte avec ses marques »
  (`aria-pressed`) dans la barre de T7c, le geste « Souligné », et un paragraphe ajouté à l'en-tête. Branche lecture seule
  et propriétés : inchangées ; `ItemEditor.tsx` n'est pas touché.
- `src/renderer/features/projects/rich-text-text.ts` : `RICH_HINT`, `RichGesture`, `MARKS` et son type, la condition de
  `applyGesture`, `RICH_UNDERLINE`. Rien d'autre.
- `tests/unit-web/t7-description-ecrans.test.ts` : le seul bloc « garde les repères du champ… ». Il constate maintenant la
  zone en attente (l'éditeur est chargé à la demande, le rendu statique ne le monte pas) ; la barre et les attributs de
  l'éditeur chargé sont essayés par `tests/unit-web/editeur-ecrans.test.ts`.
- `tests/e2e/t7-description.spec.ts` : quatre endroits, geste seulement (clic sur « Modifier le texte avec ses marques »
  avant de remplir ou de lire la zone ; lecture de la zone de l'éditeur pour la carte B). Attentes sur le texte inchangées.
- `tests/e2e/ia-anon-etape3.spec.ts` : l. 118-119 → lecture de l'éditeur rechargé (`toHaveText(FILLED)`), puis bascule, puis
  la même attente `toHaveValue(FILLED)` sur la zone de texte. C'est la preuve « remplissage par l'assistant, fiche ouverte →
  éditeur rechargé ».
- EDITEUR-D1 : `src/core/contracts/api/shell.ts` (une entrée, un résultat), `src/main/shell-handlers.ts`,
  `src/backend/modules/shell/index.ts` (une ligne), `src/core/access/catalog.ts` (bloc « EDITEUR », une entrée, aucun
  groupe), `tests/unit/access.test.ts` (85 → 86 et ses deux lignes de commentaire). **Aucun autre fichier de `src/main`** ;
  le préload n'a pas changé.
- Zone COORD : `package.json` (quatre lignes dans `devDependencies`), `package-lock.json` (ce que `npm install --save-dev
  --save-exact` a écrit : 268 lignes), `scripts/licences-lib.mjs` (`SHIPPED`), `scripts/dependency-scopes.mjs`
  (`SCOPED_EXTERNAL`). `icons.tsx` : non touché (boutons en texte).
- Fichier partagé `docs/DEPENDENCIES.md` : une ligne au tableau « Autres composants » et un paragraphe « Revue de Lexical du
  2026-11-19 » ; aucune ligne existante modifiée.
- `docs/guide/04-projets-vues.md` : la seule section « Description d'une carte ».

#### Écarts à la fiche (résumé, EDITEUR-D6)

1. Paquets : quatre, sans `@lexical/react` ni `@lexical/link` (voir E0).
2. **L'`id` du champ est porté par l'enveloppe** de la zone de saisie (`<div id=… class="rich-editor-zone">`), qui contient la
   zone `contenteditable` (`role="textbox"`, `tabindex="0"`, `aria-labelledby`, `aria-describedby`, `aria-invalid`). Raison
   [V lecture] : `focusField` (`components/leave-guard.ts` l. 108-114, non modifiable ici) ne met le focus sur l'élément
   d'`id` donné que s'il est un `input`, `textarea`, `select` ou `button` ; sinon il cherche **dedans** un contrôle ou un
   `[tabindex]`. Avec l'`id` sur la zone elle-même, une erreur de champ n'aurait mis le focus nulle part. Prouvé par e2e
   (description obligatoire dans une section repliée : l'erreur ouvre la section et le curseur va dans l'éditeur). De même,
   `Modal` (`ui.tsx` l. 188) ne compte dans son piège de focus que les éléments à `tabindex` : la zone en porte un.
3. **Le titre se rend en `h3`** dans l'éditeur (il s'écrit toujours `## `), comme en lecture (`RichText.tsx`) : même niveau
   de titre dans la fiche, écrit ou lu. Un seul niveau existe ; une transformation y ramène tout titre.
4. Confirmation d'un courriel : message « Écrire à nom@domaine ? » (la fiche disait : l'adresse de courriel).
5. **Ajout** : la fenêtre « Lien » d'un lien existant offre « Ouvrir le lien actuel », par le même bouton qu'en lecture
   (donc la même confirmation du processus principal, sur l'adresse **enregistrée**). Sans cela, un lien d'une carte
   modifiable ne s'ouvrait que par le détour « avec ses marques » → « Voir la mise en forme ». Question 2 au propriétaire.
6. Glisser depuis l'éditeur : refusé (aucun glisser-déposer interne) plutôt que réécrit en texte brut.
7. **Aides ajoutées à `src/core/domain/rich-text.ts`** hors des lignes nommées par le passage borné : `WORD`, `BLANK`,
   `signBefore`, `signAt`, `ADDRESS_STOP`, `underlineClose` (l. 30-50) ; en relance 1, le type importé `SafeRichLink` (l. 11) et
   la variable `addressLink` de `parseSpans` (l. 67, 122-124). `normalizeRichText`, `parseRichText` et `MAX_RICH_BLOCKS` restent
   inchangés.

#### Recensement des `<textarea>` de `src/` (étape 8) [V]

`git grep -n '<textarea' -- src` → **51** (comme à la tête `fe77771` ; aucune de ces zones n'est modifiée ; celle de
`DescriptionField.tsx` est toujours là, derrière « Modifier le texte avec ses marques »). Fichier : ligne(s), sous
`src/renderer/` :

`components/FieldInput.tsx` : 53 · `features/access/RoleEditor.tsx` : 231 · `features/communications/CommunicationsTab.tsx` :
231 · `features/connectors/ConnectorsPage.tsx` : 258 · `features/connectors/MailPanel.tsx` : 250 ·
`features/connectors/microsoft/MicrosoftMeetingPanel.tsx` : 81, 169 · `features/connectors/microsoft/MicrosoftPanel.tsx` :
343 · `features/documents/TemplateFileActions.tsx` : 99 · `features/extensions/ExtensionsPage.tsx` : 79 ·
`features/imports/BatchReport.tsx` : 193 · `features/meetings/MinutesAiSummary.tsx` : 153 ·
`features/meetings/MinutesPanel.tsx` : 117 · `features/meetings/ProposalDialog.tsx` : 125 ·
`features/meetings/ReviewPanel.tsx` : 184 · `features/meetings/SessionPanel.tsx` : 30, 74 ·
`features/meetings/SpokenText.tsx` : 77 · `features/packs/LibraryPage.tsx` : 215 · `features/projects/CardComments.tsx` :
238, 290 · `features/projects/ClosurePanel.tsx` : 81 · `features/projects/DescriptionField.tsx` : 119 ·
`features/projects/ItemEditor.tsx` : 474 · `features/projects/NewProjectWizard.tsx` : 476 ·
`features/projects/PhasesTab.tsx` : 181, 190 · `features/projects/ProjectSheet.tsx` : 79 ·
`features/projects/views/ButtonEditorDialog.tsx` : 239 · `features/projects/views/KanbanRuleEditor.tsx` : 127 ·
`features/providers/AdminAssistantPanel.tsx` : 197 · `features/providers/AssistantsTab.tsx` : 281 ·
`features/providers/ProjectAssistantPanel.tsx` : 261 · `features/providers/ProviderDialog.tsx` : 243 ·
`features/recordings/RecordingsPage.tsx` : 62 · `features/sharing/FileDetailPanel.tsx` : 225 ·
`features/sharing/MotiveDialog.tsx` : 40 · `features/studio/ArchiveDialogs.tsx` : 69, 126 ·
`features/studio/CreateMethodWizard.tsx` : 129, 336 · `features/studio/DraftEditor.tsx` : 753 ·
`features/studio/ModulesEditor.tsx` : 628 · `features/studio/PublishDialog.tsx` : 146 ·
`features/studio/StepDeliverables.tsx` : 159 · `features/studio/StepMeetings.tsx` : 126 ·
`features/studio/StepPoints.tsx` : 97 · `features/studio/TrialPanel.tsx` : 175 · `features/studio/WizardPages.tsx` : 59,
71, 184. Aucun essai ne fige ce nombre.

#### Poids mesuré [V] (`node scripts/build.mjs`, `gzip -9`)

- Premier chargement `dist/renderer/assets/index-*.js` : 3 776 032 → 3 781 188 octets ; compressé 983 556 → 985 645, soit
  **+2,0 Kio** (lien en lecture, bascule, enveloppe du chargement à la demande).
- Morceau de l'éditeur `RichEditorCore-*.js`, chargé à la première fiche ouverte : 273 545 octets, **85 341 compressés
  (83,3 Kio)** ; feuille `RichEditorCore-*.css` 1 037 octets (487 compressés). Mesuré avant l'ajout « Ouvrir le lien
  actuel » (quelques lignes).
- 12 paquets regroupés (dont `@lexical/html` et `@lexical/clipboard`, tirés par `@lexical/rich-text`, jamais importés par le
  produit) ; avis MIT dans `dist/THIRD_PARTY_NOTICES.txt`.

#### Textes proposés à l'orchestrateur (EDITEUR-D5 ; je ne modifie pas ces deux documents)

**Journal § 8 de `docs/CONTRACTS.md`** (une ligne) :

> | 2026-11-19 | `src/core/contracts/api/shell.ts` (`shell.openExternal { url }`, `url` de 1 à 2 048 signes ; résultat `{ opened: boolean }`) ; gestionnaire `src/main/shell-handlers.ts` (`confirmOpenExternal`, `createOpenExternal`) ; module `shell` du backend : `UNSUPPORTED` hors de l'application de bureau ; catalogue : « toujours permise », méthode du poste (chantier EDITEUR ; UC-16 ; demande EDITEUR-D1, CH-129 ; D-258) | **Ouverture confirmée du lien d'une description.** Le processus principal rejuge l'adresse par la règle unique `src/core/domain/rich-text-links.ts` (`https://`, `http://`, `mailto:` strict ; refus `FORBIDDEN` sans fenêtre pour tout le reste), pose lui-même la confirmation (« Ouvrir exemple.fr ? », adresse complète normalisée en détail, « adresse non chiffrée » pour `http://`, « Ne pas ouvrir » par défaut et pour Échap), n'ouvre par `shell.openExternal` d'Electron que la forme normalisée qu'il a calculée ; **une seule confirmation à la fois** (un appel pendant qu'une est ouverte rend `{ opened: false }`). Méthode du poste (`shell.*`) : ni captée, ni rejouée, ni journalisée ; l'adresse ouverte n'est écrite nulle part. Préload inchangé. |

**Note pour `docs/securite/SEC01_MODELE_MENACES.md`** (surface nouvelle « adresse extérieure ouverte ») :

> **Adresse extérieure ouverte depuis une description (EDITEUR, D-258).** Avant ce chantier, l'application n'ouvrait aucune
> adresse : `setWindowOpenHandler` refuse toute fenêtre, la navigation hors de l'origine de confiance est refusée, et aucun
> `shell.openExternal` n'existait. Elle en ouvre maintenant une, par un seul chemin : `shell.openExternal`.
> *Ce qui entre* : une chaîne venue de l'écran (donc d'une description, qui voyage entre postes par la réplication, le
> fichier du projet, un import ou un remplissage par l'assistant) ; elle est **non fiable**.
> *Règle unique* : `src/core/domain/rich-text-links.ts`, pure, employée par le découpage du texte, par l'éditeur et par le
> processus principal. Chaîne brute jugée avant toute lecture d'adresse (ni `\`, ni blanc, ni caractère de contrôle, 2 048
> signes au plus, schéma écrit exactement) ; `https://`, `http://` et `mailto:nom@domaine` seulement ; aucun identifiant
> devant l'hôte ; forme normalisée (`xn--` pour les lettres accentuées ou sosies).
> *Confirmation* : posée par le **processus principal**, qui rejuge l'adresse : elle tient même si l'écran est compromis.
> Elle montre l'hôte réel et l'adresse complète ; « Ne pas ouvrir » par défaut ; une seule à la fois (pas d'empilement ni de
> harcèlement de fenêtres). L'écran ne porte aucun attribut d'adresse (ni `<a>`, ni `href`) et n'ajoute aucune fenêtre.
> *Ce qui n'est pas promis* : la sûreté du site ouvert (hameçonnage : la personne lit l'adresse et décide) ; une adresse
> `http://` reste lisible en chemin (dit dans la confirmation) ; le navigateur et la messagerie du poste sont hors du
> périmètre. *Entrées de texte* : collage, dépôt et correcteur de l'éditeur ne lisent que `text/plain` ; le format interne de
> Lexical et le HTML ne sont jamais lus par le produit, bien que `@lexical/html` et `@lexical/clipboard` soient regroupés.

#### Vérifications finales exécutées [V] (2026-11-19, tête de la branche)

| Commande | Résultat |
|---|---|
| `npm run typecheck` | réussi (aucune erreur, configurations Node et web) |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes. » |
| `npm run licenses` | réussi : fermeture des quatre paquets Lexical contrôlée, tout en MIT ; aucun refus |
| `node scripts/build.mjs` | « Build terminé : dist/ (63 paquets regroupés…) » (51 avant ce chantier) ; contrôle après regroupement réussi |
| `npx vitest run` (suite complète, **avant** l'ajout « Ouvrir le lien actuel » et le dernier essai de l'étape 6) | **18 754 réussis, 19 échoués, 202 ignorés, 2 échecs attendus** (1 660 fichiers : 1 649 réussis, 6 échoués, 5 ignorés). Les 19 échecs sont **tous** ceux du lecteur OneNote facultatif, absent de cet environnement (`build/one/win32-x64/project-os-one.wasm` et son manifeste manquent ; « Le lecteur OneNote facultatif est absent ») : `documents-one.test.ts` (4), `formats-pieces.test.ts` intégration (1) et unité (1), `formats-matrix.test.ts` (1), `one-wasm-component.test.ts` (10), `one-wasm-parity.test.ts` (2). **Aucun n'est lié à ce chantier** [H : non rejoué sur la tête d'origine, mais la cause est un fichier absent du poste]. Aucun inventaire ni liste figée n'a rougi à l'ajout de `shell.openExternal`. |
| `npx vitest run` sur 36 fichiers (tous les `editeur-*`, les `t7-*`, `access`, `licences-lib`, `paquet-sans-dependance-execution`, `bundle-net`, `b1-portee-pdfjs`, `bao3-garde-licence`, `main-shell`, `save-dialog-handler`, essais de mots, `f3b-garde-inventaire`, `recovery-fields-inventory`), tête finale | **570 réussis, 0 échoué** |
| e2e, tête finale : `editeur-description.spec.ts` (6), `editeur-liens.spec.ts` (1), `editeur-produit-construit.spec.ts` (2) | **9 réussis, 0 échoué** |
| e2e, 110 fichiers (tous ceux qui ouvrent une fiche ou une carte, plus `guide-captures` et le produit construit), `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs …` après `node scripts/build.mjs` | **267 réussis, 4 échoués, 1 ignoré, 7 non joués** (22,9 min). Échoués : (1) `documents-one.spec.ts` (lecteur OneNote absent, hors chantier) ; (2) `forms.spec.ts:37` et (3) `w3-5-equipe-deux-postes.spec.ts:303`, **rouges légitimes** dus à l'éditeur (EDITEUR-D2 ; les 7 « non joués » sont la suite en série de w3-5) ; (4) mon propre parcours « section repliée », qui attendait à tort le focus dans l'éditeur après un refus : corrigé depuis (voir limites), rejoué vert. `t7-description.spec.ts` (2) et `ia-anon-etape3.spec.ts` (2) : réussis après leurs passages. |
| `node scripts/controle/check-overlaps.mjs --statique --chantier EDITEUR` (fin) | « Verdict : aucun chevauchement trouvé » ; 0 bloquant ; 1 point « à examiner par la revue » (UC-16 partagé, déjà là au départ) |

Essais rouges d'abord (sorties gardées pendant la session) : conversion (module absent), e2e de l'éditeur (6 échoués sur 6 avant
branchement), grammaire et adresses (27 échoués), ouverture d'un lien (16 échoués). Le parcours e2e de l'ouverture confirmée a
été écrit après le gestionnaire et a passé du premier coup : sa sensibilité est prouvée par deux mutations (confirmation
contournée dans le processus principal ; appel direct depuis l'écran), toutes deux rouges.

**Mutations tuées** (en plus de celles des gardes) : conversion 5 sur 6 (la sixième, le dédoublonnage d'un texte déjà connu,
ne change aucun résultat observable) ; règle des adresses, grammaire et garde du lien 10 sur 10 (deux avaient survécu : deux
lignes ajoutées à la table des adresses les tuent) ; ouverture d'un lien 7 sur 7 en unité et 2 sur 2 en e2e.

#### Limites [V sauf mention]

- **Focus après un refus d'enregistrement** : il reste sur le bouton « Créer » ou « Enregistrer », avec l'éditeur **comme avec
  la zone de texte de T7c** (relevé dans les deux modes par le même parcours). La fiche appelle bien `focusField` ; je n'ai
  pas cherché pourquoi le focus ne tient pas (fichiers hors de ce chantier). L'essai prouve seulement que la règle de
  `focusField` atteint la zone de l'éditeur. À signaler au responsable de la fiche d'une carte.
- **Pas d'échappement** (proposition 6 de l'étude) : `**a**`, `++a++`, `- a` tapés comme texte redeviennent une marque à la
  réouverture ; deux passages marqués collés sans espace peuvent se relire autrement ; le texte d'un lien ne peut pas porter
  `]`. Dit au guide. La transformation de la frappe `**a**` en gras (option de la fiche) n'est **pas** faite.
- **Lecteur d'écran** : non essayé (ni NVDA, ni axe-core, que la fiche interdit d'ajouter). Un lien, dans l'éditeur, est un
  simple passage de texte : il n'est pas annoncé comme un lien ; le bouton « Lien » enfoncé le dit. La zone « avec ses
  marques » reste offerte.
- **Fenêtres natives** : la confirmation réelle d'Electron et l'ouverture réelle par le système ne sont pas vues par un essai
  (remplacées dans l'essai par `app.evaluate`) ; les textes, le bouton par défaut et l'adresse remise au système sont prouvés.
  À voir une fois à la main sur un poste Windows.
- **Correcteur réel** : `replaceMisspelling` sans effet sous xvfb (aucun dictionnaire) ; chemin prouvé par `webContents.replace`
  et par un `beforeinput` fabriqué.
- **Glisser-déposer** : aucun glisser depuis l'éditeur ; un dépôt venu d'ailleurs insère son texte brut au point de dépôt.
- **Documents produits et exports** : un lien y est le texte `[texte](adresse)`, pas un lien cliquable (hors mission).
- **Recherche et export anonymisé** : limites constatées, non corrigées ici (EDITEUR-D3, EDITEUR-D4).
- **Windows** : rien n'a été joué sous Windows dans cette session (Linux, xvfb).
- Poids : mesuré avant le dernier ajout (quelques lignes dans le morceau de l'éditeur).

#### Décisions ouvertes

- Au propriétaire : questions 2 (où ouvre-t-on un lien d'une carte ?) et 3 (`![…](…)` reste du texte).
- À la coordination : EDITEUR-D2 (deux essais d'autres zones à adapter), D3 (SAV-ANON-COURRIELS), D4 (recherche), D5 (textes à
  verser), D6 (écarts à confirmer ou à défaire), D7 (plafond d'`access.test.ts`).
- À l'intégration : conflit attendu sur `package.json`, le verrou, `SHIPPED`, `SCOPED_EXTERNAL`, `docs/DEPENDENCIES.md` avec
  tout chantier de la vague qui ajoute un paquet ; preuve sur le produit assemblé à faire par l'orchestrateur.

### 2026-11-19 — relance 1 (relecture adverse « à corriger »)

Partie de `claude/editeur-riche` (`49f1c3c`). L'ouverture confirmée (`shell.openExternal`) n'a pas été touchée. Non faits ici
(orchestrateur) : D2, D3, D5, D7, registre, `STATUS`, `DECISIONS`. Repères : **[V]** vérifié par une commande de cette relance.

#### Point 1 — souligné et lien : ce qui est vu est ce qui est stocké [V]

- **Écriture** (`rich-editor/marks-text.ts`) : `underlineFits(avant, cœur, après)` (l. 53) reprend les règles de lecture de
  `parseRichText` (`++` hors d'un mot, devant et après un signe non blanc, pas devant une lettre ou un chiffre ; suite de `+` de
  longueur 2 seulement ; aucun `++` du passage qui fermerait avant la fin) ; `splitBlankEdges` (l. 69) ; `spansToMarks` (l. 81-94) :
  les blancs de bord sortent du souligné, un souligné qui ne se relirait pas est écrit sans marque, un lien collé derrière « ! »
  reçoit une espace (`Attention! [x](https://…)`).
- **Éditeur** (`rich-editor/guards.ts`) : même règle dans la transformation des nœuds de texte (`$fitText`, l. 115, appelée l. 239 ;
  `$fitUnderline`, l. 96 ; `signOf`, l. 76 ; `$caretIn`, l. 85) : un souligné collé à une lettre, un chiffre ou un `+` est retiré
  aussitôt (Ctrl+U sur « union » dans « réunion » ne souligne rien) ; les blancs de bord sont sortis du souligné. **Pendant la
  frappe**, un souligné fait seulement de blancs, ou son blanc final sous le curseur, restent soulignés à l'écran, pour qu'on
  puisse taper « deux mots » soulignés ; l'écriture les sort de la marque (limite : une espace finale peut rester soulignée à
  l'écran jusqu'à la modification suivante du passage ou la réouverture). Lien après « ! » : `$spaceBeforeLink` (l. 110),
  appelé depuis le texte et depuis le lien (l. 146).
- Essais : `tests/unit/editeur-conversion.test.ts` l. 309 et suivantes (« nœuds → marques → nœuds identiques » : `réunion`,
  `123`, `mot fin`, `un mot`, `a b`, `a+b`, `C++ code`, `a++ b`, `Jean Dupont`, `(mot)`, `Attention!` + lien ; écriture seule
  sans gardes) ; l. 439 : tirage de 4 000 suites de passages (le texte visible relu est celui qui a été écrit ; aucun souligné relu
  à blanc de bord ; relire puis réécrire rend le même texte). Le tirage exclut deux limites connues, sans échappement, déjà dites
  au guide : un texte qui porte lui-même `++`, et un italique collé à un gras (`*a***b**`, trouvé par le tirage, hors souligné).
  E2e : `tests/e2e/editeur-description.spec.ts` l. 490 (Ctrl+U dans un mot, sur « mot » + espace, frappe soulignée de deux mots,
  lien posé après « ! », texte enregistré relu par `items.get` et rouvert).
- Guide (`docs/guide/04-projets-vues.md` l. 477) : « Le souligné porte sur des mots entiers », espaces de bord, espace devant un
  lien après « ! ».

#### Point 2 — exemple faux [V]

- `ré++union++` est lu par la grammaire comme **un seul passage de texte** (vérifié : `parseRichText('Préparer la ré++union++
  avec')` → `[{"kind":"text",…}]`). Remplacé par `**ré**union` et `++Jean++ Dupont` dans `tests/integration/editeur-voyage.test.ts`
  (l. 128-155), qui vérifie d'abord le découpage (`text, strong, text, u, text, link, text`), puis ajoute une **carte témoin** sans
  marque : « réunion » trouve la carte témoin et **elle seule** — la limite EDITEUR-D4 tient donc bien à la marque, pas à la
  recherche du mot. Guide l. 496 et demande EDITEUR-D4 de cette fiche corrigés de même. (La phrase de la coordination dans
  « Précisions », Effets, « un mot coupé par `++` », n'est pas modifiée : elle n'est pas à moi.)

#### Point 3 — mineurs [V]

- Insertion collée sans bloc et remplacement du correcteur passés par `normalizeRichText` : `marks-lexical.ts` l. 156,
  `guards.ts` l. 215 (aucun signe de contrôle ni marque de direction inséré ; essais `editeur-conversion.test.ts` l. 412).
- Coût de `safeRichLink` : verdict gardé par adresse (`rich-text.ts` l. 67, 122-124). Essai nouveau
  `tests/unit/editeur-grammaire-cout.test.ts` (espion sur le module : mille `[a` devant une même adresse refusée → **un** jugement ;
  temps borné sur 100 000 signes).
- Commentaire de `src/renderer/features/projects/RichText.tsx` l. 1-6 : souligné et bouton de lien décrits (plus « aucun lien »).
- `tests/unit-web/t7-description-ecrans.test.ts` l. 32-53 (seul le bloc accordé) : premier rendu (zone en attente), puis rendu
  après lecture du morceau de l'éditeur : `id`, `aria-describedby`, `aria-labelledby`, `aria-invalid`, `role="toolbar"`, huit
  libellés de la barre, `aria-pressed`, phrase d'aide (raccourcis), aucune `<textarea>`.
- EDITEUR-D6 : aides ajoutées à `rich-text.ts` inscrites (demande 5 et « Écarts », point 7).

#### Rouges d'abord, puis verts (décomptes recopiés des sorties)

| Essai | Rouge (avant correction) | Vert |
|---|---|---|
| `editeur-conversion.test.ts` + `editeur-grammaire-cout.test.ts` | « Tests 9 failed \| 55 passed (64) » (ex. `Received: "ré++union++"`, `"++mot ++fin"`, `"Attention![x](…)"`, `"ab\u202ec d e"` ; un jugement attendu, plusieurs reçus) | « Tests 66 passed (66) » (avec l'attente ajoutée contre M7 et le tirage) |
| `t7-description-ecrans.test.ts` (vérifications remises, sans lecture du morceau) | « Tests 1 failed \| 7 passed (8) » (`expected '<div class="rich-editor">…' to contain 'aria-describedby="h"'`) | « Tests 8 passed (8) » |
| e2e « relance 1 » sur le produit construit sans les corrections | « 1 failed » (`+ "union"` souligné) | « 1 passed (4.0s) » |
| `editeur-voyage.test.ts` (exemple corrigé ; aucun changement du produit) | — | « Tests 6 passed (6) » |

**Mutations** (essais de conversion et de coût, produit modifié puis rendu) : M1 souligné écrit sans condition → 2 échoués ;
M2 pas d'espace devant un lien après « ! » → 2 ; M3 transformation de l'éditeur retirée → 3 ; M4 normalisation du collage
retirée → 1 ; M5 normalisation du correcteur retirée → 1 ; M6 verdict d'adresse non gardé → 2 ; M7 blancs de bord laissés dans
le souligné → **survivante** d'abord, tuée (1 échoué) par l'attente ajoutée « à l'écriture seule ». 7 sur 7 tuées.

#### Commandes exécutées en fin de relance [V]

| Commande | Résultat |
|---|---|
| `npm ci` (le conteneur n'avait pas `node_modules`) | « added 424 packages » |
| `npm run typecheck` (début et fin) | réussi (code 0) |
| `npm run lint:boundaries` | « Frontières d’architecture : conformes. » |
| `npx vitest run` sur 46 fichiers (`editeur-*` unité, écran, intégration ; `t7-*` des trois dossiers ; `access`, `licences-lib`, `paquet-sans-dependance-execution`, `bundle-net`, `b1-portee-pdfjs`, `bao3-garde-licence`, `e-methode-mots`, `aud-1-mots`, `aud-8-mots`, `main-shell`, `save-dialog-handler`) | « Test Files 46 passed (46) », « Tests 594 passed (594) » |
| `npx vitest run` sur les 6 essais qui lisent `04-projets-vues.md` et `editeur-balayage` | « Test Files 7 passed (7) », « Tests 85 passed (85) » |
| `node scripts/build.mjs` | « Build terminé : dist/ (63 paquets regroupés, avis dans dist/THIRD_PARTY_NOTICES.txt) » |
| `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` `editeur-description`, `editeur-liens`, `editeur-produit-construit`, `t7-description`, `ia-anon-etape3` | « 14 passed (35.7s) » |
| Dernière passe, après avoir rendu à l'octet près la ligne `CONTROLS` de `rich-text.ts` (un balayage de signes l'avait réécrite en `\u202e`, de même sens) : `npx vitest run` sur `editeur-*` et `t7-*` (unité), `editeur-voyage`, `t7-description-ecrans` ; `npm run typecheck` | « Test Files 14 passed (14) », « Tests 317 passed (317) » ; typecheck code 0 |
| `node scripts/controle/check-overlaps.mjs --statique --chantier EDITEUR` (début et fin) | « Verdict : aucun chevauchement trouvé » ; 0 bloquant nouveau, 0 connu ; 1 « à examiner par la revue » (UC-16 partagé, déjà là) |

Non rejoué dans cette relance : la suite vitest complète et les 110 fichiers e2e de la session (le lecteur OneNote absent du
conteneur reste une cause connue d'échecs, hors chantier). `vite-node` a été appelé une fois par `npx` (cache de npm, hors du
dépôt) pour lire le découpage de l'ancien exemple.

#### Limites et points ouverts après la relance

- Pendant la frappe, un blanc final souligné sous le curseur reste souligné à l'écran (l'écriture le sort de la marque).
- Sans échappement, d'autres voisinages peuvent encore se relire autrement : un texte qui contient lui-même `++`, `**`, `*` ou un
  `[` non fermé devant une marque ; un italique collé à un gras. Dit au guide (« Pas d'échappement »), non corrigé ici.
- Décisions ouvertes inchangées : questions 2 et 3 au propriétaire ; D2 à D7 à la coordination ; preuve sur le produit assemblé
  par l'orchestrateur.

### 2026-11-22 — relance D-267 (moment A) : essai « relance 1 », **non clos**

Partie de `0e4d750c`. Fichier touché : `tests/e2e/editeur-description.spec.ts` (essai « relance 1 » seulement) ; cette fiche.

**Fait** [V] : lectures uniques (l. 504, 513, 522, 543) remplacées par `expect.poll(underlined)` ; avant chaque Ctrl+U sur sélection
au clavier, attente de la sélection voulue (`'union'`, `'mot '` avec son espace) par `expect.poll` puis deux images
(`selectionchange` passé). Prise de `npm ci` + `node scripts/build.mjs` : « Build terminé ».
**Retiré** : l'assertion `aria-pressed="false"` après Ctrl+U sur « union » (elle est constamment « true » quand la sélection est
prise ; non preuve selon la fiche ; voir EDITEUR-D8).
**Résultats réels** : avant mes changements d'attente, 2 passes à vide vertes (7/7), mais sous charge 2 échecs sur 3. Avec les
attentes : échecs intermittents, y compris sans charge (3 échecs distincts, voir D8). **L'essai n'est donc PAS prouvé stable ;
je ne l'annonce pas vérifié.** Mutations (union / « mot » + espace / espace de « deux mots ») : **non faites**. `typecheck`,
`lint:boundaries` : non rejoués. Aucun code du produit changé.

### 2026-11-23 — relance 2 (D-267, EDITEUR-D8) : défaut du produit, format de la sélection

Partie de `0e4d750c`, puis fusion de `5be77fa2` (seuls l'essai « relance 1 » et cette fiche diffèrent de la base). **UC** : UC-16
(preuve de l'éditeur de description) ; aucun UC clos.

**Cause [V]** : `src/renderer/components/rich-editor/guards.ts`. Ctrl+U sur une sélection pose le souligné sur le texte **et** sur
le format de la sélection (`formatText`). La garde `$fitUnderline` retire ensuite le souligné du texte (« ré|union| » collé à une
lettre), mais le format de la sélection garde le bit souligné. Deux effets :
- (a) la barre lit `selection.hasFormat` : « Souligné » reste enfoncé alors que rien n'est souligné (constant : 5 rouges sur 5) ;
- (b), (c) ce bit périmé passe au texte tapé ensuite (« End » puis « mot fin ») tant que `selectionchange` n'a pas recalculé le
  format du curseur. Selon l'ordre des événements, « mot fin » est tapé souligné (Ctrl+U sur « mot » le retire, « fin » reste
  souligné), ou le Ctrl+U de la frappe retire au lieu de poser. D'où l'intermittence, même sans charge.
L'hypothèse de D8 (sélection relue à `selectionchange`) n'était donc qu'une partie : le déclencheur est le format laissé par la garde.

**Correction** : `$fitSelectionFormat` (appelée à la fin de `$fitText`) : le format d'une sélection étendue redevient celui du texte
qu'elle couvre (formats communs à ses nœuds de texte non vides, bords vides exclus, même règle que Lexical à `selectionchange`). Le
format en attente d'un curseur sans sélection n'est pas touché. Format stocké et lecture inchangés.

**Essai** (`tests/e2e/editeur-description.spec.ts`, « relance 1 » seulement) : assertion `aria-pressed="false"` après Ctrl+U sur
« union » **remise** ; ajout : « Souligné » enfoncé après Ctrl+U au curseur (format en attente), relâché après le second ;
`selected` et l'attente de deux images écrites en chaîne (le typecheck refusait `window` et `requestAnimationFrame`).

**Vérifications exécutées** (sorties gardées dans la session) :
- Rouge d'abord (produit non corrigé, assertion remise) : `--repeat-each 5` → **5 failed**, `aria-pressed` « true » au lieu de « false ».
- `node scripts/build.mjs` → « Build terminé ». `npm run typecheck` → sans erreur. `npm run lint:boundaries` → « Frontières
  d’architecture : conformes ».
- À vide : `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/editeur-description.spec.ts -g "relance 1"
  --repeat-each 10 --trace off` → **10 passed** (essai final).
- Sous charge : même commande, `--repeat-each 3`, pendant `flock /tmp/pos-vitest.lock npx vitest run tests/unit` (4 cœurs, charge
  3,37 ; vitest encore en cours à la fin des passes) → **3 passed** (4,5 à 4,9 s au lieu de 3,2 s).
- Le vitest de charge lui-même : 12 669 réussis, **14 échoués**, tous dans `formats-matrix`, `formats-pieces`, `one-wasm-component`,
  `one-wasm-parity` (hors de ce chantier, non examinés).
- Vitest de l'éditeur (un seul) : `editeur-ecrans`, `t7-description-ecrans`, `editeur-balayage`, `editeur-grammaire`,
  `editeur-conversion`, `editeur-voyage`, `editeur-anonymisation` → **183 passed**.
- e2e `editeur-description`, `editeur-liens`, `editeur-produit-construit` entiers → **10 passed**.

**Mutations** (une à la fois, construite, `--repeat-each 3`, puis remise ; toutes tuées) :
- M1, ancien comportement remis (appel de `$fitSelectionFormat` retiré) → 3 failed, l. 515 (`aria-pressed` « true »).
- M2, état du bouton découplé (`sameState` ignore les formats) → 3 failed, l. 531 (« false » au lieu de « true »).
- M3, format en attente oublié (`$toggleFormat` ne pose plus le format au curseur) → 3 failed, l. 531.
- M3b, format en attente perdu à la frappe (montré par le bouton, remis à zéro avant la lettre) → 3 failed, l. 534.

**Limites** : Ctrl+U envoyé **avant** que `selectionchange` ait été traité agit encore sur la sélection connue de Lexical (son
comportement, non changé ici) ; l'essai attend donc toujours la sélection prise. Un souligné retiré par la garde pendant la frappe
au curseur (« ré » puis Ctrl+U puis « union ») laisse le format en attente posé : voulu, non changé. EDITEUR-D8 : cause trouvée et
corrigée ici, à clore par la coordination. Preuve sur le produit assemblé : à l'orchestrateur.

### 2026-11-23 — relance 3 (D-268) : essais de `$fitSelectionFormat`, aucun changement du produit

État : essais seuls. UC-16 (preuve de l'éditeur de description) ; aucun UC clos. Preuve sur le produit assemblé : à l'orchestrateur.

**Fait** (fichier : `tests/unit-web/editeur-selection-format.test.ts`, nouveau ; `guards.ts` touché le temps des mutations seulement,
remis, `cmp` identique à l'original) :
1. Bords vides exclus : début de sélection au bout d'un nœud (l. 124) et fin au rang 0 d'un nœud (l. 125), un essai chacun ; plus
   « souligné puis texte simple, début au bout du souligné » → format 0.
2. Intersection (l. 127) : « gras » + « normal », tout le texte → pas gras ; « gras » seul → gras.

**Écart à la fiche [V]** : la fiche proposait un parcours e2e (clavier, `aria-pressed`). Je l'ai écrit et exécuté : **vert, mais il
survivait aux trois mutations** (3 passés avec chacune, construit à chaque fois ; avec `&` → `|` aucun changement d'état du bouton).
Cause constatée : après un geste (Ctrl+I, Ctrl+U) l'état du bouton est celui que Lexical relit du DOM ; la garde ne l'emporte que si
la sélection du DOM reste identique (cas « union » de la relance 1). Je l'ai **retiré** et j'ai écrit l'essai sans écran (Lexical
`createEditor`, `registerRichGuards`, points de sélection exacts, un nœud salué pour que la garde passe, format de la sélection lu) :
déterministe, rien à attendre, aucune retentative. L'essai e2e « relance 1 » est inchangé.
Limite : ce niveau ne passe ni par le clavier ni par le bouton ; il prouve la règle de la garde, pas l'affichage.

**Commandes et résultats réels** :
- Vert sur le produit non modifié : `npx vitest run tests/unit-web/editeur-selection-format.test.ts` → 5 passed.
- Mutations (une à la fois, remises) : M1 (condition l. 124 retirée) → 1 failed, « expected +0 to be 8 » ; M2 (l. 125 retirée) →
  1 failed, « expected +0 to be 8 » ; M3 (`&` → `|` l. 127) → 5 failed (« expected 11 to be +0 », « expected 11 to be 1 »). Les trois tuées.
- `npm run typecheck` sans erreur ; `npm run lint:boundaries` → « Frontières d’architecture : conformes » ; `editeur-selection-format`,
  `editeur-ecrans`, `editeur-liens` (unit-web) → 15 passed.
- Poste : `node_modules` absent au départ ; `npm ci --ignore-scripts` puis `node node_modules/electron/install.js` (pour l'e2e tenté).

**Défauts du produit / demandes au coordinateur** : aucun défaut constaté, aucune demande. [H] `$fitSelectionFormat` ne tourne que
quand un nœud de texte est modifié (via `$fitText`) : un changement de sélection seul ne le déclenche pas.
