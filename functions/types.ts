export interface Env {
  CASOS_FOTOS: R2Bucket;
}

export interface CasoFotoMeta {
  name: string;
  contentType: string;
  size: number;
}

export interface CasoPayload {
  motivo?: string;
  nombre?: string;
  propiedad?: string;
  detalleTecnico?: string;
  vehiculo?: string;
  cargador?: string;
  zona: string;
  comentarios?: string;
}

export interface CasoMetadata extends CasoPayload {
  id: string;
  createdAt: string;
  fotos: CasoFotoMeta[];
}

export const CASE_ID_REGEX = /^[a-z0-9]{6,20}$/;
export const FOTO_NAME_REGEX = /^foto-[1-9][0-9]*\.(webp|jpg|jpeg|png)$/;
