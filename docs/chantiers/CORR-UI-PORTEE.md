# CORR-UI-PORTEE — Les préférences d'un compte ne sont servies qu'à ce compte (fuite signalée par T9a)

- **Branche** : `claude/corr-ui-portee` (depuis la tête de `claude/scr-integration`, qui contient T9a ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `CORR-UI-PORTEE`.
- **UC** : UC-36 (comptes et droits : une lecture partielle ne révèle rien d'un objet non lu), UC-42 (état servi à un poste qui rejoint). Aucune fonction neuve ; correction de sécurité.
- **Origine** : Demande 11 de `docs/chantiers/T9-PROJETS-FAVORIS-COPIE.md` (lot T9a). Le module `ui` ne déclare aucune portée pour la table `ui_preferences` : l'état initial servi à un poste qui rejoint (et à un compte à lecture partielle) porte les lignes **de tous les comptes**. Depuis T9a, le document `projects` d'un compte y porte des **identifiants** de projet (favoris, récents) qu'un autre compte ne lit peut-être pas. L'écran ne les montre jamais (e2e `t9-marques-comptes-limites`), mais la donnée part. Règle en vigueur (D-60 (14)) : un compte à lecture partielle n'apprend rien d'un objet qu'il ne lit pas. **Décision d'ORCH (D-114), restrictive, réversible** : appliquer la correction la plus sûre.
- **Estimation** : 3 à 6 $ [H]. Un seul lot.

## Constats (relus le 2026-11-02 ; rouvre-les avant de coder)

1. `src/backend/modules/types.ts` (type `TableScope`, commentaire l. 395-411) prévoit déjà ce cas : portée `account` (« préférences de U, R-51 »), `column`, et `noAccountValues` (« par exemple `local`, préférences d'un espace individuel ») : la ligne n'est remise à **aucun** poste et reste gardée au point (MC71-UC-11).
2. `src/backend/modules/sync/scopes.ts` sait juger une ligne de portée `account` (`delivered`, `out-of-scope`, `no-account`) ; `reduced.ts` compte les `no-account`. **Aucun module ne déclare encore de portée `account`** : c'est la première ; vérifie qu'elle est lue partout où les portées le sont (état initial réduit, tirage filtré par compte `authority.ts`, fil des opérations, concordance).
3. `src/backend/modules/ui/index.ts` : `replication: { stationTables: ['ui_station_preferences', 'ui_meta'], uncapturedMethods: ['ui.*'] }`, aucune `tableScopes`. `ui_preferences(account_key, scope, data, rev, updated_at)` ; `account_key` vaut `local` en espace individuel, l'identifiant du compte en équipe.
4. `tests/integration/t9-marques-api.test.ts` contient une **caractérisation** (« `ui_preferences` n'a aucune portée déclarée … servies entières ») qui deviendra fausse : la remplacer par une **garantie**.
5. `ui.adoptTemplate(local)` recopie le document `local` au premier compte d'équipe (assumé par T9a) : ne pas casser ce chemin.

## Mission

**Étape 0** (aucun code) : SHA, lecture des constats, `grep -rn "tableScopes\|scopedTables\|rowVerdict" src` ; relève chaque lecteur des portées et dis au journal s'il traite `account`.

**Étape 1 — essais rouges d'abord** : `tests/integration/corr-ui-portee.test.ts` : en équipe, deux comptes A et B ; A a des favoris (identifiants de projets que B ne lit pas) ; l'état initial servi au poste de B (et l'état réduit d'un compte à lecture partielle) **ne contient aucune ligne `ui_preferences` de A** ; il contient celles de B ; une ligne `local` n'est servie à personne ; le point garde toutes les lignes ; `ui.adoptTemplate(local)` marche toujours. Constate l'essai rouge.

**Étape 2 — correction** : déclarer `tableScopes: { ui_preferences: { kind: 'account', column: 'account_key', noAccountValues: ['local'] } }` dans `src/backend/modules/ui/index.ts` ; corriger tout lecteur de portées qui ne traiterait pas `account` (seulement si l'étape 0 le prouve). Remplacer la caractérisation de `t9-marques-api.test.ts` par la garantie. Essais verts.

**Étape 3 — preuve** : typecheck, lint:boundaries, lint:overlaps, vitest des essais `t9-*`, `corr-ui-portee`, de la synchronisation (`tests/integration/sync*.test.ts`), de l'état réduit et des portées ; e2e `t9-marques-comptes-limites` et les e2e de jonction d'équipe. Journal, limites.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/ui/index.ts` (uniquement la déclaration `tableScopes` ; fichier de U, aucune session ne tourne pour U ; passage accordé le 2026-11-02 par ORCH, annonce au journal de U).
- `src/backend/modules/sync/scopes.ts`, `src/backend/modules/sync/reduced.ts` (uniquement si l'étape 0 prouve qu'un lecteur ignore la portée `account` ; fichiers de SD ; passage accordé le 2026-11-02 par ORCH, annonce au journal de SD).
- `tests/integration/t9-marques-api.test.ts` (uniquement le bloc « état servi : relevé (caractérisation) », remplacé par la garantie ; fichier de T9).
- Nouveau : `tests/integration/corr-ui-portee.test.ts`.
- `docs/chantiers/CORR-UI-PORTEE.md` (cette fiche).

## Journal

(Une ligne par étape.)

2026-11-02 — **Accord d'ORCH avant lancement** (D-114) : annonces P-6 écrites aux journaux de U et de SD ; T9a est intégrée (D-113) : pars de la tête de `claude/scr-integration`. Enchaîne les étapes 0 à 3 SANS demander de validation ; arrête-toi à la fin prouvée et poussée, ou si une décision manque réellement (par exemple si la portée `account` exige de changer une règle de droit : alors arrête-toi et écris la Demande).

## Demandes au coordinateur

## Limites

- Aucune donnée existante n'est modifiée : seule la remise aux postes change. Un poste qui a déjà reçu des lignes d'autres comptes avant la correction les garde jusqu'à sa prochaine jonction : à écrire au journal si c'est le cas.

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Exécute réellement les vérifications. Pousse souvent : la machine peut redémarrer. Restitution : UC, fichiers, commandes et résultats, limites, décisions ouvertes ; jamais « terminé » sans preuve sur le produit assemblé.
