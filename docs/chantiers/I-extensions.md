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
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier I — session session_01ANMFnwm1563gqy1ZdHoxgW — branche claude/chantier-i-extensions — commit a318c19 — 2026-09-27T03:05Z (heure erronée, postérieure au commit : le commit de la fiche 3dc77ae date de 02:58:21Z, qui fait foi)
- Session destinataire : session_01ANMFnwm1563gqy1ZdHoxgW
- Question exacte : « Comment afficher “issue de l'extension X” là où une méthode ou un modèle apporté par une extension apparaît hors de la section Extensions (Studio, assistant de projet, bibliothèque des modèles) ? »
- Contexte : les méthodes sont importées par `studio.importPack` (origine `imported`) et les modèles par `documents.importTemplate` (origine `imported`, portée `library`), comme imposé par la revue du lancement. Le module fournit l'origine exacte par `extensions.origins` (méthodes par `clé@version`, modèles par identifiant, avec nom, version et état de l'extension). Ces écrans sont dans des fichiers de la coordination (Studio, projets) et de D (documents), en lecture seule pour I.
- Options : (a) recommandée : les écrans concernés appellent `extensions.origins` (déjà livrée, aucun changement de contrat partagé) et affichent « issue de l'extension X » à côté de l'origine actuelle ; (b) ajouter une valeur `extension` à `MethodOrigin` et `TemplateOrigin` (contrats du noyau et de D, migration, reprise des données) ; (c) ne rien afficher hors de la section Extensions.
- Bloqué : rien. Contournement en place : la section « Extensions » affiche l'origine de chaque contribution et son état dans l'espace ; les motifs de dépréciation posés par la désactivation citent l'extension (« Extension « X » désactivée : motif »), visibles dans le Studio.
- Peut continuer : tout le reste du chantier.
- Réponse en vigueur : REP-20260927-0310-I-1 — Retenue (a) : l'origine est affichée par la coordination (EC-29, `b6e08a4`) en appelant `extensions.origins`. Vérifié sur l'assemblage par la coordination (`npm run verify` : 511 tests, 40 e2e) puis sur la branche I après fusion (relance, voir journal).
- Historique des réponses : REP-20260927-0310-I-1 (2026-09-27, LIV-20260927-0327-I-RELANCE)

### I-2 — Libellés du journal pour les événements d'extension
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier I — session session_01ANMFnwm1563gqy1ZdHoxgW — branche claude/chantier-i-extensions — commit a318c19 — 2026-09-27T03:05Z (heure erronée, postérieure au commit : le commit de la fiche 3dc77ae date de 02:58:21Z, qui fait foi)
- Session destinataire : session_01ANMFnwm1563gqy1ZdHoxgW
- Question exacte : « Pouvez-vous ajouter les libellés `extension` → « Extension » (`KIND_LABELS`) et `extensions` → « Extension » (`MODULE_ACTION_LABELS`) dans `src/renderer/features/history/JournalPage.tsx` ? »
- Contexte : le module trace `extensions.installed`, `extensions.install_interrupted`, `extensions.disabled`, `extensions.enabled`, `extensions.uninstalled` et `extensions.created` (entité `extension`, identifiant de l'extension), chacun avec `data.summary` lisible. Le journal affiche aujourd'hui les identifiants bruts (`extension`, `extensions.uninstalled`) : constaté dans l'e2e `extensions.spec.ts`, qui vérifie la présence des événements par ces identifiants.
- Options : (a) ajouter les deux libellés (même mécanisme que C-2, E-2, D-5) ; (b) laisser les identifiants bruts.
- Bloqué : rien (les événements sont tracés et lisibles dans le détail). Après (a), l'assertion e2e sur `extensions.uninstalled` sera à adapter par I ou par la coordination.
- Peut continuer : tout.
- Réponse en vigueur : REP-20260927-0310-I-2 — Retenue (a) : libellés ajoutés par la coordination (`960fc45`), assertion de l'e2e adaptée aux libellés lisibles. Vérifié sur l'assemblage par la coordination (`npm run verify` : 511 tests, 40 e2e) puis sur la branche I après fusion (relance, voir journal).
- Historique des réponses : REP-20260927-0310-I-2 (2026-09-27, LIV-20260927-0327-I-RELANCE)

### I-3 — Documentation partagée et registre pour UC-38
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier I — session session_01ANMFnwm1563gqy1ZdHoxgW — branche claude/chantier-i-extensions — commit a318c19 — 2026-09-27T03:05Z (heure erronée, postérieure au commit : le commit de la fiche 3dc77ae date de 02:58:21Z, qui fait foi)
- Session destinataire : session_01ANMFnwm1563gqy1ZdHoxgW
- Question exacte : « Pouvez-vous reporter l'état d'UC-38 dans `docs/STATUS.md`, le module `extensions` dans `docs/ARCHITECTURE.md`, l'API `extensions.*` et le format `project-os/extension` v1 dans `docs/CONTRACTS.md`, et l'état de la ligne `UC38.extensions` du registre, à l'intégration ? »
- Contexte : ces fichiers ne sont pas attribués à I. Contenu à reporter : compte rendu final ci-dessous (format, API, règles, limites). Aucune dépendance nouvelle (`docs/DEPENDENCIES.md` inchangé).
- Options : (a) report par la coordination à l'intégration ; (b) autoriser I à modifier ces fichiers.
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : REP-20260927-0310-I-3 — Retenue (a) : documentation et registre reportés par la coordination (`960fc45`). Vérifié sur l'assemblage par la coordination (`npm run verify` : 511 tests, 40 e2e) puis sur la branche I après fusion (relance, voir journal).
- Historique des réponses : REP-20260927-0310-I-3 (2026-09-27, LIV-20260927-0327-I-RELANCE)

### I-4 — Trace de l'inspection dans l'historique
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier I — session session_01ANMFnwm1563gqy1ZdHoxgW — branche claude/chantier-i-extensions — commit a318c19 — 2026-09-27T03:05Z (heure erronée, postérieure au commit : le commit de la fiche 3dc77ae date de 02:58:21Z, qui fait foi)
- Session destinataire : session_01ANMFnwm1563gqy1ZdHoxgW
- Question exacte : « L'inspection seule (sans installation) doit-elle laisser un événement dans l'historique, alors que la fiche demande aussi une inspection “sans rien écrire” ? »
- Contexte : la fiche demande à la fois une inspection sans écriture et « chaque étape tracée dans l'historique ». Choix réversible appliqué : l'inspection n'écrit rien (vérifié par le test d'intégration « inspection ») ; l'événement `extensions.installed` porte ce que l'inspection a établi (empreinte du fichier, mode, action par contribution, constats d'attention). Une inspection non suivie d'installation ne laisse pas de trace.
- Options : (a) garder ce choix ; (b) tracer aussi chaque inspection (un événement `extensions.inspected`, l'inspection écrit alors dans le journal).
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : REP-20260927-0310-I-4 — Retenue (a) : l'inspection n'écrit rien ; l'événement d'installation porte ce qu'elle a établi. Vérifié sur l'assemblage par la coordination (`npm run verify` : 511 tests, 40 e2e) puis sur la branche I après fusion (relance, voir journal).
- Historique des réponses : REP-20260927-0310-I-4 (2026-09-27, LIV-20260927-0327-I-RELANCE)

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
- 2026-09-27 — vérification finale sur l'assemblage fusionné (`a318c19` + fiche) : `npm run verify` code 0 (vitest
  503 réussis / 4 ignorés, e2e 38 réussis) ; `npm run licenses` code 0 (aucune dépendance ajoutée). Aucun nouveau
  commit de coordination à fusionner à 03:15Z.
- 2026-09-27 — LIV-20260927-0327-I-RELANCE reçu le 2026-09-27 à 03:27:37Z (heure de dépôt de la notification ;
  lecture et `date -u` à 03:27:53Z). Branche de coordination fusionnée dès réception (EC-29, I-2, I-3, C-I-1).
- 2026-09-27 — modifications de la coordination dans les fichiers de I, consignées ici (règle 13) :
  `tests/e2e/extensions.spec.ts` (assertion du journal adaptée aux libellés lisibles, réponse I-2, `960fc45`) ;
  `src/backend/modules/extensions/service.ts` et `tests/integration/extensions.test.ts` (C-I-1 : `slugify` du noyau au
  lieu de `slug()`, nom de fichier attendu `templates/compte_rendu.docx`, `0527029`).
- 2026-09-27 — correction : les questions I-1 à I-4 portaient « 03:05Z » alors que leur commit (`3dc77ae`) date de
  02:58:21Z ; l'heure du commit fait foi (mention ajoutée à chaque question).
- 2026-09-27 — LIV-20260927-0339-I-EC31 reçu le 2026-09-27 à 03:39:13Z (dépôt de la notification ; `date -u` à la
  lecture : 03:39:18Z) ; traité dans la section « Relance du 2026-09-27 », complément EC-31.
- 2026-09-27 — LIV-20260927-0445-I-RELANCE2 reçu le 2026-09-27 à 04:45:45Z (dépôt de la notification ; `date -u` à la
  lecture : 04:46:03Z) ; branche de coordination fusionnée dès réception ; traité dans la section « Relance 2 ».
- 2026-09-27 — corrections (relance 2) : la vérification finale de la relance 1 était datée « vers 03:50Z », après son
  commit `eb66349` (03:46:29Z), dont l'heure fait foi (NOUVEAU-R-2) ; le code 2 de `npm run overlaps -- --chantier I`
  venait de la branche J introuvable localement (seule la branche de coordination avait été récupérée), pas du constat
  `STATUT_CONTRADICTOIRE` (NOUVEAU-R-3) ; C-I-13 est désormais couvert par un test unitaire (NOUVEAU-R-6).
- 2026-09-27 — LIV-20260927-0537-I-RELANCE3 reçu le 2026-09-27 à 05:37:30Z (dépôt de la notification ; `date -u` à la
  lecture : 05:37:47Z) ; branche de coordination fusionnée dès réception ; traité dans la section « Relance 3 ».
- 2026-09-27 — LIV-20260927-0614-I-RELANCE4 reçu le 2026-09-27 à 06:14:21Z (dépôt de la notification ; `date -u` à la
  lecture : 06:14:35Z) ; branche de coordination fusionnée dès réception ; traité dans la section « Relance 4 ».
- 2026-09-27 — LIV-20260927-0726-I-RELANCE5 reçu le 2026-09-27 à 07:26:46Z (dépôt de la notification ; `date -u` à la
  lecture : 07:27:07Z) ; branche de coordination fusionnée dès réception ; traité dans la section « Relance 5 ».

## Compte rendu final (2026-09-27, mis à jour à la relance 5)

**UC couvert** : UC-38 (installer et gérer une extension déclarative ; son absence n'empêche rien).

**Résultats vérifiés**
- Format `project-os/extension` v1 : archive ZIP (`.posext` provisoire tant que le nom du produit n'est pas décidé,
  R-05 ; `.zip` accepté) avec `extension.json` lisible (identifiant, nom, version semver, description, éditeur et
  licence SPDX facultatifs, compatibilité stricte : version minimale et versions de formats, permissions : aucune
  accordée en v1, contributions `method` et `template` avec empreinte SHA-256). Refus expliqués : code déclaré
  (nature, champ ou fichier exécutable), contenu actif d'un modèle (EC-31), nature ou champ inconnu (y compris dans
  la compatibilité), fichier non déclaré ou en double, empreinte fausse, chemin non sûr, permission demandée, format
  ou application trop anciens, version plus ancienne que celle installée, extension désactivée (réactiver d'abord).
  Limites de taille testées (20 Mo de fichier, 200 entrées, 10 Mo par entrée, 50 Mo décompressés).
- Inspection sans écriture (vérifiée) ; rapport avec les alertes de simulation des méthodes et les remarques des
  modèles, sans doublon ; installation confirmée, refusée si le fichier a changé ; constats non bloquants montrés à
  la confirmation conservés dans l'événement `extensions.installed`. Méthodes : uniquement `studio.readPack` /
  `studio.importPack`. Modèles : `documents.inspectFile` puis `documents.importTemplate` (bibliothèque de l'espace,
  métadonnées identifiantes retirées (sans rendre le contenu anonyme, EC-33), sans association ; `acceptActiveContent` jamais transmis). Réinstallation sans doublon ; nouvelle
  version = nouvelles versions de méthodes, projets existants inchangés ; conflit refusé, jamais remplacé.
- Gestion : désactivation motivée (`methods.deprecate`, motif borné par `METHOD_DEPRECATION_REASON_MAX` ; archivage
  par `documents.updateTemplate`), réactivation limitée à ce que la désactivation avait mis hors service
  (`methods.reinstate`) ; toute opération interrompue (installation, désactivation, réactivation, remise en service,
  création) est tracée et se complète en la relançant (testé par échecs simulés) ; désinstallation = changement
  d'état, aucune suppression. Origine affichée dans la section et, par la coordination (EC-29), dans le Studio,
  l'assistant de projet et la bibliothèque des modèles.
- Création d'une extension depuis l'espace : tous les contrôles avant le premier export, refus sans rien écrire :
  modèles inspectés comme à l'installation (contenu actif ou problèmes → refus, refus regroupés par identifiant de
  modèle) ; méthodes existantes et publiées ; taille exacte de chaque pack (fonctions pures du format, limite des
  packs) et limites de l'archive, manifeste compris ; manifeste avec des identifiants de contribution dérivés, bornés
  et numérotés en cas de doublon, de sorte qu'un identifiant dérivé ne fasse pas refuser une méthode valide. Puis
  packs sans nom de profil (`anonymous`), cités dans l'historique de la méthode (`forArchive`), modèles par
  `documents.exportTemplateFile` avec retrait des métadonnées identifiantes proposé (qui ne rend pas un modèle anonyme,
  EC-33 : avertissement affiché) ; archive construite et contrôlée (20 Mo compressée) dans le dossier temporaire du
  logiciel, puis écrite par l'écriture atomique commune (temporaire `<destination>.project-os-tmp` : aucun fichier de
  l'utilisateur voisin touché) ; tout échec après le premier export est tracé (`extensions.create_failed`), avec un
  message en français qui dit que rien n'a été créé, et ne laisse rien sur le disque (testé).
- Interface : section « Extensions » (liste, détail avec origine et état de chaque contribution, installation en deux
  temps, désactivation, réactivation, désinstallation, création).

**Fichiers** : `src/core/contracts/api/extensions.ts`, `src/core/extensions/{index,manifest,plan}.ts`,
`src/backend/modules/extensions/{index,migrations,service}.ts` (migration `extensions.0001_registry`),
`src/renderer/features/extensions/{index.tsx,ExtensionsPage.tsx,InstallDialog.tsx,CreateDialog.tsx,labels.ts,extensions.css}`,
`tests/unit/extensions.test.ts` (29), `tests/integration/extensions.test.ts` (29), `tests/e2e/extensions.spec.ts` (2),
`tests/fixtures/extensions/builder.ts`, cette fiche.

**Commandes exécutées** (résultats de la dernière exécution : section de la dernière relance, ci-dessous) : `npm ci` ; `npm run verify` ;
`npm run licenses` ; `npm run overlaps -- --chantier I` ; tests ciblés à chaque tranche.

**Limites** : une application sans le module ne peut pas ouvrir un espace où sa migration a été appliquée (règle
générale du noyau pour une migration inconnue) ; installation non atomique entre contributions (interruption tracée,
extension marquée incomplète, réinstallation sans doublon) ; pas de signature d'éditeur (l'empreinte garantit
l'intégrité, pas l'identité) ; modèles seulement DOCX, versés en bibliothèque sans association ; dossiers temporaires
orphelins possibles si le processus est tué pendant une analyse (C-I-10, accepté) ; règle de chemin sûr à factoriser
par la coordination (CH-29).

**Décisions locales** (hypothèses techniques réversibles consignées par la coordination) : suffixe `.posext` ; refus
d'une version plus ancienne ; refus d'installer sur une extension désactivée ; champs inconnus refusés ; inspection
non tracée (I-4, confirmée).

**Questions ouvertes** : aucune de I (I-1 à I-4 traitées) ; R-17 (code exécutable et contenu actif dans les
extensions) reste au propriétaire.

## Relance du 2026-09-27 (LIV-20260927-0327-I-RELANCE, revue du moment C)

**Constats traités** (fichiers attribués à I seulement, aucune fonction nouvelle) :

| Constat | Correctif | Vérification |
|---|---|---|
| C-I-2 | `SEMVER_PATTERN` importé de `src/core/contracts/method.ts` ; `EXTENSION_ID_PATTERN` gardé à part, commenté | unitaires existants (version, compatibilité) |
| C-I-3 | `installMode` ne compare que des versions valides (sinon `null`, le constat « version » s'affiche) ; interface tolérante | unitaire « C-I-3 » |
| C-I-4 | Motif de dépréciation borné à 1000 caractères (`deprecationReason`) ; désactivation, réactivation et remise en service à l'installation interrompues tracées (`extensions.disable_interrupted`, `extensions.enable_interrupted`, `extensions.install_interrupted`), extension laissée dans son état, reprise complète | unitaire « C-I-4 » ; intégration « C-I-4 » (échec simulé de `documents.updateTemplate`) |
| C-I-5 | Champ inconnu de `compatibility` refusé (constat bloquant `unknown_field`) | unitaire « C-I-5 » |
| C-I-7 | Packs exportés avec `anonymous: true` (toujours) ; texte du dialogue de création : ni nom de profil ni donnée de projet, seul l'éditeur indiqué est inscrit, un modèle non anonymisé garde ses métadonnées | intégration « C-I-7 » (aucun « Testeur » dans l'archive) |
| C-I-8 | Alertes de simulation de `studio.readPack` (avertissement/information) et remarques de `documents.inspectFile` (information) reprises dans le rapport | unitaire « C-I-8 » |
| C-I-9 | Tests ajoutés : limites (entrée > 10 Mo, total > 50 Mo, > 200 entrées, fichier > 20 Mo), entrée en double, installation interrompue puis complétée sans doublon | intégration « C-I-9 » (2 tests) |
| C-I-12 | Messages sans « R-17 » (référence en commentaire) | unitaire (refus du code) |
| C-I-13 | Statut de méthode « Publiée » (au lieu de « En service ») | vérifié par lecture du code ; test unitaire « libellés (C-I-13) » ajouté en relance 2 |

Hors périmètre (coordination) : C-I-6 (EC-31, un message dira comment reconnaître le contenu actif pour le rendre
bloquant), C-I-10, C-I-11, C-I-14, C-I-16, C-I-17.

**Vérifications** (après fusion de `origin/claude/cool-curie-c6snmd` jusqu'à `15b3b16`, tête `c59ae8b`) :
`npm run verify` code 0 (vitest 524 réussis / 4 ignorés dont 23 unitaires et 12 d'intégration d'extensions ; e2e 41
réussis) ; `npm run licenses` code 0 ; `npm run overlaps -- --chantier I` : aucun chevauchement, un seul constat
`STATUT_CONTRADICTOIRE` attendu (README : I « intégré » alors que les commits de la relance ne le sont pas encore) ;
verdict « vérification incomplète » (code 2) dû en réalité à la branche J introuvable localement (voir journal,
NOUVEAU-R-3).

**Limites mises à jour** : dossiers temporaires orphelins possibles si le processus est tué pendant une analyse
(C-I-10, accepté) ; contenu actif des DOCX non détecté tant que EC-31 n'est pas livré.

**Complément EC-31** (réception au journal). Branche de coordination fusionnée (`d7497d2`). À l'inspection, un `activeContent` non vide
rendu par `documents.inspectFile` pour une contribution « modèle » est un constat **bloquant**
(`template_active_content`, contribution refusée, liste affichée dans le rapport) ; l'installation ne transmet jamais
`acceptActiveContent`. Vérifié : unitaire « contenu actif des modèles (EC-31) », intégration « un modèle à macros est
un constat bloquant dès l'inspection » (rien n'est écrit), et `tests/integration/extension-active-content.test.ts` de la
coordination (non modifié) toujours vert. La limite « contenu actif non détecté » ci-dessus est levée.

**Vérification finale de la relance** (commit `eb66349`, 2026-09-27T03:46:29Z, après fusion de `origin/claude/cool-curie-c6snmd`
jusqu'à `2116ca2` — EC-31 et EC-20 compris —, tête `c3aff75`) : `npm run verify` code 0 (vitest 532 réussis /
4 ignorés, e2e 42 réussis) ; `npm run licenses` code 0 ; `npm run overlaps -- --chantier I` : aucun chevauchement,
seul constat `STATUT_CONTRADICTOIRE` attendu (commits de la relance non encore intégrés) ; verdict « vérification
incomplète » (code 2) dû à la branche J introuvable localement, pas à ce constat (NOUVEAU-R-3). Aucune question ouverte de I ; R-17 reste au propriétaire.

## Relance 2 du 2026-09-27 (LIV-20260927-0445-I-RELANCE2, revue du moment C de la relance 1)

| Constat | Correctif | Vérification |
|---|---|---|
| C-I-8 | `remarks` lues au lieu de `notices` ; `active_content` (constat bloquant à part) et `identifying_metadata` (copie anonymisée) non répétés ; `images` repris ; constats non bloquants (attention et information) inscrits dans `extensions.installed` (`data.findings`) | unitaire « C-I-8 » ; intégration « C-I-8 » |
| NOUVEAU-R-5 | `METHOD_DEPRECATION_REASON_MAX` importé du contrat du noyau | vérifié par lecture du code (le test « C-I-4 » passerait aussi avec une valeur recopiée) |
| NOUVEAU-R-10 | `forArchive` = archive visée transmis à `studio.exportPack` ; échec tracé seulement pour l'écriture de l'archive, sans test (correction en relance 3 : contrôles avant tout export, tout échec après le premier export tracé et testé, NOUVEAU-R2-1) | intégration « NOUVEAU-R-10 » (réussite seulement) |
| NOUVEAU-R-8 | Création : chaque modèle exporté inspecté ; contenu actif → refus sans rien écrire (modèles contrôlés avant tout export de méthode), liste des modèles et invitation à les retirer ; phrase de la fiche corrigée | intégration « NOUVEAU-R-8 » |
| NOUVEAU-R-9 | « Code exécutable : aucun signalé » seulement sans constat de code ou de contenu actif ; sinon mention exacte | e2e `extensions.spec.ts` (deux cas) |
| NOUVEAU-R-4 | — (comportement déjà en place) | intégration « NOUVEAU-R-4 » : échecs simulés de `methods.reinstate` (réactivation, réinstallation), état conservé, reprise complète |
| NOUVEAU-R-2, -3, -6, -7 | Fiche : heure du commit, cause réelle du code 2, test du libellé, compte rendu à jour, accusé EC-31 au journal | relecture |

**Vérifications** (après `git fetch --all --prune` et fusion de `origin/claude/cool-curie-c6snmd`, tête `60d0906`,
2026-09-27T04:48:33Z) : `npm run verify` code 0 (vitest 575 réussis / 4 ignorés ; e2e 43 réussis) ;
`npm run licenses` code 0 ; `npm run overlaps -- --chantier I` code 0, « aucun chevauchement trouvé » (seul constat :
`STATUT_CONTRADICTOIRE` attendu, commits de la relance 2 non encore intégrés).

## Relance 3 du 2026-09-27 (LIV-20260927-0537-I-RELANCE3, revue du moment C de la relance 2)

| Constat | Correctif | Vérification |
|---|---|---|
| NOUVEAU-R2-1 | Création en deux temps : contrôles complets (modèles, méthodes existantes et publiées, manifeste avec empreintes provisoires) avant le premier export ; exports, contrôle final du manifeste, `new ZipWriter` et écriture dans le bloc qui trace `extensions.create_failed` | intégration « méthode introuvable ou identifiant trop long » (aucun `exported`, aucun événement) et « écriture impossible à la destination » (`create_failed` inscrit, aucune archive) |
| NOUVEAU-R2-3 | `documents.inspectFile(...).problems` non vide pour un modèle choisi → création refusée sans rien écrire, modèles et problèmes listés | intégration « modèle présentant des problèmes » |
| NOUVEAU-R2-4 | — | e2e `extensions.spec.ts` : modèle à macros, mention « Code exécutable, script ou contenu actif signalé », installation impossible |
| NOUVEAU-R2-2, NOUVEAU-R-5 | Fiche : lignes NOUVEAU-R-10 et NOUVEAU-R-5 rectifiées, compte rendu final à jour | relecture |

**Vérifications de la relance 3** (après `git fetch --all --prune` et fusion de `origin/claude/cool-curie-c6snmd`, tête
`3b9f792`, 2026-09-27T05:39:46Z) : `npm run verify` code 0 (vitest 593 réussis / 4 ignorés ; e2e 43 réussis) ;
`npm run licenses` code 0 ; `npm run overlaps -- --chantier I` code 0, « aucun chevauchement trouvé » (seul constat :
`STATUT_CONTRADICTOIRE` attendu, commits de la relance 3 non encore intégrés). Aucune question ouverte de I.

## Relance 4 du 2026-09-27 (LIV-20260927-0614-I-RELANCE4, revue du moment C de la relance 3)

| Constat | Correctif | Vérification |
|---|---|---|
| NOUVEAU-R3-1 | Identifiant de contribution d'une méthode dérivé et borné (`boundedContributionId` : troncature et 8 caractères de l'empreinte SHA-256 de `clé@version`), stable pour une même méthode ; une collision de l'empreinte courte restait possible (doublon refusé) : numérotation ajoutée en relance 5 (NOUVEAU-R4-4) | unitaire « identifiant dérivé borné » ; intégration « clé de 120 caractères » (création réussie deux fois avec le même identifiant, inspection dans un autre espace sans constat bloquant) |
| NOUVEAU-R3-3 | Limites de l'archive contrôlées avant le premier export (`checkPlannedEntries` : 10 Mo par fichier, 50 Mo au total, 200 fichiers ; taille des packs estimée) ; taille de l'archive compressée (20 Mo) contrôlée après écriture, dans le bloc qui trace `extensions.create_failed` | unitaire « limites » ; intégration « modèle de plus de 10 Mo » (refus sans rien écrire, modèle et limite cités) |
| NOUVEAU-R3-2 | Refus regroupés par NOM de modèle (deux modèles de même nom comptaient une fois ; corrigé en relance 5 : regroupement par identifiant, NOUVEAU-R4-2) | intégration « un modèle à la fois actif et à problème compte une fois » |
| NOUVEAU-R3-4 | Fiche : ligne « Commandes exécutées » ; le test « méthode introuvable » vérifie l'absence de tout événement ; cas du brouillon après une méthode publiée ajouté | intégration « méthode introuvable, ou brouillon après une méthode publiée » |

Limite (levée en relance 5 : taille exacte, NOUVEAU-R4-1) : la taille des packs est estimée avant l'export (définition indentée et enveloppe) ; la limite de 20 Mo de
l'archive compressée n'est connue qu'après écriture (refus tracé, aucune archive laissée).

**Vérifications de la relance 4** (après `git fetch --all --prune` et fusion de `origin/claude/cool-curie-c6snmd`, tête
`65b70a6`, 2026-09-27T06:16:17Z) : `npm run verify` code 0 (vitest 613 réussis / 4 ignorés ; e2e 43 réussis) ;
`npm run licenses` code 0 ; `npm run overlaps -- --chantier I` code 0, « aucun chevauchement trouvé » (seul constat :
`STATUT_CONTRADICTOIRE` attendu, commits de la relance 4 non encore intégrés). Aucune question ouverte de I.

## Relance 5 du 2026-09-27 (LIV-20260927-0726-I-RELANCE5, revue du moment C de la relance 4)

| Constat | Correctif | Vérification |
|---|---|---|
| NOUVEAU-R4-3 (CH-11) | Archive construite dans le dossier temporaire du logiciel puis écrite par `writeFileAtomic` (`TEMP_SUFFIX`, `<destination>.project-os-tmp`) ; copie conservée dans l'espace écrite de même ; échec : message en français « Extension non créée : le fichier n’a pas pu être écrit à l’emplacement choisi (…). Rien n’a été créé. » (détail technique dans l'événement) | intégration « un fichier `.part` de l'utilisateur est conservé » ; test NOUVEAU-R2-1 adapté (dossier `.project-os-tmp`, texte exact du message) |
| NOUVEAU-R4-1 | Taille exacte de chaque pack par `serializePack(buildPack(…))`, limite `METHOD_PACK_MAX_BYTES` importée ; manifeste compté dans les limites ; archive compressée contrôlée (20 Mo) dans le temporaire, avant la destination, dans le bloc qui trace `extensions.create_failed` | intégration « pack de plus de 5 Mo » (refus avant export, rien d'inscrit) ; « archive de plus de 20 Mo » (échec tracé, rien à la destination ni temporaire) |
| NOUVEAU-R4-4 | `uniqueContributionIds` : doublon numéroté (`-2`, `-3`…) dans la limite, dans l'ordre des méthodes | unitaire « collision provoquée » (empreintes injectées, préfixe commun de 63 caractères) |
| NOUVEAU-R4-2 | Refus regroupés par identifiant de modèle | intégration « deux modèles distincts de même nom » |
| NOUVEAU-R4-5 | M2 : identifiant dérivé de la clé et de la version ; M6 : limite de 20 Mo ; M11 : méthodes comptées (cas témoin sans la méthode) ; M12 : identifiant de plus de 80 caractères refusé à la lecture | intégration « M2 », « M6, M11 » ; unitaire « M12 » |
| EC-33 | Dialogue : « Retirer les métadonnées identifiantes de « modèle » (auteur, société…) », paragraphe sans « non anonymisé », avertissement sur le contenu visible ; historique : « métadonnées identifiantes retirées de N modèle(s) » ; plan d'installation : invitation à relire le contenu visible ; commentaires et contrat sans « anonymisé » pour ce retrait | intégration « EC-33 » (résumé, plan) ; e2e (avertissement du dialogue, aucun « Anonymiser ») |
| Fiche | Phrases nuancées (NOUVEAU-R3-1, NOUVEAU-R3-2) ; compte rendu final à jour | relecture |

**Vérifications de la relance 5** (après `git fetch --all --prune` et fusion de `origin/claude/cool-curie-c6snmd`, tête
`d139862`, 2026-09-27T07:31:51Z) : `npm run verify` code 0 (vitest 633 réussis / 4 ignorés ; e2e 44 réussis) ;
`npm run licenses` code 0 ; `npm run overlaps -- --chantier I` code 0, « aucun chevauchement trouvé » (seul constat :
`STATUT_CONTRADICTOIRE` attendu, commits de la relance 5 non encore intégrés). Aucune question ouverte de I.

## Clôture

- LIV-20260927-0838-I-CLOTURE reçu le 2026-09-27 à 08:38:26Z (dépôt de la notification) ; accusé écrit à 2026-09-27T08:38:48Z
  (`date -u`). Chantier I clos pour cette vague : les fichiers du module extensions passent sous la responsabilité de
  la coordination ; NOUVEAU-R5-1 à R5-5 repris par elle. Dernier commit de la branche : cet accusé (fiche seule).
- 2026-09-27 — **Annotation de la coordination** (fiche close, revue du moment C de la relance 5) : « détail technique
  dans l'événement » (tableau de la relance 5, NOUVEAU-R4-3) n'était plus exact sur l'assemblage, l'aide commune
  (`dd5ecac`) rendant une erreur déjà expliquée ; rétabli par la coordination (`8a73345`, NOUVEAU-R5-1). « Un message
  en français qui dit que rien n'a été créé » vaut pour les échecs d'écriture et de contrôle ; un échec de
  `studio.exportPack` garde son propre message. Les mentions « anonymisation proposée », « copie anonymisée » ou
  « modèle non anonymisé » des sections de mission et des premières relances désignent le retrait des métadonnées
  identifiantes, qui ne rend pas un modèle anonyme (EC-33 : contenu visible à relire). Accusé de clôture intégré
  (`cff2f09`).
