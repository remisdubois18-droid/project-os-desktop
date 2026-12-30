/**
 * Chantier `fuites-message-fournisseur` (sonde P10 de la fiche `assistants-projet-admin`, constat O-2) : un fournisseur
 * qui répond en erreur peut recopier une partie du texte reçu. `httpError` sépare désormais deux textes :
 * - `message` : rendu au seul appelant, sur le moment (message fixe, complété du message du fournisseur) ;
 * - `kept` : seul texte gardé dans une trace, un historique ou un journal — message fixe en français, statut HTTP,
 *   motif reconnu dans une liste fermée de codes ; **aucun texte du serveur**.
 */
import { describe, expect, it } from 'vitest';
import { AssistantError, httpError, parseChatResponse, parseModelsResponse, parseTranscriptionResponse } from '../../src/core/providers';

const SENT = 'budget révisé de 12 345 euros est confidentiel';
const FRAGMENTS = ['12 345', 'confidentiel', 'budget', 'Invalid request near'];

const thrown = (f: () => unknown): AssistantError => {
  try {
    f();
  } catch (e) {
    if (e instanceof AssistantError) return e;
    throw e;
  }
  throw new Error('aucune erreur levée');
};

describe('httpError : rien du texte du serveur dans le texte gardé (sonde P10)', () => {
  it('400 qui recopie le texte envoyé : le texte gardé n’en garde rien ; l’appelant le reçoit sur le moment', () => {
    const body = JSON.stringify({ error: { message: `Invalid request near: ${SENT}`, type: 'invalid_request_error' } });
    const e = httpError(400, body);
    expect(e.kind).toBe('bad_request');
    expect(e.status).toBe(400);
    for (const f of FRAGMENTS) expect(e.kept, f).not.toContain(f);
    expect(e.kept).toMatch(/Requête refusée par le fournisseur \(400\)/);
    expect(e.kept).toMatch(/non conservé/);
    // L'appelant reçoit le message du fournisseur dans la réponse de l'appel (rien n'est stocké par cette fonction).
    expect(e.message).toContain(SENT);
  });

  it('les trois lieux où les protocoles placent le message (chaîne, error.message, message) : jamais gardés', () => {
    for (const body of [JSON.stringify({ error: SENT }), JSON.stringify({ error: { message: SENT } }), JSON.stringify({ message: SENT }), `<html>${SENT}</html>`]) {
      for (const status of [400, 401, 403, 404, 413, 422, 429, 500, 503]) {
        const e = httpError(status, body);
        for (const f of FRAGMENTS) expect(e.kept, `${status} ${body} ${f}`).not.toContain(f);
        expect(e.kept, `${status}`).toContain(`(${status})`);
      }
    }
  });

  it('un code qui recopie le texte envoyé n’est jamais repris : seul un code connu, exactement égal, passe', () => {
    const e = httpError(400, JSON.stringify({ error: { code: SENT, type: `x ${SENT}`, status: SENT, details: [{ reason: SENT }] } }));
    for (const f of FRAGMENTS) expect(e.kept, f).not.toContain(f);
    expect(e.kept).not.toMatch(/Motif/);
    // Casse ou espaces différents : pas un code connu.
    expect(httpError(429, JSON.stringify({ error: { code: ' insufficient_quota' } })).kept).not.toMatch(/Motif/);
    expect(httpError(429, JSON.stringify({ error: { code: 'INSUFFICIENT_QUOTA' } })).kept).not.toMatch(/Motif/);
  });

  it('erreurs de clé, de quota et de modèle restent compréhensibles dans le texte gardé', () => {
    // Statut seul.
    expect(httpError(401, '{"error":{"message":"bad key"}}').kept).toMatch(/Accès refusé par le fournisseur \(401\) : vérifiez la clé enregistrée/);
    expect(httpError(429, '').kept).toMatch(/Limite d’utilisation atteinte \(429\)/);
    expect(httpError(404, '').kept).toMatch(/introuvable \(404\) : vérifiez l’adresse et le modèle/);
    // Codes publiés reconnus (OpenAI, Anthropic, Gemini, Azure) : motif fixe en français.
    const kept = (status: number, error: unknown) => httpError(status, JSON.stringify({ error })).kept;
    expect(kept(429, { message: `You exceeded your current quota ${SENT}`, type: 'insufficient_quota', code: 'insufficient_quota' })).toMatch(/Motif indiqué par le fournisseur : quota ou crédit épuisé\./);
    expect(kept(401, { message: `Incorrect API key provided: sk-ab****wxyz ${SENT}`, code: 'invalid_api_key' })).toMatch(/Motif indiqué par le fournisseur : clé refusée\./);
    expect(kept(404, { message: `The model ${SENT} does not exist`, code: 'model_not_found' })).toMatch(/Motif indiqué par le fournisseur : modèle introuvable\./);
    expect(kept(400, { message: `context ${SENT}`, code: 'context_length_exceeded' })).toMatch(/Motif indiqué par le fournisseur : texte trop long pour le modèle\./);
    expect(kept(401, { type: 'authentication_error', message: `invalid x-api-key ${SENT}` })).toMatch(/Motif indiqué par le fournisseur : clé refusée\./);
    expect(kept(404, { type: 'not_found_error', message: `model: ${SENT}` })).toMatch(/Motif indiqué par le fournisseur : modèle ou ressource introuvable\./);
    expect(kept(429, { type: 'rate_limit_error', message: SENT })).toMatch(/Motif indiqué par le fournisseur : trop de requêtes\./);
    // Gemini : clé invalide rendue en 400, motif dans `details[].reason`.
    expect(kept(400, { code: 400, status: 'INVALID_ARGUMENT', message: `API key not valid ${SENT}`, details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'API_KEY_INVALID' }] })).toMatch(/Motif indiqué par le fournisseur : clé refusée\./);
    expect(httpError(400, JSON.stringify({ error: { code: 400, status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] } })).kind).toBe('auth');
    // Texte trop long : même classe qu'une demande trop volumineuse (D-1266).
    expect(httpError(400, JSON.stringify({ error: { code: 'context_length_exceeded' } })).kind).toBe('too_large');
    expect(kept(429, { code: 429, status: 'RESOURCE_EXHAUSTED', message: SENT })).toMatch(/Motif indiqué par le fournisseur : quota ou limite atteints\./);
    expect(kept(404, { code: 'DeploymentNotFound', message: `The API deployment ${SENT} does not exist` })).toMatch(/Motif indiqué par le fournisseur : déploiement introuvable\./);
    for (const [status, error] of [
      [429, { code: 'insufficient_quota', message: SENT }],
      [400, { status: 'INVALID_ARGUMENT', message: SENT, details: [{ reason: 'API_KEY_INVALID' }] }],
    ] as const) {
      for (const f of FRAGMENTS) expect(kept(status, error), f).not.toContain(f);
    }
  });

  it('une erreur sans texte du fournisseur garde le même texte que celui rendu', () => {
    const e = httpError(503, '');
    expect(e.kept).toBe(e.message);
    const fixed = new AssistantError('timeout', 'Aucune réponse complète.');
    expect(fixed.kept).toBe('Aucune réponse complète.');
    // Redirection : jamais de message du fournisseur, ni rendu ni gardé.
    const r = httpError(302, JSON.stringify({ message: SENT }));
    expect(r.message).not.toContain(SENT);
    expect(r.kept).toBe(r.message);
  });

  it('même séparation par la lecture des réponses : conversation, liste des modèles, transcription', () => {
    const body = JSON.stringify({ error: { message: `Invalid request near: ${SENT}` } });
    for (const e of [thrown(() => parseChatResponse('openai', 400, body, 'm')), thrown(() => parseModelsResponse('anthropic', 400, body)), thrown(() => parseTranscriptionResponse(400, body, 'm'))]) {
      for (const f of FRAGMENTS) expect(e.kept, f).not.toContain(f);
      expect(e.message).toContain(SENT);
    }
  });
});
