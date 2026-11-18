# CONN-M365 — Outlook et Microsoft 365 (agenda, invitations, courriel)

- **Branche** : `claude/conn-m365`
- **UC** : UC-39, UC-29, UC-32
- **État** : prévu — moment A du 2026-11-18 (D-253) ; passe à « actif » au lancement de la session
- **Niveau du modèle** : **niveau 3, Fable 5.2** (jetons de connexion : sécurité), signalé au propriétaire
- **Mission** : Relier l'outil à Outlook et Microsoft 365 par Microsoft Graph : connexion **OAuth 2.0 avec PKCE** par le navigateur du système et une adresse de retour locale (bibliothèques officielles de Microsoft sous licence MIT, à évaluer), identifiant d'application **configurable** (déclaré par le service informatique de l'organisation, jamais codé en dur), jetons gardés au coffre chiffré, jamais en clair ni au journal, révocation et déconnexion ; **lecture de l'agenda** (événements d'une période → proposés comme réunions du projet, avec accord) ; **invitation Outlook** et **envoi d'un courriel** depuis le compte de la personne, avec aperçu exact et accord, par un panneau de réunion (voir les précisions du moment A). Essais contre un **serveur Graph simulé** et un faux fournisseur d'identité ; aucun vrai compte. Levée de la pause des connecteurs pour Microsoft 365 seulement (décision du propriétaire du 2026-11-18, D-253).

## Résultats attendus

Connexion, agenda, invitation et courriel essayés sur serveur simulé ; refus nets sans connexion ; guide ch. 12 ; liste exacte de ce que le service informatique doit déclarer (permissions demandées, adresse de retour).

## Fichiers attribués (seuls modifiables)

- `src/core/connectors/catalog/microsoft-graph.ts`
- `src/core/connectors/microsoft/**`
- `src/backend/modules/connectors/microsoft/**`
- `src/backend/modules/connectors/oauth*.ts`
- `src/renderer/features/connectors/microsoft/**`
- `src/core/contracts/api/connectors.ts`
- `tests/unit/conn-m365-*.test.ts`
- `tests/integration/conn-m365-*.test.ts`
- `tests/e2e/conn-m365-*.spec.ts`
- `tests/fixtures/conn-m365/**`
- `docs/chantiers/CONN-M365-OUTLOOK.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- src/core/access/catalog.ts (entrées des méthodes nouvelles seulement)
- docs/guide/12-connecteurs-assistants.md (une section « Outlook et Microsoft 365 »)

## Règles de la session (communes aux chantiers de D-253)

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

## Précisions du moment A pour CONN-M365

- **OAuth générique et réutilisable** (décision technique de l'orchestrateur) : ce chantier reprend la tranche CF5 de la
  session CF (OAuth 2.0 avec PKCE, état de l'autorisation, adresse de retour locale) dans `src/backend/modules/connectors/oauth*.ts`,
  pour qu'elle serve plus tard à Google et Atlassian ; CF5b (messagerie par OAuth) et CF6 (Microsoft) lui sont transférées
  (fiche CF annotée ; Planner n'est plus la première ressource : l'agenda et le courriel Outlook le remplacent).
- **Réutilise** l'aperçu exact, l'accord, l'empreinte et la trace d'envoi de `src/backend/modules/connectors/mail-service.ts`,
  et l'agenda entrant à confirmation (`UC39.agenda-entrant` : `calendar.ts`, `ics.ts`) : aucun second mécanisme.
- **Bornes** : pas de bouton dans les onglets Réunions ou Communications (zone en pause et chantier BAO-9) ; l'invitation et
  l'envoi d'un compte rendu passent par un panneau inscrit au point d'extension `meetingPanels` (`src/renderer/features/types.ts`).
- **Ouverture du navigateur** : aucune méthode ne le permet aujourd'hui (`shell.ts` n'a que `openPath`) et `src/main/**`,
  `types.ts`, `backend-app.ts` te sont interdits. Écris dès le départ la **demande M365-D1** (méthode d'ouverture d'une adresse
  d'autorisation, limitée à une liste d'hôtes), et construis tout derrière une interface injectée, essayée avec un faux.
- Passages bornés permis, annoncés : inscription des gestionnaires dans `src/backend/modules/connectors/index.ts` ; ajout à
  `src/backend/modules/connectors/migrations.ts` (et l'empreinte dans `tests/unit/migrations-frozen.test.ts`) ; une ligne de
  dépendance dans `package.json` pour la bibliothèque officielle de Microsoft (licence évaluée et écrite d'abord).

## Précisions communes du moment A (revue indépendante du 2026-11-18)

- **Inventaires des écritures** (`tests/integration/recovery-fields-inventory.test.ts`, `tests/integration/f3b-garde-inventaire.test.ts`) :
  toute méthode nouvelle doit y être classée. Tu peux ajouter **les seules entrées de tes méthodes nouvelles** dans
  `src/backend/modules/sync/recovery-fields.ts` (passage borné, annoncé au journal) ; rien d'autre dans `sync/**`.
- **Catalogue des droits** `src/core/access/catalog.ts` : tes entrées dans un bloc commenté à ton nom de chantier, aucune
  ligne existante modifiée, **aucun groupe nouveau** dans `ACCESS_GROUPS` (la grille des droits est en pause).
- **Contrats** : par dérogation au § 7 de `docs/CONTRACTS.md` (D-253), seul le chantier à qui un contrat est attribué le
  modifie ; il écrit dans sa fiche le texte de sa ligne de journal, que l'orchestrateur verse au § 8 à l'intégration.
- `docs/formats/MATRICE.md` est **généré** : ne le modifie pas ; l'orchestrateur le régénère à l'intégration.
- **Feuilles de style** : aucune couleur codée en dur nouvelle ; seulement les variables de `src/renderer/styles.css`
  (le thème sombre, UI-SOMBRE, est intégré en dernier).
- Réutilise l'existant avant d'écrire : cherche la fonction voisine (aide unique, CH-12) et dis dans ton rapport ce que tu as repris.

## Demandes au coordinateur

(aucune)

## Questions au propriétaire

(aucune)

## Journal

- 2026-11-18 : fiche écrite et chantier lancé par l’orchestrateur (D-253).
