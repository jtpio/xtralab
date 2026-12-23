import { Contents } from '@jupyterlab/services';

/**
 * The tree identifies items by canonical paths: contents paths where a
 * directory ends with a slash.
 */
const SEPARATOR = '/';

/**
 * The canonical path of a contents model.
 */
export function toCanonicalPath(model: Contents.IModel): string {
  return model.type === 'directory' ? model.path + SEPARATOR : model.path;
}

/**
 * The contents path of a canonical path.
 */
export function toServerPath(path: string): string {
  return path.endsWith(SEPARATOR) ? path.slice(0, -1) : path;
}

/**
 * Whether a canonical path is a directory.
 */
export function isDirectory(path: string): boolean {
  return path.endsWith(SEPARATOR);
}

/**
 * The canonical path of the parent directory; empty for a top-level item.
 */
export function parentOf(path: string): string {
  const index = toServerPath(path).lastIndexOf(SEPARATOR);
  return index < 0 ? '' : path.slice(0, index + 1);
}

/**
 * The last segment of a canonical path; a directory keeps its slash.
 */
export function basename(path: string): string {
  return path.slice(parentOf(path).length);
}

/**
 * The canonical paths of the parent directories, outermost first.
 */
export function ancestorsOf(path: string): string[] {
  const ancestors: string[] = [];
  for (let dir = parentOf(path); dir; dir = parentOf(dir)) {
    ancestors.unshift(dir);
  }
  return ancestors;
}
