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
          ? 'No pudimos conectarnos con el servidor de fotos. Intentá de nuevo en unos segundos.'
          : `Hubo un problema al guardar tu consulta (error ${res.status}). Intentá de nuevo.`
      );
    }

    const json = (await res.json()) as CrearCasoResponse;
    if (!res.ok || !json.ok) {
      throw new Error(json.error || `No pudimos guardar tu consulta (error ${res.status}).`);
    }

    return json;
  }

  buildWhatsAppText(data: CasoInput, casoUrl: string, fotosCount: number): string {
    const lines = [
      'Hola! Quiero consultar por la instalación de un cargador eléctrico:',
      '',
      data.nombre ? `• Nombre: ${data.nombre}` : null,
      `• Lugar: ${data.propiedad}`,
      data.vehiculo ? `• Auto: ${data.vehiculo}` : null,
      data.cargador ? `• Cargador: ${data.cargador}` : null,
      `• Zona: ${data.zona}`,
      data.comentarios ? `• Detalles: ${data.comentarios}` : null,
      fotosCount > 0
        ? `• Ver mis ${fotosCount} foto${fotosCount === 1 ? '' : 's'}: ${casoUrl}`
        : `• Ver detalle de mi consulta: ${casoUrl}`,
    ].filter((line): line is string => line !== null);

    return lines.join('\n');
  }

  buildWhatsAppUrl(data: CasoInput, casoUrl: string, fotosCount: number): string {
    const text = encodeURIComponent(this.buildWhatsAppText(data, casoUrl, fotosCount));
    return `https://wa.me/${CHATBOT_CONFIG.WHATSAPP_PHONE}?text=${text}`;
  }
}
