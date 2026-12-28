# SPDX-FileCopyrightText: 2026 Adam Gasz and GASZU contributors
# SPDX-License-Identifier: MIT
"""Native configuration companion; existing MQTT entities stay untouched."""

from homeassistant.const import Platform
from homeassistant.exceptions import ConfigEntryNotReady
from .const import CONF_ADDON, CONF_BRIDGE, NAME, LEGACY_NAME
from .model import ConfigError, bridge_id
from .supervisor import read_info

PLATFORMS = [Platform.SENSOR]

async def async_migrate_entry(hass, entry):
    """Update only the generated human title; preserve data, IDs and user names."""
    if entry.version == 1 and entry.minor_version < 2:
        old_default= f"{LEGACY_NAME} ({entry.data[CONF_BRIDGE]})"
        changes={"minor_version": 2}
        if entry.title == old_default:
            changes["title"]=f"{NAME} ({entry.data[CONF_BRIDGE]})"
        # Minor schema migration allows a rollback to 1.1.0. No entity or
        # entry recreation, no Supervisor write, no credentials involved.
        hass.config_entries.async_update_entry(entry, **changes)


async def async_setup_entry(hass, entry):
    try:
        _, info = await read_info(hass, entry.data[CONF_ADDON])
        if bridge_id(info.options) != entry.data[CONF_BRIDGE]:
            raise ConfigError("identity_changed")
    except ConfigError:
        raise ConfigEntryNotReady("Bridge app unavailable or identity changed") from None
    entry.async_on_unload(entry.add_update_listener(_reload))
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def _reload(hass, entry):
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass, entry):
    # Only unload the configuration companion. No MQTT devices or entities
    # are touched even if this integration is removed.
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
