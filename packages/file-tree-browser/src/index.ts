import {
  ILayoutRestorer,
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';
import {
  createToolbarFactory,
  ICommandPalette,
  IMovableSectionRegistry,
  IToolbarWidgetRegistry,
  setToolbar
} from '@jupyterlab/apputils';
import { IDocumentManager } from '@jupyterlab/docmanager';
import { ISettingRegistry } from '@jupyterlab/settingregistry';
import { IStateDB } from '@jupyterlab/statedb';
import { ITranslator } from '@jupyterlab/translation';

import { FileTreeBrowser } from './browser';
import { addCommands, addDownloadCommands, CommandIDs } from './commands';
import fileTypeIconsPlugin from './fileTypeIcons';
import { fileTreeBrowserIcon } from './icons';
import { FileTreeModel } from './model';
import { IFileTreeBrowser } from './tokens';

const BROWSER_PLUGIN_ID = 'jupyterlab-file-tree-browser:file-browser';

/**
 * The id of the widget. The layout settings, the layout restorer, the movable
 * sections and the saved state refer to it, so it must stay stable across
 * releases.
 */
const BROWSER_ID = 'jupyterlab-file-tree-browser';

/**
 * The name of the toolbar factory of the file browser.
 */
const TOOLBAR_FACTORY = 'FileTreeBrowser';

/**
 * The file browser: a tree of the files of the workspace, with its commands.
 */
const browser: JupyterFrontEndPlugin<IFileTreeBrowser> = {
  id: BROWSER_PLUGIN_ID,
  description: 'Provides the file tree browser, built on @pierre/trees.',
  autoStart: true,
  provides: IFileTreeBrowser,
  requires: [
    IDocumentManager,
    ISettingRegistry,
    IToolbarWidgetRegistry,
    ITranslator
  ],
  optional: [
    ILayoutRestorer,
    IStateDB,
    ICommandPalette,
    IMovableSectionRegistry
  ],
  activate: async (
    app: JupyterFrontEnd,
    docManager: IDocumentManager,
    settingRegistry: ISettingRegistry,
    toolbarRegistry: IToolbarWidgetRegistry,
    translator: ITranslator,
    restorer: ILayoutRestorer | null,
    state: IStateDB | null,
    palette: ICommandPalette | null,
    movableSections: IMovableSectionRegistry | null
  ): Promise<IFileTreeBrowser> => {
    const trans = translator.load('jupyterlab');

    // The factory registers the transform that the settings wait for.
    const toolbarFactory = createToolbarFactory(
      toolbarRegistry,
      settingRegistry,
      TOOLBAR_FACTORY,
      BROWSER_PLUGIN_ID,
      translator
    );
    const settings = await settingRegistry.load(BROWSER_PLUGIN_ID);

    const model = new FileTreeModel({
      manager: docManager,
      state: state ?? undefined,
      stateKey: `${BROWSER_ID}:state`,
      showHiddenFiles: settings.composite.showHiddenFiles as boolean,
      translator
    });
    settings.changed.connect(() => {
      model.showHiddenFiles = settings.composite.showHiddenFiles as boolean;
    });

    const browser = new FileTreeBrowser({
      id: BROWSER_ID,
      model,
      translator
    });
    browser.title.icon = fileTreeBrowserIcon;
    browser.title.caption = trans.__('File Tree Browser');

    // Before the toolbar, whose buttons read the icons of the commands.
    addCommands(app, browser, translator, settings);
    setToolbar(browser, toolbarFactory);

    const category = trans.__('File Operations');
    for (const command of [
      CommandIDs.createNewFile,
      CommandIDs.createNewDirectory,
      CommandIDs.upload,
      CommandIDs.refresh,
      CommandIDs.collapseAll,
      CommandIDs.toggleFileFilter,
      CommandIDs.toggleHiddenFiles,
      CommandIDs.revealInFileTree
    ]) {
      palette?.addItem({ command, category });
    }

    // The `layout` setting of the shell gives the area and the final rank.
    const add = () => app.shell.add(browser, 'left', { rank: 2 });
    add();
    restorer?.add(browser, browser.id);

    if (movableSections) {
      const label = trans.__('Files');
      movableSections.registerSource(browser.id, label, browser);
      movableSections.registerTarget(browser.id, label, browser);

      // Hide the panel while it is empty. A move by the user shows the panel
      // again; the moves restored at startup do not.
      let isRestored = false;
      void app.restored.then(() => {
        isRestored = true;
      });
      browser.contentChanged.connect(() => {
        if (browser.isEmpty) {
          browser.parent = null;
        } else if (!browser.parent) {
          add();
          if (isRestored) {
            app.shell.activateById(browser.id);
          }
        }
      });
      browser.announceSections();
    }

    return browser;
  }
};

/**
 * The commands that download files from the file browser.
 */
const download: JupyterFrontEndPlugin<void> = {
  id: 'jupyterlab-file-tree-browser:file-browser-download',
  description: 'Adds the download commands of the file tree browser.',
  autoStart: true,
  requires: [IFileTreeBrowser, ITranslator],
  activate: addDownloadCommands
};

const plugins: JupyterFrontEndPlugin<unknown>[] = [
  browser,
  download,
  fileTypeIconsPlugin
];

export default plugins;
