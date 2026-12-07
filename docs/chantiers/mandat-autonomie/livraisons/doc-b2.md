# Livraison doc-b2 — Doc-B2 : « Créer ce livrable » depuis le projet (L2.3-a, L2.3-l)

Branche `claude/mandat-doc-b2`, base `7a2401a84`. Mandat D-288, Lot 2 · vague 2. Données fictives seulement.
Statut : **partiel** — le geste est livré et vérifié sous Linux (application construite) ; sur les méthodes fournies, la
note de cadrage et le procès-verbal de mise en production s'arrêtent honnêtement (sections sans donnée de même nom) tant
qu'une source « à rédiger » n'existe pas (passage décrit plus bas, fichier non attribué).

## Ce que le chef de projet peut faire (résultat vérifié, Linux, application construite)

1. Projet → onglet **Documents** → **Créer un livrable…** : trois livrables (note de cadrage, relevé de décisions,
   procès-verbal de mise en production), chacun avec **Créer ce livrable**. Le procès-verbal de recette reste créé depuis
   l'onglet Recette (listes limitées à la campagne).
2. **Créer ce livrable** prépare la copie du modèle fourni pour la méthode du projet, avec les appels existants seulement
   (`documents.listTemplates`, `addFromLibrary`, `associateTemplate`, `setBindings`, `publishTemplateVersion`) :
   - copie déjà prête (publiée, même méthode, type Document du projet) : réutilisée, **rien n'est écrit** ;
   - copie de cette méthode non publiée : reprise là où elle s'est arrêtée (jamais un doublon) ;
   - copie sans méthode ou d'une autre méthode : **jamais modifiée** (autre usage) ; une nouvelle copie est préparée ;
   - liens proposés par la **liaison par le nom déjà en place** (`autoBind`) : valeurs simples, puis type de la liste
     (nom de la liste = libellé pluriel du type, ex. `decisions` → « Décisions ») et chacune de ses colonnes (clé ou
     libellé de l'attribut ou du champ) ; un lien déjà enregistré par la personne n'est **jamais remplacé** ; une liste
     n'est reliée que si toutes ses colonnes le sont ; filtre « tous » ;
   - `decision`, `date_decision`, `signataires`, `reserves` (saisis par une personne) ne sont reliés qu'à un champ du
     document (`doc.fields.*`), jamais au projet ni à la génération.
3. Tout est relié → publication, puis la fenêtre existante **Générer un document** s'ouvre sur ce modèle (liste non
   modifiable), titre proposé « Relevé de décisions », etc. Pour le PV de mise en production, l'avertissement
   « signataires » de la recette (`signatairesWarning`, `src/core/quality/proces-verbal.ts`, **réutilisé tel quel**, fichier
   non modifié) est dit sous le modèle.
4. Après **Générer**, le document est sélectionné et l'**éditeur natif** de Doc-A (`NativeEditor`, réutilisé tel quel) s'ouvre
   sous la page du document : « [Valeur absente : …] » signalé, **Modifier dans Project OS**, saisie, **Enregistrer comme
   version 2** ; export DOCX/PDF, retrouver une version : gestes de Doc-A inchangés.
5. Un emplacement sans donnée de même nom **arrête** le geste, nommé dans l'ordre du document : « … ces champs à remplir
   n'ont pas de donnée de même nom dans la méthode : contexte, besoin, … Rien n'a été généré et aucune valeur n'a été
   inventée. Reliez-les dans « Modèles de documents » (ou ajoutez au type Document des champs de même nom dans « Méthodes »,
   sur une copie de la méthode), puis relancez « Créer ce livrable ». » Les liens trouvés sont enregistrés sur la copie
   (rien perdu), rien n'est publié ni généré.
6. Droits : lus **sans trace** avant toute écriture (`exampleModelRights`, réutilisé) ; sans droit d'écrire les modèles et
   sans copie prête, arrêt avant tout appel d'écriture ; la génération garde ses refus (lecture des listes).

Correctif d'accessibilité : la liste **Modèle** de `GenerateDialog` porte `aria-labelledby="documents-generate-template-label"`
(nom explicite par le libellé rendu, comme les autres champs de `FormField`, MC73-P-2). Constat : le moteur de noms de
Playwright donnait déjà « Modèle » par le rôle ; c'est la liaison explicite qui est vérifiée (e2e, mutation rouge).

### Portée par livrable et par méthode (calculée sur les 36 méthodes fournies, essai unitaire)

| Livrable | Méthodes fournies | Méthode adaptée (champs du document de même nom) |
|---|---|---|
| Relevé de décisions | complet partout où le projet a `chef_projet` (ex. Services, Hybride, Cycle en V) ; s'arrête sur `chef_projet` sinon (Agile, Flux…) | complet |
| Note de cadrage | s'arrête : sections libres (contexte, besoin, exclusions, parties prenantes, contraintes, hypothèses, jalons, moyens, organisation, décisions attendues, critères de réussite ; objectifs et périmètre selon la méthode) | complet si le type Document porte ces champs |
| PV de mise en production | s'arrête : objet, version, fenêtre, participants, retour arrière, réserves, décision, date, signataires, réserves suivies | complet (vérifié : copie d'essai de Services 2.2.0) |

## Choix de la session, à confirmer

1. **Correspondances fournies** : aucune source figée vers une méthode dans `library-deliverables.ts` ; seulement la liste
   des livrables proposés, les emplacements « saisis par une personne » et la proposition par la liaison par le nom
   (choix prudent demandé). Réversible.
2. **Arrêt plutôt que lien approximatif** : aucun emplacement libre n'est relié à un champ voisin (ex. « Description » du
   document) pour atteindre la publication : ce serait dupliquer une valeur ou l'inventer.
3. **Filtre « tous »** pour les listes (relevé : toutes les décisions, comme Doc-B1 ; note de cadrage : tous les risques).
4. **Copie sans méthode jamais touchée** ; la copie préparée garde le nom du modèle fourni (« … (modèle générique) »),
   comme « Ajouter à mes modèles ».
5. Liens partiels **enregistrés** sur la copie à l'arrêt (la personne finit dans « Modèles de documents »).
6. Éditeur natif ouvert sous la page du document (composant existant), en lecture ; la personne clique **Modifier dans
   Project OS** (aucun changement de `NativeEditor.tsx` ni de `DocumentView.tsx`, fichiers d'autres tranches).
7. Plusieurs types Document dans la méthode : une liste « Type de document » est proposée (premier par défaut).

## Fichiers

- `src/core/documents/library-deliverables.ts` (ajout) : `PROJECT_DELIVERABLES`, `HUMAN_SLOTS`, `proposeDeliverableBindings`.
  Catalogue `DELIVERABLE_TEMPLATES` **inchangé** (aucun modèle, aucune version, aucun emplacement modifié).
- `src/renderer/features/documents/DocumentsTab.tsx` : point d'entrée seulement (bouton, états, dialogue, éditeur).
- `src/renderer/features/documents/GenerateDialog.tsx` : `aria-labelledby`, prop facultative `initialTitle`, avertissement
  « signataires » pour une copie de `generique.pv_mep`.
- Nouveaux : `src/renderer/features/documents/CreateDeliverableDialog.tsx`, `src/renderer/features/documents/create-deliverable-steps.ts`.
- `docs/guide/08-documents-modeles.md` : un paragraphe (avec sa mention d'état en italique, qui le précède).
- Essais : `tests/unit/mandat-doc-b2-livrables.test.ts`, `tests/integration/mandat-doc-b2-livrables.test.ts`,
  `tests/e2e/mandat-doc-b2-livrables.spec.ts`, `tests/fixtures/mandat-doc-b2/methode-livrables.ts`.

Aucun contrat changé, aucune migration, aucune bibliothèque nouvelle.

## Vérifications exécutées (Linux, 2026-12-07)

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

## Passage demandé (fichier non attribué, non touché) et points ouverts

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
