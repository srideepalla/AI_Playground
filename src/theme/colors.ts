/**
 * Color scheme matching MNN Chat exactly.
 * Primary: #329BEA (blue), background white, user bubble dark.
 */
export const Colors = {
  // Brand
  primary: '#329BEA',
  primaryDark: '#1a7bc8',

  // Backgrounds
  background: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceVariant: '#F5F5F5',
  card: '#FFFFFF',
  inputCard: '#F5F5F5',

  // Text
  textPrimary: '#1A1A1A',
  textSecondary: '#666666',
  textHint: '#AAAAAA',
  textOnPrimary: '#FFFFFF',

  // Chat bubbles
  userBubble: '#2C3E50',         // dark blue-grey — matches MNN Chat
  userBubbleText: '#FFFFFF',
  assistantBubble: 'transparent',
  assistantText: '#1A1A1A',

  // Thinking section
  thinkingText: '#888888',
  thinkingMarker: '#CCCCCC',    // vertical left line
  thinkingBg: '#FAFAFA',

  // Actions / states
  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',
  info: '#3B82F6',

  // Performance badge colors (benchmark / inline metrics)
  perfGradientStart: '#667EEA',
  perfGradientEnd: '#764BA2',

  // Toolbar
  toolbar: '#FFFFFF',
  toolbarText: '#1A1A1A',
  toolbarIcon: '#444444',

  // Bottom navigation
  tabActive: '#329BEA',
  tabInactive: '#999999',
  tabBackground: '#FFFFFF',
  tabBorder: '#E0E0E0',

  // Input bar
  inputBorder: '#E0E0E0',
  inputBackground: '#FFFFFF',
  sendButton: '#329BEA',

  // Dividers
  divider: '#EEEEEE',

  // Overlay
  overlay: 'rgba(0,0,0,0.4)',
  modalBackground: 'rgba(0,0,0,0.5)',

  // Download progress
  downloadProgress: '#329BEA',
  downloadTrack: '#E0E0E0',

  // Model market tags
  tagBackground: '#EBF5FF',
  tagText: '#329BEA',

  // Benchmark result card
  benchmarkCard: '#F8F9FF',
};

export type ColorKey = keyof typeof Colors;
