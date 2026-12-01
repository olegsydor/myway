"""Validate the resolved edge configuration without starting Compose services."""

import json
import subprocess
import sys

edge = json.load(sys.stdin)["services"]["caddy"]
env = edge["environment"]
command = ["docker", "run", "--rm", "--pull=never", "--network", "none"]
for key in ("PUBLIC_ORIGIN", "CADDY_TLS_DIRECTIVE", "CADDY_WWW_SITE", "MYWAY_HSTS_MAX_AGE"):
    if env.get(key) is not None:
        command.extend(("-e", f"{key}={env[key]}"))
command.extend((edge["image"], "caddy", "validate", "--config", "/etc/caddy/Caddyfile"))
sys.exit(subprocess.call(command))
