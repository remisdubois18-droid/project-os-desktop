# CORR-V11C-RESTES — Restes de la revue d'écrans V11c : fiche détaillée d'une connexion à un outil, message de dossier, largeurs d'aperçu

- **Branche** : `claude/corr-v11c-restes` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-39, UC-02, UC-03, UC-06, UC-25
- **État** : lancé le 2026-10-27 par ORCH (vague 35, suite de CORR-UC39-ECRAN, CORR-V11C-DOCS et CORR-UC06-MENU)
- **Estimation** [H] : 2 à 4 $

## Mission

Les trois corrections précédentes ont laissé, dans leurs « Demandes au coordinateur », des restes hors de leurs fichiers attribués. Les voici, tous cadrés par `docs/revue/VERIFICATION_V11C_2026-10-27.md` (défauts et captures cités) :

1. **Fiche détaillée d'une connexion à un outil** (défauts 1 et 7, reste) : dans `ConnectorsPage.tsx`, le « Genre » reste « Tableur d'échange (CSV ou Excel) » (liste et fiche), le tableau des correspondances garde « Colonne du fichier » et le maître « Fichier » (le formulaire et l'analyse disent déjà « Source »), et la légende dit « colonne des références : « Identifiant » » pour une colonne nommée « Référence » dans le formulaire. Pour une connexion à un outil (source REST ou standard), utiliser le vocabulaire d'un outil, avec un libellé de genre dans `labels.ts`. Reprends les mêmes critères de détection que `ConnectionForm.tsx`/`ConnectionAccess.tsx` (`SOURCE_REMOTE_KINDS`). Captures : `uc39-redmine-04-connexion-creee`, `uc39-redmine-11-refus-401-analyse`.
2. **Message d'un mauvais dossier** (défaut 17 ; reste de CORR-V11C-DOCS) : `src/backend/workspace/manager.ts` (≈ l. 378) écrit « fichier attendu : 01a17c30-…/versions/v1-N-1 Note.docx ». Nomme le fichier par son nom lisible (sans l'identifiant de document ni le préfixe de version interne), sans changer la vérification elle-même. Si l'alerte est placée par la page d'accueil et non par `FolderSettings.tsx`, dis dans « Demandes au coordinateur » quel composant la place ; ne le modifie que s'il est dans la liste ci-dessous. Capture : `uc02-06-refus-mauvais-dossier`.
3. **Colonne « Origine » des documents** (défaut 20) : `documents.css` : le texte passe à un mot par ligne ; élargir la colonne ou la rendre fluide. Capture : `uc25-01-fiche-document`.
4. **Aperçu du second export d'un import** (défauts 10 et 12 ; reste de CORR-UC06-MENU) : `imports.css` : la colonne « Détails » est coupée à droite (largeur minimale des colonnes `.imports-preview .imports-col-*`, `select { width: auto }`) ; les boutons « Annuler ce lot… » grisés ont un contraste faible. Et dans l'étape 2 de `ImportWizard.tsx` (tableau des correspondances), une colonne « Ne pas importer » affiche « Proposé : Priorité » (profil Redmine : la suggestion générique propose « Priorité » alors que le profil ne l'accepte pas comme destination) : n'affiche la proposition que si elle est réellement applicable, ou dis-le clairement. Captures : `uc06-08-apercu-second-export`, `uc06-11-lots-liste`, `uc06-03-profil-applique-haut`.
5. **Scripts de pilotage** : `docs/revue/captures-v11/scripts/pilote-10-outils.ts` cherche le secret par `/Mot de passe/` (renommé « Jeton d'accès ou clé d'API » pour OpenProject et Azure) et attend « Rien à synchroniser » après la relance, que « Statut » coché d'office empêche (120 lignes en erreur tant que la correspondance de valeurs n'est pas choisie) ; `pilote-50-onenote.ts` clique « Aperçu fidèle (PDF) » sur un `.one`, bouton désormais désactivé voulu. Adapte les deux scripts aux textes et comportements corrigés (sans rien décider sur « Statut » : voir hors mission).

**Première étape** : lis le rapport V11c et les « Demandes au coordinateur » de `CORR-UC39-ECRAN.md`, `CORR-V11C-DOCS.md`, `CORR-UC06-MENU.md` ; écris d'abord les essais d'écran (nouveaux fichiers de `tests/unit-web/`) et un essai de service pour le message du dossier (`tests/unit/`, jamais d'import du service dans `tests/unit-web/` : le projet de types de l'interface n'a pas les types de Node) ; constatés rouges, puis verts. `npm run typecheck` **obligatoire** avant de pousser (une correction précédente l'a cassé). Pilotes relancés : captures relues.

**Hors mission** : la décision sur « Statut » proposé d'office (120 lignes en erreur jusqu'au choix de la correspondance de valeurs : décision du propriétaire), la disparition automatique des notifications, `plan.ts`, `mapping.ts`, `profiles.ts`, les contrats partagés, le moteur de connecteurs, `descriptor.ts`, `remote.ts`.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/connectors/ConnectorsPage.tsx` (uniquement la fiche détaillée et la liste d'une connexion à un outil : genre, colonne des références, maître ; passage accordé le 2026-10-27 par ORCH, P-6 ; CF en arrêt général)
- `src/renderer/features/connectors/labels.ts` (uniquement les libellés de genre et de maître pour une source)
- `src/backend/workspace/manager.ts` (uniquement le texte du message « fichier attendu » d'un mauvais dossier des documents)
- `src/renderer/features/documents/documents.css` (uniquement la colonne « Origine »)
- `src/renderer/features/imports/imports.css` (uniquement la largeur du tableau d'aperçu et le contraste des boutons « Annuler ce lot… » grisés)
- `src/renderer/features/imports/ImportWizard.tsx` (uniquement l'étape 2 : la proposition affichée quand la destination est « Ne pas importer »)
- `docs/revue/captures-v11/scripts/pilote-10-outils.ts`, `docs/revue/captures-v11/scripts/pilote-50-onenote.ts` (uniquement l'adaptation aux textes corrigés)
- `tests/unit-web/connexion-outil-fiche.test.ts`, `tests/unit/workspace-dossier-message.test.ts` (nouveaux), `tests/unit-web/connectors-source-form.test.ts`, `tests/unit-web/import-profil-neutre.test.ts` (uniquement les cas touchés)
- `docs/chantiers/CORR-V11C-RESTES.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après les « Demandes au coordinateur » des trois corrections.
2026-10-27 — Essais rouges puis verts (`connexion-outil-fiche`, `workspace-dossier-message`, `import-profil-neutre`) ; corrections : `connectionFacts` (labels.ts, ConnectorsPage.tsx), `expectedFileName` (manager.ts), `columnProposal` (ImportWizard.tsx), CSS des trois écrans, deux pilotes adaptés. Typecheck (Node et interface) et frontières conformes ; six e2e verts ; pilotes 10, 20, 40, 50 relancés, captures relues (non commitées).
  - Captures : `uc39-redmine-04`/`-11` : genre « Connexion à un outil (lecture seule) » en liste et en fiche, maître « Source » ; `uc02-06` : « fichier attendu : N-1 Note.docx » ; `uc25-01` : colonne « Origine » sur plusieurs mots par ligne ; `uc06-03` : plus de « Proposé : Priorité » sous « Ne pas importer » avec le profil Redmine ; `uc06-11` : « Annuler ce lot… » grisé lisible ; `uc06-08` : améliorée mais « Détails » encore partiellement hors écran à 1 280 px (voir demandes).
  - Limite : `columnProposal` masque la proposition d'une colonne ignorée seulement si le profil a posé `externalSource` (profils à numéro de ticket) ; un profil sans clé externe garde la proposition générique.

## Demandes au coordinateur

- **Alerte du mauvais dossier (défaut 17)** : le message de `manager.ts` est corrigé (« fichier attendu : N-1 Note.docx »). Constaté au pilote 40 : une seconde alerte, « Un fichier conservé référencé par la base est absent… », s'affiche en même temps ; elle vient de l'accueil / de l'erreur d'ouverture (hors fichiers attribués), pas de `FolderSettings.tsx`. À arbitrer par le coordinateur : la juger redondante ou non.
- **Aperçu du second export (défaut 10)** : à 1 280 px de large, le tableau d'aperçu de l'étape 3 (`PreviewStep`, non attribuée) reste plus large que l'écran ; « Détails » est partiellement visible, le reste par défilement horizontal. Une mise en page en deux lignes par ligne d'import demande l'étape 3 de `ImportWizard.tsx` : à attribuer si le propriétaire le veut.
- **« Statut » coché d'office** (hors mission, inchangé) : le pilote Azure crée 0 élément sur 30 tant que la correspondance de valeurs n'est pas choisie ; le pilote le constate maintenant sans échouer.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- **Preuve visuelle** : les défauts viennent de la revue d'écrans V11c (`docs/revue/VERIFICATION_V11C_2026-10-27.md`, captures citées dans `docs/revue/captures-v11/`, scripts de pilotage dans `docs/revue/captures-v11/scripts/`, lancés par `xvfb-run -a -s "-screen 0 1600x1000x24" npx playwright test -c docs/revue/captures-v11/scripts/playwright.config.ts pilote-<NN>`). Après correction, relance le pilote concerné, **lis** les nouvelles captures (outil de lecture d'images) et dis ce qui a changé. Ne committe pas de nouvelles captures (dossier hors attribution) : décris-les dans la fiche. Ce n'est pas une recette humaine.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
