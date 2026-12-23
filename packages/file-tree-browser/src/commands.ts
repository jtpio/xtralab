import { JupyterFrontEnd } from '@jupyterlab/application';
import { Clipboard } from '@jupyterlab/apputils';
import { PageConfig, PathExt, URLExt } from '@jupyterlab/coreutils';
import { ISettingRegistry } from '@jupyterlab/settingregistry';
import { ITranslator } from '@jupyterlab/translation';
import {
  addIcon,
  closeIcon,
  collapseAllIcon,
  copyIcon,
  cutIcon,
  downloadIcon,
  editIcon,
  fileIcon,
  fileUploadIcon,
  filterIcon,
  folderIcon,
  IDisposableMenuItem,
  LabIcon,
  linkIcon,
  newFolderIcon,
  notebookIcon,
  pasteIcon,
  RankedMenu,
  refreshIcon,
  stopIcon,
  terminalIcon,
  textEditorIcon
} from '@jupyterlab/ui-components';
import { ReadonlyPartialJSONObject } from '@lumino/coreutils';
import { ContextMenu, Widget } from '@lumino/widgets';
import { OPEN_DIFF_COMMAND, type IOpenDiffArgs } from 'jupyterlab-agent-common';

import { GIT_REPO_PATH } from './gitStatus';
import { toServerPath } from './paths';
import { IFileTreeBrowser } from './tokens';

/**
 * The command IDs of the file browser.
 *
 * The `filebrowser:` commands of JupyterLab act on the file browsers of
 * `IFileBrowserFactory`, so they cannot act on this one.
 */
export namespace CommandIDs {
  export const open = 'jupyterlab-file-tree-browser:open';

  export const openBrowserTab = 'jupyterlab-file-tree-browser:open-browser-tab';

  export const openGitDiff = 'jupyterlab-file-tree-browser:open-git-diff';

  export const openInTerminal = 'jupyterlab-file-tree-browser:open-in-terminal';

  export const createNewFile = 'jupyterlab-file-tree-browser:create-new-file';

  export const createNewDirectory =
    'jupyterlab-file-tree-browser:create-new-directory';

  export const createNewNotebook =
    'jupyterlab-file-tree-browser:create-new-notebook';

  export const newLauncher = 'jupyterlab-file-tree-browser:new-launcher';

  export const upload = 'jupyterlab-file-tree-browser:upload';

  export const rename = 'jupyterlab-file-tree-browser:rename';

  export const del = 'jupyterlab-file-tree-browser:delete';

  export const cut = 'jupyterlab-file-tree-browser:cut';

  export const copy = 'jupyterlab-file-tree-browser:copy';

  export const paste = 'jupyterlab-file-tree-browser:paste';

  export const duplicate = 'jupyterlab-file-tree-browser:duplicate';

  export const download = 'jupyterlab-file-tree-browser:download';

  export const shutdownKernel = 'jupyterlab-file-tree-browser:shutdown-kernel';

  export const copyPath = 'jupyterlab-file-tree-browser:copy-path';

  export const copyShareableLink =
    'jupyterlab-file-tree-browser:copy-shareable-link';

  export const copyDownloadLink =
    'jupyterlab-file-tree-browser:copy-download-link';

  export const refresh = 'jupyterlab-file-tree-browser:refresh';

  export const collapseAll = 'jupyterlab-file-tree-browser:collapse-all';

  export const toggleFileFilter =
    'jupyterlab-file-tree-browser:toggle-file-filter';

  export const toggleHiddenFiles =
    'jupyterlab-file-tree-browser:toggle-hidden-files';

  export const revealPath = 'jupyterlab-file-tree-browser:reveal-path';

  export const revealInFileTree =
    'jupyterlab-file-tree-browser:reveal-in-file-tree';
}

/**
 * The id of the "Open With" submenu. The one of the default file browser has
 * another id, so its plugin does not fill this submenu.
 */
const OPEN_WITH_SUBMENU_ID = 'jp-contextmenu-file-tree-browser-open-with';

/**
 * Add the commands of the file browser. They act on the selection: a right
 * click selects the row below the pointer first.
 */
export function addCommands(
  app: JupyterFrontEnd,
  browser: IFileTreeBrowser,
  translator: ITranslator,
  settings: ISettingRegistry.ISettings
): void {
  const { commands, docRegistry, shell } = app;
  const { model } = browser;
  const trans = translator.load('jupyterlab');

  const hasSelection = () => model.selectedPaths.length > 0;
  const hasOneItem = () => model.selectedPaths.length === 1;
  const hasFiles = () => model.selectedFiles.length > 0;
  const hasOneFolder = () => hasOneItem() && model.selectedFiles.length === 0;

  commands.addCommand(CommandIDs.open, {
    label: args => (args.label ?? args.factory ?? trans.__('Open')) as string,
    // A factory has an icon only if a file type has its name.
    icon: args =>
      args.factory
        ? docRegistry
            .getFileType(args.factory as string)
            ?.icon?.bindprops({ stylesheet: 'menuItem' })
        : folderIcon.bindprops({ stylesheet: 'menuItem' }),
    mnemonic: 0,
    describedBy: {
      args: {
        type: 'object',
        properties: {
          factory: {
            type: 'string',
            description:
              'The name of the widget factory that opens the selected files. Defaults to the default factory of each file.'
          }
        }
      }
    },
    isEnabled: hasFiles,
    execute: args =>
      Promise.all(
        model.selectedFiles.map(path =>
          commands.execute('docmanager:open', { path, factory: args.factory })
        )
      )
  });

  commands.addCommand(CommandIDs.openBrowserTab, {
    label: trans.__('Open in New Browser Tab'),
    icon: addIcon.bindprops({ stylesheet: 'menuItem' }),
    mnemonic: 0,
    isEnabled: hasFiles,
    execute: () =>
      Promise.all(
        model.selectedFiles.map(path =>
          commands.execute('docmanager:open-browser-tab', { path })
        )
      )
  });

  commands.addCommand(CommandIDs.openGitDiff, {
    label: args =>
      args.group === 'staged'
        ? trans.__('Git Diff (Staged)')
        : trans.__('Git Diff (Working)'),
    icon: LabIcon.resolve({ icon: 'git:diff' }).bindprops({
      stylesheet: 'menuItem'
    }),
    execute: args => {
      const change = Private.gitChanges(app, browser).find(
        candidate => candidate.group === args.group
      );
      if (!change) {
        return;
      }
      const diff: IOpenDiffArgs = { repoPath: GIT_REPO_PATH, change };
      return commands.execute(
        OPEN_DIFF_COMMAND,
        diff as unknown as ReadonlyPartialJSONObject
      );
    }
  });

  commands.addCommand(CommandIDs.openInTerminal, {
    label: trans.__('Open in Terminal'),
    icon: terminalIcon.bindprops({ stylesheet: 'menuItem' }),
    isVisible: () =>
      hasOneFolder() && commands.hasCommand('terminal:create-new'),
    execute: () => commands.execute('terminal:create-new', { cwd: model.cwd })
  });

  commands.addCommand(CommandIDs.createNewFile, {
    label: trans.__('New File'),
    caption: trans.__('Create a new file'),
    icon: textEditorIcon.bindprops({ stylesheet: 'menuItem' }),
    execute: () => model.createNew({ type: 'file', ext: 'txt' })
  });

  commands.addCommand(CommandIDs.createNewDirectory, {
    label: trans.__('New Folder'),
    caption: trans.__('Create a new folder'),
    icon: newFolderIcon.bindprops({ stylesheet: 'menuItem' }),
    execute: () => model.createNew({ type: 'directory' })
  });

  commands.addCommand(CommandIDs.createNewNotebook, {
    label: trans.__('New Notebook'),
    caption: trans.__('Create a new notebook'),
    icon: notebookIcon.bindprops({ stylesheet: 'menuItem' }),
    isVisible: () => commands.hasCommand('notebook:create-new'),
    execute: () => commands.execute('notebook:create-new', { cwd: model.cwd })
  });

  commands.addCommand(CommandIDs.newLauncher, {
    label: trans.__('New Launcher'),
    caption: trans.__('Open a new launcher'),
    // Not a menu item icon: the styles of the launcher button color it.
    icon: addIcon,
    execute: () => commands.execute('launcher:create', { cwd: model.cwd })
  });

  commands.addCommand(CommandIDs.upload, {
    label: trans.__('Upload Files'),
    caption: trans.__('Upload Files'),
    icon: fileUploadIcon.bindprops({ stylesheet: 'menuItem' }),
    execute: () => {
      const input = document.createElement('input');
      input.type = 'file';
      input.multiple = true;
      input.onchange = () => {
        void model.upload(input.files!);
      };
      input.click();
    }
  });

  commands.addCommand(CommandIDs.rename, {
    label: trans.__('Rename'),
    icon: editIcon.bindprops({ stylesheet: 'menuItem' }),
    mnemonic: 0,
    isVisible: hasOneItem,
    execute: () => model.rename()
  });

  commands.addCommand(CommandIDs.del, {
    label: () =>
      PageConfig.getOption('delete_to_trash') === 'true'
        ? trans.__('Move to Trash')
        : trans.__('Delete'),
    icon: closeIcon.bindprops({ stylesheet: 'menuItem' }),
    mnemonic: 0,
    isEnabled: hasSelection,
    execute: () => model.delete()
  });

  commands.addCommand(CommandIDs.cut, {
    label: trans.__('Cut'),
    icon: cutIcon.bindprops({ stylesheet: 'menuItem' }),
    isEnabled: hasSelection,
    execute: () => model.cut()
  });

  commands.addCommand(CommandIDs.copy, {
    label: trans.__('Copy'),
    icon: copyIcon.bindprops({ stylesheet: 'menuItem' }),
    mnemonic: 0,
    isEnabled: hasSelection,
    execute: () => model.copy()
  });

  commands.addCommand(CommandIDs.paste, {
    label: trans.__('Paste'),
    icon: pasteIcon.bindprops({ stylesheet: 'menuItem' }),
    mnemonic: 0,
    isEnabled: () => model.hasClipboard,
    execute: () => model.paste()
  });

  commands.addCommand(CommandIDs.duplicate, {
    label: trans.__('Duplicate'),
    icon: copyIcon.bindprops({ stylesheet: 'menuItem' }),
    isEnabled: hasFiles,
    execute: () => model.duplicate()
  });

  commands.addCommand(CommandIDs.shutdownKernel, {
    label: trans.__('Shut Down Kernel'),
    icon: stopIcon.bindprops({ stylesheet: 'menuItem' }),
    isVisible: () => model.hasRunningKernel,
    execute: () => model.shutdownKernels()
  });

  commands.addCommand(CommandIDs.copyPath, {
    label: trans.__('Copy Path'),
    icon: fileIcon.bindprops({ stylesheet: 'menuItem' }),
    isVisible: hasOneItem,
    execute: () => {
      const path = toServerPath(model.selectedPaths[0]);
      Clipboard.copyToSystem(
        PageConfig.getOption('copyAbsolutePath') === 'true'
          ? PathExt.joinWithLeadingSlash(
              PageConfig.getOption('serverRoot') ?? '',
              path
            )
          : path
      );
    }
  });

  commands.addCommand(CommandIDs.copyShareableLink, {
    label: trans.__('Copy Shareable Link'),
    icon: linkIcon.bindprops({ stylesheet: 'menuItem' }),
    isVisible: hasOneItem,
    execute: () => {
      Clipboard.copyToSystem(
        PageConfig.getUrl({
          workspace: PageConfig.defaultWorkspace,
          treePath: URLExt.encodeParts(toServerPath(model.selectedPaths[0])),
          toShare: true
        })
      );
    }
  });

  commands.addCommand(CommandIDs.refresh, {
    label: trans.__('Refresh File List'),
    caption: trans.__('Refresh the file browser.'),
    icon: refreshIcon.bindprops({ stylesheet: 'menuItem' }),
    execute: () => model.refresh()
  });

  commands.addCommand(CommandIDs.collapseAll, {
    label: trans.__('Collapse All Folders'),
    caption: trans.__('Collapse all folders in the file browser'),
    icon: collapseAllIcon.bindprops({ stylesheet: 'menuItem' }),
    execute: () => model.collapseAll()
  });

  commands.addCommand(CommandIDs.toggleFileFilter, {
    label: trans.__('Toggle File Filter'),
    caption: trans.__('Toggle the file filter'),
    icon: filterIcon.bindprops({ stylesheet: 'menuItem' }),
    isToggled: () => model.tree.isSearchOpen(),
    execute: () => model.toggleSearch()
  });
  // The filter also opens when the user types in the tree.
  model.searchChanged.connect(() => {
    commands.notifyCommandChanged(CommandIDs.toggleFileFilter);
  });

  commands.addCommand(CommandIDs.toggleHiddenFiles, {
    label: trans.__('Show Hidden Files'),
    isToggled: () => model.showHiddenFiles,
    // The server lists no hidden file without this option.
    isVisible: () => PageConfig.getOption('allow_hidden_files') === 'true',
    execute: () => settings.set('showHiddenFiles', !model.showHiddenFiles)
  });

  commands.addCommand(CommandIDs.revealPath, {
    label: trans.__('Reveal in File Browser'),
    describedBy: {
      args: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description:
              'The path of the item to reveal, relative to the server root. A folder ends with a slash. An empty path goes back to the top of the tree.'
          }
        }
      }
    },
    execute: args => {
      // The section of the tree can be in another side panel.
      const host = ['left', 'right']
        .flatMap(area => Array.from(shell.widgets(area)))
        .find(widget => widget.node.contains(browser.section.node));
      shell.activateById((host ?? browser).id);
      return model.reveal((args.path as string) ?? '');
    }
  });

  commands.addCommand(CommandIDs.revealInFileTree, {
    label: trans.__('Show in File Tree'),
    caption: trans.__('Show this file in the file tree'),
    isEnabled: args => !!Private.documentPath(app, browser, args),
    execute: args =>
      commands.execute(CommandIDs.revealPath, {
        path: Private.documentPath(app, browser, args) ?? ''
      })
  });
  shell.currentChanged?.connect(() => {
    commands.notifyCommandChanged(CommandIDs.revealInFileTree);
  });

  app.contextMenu.opened.connect(Private.createOpenWithUpdater(app, browser));
}

/**
 * Add the commands that download files. They are in their own plugin, like
 * the ones of the default file browser, so a deployment can disable them.
 */
export function addDownloadCommands(
  app: JupyterFrontEnd,
  browser: IFileTreeBrowser,
  translator: ITranslator
): void {
  const { commands } = app;
  const { model } = browser;
  const trans = translator.load('jupyterlab');

  commands.addCommand(CommandIDs.download, {
    label: trans.__('Download'),
    icon: downloadIcon.bindprops({ stylesheet: 'menuItem' }),
    isEnabled: () => model.selectedFiles.length > 0,
    execute: () => model.download()
  });

  commands.addCommand(CommandIDs.copyDownloadLink, {
    label: trans.__('Copy Download Link'),
    icon: copyIcon.bindprops({ stylesheet: 'menuItem' }),
    mnemonic: 5,
    isVisible: () => model.selectedFiles.length === 1,
    execute: async () => {
      const { contents } = model.manager.services;
      const url = await contents.getDownloadUrl(model.selectedFiles[0]);
      Clipboard.copyToSystem(url);
    }
  });
}

/**
 * The namespace for the module implementation details.
 */
namespace Private {
  /**
   * The git changes of the selected file that have a diff to open: at most a
   * staged one and an unstaged one, and none without
   * `jupyterlab-rich-git-diff`.
   */
  export function gitChanges(app: JupyterFrontEnd, browser: IFileTreeBrowser) {
    const { gitChanges, selectedFiles } = browser.model;
    return selectedFiles.length === 1 &&
      app.commands.hasCommand(OPEN_DIFF_COMMAND)
      ? gitChanges.filter(change => change.path === selectedFiles[0])
      : [];
  }

  /**
   * The path of the document to reveal: the one of the tab below the context
   * menu with `args.fromTab`, else the one of the current widget.
   */
  export function documentPath(
    app: JupyterFrontEnd,
    browser: IFileTreeBrowser,
    args: ReadonlyPartialJSONObject
  ): string | undefined {
    let widget: Widget | null | undefined = app.shell.currentWidget;
    if (args.fromTab) {
      const id = app.contextMenuHitTest(
        node => node.dataset?.type === 'document-title'
      )?.dataset.id;
      widget = Array.from(app.shell.widgets('main')).find(
        candidate => candidate.id === id
      );
    }
    return widget
      ? browser.model.manager.contextForWidget(widget)?.path
      : undefined;
  }

  /**
   * Create the function that fills the "Open With" submenu when the context
   * menu opens: the widget factories that can open the selected files, like
   * in the default file browser, then the git diffs of the file.
   */
  export function createOpenWithUpdater(
    app: JupyterFrontEnd,
    browser: IFileTreeBrowser
  ): (contextMenu: ContextMenu) => void {
    let items: IDisposableMenuItem[] = [];

    return contextMenu => {
      const submenu = contextMenu.menu.items.find(
        item =>
          item.type === 'submenu' && item.submenu?.id === OPEN_WITH_SUBMENU_ID
      )?.submenu as RankedMenu | undefined;
      if (!submenu) {
        return;
      }
      items.forEach(item => item.dispose());
      submenu.clearItems();

      const [first, ...others] = browser.model.selectedFiles.map(path =>
        app.docRegistry.preferredWidgetFactories(path)
      );
      items = (first ?? [])
        .filter(factory => others.every(list => list.includes(factory)))
        .map(factory =>
          submenu.addItem({
            command: CommandIDs.open,
            args: {
              factory: factory.name,
              label: factory.label || factory.name
            }
          })
        );

      const changes = gitChanges(app, browser);
      if (changes.length > 0) {
        items.push(submenu.addItem({ type: 'separator' }));
      }
      for (const { group } of changes) {
        items.push(
          submenu.addItem({ command: CommandIDs.openGitDiff, args: { group } })
        );
      }
    };
  }
}
