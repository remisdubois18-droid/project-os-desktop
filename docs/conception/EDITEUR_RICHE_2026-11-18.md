# Éditeur de texte riche (Lexical) — étude du 2026-11-18 (BAO-20)

**Statut** : étude seulement, à relire par l'orchestrateur avant toute construction. **Aucun fichier du produit n'est
modifié** : ni `src/`, ni `tests/`, ni `package.json`, ni le verrou. Les mesures ont été faites dans un dossier jetable
hors du dépôt (`$SP/lex/`, dossier temporaire de la session, voué à disparaître) ; chaque mesure donne sa commande et sa
sortie utile (annexe).

**Repères** : **[D]** décision confirmée (avec sa référence) ; **[V]** résultat vérifié dans cette session (lecture du
code à la tête `558fa07` de `claude/scr-integration`, ou commande en annexe) ; **[H]** hypothèse ; **[P]** proposition ;
**[O]** point ouvert (question au propriétaire ou demande à un autre chantier).

**Point de départ, non refait** : `docs/conception/BRIQUES_LIBRES_2026-11-18.md` § 2.4 (l. 139-154) et point juridique 5
(l. 222) : Lexical 0.53.0, MIT, 32 paquets (avec `@lexical/react`), +116 Kio, aucune violation axe, aucune requête réseau,
barre d'outils à écrire en français, 15 versions stables en 12 mois. **[D]** Choix du propriétaire : « Lexical »
(D-255, 2026-11-18). **[D]** Chantier d'étude (D-256).

---

## 0. En bref

- **[P] Premier emplacement : la description d'une carte** (`DescriptionField.tsx`, T7c), parce qu'elle a **déjà** des
  marques, une borne, un rendu sans HTML et des essais qui figent le voyage du texte. L'éditeur y remplace le `<textarea>`
  et sa barre de marques **sans changer ce qui est stocké**. Le compte rendu vient **après**, une fois tranché le format des
  sections publiées et la coordination faite avec PIL.
- **[P] Format de stockage : les marques de T7c, inchangées** (`**gras**`, `*italique*`, `## Titre`, `- puce`,
  `1. numéro`, paragraphes). Lexical n'est qu'une façon d'**écrire** ce texte. La décision P6 de T7 (D-109) reste donc
  entière. Le JSON de Lexical est écarté pour le stockage, pour des raisons mesurées : il est **11 fois plus gros**, il
  fusionne mal ligne à ligne, la recherche y trouve ses clés et l'anonymisation y rate les noms coupés. Le HTML assaini est
  écarté lui aussi : il contredit P6 et ajoute une surface d'attaque.
- **[V] Piège mesuré** : le convertisseur Markdown fourni par Lexical (`@lexical/markdown`) **ne rend pas** le texte T7c à
  l'identique. Il ajoute des barres obliques inverses (`\*`, `\_`, `` \` ``), écrit `&#60;` pour `<` dans son mode par
  défaut et lit `+ `, `* `, `# ` et `### ` alors que T7c les laisse en texte. **[P]** Il faut une conversion propre entre
  les blocs de `parseRichText` et les nœuds de Lexical, sans `@lexical/markdown`.
- **[V] Poids réel** : +92,5 Kio (JavaScript compressé) dans une construction **Vite 8.3.8** pour les cinq paquets
  nécessaires (`lexical`, `@lexical/react`, `rich-text`, `list`, `history`) plus `@lexical/markdown` et `@lexical/html`.
  Fermeture installée : **35 paquets, tous MIT**.
- **[O] Six questions au propriétaire** (§ 7), dont un retour éventuel sur P6 si un autre format ou d'autres marques
  sont voulus.

---

## 1. Inventaire des zones de saisie de texte long

**Méthode [V]** : `git grep -n '<textarea' -- src` donne 52 zones. Deux relevés de lecture ont été faits dans cette
session, l'un pour les projets, l'autre pour le reste. Leurs citations ont été contrôlées par sondage (`search/service.ts:209`,
`data-classes.ts:37`, `card-notes.ts:12`, `wordml.ts:139-148`, `common.ts:22`, `meetings.ts:357,368`) : elles concordent,
sauf une ligne corrigée (`CommunicationsTab.tsx:308`, voir 1.9). Les zones de texte court (motifs ≤ 500 à 2 000 signes,
une ligne par libellé) sont regroupées en 1.13, sans analyse.

**Règles communes, citées une fois [V]**

- **Réplication** : une table « répliquée » voyage d'un poste à l'autre ; le dernier qui écrit l'emporte par champ (`fields.*`)
  ou par valeur entière. Le dossier de récupération ne verse que les champs déclarés dans
  `src/backend/modules/sync/recovery-fields.ts` (l. 1-24, liste blanche).
- **Recherche globale** : seules les tables et colonnes de `src/backend/modules/search/sources.ts:22-34` sont lues. Le texte
  est plié (sans accents ni casse) puis cherché comme **sous-chaîne** (`src/core/domain/search-text.ts:1-15`). Seuls les
  20 000 premiers signes d'un texte sont lus (`SEARCH_FIELD_TEXT_MAX`, l. 26). L'extrait affiché est le texte tel qu'écrit,
  coupé à 120 signes (l. 28 et 130-135).
- **Anonymisation de l'export** : `src/backend/modules/backup/anonymize.ts:315-317` applique un remplacement à **toute
  chaîne** du document exporté. L'expression régulière se trouve aux l. 304-314. Un nom est reconnu s'il n'est ni précédé
  ni suivi d'une lettre, d'un chiffre, de `_`, `'`, `’` ou `-`. Limites écrites aux l. 25-28. L'export prend toutes les
  tables ligne à ligne (`backup/export.ts:44,92`).
- **Fichier du projet signé** : il prend toute table de portée « projet » (`projectfile/select.ts:24-33,96`) ; la
  vérification se fait dans `projectfile/verify.ts:175`.
- **Exports de vue** (CSV, xlsx, ods, PDF) : seulement les colonnes que la vue déclare (`core/domain/view-table.ts:65,130`).
  Le CSV garde le texte entier, avec une apostrophe devant `=`, `+`, `-`, `@`, tabulation et retour (`core/domain/csv.ts:14-15`).
  Classeurs et PDF coupent une cellule à 32 767 signes (`documents/export-view.ts:100-107`).
- **Documents produits** (modèles `{{…}}`, DOCX et ODF) : sources `core/documents/sources.ts:29-34,54,59,62`. Une valeur
  sur plusieurs lignes donne des **sauts de ligne dans le même paragraphe** : `w:br` (`core/documents/wordml.ts:139-148`) ou
  `text:line-break` (`core/documents/odf.ts:170-199`). Une valeur est toujours écrite comme du texte.
- **Invités** : `access/reach.ts:116-124` (`GUEST_READ_METHODS` : `items.get`, `items.availableTransitions`, `documents.*`,
  pour un objet où le compte est invité) ; le document d'une réunion pour l'invité est `guestMeetingDocumentSchema`
  (`core/contracts/api/meetings.ts:607-631`), remis « tel quel » (Q-21 (b), l. 547-549).

### 1.1 Description d'une carte (rôle `description`) — **seul texte riche existant (T7c)**

| Point | Constat [V] |
|---|---|
| Écran | `features/projects/DescriptionField.tsx:80` (textarea, barre de marques, bascule d'aperçu), branché par `ItemEditor.tsx:382-383` quand `type.roles.description` désigne un champ `longtext` ; rendu `RichText.tsx` (seul importateur de `parseRichText`). |
| Méthode, borne | `items.create` / `items.update` (`core/contracts/api/core.ts:474,484`) ; `FIELD_VALUE_TEXT_MAX = 100_000` (`contracts/api/common.ts:22`), `LONGTEXT_MAX = 100_000` (`core/domain/fields.ts:12`) ; espaces de fin retirés (`fields.ts:32`). |
| Stockage | JSON `items.fields` (`backend/modules/core/migrations.ts:89`). |
| Réplication | `items` répliquée (`core/index.ts:22,48`) ; `recovery-fields.ts:113` (`create('title','fields.*','phase')`), `:115` (`update(trim('title'),'fields.*','phase')`). Dernier qui écrit l'emporte **par champ**. |
| Exports | CSV, classeurs, PDF : si la vue liste le champ ; documents produits : oui (`sources.ts:54,62`) ; marques gardées (P6, `rich-text.ts:1-4`) ; `renderPlain` (`rich-text.ts:125`) n'a aucun appelant. |
| Recherche | Oui, le seul champ d'objet cherché avec le titre et le responsable (`search/service.ts:209`). Le texte est lu **avec ses marques**. Le filtre du tableau fait de même (`views/kanban-filter.ts:106`). |
| Anonymisation | Règle commune. |
| IA | Seulement si la classe `project.long-text` est cochée (décochée par défaut, `core/providers/data-classes.ts:6,43`), coupée à 1 500 signes (l. 37) ; lecture `providers/contexts/classes.ts:71-77`. |
| Fichier signé | Oui (`items`). |
| Invités | `items.get` rend la fiche entière d'un objet produit par une réunion où l'on est invité ; le document de la réunion ne porte pas la description. |
| Autres lecteurs | `views/KanbanCard.tsx:66` (pastille), `connectors/microsoft/service.ts:723` (champ cible de l'agenda entrant), `studio/guided.ts:430` et `documents/recommended.ts:28` (pose du rôle) ; types permis `longtext` ou `text` (`method-validation.ts:352`). |

### 1.2 Autres champs `longtext` des objets (dont « bilan » des méthodes livrées)

Mêmes saisie (`components/FieldInput.tsx:53`), borne, stockage, réplication, exports, fichier signé et invités que 1.1.
**Différences** : ils ne sont **pas cherchés** (seul le rôle `description` l'est, `search/service.ts:209`) et sont rendus
en texte brut. Exemple : champs `bilan` de type `longtext` (`core/methods/…/hybride-1.0.0.ts:74`,
`iterations-courtes-2.0.0.ts:74`). Ils sont envoyés à l'IA dans les mêmes conditions que 1.1.

### 1.3 Commentaires de carte

| Point | Constat [V] |
|---|---|
| Écran | `features/projects/CardComments.tsx:238` (modifier), `:290` (nouveau). |
| Méthode, borne | `comment.add` / `comment.edit` (`contracts/api/comments.ts:55-56`) ; transport ≤ 100 000 (l. 20) mais service ≤ **2 000** (`core/domain/card-notes.ts:12`, contrôle `comments/service.ts:149,176`), 500 par carte. |
| Stockage, réplication | `card_comments.text` (`comments/migrations.ts:17`) ; répliquée (`comments/index.ts:33-34`) ; `recovery-fields.ts:421-423`. |
| Exports, IA, invités | Aucun. |
| Recherche | Oui (`search/sources.ts:27,55-59`). |
| Fichier signé, anonymisation | Oui ; règle commune. T7 a laissé les commentaires en texte brut (hors mission, D2B). |

### 1.4 Description du projet

| Point | Constat [V] |
|---|---|
| Écran | `ProjectSheet.tsx:79`, `NewProjectWizard.tsx:476` (sans `maxLength`). |
| Méthode, borne | `projects.update` / `projects.create` (`contracts/api/core.ts:371,354`), `shortText(10000)`. |
| Stockage, réplication | `projects.description` (`core/migrations.ts:61`) ; répliquée (`core/index.ts:20,46`) ; `recovery-fields.ts:91,93` (`trim('description')`). |
| Exports | Documents produits, emplacement `projet.description` (`sources.ts:32,309`) ; pas d'export de vue. |
| Recherche | Oui (`search/sources.ts:23,40`, `search/service.ts:131`). |
| IA, invités | Non (`providers/contexts/project.ts:117` ; `reach.ts:134`). Fichier signé : oui. |

### 1.5 Notes de réunion (notes générales et notes des points)

| Point | Constat [V] |
|---|---|
| Écran | `features/meetings/SessionPanel.tsx:74` (notes générales), `:30` (notes d'un point). |
| Méthode, borne | `meetings.updateNotes` (`contracts/api/meetings.ts:357`, `generalNotes` ≤ 100 000) ; `meetings.updateAgendaPoint` (l. 365-368, `notes` ≤ 100 000). |
| Stockage, réplication | `meeting_details.general_notes`, `meeting_agenda.notes` ; tables répliquées (`meetings/index.ts:119`) ; `recovery-fields.ts:133` (`update('generalNotes')`), `:137` (clé `agenda.{id}.notes`). Valeur entière, dernier qui écrit l'emporte, **sans fusion**. |
| Recherche | Oui (`search/sources.ts:25-26`). |
| Compte rendu | Les notes sont **recopiées** dans le brouillon généré, indentées sous le point (`core/meetings/minutes.ts:59`, `:191`). |
| Invités | Oui, telles quelles : `generalNotes` et `agenda[].notes` (`meetings.ts:570,615`). |
| IA | Non (le résumé envoie la transcription, 1.7). Exports : seulement à travers le compte rendu. Fichier signé, anonymisation : oui, règle commune. |

### 1.6 Compte rendu (brouillon partagé et versions publiées) — « sections publiées »

| Point | Constat [V] |
|---|---|
| Écran | `features/meetings/MinutesPanel.tsx:117` (une zone par section) ; lecture `GuestCopyPanel.tsx:220,237`, `MinutesPanel.tsx:269` (`<p className="meetings-pre">`, texte brut). |
| Forme | Sections `{ key, kind, title, body }`, `body` ≤ 200 000 (`meetings.ts:557-562`), 50 sections au plus ; neuf genres (`MINUTES_SECTION_KINDS`, l. 35). |
| Génération | `core/meetings/minutes.ts` : `buildMinutes` (l. 208), `minutesText` (l. 230), `changedSections` (l. 238). Le texte généré contient **déjà** des `- ` et des `1. ` (l. 125, 151, 158, 174-191), ainsi que des lignes indentées (`indent`, l. 59). |
| Enregistrement | `meetings.saveMinutesDraft` (l. 468-474, `rev`/`baseRev`) avec une **fusion à trois points ligne à ligne** au poste qui enregistre (`core/meetings/merge.ts:1-14`, `node-diff3` l. 71) ; `meetings.publishMinutes` (l. 476). |
| Stockage | `meeting_minutes_drafts.sections` ; versions `meeting_minutes.sections`, avec une **empreinte** `checksum` (`meetings/migrations.ts:67-93`, `checksumOf(draft.sections)` dans `meetings/service.ts:1617`) et des déclencheurs qui **interdisent** la modification et la suppression (l. 90-93). |
| Réplication | Tables répliquées (`meetings/index.ts:119`) ; `recovery-fields.ts:153-154` : `saveMinutesDraft` et `publishMinutes` en `none()` (texte gardé au seul journal, limite écrite l. 33-37). |
| Exports | HTML autonome (`printHtml`, qui échappe tout, `core/meetings/minutes-print.ts:1-14` : un paragraphe par ligne) et Word (`core/meetings/minutes-docx.ts:18-21,36-40` : un paragraphe par ligne, tiret retiré dans les sections `items`) ; rangement `backend/modules/meetings/minutes-export.ts:43,59`. Fichier Word, ODT ou PDF depuis un modèle : **PIL-CR-1, prévu** (registre l. 664 ; `docs/chantiers/PIL-pilotage-comptes-rendus.md` § 4.5, emplacements `cr.sections` (titre, texte)). Envoi par courriel en pièce jointe : CONN-M365-2, par appel imbriqué à `meetings.exportMinutes`. |
| Communications | La dernière version publiée alimente les communications (`features/communications/data.ts:103-104`). |
| Recherche | **Non** : `meeting_minutes*` n'est pas dans `search/sources.ts`. |
| Invités | Brouillon et versions **tels quels** (`meetings.ts:621-629`). |
| IA | Section réservée « résumé » remplie depuis la transcription (1.7) ; IA-ANON masque ce texte (`docs/chantiers/IA-ANON-DONNEES-ANONYMES.md` l. 25, 42). |

### 1.7 Texte parlé (transcription corrigée)

`features/meetings/SpokenText.tsx:77` ; `recordings.correctTranscript` (20 000 par passage, 500 000 en tout,
`contracts/api/recordings.ts:186-192`) ; `recording_transcripts`, table **propre au poste** (`recordings/index.ts:56`),
`recovery-fields.ts:310`. Le texte est **envoyé à l'IA** (actions : `recordings/service.ts:1613` ; résumé :
`providers/contexts/meeting.ts:60-68`) et partagé à l'équipe par partage de transcription (`recordings/shares.ts:408-421`).
Il n'est ni cherché ni exporté. **[P] Hors de l'éditeur riche** : c'est une transcription, pas un texte rédigé.

### 1.8 Décisions de phase, bilan de clôture, transitions

`PhasesTab.tsx:181,190` (réserves, commentaire ; le commentaire est appelé « Bilan de clôture » dans `ClosurePanel.tsx:35`) ;
`phases.decide` (`contracts/api/core.ts:434,444-445`, ≤ 5 000) ; `projects.close` (l. 411-416, commentaire ≤ 10 000) ;
`items.transition` (l. 493-499, ≤ 2 000). Stockage : `milestone_decisions` (**table immuable**, `core/migrations.ts:200-212`),
`events.data`. Tables répliquées ; `recovery-fields.ts:95-96,106,116`. Ni recherche, ni export, ni IA, ni invité.
**[P] Hors de la première vague** : décision officielle figée, le format ne doit pas changer après coup.

### 1.9 Communications

`features/communications/CommunicationsTab.tsx:231` ; `communications.create/update` (corps ≤ 50 000, copie ≤ 500 000,
`contracts/api/communications.ts:22-26`) ; `communications.body` (`communications/migrations.ts:10-15`), répliquée
(`communications/index.ts:34`), `recovery-fields.ts:483,486`. **Un second découpage de marques existe déjà** :
`core/communications/render.ts:89-119` (`## ` → intertitre ; `-` **ou `*`** → puce ; ligne vide → paragraphe). Le HTML
n'est produit que pour le format `rich` (l. 156-163, 185-189, après `escapeHtml` l. 141). Il est affiché par
`dangerouslySetInnerHTML` à **`CommunicationsTab.tsx:308`** (la fiche de T7 citait la l. 289). Variables `{{…}}`
(`render.ts:26`). Ni export, ni recherche, ni IA, ni invité. **[V] Constat** : ce découpage diffère de celui de T7c (`*`
puce ici, italique là). **[O]** Un rapprochement des deux règles est hors de cette étude.

### 1.10 Courriels et Microsoft 365

`connectors/MailPanel.tsx:250`, `connectors/microsoft/MicrosoftMeetingPanel.tsx:77,144` ; corps ≤ 200 000
(`contracts/api/connectors.ts:227,230,236`). Envoi en **texte brut** (`mail-wire.ts:600`, `microsoft/service.ts:781-783`,
`core/connectors/microsoft/invitation.ts:52`). Le corps n'est **pas stocké** : seuls l'empreinte et la taille sont gardées
(`connectors/migrations.ts:116-124,209-221`). **[P] Hors de l'éditeur** : la sortie est du texte brut.

### 1.11 Assistants IA

Questions (`AdminAssistantPanel.tsx:195`, `ProjectAssistantPanel.tsx:256`, ≤ 4 000, `core/providers/ask.ts:42`) gardées
sur le poste (`provider_answers`, propre au poste). Texte à résumer (`AssistantsTab.tsx:279`, ≤ 200 000) non stocké.
**[P] Hors de l'éditeur.**

### 1.12 Textes de méthode (Studio) et bibliothèques

Description de méthode ≤ 5 000 (`DraftEditor.tsx:753`, `CreateMethodWizard.tsx:129` ; `contracts/method.ts:508`) ;
descriptions de point, de livrable, objectif de réunion ≤ 2 000 (`StepPoints.tsx:97`, `StepDeliverables.tsx:159`,
`StepMeetings.tsx:126`) ; ordre du jour type (`ModulesEditor.tsx:628`, recopié dans `meeting_agenda.title`, donc remis aux
invités) ; note de publication ≤ 2 000 (`PublishDialog.tsx:146`). Tout est stocké dans le JSON `method_versions.definition`,
qui est répliqué. L'assistant d'administration envoie la description et les phases (`providers/admin-context.ts:6-8,28,30`).
Descriptions de modèle et de pack ≤ 2 000 (`TemplateFileActions.tsx:99`, `LibraryPage.tsx:215`). **Aucun de ces textes
n'est une source d'emplacement de modèle** : les sources du projet sont `name`, `code`, `description` et `method`, cette
dernière donnant le **nom** de la méthode (`core/documents/sources.ts:29-34,309`). **[P] Hors de l'éditeur.**

### 1.13 Textes courts (hors étude)

Motifs de prise et de reprise d'un fichier (≤ 500 à l'écran, ≤ 5 000 au contrat : `FileDetailPanel.tsx:225`,
`MotiveDialog.tsx:40`, `api/projectfile.ts:370,383`) ; annulation d'import (`BatchReport.tsx:193`, ≤ 2 000) ; archivage
de méthode (`ArchiveDialogs.tsx:69,126`, ≤ 1 000) ; motif de réouverture (`ClosurePanel.tsx:81`, ≤ 2 000) ; règles,
boutons et motifs divers (`RoleEditor.tsx:231`, `ButtonEditorDialog.tsx:239`, `KanbanRuleEditor.tsx:127`,
`ConnectorsPage.tsx:256`, `ExtensionsPage.tsx:79`, `ReviewPanel.tsx:184`, `ProposalDialog.tsx:125`, `ProviderDialog.tsx:243`,
`TrialPanel.tsx:175`, `WizardPages.tsx:59,71,184`) ; notice d'enregistrement (`RecordingsPage.tsx:62`, propre au poste).

### 1.14 Wiki

**[V] Il n'y a aucun wiki.** `features/connectors/panels/PagesPanel.tsx:1-6` rend `null` (place réservée à la publication
vers un wiki, CF4). Confluence et Notion sont au catalogue avec le statut `designed` (`core/connectors/catalog/confluence.ts:9`).
Les seules « notes » sont celles des réunions (1.5).

---

## 2. Premier emplacement proposé

**[P] La description d'une carte (1.1)**, pour l'UC-16. L'éditeur Lexical remplace le `<textarea>`, la barre de marques et
la bascule d'aperçu de `DescriptionField.tsx`. Il **lit** le texte avec `parseRichText` et **écrit** les mêmes marques.

**Raisons**
1. **Aucun format nouveau** : le stockage, la réplication (`fields.*`, dernier qui écrit l'emporte), la recherche, les
   exports, le fichier signé et l'anonymisation restent **tels quels** (§ 4). Les essais de voyage de T7c continuent de valoir.
2. **Une seule personne écrit à la fois** : pas de fusion à trois points.
3. **Grammaire déjà figée** par `tests/unit/t7-texte-riche.test.ts` et `t7-texte-riche-balayage.test.ts`. Ce sont la
   conversion et l'écran qui s'éprouvent, pas un format.
4. **Valeur visible** : le texte se voit mis en forme pendant qu'on l'écrit (au lieu des marques et du bouton « Voir la
   mise en forme »).

**Ce qu'il ne couvre pas**
- Les **notes de réunion** (UC-30) et le **compte rendu** (UC-32) : ils sont en texte brut aujourd'hui. Les passer aux marques
  change l'**affichage** des textes existants (les `- ` et `1. ` générés deviendraient des listes) et touche le document de
  l'invité, la fusion, les versions figées et PIL (§ 3.4, § 4). Ce sont les tranches 3 et 4.
- Les autres champs `longtext` (1.2) : ils pourront suivre par un réglage du type, mais leur affichage changerait (§ 7, Q1).
- Les commentaires (1.3) : T7 et D2B les gardent en texte brut ; leur borne est de 2 000 signes.
- Tout le reste (1.7 à 1.13) : sortie en texte brut, transcription, texte court ou décision figée.

**Rattachement des UC [P]** : **UC-16** pour la tranche 1 (hypothèse de T7, confirmée par l'emplacement) ; **UC-30** si les
notes de réunion suivent ; **UC-32** seulement à la tranche du compte rendu ; **UC-23 et UC-24 ne sont pas rattachés** :
aucun texte du futur éditeur n'alimente un modèle comme mise en forme. Les emplacements `{{…}}` reçoivent du texte, avec ses
marques (1, règle commune). Ils le seraient si une tranche rendait le gras et les titres dans les documents produits
(§ 4.4, [O]).

**[O] L'UC du titre de la fiche (« UC-23, UC-24, UC-32 ») est donc à corriger** à l'intégration : proposé UC-16, puis UC-30
et UC-32.

---

## 3. Format de stockage

### 3.1 Comparaison

| Critère | Lexical JSON | Marques T7c (Markdown réduit) | HTML assaini |
|---|---|---|---|
| Taille [V] | **×11** : 175 signes → 2 133 ; 17 500 → 192 906 (annexe 4). La borne de 200 000 d'une section est atteinte vers **18 000 signes** de texte, et celle de 100 000 d'un champ vers 9 000. | Identique au texte saisi. | ×1,2 à ×2 [H]. |
| Lecture humaine (fichier signé, CSV, documents) | Illisible. | Lisible (P6, déjà livré). | Balises visibles. |
| Fusion ligne à ligne (`merge.ts`) | Sur une ligne : **conflit à chaque double édition**. Mis en forme sur plusieurs lignes : diff3 peut produire un JSON **invalide** (virgules, accolades) [H]. | Fonctionne comme aujourd'hui : un élément de liste par ligne, un paragraphe par bloc. | Fonctionne si un bloc tient sur une ligne ; risque de balise coupée [H]. |
| Recherche (`search-text.ts`, 20 000 signes lus) | Trouve les clés (`type`, `paragraph`, `text`) ; ne lit qu'environ **1 800 signes** de texte réel. | Trouve les mots ; marques visibles dans l'extrait ; un mot coupé par une marque (`ré**union**`) n'est pas trouvé sous « réunion ». | Trouve les balises ; mots coupés par une balise. |
| Anonymisation (`anonymize.ts:304-317`) | Nom reconnu s'il est dans un seul nœud ; **raté s'il est coupé** entre deux nœuds (changement de mise en forme au milieu). | `**Jean Dupont**` reconnu (`*` n'est pas dans la classe exclue, l. 309) [V lecture] ; `**Jean** Dupont` raté. | `<b>Jean</b> Dupont` raté. |
| Sécurité | Pas d'exécution, mais un JSON hostile peut déclarer des nœuds inconnus (Lexical lève une erreur à la lecture [H]). | Aucune balise interprétée (garanties de `rich-text.ts:5-9`, essais T7c). | Assainisseur obligatoire **dans le noyau** (pur, sans DOM) et dans l'écran : surface nouvelle. Le seul `dangerouslySetInnerHTML` existant est en 1.9. |
| Dépendance à la version de Lexical | Forte : forme des nœuds liée à une version 0.x (15 versions en 12 mois, BAO-0 § 2.0). | Nulle : Lexical n'est qu'un écran. | Faible. |
| Décision P6 (D-109) | **Y revient** (format caché). | **La garde**, si la grammaire reste celle de T7c. | **Y revient** (« ni HTML »). |

**[P] Recommandation : les marques de T7c, sans extension.** Toute marque nouvelle (souligné, barré, lien, tableau, liste
imbriquée, citation) est une extension du format : elle revient sur P6 (§ 7, Q2).

### 3.2 Conversion de l'existant (aller et retour)

**[V] Mesure** avec `@lexical/markdown` 0.53.0 et les seuls transformateurs `HEADING`, `UNORDERED_LIST`, `ORDERED_LIST`,
`BOLD_STAR`, `ITALIC_STAR` (annexe 3). Sur 20 cas, en mode « garder les retours à la ligne » :

- **identiques** : texte sans marque, marques T7c, deux lignes, numéros qui commencent à 3, balises écrites, mot coupé
  par une marque, lignes vides multiples, espaces de fin ;
- **modifiés** : `nom_de_fichier` → `nom\_de\_fichier` ; `3 * 4` → `3 \* 4` ; `un **gras non fermé` → `un \*\*gras non
  fermé` ; accents graves échappés ; sous-puce réindentée de 2 à 4 espaces ;
- **interprétés autrement que T7c** : `# `, `### ` (titres pour Lexical, texte pour T7c) ; `+ ` et `* ` (puces pour
  Lexical, texte ou italique pour T7c).
- Dans le mode par défaut, s'ajoutent : `<` écrit `&#60;`, `[lien]` écrit `&#91;lien&#93;`, lignes vides multiples réduites.

**[P] Conséquence** : ne pas utiliser `@lexical/markdown` pour lire ou écrire. Écrire une conversion propre (côté écran) :
**lecture** = `parseRichText` → nœuds Lexical (paragraphe, titre de niveau 2, liste à puces ou numérotée, texte gras ou
italique, saut de ligne) ; **écriture** = nœuds → marques T7c, sans échappement. Une seule grammaire fait foi : celle du
noyau. Propriétés à essayer :
1. un texte **sans marque** ressort identique ;
2. un texte **canonique** ressort identique, et l'écriture est idempotente ;
3. une entrée hostile (essais de T7c) ne produit jamais de lien, d'image ni de balise ;
4. **rien n'est écrit tant que la personne n'a rien changé** : à la seule ouverture, un texte non canonique n'est pas réécrit.

**[V] Pertes connues d'une réécriture après modification** (déduites de `rich-text.ts:78-121`) : les lignes vides
multiples deviennent une seule ; une liste numérotée est renumérotée à partir de 1 (T7c ignore la valeur du numéro,
`renderPlain` l. 125-133) ; un `**` non fermé reste du texte. **[H]** Des étoiles tapées dans l'éditeur sous forme de texte
(`**a**`) redeviendraient du gras au rechargement, car T7c n'a pas d'échappement. Proposition : l'éditeur transforme la
saisie `**a**` en gras (comportement des raccourcis de marques), ce qui garde l'affichage cohérent ; la limite est écrite.

### 3.3 Version du format

- **Description de carte** : aucune version nouvelle. Le format est celui de T7c depuis D-109.
- **[P] Notes et compte rendu** : ces textes sont en **texte brut** aujourd'hui. Les afficher avec les marques changerait la
  lecture d'un texte d'avant. Un indicateur de format est donc nécessaire (`plain` ou `marks-1`) : une colonne nouvelle pour
  les notes, le brouillon et les versions, par une migration du module des réunions. `ALTER TABLE … ADD COLUMN` ne déclenche
  pas `meeting_minutes_no_update`, qui porte sur `UPDATE` [H, à essayer]. Les lignes existantes restent `plain`. Autre
  voie : porter le format dans les sections (`minutesSectionSchema` est `strictObject` : changement de contrat).
  `checksumOf(draft.sections)` (`meetings/service.ts:1617`) ne couvre que les sections : si le format est hors des
  sections, l'empreinte d'une version ne dit pas son format [O].

### 3.4 Lecture d'un texte d'avant

- Description : rien ne change, elle est déjà lue avec les marques depuis T7c.
- Versions publiées du compte rendu : elles sont **figées** (déclencheurs l. 90-93, empreinte). **[P]** Une version `plain`
  s'affiche toujours en texte brut ; jamais de conversion en place.
- Brouillon : le passage de `plain` à `marks-1` se fait par une action visible. Le texte généré contient `- `, `1. ` et des
  lignes indentées (`minutes.ts:59,125,151,191`). Sous T7c, une ligne indentée **casse la liste** (elle n'est ni `- ` ni
  `N. `) [V lecture de `parseRichText`]. Le générateur devrait produire des listes propres : ce fichier appartient au
  module des réunions [O].

---

## 4. Effets

### 4.1 Réplication et fusion

- **Avec les marques T7c [P]** : aucun changement. `recovery-fields.ts` est inchangé (description `fields.*`, notes `whole`,
  compte rendu `none`). Les opérations gardent leur taille.
- **Fusion du brouillon (`merge.ts`)** : avec les marques, elle reste ligne à ligne et marche. **Condition** : la conversion
  ne doit **pas réécrire les lignes que la personne n'a pas touchées** (renumérotation, lignes vides), sinon deux postes
  produisent des conflits qui n'existent pas. Essai à prévoir : deux corrections de lignes différentes, faites dans
  l'éditeur, fusionnent sans conflit.
- **Avec le JSON** : chaque double édition serait en conflit, et les opérations seraient 11 fois plus grosses. Écarté.

### 4.2 Recherche globale

- Marques : comme aujourd'hui pour la description. Les marques sont visibles dans l'extrait de 120 signes, et un mot coupé
  par une marque n'est pas trouvé. **[P]** Demande au propriétaire de la recherche (T10, `search/service.ts` et
  `sources.ts`) : chercher dans `renderPlain(texte)` pour le rôle `description`, puis pour les notes au format `marks-1`.
  L'essai `tests/unit/t10-sources.test.ts` resterait inchangé, puisqu'aucune colonne n'est ajoutée. Le compte rendu n'est
  pas cherché aujourd'hui.

### 4.3 Exports de vue et CSV

Comme T7c : les marques restent dans le CSV (avec l'apostrophe si le texte commence par `- `) et dans les classeurs et le PDF
(coupés à 32 767 signes). **[O]** Retirer les marques à l'export (`renderPlain`) était « l'autre voie » de P6 (§ 7, Q5).

### 4.4 Word, ODT, PDF

- Compte rendu Word et impression : un paragraphe par ligne, **marques visibles** (`minutes-docx.ts:36-40`,
  `minutes-print.ts:10-14`). **[P]** Avec le format `marks-1`, rendre le gras, l'italique, les titres et les listes en
  vraies mises en forme Word (`w:b`, `w:i`, `w:numPr` ou puce) et HTML (`strong`, `em`, `h3`, `ul`), depuis `parseRichText`.
  Fichiers à SCR-A5 et SCR-A6 (registre l. 526, 528, « intégré »), et à **PIL-CR-1** pour le fichier depuis un modèle (en
  cours, zone PIL) : **aucune proposition ici ne suppose une modification de ces fichiers sans passer par PIL** [D, fiche].
- Documents produits (`{{…}}`) : une valeur sur plusieurs lignes devient des sauts de ligne dans un seul paragraphe
  (`wordml.ts:139-148`, `odf.ts:170-199`) ; les marques restent du texte. Rendre la mise en forme dans les emplacements
  touche la zone des documents (SD/FMT) et UC-23 : c'est hors de cette étude [O].
- PDF : par LibreOffice installé (PIL-CR-1 § 4.5 point 4) ; aucun effet propre au format.
- CONN-M365-2 joint le fichier produit par `meetings.exportMinutes` : il hérite de ce que produit SCR-A6. Rien n'est à
  faire chez lui.

### 4.5 Anonymisation de l'export et envois à l'IA

- Export JSON : remplacement de sous-chaînes (`anonymize.ts:304-317`). Avec les marques, un nom entièrement en gras est
  reconnu, mais un nom **coupé par une marque** (`**Jean** Dupont`) ne l'est pas. Le cas est rare, mais c'est une fuite
  [V lecture]. **[P]** Demande à IA-ANON et à RES-PERS2, sans rien décider pour eux : prévoir l'essai « nom coupé par une
  marque » dans leurs jeux, et décider s'il faut chercher les noms dans `renderPlain` puis reporter les positions. Avec le
  JSON, le même défaut se produirait à chaque changement de mise en forme au milieu d'un nom.
- IA : la description ne part que si la classe `project.long-text` est cochée (coupée à 1 500 signes). Les marques
  partiraient telles quelles, sans risque d'exécution. IA-ANON masque le texte avant l'envoi. Ses masques doivent couvrir le
  cas du nom coupé [O, IA-ANON].

### 4.6 Fichier du projet signé

Marques : aucun changement. Le texte voyage à l'octet près ; c'est l'essai de voyage de T7c, étape 15 (a). JSON : fichier
plus gros, mêmes garanties d'intégrité.

### 4.7 Document de l'invité

Notes et compte rendu sont remis « tels quels » (Q-21 (b)) et affichés en texte brut (`GuestCopyPanel.tsx:220,237`).
**[P]** Avec `marks-1`, l'écran de l'invité rend le texte par `RichText.tsx` selon l'indicateur de format, et une version
`plain` reste brute. Le schéma `guestMeetingDocumentSchema` changerait (indicateur de format par note et par version) :
changement additif du contrat des réunions [O]. Avec le JSON, les bornes du document (100 000 et 200 000) seraient
dépassées 11 fois plus tôt.

---

## 5. Accessibilité, licence et poids

### 5.1 Accessibilité

- **[V]** La zone d'édition de `@lexical/react` (`LexicalContentEditable`) accepte `ariaLabel`, `ariaLabelledBy`,
  `ariaDescribedBy`, `ariaInvalid`, `ariaRequired` et `ariaMultiline` (annexe 5). On peut donc garder le lien au libellé et
  les erreurs de champ de T7c (`id`, `aria-describedby`, `aria-invalid`). La reprise de l'`id` reste à essayer [H].
- **[V, BAO-0]** Aucune violation axe sur la page d'essai (§ 2.4).
- **[P] Barre d'outils en français**, à écrire : « Gras », « Italique », « Titre », « Liste à puces », « Liste numérotée »
  (libellés de T7c, `rich-text-text.ts`), avec `aria-pressed` selon la sélection. Elle forme un seul arrêt de tabulation
  avec les flèches (`role="toolbar"`) [P]. Raccourcis Ctrl+B et Ctrl+I [H, fournis par le module de texte riche].
- **[P] La touche Tab sort de la zone** (pas de greffon d'indentation), pour éviter tout piège au clavier.
- **[H] Lecteur d'écran** : la mise en forme courante est peu annoncée dans une zone éditable. Proposé : garder une bascule
  « Modifier le texte avec ses marques », qui rend le `<textarea>` actuel (§ 7, Q4). Essai avec NVDA : non fait ici.
- Garde de sortie et refus de champ (L5, L6 de T7c) : essais existants à rejouer.

### 5.2 Licence

**[V]** Fermeture installée de `lexical`, `@lexical/react`, `@lexical/rich-text`, `@lexical/list`, `@lexical/history`,
`@lexical/markdown` et `@lexical/html` en 0.53.0 : **35 paquets, tous MIT** (champ `license` ; `LICENSE` présent dans chaque
paquet Lexical, « Copyright (c) Meta Platforms, Inc. and affiliates »). Ce sont 24 paquets `lexical`/`@lexical/*` et 11 tiers :
`@floating-ui/*` (5), `@preact/signals-core`, `@types/trusted-types`, `isomorphic.js`, `lib0`, `tabbable` et **`yjs`**.
`yjs` est une **dépendance pair** de `@lexical/react` (installée par npm, absente du paquet construit tant que le greffon
collaboratif n'est pas importé, annexe 2). **[P]** Ne pas l'importer ; vérifier qu'il reste hors de `SHIPPED` ou qu'il y
est déclaré. Aucune offre payante (BAO-0). Le gabarit d'adoption de `docs/DEPENDENCIES.md` s'applique : exception de
frontière, `SHIPPED`, `npm run licenses`, avis livré.

### 5.3 Poids réel

| Mesure [V] (annexe 2) | JS brut | JS compressé (gzip -9) | Ajout |
|---|---|---|---|
| React seul (Vite 8.3.8) | 219 462 o | 67 680 o | — |
| Éditeur : rich-text, list, history, markdown (Vite) | 527 848 o | 162 423 o | **+94 743 o ≈ +92,5 Kio** |
| Le même avec `@lexical/html` (Vite) | 527 860 o | 162 434 o | +11 o (déjà tiré par `@lexical/list`) |
| Même page, esbuild 0.28.2, condition `production` | 533 906 o | 169 335 o | +98 Kio |
| Même page, esbuild **sans** condition `production` | 679 037 o | 219 106 o | +147 Kio (versions de développement **et** de production embarquées : `Lexical.js` importe les deux, annexe 2) |

**[V]** Vite choisit la version de production. **[P]** La construction du produit doit le vérifier : aucune chaîne
`Lexical.dev` dans `dist/`. Sans `@lexical/markdown` (§ 3.2), le poids baisse d'environ 27 Kio non compressés (part de
`@lexical/markdown` dans la page esbuild) [V], plus `@lexical/code-core`, tiré par le Markdown (19 Kio) [V].

**Cadence [V]** : dernière version 0.53.0 (2026-10-28) ; 15 versions mineures en 12 mois (0.39.0 du 2025-12-10 à 0.53.0),
comme BAO-0. En 0.x, chaque version peut casser. **[P]** Version exacte figée (sans `^`) et montée de version comme une
tranche avec essais.

---

## 6. Découpage en tranches [P]

| Tranche | Contenu | Fichiers (indicatifs) | Contrats et listes figées | Essais | Dépend de |
|---|---|---|---|---|---|
| **E0 — Adoption** | Paquets exacts 0.53.0 (sans `@lexical/markdown` si § 3.2 retenu) ; avis de licence ; exception de frontière limitée au dossier de l'éditeur | `package.json`, verrou, `scripts/licences-lib.mjs` (`SHIPPED`), `scripts/dependency-scopes.mjs` (`SCOPED_EXTERNAL`), `docs/DEPENDENCIES.md` | aucun contrat d'API | `tests/unit/licences-lib.test.ts`, `npm run licenses`, `npm run lint:boundaries`, absence de `Lexical.dev` dans `dist/` | décision de l'orchestrateur ; fusion à la main comme BAO-6 et BAO-3 (D-256) |
| **E1 — Conversion** | Marques T7c ↔ nœuds Lexical, propriétés du § 3.2 | `src/renderer/components/rich-editor/marks-lexical.ts` (nouveau) ; aucune modification de `core/domain/rich-text.ts` (lecture seule) | aucun | essais unitaires (rouges d'abord) : identité sans marque, idempotence, entrées hostiles de T7c, pas d'écriture sans changement | E0 |
| **E2 — Description de carte** (UC-16) | `RichEditor` (zone, barre FR, bascule « avec ses marques ») à la place du `<textarea>` dans `DescriptionField.tsx` ; lecture seule = `RichText.tsx` | `features/projects/DescriptionField.tsx` (passage sur un fichier de T7c, CH-12), `rich-text-text.ts`, `rich-text.css`, guide 04 | aucun | `tests/unit-web/t7-description-ecrans.test.ts` et `tests/e2e/t7-description.spec.ts` **à adapter par passage** (ils remplissent un `<textarea>`), `t7-texte-riche-balayage.test.ts` étendu au nouveau dossier (aucun `innerHTML`), e2e en deux passes, axe | E1 |
| **E3 — Notes de réunion** (UC-30) | Indicateur de format `plain`/`marks-1` ; éditeur dans `SessionPanel` ; rendu chez l'invité | `meetings/migrations.ts` (migration nouvelle), `meetings/service.ts`, `contracts/api/meetings.ts` (additif), `SessionPanel.tsx`, `GuestCopyPanel.tsx` | contrat des réunions (journal § 8) ; `tests/unit/migrations-frozen.test.ts` ; `recovery-fields.ts` et `tests/integration/recovery-fields-inventory.test.ts` si un paramètre `format` est ajouté à `updateNotes` ; `tests/integration/f3b-garde-inventaire.test.ts` si une méthode est ajoutée | voyage (fichier signé, invité), recherche, anonymisation (nom coupé) | E2 ; Q1 et Q3 ; RES-PERS2 et IA-ANON (même fichier `anonymize.ts`, emplacements fixés à D-256) |
| **E4 — Compte rendu** (UC-32) | Brouillon au format `marks-1` ; fusion vérifiée ; versions marquées ; Word et HTML rendus | `MinutesPanel.tsx`, `meetings/migrations.ts`, `core/meetings/minutes.ts` (listes propres), `minutes-docx.ts`, `minutes-print.ts` | contrat des réunions ; `migrations-frozen` ; `recovery-fields` inchangé (`none`) | fusion de deux postes sans faux conflit ; version `plain` affichée brute ; Word avec gras | **PIL** (PIL-CR-1 : `cr.sections` reçoit du texte ou des blocs), **CONN-M365-2** (le fichier joint change de rendu), Q3 |
| **E5 — Recherche et anonymisation sur le texte sans marques** | `renderPlain` pour la recherche ; noms coupés | `search/service.ts` (T10) ; `backup/anonymize.ts` (propriétaire de l'export) | `tests/unit/t10-sources.test.ts` inchangé | mot coupé trouvé ; nom coupé remplacé | demandes, § 4.2 et § 4.5 |

**Non concernés [V]** : `src/core/access/catalog.ts`, puisqu'aucune méthode nouvelle n'est proposée en E0-E2 (E3 ou E4 le
seraient si une méthode était ajoutée : bloc commenté au nom du chantier, aucun groupe nouveau) ;
`tests/integration/connectors-portees.test.ts` (aucun wiki visé).

**Estimation [H]** : E0 0,5 j ; E1 1 à 1,5 j ; E2 2 à 3 j ; E3 2 à 3 j ; E4 3 à 5 j (hors PIL) ; E5 1 à 2 j. Cela
reste dans l'ordre de grandeur de BAO-0 (« 4 à 6 jours » pour l'éditeur seul).

---

## 7. Questions au propriétaire [O]

1. **Où mettre l'éditeur en premier ?** Proposé : la **description des cartes**, puis les **notes de réunion**, puis le
   **compte rendu**. Autres voies : le compte rendu d'abord (plus utile, plus risqué, attend PIL) ; tous les champs de texte
   long des cartes (les champs « bilan » s'afficheraient avec les marques).
2. **Format du texte : garder les marques actuelles des descriptions (`**gras**`, `## Titre`, `- puce`…) ?** Proposé :
   **oui**. La décision P6 de T7 reste alors entière et le texte reste lisible partout. **Toute autre réponse revient sur
   P6** : format Lexical (illisible hors de l'application, 11 fois plus gros, fusion du compte rendu cassée) ; HTML (balises
   visibles dans les exports) ; ou marques nouvelles comme souligné, barré, lien cliquable, tableau ou liste dans une liste.
3. **Les comptes rendus publiés peuvent-ils porter cette mise en forme ?** Proposé : oui pour les **nouvelles** versions
   seulement. Les versions déjà publiées restent en texte brut et ne sont jamais converties. Le Word et la page imprimable
   montreraient du vrai gras, et l'invité verrait la mise en forme. C'est la décision ouverte depuis le 2026-10-05 (BAO-0,
   question 3).
4. **Garder une façon d'écrire « avec les marques » à côté de l'éditeur ?** Proposé : oui, un bouton « Modifier le texte
   avec ses marques », utile au clavier, aux lecteurs d'écran et pour coller un texte préparé.
5. **À l'export (CSV, classeur, PDF de la liste), faut-il retirer les marques ?** Proposé : non, comme P6 l'a décidé.
   Autre voie : les retirer (texte plus propre, mais un second rendu à maintenir).
6. **Les étoiles tapées comme texte** (`3 * 4`, `**`) : accepter qu'un texte comme `**a**` devienne du gras au rechargement ?
   Proposé : oui, et le dire au guide, car la grammaire de T7c n'a pas d'échappement. Autre voie : ajouter un échappement
   (`\*`), qui revient sur P6.

## 8. Demandes à d'autres chantiers (à transmettre par l'orchestrateur)

- **T10, recherche** : chercher dans le texte sans marques pour le rôle `description` (§ 4.2).
- **IA-ANON et RES-PERS2** : ajouter l'essai « nom coupé par une marque » (`**Jean** Dupont`) à l'anonymisation de l'export
  et au masquage avant l'IA (§ 4.5).
- **PIL** (PIL-CR-1) : dire si `cr.sections` reçoit le texte avec marques ou des blocs (§ 4.4).
- **Réunions** (générateur `minutes.ts`) : produire des listes sans lignes indentées qui cassent la liste (§ 3.4).
- **Communications** : deux découpages de marques coexistent (`render.ts:89-119` et `rich-text.ts`) ; un rapprochement est
  à juger hors de cette étude (§ 1.9).

---

## Annexe — commandes exécutées et résultats

Dossier jetable `$SP/lex/` (scratchpad de la session, hors du dépôt). Node v22.23.5.

1. `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-20` (dans le dépôt, avant le premier changement)
   → « Verdict : aucun chevauchement trouvé », 0 bloquant.
2. Versions et poids :
   - `npm view lexical time --json` → dernière version **0.53.0 (2026-10-28)** ; mineures 0.39.0 (2025-12-10) à 0.53.0 sur
     12 mois.
   - `npm install --ignore-scripts lexical@0.53.0 @lexical/react@0.53.0 @lexical/markdown@0.53.0 @lexical/html@0.53.0
     @lexical/list@0.53.0 @lexical/rich-text@0.53.0 @lexical/history@0.53.0 react@19 react-dom@19 esbuild@0.28` → 40
     paquets ; parcours des `package.json` : `{"MIT":40}` ; hors React, `scheduler` et esbuild : 35 paquets ;
     `npm ls yjs` → tiré par `@lexical/react` (dépendance pair) et `@lexical/yjs`.
   - Page `editeur.jsx` : `LexicalComposer`, `RichTextPlugin`, `ContentEditable aria-label`, `HistoryPlugin`, `ListPlugin`,
     `OnChangePlugin`, nœuds `HeadingNode`/`QuoteNode`/`ListNode`/`ListItemNode`, `$convertFrom/ToMarkdownString`. Page
     `base.jsx` : React seul. Page `editeur-html.jsx` : plus `$generateHtmlFromNodes`.
   - `npx esbuild <page> --bundle --minify --jsx=automatic --define:process.env.NODE_ENV='"production"'` → base 69 036 o,
     éditeur 219 106 o (gzip). Avec `--conditions=production` : base 69 034 o, éditeur 169 335 o. Répartition (metafile,
     sans condition) : `lexical` 223 Kio, `@lexical/list` 30, `@lexical/markdown` 27, `@lexical/html` 26, `@lexical/rich-text`
     20, `@lexical/link` 20, `@lexical/code-core` 19… ; `yjs` absent. Cause : `node_modules/lexical/dist/Lexical.js`
     importe `Lexical.dev.js` **et** `Lexical.prod.js` et choisit selon `process.env.NODE_ENV`.
   - Vite (même version que le dépôt : `vite@^8.3.1` → 8.3.8, `@vitejs/plugin-react@^6.1.1`, cible `chrome130`), script
     `vite.mesure.mjs` → base 219 462 / 67 680 o ; éditeur 527 848 / 162 423 o ; éditeur + HTML 527 860 / 162 434 o.
3. Aller-retour (`aller-retour.mjs`, `createEditor` sans DOM, version de production, 20 cas, avec et sans
   `shouldPreserveNewLines`) → résultats du § 3.2 (par exemple `"prix 3 * 4 = 12" -> "prix 3 \\* 4 = 12"` ; en mode par
   défaut, `"Une <b>balise</b>…" -> "Une &#60;b>balise&#60;/b>…"`).
4. Taille du JSON (`taille.mjs`, un bloc de 175 signes répété) → 175 → 2 133 (×12,2) ; 1 750 → 19 476 ; 17 500 → 192 906
   (×11,0, sous 200 000) ; 175 000 → 1 927 206 (au-dessus de 200 000).
5. `grep -o 'aria[A-Z][a-zA-Z]*' node_modules/@lexical/react/dist/LexicalContentEditable.dev.js` → `ariaActiveDescendant`,
   `ariaAutoComplete`, `ariaControls`, `ariaDescribedBy`, `ariaErrorMessage`, `ariaExpanded`, `ariaInvalid`, `ariaLabel`,
   `ariaLabelledBy`, `ariaMultiline`, `ariaOwns`, `ariaRequired`.
6. Lecture du code du dépôt (fichiers et lignes cités) ; deux relevés de lecture délégués, contrôlés par sondage.
