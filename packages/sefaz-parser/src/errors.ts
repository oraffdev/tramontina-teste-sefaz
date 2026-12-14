export class SefazTimeoutError extends Error {
  public readonly timeoutMs: number;

  constructor(timeoutMs: number, message?: string) {
    super(message ?? `Consulta a SEFAZ excedeu o limite de ${timeoutMs}ms`);
    this.name = 'SefazTimeoutError';
    this.timeoutMs = timeoutMs;
  }
}

export class SefazCaptchaRequiredError extends Error {
  constructor(message = 'O portal da SEFAZ solicitou verificacao CAPTCHA/anti-bot') {
    super(message);
    this.name = 'SefazCaptchaRequiredError';
  }
}

export class SefazInvalidUrlError extends Error {
  constructor(message = 'URL ou dado do QR Code da NFC-e invalido') {
    super(message);
    this.name = 'SefazInvalidUrlError';
  }
}

export class SefazParseError extends Error {
  public readonly retryable: boolean;

  constructor(message: string, retryable = true) {
    super(message);
    this.name = 'SefazParseError';
    this.retryable = retryable;
  }
}
