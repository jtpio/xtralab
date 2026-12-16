import { Message } from '@lumino/messaging';
import { Widget } from '@lumino/widgets';

import { FileTreeModel } from './model';
import { isDirectory, parentOf, toServerPath } from './paths';

const LISTING_CLASS = 'jp-xtralab-FileBrowser-content';

/**
 * The class of the listing while the filter or the rename input has focus.
 * The shortcuts exclude it, so they do not fire on typed text.
 */
const EDITING_CLASS = 'jp-mod-editing';

/**
 * The class of the listing while files of the desktop are dragged over it.
 */
const DROP_TARGET_CLASS = 'jp-mod-dropTarget';

const RENAME_INPUT_ATTRIBUTE = 'data-item-rename-input';

/**
 * The widget that shows the tree of a `FileTreeModel`.
 */
export class TreeListing extends Widget {
  constructor(options: TreeListing.IOptions) {
    super();
    this.addClass(LISTING_CLASS);
    this.model = options.model;
    this.model.tree.render({ containerWrapper: this.node });
  }

  /**
   * The model of the tree.
   */
  readonly model: FileTreeModel;

  /**
   * Handle the DOM events of the listing.
   */
  handleEvent(event: Event): void {
    switch (event.type) {
      case 'dblclick':
        this._evtDblClick(event as MouseEvent);
        break;
      case 'keydown':
        this._evtKeydown(event as KeyboardEvent);
        break;
      case 'contextmenu':
        this._evtContextMenu(event as MouseEvent);
        break;
      case 'focusin':
        this.toggleClass(
          EDITING_CLASS,
          event.composedPath()[0] instanceof HTMLInputElement
        );
        break;
      case 'focusout':
        this.removeClass(EDITING_CLASS);
        break;
      case 'dragstart':
        this._evtDragStart(event as DragEvent);
        break;
      case 'dragover':
        this._evtDragOver(event as DragEvent);
        break;
      case 'dragleave':
        this.removeClass(DROP_TARGET_CLASS);
        break;
      case 'dragend':
        this._dragged = [];
        break;
      case 'drop':
        this._evtDrop(event as DragEvent);
        break;
      default:
        break;
    }
  }

  protected onAfterAttach(msg: Message): void {
    const node = this.node;
    node.addEventListener('dblclick', this);
    node.addEventListener('keydown', this, true);
    // In the capture phase, to run before the context menu opens.
    node.addEventListener('contextmenu', this, true);
    node.addEventListener('focusin', this);
    node.addEventListener('focusout', this);
    node.addEventListener('dragstart', this);
    node.addEventListener('dragover', this);
    node.addEventListener('dragleave', this);
    node.addEventListener('dragend', this);
    node.addEventListener('drop', this);
  }

  protected onBeforeDetach(msg: Message): void {
    const node = this.node;
    node.removeEventListener('dblclick', this);
    node.removeEventListener('keydown', this, true);
    node.removeEventListener('contextmenu', this, true);
    node.removeEventListener('focusin', this);
    node.removeEventListener('focusout', this);
    node.removeEventListener('dragstart', this);
    node.removeEventListener('dragover', this);
    node.removeEventListener('dragleave', this);
    node.removeEventListener('dragend', this);
    node.removeEventListener('drop', this);
  }

  protected onActivateRequest(msg: Message): void {
    const { tree } = this.model;
    const path = tree.getFocusedPath() ?? tree.getVisibleRows(0, 0)[0]?.path;
    if (path) {
      tree.scrollToPath(path, { focus: true });
    }
  }

  private _evtDblClick(event: MouseEvent): void {
    const path = Private.findRow(event)?.dataset.itemPath;
    if (path && !isDirectory(path)) {
      event.preventDefault();
      this._open(path);
    }
  }

  /**
   * Open the focused file on Enter, also from the filter box.
   */
  private _evtKeydown(event: KeyboardEvent): void {
    if (
      event.key !== 'Enter' ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.shiftKey ||
      event.isComposing
    ) {
      return;
    }
    const target = event.composedPath()[0] as HTMLElement;
    const path = this.model.tree.getFocusedPath();
    if (
      path &&
      !isDirectory(path) &&
      !target.hasAttribute(RENAME_INPUT_ATTRIBUTE)
    ) {
      this._open(path);
    }
  }

  /**
   * Make the clicked row the target of the context menu: select it, and copy
   * its type to the host of the tree. The rows are in a shadow root, which
   * the selectors of the context menu cannot reach.
   */
  private _evtContextMenu(event: MouseEvent): void {
    const host = this.model.tree.getFileTreeContainer();
    if (!host) {
      return;
    }
    // The filter and rename inputs keep the native menu of the web browser.
    if (event.composedPath()[0] instanceof HTMLInputElement) {
      event.stopPropagation();
      return;
    }
    const row = Private.findRow(event);
    const path = row?.dataset.itemPath;
    if (row && path) {
      if (!this.model.selectedPaths.includes(path)) {
        // A click with Ctrl, and not `select`: the tree then also starts
        // the next range selection (Shift+click) from this row.
        this.model.select([]);
        row.dispatchEvent(
          new MouseEvent('click', { bubbles: true, ctrlKey: true })
        );
      }
      host.dataset.type = 'item';
      host.dataset.itemType = row.dataset.itemType;
    } else {
      this.model.select([]);
      delete host.dataset.type;
      delete host.dataset.itemType;
    }
  }

  private _evtDragStart(event: DragEvent): void {
    const path = Private.findRow(event)?.dataset.itemPath;
    // The tree cancels the event when it refuses the drag.
    if (event.defaultPrevented || !path) {
      this._dragged = [];
      return;
    }
    const selection = this.model.selectedPaths;
    this._dragged = selection.includes(path) ? selection : [path];
  }

  private _evtDragOver(event: DragEvent): void {
    if (Private.hasFiles(event)) {
      event.preventDefault();
      event.dataTransfer!.dropEffect = 'copy';
      this.addClass(DROP_TARGET_CLASS);
    }
  }

  /**
   * Upload the dropped files of the desktop, and move to the root folder the
   * rows dropped below the last row: the tree has no drop target there.
   */
  private _evtDrop(event: DragEvent): void {
    const dragged = this._dragged;
    this._dragged = [];
    this.removeClass(DROP_TARGET_CLASS);
    const path = Private.findRow(event)?.dataset.itemPath ?? '';
    if (Private.hasFiles(event)) {
      event.preventDefault();
      const directory = isDirectory(path) ? path : parentOf(path);
      void this.model.upload(
        event.dataTransfer!.files,
        toServerPath(directory)
      );
    } else if (dragged.length > 0 && !path) {
      event.preventDefault();
      void this.model.move(dragged, '');
    }
  }

  private _open(path: string): void {
    this.model.manager.openOrReveal(toServerPath(path));
  }

  private _dragged: readonly string[] = [];
}

/**
 * The namespace for the `TreeListing` class statics.
 */
export namespace TreeListing {
  /**
   * The options used to create a tree listing.
   */
  export interface IOptions {
    /**
     * The model of the tree.
     */
    model: FileTreeModel;
  }
}

/**
 * The namespace for the module implementation details.
 */
namespace Private {
  /**
   * The row of the tree where an event happened, if any.
   */
  export function findRow(event: Event): HTMLElement | undefined {
    return event
      .composedPath()
      .find(
        (target): target is HTMLElement =>
          target instanceof HTMLElement && target.dataset.type === 'item'
      );
  }

  /**
   * Whether a drag carries files of the desktop.
   */
  export function hasFiles(event: DragEvent): boolean {
    return event.dataTransfer?.types.includes('Files') ?? false;
  }
}
