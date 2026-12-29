import { CommonModule } from '@angular/common';
import {
  Component,
  computed,
  ElementRef,
  EventEmitter,
  Input,
  OnDestroy,
  Output,
  signal,
  ViewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CHATBOT_CONFIG } from '../../config/chatbot.config';
import { ZONA_GRUPOS, ZonaGrupo, ZonaItem } from '../../data/zonas-amba.data';
import { CasoApiService, CasoInput } from '../../services/caso-api.service';
import {
  CompressedPhoto,
  ImageCompressorService,
} from '../../services/image-compressor.service';
import { ZonaSearchService } from '../../services/zona-search.service';

export type ChatStep =
  | 'propiedad'
  | 'vehiculo'
  | 'cargador'
  | 'zona'
  | 'contacto'
  | 'fotos'
  | 'resumen'
  | 'listo';

interface StepOption {
  icon: string;
  label: string;
  hint: string;
  value: string;
}

interface ChatMessage {
  sender: 'bot' | 'user';
  text: string;
}

const STEP_ORDER: ChatStep[] = [
  'propiedad',
  'vehiculo',
  'cargador',
  'zona',
  'contacto',
  'fotos',
  'resumen',
  'listo',
];

@Component({
  selector: 'app-chatbot',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './chatbot.component.html',
  styleUrl: './chatbot.component.css',
})
export class ChatbotComponent implements OnDestroy {
  @Input() mode: 'page' | 'widget' = 'page';
  @Output() closeRequested = new EventEmitter<void>();

  @ViewChild('chatBody') private chatBodyRef?: ElementRef<HTMLElement>;

  readonly maxPhotos = CHATBOT_CONFIG.MAX_PHOTOS;

  readonly propiedadOptions: StepOption[] = [
    {
      icon: '🏠',
      label: 'Casa o PH',
      hint: 'Garage o cochera propia',
      value: 'Casa o PH',
    },
    {
      icon: '🏢',
      label: 'Edificio / Departamento',
      hint: 'Cochera compartida o con consorcio',
      value: 'Edificio / Cochera con consorcio',
    },
    {
      icon: '🏭',
      label: 'Empresa o local',
      hint: 'Cochera comercial o flota',
      value: 'Empresa / Cochera comercial',
    },
  ];

  readonly vehiculoOptions: StepOption[] = [
    {
      icon: '⚡',
      label: '100% Eléctrico',
      hint: 'Funciona solo con batería',
      value: 'Auto 100% eléctrico (EV)',
    },
    {
      icon: '🔋',
      label: 'Híbrido enchufable',
      hint: 'Usa nafta y también se enchufa',
      value: 'Híbrido enchufable (PHEV)',
    },
    {
      icon: '🤔',
      label: 'Todavía lo estoy por comprar',
      hint: 'Quiero cotizar antes de recibirlo',
      value: 'Todavía en evaluación / por comprar',
    },
  ];

  readonly cargadorOptions: StepOption[] = [
    {
      icon: '✅',
      label: 'Ya tengo el cargador',
      hint: 'Solo necesito la instalación eléctrica',
      value: 'Ya tiene cargador (solo instalación)',
    },
    {
      icon: '🛒',
      label: 'Necesito cargador + instalación',
      hint: 'Quiero que incluyan el equipo',
      value: 'Necesita cargador + instalación',
    },
    {
      icon: '💬',
      label: 'No estoy seguro, quiero asesoramiento',
      hint: 'Te ayudamos a elegir el adecuado',
      value: 'Requiere asesoramiento',
    },
  ];

  readonly zonaRapidaOptions: ZonaGrupo[] = ZONA_GRUPOS;

  // Estado del buscador de zonas (local AMBA + fallback Georef AR)
  selectedZonaGrupo = signal<ZonaGrupo | null>(null);
  zonaSuggestions = signal<ZonaItem[]>([]);
  isSearchingGeoref = signal(false);
  zonaOutOfCoverage = signal<ZonaItem | null>(null);
  private georefTimer: ReturnType<typeof setTimeout> | null = null;
  private georefAbort: AbortController | null = null;

  readonly photoGuides = [
    {
      icon: '⚡',
      title: '1. El tablero eléctrico',
      desc: 'La caja de llaves térmicas/disyuntor (si podés, abrí la tapita).',
    },
    {
      icon: '🚗',
      title: '2. Tu cochera o garage',
      desc: 'El lugar donde estacionás y la pared donde iría el cargador.',
    },
    {
      icon: '📏',
      title: '3. El recorrido (opcional)',
      desc: 'Si el tablero está lejos del auto, una foto del paso entre ambos.',
    },
  ];

  step = signal<ChatStep>('propiedad');

  readonly stepNumber = computed(() => {
    const idx = STEP_ORDER.indexOf(this.step());
    return Math.min(idx + 1, 6);
  });

  readonly progressPercent = computed(() => {
    const idx = STEP_ORDER.indexOf(this.step());
    if (this.step() === 'resumen' || this.step() === 'listo') return 100;
    return Math.round(((idx + 1) / 6) * 100);
  });

  readonly canGoBack = computed(() => {
    const s = this.step();
    return s !== 'propiedad' && s !== 'listo' && !this.isSubmitting();
  });

  messages = signal<ChatMessage[]>([
    {
      sender: 'bot',
      text: '¡Hola! En menos de 1 minuto te ayudo a armar tu consulta con fotos para pasártela lista por WhatsApp.',
    },
    {
      sender: 'bot',
      text: 'Paso 1: ¿Dónde querés instalar el cargador?',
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
  infoNotice = signal<string | null>(null);
  confirmNoPhotos = signal(false);

  // Resultado final
  casoId = signal<string | null>(null);
  casoUrl = signal<string | null>(null);
  whatsappUrl = signal<string | null>(null);
  whatsappText = signal<string | null>(null);
  copiedFeedback = signal(false);

  constructor(
    public readonly compressor: ImageCompressorService,
    private readonly casoApi: CasoApiService,
    private readonly zonaSearch: ZonaSearchService
  ) {}

  ngOnDestroy(): void {
    this.revokePreviews();
    this.cancelGeorefSearch();
  }

  selectPropiedad(value: string): void {
    this.clearNotices();
    this.data.propiedad = value;
    this.pushUser(value);
    this.pushBot('Paso 2: ¿Qué tipo de auto vas a cargar? (O escribí el modelo abajo)');
    this.step.set('vehiculo');
  }

  selectVehiculo(value: string): void {
    const clean = value.trim();
    if (clean.length < 2) {
      this.errorMsg.set('Escribí al menos 2 letras o elegí una de las opciones de arriba.');
      return;
    }
    this.clearNotices();
    this.data.vehiculo = clean;
    this.vehiculoInput = clean;
    this.pushUser(clean);
    this.pushBot('Paso 3: ¿Ya tenés el cargador o necesitás comprarlo también?');
    this.step.set('cargador');
  }

  selectCargador(value: string): void {
    this.clearNotices();
    this.data.cargador = value;
    this.pushUser(value);
    this.pushBot('Paso 4: ¿En qué barrio o localidad está la cochera? Elegí tu zona o empezá a escribir.');
    this.zonaOutOfCoverage.set(null);
    this.updateZonaSuggestions();
    this.step.set('zona');
  }

  toggleZonaGrupo(grupo: ZonaGrupo): void {
    this.clearNotices();
    this.zonaOutOfCoverage.set(null);
    const next = this.selectedZonaGrupo() === grupo ? null : grupo;
    this.selectedZonaGrupo.set(next);
    this.updateZonaSuggestions();
  }

  onZonaInputChange(value: string): void {
    this.zonaInput = value;
    this.zonaOutOfCoverage.set(null);
    this.clearNotices();
    this.updateZonaSuggestions();
  }

  selectZonaSuggestion(item: ZonaItem): void {
    this.clearNotices();
    this.cancelGeorefSearch();

    if (!item.inCoverage) {
      this.zonaInput = item.label;
      this.zonaOutOfCoverage.set(item);
      this.zonaSuggestions.set([]);
      return;
    }

    this.zonaOutOfCoverage.set(null);
    this.zonaInput = item.label;
    this.confirmZonaValue(item.label, true);
  }

  confirmOutOfCoverageZona(): void {
    const item = this.zonaOutOfCoverage();
    if (!item) return;
    this.zonaOutOfCoverage.set(null);
    this.confirmZonaValue(item.label, false);
  }

  submitZona(): void {
    const clean = this.zonaInput.trim().replace(/-\s*$/, '').trim();
    if (clean.length < 2) {
      this.errorMsg.set('Escribí tu barrio o localidad, o elegí uno de la lista (ej: Palermo, Vicente López).');
      return;
    }

    // Si coincide exactamente con una sugerencia local o hay filtro de grupo activo, está en cobertura
    const localMatches = this.zonaSearch.searchLocal(clean, this.selectedZonaGrupo(), 1);
    const exactLocal =
      localMatches.length > 0 &&
      this.zonaSearch.normalize(localMatches[0].label).includes(this.zonaSearch.normalize(clean));

    const outItem = this.zonaOutOfCoverage();
    if (outItem && this.zonaSearch.normalize(outItem.label) === this.zonaSearch.normalize(clean)) {
      this.confirmZonaValue(outItem.label, false);
      return;
    }

    const label =
      !exactLocal && this.selectedZonaGrupo()
        ? `${clean}, ${this.selectedZonaGrupo()}`
        : exactLocal
          ? localMatches[0].label
          : clean;

    this.confirmZonaValue(label, exactLocal || this.selectedZonaGrupo() !== null);
  }

  private confirmZonaValue(label: string, inCoverage: boolean): void {
    this.clearNotices();
    this.cancelGeorefSearch();
    const finalZona = inCoverage ? label : `${label} [Fuera de zona]`;
    this.data.zona = finalZona;
    this.pushUser(finalZona);
    this.pushBot('Paso 5: ¿Cómo te llamás? Si querés, podés sumar algún detalle (ambos son opcionales).');
    this.step.set('contacto');
  }

  private updateZonaSuggestions(): void {
    this.cancelGeorefSearch();
    const query = this.zonaInput.trim();
    const grupo = this.selectedZonaGrupo();
    const local = this.zonaSearch.searchLocal(query, grupo, 8);
    this.zonaSuggestions.set(local);

    // Si escribió >= 3 letras y hay pocas coincidencias en CABA/GBA, consultamos la API pública Georef AR
    if (query.length >= 3 && local.length < 3 && !grupo) {
      this.isSearchingGeoref.set(true);
      this.georefTimer = setTimeout(async () => {
        const controller = new AbortController();
        this.georefAbort = controller;
        const remote = await this.zonaSearch.searchGeoref(query, controller.signal);
        if (controller.signal.aborted) return;

        this.isSearchingGeoref.set(false);
        if (remote.length > 0) {
          const existingKeys = new Set(local.map((l) => this.zonaSearch.normalize(l.label)));
          const merged = [
            ...local,
            ...remote.filter((r) => !existingKeys.has(this.zonaSearch.normalize(r.label))),
          ].slice(0, 8);
          this.zonaSuggestions.set(merged);
        }
      }, 350);
    }
  }

  private cancelGeorefSearch(): void {
    if (this.georefTimer) {
      clearTimeout(this.georefTimer);
      this.georefTimer = null;
    }
    if (this.georefAbort) {
      this.georefAbort.abort();
      this.georefAbort = null;
    }
    this.isSearchingGeoref.set(false);
  }

  submitContacto(skip = false): void {
    this.clearNotices();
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
      'Paso 6 (último): Sacá o elegí 1 a 3 fotos del lugar. No hace falta que sean perfectas, con que se vea el tablero y la cochera ya nos alcanza.'
    );
    this.confirmNoPhotos.set(false);
    this.step.set('fotos');
  }

  async onFilesSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const selected = input.files;
    if (!selected || selected.length === 0) return;

    this.clearNotices();
    this.confirmNoPhotos.set(false);

    const current = this.photos();
    const availableSlots = this.maxPhotos - current.length;

    if (availableSlots <= 0) {
      this.infoNotice.set(
        `Ya cargaste el máximo de ${this.maxPhotos} fotos. Si querés cambiar alguna, tocá "Quitar" primero.`
      );
      input.value = '';
      return;
    }

    const rawFiles = Array.from(selected);
    const notices: string[] = [];

    if (rawFiles.length > availableSlots) {
      notices.push(
        `Solo podemos guardar hasta ${this.maxPhotos} fotos en total. Procesamos las primeras ${availableSlots}.`
      );
    }

    const filesToProcess = rawFiles.slice(0, availableSlots);
    const existingFingerprints = new Set(current.map((p) => p.fingerprint));

    this.isCompressing.set(true);
    const newlyCompressed: CompressedPhoto[] = [];

    try {
      for (const file of filesToProcess) {
        const fp = this.compressor.getFingerprint(file);
        if (existingFingerprints.has(fp)) {
          notices.push(`"${file.name}" ya estaba agregada, la omitimos para no repetirla.`);
          continue;
        }

        try {
          const compressed = await this.compressor.compressToWebP(file);
          existingFingerprints.add(fp);
          newlyCompressed.push(compressed);
        } catch (err) {
          notices.push(
            err instanceof Error
              ? err.message
              : `No pudimos cargar "${file.name}". Probá con otra foto.`
          );
        }
      }

      if (newlyCompressed.length > 0) {
        this.photos.set([...current, ...newlyCompressed]);
      }

      if (notices.length > 0) {
        if (newlyCompressed.length > 0) {
          this.infoNotice.set(notices.join(' '));
        } else {
          this.errorMsg.set(notices.join(' '));
        }
      }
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
    this.clearNotices();
  }

  goToResumen(forceWithoutPhotos = false): void {
    this.clearNotices();
    const count = this.photos().length;

    if (count === 0 && !forceWithoutPhotos) {
      this.confirmNoPhotos.set(true);
      return;
    }

    this.confirmNoPhotos.set(false);
    this.pushUser(
      count > 0
        ? `${count} foto${count === 1 ? '' : 's'} cargada${count === 1 ? '' : 's'}`
        : 'Continuar sin fotos por ahora'
    );
    this.pushBot('¡Genial! Revisá que los datos estén bien y tocá el botón verde para preparar tu WhatsApp.');
    this.step.set('resumen');
  }

  volverAtras(): void {
    if (!this.canGoBack()) return;
    this.clearNotices();
    this.confirmNoPhotos.set(false);

    const currentIdx = STEP_ORDER.indexOf(this.step());
    if (currentIdx <= 0) return;

    const prevStep = STEP_ORDER[currentIdx - 1];

    // Quita el último par (respuesta del usuario + siguiente pregunta del bot)
    this.messages.update((msgs) => (msgs.length > 2 ? msgs.slice(0, -2) : msgs));
    this.step.set(prevStep);
  }

  async enviarCaso(): Promise<void> {
    if (this.isSubmitting()) return;
    this.clearNotices();
    this.isSubmitting.set(true);

    try {
      const response = await this.casoApi.crearCaso(this.data, this.photos());
      const url = response.url || '';
      const id = response.id || '';
      const count = response.fotosCount ?? this.photos().length;

      this.casoId.set(id);
      this.casoUrl.set(url);
      this.whatsappText.set(this.casoApi.buildWhatsAppText(this.data, url, count));
      this.whatsappUrl.set(this.casoApi.buildWhatsAppUrl(this.data, url, count));

      this.pushBot(
        '¡Listo! Ya guardamos tu consulta. Tocá el botón verde de abajo para abrir WhatsApp y enviarla.'
      );
      this.step.set('listo');
    } catch (err) {
      this.errorMsg.set(
        err instanceof Error
          ? err.message
          : 'No pudimos guardar las fotos. Revisá tu conexión e intentá de nuevo.'
      );
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async copiarMensaje(): Promise<void> {
    const text = this.whatsappText();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      this.copiedFeedback.set(true);
      setTimeout(() => this.copiedFeedback.set(false), 2500);
    } catch {
      this.infoNotice.set('No pudimos copiar automático, pero podés usar el botón verde de WhatsApp.');
    }
  }

  reiniciar(): void {
    this.revokePreviews();
    this.photos.set([]);
    this.clearNotices();
    this.confirmNoPhotos.set(false);
    this.casoId.set(null);
    this.casoUrl.set(null);
    this.whatsappUrl.set(null);
    this.whatsappText.set(null);
    this.copiedFeedback.set(false);
    this.vehiculoInput = '';
    this.zonaInput = '';
    this.selectedZonaGrupo.set(null);
    this.zonaSuggestions.set([]);
    this.zonaOutOfCoverage.set(null);
    this.cancelGeorefSearch();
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
        text: '¡Hola! En menos de 1 minuto te ayudo a armar tu consulta con fotos para pasártela lista por WhatsApp.',
      },
      {
        sender: 'bot',
        text: 'Paso 1: ¿Dónde querés instalar el cargador?',
      },
    ]);
    this.step.set('propiedad');
  }

  private clearNotices(): void {
    this.errorMsg.set(null);
    this.infoNotice.set(null);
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
    requestAnimationFrame(() => {
      setTimeout(() => {
        if (this.mode === 'widget' && this.chatBodyRef?.nativeElement) {
          const el = this.chatBodyRef.nativeElement;
          el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
        } else {
          window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
        }
      }, 80);
    });
  }

  private revokePreviews(): void {
    for (const p of this.photos()) {
      URL.revokeObjectURL(p.previewUrl);
    }
  }
}
