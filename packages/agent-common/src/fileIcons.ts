import type { LabIcon } from '@jupyterlab/ui-components';
import { Token } from '@lumino/coreutils';

/**
 * The icons that the file tree browser shows for files, for other plugins
 * that list or open files.
 */
export interface IFileIcons {
  /**
   * The icon of the file at `path`.
   */
  getIcon(path: string): LabIcon;

  /**
   * Like {@link getIcon}, but `null` for a file with the generic icon.
   */
  getSpecificIcon(path: string): LabIcon | null;
}

/**
 * DI token for {@link IFileIcons}. Provided by `jupyterlab-file-tree-browser`;
 * consumed optionally by `jupyterlab-rich-git-diff`.
 */
export const IFileIcons = new Token<IFileIcons>(
  'jupyterlab-agent-common:IFileIcons',
  'The icons that the file tree browser shows for files.'
);
