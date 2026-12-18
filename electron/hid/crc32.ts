// Standard IEEE 802.3 CRC-32 used by DualSense Bluetooth HID reports
// Matches Linux kernel drivers/hid/hid-playstation.c

const CRC32_TABLE = new Uint32Array(256);

for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC32_TABLE[i] = c >>> 0;
}

export const PS_INPUT_CRC32_SEED = 0xa1;
export const PS_OUTPUT_CRC32_SEED = 0xa2;
export const PS_FEATURE_CRC32_SEED = 0xa3;

export function dualsenseCrc32(seed: number, data: Uint8Array, length: number): number {
  let crc = 0xffffffff;
  crc = CRC32_TABLE[(crc ^ (seed & 0xff)) & 0xff] ^ (crc >>> 8);
  for (let i = 0; i < length; i++) {
    crc = CRC32_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (~crc) >>> 0;
}
