# Chantier #6 — candidat de contrôle XLSB/Excel

Date : 14 octobre 2026. Base : `132e18f3004fd6b19712db7f6cad5f50e7263595`.
Branche : `reprise/2026-10-14-formats-windows`. **Chantier ouvert, pas de qualification Windows.**

## Travail réalisé

La reprise traite le volet de contrôle indépendant des exports XLSB. La fixture existante et les tests `documents-xlsb.test.ts` ont été lus ; leurs attentes ne sont pas élargies. Trois jeux sont définis, reprenant les dates 1900/1904 et le modèle XLTX.

Un producteur candidat appelle le véritable exporteur ProjectOS et la préparation SheetJS existante. Il refuse un checkout modifié, une fixture d'identité inattendue et les sorties déjà présentes. Un manifeste n'est écrit qu'après les trois exports. **Ce producteur complet n'a pas été exécuté ici.**

Un observateur PowerShell candidat est écrit pour une instance dédiée d'Excel préinstallé dans une session Windows interactive jetable. Il doit lire les cellules sans sauvegarder et transmettre les observations. **PowerShell et Excel n'ont pas été exécutés ni validés nativement.**

Le comparateur Node est développé et testé. Son oracle ne relit pas le XLSB avec SheetJS : il contient les attentes de la fixture existante, puis compare le futur relevé d'Excel. Il vérifie les valeurs et types, chaînes vides/cellules absentes, nombres et calendriers, texte Unicode, identifiants à zéros initiaux, espaces, fusions et feuilles masquées. Il refuse des preuves incomplètes/incohérentes et ne transforme jamais l'absence d'Excel en réussite.

## Essais réellement exécutés

- `node --test tests/formats-excel/contract.node.mjs` : **80 réussis, 0 échec, 0 ignoré**, Linux x64 / Node 22.16.0 ; même résultat depuis une copie propre.
- Les observations d'Excel des tests sont synthétiques. Les manipulations de fichiers et processus CLI sont réelles. Les tests d'IO utilisent des octets factices explicitement non XLSB ; aucun classeur réel n'a été exporté ou ouvert.
- Contrôle syntaxique des modules JavaScript réussi. Transpilation syntaxique de `prepare-excel-cases.ts` avec TypeScript 5.8.3 sans diagnostic syntaxique ; ce n'est pas un typage complet.
- Producteur lancé sans checkout complet : refus fermé avec code 3, sortie standard vide et aucun répertoire de sortie créé. Aucun téléchargement/installateur de dépendance n'est lancé par le code.
- Les six blobs de code/tests publiés sont comparés aux identifiants Git des fichiers locaux. Les empreintes de journaux figurent dans `validation.json` ; les journaux bruts sont conservés dans l'archive de livraison.

## Décision technique et limites

Le contrôle Excel est distinct des tests applicatifs sur les runners Windows. Microsoft ne recommande ni ne supporte l'automatisation Office dans un contexte non interactif et décrit des risques de blocage. Aucune installation Office sur un runner, aucun service de conversion et aucun coût supplémentaire ne sont créés.

Les réglages de lecture seule et de désactivation des macros ne sont pas un sandbox ; ForceDisable ne désactive pas les macros Excel 4.0. Le candidat n'est prévu que pour les trois fichiers synthétiques frais, avec l'empreinte de manifeste provenant de la préparation contrôlée. Ne pas l'exposer à des documents utilisateur.

Le raccordement aux délais externes, l'identité native d'Excel, l'attestation du compte standard et la vérification de l'arrêt des processus restent à faire avec #5. Le retour de Close/Quit ne prouve pas une terminaison native complète. L'observateur peut se bloquer sur COM ; cette limite n'est pas déclarée résolue.

## Reste à faire pour #6

Le périmètre de l'issue n'est pas réduit : exécuter les vrais exports et Excel, qualifier ONE sous Windows, API/UI et paquet, consentement aux pertes, annulation, refus, destination protégée, persistance et redémarrage ; reprendre la question de licence du lecteur indépendant évoqué historiquement ; réaliser les revues indépendantes, le contrôle multi-branches et la non-régression complète. #4 et #5 restent des dépendances ouvertes.

`SUIVI_REPRISE_PROJECTOS.md` conserve les critères antérieurs et ajoute ceux de ce candidat. #7 reste ouvert avec son incident SIGSEGV non élucidé ; #8 reste à préparer ; #9 reste clôturé uniquement dans son périmètre autonome.

Aucun fichier applicatif existant, workflow, dépendance, licence, mécanisme d'activation ou branche d'origine n'est modifié. Aucun job Actions lancé et aucune fusion dans main. FONC-002 reste partielle et FONC-004 ouverte.

Références Microsoft et procédure détaillée : `scripts/qualification/formats/README.md`. Les tests locaux ne prouvent pas les comportements natifs décrits par ces références.
