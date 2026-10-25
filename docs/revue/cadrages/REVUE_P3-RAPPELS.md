# Revue sceptique — cadrage P3-RAPPELS

- **Cible** : `docs/revue/cadrages/CADRAGE_P3-RAPPELS.md` (brief : `BRIEF_P3-RAPPELS.md`).
- **Méthode** : lecture seule ; relecture des citations sur `origin/claude/scr-integration` ; `git grep` sur les 160 refs `origin/*` (après `git fetch`).
- Repères : **[L]** lu dans le code, **[H]** hypothèse, **[N]** non vérifié. Rien exécuté.

## Verdict : **a_corriger**

Les deux citations RC et le constat « existe déjà / manque » sont exacts. Mais le cadrage **oublie la synchronisation** de la liste à cocher, **risque d'effacer les réglages existants** du poste, et attache le rappel à un écran qui n'est pas toujours celui d'arrivée. Les deux décisions dites bloquantes **ne le sont pas**. Rien de dangereux si on corrige avant de lancer.

## Lentille 1 — fidélité à RC-14 et RC-15

- **Conforme [L]** : citations mot pour mot (`RECADRAGE_2026-10-25.md:61` et `:72`). « Rien d'autre » respecté : pas de mail, pas de serveur, pas de rappel programmé ; la piste « relances dans Communications » est laissée à P2-COMM (le brief P2-COMM cite RC-15, [L]).
- **Nuance 1 (faible)** : RC-15 dit « notification de bureau au lancement **pour les retards** ». Les **décisions attendues** viennent du brief du chantier, pas du texte RC-15. Je les garde (le brief les demande, coût nul : `pendingDecisions` existe), mais le rapport doit le dire.
- **Nuance 2 (faible)** : « liste de cases à cocher libre sur **une action** » : le restreindre aux types de trait `action` est fidèle. Le dire comme choix, pas comme décision RC.
- Le cadrage ajoute un « interrupteur dans les réglages » : ce n'est pas dans RC-15 mais c'est une protection raisonnable, à marquer **proposition**.

## Lentille 2 — vérité du code et des branches

### « Existe déjà » : relu, exact
`cockpit.ts` (`overdue` ~l.128, `pendingDecisions` ~l.146), `data.ts:221` (`loadMyWork`), `main.ts:146` (`ready-to-show`), `main.ts:190-200` (notifications du navigateur refusées), `preload.ts:11-13`, `shell.ts` (contrat), `settings.ts` (`settings.json` 0600), `method.ts:42-52` (`FIELD_TYPES` : ni liste ni sous-tâche), `entities.ts:321` (`CheckResult`). [L]

### « Manque » : confirmé
`git grep -E "new Notification\(|Notification\.isSupported|showNotification|desktop-reminders|notifyDesktop"` sur **toutes** les refs `origin/*`, `-- src` : **aucun résultat** hors l'hôte d'extensions. `git grep -i "checklist|sous-tâche|subtask"` : seulement `checkList` des liaisons de documents (`documents/sources.ts:146`) et des cases à cocher d'interface sans rapport. Branches par nom (rappel|notif|check|todo|reminder|ergo|identite|mon-travail|corrections) : `chantier-u-ergonomie` (rien à reprendre), `devin/ctrl-checkoverlaps-devin` (sans rapport), et la propre branche du cadrage `cad-p3-rappels`. Pas de `codex/corrections-identite` en local ni en distant [L]. Le « manque » est réel. `appId` existe dans `electron-builder.yml:3` : l'identité d'application pour Windows est donc posée à l'empaquetage (le risque (a) du cadrage est plus faible que dit ; en développement, pas de notification Windows).

### Problèmes

| # | Gravité | Constat | Preuve | Correction |
|---|---|---|---|---|
| 1 | **haute** | **Synchronisation oubliée.** Une table de liste à cocher sur un projet partagé doit être déclarée `replicatedTables` + `tableScopes` (portée projet), sinon elle est refusée en L2 (`unscoped`) ou, déclarée « poste » (`stationTables`), reste sur un seul poste et diverge en équipe. Aussi : méthodes à lister dans `recovery-fields.ts`, entrée dans le catalogue des droits, `partial-write.ts`, bilan « Rejeu divergent », sauvegarde, export, suppression/archivage de l'élément. Le cadrage ne dit rien de la réplication ; il parle seulement de « chaîne de migrations ». | `modules/types.ts:289-300` (déclaration), `sync/scopes.ts:20-50` (`unscoped`), patron `meetings/index.ts:96-108` (`meeting_agenda` via la réunion), `sync/recovery-fields.ts:131`, `access/catalog.ts:260`, `access/partial-write.ts:55` | Table `checklist_items(id, item_id, project_id, position, text, done, …)` **répliquée**, portée `{kind:'project', project:{column:'project_id'}}`, méthodes captées ; essai **deux postes** (sans « Rejeu divergent ») ; essai de suppression et de restauration de l'élément. |
| 2 | **haute** | **Réglage du poste : risque d'effacer profil et récents.** `AppSettingsStore.load()` rend `DEFAULTS` si `safeParse` échoue. Un champ **obligatoire** ajouté à `SettingsSchema` fait échouer tous les fichiers existants : profil, récents et dernier espace perdus au premier démarrage. | `backend/app/settings.ts:11-17,31-37` | Champ `reminders: z.boolean().default(true)` (ou `.optional()`), `version` inchangée ; essai : ancien fichier sans le champ → profil conservé. |
| 3 | moyenne | **Déclencheur mal placé.** « À la première charge de Mon travail » : l'écran d'arrivée est `DEFAULT_LANDING` mais peut être personnalisé (préférences, `WorkspaceLayout.tsx:35,96`). Si la personne arrive ailleurs, aucun rappel n'est jamais émis. | `WorkspaceLayout.tsx:34-35,96,293` | Placer le déclencheur dans le **shell** (à l'ouverture d'espace, une fois par lancement), qui appelle `loadMyWork` (import seul de `data.ts:221`, sans modifier `MyWorkPage.tsx` ni `data.ts`). Coût : une lecture de plus au lancement [H], acceptable. |
| 4 | moyenne | **Contrat `shell.notifyDesktop` non borné.** « Nombres seulement » n'est vrai que si le contrat n'accepte pas de texte : le moteur de rendu ne doit pas pouvoir faire afficher un texte libre par le processus principal. | `shell.ts` (contrat `strictObject`), `main.ts:190-200` | `z.strictObject({ overdue: int 0..100000, decisions: int 0..100000 })` ; le texte est composé dans le processus principal ; entrée au catalogue des droits (comme `shell.copySecret`, `catalog.ts:131`). Non-prise en charge (`Notification.isSupported()` faux) → réponse `{ shown: false }`, dite à l'écran. |
| 5 | moyenne | **Fichiers attribués/partagés incomplets.** Manquent : `src/core/access/catalog.ts` et `partial-write.ts` (responsable : IDENTITE, `UC36.comptes-droits` ; **aussi** attribués à P1a), `src/backend/modules/sync/recovery-fields.ts` (K ; aussi P1a), `src/core/contracts/api/index.ts` (union des méthodes), `src/core/journal/action-labels.ts`, `docs/CONTRACTS.md` (COORD), fiche `docs/chantiers/P3-RAPPELS.md`, `tests/unit/migrations-frozen.test.ts`. Le cadrage « [H] à confirmer » pour `main.ts` : le registre ne le nomme pas directement ; les passages de `main.ts` sont consignés aux entrées CH-78/79 (COORD/R). | registre l.227, l.339, l.361 ; `catalog.ts`, `recovery-fields.ts` | Liste corrigée ci-dessous ; passage C-3 d'une seule tranche pour chaque fichier partagé ; **ordre : P1a avant P3b** (mêmes fichiers `catalog.ts` et `recovery-fields.ts`). |
| 6 | moyenne | **Décisions faussement bloquantes.** (1) Table vs champ : le cadrage lui-même recommande la table ; c'est la valeur par défaut raisonnable (aucun contrat de méthode touché). (6) Toucher `MyWorkPage.tsx` : inutile si le déclencheur est dans le shell (problème 3). | cadrage §7 | Les deux passent en « non bloquant ». `peut_demarrer_sans_decision` = **oui**. |
| 7 | moyenne | **Estimation trop basse et tranche trop grosse.** 600–900 lignes / 5–8 h sans réplication, sans essai deux postes ni modifications du catalogue de droits. Les deux livrables n'ont aucune dépendance entre eux. | cadrage §8 | Deux tranches : **P3a** rappel (~250–400 lignes dont 40 % d'essais, 2–3 h [H]) ; **P3b** liste à cocher (~900–1 300 lignes, 8–12 h [H]). P3a n'attend rien ; P3b attend P1a. |
| 8 | faible | Preuve e2e du rappel : le cadrage dit « observé par un double si l'OS n'en affiche pas ». À préciser : le double est injecté au port du processus principal (comme `SaveDialogs`, `shell-handlers.ts`) ; l'essai prouve l'appel, pas l'affichage par l'OS. | `shell-handlers.ts:12-17` (patron `SaveDialogs`) | Dire dans la restitution : « appel prouvé, affichage OS non vérifié ». |
| 9 | faible | « Une fois par lancement » : la garde doit être en mémoire du processus principal (pas dans le moteur de rendu, rechargeable), et ne pas se déclencher à la réouverture d'un autre espace du même lancement sans décision. | cadrage §8 (d) | Garde dans `desktop-reminders.ts`, drapeau par processus ; choix : **une fois par lancement**, pas par espace (hypothèse à relire). |

### Auto-critique de ma revue
Je n'ai pas lu `migrations.ts` ni les tests de contrat qui imposent les déclarations de réplication : j'affirme d'après `types.ts`, `scopes.ts` et les patrons `meetings`. Si une table propre au poste suffisait à un usage solo, ce serait plus simple, mais RC-15 ne limite pas la liste au solo ; le mode équipe est dans le périmètre.

## Non vérifié [N]
- Aucun essai, typecheck ni e2e lancé ; aucune notification réellement affichée par un OS (Windows, macOS, Linux).
- Le comportement de la notification sous Linux sans démon, et en développement sous Windows (pas de `setAppUserModelId` dans `src/main`).
- Le contenu de la branche d'IDENTITE (introuvable) : un travail non poussé sur `my-work/**` reste possible.
- Coût de la lecture de `loadMyWork` au lancement sur un grand portefeuille [H].
- Le nombre exact d'essais de contrat que la nouvelle table fera échouer (`tests/unit/*frozen*`, concordance) : à mesurer à la première exécution.

## Mission CORRIGÉE

**P3a — rappel de bureau au lancement (≤ 1 500 caractères)**
> RC-14/RC-15. Au lancement, après ouverture d'un espace, si un élément est en retard ou une décision attendue (valeurs de `computeCockpit` via `loadMyWork`, aucune règle nouvelle, projets lisibles seulement), le shell appelle `shell.notifyDesktop {overdue, decisions}` (entiers bornés, aucun texte). Le processus principal compose « N éléments en retard, M décisions attendues » (nombres seulement), émet une `Notification` Électron, une fois par lancement ; clic = fenêtre au premier plan. Réglage « Rappels de bureau » dans `settings.json` (`.default(true)`, ancien fichier relu sans perte), jamais synchronisé. Notification non prise en charge : `{shown:false}`, dit à l'écran. Ni mail, ni service, ni planification, ni modification de `MyWorkPage.tsx`/`data.ts`. Preuve exigée : essai unitaire (texte, entiers, garde par lancement, ancien `settings.json`), essai du contrat/catalogue de droits, e2e Électron avec double injecté (retard → appel unique), typecheck, lint:boundaries. Dire : affichage OS non vérifié.

**P3b — liste à cocher libre sur une action (≤ 1 500 caractères)**
> RC-15. Module `checklists` : table répliquée `checklist_items` (portée projet, patron `meeting_agenda`), migration en dernier. Méthodes `checklist.list/add/toggle/rename/remove/move`, captées, droit d'écriture de l'élément, trace au Journal, `recovery-fields`, catalogue des droits, `partial-write`. Bloc « Liste à cocher » et compteur « 2/5 » sur les éléments de trait `action` ; `Item.fields` et contrat de méthode inchangés. Suppression/restauration de l'élément et sauvegarde couvertes. Aucune règle nouvelle de clôture. Preuves : intégration (droits, trace, cascade), deux postes sans « Rejeu divergent », e2e (créer, cocher, recharger), typecheck, lint:boundaries. Pas de suite complète.

## Fichiers CORRIGÉS

**P3a (attribués, nouveaux)** : `src/main/desktop-reminders.ts`, `src/renderer/shell/launch-reminder.ts` (fonction pure + déclencheur), `tests/unit/reminder.test.ts`, `tests/e2e/rappels.spec.ts`, `docs/chantiers/P3-RAPPELS.md`. Ligne de registre : `RAPPEL.notification-bureau`.
**P3a (partagés à risque, passage C-3)** : `src/main/main.ts`, `src/main/shell-handlers.ts`, `src/core/contracts/api/shell.ts`, `src/core/contracts/api/index.ts` si nécessaire, `src/core/access/catalog.ts` (une ligne), `src/backend/app/settings.ts`, `src/renderer/shell/WorkspaceLayout.tsx` (un appel), `docs/CONTRACTS.md`.
**P3b (attribués, nouveaux)** : `src/backend/modules/checklists/**`, `src/core/contracts/api/checklists.ts`, `src/renderer/features/checklists/**`, `tests/integration/checklists.test.ts`, `tests/integration/checklists-deux-postes.test.ts`, `tests/e2e/checklist.spec.ts`. Ligne de registre : `CHECK.liste-libre`.
**P3b (partagés à risque, passage C-3)** : `src/backend/modules/registry.ts` (une ligne), `src/core/access/catalog.ts` et `partial-write.ts` (IDENTITE ; aussi P1a), `src/backend/modules/sync/recovery-fields.ts` (K ; aussi P1a), `src/core/contracts/api/index.ts`, `src/core/journal/action-labels.ts`, `src/renderer/features/projects/ItemEditor.tsx` (R/COORD [H]), `tests/unit/migrations-frozen.test.ts`, `docs/CONTRACTS.md`.

## Décisions requises (corrigées)

| Question | Recommandation | Bloquant |
|---|---|---|
| Liste à cocher : table propre répliquée ou champ de méthode ? | Table répliquée (par défaut retenu) | non |
| Rappel une fois par lancement ou par espace ouvert ? | Par lancement | non |
| Rappels activés par défaut ? | Oui, désactivables | non |
| Autoriser la lecture de `loadMyWork` par le shell sans toucher `MyWorkPage.tsx` ? | Oui (import seul) | non |
| Rappel quotidien à heure fixe pendant l'usage ? | Non en v1 (RC-15 : « au lancement ») | non |

## `peut_demarrer_sans_decision` : **oui**

- **P3a** : oui, sans question au propriétaire. Préalables de procédure (pas des décisions du propriétaire) : inscription au registre (CTRL-5) et passage C-3 sur `main.ts`, `shell-handlers.ts`, `shell.ts`, `settings.ts`, `WorkspaceLayout.tsx`.
- **P3b** : oui, après intégration de P1a (mêmes fichiers `catalog.ts`, `recovery-fields.ts`) et inscription au registre. Aucune question à poser au propriétaire : la table répliquée est la valeur par défaut raisonnable.
