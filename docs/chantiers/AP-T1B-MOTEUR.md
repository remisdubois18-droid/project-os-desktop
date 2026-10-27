# AP-T1B — Assistant Projet, tranche T1b : moteur des demandes (aperçu, envoi, traces) côté serveur

- **Branche** : `claude/ap-t1b-moteur` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-41 (partiel : critère serveur de J1)
- **État** : lancé le 2026-10-27 par ORCH (vague 39, après la fusion de T1a). Décisions D-47 à D-49 (v1 simplifiée).
- **Estimation** [H] : 12 à 24 $ (reste de T1 : 20 à 40 $ moins T1a observée à 0,96 $).

## Mission

Exécute la **seconde moitié de T1** de `docs/conception/AP_PLAN_TRANCHES_2026-10-27.md` (§3.3, relecture §6 : A1, A5, A8, A12) et de la fiche `docs/conception/propositions-2026-10-17/assistants-projet-admin.md` (v14.2, T1 l. ≈ 963-996, §2, §3). Lis-les **en entier aux passages cités**, ainsi que la fiche de T1a (`docs/chantiers/AP-T1A-CONTEXTE.md`, « Demandes au coordinateur ») et le code fusionné : `providers/context-pack.ts` (`buildContextPack`, `PackInput`, `PackType.readEntire`), `providers/answer.ts` (`readAnswer`), `providers/ask-service.ts` (bouchon T0), `providers/contexts/*`, `RunLedger` de `providers/service.ts` (envoi par le registre : connexion, requête avec la clé liée à l'adresse, relecture, épuration, traces), l'accord par assistant de T3 (`core/providers/consent.ts`), `tests/helpers/simulated/assistant-echo.ts` (mode « recopie ») et `assistant-server.ts`.

À faire (rouge d'abord, puis vert) :
1. **`ask-service.ts`** remplace le bouchon pour l'assistant **Projet** : `askPreview` (aperçu exact de ce qui partira : éléments, requête, mention fixe, classes autorisées, coûts = texte saisi ou mention fixe), `ask` (envoi par le registre des envois, lecture de la réponse par `readAnswer`, trace sans contenu), `askRuns` (portée par projet, sans donnée illisible pour un second compte). L'assistant **Administration** reste en bouchon `UNSUPPORTED` (T2). **Aucun `assertWritable`** (une demande ne modifie pas le projet). Compte choisi exigé en équipe : « Choisissez votre compte pour utiliser l'assistant. » ; projet non lu en entier ou copie partielle : « L'assistant Projet demande la lecture du projet entier. » sans aucune requête.
2. **`contexts/project.ts`, `contexts/index.ts`** : le constructeur de contexte lit les éléments par `call` (filtres du compte compris), passe à `buildContextPack` un indicateur **par type** « lu en entier ou non ». **A1** : trouve s'il existe une lecture publique « le compte lit chaque élément vivant d'un type » (`readsAllLiveItems` est privée, `readsWholeProject` publique répond pour le projet) ; si un **port existant** entre modules permet d'ajouter dans `src/backend/modules/access/service.ts` la méthode proposée par T1a (`readsEveryLiveItemOfType(account, projectId, typeKey): boolean`, vrai hors équipe, sinon décision `items.get` de chaque objet vivant de ce type), fais-le (passage accordé par ORCH, P-6 ; **rien d'autre** dans ce fichier) ; sinon **n'ajoute ni contrat, ni `modules/types.ts`, ni catalogue** : passe `readEntire: false` pour tout type que le compte ne lit que par règle (« @moi ») ou par objet, l'aperçu le nomme « non lisible en entier », et écris le besoin en « Demandes au coordinateur ».
3. **Sécurité des envois** : objet modifié entre l'aperçu et l'envoi → `CONFLICT` sans envoi ; accord, connexion ou lecture retirés pendant l'envoi → trace seule ; **A12** : une seule demande en cours par compte et connexion (« Une demande est déjà en cours. ») ; la clé témoin n'apparaît dans aucune table, aucun résultat, aucune trace (hors en-tête reçu par le serveur simulé) ; le texte recopié par un serveur qui répond 400 en recopiant le texte envoyé (`assistant-echo.ts`) est **absent** de `provider_runs`, `events` et de l'`askRuns` d'un second compte ; la clé `proposals` de la réponse est ignorée ; un accord qui ne nomme pas l'assistant Projet → refus **avant réseau** (T3).
4. Essais (liste de la fiche T1, citée par le plan §3.3) : `tests/integration/providers-project-ask.test.ts` et `tests/integration/providers-simulated-ask.test.ts` (boucle sur **tous** les fournisseurs d'assistant du catalogue simulé) ; compte sans `projects.get` ; compte de portée partielle ; compte sous « @moi » (type « non lisible en entier », rien envoyé, recherche brute des titres de types non lisibles dans le corps reçu) ; `notSent` (`count` nul / nombre) ; `askRuns` après retrait puis retour du droit ; équipe sans compte choisi ; projet en copie refusé. **Adapte** les essais existants qui supposent le bouchon (`providers-run-ledger.test.ts`, `providers-ask-contract.test.ts`, `access-precisions-m.test.ts` si besoin) **seulement pour ce que le moteur change**, et dis lesquels.
5. Aucun changement de contrat (`contracts/api/providers.ts` suffit : plan §3 « Réponse à `providers.ask*` suffisent-ils ? » = oui pour T1) ; si tu trouves un manque, écris-le en « Demandes au coordinateur » au lieu d'ajouter un champ.

Preuve : essais écrits d'abord et constatés rouges ; `npm run typecheck` des deux projets ; lint des frontières ; `providers*`, `access*`, `capture-declarations`, `connectors*` verts ; e2e `providers.spec.ts` et `providers-meeting-source.spec.ts` rejoués (deux passes après `node scripts/build.mjs`). Une relecture adversariale de ton diff avant de pousser (cherche : fuite d'un type non lisible, envoi sans accord, double envoi, clé dans une trace, réponse d'un compte rendue à un autre, compte supprimé pendant l'envoi).

**Hors mission** : écrans (T4, T5), réponses gardées (T6), Administration (T2), `service.ts`, contrats, catalogue, `modules/types.ts`, tout vrai fournisseur ou vraie clé. Statut maximal : « intégré (Linux), serveur simulé », jamais « vérifié ».

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/providers/ask-service.ts`, `src/backend/modules/providers/contexts/project.ts`, `src/backend/modules/providers/contexts/index.ts`, `src/backend/modules/providers/contexts/types.ts` (passage accordé le 2026-10-27 par ORCH, P-6)
- `src/backend/modules/access/service.ts` (uniquement la méthode `readsEveryLiveItemOfType`, si un port existant le permet ; passage accordé le 2026-10-27 par ORCH, P-6)
- `tests/integration/providers-project-ask.test.ts`, `tests/integration/providers-simulated-ask.test.ts` (nouveaux)
- `tests/integration/providers-run-ledger.test.ts`, `tests/unit/providers-ask-contract.test.ts` (uniquement ce que le moteur remplaçant le bouchon change)
- `docs/chantiers/AP-T1B-MOTEUR.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après AP-0-PLAN et le retour de T1a.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
