/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ADR_KROKI_ENDPOINT?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
