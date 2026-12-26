import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ViewMode = 'pro' | 'simple';

interface ExperienceState {
  viewMode: ViewMode;
  radioEnabled: boolean;
  crowdSoundEnabled: boolean;
  setViewMode: (mode: ViewMode) => void;
  setRadioEnabled: (enabled: boolean) => void;
  setCrowdSoundEnabled: (enabled: boolean) => void;
}

export const useExperienceStore = create<ExperienceState>()(
  persist(
    (set) => ({
      viewMode: 'pro',
      radioEnabled: false,
      crowdSoundEnabled: true,
      setViewMode: (viewMode) => set({ viewMode }),
      setRadioEnabled: (radioEnabled) => set({ radioEnabled }),
      setCrowdSoundEnabled: (crowdSoundEnabled) => set({ crowdSoundEnabled }),
    }),
    {
      name: 'krikbuzz-experience',
    }
  )
);

