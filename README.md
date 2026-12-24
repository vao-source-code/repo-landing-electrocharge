# Landing + Chatbot con R2 y WhatsApp — ElectroCharge AR

Versión inicial minimalista enfocada en validar el circuito completo:
1. **Chatbot en Angular** (captura de datos + compresión de fotos a **WebP** en el navegador).
2. **Cloudflare Pages Functions**:
   - `POST /api/crear-caso`: guarda `meta.json` y las fotos WebP en el bucket R2 `casos-fotos` (binding `CASOS_FOTOS`) y devuelve `${new URL(request.url).origin}/caso/<id>`.
   - `GET /caso/[id]`: visor HTML liviano mobile-first de los datos y fotos del caso.
   - `GET /api/foto/[id]/[name]`: sirve las fotos desde R2 sin necesidad de hacer público el bucket.
3. **Envío a WhatsApp (`wa.me`)** con el resumen del caso + el link dinámico al visor.

---

## Configuración en Cloudflare Pages

1. **Conectar repo GitHub:** `vao-source-code/repo-landing-electrocharge`
2. **Build command:** `npm run build`
3. **Build output directory:** `dist/landing/browser`
4. **R2 Binding** (`Settings -> Bindings -> Add -> R2 bucket`):
   - **Variable name:** `CASOS_FOTOS`
   - **R2 bucket:** `casos-fotos`

> Al usar `new URL(request.url).origin`, mientras esté en `*.pages.dev` generará `https://<proyecto>.pages.dev/caso/<id>`, y cuando conectes el `.com.ar` en `Custom domains` cambiará solo sin tocar código.

---

## Pruebas locales (con R2 local de Wrangler)

```bash
npm install
npm run dev:pages
```

## Número de WhatsApp
Configurado en `src/app/config/chatbot.config.ts` (`WHATSAPP_PHONE`).
