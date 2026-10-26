# CONN-S2c — Jeton d'API porté par un en-tête nommé (descripteur de source REST)

- **Branche** : `claude/conn-s2c-jeton-en-tete` (depuis `claude/scr-integration`, tête `a6017a0f` ou plus récente)
- **UC** : UC-39
- **État** : lancé le 2026-10-26 par ORCH (vague 21)
- **Source** : demande de décision de `docs/chantiers/CONN-S2b-descripteur-redmine.md` (journal de la reprise, options 1 à 3) ; recommandation de la session CONN-S2b et d'ORCH : **option 3**
- **Estimation** [H] : 3 à 6 $.

## Mission

La reprise de CONN-S2b a établi dans le code de Redmine (`application_controller.rb`, `api_key_from_request`) que la clé d'API se présente par l'en-tête `X-Redmine-API-Key` (ou `?key=`, ou Basic avec la clé comme **identifiant**) et que `Authorization: Bearer` n'est lu que comme jeton OAuth. Or le descripteur actuel ne sait envoyer le secret du coffre que par `Authorization: Bearer <secret>` ou `Basic <identifiant>:<secret>` (`src/backend/modules/connectors/remote.ts:50-58`) ; un en-tête fixe n'est jamais un secret (`forbiddenHeader`, `descriptor.ts:65-69`). **Décision d'ORCH (option 3, sans le propriétaire : changement technique de contrat de la zone CF, recommandé par la session)** : ajoute au descripteur un champ facultatif **`tokenHeader`** (nom d'en-tête, par exemple `X-Redmine-API-Key`, `PRIVATE-TOKEN` pour GitLab) qui, avec `auth: ['bearer']`, fait envoyer le **jeton du coffre** dans cet en-tête **à la place** de `Authorization: Bearer`. Rien d'autre ne change : le secret reste dans le coffre du poste (jamais dans le descripteur, la connexion, le journal ni un message d'erreur), le formulaire garde son champ « Jeton » (libellé éventuellement « Clé d'API » si le descripteur le dit par `tokenHint`). **Garde-fous obligatoires, chacun avec un essai** : (1) validation du nom : `^[A-Za-z0-9-]{1,64}$`, jamais `Authorization`, `Cookie`, `Host`, `Proxy-*`, ni un en-tête de contrôle de la requête (`Content-Length`, `Transfer-Encoding`, `Connection`, `Upgrade`, `Content-Type`, `Accept`, `User-Agent`) et jamais un doublon d'un en-tête fixe du même descripteur ; `tokenHeader` n'est permis qu'avec `auth` contenant `bearer` ; (2) la valeur est le jeton lu du coffre, nettoyée de tout retour à la ligne (une valeur contenant `\r` ou `\n` est refusée avant l'envoi) ; (3) le jeton ne part qu'à l'**origine de l'adresse configurée** (contrôle `allowedUrl` existant) et **n'est jamais renvoyé** après une redirection (`remote.ts:218`, `rest.ts:43` : redirections jamais suivies) — prouve-le par un essai ; (4) aucun message d'erreur, journal, audit ni empreinte de comparaison ne contient le jeton (essai de rédaction : provoque une erreur 401 et une erreur réseau avec un faux jeton reconnaissable et cherche-le dans toutes les sorties) ; (5) un descripteur qui contient la valeur d'un secret est refusé comme avant (`.strict()`), `tokenHeader` ne porte qu'un NOM. **Chemin le plus court** : lis d'abord comment le descripteur devient une connexion (`source-choice.ts:63`, `descriptor-source.ts`) et où la configuration distante (`RemoteConfig`) est validée ; si `tokenHeader` doit être recopié dans la connexion, ajoute-le comme **champ facultatif** de `RemoteConfig` (ajout seulement, ligne au journal de `docs/CONTRACTS.md`) ; si cela exige de toucher à un contrat partagé autre que ce champ ou à une migration, **arrête-toi et remonte**. Ne livre **aucun** descripteur d'outil (c'est CONN-S2b, ensuite) : prouve le mécanisme par un descripteur d'essai et le profil simulé existant.

**Passage dans la zone CF accordé par ORCH** (moment B, dérogation écrite dans `docs/conception/propositions-2026-10-17/connecteurs-familles.md` ; CF en arrêt général, aucun commit non intégré sur ces fichiers ; session CF non réveillée).

**Hors mission** : OAuth, écriture, `oauth2`, jeton dans l'adresse (`?key=`, refusé), clé d'API comme identifiant Basic (option 2 : refusée), authentification par login et mot de passe Redmine (option 1 : non retenue), tout descripteur d'outil, `sources/rest.ts` hors de ce qui est strictement nécessaire (dis lequel), `usable.ts`, `recovery-fields.ts`, `src/core/access/catalog.ts`.

**Preuve exigée** : essais unitaires du schéma (accepté / refusé : noms interdits, doublon, sans `bearer`, valeur secrète) ; essai d'intégration contre le serveur simulé : le jeton arrive dans l'en-tête nommé et **pas** dans `Authorization` ; pas de fuite après redirection ni dans les erreurs ; `tests/integration/connectors*.test.ts`, `tests/unit/connectors-*.test.ts`, `tests/unit-web/connectors-*.test.ts` verts ; `typecheck`, `lint:boundaries`. Pas de suite complète.

## Fichiers attribués (seuls modifiables)

- `src/core/connectors/descriptor.ts` (uniquement le champ facultatif `tokenHeader` et sa validation ; passage accordé le 2026-10-26 par ORCH, P-6 ; CF en arrêt général)
- `src/backend/modules/connectors/remote.ts` (uniquement la construction des en-têtes d'authentification ; passage accordé le 2026-10-26 par ORCH, P-6 ; CF en arrêt général)
- `src/backend/modules/connectors/sources/rest.ts`, `src/backend/modules/connectors/sources/descriptor-source.ts` (uniquement si l'en-tête y est construit ou transmis ; à dire dans la fiche ; passage accordé le 2026-10-26 par ORCH, P-6 ; CF en arrêt général)
- `src/core/contracts/api/connectors.ts` (uniquement l'ajout facultatif de `tokenHeader` à la configuration distante, si nécessaire ; ajout seulement ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/renderer/features/connectors/sources/source-choice.ts`, `src/renderer/features/connectors/sources/RestSourceForm.tsx` (uniquement la transmission du champ et le libellé du secret ; passage accordé le 2026-10-26 par ORCH, P-6 ; CF en arrêt général)
- `tests/unit/connectors-descriptor.test.ts` ou le fichier d'essai du schéma qui existe déjà (uniquement les cas de `tokenHeader`) ; `tests/integration/connectors-jeton-en-tete.test.ts` (uniquement ce fichier nouveau)
- `docs/CONTRACTS.md` (uniquement la ligne du journal ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/chantiers/CONN-S2c-jeton-en-tete.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B). CONN-S2b (descripteur Redmine) attend cette tranche, qui sera relancée ensuite depuis `claude/conn-s2b-redmine-reprise` (étape 0 déjà faite et consignée). Parallèle à CONN-S1a (zone imports).
2026-10-26 — CONN-S2c, étape 1 : essais écrits d'abord, constatés ROUGES sans le code (24 en échec : 18 schéma, 6 intégration), puis VERTS.
2026-10-26 — Étape 2 : `tokenHeader` facultatif au schéma (`descriptor.ts` : nom `^[A-Za-z0-9-]{1,64}$`, interdits Authorization/Cookie/Host/Proxy-*/en-têtes de contrôle, doublon d'un en-tête fixe, `bearer` requis) ; `remote.ts` : `ExchangeOptions.tokenHeader`, `headers()` envoie le jeton dans cet en-tête à la place de `Authorization`, refus d'une valeur à plusieurs lignes ; `rest.ts` : transmet `d.tokenHeader` aux deux échanges (lecture, test). Aucun changement de `RemoteConfig` ni de contrat partagé, aucune migration (le descripteur est lu à chaque usage), donc pas de ligne `CONTRACTS.md` ; écran et `source-choice.ts` non touchés. Le fichier `descriptor-source.ts` de la fiche n'existe pas dans `src/` (seul `tests/unit/connectors-descriptor-source.test.ts`).
2026-10-26 — Étape 3 : 19 fichiers d'essais ciblés (355 essais) verts, `typecheck` et `lint:boundaries` conformes. Poussé.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes pour prouver la stabilité).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module (incident de P4C avec `tests/unit/migrations-frozen.test.ts`).
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle sauf si la mission le dit.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
