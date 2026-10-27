interface ImportMetaEnv {
  /** Backend base URL, default http://localhost:5218 */
  readonly VITE_API_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
