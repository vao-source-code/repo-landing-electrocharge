import { CASE_ID_REGEX, Env, FOTO_NAME_REGEX } from '../../../types';

export const onRequestGet: PagesFunction<Env> = async ({ params, env }) => {
  const id = typeof params['id'] === 'string' ? params['id'] : '';
  const name = typeof params['name'] === 'string' ? params['name'] : '';

  if (!CASE_ID_REGEX.test(id) || !FOTO_NAME_REGEX.test(name)) {
    return new Response('Recurso inválido', { status: 400 });
  }

  if (!env.CASOS_FOTOS) {
    return new Response('R2 binding CASOS_FOTOS no configurado', { status: 500 });
  }

  const key = `casos/${id}/${name}`;
  const object = await env.CASOS_FOTOS.get(key);

  if (!object) {
    return new Response('Foto no encontrada', { status: 404 });
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  if (!headers.has('content-type')) {
    headers.set('content-type', 'image/webp');
  }
  headers.set('etag', object.httpEtag);
  headers.set('cache-control', 'public, max-age=31536000, immutable');
  headers.set('x-content-type-options', 'nosniff');
  headers.set('x-robots-tag', 'noindex, nofollow');

  return new Response(object.body, { headers });
};
