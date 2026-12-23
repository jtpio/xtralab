import {
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';
import { IGitExtension } from '@jupyterlab/git';
import { IFileIcons } from 'jupyterlab-agent-common';

/**
 * Show the icons of the file tree browser in the file lists of the Git panel,
 * when `jupyterlab-file-tree-browser` is installed.
 */
const plugin: JupyterFrontEndPlugin<void> = {
  id: 'jupyterlab-rich-git-diff:git-file-icons',
  description:
    'Gives the file type icons of the file tree browser to the Git panel.',
  autoStart: true,
  requires: [IGitExtension],
  optional: [IFileIcons],
  activate: (
    app: JupyterFrontEnd,
    gitExtension: IGitExtension,
    fileIcons: IFileIcons | null
  ): void => {
    if (fileIcons === null) {
      return;
    }
    gitExtension.statusChanged.connect((_, status) => {
      for (const file of status.files) {
        if (file.type === undefined) {
          continue;
        }
        const icon = fileIcons.getSpecificIcon(file.to);
        if (icon === null) {
          continue;
        }
        file.type = { ...file.type, icon };
      }
    });
  }
};

export default plugin;
