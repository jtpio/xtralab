import {
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';
import { ISettingRegistry } from '@jupyterlab/settingregistry';
import { DisposableDelegate, type IDisposable } from '@lumino/disposable';
import { ISignal, Signal } from '@lumino/signaling';
import {
  IAgentRegistry,
  IAgentSessions,
  type IAgent
} from 'jupyterlab-agent-common';

import { mergeAgents, type IAgentSettings } from './agents';
import { fetchAvailableCommands } from './availability';
import { registerAgentCommands } from './commands';
import { registerSchemaDefaults, SETTINGS_ID } from './schemaDefaults';

/**
 * Concrete {@link IAgentRegistry}. The provider plugin sets the configured
 * agents with {@link setAgents}, kept off the shared token; other plugins add
 * theirs with {@link addAgent}.
 */
class AgentRegistry implements IAgentRegistry {
  /**
   * The current agents, filtered by availability and sorted by rank.
   */
  get agents(): IAgent[] {
    return this._agents;
  }

  /**
   * Emitted whenever {@link agents} changes.
   */
  get changed(): ISignal<IAgentRegistry, void> {
    return this._changed;
  }

  /**
   * Replace the configured agents and notify observers.
   */
  setAgents(agents: IAgent[]): void {
    this._configured = agents;
    this._update();
  }

  /**
   * Add an agent next to the configured ones.
   */
  addAgent(agent: IAgent): IDisposable {
    this._added.push(agent);
    this._update();
    return new DisposableDelegate(() => {
      const index = this._added.indexOf(agent);
      if (index !== -1) {
        this._added.splice(index, 1);
        this._update();
      }
    });
  }

  private _update(): void {
    // A configured agent wins over an added one with the same id.
    const byId = new Map<string, IAgent>();
    for (const agent of [...this._configured, ...this._added]) {
      if (!byId.has(agent.id)) {
        byId.set(agent.id, agent);
      }
    }
    this._agents = [...byId.values()].sort((a, b) => a.rank - b.rank);
    this._changed.emit();
  }

  private _agents: IAgent[] = [];
  private _configured: IAgent[] = [];
  private _added: IAgent[] = [];
  private _changed = new Signal<IAgentRegistry, void>(this);
}

/**
 * Provides {@link IAgentRegistry}: merges the built-in agents with the
 * `agents` setting, probes the server's `$PATH`, and registers one command per
 * agent. `activate` awaits the first probe, so consumers see the agents on
 * activation.
 */
export const agentRegistryPlugin: JupyterFrontEndPlugin<IAgentRegistry> = {
  id: SETTINGS_ID,
  description:
    'Provides the list of coding agents (built-in or user-configured), resolved against the server PATH, and one command to start each of them.',
  autoStart: true,
  provides: IAgentRegistry,
  optional: [ISettingRegistry, IAgentSessions],
  activate: async (
    app: JupyterFrontEnd,
    settingRegistry: ISettingRegistry | null,
    agentSessions: IAgentSessions | null
  ): Promise<IAgentRegistry> => {
    const registry = new AgentRegistry();

    let registered: IDisposable | null = null;

    const apply = async (overrides: IAgentSettings[]): Promise<void> => {
      const agents = mergeAgents(overrides);

      const probe = Array.from(
        new Set(
          agents
            .filter(agent => agent.requireAvailable)
            .map(agent => agent.command)
        )
      );
      const available = await fetchAvailableCommands(probe);

      registry.setAgents(filterAgents(agents, available));
    };

    registry.changed.connect(() => {
      registered?.dispose();
      registered = registerAgentCommands(app, registry.agents, agentSessions);
    });

    const readOverrides = (
      settings: ISettingRegistry.ISettings
    ): IAgentSettings[] => {
      const raw = settings.composite.agents;
      return Array.isArray(raw) ? (raw as IAgentSettings[]) : [];
    };

    if (settingRegistry) {
      // Must precede the first `load`: the schema defers loading until a
      // transform is registered.
      registerSchemaDefaults(settingRegistry);
      try {
        const settings = await settingRegistry.load(SETTINGS_ID);
        await apply(readOverrides(settings));
        settings.changed.connect(async () => {
          try {
            await apply(readOverrides(settings));
          } catch (reason) {
            console.error(
              'jupyterlab-coding-agents: failed to reapply agent settings',
              reason
            );
          }
        });
      } catch (reason) {
        console.error(
          'jupyterlab-coding-agents: failed to load agent settings',
          reason
        );
        await apply([]);
      }
    } else {
      await apply([]);
    }

    return registry;
  }
};

/**
 * Drop agents whose command isn't on `$PATH`, keeping `requireAvailable:
 * false` entries. When `available` is `null` (probe failed), fail open and
 * return the input unchanged.
 */
function filterAgents(
  agents: IAgent[],
  available: Set<string> | null
): IAgent[] {
  if (!available) {
    return agents;
  }
  return agents.filter(
    agent => !agent.requireAvailable || available.has(agent.command)
  );
}
