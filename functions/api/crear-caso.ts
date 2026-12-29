import { CasoFotoMeta, CasoMetadata, CasoPayload, Env } from '../types';

const MAX_PHOTOS = 5;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB por foto (en WebP suelen pesar 80-250 KB)
const ALLOWED_MIME: Record<string, string> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

function generateCasoId(length = 10): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let result = '';
  for (let i = 0; i < length; i++) {
    result += alphabet[bytes[i] % alphabet.length];
  }
  return result;
}

function sanitizeText(value: unknown, maxLen = 400): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (!env.CASOS_FOTOS) {
      return jsonResponse(
        {
          ok: false,
          error:
            'Falta vincular el bucket R2 "casos-fotos" con el binding CASOS_FOTOS en Cloudflare Pages -> Settings -> Bindings.',
        },
        500
      );
    }

    const contentType = request.headers.get('content-type') || '';
    if (!contentType.includes('multipart/form-data')) {
      return jsonResponse(
        { ok: false, error: 'Se esperaba multipart/form-data.' },
        400
      );
    }

    const formData = await request.formData();
    const rawPayload = formData.get('payload');
    if (typeof rawPayload !== 'string') {
      return jsonResponse(
        { ok: false, error: 'Falta el campo payload con los datos del caso.' },
        400
      );
    }

    let parsed: CasoPayload;
    try {
      parsed = JSON.parse(rawPayload) as CasoPayload;
    } catch {
      return jsonResponse({ ok: false, error: 'Payload JSON inválido.' }, 400);
    }

    const motivo = sanitizeText(parsed.motivo, 120) || 'Instalación de cargador';
    const propiedad = sanitizeText(parsed.propiedad, 120);
    const detalleTecnico = sanitizeText(parsed.detalleTecnico, 200);
    const vehiculo = sanitizeText(parsed.vehiculo, 160);
    const cargador = sanitizeText(parsed.cargador, 120);
    const zona = sanitizeText(parsed.zona, 160);
    const nombre = sanitizeText(parsed.nombre, 120);
    const comentarios = sanitizeText(parsed.comentarios, 800);

    if (!zona) {
      return jsonResponse(
        { ok: false, error: 'Completá al menos la zona o localidad.' },
        400
      );
    }

    const photoEntries = formData.getAll('fotos') as unknown[];
    const files: File[] = [];
    for (const entry of photoEntries) {
      if (
        typeof entry === 'object' &&
        entry !== null &&
        'arrayBuffer' in entry &&
        'size' in entry &&
        (entry as File).size > 0
      ) {
        files.push(entry as File);
      }
    }

    if (files.length > MAX_PHOTOS) {
      return jsonResponse(
        { ok: false, error: `Se permiten hasta ${MAX_PHOTOS} fotos por caso.` },
        400
      );
    }

    const id = generateCasoId(10);
    const savedFotos: CasoFotoMeta[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const ext = ALLOWED_MIME[file.type];
      if (!ext) {
        return jsonResponse(
          {
            ok: false,
            error: `Formato no permitido (${file.type || 'desconocido'}). Usá WebP, JPG o PNG.`,
          },
          400
        );
      }

      if (file.size > MAX_PHOTO_BYTES) {
        return jsonResponse(
          { ok: false, error: `La foto #${i + 1} supera el límite de 5 MB.` },
          400
        );
      }

      const name = `foto-${i + 1}.${ext}`;
      const key = `casos/${id}/${name}`;
      const buffer = await file.arrayBuffer();

      await env.CASOS_FOTOS.put(key, buffer, {
        httpMetadata: {
          contentType: file.type,
          cacheControl: 'public, max-age=31536000, immutable',
        },
      });

      savedFotos.push({
        name,
        contentType: file.type,
        size: file.size,
      });
    }

    const metadata: CasoMetadata = {
      id,
      createdAt: new Date().toISOString(),
      motivo,
      nombre,
      propiedad,
      detalleTecnico,
      vehiculo,
      cargador,
      zona,
      comentarios,
      fotos: savedFotos,
    };

    await env.CASOS_FOTOS.put(
      `casos/${id}/meta.json`,
      JSON.stringify(metadata, null, 2),
      {
        httpMetadata: {
          contentType: 'application/json; charset=utf-8',
        },
      }
    );

    // Clave: usar siempre el origin real del request para que funcione en *.pages.dev y luego en .com.ar sin tocar código
    const origin = new URL(request.url).origin;
    const url = `${origin}/caso/${id}`;

    return jsonResponse(
      {
        ok: true,
        id,
        url,
        fotosCount: savedFotos.length,
      },
      201
    );
  } catch (err) {
    console.error('[api/crear-caso] Error inesperado:', err);
    return jsonResponse(
      { ok: false, error: 'Error interno al guardar el caso.' },
      500
    );
  }
};
