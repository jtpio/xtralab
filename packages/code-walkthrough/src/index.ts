import type { JupyterFrontEndPlugin } from '@jupyterlab/application';

import highlightPlugin from './highlight';
import showOutputPlugin from './showOutput';
import walkthroughPlugin from './walkthrough';

const plugins: JupyterFrontEndPlugin<unknown>[] = [
  highlightPlugin,
  showOutputPlugin,
  walkthroughPlugin
];

export default plugins;
