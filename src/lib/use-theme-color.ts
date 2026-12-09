import { useCSSVariable } from 'uniwind';
export function useThemeColor(variableName: string, fallback: string): string {
  const value = useCSSVariable(variableName);
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}
