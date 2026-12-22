# Consigne de chantier — Restes de l'audit : sécurité de l'application et essais jamais joués

Points de l'audit du 21/12 réglés en partie et restés sans chantier (`VERIFICATION.md`, V-21, SAP-09, SAP-10, FDP-12, EFC-04). Chantier lancé par la coordination (D-292 : un chantier = une conversation).

- Code du chantier : `restes-securite`
- Branche : `claude/restes-securite` (ou celle que ta session impose), partie de `main` à jour
- Modèle et effort : Opus 5.6, effort élevé (sécurité)
- But : ce qui est lancé sur le poste est bien ce qui a été livré ; la page ne joint aucun réseau ; les essais importants tournent vraiment.

## Ce qu'il faut faire, dans cet ordre

1. **Moteurs lancés sans contrôle** (SAP-09). `src/main/trust.ts` contrôle déjà SQLite et `stt-worker.js` par des empreintes écrites à la construction (`scripts/build.mjs`). Étends-le au moteur de transcription (`sherpa-onnx-node` et ses bibliothèques, chargés par `src/backend/stt-worker.ts`) et au Java livré (`src/backend/util/java-runtime.ts`). Mesure le temps ajouté : Java compte des centaines de fichiers ; propose un contrôle qui reste court (une fois par version et par poste, liste d'empreintes elle-même contrôlée) et dis ce qu'il laisse passer. Un fichier modifié ou absent est refusé avec une phrase claire ; le reste de l'application marche. Un essai doit rougir si l'appel du contrôle est retiré.
2. **WebRTC par TCP** (SAP-10, reproduit). Dans la fenêtre principale, l'écran public et les fenêtres d'extension, aucune connexion ne doit sortir, UDP ni TCP. Vérifie que la capture du micro et du son du poste marche toujours. Essai avec une sonde locale qui compte ce qu'elle reçoit.
3. **Essais jamais joués dans le contrôle bloquant** (EFC-04) : passerelle ODB (24), Java livré (4), OneNote natif (9), droits Windows (43). Les trois premiers doivent tourner sous Linux si le composant peut y être préparé ; dis le temps ajouté, dix minutes au plus en tout. Les droits Windows ne tournent que dans la recette Windows, lancée à la main : vérifie qu'ils y sont bien joués et que leur nombre est écrit dans le compte rendu. Le nombre d'essais ignorés a un plafond qui ne remonte pas.
4. **Extension qui lit et qui envoie** (FDP-12). L'avertissement existe. L'expert demandait aussi de limiter la lecture à un seul projet quand l'extension peut envoyer sur le réseau. C'est une décision du propriétaire : écris une proposition de deux options au plus, avec ta recommandation, pose-la dans cette conversation, et continue.
5. **Petits restes** : `tests/e2e/PARCOURS_INSTABLES.md` (ligne `extensions-host` périmée) ; `REMISE_INSTALLATEUR.md` (rappeler d'ajouter l'espace d'essai de chaque version remise).

## Fichiers

Attribués à ce chantier :

- src/main/trust.ts, la partie « sessions et fenêtres » de src/main/main.ts, src/backend/stt-worker.ts, le lancement du moteur de transcription et de Java, scripts/build.mjs, electron-builder.yml si l'inspection du paquet le demande
- .github/workflows/verifications.yml, scripts/ci/, les essais ODB, Java, OneNote et droits Windows
- docs/exploitation/, tests/e2e/PARCOURS_INSTABLES.md

À ne pas modifier (autre chantier ouvert) :

- src/backend/workspace/, src/backend/modules/projectfolder/, src/backend/modules/backup/ (dossiers de projet)
- src/renderer/ (`qualite-code-2`), sauf l'écran des extensions pour le point 4, après la réponse

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à jour au lancement. Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`) et au moins une fois juste avant de rendre.
- Avant de corriger un constat, **vérifie qu'il est toujours vrai** dans le code de `main` (les vagues 1 à 5 en ont déjà corrigé une partie, même sans le dire). S'il ne l'est plus, dis-le dans ton compte rendu avec la preuve.
- La « correction proposée » vient de l'expert de l'audit. C'est une piste, pas un ordre : garde-la si elle tient, adapte-la si le code montre mieux, et explique tout écart.
- **Ne tranche aucune décision du propriétaire.** Quand une correction contredit une décision écrite (`docs/decisions/D-*.md`, `docs/DECISIONS.md`) ou en demande une nouvelle, arrête-toi sur ce point : écris une proposition courte (deux options au plus, avec avantages et risques, en français simple) dans la demande de modification et pose la question au propriétaire dans cette conversation. Continue les autres points en attendant.
- Ne touche pas aux réglages de GitHub (protection de branche, alertes, secrets) : ce sont des gestes du propriétaire.
- **Fichiers** : ne modifie que les fichiers attribués à ton chantier (section « Fichiers »). Un fichier « partagé » se modifie seulement dans la zone indiquée, par des changements courts. Si tu dois sortir de ce périmètre, dis-le dans le compte rendu et garde le changement le plus petit possible.
- Données : aucune perte possible des données existantes. Toute évolution de format reste lisible pour les espaces et fichiers déjà créés (essai de compatibilité à l'appui).
- Aucun secret, mot de passe ou clé dans le code ni dans les essais (valeurs d'essai générées).
- Pas de `npm audit fix`.
- Essais : ajoute ou mets à jour les essais de chaque correction, puis lance les contrôles (`npm run typecheck`, `lint`, `lint:boundaries`, `lint:taille`, `lint:docs`) et les essais des modules touchés. La suite Vitest complète tourne sur GitHub à chaque demande : inutile de la refaire en local. Pour un changement visible à l'écran, ajoute ou adapte un parcours `tests/e2e/` et lance-le dans l'application assemblée (`npm run build` puis `node scripts/run-e2e.mjs tests/e2e/<fichier>.spec.ts --trace off`, qui passe par un écran virtuel sous Linux). Une capture ou un essai simulé ne suffit pas.
- Changement visible par la personne qui utilise l'application : une ligne en français simple dans `docs/guide/NOUVEAUTES.md`, à la fin de la section « 0.9.1 — en préparation » (les conflits de cette section seront réglés à l'intégration).
- `docs/STATUS.md` : ne le modifie que si l'état d'un cas d'usage change.
- Relecture : avant de conclure, fais relire ton différentiel complet par un sous-agent Opus 5.6 distinct, qui n'a pas écrit le code (règle de `CLAUDE.md` pour les niveaux 2 et 3 qui touchent aux données, à la sécurité ou à l'architecture). Corrige ce qu'il trouve de fondé.
- Livraison : pousse ta branche et ouvre **une demande de modification en brouillon** vers `main` (titre en français, corps qui suit le modèle du dépôt s'il existe). Ne la fusionne pas : l'intégration est faite par la coordination après relecture.
- Quota : pas d'essai programmé ni récurrent, pas de passage complet répété sans raison, une seule relance d'un contrôle GitHub.
- Numéro de décision : n'en prends pas toi-même ; la coordination les attribue à l'intégration (écris le texte proposé dans la demande).
- Compte rendu final (dans la demande et dans cette conversation), en français simple, sans jargon : constats traités (avec la référence), fichiers modifiés, commandes de vérification lancées et leurs résultats, limites, décisions encore ouvertes, puis les trois lignes de `CLAUDE.md` (niveau, modèle et effort, vérifications).
- Le rapport d'audit complet : https://claude.ai/artifact/2YpPrhq5TbRyQP7FqBY8to (document « Audit complet de Project OS Desktop (version 0.9.1) »).

