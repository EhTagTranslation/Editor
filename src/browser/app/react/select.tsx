import * as Select from '@radix-ui/react-select';
import type { ReactNode } from 'react';
import { Icon } from './icons';

const emptyValue = ':default:';

export interface SelectOption {
  value: string;
  label: string;
  icon?: 'sun' | 'moon' | 'monitor';
}

export function AppSelect({
  id,
  label,
  value,
  options,
  onChange,
  disabled,
  className = '',
  leading,
  minMenuWidth,
}: {
  id?: string;
  label: string;
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
  leading?: ReactNode;
  minMenuWidth?: number;
}) {
  return (
    <Select.Root
      value={options.some((option) => option.value === value) ? value || emptyValue : ''}
      onValueChange={(next) => onChange(next === emptyValue ? '' : next)}
      disabled={disabled}
    >
      <Select.Trigger id={id} aria-label={label} className={'app-select ' + className}>
        {leading && (
          <span className="app-select-leading" aria-hidden="true">
            {leading}
          </span>
        )}
        <span className="app-select-value">
          <Select.Value placeholder="请选择" />
        </span>
        <Select.Icon asChild>
          <span className="app-select-chevron" aria-hidden="true">
            <Icon name="down" />
          </span>
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          className="app-select-menu"
          position="popper"
          sideOffset={5}
          collisionPadding={8}
          style={minMenuWidth ? { minWidth: minMenuWidth } : undefined}
        >
          <Select.ScrollUpButton className="app-select-scroll" aria-hidden="true">
            <Icon name="up" />
          </Select.ScrollUpButton>
          <Select.Viewport className="app-select-viewport">
            {options.map((option) => (
              <Select.Item className="app-select-option" key={option.value} value={option.value || emptyValue}>
                {option.icon && <Icon name={option.icon} />}
                <Select.ItemText>{option.label}</Select.ItemText>
                <Select.ItemIndicator className="app-select-indicator">
                  <Icon name="check" />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
          <Select.ScrollDownButton className="app-select-scroll" aria-hidden="true">
            <Icon name="down" />
          </Select.ScrollDownButton>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
