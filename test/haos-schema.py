"""Run inside the official Home Assistant Supervisor 2026.12.4 image.

No Supervisor service starts and no Docker socket or network is provided.
The original Supervisor validators check precisely the files that HA's
store scans, including its official option type/range validation.
"""
from pathlib import Path
from copy import deepcopy
import yaml
import voluptuous as vol
from supervisor.apps.validate import SCHEMA_APP_CONFIG, SCHEMA_BUILD_CONFIG
from supervisor.apps.options import AppOptions
from supervisor.store.validate import SCHEMA_REPOSITORY_CONFIG

ROOT = Path(__file__).resolve().parent.parent

def load(file):
    return yaml.safe_load((ROOT / file).read_text(encoding="utf-8"))

def rejects(validator, value):
    try:
        validator(value)
    except vol.Invalid:
        return
    raise AssertionError("Supervisor unexpectedly accepted invalid data")

raw_app = load("config.yaml")
app = SCHEMA_APP_CONFIG(deepcopy(raw_app))
build = SCHEMA_BUILD_CONFIG(load("build.yaml"))
repo = SCHEMA_REPOSITORY_CONFIG(load("repository.yaml"))
assert set(app["arch"]) == set(build["build_from"]) == {"amd64", "aarch64"}
assert repo["url"] == app["url"] == "https://github.com/gaszu/jk-bms-mqtt-bridge"
assert app["stage"] == "experimental" and app["boot"] == "manual"
assert app["startup"] == "application" and app["init"] is False
for flag in ("host_network", "hassio_api", "homeassistant_api", "full_access", "gpio", "usb", "uart", "ingress", "docker_api", "auth_api"):
    assert not app.get(flag), flag
assert not app.get("ports") and not app.get("map") and not app.get("devices")
assert not app.get("privileged") and not app.get("services")
# All current defaults are concrete scalar values (no secret or device
# resolver needed). The same Supervisor validator handles user form values.
opts = AppOptions(None, app["schema"], app["name"], app["slug"]).validate
assert opts(app["options"]) == app["options"]
bad_conf = deepcopy(app["options"]); bad_conf["cell_count"] = 17
rejects(opts, bad_conf)
bad_conf = deepcopy(app["options"]); bad_conf["offline_seconds"] = 9
rejects(opts, bad_conf)
bad_conf = deepcopy(app["options"]); bad_conf.pop("gateway_ip_port")
rejects(opts, bad_conf)
# Actual regression: ordinary Docker short name is not accepted by
# Supervisor's build config, despite being buildable with Docker itself.
rejects(SCHEMA_BUILD_CONFIG, {"build_from": {"amd64": "node:24.24.0-alpine"}})
bad_app = deepcopy(raw_app); bad_app["arch"] = ["unsupported"]
rejects(SCHEMA_APP_CONFIG, bad_app)
print("Actual Supervisor 2026.12.4 schema: repository, app, build and options passed")
