# SPDX-FileCopyrightText: 2026 Adam Gasz and GASZU contributors
# SPDX-License-Identifier: MIT
"""Redacted native HA diagnostics, using the existing MQTT registry only."""

from datetime import datetime, timezone
from homeassistant.helpers import entity_registry as er
from .const import CONF_ADDON,CONF_BRIDGE,CONF_EXPECTED
from .model import ConfigError, diagnostic_summary
from .supervisor import read_info

async def async_get_config_entry_diagnostics(hass, entry):
    try:
        _,info=await read_info(hass,entry.data[CONF_ADDON])
    except ConfigError:
        return {"app_available":False}
    bid=entry.data[CONF_BRIDGE]
    prefix=f"jkbms_{bid}_bms_"
    # Registry identities handle user-renamed entity IDs. No MQTT subscription
    # or duplicate registration. Allowlist states instead of returning raw
    # HA data or an error string that could contain installation information.
    registry=er.async_get(hass)
    def state(domain,uid):
        entity_id=registry.async_get_entity_id(domain,"mqtt",uid)
        value=hass.states.get(entity_id) if entity_id else None
        return value.state if value else None
    bp=f"jkbms_{bid}_bridge_diag_"
    mqtt=state("binary_sensor",bp+"mqtt_connected")
    gateway=state("sensor",bp+"gateway_status")
    ha=state("sensor",bp+"ha_status")
    mqtt=mqtt if mqtt in ("on","off") else "unknown"
    gateway=gateway if gateway in ("connected","disconnected") else "unknown"
    ha=ha if ha in ("online","offline") else "unknown"
    running=info.state.value=="running"
    fresh=0
    registered=0
    now=datetime.now(timezone.utc)
    for address in ["master",*map(str,range(1,16))]:
        uid=prefix+address+"_diag_last_data_at"
        entity_id=registry.async_get_entity_id("sensor","mqtt",uid)
        if entity_id is None:
            continue
        registered+=1
        s=hass.states.get(entity_id)
        if s is None:
            continue
        try:
            stamp=datetime.fromisoformat(s.state)
            age=(now-stamp).total_seconds()
            if 0 <= age < info.options.get("offline_seconds",90):
                fresh+=1
        except (ValueError,TypeError):
            pass
    # Registered and fresh are different. Unknown broker/HA state is not
    # fabricated as a fresh count. Explicit transport loss invalidates it.
    if not registered or mqtt=="unknown":
        fresh=None
    elif not running or mqtt=="off" or gateway=="disconnected":
        fresh=0
    expected=entry.options.get(CONF_EXPECTED,0)
    out=diagnostic_summary(info.options,info.version,running,expected,fresh)
    out.update(registered_bms=registered or None,mqtt_status=mqtt,gateway_status=gateway,ha_status=ha,
               expected_count_met=(fresh>=expected if expected and fresh is not None else None))
    return out
