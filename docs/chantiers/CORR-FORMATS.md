# Correction FORMATS — Fidélité et couverture

- **Branche** : `codex/corrections-formats`
- **UC** : UC-06, UC-16, UC-23, UC-24, UC-25, UC-26, UC-27, UC-28, UC-40
- **État** : actif
- **Mission** : FONC-001/002/003 et QA-004 limitée aux tests formats-matrix, formats-conversion et formats-libreoffice. Ne jamais déclarer un format couvert sans essai réel ; dépendances et contrats à COORD, parseurs existants réutilisés.

## Fichiers attribués (seuls modifiables)

- `src/core/documents/**`
- `src/core/formats/**`
- `src/backend/modules/documents/**`
- `src/renderer/features/documents/**`
- `src/core/presentations/**`
- `src/core/spreadsheets/**`
- `src/core/imports/mpx.ts`
- `src/core/imports/formats-extra.ts`
- `src/core/imports/ics.ts`
- `src/backend/modules/imports/service.ts`
- `src/renderer/features/imports/**`
- `tests/unit/formats*.test.ts`
- `tests/integration/formats*.test.ts`
- `tests/unit/audit-formats*.test.ts`
- `tests/integration/audit-formats*.test.ts`
- `tests/e2e/audit-formats*.spec.ts`
- `tests/fixtures/formats/**`
- `docs/formats/**`
- `docs/chantiers/CORR-FORMATS.md`

## Journal

2026-10-12 — Revue indépendante de découpage favorable. Aucun autre lot ne modifie ces chemins ; COORD en retire ses propres corrections. Audit original immuable ; commits locaux sans publication. Échantillons fictifs et licences documentées seulement.

2026-10-12 — Extension ICS : service et écran de l’import transférés de R. Réutiliser parseIcs en lecture seule ; contrat imports.ts tenu par COORD. Revue indépendante favorable avant code.
## Extension attribuée par COORD

- `src/backend/modules/imports/service.ts`
- `src/renderer/features/imports/**`

2026-10-12 — Extension ICS approuvée par COORD après revue : réutilisation du lecteur iCalendar des connecteurs,
sans modification de `src/core/connectors/ics.ts`. Contrats `documents.exportOfficeFile` et source `ics` livrés
séparément par COORD ; leurs copies locales servent au typage, exclues des commits de ce chantier.
Les trois attentes anciennes MPP du test `tests/e2e/formats.spec.ts` sont reprises par COORD.

## Livraison de correction

Détail : `docs/formats/CORRECTIONS_AUDIT_2026-10-12.md` ; logs immuables hors dépôt dans
`/workspace/corrections-project-os-2026-10-12/preuves/`.
FONC-001 et FONC-003 corrigés sur branche ; FONC-002 partiel (exports de dix extensions et import ICS, sept
cases encore à faire et MPP binaire explicitement exclu). QA-004 : corrections ciblées, contrôle HTTP non vérifié
si le convertisseur du poste n’atteint pas le témoin. Aucune prétention de recette Windows ou validation globale UC.

### Résultats exécutés

- `formats-office-ics-all` : 19 réussis (dont dix conversions réelles et retours de lecture).
- `formats-e2e` : 1 parcours Electron réussi (export DOT et restriction MPP visible).
- `formats-suite` : 41 fichiers, 554 réussis, 5 ignorés, 3 échecs anciens attendus par les changements
  (MPX CRLF et deux annonces de date maintenant visibles). Réparés ; `formats-reprise-ciblee` : 37 réussis,
  matrice et ses preuves incluses. Les refus et assertions sont conservés/renforcés, aucun test retiré.
- `formats-import-unit` : 40 réussis (lecteur partagé et bornes) ; `formats-import-regressions` :
  7 intégrations VCF/MPX/MSPDI réussies.
- `formats-build` et `formats-types-precommit` : réussis.
- Date de fin ICS malformée : diagnostic ajouté au lecteur partagé par **COORD**, commit `6575823a` ;
  copie locale non commitée, régression dans `formats-ics-final`.

La vérification assemblée relève du moment C. Aucune fusion ni publication effectuée par ce chantier.

### Reprise après contre-revue ICS

2026-10-12 — La contre-revue a reproduit un contournement du refus de récurrence par un nom de propriété
`RECURRENCE-ID` replié. Le contrôle réutilise désormais `unfoldIcs` du lecteur partagé, après normalisation
des fins de ligne LF/CRLF, avant de reconnaître RRULE, RDATE, EXRULE, EXDATE et RECURRENCE-ID.
`formats-ics-folded` : 20 tests d’intégration réussis ; les cinq propriétés sont refusées sans repli,
avec CRLF + espace et avec LF + tabulation, en aperçu puis à l’exécution, sans création d’objet.
`formats-ics-folded-types-3` : contrôle TypeScript réussi.
Les fichiers partagés et contrats de COORD restent exclus du commit.
