import { Injectable } from '@angular/core';
import { CHATBOT_CONFIG } from '../config/chatbot.config';
import { CompressedPhoto } from './image-compressor.service';

export interface CasoInput {
  nombre: string;
  propiedad: string;
  vehiculo: string;
  cargador: string;
  zona: string;
  comentarios: string;
}

export interface CrearCasoResponse {
  ok: boolean;
  id?: string;
  url?: string;
  fotosCount?: number;
  error?: string;
}

@Injectable({ providedIn: 'root' })
export class CasoApiService {
  async crearCaso(data: CasoInput, fotos: CompressedPhoto[]): Promise<CrearCasoResponse> {
    const formData = new FormData();
    formData.append('payload', JSON.stringify(data));

    for (const foto of fotos) {
      formData.append('fotos', foto.file, foto.file.name);
    }

    const res = await fetch('/api/crear-caso', {
      method: 'POST',
      body: formData,
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error(
        res.status === 404
          ? 'El endpoint /api/crear-caso no respondió. En local ejecutá "npm run dev:pages" (Wrangler) o desplegá en Cloudflare Pages.'
          : `Error inesperado del servidor (HTTP ${res.status}).`
      );
    }

    const json = (await res.json()) as CrearCasoResponse;
    if (!res.ok || !json.ok) {
      throw new Error(json.error || `Error al crear el caso (HTTP ${res.status}).`);
    }

    return json;
  }

  buildWhatsAppUrl(data: CasoInput, casoUrl: string, fotosCount: number): string {
    const lines = [
      'Hola! Quiero consultar por una instalación de cargador eléctrico:',
      '',
      data.nombre ? `• Nombre: ${data.nombre}` : null,
      `• Propiedad: ${data.propiedad}`,
      data.vehiculo ? `• Vehículo: ${data.vehiculo}` : null,
      data.cargador ? `• Cargador: ${data.cargador}` : null,
      `• Zona: ${data.zona}`,
      data.comentarios ? `• Comentarios: ${data.comentarios}` : null,
      `• Fotos adjuntas (${fotosCount}): ${casoUrl}`,
    ].filter((line): line is string => line !== null);

    const text = encodeURIComponent(lines.join('\n'));
    return `https://wa.me/${CHATBOT_CONFIG.WHATSAPP_PHONE}?text=${text}`;
  }
}
