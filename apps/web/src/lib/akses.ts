import { klien } from './api';
import { useQueryAman } from './query-aman';

// Account administration shared with Office (laksamana-api docs/api/account.md)
// and the HRIS page closures (docs/api/hris.md, Kelola Akses per halaman).

export interface AkunOffice {
  id: string;
  name: string;
  username: string;
  keterangan: string;
  active: boolean;
  /** Effective modules, built-in and granted. */
  modules: string[];
  adminModules: string[];
}

export interface ModulOffice {
  key: string;
  label: string;
  active: boolean;
}

export type PetaHalamanDitutup = Record<string, string[]>;

export const KUNCI_AKUN = ['akses-akun'];
export const KUNCI_HALAMAN = ['akses-halaman'];

/** Kelola Akses is for superadmins, as in Office. */
export function useSuperadmin(aktif: boolean): { superadmin: boolean; memuat: boolean } {
  const saya = useQueryAman(['akses-saya'], () => klien.get<{ adminModules?: string[] }>('/me'), {
    enabled: aktif,
    staleTime: 5 * 60_000,
  });
  return {
    superadmin: saya.data?.adminModules?.includes('*') === true,
    memuat: aktif && saya.isPending,
  };
}

/** Admin Modul HRIS (superadmins included). */
export function useAdminHris(aktif: boolean): boolean {
  const saya = useQueryAman(['akses-saya'], () => klien.get<{ adminModules?: string[] }>('/me'), {
    enabled: aktif,
    staleTime: 5 * 60_000,
  });
  return saya.data?.adminModules?.some((m) => m === 'hris' || m === '*') === true;
}

export function useAkunOffice(aktif: boolean) {
  return useQueryAman(KUNCI_AKUN, () => klien.get<AkunOffice[]>('/account/users'), { enabled: aktif });
}

export function useModulOffice(aktif: boolean) {
  return useQueryAman(['akses-modul'], () => klien.get<ModulOffice[]>('/account/modules'), { enabled: aktif });
}

export function useHalamanDitutup(aktif: boolean) {
  return useQueryAman(KUNCI_HALAMAN, () => klien.get<PetaHalamanDitutup>('/hris/akses-halaman'), { enabled: aktif });
}

/** Bot accounts the server limits to recruitment (HRIS setting `agenRekrutmen`); empty on an older server. */
export function useAgenRekrutmen(aktif: boolean): string[] {
  const setelan = useQueryAman(['akses-agen'], () => klien.get<{ agenRekrutmen?: string[] }>('/hris/settings'), { enabled: aktif });
  return setelan.data?.agenRekrutmen ?? [];
}

export const ubahAktifAkun = (id: string, active: boolean) => klien.put(`/account/users/${encodeURIComponent(id)}/active`, { active });
export const ubahModulAkun = (id: string, module: string, access: boolean) => klien.put(`/account/users/${encodeURIComponent(id)}/access`, { module, access });
export const ubahAdminAkun = (id: string, module: string, admin: boolean) => klien.put(`/account/users/${encodeURIComponent(id)}/admin`, { module, admin });
export const ubahHalamanAkun = (userId: string, halaman: string, boleh: boolean) => klien.put('/hris/akses-halaman', { userId, halaman, boleh });

export const KUNCI_IZIN_ABSEN = ['akses-absen'];

export function useIzinAbsen(aktif: boolean) {
  return useQueryAman(KUNCI_IZIN_ABSEN, () => klien.get<{ userIds: string[] }>('/hris/akses-absen'), { enabled: aktif });
}

export const ubahIzinAbsen = (userId: string, boleh: boolean) => klien.put('/hris/akses-absen', { userId, boleh });
