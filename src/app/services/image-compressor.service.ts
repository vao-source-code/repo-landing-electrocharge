import { Injectable } from '@angular/core';
import { CHATBOT_CONFIG } from '../config/chatbot.config';

export interface CompressedPhoto {
  id: string;
  file: File;
  previewUrl: string;
  originalSize: number;
  compressedSize: number;
  width: number;
  height: number;
}

@Injectable({ providedIn: 'root' })
export class ImageCompressorService {
  async compressToWebP(sourceFile: File): Promise<CompressedPhoto> {
    const img = await this.loadImage(sourceFile);
    const { width, height } = this.calculateSize(
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
      CHATBOT_CONFIG.MAX_IMAGE_DIMENSION
    );

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('No se pudo inicializar el canvas para comprimir la imagen.');
    }

    ctx.drawImage(img, 0, 0, width, height);

    let blob = await this.canvasToBlob(canvas, 'image/webp', CHATBOT_CONFIG.WEBP_QUALITY);
    let extension = 'webp';

    // Fallback a JPEG si algún navegador antiguo no soporta encoding WebP
    if (!blob || blob.type !== 'image/webp') {
      blob = await this.canvasToBlob(canvas, 'image/jpeg', 0.82);
      extension = 'jpg';
    }

    if (!blob) {
      throw new Error('No se pudo comprimir la imagen seleccionada.');
    }

    const baseName = sourceFile.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_') || 'foto';
    const compressedFile = new File([blob], `${baseName}.${extension}`, {
      type: blob.type,
      lastModified: Date.now(),
    });

    const previewUrl = URL.createObjectURL(compressedFile);

    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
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
        reject(new Error(`No se pudo leer la imagen "${file.name}".`));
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
