# SPDX-FileCopyrightText: 2026 Adam Gasz and GASZU contributors
# SPDX-License-Identifier: MIT
"""Administrator-only native app selection and options forms."""

import asyncio
import probatio as vol  # current HA Core form schema API (2026.12.3)
from homeassistant import config_entries
from homeassistant.core import callback
from .const import DOMAIN, NAME, CONF_ADDON, CONF_BRIDGE, CONF_EXPECTED
from .model import (
    ConfigError, bridge_id, public_options, validate_options, merge_options, bounded_int
)
from .supervisor import is_supervised, installed, read_info, write_options, restart

class BridgeConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    VERSION = 1
    MINOR_VERSION = 2

    async def async_step_user(self, user_input=None):
        if not is_supervised(self.hass):
            return self.async_abort(reason="haos_required")
        errors = {}
        try:
            apps = installed(self.hass)
        except ConfigError as exc:
            return self.async_abort(reason=str(exc))
        if not apps:
            return self.async_abort(reason="addon_not_found")
        if user_input is not None:
            slug = user_input.get(CONF_ADDON)
            if slug not in apps:
                errors["base"] = "addon_not_found"
            else:
                try:
                    _, info = await read_info(self.hass, slug)
                    bid = bridge_id(info.options)
                    await self.async_set_unique_id(slug)
                    self._abort_if_unique_id_configured()
                    # One transport / one MQTT publisher. Never claim a
                    # second config entry for the same stable bridge ID.
                    if any(e.data.get(CONF_BRIDGE)==bid for e in self._async_current_entries()):
                        return self.async_abort(reason="duplicate_bridge")
                    return self.async_create_entry(
                        title=f"{NAME} ({bid})", data={CONF_ADDON:slug,CONF_BRIDGE:bid}
                    )
                except ConfigError as exc:
                    errors["base"] = str(exc)
        return self.async_show_form(
            step_id="user", data_schema=vol.Schema({vol.Required(CONF_ADDON):vol.In(apps)}),
            errors=errors,
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry):
        return BridgeOptionsFlow()


class BridgeOptionsFlow(config_entries.OptionsFlow):
    """Supervisor remains sole config owner; only monitoring count lives here."""

    baseline = None
    changes = None
    expected = 0

    async def async_step_init(self, user_input=None):
        errors = {}
        slug = self.config_entry.data[CONF_ADDON]
        try:
            _, info = await read_info(self.hass, slug)
            if bridge_id(info.options) != self.config_entry.data[CONF_BRIDGE]:
                return self.async_abort(reason="identity_changed")
            current = public_options(info.options)
        except ConfigError as exc:
            return self.async_abort(reason=str(exc))
        if user_input is not None and self.baseline is not None:
            try:
                self.changes = validate_options(user_input)
                self.expected = bounded_int(user_input[CONF_EXPECTED],0,16,"invalid_bms_count")
                return await self.async_step_confirm()
            except ConfigError as exc:
                errors["base"] = str(exc)
        # Capture only safe public fields; a password is never retained by
        # the flow or put in a form default.
        self.baseline = current
        values = current | (user_input or {})
        default = {
            "gateway_ip_port":"192.0.2.10:502",
            "mqttadresse_port":"core-mosquitto.local.hass.io:1883",
            "mqtt_tls":False, "cell_count":16, "offline_seconds":90,
            CONF_EXPECTED:self.config_entry.options.get(CONF_EXPECTED,0),
        } | values
        schema=vol.Schema({
            vol.Required("gateway_ip_port",default=default["gateway_ip_port"]):str,
            vol.Required("mqttadresse_port",default=default["mqttadresse_port"]):str,
            vol.Required("mqtt_tls",default=default["mqtt_tls"]):bool,
            vol.Required("cell_count",default=default["cell_count"]):int,
            vol.Required("offline_seconds",default=default["offline_seconds"]):int,
            vol.Required(CONF_EXPECTED,default=default[CONF_EXPECTED]):int,
        })
        return self.async_show_form(step_id="init",data_schema=schema,errors=errors)

    async def async_step_confirm(self,user_input=None):
        errors={}
        if self.baseline is None or self.changes is None:
            return await self.async_step_init()
        broker_changed=any(self.changes[k]!=self.baseline.get(k) for k in ("mqttadresse_port","mqtt_tls"))
        if user_input is not None:
            if not user_input.get("confirm"):
                errors["base"]="confirm_required"
            else:
                slug=self.config_entry.data[CONF_ADDON]
                # Serialize forms opened for this entry. Supervisor itself
                # does not offer compare-and-swap against external editors.
                locks=self.hass.data.setdefault(DOMAIN,{})
                lock=locks.setdefault(slug,asyncio.Lock())
                try:
                    async with lock:
                        manager,info=await read_info(self.hass,slug)
                        full=merge_options(info.options,self.baseline,self.changes,
                            self.config_entry.data[CONF_BRIDGE],
                            user_input.get("broker_confirm",False))
                        changed=full!=info.options
                        if user_input.get("restart") and info.state.value != "running":
                            raise ConfigError("not_running")
                        if changed:
                            await write_options(manager,full)
                            # Verify readback before claiming saved.
                            _,after=await read_info(self.hass,slug)
                            if public_options(after.options)!=self.changes:
                                raise ConfigError("readback_failed")
                        # Restart is separately opt-in, never automatic.
                        if user_input.get("restart"):
                            await restart(manager)
                    return self.async_create_entry(title="",data={CONF_EXPECTED:self.expected})
                except ConfigError as exc:
                    # If save succeeded but restart failed, do not claim
                    # rollback or retry automatically. User uses app screen.
                    errors["base"]=str(exc)
        schema={
            vol.Required("confirm",default=False):bool,
            vol.Optional("restart",default=False):bool,
        }
        if broker_changed:
            schema[vol.Required("broker_confirm",default=False)]=bool
        return self.async_show_form(step_id="confirm",data_schema=vol.Schema(schema),errors=errors)
