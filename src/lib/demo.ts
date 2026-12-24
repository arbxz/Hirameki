// Demo mode: `pnpm dev` opened in a plain browser. There is no Tauri there, so
// src/demo stands in for the database and the asset folder with a sample
// workspace, and everything above lib/ runs unchanged. For screenshots and for
// reviewing the UI without a Rust build.
//
// Write `import.meta.env.DEV && isDemo` where src/demo is imported. DEV is a
// literal false in a production build, and only a literal in the same file lets
// the bundler drop the import, and with it src/demo and sql.js.

export const isDemo =
  import.meta.env.DEV &&
  typeof window !== "undefined" &&
  !("__TAURI_INTERNALS__" in window);
