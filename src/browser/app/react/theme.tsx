import { useEffect, useState } from 'react';
import { Icon } from './icons';

const storageKey = 'ehtag-editor-theme';
const choices = {
  light: { label: '亮色', icon: 'sun' },
  dark: { label: '暗色', icon: 'moon' },
  auto: { label: '跟随系统', icon: 'monitor' },
} as const;
type Theme = keyof typeof choices;

function themeChoice(value: string | null | undefined): Theme {
  return value === 'light' || value === 'dark' ? value : 'auto';
}

function applyTheme(theme: Theme) {
  if (theme === 'auto') delete document.documentElement.dataset['theme'];
  else document.documentElement.dataset['theme'] = theme;
}

export function ThemePicker() {
  const [theme, setTheme] = useState(() => themeChoice(document.documentElement.dataset['theme']));
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.storageArea !== localStorage || (event.key !== storageKey && event.key !== null)) return;
      const next = themeChoice(event.newValue);
      applyTheme(next);
      setTheme(next);
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  function change(next: Theme) {
    setTheme(next);
    applyTheme(next);
    try {
      if (next === 'auto') localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, next);
    } catch {
      // Changing the current page does not require storage permission.
    }
  }
  return (
    <label className="theme-picker">
      <Icon name={choices[theme].icon} />
      <select aria-label="主题" value={theme} onChange={(event) => change(themeChoice(event.currentTarget.value))}>
        {Object.entries(choices).map(([value, choice]) => (
          <option key={value} value={value}>
            {choice.label}
          </option>
        ))}
      </select>
    </label>
  );
}
