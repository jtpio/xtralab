import type { JupyterFrontEnd } from '@jupyterlab/application';
import { DisposableSet, type IDisposable } from '@lumino/disposable';
import {
  agentCommandId,
  launchInTerminal,
  type IAgent,
  type IAgentSessions
} from 'jupyterlab-agent-common';

import { buildAgentInvocation } from './invocation';

/**
 * Register a JupyterLab command per agent that opens a new terminal and types
 * the agent's shell command into it. Returns one disposable tearing down every
 * command, so a settings change can re-register without stale palette entries.
 * `agentSessions`, when given, launch-tags each session for the terminals panel.
 */
export function registerAgentCommands(
  app: JupyterFrontEnd,
  agents: IAgent[],
  agentSessions: IAgentSessions | null = null
): IDisposable {
  const disposables = new DisposableSet();
  for (const agent of agents) {
    const disposable = app.commands.addCommand(agentCommandId(agent.id), {
      label: agent.label,
      caption: agent.caption,
      icon: agent.icon,
      execute: async args => {
        const cwd = args['cwd'] as string | undefined;
        const promptArg = args['prompt'];
        const prompt = typeof promptArg === 'string' ? promptArg : '';
        if (agent.start) {
          return agent.start({ prompt, cwd });
        }
        const invocation = buildAgentInvocation(agent, prompt);
        return launchInTerminal(app.commands, {
          cwd,
          invocation,
          label: agent.label,
          // Optimistic tag; server-side detection takes over on its next poll.
          onSession: name => agentSessions?.set(name, agent.command)
        });
      }
    });
    disposables.add(disposable);
  }
  return disposables;
}
