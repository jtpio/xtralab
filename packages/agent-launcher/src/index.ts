import {
  ILabShell,
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';
import { ICommandPalette, MainAreaWidget } from '@jupyterlab/apputils';
import { ITranslator, nullTranslator } from '@jupyterlab/translation';
import { launcherIcon } from '@jupyterlab/ui-components';
import { find } from '@lumino/algorithm';
import type { ReadonlyPartialJSONObject } from '@lumino/coreutils';
import type { Widget } from '@lumino/widgets';
import {
  IAgentRegistry,
  IAgentSessions,
  IEditorRegistry
} from 'jupyterlab-agent-common';

import { LauncherDashboard } from './dashboard';

const CREATE_LAUNCHER_COMMAND = 'launcher:create';

/**
 * Replaces the stock JupyterLab launcher (disabled via
 * `jupyterlab.disabledExtensions`) with an agent-focused dashboard. It
 * deliberately does NOT provide `ILauncher` — other extensions would register
 * their cards on it and defeat the agent-only design.
 */
const plugin: JupyterFrontEndPlugin<void> = {
  id: 'jupyterlab-agent-launcher:launcher',
  description:
    'An agent-focused launcher that replaces the default JupyterLab launcher.',
  autoStart: true,
  requires: [IAgentRegistry],
  optional: [
    ILabShell,
    ICommandPalette,
    ITranslator,
    IAgentSessions,
    IEditorRegistry
  ],
  activate: (
    app: JupyterFrontEnd,
    registry: IAgentRegistry,
    labShell: ILabShell | null,
    palette: ICommandPalette | null,
    translator: ITranslator | null,
    agentSessions: IAgentSessions | null,
    editorRegistry: IEditorRegistry | null
  ): void => {
    const { commands, shell } = app;
    const trans = (translator ?? nullTranslator).load('jupyterlab');

    commands.addCommand(CREATE_LAUNCHER_COMMAND, {
      label: trans.__('New Launcher'),
      execute: (args: ReadonlyPartialJSONObject) => {
        const id = Private.nextId();
        const onAgentLaunch = (item: Widget): void => {
          // Slot the widget where this launcher sits; disposing the inner
          // ReactWidget cascades to its MainAreaWidget host via `content.disposed`.
          if (find(shell.widgets('main'), w => w === item)) {
            shell.add(item, 'main', { ref: id });
            launcher.dispose();
          }
        };
        const launcher = new LauncherDashboard({
          commands,
          registry,
          editor: editorRegistry?.current ?? null,
          agentSessions,
          onAgentLaunch,
          repoPath: '',
          cwd: '',
          trans
        });
        launcher.title.icon = launcherIcon;
        launcher.title.label = trans.__('Launcher');

        const main = new MainAreaWidget({ content: launcher });
        // Closing the only main-area widget would leave an empty shell.
        main.title.closable = !!Array.from(shell.widgets('main')).length;
        main.id = id;

        shell.add(main, 'main', {
          activate: args['activate'] as boolean,
          ref: args['ref'] as string
        });

        if (labShell) {
          labShell.layoutModified.connect(() => {
            main.title.closable =
              Array.from(labShell.widgets('main')).length > 1;
          }, main);
        }

        return main;
      }
    });

    if (palette) {
      palette.addItem({
        command: CREATE_LAUNCHER_COMMAND,
        category: trans.__('Launcher')
      });
    }

    if (labShell) {
      void app.restored.then(() => {
        const maybeCreate = (): void => {
          if (labShell.isEmpty('main')) {
            void commands.execute(CREATE_LAUNCHER_COMMAND);
          }
        };
        labShell.layoutModified.connect(() => {
          maybeCreate();
        });
        // If the restored layout is already empty the connect never fires.
        maybeCreate();
      });

      labShell.addButtonEnabled = true;
      labShell.addRequested.connect((sender, arg) => {
        const ref =
          arg.currentTitle?.owner.id ||
          arg.titles[arg.titles.length - 1].owner.id;
        return commands.execute(CREATE_LAUNCHER_COMMAND, { ref });
      });
    }
  }
};

namespace Private {
  let counter = 0;

  /**
   * Generate a unique id for a launcher widget.
   */
  export function nextId(): string {
    return `launcher-${counter++}`;
  }
}

export default plugin;
