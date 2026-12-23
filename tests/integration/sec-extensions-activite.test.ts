/**
 * Textes des cibles du journal d'activité d'une extension (`call-targets.ts`) : identiques à ceux des lignes déjà écrites.
 */
import { describe, expect, it } from 'vitest';
import { callTarget } from '../../src/backend/modules/extensions/call-targets';

describe('call-targets : textes du journal des appels', () => {
  it('textes stables', () => {
    const p = '01a158a7-5dcf-72a6-b972-9678d165a955';
    const o = '01a158a7-5dd4-75ef-b234-b8c08967dc50';
    const cases: [string, string][] = [
      [callTarget.project(p), `projet ${p}`],
      [callTarget.items(p), `objets du projet ${p}`],
      [callTarget.items(p, ['action', 'decision']), `objets du projet ${p} (types action, decision)`],
      [callTarget.item(o), `objet ${o}`],
      [callTarget.creation('action', p), `proposition de création (action) dans le projet ${p}`],
      [callTarget.change('update', o), `proposition de modification de l’objet ${o}`],
      [callTarget.change('transition', o), `proposition de changement d’état de l’objet ${o}`],
      [callTarget.panel({ placement: 'project', projectId: p }), `panneau (projet ${p})`],
      [callTarget.panel({ placement: 'workspace', projectId: null }), 'panneau (accueil de l’Espace de travail)'],
      [callTarget.panel(null), 'panneau (aucun)'],
    ];
    for (const [made, text] of cases) expect(made).toBe(text);
  });
});
