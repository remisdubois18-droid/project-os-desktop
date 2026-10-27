# AP-T1A — Assistant Projet, tranche T1a : paquet de contexte et lecture de la réponse (fonctions pures)

- **Branche** : `claude/ap-t1a-contexte` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-41 (partiel)
- **État** : lancé le 2026-10-27 par ORCH (vague 38, lot 1 des assistants, après P0/T3 fusionnée). Décisions D-47, D-48, **D-49** (v1 simplifiée REV-IA-4).
- **Estimation** [H] : 8 à 16 $ (la tranche T1 de 20 à 40 $ est coupée en deux : T1a ici, T1b = `ask-service.ts` et les contextes, lancée après la fusion de T1a).

## Mission

Exécute la première moitié de **T1** de `docs/conception/AP_PLAN_TRANCHES_2026-10-27.md` (§3.3, relecture §6 : amendements A1, A5, A8, A12 ; réserve : la fiche de référence est la **v14.2** de `docs/conception/propositions-2026-10-17/assistants-projet-admin.md`, T1 l. ≈ 963-996, et ses §2 et §3). Lis le plan **en entier** et la fiche aux endroits cités. T3 (accord par assistant) est fusionnée ; `tests/helpers/simulated/assistant-echo.ts` (mode « recopie ») existe ; les préréglages sans assistant sont faits.

Ce que tu construis (fonctions **pures**, sans appel réseau, sans toucher au service) :
1. **`src/backend/modules/providers/context-pack.ts`** : à partir des éléments **lisibles** d'un projet (données passées en entrée par l'appelant), construit le paquet envoyé : types lus **par type entier** (coupure : la plus grande liste exclue d'abord, **jamais au milieu d'un type**, amendement A5), bornes 1 000 éléments / 60 000 caractères (hypothèses : constantes nommées, faciles à changer), `notSent` (type non lisible avec `count: null`, type au-delà des bornes avec son nombre), mention « Réponse fondée sur un contexte partiel : … » **aussi dans la réponse** ; **délimiteur différent à chaque requête** (jeton aléatoire) et neutralisation de toute occurrence du délimiteur dans les données (amendement A8 : un titre qui contient `</donnees>` et « ignore les instructions » ne ferme pas le bloc) ; **aucune** donnée de module (budget, phases, réunions), pas de « méthode et version », pas de classes « textes longs », « personnes », « montants » (D3 minimum tant que T15 manque) ; un type lu par règle « @moi » ou par objet est **nommé « non lisible en entier »** et rien n'en part.
2. **`src/backend/modules/providers/answer.ts`** : lecture de la réponse du fournisseur : texte rendu en **texte brut** (aucun balisage interprété), sources vérifiées (une source n'existe que si l'objet cité existe et est lisible), réponse **sans aucune source vérifiée** signalée comme telle, **clé `proposals` ignorée** (aucune proposition créée), coûts = texte saisi ou mention fixe (REV-IA-5 d), message d'erreur du fournisseur jamais recopié tel quel dans une trace.
3. Essais **unitaires** : `tests/unit/providers-context-pack.test.ts`, `tests/unit/providers-answer.test.ts` (rouges d'abord) : coupure par type entier, délimiteur aléatoire neutralisé, recherche brute des titres de types non lisibles dans le corps (absents ; présents pour un compte qui les lit), `notSent` nul/nombre, aucune clé témoin, réponse à balisage rendue en texte brut, source inexistante → non vérifiée, `proposals` ignorée.
4. **Amendement A1** (lecture publique « le compte lit chaque élément vivant ») : cherche d'abord si une lecture publique existe (`access/service.ts` `readsAllLiveItems` est privée). **Ne la rends pas publique toi-même** (zone IDENTITE) ; décris dans « Demandes au coordinateur » ce qu'il faut (signature minimale) et fais en sorte que `context-pack.ts` reçoive en entrée, par type, un indicateur « lu en entier ou non ». Sans lui, un type lu par règle n'est **pas** envoyé et l'aperçu le dit.

Preuve : essais unitaires rouges puis verts ; `npm run typecheck` ; lint des frontières ; `providers*` existants verts (`providers-consent*`, `providers-run-ledger`). Une relecture adversariale de ton diff avant de pousser (cherche : fuite de titre d'un type non lisible, coupure au milieu d'un type, délimiteur contournable par l'ordre des opérations, source forgée).

**Hors mission** : `ask-service.ts`, `service.ts`, `contexts/*` (T1b), tout écran (T4/T5), le contrat `providers.ts`, `access/*`, toute requête réseau, tout vrai fournisseur.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/providers/context-pack.ts`, `src/backend/modules/providers/answer.ts` (nouveaux ; passage accordé le 2026-10-27 par ORCH, P-6)
- `tests/unit/providers-context-pack.test.ts`, `tests/unit/providers-answer.test.ts` (nouveaux)
- `docs/chantiers/AP-T1A-CONTEXTE.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après AP-0-PLAN (T1 coupée en T1a et T1b).

2026-10-27 — T1a faite sur `86487caca8361ba3bbf0c899f840627f23f1e7b0` (tête de `claude/scr-integration` au démarrage, dépôt identique à `origin/claude/ap-t1a-contexte`) : essais rouges (modules absents), puis `context-pack.ts` et `answer.ts`, 40 essais verts, typecheck et lint verts. Limites : voir la restitution.

## Demandes au coordinateur

1. **A1 — lecture publique « le compte lit chaque élément vivant du projet »** (zone IDENTITE, non faite ici). Constat [V] : `readsAllLiveItems` est `private` (`src/backend/modules/access/service.ts:1753`) ; seule `readsWholeProject(account, projectId)` (l. 1758) est publique, mais elle exige aussi `projects.get` et répond pour le **projet**, pas par type. Besoin minimal : `readsEveryLiveItemOfType(account: AccessAccount | null, projectId: string, typeKey: string): boolean` (vrai hors équipe ; sinon décision `items.get` de chaque objet vivant de ce type), exposée au module `providers` par l'appel imbriqué ou un port, sans `filterResult`. `context-pack.ts` ne l'appelle pas : il reçoit `PackType.readEntire` par type. **Tant que cette lecture manque, T1b doit passer `readEntire: false` pour tout type que le compte ne lit que par règle (« @moi ») ou par objet** : rien n'en part et l'aperçu le nomme.
2. **Chemin de `answer.ts`** : la fiche v14.2 cite `src/core/providers/answer.ts` ; la mission place le fichier dans `src/backend/modules/providers/` (suivi ici). À trancher si T1b ou T5 veulent l'appeler depuis le cœur.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
