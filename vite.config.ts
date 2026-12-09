import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

// A tela chama a API pelo próprio endereço (/api), então funciona igual no computador
// do caixa e no celular conectado ao mesmo Wi-Fi. A API só escuta neste computador.
const API = process.env["API_PROXY_TARGET"] ?? "http://127.0.0.1:8080";
const network = {
  host: true,
  port: 5173,
  strictPort: true,
  proxy: { "/api": { target: API } },
};

// Na nuvem (Render) a tela é um site estático: "vite build --mode static" gera só arquivos, sem servidor Node.
export default defineConfig(({ command, mode }) => {
  const staticSite = mode === "static";
  return {
    plugins: [
      tailwindcss(),
      tsConfigPaths({ projects: ["./tsconfig.json"] }),
      // src/server.ts embrulha o servidor para mostrar uma página de erro legível.
      tanstackStart(staticSite ? { spa: { enabled: true } } : { server: { entry: "server" } }),
      ...(command === "build" && !staticSite
        ? [nitro({ preset: "node-server", routeRules: { "/api/**": { proxy: `${API}/api/**` } } })]
        : []),
      viteReact(),
    ],
    resolve: {
      dedupe: ["react", "react-dom", "@tanstack/react-query", "@tanstack/react-router"],
    },
    server: network,
    preview: network,
  };
});
