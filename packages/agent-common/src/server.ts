import { PageConfig } from '@jupyterlab/coreutils';

/**
 * Whether a Jupyter server runs behind the application. It is `false` in
 * JupyterLite, where terminals run a JupyterLite shell and the server
 * endpoints do not exist.
 */
export function hasServer(): boolean {
  return PageConfig.getOption('serverRoot') !== '';
}

/**
 * Whether git status and diffs can be requested: the server must run and the
 * `@jupyterlab/git` frontend must be installed and enabled.
 */
export function hasGit(): boolean {
  return (
    hasServer() &&
    isInstalled('@jupyterlab/git') &&
    !PageConfig.Extension.isDisabled('@jupyterlab/git:plugin')
  );
}

function isInstalled(extension: string): boolean {
  const extensions: { name: string }[] = JSON.parse(
    PageConfig.getOption('federated_extensions') || '[]'
  );
  return extensions.some(({ name }) => name === extension);
}
