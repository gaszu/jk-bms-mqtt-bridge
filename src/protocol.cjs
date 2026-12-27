'use strict';
// Community receive-only JK-RS485 protocol. Frame/header/CRC and field mapping
// are based on the community transport/telemetry of Jean-Luc Martinelli /
// Simply Home Energy (see LICENSE and NOTICE.md); no Premium code is included.
const HEADER = Buffer.from([0x55, 0xaa, 0xeb, 0x90]);
// A malformed or unfinished reply cannot grow indefinitely in one session.
const MAX_PENDING = 16384;

// JK body: checksum is byte 299, covering indices 0..298.
function sum8(bytes, end = 299) {
    let n = 0;
    for (let i = 0; i < end; i++) n = (n + bytes[i]) & 255;
    return n;
}
// Modbus CRC16 uses init FFFF / reflected polynomial A001. The ACK
// CRC covers only its own bytes 300..305, independently of the JK body.
function crc16(bytes, first = 0, end = bytes.length) {
    let crc = 65535;
    for (let i = first; i < end; i++) {
        crc ^= bytes[i];
        for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xa001 : 0);
    }
    return crc;
}
function isHeader(buf, at) {
    return buf.length - at >= 4 && buf.subarray(at, at + 4).equals(HEADER);
}
// Recognise only the known 11-byte Modbus polls as delimiters. A partial
// delimiter must survive the TCP chunk boundary; it never supplies identity.
function pollPrefix(buf, at, n) {
    if (n < 1 || n > 11 || buf[at] < 1 || buf[at] > 15) return false;
    const known = [null, 0x10, 0x16, null, 0, 1, 2, 0, 0];
    for (let i = 1; i < Math.min(n, 9); i++) {
        if (i === 3 ? ![0x1e, 0x20].includes(buf[at + i]) : buf[at + i] !== known[i]) return false;
    }
    if (n <= 9) return true;
    const crc = crc16(buf, at, at + 9);
    return buf[at + 9] === (crc & 255) && (n === 10 || buf[at + 10] === (crc >>> 8));
}
function isPoll(buf, at) {
    return buf.length - at >= 11 && pollPrefix(buf, at, 11);
}
function partialDelimiter(buf, at) {
    const n = buf.length - at;
    return (n < 4 && HEADER.subarray(0, n).equals(buf.subarray(at))) ||
        (n < 11 && pollPrefix(buf, at, n));
}
class Framer {
    constructor() { this.pending = Buffer.alloc(0); }
    // Require a following delimiter rather than trusting a TCP packet length.
    // The final buffered reply is intentionally never flushed across a close.
    // This also avoids treating a 310-byte candidate as a 308-byte reply.
    push(chunk, onReply, onDrop) {
        for (let off = 0; off < chunk.length; off += 2048) {
            const b = Buffer.concat([this.pending, chunk.subarray(off, off + 2048)]);
            let i = 0;
            while (i < b.length) {
                if (isPoll(b, i)) { i += 11; continue; }
                if (isHeader(b, i)) {
                    let end = i + 4;
                    while (end < b.length && !isHeader(b, end) && !isPoll(b, end)) end++;
                    if (end === b.length) break;
                    const candidate = b.subarray(i, end);
                    if (candidate.length >= 180) onReply(candidate);
                    else onDrop('short_candidate');
                    i = end;
                    continue;
                }
                if (partialDelimiter(b, i)) break;
                i++;
            }
            this.pending = b.subarray(i);
            if (this.pending.length > MAX_PENDING) {
                onDrop('buffer_limit');
                this.pending = Buffer.alloc(0);
            }
        }
    }
}

// Only addressed 308-byte replies may reach the decoder. A valid 300-byte
// body without its own ACK does not prove which BMS produced it.
function inspect(frame) {
    if (frame.length !== 308) return { reason: 'unsupported_' + frame.length };
    if (!isHeader(frame, 0) || ![1, 2].includes(frame[4])) return { reason: 'header_type' };
    const type = frame[4], address = frame[300];
    if (sum8(frame) !== frame[299]) return { reason: 'checksum' };
    if (address > 15 || frame[301] !== 0x10 || frame[302] !== 0x16 ||
        frame[303] !== (type === 1 ? 0x1e : 0x20) || frame[304] !== 0 || frame[305] !== 1)
        return { reason: 'ack_shape' };
    if (crc16(frame, 300, 306) !== frame.readUInt16LE(306)) return { reason: 'ack_crc' };
    if (type === 1 && frame.readUInt32LE(270) !== address) return { reason: 'setup_address_mismatch' };
    return { type, address };
}

// All values map to the upstream public community DATA buffer parser
// e1e32d6c66126190 at the pinned stage10. Expose read-only measurements;
// unsupported binary codes and invalid SoC are omitted, not coerced to zero.
// [internal key with unit/type suffix, integer format, offset, raw divisor].
// Internal suffix maps into MQTT discovery; offsets are relative to JK body.
const FIELDS = [
    ['Mos_temp_T','i16',144,10], ['Puissance_Totale_W','u32',154,1000],
    ['Courant_total_A','i32',158,1000], ['Sonde_1_temp_T','i16',162,10],
    ['Sonde_2_temp_T','i16',164,10], ['Balance_courant_A','i16',170,1000],
    ['SOC_pourcentage_P','u8',173,1], ['Capacite_restante_Ah','i32',174,1000],
    ['Capacite_batterie_Ah','i32',178,1000], ['Nombre_Cycle_N','i32',182,1],
    ['Cycle_Capacite_Ah','i32',186,1000], ['SOH_pourcentage_P','u8',190,1],
    ['Total_runtime_S','u32',194,1], ['Switch_Charge_B','u8',198,1],
    ['Switch_Decharge_B','u8',199,1], ['Switch_Balance_B','u8',200,1],
    ['Heating_B','u8',215,1], ['Heating_Current_A','i16',236,1000],
    ['Tension_Totale_volt_V','u16',234,100], ['Sonde_3_temp_T','i16',258,10],
    ['Sonde_4_temp_T','i16',256,10], ['charge_status_time_S','u16',278,1],
    ['charge_status_N','u8',280,1]
];
const READ = { i16:'readInt16LE', u16:'readUInt16LE', i32:'readInt32LE', u32:'readUInt32LE', u8:'readUInt8' };
// Called only after inspect(DATA) succeeds, with 1..16 verified/configured
// cells. No missing value is invented; complete-cell statistics require
// all expected cell voltages, and per-cell resistance is the BMS's report.
function decodeData(frame, cellCount) {
    const result = {};
    for (const [key, type, offset, scale] of FIELDS) {
        const value = frame[READ[type]](offset) / scale;
        if (key.endsWith('_B') && value !== 0 && value !== 1) continue;
        if (key.endsWith('_P') && value > 100) continue;
        result[key] = value;
    }
    const balance = frame[172];
    // Upstream scales this raw status by 100. Only known 0/100 codes
    // are published; do not assume any other code is an on/off state.
    if ([0, 100].includes(balance)) result.Balance_Action_B = balance / 100;
    const cells = [];
    for (let i = 0; i < cellCount; i++) {
        const voltage = frame.readUInt16LE(6 + 2*i) / 1000;
        if (voltage > 0) {
            cells.push({ index: i+1, voltage });
            result['Cell_' + (i+1) + '_volt_V'] = voltage;
            const r = frame.readInt16LE(80 + 2*i) / 1000;
            if (r >= 0) result['Cell_' + (i+1) + '_ohm_R'] = r;
        }
    }
    result.cell_count_used_N = cellCount;
    if (cells.length === cellCount) {
        const min = cells.reduce((a,b) => a.voltage <= b.voltage ? a : b);
        const max = cells.reduce((a,b) => a.voltage >= b.voltage ? a : b);
        result.cell_voltage_average_V = Number((cells.reduce((s,c) => s+c.voltage, 0) / cellCount).toFixed(3));
        result.cell_voltage_delta_V = Number((max.voltage-min.voltage).toFixed(3));
        result.cell_voltage_min_value_V = min.voltage;
        result.cell_voltage_max_value_V = max.voltage;
        result.cell_voltage_min_number_N = min.index;
        result.cell_voltage_max_number_N = max.index;
    }
    // DRY contact states are not decoded here: FW/model validation pending.
    return result;
}
module.exports = { Framer, inspect, decodeData, crc16, sum8 };
