/**
 * DOC-2 — écrans des modèles partagés (UC-23, UC-24) : mention « partagé avec l'équipe », avertissement avant diffusion
 * (D-49 / Q2 a : « ce modèle sera visible de tous les membres de l'équipe » ; métadonnées identifiantes d'un modèle importé en
 * les gardant, R-16), message de connexion au point (D-SD-15 B), avertissement macros d'une version de modèle reçue d'un autre
 * membre (D-SD-6 A, même mécanisme que les documents). Rendu sans appel (environnement `node`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: vi.fn() }));

const load = () => import('../../src/renderer/features/documents/TemplateSharing');

describe('avertissement avant diffusion', () => {
  it('modèle partagé importé en gardant ses métadonnées : dit qu’il sera visible de tous et que le nom d’auteur et la société voyagent avec lui', async () => {
    const { DiffusionNotice } = await load();
    const html = renderToStaticMarkup(createElement(DiffusionNotice, { shared: true, keepsIdentifying: true, identifying: ['Auteur : Camille Martin', 'Société : Structure'] }));
    expect(html).toContain('Ce modèle sera visible de tous les membres de l’équipe.');
    expect(html).toContain('métadonnées identifiantes');
    expect(html).toContain('nom d’auteur');
    expect(html).toContain('société');
    expect(html).toContain('Auteur : Camille Martin ; Société : Structure');
    expect(html).toContain('role="alert"');
  });

  it('modèle partagé dont les métadonnées sont retirées : avertit de la diffusion, ne parle pas de métadonnées qui voyagent', async () => {
    const { DiffusionNotice } = await load();
    const html = renderToStaticMarkup(createElement(DiffusionNotice, { shared: true, keepsIdentifying: false, identifying: ['Auteur : Camille Martin'] }));
    expect(html).toContain('Ce modèle sera visible de tous les membres de l’équipe.');
    expect(html).not.toContain('voyagent');
    expect(html).not.toContain('Camille Martin');
  });

  it('gardé mais rien d’identifiant détecté : pas de phrase sur des métadonnées qui n’existent pas', async () => {
    const { DiffusionNotice } = await load();
    const html = renderToStaticMarkup(createElement(DiffusionNotice, { shared: true, keepsIdentifying: true, identifying: [] }));
    expect(html).toContain('Ce modèle sera visible de tous les membres de l’équipe.');
    expect(html).not.toContain('voyagent');
  });

  it('espace individuel : aucun avertissement de diffusion', async () => {
    const { DiffusionNotice, diffusionWarning } = await load();
    expect(renderToStaticMarkup(createElement(DiffusionNotice, { shared: false, keepsIdentifying: true, identifying: ['Auteur : X'] }))).toBe('');
    expect(diffusionWarning({ shared: false, keepsIdentifying: true, identifying: ['Auteur : X'] })).toBeNull();
  });
});

describe('mention « partagé avec l’équipe »', () => {
  it('affichée sur un modèle partagé (liste et fiche), absente sinon', async () => {
    const { SharedBadge } = await load();
    expect(renderToStaticMarkup(createElement(SharedBadge, { shared: true }))).toContain('Partagé avec l’équipe');
    expect(renderToStaticMarkup(createElement(SharedBadge, { shared: false }))).toBe('');
    expect(renderToStaticMarkup(createElement(SharedBadge, { shared: undefined }))).toBe('');
  });
});

describe('connexion au point (D-SD-15 B)', () => {
  it('le message dit que publier et ajouter une version demandent la connexion, et que créer reste possible hors ligne', async () => {
    const { ConnectionNote } = await load();
    const html = renderToStaticMarkup(createElement(ConnectionNote, { shared: true }));
    expect(html).toContain('connecté au point');
    expect(html).toContain('publier');
    expect(html).toContain('nouvelle version');
    expect(html).toContain('créer un modèle reste possible hors ligne');
    expect(renderToStaticMarkup(createElement(ConnectionNote, { shared: false }))).toBe('');
  });
});

describe('avertissement macros d’une version de modèle reçue d’un autre membre (D-SD-6 A)', () => {
  const base = { team: true, me: 'Lou', createdBy: 'Camille', fileName: 'Courrier.docx', notices: ['Contenu actif : Macros (1 module) : du code VBA'], acknowledged: false };

  it('version à macros ajoutée par un autre membre, jamais ouverte sur ce poste : avertir', async () => {
    const { templateNeedsMacroWarning } = await load();
    expect(templateNeedsMacroWarning(base)).toBe(true);
    // Extension à macros sans remarque détaillée : avertir aussi (même repère que les documents).
    expect(templateNeedsMacroWarning({ ...base, fileName: 'Courrier.docm', notices: [] })).toBe(true);
  });

  it('pas d’avertissement : ma propre version, déjà avertie, sans macros, ou hors équipe', async () => {
    const { templateNeedsMacroWarning } = await load();
    expect(templateNeedsMacroWarning({ ...base, createdBy: 'Lou' })).toBe(false);
    expect(templateNeedsMacroWarning({ ...base, acknowledged: true })).toBe(false);
    expect(templateNeedsMacroWarning({ ...base, notices: [] })).toBe(false);
    expect(templateNeedsMacroWarning({ ...base, team: false })).toBe(false);
  });
});
