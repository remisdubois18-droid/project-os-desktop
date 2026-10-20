# Construction de la tranche ap-T0p (UC-41) : rapport

Branche `claude/chantier-ap-assistants`. Construite sur `c08a1ac9`. **Rien n'est commité.** Pendant le travail, deux
commits d'autres sessions sont arrivés : `e6403753` (coordination, documentation seulement) et `de282bd5` (fiche v13).
Aucun ne touche les fichiers de T0p. La tête est maintenant `de282bd5`. Les spécifications viennent de
`git show HEAD:…assistants-projet-admin.md` (l. 1236-1320 et la règle « Interdit » du §2.2.1, l. 730-739) lues à
`c08a1ac9`. Décision O-21 appliquée : `service.ts` n'est pas modifié.

## Statut

- **Résultat vérifié** : les 3 fichiers de code et les 3 fichiers d'essai sont faits. Les essais ciblés, le typage et
  les deux contrôles statiques passent. La suite complète n'échoue que sur les échecs d'environnement déjà connus.
- **Proposition [P]** (à confirmer par la coordination) : `providers-secret-confinement` lit la règle un peu plus
  largement que son texte. Dans le module serveur, l'identifiant `secrets` est interdit partout, sauf aux endroits où
  les services sont construits dans `index.ts`. Cela couvre « le seul passage de `ctx.secrets` à la construction des
  services ». Dans le cœur, seuls les noms et les imports sont contrôlés : `transport.ts` y nomme légitimement une liste
  `secrets` de valeurs à masquer.
- **Points ouverts** : aucun propre à T0p. Le contrôle d'origine de `send` et les commentaires de `service.ts` passent
  à T3 (O-21). La ligne du journal des contrats (§11) revient à la coordination.

## Fichiers (tous dans le périmètre permis)

| Fichier | Changement |
|---|---|
| `src/core/contracts/api/providers.ts` | `AskPreview.notSent` devient `({ label; reason: 'limit'; count: number } \| { label; reason: 'unreadable'; count: null })[]`, et une phrase est ajoutée au commentaire. |
| `src/backend/modules/providers/contexts/types.ts` | `AskContext.notSent` reçoit la même union, et le commentaire la renvoie à `AskPreview.notSent`. |
| `src/backend/modules/providers/index.ts` | Commentaire d'en-tête seulement. Il nomme comme responsable la session de domaine AP (UC-40, UC-41) depuis le 2026-10-20, comme le contrat après `28479a52`. Le chemin `providers.transcribe` (UC-31, `localEngine.ts`) reste à M. La phrase « une tranche à la fois » est ajoutée, et le coffre est déclaré « passé aux seuls services construits ci-dessous ». |
| `tests/integration/providers-run-ledger.test.ts` | Ajouts : un coffre d'essai `CountingSecretStore` qui compte les lectures `providers/…` et sert désormais à tous les cas, une aide `thrown`, 1 cas d'épuration et 5 cas de refus du registre. |
| `tests/unit/providers-ask-contract.test.ts` | 2 cas de type (`AskPreview` et `AskContext`) : quatre `// @ts-expect-error` sur les formes interdites, les formes admises compilent, et `AskContext['notSent']` reste assignable à `AskPreview['notSent']`. |
| `tests/unit/providers-secret-confinement.test.ts` | Nouveau, 7 cas. Petit analyseur lexical maison : commentaires retirés, chaînes mises à part, expressions des gabarits gardées, expressions régulières neutralisées. Il n'y a pas d'API d'arbre syntaxique, car TypeScript 7.0.2 n'expose pas d'API JS. |

`grep -rn notSent src tests` : seules les deux déclarations de type et les nouveaux essais citent `notSent`. Il n'y a ni
producteur, ni consommateur, ni écran, donc pas d'e2e.

## Détail des essais

- **Épuration de `kept`** : `recordFailedRun(b, new AssistantError('bad_request', \`Refus du fournisseur : ${KEY}\`))`,
  sans quatrième argument. L'essai vérifie d'abord la condition de départ, `raw.kept === raw.message`. Il vérifie
  ensuite que ni la clé ni son fragment `LEDGER-QXZW` ne figurent dans `rec.kept`, `rec.shown`,
  `provider_runs.error` (égal à `rec.kept`), l'événement d'historique et toute table (`leaksInWorkspace`).
- **Refus du registre** : aucun ne fait de requête au serveur simulé (`chats` = 0). Les messages ont été relus dans
  `service.ts:764-767` et `:1201`.
  - Connexion `transcription-external` activée en base : `connection` et `chatRequest` (connexion forgée) rendent
    `VALIDATION` « « label » n’est pas un assistant. », sans lecture du coffre.
  - `base_url`, puis `model`, mis à NULL : « Réglage incomplet : adresse et modèle sont nécessaires. » par les deux
    voies, sans lecture du coffre. Une fois le réglage rétabli, la connexion repart.
  - `http://serveur.exemple/openai/v1` sans `allowInsecure` : « Adresse du point d’accès refusée. » par les deux voies.
    Les détails contiennent « Liaison non chiffrée (http) vers un autre poste », sans lecture du coffre.
  - `api-key` dont la clé est retirée du coffre : `connection` passe sans aucune lecture. `chatRequest` fait une
    lecture, puis refuse avec « Aucune clé enregistrée dans le coffre du poste pour cette connexion. ».
  - Lectures comptées sur le chemin réussi : `connection` en fait 0, `chatRequest` 1, et la clé est dans `spec`.
- **Confinement** :
  - Sur la tête, aucune infraction. Le parcours lit bien `service.ts`, `index.ts`, `ask-service.ts`,
    `contexts/{project,types}.ts`, `core/providers/{index,secret-binding}.ts`.
  - Les exceptions ne valent que dans leur fichier : une copie de `service.ts`, `secret-binding.ts`,
    `core/providers/index.ts` ou `providers/index.ts` est refusée ailleurs.
  - Témoins négatifs, tous refusés :
    - `ask-service.ts` qui reçoit le coffre, avec le type `SecretStore` (et l'import d'`app/secrets`) ou sans type
      (`this.secrets.get`) ;
    - `index.ts` qui écrit `new AskService(x, secrets, call)`, `new AskService(x, service(…), call)`, ou ajoute
      `secrets` en quatrième argument ;
    - un import de valeur de `SecretStore`, ou `ctx.secrets.get` dans un gestionnaire ;
    - `answer.ts` qui importe `readBoundSecret` par `core/providers`, par `core['readBoundSecret']` ou par
      `export * from …/secret-binding` ;
    - `contexts/project.ts` avec `ctx.secrets.get(…)` ou `secrets['get'](…)`.
  - Témoins positifs, tous admis : les fichiers réels de la tête, et des textes où ces noms ne figurent que dans un
    commentaire ou une chaîne.
  - Cas propres à l'analyseur lexical : gabarit imbriqué, expression régulière avec guillemets, division, URL `http://`.

## Commandes et résultats

| Commande | Résultat |
|---|---|
| `TMPDIR=/dev/shm/ap-t0p npx vitest run tests/integration/providers-run-ledger.test.ts tests/unit/providers-ask-contract.test.ts tests/unit/providers-secret-confinement.test.ts tests/unit/providers-consent.test.ts tests/unit/providers-message-garde.test.ts tests/integration/providers-message-garde.test.ts` | 6 fichiers passent, 60 essais passent |
| `TMPDIR=/dev/shm/ap-t0p npx vitest run tests/unit/providers tests/integration/providers` (tous les `providers*.test.ts`) | 15 fichiers passent, 135 essais passent |
| `npm run typecheck` | code 0 |
| `npm run lint:boundaries` | code 0, « Frontières d’architecture : conformes. » |
| `npm run lint:overlaps` (rejoué à la tête `e6403753`) | code 0, « Verdict : aucun chevauchement trouvé » |
| `mkdir -p /dev/shm/ap-t0p && TMPDIR=/dev/shm/ap-t0p npx vitest run --maxWorkers=3` | code 1 en 629 s : 6 fichiers sur 507 échouent, 498 passent, 3 sont ignorés ; 10 essais échouent, 5387 passent, 5 échecs attendus, 139 ignorés |

Les 10 essais en échec appartiennent tous à la liste des échecs d'environnement connus, et aucun n'a été corrigé :
- `documents-one` : 4 essais ;
- `formats-pieces` : 1 essai d'intégration et 1 unitaire ;
- `formats-matrix` : 1 essai ;
- `extensions-x3` : 1 essai ;
- `extensions-x3-securite` : 2 essais.

Aucun essai `providers` n'échoue.

## Injections : les essais peuvent échouer

Pour chaque injection : copie de sauvegarde dans `scratchpad/inj/`, puis restauration. `git diff --stat` a été relevé
après chaque restauration. Il est vide pour `service.ts`, `contexts/project.ts` et `ask-service.ts`. Pour `index.ts`,
le contrat et `types.ts`, seul reste le changement de T0p.

| Injection | Résultat |
|---|---|
| L3 : `const kept = raw.kept;` dans `recordFailedRun` | Un seul essai échoue sur 12, celui d'épuration : « kept: expected 'Refus du fournisseur : sk-cle-factice…' not to contain 'sk-cle-factice-LEDGER-QXZW-0042' ». Les 11 autres passent, comme l'annonçait la fiche. |
| `notSent` relâché dans le contrat | `npm run typecheck` rend le code 1. `tsc` signale 2 directives `@ts-expect-error` devenues inutiles (TS2578) et `e.count` possiblement nul (TS18047). |
| `notSent` relâché dans `types.ts` | `tsc -p tsconfig.node.json` rend le code 1 : 2 TS2578, et TS2322 sur l'assignation à `AskPreview['notSent']`. |
| A : contrôle de capacité retiré | « connexion de transcription… » échoue (1 sur 12). |
| B : « Réglage incomplet » retiré | « adresse ou modèle vidés… » échoue (1 sur 12). |
| C : refus de `checkEndpoint` retiré | « adresse refusée par checkEndpoint… » échoue (1 sur 12). |
| D : refus « Aucune clé » retiré de `chatRequest` | « api-key sans clé au coffre… » échoue (1 sur 12). |
| E : lecture du coffre ajoutée à `connection` | « api-key sans clé… » et « lectures du coffre comptées… » échouent (2 sur 12). |
| F : `ctx.secrets.get('providers/c1')` ajouté à `contexts/project.ts` | Le confinement échoue : « aucune infraction… » et le témoin `project.ts` (2 sur 7). |
| G : `import { readBoundSecret } from '../../../core/providers'` ajouté à `ask-service.ts` | Le confinement échoue (2 sur 7). |
| H : `secrets` passé en plus à `new AskService` dans `index.ts` | Le confinement échoue (2 sur 7). |

## Limites

- Le confinement est un contrôle de texte, par un analyseur lexical, et non par le compilateur. Une écriture très
  détournée (clé calculée par concaténation, `Reflect.get`, alias d'un objet sans le nom `secrets` dans le cœur)
  pourrait lui échapper. La relecture de code reste nécessaire. Les noms dans les commentaires ne comptent pas.
- Les formes admises dans `index.ts` sont reconnues par motif (`new ProviderService(x, secrets, …)`,
  `service(x, secrets, call).runLedger()`, `service|askService(ctx.requireSession(), ctx.secrets, …)`). Une réécriture
  de forme équivalente fera échouer l'essai et demandera de l'ajuster : c'est voulu, l'échec est sûr.
- Les essais de refus modifient la base directement (`UPDATE provider_configs`) pour simuler un état que l'API
  n'autorise pas, comme le cas existant « adresse changée ».
- UC-41 n'est pas clos : T0p resserre un type et ajoute des essais. Aucun moteur (T1, T2) n'est livré.
