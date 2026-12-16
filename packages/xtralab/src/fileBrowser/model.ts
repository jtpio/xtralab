import { Dialog, showDialog, showErrorMessage } from '@jupyterlab/apputils';
import { PageConfig, PathExt } from '@jupyterlab/coreutils';
import { IDocumentManager, renameFile } from '@jupyterlab/docmanager';
import { FileBrowserModel } from '@jupyterlab/filebrowser';
import { Contents, Session } from '@jupyterlab/services';
import { IStateDB } from '@jupyterlab/statedb';
import {
  ITranslator,
  nullTranslator,
  TranslationBundle
} from '@jupyterlab/translation';
import { PromiseDelegate, ReadonlyPartialJSONObject } from '@lumino/coreutils';
import { IDisposable } from '@lumino/disposable';
import { Debouncer, Poll } from '@lumino/polling';
import { ISignal, Signal } from '@lumino/signaling';

import { FileTree } from '@pierre/trees';
import type {
  FileTreeChildPage,
  FileTreeDropContext,
  FileTreeLabelsOption,
  FileTreeLoadConnection,
  FileTreeRowAttributes
} from '@pierre/trees';

import type { Ignore } from 'ignore';

import type { IFileChange } from '../git/tokens';
import { hasGit } from '../server';
import { GIT_REPO_PATH, loadGitChanges, toGitStatusEntries } from './gitStatus';
import { GITIGNORE_PATH, loadGitignoreMatcher } from './gitignore';
import { FILE_BROWSER_ICONS } from './icons';
import {
  ancestorsOf,
  basename,
  isDirectory,
  parentOf,
  toCanonicalPath,
  toServerPath
} from './paths';

/**
 * The listing refresh interval, the one of the default file browser.
 */
const REFRESH_INTERVAL = 10000;

/**
 * The git status refresh interval, the one of the git panel.
 */
const GIT_REFRESH_INTERVAL = 5000;

const MAX_REFRESH_INTERVAL = 300 * 1000;

/**
 * The delay before the expanded folders are saved, in ms.
 */
const SAVE_DELAY = 500;

/**
 * The rejection of `renameFile` when the user declines to overwrite.
 */
const NOT_RENAMED = 'File not renamed';

/**
 * Styles for the shadow root of the tree, which outside CSS cannot reach.
 */
const TREE_CSS = `
[data-type='item'][data-item-selected='true'] [data-item-section='spacing-item'] {
  border-left-color: transparent;
}
[data-file-tree-search-container][data-open='false'] {
  display: none;
}
[data-type='item'][data-item-drag-target='true'] {
  background-color: var(--trees-bg-muted);
  box-shadow: inset 0 0 0 2px var(--trees-accent);
}
[data-item-selected='true'] {
  --trees-item-git-status-color: var(--trees-selected-fg);
}
[data-item-selected='true'] > [data-item-section='icon'] > svg {
  color: var(--trees-selected-fg);
}
[data-ignored]:not([data-item-git-status]) > [data-item-section='content'],
[data-ignored]:not([data-item-git-status]) > [data-item-section='icon'] {
  color: var(--trees-git-ignored-color);
}
[data-ignored] > [data-item-section='icon'],
[data-cut] {
  opacity: 0.5;
}
[data-running] > [data-item-section='icon'] {
  position: relative;
}
[data-running] > [data-item-section='icon']::after {
  content: '';
  position: absolute;
  right: -2px;
  bottom: 0;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: var(--jp-success-color1);
}
`;

/**
 * The model of the file tree: a `@pierre/trees` tree kept in sync with the
 * contents of the server.
 */
export class FileTreeModel implements IDisposable {
  constructor(options: FileTreeModel.IOptions) {
    this.manager = options.manager;
    this._state = options.state ?? null;
    this._stateKey = options.stateKey ?? '';
    this._showHiddenFiles = options.showHiddenFiles ?? true;
    this._translator = options.translator ?? nullTranslator;
    this._trans = this._translator.load('jupyterlab');

    this.tree = new FileTree({
      paths: [],
      search: true,
      searchBlurBehavior: 'keep',
      icons: FILE_BROWSER_ICONS,
      itemHeight: 24,
      unsafeCSS: TREE_CSS,
      labels: Private.createLabels(this._trans),
      dragAndDrop: {
        canDrop: context => Private.dropMoves(context).length > 0,
        onDropComplete: context => {
          void this._persistMoves(Private.dropMoves(context), true);
        },
        // The tree refuses a drop on a name collision and applies nothing.
        onDropError: (error, context) => {
          void this._persistMoves(Private.dropMoves(context), false);
        }
      },
      renaming: {
        onRename: ({ sourcePath, destinationPath, isFolder }) => {
          const suffix = isFolder ? '/' : '';
          void this._persistMoves(
            [{ from: sourcePath + suffix, to: destinationPath + suffix }],
            true
          );
        },
        onError: error => {
          void showErrorMessage(this._trans.__('Rename Error'), error);
        }
      },
      getRowAttributes: ({ path }) => this._rowAttributes(path),
      onExpandedChange: (path, expanded) => {
        // The loader fetches a folder on its first expansion only.
        if (expanded && this._isLoaded(path)) {
          void this._refreshDirectory(path);
        }
        void this._saver.invoke();
      },
      onSearchChange: () => {
        this._searchChanged.emit();
      },
      onSelectionChange: () => {
        this._selectionChanged.emit();
      }
    });
    this._loader = this.tree.loadOnExpand(directory => this._load(directory));

    this._poll = new Poll({
      auto: false,
      name: 'xtralab:file-browser:listing',
      factory: () => this._refresh(),
      frequency: {
        interval: REFRESH_INTERVAL,
        backoff: true,
        max: MAX_REFRESH_INTERVAL
      },
      standby: 'when-hidden'
    });
    this._gitPoll = hasGit()
      ? new Poll({
          name: 'xtralab:file-browser:git-status',
          factory: () => this._refreshGitStatus(),
          frequency: {
            interval: GIT_REFRESH_INTERVAL,
            backoff: true,
            max: MAX_REFRESH_INTERVAL
          },
          standby: 'when-hidden'
        })
      : null;
    this._saver = new Debouncer(() => this._save(), SAVE_DELAY);

    // Used only for its chunked uploads and its downloads.
    this._transfers = new FileBrowserModel({
      manager: this.manager,
      auto: false,
      translator: this._translator
    });

    const { contents, sessions } = this.manager.services;
    contents.fileChanged.connect(this._onFileChanged, this);
    sessions.runningChanged.connect(this._onRunningChanged, this);
    this._onRunningChanged(sessions, sessions.running());

    void this._restore();
  }

  /**
   * The document manager used for the file operations.
   */
  readonly manager: IDocumentManager;

  /**
   * The underlying `@pierre/trees` tree.
   */
  readonly tree: FileTree;

  /**
   * A promise that resolves when the tree shows the saved state.
   */
  get restored(): Promise<void> {
    return this._restored.promise;
  }

  /**
   * The canonical paths of the selected items.
   */
  get selectedPaths(): readonly string[] {
    return this.tree.getSelectedPaths();
  }

  /**
   * The contents paths of the selected files.
   */
  get selectedFiles(): string[] {
    return this.selectedPaths.filter(path => !isDirectory(path));
  }

  /**
   * A signal emitted when the selection changes.
   */
  get selectionChanged(): ISignal<this, void> {
    return this._selectionChanged;
  }

  /**
   * A signal emitted when the filter opens, closes or changes.
   */
  get searchChanged(): ISignal<this, void> {
    return this._searchChanged;
  }

  /**
   * The contents path of the folder that receives new items: the selected
   * folder, or the folder of the selected file.
   */
  get cwd(): string {
    return toServerPath(this._directory);
  }

  /**
   * The git changes of the last status refresh, with repository paths.
   */
  get gitChanges(): readonly IFileChange[] {
    return this._gitChanges;
  }

  /**
   * Whether the clipboard holds items to paste.
   */
  get hasClipboard(): boolean {
    return this._clipboard.length > 0;
  }

  /**
   * Whether a selected file has a running kernel.
   */
  get hasRunningKernel(): boolean {
    return this.selectedPaths.some(path => this._sessions.has(path));
  }

  /**
   * Whether the tree shows the files whose name starts with a dot.
   */
  get showHiddenFiles(): boolean {
    return this._showHiddenFiles;
  }
  set showHiddenFiles(value: boolean) {
    if (this._showHiddenFiles !== value) {
      this._showHiddenFiles = value;
      void this.refresh();
    }
  }

  /**
   * Whether the model is disposed.
   */
  get isDisposed(): boolean {
    return this._isDisposed;
  }

  /**
   * Dispose of the resources held by the model.
   */
  dispose(): void {
    if (this._isDisposed) {
      return;
    }
    this._isDisposed = true;
    this._poll.dispose();
    this._gitPoll?.dispose();
    this._saver.dispose();
    this._loader.dispose();
    this._transfers.dispose();
    this.tree.cleanUp();
    Signal.clearData(this);
  }

  /**
   * Select the given items only.
   */
  select(paths: readonly string[]): void {
    for (const path of this.selectedPaths) {
      if (!paths.includes(path)) {
        this.tree.getItem(path)?.deselect();
      }
    }
    for (const path of paths) {
      this.tree.getItem(path)?.select();
    }
  }

  /**
   * Show an item: load and expand its parent folders, select it and scroll
   * to it. A folder is also expanded. An empty path goes back to the top.
   */
  async reveal(path: string): Promise<void> {
    await this.restored;
    // A filter can hide the row.
    this.tree.closeSearch();
    if (!path) {
      const first = this.tree.getVisibleRows(0, 0)[0];
      this.select([]);
      if (first) {
        this.tree.scrollToPath(first.path, { focus: false, offset: 'top' });
      }
      return;
    }
    if (!(await this._ensure(path))) {
      return;
    }
    this._expand(path);
    this.select([path]);
    this.tree.scrollToPath(path, { focus: true, offset: 'center' });
  }

  /**
   * Refresh the loaded folders, the git status and the ignored files.
   */
  async refresh(): Promise<void> {
    void this._loadGitignore();
    void this._gitPoll?.refresh();
    await this._poll.refresh();
    await this._poll.tick;
  }

  /**
   * Collapse all the folders.
   */
  collapseAll(): void {
    this.tree.setExpandedPaths([]);
    void this._saver.invoke();
  }

  /**
   * Show or hide the filter box.
   */
  toggleSearch(): void {
    if (this.tree.isSearchOpen()) {
      this.tree.closeSearch();
    } else {
      this.tree.openSearch();
    }
  }

  /**
   * Create an untitled item in the current folder and rename it in place.
   */
  async createNew(options: Contents.ICreateOptions): Promise<void> {
    try {
      const model = await this.manager.newUntitled({
        path: this.cwd,
        ...options
      });
      const path = toCanonicalPath(model);
      if (await this._ensure(path)) {
        this._expand(parentOf(path));
        this.tree.startRenaming(path);
      }
    } catch (error) {
      void showErrorMessage(this._trans.__('Error'), error as Error);
    }
  }

  /**
   * Rename the first selected item in place.
   */
  rename(): void {
    this.tree.startRenaming(this.selectedPaths[0]);
  }

  /**
   * Delete the selected items, after a confirmation.
   */
  async delete(): Promise<void> {
    const paths = Private.topLevel(this.selectedPaths).map(toServerPath);
    if (paths.length === 0) {
      return;
    }
    const trans = this._trans;
    const toTrash = PageConfig.getOption('delete_to_trash') === 'true';
    const action = toTrash ? trans.__('Move to Trash') : trans.__('Delete');
    let body: string;
    if (paths.length === 1) {
      const name = PathExt.basename(paths[0]);
      body = toTrash
        ? trans.__('Are you sure you want to move to trash: %1?', name)
        : trans.__('Are you sure you want to permanently delete: %1?', name);
    } else {
      body = toTrash
        ? trans._n(
            'Are you sure you want to move to trash the %1 selected item?',
            'Are you sure you want to move to trash the %1 selected items?',
            paths.length
          )
        : trans._n(
            'Are you sure you want to permanently delete the %1 selected item?',
            'Are you sure you want to permanently delete the %1 selected items?',
            paths.length
          );
    }
    const result = await showDialog({
      title: action,
      body,
      buttons: [
        Dialog.cancelButton({ label: trans.__('Cancel') }),
        Dialog.warnButton({ label: action })
      ],
      // Focus Cancel: Delete and Enter are next to each other on keyboards.
      defaultButton: 0
    });
    if (!result.button.accept) {
      return;
    }
    await this._forEach(
      paths,
      trans._p('showErrorMessage', 'Delete Failed'),
      path => this.manager.deleteFile(path)
    );
  }

  /**
   * Duplicate the selected files.
   */
  async duplicate(): Promise<void> {
    await this._forEach(
      this.selectedFiles,
      this._trans._p('showErrorMessage', 'Duplicate file'),
      path => this.manager.duplicate(path)
    );
  }

  /**
   * Download the selected files.
   */
  async download(): Promise<void> {
    await this._forEach(
      this.selectedFiles,
      this._trans.__('Download Error'),
      path => this._transfers.download(path)
    );
  }

  /**
   * Upload files to a folder, the current one by default.
   */
  async upload(files: ArrayLike<File>, directory = this.cwd): Promise<void> {
    this._expand(directory && `${directory}/`);
    await this._forEach(
      Array.from(files),
      this._trans._p('showErrorMessage', 'Upload Error'),
      file => this._transfers.upload(file, directory)
    );
  }

  /**
   * Mark the selected items to copy on paste.
   */
  copy(): void {
    this._setClipboard(this.selectedPaths, false);
  }

  /**
   * Mark the selected items to move on paste.
   */
  cut(): void {
    this._setClipboard(this.selectedPaths, true);
  }

  /**
   * Paste the marked items into the current folder.
   */
  async paste(): Promise<void> {
    const cwd = this.cwd;
    const isCut = this._isCut;
    this._expand(this._directory);
    const paths = this._clipboard.map(toServerPath);
    if (isCut) {
      this._setClipboard([], false);
    }
    await this._forEach(
      paths,
      this._trans._p('showErrorMessage', 'Paste Error'),
      path =>
        isCut
          ? renameFile(
              this.manager,
              path,
              PathExt.join(cwd, PathExt.basename(path))
            )
          : this.manager.copy(path, cwd)
    );
  }

  /**
   * Move items into a folder; an empty path is the root folder.
   */
  async move(paths: readonly string[], directory: string): Promise<void> {
    const applied: Private.IMove[] = [];
    const refused: Private.IMove[] = [];
    for (const move of Private.moves(Private.topLevel(paths), directory)) {
      try {
        this.tree.move(move.from, move.to);
        applied.push(move);
      } catch {
        refused.push(move);
      }
    }
    await this._persistMoves(applied, true);
    await this._persistMoves(refused, false);
  }

  /**
   * Shut down the kernels of the selected files.
   */
  async shutdownKernels(): Promise<void> {
    const { sessions } = this.manager.services;
    const ids = this.selectedPaths
      .map(path => this._sessions.get(path))
      .filter(id => id !== undefined);
    await this._forEach(
      ids,
      this._trans._p('showErrorMessage', 'Shut down kernel'),
      id => sessions.shutdown(id)
    );
  }

  /**
   * Run an operation on each item and report the failures in a dialog.
   */
  private async _forEach<T>(
    items: readonly T[],
    title: string,
    fn: (item: T) => Promise<unknown>
  ): Promise<void> {
    await Promise.all(
      items.map(item =>
        fn(item).catch(error => {
          if (error !== NOT_RENAMED) {
            void showErrorMessage(title, error);
          }
        })
      )
    );
  }

  /**
   * Load the root folder, then restore the saved expanded folders.
   */
  private async _restore(): Promise<void> {
    void this._loadGitignore();
    try {
      const saved = await this._state?.fetch(this._stateKey);
      await this._refreshDirectory('');
      const expanded = (saved as ReadonlyPartialJSONObject | undefined)
        ?.expanded;
      if (Array.isArray(expanded)) {
        // The loader fetches the nested folders as their parents arrive.
        this.tree.setExpandedPaths(expanded as string[]);
      }
    } catch (error) {
      console.error('Failed to restore the file browser.', error);
    }
    if (this._isDisposed) {
      return;
    }
    this._restored.resolve();
    void this._poll.start();
  }

  /**
   * Save the expanded folders.
   */
  private async _save(): Promise<void> {
    if (this._state && this._stateKey) {
      const expanded = [...this.tree.getExpandedPaths()];
      await this._state.save(this._stateKey, { expanded });
    }
  }

  /**
   * The canonical path of the current folder.
   */
  private get _directory(): string {
    const path = this.selectedPaths[0] ?? '';
    return isDirectory(path) ? path : parentOf(path);
  }

  /**
   * Expand the folders that contain an item, and the item if it is a folder.
   */
  private _expand(path: string): void {
    this.tree.setExpandedPaths([
      ...this.tree.getExpandedPaths(),
      ...ancestorsOf(path),
      ...(isDirectory(path) ? [path] : [])
    ]);
    void this._saver.invoke();
  }

  /**
   * List the children of a folder.
   */
  private async _list(directory: string): Promise<FileTreeChildPage> {
    const model = await this.manager.services.contents.get(
      toServerPath(directory),
      { type: 'directory', content: true }
    );
    const paths: string[] = [];
    const unloadedDirectories: string[] = [];
    for (const child of model.content as Contents.IModel[]) {
      if (!this._showHiddenFiles && child.name.startsWith('.')) {
        continue;
      }
      const path = toCanonicalPath(child);
      paths.push(path);
      if (child.type === 'directory') {
        unloadedDirectories.push(path);
      }
    }
    return { paths, unloadedDirectories };
  }

  /**
   * List the children of a folder that the tree does not have yet. The tree
   * refuses a page with a path that a drop already moved into the folder.
   */
  private async _load(directory: string): Promise<FileTreeChildPage> {
    const { paths, unloadedDirectories } = await this._list(directory);
    const isNew = (path: string) => this.tree.getItem(path) === null;
    return {
      paths: paths.filter(isNew),
      unloadedDirectories: unloadedDirectories?.filter(isNew)
    };
  }

  /**
   * Whether the children of a folder are in the tree.
   */
  private _isLoaded(directory: string): boolean {
    return (
      this.tree.getItem(directory)?.isDirectory() === true &&
      this.tree.getDirectoryLoadState(directory) === 'loaded'
    );
  }

  /**
   * Replace the children of a folder with a new listing, unless a local
   * change started in the meantime: the listing could then revert it.
   */
  private async _refreshDirectory(directory: string): Promise<void> {
    const generation = this._generation;
    const listing = await this._list(directory);
    if (this._isDisposed || generation !== this._generation) {
      return;
    }
    if (!directory || this.tree.getItem(directory)?.isDirectory()) {
      this.tree.replaceChildren(directory || null, listing);
    }
  }

  /**
   * Refresh the root folder and the expanded folders, parents first. A
   * collapsed folder is refreshed when it expands.
   */
  private async _refresh(): Promise<void> {
    await this._refreshDirectory('');
    for (const directory of [...this.tree.getExpandedPaths()].sort()) {
      if (this._isDisposed) {
        return;
      }
      if (this._isLoaded(directory)) {
        await this._refreshDirectory(directory).catch(() => undefined);
      }
    }
  }

  /**
   * Make sure an item is in the tree: load its parent folders. Resolves to
   * `false` when the item does not exist or is filtered out.
   */
  private async _ensure(path: string): Promise<boolean> {
    for (const directory of ancestorsOf(path)) {
      if (this.tree.getItem(directory) === null) {
        return false;
      }
      if (!this._isLoaded(directory)) {
        await this._refreshDirectory(directory);
      }
    }
    if (this.tree.getItem(path) === null) {
      await this._refreshDirectory(parentOf(path));
    }
    return this.tree.getItem(path) !== null;
  }

  /**
   * Rename on the server. `applied` tells whether the tree already shows the
   * moves: a failed one is then reverted.
   */
  private async _persistMoves(
    moves: readonly Private.IMove[],
    applied: boolean
  ): Promise<void> {
    this._generation++;
    for (const { from, to } of moves) {
      try {
        await renameFile(this.manager, toServerPath(from), toServerPath(to));
      } catch (error) {
        if (applied && !this._isDisposed) {
          this.tree.move(to, from);
        }
        if (error !== NOT_RENAMED) {
          void showErrorMessage(
            this._trans._p('showErrorMessage', 'Rename Error'),
            error as Error
          );
        }
      }
    }
    this._generation++;
    void this._poll.refresh();
    void this._saver.invoke();
  }

  private _setClipboard(paths: readonly string[], isCut: boolean): void {
    this._clipboard = Private.topLevel(paths);
    this._isCut = isCut;
    this._updateRows();
  }

  /**
   * The attributes that the styles of the tree use to mark a row.
   */
  private _rowAttributes(path: string): FileTreeRowAttributes {
    return {
      'data-ignored': this._gitignore?.ignores(path) ? '' : undefined,
      'data-cut':
        this._isCut && this._clipboard.includes(path) ? '' : undefined,
      'data-running': this._sessions.has(path) ? '' : undefined
    };
  }

  /**
   * Render the rows again, after a change to the data of the attributes.
   */
  private _updateRows(): void {
    if (this.tree.getFileTreeContainer()) {
      this.tree.render({});
    }
  }

  private async _loadGitignore(): Promise<void> {
    const gitignore = await loadGitignoreMatcher(
      this.manager.services.contents
    );
    if (!this._isDisposed) {
      this._gitignore = gitignore;
      this._updateRows();
    }
  }

  private async _refreshGitStatus(): Promise<void> {
    const changes = await loadGitChanges(GIT_REPO_PATH);
    if (!this._isDisposed) {
      this._gitChanges = changes;
      this.tree.setGitStatus(toGitStatusEntries(changes));
    }
  }

  /**
   * Handle a change made through the contents manager.
   */
  private _onFileChanged(
    sender: Contents.IManager,
    change: Contents.IChangedArgs
  ): void {
    const path = change.newValue?.path;
    // A save of a file in the tree changes no listing.
    if (change.type !== 'save' || !path || this.tree.getItem(path) === null) {
      void this._poll.refresh();
    }
    if (path === GITIGNORE_PATH || change.oldValue?.path === GITIGNORE_PATH) {
      void this._loadGitignore();
    }
    void this._gitPoll?.refresh();
  }

  private _onRunningChanged(
    sender: Session.IManager,
    sessions: Iterable<Session.IModel>
  ): void {
    this._sessions = new Map(
      Array.from(sessions, session => [session.path, session.id])
    );
    this._updateRows();
  }

  private _state: IStateDB | null;
  private _stateKey: string;
  private _translator: ITranslator;
  private _trans: TranslationBundle;
  private _loader: FileTreeLoadConnection;
  private _poll: Poll;
  private _gitPoll: Poll | null;
  private _saver: Debouncer;
  private _transfers: FileBrowserModel;
  private _showHiddenFiles: boolean;
  private _generation = 0;
  private _gitignore: Ignore | null = null;
  private _gitChanges: readonly IFileChange[] = [];
  private _clipboard: string[] = [];
  private _isCut = false;
  private _sessions = new Map<string, string>();
  private _isDisposed = false;
  private _restored = new PromiseDelegate<void>();
  private _selectionChanged = new Signal<this, void>(this);
  private _searchChanged = new Signal<this, void>(this);
}

/**
 * The namespace for the `FileTreeModel` class statics.
 */
export namespace FileTreeModel {
  /**
   * The options used to create a file tree model.
   */
  export interface IOptions {
    /**
     * The document manager.
     */
    manager: IDocumentManager;

    /**
     * The state database where the expanded folders are saved.
     */
    state?: IStateDB;

    /**
     * The key of the saved state.
     */
    stateKey?: string;

    /**
     * Whether to show the files whose name starts with a dot. Defaults to
     * `true`.
     */
    showHiddenFiles?: boolean;

    /**
     * The application language translator.
     */
    translator?: ITranslator;
  }
}

/**
 * The namespace for the module implementation details.
 */
namespace Private {
  /**
   * A move of an item, as canonical paths.
   */
  export interface IMove {
    from: string;
    to: string;
  }

  /**
   * The moves that bring items into a folder; items already in it are left
   * out.
   */
  export function moves(paths: readonly string[], directory: string): IMove[] {
    return paths
      .filter(path => parentOf(path) !== directory)
      .map(path => ({ from: path, to: directory + basename(path) }));
  }

  /**
   * The moves of a drop.
   */
  export function dropMoves(context: FileTreeDropContext): IMove[] {
    return moves(context.draggedPaths, context.target.directoryPath ?? '');
  }

  /**
   * The paths without the ones inside a folder of the list.
   */
  export function topLevel(paths: readonly string[]): string[] {
    return paths.filter(
      path =>
        !paths.some(
          other =>
            other !== path && isDirectory(other) && path.startsWith(other)
        )
    );
  }

  /**
   * The translated labels of the tree.
   */
  export function createLabels(trans: TranslationBundle): FileTreeLabelsOption {
    return {
      searchPlaceholder: trans.__('Filter files by name'),
      renameItem: name => trans.__('Rename %1', name),
      folderLoading: trans.__('Loading…'),
      folderLoadError: trans.__('Load failed'),
      containsGitStatusTitle: trans.__('Contains changes'),
      gitStatusTitles: {
        added: trans.__('Added'),
        deleted: trans.__('Deleted'),
        modified: trans.__('Modified'),
        renamed: trans.__('Renamed'),
        untracked: trans.__('Untracked')
      }
    };
  }
}
