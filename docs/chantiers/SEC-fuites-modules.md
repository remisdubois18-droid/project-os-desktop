# Chantier SEC — fuites restantes des modules

Créée le 2026-10-20 par la coordination ; tenue ensuite par la session du chantier (branche `claude/chantier-sec-fuites-modules`).
C'est l'état de reprise si la session s'arrête.

## Origine

Points restés ouverts après les chantiers `fuites-historique-listes` (`e7c7ed4d`) et `fuites-preparation-divergences`
(registre, section « Chantiers lancés le 2026-10-17 ») : `extensions.activity` et `extensions.panels` ; limite et position dans
`portfolio.targets` ; oracle d'existence d'`imports.preview` ; totaux de module et textes libres saisis, pour ces modules.
Ce sont des **constats à confirmer** (hypothèses), pas des défauts prouvés : chacun est d'abord sondé à la tête.

## Zone (attribution C-3)

- Fichiers : `src/backend/modules/{extensions,portfolio,imports}/**`, `src/core/extensions/**`, essais nouveaux et témoins de ces modules.
- Exclus : `src/backend/modules/access/service.ts` (`sd-T3a`, puis `uc08-FRR`), `src/backend/modules/documents/**` (`sd-T2c`),
  `src/backend/modules/core/**` (`uc08-E2`), `recordings/**` et `meetings/**` (UC08), `sync/**` (SD). Un correctif qui en aurait
  besoin est décrit ici pour la coordination, sans toucher ces fichiers.

## État

- 2026-10-20 : chantier inscrit au registre ; session `session_01VSE5hr1MzBEhUeiS3MEjaq` lancée.
- 2026-10-20 : session lancée ; quatre sondes de confirmation en cours (Opus 5.5 high, essais sondes `tests/integration/sec-sonde-*.test.ts`, non poussés) : `extensions.activity`/`panels`, `portfolio.targets`, `imports.preview`, totaux et textes libres. Résultats ci-dessous.
- 2026-10-20 : sondes terminées (résultats vérifiés par exécution, sauf mention « lecture du code ») :
  - `extensions.activity` : **confirmé** — un compte qui ne lit que le module voit les exécutions de tous, avec identifiants
    d'objet et de projet (`runs[].appliedWrites`, `calls[].target`) et le message libre de l'extension (titre d'objet) ;
    `activity()` (`extensions/service.ts` ~1968) sans filtre, `filterResult` ne traite pas la méthode.
  - `extensions.panels` : **partiel** — lectures de l'exécution bien filtrées (vert) ; un lien vers un objet illisible posé
    par l'extension est rendu (identifiant seul ; contrôle contre les accords de l'extension, pas le compte : `service.ts`
    ~1765, `broker.ts` ~475). Hypothèse : il faut à l'extension un relais pour connaître l'identifiant.
  - `extensions.get` : **nouveau, confirmé** — `grants[].scopeText` nomme un projet illisible (`service.ts` ~1243, ~1275) ;
    `extensions.inspect` par lecture du code.
  - `portfolio.targets` : **confirmé** — limite posée par le module avant le filtre d'accès (`portfolio/service.ts` ~547) :
    la longueur selon `limit` et `query` révèle le nombre et le contenu d'objets illisibles. Ordre de la liste rendue : infirmé.
  - `portfolio.overview` : **nouveau, confirmé** — `lastActivity.summary` cite titre et référence d'un objet d'un projet
    illisible (`describeEvent`, ~410-436). Déjà limites écrites dans `access/service.ts` (hors zone) : ligne d'un projet
    illisible et totaux (T1), total « Décisions attendues » et avancement comptant des illisibles (T2),
    `portfolio.workload` nom d'un projet illisible (T4b), `imports.list/get` `counts` d'un lot illisible (T6).
    Infirmés : charge partagée (recalculée sur les lus), noms de ressources de `portfolio.capacities` (donnée propre).
  - `imports.preview` / `imports.execute` : **confirmé** — l'erreur neutre du filtre S1 sert d'oracle : référence ou titre
    d'un objet illisible ≠ inexistant, ambiguïté avec un seul candidat, totaux, champ « référence », refus `CONFLICT` à
    l'exécution. Infirmés : référence d'un autre type, deux illisibles de même titre, `imports.scanDocuments`.
- 2026-10-20 : décisions SEC-1 (import d'un compte partiel, interprétation à confirmer) et SEC-2 (journal d'activité :
  masquer ce qu'il ne lit pas) inscrites dans `docs/DECISIONS.md`. Conception des correctifs en cours (Opus 5.5 xhigh).
- 2026-10-20 : conception (Opus 5.5 xhigh) : primitive de lecture « à blanc » `session.checkServiceWrite` (méthode
  `items.get`/`projects.get`, sans trace au Journal, contrairement à `app.checkAccess`), assistant `reads.ts` par module
  (import entre modules interdit). Construction (Opus 5.5 high, arbres isolés, non poussée) : portfolio D (`targets`) et E
  (`overview` dernière activité), extensions C (`scopeText`), B (liens de panneau), A (`activity`, SEC-2), imports F (SEC-1).
- 2026-10-20 : relectures hostiles (Opus 5.5 xhigh) : **à reprendre** pour les trois modules. Bloquant (extensions A) :
  `reads.everything()` (cible d'espace) accordé à un compte partiel par la permission dérivée « copie partielle »
  (`access/reach.ts` ~208) → journal non masqué. À corriger : nom de capacité libre visible, coût de `reads.item`, essais
  trop faibles (défauts injectés restés verts dans les trois modules), import : régression d'un lecteur par portées
  « type », réservation d'un titre par une ligne refusée, doublons par titre → question au propriétaire, réponse SEC-3
  (pas de création par import pour un compte partiel). Reprise en cours (Opus 5.5 high), puis seconde relecture.
- Hors zone relevés (pour la coordination, non traités) : résumé `extensions.run_failed` qui recopie le message libre dans
  l'historique ; nom de projet dans `permission_granted` ; un refus `items.get` inscrit devient la « dernière activité » du
  projet dans la synthèse du portefeuille ; commentaires des filtres S1 et « sonde PD » d'`access/service.ts` devenus faux ;
  T1, T2, T4b, T6 (limites écrites, en attente de D9 / D-UC08-7) ; emplacement commun de `reads.ts` (contrat partagé).

## Livraisons à intégrer

(à remplir par la session : tranche, commit, fichiers, ligne proposée pour le journal des contrats, ligne proposée pour STATUS,
commandes de vérification et résultats)
