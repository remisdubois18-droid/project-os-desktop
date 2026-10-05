# ADR-U1 — Personnalisation de l'interface : préférences par compte, modèles, masquage selon les droits

- Chantier U — Ergonomie (session `session_01WbM7LBBHw2vnKr7Ap5gqPh`), branche `claude/chantier-u-ergonomie`.
- **Version 2**, 2026-10-05 : réécrite sur les réserves du moment C MC69 (`docs/chantiers/controle/revues/2026-10-05-moment-C-MC69-U.md`,
  MC69-UA-1 à UA-20) et la réponse REP-20261005-1230-U ; alignée sur l'ADR-K11 **version 5**, §4 (portée « par
  compte »). Version 1 : `abcb05f` (même fichier, historique git).
- **Statut : étude de conception proposée, non appliquée.** Aucune méthode `ui.*`, aucune migration, aucune
  déclaration de capture ou de réplication n'est écrite avant la relecture de cette version par la coordination et par
  K (fiche U, U0 ; REP-20261005-1230-U, U-1).
- Sources : décisions R-50 (`REP-20261005-0900-R-50-choix.md`) et R-51 (`REP-20261005-0945-R-51.md`) ; fiche
  `docs/chantiers/U-ergonomie.md` ; revues du moment A et du moment C MC69 ; ADR-K11 v5 (`docs/chantiers/K-collaboration.md`,
  §4 de la v5) ; code lu sur l'assemblage `a5b43a0` (chemins cités).

Légende : **[D]** décision confirmée du propriétaire ; **[H]** interprétation de la coordination, à confirmer ;
**[P]** proposition de cette étude (choix technique réversible, R-42, sauf mention) ; **[C]** choix réversible déjà
pris par la coordination (REP-20261005-1230-U ou suites de MC69) ; **[V]** fait vérifié dans le code ; **[O]** point
ouvert, avec son répondant.

## 0. Changements de la version 2

| Réserve | Changement | Section |
|---|---|---|
| UA-1 portée « compte » de K v5, poste partagé, ligne `local` | règle de remise de K v5 reprise ; limite du poste partagé écrite ; ligne `local` remplacée par une copie explicite vers la ligne du compte, à l'initiative de la personne | §3.2, §4 |
| UA-2 refus du point pour un compte non titulaire du jeton | refus **local** expliqué avant l'envoi, sans opération captée | §4.3 |
| UA-3 notification sans événement, concordance | deux options et une recommandation pour la coordination et K | §4.4 |
| UA-4 identifiant d'encart unique | `view:<vue>#<rang>` | §3.4, §7 |
| UA-5 droit de publier un modèle | nature `admin` demandée à K, groupe fixé par K, aucun préréglage nouveau ; deux capacités | §6.2, §10 |
| UA-6 décision `partial`, aucun compte choisi | `partial` affiche la rubrique ; sans compte, rien n'est masqué | §6.3 |
| UA-7 repli des panneaux | marqué [H] ; `meetingPanels` exclus ; question au propriétaire avec U3 | §9 |
| UA-8 passage de la portée « espace » à « compte » | choix de la coordination [C] écrit | §4.2 |
| UA-9 cycle de vie | section nouvelle | §8 bis |
| UA-10 un seul lot, coût | « intégrés et présentés ensemble » ; coût [P] en cycles, travaux de K et de la coordination listés | §11 |
| UA-11 modèle par défaut | question au propriétaire ; marqueur décrit | §6.1 |
| UA-12 nombre de rubriques | 16 rubriques de modules + « Projets » = 17, toutes affichées | §2 |
| UA-13 libellé du Journal | demande à la coordination (`ACTION_LABELS`) | §4.5 |
| UA-14 contrat | schémas propres au module, résultat typé par portée, portée liée au format, adoption atomique | §10 |
| UA-15, UA-16 vocabulaire | « vue » partout, « encart » partout (`GLOSSAIRE.md` v2) | toute l'étude |
| UA-17 à UA-20 | traités dans `TON.md`, `CHARTE.md` et la fiche | — |

## 1. Ce qui est décidé et ce que l'étude doit régler

| Sujet | Décision | Source |
|---|---|---|
| Personnaliser menu, écran d'arrivée et tableaux de bord | « on propose des templates pré-faits mais on laisse la possibilité de tout personnaliser » [D] | R-50 Q3 |
| Deux modes « Essentiel » et « Complet » | décidé [D] ; ils deviennent deux **modèles de départ** [H] | R-50 Q1, Q3 |
| Écran « Mon travail » à l'ouverture | décidé [D] | R-50 Q2 |
| La disposition suit la personne d'un poste à l'autre | « Me suit partout » [D] ; par le serveur d'équipe ; en espace individuel, dans l'espace [H] | R-51 |
| Modèle d'équipe | « Proposer, jamais imposer » [D] | R-51 |
| Rubriques interdites | « Masquées par défaut », visibles dans « Toutes les rubriques » avec le refus expliqué [D] | R-51 |
| Ordre | menu, « Mon travail » et tableaux de bord **dans le même lot** [D] | R-51 |
| Jamais masqués | liste proposée par la coordination [P], reprise ici (§9) | R-51, fiche |

## 2. État actuel [V]

- Menu : liste plate des `WorkspaceSection` triée par `order` (`src/renderer/features/registry.ts:43-45`), rendue par
  `src/renderer/shell/WorkspaceLayout.tsx` ; « Projets » est écrit en dur. Les modules déclarent **16 rubriques**
  (chacune dans son `features/<m>/index.tsx`) ; avec « Projets », **17 entrées, toutes affichées** (aucun filtre). Seule
  la clé `key` est stable.
- Écran d'arrivée : `Route` `{ kind: 'projects' }` (`shell/navigation.tsx`).
- Tableau de bord d'un projet : composé par la méthode (`MethodDefinition.dashboard`, `src/core/contracts/method.ts:419-442`,
  EC-13) ; encarts `builtin`, `module`, `view`. La validation refuse les doublons `builtin` et `module`, **pas** les
  doublons `view` (`src/core/domain/dashboard.ts:76-80`) : une méthode peut citer deux fois la même vue.
- Préférences existantes : `settings.json` du poste (schéma figé `version: 1`) ; profil du poste. Rien pour
  l'interface.
- Auteur d'une écriture : `session.actor` (`src/backend/workspace/session.ts:139`).
- Notifications de l'interface (`data.changed`) : émises **seulement** par `session.record()` (`session.ts:259-261`,
  `:309-329`) ; une écriture sans événement ne rafraîchit aucun écran.
- Droits : `access.myPermissions` (toujours permise, sans trace) rend pour chaque capacité `always`, `granted`,
  `partial` (« accordée ailleurs seulement ») ou `denied` (`src/core/contracts/api/access.ts:131-157`). Un appel refusé
  est inscrit au Journal (`access/service.ts:401-433`).
- Synchronisation : capture **sur déclaration** (`ReplicationDeclaration`, `src/backend/modules/types.ts`) ; le point
  refuse une opération dont l'auteur n'est pas le compte titulaire du jeton du poste
  (`src/backend/sync-server/authority.ts:589-595`) ; la concordance compare l'empreinte de **toutes** les tables
  répliquées (`sync/concordance.ts:20-33`). Réplication partielle (portées projet, lien, compte) : ADR-K11, non
  construite.
- Export : `backup.exportData` exporte toutes les tables (`backup/export.ts:38-44`).
- Module `ui` vide (pré-câblage P-U1).

## 3. Stockage des préférences [P]

### 3.1 Où

Dans **l'espace**, tables du module `ui` (migration `ui.0001_preferences`), pour suivre le compte (R-51) et partir avec
les sauvegardes [H]. Ni `settings.json` (propre au poste, schéma figé), ni `localStorage`.

### 3.2 Clé du compte

| Mode | Clé | Raison |
|---|---|---|
| Équipe, compte choisi | identifiant du compte (`session.actor.id`) | la disposition suit le compte (§4 pour la remise aux postes) |
| Équipe, aucun compte choisi | aucune : modèle par défaut affiché, rien n'est enregistré, écriture refusée localement (« Choisissez votre compte pour enregistrer votre disposition. ») | rien n'appartient à personne ; aucun appel refusé n'est inscrit |
| Individuel | clé fixe `local` | un espace individuel n'a qu'une personne ; l'identifiant du profil change d'un poste à l'autre |
| Passage individuel → équipe | la ligne `local` reste dans l'espace ; elle n'est **pas** remise par la portée « compte » (elle n'appartient à aucun compte, MC69-UA-1). « Personnaliser » propose une fois, à chaque compte qui n'a pas de disposition : « Reprendre la disposition de l'espace individuel » ; l'action copie le document `local` dans la ligne du compte (écriture ordinaire du compte courant) | aucune écriture à la lecture ; aucune ligne sans compte à répliquer ; rien n'est retiré |

La clé n'est **jamais** un paramètre d'appel : le gestionnaire la déduit de la session. Aucune méthode ne lit ni
n'écrit la disposition d'un autre compte.

### 3.3 Tables proposées

```sql
-- ui.0001_preferences
CREATE TABLE ui_preferences (
  account_key TEXT NOT NULL,           -- identifiant du compte, ou 'local' (espace individuel) ; colonne de compte (portée « compte », K v5 §4)
  scope       TEXT NOT NULL,           -- 'menu' | 'home' | 'dashboard:<clé de méthode>'
  data        TEXT NOT NULL,           -- document JSON versionné (§3.4)
  rev         INTEGER NOT NULL,
  updated_at  TEXT NOT NULL,
  PRIMARY KEY (account_key, scope)
);
CREATE TABLE ui_team_templates (       -- portée « espace »
  id TEXT PRIMARY KEY, name TEXT NOT NULL, data TEXT NOT NULL, rev INTEGER NOT NULL,
  published_by TEXT NOT NULL, published_by_name TEXT NOT NULL, published_at TEXT NOT NULL,
  retired_at TEXT, retired_reason TEXT
);
CREATE TABLE ui_meta (                 -- table propre au module, une ligne : modèle par défaut de l'espace (§6.1)
  key TEXT PRIMARY KEY, value TEXT NOT NULL
);
```

Une ligne par portée : deux postes qui changent l'un le menu et l'autre « Mon travail » ne se gênent pas (§5).

### 3.4 Document de disposition (forme proposée, `src/core/ui/layout.ts`, validé par zod)

```ts
/** Portée « menu ». */
interface MenuLayout {
  format: 'project-os/ui-menu'; version: 1;
  base: string;                         // 'essentiel' | 'complet' | `team:<id>` ; information (« Revenir au modèle »)
  groups: { key: string; label: string; entries: string[] }[];   // clés de rubrique et clés réservées du shell (§8)
  hidden: string[];                     // retirées du menu par la personne (toujours dans « Toutes les rubriques »)
  shownDespiteDenied: string[];         // rubriques refusées affichées quand même (§6.3)
  known: string[];                      // rubriques déjà vues : une clé absente est « nouvelle » (§8)
  landing: string;                      // 'shell:my-work' | 'shell:projects' | clé de rubrique
}
/** Portée « home » (« Mon travail »). */
interface HomeLayout {
  format: 'project-os/ui-home'; version: 1; base: string;
  encarts: { key: string; hidden?: boolean; options?: Record<string, string | number | boolean> }[];
}
/** Portée « dashboard:<méthode> » : surcouche du tableau de bord composé par la méthode. */
interface DashboardOverlay {
  format: 'project-os/ui-dashboard'; version: 1;
  methodKey: string;
  seenMethodVersion: string;            // version vue à la dernière personnalisation (§7)
  order: string[];                      // identifiants d'encart (ci-dessous)
  hidden: string[];
  known: string[];
}
```

**Identifiant d'encart** (MC69-UA-4) : `builtin:<clé>`, `module:<clé>`, et `view:<vue>#<rang>`, où `<rang>` est le
numéro (à partir de 1) de cette vue parmi les encarts `view` de la même vue dans le tableau de bord de la méthode. Un
doublon de vue reçoit donc deux identifiants distincts. Si une nouvelle version de la méthode change l'ordre de deux
encarts de la même vue, la surcouche suit le rang (limite écrite, signalée comme une mise à jour, §7). Option
présentée à la coordination : interdire le doublon `view` à la validation des méthodes (fichier de la coordination) ;
l'identifiant avec rang reste valable dans les deux cas.

**Portée liée au format** (UA-14) : `menu` n'accepte que `project-os/ui-menu`, `home` que `project-os/ui-home`,
`dashboard:<m>` que `project-os/ui-dashboard` avec `methodKey = m` ; tout autre couple est refusé (`VALIDATION`).

Bornes : 40 groupes, 200 clés par liste, libellés de 1 à 80 caractères, document de 64 Kio au plus. Une clé inconnue de
l'application est acceptée et conservée (rubrique d'une extension désinstallée) et ignorée à l'affichage (§8). Un
format ou une version inconnus sont refusés à l'écriture et ignorés à la lecture (modèle par défaut affiché, rien
n'est effacé).

## 4. Synchronisation [P] (dépend de K)

### 4.1 Portée « compte » (ADR-K11 v5 §4, MC69-UA-1)

La règle de K v5 est reprise telle quelle :
- `ui_preferences` est déclarée de portée « compte », colonne de compte `account_key` ;
- une opération qui écrit une ligne du compte X n'est **remise qu'aux postes dont le compte qui synchronise est X**, et
  toujours gardée au point ; l'état initial et l'état réduit ne contiennent que les lignes du compte du poste ;
- `ui_team_templates` est de portée « espace » ;
- `ui_meta` : portée « espace » (même valeur partout).

**Limite écrite, dite au propriétaire [C]** (suite MC69-K-6) : sur un **poste partagé**, la disposition d'une personne
qui n'est pas le compte qui synchronise ce poste ne la suit pas sur ce poste ; elle y voit le modèle par défaut ou sa
disposition locale à ce poste (§4.3). Un changement du compte qui synchronise le poste est un changement de portée
(réalignement, §B de l'ADR-K11 v4).

La ligne `local` n'appartient à aucun compte : elle n'est jamais remise par la portée « compte » (§3.2).

### 4.2 Avant le lot L0 de K : portée « espace » puis passage à « compte » [C] (MC69-UA-8)

Choix de la coordination, fidèle à ce qui a été dit au propriétaire avec R-51 : les tables de U sont **répliquées dès
U3 avec la portée de l'espace** (la disposition suit la personne ; elle est présente sur les autres postes sans y être
affichée) ; elles **passent à la portée « compte » au lot L0** de K ; le **retrait des copies devenues hors portée**
suit le réalignement de K (lots L1, L2). K le confirme au moment A de R-48. Conséquence pour U : la déclaration de U3
porte la portée espace ; un changement de déclaration au moment de L0, sans migration de données (les lignes restent
les mêmes), relève du lot L0.

### 4.3 Poste dont le jeton appartient à un autre compte (MC69-UA-2)

Le point refuse une opération dont l'auteur n'est pas le titulaire du jeton du poste. Pour qu'aucune opération
refusée n'entre dans la file :
- **avant** d'envoyer `ui.setPreferences`, l'interface vérifie que l'espace est d'équipe et synchronisé et que le compte
  courant est le compte qui synchronise ce poste (lecture sans trace : état de la synchronisation, méthode de K) ;
- si ce n'est pas le cas, rien n'est enregistré dans l'espace ; la personne voit « Votre disposition ne peut être
  enregistrée que sur un poste synchronisé avec votre compte. Elle est gardée sur ce poste seulement. » et la
  disposition est gardée dans une **table propre au poste** `ui_station_preferences` (déclarée dans `stationTables`,
  méthode `ui.setStationPreferences` déclarée dans `uncapturedMethods`), jamais envoyée ;
- le gestionnaire refuse aussi `ui.setPreferences` dans ce cas (`FORBIDDEN` expliqué), pour qu'un appel direct ne
  produise pas d'opération refusée par le point.

[O] À confirmer par K : la méthode de lecture du compte qui synchronise le poste (existante ou à ajouter au catalogue
en `always`).

### 4.4 Notification sans événement et concordance (MC69-UA-3) — choix pour la coordination et K

(i) **Rafraîchissement** : une préférence enregistrée sans événement n'émet aucune notification ; l'écran ne se
rafraîchit pas à la réception d'une opération venue d'un autre poste.
- **Option A (recommandée)** : ajout au contrat de session (coordination, TECH.capture-operations) d'une notification
  sans événement (`session.notify([{ entityKind: 'ui_preference', entityId: scope, projectId: null }])`), émise par
  le gestionnaire et au rejeu. Le Journal reste lisible.
- **Option B** : un événement de genre `ui_preference` à chaque écriture, rangé par défaut hors de l'affichage du
  Journal (filtre de U dans `JournalPage.tsx`) ; plus simple, mais le Journal grossit et l'historique est répliqué.
- La notification « Votre disposition du menu a été modifiée sur un autre poste » dépend de l'option retenue (A : à la
  notification reçue au rejeu ; B : à l'événement).

(ii) **Concordance** : un changement de disposition entre l'état initial et l'inscription au point fait refuser
l'inscription (empreinte différente de `ui_preferences`). Demande à K (L0) : traiter les tables de portée « compte »
par portée dans la concordance (ne comparer que les lignes du compte du poste), ou les exclure de la comparaison de
l'inscription. En attendant L0 (portée espace, §4.2), la limite est écrite : modifier sa disposition pendant
l'inscription d'un poste peut faire refuser cette inscription, qu'on relance.

### 4.5 Journal

- Préférences personnelles : aucun événement (option A) ou événement masqué par défaut (option B).
- Publication et retrait d'un modèle d'équipe : un événement (genre `ui_template`) ; libellé du genre dans
  `KIND_LABELS` (`history/JournalPage.tsx`, fichier de U) ; **libellés des actions** `ui.template.published` et
  `ui.template.retired` dans `src/core/journal/action-labels.ts` : **demande à la coordination** (MC69-UA-13).

## 5. Conflits entre deux postes du même compte [P]

- Une ligne par portée réduit les conflits au cas « même compte, même portée, deux postes hors ligne ».
- **Préférences personnelles** : la dernière écriture acceptée par le point gagne (pas de contrôle de révision au
  point). Raison : même personne ; aucune donnée métier ; un refus de rejeu bloquerait la file d'opérations du poste.
  Le poste qui perd est prévenu selon §4.4. Forme exacte relue par K (règles C4, ADR-K9), conformément à la v5 §4.
- **Modèles d'équipe** : contrôle de révision (`rev`) ; le second responsable reçoit `CONFLICT` et recharge.

## 6. Modèles fournis, modèle d'équipe, masquage selon les droits [P]

### 6.1 Modèles fournis et modèle par défaut

- « Essentiel » et « Complet » sont **dans le code** (`src/core/ui/templates.ts`) : ils évoluent avec l'application ;
  une disposition personnelle n'en garde que `base`.
- **Modèle par défaut (question au propriétaire, présentée avec U3, MC69-UA-11)** : la réponse à Q1 ne désigne aucun
  défaut. Proposition : « Essentiel » pour un nouvel espace, « Complet » pour un espace qui existait avant la mise à
  jour (personne ne perd ses repères) ; autre choix possible : « Complet » partout.
- **Marqueur** : la migration `ui.0001` écrit dans `ui_meta` la ligne `default_model`, `complet` si l'espace contient
  déjà au moins un projet au moment où la migration s'applique (lecture seule de la table `projects` du noyau, tolérée
  par A-3), `essentiel` sinon. La valeur ne change plus ensuite (ligne répliquée en portée espace).
- Les essais e2e démarrent en « Complet » (variable lue par le processus principal, décidée au moment B du lot T,
  REP U-3).
- Contenu proposé (libellés actuels des rubriques gardés, aucun renommage) :

| Groupe | Essentiel | Complet |
|---|---|---|
| (haut) | Mon travail, Projets | Mon travail, Projets, Portefeuille |
| Réunions | Réunions (rubrique transversale, U5) | Réunions, Enregistrements |
| Documents | Modèles de documents | Modèles de documents, Formats pris en charge |
| Équipe | (espace d'équipe seulement) Membres et rôles | Mise en place de l'équipe, Membres et rôles, Point de synchronisation, Point sur ce poste |
| Réglages | — | Méthodes, Packs d'éléments, Extensions, Connecteurs, Fournisseurs, Import, Sauvegarde et restauration, Journal |
| Autres rubriques | toute clé inconnue | toute clé inconnue |
| (bas, fixe) | Toutes les rubriques, Aide | Toutes les rubriques, Aide |

### 6.2 Modèle d'équipe (« proposer, jamais imposer », R-51)

- Un responsable publie un modèle d'équipe (`ui.publishTeamTemplate`) à partir de sa disposition.
- **Droit (MC69-UA-5)** : deux capacités, `ui.publishTeamTemplate` et `ui.retireTeamTemplate`, demandées à K en nature
  **`admin`** (accordées seulement par une permission explicite ou « toutes les capacités ») ; **groupe fixé par K** ;
  **aucun préréglage nouveau** (le préréglage « Administrateur » les a déjà, comme toutes les capacités). Option de
  repli si K préfère : règle par défaut du catalogue (sans précision).
- Chaque personne voit les modèles d'équipe dans « Personnaliser › Partir d'un modèle ». **Adopter** recopie le modèle
  dans sa disposition, toutes portées en **un seul appel** (`ui.adoptTemplate`, §10) ; elle la modifie ensuite
  librement. Une nouvelle version du modèle n'écrase jamais une disposition : une notification d'information propose
  « Voir le modèle mis à jour ».
- Retrait d'un modèle : il n'est plus proposé ; les dispositions qui en venaient ne changent pas.
- Aucun moyen d'imposer : aucune méthode n'écrit la disposition d'un autre compte (§3.2).

### 6.3 Masquage selon les droits (« masquées par défaut », R-51)

- L'interface lit `access.myPermissions` (portée espace) au changement de compte, de mode ou de droits.
- Le modèle de menu de U associe à chaque rubrique connue une **capacité témoin** (méthode de lecture principale de
  l'écran). Le tableau est dans les fichiers de U (`src/renderer/shell/menu/`) ; il ne crée aucun droit.
- Décision de la capacité témoin (MC69-UA-6) :
  - `always` ou `granted` : rubrique affichée ;
  - **`partial`** (accordée sur certains projets seulement) : **rubrique affichée** (elle peut servir pour ces projets) ;
  - `denied` : rubrique absente du menu (sauf `shownDespiteDenied`), présente dans « Toutes les rubriques » avec le
    refus expliqué : « Vous n'avez pas le droit d'utiliser cette rubrique (« <libellé de la capacité> »). Demandez-le à
    un administrateur de l'espace. » et le bouton « L'afficher quand même dans mon menu ».
- **Aucun compte choisi** (espace d'équipe) : **rien n'est masqué** (tout serait refusé, un menu vide n'aiderait
  personne) ; le bandeau « Aucun compte choisi sur ce poste » et « Choisir mon compte » restent en tête.
- Rubrique sans capacité témoin (module nouveau, extension) : jamais masquée par défaut.
- **Masquer n'est pas une protection** : le noyau contrôle chaque appel ; aucune décision de droit ne dépend de la
  disposition.
- Espace individuel : rien n'est masqué pour raison de droits.

## 7. Tableaux de bord des projets et mise à jour de méthode [P]

- Surcouche **par clé de méthode** (`dashboard:<clé>`), jamais une copie : la méthode reste la source (EC-13).
- Portée : tous les projets de cette méthode, pour ce compte. [O] Surcouche par projet plus tard (coût §11).
- Opérations : réordonner, masquer, ré-afficher un encart que la méthode ou un module disponible fournit ; aucun encart
  « inventé », aucune donnée nouvelle.
- **À une mise à jour de méthode** : surcouche **gardée**, **adaptée** et **signalée**, à l'affichage seulement :
  - encart connu et toujours présent : ordre et masquage appliqués ;
  - encart **nouveau** (absent de `known`) : affiché à sa place dans la méthode, mention « Nouveau dans la méthode »
    jusqu'à la prochaine personnalisation ;
  - encart **retiré** : ignoré, gardé dans la surcouche ; « Personnaliser » affiche « 1 encart n'existe plus dans cette
    version de la méthode » ;
  - `seenMethodVersion` différente : bandeau « La méthode a changé depuis votre personnalisation : vérifiez votre tableau
    de bord. », fermé par « Compris ».

## 8. Évolution : rubrique nouvelle ou retirée, extension retirée [P]

- La clé de rubrique (`WorkspaceSection.key`) est l'identifiant stable ; un module n'édite jamais un fichier de U.
- **Rubrique nouvelle** (absente de `known`) : groupe « Autres rubriques », mention « Nouveau » ; toujours dans « Toutes
  les rubriques » ; jamais masquée sans action de la personne (sauf droits, §6.3).
- **Rubrique retirée, extension désinstallée** : clé gardée, ignorée à l'affichage, revient à sa place.
- **Clés réservées du shell** : `shell:my-work`, `shell:projects`, `shell:meetings`, `shell:all`, `shell:help`, et les
  clés d'onglet `sheet` et `history` de l'écran du projet : réservées par un commentaire de la coordination dans
  `features/types.ts`, essai dans les fichiers de U qui lit `workspaceSections()` (REP U-2).
- **Version du document** : conversion des versions antérieures dans `src/core/ui/` ; une version plus récente que
  l'application est ignorée en lecture et jamais écrasée sans action de la personne.

## 8 bis. Cycle de vie (MC69-UA-9)

| Événement | Effet sur les préférences |
|---|---|
| Retour en espace individuel (`access.disableTeam`) | lignes des comptes gardées, non affichées ; la clé redevient `local` (sa ligne, si elle existe, ou le modèle par défaut) ; « Reprendre la disposition de mon compte » proposé une fois (copie vers `local`) |
| Compte désactivé (`access.updateAccount { active: false }`) | ligne gardée, plus servie ; réactivation : elle revient |
| Compte supprimé | sans objet aujourd'hui (aucune suppression de compte dans le contrat d'accès) ; si elle apparaît, ses lignes seront retirées par le même lot |
| Export (`backup.exportData`) | toutes les tables sont exportées, donc les dispositions de tous les comptes : elles ne contiennent aucune donnée métier (clés de rubrique, ordre, libellés de groupes saisis par chacun). [O] Demande à la coordination : exclure de l'export les lignes `ui_preferences` des autres comptes, ou écrire la limite |
| Sauvegarde et restauration | restaurées telles quelles, avec l'espace |
| Modèle d'équipe retiré | §6.2 |

## 9. Ce qui n'est jamais masqué [P] (liste de la coordination, reprise)

Rendus **hors** du modèle personnalisable (zones fixes) ; un essai unitaire vérifie que le résolveur de disposition ne
peut pas les retirer :

1. compte courant, « Choisir mon compte » / « Changer de compte », « Modifier mon nom », « Changer d'espace » ;
2. « Aide » et « Toutes les rubriques » ;
3. bandeaux : verrou, lecteur réseau, ouverture en cours, saisie récupérée, conflits de synchronisation ; « Aucun compte
   choisi sur ce poste » ;
4. refus expliqués ;
5. badges d'état d'une fonction là où elle s'active (R-26), avec trois états distincts (« conçu », « testé sur serveur
   simulé », « non vérifié sous Windows ») ;
6. accords d'enregistrement (R-31) ;
7. avertissements de contenu actif (R-16) et d'irréversibilité ;
8. notifications d'erreur ;
9. panneaux d'extension : `modulePanels` sur « Mon travail » comme aujourd'hui sur l'écran « Projets ». **[H]** une
   personne peut replier un `modulePanel` (son titre reste visible), jamais le retirer ; **les `meetingPanels` ne se
   replient pas** (le panneau d'enregistrement porte l'état des accords R-31, point 6). Interprétation à présenter au
   propriétaire avec U3 (MC69-UA-7) ;
10. à venir avec R-48 (L4, L5) : mentions « lecture seule » et « invité ».

## 10. Signatures proposées des méthodes `ui.*` [P]

À écrire dans `src/core/contracts/api/ui.ts` **après** la relecture. Aucune donnée métier, aucune requête « tous
projets », aucun nom `ui.render` ni `ui.panel`. Schémas propres au module (UA-14) : `uiLabel`
(`z.string().trim().min(1).max(80)`), `uiScope`, documents typés par portée.

```ts
const uiLabel = z.string().trim().min(1).max(80);
const uiScope = z.union([z.literal('menu'), z.literal('home'), z.string().regex(/^dashboard:[a-z0-9_.-]{1,80}$/)]);
const uiDocument = z.discriminatedUnion('format', [MenuLayoutSchema, HomeLayoutSchema, DashboardOverlaySchema]); // §3.4

export const uiParams = {
  /** Préférences du compte courant, toutes portées ; défauts si rien n'est enregistré. */
  'ui.getPreferences': noParams,
  /** Remplace le document d'une portée du compte courant ; couple portée/format contrôlé (§3.4). */
  'ui.setPreferences': z.strictObject({ scope: uiScope, data: uiDocument }),
  /** Efface une portée du compte courant (retour au modèle). */
  'ui.resetPreferences': z.strictObject({ scope: uiScope }),
  /** Adopte un modèle (fourni ou d'équipe), toutes portées, en une seule transaction ; ou reprend la ligne `local` (§3.2). */
  'ui.adoptTemplate': z.strictObject({ from: z.union([z.literal('essentiel'), z.literal('complet'), z.literal('local'), z.string().regex(/^team:[0-9a-f-]{36}$/)]) }),
  /** Modèles proposés : fournis (code) et d'équipe non retirés ; modèle par défaut de l'espace. */
  'ui.listTemplates': noParams,
  /** Disposition gardée sur ce poste seulement (§4.3) : jamais captée. */
  'ui.setStationPreferences': z.strictObject({ scope: uiScope, data: uiDocument }),
  /** Publie ou met à jour un modèle d'équipe (capacité `admin`, §6.2). */
  'ui.publishTeamTemplate': z.strictObject({ id: idSchema.optional(), rev: revSchema.optional(), name: uiLabel, data: UiTemplateDataSchema }),
  /** Retire un modèle d'équipe (capacité `admin`) ; les dispositions adoptées ne changent pas. */
  'ui.retireTeamTemplate': z.strictObject({ id: idSchema, rev: revSchema, reason: z.string().trim().max(500).optional() }),
} as const;

export type UiPreferenceEntry =
  | { scope: 'menu'; data: MenuLayout; rev: number; updatedAt: string }
  | { scope: 'home'; data: HomeLayout; rev: number; updatedAt: string }
  | { scope: `dashboard:${string}`; data: DashboardOverlay; rev: number; updatedAt: string };

export interface UiResults {
  'ui.getPreferences': { accountKey: string | null; savedOn: 'workspace' | 'station' | null; entries: UiPreferenceEntry[]; localAvailable: boolean };
  'ui.setPreferences': { scope: string; rev: number; updatedAt: string };
  'ui.resetPreferences': { scope: string };
  'ui.adoptTemplate': { entries: UiPreferenceEntry[] };
  'ui.listTemplates': { defaultModel: 'essentiel' | 'complet'; provided: UiTemplate[]; team: UiTemplate[] };
  'ui.setStationPreferences': { scope: string; updatedAt: string };
  'ui.publishTeamTemplate': UiTemplate;
  'ui.retireTeamTemplate': { id: string; retiredAt: string };
}
```

**Précisions d'accès demandées à K** (`src/core/access/catalog.ts`) :

| Méthode | Nature | Toujours permise | Motif |
|---|---|---|---|
| `ui.getPreferences`, `ui.listTemplates` | lecture | oui | préférences du compte courant et modèles de présentation, aucune donnée métier |
| `ui.setPreferences`, `ui.resetPreferences`, `ui.adoptTemplate` | écriture | oui (comme `access.selectAccount`) | n'écrivent que la ligne du compte courant ; refusées localement sans compte choisi ou sur un poste d'un autre compte (§4.3) |
| `ui.setStationPreferences` | écriture | oui | propre au poste, jamais captée |
| `ui.publishTeamTemplate`, `ui.retireTeamTemplate` | `admin` | non | deux capacités distinctes ; groupe fixé par K ; aucun préréglage nouveau |

**Déclaration de réplication proposée** (U3, portée espace ; portée compte au lot L0, §4.2) :

```ts
replication: {
  replicatedTables: ['ui_preferences', 'ui_team_templates', 'ui_meta'],
  stationTables: ['ui_station_preferences'],
  uncapturedMethods: ['ui.setStationPreferences'],
}
```

## 11. Coût (ordre de grandeur [P], en cycles)

U3 est **construit, intégré et présenté en un seul lot** (R-51 : menu, « Mon travail » et tableaux de bord ensemble) ;
les étapes ci-dessous sont l'ordre de travail interne, pas des livraisons séparées.

| Étape | Contenu | Fichiers (U sauf mention) | Coût U |
|---|---|---|---|
| a | schémas, modèles fournis, méthodes et gestionnaires `ui.*`, migration `ui.0001`, déclaration ; essais | `src/core/contracts/api/ui.ts`, `src/core/ui/**`, `src/backend/modules/ui/**` | 2–3 |
| b | résolveur de disposition (clés inconnues, droits, jamais masqués), menu groupé, « Toutes les rubriques », « Personnaliser le menu » | `shell/menu/**`, `WorkspaceLayout.tsx`, `styles.css` | 2–3 |
| c | « Mon travail » et ses encarts personnalisables (API par projet, REP U-10) | `features/my-work/**` | 2–4 |
| d | surcouche des tableaux de bord | `CockpitView.tsx` | 1–2 |
| e | modèle d'équipe, adoption, Journal | `shell/menu/**`, `history/JournalPage.tsx` | 1–2 |
| — | essais e2e de la personnalisation | `tests/e2e/ux-*` | compris |

Total U : **8 à 14 cycles**. **Travaux d'autres responsables, non chiffrés ici** :
- K : précisions du catalogue ; portée « compte », concordance par portée et réalignement (lots L0 à L2) ; lecture du
  compte qui synchronise le poste (§4.3) ; forme des conflits (§5) ;
- coordination : notification sans événement (§4.4, option A) ; libellés d'action du Journal (§4.5) ; clés réservées
  et `openSection` (REP U-2, U-3) ; export (§8 bis) ; doublons `view` (option, §3.4).

## 12. Points ouverts pour la relecture

1. [O, propriétaire, avec U3] modèle par défaut (§6.1) ; repli des `modulePanels` (§9, point 9).
2. [O, coordination et K] notification sans événement, option A ou B ; concordance (§4.4).
3. [O, K] lecture du compte qui synchronise le poste ; table propre au poste pour la disposition (§4.3) ; forme des
   conflits (§5) ; nature `admin` et groupe (§6.2).
4. [O, coordination] libellés d'action du Journal (§4.5) ; export (§8 bis) ; doublons `view` (§3.4).
5. [O] surcouche des tableaux de bord par projet, plus tard (§7).
6. Rien ici n'est une décision métier ; aucun libellé de méthode figée n'est renommé.
