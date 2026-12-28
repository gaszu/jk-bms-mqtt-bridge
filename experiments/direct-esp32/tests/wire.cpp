// Synthetic protocol examples constructed from measured envelope facts.
#include "wire_decoder.h"
#include <cassert>
#include <fstream>
#include <vector>
using namespace gaszu_wire;
std::vector<uint8_t> frame(uint8_t address,bool setup=false){
  std::vector<uint8_t> p(319,0);p[0]=address;p[1]=0x10;p[2]=0x16;p[3]=setup?0x1e:0x20;p[5]=1;p[6]=2;
  auto crc=modbus_crc(p.data(),9);p[9]=crc&255;p[10]=crc>>8;
  auto *r=p.data()+11;r[0]=0x55;r[1]=0xaa;r[2]=0xeb;r[3]=0x90;r[4]=setup?1:2;
  for(unsigned j=0;j<16;++j){r[6+2*j]=0xe4;r[7+2*j]=0x0c;} // 3.300 V generated, not captured
  r[70]=255;r[71]=255;r[150]=0x40;r[151]=0xce; // 52.800 V
  r[158]=0x30;r[159]=0xf8;r[160]=255;r[161]=255; // -2 A
  r[173]=55;unsigned sum=0;for(unsigned i=0;i<299;++i)sum+=r[i];r[299]=uint8_t(sum);
  for(unsigned i=0;i<6;++i)p[311+i]=p[i];
  crc=modbus_crc(p.data()+311,6);p[317]=crc&255;p[318]=crc>>8;return p;
}
int main(int argc,char**argv){
  Decoder d; std::vector<Observation> out;
  auto cb=[&](const Observation &v){out.push_back(v);};
  auto feed=[&](const std::vector<uint8_t>&v){for(auto x:v)d.feed(x,cb);};
  if(argc==2){std::ifstream in(argv[1],std::ios::binary);assert(in);char c;while(in.get(c))d.feed(uint8_t(c),cb);assert(d.accepted==16);assert(d.settings==8);assert(out.size()==16);std::array<int,16> counts{};for(auto v:out)++counts[v.address];for(int i=1;i<=4;++i)assert(counts[i]==4);return 0;}
  for(auto b:std::array<uint8_t,5>{1,2,3,4,15})feed(frame(b));
  assert(out.size()==5&&out[4].address==15&&out[0].voltage_mv==52800&&out[0].current_ma==-2000&&out[0].soc==55);
  assert(out[0].json().find("\"cell_16\":3.300")!=std::string::npos);feed(frame(2,true));assert(d.settings==1&&out.size()==5);
  auto bad=frame(3);bad[30]^=1;feed(bad);assert(out.size()==5);feed(frame(3));assert(out.size()==6);
  bad=frame(3);bad[311]=4;auto crc=modbus_crc(bad.data()+311,6);bad[317]=crc&255;bad[318]=crc>>8;feed(bad);assert(out.size()==6);
  bad=frame(3);bad[9]^=1;feed(bad);assert(out.size()==6);
  bad=frame(3);bad.erase(bad.begin()+50);feed(bad);assert(out.size()==6);feed(frame(4));assert(out.size()==7);
  auto no_request=frame(1);no_request.erase(no_request.begin(),no_request.begin()+11);feed(no_request);assert(out.size()==7);
  feed(frame(0));assert(out.size()==7);feed(frame(16));assert(out.size()==7);feed(frame(1));assert(out.size()==8);
  d.reset();bad=frame(3);bad.resize(200);feed(bad);d.reset();feed(frame(2));assert(out.size()==9);
  unsigned fields=0;for(unsigned i=0;i<field_count;++i)assert(visit_field(i,[&](auto,auto,auto,auto){++fields;return true;}));assert(fields==22);
  return 0;
}
