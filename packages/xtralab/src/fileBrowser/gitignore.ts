import ignore from 'ignore';
import type { Ignore } from 'ignore';

import { Contents } from '@jupyterlab/services';

/**
 * The path of the `.gitignore` file of the workspace.
 */
export const GITIGNORE_PATH = '.gitignore';

/**
 * Load the `.gitignore` file of the workspace as an `ignore` matcher.
 * Resolves to `null` when the file is missing or empty.
 */
export async function loadGitignoreMatcher(
  contents: Contents.IManager
): Promise<Ignore | null> {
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
