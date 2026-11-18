# IA-ANON — Données anonymisées avant l'IA et remplissage annulable

- **Branche** : `claude/ia-anon`
- **UC** : UC-41 (et UC-31, UC-32 pour les réunions)
- **État** : prévu — moment A du 2026-11-18 (D-256) ; passe à « actif » au lancement de la session
- **Niveau du modèle** : **niveau 3, Fable 5.2** (données personnelles), signalé au propriétaire
- **Mission** : Décision du propriétaire (2026-11-18, D-255/D-256, mot pour mot) : « si possible on envoi pas ces données
  on anonymise au maximum et l'ia créer les formules par exemple juste ou renseigne un champs mais ne garde rien en mémoire
  elle ecrit directement ». Principe validé : « Oui, ce principe » (étiquettes à la place des noms et des montants, calculs
  sur le PC, IA du PC en priorité, sinon service en ligne réglé pour ne rien conserver). Remplissage : « Remplit,
  annulable » (le champ est rempli tout de suite, marqué « rempli par l'assistant », un clic annule). Textes libres :
  « Masquer et montrer » (noms connus, adresses de courriel, téléphones et montants masqués ; la personne voit le texte
  exact qui part avant l'envoi). À construire, en cinq étapes numérotées, **chacune livrable seule** :
  1. **Étiquettes et aperçu exact (assistant Projet).** Avant tout envoi à une IA en ligne, le poste remplace les noms
     connus (liste des personnes, comptes, champs « personne »), les adresses de courriel, les téléphones et les montants
     par des étiquettes stables (« Personne 1 », « Montant A »…). La table de correspondance reste dans la mémoire du poste
     le temps d'une demande seulement : jamais envoyée, jamais écrite. La réponse est retraduite sur le poste. L'aperçu
     montre le texte exact qui part (étiquettes comprises).
  2. **IA du PC en priorité, « ne rien conserver ».** Une connexion locale (Ollama, LM Studio, adresse de ce poste) est
     proposée avant une connexion en ligne. Pour une connexion en ligne, la requête demande au service de ne rien conserver
     quand il le permet (paramètre documenté) ; sinon l'aperçu le dit honnêtement.
  3. **Remplissage annulable.** Quand l'assistant remplit un champ, il l'écrit tout de suite, marqué « rempli par
     l'assistant », annulable en un clic par l'historique existant. L'IA ne garde rien : aucune réponse gardée pour ce
     geste.
  4. **Réunions.** Même masquage pour le résumé (« Réunion — résumé ») et les actions (« Réunion — actions »).
  5. **Formules calculées sur le PC.** Pour un calcul, l'IA reçoit la structure (colonnes, types), jamais les valeurs, et
     rend une formule. La formule est vérifiée et appliquée sur le poste.

  L'anonymisation **s'ajoute** aux règles d'AP-T15 (classes de données, accord par classe) ; elle ne les remplace pas.

## Résultats attendus

- Étape 1 : sur serveur simulé « en ligne », aucun nom connu, courriel, téléphone ni montant du projet n'est dans le corps
  reçu ; le corps reçu est celui de l'aperçu ; la réponse affichée porte les vrais noms ; la table n'est dans aucune table,
  aucun fichier, aucune trace, aucun journal (essai qui fouille la base et le dossier de l'espace).
- Étape 2 : une connexion locale est choisie par défaut quand il y en a une ; l'aperçu d'une connexion en ligne dit si
  la demande « ne rien conserver » a été **envoyée** au service, ou qu'il n'en offre pas. Le texte reste prudent : la
  demande n'est **pas une garantie** (par exemple `store: false` d'OpenAI ne désactive pas toute conservation chez le
  service) ; l'écran et le guide ne promettent jamais que rien n'est gardé.
- Étape 3 : un champ rempli par l'assistant porte la marque ; « Annuler » rend la valeur d'avant par une écriture
  ordinaire, visible à l'historique ; un champ changé depuis n'est pas écrasé.
- Étape 4 : le texte de réunion envoyé est masqué ; les propositions d'actions et le résumé sont retraduits.
- Étape 5 : l'IA reçoit seulement clés, libellés et types ; la formule rendue est validée par les règles existantes et
  son résultat est calculé sur le poste.
- Chaque étape : essais rouges puis verts, e2e de son parcours, guide ch. 12 complété.

## Fichiers attribués (seuls modifiables)

- `src/core/providers/anonymize*.ts`
- `src/core/providers/retention*.ts`
- `src/core/providers/local-first*.ts`
- `src/core/providers/formula-request*.ts`
- `src/backend/modules/providers/anonymize*.ts`
- `src/backend/modules/providers/fill*.ts`
- `src/backend/modules/providers/formula*.ts`
- `src/backend/modules/providers/contexts/fill*.ts`
- `src/backend/modules/providers/contexts/formula*.ts`
- `src/core/contracts/api/assistantFill.ts`
- `src/renderer/features/providers/AnonymizedPreview*.tsx`
- `src/renderer/features/providers/AssistantFill*.tsx`
- `src/renderer/features/providers/FormulaByAssistant*.tsx`
- `src/renderer/features/providers/anonymize-texts.ts`
- `tests/unit/ia-anon-*.test.ts`
- `tests/integration/ia-anon-*.test.ts`
- `tests/unit-web/ia-anon-*.test.ts`
- `tests/e2e/ia-anon-*.spec.ts`
- `docs/chantiers/IA-ANON-DONNEES-ANONYMES.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/core/access/catalog.ts` : entrées des méthodes nouvelles `assistantFill.*`, dans un bloc commenté « Chantier
  IA-ANON », groupe existant « Utilisation de l'IA » (`providers`) ; aucun groupe nouveau.
- `src/core/contracts/api/index.ts` : lignes d'inscription du contrat `assistantFill.ts` (les lignes `ApiSpec` et
  d'export peuvent être prolongées, comme AP-T15 D8 ; dis-le au journal).
- `src/backend/modules/sync/recovery-fields.ts` : les seules entrées de tes méthodes nouvelles, placées **juste après le bloc
  `providers.*` (vers la l. 296)**, jamais en fin de table (RES-PERS2 ajoute à la suite du bloc RES-PERS, en fin de table).
- `src/renderer/features/providers/index.tsx` : inscription d'un emplacement du Studio (`studioInserts`, étape 5).
- `docs/guide/12-connecteurs-assistants.md` : un paragraphe par étape livrée (« Ce qui part vers l'IA en ligne »,
  « Remplir un champ avec l'assistant », « Formule proposée par l'assistant »), **dans la section « Assistants de projet,
  d'administration et « Réunion — résumé » » (l. 378 et suivantes) seulement** ; les sections Jira et Trello (CONN-JT2) et
  Outlook (CONN-M365-2) ne sont pas à toi.

## Passages bornés

- `src/backend/modules/providers/ask-service.ts` (zone AP ; AP-T15 clos) : appeler le masquage après la construction du
  contexte et avant `ledger.chatRequest` (l. 140-141), **question comprise** ; retraduire `reply.text` avant `readAnswer`
  (l. 281) ; empreinte de l'aperçu (l. 144) calculée sur le texte masqué. Aucune autre modification.
- `src/backend/modules/providers/service.ts` (zone AP) : dans `#prepare` (l. 844-891), masquer `p.text` avant
  `splitForAssistant` (l. 869) pour une connexion en ligne ; dans `run`, retraduire chaque réponse avant
  `parseMeetingActions` (l. 1007). Passer l'option « ne rien conserver » aux deux `buildChatRequest` (l. 871 et
  l. 1348). Rien d'autre (le moteur local de transcription reste à M, transféré à COORD).
- `src/backend/modules/providers/contexts/meeting.ts` (zone AP) : masquer `body` (l. 61) avant le délimiteur (l. 68) ; une
  mention de l'aperçu. Rien d'autre.
- `src/backend/modules/providers/contexts/index.ts` (zone AP) : inscription des constructeurs `fill` et `formula`.
- `src/backend/modules/providers/index.ts` (zone AP) : gestionnaires `assistantFill.*` ; table nouvelle dans
  `stationTables` ; `'assistantFill.*'` dans `uncapturedMethods` si l'essai du début le confirme (voir précisions).
- `src/backend/modules/providers/migrations.ts` (zone AP) : une migration nouvelle à la fin (table des marques de
  remplissage), aucune migration existante modifiée.
- `src/core/providers/protocols.ts` (zone AP) : une option facultative « ne rien conserver » dans `EndpointSettings`
  (l. 37-43), lue par `chatBody` (l. 138-156) **seulement** quand elle est posée ; sans elle, corps inchangé octet pour
  octet.
- `src/core/providers/ask.ts` (zone AP) : seulement l'ajout des tâches `project.fill` et `project.formula` à `ASK_TASKS`
  (l. 57-71), si le contrat `providers.ts` n'a pas à changer pour cela ; sinon demande.
- `src/renderer/features/providers/ProjectAssistantPanel.tsx` (zone AP) : choix par défaut local d'abord (l. 170) ; montage
  de l'aperçu masqué (l. 66-105) et de la liste « Champs remplis par l'assistant » avec « Annuler ».
- `src/renderer/features/providers/AdminAssistantPanel.tsx` (l. 139) et `AssistantsTab.tsx` (l. 176) (zone AP) : choix par
  défaut local d'abord ; rien d'autre.
- `src/renderer/features/meetings/MinutesAiSummary.tsx` (zone COORD) : choix par défaut local d'abord (l. 65), par l'aide
  pure de `src/core/providers/local-first.ts` ; rien d'autre.
- `src/renderer/features/types.ts` (zone COORD) : un point d'extension facultatif nouveau pour la fiche d'un élément
  (par exemple `itemFieldMarks`), ajout seul, commenté au nom du chantier.
- `src/renderer/features/projects/ItemEditor.tsx` (zone COORD) : montage de ce point d'extension près du champ et de
  l'historique (l. 541-553) ; aucune autre ligne. Le module `projects` n'importe pas `providers`
  (`scripts/check-boundaries.mjs`, l. 122-126) : passe par `registry`.
- `src/renderer/features/registry.ts` (zone COORD) : une fonction de lecture du point d'extension nouveau, à côté de
  `studioInserts()` et `meetingPanels()` (l. 70-81), sur le même modèle ; rien d'autre.
- `src/renderer/features/providers/MeetingProposalsPanel.tsx` (zone AP) — **seulement si** l'aperçu des actions de réunion ne
  montre pas déjà le texte masqué venu du serveur (vérifie-le d'abord par un essai) : l'affichage de ce texte ; rien d'autre.

## Règles de la session (communes aux chantiers de D-256)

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

## Précisions du moment A pour IA-ANON

**À lire d'abord** : `docs/chantiers/AP-T15-DONNEES-IA.md` (en entier : limites, D4, D6, D10) et
`docs/chantiers/RES-PERS-PERSONNES.md` (liste des personnes, alias). Zone AP « actif » mais sans activité ; l'orchestrateur
annonce tes passages à sa fiche.

**Ordre et livraison.** Livre et pousse les étapes dans l'ordre 1, 2, 4, 3, 5 (3 et 5 demandent plus de passages). Une
étape est close par ses essais et son e2e ; écris au journal l'étape atteinte. Si le temps manque, 1 et 2 livrées valent
mieux que cinq étapes à moitié.

**Étape 1 — points d'appui.**
- Chemin d'envoi : `ask-service.ts` l. 131-160 (`#prepare`), 186-232 (`#send`), 281 (`readAnswer`), 293-305 (réponse
  gardée, T6). La réponse gardée et la question gardée sont celles **retraduites** (elles restent sur le poste).
- Le corps de l'envoi doit être **identique** à celui de l'aperçu : seul le jeton du délimiteur est repris
  (`#remember`/`#recall`, l. 419-432). Les étiquettes doivent donc être **déterministes** (même contexte → même table,
  par exemple dans l'ordre de première apparition). Ne garde jamais la table dans `#previews` : elle est recalculée à
  l'envoi.
- Noms connus : liste des personnes **par ses seules fonctions exportées** (`src/core/people/index.ts`) — lue comme
  `src/backend/modules/finance/service.ts:59` :
  `this.s.service<PeopleDirectorySource>(PEOPLE_DIRECTORY_SERVICE, () => NO_PEOPLE_SOURCE).directory()` ; alias regroupés par
  `personResolver(dir).canonical` / `namesOf` (même personne → même étiquette). Comptes : par une lecture d'API que le
  compte appelant a le droit de faire (jamais une table d'un autre module). Valeurs des champs « personne » du contexte.
- Comparaison des noms : `normalizeName` et `sameName` (`src/core/domain/workcal-resolve.ts:45-49`). **Pas une quatrième
  façon de comparer les noms** (CH-12). Remplace les noms les plus longs d'abord, en mots entiers.
- Ne réutilise **pas** `src/backend/modules/backup/anonymize.ts` (zone SAV, pseudonymes d'export ; un module backend
  n'importe pas un autre module) : lis-le pour les cas limites (variante de casse, noms orphelins), c'est tout.
- Texte du contexte : `buildContextPack` (`context-pack.ts:89`) retire `[`, `]`, `<`, `>` par `neutralize` (l. 76-80,
  privée) ; les références citées `[A-12]` ne doivent **jamais** être masquées (sinon les sources vérifiées tombent).
  Masque **après** le paquet et après `applyDataClasses` (`contexts/classes.ts:105`), sur le texte entier.
- Un texte qui contient déjà « Personne 1 » ou « Montant A » : il faut l'échapper ou choisir des étiquettes qui ne s'y
  trouvent pas ; une étiquette inconnue dans la réponse reste telle quelle, avec une mention.
- Ce que l'anonymisation corrige : la limite d'AP-T15 « un nom écrit dans un titre part toujours ». Ce qu'elle ne
  change pas : une classe non cochée ne part toujours pas ; l'accord par classe reste exigé.
- « En ligne » = `sendsOutside` vrai (`service.ts:450`, `880`, `1333` ; `src/core/providers/endpoint.ts:18-26`). Les
  assistants Administration (clés de méthode seulement) n'ont pas de données personnelles : dis-le, ne les masque pas.

**Étape 2 — points d'appui.**
- Catalogue : `src/core/providers/catalog.ts:171-196` (Ollama, LM Studio). Choix par défaut aujourd'hui : la première
  connexion de la liste (`ProjectAssistantPanel.tsx:170`, `AdminAssistantPanel.tsx:139`, `AssistantsTab.tsx:176`,
  `MinutesAiSummary.tsx:65`). Une seule aide pure `local-first.ts`, appelée par les quatre (CH-12).
- « Ne rien conserver » : pour chaque protocole de `protocols.ts` (`openai`, `anthropic`, `gemini`, `azure-openai`), cherche
  le paramètre **dans la documentation officielle** et cite l'adresse dans le guide et au journal. Pour OpenAI, `store:
  false` est un candidat à vérifier. Un protocole sans paramètre documenté : rien n'est ajouté, et l'aperçu le dit
  (« Ce service ne propose pas de réglage pour ne rien conserver ; ses conditions s'appliquent. »). N'invente aucun
  paramètre. `azure-openai` partage la branche de `openai` dans `chatBody` : traite-le à part.
- **Piège** : le paramètre n'est ajouté que pour une connexion en ligne. Ollama et LM Studio passent par le protocole
  `openai` en boucle locale : leur corps ne change pas. Sans l'option, le corps reste identique octet pour octet (essais
  qui figent le corps, par exemple `tests/unit/providers.test.ts`).

**Étapes 1, 2 et 4 — piège des essais.** Les serveurs simulés écoutent sur `127.0.0.1` : ils comptent comme « ce poste »
(`sendsOutside` faux) et ne déclencheraient pas le masquage. Trouve un moyen d'essai honnête **sans variable
d'environnement lue par le produit** : par exemple un nom en `*.localhost` (traité comme hors du poste,
`endpoint.ts:21-22`) s'il se résout ici, ou un transport injecté dans un essai d'intégration. Dis au journal lequel.

**Étape 3 — points d'appui.**
- Il n'existe **pas** d'« annuler » générique : l'historique (`history.list`, `ItemEditor.tsx:134` et 541-553) montre les
  événements et leurs `changes` (`before`, `after` : `src/core/contracts/entities.ts:787-810`). L'annulation est une
  écriture ordinaire qui remet `before`, seulement si la valeur actuelle est encore `after` et la révision attendue
  (sinon refus clair, rien n'est écrasé).
- Modèle à reprendre (CH-12) : le lot d'import relie ses écritures par `correlationId` et sait les défaire
  (`src/backend/modules/imports/service.ts:919-946` ; `revert`, l. 1499-1553 ; option de service `correlationId`,
  `src/backend/modules/core/items.ts:285-296`). Mais une écriture par `this.s.items` ne passe pas par les contrôles du
  compte : refais d'abord le contrôle d'accès (`ctx.app.checkAccess`, `providers/index.ts:61`) et l'écriture permise
  (`assertWritable`), ou écris par `ctx.app.call('items.update', …)`. Décide par un essai rouge et dis-le au journal.
- La marque « rempli par l'assistant » : une table propre au poste (identifiant de l'élément, clé du champ, événement ou
  corrélation, date, compte) **sans aucune valeur** — les valeurs sont dans l'historique. L'IA ne garde rien : pour ce
  geste, aucune ligne dans `provider_answers`.
- **Piège équipe** : vérifie par un essai rouge, au début, ce que devient en équipe une écriture d'élément faite depuis
  une méthode non captée (`uncapturedMethods`). L'écriture du champ doit partir comme un `items.update` ordinaire ; la
  marque reste propre au poste tant que le partage est en pause. Si ce n'est pas possible sans toucher `sync/**`, livre
  le remplissage en espace individuel seulement et écris une demande.
- Champs calculés exclus (`rejectComputedFields`, `src/core/domain/item-decisions.ts:59`).

**Étape 4 — points d'appui.** Résumé : `contexts/meeting.ts:60-68` (une demande, espace individuel seulement, l. 52) ; la
réponse est retraduite avant `readAnswer` (`ask-service.ts:281`, `plain`). Actions : `service.ts` `#prepare`
(`splitForAssistant`, l. 869-871) puis `run` ; le chemin imbriqué `recordings.extractActions`
(`src/core/access/partial-write.ts:97-100`) passe par le même `#prepare`. `parseMeetingActions` compare la réponse au
texte source (`service.ts:1007`, `sourceParts`) : compare la réponse **retraduite** au texte **d'origine**, ou la réponse
masquée au texte masqué, mais jamais l'un avec l'autre. Les responsables proposés (« Personne 2 ») sont retraduits avant
la création des propositions.

**Étape 5 — points d'appui.** Moteur existant, **à ne pas réécrire** (CH-12) : `evaluateExpression`, `formulaOrder`,
`applyFormulas`, `COMPUTABLE_TYPES` (`src/core/domain/expressions.ts:20`, 111, 155, 167) ; schéma `ExpressionSchema`
(`src/core/contracts/method.ts:203`, champ `formula` l. 86) ; validation de la méthode
(`src/core/domain/method-validation.ts`). L'IA reçoit clés, libellés et types des champs du type choisi (aucune valeur,
aucun titre d'élément) et rend une expression JSON ; le poste la valide par ces fonctions et montre le résultat calculé
sur quelques éléments du projet, sans rien envoyer. Point d'entrée sans toucher au Studio : un emplacement
`studioInserts` (`src/renderer/features/types.ts:66-85`, exemple `src/renderer/features/packs/StudioInsert.tsx`) qui rend
un brouillon modifié, appliqué comme une modification ordinaire du brouillon. **Rien n'est publié** : la publication
reste un geste humain.

**Contrat.** `src/core/contracts/api/assistantFill.ts` est **nouveau et à toi** (méthodes `assistantFill.*` : aperçu et
remplissage, marques, annulation, aperçu et proposition de formule). N'élargis pas `providers.ts` (non attribué) : un
manque va en demande, comme AP-T15 D4 et D10. Écris dans ta fiche le texte de ta ligne du journal des contrats.

**Inventaires et essais qui figent une liste** (deviendront rouges ; à mettre en Demande avec la ligne exacte,
l'orchestrateur les adapte) :
- `src/backend/modules/sync/recovery-fields.ts` (tes seules entrées) ; `tests/integration/recovery-fields-inventory.test.ts`
  et `tests/integration/f3b-garde-inventaire.test.ts` (chaque méthode nouvelle classée).
- `tests/unit/migrations-frozen.test.ts` (`INTEGRATED`, empreinte relevée par `MIGRATIONS_FINGERPRINTS_OUT`) ;
  `tests/integration/providers-migration-0003.test.ts` (liste des migrations `providers`). **Numéro** : la dernière
  migration est `providers.0005_data_settings` (`migrations.ts:170`) ; AP-T15 D10 proposait aussi une `0006` : prends le
  numéro libre au lancement et dis-le.
- `tests/integration/connectors-portees.test.ts:66` (tables et méthodes non captées du module `providers`) ;
  `tests/integration/connectors-station.test.ts`.
- `tests/unit/providers-ask-contract.test.ts:116` (méthodes servies par le module `providers` : ajouter
  `assistantFillParams`).
- `tests/unit/presets-sans-assistant.test.ts` (toute lecture nouvelle du groupe « Utilisation de l'IA ») ;
  `tests/unit/access.test.ts` (plafonds éventuels).
- Catalogue des droits `src/core/access/catalog.ts` : bloc « Chantier IA-ANON » après celui d'AP-T15 (l. 598-604),
  groupe `providers`, **aucun groupe nouveau** dans `ACCESS_GROUPS`. Remplir un champ et annuler sont des **écritures**
  sur le projet : porte-les comme telles (portée projet), pas comme des lectures.
- Si tu ajoutes des tâches à `ASK_TASKS` : `tests/unit/providers-consent.test.ts` (l. 36 et 149) et l'écran de l'accord
  (`AssistantConsentChoices.tsx`, non attribué) — la case d'accord de ces tâches est une demande.

**Voisins de cette vague.** RES-PERS2 tient `src/core/people/**` (chefs de projet, refus de fusion mémorisé) : ne lis que
les exports ; si une signature change, adapte ton seul appel. BAO-20 (éditeur riche, étude) : un texte long riche
deviendra du texte à masquer. BAO-25 (sondages, étude) : réponses nominatives, hors de ce chantier. CONN-M365-2 : aucun
fichier commun attendu.

## Limites connues dès le moment A

- **Transcription en ligne** : elle envoie la voix (`providers/catalog.ts` l. 239, `recordings/service.ts` l. 1224), donc les
  noms prononcés, sans masquage possible. En attendant la réponse du propriétaire (question 7), rien ne change dans le choix
  du moteur ; écris cette limite au guide (section des assistants) et, si un écran de transcription en ligne est dans tes
  fichiers, un avertissement clair. Aucun changement de la zone de transcription (M, transférée à COORD).

## Demandes au coordinateur

(aucune pour l'instant)

## Questions au propriétaire

1. **Montants** : étiquette seule (« Montant A ») ou ordre de grandeur (« Montant A, environ 10 000 € ») ? L'étiquette seule
   protège plus ; l'ordre de grandeur laisse l'IA comparer. **En attendant (choix prudent de l'orchestrateur, D-256)** : étiquette seule.
2. **IA du PC** : faut-il aussi masquer quand la connexion est locale (Ollama, LM Studio) ? Proposé : non, les données
   restent sur le poste.
3. **Adresses postales** : à masquer aussi, ou seulement les adresses de courriel ? **En attendant (choix prudent, D-256)** :
   masquer aussi les adresses postales reconnues, sans promettre de toutes les trouver (le guide le dit).
4. **Champs que l'assistant peut remplir** : tous les champs modifiables non calculés, ou seulement les textes (court et
   long) ? Un champ « personne » rempli par l'assistant est-il permis ? **En attendant (choix prudent, D-256)** : seulement
   les textes (court et long) ; aucun champ « personne ».
5. **Formule** : où la poser ? Proposé : dans le brouillon d'une méthode (Studio), publiée ensuite par une personne.
   Autre choix : une colonne calculée dans une vue du projet.
6. **En équipe** : la marque « rempli par l'assistant » reste propre au poste tant que le partage est en pause (les
   autres postes voient une modification ordinaire). Cela vous convient-il ?
7. **Transcription en ligne** : elle envoie la voix, donc les noms prononcés, sans masquage possible. Faut-il la réserver au
   moteur du PC, ou seulement le dire avant l'envoi ? Sans réponse : rien ne change, la limite est écrite au guide.

## Journal

- 2026-11-18 — fiche écrite au moment A (D-256).
- 2026-11-18 — session IA-ANON lancée ; `check-overlaps --statique --chantier IA-ANON` avant le premier changement : « aucun chevauchement trouvé » (0 bloquant, 13 informations d'attribution double AP / IA-ANON). **Étape 1 livrée** (étiquettes et aperçu exact, assistant « Projet ») : détail au compte rendu de fin de session ci-dessous.
- 2026-11-18 — **Étape 2 livrée** (IA du PC en priorité, demande « ne rien conserver ») : détail au compte rendu de fin de session.
- 2026-11-18 — **Étape 4 livrée** (réunions : résumé et actions masqués en ligne, retraduits sur le poste) : détail au compte rendu de fin de session.
- 2026-11-18 — **Étape 3 livrée en espace individuel** (remplissage annulable ; refusé en espace d'équipe) : détail au compte rendu de fin de session.
