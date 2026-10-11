# SEC-F — Point de synchronisation, transport HTTP/TLS, réseau

> Rapport de l'auditeur SEC-F — lecture seule, aucune exécution (couverture évaluée par lecture des sources de test). Surface : `src/backend/sync-server`, `point-admin`, `hosting`, transport `sync`, `checkEndpoint`.

## Constats

| Id | Titre | Sévérité | Type | Emplacement | Propriétaire |
|---|---|---|---|---|---|
| SEC-F-1 | Crash du point si `accountOfToken` lève (jetons corrompus, course, base indisponible) — hors try/catch dans le listener, sans `uncaughtException`/`unhandledRejection` | modéré | vulnérabilité confirmée (disponibilité durable) | `authority.ts:197-198,222-233`, `server.ts:233`, `main.ts:79-95` | K |
| SEC-F-2 | Inscriptions de nœuds non bornées (`nodes.push`) + fichier de jetons relu/réécrit entier à chaque requête | faible-modéré | DoS authentifié / amplification | `authority.ts:196-204,222-224,259-261` | K |
| SEC-F-3 | Snapshot servie entièrement en mémoire (`readFileSync`+`res.end`), non bornée côté point | faible-modéré | ressource | `authority.ts:318,404`, `server.ts:394-395` | K |
| SEC-F-4 | Aucune borne de connexions ni timeouts explicites (défauts Node non documentés) | faible | résiduel | `server.ts:425`, `main.ts:83-92` | K (+O doc) |
| SEC-F-5 | Permissions POSIX non resserrées sur dossier/espace/contenus du point (~0644/~0755 ; le jeton est en 0600 — convention à étendre) | faible-modéré | confidentialité locale | `contents.ts:99,118,179-186`, `hosting/service.ts` | K |
| SEC-F-6 | `POS_SYNC_PORT` invalide → crash (pile, code 1) au lieu du refus lisible code 2 | très faible | robustesse config | `sync-server/main.ts:83`, `server.ts:79-97` | K |
| SEC-F-7 | Rotation du jeton d'amorçage impossible point en marche ; pas de procédure d'urgence écrite | faible | résiduel + doc | `hosting/service.ts:482-490`, `POINT_SYNCHRONISATION.md` | O (doc) / K |
| SEC-F-8 | Sous épinglage : ni autorité ni nom ni dates vérifiés (certificat expiré à empreinte égale accepté) — décision assumée, à tracer par COORD | faible | résiduel documenté | `sync/service.ts:290-294` | COORD |
| SEC-F-9 | `/v1/identity` non authentifiée expose `pointId`+protocole (requise pour `movePoint` anti-usurpation) | très faible | par conception | `server.ts:219-223` | O |
| SEC-F-10 | `point-admin` sans authentification propre (détention du dossier fait foi) ; archive du point = données d'équipe en clair (jetons hachés seulement) | faible | résiduel + doc | `point-admin/cli.ts`, `archive.ts:49-68,170-218` | O |
| SEC-F-11 | `opts.token` (bootstrap en clair) capturé par la closure alors que seule l'empreinte sert | très faible | hygiène mémoire | `server.ts:197` | K |
| SEC-F-12 | `GET /v1/ops` hors file `exclusive` : distribution partielle possible d'une opération multi-transactions — **hypothèse consignée par K, aucun cas connu** | faible | point ouvert | `authority.ts:190`, `server.ts:384` | K |
| SEC-F-13 | Limitation d'essais par IP seule : proxy amont mutualise le budget (poste défaillant → 429 pour tous) ; déploiement derrière proxy non documenté | faible | résiduel + doc | `server.ts:205-216` | O (+K) |
| SEC-F-14 | Le point détient espace+contenus en clair — aucun chiffrement bout-en-bout ; frontière à expliciter aussi pour contenus C5/audio/remises | faible | frontière documentée partiellement | `contents.ts:1-13`, doc §56-57,127-130 | O |
| SEC-F-15 | Lacunes de tests : JSON malformé→400, PUT tronqué, en-têtes bornés, port invalide, jetons corrompus, connexions concurrentes, permissions point, unhandledRejection | faible | lacune de test | fichiers cités | K |

## Contrôles confirmés

- Défaut 127.0.0.1, port libre ; hors boucle → HTTPS obligatoire (refus au démarrage + post-liaison) ; `localhost` jamais résolu sans TLS ; IPv6 littérale seule.
- Jeton ≥24 car., effacé de l'env, jamais journalisé ; `Authorization: Bearer` → SHA-256+timingSafeEqual à chaque requête ; jetons relus (révocation immédiate) ; bootstrap/comptes séparés ; un jeton actif par compte, `randomBytes(32)`.
- `accountId` du jeton imposé ; nœud attribué au compte ; HLC du nœud ; nom repris du jeton ; portée filtrée (`sync_entity_scope`) ; `leave` limité.
- Corps bornés par route (64 Kio/8 Mio/128 Mio en flux), incomplet détecté, 413, JSON malformé→400, erreurs sans pile ; en-têtes bornés ; clé de contenu hex 64 ; non-divulgation d'existence.
- Transport poste : `checkEndpoint` (http(s) seul, pas d'identifiants/query, http hors boucle exige accord, `*.localhost` non local) ; épinglage : empreinte SHA-256 feuille en temps constant, requête écrite après vérification sur la même socket ; `boundedFetch` délai global+taille+`redirect:'manual'` ; jeton lié à l'origine ; **le point n'émet aucune requête sortante**.
- point-admin : `checkCertificatePair` PEM+clé+empreinte ; bootstrap `randomBytes(32)` coffre/mémoire ; arrêt par nonce jamais par PID ; verrou 0600 ; sauvegarde refusée point en marche ; archive manifeste+SHA-256+staging.

## Références

ASVS 5.0 communications/API/authentification/validation : conforme aux exigences applicables citées ; OWASP Transport Layer Protection : refus explicite, jamais d'envoi avant vérification. Points d'attention : F-8 (expiration sous épinglage — décision), F-2/F-13 (ressources).

**Synthèse** : transport/authn solides et cohérents avec les propriétés annoncées. Priorités correctives : F-1, F-2, F-3, F-5 ; documentations : F-7, F-9, F-10, F-13, F-14 ; décision : F-8.
