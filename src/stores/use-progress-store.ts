import { create } from 'zustand';
type ProgressState = {
  currentTime: number;
  duration: number;
  setProgress: (currentTime: number, duration: number) => void;
};
export const useProgressStore = create<ProgressState>((set) => ({
  currentTime: 0,
  duration: 0,
  setProgress: (currentTime, duration) => set({ currentTime, duration }),
}));
