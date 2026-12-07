# Livraison doc-b2 — Doc-B2 : « Créer ce livrable » depuis le projet (L2.3-a, L2.3-l)

Branche `claude/mandat-doc-b2`, base `7a2401a84`. Mandat D-288, Lot 2 · vague 2. Données fictives seulement.
Statut : **partiel** — le geste est livré et vérifié sous Linux (application construite), mais de bout en bout il n'aboutit
que pour **1 livrable sur 3** sur les méthodes fournies (le relevé de décisions, et seulement là où le projet a le champ
`chef_projet`). La note de cadrage s'arrête sur toute méthode fournie, la génération ne s'ouvre jamais ; le PV de mise en
production s'arrête partout sauf sur une méthode adaptée dans Studio (copie d'essai). Il manque une source « à rédiger »
(passage décrit plus bas, fichier non attribué).

**Couverture (à reprendre telle quelle par la coordination)** :

| Ligne | Statut | Pourquoi |
|---|---|---|
| L2.3-a | **non couverte** (ne pas cocher, même « partiel utile ») | la tranche minimale (« ajoute la copie … et ouvre la génération ») n'est pas remplie pour la note de cadrage, cœur de la ligne (« préremplie par les données du projet ») : arrêt sur toute méthode fournie |
| L2.3-l | partielle | relevé de décisions : créer, générer, compléter dans l'éditeur natif, V2, exporter (gestes de Doc-A) ; note de cadrage et PV de mise en production : non sur les méthodes fournies |

UC concernés (partiellement) : **UC-24** (liaison par le nom des emplacements aux données, correspondances explicites,
jamais remplacées), **UC-25** (document prérempli, valeur absente signalée sans être inventée), **UC-23** (copie d'un modèle
générique associée volontairement à la méthode du projet), **UC-26** précisé par D-288/D-289 (le livrable généré se
complète dans Project OS, par l'éditeur natif existant de Doc-A).

## Ce que le chef de projet peut faire (résultat vérifié, Linux, application construite)

1. Projet → onglet **Documents** → **Créer un livrable…** : trois livrables (note de cadrage, relevé de décisions,
   procès-verbal de mise en production), chacun avec **Créer ce livrable**. Le procès-verbal de recette reste créé depuis
   l'onglet Recette (listes limitées à la campagne).
2. **Créer ce livrable** prépare la copie du modèle fourni pour la méthode du projet, avec les appels existants seulement
   (lectures `documents.listTemplates`, `getTemplate`, `library` ; écritures `addFromLibrary`, `associateTemplate`,
   `setBindings`, `publishTemplateVersion`) :
   - copie déjà prête (publiée, même méthode, **même type Document**, non archivée) : réutilisée, **rien n'est écrit** ;
   - copie de cette méthode et de ce type, non publiée : reprise (jamais un doublon) ;
   - copie sans méthode, d'une autre méthode, d'un autre type Document ou archivée : **jamais réutilisée ni modifiée**
     (autre usage) ; une nouvelle copie est préparée ;
   - les correspondances sont **calculées d'avance, sans rien écrire** (lectures `documents.getTemplate` ou
     `documents.library`, puis `proposeDeliverableBindings`, fonction pure) ; les écritures n'ont lieu que si tout se relie ;
   - liens proposés par la **liaison par le nom déjà en place** (`autoBind`) : valeurs simples, puis type de la liste
     (nom de la liste = libellé pluriel du type, ex. `decisions` → « Décisions ») et chacune de ses colonnes (clé ou
     libellé de l'attribut ou du champ) ; un lien déjà enregistré par la personne n'est **jamais remplacé** ; une liste
     n'est reliée que si toutes ses colonnes le sont ; filtre « tous » ;
   - `decision`, `date_decision`, `signataires`, `reserves` (saisis par une personne) ne sont reliés qu'à un champ du
     document (`doc.fields.*`), jamais au projet ni à la génération.
3. Tout est relié → copie ajoutée et associée si elle manque, liens enregistrés, publication, puis la fenêtre existante **Générer un document** s'ouvre sur ce modèle (liste non
   modifiable), titre proposé « Relevé de décisions », etc. Pour le PV de mise en production, l'avertissement
   « signataires » de la recette (`signatairesWarning`, `src/core/quality/proces-verbal.ts`, **réutilisé tel quel**, fichier
   non modifié) est dit sous le modèle.
4. Après **Générer**, le document est sélectionné, avec la phrase « « Relevé de décisions » est généré. Pour compléter les
   valeurs signalées « [Valeur absente : …] », cliquez « Modifier dans Project OS » sur la page du document. » Le bouton
   **Modifier dans Project OS** de la page (`DocumentView`, inchangée) ouvre l'**unique** éditeur natif de Doc-A, avec ses
   gardes (document archivé ou supprimé, avertissement « macros » D-SD-6, « lecture seule ») : saisie, **Enregistrer comme
   version 2** ; export DOCX/PDF, retrouver une version : gestes de Doc-A inchangés.
5. Un emplacement sans donnée de même nom **arrête** le geste **avant toute écriture**, nommé dans l'ordre du document :
   « « Note de cadrage (modèle générique) » ne peut pas être préparé seul pour la méthode du projet : ces champs à remplir
   n'ont pas de donnée de même nom dans la méthode : contexte, besoin, … Rien n'a été écrit ni généré, et aucune valeur n'a
   été inventée. Ajoutez-le depuis « Modèles de documents » (« Ajouter à mes modèles »), associez-le à la méthode du projet et
   reliez-les (ou ajoutez au type Document des champs de même nom dans « Méthodes », sur une copie de la méthode), puis
   relancez « Créer ce livrable ». » Aucun modèle à moitié relié n'est laissé dans « Modèles de documents ». Si la personne
   a déjà une copie associée non finie, la phrase dit « Reliez-les sur « … » dans « Modèles de documents » » et ses liens ne
   sont pas touchés.
6. Droits : lus **sans trace** avant toute écriture (`deliverableRights`, qui réutilise telle quelle la règle
   `exampleModelRights` ; seule la phrase du droit « selon l'élément » est propre au geste : « Votre droit sur les modèles
   dépend de l'élément visé : Project OS ne peut pas préparer ce livrable pour vous. Ajoutez-le depuis « Modèles de
   documents » ou demandez le droit à un administrateur. ») ; sans droit d'écrire les modèles et sans copie prête, arrêt
   avant tout appel d'écriture, phrase dite à l'écran ; la génération garde ses refus (lecture des listes).

Correctif d'accessibilité : la liste **Modèle** de `GenerateDialog` porte `aria-labelledby="documents-generate-template-label"`
(nom explicite par le libellé rendu, comme les autres champs de `FormField`, MC73-P-2). Constat : le moteur de noms de
Playwright donnait déjà « Modèle » par le rôle ; c'est la liaison explicite qui est vérifiée (e2e, mutation rouge).

### Portée par livrable et par méthode (calculée sur les 36 méthodes fournies, essai unitaire)

| Livrable | Méthodes fournies | Méthode adaptée (champs du document de même nom) |
|---|---|---|
| Relevé de décisions | complet partout où le projet a `chef_projet` (ex. Services, Hybride, Cycle en V) ; s'arrête sur `chef_projet` sinon (Agile, Flux…) | complet |
| Note de cadrage | s'arrête : sections libres (contexte, besoin, exclusions, parties prenantes, contraintes, hypothèses, jalons, moyens, organisation, décisions attendues, critères de réussite ; objectifs et périmètre selon la méthode) | complet si le type Document porte ces champs |
| PV de mise en production | s'arrête : objet, version, fenêtre, participants, retour arrière, réserves, décision, date, signataires, réserves suivies | complet (vérifié : copie d'essai de Services 2.2.0) |

Dans tous les cas d'arrêt, rien n'est écrit (relecture doc-b2, réserve 2 appliquée).

## Choix de la session, à confirmer

1. **Correspondances fournies** : aucune source figée vers une méthode dans `library-deliverables.ts` ; seulement la liste
   des livrables proposés, les emplacements « saisis par une personne » et la proposition par la liaison par le nom
   (choix prudent demandé). Réversible.
2. **Arrêt plutôt que lien approximatif** : aucun emplacement libre n'est relié à un champ voisin (ex. « Description » du
   document) pour atteindre la publication : ce serait dupliquer une valeur ou l'inventer.
3. **Filtre « tous »** pour les listes (relevé : toutes les décisions, comme Doc-B1 ; note de cadrage : tous les risques).
4. **Copie sans méthode jamais touchée** ; la copie préparée garde le nom du modèle fourni (« … (modèle générique) »),
   comme « Ajouter à mes modèles ».
5. **Aucune écriture à l'arrêt** (relecture doc-b2) : la copie n'est ajoutée que si tout se relie ; sinon la personne
   l'ajoute elle-même depuis « Modèles de documents ». Remplace le choix précédent (liens partiels enregistrés sur une
   copie non publiée).
6. Après la génération, **pas de second éditeur natif** (relecture doc-b2) : le document est sélectionné et la page du
   document (`DocumentView`, inchangée) porte **Modifier dans Project OS** ; un clic de plus pour la personne, en échange
   d'une seule implémentation de l'ouverture (gardes D-SD-6, « lecture seule », document archivé ou supprimé). Retirer ce
   clic demande un passage dans `DocumentView.tsx` (fichier de Doc-C), décrit plus bas.
7. Plusieurs types Document dans la méthode : une liste « Type de document » est proposée (premier par défaut).

## Fichiers

- `src/core/documents/library-deliverables.ts` (ajout) : `PROJECT_DELIVERABLES`, `HUMAN_SLOTS`, `proposeDeliverableBindings`.
  Catalogue `DELIVERABLE_TEMPLATES` **inchangé** (aucun modèle, aucune version, aucun emplacement modifié).
- `src/renderer/features/documents/DocumentsTab.tsx` : point d'entrée seulement (bouton, états, dialogue, phrase « … est
  généré » au-dessus de la page du document).
- `src/renderer/features/documents/GenerateDialog.tsx` : `aria-labelledby`, prop facultative `initialTitle`, avertissement
  « signataires » pour une copie de `generique.pv_mep`.
- Nouveaux, **hors de l'attribution** de doc-b2 (`MANDAT-AUTONOMIE.md`, ligne doc-b2) :
  `src/renderer/features/documents/CreateDeliverableDialog.tsx` (dialogue) et
  `src/renderer/features/documents/create-deliverable-steps.ts` (enchaînement, `deliverableRights`). Choisis pour ne pas
  grossir `DocumentsTab.tsx` (conflit limité avec la branche SD) ; `lint:overlaps` ne trouve aucun chevauchement. **À
  inscrire au registre par la coordination (CTRL-5) avant l'intégration** (demandé plus bas).
- `docs/guide/08-documents-modeles.md` : un paragraphe (avec sa mention d'état en italique, qui le précède).
- Essais : `tests/unit/mandat-doc-b2-livrables.test.ts`, `tests/integration/mandat-doc-b2-livrables.test.ts`,
  `tests/e2e/mandat-doc-b2-livrables.spec.ts`, `tests/fixtures/mandat-doc-b2/methode-livrables.ts` (dont
  `methodeDeuxDocuments`, copie d'essai à deux types Document).

Aucun contrat changé, aucune migration, aucune bibliothèque nouvelle.

## Vérifications exécutées (Linux, 2026-12-07) — première livraison (commit `4a562ca6b`)

Les lignes M5 et « éditeur natif non ouvert » ci-dessous valent pour la première livraison ; la reprise les remplace (section suivante).

| Preuve | Commande | Résultat |
|---|---|---|
| U + I rouges sur la base | copie de `7a2401a84` (`git archive`) + les deux essais ; `flock … npx vitest run tests/unit/mandat-doc-b2-livrables.test.ts tests/integration/mandat-doc-b2-livrables.test.ts` | 9 échecs sur 9 (fonction absente) ; intégration non chargée (`create-deliverable-steps` absent) |
| E rouge sur la base | même copie, `flock … sh -c 'node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-doc-b2-livrables.spec.ts --trace off'` | 1 échec : « Créer un livrable… » introuvable |
| U + I verts | `flock … npx vitest run` des deux essais | 15 réussites (unitaire 9, intégration 6) |
| E vert + voisins | `flock … run-e2e.mjs mandat-doc-b2-livrables documents doc-b1-modeles documents-natif-pv bao13-modeles-livrables sm19-modele-document` (arbre de la branche) | 10 réussites |
| Voisins vitest | `flock … npx vitest run` sur 21 fichiers (documents, bao13-gardes, bao13-liaison, check-boundaries, onglets-projet-garde, b2-mots-modeles, a2-onglet-documents, sm19-ecrans-modele, bao14-*, documents-releve, b3/b4-reprise-ecrans, c2-procedure, a2-modele-exemple(-etapes), documents (intégration), bao13-bibliotheque, doc-b1-modeles, documents-natif) | 250 réussites |
| Types | `flock … npm run typecheck` | sans erreur |
| Gardes | `npm run lint:boundaries` ; `npm run lint:overlaps` ; `node docs/guide/verifier-guide.mjs` | conformes ; aucun chevauchement ; aucun message sur le guide 08 |
| Mutations vitest (rouge puis restauré) | M1 saisie humaine reliée au projet ; M2 liste à moitié reliée ; M3 lien existant remplacé ; M4 copie sans méthode modifiée ; M5 publication malgré les manques ; M6 droits ignorés | 1, 1, 2, 1, 1, 1 échecs ; restaurées, 15 réussites |
| Mutations e2e (copie de l'arbre) | `aria-labelledby` retiré ; éditeur natif non ouvert après génération | rouge (attribut vide) ; rouge (`native-editor` introuvable) |

Panne : donnée manquante (note de cadrage : arrêt nommé, rien publié ni généré, relance sans doublon) ; copie d'un autre usage
jamais modifiée ; droits manquants (arrêt avant écriture). Accès limité (espace d'équipe, intégration) : un compte qui ne lit
pas les décisions réutilise la copie prête mais la génération est refusée (`generation_unread`), message sans la décision
cachée, aucune version écrite ; un compte sans écriture ne crée aucune copie. Suite complète non rejouée.

## Reprise après relecture indépendante (2026-12-07)

Réponse point par point. « Appliqué » : changement fait, essai rouge d'abord sur l'état relu (`4a562ca6b`) quand c'était un
défaut, mutation rougie sinon. « Refusé » : dit pourquoi.

| Point de la relecture | Suite | Preuve |
|---|---|---|
| L2.3-a ne peut pas être déclarée couverte | **appliqué** : statut en tête, L2.3-a « non couverte », 1 livrable sur 3 | ce document |
| Arrêt prévisible mais avec écriture (copie non publiée, à moitié reliée) | **appliqué** (voie « ne rien écrire quand il reste des manques ») : correspondances calculées d'avance par lectures (`documents.getTemplate` ou `documents.library`) + `proposeDeliverableBindings` ; aucun `addFromLibrary`/`associateTemplate`/`setBindings` à l'arrêt ; phrase « Ajoutez-le depuis « Modèles de documents » … » ; copie existante de la personne : liens intacts. La préversion sur la carte avant le clic n'est pas faite (le clic dit la même chose, sans écrire) | rouge sur `4a562ca6b` : I « note de cadrage … rien écrit » (`templateId` non nul) et I « copie déjà associée … ses liens inchangés » (7 liens au lieu de 1) ; E « Rien n’a été écrit ni généré » (ancienne phrase reçue) ; verts après ; mutation « arrêt d'avance retiré » → 1 échec I |
| R1 (filtre `typeKey`) sans essai | **appliqué** : I « méthode à deux types Document » (`methodeDeuxDocuments`, API réelle) | mutation R1 → 1 échec |
| R9 (filtre `!archived`) sans essai | **appliqué en partie, constat corrigé** : la mutation survivait parce qu'elle est **équivalente de bout en bout** : `documents.listTemplates` sans option écarte déjà les modèles archivés (`src/backend/modules/documents/service.ts:1314`) ; une copie archivée n'était donc jamais reprise. Ajouts : I « copie archivée … nouvelle copie » (comportement réel, API) et U « liste reçue qui contient une copie archivée » (garde de l'enchaînement, appel injecté) | mutation R9 → 1 échec U (I reste vert, comme attendu) |
| R14 (garde `HUMAN_SLOTS` réduite à `project.*`) | **appliqué** : U « titre du type Document renommé « Signataires » » (`doc.title`) : jamais relié, reste à relier. Constat : la partie `generation.*` n'est pas atteignable par le nom avec le catalogue actuel (clés `date`, `author`, `version` ; libellés « Date de génération », « Auteur de la génération », « Numéro de version du document » : aucun n'a le nom d'une saisie humaine) ; la garde la couvre quand même | mutation R14 → 1 échec U |
| Droits non essayés à l'écran ; phrase « modèle d'exemple » dans le cas « partial » | **appliqué** : `deliverableRights` (règle `exampleModelRights` réutilisée, phrase « selon l'élément » propre au geste) ; E « équipe : compte sans droit d'écrire les modèles » : phrase des droits à l'écran, aucun modèle écrit, aucun refus d'écriture de modèle au Journal | U droits : rouge sur `4a562ca6b` (fonction absente), mutation « phrase partial non adaptée » → 1 échec ; mutation écran `writeRefusal: null` → E rouge (refus du noyau « Opération refusée : … » reçu) |
| Fichiers hors attribution | **appliqué** : dits dans « Fichiers » ; inscription au registre demandée ci-dessous | — |
| Seconde copie de l'ouverture (`CreatedDeliverableEditor`) ; deux éditeurs natifs possibles | **appliqué** : `CreatedDeliverableEditor` retiré ; après génération, phrase « … est généré … cliquez « Modifier dans Project OS » » et l'éditeur unique de `DocumentView` | E : `native-editor` compté 1 après le clic sur `document-native` |
| Restitution sans UC | **appliqué** : UC-23, UC-24, UC-25, UC-26 en tête | ce document |

Constat hors tranche (base `7a2401a84`, non corrigé) : dans un espace d'équipe, ouvrir l'onglet **Documents** avec un compte
qui lit tout sans écrire inscrit un refus `documents.syncExternal` au Journal (relevé automatique des fichiers modifiés,
`DocumentsTab.tsx` `sync`, garde `writable` = projet actif seulement, sans lecture du droit). Vu par l'e2e d'équipe ; l'essai
l'écarte nommément. Correction proposée (hors de ce geste, à confier) : lire le droit sans trace (`permissionFor`) avant
`syncExternalChanges`.

### Vérifications de la reprise (Linux, 2026-12-07)

| Preuve | Commande | Résultat |
|---|---|---|
| U + I rouges sur `4a562ca6b` | copie `git archive HEAD` + essais nouveaux ; `flock …/verrou-vitest.lock npx vitest run tests/integration/mandat-doc-b2-livrables.test.ts tests/unit/mandat-doc-b2-livrables.test.ts` | 3 échecs (droits ; note de cadrage écrit une copie ; liens de la personne complétés), 17 réussites |
| E rouge sur `4a562ca6b` | même copie, `flock …/verrou-e2e.lock sh -c 'node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-doc-b2-livrables.spec.ts --trace off'` | parcours principal rouge (ancienne phrase d'arrêt) ; parcours d'équipe vert (droits déjà transmis : il sert à tuer la mutation écran) |
| U + I verts | mêmes fichiers, arbre de la branche | 21 réussites (unitaire 13, intégration 8) |
| Mutations vitest (rouge puis restaurée) | R1, R9, R14, arrêt d'avance retiré, phrase « partial » non adaptée | 1 échec chacune ; restaurées |
| Mutation e2e (restaurée) | `writeRefusal: rights.data ?? null` → `writeRefusal: null` | rouge |
| E vert + voisins | `flock …/verrou-e2e.lock sh -c 'node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-doc-b2-livrables.spec.ts tests/e2e/documents.spec.ts tests/e2e/doc-b1-modeles.spec.ts tests/e2e/documents-natif-pv.spec.ts tests/e2e/bao13-modeles-livrables.spec.ts tests/e2e/sm19-modele-document.spec.ts tests/e2e/a2-documents-premier-projet.spec.ts tests/e2e/documents-exemple.spec.ts --trace off'` | 18 réussites |
| Voisins vitest | `flock …/verrou-vitest.lock npx vitest run` sur 25 fichiers (les 21 de la première livraison + unit-web bao14-proces-verbal, bao14-onglet, sm17-ecrans-documents, intégration a2-modele-exemple, documents-releve-projet) | 302 réussites |
| Types, gardes | `flock …/verrou-vitest.lock npm run typecheck` ; `npm run lint:boundaries` ; `npm run lint:overlaps` | sans erreur ; conformes ; aucun chevauchement |

Panne couverte : donnée manquante (arrêt nommé sans écriture), copie d'un autre usage (sans méthode, autre type, archivée),
droits manquants (arrêt avant écriture, à l'écran en équipe). Accès limité : intégration (génération refusée sans écrire,
compte sans écriture) et e2e d'équipe. Suite complète non rejouée.

## Passage demandé (fichier non attribué, non touché) et points ouverts

- **Registre (CTRL-5)** : inscrire à doc-b2 `src/renderer/features/documents/CreateDeliverableDialog.tsx` et
  `src/renderer/features/documents/create-deliverable-steps.ts` (nouveaux, hors attribution) avant l'intégration.
- **`DocumentView.tsx`** (fichier de Doc-C) : une prop facultative, par exemple `openNative?: boolean`, qui ouvre au montage
  son propre `NativeEditor` (`setNative({ documentId })` initial) ; `DocumentsTab` la passerait pour le document tout juste
  généré par « Créer ce livrable ». Retire le clic « Modifier dans Project OS » sans seconde copie de l'ouverture.
- **`DocumentsTab.tsx`, relevé automatique** : refus `documents.syncExternal` inscrit pour un compte en lecture (constat
  ci-dessus, présent sur la base).

- **Source « à rédiger dans le document »** (`src/core/documents/sources.ts`, propriété d'une autre tranche ou de la
  coordination) : sans elle, les sections libres de la note de cadrage et les champs du PV de mise en production ne peuvent
  être publiés sur les méthodes fournies. Proposition : un chemin `redaction.texte` (libellé « À rédiger dans le document »,
  groupe « Rédaction ») ajouté **à la fin** de `sourceCatalog().scalars`, accepté par `checkScalarSource` (aucune erreur) et
  résolu par `resolveScalar` en `absent('À rédiger dans Project OS', 'Rédaction')`, jamais une valeur ; `autoBind` ne le
  relie jamais (nom non comparable à un emplacement). `proposeDeliverableBindings` relierait alors chaque emplacement
  restant non « saisi par une personne » à cette source, et les emplacements saisis par une personne aussi (ils restent
  « [Valeur absente : …] », complétés dans l'éditeur natif). Contrat : aucun changement de type (`SourcePath` est une chaîne) ;
  `docs/CONTRACTS.md` § 8 : « sources des documents : ajout de `redaction.texte` (toujours absente) ».
- Windows et Word réel : non vérifiés (Q12).
- Rien n'est intégré au produit assemblé.
