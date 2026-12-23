import { Notification } from '@jupyterlab/apputils';
import { PathExt } from '@jupyterlab/coreutils';
import type { TranslationBundle } from '@jupyterlab/translation';
import {
  closeIcon,
  HTMLSelect,
  LabIcon,
  ReactWidget
} from '@jupyterlab/ui-components';
import type { CommandRegistry } from '@lumino/commands';
import type { Message } from '@lumino/messaging';
import type { IAgent } from 'jupyterlab-agent-common';
import * as React from 'react';

import { contextSummary } from './popup';
import { serverPath } from './prompt';
import type { IQueuedPrompt, PromptQueue } from './queue';
import { parseTargetKey, targetKey, type AskAgentTarget } from './targets';
import type { ISessionTarget } from './targetPicker';

/**
 * Registered by `jupyterlab-code-walkthrough`; only the name is shared here.
 */
const HIGHLIGHT_LINES_COMMAND = 'jupyterlab-code-walkthrough:highlight-lines';

/**
 * Textarea height that fits `text` without scrolling, bounded so one long
 * comment cannot crowd out the rest of the queue.
 */
function rowsFor(text: string): number {
  return Math.min(8, Math.max(2, text.split('\n').length));
}

function targetIsLive(
  target: AskAgentTarget | null,
  agents: readonly IAgent[],
  targets: readonly ISessionTarget[]
): boolean {
  if (target === null) {
    return false;
  }
  if (target.kind === 'new') {
    return agents.some(agent => agent.id === target.agentId);
  }
  const key = targetKey(target);
  return targets.some(session => session.key === key);
}

function QueuePanelComponent(props: AskAgentQueuePanel.IOptions): JSX.Element {
  const {
    queue,
    commands,
    agents: readAgents,
    targets: readTargets,
    sending: readSending,
    trans,
    onSend,
    onClear
  } = props;

  // The widget re-renders on every queue, agent registry and terminal
  // change, so these snapshots stay current.
  const items = queue.items;
  const agents = readAgents();
  const targets = readTargets();
  const sending = readSending();

  const complete = items.every(item => item.instruction.trim().length > 0);
  const targeted = items.every(item =>
    targetIsLive(item.target, agents, targets)
  );
  const canSend = items.length > 0 && complete && targeted && !sending;

  const jumpTo = (item: IQueuedPrompt): void => {
    const { context } = item;
    const path = serverPath(context);
    // The highlighter needs working-file line numbers: notebook lines are
    // cell-relative and diff lines may index another revision — just open.
    const jump =
      commands.hasCommand(HIGHLIGHT_LINES_COMMAND) &&
      context.cell === undefined &&
      context.startLine !== undefined &&
      context.linesInWorkingFile !== false &&
      PathExt.extname(path) !== '.ipynb'
        ? commands.execute(HIGHLIGHT_LINES_COMMAND, {
            path,
            line: context.startLine,
            endLine: context.endLine ?? context.startLine
          })
        : commands.execute('docmanager:open', { path });
    jump.catch((error: unknown) => {
      console.error(
        'jupyterlab-ask-agent: failed to open the queued location',
        error
      );
      Notification.error(trans.__('Could not open %1', path), {
        autoClose: 3000
      });
    });
  };

  if (items.length === 0) {
    return (
      <div className="jp-AskAgentQueue-body">
        <div className="jp-AskAgentQueue-blank">
          {trans.__(
            'No queued prompts. Select code in an editor, notebook or git diff and choose “Queue” in the ask-agent popup; each prompt keeps its own destination and everything is sent in one go.'
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="jp-AskAgentQueue-body">
      <ul className="jp-AskAgentQueue-list">
        {items.map(item => {
          const summary = contextSummary(item.context, trans);
          const missing = item.instruction.trim().length === 0;
          const target = item.target;
          const live = targetIsLive(target, agents, targets);
          let icon: LabIcon | null = null;
          let targetTitle = trans.__(
            'The destination picked for this prompt is gone — choose another'
          );
          if (live && target !== null) {
            if (target.kind !== 'new') {
              const key = targetKey(target);
              const session = targets.find(entry => entry.key === key);
              icon = session?.icon ?? null;
              targetTitle = session?.description ?? '';
            } else {
              const agent = agents.find(entry => entry.id === target.agentId);
              icon = agent?.icon ?? null;
              targetTitle = agent?.start
                ? agent.caption
                : trans.__(
                    'Starts %1 in a new terminal',
                    agent?.label ?? target.agentId
                  );
            }
          }
          return (
            <li className="jp-AskAgentQueue-item" key={item.id}>
              <div className="jp-AskAgentQueue-itemHeader">
                <button
                  type="button"
                  className="jp-AskAgentQueue-itemContext"
                  title={trans.__(
                    'Open %1 in the editor',
                    serverPath(item.context)
                  )}
                  onClick={() => jumpTo(item)}
                >
                  {summary}
                </button>
                <button
                  type="button"
                  className="jp-AskAgentQueue-itemRemove"
                  title={trans.__('Remove from the queue')}
                  aria-label={trans.__('Remove from the queue')}
                  onClick={() => queue.remove(item.id)}
                >
                  <closeIcon.react
                    tag="span"
                    className="jp-AskAgentQueue-itemRemoveIcon"
                  />
                </button>
              </div>
              {item.context.text.length > 0 && (
                <pre className="jp-AskAgentQueue-snippet">
                  {item.context.text}
                </pre>
              )}
              {/* Uncontrolled on purpose: re-renders arrive as posted Lumino
                  updates, late enough to revert keystrokes if controlled. */}
              <textarea
                className="jp-AskAgentQueue-instruction"
                rows={rowsFor(item.instruction)}
                spellCheck={false}
                aria-invalid={missing}
                aria-label={trans.__('Instruction about %1', summary)}
                placeholder={trans.__('Describe the change…')}
                defaultValue={item.instruction}
                onChange={event =>
                  queue.updateInstruction(item.id, event.target.value)
                }
              />
              <div className="jp-AskAgentQueue-itemTargetRow">
                <span
                  className="jp-AskAgentQueue-itemTargetIcon"
                  aria-hidden="true"
                >
                  {icon !== null && <icon.react tag="span" />}
                </span>
                <HTMLSelect
                  className="jp-AskAgentQueue-itemTarget"
                  aria-invalid={!live}
                  aria-label={trans.__('Send to')}
                  title={targetTitle}
                  value={live && target !== null ? targetKey(target) : ''}
                  onChange={event => {
                    const picked = parseTargetKey(event.target.value);
                    if (picked !== null) {
                      queue.updateTarget(item.id, picked);
                    }
                  }}
                >
                  {!live && (
                    <option value="" disabled>
                      {trans.__('Choose where to send…')}
                    </option>
                  )}
                  {targets.length > 0 && (
                    <optgroup label={trans.__('Running agents')}>
                      {targets.map(session => (
                        <option key={session.key} value={session.key}>
                          {session.target.kind === 'session'
                            ? trans.__(
                                'Terminal %1 · %2',
                                session.detail,
                                session.label
                              )
                            : trans.__(
                                '%1 · %2',
                                session.label,
                                session.detail
                              )}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {agents.length > 0 && (
                    <optgroup
                      label={
                        agents.some(agent => agent.startLabel !== undefined)
                          ? trans.__('New session')
                          : trans.__('New terminal')
                      }
                    >
                      {agents.map(agent => (
                        <option
                          key={agent.id}
                          value={targetKey({ kind: 'new', agentId: agent.id })}
                        >
                          {trans.__(
                            '%1 · %2',
                            agent.startLabel ?? trans.__('New terminal'),
                            agent.label
                          )}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </HTMLSelect>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="jp-AskAgentQueue-footer">
        {agents.length === 0 && targets.length === 0 && (
          <div className="jp-AskAgentQueue-noTargets">
            {trans.__(
              'No agent accepts an initial prompt. Configure agents in the Coding Agents settings.'
            )}
          </div>
        )}
        <div className="jp-AskAgentQueue-actions">
          <button
            type="button"
            className="jp-AskAgentQueue-clear"
            disabled={sending}
            title={trans.__('Remove every queued prompt')}
            onClick={onClear}
          >
            {trans.__('Clear')}
          </button>
          <button
            type="button"
            className="jp-AskAgentQueue-send"
            disabled={!canSend}
            title={
              sending
                ? trans.__('Sending…')
                : !complete
                  ? trans.__('Every queued prompt needs an instruction')
                  : !targeted
                    ? trans.__('Every queued prompt needs a destination')
                    : trans.__(
                        'Send each queued prompt to its chosen destination'
                      )
            }
            onClick={() => {
              if (canSend) {
                onSend();
              }
            }}
          >
            {sending
              ? trans.__('Sending…')
              : trans._n('Send %1 prompt', 'Send %1 prompts', items.length)}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * The right-sidebar review panel for queued ask-agent prompts: an editable
 * list with per-prompt destinations, plus a send button that flushes the
 * whole queue, combining prompts that share a destination into one
 * numbered message.
 */
export class AskAgentQueuePanel extends ReactWidget {
  constructor(options: AskAgentQueuePanel.IOptions) {
    super();
    this._options = options;
    this.addClass('jp-AskAgentQueue');
    options.queue.changed.connect(this._onQueueChanged, this);
  }

  /**
   * Render the panel content.
   */
  render(): JSX.Element {
    return <QueuePanelComponent {...this._options} />;
  }

  /**
   * Dispose on close rather than leaving a detached widget behind; the
   * plugin recreates the panel on demand and the queue lives on in the model.
   */
  protected onCloseRequest(msg: Message): void {
    super.onCloseRequest(msg);
    this.dispose();
  }

  private _onQueueChanged(): void {
    this.update();
  }

  private _options: AskAgentQueuePanel.IOptions;
}

/**
 * A namespace for `AskAgentQueuePanel` statics.
 */
export namespace AskAgentQueuePanel {
  /**
   * Construction options for {@link AskAgentQueuePanel}.
   */
  export interface IOptions {
    /**
     * The queue the panel lists and edits.
     */
    queue: PromptQueue;

    /**
     * Command registry used to open queued locations in the editor.
     */
    commands: CommandRegistry;

    /**
     * Live reader of the prompt-capable agents (called on every render).
     */
    agents: () => IAgent[];

    /**
     * Live reader of the running agent terminals and sessions (called on
     * every render).
     */
    targets: () => ISessionTarget[];

    /**
     * Live reader of whether a batch send is in flight; while true the send
     * and clear buttons are disabled.
     */
    sending: () => boolean;

    /**
     * Translation bundle for the panel's own labels.
     */
    trans: TranslationBundle;

    /**
     * Send every queued prompt to its own destination (called only while
     * all instructions and destinations are valid).
     */
    onSend: () => void;

    /**
     * Clear the queue (the plugin offers an undo toast).
     */
    onClear: () => void;
  }
}
