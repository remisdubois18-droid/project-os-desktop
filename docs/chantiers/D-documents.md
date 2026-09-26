# Chantier D — Documents : modèles, génération, versions, divergences

- **Branche** : `claude/chantier-d-documents` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-23, UC-24, UC-25, UC-26, UC-27, UC-28 ; étape « document » du parcours transversal 1
- **Dépend de** (lecture seule) : objets et workflows du noyau (`items.*`), méthodes (`methods.*`), fichiers de
  l'espace (`files/`), `shell.openPath` (restreint à l'espace), utilitaire ZIP partagé `src/backend/util/zip.ts`

## Principes (décidés par la coordination)

- **Un document géré est un objet** d'un type de trait `document` : même identifiant dans les listes, l'historique,
  le cockpit ; son **statut documentaire est le workflow du type** (ex. Brouillon → À valider → Validé), configuré dans
  la méthode et jamais codé. Le module stocke les compléments : versions de fichier, modèle d'origine, correspondances.
- **Aucun format propriétaire imposé aux données** (UC-23) : les données restent dans l'espace ; le format des modèles
  est une **hypothèse réversible** : DOCX d'abord (arbitrage A4 ouvert), derrière une interface d'adaptateur permettant
  d'ajouter d'autres formats (ODT, Markdown…).
- **Rien n'est inventé** (UC-25) : une valeur absente est signalée dans le document et dans le compte rendu de
  génération ; **aucune correction silencieuse** (UC-28) : une divergence est présentée avec sa provenance, l'humain
  choisit (mettre à jour la donnée par le noyau, ou régénérer le document).
- Une **version validée reste consultable** ; une nouvelle version ne remplace jamais l'ancienne (UC-27).

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/documents.ts` (méthodes `documents.*`)
- `src/core/documents/**` (logique pure : chemins de données, correspondances, validation, rendu du contenu)
- `src/backend/modules/documents/**` (tables `document_*`, fichiers sous `files/documents/`)
- `src/renderer/features/documents/**`
- `tests/unit/documents*.test.ts`, `tests/integration/documents*.test.ts`, `tests/e2e/documents.spec.ts`,
  modèles de test sous `tests/fixtures/documents/`
- `docs/chantiers/D-documents.md`
- `package.json` / `package-lock.json` uniquement pour une bibliothèque DOCX **après revue de licence consignée**
  (licence permissive ; préférer l'utilitaire ZIP partagé et un traitement XML maîtrisé si c'est raisonnable)

## Résultats attendus

1. **Modèles** (UC-23) : importer un fichier modèle, le prévisualiser (liste des emplacements détectés, rendu avec des
   données d'exemple), le versionner (versions immuables), le rattacher à une méthode et à un type de document
   (tables du module ; pas de modification du contrat de méthode : demande au coordinateur si nécessaire).
2. **Correspondances** (UC-24) : chaque emplacement du modèle est relié explicitement à une donnée (projet, champ de
   projet, champ de l'objet document, liste d'objets d'un type : tableau d'actions, de décisions…). Validation :
   un champ supprimé ou renommé dans une version de méthode est **détecté avant publication** du modèle et signalé
   pour la migration de méthode (`documents.validateBindings`).
3. **Génération** (UC-25) : document prérempli depuis les données de référence ; valeurs absentes signalées (dans le
   document et dans un rapport), jamais inventées ; nouvelle version du document.
4. **Ouverture** (UC-26) : ouvrir la version avec l'éditeur du poste (`shell.openPath`) ; au retour, détecter la
   modification (empreinte) et l'enregistrer comme nouvelle version (source « modifiée hors application »).
5. **Statut, version, recherche, archivage** (UC-27) : statut par le workflow du noyau ; historique des versions ;
   recherche (titre, statut, texte du document) ; archivage.
6. **Divergences** (UC-28) : relire les valeurs d'un document (les emplacements doivent donc rester repérables après
   génération, ex. contrôles de contenu balisés) et présenter les écarts avec la donnée de référence et leur provenance.
7. **Onglet « Documents »** du projet (si la méthode a un type de trait `document`) et section d'espace pour les
   modèles si utile.

## Critères de validation

- Unitaires : résolution des chemins de données, validation des correspondances (champ supprimé/renommé), rendu,
  relecture et comparaison.
- Intégration : modèle → correspondances → génération (valeur absente signalée) → modification externe simulée
  (fichier réécrit) → nouvelle version détectée → divergence détectée → versions précédentes intactes ; persistance
  après réouverture.
- e2e `documents.spec.ts` : méthode de test avec un type « Note » (trait `document`) créée par l'API ; importer un
  modèle DOCX (dialogue simulé) → générer pour un projet → le document apparaît avec son statut et sa version →
  simuler une modification externe → nouvelle version et divergence affichées → changer le statut par le workflow →
  fermer/relancer : tout est conservé.
- Le DOCX généré s'ouvre sans erreur (vérifier au minimum la structure ZIP/XML et relire le texte généré).
- `npm run verify` et `npm run licenses` verts.

## Demandes au coordinateur

(vide)

## Journal

- 2026-09-26 — fiche créée par la coordination.
- 2026-09-26 — **Étape 1 (backend + logique pure)**. Base vérifiée verte (`npm run verify` : 10 e2e). Fait : contrat
  `documents.*` (23 méthodes), logique pure `src/core/documents/` (analyseur XML maîtrisé, emplacements `{{nom}}` /
  `{{liste.colonne}}` reconstitués sur des runs découpés, rendu en contrôles de contenu balisés `pos:…`, relecture,
  sources de données, validation des correspondances avec suggestion de renommage, conversions), adaptateur DOCX sur
  l'utilitaire ZIP partagé, migration `documents.0001_init`, service complet. Vérifié : `npx vitest run
  tests/unit/documents.test.ts tests/integration/documents.test.ts` → 15 + 12 tests verts ; relecture indépendante de
  4 DOCX générés (modèle construit et modèle issu d'un paquet Word réel, avant et après modification) par python-docx
  1.2 + lxml (outil local non distribué) : ZIP intègre, XML bien formé, contrôles relus. LibreOffice est présent dans
  le conteneur mais refuse de charger tout fichier (« source file could not be loaded ») : non utilisé.
  Reste : interface (section Modèles, onglet Documents), e2e, documentation.
