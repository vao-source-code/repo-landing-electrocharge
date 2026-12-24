import { Injectable } from '@angular/core';
import { CHATBOT_CONFIG } from '../config/chatbot.config';

export interface CompressedPhoto {
  id: string;
  fingerprint: string;
  file: File;
  previewUrl: string;
  originalSize: number;
  compressedSize: number;
  width: number;
  height: number;
}

const MAX_RAW_FILE_BYTES = 25 * 1024 * 1024; // 25 MB máximo antes de comprimir
const MIN_IMAGE_DIMENSION = 200; // evita stickers/íconos minúsculos que no sirven

@Injectable({ providedIn: 'root' })
export class ImageCompressorService {
  validateRawFile(file: File): string | null {
    const type = (file.type || '').toLowerCase();
    const name = (file.name || '').toLowerCase();

    if (type.startsWith('video/') || /\.(mp4|mov|avi|mkv|webm)$/.test(name)) {
      return `"${file.name}" es un video. Por ahora solo podemos recibir fotos.`;
    }
    if (type === 'application/pdf' || name.endsWith('.pdf')) {
      return `"${file.name}" es un PDF. Sacale una foto o captura de pantalla y subila como imagen.`;
    }
    if (type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a)$/.test(name)) {
      return `"${file.name}" es un audio. Solo podés subir fotos desde tu cámara o galería.`;
    }
    if (!type.startsWith('image/')) {
      return `"${file.name}" no es una foto válida. Elegí una imagen de tu galería o sacá una foto con la cámara.`;
    }
    if (file.size === 0) {
      return `"${file.name}" parece estar vacía. Probá elegir otra foto.`;
    }
    if (file.size > MAX_RAW_FILE_BYTES) {
      return `"${file.name}" pesa demasiado (más de 25 MB). Probá sacar una foto normal con la cámara.`;
    }
    return null;
  }

  getFingerprint(file: File): string {
    return `${file.name}::${file.size}::${file.lastModified}`;
  }

  async compressToWebP(sourceFile: File): Promise<CompressedPhoto> {
    const validationError = this.validateRawFile(sourceFile);
    if (validationError) {
      throw new Error(validationError);
    }

    const img = await this.loadImage(sourceFile);
    const origW = img.naturalWidth || img.width;
    const origH = img.naturalHeight || img.height;

    if (origW < MIN_IMAGE_DIMENSION || origH < MIN_IMAGE_DIMENSION) {
      throw new Error(
        `"${sourceFile.name}" es demasiado chiquita y no se va a ver bien. Sacá una foto más clara o de más cerca.`
      );
    }

    const { width, height } = this.calculateSize(
      origW,
      origH,
      CHATBOT_CONFIG.MAX_IMAGE_DIMENSION
    );

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Tu navegador no pudo procesar la foto. Probá con otra imagen.');
    }

    ctx.drawImage(img, 0, 0, width, height);

    let blob = await this.canvasToBlob(canvas, 'image/webp', CHATBOT_CONFIG.WEBP_QUALITY);
    let extension = 'webp';

    // Fallback a JPEG si algún navegador antiguo (ej. iOS viejo) no soporta encoding WebP
    if (!blob || blob.type !== 'image/webp') {
      blob = await this.canvasToBlob(canvas, 'image/jpeg', 0.82);
      extension = 'jpg';
    }

    if (!blob) {
      throw new Error(`No pudimos preparar "${sourceFile.name}". Probá sacándola de nuevo.`);
    }

    const baseName =
      sourceFile.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_') || 'foto';
    const compressedFile = new File([blob], `${baseName}.${extension}`, {
      type: blob.type,
      lastModified: Date.now(),
    });

    const previewUrl = URL.createObjectURL(compressedFile);

    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      fingerprint: this.getFingerprint(sourceFile),
      file: compressedFile,
      previewUrl,
      originalSize: sourceFile.size,
      compressedSize: compressedFile.size,
      width,
      height,
    };
  }

  formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    const kb = bytes / 1024;
    if (kb < 1024) return `${Math.round(kb)} KB`;
    return `${(kb / 1024).toFixed(2)} MB`;
  }

  private calculateSize(
    origW: number,
    origH: number,
    maxDim: number
  ): { width: number; height: number } {
    if (origW <= maxDim && origH <= maxDim) {
      return { width: origW, height: origH };
    }
    const ratio = origW > origH ? maxDim / origW : maxDim / origH;
    return {
      width: Math.max(1, Math.round(origW * ratio)),
      height: Math.max(1, Math.round(origH * ratio)),
    };
  }

  private loadImage(file: File): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(
          new Error(
            `No pudimos abrir "${file.name}" (puede estar dañada o en un formato que el celular no convierte). Probá sacando una foto nueva.`
          )
        );
      };
      img.src = url;
    });
  }

  private canvasToBlob(
    canvas: HTMLCanvasElement,
    type: string,
    quality: number
  ): Promise<Blob | null> {
    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), type, quality);
    });
  }
}
