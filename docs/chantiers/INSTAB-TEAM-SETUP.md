# INSTAB-TEAM-SETUP — Instabilité rare de `tests/e2e/team-setup.spec.ts` : la reproduire avec des traces et trouver la cause

- **Branche** : `claude/instab-team-setup` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-36, UC-42 (passer en équipe, rejoindre une équipe)
- **État** : lancé le 2026-10-27 par ORCH (vague 45). Constat de C2 (1 échec sur ≈ 10 passes) et de C3b (1 sur 33) : `toBeVisible` en échec, « element(s) not found », ≈ 39 à 40 s ; **cause non établie** (le rapport de la passe en échec a été écrasé).
- **Nature** : enquête, **aucune correction de code sans preuve de cause** ; **estimation** [H] : 1 à 3 $.

## Mission

Un échec rare mais réel d'un parcours central (passage en équipe, jonction d'un second poste) peut cacher un vrai défaut de synchronisation ou de dialogue. Le but est **d'établir la cause**.

Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, `node scripts/build.mjs`, `node scripts/ensure-electron.mjs`. Puis :
1. Boucle de passes de `tests/e2e/team-setup.spec.ts` **une par une**, chacune avec sa **propre sortie** (`--output=<dossier distinct par passe>`, `--trace on` ou `retain-on-failure`, reporter `list` et fichier JSON) pour qu'aucune passe n'écrase la précédente ; vise au moins **40 passes**, dont une moitié **sous charge CPU** (quatre boucles `yes > /dev/null` ou équivalent) ; garde le dossier de toute passe en échec.
2. Dès qu'un échec apparaît : lis la trace (étape, ligne du test, capture), les journaux de l'application des deux instances et l'état du point ; **établis la cause réelle** (fichier:ligne du test **et** du code applicatif concerné), dis si c'est un défaut **du test** (attente trop courte, ordre), **du produit** (course entre la jonction et l'affichage, dialogue, événement perdu) ou **de l'environnement**.
3. Si la cause est dans le test : corrige-le **seulement** si la correction est évidente et locale (attente sur un état observable plutôt que sur une durée), sans affaiblir ce que le test prouve. Si elle est dans le produit : **ne corrige pas** ; écris-la en « Demandes au coordinateur » avec la trace et un essai minimal rouge si possible.
4. Si **aucune** reproduction après 40 passes : dis combien de passes exactes, dans quelles conditions, et propose la **surveillance** à garder (par exemple conservation automatique du rapport d'une passe en échec dans le lanceur e2e).

Preuve : nombre exact de passes, nombre d'échecs, conditions, traces citées. **Hors mission** : `src/**` (écrire seulement une demande).

## Fichiers attribués (seuls modifiables)

- `tests/e2e/team-setup.spec.ts` (uniquement une attente rendue observable, si la cause est dans le test)
- `docs/qualite/ANOMALIES.md` (uniquement une entrée si le défaut est établi)
- `docs/chantiers/INSTAB-TEAM-SETUP.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après les constats de C2 et C3b.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
