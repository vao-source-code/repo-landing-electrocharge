export const CHATBOT_CONFIG = {
  /**
   * Número de destino en formato internacional para wa.me (sin +, espacios ni guiones).
   * Nota AR: código país 54 + 9 (móvil) + código área 11 + número.
   * Si falta un dígito en tu celular (en AMBA son 8 dígitos después del 11), actualizalo acá.
   */
  WHATSAPP_PHONE: '549117324342',

  /** Límites de compresión de fotos en el navegador */
  MAX_PHOTOS: 5,
  MAX_IMAGE_DIMENSION: 1600,
  WEBP_QUALITY: 0.78,
} as const;
