import { world, type Aim } from '@qows/contracts';
import { clamp, type Point } from '@qows/sim';

export interface Viewport {
  left: number;
  top: number;
  width: number;
  height: number;
}

// Physical pointer coordinates are independent of text direction and device DPR.
export function pointerWorld(point: Point, rect: Viewport): Point | null {
  const scale = Math.min(1, rect.width / world.width, rect.height / world.height);
  if (scale <= 0) return null;
  const x = (point.x - rect.left - (rect.width - world.width * scale) / 2) / scale;
  const y = (point.y - rect.top - (rect.height - world.height * scale) / 2) / scale;
  return x < 0 || x > world.width || y < 0 || y > world.height ? null : { x, y };
}

export function aimFromDrag(previous: Aim, pivot: Point, pointer: Point): Aim {
  const dx = pointer.x - pivot.x,
    dy = pointer.y - pivot.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 8) return previous;
  return {
    angle: clamp(Math.round((Math.atan2(-dy, Math.abs(dx)) * 180) / Math.PI), 5, 85),
    power: clamp(Math.round(distance / 3.4), 10, 100),
    direction: dx === 0 ? previous.direction : dx < 0 ? -1 : 1,
  };
}
