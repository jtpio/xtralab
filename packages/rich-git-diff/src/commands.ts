import { JupyterFrontEnd } from '@jupyterlab/application';
import { IThemeManager, MainAreaWidget } from '@jupyterlab/apputils';
import { IRenderMimeRegistry } from '@jupyterlab/rendermime';
import { Contents } from '@jupyterlab/services';
import type { TranslationBundle } from '@jupyterlab/translation';
import type { LabIcon } from '@jupyterlab/ui-components';
import { ReadonlyPartialJSONObject } from '@lumino/coreutils';
import { ISignal, Signal } from '@lumino/signaling';
import {
  OPEN_DIFF_COMMAND,
  type IAskAgent,
  type IFileChange,
  type IOpenDiffArgs
} from 'jupyterlab-agent-common';

import { fileChangeToDiffModel } from './diffModel';
import type { IDiffPreferences } from './diffPreferences';
import {
  DIFF_WIDGET_CSS_CLASS,
  DiffWidget,
  addDiffToolbarItems
} from './diffWidget';

/**
 * Command IDs exposed by the launcher's git diff path.
 */
export namespace CommandIDs {
  export const openDiff = OPEN_DIFF_COMMAND;
  export const pinDiff = 'jupyterlab-rich-git-diff:pin-diff';
}

export const PREVIEW_DIFF_WIDGET_ID = 'jupyterlab-rich-git-diff:preview';

/**
 * Deterministic widget id for a pinned file/group pair.
 */
export function pinnedDiffWidgetId(change: IFileChange): string {
  return `jupyterlab-rich-git-diff:pinned:${change.group}:${change.path}`;
}

function formatTitle(change: IFileChange, trans: TranslationBundle): string {
  const name = change.path.split('/').pop() ?? change.path;
  const groupLabel =
    change.group === 'staged' ? trans.__('Staged') : trans.__('Working');
  return `${name} (${groupLabel})`;
}

/**
 * Launcher-owned host for a shared diff widget.
 */
export class DiffMainAreaWidget extends MainAreaWidget<DiffWidget> {
  constructor(
    options: MainAreaWidget.IOptions<DiffWidget>,
    change: IFileChange,
    pinned: boolean,
    getIcon: (path: string) => LabIcon,
    trans: TranslationBundle
  ) {
    super(options);
    this._change = change;
    this._pinned = pinned;
    this._getIcon = getIcon;
    this._trans = trans;
  }

  /**
   * The file change currently displayed.
   */
  get change(): IFileChange {
    return this._change;
  }

  /**
   * Whether the widget is pinned rather than the shared preview.
   */
  get pinned(): boolean {
    return this._pinned;
  }

  /**
   * Pin the widget; a no-op when already pinned.
   */
  pin(): void {
    if (this._pinned) {
      return;
    }
    this._pinned = true;
    this._pinnedChanged.emit(true);
  }

  /**
   * A signal emitted when the widget becomes pinned.
   */
  get pinnedChanged(): ISignal<this, boolean> {
    return this._pinnedChanged;
  }

  /**
   * Display a new file change and update the tab title, caption, and icon.
   */
  setChange(repoPath: string, change: IFileChange): void {
    this._change = change;
    this.content.setModel(fileChangeToDiffModel(repoPath, change));
    this.title.label = formatTitle(change, this._trans);
    this.title.caption = change.path;
    this.title.icon = this._getIcon(change.path);
  }

  private _change: IFileChange;
  private _pinned: boolean;
  private _getIcon: (path: string) => LabIcon;
  private _trans: TranslationBundle;
  private _pinnedChanged = new Signal<this, boolean>(this);
}

/**
 * The options used to create a diff main area widget.
 */
interface ICreateDiffWidgetOptions {
  /**
   * The server-relative path of the repository containing the change.
   */
  repoPath: string;
  /**
   * The file change to display.
   */
  change: IFileChange;
  /**
   * Theme manager the diff view follows; may be `null`.
   */
  themeManager: IThemeManager | null;
  /**
   * Contents manager used to write hunk-discard results.
   */
  contentsManager: Contents.IManager;
  /**
   * Rendermime registry used by notebook diffs; may be `null`.
   */
  rendermime: IRenderMimeRegistry | null;
  /**
   * Ask-agent popup for prompting an agent about diff lines; may be `null`.
   */
  askAgent: IAskAgent | null;
  /**
   * The display choices shared by all diff views.
   */
  preferences: IDiffPreferences;
  /**
   * The tab icon of the diff of a file.
   */
  getIcon(path: string): LabIcon;
  /**
   * Translation bundle for user-facing strings.
   */
  trans: TranslationBundle;
  /**
   * Whether the widget opens pinned instead of as the shared preview.
   */
  pinned?: boolean;
  /**
   * Callback invoked when the widget becomes pinned.
   */
  onPinned?: (widget: DiffMainAreaWidget) => void;
}

function createDiffWidget(
  options: ICreateDiffWidgetOptions
): DiffMainAreaWidget {
  const {
    repoPath,
    change,
    themeManager,
    contentsManager,
    rendermime,
    askAgent,
    preferences,
    getIcon,
    trans
  } = options;
  const pinned = options.pinned === true;
  const content = new DiffWidget(fileChangeToDiffModel(repoPath, change), {
    contentsManager,
    rendermime,
    themeManager,
    askAgent,
    preferences,
    trans
  });
  const widget = new DiffMainAreaWidget(
    { content },
    change,
    pinned,
    getIcon,
    trans
  );
  widget.id = pinned ? pinnedDiffWidgetId(change) : PREVIEW_DIFF_WIDGET_ID;
  widget.title.label = formatTitle(change, trans);
  widget.title.caption = change.path;
  widget.title.closable = true;
  widget.title.icon = getIcon(change.path);
  widget.title.className = pinned ? '' : 'jp-mod-preview';
  widget.addClass(DIFF_WIDGET_CSS_CLASS);

  const onPinned = options.onPinned ?? ((): void => undefined);

  addDiffToolbarItems(widget.toolbar, content);

  const syncToolbarVisibility = (): void => {
    if (widget.isDisposed) {
      return;
    }
    if (content.hasNotebookView || content.fileDiffActive) {
      widget.toolbar.show();
    } else {
      widget.toolbar.hide();
    }
  };
  const onPinnedChanged = (
    sender: DiffMainAreaWidget,
    value: boolean
  ): void => {
    if (widget.isDisposed || !value) {
      return;
    }
    onPinned(widget);
    if (widget.isDisposed) {
      return;
    }
    widget.title.className = '';
  };
  const onEmptied = (): void => {
    if (!widget.isDisposed) {
      widget.close();
    }
  };
  content.hasNotebookViewChanged.connect(syncToolbarVisibility);
  content.fileDiffActiveChanged.connect(syncToolbarVisibility);
  content.emptied.connect(onEmptied);
  widget.pinnedChanged.connect(onPinnedChanged);
  syncToolbarVisibility();
  widget.disposed.connect(() => {
    content.hasNotebookViewChanged.disconnect(syncToolbarVisibility);
    content.fileDiffActiveChanged.disconnect(syncToolbarVisibility);
    content.emptied.disconnect(onEmptied);
    widget.pinnedChanged.disconnect(onPinnedChanged);
  });
  return widget;
}

/**
 * The options for {@link registerGitCommands}.
 */
interface IRegisterGitCommandsOptions {
  /**
   * The JupyterLab application, providing the commands registry and shell.
   */
  app: JupyterFrontEnd;
  /**
   * Theme manager the diff views follow; may be `null`.
   */
  themeManager: IThemeManager | null;
  /**
   * Contents manager used to write hunk-discard results.
   */
  contentsManager: Contents.IManager;
  /**
   * Rendermime registry used by notebook diffs; may be `null`.
   */
  rendermime: IRenderMimeRegistry | null;
  /**
   * Ask-agent popup for prompting an agent about diff lines; may be `null`.
   */
  askAgent: IAskAgent | null;
  /**
   * The display choices shared by all diff views.
   */
  preferences: IDiffPreferences;
  /**
   * The tab icon of the diff of a file.
   */
  getIcon(path: string): LabIcon;
  /**
   * Translation bundle for user-facing strings.
   */
  trans: TranslationBundle;
  /**
   * Track newly created diff widgets before they are added to the shell.
   */
  trackDiff(widget: DiffMainAreaWidget): Promise<void>;
  /**
   * Look up an already-open diff widget for a file change.
   */
  findDiff(change: IFileChange, pin?: boolean): DiffMainAreaWidget | undefined;
  /**
   * Callback invoked when a preview diff widget becomes pinned.
   */
  onPinned(widget: DiffMainAreaWidget): void;
}

/**
 * Register the launcher's git diff command.
 */
export function registerGitCommands(
  options: IRegisterGitCommandsOptions
): void {
  const {
    app,
    themeManager,
    contentsManager,
    rendermime,
    askAgent,
    preferences,
    getIcon,
    trans,
    trackDiff,
    findDiff,
    onPinned
  } = options;
  const { commands } = app;

  const notifyPinChanged = (): void => {
    commands.notifyCommandChanged(CommandIDs.pinDiff);
  };

  commands.addCommand(CommandIDs.openDiff, {
    label: trans.__('Open Git Diff'),
    caption: trans.__('Open a side-by-side diff for a changed file'),
    execute: async (args: ReadonlyPartialJSONObject) => {
      const typed = args as unknown as IOpenDiffArgs;
      if (typed?.change === undefined) {
        return;
      }
      const pin = typed.pin === true;
      // Reveal an existing pinned tab for this change instead of opening a
      // duplicate, as jupyterlab-git does.
      const pinned = findDiff(typed.change, true);
      if (pinned !== undefined && !pinned.isDisposed) {
        app.shell.activateById(pinned.id);
        void pinned.content.refresh();
        return;
      }
      if (!pin) {
        const preview = findDiff(typed.change);
        if (preview !== undefined && !preview.isDisposed) {
          const { path, group } = preview.change;
          if (path === typed.change.path && group === typed.change.group) {
            // A new model would end the edit session; its last save then
            // races the load of the same file.
            void preview.content.refresh();
          } else {
            preview.setChange(typed.repoPath, typed.change);
          }
          app.shell.activateById(preview.id);
          return;
        }
      }
      const widget = createDiffWidget({
        repoPath: typed.repoPath,
        change: typed.change,
        themeManager,
        contentsManager,
        rendermime,
        askAgent,
        preferences,
        getIcon,
        trans,
        pinned: pin,
        onPinned: current => {
          onPinned(current);
          notifyPinChanged();
        }
      });
      await trackDiff(widget);
      app.shell.add(widget, 'main', { mode: 'tab-after' });
      app.shell.activateById(widget.id);
    }
  });

  // The keyboard path to pin: a click on the tab label needs a pointer.
  const currentPreview = (): DiffMainAreaWidget | null => {
    const widget = app.shell.currentWidget;
    return widget instanceof DiffMainAreaWidget && !widget.pinned
      ? widget
      : null;
  };
  commands.addCommand(CommandIDs.pinDiff, {
    label: trans.__('Pin Diff Tab'),
    caption: trans.__('Keep the preview diff open in its own tab'),
    isEnabled: () => currentPreview() !== null,
    execute: () => {
      currentPreview()?.pin();
    }
  });
  app.shell.currentChanged?.connect(notifyPinChanged);
}
