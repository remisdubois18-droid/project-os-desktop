# Essai « séance et compte rendu par configuration » — 2026-10-25

Branche `claude/essai-seance-cr`. Aucun fichier de `src/` modifié. Ajouté : cet essai (`tests/integration/essai-seance-reserve.test.ts`) et ce rapport.
Légende : **[V]** vérifié sur le code (fichier:ligne) ou par exécution ; **[N]** non vérifié ; **[H]** hypothèse ; **[O]** point ouvert.

## Résultat en une phrase
Les **réserves**, leurs **états** et le champ **acteur** se configurent tels quels. Les **contrôles de clôture** ne se configurent **pas** : le noyau ne sait pas évaluer une condition sur les objets liés. Le **compte rendu** demande un petit ajout générique ; l'**empreinte de la source** et l'**export en fichier** sont à construire.

## Point 1 — Réserve et remarque comme types d'objets d'une méthode : **configurable tel quel** [V]
- Un type d'objet a des champs, un workflow à états libres et des traits facultatifs : `ObjectTypeSchema` (`src/core/contracts/method.ts:283-296`), `WorkflowSchema` (`:210-218`), états avec catégorie (`:174-185`). Trois états ouverte / bloquante / levée = un workflow de trois états (`bloquante` peut porter `blocked: true`, comme `bloquee` dans la méthode simple).
- Champ « acteur » à liste de valeurs : type `enum` avec `options` (`method.ts:41-52`, `:62-81`). Lien vers la réunion : type `reference` avec `refType` (`:48`, `:70`).
- **Exécuté** : l'essai 1 crée la méthode, un projet, une réunion, une réserve reliée par `reference`, la fait passer ouverte → bloquante → levée, et vérifie que la valeur d'acteur hors liste est refusée. Il passe.
- Manque : rien pour la saisie. Les **catégories de remarques par acteur de la première version** sont du contenu de méthode DSI : pack facultatif à valider par le propriétaire, pas du code (CLAUDE.md).
- [N] L'écran de saisie en séance (formulaire d'ajout rapide pendant la réunion) n'a pas été regardé ; la réserve est créée par `items.create`, comme tout objet.

## Point 2 — Contrôles de clôture comme règles de transition : **non configurable ; petit ajout générique**
- Une réunion **est** un `Item` du trait `meeting` (`src/core/methods/builtin/simple-1.3.0.ts:94-108`) et son passage « planifiée → tenue » est une transition de workflow soumise aux conditions et à la dérogation (`TransitionSchema`, `method.ts:187-208` ; `items.transition`, `src/backend/modules/core/items.ts:315-360`) [V].
- Mais `checkTransition` n'évalue que **les champs de l'objet lui-même** (`ConditionSubject` : titre, état, champs ; `src/core/domain/conditions.ts:9-15`, appel `items.ts:332`). Les opérateurs de condition (`method.ts:94-105`) n'ont ni comptage ni test sur des objets liés [V].
- Seule évaluation transverse existante : `PhaseCheck` `all_items` / `min_items` (`method.ts:310-326`, `src/core/domain/phases.ts:37-59`), réservée aux décisions de jalon et de clôture de phase. Elle ne s'applique pas à la transition d'une réunion [V sur le contrat ; [N] sur tous les appelants].
- **Exécuté** (essais 2 et 3) : (a) une garde sur un champ numérique de la réunion refuse puis accepte, mais ce champ est saisi à la main : une vraie réserve bloquante reliée n'y change rien et la réunion se clôture quand même ; (b) un opérateur d'agrégat inconnu est refusé par le contrat. Donc : **la preuve demandée (refuser puis accepter sur les vraies réserves) est impossible sans code**.
- Ce qui manque, générique : une condition `linked` (dans `ConditionSchema` + `evaluateCondition`) du type « aucun objet de type T, relié par le champ F (ou le lien L), dans les états E », avec accès aux objets liés fourni par l'appelant (`items.transition`, `sync/service.ts:4191`, `connectors/spreadsheet.ts:271` appellent déjà `checkTransition`). Taille estimée : **150 à 250 lignes** (contrat, évaluation, chargement des liés dans les 3 appelants, message d'échec lisible, Studio) + essais [H].
- Autres contrôles de la première version : « actions sans responsable ou échéance » = même condition `linked` avec un test `filled` sur les actions liées ; « présences non qualifiées » = les participants ne sont pas des `Item` (table propre au module, `attendance` « unknown », `minutes.ts:64-70`) : il faut un contrôle propre au module réunions, **~60 lignes** [H]. « Décisions non finalisées » : idem, objets liés à la réunion.
- [O] Quel lien relie une action ou une décision à une réunion : champ `reference`, ou lien `meetings.agenda_item` (déjà créé par l'ordre du jour, `meetings.test.ts:72`) ? À trancher avant de coder `linked`.

## Point 3 — Compte rendu : **petit ajout générique** ; empreinte absente
- Huit natures de section, pas sept : participants, agenda, facts, validated, pending, rejected, uncertain, free (`src/core/contracts/api/meetings.ts:34`). Génération déterministe : `buildMinutes` / `sectionBody` (`src/core/meetings/minutes.ts:62-111`). La configuration est un `strictObject` `{key, kind, title}` (`src/core/meetings/config.ts:30-34`) : on ne peut ni ajouter d'option ni viser un type [V].
- Plus petit ajout générique : une nouvelle nature `items` avec une option `{typeKey, states?}` dans la section ; `sectionBody` liste les objets du projet de ce type liés à la réunion, avec ref, titre, état et faits clés (réutilise `keyFactsParts`, `minutes.ts:38-47`). Fichiers : `config.ts`, `contracts/api/meetings.ts`, `minutes.ts`, `service.ts:1180` (charger les objets), Studio (formulaire de section). **~80 à 120 lignes** [H]. Une section « réserves ouvertes » devient alors de la configuration.
- Brouillon puis publication versionnée : **déjà là** (`generateMinutes`, `service.ts:1180-1233` ; `publishMinutes`, `:1348-1380` ; motif obligatoire dès la 2e version ; refus si identique à la version publiée) [V].
- **Empreinte de la source et refus si les données ont changé : absents** [V]. `rev` du brouillon sert au contrôle d'édition concurrente (`service.ts:1264-1308`), `checksumOf` (`:1375`) est la somme de contrôle du **texte publié**, pas de la source. Ajout : stocker à la génération une empreinte des données lues (participants, ordre du jour, notes, propositions, objets des sections `items`) dans `meeting_minutes_drafts` (migration `migrations.ts`), la recalculer à la publication, refuser avec message clair si elle diffère. **~100 à 150 lignes** + migration [H]. [O] Que faire à la 2e version : la source a forcément évolué ; refuser, ou demander « regénérer ».
- « Généré automatiquement à la clôture » : aujourd'hui bouton manuel ; l'appel à `generateMinutes` à la transition « tenue » est un crochet de ~30 lignes [H] ; [O] à décider : génération automatique ou proposée.

## Point 4 — Export en fichier : **petit chemin, mais rien ne le fait aujourd'hui**
- Fourni [V] : `printHtml(PrintDocument)` produit un HTML autonome (titre, tables, pied) avec CSP stricte (`src/core/documents/print-html.ts:24-60`) ; `prepareExportTarget` / `writeExportFile` écrivent atomiquement vers un chemin choisi par l'utilisateur, **jamais dans l'espace** (`src/backend/util/export-target.ts:50-120`, appel type `documents/export-view.ts:72-75`) ; le PDF passe par `ctx.print.htmlToPdf` (`export-view.ts:111`). Le DOCX existe côté lecture/écriture de documents (`documents/docx.ts`, `core/documents/wordml-build.ts:7-60`) [N : non essayé pour un compte rendu].
- **Aucun export de compte rendu** (recherche de `exportMinutes` : rien) [V].
- « Rangé dans le dossier de la réunion » : les pièces jointes de réunion sont rangées sous `files/meetings/<id>/…` (`service.ts:928`) via `meetings.addAttachment` avec `fileRef` (`contracts/api/meetings.ts:339-344`) [V].
- Plus petit chemin : (1) fonction pure `minutesPrintDocument(titre, sections)` → `PrintDocument` (une table à une colonne par section, ou paragraphes : `PrintDocument` ne sait que des tables, d'où **~40 lignes** + éventuellement un type de bloc « texte »), (2) appel `printHtml`, (3) écriture dans le magasin et enregistrement comme pièce jointe de la réunion à la publication (`files.stage` puis `addAttachment`), (4) téléchargement = ouverture de la pièce jointe existante [N : non lu]. **~100 à 150 lignes** pour le HTML ; DOCX : **+80 à 150** [H].
- [O] « Dans l'espace » (pièce jointe, synchronisée avec les copies) ou « au chemin choisi » (règle R-41 : jamais dans l'espace) : deux règles du produit s'opposent ; décision du propriétaire.

## Point 5 — Essai Vitest : **fait, avec limite assumée**
`tests/integration/essai-seance-reserve.test.ts`, lancé seul : **3 essais verts** (`npx vitest run tests/integration/essai-seance-reserve.test.ts`, 10,7 s). Il prouve la configuration de la réserve (point 1) et **prouve aussi l'impossibilité** de la règle de clôture sur les vraies réserves (point 2). Il ne prouve pas « refuse puis accepte sur une réserve bloquante réelle » : c'est le manque à construire.

## (a) Liste minimale d'ajouts génériques
| # | Ajout | Lignes [H] | Heures d'agent [H] |
|---|---|---|---|
| A1 | Condition `linked` sur objets liés dans les transitions (+ dérogation, Studio) | 150-250 | 3-5 |
| A2 | Contrôle « présences non qualifiées » + décisions/actions via A1, côté réunion | 60-100 | 1-2 |
| A3 | Section de compte rendu `items` (type et états visés) | 80-120 | 1,5-3 |
| A4 | Empreinte de la source + refus de publication + migration | 100-150 | 2-3 |
| A5 | Export HTML du compte rendu, rangé comme pièce jointe, téléchargeable | 100-150 | 2-3 |
| A6 | Export DOCX (facultatif, si le modèle existant suffit) | 80-150 | 1,5-3 |
| A7 | Génération à la clôture (crochet) | ~30 | 0,5-1 |
| | **Total** | | **11,5-20 h** (≈ 8-14 h sans A6 ni A7) |

Raisonnement : ~25 lignes de code utile par quart d'heure d'agent, plus les essais (≈ la moitié du temps), la migration, les textes d'erreur en français et le Studio pour A1/A3. Le coût en « heures de processus » (fiche, relecture indépendante, suite complète de plus de 6 000 tests, voir `COMPARAISON_FPD_V19600_2026-10-25.md`) s'ajoute si on le garde : **non compté ici** [O]. Estimations non mesurées.

## (b) Pack de méthode (hors noyau)
Types Réserve et Remarque, catégories d'acteur, états, modèle de réunion avec sections `items` : **configuration pure** après A3, à valider par le propriétaire (CLAUDE.md : la méthodologie DSI n'entre pas dans le noyau).

## (c) Risques
1. A1 touche le contrat de méthode et trois appelants de `checkTransition` (items, synchronisation, tableur) : chevauchement possible avec d'autres chantiers → procédure `docs/chantiers/controle/PROCEDURE.md` et registre des responsabilités avant de lancer [N : non consultés dans cet essai].
2. Un changement de contrat de méthode impose un changement de version de format et de migration ; les méthodes publiées sont immuables (`simple.ts:4`).
3. L'empreinte (A4) : trop stricte, elle bloque la 2e version ; trop lâche, elle n'apporte rien. Décision à prendre.
4. L'export vers l'espace (A5) interagit avec la synchronisation des pièces jointes et les copies d'invités (`guestDocument`, `service.ts:1385+`) [N].
5. Estimations d'heures : fourchette large, fondée sur des tailles de code estimées, pas mesurées.

## Limites de l'essai
Lu : `method.ts`, `conditions.ts`, `method-model.ts`, `phases.ts`, `minutes.ts`, `config.ts`, `examples.ts`, parties de `service.ts` (réunions), `items.ts`, `print-html.ts`, `export-view.ts`, `export-target.ts`. Non lu : Studio (écrans), interface de saisie en séance, `docx.ts`, procédure de contrôle des chevauchements, branches non intégrées (CLAUDE.md demande de les chercher avant d'affirmer qu'une fonction manque : **non fait**, donc « absent » vaut pour la branche de base seulement). Suite complète non lancée.
