# Consigne de chantier — L'aperçu d'un envoi reste valable assez longtemps

Défaut trouvé à l'intégration de la demande 233 (23/12/2026). Chantier lancé par la coordination (D-292 : un chantier = une conversation).

- Code du chantier : `accord-envoi`
- Branche : `claude/accord-envoi` (ou celle que ta session impose), partie de `main` à jour
- Modèle et effort : Opus 5.6, effort moyen
- But : une personne qui lit l'aperçu, coche son accord puis envoie n'est plus refusée parce que l'horloge a changé de minute. Aucun envoi ne peut partir deux fois avec le même accord.

## Le défaut

L'accord d'un envoi est l'empreinte de l'aperçu, et cette empreinte contient la minute d'horloge. Un aperçu demandé à 10 h 00 min 55 s est refusé cinq secondes plus tard : « l'aperçu date de plus d'une minute », ce qui est faux. En moyenne, la personne a trente secondes pour lire, cocher et envoyer. Rien ne part à tort, mais il faut tout recommencer.

Trois endroits, même règle :

- messagerie (SMTP) : `stampOf`, `prepared`, `send`, `sendReserved` dans `src/backend/modules/connectors/mail-service.ts` ;
- courriel et invitation Microsoft 365 : `minute`, `mailOutgoing`, `inviteOutgoing`, `deliver` dans `src/backend/modules/connectors/microsoft/service.ts` ;
- dépôt d'un document dans Microsoft 365 : `depositOutgoing`, `depositSend` dans `service-suite.ts`.

## Ce qu'il faut faire, dans cet ordre

1. **Un essai qui montre le défaut** aux trois endroits, avec une horloge fixée (`clockAt` dans `connectors-mail.test.ts` et `conn-m365-outlook.test.ts`) : aperçu à 55 s, envoi à 5 s de la minute suivante.
2. **La correction.** L'envoi se refait avec la minute de l'aperçu, pas avec celle de l'horloge. Piste : essayer la minute courante, puis les précédentes jusqu'à une durée fixée. Autre piste : garder l'aperçu en mémoire avec son heure. Choisis la plus simple qui tient les points 3 et 4, et explique ton choix.
3. **Durée proposée : dix minutes.** Assez pour relire un compte rendu joint, assez court pour qu'un aperçu oublié ne parte pas. Une seule constante pour les trois endroits. Les messages disent la vraie durée. C'est un choix de la coordination, réversible, à écrire dans la demande.
4. **L'usage unique d'abord.** C'est le vrai risque :
   - la messagerie reconnaît un message déjà envoyé par la minute de son **envoi** (`substr(at, 1, 16)`), comparée à celle de l'aperçu. Dès qu'un accord sert à la minute suivante, cette garde ne voit plus rien et le même message partirait deux fois. Garde l'empreinte de l'accord dans la trace, comme le fait déjà `connector_m365_sends`, ou une garde équivalente qui tient après un redémarrage ;
   - un accord dont l'issue est inconnue reste consommé, dans la même minute comme après, avant et après un redémarrage ;
   - deux clics, deux fenêtres : un seul envoi ;
   - les phrases « revoyez l'aperçu à partir de 10 h 01 » doivent rester vraies.
5. **Ce qui annule toujours l'accord** : texte, destinataires, objet, pièce jointe republiée, compte, réunion ou dossier changés depuis l'aperçu.

Un parcours dans l'application : aperçu d'un courriel, attente au-delà d'un changement de minute, envoi réussi, puis second envoi refusé.

## Fichiers

Attribués à ce chantier :

- src/backend/modules/connectors/mail-service.ts, microsoft/service.ts, microsoft/service-suite.ts et leur migration s'il en faut une
- src/renderer/components/send-by-mail/ et src/renderer/features/connectors/microsoft/ : seulement les phrases qui parlent de durée
- les essais des envois ; `minute.ts` (aide des essais) peut disparaître s'il ne sert plus

À ne pas modifier :

- l'apparence des écrans (chantier « Moderniser l'apparence » en cours)
- l'aperçu exigé avant un envoi à une IA (D-344), qui a sa propre règle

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

