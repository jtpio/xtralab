"""
Server extension of ``jupyterlab-coding-agents``.

``/jupyterlab-coding-agents/availability`` resolves agent commands through
``$PATH``.
"""

from __future__ import annotations

import json
from shutil import which

from jupyter_server.base.handlers import APIHandler
from jupyter_server.serverapp import ServerApp
from jupyter_server.utils import url_path_join
from tornado.web import authenticated


class AgentAvailabilityHandler(APIHandler):
    """Resolve a list of command names through ``shutil.which``."""

    def _resolve(self, commands: list[str]) -> dict[str, str | None]:
        seen: dict[str, str | None] = {}
        for command in commands:
            if not isinstance(command, str) or not command:
                continue
            if command in seen:
                continue
            seen[command] = which(command)
        return seen

    @authenticated
    def get(self) -> None:
        commands = self.get_query_arguments("command")
        self.finish(json.dumps(self._resolve(commands)))

    @authenticated
    def post(self) -> None:
        body = self.get_json_body() or {}
        commands = body.get("commands") or []
        if not isinstance(commands, list):
            self.set_status(400)
            self.finish(json.dumps({"error": "'commands' must be a list of strings"}))
            return
        self.finish(json.dumps(self._resolve(commands)))


def _load_jupyter_server_extension(server_app: ServerApp) -> None:
    settings = server_app.web_app.settings
    url = url_path_join(
        settings["base_url"], "jupyterlab-coding-agents", "availability"
    )
    server_app.web_app.add_handlers(".*$", [(url, AgentAvailabilityHandler)])
    page_config = settings.setdefault("page_config_data", {})
    # The labextension makes no request without this flag, as in JupyterLite.
    page_config["codingAgentsServer"] = True
    # The launcher shows how to connect the agents to the MCP server.
    mcp = server_app.extension_manager.extensions.get("jupyter_server_mcp")
    page_config["codingAgentsMcpServer"] = mcp is not None and mcp.enabled
    server_app.log.info("Registered jupyterlab_coding_agents server extension")
