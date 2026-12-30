/**
 * Constat FDP-07 (audit du 21/12/2026) — lieu du traitement et cadre contractuel des services d'IA : chaque fournisseur du
 * catalogue en porte un ; une connexion locale jointe sur une autre machine, ou un fournisseur joint à une autre adresse
 * que celle proposée, rend « selon l'adresse saisie » ; l'écran le montre (rendu statique, données fictives).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { hostOfDestination, PROCESSING_ZONES, PROVIDER_CATALOG, processingLines, processingPlaceOf } from '../../src/core/providers/catalog';
import { ProcessingPlace, ProcessingPlaceShort } from '../../src/renderer/components/processing-place';
import providersPage from '../../src/renderer/features/providers/ProvidersPage.tsx?raw';
import { withoutTags } from '../helpers/texte-html';

describe('catalogue : lieu du traitement de chaque fournisseur (FDP-07)', () => {
  it('chaque fournisseur porte un lieu et un cadre contractuel', () => {
    for (const d of PROVIDER_CATALOG) {
      expect(PROCESSING_ZONES, d.id).toContain(d.processing.zone);
      // Un fournisseur qui tourne sur le poste n'envoie rien : aucun contrat à demander.
      if (d.runsLocally) expect(d.processing, d.id).toEqual({ zone: 'station', country: null, contract: 'none' });
    }
  });

  it('DeepSeek en Chine, xAI aux États-Unis, Mistral dans l’Union européenne, comptes personnels sans contrat', () => {
    const z = (id: string) => PROVIDER_CATALOG.find((d) => d.id === id)!.processing;
    expect(z('deepseek')).toEqual({ zone: 'china', country: 'Chine', contract: 'unknown' });
    expect(z('xai').zone).toBe('us');
    expect(z('xai')).toEqual({ zone: 'us', country: 'États-Unis', contract: 'no_personal' });
    expect(z('mistral')).toEqual({ zone: 'eu', country: 'France', contract: 'business' });
    expect(z('chatgpt-account').contract).toBe('personal');
    expect(z('claude-code').contract).toBe('personal');
    expect(z('transcription-external').zone).toBe('depends');
  });
});

describe('lieu d’une connexion selon son adresse (FDP-07)', () => {
  it('rien ne part : sur ce poste ; IA « locale » sur une autre machine : selon l’adresse', () => {
    expect(processingPlaceOf({ provider: 'ollama', sendsOutside: false, host: 'localhost:11434' }).zone).toBe('station');
    expect(processingPlaceOf({ provider: 'ollama', sendsOutside: true, host: '192.168.1.20:11434' }).zone).toBe('depends');
  });

  it('adresse proposée : lieu du catalogue ; autre adresse (relais) : selon l’adresse ; libellé accepté comme identifiant', () => {
    expect(processingPlaceOf({ provider: 'DeepSeek', sendsOutside: true, host: 'api.deepseek.com' }).zone).toBe('china');
    expect(processingPlaceOf({ provider: 'openai', sendsOutside: true, host: 'relais.maison.example' }).zone).toBe('depends');
    expect(processingPlaceOf({ provider: 'openai', sendsOutside: true, host: null }).zone).toBe('us');
    expect(processingPlaceOf({ provider: 'inconnu', sendsOutside: true, host: null }).zone).toBe('depends');
  });

  it('hôte lu dans la destination affichée', () => {
    expect(hostOfDestination('hors du poste : api.mistral.ai')).toBe('api.mistral.ai');
    expect(hostOfDestination('hors du poste : 10.0.0.2:8080 (liaison non chiffrée)')).toBe('10.0.0.2:8080');
    expect(hostOfDestination('ce poste (localhost:11434)')).toBeNull();
  });

  it('phrases : transfert hors UE et décision d’adéquation dits en clair', () => {
    expect(processingLines({ zone: 'china', country: 'Chine', contract: 'unknown' }).join(' ')).toMatch(/hors de l’Union européenne vers un pays sans décision d’adéquation/);
    expect(processingLines({ zone: 'us', country: 'États-Unis', contract: 'business' }).join(' ')).toMatch(/décision d’adéquation du 10 juillet 2023/);
    expect(processingLines({ zone: 'eu', country: 'France', contract: 'business' })[0]).toBe('Hébergement annoncé dans l’Union européenne par le fournisseur (ses propres sous-traitants peuvent être ailleurs : à vérifier dans son accord de traitement). Fournisseur établi en France.');
  });
});

describe('écran (FDP-07)', () => {
  it('aperçu d’un envoi vers DeepSeek : lieu, contrat et mise en garde ; rien pour une IA de ce poste', () => {
    const html = withoutTags(renderToStaticMarkup(createElement(ProcessingPlace, { provider: 'DeepSeek', sendsOutside: true, destination: 'hors du poste : api.deepseek.com' })));
    expect(html).toContain('Traitement en Chine');
    expect(html).toContain('aucun accord connu de cette version');
    expect(html).toContain('à confirmer par votre délégué à la protection des données');
    expect(renderToStaticMarkup(createElement(ProcessingPlace, { provider: 'ollama', sendsOutside: false, destination: 'ce poste (localhost:11434)' }))).toBe('');
  });

  it('libellé court des tableaux ; colonne « Lieu du traitement » dans la liste des services', () => {
    expect(withoutTags(renderToStaticMarkup(createElement(ProcessingPlaceShort, { provider: 'mistral', sendsOutside: true })))).toBe('Union européenne (hébergement annoncé) · accord de traitement publié (offre payante)');
    // Relecture indépendante : affirmations nuancées (offre gratuite, abonnement individuel, déploiement « Global » d'Azure).
    expect(processingLines({ zone: 'region', country: 'États-Unis', contract: 'business' }).join(' ')).toMatch(/« Global ».*« Data Zone EU »/);
    expect(processingLines({ zone: 'us', country: 'États-Unis', contract: 'personal' }).join(' ')).toMatch(/Business, Team ou Enterprise/);
    expect(processingLines({ zone: 'us', country: 'États-Unis', contract: 'business' }).join(' ')).toMatch(/offre gratuite ou d’essai/);
    // RGL-08 : l'interdiction de l'accord de xAI est dite avant l'envoi et dans le tableau.
    expect(processingLines(processingPlaceOf({ provider: 'xai', sendsOutside: true, host: null })).join(' ')).toMatch(/interdit de lui envoyer des données personnelles sans l’option « zéro conservation »/);
    expect(withoutTags(renderToStaticMarkup(createElement(ProcessingPlaceShort, { provider: 'xai', sendsOutside: true })))).toContain('données personnelles interdites');
    // Connexions, assistants et moteurs de transcription : la colonne est dans les trois tableaux.
    expect(providersPage.match(/<th>Lieu du traitement<\/th>/g)).toHaveLength(3);
  });
});
