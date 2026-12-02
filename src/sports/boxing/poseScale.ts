type Point = { x: number; y: number };

export function createPoseScale(left: Point, right: Point, aspect: number) {
  const width = Math.hypot((left.x - right.x) * aspect, left.y - right.y);
  // At smaller sizes, a few pixels of landmark noise can look like a gesture.
  if (!Number.isFinite(width) || width < 0.035) return null;
  const centerX = (left.x + right.x) / 2;
  const centerY = (left.y + right.y) / 2;
  return {
    width,
    normalize(point: Point) {
      return {
        x: (centerX - point.x) * aspect / width,
        y: (centerY - point.y) / width,
      };
    },
  };
}
