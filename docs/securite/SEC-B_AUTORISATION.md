# SEC-B — Autorisation noyau, comptes/rôles, jetons, sessions, concurrence

> Rapport de l'auditeur SEC-B — lecture seule, aucune exécution. Surface : `src/core/access`, `src/backend/{api,workspace}`, modules access/sync/meetings/recordings/hosting/extensions/providers, `sync-server`, `point-admin`, `app`, `main`, `preload`.

**Verdict** : l'autorisation est décidée côté noyau, pas côté rendu — dispatcher unique (schéma → garde → gestionnaire → filtre), fail-closed. Aucune vulnérabilité démontrée dans cette surface ; les écarts sont un soupçon IPC, deux choix de conception documentés et des suspicions de fuite d'information.

## Soupçons / risques (constats)

| Id | Titre | Sévérité | Type | Emplacement | Propriétaire |
|---|---|---|---|---|---|
| SEC-B-14 | `isTrustedSender` accepte tout `file://` (navigation vers fichier local arbitraire admise → pont complet) — **fusionné avec SEC-A-3** | moyenne | soupçon | `main.ts:37-39,114-117,187-194` | COORD |
| SEC-B-15 | Choix de compte sans authentification : tout utilisateur du profil local peut agir sous un compte actif (écritures jamais émises sans jeton du titulaire ; choix tracé) — **traité CH-96** : code local opt-in par compte ou politique « code exigé » (empreinte scrypt au coffre du poste, temporisation, retrait administrateur tracé) ; résidu : compte gestionnaire et fichiers hors de portée, documentés | moyenne | soupçon traité / limite connue | `access/service.ts`, `access/pin.ts`, guide 13 | CH-96 |
| SEC-B-16 | Jetons de compte **sans expiration** (`expiresAt` absent) — un jeton dérobé reste valide jusqu'à révocation | moyenne | soupçon | `authority.ts:52-63,248-254,1636-1668` | K / décision |
| SEC-B-17 | Journal de synchronisation visible de tout compte du poste — un refus peut nommer un projet invisible du lecteur — **corrigé** (CH-80 filtre par compte ; CH-99 `sync.0015` : filtre par `account_id`, résidu homonymes limité aux lignes anciennes non remplies) | faible | soupçon | `sync/service.ts:3307-3397`, `catalog.ts:522-536` | K |
| SEC-B-18 | Écritures d'opérations planifiées inscrites au nom du compte **choisi** (pas celui de l'opération) — attribution, pas élévation | faible | soupçon | `call-context.ts:131-134`, `session.ts:146-163`, `connectors/service.ts:426-433,1213` | K |

## Défenses démontrées (SEC-B-01..13)

- SEC-B-01 dispatcher unique : garde avant gestionnaire, filtre après, panne=INTERNAL, jamais d'accès par défaut (`api-guard.test.ts`).
- SEC-B-02 défaut refus : compte inactif/absent refusé, portée exigée, `unresolved` → espace, refus sans nom de projet invisible, tracé.
- SEC-B-03 anti-élévation : `assertDelegation`/`assertManageable`, dernier admin non retirable, CONFLICT+transactions.
- SEC-B-04 rejeu sous compte auteur via `AsyncLocalStorage`, base actor inchangé, identifiants imposés + détection de divergence.
- SEC-B-05 écritures de service pour le compte de l'opération (`decideServiceWrite` = même `decide()`) ; courtier : jeton capacité temps constant, accords relus à chaque appel, changement de compte → run arrêtée, réponse unique, journal obligatoire.
- SEC-B-06 jetons : empreinte seule, temps constant, compte relu à chaque requête, pré-vol opération↔nœud↔HLC↔horodatage ±5 min.
- SEC-B-07 filtrage point : instantané réduit, historique filtré, tirage portée∩servie, `served_scope` mémorisée, numéros sautés.
- SEC-B-08 contenus : PUT exige `accountWritesProject`+empreinte ; GET/HEAD `accountReadsProject` ou invité porteur ; 404 avant 410 ; en-tête remises déposant/admin ; octets hors espace.
- SEC-B-09 copies/invités : liste positive, lecture seule, réel prime, jeton titulaire lie la copie.
- SEC-B-10 secrets : coffre lié à l'origine, jamais en clair sans chiffrement, bootstrap `randomBytes(32)` coffre/mémoire, `POS_SYNC_TOKEN` effacé, jamais argv.
- SEC-B-11 verrou point : nonce+pid+battement 0600, arrêt par nonce jamais par signal, `hosting.*` en capacité admin.
- SEC-B-12 Electron : sandbox/isolation, `window.open` refusé, permissions deny-by-default, canal unique + `senderFrame` + zod.
- SEC-B-13 chemins : `realPathOf`, casse Windows, `..x`, sources à portée de leur élément.

## Priorités

1. SEC-B-14 (=A-3) : épingler l'URL de confiance. 2. SEC-B-15/B-16 : acter dette de conception ou planifier auth/expiration (décisions produit). 3. Tests manquants : navigation `file://` arbitraire, fuite journal inter-comptes, attribution connecteur sous autre compte, expiration de jeton si adoptée.

Suites à rejouer : `api-guard`, `access-delegation`, `acces-copies`, `rejeu-auteur-distinct`, `sync-review-m3`, `sync-pull-filtre`, `point-package`, `sync-contenus-point`, `sync-k14-contrat`, `secrets-context`.
