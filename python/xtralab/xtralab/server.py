"""
Server extension of ``xtralab``: the server defaults of the meta-package.
"""

from __future__ import annotations

import os

from jupyter_server.serverapp import ServerApp

from .checkpoints import NullCheckpoints
from .kernelspecs import ProjectKernelSpecManager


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


def _link_jupyter_server_extension(server_app: ServerApp) -> None:
    """
    Use the kernel spec manager of xtralab, unless the configuration names one.

    The files in `jupyter_server_config.d` only enable extensions, and the
    server builds the manager right after it links the extensions.
    """
    if "kernel_spec_manager_class" not in server_app.config.ServerApp:
        server_app.kernel_spec_manager_class = ProjectKernelSpecManager


def _load_jupyter_server_extension(server_app: ServerApp) -> None:
    _disable_checkpoints(server_app)
    _name_app_after_root(server_app)
    server_app.log.info("Registered xtralab server extension")
