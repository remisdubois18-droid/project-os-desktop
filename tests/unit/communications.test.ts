/** Communications prêtes à copier (COM-1a) : variables, valeurs absentes, rendus, relance, compte rendu, bibliothèque. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import {
  buildCommunicationContext,
  COMMUNICATION_FORMATS,
  COMMUNICATION_VARIABLE_NAMES,
  overdueAssignees,
  renderCommunication,
  STANDARD_COMMUNICATIONS,
  standardCommunication,
  usedVariables,
  type CommunicationTemplate,
} from '../../src/core/communications';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { simpleMethod_1_3_0 as def } from '../../src/core/methods/builtin';

let seq = 0;
function make(typeKey: string, ref: string, title: string, state: string, fields: Item['fields']): Item {
  seq++;
  return { id: `id-${seq}`, projectId: 'p', typeKey, ref, title, state, fields, createdAt: '2026-10-01T00:00:00Z', createdBy: 't', updatedAt: '2026-10-01T00:00:00Z', updatedBy: 't', deletedAt: null } as unknown as Item;
}

const TODAY = '2026-10-25';
const items = [
  make('action', 'A-1', 'Valider le plan', 'en_cours', { echeance: '2026-10-10', responsable: 'Alice' }),
  make('action', 'A-2', 'Rédiger la note', 'a_faire', { echeance: '2026-10-24', responsable: 'Bob' }),
  make('action', 'A-3', 'Livrer <le> lot & "tests"', 'a_faire', { echeance: '2026-10-01', responsable: 'Alice' }),
  make('action', 'A-4', 'Action future', 'a_faire', { echeance: '2026-12-01', responsable: 'Bob' }),
  make('action', 'A-5', 'Terminée', 'terminee', { echeance: '2026-09-01', responsable: 'Alice' }),
  make('decision', 'D-1', 'Choisir le prestataire', 'a_instruire', { date_decision: '2026-11-05' }),
  make('reunion', 'R-1', 'Comité de pilotage', 'planifiee', { date_reunion: '2026-11-02' }),
];
const cockpit = computeCockpit(def, items, TODAY);
const base = { projectName: 'Migration', today: TODAY, author: 'Camille', cockpit };

describe('contexte', () => {
  it('retards depuis computeCockpit : mêmes éléments, jours de retard, responsable', () => {
    const ctx = buildCommunicationContext(base);
    expect(cockpit.overdue.map((e) => e.ref)).toEqual(['A-3', 'A-1', 'A-2']);
    expect(ctx.retards).toMatchObject({ kind: 'list' });
    const lines = (ctx.retards as { items: string[] }).items;
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('A-3');
    // CAL-e : jours de travail (lundi à vendredi) après l'échéance jusqu'au dimanche 25 octobre 2026 ; A-2 (samedi 24) : aucun nombre.
    expect(lines[0]).toContain('16 jours de travail de retard');
    expect(lines[1]).toContain('10 jours de travail de retard');
    expect(lines[2]).not.toContain('retard ;');
    expect(lines[2]).toContain('échéance 24/10/2026 ; responsable : Bob');
    expect(lines[0]).toContain('responsable : Alice');
  });

  it('jours de travail non lus (calendarOf: null) : retard compté en jours du calendrier, au singulier comme au pluriel (D-163)', () => {
    const lines = (buildCommunicationContext({ ...base, calendarOf: null }).retards as { items: string[] }).items;
    expect(lines[0]).toContain('A-3');
    expect(lines[0]).toContain('24 jours de retard');
    expect(lines[2]).toContain('1 jour de retard');
    expect(lines.join(' ')).not.toContain('jours de travail');
  });

  it('valeurs absentes restent absentes, jamais inventées', () => {
    const ctx = buildCommunicationContext({ ...base, author: null, cockpit: computeCockpit(def, [], TODAY) });
    expect(ctx.auteur).toEqual({ kind: 'text', value: null });
    expect(ctx.avancement).toEqual({ kind: 'text', value: null });
    expect(ctx.prochaine_reunion).toEqual({ kind: 'text', value: null });
    expect(ctx.risques).toMatchObject({ items: null });
    expect(ctx.compte_rendu).toEqual({ kind: 'sections', sections: null });
    expect(ctx.retards).toMatchObject({ items: [] });
  });

  it('avancement : terminés sur éléments non annulés', () => {
    const ctx = buildCommunicationContext(base);
    // D-422 (FUN-N23) : seules les actions comptent (décision et réunion hors de l'avancement).
    expect(ctx.avancement).toEqual({ kind: 'text', value: '20 % (1 élément terminé sur 5)' });
  });

  it('responsables en retard proposés pour la relance, sans doublon', () => {
    expect(overdueAssignees(cockpit)).toEqual(['Alice', 'Bob']);
  });

  it('relance : le responsable choisi et ses seuls retards', () => {
    const ctx = buildCommunicationContext({ ...base, assignee: 'Alice' });
    expect((ctx.retards_responsable as { items: string[] }).items.map((l) => l.slice(0, 3))).toEqual(['A-3', 'A-1']);
    expect(ctx.responsable).toEqual({ kind: 'text', value: 'Alice' });
    const none = buildCommunicationContext({ ...base, assignee: 'Zoé' });
    expect(none.retards_responsable).toMatchObject({ items: [] });
  });

  it('risques : triés par criticité, plafonnés', () => {
    const risks = Array.from({ length: 12 }, (_, i) => ({ ref: `K-${i + 1}`, title: `Risque ${i + 1}`, level: i === 11 ? 'Critique' : 'Faible', score: i + 1 }));
    const ctx = buildCommunicationContext({ ...base, risks });
    const lines = (ctx.risques as { items: string[] }).items;
    expect(lines[0]).toBe('K-12 — Risque 12 (niveau : Critique)');
    expect(lines).toHaveLength(11);
    expect(lines[10]).toContain('2 autres risques ouverts');
  });

  it('opportunités : à part, après les risques ; ni triées ni comptées avec eux', () => {
    const risks = [
      { ref: 'K-1', title: 'Subvention possible', level: null, score: 16, opportunity: true as const },
      { ref: 'K-2', title: 'Retard de livraison', level: 'Fort', score: 9 },
    ];
    expect(buildCommunicationContext({ ...base, risks }).risques).toMatchObject({ items: ['K-2 — Retard de livraison (niveau : Fort)', 'Opportunité : K-1 — Subvention possible'] });
    // Sans menace, l'absence de risque est dite ; l'opportunité ne se perd pas.
    expect(buildCommunicationContext({ ...base, risks: risks.slice(0, 1) }).risques).toMatchObject({ items: ['Aucun risque ouvert.', 'Opportunité : K-1 — Subvention possible'] });
    const beaucoup = [...Array.from({ length: 11 }, (_, i) => ({ ref: `M-${i + 1}`, title: 'Menace', level: null, score: 1 })), ...Array.from({ length: 12 }, (_, i) => ({ ref: `O-${i + 1}`, title: 'Chance', level: null, score: 1, opportunity: true as const }))];
    const { items: lines } = buildCommunicationContext({ ...base, risks: beaucoup }).risques as { items: string[] };
    expect(lines[10]).toBe('… et 1 autre risque ouvert');
    expect(lines.at(-1)).toBe('… et 2 autres opportunités');
  });
});

describe('rendus', () => {
  const template: CommunicationTemplate = {
    title: 't',
    subject: '{{projet}} — {{date}}',
    body: 'Bonjour,\n\n## Retards\n{{retards}}\n\n## Prochaine réunion\n{{prochaine_reunion}}\n\nProchaine action : {{prochaine_action}}\n{{auteur}}',
  };
  const ctx = buildCommunicationContext(base);

  it('texte brut : intertitres en clair, retards en puces, aucune balise', () => {
    const r = renderCommunication(template, ctx, 'text');
    expect(r.text).toContain('Retards\n- A-3 — Livrer <le> lot & "tests" (échéance 01/10/2026, 16 jours de travail de retard ; responsable : Alice)\n- A-1');
    expect(r.text).toContain('Comité de pilotage (le 02/11/2026)');
    expect(r.html).toBeNull();
    expect(r.text).not.toContain('{{');
    expect(r.text).not.toContain('##');
  });

  it('mail : objet puis corps', () => {
    const r = renderCommunication(template, ctx, 'mail');
    expect(r.subject).toBe('Migration — 25/10/2026');
    expect(r.text.startsWith('Objet : Migration — 25/10/2026\n\nBonjour,')).toBe(true);
    expect(r.html).toBeNull();
  });

  it('Teams : Markdown simple, intertitre en gras, puces', () => {
    const r = renderCommunication(template, ctx, 'teams');
    expect(r.text.startsWith('**Migration — 25/10/2026**\n\nBonjour,')).toBe(true);
    expect(r.text).toContain('**Retards**\n- A-3');
    expect(r.html).toBeNull();
  });

  it('riche : HTML échappé, liste à puces, aucun script ni style', () => {
    const r = renderCommunication(template, ctx, 'rich');
    expect(r.html).toContain('<h2>Migration — 25/10/2026</h2>');
    expect(r.html).toContain('<h3>Retards</h3><ul><li>A-3 — Livrer &lt;le&gt; lot &amp; &quot;tests&quot;');
    expect(r.html).not.toMatch(/<script|<style|<a /i);
    expect(r.text).toContain('- A-3');
  });

  it('valeur absente : « à compléter » et relevée, sans doublon ; jamais inventée', () => {
    const empty = buildCommunicationContext({ ...base, author: null, cockpit: computeCockpit(def, [], TODAY) });
    const r = renderCommunication({ title: 't', subject: '{{projet}}', body: '{{auteur}} {{auteur}}\n{{prochaine_reunion}}\n{{retards}}\n{{risques}}' }, empty, 'text');
    expect(r.body).toBe('à compléter à compléter\nà compléter\n\nAucun élément en retard.\n\nà compléter');
    expect(r.missing.sort()).toEqual(['auteur', 'prochaine_reunion', 'risques']);
  });

  it('variable inconnue : « à compléter » et relevée à part', () => {
    const r = renderCommunication({ title: 't', subject: '', body: 'Bonjour {{inconnue}} {{ projet }}' }, ctx, 'text');
    expect(r.body).toBe('Bonjour à compléter Migration');
    expect(r.unknown).toEqual(['inconnue']);
    expect(r.missing).toEqual([]);
  });

  it('une valeur du projet contenant des accolades n’est pas réinterprétée', () => {
    const c = buildCommunicationContext({ ...base, projectName: '{{auteur}}' });
    expect(renderCommunication({ title: 't', subject: '', body: '{{projet}}' }, c, 'text').body).toBe('{{auteur}}');
  });

  it('les quatre formats existent', () => {
    for (const f of COMMUNICATION_FORMATS) expect(renderCommunication(template, ctx, f).format).toBe(f);
  });
});

describe('compte rendu : version publiée par ses sections', () => {
  const minutes = {
    meetingTitle: 'Comité de pilotage',
    version: 2,
    publishedAt: '2026-10-20T10:00:00Z',
    sections: [
      { title: 'Décisions', body: '- Retenir le prestataire A\n- Reporter le lot 2' },
      { title: 'Notes', body: 'Rien à ajouter.\n{{auteur}}' },
    ],
  };
  const t = standardCommunication('compte_rendu')!;

  it('reprend titres et corps, sans second générateur ni substitution dans le contenu publié', () => {
    const r = renderCommunication(t, buildCommunicationContext({ ...base, minutes }), 'rich');
    expect(r.subject).toBe('Migration — Compte rendu : Comité de pilotage');
    expect(r.html).toContain('<h3>Décisions</h3><ul><li>Retenir le prestataire A</li><li>Reporter le lot 2</li></ul>');
    expect(r.html).toContain('(version 2 publiée le 20/10/2026)');
    expect(r.body).toContain('Rien à ajouter.\n{{auteur}}');
    expect(r.missing).toEqual([]);
  });

  it('sans version publiée : à compléter', () => {
    const r = renderCommunication(t, buildCommunicationContext(base), 'text');
    expect(r.missing).toEqual(expect.arrayContaining(['compte_rendu', 'reunion']));
  });
});

describe('bibliothèque standard', () => {
  it('dix-sept communications (liste D1, puis BAO-7), variables toutes connues, clés uniques', () => {
    expect(STANDARD_COMMUNICATIONS.map((s) => s.key)).toEqual([
      'avancement',
      'compte_rendu',
      'decision',
      'relance',
      'alerte_retard',
      'alerte_risque',
      'convocation',
      'ordre_du_jour',
      'demande_information',
      'lancement_projet',
      'cloture_phase',
      'cloture_projet',
      'bilan_mensuel',
      'changement_planning',
      'escalade',
      'remerciements',
      // BAO-7 (D4) : rapport d'avancement ou de comité.
      'rapport_comite',
    ]);
    expect(new Set(STANDARD_COMMUNICATIONS.map((s) => s.key)).size).toBe(17);
    expect(new Set(STANDARD_COMMUNICATIONS.map((s) => s.title)).size).toBe(17);
    for (const s of STANDARD_COMMUNICATIONS) {
      for (const v of usedVariables(s)) expect(COMMUNICATION_VARIABLE_NAMES.has(v), `${s.key} : ${v}`).toBe(true);
    }
  });

  it('générique : aucun terme propre à une organisation', () => {
    const all = JSON.stringify(STANDARD_COMMUNICATIONS);
    expect(all).not.toMatch(/DSI|Expression_Besoin/i);
  });

  it('chaque standard se rend dans les quatre formats avec des valeurs réelles, sans accolade restante', () => {
    const ctx = buildCommunicationContext({ ...base, assignee: 'Alice' });
    for (const s of STANDARD_COMMUNICATIONS) {
      for (const f of COMMUNICATION_FORMATS) {
        const r = renderCommunication(s, ctx, f);
        expect(r.unknown).toEqual([]);
        expect(r.text).not.toMatch(/\{\{|\}\}/);
      }
    }
    const relance = renderCommunication(standardCommunication('relance')!, ctx, 'text');
    expect(relance.text).toContain('Bonjour Alice,');
    expect(relance.text).toContain('A-3');
    expect(relance.text).not.toContain('A-2');
  });
});

describe('COM-1b : dix modèles ajoutés (brouillon à valider)', () => {
  const ADDED = ['convocation', 'ordre_du_jour', 'demande_information', 'lancement_projet', 'cloture_phase', 'cloture_projet', 'bilan_mensuel', 'changement_planning', 'escalade', 'remerciements'];
  const ctx = buildCommunicationContext({ ...base, assignee: 'Alice' });

  it.each(ADDED)('%s : quatre formats rendus avec les valeurs réelles du projet', (key) => {
    const t = standardCommunication(key)!;
    expect(t.purpose.length).toBeGreaterThan(10);
    expect(t.body).toMatch(/\{\{/);
    for (const f of COMMUNICATION_FORMATS) {
      const r = renderCommunication(t, ctx, f);
      expect(r.unknown, `${key}/${f}`).toEqual([]);
      expect(r.text, `${key}/${f}`).not.toMatch(/\{\{|\}\}/);
      expect(r.text, `${key}/${f}`).toContain('Migration');
    }
    // Le texte libre à saisir reste visible, jamais une valeur inventée.
    const text = renderCommunication(t, ctx, 'text').text;
    expect(text).toContain('Camille');
  });

  it('les retards réels apparaissent en puces dans les modèles qui les citent', () => {
    for (const key of ['convocation', 'ordre_du_jour', 'cloture_phase', 'bilan_mensuel', 'changement_planning', 'escalade']) {
      const text = renderCommunication(standardCommunication(key)!, ctx, 'text').text;
      expect(text, key).toMatch(/^- .*A-1/m);
      expect(text, key).toContain('A-3');
      expect(text, key).not.toContain('A-4');
    }
    expect(renderCommunication(standardCommunication('ordre_du_jour')!, ctx, 'rich').html).toContain('<li>');
  });

  it('valeur absente : « à compléter », jamais inventée (projet sans rien)', () => {
    const empty = buildCommunicationContext({ projectName: 'Vide', today: TODAY, author: null, cockpit: computeCockpit(def, [], TODAY) });
    for (const key of ADDED) {
      const r = renderCommunication(standardCommunication(key)!, empty, 'text');
      expect(r.unknown, key).toEqual([]);
      expect(r.text, key).not.toMatch(/\{\{|undefined|null/);
    }
    const conv = renderCommunication(standardCommunication('convocation')!, empty, 'mail');
    expect(conv.text).toContain('à compléter');
    expect(conv.missing.length).toBeGreaterThan(0);
  });
});
