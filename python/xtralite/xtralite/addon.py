"""A JupyterLite addon that configures ``jupyter lite build`` for xtralite.

The site gets the defaults that xtralab installs for JupyterLab (read from the
installed ``xtralab`` package and its extensions), then the changes of xtralite
for the browser (``jupyter-lite.json`` next to this module). The
``jupyter-lite.json`` and ``overrides.json`` of the site folder win over both.
"""

from __future__ import annotations

import json
import re
from contextlib import suppress
from importlib.metadata import PackageNotFoundError, PackagePath, distribution
from pathlib import Path
from typing import Any

from jupyterlite_core.addons.base import BaseAddon
from jupyterlite_core.constants import (
    DISABLED_EXTENSIONS,
    JSON_FMT,
    JUPYTER_CONFIG_DATA,
    JUPYTERLITE_JSON,
    OVERRIDES_JSON,
    SETTINGS_OVERRIDES,
    UTF8,
)
from xtralab.legacy import OLD_IDS, RULE_IDS, new_default_settings

HERE = Path(__file__).parent

PAGE_CONFIG = "labconfig/page_config.d"
SETTINGS = "labconfig/default_setting_overrides.d"


def xtralab_files() -> list[PackagePath]:
    """
    The installed files of ``xtralab`` and of its own extensions.
    """
    requires = distribution("xtralab").requires or []
    # xtralab pins the exact version of its own extensions only.
    extensions = [match[1] for r in requires if (match := re.match(r"([\w-]+)==", r))]
    files = []
    for name in ["xtralab", *extensions]:
        with suppress(PackageNotFoundError):
            files += distribution(name).files or []
    return files


def xtralab_config() -> dict[str, Any]:
    """The page config and setting overrides that xtralab installs, as lite config."""
    config: dict[str, Any] = {"xtralabOldIds": OLD_IDS}
    # JupyterLab also reads the files of a `labconfig` folder by name.
    for file in sorted(xtralab_files(), key=lambda file: file.name):
        folder = file.parent.as_posix()
        if folder.endswith(PAGE_CONFIG):
            page_config = json.loads(file.read_text(encoding="utf-8"))
            # JupyterLab maps the disabled plugins to booleans; JupyterLite lists them.
            disabled = page_config.get(DISABLED_EXTENSIONS, {})
            page_config[DISABLED_EXTENSIONS] = [name for name, off in disabled.items() if off]
            config = merge_config(config, page_config)
        elif folder.endswith(SETTINGS):
            overrides = json.loads(file.read_text(encoding="utf-8"))
            config = merge_config(config, {SETTINGS_OVERRIDES: overrides})
    return config


def merge_config(base: dict[str, Any], top: dict[str, Any]) -> dict[str, Any]:
    """Merge two ``jupyter-config-data`` objects as JupyterLite does at runtime.

    The disabled extensions are added, the setting overrides merge per plugin,
    and the other values of ``top`` replace those of ``base``.
    """
    merged = dict(base)
    for key, value in top.items():
        if key == DISABLED_EXTENSIONS:
            current = merged.get(key, [])
            merged[key] = current + [name for name in value if name not in current]
        elif key == SETTINGS_OVERRIDES:
            overrides = dict(merged.get(key, {}))
            for plugin, defaults in value.items():
                overrides[plugin] = {**overrides.get(plugin, {}), **defaults}
            merged[key] = overrides
        else:
            merged[key] = value
    return merged


def add_new_ids(site: dict[str, Any]) -> dict[str, Any]:
    """
    Add the new ids to a site config with ids of xtralab 0.18.0 and older.
    """
    disabled = site.get(DISABLED_EXTENSIONS, [])
    overrides = site.get(SETTINGS_OVERRIDES, {})
    return {
        **site,
        DISABLED_EXTENSIONS: [
            *disabled,
            *(new_id for old_id, new_id in RULE_IDS if old_id in disabled),
        ],
        SETTINGS_OVERRIDES: new_default_settings(overrides),
    }


def read_config_data(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {}
    return json.loads(path.read_text(**UTF8)).get(JUPYTER_CONFIG_DATA, {})


class XtraliteAddon(BaseAddon):
    """Add the xtralab defaults and the xtralite configuration to the site."""

    __all__ = ["post_build"]

    def post_build(self, manager):
        jupyterlite_json = manager.output_dir / JUPYTERLITE_JSON
        yield self.task(
            name="patch",
            doc=f"add the xtralab and xtralite configuration to {JUPYTERLITE_JSON}",
            file_dep=[jupyterlite_json],
            actions=[(self.patch_jupyterlite_json, [manager, jupyterlite_json])],
        )

    def patch_jupyterlite_json(self, manager, jupyterlite_json: Path) -> None:
        config = json.loads(jupyterlite_json.read_text(**UTF8))
        data = config.setdefault(JUPYTER_CONFIG_DATA, {})
        # The output already holds the site config, which must stay on top.
        site = read_config_data(manager.lite_dir / JUPYTERLITE_JSON)
        overrides_json = manager.lite_dir / OVERRIDES_JSON
        if overrides_json.exists():
            site_overrides = json.loads(overrides_json.read_text(**UTF8))
            site = merge_config(site, {SETTINGS_OVERRIDES: site_overrides})
        site = add_new_ids(site)
        defaults = merge_config(xtralab_config(), read_config_data(HERE / JUPYTERLITE_JSON))
        # Put back only the site values that the defaults replace: the other
        # addons also change the output, for example `litePluginSettings`.
        site = {key: value for key, value in site.items() if key in defaults}
        for layer in (defaults, site):
            data = merge_config(data, layer)
        config[JUPYTER_CONFIG_DATA] = data
        jupyterlite_json.write_text(json.dumps(config, **JSON_FMT), **UTF8)
        self.maybe_timestamp(jupyterlite_json)
