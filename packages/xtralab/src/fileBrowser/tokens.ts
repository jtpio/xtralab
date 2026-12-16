import { Token } from '@lumino/coreutils';

import type { XtralabFileBrowser } from './browser';

/**
 * The xtralab file browser. The package does not export this token: only the
 * plugins of the file browser use it.
 */
export const IXtralabFileBrowser = new Token<IXtralabFileBrowser>(
  'xtralab:IXtralabFileBrowser',
  'The xtralab file browser.'
);

export type IXtralabFileBrowser = XtralabFileBrowser;
