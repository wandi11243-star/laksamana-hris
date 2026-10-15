// Auth state: token in localStorage (console is a trusted office device).
export function useAuth() {
  const token = useState<string | null>('hris_token', () => null);
  const nama = useState<string>('hris_nama', () => '');
  const peran = useState<string>('hris_peran', () => 'hr');

  const isHr = computed(() => peran.value === 'hr' || peran.value === 'owner');

  function load() {
    if (import.meta.client) {
      token.value = localStorage.getItem('hris_token');
      nama.value = localStorage.getItem('hris_nama') ?? '';
      peran.value = localStorage.getItem('hris_peran') ?? 'kepala_divisi';
    }
  }

  async function login(namaInput: string, pin: string) {
    const { $api } = useNuxtApp() as unknown as { $api: ReturnType<typeof useApiClient> };
    const data = (await $api.post('/auth/login', { login: namaInput.trim(), pin })) as {
      token: string;
      user?: { name?: string; peran?: string };
    };
    token.value = data.token;
    nama.value = data.user?.name ?? namaInput.trim();
    peran.value = data.user?.peran ?? 'kepala_divisi';
    if (import.meta.client) {
      localStorage.setItem('hris_token', data.token);
      localStorage.setItem('hris_nama', nama.value);
      localStorage.setItem('hris_peran', peran.value);
    }
  }

  async function logout() {
    try {
      const { $api } = useNuxtApp() as unknown as { $api: ReturnType<typeof useApiClient> };
      await $api.post('/auth/logout', {});
    } catch {
      // Clear locally regardless.
    }
    token.value = null;
    if (import.meta.client) localStorage.removeItem('hris_token');
  }

  return { token, nama, peran, isHr, load, login, logout };
}
