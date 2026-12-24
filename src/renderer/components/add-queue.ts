/**
 * Ajouts à la suite (UC-16) : à Entrée, le champ se vide tout de suite et l'ajout prend son tour. Sur un poste lent, le titre suivant ne se
 * colle donc pas au précédent. Un refus arrête la suite et rien ne se perd : le texte revient dans le champ s'il est vide, sinon il est nommé.
 */
import { useEffect, useRef } from 'react';
import { useToast } from './toast';

export interface AddField {
  value: string;
  setValue: (text: string) => void;
  /** Textes qui n'ont pas été ajoutés et qui n'ont pas pu revenir dans le champ. */
  notAdded: (texts: readonly string[]) => void;
}

/** `add` rend faux quand l'ajout est refusé (la raison est déjà dite). */
export type PushAdd = (text: string, add: () => Promise<boolean>) => Promise<void>;

export function addQueue(field: () => AddField): PushAdd {
  let waiting: { text: string; add: () => Promise<boolean> }[] = [];
  let running = false;
  return async (text, add) => {
    field().setValue('');
    waiting.push({ text, add });
    if (running) return;
    running = true;
    try {
      while (waiting.length > 0) {
        if (await waiting[0]!.add().catch(() => false)) {
          waiting.shift();
          continue;
        }
        const left = waiting.map((w) => w.text).filter((t) => t.trim() !== '');
        waiting = [];
        if (left.length === 1 && field().value === '') field().setValue(left[0]!);
        else if (left.length > 0) field().notAdded(left);
      }
    } finally {
      running = false;
    }
  };
}

export function useAddQueue(field: AddField): PushAdd {
  const latest = useRef(field);
  latest.current = field;
  const toast = useToast();
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => void (gone.current = true);
  }, []);
  const queue = useRef<PushAdd | null>(null);
  return (queue.current ??= addQueue(() => (gone.current ? { value: ' ', setValue: () => undefined, notAdded: (texts) => toast.error(notAddedText(texts)) } : latest.current)));
}

/** Phrase des textes qui n'ont pas pu être ajoutés. */
export const notAddedText = (texts: readonly string[]): string => `Pas ajouté : ${texts.map((t) => `« ${t} »`).join(', ')}.`;
