import * as THREE from 'three';

export const SYNODIC_MONTH = 29.530588853;
export const MS_PER_DAY = 1000 * 60 * 60 * 24;
export const KNOWN_NEW_MOON_UTC = Date.UTC(2000, 0, 6, 18, 14, 0);

export const MOON_TEXTURE = new THREE.TextureLoader().load(
  'https://threejs.org/examples/textures/planets/moon_1024.jpg'
);
MOON_TEXTURE.colorSpace = THREE.SRGBColorSpace;

export const SPARKLE_DOTS = Array.from({ length: 260 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  top: `${(i * 53) % 100}%`,
  size: `${1 + ((i * 7) % 5)}px`,
  dur: `${2 + ((i * 11) % 32) / 10}s`,
  delay: `${((i * 17) % 120) / 10}s`,
}));

export function getMoonData(date = new Date()) {
  const daysSinceKnownNewMoon = (date.getTime() - KNOWN_NEW_MOON_UTC) / MS_PER_DAY;
  const age = ((daysSinceKnownNewMoon % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH;
  const phaseAngle = (2 * Math.PI * age) / SYNODIC_MONTH;
  const illumination = 0.5 * (1 - Math.cos(phaseAngle));
  const daysToFull = ((SYNODIC_MONTH / 2) - age + SYNODIC_MONTH) % SYNODIC_MONTH;
  return { age, phaseAngle, illumination, daysToFull };
}

export function phaseNameFromAge(age) {
  const p = age / SYNODIC_MONTH;
  if (p < 0.03 || p >= 0.97) return 'New Moon';
  if (p < 0.22) return 'Waxing Crescent';
  if (p < 0.28) return 'First Quarter';
  if (p < 0.47) return 'Waxing Gibbous';
  if (p < 0.53) return 'Full Moon';
  if (p < 0.72) return 'Waning Gibbous';
  if (p < 0.78) return 'Last Quarter';
  return 'Waning Crescent';
}

export function formatDay(date) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(date);
}
