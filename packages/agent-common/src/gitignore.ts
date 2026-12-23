import type { Contents } from '@jupyterlab/services';
import ignore from 'ignore';

/**
 * The path of the `.gitignore` file of the workspace.
 */
export const GITIGNORE_PATH = '.gitignore';

/**
 * The rules of a `.gitignore` file.
 */
export interface IGitignoreMatcher {
  /**
   * Whether the rules ignore `path`. The path of a folder ends with a slash.
   */
  ignores(path: string): boolean;
}

/**
 * Load the `.gitignore` file of the workspace. Resolves to `null` when the
 * file is missing or empty.
 */
export async function loadGitignoreMatcher(
  contents: Contents.IManager
): Promise<IGitignoreMatcher | null> {
  try {
    const model = await contents.get(GITIGNORE_PATH, {
      content: true,
      format: 'text',
      type: 'file'
    });
    return model.content ? ignore().add(model.content) : null;
  } catch {
    return null;
  }
}
