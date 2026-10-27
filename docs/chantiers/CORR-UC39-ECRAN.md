# CORR-UC39-ECRAN — Écran des connexions « Depuis un outil » : vocabulaire du fichier, correspondances refusées, messages

- **Branche** : `claude/corr-uc39-ecran` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-39
- **État** : lancé le 2026-10-27 par ORCH (vague 34, correction des défauts de la revue d'écrans V11c et de la passe qualité V11q)
- **Estimation** [H] : 3 à 6 $

## Mission

La revue V11c a piloté l'écran de connexion aux quatre outils (Redmine, GitLab, OpenProject, Azure DevOps Server, serveurs simulés). Le parcours va au bout, mais l'écran **parle comme le connecteur de fichiers** et piège la première validation. Corrige, sans changer ni contrat ni descripteur ni moteur :

1. **(majeur)** La fiche d'une connexion à un outil porte l'intitulé « Serveur WebDAV » (cadre du secret et de l'adresse), « Genre : Tableur d'échange (CSV ou Excel) », « Colonne du fichier » et, à l'analyse, « (le fichier sera créé) » / « Nouvelle ligne du fichier ». Pour une source REST : vocabulaire d'un outil (adresse de l'outil, jeton, « ligne de l'outil »), jamais celui d'un fichier. Captures : `uc39-redmine-06-test-connexion`, `uc39-redmine-07-analyse-apercu`, `uc39-redmine-11-refus-401-analyse`.
2. **(majeur)** Textes contradictoires dans le même formulaire : l'introduction dit « Échange par un fichier… aucun réseau ni compte » alors que « Depuis un outil » est sélectionné ; l'aide dit « Le fichier est lu **et écrit** par le réseau » au-dessus de « Lecture seule : rien n'est jamais écrit dans l'outil » ; « Colonne des références… Écrite par Project OS » pour une source en lecture seule. Captures : `uc39-redmine-01-formulaire-haut`, `uc39-redmine-02-formulaire-aide-adresse`.
3. **(majeur)** Les correspondances proposées d'office ne sont pas acceptées par le connecteur : la première validation est refusée pour les quatre outils (« La colonne « Description » n'est pas lue par ce connecteur… », en plus « Priorité », « Début », « Échéance » pour GitLab et Azure). Une source ne doit proposer d'office que des colonnes qu'elle lit ; si un refus reste possible, le message apparaît **à côté du champ fautif ou en haut**, pas en bas après la longue table. Captures : `uc39-*-03b-creation-par-defaut-refusee`.
4. **(majeur)** Version d'API refusée (Azure, « 5.0 ») : « réponse inattendue de l'outil (400) » sans mentionner la version d'API ni le champ « Version de l'API » qui la corrige. Quand le descripteur porte un paramètre de version d'API et que l'outil répond 400, dire que la version d'API est peut-être la cause et où la changer, **sans nommer d'outil dans le noyau**. Capture : `uc39-azure-13-version-api-refusee`.
5. (mineur) « Forme attendue : [A-Za-z0-9_\-]* » : expression régulière brute montrée à l'utilisateur ; la remplacer par une phrase (lettres, chiffres, tiret…) ou ne rien afficher.
6. (mineur) Azure et OpenProject : le secret est nommé « Mot de passe d'application » alors que l'aide parle de « jeton d'accès personnel » / « clé d'API » : libellé cohérent avec l'aide du descripteur.
7. (mineur) « Référence » dans le formulaire, « Identifiant » dans le résumé de la connexion créée ; aperçu « « » → « Demande 101 » » avec guillemets vides pour l'ancienne valeur ; libellés « Connecteur » / « Projet Redmine… » non en gras comme les autres champs.
8. (mineur) La liste des connexions affiche l'adresse sous l'en-tête « Fichier ».

**Première étape** : lis le rapport V11c, `git grep` les textes cités (ils sont dans `ConnectionForm.tsx`, `ConnectionAccess.tsx`, `SyncPanel.tsx`, `ConnectorsPage.tsx`, `labels.ts`, `sources/RestSourceForm.tsx`, `src/backend/modules/connectors/sources/rest.ts`), puis écris les essais d'écran (`tests/unit-web/connectors-source-form.test.ts`) : pour une source REST, aucun des mots « WebDAV », « Tableur », « fichier sera créé », « Colonne du fichier » n'apparaît ; les correspondances d'office sont acceptées par le connecteur ; message 400 avec version d'API. Constatés rouges, puis verts. e2e `connectors-sources.spec.ts` (deux passes) et `connectors.spec.ts` rejoués verts. Pilote `pilote-10-outils` relancé, captures 01, 02, 03b, 06, 07 relues.

**Hors mission** : `descriptor.ts`, `remote.ts`, contrats partagés, les descripteurs des outils, le connecteur de fichiers lui-même (WebDAV, tableur) hors les points cités, OAuth, écriture, `usable.ts`, `recovery-fields.ts`, `src/core/access/catalog.ts`.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/connectors/ConnectionForm.tsx` (uniquement les textes d'introduction, d'aide et de libellés propres à une source REST, et les correspondances proposées d'office pour une source ; passage accordé le 2026-10-27 par ORCH, P-6 ; CF en arrêt général)
- `src/renderer/features/connectors/ConnectionAccess.tsx` (uniquement le titre et l'intitulé du secret pour une source)
- `src/renderer/features/connectors/SyncPanel.tsx` (uniquement les libellés « fichier » affichés pour une source)
- `src/renderer/features/connectors/ConnectorsPage.tsx` (uniquement l'en-tête de colonne « Fichier » de la liste pour une source)
- `src/renderer/features/connectors/labels.ts` (uniquement si un libellé de genre y manque)
- `src/renderer/features/connectors/sources/RestSourceForm.tsx` (uniquement l'affichage de « Forme attendue »)
- `src/backend/modules/connectors/sources/rest.ts` (uniquement le texte du refus « réponse inattendue (400) »)
- `tests/unit-web/connectors-source-form.test.ts`, `tests/integration/connectors-rest.test.ts`, `tests/e2e/connectors-sources.spec.ts` (uniquement les cas touchés)
- `docs/guide/12-connecteurs-assistants.md` (uniquement les phrases qui décrivent l'écran d'une source)
- `docs/chantiers/CORR-UC39-ECRAN.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après `docs/revue/VERIFICATION_V11C_2026-10-27.md` et `VERIFICATION_V11Q1_2026-10-27.md`.
2026-10-27 — CORR-UC39-ECRAN : défauts 2 à 6 et 8 corrigés, 1 et 7 en partie (reste en demande 1) (essais d'écran rouges puis verts ; e2e `connectors-sources` deux passes et `connectors` verts ; pilote `pilote-10-outils` relancé, captures 01, 02, 06, 07, 09, 13 relues). Voir « Demandes au coordinateur » pour les restes.

## Demandes au coordinateur

1. **Fiche détaillée d'une connexion à un outil** (`ConnectorsPage.tsx`, hors attribution : seul l'en-tête « Fichier » de la liste l'était) : le « Genre » reste « Tableur d'échange (CSV ou Excel) » (liste et fiche), le tableau des correspondances garde « Colonne du fichier » et le maître « Fichier » (la source dit « Source » dans le formulaire et l'analyse), et la légende dit « colonne des références : « Identifiant » » (défaut 7, partie résumé). À étendre à `ConnectorsPage.tsx` (fiche détaillée) avec un libellé de genre dans `labels.ts`.
2. **Script de pilotage `pilote-10-outils.ts`** (dossier `docs/revue/`, hors attribution) : il cherche le secret par `/Mot de passe/` (renommé « Jeton d'accès ou clé d'API » pour OpenProject et Azure, défaut 6) et attend « Rien à synchroniser » après la relance, que « Statut » coché d'office empêche (120 lignes en erreur tant que la correspondance de valeurs n'est pas choisie). À adapter par le propriétaire du dossier.
3. **Décision (point ouvert)** : « Statut » reste proposé d'office (le connecteur le lit). La première application laisse alors toutes les lignes en erreur jusqu'au choix de la correspondance de valeurs (écran prévu à cet effet). Faut-il ne pas le proposer d'office, ou l'indiquer avant la création ? Non tranché ici.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- **Preuve visuelle** : les défauts viennent de la revue d'écrans V11c (`docs/revue/VERIFICATION_V11C_2026-10-27.md`, captures citées dans `docs/revue/captures-v11/`, scripts de pilotage dans `docs/revue/captures-v11/scripts/`, lancés par `xvfb-run -a -s "-screen 0 1600x1000x24" npx playwright test -c docs/revue/captures-v11/scripts/playwright.config.ts pilote-<NN>`). Après correction, relance le pilote concerné, **lis** les nouvelles captures (outil de lecture d'images) et dis ce qui a changé. Ne committe pas de nouvelles captures (dossier hors attribution) : décris-les dans la fiche. Ce n'est pas une recette humaine.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
