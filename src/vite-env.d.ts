/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_MODE?: string;
  readonly VITE_API_TARGET?: string;
  readonly VITE_LIVE_WRITES?: string;
  readonly VITE_ALLOW_LIVE_TRADING_WRITES?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
