# Consigne de chantier — Données personnelles et confidentialité

Audit complet du 21/12/2026 (version 0.9.1, construction e1751fd). Chantier lancé par la coordination le 21/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `donnees-personnelles` · vague 3
- Branche : `claude/audit2112-donnees-personnelles`, partie de `main` à `e1751fd7b2b279fd21e278c6a09b4081e785f198`
- Modèle et effort : Opus, effort élevé. Niveau 2, effort élevé. Données personnelles : `CLAUDE.md` demande Opus en effort élevé.
- But : Que les données personnelles ne traînent pas hors de l'espace chiffré et que l'anonymisation avant envoi à une IA couvre les cas sensibles.

## Ordre de travail

1) SAP-01, FDP-06. 2) FDP-07, SAP-13. 3) Propositions FDP-08 à FDP-10.

## Fichiers

Attribués à ce chantier :

- src/renderer/features/meetings/common.ts et la conservation du brouillon dans MinutesPanel.tsx (SAP-01)
- src/main/secret-clipboard.ts (SAP-13)
- src/core/providers/anonymize.ts, src/backend/modules/providers/anonymize.ts, docs/qualite/MESURE_ANONYMISATION.md (FDP-06)
- src/core/providers/catalog.ts, src/renderer/features/providers/ (FDP-07)
- docs/exploitation/RGPD.md (propositions)

Partagés avec un autre chantier (zone limitée) :

- src/renderer/features/meetings/MinutesPanel.tsx : seulement la conservation du brouillon. Navigation réorganise la page de la réunion.

À ne pas modifier (autre chantier) :

- src/backend/workspace/lock.ts (Fiabilité, FDP-15)
- src/renderer/shell/Welcome.tsx (Premiers pas)

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à la révision `e1751fd7b2b279fd21e278c6a09b4081e785f198` (fusion de la demande 144). Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`).
- Avant de corriger un constat, **vérifie qu'il est toujours vrai** dans le code de `main` (il a pu être corrigé depuis le 21/12). S'il ne l'est plus, dis-le dans ton compte rendu avec la preuve.
- La « correction proposée » vient de l'expert de l'audit. C'est une piste, pas un ordre : garde-la si elle tient, adapte-la si le code montre mieux, et explique tout écart.
- **Ne tranche aucune décision du propriétaire.** Quand une correction contredit une décision écrite (`docs/decisions/D-*.md`, `docs/DECISIONS.md`) ou en demande une nouvelle, arrête-toi sur ce point : écris une proposition courte (deux options au plus, avec avantages et risques, en français simple) dans la demande de modification et pose la question au propriétaire dans cette conversation. Continue les autres points en attendant.
- Ne touche pas aux réglages de GitHub (protection de branche, alertes, secrets) : ce sont des gestes du propriétaire.
- **Fichiers** : ne modifie que les fichiers attribués à ton chantier (section « Fichiers »). Un fichier « partagé » se modifie seulement dans la zone indiquée, par des changements courts. Si tu dois sortir de ce périmètre, dis-le dans le compte rendu et garde le changement le plus petit possible.
- Données : aucune perte possible des données existantes. Toute évolution de format reste lisible pour les espaces et fichiers déjà créés (essai de compatibilité à l'appui).
- Aucun secret, mot de passe ou clé dans le code ni dans les essais (valeurs d'essai générées).
- Pas de `npm audit fix`.
- Essais : ajoute ou mets à jour les essais de chaque correction, puis lance au minimum `npm run check`. Pour un changement visible à l'écran, ajoute ou adapte un parcours `tests/e2e/` et lance-le dans l'application assemblée (`npm run build` puis `node scripts/run-e2e.mjs tests/e2e/<fichier>.spec.ts --trace off`, qui passe par un écran virtuel sous Linux). Une capture ou un essai simulé ne suffit pas.
- Changement visible par la personne qui utilise l'application : une ligne en français simple dans `docs/guide/NOUVEAUTES.md`, à la fin de la section « 0.9.1 — en préparation » (les conflits de cette section seront réglés à l'intégration).
- `docs/STATUS.md` : ne le modifie que si l'état d'un cas d'usage change.
- Relecture : avant de conclure, fais relire ton différentiel complet par un sous-agent Opus distinct, qui n'a pas écrit le code (règle de `CLAUDE.md` pour les niveaux 2 et 3 qui touchent aux données, à la sécurité ou à l'architecture). Corrige ce qu'il trouve de fondé.
- Livraison : pousse ta branche et ouvre **une demande de modification en brouillon** vers `main` (titre en français, corps qui suit le modèle du dépôt s'il existe). Ne la fusionne pas : l'intégration est faite par la coordination après relecture.
- Compte rendu final (dans la demande et dans cette conversation), en français simple, sans jargon : constats traités (avec la référence), fichiers modifiés, commandes de vérification lancées et leurs résultats, limites, décisions encore ouvertes, puis les trois lignes de `CLAUDE.md` (niveau, modèle et effort, vérifications).
- Le rapport d'audit complet : https://claude.ai/artifact/2YpPrhq5TbRyQP7FqBY8to (document « Audit complet de Project OS Desktop (version 0.9.1) »). Les textes utiles sont recopiés ci-dessous.

## Constats à traiter

### SAP-01 — Notes de séance non enregistrées copiées en clair dans le stockage local de Chromium, hors de la base chiffrée

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Le texte tapé dans les notes de séance et les corrections du compte rendu est copié à chaque frappe dans le stockage local de Chromium. Ce stockage est un fichier en clair du profil, hors de la base chiffrée. Il reste après la fermeture de l'espace et de l'application.
- Preuve relevée : Code : src/renderer/features/meetings/common.ts:70-101 (writeLocalCopy, clé project-os.meetings.unsaved.*), SessionPanel.tsx:31 et 83 (notes par point, notes générales), MinutesPanel.tsx:46 et 83 (compte rendu). Essai sondes/sap-stockage-local.spec.ts : note « NOTE-NON-ENREGISTREE-SAP-2 sanction disciplinaire envisagee » tapée (capture 03), workspace.close puis fermeture de l'application. Résultat : chaîne retrouvée en clair dans <userData>/Local Storage/leveldb/000003.log ; absente du dossier de l'espace.
- Correction proposée par l'expert : Retirer localStorage de common.ts et MinutesPanel.tsx. Garder la copie de secours dans la base chiffrée (table propre au poste, comme meeting_private_notes) par une méthode meetings.saveRecovery. Au démarrage, effacer les clés project-os.meetings.unsaved.* existantes puis appeler session.clearStorageData({ storages: ['localstorage'] }).
- Référentiel : OWASP ASVS 4.0.3 V8.2.2 (pas de donnée sensible dans le stockage du navigateur) et V8.1.1

### SAP-13 — Lien de réunion copié comme secret non exclu de l'historique du presse-papiers Windows

- Gravité : Mineure · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : DON-08
- Constat : Le lien est effacé après 60 secondes s'il est encore là. Il n'est pas marqué pour être exclu de l'historique ni de la synchronisation du presse-papiers Windows.
- Preuve relevée : src/main/secret-clipboard.ts:29 (effacement après 60 s) ; aucune écriture des formats ExcludeClipboardContentFromMonitorProcessing ni CanIncludeInClipboardHistory (recherche dans src/main : aucun résultat).
- Correction proposée par l'expert : Dans SecretClipboard.copy, sous Windows, écrire aussi clipboard.writeBuffer('ExcludeClipboardContentFromMonitorProcessing', Buffer.alloc(0)) et 'CanIncludeInClipboardHistory' à 0, dans la même écriture.
- Référentiel : OWASP ASVS 4.0.3 V8.3.4

### FDP-06 — Le masquage avant l'IA ne repère ni les mentions de santé ni les mots de passe, et ne les signale pas à l'aperçu

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : Nouveau (voisin de RES-04)
- Note de la contre-vérification : La partie « noms écrits sans civilité » est une limite acceptée par le propriétaire (docs/qualite/MESURE_ANONYMISATION.md). Ne restent que les mentions de santé et les mots de passe.
- Constat : Le masquage ne reconnaît que les personnes de la liste, les noms précédés d'une civilité et quelques formats (courriel, téléphone, adresse, IBAN, NIR). Un nom écrit sans civilité, une mention de santé ou un mot de passe partent tels quels si la personne valide l'aperçu.
- Preuve relevée : Essai direct de maskText (src/core/providers/anonymize.ts:741), compilé avec esbuild et lancé sous Node (/tmp/claude-0/s/213637089936/scratchpad/audit-app/FDP/anon/essai.ts). « Jean-Pierre Dubois (agent du service état civil) » et « dubois jean-pierre » restent en clair. « arrêt maladie… (dépression) » reste en clair. « 192.168.1.20 » et « mot de passe Admin2026! » restent en clair. En revanche, « Mme Fatima Benali », la date de naissance, l'adresse, le téléphone, les courriels, le NIR et l'IBAN sont masqués.
- Correction proposée par l'expert : Dans src/core/providers/anonymize.ts : (1) masquer toute suite « Prénom Nom » ou « nom prénom » reconnue par un dictionnaire de prénoms français (fichier INSEE des prénoms, libre) ; (2) ajouter des classes « santé » (lexique : arrêt maladie, congé maladie, handicap, dépression, grossesse…), « adresse IP » et « secret » (mot de passe, clé, jeton) ; (3) quand une donnée de santé est détectée, bloquer l'envoi par défaut avec un message clair. Ajouter ces cas à docs/qualite/MESURE_ANONYMISATION.md.
- Référentiel : RGPD art. 9, 25 et 32 ; CNIL, recommandations sur l'IA (2024-2025), fiche « Minimiser les données »

### FDP-07 — Aucune information sur le pays de traitement des services d'IA proposés, dont DeepSeek et xAI

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : La page « Services d'IA » propose 12 services, dont DeepSeek (Chine) et xAI Grok, au même rang que Mistral. Rien n'indique le lieu de traitement, l'existence d'un contrat de sous-traitance, ni si un transfert hors de l'Union européenne a lieu. La transcription externe envoie la voix, qui ne peut pas être masquée.
- Preuve relevée : src/core/providers/catalog.ts:194-207 (entrée deepseek : defaultBaseUrl https://api.deepseek.com, aucun champ de lieu ni de cadre juridique). Recherche sans résultat de « Union européenne », « hors UE » ou « transfert » dans src/renderer/features/providers et src/core/providers. Capture 12 : la liste ne montre que « hors du poste » ou « sur ce poste ».
- Correction proposée par l'expert : Ajouter au catalogue un champ « lieu du traitement » (UE, pays avec décision d'adéquation, hors UE sans adéquation) et un champ « contrat de sous-traitance proposé par le fournisseur (oui/non, lien) ». Afficher ces champs dans la liste et dans l'aperçu avant envoi. Pour un service hors UE sans adéquation, exiger une case « Ma collectivité a autorisé ce transfert ». Permettre à la DSI de masquer des fournisseurs par un réglage du poste.
- Référentiel : RGPD art. 28, 30 et 44 à 46 ; CNIL, « Transferts de données hors UE »

### FDP-08 — Aucun geste pour rassembler ou pseudonymiser les données d'une personne ; le Journal garde l'ancien nom

- Gravité : Mineure · effort estimé : M · traitement : **proposition seulement (ne pas coder sans accord du propriétaire)**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Outils RGPD dans le produit : décision du propriétaire. Proposition seulement.
- Note de la contre-vérification : Gravité ramenée à mineure (droit à l'effacement limité en mission de service public, art. 17.3 ; registre et analyse d'impact relèvent de la collectivité).
- Constat : Retirer une personne de la liste ne touche ni aux éléments, ni aux commentaires, ni au Journal. Renommer garde l'ancien nom comme alias. Après le retrait, la recherche retrouve encore le nom dans un commentaire. Le Journal garde « avant : Agent CANARI…-EFF » et le texte du commentaire. Aucune fonction ne rassemble ce qui concerne une personne.
- Preuve relevée : src/core/contracts/api/people.ts:77-87 (« l'ancien nom devient une autre écriture de la fiche », « aucun élément… n'est touché »). Essai fdp03 : people.remove réussit ; search.run rend encore « comment:Action suivie:comment » ; backup.auditQuery rend changes [{field: fields.responsable, before: 'Agent CANARI-AUDIT-7319-EFF'}] et data « Texte après : Relancer Agent CANARI-AUDIT-7319-EFF lundi ».
- Correction proposée par l'expert : Ajouter dans la fiche d'une personne deux gestes. (1) « Tout ce qui la concerne » : recherche des noms et alias dans les champs, commentaires, notes, comptes rendus et Journal, avec export chiffré. (2) « Pseudonymiser » : remplacer partout le nom et ses alias par « Personne n° X », y compris dans les champs changes et data du Journal, par le même mécanisme de jeton que l'effacement définitif (D-326), en gardant la chaîne d'empreintes vérifiable (payload_sha256 conservé). Tracer l'opération sans le nom.
- Référentiel : RGPD art. 12, 15, 17 et 25 ; CNIL, « Respecter les droits des personnes »

### FDP-09 — Aucune durée de conservation pour les projets clos, les personnes et le Journal

- Gravité : Mineure · effort estimé : M · traitement : **proposition seulement (ne pas coder sans accord du propriétaire)**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Même chose que FDP-08.
- Note de la contre-vérification : Gravité ramenée à mineure (même raison que FDP-08).
- Constat : Seuls le son et les transcriptions ont une règle de conservation. Les projets clos ou archivés, les fiches des personnes, les commentaires et le Journal sont gardés sans limite. Aucun rappel ne propose d'effacer un projet clos depuis longtemps.
- Preuve relevée : src/core/contracts/api/recordings.ts:64 (RETENTION_KINDS = ['audio', 'transcript']). Aucun autre réglage de conservation dans src/core/contracts/api/core.ts (seul l'événement 'recording_retention'). L'effacement d'un projet existe (trash.purgeProject) mais reste manuel.
- Correction proposée par l'expert : Ajouter dans Paramètres une rubrique « Durées de conservation ». Proposer par exemple : projets clos, 5 ans après la clôture, puis archivage chiffré ou effacement ; Journal, même durée que son projet. Afficher un rappel dans « Mon travail » quand un projet dépasse la durée, avec l'aperçu et l'effacement définitif existant (D-379). Réutiliser la mécanique d'aperçu et d'empreinte de recordings.applyRetention.
- Référentiel : RGPD art. 5.1.e et 25 ; CNIL, guide « Les durées de conservation » (2020) ; référentiel des archives publiques (tri et élimination)

### FDP-10 — Aucune trame de registre des traitements, d'analyse d'impact ou de mention d'information livrée avec l'outil

- Gravité : Mineure · effort estimé : M · traitement : **proposition seulement (ne pas coder sans accord du propriétaire)**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Même chose que FDP-08.
- Note de la contre-vérification : Gravité ramenée à mineure (même raison que FDP-08).
- Constat : Le dépôt et l'aide ne fournissent ni fiche de registre (art. 30), ni trame d'analyse d'impact (art. 35), ni mention d'information type pour les agents et les participants. L'enregistrement et la transcription des réunions, la notation de l'influence des personnes et l'envoi à une IA sont pourtant des traitements qui demandent une analyse d'impact selon la liste de la CNIL.
- Preuve relevée : Recherche de « AIPD », « analyse d'impact », « registre des traitements » et « RGPD » dans docs/ (hors archive) et src/renderer : aucun résultat utile. La seule notice est celle des enregistrements (recordings.setNotice), à rédiger par la personne.
- Correction proposée par l'expert : Livrer docs/exploitation/RGPD.md avec : (1) une fiche de registre préremplie (finalités, catégories de données, durées, destinataires, transferts selon les services activés, mesures de sécurité) ; (2) une trame d'analyse d'impact pour le module Enregistrements et l'assistant IA ; (3) une mention d'information type pour les participants. Ajouter dans Paramètres un bouton « Exporter la fiche du registre », rempli à partir des réglages réels du poste (services d'IA, connecteurs, durées).
- Référentiel : RGPD art. 13, 30 et 35 ; CNIL, liste des traitements soumis à analyse d'impact (délibération 2018-327) ; outil PIA de la CNIL
