# Correction ODB — import de tables embarquées Linux

- **Branche** : `codex/corrections-odb-linux`
- **UC** : UC-06
- **État** : prévu
- **Mission** : FONC-002, adaptateur facultatif Linux Debian 13 qualifié, Base/UNO déjà installé séparément, bwrap obligatoire ; aucun repli non confiné ni activation Windows.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/imports/odb.ts`
- `src/core/imports/odb.ts`
- `scripts/odb/**`
- `resources/odb/**`
- `tests/unit/imports-odb.test.ts`
- `tests/integration/imports-odb.test.ts`
- `tests/e2e/imports-odb.spec.ts`
- `tests/fixtures/imports/odb/**`
- `docs/formats/ODB.md`
- `docs/chantiers/CORR-ODB.md`

## Coordination et préconditions

13 octobre 2026 (Europe/Paris) — Proposition précise dans le dossier de preuves,
`proposition-odb-linux-attribution-ab.md`, revue A/B demandée avant code. ODB
est réalisé par la session correction_audio dans un clone distinct après feu vert.
Aucune archive Debian, LibreOffice, JRE ou bibliothèque tierce redistribuée.
Le générateur et les sondes permissives ne font pas partie des ressources produit.

COORD conserve les contrats API, le statut d’accès, l’intégration service/index/écran,
les déclarations de formats, la préparation et l’empaquetage. Ces derniers chemins
attendent la livraison et la levée du défaut NULL Access ; aucun éditeur concurrent.
Les règles de cellules/table typée sont extraites une fois par COORD, agent DATA
en mission bornée après sa reprise NULL : `src/core/imports/typed-table.ts` et
`src/core/imports/access.ts`. Les noms Access restent compatibles.

COORD confie sa sous-tâche de profil Linux à la session correction_identite :
`src/backend/util/odb-isolation.ts` et `tests/unit/odb-isolation.test.ts` seulement.
Le plan est pur, expose des types explicites au lecteur ODB et retourne des options
pour le seul `runExternal` existant ; aucun timer, kill ou interpréteur concurrent.
Le module et le lecteur conviennent ensemble des ports avant code.

Refuser macros, connexions externes, tables/vues/expressions non qualifiées avant
lecture sous confinement. Résultat typé strict, mémoire/durée/descendants bornés,
pertes signalées avant simulation, permissions après attente, empreinte/provenance,
transaction et annulation existantes. Revue et vrais contrôles positifs obligatoires.

13 octobre 2026 — Besoin commun supplémentaire COORD : util/zip.ts expose
les deux champs existants du répertoire central madeBy/externalAttributes
dans ZipEntry ; aucun nouveau parseur ni extraction. Test existant unit/zip.test.ts
complété pour lire les attributs Unix d’un lien dans une archive réellement
construite. Le refus propre ODB reste dans son précontrôle. Aucun autre chantier
ne modifie ces deux chemins pendant cette adaptation. Revue A/B complémentaire.

13 octobre 2026 — COORD extrait la lecture FD bornée vers util/bounded-file.ts
et conserve l’alias backend/imports/access.ts ; constante 64 Mio commune et alias
TypedImportCell dans core/imports/typed-table.ts/access.ts. Comportement Access
conservé ; utilitaire commun utilisé par le raccord service ODB, pas de duplication.

13 octobre — COORD adapte le helper partagé `src/backend/util/bounded-file.ts`
et ajoute `tests/unit/bounded-file.test.ts` : options noFollow/checkMtime explicites,
défauts Access inchangés, ODB impose les deux pour ses fichiers privés/runtime.
Avis A/B favorable avant édition ; empreintes et copies privées toujours requises.

13 octobre — COORD reprend tests/unit/formats-tiers.test.ts : autoriser
uniquement les deux sources ODB fermées, avec filtres et destinations exacts ;
aucune exception aux exclusions de corpus, empreintes ou fichiers additionnels.
