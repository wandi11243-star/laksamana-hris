import { StyleSheet, TextStyle, ViewStyle } from 'react-native';

// Single identity: deep green + warm paper. Reasons (R-31):
// green = Laksamana Muda brand anchor; paper background keeps long
// Indonesian status texts readable (R-25); one accent only (R-29).
export const palette = {
  green: '#0f3d2e',
  greenSoft: '#e3efe8',
  paper: '#faf8f2',
  ink: '#1d1d1b',
  muted: '#5f6b62',
  danger: '#b3261e',
  warn: '#8a5a00',
  line: '#e2ddd0',
};

export const styles = {
  screen: {
    flex: 1,
    backgroundColor: palette.paper,
    padding: 20,
  } as ViewStyle,
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.paper,
  } as ViewStyle,
  title: { fontSize: 24, fontWeight: '700', color: palette.green } as TextStyle,
  subtitle: { fontSize: 14, color: palette.muted, marginTop: 4, marginBottom: 16 } as TextStyle,
  label: { fontSize: 13, fontWeight: '600', color: palette.ink, marginTop: 12 } as TextStyle,
  input: {
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#fff',
    marginTop: 6,
  } as ViewStyle,
  button: {
    backgroundColor: palette.green,
    borderRadius: 10,
    padding: 14,
    alignItems: 'center',
    marginTop: 20,
    minHeight: 48,
  } as ViewStyle,
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 16 } as TextStyle,
  // Single objects, not [button, {...}]: a child of <Link asChild> must not
  // receive a style array (expo-router throws in development).
  buttonOutline: {
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.green,
    padding: 14,
    alignItems: 'center',
    marginTop: 20,
    minHeight: 48,
  } as ViewStyle,
  buttonOutlineText: { color: palette.green, fontWeight: '700', fontSize: 16 } as TextStyle,
  card: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 12,
    padding: 16,
    marginTop: 12,
  } as ViewStyle,
  error: { color: palette.danger, marginTop: 10 } as TextStyle,
  statusValid: { color: palette.green, fontWeight: '700' } as TextStyle,
  statusTunggu: { color: palette.warn, fontWeight: '700' } as TextStyle,
  statusTolak: { color: palette.danger, fontWeight: '700' } as TextStyle,
};

export const StyleSheet_ = StyleSheet;
