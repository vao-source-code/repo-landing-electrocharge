import { Injectable } from '@angular/core';
import { CHATBOT_CONFIG } from '../config/chatbot.config';
import { CompressedPhoto } from './image-compressor.service';

export type MotivoKey = 'instalar' | 'comprar' | 'revision' | 'consulta';

export interface CasoInput {
  motivoKey: MotivoKey | null;
  motivo: string;
  nombre: string;
  propiedad: string;
  detalleTecnico: string;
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
    formData.append(
      'payload',
      JSON.stringify({
        motivo: data.motivo,
        nombre: data.nombre,
        propiedad: data.propiedad,
        detalleTecnico: data.detalleTecnico,
        vehiculo: data.vehiculo,
        cargador: data.cargador,
        zona: data.zona,
        comentarios: data.comentarios,
      })
    );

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

  buildWhatsAppText(data: CasoInput, casoUrl: string | null, fotosCount: number): string {
    const headerByMotivo: Record<MotivoKey, string> = {
      instalar: 'Hola! Quiero consultar por la instalación de un cargador eléctrico:',
      comprar: 'Hola! Quiero consultar para comprar un cargador eléctrico:',
      revision: 'Hola! Necesito revisión técnica por un problema con un cargador:',
      consulta: 'Hola! Quiero hacer una consulta por cargadores eléctricos:',
    };

    const intro = data.motivoKey
      ? headerByMotivo[data.motivoKey]
      : 'Hola! Quiero hacer una consulta por cargadores eléctricos:';

    const lines = [
      intro,
      '',
      data.motivo ? `• Motivo: ${data.motivo}` : null,
      data.nombre ? `• Nombre: ${data.nombre}` : null,
      data.propiedad ? `• Lugar / Tipo: ${data.propiedad}` : null,
      data.detalleTecnico ? `• Detalle técnico: ${data.detalleTecnico}` : null,
      data.vehiculo ? `• Auto: ${data.vehiculo}` : null,
      data.cargador ? `• Cargador: ${data.cargador}` : null,
      data.zona ? `• Zona: ${data.zona}` : null,
      data.comentarios ? `• Comentarios: ${data.comentarios}` : null,
      casoUrl
        ? fotosCount > 0
          ? `• Ver mis ${fotosCount} foto${fotosCount === 1 ? '' : 's'}: ${casoUrl}`
          : `• Ver detalle de mi consulta: ${casoUrl}`
        : null,
    ].filter((line): line is string => line !== null);

    return lines.join('\n');
  }

  buildWhatsAppUrl(data: CasoInput, casoUrl: string | null, fotosCount: number): string {
    const text = encodeURIComponent(this.buildWhatsAppText(data, casoUrl, fotosCount));
    return `https://wa.me/${CHATBOT_CONFIG.WHATSAPP_PHONE}?text=${text}`;
  }

  /**
   * Vía de escape APB: arma un mensaje directo con los datos que el usuario ya alcanzó a cargar.
   */
  buildEscapeWhatsAppUrl(data: CasoInput): string {
    const collected = [
      data.motivo ? `• Motivo: ${data.motivo}` : null,
      data.propiedad ? `• Lugar / Tipo: ${data.propiedad}` : null,
      data.detalleTecnico ? `• Detalle: ${data.detalleTecnico}` : null,
      data.vehiculo ? `• Auto: ${data.vehiculo}` : null,
      data.cargador ? `• Cargador: ${data.cargador}` : null,
      data.zona ? `• Zona: ${data.zona}` : null,
      data.nombre ? `• Nombre: ${data.nombre}` : null,
    ].filter((line): line is string => line !== null);

    const lines =
      collected.length > 0
        ? [
            'Hola! Estaba completando el asistente web y prefiero escribirles directo por acá:',
            '',
            ...collected,
          ]
        : ['Hola! Quiero consultar por cargadores eléctricos / instalación.'];

    return `https://wa.me/${CHATBOT_CONFIG.WHATSAPP_PHONE}?text=${encodeURIComponent(lines.join('\n'))}`;
  }
}
