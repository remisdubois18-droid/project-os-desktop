# CONC-UC36-CODE-DEFAUT — Conception : code exigé par défaut en équipe (UC-36)

- **Branche** : `claude/conc-uc36-code-defaut` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-36 (comptes et droits)
- **État** : lancé le 2026-10-27 par ORCH (vague 38). Décision **D-50** : « Oui, par défaut en équipe » (un code est exigé dès qu'un espace d'équipe ou plusieurs comptes existent sur le poste ; retirable en connaissance de cause avec avertissement ; usage individuel inchangé).
- **Nature** : conception seule, **aucun code**. **Estimation** [H] : 1 à 2 $.

## Mission

Établis, **à partir du code réel**, ce que veut dire « un code par défaut en équipe » et ce que coûterait de le construire. Lis `docs/ARCHITECTURE_GUARDRAILS.md`, `docs/conception/COLLABORATION.md`, `docs/revue/PASSE_COMPLETE_2026-10-27.md` (UC-36), et le code de l'authentification : `src/backend/modules/access/**` (ouverture de session, code, verrouillage), `src/core/access/**`, le coffre des secrets, l'écran « Comptes et droits » (`src/renderer/features/access/**`), l'assistant « Passer en équipe » / « Rejoindre une équipe » (`team-setup`). Sépare **[lu]**, **[déduit]**, **[proposé]**, **[ouvert]**.

Réponds par un document `docs/conception/CODE_PAR_DEFAUT_EQUIPE_2026-10-27.md` :
1. **État réel** : où et comment un compte est authentifié aujourd'hui (code ? mot de passe ? session ouverte sans code ?), ce que la configuration permet déjà (« authentification requise » ou équivalent), les valeurs par défaut actuelles et **qui peut les changer**.
2. **Règle proposée** : déclencheur exact (« un espace d'équipe existe » ? « plus d'un compte actif sur le poste » ? les deux ?), moment de la demande (création du second compte, passage en équipe, premier lancement après mise à jour), **que devient un poste déjà en équipe sans code** (rattrapage au prochain lancement ? bandeau ? blocage ?), comment un administrateur retire l'exigence « en connaissance de cause » (texte d'avertissement exact, journalisation), cas du **code oublié** (reprise par un administrateur, aucun contournement caché), usage individuel inchangé.
3. **Effets** : essais existants et e2e qui supposent l'ouverture sans code (liste nominative, à adapter), parcours « Rejoindre une équipe », comptes d'essai du serveur simulé, coffre et trousseau, migration (aucune écriture destructrice), accessibilité de l'écran.
4. **Tranches** (≤ 3) avec fichiers, essais et coût [H] ; contrats partagés touchés et responsables (IDENTITE / K) ; ce qui exige une décision du propriétaire en plus (liste).
5. **Relecture adversariale** de ta propre conception (contournements, verrouillage de tous les administrateurs, double écran de code, compte désactivé).

**Hors mission** : tout code, tout essai modifié, toute commande de test lancée.

## Fichiers attribués (seuls modifiables)

- `docs/conception/CODE_PAR_DEFAUT_EQUIPE_2026-10-27.md` (nouveau)
- `docs/chantiers/CONC-UC36-CODE-DEFAUT.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après D-50.
2026-10-27 — Lecture du code d'authentification (access, coffre, team-setup, e2e) à la tête `3524984e` ; document `docs/conception/CODE_PAR_DEFAUT_EQUIPE_2026-10-27.md` écrit (état réel, règle, effets, 3 tranches 6–10 $ [H], relecture adversariale, décisions O1 à O7). Aucun code, aucun essai lancé.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
