# Livraison v4-suites — passages de code laissés ouverts par la vague 4 (mandat D-288, après la vague 4)

- Branche `claude/mandat-v4-suites`, base `3a7b9a391faee2c64f4a45f33246bb518ca93682` (consigne versionnée sur `1cb72ea00`,
  vague 4 intégrée et vérifiée, CH-336 ; inscription CH-337). Une tranche = une conversation (D-292).
- Historique complet récupéré (`git fetch --unshallow origin`) ; `git cat-file -e 990da057^{commit}` réussit : la garde UI-SOMBRE
  a été jouée.
- Données fictives (Claire, Marie Martin, « Jean Dupont » comme nom saisi). Aucune mise en production.

## Statut

| Partie | Statut | En une phrase |
|---|---|---|
| A — aperçu de migration | **livré** | Le plan de migration dit « un visa « Favorable avec réserves » ne suffit plus » (ou « suffit de nouveau »). |
| B — comparaison de versions | **livré**, avec passage d'essais | La comparaison dit « visa avec réserves : accepté → exclu » ; deux essais j2b qui affirmaient l'ancienne phrase sont à retoucher (passage P-B). |
| C — éditeur natif | **livré** | Une section « à rédiger » se présente « Paragraphe N (à rédiger) », sans badge « reliée à la donnée ». |
| D — porteur cité | **partiel** | La règle et la lecture sont faites ; la fenêtre ne reçoit pas encore les rôles du projet : passage de deux lignes (P-D) dans `PhasesTab.tsx` et `ClosurePanel.tsx`, vérifié dans un dossier jetable. |
| E — export du tableau de bord | **livré**, avec passage d'essai | Le PDF et le classeur disent la phrase de l'écran sous « Avancement » ; un essai l3-5 qui exigeait un fichier identique est à retoucher (passage P-E). |
| F — export anonymisé | **livré** | Un nom saisi puis remplacé n'est plus en clair (cliché du point et historique). |
| G — e2e instable | **cause établie, dans le produit** ; essai laissé tel quel | Boucle d'écho entre la console et le processus principal ; passage P-G dans `src/main/main.ts`, vérifié (25 sur 25 sous charge, contre 4 à 5 échecs sur 25 à 40 sans). |

« Terminé » attend l'intégration et la vérification sur le produit assemblé, par la coordination.

## Ce que le chef de projet peut faire

- **A, B.** Claire migre son projet vers une version de méthode qui exclut le visa « avec réserves » pour le PV de recette :
  l'aperçu de migration dit « Le document « PV de recette » : un visa « Favorable avec réserves » ne suffit plus, pour les points à
  venir ; un point déjà décidé n’est pas rouvert. » (« suffit de nouveau » dans l'autre sens), et la comparaison des versions dit
  « visa avec réserves : accepté → exclu ».
- **C.** Dans « Modifier dans Project OS », une section « à rédiger » s'appelle « Paragraphe N (à rédiger) », sans le badge
  « reliée à la donnée ». Une valeur reliée ordinaire garde « (valeur reliée) » et son badge. L'enregistrement ne change pas.
- **D.** « Préparer la demande de décision… » cite le même document que « Documents à fournir » (après le passage P-D).
- **E.** L'export PDF ou classeur du tableau de bord dit « 1 édition diffusée d’un point n’est pas comptée : … », comme l'écran ;
  si la lecture des points échoue, il dit la phrase de l'écran pour ce cas.
- **F.** L'export anonymisé ne laisse en clair aucun nom saisi à la main dans un champ « personne », même remplacé depuis.

## Lignes couvertes et preuves

### A — `src/backend/modules/core/project-migration.ts` (`impactsOf`)

- Au même niveau de preuve, l'option `reserves` (absente = `accepted`, lue par `evidenceOf` du noyau) est comparée. Phrase bâtie sur
  `RESERVES_EXCLUDED_LABEL` (« Un visa « Favorable avec réserves » ne suffit pas » → « un visa « Favorable avec réserves » ») ; aucune
  seconde copie du libellé. Un changement de niveau garde la phrase d'avant (une seule phrase par document).
- Intégration : `tests/integration/sm26-changement-version.test.ts`, cas « v4-suites (A, j2b P1) » : méthode V1 (visa, réserves
  acceptées) → V2 (réserves exclues) : « ne suffit plus » ; projet migré ; V2 → V3 (réserves de nouveau acceptées) : « suffit de
  nouveau » ; vers 1.0.0 : même phrase ; aucune phrase « preuve exigée ». Rouge sur la base (`expected [] to include …`).

### B — `src/core/domain/method-diff.ts`

- Quand seul `reserves` change (même niveau, reste de la preuve identique) : « visa avec réserves : accepté → exclu » (ou l'inverse).
  Réserves et rôles changés ensemble : « preuve exigée modifiée », comme avant. `accepted` écrit = absent : aucune différence (depuis
  la relecture : avant, ce cas disait « preuve exigée modifiée » sans que le sens change).
- Unitaire : `tests/unit/mandat-coord-v2.test.ts`, cas « v4-suites (B, j2b P2) » ; les cas existants restent verts sans retouche.
  Rouge sur la base (`expected [ 'preuve exigée modifiée' ] to deeply equal …`).
- **Conséquence** : deux essais j2b affirmaient « preuve exigée modifiée » pour ce cas précis ; ils échouent maintenant
  (`tests/unit/mandat-j2b-preuve.test.ts:115`, `tests/integration/mandat-j2b-preuve.test.ts:164`). Fichiers non attribués : passage P-B.

### C — `src/renderer/features/documents/NativeEditor.tsx` (`DraftBlockEditor`, paragraphe en texte simple)

- Règle unique : `sectionsToWrite([bloc]) > 0` de `src/core/documents/sources.ts` (même marqueur que l'encart « Visas » et la preuve
  du jalon). Libellé « Paragraphe N (à rédiger) », badge retiré. Ni seconde expression, ni seconde liste.
- `readNative`, l'enregistrement (`draftEdit`, `nativeEdits`) et le rendu DOCX ne changent pas.
- Exports ajoutés au fichier pour l'essai à rendu réel : `initialDraft`, `DraftBlockEditor`, type `DraftBlock` (aucune signature
  existante changée).
- Unit-web : `tests/unit-web/mandat-v4-suites.test.ts` (rendu `react-dom/server` du bloc réel) : marqueur nommé et ancien libellé ;
  autre valeur reliée (présente ou absente) inchangée ; enregistrement inchangé (`keep`, puis texte avec rang). Rouge sur la base :
  d'abord faute des exports, puis, exports seuls ajoutés à la base, `expected ' Paragraphe 2 (valeur reliée) reliée …' to contain
  'Paragraphe 2 (à rédiger)'`.
- E2e : `tests/e2e/mandat-v4-suites.spec.ts`, test « C » : note de cadrage générée (Services 2.2.0), « Modifier dans Project OS » :
  la section « Contexte » est « Paragraphe N (à rédiger) », sans badge ; toutes les sections marquées le sont ; le badge reste sur une
  valeur reliée ordinaire ; rédigée, enregistrée en version 2, rouverte : plus « à rédiger ».

### D — `ExpectedDocuments.tsx` et `DecisionRequestDialog.tsx`

- `ExpectedDocuments.tsx` : extraction et export de
  `readEvidenceFacts(model, items, phaseKey, keep?)` — corps d'avant du `useQuery` (porteurs des documents de l'étape qui exigent
  plus qu'une déclaration, `documents.get`, `readCircuits`, `evidenceFactsOf`). Le `useQuery` l'appelle ; comportement inchangé
  (la fiche lue reste gardée pour le nombre de sections de j2b). `keep` (facultatif) reçoit la fiche lue et l'échec de lecture de
  chaque porteur. Aucune signature exportée existante n'a changé.
- `DecisionRequestDialog.tsx` (`readDecisionDocuments`) : sources = `readEvidenceFacts` + rôles du projet (même construction que
  l'écran : rôle sans personne = non attribué) → `expectedDocumentRows(…, sources)` → `providedIds[0] ?? openCarrierIds[0]` à tous les
  niveaux. La fiche lue pour les faits sert à la version citée ; une fiche refusée ou en panne n'est pas relue (aucun second refus).
  Lectures : `documents.get`, `docReview.list` (celles de l'écran), `communications.copy` ; aucune écriture.
- **Branche `several`** : retirée du cas général. Elle ne reste que si la fenêtre ne reçoit **pas** les rôles (`roles` absent) et
  qu'un document à visas a plusieurs porteurs : sans les rôles, aucun visa ne peut être rattaché à une personne, et la fenêtre
  citerait un autre porteur que l'écran. Choix prudent de la session (voir plus bas) ; il disparaît de fait avec le passage P-D.
- **Rôles du projet** : la fenêtre ne les reçoit pas aujourd'hui (seul `phases.overview` les donne, et la consigne interdit une
  lecture de plus). Prop facultative `roles` ajoutée à `DecisionRequestDialog` ; les deux appelants (non attribués) doivent la passer :
  passage P-D.
- Unit-web : `tests/unit-web/mandat-j3b-demande-decision.test.ts` (fichier attribué) : PV-1 « Validé » en V1 sans visa, PV-4
  « Validé » en V2 avec visa, preuve « visas » : le message cite PV-4, comme `expectedDocumentRows` avec les faits de
  `readEvidenceFacts` ; lectures exactes `documents.get, docReview.list, documents.get, docReview.list` ; sans visa : le premier
  porteur ; sans rôles : aucun (prudent) ; fiche refusée ou en panne : une seule lecture. L'essai j3b existant des lectures a été
  adapté (une lecture des visas de plus, celle de l'écran). Rouge sur la base (3 cas).
- E2e : `tests/e2e/mandat-v4-suites.spec.ts`, test « D » : Go MEP, deux porteurs, « Documents à fournir » dit « Fourni (version 2) :
  PV-2 PV de recette », le message cite PV-2 ; panne (version concurrente : version 3 arrivée sur PV-2) : l'écran et le message
  citent le même porteur. **Rouge sur la branche seule** (la fenêtre retombe sur « plusieurs documents le portent », faute des
  rôles) ; **vert avec le passage P-D** posé dans un dossier jetable (`mandat-v4-suites` 2 sur 2, `mandat-j3b-demande-decision`
  2 sur 2).

### E — `dashboard-print.ts` et `bao16-dashboard.ts`

- `DashboardPrintInput.editionsExcluded?: number | 'unread'` (ajout). Partie « Avancement » : sous le tableau, une table d'une phrase
  (colonne « Remarques ») : `editionsExcludedText(n)` du noyau, ou `EDITIONS_UNREAD_TEXT` si la lecture a échoué ; rien pour 0 ou absent.
- `bao16-dashboard.ts` : passe `excluded.size` ; si `report.list` échoue, passe `'unread'` (plus de recompte silencieux). Encart
  « Avancement » non repris, ou compte sans le droit de lire les points : rien n'est lu, rien n'est dit (inchangé).
- Intégration : `tests/integration/mandat-v4-suites.test.ts` (E) : PDF et classeur contiennent la phrase, juste après les lignes de
  l'avancement, une fois ; les lignes de l'avancement ne changent pas ; lecture des points en panne : la phrase de l'écran ; encart
  masqué : `report.list` non appelé, aucune phrase ; compte « Éléments sans points » (espace d'équipe simulé, D-291 Q25) : rien lu,
  aucun refus inscrit. Rouge sur la base (2 cas ; le cas « encart masqué » est une garde de non-régression, vert sur la base).
- **Conséquence** : `tests/integration/mandat-l3-5-editions.test.ts:141` exigeait un classeur identique avant et après la diffusion ;
  il échoue maintenant (la phrase s'ajoute). Passage P-E.

### F — `src/backend/modules/backup/anonymize.ts` (relevé des noms orphelins)

- Transfert de zone (SAV-ANON-COURRIELS, CH-130 clos) vers cette tranche, selon la consigne.
- Juste après la boucle `PERSON_NAME_COLUMNS` : table `progress_reports`, colonne `snapshot`, lecture tolérante
  (`try { JSON.parse } catch {}`), `orphan(e.assignee)` pour chaque `e` de `frozen.overdue` (chaînes non vides, par `orphan`).
- Historique (point 3, fait) : valeurs avant et après d'un champ « personne » (`fields.<clé>`) d'un élément ou d'un projet, selon
  la sorte de l'élément dans l'export. Aucune autre partie touchée.
- Intégration : `tests/integration/mandat-v4-suites.test.ts` (F), 3 cas : scénario de la consigne (retard confié à « Jean Dupont »,
  point, réaffecté à Claire : « Dupont » absent du texte exporté, `assignee` du point = « Personne N ») ; historique seul (sans point) ;
  champ retiré par un changement de méthode après le point (seul le cliché garde le nom). Rouge sur la base (2 cas ; le troisième est
  ajouté ensuite pour que la mutation du cliché rougisse).
- `tests/integration/sav-anon-inventaire.test.ts:305` : description de `snapshot` corrigée (elle disait qu'un nom saisi puis remplacé
  reste) ; seul changement permis par la consigne.

### G — `tests/e2e/mandat-b1-console.spec.ts` (non modifié)

- **Symptôme reproduit** : `data-noir="true"` au lieu de `false` à la ligne 169, 5 échecs sur 40 (sous la charge de Vitest), 4 sur 25
  sous trois processus de calcul.
- **Cause, établie par une copie instrumentée jetable** (journal des `keydown`, de `aria-pressed` et des événements
  `publicScreen.state` à la console) : le focus n'est pas en cause (`activeElement` = `DIV`, la touche arrive, `target=DIV`). Le
  processus principal **renvoie à la console l'état que la console vient de lui envoyer** (`publicRelay.onChange` →
  `sendPublicState()`), et la console l'applique (`setNoir(p.noir)`). Quand une bascule « noir » croise une autre mise à jour en vol
  (changement de diapositive juste avant la touche « B » de la télécommande), deux états opposés sont en vol : chaque écho périmé
  rebascule la console, qui renvoie l'état, et ainsi de suite. Le journal montre des centaines d'allers-retours
  (`state noir=false`, `pressed->false`, `state noir=true`, `pressed->true`, … jusqu'à 3 403 entrées en 1,5 s) ; la touche « b »
  tombe au hasard dans la boucle, ou l'arrête sur « noir ». **Défaut du produit** : l'écran public peut clignoter noir/visible sans
  fin pendant une séance réelle si deux commandes se croisent.
- **Correction** : dans le produit, hors des fichiers des réunions ; non posée (consigne). Passage P-G. Vérifié dans un dossier
  jetable (base + passage, application construite) : copie instrumentée, 25 sur 25 sous la même charge, aucun écho, deux entrées
  par journal.
- Rejeu sur la branche, sans charge ajoutée : voir « Commandes exécutées ».

## Reprise après relecture indépendante

Relecture par un agent en lecture seule, avec le code et la consigne, sans mes conclusions. Il a rejoué les essais unitaires,
unit-web et d'intégration de la tranche (52 sur 52) ; l'e2e n'a pas été rejoué par lui.

Retenu et corrigé :
- **B** : `reserves: 'accepted'` écrit, comparé à un membre absent, disait encore « preuve exigée modifiée » ; c'est maintenant
  « aucune différence » (essai `mandat-coord-v2` resserré ; mutation B rejouée : rouge).
- Commentaire faux en tête de `tests/unit-web/mandat-v4-suites.test.ts` (les essais D sont dans `mandat-j3b-demande-decision`).

Retenu comme limite ou déclaration (voir plus bas) :
- **D** n'agit dans le produit assemblé qu'avec le passage P-D (constat bloquant du relecteur, déjà connu : statut « partiel »).
- Signatures étendues, facultatives et rétrocompatibles : `readEvidenceFacts(model, items, phaseKey, keep?)` (la consigne fixe trois
  paramètres ; le quatrième évite un second `documents.get` et un second refus) ; `readDecisionDocuments(…, roles?)` ; exports d'essai
  de `NativeEditor.tsx`.
- **C** : la règle reconnaît le **marqueur** (`sectionsToWrite`), pas la source `redaction.texte`, que `NativeLink` ne porte pas
  (`key`, `text`, `missing` seulement). Une section rédigée puis enregistrée redevient « (valeur reliée) » avec le badge ; un paragraphe
  qui porterait à la fois un marqueur « à rédiger » et une autre valeur reliée perd son badge.
- **A** : la phrase dérive de `RESERVES_EXCLUDED_LABEL` par deux remplacements ; un changement de forme du libellé la dégraderait
  (l'essai sm26, au texte écrit en dur, le verrait).

Non retenu :
- « G non traité, note absente » : la relecture a porté sur un état antérieur au commit de cette note ; la cause de G est établie
  (section G), l'essai reste tel quel comme le veut la consigne pour une cause dans le produit.

## Relance 1 (moment C, consigne `consignes/v4-suites-relance1.md` sur `aea84deeb`)

Verdict de la coordination sur `f12164345` : « prête à intégrer » avec P-D, P-B, P-E et P-G, posés par la coordination (non refaits
ici). Trois corrections dans les fichiers de la tranche.

### 1. F — aucun remplacement en trop (`anonymize.ts`)

- Un seul bloc, après le relevé des positions d'attribution (il a besoin des définitions des méthodes) : cliché du point
  (`frozen.overdue[].assignee`) et historique (`fields.<clé>`).
- **Genre au moment des faits.** La version de la méthode en vigueur se relit dans l'historique du projet (changements
  `methodVersion` et `methodKey` de ses événements, migrations et retours arrière) : au rang de l'événement pour l'historique ; à la
  date de création du point (`created_at`) pour le cliché ; un événement écrit par une migration porte sa version de départ
  (`data.fromVersion`). N'est relevée qu'une valeur d'un champ de genre « personne » à ce moment-là ; illisible : version courante.
  Pour le cliché, le champ est celui du rôle `assignee` du type de l'élément : un responsable tenu dans un champ texte
  (« Prestataire ») n'est pas relevé.
- **Gardes** aux deux points : ni mot gardé (`columnOnlyWord` : « ? », « - »…), ni nombre (`NUMERIC`), ni date (forme
  `AAAA-MM-JJ`, `JJ/MM/AAAA`, avec ou sans heure).
- Essais ajoutés (`tests/integration/mandat-v4-suites.test.ts`, « relance 1 ») : migration date → personne (aucune date remplacée :
  échéance, date du point) ; liste devenue « personne » (l'ancienne valeur n'est pas relevée) ; « ? » saisi puis remplacé ; date
  `01/03/2027` saisie puis remplacée ; responsable dans un champ texte (« Prestataire ») ; champ du responsable devenu texte après le
  point (seul le cliché garde « Jean Dupont » : relevé). Les cas « Jean Dupont » d'avant restent verts.
- Note : dans le cas « migration date → personne » sans nouvelle saisie, la date reste la valeur **courante** du champ devenu
  « personne » ; elle est alors relevée par le relevé d'avant la tranche (champs « personne » des éléments) et remplacée partout. Hors
  des deux points de la tranche ; l'essai suit le cas de la consigne (date gardée par l'historique seul). Signalé ici.

### 2. E — aperçu des droits illisible (`bao16-dashboard.ts`)

- `access.myPermissions` en échec : `report.list` n'est pas lu (aucun refus inscrit), et le fichier dit `EDITIONS_UNREAD_TEXT`
  (`editionsUnread = progressShown && !mine`). Essai « relance 1 — aperçu des droits illisible ».

### 3. D — une seule règle (`DecisionRequestDialog.tsx`)

- Branche `several` retirée : rôles `?? []` (comme l'écran avant la lecture des rôles), puis `providedIds[0] ?? openCarrierIds[0]`.
  Le choix 1 « rôles absents » ci-dessous est remplacé par cette règle.
- Le texte « plusieurs documents le portent » et le membre `several` restent dans `src/core/communications/decision-request.ts`
  (lu seulement, non attribué) ; plus aucun appelant ne les pose. Passage facultatif : les retirer du noyau (`documentLine`, l. 95, et
  le membre `several` de `DecisionRequestDocument`).
- Essai j3b adapté : sans rôles, le message cite le porteur que l'écran cite avec `roles ?? []` (PV-1), jamais « plusieurs ».
- **Guide 15** (remplace la phrase proposée plus bas) : l. 69-71, remplacer « Quand la méthode exige une pièce, une version ou des
  visas et que plusieurs éléments portent le même document, aucun n’est cité : le message renvoie à « Documents à fournir », qui dit
  lequel fait preuve ; » par « Quand plusieurs éléments portent le même document, le message cite celui que cite « Documents à
  fournir » : celui qui fait preuve, sinon le premier en cours ; ».

### Mutations de la relance (une à la fois, restaurées)

| Mutation | Essai | Résultat |
|---|---|---|
| gardes de nombre et de date retirées | migration date → personne | rouge |
| forme de date retirée | date `01/03/2027` | rouge |
| `columnOnlyWord` retiré | « ? » saisi puis remplacé | rouge |
| genre lu sur la version courante | liste devenue « personne » | rouge |
| responsable d'un champ texte relevé | « Prestataire » | rouge |
| `assignee` du cliché non relevé | champ devenu texte après le point | rouge |
| historique non relevé | historique seul | rouge |
| E : échec de l'aperçu des droits non dit | aperçu des droits illisible | rouge |
| D : branche `several` remise | unit-web j3b | rouge |

### Commandes de la relance

| Commande | Résultat |
|---|---|
| `npx vitest run tests/integration/mandat-v4-suites.test.ts` | 13 sur 13 |
| `npx vitest run tests/unit-web/mandat-j3b-demande-decision.test.ts` | 17 sur 17 |
| `npx vitest run tests/integration/` (1 056 fichiers) | 10 151 réussis, 3 échecs, 81 ignorés, 2 échecs attendus : `mandat-j2b-preuve` et `mandat-l3-5-editions` (P-B, P-E, posés par la coordination) ; `bao5-ressources` (« personne retirée… », l. 378 : `not.toContain('300')` sur un JSON qui porte des identifiants et un horodatage du moment) — vert seul, sur la branche comme sur la base : essai fragile, sans lien avec la tranche |
| `npx vitest run tests/unit-web/` (historique complet, UI-SOMBRE comprise) | 499 fichiers, 4 982 sur 4 982 |
| `npm run typecheck` ; `lint:boundaries` ; `lint:overlaps` | sans erreur ; conformes ; aucun chevauchement |
| e2e `mandat-v4-suites` + `mandat-j3b-demande-decision`, branche seule | 3 sur 4 : D rouge, faute de P-D (cite PV-1, l'écran PV-2) |
| même e2e, P-D posé dans un dossier jetable sur `4af446f60` | 4 sur 4 |

### Commits de la relance

- `4af446f6070f5287340a6f850ad3e44a21df0826` corrections F, E, D et essais ;
- le commit qui porte cette section : tête de la branche, donnée dans le compte rendu.

## Changements visibles

- Aperçu de migration : nouvelle phrase quand seule l'option des réserves change (A).
- Comparaison des versions de méthode : « visa avec réserves : accepté → exclu » au lieu de « preuve exigée modifiée » dans ce cas (B).
- Éditeur natif : « Paragraphe N (à rédiger) », sans badge, pour une section à rédiger (C).
- Demande de décision : le porteur cité est celui de « Documents à fournir » ; plus de « plusieurs documents le portent » dès que les
  rôles sont passés (D, après P-D).
- Export du tableau de bord : une ligne « Remarques » et la phrase de l'écran sous « Avancement », quand une édition est exclue ou
  quand la lecture des points échoue (E).
- Export anonymisé : un nom saisi à la main et remplacé depuis reçoit un pseudonyme partout (F).

## Contrat et migration

Aucun contrat d'API, aucune migration, aucun droit nouveau. Ajouts internes : `DashboardPrintInput.editionsExcluded` (noyau,
facultatif) ; `readEvidenceFacts` exporté ; prop facultative `roles` de `DecisionRequestDialog` ; exports d'essai de `NativeEditor.tsx`.
Rien à écrire dans `docs/CONTRACTS.md` § 8 (aucun fichier `src/core/contracts/**` touché).

## Fichiers modifiés

- `src/backend/modules/core/project-migration.ts` (A)
- `src/core/domain/method-diff.ts` (B)
- `src/renderer/features/documents/NativeEditor.tsx` (C)
- `src/renderer/features/projects/ExpectedDocuments.tsx`, `src/renderer/features/projects/DecisionRequestDialog.tsx` (D)
- `src/core/documents/dashboard-print.ts`, `src/backend/modules/documents/bao16-dashboard.ts` (E)
- `src/backend/modules/backup/anonymize.ts` (F)
- Essais : `tests/integration/sm26-changement-version.test.ts` (cas ajouté), `tests/unit/mandat-coord-v2.test.ts` (cas ajouté),
  `tests/unit-web/mandat-j3b-demande-decision.test.ts`, `tests/integration/sav-anon-inventaire.test.ts` (description),
  `tests/unit-web/mandat-v4-suites.test.ts`, `tests/integration/mandat-v4-suites.test.ts`, `tests/e2e/mandat-v4-suites.spec.ts` (nouveaux)
- Cette note.
- Aucune feuille de style, aucun guide, aucun fichier de `.github/`.

## Commandes exécutées (Linux, conteneur)

| Commande | Résultat |
|---|---|
| Rouges sur la base (`git worktree` de `1cb72ea`, essais nouveaux copiés) | A, B, C, D, E (2 cas), F (2 cas) rouges, motifs ci-dessus |
| `npx vitest run` des voisins (47 fichiers : `sm26-changement-version`, `mandat-coord-v2`, `mandat-j2b-*`, `mandat-j3b-*`, `mandat-doc-b3-*`, `documents-natif`, `mandat-l3-5-*`, `mandat-l3-4b-*`, `bao-16-*`, `sav-anon-*`, `mandat-v4-suites`, unitaires et intégration) | 696 sur 699 ; les 3 échecs sont ceux des passages P-B (2) et P-E (1) |
| Même trois fichiers, passages P-B et P-E posés dans un dossier jetable | 32 sur 32 |
| `npx vitest run tests/integration/sav-anon-` | 12 fichiers, 128 sur 128 |
| `npx vitest run tests/unit-web/` (historique complet, garde UI-SOMBRE comprise) | 499 fichiers, 4 982 sur 4 982 |
| `npm run typecheck` ; `npm run lint:boundaries` ; `npm run lint:overlaps` | sans erreur ; « Frontières d’architecture : conformes » ; « aucun chevauchement trouvé » |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-v4-suites.spec.ts --trace off` | C vert ; D rouge sur la branche seule (attendu, faute de P-D) |
| Même e2e + `mandat-j3b-demande-decision`, passage P-D posé (dossier jetable, application construite) | 4 sur 4 |
| e2e voisins : `bao-16-imprimer`, `bao-16-portefeuille`, `bao-16-tableau-de-bord`, `mandat-doc-b3-livrables`, `mandat-j2b-reserves-a-rediger`, `mandat-j3b-demande-decision`, `mandat-l3-5-point` | 14 sur 14 |
| `mandat-b1-console`, test 1, `--repeat-each 40` (Vitest en parallèle) | 35 sur 40 (5 échecs, ligne 169) |
| copie instrumentée, `--repeat-each 25`, trois processus de calcul | branche : 21 sur 25 ; base + passage P-G : 25 sur 25 |
| `mandat-b1-console` (3 tests) `--repeat-each 20`, sans charge ajoutée | 60 sur 60 (6,6 min) : sans charge, la course est rare ; elle reste possible tant que P-G n'est pas posé |

Préparation : `build/access` manquait au départ ; préparé par `node scripts/prepare-access.mjs` (Jackcess 5.0.3, JDK 21 du conteneur).

## Mutations (une à la fois, restaurées)

| Partie | Mutation | Essai | Résultat |
|---|---|---|---|
| A | `reserves` ignoré (branche retirée) | `sm26-changement-version` (cas A) | rouge |
| B | phrase des réserves retirée | `mandat-coord-v2` | rouge |
| C | badge gardé | unit-web `mandat-v4-suites` | rouge (2) |
| D | porteur = premier élément qui porte le document (`carrierIds[0]`) | unit-web `mandat-j3b-demande-decision` | rouge (2) |
| E | phrase absente (`editionsTables` retiré) | intégration `mandat-v4-suites` (E) | rouge (2) |
| F | `assignee` du cliché non relevé | intégration `mandat-v4-suites` (« champ retiré par un changement de méthode ») | rouge |
| F | historique non relevé | intégration `mandat-v4-suites` (« historique seul ») | rouge |

## Commits

- `62945b2f48099a0c942475718725a1990ec65c41` MANDAT v4-suites : essais (rouges sur la base) — réserves à la migration et à la comparaison, éditeur « à rédiger », porteur cité, export du tableau de bord, anonymisation
- `3059f4ed508df0d0bd5536e583a99235f950d300` MANDAT v4-suites : passages A à F — réserves dites à la migration et à la comparaison, section « à rédiger » dans l'éditeur, porteur de l'écran cité par la demande de décision, éditions dites dans l'export du tableau de bord, nom saisi relevé dans le cliché et l'historique à l'anonymisation
- `ce77f427e0b5843141b44f3e7e0ff86468e97101` MANDAT v4-suites : D sans second refus (échec de lecture gardé par readEvidenceFacts) ; e2e de la tranche (éditeur « à rédiger », Go MEP à deux porteurs)
- `603e7dbfb573425a0537bf907e52243d97a0d0fa` MANDAT v4-suites : note de livraison (avant relecture indépendante)
- `27016a1da8c97e0450e40305af5893581c7ec491` MANDAT v4-suites : reprise après relecture indépendante — « accepted » écrit = absent dans la comparaison, commentaire d'essai, note complétée
- le commit qui porte cette version de la note : tête de la branche, donnée dans le compte rendu.

## Choix de la session, à confirmer

1. **D, rôles absents** : tant que l'appelant ne passe pas les rôles, un document à visas porté par plusieurs éléments n'est attribué à
   aucun (« plusieurs documents le portent ») plutôt qu'à un autre que celui de l'écran. Sans objet après P-D.
2. **B, libellé** : « visa avec réserves : accepté → exclu » est écrit tel que dans la consigne, avec les mots « accepté » / « exclu » ;
   `RESERVES_EXCLUDED_LABEL` n'y figure pas mot pour mot (il est repris par A). Réserves et autre réglage changés ensemble : « preuve
   exigée modifiée », comme avant.
3. **A, phrase** : « un visa « Favorable avec réserves » » est tiré de `RESERVES_EXCLUDED_LABEL` (fin « ne suffit pas » retirée,
   initiale en minuscule) ; si le libellé du noyau change de forme, la phrase de A suit ou garde le libellé entier.
4. **E, place de la phrase** : une table sans titre d'une ligne, colonne « Remarques », juste sous le tableau « Avancement » et avant
   les indicateurs, comme à l'écran.
5. **F, historique** : un élément absent de l'export (sorte inconnue) ne fait relever aucun nom de son historique.

## Passages demandés à la coordination

**P-D — rôles du projet à la demande de décision** (nécessaire à D ; vérifié : diff exact dans un dossier jetable, e2e 4 sur 4).
- `src/renderer/features/projects/PhasesTab.tsx` l. 619 : ajouter `roles={o.roles}` à `<DecisionRequestDialog … />`.
- `src/renderer/features/projects/ClosurePanel.tsx` l. 135 : garder les rôles de la lecture `phases.overview` déjà faite,
  `: await call('phases.overview', { projectId: project.id }).catch(() => null).then((ov) => ({ open: requesting, views: ov?.expected?.documents ?? undefined, roles: ov?.roles })),`
  puis l. 222 : ajouter `roles={expected.data.roles}`.
- Raison : sans les rôles, un visa ne peut pas être rattaché à la personne du rôle ; aucune lecture de plus (même `phases.overview`).
  Après le passage, la branche prudente `several` de `readDecisionDocuments` ne sert plus que si `phases.overview` ne rend pas de rôles.

**P-B — deux essais j2b qui affirmaient l'ancienne phrase** (nécessaire, conséquence voulue de B ; vérifié vert).
- `tests/unit/mandat-j2b-preuve.test.ts` l. 115-117 : titre « comparaison des versions de méthode : « visa avec réserves : accepté →
  exclu » (même niveau, v4-suites B) » et `toContain('visa avec réserves : accepté → exclu')`.
- `tests/integration/mandat-j2b-preuve.test.ts` l. 8 (commentaire), l. 164 (titre) et l. 174 : remplacer « preuve exigée modifiée »
  par « visa avec réserves : accepté → exclu ».

**P-E — essai l3-5 « export identique »** (nécessaire, conséquence voulue de E ; vérifié vert).
- `tests/integration/mandat-l3-5-editions.test.ts` l. 140-141, remplacer par :
  ```ts
  // Export du tableau de bord : les mêmes lignes qu'avant la diffusion, plus la phrase de l'écran sous « Avancement » (v4-suites E).
  const xlsxAfter = await exportXlsx(w, 'apres.xlsx');
  const phrase = editionsExcludedText(1);
  expect(xlsxAfter).toContainEqual([phrase]);
  const sansPhrase = (rows: string[][]) => rows.filter((r) => !(r.length === 1 && (r[0] === phrase || r[0] === 'Remarques')));
  expect(sansPhrase(xlsxAfter)).toEqual(sansPhrase(xlsxBefore));
  ```
  et importer `editionsExcludedText` de `src/core/reports/edition-progress`.

**P-G — écho de l'écran noir** (défaut du produit ; vérifié : 25 sur 25 sous charge).
- `src/main/main.ts` : ne pas renvoyer à la console l'état qu'elle vient d'envoyer.
  - avant `function sendPublicState()` : `let fromConsole = false;` (commentaire : vrai pendant l'enregistrement d'un état envoyé par
    la console) ;
  - dans le `publicRelay.onChange` de la fenêtre publique (l. ~212) : `push(); if (!fromConsole) sendPublicState();` ;
  - dans `handlePublicScreenCall`, branche `else if (publicWindow)` (l. ~270) :
    `fromConsole = true; try { publicRelay.update(state); } finally { fromConsole = false; }`.
- Les bascules faites par le principal (Espace, Échap sur la fenêtre publique : `toggleBlack`) restent dites à la console ; l'ouverture
  et la fermeture gardent leur `sendPublicState()` explicite. Aucun changement dans `SessionConsole.tsx`.
- Puis rejouer `mandat-b1-console` (20 fois) et `meetings-public-screen`.

## Phrases du guide pour la coordination

- **Guide 05** (`docs/guide/05-phases-jalons.md`), fin du paragraphe « Visa avec réserves » (l. 163-168) : « Si vous faites passer le
  projet à une version de la méthode qui change ce réglage, l’aperçu du changement le dit (« Le document « PV de recette » : un visa
  « Favorable avec réserves » ne suffit plus, pour les points à venir ; un point déjà décidé n’est pas rouvert. », ou « suffit de
  nouveau ») et la comparaison des versions dit « visa avec réserves : accepté → exclu ». »
- **Guide 08** (`docs/guide/08-documents-modeles.md`), section « Modifier dans Project OS (document Word généré) », après la première
  phrase : « Une section encore à rédiger s’appelle « Paragraphe N (à rédiger) » ; une valeur reliée aux données du projet
  s’appelle « Paragraphe N (valeur reliée) » et porte le badge « reliée à la donnée ». »
- **Guide 15** (`docs/guide/15-communications.md`), l. 69-71, remplacer « Quand la méthode exige une pièce, une version ou des visas et
  que plusieurs éléments portent le même document, aucun n’est cité : le message renvoie à « Documents à fournir », qui dit lequel fait
  preuve ; » par : « Quand plusieurs éléments portent le même document, le message cite celui que cite « Documents à fournir » :
  celui qui fait preuve, sinon le premier en cours ; » (à poser avec P-D).
- **Guide 04** (`docs/guide/04-projets-vues.md`), l. 1247-1248, après « sous « Avancement » une phrase le dit (« … ») » : « ; le fichier
  exporté du tableau de bord (PDF ou classeur) reprend cette phrase sous le tableau « Avancement », ou, si la lecture des points a
  échoué, la phrase de l’écran pour ce cas ».
- **Guide 02** (`docs/guide/02-espace-sauvegarde.md`), après la phrase sur le répondant d’un sondage (l. 254-255) : « Un nom saisi à la
  main dans un champ « personne », puis remplacé, est aussi remplacé là où il reste écrit : l’historique de l’élément et le nom du
  responsable d’un retard gardé par un point. »

## Questions pour le propriétaire

Aucune nouvelle. Les choix ci-dessus sont prudents et réversibles.

## Limites

- **Q12** : aucun poste Windows ni fichier Office réel joué ; DOCX produits par le générateur d'essai ; PDF du tableau de bord par
  l'imprimante d'essai (intégration) et l'impression d'Electron (e2e Linux).
- D reste partiel tant que P-D n'est pas posé : sur la branche seule, deux porteurs d'un document à visas ne sont pas cités.
- B et E rendent rouges trois essais non attribués tant que P-B et P-E ne sont pas posés.
- G : l'essai reste instable tant que P-G n'est pas posé ; la cause est un défaut du produit (clignotement possible de l'écran public).
- F : un élément absent de l'export ne fait relever aucun nom de son historique ; un nom saisi hors d'un champ « personne » (texte
  libre) reste soumis aux règles d'avant.
- E : la phrase est une remarque d'une ligne ; le portefeuille et la génération des documents comptent encore les éditions (P4 et P5 de
  l3-5, hors de cette tranche).
- C : une section rédigée et enregistrée redevient « (valeur reliée) » avec son badge (le lien de la donnée reste) ; marqueur et
  autre valeur reliée dans un même paragraphe : le badge n'est pas montré.
- D : la demande de décision lit maintenant les fiches de tous les porteurs des documents à preuve, et leurs visas (`docReview.list`),
  comme « Documents à fournir » ; à un niveau sans visa, plusieurs porteurs ne donnent plus « plusieurs documents le portent ».
- Accès limité essayé en espace d'équipe simulé sur un poste (D-291 Q25).
