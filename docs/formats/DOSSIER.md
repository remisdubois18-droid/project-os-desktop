# Format du dossier d'un projet — `project-os/project-dossier` v1

À l'écran, ce fichier s'appelle **archive du projet**. Le format, l'extension `.posdossier` et le nom proposé (`…-dossier`) ne changent pas.

Mandat D-288, tranche s36a1 (ligne S36-a ; UC-03, UC-22, UC-27, UC-37). Décisions du propriétaire : **D-302** (chiffré
par défaut, en clair au choix après un avertissement ; aucun format de chiffrement nouveau) et **D-303** (tout le projet,
partage compris ; sans le son, sans les transcriptions, sans les notes privées : aucune table propre au poste).

Produit par `backup.exportProjectDossier` (écran **Sauvegarde et restauration**, carte **Exporter une archive du
projet**). Code : `src/core/backup/dossier.ts` (pur : noms, index, LISEZMOI, journal) et
`src/backend/modules/backup/project-dossier.ts` (collecte, pièces, écriture).

Un dossier **se lit** ; il ne se reprend pas dans Project OS (ce n'est pas un fichier du projet `.posprojet`).

Tranche **s36a2** (suite de S36-a) : pièces jointes des cartes et des réunions copiées (champ `attachments`, entrées
`cartes/` et `reunions/`), lien d'accès d'une réunion retenu (`DOSSIER_WITHHELD_COLUMNS`), et relecture dans Project OS
par `backup.verifyProjectDossier` (section « Relecture dans Project OS »). Ces ajouts gardent `formatVersion: 1` : un
dossier de s36a1 (sans `attachments`) se relit de la même façon.

## Enveloppe

| Forme | Fichier | Contenu |
|---|---|---|
| Chiffrée (par défaut) | `AAAAMMJJ-<projet>-dossier.posdossier` | enveloppe POSENC v1 (`docs/formats/POSENC.md`), `kind: "dossier"`, mot de passe choisi à l'export (scrypt, AES-256-GCM) ; le texte déchiffré est l'archive ZIP ci-dessous, octet pour octet |
| En clair (après avertissement) | `AAAAMMJJ-<projet>-dossier.zip` | archive ZIP standard (deflate ou stockée, noms UTF-8, ZIP64 au-delà de 4 Gio) |

Un nom `.posdossier`, `.posexport` ou `.posbackup` est refusé pour la forme en clair (il paraîtrait protégé) ; un nom `.zip`
est refusé pour la forme chiffrée (ce n'est pas une archive lisible par l'Explorateur). Le ZIP est
écrit en flux par `StreamZipWriter` (`backup/stream-zip.ts`) ; chiffré, il ne passe jamais en clair sur le disque
(`PosencSink`). La destination suit la règle commune des exports (`util/export-target.ts`, R-41) : hors de l'espace,
remplacement seulement s'il est confirmé, temporaire exclusif `*.project-os-tmp` puis renommage ; une annulation ou une
erreur ne laisse rien à la destination. Limite : après un arrêt brutal du processus, le temporaire peut rester (en clair
pour la forme en clair).

## Entrées de l'archive

| Entrée | Contenu |
|---|---|
| `documents/<dossier>/v<N><.ext>` | pièce de la version N d'un document, telle qu'enregistrée. `<dossier>` vient de la référence du document (`DOC-2`) : ASCII, 40 signes au plus, sans nom réservé de Windows (`CON` → `CON_`), distinct des autres sans tenir compte de la casse (`DOC-2`, `DOC-2-2`). `<.ext>` : extension d'origine en minuscules ASCII (10 signes au plus), sinon rien. Nom complet : 80 signes au plus. Le nom d'origine du fichier est dans l'index et dans `dossier.json`. Écrites en premier. |
| `cartes/<dossier>/pj<N><.ext>`, `reunions/<dossier>/pj<N><.ext>` | pièce jointe N d'une carte ou d'une réunion (s36a2), telle qu'enregistrée. `<dossier>` vient de la référence de la carte ou de la réunion (même règle que les documents, `documentFolders`) ; N : rang de la pièce jointe dans son élément (ordre d'ajout). Écrites après les pièces des documents. |
| `documents/<dossier>/v<N>.svg` | D-658 : dessin de la version N d'un schéma ou d'un tableau blanc (`v<N>.posschema`), écrit par `diagramSvg`, lisible dans un navigateur. Absent si le fichier n'est pas un schéma valide. |
| `journal.csv` | journal du projet : BOM UTF-8, séparateur `;`, fins de ligne Windows, une ligne par événement collecté, dans l'ordre. Colonnes : `N°`, `Date (UTC)`, `Auteur`, `Genre`, `Élément` (référence et titre de l'objet du projet, sinon vide), `Action` (libellé de l'écran Journal), `Changements`, `Données` (JSON), `Identifiant de l’élément`, `Code de l’action`. Produit depuis les événements **collectés** (citations neutralisées), jamais depuis le CSV brut du Journal. Une cellule qui commence par `=`, `+`, `-`, `@` est préfixée d'une apostrophe (`csvCell`). |
| `dossier.json` | données du projet, ci-dessous. |
| `index.html` | page lisible dans un navigateur, sans connexion : aucun script, politique de contenu `PRINT_CSP` (aucune ressource chargée), textes saisis échappés, liens relatifs vers les seules entrées de l'archive. Parties : projet, éléments par type (`dossier-elements.ts` : champs remplis en mots, contrainte et date limite ; corbeille comptée seulement), réunions (participants, ordre du jour, notes, dernier compte rendu publié), points d'avancement, analyses, communications et sondages (`dossier-tracking.ts`, D-657 ; un sondage anonyme n'y est que par sa synthèse), documents (dossier, versions, visas), pièces jointes, journal, ce qui manque. Seules les colonnes gardées par la collecte y paraissent. |
| `LISEZMOI.txt` | ce qu'est le dossier, comment l'ouvrir et vérifier une pièce, ce qu'il ne contient pas (fins de ligne Windows). |

## `dossier.json`

| Champ | Rôle |
|---|---|
| `format`, `formatVersion` | `project-os/project-dossier`, `1` |
| `generatedAt`, `generatedBy` | instant ISO (UTC) et personne qui a exporté (`{ id, name }`) |
| `appVersion` | version du logiciel |
| `encrypted` | forme choisie |
| `workspace` | `{ id, name }` de l'espace |
| `project` | `{ id, name, code, methodKey, methodVersion, status, relay }` ; `relay` : « prêté à … jusqu'au … », « donné à … », ou `null`. **Seule exception** à « aucune table propre au poste » : cette phrase vient de `project_relays` (table propre au poste, lue par `projectfile.relays`) ; seuls le sens du relais, le nom de l'autre personne et la date de fin sont repris, en texte |
| `method` | version de méthode épinglée par le projet : `{ key, version, definition }` (« project-os/method ») |
| `pieces` | une ligne par version de document : `{ documentId, versionId, version, fileName, entry, size, sha256, state }` ; `entry` est `null` si la pièce n'est pas dans l'archive ; `sha256` et `size` sont ceux de la version enregistrée. s36a2 : `archiveSha256`, présent pour une pièce copiée, est l'empreinte du contenu écrit dans l'archive (égale à `sha256` pour `copied`, autre pour `altered-copied`) |
| `attachments` | s36a2 : une ligne par pièce jointe : `{ kind, itemId, itemRef, attachmentId, fileName, entry, size, sha256, state }` ; `kind` : `card` (`card_files`) ou `meeting` (`meeting_attachments`) ; mêmes états et même `entry: null` que `pieces`. Absent d'un dossier de s36a1 |
| `drawings` | D-658 : une ligne par dessin de schéma : `{ versionId, version, fileName, entry, size, sha256 }`, contrôlée à la relecture. Absent d'une archive plus ancienne |
| `notCarried` | ce qui n'est pas repris, en nombres (voir plus bas) |
| `tables` | tables du projet `{ name, columns, rows }` (lignes en tableaux de valeurs), **même règle que le fichier du projet** : `collectProject` (`projectfile/select.ts`, F1A) |

États d'une pièce (`state`) :

| État | Sens | Dans l'archive |
|---|---|---|
| `copied` | empreinte lue pendant la copie égale à celle de la version enregistrée | oui |
| `altered-copied` | même taille, autre empreinte (vue à l'écriture) : « autre contenu que la version enregistrée, ne vaut pas preuve » | oui |
| `altered` | autre taille que la version enregistrée | non |
| `missing` | introuvable | non |
| `unverified` | lecture impossible (accès refusé, dossier partagé injoignable) ou lien / jonction sur le chemin, **jamais suivi** | non |

Chemin d'une pièce : `resolveDocumentPath` (dossier partagé de l'entreprise réglé sur ce poste compris). État relevé
sans suivre de lien (`lstatOrNull` sur chaque dossier du chemin, `fileStateOf` sur la pièce), comme le diagnostic des
pièces après restauration (x-b1). L'état est relevé une seconde fois juste avant la copie (ouverture sans suivre de lien là
où le système l'offre, `O_NOFOLLOW` ; taille relue sur le descripteur). Une pièce en panne avant sa copie ne fait jamais
refuser l'export. Limite : une pièce qui change ou devient illisible **pendant** sa propre copie (entrée déjà commencée dans
l'archive écrite en flux) fait échouer l'export, sans rien laisser, avec un message qui la nomme ; sous Windows, un lien
posé entre le relevé et la copie peut encore être suivi (pas d'`O_NOFOLLOW`) : la pièce serait alors « autre contenu »
si son empreinte diffère.

Les liens « Ouvrir la pièce » visent la pièce telle quelle : elle s'ouvre avec le logiciel du poste du tiers, hors de la
politique de contenu de l'index (une pièce HTML ou SVG garde ses propres scripts).

## Ce qui est repris, ce qui ne l'est pas

Repris : toutes les tables de portée projet déclarées par les modules (objets, liens internes, propositions, réunions et
leurs comptes rendus, commentaires, documents et **toutes** leurs versions, circuits de visa et visas, événements du
projet…), toutes les pièces des versions de documents, y compris celles du dossier partagé de l'entreprise, et
(s36a2) les fichiers des pièces jointes des cartes et des réunions.

Non repris (comptés dans `notCarried` et dans l'index, section « Ce qui n'est pas dans cette archive ») :

| Clé | Élément |
|---|---|
| `station:recordings`, `station:recording_captures` | enregistrements audio des réunions (tables propres au poste) |
| `station:recording_transcripts`, `station:recording_extractions`, `station:recording_excerpts` | transcriptions et extraits parlés (propres au poste) |
| `meeting_minutes_drafts` | brouillons de compte rendu qui reprennent du texte parlé (règle Q-1 de F1A) |
| `connector_mail_*` | messagerie du projet |
| `meeting_access_links` | liens d'accès des réunions retenus (valeurs non vides retirées) : colonne `meeting_details.access_link`, jamais reprise (voir « Colonnes retenues ») |
| `document_templates` | modèles de documents (portée de l'espace) : seul leur nom est cité |
| `links` | liens vers d'autres projets |
| `station:<table>` | autres données propres au poste liées au projet, chacune avec sa phrase (`notCarriedText`) ; ce qui resterait inconnu tient en une ligne |

Une proposition tirée d'un enregistrement garde une mention neutre à la place de la citation, jusque dans les événements
(règle de `collectProject`) : ni `dossier.json` ni `journal.csv` ni l'index ne la reproduisent.

**Notes de réunion privées (D-299).** La marque « privée » n'existe pas encore (tranche r3-avant). Une note privée n'entrera
jamais dans un dossier **si r3-avant range le texte de la note privée dans une table propre au poste** (la règle « aucune
table propre au poste » l'exclut alors sans changer ce code). Si seule la marque y était rangée et que le texte restait dans
une table de réunion reprise, il faudrait l'exclure dans `collectProject` (fichier du projet et dossier) ; un essai de garde est
à poser avec r3-avant.

## Lecture par un tiers

Forme en clair : « Extraire tout » (Windows), puis `index.html`. Vérification d'une pièce : `certutil -hashfile <pièce>
SHA256` (Windows) ou `sha256sum` (Linux), à comparer à l'empreinte de l'index ou de `dossier.json`. Forme chiffrée : un
outil qui suit `docs/formats/POSENC.md`, ou Project OS (« Ouvrir une archive de projet… », ci-dessous).

## Colonnes retenues (s36a2)

`DOSSIER_WITHHELD_COLUMNS` (`core/backup/dossier.ts`) nomme les colonnes **jamais** reprises, ni dans `dossier.json` ni
dans l'index : `meeting_details.access_link` (le lien d'accès d'une réunion peut porter un code ; colonne ajoutée par la
tranche r3-avant) ; `meeting_minutes.speakers` et `meeting_minutes_drafts.speakers` (liste cachée des intervenants du texte
parlé, gardée pour l'export anonymisé ; anon-v2, CH-362). La règle `withholdColumns` retire la colonne et ses valeurs après `collectProject` ; une colonne absente
de la base est ignorée, sans erreur. Le nombre de liens d'accès retirés est compté (`notCarried.meeting_access_links`) et
dit dans « Ce qui n'est pas dans cette archive » ; la liste des intervenants n'est pas comptée. Les notes privées (D-299) restent exclues par la règle « aucune table propre au
poste ».

## Relecture dans Project OS (s36a2)

`backup.verifyProjectDossier { path, password?, output?, destination?, overwrite? }`, appelable **sans espace ouvert** (écran **Sauvegarde et
restauration**, carte **Ouvrir une archive de projet**) :

1. Le fichier lu n'est jamais un lien (refusé). Enveloppe POSENC : seul le genre `dossier` est lu, avec son mot de passe
   (aide existante `PosencReader`) ; un mot de passe faux est refusé avant toute écriture. Sans enveloppe : archive ZIP en
   clair.
2. Les entrées de dossier (nom finissant par `/`, ajoutées par un outil qui recompresse) sont ignorées ; deux noms qui se
   confondent sans tenir compte de la casse font refuser l'archive (rien d'écrit). `dossier.json` est lu par
   `readDossierManifest` : format, version connue, `pieces` exigé (`attachments` facultatif), chaque pièce avec une
   empreinte SHA-256 et un nom d'entrée conforme (`isDossierEntryName`). Une entrée hors de la règle des noms n'est jamais
   extraite : elle est comptée comme inattendue.
3. Chaque pièce attendue (`entry` non nul) est lue en flux et son empreinte comparée à celle de `dossier.json`
   (`checkDossierPieces`), soit `archiveSha256` (ou `sha256` pour un dossier de s36a1) : **conforme**, **altérée** (autre empreinte, ou somme de contrôle ou taille fausse dans
   l'archive), **manquante** (entrée absente). Les pièces déjà absentes à l'export (`entry: null`) sont comptées à part ;
   une entrée ni fixe ni attendue est comptée (`unexpected`) et jamais extraite.
4. Bornes, avant toute lecture ou écriture (`dossierSizeRefusal`) : `dossier.json` au plus 64 Mo ; total déclaré (entrées
   fixes et pièces) au plus la borne des sauvegardes (`BACKUP_MAX_TOTAL_BYTES`) ; place libre (`freeSpace`, règle de la
   restauration) pour la copie plus 16 Mo. Une pièce dont la taille déclarée par l'archive diffère de celle de
   `dossier.json` est altérée sans être lue. La copie `.zip` est refusée pour une archive qui porte des entrées hors de sa
   structure, et par-dessus le fichier lu.
5. Sortie au choix (`output` et `destination` au premier niveau, jamais captés) : `output: 'directory'` (dossier inexistant
   ou vide ; entrées fixes et pièces attendues extraites dans un temporaire exclusif `<destination>.<aléa>.project-os-tmp`,
   renommé à la fin) ou `output: 'zip'` avec `overwrite?` (dossier chiffré seulement : le texte déchiffré, octet pour octet,
   écrit par la règle commune
   des exports). Destination hors de tout espace : l'espace ouvert, et tout dossier qui porte un manifeste d'espace
   (`project-os-workspace.json`) sur son chemin réel. Jamais un lien suivi ; rien de partiel en cas d'erreur ou
   d'annulation.

Limites : `dossier.json` n'est pas signé ; l'empreinte prouve qu'une pièce n'a pas changé depuis l'export, pas l'origine
du dossier (une personne qui récrit à la fois une pièce et `dossier.json` n'est pas détectée). `index.html`,
`journal.csv` et `LISEZMOI.txt` ne portent pas d'empreinte. Après un arrêt brutal, le temporaire (en clair) peut rester.

À qualifier sous Windows (Q12) : Explorateur (« Extraire tout », noms, ZIP64, descripteurs de données), chemins longs,
ouverture d'`index.html` et des pièces dans Edge et Office, `certutil`.

## Limites connues

- Un lien posé sur le chemin d'une pièce entre son dernier relevé (ouverture d'essai avec `O_NOFOLLOW`) et son ouverture par
  `StreamZipWriter` (par le chemin) serait suivi ; sous Windows, `O_NOFOLLOW` n'existe pas. La pièce serait marquée « autre
  contenu » si son empreinte diffère.
- Sous Windows, un nom terminé par un point ou une espace (« dossier.posdossier. ») échappe au refus d'une extension chiffrée
  pour la forme en clair, puis le système retire ce point : même limite que l'export des données (`backup.exportData`).

