/**
 * Tranche s06-versions (mandat D-288, vague 10, ligne S06) : règle pure du regroupement en versions des fichiers d'un dossier
 * importé (`src/core/imports/plan.ts`). Trois fichiers « PV recette v1 », « v2 » et « final » deviennent les trois versions d'un
 * seul document, dans l'ordre du nom puis de la date du fichier ; un conflit de date et un nom ambigu sont dits ; aucune fusion
 * n'a lieu hors de ce qui est montré (deux fichiers seulement s'ils partagent le nom sans la marque et l'extension).
 */
import { describe, expect, it } from 'vitest';
import { groupDocumentVersions, versionMarker, versionOrderNotes, type VersionFile } from '../../src/core/imports/plan';

/** Date locale (les messages disent l'heure du poste). */
const at = (day: number, hour = 9, minute = 0) => new Date(2026, 2, day, hour, minute).toISOString();
const f = (fileName: string, modifiedAt: string): VersionFile => ({ fileName, modifiedAt });

describe('S06 — marque de version lue dans le nom du fichier', () => {
  it('reconnaît v1, V2, version 3, v1.2 et les marques de version finale', () => {
    expect(versionMarker('PV recette v1')).toEqual({ base: 'PV recette', rank: [1], final: false });
    expect(versionMarker('PV recette V2')).toEqual({ base: 'PV recette', rank: [2], final: false });
    expect(versionMarker('PV recette_v3')).toEqual({ base: 'PV recette', rank: [3], final: false });
    expect(versionMarker('PV recette - version 4')).toEqual({ base: 'PV recette', rank: [4], final: false });
    expect(versionMarker('PV recette (v1.2)')).toEqual({ base: 'PV recette', rank: [1, 2], final: false });
    expect(versionMarker('PV recette final')).toEqual({ base: 'PV recette', rank: [], final: true });
    expect(versionMarker('PV recette - définitif')).toEqual({ base: 'PV recette', rank: [], final: true });
    expect(versionMarker('PV recette VF')).toEqual({ base: 'PV recette', rank: [], final: true });
  });

  it('ne lit pas de marque dans un nom sans séparateur, ni quand rien ne reste devant', () => {
    expect(versionMarker('PV recette')).toBeNull();
    expect(versionMarker('Inventaire2026')).toBeNull();
    expect(versionMarker('v2')).toBeNull();
    expect(versionMarker('final')).toBeNull();
    expect(versionMarker('Prévisionnel')).toBeNull();
    // « vers » est un mot courant : « … vers 2030 » n'est pas une version (relecture indépendante).
    expect(versionMarker('Stratégie numérique vers 2030')).toBeNull();
    expect(groupDocumentVersions([f('Stratégie numérique vers 2030.docx', at(3)), f('Stratégie numérique.docx', at(4))])).toEqual([]);
  });
});

describe('S06 — regroupement des fichiers d’un dossier', () => {
  it('trois versions d’un PV : un seul groupe, dans l’ordre v1, v2, final, sans remarque', () => {
    const groups = groupDocumentVersions([
      f('PV recette final.docx', at(9)),
      f('Planning.xlsx', at(2)),
      f('PV recette v2.docx', at(5)),
      f('PV recette v1.docx', at(3)),
    ]);
    expect(groups).toEqual([{ title: 'PV recette', files: ['PV recette v1.docx', 'PV recette v2.docx', 'PV recette final.docx'], notes: [] }]);
  });

  it('ordre du nom d’abord (v10 après v9), la date ensuite', () => {
    const groups = groupDocumentVersions([f('CR v10.docx', at(1)), f('CR v9.docx', at(2)), f('CR v1.2.docx', at(3)), f('CR v1.10.docx', at(4))]);
    expect(groups[0]!.files).toEqual(['CR v1.2.docx', 'CR v1.10.docx', 'CR v9.docx', 'CR v10.docx']);
  });

  it('conflit de date : une v2 plus ancienne que la v1 est signalée, l’ordre du nom est gardé', () => {
    const [g] = groupDocumentVersions([f('PV recette v1.docx', at(5, 14, 30)), f('PV recette v2.docx', at(3, 8, 5)), f('PV recette final.docx', at(9))]);
    expect(g!.files).toEqual(['PV recette v1.docx', 'PV recette v2.docx', 'PV recette final.docx']);
    expect(g!.notes).toEqual([
      '« PV recette v2.docx » (modifié le 03/03/2026 à 08:05) est plus ancien que « PV recette v1.docx » (modifié le 05/03/2026 à 14:30) : vérifiez l’ordre des versions.',
    ]);
  });

  it('nom ambigu : un fichier sans marque est placé en premier et signalé', () => {
    const [g] = groupDocumentVersions([f('PV recette v2.docx', at(5)), f('PV recette.docx', at(3))]);
    expect(g!.files).toEqual(['PV recette.docx', 'PV recette v2.docx']);
    expect(g!.notes).toEqual(['« PV recette.docx » ne porte pas de numéro de version : placé en premier, vérifiez l’ordre des versions.']);
  });

  it('nom ambigu : deux fichiers de même marque sont rangés par date et signalés', () => {
    const [g] = groupDocumentVersions([f('PV recette version 2.docx', at(6)), f('PV recette v2.docx', at(5)), f('PV recette v1.docx', at(3))]);
    expect(g!.files).toEqual(['PV recette v1.docx', 'PV recette v2.docx', 'PV recette version 2.docx']);
    expect(g!.notes).toEqual(['« PV recette v2.docx » et « PV recette version 2.docx » portent la même marque de version : rangés d’après la date du fichier, vérifiez l’ordre des versions.']);
  });

  it('aucune fusion silencieuse : autre extension, autre nom, fichier seul ou sans marque restent séparés', () => {
    expect(groupDocumentVersions([f('PV recette v1.docx', at(3)), f('PV recette v2.pdf', at(4))])).toEqual([]);
    expect(groupDocumentVersions([f('PV recette v1.docx', at(3)), f('PV livraison v2.docx', at(4))])).toEqual([]);
    expect(groupDocumentVersions([f('PV recette v1.docx', at(3))])).toEqual([]);
    expect(groupDocumentVersions([f('PV recette.docx', at(3)), f('PV recette.DOCX', at(4))])).toEqual([]);
    // Un ancien format n'est pas mêlé au format récent (la conversion décide de l'extension du document).
    expect(groupDocumentVersions([f('PV recette v1.doc', at(3)), f('PV recette v2.docx', at(4))])).toEqual([]);
  });

  it('même nom sans casse ni accents, extension sans casse : un seul groupe, titre du premier fichier', () => {
    const [g] = groupDocumentVersions([f('Procès-verbal V1.DOCX', at(3)), f('proces-verbal v2.docx', at(4))]);
    expect(g).toEqual({ title: 'Procès-verbal', files: ['Procès-verbal V1.DOCX', 'proces-verbal v2.docx'], notes: [] });
  });

  it('plusieurs groupes, rangés par titre', () => {
    const groups = groupDocumentVersions([f('CR v1.docx', at(1)), f('CR v2.docx', at(2)), f('Arrêté v1.pdf', at(1)), f('Arrêté v2.pdf', at(2))]);
    expect(groups.map((g) => g.title)).toEqual(['Arrêté', 'CR']);
  });
});

describe('S06 — remarques sur un ordre corrigé par Claire', () => {
  it('l’ordre choisi est relu : un conflit de date apparaît ou disparaît avec lui', () => {
    const v1 = f('PV recette v1.docx', at(5));
    const v2 = f('PV recette v2.docx', at(3));
    expect(versionOrderNotes([v2, v1])).toEqual([]);
    expect(versionOrderNotes([v1, v2])).toHaveLength(1);
    expect(versionOrderNotes([v1, v2])[0]).toContain('est plus ancien que « PV recette v1.docx »');
  });

  it('un conflit se compare à la plus récente des versions qui précèdent', () => {
    const notes = versionOrderNotes([f('A v1.docx', at(9)), f('A v2.docx', at(10)), f('A v3.docx', at(4))]);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain('« A v3.docx » (modifié le 04/03/2026 à 09:00) est plus ancien que « A v2.docx »');
  });
});
