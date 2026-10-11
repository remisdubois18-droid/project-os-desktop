# Cahier UI-15 — Documents : retrouver un document et une version ; relais Studio

| | |
|---|---|
| Ticket | UI-15 du lot « UI intuitif » (`LOT_UI_INTUITIF_2026-10-11.md`, §3) |
| Nature | **Cahier de conception** remis à L — aucune réalisation dans ce document |
| Rédigé par | U (tranche D, CH-76), le 2026-10-11, sur l'assemblage `devin/ui-tranche-d` |
| Destinataire | Chantier L (`features/documents/**`) ; le relais Studio reste COORD/R jusqu'au transfert |
| Condition | **Moment B obligatoire** avant toute implémentation : attribution écrite de la zone, contrôle des chevauchements, critères propres à L fixés à partir de ce cahier |
| Cas d'usage | UC-07 à UC-14 (méthodes), UC-23 à UC-28 (documents) |

## 1. Besoin

Deux reproches distincts, un seul cahier :

1. **Documents** : retrouver un document et une version demande de savoir où regarder ; la personne ne comprend pas
   toujours ce qu'elle ouvre (dernière version ? version validée ? copie de travail ?) ni ce que l'action fera
   (aperçu, nouvelle version, ouverture dans Word/LibreOffice).
2. **Relais Studio (« Méthodes »)** : le lien entre le catalogue des méthodes et le projet concret n'est pas dit —
   la personne découvre que sa méthode sert aux documents, aux vues et aux workflows sans qu'aucun écran ne le relie
   au parcours « copier → adapter → simuler → publier → utiliser dans un projet ».

Le cahier impose : **statut, version, provenance, fidélité et actions réelles** visibles ; **aperçu, génération et
éditeur externe distingués** ; **avertissements et limites existants conservés**. Il ne demande **aucune refonte**
des éditeurs (documents, Studio), aucun changement de contrat `documents.*` / `methods.*`, aucune capacité retirée.

## 2. État des lieux vérifié (repères de code, assemblage `devin/ui-tranche-d`)

Ce que l'application fait déjà — le cahier s'appuie dessus, il ne le réinvente pas :

| Existant | Repère |
|---|---|
| Onglet **Documents** du projet : liste, recherche « titre, statut, texte » avec extrait trouvé, case « Afficher les documents archivés », rangée avec référence, type, « · version N » ou « · sans fichier », modèle, badges d'état (« Modifié hors application », « Version N à examiner », « Archivé ») | `src/renderer/features/documents/DocumentsTab.tsx` |
| Document ouvert : statut du workflow, version courante, « Version validée : vN (état « … ») », « Version N à examiner », archivage daté ; boutons « Ouvrir pour modifier » / « Consulter », « Fiche et statut » ; « Régénérer depuis le modèle », « Importer une version… », « Archiver » | `DocumentView.tsx` |
| Table **Versions** : Version (+ « validée », « fichier altéré »), Origine (génération, import, modification externe), Créée (date, auteur, taille), Statut à la création, « Absentes » (valeurs manquantes à la génération) ; actions par version : **Consulter** (lecture seule pour une version passée), **Comparer**, **Aperçu du texte**, **Aperçu fidèle (PDF)**, **Exporter en PDF…**, exports planning | `DocumentView.tsx`, `PreviewFileAction.tsx`, `ExportPdfAction.tsx`, `ExportProjectXmlAction.tsx` |
| **Compte rendu de génération** : modèle et méthode utilisés (versions), emplacements remplis, **valeurs absentes nommées avec la raison** (marqueur surligné dans le document), notices, correspondances à revoir | `DocumentView.tsx` |
| **Écarts avec les données de référence** (divergences) : provenance de chaque écart, « Ouvrir la fiche », application d'une divergence confirmée | `DocumentView.tsx` (`DivergencesPanel`) |
| Copie de travail : « modifié hors application » → « Enregistrer comme nouvelle version » ; « copie supprimée du disque » → recréée à la prochaine ouverture ; synchronisation au retour dans l'application | `DocumentsTab.tsx`, `DocumentView.tsx` |
| Génération : dialogue modèle + **version du modèle** + titre ; les modèles sont publiés par version, correspondances figées | `GenerateDialog.tsx`, `TemplatesPage.tsx` |
| Convertisseur facultatif : état « disponible / incomplet / aucun », « Détecter de nouveau », LibreOffice jamais obligatoire ; refus affiché tel quel ; « Aperçu fidèle (PDF) » montré dans son dossier ; « Exporter en PDF… » écrit un fichier dérivé (jamais une version), remplacement confirmé | `ExportPdfAction.tsx` (`ConverterStatusBlock`), `FormatsPage.tsx` |
| Studio : catalogue (méthode, version, statut brouillon/publiée/dépréciée, origine, nombre de projets), Consulter, **Copier**, Nouvelle version, Exporter, éditeur de brouillon avec **simulation**, publication, dépréciation motivée | `src/renderer/features/studio/StudioPage.tsx`, `DraftEditor.tsx`, `SimulationPanel.tsx` |

## 3. Parcours cible — Trouver un document et une version

**Intention :** « Je cherche la note de cadrage validée en mars » ou « la dernière version du planning ».

1. Depuis l'onglet **Documents** du projet, la recherche porte sur le titre, le statut et le texte des fichiers ;
   chaque résultat montre son extrait. Le vide est distingué : « Aucun document pour l'instant. » n'est pas
   « Aucun document ne correspond à la recherche. ».
2. Chaque rangée annonce déjà l'essentiel : référence, type, **version courante ou « sans fichier »**, statut,
   « Modifié hors application », « à examiner », « Archivé » — la case « Afficher les documents archivés » inclut
   les archivés.
3. Dans le document, la section **Versions** répond « quelle version ? » : la plus récente est sélectionnée par
   défaut ; « validée », « fichier altéré », origine, auteur et statut à la création sont en colonnes. La version
   **validée** reste identifiable et consultable même si une version plus récente existe — l'écart est dit (« La
   version N est plus récente que la version validée vM… »).
4. **Attendu de conception (L)** : la distinction « version courante / version validée / version consultée » doit
   tenir en une lecture de l'en-tête et de la table, sans ouvrir de dialogue — par exemple en gardant les badges
   actuels et en rendant explicite, sur la rangée sélectionnée, « vous consultez la version N (origine, date) ».

## 4. Parcours cible — Générer un document

**Intention :** « Produire le compte rendu prérempli à partir du modèle. »

1. **Générer un document** (onglet Documents, projet actif) : choix du **modèle** et de sa **version** (publiée),
   titre, **Générer** — la version créée porte l'origine « génération », le statut initial du cycle documentaire de
   la méthode et le compte rendu (emplacements remplis, **valeurs absentes nommées avec leur raison** et marquées
   dans le fichier, notices, correspondances à revoir).
2. **Régénérer depuis le modèle** : même dialogue, nouvelle version du document existant ; la version précédente
   est conservée, jamais écrasée.
3. **Sans modèle ni version** : la génération exige un modèle publié ; le dialogue n'offre que les modèles
   utilisables pour la méthode du projet — l'absence de modèle doit être expliquée (« aucun modèle publié pour ce
   type ») plutôt qu'un bouton sans effet.
4. **Attendu de conception (L)** : le compte rendu de génération reste le point de vérité ; toute refonte visuelle
   doit conserver, en texte : modèle + version, méthode + version, nombre d'emplacements remplis, liste des valeurs
   absentes (libellé + raison), notices et correspondances à revoir.

## 5. Parcours cible — Ouvrir une version

**Intention :** « Ouvrir le document pour le modifier » ou « relire la version validée ».

1. **Ouvrir pour modifier** (version courante, document modifiable) ouvre la copie de travail dans l'éditeur du
   poste. Sur un projet clôturé/archivé ou un document archivé, le même geste s'appelle **Consulter** et ouvre en
   lecture seule — l'écran le dit.
2. **Consulter** sur une version passée ouvre cette version en lecture seule (« Version ouverte en consultation
   (lecture seule) »).
3. Au retour dans l'application, un fichier modifié hors application est signalé et proposé en **nouvelle
   version** (« Le fichier a été modifié hors de l'application depuis la version N. Enregistrer comme nouvelle
   version ») — jamais écrasé silencieusement ; une copie de travail supprimée du disque est recréée depuis la
   version N à la prochaine ouverture.
4. **Attendu de conception (L)** : « ce que l'ouverture fera » doit être lisible avant le clic — le libellé du
   bouton (modifier vs consulter) et le message de retour distinguent les deux cas ; aucun chemin ne doit laisser
   croire qu'ouvrir une version passée la modifie.

## 6. Ce que l'écran doit exposer — statut, version, provenance, fidélité, actions réelles

| Information | Attendu |
|---|---|
| **Statut** | Statut du workflow documentaire de la méthode (badge d'état), « Version N à examiner » quand le statut a été donné à une version antérieure, archivage daté. Le statut se change par « Fiche et statut », pas par les actions de fichier. |
| **Version** | Version courante, version validée (+ son état validé), version consultée dans la table — les trois distinguées ; « sans fichier » explicite avant toute génération/import. |
| **Provenance** | Origine de chaque version : génération (modèle + version), import (fichier), modification externe ; auteur et date ; dans les divergences, la provenance de chaque valeur d'écart. |
| **Fidélité** | « fichier altéré » quand l'empreinte ne correspond plus ; copie de travail « modifiée » / « supprimée » signalées ; lecture bornée annoncée (gros fichiers, MC16-R-1) ; aperçu fidèle produit par le convertisseur **nommé**. |
| **Actions réelles** | Chaque bouton fait ce qu'il dit ou explique pourquoi il ne peut pas : convertisseur absent → refus affiché tel quel ; export vers un fichier existant → remplacement confirmé ; type non documentaire → génération impossible expliquée. Aucune action simulée. |

## 7. Trois gestes à ne pas confondre

| Geste | Ce que c'est | Ce que ce n'est pas |
|---|---|---|
| **Aperçu** | « Aperçu du texte » (texte lu, lecture bornée signalée) ; « Aperçu fidèle (PDF) » (PDF produit par le convertisseur facultatif, montré dans son dossier) | Jamais une version, jamais une modification du document |
| **Génération** | Nouvelle version du document produite depuis un modèle publié, avec compte rendu (valeurs absentes nommées) | Pas un aperçu ; pas un remplacement de version existante |
| **Éditeur externe** | Ouverture du fichier dans l'application du poste (Word, LibreOffice…), puis détection des modifications | Pas un rendu intégré ; Project OS n'exécute jamais les macros |

## 8. Avertissements et limites à conserver (aucun ne peut être simplifié ou retiré)

- Macros et contenu actif : signalés à l'import, jamais exécutés ; l'avertissement reste explicite.
- « Retirer les métadonnées identifiantes » ne rend pas anonyme : la limite est écrite au moment du choix.
- Convertisseur facultatif : son absence est dite (« aucun », « incomplet »), le refus du module est affiché tel
  quel (« à faire sur ce poste … »), jamais masqué en un grisé sans raison ; LibreOffice n'est ni fourni ni requis.
- Exports : jamais dans le dossier de l'espace ; un fichier existant n'est remplacé qu'après confirmation ; un
  dossier de destination absent est refusé (règle R-41).
- Lecture bornée : toute coupure de lecture est annoncée (aperçu des pièces, texte rangé pour la recherche).
- Matrice des formats (`docs/formats/MATRICE.md`) : elle fait foi ; une absence de prise en charge est dite, pas
  devinée.
- Projet clôturé/archivé, document archivé, copie invitée : lecture seule affichée, aucune action d'écriture
  proposée.
- « À examiner » : le statut porte sur la version validée ; une version plus récente non examinée le dit.

## 9. Relais Studio — catalogue → copier/adapter → simuler → publier → projet

**Intention :** « Cette méthode fait quoi pour mon projet, et comment l'adapter ? » — sans refonte implicite des
éditeurs (DraftEditor, MethodViewer, SimulationPanel restent les siens).

1. **Catalogue** : la rangée d'une méthode relie ses effets — statut, origine, **nombre de projets** qui
   l'utilisent. Le cahier demande un **relais explicite** : depuis la méthode, comprendre ce qu'elle apporte au
   projet (types, vues, workflows, cycle documentaire) — le **MethodViewer** est le point d'aboutissement naturel ;
   toute aide ajoutée se borne à relier, pas à rééditer la définition.
2. **Copier / adapter** : « Copier » crée un brouillon ; « Nouvelle version » sur une méthode de l'espace. Les
   méthodes fournies restent non modifiables (copier d'abord).
3. **Simuler** : la simulation du brouillon (SimulationPanel) précède la publication ; ses résultats sont lus avant
   de décider.
4. **Publier** : la version publiée est figée ; elle devient choisissable pour un nouveau projet et pour les
   modèles de documents ; la dépréciation (motivée) la retire des nouveaux projets sans rien changer aux existants.
5. **Relais projet** : le projet garde sa version tant qu'une migration explicite n'est pas acceptée ; l'impact
   d'une version sur les champs utilisés par un modèle de document est affiché avant publication (existant).
6. **Attendu de conception (L + COORD/R)** : un texte/lien de relais par étape suffit — « que fait cette méthode
   dans un projet ? », « où la copier pour l'adapter ? », « que change la publication ? ». Aucune réécriture de
   l'éditeur, aucune nouvelle capacité de méthode, aucune méthode fournie publiée par ce lot.

## 10. Critères d'acceptation mesurables (à reprendre par L au moment B)

| # | Critère | Mesure |
|---|---|---|
| A1 | Retrouver un document par titre, statut et texte avec extrait ; vide vs aucun résultat distingués | e2e : recherche « titre », « statut », « texte » → 3 résultats corrects ; « aucun résultat » ≠ « aucun document » |
| A2 | Version courante, validée et consultée distinguées en une lecture | e2e/rendu : les trois marques présentes sans ouvrir de dialogue |
| A3 | Ouvrir : modifier vs consulter lisible avant le clic | libellé du bouton + message de retour corrects pour actif/clôturé/archivé/version passée |
| A4 | Provenance complète par version | colonne Origine présente pour génération/import/modification externe ; auteur + date |
| A5 | Fidélité signalée | « fichier altéré » sur empreinte invalide ; « modifié hors application » → nouvelle version proposée ; copie supprimée → recréation annoncée |
| A6 | Génération : compte rendu complet | modèle+version, méthode+version, remplis, chaque valeur absente (libellé+raison), notices, correspondances à revoir |
| A7 | Convertisseur absent/incomplet : explication, pas de grisé muet | refus affiché tel quel ; état visible dans « Formats pris en charge » ; aucune autre fonction bloquée |
| A8 | Export : hors espace, remplacement confirmé, dossier absent refusé | e2e existant reconduit (règle R-41) |
| A9 | Lecture seule respectée | projet clôturé/archivé, document archivé, copie invitée : aucune action d'écriture proposée |
| A10 | Relais Studio : catalogue → copie → simuler → publier → projet enchaîné sans impasse | e2e : depuis le catalogue, copier un brouillon, simuler, publier, créer un projet sur la version publiée |
| A11 | Aucun avertissement retiré | les messages du §8 sont présents dans le rendu (revue des chaînes) |
| A12 | Matrice des formats respectée | aucune action proposée hors matrice ; absence dite |

## 11. Non-buts et points ouverts

**Non-buts :** édition de document intégrée ; refonte de DraftEditor/MethodViewer ; contrats `documents.*` /
`methods.*` nouveaux ; méthode fournie publiée ; synchronisation des modèles entre postes ; édition Office en
ligne ; validation automatique de contenu. Toute extension exige sa propre demande et son moment B.

**Points ouverts pour L (à trancher au moment B, avec la coordination si besoin) :**

- O1 — forme exacte du « vous consultez la version N » (badge, ligne d'en-tête, état de rangée) ;
- O2 — forme du relais Studio→projet (phrase d'en-tête, lien vers MethodViewer, encart) sans créer un nouvel écran
  par défaut ;
- O3 — cas « aucun modèle publié pour ce type » : message dans le dialogue de génération vs EmptyState dédié ;
- O4 — restitution du compte rendu de génération quand plusieurs versions ont été générées (la plus récente ≤ la
  version consultée est déjà la règle ; la rendre plus visible est permis, la changer est hors scope).

## 12. Recette proposée à L (après implémentation)

Sur un profil isolé (jamais l'espace personnel) : générer depuis un modèle publié avec une valeur absente (compte
rendu complet), importer une version, modifier hors application puis revenir (nouvelle version proposée), ouvrir
la version validée en consultation (lecture seule), convertisseur absent (refus expliqué, rien d'écrit), export
PDF vers un fichier existant (remplacement confirmé), document archivé puis désarchivé, copie invitée en lecture
seule ; Studio : copier une méthode, simuler, publier, créer un projet sur la version publiée, migrer
explicitement. Résultats consignés par scénario, captures à l'appui ; « vérifié » signifie le parcours exécuté sur
le produit assemblé, pas le seul build.

---

*Ce cahier décrit l'existant vérifié et les attendus de conception ; il n'implémente rien. Toute réalisation est
subordonnée à l'attribution de la zone à L et au moment B de `docs/chantiers/controle/PROCEDURE.md`.*
