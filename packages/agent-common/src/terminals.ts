import type { MainAreaWidget } from '@jupyterlab/apputils';
import type { ITerminal } from '@jupyterlab/terminal';
import type { CommandRegistry } from '@lumino/commands';
import { Token } from '@lumino/coreutils';
import type { ISignal } from '@lumino/signaling';

import { hasServer } from './server';

/**
 * One running terminal session with a confirmed coding agent inside — an
 * entry of {@link IAgentTerminals.sessions}.
 */
export interface IAgentTerminalSession {
  /**
   * The terminal session name (terminado's, e.g. `1`).
   */
  name: string;

  /**
   * The agent identifier detection reported: the configured `command`, or the
   * canonical `id` when the command is an alias (e.g. `ccm` spawning `claude`).
   */
  command: string;

  /**
   * Display label — the session's real (program-published) title.
   */
  label: string;

  /**
   * The latest meaningful line of the agent's output, when its tab is open
   * and the activity line is enabled; `null` otherwise.
   */
  activity: string | null;
}

/**
 * Running agent terminals, and a way to send a prompt into one.
 *
 * Only sessions with a detection-*confirmed* running agent are listed — never
 * optimistic launch tags: pasted prompt text must land in an agent's TUI, not
 * a shell prompt where it would be executed.
 */
export interface IAgentTerminals {
  /**
   * Snapshot of the sessions with a detection-confirmed running agent.
   */
  sessions(): IAgentTerminalSession[];

  /**
   * Emitted whenever the {@link sessions} snapshot may have changed.
   */
  readonly changed: ISignal<IAgentTerminals, void>;

  /**
   * Paste `prompt` (bracketed-paste-wrapped) into the named session and press
   * Enter, writing straight to its websocket without revealing or focusing
   * its tab. Rejects when the session is gone or no agent runs in it anymore.
   */
  sendPrompt(name: string, prompt: string): Promise<void>;
}

/**
 * DI token for {@link IAgentTerminals}. Provided by
 * `jupyterlab-agent-terminals`; consumed optionally by `jupyterlab-ask-agent`,
 * so each side works without the other.
 */
export const IAgentTerminals = new Token<IAgentTerminals>(
  'jupyterlab-agent-common:IAgentTerminals',
  'The running terminal sessions with a detected coding agent, and a way to send a prompt into one.'
);

/**
 * Open a fresh terminal, type `invocation` into it as if the user had, and
 * label the tab. `onSession` receives the new session's name so callers can
 * launch-tag it for the terminals panel. Resolves with the host
 * `MainAreaWidget` so the caller can place it.
 */
export async function launchInTerminal(
  commands: CommandRegistry,
  options: {
    cwd?: string;
    invocation: string;
    label: string;
    onSession?: (sessionName: string) => void;
  }
): Promise<MainAreaWidget<ITerminal.ITerminal>> {
  const { cwd, invocation, label, onSession } = options;
  const main = (await commands.execute('terminal:create-new', {
    cwd
  })) as MainAreaWidget<ITerminal.ITerminal>;
  // `revealed` chains off the terminal's `ready` promise, so awaiting it
  // guarantees the widget finished construction and connected its listeners.
  await main.revealed;

  const session = main.content.session;
  onSession?.(session.name);

  const applyLabel = (): void => {
    if (main.isDisposed || main.content.isDisposed) {
      return;
    }
    main.content.title.label = label;
  };

  const sendCommand = (): void => {
    session.send({
      type: 'stdin',
      content: [invocation + '\r']
    });
    // XTerm's `_initialConnection` resets the title on first connect; we run
    // after it, so this label survives. A title escape still wins (`onTitleChange`).
    applyLabel();
  };

  // Without waiting for `connected` the stdin write races the websocket
  // handshake and the command silently disappears. The JupyterLite shell
  // also queries the terminal colors when it starts, and reads the command
  // as the answer if it comes too early: there, wait for its output to settle.
  const waitForPrompt = !hasServer();
  let sent = false;
  let settle: ReturnType<typeof setTimeout> | undefined;
  const sendOnce = (): void => {
    if (!sent) {
      sent = true;
      clearTimeout(settle);
      session.messageReceived.disconnect(onMessage);
      sendCommand();
    }
  };
  const onMessage = (sender: unknown, message: { type: string }): void => {
    if (message.type === 'stdout') {
      clearTimeout(settle);
      settle = setTimeout(sendOnce, SETTLE_MS);
    }
  };
  const onConnected = (): void => {
    if (session.connectionStatus !== 'connected') {
      return;
    }
    session.connectionStatusChanged.disconnect(onConnected);
    if (waitForPrompt) {
      setTimeout(sendOnce, PROMPT_TIMEOUT_MS);
    } else {
      sendOnce();
    }
  };
  if (waitForPrompt) {
    session.messageReceived.connect(onMessage);
  }
  session.connectionStatusChanged.connect(onConnected);
  onConnected();

  return main;
}

/**
 * How long the output of a JupyterLite shell must stay quiet before the
 * command is sent, and the longest wait for it.
 */
const SETTLE_MS = 300;
const PROMPT_TIMEOUT_MS = 5000;
