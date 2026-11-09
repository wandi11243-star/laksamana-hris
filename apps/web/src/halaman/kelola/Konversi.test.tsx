import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JadikanKaryawan } from './JadikanKaryawan';
import { MasukkanPool } from './MasukkanPool';
import { ApiError } from '../../lib/api';

const mock = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('../../lib/api', () => ({
  ApiError: class extends Error { code: string; details: unknown; constructor(_s:number,b:{code:string;message:string;details?:unknown}) { super(b.message); this.code=b.code; this.details=b.details; } },
  klien: { get: mock.get, post: mock.post }, pesanError: (_c:string,m:string)=>m,
}));
const preview = { jenis_kerja:'KARYAWAN', berubah:3, nama:'Nadia Putri', hp:'081277881020', email:null, domisili:'Pekanbaru', divisi:'FOH', divisi_id:'d1', divisi_nama:'FOH', posisi:'Barista', tanggal_mulai:'2026-11-17', nominal:4500000, satuan:'BULAN', konversi:'BELUM', langkah:{}, akun_mirip:[], jabatan:[{id:'j1',nama:'Barista'}], status_kerja:['PROBATION','KONTRAK','TETAP','MAGANG'], dw_mirip:null };
function tampil(el: React.ReactNode) { render(<MemoryRouter>{el}</MemoryRouter>); }
describe('konversi lamaran',()=>{
  afterEach(()=>{cleanup();vi.clearAllMocks();});
  it('mengisi ringkasan dari pratinjau dan mewajibkan jabatan',async()=>{mock.get.mockResolvedValue(preview);mock.post.mockResolvedValue({konversi:'SELESAI'});tampil(<JadikanKaryawan id="l1" selesai={()=>{}}/>);expect(await screen.findByText('Ringkasan penawaran')).toBeTruthy();expect(screen.getByDisplayValue('2026-11-17')).toBeTruthy();expect(screen.getByDisplayValue('4.500.000')).toBeTruthy();fireEvent.click(screen.getByRole('button',{name:/Buat karyawan/}));await waitFor(()=>expect(mock.post).toHaveBeenCalledWith('/hris/lamaran/l1/konversi',expect.objectContaining({berubah:3,gaji_pokok:4500000})));});
  it('menampilkan pilihan akun saat API menolak nama dan dapat melanjutkan',async()=>{mock.get.mockResolvedValue(preview);mock.post.mockRejectedValueOnce(new ApiError(409,{code:'nama_dipakai',message:'Dipakai',details:{akun_mirip:[{id:'u1',name:'Nadia Putri',sudah_karyawan:false}]}}));tampil(<JadikanKaryawan id="l1" selesai={()=>{}}/>);await screen.findByText('Ringkasan penawaran');fireEvent.click(screen.getByRole('button',{name:/Buat karyawan/}));expect(await screen.findByText(/Ada akun bernama Nadia/)).toBeTruthy();});
  it('menampilkan tombol lanjutkan untuk konversi parsial',async()=>{mock.get.mockResolvedValue(preview);mock.post.mockResolvedValueOnce({konversi:'PERLU_DILANJUTKAN',langkah:{akun_karyawan:{status:'ok',pesan:'Akun dibuat'}}}).mockResolvedValueOnce({konversi:'SELESAI'});tampil(<JadikanKaryawan id="l1" selesai={()=>{}}/>);await screen.findByText('Ringkasan penawaran');fireEvent.click(screen.getByRole('button',{name:/Buat karyawan/}));const lanjut=(await screen.findAllByRole('button',{name:'Lanjutkan'}))[0]!;expect(screen.getByText('✓ Akun dibuat')).toBeTruthy();fireEvent.click(lanjut);await waitFor(()=>expect(mock.post).toHaveBeenCalledTimes(2));});
  it('memakai data DW terdaftar dengan id yang ditawarkan',async()=>{mock.get.mockResolvedValue({...preview,jenis_kerja:'PEKERJA_HARIAN',dw_mirip:{id:'dw7',nama:'Nadia Putri',status:'AKTIF'}});mock.post.mockResolvedValue({konversi:'SELESAI'});tampil(<MasukkanPool id="l1" selesai={()=>{}}/>);fireEvent.click(await screen.findByRole('button',{name:'Pakai data DW ini'}));await waitFor(()=>expect(mock.post).toHaveBeenCalledWith('/hris/lamaran/l1/konversi',{pakai_dw_id:'dw7',berubah:3}));});
});
