import type { JupyterFrontEndPlugin } from '@jupyterlab/application';
import { ISignal, Signal } from '@lumino/signaling';
import { IAgentSessions } from 'jupyterlab-agent-common';

class AgentSessions implements IAgentSessions {
  get(sessionName: string): string | null {
    return this._byName.get(sessionName) ?? null;
  }

  set(sessionName: string, command: string): void {
    if (this._byName.get(sessionName) === command) {
      return;
    }
    this._byName.set(sessionName, command);
    this._changed.emit(sessionName);
  }

  delete(sessionName: string): void {
    if (this._byName.delete(sessionName)) {
      this._changed.emit(sessionName);
    }
  }

  get changed(): ISignal<IAgentSessions, string> {
    return this._changed;
  }

  private _byName = new Map<string, string>();
  private _changed = new Signal<IAgentSessions, string>(this);
}

/**
 * Provides {@link IAgentSessions}; dependency-free so it can sit underneath
 * both the agent registry and the terminals panel.
 */
export const agentSessionsPlugin: JupyterFrontEndPlugin<IAgentSessions> = {
  id: 'jupyterlab-coding-agents:agent-sessions',
  description:
    'Shared map from terminal session to the agent command it was launched with, used to badge terminal rows with the running agent.',
  autoStart: true,
  provides: IAgentSessions,
  activate: (): IAgentSessions => new AgentSessions()
};
