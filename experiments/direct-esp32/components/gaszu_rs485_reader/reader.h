// SPDX-License-Identifier: MIT
#pragma once
#include "esphome/core/component.h"
#include "esphome/core/hal.h"
#include "esphome/components/uart/uart.h"
#include "esphome/components/mqtt/mqtt_client.h"
#include "freshness.h"
#include "wire_decoder.h"
#include <array>
#include <cstdio>
#include <string>
namespace esphome::gaszu_rs485_reader {
/*
 * FUTURE CONTROL EXTENSION — DESIGN ONLY, COMPILED OUT BY OMISSION.
 * This RX-only component deliberately does not inherit or instantiate a
 * command transport, register map or MQTT command subscriber. A future
 * separate component must implement verified independent RS485-1 or another
 * separately authorized transport; never turn this RS485-2 sniffer into a
 * second master while YamBMS owns the bus. The validator rejects TX and
 * automatic direction control in this component even if comments are removed.
 *
 * Proposed integration boundary (pseudocode, not callable C++):
 *   CommandRequest { pack_identity; field; requested_value; request_id; }
 *   validate model + hardware + firmware + independent transport ownership
 *   resolve only manufacturer-documented, approved writable field descriptor
 *   validate supported units/range and current configuration/read freshness
 *   show exact old/new value and obtain explicit confirmation and authorization
 *   execute through dedicated authenticated controller, one operation at a time
 *   read back the field; report confirmed, rejected, timeout, or uncertain
 *   on timeout no automatic repeat; reconcile fresh readback before retry
 *
 * Implementation belongs in a DIFFERENT component; removing this block or
 * a YAML comment cannot enable it. No arbitrary raw writes, resets, safety
 * protection bypass, or MQTT payload-to-register passthrough are permitted.
 * See CONTROL-FUTURE.md for opt-in/transport and test requirements.
 */
class Reader : public Component, public uart::UARTDevice {
 public:
  void set_bridge_id(std::string id){bridge_id_=std::move(id);}
  void set_discovery_prefix(std::string prefix){discovery_=std::move(prefix);}
  void set_freshness_ms(uint32_t ms){freshness_ms_=ms; freshness_=gaszu_wire::Freshness(ms);}
  void loop() override {
    auto *client=mqtt::global_mqtt_client;
    if (!client || !client->is_connected()) {
      freshness_.disconnect(); reset_address_=0; published_.fill(false); discover_index_.fill(0); detected_.fill(false);
    } else if(!freshness_.ready()) {
      // Reset prior per-address retained availability before admitting fresh frames.
      // Rate limit setup to one address per loop; retries never create telemetry.
      if(reset_address_<16 && send(base(reset_address_)+"/status","offline",true)) ++reset_address_;
      if(reset_address_==16 && send(bridge_id_+"/status","online",true)){ freshness_.connected(); decoder_.reset(); }
    }
    const uint32_t now=millis();
    // A long observed UART idle interval cannot bridge partial transactions.
    // 319 bytes at 115200 baud take ~28 ms; 250 ms tolerates loop scheduling.
    if(uint32_t(now-last_byte_ms_)>=250u) decoder_.reset();
    // Limit receiver work per main loop. No TX method is called or configured.
    for (unsigned n=0;n<512 && available();++n) {
      uint8_t byte=0;
      if (!read_byte(&byte)) break;
      last_byte_ms_=now;
      decoder_.feed(byte,[&](const gaszu_wire::Observation &value){
        if(freshness_.ready()) { detected_[value.address]=true; publish_observation(value,now); }
      });
    }
    if(freshness_.ready()) for(uint8_t a=1;a<16;++a) {
      if(detected_[a] && discover_index_[a]<gaszu_wire::field_count) {
        if(discover(a,discover_index_[a])) ++discover_index_[a];
        break; // bounded discovery work per loop, retry failed field in place
      }
    }
    if(freshness_.ready()) for(uint8_t a=1;a<16;++a) {
      if(published_[a] && !freshness_.fresh(a,now) && send(base(a)+"/status","offline",true)) {
        published_[a]=false; send(base(a)+"/reason","stale_valid_data",true);
      }
    }
  }
 private:
  std::string base(uint8_t a) const {return bridge_id_+"/bms/"+std::to_string(a);}
  bool send(const std::string &topic,const std::string &value,bool retain) {
    auto *c=mqtt::global_mqtt_client;
    return c && c->is_connected() && c->publish(topic,value,1,retain);
  }
  bool field(uint8_t a,const char *key,const char *label,const char *unit,const char *device_class){
    const std::string b=base(a), id=bridge_id_+"_bms_"+std::to_string(a)+"_"+key;
    const std::string config="{\"name\":\""+std::string(label)+"\",\"unique_id\":\""+id+"\",\"state_topic\":\""+b+"/state\",\"value_template\":\"{{ value_json."+key+" }}\",\"unit_of_measurement\":\""+unit+"\",\"device_class\":\""+device_class+"\",\"state_class\":\"measurement\",\"expire_after\":"+std::to_string((freshness_ms_+999)/1000)+",\"availability_mode\":\"all\",\"availability\":[{\"topic\":\""+bridge_id_+"/status\"},{\"topic\":\""+b+"/status\"}],\"device\":{\"identifiers\":[\""+bridge_id_+"_bms_"+std::to_string(a)+"\"],\"name\":\"GASZU bench BMS "+std::to_string(a)+"\",\"manufacturer\":\"GASZU\"}}";
    return send(discovery_+"/sensor/"+id+"/config",config,true);
  }
  bool discover(uint8_t a,unsigned index){
    // Only independently corroborated fields are enabled by the wire module.
    // Field-level discovery is explicit; no made-up placeholder measurement.
    return gaszu_wire::visit_field(index,[&](const char *key,const char *label,const char *unit,const char *cls){
      return field(a,key,label,unit,cls);
    });
  }
  void publish_observation(const gaszu_wire::Observation &v,uint32_t now){
    const uint8_t a=v.address;
    if(a>=16) return;
    if(discover_index_[a]!=gaszu_wire::field_count)return;
    // Real state first, availability second, state not retained. If MQTT accepts
    // neither, no freshness is renewed. HA expire_after is a second guard.
    if(!send(base(a)+"/state",v.json(),false))return;
    freshness_.observe(a,now);
    if(!published_[a] && send(base(a)+"/status","online",true)) {
      published_[a]=true; send(base(a)+"/reason","valid_frame",true);
    }
  }
  std::string bridge_id_,discovery_;
  uint32_t freshness_ms_=30000;
  gaszu_wire::Freshness freshness_;
  gaszu_wire::Decoder decoder_;
  uint8_t reset_address_=0;
  uint32_t last_byte_ms_=0;
  std::array<bool,16> published_{},detected_{};
  std::array<unsigned,16> discover_index_{};
};
}
