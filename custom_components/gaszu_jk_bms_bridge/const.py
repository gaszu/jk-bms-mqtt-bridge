# SPDX-FileCopyrightText: 2026 Adam Gasz and GASZU contributors
# SPDX-License-Identifier: MIT
"""Shared configuration metadata; the Supervisor app remains source of truth."""

DOMAIN = "gaszu_jk_bms_bridge"
NAME = "GASZU – JK-BMS RS485 Bridge"
LEGACY_NAME = "GASZU – JK-BMS MQTT Bridge"
ADDON_NAME = LEGACY_NAME
ADDON_SLUG = "jk_bms_passive_mqtt_bridge"
ADDON_NAMES = {ADDON_NAME, NAME, "JK-BMS Passive MQTT Bridge"}
CONF_ADDON = "addon_slug"
CONF_BRIDGE = "bridge_id"
CONF_EXPECTED = "expected_bms"
OPTION_KEYS = (
    "gateway_ip_port", "mqttadresse_port", "mqtt_tls", "cell_count", "offline_seconds"
)
