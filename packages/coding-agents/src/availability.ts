import { PageConfig, URLExt } from '@jupyterlab/coreutils';
import { ServerConnection } from '@jupyterlab/services';

/**
 * Set in the page config by the server extension of this package.
 */
const SERVER_OPTION = 'codingAgentsServer';

/**
 * Ask the server extension's `which`-proxy endpoint which commands resolve on
 * its `$PATH`. Returns `null` on any failure — callers should treat that as
 * "availability unknown", not as "nothing available". Without the server
 * extension (JupyterLite) no command is available: only the entries with
 * `requireAvailable: false` show.
 */
export async function fetchAvailableCommands(
  commands: string[]
): Promise<Set<string> | null> {
  if (commands.length === 0 || PageConfig.getOption(SERVER_OPTION) !== 'true') {
    return new Set();
  }

  const settings = ServerConnection.makeSettings();
  const url = URLExt.join(
    settings.baseUrl,
    'jupyterlab-coding-agents',
    'availability'
  );

  let response: Response;
  try {
    response = await ServerConnection.makeRequest(
      url,
      {
        method: 'POST',
        body: JSON.stringify({ commands })
      },
      settings
    );
  } catch (error) {
    console.warn('jupyterlab-coding-agents: availability check failed', error);
    return null;
  }

  if (!response.ok) {
    console.warn(
      `jupyterlab-coding-agents: availability endpoint returned HTTP ${response.status}`
    );
    return null;
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (error) {
    console.warn(
      'jupyterlab-coding-agents: availability response was not JSON',
      error
    );
    return null;
  }

  if (!payload || typeof payload !== 'object') {
    return null;
  }

  const available = new Set<string>();
  for (const [command, path] of Object.entries(
    payload as Record<string, unknown>
  )) {
    if (typeof path === 'string' && path.length > 0) {
      available.add(command);
    }
  }
  return available;
}
