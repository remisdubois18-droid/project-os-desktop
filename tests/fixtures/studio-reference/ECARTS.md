# Écarts à la référence de non-régression des 19 méthodes fournies

Ce registre est **vide au départ** (état d'avant le Studio, tête `9b17250`). La référence (`*.json` de ce dossier) fige ce que
le moteur rend aujourd'hui, défauts compris (impasses P1, R1, R2 constatées, non corrigées).

Toute modification d'un fichier de référence (changement, ajout ou retrait) doit être déclarée ici, une ligne par fichier, **avant**
que `node scripts/fixtures/regenerer-reference-studio.mjs` accepte de la réécrire. Une ligne n'est valable que pour un contenu
précis : elle porte les 12 premiers caractères de l'empreinte SHA-256 du nouveau contenu (« supprime » pour un retrait), que le
script affiche quand il refuse. Le lot qui change le comportement écrit la ligne et sa raison ; la revue d'ORCH relit ce registre
(moment C du plan : référence SM-02 changée par `ECARTS.md` seulement).

Format d'une ligne : `| AAAA-MM-JJ | fichier.json | sha256:<12 caractères> | lot | raison |`

| Date | Fichier | Empreinte | Lot | Raison |
|---|---|---|---|---|
