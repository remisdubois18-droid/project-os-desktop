# Consigne de chantier — Fichiers et contenus reçus

Audit complet du 21/12/2026 (version 0.9.1, construction e1751fd). Chantier lancé par la coordination le 21/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `fichiers-recus` · vague 1
- Branche : `claude/audit2112-fichiers-recus`, partie de `main` à `e1751fd7b2b279fd21e278c6a09b4081e785f198`
- Modèle et effort : Opus, effort élevé. Niveau 2, effort élevé. Sécurité : fichiers venus de l'extérieur (méthodes, documents, PDF) et leur présentation comme « vérifiés ».
- But : Qu'un fichier reçu ne soit jamais présenté comme plus sûr qu'il ne l'est, et qu'il soit lu dans un cadre limité.

## Ordre de travail

1) STU-01 (majeur). 2) ATQ-01 à ATQ-04. 3) Note de conception SAP-06 puis code.

## Fichiers

Attribués à ce chantier :

- src/renderer/features/studio/PackDialogs.tsx : partie IMPORT (aperçu, badges, bandeaux). Le chantier « Studio : assistant, galerie et modèles » touche seulement la case de signature de l'EXPORT (STU-05).
- les modules d'import des fichiers de méthode (packs.ts, pack-import.ts)
- src/backend/modules/documents/docx.ts, origin-mark.ts, service-templates.ts, pptx-outbound.ts
- src/backend/util/zip.ts
- src/core/documents/program-files.ts, src/core/domain/card-notes.ts, src/renderer/components/open-received.ts
- src/backend/pdf-text-worker.ts, src/backend/util/pdf-text.ts, src/backend/util/node-process.ts, src/main/node-process-host.ts et le nouvel hôte de lecture

Partagés avec un autre chantier (zone limitée) :

- src/backend/modules/documents/conversions.ts appartient à Durcissement (FDP-05) : ne pas y toucher sans nécessité.

À ne pas modifier (autre chantier) :

- src/renderer/features/studio/DraftEditor.tsx et l'éditeur (Studio)

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à la révision `e1751fd7b2b279fd21e278c6a09b4081e785f198` (fusion de la demande 144). Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`).
- Avant de corriger un constat, **vérifie qu'il est toujours vrai** dans le code de `main` (il a pu être corrigé depuis le 21/12). S'il ne l'est plus, dis-le dans ton compte rendu avec la preuve.
- La « correction proposée » vient de l'expert de l'audit. C'est une piste, pas un ordre : garde-la si elle tient, adapte-la si le code montre mieux, et explique tout écart.
- **Ne tranche aucune décision du propriétaire.** Quand une correction contredit une décision écrite (`docs/decisions/D-*.md`, `docs/DECISIONS.md`) ou en demande une nouvelle, arrête-toi sur ce point : écris une proposition courte (deux options au plus, avec avantages et risques, en français simple) dans la demande de modification et pose la question au propriétaire dans cette conversation. Continue les autres points en attendant.
- Ne touche pas aux réglages de GitHub (protection de branche, alertes, secrets) : ce sont des gestes du propriétaire.
- **Fichiers** : ne modifie que les fichiers attribués à ton chantier (section « Fichiers »). Un fichier « partagé » se modifie seulement dans la zone indiquée, par des changements courts. Si tu dois sortir de ce périmètre, dis-le dans le compte rendu et garde le changement le plus petit possible.
- Données : aucune perte possible des données existantes. Toute évolution de format reste lisible pour les espaces et fichiers déjà créés (essai de compatibilité à l'appui).
- Aucun secret, mot de passe ou clé dans le code ni dans les essais (valeurs d'essai générées).
- Pas de `npm audit fix`.
- Essais : ajoute ou mets à jour les essais de chaque correction, puis lance au minimum `npm run check`. Pour un changement visible à l'écran, ajoute ou adapte un parcours `tests/e2e/` et lance-le dans l'application assemblée (`npm run build` puis `node scripts/run-e2e.mjs tests/e2e/<fichier>.spec.ts --trace off`, qui passe par un écran virtuel sous Linux). Une capture ou un essai simulé ne suffit pas.
- Changement visible par la personne qui utilise l'application : une ligne en français simple dans `docs/guide/NOUVEAUTES.md`, à la fin de la section « 0.9.1 — en préparation » (les conflits de cette section seront réglés à l'intégration).
- `docs/STATUS.md` : ne le modifie que si l'état d'un cas d'usage change.
- Relecture : avant de conclure, fais relire ton différentiel complet par un sous-agent Opus distinct, qui n'a pas écrit le code (règle de `CLAUDE.md` pour les niveaux 2 et 3 qui touchent aux données, à la sécurité ou à l'architecture). Corrige ce qu'il trouve de fondé.
- Livraison : pousse ta branche et ouvre **une demande de modification en brouillon** vers `main` (titre en français, corps qui suit le modèle du dépôt s'il existe). Ne la fusionne pas : l'intégration est faite par la coordination après relecture.
- Compte rendu final (dans la demande et dans cette conversation), en français simple, sans jargon : constats traités (avec la référence), fichiers modifiés, commandes de vérification lancées et leurs résultats, limites, décisions encore ouvertes, puis les trois lignes de `CLAUDE.md` (niveau, modèle et effort, vérifications).
- Le rapport d'audit complet : https://claude.ai/artifact/2YpPrhq5TbRyQP7FqBY8to (document « Audit complet de Project OS Desktop (version 0.9.1) »). Les textes utiles sont recopiés ci-dessous.

## Constats à traiter

### STU-01 — Un fichier de méthode retouché, non signé, s'importe comme « Nouvelle version » présentée comme vérifiée

- Gravité : Majeure · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : J'ai forgé un fichier avec la même clé qu'une méthode de l'espace, la version 2.0.0, un statut retiré et l'auteur « Direction des systèmes d'information ». J'ai recalculé le code de contrôle. L'aperçu affiche « code de contrôle vérifié » et l'auteur comme un fait. Le badge « Nouvelle version » est vert. Le bandeau « non signé » est en ton d'information. Après import, la carte affiche 2.0.0 « Version officielle de la DSI » et la fiche du projet propose la migration.
- Preuve relevée : Capture s5-01-import-fausse-version.png ; journal s5 : versions « 2.0.0 published imported » et « 1.0.0 published user ». Code : PackDialogs.tsx:143-144 (auteur et « code de contrôle vérifié » sans condition), :187 (badge « success » pour « absent »), :194 (bandeau d'alerte seulement si l'état vaut « unknown ») ; pack-import.ts:72-86 (identité absente ou copiée : version ajoutée).
- Correction proposée par l'expert : Dans PackDialogs.tsx : afficher « auteur déclaré, non vérifié » si le fichier n'est pas signé ; remplacer « code de contrôle vérifié » par « fichier intact depuis son export (ne prouve pas son origine) » ; passer le bandeau non signé et le badge « Nouvelle version d'une méthode existante » en ton d'alerte. Dans packs.ts : exiger une confirmation par saisie du nom quand un fichier non signé ajoute une version à une méthode existante. Afficher l'origine « importée de … » sur la carte et dans la fiche projet.
- Référentiel : ISO 9241-110 (conformité aux attentes, robustesse aux erreurs) ; Bastien et Scapin (protection contre les erreurs, signifiance des codes) ; bonne pratique : distinguer intégrité et authenticité.

### ATQ-01 — Une présentation de 3,6 Mo pousse la partie locale à 3,6 Go de mémoire à chaque aperçu ou export PDF

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Un fichier .pptx de 3,6 Mo déclare une partie [Content_Types].xml de 3,5 Gio. L'import l'accepte sans remarque. À chaque aperçu fidèle ou export PDF, la partie locale décompresse cette partie entière avant tout contrôle de taille global. La limite PACKAGE_EXPANDED_MAX_BYTES (200 Mio) n'est vérifiée qu'ensuite, pour les autres parties.
- Preuve relevée : Code : src/backend/modules/documents/pptx-outbound.ts:105 appelle zip.read(types) sans vérifier types.size ; src/backend/util/zip.ts:296 borne l'inflation par la taille déclarée (Math.max(1, entry.size)), sans plafond global. Essai direct (vitest, withOutboundSource) : refus au bout de 4 431 ms, pic mémoire de 89 792 Kio à 3 844 120 Kio. Application (sondes/atq-bombe.spec.ts, journal-bombe.txt) : import accepté en 46 ms ; documents.previewPdf refusé au bout de 2 459 ms ; « Utility:Project OS — partie locale » culmine à 3 610 Mio, puis reste vivant.
- Correction proposée par l'expert : 1) Dans markedParts, refuser si types.size dépasse 1 Mio avant zip.read. 2) Rendre obligatoire un paramètre maxBytes dans ZipReader.read, ou tenir un budget de décompression par lecteur (somme des tailles lues). 3) À l'import, refuser un paquet OOXML dont la somme des tailles déclarées dépasse PACKAGE_EXPANDED_MAX_BYTES, avec un message clair. 4) Ajouter ce fichier piégé aux essais automatiques.
- Référentiel : CWE-409 (traitement incorrect de données très compressées) ; OWASP ASVS 4.0.3 V12.1.2 et V12.1.3 ; OWASP Top 10 2021 A04

### ATQ-02 — Un modèle à macros reçu produit des documents marqués « créés ici », et le Studio l'ouvre sans marque ni avis

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Vérifie d'abord D-377, citée par la preuve.
- Constat : Un modèle .dotm reçu par courriel porte la zone 3. Son import demande bien la confirmation « Je connais l'origine ». Ensuite, chaque document .docm généré garde les macros du modèle mais reçoit la zone 0, comme un document créé sur le poste. L'origine du modèle n'est jamais enregistrée.
- Preuve relevée : src/backend/modules/documents/docx.ts:32-35 : les macros du modèle sont « conservées telles quelles dans le document produit ». src/backend/modules/documents/origin-mark.ts:36-40 : noteGeneratedOrigin donne la zone 0 à tout document généré. Aucune lecture de readZoneId dans src/backend/modules/documents/service-templates.ts (recherche grep vide). docs/decisions/D-377.md ne cite pas ce cas dans ses limites.
- Correction proposée par l'expert : 1) À l'import d'un modèle, enregistrer sa zone d'origine (par exemple une table template_origin_marks). 2) À la génération, donner au document la zone la plus haute entre le modèle et les sources. 3) Variante plus simple : retirer vbaProject.bin des documents générés, sauf demande explicite dans le Studio. 4) Compléter D-377 avec ce cas.
- Référentiel : CWE-693 (défaut de mécanisme de protection) ; OWASP ASVS 4.0.3 V12.2.1 ; OWASP Top 10 2021 A08

### ATQ-03 — Pièces jointes .chm, .iso acceptées et montrées dans l'explorateur sans marque Internet ni message visible

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : FIC-01
- Constat : Les pièces jointes de carte sont filtrées par une liste noire de programmes. Les types .chm et .iso passent ; .vhd, .xll, .rdp, .msix et .py passent aussi par déduction, car absents de PROGRAM_EXTENSIONS. Le bouton « Ouvrir » ouvre alors l'explorateur sur le fichier, sans message visible ni marque Zone.Identifier.
- Preuve relevée : Sonde sondes/atq-nom-inverse.spec.ts (journal-nom-inverse.txt) : « Compte-rendu‮fdp.chm », « Budget-2027‮xcod.docm » et « Note‮fdp.iso » acceptés ; « Plan‮gnp.hta » refusé comme programme. Clic sur « Ouvrir » du .chm : appel système « montrer …Compte-rendufdp.chm ». Capture nom-inverse-02-apres-ouvrir.png : aucun message 1,5 s après. Code : src/core/documents/program-files.ts (PROGRAM_EXTENSIONS sans .chm, .iso, .vhd, .xll, .rdp, .msix, .py) ; src/renderer/components/open-received.ts (branche showItemInFolder, retour 'shown') ; src/core/domain/card-notes.ts (isAttachable = !isProgramFile).
- Correction proposée par l'expert : 1) À l'ajout d'une pièce jointe, appliquer la même liste blanche que l'ouverture (DIRECT_OPEN_EXTENSIONS) ou étendre la liste noire (.chm, .iso, .img, .vhd, .vhdx, .xll, .rdp, .msix, .appx, .py, .pyw, .lnk, .url, .settingcontent-ms). 2) Écrire la zone 3 avant showItemInFolder. 3) Afficher une alerte visible : « Ce type de fichier peut lancer un programme. L'application ne l'ouvre pas. »
- Référentiel : CWE-434 (dépôt de fichier de type dangereux) ; OWASP ASVS 4.0.3 V12.2.1 et V12.5.2 ; OWASP Top 10 2021 A04

### ATQ-04 — Le lecteur de PDF lancé en tâche de fond garde tous les droits ; limite de mémoire ignorée, isEvalSupported actif

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : L'indexation lit automatiquement le texte des PDF joints. Le lecteur pdf.js tourne dans un processus utilitaire séparé, avec les droits complets de l'utilisateur. Sa limite mémoire de 512 Mio n'est pas appliquée dans l'application. L'option isEvalSupported de pdf.js reste à sa valeur par défaut.
- Preuve relevée : src/backend/util/pdf-text.ts:63-72 : execArgv ['--no-warnings', '--max-old-space-size=512'], environnement réduit, délai. src/backend/util/node-process.ts:12-15 : « un processus utilitaire d'Electron reçoit execArgv mais n'applique pas les options de Node (--permission, --max-old-space-size…) ». src/main/node-process-host.ts : utilityProcess.fork sans option de confinement. src/backend/pdf-text-worker.ts:39-46 : getDocument sans isEvalSupported:false. pdfjs-dist 6.5.438.
- Correction proposée par l'expert : 1) Passer isEvalSupported:false à getDocument (une ligne). 2) Surveiller la mémoire du processus et l'arrêter au-delà d'un seuil, puisque --max-old-space-size est ignoré. 3) À plus long terme, lancer les lecteurs de fichiers reçus sous un compte ou un conteneur restreint (AppContainer sous Windows).
- Référentiel : CWE-250 (exécution avec des droits inutiles) ; CWE-400 ; OWASP ASVS 4.0.3 V12.1.1 et V14.1

### SAP-06 — Fichiers reçus (PDF, OneNote, XLSB, transcription) lus dans des processus Node sans bac à sable

- Gravité : Moyenne · effort estimé : L · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Changement de la façon dont les fichiers sont lus (processus) : commence par une note de conception courte dans la demande (fenêtre cachée en bac à sable, sans réseau, octets passés par message). Code-la si elle ne contredit aucune décision ; sinon proposition.
- Constat : Le texte des PDF, l'export XLSB, le lecteur OneNote et la transcription tournent dans des processus Node d'Electron. Ces processus n'ont pas de bac à sable du système. L'environnement est réduit, mais le processus lit et écrit tout fichier du compte.
- Preuve relevée : node-process-host.ts:16-21 (utilityProcess.fork, sans bac à sable) ; util/pdf-text.ts:63-75 (environnement réduit à LANG, TZ, SystemRoot) ; pdf-text-worker.ts:39-46 (pdf.js sur le PDF reçu). L'hôte des extensions, lui, utilise une fenêtre en bac à sable (extension-host/host.ts:160-183).
- Correction proposée par l'expert : Lire le texte des PDF et des OneNote dans une fenêtre cachée en bac à sable, sur une session sans réseau, sur le modèle de print-host.ts et extension-host (pdf.js et WebAssembly fonctionnent dans une page). Passer les octets par message, jamais le chemin.
- Référentiel : OWASP ASVS 4.0.3 V12.4.2 et V12.1.3 ; guide d'hygiène informatique de l'ANSSI (cloisonnement)
