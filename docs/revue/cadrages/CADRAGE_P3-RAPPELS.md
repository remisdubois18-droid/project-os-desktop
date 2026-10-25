# Cadrage P3-RAPPELS — rappels de bureau et cases à cocher libres

Lecture seule (aucun test lancé, aucun code modifié). Base : `claude/scr-integration` (`52d73120`). Légende : [V] vérifié dans le code, [H] hypothèse, [P] proposition, [O] point ouvert.

## 1. Décisions du propriétaire citées
- **RC-14** : « il faut voir si on a une partie check list rapel sur les actions a faire les retards etc ... juste confirme moi que cela est pris en comtpe ». (`docs/revue/RECADRAGE_2026-10-25.md:61`)
- **RC-15** : « oui je pense qu'il faut le rajouter et on aura tout je pense. » — relances et alertes dans « Communications », notification de bureau au lancement pour les retards, liste de cases à cocher libre sur une action. (`RECADRAGE_2026-10-25.md:72`)
- La piste « relances dans Communications » relève de P2-COMM, pas de ce cadrage [P].

## 2. Existe déjà [V]
- Retards calculés par le noyau : `overdue` = éléments ouverts dont la date « échéance » est passée (`src/core/domain/cockpit.ts:128-132`).
- Décisions attendues : `pendingDecisions` (`cockpit.ts:146-149`).
- « Mon travail » les charge par projet lisible sans recalcul (`src/renderer/features/my-work/data.ts:1-14`, `ProjectWork.overdue/decisions` l.45-47) et affiche la carte « En retard » (`MyWorkPage.tsx:148`).
- Électron : fenêtre, `ready-to-show` (`src/main/main.ts:146`), pont IPC unique `projectOs.invoke` (`src/preload/preload.ts:11-13`), handlers natifs `createShellHandlers` (`src/main/shell-handlers.ts`, contrat `src/core/contracts/api/shell.ts`).
- Réglages du poste hors espace : `AppSettingsStore`, `settings.json` en 0600 (`src/backend/app/settings.ts:11-17, 20-55`) ; schéma strict `version: 1`.
- Préférences d'interface par compte : `ui.getPreferences/setPreferences` (`src/core/contracts/api/ui.ts:26-28`), « sans synchronisation » possible sur le poste (`ui.setStationPreferences`, l.37).
- Check-list partielle : prérequis de jalon/clôture seulement (`CheckResult`, `entities.ts` ~l.318), pas de liste libre.

## 3. Manque
- **Notification de bureau : absente.** Commande : `grep -rn "new Notification\|Notification.isSupported" src` → 0 résultat hors un nom de classe de l'hôte d'extensions (`src/main/extension-host/sandbox-page.ts:51`, liste de globaux bloqués). De plus `main.ts:190-200` **refuse** par défaut toute permission « notifications » du navigateur : il faut passer par l'API `Notification` du processus principal, pas par le renderer [V].
- **Case à cocher libre : absente.** `FIELD_TYPES` n'a ni liste ni sous-tâche (`src/core/contracts/method.ts:42-52`) ; `Item.fields` est un `FieldValues` sans structure de liste (`entities.ts:284-305`). Commande : `git grep -n -i "checklist\|sous-tâche\|subtask" -- src` → seulement `checkList` de liaison de documents (`src/core/documents/sources.ts:146`, sans rapport).
- Réglage « rappels activés » par poste : absent (`SettingsSchema` n'a que profil/récents/dernier espace).
- Test d'exécution de bout en bout de l'un ou l'autre : absent.

## 4. Branches non intégrées pertinentes
Recherche : `git for-each-ref refs/remotes/origin` filtré (rappel|notif|check|ergo|identite|mon-travail|corrections) puis `git grep -i "Notification|checklist|cases à cocher"` sur `origin/claude/chantier-u-ergonomie` ; `codex/corrections-identite` (branche de IDENTITE, registre l.338) **n'existe pas en local ni en distant** [V : `git branch -a`].
| Branche | Apport | Verdict |
|---|---|---|
| `origin/claude/chantier-u-ergonomie` (`035486ac`) | Aucun rappel ni liste libre ; son `my-work/data.ts` est une version **plus ancienne** (écart de −477 lignes, `git diff --stat`) | rien à reprendre |
| `origin/devin/ctrl-checkoverlaps-devin` | outil de contrôle des chevauchements | sans rapport |
Aucune branche ne contient de notification ni de case à cocher : le « manque » est réel [V, limité aux motifs cherchés ; H : un autre mot de vocabulaire a pu m'échapper].

## 5. Mission proposée (≤ 1500 caractères)
**P3-RAPPELS, tranche minimale, hors ligne.** (1) *Rappel au lancement* : à la première charge de « Mon travail » après l'ouverture d'un espace, si au moins un élément en retard ou une décision attendue existe (valeurs déjà calculées par `computeCockpit`, aucune règle nouvelle), le renderer appelle une méthode `shell.notifyDesktop({title, body})` ; le processus principal émet une `Notification` Électron (texte court : « 3 éléments en retard, 1 décision attendue », sans titre d'objet) ; une seule fois par lancement ; clic = focus de la fenêtre. Interrupteur « Rappels de bureau » dans les réglages du poste (`settings.json`), activé par défaut [O], jamais synchronisé. Plateforme sans notification (`Notification.isSupported()` faux) : aucun effet, message dans l'écran. (2) *Cases à cocher libres* : nouvelle table propre `checklist_entries` (item, libellé ≤ 200, coché, rang) dans un module backend `checklists` avec migration propre, méthodes `checklist.list/add/toggle/remove` (droits d'écriture de l'élément, trace au Journal), bloc « Liste à cocher » dans la fiche d'un élément de trait `action`, compteur « 2/5 » sur la ligne. `Item.fields` et le contrat de méthode ne changent pas. **Preuve exigée** : essai d'intégration du module (droits, trace, suppression en cascade avec l'élément), test unitaire du texte et de l'unicité par lancement, e2e Électron : espace avec un retard → notification émise (remplacée par un double d'observation si l'OS d'essai n'en affiche pas), liste créée, cochée, rechargée. Pas de suite complète, ni mail, ni service.

## 6. Fichiers à attribuer / partagés à risque
**À attribuer (nouveaux, au chantier neuf)** : `src/backend/modules/checklists/**`, `src/core/contracts/api/checklists.ts`, `src/renderer/features/checklists/**`, `src/main/desktop-reminders.ts`, `src/renderer/features/my-work/reminder.ts` (fonction pure : texte et décision), `tests/integration/checklists.test.ts`, `tests/unit/reminder.test.ts`, `tests/e2e/rappels.spec.ts`. Lignes à inscrire au registre : `RAPPEL.notification-bureau`, `CHECK.liste-libre`.
**Partagés à risque (modification minimale, accord requis)** :
| Fichier | Responsable (registre) | État |
|---|---|---|
| `src/renderer/features/my-work/MyWorkPage.tsx`, `data.ts` | IDENTITE `ERGO.mon-travail` (l.338) et PIL `UC15.mon-travail-me-concerne` (l.360) | IDENTITE « en développement », branche `codex/corrections-identite` introuvable ; PIL intégré |
| `src/main/main.ts`, `src/main/shell-handlers.ts`, `src/core/contracts/api/shell.ts` | R / coordination (noyau natif) [H : à confirmer au registre, non retrouvé par recherche] | — |
| `src/backend/app/settings.ts` | coordination [H] | — |
| `src/backend/modules/registry.ts` | coordination (« une ligne ici ») | — |
| `src/renderer/features/projects/ItemEditor.tsx` | R (UI projets) [H] | — |

## 7. Décisions requises
| Question | Recommandation | Bloquant |
|---|---|---|
| Où garder la liste à cocher : champ de méthode (nouveau type) ou table propre ? | Table propre : n'oblige ni nouvelle version de méthode ni migration de projets (UC-13/14) ; fonctionne sur toutes les méthodes | oui |
| Rappels activés par défaut ? | Oui, désactivables dans les réglages du poste | non |
| Que contient le texte ? | Seulement des nombres, jamais de titre d'objet (écran verrouillé, partage d'écran) | non |
| Faut-il aussi un rappel pendant que l'application reste ouverte (tous les jours à heure fixe) ? | Non en v1 : « au lancement » (RC-15). Plus tard | non |
| La liste à cocher s'applique-t-elle à tout élément ou aux seuls types `action` ? | Aux types `action` d'abord | non |
| Autoriser la modification de `MyWorkPage.tsx` malgré IDENTITE « en développement » ? | Oui pour un seul appel ajouté, sur accord de la coordination | oui |
`peut_demarrer_sans_decision` : **non** (deux décisions bloquantes ; la partie « notification » seule peut démarrer sans la première).

## 8. Dépendances, estimation, risques
- **Dépendances** : aucune de fond ; intégrer `claude/scr-integration` d'abord. Coordonner avec P2-COMM (texte des relances) et la session qui tient `ERGO.mon-travail`.
- **Estimation [H]** : ~600 à 900 lignes dont ~40 % de tests ; 5 à 8 h d'agent Sonnet.
- **Risques** : (a) notification absente sous Windows sans identité d'application (nom d'application/AUMID) — à vérifier sur poste Windows, non vérifiable ici ; (b) Linux sans démon de notification : repli silencieux ; (c) fuite d'information par le texte de notification (traité par la décision 3) ; (d) double rappel si plusieurs fenêtres ou réouverture d'espace (garde par lancement) ; (e) droits : le calcul ne doit porter que sur les projets lisibles, déjà garanti par la lecture de « Mon travail » [V] ; (f) migration du module neuve : la chaîne de migrations est ordonnée (`registry.ts`), à placer en dernier.

## 9. Auto-critique
- *Fidélité RC* : les deux citations sont reprises mot pour mot ; j'ai écarté « Communications » (autre brief). OK.
- *« Manque » réellement absent* : recherches sur le code et sur U ; la branche d'IDENTITE n'existant pas, je n'ai pu rien vérifier de son contenu → noté en [O] ; risque qu'IDENTITE ait un travail non poussé.
- *Corrigé après relecture* : j'avais d'abord pensé envoyer la notification depuis le renderer (API Web) : refusé par `main.ts:190-200` ; la mission passe par le processus principal. J'avais aussi envisagé un champ de méthode : écarté pour ne pas toucher au contrat partagé.
- *Fichiers complets ?* Non garanti : le propriétaire de `main.ts`, `settings.ts`, `ItemEditor.tsx` n'est pas retrouvé dans le registre par mes recherches → [H] ; à confirmer par la procédure de contrôle des chevauchements avant lancement.
- *Mission ≤ 1500 caractères* : la section 5 est dense ; à vérifier au lancement (`wc -m`).
