import { PageConfig } from '@jupyterlab/coreutils';

/**
 * Whether the server extension of xtralab runs; it sets `xtralabServer` in the
 * page config.
 */
export function hasServerExtension(): boolean {
  return PageConfig.getOption('xtralabServer') === 'true';
}
