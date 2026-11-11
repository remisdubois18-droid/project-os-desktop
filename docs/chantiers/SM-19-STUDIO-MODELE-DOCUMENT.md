# SM-19-STUDIO-MODELE-DOCUMENT — Modèle de document d'un document attendu, et modèles après copie de la méthode (STU-5 b)

- **Branche** : `claude/sm-19-studio-modele-document` (depuis la tête de `claude/scr-integration`, **`8714b3ed`** [V exécuté, `git log` : SM-10 à SM-18 et SM-33 intégrés, D-197]).
- **Identifiant de chantier** : `SM-19-STUDIO-MODELE-DOCUMENT` (lot SM-19 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, section « SM-19 », critères (1) à (4) ; §3.2 (socle d'essais, critère (J)), §3.3 (migrations à sens unique), §3.4 (un seul détenteur par contrat), §3.5 (file 943 ; zone SD 937), §3.6 (mots) ; ligne « SM-19 » d'`docs/studio/phase0/ARBITRAGE.md` § Lots (`:307`) ; **ARB-E-06** (`:112`), **ARB-R-16** (`:152`)).
- **UC** : UC-13 (échange de méthodes : dépendances de modèle), UC-14 (changer de méthode vers une copie), UC-23 à UC-25 (modèles de documents, génération), UC-09/UC-11 (document attendu). Couverts **seulement sur preuve** (voir « Limites »).
- **Décisions** : D-133 (une méthode est une donnée ; ne rien supprimer) ; D-139 (Q-FORMAT : sens unique) ; D-145 ; **D-196** (constat 2 : quelle empreinte d'un modèle fait foi, confié à ce lot) ; **D-197** (accord écrit pour la zone SD, repris mot pour mot ci-dessous) ; D-147 (autonomie d'ORCH).
- **Dépendances** : SM-17 (documents attendus, clos), SM-18 (fichier v2 et dépendances de modèle, clos), F3D (clos, D-141).
- **Estimation** : 18 à 35 $ [H] (plan).

## Accord écrit pour la zone SD (D-197, mot pour mot)

« SM-19 peut modifier `src/backend/modules/documents/service.ts` aux seuls hunks qui rattachent un modèle à un document attendu et qui acceptent un modèle hérité par la chaîne `derived_from_key` (contrôles `project.methodKey !== t.method_key`), chaque hunk annoncé dans sa fiche ; aucun modèle copié ni effacé. »

Consigne de lancement d'ORCH : « Zone SD : `documents/service.ts`, seulement les hunks qui rattachent un modèle à un document attendu et ceux qui acceptent un modèle hérité par la chaîne `derived_from_key` ; rien d'autre. Aucun modèle copié ni effacé. Le lien modèle ↔ document attendu est tenu par le module Documents, **jamais** dans la définition de méthode (ARB-R-16) : `method.ts` et `method-v2.ts` ne changent pas. Une migration neuve, si nécessaire, est à sens unique et annoncée. »

## Cartographie de départ ([V] lu à `8714b3ed`)

- **Modèle documentaire** : table `document_templates` (`documents/migrations.ts:11-25`) : `method_key`, `type_key` (association facultative, les deux ou aucun : `association()` `service.ts:802`), `archived_at`, `scope` (`private`/`library`). Versions : `document_template_versions` (`:28-49`), `sha256` du fichier, `status` `draft`/`published`, **une version publiée est figée** (déclencheurs). Une génération sans version choisie prend la **dernière publiée** (`published[published.length - 1]`, `service.ts:1480`, `:1967`, `:3429`).
- **Les quatre refus de méthode** (le plan cite `:1408`, `:1483`, `:1975`, `:3435` : retrouvés à ces lignes) :
  - `previewTemplate` `:1408` : `project.methodKey !== requireAssociation(...).methodKey` → « Ce modèle n’est pas rattaché à la méthode de ce projet. » ;
  - `regenerationSources` `:1483` : `project.methodKey !== t.method_key` → `null` (la transaction rend son refus) ;
  - `generate` `:1975` : refus « Le modèle « … » est rattaché à une autre méthode que celle du projet. » ;
  - `reusePlan` `:3435` : même refus.
  - `:3114` (`item … methodKey !== project.methodKey`) compare **deux projets** pour la reprise d'un document d'un autre projet : **hors lot, non touché**.
  - Après chaque refus, `documentType(def, t.type_key)` (`:814`) exige la sorte **avec l'usage « document » dans la version du projet** : c'est déjà la condition d'ARB-E-06 (« si la sorte existe avec l'usage « document » dans la version du projet »).
- **Liste des modèles** : `listTemplates` `:925` filtre `r.method_key === opts.methodKey` ; l'écran de génération (`GenerateDialog.tsx:17`) l'appelle avec `methodKey: ctx.project.methodKey` puis filtre sur les types « document » du projet (`:19`) : un projet passé à une copie ne voit donc **aucun** modèle de la méthode d'origine. `ExampleModelCard.tsx:18` et `CreateDialog.tsx:16` (extensions) : mêmes appels, **non touchés**.
- **Filiation** : `MethodService.ancestorsOf(key)` (`core/methods.ts:146`, parent direct puis ancêtres, borné à 64, protégé des cycles) ; `derived_from_key` est porté par toutes les versions d'une clé et immuable (`core/migrations.ts:334-367`). Déjà utilisé par `project-migration.ts:66`. Aucun code de `documents/**` ne le lit [V : `git grep ancestorsOf`].
- **Dépendances de modèle (SM-18)** : `pack.ts:55` `PackDependencySchema` = `{ kind: 'document_template', typeKey, sha256 }` (strict : un membre `deliverable` est aujourd'hui **refusé**, comme prévu par SM-18) ; `packs.ts:146-166` : `templateDependencies` prend, par `typeKey`, la première empreinte de `ORDER BY t.type_key, v.version DESC` — **toutes les versions de tous les modèles du type se mêlent** (la plus grande `version` d'un modèle gagne sur celle d'un autre, sans autre critère) ; `pack-import.ts:97-115` `checkDependencies` : empreinte attendue ∈ `published` (toutes les versions publiées) → rien ; absente → « à vérifier » ; autre → **bloquant**.
- **Obligations** : `domain/obligations.ts` (SM-17, SM-20 le tient : **lecture seule**) ne lit **aucun** modèle ; « fourni » = élément réussi de la sorte portant `method_element`. Rien à y changer pour SM-19.
- **Studio** : `StepDeliverables.tsx` (203 lignes) édite une copie de la définition (`def`, `onChange`) ; aucune lecture du module Documents aujourd'hui. `StepPanel.tsx` le monte (inchangé).
- **Droits** : `documents.associateTemplate` est `w(..., 'templates')` (`core/access/catalog.ts:361`) ; un modèle publié ne peut plus changer d'association (`service.ts:1157-1163`) : le lien à un document attendu **ne peut donc pas** vivre dans `document_templates` sans rouvrir cette règle.
- **Chercher dans les branches non intégrées** (P-8) : `git fetch --all --prune` (411 branches distantes) puis `git grep` de « Modèle de la méthode d’origine » et `ancestorsOf` dans `documents/` et `features/documents` de chaque branche : **aucun résultat**. Ni lien modèle ↔ document attendu, ni modèle hérité n'existe nulle part.

## Forme proposée (réversible ; [D] décision citée, [P] proposition d'après le plan, [O] point ouvert)

1. **Modèle hérité (STU-5 b)** [D, ARB-E-06] : un modèle associé à la méthode K sert aussi un projet dont la méthode descend de K par `derived_from_key` (parent direct ou ancêtre), **si la sorte existe avec l'usage « document » dans la version du projet** (contrôle existant `documentType`). Fonction pure `templateServes({ templateMethodKey, projectMethodKey, ancestors })` (neuf, `src/core/documents/template-serving.ts`) ; le service lui passe `ancestorsOf(project.methodKey)`. **Sans filiation : refus inchangé, mot pour mot** (mêmes phrases). Une clé qui n'est ni celle du projet ni un ancêtre : refus. Un descendant n'est jamais servi par un modèle de sa **copie fille** (sens unique : de l'origine vers la copie).
2. **Phrase** [D, ARB-E-06] : « Modèle de la méthode d’origine « ‹nom› » » ; ‹nom› = nom de la dernière version publiée de la méthode d'origine (`MethodService.latestPublished`, sinon `referenceMethodVersion`, sinon la clé n'est **pas** montrée : la phrase dit « Modèle de la méthode d’origine » sans nom). Dite dans l'écran de génération sous le choix du modèle, et jamais pour un modèle de la méthode du projet.
3. **Aucun modèle copié ni effacé** [D] : l'héritage est une **lecture** ; le document généré garde `template_id` du modèle d'origine (`document_details.template_id`), la méthode d'origine garde son modèle.
4. **Lien modèle ↔ document attendu** [D, ARB-R-16 ; forme P] : table neuve **`document_template_links`** du module Documents (`method_key`, `deliverable_id`, `template_id`, créé le/par ; clé primaire `(method_key, deliverable_id)` : un document attendu a **au plus un** modèle ; un modèle peut servir plusieurs documents). Contrôles à l'écriture : le modèle existe, **n'est pas archivé**, est **associé à la même méthode** (`method_key`) et à la **même sorte** (`type_key` = `typeKey` du document attendu, lu dans la dernière version — brouillon compris — de la méthode) ; le document attendu existe dans cette version. « La clé de méthode et la sorte doivent concorder » (ARBITRAGE `:307`). Rattacher, changer, retirer le lien ne touche **ni la définition, ni le modèle, ni ses versions**. Un lien n'est jamais écrit dans `method.ts`/`method-v2.ts`.
5. **Méthode d'API** [P] : **une** méthode neuve `documents.setDeliverableTemplate { methodKey, deliverableId, templateId | null }` (`null` = retirer) ; lecture par **membres facultatifs** : `TemplateSummary.deliverables?` (identifiants des documents attendus qui y sont rattachés) et `TemplateSummary.inheritedFrom?` (`{ key, name }`), et `documents.listTemplates` accepte `projectId?` (modèles **qui servent ce projet** : ceux de sa méthode puis ceux hérités). Additifs : un appel d'avant garde sa forme.
6. **Fiche d'un document attendu dans le Studio** [P] : `StepDeliverables.tsx` ajoute, par document, « Modèle de document » : liste des modèles **publiés**, associés à la méthode et à la sorte du document ; « Aucun » ; sans droit d'écrire (ou sans le droit des modèles), le nom du modèle seul, sans liste. Mots simples, aucun identifiant ni clé à l'écran.
7. **Écran de génération** [P] : `GenerateDialog.tsx` liste les modèles qui servent le projet (propres, puis hérités) et dit la phrase du point 2 sous le modèle hérité choisi. Au plus juste : rien d'autre ne change à l'écran.
8. **Transport par empreinte** [D, plan : « transport par empreinte »] : le champ `deliverable` (annoncé par SM-18) s'ajoute à `PackDependency` (facultatif ; une enveloppe 2 déjà écrite, sans ce champ, reste lisible et garde son empreinte). À l'export : pour chaque document attendu **relié** à un modèle publié, une dépendance `{ typeKey, sha256, deliverable }` ; les sortes qui ont un modèle publié mais **aucun lien** gardent la dépendance sans `deliverable` de SM-18 (un export sans lien reste identique à l'octet). À l'import : (a) `deliverable` cité doit être un document attendu **du fichier** de la **même sorte**, sinon bloquant (fichier incohérent) ; (b) l'empreinte est contrôlée comme au point 9. **Aucun modèle ni lien n'est écrit par l'import** (le fichier ne transporte pas le modèle, seulement son empreinte) : l'aperçu dit « modèles à rattacher » ; le lien se refait dans le Studio. [O : relier d'office quand un seul modèle local a la bonne empreinte : proposition « Demande suivante », elle écrirait dans le module Documents depuis `studio/packs.ts`.]
9. **Constat 2 de D-196 — quelle empreinte fait foi** [P, réversible, **la même règle à l'export et à l'import**] : **l'empreinte qui fait foi d'un modèle est celle de sa dernière version publiée** (plus grand numéro de version publiée de ce modèle : celle que prend une génération sans version choisie). **Export** : pour un document relié, la dernière publiée du modèle relié ; sans lien, par sorte, la dernière publiée du modèle dont la publication est la plus récente (puis identifiant du modèle : ordre total, plus de choix arbitraire entre modèles). **Import** : l'empreinte attendue égale à la dernière publiée d'un modèle de cette sorte : rien ; égale à une version publiée **plus ancienne** d'un modèle de cette sorte : **« à vérifier »** (« une version plus récente existe ici ») — la méthode s'importe ; égale à **aucune** version publiée : bloquant (corruption, inchangé). Les empreintes de brouillon ne comptent jamais.
10. **Hors lot (dit)** : copier un modèle vers la copie de la méthode ; migrer un modèle ; contrôle « corruption de modèle » à la publication (SM-24, s'appuie sur ce lot) ; rattachement **d'un élément existant** à un document attendu (SM-17, Demande suivante) ; réplication du lien entre postes (voir « Limites ») ; présélection du modèle d'un document attendu à « Créer ce document » [O].

## Mission

Un projet passé à une copie de sa méthode génère ses documents avec le modèle de la méthode d'origine, et l'écran le dit ; un projet sans filiation est refusé comme aujourd'hui ; un document attendu peut recevoir un modèle sans que le lien entre dans la définition ; le fichier de méthode transporte et vérifie ce lien par empreinte, avec une règle écrite pour l'empreinte qui fait foi. Aucun modèle n'est copié ni effacé.

## Critères du plan, un par un (mot pour mot)

1. **Projet passé à une copie : génération avec le modèle d'origine.** Essai d'intégration avant/après sur un projet passé à une copie de sa méthode : **avant** (tête `8714b3ed`) refus ; **après** génération réussie, écran « Modèle de la méthode d’origine « ‹nom› » ». Essais `sm19-modele-herite` (intégration), `sm19-ecrans-modele` (écran), e2e.
2. **Sans filiation : refus comme aujourd'hui.** Mêmes phrases, mêmes quatre points de contrôle (aperçu, régénération, génération, reprise) ; un descendant lointain accepté, une méthode sans parenté refusée, une copie **fille** ne sert pas son parent. Essai `sm19-modele-herite`.
3. **Dépendance vérifiée à l'import.** `deliverable` incohérent bloquant ; empreinte : règle du point 9 ; enveloppe 2 sans `deliverable` lisible ; export sans lien identique à l'octet. Essais `sm19-dependances` (pur), `sm19-pack-modeles` (espaces réels).
4. **Aucun modèle copié ni effacé.** Comptes de `document_templates`, `document_template_versions`, `document_template_links` et fichiers de modèles identiques avant/après génération, aperçu, lien, retrait de lien, export, import. Essais `sm19-modele-herite`, `sm19-lien-modele`.
- **Essai d'intégration avant/après** : le même scénario est rejoué sur la tête de départ pour constater le **refus d'avant** (essai rouge, `generate` refuse) puis le vert ; mutation annulée notée au journal.

## Fichiers attribués (liste FERMÉE ; tout autre fichier = Demande)

- **Zone SD** (accord D-197) : `src/backend/modules/documents/service.ts`, **uniquement** ces hunks, annoncés :
  - **H1** (neuf, près de `requireAssociation` `:809`) : `serves(t, project)` : rend `{ kind: 'own' } | { kind: 'inherited', originKey }` ou `null` ; appelle la fonction pure et `this.s.methods.ancestorsOf`.
  - **H2** `previewTemplate` `:1408` : le refus passe par `serves`.
  - **H3** `regenerationSources` `:1483` : idem.
  - **H4** `generate` `:1975` : idem.
  - **H5** `reusePlan` `:3435` : idem.
  - **H6** `listTemplates` `:925` (option `projectId`) et `toTemplateSummary` (membres facultatifs `deliverables`, `inheritedFrom`).
  - **H7** (neuf) `setDeliverableTemplate` et la lecture des liens (près de `associateTemplate` `:1153`).
  - Rien d'autre : ni `:3114`, ni `checkMethodVersion`, ni publication, ni association.
- **Annoncés au-delà de `service.ts`** (la consigne dit « migration neuve annoncée » ; passage **à ratifier par ORCH**, Demande D1) : `src/backend/modules/documents/migrations.ts` (**uniquement** `documents.0005_modele_document_attendu`, à sens unique : `CREATE TABLE document_template_links`, aucune ligne réécrite) ; `src/backend/modules/documents/index.ts` (une entrée de handler, une entrée `tableScopes` pour classer la table : sans elle `f1a-classement-tables` rougit).
- **Catalogue et relais** (Demande D2, file 932/936, une ligne chacun) : `src/core/access/catalog.ts` (`documents.setDeliverableTemplate` : `w('Rattacher un modèle à un document attendu', 'templates')`), `src/backend/modules/sync/recovery-fields.ts` (une ligne `none()`).
- **Contrat** (annoncé, additif, facultatif seulement ; Demande D3) : `src/core/contracts/api/documents.ts` (méthode neuve, `listTemplates.projectId?`, `TemplateSummary.deliverables?` et `inheritedFrom?`). `entities.ts` : **non touché**. `method.ts`, `method-v2.ts` : **aucune ligne** (ARB-R-16).
- **File 943** : `src/backend/modules/studio/packs.ts` (export des dépendances liées, contrôle à l'import) ; `src/core/studio/pack.ts` (`deliverable` facultatif) ; `src/core/studio/pack-import.ts` (règle d'empreinte, document cité) ; `src/renderer/features/studio/PackDialogs.tsx` (**une phrase** « modèles à rattacher » dans l'aperçu, si nécessaire) ; `src/core/domain/method-validation.ts` : **aucun hunk prévu** (le contrôle du document cité est dans `pack-import.ts`).
- **Neufs** : `src/core/documents/template-serving.ts` (pur : héritage, phrase, règle de l'empreinte qui fait foi si elle ne tient pas dans `pack-import.ts`).
- **Écrans** : `src/renderer/features/studio/StepDeliverables.tsx` (liste « Modèle de document ») ; `src/renderer/features/documents/GenerateDialog.tsx` (liste des modèles du projet, phrase d'origine). `DraftEditor.tsx` : **aucun hunk**. `StepPanel.tsx` : aucun hunk.
- **Essais neufs** : `tests/unit/sm19-heritage.test.ts`, `tests/unit/sm19-dependances.test.ts`, `tests/integration/sm19-modele-herite.test.ts`, `tests/integration/sm19-lien-modele.test.ts`, `tests/integration/sm19-pack-modeles.test.ts`, `tests/unit-web/sm19-ecrans-modele.test.ts`, `tests/e2e/sm19-modele-document.spec.ts`.
- **Essais existants** (titulaires clos, passage par ORCH) : **seulement** les assertions que l'exécution relève rendues fausses (inventaire des tables, plafond du catalogue, `studio.test` si l'export change), chacune inscrite au journal **avant** sa retouche.
- **Documentation** : cette fiche ; un ADR neuf de `docs/ARCHITECTURE_DECISIONS.md` ; section « Échanger une méthode » et « Modèles de documents » du guide (`docs/guide/**`, Demande D4 si un autre lot l'occupe).

**Non attribués — Demande** : `src/backend/modules/core/obligations.ts`/`src/core/domain/obligations.ts` (SM-20 : lecture seule) ; `src/core/methods/**` ; `src/core/contracts/method.ts`, `method-v2.ts`, `entities.ts` ; `src/core/domain/method-reader.ts` ; le reste de `src/backend/modules/documents/**` (hors H1 à H7 et les deux fichiers annoncés) ; `src/backend/modules/core/**` ; `src/backend/modules/access/service.ts` ; `src/renderer/features/studio/{DraftEditor,PublishDialog,StepPanel,StepPoints}.tsx` ; `tests/fixtures/studio-reference/**` ; `.claude/worktrees` (jamais commité).

**Jamais** : copier, déplacer ou effacer un modèle ; écrire un lien dans la définition ; changer une version de modèle publiée ; changer le comportement d'un projet sans filiation ; coder une règle propre à une organisation ; écrire une clé, un chemin ou un nom dans le journal technique ; `git revert` d'une migration ; ouvrir un module d'écran depuis un essai hors `tests/unit-web` ; réintroduire `Expression_Besoin`.

## Journal

(Une ligne par étape : SHA, constats [V], rouges constatés avec leur raison, verts à l'écriture avec leur mutation, écarts à la fiche, preuve.)

2026-11-11 — **Étape 0**. Départ `8714b3ed`, branche `claude/sm-19-studio-modele-document`. Fiche écrite sur le code lu **avant tout code** (cartographie ci-dessus ; recherche dans les 411 branches distantes : aucun travail existant). Choix de la session [P] : lien dans une table neuve du module Documents plutôt que dans `document_templates` (un modèle publié ne peut plus changer d'association) ; une seule méthode d'API neuve ; import sans écriture de lien.

## Limites prévues

- **Lien non répliqué entre postes** [O] : `document_template_links` n'est pas écrit par le relais (les modèles le sont, `recordTemplate`) ; un lien posé sur un poste reste sur ce poste et dans sa sauvegarde (SM-21 le restaure). Dit ici ; Demande D5.
- Rien vu par une personne ; rien essayé sous Windows ; Word non ouvert.
- La phrase d'origine ne cite pas de nom si la méthode d'origine n'a ni version publiée ni version de référence.
- Un modèle hérité dont les correspondances ne tiennent plus dans la version de la copie (champ retiré) garde le rapport de génération existant (`validateBindings`) : aucune règle neuve.

## Demandes au coordinateur

- **D1 — passage au-delà de `service.ts`** : `documents/migrations.ts` (`documents.0005_modele_document_attendu`, sens unique) et `documents/index.ts` (handler, `tableScopes`). La consigne d'ORCH annonce la migration ; l'accord D-197 nomme `service.ts` seul : **ratifier** les deux fichiers.
- **D2 — catalogue et relais** : une ligne `catalog.ts` (file 932) et une ligne `recovery-fields.ts` (file 936) ; plafond d'`access.test.ts` si rougi.
- **D3 — contrat** `api/documents.ts` : méthode neuve et membres facultatifs (additif) ; texte `docs/CONTRACTS.md` proposé en fin de lot.
- **D4 — guide** : sections « Échanger une méthode » (dépendances liées) et « Modèles de documents » (modèle hérité).
- **D5 — réplication du lien** : décider si le lien doit voyager entre postes (module `sync`), hors de ce lot.
- **D6 — règle de l'empreinte qui fait foi** (constat 2) : ratifier le point 9 (proposition réversible).
- **D7 — registre** : ligne `SM-19-STUDIO-MODELE-DOCUMENT` à inscrire par ORCH à l'intégration.

## Règles de travail

Applique `CLAUDE.md`. Essais rouges d'abord, constatés pour la bonne raison, commités avant le code ; chaque vert à l'écriture a sa mutation annulée, notée au journal ; `npm run typecheck` à 0 erreur à chaque commit ; aucun essai hors `tests/unit-web` n'importe un module d'écran ni un module qui importe React ou `api/client.ts`, pas même un type ; apostrophe ’ ; mots simples ; aucune clé technique à l'écran ; aucun « (s) » ; migration à sens unique ; ne commite jamais `.claude/worktrees`. Aucune règle métier inventée : ce que ni le plan, ni ARBITRAGE, ni une décision n'écrit reste une proposition réversible, dite telle, ou une Demande. Restitution : critères un par un, fichiers, commandes et résultats, limites, Demandes ; jamais « terminé » sans preuve sur le produit assemblé.
