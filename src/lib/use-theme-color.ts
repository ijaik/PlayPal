import { useCSSVariable } from 'uniwind';

/**
 * Reads a Uniwind CSS color variable safely with a guaranteed string fallback
 * so SVG / Lucide / LinearGradient props never receive undefined or numbers.
 */
export function useThemeColor(variableName: string, fallback: string): string {
  const value = useCSSVariable(variableName);
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}
