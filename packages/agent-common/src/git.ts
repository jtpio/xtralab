import { URLExt } from '@jupyterlab/coreutils';
import { ServerConnection } from '@jupyterlab/services';

import { hasGit } from './server';

/**
 * One entry of the `files` array from `POST /git/<path>/status`. `x`/`y` are
 * the porcelain index/worktree codes; `to` is the current repo-relative path
 * and `from` the rename source (equal to `to` for any other status).
 */
export interface IGitStatusFile {
  /**
   * The porcelain status code for the index side.
   */
  x: string;
  /**
   * The porcelain status code for the worktree side.
   */
  y: string;
  /**
   * The current repo-relative path of the file.
   */
  to: string;
  /**
   * The rename source path; equal to `to` for any other status.
   */
  from: string;
  /**
   * Whether the file content is binary; `null` when undetermined.
   */
  is_binary: boolean | null;
}

/**
 * Response shape of `POST /git/<path>/status`.
 */
export interface IGitStatusResult {
  /**
   * The return code of the git command.
   */
  code: number;
  /**
   * The current branch name; `null` when it is not available.
   */
  branch: string | null;
  /**
   * The upstream remote branch; `null` when none is set.
   */
  remote: string | null;
  /**
   * The number of commits ahead of the upstream branch.
   */
  ahead: number;
  /**
   * The number of commits behind the upstream branch.
   */
  behind: number;
  /**
   * The changed files reported by `git status`.
   */
  files: IGitStatusFile[];
  /**
   * The in-progress repository state (merge, rebase, ...), when reported.
   */
  state?: number;
  /**
   * An error message, present when the command fails.
   */
  message?: string;
}

/**
 * Reference accepted by `POST /git/<path>/content`: `WORKING` is the on-disk
 * copy, `INDEX` the staged copy, `git` any commit-ish.
 */
export type GitReference =
  { special: 'WORKING' | 'INDEX' | 'BASE' } | { git: string };

/**
 * Response shape of `POST /git/<path>/content`.
 */
export interface IGitContentResult {
  /**
   * The return code of the git command.
   */
  code: number;
  /**
   * The file content at the requested reference.
   */
  content: string;
  /**
   * An error message, present when the command fails.
   */
  message?: string;
}

type FileChangeGroup = 'staged' | 'unstaged';

export type FileChangeStatus =
  | 'modified'
  | 'added'
  | 'deleted'
  | 'renamed'
  | 'untracked'
  | 'unmerged'
  | 'typechange'
  | 'unknown';

/**
 * One row in the changes panel. `path` is repo-relative; `from` is set only
 * for renames and carries the original path.
 */
export interface IFileChange {
  /**
   * The repo-relative path of the file.
   */
  path: string;
  /**
   * The rename source path, set only for renames.
   */
  from?: string;
  /**
   * Whether the change is staged or unstaged.
   */
  group: FileChangeGroup;
  /**
   * The change status derived from the porcelain codes.
   */
  status: FileChangeStatus;
  /**
   * Whether the file content is binary; `null` when undetermined.
   */
  isBinary: boolean | null;
}

const GIT_NAMESPACE = 'git';

async function postWithPath<T>(
  endpoint: string,
  repoPath: string,
  body: unknown
): Promise<T> {
  if (!hasGit()) {
    throw new Error('git is not available');
  }
  const settings = ServerConnection.makeSettings();
  // encodeParts keeps the slashes the server's posix-path routing expects.
  const encodedPath = repoPath.length > 0 ? URLExt.encodeParts(repoPath) : '';
  const url = URLExt.join(
    settings.baseUrl,
    GIT_NAMESPACE,
    encodedPath,
    endpoint
  );
  const init: RequestInit = {
    method: 'POST',
    body: JSON.stringify(body ?? {})
  };
  const response = await ServerConnection.makeRequest(url, init, settings);
  const text = await response.text();
  let data: T | undefined;
  if (text.length > 0) {
    try {
      data = JSON.parse(text) as T;
    } catch {
      // Non-JSON bodies still surface via the ResponseError below.
    }
  }
  if (!response.ok) {
    const message =
      (data as { message?: string } | undefined)?.message ?? text ?? '';
    throw new ServerConnection.ResponseError(response, message);
  }
  return (data ?? ({} as T)) as T;
}

/**
 * Fetch `git status --porcelain` for the repo at `repoPath` (empty string
 * resolves from the server's root directory).
 */
export async function fetchGitStatus(
  repoPath: string
): Promise<IGitStatusResult> {
  return postWithPath<IGitStatusResult>('status', repoPath, {});
}

/**
 * Fetch a file's contents at a git reference; `filename` is relative to the
 * git repository root.
 */
export async function fetchGitContent(
  repoPath: string,
  filename: string,
  reference: GitReference
): Promise<IGitContentResult> {
  return postWithPath<IGitContentResult>('content', repoPath, {
    filename,
    reference
  });
}

/**
 * Expand the porcelain `files` array into one entry per logical change.
 * Manual concat rather than `flatMap` so `tsconfig.lib` need not be ES2019.
 */
export function expandStatusFiles(files: IGitStatusFile[]): IFileChange[] {
  const result: IFileChange[] = [];
  for (const file of files) {
    for (const change of porcelainToFileChanges(file)) {
      result.push(change);
    }
  }
  return result;
}

/**
 * Map one porcelain entry to up to two {@link IFileChange} rows — one per
 * non-empty index/worktree side — so a staged-then-modified-again file
 * appears under both groups, as in VS Code.
 */
function porcelainToFileChanges(file: IGitStatusFile): IFileChange[] {
  const result: IFileChange[] = [];
  if (file.x === '?' && file.y === '?') {
    return [
      {
        path: file.to,
        group: 'unstaged',
        status: 'untracked',
        isBinary: file.is_binary
      }
    ];
  }
  if (file.x !== ' ' && file.x !== '?') {
    result.push({
      path: file.to,
      from: file.from === file.to ? undefined : file.from,
      group: 'staged',
      status: porcelainCodeToStatus(file.x),
      isBinary: file.is_binary
    });
  }
  if (file.y !== ' ' && file.y !== '?') {
    result.push({
      path: file.to,
      from: file.from === file.to ? undefined : file.from,
      group: 'unstaged',
      status: porcelainCodeToStatus(file.y),
      isBinary: file.is_binary
    });
  }
  return result;
}

function porcelainCodeToStatus(code: string): IFileChange['status'] {
  switch (code) {
    case 'M':
      return 'modified';
    case 'A':
      return 'added';
    case 'D':
      return 'deleted';
    case 'R':
      return 'renamed';
    case 'U':
      return 'unmerged';
    case 'T':
      return 'typechange';
    default:
      return 'unknown';
  }
}

/**
 * The command of `jupyterlab-rich-git-diff` that opens the diff of a file
 * change.
 */
export const OPEN_DIFF_COMMAND = 'jupyterlab-rich-git-diff:open-diff';

/**
 * The arguments of {@link OPEN_DIFF_COMMAND}.
 */
export interface IOpenDiffArgs {
  /**
   * The server-relative path of the repository containing the change.
   */
  repoPath: string;
  /**
   * The file change to show.
   */
  change: IFileChange;
  /**
   * Whether to open the diff as a pinned tab instead of the shared preview.
   */
  pin?: boolean;
}
