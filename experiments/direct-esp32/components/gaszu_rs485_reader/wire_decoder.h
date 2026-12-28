#pragma once
// Independently derived experimental profile: manufacturer register types,
// verified real capture envelope and independent BLE comparison. Licensing
// review required before a complete MIT release; do not treat as production.
#include <array>
#include <cstddef>
#include <cstdint>
#include <cstdio>
#include <string>
namespace gaszu_wire {
struct Observation {
  uint8_t address=0,soc=0;
  uint32_t voltage_mv=0;
  int32_t current_ma=0;
  std::array<uint16_t,16> cells{};
  std::string json() const {
    char buf[128]; std::snprintf(buf,sizeof(buf),"{\"voltage\":%.3f,\"current\":%.3f,\"soc\":%u",voltage_mv/1000.,current_ma/1000.,unsigned(soc));
    std::string out(buf);
    uint16_t lo=65535,hi=0;
    for (unsigned n=0;n<cells.size();++n){
      if(cells[n]<lo)lo=cells[n];
      if(cells[n]>hi)hi=cells[n];
      std::snprintf(buf,sizeof(buf),",\"cell_%u\":%.3f",n+1,cells[n]/1000.);out+=buf;
    }
    std::snprintf(buf,sizeof(buf),",\"min_cell\":%.3f,\"max_cell\":%.3f,\"cell_delta\":%.3f}",lo/1000.,hi/1000.,(hi-lo)/1000.);out+=buf;return out;
  }
};
constexpr unsigned field_count=22;
template<class F> bool visit_field(unsigned i,F f){
  switch(i){
    case 0:return f("voltage","Pack voltage","V","voltage");
    case 1:return f("current","Pack current","A","current");
    case 2:return f("soc","State of charge","%","battery");
    case 19:return f("min_cell","Minimum cell voltage","V","voltage");
    case 20:return f("max_cell","Maximum cell voltage","V","voltage");
    case 21:return f("cell_delta","Cell voltage difference","V","voltage");
    default:if(i>=3&&i<19){const std::string n=std::to_string(i-2);return f(("cell_"+n).c_str(),("Cell "+n+" voltage").c_str(),"V","voltage");}return false;
  }
}
inline uint16_t modbus_crc(const uint8_t *p,size_t n){
  uint16_t v=0xffff; for(size_t i=0;i<n;++i){v^=p[i]; for(unsigned j=0;j<8;++j)v=(v&1u)?uint16_t((v>>1)^0xa001u):uint16_t(v>>1);} return v;
}
inline uint16_t little16(const uint8_t *p){return uint16_t(p[0])|(uint16_t(p[1])<<8);}
inline uint32_t little32(const uint8_t *p){return uint32_t(p[0])|(uint32_t(p[1])<<8)|(uint32_t(p[2])<<16)|(uint32_t(p[3])<<24);}
// Signed conversion explicitly follows the manufacturer's INT32 definition;
// avoid implementation-defined narrowing from an arbitrary unsigned value.
inline int32_t signed32(const uint8_t *p){const uint32_t n=little32(p);return int32_t(n<=0x7fffffffu?int64_t(n):int64_t(n)-0x100000000ll);}
class Decoder {
 public:
  static constexpr size_t length=319;  // 11-byte request + 300-byte data + 8-byte echo
  void reset(){used_=0;}
  uint32_t accepted=0, settings=0, rejected=0;
  template<class F> void feed(uint8_t byte,F emit){
    data_[used_++]=byte;
    if(used_<length)return;
    const uint8_t *p=data_.data(),*record=p+11,*ack=record+300;
    // Real captures show function 0x10, one register, zero data value, with
    // two checked CRCs and the first six request bytes echoed in the ACK.
    // Restrict to the observed 0x1620 DATA and 0x161e SETUP subprofiles.
    bool request = p[0]>=1&&p[0]<=15&&p[1]==0x10&&p[2]==0x16&&
        (p[3]==0x20||p[3]==0x1e)&&p[4]==0&&p[5]==1&&p[6]==2&&p[7]==0&&p[8]==0;
    bool record_marker=record[0]==0x55&&record[1]==0xaa&&record[2]==0xeb&&record[3]==0x90&&record[5]==0&&record[4]==(p[3]==0x20?2:1);
    bool checked=request&&record_marker&&modbus_crc(p,11)==0&&modbus_crc(ack,8)==0;
    if(checked){
      unsigned sum=0;for(size_t i=0;i<299;++i)sum+=record[i];
      checked=uint8_t(sum)==record[299];
      for(size_t i=0;i<6;++i)checked=checked&&(p[i]==ack[i]);
    }
    if(checked){
      if(p[3]==0x1e)++settings;
      else{
        Observation out;
        if(decode(record,p[0],out)){++accepted;emit(out);}else ++rejected;
      }
      used_=0; return;
    }
    if(request&&record_marker)++rejected;
    // A bad or partial record is never associated with a later request. Search
    // for the next exact contiguous request and validated response. Bounded
    // memory even for noise, gaps, or an unsupported protocol variant.
    for(size_t i=1;i<length;++i)data_[i-1]=data_[i];
    --used_;
  }
 private:
  static bool decode(const uint8_t *record,uint8_t address,Observation &v){
    // V1.1 public register map 0x1200 + observed six-byte record prefix.
    // Only the captured 16-cell profile is enabled; other masks require evidence.
    if(little32(record+70)!=0xffffu||record[173]>100)return false;
    v.address=address;v.soc=record[173];v.voltage_mv=little32(record+150);v.current_ma=signed32(record+158);
    if(v.voltage_mv==0||v.voltage_mv==0xffffffffu)return false;
    for(size_t i=0;i<v.cells.size();++i){v.cells[i]=little16(record+6+2*i);if(v.cells[i]==0||v.cells[i]==0xffffu)return false;}
    return true;
  }
  std::array<uint8_t,length> data_{};size_t used_=0;
};
}
