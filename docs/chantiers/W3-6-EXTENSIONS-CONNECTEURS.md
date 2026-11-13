# W3-6 — Vague 3 de l’audit avant diffusion : extensions, fournisseurs, assistants et connecteurs livrés

**Étape** : parcours joués et poussés ; essais complets passés (résultats ci-dessous). **Statut** : aucun défaut de produit constaté ; quatre observations et deux limites déclarées (section « Observations »). **État** : branche `claude/w3-6-extensions-connecteurs`, créée depuis `claude/scr-integration` (`96d9dddb`).

Décision de cadrage : D-220 (`docs/DECISIONS.md`). Repère : parcours 5 de `docs/STATUS.md` ; guide `docs/guide/10`, `11`, `12`. Hors parcours, confirmé : connecteurs par familles (CF, en pause), grille des droits, équipe complète (SD), méthodes fournies figées.

## Étape 0 — parcours et écrans traversés

Chaque parcours est joué **par l’écran** dans l’application assemblée (Electron réel, `node scripts/build.mjs` puis `node scripts/run-e2e.mjs`), fenêtre de 1366 × 768. À chaque écran, l’essai contrôle : les mots (aide `tests/e2e/w3-6-aide.ts` : pas de « (s) », d’apostrophe droite, de « dérogation », de « Phase », d’anglais courant, de clé technique), l’absence de défilement horizontal, le focus visible au clavier. Une relance de l’application est jouée au milieu de chaque parcours.

**Décor préparé par l’API, faute de pouvoir le faire à l’écran** (dit ici, comme demandé) : la création du projet témoin et de ses actions de départ ; les fichiers `.posext`, CSV, XLSX, MPX, XML et `.mpp` (fabriqués par le harnais) ; les dialogues natifs de fichier (simulés) ; les serveurs WebDAV, CalDAV et d’assistant (simulés, locaux, sans authentification : aucun coffre réel dans le conteneur).

| Fichier d’essai | Écrans traversés | Ce qui est joué |
|---|---|---|
| `tests/e2e/w3-6-extensions.spec.ts` | Extensions (vide), installation (inspection, accord des permissions), détail, désinstallation, Projets | Clavier (Tab, Entrée, Échap, le focus ne quitte pas la fenêtre, il revient au bouton) ; fichier qui n’est pas une extension : refus en français ; extension de contenu installée ; extension à permission : l’installation attend l’accord et la portée ; relance ; accord retiré ; désinstallation sans rien retirer ; le projet reste ouvrable |
| `tests/e2e/w3-6-fournisseurs.spec.ts` | Fournisseurs, réglage, accord par assistant, onglet « Assistants » d’un projet | Adresse fermée : message utile ; essai réussi ; activation refusée sans accord (rien d’enregistré) ; accord au clavier ; relance ; aperçu des données, panne du serveur dite en français, nouvel envoi, proposition rejetée ; retrait (désactivation) : plus d’envoi possible |
| `tests/e2e/w3-6-connecteurs-fichiers.spec.ts` | Connecteurs, nouvelle connexion, analyse, conflit | CSV existant : UTF-16 refusé avec conseil, correspondances, première synchronisation, relance, conflit tranché ; XLSX : feuille choisie, décision « prise » bloquée tant que la confirmation n’est pas cochée |
| `tests/e2e/w3-6-connecteurs-reseau.spec.ts` | Connecteurs (WebDAV, CalDAV) | WebDAV : adresse invalide, panne du serveur au test, essai réussi, première synchronisation, relance, politique ; CalDAV : connexion, analyse sans écriture, application, relance, « rien à synchroniser » sans nouvelle écriture |
| `tests/e2e/w3-6-imports.spec.ts` | Import (quatre étapes), Projets | CSV, XLSX, MPX et XML de projet importés dans quatre nouveaux projets ; `.mpp` refusé clairement sans table de colonnes ; relance : les quatre projets sont là |

## Journal des défauts

Aucune ligne : aucun essai rouge pour une bonne raison produit n’a été obtenu. Les échecs rencontrés pendant l’écriture venaient tous des essais eux-mêmes (libellé d’une portée, fiche refermée après relance, bouton « Nouvel import » à cliquer avant un second import, absence d’un bouton plutôt que sa désactivation) et ont été corrigés dans les essais, sans rien affaiblir. Aucun fichier de `src` n’a été modifié ; aucune mutation à constater.

Un essai a révélé une **fausse garde** dans mon propre premier jet : « l’onglet Assistants disparaît après la désactivation » passait par hasard (assertion d’absence évaluée avant le chargement). Le produit garde l’onglet quand le projet a des envois (comportement prévu, en tête de `AssistantsTab.tsx`) ; l’essai vérifie maintenant ce qui est vrai : « Aucun assistant activé » et plus de zone d’envoi.

## Observations (aucune n’est retenue comme défaut ; à arbitrer par une personne)

1. **Mot technique** : le refus d’un fichier UTF-16 dit « octets nuls (UTF-16 sans marque ou fichier binaire) » même quand le fichier porte une marque UTF-16 ; le conseil (« enregistrez-le en CSV UTF-8 ») est juste, la première partie est du jargon pour un chef de projet. Un essai existant (`imports-refus.spec.ts`) fige « octets nuls » ; pas de correctif tenté.
2. **Accessibilité** : ce même refus est un paragraphe sans rôle d’alerte (il n’est pas annoncé par un lecteur d’écran) ; les erreurs d’autres écrans (import, extension, connexion) ont bien `role="alert"`.
3. **Mot « ZIP »** : le refus d’un fichier d’extension illisible parle d’« archive ZIP attendue » ; compréhensible, mais technique.
4. **Banque d’écran** : sans trousseau, le bandeau « Aucun coffre chiffré en service » reste en haut de tous les écrans de ce conteneur ; c’est le comportement prévu (poste sans coffre), il consomme une bande de l’écran à 1366 × 768.

## Restitution — ce qui n’a pas été joué

- **Jamais vu par une personne ni sous Windows** : tout est joué sous Linux (Electron réel, xvfb), par essais automatiques.
- **Coffre réel et authentification** : les serveurs simulés n’exigent aucune authentification ; le mot de passe ou le jeton dans le coffre du poste n’est pas exercé (aucun trousseau dans le conteneur).
- **Extension qui exécute du code** : l’accord, la portée, l’échec explicite sans environnement isolé et le retrait sont joués ; l’exécution isolée réussie ne l’est pas (conteneur sans isolation vérifiée, `extensions.isolation` indisponible). La vérification de sécurité X4 reste « non faite ».
- **Compte en lecture** : non joué (grille des droits exclue du lot).
- **Connecteurs par familles (CF)** : non joués, en pause (décision du propriétaire du 2026-11-12). Messagerie IMAP/SMTP : seule la création du compte est couverte par un essai existant (`connectors-mail.spec.ts`) ; non rejouée ici.
- **Fournisseurs réels** : aucun ; serveur d’assistant simulé uniquement.
- **Pas de comparaison visuelle** de chaque écran à d’autres tailles que 1366 × 768 ; contraste des couleurs non mesuré.

## Résultats des essais complets (tête de la branche, conteneur du Cloud, Linux)

- **`npx vitest run`** : 6 fichiers en échec sur 1 497, **19 essais en échec**, 15 638 réussis, 147 ignorés, 1 échec attendu. Les 19 échecs sont tous dans les familles annoncées comme connues : `formats-matrix` (preuve ODB, 1), `documents-one` (4), `formats-pieces` (unitaire 1, intégration 1), `one-wasm-component` (10), `one-wasm-parity` (2) — faute d’outils dans le conteneur. Aucun échec hors de ces familles.
- **`node scripts/run-e2e.mjs`** (complet) : **592 réussis, 2 en échec, 9 ignorés, 1 non joué** (43,5 minutes). Échecs : `documents-one` (ONE, faute d’outils dans le conteneur ; connu) et `f1b-signature-fichier` (instable connu). Le « non joué » n’a pas été identifié nommément dans la sortie ; je ne l’explique pas. Les sept essais `w3-6-*` sont réussis dans ce passage.
- `npm run typecheck` : à 0.

Aucun défaut de produit ne m’est attribuable ; aucune Demande ouverte. Rien n’est vu par une personne ni sous Windows.
