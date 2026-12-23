"""
JupyterLab commands for guided code walkthroughs: line highlights, rich output and a step panel.
"""

try:
    from ._version import __version__
except ImportError:
    import warnings

    warnings.warn("Importing 'jupyterlab_code_walkthrough' outside a proper installation.")
    __version__ = "dev"


def _jupyter_labextension_paths():
    return [{"src": "labextension", "dest": "jupyterlab-code-walkthrough"}]
