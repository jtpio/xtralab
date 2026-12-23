import {
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';
import { IDocumentWidgetOpener } from '@jupyterlab/docmanager';
import { DocumentRegistry } from '@jupyterlab/docregistry';
import { LabIcon } from '@jupyterlab/ui-components';
import { IFileIcons } from 'jupyterlab-agent-common';

import { getSpecificTreeIcon, getTreeIcon } from './icons';

/**
 * Synthetic path used to resolve a file type's tree glyph.
 */
function representativePath(
  fileType: DocumentRegistry.IFileType
): string | null {
  const extension = fileType.extensions?.[0];
  if (extension === undefined || extension === '') {
    return null;
  }
  return `file${extension.startsWith('.') ? extension : `.${extension}`}`;
}

function applyTreeIcon(fileType: DocumentRegistry.IFileType): void {
  const path = representativePath(fileType);
  if (path === null) {
    return;
  }
  const icon = getSpecificTreeIcon(path);
  if (icon === null) {
    return;
  }
  // The registry owns these objects; `readonly` only blocks the type shape.
  (fileType as { icon?: LabIcon }).icon = icon;
}

/**
 * Source extensions with tree glyphs but no default JupyterLab file type.
 */
const EXTRA_FILE_TYPE_EXTENSIONS = [
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.go',
  '.rs',
  '.rb',
  '.c',
  '.h',
  '.cpp',
  '.cc',
  '.hpp',
  '.swift',
  '.zig',
  '.vue',
  '.svelte',
  '.astro',
  '.scss',
  '.sass',
  '.sh',
  '.bash',
  '.zsh',
  '.graphql',
  '.wasm'
];

function registerExtraFileTypes(docRegistry: DocumentRegistry): void {
  for (const extension of EXTRA_FILE_TYPE_EXTENSIONS) {
    const icon = getSpecificTreeIcon(`file${extension}`);
    if (icon === null) {
      continue;
    }
    const claimed = docRegistry
      .getFileTypesForPath(`file${extension}`)
      .some(fileType =>
        fileType.extensions?.some(e => e.toLowerCase() === extension)
      );
    if (claimed) {
      continue;
    }
    docRegistry.addFileType({
      name: `jupyterlab-file-tree-browser:file-type:${extension.slice(1)}`,
      extensions: [extension],
      icon,
      contentType: 'file',
      fileFormat: 'text'
    });
  }
}

/**
 * Share the file browser's tree glyphs with tabs, and with other plugins
 * through {@link IFileIcons}.
 */
const plugin: JupyterFrontEndPlugin<IFileIcons> = {
  id: 'jupyterlab-file-tree-browser:file-type-icons',
  description:
    "Gives the file browser's @pierre/trees glyphs to document tabs, the default file browser, and other plugins.",
  autoStart: true,
  provides: IFileIcons,
  optional: [IDocumentWidgetOpener],
  activate: (
    app: JupyterFrontEnd,
    opener: IDocumentWidgetOpener | null
  ): IFileIcons => {
    const { docRegistry } = app;
    for (const fileType of docRegistry.fileTypes()) {
      applyTreeIcon(fileType);
    }
    registerExtraFileTypes(docRegistry);
    docRegistry.changed.connect((_, args) => {
      if (
        args.type === 'fileType' &&
        args.change === 'added' &&
        args.name !== undefined
      ) {
        const fileType = docRegistry.getFileType(args.name);
        if (fileType !== undefined) {
          applyTreeIcon(fileType);
        }
      }
    });

    if (opener !== null) {
      opener.opened.connect((_, widget) => {
        const setIcon = (): void => {
          const icon = getSpecificTreeIcon(widget.context.path);
          if (icon !== null) {
            widget.title.icon = icon;
          }
        };
        setIcon();
        widget.context.pathChanged.connect(setIcon);
        widget.disposed.connect(() => {
          widget.context.pathChanged.disconnect(setIcon);
        });
      });
    }

    return { getIcon: getTreeIcon, getSpecificIcon: getSpecificTreeIcon };
  }
};

export default plugin;
