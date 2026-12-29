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
import { CasoApiService, CasoInput, MotivoKey } from '../../services/caso-api.service';
import {
  CompressedPhoto,
  ImageCompressorService,
} from '../../services/image-compressor.service';
import { ZonaSearchService } from '../../services/zona-search.service';

export type ChatStep =
  | 'motivo'
  | 'propiedad'
  | 'detalle_lugar'
  | 'problema'
  | 'tipo_consulta'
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

interface MotivoOption extends StepOption {
  key: MotivoKey;
}

interface ChatMessage {
  sender: 'bot' | 'user';
  text: string;
}

const PATH_STEPS: Record<MotivoKey, ChatStep[]> = {
  instalar: [
    'motivo',
    'propiedad',
    'detalle_lugar',
    'vehiculo',
    'cargador',
    'zona',
    'contacto',
    'fotos',
  ],
  comprar: ['motivo', 'vehiculo', 'zona', 'contacto'],
  revision: ['motivo', 'problema', 'zona', 'contacto', 'fotos'],
  consulta: ['motivo', 'tipo_consulta', 'zona', 'contacto'],
};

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

  readonly motivoOptions: MotivoOption[] = [
    {
      key: 'instalar',
      icon: '🔌',
      label: 'Instalar un cargador',
      hint: 'En casa, edificio o empresa (con fotos para cotizar)',
      value: 'Instalar un cargador',
    },
    {
      key: 'comprar',
      icon: '🛒',
      label: 'Comprar un cargador',
      hint: 'Solo el equipo (sin instalación / envíos al país)',
      value: 'Comprar un cargador',
    },
    {
      key: 'revision',
      icon: '🔧',
      label: 'Revisión o problema técnico',
      hint: 'Ya tengo cargador y falla, carga lento o salta la térmica',
      value: 'Revisión o problema técnico',
    },
    {
      key: 'consulta',
      icon: '🏢',
      label: 'Empresas, consorcios o duda rápida',
      hint: 'Varias cocheras, presupuestos o asesoramiento puntual',
      value: 'Empresas, consorcios o consulta rápida',
    },
  ];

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

  readonly consorcioOptions: StepOption[] = [
    {
      icon: '✅',
      label: 'Ya tengo permiso del consorcio',
      hint: 'Solo falta cotizar e instalar',
      value: 'Edificio: ya tiene permiso del consorcio',
    },
    {
      icon: '📄',
      label: 'Necesito presupuesto / nota técnica para presentar',
      hint: 'Para que lo apruebe la administración',
      value: 'Edificio: necesita nota técnica / presupuesto para consorcio',
    },
    {
      icon: '🤔',
      label: 'Todavía no consulté / No sé cómo se hace',
      hint: 'Te orientamos con el paso a paso',
      value: 'Edificio: aún no consultó al consorcio',
    },
  ];

  readonly distanciaTableroOptions: StepOption[] = [
    {
      icon: '📏',
      label: 'Al lado (menos de 5 metros)',
      hint: 'El tablero está en el mismo garage o pared cercana',
      value: 'Tablero a menos de 5 metros',
    },
    {
      icon: '🚶',
      label: 'Cerca (entre 5 y 15 metros)',
      hint: 'Hay que tirar cable por pared o cañería',
      value: 'Tablero entre 5 y 15 metros',
    },
    {
      icon: '🏗️',
      label: 'Lejos (más de 15 metros o en otro piso)',
      hint: 'Recorrido largo o entre niveles',
      value: 'Tablero a más de 15 metros / otro piso',
    },
    {
      icon: '🤷',
      label: 'No sé / prefiero mostrarlo en fotos',
      hint: 'No hace falta medirlo exacto ahora',
      value: 'Distancia al tablero: no sabe (ver fotos)',
    },
  ];

  readonly problemaOptions: StepOption[] = [
    {
      icon: '⚡',
      label: 'Salta la térmica o el disyuntor',
      hint: 'Se corta la luz cuando enchufás el auto',
      value: 'Problema: salta la térmica o disyuntor',
    },
    {
      icon: '🐢',
      label: 'Carga muy lento',
      hint: 'Tarda mucho más de lo esperado',
      value: 'Problema: carga muy lento',
    },
    {
      icon: '🔴',
      label: 'Marca error o no enciende',
      hint: 'Luz roja, falla de puesta a tierra o no arranca',
      value: 'Problema: error en equipo / no enciende',
    },
    {
      icon: '🛠️',
      label: 'Adecuar o revisar una instalación existente',
      hint: 'Querés chequear seguridad o cambiar protecciones',
      value: 'Revisión / adecuación de instalación existente',
    },
  ];

  readonly tipoConsultaOptions: StepOption[] = [
    {
      icon: '🏢',
      label: 'Administración de consorcio / Edificio',
      hint: 'Pre-instalación o cargadores para varias cocheras',
      value: 'Consorcio / Edificio (varias cocheras)',
    },
    {
      icon: '🏭',
      label: 'Empresa, flota o estacionamiento',
      hint: 'Proyecto comercial o múltiples puntos de carga',
      value: 'Empresa / Estacionamiento / Flota',
    },
    {
      icon: '💬',
      label: 'Tengo una duda puntual',
      hint: 'Asesoramiento rápido antes de decidir',
      value: 'Consulta puntual / Asesoramiento',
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

  readonly photoGuidesInstalar = [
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

  readonly photoGuidesRevision = [
    {
      icon: '🔌',
      title: '1. El cargador o la luz de error',
      desc: 'Una foto del equipo enchufado o donde se vea la marca/modelo.',
    },
    {
      icon: '⚡',
      title: '2. El tablero eléctrico',
      desc: 'La caja de térmicas/disyuntor que alimenta el cargador.',
    },
  ];

  step = signal<ChatStep>('motivo');
  private stepHistory: ChatStep[] = [];
  motivoKey = signal<MotivoKey | null>(null);

  readonly totalSteps = computed(() => {
    const key = this.motivoKey();
    return key ? PATH_STEPS[key].length : 4;
  });

  readonly stepNumber = computed(() => {
    const key = this.motivoKey();
    const current = this.step();
    if (!key) return 1;
    const steps = PATH_STEPS[key];
    const idx = steps.indexOf(current);
    if (idx === -1) return steps.length;
    return idx + 1;
  });

  readonly progressPercent = computed(() => {
    const s = this.step();
    if (s === 'resumen' || s === 'listo') return 100;
    return Math.round((this.stepNumber() / this.totalSteps()) * 100);
  });

  readonly canGoBack = computed(() => {
    return this.stepHistory.length > 0 && this.step() !== 'listo' && !this.isSubmitting();
  });

  readonly isEdificio = computed(() => {
    return this.data.propiedad.toLowerCase().includes('edificio');
  });

  readonly isShippingPath = computed(() => this.motivoKey() === 'comprar');

  readonly activePhotoGuides = computed(() => {
    return this.motivoKey() === 'revision'
      ? this.photoGuidesRevision
      : this.photoGuidesInstalar;
  });

  readonly requiresR2 = computed(() => {
    const key = this.motivoKey();
    return key === 'instalar' || key === 'revision' || this.photos().length > 0;
  });

  messages = signal<ChatMessage[]>([
    {
      sender: 'bot',
      text: '¡Hola! Te hago unas preguntas muy rápidas para pasarte todo armado a WhatsApp.',
    },
    {
      sender: 'bot',
      text: '¿En qué te podemos ayudar hoy?',
    },
  ]);

  // Datos capturados
  data: CasoInput = {
    motivoKey: null,
    motivo: '',
    propiedad: '',
    detalleTecnico: '',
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

  get escapeWhatsAppUrl(): string {
    return this.casoApi.buildEscapeWhatsAppUrl(this.data);
  }

  selectMotivo(opt: MotivoOption): void {
    this.clearNotices();
    this.motivoKey.set(opt.key);
    this.data.motivoKey = opt.key;
    this.data.motivo = opt.value;
    this.pushUser(opt.label);

    if (opt.key === 'instalar') {
      this.pushBot('Perfecto. ¿Dónde querés instalar el cargador?');
      this.advanceTo('propiedad');
    } else if (opt.key === 'comprar') {
      this.pushBot('¡Genial! ¿Para qué auto sería el cargador? (Elegí una opción o escribí el modelo)');
      this.advanceTo('vehiculo');
    } else if (opt.key === 'revision') {
      this.pushBot('Contame qué problema estás teniendo con el cargador o la instalación:');
      this.advanceTo('problema');
    } else {
      this.pushBot('¿Qué tipo de consulta querés hacernos?');
      this.advanceTo('tipo_consulta');
    }
  }

  selectPropiedad(value: string): void {
    this.clearNotices();
    this.data.propiedad = value;
    this.pushUser(value);

    if (value.toLowerCase().includes('edificio')) {
      this.pushBot('En edificios suele influir el permiso del consorcio. ¿Cómo está ese tema hoy?');
    } else {
      this.pushBot(
        '¿A qué distancia aprox. está la caja de térmicas (tablero) de donde estacionás el auto?'
      );
    }
    this.advanceTo('detalle_lugar');
  }

  selectDetalleLugar(value: string): void {
    this.clearNotices();
    this.data.detalleTecnico = value;
    this.pushUser(value);
    this.pushBot('¿Qué tipo de auto vas a cargar? (O escribí el modelo abajo)');
    this.advanceTo('vehiculo');
  }

  selectProblema(value: string): void {
    this.clearNotices();
    this.data.detalleTecnico = value;
    this.pushUser(value);
    this.pushBot('¿En qué barrio o localidad está instalado el cargador?');
    this.zonaOutOfCoverage.set(null);
    this.updateZonaSuggestions();
    this.advanceTo('zona');
  }

  selectTipoConsulta(value: string): void {
    this.clearNotices();
    this.data.propiedad = value;
    this.pushUser(value);
    this.pushBot('¿En qué barrio o localidad sería?');
    this.zonaOutOfCoverage.set(null);
    this.updateZonaSuggestions();
    this.advanceTo('zona');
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

    if (this.motivoKey() === 'comprar') {
      this.pushBot('¿En qué localidad o provincia estás? (Para coordinar retiro o envío)');
      this.zonaOutOfCoverage.set(null);
      this.updateZonaSuggestions();
      this.advanceTo('zona');
    } else {
      this.pushBot('¿Ya tenés el cargador o necesitás comprarlo también?');
      this.advanceTo('cargador');
    }
  }

  selectCargador(value: string): void {
    this.clearNotices();
    this.data.cargador = value;
    this.pushUser(value);
    this.pushBot('¿En qué barrio o localidad está la cochera? Elegí tu zona o empezá a escribir.');
    this.zonaOutOfCoverage.set(null);
    this.updateZonaSuggestions();
    this.advanceTo('zona');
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

    // En "Comprar cargador" hacemos envíos a todo el país: no mostramos aviso fuera de cobertura
    if (!item.inCoverage && !this.isShippingPath()) {
      this.zonaInput = item.label;
      this.zonaOutOfCoverage.set(item);
      this.zonaSuggestions.set([]);
      this.scrollToBottom();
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
      this.errorMsg.set(
        'Escribí tu barrio o localidad, o elegí uno de la lista (ej: Palermo, Vicente López).'
      );
      return;
    }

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

    const inCoverage = this.isShippingPath() || exactLocal || this.selectedZonaGrupo() !== null;
    this.confirmZonaValue(label, inCoverage);
  }

  private confirmZonaValue(label: string, inCoverage: boolean): void {
    this.clearNotices();
    this.cancelGeorefSearch();
    const finalZona = inCoverage ? label : `${label} [Fuera de zona]`;
    this.data.zona = finalZona;
    this.pushUser(finalZona);

    if (this.motivoKey() === 'consulta') {
      this.pushBot('¿Cómo te llamás y qué nos querés consultar? (Contanos en pocas palabras)');
    } else {
      this.pushBot(
        '¿Cómo te llamás? Si querés, podés sumar algún detalle extra (ambos son opcionales).'
      );
    }
    this.advanceTo('contacto');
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

    const key = this.motivoKey();
    if (key === 'instalar' || key === 'revision') {
      this.pushBot(
        key === 'revision'
          ? 'Último paso (opcional): si podés, sacale una foto al cargador/error y al tablero eléctrico para diagnosticarlo más rápido.'
          : 'Último paso: sacá o elegí 1 a 3 fotos del lugar. No hace falta que sean perfectas, con el tablero y la cochera ya nos alcanza.'
      );
      this.confirmNoPhotos.set(false);
      this.advanceTo('fotos');
    } else {
      this.pushBot('¡Listo! Revisá el resumen y tocá el botón verde para abrir WhatsApp.');
      this.advanceTo('resumen');
    }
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
        this.scrollToBottom();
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

    if (count === 0 && !forceWithoutPhotos && this.motivoKey() === 'instalar') {
      this.confirmNoPhotos.set(true);
      this.scrollToBottom();
      return;
    }

    this.confirmNoPhotos.set(false);
    this.pushUser(
      count > 0
        ? `${count} foto${count === 1 ? '' : 's'} cargada${count === 1 ? '' : 's'}`
        : 'Continuar sin fotos por ahora'
    );
    this.pushBot(
      '¡Genial! Revisá que los datos estén bien y tocá el botón verde para preparar tu WhatsApp.'
    );
    this.advanceTo('resumen');
  }

  volverAtras(): void {
    if (!this.canGoBack()) return;
    this.clearNotices();
    this.confirmNoPhotos.set(false);

    const prevStep = this.stepHistory.pop();
    if (!prevStep) return;

    if (prevStep === 'motivo') {
      this.motivoKey.set(null);
      this.data.motivoKey = null;
      this.data.motivo = '';
    }

    this.messages.update((msgs) => (msgs.length > 2 ? msgs.slice(0, -2) : msgs));
    this.step.set(prevStep);
    this.scrollToBottom();
  }

  async enviarCaso(): Promise<void> {
    if (this.isSubmitting()) return;
    this.clearNotices();

    // Caminos rápidos sin fotos (comprar / consulta): abrimos WhatsApp directo sin gastar escritura en R2
    if (!this.requiresR2()) {
      this.casoId.set(null);
      this.casoUrl.set(null);
      this.whatsappText.set(this.casoApi.buildWhatsAppText(this.data, null, 0));
      this.whatsappUrl.set(this.casoApi.buildWhatsAppUrl(this.data, null, 0));
      this.pushBot('¡Listo! Tocá el botón verde de abajo para abrir WhatsApp y enviar tu consulta.');
      this.advanceTo('listo');
      return;
    }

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
      this.advanceTo('listo');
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
      this.infoNotice.set(
        'No pudimos copiar automático, pero podés usar el botón verde de WhatsApp.'
      );
    }
  }

  reiniciar(): void {
    this.revokePreviews();
    this.photos.set([]);
    this.clearNotices();
    this.confirmNoPhotos.set(false);
    this.stepHistory = [];
    this.motivoKey.set(null);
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
      motivoKey: null,
      motivo: '',
      propiedad: '',
      detalleTecnico: '',
      vehiculo: '',
      cargador: '',
      zona: '',
      nombre: '',
      comentarios: '',
    };
    this.messages.set([
      {
        sender: 'bot',
        text: '¡Hola! Te hago unas preguntas muy rápidas para pasarte todo armado a WhatsApp.',
      },
      {
        sender: 'bot',
        text: '¿En qué te podemos ayudar hoy?',
      },
    ]);
    this.step.set('motivo');
  }

  private advanceTo(nextStep: ChatStep): void {
    this.stepHistory.push(this.step());
    this.step.set(nextStep);
    this.scrollToBottom();
  }

  private updateZonaSuggestions(): void {
    this.cancelGeorefSearch();
    const query = this.zonaInput.trim();
    const grupo = this.selectedZonaGrupo();
    const local = this.zonaSearch.searchLocal(query, grupo, 8);
    this.zonaSuggestions.set(local);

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
