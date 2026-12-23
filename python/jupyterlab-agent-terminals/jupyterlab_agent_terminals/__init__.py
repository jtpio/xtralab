"""
A JupyterLab sidebar panel for the running terminals, with the agent of each one and desktop notifications.
"""

try:
    from ._version import __version__
except ImportError:
    import warnings

    warnings.warn("Importing 'jupyterlab_agent_terminals' outside a proper installation.")
    __version__ = "dev"


def _jupyter_labextension_paths():
    return [{"src": "labextension", "dest": "jupyterlab-agent-terminals"}]


def _jupyter_server_extension_points():
    return [{"module": "jupyterlab_agent_terminals.server"}]
