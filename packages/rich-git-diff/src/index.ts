import {
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';
import {
  ICommandPalette,
  IThemeManager,
  WidgetTracker
} from '@jupyterlab/apputils';
import { IRenderMimeRegistry } from '@jupyterlab/rendermime';
import { ISettingRegistry } from '@jupyterlab/settingregistry';
import { IStateDB } from '@jupyterlab/statedb';
import { ITranslator, nullTranslator } from '@jupyterlab/translation';
import { fileIcon, LabIcon } from '@jupyterlab/ui-components';
import {
  IAskAgent,
  IFileIcons,
  type IFileChange
} from 'jupyterlab-agent-common';

import {
  CommandIDs,
  DiffMainAreaWidget,
  PREVIEW_DIFF_WIDGET_ID,
  pinnedDiffWidgetId,
  registerGitCommands
} from './commands';
import { DiffPreferences, IDiffPreferences } from './diffPreferences';
import diffProviderPlugin from './diffProvider';
import fileIconsPlugin from './fileIcons';

const GIT_DIFF_PREFERENCES_PLUGIN_ID =
  'jupyterlab-rich-git-diff:git-diff-preferences';
const GIT_DIFF_TRACKER_NAMESPACE = 'jupyterlab-rich-git-diff';

/**
 * The display choices shared by the launcher diff and the Git panel diff.
 */
const diffPreferencesPlugin: JupyterFrontEndPlugin<IDiffPreferences> = {
  id: GIT_DIFF_PREFERENCES_PLUGIN_ID,
  description:
    'Keeps the git diff display choices in the settings and the state database.',
  autoStart: true,
  provides: IDiffPreferences,
  optional: [ISettingRegistry, IStateDB],
  activate: (
    app: JupyterFrontEnd,
    settingRegistry: ISettingRegistry | null,
    state: IStateDB | null
  ): IDiffPreferences => {
    const preferences = new DiffPreferences();
    if (settingRegistry !== null) {
      settingRegistry
        .load(GIT_DIFF_PREFERENCES_PLUGIN_ID)
        .then(settings => preferences.connectSettings(settings))
        .catch(reason => {
          console.error(
            `jupyterlab-rich-git-diff: failed to load settings for ${GIT_DIFF_PREFERENCES_PLUGIN_ID}`,
            reason
          );
        });
    }
    if (state !== null) {
      preferences.connectState(state).catch(reason => {
        console.error(
          'jupyterlab-rich-git-diff: failed to restore the diff split',
          reason
        );
      });
    }
    return preferences;
  }
};

/**
 * The git diff command plugin. The upstream git panel stays enabled; this only
 * adds `jupyterlab-rich-git-diff:open-diff` and preview/pinned-tab tracking.
 */
const diffCommandPlugin: JupyterFrontEndPlugin<void> = {
  id: 'jupyterlab-rich-git-diff:git-diff-command',
  description:
    'Adds a command that opens a side-by-side git diff, powered by @pierre/diffs.',
  autoStart: true,
  optional: [
    IThemeManager,
    IRenderMimeRegistry,
    ITranslator,
    IAskAgent,
    IDiffPreferences,
    ICommandPalette,
    IFileIcons
  ],
  activate: (
    app: JupyterFrontEnd,
    themeManager: IThemeManager | null,
    rendermime: IRenderMimeRegistry | null,
    translator: ITranslator | null,
    askAgent: IAskAgent | null,
    preferences: IDiffPreferences | null,
    palette: ICommandPalette | null,
    fileIcons: IFileIcons | null
  ): void => {
    const trans = (translator ?? nullTranslator).load('jupyterlab');
    const tracker = new WidgetTracker<DiffMainAreaWidget>({
      namespace: GIT_DIFF_TRACKER_NAMESPACE
    });

    const findDiff = (
      change: IFileChange,
      pin = false
    ): DiffMainAreaWidget | undefined => {
      const id = pin ? pinnedDiffWidgetId(change) : PREVIEW_DIFF_WIDGET_ID;
      const existing = tracker.find(
        widget => !widget.isDisposed && widget.id === id
      );
      return existing ?? undefined;
    };

    const getIcon = (path: string): LabIcon =>
      fileIcons?.getIcon(path) ??
      app.docRegistry.getFileTypesForPath(path).find(type => type.icon)?.icon ??
      fileIcon;

    // A click on the preview tab's label pins it, as in jupyterlab-git.
    // Delegated in capture phase so it survives Lumino tab re-renders.
    document.addEventListener(
      'click',
      event => {
        const target = event.target instanceof Element ? event.target : null;
        const label = target?.closest('.lm-TabBar-tabLabel') ?? null;
        if (label === null || label.closest('.jp-mod-preview') === null) {
          return;
        }
        tracker
          .find(
            widget => !widget.isDisposed && widget.id === PREVIEW_DIFF_WIDGET_ID
          )
          ?.pin();
      },
      true
    );

    registerGitCommands({
      app,
      themeManager,
      contentsManager: app.serviceManager.contents,
      rendermime,
      askAgent,
      preferences: preferences ?? new DiffPreferences(),
      getIcon,
      trans,
      trackDiff: widget => tracker.add(widget),
      onPinned: current => {
        const existing = findDiff(current.change, true);
        if (
          existing !== undefined &&
          existing !== current &&
          !existing.isDisposed
        ) {
          app.shell.activateById(existing.id);
          current.close();
          return;
        }
        current.id = pinnedDiffWidgetId(current.change);
        current.title.className = '';
        app.shell.activateById(current.id);
      },
      findDiff
    });
    palette?.addItem({
      command: CommandIDs.pinDiff,
      category: trans.__('Git Operations')
    });
  }
};

const plugins: JupyterFrontEndPlugin<unknown>[] = [
  diffPreferencesPlugin,
  diffCommandPlugin,
  diffProviderPlugin,
  fileIconsPlugin
];

export default plugins;
