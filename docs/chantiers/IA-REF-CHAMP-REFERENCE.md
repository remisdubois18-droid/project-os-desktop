# IA-REF — Assistant : champ « référence » rempli avec une liste masquée, et trace d'envoi d'une formule

- **Branche** : `claude/ia-ref`
- **UC** : UC-41
- **État** : actif — session lancée le 2026-11-19 (moment A, D-258) ; les deux parties (champ « référence » rempli avec une liste masquée, trace d'envoi d'une formule) intégrées par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relues ; aucune étape suivante n'est inscrite à la fiche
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
6. **Liste changée entre l'aperçu et l'envoi** (élément ajouté, renommé, modifié ou supprimé) : `CONFLICT`, rien n'est
   envoyé ni écrit. La liste part dans l'ordre des dates de modification (`updatedAt`) : modifier un de ses éléments, même
   sans toucher à son titre, change cet ordre, donc le corps et l'empreinte (précision de la relance 1). Essai :
   `tests/integration/ia-ref-reponse.test.ts`.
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

**D1 — Inventaire des champs saisis (zone SD, non attribuée) : une ligne.** `assistantFill.formulaRuns` est de nature
`admin` : elle doit être classée dans `src/backend/modules/sync/recovery-fields.ts`, juste après la ligne
`'assistantFill.formula'` (l. 305) :

```ts
  'assistantFill.formulaRuns': station('n’écrit rien : lecture des traces des demandes de formule de ce poste (`provider_formula_runs`), sans contenu'),
```

Sans elle, **deux essais sont rouges sur cette branche** (résultat vérifié) :
`tests/integration/recovery-fields-inventory.test.ts` (« non classée : assistantFill.formulaRuns (module assistantFill,
sans réplication) ») et `tests/integration/f3b-garde-inventaire.test.ts` (« méthode d’écriture non classée »). Avec la
ligne, posée à l’essai puis retirée (le fichier n’est pas modifié sur la branche), les deux sont verts : 2 fichiers,
36 essais réussis. Aucun autre changement n’est nécessaire dans `f3b-garde-inventaire.test.ts`.

**D2 — Journal des contrats (`docs/CONTRACTS.md` § 8) : une ligne.** « 2026-11-19 |
`src/core/contracts/api/assistantFill.ts` (ajout : `assistantFill.formulaRuns { configId? }` → `FormulaRun[]` ; le
remplissage accepte un champ « référence ») ; gestionnaire : module `providers` (chantier IA-REF ; UC-41 ; D-258) |
Champ « référence » : la liste des éléments du type visé (référence et titre, au plus 200) part avec la demande, masquée
hors du poste ; la réponse doit être une référence de cette liste. Traces des demandes de formule lisibles, sans
contenu. | Additif ». Précision : `preview` et `fill` gardent leurs paramètres ; `FormulaRun` porte `id`, `configId`,
`configLabel`, `model`, `destination`, `at`, `byName`, `sentChars`, `outcome` (`proposed`, `unreadable`, `failed`),
`errorKind` — aucun champ de contenu, pas d’empreinte du corps.

**D3 — Registre (CH-127) et fichiers partagés.** L’entrée CH-127 existe déjà (le contrôle statique la cite) : à passer
à « résolu » à l’intégration. Ajouts annoncés dans des fichiers que je ne possède pas :
- `src/core/access/catalog.ts` : bloc « Chantier IA-REF » de quatre lignes (deux commentaires, l’entrée, la fin de bloc)
  juste après « Fin du bloc IA-ANON » ; entrée `'assistantFill.formulaRuns': a('Lister les demandes de formule (sans
  contenu)', 'providers')`. Aucune ligne existante modifiée, aucun groupe nouveau.
- `src/backend/modules/providers/index.ts` (passage borné) : une ligne,
  `'assistantFill.formulaRuns': (p) => formulas().runs(p ?? {}),`, après `'assistantFill.formula'`.
- Passages bornés des essais d’IA-ANON, faits tels que la fiche les décrit : `tests/integration/ia-anon-etape3.test.ts`
  (partie « référence » et mot du titre retirés), `tests/unit-web/ia-anon-remplissage.test.ts` (`'lien'` attendu, titre),
  `tests/unit/ia-anon-relance1-valeurs.test.ts` (essai « référence : jamais convertie » retiré ; tous les `FIELD_TYPES` ;
  `'f'` attendu ; titres).
- `docs/guide/12-connecteurs-assistants.md` : les deux paragraphes réécrits (un alinéa ajouté pour le champ qui désigne un
  autre élément, à l’intérieur du paragraphe « Remplir un champ avec l’assistant »).

**D4 — Essai en équipe (lié à D4 d’IA-ANON).** Le filtre par compte d’`items.list` n’agit qu’en équipe, où le
remplissage reste refusé. La garde « un élément que le compte ne lit pas n’est ni envoyé ni désignable » est prouvée
ici par l’espion de `call`, l’essai de source et le refus `FORBIDDEN` simulé ; l’essai avec un vrai compte limité est à
faire le jour où le remplissage sera ouvert en équipe.

**D5 — Constat sur le piège « A-1200 » de la fiche (pour information).** Sondé sur l’aide de masquage existante : un
nombre collé à un trait d’union (« A-1200 », « H-2 ») n’est **pas** lu comme un montant connu ; une référence
ordinaire (préfixe, trait d’union, numéro) n’est donc pas masquée même sans zone protégée. La protection de chaque
« [référence] » est gardée (défense en profondeur) et prouvée avec des références posées par l’essai, qui, elles,
seraient masquées sans elle : « H-0612345678 » (forme de téléphone) et « H 918273 » (montant connu après une espace).
Aucune correction de l’aide de masquage n’a été faite ni n’est demandée.

**D6 — Suite possible, hors de cette mission.** (a) Les échecs de remplissage ne se lisent toujours nulle part à
l’écran (`provider_fills`, issue `failed`) : limite d’IA-ANON inchangée. (b) Voisin EDITEUR : rien n’a été touché dans
`ItemEditor.tsx` ni dans le remplissage d’un texte long ; si le format stocké de la description change, ce remplissage
est à revoir.

## Questions au propriétaire

1. **Borne de la liste envoyée pour un champ « référence »** : au plus 200 éléments du type visé, les plus récemment
   modifiés d'abord ; au-delà, les autres ne partent pas et l'aperçu le dit (« N éléments de ce type ne sont pas
   envoyés »). Vous convient-il, ou préférez-vous une autre borne ? **En attendant (choix prudent)** : 200, les plus
   récemment modifiés, dit à l'aperçu.
2. **Nom inconnu du poste dans un titre de la liste** (question posée par la coordination) : un nom inconnu du poste
   dans un titre n'est pas masqué : accepté avec la mention ? **Proposition appliquée** : oui, avec la mention fixe de
   l'aperçu et du guide (« Les titres de N éléments partent ; seuls les noms, montants et coordonnées connus de ce poste
   sont masqués : relisez la liste. »).
3. **Annulation quand l’élément désigné avant a été supprimé depuis** : aujourd’hui « Annuler » est alors refusé par le
   noyau (« référence un élément introuvable »), rien n’est écrit, la marque reste et le guide le dit. Préférez-vous
   qu’« Annuler » vide le champ dans ce cas ? **En attendant (choix prudent)** : refus, rien n’est écrit ; la personne
   choisit la valeur à la main.

## Journal

- 2026-11-19 — fiche écrite au moment A (D-258).
- 2026-11-19 — **session IA-REF : les deux parties livrées sur `claude/ia-ref` (commit `805ec99` et le commit de ce
  journal), à intégrer et à vérifier par l’orchestrateur sur le produit assemblé.**

  **UC couvert** : UC-41 (assistants IA facultatifs) — champ « référence » rempli par l’assistant ; lecture des traces
  des demandes de formule.

  **Contrôle des chevauchements** : `node scripts/controle/check-overlaps.mjs --statique --chantier IA-REF`, avant le
  premier changement et à la fin : « aucun chevauchement trouvé » (0 bloquant, 0 à examiner, 10 informations CH-127).

  **Résultat vérifié — partie 1, champ « référence »** (résultats attendus 1 à 8) :
  - le champ est proposé à l’écran (`fillableFields`) et accepté par le serveur (`FILLABLE_TYPES`, consigne du type,
    `FILL_SYSTEM`) ; un champ calculé reste exclu ;
  - la liste vient du seul `this.call('items.list', { projectId, typeKeys: [refType] })` ; elle est filtrée (type visé,
    même projet, non supprimé, sans l’élément lui-même), triée (`updatedAt` décroissant, puis référence), bornée à 200 ;
    l’aperçu dit le nombre d’éléments envoyés et, s’il y en a, le nombre laissé de côté ; aucun élément : `VALIDATION`
    avant tout envoi ; `items.list` refusé : `FORBIDDEN` avec un texte clair, aucun envoi ;
  - la liste est écrite entre les balises de données, sous un titre fixe, une ligne « - [réf] titre » ; un seul appel à
    `maskIfOutside` pour toute la demande (même table) ; zones protégées : le titre fixe et chaque « [référence] » ;
    **titres masqués entiers, puis lignes coupées à 120 caractères** par `cutListLines` (fonction pure de
    `contexts/fill.ts`), jamais au milieu d’une étiquette ; **aucune aide de masquage écrite, `src/core/providers/anonymize*.ts`
    et `src/backend/modules/providers/anonymize.ts` non modifiés** ;
  - la réponse retraduite doit être une seule ligne égale à une référence de la **liste envoyée** (gardée dans
    `Prepared` le temps de la demande), d’un élément du type visé ; l’identifiant est écrit par `items.update` ; sinon
    trace d’échec sans contenu (`invalid_response` ou `unknown_label`) et rien n’est écrit ;
  - la valeur actuelle part par sa référence entre crochets, ou « (élément hors de la liste) » ; jamais l’identifiant ;
  - marque et annulation inchangées ; liste changée depuis l’aperçu : `CONFLICT` par l’empreinte, sans code de plus ;
    accord « Projet » seul ; équipe : toujours refusé (D4 d’IA-ANON, non ouvert) ;
  - **classes de données d’AP-T15** (lecture de `contexts/classes.ts`) : les classes ne portent que des valeurs de champs
    (textes longs, personnes, montants) ; aucune ne retire un titre, et la demande de remplissage ne joint aucune valeur
    de classe : rien à appliquer à la liste.

  **Résultat vérifié — partie 2, trace des demandes de formule** (résultat 9) : méthode `assistantFill.formulaRuns
  { configId? }` (contrat, service `FormulaService.runs`, gestionnaire, catalogue des droits en acte d’administration du
  groupe « Utilisation de l’IA ») ; rend au plus 200 lignes de `provider_formula_runs`, la plus récente d’abord, sans
  contenu et sans l’empreinte du corps ; aucune table, aucune migration. Le Studio montre le tableau « Envois » sous
  l’aide, relu après chaque envoi, lu par `callIfAllowed` ; sans le droit, aucun appel et rien n’est affiché.

  **Résultat 10 (guide)** : `docs/guide/12-connecteurs-assistants.md`, les deux paragraphes réécrits ; la mention de
  l’aperçu y figure mot pour mot (essai `ia-ref-valeur`, « mentions de l’aperçu »).

  **Fichiers modifiés** — attribués : `src/backend/modules/providers/fill.ts`, `fill-value.ts`, `formula.ts`,
  `contexts/fill.ts` ; `src/core/contracts/api/assistantFill.ts` ; `src/renderer/features/providers/FormulaByAssistant.tsx`,
  `anonymize-texts.ts` ; cette fiche. Nouveaux : `tests/unit/ia-ref-valeur.test.ts` ; `tests/unit-web/ia-ref-champs.test.ts`,
  `ia-ref-trace-formule.test.ts` ; `tests/integration/ia-ref-liste.test.ts`, `ia-ref-masquage.test.ts`,
  `ia-ref-reponse.test.ts`, `ia-ref-trace-formule.test.ts` ; `tests/e2e/ia-ref-champ-reference.spec.ts`,
  `ia-ref-trace-formule.spec.ts`. Partagé (ajout seulement) : `src/core/access/catalog.ts`. Passages bornés :
  `src/backend/modules/providers/index.ts` (une ligne), `tests/integration/ia-anon-etape3.test.ts`,
  `tests/unit-web/ia-anon-remplissage.test.ts`, `tests/unit/ia-anon-relance1-valeurs.test.ts`,
  `docs/guide/12-connecteurs-assistants.md`. **Non modifiés** : `AssistantFillPanel.tsx` (le champ y arrive par
  `fillableFields`, la marque à côté du champ par `FieldFillMark`, prouvé par l’e2e), `src/core/providers/anonymize*.ts`,
  `.github/`, `docs/DECISIONS.md`, `docs/STATUS.md`, le registre.

  **Commandes exécutées et résultats** (un seul vitest à la fois) :
  - rouge d’abord : `npx vitest run` sur les sept fichiers `ia-ref-*` avant tout code : 7 fichiers en échec, **52 essais
    échoués, 3 réussis** (les 3 réussis sont des refus déjà en vigueur : accord absent, équipe, référence jamais convertie sans la liste) ;
  - vert : les sept fichiers `ia-ref-*` et les trois essais d’IA-ANON touchés : **10 fichiers, 101 essais réussis, 0
    échoué, 0 ignoré** ;
  - essais voisins (assistants, IA-ANON, AP-T15, droits, catalogue, guide, contrats, préréglages, Studio) : 132 fichiers,
    1 308 réussis, 1 échoué (`f3b-garde-inventaire`, demande D1) ;
  - `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « Frontières d’architecture : conformes » ;
  - **suite entière** `npx vitest run` (1 961 s) : 1 660 fichiers — 1 647 réussis, 8 en échec, 5 ignorés ; 18 780 essais —
    **18 555 réussis, 21 échoués, 202 ignorés**, 2 échecs attendus par la suite elle-même. Les 21 échecs : **2** sont
    les inventaires de la demande D1 (`recovery-fields-inventory`, `f3b-garde-inventaire`), verts avec la ligne demandée ;
    **19** sont dans six fichiers du lecteur OneNote (`documents-one`, `formats-pieces` en unité et en intégration,
    `formats-matrix`, `one-wasm-component`, `one-wasm-parity`), dont la sortie dit « Le lecteur OneNote facultatif est
    absent » et « ENOENT … build/one/win32-x64/manifest.json » : composant facultatif non préparé sur cette machine ;
    aucun fichier de ce chantier n’y touche. **Hypothèse, non vérifiée** : ces 19 échecs existent aussi sur
    `claude/scr-integration` dans le même environnement (la base n’a pas été relancée ici). Un premier lancement de la
    suite entière, limité à dix minutes, avait été arrêté par ce délai sans résultat ;
  - e2e sur le produit construit (`node scripts/build.mjs`, puis
    `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs …`, connexion « hors du poste » par l’adresse réseau de la
    machine) : `ia-ref-champ-reference`, `ia-ref-trace-formule`, et pour les écrans voisins `ia-anon-etape3` (2),
    `ia-anon-etape5`, `ia-anon-relance2` : **6 réussis, 0 échoué, 0 ignoré**. Captures : `test-results/screens/ia-ref-01`
    à `ia-ref-04` (non versionnées).

  **Mutations tuées** (chaque mutation posée seule, l’essai relancé, le fichier remis) — partie 1 : couper avant de
  masquer (`ia-ref-masquage`) ; références non protégées (`ia-ref-masquage`) ; comparaison sans la casse
  (`ia-ref-reponse`) ; type de l’élément non relu (`ia-ref-valeur`) ; l’élément lui-même gardé (`ia-ref-liste`) ; liste
  non bornée (`ia-ref-liste`) ; coupe au milieu d’une étiquette (`ia-ref-valeur`) ; valeur actuelle par identifiant
  (`ia-ref-masquage`) ; liste hors des balises (`ia-ref-liste`) ; refus `FORBIDDEN` avalé (`ia-ref-liste`) ; deux
  références acceptées (`ia-ref-reponse`). Partie 2 : empreinte du corps rendue ; ordre inversé ; nature « lecture » au
  catalogue ; borne retirée ; filtre par connexion ignoré (`ia-ref-trace-formule`, intégration) ; appel direct sans
  `callIfAllowed` ; échec montré comme une réussite (`ia-ref-trace-formule`, écran). **18 tuées sur 18.** Deux avaient
  d’abord survécu : « références non protégées » (le piège « H-2 » ne piégeait pas, voir D5 : essai ajouté avec des
  références en forme de téléphone et de montant) et « valeur actuelle par identifiant » (mutation mal posée, sans
  effet sur le texte ; reposée, elle est tuée).

  **Propositions appliquées (à confirmer)** :
  - borne de 200 et mention fixe (questions 1 et 2) ;
  - un seul élément dans la liste : la mention s’accorde (« Le titre de 1 élément part ; … ») ;
  - connexion de ce poste : la mention dit « … envoyés à l’IA de ce poste, sans étiquettes : ces données ne quittent pas
    ce poste », au lieu de promettre un masquage qui n’a pas lieu ;
  - une ligne de la liste coupée finit par « … » (compris dans les 120 caractères) ; la coupe s’applique aussi vers une
    connexion de ce poste (demande courte).

  **Limites** :
  - le filtre « lisible par le compte » n’est pas éprouvé avec un vrai compte limité (équipe refusée, D4) ;
  - un nom que ce poste ne connaît pas, écrit dans un titre, part en clair (question 2 ; dit à l’aperçu et au guide) ;
  - la mention « ce poste a remplacé N personnes… » compte les étiquettes posées avant la coupe : elle peut compter une
    étiquette que la coupe a retirée de la ligne (jamais l’inverse) ;
  - à date de modification égale, l’ordre est celui des références ; un élément au-delà des 200 ne peut pas être choisi
    par l’assistant (dit à l’aperçu) ;
  - annulation quand l’élément désigné avant a été supprimé : refusée par le noyau, rien n’est écrit, la marque reste
    (question 3) ; prouvé en intégration, pas par un parcours d’écran ;
  - le refus `FORBIDDEN` de la liste est prouvé par un `call` simulé, pas par un vrai retrait de droit ;
  - le tableau « Envois » ne montre que les demandes de ce poste (table propre au poste) et seulement à un compte qui a
    le droit d’administration du groupe de l’IA ; un droit « selon l’élément » ne montre rien (abstention de
    `callIfAllowed`) ;
  - les deux inventaires de D1 restent rouges sur cette branche tant que la ligne n’est pas posée par l’orchestrateur (posée par l’orchestrateur à l’intégration, commit `4f02e9b9`) ;
  - rien n’a été éprouvé contre un vrai service d’IA : serveur simulé seulement.

  **Décisions ouvertes** : questions 1 à 3 au propriétaire ; demandes D1 à D4 au coordinateur ; question 24 de
  `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` (étiquette rendue par une IA de ce poste) — le refus en vigueur est gardé.

- 2026-11-19 — **Relance 1** (après la relecture adverse indépendante, rendue « conforme » avec cinq points). Livré sur
  `claude/ia-ref`, à intégrer et à vérifier par l’orchestrateur sur le produit assemblé.

  **UC couvert** : UC-41. **Aucun fichier hors des fichiers attribués et des passages bornés** ; non touchés : D1
  (`recovery-fields.ts`), D2 (`docs/CONTRACTS.md` § 8), D3, le registre, `docs/STATUS.md`, `docs/DECISIONS.md`,
  `.github/`, le lecteur OneNote, `src/core/providers/anonymize*.ts`, `src/backend/modules/providers/anonymize.ts`.

  **Point 1 — garde de cohérence avant envoi : fait.**
  - `src/backend/modules/providers/fill.ts:219` : `throw new PosError('VALIDATION', FILL_LIST_ALTERED)` au lieu de
    l’erreur nue ; texte fixe `FILL_LIST_ALTERED` (`fill.ts:62`), qui dit « rien n’a été envoyé » et propose de choisir
    l’élément à la main.
  - Références composées en NFC avant la comparaison : à l’écriture de la demande (`composedRef`,
    `src/backend/modules/providers/contexts/fill.ts:174`, appliqué à la référence de l’élément, à celles de la liste et à
    celle de la valeur actuelle : les zones protégées du masquage sont donc composées aussi), dans la garde
    (`fill.ts:216-218`) et dans le contrôle de la réponse (`src/backend/modules/providers/fill-value.ts:67-69` : les deux
    écritures composées, la casse compte toujours).
  - Essais : `tests/integration/ia-ref-liste.test.ts:211-262` (référence en NFD vers une connexion hors du poste et vers
    une connexion de ce poste : l’aperçu passe, la liste part sous la référence composée, la réponse écrit le bon
    élément ; référence vide après neutralisation : `VALIDATION`, « rien n’a été envoyé », aucun envoi) ;
    `tests/unit/ia-ref-valeur.test.ts:183-203`. La référence en NFD est posée par l’espion de `call` sur `items.list` :
    le produit ne fabrique que des références « préfixe-numéro » (préfixe en majuscules et chiffres), **résultat non
    obtenu avec une vraie référence en NFD**.
  - Rouge gardé : « [api] assistantFill.preview Error: Liste des éléments altérée avant l’envoi. », puis « PosError:
    Erreur interne inattendue. L’opération n’a pas été enregistrée. » et « expected 'INTERNAL' to be 'VALIDATION' ».

  **Point 2 — « ajouté, renommé, modifié ou supprimé » : fait, avec une précision vérifiée.**
  - Guide `docs/guide/12-connecteurs-assistants.md:685-687` ; fiche, résultat attendu 6 (l. 82-85).
  - **Résultat vérifié, à lire avant de reprendre la phrase ailleurs** : l’empreinte porte le corps, pas `updatedAt`
    lui-même ; une modification change le corps par l’**ordre** de la liste (date de modification décroissante). Un
    élément modifié qui remonte dans l’ordre donne `CONFLICT` (`tests/integration/ia-ref-reponse.test.ts:207-208`). Un
    élément modifié qui était **déjà le plus récemment modifié**, sans changement de titre, ne change rien au texte :
    l’envoi part, et c’est exactement le corps de l’aperçu (`ia-ref-reponse.test.ts:224-234`). Le guide écrit donc « la
    change le plus souvent », pas « toujours ». Ces deux essais étaient verts avant tout code (aucun code changé pour ce
    point).

  **Point 3 — absence de droit ou erreur de lecture : fait.**
  - `src/renderer/features/providers/FormulaByAssistant.tsx:92-106` : `readFormulaRuns` rend `null` sans le droit (aucun
    appel, comme avant) et `'unreadable'` si la lecture échoue ; `:115-116` : sous le titre « Envois », la phrase
    « Les envois n’ont pas pu être lus. » (`FORMULA_RUNS_UNREADABLE`,
    `src/renderer/features/providers/anonymize-texts.ts:91`), classes existantes `providers-error small`, aucun détail de
    l’erreur. Sans le droit : rien n’est affiché, comme avant.
  - Essai : `tests/unit-web/ia-ref-trace-formule.test.ts:69-92`. Limite : si c’est la lecture du droit elle-même qui
    échoue (`access.status`), l’écran dit la même phrase, sans savoir si le compte aurait eu le droit ; aucun envoi
    n’est montré.

  **Point 4 — « 200 » recopié : fait, par un essai d’égalité.** L’interface ne peut pas importer le serveur (frontières
  d’architecture) : `FILL_LIST_MAX_SHOWN` (`anonymize-texts.ts:53`) nomme le nombre, `FILL_INTRO` le reprend (`:54-55`),
  et `tests/unit/ia-ref-valeur.test.ts:205-211` exige `FILL_LIST_MAX_SHOWN === FILL_LIST_MAX`, la phrase de l’écran et
  les deux phrases du guide qui citent la borne. Le contrat n’a pas été touché (une constante partagée dans
  `src/core/contracts/api/assistantFill.ts` aurait été un changement de contrat de plus).

  **Point 5 — limite écrite au guide : fait.** `docs/guide/12-connecteurs-assistants.md:698-701`, dans les limites du
  paragraphe « Remplir un champ avec l’assistant » : un champ qui désigne un type dont le titre est un nom de personne
  (méthode sur mesure : contact, fournisseur) peut envoyer jusqu’à 200 noms que ce poste ne reconnaît pas ; la mention
  de l’aperçu le dit. Essai de présence : `ia-ref-valeur.test.ts:213-218`.

  **Commandes exécutées** (un seul vitest à la fois ; décomptes recopiés de la sortie) :
  - début : `npm ci` (le conteneur n’avait pas de `node_modules` : le premier `npm run typecheck` rendait « TS2688:
    Cannot find type definition file for 'node' ») ; puis `npm run typecheck` : sans erreur ;
    `node scripts/controle/check-overlaps.mjs --statique --chantier IA-REF` : « Verdict : aucun chevauchement trouvé » ;
  - rouge d’abord, avant tout code : `npx vitest run tests/unit/ia-ref-valeur.test.ts tests/unit-web/ia-ref-trace-formule.test.ts tests/integration/ia-ref-liste.test.ts tests/integration/ia-ref-reponse.test.ts` :
    « Test Files 3 failed | 1 passed (4) », « Tests 8 failed | 46 passed (54) » (les 8 : trois de `ia-ref-liste`, quatre
    de `ia-ref-valeur`, un de `ia-ref-trace-formule` ; `ia-ref-reponse` vert, voir le point 2) ;
  - vert, mêmes fichiers : « Test Files 4 passed (4) », « Tests 54 passed (54) » ;
  - mutations, posées une à une puis retirées — 6 tuées sur 6 : référence non composée en NFC (« 2 failed | 27
    passed ») ; réponse non composée en NFC (« 1 failed | 28 passed ») ; garde rendue en erreur nue (« 1 failed | 9
    passed ») ; garde retirée pour une référence vide (« 1 failed | 9 passed ») ; erreur de lecture rendue comme une
    absence de droit (« 1 failed | 7 passed ») ; borne affichée différente (« 1 failed | 18 passed ») ;
  - `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ;
  - `npx vitest run` sur les essais `ia-ref-*`, `ia-anon-*`, ceux du guide et `tests/unit/providers-ask-contract.test.ts` :
    « Test Files 35 passed (35) », « Tests 471 passed (471) » ;
  - `node scripts/build.mjs` : « Build terminé », puis
    `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/ia-ref-champ-reference.spec.ts tests/e2e/ia-ref-trace-formule.spec.ts` :
    « 2 passed (7.3s) » ;
  - fin : `npm run typecheck` : sans erreur ; contrôle des chevauchements : « Verdict : aucun chevauchement trouvé »
    (0 bloquant, 0 à examiner, 10 informations CH-127).

  **Non relancé** : la suite entière (`npx vitest run`, environ 33 minutes à la session précédente). Les deux
  inventaires de D1 restent rouges sur cette branche tant que la ligne n’est pas posée par l’orchestrateur (posée par l’orchestrateur à l’intégration, commit `4f02e9b9`) ; les échecs
  du lecteur OneNote n’ont pas été regardés.

  **Limites ajoutées par cette relance** : la phrase d’erreur du tableau « Envois » n’est pas éprouvée par un parcours
  d’écran (essai de rendu seulement) ; la référence en NFD n’existe que par l’espion de l’essai ; un élément déjà en
  tête de liste, modifié sans changement de titre entre l’aperçu et l’envoi, ne bloque pas l’envoi (le texte envoyé est
  alors celui de l’aperçu, mot pour mot).

  **Décisions ouvertes** : inchangées (questions 1 à 3 au propriétaire ; demandes D1 à D4 ; question 24).

- 2026-11-23 — **annonce P-6 (D-269 et D-270, moment A, ORCH ; reprise après la relecture du moment A)** : passages bornés de
  BAO-8 (étape 4) sur `src/backend/modules/providers/contexts/classes.ts` : **CH-176** (sous-étape 4a), `'forecastField'`,
  `'quoteAmountField'` et `'overrunCostField'` ajoutés à `AMOUNT_FIELDS` (l. 52), rien d'autre ; **CH-178** (sous-étape 4c), la valeur
  de `plannedSplitField` (champ `text` de la ligne, « Répartition prévue », liste « année : montant ») classée « montants » dans
  `classValuesOf` (l. 66-86). Chaque ajout dans le même commit que sa clé ; rejeu de `ap-t15-*`, `ia-anon-etape1`, `ia-anon-etape5`.
  La cause du dépassement est un champ `longtext`, déjà classé par son type. (Numéros d'abord écrits CH-169 et CH-171 ; la
  répartition, d'abord portée par des éléments « Part prévue par année », est passée sur la ligne.) *(Orchestrateur, moment A, D-269 et D-270.)*

- 2026-11-24 — **annonce P-6 (D-271, réponse 9, moment A, ORCH)** : passage borné **CH-227** de BAO-8 (sous-étape 4a, relance 1, partie « Mots de l'outil ») dans la
  zone `providers` dont IA-REF est le seul responsable actif (CH-127) : `src/core/providers/data-classes.ts` l. 59 (description de la
  classe « Montants » : « les montants prévu, commandé et payé des lignes budgétaires… ») et `docs/guide/12-connecteurs-assistants.md`
  l. 580 (même phrase) et l. 747 (exemple : « le reste à commander : prévu moins commandé ») ; les mots seulement, aucune règle de classe
  changée. Les essais de l'IA qui donnent « le reste à engager » comme texte d'entrée ne changent pas. *(Orchestrateur, moment A, D-271.)*
- 2026-11-26 — **annonce P-6 (D-271, moment A, reprise de 4c de BAO-8, ORCH)** : passage borné **CH-178**, recalé sur `77a8e639d` :
  `src/backend/modules/providers/contexts/classes.ts`, dans `classValuesOf` (l. 66-86) seulement : une valeur de classe « montants » par
  entrée lisible de la répartition prévue d'une ligne (`plannedSplitField`, champ `text`), à côté de `AMOUNT_FIELDS` (l. 52) ; aucune
  règle de classe changée ; livré par la sous-étape 4c-1 de BAO-8. *(Orchestrateur, moment A, D-271.)*
- 2026-11-26 — **annonce P-6 (D-271, moment A, reprise de 4c de BAO-8, recalée après relecture, ORCH)** : passage borné **CH-178**
  **élargi** sur `80dc92e2b` à `src/backend/modules/providers/contexts/classes.ts` l. 52-86 : `AMOUNT_FIELDS` (l. 52), `amountFields`
  (l. 56-64, qui relit la configuration du bloc budget) et `classValuesOf` (l. 66-86) ; même objet qu'avant (la répartition prévue part
  avec la classe « montants », une valeur par entrée lisible) ; aucune règle de classe changée, rien d'autre dans ce fichier ; livré par
  la sous-étape 4c-1 de BAO-8. *(Orchestrateur, moment A, D-271.)*
