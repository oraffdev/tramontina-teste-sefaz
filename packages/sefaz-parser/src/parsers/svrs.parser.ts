import * as cheerio from 'cheerio';
import type { ParsedSefazItemDto, ParsedSefazReceiptDto } from '@sefaz/contracts';
import { SefazCaptchaRequiredError, SefazParseError } from '../errors';

export function parseBrazilianNumber(raw: string): number {
  const cleaned = raw
    .replace(/[^\d,.-]/g, '')
    .replace(/\.(?=\d{3}(?:,|$))/g, '')
    .replace(',', '.');
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
}

export function parseCurrencyToCents(raw: string): number {
  return Math.max(0, Math.round(parseBrazilianNumber(raw) * 100));
}

export function parseBrazilianDateTime(text: string): string | null {
  const match = text.match(/(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!match) return null;
  const [, dd, mm, yyyy, hh = '12', min = '00', ss = '00'] = match;
  const iso = `${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}-03:00`;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export function extractIframeUrlIfWrapper(html: string, baseUrl: string): string | null {
  const $ = cheerio.load(html);
  if ($('table#tabResult').length > 0 || $('span.txtTit').length > 0) {
    return null;
  }

  const iframeSrc =
    $('iframe#iframeConteudo').attr('src') ??
    $('iframe[name*="danfe" i]').attr('src') ??
    $('iframe[src*="NFCE" i], iframe[src*="Danfe" i], iframe[src*="NFe" i]').first().attr('src');

  if (!iframeSrc) return null;

  try {
    return new URL(iframeSrc, baseUrl).toString();
  } catch {
    return null;
  }
}

export function parseSvrsAndGenericNfceHtml(
  rawHtml: string,
  fallbackMeta: { accessKey: string | null; uf: string },
): ParsedSefazReceiptDto {
  let workingHtml = rawHtml;

  // Caso a tabela #tabResult venha injetada dentro de uma string JS escapada (comum em rotas SVRS)
  if (!workingHtml.includes('tabResult') && !workingHtml.includes('txtTit')) {
    // Verifica se caiu em desafio CAPTCHA antes de falhar
    if (isCaptchaPage(workingHtml)) {
      throw new SefazCaptchaRequiredError();
    }
  }

  if (
    workingHtml.includes('tabResult') &&
    workingHtml.includes('\\') &&
    !workingHtml.includes('<table id="tabResult"')
  ) {
    const unescaped = workingHtml
      .replace(/\\r\\n|\\n|\\r/g, '\n')
      .replace(/\\"/g, '"')
      .replace(/\\\//g, '/');
    workingHtml += `\n${unescaped}`;
  }

  const $ = cheerio.load(workingHtml);

  const items: ParsedSefazItemDto[] = [];

  // 1. Padrao SVRS (RJ, RS, SC, ES, DF, PE, etc.): table#tabResult tr
  $('table#tabResult tr').each((_, row) => {
    const $row = $(row);
    const title =
      $row.find('span.txtTit').first().text().trim() ||
      $row.find('.txtTit2').first().text().trim();

    if (!title) return;

    const codeRaw = $row.find('span.RCod').text();
    const codeMatch = codeRaw.match(/C[oó]digo:\s*([^\s)]+)/i);
    const code = codeMatch ? codeMatch[1].trim() : null;

    const qtdRaw = $row.find('span.Rqtd').text();
    const qtdMatch = qtdRaw.match(/([\d.,]+)\s*$/);
    const quantity = qtdMatch ? Math.max(0.001, parseBrazilianNumber(qtdMatch[1])) : 1;

    const unitRaw = $row.find('span.RUN').text();
    const unitMatch = unitRaw.match(/UN:\s*([A-Za-z0-9]+)/i);
    const unit = (unitMatch ? unitMatch[1] : unitRaw.replace(/UN:?/i, '')).trim().toUpperCase() || 'UN';

    const unitValRaw = $row.find('span.RvlUnit').text();
    const unitValMatch = unitValRaw.match(/([\d.,]+)\s*$/);
    const totalValRaw = $row.find('span.valor').first().text();

    let totalPriceCents = parseCurrencyToCents(totalValRaw);
    let unitPriceCents = unitValMatch ? parseCurrencyToCents(unitValMatch[1]) : 0;

    if (totalPriceCents === 0 && unitPriceCents > 0) {
      totalPriceCents = Math.round(unitPriceCents * quantity);
    } else if (unitPriceCents === 0 && totalPriceCents > 0) {
      unitPriceCents = Math.round(totalPriceCents / quantity);
    }

    items.push({
      name: normalizeWhitespace(title),
      code,
      quantity,
      unit: unit.slice(0, 10),
      unitPriceCents,
      totalPriceCents,
    });
  });

  // 2. Fallback Generico para tabelas alternativas de NFC-e
  if (items.length === 0) {
    $('table tr').each((_, row) => {
      const cells = $(row)
        .find('td')
        .map((__, td) => normalizeWhitespace($(td).text()))
        .get()
        .filter(Boolean);

      if (cells.length >= 4) {
        const maybePrice = parseCurrencyToCents(cells[cells.length - 1]);
        const maybeQty = parseBrazilianNumber(cells[1]);
        if (
          cells[0].length > 2 &&
          !/total|tributo|desconto|troco|valor a pagar/i.test(cells[0]) &&
          maybePrice > 0 &&
          maybeQty > 0
        ) {
          items.push({
            name: cells[0],
            code: null,
            quantity: maybeQty,
            unit: (cells[2] || 'UN').slice(0, 10).toUpperCase(),
            unitPriceCents: Math.round(maybePrice / maybeQty),
            totalPriceCents: maybePrice,
          });
        }
      }
    });
  }

  if (items.length === 0) {
    if (isCaptchaPage(workingHtml)) {
      throw new SefazCaptchaRequiredError();
    }
    const bodyText = normalizeWhitespace($.root().text());
    if (/conting[eê]ncia|n[aã]o encontrada|indispon[ií]vel|tente novamente/i.test(bodyText)) {
      throw new SefazParseError(
        'Nota ainda em sincronizacao na SEFAZ (contingencia) ou portal temporariamente indisponivel',
        true,
      );
    }
    throw new SefazParseError('Nao foi possivel extrair a lista de itens do HTML retornado pela SEFAZ', true);
  }

  // Extracao do cabecalho (Emitente, CNPJ, Endereco)
  const storeName =
    normalizeWhitespace($('#u20').first().text()) ||
    normalizeWhitespace($('.txtTopo').first().text()) ||
    normalizeWhitespace($('.NFCCabecalho_SubTitulo').first().text()) ||
    'Estabelecimento Comercial NFC-e';

  const fullText = normalizeWhitespace($.root().text());

  const cnpjMatch = fullText.match(/CNPJ:\s*(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})/i);
  const storeCnpj = cnpjMatch ? cnpjMatch[1] : null;

  const addressTexts = $('.text')
    .map((_, el) => normalizeWhitespace($(el).text()))
    .get()
    .filter((t) => t && !/CNPJ:/i.test(t));
  const storeAddress = addressTexts.length > 0 ? addressTexts[0] : null;

  // Chave de acesso de 44 digitos
  const chaveText = $('.chave').text().replace(/\D/g, '');
  const keyInBody = fullText.replace(/\s+/g, '').match(/(\d{44})/);
  const accessKey =
    (chaveText.length === 44 ? chaveText : null) ??
    (keyInBody ? keyInBody[1] : null) ??
    fallbackMeta.accessKey;

  // Totais e Descontos
  let totalAmountCents = 0;
  let discountAmountCents = 0;
  let paymentMethod: string | null = null;

  $('#totalNota #linhaTotal, .linhaTotal').each((_, el) => {
    const label = normalizeWhitespace($(el).find('label').text() || $(el).text());
    const valText = normalizeWhitespace($(el).find('.totalNumb').text());
    if (/valor a pagar/i.test(label) && valText) {
      totalAmountCents = parseCurrencyToCents(valText);
    } else if (/descontos/i.test(label) && valText) {
      discountAmountCents = parseCurrencyToCents(valText);
    } else if (/valor total/i.test(label) && valText && totalAmountCents === 0) {
      totalAmountCents = parseCurrencyToCents(valText);
    } else if (/cart[aã]o|pix|dinheiro|d[eé]bito|cr[eé]dito|vale|alimenta[cç][aã]o/i.test(label)) {
      const pmLabel = normalizeWhitespace($(el).find('label.tx').text());
      if (pmLabel) paymentMethod = pmLabel;
    }
  });

  if (totalAmountCents === 0) {
    const itemsSum = items.reduce((acc, item) => acc + item.totalPriceCents, 0);
    totalAmountCents = Math.max(0, itemsSum - discountAmountCents);
  }

  if (!paymentMethod) {
    const pmMatch = fullText.match(
      /(Cart[aã]o de Cr[eé]dito|Cart[aã]o de D[eé]bito|Pagamento Instant[aâ]neo \(PIX\)|PIX|Vale Alimenta[cç][aã]o|Dinheiro)/i,
    );
    paymentMethod = pmMatch ? pmMatch[1] : null;
  }

  const emissionMatch = fullText.match(/Emiss[aã]o:\s*(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}(?::\d{2})?)/i);
  const issuedAt = parseBrazilianDateTime(emissionMatch ? emissionMatch[1] : fullText);

  return {
    accessKey,
    uf: fallbackMeta.uf,
    storeName,
    storeCnpj,
    storeAddress,
    issuedAt,
    totalAmountCents,
    discountAmountCents,
    paymentMethod,
    items,
  };
}

function isCaptchaPage(html: string): boolean {
  const lower = html.toLowerCase();
  return (
    (lower.includes('g-recaptcha') ||
      lower.includes('h-captcha') ||
      lower.includes('cf-turnstile') ||
      lower.includes('digite os caracteres da imagem')) &&
    !lower.includes('tabresult')
  );
}

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}
