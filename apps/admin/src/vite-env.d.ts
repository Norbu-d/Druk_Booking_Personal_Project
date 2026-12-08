interface ImportMetaEnv {
  /** Base URL of the API, without /api/v1 (e.g. https://druk-api.up.railway.app). */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
