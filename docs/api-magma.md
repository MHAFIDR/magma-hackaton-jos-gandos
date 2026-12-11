# Dokumentasi Endpoint Resmi MAGMA Open API v2

## 1. POST Login
URL: https://vsi.esdm.go.id/data/api/login/stakeholder?app_id={{app-id}}&secret_key={{app-secret}}
Method: POST
Query Params:
- app_id: Application ID (UUID) dari .env
- secret_key: Secret key dari .env
Response (200 OK):
- token (string): Bearer token untuk header `Authorization: Bearer {token}` pada seluruh endpoint `/api/v2/**`
- type (string): "Bearer"
- days_remaining (int)
- expired_at (string): kedaluwarsa pada 00:00 UTC (07:00 WIB) hari berikutnya
Catatan Limit:
- Login sukses dibatasi maksimal 1x/jam (jika lebih mengembalikan 429). Simpan token di `.token-cache.json` dan gunakan terus sampai `expired_at`.

## 2. GET Tingkat Aktivitas Gunung Api
URL: https://vsi.esdm.go.id/data/api/v2/volcano/list/status
Method: GET
Header: Authorization: Bearer {token}
Response:
- url (string)
- latest (array):
  - level (int): 1 sampai 4
  - status (string): e.g. Level I (Normal), Level II (Waspada), Level III (Siaga), Level IV (Awas)
  - jumlah (int)
  - daftar_gunungapi (array of string)

## 3. GET Kejadian Gempa Bumi Terkini
URL: https://vsi.esdm.go.id/data/api/v2/earthquake-tsunami/latest
Method: GET
Header: Authorization: Bearer {token}
Response (dalam object `data`):
- id, judul, deskripsi (HTML), rekomendasi (HTML), date, local_datetime, time_zone, magnitude, kedalaman, latitude, longitude, lokasi, kota_terdekat, zone, intensitas, berpotensi_tsunami, url, thumbnail, share.url, share.description
