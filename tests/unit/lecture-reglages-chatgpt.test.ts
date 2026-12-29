/** D-742 : le fichier de réglages de ChatGPT ne perd ni ne change rien de ce que la personne y a mis. */
import { describe, expect, it } from 'vitest';
import { BLOCK_START, codexBlock, withCodexBlock, withNewCode, withoutCodexBlock } from '../../src/core/providers/reading/codex-config';

const CODE = 'a'.repeat(43);
const ajoute = (t: string, code = CODE): string => {
  const r = withCodexBlock(t, 23_456, code);
  if ('refusal' in r) throw new Error(r.refusal);
  return r.text;
};

describe('réglages de ChatGPT', () => {
  it.each(['', 'model = "x"\n', 'model = "x"', '# note\r\n[mcp_servers.autre]\r\nurl = "https://exemple.test"\r\n', '\n\n'])('ajouter puis retirer garde les mots de la personne : %j', (t) => {
    const avec = ajoute(t);
    expect(avec.startsWith(t)).toBe(true);
    const sans = withoutCodexBlock(avec);
    expect('text' in sans && sans.text.trimEnd()).toBe(t.trimEnd());
  });
  it('un second ajout remplace le premier, sans doubler', () => {
    const deux = ajoute(ajoute('model = "x"\n'), 'b'.repeat(43));
    expect(deux.split(BLOCK_START)).toHaveLength(2);
    expect(deux).not.toContain(CODE);
  });
  it('garde les réglages que ChatGPT a rangés après le passage', () => {
    const ajout = '\n[mcp_servers.autre]\nurl = "https://exemple.test"\n\n[projects."/travail"]\ntrust_level = "trusted"\n';
    expect(withoutCodexBlock(ajoute('model = "x"\n') + ajout)).toEqual({ text: `model = "x"\n\n${ajout}`, port: 23_456 });
  });
  it('retire ce que ChatGPT a rangé sous Project OS ; un dossier du même nom ne gêne pas', () => {
    const dossier = '[projects."/travail/project_os"]\ntrust_level = "trusted"\n';
    const avec = ajoute(dossier) + '\n[mcp_servers.project_os.tools.projets]\napproval_mode = "approve"\n\n[tui]\nx = 1\n';
    expect(withoutCodexBlock(avec)).toEqual({ text: `${dossier}\n\n[tui]\nx = 1\n`, port: 23_456 });
  });
  it('refuse ce qu’il ne peut pas compléter sans risque', () => {
    expect(withCodexBlock('[mcp_servers.project_os]\nurl = "x"\n', 23_456, CODE)).toEqual({ refusal: 'taken' });
    expect(withCodexBlock('mcp_servers = { a = { url = "x" } }\n', 23_456, CODE)).toEqual({ refusal: 'inline' });
    expect(withoutCodexBlock(`${BLOCK_START}\nurl = "x"\n`)).toEqual({ refusal: 'marks' });
    expect(withoutCodexBlock(ajoute('') + 'enabled = false\n')).toEqual({ refusal: 'marks' });
    expect(() => codexBlock(80, CODE)).toThrow();
    expect(() => codexBlock(23_456, 'a"\n[x]')).toThrow();
  });
  it('un nouveau code ne change que la ligne du code', () => {
    const autres = '\n[mcp_servers.project_os.tools.projets]\napproval_mode = "approve"\n';
    for (const debut of ['model = "x"\n', 'model = "x"\r\n']) {
      const avec = ajoute(debut) + autres;
      expect(withNewCode(avec, 23_456, 'b'.repeat(43))).toBe(avec.replace(CODE, 'b'.repeat(43)));
    }
    expect(withNewCode(ajoute(''), 23_457, CODE)).toBeNull();
    expect(withNewCode('model = "x"\n', 23_456, CODE)).toBeNull();
    const garde = `${ajoute('')}enabled = true\n`;
    expect(withNewCode(garde, 23_456, 'b'.repeat(43))).toBe(garde.replace(CODE, 'b'.repeat(43)));
  });
});
