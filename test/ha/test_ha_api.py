# SPDX-FileCopyrightText: 2026 Adam Gasz and GASZU contributors
# SPDX-License-Identifier: MIT
"""Actual pinned HA Core API compatibility, mocked Supervisor only.

Run in the official HA 2026.12.3 image, without network or real HA state.
"""
import asyncio
from datetime import datetime, timezone, timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

from homeassistant.components.hassio import AddonManager, get_addons_list
from homeassistant.helpers.hassio import is_hassio
from homeassistant import config_entries
from custom_components.gaszu_jk_bms_bridge import config_flow as cf
from custom_components import gaszu_jk_bms_bridge as integration
from custom_components.gaszu_jk_bms_bridge import diagnostics, sensor
from custom_components.gaszu_jk_bms_bridge.const import DOMAIN
from custom_components.gaszu_jk_bms_bridge.model import ConfigError

SLUG="00ab1234_jk_bms_passive_mqtt_bridge"
RAW={"gateway_ip_port":"192.0.2.10:502","mqttadresse_port":"broker.example:1883",
     "mqtt_tls":False,"cell_count":16,"offline_seconds":90,"bridge_id":"local",
     "mqttpass":"fixture-secret","mqttuser":"fixture-user","legacy_ids":True,"unknown_option":123}

def info(raw=None,state="running"):
    return SimpleNamespace(options=dict(RAW if raw is None else raw),version="1.0.0",
                           state=SimpleNamespace(value=state))

def attach(flow, entry):
    flow.hass=SimpleNamespace(data={},config_entries=SimpleNamespace(
        async_get_known_entry=lambda _: entry
    ))
    flow.handler="test-entry"
    flow.flow_id="test-flow"
    flow.context={"source":"user"}
    return flow

def entry():
    return SimpleNamespace(entry_id="test-entry",data={"addon_slug":SLUG,"bridge_id":"local"},options={"expected_bms":4})

class ActualHACompatibility(unittest.IsolatedAsyncioTestCase):
    def test_api_surface(self):
        for name in ("async_get_addon_info","async_set_addon_options","async_restart_addon"):
            self.assertTrue(asyncio.iscoroutinefunction(getattr(AddonManager,name)))
        self.assertTrue(callable(get_addons_list))
        self.assertTrue(callable(is_hassio))
        self.assertTrue(issubclass(cf.BridgeConfigFlow,config_entries.ConfigFlow))
        self.assertTrue(issubclass(cf.BridgeOptionsFlow,config_entries.OptionsFlow))
    def test_device_identity_does_not_claim_mqtt(self):
        entity=sensor.ExpectedBms(entry())
        self.assertEqual(entity.device_info["identifiers"],{(DOMAIN,SLUG)})
        self.assertEqual(entity.native_value,4)
    async def test_title_only_minor_migration(self):
        old=SimpleNamespace(version=1,minor_version=1,
            title="GASZU – JK-BMS MQTT Bridge (local)",data=entry().data,options=entry().options)
        update=Mock()
        hass=SimpleNamespace(config_entries=SimpleNamespace(async_update_entry=update))
        await integration.async_migrate_entry(hass,old)
        update.assert_called_once_with(old,minor_version=2,title="GASZU – JK-BMS RS485 Bridge (local)")
        self.assertEqual(cf.BridgeConfigFlow.VERSION,1)
        self.assertEqual(cf.BridgeConfigFlow.MINOR_VERSION,2)
        update.reset_mock()
        old.title="My custom bridge"
        await integration.async_migrate_entry(hass,old)
        update.assert_called_once_with(old,minor_version=2)
        update.reset_mock()
        old.minor_version=2
        await integration.async_migrate_entry(hass,old)
        update.assert_not_called()
    async def test_config_flow_does_not_apply(self):
        flow=attach(cf.BridgeConfigFlow(),entry())
        with patch.object(cf,"is_supervised",return_value=True), patch.object(cf,"installed",return_value={SLUG:"GASZU"}), patch.object(cf,"read_info",AsyncMock(return_value=(None,info()))):
            result=await flow.async_step_user()
            self.assertEqual(result["type"],"form")
            with patch.object(flow,"async_set_unique_id",AsyncMock()),patch.object(flow,"_abort_if_unique_id_configured"),patch.object(flow,"_async_current_entries",return_value=[]):
                result=await flow.async_step_user({"addon_slug":SLUG})
            self.assertEqual(result["type"],"create_entry")
            self.assertEqual(result["data"],{"addon_slug":SLUG,"bridge_id":"local"})
            self.assertEqual(result["title"],"GASZU – JK-BMS RS485 Bridge (local)")
    async def test_options_explicit_save_keeps_secrets_no_restart(self):
        flow=attach(cf.BridgeOptionsFlow(),entry())
        state=dict(RAW)
        manager=object()
        async def read(*_):return manager,info(state)
        async def write(_,options):state.update(options)
        w=AsyncMock(side_effect=write);restart=AsyncMock()
        with patch.object(cf,"read_info",AsyncMock(side_effect=read)),patch.object(cf,"write_options",w),patch.object(cf,"restart",restart):
            result=await flow.async_step_init()
            self.assertNotIn("fixture-secret",repr(result))
            result=await flow.async_step_init({"gateway_ip_port":"192.0.2.20:502","mqttadresse_port":"broker.example:1883","mqtt_tls":False,"cell_count":16,"offline_seconds":100,"expected_bms":3})
            self.assertEqual(result["step_id"],"confirm")
            w.assert_not_awaited()
            no=await flow.async_step_confirm({"confirm":False})
            self.assertEqual(no["errors"]["base"],"confirm_required")
            w.assert_not_awaited()
            result=await flow.async_step_confirm({"confirm":True})
            self.assertEqual(result["type"],"create_entry")
            self.assertEqual(result["data"],{"expected_bms":3})
            self.assertEqual(state["mqttpass"],RAW["mqttpass"])
            self.assertEqual(state["unknown_option"],123)
            self.assertEqual(state["legacy_ids"],True)
            restart.assert_not_awaited()
    async def test_broker_confirmation_and_explicit_restart(self):
        flow=attach(cf.BridgeOptionsFlow(),entry())
        state=dict(RAW);manager=object()
        async def read(*_):return manager,info(state)
        async def write(_,options):state.update(options)
        w=AsyncMock(side_effect=write);restart=AsyncMock()
        with patch.object(cf,"read_info",AsyncMock(side_effect=read)),patch.object(cf,"write_options",w),patch.object(cf,"restart",restart):
            await flow.async_step_init()
            await flow.async_step_init({"gateway_ip_port":RAW["gateway_ip_port"],"mqttadresse_port":"new.example:1883","mqtt_tls":True,"cell_count":16,"offline_seconds":90,"expected_bms":0})
            denied=await flow.async_step_confirm({"confirm":True,"restart":True,"broker_confirm":False})
            self.assertEqual(denied["errors"]["base"],"broker_confirmation")
            w.assert_not_awaited();restart.assert_not_awaited()
            result=await flow.async_step_confirm({"confirm":True,"restart":True,"broker_confirm":True})
            self.assertEqual(result["type"],"create_entry")
            self.assertEqual(state["mqttadresse_port"],"new.example:1883")
            w.assert_awaited_once();restart.assert_awaited_once_with(manager)
    async def test_diagnostics_stale_offline_partial_and_redaction(self):
        e=entry();states={}
        mqtt="jkbms_local_bridge_diag_mqtt_connected"
        gw="jkbms_local_bridge_diag_gateway_status"
        ha="jkbms_local_bridge_diag_ha_status"
        states.update({mqtt:"on",gw:"connected",ha:"online"})
        now=datetime.now(timezone.utc)
        states["jkbms_local_bms_1_diag_last_data_at"]=now.isoformat()
        states["jkbms_local_bms_2_diag_last_data_at"]=(now-timedelta(seconds=100)).isoformat()
        registry=SimpleNamespace(async_get_entity_id=lambda domain,platform,uid: uid if uid in states else None)
        hass=SimpleNamespace(states=SimpleNamespace(get=lambda uid:SimpleNamespace(state=states[uid]) if uid in states else None))
        with patch.object(diagnostics.er,"async_get",return_value=registry),patch.object(diagnostics,"read_info",AsyncMock(return_value=(None,info()))):
            d=await diagnostics.async_get_config_entry_diagnostics(hass,e)
            self.assertEqual(d["registered_bms"],2)
            self.assertEqual(d["fresh_bms"],1)
            self.assertFalse(d["expected_count_met"])
            self.assertNotIn("fixture-secret",repr(d))
            states[mqtt]="off"
            self.assertEqual((await diagnostics.async_get_config_entry_diagnostics(hass,e))["fresh_bms"],0)
            states[mqtt]="unavailable"
            self.assertIsNone((await diagnostics.async_get_config_entry_diagnostics(hass,e))["fresh_bms"])
