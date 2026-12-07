/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ADR_KROKI_ENDPOINT?: string
  readonly VITE_ADR_KROKI_ALLOWED_ORIGINS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
