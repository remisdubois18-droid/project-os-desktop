/** Réponse coupée ou mal écrite (D-1489) : le texte lu pendant l'arrivée est celui qui reste, et la réflexion du modèle ne sort jamais. */
import { describe, expect, it } from 'vitest';
import { mendedReply, readAnswer, WARNING_CUT, WARNING_OFF_FORMAT } from '../../src/backend/modules/providers/answer';
import { ANTHROPIC_MAX_TOKENS, parseChatResponse, partialAnswer } from '../../src/core/providers';
import { withoutThinking } from '../../src/core/providers/reply-text';

const J = '{"answer":"Vraie réponse [A-1]","sources":["A-1"]}';
const entries = ['A-1', 'A-2', 'A-12', 'TOTAL-1'].map((ref) => ({ ref, itemId: `id-${ref}` }));
const read = (raw: string, truncated = false) => {
  const mended = mendedReply(raw);
  const r = readAnswer(mended?.text ?? raw, { entries, truncated, mended });
  if (!r.ok) throw r.error;
  return { text: r.answer.text, refs: r.answer.sources.filter((s) => s.verified).map((s) => s.ref), warnings: r.answer.warnings };
};

describe('réflexion écrite dans la réponse', () => {
  it.each([
    ['entre balises', `<think>Je cherche.</think>${J}`, J],
    ['avec un brouillon', `<think>Je dois rendre {"answer": "..."} donc…</think>${J}`, J],
    ['avec un brouillon en bloc de code', `<think>\`\`\`json\n{"answer":"BROUILLON"}\n\`\`\`</think>${J}`, J],
    ['balise de fin seule', `Format {"answer": "..."}. Je réponds.</think>${J}`, J],
    ['en deux fois', `<think>Un.</think>\n<think>Deux.</think>${J}`, J],
    ['balise citée dans un bloc de code', '```json\n{"answer":"La balise </think> ferme."}\n```', '```json\n{"answer":"La balise </think> ferme."}\n```'],
    ['répétée sans fin', '<think></think>'.repeat(50_000) + J, J],
    ['pas finie', '<think>Je réfléchis au cas de la personne', ''],
    ['aucune', J, J],
    ['balise citée dans la réponse', '{"answer":"La balise </think> ferme."}', '{"answer":"La balise </think> ferme."}'],
  ])('%s', (_, raw, kept) => expect(withoutThinking(raw)).toBe(kept));

  it('retirée pour toutes les lectures ; coupée avant la réponse, la vraie cause est dite', () => {
    const body = (content: string, finish_reason: string) => JSON.stringify({ choices: [{ message: { content }, finish_reason }] });
    for (const protocol of ['openai', 'azure-openai'] as const) {
      expect(parseChatResponse(protocol, 200, body(`<think>Non.</think>${J}`, 'stop'), 'm').text).toBe(J);
      expect(() => parseChatResponse(protocol, 200, body('<think>Je réfléchis', 'length'), 'm')).toThrow(ANTHROPIC_MAX_TOKENS);
    }
  });

  it('un brouillon sans balise de début ne se montre pas pendant l’arrivée', () => {
    const raw = `Je réponds {"answer": "Brouillon"} ?</think>${J}`;
    for (let n = 0; n <= raw.length; n++) expect('Vraie réponse [A-1]'.startsWith(partialAnswer(raw.slice(0, n)))).toBe(true);
    expect(partialAnswer(raw)).toBe('Vraie réponse [A-1]');
  });
});

describe('réponse coupée ou mal écrite', () => {
  it.each([
    ['coupée dans le texte', '{"answer":"Deux actions :\\n- [A-1] Relancer « X »\\n- [A-2] Pr', 'Deux actions :\n- [A-1] Relancer « X »\n- [A-2] Pr', ['A-1', 'A-2']],
    ['coupée au milieu d’une référence', '{"answer":"Voir [A-2] et [A-1', 'Voir [A-2] et [A-1', ['A-2']],
    ['bloc de code coupé', '```json\n{"answer":"Une action [A-1]', 'Une action [A-1]', ['A-1']],
    ['coupée dans les sources', '{"answer":"Tout est dit.","sources":["A-2","A-1', 'Tout est dit.', ['A-2']],
    ['coupée au milieu d’une étiquette', '{"answer":"Demandez à Personne 1', 'Demandez à', []],
  ])('%s', (_, raw, text, refs) => {
    expect(read(raw, true)).toEqual({ text, refs, warnings: [WARNING_CUT] });
    expect(text.startsWith(partialAnswer(raw).replace(/Personne 1$/, '').trim())).toBe(true);
  });

  it.each([
    ['sources sans guillemets', '{"answer":"Deux en retard.","sources":[TOTAL-1, [A-2]]}', 'Deux en retard.', ['TOTAL-1', 'A-2']],
    ['sources écrites avant', '{"sources":[A-1],"answer":"Une."}', 'Une.', ['A-1']],
    ['guillemets dans le texte', '{"answer":"Le lot "A" est en retard [A-1].","sources":["A-1"]}', 'Le lot "A" est en retard [A-1].', ['A-1']],
    ['retour à la ligne non codé', '{"answer":"Un\nDeux","sources":["A-1"]}', 'Un\nDeux', ['A-1']],
    ['changements mal écrits', '{"answer":"Fait.","sources":["A-1"],"changements":[{ref:"A-2"}]}', 'Fait.', ['A-1']],
  ])('%s : le texte reste, le format est signalé', (_, raw, text, refs) => expect(read(raw)).toEqual({ text, refs, warnings: [WARNING_OFF_FORMAT] }));

  it('ni réponse entière, ni texte simple, ni deux réponses ne sont touchés', () => {
    for (const raw of [J, `\`\`\`json\n${J}\n\`\`\``, 'Voici ma réponse [A-1].', '{"formula": "x', '{"answer":"Oui"}\n{"answer":"Non"}']) expect(mendedReply(raw), raw).toBeNull();
  });

  it('réponse très longue sans fin : lue sans attente', () => {
    const started = performance.now();
    expect(mendedReply(`{"answer":"${'mot "entre" , '.repeat(200_000)}fin`)!.open).toBe(true);
    expect(performance.now() - started).toBeLessThan(3000);
  });
});
