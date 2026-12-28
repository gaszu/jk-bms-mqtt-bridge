# SPDX-FileCopyrightText: 2026 Adam Gasz and GASZU contributors
# SPDX-License-Identifier: MIT
"""Pure validation and redaction, no network/HA calls."""

from ipaddress import ip_address
import re
from .const import ADDON_SLUG, ADDON_NAMES, OPTION_KEYS

class ConfigError(ValueError):
    """Fixed translation key; never include private config values."""


def supported_addons(items):
    """Only our local or repository-qualified app slug and actual name."""
    pattern = rf"(?:local|[0-9a-f]{{8}})_{ADDON_SLUG}"
    return {
        item["slug"]: item["name"] for item in items
        if isinstance(item, dict)
        and isinstance(item.get("slug"), str)
        and re.fullmatch(pattern, item["slug"])
        and item.get("name") in ADDON_NAMES
    }


def bridge_id(raw):
    value = raw.get("bridge_id", "local")
    if not isinstance(value, str) or not re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,30}", value):
        raise ConfigError("invalid_bridge")
    return value


def endpoint(value):
    """Validate bare host:port (bracketed IPv6), without opening a socket."""
    if not isinstance(value, str) or not value or re.search(r"[/@?#\s]", value):
        raise ConfigError("invalid_endpoint")
    if value.startswith("["):
        m = re.fullmatch(r"\[([^\]]+)\]:(\d{1,5})", value)
        if not m:
            raise ConfigError("invalid_endpoint")
        try:
            if ip_address(m[1]).version != 6:
                raise ValueError
        except ValueError:
            raise ConfigError("invalid_endpoint") from None
    else:
        m = re.fullmatch(r"([a-zA-Z0-9_.-]+):(\d{1,5})", value)
        if not m:
            raise ConfigError("invalid_endpoint")
        host = m[1]
        if len(host)>253 or not all(
            re.fullmatch(r"[A-Za-z0-9_](?:[A-Za-z0-9_-]{0,61}[A-Za-z0-9_])?", label)
            for label in host.rstrip(".").split(".")
        ):
            raise ConfigError("invalid_endpoint")
    if not 1 <= int(m[2]) <= 65535:
        raise ConfigError("invalid_endpoint")
    return value


def bounded_int(value, lo, hi, error):
    if type(value) is not int or not lo <= value <= hi:
        raise ConfigError(error)
    return value


def public_options(raw):
    """Return only fields safe to display in the authenticated admin form."""
    return {key: raw[key] for key in OPTION_KEYS if key in raw}


def validate_options(data):
    """Only allow independent non-secret app settings; no identity migration."""
    for key in OPTION_KEYS:
        if key not in data:
            raise ConfigError("invalid_options")
    if type(data["mqtt_tls"]) is not bool:
        raise ConfigError("invalid_options")
    return {
        "gateway_ip_port": endpoint(data["gateway_ip_port"]),
        "mqttadresse_port": endpoint(data["mqttadresse_port"]),
        "mqtt_tls": data["mqtt_tls"],
        "cell_count": bounded_int(data["cell_count"], 1, 16, "invalid_cell_count"),
        "offline_seconds": bounded_int(data["offline_seconds"], 10, 3600, "invalid_timeout"),
    }


def merge_options(current, baseline, changes, expected_bridge, broker_confirmed):
    """Fresh full options are merged; secrets/identity never leave Supervisor."""
    if bridge_id(current) != expected_bridge:
        raise ConfigError("identity_changed")
    if public_options(current) != baseline:
        raise ConfigError("concurrent_change")
    values = validate_options(changes)
    broker_changed = any(values[k] != current.get(k) for k in ("mqttadresse_port","mqtt_tls"))
    # A new broker destination can receive existing credentials. Require
    # specific acknowledgement before we preserve/reuse them.
    if broker_changed and not broker_confirmed:
        raise ConfigError("broker_confirmation")
    return current | values


def diagnostic_summary(raw, version, running, expected, actual_fresh):
    """Do not return endpoints, secrets, IDs, options or raw HA states."""
    return {
        "app_version": version, "app_running": running,
        "expected_bms": expected, "fresh_bms": actual_fresh,
        "cell_count": raw.get("cell_count"),
        "offline_seconds": raw.get("offline_seconds"),
        "mqtt_tls": raw.get("mqtt_tls"),
    }
