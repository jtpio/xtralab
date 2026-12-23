# Known plugin IDs

Plugin IDs to put in `page_config.d/*.json` `disabledExtensions` (set to `true` to hide, `false` to re-enable) and in `default_setting_overrides.d/*.json` (as top-level keys, when configuring rather than disabling).

The list below is curated for "things a user might want to toggle off" — not exhaustive. For any other ID, see [Finding the right ID](#finding-the-right-id).

## Disable-friendly plugins (UI noise)

| What it shows                                                                         | Plugin ID                                                |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Announcement banner (new versions, etc.)                                              | `@jupyterlab/apputils-extension:announcements`           |
| "Running sessions" status indicator                                                   | `@jupyterlab/apputils-extension:running-sessions-status` |
| Extension Manager left-sidebar tab                                                    | `@jupyterlab/extensionmanager-extension:plugin`          |
| Table of Contents left-sidebar tab                                                    | `@jupyterlab/toc-extension:tracker`                      |
| Notebook tools in the Property Inspector (tab stays)                                  | `@jupyterlab/notebook-extension:tools`                   |
| Property Inspector right-sidebar tab                                                  | `@jupyterlab/application-extension:property-inspector`   |
| Debugger icon and panel (disabled in xtralab; the toolbar button stays, but fails)    | `@jupyterlab/debugger-extension:main`                    |
| All of the debugger, with its notebook toolbar button                                 | `@jupyterlab/debugger-extension`                         |
| Cell metadata forms ("Common Tools", "Advanced Tools")                                | `@jupyterlab/metadataform-extension:metadataforms`       |
| Extra formats in "Raw NBConvert Format" of raw cells                                  | `@jupyterlab/notebook-extension:update-raw-mimetype`     |
| The JupyterLab logo in the top bar                                                    | `@jupyterlab/application-extension:logo`                 |
| Vim mode                                                                              | `@axlair/jupyterlab_vim`                                 |
| Default file browser tab (then reset the workspace; breaks `Open from Path…`)         | `@jupyterlab/filebrowser-extension:widget`               |
| Running terminals and kernels tab                                                     | `@jupyterlab/running-extension:sidebar`                  |
| Main menu bar (also breaks undo: see [recipes.md](recipes.md#hide-the-main-menu-bar)) | `@jupyterlab/mainmenu-extension:plugin`                  |

xtralab already disables many of these via its shipped `00-xtralab.json` page-config — confirm before duplicating an entry.

## Settings-rich plugins (configure, not disable)

These are the plugins users most often configure in `default_setting_overrides.d/`. A list in your file (`shortcuts`, `ignoreMessagesPatterns`) replaces the list that xtralab ships: see [recipes.md](recipes.md). xtralab sets `indentUnit` and `tabSize` for most files: to use your values, disable `jupyterlab-indent-detection`.

| Plugin ID                                   | Common keys                                                                                                                                |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `@jupyterlab/apputils-extension:themes`     | `theme`, `adaptive-theme`, `theme-scrollbars`                                                                                              |
| `@jupyterlab/application-extension:shell`   | `startMode`, `activityBarPosition`, `dockPanelPadding`, `layout.{single,multiple}`                                                         |
| `@jupyterlab/statusbar-extension:plugin`    | `visible`                                                                                                                                  |
| `@jupyterlab/codemirror-extension:plugin`   | `defaultConfig.{lineWrap,autoClosingBrackets,codeFolding,highlightActiveLine,highlightTrailingWhitespace,indentUnit,tabSize}`              |
| `@jupyterlab/fileeditor-extension:plugin`   | `scrollPastEnd`, `editorConfig.lineNumbers` (text editor only)                                                                             |
| `@jupyterlab/notebook-extension:tracker`    | `recordTiming`, `codeCellConfig.{lineNumbers,lineWrap,...}`, `markdownCellConfig`, `rawCellConfig`                                         |
| `@jupyterlab/filebrowser-extension:browser` | `showHiddenFiles` (also needs `ContentsManager.allow_hidden`: see [recipes.md](recipes.md)), `sortNotebooksFirst`, `singleClickNavigation` |
| `@jupyterlab/terminal-extension:plugin`     | `fontFamily`, `fontSize`, `lineHeight`, `theme`                                                                                            |
| `@jupyterlab/completer-extension:manager`   | `autoCompletion`, `showDocumentationPanel`, `providerTimeout`                                                                              |
| `@jupyter-lsp/jupyterlab-lsp:completion`    | `continuousHinting` (needs `autoCompletion` of the completer), `theme`, `disable`                                                          |
| `@jupyter-lsp/jupyterlab-lsp:diagnostics`   | `ignoreMessagesPatterns`, `ignoreCodes`, `ignoreSeverities`                                                                                |
| `@jupyter-lsp/jupyterlab-lsp:plugin`        | `language_servers` (servers that xtralab registers: only in `lab/user-settings/`; `ty` ignores it: use `ty.toml` in the project)           |
| `@jupyterlab/git:plugin`                    | `fileClickAction`, `disableBranchWithChanges`, `simpleStaging`, `historyCount`, `commitAndPush`                                            |
| `@jupyterlab/shortcuts-extension:shortcuts` | `shortcuts[]` (array of `{command, keys, selector, disabled?}`)                                                                            |
| `jupyterlab-quickopen:plugin`               | `respectGitignore`, `excludes`, `depth` (quick open dialog only: the xtralab omnibox does not use them)                                    |

## xtralab plugins

xtralab is a set of extensions. Each one has its own package name, which is the first part of its plugin IDs.

| Plugin ID                                            | What it controls                                                                                                         |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `jupyterlab-coding-agents:agent-registry`            | Agents and editors of the launcher, the terminals panel, the omnibox and ask-agent (`agents[]`, `editors[]`)             |
| `xtralab-layout:sidebar`                             | `showTerminals`, `showFileBrowser`, `showGitPanel`, `showDefaultFileBrowser`, `showRunningSessions`, `showSearchReplace` |
| `xtralab-layout:menu-bar`                            | `visible` (the main menu bar)                                                                                            |
| `jupyterlab-file-tree-browser:file-browser`          | File browser: `showHiddenFiles`, `toolbar`, context menu items and shortcuts                                             |
| `jupyterlab-file-tree-browser:file-browser-download` | **Download** and **Copy Download Link** of the file browser; disable it to remove them                                   |
| `jupyterlab-rich-git-diff:git-diff-preferences`      | Git diffs: `diffStyle`, `diffStyleControl`, `lineWrap`, `notebookViewMode`, `imageViewMode`                              |
| `jupyterlab-omnibox:omnibox`                         | `maxNumberRecents` (recently used commands and files shown on open)                                                      |
| `jupyterlab-agent-terminals:terminals`               | `showAgentActivity` (the latest line of output of each agent)                                                            |
| `jupyterlab-agent-terminals:terminal-notifications`  | `enabled`, `notifyOnBell`                                                                                                |

To turn off a whole extension, disable its package name, for example `"jupyterlab-agent-launcher": true` in `disabledExtensions`. With `jupyterlab-coding-agents`, disable `jupyterlab-agent-launcher` too: if not, there is no launcher. The packages without a row in the table are `jupyterlab-agent-launcher`, `jupyterlab-ask-agent`, `jupyterlab-code-walkthrough`, `jupyterlab-editor-breadcrumbs` and `jupyterlab-indent-detection`. `"xtralab": true` turns off only the About dialog and the search and replace shortcut.

## Plugin ID structure

A JupyterLab plugin ID usually has the form `<npm-package-name>:<plugin-key>`. The `:plugin` suffix is conventional but not required — extensions can register multiple plugins per package. Some IDs have no colon, for example `@axlair/jupyterlab_vim`: do not add `:plugin` to them in `disabledExtensions` (but the settings of this one have the ID `@axlair/jupyterlab_vim:plugin`). In `disabledExtensions`, a package name alone disables all plugins of the package.

- `@jupyterlab/notebook-extension:tracker` → package `@jupyterlab/notebook-extension`, plugin `tracker`
- `@jupyter-lsp/jupyterlab-lsp:completion` → package `@jupyter-lsp/jupyterlab-lsp`, plugin `completion`

## Finding the right ID

1. In the running app: `Settings → Settings Editor → Plugin Manager` lists every plugin with its ID, its description, and its state.
2. `Settings → Settings Editor` shows one section per _settable_ plugin; the tooltip of its entry shows the ID.
3. Schemas: `<prefix>/share/jupyter/lab/schemas/<package>/<key>.json` (JupyterLab) and `<prefix>/share/jupyter/labextensions/<package>/schemas/<package>/<key>.json` (other extensions) have the settable properties of the plugin `<package>:<key>`. Many plugins have no schema.
4. `jupyter labextension list` prints the installed extension packages (not those of JupyterLab itself) and the IDs of the disabled plugins.
