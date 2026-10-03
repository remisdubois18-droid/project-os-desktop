# Contrats communs — référence pour le travail parallèle

Version des contrats : **1** (2026-09-26). Responsable unique de tous les contrats partagés : **la session de
coordination**. Un chantier ne modifie jamais un contrat partagé : il écrit une *demande de modification* dans sa
fiche (`docs/chantiers/<X>.md`, section « Demandes au coordinateur ») et contourne provisoirement dans son module.

## 1. Inventaire des contrats

| Contrat | Fichier(s) | Contenu | Responsable |
|---|---|---|---|
| Modèle de méthode | `src/core/contracts/method.ts` | Format `project-os/method` v1 : champs, types d'objets, traits, rôles, workflows, conditions, vues, phases, blocs `modules` | Coordination |
| Entités d'exécution | `src/core/contracts/entities.ts` | Espace, méthode stockée, projet, objet, provenance, lien, proposition, événement, notification | Coordination |
| Erreurs | `src/core/contracts/errors.ts` | Codes stables, `PosError`, `Issue` | Coordination |
| API du noyau | `src/core/contracts/api/core.ts` | `app.*`, `profile.*`, `workspace.*`, `methods.*`, `projects.*`, `items.*`, `links.*`, `proposals.*`, `history.*` | Coordination |
| API du shell desktop | `src/core/contracts/api/shell.ts` | Dialogues natifs, ouverture de fichiers de l'espace | Coordination |
| API de module | `src/core/contracts/api/<module>.ts` | Méthodes `<module>.*` | **Le chantier du module** |
| Pont interface | `src/core/contracts/bridge.ts` | `window.projectOs` : `invoke`, `on`, événements | Coordination |
| Format d'espace | `src/backend/workspace/layout.ts` | Dossier, manifeste v1, base, `files/`, verrou ; magasin réservé `files/.contents` (`CONTENTS_DIR`, C5, §9) | Coordination |
| Capture, fichiers par empreinte, contenu partagé | `src/core/contracts/capture.ts`, `src/backend/modules/types.ts` (`ReplicationDeclaration`, `ModuleContext.files`) | Opération = appel de premier niveau ; règles de capture ; `FileRef` ; états du contenu partagé ; déclarations `stationEventKinds`, `sharedContent`, `managedFiles` (§9) | Coordination |
| Module backend | `src/backend/modules/types.ts` | `BackendModule` : `id`, `migrations`, `createHandlers`, `onSessionOpen`, `beforeMigrate` (synchrone ou asynchrone, EC-25), `guardApi` (contrôle d'accès de tout appel d'API, appels imbriqués compris, 2026-09-28) | Coordination |
| Coffre des secrets du poste | `src/backend/app/secrets.ts`, `ModuleContext.secrets` | `SecretStore` ; chaque module reçoit dans **son** contexte une vue limitée à ses clés `<module>/…` (`ctx.secrets`) ; le coffre complet n'est conservé ni exposé par l'application ; jamais en clair, jamais dans un espace | Coordination |
| Précisions des capacités | `src/core/access/**` | Libellé, nature, portée des méthodes d'API ; catalogue déduit de `API_PARAM_SCHEMAS` ; règle par défaut (RC-03) | **Chantier K** (seul) |
| Module d'interface | `src/renderer/features/types.ts` | `FeatureModule` : sections d'espace, onglets de projet, `ProjectContext` | Coordination |
| Méthodes fournies | `src/core/methods/builtin/*.ts` | `builtin.simple`, `builtin.blank` | Coordination |

## 2. Modèle de données

Voir `ARCHITECTURE.md` §3. Règles à respecter par tous les modules :

1. **Un objet métier = un `Item`** (identifiant UUID v7, référence lisible). Une réunion, une décision, un risque sont
   des objets de types configurés. Un module peut stocker des *compléments* (ordre du jour, notes, pièces jointes)
   dans ses propres tables, rattachés à l'identifiant de l'objet, mais ne crée pas d'entité concurrente.
2. **Aucune écriture hors transaction ni sans événement** : utiliser `session.tx(() => { …; session.record({...}) })`.
3. **Aucun libellé métier dans le code** : s'appuyer sur les traits, rôles et catégories d'état ; lire les libellés
   dans la définition de méthode.
4. **Valeurs de champs** validées par `applyFieldPatch` / `initialFieldValues` (`src/core/domain/fields.ts`).
5. **Propositions** : tout ce qui vient d'une réunion, d'un import ou d'une IA et doit devenir officiel passe par
   `proposals.create` puis une acceptation humaine explicite (`proposals.accept`). **Import confirmé** (réponse
   H-5 du 2026-09-27, hypothèse réversible) : la confirmation explicite de l'aperçu d'import vaut acceptation
   humaine, à quatre conditions :
   1. l'état visé est montré ligne par ligne ;
   2. une ligne qui arrive dans un état terminé d'un type de trait `decision` est signalée « décision importée comme
      prise » et demande une confirmation distincte ;
   3. la provenance (`import`), le fichier, la ligne et l'auteur de la confirmation sont enregistrés ;
   4. aucune condition de transition n'est contournée.

   **Synchronisation confirmée d'un connecteur** (revue du lancement de J, 2026-09-27, hypothèse réversible) : la
   confirmation explicite de l'application d'une synchronisation (UC-39) vaut acceptation humaine, aux mêmes quatre
   conditions : changements et états visés montrés ligne par ligne, conflits tranchés un à un ; décision arrivant
   dans un état terminé signalée et confirmée à part ; provenance `connector` (connexion, synchronisation, source
   lisible) et auteur de la confirmation enregistrés ; aucune condition de transition contournée.

   **Application par politique** (RC-01, RC-04 du 2026-09-28) : pour un connecteur, un import planifié, une
   extension ou un automatisme **non IA**, une politique explicite (de la connexion, de l'extension), accordée par une
   permission (R-21), peut autoriser l'application **sans confirmation de chaque synchronisation**, aux conditions
   suivantes :
   1. exécution par les services du noyau, avec les mêmes contrôles qu'une saisie ; aucune condition de transition
      contournée ;
   2. provenance (connexion ou extension, source lisible) et compte qui a configuré la politique enregistrés ; trace
      dans l'historique ;
   3. réversible quand c'est possible ;
   4. **confirmation des opérations sensibles**, désignées par la politique ; à défaut de choix, **au minimum** :
      suppression ou archivage d'un objet, écrasement d'une valeur modifiée des deux côtés, décision arrivant dans un
      état terminé ; **plus** celles que fixe la conception du domaine (`conception/FOURNISSEURS.md` §3.1 : premier
      envoi hors du poste, élargissement du périmètre ; `conception/EXTENSIONS_CODE.md` §3.1 : action en masse,
      première écriture hors du périmètre) — valeurs prudentes par défaut, réversibles.

   Sans politique, la confirmation ligne par ligne ci-dessus s'applique. Les **sorties d'IA** passent toujours par
   `proposals.create` et une acceptation humaine (D-08). Qui peut confirmer un import ou une synchronisation, ou
   configurer une politique, relève des droits (R-03, R-21).
6. **Liens** : genres du noyau `relates`, `depends_on`, `produced_by`, `decided_in` ; genres propres à un module
   préfixés (`meetings.agenda_item`).

## 3. Persistance locale

- Migrations : `src/backend/modules/<module>/migrations.ts`, identifiants `<module>.NNNN_nom`, **jamais modifiées
  après fusion** ; tables préfixées par le module (`meeting_…`, `backup_…`).
- Fichiers gérés : sous `files/<module>/…` dans le dossier de l'espace, métadonnées en base.
- Interdits : écrire hors du dossier de l'espace (sauf export explicite choisi par l'utilisateur), modifier
  `events`, modifier une version de méthode publiée, contourner le verrou. Exception consignée (revue du moment C de I,
  C-I-11) : des fichiers de travail peuvent être écrits dans le dossier temporaire du système pendant une opération
  (sauvegarde, inspection et installation d'une extension) et sont supprimés à sa fin, y compris en cas d'échec.
  Connecteurs par fichiers (UC-39) : le fichier d'échange d'une connexion est choisi par l'utilisateur hors de l'espace
  et réécrit à chaque synchronisation confirmée ; l'écriture passe par un fichier temporaire placé à côté
  (`.project-os-tmp`), puis un renommage, la version précédente étant copiée dans l'espace (revue du moment C de J).
- Sauvegarde automatique avant migration : via le crochet `beforeMigrate` (module `backup`), asynchrone depuis l'écart
  EC-25 : progression annoncée à l'ouverture (`workspace.opening`), annulable jusqu'au début des migrations.

## 4. Configuration des méthodes

- Format `project-os/method` v1 (`method.ts`) ; validation structurelle (zod) + cohérence croisée
  (`validateMethodDefinition`).
- Cycle : brouillon (`methods.createDraft`, `updateDraft`) → publication immuable (`methods.publish`) →
  import sans remplacement silencieux (`methods.importDefinition`).
- Configuration propre à un module : bloc `modules.<id>` de la définition, validé par le module ; en son absence, le
  module applique un comportement par défaut documenté.
- Toute modification d'une méthode fournie incrémente sa version (les versions déjà installées restent intactes).

## 5. Interfaces entre modules

### Backend

```ts
// src/backend/modules/<module>/index.ts
export const monModule: BackendModule = {
  id: 'monmodule',
  migrations: [/* monmodule.0001_… */],
  createHandlers: (ctx) => ({ 'monmodule.faire': (p) => ctx.requireSession()… }),
};
```

Un module peut utiliser : les services du noyau (`session.items`, `session.projects`, `session.links`,
`session.proposals`, `session.history`, `session.methods`), `session.db` pour **ses propres tables**, `ctx.app`
(espaces, profil). Il ne peut pas importer un autre module.

### Interface

```ts
// src/renderer/features/<module>/index.tsx
export const monFeature: FeatureModule = {
  id: 'monmodule',
  sections: [{ key: 'monmodule', label: '…', order: 20, render: () => <MaPage /> }],
  projectTabs: [{ key: 'monmodule', label: '…', order: 10, isAvailable: (ctx) => …, render: (ctx) => <MonOnglet ctx={ctx} /> }],
};
```

Un module d'interface appelle l'API par `call('<méthode>', params)` (`src/renderer/api/client.ts`), charge ses données
avec `useQuery` (rechargement automatique après écriture), réutilise `components/` et, en lecture seule,
`features/projects` (ex. `StateBadge`, `ItemEditor` via `ctx.openItem`). Styles : fichier CSS du module, classes
préfixées par l'identifiant du module ; ne pas modifier `styles.css`.

## 6. Critères de qualité (définition de « terminé » technique)

Un chantier ne demande l'intégration que si **tout** est vrai :

1. `npm run verify` passe (types, frontières, tests unitaires/intégration, e2e Electron).
2. Chaque UC revendiqué a **au moins un parcours e2e** dans l'application assemblée et des tests d'intégration des
   règles (cas nominal + erreurs principales + persistance après réouverture quand c'est pertinent).
3. Erreurs : codes du contrat, message compréhensible en français, aucun échec silencieux, aucune écriture partielle.
4. Accessibilité : champs étiquetés, navigation clavier, focus géré dans les dialogues, information jamais portée par
   la seule couleur.
5. Interface en français ; libellés neutres quand ils dépendent d'un type configuré (pas de « Nouvelle risque »).
6. Aucune dépendance nouvelle sans revue de licence consignée (licence permissive pour ce qui est distribué) ;
   `npm run licenses` passe.
7. Aucun appel réseau dans un parcours essentiel ; aucune fonction essentielle dépendante d'une IA.
8. Fiche de chantier à jour : UC couverts, fichiers, commandes exécutées et résultats, limites, questions ouvertes.

Statuts de suivi (`DELIVERY_PLAN.md`) : `non commencé`, `en conception`, `en développement`, `intégré`, `vérifié`,
`bloqué`. **Intégré** = fusionné dans la branche de coordination et tests verts sur l'assemblage ; **vérifié** = en plus,
parcours e2e de l'UC passé sur l'application assemblée (et, pour UC-01, sur Windows).

## 7. Processus de modification d'un contrat

1. Le chantier décrit le besoin dans sa fiche (contexte, proposition, compatibilité).
2. La coordination tranche, modifie le contrat sur la branche de coordination, incrémente le journal ci-dessous.
3. Les chantiers fusionnent la branche de coordination dans leur branche.
Changement additif = même version de contrat ; changement incompatible = nouvelle version + migration.

## 8. Journal des contrats

| Date | Contrat | Changement | Compatibilité |
|---|---|---|---|
| 2026-09-26 | Tous | Version 1 initiale (tranche 1) | — |
| 2026-09-26 | API noyau | Ajout `methods.importDefinition`, `app.startup` | Additif |
| 2026-09-26 | Module backend | Ajout du crochet `beforeMigrate` | Additif |
| 2026-09-26 | Méthode | Ajout de l'indicateur facultatif `blocked` sur les états de workflow (blocages du cockpit, UC-15) | Additif |
| 2026-09-26 | Méthodes fournies | `builtin.simple` 1.1.0 (état « Bloquée » marqué `blocked`) ; 1.0.0 figée et toujours installée ; empreintes des versions figées vérifiées par `tests/unit/builtin-frozen.test.ts` | Additif |
| 2026-09-26 | Méthode | UC-11 : champs calculés (`FieldDef.formula`, expressions déclaratives), comparaison entre champs dans les conditions (`otherField`), contrôles de cohérence par type (`rules`, gravité `error`/`warning`), transitions dérogeables (`derogable`) | Additif |
| 2026-09-26 | API noyau / entités | `items.transition` accepte `derogation: { reason }` ; `TransitionOption.derogable` ; détails `TRANSITION_BLOCKED` : `{ reasons, derogable }` | Additif |
| 2026-09-26 | Méthodes fournies | `builtin.simple` 1.2.0 : durée calculée, contrôle « échéance ≥ début », alerte « action en cours sans responsable » ; 1.1.0 figée | Additif |
| 2026-09-28 | Module `sync` (K) ; contrôle d'accès (K) | Intégration de la relance 4 de la mission 2 de K (`6b5b23c`, tête `5a3c5b2`) : point de synchronisation lancé avec `POS_SYNC_HOST=localhost` sans TLS → écoute sur `127.0.0.1` (`listenHost`) ; adresse liée contrôlée par `classifyAddress` (`addresses.ts`, N) ; cible d'accès prudente (tout l'espace) si le crochet `resolveAccessTarget` d'un module rend un objet d'un autre projet que le sien ; préparer ou envoyer à un assistant reste une permission du projet (un compte limité à une réunion transcrit, n'extrait pas) | aucune méthode ni schéma modifié |
| 2026-09-28 | Module `extensions` (N) | Intégration de la relance 3 de la mission 2 de N (`dbe2755`, tête `3d22cf3`) : nom de capacité borné à 64 (`CAPABILITY_NAME_MAX`) au code d'appel isolé (refus `malformed` « Nom de capacité invalide (1 à 64 caractères) : l'appel n'est pas envoyé ») et au courtier ; appel sérialisé une seule fois, **message entier** (enveloppe comprise) mesuré avant l'envoi contre `CALL_PARAMS_MAX_BYTES` (réserve M2R3-N-1) ; message d'arrêt : « (10 s) » sans attente décomptée, « (10 s, attente du choix non comptée) » après une pause mesurée, « mesure du calcul perdue pendant l'attente du choix, processus arrêté par prudence » | nouveau refus explicite ; texte d'arrêt changé ; aucune migration |
| 2026-09-28 | Module `recordings` (M) | Intégration de la relance 5 de la mission 2 de M (`50845c8`, tête `9630da3`) : à la remise du jeton (`recordings.redeemSendConsent`), un audio supprimé par la conservation est refusé avec sa cause (« L'audio a été supprimé (conservation) le … : rien n'est envoyé. »), reprise dans la trace `failed` | message précisé, signature inchangée ; aucune migration |
| 2026-09-28 | Module `sync` (K) ; contrôle d'accès (K) | Intégration de la relance 5 de la mission 2 de K (`1b36e99`, tête `d79a0fc`) : point de synchronisation sans TLS → `POS_SYNC_HOST` limité à `localhost` ou à une adresse IP littérale de la boucle locale (`[::1]` ramené à `::1`) ; tout autre hôte est refusé avant l'écoute (sortie 2, sans résolution de nom) ; une erreur d'écoute donne un message lisible et la sortie 2. Refus d'accès sur une réponse contradictoire d'un module : motif « données incohérentes ». Texte de portée du catalogue (`access.catalog`) de `recordings.previewExtraction` et `recordings.extractActions` complété (permission d'assistant sur le projet) | aucune méthode ni schéma modifié ; champ interne `note` des précisions, marque interne `incoherent` de la cible |
| 2026-09-28 | Module `extensions` (N) | Intégration de la relance 4 de la mission 2 de N (`dd14b9d`, tête `662378d`) : `CALL_PARAMS_MAX_BYTES` (48 Kio) porte sur les **paramètres seuls** en JSON (octets UTF-8), mesurés au code d'appel isolé avant l'envoi (refus `limit` « Paramètres trop volumineux (N octets en JSON ; 48 Kio au plus) : l’appel n’est pas envoyé. ») et au courtier ; message construit autour du texte mesuré (réserve M2R3-N-1 levée ; remplace « message entier » de la ligne de la relance 3) ; nom de capacité : motif `CAPABILITY_NAME_PATTERN` `^[a-z0-9._]{1,64}$` avant l'envoi (refus `malformed` « Nom de capacité invalide (1 à 64 caractères parmi a-z, 0-9, « . » et « _ ») : l’appel n’est pas envoyé. » ou « Nom de capacité illisible : l’appel n’est pas envoyé. ») et au courtier (`malformed`) ; journal en ASCII imprimable ; message d'arrêt neutre « (10 s) » dès qu'une pause n'a pas pu être mesurée | refus plus stricts du nom ; texte de refus changé ; aucune migration |
| 2026-09-28 | Module `recordings` (M) | Intégration de la relance 6 de la mission 2 de M (`615d1a2`, tête `b7be10e`) : trace `failed` de la transcription avec un champ `cause` (cause du refus à la remise, sinon « échec de l'envoi ou du moteur ») ; les refus de `recordings.redeemSendConsent` et les refus d'accord d'enregistrement portent `details.cause` (sauf « fichier audio introuvable », réserve M2R6-M-3) ; commentaires de `recordings.transcribe`, `recordings.redeemSendConsent`, `recordings.sendAllowed` complétés | forme des méthodes inchangée (vérifiée : code identique sans commentaires) ; aucune migration |
| 2026-09-28 | Point de synchronisation (K) | Intégration de la relance 6 de la mission 2 de K (`b556182`, tête `f948956`) : sous TLS aussi, `POS_SYNC_HOST=[adresse]` est écouté sur l'adresse sans crochets (aucune résolution de nom) ; erreur d'écoute (port déjà pris) : message lisible, sortie 2 | configuration du processus du point seulement ; aucune méthode ni schéma modifié |
| 2026-09-28 | Point de synchronisation (K) | Intégration du complément de clôture de la mission 2 de K (`6b24e9e`, tête `da04e70`) : `POS_SYNC_HOST` vide ou aux crochets mal formés (`[]`, `[ ]`, `[::1`, `::1]`) refusé avant l'écoute, avec ou sans TLS (« hôte vide ou crochets mal formés », sortie 2) | configuration du processus du point seulement ; aucune méthode ni schéma modifié |
| 2026-09-28 | Module `recordings` (M) | Intégration du complément de clôture de la mission 2 de M (`7853827`, tête `bc48a07`) : le refus « fichier audio introuvable » de `recordings.redeemSendConsent` porte `details.cause` (« fichier audio introuvable ») et son message devient « … : rien n'est envoyé. » ; la cause de la trace `failed` est prise dans une liste fermée du module (10 valeurs), sinon « échec de l'envoi ou du moteur » ; commentaire de `recordings.redeemSendConsent` complété | forme des méthodes inchangée (vérifiée : code identique sans commentaires) ; aucune migration |
| 2026-09-28 | Module `extensions` (N) | Intégration de la relance 5 de la mission 2 de N (`c733179`, tête `36d2ed1`) : au code d'appel isolé, le nom de capacité est vérifié par une boucle sur `charCodeAt` capturé (même règle que `CAPABILITY_NAME_PATTERN`, sans expression régulière) ; refus et textes inchangés | aucun changement visible ; aucune migration |
| 2026-09-28 | Module `extensions` (N) | Intégration du complément de clôture de la mission 2 de N (`34d66b4`, tête `d59ce53`) : enveloppes `call`, `done`, `worker-ready` du code d'appel isolé écrites par concaténation (un `toJSON` de l'extension ne s'applique plus qu'à son résultat et à ses paramètres) ; résultat non sérialisable : « Résultat non transmissible (JSON attendu). » | aucun changement de l'API ni du canal ; aucune migration |
| 2026-09-29 | Module `documents` (L, mission 2) | Intégration de la mission 2 de L (`da2e6d4`, tête `551e7f5`) : `TEMPLATE_FORMATS` = `['docx','odt','ods','odp','xlsx','pptx']` ; `documents.divergences` rend `unavailable` pour un `.pptx` ; lecture bornée, refus `VALIDATION` en français : classeur XLSX au-delà de 1 000 000 de cellules, de 20 000 000 de caractères ou de 32 767 par cellule ; classeur ODS au-delà de 2 000 000 de cellules (répétitions comprises), 20 000 000 de caractères ou 32 767 par cellule ; toute partie de texte ODF au-delà de 20 000 000 de caractères (`text:s` sur 1 000 au plus) ; tout format : partie de plus de 256 niveaux ; dès la lecture du paquet (toute méthode), partie de plus de 2 000 000 de nœuds XML (`details.part`, `details.maxNodes`) ou fichier de plus de 4 000 000 au total (un XLSX compte ~6 nœuds par cellule remplie : ~300 000 cellules par feuille passent avant la borne de 1 000 000) ; partie de plus de 3 000 000 d'éléments en défense ; `documents.previewTemplate` et `documents.generate` : refus « Rendu impossible » dès que le texte produit dépasse 50 000 000 de caractères (`details.maxChars`) ou 4 000 000 de nœuds (`details.maxNodes`), et un paragraphe examiné de plus de 2 000 000 de caractères est refusé ; génération ODS refusée quand la liste dépasserait la ligne 1 048 576 ; `documents.inspectFile` d'un paquet OOXML (DOCX compris) : `identifying`/`unreadable` sur les parties XML au sens du type déclaré (RFC 7303, casse ASCII) ; `activeContent` signale macro, objet incorporé, contrôle ActiveX, feuille de macros par relation (`_rels/` de toute casse, racine comprise) ou type déclaré, quel que soit le chemin ; `templateExtensions()` rend 13 suffixes | additif, sauf les bornes (plus strictes : nœuds par partie et par fichier, texte et nœuds produits au rendu, paragraphe examiné), la sélection des métadonnées et le contenu actif des DOCX ; un appelant qui compare la liste des suffixes à une liste fixe doit être revu (extensions, N : fait) ; aucune migration |

| 2026-09-26 | API noyau / entités | UC-14 : `projects.migrationPlan`, `projects.migrate`, `projects.migrations`, `projects.revertMigration` ; entités `MigrationPlan`, `MigrationRecord` | Additif |
| 2026-09-26 | Schéma du noyau | Migration `core.0002_project_migrations` (instantanés de migration de projet) | Additif (appliquée à l'ouverture des espaces existants) |

| 2026-09-26 | Module `backup` | Contrat `backup.*` (9 méthodes) intégré ; format d'archive `project-os/backup` v1 ; export `project-os/export` v1 | Additif (module) |
| 2026-09-26 | Module `meetings` | Contrat `meetings.*` (24 méthodes) intégré ; bloc de méthode `modules.meetings` (`MeetingsConfigSchema`) | Additif (module) |
| 2026-09-26 | Convention d'historique | Les événements d'un module peuvent porter un résumé français dans `data.summary`, affiché par l'historique | Additif |
| 2026-09-26 | Méthodes fournies | `builtin.simple` 1.3.0 : vue liste « Registre des réunions » (l'onglet « Réunions » est celui du module) ; 1.2.0 figée | Additif |
| 2026-09-26 | Noyau | `proposals.reject` refuse désormais un projet clôturé ou archivé (comme `accept`) | Correctif |
| 2026-09-26 | Méthode | Trait `document` (documents gérés : le statut documentaire est le workflow du type) | Additif |
| 2026-09-26 | Registres | Modules pré-câblés pour la vague 4 : `documents` (chantier D), `risks` et `finance` (chantier E) | Additif |
| 2026-09-26 | Méthode | Phases exécutables : `PhaseDef.deliverableTypes`, `PhaseDef.exit` (jalon : prérequis `all_items`/`min_items`/`project`, `derogable`), `MethodDefinition.closure` ; pseudo-champ `category` dans les conditions ; colonne de liste `phase` | Additif |
| 2026-09-26 | Entités / API noyau | `Item.phase`, `Project.currentPhase` ; `phases.overview`, `phases.decide` ; `projects.closureOverview`, `close`, `reopen`, `archive`, `unarchive` ; `items.create/update` acceptent `phase` | Additif |
| 2026-09-26 | Schéma du noyau | Migration `core.0003_phases` (colonnes de phase, `project_phases`, `milestone_decisions` en ajout seul) | Additif |
| 2026-09-26 | Méthodes fournies | `builtin.phases` 1.0.0 « Méthode par phases » (exemple générique : Cadrage, Réalisation, Clôture) ; type « Demande de changement » (trait `change`, arbitrage avec impact obligatoire) ; version figée (empreinte vérifiée) | Additif |
| 2026-09-26 | Entités / API noyau | UC-19 : `baselines.list`, `baselines.capture` (changement lié facultatif, approuvé et unique), `baselines.compare` ; entités `Baseline`, `BaselineItem`, `BaselineComparison` ; événement `baseline_captured` | Additif |
| 2026-09-26 | Schéma du noyau | Migration `core.0004_baselines` (`project_baselines` en ajout seul, déclencheurs `IMMUTABLE`) | Additif (appliquée à l'ouverture des espaces existants) |
| 2026-09-26 | Interface (`features/types.ts`) | `ProjectTab.group` facultatif (`pilotage`, `vues`, `suivi`, `projet` ; défaut `suivi`) : onglets du projet regroupés sous des intitulés, sans défilement horizontal ; Risques, Budget et Charge rangés dans « Pilotage » | Additif |
| 2026-09-26 | Méthodes fournies | `builtin.simple` 1.4.0 et `builtin.phases` 1.1.0 : configuration recommandée des modules Risques et Finance (types `risque` et `ligne_budgetaire`, workflows `risque` et `achat`, enveloppe du projet, charge des actions, blocs `modules.risks` et `modules.finance`) ; `simple` 1.3.0 et `phases` 1.0.0 figées ; les versions courantes sont aussi épinglées par empreinte | Additif (nouvelles versions ; projets existants inchangés, migration explicite UC-14) |
| 2026-09-26 | Interface (`features/types.ts`) | `FeatureModule.cockpitCards` (encarts de module au tableau de bord, agrégés par `registry.cockpitCards()`), `ProjectContext.showTab(tabKey)` ; composant partagé `DashboardCard` | Additif |
| 2026-09-26 | Cockpit | L'avancement exclut les types de trait `risk` et `cost` (suivis par leurs encarts) | Correctif de présentation |
| 2026-09-26 | Entités / API noyau | UC-21 : `CROSS_PROJECT_LINK_KINDS` (`depends_on`) ; `links.create` accepte une cible d'un autre projet pour ces genres (lien rattaché au projet source), refuse les dépendances circulaires ; `links.list` accepte `includeIncoming` | Additif |
| 2026-09-26 | Registres | Module `portfolio` pré-câblé (chantier F) | Additif |
| 2026-09-26 | Entités / API noyau | B-3 : `methods.deprecate` (motif obligatoire), `methods.reinstate` ; `MethodVersionSummary.deprecation` ; une version dépréciée n'est plus proposée pour un nouveau projet ni comme cible de migration ; une nouvelle version doit dépasser toutes les versions diffusées, dépréciées comprises ; événements `deprecated` / `reinstated` | Additif |
| 2026-09-26 | Schéma du noyau | Migration `core.0005_method_deprecation` (colonnes de dépréciation ; définition toujours immuable) | Additif (appliquée à l'ouverture des espaces existants) |
| 2026-09-26 | Module `documents` | Contrat `documents.*` (23 méthodes) intégré ; migration `documents.0001_init` ; événements `document` et `document_template` (`data.summary`) | Additif (module) |
| 2026-09-26 | Méthodes fournies | `builtin.simple` 1.5.0 et `builtin.phases` 1.2.0 : type « Document » (trait `document`, préfixe `DOC`, cycle documentaire d'exemple En rédaction → À valider → Validé / Abandonné) ; `simple` 1.4.0 et `phases` 1.1.0 figées en définitions autonomes (littéraux, empreintes inchangées) | Additif (nouvelles versions) |
| 2026-09-26 | Méthode | UC-08 / B-1 : `ObjectTypeDef.form` facultatif (`sections` : clé, libellé, description, champs, `collapsed`) ; validation (section en double, champ absent ou cité deux fois) ; champs non cités affichés dans « Autres informations » ; le Studio retire un champ supprimé des sections | Additif |
| 2026-09-26 | Module `portfolio` | Contrat `portfolio.*` (6 méthodes : `overview`, `dependencies`, `targets`, `workload`, `capacities`, `setCapacity`) intégré ; migration `portfolio.0001_capacities` ; événement `portfolio.capacity_set` (`entityKind: 'portfolio_capacity'`) | Additif (module) |
| 2026-09-26 | Registres | Module `imports` pré-câblé (chantier H, UC-06) | Additif |
| 2026-09-26 | Entités / API noyau | F-3 : `PhaseState.plannedEnd` ; `phases.plan` (date prévue du jalon de sortie d'une phase non passée, `null` pour retirer ; événement `milestone_planned`) | Additif |
| 2026-09-26 | Schéma du noyau | Migration `core.0006_phase_planning` (colonne `project_phases.planned_end`) | Additif (appliquée à l'ouverture des espaces existants) |
| 2026-09-26 | Méthodes fournies | **Retrait avant diffusion** de `builtin.simple` 1.4.0 / 1.5.0 et `builtin.phases` 1.1.0 / 1.2.0 (seuils, catégories et statuts d'exemple non validés, à la demande de l'utilisateur) : versions courantes `simple` 1.3.0 et `phases` 1.0.0 ; numéros retirés réservés (contrôlé par `builtin-frozen.test.ts`) ; exemples applicables explicitement (`risks/recommended.ts`, `finance/recommended.ts`, `documents/recommended.ts`) | Retrait (aucune diffusion concernée) |
| 2026-09-27 | Studio (G) | Intégration du chantier G : `form-layout.ts` (opérations de sections sur `ObjectTypeDef.form`), `module-blocks.ts` (blocs `modules.risks`, `modules.finance`, `modules.meetings`), règle de simulation `form_section` ; aucun contrat partagé modifié | Additif |
| 2026-09-27 | API documents (D) | Relances de D : bibliothèque générique (`documents.library`, `addFromLibrary`), `copyTemplate`, `associateTemplate`, association facultative (`methodKey`/`typeKey` nullables), `anonymize`, `templateVersion` à la génération, `TemplateVersion.notices` ; migration `documents.0002_bibliotheque` | Additif |
| 2026-09-27 | Schéma (règle) | **Migrations livrées figées** : `tests/unit/migrations-frozen.test.ts` fige le SQL des 11 migrations diffusées dans l'installateur 0.3.0 (`cb19038`) ; toute modification ou tout retrait échoue ; un changement de schéma passe par une nouvelle migration | Contrôle ajouté |
| 2026-09-27 | API documents (D) | Relances 3 et 4 : `dissociateTemplate`, `inspectFile`, portée bibliothèque, signaux de catalogue, `DocumentDetail.lastValidatedStateLabel`, provenance `origin` facultative pour `importFile` (H-3) ; migration `documents.0003_portee` | Additif |
| 2026-09-27 | Module imports (H) | Contrat `imports.*` (8 méthodes : `preview`, `execute`, `list`, `get`, `revert`, `exportReport`, `scanDocuments`, `recordDocuments`) ; migration `imports.0001_batches` (tables `import_batches`, `import_rows`) ; événements `entityKind: 'import'` (`created`, `imports.reverted`) avec `data.summary` ; fichiers sources sous `files/imports/<lot>/` en lecture seule ; libellés d'historique ajoutés par la coordination (H-2) ; règle 5 précisée (H-5) | Additif |
| 2026-09-27 | Services du noyau | H-4 : option de service `correlationId` pour `ItemService.update`, `ItemService.transition` et `ItemService.delete` (hors API publique : le schéma strict de `items.update` / `items.transition` la refuse) ; événement relié à l'opération d'ensemble (lot d'import) | Additif |
| 2026-09-27 | Module `backup` (A, relance) | A-11 : `backup.progress` (progression de l'opération en cours : `BackupProgress`, `BackupOperationKind`) et `backup.cancel` (annulation demandée, sans fichier partiel) ; moteur ZIP en flux `modules/backup/stream-zip.ts` (mémoire bornée, ZIP64) pour les sauvegardes, `util/zip.ts` réservé aux petits fichiers Office (réponse A-7) | Additif |
| 2026-09-27 | Erreurs | A-8 : code `CANCELLED` (opération longue annulée à la demande de la personne) ; le module `backup` l'emploie (`details.cancelled` conservé pour compatibilité) | Additif |
| 2026-09-27 | Module `meetings` (C, relance) | C-8 : `meetings.examples` (sans paramètre ni écriture : exemples génériques de types de réunion) ; données des événements `meetings.proposal_accepted` (`alertsAtDecision`, `modified`, `itemRef`) et `meetings.proposal_rejected` (`reason`) ; le Studio part de ces exemples (« Partir de l'exemple recommandé », réponse C-7) | Additif |
| 2026-09-27 | API noyau | F-9 : l'événement de suppression d'une dépendance entre projets porte `data.toProjectId`, comme sa création (aucun événement miroir dans le projet amont) | Additif |
| 2026-09-27 | Noyau (utilitaire) | CSV : une seule écriture, `src/core/domain/csv.ts` (`csvCell`, `csvLines`, `toCsv`), utilisée par le journal (A) et le compte rendu d'import (H) ; `src/core/backup/csv.ts` retiré (contrôle des chevauchements, CH-05) | Interne (aucune API modifiée) |
| 2026-09-27 | Studio | CH-02 : `moveFieldToSection` et `forgetField` retirent une section vidée (jamais de section sans champ, conforme à `FormLayoutSchema`) | Correctif |
| 2026-09-27 | Méthode | EC-11 (réponse D-B3) : `TransitionDef.typeKeys` facultatif — transition d'un workflow partagé limitée à certains types ; moteur (`checkTransition`, `transitionOptions` reçoivent le type), validation (types du workflow, conditions sur leurs seuls champs), simulation et Studio (« Types concernés ») ; sans `typeKeys`, comportement inchangé | Additif |
| 2026-09-27 | Modules backend / API noyau | EC-15 (réponse G-1) : crochet facultatif `BackendModule.validateMethodBlock(bloc, définition)` (modules `risks`, `finance`, `meetings`), transmis à la session (`methodBlockValidators`) ; `methods.publish` refuse un bloc invalide, `methods.validate` le signale, `methods.importDefinition` rend `warnings` sans refuser (événement `imported` avec `moduleWarnings`) ; le Studio n'appelle plus `<module>.validateConfig` : `methods.validate` est sa seule source de validation, la même que la publication | Additif |
| 2026-09-27 | Registres | Modules `extensions` (chantier I, UC-38) et `connectors` (chantier J, UC-39) pré-câblés : contrats vides, backend, interface | Additif |
| 2026-09-27 | Entités | Provenance `{ kind: 'connector', connectionId, syncId, sourceLabel }` (UC-39) affichée dans la fiche de l'objet ; règle 5 étendue à la synchronisation confirmée d'un connecteur (mêmes quatre conditions que l'import) | Additif |
| 2026-09-27 | Noyau (utilitaires) | `roleDate(type, champs, ...rôles)` exporté par `src/core/domain/method-model.ts` : règle unique de date par rôle (tableau de bord, portefeuille, vues, futurs connecteurs ; CH-25) ; `readCsvCell` (relecture d'une cellule écrite par `csvCell`) et nombres jamais préfixés d'une apostrophe (aller-retour d'un fichier d'échange) | Additif |
| 2026-09-27 | Méthode | EC-10 (réponse D-B1) : `MethodDefinition.projectForm` facultatif (sections sur les champs de projet, même forme et mêmes règles de validation que `ObjectTypeDef.form`) ; rendu par `projectFormSections` (règle commune `layoutSections`) ; Studio : `projectLayoutType`, `withProjectForm`, `withProjectFields` (éditeur de sections unique) | Additif |
| 2026-09-27 | API documents | `documents.exportTemplateFile` (copie hors de l'espace du fichier d'une version de modèle, anonymisée à la demande par l'adaptateur du format ; jamais de remplacement d'un fichier existant) : réutilisable par la création d'une extension (contre-revue du lancement de I, NOUVEAU-3) | Additif |
| 2026-09-27 | Modules backend / entités / interface | EC-21 (réponse D-8) : crochet facultatif `BackendModule.hasProjectData(session, projectId)` (module `documents`) ; `ProjectDetail.moduleData` (rendu par `projects.get`) et `ProjectContext.moduleData` : un onglet ou un encart de module peut s'afficher quand le projet a des données du module, même si la méthode ne le configure plus | Additif |
| 2026-09-27 | Module `extensions` (I) | Contrat `extensions.*` (9 méthodes : `inspect`, `install` avec l'empreinte inspectée, `list`, `get`, `disable`, `enable`, `uninstall`, `origins`, `create`) ; format d'archive `project-os/extension` v1 (`extension.json` : identifiant, nom, version semver, compatibilité, permissions vides en v1, contributions `method` et `template` avec SHA-256 ; suffixe `.posext` provisoire, `.zip` accepté) ; migration `extensions.0001_registry` ; événements `entityKind: 'extension'` (`extensions.installed`, `install_interrupted`, `disabled`, `enabled`, `uninstalled`, `created`) avec `data.summary` ; libellés du journal ajoutés par la coordination (I-2) | Additif (module) |
| 2026-09-27 | API Studio | `studio.exportPack` accepte `anonymous` (facultatif) : le pack n'inscrit pas le nom du profil comme auteur (partage d'une extension ; revue du moment C de I, C-I-7) ; définition et empreinte inchangées | Additif |
| 2026-09-27 | Schéma (règle) | Liste figée étendue aux migrations **intégrées** depuis 0.3.0 (`documents.0003_portee`, `imports.0001_batches`, `extensions.0001_registry`) : une migration est figée dès son intégration (règle 11 ; revue C-I-17) | Contrôle étendu |
| 2026-09-27 | Noyau (utilitaire) | `csvVerbatim` (`src/core/domain/csv.ts`) : cellule d'un fichier d'un autre outil réécrite à l'identique, sans apostrophe de neutralisation (seules les valeurs produites par Project OS sont neutralisées ; revue du moment C de J, C-J-6) | Additif |
| 2026-09-27 | Module `connectors` (J) | Contrat `connectors.*` (10 méthodes : `list`, `get`, `inspect`, `create`, `update`, `archive`, `analyse`, `apply`, `syncs`, `getSync`) ; migration `connectors.0001_init` ; événements `entityKind: 'connector'` (actions du noyau) et `'connector_sync'` avec `data.summary` ; crochet `hasProjectData` (onglet de projet « Connecteurs », EC-21) ; libellés du journal ajoutés par la coordination (J-1) ; intégré `1457325` | Additif (module) |
| 2026-09-27 | Entités / noyau | EC-27 (réponse F-10) : `BaselineComparison.milestonesCaptured` et `milestones` (jalons de phase dont la date prévue a changé, écart en jours), `BaselineMilestone` ; l'instantané d'une référence contient `milestones` (JSON, table inchangée) ; `snapshotMilestones`, `compareMilestones` (noyau) | Additif |
| 2026-09-27 | API documents | EC-31 (revue C-I-6) : `documents.inspectFile` rend `activeContent` (contenu actif détecté par `src/core/documents/active-content.ts`) ; `documents.importTemplate` et `documents.importTemplateVersion` acceptent `acceptActiveContent` et refusent sans lui un fichier qui en contient (VALIDATION, `details.activeContent`, rien n'est écrit) ; constats repris dans les avertissements de la version et dans les données de l'événement d'import | Additif (un import de fichier à contenu actif exige désormais une confirmation) |
| 2026-09-27 | Module `finance` | EC-26 (réponse E-8) : `ResourceCapacity.unit` et `period` (unité et période de la saisie, `null` si la charge n'était pas configurée), `WorkloadSummary.ignoredCapacities` (capacités d'une autre unité ou période, jamais converties), `splitCapacities` (noyau) ; migration `finance.0002_capacity_unit` (colonnes `unit`, `period`, reprise de la méthode du projet) ; résumé de l'événement `finance.capacity_set` avec l'unité et la période | Additif (module) |
| 2026-09-27 | Entités / noyau | EC-22 (réponse D-9) : `MigrationPlan.lostTraits` (usages retirés d'un type conservé, avec le nombre d'éléments du type, supprimés compris) : signalés dans l'écran de migration, jamais bloquants, sans confirmation de perte (rien n'est supprimé) ; l'événement `migrated` du projet porte `data.lostTraits` quand des éléments sont concernés ; libellés des usages `TRAIT_LABELS` déplacés du Studio vers `src/core/domain/method-model.ts` (une seule table pour le Studio et la migration) | Additif |
| 2026-09-27 | Module `extensions` (I) | Relance 1 de I (revue du moment C) : événements `extensions.disable_interrupted` et `extensions.enable_interrupted` (interruption tracée, extension laissée dans son état ; `extensions.install_interrupted` aussi pour une remise en service interrompue) ; format `project-os/extension` v1 : champ inconnu de `compatibility` refusé (constat bloquant `unknown_field`, comme les autres champs) ; constats d'inspection `template_active_content` (bloquant, d'après `documents.inspectFile`), `method_simulation` et `template_notice` (alertes de `studio.readPack`, remarques de `documents.inspectFile`) ; motif de dépréciation posé par une désactivation borné à la limite de `methods.deprecate` ; packs d'une extension créée toujours exportés avec `anonymous` | Additif (événements, constats) ; format v1 précisé |
| 2026-09-27 | Module `extensions` (I) | Relance 2 de I (`c339c56`) : événement `extensions.create_failed` (échec de l'écriture de l'archive) ; `extensions.installed` porte `data.findings` (sévérité, code, message : tous les constats non bloquants montrés à la confirmation) au lieu de `data.warnings` ; `extensions.create` refuse (VALIDATION, `details` : modèles et contenu actif) un modèle à contenu actif et passe `forArchive` à `studio.exportPack` ; remarques des modèles lues par leur code (`remarks`) | Additif (événements) ; donnée d'événement renommée (aucun lecteur) |
| 2026-09-27 | Module `extensions` (I) | Relance 3 de I (`22b9997`) : `extensions.create` contrôle toutes les contributions (existence, version publiée, manifeste, modèles : contenu actif et problèmes rendus par `documents.inspectFile`) avant le premier export et refuse sans rien écrire ; tout échec après le premier export est tracé par `extensions.create_failed` (`data.path`, `data.methods`) | Comportement précisé (refus plus tôt, trace complète) |
| 2026-09-27 | API documents | `documents.inspectFile` rend aussi `remarks` (`TemplateRemark` : `code` parmi `active_content`, `identifying_metadata`, `images`, et `message`) ; `notices` reste le texte de ces remarques, dans le même ordre : un appelant écarte ce qu'il couvre déjà sans filtrer sur le texte (revue de la relance 1 de I, C-I-8) | Additif |
| 2026-09-27 | API noyau | `METHOD_DEPRECATION_REASON_MAX` (1000) exporté par `src/core/contracts/api/core.ts` et utilisé par `methods.deprecate` : un module qui compose un motif reprend la limite du contrat au lieu de la recopier (NOUVEAU-R-5, CH-29) | Additif |
| 2026-09-27 | API Studio | `studio.exportPack` accepte `forArchive` (chemin absolu, facultatif) : quand `path` n'est qu'un fichier intermédiaire (création d'une extension), l'événement `exported` de la méthode cite l'archive de destination (`data.forArchive`) avec un résumé lisible (`data.summary`) ; l'appelant trace lui-même la réussite ou l'échec de l'archive (NOUVEAU-R-10) | Additif |
| 2026-09-27 | Schéma (règle) | Version de travail **0.4.0** : les migrations intégrées depuis 0.3.0 (`documents.0003_portee`, `imports.0001_batches`, `extensions.0001_registry`, `finance.0002_capacity_unit`, `connectors.0001_init`) passent dans la liste des migrations diffusées (`RELEASED_0_4_0`) ; la liste `INTEGRATED` repart vide pour les intégrations suivantes | Contrôle inchangé |
| 2026-09-27 | Module `connectors` (J) | Relance 1 de J (revue du moment C) : `ConnectorAnalysis.valueChoices` (`ConnectorValueChoice` : cible, valeur lue, nombre, correspondance automatique, choix humain, valeur reconnue, candidats) et correspondances de valeurs (`valueMappings`) conservées par le formulaire de modification ; `CONNECTOR_MAX_BYTES` et `CONNECTOR_MAX_ROWS` repris d'`IMPORT_MAX_BYTES` et `IMPORT_MAX_ROWS` (même limite à l'écriture qu'à la lecture) ; réécriture du tableur : enregistrements et cellules conservés à l'identique (`csvVerbatim`), séparateur, encodage, BOM et fins de ligne d'origine ; dette connue : calcul des correspondances de valeurs en double de celui de l'import (CH-31) | Additif |
| 2026-09-27 | API imports | `ImportRowPreview.warningDetails` (`ImportRowWarning` : `code` parmi `other_type_ref`, `ambiguous_title`, `unknown_ref`, `duplicate_ref`, `same_title_other_ref`, `duplicate_title`, `already_matched`, `decision_taken`, `method_rule`, et `message`) ; `warnings` reste le texte, dans le même ordre ; le service d'import ne filtre plus un avertissement sur son texte (revue de la relance 1 de J, NOUVEAU-J-3 ; `df4bc71`) | Additif |
| 2026-09-27 | Noyau (import) | `columnValueChoices` (`src/core/imports/convert.ts`) : valeurs lues d'une colonne de statut, de phase ou d'option et leurs correspondances (automatique, choix humain, valeur retenue), règle unique utilisée par `buildPlan` et à adopter par les connecteurs (NOUVEAU-J-1, CH-31) ; `parseCsv(texte, séparateur, { raw: true })` rend aussi le texte exact et la fin de ligne de chaque enregistrement (NOUVEAU-J-4) ; `df4bc71` | Additif |
| 2026-09-27 | Backend (utilitaire) | `src/backend/util/paths.ts` : `realPathOf`, `isWithinDirectory` (chemin réel : liens résolus même pour un chemin encore absent, casse ignorée sous Windows, « ..x » n'est pas un parent) ; utilisé par la sauvegarde (destination dans l'espace refusée, même par un lien ou un dossier « ..x ») et par `shell.openPath` (fichier de l'espace seulement), à adopter par les connecteurs (écart EC-32, CH-29 ; `df4bc71`) | Additif ; sauvegarde plus stricte |
| 2026-09-27 | Module `backup` | Export `project-os/export` v1 complété (écart EC-28, `cdccf8d`) : section `tables` (toutes les tables de l'espace hors sections structurées, ligne à ligne et triées par nom ; tables internes et virtuelles de SQLite exclues ; contenu binaire en base64) décrite par `documentation.tables` ; `ExportResult.counts.tables` | Additif (clé ajoutée au format v1) |
| 2026-09-27 | Noyau (règle) | CH-06 (`7e704e9`) : conversion d'un texte en nombre, date ou oui/non par une règle unique, `src/core/domain/values.ts` (`parseNumber`, `parseDate`, `parseBoolean`, règles de l'import, réexportées par `src/core/imports`) ; `normalizeLabel` déplacé dans `src/core/domain/text.ts` (réexporté) ; la relecture d'un document (`parseDocumentValue`) et `normalizeFieldValue` (nombre reçu en texte) suivent cette règle : mêmes formats acceptés qu'à l'import (`1.234,5`, `05.11.2026`, `oui`/`1`…), mêmes refus expliqués (`0x10`, `.5`, année sur deux chiffres, heure différente de minuit) | Règle unifiée (quelques textes auparavant acceptés sont refusés avec explication) |
| 2026-09-27 | Backend (utilitaire) | `src/backend/util/files.ts` (`628b7d7`) : `writeFileAtomic(cible, contenu, { readOnly?, failure })` (temporaire exclusif `<cible>.part` synchronisé sur le disque puis renommé ; version figée en lecture seule jamais remplacée ; temporaire retiré en cas d'échec) et `makeWritable` ; utilisés par les documents et l'import (copies retirées), à adopter par les connecteurs (C-J-2, CH-11) | Additif |
| 2026-09-27 | Backend (utilitaire) | `writeFileAtomic` corrigé (`197289b`, revue de la relance 3 de J) : temporaire `<cible>.project-os-tmp` (§3), aucun fichier de l'utilisateur voisin de la cible touché ; `replaceReadOnly` (fichiers de l'espace) : sans lui, un fichier protégé en écriture n'est pas remplacé (CONFLICT) ; `TEMP_SUFFIX` exporté ; `documents.exportTemplateFile` et `imports.exportReport` suivent la même règle | Correctif |
| 2026-09-27 | API documents (messages) | Contrôle ciblé R-16 du propriétaire : les messages et commentaires ne disent plus « anonymisé » pour un simple retrait des métadonnées identifiantes (message de validation de `documents.importTemplate` avec `library` et `metadata: 'keep'`, remarque d'inspection `identifying_metadata`, notice de retrait d'une version) ; ils précisent que le contenu visible n'est pas modifié et reste à relire | Aucune forme changée |
| 2026-09-27 | Format de méthode / API noyau / modules backend | EC-09, EC-16 : `ViewDef.columns` accepte une colonne calculée par un module, `<module>.<colonne>` (`MODULE_COLUMN_PATTERN`) : les colonnes existantes restent valides ; catalogue pur `moduleColumns(définition)` (`src/core/domain/view-columns.ts` : `risks.level`, `documents.review`) utilisé par la validation (colonne indisponible, ou qui ne concerne aucun type de la vue, refusée), le Studio et les vues ; API `projects.columnValues({ projectId, keys })` → `ModuleColumnValues` (entités `ModuleColumnDef`, `ModuleCell`) ; crochet facultatif `BackendModule.viewColumnValues(session, projet, définition, colonne)` (modules `risks` et `documents`), transmis à la session (`viewColumnProviders`) | Additif |
| 2026-09-27 | API noyau / entités (espace) | EC-24 (réponse A-6) : `workspace.open` accepte `takeOverLock: { host, since }` (reprise d'un espace ouvert sur un autre poste, après confirmation ; un verrou qui a changé n'est pas repris) ; erreur `WORKSPACE_LOCKED` détaillée (`host`, `since`, `user`, `otherHost`) ; `WorkspaceInfo.networkShare` (dossier réseau reconnu, avertissement non bloquant) ; événement d'historique `lock_taken_over` (entité `workspace`, données `previousHost`, `previousUser`, `previousSince`, `summary`) ; le fichier de verrou porte aussi le nom de la personne | Additif |
| 2026-09-27 | Module `connectors` (J) | Relances 3 et 4 de J (intégrées `bd59c1a`) : type `ConnectorFileOutcome` et champ `fileOutcome` (issue réelle d'un échec : fichier intact, réécrit ou créé), calculé à partir des colonnes existantes, sans migration ni paramètre changé ; limite : une trace antérieure à la relance 3 dont la restauration avait échoué se relit « intact » | Additif |
| 2026-09-27 | Backend (utilitaire) | `writeFileAtomic` (revue des relances 3 et 4 de J) : un fichier remplacé garde les droits de la cible (NOUVEAU-J4-3) ; un temporaire qui serait un dossier n'est ni supprimé ni pris pour le fichier, et l'échec rend le message demandé (NOUVEAU-J4-2) | Comportement précisé, signature inchangée |
| 2026-09-27 | Noyau (règle d'import) | CH-31 : lecture d'une cellule par cible, `readTargetCell(cible, champ, texte, contexte)` et `TITLE_MAX_LENGTH` (`src/core/imports/convert.ts`), règle unique de l'import (`buildPlan`) et des connecteurs (`readTarget`) ; messages inchangés | Additif |
| 2026-09-27 | Module `documents` (adaptateur DOCX) | `anonymizedCopy` : sans métadonnée identifiante à retirer, la copie est le fichier d'origine à l'identique (mêmes octets et mêmes dates des parties) au lieu d'une archive réécrite à l'heure courante ; test d'intégration déterministe | Comportement précisé |
| 2026-09-27 | Module backend | EC-25 (réponse A-9) : `beforeMigrate` peut rendre une promesse, attendue avant les migrations ; `BeforeMigrateInput.progress` (étape affichée, type `BeforeMigrateStep`) et `BeforeMigrateInput.signal` (annulation : lever `CANCELLED`) ; un crochet synchrone reste accepté | Additif |
| 2026-09-27 | Espace (entités, API, pont) | EC-25 : entité `WorkspaceOpening` (étape, sous-étape, volumes, `cancellable`, `cancelling`) ; événement `workspace.opening` (progression, puis `null` à la fin) ; méthode `workspace.cancelOpening` → `{ cancelled }` ; champ `opening` du résultat de `app.startup` ; pendant une ouverture, `workspace.open` et `workspace.create` sont refusés (`CONFLICT`) | Additif |
| 2026-09-27 | Backend (interne) | EC-25 : `WorkspaceManager.open`, `BackendApp.openWorkspace` et `BackendApp.reopenLast` deviennent asynchrones (promesses) ; `backupBeforeMigrate` asynchrone ; `createArchiveSync` et `runSync` retirés (sans usage) | Signature interne changée ; API IPC inchangée |
| 2026-09-27 | Module `extensions` (I) | Relance 5 intégrée (`c10a1df`) : contrat `extensions.ts` inchangé (commentaires seulement) ; l'archive d'une extension est composée dans le dossier temporaire du système puis écrite par `writeFileAtomic` (CH-11, partie I : aucun fichier voisin de l'utilisateur touché) ; taille des packs calculée exactement par `serializePack(buildPack(…))` avant tout export ; identifiants de contribution rendus uniques (`uniqueContributionIds`) | Comportement précisé |
| 2026-09-27 | Backend (utilitaire) | `writeFileAtomic`, limite consignée (revue de la relance 5 de I, NOUVEAU-R5-5) : le temporaire `<cible>.project-os-tmp` allonge le nom de 15 caractères ; une cible dont le nom dépasse environ 240 caractères échoue (nom trop long pour le système de fichiers) avec le message demandé, sans rien laisser | Limite consignée |
| 2026-09-27 | Schéma (règle) | Version de travail **0.5.0** : aucune migration nouvelle depuis 0.4.0 (liste `INTEGRATED` vide) ; un espace ouvert avec 0.5.0 reste lisible par 0.4.0 (même schéma) | Contrôle inchangé |
| 2026-09-27 | Erreurs (contrat) | CH-29 : `errorMessages(e)` (messages lisibles d'une erreur : détails `Issue[]`, raisons d'un blocage, sinon le message), règle unique de l'import et des connecteurs | Additif |
| 2026-09-27 | Noyau (règle d'archive) | CH-29, C-I-10 : `isSafeArchivePath(chemin, longueurMax)` et `isPortableSegment` (`src/core/domain/archive-paths.ts`), adoptés par `isSafeEntryPath` (sauvegardes) et `isSafeEntryName` (extensions) ; refusent en plus, pour les extensions, un segment terminé par un point ou une espace, et pour les deux, les noms de périphériques réservés de Windows : un fichier de l'espace ainsi nommé fait refuser la sauvegarde avec la demande de le renommer ; une extension qui en contient est refusée | Règle durcie |
| 2026-09-27 | Backend (utilitaire) | CH-29 : `requireAbsolute(chemin, exemple)` dans `src/backend/util/paths.ts`, règle unique des packs de méthode et des extensions (messages inchangés) | Additif |
| 2026-09-27 | Méthode (format v1) | EC-13 (UC-08) : bloc facultatif `dashboard` (`DashboardSchema`, `DashboardCardSchema` : encart du logiciel `builtin`, encart de module `module`, liste d'une vue `view` avec titre, catégories d'état et nombre d'éléments) ; contrôles de cohérence dans `validateMethodDefinition` (`checkDashboard`) ; présentation seulement. Compatibilité : une version antérieure relit une définition enregistrée sans en tenir compte (JSON et empreinte), mais refuse à l'import un pack qui contient ce bloc | Additif |
| 2026-09-27 | Interface (contrat des modules) | EC-13 : `ProjectContext.showView(clé de vue)` ; la clé d'un `CockpitCard` est la clé d'encart citée par une composition (`risks`, `finance`, `documents`, catalogue `MODULE_DASHBOARD_CARDS` du noyau, cohérence vérifiée par un test) | Additif |
| 2026-09-27 | Module `documents` (contrat) | EC-33 : type `ContentReview` (texte visible hors emplacements par partie, total, images) ; champ `review` du résultat de `documents.inspectFile` ; méthode `documents.reviewTemplate` (`versionId`, ou `templateId` : dernière version publiée, à défaut la dernière), lecture seule ; `DocumentFormatAdapter.review` ; `textBoxParagraphTexts` et `commentParagraphTexts` (`src/core/documents/wordml.ts`) | Additif |
| 2026-09-27 | Noyau (règle d'archive, révisée) | Revue de la coordination, NOUVEAU-C-1 à C-3 : la rupture introduite par CH-29 (noms réservés de Windows refusés partout, sauvegardes antérieures non restaurables, sauvegarde de l'espace refusée pour un fichier écrit par l'import) est **annulée**. `isSafeArchivePath` ne refuse plus les noms réservés (règle de sécurité seulement : relatif, sans remontée, sans caractère interdit, sans point ni espace final) ; ajouts dans `src/core/domain/archive-paths.ts` : `isWindowsReservedName` (liste alignée : `CON`, `PRN`, `AUX`, `NUL`, `COM0`–`COM9`, `LPT0`–`LPT9`, chiffres en exposant, `CONIN$`, `CONOUT$`, avec ou sans extension, espaces finaux du nom ignorés — hypothèse à confirmer sous Windows), `windowsReservedSegment`, `avoidReservedName`, `portableFileName` (règle unique des noms de fichiers écrits par le logiciel : import, documents, pièces des réunions, extensions) ; `unwritableEntries(chemins, système)` (`src/core/backup/format.ts`) : restauration refusée sous Windows seulement, avant toute écriture ; extensions : nom réservé accepté dans l'archive, contribution lue sous un nom portable | Règle assouplie (compatibilité rétablie) ; noms écrits par le logiciel changés pour les noms réservés seulement |
| 2026-09-27 | API noyau, ouverture d'un espace | Revue de la coordination, NOUVEAU-C-4 à C-8 : `app.startup.reopening` (réouverture du démarrage annoncée, pas encore terminée ; sa fin est toujours signalée par `workspace.opening` à `null`) ; `workspace.close` refusé (`CONFLICT`) pendant une ouverture ; `BackendApp.prepareReopen()` (avant la fenêtre), `reopenLast()` (après son affichage), `shutdown()` (annulation puis fin de l'ouverture attendues, espace fermé ; appelé par `will-quit`), `isOpening` ; l'échec de la réouverture du démarrage est oublié dès qu'une autre ouverture ou création est demandée ; contrat `beforeMigrate` précisé (ce qu'un crochet terminé a produit reste en place en cas d'annulation) | Additif ; `workspace.close` plus strict |
| 2026-09-27 | Noyau (tableau de bord) | Revue de la coordination, NOUVEAU-C-9 à C-12 : `MODULE_DASHBOARD_CARDS[].anyMethod` (encart « Documents à examiner » possible pour toute méthode, affiché selon le projet) ; `OPEN_STATE_CATEGORIES` remplace `DEFAULT_VIEW_CARD_CATEGORIES` (un élément sans catégorie d'état est ouvert, avec ou sans états choisis) ; `withoutViewCards` (`src/core/studio/editing.ts`) : encarts d'une vue disparue retirés avec elle | Additif ; composition des méthodes existantes inchangée |
| 2026-09-27 | API `connectors` | EC-30 : tableur d'échange XLSX. `SpreadsheetConfig.sheet` (facultatif ; nom de feuille, 31 caractères au plus, sans `: \ / ? * [ ]` ; refusé pour un CSV), `connectors.inspect.sheet`, `ConnectorInspection.file` : `format` `csv` ou `xlsx`, `sheets`, `sheet` ; `ConnectorAnalysis.file.format` accepte `xlsx`, `file.sheet` ; `CONNECTOR_DEFAULT_SHEET` ; noyau : `src/core/connectors/xlsx-sheet.ts` (`editSheetXml`, `minimalWorkbook`, `dateToSerial`, `columnLetters`), `SheetPart.line`, `SheetInput.unreadable` (fichier illisible : aucune conclusion sur son contenu) ; `nothingToDo` faux dès qu'un problème bloque. Une version antérieure lit la configuration sans schéma : elle ignore `sheet` et refuse le fichier `.xlsx` avec son message habituel, sans rien écrire | Additif |
| 2026-09-27 | API `connectors`, noyau, utilitaire ZIP | Seconde revue (NOUVEAU-D-1 à D-15) : `SpreadsheetConfig.sheet` n'est plus rogné (jamais vide) et est résolu par le serveur pour un `.xlsx` (création, modification) ; `XlsxSheetResult.blockedRows` ; `encodeXstring` (noyau connecteurs) et `decodeXstring` (lecture XLSX de l'import : textes décodés comme dans le tableur, `t="d"` lu comme une date) ; `requestRecalcOnLoad`, `sheetHasFormula` ; `headerStart` (en-tête sous une ligne de titre, CSV et XLSX) ; `withoutUnavailableCards` remplace `withoutViewCards` (encarts de module compris) ; `ZipReader.fromBytes`, `ZipWriter.inMemory` (`bytes()`), entrée de dossier gardée comme dossier ; `portableFileName` ne dépasse plus sa longueur | Additif ; lecture XLSX de l'import : échappement `_xHHHH_` décodé |
| 2026-09-27 | Schéma (règle) | Version de travail **0.6.0** : aucune migration nouvelle depuis 0.5.0 (même schéma) ; un espace ouvert avec 0.6.0 reste lisible par 0.5.0 : une méthode enregistrée avec un tableau de bord composé y garde le tableau de bord par défaut (définition lue sans schéma), un pack qui en contient un y est refusé ; une connexion à un classeur `.xlsx` y est refusée à l'analyse avec son message habituel, sans rien écrire | Contrôle inchangé |
| 2026-09-27 | API `backup` | EC-35 (décision R-14) : `backup.restore` accepte `copy: { name? }` (restauration comme copie : nouvel identifiant d'espace, nom choisi ou « <nom> (copie) », événement `backup.restored_as_copy` inscrit au journal de la copie avec l'identifiant et le nom d'origine) ; `RestoreResult.copiedFrom` (`null` à l'identique). Sans `copy`, comportement inchangé. Responsable du contrat : coordination (chantier A clos) | Additif |
| 2026-09-27 | Méthode, entités, historique | EC-38 (décision R-11) : `PhaseDef.suggestedDurationDays` (facultatif, entier de 1 à 3 650 jours ; durée indicative servant seulement à suggérer la date du jalon de sortie) ; `PhaseState.suggestedEnd` et `suggestionBasis` (facultatifs, fournis par `phases.overview`) ; données de l'événement `milestone_planned` : `suggestedEnd` et `fromSuggestion` quand une suggestion existe. Règle pure `suggestMilestoneDates` (noyau). `phases.plan` inchangé. Compatibilité : une version antérieure lit la définition enregistrée sans schéma et ignore la durée ; elle refuse un pack de méthode qui en contient une | Additif |
| 2026-09-28 | Modules backend, application, API | Pré-câblage des chantiers K, L, M, N (moment A) : crochet facultatif `BackendModule.guardApi(ctx)` rendant un `ApiGuard` (contrôle d'accès appelé par le dispatcher pour tout appel d'API, après la validation des paramètres, avant le gestionnaire ; refus par erreur `FORBIDDEN` ; une panne d'un contrôle refuse l'appel) ; coffre des secrets du poste `SecretStore` (`BackendAppOptions.secrets`, `BackendApp.secrets` ; `FileSecretStore` chiffré par Electron `safeStorage` dans le processus principal, `MemorySecretStore` pour les tests ; clés `<module>/<nom>` ; jamais en clair, refus sans chiffrement disponible) ; contrats vides `access.*` (responsable : chantier K) et `providers.*` (responsable : chantier M), modules backend et d'interface vides inscrits aux registres. Sans module qui fournit un contrôle, rien ne change | Additif |
| 2026-09-28 | Application, API, règle 5 | Revue du moment A et contre-revue (NOUVEAU-KLMN-2, 10, 11) : `ModuleContext.secrets` remplace l'accès direct au coffre (un contexte par module, vue limitée à ses clés, `FORBIDDEN` sinon ; le coffre complet n'est plus conservé sur l'application ni dans `BackendApp.opts`) ; `safeStorageCipher` (sous Linux, le repli « texte simple » d'Electron ne compte pas comme chiffrement) ; un coffre illisible ou d'une version inconnue n'est jamais réécrit ; une panne d'un contrôle d'accès rend `INTERNAL` (un refus `PosError` est rendu tel quel) ; appels imbriqués `ctx.app.call` contrôlés comme les autres ; règle 5 : troisième régime « application par politique » (RC-04) ; précisions des capacités tenues par K (RC-03) | Additif (le champ `BackendApp.secrets`, pré-câblé le même jour et inutilisé, est retiré ; `BackendApp.opts` n'a plus l'option `secrets`) |
| 2026-09-28 | Modules `access`, `documents` ; formats ; ZIP ; modules backend ; dispatcher | Moment C des chantiers K et L (intégration du 2026-09-28 ; M et N intégrés après leur relance) : **`access.*`** (19 méthodes : statut, passage en équipe et retour, choix du compte, catalogue déduit, préréglages, comptes, rôles, attributions, permissions effectives ; migration `access.0001_initial`, figée ; événements `access.*` avec `data.summary`) et crochet `guardApi` du module `access` (chantier K) ; `TEMPLATE_FORMATS` étendu à `odt` et déclarations des formats `src/core/formats/**` (`FormatDeclaration`, inventaire, matrice générée ; chantier L). Coordination : `ZipWriter.add(…, { store: true })` (demande L-2) ; crochets facultatifs `BackendModule.resolveAccessTarget` (cible d'un appel dont l'identifiant appartient à un module, demande K-3) et `BackendModule.filterApiResult` (filtrage d'un résultat selon les droits, appelé par le dispatcher après le gestionnaire, demande K-4) ; sans module qui les fournit, rien ne change | Additif |

Décision de coordination sur la demande A-3 : la lecture **en lecture seule** des tables du noyau par le module
`backup` (journal, export, résumé de sauvegarde) est tolérée. Toute évolution du schéma du noyau doit donc vérifier
`tests/integration/audit.test.ts` et `backup.test.ts`. Si le couplage devient gênant, les filtres du journal seront
déplacés dans un contrat `history.*` enrichi.

À l'intention du chantier B : l'éditeur du Studio devra, à terme, permettre de saisir formules, contrôles et
transitions dérogeables ; en attendant, il doit **conserver** ces propriétés quand il réécrit une définition.
| 2026-09-28 | Modules `providers`, `connectors` (M) ; application | Intégration du chantier M (`e716b89`, mission 1 et relances 1, 2) : **`providers.*`** (catalogue, fournisseurs, clés par `ctx.secrets`, test de connexion, activation, aperçu et envoi d'un assistant, historique des envois) ; **`connectors.*`** étendu : transport WebDAV du moteur de synchronisation, politique d'écriture (RC-04 : `connectors.setPolicy`, application `mode: 'policy'` tracée avec auteur et date), secret de connexion (`connectors.setSecret`), catalogue des connecteurs ; transport HTTP unique `boundedFetch` et masquage `scrubSecrets` (`src/core/providers/transport.ts`, fonction `TECH.transport-http`, responsable M) ; secrets liés à leur origine (et à l'identifiant WebDAV) ; déclarations de formats `CONNECTORS_FORMATS` (branchement dans la liste agrégée : chantier L) ; migrations **`providers.0001_init`** et **`connectors.0002_transport_politique`** ajoutées et figées (liste `INTEGRATED`, M-3). Coordination : refus par défaut des permissions du navigateur pour l'interface (`src/main/main.ts`, test `tests/e2e/permissions.spec.ts`) | Additif |
| 2026-09-28 | Modules `sync` (K) et `recordings` (M) ; utilitaires de fichiers (coordination) | Pré-câblage des missions 2 (moment A, `docs/chantiers/controle/revue-2026-09-28-moment-A-missions2-KLMN.md`) : contrats, modules backend et modules d'interface **vides** `sync.*` (responsable K, UC-42) et `recordings.*` (responsable M, UC-30, UC-31), inscrits dans les registres ; `copyFileAtomic(source, cible, { failure, maxBytes?, readOnly? })` (copie en flux, empreinte SHA-256 et taille, cible jamais remplacée, rien de créé en cas d'échec) et `sha256File` dans `src/backend/util/` | additif ; aucune méthode, aucune migration |
| 2026-09-28 | Module `access` (K) ; `meetings` et utilitaires de chemins (coordination) | Intégration des relances 1 à 3 de K (`4c7b629`) : anti-élévation, administration récupérable, `resolveAccessTarget` et `filterApiResult` utilisés, précision `sources` du catalogue (fichier source d'une copie contrôlé), historique filtré par objet ; `resolveAccessTarget` du module Réunions (EC-43) ; `refuseInsideDirectory(dossier, cible, quoi)` dans `src/backend/util/paths.ts`, utilisée par la sauvegarde, `imports.exportReport` et `studio.exportPack` (destination dans l'espace refusée, R3-K-2) | additif ; nouveau refus explicite (`VALIDATION`) pour une destination d'export dans l'espace |
| 2026-09-28 | Module `extensions` (N) ; application | Intégration du chantier N (`ecedcf3`, tête `5a44bba`, X1, X2, relances 1 à 4 ; demande N-4) : manifeste étendu (`execution`, permissions déclarées, signature Ed25519) ; `ExtensionGrant.scope: AccessScope | null` (modèle de portée de K) ; inspection : `existingGrants`, `grantsNeedReconfirmation` ; installation : `grants`, `keepGrants` ; règle d'identité : accords gardés sans reconfirmation seulement si la version en service est signée valide avec la même empreinte de clé, ou pour un paquet identique ; première signature ou version non signée → reconfirmation ; version sans code → accords retirés ; données d'événements `grantsKept`, `packageChecksum`, `permission_revoked.reason`, `run_failed` tracé à l'ouverture pour une exécution restée en cours ; méthodes `extensions.run`, `stop`, `grant`, `revoke`, `setPolicy`, `policy`, `activity`, `isolation` ; migration `extensions.0002_code` figée ; hôte isolé branché dans `src/main/main.ts` par la coordination (N-1) ; archive d'une extension créée : destination dans l'espace refusée | additif ; nouveaux refus explicites |
| 2026-09-28 | Base de l'espace (coordination, `src/backend/db/sqlite.ts`) | Effacement sécurisé activé (`PRAGMA secure_delete = ON`) : un contenu supprimé ou remplacé est écrasé dans le fichier de la base (conservation R-31 ; revue de la mission 2 de M, M2-M-1) ; test `tests/unit/sqlite-secure-delete.test.ts` | aucun changement d'interface ; écritures un peu plus coûteuses |
| 2026-09-28 | Module `sync` (K) ; contrôle d'accès (K) | Intégration de la mission 2 de K (`367ac74`, tête `2d1838c`) : contrat `sync.*` (`status`, `profiles`, `configure` sans `allowInsecure`, `forget`, `setToken`, `clearToken`, `test`) ; précisions d'accès des méthodes de M (M-2), de `sync.*` et des 8 méthodes `extensions.*` de N (portée espace, D2-9) ; un fichier source (`sources`) doit être couvert par une lecture de l'élément dont il dépend (`fileReaders`, M2-K-1) ; refus sans nom ni identifiant d'un projet non visible (K-10) ; migration `sync.0001_point` figée | additif ; un compte qui copiait un fichier par une lecture quelconque est désormais refusé (correction de sécurité) |
| 2026-09-28 | Module `documents` (L) | Intégration des relances 1 à 3 de L (`04c80c2`, tête `3639216`) : `documents.inspectFile` rend `unreadable: UnreadablePart[]` (`part`, `reason`, `metadata`) et la remarque `unreadable_part` ; `identifying` ne contient plus que des métadonnées lues ; retrait des métadonnées refusé (`VALIDATION`, `details.unreadable`) pour toute partie illisible que le retrait lit (demande L-5, REP-20260928-1300-L-5) ; `resolveAccessTarget` du module ; `documents.exportTemplateFile` refuse une destination dans l'espace | additif ; nouveau refus explicite ; un appelant qui filtre les remarques par code écarte `unreadable_part` s'il affiche déjà `unreadable` (N prévenu) |
| 2026-09-28 | Modules `recordings`, `providers` (M) | Intégration de la mission 2 de M (`f523345`, tête `a8c0f8d`) : **`recordings.*`** (accords, notice, import d'un fichier audio, transcription, extraction d'actions, conservation : `setRetention`, `applyRetention`, aperçu), `resolveAccessTarget` du module ; **`providers.transcribe`** (référence d'enregistrement et jeton d'accord à usage unique seulement) ; types de transcription de `src/core/providers/catalog.ts` étendus ; migration `recordings.0001_init` figée | additif ; méthodes sous la règle d'accès par défaut jusqu'aux précisions de K |
| 2026-09-28 | Lecture XLSX de l'import (coordination, `src/core/imports/xlsx.ts`) | `readSheet(…, opts?: { maxCells })` : nombre de cellules rendues borné (`MAX_SHEET_CELLS` = 2 000 000, cellules vides intercalées comprises) ; au-delà, `VALIDATION` « Feuille trop grande … » (revue de la mission 2 de L, M2-L-2 : un classeur de 100 Ko épuisait la mémoire) ; test `tests/unit/imports.test.ts` | additif ; une feuille qui dépasse la borne est refusée (import, connecteurs, modèles de classeurs) |
| 2026-09-28 | Contrôle d'accès (K) ; module `sync` (K) | Intégration de la relance 2 de la mission 2 de K (`8c384fe`, tête `285b918`) : un refus ne nomme un projet (ni ne donne son identifiant) que si ce projet figure dans la liste des projets du compte ; précisions d'accès des 17 méthodes de M (16 `recordings.*` et `providers.transcribe` : administration, lecture, écriture, toujours permises selon les décisions de la coordination ; `recordings.importAudio` avec `sources`) ; recensement : aucune méthode sous la règle par défaut ; `sync.configure` : http seulement vers `localhost`, `127.x.x.x` ou `[::1]` | resserrement : un compte à permission d'espace sans lecture ne voit plus nommer un projet absent de sa liste ; les méthodes de M quittent la règle par défaut (écriture, espace) |
| 2026-09-28 | Adresses des fournisseurs, connecteurs et du point (M, `src/core/providers/endpoint.ts`) | Intégration de la relance 3 de la mission 2 de M (`720cbd9`, tête `99d7be8`) : `isLoopbackHost` ne juge « ce poste » que `localhost`, `127.x.x.x` et `[::1]` ; un nom `*.localhost` est traité comme hors du poste (https ou accord explicite de liaison non chiffrée) ; résultat d'un envoi non conservé après un retrait, un refus ou une suppression survenus pendant l'envoi | resserrement : une adresse `http://…localhost` déjà enregistrée demande désormais https ou l'accord explicite |
| 2026-09-28 | Module `extensions` (N) | Intégration de la mission 2 de N (lot X3, partie 1 ; relance 1 et complément P-9, tête `7598c63`, fusion `27098fa`) : manifeste `network.hosts: [{ url, local? }]` (HTTPS, origine seule, normalisée) ; `grant.hosts` = liste de chaînes ou `{ origin, local? }` (une chaîne vaut `local: false` ; `local: true` seulement pour une origine déclarée « hôte local ») ; `ExtensionGrant.hosts: ExtensionGrantHost[] | null` (`{ origin, local }`) ; `ExtensionPolicy.ceiling` et `setPolicy.ceiling` (liste `{ permission, scope }` ou `null`) ; capacités du courtier `proposals.create` (source `extension` fixée par le courtier), `files.choose` (par `shell.chooseFile`, 512 Kio, 3 par exécution, limite du choix 120 s), `network.fetch` (20 requêtes, corps 32 Kio, réponse 512 Kio, 8 s) ; refus `write_refused` ; journal `result_withheld` (« effectué, résultat retenu ») ; constats d'inspection `network_local_widened` (attention) et `template_unreadable_metadata` (bloquant) ; une remarque `active_content` seule bloque ; accords ordonnés par `granted_at, permission, id` ; classification des adresses dans `src/core/extensions/addresses.ts` (fichier unique) ; migration `extensions.0003_x3` figée | additif ; nouveaux refus explicites ; un accord réseau enregistré avant la règle est lu « non local » |
| 2026-09-28 | Module `extensions` (N) | Intégration de la relance 2 de la mission 2 de N (tête `25c39f0`, fusion `360c1af`) : élargissement au réseau local jugé sur la déclaration de la **version en service** (origine accordée déclarée « local » par le paquet et non par la version en service, non locale ou non déclarée : constat `network_local_widened`, accord réseau non reconduit, même avec un accord « local » ancien ; déclaration inchangée : rien retiré) ; paramètres d'un appel au courtier bornés à 48 Kio en JSON (`CALL_PARAMS_MAX_BYTES`, refus `limit`) ; résumé de `extensions.permission_granted` avec « hôtes : origine (local) » ; message d'arrêt « Durée maximale dépassée (10 s) » sans mesure du calcul | nouveau refus explicite ; moins de retraits (déclaration inchangée) ; aucune migration |
| 2026-09-28 | Module `recordings` (M) | Intégration de la relance 4 de la mission 2 de M (tête `422eb77`, fusion `ac3b764`) : jeton d'accord d'envoi lié au compte qui l'a émis et vérifié à la remise (`recordings.redeemSendConsent`) ; repère d'accord inconnu ou d'une autre réunion refusé ; audio supprimé par la conservation pendant sa transcription : résultat non conservé ; trace « reçu après l'arrêt de l'envoi : non conservé » avec la cause et la taille réellement envoyée | resserrement : un jeton présenté par un autre compte est refusé ; aucune migration |
| 2026-09-29 | Module `packs` (G, pré-câblé vide par la coordination) | Contrat `src/core/contracts/api/packs.ts` (aucune méthode), module backend et module d'interface vides, inscrits dans les trois registres (P3-8 du moment A des missions 3, écart EC-39) | Additif |
| 2026-09-29 | Contrat d'interface `src/renderer/features/types.ts` (coordination) | `FeatureModule.studioInserts` (`StudioInsert`, `StudioInsertTarget`, `StudioDraftContext`) : emplacements d'un module dans les onglets « Types d’objets » et « Workflows » du brouillon de méthode ; le module rend un brouillon complet modifié, validé par `validateMethodDefinition`, appliqué comme une modification ordinaire ; `studioInserts()` dans `registry.ts` (P3-8, D3-8) | Additif ; rien n'est affiché sans emplacement déclaré |
| 2026-09-29 | Contrat partagé `src/core/contracts/sensitive-operations.ts` (coordination) | Liste commune des catégories d'opérations sensibles (minimum de RC-04 : suppression ou archivage, écrasement des deux côtés, décision dans un état terminé ; catégories des connecteurs : première synchronisation, périmètre modifié) ; lue par M puis N (P3-5, D3-4, écart EC-47 ; chevauchement temporaire accepté CH-39) | Additif ; aucun consommateur modifié |
| 2026-09-29 | Contrat d'interface `src/renderer/features/types.ts` et noyau `src/core/domain/view-table.ts` (coordination) | Table d'une vue, règle unique (`viewColumnKeys`, `viewColumn`, `viewRows`, `viewCellText`, `viewTable`, `ViewTableOptions`) consommée par `ListView` et par l'export des vues ; `FeatureModule.viewActions` (`ViewAction`, `ViewActionContext`), `viewActions()` dans `registry.ts` (P3-4, D3-5 ; `f06c566`) | Additif ; comportement de la vue Liste inchangé |
| 2026-09-29 | `src/backend/modules/types.ts` (`ModuleContext.media`), `src/backend/app/media-gate.ts`, `src/backend/util/files.ts`, `src/renderer/features/types.ts` (coordination) | Accès au micro armé par le seul module `recordings` (`MediaGate` : `armMicrophone`, `disarmMicrophone` ; audio seul, durée bornée) ; écriture en flux `createAppendWriter` et reprise `publishPartialFile` ; `FeatureModule.meetingPanels` (`MeetingPanel`, `MeetingPanelContext`), `meetingPanels()` ; option e2e `fakeMedia` (P3-3, D3-6 ; `0f013bd`) | Additif ; toutes les autres permissions restent refusées |
| 2026-09-29 | Contrat d'interface `src/renderer/features/types.ts`, `registry.ts`, `src/renderer/shell/navigation.tsx` (coordination) | `FeatureModule.modulePanels` (`ModulePanel { key, order, placements, render }`, `ModulePanelPlacement` = `'project'` ou `'workspace'`, `ModulePanelContext { placement, projectId, openItem(projectId, itemId) }` : contexte minimal, ni objets, ni méthode, ni compte) ; `registry.modulePanels(placement)` ; `Route` projet : `itemId` facultatif (fiche ouverte à l'arrivée si l'objet appartient au projet) (pré-câblage P3-7, demande N-6 ; revue de l'ADR-N8) | Additif |
| 2026-09-29 | `src/core/contracts/capture.ts` (nouveau), `src/backend/workspace/call-context.ts` (nouveau), `src/backend/modules/types.ts`, `src/backend/workspace/session.ts`, `src/backend/api/dispatcher.ts` (coordination) | Pré-câblages P3-1 et P3-2 : type unique d'opération `CapturedCall`, règles des méthodes jamais captées (`STATION_METHOD_PATTERNS`, `LOCAL_PATH_PARAM`, octets) ; contexte d'appel (opération partagée par les appels imbriqués) ; `CaptureHook` (`onTransaction` dans chaque transaction qui écrit l'historique, `onCallEnd`), `CapturePort` (`setHook`, `replay`) réservé au module `sync` (`ModuleContext.capture`) ; `BackendModule.replication` (`replicatedTables`, `stationTables`, `uncapturedMethods`) ; `session.newEntityId()` (identifiants imposés au rejeu), `session.actor` propre à chaque appel (compte auteur au rejeu), `session.callInfo()` ; écritures de service : `session.runServiceOperation`, `checkServiceWrite`, `authorizeServiceWrite`, `WriteAuthorizer` installé par le seul module `access` (`ModuleContext.writes`) ; `ServiceOperation`, `ServiceWriteInput`, `ServiceWriteDecision` | Additif (sans crochet ni décision installés, comportement inchangé) |
| 2026-09-29 | `src/core/contracts/capture.ts`, `src/backend/workspace/call-context.ts`, `src/backend/modules/types.ts`, `src/backend/workspace/session.ts`, `src/backend/api/dispatcher.ts` (coordination) | Corrections après revue indépendante (`revues/2026-09-29-precablage-P3-1-P3-2.md`) : raisons de non-capture `secret`, `external`, `undeclared` (capture **sur déclaration explicite** : seules les méthodes d'un module qui déclare `replication` sont capturables) ; `SECRET_METHOD_PATTERNS`, `SECRET_PARAM`, `PARAMS_WITHHELD` (paramètres jamais transmis au crochet pour un secret ou des octets) ; motifs `*.nom` ; `ReplicationDeclaration.reproducedTables` (`events`) et `externalMethods` ; `CaptureTransaction.changes` et `notices` ; `CaptureCallEnd.error` ; `ReplayRequest.at` (heure d'origine rendue par `session.now()`) ; `CapturedCall.accountId` : `string` ; `session.outsideOperation(fn)` ; `ApiDispatcher.setCapturePolicy` remplace `setUncapturedMethods` ; gardes et filtres hors opération (phase `control`) ; propagation d'un appel imbriqué non capturable ; opération close à la fin de l'appel ; `ServiceWriteAction` : `plan`, `decide`, `status`, `capture`, `migrate` (toutes les écritures du noyau sous la décision) | Additif pour les modules (aucun ne les utilisait encore) ; `setUncapturedMethods` retiré (coordination seule) ; méthodes des modules sans déclaration désormais non capturables (`undeclared`) |
| 2026-09-29 | Module `packs` (G, mission 2 intégrée `66c9be8`) | Contrat `packs.*` (7 méthodes : `list`, `get`, `create`, `export`, `read`, `import`, `resolveTemplates`) ; format `project-os/element-pack` v1 (**proposé**, ADR G-2 ; empreinte de l'enveloppe à étendre en relance, M2-G-6) ; migration `packs.0001_versions` (figée) ; événements `element_pack` (`created`, `imported`, `exported`, `data.summary`) ; `resolveAccessTarget` du module ; méthodes sous la règle par défaut en attendant les précisions de K | Additif |
| 2026-09-29 | `src/core/contracts/entities.ts`, `src/core/contracts/api/core.ts`, migration `core.0007_proposal_kinds` (coordination) | Pré-câblage P3-6 (D2-8 ; ADR-N9 de N) : `PROPOSAL_KINDS` (`create`, `update`, `transition`) ; `Proposal.kind`, `targetItemId`, `baseRev`, `expected` (`ProposalExpected` : titre et champs avant, état de départ), `toState`, `stale` (calculé à la lecture) ; `proposals.create` = union (création inchangée, `kind` facultatif ; `update` : `itemId`, `baseRev`, titre et champs ; `transition` : `itemId`, `baseRev`, `to`) ; acceptation par `items.update` / `items.transition` avec la révision de base (périmée → `CONFLICT`, rien d'écrasé) ; `resultItemId` = objet modifié | Additif (la création reste compatible ; les lecteurs de `Proposal` ont six champs de plus) |
| 2026-09-29 | `src/core/contracts/entities.ts`, `src/core/contracts/api/core.ts`, `src/backend/workspace/call-context.ts`, `src/backend/modules/types.ts`, migration `core.0008_proposal_decision` (coordination) | Corrections du pré-câblage P3-6 après revue indépendante (`revues/2026-09-29-precablage-P3-6.md`) : `Proposal.decisionMode` (`human` / `policy`, `PROPOSAL_DECISION_MODES`), `decisionRef`, `decisionOperationId`, `sourceLabel` ; `ServiceOperation.label` (source lisible écrite par le module qui ouvre l'opération) ; `ServiceWriteTarget.proposalKind` et sujet d'une proposition = objet après acceptation ; `proposals.create` en union discriminée par `kind` ; service `ProposalService.applyByPolicy` (sans méthode d'API ; opération de service ; jamais IA ni état terminé ; événement `policy_applied`) ; aucune justification par défaut d'une transition acceptée | Additif ; comportement modifié : une transition à commentaire obligatoire exige une note à l'acceptation |
| 2026-09-29 | `src/core/contracts/api/documents.ts`, `src/core/formats/types.ts` (chantier L, mission 3 intégrée) | `TEMPLATE_FORMATS` += `fodt`, `fods`, `fodp`, `docm`, `xlsm`, `pptm` (colonne `format` libre : aucune migration) ; méthode `documents.exportView` (vue de la méthode d'un projet vers `.xlsx`, `.ods` ou `.csv`, fichier choisi hors de l'espace, jamais remplacé) et `VIEW_EXPORT_FORMATS` ; module de formats `views` (« Export des vues ») ; `templateExtensions()` rend aussi `.docm`, `.dotm`, `.xlsm`, `.xltm`, `.pptm`, `.potm`, `.fodt`, `.fods`, `.fodp` (N prévenu) | Additif |
| 2026-09-29 | `src/backend/api/dispatcher.ts`, `src/backend/workspace/call-context.ts`, `src/backend/workspace/session.ts`, `src/backend/modules/types.ts` (coordination) | Réserves de la levée de P3-1/P3-2 : un appel imbriqué hérite de la phase (`control` : hors opération) ; `session.outsideOperation` garde l'opération de service et refuse une transaction ouverte ; `session.now()` rend l'heure d'origine dans le gestionnaire d'un rejeu seulement ; `ReplayRequest.at` validée (ISO 8601 UTC) | Comportement précisé (aucun module ne l'utilisait encore) |
| 2026-09-29 | `src/core/contracts/entities.ts`, `src/backend/modules/core/proposals.ts` (coordination) | Réserves de la levée de P3-6 : `Provenance` (proposition) += `policy` (application par une politique) ; `proposals.accept` et `proposals.reject` refusés dans une opération de service ; `applyByPolicy` limité aux propositions de la source de l'opération et refusé pour une transition à commentaire obligatoire ; `proposalKind` transmis à la décision d'acceptation et de rejet | Additif ; comportements restreints (aucun appelant concerné) |
| 2026-09-29 | `src/core/packs/format.ts` (chantier G, relance 1 intégrée), `src/core/domain/conditions.ts` (coordination) | Pack d'éléments : l'empreinte couvre toute l'enveloppe sauf `checksum` (choix réversible de la coordination, M2-G-6) ; une copie sous une autre clé reçoit une nouvelle empreinte ; `typeKeys` refusé ; refus « trop imbriqué » ; `CATEGORY_LABELS` exporté (règle unique des libellés de catégories d'état, demande 9 de G) | Format de pack non diffusé : un pack créé avec `66c9be8` (empreinte du contenu seul) est refusé comme modifié (aucun espace réel concerné) |
| 2026-09-29 | `src/core/contracts/api/sync.ts`, `src/core/contracts/api/access.ts` (chantier K, mission 3 intégrée) | Réplication C3 : `sync.node` (`SyncNode` : `individual`, `unavailable`, `not-registered`, `unreadable`, `registered`), `sync.register`, `sync.join`, `sync.syncNow` (`SyncRunResult`), `sync.journal` (`SyncJournal`, `SYNC_JOURNAL_STATES`), `sync.issueAccountToken`, `sync.revokeAccountToken` (jeton d'amorçage en paramètre : secret par son nom, jamais capté) ; protocole `project-os-sync/1` (`src/core/sync/protocol.ts`) ; `AccessStatus.consequences` (nombres seulement) ; migration `sync.0002_journal` ; décision des écritures de service installée par `access` (tranche 1) | Additif (méthodes et types neufs ; migration neuve, `sync.0001_point` inchangée) |
| 2026-09-29 | `src/core/contracts/api/recordings.ts` (chantier M, mission 3 intégrée) | Capture du micro : `recordings.startCapture` (`CaptureStarted`, bornes `limits`), `appendCapture` (morceau en octets, raison `binary`), `pauseCapture`, `resumeCapture`, `stopCapture` (`RecordingSummary`), `abortCapture`, `captures`, `recoverCapture` ; `CAPTURE_MIME_TYPES`, `CAPTURE_STATUSES`, `CAPTURE_CHUNK_MAX_BYTES` (1 Mio), `CAPTURE_MAX_SECONDS` (4 h) ; `recordings.setAutoRetention` (activation seulement après aperçu, empreinte) ; migration `recordings.0002_captures` | Additif (méthodes neuves, migration neuve ; `recordings.0001_init` inchangée) |
| 2026-09-29 | `src/core/contracts/api/documents.ts` (chantier L, relance 1 de la mission 3 intégrée) | `GenerationReport.notices?` (« contient les macros du modèle ») ; `documents.exportView` rend `truncated` (cellules raccourcies à 32 767 caractères, 0 pour le CSV) ; `.docm`, `.xlsm`, `.pptm` exigent un type principal à macros (plus strict) ; `escapeXml` retire les caractères interdits par XML 1.0 | Additif pour `notices` et `truncated` ; plus strict pour les variantes à macros (un fichier sans type principal à macros est refusé) |
| 2026-09-29 | `src/core/contracts/api/meetings.ts` (coordination) | Commentaire seulement : le module `meetings` n'enregistre ni ne transcrit ; l'audio et la transcription relèvent du module `recordings` (panneau de la réunion, P3-3) | Aucun changement de forme |
| 2026-09-29 | `src/backend/modules/types.ts` (coordination) | `ReplicationDeclaration.stationFileDirs` (dossiers de `files/` propres au poste) ; règle : tables `stationTables` et dossiers `stationFileDirs` de tous les modules jamais synchronisés, retirés de l'état initial du point et après `sync.join` (EC-52, REP-20260929-1545-K-12) | Additif (champ facultatif) |
| 2026-09-29 | `src/core/contracts/api/sync.ts` (chantier K, relance de la mission 3 intégrée) | `sync.syncNow` accepte `resend` (renvoi explicite d'opérations locales) ; `SyncJournalEntry.resendable` ; `SyncJournal.divergences` (`SyncReferenceDivergence` : référence locale et référence du point) ; jeton `unreadable` ; migration `sync.0003_references` | Additif (paramètre facultatif, champs nouveaux) |
| 2026-09-29 | `src/core/contracts/api/recordings.ts` (chantier M, relance de la mission 3 intégrée) | `CaptureSummary.keepable` (« Conserver » proposé seulement si la capture est conservable) | Additif |
| 2026-09-29 | `src/core/contracts/api/extensions.ts` (chantier N, mission 3 intégrée) | Permission `schedule` (intervalle borné de 15 min à 7 jours, `ExtensionGrant.schedule`), `ExtensionRunRecord.trigger` (`manual`, `schedule`, `panel`), `extensions.panels` et `extensions.panelAction` (`ExtensionPanelView`, placements `project` et `workspace`), `data.apply` (application par politique hors catégories sensibles), portée « objet » pour `data.write`, propositions de modification et de transition par le courtier (`rev` rendue au code, `pendingReason` fermé : `confirmation_required`, `not_read`, `refused`), `ExtensionManifest.relaysAiOutput` (EC-53) ; migration `extensions.0004_schedule` | Additif (permissions, méthodes et champs nouveaux) |
| 2026-09-29 | `src/core/contracts/api/sync.ts`, `src/core/sync/protocol.ts`, `src/core/sync/journal.ts` (chantier K, relance suivante de la mission 3 intégrée) | `SyncStatus.clockOffsetMs` (décalage d'horloge du poste) ; `SyncRunResult.waiting` (opérations gardées « à envoyer » par une réponse transitoire du point, LK3-2) ; `sync.register` accepte `confirm` (réinscription d'un poste déjà inscrit, LK3-9) ; protocole : réponse de `pull` bornée en octets, réponse transitoire `retry` | Additif (champs et paramètre facultatifs) |
| 2026-09-29 | `src/core/contracts/api/recordings.ts` (chantier M, relance produit intégrée) | `recordings.appendCapture` : morceau reçu pendant la pause accepté sans réarmer le micro (commentaire du contrat) ; **2026-09-30 (LM4-3)** : seulement dans les 5 s qui suivent la pause, refus `VALIDATION` au-delà, la capture reste en pause | Comportement élargi puis borné, signature inchangée ; seul client : le panneau de M |
| 2026-09-30 | `src/core/contracts/api/sync.ts`, `src/core/sync/protocol.ts`, `src/core/access/targets.ts` (chantier K, relance LK4 intégrée) | `SyncJournalEntry.originAt` (heure d'origine d'une opération dont l'heure a été ramenée) ; `registerRequestSchema` (`expectedAccountId` facultatif, corps de `POST /v1/register` validé strictement, `{}` admis) ; règle de cible `workspaceWhen` facultative ; migration `sync.0004_origin_at` | Additif ; version du protocole inchangée (`project-os-sync/1`) |
| 2026-09-30 | `src/core/contracts/api/extensions.ts` (chantier N, relance 3 intégrée) | `ExtensionRunRecord.appliedWrites` (`ExtensionAppliedWrites` : nombre, objets, origines réseau accordées pendant l'exécution ; `null` si rien n'est appliqué) (R-36) | Additif (champ de sortie) |
| 2026-09-30 | Module `hosting` (chantier O) et module d'interface `team-setup` (chantier P), pré-câblés vides par la coordination (P7-1) | Contrat `src/core/contracts/api/hosting.ts` (aucune méthode), module backend et module d'interface `hosting` vides, module d'interface `team-setup` vide, inscrits dans les registres (moment A de la vague 7, R-39) | Additif |
| 2026-09-30 | `src/core/contracts/api/extensions.ts` (chantier N, relance 4 de la mission 3 intégrée) | `ExtensionAppliedWriteKind` exporté ; `ExtensionAppliedWrites.items[].kinds` (genres appliqués à l'objet, dans l'ordre, sans doublon ; `kind` = premier genre, inchangé) | Additif (champ de sortie calculé à la lecture ; aucune migration) |
| 2026-09-30 | `src/core/contracts/api/recordings.ts` (chantier M, relance LM5 intégrée) | `recordings.appendCapture` (LM5-1, LM5-2) : tout morceau reçu dans les 5 s qui suivent la pause est accepté ; un écart négatif (horloge du poste reculée depuis la pause) est refusé | Commentaire seul, signature inchangée |
| 2026-09-30 | `src/core/contracts/api/shell.ts` (chantier R, lot R3, moment C de la vague 7 intégré) | Méthode `shell.chooseSaveTarget` (mêmes paramètres que `shell.chooseSaveFile`) → `{ path, replaceConfirmed } \| null` (mécanisme commun des exports, V7-08, R-41) ; `shell.chooseSaveFile` inchangée | Additif |
| 2026-09-30 | `src/core/contracts/api/extensions.ts` (chantier N, mission 4 intégrée) | `EXTENSION_CONTRIBUTION_KINDS` += `pack` ; accord propre au poste : `node`, `onThisStation` (EC-46) ; `pack` (aperçu et état d'un pack apporté) ; migration `extensions.0005_station_grants` | Additif |
| 2026-09-30 | `src/core/contracts/api/packs.ts` (chantier G, mission 3 intégrée) | `packs.import.via` (`extensionId`, `extensionVersion` ; incompatible avec `targetKey`) ; `PackSource`, `PackDetail.source` ; migration `packs.0002_source` | Additif |
| 2026-09-30 | `src/core/contracts/api/documents.ts` (chantier L, mission 4 intégrée) | `documents.converterStatus`, `documents.exportPdf`, `documents.previewPdf`, `documents.previewFile` ; types `ConverterStatus`, `ConverterFamily` ; `TEMPLATE_FORMATS` += `rtf` (colonne `format` libre, aucune migration) ; précisions d'accès demandées à K (L-9) | Additif |
| 2026-09-30 | `src/core/contracts/api/sync.ts` (chantier K, moment C du soir intégré) | C4 : `SYNC_CONFLICT_KINDS`, `SyncConflict`, `sync.conflicts`, `sync.resolveConflict` (`mine`, `theirs`, `manual`, `acknowledge`) ; C7 (d)(e) : `sync.movePoint`, `sync.leave` ; `certificateSha256` facultatif ; migrations `sync.0005_conflicts`, `sync.0006_conflict_memory` | Additif (revue MC11-K : la règle « `theirs` réaligne ce poste » reste à tenir pour `same-field`, MC11-K-1) |
| 2026-09-30 | `src/core/contracts/api/hosting.ts` (chantier O intégré) | Huit méthodes `hosting.*` (`localStatus`, `createLocal`, `startLocal`, `stopLocal`, `renewBootstrapToken`, `forgetLocal`, `backupPoint`, `restorePoint`), `HOSTING_LOCAL_STATES` ; migration `hosting.0001_point_du_poste` | Contrat seul publié au pré-câblage (P7-1), rempli par O |
| 2026-09-30 | `src/core/contracts/api/connectors.ts` (chantier M intégré) | `REMOTE_KINDS` += `caldav` ; messagerie : `MAIL_SECURITIES`, dix méthodes `connectors.mail*` (comptes, secret, essai, messages, proposition, aperçu et envoi confirmé, trace) ; migration `connectors.0003_messagerie` | Additif ; précisions d'accès demandées à K (M-10, choix prudent : administration pour lire la boîte et envoyer) |
| 2026-09-30 | `src/core/contracts/api/core.ts`, `src/core/contracts/entities.ts`, `src/core/contracts/method.ts`, `src/core/contracts/api/imports.ts` (chantier R, lots R1, R5, R6, R7 intégrés) | `history.list.includeIncomingLinks` (R-1) ; `BaselineBudgetSnapshot`, `BaselineBudgetChange`, `BaselineBudgetComparison` (R-2) ; `ImportEncoding` += `utf-16be` et formats vCard, MPX, MSPDI (R-3) ; rôles de projet : `ProjectRoleSchema`, `projectRoles` de méthode, `ProjectRoleView`, `phases.assignRole` (R-4, ADR-R7) ; migration `core.0009_project_roles` | Additif (autorisations R-1 à R-4, LIV-20260930-1845-R) |
| 2026-09-30 | `src/core/contracts/api/documents.ts` (chantier L, FMT-6 intégré) | `ConverterFamily` += `drawing` | Additif |
| 2026-10-01 | `src/core/contracts/api/sync.ts` (chantier K, relance LK10 intégrée, moment C MC15) | `SYNC_CONFLICT_KINDS` += `proposal-decision` (décision d'une proposition prise au point, contraire à celle du poste ou non applicable ici ; « prendre acte ») | Additif |
| 2026-10-01 | `src/core/contracts/api/documents.ts` (chantier L, relance MC14 intégrée, moment C MC15) | `PREVIEW_TRUNCATED_PREFIX` (« Aperçu tronqué », paragraphe placé en tête et en fin de `documents.previewFile` quand le texte est coupé) | Additif |
| 2026-10-01 | `src/core/contracts/api/documents.ts` (chantier L, relance MC16 intégrée, moment C MC17) | `documents.exportProjectXml` (`documentId`, `versionId` facultatif, `targetPath`) → `{ path, sha256, size, version, tasks, resources }` : export en XML de projet (MSPDI) d'un planning importé comme pièce ; réserve MC17-L-2 (décision R-41 à suivre par `shell.chooseSaveTarget`) | Additif |
| 2026-10-01 | `src/core/contracts/api/shell.ts` (coordination, demande P-8, moment C MC17) | `shell.copySecret` (`text`, 1 à 4 096 caractères) → `{ clearAfterSeconds }` ; `shell.clearCopiedSecret` (sans paramètre) → `{ cleared }` ; copie par le processus principal, empreinte seule gardée ; réserves MC17-P8-1 à P8-4 (dont renommage du paramètre en `secret`) avant emploi par P | Additif |
| 2026-10-01 | `src/core/contracts/api/shell.ts` (coordination, réserve MC17-P8-4, moment C MC18) | `shell.copySecret` : paramètre renommé `text` → `secret` (règle de nommage du contrat : classé secret à la capture, paramètres retenus) | Incompatible pour la forme, **sans appelant** (aucune branche ne l'appelait) |
| 2026-10-01 | `src/core/contracts/api/documents.ts` (chantier L, relance MC17 intégrée, moment C MC18 ; demande L-15) | Exports de Documents (`exportTemplateFile`, `exportView`, `exportPdf`, `exportProjectXml`) : paramètre facultatif `overwrite` (remplacement confirmé, R-41) et champ de résultat `replaced` | Additif pour la forme ; **plus strict** : dossier de destination absent refusé (il était créé) |
| 2026-10-01 | `src/core/contracts/api/portfolio.ts` (coordination, L-13 (2), moment C MC18) | `portfolio.exportDependenciesVsdx` (`today`, `projectId` et `includeClosed` facultatifs comme `portfolio.dependencies`, `targetPath`, `overwrite` facultatif) → `{ path, size, sha256, replaced, nodes, edges }` : graphe des dépendances en diagramme Visio, règles R-41 ; aucune dépendance : `VALIDATION` | Additif |
| 2026-10-02 | `src/backend/modules/types.ts`, `src/backend/workspace/call-context.ts`, `src/backend/workspace/session.ts`, `src/backend/api/dispatcher.ts` (coordination, EC-56, demande K-16) | `ReplayRequest.actorId` et `actorName` (facultatifs, ensemble, texte non blanc, ≤ 64 et ≤ 200) : auteur inscrit à l'historique à la place du compte de l'opération ; droits, colonnes d'auteur du contenu et capture inchangés ; `ReplayState.historyActor` ; posés seulement par `sync/service.ts` (contrôle statique `tests/unit/rejeu-auteur-reserve.test.ts`) ; revue `revues/2026-10-02-revue-EC56.md` | Additif : sans les champs, comportement inchangé |
| 2026-10-02 | `src/backend/modules/types.ts`, `src/core/contracts/capture.ts`, `src/backend/workspace/layout.ts`, `src/core/contracts/api/index.ts`, `src/core/contracts/api/recordingShares.ts` (coordination : lot de contrat unique K-14 avec les contrats C5 ; revue `revues/2026-10-02-revue-ADR-K8-r4.md` et ses suites) | `ReplicationDeclaration` : `stationEventKinds`, `sharedContent` (`SharedContentDeclaration`), `managedFiles` (`ManagedFilesDeclaration`) ; `ModuleContext.files` **facultatif** (`FilesPort`, fourni par K à partir de C5) ; `FileRef`, `fileRefSchema`, `FILE_REF_PARAM`, `fileRefsOf`, `isFileRef`, `SHA256_HEX`, `SHARED_CONTENT_STATES`, `SHARED_COPY_STATES`, `SHARED_CONTENT_STATE_EFFECTS` ; `CONTENTS_DIR`, `CONTENTS_DIR_NAME`, `isReservedFilesEntry`, `isUnderContentsDir`, `workspacePaths().contents` ; clé `recordingShares` de l'API : squelette de 16 méthodes (10 captées, 6 lectures), constantes, enveloppe du contenu ; aucun gestionnaire (module `recordings`, M, ensuite). Règles, suites de K et de M et ordre : §9 | Additif (champs facultatifs, constantes et méthodes nouvelles) ; protocole `project-os-sync/1` inchangé, aucun schéma `sync*Schema` modifié ; migrations figées intactes ; méthodes sans gestionnaire : `UNSUPPORTED` avant tout contrôle (K14-15, K14-16) |
| 2026-10-02 | `src/backend/modules/types.ts`, `src/backend/api/dispatcher.ts`, `src/backend/workspace/session.ts`, `src/backend/workspace/call-context.ts`, `src/core/contracts/capture.ts`, `src/backend/workspace/layout.ts`, `src/core/contracts/api/recordingShares.ts` (coordination : correction du lot K-14 après sa vérification ciblée, K14L-1 à K14L-16) | `ReplayRequest.source?` (`'point'` \| `'received'`, `REPLAY_SOURCES`, valeur validée), `SessionCallInfo.replaySource`, `session.clockNow()` (échéance de `retire`) ; `isSafeFileRefName` (nom affiché portable) ; `outboxCallMatches` (compte attendu d'un élément de file) ; `isReservedFilesEntry` et `isUnderContentsDir` normalisés (alias de Windows, `..`) ; `encodeRecordingShareEnvelope` : `VALIDATION` ; `RECORDING_SHARE_DATE_PATTERN`, `RECORDING_SHARE_TIMESTAMP_PATTERN` ; règles du §9 complétées | Additif (champ facultatif, champ de sortie, fonctions nouvelles) ; plus strict, sans appelant : `fileRefSchema.fileName` ; plus large : noms reconnus comme magasin réservé |
| 2026-10-02 | `src/core/sync/protocol.ts`, `src/core/contracts/api/sync.ts`, `src/core/contracts/api/access.ts`, `src/core/access/catalog.ts`, `src/core/sync/journal.ts` (chantier K : commit de contrat seul du lot K-14, §9.3 point 1 ; EC-56 ; intégré au moment C MC31) | Protocole des contenus : `410` `share_stopped` / `share_purged`, en-tête `x-pos-error`, `reason` (et `x-pos-reason`) ajouté à `forbidden`, `429`, remises ; `sync.contentDeliveries`, `access.projectReaderCount` (lecture du projet) ; `SyncNode.tokenAccountId` (K14V-2), `SyncStatus.pointIdKnown` ; précisions d'accès des 16 méthodes `recordingShares.*` (§9.5, test) ; migrations `sync.0007_received_entities` (compte emprunté au réalignement, EC56-1, table propre au poste) et `sync.0008_station_event_ranges` (relevé reproduit des numéros retirés, K14L-2) ; réserves MC31-K14C-1 (`tokenAccountId` après un nouveau jeton) et MC31-K14C-3 (`flagConsentWithdrawn` en lecture) à lever avant la file | Additif (méthodes, champs, codes et motifs nouveaux ; version du protocole inchangée ; un poste ancien ne lit que `message`) |
| 2026-10-02 | `docs/CONTRACTS.md` §9.1 points 1 et 13 (coordination ; R-46 « a », MC31-M-1, MC31-M-2) | Ni titre ni date de réunion dans les paramètres captés, les lignes répliquées et `events.data` (décision R-46 D) ; portées « à venir » / « anciens » sur une indication calculée à l'origine ; citation d'une transcription déjà vidée par la conservation : ni copiée, ni gardée (mention à l'origine) | Règle resserrée avant tout code de partage ; M adapte `recordingShares.ts` (`meetingDate`, `recordingCreatedAt`) avant que `recordings.0006` soit figée |
| 2026-10-02 | `docs/CONTRACTS.md` §9.1 point 1 (coordination ; moments C MC32 et MC33) | MC32 : portée invoquée vérifiable à l'origine seulement, référence de l'autorisation dans `publish`, `meetingId` dans `requestGrant`, titulaire inconnu → compte choisi (point 5, §9.3). MC33 : lien enregistrement-réunion vérifiable à l'origine seulement, contrôle de `meetingId` dans `items` au rejeu (MC33-M-5) ; échéance de conservation d'un partage comptée depuis le partage (MC33-M-1) ; aucune contrainte `CHECK` à liste de valeurs dans une table répliquée (MC33-M-3) | Précisions avant les gestionnaires de M ; `recordings.0006` à changer une dernière fois avant le gel (retrait des `CHECK` d'état) |
| 2026-10-02 | `docs/CONTRACTS.md` §9.1 points 1, 4, 11 et §9.4 point 5 (coordination ; moment C MC34) ; `tests/unit/contrat-k14.test.ts` (test « méthodes livrées ») | Gestionnaires de M intégrés : refus `individual_mode` en mode individuel (M-14) ; identifiants UUID v7 datés : limite rattachée à R-48 (MC34-M-1) ; marge de l'échéance 10 min / 5 min (MC34-M-6) ; liste complète du « vérifiable à l'origine seulement » (MC34-M-12) ; retrait de la ligne `published` d'un partage devenu non actif, dépôt seulement d'un partage actif (MC34-M-4) ; rejeu reçu du point : « le point fait foi », source du rejeu posée par K (MC34-M-3) | Précisions sans changement de schéma ; `recordings.0005` et `recordings.0006_shares` figées |
| 2026-10-02 | `src/core/contracts/api/sync.ts` (chantier K, moment C MC35) ; `docs/CONTRACTS.md` §9.1 point 11, §9.4 point 5 (coordination) | K : `certificateSha256` facultatif ajouté à `sync.movePoint` ; épinglage de l'empreinte du certificat feuille du point (`configure`, `join`, `movePoint`), migration `sync.0009_point_certificate` (figée) ; source du rejeu `point` / `received` posée. Coordination : nom `received` (MC35-KR-4), transitions vers l'avant seulement au rejeu reçu (MC35-M-1), dates d'effet d'un réglage portées par l'opération (MC35-M-2), exemption de Q retirée (MC35-Q-2) | Additif ; aucun écran de saisie de l'empreinte encore (MC35-K-E6) |
| 2026-10-03 | `src/core/contracts/api/sync.ts`, `src/core/sync/fingerprint.ts`, `src/core/sync/protocol.ts` (chantier K, moment C MC36) ; `src/core/contracts/api/backup.ts`, `docs/CONTRACTS.md` §9.1 point 8, §9.4 point 5, `tests/unit/contrat-k14.test.ts` (coordination) | K : normalisation partagée de l'empreinte (`src/core/sync/fingerprint.ts`, formes avec ou sans deux-points, sortie d'OpenSSL ; à employer par P), schéma de `certificateSha256` élargi à une chaîne normalisée par le module ; `accountId` facultatif ajouté à `pullResponseSchema` (MC32-K-3). Coordination : `AuditIntegrity.retiredStationEvents` ; précisions MC36-M-1, M-2, M-4 et réponse M-16 (a) au §9.4 point 5 ; ligne du test de contrat à la forme complète de `setAuthorization` | Additif, sauf **MC36-KS-1** : `accountId` dans le corps strict de `GET /v1/ops` est refusé par un poste 0.8.0 (`unrecognized_keys`) ; choix réversible de la coordination (R-42) : le compte passe dans un en-tête de réponse (`x-pos-account`), corps inchangé, test de compatibilité avec le schéma de `af86ecd` ; à corriger par K avant toute nouvelle version remise au propriétaire (aucun poste 0.8.0 en équipe réelle, R-46 E) |
| 2026-10-03 | `docs/CONTRACTS.md` journal (coordination ; moment C MC37, demande K-20) | Réception des contenus partagés dans le cycle de synchronisation (§9.1 point 6) : **option (a)** — un lecteur du projet reçoit sa copie `received` (`held`, texte compris) ; le test de M « partage accepté au point et reçu par B sans texte » sera remplacé par M après l'intégration du branchement de K, par l'assertion de la revue `2026-10-03-moment-C-MC37-K-depot.md` (texte absent des tables répliquées, de `events.data` et des paramètres captés ; seule ligne qui le porte : la copie du compte lecteur choisi) | Aucun changement de code au contrat ; choix réversible (R-42) ; ordre : K corrige MC37-KD-4 et KD-5, adapte son test et branche la réception, puis M adapte le sien |
| 2026-10-03 | `src/core/contracts/api/sync.ts`, `src/core/sync/protocol.ts`, `src/backend/modules/sync/**` (chantier K, moment C MC38) ; `src/core/contracts/api/recordingShares.ts` (chantier M) | K : compte du jeton rendu en en-tête de réponse `x-pos-account`, corps de `GET /v1/ops` identique à 0.8.0 (MC36-KS-1) ; `sync.operationState { id }` (état d'une opération locale et dernier refus du point, pour M) ; dépôt, réception des copies dans le cycle (K-20 (a)), exécuteur de file ; migration `sync.0010_shared_contents` figée. M : `futureSince`, `pastSince` obligatoires dans `setAuthorization` (M-16 (a)) | Additif pour un poste 0.8.0 au protocole (vérifié par essai réel, revue `…-MC38-K36.md`) ; un poste 0.8.0 n'ouvre plus un espace qui a appliqué `sync.0010` (`WORKSPACE_TOO_NEW`) ; forme ancienne `{ future, past }` de `setAuthorization` refusée |
| 2026-10-03 | `docs/CONTRACTS.md` journal (coordination ; moment C MC38) | Choix réversibles (R-42) : (1) **MC38-K37-1** — au refus par le point d'une publication, le point retire le contenu qu'elle désignait si aucune ligne de partage ne le désigne (compte des références, §9.1 point 3) ; (2) **MC38-M-2** — une ligne d'autorisation est reliée à l'opération qui l'a créée par une lecture de K par identifiant créé (entrée ajoutée à `sync.operationState`), sans migration de M ; (3) **MC38-M-1** — l'écart appliqué au rejeu reçu reste inscrit dans l'historique du projet, avec un libellé propre (M-17 (a) : libellés ajoutés par la coordination) | À faire par K (1, 2), M (2, test E3), coordination (libellés M-17) |

## 9. Partage des transcriptions et fichiers par empreinte (lot K-14 et C5, 2026-10-02)

Lot de contrat unique écrit par la coordination (suites de la revue `docs/chantiers/controle/revues/2026-10-02-revue-ADR-K8-r4.md`,
qui font foi ; `docs/chantiers/controle/analyse-2026-09-30-decoupage-C4-C7.md` §3.3), corrigé après sa vérification
ciblée indépendante du 2026-10-02 (« prêt sous réserves », constats K14L-1 à K14L-17 ; choix de la coordination). Choix techniques
réversibles (R-42) ; les points métier ont été tranchés par le propriétaire (R-46, A à F, réponse « a » du 2026-10-02 :
les choix prudents du relecteur deviennent des règles, `coordination/reponses/REP-20261002-1250-R-46.md`). **Aucun code de partage** dans ce lot : contrats, constantes, squelette d'API, source
d'un rejeu et tests de contrat seulement (`tests/unit/contrat-k14.test.ts`, `tests/unit/contrat-k14-rejeu.test.ts`,
`tests/unit/contrat-c5.test.ts`).

### 9.1 Règles communes

1. **Aucun texte dans les paramètres d'une opération** : ni texte issu de l'enregistrement (transcription, citation),
   ni titre de réunion. Les opérations `recordingShares.*` ne portent que des métadonnées (identifiants, dates, auteur,
   empreinte, taille, règle de conservation ; seul texte libre admis : la justification de cette règle, saisie pour
   R-31, bornée à 2 000 caractères, dite « visible de toute l'équipe » à la saisie). **Aucun titre ni aucune date de
   réunion** dans les paramètres captés, dans les lignes répliquées (K14-12, décision R-46 D : « titre et date » réservés
   aux lecteurs du projet ; date ajoutée le 2026-10-02, MC31-M-1), **ni dans `events.data` écrit
   par un gestionnaire capté** (identifiants seulement, K14L-5). La date de l'enregistrement, proche de celle de la
   réunion pour une capture du micro, suit la même règle : le contrôle des portées « à venir » et « anciens » repose sur
   une indication calculée à l'origine (choix réversible de la coordination, R-42 ; M la définit avant que
   `recordings.0006` soit figée ; si un contrôle exige la date elle-même, M le dit avec sa raison et la coordination
   tranche). La portée invoquée (`coveringScope`) n'est vérifiable qu'à l'origine, seule à connaître la date de
   l'enregistrement : un auteur qui modifie son poste peut partager un enregistrement ancien sous une autorisation « à
   venir » (risque écrit et accepté par la coordination : il détient déjà le texte, MC32-M-1) ; pour un poste honnête
   mais en retard, `publish` porte la référence de l'autorisation en vigueur à l'origine, et le gestionnaire refuse au
   point un partage fait sous une autorisation retirée ou remplacée (choix réversible, R-42). La demande d'accord
   (`requestGrant`) porte l'identifiant de la réunion (`meetingId`, identifiant seul) pour que le responsable sache de
   quelle réunion il s'agit s'il lit le projet (MC32-M-2) ; comme la portée, le lien entre l'enregistrement et cette
   réunion n'est vérifiable qu'à l'origine (`recordings` est propre au poste) : au rejeu, le gestionnaire vérifie
   seulement dans `items` (répliquée) que `meetingId` désigne une réunion du projet donné (MC33-M-5). **Échéance de
   conservation d'un partage** (`retention.dueAt`, choix réversible de la coordination, R-42, MC33-M-1) : elle court
   **depuis le partage** (heure de création du partage, déjà répliquée), jamais depuis la création de l'enregistrement
   ou de la transcription, pour que `dueAt − durationDays` ne redonne pas la date de l'enregistrement ; la purge de
   l'origine (retrait par la file à l'échéance de l'original) reste le chemin normal ; une copie dont l'origine a
   disparu vit au plus l'écart entre la création de l'original et son partage au-delà de l'échéance de l'original
   (limite écrite) ; test du gestionnaire : `dueAt − durationDays` égale l'heure du partage, avec une marge de **10 minutes avant et 5 minutes après** pour l'écart d'horloge entre l'origine et le point (MC34-M-6, choix réversible : une marge d'une heure laissait passer une échéance comptée depuis un enregistrement partagé dans l'heure). Sont vérifiables **à l'origine seulement** (liste complète, MC34-M-12) : la portée invoquée, le lien enregistrement-réunion, l'appartenance de l'enregistrement au projet donné, l'auteur de l'enregistrement, l'accord d'enregistrement en vigueur, l'empreinte et la taille du contenu. **Aucune contrainte
   `CHECK` à liste de valeurs** dans une table répliquée (sorte, portée, état d'un partage ou d'une demande ; MC31-M-7,
   MC32-M-4, MC33-M-3) : la valeur est validée par le contrat à l'entrée du gestionnaire et au rejeu ; un état nouveau
   n'exige pas de reconstruire une table répliquée. **Limite générale** (MC32-M-7) : l'objet réunion lui-même
   (titre, date) est un objet du noyau (`items`), copié comme tout objet de projet sur tous les postes de l'équipe et
   masqué à l'écran aux comptes qui ne lisent pas le projet (contrôle local) ; la décision R-46 D est tenue pour les
   données du partage, pas pour cette copie générale (question R-48 au propriétaire). Même limite pour les
   **identifiants** (MC34-M-1, moment C MC34) : les identifiants du noyau sont des UUID v7, qui portent leur heure de
   création à la milliseconde ; l'identifiant d'un enregistrement (`recordingId`), répliqué dans les paramètres captés,
   les lignes du partage et `events.data`, redonne donc l'heure de l'enregistrement à tous les postes de l'équipe, comme
   l'identifiant et la date de la réunion copiés dans `items` ; limite écrite, rattachée à R-48 (si le propriétaire
   demande une réplication partielle, les identifiants répliqués du partage deviendront opaques). Le titre et la date voyagent dans le contenu, une enveloppe stricte
   (`RecordingShareEnvelope` : format, version, sorte, titre, date, texte), servie aux seuls lecteurs, écrite par
   `encodeRecordingShareEnvelope` (non-conformité : `VALIDATION` avec le champ en cause, K14L-11) et lue par
   `decodeRecordingShareEnvelope` (taille bornée, UTF-8 strict, objet strict). Le texte reçu est montré en texte seul,
   jamais interprété. Garde-fous (tests) : par nom (aucun paramètre capté nommé comme un titre ou un texte) et **par
   type** (toute chaîne captée est un identifiant de 64 caractères au plus, une date, une heure, une empreinte, une
   énumération, ou `retention.justification`) ; aucune colonne de `sharesTable` qui corresponde à
   `/title|text|excerpt|transcript|summary/`.
2. **Une seule règle d'identifiants** (K14-13) : les identifiants des lignes répliquées (partage, demande) sont créés
   par le gestionnaire (`session.newEntityId()`) et imposés au rejeu par `createdIds` ; ni `shareId` dans `publish`
   ni `grantId` dans `requestGrant` ; `publish` crée **une seule** ligne de `sharesTable`.
3. **Un seul magasin** (C5 et ADR-K8, K14-3) : au point, `managedFiles` et `sharedContent` passent par le même magasin
   et le même canal (`/v1/contents/<sha256>?projectId=`, clé (empreinte, projet)). Un couple n'est retiré du point que
   si **aucune** ligne `active` d'un `sharesTable` ni **aucune** ligne d'une table `managedFiles` ne le désigne (sans
   `projectColumn` : la référence vaut pour tout projet) ; le balayage du point ne vise que les contenus désignés par
   une déclaration ; `PRAGMA user_version` posé avant tout changement de schéma du magasin. Sur le poste, un fichier
   géré a son contenu dans `CONTENTS_DIR` ; un contenu partagé n'y est **jamais** rangé (`contentTable`, propre au
   poste, hors de l'état initial). `CONTENTS_DIR` part avec l'état initial (sous `files/`) : seuls des contenus désignés
   par `managedFiles` y sont rangés, et la préparation de l'état initial (K) retire de la copie tout contenu non désigné
   (K14L-13).
4. **Écrivains de `contentTable`** (K14-7) : lignes `published` écrites par M dans la transaction de `publish`
   (`account_id` = auteur, `state = 'held'`, `received_at` et `notice` à `NULL`, K14L-15), supprimées par M (arrêt,
   purge, conservation de l'origine), jamais modifiées par K (état du dépôt tenu par K hors de cette table) ; lignes
   `received` écrites, changées et supprimées par K seul ; chacun lit l'autre direction. **Partage devenu non actif par
   une opération reçue** (arrêt ou purge faits sur un autre poste, MC34-M-4, choix réversible de la coordination) : M
   retire la ligne `published` de l'origine hors rejeu (appel de premier niveau non capté, après la réception ou à
   l'ouverture de l'espace), jamais dans le rejeu ; K ne dépose que pour une ligne `published` dont le partage est
   `active` (un contenu arrêté ou purgé n'est jamais redéposé).
5. **File = appel de premier niveau** (K14-8, K14L-3, K14L-15) : M écrit la file (`outboxTable` : ajout dans la
   transaction de l'écriture locale, avec le **compte attendu** `account_id` = titulaire du jeton du poste à l'ajout,
   ou, s'il est inconnu (`tokenAccountId` `null` : nouveau jeton non encore confirmé, MC32-K-2, choix réversible de la
   coordination), le compte choisi ; une écriture locale, un retrait d'accord surtout, n'est **jamais refusée** faute de
   titulaire connu ; retrait de l'élément dans la transaction de l'appel qui l'exécute) ; K l'exécute : chaque élément
   est un appel de premier niveau par le dispatcher (schémas, contrôle d'accès, capture), hors de toute opération en
   cours, sous le compte attendu, qui doit être le compte choisi et le titulaire **confirmé** du jeton (sinon gardé et
   présenté ; titulaire inconnu : gardé jusqu'à la confirmation) ; méthode hors
   `outboxMethods`, refus ou erreur : gardé et présenté, jamais envoyé ni perdu ; **le dernier essai et le dernier
   refus sont tenus par K hors de la file**, dans ses propres tables. Moyen existant, vérifié par test : depuis un
   gestionnaire de `sync`, `session.outsideOperation(() => ctx.app.call(…))` ouvre une opération de premier niveau
   captée, distincte (un appel simplement imbriqué appartiendrait à l'opération du poste, non captée). Méthodes « file
   seulement » (`flagConsentWithdrawn`, `retire`) : à l'origine, le gestionnaire exige un élément qui correspond —
   même méthode, mêmes paramètres, **compte choisi = compte attendu** (`outboxCallMatches`, option (b) de K14L-3) —,
   sinon `FORBIDDEN`, cause `queue_only`. **Reste de risque écrit** : le même compte qui reproduit l'élément en appel
   direct l'exécute plus tôt (exécution anticipée, sans aucun droit nouveau : même méthode, mêmes paramètres, même
   contrôle d'accès) ; K ne propose jamais ces méthodes dans ses écrans. Le module n'écrit jamais une table répliquée
   hors d'un appel.
6. **Lecture de l'état** (K14-1, K14L-8) : le poste lit d'abord l'état de sa ligne répliquée, reçue avant tout `HEAD`
   du même cycle, et décide d'après elle ; le code du point ne fait que confirmer. Le point répond `410` d'après
   `sharesTable`, après la décision de lecture (non-lecteur : `404`), **seulement si aucune ligne `active` ne désigne
   le couple (empreinte, projet)** demandé (la route est adressée par empreinte, pas par partage) ; code d'après
   l'état : `stopped` et `consent_withdrawn` → `share_stopped`, `purged` et `retired` → `share_purged`. Un `404` ne
   retire une copie détenue que si la ligne est encore `active` et que le compte ne lit plus le projet d'après l'état
   d'accès répliqué du poste ; sinon : « contenu absent du point », copie gardée et signalée, et l'origine dépose de
   nouveau d'elle-même (§9.3, chemin (4)) ; un `404` sur une copie `pending` est un nouvel essai, sans annonce, puis
   annoncé après le délai fixé par K. Effets de chaque état : `SHARED_CONTENT_STATE_EFFECTS` (`active` : servi ;
   `stopped`, `consent_withdrawn` : retiré du point, copies gardées et signalées ; `purged`, `retired` : retiré, copies
   supprimées partout).
7. **Retrait d'accord** (K14-9, décision R-46 B) : `flagConsentWithdrawn` est rangé dans `methods.stop`
   (contenu retiré du point, copies signalées « accord retiré », suppression partout proposée à l'auteur).
8. **Historique propre au poste : dérogation en ajout seul** (ADK9-5 retenu) : `stationEventKinds` (genres
   `events.entity_kind`, jamais des actions) ; lignes retirées de la seule **copie** de l'état initial et de l'espace
   rejoint après `sync.join`, déclencheurs levés puis recréés dans la même transaction de cette copie ; l'historique
   reste en ajout seul partout ailleurs, celui du poste d'origine n'est jamais modifié ; nombre et plage des numéros
   retirés gardés sans contenu, lus par le contrôle d'intégrité (« lignes propres au poste d'origine retirées (R-35,
   Q3) » au lieu d'une lacune). **Un seul responsable, K** (K14L-2) : une table de K **reproduite** (déclarée dans
   `reproducedTables`, comme `events`), cumulative, ni répliquée (`workspace_meta` l'est : la concordance du poste
   d'origine différerait) ni propre au poste (`removeStationData` la viderait à chaque `sync.join`) ; lue par une
   fonction exportée par K, que `src/backend/modules/backup/audit.ts` (coordination) appelle (fait au moment C MC36 :
   plages bornées aux numéros attribués, regroupées, chaque groupe plafonné à ses numéros réellement absents ; champ
   `retiredStationEvents` d'`AuditIntegrity` ; exception de frontière nominative `audit.ts` → `sync/station.ts`, noms
   `retiredStationEventRanges` et `RetiredStationEventRange` seulement). Limite (MC36-C-3) : contrôle de cohérence, pas
   une preuve contre qui modifie le fichier de l'espace (lever les déclencheurs permet déjà de renuméroter). K traite ces genres comme
   des événements propres au poste partout où l'historique est comparé (K14L-16).
9. **Fichiers par empreinte** (C5) : une méthode qui porte un `FileRef` de premier niveau (`FILE_REF_PARAM` :
   `fileRef`, `fileRefs`, `…FileRef`, `…FileRefs`) reste capturable (ni chemin local ni octets ; vérifié sur le
   dispatcher réel) ; jamais de référence imbriquée ni sous un autre nom (garde-fou statique sur tous les contrats) ;
   tout contrat emploie `fileRefSchema`. Le nom affiché (`isSafeFileRefName`, K14L-6) est portable : ni `<>:"|?*`, ni
   séparateur, ni caractère de contrôle ou de sens d'écriture (U+202A à U+202E, U+2066 à U+2069, U+200E, U+200F,
   U+061C), ni point ou espace final, ni nom réservé de Windows (`isPortableSegment`, `src/core/domain/archive-paths.ts`) ;
   il n'est **jamais** un segment de chemin (`FilesPort.materialize`). Parcours de dépôt (K14L-12) : deux appels de
   premier niveau (dépôt non capté, puis appel capturable qui porte la référence), ou appel capturable lancé par
   `session.outsideOperation(() => ctx.app.call(…))` ; jamais un simple appel imbriqué, qui serait non capté sans le
   dire. Proposition à trancher par la coordination : une méthode commune du poste (par exemple `workspace.stageFile
   { path } → FileRef`) pour que chaque module n'en invente pas une. `sync` garantit la présence du contenu au point
   avant d'y faire accepter l'opération et sur le poste avant le rejeu, sinon `retry`. `CONTENTS_DIR`
   (`files/.contents`) est réservé : jamais dans `stationFileDirs`, jamais désigné par `managedFiles` ni par
   `materialize` ; reconnu sans la casse et sous ses alias de Windows (point ou espace final, flux `:`), chemins
   normalisés (`.` et `..`) avant le test (`isReservedFilesEntry`, `isUnderContentsDir`, K14L-7).
10. **`ModuleContext.files` facultatif** (choix réversible de la coordination) : le contexte est construit par
    `src/backend/app/backend-app.ts`, hors de ce lot ; le champ deviendra obligatoire quand K fournira le magasin.
    Aucune implémentation factice : vérifié absent de tout contexte de module.
11. **Accès** (K14-16) : sans précision de K, les 16 méthodes `recordingShares.*` relèvent de la règle par défaut
    (portée espace, écriture, permission explicite ; jamais par nature ni par un autre groupe ; vérifié). Sans
    gestionnaire, le dispatcher répondait `UNSUPPORTED` (« Opération inconnue ») avant tout contrôle, en mode individuel
    comme en équipe, sans rien écrire (vérifié) ; **depuis le moment C MC34** (gestionnaires de M intégrés, demande
    M-14) : en mode individuel, `publish` et `retire` sont refusés (`FORBIDDEN`, cause `individual_mode`) et `list` est
    vide, sans rien écrire (test « méthodes livrées » de `tests/unit/contrat-k14.test.ts`). Aucun module backend `recordingShares` n'est pré-câblé : les
    gestionnaires seront enregistrés par le module `recordings` (ADK9-3), qui reste capté pour `recordingShares.*`
    malgré son motif `recordings.*` (vérifié sur le dispatcher). **Balayage des droits de Q** (K14L-10,
    `tests/qualite/droits-balayage.spec.ts`, hors `verify`) : Q range « non livrée » la liste fermée
    `RECORDING_SHARE_CAPTURED_METHODS` + `RECORDING_SHARE_READ_METHODS` (seules méthodes sans gestionnaire) tant qu'elles
    répondaient `UNSUPPORTED`. Depuis le moment C MC34, aucune ne répond plus « non livrée » (les 16 sont refusées pour
    un compte sans attribution) ; **Q a retiré l'exemption au moment C MC35** (`b112a60`, suite MC31-Q-1, MC35-Q-2) :
    toute méthode `UNSUPPORTED` fait de nouveau échouer le balayage.
12. **Échéance de `retire`** (K14-13, K14L-4) : contrôlée **à l'origine** (appel non rejoué, horloge du poste) et **au
    point** (horloge du point), toujours sur `session.clockNow()`, jamais sur `session.now()` (heure de l'opération
    pendant un rejeu) ; **jamais** au rejeu, sur un poste, d'une opération reçue du point (le point fait foi). Moyen,
    contrat de la coordination codé dans ce lot : `ReplayRequest.source?: 'point' | 'received'`, posé par K dans ses
    appels de rejeu (`'point'` dans `src/backend/sync-server/authority.ts`, `'received'` dans
    `src/backend/modules/sync/service.ts`, seuls emplacements admis par le test), validé (toute autre valeur :
    `VALIDATION`, rien n'est exécuté), exposé aux modules par `session.callInfo().replaySource` (`'point'`,
    `'received'`, ou `null` hors rejeu ou sans source dite : le module applique alors la règle du point). Jamais un
    droit : le contrôle d'accès ne dépend pas de la source. Vérifié : valeur exposée pendant le rejeu et ses appels
    imbriqués, `null` hors rejeu, valeur invalide refusée, aucune fuite vers un appel concurrent, suivant ou tardif.
13. **Citations anciennes** (K14-5 (3), K14L-1, choix de la coordination) : à l'**origine** (poste qui passe en
    équipe), **avant** l'archive de l'état initial et **après** leur copie par M dans `recording_excerpts`, la
    coordination remplace `proposals.source_excerpt` par `UNSHARED_RECORDING_MENTION` sur le poste d'origine lui-même
    (le remplacement n'a lieu que pour une proposition dont la citation est **déjà** présente dans `recording_excerpts` ;
    sinon la proposition est gardée telle quelle et signalée, jamais perdue ; K14V-1). Exception (MC31-M-2, choix
    réversible de la coordination) : une citation dont la transcription a déjà été vidée par la conservation (R-31,
    `deleted_at` posé) n'est **pas** copiée par M ; à l'origine, la coordination la remplace quand même par la mention,
    sans copie, puisque la conservation en a déjà décidé la suppression :
    origine et copie restent concordantes (retirer dans la seule copie ferait refuser l'inscription du poste d'origine,
    `proposals` étant répliquée). Responsable : coordination (ligne `UC42.citations-anciennes-equipe` du registre) ;
    non codé dans ce lot. Test attendu : passage en équipe avec une citation ancienne, inscription du poste d'origine
    réussie (concordance), recherche brute de la citation au point et dans l'archive (absente), citation présente dans
    `recording_excerpts` à l'origine **avant** le remplacement (vérifié par le test). La copie des citations anciennes
    dans `recording_excerpts` est faite par **M** (sa table ; migration qui suit `recordings.0004_excerpts`, §9.4 point 1).
    Espaces déjà passés en équipe : aucun espace réel (décision R-46 E) ; aucune correction pour d'anciens passages.

### 9.2 Compatibilité (K14-15)

Protocole `project-os-sync/1` gardé : aucun schéma `sync*Schema` de `src/core/sync/protocol.ts` modifié (le lot n'en
importe que `SHARED_CONTENT_MAX_BYTES`). Un poste ancien qui reçoit une opération `recordingShares.*` la présente
comme un échec reçu (« Opération inconnue ») ; un point ancien refuse `publish`, refus présenté à l'auteur. Les
en-têtes `x-pos-error` et le champ `reason` de K seront des ajouts. `ReplayRequest.source` est facultatif : un rejeu
sans source se comporte comme avant (`replaySource` à `null`). Migrations figées non touchées. Hypothèse déjà écrite :
postes et point de même version. `audio` sera un ajout à `RECORDING_SHARE_KINDS` après C5.

### 9.3 Ce que K fait ensuite (fichiers de K ; d'abord un commit de contrat seul)

1. **Commit de contrat seul**, intégré vite, **avant tout gestionnaire de M** (condition d'ordre, K14L-14) :
   - `src/core/contracts/api/sync.ts` : `SyncNode.tokenAccountId` (titulaire du jeton du poste, `null` hors inscription et, depuis MC31-K14C-1, après un
     nouveau jeton ou un jeton effacé tant que le point ne l'a pas confirmé ;
     K14V-2), lu par M par `ctx.app.call('sync.node')` pour écrire le compte attendu d'un élément de file ; un élément
     dont le titulaire a changé (nouveau jeton) est gardé et présenté, jamais exécuté sous un autre compte ;
   - `src/core/sync/protocol.ts` : `CONTENT_ERROR_CODES` + `share_stopped`, `share_purged` (410, §9.1 point 6) ;
     en-tête `x-pos-error` sur toute erreur des routes de contenus, `HEAD` compris (K14-2) ; `reason: 'token_refused' |
     'account_disabled'` (champ et en-tête) ajouté au code `forbidden`, sans le changer ; ligne « 429 → inchangée, essai
     plus tard » ; nombre de remises (`x-pos-deliveries` sur `HEAD` pour le déposant ou un administrateur, ou
     `GET /v1/contents/<sha256>/deliveries`) ; routes C5 décrites ; `SyncStatus.pointIdKnown` (C7 (d)) ;
   - `src/core/contracts/api/sync.ts` : `sync.contentDeliveries { sha256, projectId } → { deliveries: number | null,
     present: boolean }` ;
   - `src/core/contracts/api/access.ts` : `access.projectReaderCount { projectId } → { count }` (calcul local sur
     l'état d'accès répliqué) ;
   - `src/core/access/catalog.ts` : précisions des 16 méthodes `recordingShares.*` (§9.5), **avec un test qui fige le
     §9.5** (administration pour `setAuthorization`, `decideGrant`, `stopAsManager`, `purgeAsManager` ; écriture sur le
     projet pour `requestGrant`, `publish`, `stop`, `purge`, `preview` ; lectures) ;
   - table reproduite du relevé des numéros retirés (§9.1 point 8) et sa fonction de lecture exportée.
2. **Code générique**, testé avec un module de test qui déclare `sharedContent`, `managedFiles` et
   `stationEventKinds` (comme la relance LK3) :
   - point : `410` selon §9.1 point 6 ; retrait au rejeu de `stop` et `purge` par compte des références (§9.1 point 3) ;
     balayage limité ; `PRAGMA user_version` du magasin ; `source: 'point'` dans ses appels de rejeu ;
   - poste : lecture générique de `sharedContent` ; dépôt des lignes `published` ; réception et lignes `received` ;
     `HEAD` par copie selon §9.1 point 6 (arrêt des `HEAD` du cycle au premier jeton refusé) ; exécution de la file
     (§9.1 point 5 ; dernier essai et refus hors de la file) ; `source: 'received'` dans ses appels de rejeu d'une
     opération reçue ; `stationEventKinds` dans `src/backend/modules/sync/station.ts`, avec le relevé dans la table
     reproduite, et traités comme propres au poste partout où l'historique est comparé (filtres `isStationEvent` de
     `sync/service.ts` et de `sync-server/authority.ts`, K14L-16) ; refus de `CONTENTS_DIR` dans `stationFileDirs`
     (`isReservedFilesEntry`) dans `stationDataOf` ou `removeStationData` ; préparation de l'état initial : retrait de
     la copie de tout contenu de `CONTENTS_DIR` non désigné par `managedFiles` (K14L-13) ;
   - C5 : magasin de l'espace et implémentation de `FilesPort` (fichiers nouveaux à attribuer à K, par exemple
     `src/backend/content-store/**`), dépôt et lecture par empreinte avant l'envoi et avant le rejeu, segments portables
     et chemins normalisés (`isUnderContentsDir`) ; la coordination branche ensuite `ModuleContext.files` dans
     `backend-app.ts` et le rend obligatoire ;
   - **les cinq chemins de K14-10** (K14L-9), avec leurs tests :
     1. *Déménagement du point* (`sync.movePoint`) : le magasin suit le dossier copié du point ; rien à faire.
        Test : après le déménagement, `HEAD` de chaque copie détenue → présent, aucune copie retirée ni annoncée.
     2. *Nouveau point créé depuis l'archive de l'espace* : le magasin est absent ; un lecteur reçoit `404` alors que
        la ligne est `active` et qu'il lit le projet → copie gardée et signalée « contenu absent du point » ; l'origine
        dépose de nouveau (chemin 4). Test : copies gardées, puis servies après le nouveau dépôt.
     3. *Sortie d'équipe* (`sync.leave`) : copies reçues retirées du poste, dit avant la confirmation (décision
        R-46 C, écran C7 (e)). Test : après la sortie, aucune ligne `received` ni aucun octet du texte sur le
        poste.
     4. *Contenu jamais déposé* (dépôt refusé, origine hors ligne ou disparue) : la copie reste `pending`, nouvel essai
        à chaque cycle, **annonce après un délai** fixé et écrit par K ; **l'origine contrôle elle-même la présence de
        ses lignes `published`** au point (`HEAD`, ou `sync.contentDeliveries.present`) et dépose de nouveau ; c'est le
        seul « canal » vers l'origine (aucun message entre postes) ; un dépôt refusé est présenté à l'auteur. Tests :
        dépôt différé (hors ligne), dépôt refusé (droit d'écriture perdu), annonce après le délai.
     5. *Sauvegardes du dossier du point* : elles contiennent les textes partagés à leur date ; la purge ne les atteint
        pas : limite écrite et montrée avant de partager (décision R-46 F). Test : la limite figure dans `recordingShares.preview`
        (`limits`) et à l'écran.
   - écran du point : annonces ;
   - fiche de K : point (b)7 remplacé par un renvoi à ce lot ; K-14 « révision 4, alignée, lot publié » (K14-14).
3. **Tests** : liste (i) de l'ADR-K8, tests de K14-1 (`stop` puis `HEAD` avant et après la réception ; nouveau partage
   du même texte) et de K14-3 (deux partages de la même empreinte ; fichier de C5 de même empreinte) ; e2e sur deux
   postes avec un vrai processus de point (outil de Q, R-42).

### 9.4 Ce que M fait ensuite (fichiers de M)

1. **Étape 0** (LIV-20261002-1000-M, livrée par M en `1f4a4f0`, moment C MC30) : citation dans `recording_excerpts`
   dans tous les modes ; `recordings.0003_author_account` (`created_by_account_id`) ; `recordings.0004_excerpts` (table
   `recording_excerpts`, vide à sa création). **Suite de l'étape 0, responsable M** (K14V-1) : migration suivante qui
   copie dans `recording_excerpts` les citations anciennes des propositions issues d'un enregistrement
   (`proposals.source_excerpt`), sans modifier `proposals` ; préalable au remplacement par la coordination (§9.1
   point 13).
2. **Contrat** `src/core/contracts/api/recordingShares.ts` : cédé à M (fiche de M à compléter par la coordination) ;
   formes de résultat de départ, extensions additives ; `publishProposals` (EC-54) dans un second ajout, additif, sans
   identifiant de proposition en paramètre (K14-13).
3. **Migrations** suivantes de M (après la copie des citations anciennes ; 0001 à 0004 figées intactes) : tables répliquées `recording_shares` (colonnes
   imposées de `sharesTable`, sans texte ni titre), `recording_share_authorizations`, `recording_share_grants`, sans clé
   étrangère vers une table propre au poste ; tables propres au poste `recording_share_contents` et
   `recording_share_outbox` (colonnes imposées).
4. **Déclaration** (`src/backend/modules/recordings/index.ts`) : tables ci-dessus ; `uncapturedMethods :
   ['recordings.*', …RECORDING_SHARE_READ_METHODS]` ; `sharedContent : { sharesTable: 'recording_shares', methods: {
   publish: ['recordingShares.publish'], stop: ['recordingShares.stop', 'recordingShares.stopAsManager',
   'recordingShares.flagConsentWithdrawn'], purge: ['recordingShares.purge', 'recordingShares.purgeAsManager',
   'recordingShares.retire'] }, contentTable: 'recording_share_contents', outboxTable: 'recording_share_outbox',
   outboxMethods: ['recordingShares.flagConsentWithdrawn', 'recordingShares.purge', 'recordingShares.retire'] }` ;
   `stationEventKinds` : genres des enregistrements (ADK9-5 en relève cinq : `recording`, `recording_consent`,
   `recording_transcript`, `recording_retention`, `recording_capture` ; liste exacte établie par M). Le test de
   contrat vérifie la déclaration dès qu'elle existe (tables, colonnes imposées et sans texte, méthodes captées,
   `shareId`).
5. **Gestionnaires** `recordingShares.*`, enregistrés par le module `recordings`, **après** l'intégration des
   précisions d'accès de K (K14L-14) : contrôles de la table §9.5 ; au rejeu, aucune table propre au poste ; « file
   seulement » par `outboxCallMatches` (§9.1 point 5) ; échéance de `retire` selon §9.1 point 12
   (`callInfo().replaySource`, `session.clockNow()`) ; `events.data` sans texte ni titre (identifiants seulement) ;
   cible d'accès de `shareId` et `grantId` par `resolveAccessTarget` (projet de la ligne). **Rejeu reçu du point**
   (MC34-M-3, choix réversible de la coordination : « le point fait foi », comme pour l'échéance de `retire`) : une
   opération que le point a acceptée est appliquée sur chaque poste sans y refaire les contrôles qui dépendent de l'état
   local (portée, réunion du projet, état de départ, réglages en attente) ; seuls restent les contrôles de forme et
   d'identité ; un refus au rejeu reçu est une divergence à signaler (test), jamais une ligne manquante en silence. K
   pose la source du rejeu (`point` au point, `received` sur un poste qui reçoit : valeurs du contrat codé de K,
   MC35-KR-4, demande M-15) dans ses deux appels (§9.3) ; fait au moment C MC35 (un refus au rejeu reçu est consigné,
   compté et annoncé « Écart avec le point »). Au rejeu reçu, **seules les transitions vers l'avant** s'appliquent
   (MC35-M-1, choix réversible de la coordination) : un état final (`purged`, `retired`, demande décidée) n'est jamais
   quitté, une opération qui ramènerait en arrière est ignorée et signalée comme écart. **Dates d'effet d'un réglage
   d'autorisation** (MC35-M-2, choix réversible) : posées à l'origine et portées par l'opération, vérifiées par le point
   (ordre, cohérence), reprises telles quelles au rejeu reçu, jamais recalculées sur l'état local d'un poste.
   **Précisions du moment C MC36** (choix réversibles de la coordination, R-42) : (a) « vers l'avant seulement » vaut pour
   les **partages et copies** (états finaux `purged`, `retired`) ; pour une **demande**, le point n'accepte qu'une
   décision : au rejeu reçu, la décision du point s'applique même sur une demande déjà décidée localement, l'écart est
   signalé (comme les propositions chez K) — MC36-M-1 ; (b) un même état reçu n'est pas un écart (ignoré sans
   signalement) ; un état latéral de même rang (`stopped` ↔ `consent_withdrawn`) : l'état du point s'applique, écart
   signalé — MC36-M-4 ; (c) une ligne d'autorisation dont l'opération locale a été **refusée par le point** n'est plus
   « en vigueur » sur le poste : M choisit la ligne en vigueur parmi les lignes reçues du point et les lignes locales
   pas encore refusées ; K expose dans son contrat la lecture du refus d'une opération locale par son identifiant (le
   dernier refus est tenu par K hors de la file, §9.1 point 5) ; en attendant, limite écrite par M, sans fuite (le point
   refuse) — MC36-M-2 ; (d) dates d'effet **obligatoires** dans le schéma de `setAuthorization` (réponse M-16 (a)) ; la
   forme ancienne `{ future, past }` est refusée, la branche de calcul local au rejeu reçu est retirée.
6. **Conservation portée, retrait d'accord, écrans** (`src/renderer/features/recordings/**`) : masquage MC24 ; avant de
   partager : notice, profil et adresse du point, lecteurs (`access.projectReaderCount`), taille et borne, conservation
   (justification « visible de toute l'équipe »), limites (dont les sauvegardes du point) ; remises
   (`sync.contentDeliveries`) ; copie reçue en lecture seule, ni envoi à un assistant ni export (décision R-46 A).
7. **Fiche de M** : borne lue dans `SHARED_CONTENT_MAX_BYTES` (K14-11) ; `meetingTitle` retiré de `requestGrant` et de
   `publish` ; `shareId` retiré de `publish` ; `textSha256` remplacé par `contentSha256` (empreinte de l'enveloppe) ;
   liste des précisions d'accès (§9.5) confirmée à K.

### 9.5 Précisions d'accès demandées à K (liste de M, revue K-14)

| Méthode | Nature et portée | Contrôles du gestionnaire (M) |
|---|---|---|
| `setAuthorization`, `decideGrant`, `stopAsManager`, `purgeAsManager` | administration de l'espace | — |
| `requestGrant`, `publish`, `stop`, `purge` | écriture sur le projet | auteur (origine : `created_by_account_id` ; rejeu : compte de l'opération) |
| `flagConsentWithdrawn` | file seulement ; forme au catalogue au choix de K | auteur de la ligne (= compte de l'opération) ; élément de file du même compte à l'origine |
| `retire` | file seulement ; forme au catalogue au choix de K | tout compte ; élément de file du même compte à l'origine ; échéance selon §9.1 point 12 |
| `authorization` | lecture, espace, `anyScope` | — |
| `grants` | lecture | responsable : toutes ; sinon les siennes |
| `list`, `received` | lecture du projet, par ligne | masquage MC24 (`list`) ; copies du compte choisi (`received`) |
| `content` | lecture du projet | copie `held` seulement |
| `preview` | écriture sur le projet | auteur |

### 9.6 Ordre de travail sans chevauchement

0. M, étape 0 (en cours).
1. Coordination : ce lot et sa correction (vérification ciblée faite : « prêt sous réserves », réserves traitées) ;
   intégration (EC-56 déjà repris dans la même branche) ; cession de `recordingShares.ts` à M ; livraison à Q de la
   liste « non livrée » (§9.1 point 11). Plus tard, avant le passage en équipe d'un espace qui a des citations
   anciennes : remplacement des citations à l'origine (§9.1 point 13, ligne `UC42.citations-anciennes-equipe`) ; message
   du contrôle d'intégrité (`src/backend/modules/backup/audit.ts`, appel de la fonction de K) ; branchement de
   `ModuleContext.files` quand K fournit le magasin.
2. K : commit de contrat seul (§9.3 point 1, avec le test du §9.5), intégré vite.
3. En parallèle : K, code générique avec un module de test ; M, tables, gestionnaires (après l'étape 2), écrans. Aucun
   fichier commun.
4. Assemblage : tests d'intégration de K avec la vraie déclaration de M ; e2e sur deux postes avec un vrai point ;
   `npm run verify`, `npm run lint:overlaps`, `migrations-frozen`.

Points ouverts : fichier de l'espace hors projet au magasin du point (`projectColumn`
absent, C5) ; élément de file devenu sans objet (partage déjà dans l'état visé : présenté, puis retiré par M, règle à
écrire) ; méthode commune de dépôt `workspace.stageFile` (proposition, coordination).
