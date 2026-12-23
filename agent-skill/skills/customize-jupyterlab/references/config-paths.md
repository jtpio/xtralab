# Config paths

The config dirs of rule 2 of [SKILL.md](../SKILL.md): where they are, and what is in them.

## The four directories `jupyter --paths` lists

```
config:
    <env-config>      ← e.g. .venv/etc/jupyter  — project/env-scoped
    <user-config>     ← e.g. ~/.jupyter or JUPYTER_CONFIG_DIR
    <system-config>   ← /usr/local/etc/jupyter  — system-wide (admin)
    <etc-config>      ← /etc/jupyter            — system-wide (distro)
data:
    <env-data>        ← e.g. .venv/share/jupyter
    <user-data>       ← e.g. ~/Library/Jupyter (macOS) or ~/.local/share/jupyter (Linux)
    <system-data>
    <etc-data>
runtime:
    <user-runtime>
```

When two directories set the same key, the one that comes first in the list wins, whatever the file names. The order above is the one of a virtual environment or an active conda env. With system Python, conda `base`, and the xtralab desktop app, `<user-config>` comes before `<env-config>`. The environment variable `JUPYTER_PREFER_ENV_PATH=0` also puts it first.

For UI customization, only **config** matters; **data** holds the kernels and the labextensions.

## Which path to use

Rule 2 of [SKILL.md](../SKILL.md) gives the priority. For each environment:

| Environment                                 | Default writable config dir                                             | Fallback / alternative                                                                                                                              |
| ------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| pip install, system Python (no venv active) | `~/.jupyter/`; with the `xtralab` command, the xtralab user-config dir  | —                                                                                                                                                   |
| pip install, virtualenv active              | `<venv>/etc/jupyter/` (per-env, project-scoped)                         | `<user-config>` if the user wants the change for _every_ env                                                                                        |
| `conda env` active                          | `$CONDA_PREFIX/etc/jupyter/` (per-env)                                  | `<user-config>` (per-user)                                                                                                                          |
| `uvx xtralab`, `uv tool install xtralab`    | the xtralab user-config dir (same path as the desktop app)              | For a key that the env sets: `lab/user-settings/` (a setting), or start with `JUPYTER_PREFER_ENV_PATH=0`. An update can delete files in the uv env. |
| xtralab desktop app (macOS)                 | `~/Library/Application Support/xtralab/jupyter/config/`                 | Set by the Electron shell via `JUPYTER_CONFIG_DIR`.                                                                                                 |
| xtralab desktop app (Linux)                 | `~/.config/xtralab/jupyter/config/`                                     | Same mechanism.                                                                                                                                     |
| Docker (JupyterStack, etc.)                 | depends on the image; check `jupyter --paths` from inside the container | Often a baked-in path like `/etc/jupyter/`.                                                                                                         |
| JupyterHub / managed deploy                 | depends on the deployment; use the writable user-config entry if shown  | Ask the operator before writing system config.                                                                                                      |

## What lives in each config directory

A populated config directory looks like this:

```
~/.jupyter/                                  ← user-config root
├── jupyter_server_config.py                 ← imperative Python config (optional)
├── jupyter_server_config.d/                 ← drop-in server extension snippets
│   ├── jupyterlab.json
│   └── ...
├── jupyter_notebook_config.py               ← legacy classic Notebook config (rarely needed)
└── labconfig/
    ├── page_config.json                     ← written by `jupyter labextension enable`/`disable` and the Plugin Manager; wins over page_config.d/
    ├── page_config.d/                       ← drop-in JupyterLab page-config snippets
    │   └── *.json
    ├── default_setting_overrides.d/         ← drop-in default-settings overrides
    │   └── *.json
    └── default_setting_overrides.json       ← single-file default-setting overrides
```

And the live user-settings tree:

```
<user-config>/lab/user-settings/             ← per-user overrides (highest priority)
└── @jupyterlab/
    └── apputils-extension/
        └── themes.jupyterlab-settings       ← e.g. selected theme
```

## File-format quick reference

### `page_config.d/*.json`

```json
{
  "disabledExtensions": {
    "@jupyterlab/apputils-extension:announcements": true,
    "@jupyterlab/extensionmanager-extension:plugin": true
  }
}
```

Keys also allowed at top level (less common): `notebookStartsKernel`, `quitButton`, `copyAbsolutePath`. In `disabledExtensions`, `true` disables a plugin; `false` re-enables one previously disabled by a lower-priority file.

### `default_setting_overrides.d/*.json`

```json
{
  "@jupyterlab/apputils-extension:themes": {
    "theme": "JupyterLab Dark"
  },
  "@jupyterlab/codemirror-extension:plugin": {
    "defaultConfig": { "highlightActiveLine": true }
  }
}
```

Keys are JupyterLab plugin IDs. Values match each plugin's `schema/*.json`. These set the default value seen if the user has not written their own setting; the Settings Editor still lets the user override.

### `jupyter_server_config.d/*.json`

The server reads only `ServerApp.jpserver_extensions` and `LanguageServerManager.language_servers` from these files. Set all other traits in `jupyter_server_config.py`. The shipped files have no number and sort after `99-*`: to change a language server that they register, use a name such as `zz-lsp.json`.

For enabling a server extension:

```json
{ "ServerApp": { "jpserver_extensions": { "my_ext": true } } }
```

For registering a language server, see [recipes.md](recipes.md#language-servers-jupyterlab-lsp).

### `lab/user-settings/<plugin-id-prefix>/<plugin-name>.jupyterlab-settings`

Free-form JSON5 (supports `//` comments):

```json5
{
  // @jupyterlab/apputils-extension:themes
  theme: 'Cursor Dark'
}
```

Path: `<plugin-id>` is split on `:` into directory + filename. For `@jupyterlab/apputils-extension:themes`:

- directory: `@jupyterlab/apputils-extension/`
- file: `themes.jupyterlab-settings`

## xtralab desktop app

The Electron shell (`desktop/src/main.ts`) sets these env vars before launching the supervised Jupyter Server:

```
JUPYTER_CONFIG_DIR  = <Electron userData>/jupyter/config
JUPYTER_DATA_DIR    = <Electron userData>/jupyter/data
JUPYTER_RUNTIME_DIR = <Electron userData>/jupyter/runtime
```

`<Electron userData>` is:

- macOS: `~/Library/Application Support/xtralab/`
- Linux: `~/.config/xtralab/`
- Windows: `%APPDATA%\xtralab\`

To customize the desktop app, write under `<JUPYTER_CONFIG_DIR>/labconfig/page_config.d/`, `default_setting_overrides.d/`, etc., creating the directories if they do not exist yet. The `etc/jupyter/` of the bundled runtime comes after `JUPYTER_CONFIG_DIR` in `jupyter --paths`, so your files win. It is the _installed_ layer — never write there.

## Diagnosing "my change didn't apply"

1. Re-run `jupyter --paths` to confirm you wrote to a directory that is actually in the search list.
2. Did you restart JupyterLab? Setting overrides and the server config are read at server start. For the page config, a browser refresh is enough.
3. Does a config dir that comes first in `jupyter --paths`, or `labconfig/page_config.json` in the same dir, set the same key? That one wins.
4. Is the JSON valid? The server skips a malformed file and logs `Invalid JSON in <file>, skipping`.
5. For user-settings: check `<user-config>/lab/user-settings/<...>` (`jupyter lab paths` or `xtralab paths` prints it) is not overriding what you set as a default.
6. For the desktop app: did you write under the right `JUPYTER_CONFIG_DIR`? Run `echo $JUPYTER_CONFIG_DIR` in a terminal of the app.
