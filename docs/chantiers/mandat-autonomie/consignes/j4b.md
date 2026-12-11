# Consigne de la tranche j4b (mandat D-288, visa par délégation lu par le jalon, vague 7 bis)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` : historique complet, feuilles de style, méthode.

- Branche : `claude/mandat-j4b`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/j4b.md`.
- Taille : L (trois étapes, un commit chacune au moins : 4.1 règle de preuve ; 4.2 rôle au moment du visa et date déclarée,
  migration ; 4.3 écrans et guides).
- Passage au registre : CH-355.
- Cadrage : `docs/chantiers/mandat-autonomie/cadrage/v7-j4.md` (§ 1, § 2, § 3 option B, § 4.2, § 4.5, § 4.6, § 6) ; note de la
  tranche précédente `docs/chantiers/mandat-autonomie/livraisons/j4a.md` (section « Ce que j4b devra lire de la forme de données ») ;
  note `livraisons/s24a.md` (choix 7). Cette consigne prévaut ; les numéros de ligne sont à revérifier.

**Décisions du propriétaire à respecter** (texte dans `docs/DECISIONS.md`) :
- **D-297** : un visa exigé d'un rôle peut être donné, pendant l'absence datée du titulaire, par un délégataire que la méthode prévoit ;
  la trace nomme le délégataire, le titulaire et la période. Aucun délégataire choisi hors méthode.
- **D-298** : sur un visa passé, le rôle affiché est celui tenu **au moment du visa** (titulaires compris). Il est gardé avec le visa.
  Remplace le choix 7 de s24a (rôle d'aujourd'hui). Un visa antérieur sans ce relevé garde le rôle d'aujourd'hui **et le dit**. Lecture
  de la coordination : la réponse **ne change pas** ce qui fait compter un visa pour un jalon pas encore décidé (titulaire
  d'aujourd'hui ; délégataire relevé dans l'absence datée de j4a).
- **D-301** : un visa **reçu** peut porter sa date déclarée (jamais dans le futur, jamais avant l'ouverture du circuit) ; la date
  d'inscription reste tracée à côté. C'est la date déclarée qui compte pour l'absence.
- **D-64** : rien n'est effacé.

**Tranches parallèles.** decision-motif (CH-356), r2-source (CH-357), r3-avant (CH-358), s36a2 (CH-359) et anon-intervenants (CH-360)
avancent en même temps, sur des fichiers disjoints. Ne touche pas à : `src/renderer/features/projects/PhasesTab.tsx` (decision-motif),
`src/core/meetings/**`, `src/backend/modules/meetings/**`, `src/renderer/features/meetings/**`, `src/backend/modules/backup/**`,
`src/core/backup/**`, `src/renderer/features/backup/**`. Tu es la **seule** tranche qui modifie `src/core/contracts/api/docReviews.ts`
et les guides 05 et 08.

**Lectures de la coordination, retenues comme choix prudents et réversibles** (à écrire « à confirmer ») :
- **Délégataires prévus (M1)** comme j4a : `delegateRoles` des points réservés dont le décideur est le rôle du visa ; le relevé est celui
  de l'absence (j4a, variante A+). Si le rôle du visa ne décide aucun jalon réservé, la méthode ne prévoit aucun délégataire : refus dit.
- **Relevé figé au visa** : à `giveVisa`, `inscribeVisa` et `changeVisa`, le service calcule au poste d'origine ce que le relecteur tient
  (rôle, titulaire, ou délégation avec titulaire et période) et le range sur la ligne du relecteur ; la valeur voyage avec l'opération
  et n'est jamais recalculée au rejeu reçu (même principe que j4a, relance 1 : `callInfo().replaySource === 'received'`).
- **Textes neutres** : « absence de Marie Martin du 10/12 au 20/12 » plutôt que « absente » (question de j4a sur le genre) ; tu reprends
  les textes de `src/core/domain/role-absence.ts` (attribué ci-dessous) sans changer leur règle.

## 1. Titre, geste du chef de projet, lignes couvertes

**Titre.** « Visa par délégation accepté par le jalon, rôle gardé au moment du visa, date déclarée d'un visa reçu ».

**Geste** (cadrage § 2.1, étapes 4 à 6, et § 2.2) :
- Marie Martin (« Responsable du budget ») est absente du 10/12 au 20/12 (j4a) ; Luc Petit tient « Suppléant », délégataire prévu.
- Le 21/12, Claire inscrit le visa **reçu** de Luc, donné par courriel le 19/12 : date déclarée 19/12, source « courriel du 19/12 ».
- Le jalon accepte : « Fourni (version 2) — visé par Luc Petit pour Marie Martin, absence du 10 au 20/12 ». Encart « Visas » : « rôle
  « Suppléant » au moment du visa ; par délégation de Marie Martin (« Responsable du budget »), absence du 10 au 20/12 ; visa du 19/12,
  inscrit le 21/12 ». Décision : la ligne `document_proof` garde la délégation (jamais la ligne de décision).
- Un mois plus tard, « Suppléant » passe de Luc à Paul : l'encart dit toujours ce que Luc tenait au moment du visa.
- Refus dits (cadrage § 2.2) : hors des dates ; aucune absence déclarée ; délégataire non prévu ; méthode sans délégataire ; date
  déclarée dans le futur ou avant l'ouverture du circuit.
- Visa ancien (avant cette tranche) : « rôle d'aujourd'hui : … ».

**Lignes couvertes.** S04-c ; D-298 ; D-301 ; suite de S24-a. UC-20, UC-27.

**Non couvert ici** (écris-le) : délégataires de visa déclarés au niveau du rôle (M2) ; décision de jalon par délégation (garde
EXT-A-7 inchangée) ; deux postes Windows (Q12).

## 2. Fichiers attribués

**Code.**
- `src/core/domain/obligations.ts` : `EvidenceCircuit`, `EvidenceRole`, `EvidenceSources`, `EvidenceStatus.notes`, `carrierEvidence`,
  `evidenceFactsOf`, `deliverableStatuses`, aide unique `evidenceRoleOf` (fin de la triple construction relevée par s24a).
- `src/core/domain/role-absence.ts` : textes neutres, réutilisation des règles de j4a.
- `src/core/contracts/api/docReviews.ts` (ajout seul) : `inscribeVisa.receivedOn?` ; `DocReviewReviewer.givenAs?`,
  `DocReviewReviewer.receivedOn?` ; formes exactes à fixer et à écrire dans la note.
- `src/backend/modules/docreviews/{service,migrations,index}.ts` : migration `docreviews.0002` (ajout seul, colonnes sur
  `doc_review_reviewers`, table répliquée) ; relevé au visa ; port des circuits pour le jalon (date du visa et relevé transmis).
- `src/core/doc-reviews/index.ts` : `visaLine` et aides de texte (le rôle au moment du visa, la délégation, les deux dates).
- `src/backend/modules/core/phases.ts` : `evidenceSources` et `proofData` seulement.
- `src/renderer/features/projects/ExpectedDocuments.tsx` ; `src/renderer/features/projects/DecisionRequestDialog.tsx` (aide unique
  seulement ; `missingTexts` reste exportée, decision-motif l'importe).
- `src/renderer/features/docreviews/{visa-model.ts,VisaPanelView.tsx,VisaPanel.tsx}` (champ « date du visa reçu » à l'inscription).
- Une ligne par méthode touchée dans `src/core/access/profiles.ts` (raisons) et `src/backend/modules/sync/recovery-fields.ts`
  (paramètres nouveaux des opérations de visa). Transferts P-6 (EQUIPE-DROITS, SD) : faits par la coordination.

**Guides.** `docs/guide/05-phases-jalons.md` (visa par délégation au jalon), `docs/guide/08-documents-modeles.md` (rôle au moment du
visa, date du visa reçu). La phrase pour le guide 03 (« Délégataires prévus ») va dans ta note.

**Essais neufs.** `tests/unit/mandat-j4b-*.test.ts`, `tests/unit-web/mandat-j4b-*.test.ts`,
`tests/integration/mandat-j4b-visa-delegation.test.ts`, `tests/integration/mandat-j4b-deux-postes.test.ts` (forme de
`bao21-visa-deux-postes.test.ts`), `tests/e2e/mandat-j4-delegation.spec.ts`. Attentes voisines possibles (forme des faits ou du texte
de l'encart) : `tests/unit/mandat-j2b-preuve.test.ts`, `tests/unit/sm17-obligations.test.ts`, `tests/unit-web/mandat-j2b-ecrans.test.ts`,
essais `mandat-s24a-*` (choix 7 remplacé par D-298) : attribuées, lignes nommées seulement ; dis chaque attente avant et après.

**Note.** `docs/chantiers/mandat-autonomie/livraisons/j4b.md`.

## 3. Lecture seule et passages à demander

**Lecture seule** : `src/backend/modules/sync/**` (hors la ligne de `recovery-fields.ts`), `src/core/access/**` (hors la ligne de
`profiles.ts`), `src/backend/modules/backup/**`, `src/renderer/features/projects/PhasesTab.tsx`.

**Passages**, avec la valeur exacte : empreinte de `docreviews.0002` (`migrations-frozen`) ; classement des colonnes neuves à l'export
anonymisé (le relevé porte des noms de personnes : constante de `anonymize.ts` proposée) ; `docs/CONTRACTS.md` § 8 ; si un changement de
`sync/**` est indispensable pour que la valeur voyage, le passage exact ; tout essai existant devenu faux.

## 4. Instructions d'implémentation

### 4.1 Règle de preuve (`carrierEvidence`, une seule règle, noyau et écrans)
Cadrage § 4.2 : pour le rôle K de titulaire H, un visa de R sur la version visée compte si `isRolePerson(H, R)`, **ou** s'il existe une
absence A de K (j4a : `absenceOn`), non retirée, de titulaire relevé H, dont la période contient le **jour local de la date qui compte**
(date déclarée si présente, sinon date du visa), et un délégataire relevé D, de rôle prévu pour ce visa (M1), avec `isRolePerson(D, R)`.
Le visa accepté ajoute une **note** (pas un manque) ; les refus sont des manques (`EvidenceGap`) aux phrases du cadrage § 2.2.

### 4.2 Rôle au moment du visa et date déclarée (migration `docreviews.0002`)
- Colonnes ajoutées à `doc_review_reviewers` (noms à fixer) : le relevé (rôle, titulaire, délégation avec période ; JSON) et la date
  déclarée. Visas existants : `NULL` (rôle d'aujourd'hui, dit comme tel).
- `inscribeVisa` : `receivedOn?` (`AAAA-MM-JJ`), refus si futur ou avant l'ouverture du circuit ; `giveVisa` (visa donné dans Project
  OS) : pas de date déclarée.
- Le relevé est calculé et contrôlé au poste d'origine, voyage avec l'opération, jamais recalculé au rejeu reçu.
- `changeVisa` : nouveau relevé et nouvelle date ; l'ancien reste dans l'historique.

### 4.3 Écrans et guides
- Encart « Visas » : rôle au moment du visa ; délégation ; deux dates pour un visa reçu ; visa ancien : « rôle d'aujourd'hui ».
- Inscription d'un visa reçu : champ « Date du visa reçu » (facultatif, aujourd'hui par défaut), refus dit sans fermer.
- `ExpectedDocuments` et la demande de décision : la note de délégation, par l'aide unique.

## 5. Recette

**Essais rouges d'abord**, sur la base, avec les seuls fichiers d'essai neufs.
- **Unitaire** : cadrage § 4.5 (bornes, sans absence, retirée, titulaire remplacé, délégataire non prévu, jalon indicatif, rôle de visa
  non décideur, homonyme, visa changé après, défavorable et réserves) ; date déclarée (future, avant le circuit, dans l'absence alors
  que l'inscription est après) ; relevé figé (Suppléant changé après le visa).
- **Unit-web** : encart (délégation, deux dates, visa ancien), champ de date, `ExpectedDocuments`.
- **Intégration, poste seul** (horloge fixée) et **deux postes** (même verdict partout, relevé identique, `replicatedFingerprints`
  égales ; Suppléant changé en même temps sur l'autre poste).
- **e2e** `mandat-j4-delegation.spec.ts` : geste du § 1, pannes (hors dates, délégataire non prévu, date future), relance au milieu.
- **Mutations** : cadrage § 4.6 (1 à 10), plus : date d'inscription au lieu de la date déclarée ; relevé recalculé au rejeu ; rôle
  d'aujourd'hui affiché sur un visa relevé. Une à une, rouges, puis restaurées.
- **Voisins** : e2e `phase-roles`, `phases`, `bao21-visa`, `bao4-visa-equipe`, `mandat-s05-methode-adaptable`,
  `mandat-s24a-avis-specialises`, `mandat-l2-preuve-jalon`, `mandat-j3-go-mep`, `mandat-j3b-demande-decision`, `mandat-j4a-absence`,
  `mandat-x-b1-pv-vise-restaure`, `mandat-s36a1-dossier-projet` ; intégration `bao21-*`, `mandat-j*`, `sync-*` voisins,
  `migrations-frozen` et `sav-anon-*` (rouges attendus : passages) ; `node docs/guide/verifier-guide.mjs`.

## 6. Contrat, migration, droit, taille

- **Contrat** `docReviews.ts`, ajout seul. **Migration** `docreviews.0002`, ajout seul, table répliquée. **Droit** : aucune méthode
  nouvelle. **Taille : L.**

## Fin

1. Rejoue tout ce que demande le § 5, avec l'historique complet.
2. Lance `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps`.
3. Écris ta note : lignes couvertes, fichiers, commandes et résultats chiffrés, choix à confirmer, passages, phrases du guide, limites.
4. Pousse ta branche.
5. Termine par un message court : branche, hash complet de la tête, statut.
