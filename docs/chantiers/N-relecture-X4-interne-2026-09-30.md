# Relecture interne X4 du chantier N — rapport brut (2026-09-30)

- **Nature** : relecture par un **sous-agent lancé et cadré par le chantier N** (distinct, **non indépendant du
  chantier**), en lecture seule, sur la tête `fed0721` de `claude/chantier-n-extensions-code`. Versée ici à la demande de
  la coordination (MC11-N-1) pour que la **revue indépendante** de X4, commandée par la coordination, puisse la lire.
  Elle **ne tient pas lieu** de cette revue (`docs/conception/EXTENSIONS_CODE.md` §4).
- **Suites données par N** : fiche N, section « Relecture interne X4 » (RX-1, RX-3 à RX-7 corrigés avec essais dans
  `tests/integration/extensions-revue-x4.test.ts` et `extensions-x3*.test.ts` ; RX-2 écrit comme limite ; RX-8 en
  information), commit `37c2eeb`.
- **Chemins cités** : les essais du relecteur étaient dans le dossier de travail temporaire de la session (hors dépôt,
  non conservés) ; seul leur résultat est rapporté ci-dessous.

---

## Texte du rapport (tel que rendu par le sous-agent ; section 2 intégrale, sections 1, 3 et 4 reprises à l’identique sur le fond, mise en forme resserrée ; numéros de ligne relatifs à `fed0721`)

**Verdict : je n'ai trouvé aucun moyen pour le code isolé d'atteindre le canal ou une API sans passer par le courtier, ni
de dépasser la portée d'un accord. Aucun constat n'est bloquant.** J'émets deux réserves (RX-1, RX-2), à corriger avant
d'écrire « fait » pour « Désactivation » et « Épuisement ». La ligne « Évasion » peut passer à **fait sous réserves**,
avec les limites de la section 3.

Je n'ai rien modifié dans le dépôt. Pendant la revue, une autre session a modifié `service.ts` et la fiche N (provenance
`via` des packs), puis l'a commité en `fed0721`. Ce changement ne touche pas les chemins revus.

### 1. Périmètre lu et commandes exécutées

**Code lu en entier :**
- `src/main/extension-host/` : `host.ts`, `sandbox-page.ts` (préchargement, page d'amorçage, `WORKER_PRELUDE`, politique
  de contenu), `probe.ts`, `deadline.ts`, `index.ts`.
- `src/backend/modules/extensions/` : `broker.ts`, `network.ts`, `station.ts`, `ceiling.ts`, `grant-hosts.ts`,
  `host-port.ts`.
- `service.ts` (accords, retrait, désactivation, désinstallation, lancement, planification, panneaux).
- `src/core/extensions/` : `permissions.ts`, `panel.ts`, `sensitive.ts`, `addresses.ts`.
- `ProposalsService.applyByPolicy` (dans `proposals.ts`), le point d'entrée IPC de `src/main/main.ts` et la section « X4
  sous Linux » de la fiche N.

**Commandes et résultats :**
1. `npx vitest run` sur les 4 tests unitaires et les 7 tests d'intégration `extensions*` : **11 fichiers, 191 tests
   réussis**.
2. **Hôte isolé réel**, avec un harnais propre (construit avec esbuild). Electron réel, utilisateur `tester` (uid 1001),
   `xvfb-run`, bac à sable actif. Isolation `available: true`, `verified: true` pour chaque exécution, **serveur témoin
   `hits: []`**.
   - `globals` : chaîne des prototypes énumérée. `fetch`, `XMLHttpRequest`, `WebSocket`, `Worker`, `postMessage`,
     `navigator`, `indexedDB`, `caches`, `BroadcastChannel`, `MessageChannel` et `importScripts` sont tous `undefined`.
     `SharedArrayBuffer` est absent, `crossOriginIsolated` vaut `false`, `fetchLater` et `ShadowRealm` sont absents.
   - `evasion` : `MessagePort.prototype.postMessage.call(self)` : « Illegal invocation » ; `postMessage` n'existe ni sur
     le prototype, ni dans un module `blob:`, ni par `eval` indirect ou `Function` ; `FontFace` et `self.fonts` vers le
     témoin : `NetworkError` ; `import()` data→http et blob→http : refusés ; WebGL sur `OffscreenCanvas` : `null` ;
     pollution de `Map.prototype.set`, `String/Object.prototype.toJSON` et `Error` pendant un appel : l'appel aboutit, le
     code ne voit que `resolve|reject`, **0 jeton divulgué**.
   - `pic` et `erreur` : voir RX-2 et RX-6.
   - `gpu` (toiles `OffscreenCanvas` 2D de 8192×8192) : la mémoire reste dans le processus isolé, qui est arrêté ; le
     processus GPU reste stable (≈127 Mo).
3. **Essais du courtier réel**, avec le double de test `FakeHost` : **4 tests réussis** (sorties citées en RX-1, RX-3,
   RX-4, RX-5).

### 2. Constats

**RX-1 — Réserve [V]. Une exécution lancée pendant une désactivation n'est pas arrêtée.**
- **Où :** `service.ts:1061-1092`. `disable()` appelle `stopRuns` (l.1065), puis attend `currentMethods()` et le reste
  (l.1066 et suivantes) avant d'écrire `state = 'disabled'` (l.1092). Pendant cette fenêtre, `runInternal` voit encore
  l'état `active` (l.1583) et lance l'exécution. Rien ne l'arrête ensuite.
- **Preuve :** l'essai donne `state: "disabled"`. L'appel fait dans la fenêtre est accepté (`ok: true`). L'appel suivant
  est refusé (`disabled`), mais `stopped: false` et l'issue est `completed` avec son résultat rendu.
- **Effet :** tout appel suivant est refusé (l'état est relu à chaque appel), donc il n'y a pas d'escalade. Mais le
  processus survit jusqu'à la fin du code ou à la durée maximale, et une lecture a lieu après le clic « Désactiver ». Une
  échéance planifiée peut aussi tomber dans cette fenêtre.
- **Correction :** refuser les nouveaux lancements dès le début de la désactivation (drapeau `disabling` ou état
  intermédiaire écrit avant les `await`), et rappeler `stopRuns` après la mise à jour de l'état. Ajouter un essai de
  cette course.

**RX-2 — Réserve [V]. La limite de mémoire est dépassée entre deux sondages.**
- **Où :** `host.ts:29` et `:300`. La mémoire est sondée toutes les 200 ms (`workingSetSize`).
- **Preuve :** une allocation rapide (tampons de 200 Mo remplis) atteint un pic mesuré de **477 Mo puis 448 Mo pour une
  limite de 256 Mio** (deux passages), avant l'arrêt « Mémoire maximale dépassée » à 257 ms.
- **Effet :** le dépassement est borné par la vitesse d'allocation, mais la limite annoncée n'est pas tenue.
- **Correction :** plafonner aussi dans le moteur, par exemple `--max-old-space-size` pour le processus de rendu via
  `js-flags` (**à vérifier**, il ne couvre pas les `ArrayBuffer`) ou une limite du système. Sinon, écrire la limite comme
  approximative (« arrêt au plus tard ~200 ms après le dépassement »).

**RX-3 — Mineur [V]. Un accord `data.read` que la version ne demande plus sert encore.**
- **Où :** `broker.ts:462-469` (`ui.render`) et `service.ts:1728-1740` (`panelStillValid`). Les liens d'un panneau sont
  validés contre les accords `data.read` sans vérifier que la version exécutée demande `data.read`. Après une mise à jour
  signée par la même clé, tous les accords sont conservés (`service.ts:709`).
- **Preuve :** la version 2.0.0 ne demande que `ui.panel`. `items.get` est bien refusé (`permission`). Mais le lien vers
  un objet couvert est accepté puis publié, alors qu'un objet voisin ou absent reçoit `unavailable`.
- **Effet :** le code apprend si un objet existe dans une portée qu'il ne peut pas lire. Cela s'écarte de la règle
  « permission demandée par la version ET accordée » (ADR-N2).
- **Correction :** exiger `run.permissions.includes('data.read')` dans `uiRender` (sinon refuser tout lien) et
  `manifest.permissions.includes('data.read')` dans `panelStillValid`.

**RX-4 — Mineur [V pour la remise des données, H pour le compte appliqué]. Une lecture en cours aboutit après un
changement de compte.**
- **Où :** `broker.ts:239` (compte vérifié au début de l'appel seulement) et `:268-272` (la retenue du résultat ne
  revérifie pas le compte).
- **Preuve :** avec une lecture en cours pendant le changement de compte, la réponse est `{ok: true, n: 1}`. L'appel
  suivant est refusé (`account`) et l'issue est `stopped`.
- **Hypothèse non démontrée :** je n'ai pas établi sous quel compte le contrôle d'accès de K s'applique à cette lecture
  (ancien ou nouveau).
- **Correction :** ajouter `this.s.actor.id !== this.run.actorId` aux conditions de retenue du résultat.

**RX-5 — Mineur ou information [V]. Les messages d'erreur réseau rendent au code l'adresse résolue.**
- **Où :** `broker.ts:735-737` et `addresses.ts:131-135`.
- **Preuve :** pour l'hôte déclaré et accordé `https://localhost:9`, le code reçoit « Adresse refusée : boucle locale (ce
  poste) (127.0.0.1) : refusée… ». Les messages bruts de Node passent aussi (par exemple `connect ECONNREFUSED ip:port`).
- **Effet :** un hôte déclaré qui résout vers une adresse interne révèle cette adresse (topologie du DNS interne). Aucun
  texte du noyau ni du contrôle d'accès n'est concerné.
- **Correction :** rendre au code un code fermé (`address_refused`, `network_error`) et garder le détail au seul journal,
  comme pour M3-N-1.

**RX-6 — Information [V]. Le code choisit le texte du message de fin affiché.**
- **Preuve :** une erreur lancée hors de la fonction (voie `worker.onerror` de la page, `sandbox-page.ts:195`) donne « Le
  code de l'extension a échoué : Uncaught Error: Project OS : votre session a expiré, ressaisissez votre mot de passe… »
  (500 caractères au plus).
- **Effet :** le préfixe attribue le texte à l'extension, mais un texte trompeur reste possible.
- **Correction proposée :** afficher ce texte comme une citation de l'extension et filtrer les caractères de contrôle et
  bidirectionnels, comme `panelTextProblem`.

**RX-7 — Mineur [V par lecture]. La limite d'appels peut être légèrement dépassée.**
- **Où :** `broker.ts:244` et `:277-298`. Les compteurs `calls` et `refused` sont incrémentés après les `await`.
- **Effet :** avec 8 appels simultanés en attente (`maxPending`), jusqu'à 507 appels passent au lieu de 500. Les
  compteurs `networkRequests`, `filesChosen` et `renders` sont incrémentés avant les `await` et ne sont pas concernés.
- **Correction :** réserver le compteur avant le premier `await`.

**RX-8 — Information [H].**
- Le poste (`station`) est figé au lancement (`service.ts:1623`) : un coffre qui devient illisible pendant une exécution
  ne coupe les accords qu'à l'exécution suivante.
- Si deux exécutions partagent un jour le même processus de rendu, `forcefullyCrashRenderer` sur l'une tuerait l'autre
  (`host.ts:214`). Le code n'est jamais transmis dans ce cas, car le contrôle « processus dédié » échoue.
- La liste `WEAKENING_SWITCHES` n'inclut ni `--js-flags` ni `--remote-debugging-port`. Hors modèle : cela suppose de
  contrôler le lancement de l'application.
- Lecture d'un fichier choisi (`broker.ts:634-652`) : `lstat`, `realpath` puis `open(real, O_NOFOLLOW)` ne protège que
  le dernier composant du chemin. Un processus local qui échange un dossier parent au bon moment pourrait contourner le
  contrôle. Un lien dur vers un fichier de l'espace passe aussi. Dans les deux cas, il faut un tiers local et le choix de
  la personne.

**Vérifié sans constat :** jeton jamais sorti du prélude, comparaison en temps constant ; enveloppes construites par
concaténation (aucune injection par `toJSON`, getters, `Symbol`, `Proxy`) ; IPC principal refusant l'expéditeur
`data:` ; réponse unique `unavailable` sur `items.get`, `items.list` (portée « objet »), `proposals.create`
(update/transition), liens de `ui.render` ; plafond relu à chaque appel, accords d'un autre poste inertes, revérification
après chaque appel ; réseau (toutes adresses résolues contrôlées, IPv4 incorporée, NAT64, 6to4, Teredo, redirections non
suivies, aucun mandataire) ; transition vers un état terminé refusée par le noyau.

### 3. Non vérifié

Évasion par code natif ou faille de V8/Chromium ; Windows et macOS ; vraie carte graphique (xvfb, sans GPU) ; compte
appliqué par K pendant la lecture de RX-4 ; courses de fichiers de RX-8 ; suite e2e `extensions-host.spec.ts` non
relancée (harnais propre utilisé).

### 4. Verdict

**Aucune évasion démontrée, aucun constat bloquant.** Avant de classer « Évasion » en **fait** : corriger RX-1 (essai),
corriger ou réécrire la limite de mémoire (RX-2), corriger ou accepter RX-3 à RX-7. Sinon : « fait sous réserves RX-1 et
RX-2 ».
