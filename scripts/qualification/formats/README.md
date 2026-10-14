# Candidat de recette XLSB avec observation indépendante dans Excel

Chantier #6, 14 octobre 2026. **Non qualifié sous Windows, non intégré, issue ouverte.**
Cette recette complète les tests ONE/XLSB existants ; elle ne les remplace pas.

## Portée

- `prepare-excel.mjs` construit un petit producteur à partir des sources et dépendances verrouillées déjà présentes. Il appelle le vrai `exportXlsbValues` et le vrai `xlsbFixture`, sans nouvelle bibliothèque ni téléchargement.
- Trois cas : XLSX avec calendrier 1900, XLSX avec calendrier 1904 et modèle XLTX. Les sorties sont des XLSB générés par le produit, pas par un second exporteur.
- `observe-excel.ps1` est un **candidat non exécuté** de lecture par Microsoft Excel déjà installé, dans une session Windows interactive et jetable explicitement confirmée. Aucun achat ou installation Office n'est prévu.
- `excel-contract.mjs` compare l'observation à des attentes écrites à partir de la fixture : noms/ordre/visibilité des feuilles, 23 positions par classeur, texte Unicode, chaîne vide contre cellule absente, booléens, nombres, dates, formats, fusion, texte littéral `=2+2`, identifiant à zéros initiaux et espaces.
- L'ouverture et la comparaison sont séparées. `OBSERVED_MATCH` n'atteste ni l'origine cryptographique du rapport, ni l'interface ProjectOS, ni l'identité sous compte standard, ni la qualification Windows du produit.

## Garde-fous et limites

Le producteur exige le SHA exact du checkout, des fichiers suivis propres, le blob immuable de la fixture, le composant SheetJS officiel inchangé et un nouveau répertoire de sortie hors du dépôt. Il conserve les sorties partielles en échec mais n'écrit le manifeste qu'après la réussite des trois exports. Les sources originales et le lockfile sont recontrôlés. Il ne télécharge rien.

L'observateur ne sélectionne que les trois noms de fichiers fixés, à partir d'un manifeste dont l'empreinte doit être transmise séparément par la coordination. Il recontrôle taille et empreinte, refuse les reparse points et garde des handles de lecture sans partage en écriture/suppression pendant les ouvertures. Le Node de comparaison est fourni par chemin absolu, pas recherché dans un PATH élargi.

Excel est créé dans une instance dédiée, sans attachement à une instance utilisateur existante, avec `ReadOnly=true`, `UpdateLinks=0`, événements désactivés, `AutomationSecurity=3`, sans ajout aux documents récents, sans réparation et sans sauvegarde. **Ces réglages ne constituent pas un sandbox** : Microsoft précise notamment que ForceDisable ne désactive pas les macros Excel 4.0. N'utiliser que les exports synthétiques frais du producteur contrôlé ; jamais des documents utilisateur ou un manifeste auto-attesté venant d'un tiers.

Le script appelle Close(false), Quit et libère ses objets COM. Un retour de ces appels **ne démontre pas l'arrêt de tous les processus natifs**. Les délais externes, l'identité du processus Excel et le nettoyage natif doivent encore être reliés à la recette commune du chantier #5. Aucun arrêt par nom ou PID n'est ajouté. Un appel COM bloqué peut rester bloqué ; cette supervision manque encore.

L'automatisation Office sans bureau interactif n'est pas une cible supportée par Microsoft. Ce candidat n'est pas branché sur un service ou un runner Actions non interactif. `UserInteractive` et le commutateur de confirmation ne prouvent pas, à eux seuls, qu'un environnement est qualifié. La disponibilité et la licence Excel de la VM de recette restent à vérifier, sans coût implicitement autorisé.

Le précontrôle Node ne parse pas XLSB : il prouve uniquement la concordance des octets au manifeste. Ses tests de fichiers utilisent explicitement des octets factices, **pas des classeurs fonctionnels**. Une signature ZIP et une empreinte ne prouvent pas la compatibilité Excel.

## Commandes de la recette à intégrer après revue

Sur un checkout complet et propre, avec ses dépendances verrouillées :

```text
node scripts/qualification/formats/prepare-excel.mjs --out C:\qualification-excel\cases --source-sha SHA_SOURCE_RELU
```

Conserver le `manifestSha256` retourné par cette exécution, hors du répertoire d'entrées. Dans une session Windows interactive jetable avec Excel préexistant, après raccordement/qualification de la supervision :

```text
pwsh -NoProfile -File scripts/qualification/formats/observe-excel.ps1 -PreparedDirectory C:\qualification-excel\cases -EvidenceFile C:\qualification-excel\observation.json -NodeExecutable C:\runtime-verifie\node.exe -ManifestSha256 EMPREINTE_RECUE -DisposableSessionConfirmed
node scripts/qualification/formats/verify-excel.mjs --prepared C:\qualification-excel\cases --manifest-sha EMPREINTE_RECUE --observation C:\qualification-excel\observation.json
```

La comparaison retourne 0 pour `OBSERVED_MATCH`, 1 pour `MISMATCH`, 2 pour `NOT_TESTED` et 3 pour une entrée invalide. Les drapeaux de qualification globale restent **false dans tous les cas**. Le code 0 de l'observateur seul indique que ses lectures ont retourné, pas que les données sont correctes.

La suite autonome s'exécute avec :

```text
node --test tests/formats-excel/contract.node.mjs
```

## Validation disponible

80 tests du contrat/comparateur et des entrées/sorties : réussite sous Linux / Node 22.16.0, puis même résultat depuis une copie propre. La syntaxe JavaScript est vérifiée et le producteur TypeScript est transpilé syntaxiquement avec TypeScript 5.8.3, **sans typage complet des dépendances**. L'exporteur réel, PowerShell et Excel n'ont pas été exécutés dans cette livraison.

Aucun test existant n'est retiré, aucun schéma inconnu accepté par défaut, aucun mode One/Formats du lanceur partagé activé. FONC-002 reste partielle, FONC-004 ouverte. Ni les tests ONE/UI/paquet, ni la licence du lecteur indépendant précédemment évoqué dans le journal ne sont réglés par ce candidat.

## Références de conception vérifiées

- Microsoft Workbooks.Open : https://learn.microsoft.com/en-us/office/vba/api/excel.workbooks.open
- Microsoft AutomationSecurity et exception Excel 4.0 : https://learn.microsoft.com/en-us/office/vba/api/excel.application.automationsecurity
- Microsoft Value2 : https://learn.microsoft.com/en-us/office/vba/api/excel.range.value2
- Microsoft HasFormula : https://learn.microsoft.com/en-us/office/vba/api/excel.range.hasformula
- Microsoft XlFileFormat (XLSB = 50) : https://learn.microsoft.com/en-us/office/vba/api/excel.xlfileformat
- Microsoft Date1904 : https://learn.microsoft.com/en-us/office/vba/api/excel.workbook.date1904
- Limites Office non interactif : https://support.microsoft.com/en-us/visio/considerations-for-server-side-automation-of-office
- Source interne : `scripts/sheetjs/fixtures.ts`, blob `375c2125b85dc9bab603eb72f0de73f368d040fe`, et `tests/unit/documents-xlsb.test.ts` de la base `132e18f`.
