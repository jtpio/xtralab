import type { JupyterFrontEndPlugin } from '@jupyterlab/application';

import { agentRegistryPlugin } from './agentRegistry';
import { agentSessionsPlugin } from './agentSessions';
import { editorRegistryPlugin } from './editorRegistry';

const plugins: JupyterFrontEndPlugin<unknown>[] = [
  agentRegistryPlugin,
  agentSessionsPlugin,
  editorRegistryPlugin
];

export default plugins;
