import { CASE_ID_REGEX, CasoMetadata, Env } from '../types';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function formatDateAR(iso: string): string {
  try {
    return new Intl.DateTimeFormat('es-AR', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'America/Argentina/Buenos_Aires',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function htmlResponse(html: string, status = 200): Response {
  return new Response(html, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, max-age=60',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}

function renderNotFound(id: string): Response {
  return htmlResponse(
    `<!doctype html>
<html lang="es-AR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Caso no encontrado</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #060b14; color: #f8fafc; display: grid; place-items: center; min-height: 100vh; padding: 24px; }
    .card { max-width: 420px; width: 100%; background: #0e1726; border: 1px solid #1e293b; border-radius: 16px; padding: 24px; text-align: center; }
    a { display: inline-block; margin-top: 16px; color: #00f5a0; text-decoration: none; font-weight: 600; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Caso no encontrado</h1>
    <p>No encontramos el caso <code>${escapeHtml(id || '-')}</code> o fue eliminado.</p>
    <a href="/">Volver al asistente</a>
  </div>
</body>
</html>`,
    404
  );
}

export const onRequestGet: PagesFunction<Env> = async ({ params, env }) => {
  const id = typeof params['id'] === 'string' ? params['id'] : '';

  if (!CASE_ID_REGEX.test(id)) {
    return renderNotFound(id);
  }

  if (!env.CASOS_FOTOS) {
    return htmlResponse('<h1>Error de configuración: falta binding CASOS_FOTOS</h1>', 500);
  }

  const metaObj = await env.CASOS_FOTOS.get(`casos/${id}/meta.json`);
  if (!metaObj) {
    return renderNotFound(id);
  }

  const meta = (await metaObj.json()) as CasoMetadata;

  const rows = [
    meta.motivo ? ['Motivo', meta.motivo] : null,
    meta.nombre ? ['Cliente', meta.nombre] : null,
    meta.propiedad ? ['Lugar / Tipo', meta.propiedad] : null,
    meta.detalleTecnico ? ['Detalle técnico', meta.detalleTecnico] : null,
    meta.vehiculo ? ['Vehículo', meta.vehiculo] : null,
    meta.cargador ? ['Cargador', meta.cargador] : null,
    ['Zona / Barrio', meta.zona],
    meta.comentarios ? ['Comentarios', meta.comentarios] : null,
  ].filter((r): r is [string, string] => r !== null);

  const infoRowsHtml = rows
    .map(
      ([label, value]) => `
        <div class="row">
          <span class="label">${escapeHtml(label)}</span>
          <span class="value">${escapeHtml(value)}</span>
        </div>`
    )
    .join('');

  const fotosHtml =
    meta.fotos.length > 0
      ? meta.fotos
          .map((foto, index) => {
            const fotoUrl = `/api/foto/${encodeURIComponent(meta.id)}/${encodeURIComponent(foto.name)}`;
            return `
        <figure class="photo-card">
          <a href="${fotoUrl}" target="_blank" rel="noopener noreferrer" data-lightbox="${fotoUrl}">
            <img src="${fotoUrl}" alt="Foto ${index + 1} del caso ${escapeHtml(meta.id)}" loading="lazy" />
          </a>
          <figcaption>
            <span>Foto ${index + 1}</span>
            <span>${formatBytes(foto.size)} · <a href="${fotoUrl}" download="${escapeHtml(meta.id)}-${escapeHtml(foto.name)}">Descargar</a></span>
          </figcaption>
        </figure>`;
          })
          .join('')
      : `<p class="empty">Este caso fue enviado sin fotos adjuntas.</p>`;

  const html = `<!doctype html>
<html lang="es-AR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Caso #${escapeHtml(meta.id)} — Relevamiento</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #060b14; color: #f8fafc; line-height: 1.5; }
    .wrap { max-width: 820px; margin: 0 auto; padding: 20px 16px 48px; }
    header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 8px; border-bottom: 1px solid #1e293b; padding-bottom: 14px; margin-bottom: 20px; }
    header h1 { margin: 0; font-size: 1.25rem; font-weight: 700; }
    .badge { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.85rem; background: rgba(0, 245, 160, 0.12); color: #00f5a0; padding: 4px 10px; border-radius: 999px; border: 1px solid rgba(0, 245, 160, 0.35); }
    .date { color: #94a3b8; font-size: 0.85rem; width: 100%; }
    .card { background: #0e1726; border: 1px solid #1e293b; border-radius: 14px; padding: 16px; margin-bottom: 20px; }
    .row { display: grid; grid-template-columns: 130px 1fr; gap: 10px; padding: 8px 0; border-bottom: 1px solid #1e293b; }
    .row:last-child { border-bottom: 0; }
    .label { color: #94a3b8; font-size: 0.85rem; font-weight: 600; }
    .value { color: #f8fafc; font-size: 0.95rem; word-break: break-word; }
    h2 { font-size: 1rem; margin: 0 0 12px; color: #00d9f5; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px; }
    .photo-card { margin: 0; background: #0e1726; border: 1px solid #1e293b; border-radius: 12px; overflow: hidden; }
    .photo-card img { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; background: #020617; cursor: zoom-in; }
    .photo-card figcaption { display: flex; justify-content: space-between; align-items: center; padding: 8px 10px; font-size: 0.8rem; color: #94a3b8; }
    .photo-card figcaption a { color: #00f5a0; text-decoration: none; }
    .empty { color: #94a3b8; font-size: 0.95rem; }
    .lightbox { position: fixed; inset: 0; background: rgba(2, 6, 23, 0.92); display: none; place-items: center; padding: 16px; z-index: 50; cursor: zoom-out; }
    .lightbox.open { display: grid; }
    .lightbox img { max-width: 100%; max-height: 92vh; border-radius: 8px; box-shadow: 0 20px 50px rgba(0,0,0,0.6); }
    @media (max-width: 520px) { .row { grid-template-columns: 1fr; gap: 2px; } }
  </style>
</head>
<body>
  <main class="wrap">
    <header>
      <h1>Relevamiento técnico</h1>
      <span class="badge">#${escapeHtml(meta.id)}</span>
      <span class="date">${escapeHtml(formatDateAR(meta.createdAt))}</span>
    </header>

    <section class="card" aria-label="Datos del caso">
      ${infoRowsHtml}
    </section>

    <section aria-label="Fotos adjuntas">
      <h2>Fotos (${meta.fotos.length})</h2>
      <div class="grid">
        ${fotosHtml}
      </div>
    </section>
  </main>

  <div class="lightbox" id="lightbox" role="dialog" aria-modal="true" aria-label="Vista ampliada">
    <img id="lightbox-img" src="" alt="Vista ampliada" />
  </div>

  <script>
    const lb = document.getElementById('lightbox');
    const lbImg = document.getElementById('lightbox-img');
    document.querySelectorAll('[data-lightbox]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        lbImg.src = el.getAttribute('data-lightbox');
        lb.classList.add('open');
      });
    });
    lb.addEventListener('click', () => {
      lb.classList.remove('open');
      lbImg.src = '';
    });
  </script>
</body>
</html>`;

  return htmlResponse(html, 200);
};
