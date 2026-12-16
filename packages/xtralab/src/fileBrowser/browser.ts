import {
  IMovableSectionDestination,
  IMovableSectionSource,
  ISectionEntry
} from '@jupyterlab/apputils';
import { ITranslator, nullTranslator } from '@jupyterlab/translation';
import {
  AccordionToolbar,
  PanelWithToolbar,
  Toolbar
} from '@jupyterlab/ui-components';
import { Message } from '@lumino/messaging';
import { ISignal, Signal } from '@lumino/signaling';
import { AccordionPanel, PanelLayout, Widget } from '@lumino/widgets';

import { TreeListing } from './listing';
import { FileTreeModel } from './model';

/**
 * The id of the movable section, saved by the movable sections plugin.
 */
const SECTION_ID = 'xtralab-file-tree-section';

const PANEL_CLASS = 'jp-xtralab-FileBrowserPanel';

/**
 * The class of the section. The selectors of the context menu and of the
 * shortcuts use it, so they still match when the section is in another panel.
 */
const SECTION_CLASS = 'jp-xtralab-FileBrowser';

const TOOLBAR_CLASS = 'jp-xtralab-FileBrowser-toolbar';

const ACCORDION_CLASS = 'jp-xtralab-FileBrowser-accordion';

const MOVABLE_SECTION_CLASS = 'jp-movable-section';

/**
 * A file browser that shows the files as a tree.
 *
 * The toolbar and the tree make one section that can move to another side
 * panel, and the sections of other panels can move in below it.
 */
export class XtralabFileBrowser
  extends Widget
  implements IMovableSectionSource, IMovableSectionDestination
{
  constructor(options: XtralabFileBrowser.IOptions) {
    super();
    this.id = options.id;
    this.addClass(PANEL_CLASS);
    this.model = options.model;
    const trans = (options.translator ?? nullTranslator).load('jupyterlab');

    this.toolbar = new Toolbar();
    this.toolbar.addClass(TOOLBAR_CLASS);
    this.toolbar.node.setAttribute('aria-label', trans.__('file browser'));

    this.listing = new TreeListing({ model: this.model });

    this._section = new PanelWithToolbar({ toolbar: this.toolbar });
    this._section.id = SECTION_ID;
    this._section.title.label = trans.__('Files');
    this._section.addClass(SECTION_CLASS);
    this._section.addWidget(this.toolbar);
    this._section.addWidget(this.listing);

    const layout = (this.layout = new PanelLayout());
    layout.addWidget(this._section);
  }

  /**
   * The model of the tree.
   */
  readonly model: FileTreeModel;

  /**
   * The toolbar above the tree.
   */
  readonly toolbar: Toolbar;

  /**
   * The widget that shows the tree.
   */
  readonly listing: TreeListing;

  /**
   * The section that holds the toolbar and the tree.
   */
  get section(): Widget {
    return this._section;
  }

  /**
   * Whether the panel holds no section.
   */
  get isEmpty(): boolean {
    return (this.layout as PanelLayout).widgets.length === 0;
  }

  /**
   * A signal emitted when a section is added to or removed from the panel.
   */
  get contentChanged(): ISignal<this, void> {
    return this._contentChanged;
  }

  /**
   * A signal emitted when a section becomes available to move.
   */
  get sectionAdded(): ISignal<this, ISectionEntry> {
    return this._sectionAdded;
  }

  /**
   * The accordion of the sections, or `null` while the tree is alone.
   */
  get accordionPanel(): AccordionPanel | null {
    return this._accordion;
  }

  /**
   * The sections that come from other panels.
   */
  get sections(): ReadonlyArray<Widget> {
    return (
      this._accordion?.widgets.filter(widget => widget !== this._section) ?? []
    );
  }

  /**
   * Dispose of the resources held by the widget.
   */
  dispose(): void {
    if (this.isDisposed) {
      return;
    }
    // The section can be in another panel.
    this._section.dispose();
    this.model.dispose();
    super.dispose();
  }

  /**
   * The movable sections of the panel: the tree, while it is in the panel.
   * The toolbar is the title of the section in an accordion.
   */
  getSections(): ReadonlyArray<ISectionEntry> {
    return this._isSectionHome()
      ? [
          {
            id: SECTION_ID,
            titleNode: this.toolbar.node,
            widget: this._section
          }
        ]
      : [];
  }

  /**
   * Detach the tree section and return it, for a move to another panel.
   */
  removeSectionById(sectionId: string): Widget | null {
    if (sectionId !== SECTION_ID || !this._isSectionHome()) {
      return null;
    }
    this._section.parent = null;
    if (this._accordion?.widgets.length === 0) {
      this._accordion.dispose();
      this._accordion = null;
    }
    // The destination panel adds its own move button.
    this.toolbar.node.classList.remove(MOVABLE_SECTION_CLASS);
    this._contentChanged.emit();
    return this._section;
  }

  /**
   * Attach the tree section again, after a move back to the panel.
   */
  reinsertSection(widget: Widget): void {
    if (this._accordion) {
      this._accordion.insertWidget(0, widget);
    } else {
      (this.layout as PanelLayout).addWidget(widget);
      this._restoreToolbar();
    }
    this._contentChanged.emit();
  }

  /**
   * Announce the tree section. The movable sections plugin restores the
   * saved moves of the sections announced after the registration only.
   */
  announceSections(): void {
    for (const entry of this.getSections()) {
      this._sectionAdded.emit(entry);
    }
  }

  /**
   * Add a section of another panel. The first one moves the tree into an
   * accordion.
   */
  addSection(widget: Widget): void {
    if (!this._accordion) {
      this._accordion = new AccordionPanel({
        layout: AccordionToolbar.createLayout({})
      });
      this._accordion.addClass(ACCORDION_CLASS);
      if (this._section.parent === this) {
        this._accordion.addWidget(this._section);
      }
      (this.layout as PanelLayout).addWidget(this._accordion);
    }
    this._accordion.addWidget(widget);
    this._contentChanged.emit();
  }

  /**
   * Remove a section of another panel. The accordion goes away with the last
   * one.
   */
  removeSectionWidget(widget: Widget): void {
    if (widget.parent !== this._accordion || !this._accordion) {
      return;
    }
    widget.parent = null;
    const remaining = this._accordion.widgets;
    const isTreeAlone =
      remaining.length === 1 && remaining[0] === this._section;
    if (isTreeAlone) {
      this._section.show();
      (this.layout as PanelLayout).addWidget(this._section);
      this._restoreToolbar();
    }
    if (isTreeAlone || remaining.length === 0) {
      this._accordion.dispose();
      this._accordion = null;
    }
    this._contentChanged.emit();
  }

  protected onActivateRequest(msg: Message): void {
    this.listing.activate();
  }

  private _isSectionHome(): boolean {
    const parent = this._section.parent;
    return parent === this || (parent !== null && parent === this._accordion);
  }

  /**
   * Put the toolbar back at the top of the section: an accordion moves the
   * node of the toolbar into the title of the section, and leaves it there.
   */
  private _restoreToolbar(): void {
    this._section.node.prepend(this.toolbar.node);
  }

  private _section: PanelWithToolbar;
  private _accordion: AccordionPanel | null = null;
  private _contentChanged = new Signal<this, void>(this);
  private _sectionAdded = new Signal<this, ISectionEntry>(this);
}

/**
 * The namespace for the `XtralabFileBrowser` class statics.
 */
export namespace XtralabFileBrowser {
  /**
   * The options used to create a file browser.
   */
  export interface IOptions {
    /**
     * The id of the widget.
     */
    id: string;

    /**
     * The model of the tree.
     */
    model: FileTreeModel;

    /**
     * The application language translator.
     */
    translator?: ITranslator;
  }
}
