// Tiny offline pixel brush. Run with Node 22+, no native or npm dependencies.
// Colors are #rrggbb or #rrggbbaa. Positive Y points down, as in the game.
const { deflateSync, crc32 } = require('node:zlib');
const { writeFileSync } = require('node:fs');
const { round, min, max, ceil, floor, abs } = Math;
const colors = new Map();
function rgba(s) {
  if (typeof s === 'number') return s;
  if (!colors.has(s)) {
    const c = s.replace('#', '');
    if (!/^[a-f0-9]{6}([a-f0-9]{2})?$/i.test(c)) throw new Error('Color: ' + s);
    colors.set(s, parseInt(c.length === 6 ? c + 'ff' : c, 16));
  }
  return colors.get(s);
}

function chunk(type, data) {
  const buf = Buffer.alloc(12 + data.length);
  buf.writeUInt32BE(data.length);
  buf.write(type, 4);
  data.copy(buf, 8);
  buf.writeUInt32BE(crc32(buf.subarray(4, -4)), buf.length - 4);
  return buf;
}

class Surface {
  constructor(w, h, ox = 0, oy = 0) {
    this.w = w; this.h = h;
    this.ox = ox; this.oy = oy;
    this.data = new Uint32Array(w * h);
  }
  dot(x, y, color) {
    const i = round(x) + this.ox, j = round(y) + this.oy;
    if (i >= 0 && i < this.w && j >= 0 && j < this.h) this.data[j * this.w + i] = rgba(color);
  }
  box(x, y, w, h, color) {
    const x1 = max(0, round(x) + this.ox), x2 = min(this.w, round(x + w) + this.ox);
    const y1 = max(0, round(y) + this.oy), y2 = min(this.h, round(y + h) + this.oy);
    if (x2 <= x1) return;
    const c = rgba(color);
    for (let j = y1; j < y2; j++) this.data.fill(c, j * this.w + x1, j * this.w + x2);
  }
  line(x0, y0, x1, y1, color, size = 1) {
    const n = max(1, ceil(max(abs(x0 - x1), abs(y0 - y1))));
    if (!Number.isFinite(n)) throw new Error('Invalid line coordinates');
    const offset = floor(size / 2);
    const c = rgba(color);
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
      if (size === 1) this.dot(x, y, c);
      else this.box(x - offset, y - offset, size, size, c);
    }
  }
  path(color, ...points) {
    for (let i = 2; i < points.length; i += 2) this.line(points[i-2], points[i-1], points[i], points[i+1], color);
  }
  poly(color, ...points) {
    const c = rgba(color);
    let top = Infinity, bottom = -Infinity;
    for (let i = 1; i < points.length; i += 2) {
      top = min(top, points[i]);
      bottom = max(bottom, points[i]);
    }
    const intersections = [];
    for (let y = floor(top); y < ceil(bottom); y++) {
      intersections.length = 0;
      for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
        const ay = points[i+1], by = points[j+1];
        if ((ay > y + 0.5) === (by > y + 0.5)) continue;
        intersections.push(points[i] + (points[j] - points[i]) * (y + 0.5 - ay) / (by - ay));
      }
      intersections.sort((a, b) => a - b);
      for (let i = 0; i < intersections.length; i += 2) {
        const x = round(intersections[i]);
        this.box(x, y, round(intersections[i+1]) - x, 1, c);
      }
    }
  }
  oval(x, y, rx, ry, color) {
    for (let i = -floor(ry); i <= ry; i++) {
      const r = round(rx * Math.sqrt(1 - (i / (ry + 0.15)) ** 2));
      this.box(x-r, y+i, 2*r+1, 1, color);
    }
  }
  stamp(x, y, grid, palette) {
    for (let j = 0; j < grid.length; j++) {
      for (let i = 0; i < grid[j].length; i++) {
        const key = grid[j][i];
        if (key !== '.') this.dot(x+i, y+j, palette[key]);
      }
    }
  }
  draw(sprite, x, y, scale = 1) {
    for (let j = 0; j < sprite.h; j++) {
      for (let i = 0; i < sprite.w; i++) {
        const c = sprite.data[j * sprite.w + i];
        if (c) this.box(x+(i-sprite.ox)*scale, y+(j-sprite.oy)*scale, scale, scale, c);
      }
    }
  }
  outline(color) {
    const c = rgba(color), pixels = this.data.slice();
    for (let j = 1; j < this.h-1; j++) {
      for (let i = 1; i < this.w-1; i++) {
        const index = j * this.w + i;
        if (!pixels[index] && (pixels[index-1] || pixels[index+1] || pixels[index-this.w] || pixels[index+this.w])) {
          this.data[index] = c;
        }
      }
    }
    return this;
  }
  trim() {
    let x0 = this.w, x1 = 0, y0 = this.h, y1 = 0;
    for (let i = 0; i < this.data.length; i++) {
      if (!this.data[i]) continue;
      const x = i % this.w, y = floor(i / this.w);
      x0 = min(x0, x); x1 = max(x1, x);
      y0 = min(y0, y); y1 = max(y1, y);
    }
    if (x0 === 0 || y0 === 0 || x1 === this.w-1 || y1 === this.h-1) throw new Error('Clipped sprite');
    const cropped = new Surface(x1-x0+1, y1-y0+1, this.ox-x0, this.oy-y0);
    for (let j = y0; j <= y1; j++) {
      cropped.data.set(this.data.subarray(j*this.w+x0, j*this.w+x1+1), (j-y0)*cropped.w);
    }
    return cropped;
  }
  save(file) {
    const header = Buffer.alloc(13);
    header.writeUInt32BE(this.w, 0);
    header.writeUInt32BE(this.h, 4);
    header[8] = 8; header[9] = 6;
    const raw = Buffer.alloc((this.w * 4 + 1) * this.h);
    for (let i = 0; i < this.data.length; i++) raw.writeUInt32BE(this.data[i], i*4+1+floor(i/this.w));
    writeFileSync(file, Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'),
      chunk('IHDR', header), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
  }
}

// Work in a bone's local coordinate system without rotating a finished sprite.
function pen(image, x, y, angle = 0, scale = 1, depth = 1) {
  const c = Math.cos(angle) * scale, s = Math.sin(angle) * scale;
  function point(dx, dy) { return [x + dx*c*depth - dy*s, y + dy*c + dx*s*depth]; }
  function points(p) {
    const a = [];
    for (let i = 0; i < p.length; i += 2) a.push(...point(p[i], p[i+1]));
    return a;
  }
  return {
    point,
    dot: (color, a, b) => image.dot(...point(a, b), color),
    line: (color, a, b, u, v, size) => image.line(...point(a, b), ...point(u, v), color, size),
    path: (color, ...p) => image.path(color, ...points(p)),
    poly: (color, ...p) => image.poly(color, ...points(p))
  };
}
module.exports = { Surface, pen, rgba };
