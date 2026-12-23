import type {
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';
import { PageConfig } from '@jupyterlab/coreutils';
import type { IDisposable } from '@lumino/disposable';

type IdMap = Record<string, string>;

/**
 * Replace the ids in a JSON value. When an id in the map ends with a separator,
 * it is the start of many ids.
 */
function replaceIds(value: any, map: IdMap): any {
  if (typeof value === 'string') {
    const oldId = Object.keys(map).find(id =>
      /[:-]$/.test(id) ? value.startsWith(id) : value === id
    );
    return oldId ? map[oldId] + value.slice(oldId.length) : value;
  }
  if (Array.isArray(value)) {
    return value.map(item => replaceIds(item, map));
  }
  return value instanceof Object
    ? Object.fromEntries(replaceIds(Object.entries(value), map))
    : value;
}

/**
 * Replace the ids in the text of settings, which is JSON5.
 */
function replaceIdsInText(text: string, map: IdMap): string {
  return text
    .replace(
      /(["'])([^"'\n]+)(?=["'])/g,
      (match, quote, id) => quote + replaceIds(id, map)
    )
    .replace(/jp-xtralab-FileBrowser/g, 'jp-FileTreeBrowser');
}

/**
 * Keeps the ids of xtralab 0.18.0 and older: the commands, which agent skills
 * and other extensions can use, and the ids that the browser saved. The page
 * config maps them to the new ids.
 */
const oldIdsPlugin: JupyterFrontEndPlugin<void> = {
  id: 'xtralab:old-ids',
  description: 'Keeps the ids of xtralab 0.18.0 and older.',
  autoStart: true,
  activate: ({ commands, serviceManager }: JupyterFrontEnd): void => {
    const option = PageConfig.getOption('xtralabOldIds');
    if (!option) {
      return;
    }
    const oldIds: Record<string, IdMap> = JSON.parse(option);
    const workspaceIds = {
      ...oldIds.plugins,
      ...oldIds.commands,
      ...oldIds.others
    };
    const settingIds = { ...workspaceIds, ...oldIds.settings };

    // JupyterLab loads the workspace and the settings after this.
    const { settings, workspaces } = serviceManager;
    const fetchWorkspace = workspaces.fetch.bind(workspaces);
    workspaces.fetch = async id =>
      replaceIds(await fetchWorkspace(id), workspaceIds);

    // JupyterLite keeps the settings in the browser, and also uses `list` to
    // fetch the settings of one plugin. In JupyterLab, the server has the files.
    const { storage } = settings as any;
    if (storage) {
      const listSettings = settings.list.bind(settings);
      settings.list = async query => {
        const { ids, values } = await listSettings(query);
        const saved = await storage;
        const keys: string[] = await saved.keys();
        for (const plugin of values) {
          const key =
            keys.find(id => id === plugin.id) ??
            keys.find(id => oldIds.plugins[id] === plugin.id);
          if (key) {
            plugin.raw = replaceIdsInText(await saved.getItem(key), settingIds);
          }
        }
        return { ids, values };
      };
    }

    const newIds = Object.fromEntries(
      Object.entries(oldIds.commands).map(([oldId, newId]) => [newId, oldId])
    );
    const aliases = new Map<string, IDisposable>();
    const updateAlias = (id: string): void => {
      const oldId = replaceIds(id, newIds);
      aliases.get(id)?.dispose();
      if (oldId !== id && commands.hasCommand(id)) {
        aliases.set(
          id,
          commands.addCommand(oldId, {
            label: args => commands.label(id, args),
            caption: `Old id of ${id}`,
            describedBy: args => commands.describedBy(id, args),
            isEnabled: args => commands.isEnabled(id, args),
            // The omnibox shows the visible commands.
            isVisible: () => false,
            execute: args => commands.execute(id, args)
          })
        );
      }
    };

    commands.listCommands().forEach(updateAlias);
    commands.commandChanged.connect((sender, { id, type }) => {
      if (id && (type === 'added' || type === 'removed')) {
        updateAlias(id);
      }
    });
  }
};

export default oldIdsPlugin;
