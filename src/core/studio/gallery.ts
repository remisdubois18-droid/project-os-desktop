/**
 * Galerie des méthodes (SM-12, UC-13, UC-07) — logique pure : classement en rubriques, cartes, noms accessibles, actions et
 * chemins selon les droits, méthodes de référence, méthode proposée à « Utiliser », liste « Versions ».
 *
 * SQUELETTE (étape 1 du lot) : les types sont posés pour que les essais se compilent ; rien n'est construit.
 */
import type { MethodVersionSummary } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import type { LibraryEntryState } from './library';

const TODO = (): never => {
  throw new Error('SM-12 : galerie des méthodes à construire.');
};

export type GalleryRight = 'use' | 'createDraft' | 'updateDraft' | 'exportPack' | 'readPack' | 'importPack' | 'importDefinition' | 'archive' | 'restore';
export type GalleryRights = Readonly<Record<GalleryRight, boolean>>;
export const GALLERY_RIGHT_METHODS = {} as Readonly<Record<GalleryRight, string>>;
export const galleryRights = (_granted: (method: string) => boolean): GalleryRights => TODO();

export const GALLERY = {} as Readonly<Record<'unreadable' | 'addNote' | 'restoreNote', string>>;
export const REFERENCE_METHOD_KEYS: readonly string[] = [];

export type PathId = 'adapt' | 'assistant' | 'import' | 'blank';
export interface GalleryPath {
  id: PathId;
  title: string;
  text: string;
}
export const galleryPaths = (_rights: GalleryRights): GalleryPath[] => TODO();

export type CardContent = { state: 'loading' } | { state: 'failed' } | { state: 'read'; definition: MethodDefinition };
export const contentKey = (_key: string, _version: string): string => TODO();

export type SectionId = 'provided' | 'space' | 'imported' | 'archived';
export type CardActionKind = 'use' | 'open' | 'openDraft' | 'copy' | 'newVersion' | 'export' | 'archive' | 'restore' | 'add';
export interface CardAction {
  kind: CardActionKind;
  label: string;
  name: string;
  menu: boolean;
}
export interface GalleryCard {
  key: string;
  name: string;
  section: SectionId;
  version: string;
  reference: LibraryEntryState | null;
  content: 'read' | 'failed' | 'loading' | 'none';
  badge: string | null;
  lines: string[];
  actions: CardAction[];
  moreName: string;
}
export interface GallerySection {
  id: SectionId;
  title: string;
  cards: GalleryCard[];
  restoreNote: boolean;
  addNote: boolean;
}
export interface GalleryModel {
  sections: GallerySection[];
  paths: GalleryPath[];
}
export interface GalleryInput {
  methods: readonly MethodVersionSummary[];
  contents?: ReadonlyMap<string, CardContent>;
  rights: GalleryRights;
  extensionOrigin?: (key: string, version: string) => string | null;
}
export const buildGallery = (_input: GalleryInput): GalleryModel => TODO();
export const cardReads = (_methods: readonly MethodVersionSummary[]): { key: string; version: string }[] => TODO();
export const methodToUse = (_methods: readonly MethodVersionSummary[], _wanted: { key: string; version: string } | null | undefined): { key: string; version: string } | null => TODO();

export interface VersionRow {
  version: string;
  status: MethodVersionSummary['status'];
  label: string;
  shown: boolean;
  actions: CardAction[];
}
export const versionRows = (_input: { methods: readonly MethodVersionSummary[]; key: string; shown: string; rights: GalleryRights; formatDate: (iso: string) => string }): VersionRow[] => TODO();
