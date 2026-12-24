# 03 — Web (Landing Page en Angular) — ElectroCharge AR

Para inicializar la landing page de **ElectroCharge AR** desde la plantilla Angular limpia:

```bash
cp -r clientes/_plantilla/03-web/. clientes/electrocharge-ar/03-web/
cd clientes/electrocharge-ar/03-web
npm install
npm start
```

Luego personalizá:
1. `package.json`, `angular.json` y `scripts/prerender-routes.mjs` (`SITE_ORIGIN` y rutas).
2. `src/styles.css` con los tokens definidos en `../02-diseno/DESIGN.md`.
3. `src/robots.txt`, `src/sitemap.xml`, `src/llms.txt` y metadatos JSON-LD (`schema`).
