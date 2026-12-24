// Every playlist and song gets its own colour, worked out from its name

export function hueFor(text) {
  let hue = 0;
  for (const ch of text) hue = (hue * 31 + ch.charCodeAt(0)) % 360;
  return hue;
}

export function gradientFor(text) {
  const hue = hueFor(text);
  return `linear-gradient(135deg, hsl(${hue} 60% 45%), hsl(${(hue + 50) % 360} 60% 28%))`;
}
