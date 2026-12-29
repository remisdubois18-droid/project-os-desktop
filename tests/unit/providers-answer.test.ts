/**
 * Lecture de la réponse du fournisseur (UC-41, tranche ap-T1a) : fonction pure. Texte brut, sources vérifiées par
 * égalité avec les références envoyées (A10), réponse sans source signalée (A11), `proposals` ignorée, traces sans
 * message du fournisseur.
 */
import { describe, expect, it } from 'vitest';
import { keptFailureText, readAnswer, ANSWER_MAX_CHARS, WARNING_CUT, warningUnknownRefs } from '../../src/backend/modules/providers/answer';
import { AssistantError } from '../../src/core/providers';
import { parseChatResponse } from '../../src/core/providers/protocols';

const entries = [
  { ref: 'A-12', itemId: 'item-12' },
  { ref: 'A-3', itemId: 'item-3' },
];
const read = (raw: string, extra: Record<string, unknown> = {}) => readAnswer(raw, { entries, ...extra });
const okOf = (raw: string, extra: Record<string, unknown> = {}) => {
  const r = read(raw, extra);
  if (!r.ok) throw new Error(`réponse refusée : ${r.error.message}`);
  return r.answer;
};

describe('format JSON {answer, sources}', () => {
  it('texte et sources lus ; source existante = vérifiée avec son objet ; source inexistante = non vérifiée sans objet', () => {
    const a = okOf(JSON.stringify({ answer: 'Deux actions bloquent [A-12].', sources: ['A-12', 'A-77'] }));
    expect(a.text).toBe('Deux actions bloquent [A-12].');
    expect(a.sources).toEqual([
      { ref: 'A-12', verified: true, itemId: 'item-12' },
      { ref: 'A-77', verified: false, itemId: null },
    ]);
    expect(a.noVerifiedSource).toBe(false);
    expect(a.warnings).toEqual([]);
  });

  it('bloc ```json toléré, sources en objets { ref } et avec crochets', () => {
    const a = okOf('Voici :\n```json\n{"answer":"ok","sources":[{"ref":"[A-3]"}]}\n```');
    expect(a.sources).toEqual([{ ref: 'A-3', verified: true, itemId: 'item-3' }]);
  });

  it('vérification par égalité, jamais par sous-chaîne : « A-1 » citée alors que seul « A-12 » existe → non vérifiée', () => {
    const a = okOf(JSON.stringify({ answer: 'x', sources: ['A-1', 'a-12', ' A-12 extra', 'A-120'] }), { entries: [{ ref: 'A-12', itemId: 'i' }] });
    expect(a.sources.every((s) => !s.verified && s.itemId === null)).toBe(true);
    expect(a.noVerifiedSource).toBe(true);
  });

  it('source forgée par un nom hérité de l’objet (`__proto__`, `constructor`) : non vérifiée', () => {
    const a = okOf(JSON.stringify({ answer: 'x', sources: ['__proto__', 'constructor', 'toString'] }));
    expect(a.sources.map((s) => s.verified)).toEqual([false, false, false]);
  });

  it('doublons de sources réunis ; au plus 50 sources', () => {
    const many = Array.from({ length: 80 }, (_, i) => `Z-${i}`);
    const a = okOf(JSON.stringify({ answer: 'x', sources: ['A-12', 'A-12', '[A-12]', ...many] }));
    expect(a.sources.filter((s) => s.ref === 'A-12')).toHaveLength(1);
    expect(a.sources.length).toBeLessThanOrEqual(50);
  });

  it('réponse sans aucune source vérifiée : signalée comme telle (étiquette et mention)', () => {
    for (const raw of [JSON.stringify({ answer: 'Je pense que oui.', sources: [] }), JSON.stringify({ answer: 'Peut-être.' }), JSON.stringify({ answer: 'x', sources: ['A-77'] })]) {
      const a = okOf(raw);
      expect(a.noVerifiedSource).toBe(true);
      expect(a.notices.join(' ')).toContain('Aucune source vérifiée');
    }
  });

  it('Administration : la mention d’une réponse sans source parle des méthodes, jamais du projet ; Projet inchangé', () => {
    const admin = okOf(JSON.stringify({ answer: 'x', sources: [] }), { assistant: 'administration' });
    expect(admin.noVerifiedSource).toBe(true);
    expect(admin.notices).toContain('Aucune source vérifiée : cette réponse ne s’appuie sur aucune méthode publiée envoyée.');
    expect(admin.notices.join(' ')).not.toContain('du projet');
    const project = okOf(JSON.stringify({ answer: 'x', sources: [] }), { assistant: 'project' });
    expect(project.notices).toContain('Aucune source vérifiée : cette réponse ne s’appuie sur aucun élément du projet envoyé.');
    expect(okOf(JSON.stringify({ answer: 'x', sources: [] })).notices).toContain('Aucune source vérifiée : cette réponse ne s’appuie sur aucun élément du projet envoyé.');
  });

  it('mention fixe : une source citée montre d’où vient l’information, pas qu’elle est exacte', () => {
    const a = okOf(JSON.stringify({ answer: 'x', sources: ['A-12'] }));
    expect(a.notices).toContain('Une source citée montre d’où vient l’information, pas qu’elle est exacte.');
    expect(a.noVerifiedSource).toBe(false);
    expect(a.notices.join(' ')).not.toContain('Aucune source vérifiée');
  });
});

describe('clé `proposals` ignorée', () => {
  it('aucune proposition lue ni créée : ni clé, ni texte, ni compteur', () => {
    const r = okOf(JSON.stringify({ answer: 'Réponse.', sources: ['A-12'], proposals: [{ title: 'TEMOIN-PROPOSITION', type: 'action' }], actions: [{ title: 'TEMOIN-ACTION' }] }));
    expect(JSON.stringify(r)).not.toContain('TEMOIN');
    expect(r).not.toHaveProperty('proposals');
    expect(Object.keys(r).sort()).toEqual(['noVerifiedSource', 'notices', 'sources', 'text', 'warnings']);
    expect(r.text).toBe('Réponse.');
  });

  it('une réponse qui ne contient que `proposals` n’est pas une réponse', () => {
    const r = read(JSON.stringify({ proposals: [{ title: 'TEMOIN-PROPOSITION' }] }));
    expect(r.ok).toBe(false);
  });
});

describe('texte brut', () => {
  it('balisage rendu tel quel en texte : ni interprété, ni retiré, ni encodé', () => {
    const html = '<img src=x onerror=alert(1)> **gras** [lien](javascript:alert(1)) <script>x</script> &amp;';
    const a = okOf(JSON.stringify({ answer: html, sources: [] }));
    expect(a.text).toBe(html);
  });

  it('caractères de contrôle et marques de sens d’écriture retirés ; sauts de ligne et tabulations gardés', () => {
    const a = okOf(JSON.stringify({ answer: 'a\u0000b\u0007c‮d\n\te⁦f', sources: [] }));
    expect(a.text).toBe('abcd\n\tef');
  });

  it('la mention de contexte partiel est dans la réponse elle-même', () => {
    const notice = 'Réponse fondée sur un contexte partiel : 7 éléments « Risque » au-delà de la limite de taille.';
    const a = okOf(JSON.stringify({ answer: 'Réponse.', sources: ['A-12'] }), { partialNotice: notice });
    expect(a.text).toBe(`Réponse.\n\n${notice}`);
  });

  it('sans contexte partiel : le texte n’est pas modifié', () => {
    expect(okOf(JSON.stringify({ answer: 'Réponse.' }), { partialNotice: null }).text).toBe('Réponse.');
  });
});

describe('réponse hors format', () => {
  it('prose acceptée avec avertissement fixe ; références [X-n] relevées et vérifiées par égalité', () => {
    const a = okOf('Les actions [A-12] et [A-77] bloquent.');
    expect(a.text).toBe('Les actions [A-12] et [A-77] bloquent.');
    expect(a.warnings).toEqual(['Réponse hors du format attendu.', warningUnknownRefs(['A-77'])]);
    expect(a.sources).toEqual([
      { ref: 'A-12', verified: true, itemId: 'item-12' },
      { ref: 'A-77', verified: false, itemId: null },
    ]);
  });

  it('prose longue bornée à 20 000 caractères, avec avertissement', () => {
    const a = okOf('y'.repeat(ANSWER_MAX_CHARS + 500));
    expect(a.text.length).toBeLessThanOrEqual(ANSWER_MAX_CHARS);
    expect(a.warnings).toContain('Réponse hors du format attendu.');
    expect(a.warnings.length).toBeGreaterThan(1);
  });

  it('JSON coupé (maxTokens) : avertissement, aucune source vérifiée', () => {
    const a = okOf('{"answer":"Les actions [A-12] bloquent le jalon et', {});
    expect(a.warnings).toContain('Réponse hors du format attendu.');
    expect(a.sources.some((s) => s.verified)).toBe(false);
    expect(a.noVerifiedSource).toBe(true);
  });

  it('réponse vide, blanche ou de réponse nulle : échec avec message fixe', () => {
    for (const raw of ['', '   \n ', '{"answer":"  "}', '{"answer":42}', '{}']) {
      const r = read(raw);
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error).toBeInstanceOf(AssistantError);
        expect(r.error.kind).toBe('invalid_response');
      }
    }
  });
});

describe('traces sans message du fournisseur', () => {
  it('le texte gardé d’une erreur du fournisseur est `kept`, jamais le message qui recopie la requête', () => {
    const e = new AssistantError('bad_request', 'Le fournisseur refuse : TEMOIN-RECOPIE-TITRE', 400, 'Le fournisseur a refusé la demande (400) : détail montré à l’envoi seulement.');
    const kept = keptFailureText(e);
    expect(kept).toBe(e.kept);
    expect(kept).not.toContain('TEMOIN');
  });

  it('une erreur quelconque (non classée) : texte fixe, son message n’est jamais recopié', () => {
    const kept = keptFailureText(new Error('boom TEMOIN-RECOPIE-TITRE'));
    expect(kept).not.toContain('TEMOIN');
    expect(kept).toMatch(/non conservé/);
    expect(keptFailureText('chaîne TEMOIN')).not.toContain('TEMOIN');
    expect(keptFailureText(undefined)).toMatch(/non conservé/);
  });

  it('une réponse refusée ne recopie pas le texte du fournisseur dans le message ni dans le texte gardé', () => {
    const r = read('{"answer":"   ","note":"TEMOIN-RECOPIE-TITRE"}');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.message).not.toContain('TEMOIN');
      expect(r.error.kept).not.toContain('TEMOIN');
    }
  });
});

describe('réponse coupée et références du texte (D-848)', () => {
  it('une réponse arrêtée par la limite de longueur est dite, lisible ou non', () => {
    expect(okOf(JSON.stringify({ answer: 'x [A-3]', sources: [] }), { truncated: true }).warnings).toEqual([WARNING_CUT]);
    expect(okOf('{"answer":"Le début de la rép', { truncated: true }).warnings).toContain(WARNING_CUT);
    expect(okOf('Du texte', { truncated: true, plain: true }).warnings).toEqual([WARNING_CUT]);
  });

  it('une référence du texte absente des éléments envoyés est dite, seule ou dans une liste', () => {
    const a = okOf(JSON.stringify({ answer: 'Voir [A-12, A-77] et [R-9].', sources: ['A-12'] }));
    expect(a.warnings).toEqual([warningUnknownRefs(['A-77', 'R-9'])]);
    expect(a.sources).toContainEqual({ ref: 'A-12', verified: true, itemId: 'item-12' });
    expect(okOf(JSON.stringify({ answer: 'Selon [ISO-27001] et [a-12].', sources: ['A-12'] })).warnings).toEqual([]);
  });

  it.each([
    ['openai', { choices: [{ message: { content: 'x' }, finish_reason: 'length' }] }],
    ['anthropic', { content: [{ type: 'text', text: 'x' }], stop_reason: 'max_tokens' }],
    ['gemini', { candidates: [{ content: { parts: [{ text: 'x' }] }, finishReason: 'MAX_TOKENS' }] }],
  ] as const)('%s dit que la réponse est coupée', (protocol, body) => {
    expect(parseChatResponse(protocol, 200, JSON.stringify(body), 'm').truncated).toBe(true);
    expect(parseChatResponse(protocol, 200, JSON.stringify(body).replace(/"(?:length|max_tokens|MAX_TOKENS)"/, '"stop"'), 'm').truncated).toBeUndefined();
  });
});
