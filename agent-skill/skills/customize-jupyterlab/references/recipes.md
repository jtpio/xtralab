# Recipes

A cookbook of common customization requests. Each recipe gives the **surface**, the **target file** (relative to a config dir), and the **JSON snippet**.

For the config dir, use rule 2 of [SKILL.md](../SKILL.md). `lab/user-settings/` files work only in the user-config dir. To change a key that a shipped `00-*.json` file sets, put the `labconfig/` file in the first config dir of `jupyter --paths`.

Do not edit a shipped `00-*.json` file. If a recipe names no file, use `99-user.json`. Then tell the user to refresh the page or to restart JupyterLab (rule 5).

---

## Appearance

### Set the default theme

**Surface:** default setting overrides
**File:** `labconfig/default_setting_overrides.d/99-theme.json`

```json
{
  "@jupyterlab/apputils-extension:themes": {
    "theme": "JupyterLab Dark"
  }
}
```

Theme names: `"JupyterLab Light"`, `"JupyterLab Dark"`, `"JupyterLab Dark High Contrast"`; xtralab also ships `"Pierre Light"`, `"Pierre Dark"`, `"Cursor Light"`, `"Cursor Dark"`, `"JupyterLab Day"` and `"JupyterLab Night"`.

Alternative (per-user, overrides the default): write `{ "theme": "JupyterLab Dark" }`, without the plugin ID, to `lab/user-settings/@jupyterlab/apputils-extension/themes.jupyterlab-settings`. The Settings Editor UI writes there.

### Hide the status bar

**Surface:** default setting overrides
**File:** `labconfig/default_setting_overrides.d/99-statusbar.json`

```json
{ "@jupyterlab/statusbar-extension:plugin": { "visible": false } }
```

`View → Appearance → Show Status Bar` brings it back.

### Hide the activity bar / use no activity bar

No setting does this. Ask the user to clear `View → Appearance → Show Left Activity Bar` (or `Show Right Activity Bar`) in the app; JupyterLab keeps the choice in the workspace.

### Move the activity bar to the left (classic JupyterLab look)

**Surface:** user setting
**File:** `lab/user-settings/@jupyterlab/application-extension/shell.jupyterlab-settings`

```json
{ "activityBarPosition": "side" }
```

`activityBarPosition` accepts only `"side"` (JupyterLab default), `"top"` (xtralab default) and `"bottom"`. A different value in `default_setting_overrides.d/` stops JupyterLab at its loading screen.

### Use "Simple Interface" (single-document mode) by default

**Surface:** default setting overrides
**File:** `labconfig/default_setting_overrides.d/99-shell.json`

```json
{
  "@jupyterlab/application-extension:shell": { "startMode": "single" }
}
```

Accepted values: `"single"`, `"multiple"`. An empty string lets the URL decide. A different value stops JupyterLab at its loading screen.

### Hide the main menu bar

xtralab already hides it: its menu button opens the same menus. If the user turned it on, write `{ "visible": false }` to `lab/user-settings/xtralab-layout/menu-bar.jupyterlab-settings`. For vanilla JupyterLab, disable each menu as in the recipe below: `jp-mainmenu-file`, `jp-mainmenu-edit`, `jp-mainmenu-view`, `jp-mainmenu-run`, `jp-mainmenu-kernel`, `jp-mainmenu-tabs`, `jp-mainmenu-settings`, `jp-mainmenu-help`.

Do not disable the plugin `@jupyterlab/mainmenu-extension:plugin`: undo (`Ctrl Z`) and the kernel shortcuts (`I I`, `0 0`) then stop working, and xtralab loses its menu button.

### Hide a menu or a menu item

**Surface:** default setting overrides
**File:** `labconfig/default_setting_overrides.d/99-menus.json`

```json
{
  "@jupyterlab/mainmenu-extension:plugin": {
    "menus": [
      { "id": "jp-mainmenu-tabs", "disabled": true },
      {
        "id": "jp-mainmenu-help",
        "items": [{ "command": "help:about", "disabled": true }]
      }
    ]
  }
}
```

This hides the Tabs menu, and the About item of the Help menu. Put all menu changes in one file: a second file with a `menus` list replaces this list. `Settings → Settings Editor → JSON Settings Editor → Main Menu` lists the menus and their items: copy the `args` of an item and its parent `submenu`, too, or nothing happens.

---

## Sidebars and panels

### Hide the default file browser tab

xtralab already hides this tab by default (shipped `xtralab-layout:sidebar` override). To bring it back:

**Surface (xtralab):** user setting
**File:** `lab/user-settings/xtralab-layout/sidebar.jupyterlab-settings`

```json5
{ showDefaultFileBrowser: true }
```

**Surface (vanilla JupyterLab):** page config
**File:** `labconfig/page_config.d/99-filebrowser.json`

```json
{ "disabledExtensions": { "@jupyterlab/filebrowser-extension:widget": true } }
```

A saved workspace keeps the tab until `File → Workspaces → Reset Workspace…` (it also closes the open tabs). `File → Open from Path…` shows an error after this change. Do not disable `@jupyterlab/filebrowser-extension:browser`: `/lab/tree/<file>` URLs and `jupyter lab <file>` then open no file.

### Hide Running Terminals and Kernels

xtralab already hides this tab by default; set `showRunningSessions: true` in the same user-settings file to bring it back.

**Surface (vanilla):** page config — disable `@jupyterlab/running-extension:sidebar` (not `:plugin`, which other plugins need).

### Hide other sidebar tabs (terminals, xtralab file browser, git, search and replace)

**Surface (xtralab):** user setting
**File:** `lab/user-settings/xtralab-layout/sidebar.jupyterlab-settings`

```json5
{
  showTerminals: false,
  showFileBrowser: false,
  showGitPanel: false,
  showSearchReplace: false
}
```

These four keys default to `true` (`showDefaultFileBrowser` and `showRunningSessions` ship as `false`); set only the ones to change. A tab is hidden from whichever sidebar it currently lives in, and hidden tabs stay recoverable from `View → Appearance → Sidebars`.

### Show hidden files in the file browser by default

**Surface:** default setting overrides
**File:** `labconfig/default_setting_overrides.d/99-filebrowser.json`

```json
{ "@jupyterlab/filebrowser-extension:browser": { "showHiddenFiles": true } }
```

Vanilla JupyterLab also needs a server option in `jupyter_server_config.py` (it has no effect in `jupyter_server_config.d/`):

```python
c.ContentsManager.allow_hidden = True
```

(ajlab / xtralab already set both by default.)

### Reorder the left sidebar

**Surface:** default setting overrides
**File:** `labconfig/default_setting_overrides.d/99-sidebar.json`

```json
{
  "@jupyterlab/application-extension:shell": {
    "layout": {
      "single": { "jp-running-sessions": { "options": { "rank": 0 } } },
      "multiple": { "jp-running-sessions": { "options": { "rank": 0 } } }
    }
  }
}
```

This puts Running Terminals and Kernels first. xtralab hides that tab: use the ID of a visible one there, for example `jp-git-sessions`. xtralab also ships ranks for its tabs, from 1, so put the file in the first config dir of `jupyter --paths`.

A saved workspace keeps its old order. After the restart, use `File → Workspaces → Reset Workspace…` (it also closes the open tabs).

Other tab IDs: `filebrowser`, `table-of-contents`, `extensionmanager.main-view`, `jp-property-inspector`, `jp-debugger-sidebar`, `jp-search-replace`. For any other tab, read the `data-id` attribute of the tab in the browser developer tools.

---

## Editor and notebook behavior

### Wrap long lines

**Surface:** default setting overrides
**File:** `labconfig/default_setting_overrides.d/99-line-wrap.json`

The text editor, Markdown cells and raw cells wrap by default. Code cells do not. To wrap them too:

```json
{
  "@jupyterlab/notebook-extension:tracker": {
    "codeCellConfig": { "lineWrap": true }
  }
}
```

To turn the wrap off in the text editor (a boolean: `"off"` keeps it on):

```json
{
  "@jupyterlab/codemirror-extension:plugin": {
    "defaultConfig": { "lineWrap": false }
  }
}
```

Other useful `defaultConfig` keys (text editor and cells): `autoClosingBrackets`, `codeFolding`, `highlightActiveLine`, `highlightTrailingWhitespace` (xtralab sets these four to `true`), `indentUnit` (what the `Tab` key inserts: `"Tab"` or the number of spaces), `tabSize` (only the width of a tab character). In xtralab, `jupyterlab-indent-detection` wins over these two for indented text and web languages such as JSON, YAML and JavaScript, unless you disable it.

`scrollPastEnd` and `lineNumbers` have no effect in `defaultConfig`. For the text editor, use `"@jupyterlab/fileeditor-extension:plugin": { "scrollPastEnd": false, "editorConfig": { "lineNumbers": false } }`; for cells, see the next recipe.

### Show line numbers in notebook cells

**Surface:** default setting overrides
**File:** `labconfig/default_setting_overrides.d/99-notebook.json`

```json
{
  "@jupyterlab/notebook-extension:tracker": {
    "codeCellConfig": { "lineNumbers": true },
    "markdownCellConfig": { "lineNumbers": true },
    "rawCellConfig": { "lineNumbers": true }
  }
}
```

### Add a notebook toolbar button for an existing command

**Surface:** default setting overrides
**File:** `labconfig/default_setting_overrides.d/99-notebook-toolbar.json`

```json
{
  "@jupyterlab/notebook-extension:panel": {
    "toolbar": [
      {
        "name": "clear-outputs",
        "command": "notebook:clear-all-cell-outputs",
        "label": "Clear outputs",
        "rank": 35
      }
    ]
  }
}
```

The shipped buttons stay (ranks 10 to 40 at the left). An item without a `name` makes the whole toolbar disappear. Put all buttons in one file. Command IDs: see [Add a shortcut](#add-a-shortcut). For a menu entry, add `{ "id": "jp-mainmenu-file", "items": [{ "command": "notebook:clear-all-cell-outputs", "rank": 1 }] }` to the `menus` of `99-menus.json`.

### Enable Vim mode

Vanilla JupyterLab: `pip install jupyterlab-vim`. xtralab ships it, but disables it. To enable it there:

**Surface:** page config
**File:** `labconfig/page_config.d/99-vim.json`

```json
{ "disabledExtensions": { "@axlair/jupyterlab_vim": false } }
```

### Record notebook cell timing

**Surface:** default setting overrides (xtralab already ships this value)

```json
{ "@jupyterlab/notebook-extension:tracker": { "recordTiming": true } }
```

### Configure the completer (continuous hints, docs panel)

**Surface:** default setting overrides (xtralab already ships these values)

```json
{
  "@jupyterlab/completer-extension:manager": {
    "autoCompletion": true,
    "showDocumentationPanel": true
  },
  "@jupyter-lsp/jupyterlab-lsp:completion": {
    "continuousHinting": true
  }
}
```

### Hide a language server diagnostic

**Surface:** default setting overrides

```json
{
  "@jupyter-lsp/jupyterlab-lsp:diagnostics": {
    "ignoreCodes": ["import-not-found"]
  }
}
```

The **Code** column of the diagnostics panel shows the code. To hide a message by a regular expression, use `ignoreMessagesPatterns`: your list replaces the one of xtralab, so keep its pattern ``"^Name `get_ipython` used when not defined$"``. Do not end your pattern with `$`: `ty` adds `info:` lines to some messages.

---

## Terminal

### Change the terminal font

**Surface:** user setting
**File:** `lab/user-settings/@jupyterlab/terminal-extension/plugin.jupyterlab-settings`

```json
{ "fontFamily": "JetBrains Mono, monospace", "fontSize": 15 }
```

### Change the default terminal shell

**Surface:** server config (`jupyter_server_config.py`, NOT a JSON drop-in)

```python
c.ServerApp.terminado_settings = {"shell_command": ["/bin/zsh", "-l"]}
```

---

## Extensions

### Disable a labextension

**Surface:** page config
**File:** `labconfig/page_config.d/99-disable.json`

```json
{ "disabledExtensions": { "<plugin-id>": true } }
```

For common IDs, see [known-plugin-ids.md](known-plugin-ids.md).

### Re-enable a labextension that xtralab disables

**Surface:** page config
**File:** `labconfig/page_config.d/99-user.json`, in the first config dir of `jupyter --paths`

```json
{ "disabledExtensions": { "@jupyterlab/debugger-extension:main": false } }
```

This brings back the debugger. Use the exact ID that `jupyter labextension list` shows under `Disabled extensions`: `false` for the package name (`@jupyterlab/debugger-extension`) has no effect.

---

## Language servers (jupyterlab-lsp)

xtralab ships the Python server `ty`. Vanilla JupyterLab first needs `pip install jupyterlab-lsp`. Other common servers need no file: install the server and restart JupyterLab. Install a Python server, such as `python-lsp-server`, in the env of JupyterLab.

- JavaScript/TypeScript: `npm install -g typescript-language-server typescript`
- Bash: `npm install -g bash-language-server`
- Pyright instead of `ty`: `npm install -g pyright`
- R, YAML and more: https://jupyterlab-lsp.readthedocs.io/en/latest/Language%20Servers.html

### Register a server that jupyter-lsp does not know

**Surface:** server config drop-in
**File:** `jupyter_server_config.d/99-<name>-lsp.json`

```json
{
  "LanguageServerManager": {
    "language_servers": {
      "<name>": {
        "version": 2,
        "argv": ["<binary>", "<argument>"],
        "languages": ["<language>"],
        "mime_types": ["<mime type>"],
        "display_name": "<name>"
      }
    }
  }
}
```

The binary must be on the `$PATH` of the Jupyter server, or `argv` must start with its absolute path.

---

## Keyboard shortcuts

### Add a shortcut

**Surface:** user setting
**File:** `lab/user-settings/@jupyterlab/shortcuts-extension/shortcuts.jupyterlab-settings`

```json
{
  "shortcuts": [
    {
      "command": "terminal:create-new",
      "keys": ["Alt T"],
      "selector": "body"
    }
  ]
}
```

A user shortcut replaces the shipped one with the same keys and selector. An override file does not: JupyterLab can keep the shipped shortcut, and the file replaces the `shortcuts` list that xtralab ships.

A focused terminal keeps `Ctrl`, `Alt` and `Ctrl Alt` with a letter, and the function keys. `Ctrl Shift <letter>` works there, if the browser does not use it.

Command IDs: open `Settings → Settings Editor → JSON Settings Editor → Keyboard Shortcuts`. The system defaults list all command IDs, then the `command`, `keys` and `selector` of each shipped shortcut. Without a browser, grep `jupyter.lab.shortcuts` in the schema files (`share/jupyter/lab/schemas/`, `share/jupyter/labextensions/`) for the shipped shortcuts. For all command IDs, grep the JS files, for example `grep -rhoE '"terminal:[a-z-]+"' share/jupyter/lab/static share/jupyter/labextensions | sort -u`.

### Disable a shipped shortcut

Same file. Add an entry with `"disabled": true` and the exact `keys` and `selector` of the shipped shortcut. The same keys can have more than one shipped shortcut: disable each one. The settings do not list three shortcuts of xtralab, and `disabled` has no effect on them: `Accel K` and `Accel Shift F` (selector `body`), and `Accel .` (selectors `.jp-FileEditor` and `.jp-Notebook`). To stop one of them, add an entry with its `keys` and `selector` and `"command": "none"`. For `Shift Enter` in a notebook (the second entry also stops it in the text editor, where it runs the line in an attached console):

```json
{
  "shortcuts": [
    {
      "command": "notebook:run-cell-and-select-next",
      "keys": ["Shift Enter"],
      "selector": ".jp-Notebook.jp-mod-editMode",
      "disabled": true
    },
    {
      "command": "runmenu:run",
      "keys": ["Shift Enter"],
      "selector": "[data-jp-code-runner]",
      "disabled": true
    }
  ]
}
```

---

## Quiet-launch / "make it minimal"

xtralab already does this (`page_config.d/00-xtralab.json`). For vanilla JupyterLab:

**File:** `labconfig/page_config.d/99-quiet.json`

```json
{
  "disabledExtensions": {
    "@jupyterlab/application-extension:logo": true,
    "@jupyterlab/apputils-extension:announcements": true,
    "@jupyterlab/apputils-extension:running-sessions-status": true,
    "@jupyterlab/extensionmanager-extension:plugin": true,
    "@jupyterlab/toc-extension:tracker": true,
    "@jupyterlab/notebook-extension:tools": true,
    "@jupyterlab/notebook-extension:update-raw-mimetype": true,
    "@jupyterlab/metadataform-extension:metadataforms": true,
    "@jupyterlab/debugger-extension": true,
    "@jupyterlab/application-extension:property-inspector": true
  }
}
```

---

## xtralab agents and editors

The recipes of this section use one file. Put all agents in one `agents` list, and all editors in one `editors` list.

**Surface:** user setting
**File:** `lab/user-settings/jupyterlab-coding-agents/agent-registry.jupyterlab-settings`

### Hide a built-in agent card (e.g. Kiro)

```json5
{ agents: [{ id: 'kiro', enabled: false }] }
```

### Point Claude at a shell alias

```json5
{ agents: [{ id: 'claude', command: 'cl' }] }
```

A built-in agent with your `command` stays visible when the command is not on PATH (an alias). Set `requireAvailable: false` for an alias with the name `claude`, and for a new agent whose command is an alias or has arguments.

### Add a new agent card (Aider)

```json5
{
  agents: [{ id: 'aider', label: 'Aider', command: 'aider' }]
}
```

`promptArgs: []` → prompt becomes a positional arg. `["--prompt"]` → flagged. `null`, or no `promptArgs` for a new agent → opt out of prompt-from-launcher. Check the CLI of the agent first: Aider reads a positional arg as a file name, so this card opts out. The card shows only if `aider` is on the `$PATH` of the server; refresh the page after you install it.

### Add a new editor tile (Helix)

```json5
{
  editors: [
    {
      id: 'helix',
      label: 'Helix',
      command: 'hx',
      rank: -1
    }
  ]
}
```

For an own icon, add `iconSvg` with a complete SVG. Without `xmlns="http://www.w3.org/2000/svg"`, the whole launcher is empty. The launcher shows one editor tile: the first available by `rank`.
