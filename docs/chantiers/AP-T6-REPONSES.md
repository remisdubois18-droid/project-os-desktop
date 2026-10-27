# AP-T6-REPONSES — Assistant Projet, tranche T6 : réponses gardées pour leur seul auteur

- **Branche** : `claude/ap-t6-reponses` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-41 (partiel)
- **État** : lancé le 2026-10-27 par ORCH (vague 40, après T1b). Décisions D-47 à D-49, D-51.
- **Estimation** [H] : 12 à 24 $ (3 points). Observé pour T1b : 3,10 $.

## Mission

Exécute **T6** de `docs/conception/AP_PLAN_TRANCHES_2026-10-27.md` (§3.3 ; relecture §6, en particulier A8 de la fiche « une réponse gardée dont l'écriture échoue après un envoi réussi est rendue avec l'avertissement « non gardée », jamais perdue ») et de la fiche `docs/conception/propositions-2026-10-17/assistants-projet-admin.md` (v14.2, T6 l. ≈ 1037-1056, D4, D-AP-1, §11 empreintes de migration). Lis aussi les tranches fusionnées : `docs/chantiers/AP-T1B-MOTEUR.md` (journal et demandes), `ask-service.ts`, `context-pack.ts`, `answer.ts`. T6 vaut pour **Projet et Administration** ; le cas Administration est essayé au niveau de `answers.ts` ici, au niveau du service dans T2.

À faire (rouge d'abord, puis vert) :
1. **Migration `providers.0004_answers`** (table propre au poste, **aucune clé étrangère**, colonne `scope_project_id` nullable ; empreintes de migration figées comme les autres : `tests/unit/migrations-frozen.test.ts`) ; `providers/index.ts` : table propre au poste (`stationTables`), gestionnaires.
2. **`answers.ts` (nouveau)** : écriture de la réponse **après** l'envoi réussi par `ask-service.ts` (si l'écriture échoue : la réponse est rendue à l'appelant avec l'avertissement « non gardée » et la trace d'envoi est conservée) ; lecture **filtrée au compte choisi** (acteur pris dans `access.status().currentAccount`, **jamais dans les paramètres**, m12) ; masquage si le droit de lire le type/projet est perdu (refus inscrit au Journal **une seule fois par minute**) ; compte désactivé, premier administrateur désactivé par un second → invisible et non effaçable.
3. **Contrat** `providers.answers` (liste) et `providers.deleteAnswer` (efface le **contenu** : vidé, la ligne reste comme trace) dans `src/core/contracts/api/providers.ts` ; `access/catalog.ts` : deux méthodes « toujours permises » (motif « réservées au compte choisi, jamais celle d'un autre compte ») ; plafond +2 de `tests/unit/access.test.ts`.
4. Essais : `tests/integration/providers-answers-comptes.test.ts` (deux comptes sur un poste : la réponse d'Alix jamais rendue à Basile ; `deleteAnswer` par Basile → `NOT_FOUND` ; perte d'un type lu → masquée, droit rendu → lisible ; compte désactivé ; sans compte choisi → refus (message exact « Choisissez votre compte pour utiliser l'assistant. ») ; effacement → contenu vidé ; schéma sans clé étrangère ni `project_id` ; recherche brute : aucune fuite par `answers`) et `tests/integration/providers-answers-realignement.test.ts` (trois cas de réalignement avec retour du projet ; poste qui rejoint → table vide ; réouverture) ; le cas Administration (portée nulle) au niveau de `answers.ts`.
5. `connectors-portees.test.ts` et `connectors-station.test.ts` (zone CF) : à adapter **seulement** pour ce que la table propre au poste change dans leurs inventaires.

Preuve : essais rouges d'abord ; `npm run typecheck` des deux projets ; lint des frontières ; `providers*`, `access*`, `capture-declarations`, `connectors*`, `migrations-frozen`, `recovery-fields-inventory`, `sync-*` ciblés verts ; e2e `providers.spec.ts` (deux passes après `node scripts/build.mjs`). Une relecture adversariale de ton diff avant de pousser (cherche : réponse d'un compte rendue à un autre par une jointure ou un cache, acteur lu dans les paramètres, fuite à la recherche brute des tables, masquage non relu à chaque appel).

**Hors mission** : écrans (T4, T5), Administration au niveau du service (T2), `service.ts`.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/providers/answers.ts` (nouveau), `src/backend/modules/providers/migrations.ts`, `src/backend/modules/providers/index.ts`, `src/backend/modules/providers/ask-service.ts` (uniquement l'écriture de la réponse gardée ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/core/contracts/api/providers.ts` (uniquement `answers` et `deleteAnswer` ; passage accordé le 2026-10-27 par ORCH, P-6), `src/core/access/catalog.ts` (uniquement les deux lignes ; passage accordé le 2026-10-27 par ORCH, P-6)
- `tests/unit/access.test.ts` (uniquement le plafond +2), `tests/unit/migrations-frozen.test.ts` (uniquement les empreintes), `tests/integration/connectors-portees.test.ts`, `tests/integration/connectors-station.test.ts` (uniquement ce que la table propre au poste change)
- `tests/integration/providers-answers-comptes.test.ts`, `tests/integration/providers-answers-realignement.test.ts` (nouveaux)
- `docs/chantiers/AP-T6-REPONSES.md` (cette fiche)

## État en tête (2026-10-27)

T6 construite et poussée sur `claude/ap-t6-reponses` (base `0b72e925aea95d52527aecb8e56f6175d6f5c76c`, tête de `claude/scr-integration` au démarrage). **Trois essais d'autres fichiers sont rouges à cause de T6 et attendent la coordination** (voir « Demandes au coordinateur » 1 à 3). Aucun e2e nouveau (pas d'écran en T6). Statut maximal : « intégré (Linux), serveur simulé », jamais « vérifié ».

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après AP-0-PLAN et le retour de T1b.

2026-10-27 — T6 démarrée sur `0b72e925aea95d52527aecb8e56f6175d6f5c76c`. Lus : fiche, plan AP, fiche T1b, fiche de référence (T6, §2.5, règle R-REC), `ask-service.ts`, `answer.ts`, `contexts/*`, `realign.ts` (étape 6 : une table propre au poste sans colonne `project_id` est reportée entière), `recordDenial` du module `access` (refus déjà dédupliqués par minute), `connectors-*`, `migrations-frozen`.

2026-10-27 — Essais écrits d'abord : `providers-answers-comptes.test.ts` (15) et `providers-answers-realignement.test.ts` (4), constatés rouges (module `answers.ts` absent : « Cannot find module », 0 essai exécuté). Puis construit : contrat (`providers.answers`, `providers.deleteAnswer`, type `ProviderAnswer`), catalogue (deux lignes « toujours permises », plafond 66 → 68), migration `providers.0004_answers`, `answers.ts`, `index.ts` (table propre au poste, deux gestionnaires), `ask-service.ts` (écriture de la réponse après l'envoi réussi, « non gardée » si elle échoue). Vert : 15 + 4.

2026-10-27 — Première version de `index.ts` qui passait un `AnswerStore` à `AskService` : refusée par `providers-secret-confinement.test.ts` (« AskService reçoit autre chose que runLedger() et call »). Corrigé : `index.ts` garde `new AskService(x, service(x, secrets, call).runLedger(), call)` ; `AskService` fabrique lui-même son `AnswerStore` (écriture seule). Aucune règle de sécurité affaiblie.

2026-10-27 — Relecture adversariale de mon diff : acteur lu seulement dans `access.status().currentAccount` (schémas stricts : un `accountId` en paramètre est refusé) ; aucune mémoire entre deux appels (décisions de projet et de lectures mémorisées le temps d'un appel seulement) ; aucune jointure ni cache entre comptes (filtre SQL `account_id IS ?`) ; recherche brute : question et réponse seulement dans `provider_answers` ; trace d'échec d'écriture sans le message de la base ; réponse gardée orpheline supprimée si la trace ne peut pas s'écrire. Un écart corrigé : voir la ligne précédente.

2026-10-27 — Vérifications : `npm run typecheck` (deux projets) code 0 ; `npm run lint:boundaries` conforme ; `npm run lint:overlaps` « aucun chevauchement trouvé » ; `npx vitest run providers access capture-declarations connectors migrations-frozen recovery-fields-inventory sync-` : 180 fichiers, 1922 essais réussis, 1 échec attendu, 56 ignorés, **3 échecs hors fichiers attribués** (demandes 1 à 3) ; e2e `providers.spec.ts` après `node scripts/build.mjs` : deux passes, 1 test sur 1 réussi chacune.

## Demandes au coordinateur

1. **`tests/integration/providers-migration-0003.test.ts` (hors fichiers attribués)** : la ligne 90 attend `['providers.0003_runs_scope']` ; la migration `0004_answers` s'applique désormais aussi sur la base d'avant. Une ligne à changer : `expect(applied).toEqual(['providers.0003_runs_scope', 'providers.0004_answers']);`. Rouge tant que non faite.
2. **`tests/integration/providers-project-ask.test.ts` (fichier de T1b, hors fichiers attribués)** : l'essai « réponse lue… » (ligne ≈ 199) cherche la question et la réponse dans toutes les tables et n'en attend aucune. Elles sont désormais **voulues** dans `provider_answers` (D4). Changement à faire : exclure `provider_answers` de `leaksInWorkspace` pour ce test (ou y attendre exactement `provider_answers.question` et `provider_answers.answer`). `providers-answers-comptes.test.ts` fait déjà la recherche brute complète (seules ces deux colonnes contiennent le texte). Rouge tant que non faite.
3. **`src/backend/modules/sync/recovery-fields.ts` (zone SD, hors fichiers attribués)** : R-INV, `recovery-fields-inventory.test.ts` signale « non classée : providers.deleteAnswer ». Ligne proposée : `'providers.deleteAnswer': station(STATION_PROVIDER),` près de `providers.ask` (l. 253), et ajouter `provider_answers` au texte de `STATION_PROVIDER` (l. 69) ; `providers.answers` est une lecture. Rouge tant que non faite.
4. **Registre / STATUS / journal des contrats** (coordination) : migration `providers.0004_answers` (empreinte du SQL `c36111f206a6b330ef289f8f359896a51773185000644477b3abb1eb3d3536ff`, déjà inscrite par moi dans `migrations-frozen.test.ts`, fichier attribué) ; contrat `providers.answers` / `providers.deleteAnswer` / type `ProviderAnswer` ; deux méthodes « toujours permises » (plafond 68). Statut UC-41 : « intégré (Linux), serveur simulé », critère serveur de T6.
5. **Constat de conception** : le format stocké de la colonne `sources` est `{ "sources": [...], "notices": [...] }` (la fiche ne fixe pas le contenu de la colonne ; `notices` sont les mentions fixes de la réponse). Choix réversible de T6.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
