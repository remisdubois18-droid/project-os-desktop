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
| 2026-11-11 | pret.cinq_temps@2.0.0.json | sha256:b9425ad7b99d | SM-31/SM-32 | Nouvelle version fournie 2.0.0 (méthodes de référence), ajoutée à côté de la 1.0.0 dont la référence ne change pas. |
| 2026-11-11 | pret.cycle_v@2.0.0.json | sha256:65db9301fe08 | SM-31/SM-32 | Nouvelle version fournie 2.0.0 (méthodes de référence), ajoutée à côté de la 1.0.0 dont la référence ne change pas. |
| 2026-11-11 | pret.etapes@2.0.0.json | sha256:1222fd02c55f | SM-31/SM-32 | Nouvelle version fournie 2.0.0 (méthodes de référence), ajoutée à côté de la 1.0.0 dont la référence ne change pas. |
| 2026-11-11 | pret.flux@2.0.0.json | sha256:6fba5e79cfbb | SM-31/SM-32 | Nouvelle version fournie 2.0.0 (méthodes de référence), ajoutée à côté de la 1.0.0 dont la référence ne change pas. |
| 2026-11-11 | pret.iterations_courtes@2.0.0.json | sha256:fafb9ffbb472 | SM-31/SM-32 | Nouvelle version fournie 2.0.0 (méthodes de référence), ajoutée à côté de la 1.0.0 dont la référence ne change pas. |
| 2026-11-11 | pret.services@2.0.0.json | sha256:a6ce255524d6 | SM-31/SM-32 | Nouvelle version fournie 2.0.0 (méthodes de référence), ajoutée à côté de la 1.0.0 dont la référence ne change pas. |
| 2026-11-11 | pret.agilepm@1.0.0.json | sha256:be4b6567aa0a | SM-36 | méthode fournie neuve (AgilePM, format 2) : fichier ajouté, aucun existant modifié |
| 2026-11-11 | pret.safe@1.0.0.json | sha256:1c9125e92d0d | SM-36 | méthode fournie neuve (SAFe, niveau projet et équipes d’équipes, format 2) : fichier ajouté, aucun existant modifié |
| 2026-11-13 | builtin.phases@1.0.0.json | sha256:57c7ac1ce1d2 | V2-2 | Accord au nombre des textes de contrôle de passage (« 2 sur 3 conformes », « 1 élément pour 1 attendu ») : plus de « (s) » dans la sortie du moteur ; seule la phrase change, aucune règle ni décision |
| 2026-11-13 | builtin.phases@1.3.0.json | sha256:40911c37ce3d | V2-2 | Accord au nombre des textes de contrôle de passage (« 2 sur 3 conformes », « 1 élément pour 1 attendu ») : plus de « (s) » dans la sortie du moteur ; seule la phrase change, aucune règle ni décision |
| 2026-11-13 | pret.agile@1.0.0.json | sha256:f14111ec803b | V2-2 | Accord au nombre des textes de contrôle de passage (« 2 sur 3 conformes », « 1 élément pour 1 attendu ») : plus de « (s) » dans la sortie du moteur ; seule la phrase change, aucune règle ni décision |
| 2026-11-13 | pret.agilepm@1.0.0.json | sha256:e0add50ba85f | V2-2 | Accord au nombre des textes de contrôle de passage (« 2 sur 3 conformes », « 1 élément pour 1 attendu ») : plus de « (s) » dans la sortie du moteur ; seule la phrase change, aucune règle ni décision |
| 2026-11-13 | pret.cinq_temps@1.0.0.json | sha256:6002058af352 | V2-2 | Accord au nombre des textes de contrôle de passage (« 2 sur 3 conformes », « 1 élément pour 1 attendu ») : plus de « (s) » dans la sortie du moteur ; seule la phrase change, aucune règle ni décision |
| 2026-11-13 | pret.cinq_temps@2.0.0.json | sha256:1dbe99dd5a96 | V2-2 | Accord au nombre des textes de contrôle de passage (« 2 sur 3 conformes », « 1 élément pour 1 attendu ») : plus de « (s) » dans la sortie du moteur ; seule la phrase change, aucune règle ni décision |
| 2026-11-13 | pret.cycle_v@1.0.0.json | sha256:0dceebcc0820 | V2-2 | Accord au nombre des textes de contrôle de passage (« 2 sur 3 conformes », « 1 élément pour 1 attendu ») : plus de « (s) » dans la sortie du moteur ; seule la phrase change, aucune règle ni décision |
| 2026-11-13 | pret.cycle_v@2.0.0.json | sha256:bf8138cd3f3e | V2-2 | Accord au nombre des textes de contrôle de passage (« 2 sur 3 conformes », « 1 élément pour 1 attendu ») : plus de « (s) » dans la sortie du moteur ; seule la phrase change, aucune règle ni décision |
| 2026-11-13 | pret.etapes@1.0.0.json | sha256:9ae86b5b9b28 | V2-2 | Accord au nombre des textes de contrôle de passage (« 2 sur 3 conformes », « 1 élément pour 1 attendu ») : plus de « (s) » dans la sortie du moteur ; seule la phrase change, aucune règle ni décision |
| 2026-11-13 | pret.etapes@2.0.0.json | sha256:936800214486 | V2-2 | Accord au nombre des textes de contrôle de passage (« 2 sur 3 conformes », « 1 élément pour 1 attendu ») : plus de « (s) » dans la sortie du moteur ; seule la phrase change, aucune règle ni décision |
| 2026-11-13 | pret.flux@1.0.0.json | sha256:bf5b5e69a7ec | V2-2 | Accord au nombre des textes de contrôle de passage (« 2 sur 3 conformes », « 1 élément pour 1 attendu ») : plus de « (s) » dans la sortie du moteur ; seule la phrase change, aucune règle ni décision |
| 2026-11-13 | pret.flux@2.0.0.json | sha256:0eabcfd6d0e4 | V2-2 | Accord au nombre des textes de contrôle de passage (« 2 sur 3 conformes », « 1 élément pour 1 attendu ») : plus de « (s) » dans la sortie du moteur ; seule la phrase change, aucune règle ni décision |
| 2026-11-13 | pret.hybride@1.0.0.json | sha256:af2e970c300b | V2-2 | Accord au nombre des textes de contrôle de passage (« 2 sur 3 conformes », « 1 élément pour 1 attendu ») : plus de « (s) » dans la sortie du moteur ; seule la phrase change, aucune règle ni décision |
| 2026-11-13 | pret.iterations_courtes@1.0.0.json | sha256:606cf29c45a1 | V2-2 | Accord au nombre des textes de contrôle de passage (« 2 sur 3 conformes », « 1 élément pour 1 attendu ») : plus de « (s) » dans la sortie du moteur ; seule la phrase change, aucune règle ni décision |
| 2026-11-13 | pret.iterations_courtes@2.0.0.json | sha256:c318f47613cd | V2-2 | Accord au nombre des textes de contrôle de passage (« 2 sur 3 conformes », « 1 élément pour 1 attendu ») : plus de « (s) » dans la sortie du moteur ; seule la phrase change, aucune règle ni décision |
| 2026-11-13 | pret.safe@1.0.0.json | sha256:d95c2813db54 | V2-2 | Accord au nombre des textes de contrôle de passage (« 2 sur 3 conformes », « 1 élément pour 1 attendu ») : plus de « (s) » dans la sortie du moteur ; seule la phrase change, aucune règle ni décision |
| 2026-11-13 | pret.services@1.0.0.json | sha256:1c6c1d23e4c2 | V2-2 | Accord au nombre des textes de contrôle de passage (« 2 sur 3 conformes », « 1 élément pour 1 attendu ») : plus de « (s) » dans la sortie du moteur ; seule la phrase change, aucune règle ni décision |
| 2026-11-13 | pret.services@2.0.0.json | sha256:a07618dbefad | V2-2 | Accord au nombre des textes de contrôle de passage (« 2 sur 3 conformes », « 1 élément pour 1 attendu ») : plus de « (s) » dans la sortie du moteur ; seule la phrase change, aucune règle ni décision |
