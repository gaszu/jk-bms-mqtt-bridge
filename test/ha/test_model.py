# SPDX-FileCopyrightText: 2026 Adam Gasz and GASZU contributors
# SPDX-License-Identifier: MIT
"""Fast pure-function regression; no HA, credentials or network."""
import importlib
from pathlib import Path
import sys
import types
import unittest

# Avoid importing HA runtime when exercising pure policy in a bare Python.
root=Path(__file__).resolve().parents[2]/"custom_components"/"gaszu_jk_bms_bridge"
package=types.ModuleType("gaszu_jk_bms_bridge")
package.__path__=[str(root)]
sys.modules[package.__name__]=package
m=importlib.import_module("gaszu_jk_bms_bridge.model")

def raw():
    return dict(gateway_ip_port="192.0.2.10:502",mqttadresse_port="broker.example:1883",
                mqtt_tls=False,cell_count=16,offline_seconds=90,bridge_id="local",
                mqttuser="private",mqttpass="private-secret",legacy_ids=True,other={"x":1})

class PolicyTests(unittest.TestCase):
    def test_select_exact_app(self):
        names=m.ADDON_NAMES
        self.assertIn("GASZU – JK-BMS MQTT Bridge",names)
        self.assertIn("GASZU – JK-BMS RS485 Bridge",names)
        items=[{"slug":"12345678_jk_bms_passive_mqtt_bridge","name":next(iter(names))},
               {"slug":"local_jk_bms_passive_mqtt_bridge","name":next(iter(names))},
               {"slug":"12345678_mosquitto","name":next(iter(names))},
               {"slug":"garbage_jk_bms_passive_mqtt_bridge","name":next(iter(names))}]
        self.assertEqual(len(m.supported_addons(items)),2)
    def test_merge_and_never_serialize_secret(self):
        a=raw();safe=m.public_options(a)
        self.assertNotIn("mqttpass",safe);self.assertNotIn("mqttuser",safe)
        result=m.merge_options(a,safe,safe|{"cell_count":12},"local",False)
        self.assertEqual(result["mqttpass"],a["mqttpass"])
        self.assertEqual(result["legacy_ids"],a["legacy_ids"])
        self.assertEqual(result["other"],a["other"])
        self.assertEqual(result["cell_count"],12)
        self.assertEqual(a["cell_count"],16)
        self.assertNotIn("private-secret",repr(m.diagnostic_summary(a,"1.0.0",True,4,3)))
    def test_concurrent_identity_partial_and_broker(self):
        a=raw();safe=m.public_options(a)
        for args,error in [
            ((a|{"cell_count":2},safe,safe,"local",False),"concurrent_change"),
            ((a|{"bridge_id":"other"},safe,safe,"local",False),"identity_changed"),
            ((a,safe,{"cell_count":16},"local",False),"invalid_options"),
            ((a,safe,safe|{"mqttadresse_port":"new.example:1883"},"local",False),"broker_confirmation"),
            ((a,safe,safe|{"mqtt_tls":True},"local",False),"broker_confirmation"),
        ]:
            with self.assertRaisesRegex(m.ConfigError,error):m.merge_options(*args)
        self.assertEqual(m.merge_options(a,safe,safe|{"mqtt_tls":True},"local",True)["mqttpass"],a["mqttpass"])
    def test_endpoints_and_limits(self):
        for v in ["gateway.local:502","192.0.2.10:502","[2001:db8::1]:502"]:
            self.assertEqual(m.endpoint(v),v)
        for v in ["http://a:502","a:0","a:65536","user:pass@a:502","a:502/path","[x]:502","a:502?secret","a :502"]:
            with self.assertRaises(m.ConfigError):m.endpoint(v)
        safe=m.public_options(raw())
        for patch in [{"offline_seconds":9},{"cell_count":17},{"cell_count":True},{"mqtt_tls":1}]:
            with self.assertRaises(m.ConfigError):m.validate_options(safe|patch)

if __name__=="__main__":
    unittest.main()
