"""
The coding agents and terminal editors that JupyterLab extensions can start, and their settings.
"""

try:
    from ._version import __version__
except ImportError:
    import warnings

    warnings.warn("Importing 'jupyterlab_coding_agents' outside a proper installation.")
    __version__ = "dev"


def _jupyter_labextension_paths():
    return [{"src": "labextension", "dest": "jupyterlab-coding-agents"}]


def _jupyter_server_extension_points():
    return [{"module": "jupyterlab_coding_agents.server"}]
