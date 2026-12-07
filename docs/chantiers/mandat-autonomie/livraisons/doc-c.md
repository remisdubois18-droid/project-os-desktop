# Livraison — tranche Doc-C (D-288, lot 2, vague 2) : copie à l'identique de toute version, commentaires sur la page du document

Branche `claude/mandat-doc-c`, base `7a2401a84`. Lignes du registre visées : **L2.3-j**, **L2.3-h**.
Statut : **livré sur la branche** (vérifié sous Linux, application construite) ; intégration sur le produit assemblé et passages de
la coordination à faire (voir « Passages demandés », aucun n'est bloquant : aucun essai figé n'est rouge du fait de la tranche).

## Ce que le chef de projet peut faire (résultat vérifié, Linux, application construite)

1. Page d'un document → tableau **Versions** → sur la ligne d'une version intacte : **Exporter une copie (.xlsx)…** (l'extension
   affichée est celle de la version : `.docx`, `.pptx`, `.pdf`, `.odt`…). La fenêtre propose « Titre vN.ext » ; la copie est écrite
   à l'emplacement choisi, **à l'identique** (mêmes octets, même empreinte que la version), sans programme tiers ; avis « Version N
   copiée à l'identique, sans programme tiers — chemin ». Jamais dans l'espace ; un fichier existant n'est remplacé qu'après
   confirmation (R-41 inchangée).
2. Présentation **générée** par Project OS (porteuse de repères invisibles) : la copie sort sans ses repères (D-255/D-256, règle
   existante `pptx-outbound`), avis « copiée sans ses repères invisibles (contenu inchangé) » ; la version de l'espace reste à
   l'octet. C'est le seul cas où la copie n'est pas l'octet près identique (`identical: false`, `markersRemoved: true`).
3. Page du document → bloc **Commentaires** : c'est le fil de la fiche du document (même stockage `comment.*`, aucun nouveau).
   Le champ **Rattacher le commentaire** propose « À propos de la version N » (dernière version par défaut), chaque version, ou
   « Au document en général » ; la mention est écrite en tête du texte (« À propos de la version 1 : … »). Le même commentaire
   apparaît dans **Fiche et statut**. Modifier, supprimer, mentions de personnes : inchangés (composant réutilisé).

## Portée validée par format et par opération

| Format de la version | Copie à l'identique (`original`) | Preuve |
|---|---|---|
| XLSX, DOCX, PPTX importés, PDF, ODT | octets identiques, empreinte égale | I (5 formats), E (XLSX, PPTX) |
| Présentation OOXML générée (repères) | copie sans repères, texte des valeurs gardé ; version intacte | I |
| Tout autre format (images, `.one`, `.vsdx`…) | même règle (aucun traitement par format) | non essayé un par un (règle générique) |
| Version altérée ou absente sur le disque | refus (`WORKSPACE_INVALID`, `NOT_FOUND`), rien n'est écrit | I, E (altérée) |
| Version sans extension | destination sans extension exigée | U (règle d'extension) |

U = unitaire (`tests/unit-web/mandat-doc-c.test.ts`), I = intégration (`tests/integration/mandat-doc-c.test.ts`, 6 essais),
E = e2e (`tests/e2e/mandat-doc-c.spec.ts`, 1 parcours, application construite, `PROJECT_OS_REQUIRE_ACCESS=1`).

## Fichiers

- `src/core/contracts/api/documents.ts` (ajout) : `NATIVE_EXPORT_FORMATS` gagne `original` ; résultat de `documents.exportNative`
  gagne `identical?` et `markersRemoved?` (facultatifs) ; commentaires du contrat.
- `src/core/documents/office-exports.ts` (ajout) : `identicalCopyExtension` — règle unique de l'extension d'une copie (écran et module).
- `src/backend/modules/documents/office-export.ts` (ajout) : `identicalVersionCopy` (octets relus, comparés à l'empreinte ;
  repères retirés d'une présentation par `withOutboundSource`), `exportVersionCopy` (format `original` : destination d'abord,
  `versionFile`, extension exigée, `writeExportFile`). Reprise après relecture : la copie d'un dessin dans son propre format
  (`exportOfficeFile`, `odg`→`odg` sans convertisseur) passe elle aussi par `identicalVersionCopy` au lieu d'un `readFileSync` à part.
- `src/backend/modules/documents/index.ts` : `exportNative` aiguille `original` vers `exportVersionCopy` ; la copie `docx` de Doc-A
  passe désormais par `identicalVersionCopy` (comportement inchangé, `identical: true` ajouté au résultat). Les trois copies à
  l'identique du module (`original`, `docx`, dessin dans son format) n'ont plus qu'une implémentation (voir « Reprise ») ; imports `readFileSync`/`createHash` devenus inutiles retirés.
- `src/renderer/features/documents/ExportOfficeAction.tsx` (ajout) : `ExportCopyAction`.
- `src/renderer/features/documents/DocumentView.tsx` : bouton par ligne de version intacte ; bloc `CardComments` avec les mentions.
- `src/renderer/features/projects/CardComments.tsx` (ajout) : `versionTopic`, `commentWithTopic`, paramètres facultatifs `topics`
  et `idScope` (absents : fiche d'une carte inchangée, aucun choix affiché, mêmes identifiants) ; attribut `data-comments-scope`
  (« fiche » par défaut) sur le bloc.
- `docs/guide/08-documents-modeles.md` : un paragraphe (copie, commentaires de la page).
- Essais nouveaux : `tests/integration/mandat-doc-c.test.ts`, `tests/e2e/mandat-doc-c.spec.ts`, `tests/unit-web/mandat-doc-c.test.ts`.
- `service.ts` (J2) et `NativeEditor.tsx` (Doc-H) : **non touchés**.

## Choix de la session, à confirmer

1. **Format `original` plutôt que `xlsx`/`pptx`/`pdf`** : `pdf` désigne déjà l'impression depuis les blocs (Doc-A) ; une copie d'une
   version PDF serait ambiguë. `original` = « dans l'extension de la version ». `docx` reste accepté tel quel (compatibilité).
2. **Extension exigée, pas complétée** : la destination doit porter l'extension de la version (`VALIDATION`, rien d'écrit) — comme
   `exportOfficeFile` ; l'écran la propose toujours. Permet de faire la vérification R-41 de la destination **avant** toute lecture.
3. **Commentaire rattaché à une version par une mention en tête du texte** (question de la cartographie L2.3-h) : aucun nouveau
   champ ni stockage (consigne « sans nouveau stockage ») ; la mention reste modifiable avec le texte. L'ancrage sur un passage
   ou une cellule reste hors tranche. Mention par défaut : la dernière version ; « Au document en général » possible.
4. **Lecture en mémoire** : la copie lit la version en entier (comme Doc-A et `exportOfficeFile`) ; une version très volumineuse
   (au-delà de quelques centaines de Mio) n'a pas été essayée.
5. Q1/Q2/Q12 (non répondues pour Q2, Q12) : aucune édition des fichiers reçus ; la copie ne transforme rien (hors repères décidés).

## Vérifications exécutées (Linux, 2026-12-07)

- Rouge d'abord, sur une copie de la base `7a2401a84` (scratchpad, mêmes essais) : intégration `mandat-doc-c.test.ts` **6 échecs
  sur 6** (« Paramètres invalides » : `original` inconnu du contrat) ; e2e `mandat-doc-c.spec.ts` construit sur la base : **échec**
  (aucun bouton « Exporter une copie de la version 1 »).
- Vert : intégration 6/6 ; e2e 1/1 (`PROJECT_OS_REQUIRE_ACCESS=1`) ; `npm run typecheck` sans erreur ; `npm run lint:boundaries`
  conforme ; `lint:overlaps --statique` : aucun chevauchement.
- Voisins : `documents-natif`, `fmt-pptx2-sortie`, `documents`, `documents-access`, `documents-export-r41`, `formats-office-export`,
  `d2b-commentaires-api`, `documents-portees`, `documents-export-pdf-print` et tout `tests/unit-web` (484 fichiers) : tous verts
  sauf `unit-web/sm26-ecrans-attendus` (1 essai), **rouge aussi sur la base** (texte d'un écran de méthode, sans lien). E2e voisins
  sur l'application construite : `documents-natif-pv` (2), `documents` (3), `d2b-kanban-commentaires-pieces` (4),
  `t10-commentaires` (1), `t10-recherche-globale` (5), `documents-xlsb` (1) avec `mandat-doc-c` : 16 + 1 verts.
- **Défaut trouvé par les e2e voisins et corrigé** : le fil affiché sur la page du document **et** dans la fiche ouverte par-dessus
  partageait les mêmes identifiants (`comment-new-<élément>`) : le champ de la fiche n'était plus trouvé par son libellé
  (`documents-natif-pv` rouge). Le bloc de la page porte désormais sa propre portée (`idScope="document"`,
  `comment-new-document-<élément>`, `data-comments-scope`) ; la fiche garde exactement ses identifiants (essai `bao21` inchangé,
  essai unit-web ajouté) ; le retour du focus après une modification vise le bon bloc.
- Mutations (une à la fois, l'essai rougit, puis restauration, arbre propre vérifié) : M1 extension non exigée ; M2 repères gardés ;
  M3 dernière version copiée au lieu de la version choisie ; M4 remplacement sans confirmation (intégration, 1 échec sur 6 chacune) ;
  M5 mention de version ignorée (unit-web). Le défaut d'identifiants ci-dessus a été prouvé rouge par l'e2e `documents-natif-pv`.
- Panne : fichier de version altéré (écran et API) puis absent → refus, rien n'est écrit ; destination dans l'espace, autre
  extension, fichier existant non confirmé → refus, rien d'écrit.
- Accès limité : un compte qui lit les actions du projet mais pas les notes n'obtient ni la copie (`FORBIDDEN`, aucun fichier) ni le
  fil de commentaires du document (`FORBIDDEN`) ; contrôle positif : il lit le fil d'une action ; un lecteur des notes obtient la
  copie et le fil (intégration ; e2e par l'API). Aucune règle d'accès nouvelle : celles du catalogue existant (`documents.exportNative`
  lecture du document, `comment.list` lecture de l'élément) — non mutées ici (fichiers non attribués).

## Reprise après relecture indépendante (2026-12-07)

Trois réserves, toutes jugées justes et appliquées (aucun bloquant).

1. **Rattachement du commentaire non protégé (L2.3-h)** : l'e2e ne publiait qu'avec la mention proposée par défaut. Ajout à
   `tests/e2e/mandat-doc-c.spec.ts` (étape 4 bis) : la présentation reçoit une seconde version (`documents.importVersion`,
   `objet-lie.pptx`) ; sur sa page, la personne choisit « À propos de la version 1 » (pas la dernière) puis « Au document en
   général » ; le texte publié est vérifié à l'identique (« À propos de la version 1 : … », puis le texte seul). Mutations,
   application construite : **MI** (`const chosen = topics[0] ?? null;`) → rouge (« À propos de la version 2 : … » reçu) ;
   **MI2** (`const chosen = topic ?? topics[0] ?? null;`, « en général » ignoré) → rouge. Code restauré : vert.
2. **Nom de fichier non utilisable non essayé pour `original`** : ajout au cas « destination (R-41) » de
   `tests/integration/mandat-doc-c.test.ts` : `CON.xlsx` et `a:b.xlsx` refusés (`VALIDATION`, « nom de fichier »), aucun fichier
   écrit (Linux accepterait les deux noms). Mutation **MB** (`checkFileName(target.path)` retiré de `exportVersionCopy`) → rouge
   (1 échec sur 6) ; chaque nom seul suffit à rougir (`a:b.xlsx` seul essayé aussi). Code restauré : vert.
3. **« Une seule implémentation » était exagéré** : `exportOfficeFile` gardait pour un dessin exporté dans son propre format un
   `readFileSync(v.path)` à part. Il passe désormais par `(await identicalVersionCopy(v, `Export ${format.label}`)).bytes`.
   Effet visible : aucun dans le cas normal (`versionFile` contrôlait déjà le fichier avant) ; seule nouveauté, un fichier modifié
   **entre** ce contrôle et la lecture est refusé (`WORKSPACE_INVALID`, rien n'est écrit) au lieu d'être exporté. Couvert par
   l'essai existant `formats-office-export` (« sans convertisseur : copie Draw identique possible ») ; la fenêtre de course
   elle-même n'est pas reproduite par un essai (limite).

Vérifications de la reprise (Linux) : `npm run typecheck` sans erreur ; `npm run lint:boundaries` conforme ; vitest
`mandat-doc-c` (intégration 6/6, unit-web), `formats-office-export`, `documents-natif`, `fmt-pptx2-sortie`,
`documents-export-r41`, `documents-xlsb`, `documents-xlsb-export-leftover` : 8 fichiers, 81/81 verts ; e2e (application
reconstruite, `PROJECT_OS_REQUIRE_ACCESS=1`) `mandat-doc-c` + `documents-natif-pv` : 3/3 verts.

## Passages demandés à la coordination (fichiers non attribués, non touchés)

1. `docs/CONTRACTS.md` § 8 : « 2026-12-07 | Module `documents` (MANDAT-AUTONOMIE, Doc-C, D-288) | `documents.exportNative` : format
   `original` ajouté (copie à l'identique d'une version de tout format, extension de la version exigée, repères d'une présentation
   générée retirés) ; résultat : `identical?`, `markersRemoved?` facultatifs | Additif ; aucune migration ».
2. `src/core/access/catalog.ts` l. 455 (facultatif, libellé seulement) : « Exporter un document sans programme tiers (DOCX, PDF) »
   → « Exporter un document sans programme tiers (copie à l’identique, DOCX, PDF) ». Aucun droit nouveau : même méthode, même
   lecture (`documents:view`).
3. `src/backend/modules/documents/service.ts` (J2, facultatif) : la branche `docx` de `nativeExport` ne fait plus que contrôler
   l'extension `.docx` puis rendre `versionFile` ; elle peut rester telle quelle (aucune seconde copie des octets).

## Limites

- Windows et Word/Excel/PowerPoint réels non essayés (Q12) : la copie étant à l'octet, l'ouverture dépend du fichier d'origine.
- Un commentaire ne s'ancre pas sur un passage ni une cellule (L2.3-h, hors tranche).
- La mention de version est du texte : si la personne la retire en modifiant le commentaire, le rattachement disparaît.
