"""
A JupyterLab launcher that starts coding agents and shows the changed files.
"""

try:
    from ._version import __version__
except ImportError:
    import warnings

    warnings.warn("Importing 'jupyterlab_agent_launcher' outside a proper installation.")
    __version__ = "dev"


def _jupyter_labextension_paths():
    return [{"src": "labextension", "dest": "jupyterlab-agent-launcher"}]
