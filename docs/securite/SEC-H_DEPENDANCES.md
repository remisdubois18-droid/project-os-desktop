# SEC-H — Dépendances, composants embarqués, paquet Windows

> Rapport de l'auditeur SEC-H — lecture seule + commandes de lecture (`npm audit`, `npm ls`, inspections de version). Cible : `devin/preparation-locale` @ `381f36be`.

## Constats

| Id | Titre | Sévérité | Type | Propriétaire |
|---|---|---|---|---|
| SEC-H-1 | Installateur et exécutable non signés — ni authenticité ni ancrage d'intégrité asar (`signAndEditExecutable:false` court-circuite aussi l'écriture du bloc `asarIntegrity`) | moyenne | défense/config | COORD |
| SEC-H-2 | Aiguillages dev/test honorés en empaqueté : `PROJECT_OS_DEV_URL` (contenu distant privilégié), `POS_STT_WORKER`/`POS_POINT_ENTRY` (exécution de JS arbitraire), `PROJECT_OS_CONVERTER`, `PROJECT_OS_USER_DATA`, `PROJECT_OS_WORKSPACES_DIR`, `POS_STT_ENGINE_DIR` | moyenne | démontrée (code + bundle dist vérifié) | R |
| SEC-H-3 | En l'état, `dist:win` produirait un installateur dégradé : sherpa-onnx absent de node_modules (warn non bloquant d'electron-builder), `build/engine/dl/` périmé (~640 Mio d'archive brute + WAVs de test livrés), `check-package.mjs` ne contrôle pas les extraResources | moyenne | démontrée (état du poste) | COORD |
| SEC-H-4 | Electron 44.4.5 alors que 44.7.0 existe (44.5.1 = backports de correctifs amont) ; exposition limitée sans contenu distant (modulo SEC-H-2) | faible-moyenne | composant obsolète | COORD |
| SEC-H-5 | Repli `process.cwd()` dans `engineDir()`/`workerPath()` — fork d'un JS arbitraire si installation dégradée + cwd hostile | faible | défense | R |
| SEC-H-6 | 10 vulnérabilités `npm audit` — toutes confinées à la chaîne de construction (`electron-builder`/`vite`) ; `audit --omit=dev` → **0** ; 2 nominalement hautes (`http-cache-semantics`, `source-map-js`) non livrées | info | dépendances (non livrées) | COORD |
| SEC-H-7 | Binaires du cache electron-builder anciens/non signés : 7za 24.09 (CVE 2025 corrigées en 25.01), NSIS 3.0.4.1, elevate.exe — machine de construction seulement | faible | composants (construction) | COORD |
| SEC-H-8 | Dérive package.json↔lockfile (`sherpa` exige exact, lock a `^`) ; plages `^` assumées malgré la politique « versions exactes » | info | configuration | COORD |
| SEC-H-9 | Worker STT hérite de **tout** `process.env` + `execArgv` (vs liste blanche du point) | info | durcissement | R |
| SEC-H-10 | `publish:null` — ni auto-update ni diffusion signée ; sans signature, la diffusion de correctifs n'a ni authenticité ni vérifiabilité | info | distribution | COORD |
| SEC-H-11 | DevTools et drapeaux de débogage accessibles en production (`devTools:false` absent, `--inspect` accepté) | info | surface | R |

## Inventaire livré (installateur)

Electron 44.4.5 (Chromium 152.0.7977.130, Node 24.21.0, V8 15.2) · `node:sqlite` (~3.53, aucun natif tiers BDD) · react 19.3 · zod 4.6.5 · lucide 1.52 (épinglé revue Q-23) · node-diff3 3.2.1 · imapflow 2.2.6+24 deps (épinglé Q-23) · nodemailer déclaré non employé (tree-shaken) · sherpa-onnx 1.13.8 via extraResources · Whisper small int8 + Silero VAD sha256-épinglés · `dist/point/*` (TLS exigé hors loopback) · LibreOffice jamais redistribué (spawn durci CVE-2024-27980). **Aucun node_modules applicatif dans le paquet** : `files:` = `dist/**` + `package.json` ; `check-package.mjs` refuse fuites tests/.map/liens symboliques ; artefact refusé → supprimé.

## Résumé

- **Aucune vulnérabilité livrée** (`--omit=dev` : 0) ; les alertes résiduelles vivent dans la chaîne de construction, déjà consignées dans DEPENDENCIES.md.
- Priorités : décision signature/distribution (H-1+H-10) ; fermer les aiguillages env en empaqueté (H-2/H-5/H-9) ; garde extraResources + npm ci/fetch-local-stt avant build (H-3) ; `npm update electron` (H-4).
- Limites : `release/` absent → signature non vérifiée sur artefact réel ; `npm view` en ligne.
