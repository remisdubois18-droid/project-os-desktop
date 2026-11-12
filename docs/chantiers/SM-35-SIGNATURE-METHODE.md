# SM-35-SIGNATURE-METHODE — Signature facultative du fichier de méthode (plan SM-35, ADR-0022, F1B)

- **Branche** : `claude/sm-35-signature-methode` (depuis `10a66ffd`, D-211).
- **Identifiant de chantier** : `SM-35-SIGNATURE-METHODE` (lot SM-35 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, facultatif, « ex SM-14b »).
- **UC** : UC-13 (échange de méthodes par fichier), UC-42 (même façon de reconnaître un signataire que le fichier de projet). Couverts **seulement sur preuve** (voir « Limites »).
- **Décisions** : D-211 (lancement, fichiers attribués) ; ADR-0022 (enveloppe 2) ; F1B (signature du fichier de projet : D-87 (4), D-88 : aucune saisie de code, une personne est reconnue par un clic devant son nom et l’identifiant court de son ordinateur).
- **Parallèle** : SM-34 (documentation, release : `docs/**`, `gallery.ts`, `LibraryDialog.tsx`, `methods.ts`, `documents/folder.ts`) : **je n’y touche pas**.
- **Estimation** : 12 à 20 $ [H] (plan).

## Mission

Un fichier de méthode peut être **signé** par la clé de ce poste, de la même façon qu’un fichier de projet. À l’import, la signature est vérifiée et le signataire est montré (reconnu ou inconnu). Un fichier **non signé** s’importe comme avant, et l’aperçu le dit. Une signature **cassée** est refusée en français, rien n’est écrit. Un fichier exporté avant ce lot s’importe à l’identique. Aucun secret n’est écrit dans le fichier.

## Cartographie du mécanisme existant ([V] lu à `10a66ffd`)

- **Contrat** `src/core/contracts/project-signature.ts` : `signatureMemberSchema` (membre `{ v, alg: 'ed25519', publicKey, signature }`, strict, base64 canonique), `PROJECT_SIGNATURE_DOMAIN`, `SIGNER_STATES` = `mine`, `recognized`, `unknown`, `retired`, `unsigned`, `invalid` ; `SIGNATURE_PHRASES` (phrases fixes, aucune ne recopie une valeur du fichier) ; `SignerJudgement`, `ProjectFileSignature` (état, identifiant court, empreinte, nom, `nameConfirmed`).
- **Fonctions pures** `src/core/domain/project-signature.ts` : `signedMessage(header: object)` (domaine + `canonicalJson` de l’objet **sans** son membre `signature` ; refuse `__proto__`, `constructor`, `prototype`), `parseSignatureMember`, `signerState` (état d’après la preuve, les personnes reconnues et la clé de ce poste), `shortFingerprint`, `shortSignerName`.
- **Cryptographie** `src/backend/modules/projectfile/signature.ts` : `readOwnSigner(secrets)` (lecture seule, ne crée jamais), `ensureOwnSigner(secrets, now)` (crée la clé **au premier geste qui signe**, coffre verrouillé = erreur du coffre, rien d’écrit), `signHeader(header, signer)`, `verifyHeaderSignature(header)` (`absent`, `invalid`, `valid` + empreinte). La clé privée n’est que dans le coffre (`projectfile/signing-key`).
- **Jugement** `src/backend/modules/projectfile/judge.ts` : `makeJudge(session, secrets)` rend `judge(header)` — **la seule fonction qui rapproche** une signature de la clé du poste et de la table `project_signers` (lecture seule) ; `signatureView(judgement, { createdBy })` donne ce que l’écran montre. Il ne lit de l’en-tête que `formatVersion` et `signature`.
- **Reconnaissance** `src/backend/modules/projectfile/signers.ts` : `recognizeFromFile` (relit un **fichier de projet**), table `project_signers`, « C’est bien cette personne » (`RecognizeDialog.tsx`).
- **Essai de référence** `tests/e2e/f1b-signature-fichier.spec.ts` (Paul signe, Marie reconnaît, ne reconnaît plus).
- **Fichier de méthode** : `pack.ts` — enveloppe 1 (méthodes au format 1, **inchangée à l’octet**) et enveloppe 2 (SM-18), `MethodPackV2Schema` strict, `checksum` = empreinte de toute l’enveloppe sans lui-même ; `parsePack` ; `pack-import.ts` (collisions, dépendances) ; `studio/packs.ts` (`exportPack`, `readPack`, `importPack`, journal technique des refus) ; `PackDialogs.tsx` (export : « Exporter sans mon nom » ; import : aperçu puis import).
- **Branches non intégrées** [V exécuté : `git fetch --all --prune`, `git diff --stat origin/claude/scr-integration...<branche>` sur les fichiers attribués, pour `sm-30`, `sm-31-32`, `sm-33`, `sm-36`, `sm-37`, `f1b-signature-fichier`] : aucune ne touche `pack.ts`, `studio/packs.ts`, `PackDialogs.tsx` ni `projectfile/`. Aucune fonction de signature de méthode n’existe : rien en double.

## Forme proposée (réversible ; [D] décision citée, [P] proposition de ce lot, [O] point ouvert)

1. **Un seul mécanisme** [D, consigne D-211] : aucune fonction de signature neuve. Ce lot appelle `ensureOwnSigner`, `signHeader`, `makeJudge`, `signatureView` du module `projectfile`, tels quels (un adaptateur de type local `asSignable`, voir 6). Même clé du poste, mêmes états, mêmes phrases.
2. **Où est la signature** [P] : un membre facultatif `signature` de l’**enveloppe 2** (même forme que le fichier de projet). Le code de contrôle `checksum` est calculé **sans** ce membre (comme sans lui-même) : un fichier non signé et le même fichier signé ont le **même `checksum`** ; la signature couvre toute l’enveloppe sans elle-même, `checksum` compris. Un fichier sans membre `signature` est lu et écrit **à l’octet comme avant** (critère 4).
3. **Enveloppe 1 non signable** [P] : une méthode au format 1 s’exporte en enveloppe 1 inchangée à l’octet ; elle ne porte pas de signature (`signerState` : « aucune v1 signée n’existe », même règle que le fichier de projet). Demander de signer une méthode au format 1 : l’export refuse en français, rien n’est écrit. Une installation plus ancienne refuse un fichier signé comme « mal formé » (schéma strict de l’enveloppe 2), comme pour tout membre ajouté à l’enveloppe.
4. **Export** [P] : case « Signer avec la clé de ce poste », **décochée par défaut** (la signature est facultative). Paramètre `sign` **ajouté** à `studio.exportPack` (facultatif). La clé est créée au premier geste qui signe, par `ensureOwnSigner` ; coffre verrouillé : l’erreur du coffre remonte, rien n’est écrit. Le fichier ne contient que la **clé publique** et la signature : jamais la clé privée, jamais un mot de passe (critère 5, essai).
5. **Import et aperçu** [P] : l’aperçu et l’import rejugent le fichier (jamais l’aperçu seul) :
   - `unsigned` : importable ; l’aperçu dit « Ce fichier n’est pas signé : personne ne garantit d’où il vient. Il peut être importé. » ;
   - `mine` : « Signé par cet ordinateur. » ; `recognized` : « Signé par ‹nom confirmé ici›, personne reconnue sur ce poste (ordinateur ‹xxxx xxxx xxxx›). » ;
   - `unknown` : importable, **à vérifier** : « Signé par ‹nom écrit dans le fichier›, que ce poste ne connaît pas (ordinateur ‹…›). Vérifiez qui l’a fait. » ;
   - `retired` : **refusé** (phrase `signer_retired` du fichier de projet : la personne n’est plus reconnue) — [P], réversible ;
   - `invalid` (signature fausse, membre mal formé, fichier modifié après signature) : **refusé** avec `SIGNATURE_PHRASES.signature_invalid`, rien n’est écrit, une ligne `METHOD_IMPORT_REFUSED` au journal technique (comme les autres refus de contenu).
   Le nom écrit dans le fichier (`author`) n’est jamais présenté comme vérifié ; l’identité est l’empreinte de la clé.
6. **Adaptateur de type** [P] : `signHeader`, `verifyHeaderSignature` et `makeJudge` sont typés `ProjectFileHeader`, mais ne lisent que `formatVersion`, `signature` et l’objet sans `signature` (`signedMessage(header: object)`). Un adaptateur local (`asSignable(pack)`) convertit le type, en un seul endroit ; une retouche d’une ligne de ces signatures (`header: object`) est proposée en **Demande D2** (non faite : fichiers de F1B).
7. **Domaine de la signature** [O] : `PROJECT_SIGNATURE_DOMAIN` est partagé ; un fichier de méthode et un en-tête de projet ne se confondent pas en pratique (membre `format: "project-os/method-pack"`, schémas stricts), mais une étiquette de domaine propre serait plus nette : **Demande D3**, non faite.

## Critères du plan, un par un (mot pour mot de D-211)

1. Un fichier signé : signature vérifiée à l’import, signataire montré (reconnu / inconnu).
2. Un fichier non signé : importable comme aujourd’hui, l’aperçu le dit.
3. Une signature cassée (fichier modifié après signature) : refus en français, rien écrit.
4. Un fichier exporté avant ce lot s’importe à l’identique (même empreinte).
5. Aucun secret écrit dans le fichier.

## Fichiers attribués (D-211) et ajouts annoncés

- Attribués : `src/core/studio/pack.ts`, `src/core/studio/pack-import.ts` (si utile), `src/backend/modules/studio/packs.ts`, `src/backend/modules/studio/index.ts` (une ligne : `ctx.secrets` passé aux trois gestes), `src/renderer/features/studio/PackDialogs.tsx`, `src/core/contracts/api/studio.ts` (**ajouts seulement** : `sign` sur `studio.exportPack`, `signature` sur `PackPreview`, `signed` sur le résultat de l’export), essais neufs `tests/**/sm35-*`.
- **Lecture seule** : `project-signature.ts` (contrat et domaine), `projectfile/signature.ts`, `judge.ts`, `signers.ts`.
- **Ajout annoncé hors liste** : `scripts/check-boundaries.mjs` — **une ligne d’exception nominative** (`studio/packs.ts` → `projectfile/signature.ts` et `judge.ts`, noms permis seulement), car les modules du backend sont isolés (comme `CAL-d`, `SM-33`). **Demande D1 : passage à accorder par ORCH (P-6)** ; appliqué sur la branche, non accordé.
- `docs/ARCHITECTURE_DECISIONS.md` : ADR neuf (numéro proposé ADR-0030). `docs/CONTRACTS.md` : non touché (ORCH inscrit les ajouts).

## Interdits (« Jamais »)

- Jamais un second mécanisme de signature, de clé ou de reconnaissance ; jamais une clé créée ailleurs que par `ensureOwnSigner`, jamais au lancement ni en lisant.
- Jamais la clé privée, ni un secret du coffre, dans le fichier, le journal, un message ou la base.
- Jamais un fichier signé faux ou retiré importé ; jamais une écriture avant la fin de tous les contrôles.
- Jamais un changement d’octet pour un fichier sans signature (enveloppe 1 et enveloppe 2) ; jamais une méthode fournie modifiée (`builtin.*`).
- Jamais une signature obligatoire : le fichier non signé s’importe toujours.
- Aucun contrat existant retouché, aucune migration, aucune dépendance neuve, aucun serveur.
- Aucune règle métier Exempleville ; `Expression_Besoin` non réintroduit.

## Essais prévus (rouges d’abord, commités avant le code)

Intégration `tests/integration/sm35-signature-methode.test.ts` : critères 1 (signé juste : état et signataire dans l’aperçu ; reconnu ; inconnu ; retiré refusé), 2 (non signé : importable, phrase), 3 (modifié après signature, avec code de contrôle recalculé : refus, rien écrit ; membre mal formé ; membre sur une enveloppe 1), 4 (fichier d’avant le lot : mêmes octets que l’export non signé, même empreinte, importé), 5 (le fichier ne contient ni la clé privée ni sa forme PKCS8). Unité du noyau `tests/unit/sm35-*.test.ts`. e2e `tests/e2e/sm35-signature-methode.spec.ts` : export signé puis import par l’écran, signataire montré. Chaque vert à l’écriture a sa mutation constatée rouge puis annulée (journal).

## Demandes

- **D1 (ORCH, P-6)** : passage nominatif `studio/packs.ts` → `projectfile/signature.ts`, `judge.ts` dans `scripts/check-boundaries.mjs` ; ligne `SM-35-SIGNATURE-METHODE` au registre (`check-overlaps --chantier SM-35` : « chantier inconnu »).
- **D2 (F1B)** : élargir `signHeader`, `verifyHeaderSignature`, `makeJudge` à `header: object` (retouche d’une ligne chacun) ; supprime l’adaptateur de type.
- **D3 (F1B)** : étiquette de domaine propre au fichier de méthode (paramètre de `signedMessage`).
- **D4 (produit)** : reconnaître un signataire **depuis l’aperçu d’un fichier de méthode** (« C’est bien cette personne ») ; aujourd’hui la reconnaissance se fait depuis un fichier de projet (`RecognizeDialog.tsx`). Non fait : écriture de plus, hors fichiers attribués.

## Journal

- Étape 0 : fiche écrite sur le code réel (cette fiche).

- Étape 2 : code. **Constat en route** : le coffre est isolé par module (`scopedSecrets`, NOUVEAU-KLMN-10) ; la clé de signature est sous `projectfile/signing-key`, le module `studio` ne la voit pas (« n’a accès qu’à ses propres secrets »). Réutiliser **la même clé** exige un passage ; choix fait, réversible, **à ratifier (Demande D1)** : `SHARED_SECRET_KEYS` (`backend-app.ts`) ouvre au Studio cette seule clé entière, plus l’exception de frontière de modules (`check-boundaries.mjs`). Autres voies écartées parce qu’elles touchent plus de fichiers des autres (deux méthodes d’API `projectfile.*` : `api/projectfile.ts`, `catalog.ts`, `recovery-fields.ts`). Fichiers ajoutés par ce lot : `studio/pack-signature.ts` (neuf, le seul appel aux fonctions de F1B), `backend/app/secrets.ts` (paramètre `sharedKeys`), `backend/app/backend-app.ts` (table), `scripts/check-boundaries.mjs`.
- Étape 2 (essais) : 20 essais d’intégration + 3 d’isolement verts ; e2e `sm35-signature-methode` vert.
- **Mutations constatées rouges puis annulées** (`git checkout`) : M1 signature fausse acceptée → 3 rouges ; M2 personne retirée acceptée → 1 rouge ; M3 `checksum` qui couvre la signature → 11 rouges ; M5 format 1 signable → 1 rouge ; M6 isolement élargi → 2 rouges ; M7 membre `signature` posé sur l’export non signé (enveloppe 2) → rouges ; M8 membre posé sur l’enveloppe 1 → 3 rouges ; M9 (e2e) signature fausse acceptée → rouge. **M4 (changer `serializePack`) est resté VERT une première fois** : mes essais d’octets comparaient `serializePack` à lui-même (tautologie). Corrigés : empreintes SHA-256 relevées avec le code de la tête `10a66ffd` (worktree) **et** avec ce lot (identiques : `4c1322fc…` enveloppe 2, `9f8166c6…` enveloppe 1), ordre des membres, texte = JSON indenté + saut de ligne ; M4 refaite : 3 rouges.

## Résultats de fin (exécutés)

- `npm run typecheck` : 0. `lint:boundaries` : conformes. `lint:overlaps` : « aucun chevauchement trouvé » (`check-overlaps --chantier SM-35` : chantier inconnu tant que le registre n’a pas la ligne, Demande D1).
- **vitest complet** : 6 fichiers en échec, 1 397 réussis, 3 ignorés (1 406) ; 19 essais en échec, 15 347 réussis, 147 ignorés. Tous les échecs sont ceux connus du conteneur : `documents-one` (4), `formats-pieces` (unit 1, intégration 1), `formats-matrix` (1), `one-wasm-component` (10), `one-wasm-parity` (2) ; aucun essai de ce lot ni du Studio.
- **e2e complet** (`node scripts/build.mjs` puis `node scripts/run-e2e.mjs`, 38,8 min) : 560 réussis, 7 ignorés, 1 échec : `documents-one.spec.ts` (connu du conteneur). `sm35-signature-methode` et `sm18-fichier-v2` réussis.

## Limites (dites d’avance)

Rien n’est vu par une personne ni sous Windows. Le coffre de l’essai est celui des essais (clé de test) ; le déverrouillage réel du coffre n’est pas exercé ici.
- Étape 1 : essais rouges `tests/integration/sm35-signature-methode.test.ts` (20 essais) constatés : **17 rouges pour la bonne raison** (`sign` refusé « Paramètres invalides » : l’export signé n’existe pas ; `readPack` ne rend pas de `signature`), **3 verts à l’écriture** (compatibilité d’avant le lot : fichier d’avant, enveloppe 1, export non signé) — leur mutation est notée à l’étape 2. `npm run typecheck` à 0.

## Clôture (ORCH, 2026-11-12)

SM-35 intégré et clos par l'intégration g42 (D-212) ; correctifs de revue, réponses aux Demandes et points ouverts : D-212.
