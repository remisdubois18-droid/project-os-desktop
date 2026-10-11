# SEC-G — Extensions, connecteurs, fournisseurs IA, données sortantes

> Rapport de l'auditeur SEC-G — lecture seule. Tests non exécutés (à relayer : liste §5). L'isolation réelle de l'hôte n'est éprouvée que sous Linux (`extensions-host.spec.ts`) ; sous Windows l'échec explicite est attendu (fail-closed).

## Constats

| Id | Titre | Sévérité | Type | Propriétaire |
|---|---|---|---|---|
| SEC-G-1 | Protection « sortie d'IA » indexée sur `relaysAiOutput` **déclaré volontairement** par l'extension — une extension qui relaie une sortie d'assistant via `network.hosts` sans le déclarer obtient `data.apply` (avertissement non bloquant seulement) | moyenne | structurel — risque à documenter/examiner | N (D-08) |
| SEC-G-2 | Exécution d'extensions inerte hors Linux (fail-closed testé) ; contrôles Windows plus minces que les namespaces Linux — à couvrir par recette X4 avant activation | info | limitation documentée | N/X4 |
| SEC-G-3 | WebDAV : serveur sans ETag admis avec fenêtre de course empreinte→PUT (CalDAV les refuse — asymétrie assumée) | faible | documentée | M |
| SEC-G-4 | `data.apply` + `network.hosts` : contenu réseau appliqué sans confirmation (avertissement seul ; choix réversible D-08) | faible-moyenne | risque accepté explicite | N |
| SEC-G-5 | Mode individuel : écritures de service permises par défaut (cohérent sans comptes, à garder en tête) | info | structurel | K |
| SEC-G-6 | `overwrite_both_sides` : révision de base choisie par l'extension (valeur humaine écrasable dans la fenêtre relecture→écriture) | faible | documenté | N |
| SEC-G-7 | Collection CalDAV partagée entre connexions : événement `@project-os` d'une autre connexion supprimable | faible | limite écrite | M |
| SEC-G-8 | Coffre : vues par module ≠ bac à sable dans le processus backend | info | documenté | COORD |
| SEC-G-9 | Couverture de preuve : la plupart des tests utilisent `FakeHost` sans isolation ; isolation réelle = Linux seul ; compatibilité fournisseurs réels non vérifiée (serveurs simulés) | info | à exécuter | Q |
| SEC-G-10 | Restauration distante impossible si `remoteRestore` échoue après PUT réussi (utilisateur informé, inhérent au protocole) | info | limite protocole | M |

## Défenses vérifiées dans le code

- Isolation : sonde OS avant envoi du code, **aucun repli**, fail-closed hors Linux ; sondes réelles (seccomp/namespaces/chroot) ; Windows vérifie `sandboxed`+integrity low/untrusted.
- Worker : 25 globaux réseau/stockage supprimés sur la chaîne de prototypes, rapport `worker-ready.remaining` refusé ; CSP `default-src 'none'` héritée.
- Canal : `pos.call` unique, jeton par exécution comparé en temps constant, params mesurés en octets UTF-8 (48 Kio), `charCodeAt` immunisé aux prototypes remplacés.
- Courtier : catalogue fermé de capacités ; écritures directes refusées (`proposals.accept/reject`) ; `files.choose` via dialogue système borné ; `proposals.create` à portée vérifiée sans révéler l'existence ; `data.apply` quadruple-verrouillé (accord+write+hors sensible+révision servie+`applyByPolicy` noyau) ; K en équipe décide pour le compte de l'opération.
- Intégrité : re-analyse à l'installation (anti-TOCTOU), signature Ed25519 + SHA-256 revérifié **à chaque exécution**, politique de signature revérifiée, retrait d'accord → arrêt immédiat.
- Connecteurs : PUT conditionnel If-Match, redirections jamais suivies, adresses confinées sous la collection, échec → `undo()`/restauration, IMAP en lecture seule (`EXAMINE`/`BODY.PEEK`), SMTP consenti à usage unique, `pinnedFetch` HTTPS+DNS épinglé.
- IA : texte choisi + instructions fixes seulement (≤20 000 car./requête, 200 000 total) ; sortie → propositions `sourceKind:'ai'` → jamais `applyByPolicy` ; validation humaine exigée pour état terminal/commentaire.

## Non-constats vérifiés

- Aucun chemin d'écriture hors `runServiceOperation`/`authorizeServiceWrite` ; aucun puits HTML (`dangerouslySetInnerHTML`/`innerHTML`) dans les textes d'extensions/propositions ; aucun repli silencieux quand isolation/nœud/secrets indisponibles.

## Suites à exécuter (relai)

- `tests/integration/extensions-x3-securite.test.ts`, `extensions-writes.test.ts`, `extensions-revue-x4.test.ts`, `extensions-code.test.ts` + unit associés.
- e2e `extensions-host.spec.ts` (sous Windows : l'échec explicite `isolation_unavailable` est le succès attendu), `extensions-x3`, `extensions-schedule`, `extensions-panels-droit`, `connectors-mail`, `connectors-webdav`, `providers`, `recordings`, `access-consequences`.

## Risques résiduels

- Sûreté réelle du sandbox Chromium lui-même (hypothèse de confiance standard — les sondes prouvent l'activation, pas l'absence d'échappatoire).
- `pinnedFetch` accepte une `ca` d'entreprise optionnelle (surface à surveiller).
- Serveur distant connecteur peut désigner d'autres ressources de sa propre collection (borné, acceptable).

**Verdict** : confinement réellement implémenté et défendu en profondeur. Seule faiblesse de conception : SEC-G-1 (verrous IA sur déclaration volontaire).
