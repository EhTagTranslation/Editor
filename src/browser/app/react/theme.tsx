import { useEffect, useState } from 'react';
import { Icon } from './icons';
import { AppSelect } from './select';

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
    <AppSelect
      className="theme-picker"
      label="主题"
      value={theme}
      leading={<Icon name={choices[theme].icon} />}
      minMenuWidth={144}
      onChange={(value) => change(themeChoice(value))}
      options={Object.entries(choices).map(([value, choice]) => ({ value, ...choice }))}
    />
  );
}
