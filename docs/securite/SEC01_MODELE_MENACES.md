# SEC-01 — Modèle de menaces

| | |
|---|---|
| Lot | SEC-01 « Sécurité des données et cybersécurité » (chantier CH-77, phase audit) |
| État | **Ébauche en cours** — complété à mesure que les audits SEC-A à SEC-H rapportent |
| Assemblage audité | `devin/preparation-locale` @ `e9b45210` (post-tranche D) |
| Références | OWASP ASVS **5.0.0** (2025-05-30) ; checklist sécurité Electron officielle (« Security », docs latest, 20 points, consultée le 2026-10-11) ; OWASP Authorization Cheat Sheet ; OWASP File Upload Cheat Sheet |

Ce document distingue toujours : **protection contre un accès non autorisé** (compte applicatif, membre d'équipe, extension, serveur) et **protection contre un système d'exploitation déjà compromis** (autre utilisateur Windows, logiciel malveillant sur le poste). Ce sont deux promesses différentes : la première relève de l'application, la seconde est largement hors de sa portée.

## 1. Périmètre audité

Application **Project OS Desktop** (Electron 44, React/TypeScript renderer, backend Node local, SQLite par espace) :

- `src/main/` : processus principal Electron (fenêtre, IPC, coffre `safeStorage`, hôte d'extensions, impression, presse-papiers secrets).
- `src/preload/` : pont contextBridge vers le renderer sandboxé.
- `src/backend/` : API métier (`api`), accès/droits (`core/access`), base SQLite (`db`), espace de travail et sauvegardes (`workspace`), fichiers (`content-store`), modules métier (`modules`), serveur de synchronisation (`sync-server`), administration du point (`point-admin`).
- `src/core/` : contrats API, catalogue des capacités, décision d'autorisation (`decide()`), formats, sync.
- `src/renderer/` : interface (jamais une protection — `callIfAllowed` ne fait que s'abstenir).
- Distribution : `electron-builder.yml`, `scripts/dist-win.mjs`, `scripts/check-package.mjs`, binaires embarqués (sherpa-onnx, modèles).
- `tests/security/extensions/` : batterie adversariale existante de l'hôte d'extensions.

## 2. Données sensibles et déplacements

| Donnée | Sensibilité | Emplacement | Déplacements | Conservation |
|---|---|---|---|---|
| Projets, éléments, historiques (preuve) | Élevée — intégrité et confidentialité métier | `espace/*.db` (SQLite) | espace → renderer (IPC), sauvegarde `.posbackup`, copie invitée, point sync | durable, volontaire |
| Documents, pièces jointes, modèles | Élevée — contenu métier | `espace/files/` par empreinte | content-store → renderer/aperçu/impression, sync C5, partages | durable |
| Comptes, rôles, attributions, Journal des refus | Élevée — preuve et contrôle d'accès | `espace/*.db` | sync, export CSV journal, export anonymisé | durable, probatoire |
| **Clés API et secrets fournisseurs** | **Critique** | `userData/secrets.json` (FileSecretStore, chiffré `safeStorage`) | main → backend fournisseurs ; jamais renderer (à vérifier) | durable |
| Jetons de compte / bootstrap / point admin | Critique — délègue un compte | à établir (audit SEC-B/C) | poste ↔ point sync | révocable |
| Audio d'enregistrement, transcriptions | Élevée — personnel/RGPD | `espace/files/` | module transcription, partages `recordingShares`, fournisseur choisi | configurable (`retention`) |
| Contenus envoyés à l'IA / connecteurs | Variable — selon sélection utilisateur | transit | assistant → fournisseur externe | externe |
| Sauvegardes `.posbackup` | **Critique** — clone complet de l'espace | chemin choisi par l'utilisateur | export/import, amorçage `sync.join` | longue, portable |
| Fichiers temporaires, presse-papiers | Moyenne à élevée | `%TEMP%`, mémoire | interne | éphémère |

## 3. Frontières de confiance

| Frontière | Franchi par | Ce qui change de camp |
|---|---|---|
| Renderer sandboxé ↔ IPC ↔ processus principal | chaque `ipcMain.handle` | des paramètres non fiables atteignent des privilèges natifs |
| Interface ↔ `call()` ↔ noyau (`decide()`) | chaque méthode API | seul le noyau est autorité ; l'écran ne protège pas |
| Poste ↔ point de synchronisation | `sync.*` sur HTTP | données + jetons traversent le réseau |
| Application ↔ extension (code tiers) | hôte `extension-host` | du code potentiellement hostile obtient des capacités |
| Application ↔ fournisseurs externes (IA, transcription, stockage) | connecteurs M | des données métier quittent l'appareil |
| Application ↔ fichiers entrants | documents, archives, `.posbackup`, imports | du contenu hostile atteint les parseurs |
| Utilisateur ↔ espace sur disque | SQLite, `files/`, `secrets.json` | un autre compte Windows / l'OS voit le disque |

## 4. Attaquants plausibles

| Attaquant | Capacité | Contre-mesure attendue |
|---|---|---|
| **Membre d'équipe sans droits suffisants** | compte valide, appels API arbitraires | `decide()` sur chaque opération et chaque objet ; refus par défaut ; refus tracés |
| **Serveur de synchronisation compromis** | lit/modifie ce qui transite, rejoue | jetons par compte, portée filtrée, transport borné ; documenter si le point peut lire le contenu |
| **Extension malveillante** | code tiers dans l'hôte | isolation de l'hôte, permissions déclarées imposées, révocation, bornes de ressources |
| **Document/archive piégé** | contenu hostile parsé | bornes de taille/décompression/éléments, parseurs durcis (XXE), pas d'exécution |
| **Accès réseau** | MitM, scan, requêtes malformées | TLS ou frontière locale documentée, authn par requête, rejets propres, pas d'énumération |
| **Autre compte local / OS compromis** | lit le disque, la mémoire | **hors de portée applicative** — `safeStorage` (DPAPI) protège le coffre seulement ; données métier en clair assumées et documentées |
| **Copie invitée / partage** | réception de données filtrées | périmètre de copie strict, lecture seule, champs neutres |

## 5. Ce que ce lot ne promet pas

- Aucune absence absolue de vulnérabilité, jamais.
- Pas de protection contre un OS compromis au-delà de `safeStorage` (DPAPI) pour le coffre.
- Pas de conformité globale OWASP/ASVS/Electron revendiquée : les exigences applicables sont citées par constat ; le reste est « hors périmètre » ou « non vérifié » avec sa raison.
- Le chiffrement des secrets ne prouve ni le chiffrement des données métier ni celui des sauvegardes — vérifiés séparément (audit SEC-C/D).

## 6. Registre des constats

Alimenté par les rapports SEC-A → SEC-H (fichiers `docs/securite/SEC0x_*.md` en cours). Synthèse à venir.
