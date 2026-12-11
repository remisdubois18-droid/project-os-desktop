# Livraison x-t-essais — situations rejouées de bout en bout (mandat D-288, vague 10, CH-379)

- Branche `claude/project-thread-m7tm5d` (branche que la session désigne, COMMUN § 6), base `d72e199c8efedb4f510ef0b6247fe6b9265a2842`
  (`claude/mandat-autonomie-cp`). Consigne `docs/chantiers/mandat-autonomie/consignes/x-t-essais.md` ; cadrage `cadrage/v8-inventaire-reste.md` (A10).
- Préparation de COMMUN § 6 jouée en entier, sans échec (`apt-get update` ajouté avant `bubblewrap`) ; `git fetch --unshallow` fait,
  `990da057` présent.
- **Statut : livré sur la branche (essais seulement, aucun code du produit).** Deux écarts trouvés, tous deux hors des fichiers de la
  tranche et demandant une décision : ils sont **épinglés** par des essais verts qui décrivent le comportement d'aujourd'hui (pas d'échec
  attendu caché). Un passage est demandé pour une garde d'essais (voir plus bas). Pas encore intégré ni vérifié sur le produit assemblé.

## Ce que le chef de projet peut faire (rejoué sur l'application construite)

Claire refuse une demande avec son motif puis la reprend ; note qu'une école est fermée un jour et lit la même date de jalon au planning,
au Gantt, sur la feuille de route et dans le rapport d'un point, avec le même écart ; reprend un connecteur coupé en cours sans doublon ;
suit une réserve par un ticket GLPI importé en CSV ; mène un atelier (sondage → action proposée → acceptée) et ouvre son tableau blanc.

## Situation par situation

| Situation | Résultat | Preuves |
|---|---|---|
| **S03** demande refusée puis reprise (sans Q11) | **vert du premier coup** (produit) | I `mandat-x-t-s03.test.ts` ; E `mandat-x-t-s03.spec.ts` |
| **S07-c** site fermé | **vert** pour la date gardée, l'écart en jours de travail et le signal dans « Mon travail » ; **écart b** sur la frise | I `mandat-x-t-s07.test.ts` ; E `mandat-x-t-s07.spec.ts` (2 essais) |
| **S07-d** même date, trois vues | **vert du premier coup** | I et E (même fichiers) |
| **S35-b** reprise coupée, rejeu sans doublon | **vert du premier coup** | I `mandat-x-t-s35.test.ts` ; E `mandat-x-t-s35.spec.ts` |
| **S28** réserve liée à un ticket GLPI (CSV) | **vert** pour le premier export, la panne et un ticket créé par l'import ; **écart b** pour un ticket renommé | I `mandat-x-t-s28.test.ts` (4) ; E `mandat-x-t-s28.spec.ts` |
| **Atelier** (sondage → action, OUT-2) | **vert du premier coup** ; lien tableau blanc ↔ réunion absent : **b** (question OUT-2 ouverte) | E `mandat-x-t-atelier.spec.ts` |

Détail :

- **S03.** Méthode fournie « par phases » (livrables, demandes de changement, références). Référence initiale ; C-1 liée au livrable L-1
  (« élément concerné », onglet « Impacts et fins réelles ») ; « Rejeter » exige le commentaire ; aucun écart après le refus ; reprise par
  une nouvelle demande C-2 (aucun état « différée » ni « rouverte » : Q11) ; **panne** : « Approuver » refusé tant qu'aucun impact n'est
  décrit, rien d'écrit ; approbation ; échéance reportée ; « Références » montre « +10 jours de travail » ; l'historique garde le motif
  du refus et l'accord ; nouvelle référence rattachée à C-2 seulement (refusée depuis la demande rejetée).
- **S07-c / S07-d.** Méthode d'essai (« par phases » 1.4.0 plus un type Jalon au planning : aucune méthode fournie n'a de trait `milestone`).
  Fermeture du 3 mars 2027 saisie dans « Mes jours de travail » (jours de l'équipe), jalon glissé du 1er au 3 mars par sa fiche. Même date :
  frise (« jalon le 3 mars 2027 »), Gantt (« 03/03/2027 »), feuille de route du portefeuille, cliché du point. Même écart « +1 jour de
  travail » (le mercredi fermé n'est pas compté) aux « Références » et dans le rapport du point préparé en communication. **Pannes** :
  fermeture retirée → « +2 jours de travail » ; date du jalon effacée → aucune vue n'invente de date. Jalon proche posé sur un jour fermé :
  « Mon travail », « Jalons à surveiller », dit « tombe un jour non travaillé ». La date n'est jamais déplacée (D-136 (4)).
- **S35-b.** Connecteur simulé : tableur d'échange local. **Coupure** au milieu d'« Appliquer » (fichier protégé en écriture au moment où
  la transaction doit le réécrire) : message « Fermez-le, puis relancez l'analyse. Rien n'a été modifié. », aucun objet, fichier intact,
  échec à l'historique ; rejeu : un objet par ligne, références écrites ; rejeu à l'identique : rien. **Donnée manquante** : fichier disparu,
  analyse en problème, rien d'écrit ; revenu : rien à faire.
- **S28.** Fichiers GLPI fabriqués (`tests/fixtures/mandat-x-t/`, LISEZ-MOI). Réserve RS-1 suivie par l'action A-1 (lien simple, préparé par
  le pont comme le fait « Suivre ces réserves »). Premier export par le profil GLPI : ticket 312 rapproché de A-1 par son titre, statut
  repris ; la fiche de la réserve (onglet « Recette ») lit « A-1 … (En cours) ». **Panne** : export sans le ticket 312 → A-1 inchangée,
  lien gardé. Ticket créé par l'import puis changé dans GLPI : retrouvé par son numéro.
- **Atelier.** Sondage créé depuis la réunion, réponses saisies pour les deux présents, clos ; action proposée depuis la synthèse (extrait
  sans nom) ; **coupure** : l'application est fermée avant l'examen ; relancée, la proposition attend, aucune action ; acceptée dans
  l'onglet « Propositions » de la réunion : l'action existe, une fois ; tableau blanc créé à la main dans « Schémas ».

## Écarts (aucun code : hors des fichiers attribués, décision nécessaire)

1. **S28, ticket renommé après un rapprochement par titre (classe b).** Constaté : au second export, le ticket 312 renommé dans GLPI n'est
   plus reconnu, une action A-3 est créée (doublon), la réserve lit toujours A-1 « En cours ». Cause : seule une provenance `import` porte
   une clé externe (contrat `src/core/contracts/entities.ts`, provenance) ; une mise à jour d'import ne touche jamais la provenance
   (`src/backend/modules/imports/service.ts`, mise à jour) ; `src/core/imports/plan.ts` ne cherche les numéros que sur les provenances
   `import`. C'est la limite déjà écrite de CONN-S1b (`docs/chantiers/CONN-S1b-cle-externe.md`, « l'import ne lui en ajoute pas », point
   ouvert 2). Correction possible : contrat (clé externe gardée sur un élément rapproché), écriture de l'import, `plan.ts` (s06-versions
   tient ce fichier en vague 10). Épinglé par `mandat-x-t-s28.test.ts` (« écart constaté ») et l'étape 3 de l'e2e.
2. **S07-c, frise (classe b).** Un jalon ponctuel posé un jour non travaillé n'est pas signalé sur la frise : la barre d'un élément dit
   « jours non travaillés : … » (`TimelineView.tsx`), le point d'un jalon passe par `milestoneTimelineName` (`milestone-marks.ts`) sans ce
   texte. Le signal existe ailleurs (« Mon travail », prouvé). Emplacement et mots à décider. Épinglé par le second essai de l'e2e S07.
3. **S07-c, calendrier par site (classe b, question déjà ouverte).** Rejoué avec une fermeture de l'équipe ; aucun calendrier par lieu.
4. **S03, demande « différée » (classe b, Q11).** Aucun état « différée » ni « rouverte » : la reprise passe par une nouvelle demande.
5. **OUT-2, tableau blanc rattaché à la réunion d'atelier (classe b, question OUT-2).** Ouvert à la main dans « Schémas », sans lien.

## Changements visibles

Aucun : la tranche n'ajoute que des essais et des données fictives.

## Contrat et migration

Aucun changement de `src/core/contracts/**`, aucune migration.

## Fichiers ajoutés

- `tests/integration/mandat-x-t-s03.test.ts`, `mandat-x-t-s07.test.ts`, `mandat-x-t-s28.test.ts`, `mandat-x-t-s35.test.ts` ;
- `tests/e2e/mandat-x-t-s03.spec.ts`, `mandat-x-t-s07.spec.ts`, `mandat-x-t-s28.spec.ts`, `mandat-x-t-s35.spec.ts`, `mandat-x-t-atelier.spec.ts` ;
- `tests/fixtures/mandat-x-t/` : `methode-jalons.ts`, trois exports GLPI fabriqués, `LISEZ-MOI.txt` ;
- cette note.

Aucun fichier de `roadmap.ts`, `snapshot.ts`, `plan.ts` n'a été touché : aucun essai n'y a rougi.

## Commandes exécutées et résultats

- Intégration : `npx vitest run tests/integration/mandat-x-t-*.test.ts` → **9 réussis sur 9** (4 fichiers).
- Voisins : `baselines`, `bao-7-points` (intégration), `imports-profils`, `bao17-feuille-de-route` (unit) avec les essais de la tranche →
  **8 fichiers, 66 réussis**.
- `tests/unit/` complet → **11 801 réussis, 49 ignorés, 1 échoué** : `onglets-projet-garde` (voir « Passages ») ; la même garde échoue
  déjà sur la base `d72e199c8` (rejouée seule dans un arbre de la base : 1 échoué, par `mandat-atelier-exigence.spec.ts:106`).
- `npm run typecheck` → 0 ; `npm run lint:boundaries` → « conformes » ; `npm run lint:overlaps` → « aucun chevauchement trouvé ».
- e2e, `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichier> --trace off`, un fichier à la fois, tête
  finale : `s03` 1/1, `s07` 2/2, `s28` 1/1, `s35` 1/1, `atelier` 1/1.

## Mutations (une à la fois, puis restauration par `git checkout -- <fichier>`)

| Mutation | Essai | Résultat |
|---|---|---|
| `snapshot.ts` : échéance du cliché nulle | I S07 | 1 rouge |
| `roadmap.ts` : jalons jamais placés | I S07 | 1 rouge |
| `report-values.ts` : écart du point en jours du calendrier | I S07 | 2 rouges |
| `plan.ts` : rapprochement par titre coupé | I S28 | 2 rouges |
| `plan.ts` : rapprochement par numéro de ticket coupé | I S28 | 1 rouge (après ajout de l'essai « ticket créé par l'import » ; survivait avant) |
| `connectors/files.ts` : écriture du fichier sautée | I S35 | 1 rouge |
| `reminders/due-label.ts` : « tombe un jour non travaillé » jamais dit | E S07 (« Mon travail ») | 1 rouge |

## Commits

- `b9b0196c124230a3a4032da02616148e99651fd6` — essais des cinq situations.
- `849c55f37d319aea3895e4eaa81866c4dd25bfff` — suites de la relecture indépendante.
- Le commit de cette note suit.

## Relecture indépendante (agent en lecture seule, sans mes conclusions)

Retenu : les deux écarts n'étaient plus des « échecs attendus » qui passeraient pour n'importe quelle cause, ils sont épinglés par des
essais verts ; l'e2e S28 protège de nouveau ses étapes 1 et 2 ; cause de S28 replacée (contrat et CONN-S1b, classe b) ; signal existant
de S07-c prouvé (« Mon travail ») ; titre de l'essai S35 et en-tête S07 alignés sur ce qu'ils font ; panne « fichier disparu » précisée ;
commentaire d'une donnée d'essai corrigé.

Non retenu, avec la raison :

- *Coupure S35 après le renommage du fichier (transaction non validée, processus tué)* : non jouable sans injecter une panne dans le code
  du produit ; `restore()` du fichier existe pour ce cas. Limite écrite ici.
- *Garde des onglets* : un autre accès contournerait la garde ; passage demandé.
- *Panne de l'atelier par arrêt brutal* : fermeture propre seulement ; le sondage est ouvert et clos par le pont (comme les essais voisins).
- *Gantt de l'intégration S07 calculé par `planningSpan`* : c'est la règle de l'écran ; l'écran est prouvé par l'e2e.

## Choix de la session, à confirmer

- « Site fermé » rejoué comme une fermeture de l'équipe (pas de calendrier par lieu).
- S28 : réserve et action de suivi préparées par le pont, par le même lien que « Suivre ces réserves ».
- La consigne range « OUT-2 » avec la reprise de connecteur ; la cartographie (`EXT-F-transverse.md`) nomme OUT-2 l'atelier. Les deux
  sont couverts ; nommage à harmoniser par la coordination.

## Passages demandés à la coordination

- `tests/unit/onglets-projet-garde.test.ts`, liste des exceptions : ajouter
  `{ fichier: 'tests/e2e/mandat-x-t-atelier.spec.ts', motif: 'Propositions', nombre: 1, raison: 'Réunion : étape « Propositions » de la barre de la réunion ouverte (`MeetingView.tsx`), pas la barre du projet ; la proposition de l’atelier y est acceptée (mandat D-288, x-t-essais, CH-379).' }`
  et la même entrée pour `tests/e2e/mandat-atelier-exigence.spec.ts` (ligne 106, intégration de la vague 9), qui rend la garde déjà rouge
  sur la base.
- Si la décision de l'écart 1 est prise : contrat de la provenance, `imports/service.ts` (mise à jour), `plan.ts` (`byExternal`), puis
  remplacer l'essai « écart constaté » de S28 par l'attente « retrouvé par son numéro, sans doublon ».

## Phrases du guide pour la coordination

Aucune.

## Questions pour le propriétaire

1. Quand un ticket GLPI importé est reconnu par son titre sur une action déjà créée dans Project OS, faut-il retenir son numéro sur cette
   action, pour la retrouver ensuite même si le ticket est renommé ? (Choix prudent : rien n'est changé ; un doublon apparaît aujourd'hui.)
2. Sur la frise, un jalon posé un jour où le site est fermé doit-il le dire, comme le fait déjà « Mon travail » ?

## Limites

- Q12 : aucun poste Windows, aucun GLPI réel, aucun fichier Office réel joué ; exports GLPI fabriqués.
- Tout est vérifié sous Linux (root, xvfb) sur l'application construite, pas sur le produit assemblé.

## Relance 1 (relecture de la coordination, moment C) — textes seulement

- `mandat-x-t-s28.spec.ts` : titre aligné sur l'écart épinglé (« non reconnu, doublon A-3 », question 1) ; `mandat-x-t-s28.test.ts` :
  en-tête aligné (plus de « sans doublon » ni de « ROUGE CONNU »), réserve nommée RS-1.
- `mandat-x-t-s35.test.ts`, `mandat-x-t-s35.spec.ts` : « OUT-2 » retiré (OUT-2 reste l'atelier).
- `mandat-x-t-s07.spec.ts` : renvoi à la question 2 de la note ; commentaire de `ecartsLus` corrigé (il ne lit que « Références »).
- Rejoué : `npx tsc -p tsconfig.node.json` → 0 ; intégration S28 et S35 → 5/5 ; e2e S28 et S35 → 2/2. Aucun code du produit touché.
- La coordination pose elle-même les exceptions de `onglets-projet-garde` et le nommage OUT-2 de la consigne et du cadrage.
