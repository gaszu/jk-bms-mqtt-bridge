# SPDX-FileCopyrightText: 2026 Adam Gasz and GASZU contributors
# SPDX-License-Identifier: MIT
"""Supported HA Core 2026.12.3 Supervisor AddonManager adapter.

No direct HTTP endpoints/tokens. Imports are lazy to support non-HAOS hosts.
Public UI errors are fixed translation keys; do not log raw Supervisor errors.
"""
import asyncio
import logging
from .const import ADDON_NAME
from .model import supported_addons, bridge_id, ConfigError

_LOGGER = logging.getLogger(__name__)
TIMEOUT = 20

def is_supervised(hass):
    from homeassistant.helpers.hassio import is_hassio
    return is_hassio(hass)

def installed(hass):
    if not is_supervised(hass):
        return {}
    from homeassistant.components.hassio import get_addons_list
    try:
        return supported_addons(get_addons_list(hass))
    except Exception:
        raise ConfigError("supervisor_unavailable") from None

def manager(hass, slug):
    # Revalidate against installed apps on every use. User input cannot
    # authorize writing another arbitrary add-on.
    if slug not in installed(hass):
        raise ConfigError("addon_not_found")
    from homeassistant.components.hassio import AddonManager
    return AddonManager(hass, _LOGGER, ADDON_NAME, slug)

async def read_info(hass, slug):
    try:
        m = manager(hass, slug)
        async with asyncio.timeout(TIMEOUT):
            info = await m.async_get_addon_info()
        if info.state.value == "not_installed":
            raise ConfigError("addon_not_found")
        bridge_id(info.options)
        return m, info
    except ConfigError:
        raise
    except Exception:
        raise ConfigError("supervisor_unavailable") from None


async def write_options(manager, options):
    try:
        async with asyncio.timeout(TIMEOUT):
            await manager.async_set_addon_options(options)
    except Exception:
        raise ConfigError("save_failed") from None


async def restart(manager):
    try:
        async with asyncio.timeout(TIMEOUT):
            await manager.async_restart_addon()
    except Exception:
        raise ConfigError("restart_failed") from None
