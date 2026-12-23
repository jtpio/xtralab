"""
Server extension of ``xtralab``: the server defaults of the meta-package.
"""

from __future__ import annotations

import os

from jupyter_server.base.handlers import APIHandler
from jupyter_server.serverapp import ServerApp
from jupyter_server.utils import url_path_join
from tornado.web import authenticated

from .checkpoints import NullCheckpoints
from .kernelspecs import ProjectKernelSpecManager
from .legacy import OLD_IDS, migrate_config


class StatusHandler(APIHandler):
    """
    Answer the ``xtralab`` command, which looks for the servers with xtralab.
    """

    @authenticated
    def get(self) -> None:
        self.finish({})


def _disable_checkpoints(server_app: ServerApp) -> None:
    """Replace the contents manager's checkpoints with a no-op manager.

    The contents manager is built before server extensions load, so both the
    class (for rebuilds) and the live instance must be replaced.
    """
    contents_manager = server_app.contents_manager
    if not hasattr(contents_manager, "checkpoints_class"):
        return
    contents_manager.checkpoints_class = NullCheckpoints
    contents_manager.checkpoints = NullCheckpoints(
        **contents_manager.checkpoints_kwargs
    )


def _name_app_after_root(server_app: ServerApp) -> None:
    """Show the project folder in the browser tab title.

    JupyterLab builds the tab title from the ``appName`` page config, which
    the lab page handler reads from ``LabApp.app_name``. That is a plain class
    attribute, not a trait, so no config file can set it.
    """
    from jupyterlab.labapp import LabApp

    root = os.path.normpath(server_app.root_dir)
    LabApp.app_name = os.path.basename(root) or root


def _advertise_server(server_app: ServerApp) -> None:
    """
    Tell the labextension and the ``xtralab`` command that this server extension
    runs, and give the old ids to the labextension.
    """
    settings = server_app.web_app.settings
    page_config = settings.setdefault("page_config_data", {})
    page_config["xtralabServer"] = True
    page_config["xtralabOldIds"] = OLD_IDS
    # The command of xtralab 0.18.0 and older also uses this address.
    url = url_path_join(settings["base_url"], "xtralab", "agents", "availability")
    server_app.web_app.add_handlers(".*$", [(url, StatusHandler)])


def _migrate_config(server_app: ServerApp) -> None:
    """
    Keep the settings that an older version of xtralab saved.
    """
    for lab in server_app.extension_manager.extension_apps.get("jupyterlab", ()):
        try:
            migrate_config(lab.user_settings_dir, lab.app_settings_dir, server_app.log)
        except Exception:
            server_app.log.exception("Could not migrate the settings of xtralab")


def _use_project_kernels(server_app: ServerApp) -> None:
    """
    Use the kernel spec manager of xtralab, unless the configuration names one.

    The files in `jupyter_server_config.d` only enable extensions.
    """
    if "kernel_spec_manager_class" not in server_app.config.ServerApp:
        server_app.kernel_spec_manager_class = ProjectKernelSpecManager


def _link_jupyter_server_extension(server_app: ServerApp) -> None:
    """
    Change what is read before the server extensions load: the default settings
    of JupyterLab, and the class of the kernel spec manager.
    """
    _migrate_config(server_app)
    _use_project_kernels(server_app)


def _load_jupyter_server_extension(server_app: ServerApp) -> None:
    _advertise_server(server_app)
    _disable_checkpoints(server_app)
    _name_app_after_root(server_app)
    server_app.log.info("Registered xtralab server extension")
