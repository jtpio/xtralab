import {
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';
import { IThemeManager } from '@jupyterlab/apputils';
import { IRenderMimeRegistry } from '@jupyterlab/rendermime';
import { ITranslator, nullTranslator } from '@jupyterlab/translation';
import { Git, IGitExtension } from '@jupyterlab/git';
import { IAskAgent } from 'jupyterlab-agent-common';

import { DiffPreferences, IDiffPreferences } from './diffPreferences';
import { IDiffContext, DiffWidget, addDiffToolbarItems } from './diffWidget';
import { IMAGE_DIFF_EXTENSIONS } from './imageDiff';

/**
 * Build the `Git.Diff.Factory` registered with jupyterlab-git.
 */
function makeDiffFactory(context: IDiffContext): Git.Diff.Factory {
  return async (options: Git.Diff.IFactoryOptions) => {
    const widget = new DiffWidget(options.model, context);
    if (options.toolbar) {
      addDiffToolbarItems(options.toolbar, widget);
    }
    // The styles hide jupyterlab-git's manual refresh button, so re-pull when
    // the model changes. The editable surface keeps unsaved edits on a reload.
    const onModelChanged = (): void => {
      void widget.refresh();
    };
    options.model.changed.connect(onModelChanged);
    widget.disposed.connect(() => {
      options.model.changed.disconnect(onModelChanged);
    });
    return widget;
  };
}

const diffProviderPlugin: JupyterFrontEndPlugin<void> = {
  id: 'jupyterlab-rich-git-diff:git-diff-providers',
  description:
    "Replaces jupyterlab-git's notebook, text and image diff plugins.",
  autoStart: true,
  requires: [IGitExtension],
  optional: [
    IRenderMimeRegistry,
    IThemeManager,
    ITranslator,
    IAskAgent,
    IDiffPreferences
  ],
  activate: (
    app: JupyterFrontEnd,
    gitExtension: IGitExtension,
    rendermime: IRenderMimeRegistry | null,
    themeManager: IThemeManager | null,
    translator: ITranslator | null,
    askAgent: IAskAgent | null,
    preferences: IDiffPreferences | null
  ): void => {
    const trans = (translator ?? nullTranslator).load('jupyterlab');
    const factory = makeDiffFactory({
      contentsManager: app.serviceManager.contents,
      rendermime,
      themeManager,
      askAgent,
      preferences: preferences ?? new DiffPreferences(),
      trans
    });

    // Use one shared factory; the surface detects notebooks/images by filename.
    gitExtension.registerDiffProvider('RichNotebookDiff', ['.ipynb'], factory);
    gitExtension.registerDiffProvider(
      'RichImageDiff',
      IMAGE_DIFF_EXTENSIONS,
      factory
    );
    gitExtension.registerFallbackDiffProvider(factory);
  }
};

export default diffProviderPlugin;
