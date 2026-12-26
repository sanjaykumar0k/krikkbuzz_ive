import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface NotificationPrefsState {
  wicketAlertsEnabled: boolean;
  soundEnabled: boolean;
  setWicketAlertsEnabled: (enabled: boolean) => void;
  setSoundEnabled: (enabled: boolean) => void;
}

export const useNotificationStore = create<NotificationPrefsState>()(
  persist(
    (set) => ({
      wicketAlertsEnabled: true,
      soundEnabled: true,
      setWicketAlertsEnabled: (enabled) => set({ wicketAlertsEnabled: enabled }),
      setSoundEnabled: (enabled) => set({ soundEnabled: enabled }),
    }),
    {
      name: 'krikbuzz-notifications',
    }
  )
);

