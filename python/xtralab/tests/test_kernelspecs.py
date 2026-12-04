"""
Tests for the kernels of the folder environments.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import pytest
from jupyter_client.kernelspec import KernelSpecManager
from xtralab.kernelspecs import ProjectKernelSpecManager

IPYKERNEL = ["python", "-m", "ipykernel_launcher", "-f", "{connection_file}"]


def add_environment(root: Path, commands: tuple[str, ...] = ("python",)) -> Path:
    """
    Make a virtual environment at `root` and return its kernel folder.
    """
    for command in commands:
        path = root / "bin" / command
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("#!/bin/sh\n")
        path.chmod(0o755)
    (root / "pyvenv.cfg").write_text("home = /usr/bin\n")
    return root / "share" / "jupyter" / "kernels"


def add_kernel(kernels: Path, name: str, argv: list[str], display_name: str) -> None:
    """
    Write a kernel spec in the `kernels` folder.
    """
    folder = kernels / name
    folder.mkdir(parents=True)
    spec = {"argv": argv, "display_name": display_name, "language": "python"}
    (folder / "kernel.json").write_text(json.dumps(spec))


@pytest.fixture
def project(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """
    A project folder, with a user kernel that is not from the folder.
    """
    data = tmp_path / "data"
    monkeypatch.setenv("JUPYTER_DATA_DIR", str(data))
    monkeypatch.delenv("JUPYTER_PATH", raising=False)
    add_kernel(data / "kernels", "julia", ["julia", "-i"], "Julia")
    folder = tmp_path / "project"
    folder.mkdir()
    return folder


def manager(project: Path, **traits) -> ProjectKernelSpecManager:
    return ProjectKernelSpecManager(root_dir=str(project), **traits)


def test_no_environment(project: Path) -> None:
    assert manager(project).get_all_specs() == KernelSpecManager().get_all_specs()


def test_kernel_starts_in_its_environment(project: Path) -> None:
    root = project / ".venv"
    add_kernel(add_environment(root), "python3", IPYKERNEL, "Python 3 (ipykernel)")

    spec = manager(project).get_kernel_spec("python3")

    assert spec.argv == [str(root / "bin" / "python"), *IPYKERNEL[1:]]
    assert spec.display_name == "Python 3 (ipykernel) [.venv]"
    assert spec.env == {
        "PATH": str(root / "bin") + os.pathsep + "${PATH}",
        "VIRTUAL_ENV": str(root),
    }


def test_other_kernels_do_not_change(project: Path) -> None:
    add_kernel(add_environment(project / ".venv"), "python3", IPYKERNEL, "Python 3")

    specs = manager(project).get_all_specs()

    assert specs["julia"] == KernelSpecManager().get_all_specs()["julia"]


def test_kernels_of_other_languages(project: Path) -> None:
    root = project / ".pixi" / "envs" / "default"
    kernels = add_environment(root, ("R", "xcpp"))
    (root / "pyvenv.cfg").unlink()
    (root / "conda-meta").mkdir()
    add_kernel(kernels, "ir", ["R", "--slave"], "R")
    add_kernel(kernels, "xcpp20", [str(root / "bin" / "xcpp"), "-f"], "C++20")

    specs = manager(project)

    r = specs.get_kernel_spec("ir")
    assert r.argv[0] == str(root / "bin" / "R")
    assert r.display_name == "R [.pixi/envs/default]"
    assert r.env["CONDA_PREFIX"] == str(root)
    assert "VIRTUAL_ENV" not in r.env
    assert specs.get_kernel_spec("xcpp20").argv[0] == str(root / "bin" / "xcpp")
    # This environment has no Python kernel: the one of the server stays.
    assert specs.get_kernel_spec("python3").display_name == "Python 3 (ipykernel)"


def test_environment_made_after_the_start(project: Path) -> None:
    specs = manager(project)
    assert specs.get_kernel_spec("python3").display_name == "Python 3 (ipykernel)"

    add_kernel(add_environment(project / ".venv"), "python3", IPYKERNEL, "Python 3")

    assert specs.get_kernel_spec("python3").display_name == "Python 3 [.venv]"


def test_first_environment_wins(project: Path) -> None:
    for name in ("venv", ".venv"):
        add_kernel(add_environment(project / name), "python3", IPYKERNEL, "Python 3")

    assert (
        manager(project).get_kernel_spec("python3").display_name == "Python 3 [.venv]"
    )


def test_option_turns_it_off(project: Path) -> None:
    add_kernel(add_environment(project / ".venv"), "python3", IPYKERNEL, "Python 3")

    specs = manager(project, project_environments=False)

    assert specs.get_all_specs() == KernelSpecManager().get_all_specs()


@pytest.mark.parametrize("name", [".venv", os.path.join(".pixi", "envs", "default")])
def test_installed_in_an_environment_of_the_folder(
    project: Path, monkeypatch: pytest.MonkeyPatch, name: str
) -> None:
    add_kernel(add_environment(project / ".venv"), "python3", IPYKERNEL, "Python 3")
    pixi = project / ".pixi" / "envs" / "default"
    add_kernel(add_environment(pixi, ("R",)), "ir", ["R"], "R")
    assert (
        manager(project).get_kernel_spec("ir").display_name == "R [.pixi/envs/default]"
    )

    monkeypatch.setattr(sys, "prefix", str(project / name))

    assert manager(project).get_all_specs() == KernelSpecManager().get_all_specs()
