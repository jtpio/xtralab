---
name: customize-jupyterlab
description: Use this skill whenever the user wants to change how JupyterLab or xtralab looks or behaves — hide or show sidebar tabs, change the default theme, disable extensions, hide the status bar, move the activity bar, register a language server, tweak CodeMirror or notebook defaults, customize the xtralab launcher or sidebar, change keyboard shortcuts, edit context or menu items, set per-user defaults that survive reinstalls. Also use it when the user wants to _add_ new UI or behavior — a toolbar button, status-bar item, sidebar panel, custom command, menu entry, launcher card, file handler, mime renderer, or any "ad-hoc extension". Use it even when the user does not say "JupyterLab" or "xtralab" explicitly, as long as the context is a Jupyter notebook environment or the xtralab desktop app. Teaches the config surfaces (page_config.d, default_setting_overrides.d, jupyter_server_config.d, lab/user-settings, labextensions) and where to write changes safely.
compatibility: Requires JupyterLab 4+. Works with pip, conda and uv installs, and with the xtralab desktop app (which sets `JUPYTER_CONFIG_DIR` to its own per-app directory).
---

# Customize JupyterLab

JupyterLab does not have one settings file — it has four layered config surfaces, each with its own format and discovery path. This skill maps a user request to the right surface, the right file, and the right location, then writes a small JSON snippet there. For `uvx xtralab`, the desktop app, Docker or JupyterHub, or when a change has no effect, read [references/config-paths.md](references/config-paths.md).

## Golden rules

1. **Never edit package-installed files.** Anything under `<venv>/lib/.../site-packages/...` or _existing_ directories under `<venv>/share/jupyter/...` (kernels, shipped labextensions, shipped schemas) is owned by packages and gets overwritten on reinstall. Two exceptions: (a) `<venv>/etc/jupyter/` is a config dir Jupyter searches, and you may write user snippets there (see rule 2); (b) _adding a new sub-directory_ under `<venv>/share/jupyter/labextensions/<your-name>/` is the intended install location for a federated labextension (see [references/adhoc-extensions.md](references/adhoc-extensions.md)).
2. **Pick the right config dir, by priority.** Run `jupyter --paths` with the `jupyter` of the env that JupyterLab runs from (often not on the PATH: `.venv/bin/jupyter --paths`), and look at the **config** section. A different `jupyter`, for example the one of a project `.venv` with only a kernel, gives the wrong dirs without a warning: `jupyter lab --version` must work with it. Treat that list as authoritative: when two dirs set the same key, the first dir in the list wins, whatever the file names. Then write to the first non-system writable config dir whose scope matches the request:
   1. **The `etc/jupyter/` of that env** (`<venv>/etc/jupyter/`, `$CONDA_PREFIX/etc/jupyter/`, or whatever `sys.prefix/etc/jupyter` resolves to) — **preferred when it is a normal project venv or conda env**. Scopes the customization to this project/env, travels with it, and is what users typically want when they're working inside a venv. Caveat: rebuilding the env (`rm -rf .venv && uv sync`, `conda env remove`) wipes it. Tell the user this when you write here.
   2. **The user-config entry from `jupyter --paths`** — usually `~/.jupyter/`, but `JUPYTER_CONFIG_DIR` replaces this slot when it is set (the `xtralab` command, the xtralab desktop app, JupyterHub spawners, some Docker images). Use this when the env is not a project env (system Python, `uvx`, `uv tool`, the bundled runtime of the desktop app), or when the user wants the change to apply broadly. Caveat: in a virtual environment (also the one of `uvx xtralab` or `uv tool install xtralab`) and in an active conda env, this dir comes _after_ the env's `etc/jupyter/`, so it cannot change a key that the env sets, for example in the shipped `00-xtralab.json`. For such a setting, use `lab/user-settings/` in this dir. To re-enable a plugin that xtralab disables, write in the env's `etc/jupyter/`; with `uvx` or `uv tool`, write here and start with `JUPYTER_PREFER_ENV_PATH=0`, because an update can delete the files in the env.
   3. Never write to `/usr/local/etc/jupyter/` or `/etc/jupyter/` without explicit user/admin intent — those are system-wide.

   If you are unsure which of (1) and (2) the user wants, default to the env path when JupyterLab runs from a normal project env, and mention the trade-off in your reply. For the xtralab desktop app, write to its `JUPYTER_CONFIG_DIR` path, not the bundled runtime's `etc/jupyter/`.

3. **One concern per snippet file.** Prefer creating a new file like `99-user-theme.json` next to existing files rather than editing a shipped `00-xtralab.json` or `00-ajlab.json`. JupyterLab merges all `*.json` files in a `*.d/` directory; lexical order breaks ties, so `99-` wins over `00-` in the same dir. It does not win over a dir that comes first in `jupyter --paths`, or over `labconfig/page_config.json`, which `jupyter labextension enable`/`disable` and the Plugin Manager write.
4. **Validate JSON before saving.** The server skips a malformed file in a `.d/` directory (a comment makes it malformed, too), with only a warning in its log. A malformed file in `lab/user-settings/` is worse: JupyterLab shows an empty page.
5. **Refresh the page or restart JupyterLab** after writing. `page_config.d/` and `lab/user-settings/` need only a page refresh (in the xtralab desktop app: `View → Reload`). `default_setting_overrides.d/` and `jupyter_server_config.d/` need a server restart (desktop app: quit and relaunch; after `uvx xtralab open`: `uvx xtralab stop <folder>`, then `open` again, because `open` alone reuses the old server), which also stops the kernels and the terminals, with the agents in them.

## The four config surfaces

| Surface                       | Path pattern (under a config dir)                                             | Use for                                                                                                                                                                                                              |
| ----------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Page config**               | `labconfig/page_config.d/*.json`                                              | Disable or re-enable extensions, set page-level flags (`notebookStartsKernel`, `quitButton`, etc.)                                                                                                                   |
| **Default setting overrides** | `labconfig/default_setting_overrides.d/*.json`                                | Change the default value of _any_ JupyterLab plugin setting (theme, shell layout, codemirror, completer, git, terminal, …). User settings still win over this.                                                       |
| **Jupyter server config**     | `jupyter_server_config.d/*.json` (plus the larger `jupyter_server_config.py`) | Enable a server extension, register a language server for `jupyterlab-lsp`. Set all other server traits in `jupyter_server_config.py`: the `.d/` files ignore them                                                   |
| **User settings**             | `lab/user-settings/<package>/<plugin>.jupyterlab-settings`                    | Per-user settings of the plugin `<package>:<plugin>`; highest priority. Read only from the user-config dir, not from an env's `etc/jupyter/`. Written by the in-app Settings Editor but you can drop files here too. |

A user request usually maps to _one_ of these. If you are not sure, default to **setting overrides** for visible JupyterLab behavior and **page config** for hiding extensions entirely. See [references/recipes.md](references/recipes.md) for the mapping per request type.

## When customization needs code: ad-hoc labextensions

The four config surfaces above can only reshape what JupyterLab already exposes. To **add** new behavior — a custom command (with its button or menu entry), a status-bar item, a sidebar panel, a file handler, a mime renderer — you have to ship a labextension.

This is a fifth surface, and it does not need a full TypeScript / pip-package setup. A labextension is a directory under `<prefix>/share/jupyter/labextensions/<name>/` containing a `package.json` and a JS file that registers a webpack-module-federation container on `window._JUPYTERLAB[<name>]`. JupyterLab discovers it at each page load and loads it like any other federated extension. For the common case (consuming only packages JupyterLab already ships — anything in `@jupyterlab/*` or `@lumino/*`), you can hand-write the container in plain JS — no build, no `node_modules`.

**Decide config vs. extension:** a toolbar button or a menu entry for a command that exists is config: see [references/recipes.md](references/recipes.md). Behavior that does not exist yet is an extension: read [references/adhoc-extensions.md](references/adhoc-extensions.md) before you write it.

## Workflow

For every customization request:

1. **Locate the writable config dir** (rule 2).
2. **Decide the surface.** Look up the recipe in [references/recipes.md](references/recipes.md). If there is no recipe and the request is "hide thing X from the UI", grep [references/known-plugin-ids.md](references/known-plugin-ids.md) for X and disable the plugin.
3. **Read the existing file in that surface, if any.** If you are about to overwrite a shipped file, stop and write a new `99-*.json` instead.
4. **Write the smallest JSON snippet that does the job.** Do not copy adjacent settings you are not changing.
5. **Tell the user how to apply and verify the change** (see [Verify after writing](#verify-after-writing)).

## xtralab-specific knobs

If the user is on xtralab (not vanilla JupyterLab), some requests have a dedicated setting that is friendlier than disabling plugins. The full settings UI is at `Settings → Settings Editor`, in entries such as `Coding Agents`, `File Tree Browser` and `xtralab sidebar`:

- **Sidebar tab visibility** (terminals, xtralab file browser, git, default file browser, running sessions, search and replace): `xtralab-layout:sidebar` settings — `showTerminals`, `showFileBrowser`, `showGitPanel`, `showDefaultFileBrowser`, `showRunningSessions`, `showSearchReplace`. xtralab ships `showDefaultFileBrowser` and `showRunningSessions` as `false`. Prefer this over `page_config.disabledExtensions` because it preserves discoverability via the View menu.
- **Agents and editors** (launcher, terminals panel, omnibox, ask-agent): `jupyterlab-coding-agents:agent-registry` — `agents[]` and `editors[]` arrays merge with built-ins by `id`. See https://jtpio.github.io/xtralab/customize/launcher/ for the schema; set `enabled: false` to hide a default agent, or add a new entry to introduce one.
- **File browser**: `jupyterlab-file-tree-browser:file-browser` settings — `showHiddenFiles` and `toolbar` (disable a button by name: `new-launcher`, `new-directory`, `uploader`, `refresh`, `collapse-all`, `toggle-file-filter`). Its context menu items and shortcuts are in `share/jupyter/labextensions/jupyterlab-file-tree-browser/schemas/jupyterlab-file-tree-browser/file-browser.json`; override them with the standard context menu and shortcut settings (`F2` always renames, also when its shortcut is disabled). Disable the `jupyterlab-file-tree-browser:file-browser-download` plugin to remove **Download** and **Copy Download Link**.

Write xtralab-specific overrides to the config dir of rule 2 as `labconfig/default_setting_overrides.d/99-xtralab-user.json`, or to the user-config dir as a `lab/user-settings/<package>/<name>.jupyterlab-settings` file. The second one also works for a value that xtralab ships, such as `showRunningSessions`, in every environment.

## When to ask vs. when to act

- **Act directly** for unambiguous requests with a clear recipe (hide status bar, change theme to dark, disable announcements).
- **Confirm** when the request affects multiple surfaces (e.g. "make JupyterLab minimal") — list the changes you would make first, then write on approval.
- **Stop and ask** if `jupyter --paths` shows no writable user dir, or if the user appears to be in a Docker/JupyterHub setup where the right path is image-specific.

## Gotchas

These are JupyterLab-specific traps that an agent will fall into without warning:

- **The xtralab desktop app and the `xtralab` command do not read `~/.jupyter/`.** Both set `JUPYTER_CONFIG_DIR` to the xtralab directory (`~/Library/Application Support/xtralab/jupyter/config/` on macOS, `~/.config/xtralab/jupyter/config/` on Linux). Writing to `~/.jupyter/` has no effect on them — always confirm with `jupyter --paths` in a terminal of the running app, or with `xtralab paths`.
- **User-settings filenames split the plugin ID on `:`.** Plugin ID `xtralab-layout:sidebar` lives at `lab/user-settings/xtralab-layout/sidebar.jupyterlab-settings`, _not_ `lab/user-settings/xtralab-layout:sidebar.jupyterlab-settings`. The directory is the part before the colon; the filename is the part after, with extension `.jupyterlab-settings`.
- **`disabledExtensions: { "<id>": false }` re-enables a plugin that a lower-priority file disabled.** Omitting the entry is not the same as setting it to `false` — to bring back the debugger that xtralab's `00-xtralab.json` disables, write `"@jupyterlab/debugger-extension:main": false` in `labconfig/page_config.d/99-user.json` of the first config dir of `jupyter --paths`. Use the exact ID of the other file: `false` for the package name has no effect. `jupyter labextension enable <plugin-id>` does the same (in the desktop app, add `--level=user`).
- **Three priority layers can silently hide your change.** From highest to lowest: a `lab/user-settings/...jupyterlab-settings` file, then `default_setting_overrides.d/*.json` (the first dir of `jupyter --paths` wins; in one dir, the lexically last file), then the plugin's schema default. And `page_config.d/`'s `disabledExtensions` short-circuits all of this — a disabled plugin ignores every setting. If a change "doesn't apply", check each layer in that order.
- **Menu and shortcut overrides merge with shipped items, they don't replace them.** Override `menus` of `@jupyterlab/mainmenu-extension:plugin`, `contextMenu` of `@jupyterlab/application-extension:context-menu`, or `shortcuts` of `@jupyterlab/shortcuts-extension:shortcuts`; the schema keys `jupyter.lab.menus` and `jupyter.lab.shortcuts` have no effect in an override. To remove a menu, use `{ "id": "...", "disabled": true }`, not omission. To remove one entry, use `{ "command": "...", "disabled": true }` in the `items` of its menu (for the context menu: directly in the `contextMenu` list), with the `args`, the `selector` (context menu) and the parent `submenu` that the entry has in `jupyter.lab.menus` of its schema file: without them, it has no effect. An `id` in `items` makes the whole main menu disappear. A shortcut needs its `keys` and `selector`, too: without them, all shortcuts stop.
- **Two override files do not merge their lists.** Only one of two files with the same list (`menus`, `shortcuts`) has an effect, so put all changes of one list in one file. xtralab ships a `shortcuts` list: add shortcuts in `lab/user-settings/` instead.
- **LSP servers must be on `$PATH` for the Jupyter Server process, or `argv` must start with an absolute path.** The `$PATH` of the server can differ from the one of the user's shell. When JupyterLab starts without an activated env (`.venv/bin/jupyter lab`, `uv tool install xtralab`), xtralab's own `ty` is not found either: activate the env, use `uvx xtralab`, or set an absolute `argv` for `ty` in a `zz-lsp.json` next to the shipped `xtralab-lsp.json`.
- **`jupyter labextension list` shows package names, and IDs only of disabled plugins.** For the ID of a plugin, see [references/known-plugin-ids.md](references/known-plugin-ids.md#finding-the-right-id).

## Verify after writing

After every change, tell the user to:

1. Refresh the page, or restart JupyterLab (see rule 5): `Ctrl-C` twice and rerun the same command (`jupyter lab` or `xtralab`), or quit + relaunch the desktop app.
2. Open `Settings → Settings Editor → Plugin Manager` to confirm the expected plugin appears disabled / enabled.
3. For settings changes: open `Settings → Settings Editor → <plugin name>` — a default set via `default_setting_overrides.d/` shows as the value of the setting; a value that the user changed has a colored marker and the text `Default: …`.
4. For LSP changes: open a file matching the registered language and select the language server item in the status bar: it lists the server and shows `Fully initialized`.

If the change does not appear, walk the [three priority layers](#gotchas) before re-editing the file.

## Discovery quick reference

```bash
# Where do configs live?
jupyter --paths
# (no `jupyter` on the PATH: `.venv/bin/jupyter --paths`; `uvx xtralab paths` or `xtralab paths`
# prints <env>/share/jupyter/lab and <user-config>/lab/user-settings: use <env>/bin/jupyter below)

# Which lab extensions are installed (and disabled)?
jupyter labextension list

# Which server extensions are enabled?
jupyter server extension list

# Which language servers does jupyterlab-lsp know about?
# (use the Python of the JupyterLab env)
python -c "from jupyter_lsp import LanguageServerManager as M; m = M(); m.init_language_servers(); print(*m.language_servers, sep='\n')"
```

## Upstream documentation

- JupyterLab directories (config tree, `page_config.json`, `overrides.json`): https://jupyterlab.readthedocs.io/en/latest/user/directories.html#labconfig-directories
- Default-setting overrides format: https://jupyterlab.readthedocs.io/en/latest/user/directories.html#overrides-json
- Enabling and disabling extensions (priority order, `disabledExtensions`): https://jupyterlab.readthedocs.io/en/latest/user/extensions.html
- Jupyter Server configuration (config files, order of the config dirs): https://jupyter-server.readthedocs.io/en/latest/users/configuration.html
- Drop-in `jupyter_server_config.d/` files of server extensions: https://jupyter-server.readthedocs.io/en/latest/developers/extensions.html#distributing-a-server-extension
- jupyterlab-lsp language server configuration: https://jupyterlab-lsp.readthedocs.io/en/latest/Configuring.html
- xtralab sidebar settings: https://jtpio.github.io/xtralab/features/defaults/#sidebar-tabs
