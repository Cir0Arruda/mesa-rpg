import { copyFileSync, mkdirSync } from "node:fs";

const destino = "dist/src/renderer";
mkdirSync(`${destino}/fonts`, { recursive: true });

for (const arquivo of ["index.html", "estilo.css"]) {
  copyFileSync(`src/renderer/${arquivo}`, `${destino}/${arquivo}`);
}

for (const fonte of ["press-start-2p", "vt323"]) {
  for (const conjunto of ["latin", "latin-ext"]) {
    const nome = `${fonte}-${conjunto}-400-normal.woff2`;
    copyFileSync(`node_modules/@fontsource/${fonte}/files/${nome}`, `${destino}/fonts/${nome}`);
  }
}
