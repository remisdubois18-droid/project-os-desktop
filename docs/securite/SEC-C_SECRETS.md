# SEC-C — Coffre de secrets, fuites (journaux, erreurs, exports, presse-papiers, IPC)

> Rapport de l'auditeur SEC-C — lecture seule. Jamais de secret réel reproduit.

## Constats

| Id | Titre | Sévérité | Type | Emplacement | Propriétaire |
|---|---|---|---|---|---|
| SEC-C-1 | `sync_ops` conserve le texte intégral des envois IA (`providers.run`/`preview` non captés → `params` complet) — persiste en clair, voyage dans l'export et la `.posbackup` ; contourne le choix `provider_runs` (empreinte seule) | moyenne | démontrée | `sync/service.ts:1036-1050`, `capture.ts:91`, `providers.ts:113-132`, `session.ts:239-247` | COORD/K |
| SEC-C-2 | Export JSON « toutes les données » inclut toutes les tables de poste (`sync_ops`, `sync_*`, `provider_*`, `connector_*`, `recording_*`, `extension_*`, `hosting_*`) — diagnostics/chemins/destinataires dans un fichier portable ; l'anonymisation n'y retire rien | moyenne | démontrée | `backup/export.ts:40-59,93,129` | COORD |
| SEC-C-3 | Secrets <4 caractères acceptés (`setKey min(1)`) mais jamais masqués par `scrubSecrets` (≥4) | faible | démontrée | `transport.ts:145`, `providers.ts:103` | M |
| SEC-C-4 | `.posbackup` embarque le journal de poste complet (`sync_ops`, `connector_mail_sends`, `recording_share_contents` BLOB, `extension_calls`) ; le coffre n'y est pas — non documenté comme tel | faible | démontrée | `backup/archive.ts:199-232,277-280` | K |
| SEC-C-5 | `details.message` IPC peut renvoyer des messages natifs (chemins absolus) au rendu | faible | soupçon | `dispatcher.ts:27-36,250-280` | COORD |
| SEC-C-6 | Jetons « affichés une fois » retenus dans l'état React tant que la page vit | faible | soupçon | `HostingPage.tsx:62-74,148,269` | COORD |
| SEC-C-7 | Mode `0o600` de `secrets.json` sans effet sous Windows (protection = héritage du profil) | info | soupçon | `app/secrets.ts` | K |
| SEC-C-8 | Anonymisation ne masque pas un secret placé par erreur dans un champ d'espace | info | limite documentée | `anonymize.ts:257-265` | COORD |

## Défenses démontrées

- Coffre du poste (CH-87, décision propriétaire) : trousseau `safeStorage` quand il existe ; **coffre applicatif** `.posvault` (POSENC `kind: 'vault'`, mot de passe seul en mémoire, erreur normalisée sans oracle, `docs/formats/POSVAULT.md`) créé, déclaré ou incorporé par l'utilisateur — changement de coffre en session (`VaultManager` + `DelegatingSecretStore`, les vues scoppées suivent) ; coffre verrouillé → erreur dédiée `details.vaultLocked` et déverrouillage paresseux, jamais de repli ; sans coffre utilisable, écritures refusées et sauvegarde automatique en échec `details.vaultRequired` ; clair seulement sous **acceptation tracée** (`vault.json` 0o600 + journal `security.vault.*`, révocable avec migration ou suppression des secrets gardés en clair). Prouvé : `appvault.test.ts`, `vault-manager.test.ts`, `vault.test.ts`, `vault-deverrouillage.test.ts`.
- Coffre chiffré `safeStorage` hors espace ; refus d'écrire sans chiffrement réel et des backends `basic_text` ; tmp+rename 0600 ; corrompu → erreur jamais écrasé ; `scopedSecrets` inter-modules (prouvé `secrets-context.test.ts`).
- Paramètres à secret jamais captés : `SECRET_METHOD_PATTERNS`+`SECRET_PARAM` → `PARAMS_WITHHELD` → `sync_ops.params=NULL` ; méthodes de poste supprimées de `sync_ops` ; test : clé `providers.setKey` absente de la capture ; invariant « aucun paramètre imbriqué à nom de secret » prouvé.
- Jetons : brut rendu une fois, empreinte seule persistée ; coffre lié à l'origine ; erreurs de transport génériques ; `transportMessage` filtre le jeton.
- Presse-papiers : empreinte seule en mémoire, effacement 60 s/fermeture si inchangé, contenu utilisateur préservé.
- `scrubSecrets` : entier+fragments≥6+formes masquées+`keyLike` avant persistance et événements ; corps de réponse jamais cités ; `redirect:'manual'` ; clés liées à l'origine ; `AUTH PLAIN` filtré ; corps mail jamais journalisé.
- Extensions : aucun appel générique ; `setKey`/`setToken`/`copySecret` inatteignables ; journal filtré sur valeurs d'en-têtes.
- Jetons de consentement : empreinte seule ; `sync_point`/`hosting_local_point` sans secret.

## Tests manquants à produire

(a) export JSON/`.posbackup` sans clé/jeton enregistré ; (b) `sync_ops.params` NULL pour `mailSetSecret`/`issueAccountToken`/`providers.transcribe` ; (c) rejet secrets <4 car. ; (d) périmètre des tables exportées ; (e) erreur fournisseur contenant le secret absente de `provider_runs.error` en bout en bout.

**Priorité** : SEC-C-1+C-2 ensemble (décision : journal `local` retient-il les textes d'envoi ? export « complet » inclut-il les tables de poste ?), puis SEC-C-3 (`min(4)` trivial).
