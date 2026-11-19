/**
 * CONN-JT2, relance 1 (UC-39) : écrans, rendus en statique (`renderToStaticMarkup`), sans document simulé.
 * - `ConnectionAccess` d'une connexion « clé et jeton » : deux champs masqués, leurs libellés, le libellé d'authentification.
 * - `RestSourceFormView` (D-JT2-3) : une connexion réglée dans une version antérieure du descripteur n'envoie que les
 *   paramètres et filtres **déclarés** par le descripteur courant, à sa version courante ; le champ du projet est offert.
 */
import { createElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { RestSourceDescriptor } from '../../src/core/connectors/descriptor';
import { JIRA_DESCRIPTOR, JIRA_JQL_DESCRIPTOR } from '../../src/core/connectors/descriptors/jira';
import { ConnectionAccess } from '../../src/renderer/features/connectors/ConnectionAccess';
import { RestSourceFormView } from '../../src/renderer/features/connectors/sources/RestSourceForm';
import type { SourceValues } from '../../src/renderer/features/connectors/sources/registry';

// Bandeau d'équipe : lit l'application (`useQuery`), hors sujet ici.
vi.mock('../../src/renderer/features/connectors/TeamNotice', () => ({ TeamNotice: () => null }));
// Pas de document dans cette suite : l'effet de `RestSourceFormView` est exécuté tout de suite au rendu.
vi.mock('react', async (orig) => ({ ...(await orig<typeof import('react')>()), useEffect: (f: () => void) => f() }));

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();

describe('fiche d’accès d’une connexion « clé et jeton »', () => {
  const base = { id: 'c1', rev: 1, transport: 'webdav', hasSecret: false, secretToReEnter: false, kind: 'spreadsheet', policy: { mode: 'confirm' }, filePath: 'https://api.trello.test' };
  const render = (c: unknown) => renderToStaticMarkup(createElement(ConnectionAccess, { connection: c as never, onChanged: () => undefined }));
  const trello = { ...base, remote: { kind: 'rest', url: 'https://api.trello.test', auth: 'key-token', source: { descriptor: 'trello-board-cards', version: 1, params: { board: 'abcd1234' } } } };
  const inputs = (html: string) => [...html.matchAll(/<input\b[^>]*>/g)].map((m) => m[0]);
  const labels = (html: string) => [...html.matchAll(/<label\b[^>]*>(.*?)<\/label>/g)].map((m) => text(m[1]!));

  it('deux champs masqués, « Clé d’API Trello » puis « Jeton Trello », sans saisie automatique ; aucune valeur préremplie', () => {
    const html = render(trello);
    const secrets = inputs(html).filter((i) => /type="password"/.test(i));
    expect(secrets).toHaveLength(2);
    for (const i of secrets) {
      expect(i).toContain('autoComplete="off"');
      expect(i).toContain('value=""');
    }
    expect(labels(html).filter((l) => /Trello/.test(l))).toEqual(['Clé d’API Trello', 'Jeton Trello']);
    // Chaque libellé désigne son champ.
    const ids = secrets.map((i) => /id="([^"]+)"/.exec(i)![1]!);
    expect(ids[0]).toMatch(/-api-key$/);
    expect(ids[1]).toMatch(/-secret$/);
    for (const id of ids) expect(html).toContain(`for="${id}"`);
    expect(text(html)).toContain('authentification : clé d’API et jeton');
    expect(text(html)).toContain('Aucun secret enregistré');
    expect(text(html)).toContain('Accès à l’outil');
  });

  it('secret à ressaisir : dit à l’écran ; aucun bouton « Effacer » sans secret reconnu', () => {
    const t = text(render({ ...trello, secretToReEnter: true }));
    expect(t).toContain('Secret à ressaisir');
    expect(t).not.toContain('Effacer le secret');
    expect(text(render({ ...trello, hasSecret: true }))).toContain('Effacer le secret');
  });

  it('toute autre authentification : un seul champ masqué, jamais « Trello »', () => {
    const bearer = render({ ...base, remote: { kind: 'rest', url: 'https://gitlab.test', auth: 'bearer', source: { descriptor: 'gitlab-issues', version: 1, params: {} } } });
    expect(inputs(bearer).filter((i) => /type="password"/.test(i))).toHaveLength(1);
    expect(text(bearer)).not.toMatch(/Trello|Clé d’API Trello/);
    expect(labels(bearer)).toContain('Jeton');
  });
});

/** Tous les éléments d'un arbre React rendu par une vue sans état (les enfants sont parcourus, les composants non exécutés). */
function elements(node: ReactNode, out: ReactElement<Record<string, unknown>>[] = []): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) for (const n of node) elements(n as ReactNode, out);
  else if (node !== null && typeof node === 'object' && 'props' in node) {
    const e = node as ReactElement<Record<string, unknown>>;
    out.push(e);
    elements(e.props.children as ReactNode, out);
  }
  return out;
}

describe('sous-formulaire d’une source REST : valeurs d’une version antérieure du descripteur (D-JT2-3)', () => {
  /** Connexion Jira réglée en version 1 (CONN-JT) : aucun paramètre, filtre « jql » libre. */
  const V1: SourceValues = { descriptor: 'jira-cloud-issues', version: 1, params: {}, filters: { jql: 'project = AUTRE ORDER BY created ASC' } };
  const view = (descriptors: RestSourceDescriptor[], value: SourceValues | null) => {
    const sent: SourceValues[] = [];
    const tree = RestSourceFormView({ descriptors, value, onChange: (v) => void (v && sent.push(v)), idBase: 's' });
    const input = (key: string) => elements(tree).find((e) => e.type === 'input' && e.props.id === `s-${key}`);
    const type = (key: string, v: string) => (input(key)!.props.onChange as (e: unknown) => void)({ target: { value: v } });
    return { sent, input, type, html: renderToStaticMarkup(createElement(RestSourceFormView, { descriptors, value, onChange: () => undefined, idBase: 's' })) };
  };

  it('le champ « Projet Jira » est offert, obligatoire et vide ; l’ancien filtre n’a plus de champ', () => {
    const v = view([JIRA_DESCRIPTOR], V1);
    expect(text(v.html)).toContain('Projet Jira (clé, par exemple ABC)');
    expect(v.html).toMatch(/<input[^>]*id="s-p-projet"[^>]*required=""[^>]*value=""/);
    expect(v.html).not.toContain('s-f-jql');
  });

  it('saisir le projet : seule la valeur déclarée part, à la version courante ; l’ancien filtre « jql » n’est jamais renvoyé', () => {
    const v = view([JIRA_DESCRIPTOR], V1);
    v.type('p-projet', 'INTRA');
    expect(v.sent.at(-1)).toEqual({ descriptor: 'jira-cloud-issues', version: 2, params: { projet: 'INTRA' } });
    for (const s of v.sent) expect(JSON.stringify(s)).not.toContain('jql');
  });

  it('dès l’ouverture, la valeur rendue au formulaire est déjà réduite aux clés déclarées (aucun envoi de l’ancien filtre sans saisie)', () => {
    const v = view([JIRA_DESCRIPTOR], V1);
    expect(v.sent[0]).toEqual({ descriptor: 'jira-cloud-issues', version: 2, params: {} });
  });

  it('paramètre que le descripteur ne déclare plus : écarté ; paramètres et filtres déclarés : gardés tels quels', () => {
    const withFilter: RestSourceDescriptor = { ...JIRA_DESCRIPTOR, id: 'essai', version: 3, resource: { ...JIRA_DESCRIPTOR.resource, filters: [{ key: 'etat', label: 'État', pattern: '[a-z]+' }] } };
    const v = view([withFilter], { descriptor: 'essai', version: 2, params: { projet: 'INTRA', ancien: 'x' }, filters: { etat: 'ouvert', jql: 'y' } });
    expect(v.sent[0]).toEqual({ descriptor: 'essai', version: 3, params: { projet: 'INTRA' }, filters: { etat: 'ouvert' } });
    v.type('f-etat', 'clos');
    expect(v.sent.at(-1)).toEqual({ descriptor: 'essai', version: 3, params: { projet: 'INTRA' }, filters: { etat: 'clos' } });
  });

  it('seule la version a changé (mêmes clés déclarées) : la valeur est rendue une fois à la version courante, valeurs gardées', () => {
    const v = view([JIRA_DESCRIPTOR], { descriptor: 'jira-cloud-issues', version: 1, params: { projet: 'INTRA' } });
    expect(v.sent).toEqual([{ descriptor: 'jira-cloud-issues', version: 2, params: { projet: 'INTRA' } }]);
  });

  it('valeur déjà à jour : rien n’est ré-émis à l’ouverture ; une saisie garde les autres valeurs', () => {
    const value: SourceValues = { descriptor: 'jira-cloud-issues-jql', version: 1, params: { projet: 'INTRA', requete: 'status = Ouvert' } };
    const v = view([JIRA_DESCRIPTOR, JIRA_JQL_DESCRIPTOR], value);
    expect(v.sent).toEqual([]);
    v.type('p-requete', 'status = Clos');
    expect(v.sent).toEqual([{ descriptor: 'jira-cloud-issues-jql', version: 1, params: { projet: 'INTRA', requete: 'status = Clos' } }]);
  });
});
