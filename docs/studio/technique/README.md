# Documentation technique du Studio de méthodes

- **Objet** : documentation technique prévue par le §42 de `docs/studio/MISSION_STUDIO.md` (neuf sujets : architecture, modèle de données, moteur de règles, versionnement, migrations, format d’import et d’export, extension future, tests, sécurité).
- **Public** : développeuses et développeurs, relectrices et relecteurs techniques. La documentation pour les utilisatrices et utilisateurs est une autre partie du §42 de la mission, non traitée ici.
- **Base** : branche `claude/sm-34-studio-release`, tête `e7a4045c5`, code relu le 2026-11-12. Les numéros de ligne cités sont ceux de cette tête ; ils changent à chaque modification des fichiers : les relire avant de s’y fier.
- **Statut** : rédigé, non relu par une personne. Rien n’a été vu sous Windows.

## Sommaire

| Page | Une ligne |
|---|---|
| [01 — Architecture](01-architecture.md) | Couches, frontières, flux d’une méthode du brouillon au projet, deux juges et deux accès. |
| [02 — Modèle de données](02-modele-de-donnees.md) | Tables, colonnes, déclencheurs d’immuabilité, modèle interprété, ce qui n’est pas stocké. |
| [03 — Moteur de règles](03-moteur-de-regles.md) | Évaluation pure des règles « Si… alors… », aucune cascade, obligation née après coup. |
| [04 — Versionnement](04-versionnement.md) | Versions publiées immuables, brouillons archivés, filiation, changement de version d’un projet. |
| [05 — Migrations](05-migrations.md) | `core.0014` à `core.0017`, sens unique, copie « before-migration », retour arrière. |
| [06 — Format d’import et d’export](06-format-import-export.md) | Formats `project-os/method` v1 et v2, enveloppes, ordre des contrôles, aperçu « Ce qui change ». |
| [07 — Extension future](07-extension-future.md) | Ce que le plan prévoit (format 3, SM-35, SM-28, SM-37), sans promesse. |
| [08 — Tests](08-tests.md) | Pyramide d’essais, commandes, essais par lot, échecs connus du conteneur. |
| [09 — Sécurité](09-securite.md) | Confidentialité, journal technique, droits, fichier importé non fiable, bornes, sauvegarde chiffrée. |

## Légende des mentions

- **[Fait vérifié]** : lu dans le code ou le document à l’instant, ou résultat d’une commande exécutée (la commande est nommée).
- **[Décision]** : décision du propriétaire ou décision tracée (ADR, D-nnn, ARB-x-nn) ; la règle n’est pas recopiée, on renvoie à sa source.
- **[Proposition]** : choix réversible fait par l’équipe de construction, jamais une décision du propriétaire.
- **[Hypothèse]** : lecture ou attente non éprouvée.
- **[Point ouvert]** : question non tranchée.
- **[Non vérifié]** : non lu ou non exécuté pour cette documentation.

## Sources

`docs/studio/STUDIO_ARCHITECTURE.md` (base ancienne `ab4c4d64` : numéros de ligne périmés), `docs/ARCHITECTURE_DECISIONS.md` (ADR-0019 à ADR-0029), `docs/studio/phase0/ARBITRAGE.md`, `docs/studio/STUDIO_DEVELOPMENT_STATUS.md`, `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, `docs/exploitation/RETOUR_ARRIERE_STUDIO.md`, `docs/securite/`, et le code sous `src/` et `tests/`.

## Commandes exécutées pour ces pages (2026-11-12, conteneur Linux)

- `npm run typecheck` : sans erreur. `npm run lint:boundaries` : « conformes ». `npm run lint:overlaps` : « aucun chevauchement trouvé ».
- `npx vitest run` sur cinq fichiers (`sm22-regles-evaluation`, `sm13-lecteur`, `sm16-diff`, `sm34-retour-arriere`, `sm26-changement-version`) : 5 fichiers, 97 essais réussis.
- `npx vitest run` sur huit fichiers de la famille `formats-*`, `documents-one`, `one-wasm-*` : 6 fichiers en échec (module wasm absent du conteneur), voir page 08.
- Non lancés : `npm run test` complet, `npm run test:e2e`.

## Limites et points ouverts

- **[Point ouvert]** Les écrans (`src/renderer/features/studio/`) ne sont décrits que par leur existence : leur contenu n’a pas été relu pour cette documentation.
- **[Point ouvert]** ADR-0019 est provisoire jusqu’à SM-34 (ARB-R-11) : si le format 2 est révisé (SM-28), les pages 02 et 06 sont à relire.
- **[Point ouvert]** Aucune relecture humaine ; aucune de ces pages n’est une validation officielle.
