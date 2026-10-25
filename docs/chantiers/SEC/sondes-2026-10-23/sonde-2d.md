# Sonde SEC-2d : extensions à code sous Windows et macOS (REV-IA-5 a)

Tête sondée : `72469e9` (branche `claude/chantier-sec-fuites-modules`). Aucun fichier modifié hors de l'essai sonde ; rien commité.
Essai sonde : `/home/user/project-os-desktop/tests/integration/sec2d-sonde-extensions-code.test.ts`
(exclu localement par `.git/info/exclude` : motif `tests/integration/sec2*-sonde-*.test.ts`). Typecheck (`tsc -p tsconfig.node.json`) : aucune erreur sur ce fichier.

## 1. Réponse courte

- **Résultat vérifié** : « désactivées » n'est **qu'en partie** un fait du code. Le code n'est **jamais exécuté** sous win32/darwin
  (seul verrou : `runInternal` de `src/backend/modules/extensions/service.ts` l. 1656-1663, qui lit `host.status()`), ce qui couvre
  l'exécution manuelle, l'exécution planifiée et l'action d'un panneau. Mais **installation, réactivation, accord de permission,
  liste des panneaux et écran** ne tiennent aucun compte de la plateforme : sous Windows et macOS, une extension à code s'installe,
  se réactive, reçoit des permissions, apparaît comme panneau, et l'écran propose « Exécuter » et « Accorder ».
- **Détection de la plateforme** : le backend ne lit jamais `process.platform` pour décider. Il ne connaît la plateforme que par le
  port `ExtensionHost.status()` (`src/backend/modules/extensions/host-port.ts`). L'hôte réel (`src/main/extension-host/host.ts`
  l. 78-89) appelle `platformStatus({ platform: process.platform, … })` de `src/main/extension-host/probe.ts`, où
  `PLATFORM_ACTIVATION` porte `linux: active`, `win32: inactive`, `darwin: inactive` ; une plateforme inconnue est aussi inactive.
  L'option `platform` de `BackendApp` n'est rendue que par `app.info`, jamais utilisée par les extensions.
- **Simulation dans un essai** : oui, sans toucher `process.platform` : un double d'hôte (`FakeHost`) dont `isolation` vaut
  `platformStatus({ platform: 'win32' | 'darwin', … })` (fonction de production, même texte que le produit). Limite : l'hôte
  Electron réel lui-même n'est pas lancé (il exige Electron) ; `windows-extension-qualification.test.ts` ne vérifie que
  `PLATFORM_ACTIVATION.win32.active === false` et le protocole de qualification, pas les points d'entrée.

## 2. Verdict par point d'entrée (win32 et darwin, mêmes verdicts)

| # | Point d'entrée | Chemin | Verdict à la tête |
|---|---|---|---|
| 0 | Statut de l'isolation `extensions.isolation` | `extensions/index.ts` l. 95, `service.ts` l. 1465 | **VERT** : indisponible, motif nommant la plateforme |
| 1 | Installation (`inspect` puis `install`) | `service.ts` `analyze` l. 397-567, `install` l. 692 | **ROUGE** : `installable: true`, aucun constat ; installation réussie (extension listée) |
| 2 | Activation (`enable` après `disable`) | `service.ts` `enable` l. 1173 | **ROUGE** : réactivée (`state: active`) sans refus |
| 3 | Station : accord sur ce poste (`grant` → `checkGrant`, `station.ts`) | `service.ts` l. 1319-1327 ; `station.ts` ne regarde que le nœud | **ROUGE** : accord enregistré |
| 4 | Exécution manuelle `extensions.run` | `service.ts` l. 1656-1663 | **VERT** : `UNSUPPORTED`, « Exécution impossible : Windows : … », rien confié à l'hôte |
| 5 | Exécution planifiée (`scheduler.ts` → `scheduleTick`) | `service.ts` l. 1529-1600 | **VERT** (refus clair tracé, rien confié à l'hôte). Remarque : chaque échéance crée une exécution « refusée » dans l'historique |
| 6 | Import d'un paquet contenant du code (méthode + code) | `analyze` / `install` | **ROUGE** : aucun constat ; installation avec accord `data.read` réussie |
| 7 | Réception par synchronisation (poste Linux → point → poste qui rejoint, sous win32/darwin) | tables `extensions`, `extension_versions` répliquées | Partiel : l'extension à code arrive (`kind: code`) ; `run` refusé clairement (**VERT**) ; `grant` accepté (**ROUGE**) |
| 8 | Panneaux `extensions.panels` / `panelAction` | `service.ts` l. 1811-1898 | `panels` **ROUGE** (panneau proposé, `lastIssue: null`, aucun refus annoncé) ; `panelAction` **VERT** (exécution `isolation_unavailable`, message clair, rien confié à l'hôte) |
| 9 | Écran `CodePanel` | `src/renderer/features/extensions/CodePanel.tsx` l. 304-307, 386-409 | Bandeau clair **VERT** ; bouton « Exécuter » actif **ROUGE** ; « Accorder « data.read »… » proposé **ROUGE** |
| 10 | Texte du refus (proposition, critère plus exigeant) | `probe.ts` l. 31-39 | **ROUGE** : win32 cite « (lot X4) » (jargon interne) ; darwin ne dit pas que les extensions de contenu restent utilisables |
| T | Témoin Linux (installation, activation, accord, exécution, planification, panneau, paquet mixte, écran) | — | **VERT** : inchangé |
| T | Témoin déclaratif sous win32/darwin (dans le cas 1) | — | **VERT** : extension de contenu installée normalement |

Critère « refus clair » de la sonde : le message nomme la plateforme (« Windows » / « macOS »), dit « extension(s) à code » et
contient « désactiv », « pas activée », « refus » ou « impossible ».

## 3. Sortie

Commande : `TMPDIR=/dev/shm npx vitest run tests/integration/sec2d-sonde-extensions-code.test.ts`
→ `Tests  16 failed | 7 passed (23)`. Même résultat sans `TMPDIR` (la sonde ne lance aucune vraie extension à code : double d'hôte).

```
✓ win32  0. statut de l’isolation                         ✓ darwin 0.
× win32  1. installation                                  × darwin 1.
× win32  2. activation                                    × darwin 2.
× win32  3. station : accord sur ce poste                 × darwin 3.
✓ win32  4. exécution manuelle                            ✓ darwin 4.
✓ win32  5. exécution planifiée                           ✓ darwin 5.
× win32  6. paquet contenant du code                      × darwin 6.
× win32  7. réception par synchronisation (grant)         × darwin 7.
× win32  8. panneaux (liste ; panelAction vert)           × darwin 8.
× win32  9. écran CodePanel (Exécuter, Accorder)          × darwin 9.
× win32 10. texte (lot X4)                                × darwin 10. (contenu non mentionné)
✓ Linux reste inchangé (témoin)
```
Échecs caractéristiques : « extensions.inspect : installable: expected true to be false » ; « expected 'active' to be 'disabled' » ;
« Received: "<button type="button" class="btn btn-primary">Exécuter</button>" » ; texte d'écran contenant « Accorder « data.read »… ».

## 4. Correctif proposé (non fait)

Zone : `src/backend/modules/extensions/**`, `src/core/extensions/**`, `src/renderer/features/extensions/**`.

1. **Une seule source de la règle** (proposition) : dans `src/core/extensions/` une constante `CODE_EXTENSIONS_DISABLED_PLATFORMS = ['win32', 'darwin']`
   et une fonction `codeDisabledHere(status: IsolationStatus): string | null` (texte du refus, ou `null`). À distinguer de
   l'indisponibilité passagère (`--no-sandbox`, root, hôte arrêté), qui doit continuer à ne bloquer que l'exécution.
   `PLATFORM_ACTIVATION` (`src/main/extension-host/probe.ts`, hors zone SEC) devrait lire la même constante : demande à transmettre au responsable de `src/main`.
   Sans hôte branché (`NO_HOST_STATUS`, plateforme « inconnue ») : comportement actuel conservé, sinon les essais existants cassent.
2. **Backend (`service.ts`)** :
   - `analyze` : si `manifest.execution` et plateforme désactivée → constat **bloquant** `code_platform_disabled` (selon la réponse à l'ambiguïté a) ;
   - `checkGrant` : refus en premier contrôle (couvre `grant`, `install` avec accords, poste reçu par synchronisation) ;
   - `enable` : refus pour une version courante à code (ou réactivation du seul contenu, selon l'ambiguïté a) ;
   - `scheduleTick` : report sans lancer `extensions.run` (évite une exécution « refusée » tracée à chaque échéance), au plus une trace ;
   - `panelView` : `lastIssue` rempli d'emblée avec le refus (ou panneau non proposé) ;
   - `runInternal` : garder le refus actuel, avec le nouveau texte.
3. **Écran** : `CodePanel` — si plateforme désactivée, bandeau de refus, « Exécuter » désactivé, boutons « Accorder » retirés ;
   `InstallDialog` affiche déjà les constats bloquants (rien à ajouter) ; `ExtensionPanels` affiche `lastIssue`.
4. **Texte proposé, en français simple** :
   - général : « Les extensions qui exécutent du code sont désactivées sous Windows. Celle-ci ne peut pas être installée, activée ni lancée sur ce poste. Les extensions de contenu (méthodes, modèles) restent utilisables. » (même texte avec « macOS ») ;
   - installation : « Installation refusée : cette extension exécute du code, et les extensions à code sont désactivées sous Windows. Les extensions de contenu restent utilisables. » ;
   - accord : « Permission refusée : les extensions à code sont désactivées sous Windows, aucune permission ne peut leur être accordée sur ce poste. ».
5. La sonde devient l'essai de non-régression (retirer le critère 10 si le propriétaire garde le texte actuel).

## 5. Ambiguïtés visibles pour le propriétaire

a. **Paquet mixte (contenu + code)** sous Windows/macOS : refuser tout le paquet, ou installer le contenu (méthodes, modèles, packs) en laissant le code inactif ? La sonde n'impose qu'un constat clair et le refus des accords.
b. **Extension à code déjà présente** (reçue par synchronisation d'un poste Linux, ou espace ouvert sous Windows) : l'afficher « désactivée sur ce poste » (sans changer son état commun à l'équipe), la masquer, ou seulement bloquer ? Désactiver ou désinstaller doit-il rester permis ?
c. **Planification** reçue ou ancienne : une trace à chaque échéance (comportement actuel), une seule, ou aucune ?
d. **Portée de la décision** : « désactivées » est-il définitif (REV-IA-5 a) ou jusqu'à la qualification Windows (le texte actuel parle de « recette Windows (lot X4) », et un flux manuel `qualification-extensions-windows.yml` existe) ? Le texte dépend de la réponse.
e. **Autres plateformes** (FreeBSD…) : déjà inactives par défaut dans `platformStatus` ; même refus clair à tous les points d'entrée, ou seulement Windows et macOS ?

## 6. Limites de la sonde

- Plateforme simulée par le double d'hôte et `platformStatus` ; l'hôte Electron réel n'est pas lancé, aucun poste Windows ou macOS réel.
- Écran : rendu HTML statique de `CodePanel` avec `useQuery` simulé (données venues du backend de l'essai) ; `ExtensionPanels` et `InstallDialog` non rendus.
- Point « import d'un pack » : les packs d'éléments (`packs.read`/`packs.import`) ont un schéma JSON fermé (`src/core/packs/format.ts`, `strictObject`) qui ne peut pas porter de code (lecture du code, non éprouvé par la sonde) ; le seul paquet porteur de code est le `.posext` avec `execution`.
- Réception : poste B en mode équipe qui rejoint par `sync.join` (copie de l'état initial du point) ; la réception par opérations incrémentales n'est pas éprouvée.
