"""
Keep the settings of xtralab 0.18.0 and older.

These versions had one extension, and the ids of its plugins, commands and
widgets started with ``xtralab``. The settings files, the disabled plugins, the
shortcuts, the sidebar layout and the workspaces contain these ids.
"""

from __future__ import annotations

import json
import os
import re
import shutil
from collections.abc import Callable, Iterable
from contextlib import suppress
from logging import Logger
from pathlib import Path
from tempfile import TemporaryDirectory, TemporaryFile
from typing import Any

from jupyter_core.paths import jupyter_config_dir, jupyter_config_path
from jupyterlab_server.config import get_static_page_config

Config = dict[str, Any]

_PLUGINS = {
    "jupyterlab-agent-launcher": ["launcher"],
    "jupyterlab-agent-terminals": ["terminal-notifications", "terminals"],
    "jupyterlab-ask-agent": ["ask-agent"],
    "jupyterlab-code-walkthrough": ["highlight", "show-output", "walkthrough"],
    "jupyterlab-coding-agents": ["agent-sessions", "editor-registry"],
    "jupyterlab-editor-breadcrumbs": ["editor-breadcrumbs"],
    "jupyterlab-file-tree-browser": [
        "file-browser",
        "file-browser-download",
        "file-type-icons",
    ],
    "jupyterlab-indent-detection": ["editor-indent"],
    "jupyterlab-omnibox": ["command-bar", "omnibox"],
    "jupyterlab-rich-git-diff": [
        "git-diff-command",
        "git-diff-preferences",
        "git-diff-providers",
    ],
    "xtralab-layout": ["custom-panel", "menu-bar", "menus", "sidebar", "top-bar"],
}

PLUGIN_IDS = {
    f"xtralab:{plugin}": f"{package}:{plugin}"
    for package, plugins in _PLUGINS.items()
    for plugin in plugins
}

# The agents and the editors were settings of the launcher.
SETTINGS_IDS = {
    **PLUGIN_IDS,
    "xtralab:launcher": "jupyterlab-coding-agents:agent-registry",
}

# A rule for the whole extension, or for its launcher, applies to all of these.
RULE_IDS = [
    *(("xtralab", package) for package in _PLUGINS),
    *PLUGIN_IDS.items(),
    ("xtralab:launcher", SETTINGS_IDS["xtralab:launcher"]),
]

_COMMANDS = {
    "jupyterlab-code-walkthrough": ["clear-highlights", "highlight-lines"],
    "jupyterlab-file-tree-browser": [
        "collapse-all",
        "copy",
        "copy-download-link",
        "copy-path",
        "copy-shareable-link",
        "create-new-directory",
        "create-new-file",
        "create-new-notebook",
        "cut",
        "delete",
        "download",
        "duplicate",
        "new-launcher",
        "open",
        "open-browser-tab",
        "open-git-diff",
        "open-in-terminal",
        "paste",
        "refresh",
        "rename",
        "reveal-in-file-tree",
        "reveal-path",
        "shutdown-kernel",
        "toggle-file-filter",
        "toggle-hidden-files",
        "upload",
    ],
    "xtralab-layout": [
        "open-main-menu",
        "toggle-default-filebrowser",
        "toggle-file-browser",
        "toggle-git-panel",
        "toggle-menu-bar",
        "toggle-running-sessions",
        "toggle-search-replace",
        "toggle-terminals",
    ],
}

# The labextension reads these ids from the page config. An id that ends with a
# separator is the start of other ids.
OLD_IDS = {
    "plugins": SETTINGS_IDS,
    "commands": {
        **{
            f"xtralab:{command}": f"{package}:{command}"
            for package, commands in _COMMANDS.items()
            for command in commands
        },
        "xtralab:ask-agent": "jupyterlab-ask-agent:open",
        "xtralab:ask-agent-queue": "jupyterlab-ask-agent:show-queue",
        "xtralab:git:open-diff": "jupyterlab-rich-git-diff:open-diff",
        "xtralab:git:pin-diff": "jupyterlab-rich-git-diff:pin-diff",
        "xtralab:omnibox:open": "jupyterlab-omnibox:open",
        "xtralab:show": "jupyterlab-code-walkthrough:show-output",
        "xtralab:start-agent:": "jupyterlab-coding-agents:start:",
        "xtralab:walkthrough": "jupyterlab-code-walkthrough:add-step",
    },
    "others": {
        # The widgets
        "xtralab-ask-agent-queue": "jupyterlab-ask-agent-queue",
        "xtralab-file-tree-section": "jupyterlab-file-tree-browser-section",
        "xtralab-running-terminals": "jupyterlab-agent-terminals",
        "xtralab-terminals-section": "jupyterlab-agent-terminals-section",
        "xtralab:file-browser": "jupyterlab-file-tree-browser",
        "xtralab:terminals": "jupyterlab-agent-terminals",
        # The state
        "xtralab:ask-agent:": "jupyterlab-ask-agent:",
        "xtralab:file-browser:": "jupyterlab-file-tree-browser:",
        "xtralab:git-diff:": "jupyterlab-rich-git-diff:",
        "xtralab:omnibox:recents": "jupyterlab-omnibox:recents",
    },
    # Only the settings have these ids. A folder in a workspace can have the
    # same name as a widget.
    "settings": {
        "jp-contextmenu-xtralab-open-with": "jp-contextmenu-file-tree-browser-open-with",
        "xtralab-command-bar": "jupyterlab-omnibox-command-bar",
        "xtralab-show-": "jupyterlab-code-walkthrough-output-",
        "xtralab-walkthrough": "jupyterlab-code-walkthrough",
        "xtralab:agent-": "jupyterlab-coding-agents:agent-",
        "xtralab:editor-": "jupyterlab-coding-agents:editor-",
    },
}

_IDS = {old: new for ids in OLD_IDS.values() for old, new in ids.items()}

_ID = "|".join(
    re.escape(old) if old.endswith((":", "-")) else f"{re.escape(old)}(?=[\"'])"
    for old in _IDS
)


def _rename_ids(text: str) -> str:
    """
    Rename the old ids in the strings of settings, which are JSON5.
    """
    text = re.sub(f"(?<=[\"'])(?:{_ID})", lambda match: _IDS[match[0]], text)
    # The class of the file browser, in the selectors of shortcuts and menu items.
    return text.replace("jp-xtralab-FileBrowser", "jp-FileTreeBrowser")


def _settings_file(settings_dir: Path, plugin_id: str) -> Path:
    package, plugin = plugin_id.split(":")
    return settings_dir / package / f"{plugin}.jupyterlab-settings"


def _copy_access(source: Path, target: Path) -> None:
    """
    Copy the mode, and also the owner when root starts the server.
    """
    if hasattr(os, "chown"):
        owner = source.stat()
        with suppress(OSError):
            os.chown(target, owner.st_uid, owner.st_gid)
    shutil.copystat(source, target)


def _copy_file(source: Path, target: Path) -> None:
    """
    Copy a file in one step, so that an error leaves no incomplete copy.
    """
    if not target.parent.exists():
        target.parent.mkdir(exist_ok=True)
        _copy_access(source.parent, target.parent)
    with TemporaryDirectory(dir=target.parent) as folder:
        new = Path(shutil.copy(source, folder))
        _copy_access(source, new)
        new.replace(target)


def _write_file(path: Path, data: bytes) -> None:
    """
    Write in the existing file, as JupyterLab does, to keep its owner and mode.
    """
    path = path.resolve()
    path.parent.mkdir(parents=True, exist_ok=True)
    # This fails on a full disk, before the file changes.
    with TemporaryFile(dir=path.parent) as file:
        file.write(data)
    with path.open("r+b" if path.exists() else "wb") as file:
        file.write(data)
        file.truncate()


def _copy_settings(settings_dir: Path, log: Logger) -> None:
    """
    Copy each settings file to its new id, unless the new one exists.
    """
    for old_id, new_id in SETTINGS_IDS.items():
        old = _settings_file(settings_dir, old_id)
        new = _settings_file(settings_dir, new_id)
        try:
            if new.exists() or not old.is_file():
                continue
            _copy_file(old, new)
            log.info("Copied the settings of %s to %s", old_id, new_id)
        except OSError as error:
            log.warning("Could not copy the settings of %s: %s", old_id, error)


def _config_files(folder: Path, name: str) -> list[Path]:
    """
    Find the JSON files that JupyterLab merges into one configuration.
    """
    return [*folder.glob(f"{name}.json"), *folder.glob(f"{name}.d/*.json")]


def _change_file(path: Path, change: Callable[[str], str], log: Logger) -> None:
    """
    Write the new ids in a file, or leave the file as it is.
    """
    try:
        text = path.read_bytes().decode() if path.exists() else ""
        changed = change(text)
        if changed != text:
            _write_file(path, changed.encode())
            log.info("Changed the ids of xtralab in %s", path)
    except Exception as error:
        log.warning("Could not change the ids of xtralab in %s: %s", path, error)


def _change_config(path: Path, change: Callable[[Config], Config], log: Logger) -> None:
    """
    Write the new ids in a JSON file, or leave the file as it is.
    """

    def change_text(text: str) -> str:
        config = json.loads(text or "{}")
        changed = change(config)
        if changed == config:
            return text
        return json.dumps(changed, indent=2, ensure_ascii=False) + "\n"

    _change_file(path, change_text, log)


def _new_ids(values: Config, ids: Iterable[tuple[str, str]]) -> Config:
    """
    Get the values of the old ids, under the new ids.
    """
    return {new: values[old] for old, new in ids if old in values}


def new_default_settings(defaults: Config) -> Config:
    """
    Add the settings of the new plugin ids, and rename the ids in the settings.
    """
    renamed = {
        plugin: json.loads(_rename_ids(json.dumps(settings)))
        for plugin, settings in defaults.items()
    }
    return {**_new_ids(renamed, SETTINGS_IDS.items()), **renamed}


def _migrate_rules(key: str, files: Iterable[Path], log: Logger) -> None:
    """
    Add the new ids to the rules that disable or lock the plugins.
    """
    known = get_static_page_config(level="all").get(key, {})
    # A rule for a new id wins, also when it is in a different file.
    ids = [(old, new) for old, new in RULE_IDS if new not in known]

    def add_ids(config: Config) -> Config:
        rules = config.get(key) or {}
        # The file in the application folder can have a list.
        if isinstance(rules, list):
            rules = dict.fromkeys(rules, True)
        new_rules = _new_ids(rules, ids)
        return {**config, key: {**rules, **new_rules}} if new_rules else config

    for path in files:
        _change_config(path, add_ids, log)

    merged = get_static_page_config(level="all").get(key, {})
    missing = {
        new: merged.get(old, False)
        for old, new in ids
        if merged.get(new, False) != merged.get(old, False)
    }
    if missing:
        # An administrator owns a file, so keep its rules for the user. Without an
        # entry in lockedExtensions, JupyterLab locks the disabled plugins.
        path = Path(jupyter_config_dir(), "labconfig", "page_config.json")
        _change_config(
            path,
            lambda config: {
                **config,
                "lockedExtensions": {
                    "xtralab:legacy": False,
                    **(config.get("lockedExtensions") or {}),
                },
                key: {**(config.get(key) or {}), **missing},
            },
            log,
        )


def migrate_config(settings_dir: str, app_settings_dir: str, log: Logger) -> None:
    """
    Use the new ids in the settings and for the disabled plugins.
    """
    app = Path(app_settings_dir)
    defaults = _config_files(app, "overrides")
    page_configs = _config_files(app, "page_config")
    for folder in jupyter_config_path():
        labconfig = Path(folder, "labconfig")
        defaults += _config_files(labconfig, "default_setting_overrides")
        page_configs += _config_files(labconfig, "page_config")

    settings = Path(settings_dir)
    _copy_settings(settings, log)
    for path in defaults:
        _change_config(path, new_default_settings, log)
    _migrate_rules("lockedExtensions", page_configs, log)
    _migrate_rules("disabledExtensions", page_configs, log)
    # An older xtralab can still read the files in the folder `xtralab`.
    for package in ["@*/*", "jupyterlab-*"]:
        for path in settings.glob(f"{package}/*.jupyterlab-settings"):
            _change_file(path, _rename_ids, log)
