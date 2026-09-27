# Chantier I — Extensions déclaratives

- **Branche** : `claude/chantier-i-extensions` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-38 (« Utilisateur : installer et gérer une extension. L'extension annonce version, capacités,
  permissions et compatibilité ; son absence n'empêche pas le noyau de fonctionner »)
- **Dépend de** (lecture seule) : packs de méthode `project-os/method-pack` v1 et leur import (`studio.readPack`,
  `studio.importPack`, `src/core/studio/pack.ts`), méthodes (`methods.*`), bibliothèque et import de modèles
  documentaires (`documents.importTemplate`, `documents.library` ; décision R-16 : modèles génériques, anonymes, sans
  appartenance), historique (`history.*`), dialogues natifs (`shell.*`), utilitaire ZIP partagé
  `src/backend/util/zip.ts` (petits fichiers, réponse A-7), écriture CSV `src/core/domain/csv.ts` si besoin
- **Session** : `session_01ANMFnwm1563gqy1ZdHoxgW` (lancée le 2026-09-27) ; **responsable** au registre des responsabilités : ligne `UC38.extensions`
- **Question au propriétaire déjà posée** : R-17 (extensions exécutant du code) ; ne pas la reposer, avancer sur les
  extensions déclaratives

## Principes (décidés par la coordination)

- **Extensions déclaratives seulement** en V1 : une extension apporte du **contenu** (méthodes, modèles documentaires
  génériques), jamais du code. Une extension qui déclare du code, un script ou une capacité inconnue est **refusée avec
  une explication** (le code exécutable relève d'une décision du propriétaire : question R-17, déjà posée).
- **Manifeste** `project-os/extension` v1, lisible par un humain : identifiant stable, nom, version (semver),
  description, éditeur facultatif (texte libre, aucune identité imposée), licence facultative (identifiant SPDX),
  compatibilité (version minimale de l'application, versions de formats), **capacités** apportées (liste typée des
  contributions), **permissions** demandées (V1 : aucune ; le champ existe et est affiché), empreinte SHA-256 de
  chaque contribution.
- **Deux temps, confirmation humaine** : *inspection* d'un fichier d'extension (manifeste, compatibilité, empreintes,
  contributions, conflits de clés avec l'espace, permissions) sans rien écrire, puis *installation confirmée* ;
  chaque étape est tracée dans l'historique.
- **Aucun retrait automatique** : désactiver, désinstaller ou remplacer une extension ne supprime ni méthode, ni
  version de méthode, ni modèle, ni donnée de l'utilisateur. Une contribution utilisée reste disponible et indique son
  origine (« issue de l'extension X »).
- **Pas de remplacement silencieux** : une nouvelle version d'extension apporte de nouvelles versions de méthodes
  (les projets existants restent sur leur version, migration explicite UC-14) ; une clé déjà utilisée par une méthode
  de l'espace est signalée à l'inspection.
- **Réutilisation imposée, jamais de réécriture** (revue indépendante du lancement, 2026-09-27) :
  - une contribution « méthode » est un fichier `project-os/method-pack` v1, inspecté et installé **uniquement** par
    `studio.readPack` et `studio.importPack` (appelés par l'API depuis le module, `ctx.app.call(…)`, la frontière
    interdisant d'importer le module Studio ; si cet appel pose problème, c'est une demande au coordinateur, jamais une
    copie de `installState`) ; le champ `dependencies` des packs reste vide en v1 ;
  - empreintes par `src/backend/util/hash.ts`, versions par `src/core/domain/semver.ts`, archive par
    `src/backend/util/zip.ts` (petits fichiers) ;
  - un modèle documentaire est installé par `documents.importTemplate` ; à la création d'une extension, le fichier
    d'un modèle est obtenu par `documents.exportTemplateFile` (copie fidèle ou anonymisée par l'adaptateur de D ;
    contre-revue, NOUVEAU-3), sans réécrire l'anonymisation ; une origine « extension » des modèles ou des méthodes
    est une **demande** au coordinateur (contrats de D et du noyau), pas une modification de ces fichiers ;
  - **désactiver** une contribution méthode = `methods.deprecate` motivé, **réactiver** = `methods.reinstate` ;
    désactiver un modèle = son archivage (`documents.updateTemplate`) ; aucune API ne supprime une version publiée
    ni un modèle : il n'y a pas de « retrait » de contribution en v1.
- Les « capacités » d'une extension v1 sont des **contributions de contenu** ; ce ne sont pas les capacités
  exécutables du contrat de fournisseurs (D-05, UC-40), qui n'a pas encore de responsable.
- **L'absence d'extension ne bloque rien** : le noyau, les méthodes fournies et les espaces existants fonctionnent sans
  aucune extension ; un espace qui contient des contributions d'une extension désinstallée s'ouvre normalement.
- **Partage** : créer une extension à partir de méthodes et de modèles de l'espace (export), anonymisation proposée
  pour les modèles (R-16).
- Aucun réseau (installation depuis un fichier choisi), aucune IA, aucune règle métier propre à une organisation,
  aucun contenu d'organisation fourni ; exemples de test neutres.

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/extensions.ts` (méthodes `extensions.*`)
- `src/core/extensions/**` (logique pure : manifeste, validation, compatibilité, empreintes, plan d'installation)
- `src/backend/modules/extensions/**` (migrations `extensions.NNNN_nom`, service, installation par les API existantes)
- `src/renderer/features/extensions/**` (section « Extensions » de l'espace)
- `tests/unit/extensions*.test.ts`, `tests/integration/extensions*.test.ts`, `tests/e2e/extensions.spec.ts`,
  fichiers de test sous `tests/fixtures/extensions/`
- `docs/chantiers/I-extensions.md`

Le module est pré-câblé par la coordination (contrat vide, backend, interface, registres). Tout autre fichier est en
lecture seule : les demandes vont dans « Demandes au coordinateur » (ex. une origine « extension » dans les listes de
méthodes ou de modèles), avec un contournement si possible.

## Résultats attendus

1. **Format et inspection** : manifeste validé (champs obligatoires, semver, compatibilité, empreintes, contributions
   connues), fichier d'extension lu sans dépendance ; rapport d'inspection lisible (ce qui sera ajouté, ce qui existe
   déjà, ce qui est refusé et pourquoi).
2. **Installation confirmée** : méthodes importées comme versions immuables (uniquement par `studio.readPack` et
   `studio.importPack`),
   modèles documentaires ajoutés à la bibliothèque de l'espace ; table du module : extensions installées, version,
   contributions et leur origine ; réinstallation de la même version sans doublon.
3. **Gestion** : liste des extensions (version, capacités, permissions, compatibilité, état), désactivation et
   réactivation par la dépréciation réversible des versions de méthodes (`methods.deprecate` / `methods.reinstate`)
   et l'archivage des modèles (contributions non proposées pour un nouveau projet, jamais retirées des projets qui les
   utilisent), désinstallation sans retrait automatique (l'extension est marquée désinstallée, ses contributions
   restent avec leur origine).
4. **Création d'une extension** depuis l'espace (méthodes publiées et modèles choisis, anonymisation proposée).
5. **Section « Extensions »** de l'espace, avec l'origine des contributions visible.

## Critères de validation

- Unitaires : manifeste (champs manquants, semver, compatibilité refusée avec explication, empreinte fausse,
  contribution inconnue ou exécutable refusée), plan d'installation (conflits de clés, versions).
- Intégration : inspection sans écriture ; installation → méthode disponible pour un nouveau projet, modèle dans la
  bibliothèque ; nouvelle version → nouvelle version de méthode, projet existant inchangé ; désinstallation → projet
  existant intact, méthode et modèle conservés avec leur origine ; persistance après réouverture ; espace ouvert sans
  le module installé (aucune extension) inchangé.
- e2e `tests/e2e/extensions.spec.ts` (Electron réel, dialogue natif simulé) : installer une extension de test depuis un
  fichier → inspection → confirmation → méthode choisie dans l'assistant de projet → désactivation → désinstallation →
  projet toujours ouvrable → relance : état conservé.
- `npm run verify` et `npm run licenses` verts.

## Demandes au coordinateur

Format du protocole `docs/coordination/README.md` (une entrée par question, ID stable `I-<n>`, statut exact
`en attente d'une réponse`, session, branche, commit, contexte, options, ce qui est bloqué, ce qui peut continuer).

### I-1 — Origine « extension » visible dans le catalogue des méthodes, l'assistant de projet et la bibliothèque des modèles
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier I — session session_01ANMFnwm1563gqy1ZdHoxgW — branche claude/chantier-i-extensions — commit a318c19 — 2026-09-27T03:05Z
- Session destinataire : session_01ANMFnwm1563gqy1ZdHoxgW
- Question exacte : « Comment afficher “issue de l'extension X” là où une méthode ou un modèle apporté par une extension apparaît hors de la section Extensions (Studio, assistant de projet, bibliothèque des modèles) ? »
- Contexte : les méthodes sont importées par `studio.importPack` (origine `imported`) et les modèles par `documents.importTemplate` (origine `imported`, portée `library`), comme imposé par la revue du lancement. Le module fournit l'origine exacte par `extensions.origins` (méthodes par `clé@version`, modèles par identifiant, avec nom, version et état de l'extension). Ces écrans sont dans des fichiers de la coordination (Studio, projets) et de D (documents), en lecture seule pour I.
- Options : (a) recommandée : les écrans concernés appellent `extensions.origins` (déjà livrée, aucun changement de contrat partagé) et affichent « issue de l'extension X » à côté de l'origine actuelle ; (b) ajouter une valeur `extension` à `MethodOrigin` et `TemplateOrigin` (contrats du noyau et de D, migration, reprise des données) ; (c) ne rien afficher hors de la section Extensions.
- Bloqué : rien. Contournement en place : la section « Extensions » affiche l'origine de chaque contribution et son état dans l'espace ; les motifs de dépréciation posés par la désactivation citent l'extension (« Extension « X » désactivée : motif »), visibles dans le Studio.
- Peut continuer : tout le reste du chantier.
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### I-2 — Libellés du journal pour les événements d'extension
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier I — session session_01ANMFnwm1563gqy1ZdHoxgW — branche claude/chantier-i-extensions — commit a318c19 — 2026-09-27T03:05Z
- Session destinataire : session_01ANMFnwm1563gqy1ZdHoxgW
- Question exacte : « Pouvez-vous ajouter les libellés `extension` → « Extension » (`KIND_LABELS`) et `extensions` → « Extension » (`MODULE_ACTION_LABELS`) dans `src/renderer/features/history/JournalPage.tsx` ? »
- Contexte : le module trace `extensions.installed`, `extensions.install_interrupted`, `extensions.disabled`, `extensions.enabled`, `extensions.uninstalled` et `extensions.created` (entité `extension`, identifiant de l'extension), chacun avec `data.summary` lisible. Le journal affiche aujourd'hui les identifiants bruts (`extension`, `extensions.uninstalled`) : constaté dans l'e2e `extensions.spec.ts`, qui vérifie la présence des événements par ces identifiants.
- Options : (a) ajouter les deux libellés (même mécanisme que C-2, E-2, D-5) ; (b) laisser les identifiants bruts.
- Bloqué : rien (les événements sont tracés et lisibles dans le détail). Après (a), l'assertion e2e sur `extensions.uninstalled` sera à adapter par I ou par la coordination.
- Peut continuer : tout.
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### I-3 — Documentation partagée et registre pour UC-38
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier I — session session_01ANMFnwm1563gqy1ZdHoxgW — branche claude/chantier-i-extensions — commit a318c19 — 2026-09-27T03:05Z
- Session destinataire : session_01ANMFnwm1563gqy1ZdHoxgW
- Question exacte : « Pouvez-vous reporter l'état d'UC-38 dans `docs/STATUS.md`, le module `extensions` dans `docs/ARCHITECTURE.md`, l'API `extensions.*` et le format `project-os/extension` v1 dans `docs/CONTRACTS.md`, et l'état de la ligne `UC38.extensions` du registre, à l'intégration ? »
- Contexte : ces fichiers ne sont pas attribués à I. Contenu à reporter : compte rendu final ci-dessous (format, API, règles, limites). Aucune dépendance nouvelle (`docs/DEPENDENCIES.md` inchangé).
- Options : (a) report par la coordination à l'intégration ; (b) autoriser I à modifier ces fichiers.
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### I-4 — Trace de l'inspection dans l'historique
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier I — session session_01ANMFnwm1563gqy1ZdHoxgW — branche claude/chantier-i-extensions — commit a318c19 — 2026-09-27T03:05Z
- Session destinataire : session_01ANMFnwm1563gqy1ZdHoxgW
- Question exacte : « L'inspection seule (sans installation) doit-elle laisser un événement dans l'historique, alors que la fiche demande aussi une inspection “sans rien écrire” ? »
- Contexte : la fiche demande à la fois une inspection sans écriture et « chaque étape tracée dans l'historique ». Choix réversible appliqué : l'inspection n'écrit rien (vérifié par le test d'intégration « inspection ») ; l'événement `extensions.installed` porte ce que l'inspection a établi (empreinte du fichier, mode, action par contribution, constats d'attention). Une inspection non suivie d'installation ne laisse pas de trace.
- Options : (a) garder ce choix ; (b) tracer aussi chaque inspection (un événement `extensions.inspected`, l'inspection écrit alors dans le journal).
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : aucune
- Historique des réponses : aucune

## Journal

- 2026-09-27 — fiche créée par la coordination (moment A de `docs/chantiers/controle/PROCEDURE.md`).
- 2026-09-27 — lancement (session `session_01ANMFnwm1563gqy1ZdHoxgW`) : branche créée depuis `origin/claude/cool-curie-c6snmd`
  (`12d9b60`). Base constatée verte : `npm ci` puis `npm run verify` (vitest 475 réussis / 4 ignorés, e2e 35 réussis).
- 2026-09-27 — tranche 1 (logique pure) : contrat `extensions.*` (`src/core/contracts/api/extensions.ts`), manifeste,
  compatibilité, contrôle de l'archive et plan d'installation (`src/core/extensions/`). Vérifié :
  `npx vitest run tests/unit/extensions.test.ts` (19 réussis). Reste : backend, interface, e2e.
- 2026-09-27 — LIV-20260927-0240-I reçu (message initial de la session, 2026-09-27 vers 02:40Z UTC).
- 2026-09-27 — tranche 2 (backend) : migration `extensions.0001_registry`, service (inspection sans écriture,
  installation par `studio.readPack`/`studio.importPack` et `documents.inspectFile`/`documents.importTemplate`,
  désactivation par `methods.deprecate`/`documents.updateTemplate`, réactivation par `methods.reinstate`,
  désinstallation sans retrait, origines, création par `studio.exportPack`/`documents.exportTemplateFile`).
  Vérifié : `npx vitest run tests/integration/extensions.test.ts` (8 réussis).
- 2026-09-27 — tranche 3 (interface) : section « Extensions » et e2e `tests/e2e/extensions.spec.ts` (2 parcours).
  Vérifié : `npm run test:e2e -- tests/e2e/extensions.spec.ts` (2 réussis). Contrôle `npm run overlaps -- --chantier I` :
  aucun chevauchement. Demandes I-1 à I-4 consignées. Plafond de taille décompressée ajouté (50 Mo).
- 2026-09-27 — fusion de `origin/claude/cool-curie-c6snmd` (`784af3e`, EC-21 et corrections de fiches) sans conflit
  (`a318c19`).
