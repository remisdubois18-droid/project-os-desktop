/**
 * RCD-19 (audit du 21/12/2026, chantier Fiabilité des données ; choix du propriétaire du 21/12/2026) : dans les vues qui mélangent
 * plusieurs projets, la référence d'un élément est précédée du code du projet (« SIRH · A-3 ») ; deux « A-3 » de projets différents
 * ne se confondent plus. Règle seule ; son emploi dans les écrans viendra dans un lot suivant.
 */
import { describe, expect, it } from 'vitest';
import { QUALIFIED_REF_SEPARATOR, qualifiedRef } from '../../src/core/domain/qualified-ref';

const nb = (s: string) => s.replace(/ · /g, QUALIFIED_REF_SEPARATOR);

describe('RCD-19 — référence qualifiée', () => {
  it('code du projet devant la référence, espaces insécables', () => {
    expect(qualifiedRef({ code: 'SIRH', name: 'Refonte du SIRH' }, 'A-3')).toBe(nb('SIRH · A-3'));
    expect(qualifiedRef({ code: ' INTRA ', name: 'Intranet' }, 'R-12')).toBe(nb('INTRA · R-12'));
    expect(qualifiedRef({ code: 'SIRH' }, 'A-3')).not.toBe(qualifiedRef({ code: 'INTRA' }, 'A-3'));
  });

  it('sans code : le nom du projet, coupé au-delà de 20 signes ; ni code ni nom : la référence seule', () => {
    expect(qualifiedRef({ code: null, name: 'Portail' }, 'A-1')).toBe(nb('Portail · A-1'));
    expect(qualifiedRef({ code: '', name: 'Déménagement du service informatique' }, 'A-1')).toBe(nb('Déménagement du ser… · A-1'));
    expect(qualifiedRef({ code: null, name: null }, 'A-1')).toBe('A-1');
  });
});
