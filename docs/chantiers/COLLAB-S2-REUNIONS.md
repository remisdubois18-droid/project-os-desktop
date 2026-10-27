# COLLAB-S2-REUNIONS — Conflits à deux postes, tranche S2 : notes de réunion (A3 et A2)

- **Branche** : `claude/collab-s2-reunions` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-42, UC-09 (réunions)
- **État** : lancé le 2026-10-27 par ORCH (vague 38, après S1)
- **Estimation** [H] : 2 à 3,5 $ (observé pour S1 : 0,77 $ contre 1,5 à 2,5 $ estimés)

## Mission

Exécute la **tranche S2** de `docs/conception/COLLAB_CONFLITS_2026-10-27.md` (§4.2 lignes A2 et A3, §5, §6 « S2 »), après l'avoir **lue en entier** (relecture adversariale §7, limites §8 dont L2, L3, F3, F4). Décisions : D-47, D-48 (« le point gagne en le disant, arbitrage humain, jamais le dernier écrivain en silence » ; clé par champ pour un point d'ordre du jour, préfixée `agenda.<id>.` ; « Saisir » pour A3 ; A2 : « Prendre acte » seul pour l'instant). La tranche S1 (rôles) est fusionnée : prends-la comme modèle (`docs/chantiers/COLLAB-S1-ROLES.md`, `tests/integration/sync-roles-conflits.test.ts`).

À faire (rouge d'abord, puis vert) :
1. **A3 (notes générales de la réunion)** : `meetings/service.ts` — `record` accepte `changes` (clé `generalNotes`), `updateNotes` inscrit `before`/`after` ; sortie sans événement à valeur égale **inchangée** ; `recovery-fields.ts` : `whole` → `update` avec la clé ; libellé lisible dans `ConflictsSection.tsx` (« notes de la réunion »).
2. **A2 (point d'ordre du jour)** : `updateAgendaPoint` inscrit une clé **par champ** : `agenda.<id>.title`, `agenda.<id>.notes`, `agenda.<id>.uncertain` (la clé `title` seule aurait collisionné avec le titre de la réunion). Libellés : « titre du point », « notes du point », « point incertain » ; le point est nommé par son titre, jamais par son identifiant.
3. **Confidentialité (F3, essai obligatoire)** : le texte des notes entre dans `events.changes`. Prouve qu'un compte qui **ne lit pas la réunion** ne voit aucun texte de note dans l'historique (`access/service.ts` `elementEvents`), qu'un invité n'a pas `history.list`, et qu'un compte à écriture partielle de classe `meeting` sans lecture du projet ne lit pas l'historique de la réunion. Si l'essai échoue : arrête-toi, écris-le en « Demandes au coordinateur » (alternative de la conception : ne porter que `{digest, length}`).
4. Les essais `it.fails` **A2 (l. ≈ 1005) et A3 (l. ≈ 1016)** de `tests/integration/sync-capacites-equipe.test.ts` deviennent des `it` **dans cette tranche** ; A5 reste `it.fails` (tranche S3). Ajoute `tests/integration/sync-reunions-conflits.test.ts` (cas du §6 S2 : champs différents du même point → aucun conflit, mêmes valeurs ; deux points différents → aucun conflit ; « Saisir » pour A3 converge ; notes de 100 000 caractères (taille de l'opération, `PULL_TARGET_BYTES`) ; trois postes ; conflit puis « Prendre acte » ; `updateNotes` à valeur égale : pas d'événement).
5. L2/L3 (heure et auteur « modifié le / par ») : **ne les corrige pas** ; ajoute, si la conception le propose (Q8 : **oui, ORCH le décide**), un essai documenté `it.fails` nommé avec son responsable (« port au retour de `sd` T0p ») : ajout permis, pas retrait d'une marque.
6. Aucun changement de protocole, de `authority.ts`, de `conflicts.ts`, de contrat partagé ni de `access/catalog.ts` ; si tu en trouves besoin, écris-le en « Demandes au coordinateur » et arrête-toi.

Preuve : essais rouges d'abord ; `sync-capacites-equipe`, `sync-roles-conflits`, `meetings*`, `recovery-*` (dont `recovery-fields-inventory`), `capture-declarations`, `access.test.ts` verts ; `npm run typecheck` ; lint des frontières ; e2e `tests/e2e/meetings*.spec.ts` (deux passes après `node scripts/build.mjs`) pour montrer que l'écran de la réunion n'a pas bougé. Une relecture adversariale de ton diff avant de pousser.

**Hors mission** : A5 (S3), A6/RV1 (S1, fait), la preuve à deux instances réelles (S4), `src/core/sync/*`, `sync-server/*`, toute fusion de texte (L1).

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/meetings/service.ts` (uniquement `record`, `updateNotes`, `updateAgendaPoint` : inscription des clés `generalNotes` et `agenda.<id>.<champ>` ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/backend/modules/sync/recovery-fields.ts` (uniquement les lignes `meetings.updateNotes` et `meetings.updateAgendaPoint` ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/renderer/features/sync/ConflictsSection.tsx` (uniquement les libellés de clé)
- `tests/integration/sync-capacites-equipe.test.ts` (uniquement A2 et A3 : `it.fails` → `it`, et l'essai L2/L3 `it.fails` ajouté ; A5 reste `it.fails`)
- `tests/integration/recovery-fields-inventory.test.ts` (uniquement l'attente des deux méthodes de réunion, si elle change)
- `tests/integration/sync-reunions-conflits.test.ts` (nouveau)
- `docs/chantiers/COLLAB-S2-REUNIONS.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après la conception de la vague 36 et le retour de S1.
2026-10-27 — Départ vérifié : `claude/scr-integration` = `86487caca8361ba3bbf0c899f840627f23f1e7b0` (identique à `origin/claude/scr-integration`).
2026-10-27 — Essais écrits d'abord : A2 et A3 (`it.fails` → `it`), L2 (`it.fails`, ajout) et `sync-reunions-conflits.test.ts` (16 essais) ; constat rouge : 14 échecs (A2, A3 et 12 du nouveau fichier ; F3 « le propriétaire voit le texte » rouge faute de texte dans l'historique, 3 essais de confidentialité verts d'emblée).
2026-10-27 — `meetings/service.ts` : `record` accepte `changes` ; `updateNotes` inscrit `generalNotes` (avant/après) ; `updateAgendaPoint` inscrit `agenda.<id>.title|notes|uncertain` par champ changé. `recovery-fields.ts` : les deux méthodes passent de `whole` à `update` (clés `generalNotes`, `agenda.{id}.title|notes`). `ConflictsSection.tsx` : libellés « notes de la réunion », « titre du point », « notes du point », « point incertain », le point nommé par son titre lu dans la copie du poste (jamais l'identifiant), entité « Réunion ». Essais verts.
2026-10-27 — Essais F3 (confidentialité) verts : compte sans lecture de la réunion, invité sans `history.list`, écrivain partiel non invité : aucun texte de note dans l'historique ; le propriétaire le voit (essai discriminant). Aucune alternative `{digest, length}` nécessaire.
2026-10-27 — Relecture adversariale du diff : voir « Relecture » ci-dessous. Poussé sur `claude/collab-s2-reunions`.

## Relecture adversariale (diff de la tranche)

- `before` de `updateNotes` lu avant l'`UPDATE` (ligne `ensureDetails`) ; sortie sans événement à valeur égale inchangée (essai).
- `title` : `after` est le titre rogné (celui qui est écrit), `before` le titre en place ; titre vide ou égal → pas de clé. L'incertitude est un booléen : deux postes qui la posent à la même valeur ne se heurtent pas (règle de l'écriture égale, essai) ; un conflit d'incertitude n'existe donc pas.
- Aucune clé `title` nue : pas de collision avec le titre de la réunion (essai de renommage de la réunion contre le titre d'un point).
- Dossier de récupération : la valeur d'un champ non changé (ex. titre égal) n'est plus versée, la valeur changée l'est sous la clé de changement (`agenda.<id>.notes`).
- Limite connue non corrigée : L2/L3 (essai `it.fails` ajouté, il ne diffère que par `meeting_details`).

## Demandes au coordinateur

- `tests/unit/recovery-fields-ecrans.test.ts:132` (hors attribution, non modifié) : l'essai « méthodes `whole` connues » attend `['checklist.rename', 'meetings.updateAgendaPoint', 'meetings.updateNotes']` ; ces deux méthodes de réunion sont désormais des entrées `update` (mission, point 1 et 2). **Rouge constaté** : attendu à mettre à jour en `['checklist.rename']` (et les contrôles « un seul paramètre écrit par appel » ne valent plus pour les réunions, qui n'en ont plus besoin) par le responsable de ce fichier.
- Registre des responsabilités : A2/A3 à inscrire comme livrés sur cette branche une fois fusionnée (non modifié ici).

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
