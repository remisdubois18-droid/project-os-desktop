# AP-T2-ADMIN — Assistant Administration, tranche T2 : moteur des demandes côté serveur

- **Branche** : `claude/ap-t2-admin` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-41 (partiel : critère serveur de J2)
- **État** : lancé le 2026-10-27 par ORCH (vague 42, lot 2 : T1b et T6 fusionnées). Décisions D-47 à D-49.
- **Estimation** [H] : 8 à 16 $ (2 points). Observé : T1b 3,10 $, T6 2,59 $.

## Mission

Exécute **T2** de `docs/conception/AP_PLAN_TRANCHES_2026-10-27.md` (§3.4, relecture §6, notamment la mention de l'aperçu pour les textes de configuration des méthodes envoyés tels quels) et de la fiche `docs/conception/propositions-2026-10-17/assistants-projet-admin.md` (v14.2, T2 l. ≈ 997-1017, D2, REV-DR-12 (g), Q-AP-ADM, **§2.3 : la liste blanche des champs du contexte Administration**). Lis les fiches des tranches fusionnées et leurs « Demandes » : `docs/chantiers/AP-T1B-MOTEUR.md`, `AP-T6-REPONSES.md`, `AP-T1A-CONTEXTE.md`, et le code : `providers/ask-service.ts` (Projet livré, Administration en bouchon `UNSUPPORTED`), `providers/contexts/*`, `context-pack.ts`, `answer.ts`, `answers.ts` (réponses gardées : le cas Administration a une **portée nulle**, essayé ici au niveau du service).

À faire (rouge d'abord, puis vert) :
1. **`admin-context.ts` (nouveau)**, `contexts/admin.ts`, `contexts/index.ts` : le contexte Administration est une **liste blanche** (échoue si `projectCount`, `deprecation`, une date, `checksum` ou un champ nouveau apparaît) : **versions publiées seules** (ni brouillon, ni dépréciée) ; blocs de modules (`finance`, `meetings`, `risks`) **relus** par leur schéma, bloc inconnu ou refusé **absent** avec la mention fixe ; aucun objet de projet, aucune donnée `access.*`, aucun `history.list` ; les textes de configuration des méthodes sont envoyés tels quels (mention à l'aperçu, D-47 « garder »).
2. **`ask-service.ts`** (seulement ce que l'Administration exige du chemin générique) : aperçu et envoi pour l'assistant Administration ; accord qui ne nomme pas l'Administration → refus **avant réseau** ; trace **sans projet** ; échec tracé sans le message du fournisseur ; clé témoin absente de tout résultat et de toute table ; réponse gardée pour son seul auteur à **portée nulle** (T6) ; un envoi à la fois par compte et connexion.
3. **Compte de portée partielle (Q-AP-ADM), deux faces** : un compte qui ne lit que le type « réunion » du projet « Voirie » (droits `providers.askPreview` et `providers.ask` sur l'espace, lecture des méthodes) interroge l'assistant Administration : la requête **part**, et la recherche brute dans l'aperçu, le corps reçu, la réponse et sa trace ne trouve **ni** le nom et l'identifiant de Voirie, **ni** les références et titres de ses objets, **ni** `projectCount`, **ni** l'auteur et le motif d'une dépréciation (témoins) ; le même compte sur l'assistant **Projet** : refus avec le message exact « L'assistant Projet demande la lecture du projet entier. » ; même rôle sans `providers.ask` : aperçu admis, envoi refusé.
4. Essais : `tests/unit/providers-admin-context.test.ts`, `tests/integration/providers-admin-ask.test.ts` (nouveaux, **serveur simulé par protocole**, boucle sur tous les fournisseurs d'assistant du catalogue simulé, mode « recopie » `assistant-echo.ts` pour la fuite du texte envoyé) ; adapte les essais existants qui supposent le bouchon Administration (`providers-ask-contract`, `providers-run-ledger`) **seulement** pour ce que le moteur change, et dis lesquels.
5. Aucun changement de contrat (`providers.ts` suffit) ; si tu trouves un manque, écris-le en « Demandes au coordinateur ».

Preuve : essais rouges d'abord ; `npm run typecheck` des deux projets ; lint des frontières ; `providers*`, `access*`, `capture-declarations`, `connectors*` verts ; e2e `providers.spec.ts` et `providers-assistant-projet.spec.ts` rejoués (deux passes après `node scripts/build.mjs`) pour montrer que Projet n'a pas bougé. Une relecture adversariale de ton diff avant de pousser (fuite d'un champ hors liste blanche, nom de projet par un texte de méthode, version de brouillon, bloc de module non relu, réponse d'un compte rendue à un autre).

**Hors mission** : écran Administration (T7), accord (T4 : la case « Administration » passe à T7), `service.ts`, contrats, tout vrai fournisseur. Statut maximal : « intégré (Linux), serveur simulé », jamais « vérifié ».

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/providers/admin-context.ts` (nouveau), `src/backend/modules/providers/contexts/admin.ts`, `src/backend/modules/providers/contexts/index.ts`, `src/backend/modules/providers/ask-service.ts` (uniquement ce que l'Administration exige ; passage accordé le 2026-10-27 par ORCH, P-6)
- `tests/unit/providers-admin-context.test.ts`, `tests/integration/providers-admin-ask.test.ts` (nouveaux) ; `tests/integration/providers-run-ledger.test.ts`, `tests/unit/providers-ask-contract.test.ts` (uniquement ce que le moteur remplaçant le bouchon change)
- `docs/chantiers/AP-T2-ADMIN.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après AP-0-PLAN et les retours de T1b et T6.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
