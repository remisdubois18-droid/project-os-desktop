# Livraison doc-b1 — Doc-B1 : relevé de décisions et procès-verbal de mise en production (L2.3-b, L2.3-c)

Branche `claude/mandat-doc-b1`, base `d826d5f7d`. Mandat D-288, Lot 2 · vague 1. Données fictives seulement.

## Ce qui est livré (résultat vérifié sous Linux)

Deux modèles neutres ajoutés à la bibliothèque générique (`src/core/documents/library-deliverables.ts`), en version 1,
après les quatre livrables de BAO-13. Aucun autre code touché : ils empruntent les blocs, la génération, les versions, la
liaison par le nom, la validation des correspondances (UC-24) et la garde de lecture existantes.

- `generique.releve_decisions` — « Relevé de décisions (modèle générique) » : nom, code, responsable, date du relevé ;
  tableau `decisions` (`ref`, `titre`, `decideur`, `date_decision`, `statut`). Les colonnes portent les noms des champs
  du type « Décision » de toutes les méthodes fournies (`decideur`, `date_decision`).
- `generique.pv_mep` — « Procès-verbal de mise en production (modèle générique) », calqué sur `generique.pv_recette` :
  objet, version mise en production (`version_livree`), fenêtre (`fenetre`), participants ; tableau
  `mises_en_production` (`ref`, `titre`, `changement`, `debut`, `fin`, `statut`) ; retour arrière prévu
  (`retour_arriere`) ; réserves (texte `reserves` et tableau `reserves_suivies`) ; texte d'aide « À compléter par une
  personne habilitée. Formulations possibles : « go », « go avec réserves », « no-go ». » ; `decision`, `date_decision`,
  `signataires` (mêmes noms que le PV de recette) ; trois lignes de visa vides.

Règles tenues : aucun nom d'organisation, aucune règle Exempleville, aucun « Expression_Besoin » (garde `bao13-gardes`
verte sur le catalogue à neuf modèles) ; décision, date et signataires jamais préremplis ni reliés par le nom, sur
chacune des méthodes fournies qui ont un type Document ; aucune validation ni décision prise à la place d'une personne.

## Choix de la session, à confirmer

- Relevé : **toutes les décisions du projet** (question de la cartographie L2.3-b). Le modèle ne fixe pas le filtre (il
  est porté par la correspondance) ; sa description et le guide disent de relier la liste aux décisions avec le filtre
  « Tous », qui est d'ailleurs celui que l'écran propose. Un relevé limité à une réunion ou à un comité reste possible
  par le filtre ou une restriction de liste, sans changer le modèle.
- PV de mise en production : contenu minimal = décision go/no-go, fenêtre, changement, retour arrière prévu, réserves,
  signataires, visas (question de la cartographie L2.3-c). Rien n'est relié d'office ; pas de bouton dédié (geste
  « Créer ce livrable » : tranche Doc-B2, L2.3-l).

## Vérifications exécutées

| Preuve | Commande | Résultat |
|---|---|---|
| U rouge sur la base | `flock … npx vitest run tests/unit/documents.test.ts` (essais écrits avant le code) | 7 échecs (modèles absents), 25 réussites |
| I rouge sur la base | `flock … npx vitest run tests/integration/doc-b1-modeles.test.ts` | 5 échecs (« Ce modèle ne figure pas … dans la bibliothèque ») |
| E rouge sur la base | `library-deliverables.ts` de la base, build, `run-e2e.mjs tests/e2e/doc-b1-modeles.spec.ts` | échec : carte « Procès-verbal de mise en production » introuvable |
| U + I verts | `flock … npx vitest run tests/unit/documents.test.ts tests/integration/doc-b1-modeles.test.ts` | 37 réussites |
| E vert | `flock … sh -c 'node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/doc-b1-modeles.spec.ts --trace off'` | 1 réussite |
| Types | `flock … npm run typecheck` | sans erreur |
| Gardes | `npm run lint:boundaries` ; `npm run lint:overlaps` | conformes ; aucun chevauchement |
| Voisins | `flock … npx vitest run` sur 59 fichiers documentaires et de garde | 944 réussites, 4 échecs (catalogue figé, ci-dessous) |
| E voisins | `run-e2e.mjs doc-b1 bao13-modeles-livrables documents.spec.ts` | 4 réussites, 2 échecs (`toHaveCount(7)` reçoit 9) |
| Mutations | décision préremplie (`'go'`) ; `{{signataires}}` → `{{chef_projet}}` ; colonne `decideur` retirée ; aide qui choisit « go » | chaque mutation rougit au moins un essai (5, 3, 4, 2 échecs) ; restauré, vert |

Essais (fichiers) :
- `tests/unit/documents.test.ts`, bloc « Doc-B1 » : catalogue (clés, versions, place des sept modèles d'avant),
  emplacements attendus écrits à la main, emplacements saisis seuls dans leur paragraphe, liaison par le nom sur les
  méthodes fournies (décision, date, signataires jamais reliés ; liste des décisions jamais reliée seule), rendu du relevé
  (toutes les décisions vivantes, décision supprimée absente, décideur absent signalé), rendu du PV sans saisie, UC-24
  (décideur renommé dans une nouvelle version de méthode : correction proposée).
- `tests/integration/doc-b1-modeles.test.ts` (nouveau) : génération réelle par l'API (méthode fournie « Services et
  changements » 2.2.0) puis relecture de `word/document.xml` dans le DOCX produit et de l'aperçu ; **panne** : publication
  refusée tant que la décision n'est reliée à rien ; **accès limité** : en équipe, un compte qui ne lit pas les décisions
  est refusé (`FORBIDDEN`, `generation_unread`, message qui ne nomme pas la décision), aucune version écrite ; un compte
  qui les lit génère le relevé ; valeurs saisies par une personne reprises telles quelles.
- `tests/e2e/doc-b1-modeles.spec.ts` (nouveau) : Modèles de documents → aperçu → « Ajouter à mes modèles » → « Choisir
  la méthode » → « Relier automatiquement les champs de même nom » → liste des décisions et ses colonnes reliées par
  l'écran (filtre « Tous ») → « Enregistrer les liens » → « Publier la version 1 » → projet, onglet Documents,
  « Générer un document » ; le relevé généré contient les trois décisions. Le PV de mise en production : ajout et
  méthode par l'écran, correspondances et publication par l'API (comme BAO-13), génération par l'écran ; décision
  rendue « [Valeur absente : …] ».

## Changement visible et effets sur l'existant

- Le panneau « Modèles fournis » montre **neuf** cartes au lieu de sept (`documents.library` rend deux entrées de plus).
  Aucun espace ni projet existant n'est touché : une copie déjà ajoutée garde sa version ; pas de migration ; pas de
  changement de contrat.
- Six assertions existantes **figent l'ancien catalogue** et rougissent ; elles ne sont pas dans les fichiers attribués
  à la tranche, donc non modifiées ici (passages exacts dans le compte rendu structuré, questions ouvertes) :
  `tests/unit/bao13-gardes.test.ts` (« sept modèles »), `tests/unit/bao13-liaison.test.ts` (« exactement les quatre
  modèles de livrables »), `tests/integration/bao13-bibliotheque.test.ts` (« BAO-13 R1 — catalogue »),
  `tests/integration/documents.test.ts` (« bibliothèque : modèles anonymes… »), `tests/e2e/bao13-modeles-livrables.spec.ts`
  et `tests/e2e/documents.spec.ts` (`toHaveCount(7)`). Constat exécuté : ces six-là échouent sur le compte (9 au lieu de
  7) ; dans 59 fichiers voisins (documents, BAO-13, BAO-14, CR-MODELE, D-231, gardes du guide, des onglets et des frontières), les 944 autres essais restent verts, ainsi que les quatre autres e2e rejoués (`bao13-modeles-livrables` bilan, `documents.spec.ts` × 2, `doc-b1`).
- Guide 08, § Bibliothèque générique : « sept » → « neuf », et un paragraphe sur les deux modèles.

## Limites et points ouverts

- Rien n'est intégré au produit assemblé ; Windows et Word réel (ouverture du DOCX produit) non vérifiés.
- Pas de correspondances fournies avec le modèle (contrairement au CR-MODELE, `library-minutes.ts`, hors tranche) : la
  personne relie la liste et les colonnes, ou la tranche Doc-B2 (« Créer ce livrable ») les proposera.
- La suite complète n'a pas été rejouée ; seuls les fichiers documentaires voisins l'ont été.
