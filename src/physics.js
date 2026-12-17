// World units are CSS-independent pixels and seconds. Positive Y points down.
const Physics = (() => {
  const STEP = 1 / 120;
  // Contact covers 34 pixels in 39% of the authored run loop.
  const STRIDE_PHASE = Math.PI * 2 * .39 / 34;
  const GRAVITY = 1520;
  const JUMP_SPEED = 575;
  const CLIMB_SPEED = 540;
  const STEP_HEIGHT = 100;
  const COLUMN_HEIGHT = 150;
  const EPSILON = 1e-6;

  // Cut a fraction of the remaining rise on release. The cut fades out
  // towards the apex, so a deliberate press clears a 100 px tier on touch.
  function releaseJump(vy) {
    if (vy >= 0) return vy;
    const ascent = Math.min(1, -vy / JUMP_SPEED);
    return vy * (1 - .25 * ascent ** 3);
  }

  function approach(value, target, delta) {
    return value + Math.max(-delta, Math.min(target - value, delta));
  }

  // Sweep each axis up to the first blocking plane. Direction is determined
  // from the previous position, never from the center after penetration.
  function moveX(body, dx, platforms) {
    const start = body.x;
    let end = start + dx;
    let side = 0;
    for (const p of platforms) {
      if (p.type !== 'wall' || body.y + body.h <= p.y || body.y >= p.y + p.h) continue;
      const left = p.x - body.w, right = p.x + p.w;
      if (start <= left + EPSILON && end >= left) {
        end = left;
        side = 1;
      } else if (start >= right - EPSILON && end <= right) {
        end = right;
        side = -1;
      }
    }
    body.x = end;
    return side;
  }

  // Returns the supporting surface, or null when airborne. A one-way
  // surface only catches feet crossing from above, never snaps up from below.
  function moveY(body, dy, platforms, skipOneWay = false) {
    const start = body.y;
    let end = start + dy;
    let support = null;
    for (const p of platforms) {
      if (body.x + body.w <= p.x || body.x >= p.x + p.w) continue;
      if (p.type === 'plat' && (skipOneWay || dy < 0)) continue;
      const top = p.y - body.h;
      const bottom = p.y + p.h;
      if (dy >= 0 && start <= top + EPSILON && end >= top) {
        end = top;
        support = p;
      } else if (dy < 0 && start >= bottom - EPSILON && end <= bottom) {
        end = bottom;
        body.vy = 0;
      }
    }
    body.y = end;
    if (support) body.vy = 0;
    return support;
  }

  // Clip the sight segment to the X interval of each wall. A diagonal
  // over a column can be clear even when its bounding box isn't.
  function visible(x1, y1, x2, y2, platforms) {
    for (const p of platforms) {
      if (p.type !== 'wall' || Math.max(x1, x2) <= p.x || Math.min(x1, x2) >= p.x + p.w) continue;
      let a = y1, b = y2;
      if (x1 !== x2) {
        const t1 = (p.x - x1) / (x2 - x1);
        const t2 = (p.x + p.w - x1) / (x2 - x1);
        a = y1 + (y2 - y1) * Math.max(0, Math.min(t1, t2));
        b = y1 + (y2 - y1) * Math.min(1, Math.max(t1, t2));
      }
      if (Math.max(a, b) > p.y && Math.min(a, b) < p.y + p.h) return false;
    }
    return true;
  }

  function ledge(body, dir, platforms, released = null) {
    const reach = dir > 0 ? body.x + body.w : body.x;
    let nearest = 18;
    let result = null;
    for (const p of platforms) {
      if (p.type === 'floor' || Math.abs(body.y + 14 - p.y) >= 22) continue;
      const cornerX = dir > 0 ? p.x : p.x + p.w;
      if (released && released.cornerX===cornerX && released.cornerY===p.y) continue;
      const gap = (cornerX - reach) * dir;
      if (gap < -2 || gap >= nearest) continue;
      const x = dir > 0 ? cornerX - body.w : cornerX;
      const y = p.y - 6;
      // No snapping through a solid object or into a neighboring wall.
      if (platforms.some(q => q.type === 'wall' && x < q.x + q.w && x + body.w > q.x &&
          y < q.y + q.h && y + body.h > q.y)) continue;
      nearest = gap;
      result = { x, y, cornerX, cornerY: p.y, dir };
    }
    return result;
  }

  return { STEP, STRIDE_PHASE, GRAVITY, JUMP_SPEED, CLIMB_SPEED, STEP_HEIGHT, COLUMN_HEIGHT, releaseJump, approach, moveX, moveY, visible, ledge };
})();
