/**
 * acces-2, 3 et 4 (relecture d'ensemble) — au clavier, un geste laisse la personne où elle était : le bouton désactivé pendant l'envoi retrouve le
 * focus, une fenêtre dont un champ prend le focus tout seul le rend à son bouton, et le titre d'un bloc à déplier compte dans la fenêtre.
 */
import { createElement as h, useRef, useState, type ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { gestures, installPetitDocument, settle } from '../helpers/petit-dom';

vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
const doc = installPetitDocument();
const { createRoot } = await import('react-dom/client');
const { useRunner } = await import('../../src/renderer/components/use-runner');
const { useFocusKept } = await import('../../src/renderer/components/focus-kept');

const person = gestures(doc);
let root: ReturnType<typeof createRoot>;
let finish: () => void;
const show = async (node: ReactNode) => {
  root.render(node);
  await settle();
};
const button = (name: string) => doc.body.querySelectorAll('button').find((b) => b.textContent === name)!;
const waiting = () => new Promise<void>((done) => (finish = done));
const calm = async () => {
  for (let i = 0; i < 5; i++) await settle();
};

beforeEach(() => {
  const host = doc.createElement('div');
  doc.body.appendChild(host);
  root = createRoot(host as unknown as Element);
});
afterEach(async () => {
  root.unmount();
  await settle();
  doc.body.textContent = '';
});

function Runs() {
  const r = useRunner();
  return h('div', null, h('button', { disabled: r.busy, onClick: () => void r.run(waiting) }, 'Envoyer'), h('button', null, 'Autre'));
}

it('bouton désactivé pendant le geste : il retrouve le focus à la fin', async () => {
  await show(h(Runs));
  button('Envoyer').focus();
  await person.key('Enter');
  await calm();
  expect(doc.activeElement).toBe(doc.body);
  finish();
  await vi.waitFor(() => expect(doc.activeElement.textContent).toBe('Envoyer'));
});

it('la personne est allée ailleurs pendant le geste : elle y reste', async () => {
  await show(h(Runs));
  button('Envoyer').focus();
  await person.key('Enter');
  await calm();
  button('Autre').focus();
  finish();
  await calm();
  expect(doc.activeElement.textContent).toBe('Autre');
});

function Section() {
  const zone = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  useFocusKept(zone, '[data-ouvre]');
  return h('section', { ref: zone }, open ? h('button', { onClick: () => setOpen(false) }, 'Fermer') : h('button', { 'data-ouvre': '', onClick: () => setOpen(true) }, 'Modifier'));
}

it('formulaire refermé avec le bouton qui avait le focus : retour au bouton qui l’ouvre', async () => {
  await show(h(Section));
  await person.click(button('Modifier'));
  await calm();
  button('Fermer').focus();
  await person.key('Enter');
  await calm();
  expect(doc.activeElement.textContent).toBe('Modifier');
});
