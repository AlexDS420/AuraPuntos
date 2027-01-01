import { createContext, useContext, type CSSProperties, type ReactNode } from 'react';
import { ThemeSwitch as LandingSwitch } from './sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/Masthead';
import { useLandingTheme } from './sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/useLandingTheme';

const Appearance = createContext<ReturnType<typeof useLandingTheme> | null>(null);

export function DashboardShell({ children, role, style }: {
  children: ReactNode;
  role: 'owner' | 'customer';
  style: CSSProperties;
}) {
  const appearance = useLandingTheme();
  return (
    <Appearance.Provider value={appearance}>
      <div className={`aura-app ${role}-app`} data-theme={appearance.theme} style={style}>
        <div className="dashboard-sky no-print" aria-hidden="true" />
        {children}
      </div>
    </Appearance.Provider>
  );
}

export function ThemeSwitch() {
  const appearance = useContext(Appearance);
  if (!appearance) return null;
  return <LandingSwitch theme={appearance.theme} onThemeChange={appearance.toggleTheme} />;
}
