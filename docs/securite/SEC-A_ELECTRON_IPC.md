# SEC-A — Audit Electron / IPC / confiance (lecture seule)

> Rapport de l'auditeur SEC-A, surface : `src/main`, `src/preload`, empaquetage. Aucune reproduction exécutée — constats à reproduire/corriger par les chantiers fils.

## Constats

| Id | Titre | Sévérité | Type | Emplacement | Propriétaire |
|---|---|---|---|---|---|
| SEC-A-1 | `PROJECT_OS_DEV_URL` honoré en mode empaqueté : contenu arbitraire chargé avec le pont privilégié (aussi `file:///…`) ; famille : `PROJECT_OS_USER_DATA`, `PROJECT_OS_WORKSPACES_DIR` | élevée | démontrée (code) | `src/main/main.ts:18,37-39,123,168` | COORD |
| SEC-A-2 | Variables désignant du code exécutable : `POS_STT_WORKER`, `POS_STT_ENGINE_DIR`, `POS_POINT_ENTRY` ; worker STT hérite de **tout** `process.env` | élevée | démontrée (code) | `localEngine.ts:39,47,70-71` ; `point-admin/process.ts:29-30,79-81` | R |
| SEC-A-3 | Confiance d'origine par préfixe : `startsWith('file://')`, `startsWith(DEV_URL)` (collision d'origine) | élevée | démontrée (code), latente (aucun sink XSS aujourd'hui) | `main.ts:37-39` ; consommateurs 115-117,153-161,187-194 | COORD |
| SEC-A-4 | Fenêtre principale : garde-fous absents que les hôtes isolés appliquent tous (`will-redirect`, `will-frame-navigate`, `will-download`, `setDevicePermissionHandler`, WebRTC policy, `navigateOnDragDrop`, `devTools`, `safeDialogs`) | moyenne | défense | `main.ts:95-125,153-161` | COORD |
| SEC-A-5 | `shell.showItemInFolder` sans borne (écart avec `shell.openPath` borné) | faible | soupçon | `shell-handlers.ts:95-98` vs 85-94 | R |
| SEC-A-6 | Charge IPC non bornée avant distribution (ArrayBuffer/profondeur — DoS main) | faible | défense | `main.ts:187-195` ; `dispatcher.ts:161-177` | COORD |
| SEC-A-7 | `shell.copySecret` copie une chaîne arbitraire du renderer | faible | défense | `shell-handlers.ts:99` ; `secret-clipboard.ts:32-127` | R |
| SEC-A-8 | Options de lancement affaiblissantes non détectées pour l'app (`--disable-web-security`, `--remote-debugging-port`, `--inspect`) — la sonde `WEAKENING_SWITCHES` ne protège que l'hôte d'extensions | faible | défense | `main.ts:24` ; `probe.ts:43-85` | COORD |
| SEC-A-9 | Preload du canal d'extensions écrit dans `%TEMP%` — TOCTOU ; `chmod` sans effet NTFS | info | défense | `host.ts:48-59,102-108,131-147` | N |
| SEC-A-10 | Exécutable Windows non signé, aucune intégrité asar ni fuses (`signAndEditExecutable:false` documenté provisoire) | info | défense | `electron-builder.yml:40` ; `check-package.mjs:79-117` | COORD |

## Déjà vérifié bon

- Fenêtre principale : `contextIsolation`/`sandbox`/`nodeIntegration:false`/`webSecurity:true` ; `setWindowOpenHandler` refuse tout ; **aucun `shell.openExternal`** ; aucun `webview`.
- Preload minimal : seul `window.projectOs{invoke,on,platform}` ; jamais `ipcRenderer` brut.
- IPC : canal unique, `event.senderFrame` vérifié, validation zod par méthode, erreurs normalisées.
- Permissions : refus par défaut sur `defaultSession` ; exception micro pendant capture armée ≤5 min (testé e2e).
- CSP renderer durcie ; source `ws://localhost:5173` retirée à la production (échec de build sinon).
- Hôte d'impression : session mémoire, protocol.handle exact, JS coupé, navigations refusées, bornes 20 Mio/200 Mio/120 s.
- Hôte d'extensions : renderer sandboxé dédié + sonde OS (fail-closed sous Windows/macOS), Worker sans API réseau, jeton en temps constant, portée revérifiée à chaque appel, bornes ressources, signatures Ed25519 + SHA-256 revérifié, HTTPS-only DNS épinglé.
- Point : env en liste blanche, jeton supprimé après lecture.
- Chemins : `isWithinDirectory` résout liens réels et casse Windows.
- Packaging : asar, `.map` exclus, `files` minimal, inspection post-build, `publish:null`.

## Non vérifié

- Renderer : revue exhaustive des ~90 fichiers non faite (recherche de puits dangereux seule — rien trouvé) ; XSS reste le préalable de plusieurs constats.
- `src/backend/sync-server` : hors surface (→ SEC-F).
- Chaîne d'installation/lecture d'archive des extensions (`service.ts` ≥2000 lignes) survolée (→ SEC-G).
- Aucune exécution : reproductions décrites, pas démontrées sur le produit.

## Priorités

1. **SEC-A-1 + SEC-A-2** (variables d'environnement en empaqueté) — correctif d'une ligne, impact maximal.
2. **SEC-A-3** (confiance préfixe) — corriger dans la même fonction que A-1.
3. **SEC-A-4** (aligner la fenêtre principale sur le modèle des hôtes isolés).
4. **SEC-A-5** (décision délibérée ou oubli ?).

Références : checklist sécurité Electron (les hôtes isolés la suivent presque point par point, la fenêtre principale partiellement) ; ASVS 5.0 V2, V3, V5, V8, V12, V13, V17.
