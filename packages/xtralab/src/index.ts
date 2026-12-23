import type { JupyterFrontEndPlugin } from '@jupyterlab/application';

import aboutPlugin from './about';
import searchReplacePlugin from './searchReplace';

const plugins: JupyterFrontEndPlugin<unknown>[] = [
  aboutPlugin,
  searchReplacePlugin
];

export default plugins;
