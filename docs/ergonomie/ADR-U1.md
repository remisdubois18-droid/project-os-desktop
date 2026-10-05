# ADR-U1 — Personnalisation de l'interface : préférences par compte, modèles, masquage selon les droits

- Chantier U — Ergonomie (session de lancement LIV-20261005-LANCE-U), branche `claude/chantier-u-ergonomie`, base
  `4b34514`.
- Version 1, 2026-10-05.
- **Statut : étude de conception proposée, non appliquée.** Aucune méthode `ui.*`, aucune migration, aucune
  déclaration de capture ou de réplication n'est écrite avant la relecture de cette étude par la coordination et par
  le chantier K (fiche U, U0).
- Sources : décisions R-50 (`REP-20261005-0900-R-50-choix.md`) et R-51 (`REP-20261005-0945-R-51.md`) ; fiche
  `docs/chantiers/U-ergonomie.md` ; revue du moment A (`docs/chantiers/controle/revues/2026-10-05-moment-A-U.md`) ;
  étude ADR-K11 v4 de K (`docs/chantiers/K-collaboration.md`, §G) ; code lu sur la base (chemins cités).

Légende : **[D]** décision confirmée du propriétaire ; **[H]** interprétation de la coordination, à confirmer ;
**[P]** proposition de cette étude (choix technique réversible, R-42, sauf mention) ; **[V]** fait vérifié dans le
code de la base ; **[O]** point ouvert.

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
| Jamais masqués | liste proposée par la coordination [P], confirmée ici (§9) | R-51, fiche |

L'étude règle : stockage, synchronisation, conflits, modèles, masquage selon les droits, tableaux de bord à une mise
à jour de méthode, évolution des rubriques, ce qui n'est jamais masqué, coût par lot, signatures proposées.

## 2. État actuel [V]

- Menu : liste plate des `WorkspaceSection` triée par `order` (`src/renderer/features/registry.ts:41-43`), rendue par
  `src/renderer/shell/WorkspaceLayout.tsx:88-99` ; entrée « Projets » écrite en dur. Chaque module déclare ses rubriques
  dans son `features/<m>/index.tsx` (18 rubriques, 17 affichées en espace ordinaire). Seule la clé `key` est stable.
- Écran d'arrivée : `Route` `{ kind: 'projects' }` (`shell/navigation.tsx`, `WorkspaceLayout.tsx:15`).
- Tableau de bord d'un projet : composé par la méthode (`MethodDefinition.dashboard`, `src/core/contracts/method.ts:439-467`,
  EC-13) ; encarts `builtin:<clé>`, `module:<clé>`, `view:<vue>` ; absent, tableau de bord par défaut.
- Préférences existantes : `settings.json` du poste, figé en `version: 1`, qui retire les clés inconnues
  (`src/backend/app/settings.ts`) ; profil du poste (`profile.get`). `localStorage` ne sert qu'aux saisies récupérées des
  réunions. Rien n'existe pour des préférences d'interface.
- Auteur d'une écriture : `session.actor` (`src/backend/workspace/session.ts:139`) : compte choisi en mode équipe,
  profil du poste en mode individuel.
- Droits : `access.myPermissions` (toujours permise) rend les capacités effectives du compte courant
  (`src/core/contracts/api/access.ts:143-157`) ; une méthode sans précision au catalogue
  (`src/core/access/catalog.ts`, K) est refusée en mode équipe sauf permission explicite.
- Synchronisation : la capture est **sur déclaration** (`ReplicationDeclaration`, `src/backend/modules/types.ts`) ; une
  table répliquée est aujourd'hui copiée sur **tous** les postes de l'équipe (réplication partielle : R-48, lots L0 à L2
  de K, non construits).
- Module `ui` vide (pré-câblage P-U1) : `src/core/contracts/api/ui.ts`, `src/backend/modules/ui/index.ts`.

## 3. Stockage des préférences [P]

### 3.1 Où

- Dans **l'espace**, base SQLite, tables du module `ui` (migration `ui.0001_preferences`), pour suivre le compte d'un
  poste à l'autre (R-51) et partir avec les sauvegardes de l'espace [H].
- **Pas** dans `settings.json` (propre au poste, schéma figé, ne suivrait pas la personne).
- **Pas** dans `localStorage` (propre au poste et à la fenêtre).

### 3.2 Clé du compte

| Mode | Clé | Raison |
|---|---|---|
| Équipe | identifiant du compte choisi (`session.actor.id`) | la disposition suit le compte, sur tout poste où il est choisi |
| Équipe, aucun compte choisi | aucune : lecture des modèles seulement, écriture refusée (`FORBIDDEN` expliqué) | rien n'appartient à personne |
| Individuel | clé fixe `local` | un espace individuel n'a qu'une personne ; l'identifiant du profil change d'un poste à l'autre, la clé fixe garde la disposition quand l'espace est ouvert ailleurs (clé USB, lecteur réseau) |
| Passage individuel → équipe | lecture : un compte sans disposition propre reçoit la ligne `local` comme point de départ ; sa première écriture crée sa propre ligne ; la ligne `local` est gardée telle quelle | chacun retrouve la disposition de l'espace individuel ; aucune écriture à la lecture ; rien n'est retiré |

La clé n'est **jamais** un paramètre d'appel : le gestionnaire la déduit de la session. Un compte ne lit ni n'écrit la
disposition d'un autre compte par l'API.

### 3.3 Tables proposées

```sql
-- ui.0001_preferences
CREATE TABLE ui_preferences (
  account_key TEXT NOT NULL,          -- identifiant du compte, ou 'local'
  scope       TEXT NOT NULL,          -- 'menu' | 'home' | 'dashboard:<clé de méthode>'
  data        TEXT NOT NULL,          -- document JSON versionné (§3.4)
  rev         INTEGER NOT NULL,       -- révision, +1 à chaque écriture
  updated_at  TEXT NOT NULL,
  PRIMARY KEY (account_key, scope)
);
CREATE TABLE ui_team_templates (
  id          TEXT PRIMARY KEY,       -- UUID v7
  name        TEXT NOT NULL,
  data        TEXT NOT NULL,          -- même document que ui_preferences, toutes portées
  rev         INTEGER NOT NULL,
  published_by TEXT NOT NULL,         -- identifiant du compte
  published_by_name TEXT NOT NULL,
  published_at TEXT NOT NULL,
  retired_at  TEXT,                   -- retiré : plus proposé, jamais effacé des dispositions adoptées
  retired_reason TEXT
);
```

Une ligne par portée (`menu`, `home`, un tableau de bord par clé de méthode) plutôt qu'un seul document : deux postes
qui changent l'un le menu et l'autre « Mon travail » ne se gênent pas (§5).

### 3.4 Document de disposition (forme proposée, `src/core/ui/layout.ts`, validé par zod)

```ts
/** Portée « menu ». */
interface MenuLayout {
  format: 'project-os/ui-menu'; version: 1;
  /** Modèle d'origine : 'essentiel' | 'complet' | `team:<id>` ; information seulement (« Revenir au modèle »). */
  base: string;
  groups: { key: string; label: string; entries: string[] }[]; // clés de rubrique, entrées du shell (§7)
  /** Rubriques retirées du menu par la personne (toujours dans « Toutes les rubriques »). */
  hidden: string[];
  /** Rubriques interdites que la personne a choisi d'afficher quand même (§6). */
  shownDespiteDenied: string[];
  /** Rubriques déjà vues : une clé absente est « nouvelle » (§8). */
  known: string[];
  /** Écran d'arrivée : 'my-work' | 'projects' | clé de rubrique. */
  landing: string;
}
/** Portée « home » (« Mon travail »). */
interface HomeLayout {
  format: 'project-os/ui-home'; version: 1; base: string;
  cards: { key: string; hidden?: boolean; options?: Record<string, string | number | boolean> }[];
}
/** Portée « dashboard:<méthode> » : surcouche du tableau de bord composé par la méthode. */
interface DashboardOverlay {
  format: 'project-os/ui-dashboard'; version: 1;
  methodKey: string;
  /** Version de la méthode vue lors de la dernière personnalisation (pour signaler une mise à jour, §7). */
  seenMethodVersion: string;
  /** Identifiants d'encart : 'builtin:<clé>' | 'module:<clé>' | 'view:<vue>'. */
  order: string[];
  hidden: string[];
  /** Encarts de la méthode connus à la dernière personnalisation. */
  known: string[];
}
```

Bornes : 40 groupes, 200 clés par liste, libellés de 1 à 80 caractères, document de 64 Kio au plus. Une clé inconnue
de l'application est **acceptée et conservée** (rubrique d'une extension désinstallée, d'une version plus récente) :
elle est seulement ignorée à l'affichage (§8). Un format ou une version inconnus sont refusés à l'écriture et ignorés
à la lecture (modèle par défaut affiché, rien n'est effacé).

## 4. Synchronisation [P] (dépend de K)

- **Aujourd'hui** : les tables `ui_preferences` et `ui_team_templates` sont déclarées **répliquées**, les méthodes
  d'écriture `ui.*` **captées**. La disposition d'une personne suit donc son compte sur tous les postes de l'équipe
  (R-51). Conséquence à dire (déjà écrite par la coordination, R-51) : tant que la réplication partielle n'existe pas,
  la disposition de chacun est **présente** sur tous les postes, sans être affichée aux autres ; elle ne contient
  aucune donnée métier (clés de rubrique, ordre, libellés de groupes saisis par la personne).
- **Demain (lot L0 de R-48)** : demande à K d'une portée **« compte »** (une ligne n'est servie qu'aux postes où ce
  compte est inscrit) pour `ui_preferences`, à côté des portées « espace », « projet » et « lien » de l'étude ADR-K11
  (§G, contrat 1). `ui_team_templates` reste en portée « espace ».
- **Mode individuel** : aucun serveur ; les tables sont dans l'espace et dans ses sauvegardes.
- Aucune table propre au poste n'est nécessaire. Option écartée : disposition sur le poste seulement (carte d'entrée,
  point 11), remplacée par R-51.
- Historique : l'écriture d'une préférence personnelle **n'écrit pas** d'événement (le journal resterait lisible) ;
  la capture se déclenche sur les lignes modifiées (`CaptureTransaction.changes`). La publication et le retrait d'un
  modèle d'équipe **écrivent** un événement (genre `ui_template`, libellé « Modèle d'équipe » ajouté à `KIND_LABELS`,
  fichier de U) : c'est un acte visible de toute l'équipe.

## 5. Conflits entre deux postes [P]

- Une ligne par portée réduit les conflits au cas « même compte, même portée, deux postes hors ligne ».
- **Préférences personnelles** : la dernière écriture acceptée par le point gagne (`ui.setPreferences` sans contrôle de
  révision côté point). Raison : c'est la même personne ; une perte d'ordre de menu n'est ni une donnée métier ni une
  décision ; un refus de rejeu bloquerait la file d'opérations du poste pour une préférence. Le poste qui perd affiche,
  à la réception, une notification d'information « Votre disposition du menu a été modifiée sur un autre poste. ».
  Option écartée : fusion champ par champ (coût, résultat imprévisible pour la personne).
- **Modèles d'équipe** : contrôle de révision (`rev`), comme les autres écritures de l'espace : deux responsables qui
  modifient le même modèle, le second reçoit `CONFLICT` et recharge. Le rejeu au point suit la règle générale de K.
- [O] À confirmer par K : qu'une méthode captée sans contrôle de révision est acceptable pour le rejeu au point (même
  forme que les écritures idempotentes « remplacer le document de la portée »).

## 6. Modèles fournis, modèle d'équipe, masquage selon les droits [P]

### 6.1 Modèles fournis

- « Essentiel » et « Complet » sont **dans le code** (`src/core/ui/templates.ts`), pas dans l'espace : ils évoluent
  avec l'application ; une disposition personnelle en reste indépendante (elle ne garde que `base` pour « Revenir au
  modèle »).
- Sans disposition enregistrée, on affiche le modèle fourni par défaut [O] : « Essentiel » pour un nouvel espace ;
  « Complet » pour un espace qui existait avant la mise à jour (personne ne perd ses repères). Choix réversible de la
  coordination ; les essais e2e démarrent en « Complet » (demande de harnais, fiche).
- Contenu proposé (base : §4.2 de l'audit ; libellés actuels des rubriques gardés, aucun renommage) :

| Groupe | Essentiel | Complet |
|---|---|---|
| (haut) | Mon travail, Projets | Mon travail, Projets, Portefeuille |
| Réunions | Réunions (écran transversal, U5) | Réunions, Enregistrements |
| Documents | Modèles de documents | Modèles de documents, Formats pris en charge |
| Équipe | (affiché seulement en espace d'équipe) Membres et rôles | Mise en place de l'équipe, Membres et rôles, Point de synchronisation, Point sur ce poste |
| Réglages | — | Méthodes, Packs d'éléments, Extensions, Connecteurs, Fournisseurs, Import, Sauvegarde et restauration, Journal |
| Autres rubriques | toute clé inconnue | toute clé inconnue |
| (bas, fixe) | Toutes les rubriques, Aide | Toutes les rubriques, Aide |

### 6.2 Modèle d'équipe (« proposer, jamais imposer », R-51)

- Un responsable publie un modèle d'équipe (`ui.publishTeamTemplate`) à partir de sa propre disposition.
- **Droit** : nouvelle capacité « Publier un modèle d'équipe », portée espace, nature écriture, accordée par permission
  explicite (règle par défaut du catalogue, avec libellé et groupe à préciser par K). [O] Proposition à K : l'ajouter
  au préréglage « Administrateur de l'espace ». Ce droit ne donne rien d'autre.
- Chaque personne voit les modèles d'équipe dans « Personnaliser › Partir d'un modèle », à côté d'« Essentiel » et
  « Complet ». **Adopter** recopie le modèle dans sa disposition ; elle la modifie ensuite librement. Une nouvelle
  version du modèle n'écrase **jamais** une disposition : une notification d'information propose « Voir le modèle mis à
  jour ».
- Retrait d'un modèle : il n'est plus proposé ; les dispositions qui en venaient ne changent pas.
- Aucun moyen d'imposer : aucune méthode n'écrit la disposition d'un autre compte (§3.2).

### 6.3 Masquage selon les droits (« masquées par défaut », R-51)

- L'interface lit `access.myPermissions` (portée espace) au changement de compte, de mode ou de droits, comme
  `WorkspaceLayout` relit déjà `access.status`.
- Le modèle de menu de U associe à chaque rubrique connue une **capacité témoin** (méthode de lecture principale de
  l'écran : par exemple `portfolio.overview` pour « Portefeuille », `access.accounts` pour « Membres et rôles »). Ce
  tableau est dans les fichiers de U (`src/renderer/shell/menu/`), il ne crée **aucun droit** et ne lit que des
  capacités existantes.
- Capacité témoin refusée → rubrique absente du menu (sauf `shownDespiteDenied`), présente dans « Toutes les
  rubriques » avec le refus expliqué : « Vous n'avez pas le droit d'utiliser cette rubrique (« <libellé de la
  capacité> »). Demandez-le à un administrateur de l'espace. » et le bouton « L'afficher quand même dans mon menu ».
  Ouvrir la rubrique reste possible : l'écran montre les refus du noyau tels qu'aujourd'hui.
- Rubrique sans capacité témoin (module nouveau, extension) : **jamais masquée** par défaut.
- **Masquer n'est pas une protection** : les droits restent contrôlés par le noyau (`guardApi`, `filterApiResult`) ;
  aucune décision de droit ne dépend de la disposition.
- Mode individuel : rien n'est masqué pour raison de droits.

## 7. Tableaux de bord des projets et mise à jour de méthode [P]

- La personnalisation est une **surcouche par clé de méthode** (`dashboard:<clé>`), pas une copie du tableau de bord :
  la méthode reste la source (EC-13). Elle ne touche ni la définition ni les données.
- Portée : tous les projets de cette méthode, pour ce compte. [O] Une surcouche par projet est possible plus tard
  (coût §11, lot ultérieur) ; non proposée en premier pour garder une seule règle simple.
- Opérations : réordonner, masquer un encart, ré-afficher. On ne peut ajouter qu'un encart que la méthode ou un module
  disponible fournit déjà (aucun encart « inventé », aucune donnée nouvelle).
- **À une mise à jour de méthode** (projet migré vers une autre version) : la surcouche est **gardée**, **adaptée** et
  **signalée**, à l'affichage seulement, sans réécriture automatique :
  - encart connu et toujours présent : ordre et masquage de la personne appliqués ;
  - encart **nouveau** dans la méthode (absent de `known`) : affiché, à sa place dans la méthode, avec la mention
    « Nouveau dans la méthode » jusqu'à la prochaine personnalisation ;
  - encart **retiré** par la méthode : ignoré à l'affichage, gardé dans la surcouche ; le panneau « Personnaliser »
    affiche « 1 encart n'existe plus dans cette version de la méthode » ;
  - `seenMethodVersion` différente de la version du projet : bandeau discret « La méthode a changé depuis votre
    personnalisation : vérifiez votre tableau de bord. », fermé par « Compris » (qui met à jour `seenMethodVersion`).
- Deux projets de la même méthode en versions différentes : la même surcouche s'adapte à chacun.

## 8. Évolution : rubrique nouvelle ou retirée, extension retirée [P]

- **Contrat** : la clé de rubrique (`WorkspaceSection.key`) est l'identifiant stable. Un module n'édite jamais un fichier
  de U pour apparaître dans le menu.
- **Rubrique nouvelle** (clé absente de `known`) : ajoutée au groupe « Autres rubriques » de la disposition, avec la
  mention « Nouveau » ; toujours dans « Toutes les rubriques ». Elle n'est jamais masquée sans action de la personne
  (sauf droits, §6.3).
- **Rubrique retirée ou extension désinstallée** : la clé reste dans la disposition, ignorée à l'affichage ; elle
  revient à sa place si la rubrique revient. Aucun nettoyage automatique ; « Revenir au modèle » repart propre.
- **Entrées du shell** (Mon travail, Projets, Réunions transversal, Toutes les rubriques, Aide) : clés réservées
  `shell:my-work`, `shell:projects`, `shell:meetings`, `shell:all`, `shell:help` [P], demandées à la coordination
  (contrat `features/types.ts`, fiche, demande U-2) pour qu'aucun module ne prenne ces clés.
- **Version du document** : `version: 1` ; une version 2 future est lue par une fonction de conversion dans
  `src/core/ui/` ; une version plus récente que l'application est ignorée en lecture (modèle par défaut affiché) et
  jamais écrasée sans action de la personne.

## 9. Ce qui n'est jamais masqué [P] (liste de la coordination, confirmée)

Ces éléments sont rendus **hors** du modèle personnalisable (zones fixes du cadre de l'espace ou des écrans) ; un essai
unitaire vérifie que le résolveur de disposition ne peut pas les retirer :

1. compte courant, « Choisir mon compte » / « Changer de compte », « Modifier mon nom », « Changer d'espace » ;
2. « Aide » et « Toutes les rubriques » (pied du menu, fixes) ;
3. bandeaux : verrou de l'espace, lecteur réseau, ouverture en cours, saisie récupérée, conflits de synchronisation ;
   « Aucun compte choisi sur ce poste » ;
4. refus expliqués (texte du noyau) ;
5. badges d'état d'une fonction là où elle s'active (R-26) ;
6. accords d'enregistrement (R-31) ;
7. avertissements de contenu actif (R-16) et d'irréversibilité (clôture, suppression, retrait) ;
8. notifications d'erreur (R9 : conservées jusqu'à fermeture) ;
9. panneaux d'extension (`modulePanels`, `meetingPanels`) : sur « Mon travail » comme aujourd'hui sur l'écran Projets ;
   une personne peut les **replier**, jamais les retirer.

## 10. Signatures proposées des méthodes `ui.*` [P]

À écrire dans `src/core/contracts/api/ui.ts` **après** la relecture. Aucune donnée métier, aucune requête
« tous projets », aucun nom `ui.render` ni `ui.panel` (capacités du courtier de N).

```ts
const layoutDoc = UiLayoutDocumentSchema;          // §3.4, src/core/ui/layout.ts
const scope = z.union([z.literal('menu'), z.literal('home'), z.string().regex(/^dashboard:[a-z0-9_.-]{1,80}$/)]);

export const uiParams = {
  /** Préférences du compte courant (toutes portées) ; défauts si rien n'est enregistré. Toujours permise. */
  'ui.getPreferences': noParams,
  /** Remplace le document d'une portée pour le compte courant (dernière écriture gagne, §5). */
  'ui.setPreferences': z.strictObject({ scope, data: layoutDoc }),
  /** Efface une portée du compte courant (retour au modèle), ou repart d'un modèle fourni ou d'équipe. */
  'ui.resetPreferences': z.strictObject({ scope, from: z.union([z.literal('essentiel'), z.literal('complet'), z.string().regex(/^team:/)]).optional() }),
  /** Modèles proposés : fournis (code) et d'équipe non retirés. Toujours permise (présentation seulement). */
  'ui.listTemplates': noParams,
  /** Publie ou met à jour un modèle d'équipe (droit « Publier un modèle d'équipe », §6.2). */
  'ui.publishTeamTemplate': z.strictObject({ id: idSchema.optional(), rev: revSchema.optional(), name: labelSchema, data: UiTemplateDataSchema }),
  /** Retire un modèle d'équipe (même droit) ; les dispositions adoptées ne changent pas. */
  'ui.retireTeamTemplate': z.strictObject({ id: idSchema, rev: revSchema, reason: z.string().trim().max(500).optional() }),
} as const;

export interface UiResults {
  'ui.getPreferences': { accountKey: string | null; entries: { scope: string; data: unknown; rev: number; updatedAt: string }[] };
  'ui.setPreferences': { scope: string; rev: number; updatedAt: string };
  'ui.resetPreferences': { scope: string; rev: number | null };
  'ui.listTemplates': { provided: UiTemplate[]; team: UiTemplate[] };
  'ui.publishTeamTemplate': UiTemplate;
  'ui.retireTeamTemplate': { id: string; retiredAt: string };
}
```

**Précisions d'accès demandées à K** (`src/core/access/catalog.ts`, demande U-1) :

| Méthode | Nature | Portée | Toujours permise | Motif |
|---|---|---|---|---|
| `ui.getPreferences` | lecture | espace | oui | préférences du compte courant seulement, aucune donnée de l'espace |
| `ui.setPreferences` | écriture | espace | oui | n'écrit que la ligne du compte courant ; refusée sans compte choisi |
| `ui.resetPreferences` | écriture | espace | oui | idem |
| `ui.listTemplates` | lecture | espace | oui | modèles de présentation, aucune donnée métier |
| `ui.publishTeamTemplate` | écriture | espace | non | permission explicite « Publier un modèle d'équipe » |
| `ui.retireTeamTemplate` | écriture | espace | non | même permission |

**Déclaration de réplication proposée** (après relecture et après le L0 de K pour la portée « compte ») :

```ts
replication: {
  replicatedTables: ['ui_preferences', 'ui_team_templates'],
  // aucune table propre au poste ; aucune méthode externe ; ui.getPreferences et ui.listTemplates ne sont que des lectures
}
```

## 11. Coût par lot (ordre de grandeur [H], en moments C de la coordination)

| Lot | Contenu | Fichiers (U sauf mention) | Coût |
|---|---|---|---|
| U3-a Contrat et module | schéma `src/core/ui/layout.ts`, modèles fournis, méthodes et gestionnaires `ui.*`, migration `ui.0001`, déclaration de réplication ; essais unitaires et d'intégration (`ui-*.test.ts`) | `src/core/contracts/api/ui.ts`, `src/core/ui/**`, `src/backend/modules/ui/**` ; précisions K | 2–3 |
| U3-b Menu | résolveur de disposition (clés inconnues, retirées, droits), menu groupé, « Toutes les rubriques » avec recherche, « Personnaliser le menu » | `shell/menu/**`, `WorkspaceLayout.tsx`, `styles.css` ; clés réservées (coordination) | 2–3 |
| U3-c Mon travail | écran d'arrivée, cartes (retards, réunions de la semaine, décisions, propositions), personnalisation des cartes ; données par les API existantes | `features/my-work/**` ; requête « tous projets » éventuelle (responsables) | 2–4 |
| U3-d Tableaux de bord | surcouche par méthode, signalement d'une mise à jour | `CockpitView.tsx` | 1–2 |
| U3-e Modèle d'équipe | publication, adoption, retrait ; droit (K) ; libellé du journal | `features/my-work/**` ou `shell/menu/**`, `history/JournalPage.tsx` | 1–2 |
| Portée « compte » | lot L0 de K (réplication partielle) | K | hors U |
| Surcouche par projet | option [O] | `CockpitView.tsx`, `ui.*` | +1 |
| T | e2e de la personnalisation (`ux-*.spec.ts`), harnais en « Complet » | `tests/e2e/ux-*`, harnais (coordination) | compris dans T |

Total U3 : 8 à 14 moments C, hors portée « compte » de K.

## 12. Points ouverts pour la relecture

1. [O] Modèle par défaut : « Essentiel » pour un nouvel espace, « Complet » pour un espace existant (§6.1).
2. [O] Dernière écriture gagne pour les préférences personnelles (§5) : acceptable pour le rejeu au point (K) ?
3. [O] Droit « Publier un modèle d'équipe » : libellé, groupe et préréglage (K).
4. [O] Portée « compte » au lot L0 de R-48 (K).
5. [O] Surcouche des tableaux de bord par méthode d'abord, par projet plus tard (§7).
6. [O] Disposition `local` servie comme point de départ aux comptes sans disposition après le passage en équipe
   (§3.2) : lecture seulement, sans toucher au module `access`.
7. Rien ici n'est une décision métier ; aucun libellé de méthode figée n'est renommé.
