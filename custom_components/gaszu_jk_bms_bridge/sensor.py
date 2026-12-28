# SPDX-FileCopyrightText: 2026 Adam Gasz and GASZU contributors
# SPDX-License-Identifier: MIT
"""A single configuration diagnostic, never duplicate BMS telemetry."""

from homeassistant.components.sensor import SensorEntity
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity import EntityCategory
from .const import DOMAIN, NAME, CONF_ADDON, CONF_BRIDGE, CONF_EXPECTED

async def async_setup_entry(hass, entry, async_add_entities):
    async_add_entities([ExpectedBms(entry)])

class ExpectedBms(SensorEntity):
    _attr_has_entity_name=True
    _attr_entity_category=EntityCategory.DIAGNOSTIC
    _attr_should_poll=False
    _attr_translation_key="expected_bms"
    _attr_icon="mdi:counter"

    def __init__(self, entry):
        slug=entry.data[CONF_ADDON]
        self._attr_unique_id=f"{slug}_expected_bms"
        self._attr_native_value=entry.options.get(CONF_EXPECTED,0)
        # 2026.12.3 registry devices have one owning config entry. Sharing
        # MQTT identifiers risks collision reconciliation/ownership changes.
        # This distinct companion is clearly labelled configuration only.
        self._attr_device_info=DeviceInfo(
            identifiers={(DOMAIN,slug)},
            name=f"{NAME} · Configuration ({entry.data[CONF_BRIDGE]})",
            manufacturer="GASZU",
            model="Configuration companion",
        )
