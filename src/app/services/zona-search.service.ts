import { Injectable } from '@angular/core';
import { ZONAS_AMBA, ZonaGrupo, ZonaItem } from '../data/zonas-amba.data';

interface GeorefLocalidad {
  nombre: string;
  provincia?: { nombre?: string };
  departamento?: { nombre?: string };
}

interface GeorefResponse {
  localidades?: GeorefLocalidad[];
}

const GEOREF_ENDPOINT = 'https://apis.datos.gob.ar/georef/api/localidades';

@Injectable({ providedIn: 'root' })
export class ZonaSearchService {
  private readonly cache = new Map<string, ZonaItem[]>();

  normalize(text: string): string {
    return text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  searchLocal(query: string, grupoFilter: ZonaGrupo | null = null, limit = 8): ZonaItem[] {
    const q = this.normalize(query);
    const pool = grupoFilter
      ? ZONAS_AMBA.filter((z) => z.grupo === grupoFilter)
      : ZONAS_AMBA;

    if (!q) {
      return pool.slice(0, limit);
    }

    const startsWith: ZonaItem[] = [];
    const includes: ZonaItem[] = [];

    for (const item of pool) {
      const normLabel = this.normalize(item.label);
      if (normLabel.startsWith(q)) {
        startsWith.push(item);
      } else if (normLabel.includes(q)) {
        includes.push(item);
      }
    }

    return [...startsWith, ...includes].slice(0, limit);
  }

  async searchGeoref(query: string, signal?: AbortSignal): Promise<ZonaItem[]> {
    const q = this.normalize(query);
    if (q.length < 3) return [];

    const cached = this.cache.get(q);
    if (cached) return cached;

    try {
      const url = `${GEOREF_ENDPOINT}?nombre=${encodeURIComponent(query.trim())}&max=6&campos=nombre,provincia.nombre,departamento.nombre`;
      const res = await fetch(url, { signal });
      if (!res.ok) return [];

      const json = (await res.json()) as GeorefResponse;
      const seen = new Set<string>();
      const results: ZonaItem[] = [];

      for (const loc of json.localidades || []) {
        const nombre = (loc.nombre || '').trim();
        const provincia = (loc.provincia?.nombre || '').trim();
        if (!nombre) continue;

        const isCaba = provincia.toLowerCase().includes('ciudad autónoma');
        const label = provincia ? `${nombre}, ${provincia}` : nombre;
        const key = this.normalize(label);
        if (seen.has(key)) continue;
        seen.add(key);

        results.push({
          label,
          grupo: provincia || 'Argentina',
          inCoverage: isCaba,
          source: 'georef',
        });
      }

      this.cache.set(q, results);
      return results;
    } catch {
      // Si Georef AR está lento o caído, fallamos en silencio sin trabar al usuario
      return [];
    }
  }
}
