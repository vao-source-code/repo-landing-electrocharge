import { CommonModule } from '@angular/common';
import { Component, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CHATBOT_CONFIG } from '../../config/chatbot.config';
import { CasoApiService, CasoInput } from '../../services/caso-api.service';
import {
  CompressedPhoto,
  ImageCompressorService,
} from '../../services/image-compressor.service';

export type ChatStep =
  | 'propiedad'
  | 'vehiculo'
  | 'cargador'
  | 'zona'
  | 'contacto'
  | 'fotos'
  | 'resumen'
  | 'listo';

interface ChatMessage {
  sender: 'bot' | 'user';
  text: string;
}

@Component({
  selector: 'app-chatbot',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './chatbot.component.html',
  styleUrl: './chatbot.component.css',
})
export class ChatbotComponent implements OnDestroy {
  readonly maxPhotos = CHATBOT_CONFIG.MAX_PHOTOS;

  readonly propiedadOptions = [
    'Casa particular',
    'Edificio / Cochera con consorcio',
    'Empresa / Cochera comercial',
  ];

  readonly vehiculoOptions = [
    'Auto 100% eléctrico (EV)',
    'Híbrido enchufable (PHEV)',
    'Todavía estoy evaluando',
  ];

  readonly cargadorOptions = [
    'Ya tengo cargador',
    'Necesito comprar cargador + instalación',
    'Solo asesoramiento técnico',
  ];

  step = signal<ChatStep>('propiedad');
  messages = signal<ChatMessage[]>([
    {
      sender: 'bot',
      text: 'Hola! Te hago 5 preguntas rápidas y te pido unas fotos para armar tu caso y pasarlo directo por WhatsApp.',
    },
    {
      sender: 'bot',
      text: '¿Dónde sería la instalación?',
    },
  ]);

  // Datos capturados
  data: CasoInput = {
    propiedad: '',
    vehiculo: '',
    cargador: '',
    zona: '',
    nombre: '',
    comentarios: '',
  };

  // Inputs temporales
  vehiculoInput = '';
  zonaInput = '';
  nombreInput = '';
  comentariosInput = '';

  // Fotos comprimidas
  photos = signal<CompressedPhoto[]>([]);
  isCompressing = signal(false);
  isSubmitting = signal(false);
  errorMsg = signal<string | null>(null);

  // Resultado final
  casoId = signal<string | null>(null);
  casoUrl = signal<string | null>(null);
  whatsappUrl = signal<string | null>(null);

  constructor(
    public readonly compressor: ImageCompressorService,
    private readonly casoApi: CasoApiService
  ) {}

  ngOnDestroy(): void {
    this.revokePreviews();
  }

  selectPropiedad(option: string): void {
    this.data.propiedad = option;
    this.pushUser(option);
    this.pushBot('¿Qué vehículo tenés o pensás cargar? (Podés elegir una opción o escribir marca y modelo)');
    this.step.set('vehiculo');
  }

  selectVehiculo(option: string): void {
    const clean = option.trim();
    if (!clean) return;
    this.data.vehiculo = clean;
    this.vehiculoInput = '';
    this.pushUser(clean);
    this.pushBot('¿Ya contás con el cargador o necesitás que lo incluyamos?');
    this.step.set('cargador');
  }

  selectCargador(option: string): void {
    this.data.cargador = option;
    this.pushUser(option);
    this.pushBot('¿En qué barrio o localidad sería la instalación? (Ej: Palermo, Belgrano, Vicente López)');
    this.step.set('zona');
  }

  submitZona(): void {
    const clean = this.zonaInput.trim();
    if (!clean) return;
    this.data.zona = clean;
    this.zonaInput = '';
    this.pushUser(clean);
    this.pushBot('¿Cómo te llamás y tenés algún comentario técnico? (Ambos son opcionales)');
    this.step.set('contacto');
  }

  submitContacto(skip = false): void {
    if (!skip) {
      this.data.nombre = this.nombreInput.trim();
      this.data.comentarios = this.comentariosInput.trim();
    } else {
      this.data.nombre = '';
      this.data.comentarios = '';
    }

    const summary = [this.data.nombre, this.data.comentarios].filter(Boolean).join(' — ');
    this.pushUser(summary || 'Sin comentarios adicionales');
    this.pushBot(
      `Ahora subí o sacá hasta ${this.maxPhotos} fotos (tablero eléctrico, cochera o lugar donde iría el cargador). Se comprimen automáticamente a WebP antes de enviarse.`
    );
    this.step.set('fotos');
  }

  async onFilesSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const selected = input.files;
    if (!selected || selected.length === 0) return;

    this.errorMsg.set(null);
    const current = this.photos();
    const availableSlots = this.maxPhotos - current.length;

    if (availableSlots <= 0) {
      this.errorMsg.set(`Ya alcanzaste el máximo de ${this.maxPhotos} fotos.`);
      input.value = '';
      return;
    }

    const filesToProcess = Array.from(selected).slice(0, availableSlots);
    this.isCompressing.set(true);

    try {
      const newlyCompressed: CompressedPhoto[] = [];
      for (const file of filesToProcess) {
        if (!file.type.startsWith('image/')) {
          continue;
        }
        const compressed = await this.compressor.compressToWebP(file);
        newlyCompressed.push(compressed);
      }
      this.photos.set([...current, ...newlyCompressed]);
    } catch (err) {
      this.errorMsg.set(
        err instanceof Error ? err.message : 'No se pudo procesar alguna de las fotos.'
      );
    } finally {
      this.isCompressing.set(false);
      input.value = '';
    }
  }

  removePhoto(photoId: string): void {
    const target = this.photos().find((p) => p.id === photoId);
    if (target) {
      URL.revokeObjectURL(target.previewUrl);
    }
    this.photos.set(this.photos().filter((p) => p.id !== photoId));
  }

  goToResumen(): void {
    const count = this.photos().length;
    this.pushUser(
      count > 0 ? `${count} foto${count === 1 ? '' : 's'} lista${count === 1 ? '' : 's'} (WebP)` : 'Continuar sin fotos'
    );
    this.pushBot('Perfecto. Revisá el resumen y tocá el botón para guardar las fotos y abrir WhatsApp.');
    this.step.set('resumen');
  }

  async enviarCaso(): Promise<void> {
    this.errorMsg.set(null);
    this.isSubmitting.set(true);

    try {
      const response = await this.casoApi.crearCaso(this.data, this.photos());
      const url = response.url || '';
      const id = response.id || '';
      const count = response.fotosCount ?? this.photos().length;

      this.casoId.set(id);
      this.casoUrl.set(url);
      this.whatsappUrl.set(this.casoApi.buildWhatsAppUrl(this.data, url, count));

      this.pushBot(`Caso #${id} guardado. Tocá "Enviar por WhatsApp" para mandarlo con el link de las fotos.`);
      this.step.set('listo');
    } catch (err) {
      this.errorMsg.set(
        err instanceof Error ? err.message : 'Error al subir el caso. Intentá de nuevo.'
      );
    } finally {
      this.isSubmitting.set(false);
    }
  }

  reiniciar(): void {
    this.revokePreviews();
    this.photos.set([]);
    this.errorMsg.set(null);
    this.casoId.set(null);
    this.casoUrl.set(null);
    this.whatsappUrl.set(null);
    this.vehiculoInput = '';
    this.zonaInput = '';
    this.nombreInput = '';
    this.comentariosInput = '';
    this.data = {
      propiedad: '',
      vehiculo: '',
      cargador: '',
      zona: '',
      nombre: '',
      comentarios: '',
    };
    this.messages.set([
      {
        sender: 'bot',
        text: 'Hola! Te hago 5 preguntas rápidas y te pido unas fotos para armar tu caso y pasarlo directo por WhatsApp.',
      },
      {
        sender: 'bot',
        text: '¿Dónde sería la instalación?',
      },
    ]);
    this.step.set('propiedad');
  }

  private pushBot(text: string): void {
    this.messages.update((prev) => [...prev, { sender: 'bot', text }]);
    this.scrollToBottom();
  }

  private pushUser(text: string): void {
    this.messages.update((prev) => [...prev, { sender: 'user', text }]);
    this.scrollToBottom();
  }

  private scrollToBottom(): void {
    setTimeout(() => {
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
    }, 50);
  }

  private revokePreviews(): void {
    for (const p of this.photos()) {
      URL.revokeObjectURL(p.previewUrl);
    }
  }
}
