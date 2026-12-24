export type Evidence = {
  has: (dependency: string) => boolean;
  config: (name: string) => string | undefined;
  files: Set<string>;
  script: string;
};
interface Adapter {
  name: string;
  port: number;
  flag: boolean;
  detect: (e: Evidence) => boolean;
  config?: string;
}
function usesVite(e: Evidence) {
  return e.has("vite") || !!e.config("vite") || /\bvite\b/.test(e.script);
}
export const adapters: readonly Adapter[] = [
  {
    name: "Next.js",
    port: 3000,
    flag: true,
    detect: (e) =>
      e.has("next") || !!e.config("next") || /\bnext dev/.test(e.script),
  },
  {
    name: "Nuxt",
    port: 3000,
    flag: true,
    config: "nuxt",
    detect: (e) => e.has("nuxt") || !!e.config("nuxt"),
  },
  {
    name: "Angular",
    port: 4200,
    flag: true,
    config: "angular",
    detect: (e) => e.has("@angular/core") || e.files.has("angular.json"),
  },
  {
    name: "NestJS",
    port: 3000,
    flag: false,
    detect: (e) => e.has("@nestjs/core"),
  },
  {
    name: "Vue",
    port: 8080,
    flag: true,
    config: "vite",
    detect: (e) => e.has("vue"),
  },
  {
    name: "React + Vite",
    port: 5173,
    flag: true,
    config: "vite",
    detect: (e) => usesVite(e) && e.has("react"),
  },
  { name: "Vite", port: 5173, flag: true, config: "vite", detect: usesVite },
  { name: "Express", port: 3000, flag: false, detect: (e) => e.has("express") },
  { name: "Node.js", port: 3000, flag: false, detect: () => true },
];
export function identify(e: Evidence) {
  for (const adapter of adapters)
    if (adapter.detect(e)) {
      const port = adapter.name === "Vue" && usesVite(e) ? 5173 : adapter.port;
      return { ...adapter, port };
    }
  throw Error("Missing Node.js fallback");
}
export function usesPortFlag(name: string) {
  return adapters.find((a) => a.name === name)?.flag ?? false;
}
