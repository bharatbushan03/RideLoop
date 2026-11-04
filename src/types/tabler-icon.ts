import type { FC, RefAttributes } from 'react';
import type { SvgProps } from 'react-native-svg';

export type TablerIconProps = SvgProps & {
  size?: number;
  strokeWidth?: number;
  title?: string;
};

export type TablerIcon = FC<TablerIconProps & RefAttributes<unknown>>;
