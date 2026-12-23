import { Token } from '@lumino/coreutils';

import type { FileTreeBrowser } from './browser';

/**
 * The file tree browser. The package does not export this token: only the
 * plugins of the file browser use it.
 */
export const IFileTreeBrowser = new Token<IFileTreeBrowser>(
  'jupyterlab-file-tree-browser:IFileTreeBrowser',
  'The file tree browser.'
);

export type IFileTreeBrowser = FileTreeBrowser;
