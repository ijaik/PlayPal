export const MOMENT_PALETTE = [
  { glow: '#F59E0B', soft: '#2A1F0D', lightGlow: '#D97706', lightSoft: '#FEF3C7' }, // Golden Pal (default)
  { glow: '#FB7185', soft: '#2D141B', lightGlow: '#E11D48', lightSoft: '#FFE4E6' }, // Sunset Rose
  { glow: '#38BDF8', soft: '#0F2230', lightGlow: '#0284C7', lightSoft: '#E0F2FE' }, // Twilight Sky
  { glow: '#34D399', soft: '#0D261D', lightGlow: '#059669', lightSoft: '#D1FAE5' }, // Monsoon Jade
  { glow: '#A78BFA', soft: '#1D1633', lightGlow: '#7C3AED', lightSoft: '#EDE9FE' }, // Midnight Indigo
  { glow: '#FB923C', soft: '#2E1A0C', lightGlow: '#EA580C', lightSoft: '#FFEDD5' }, // Saffron Ember
];

export function getMomentAccentForSeed(seed: string, enabled = true) {
  if (!enabled || !seed) {
    return MOMENT_PALETTE[0];
  }
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return MOMENT_PALETTE[hash % MOMENT_PALETTE.length];
}
