# Livraison j4b — visa par délégation accepté par le jalon, rôle gardé au moment du visa, date déclarée d'un visa reçu (mandat D-288, vague 7 bis)

- Branche `claude/mandat-j4b`, base `559b783e3b3aa834a51d6d6fb51511cebd5e0da3` (branche `claude/mandat-autonomie-cp`), passage au
  registre CH-355. Consigne : `docs/chantiers/mandat-autonomie/consignes/j4b.md` ; cadrage `cadrage/v7-j4.md` (§ 1, § 2, § 3 option B,
  § 4.2, § 4.5, § 4.6, § 6) ; note `livraisons/j4a.md` ; `livraisons/s24a.md` (choix 7, remplacé par D-298).
- **Statut : livré** sur la branche (à intégrer et vérifier sur le produit assemblé par la coordination ; jamais « terminé » avant).
- Décisions respectées : **D-297** (délégataire prévu par la méthode, jamais choisi ; trace nommant délégataire, titulaire et période),
  **D-298** (rôle tenu au moment du visa, gardé avec le visa ; un visa sans relevé dit le rôle d'aujourd'hui et le dit), **D-301** (date
  déclarée d'un visa reçu, jamais future ni avant l'ouverture du circuit ; date d'inscription gardée à côté ; c'est la date déclarée qui
  compte pour l'absence), **D-64** (rien n'est effacé), D-289 Q4 et D-291 Q25 (deux postes en intégration seulement, aucun compte en V1).
  Lecture de la coordination appliquée : D-298 **ne change pas** ce qui fait compter un visa (titulaire d'aujourd'hui ; délégataire relevé
  dans l'absence datée de j4a).

## Ce que le chef de projet peut faire

Marie Martin (« Responsable du budget ») est absente du 10/12 au 20/12. Le 21/12, Claire inscrit le visa reçu de Luc Petit (« Suppléant »)
en saisissant **Date du visa reçu** = 19/12 et la source « courriel du 19/12 » : **Documents à fournir** dit « Fourni (version 2) — visé
par Luc Petit pour Marie Martin, absence du 10/12 au 20/12 », et l'encart « Visas » dit, pour toujours, ce que Luc tenait ce jour-là
(« rôle « Suppléant » au moment du visa ; par délégation de Marie Martin (« Responsable du budget »), absence du 10/12 au 20/12 ; visa du
19/12, inscrit le 21/12 »), même après que « Suppléant » passe à Paul.

## Lignes couvertes et preuves

| Ligne | Ce qui est prouvé | Preuve |
|---|---|---|
| S04-c (visa par délégation lu par le jalon) | règle unique (`carrierEvidence`) : bornes comprises (10 et 20 acceptés, 9 et 21 refusés), sans absence, absence retirée, titulaire remplacé, délégataire non prévu, jalon indicatif, rôle de visa non décideur (M1), homonyme (compte), visa changé après la fin, défavorable et réserves « pour Marie Martin », titulaire qui prime, A+ (Suppléant changé : Luc compte, Paul non) ; note, jamais un manque | unitaire `tests/unit/mandat-j4b-visa-delegation.test.ts` (24) ; intégration poste seul `tests/integration/mandat-j4b-visa-delegation.test.ts` (9, horloge fixée) |
| S04-c (trace de la décision, D-267) | la ligne `document_proof` garde « « Délibération budgétaire » version 2 (visé par Luc Petit pour Marie Martin, absence du 10/12 au 20/12) » ; la ligne de décision n'en dit rien | intégration (1er essai) ; mutation M9 |
| D-298 (rôle au moment du visa) | relevé calculé à l'origine par la règle unique, contrôlé (refus `CONFLICT` s'il diffère), gardé ; Suppléant changé après : l'encart et la base disent toujours Luc ; visa sans relevé : « rôle d'aujourd'hui : … » ; relecteur sans visa : son rôle d'aujourd'hui comme avant | unitaire ; intégration ; unit-web `tests/unit-web/mandat-j4b-ecrans.test.ts` (7) ; e2e |
| D-298 (réplication) | relevé identique sur A, B et le point ; Suppléant changé sur A pendant que Luc vise sur B, dans les deux ordres : relevé du poste d'origine partout, visa compté partout ; `replicatedFingerprints` égales | intégration `tests/integration/mandat-j4b-deux-postes.test.ts` (4 ; deux postes et un point réels, en processus) ; mutation M12 |
| D-301 (date déclarée) | futur et avant l'ouverture du circuit refusés au poste d'origine, rien d'écrit ; au point et au rejeu, valeur portée telle quelle (M4) ; date déclarée prise au lieu de la date d'inscription pour l'absence ; deux dates à l'encart et à l'historique ; changement d'un visa reçu : la date déclarée en place est gardée sauf si elle est changée (relance 1, R2), ancienne à l'historique | unitaire ; intégration ×2 ; unit-web ; e2e ; mutations M3, M11 |
| Suite de S24-a | choix 7 (rôle d'aujourd'hui) remplacé par D-298 ; textes s24a à mettre à jour (passages) | unit-web ; e2e |
| UC-20, UC-27 | geste réel à l'écran : circuit, deux visas reçus, pannes, relance, absence corrigée, visa changé, jalon accepté, Suppléant changé | e2e `tests/e2e/mandat-j4-delegation.spec.ts` |

**Non couvert ici** (motif) :
- délégataires de visa déclarés au niveau du rôle (variante M2) : non retenue par la consigne (lecture M1) ;
- décision de jalon par délégation : garde EXT-A-7 inchangée ;
- deux postes Windows ; écran à deux postes : hors V1 (D-289 Q4) ; Q12 : aucun poste Windows ni fichier Office réel joué ;
- accès limité : en V1 sans comptes (D-291 Q25), aucun essai d'équipe simulée à lecture partielle n'a été ajouté (voir « Limites »).

## Changements visibles (justifiés, testés)

- **Encart « Visas »**, ligne d'un relecteur qui a donné son visa (élément `visa-reviewer-role`) :
  - avec relevé : « rôle « Suppléant » au moment du visa ; par délégation de Marie Martin (« Responsable du budget »), absence du 10/12 au
    20/12 » ; rien s'il ne tenait aucun rôle ;
  - visa sans relevé (seulement les visas d'avant cette tranche : depuis la relance 1, R1, le service range toujours le rôle, appel d'API
    sans `givenAs` compris) : « rôle d’aujourd’hui : « RSSI » » au lieu de « rôle « RSSI » » (**changement voulu par D-298** : le rôle
    d'aujourd'hui est dit comme tel) ;
  - visa reçu daté : « … ; visa du 19/12, inscrit le 21/12 » ;
  - relecteur sans visa : inchangé (« rôle « RSSI » »).
- **Formulaire d'inscription** (et de changement d'un visa reçu) : champ **Date du visa reçu** ; à l'inscription, aujourd'hui par
  défaut ; au changement d'un visa reçu, le jour de ce visa (date déclarée, sinon jour local de son inscription : relances 1 R2 et 2 R1),
  avec l'aide « Gardée telle quelle (date du visa reçu : …) » ; refus dit sous le champ, formulaire ouvert ; la date n'est envoyée que si
  elle diffère d'aujourd'hui.
- **Documents à fournir** : « Fourni (version 2) — visé par Luc Petit pour Marie Martin, absence du 10/12 au 20/12 » ; refus de
  délégation dits (sorte de manque nouvelle `delegation`, avec « Où : vérifiez l’absence du titulaire et ses délégataires prévus dans
  « Rôles du projet », ou demandez le visa du titulaire »). Sans absence ni délégataire, le texte des projets existants ne change pas
  (essai « projets sans absence : texte d’avant »).
- **Historique** : résumé d'une inscription ou d'un changement datés « … — visa donné le 19/12/2026 » ; données `receivedOn`, `givenAs`, et
  pour un changement `before.receivedOn`, `before.givenAs`. Ligne « Preuve » : la note de délégation entre parenthèses.
- **Textes neutres** (question de j4a sur le genre) : « absence de Marie Martin du 10/12 au 20/12 — délégataire prévu : … » (ligne de
  « Rôles du projet ») et « Absence de Marie Martin du 10/12 au 20/12 : Luc Petit peut décider à sa place. » (note du jalon), au lieu de
  « Marie Martin absente … » et « … est absente … ». Règles de j4a inchangées.
- Aucune feuille de style touchée ni ajoutée (classes existantes).

## Règles (une seule implémentation chacune)

- `src/core/domain/obligations.ts` : `visaDelegateRoles` (M1 : `delegateRoles` du jalon qui contrôle le document, s'il est réservé et
  que le rôle du visa en est le décideur), `visaDayOf` (date déclarée, sinon jour local du visa en place), `delegationOf` (absence de
  j4a `absenceOn` + délégataire **relevé dans l'absence**, A+), `delegationRefusals` (phrases du cadrage § 2.2, dites seulement quand la
  question se pose), `carrierEvidence` (5ᵉ paramètre : délégataires du jalon ; membre `notes` seulement s'il y en a une),
  `deliverableStatuses` (`EvidenceStatus.notes?`), `evidenceRoleOf` (aide unique : noyau, « Documents à fournir », demande de
  décision ; fin de la triple construction relevée par s24a), `visaStandingOf` (relevé D-298), `evidenceFactsOf` (dates du visa),
  `proofWords` (note seulement avec le numéro de version).
- `src/core/doc-reviews/index.ts` : `VisaStanding`, `visaStandingText`, `delegationText`, `receivedDatesText`, `receivedOnError` (même
  phrase au noyau et à l'écran), `canonicalStanding`, `sameStanding` ; `reviewEventSummary` (date déclarée).
- `src/core/domain/role-absence.ts` : textes neutres seulement.

## Contrat, migration

- **Contrat** `src/core/contracts/api/docReviews.ts` (ajouts seuls) :
  - paramètres : `docReview.giveVisa.givenAs?`, `docReview.inscribeVisa.receivedOn?` et `.givenAs?`, `docReview.changeVisa.receivedOn?`
    et `.givenAs?` ; `givenAs` = `{ roles: { key, label }[], delegations: { roleKey, label, holder, from, to, asKey, asLabel }[] }`
    (50 entrées au plus chacune) ; `receivedOn` = `AAAA-MM-JJ` ;
  - réponse : `DocReviewReviewer.givenAs?: VisaStanding`, `DocReviewReviewer.receivedOn?: string`, **présents seulement s'ils ont une
    valeur** (les réponses d'avant sont égales).
- **Migration** `docreviews.0002_visa_releve` (ajout seul, table répliquée `doc_review_reviewers`) : colonnes `given_as TEXT` (relevé JSON)
  et `received_on TEXT`. Visas existants : `NULL`. Empreinte (passage) : `c368b24450e36d8a9af040b23ddf916bffd565f134752c4815289d4d6efafcbf`
  (vérifiée en l'ajoutant temporairement à `INTEGRATED` : 184 verts ; fichier restauré).
- **Droit** : aucune méthode nouvelle ; raisons de `profiles.ts` mises à jour (une ligne par méthode touchée : `giveVisa`,
  `inscribeVisa`, `changeVisa`) ; `recovery-fields.ts` : `receivedOn` ajouté à `inscribeVisa` et `changeVisa` (`givenAs` n'est pas saisi
  par la personne : non versé). `recovery-fields-inventory` : 14 verts.
- **Mécanisme du relevé** (relance 1, R1) : **au poste d'origine** (`callInfo().replayed` faux), avant toute écriture, le service
  calcule toujours le rôle tenu (`visaStandingOf` sur `phases.overview(...).roles`, au jour qui compte) et l'ajoute aux paramètres
  journalisés de l'opération (`journalUnder` de la même méthode ; clé `givenAs` ajoutée à `JOURNAL_ADDABLE_KEYS` de
  `src/backend/api/dispatcher.ts`, extension CH-355). Au point et au rejeu reçu, la valeur portée est écrite telle quelle, jamais
  recalculée. L'écran n'envoie plus rien ; une valeur donnée par un appel d'API reste comparée (différente : `CONFLICT`). Sans
  opération journalisée (rien ne sera rejoué), la valeur calculée est rangée ; appel interne d'une autre opération sans valeur : aucune
  (les postes écrivent alors la même chose). Aucun fichier `sync/**` touché.

## Fichiers modifiés

- Code : `src/core/domain/obligations.ts`, `src/core/domain/role-absence.ts`, `src/core/doc-reviews/index.ts`,
  `src/core/contracts/api/docReviews.ts`, `src/backend/modules/docreviews/{service,migrations}.ts`, `src/backend/modules/core/phases.ts`
  (`evidenceSources` et `proofData` seulement), `src/renderer/features/projects/ExpectedDocuments.tsx`,
  `src/renderer/features/projects/DecisionRequestDialog.tsx` (aide unique seulement ; `missingTexts` inchangée et exportée),
  `src/renderer/features/docreviews/{visa-model.ts,VisaPanelView.tsx,VisaPanel.tsx}`, `src/core/access/profiles.ts` (trois raisons),
  `src/backend/modules/sync/recovery-fields.ts` (deux lignes), `src/backend/api/dispatcher.ts` (`JOURNAL_ADDABLE_KEYS` seulement,
  relance 1). `docreviews/index.ts` : inchangé (les gestionnaires passent les paramètres).
- Guides : `docs/guide/05-phases-jalons.md` (texte neutre ; paragraphe « Visa par délégation au jalon »), `docs/guide/08-documents-modeles.md`
  (date du visa reçu ; changement de visa ; rôle au moment du visa).
- Essais neufs : `tests/unit/mandat-j4b-visa-delegation.test.ts`, `tests/unit-web/mandat-j4b-ecrans.test.ts`,
  `tests/integration/mandat-j4b-visa-delegation.test.ts`, `tests/integration/mandat-j4b-deux-postes.test.ts`,
  `tests/e2e/mandat-j4-delegation.spec.ts`.
- Attentes voisines attribuées, mises à jour (D-298) : `tests/unit-web/mandat-s24a-encart.test.ts`,
  `tests/e2e/mandat-s24a-avis-specialises.spec.ts`.
- Cette note.

## Commandes exécutées (Linux ; `git fetch --unshallow origin` fait, `git cat-file -e 990da057^{commit}` réussi)

| Commande | Résultat |
|---|---|
| Essais neufs sur la base (arbre jetable `git worktree add … 559b783e`, seuls fichiers d'essai copiés) : unitaire, unit-web, intégration ×2 | **rouges** : 4 fichiers en échec, 39 essais rouges sur 39 (l'unitaire et l'unit-web échouent sur les fonctions absentes ; l'intégration sur le paramètre inconnu) ; le 4ᵉ essai à deux postes, ajouté après la mutation M7, rouge aussi (4 sur 4) |
| e2e neuf sur la base (`node scripts/build.mjs` puis `run-e2e.mjs`, dans l'arbre jetable) | **rouge** : champ « Date du visa reçu » introuvable |
| `npx vitest run` j4b (4 fichiers) | 24 + 7 + 9 + 4 = **44 verts** ; après la relance 1 : 24 + 7 + 10 + 4 = **45 verts** (un essai d'intégration ajouté, R2) |
| voisins vitest : `bao21-*` (intégration et unit-web), `mandat-j*` (intégration et unit-web), `sav-anon-*`, `sync-roles-conflits`, `recovery-fields-inventory`, `mandat-s24a-avis-specialises`, `mandat-s05-methode-adaptable`, `mandat-l2-preuve-jalon`, `mandat-x-s-recherche-pieces`, `mandat-s36a1-dossier`, `mandat-l3-5b-porteur`, `f3b-garde-inventaire`, `equipe-droits-s2c-entites`, `equipe-droits-g1a-sens-inchange`, `documents-natif`, `phases`, `phase-roles`, `mandat-x-s-invite`, `mandat-s24a-encart`, `sm26-ecrans-attendus` | 54 fichiers, **492 verts, 5 rouges attendus** (passages) : `sav-anon-inventaire` (colonnes neuves), `mandat-j4a-roles` ×3 (textes neutres), `mandat-s24a-encart` ×1 (D-298, mis à jour ensuite sur la branche) |
| `npx vitest run tests/unit/` | 782 fichiers verts, 2 rouges, 2 sautés ; **11 583 verts, 4 rouges attendus** (passages : `migrations-frozen` complétude, `mandat-j4a-absence` ×3 textes neutres), 53 sautés |
| après relecture : j4b ×4, `mandat-s24a-encart`, `bao21-visa-encart`, `bao21-visa-deux-postes`, `bao21-visa-circuit` | 8 fichiers, **83 verts** |
| `migrations-frozen` avec l'empreinte ajoutée temporairement à `INTEGRATED` (fichier restauré) | 184 verts, 1 sauté |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` `mandat-j4-delegation` + `phase-roles`, `phases`, `bao21-visa`, `bao4-visa-equipe`, `mandat-s05-methode-adaptable`, `mandat-s24a-avis-specialises`, `mandat-l2-preuve-jalon`, `mandat-j3-go-mep`, `mandat-j3b-demande-decision`, `mandat-j4a-absence`, `mandat-x-b1-pv-vise-restaure`, `mandat-s36a1-dossier-projet` `--trace off` (après relecture, build refait) | 13 fichiers, **32 verts, 1 rouge attendu** : `mandat-j4a-absence` (texte neutre, passage) |
| `npm run typecheck` | sans erreur (aussi après relecture) |
| `npm run lint:boundaries` | « Frontières d’architecture : conformes. » |
| `npm run lint:overlaps` (statique) | « Verdict : aucun chevauchement trouvé » |
| `node docs/guide/verifier-guide.mjs` | 3 erreurs, toutes dans `04-projets-vues.md` (non touché), identiques à la base ; aucune dans 05 ni 08 |

## Mutations (une à la fois, rouges, restaurées)

Script appliquant chaque mutation, rejouant les essais visés, puis restaurant le fichier (aucun `git stash`).

| Mutation | Essais rouges |
|---|---|
| M1 (cadrage 1) dates ignorées | 5 (unitaire bornes, date déclarée ; intégration hors absence, changement) |
| M2 (2) tout relecteur accepté pendant l'absence | 4 (unitaire délégataire non prévu, A+, homonyme ; intégration refus) |
| M3 (3) jour d'aujourd'hui au lieu du jour du visa | 12 |
| M4 (4) borne de fin exclusive | 1 (unitaire bornes) |
| M5 (5) titulaire de l'absence non comparé | 1 (unitaire titulaire remplacé) |
| M6 (6) comparaison par nom malgré un compte | 1 (unitaire homonyme) |
| M7 (7) horloge du poste (`clockNow`) au lieu de `now()` pour le jour du service | **sans objet** depuis la relecture (M4) : la date déclarée n'est contrôlée qu'au poste d'origine, où `clockNow()` = `now()` (0 rouge) ; retirée des preuves. L'essai à deux postes « horloge du point en retard » prouve seulement que le point porte la date telle quelle |
| M8 (8) forme canonique qui perd les absences | 7 (intégration) |
| M9 (9) note de délégation dans la ligne de décision | 2 (unitaire `proofWords` ; intégration décision) |
| M10 (10) délégataire lu aujourd'hui au lieu de l'absence (A+) | 7 (unitaire) |
| M11 date d'inscription au lieu de la date déclarée | 3 (unitaire ; intégration ×2) |
| M12 relevé recalculé au rejeu | 2 (deux postes, les deux ordres) |
| M13 rôle d'aujourd'hui affiché sur un visa relevé | 2 (unit-web) |
| MR1 (relance 1) clé `givenAs` non ajoutée à `JOURNAL_ADDABLE_KEYS` | 2 (deux postes, les deux ordres : le visa est refusé) |
| M12 rejoué après R1 (rôle recalculé au rejeu, `originStanding`) | 2 (deux postes) |

## Commits

- `5ab3f5c50081ac31699ba0250b14effbdc8ac183` j4b (4.1) : règle de preuve — visa par délégation lu par le jalon
- `ea0c1b775ad609d395c7da085b778bfcdc710b71` j4b (4.2) : rôle au moment du visa et date déclarée d'un visa reçu, migration docreviews.0002
- `aaa092c83467cb0b12d575a886661d3ffd9c3739` j4b (4.3) : écrans et guides
- `4d3c36b4aed3b9f4ada27ebb020da49d8878a9ff` j4b : essai à deux postes (mutation M7)
- `e5187974d4d205e501264b8ec60ada780bdb827c` j4b : note de livraison (brouillon)
- `9788c8fa0b1a200bffe77a08ad79679278ad618c` j4b : suites de la relecture indépendante
- `cc0970f151d1a2edb6a59b56fb5c70ace41f30b9` j4b : note de livraison complétée ; raisons de profiles.ts recalées
- puis la relance 1 et la relance 2 (sections dédiées ci-dessous).

## Relecture indépendante

Agent en lecture seule, avec le code, la consigne, le cadrage et les décisions, sans mes conclusions. Aucun constat grave.

**Retenu et corrigé** (commit `9788c8fa0`) :
- M1 : le changement d'un visa reçu reprenait la date déclarée d'avant sans qu'elle soit saisie ; la date proposée est maintenant
  aujourd'hui (essai unit-web ajouté) — **remplacé par la relance 1, R2** (le champ part de la date en place) ;
- M3 : un clic avant la fin de la lecture des rôles envoyait le visa sans relevé ; l'envoi attendait la lecture — **remplacé par la
  relance 1, R1** (le service calcule le rôle ; l'écran n'attend plus rien) ;
- M4 : la date déclarée était contrôlée aussi au point, dont le fuseau peut différer ; elle n'est plus contrôlée qu'au poste d'origine ;
- M2 : limite écrite au guide 08 (rôles du relevé = ceux du jour de l'inscription pour un visa reçu daté d'un jour passé) ;
- m4 : aides uniques `shortDay` (role-absence) et `roleWord` (doc-reviews) ; m8 : essai de non-fuite élargi ; m9 : attentes s24a mises à
  jour (fichiers attribués) : `tests/unit-web/mandat-s24a-encart.test.ts` l. 65-66 (avant « rôle « RSSI » », après « rôle d’aujourd’hui :
  « RSSI » ») et `tests/e2e/mandat-s24a-avis-specialises.spec.ts` l. 33-36 (avant « rôle « RSSI » », après « rôle « RSSI » au moment du
  visa » ; de même « Référent métier ») ; e2e s24a rejoué vert.

**Non retenu, avec la raison** :
- M5 (un lecteur des documents qui ne lit pas les étapes voit le relevé : titulaire, rôle, période d'absence) : choix 10 ci-dessous, à
  arbitrer par la coordination (D-267, D-136) ; masquer le relevé demanderait de lire les droits dans le service des visas.
- M2 au fond (rôles au jour déclaré) : il faudrait un historique des attributions de rôle, absent du produit ; limite écrite.
- m1 (la demande de décision ne reprend pas la note) : le § 2 limite `DecisionRequestDialog.tsx` à l'aide unique et le message vient de
  `core/communications` (non attribué) ; le verdict du document y est juste (aide unique). Limite.
- m2 (`rolesKey` de la demande de décision ignore les absences) : même limite de fichier ; une absence déclarée change `project.rev`.
- m3 (raisons de `docReview.open` et `docReview.close` dans `profiles.ts` aux lignes devenues fausses) : une ligne par méthode touchée ;
  passage ci-dessous.
- m5 (`phases.overview` entier lu à chaque visa pour le relevé) : coût d'une lecture à l'origine seulement ; une lecture des rôles seule
  demanderait une méthode publique nouvelle dans `phases.ts` (hors de `evidenceSources`/`proofData`). Limite.
- m6 (deux absences qui se chevauchent : seule la première vaut) : règle `absenceOn` de j4a (choix 4 de j4a), inchangée.
- m7 (l'e2e ne joue ni une date déclarée passée, ni la ligne « Preuve » de la décision) : écrit en limite ; prouvés en intégration.

## Choix de la session, à confirmer

1. **M1, A+, relevé figé au visa, textes neutres** : lectures de la coordination appliquées telles quelles.
2. **Le visa du titulaire prime** : si le titulaire a un visa sur la version (même défavorable), il est seul jugé ; le visa d'un délégataire
   n'est lu que si le titulaire n'a rien donné sur cette version.
3. **Refus de délégation dits seulement quand la question se pose** : le relecteur tient (aujourd'hui) ou est relevé comme délégataire
   prévu, ou une absence du titulaire est déclarée. Sinon le texte d'avant (pas de bruit pour un relecteur d'un autre rôle). Les
   titulaires des autres rôles de visa du document ne sont jamais cités. Phrases neutres (« cette personne ne tient aucun rôle… »).
4. **Délégataire d'aujourd'hui qui n'est pas celui nommé dans l'absence** (Suppléant passé à Paul avant que Paul vise) : refus dit
   « le délégataire nommé quand l’absence de Marie Martin du … au … a été déclarée est Luc Petit » (A+ ; pour mettre Paul, retirer puis
   déclarer l'absence de nouveau, j4a).
5. **Rôle au moment du visa calculé par le service** (relance 1, R1) : toujours rangé au poste d'origine et porté par l'opération ; seul un
   visa d'avant cette tranche (colonne nulle) se lit avec « rôle d'aujourd'hui ».
6. **Relevé** : rôles **de la méthode** seulement (`inMethod`), comme l'encart de s24a ; délégations = absences en vigueur le jour qui
   compte, dont le relecteur est un délégataire relevé (sans filtre par jalon : le relevé dit ce que la personne tenait, la preuve juge
   ensuite par M1). Valeur donnée par un appel et différente : `CONFLICT` « Les rôles du projet ou les absences ont changé depuis
   l’affichage de l’encart : rouvrez la fiche du document et recommencez. » (détail : « Les rôles du projet ont changé : rouvrez
   l’encart. ») ; l'écran ne l'envoie plus, ce refus ne vise que l'API.
7. **Date déclarée** : envoyée seulement si elle diffère d'aujourd'hui ; aussi acceptée au **changement** d'un visa reçu (contrat :
   `changeVisa.receivedOn?`), refusée pour un visa posé par un compte. À l'écran, le champ d'un changement part de la date déclarée en
   place (relance 1, R2) ; par l'API, un changement sans date dite remet la date à celle du changement ; un changement qui ne change que
   la date compte comme un changement.
8. **Jour local** : `dayOfInstant` (fuseau du processus). La date déclarée n'est contrôlée qu'au poste d'origine (relecture, M4) ; le
   jugement du jalon au point ou au rejeu d'une décision lit le jour local du visa dans le fuseau du processus (même fuseau supposé).
9. **Type de manque** `delegation` ajouté à `EvidenceGapKind` (endroit où agir propre).
10. **Relevé lisible par qui lit les visas** (relecture, M5) : `docReview.list` et l'historique du document disent le rôle, le titulaire
   absent et la période d'absence à tout compte qui lit les visas, même s'il ne lit pas les étapes du projet. Jamais de motif. À
   arbitrer (D-267, D-136 Q2) ; sans effet en V1 (aucun compte).

## Passages demandés à la coordination

- `tests/unit/migrations-frozen.test.ts`, liste `INTEGRATED`, après `docreviews.0001_init` :
  `'docreviews.0002_visa_releve': 'c368b24450e36d8a9af040b23ddf916bffd565f134752c4815289d4d6efafcbf',`
- `tests/integration/sav-anon-inventaire.test.ts`, `INVENTAIRE.doc_review_reviewers`, ajouter :
  `given_as: limite('relevé JSON du rôle au moment du visa (D-298) : libellés de rôles, nom du titulaire absent et dates d’absence ; noms connus remplacés par le passage général ; un nom de titulaire écrit seulement dans les rôles du projet (role_assignments, non relevés) resterait'),`
  `received_on: DATE,`
  Classement retenu : celui-ci (`limite` et `DATE`). **Variante stricte : aucune valeur proposée**, parce qu'aucune constante existante
  d'`anonymize.ts` ne relève un nom dans une clé d'objet JSON (`JSON_IDENTIFIER_COLUMNS` remplace des identifiants de connexion par une
  adresse fictive, pas des noms) : il faudrait du code de relevé nouveau, pas une constante ; et la même lacune touche
  `projects.role_assignments` (j4a). À traiter ensemble par la tranche qui tient la sauvegarde, avec un cas d'essai (titulaire écrit
  seulement dans les rôles du projet).
- Essais existants devenus faux (attendus par la consigne : textes neutres et D-298) — texte exact proposé :
  - `tests/unit/mandat-j4a-absence.test.ts` l. 153, 154, 156, 168 : « Marie Martin absente du … » → « absence de Marie Martin du … » ;
    l. 186, 189, 191, 194 : « Marie Martin est absente du … » → « Absence de Marie Martin du … ».
  - `tests/unit-web/mandat-j4a-roles.test.ts` l. 6 (commentaire), 116 à 120, 129 : « En vigueur : Marie Martin absente du … » → « En vigueur :
    absence de Marie Martin du … » (de même « À venir », « Passée », « Retirée ») ; l. 186 : « Absence de Marie Martin du 10/12 au 20/12 :
    Luc Petit peut décider à sa place. ».
  - `tests/e2e/mandat-j4a-absence.spec.ts` l. 112 : `` `absence de Marie Martin ${period(from, to)} — délégataire prévu : Luc Petit (« Suppléant »)` `` ;
    l. 114 : `` `Absence de Marie Martin ${period(from, to)} : Luc Petit peut décider à sa place.` ``.
  - (`mandat-s24a-*`, attribués à la tranche : **mis à jour sur la branche**, voir « Relecture indépendante », m9.)
  - Raisons de `src/core/access/profiles.ts` devenues fausses par le déplacement des lignes : `docReview.open` « l. 237-274 » →
    « l. 301-338 » (identifiant neuf l. 318, refus l. 313-315) ; `docReview.close` « l. 375-377 et `end` l. 364-373 » → « l. 508-510 et
    `end` l. 497-506 » (recalculés après la relance 1). Numéros à revérifier à l'intégration.
- Dossier exporté (S36-a, tranche qui tient la sauvegarde ; hors de mes fichiers) : le dossier du projet dit chaque visa sans la date
  déclarée ni le rôle au moment du visa. Passage, texte exact :
  - `src/core/backup/dossier.ts` : à l'import existant de `'../doc-reviews'`, ajouter `visaStandingText` et `type VisaStanding` ;
    ajouter `import { dayOfInstant } from '../domain/obligations';` ; dans `DossierReviewer`, après `givenAt` :
    `receivedOn?: string | null;` et `givenAs?: VisaStanding | null;` ; remplacer le corps de `reviewerLine` par :

    ```ts
    export function reviewerLine(r: DossierReviewer, team: boolean): string {
      if (r.verdict === null) return `${r.name} : visa attendu`;
      const line = visaLine({ name: r.name, verdict: r.verdict, inscribed: r.inscribed, source: r.source, byName: r.byName ?? 'une personne', date: visaDate(r.givenAt), team });
      // Rôle au moment du visa et date déclarée (mandat D-288, j4b) : jour d'inscription par le jour LOCAL, même règle que l'encart.
      const more = visaStandingText({ givenAs: r.givenAs ?? null, todayLabels: [], receivedOn: r.receivedOn ?? null, inscribedOn: dayOfInstant(r.givenAt) });
      return more ? `${line} — ${more}` : line;
    }
    ```
    (aucun cycle : `core/domain/obligations` n'importe rien de `core/backup`, vérifié par lecture des imports) ;
  - `src/backend/modules/backup/project-dossier.ts` l. 252 : l'objet du relecteur devient
    `{ name: r.name, verdict: r.verdict, inscribed: r.inscribed, source: r.source, byName: r.givenByName, givenAt: r.givenAt, receivedOn: r.receivedOn ?? null, givenAs: r.givenAs ?? null }`.
- `docs/CONTRACTS.md` § 8, ligne proposée :
  `| 2026-12-09 | src/core/contracts/api/docReviews.ts (mandat D-288, tranche j4b, CH-355 ; D-298, D-301) | docReview.giveVisa.givenAs? ; docReview.inscribeVisa.receivedOn?, .givenAs? ; docReview.changeVisa.receivedOn?, .givenAs? (givenAs calculé au poste d'origine et ajouté à l'opération journalisée, JOURNAL_ADDABLE_KEYS) ; DocReviewReviewer.givenAs? (VisaStanding), DocReviewReviewer.receivedOn? (présents seulement s'ils ont une valeur) ; migration docreviews.0002_visa_releve (colonnes given_as, received_on de doc_review_reviewers, table répliquée) | Additif |`
- `sync/**` : **aucun passage** (le relevé voyage dans les paramètres de l'opération).
- Transferts P-6 (EQUIPE-DROITS, SD) : faits par la coordination (raisons de `profiles.ts`, ligne de `recovery-fields.ts`).

## Phrases du guide pour la coordination

- Guide `docs/guide/03-methodes-studio.md`, paragraphe « Délégataires prévus » (après la phrase sur les cases du jalon réservé) :
  « Les délégataires prévus d’un jalon réservé valent aussi pour le visa exigé du rôle décideur sur un document contrôlé à ce jalon :
  pendant une absence déclarée du titulaire, le visa du délégataire nommé dans l’absence compte à sa place (chapitre 5, « Visa par
  délégation au jalon »). Un jalon indicatif, ou un rôle de visa qui ne décide pas ce jalon, n’a aucun délégataire de visa. »

## Questions pour le propriétaire

Aucune nouvelle. Le choix 2 (le titulaire prime) est prudent et réversible ; la coordination peut le grouper si elle le juge utile.

## Limites

- Q12 : aucun poste Windows ni fichier Office réel joué ; Linux seulement. Deux postes : en processus, en intégration ; aucun écran à deux
  postes (D-289 Q4).
- E2e sur un poste seul, dates relatives au jour de l'essai : le circuit est ouvert le jour même, donc une date déclarée **antérieure**
  n'est pas jouable à l'écran (elle serait avant l'ouverture) ; elle est prouvée en intégration (horloge fixée) et en unit-web (paramètres).
- R2 (rétroactivité, cadrage) : une absence déclarée après coup fait compter un visa daté dedans ; le relevé gardé avec le visa ne dit
  alors pas la délégation (il dit ce que la personne tenait le jour du visa). L'e2e passe par un changement de visa après correction.
- Accès limité : non essayé ici ; `docReview.list` montre le relevé à qui lit les visas (noms de rôles, titulaire, période d'absence,
  jamais de motif) ; `phases.overview` lit déjà les absences (j4a). En V1, sans objet (D-291 Q25).
- Poste d'une version antérieure (R-ANCIEN) : son schéma refuse une opération reçue qui porte `givenAs` ou `receivedOn` (paramètres
  inconnus) ; hors V1 (un seul poste), à dire si des postes de versions différentes partagent un espace.
- Visa reçu daté d'un jour passé : délégation lue au jour déclaré, rôles tenus lus au jour de l'inscription (aucun historique des
  attributions) — dit au guide 08.
- Fuseaux : un point dans un autre fuseau peut juger autrement, vers minuit, le jour d'un visa pour une borne d'absence (R3).
- Demande de décision : le verdict du document suit l'aide unique, mais le message ne reprend pas la note de délégation (fichier limité à
  l'aide unique ; texte de `core/communications`).
- E2e : ni date déclarée passée acceptée (circuit ouvert le jour même), ni décision du jalon ; prouvés en intégration.
- Jour local lu dans le fuseau du processus (R3) ; homonyme sans compte comparé par le nom (R6), comme pour le titulaire.
- Export lisible : sans rôles (cadrage § 5) ; le relevé figure dans l'historique et dans la table répliquée.

## Relance 1 (moment C, consigne `consignes/j4b-relance1.md` sur `fb7fb17d8`)

Fusion de `origin/claude/mandat-autonomie-cp` (tête `fb7fb17d8b7b355986af1b4b10d71a68abe39797`) dans la branche, sans réécriture :
`b51fecea9` (fusion sans conflit).

| Point | Fait | Preuve |
|---|---|---|
| R1 | Le service calcule toujours le rôle au moment du visa au poste d'origine et le porte dans l'opération (`journalUnder`, `JOURNAL_ADDABLE_KEYS` : `docReview.giveVisa`, `docReview.inscribeVisa`, `docReview.changeVisa` → `['givenAs']`) ; jamais recalculé au point ni au rejeu ; l'écran n'envoie plus rien | intégration : appel sans `givenAs` → rôle gardé ; deux postes : `sync_ops.params` de B porte `givenAs`, même valeur partout dans les deux ordres ; mutations MR1 et M12 rouges |
| R2 | Changer un visa reçu daté : le champ part de la date en place ; aide « Gardée telle quelle (date du visa reçu : 19/12/2026) … » ; la changer reste possible | unit-web (champ, aide, paramètres) ; intégration (source corrigée le 22/12 : date du 19/12 gardée, jalon toujours fourni) |
| R3 | « relevé » retiré des textes visibles : refus « le délégataire nommé quand l’absence de … a été déclarée est … », détail « Les rôles du projet ont changé : rouvrez l’encart. » ; guides 05 (« nommé dans l’absence », deux absences qui se chevauchent) et 08 (« avant cette mise à jour de Project OS, sans rôle gardé », absence retirée après le visa, changement d'un visa reçu daté) ; phrase du guide 03 corrigée. **R8 non fait** : depuis R1 l'écran n'a plus besoin des rôles pour envoyer un visa ; l'attente de leur lecture est retirée au lieu d'être affichée | unitaire ; vérification des guides |
| R4 | `milestoneDelegateRoles` (role-absence.ts) lue par `plannedDelegateRoles` et `visaDelegateRoles` ; `roleWord` par `plural()` du noyau ; `absencePeriodText` par `shortDay` ; import inutile retiré. `today()` : `PhaseService.today()` (phases.ts, hors des parties attribuées) et `DocReviewService.today()` restent deux appels de la même règle (`dayOfInstant(now())`) : aucun module commun ne porte un « jour de l'opération », et la partie de `phases.ts` qui le définit n'est pas à moi | `mandat-j4a-absence` (3 rouges attendus, textes neutres), `mandat-j4b-visa-delegation` (24 verts) |
| R5 | Cette note : ligne D-301, M7 retirée des preuves, compte des essais, fichiers s24a, hash complets, limites (R-ANCIEN, dossier S36-a), anonymisation | — |

**Commits de la relance** (hash complets) : 
- `b51fecea92795248efc3cb30d2219fcc65f415ea` fusion de `origin/claude/mandat-autonomie-cp` ;
- `334741ae4400e80272fa8216638f6d229576dc50` R1 ;
- `029d01d2d0b312dc3432c0d13ca8ddbc8c65da93` R2 ;
- `a864b6b167c316a611c061372b4b9dfbc471a201` R3 ;
- `9ef5aefd8424597f989fdd14bb29d976de5bd048` R4 ;
- `0bcc50ac5f31341760e9779af1085734a6c0bac9` R5 (note) ;
- `de94dea17f9bf764068032a172596bdbe3c9f14a` rôle vide absent des données d'événement : depuis R1 le rôle est toujours calculé ;
  `bao21-visa-circuit` (forme fixée des données) rougissait sur `givenAs: { roles: [], delegations: [] }` ; corrigé dans le service ;
- `be3edd20a67a0194c548437c2bec20a6fff699ad` note complétée (commandes, commits) ; raisons de profiles.ts recalées.

**Commandes de la relance** : 

| Commande | Résultat |
|---|---|
| `npx vitest run tests/unit/` | 782 fichiers verts, 2 rouges, 2 sautés ; **11 583 verts, 4 rouges attendus** (`migrations-frozen` complétude ; `mandat-j4a-absence` ×3 textes neutres) |
| `npx vitest run tests/unit-web/` | 515 fichiers verts, 1 rouge ; **5 197 verts, 3 rouges attendus** (`mandat-j4a-roles` ×3 textes neutres) |
| intégration : `bao21-*`, `mandat-j*`, `sav-anon-*`, `sync-roles-conflits`, `recovery-fields-inventory`, `mandat-s24a-avis-specialises`, `mandat-s05-methode-adaptable`, `mandat-l2-preuve-jalon`, `mandat-s36a1-dossier`, `f3b-garde-inventaire`, `phases`, `phase-roles` | 34 fichiers : 315 verts, 3 rouges — `bao21-visa-circuit` ×2 (corrigé, commit `de94dea17`) et `sav-anon-inventaire` ×1 (attendu, passage) ; après correction, `bao21-visa-circuit`, `bao21-visa-deux-postes` et j4b ×2 : **35 verts** |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` (mêmes 13 fichiers qu'avant, `--trace off`) | **32 verts, 1 rouge attendu** (`mandat-j4a-absence`, texte neutre) ; `mandat-j4-delegation` et `mandat-s24a-avis-specialises` verts |
| mutations MR1, M12 (après R1) | rouges (2 et 2), restaurées |
| `npm run typecheck` ; `npm run lint:boundaries` ; `npm run lint:overlaps` | sans erreur ; conformes ; « aucun chevauchement trouvé » |
| `node docs/guide/verifier-guide.mjs` | 3 erreurs, toutes dans `04-projets-vues.md`, identiques à la base |

Passages recalculés après la fusion : empreinte `docreviews.0002` inchangée (`c368b244…cbf`, migration non touchée) ; raisons de
`profiles.ts` pour `giveVisa`, `inscribeVisa`, `changeVisa` recalées sur la branche ; celles d'`open` et `close` recalculées dans le passage.

## Relance 2 (consigne `consignes/j4b-relance2.md` sur `01cc7b384`)

Aucune fusion. Verdict de la relance 1 : conforme avec réserves ; R8 sans objet.

| Point | Fait | Preuve |
|---|---|---|
| R1 | Visa reçu inscrit le jour même (aucune date déclarée) puis modifié : le champ part du jour local de son inscription (`visaDayOf`, règle du jalon, sans copie) ; aide « Gardée telle quelle (date du visa reçu : 20/12/2026) … » ; visa posé par un compte : aucune date | unit-web (brouillon, aide, compte) ; intégration (inscrit le 20/12, source corrigée le 22/12 : daté du 20/12, jalon toujours fourni) ; mutation MR2 (jour d'inscription ignoré) : 1 rouge, restaurée |
| R2 | Note : visa sans relevé = visas d'avant seulement (l. 45) ; formulaire de changement (l. 49-52) ; hash complets ; passage du dossier S36-a réécrit en entier (`line` déclarée, jour d'inscription local par `dayOfInstant`) | — |

Commits : `cc8b957c9ceb8484cbcef60bbdd45fc6396f7a78` R1  ; `205094c16` note et passage du dossier ; le commit qui ajoute le résultat de `tests/unit/` (hash dans le compte rendu de fin).

| Commande | Résultat |
|---|---|
| `npx vitest run` des 17 fichiers de `tests/integration/` qui citent `docReview.` (dont `equipe-droits-s2c-entites`, `mandat-x-s-invite`, `bao21-visa-*`) + j4b unitaire et unit-web | 19 fichiers, **179 verts** |
| `npx vitest run tests/unit/` | 782 fichiers verts, 2 rouges, 2 sautés ; **11 583 verts, 4 rouges attendus** (`migrations-frozen` complétude ; `mandat-j4a-absence` ×3 textes neutres : passages), 53 sautés |
| `npm run typecheck` | sans erreur |
