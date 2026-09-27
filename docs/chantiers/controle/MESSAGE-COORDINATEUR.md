# Message au coordinateur — contrôle des chevauchements (2026-09-27)

> **Contrôle des chevauchements** — branche `claude/youthful-brown-6f5hvz`, état du 2026-09-27 à 00:50 UTC
> (coordination `cb19038`). Preuves : `docs/chantiers/controle/audit-2026-09-27.md`.
>
> **Levés avec preuve** : CH-01 (éditeur de formules en double) et CH-03 (tests de G sur les méthodes retirées),
> après ton intégration de G (`89561c8`), vérifiée aussi de mon côté (`npm run verify` sur `0f3e73a` : 345 tests,
> 25 e2e). H-3 (transmise à D) et H-5 (tranchée) sont notées au registre. Rien d'autre n'est levé.
>
> **À résoudre maintenant**
> 1. **Travail poussé mais non intégré, déclaré « intégré »** (README des chantiers, `LIVRAISONS.md`) : A
>    (6 commits : sauvegarde en flux, ZIP64, annulation), C (3 : fiabilité, exemples de réunions), E (1 : relance 2),
>    F (6). Ces relances manquent à « Relances hors coordination ». Intègre ou abandonne explicitement chacune, sinon
>    ce travail est perdu ; en particulier, EC-19 serait refait alors que F a déjà mesuré la performance (CH-21).
> 2. **F** : conflit de fusion sur `tests/e2e/portfolio.spec.ts`, fichier de F modifié par `63c344c` puis `1e7af4f`
>    (CH-04) ; transmets E-7 à F (libellé de charge, CH-10).
> 3. **Studio** : G étant intégré, désigne qui possède ses fichiers (CTRL-10) : défaut résiduel de CH-02
>    (`moveFieldToSection` produit des sections vides refusées par le contrat, et le test le consacre), exemple
>    « Réunions » de C à brancher (CH-09), parties Studio de EC-10 et EC-11.
> 4. **H** (revue indépendante, audit § 7 : « vérification incomplète ») : livre à H la consigne CH-05 (CSV non
>    neutralisé, toujours à `fa20c1f`) ; désigne la référence « texte → valeur » (CH-06, qui retient toute la chaîne
>    d'import) ; consigne dans la fiche H l'autorisation de modifier `tests/e2e/tranche1.spec.ts` (CH-23) ; précise la
>    règle 5 (CH-19, appliquée par H) ; refais la fusion à blanc de `fa20c1f`, e2e compris, avant d'intégrer.
> 5. **Ordre d'intégration proposé** : E (CH-08 non concerné, revue faite), A, C (avant le branchement de CH-09), fin
>    de la relance 3 de D, H, puis F avec le conflit résolu.
> 6. **Décisions** : ZIP en double (A-7, CH-07) ; capacité de référence (F-4 / E-8 : E et F ont rédigé la même
>    proposition en parallèle, CH-08).
>
> **À intégrer depuis ma branche** (fichiers nouveaux, aucun des tiens ni d'un chantier modifié) :
> `docs/chantiers/controle/**` (registre des responsabilités, procédure, audit, alertes, fiche),
> `scripts/controle/**` (contrôle sans dépendance), `tests/unit/controle-chevauchements.test.ts`,
> `tests/integration/controle-chevauchements.test.ts`. Puis traite mes questions **CTRL-1 à CTRL-10** (fiche
> `docs/chantiers/controle/FICHE.md`, au format de `docs/coordination/README.md`) : suivi à corriger, règles
> communes, `ANALYSE.md` §4, `CLAUDE.md`, `package.json` (`lint:overlaps` dans `check`), responsable du Studio.
