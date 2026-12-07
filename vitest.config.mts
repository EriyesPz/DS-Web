import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Las fechas del sistema se muestran a usuarios en Honduras (UTC-6).
// Se fija la zona horaria para que las pruebas den el mismo resultado en cualquier máquina o CI.
process.env.TZ = "America/Tegucigalpa";

// Pruebas unitarias de QA: solo lógica de negocio y server actions (entorno Node, sin DOM).
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
