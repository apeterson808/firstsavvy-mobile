export type Side = 'top' | 'bottom' | 'left' | 'right';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Pt {
  x: number;
  y: number;
}

export function anchorOf(rect: Rect, side: Side): Pt {
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  switch (side) {
    case 'top':
      return { x: cx, y: rect.y };
    case 'bottom':
      return { x: cx, y: rect.y + rect.h };
    case 'left':
      return { x: rect.x, y: cy };
    case 'right':
      return { x: rect.x + rect.w, y: cy };
  }
}

export function chooseSides(src: Rect, dst: Rect): { source: Side; target: Side } {
  const scx = src.x + src.w / 2;
  const scy = src.y + src.h / 2;
  const dcx = dst.x + dst.w / 2;
  const dcy = dst.y + dst.h / 2;
  const dx = dcx - scx;
  const dy = dcy - scy;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return { source: dx > 0 ? 'right' : 'left', target: dx > 0 ? 'left' : 'right' };
  }
  return { source: dy > 0 ? 'bottom' : 'top', target: dy > 0 ? 'top' : 'bottom' };
}

function roundedPath(pts: Pt[], radius = 16): string {
  if (pts.length < 2) return '';
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const v1x = p1.x - p0.x;
    const v1y = p1.y - p0.y;
    const v2x = p2.x - p1.x;
    const v2y = p2.y - p1.y;
    const l1 = Math.hypot(v1x, v1y) || 1;
    const l2 = Math.hypot(v2x, v2y) || 1;
    const rr = Math.min(radius, l1 / 2, l2 / 2);
    const a = { x: p1.x - (v1x / l1) * rr, y: p1.y - (v1y / l1) * rr };
    const b = { x: p1.x + (v2x / l2) * rr, y: p1.y + (v2y / l2) * rr };
    d += ` L ${a.x} ${a.y} Q ${p1.x} ${p1.y} ${b.x} ${b.y}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

export function routeEdge(
  src: Rect,
  dst: Rect,
  sourceSide: Side,
  targetSide: Side
): { d: string; mid: Pt } {
  const S = anchorOf(src, sourceSide);
  const T = anchorOf(dst, targetSide);
  let pts: Pt[];

  const srcHorizontal = sourceSide === 'left' || sourceSide === 'right';
  const tgtHorizontal = targetSide === 'left' || targetSide === 'right';

  if (srcHorizontal && tgtHorizontal) {
    const midX = (S.x + T.x) / 2;
    pts = [S, { x: midX, y: S.y }, { x: midX, y: T.y }, T];
  } else if (!srcHorizontal && !tgtHorizontal) {
    const midY = (S.y + T.y) / 2;
    pts = [S, { x: S.x, y: midY }, { x: T.x, y: midY }, T];
  } else if (srcHorizontal) {
    pts = [S, { x: T.x, y: S.y }, T];
  } else {
    pts = [S, { x: S.x, y: T.y }, T];
  }

  return { d: roundedPath(pts), mid: { x: (S.x + T.x) / 2, y: (S.y + T.y) / 2 } };
}
