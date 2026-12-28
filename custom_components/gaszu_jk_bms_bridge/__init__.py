"""Native configuration companion; existing MQTT entities stay untouched."""

from homeassistant.const import Platform
from homeassistant.exceptions import ConfigEntryNotReady
from .const import CONF_ADDON, CONF_BRIDGE
from .model import ConfigError, bridge_id
from .supervisor import read_info

PLATFORMS = [Platform.SENSOR]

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
