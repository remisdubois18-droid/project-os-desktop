# IA-REF — Assistant : champ « référence » rempli avec une liste masquée, et trace d'envoi d'une formule

- **Branche** : `claude/ia-ref`
- **UC** : UC-41
- **État** : prévu — moment A du 2026-11-19 (D-258) ; passe à « actif » au lancement de la session
- **Niveau du modèle** : **niveau 3, Fable 5.2** (données personnelles envoyées à une IA, cas d), signalé au propriétaire
- **Mission** : Réponse du propriétaire (2026-11-19, D-257, question 23 de `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md`, mot
  pour mot) : « Non, l'ouvrir ». Aujourd'hui, un champ qui désigne un autre élément (« référence ») n'est pas rempli par
  l'assistant, et l'écran le dit (`FILL_REFERENCE_REFUSAL`, `src/backend/modules/providers/fill.ts:48` et `:135` ;
  `fillableFields`, `src/renderer/features/providers/anonymize-texts.ts:66-68`). Ce chantier l'ouvre, en deux parties :
  1. **Champ « référence » rempli par l'assistant.**
     - La demande joint la **liste des autres éléments du projet** que le champ peut désigner : pour chacun, sa référence
       et son titre, rien d'autre.
     - La liste est **filtrée par le type visé par le champ** (`refType`, toujours présent : `method-validation.ts:218-220`)
       et **bornée** (proposition ci-dessous : 200 éléments).
     - Vers une connexion hors du poste, la liste part **masquée par l'aide d'IA-ANON** (`maskIfOutside`, même table que le
       reste de la demande). **Aucune nouvelle aide de masquage** (CH-12). Les références restent lisibles (zones protégées).
     - La liste est **montrée avant l'accord**, dans l'aperçu, comme le reste du texte qui part.
     - L'IA rend une référence. La réponse est **vérifiée** : la référence doit figurer dans la liste envoyée et désigner
       un élément du bon type. Sinon : refus clair, **rien n'est écrit**.
     - Le champ rempli est marqué « rempli par l'assistant » et **annulable** comme les autres champs.
  2. **Trace d'envoi d'une demande de formule (Studio).** Elle se lit comme les autres envois de l'assistant. C'est la
     suite des demandes **D6** et **D12** d'IA-ANON :
     - D6 (« Accord et trace des deux gestes nouveaux ») : la trace sans contenu est écrite depuis la relance 1 d'IA-ANON
       (`provider_formula_runs`, `src/backend/modules/providers/formula.ts:88-95`, migration `providers.0007_formula_runs`) ;
       la partie « accord » est close par la réponse du propriétaire à la question 21 (« Non, ça suffit ») ;
     - D12 (« Lecture de la trace des demandes de formule ») : « aucun écran ne la montre ; la lire demanderait une méthode
       de plus au contrat (`assistantFill.*`) ». **C'est ce que ce chantier construit** : une lecture sans contenu, montrée
       dans l'aide « Formule proposée par l'assistant » du Studio, sur le modèle du tableau « Envois » de l'onglet
       Assistants (`AssistantsTab.tsx:379-414`).

  **Réponses déjà données, à respecter** (mot pour mot, 2026-11-19, D-257) :
  - question 21, case d'accord propre au remplissage et à la formule : « Non, ça suffit » — le remplissage d'un champ
    « référence » passe sous l'accord **« Projet »** de la connexion, la formule sous l'accord **« Administration »**,
    sans case de plus ;
  - question 22, montant connu écrit sans devise : « Oui, masquer » — un nombre égal à un montant d'une ligne budgétaire
    est masqué, aussi dans les titres de la liste ;
  - question 25, nom de famille seul : « Oui, ça me va » — le nom de famille seul est le **dernier mot** du nom, sauf
    écriture en capitales (« MARTIN Jean ») ou avec une virgule (« Martin, Jean »).

## Résultats attendus

Chaque résultat est prouvé par l'essai nommé. Moyen d'essai « en ligne » : celui d'IA-ANON (connexion sous un nom
`*.localhost` et `fetch` remplacé dans l'essai d'intégration ; adresse réseau de la machine en e2e). Le produit ne lit
aucune variable d'essai.

1. **Le champ « référence » est proposé.** Dans la fiche d'un élément, la liste « Remplir un champ avec l'assistant »
   propose un champ « référence » non calculé. Essai : `tests/unit-web/ia-ref-champs.test.ts` (`fillableFields` garde le
   champ « référence » ; un champ calculé reste exclu).
2. **Liste filtrée et bornée.** L'aperçu d'un champ « référence » contient, sous un titre fixe, les éléments **du type
   `refType`**, **du même projet**, **lisibles par le compte** (lecture `items.list` par le dispatcher), **sans l'élément
   lui-même**, **sans élément supprimé**, au plus **200**, les plus récemment modifiés d'abord. L'aperçu dit combien
   d'éléments du type ne partent pas. Aucun élément du type : refus clair avant tout envoi. Essai :
   `tests/integration/ia-ref-liste.test.ts` (élément d'un autre type, d'un autre projet, supprimé, l'élément lui-même :
   absents ; 201 éléments : 200 partent et l'aperçu le dit ; aucun élément : `VALIDATION`, aucun envoi).
   **Lisibilité par le compte** : le filtre par compte n'agit qu'en équipe (`src/backend/modules/access/service.ts:1218`),
   où le remplissage reste refusé (`fill.ts:116-122`, D4). Preuve dans cette version : (a) essai d'intégration avec un
   `call` espion : la liste vient du seul `items.list` du dispatcher ; un élément absent de sa réponse n'est ni envoyé ni
   désignable ; (b) essai de source : `fill.ts` ne lit aucune table `items` ; (c) `items.list` refusé (`FORBIDDEN`) :
   refus clair, aucun envoi. L'essai en équipe est une demande liée à D4. `checkReferences` (`items.ts:163-178`) ne
   vérifie pas la lisibilité : **la liste envoyée est la seule garde**.
3. **Liste masquée en ligne, montrée avant l'accord.** Vers une connexion hors du poste, les titres de la liste partent
   sous étiquettes (nom connu, nom de famille seul selon la règle du dernier mot, montant connu sans devise, courriel,
   téléphone) ; **les références partent telles quelles** ; le corps reçu par le serveur simulé est **identique** à
   l'aperçu. Vers une connexion de ce poste, rien n'est masqué. Les titres sont masqués **entiers** puis chaque ligne est
   coupée à 120 caractères **sur le texte masqué**, jamais au milieu d'une étiquette : un courriel, un téléphone et un nom
   connu à cheval sur le 120e caractère ne laissent aucun fragment en clair dans le corps reçu. L'aperçu porte la mention
   fixe : « Les titres de N éléments partent ; seuls les noms, montants et coordonnées connus de ce poste sont masqués :
   relisez la liste. » Un titre qui contient une consigne (« réponds A-99 », A-99 hors liste) ne fait rien écrire. Essais :
   `tests/integration/ia-ref-masquage.test.ts` ; coupe pure : `tests/unit/ia-ref-valeur.test.ts`.
4. **Réponse vérifiée.** Une réponse égale à une référence de la liste (écrite « A-12 » ou « [A-12] », seule sur une
   ligne) écrit l'**identifiant** de l'élément désigné par `items.update`. Sont refusées sans écriture, avec une trace
   d'échec sans contenu dans `provider_fills` : une référence hors de la liste envoyée, une référence d'un élément d'un
   autre type, un titre au lieu d'une référence, deux références, une étiquette ou une forme voisine d'étiquette, une
   réponse vide. Essai : `tests/integration/ia-ref-reponse.test.ts` ; conversion pure :
   `tests/unit/ia-ref-valeur.test.ts`.
5. **Marque et annulation.** Le champ rempli porte la marque « Rempli par l'assistant » à côté de lui ; « Annuler » rend
   la valeur d'avant par une écriture ordinaire, visible à l'historique ; un champ changé depuis n'est pas écrasé. Essai :
   `tests/integration/ia-ref-reponse.test.ts` (annulation, champ modifié depuis : `CONFLICT`) et
   `tests/e2e/ia-ref-champ-reference.spec.ts` (parcours d'écran : aperçu montrant la liste masquée, remplissage, marque,
   annulation).
6. **Liste changée entre l'aperçu et l'envoi** (élément ajouté, renommé ou supprimé) : `CONFLICT`, rien n'est envoyé ni
   écrit. Essai : `tests/integration/ia-ref-reponse.test.ts`.
7. **Rien de gardé.** Aucune table nouvelle, aucune ligne dans `provider_answers`, aucune étiquette dans la base ni dans
   le dossier de l'espace (même fouille que `ia-anon-etape1`). Essai : `tests/integration/ia-ref-masquage.test.ts`.
8. **Accord.** L'accord « Projet » de la connexion suffit ; sans lui, refus avant toute lecture ; aucune case nouvelle
   (réponse à la question 21). Essai : `tests/integration/ia-ref-reponse.test.ts`.
9. **Trace des demandes de formule lisible.** Une méthode de lecture nouvelle, `assistantFill.formulaRuns`, rend les
   traces des demandes de formule **faites depuis ce poste** (`provider_formula_runs`), sans contenu (date, compte, connexion, modèle, destination, taille envoyée, issue :
   formule proposée, réponse illisible, échec et son genre), de la plus récente à la plus ancienne, bornée. Le Studio les
   montre sous l'aide « Formule proposée par l'assistant », dans un tableau « Envois » aux mêmes colonnes que celui de
   l'onglet Assistants ; le tableau dit « envois faits depuis ce poste ». Un compte sans le droit ne fait **aucun appel** (`callIfAllowed`) : rien n'est inscrit
   au Journal. Essais : `tests/integration/ia-ref-trace-formule.test.ts` (réussite, réponse illisible, échec : une ligne
   chacune, aucun texte de la demande ni de la réponse ; refus pour un compte sans droit d'administration du groupe de
   l'IA) ;
   `tests/unit-web/ia-ref-trace-formule.test.ts` (tableau, aucun appel sans droit) ; `tests/e2e/ia-ref-trace-formule.spec.ts`
   (une demande de formule apparaît dans « Envois » après l'envoi).
10. **Guide** : le paragraphe « Remplir un champ avec l'assistant » ne dit plus que la référence est exclue ; il décrit la
    liste envoyée, sa borne, son masquage (avec la même phrase que la mention de l'aperçu, résultat 3) et le contrôle de la
   réponse ; le paragraphe « Formule proposée par
    l'assistant » dit où lire les envois. Essai : relecture, plus les essais du guide existants verts.

Chaque partie : essais rouges d'abord (sortie gardée), puis verts ; au moins trois mutations tuées par partie.

## Fichiers attribués (seuls modifiables)

Repris d'IA-ANON (clos, intégré le 2026-11-19, D-257), même schéma que CH-124 (voir « Demandes au coordinateur » à
écrire, précisions ci-dessous) :

- `src/backend/modules/providers/fill.ts`
- `src/backend/modules/providers/fill-value.ts`
- `src/backend/modules/providers/formula.ts`
- `src/backend/modules/providers/contexts/fill.ts`
- `src/backend/modules/providers/contexts/formula*.ts` (aucun n'existe aujourd'hui ; seulement si besoin)
- `src/core/providers/anonymize*.ts` (**lecture d'abord** : aucune aide de masquage nouvelle ; une correction seulement si un
  essai rouge prouve un défaut de l'aide existante pour la liste, dite au journal)
- `src/core/contracts/api/assistantFill.ts`
- `src/renderer/features/providers/AssistantFillPanel.tsx`
- `src/renderer/features/providers/FormulaByAssistant.tsx`
- `src/renderer/features/providers/anonymize-texts.ts`

Nouveaux :

- `tests/unit/ia-ref-*.test.ts`
- `tests/integration/ia-ref-*.test.ts`
- `tests/unit-web/ia-ref-*.test.ts`
- `tests/e2e/ia-ref-*.spec.ts`
- `docs/chantiers/IA-REF-CHAMP-REFERENCE.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/core/access/catalog.ts` : une entrée `assistantFill.formulaRuns`, dans un bloc commenté « Chantier IA-REF » placé
  **juste après** la fin du bloc IA-ANON (l. 619), groupe existant « Utilisation de l'IA » (`providers`) ; **aucun groupe
  nouveau**. Décision de la coordination : `a('Lister les demandes de formule (sans contenu)', 'providers')`, comme
  l'envoi (`assistantFill.formula`, l. 618). Emplacement confirmé : pas de collision avec GANTT-LIENS (l. 268) ni
  SONDAGES (l. 829). Aucune ligne existante modifiée.

## Passages bornés

- `src/backend/modules/providers/index.ts` (zone AP, actif, sans session) : **une ligne** de gestionnaire
  `'assistantFill.formulaRuns'`, ajoutée dans le bloc `assistantFill.*` (l. 109-114), qui appelle le service des formules.
  Rien d'autre : `stationTables` (l. 64) et `uncapturedMethods` (`'assistantFill.*'`, l. 65) couvrent déjà la table et la
  méthode.
- `tests/integration/ia-anon-etape3.test.ts` (IA-ANON, clos ; passage accordé par la coordination) : dans l'essai « champ
  calculé : toujours refusé avant tout envoi ; champ « référence » : refusé, avec la raison » (l. 311-321), **retirer la
  seule partie « référence »** (l. 317-320) et le mot du titre qui la nomme ; la partie « calculé » et `chats()` vides
  restent. Le cas « référence » est désormais prouvé par `ia-ref-*`.
- `tests/unit-web/ia-anon-remplissage.test.ts` (IA-ANON, clos ; passage accordé par la coordination) : l'essai « tous les
  champs non calculés… ; ni champ calculé, ni référence » (l. 16-27) : la liste attendue reçoit `'lien'` et le titre dit
  « ni champ calculé ». Rien d'autre.
- `tests/unit/ia-anon-relance1-valeurs.test.ts` (IA-ANON, clos ; passage accordé) : l. 59-61, l'essai « référence : jamais
  convertie » est retiré (prouvé par `ia-ref-valeur`) ; l. 74-75, l'attendu devient tous les `FIELD_TYPES` et le titre
  perd « sauf la référence » ; l. 98-108, l'attendu reçoit `'f'` et le titre dit « ni champ calculé ». Rien d'autre.
- `docs/guide/12-connecteurs-assistants.md` (paragraphes d'IA-ANON, clos ; guide partagé) : réécrire **seulement** les
  deux paragraphes « Remplir un champ avec l'assistant » (l. 653-679) et « Formule proposée par l'assistant »
  (l. 681-694). Aucune autre section (Jira et Trello, Outlook, conservation, limites des autres chantiers).

## Règles de la session (communes aux chantiers de D-258)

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

## Précisions du moment A pour IA-REF

**À lire d'abord.** `docs/chantiers/IA-ANON-DONNEES-ANONYMES.md` en entier : mission, décisions de l'orchestrateur des
relances 2 et 3, demandes D1 à D14 (surtout **D4** équipe, **D6** accord et trace, **D11** marque à côté du champ,
**D12** lecture de la trace), limites et questions. Puis la section « Ajoutés par l'intégration de D-256 (2026-11-19,
D-257) » de `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` (questions 21 à 27). Avant le premier changement :
`node scripts/controle/check-overlaps.mjs --statique --chantier IA-REF` (au moment A, l'essai statique général rend
« aucun chevauchement trouvé » ; aucune branche non intégrée ne touche `formulaRuns`, `provider_formula_runs` ni
`FILL_REFERENCE_REFUSAL`).

**Reprise des fichiers d'IA-ANON (schéma de CH-124).** IA-ANON est clos ; ses fichiers sont dans la zone `providers`
d'AP (actif, sans session). Comme pour CH-124 (« résolu » le 2026-11-19), la coordination inscrit au registre une entrée
CH nouvelle : IA-REF possède les fichiers listés plus haut pendant sa session ; ses changements dans les fichiers
existants d'AP sont les passages bornés ci-dessus ; aucune session AP ne travaille en même temps ; l'entrée passe à
« résolu » à l'intégration d'IA-REF. **Garde les correctifs de D-257** : les lectures facultatives des écrans passent
par `callIfAllowed` (`AssistantFillPanel.tsx:161-178`, `readMarks` et `readConfigs`, commits `3db82a4f` et `799a032d` ;
`FormulaByAssistant.tsx:91`). Toute lecture nouvelle d'un écran (dont `assistantFill.formulaRuns`) suit la même règle :
`callIfAllowed` ou `permissionFor` de `src/renderer/components/permissions.ts`, jamais un appel « pour voir » qui
inscrirait un refus au Journal en équipe (défaut trouvé à D-257).

**Partie 1 — champ « référence » : points d'appui exacts.**
- Refus à ouvrir : `fill.ts:48` (`FILL_REFERENCE_REFUSAL`) et `:134-135` ; `contexts/fill.ts:26-27` (`FILLABLE_TYPES`
  sans `'reference'`) et `:30-40` (`FILL_TYPE_HINTS`) ; `fill-value.ts:108-109` (`default` : refus) ;
  `anonymize-texts.ts:62-68` (`fillableFields`) ; commentaires d'en-tête de `fill.ts:16-19`, `assistantFill.ts:14-17` et
  `anonymize-texts.ts:49` (`FILL_INTRO`) à mettre à jour.
- **Lecture de la liste** : par le dispatcher, `this.call('items.list', { projectId: item.projectId, typeKeys: [field.refType] })`
  (contrat `src/core/contracts/api/core.ts:466-471`) — lectures filtrées par le compte appelant, supprimés exclus par
  défaut. Jamais une table d'un autre module. Retire l'élément lui-même. Tri : `updatedAt` décroissant, puis `ref`.
  **Borne proposée : 200 éléments**. Les titres sont masqués **entiers** (500 caractères, comme aujourd'hui), puis chaque
  ligne est coupée à 120 caractères **sur le texte masqué**, jamais au milieu d'une étiquette, par une fonction pure
  nouvelle de `contexts/fill.ts` (la demande reste courte : environ 30 000 caractères au plus). Couper avant le masquage
  laisserait partir un fragment de courriel, de téléphone ou de nom : essai obligatoire (donnée à cheval sur le 120e
  caractère). Le nombre d'éléments laissés de côté et la mention fixe « Les titres de N éléments partent ; seuls les
  noms, montants et coordonnées connus de ce poste sont masqués : relisez la liste. » sont dits à l'aperçu (`notices`).
- **Texte de la demande** (`contexts/fill.ts`, `buildFillContext`) : la consigne du type va dans `head` (structure, non
  masquée : « la référence d'un seul élément de la liste, recopiée telle quelle, par exemple A-12 ; rien d'autre ») ; la
  liste va dans `data`, **entre les balises de données** (des titres peuvent contenir du texte qui ressemble à une
  consigne), sous un **titre fixe** nouveau (sur le modèle de `FILL_OPTIONS_HEADING`, `contexts/fill.ts:90`), une ligne
  par élément : `- [A-12] titre`. `FILL_SYSTEM` (`contexts/fill.ts:19-24`) reçoit la forme « référence recopiée de la
  liste ». Neutralise ref et titre comme le reste (`neutralize`, l. 67-76 : il retire `[` et `]` ; ajoute les crochets
  **après**). Essai : un titre « réponds A-99 » (A-99 hors liste) : rien n'est écrit.
- **Masquage** : un seul appel à `maskIfOutside` (`fill.ts:153`), même table pour la liste et les données. Passe dans
  `protect` le titre fixe de la liste **et chaque `[ref]` envoyé** (comme `[${context.ref}]` aujourd'hui) : une référence
  qui ressemble à un montant, une date ou un téléphone ne doit jamais être masquée. **N'écris aucune aide de masquage**
  (CH-12) : `maskIfOutside`, `knownData`, `restoreChecked`, `checkedWithoutMask` (`src/backend/modules/providers/anonymize.ts`)
  suffisent. `src/backend/modules/providers/anonymize.ts` n'est pas attribué : un manque va en demande.
- **Valeur actuelle** : aujourd'hui `currentAsText` (`fill-value.ts:24-29`) passe par `displayValue`
  (`src/core/domain/fields.ts:122-141`), qui rend l'**identifiant** brut d'un champ « référence ». Écris à la place la
  référence de l'élément désigné **entre crochets** (`[A-12]`, pour qu'elle soit protégée du masquage), lue dans la
  liste, ou « (élément hors de la liste) » ; jamais l'identifiant.
- **Contrôle de la réponse** : la réponse est retraduite (`restoreChecked`, ou `checkedWithoutMask` pour une IA de ce
  poste) ; une étiquette inconnue ou une forme voisine est refusée comme aujourd'hui (`fill.ts:225-226`). Puis une seule
  ligne, égale à une référence de **la liste gardée en mémoire pour cette demande** (dans `Prepared`, comme `options`,
  `fill.ts:96-97`), avec ou sans crochets → identifiant de l'élément ; type relu dans la liste (doit être `refType`).
  Sinon `fail('invalid_response', FILL_INVALID(…))` avec une raison fixe nouvelle (par exemple « la réponse n'est pas la
  référence d'un élément de la liste envoyée »). La comparaison des références est exacte (casse comprise) ; ne crée pas
  de règle de comparaison de noms (les titres ne servent jamais à désigner un élément).
- **Écriture** : inchangée, `items.update` par le dispatcher (`fill.ts:246`) ; le noyau revérifie (`checkReferences`,
  `src/backend/modules/core/items.ts:163-178` : élément existant, même projet, non supprimé, bon type). Garde les deux
  contrôles. `checkReferences` ne vérifie **pas** la lisibilité par le compte : la liste envoyée est la seule garde.
- **Empreinte** : la liste est dans le corps, donc dans l'empreinte (`fill.ts:157`) : un changement de la liste entre
  l'aperçu et l'envoi donne `CONFLICT` sans code de plus. Prouve-le par un essai.
- **Annulation** : inchangée (`fill.ts:324-337`). Piège : si l'élément désigné **avant** a été supprimé depuis, le
  `items.update` de l'annulation est refusé par le noyau (« référence un élément introuvable ») ; vérifie que l'écran dit
  un refus clair et que rien n'est écrit (essai).
- **Classes de données d'AP-T15** : la référence et le titre d'un élément font partie du minimum toujours envoyé
  (`DataSettingsPanel.tsx:23`). Vérifie par la lecture de `contexts/classes.ts` qu'aucune classe ne retire les titres ;
  sinon applique la même règle à la liste et dis-le au journal.
- **Marque à côté du champ** : déjà montée pour chaque champ (`ItemEditor.tsx:403`, `FieldFillMark`,
  `AssistantFillPanel.tsx:76-100`) ; un champ « référence » la reçoit sans passage. Prouve-le par l'e2e.
- **Espace d'équipe** : le remplissage reste refusé (D4 d'IA-ANON, `fill.ts:116-119`). Ne l'ouvre pas.

**Partie 2 — trace d'envoi de la formule : points d'appui exacts.** Décision de la coordination (suite de D12
d'IA-ANON), non une réponse du propriétaire.
- Table existante, **aucune migration** : `provider_formula_runs` (migration `providers.0007_formula_runs`, déjà figée par
  `tests/unit/migrations-frozen.test.ts:264` et `tests/integration/providers-migration-0003.test.ts:90`). Écriture :
  `formula.ts:88-111` (issues `proposed`, `unreadable`, `failed`).
- Contrat : ajoute `assistantFill.formulaRuns` à `assistantFillParams` (`assistantFill.ts:47-57`) — paramètres proposés
  `{ configId? }` facultatifs, strict — et un type `FormulaRun` (id, configId, configLabel, model, destination, at, byName,
  sentChars, outcome, errorKind) dans `AssistantFillResults` (l. 112-119). `src/core/contracts/api/index.ts` inscrit déjà
  `assistantFillParams` : **rien à y changer**. Aucun champ de contenu (ni texte, ni empreinte du corps).
- Droit (décision de la coordination) : `a('Lister les demandes de formule (sans contenu)', 'providers')`, comme
  l'envoi ; ce n'est pas une lecture du groupe ouverte à toute l'espace.
- Service : une méthode `runs` dans `FormulaService` (`formula.ts`), bornée (200, comme `RUNS_MAX` d'`ask-service.ts:61`),
  la plus récente d'abord. Pas de lecture d'une autre table.
- Écran : dans `FormulaByAssistant.tsx`, une section « Envois » sous l'aide, colonnes reprises d'`AssistantsTab.tsx:385-412`
  (Date · par, Connexion (modèle), Destination, Envoyé, Résultat), sous un intitulé qui dit « envois faits depuis ce
  poste », relue après chaque envoi. Lecture par `callIfAllowed`.
  Réutilise les classes de style existantes (`table providers-table`, `providers-error`) ; aucune feuille de style touchée.
- **Pourquoi pas `providers.askRuns`** : `AskRun.task` est une `AskTaskKey` du contrat `providers.ts` (AP, non attribué) ;
  y mêler la formule changerait ce contrat. Ne l'élargis pas ; un tel besoin va en demande.
- Les échecs de remplissage restent tracés dans `provider_fills` seulement (limite d'IA-ANON) : **hors de cette mission**.

**Aides communes à ne pas réécrire (CH-12).** `maskIfOutside`, `knownData`, `personResolver`, `normalizeLabel`,
`sameName` ; `RunLedger` (`chatRequest`, `send`, `unchanged`) ; `checkConsent`, `checkPreviewConsent` ; `items.update`,
`history.list` ; `normalizeFieldValue` ; `localFirst` ; `callIfAllowed`, `permissionFor` ; `useQuery`. Ne réutilise pas
`src/backend/modules/backup/anonymize.ts` (zone SAV).

**Contrat — ligne à proposer pour le journal des contrats** (`docs/CONTRACTS.md` § 8, à écrire en demande) : « 2026-11-19 |
`src/core/contracts/api/assistantFill.ts` (ajout : `assistantFill.formulaRuns { configId? }` → `FormulaRun[]` ; le
remplissage accepte un champ « référence ») ; gestionnaire : module `providers` (chantier IA-REF ; UC-41 ; D-258) |
Champ « référence » : la liste des éléments du type visé (référence et titre, au plus 200) part avec la demande, masquée
hors du poste ; la réponse doit être une référence de cette liste. Traces des demandes de formule lisibles, sans
contenu. | Additif ».

**Inventaires et essais qui figent une liste** (deviendront rouges ; à mettre en demande avec la ligne exacte,
l'orchestrateur les adapte) :
- `tests/unit/presets-sans-assistant.test.ts:12` (`ASSISTANT_READS`) : **aucune ligne** (la méthode est de nature
  `admin`, pas une lecture).
- `tests/unit/providers-ask-contract.test.ts` (un gestionnaire par méthode du contrat) : doit rester vert si le gestionnaire
  est ajouté (passage borné de `providers/index.ts`) ; sinon, demande.
- `src/backend/modules/sync/recovery-fields.ts` (zone SD) : la méthode étant `admin`, elle doit y être classée — en
  **demande** : une ligne `'assistantFill.formulaRuns': station('n’écrit rien : lecture des traces des demandes de formule
  de ce poste (`provider_formula_runs`), sans contenu'),` juste après l. 306. Sans elle,
  `tests/integration/recovery-fields-inventory.test.ts` est rouge ; vérifie aussi
  `tests/integration/f3b-garde-inventaire.test.ts` (méthode du poste qui n'écrit rien) et mets la ligne exacte en demande
  s'il est rouge.
- `tests/unit/migrations-frozen.test.ts`, `tests/integration/connectors-portees.test.ts:66` : inchangés (aucune table,
  aucune migration, `assistantFill.*` déjà non capté). Une migration nouvelle serait un écart à justifier.
- Catalogue des droits `src/core/access/catalog.ts` : bloc « Chantier IA-REF » après l. 619, entrée `a(…)` ; **aucun
  groupe nouveau** dans `ACCESS_GROUPS`.
- Export anonymisé `src/backend/modules/backup/anonymize.ts` : **aucune table nouvelle**, rien à y ajouter. Une table
  nouvelle qui garderait un nom ou un texte libre serait une demande à SAV.
- Essais d'IA-ANON qui figent le refus de la référence : `tests/integration/ia-anon-etape3.test.ts:311-321`,
  `tests/unit-web/ia-anon-remplissage.test.ts:16-27` et `tests/unit/ia-anon-relance1-valeurs.test.ts` (l. 59-61, 74-75,
  98-108) — passages bornés ci-dessus. Tout autre essai d'IA-ANON devenu rouge :
  demande, avec la ligne.

**Pièges.**
- Les serveurs simulés sur `127.0.0.1` comptent comme « ce poste » : sans le moyen d'essai d'IA-ANON (`*.localhost`,
  `fetch` remplacé), le masquage n'est pas éprouvé.
- Une référence peut contenir des chiffres (« A-1200 », avec 1200 montant connu d'une ligne budgétaire) : sans
  `protect`, son nombre serait masqué comme un montant et la réponse ne serait plus comparable. Essai obligatoire.
- La réponse d'une IA de ce poste n'est pas masquée, mais le refus d'une étiquette inconnue s'applique (question 24, encore
  ouverte : garde le refus en vigueur).
- La liste lue avec les droits du compte : un élément que le compte ne lit pas ne part pas et ne peut pas être désigné.
  Ce filtre n'agit qu'en équipe (`access/service.ts:1218`), où le remplissage est refusé (D4) : ne promets pas un essai
  « compte limité » en espace individuel ; prouve-le par l'espion de `call`, l'essai de source et le refus `FORBIDDEN`
  (résultat 2). `checkReferences` ne vérifie pas la lisibilité : la liste envoyée est la seule garde.
- Couper un titre avant le masquage laisserait partir un fragment de donnée : masque d'abord, coupe ensuite.

**Voisins de cette vague.**
- **SAV-ANON-COURRIELS** (zone SAV, `backup/anonymize.ts`) : aucun fichier commun ; IA-REF n'ajoute aucune table.
- **GANTT-LIENS** (contrat des liens) : les liens typés (`links.*`) ne sont pas les champs « référence ». Aucun fichier
  commun attendu ; si le contrat des liens touche `items.list` ou les champs « référence », arrête et demande.
- **EDITEUR** (Lexical dans la description des cartes) : `ItemEditor.tsx` (`DescriptionField`, l. 383-391) et le format du
  texte long de la description peuvent changer. IA-REF ne touche ni `ItemEditor.tsx` ni le remplissage d'un texte long ;
  si le format stocké de la description change, le remplissage d'un texte long par l'assistant est à revoir (à signaler,
  pas à corriger ici).
- **SONDAGES**, **SCHEMAS** : aucun fichier commun.

## Demandes au coordinateur

(aucune pour l'instant)

## Questions au propriétaire

1. **Borne de la liste envoyée pour un champ « référence »** : au plus 200 éléments du type visé, les plus récemment
   modifiés d'abord ; au-delà, les autres ne partent pas et l'aperçu le dit (« N éléments de ce type ne sont pas
   envoyés »). Vous convient-il, ou préférez-vous une autre borne ? **En attendant (choix prudent)** : 200, les plus
   récemment modifiés, dit à l'aperçu.
2. **Nom inconnu du poste dans un titre de la liste** (question posée par la coordination) : un nom inconnu du poste
   dans un titre n'est pas masqué : accepté avec la mention ? **Proposition appliquée** : oui, avec la mention fixe de
   l'aperçu et du guide (« Les titres de N éléments partent ; seuls les noms, montants et coordonnées connus de ce poste
   sont masqués : relisez la liste. »).

## Journal

- 2026-11-19 — fiche écrite au moment A (D-258).
