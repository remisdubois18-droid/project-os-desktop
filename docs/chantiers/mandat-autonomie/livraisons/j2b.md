# Livraison j2b — visa « avec réserves » exclu par la méthode, sections « à rédiger » au visa et à la preuve (mandat D-288, vague 4)

- Branche `claude/mandat-j2b`, base `d8e89efb99301f19765665242e219fcc03e574a2` (consigne `consignes/j2b.md`, règles `consignes/COMMUN.md`).
- Décisions du propriétaire appliquées : **D-291, Q14** (« Oui, l'auteur peut l'exclure ») et **D-291, Q23** (« Oui, en le montrant »).
- Lignes : **L2.4-a**, **L2.4-e** (question de `cartographie/L2-jalons.md:115`), **L2.4-h**, **L2.4-i** ; suites de **V2-j2** (Q14) et de
  **V3-doc-b3** (Q23).
- Données fictives (Claire, Marie Martin, Olga). Statut : **livré sur la branche, non intégré** ; « terminé » attend l'intégration et la
  vérification sur le produit assemblé par la coordination.

## Statut

**Livré** (branche poussée, essais verts sous Linux). Restent ouverts : les passages et phrases demandés à la coordination (plus bas),
Q12 (aucun poste Windows ni fichier Office réel joué).

## Ce que le chef de projet peut faire

L'auteur d'une méthode coche, pour un document attendu au niveau « Visas nominatifs », **Un visa « Favorable avec réserves » ne suffit
pas** ; avec un tel visa, Claire voit au jalon ce qui manque et où agir, fait changer le visa en « Favorable », et le jalon passe. Au visa
et à la preuve du jalon, Claire voit combien de sections restent « à rédiger » dans la version concernée ; ce nombre ne bloque rien.

## Lignes couvertes et preuves

| Ligne / geste | Preuve |
|---|---|
| L2.4-a — membre `reserves` (`accepted` par défaut, `excluded`), niveau « visas » seulement ; case du Studio | U `tests/unit/mandat-j2b-preuve.test.ts` (schéma, validation, `withDeliverableEvidence`, libellé) ; UW `tests/unit-web/mandat-j2b-ecrans.test.ts` (case sous les rôles, cochée/non cochée, absente hors visas, lecture seule) ; E `tests/e2e/mandat-j2b-reserves-a-rediger.spec.ts` (case cochée à l'écran, brouillon enregistré `{ level: 'visa', visaRoles: ['sponsor'], reserves: 'excluded' }`, publication 1.1.0 à l'écran) |
| L2.4-e (question l. 115) — visa avec réserves refusé si exclu ; « Défavorable » jamais ; visa changé en « Favorable » fait preuve | U (règle `carrierEvidence`) ; I `tests/integration/mandat-j2b-preuve.test.ts` (refus du jalon, exception justifiée seule possible, changement de visa BAO-21, ancien visa dans l'historique, version 2 gardée avec la décision) ; E (inscription « avec réserves » puis changement à l'écran dans l'encart « Visas ») |
| L2.4-h — manque dit et où agir | UW (ligne « Documents à fournir », `whereToProvide(['reserves'])`) ; E (texte du manque, « faites changer le visa en « Favorable » dans l’encart « Visas »… », « Validé » non proposé au jalon) |
| L2.4-i — comportement d'avant préservé | U « bibliothèque inchangée » (aucune méthode fournie ne porte `reserves`) ; I « méthode sans le membre : le visa avec réserves suffit » ; non-régression `sm17-obligations`, `mandat-l2-preuve-jalon` (I et E) |
| Comparaison des versions (aperçu de migration, `MigrationPanel`) : « preuve exigée modifiée » | U (`diffMethods`) ; I (définitions publiées lues par `methods.get`, comme l'écran ; projet resté en 1.0.0 inchangé ; `projects.migrate` vers 1.1.0 : le même visa avec réserves ne fait plus preuve) |
| (b) Q23 — `sectionsToWrite(blocks)` : une seule règle | U (libellé nommé de doc-b3, ancien libellé « À rédiger dans le document », cellule de tableau ; jamais une autre valeur absente ; marqueur entouré d'espaces compté ; relance 1 : un bloc verrouillé qui peut cacher une section → aucun nombre) ; I (Note de cadrage de doc-b3 sur Services 2.2.0 : 13 ; V2 avec deux sections rédigées : 11 ; V1 relue : 13 ; le jalon passe) |
| (b) au visa : encart « Visas » | UW (« 3 sections à rédiger dans la version 2 — le visa reste possible » sur le circuit, près de « Version à viser », circuits précédents ; rien si non lu ou nul) ; E (« 13 sections à rédiger dans la version 1 — le visa reste possible » au formulaire et sur le circuit ; « 11 … version 2 » après la V2) |
| (b) à la preuve du jalon : « Documents à fournir » | UW (version qui fait preuve, sinon courante ; chargeur réel : aucune lecture en « déclaration simple », version validée lue seulement si elle peut faire preuve) ; E (« 13 sections à rédiger dans la version 1 », puis « 11 sections à rédiger dans la version 2 » une fois la preuve faite ; jalon validé) |
| Panne : version altérée sur le disque | I (lecture refusée, aucun nombre, jalon inchangé) ; UW (`readSectionsToWrite` : échec, fichier altéré, pas un DOCX → `null`, aucun appel sans DOCX intact) ; E (V2 altérée : circuit et visas toujours là, aucun nombre pour la V2, jamais « 0 » ; la V1 intacte garde « 13 ») |
| Accès limité (espace d'équipe simulé, D-291 Q25) | E (Olga lit projet, jalons et éléments, pas le module Documents : ligne « pièce non vérifiable… », ni nombre, ni version, ni nom ; encart « Visas non lus ») ; UW (`callIfAllowed` rend `null` sans appel → aucun nombre ; encart `list: null` → ni nombre ni version) |

Non couvert : aucun.

## Changements visibles (justifiés, testés)

- Studio, document attendu au niveau « Visas nominatifs » : nouvelle case **Un visa « Favorable avec réserves » ne suffit pas**, sous les
  rôles et la version visée, non cochée par défaut. En lecture seule, le texte de la preuve exigée finit par « — Un visa « Favorable avec
  réserves » ne suffit pas » quand l'option est posée.
- « Documents à fournir » : même suffixe dans « preuve exigée : … » ; nouveau manque « visa de Marie Martin (« Sponsor ») avec réserves
  sur la version 2 : la méthode demande un visa favorable sans réserve » ; « Où : faites changer le visa en « Favorable » dans l’encart
  « Visas » de la fiche du document (l’ancien visa reste dans l’historique) ».
- « Documents à fournir », pour un document au niveau pièce, version ou visas : « — 11 sections à rédiger dans la version 2 (pour
  information : le jalon n’en dépend pas) », si le nombre est lu et non nul.
- Encart « Visas » : « 13 sections à rédiger dans la version 1 — le visa reste possible » sous « Version à viser » et sur chaque circuit
  (courant et précédents), si le nombre est lu et non nul.
- Projets existants : aucun changement sans l'option ; une méthode sans le membre se lit à l'identique (essais de non-régression). Un
  document généré sans section « à rédiger », ou une version qui n'est pas un DOCX, ne montre rien de neuf.

## Règles (une seule implémentation chacune)

- `evidenceOf` (`obligations.ts`) rend `reserves` au niveau « visas » seulement (`undefined` = accepté, comme avant ; forme gardée pour ne
  pas changer l'égalité attendue par `sm17-obligations`).
- `carrierEvidence` : `FAVORABLE` ou `FAVORABLE_WITHOUT_RESERVES` selon l'option, dans la boucle des rôles ; « Défavorable » n'est dans
  aucun des deux ; nouveau manque `kind: 'reserves'` ; un visa avec réserves sur une autre version n'est pas cité comme « visé » quand
  l'option l'exclut.
- `withDeliverableEvidence` : `reserves: 'excluded'` gardé au niveau « visas » seulement ; `accepted` n'écrit rien (forme minimale).
- `RESERVES_EXCLUDED_LABEL` : libellé unique (case du Studio, texte de la preuve exigée).
- `validateMethodDefinition` : `reserves` hors du niveau « visas » → bloquant au chemin `deliverables[i].evidence.reserves`.
- `sectionsToWrite(blocks)`, `sectionsToWriteOf(doc)` (null si non lisible, jamais 0), `sectionsToWriteText(n, version)` dans
  `sources.ts`, à côté de `redactionLabel`. La forme du marqueur (`[Valeur absente : …]`) y est reprise par une expression régulière, car
  `wordml.ts` importe `sources.ts` ; l'essai unitaire construit ses blocs avec `missingMarker(redactionLabel(…))` de `wordml.ts`, ce qui
  lie les deux.
- `readSectionsToWrite(projectId, documentId, version)` (`ExpectedDocuments.tsx`, exportée ; lue aussi par `VisaPanel.tsx`, le module
  `docreviews` pouvant importer `projects`) : `.docx` intact seulement, `callIfAllowed('documents.readNative', { documentId, versionId })`,
  `null` sur refus, échec ou fichier non lisible en blocs.

## Contrat et migration

- `src/core/contracts/method-v2.ts` : ajout seul — `RESERVES_RULES`, `ReservesRule`, membre facultatif `reserves` de
  `DeliverableEvidenceSchema`.
- Aucune méthode d'API, aucun droit nouveau, aucune migration (empreinte de `tests/unit/migrations-frozen.test.ts` inchangée).
- Ligne proposée pour `docs/CONTRACTS.md` § 8 :

  | 2026-12-07 | `src/core/contracts/method-v2.ts` (`DeliverableEvidenceSchema.reserves?: 'accepted' \| 'excluded'`, `RESERVES_RULES`, `ReservesRule`) (mandat D-288, tranche j2b ; D-291 Q14) | **Visa avec réserves au jalon.** Membre facultatif de la preuve exigée, valable au niveau `visa` seulement (refusé ailleurs par la validation) : absent ou `accepted`, un visa « Favorable avec réserves » fait preuve, comme avant ; `excluded`, seul « Favorable » fait preuve et le manque `reserves` est dit. « Défavorable » ne fait jamais preuve. | Additif. Aucune méthode fournie ne le porte. Un poste plus ancien refuse une version de méthode qui le porte (schéma strict) ; sans effet en V1 (D-289). |

## Fichiers modifiés

- Code : `src/core/contracts/method-v2.ts`, `src/core/domain/method-validation.ts`, `src/core/domain/obligations.ts`,
  `src/core/documents/sources.ts`, `src/renderer/features/studio/StepDeliverables.tsx`, `src/renderer/features/projects/ExpectedDocuments.tsx`,
  `src/renderer/features/docreviews/VisaPanel.tsx`, `src/renderer/features/docreviews/VisaPanelView.tsx`.
- Guides : `docs/guide/03-methodes-studio.md`, `docs/guide/05-phases-jalons.md`.
- Essais nouveaux : `tests/unit/mandat-j2b-preuve.test.ts`, `tests/integration/mandat-j2b-preuve.test.ts`,
  `tests/unit-web/mandat-j2b-ecrans.test.ts`, `tests/e2e/mandat-j2b-reserves-a-rediger.spec.ts`.
- Note : ce fichier. Aucun autre fichier touché ; `phases.ts` et `docreviews/service.ts` lus seulement, inchangés.
- Signatures exportées de `expectedDocumentRows`, `whereToProvide` et `evidenceWords` inchangées (j3b) ; `whereToProvide` accepte la
  nouvelle sorte `reserves` par le type `EvidenceGapKind` élargi.

## Commandes exécutées et résultats (Linux)

| Commande | Résultat |
|---|---|
| Rouges sur la base (arbre jetable `git worktree add … d8e89efb9`, seuls les essais neufs copiés) : `npx vitest run tests/unit/mandat-j2b-preuve.test.ts tests/integration/mandat-j2b-preuve.test.ts` | 17 rouges, 7 verts (les verts sont les comportements d'avant gardés : « Défavorable », défaut accepté, visa changé, comparaison, bibliothèque, méthode sans membre, panne) ; dont « le schéma refuse `reserves` » et « un visa avec réserves est toujours accepté » |
| idem `tests/unit-web/mandat-j2b-ecrans.test.ts` sur la base | 11 rouges, 1 vert (accès limité de l'encart, déjà vrai) |
| `npx vitest run tests/unit/mandat-j2b-preuve.test.ts` | 16 / 16 |
| `npx vitest run tests/integration/mandat-j2b-preuve.test.ts` | 8 / 8 |
| `npx vitest run tests/unit-web/mandat-j2b-ecrans.test.ts` | 12 / 12 |
| Voisins : `sm17-obligations`, `mandat-l2-preuve-jalon` (I), `mandat-j3-*` (U, I, UW), `bao21-visa*` (U, I, UW), `mandat-doc-b3-*` (U, I, UW), `sm26-changement-version`, `mandat-coord-v2`, `sm02-reference`, `equipe-droits-5-visa-ecran` (rejoué seulement), plus les essais j2b | 24 fichiers, 264 / 264 ; `equipe-droits-5-visa-ecran` vert (aucun passage nécessaire) |
| `npx vitest run tests/unit/` | 756 fichiers verts, 2 ignorés ; 11 156 essais verts, 49 ignorés |
| `npx vitest run tests/unit-web/` | 494 fichiers verts ; 1 rouge `ui-sombre-clair-identique` (« la base est lisible (historique git présent) ») : **rouge aussi sur la base**, dû au clone peu profond de l'environnement, sans lien avec j2b |
| Essais qui lisent les guides (`grep -rl docs/guide tests/unit tests/unit-web`) | 30 fichiers, 404 / 404 |
| `npm run typecheck` | sans erreur |
| `npm run lint:boundaries` | « Frontières d’architecture : conformes. » |
| `npm run lint:overlaps` (statique) | « aucun chevauchement trouvé » |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-j2b-reserves-a-rediger.spec.ts --trace off` | 2 / 2 (parcours complet ; accès limité) |
| Après relecture : j2b (U, I, UW) et voisins vitest, plus `sm17-ecrans-*`, `sm26-ecrans-*` | 26 fichiers, 288 / 288 ; e2e `mandat-j2b-*`, `mandat-l2-preuve-jalon`, `bao21-visa` : 4 / 4 |
| E2e voisins : `mandat-l2-preuve-jalon`, `bao21-visa`, `mandat-j3-go-mep`, `mandat-doc-b3-livrables`, `sm26-changement-version` (avec les deux j2b) | 11 / 11 |

## Mutations (une à la fois, source restaurée par `git checkout --` après chacune)

| Mutation | Changement | Essais rougis |
|---|---|---|
| M1 option ignorée | `favorable = FAVORABLE` | 4 (U M1, U « autre version », I refus du jalon, I exception) |
| M2 défaut inversé | `reserves !== 'accepted' ? …` | 3 (U M2, U « autre version », I « méthode sans le membre ») |
| M3 « Défavorable » accepté | `FAVORABLE_WITHOUT_RESERVES` avec `unfavorable` | 2 (U M3, I « Défavorable ») |
| M4 toutes les valeurs absentes comptées | `l.missing` seul | 3 (U M4, U « texte rédigé », U M5) |
| M5a échec de lecture rendu comme 0 | `catch { return 0 }` dans `readSectionsToWrite` | 1 (UW M5) |
| M5b version non lisible rendue comme 0 | `sectionsToWriteOf` rend `0` | 3 (U M5, UW accès limité, UW M5) |
| M6 `reserves` accepté hors du niveau « visas » | contrôle de validation neutralisé | 2 (U M6, I refus de la méthode) |
| M7 passage bloqué par les sections | ligne « Fourni » soumise à l'absence de sections | 1 (UW « il ne change pas « Fourni » ») |
| M8 lecture en « déclaration simple » (après relecture) | filtre `needsDocumentFacts` retiré du chargeur | 2 (UW chargeur réel) |

M7 ne peut pas se poser dans le noyau sans y ajouter une lecture qu'il n'a pas : `carrierEvidence` et `phases.ts` ne lisent jamais les
sections (I « le jalon passe quand même » et E « jalon validé » avec 11 sections le prouvent sur le produit).

## Reprise après relecture indépendante (agent en lecture seule, sans mes conclusions)

Verdict : aucun défaut grave. Retenu et corrigé :
- **Chargeur de « Documents à fournir » non essayé** (la règle « aucune lecture en déclaration simple » n'était prouvée nulle part) :
  essai UW qui exécute le vrai chargeur ; mutation M8.
- **Essai d'intégration « aperçu de migration » faible** : il lit maintenant les deux définitions publiées par `methods.get` (ce que
  compare `MigrationPanel`), vérifie le projet resté en 1.0.0, migre par `projects.migrate` et constate que le visa avec réserves ne fait
  plus preuve.
- **Lectures en trop** : la version validée n'est lue que si elle peut faire preuve (niveau « version », ou visas de la version validée).

Non retenu, avec la raison :
- `VisaPanel.load` sans essai unitaire : fonction non exportée ; couvert par l'e2e (formulaire, circuit, circuits précédents, panne,
  accès limité). L'encart relit les versions à circuit à chaque notification « document » : voulu (le nombre suit la nouvelle version).
- Comptage lié au libellé de la correspondance : conforme à la consigne (marqueur « [Valeur absente : À rédiger… ») ; écrit en limite.
- Deux essais UW de l'encart peu discriminants (accès limité avec `list: null`, circuit précédent) : le vrai chemin est joué en e2e.
- Import de `readSectionsToWrite` depuis `features/projects/ExpectedDocuments.tsx` : seul fichier attribué possible ; voir passage n° 5.
- Visa avec réserves sur une autre version non cité comme « visé » sous l'option : voulu et essayé (cohérent avec l'option).

## Commits

Voir la liste finale ci-dessous (hashes complets).

## Choix de la session, à confirmer

1. **Rien dans la ligne de décision ni dans les prérequis du noyau** : le nombre de sections n'est montré qu'à l'écran (« Documents à
   fournir », encart « Visas »), jamais dans `phases.overview`, le prérequis ou le texte gardé avec une décision (choix prudent de la consigne).
2. **Aucune lecture nouvelle au niveau « déclaration simple »** : les sections ne sont lues que pour un document qui exige pièce, version
   ou visas (choix prudent de la consigne).
3. **Nombre nul : rien n'est dit.** Un document sans section « à rédiger » (cas de tous les documents existants non générés par
   « Créer ce livrable ») ne montre aucune phrase neuve ; c'est pourquoi M5a ne se voit qu'au niveau de la lecture (essai unit-web), pas
   à l'écran.
4. **Encart « Visas »** : le nombre est montré pour la version courante, pour les versions qui ont un circuit (courant et précédents) et,
   au formulaire d'ouverture, pour la version choisie seulement si elle est l'une d'elles (aucune lecture de toutes les versions).
5. **Ordre des manques** : si une même personne a, sur la version visée, un visa « Défavorable » et un visa « avec réserves » (deux
   circuits), le manque dit « défavorable » (le plus grave).
6. **Texte de la preuve exigée** : l'option s'ajoute par « — Un visa « Favorable avec réserves » ne suffit pas » (libellé unique de la
   case, repris tel quel).
7. **Migration dans l'e2e** : la case et la publication se font à l'écran ; le changement de version du projet est fait par le pont
   (`projects.migrate`), déjà couvert à l'écran par `sm26-changement-version`. La V2 du PV (deux sections rédigées) est enregistrée par
   `documents.saveNativeVersion` (éditeur natif de Doc-A, couvert par `mandat-doc-b3-livrables`).

## Passages demandés à la coordination

1. **Aperçu de migration côté noyau** — `src/backend/modules/core/project-migration.ts`, l. 162-171 (impacts de `projects.migrationPlan`) :
   la comparaison ne lit que le niveau (`EVIDENCE_LABELS[level]`) ; un passage de « visas » à « visas, réserves exclues » n'y est pas dit
   (l'écran `MigrationPanel` le dit par `diffMethods` : « preuve exigée modifiée »). Passage proposé : comparer aussi `reserves` et
   écrire « Le document « PV de recette » : un visa « Favorable avec réserves » ne suffit plus, pour les points à venir ; un point déjà
   décidé n’est pas rouvert. » (et l'inverse « suffit de nouveau »). Facultatif.
2. **Libellé de la comparaison** (facultatif, prévu par la consigne) — `src/core/domain/method-diff.ts`, l. 222-225 : « preuve exigée
   modifiée » pourrait dire « visa avec réserves : accepté → exclu » quand seul `reserves` change, à partir de `RESERVES_EXCLUDED_LABEL`.
3. **NativeEditor** (après doc-g et j2b) — `src/renderer/features/documents/NativeEditor.tsx`, point ouvert de doc-b3 (l. 188-191,
   « Paragraphe N (à rédiger) ») : l'éditeur peut compter ses sections par `sectionsToWrite(doc.blocks)` de `sources.ts` (même règle que
   l'encart « Visas » et la preuve du jalon) au lieu d'un repérage propre.
4. `tests/unit-web/equipe-droits-5-visa-ecran.test.ts` : rejoué, vert ; aucun passage.
5. (facultatif) Déplacer `readSectionsToWrite` d'`ExpectedDocuments.tsx` vers un module neutre de l'interface (par exemple
   `src/renderer/features/documents/` ou `components/`), importé par `projects` et `docreviews` : couplage moindre entre écrans.

## Phrases du guide pour la coordination

- **Guide 08** (`docs/guide/08-documents-modeles.md`, tenu par doc-g), encart « Visas », à la fin du paragraphe qui présente l'encart :
  « Quand le document a des sections encore « à rédiger », l’encart le dit près de la version à viser et sur chaque circuit
  (« 3 sections à rédiger dans la version 2 — le visa reste possible ») : c’est une information, le visa reste possible. Rien n’est dit
  si la version n’est pas un document Word lisible ou si votre compte ne la lit pas. Si la méthode indique qu’un visa « Favorable avec
  réserves » ne suffit pas pour ce document, un tel visa ne fait pas la preuve du jalon : changez-le en « Favorable » quand les réserves
  sont levées (l’ancien visa et la cause restent dans l’historique). »

## Questions pour le propriétaire

Aucune question bloquante. Points tranchés prudemment ci-dessus (« Choix de la session, à confirmer ») ; le plus visible est le n° 3
(nombre nul non dit).

## Limites

- **Q12** : aucun poste Windows ni fichier Office réel joué ; DOCX produits par le générateur d'essai.
- Un poste plus ancien refuse une version de méthode qui porte `reserves` (schéma strict) ; sans effet en V1 (D-289, poste seul).
- Accès limité essayé en espace d'équipe simulé sur un poste (D-291 Q25), pas sur deux postes.
- Une section « à rédiger » n'est comptée que si son marqueur porte le libellé « À rédiger — … » (doc-b3) ou l'ancien « À rédiger dans
  le document » ; une correspondance `redaction.texte` importée avec un autre libellé n'est pas comptée.
- Relance 1 (B1) : quand un paragraphe que `readNative` ne lit qu'en aperçu (bloc `locked` : style, alignement, retrait, liste…)
  montre un marqueur « à rédiger », ou que son aperçu est tronqué, aucun nombre n'est dit pour la version (plutôt qu'un nombre trop
  bas). C'est fréquent pour un modèle Word importé : le nombre y sera souvent tu.
- Après doc-g, `readNative` d'un `.pptx` ou d'un `.xlsx` rend `blocks: []` ; le filtre `.docx` de `readSectionsToWrite` est la garde :
  aucun « 0 » ne serait jamais dit pour ces formats.
- Le nombre de sections se lit par `documents.readNative`, borné par `NATIVE_LIMITS.fileBytes` : un DOCX plus gros, ou hors du sous-ensemble
  lisible en blocs, ne dit rien.
- Une lecture par version et par porteur à chaque rechargement de « Documents à fournir » et de l'encart « Visas » (au plus deux versions
  par porteur, plus les versions qui ont un circuit) ; non mesuré sur un gros projet.

### Liste des commits (avant ce commit de note)

- `cdd1f311c64079018ce30ad1561e06b5628ecc6b` MANDAT j2b : essais (rouges sur la base) — visa avec réserves exclu, sections « à rédiger »
- `f07758bee4aa6eea732755f69980e8af0e12311f` MANDAT j2b : option « Un visa « Favorable avec réserves » ne suffit pas » (D-291 Q14) et sections « à rédiger » au visa et à la preuve (D-291 Q23)
- `e0d630d99ad158df1ae472a10a24212b33e5541b` MANDAT j2b : guides 03 (case du Studio) et 05 (visa avec réserves, sections à rédiger)
- `cd8c8ba5f0e091b792b680b357714db40a6d71ec` MANDAT j2b : note de livraison (avant relecture indépendante)
- `fa238260af2a60e3b58f9fc4ed067223c81522dc` MANDAT j2b : reprise après relecture — une seule version utile lue, chargeur essayé (aucune lecture en déclaration simple), migration jouée en intégration
- le commit qui porte cette version de la note : tête de la branche, donnée dans le compte rendu.


## Relance 1 (moment C de la vague 4 ; consigne `consignes/j2b-relance1.md`, révision `4fda044c2`)

Relecture de la coordination sur `e200cc06ae1aa3419107fb92c441323abfc31ded` : « prête avec corrections ».

### Corrigé

- **B1 (bloquant) — bloc verrouillé qui porte le marqueur.** `sectionsToWriteOf` (`sources.ts`) rend `null` (rien n'est dit) si un bloc
  `locked` a un aperçu qui contient « [Valeur absente : À rédiger » (libellé nommé ou ancien « À rédiger dans le document »), ou un aperçu
  tronqué (plus de 300 caractères, ou fini par « … », borne de `lockedPreview`). `sectionsToWrite` reste la règle de comptage des valeurs
  reliées. Essais : U « M9 (relance 1, B1) » (exemple de la relecture : trois marqueurs dont un centré et un stylé ; aperçu tronqué ; bloc
  verrouillé sans marqueur → le nombre reste dit) ; I « relance 1, B1 » sur un vrai DOCX généré (paragraphe `w:jc` centré, paragraphe
  `w:pStyle`) : `readNative` rend des blocs `locked`, l'ancienne règle donnait moins de 3, la nouvelle ne dit rien, et `loadVisaSections`
  non plus. L'essai qui figeait l'ancien choix (bloc verrouillé ignoré avec un marqueur) est remplacé ; la phrase du guide 05 et la limite
  de cette note sont reprises.
- **Nombre lu à part.** « Documents à fournir » : la requête des faits de la preuve ne lit plus aucun bloc ; une seconde requête
  (`readCarrierSections`, exportée, nouvelle) lit le nombre ensuite. Encart « Visas » : `loadVisaPanel` (circuits, versions, droit) puis
  `loadVisaSections` dans une requête à part ; l'encart s'affiche sans l'attendre, et un échec ne dit rien. Signatures exportées
  d'`expectedDocumentRows`, `whereToProvide`, `evidenceWords` inchangées (`readSectionsToWrite` aussi).
- **Espaces autour du marqueur** : la comparaison se fait sur le texte rogné (comme `MISSING_MARKER_RE`) ; essai U (espace et espace
  insécable).
- **Pannes réelles** : l'essai d'intégration n'utilise plus `() => null` ; il appelle les vrais chargeurs de l'écran (`loadVisaPanel`,
  `loadVisaSections`, `readCarrierSections`, `readSectionsToWrite`), reliés à l'application réelle (`callIfAllowed` → `app.call`), sur une
  version altérée sur le disque : `documents.get` dit `intact: false`, `readNative` refuse, aucun nombre n'est dit, l'état de la preuve est
  inchangé (avant la panne, le même chargeur lisait 0). `VisaPanel.load` est couvert en unit-web (aucune lecture en blocs dans
  `loadVisaPanel` ; versions lues par `loadVisaSections` : courante et à circuit, DOCX seulement, panne → absente ; accès limité → aucune
  lecture).
- Au passage : le nombre n'est calculé que s'il y a un document qui exige une preuve (`sm26-ecrans-attendus` l'a montré) ; les
  chargeurs sont importés par un chemin non typé dans l'essai d'intégration, pour que le typage Node ne suive pas le code d'interface.

### Décisions de la coordination (reportées, sans code)

- Lecture `readNative` de la version courante d'un DOCX dont la fiche est ouverte (encart « Visas ») : **conforme**.
- **Nombre nul : jamais dit** (choix n° 3) ; reste à confirmer par le propriétaire.
- **Aperçu de migration côté noyau** (`project-migration.ts`, changement de `reserves` non dit) : passage fait par la coordination à
  l'intégration ; fichier non touché.
- **PPTX et XLSX après doc-g** : `readNative` rend `blocks: []` ; le filtre `.docx` reste la garde, aucun « 0 » ne serait jamais dit pour
  ces formats.

### Mutations ajoutées (une à la fois, restaurées)

| Mutation | Changement | Essais rougis |
|---|---|---|
| M9 bloc verrouillé ignoré | garde `lockedMayHideSection` retirée de `sectionsToWriteOf` | 2 (U M9, I B1 sur vrai DOCX) |
| M9b aperçu tronqué ignoré | seule la présence du marqueur est cherchée | 1 (U M9) |
| M10 espaces non retirés | `REDACTION_MARKER_RE.test(l.text)` | 1 (U espaces) |
| M11 nombre relu dans le chargement de l'encart | lecture `readNative` remise dans `loadVisaPanel` | 1 (UW `loadVisaPanel` : aucune lecture en blocs) |

### Commandes et résultats (Linux)

| Commande | Résultat |
|---|---|
| `npx vitest run tests/unit/mandat-j2b-preuve.test.ts` | 18 / 18 |
| `npx vitest run tests/integration/mandat-j2b-preuve.test.ts` | 9 / 9 |
| `npx vitest run tests/unit-web/mandat-j2b-ecrans.test.ts` | 19 / 19 |
| Voisins de la consigne (U, I, UW) + `sm17-ecrans-*`, `sm26-ecrans-*` + essais des guides 03/05 (`guide-limites-uc08`, `pil-guide-constat`, `cal-mots-depart`) | 29 fichiers, 336 / 336 |
| `npx vitest run tests/unit/` | 756 fichiers verts, 2 ignorés ; 11 158 essais verts, 49 ignorés |
| `npx vitest run tests/unit-web/` | 494 fichiers verts ; 1 rouge `ui-sombre-clair-identique` (historique git absent du clone peu profond, rouge aussi sur la base) |
| `npm run typecheck` | sans erreur |
| `npm run lint:boundaries` | conformes |
| `npm run lint:overlaps` (statique) | aucun chevauchement |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` j2b (2), `mandat-l2-preuve-jalon`, `bao21-visa`, `mandat-j3-go-mep`, `mandat-doc-b3-livrables`, `sm26-changement-version` `--trace off` | 11 / 11 |

### Commits de la relance

- `eb5eea427d0b28edd5c49873cc4c2fe34e01db1e` MANDAT j2b, relance 1 : bloc verrouillé qui peut cacher une section → aucun nombre (B1) ; nombre lu à part ; espaces du marqueur ; pannes réelles et VisaPanel.load essayés
- `2dadc22f772651d87e1782165067869e4bac45dd` MANDAT j2b, relance 1 : typage des essais d'intégration, garde du nombre en déclaration simple, phrase du guide 05 (blocs lus en aperçu)
- le commit qui porte cette section de la note : tête de la branche, donnée dans le compte rendu.
