"""
Send selected code with an instruction to a coding agent from JupyterLab.
"""

try:
    from ._version import __version__
except ImportError:
    import warnings

    warnings.warn("Importing 'jupyterlab_ask_agent' outside a proper installation.")
    __version__ = "dev"


def _jupyter_labextension_paths():
    return [{"src": "labextension", "dest": "jupyterlab-ask-agent"}]
