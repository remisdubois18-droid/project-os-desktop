# COM-1a — Espace « Communications » (modèles prêts à copier-coller)

- **Branche** : `claude/com-1a-communications` (depuis `claude/scr-integration`)
- **UC** : UC-23 à UC-25, UC-32
- **État** : actif — lancé le 2026-10-25 par ORCH (vague 11)
- **Source** : `docs/revue/cadrages/CADRAGE_P2-COMM.md` et contre-revue `REVUE_P2-COMM.md` ; RC-6, RC-9, RC-10, RC-12, RC-15
- **Estimation** [H] : 6-10 h d'agent.

## Mission

COM-1a — Espace « Communications » (RC-6, 9, 10, 15) : Texte prêt à copier ; aucun envoi ni planification. 1) Noyau pur src/core/communications/ : modèle = titre + objet + corps avec variables {{…}} (projet, date, auteur, avancement, retards, décisions attendues, prochaine réunion, prochaine action) résolues depuis computeCockpit et les champs du projet ; valeur absente = « à compléter », jamais inventée ; retards et décisions en puces ; relance = un responsable choisi + ses éléments en retard. Rendus choisis à la copie : texte brut, mail (objet + corps), Teams (Markdown simple), riche (HTML pour Word). 2) Bibliothèque standard en code, générique (aucune règle Exempleville), 6 communications en COM-1a (avancement, compte rendu, décision, relance, alerte de retard, alerte de risque), le reste de la liste validée en COM-1b. « Compte rendu » reprend la version publiée par ses sections (pas de second générateur). 3) Module backend communications : table portée projet (créer, copier un standard, modifier, archiver), migration propre, droits Lecture/Modification du projet. 4) Onglet « Communications » : aperçu aux valeurs réelles, choix du format, « Copier » par le processus principal (clipboard.write texte+HTML). Preuves : tests unitaires des rendus ; intégration (cycle de vie, droits) ; e2e sur l'application assemblée, projet en retard, presse-papiers lu côté principal contenant les retards réels. Pas de suite complète.

Décisions par défaut retenues (non bloquantes) : `project_id` nullable dans la table (permet plus tard des modèles communs à plusieurs projets) ; liste de 16 communications standard proposée comme BROUILLON à valider (6 en COM-1a, le reste en COM-1b), jamais comme règle ; « Word » = collage riche HTML ; aucune adresse ni annuaire. **Ordre d'intégration** : P1a d'abord ; les fichiers partagés ci-dessous sont à modifier au minimum, en ajoutant à la fin des listes (catalogue, registres, index, journal du contrat, table migrations-frozen) pour que la fusion avec P1a et P3a se fasse sans conflit de fond ; la coordination résout les conflits d'ajout.

## Fichiers attribués (seuls modifiables)

- `src/core/communications/**`
- `src/core/contracts/api/communications.ts`
- `src/backend/modules/communications/**`
- `src/renderer/features/communications/**`
- `tests/unit/communications*.test.ts`
- `tests/integration/communications*.test.ts`
- `tests/e2e/communications*.spec.ts`
- `docs/guide/15-communications.md`
- `src/core/contracts/api/index.ts` (uniquement une ligne d'export ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/CONTRACTS.md` (uniquement la ligne du journal ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/access/catalog.ts` (uniquement les entrées de `communications.*` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `tests/unit/access.test.ts` (uniquement le plafond/les cas de `communications.*` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/registry.ts` (uniquement une ligne ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/renderer/features/registry.ts` (uniquement une ligne ; passage accordé le 2026-10-25 par ORCH, P-6)
- `tests/unit/migrations-frozen.test.ts` (uniquement la ligne de la migration `communications.0001` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/main/shell-handlers.ts` (uniquement le gestionnaire de copie presse-papiers ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/main/main.ts` (uniquement l'enregistrement du gestionnaire ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/preload/preload.ts` (uniquement l'exposition de la copie ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/chantiers/COM-1a-communications.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A ; mission corrigée par la contre-revue indépendante). Passages accordés (P-6) sur les fichiers de chantiers à l'arrêt ou sans branche poussée ; P1a (en cours) partage `catalog.ts`, `CONTRACTS.md`, `migrations-frozen.test.ts` : sérialisation à l'intégration par la coordination.

2026-10-25 — COM-1a, commit 1 : noyau pur `src/core/communications/` (modèle, variables, contexte depuis `computeCockpit`, 4 rendus, 6 standards) ; `tests/unit/communications.test.ts` 19 essais verts, tsc noeud et `lint:boundaries` propres.

2026-10-25 — COM-1a, commit 2 : contrat `communications.*` (6 méthodes dont `communications.copy`, réalisée par le processus principal), module backend + migration `communications.0001_init` (`project_id` nullable), droits Lecture/Modification du projet (catalogue + groupe `communications`), empreinte figée. `tests/integration/communications.test.ts` (cycle de vie, isolation, conflit, persistance, droits) + access/migrations-frozen + 9 fichiers d'intégration voisins verts.

2026-10-25 — COM-1a, commit 3 : copie par le processus principal (`createCommunicationsHandlers`, remplace la seule `communications.copy`), onglet « Communications » (liste, standards, éditeur, variables, aperçu, 4 formats, copie), `docs/guide/15-communications.md`, ligne du journal des contrats. Essais : `tests/unit/communications-copie.test.ts`.
2026-10-25 — COM-1a, commit 4 : parcours e2e `tests/e2e/communications.spec.ts` sur l'application assemblée (Electron 44 installé par `node node_modules/electron/install.js`, `node scripts/build.mjs`, `node scripts/run-e2e.mjs`) : retards réels, relance d'un responsable, compte rendu publié, copie texte/mail/Word lue côté principal.

## Demandes au coordinateur

Aucun fichier hors des « Fichiers attribués » n'a été modifié. Demandes (fichiers non attribués, non faits) :

1. **Libellés du journal** : `entityKind: 'communication'` (actions `communications.created`, `updated`, `archived`, `restored`) n'a pas de libellé dans `src/renderer/features/history/JournalPage.tsx` ni dans `src/backend/modules/backup/audit.ts` (comme `finance_capacity: 'Capacité'`) : à ajouter par la coordination (suggestion : « Communication »).
2. **Sommaire du guide** : ajouter la ligne `| 15 | [Communications](15-communications.md) | UC-23 à UC-25, UC-32 |` dans `docs/guide/README.md` et la référence au commit de `STATUS.md` exigée par `docs/guide/verifier-guide.mjs` (la vérification échoue déjà ailleurs dans ce dépôt, commit de référence inconnu de git ici).
3. **Registre des responsabilités, `STATUS.md`** : lignes proposées dans le compte rendu de la session (registre : `COM.*`, requalification de `UC32.compte-rendu-fichier`).
4. **Réplication en équipe** : les communications sont propres au poste (aucune déclaration `replication`). Décision à prendre avant COM-1b : répliquer la table `communications` (portée projet, `tableScopes`) ou la laisser locale.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 000 tests) : `npx tsc --noEmit` (ou le typecheck du dépôt), le lint, les essais ciblés que tu ajoutes ou touches, et les essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucun code Exempleville/DSI dans le noyau ; réserve, remarque, acteur = pack de méthode, hors de ce chantier. Les méthodes prêtes à l'emploi (empreintes figées) ne changent pas.
- Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
