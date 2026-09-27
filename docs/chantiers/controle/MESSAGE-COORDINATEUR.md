# Message au coordinateur — contrôle des chevauchements (2026-09-27)

> **Contrôle des chevauchements** — branche `claude/youthful-brown-6f5hvz`, état du 2026-09-27 à 00:35 UTC
> (coordination `1e7af4f`). Preuves : `docs/chantiers/controle/audit-2026-09-27.md`. Aucun chevauchement n'est
> « résolu » tant que l'attribution n'est pas reçue et l'intégration vérifiée.
>
> **À résoudre maintenant**
> 1. **Travail poussé mais non intégré, déclaré « intégré »** dans le README des chantiers et dans
>    `LIVRAISONS.md` : A (6 commits : moteur de sauvegarde en flux, ZIP64, annulation), C (3 : fiabilité, exemples de
>    réunions), E (1 : relance 2), F (6 : dont la mesure de performance). Ces relances manquent à « Relances hors
>    coordination ». Pour chacune : intégrer (procédure, moment C) ou abandonner explicitement, sinon ce travail est
>    perdu — et l'écart EC-19 serait refait alors que F l'a mesuré (CH-21).
> 2. **G** (intégration en cours chez toi) : 5 tests de `studio-2.test.ts` cassent sur `63c344c` (versions
>    d'exemple retirées, CH-03) ; `moveFieldToSection` exporté produit des sections vides refusées par le contrat et
>    `studio-form-layout.test.ts` le consacre (CH-02) ; intègre C avant G pour l'exemple « Réunions » (CH-09).
> 3. **F** : conflit `tests/e2e/portfolio.spec.ts`, fichier de F que tu as modifié dans `63c344c` puis `1e7af4f`
>    (CH-04) ; transmets E-7 à F (CH-10).
> 4. **H** (attend ta réponse) : H-5 — règle 5 de `CONTRACTS.md` contre fiche H (CH-19) ; compte rendu CSV à
>    neutraliser comme `src/core/backup/csv.ts` (CH-05) ; référence « texte → valeur » à désigner avant d'intégrer
>    `convert.ts` (CH-06). **Transmets H-3 à D maintenant** : D tourne et modifie justement le contrat `documents.*`.
> 5. **Ordre d'intégration proposé** : D (fin de relance 2 ; CH-06 non concerné, revue faite), E (CH-08 non concerné,
>    revue faite), A, C, puis G, H après H-5 et CH-05, F avec le conflit résolu.
> 6. **Décisions** : ZIP en double (A-7, CH-07) ; capacité de référence (F-4 / E-8 : E et F ont rédigé la même
>    proposition en parallèle, CH-08).
>
> **À intégrer depuis ma branche** (fichiers nouveaux, aucun des tiens ni d'un chantier modifié) :
> `docs/chantiers/controle/**` (registre des responsabilités, procédure, audit, alertes, fiche),
> `scripts/controle/**` (contrôle sans dépendance), `tests/unit/controle-chevauchements.test.ts`,
> `tests/integration/controle-chevauchements.test.ts` (`npm run verify` vert sur ma branche : 329 tests, 23 e2e).
> Puis traite mes questions **CTRL-1 à CTRL-9** (fiche `docs/chantiers/controle/FICHE.md`, au format de
> `docs/coordination/README.md`, à recopier dans `QUESTIONS.md`) : suivi à corriger, règles communes, `ANALYSE.md`
> §4, `CLAUDE.md`, `package.json` (`lint:overlaps` dans `check`).
