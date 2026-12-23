"""
Tests for the migration of the settings of xtralab 0.18.0 and older.
"""

from __future__ import annotations

import json
import logging
import os
import resource
from collections.abc import Callable
from pathlib import Path

import pytest
from jupyterlab_server.config import get_static_page_config
from xtralab import legacy

LOG = logging.getLogger(__name__)

DISABLED = "disabledExtensions"
LOCKED = "lockedExtensions"

DOWNLOAD = "xtralab:file-browser-download"
NEW_DOWNLOAD = "jupyterlab-file-tree-browser:file-browser-download"


@pytest.fixture
def config(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> dict[str, Path]:
    """
    An empty config folder for each level.
    """
    levels = {name: tmp_path / name for name in ("system", "sys_prefix", "user")}
    monkeypatch.setenv("JUPYTER_CONFIG_DIR", str(levels["user"]))
    monkeypatch.delenv("JUPYTER_CONFIG_PATH", raising=False)
    for module in ("jupyter_core.paths", "jupyterlab_server.config"):
        monkeypatch.setattr(
            f"{module}.SYSTEM_CONFIG_PATH", [str(levels["system"])], raising=False
        )
    monkeypatch.setattr(
        "jupyter_core.paths.ENV_CONFIG_PATH", [str(levels["sys_prefix"])]
    )
    return levels


def write_rules(folder: Path, rules: dict[str, bool], key: str = DISABLED) -> None:
    path = folder / "labconfig" / "page_config.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({key: rules}))


def migrate(folder: Path) -> None:
    legacy.migrate_config(str(folder), str(folder / "app"), LOG)


def read_rules(level: str = "all", key: str = DISABLED) -> dict[str, bool]:
    return get_static_page_config(level=level).get(key, {})


def write_settings(settings_dir: Path, name: str, text: str) -> Path:
    path = settings_dir / f"{name}.jupyterlab-settings"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)
    return path


def test_settings_are_copied(config: dict[str, Path], tmp_path: Path) -> None:
    text = '{\n  // My agents\n  "agents": []\n}'
    old = write_settings(tmp_path, "xtralab/launcher", text)
    old.chmod(0o600)
    write_settings(tmp_path, "xtralab/sidebar", "{}")

    migrate(tmp_path)

    new = tmp_path / "jupyterlab-coding-agents" / "agent-registry.jupyterlab-settings"
    assert new.read_text() == text
    assert new.stat().st_mode & 0o777 == 0o600
    assert old.read_text() == text
    assert (tmp_path / "xtralab-layout" / "sidebar.jupyterlab-settings").is_file()


def test_newer_settings_stay(config: dict[str, Path], tmp_path: Path) -> None:
    write_settings(tmp_path, "xtralab/omnibox", '{"maxNumberRecents": 1}')
    new = write_settings(tmp_path, "jupyterlab-omnibox/omnibox", "{}")

    migrate(tmp_path)

    assert new.read_text() == "{}"


def test_old_settings_keep_their_ids(config: dict[str, Path], tmp_path: Path) -> None:
    text = '{"toolbar": [{"command": "xtralab:refresh"}]}'
    old = write_settings(tmp_path, "xtralab/file-browser", text)

    migrate(tmp_path)

    package = "jupyterlab-file-tree-browser"
    new = tmp_path / package / "file-browser.jupyterlab-settings"
    assert new.read_text() == text.replace("xtralab", package)
    assert old.read_text() == text


def test_shortcuts(config: dict[str, Path], tmp_path: Path) -> None:
    name = "@jupyterlab/shortcuts-extension/shortcuts"
    text = """{
      // xtralab:rename
      "shortcuts": [
        { command: 'xtralab:start-agent:claude', keys: ['Alt C'], selector: 'body' },
        {
          "command": "xtralab:delete",
          "selector": ".jp-xtralab-FileBrowser-content",
          "disabled": true,
        },
        { "command": "xtralab:activate-search-replace" },
        { "command": "my-xtralab:rename" },
      ],
      "contextMenu": [{ "submenu": { "id": "jp-contextmenu-xtralab-open-with" } }],
      "toolbar": [{ "icon": "xtralab:agent-claude" }]
    }""".replace("\n", "\r\n")
    path = write_settings(tmp_path, name, text)

    migrate(tmp_path)

    for old, new in {
        "'xtralab:start-agent:claude": "'jupyterlab-coding-agents:start:claude",
        '"xtralab:delete': '"jupyterlab-file-tree-browser:delete',
        "jp-xtralab-FileBrowser": "jp-FileTreeBrowser",
        "contextmenu-xtralab-open-with": "contextmenu-file-tree-browser-open-with",
        "xtralab:agent-claude": "jupyterlab-coding-agents:agent-claude",
    }.items():
        assert old in text
        text = text.replace(old, new)
    assert path.read_bytes().decode() == text


def test_no_old_settings(config: dict[str, Path], tmp_path: Path) -> None:
    settings_dir = tmp_path / "settings"

    migrate(settings_dir)

    assert not settings_dir.exists()
    assert not any(folder.exists() for folder in config.values())


@pytest.mark.parametrize(
    "name",
    [
        "app/overrides.json",
        "system/labconfig/default_setting_overrides.json",
        "user/labconfig/default_setting_overrides.d/99-xtralab-user.json",
    ],
)
def test_default_settings(config: dict[str, Path], tmp_path: Path, name: str) -> None:
    old = {
        "xtralab:launcher": {"agents": []},
        "xtralab:sidebar": {"showGitPanel": False},
    }
    path = tmp_path / name
    path.parent.mkdir(parents=True)
    path.write_text(json.dumps({**old, "xtralab-layout:sidebar": {}}))

    migrate(tmp_path)

    assert json.loads(path.read_text()) == {
        **old,
        "xtralab-layout:sidebar": {},
        "jupyterlab-coding-agents:agent-registry": {"agents": []},
    }


def test_ids_in_default_settings(config: dict[str, Path], tmp_path: Path) -> None:
    path = tmp_path / "app" / "overrides.json"
    path.parent.mkdir()
    layout = {"single": {"xtralab:file-browser": {"options": {"rank": 1}}}}
    path.write_text(
        json.dumps(
            {
                "@jupyterlab/application-extension:shell": {"layout": layout},
                "xtralab:terminals": {"showAgentActivity": False},
            }
        )
    )

    migrate(tmp_path)

    layout = {"single": {"jupyterlab-file-tree-browser": {"options": {"rank": 1}}}}
    assert json.loads(path.read_text()) == {
        "@jupyterlab/application-extension:shell": {"layout": layout},
        "xtralab:terminals": {"showAgentActivity": False},
        "jupyterlab-agent-terminals:terminals": {"showAgentActivity": False},
    }


def test_linked_default_settings(config: dict[str, Path], tmp_path: Path) -> None:
    file = tmp_path / "file.json"
    file.write_text('{"xtralab:sidebar": {"title": "Dépôt"}}', encoding="utf-8")
    inode = file.stat().st_ino
    link = tmp_path / "app" / "overrides.json"
    link.parent.mkdir()
    link.symlink_to(file)

    migrate(tmp_path)

    assert link.is_symlink()
    assert file.read_text(encoding="utf-8").count("Dépôt") == 2
    assert file.stat().st_ino == inode


@pytest.mark.parametrize(
    "text", ["{", "[]", "\ufeff{}", r'{"xtralab:sidebar": "\ud800"}']
)
def test_invalid_default_settings(
    config: dict[str, Path],
    tmp_path: Path,
    caplog: pytest.LogCaptureFixture,
    text: str,
) -> None:
    path = tmp_path / "app" / "overrides.json"
    path.parent.mkdir()
    path.write_text(text)
    write_rules(config["user"], {DOWNLOAD: True})

    migrate(tmp_path)

    assert path.read_text() == text
    assert str(path) in caplog.text
    assert read_rules()[NEW_DOWNLOAD] is True


def test_full_disk(config: dict[str, Path], tmp_path: Path) -> None:
    text = '{"xtralab:sidebar": {}}'
    path = tmp_path / "app" / "overrides.json"
    path.parent.mkdir()
    path.write_text(text)
    limit = resource.getrlimit(resource.RLIMIT_FSIZE)

    resource.setrlimit(resource.RLIMIT_FSIZE, (len(text), limit[1]))
    try:
        migrate(tmp_path)
    finally:
        resource.setrlimit(resource.RLIMIT_FSIZE, limit)

    assert path.read_text() == text


@pytest.mark.parametrize(
    "block",
    [
        Path.touch,
        pytest.param(
            lambda path: path.mkdir(mode=0),
            marks=pytest.mark.skipif(os.geteuid() == 0, reason="Root has access"),
        ),
    ],
)
def test_settings_that_cannot_be_copied(
    config: dict[str, Path],
    tmp_path: Path,
    caplog: pytest.LogCaptureFixture,
    block: Callable[[Path], None],
) -> None:
    write_settings(tmp_path, "xtralab/omnibox", "{}")
    write_settings(tmp_path, "xtralab/sidebar", "{}")
    block(tmp_path / "jupyterlab-omnibox")
    write_rules(config["user"], {DOWNLOAD: True})

    migrate(tmp_path)

    assert "xtralab:omnibox" in caplog.text
    assert (tmp_path / "xtralab-layout" / "sidebar.jupyterlab-settings").is_file()
    assert read_rules()[NEW_DOWNLOAD] is True


@pytest.mark.parametrize("key", [DISABLED, LOCKED])
@pytest.mark.parametrize("level", ["system", "sys_prefix", "user"])
def test_rule_for_plugin(
    config: dict[str, Path], tmp_path: Path, level: str, key: str
) -> None:
    write_rules(config[level], {DOWNLOAD: True, "other:plugin": True}, key)

    migrate(tmp_path)

    expected = {DOWNLOAD: True, NEW_DOWNLOAD: True, "other:plugin": True}
    assert read_rules(level, key) == expected
    assert read_rules(key=key) == expected


@pytest.mark.parametrize("old_rules", [[DOWNLOAD], {DOWNLOAD: True}])
def test_rule_of_application(
    config: dict[str, Path], tmp_path: Path, old_rules: list[str] | dict[str, bool]
) -> None:
    path = tmp_path / "app" / "page_config.json"
    path.parent.mkdir()
    path.write_text(json.dumps({DISABLED: old_rules}))

    migrate(tmp_path)

    rules = {DOWNLOAD: True, NEW_DOWNLOAD: True}
    assert json.loads(path.read_text()) == {DISABLED: rules}


def test_disabled_extension(config: dict[str, Path], tmp_path: Path) -> None:
    write_rules(config["user"], {"xtralab": True})

    migrate(tmp_path)

    packages = {new_id.split(":")[0] for new_id in legacy.PLUGIN_IDS.values()}
    assert read_rules() == dict.fromkeys(["xtralab", *packages], True)


def test_disabled_launcher(config: dict[str, Path], tmp_path: Path) -> None:
    write_rules(config["user"], {"xtralab:launcher": True})

    migrate(tmp_path)

    assert read_rules() == {
        "xtralab:launcher": True,
        "jupyterlab-agent-launcher:launcher": True,
        "jupyterlab-coding-agents:agent-registry": True,
    }


def test_new_rule_wins(config: dict[str, Path], tmp_path: Path) -> None:
    write_rules(config["sys_prefix"], {DOWNLOAD: True})
    write_rules(config["user"], {NEW_DOWNLOAD: False})

    migrate(tmp_path)

    assert NEW_DOWNLOAD not in read_rules("sys_prefix")
    assert read_rules()[NEW_DOWNLOAD] is False


def test_config_path(
    config: dict[str, Path], tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    folder = tmp_path / "extra"
    monkeypatch.setenv("JUPYTER_CONFIG_PATH", str(folder))
    write_rules(folder, {DOWNLOAD: True})

    migrate(tmp_path)

    assert read_rules()[NEW_DOWNLOAD] is True
    assert not config["user"].exists()


@pytest.fixture
def read_only(config: dict[str, Path], monkeypatch: pytest.MonkeyPatch) -> None:
    """
    Let only the files of the user change.
    """

    write_file = legacy._write_file

    def write(path: Path, data: bytes) -> None:
        if not path.is_relative_to(config["user"]):
            raise PermissionError(path)
        write_file(path, data)

    monkeypatch.setattr(legacy, "_write_file", write)


@pytest.mark.usefixtures("read_only")
@pytest.mark.parametrize("prefer_env", ["0", "1"])
@pytest.mark.parametrize("locked", [True, False])
def test_read_only_level(
    config: dict[str, Path],
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    prefer_env: str,
    locked: bool,
) -> None:
    monkeypatch.setenv("JUPYTER_PREFER_ENV_PATH", prefer_env)
    write_rules(config["system"], {DOWNLOAD: locked}, LOCKED)
    write_rules(config["sys_prefix"], {DOWNLOAD: True, "xtralab:sidebar": True})
    write_rules(config["user"], {"other:plugin": True, "xtralab:sidebar": False})

    migrate(tmp_path)

    rules = read_rules()
    assert rules["other:plugin"] is True
    assert rules[NEW_DOWNLOAD] is True
    assert rules["xtralab-layout:sidebar"] is rules["xtralab:sidebar"]
    locks = read_rules("user", LOCKED)
    assert locks and locks.get(NEW_DOWNLOAD, False) is locked


@pytest.mark.usefixtures("read_only")
def test_invalid_page_config(config: dict[str, Path], tmp_path: Path) -> None:
    write_rules(config["sys_prefix"], {DOWNLOAD: True})
    path = config["user"] / "labconfig" / "page_config.json"
    path.parent.mkdir(parents=True)
    path.write_text("{")

    migrate(tmp_path)

    assert path.read_text() == "{"
