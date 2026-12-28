// Host behavioral test of actual adapter, with fake UART and MQTT API.
#define main wire_regression_main
#include "wire.cpp"
#undef main
#include "reader.h"
int main(){
 using namespace esphome; using namespace esphome::gaszu_rs485_reader;
 mqtt::MQTTClientComponent broker; mqtt::global_mqtt_client=&broker;
 Reader r; r.set_bridge_id("bench");r.set_discovery_prefix("homeassistant");r.set_freshness_ms(10000);
 auto steps=[&](unsigned n){for(unsigned j=0;j<n;++j){r.loop();++clock_ms;}};
 auto data=[&](int a){for(auto x:frame(a))r.rx.push_back(x);};
 auto count=[&](std::string t,std::string p){unsigned n=0;for(auto &m:broker.messages)if(m.topic==t&&m.payload==p)++n;return n;};
 steps(17);assert(count("bench/status","online")==1);assert(count("bench/bms/2/status","offline")==1);
 data(2);steps(24);data(2);steps(1);assert(count("bench/bms/2/status","online")==1);
 assert(count("bench/bms/3/status","online")==0);unsigned configs=0,states=0;for(auto&m:broker.messages){if(m.topic.find("/config")!=std::string::npos){assert(m.retain);++configs;}if(m.topic=="bench/bms/2/state"){assert(!m.retain);assert(m.payload.find("\"soc\":55")!=std::string::npos);++states;}}assert(configs==22&&states==1);
 data(3);steps(24);data(3);steps(1);assert(count("bench/bms/3/status","online")==1);
 clock_ms+=9900;data(3);steps(1);clock_ms+=100;steps(1);assert(count("bench/bms/2/status","offline")==2);assert(count("bench/bms/3/status","offline")==1);
 broker.connected=false;steps(2);data(3);steps(1);broker.connected=true;steps(17);assert(count("bench/status","online")==2);assert(count("bench/bms/3/status","offline")==2);assert(count("bench/bms/3/status","online")==1);
 data(3);steps(24);broker.fail=true;data(3);steps(2);assert(count("bench/bms/3/status","online")==1);broker.fail=false;data(3);steps(1);assert(count("bench/bms/3/status","online")==2);
}
