# Audit complet des dépendances — SM-34 (ARB-E-03, §46)

Relevé du **2026-11-12**, branche `claude/sm-34-studio-release`, sur l’arbre installé par `npm ci` (375 paquets). Node 22.23.4, npm 10.9.9, Linux. Les commandes ci-dessous ont été **réellement exécutées** ; les sorties brutes sont celles résumées ici. Rien n’est validé par une personne.

## Commandes exécutées et résultats [V]

| Commande | Résultat |
|---|---|
| `npm ci --no-audit --no-fund` | 375 paquets installés, sans erreur. |
| `npm audit --json` (toutes les dépendances, développement compris) | **9 alertes : 0 critique, 0 haute, 6 moyennes, 3 basses.** |
| `npm audit --omit=dev --json` (ce qui est livré par `dependencies`) | **0 alerte.** |
| `npm ls --depth=0` | 19 dépendances directes, une seule dans `dependencies` : `pdfjs-dist@6.4.299`. |
| `npm run licenses` (`scripts/check-licenses.mjs`) | Code de sortie 0. Composants embarqués : tous « OK » (MIT, ISC, Apache-2.0, MIT-0, `(MIT OR EUPL-1.1+)` pour `@zone-eu/mailsplit`). Outils de développement : 329 paquets, non distribués ; deux à examiner « si ce paquet devenait distribué » : `lightningcss*` (MPL-2.0) et `truncate-utf8-bytes` (WTFPL). |
| `npm outdated` | 13 paquets en retard, voir ci-dessous. |
| `npm view electron@44 version` | La branche 44 va jusqu’à `44.11.1` ; la version installée est `44.10.2`. |

## Comparaison avec le relevé d’ARB-E-03 (2026-11-03)

| Avant (ARB-E-03) | Maintenant |
|---|---|
| 29 failles : 0 critique, 4 hautes, 20 moyennes, 5 basses | 9 alertes : 0 critique, **0 haute**, 6 moyennes, 3 basses |
| electron 44.7.0 (haute) | 44.10.2 — plus d’alerte |
| zod 4.6.5 (haute) | 4.6.7 — plus d’alerte |
| vite (haute) | 8.3.5 — plus d’alerte |
| undici (haute) | 6.29.1 (sous node-gyp) et 7.30.1 (sous @electron/get) — plus d’alerte |

Les quatre failles hautes d’ARB-E-03 sont **levées** (chantier hors Studio MAJ-DEPENDANCES-SECURITE, déjà intégré). Le critère « 0 vulnérabilité critique connue » du §46 est **tenu** au sens de `npm audit`.

## Les 9 alertes restantes, une par une (jugement)

Toutes passent par `electron-builder` (outil de construction du paquet) ; **aucune n’est dans `dependencies`, aucune n’est embarquée dans l’application livrée** (`electron-builder.yml` n’embarque que `dist/**/*`, et l’arbre livré n’est que `pdfjs-dist` et ses binaires `@napi-rs/canvas`).

| Paquet | Gravité | Alerte | Chemin | Jugement |
|---|---|---|---|---|
| `minimatch` (3.1.5, 5.1.9, 9.0.9, 10.2.6) | moyenne | GHSA-g3hv-75wg-m249 : déni de service par amplification de « globparts » (corrigé en `>=11.0.1`) | `electron-builder` → `app-builder-lib` → `@electron/asar`, `@electron/universal`, `ejs`/`jake`/`filelist` | **Accepté, écrit.** Outil de construction seulement, motifs de fichiers écrits par l’équipe, jamais fournis par un utilisateur ; aucune version d’`electron-builder` ne le corrige aujourd’hui (la « correction » proposée par `npm audit` est un retour à `24.13.3`, plus ancien : refusé). À revoir à la sortie d’`electron-builder` 27. |
| `@electron/universal`, `app-builder-lib`, `dmg-builder`, `electron-builder`, `electron-builder-squirrel-windows` | moyenne (5 alertes) | héritent de l’alerte `minimatch` | idem | **Accepté, écrit** (même raison). |
| `deepmerge` 4.3.1 | basse | GHSA-gcqx-w48m-w2h4 : pollution de prototype par `mergeObject()` (plage `>=4.2.0 <=4.3.1`) | `electron-builder` → `@electron/get` → `global-agent@3.0.0` → `roarr@6.0.0` (substitué par `overrides`, SEC-004) → `fast-json-stringify@2.7.13` | **Accepté, écrit.** Téléchargement d’Electron à la construction ; les données fusionnées sont de la configuration locale. Pas de version corrigée sans changer de chaîne (SEC-004 a déjà écarté `global-agent` 4 : échec HTTPS derrière le proxy). |
| `fast-json-stringify` 2.7.13, `roarr` 6.0.0 | basse (2 alertes) | héritent de `deepmerge` | idem | **Accepté, écrit** (même raison). |

Rien n’est « corrigé » dans ce lot : aucune des neuf alertes n’a de correction qui ne casse pas la chaîne de construction, et aucune n’atteint l’application livrée. Aucune validation de sécurité officielle n’est annoncée ; un scanner autre que `npm audit` (par exemple OSV) n’est pas disponible dans le conteneur : **non vérifié**.

## Versions en retard (`npm outdated`) [V]

| Paquet | Installé | Dernier | Lecture |
|---|---|---|---|
| `electron` | 44.10.2 | 45.3.1 (majeure) ; 44.11.1 sur la branche | Mise à jour de correctifs 44.11.x possible, **non faite** (changer Electron demande l’essai Windows ; point ouvert). Une majeure 45 n’est pas dans ce lot. |
| `react`, `react-dom` | 19.3.0 | 19.3.1 | Correctif ; non fait. |
| `vite` | 8.3.5 | 8.3.8 | Correctif d’outil ; non fait. |
| `@vitejs/plugin-react` | 6.1.1 | 6.3.0 | Outil. |
| `@playwright/test` | 1.63.0 | 1.65.0 | Outil d’essai ; le navigateur préinstallé du conteneur est lié à la version actuelle. |
| `@types/node` | 24.19.0 | 26.6.6 | Types ; reste sur 24 (Node ≥ 22.13). |
| `pdfjs-dist` | 6.4.299 | 6.5.438 | Seule dépendance livrée en `dependencies` ; mise à jour à essayer avec les formats (hors Studio). |
| `imapflow` | 2.2.6 | 2.11.0 | Connecteur de messagerie ; hors Studio. |
| `nodemailer` | 10.3.1 | 10.5.0 | idem. |
| `sherpa-onnx-node` | 1.13.8 | 2.0.1 (majeure) | Transcription locale ; hors Studio. |
| `lucide-react` | 1.52.0 | 1.72.0 | Icônes. |
| `electron-builder` | 26.18.1 | 26.18.0 (étiquette `latest`), 27.0.0-alpha.14 (`next`) | Installé = étiquette `v26` ; pas de version stable plus récente. |

**Décision de ce lot** [P, réversible] : ne mettre à jour aucune dépendance dans SM-34 (une mise à jour change le produit assemblé sans essai Windows ; « 0 vulnérabilité critique connue » est tenu sans elle). Les mises à jour de correctifs d’Electron (44.11.1), de React (19.3.1) et de Vite (8.3.8) sont proposées dans `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md` pour un lot d’ORCH, avec essai Windows.

## Dépendances inutiles (§57) [V exécuté]

Chaque dépendance directe est importée : `imapflow` (8 fichiers), `nodemailer` (4), `sherpa-onnx-node` (7), `node-diff3` (6), `lucide-react` (6), `pdfjs-dist` (23), `esbuild` (38), `@playwright/test` (294), `@vitejs/plugin-react` (1, `vite.config.mts`). `electron-builder`, `typescript`, `vitest`, `vite`, `react`, `react-dom`, `zod`, `electron`, `@types/*` sont des outils ou des bibliothèques de base. **Aucune dépendance directe inutilisée trouvée.**

## Licences (marques et redistribution)

`npm run licenses` ne trouve **aucune licence incompatible dans le logiciel distribué**. Il ne dit rien des **marques** des méthodes de référence (PRINCE2, PMBOK, ITIL, AgilePM, SAFe) : ce n’est pas une licence de paquet. Voir `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md` et `POINTS_A_VALIDER_LICENCE.md` n° 20.

## Limites

- `npm audit` interroge la base d’avis de GitHub au moment de l’exécution ; un résultat de « 0 haute » vaut au 2026-11-12, pas après.
- Les failles propres à Chromium intégré à Electron ne sont publiées dans `npm audit` qu’avec une version d’Electron : un retard de 44.10.2 à 44.11.1 existe et n’est pas évalué ici.
- Aucun essai Windows ; la construction du paquet (`dist:win`) n’est pas refaite dans ce lot.
