import type { LabIcon } from '@jupyterlab/ui-components';
import { Token } from '@lumino/coreutils';
import type { ISignal } from '@lumino/signaling';

/**
 * A terminal text editor on the launcher's "Open" section, launched by typing
 * its command into a fresh terminal. The launcher shows one tile
 * ({@link IEditorRegistry.current}); the full list badges running editors in
 * the terminals panel.
 */
export interface IEditor {
  /**
   * Stable id; also the default `$PATH` command probed for availability.
   */
  id: string;
  /**
   * Tile label, e.g. "Neovim".
   */
  label: string;
  /**
   * Tile tooltip.
   */
  caption: string;
  /**
   * The literal command typed into the new terminal, e.g. `nvim`.
   */
  command: string;
  /**
   * Brand icon for the tile.
   */
  icon: LabIcon;
  /**
   * Preference order: the first qualifying candidate by rank wins the tile.
   */
  rank: number;
  /**
   * When false, skip the `which`-based availability check — for aliases or
   * shell functions not on PATH. Defaults to true.
   */
  requireAvailable: boolean;
}

/**
 * A read-only, observable view of the launcher's terminal editors: the
 * built-ins merged with the user's `editors` setting.
 */
export interface IEditorRegistry {
  /**
   * The merged editor list (disabled entries removed); the terminals panel
   * uses it to badge running editors.
   */
  readonly editors: IEditor[];

  /**
   * The single launcher tile: the first editor, by rank, whose command is on
   * `$PATH`, or `null` when none qualifies.
   */
  readonly current: IEditor | null;

  /**
   * Emitted whenever {@link editors} or {@link current} changes.
   */
  readonly changed: ISignal<IEditorRegistry, void>;
}

/**
 * DI token for {@link IEditorRegistry}. Provided by `jupyterlab-coding-agents`.
 */
export const IEditorRegistry = new Token<IEditorRegistry>(
  'jupyterlab-agent-common:IEditorRegistry',
  'A read-only, observable view of the launcher terminal editors, shared so the launcher tile and the terminals panel agree on the list and icons.'
);
