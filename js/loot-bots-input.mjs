// Screen coordinates become logical arena pixels before fitting the game world.
export function arenaPoint(x, y, rect, sideways = false) {
  return sideways ? { x: y - rect.top, y: rect.right - x } : { x: x - rect.left, y: y - rect.top };
}

export function thumbDirection(x, y, radius = 42, deadZone = 5) {
  const length = Math.hypot(x, y);
  if (length <= deadZone) return { x: 0, y: 0 };
  const amount = Math.min(1, (length - deadZone) / (radius - deadZone));
  return { x: x / length * amount, y: y / length * amount };
}
