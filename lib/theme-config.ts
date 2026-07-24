export type ThemeColors = readonly [background: string, primary: string, accent: string];

export interface ThemeConfig {
  value: string;
  label: string;
  shortLabel: string;
  description: string;
  colors: ThemeColors;
  orbColors: readonly [string, string];
  isDark: boolean;
}

export const THEMES: readonly ThemeConfig[] = [
  {
    value: 'system',
    label: 'System',
    shortLabel: 'Sys',
    description: 'Follows your OS',
    colors: ['#F9F9F9', '#6B5B4F', '#E8DFD5'],
    orbColors: ['#6B5B4F', '#8B7355'],
    isDark: false,
  },
  {
    value: 'light',
    label: 'Light',
    shortLabel: 'Light',
    description: 'Clean & bright',
    colors: ['#FAFAFA', '#6B5B4F', '#EBE0C8'],
    orbColors: ['#6B5B4F', '#8B7355'],
    isDark: false,
  },
  {
    value: 'dark',
    label: 'Dark',
    shortLabel: 'Dark',
    description: 'Dim & focused',
    colors: ['#1A1A1A', '#E8D5A3', '#3A3020'],
    orbColors: ['#F5E6D3', '#E8C9A0'],
    isDark: true,
  },
  {
    value: 'ocean',
    label: 'Ocean',
    shortLabel: 'Ocean',
    description: 'Deep blue & teal',
    colors: ['#102A3C', '#53D4C7', '#1B4965'],
    orbColors: ['#71E1D4', '#45AFC7'],
    isDark: true,
  },
  {
    value: 'sage',
    label: 'Sage',
    shortLabel: 'Sage',
    description: 'Soft green & calm',
    colors: ['#F4F7F0', '#2F6B4F', '#DCE8D8'],
    orbColors: ['#3D8060', '#75A878'],
    isDark: false,
  },
  {
    value: 'midnight',
    label: 'Midnight',
    shortLabel: 'Night',
    description: 'Ink blue & violet',
    colors: ['#141426', '#A99CFF', '#292550'],
    orbColors: ['#B8AEFF', '#7C74DD'],
    isDark: true,
  },
  {
    value: 'colourful',
    label: 'Colorful',
    shortLabel: 'Color',
    description: 'Warm & earthy',
    colors: ['#3D3428', '#C4A96A', '#5A4D3A'],
    orbColors: ['#D4A574', '#C49A6C'],
    isDark: true,
  },
  {
    value: 't3chat',
    label: 'T3 Chat',
    shortLabel: 'T3',
    description: 'Bold & vibrant',
    colors: ['#2A1F35', '#9B2B5A', '#4A2D5A'],
    orbColors: ['#E8B4C8', '#D49AAE'],
    isDark: true,
  },
  {
    value: 'claudedark',
    label: 'Claude Dark',
    shortLabel: 'CD',
    description: 'Ink & paper, dark',
    colors: ['#352F28', '#C07A3E', '#2A2520'],
    orbColors: ['#E8D5C4', '#D4BFA8'],
    isDark: true,
  },
  {
    value: 'claudelight',
    label: 'Claude Light',
    shortLabel: 'CL',
    description: 'Ink & paper, light',
    colors: ['#F5F0E8', '#B86030', '#E8DDD0'],
    orbColors: ['#C4907A', '#A67860'],
    isDark: false,
  },
  {
    value: 'neutrallight',
    label: 'Neutral Light',
    shortLabel: 'NL',
    description: 'Minimal & warm',
    colors: ['#FFFFFF', '#BF6E35', '#F1F1F1'],
    orbColors: ['#BF6E35', '#A65F2E'],
    isDark: false,
  },
  {
    value: 'neutraldark',
    label: 'Neutral Dark',
    shortLabel: 'ND',
    description: 'Muted & focused',
    colors: ['#252525', '#9C5B2C', '#434343'],
    orbColors: ['#D7B28D', '#B88F68'],
    isDark: true,
  },
];

export const THEME_VALUES = THEMES.map((theme) => theme.value);

export function getThemeConfig(theme?: string) {
  return THEMES.find((candidate) => candidate.value === theme) ?? THEMES[1];
}

export function isDarkTheme(theme?: string) {
  return getThemeConfig(theme).isDark;
}

export function isLightTheme(theme?: string) {
  return !isDarkTheme(theme);
}
