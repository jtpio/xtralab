import type { JupyterFrontEndPlugin } from '@jupyterlab/application';

import aboutPlugin from './about';
import oldIdsPlugin from './oldIds';
import searchReplacePlugin from './searchReplace';

const plugins: JupyterFrontEndPlugin<unknown>[] = [
  aboutPlugin,
  oldIdsPlugin,
  searchReplacePlugin
];

export default plugins;

export {
  agentCommandId,
  hasGit,
  IAgentRegistry,
  IAgentSessions,
  IAgentTerminals
} from 'jupyterlab-agent-common';
export type {
  IAgent,
  IAgentSession,
  IAgentSessionProvider,
  IAgentStartOptions
} from 'jupyterlab-agent-common';
export { hasServerExtension } from './server';
