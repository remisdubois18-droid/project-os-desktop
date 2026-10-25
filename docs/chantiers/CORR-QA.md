# Correction QA — Recette reproductible

- **Branche** : `codex/corrections-qa`
- **UC** : UC-30, UC-31 ; transversal
- **État** : actif — corrections vérifiées sur branche et contre l’assemblage temporaire ; revue indépendante et intégration finale à faire
- **Mission** : QA-004, reproduire et corriger les tests historiques rouges de l’audit, sans affaiblir leurs assertions ni modifier le produit. Helpers communs : demande préalable à COORD.

## Fichiers attribués (seuls modifiables)

- `tests/integration/sync-flux.test.ts`
- `tests/integration/sync-magasin-espace.test.ts`
- `tests/integration/sync-realign.test.ts`
- `tests/integration/sync-sec-autorite.test.ts`
- `tests/integration/workspace-chemin-long.test.ts`
- `tests/integration/extensions-writes.test.ts`
- `tests/e2e/access-code.spec.ts`
- `tests/e2e/access-consequences-reach.spec.ts`
- `tests/e2e/access.spec.ts`
- `tests/e2e/connectors-mail.spec.ts`
- `tests/e2e/copie-partielle.spec.ts`
- `tests/e2e/extensions-host.spec.ts`
- `tests/e2e/meetings.spec.ts` (uniquement hors de l'adaptation à la console de séance, passage accordé à SCR-F4 le 2026-10-25)
- `tests/e2e/opening-progress.spec.ts`
- `tests/e2e/recordings-micro.spec.ts`
- `tests/e2e/sync.spec.ts`
- `tests/e2e/ux-droits-sans-trace.spec.ts`
- `docs/chantiers/CORR-QA.md`

## Journal

2026-10-12 — Revue indépendante : aucun chevauchement avec DATA/IDENTITE/AUDIO/FORMATS. Contrats produit et helpers partagés maintenus par COORD. Les jeux d’essai des autres lots ne sont jamais modifiés. Aucun test Windows n’est déclaré exécuté depuis Linux.

## Livraison locale du 12 octobre 2026

Corrections des fixtures, assertions et attentes existantes seulement ; aucune source produit modifiée.

- Transport : attente conditionnelle bornée de la disparition des temporaires, au lieu de présumer une fermeture du fichier en 300 ms ; mêmes exigences de réponse 413, absence de contenu et absence de ligne persistée.
- Permissions : umask 0022 établi puis rétabli autour du cas qui exige une création en 0755 ; vérification séparée sous umask initial 0077. Aucun chmod du résultat pour faire réussir son assertion.
- Réalignement : handle SQLite réellement bloquant conservé sous Windows ; refus de renommage EPERM injecté à la frontière du système de fichiers sous POSIX, qui autorise normalement ce renommage. La conservation de la marque et de la copie puis leur promotion après déblocage restent exigées.
- Magasin du point : création explicite du dossier parent de SQLite, comme dans le processus réel.
- Chemins longs : distinction stricte du refus du chemin Windows et de l’archive introuvable POSIX (NOT_FOUND, chemin de l’archive et cause ENOENT conservés). Le verrou malformé attend désormais strictement WORKSPACE_LOCKED et son diagnostic DATA, sans assouplir le refus ni accepter INTERNAL.
- Extension E4 : reproduction de la collision entre fin de l’exécution et accord réseau injecté à la même milliseconde. La fixture ancienne, impossible à créer par l’API actuelle (combinaison réseau/écriture refusée), dispose d’une horloge contrôlée avec événements séquentiels distincts. Toutes ses assertions métier et historiques sont conservées.
- Electron : coffre chiffré temporaire explicite pour les comptes protégés et les postes qui enregistrent un jeton ; aucun repli en clair accepté. Déverrouillage explicite après redémarrage. Sélecteurs de notices non ambigus, libellés de refus de coffre actuels et attente de confirmation IPC de la case « code exigé ».
- Migration à l’ouverture : avec un trousseau OS, parcours automatique d’origine ; avec un coffre applicatif, refus du démarrage tant qu’il est verrouillé, puis déverrouillage et ouverture depuis les récents. Dans les deux branches, progression, annulation, absence de modification et de sauvegarde incomplète, migration finale et sauvegarde complète restent vérifiées.

### Dépendances de coordination

`tests/e2e/app.ts` fournit `ensureTestVault`, livré et typé par COORD, copié localement pour les essais mais exclu du commit QA. Le nouveau diagnostic de verrou dépend de DATA. La vérification contre DATA utilise un clone temporaire de l’assemblage `0712437a4e1902f2eee8966f6b9bb1989d1662bd`, plus les tests QA, sans commit produit.

### Vérifications exécutées

Preuves conservées hors dépôt : `/workspace/corrections-project-os-2026-10-12/preuves/qa-*`.

| Vérification | Résultat |
|---|---|
| 6 fichiers backend contre assemblage DATA, dépendances corrigées isolées (`qa-backend-assemblage`) | **118 PASS, 6 ignorés conditionnels**, 6 fichiers PASS ; 14,61 s |
| Fixture de permissions, umask initial 0077 (`qa-umask077`) | Cas ciblé PASS |
| 11 fichiers Electron (`qa-e2e-1`), puis seul compte protégé corrigé (`qa-e2e-code-2`) | **14 scénarios PASS, 1 ignoré conditionnel** : utilisateur non root désigné pour la seconde campagne sandbox absent. Rejeu du compte protégé PASS, 19,8 s |
| `npm run build` (`qa-build-1`) | PASS |
| `npm run typecheck` (`qa-types-2`) | Aucune erreur QA ou helper ; échec TS2741 du contrat `documents.exportOfficeFile` sans gestionnaire dans la base QA, livraison FORMATS encore attendue. À reprendre dans l’assemblage final. |

Les premiers échecs de mise au point restent dans les logs et `qa-e2e-1-artifacts/`. Les fichiers `extensions-host.spec.ts`, `meetings.spec.ts` et `ux-droits-sans-trace.spec.ts` passent sans modification ; aucune correction spéculative n’y est ajoutée. Le premier passage backend et les rejeux ciblés sont conservés, sans masquer les échecs initiaux.

Les essais exécutés sont Linux. EPERM du renommage est injecté sous POSIX ; le verrou réel Windows reste à éprouver sous Windows. Les parcours ordinaires Electron utilisent le lancement de recette existant avec `--no-sandbox`, distinct du harnais de sécurité des extensions. Cette livraison ne transforme pas les validations matérielles ou Windows manquantes en succès.


### Reprise d’assemblage — compte protégé au redémarrage

Reproduction dédiée sur `3fd6bc87b1f18d9ae4bcc11731440ad3fa31c012`, dans le clone séparé `/workspace/project-os-corr-qa-access-reprise` (branche `codex/corrections-qa-access-reprise`). Aucun fichier ni artefact de la vérification complète en cours n’est modifié.

Le durcissement IDENTITE lit désormais les preuves d’identité du poste au démarrage : avec un coffre applicatif verrouillé, le renderer ouvre réellement « Déverrouiller le coffre ». Le helper de fixture déverrouillait directement le backend, en laissant la promesse de cette invite et sa modale en attente. La navigation du scénario était donc correctement interceptée par la modale. La reproduction instrumentée conserve le texte du dialogue dans `qa-access-reprise-repro.log`, sa capture `qa-access-reprise-dialogue-repro.png` et ses artefacts séparés.

Le scénario lit maintenant l’état du coffre sans le modifier. Sur coffre applicatif, il saisit le mot de passe fictif dans l’invite réelle, clique « Déverrouiller et réessayer » et attend sa fermeture avant de poursuivre. Sur trousseau OS, il exige cet état exact. Toutes les assertions du faux code, de la temporisation, des comptes protégés, de la politique de code, du retrait administrateur et du Journal demeurent. Aucune source produit, aucun helper partagé, aucune protection, aucun clic forcé ni fermeture artificielle de modale.

Vérifications et captures : `/workspace/corrections-project-os-2026-10-12/preuves/qa-access-reprise-*`. Construction et typage complets réussis (`qa-access-reprise-build`, `qa-access-reprise-types`). Rejeu Electron complet corrigé **1 PASS** (`qa-access-reprise-corrige`, 65,9 s), avec vérifications des codes et du Journal jusqu’au bout. Variante exécutée : coffre applicatif Linux ; la branche trousseau OS reste explicitement distinguée, sans être déclarée exécutée ici. La capture de l’invite avant saisie et celle du Journal final sont conservées dans `qa-access-reprise-captures/`.


### Reprise d’assemblage — dépassement HTTP et fin du corps

Diagnostic dans `/workspace/project-os-corr-qa-flux-reprise`, branche `codex/corrections-qa-flux-reprise`, base exacte `5f1b30b83829acf30295ebf2b921f37c4a88d21d`. Aucun fichier ni artefact de l’assemblage actif n’est modifié.

Le premier rejeu des sept scénarios historiques réussit, mais une observation répétée reproduit deux échecs sur douze. Le témoin attendait `drain` après son dernier `write` avant d’appeler `end`. Après la réponse 413 anticipée, cet événement peut ne plus venir : le client conserve `writableEnded=false`, `writableNeedDrain=true` et `writableLength=0`, tandis que le serveur attend toujours la fin d’un corps `complete=false`. Les événements, tailles du temporaire et copies exactes des témoins instrumentés sont conservés dans les preuves `qa-flux-reprise-observe*`.

Le dernier fragment utilise désormais `req.end(chunk)` ; tous les fragments précédents respectent toujours la contre-pression. Même quantité d’octets envoyés, même borne de nettoyage de 10 s, mêmes assertions 413, fichier, temporaire et base. La répétition identique corrigée réussit **12/12**, puis les sept scénarios historiques réussissent **7/7** ; typage complet réussi. Aucun allongement de délai.

COORD a également identifié et repris le défaut produit connexe : un client qui laisse volontairement le corps ouvert après 413 pouvait retenir le temporaire jusqu’à la fin du corps. Le cas adversarial ajouté ici envoie `CONTENT_MAX_BYTES + 1` octets sans jamais appeler `end`, vérifie 413 et le corps incomplet, puis exige le retrait du temporaire et l’absence de ligne avant toute fermeture volontaire du client. Son `req.destroy()` est réservé au `finally`, après assertions. Ce cas est **rouge sur l’ancien serveur** (`qa-flux-reprise-adversarial-rouge`, temporaire encore présent après 10 s). Le serveur reste hors attribution QA ; la correction produit et son commit sont fournis par COORD.


Après intégration du correctif serveur COORD `79c48dd9ef1dd76f2aca2c31c1279f496f2afd0e` (merge local `3217260e27a3f2ac0186b88a5572bbb6b6c9acc7`), les **8 scénarios réussissent** (`qa-flux-reprise-vert`, 8,0 s) et le typage complet réussit (`qa-flux-reprise-types-assemblage`). Le cas adversarial passe sans fermeture volontaire préalable du client. Le commit QA contient seulement ce test et cette fiche ; le serveur provient exclusivement de COORD. Les preuves sont sous `/workspace/corrections-project-os-2026-10-12/preuves/qa-flux-reprise-*`. Le log intermédiaire nommé `qa-flux-reprise-serveur-corrige` reste un second rouge sur `5f1b30b8`, comme l’indique son fichier de métadonnées : il a précédé la fusion effective, après le refus du fast-forward ; il ne constitue pas la vérification du serveur corrigé.

2026-10-25 — ORCH (P-6, annoncé) : passage accordé à SCR-F4 sur `tests/e2e/meetings.spec.ts` (adaptation à la console de séance SCR-S1) ; CORR-QA est terminé, aucun commit non intégré sur ce fichier.
