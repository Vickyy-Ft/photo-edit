'use strict';

// QuickTime Photo-JPEG stores each frame as an independent JPEG sample.
function createQuickTimeMovie(frames, width, height, fps) {
  function numbers(byteWidth, values) {
    const bytes = new Uint8Array(byteWidth * values.length);
    const view = new DataView(bytes.buffer);
    values.forEach((value, index) => {
      if (byteWidth === 2) view.setUint16(index * byteWidth, value);
      else view.setUint32(index * byteWidth, value);
    });
    return bytes;
  }

  const u16 = (...values) => numbers(2, values);
  const u32 = (...values) => numbers(4, values);
  const ascii = value => new TextEncoder().encode(value);
  const size = part => part.size ?? part.byteLength;
  const atom = (type, ...parts) => new Blob([
    u32(8 + parts.reduce((total, part) => total + size(part), 0)),
    ascii(type),
    ...parts
  ]);

  const matrix = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
  const duration = frames.length;
  const ftyp = atom('ftyp', ascii('qt  '), u32(0), ascii('qt  '));
  let offset = ftyp.size + 8;
  const offsets = frames.map(frame => {
    const start = offset;
    offset += frame.size;
    return start;
  });
  const movieHeader = atom('mvhd',
    u32(0, 0, 0, fps, duration, 0x10000), u16(0x100, 0), u32(0, 0), matrix,
    u32(0, 0, 0, 0, 0, 0, 2)
  );
  const trackHeader = atom('tkhd',
    u32(7, 0, 0, 1, 0, duration, 0, 0), u16(0, 0, 0, 0),
    matrix, u32(width * 65536, height * 65536)
  );
  const compressorName = new Uint8Array(32);
  compressorName[0] = 10;
  compressorName.set(ascii('Photo-JPEG'), 1);
  const jpeg = atom('jpeg',
    new Uint8Array(6), u16(1, 0, 0), u32(0, 0, 0), u16(width, height),
    u32(72 * 65536, 72 * 65536, 0), u16(1), compressorName, u16(24, 0xffff)
  );
  const samples = atom('stbl',
    atom('stsd', u32(0, 1), jpeg),
    atom('stts', u32(0, 1, duration, 1)),
    atom('stsc', u32(0, 1, 1, 1, 1)),
    atom('stsz', u32(0, 0, duration, ...frames.map(frame => frame.size))),
    atom('stco', u32(0, duration, ...offsets))
  );
  const videoInfo = atom('minf',
    atom('vmhd', u32(1), u16(0, 0, 0, 0)),
    atom('hdlr', u32(0), ascii('dhlrurl '), u32(0, 0, 0), new Uint8Array(1)),
    atom('dinf', atom('dref', u32(0, 1), atom('url ', u32(1)))),
    samples
  );
  const media = atom('mdia',
    atom('mdhd', u32(0, 0, 0, fps, duration), u16(0, 0)),
    atom('hdlr', u32(0), ascii('mhlrvide'), u32(0, 0, 0), new Uint8Array(1)),
    videoInfo
  );
  return new Blob([
    ftyp,
    atom('mdat', ...frames),
    atom('moov', movieHeader, atom('trak', trackHeader, media))
  ], {type:'video/quicktime'});
}
