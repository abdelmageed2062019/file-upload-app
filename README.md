# FileUploadApp

Angular file upload app with a local Express API to demonstrate upload progress, drag & drop, validation, and retry.

## Prerequisites

- Node.js (recommended: latest LTS)
- npm

## Setup

```bash
npm install
```

## Run (development)

This project runs two processes:
- Angular dev server (port `4200`)
- Upload API (Express) (port `5000`)

### 1) Start the API

```bash
npm run start:api
```

API endpoints:
- `GET http://localhost:5000/api/health`
- `POST http://localhost:5000/api/upload` (multipart/form-data, field name: `file`)

### 2) Start Angular (with proxy)

```bash
npm start
```

Open:
- `http://localhost:4200/`

The Angular dev server proxies `/api/*` to `http://localhost:5000` (see `proxy.conf.json`), so the frontend calls:
- `POST http://localhost:4200/api/upload` → proxied to the API

## Upload behavior (UX)

- Shows progress updates when `event.total` is available.
- Falls back to an indeterminate “Uploading…” animation when `event.total` is missing.
- Validates client-side before upload:
  - Allowed types: PNG, JPEG, PDF
  - Max size: 25MB
- Retries once on network errors (status `0`) or server errors (`5xx`).

## Troubleshooting

### `POST /api/upload` returns 404 in the browser

- Make sure you started Angular with the proxy: `npm start` (not plain `ng serve` without proxy)
- Make sure the API is running on `http://localhost:5000`
- Quick proxy check: open `http://localhost:4200/api/health` (should return `{"ok":true}`)

