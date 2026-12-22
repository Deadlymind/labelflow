// Packs black and white pictures the way fax machines do (CCITT group 4, ITU-T T.6). Every PDF viewer and
// printer reads it, letters take about half the room they need as zip, and there is nothing to wait for.
// Each row only says how its edges differ from the row above.

/** The codes for 0 to 63 dots of one colour in a row. */
const whiteDots =
  "00110101 000111 0111 1000 1011 1100 1110 1111 10011 10100 00111 01000 001000 000011 110100 110101 101010 101011 0100111 0001100 0001000 0010111 0000011 0000100 0101000 0101011 0010011 0100100 0011000 00000010 00000011 00011010 00011011 00010010 00010011 00010100 00010101 00010110 00010111 00101000 00101001 00101010 00101011 00101100 00101101 00000100 00000101 00001010 00001011 01010010 01010011 01010100 01010101 00100100 00100101 01011000 01011001 01011010 01011011 01001010 01001011 00110010 00110011 00110100";
const blackDots =
  "0000110111 010 11 10 011 0011 0010 00011 000101 000100 0000100 0000101 0000111 00000100 00000111 000011000 0000010111 0000011000 0000001000 00001100111 00001101000 00001101100 00000110111 00000101000 00000010111 00000011000 000011001010 000011001011 000011001100 000011001101 000001101000 000001101001 000001101010 000001101011 000011010010 000011010011 000011010100 000011010101 000011010110 000011010111 000001101100 000001101101 000011011010 000011011011 000001010100 000001010101 000001010110 000001010111 000001100100 000001100101 000001010010 000001010011 000000100100 000000110111 000000111000 000000100111 000000101000 000001011000 000001011001 000000101011 000000101100 000001011010 000001100110 000001100111";
/** For 64, 128, 192 … dots. Beyond 1728 both colours share their codes. */
const sharedBlocks = "00000001000 00000001100 00000001101 000000010010 000000010011 000000010100 000000010101 000000010110 000000010111 000000011100 000000011101 000000011110 000000011111";
const whiteBlocks = `11011 10010 010111 0110111 00110110 00110111 01100100 01100101 01101000 01100111 011001100 011001101 011010010 011010011 011010100 011010101 011010110 011010111 011011000 011011001 011011010 011011011 010011000 010011001 010011010 011000 010011011 ${sharedBlocks}`;
const blackBlocks = `0000001111 000011001000 000011001001 000001011011 000000110011 000000110100 000000110101 0000001101100 0000001101101 0000001001010 0000001001011 0000001001100 0000001001101 0000001110010 0000001110011 0000001110100 0000001110101 0000001110110 0000001110111 0000001010010 0000001010011 0000001010100 0000001010101 0000001011010 0000001011011 0000001100100 0000001100101 ${sharedBlocks}`;

/** A code and how many bits it has, in one number. */
const read = (codes: string) => Uint32Array.from(codes.split(" "), (code) => (Number.parseInt(code, 2) << 4) | code.length);
const dots = [read(whiteDots), read(blackDots)];
const blocks = [read(whiteBlocks), read(blackBlocks)];
/** An edge that lies three dots left of the one above it, up to three dots right of it. */
const beside = read("0000010 000010 010 1 011 000011 0000011");
const [skip, spell, end] = read("0001 001 000000000001");
const widest = 2560;

/** `pixels` holds one number for each dot. Below zero is ink: in the pixels of a canvas that is where more than half of a dot is covered. */
export function packInk(pixels: Int32Array, width: number, height: number): Uint8Array<ArrayBuffer> {
  let bytes = new Uint8Array(1024);
  let length = 0;
  let held = 0;
  let waiting = 0;
  const put = (code: number) => {
    const size = code & 15;
    held = (held << size) | (code >> 4);
    waiting += size;
    while (waiting >= 8) {
      waiting -= 8;
      if (length === bytes.length) {
        const more = new Uint8Array(length * 2);
        more.set(bytes);
        bytes = more;
      }
      bytes[length] = held >> waiting;
      length += 1;
    }
    held &= 255;
  };
  const run = (count: number, colour: number) => {
    let left = count;
    for (; left >= widest + 64; left -= widest) put(blocks[colour][widest / 64 - 1]);
    if (left > 63) put(blocks[colour][(left >> 6) - 1]);
    put(dots[colour][left & 63]);
  };

  // Where the colour changes in the row above and in this one. Every row begins white, so changes with an even
  // number turn to black. A few ends behind the last change keep the search within the row.
  let above = new Int32Array(width + 5).fill(width);
  let row = new Int32Array(width + 5);
  for (let y = 0; y < height; y += 1) {
    const start = y * width;
    const stop = start + width;
    let count = 0;
    for (let at = start; at < stop; count += 1) {
      if (count & 1) while (at < stop && pixels[at] < 0) at += 1;
      else while (at < stop && pixels[at] >= 0) at += 1;
      row[count] = at - start;
    }
    row.fill(width, count, count + 4);

    let from = -1;
    let next = 0;
    let match = 0;
    while (from < width) {
      // The first edge above that lies further right and turns to the same colour.
      while (above[match] <= from && above[match] < width) match += 2;
      const [edge, over] = [row[next], above[match]];
      if (above[match + 1] < edge) {
        // The row above has a patch here that this one does not have.
        put(skip);
        from = above[match + 1];
      } else if (Math.abs(edge - over) <= 3) {
        put(beside[edge - over + 3]);
        from = edge;
        next += 1;
        match += match ? -1 : 1;
      } else {
        const last = row[next + 1];
        put(spell);
        run(edge - Math.max(0, from), next & 1);
        run(last - edge, 1 - (next & 1));
        from = last;
        next += 2;
      }
    }
    [above, row] = [row, above];
  }
  put(end);
  put(end);
  // The last bits fill up their byte with zeros.
  if (waiting) put(8 - waiting);
  return bytes.slice(0, length);
}
