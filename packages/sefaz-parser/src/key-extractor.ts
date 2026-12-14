const IBGE_UF_MAP: Record<string, string> = {
  '11': 'RO',
  '12': 'AC',
  '13': 'AM',
  '14': 'RR',
  '15': 'PA',
  '16': 'AP',
  '17': 'TO',
  '21': 'MA',
  '22': 'PI',
  '23': 'CE',
  '24': 'RN',
  '25': 'PB',
  '26': 'PE',
  '27': 'AL',
  '28': 'SE',
  '29': 'BA',
  '31': 'MG',
  '32': 'ES',
  '33': 'RJ',
  '35': 'SP',
  '41': 'PR',
  '42': 'SC',
  '43': 'RS',
  '50': 'MS',
  '51': 'MT',
  '52': 'GO',
  '53': 'DF',
};

export interface ExtractedQrMetadata {
  normalizedUrl: string;
  accessKey: string | null;
  uf: string;
  isMock: boolean;
}

export function extractQrMetadata(rawInput: string): ExtractedQrMetadata {
  const trimmed = rawInput.trim();

  if (trimmed.startsWith('sefaz-mock://')) {
    const mockKeySeed = hashToDigits(trimmed, 42);
    return {
      normalizedUrl: trimmed,
      accessKey: `33${mockKeySeed}`,
      uf: 'RJ',
      isMock: true,
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    // Caso o leitor tenha capturado apenas os 44 digitos da chave com parametro
    const digitsOnly = trimmed.replace(/\D/g, '');
    if (digitsOnly.length === 44) {
      const uf = IBGE_UF_MAP[digitsOnly.slice(0, 2)] ?? 'RJ';
      return {
        normalizedUrl: buildDefaultSvrsUrl(digitsOnly, uf),
        accessKey: digitsOnly,
        uf,
        isMock: false,
      };
    }
    throw new Error('Formato de URL do QR Code NFC-e nao reconhecido');
  }

  const pParam =
    parsedUrl.searchParams.get('p') ??
    parsedUrl.searchParams.get('chNFe') ??
    parsedUrl.searchParams.get('chave') ??
    '';

  const keyMatch = (pParam || parsedUrl.href).match(/(\d{44})/);
  const accessKey = keyMatch ? keyMatch[1] : null;

  let uf = accessKey ? IBGE_UF_MAP[accessKey.slice(0, 2)] : undefined;
  if (!uf) {
    const hostMatch = parsedUrl.hostname.toLowerCase().match(/\.([a-z]{2})\.gov\.br$/);
    uf = hostMatch ? hostMatch[1].toUpperCase() : 'RJ';
  }

  return {
    normalizedUrl: parsedUrl.toString(),
    accessKey,
    uf,
    isMock: false,
  };
}

function buildDefaultSvrsUrl(accessKey: string, uf: string): string {
  if (uf === 'RS') {
    return `https://www.sefaz.rs.gov.br/NFCE/NFCE-COM.aspx?p=${accessKey}`;
  }
  return `https://www4.fazenda.rj.gov.br/consultaNFCe/QRCode?p=${accessKey}`;
}

function hashToDigits(input: string, length: number): string {
  let acc = '';
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let seed = Math.abs(h) || 123456789;
  while (acc.length < length) {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    acc += String(Math.abs(seed));
  }
  return acc.slice(0, length);
}
