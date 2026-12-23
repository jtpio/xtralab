import type { LabIcon } from '@jupyterlab/ui-components';
import { Token } from '@lumino/coreutils';
import type { IDisposable } from '@lumino/disposable';
import type { ISignal } from '@lumino/signaling';
import type { Widget } from '@lumino/widgets';

/**
 * What an agent receives when it starts.
 */
export interface IAgentStartOptions {
  /**
   * The first prompt, empty for none.
   */
  prompt: string;
  /**
   * The folder to work in, relative to the root.
   */
  cwd?: string;
}

/**
 * A running session of an agent that does not run in a terminal, for example
 * an open chat with a persona.
 */
export interface IAgentSession {
  /**
   * Stable id, unique among the sessions of the agent.
   */
  id: string;
  /**
   * Display name that tells the sessions of the agent apart, for example the
   * name and the folder of the chat.
   */
  label: string;
}

/**
 * The running sessions of an agent, and a way to send a prompt into one. The
 * ask-agent popup and its queue offer them next to the agent terminals.
 */
export interface IAgentSessionProvider {
  /**
   * Snapshot of the running sessions.
   */
  list(): IAgentSession[];
  /**
   * Emitted whenever the {@link list} snapshot may have changed.
   */
  readonly changed: ISignal<IAgentSessionProvider, void>;
  /**
   * Send `prompt` into the session `id` without revealing it. Rejects when
   * the session is gone.
   */
  sendPrompt(id: string, prompt: string): Promise<void>;
  /**
   * Reveal the session `id`.
   */
  open(id: string): Promise<void>;
}

/**
 * An agent card on the launcher. `command` is the literal text typed into the
 * new terminal, so interactive-shell aliases resolve.
 */
export interface IAgent {
  /**
   * Stable id; keys the settings merge and the per-agent launch command.
   */
  id: string;
  /**
   * Card label, e.g. "Claude".
   */
  label: string;
  /**
   * Card tooltip; also the palette command caption.
   */
  caption: string;
  /**
   * The literal command typed into the new terminal.
   */
  command: string;
  /**
   * Brand icon for the card.
   */
  icon: LabIcon;
  /**
   * Sort position among the launcher's agent cards.
   */
  rank: number;
  /**
   * When false, skip the `which`-based availability check — for aliases or
   * shell functions not on PATH. Defaults to true.
   */
  requireAvailable: boolean;
  /**
   * Argv tokens spliced between `command` and the shell-quoted prompt:
   * `[]` appends the prompt positionally, `['-i']` prefixes a flag, and
   * `undefined` means no prompt support (the launcher dims the button).
   * Agents with {@link start} use `[]` when they take a prompt.
   */
  promptArgs?: string[];
  /**
   * Start the agent elsewhere than in a new terminal, for example in a chat;
   * `command` is then only an identifier. Resolves with the opened widget.
   */
  start?: (options: IAgentStartOptions) => Promise<Widget | undefined>;
  /**
   * What {@link start} opens, for the ask-agent popup and its queue, for
   * example "New chat". Defaults to "New terminal".
   */
  startLabel?: string;
  /**
   * The running sessions of an agent with {@link start}. Agents that run in
   * terminals do not need it: the terminals panel finds them.
   */
  sessions?: IAgentSessionProvider;
}

/**
 * An observable view of the launcher's available agents — the merged,
 * availability-filtered list the launcher renders — shared so other plugins
 * (e.g. the terminals panel) can surface the same agents and icons, and add
 * their own.
 */
export interface IAgentRegistry {
  /**
   * The current agents, filtered by availability and sorted by rank.
   */
  readonly agents: IAgent[];

  /**
   * Emitted whenever {@link agents} changes.
   */
  readonly changed: ISignal<IAgentRegistry, void>;

  /**
   * Add an agent next to the configured ones, for example a chat persona
   * that sets {@link IAgent.start}. The launcher, the omnibox and the
   * ask-agent popup offer it; disposing the result removes it.
   */
  addAgent(agent: IAgent): IDisposable;
}

/**
 * DI token for {@link IAgentRegistry}. Provided by `jupyterlab-coding-agents`;
 * consumers depend on it optionally so that they work without that extension.
 */
export const IAgentRegistry = new Token<IAgentRegistry>(
  'jupyterlab-agent-common:IAgentRegistry',
  'An observable view of the launcher agents, shared so other plugins can offer the same agent list and icons, and add agents.'
);

/**
 * The command id that launches a given agent in a new terminal, defined in
 * the shared contract module so the launcher and consumers agree on it.
 */
export function agentCommandId(agentId: string): string {
  return `jupyterlab-coding-agents:start:${agentId}`;
}

/**
 * Shared map from terminal session name to the agent command it was launched
 * with — the optimistic half of the running-agent badge, shown until server
 * detection confirms. Its own token so the launcher (writer) and terminals
 * panel (reader) can share it without an activation cycle.
 */
export interface IAgentSessions {
  /**
   * The agent command a session was launched with, or `null` if unknown.
   */
  get(sessionName: string): string | null;

  /**
   * Record that a session was launched as the given agent command.
   */
  set(sessionName: string, command: string): void;

  /**
   * Forget a session so the map stays bounded.
   */
  delete(sessionName: string): void;

  /**
   * Emitted with the session name whenever a record is added or removed.
   */
  readonly changed: ISignal<IAgentSessions, string>;
}

/**
 * DI token for {@link IAgentSessions}.
 */
export const IAgentSessions = new Token<IAgentSessions>(
  'jupyterlab-agent-common:IAgentSessions',
  'A shared map from terminal session name to the agent command it was launched with.'
);
