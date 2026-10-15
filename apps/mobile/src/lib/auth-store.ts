import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'hris_token';
let memory: string | null | undefined;

export async function getToken(): Promise<string | null> {
  if (memory !== undefined) return memory;
  memory = await SecureStore.getItemAsync(TOKEN_KEY);
  return memory;
}

export async function setToken(token: string | null): Promise<void> {
  memory = token;
  if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
  else await SecureStore.deleteItemAsync(TOKEN_KEY);
}
