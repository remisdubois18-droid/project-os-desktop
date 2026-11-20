/**
 * BAO-9, étape 1 (UC-39, UC-25) — boîte « Envoyer par courriel » commune, rendu statique (`react-dom/server`). Les
 * clics, l'aperçu, l'accord et l'envoi se prouvent à l'e2e (`tests/e2e/bao9-envoi-courriel.spec.ts`) ; les droits à
 * l'intégration (`tests/integration/bao9-voies-droits.test.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NO_ROUTE_MESSAGE, type SendRoute } from '../../src/core/connectors/send-choice';
import { ApiError } from '../../src/renderer/api/client';
import { pendingLabels, SendByMail, SendByMailPanel, type SendByMailProps } from '../../src/renderer/components/send-by-mail/SendByMail';

const SOURCES = import.meta.glob(['../../src/renderer/components/send-by-mail/*.{ts,tsx}', '../../src/renderer/features/communications/CommunicationsTab.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const box = (f: string) => SOURCES[`../../src/renderer/components/send-by-mail/${f}`]!;
const tab = SOURCES['../../src/renderer/features/communications/CommunicationsTab.tsx']!;

const smtp: SendRoute = { kind: 'smtp', accountId: 'm1', label: 'Messagerie du projet — Boîte du projet (projet@exemple.test)' };
const outlook: SendRoute = { kind: 'outlook', accountId: 'o1', label: 'Mon compte Outlook — camille@exemple.test' };
const props: SendByMailProps = { projectId: 'p1', mail: { subject: 'Intranet — point', body: 'Bonjour,\nvoici le point.' }, missing: [], unknown: [], meetingId: null, published: [] };
const panel = (over: Partial<SendByMailProps> & { routes?: SendRoute[] | null; routesError?: ApiError | null } = {}) =>
  renderToStaticMarkup(createElement(SendByMailPanel, { ...props, routes: [smtp], onClose: () => undefined, ...over }));

describe('sans aucun compte relié', () => {
  it('le bouton est là, fermé ; rien n’est lu tant qu’il n’est pas ouvert', () => {
    const html = renderToStaticMarkup(createElement(SendByMail, props));
    expect(html).toContain('Envoyer par courriel');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('data-send-mail=');
  });
  it('ouverte sans voie : la boîte dit pourquoi, sans champ ni bouton d’aperçu', () => {
    const html = panel({ routes: [] });
    expect(html).toContain(NO_ROUTE_MESSAGE);
    expect(html).toContain('data-send-mail="aucune-voie"');
    expect(html).not.toContain('Destinataires');
    expect(html).not.toContain('Voir le message exact');
  });
  it('lecture des voies en échec : l’erreur est dite, jamais « aucune messagerie reliée »', () => {
    const html = panel({ routes: [], routesError: new ApiError('INTERNAL', 'Base indisponible.') });
    expect(html).toContain('Les messageries reliées n’ont pas pu être lues.');
    expect(html).toContain('Base indisponible.');
    expect(html).toContain('data-send-mail="lecture-impossible"');
    expect(html).not.toContain(NO_ROUTE_MESSAGE);
    expect(html).not.toContain('data-send-mail="aucune-voie"');
  });
  it('lecture des voies en cours : aucune voie affirmée absente', () => {
    const html = panel({ routes: null });
    expect(html).toContain('Lecture des messageries reliées…');
    expect(html).not.toContain(NO_ROUTE_MESSAGE);
  });
});

describe('boîte ouverte avec une voie', () => {
  it('champ des destinataires vide à chaque ouverture ; aperçu impossible sans destinataire ; aucun bouton d’envoi avant l’aperçu', () => {
    const html = panel();
    expect(html).toMatch(/<input id="[^"]+-to"[^>]*value=""\/>/);
    expect(html).toContain('Saisissez au moins un destinataire (adresse complète).');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Voir le message exact<\/button>/);
    expect(html).not.toMatch(/>Envoyer<\/button>/);
    expect(html).toContain('Envoi par : Messagerie du projet — Boîte du projet (projet@exemple.test)');
  });
  it('valeur « à compléter » : envoi bloqué, valeurs nommées avec les mots de l’onglet', () => {
    const html = panel({ missing: ['responsable'], unknown: ['xyz'] });
    expect(html).toContain('Envoi impossible tant qu’il reste des valeurs à compléter : Responsable, « xyz » (valeur inconnue).');
    expect(pendingLabels(['responsable'], [])).toEqual(['Responsable']);
  });
  it('objet vide refusé avant tout appel', () => {
    expect(panel({ mail: { subject: '', body: 'Bonjour' } })).toContain('L’objet du message est vide');
  });
  it('deux voies : la personne choisit, messagerie du projet d’abord', () => {
    const html = panel({ routes: [smtp, outlook] });
    expect(html).toContain('Envoyer par');
    expect(html.indexOf('Messagerie du projet')).toBeLessThan(html.indexOf('Mon compte Outlook'));
  });
  it('compte rendu joignable par les deux voies (étape 2), seulement si la communication cite une réunion publiée ; non coché d’office', () => {
    const cited = { meetingId: 'r1', published: [{ id: 'r1', title: 'Comité de suivi', version: 2 }] };
    const viaOutlook = panel({ routes: [outlook], ...cited });
    expect(viaOutlook).toContain('Joindre le compte rendu publié de « Comité de suivi » (version 2)');
    expect(viaOutlook).not.toMatch(/type="checkbox" checked=""/);
    expect(viaOutlook).not.toContain('Format de la pièce jointe');
    // Étape 2 : la messagerie du projet joint aussi le compte rendu publié ; rien n'est coché d'office.
    const viaSmtp = panel({ routes: [smtp], ...cited });
    expect(viaSmtp).toContain('Joindre le compte rendu publié de « Comité de suivi » (version 2)');
    expect(viaSmtp).not.toMatch(/type="checkbox" checked=""/);
    expect(panel({ routes: [smtp], meetingId: 'r1', published: [] })).not.toContain('Joindre le compte rendu');
    expect(panel({ routes: [outlook], meetingId: null, published: cited.published })).not.toContain('Joindre le compte rendu');
  });
});

describe('sources : rien n’est gardé, lectures sans trace, voies existantes seulement', () => {
  const all = ['SendByMail.tsx', 'routes.ts', 'consent.ts'].map(box).join('\n');
  it('aucune adresse gardée : ni stockage du navigateur, ni préférence, ni reprise des traces d’envoi', () => {
    for (const forbidden of [/localStorage/, /sessionStorage/, /indexedDB/, /preferences\./, /connectors\.mailSends/, /connectors\.m365Sends/]) expect(all).not.toMatch(forbidden);
  });
  it('comptes et droits lus par `decisionFor`, lecture des comptes seulement si permise et épinglée au compte de la décision ; jamais un appel « pour voir »', () => {
    const routes = box('routes.ts');
    expect(routes).toContain("readIfAllowed(account, 'connectors.mailAccounts'");
    expect(routes).toContain("readIfAllowed(account, 'connectors.m365Accounts'");
    expect(routes).toMatch(/d\.permission !== 'yes' \|\| d\.account !== account/);
    expect(all).not.toMatch(/call(For)?\([^)]*'connectors\.(mailAccounts|m365Accounts)'/);
  });
  it('seules les méthodes d’envoi existantes sont appelées', () => {
    const methods = [...all.matchAll(/'(connectors\.[A-Za-z0-9]+)'/g)].map((m) => m[1]);
    expect([...new Set(methods)].sort()).toEqual(['connectors.m365Accounts', 'connectors.m365MailPreview', 'connectors.m365MailSend', 'connectors.mailAccounts', 'connectors.mailPreviewSend', 'connectors.mailSend']);
  });
  it('onglet : la boîte suit « Copier » dans sa rangée, avec le texte au format « Mail (objet + corps) »', () => {
    expect(tab).toMatch(/Copier\s*<\/Button>\s*<SendByMail projectId=\{projectId\} mail=\{renderCommunication\(draft, context, 'mail'\)\} missing=\{rendered\.missing\} unknown=\{rendered\.unknown\} meetingId=\{meetingId\} published=\{published\} \/>/);
  });
});
