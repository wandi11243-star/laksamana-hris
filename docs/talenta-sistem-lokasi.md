# Talenta: cara kerja sistem lokasi (hasil reverse engineering)

Sumber: `Talenta_2.124.2_APKPure.xapk` (version_name 2.124.2, version_code 21930,
package `co.talenta`, minSdk 23, targetSdk 36, Flutter + modul Android native).
SHA-256 XAPK: `4384c9ae…5bbeba`; base APK: `b63b6f55a…109060`.
Metode: REA `open_binary` + `inspect_artifact` (Evidence `ev_2ee6…`, `ev_78db…`)
untuk inventaris, lalu analisis string atas `libapp.so` Dart AOT (37 MB),
sepuluh `classes*.dex`, `libtslocationmanager.so`, dan `libtoolChecker.so`.
Batasan: tanpa JADX/Java di mesin ini, jadi tidak ada dekompilasi. Semua
temuan di bawah adalah string/struktur yang teramati, bukan perilaku runtime.
Simbol `$…CopyWith` (freezed) hanya membuktikan nama field, bukan isinya.

## 1. Arsitektur

- UI absensi: Flutter. Peta langkah 1 digambar dengan `google_maps_flutter`
  (dukungan poligon: `nativeIsLocationInPolygon`, `nativeLoadPolygon`).
- Logika absensi native: modul `co.talenta.feature_live_attendance`
  (CameraX untuk selfie, `LiveAttendanceBottomSheetPresenter.validateLocation`,
  `HomePresenter.resolveLocationForLiveAttendance`).
- Pelacakan latar: plugin `flutter_background_geolocation` (TransistorSoft),
  `libtslocationmanager.so`, headless callback, MQTT headless, foreground
  service + start-on-boot (`startOnBoot`, `stopTimeout`, `stopDetectionDelay`,
  `heartbeatInterval`, `distanceFilter`, `desiredAccuracy`, `foregroundService`).
- Deteksi root: `libtoolChecker.so` (RootBeer native, `checkForRoot`).
- DB lokal terenkripsi: `libsqlcipher.so` + ObjectBox; antrean lokasi offline
  di tabel SQLite `offline_locations`.

## 2. Alur clock in/out (2 langkah, sesuai screenshot)

Langkah 1, lokasi (`resolveLocationForLiveAttendance` → `validateLocation`):
1. Minta fix GPS (`desiredAccuracy`, `locationTimeout`).
2. Cek multi-shift (`/multiple-shift/check-status`, `getClockInStatusByShiftId`).
3. Validasi terhadap daftar lokasi (`getLiveAttendanceLocationsUseCase`,
   `liveAttendanceLocationListMapper`).
4. Bila di luar area: label `Di luar radius` / `Out of radius`; clock TETAP
   bisa dikirim, masuk antrean verifikasi atasan
   (`Lokasi Anda tidak sesuai dengan pengaturan dan sedang menunggu
   verifikasi dari atasan Anda.`).

Langkah 2, selfie (CameraX `liveAttendanceSelfieFormActivity`,
`LiveAttendanceCameraxActivity`, `selfiePhotoDefaultCameraByteArray`,
`setupSelfieRequiredViewVisibility`):
- Gate anti-fraud sebelum kirim (`live attendance - detect fake gps`,
  `showMockLocationWarningBottomSheet`, `FakeGPSDialog`).
- Flag per konfigurasi perusahaan: `isSelfieMandatory`, `selfieRequired`,
  `isMandatoryNotesLiveAttendance`, `isLocationRequiredBreakEnd/Start`,
  `isSelfieRequiredForBreakEnd/Start`.

## 3. Model lokasi

- Geofence plugin: `notifyOnEntry`, `notifyOnExit`, `notifyOnDwell`,
  `loiteringDelay`, plus poligon native (lokasi tidak harus lingkaran).
- Durasi di luar radius dilacak server: `outOfRadiusDuration`,
  `outOfRadiusDurationMinute`, `totalOutsideRadiusDuration`.
- Istirahat punya gate sendiri: `enableBreak`, `isBreakEnable`,
  `isLocationRequiredForBreakEnd/Start`, `check_selfie_break_end/start`.
- Setiap fix membawa metadata: `latitude`, `longitude`, `accuracy`,
  `speed`, `batteryLevel`, `isMoving`, `isCharging`, `odometer`,
  `desiredOdometerAccuracy`, `provider`.

## 4. Mode offline (skema persis dari string dex)

Tabel `offline_locations`:
`uuid, latitude, longitude, accuracy, speed, batteryLevel, recordedAt,
shiftId, scheduleDate, createdAt, isMock`
(migrasi: `ALTER TABLE offline_locations ADD COLUMN isMock INTEGER NOT NULL
DEFAULT 0`). Urutan sinkron: antrean offline dikirim dulu ke
`/location/sync-offline` (`offline locations - syncing to /sync-offline
FIRST...`), lalu MQTT headless retry (`[Headless MQTT] Live location retry
after offline reconnection`). Status terkait: `offlineLiveAttendance`,
`attendance in offline mode`, `getLiveAttendanceOfflineCICOData`,
`syncOfflineLiveAttendanceUseCase`.

## 5. Anti-fraud (lapis 4)

1. Per-fix: `isMock`, `isFromMockProvider` direkam di tiap baris offline.
2. Fake GPS: `FakeGPSAppManager(Impl)` + `FakeGPSConfig(blacklistedApps)` +
   `BlacklistedAppInfo` (daftar aplikasi fake-GPS terlarang) +
   `FakeGPSException`, `FakeGPSDialog`.
3. Emulator: `EmulatorCheckerManager(Impl)` + `EmulatorCheckerConfig`
   (`emulatorRelatedFileOrFolder`, `emulatorRelatedProperties`,
   `EmulatorCheckerCondition`), `EmulatorDetectionException`.
4. Root: RootBeer native (`libtoolChecker.so`).
5. Kebijakan: `MockLocationGate` + `MockLocationWarningPolicy` (filter
   livetracking), `LiveTrackingMockLocationConfig(enabled=…)` dari remote
   config, `showMockLocationWarningBottomSheet` di Home.

## 6. Live tracking (karyawan lapangan)

Endpoint per user:
`/companies/{company_id}/users/{user_id}/live-tracking-{metric,segments,
segments/{segment_id},status,waypoints,waypoints/{waypoint_id}}`.
Ada segmen breadcrumb (`BreadcrumbSegment`), aktivitas tak biasa
(`SegmentUnusualActivity`), catatan per segmen/waypoint
(`UpdateSegmentNotes`, `UpdateWaypointNotes`), status via
`/location/device-state` dan `/location/live`, kontrol
`/tm/service/{start,stop,check}-location-tracking`,
`/tm/service/get-offline-location-logs`,
`/tm/page/headless-location-tracking-trigger`.

## 7. Endpoint terkait absensi

`/attendance_clocks`, `/attendance_clocks/status`,
`/summary_attendance_clocks`, `/summary_attendance_clocks/metrics{,_agg}`,
`/attendance_schedules/active`, `/attendance/companies[/]`,
`/attendance/organisations[/{company_id}/on_call_plannings]`,
`/approval-request/{attendance,attendance-bulk,live-attendance}`,
`/attendance-request`, `/shift-list`, `/shift-request`,
`/approval-request/change-shift{,-bulk}`, `/multiple-shift/check-status`,
`/tm/page/{attendance-log,attendance-summary,request-attendance}`,
`/tm/bottom-sheet/live-attendance-confirmation`.

## 8. Izin Android yang relevan

`ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`,
`ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE[_LOCATION]`,
`ACTIVITY_RECOGNITION`, `CAMERA`, `USE_BIOMETRIC`, `RECEIVE_BOOT_COMPLETED`.

## 9. Yang belum diketahui (butuh agen berikutnya)

- Nilai radius, ambang akurasi, dan `loiteringDelay` aktual (ada di
  respons API / remote config, bukan di biner).
- Bentuk request/response JSON tiap endpoint (butuh capture trafik atau
  baca `laksamana-api` bila menirunya).
- Logika Dart `validateLocation` (butuh JADX/Ghidra atau Frida runtime).
- Kunci MQTT dan detail enkripsi SQLCipher.

## 10. Implikasi untuk laksamana-hris (cek paritas)

1. Langkah 1 absen sudah ada (GPS + jarak ke lokasi + dalam/luar radius);
   yang belum: dukung poligon, rekam `isMock` + `speed` + `batteryLevel`
   per ketukan, dan izinkan kirim luar-area ke antrean (sudah bisa via
   server? verifikasi ke `laksamana-api/docs/api/hris.md`).
2. Antrean offline belum ada: tiru skema `offline_locations` + urutan
   sinkron `/location/sync-offline`-setara bila backend mendukung.
3. Anti-fraud belum ada: minimal tampilkan peringatan mock-location
   (`isFromMockProvider` tersedia di API browser via
   `GeolocationPosition`? tidak; alternatif: tolak akurasi buruk dan
   catat `akurasi`). Blacklist aplikasi dan deteksi emulator tidak
   mungkin di PWA, catat sebagai batas platform.
4. Live tracking segmen/waypoint di luar scope PWA kru; bila dibutuhkan,
   mulai dari `device-state` (baterai + odometer manual) bukan tracking
   latar (iOS web clip tidak bisa background service).
