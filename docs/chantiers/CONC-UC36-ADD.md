# CONC-UC36-ADD — Conception complémentaire UC-36 : code d'invitation (O2) et clé de récupération (O5)

- **Branche** : `claude/conc-uc36-add` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-36 (comptes et droits), UC-02 (sauvegarde et restauration), UC-42
- **État** : lancé le 2026-10-27 par ORCH (vague 42). Décision **D-52** : O2 « code d'invitation à usage unique », O5 « clé de récupération remise à l'administrateur », O1 « redemander le code à chaque lancement ».
- **Nature** : conception seule, **aucun code**. **Estimation** [H] : 1 à 2 $.

## Mission

Le propriétaire a choisi deux mécanismes que la conception `docs/conception/CODE_PAR_DEFAUT_EQUIPE_2026-10-27.md` n'a pas dessinés (elle recommandait un code provisoire et « aucune porte dérobée »). Conçois-les **à partir du code réel**, en séparant **[lu]**, **[déduit]**, **[proposé]**, **[ouvert]** : `src/backend/modules/access/**` (codes, `setAccountCode`, `selectAccount`, récupération par un autre administrateur), le coffre des secrets (`ctx.secrets`, trousseau, DPAPI), la sauvegarde et la restauration (`restoreWithoutStationData`, ce que contient une archive), `docs/securite/` et `docs/ARCHITECTURE_GUARDRAILS.md`. Document `docs/conception/INVITATION_ET_CLE_RECUPERATION_2026-10-27.md` :
1. **Code d'invitation à usage unique (O2)** : forme (longueur, alphabet lisible, durée de validité), génération par l'administrateur à la création d'un compte, **stockage** (jamais en clair dans la base ni dans le Journal ; empreinte salée comme les codes ?), consommation unique (course entre deux postes, rejeu, expiration), ce que voit la personne au premier choix du compte, relation avec le « jeton du compte » de « Rejoindre une équipe » (même mécanisme, deux ? un seul suffit ?), cas du compte créé hors ligne, de l'invitation perdue ou expirée (réémission tracée), effet sur la réplication (l'invitation est-elle propre au poste ou répliquée ?).
2. **Clé de récupération (O5)** : ce qu'elle protège exactement (réinitialiser le code d'un administrateur quand plus aucun ne le connaît ?), forme (clé aléatoire, affichée **une seule fois** au passage en équipe, à ranger hors de l'application ; impression ou copie ; vérification de saisie), **stockage** côté produit (empreinte seulement, jamais la clé), utilisation (écran, journalisation, effet sur les sessions ouvertes), régénération, révocation, **menaces** (qui la détient a toute la puissance : le dire à l'écran), conflit avec la décision antérieure « aucune porte dérobée » (conception §2.5) : explique pourquoi c'est une récupération **explicite et tracée** et non une porte dérobée, et ce que cela change dans le guide d'administration et `LIMIT_NOTICE`.
3. **Reverrouillage à chaque lancement (O1)** : relis §2.2 de la conception et précise le coût réel de `callerAccount` + écran de reprise (fichiers, essais, effet sur les e2e et la qualité qui supposent la reprise sans code).
4. **Tranches C4 (reverrouillage), C5 (invitation), C6 (clé)** : fichiers, contrats touchés et responsables, essais (rouges d'abord), coût [H], ordre et dépendances avec C1 (noyau) et C2 (écrans) ; décisions qui restent au propriétaire (liste courte, avec recommandation).
5. **Relecture adversariale** de ta propre conception (contournement de l'invitation, vol de la clé, clé affichée deux fois, administrateur désactivé, poste restauré, double consommation).

**Hors mission** : tout code, tout essai modifié, toute commande de test lancée.

## Fichiers attribués (seuls modifiables)

- `docs/conception/INVITATION_ET_CLE_RECUPERATION_2026-10-27.md` (nouveau)
- `docs/chantiers/CONC-UC36-ADD.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après D-52.
2026-10-27 — Lecture du code réel (tête `dd53e9dbb72b4ae386e6bbed89555d85bda980e6`), conception écrite : `docs/conception/INVITATION_ET_CLE_RECUPERATION_2026-10-27.md` (invitation C5, clé C6, reverrouillage C4, relecture adversariale, décisions D-A à D-G). Aucun code, aucun essai lancé. Poussé sur `claude/conc-uc36-add`.

## Demandes au coordinateur

(aucune pour l'instant) — À noter pour ORCH : C4/C5/C6 touchent les mêmes fichiers que `UC36-C1-NOYAU` (actif) ; passage P-6 à accorder **après** fusion de C1 ; paramètres neufs à nommer `…Secret` (`SECRET_PARAM`, `capture.ts:95`).

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
