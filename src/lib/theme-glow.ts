import { Uniwind } from 'uniwind';

import { getMomentAccentForSeed } from './moment-palette';

export { getMomentAccentForSeed };

export function applyDynamicMomentAccent(seed: string, enabled: boolean): string {
  const accent = getMomentAccentForSeed(seed, enabled);
  try {
    Uniwind.updateCSSVariables('dark', {
      '--color-primary': accent.glow,
      '--color-moment': accent.glow,
      '--color-moment-soft': accent.soft,
    });
    Uniwind.updateCSSVariables('amoled', {
      '--color-primary': accent.glow,
      '--color-moment': accent.glow,
      '--color-moment-soft': accent.soft,
    });
    Uniwind.updateCSSVariables('light', {
      '--color-primary': accent.lightGlow,
      '--color-moment': accent.lightGlow,
      '--color-moment-soft': accent.lightSoft,
    });
  } catch {
    // Ignore on unsupported web/SSR targets
  }
  return accent.glow;
}
