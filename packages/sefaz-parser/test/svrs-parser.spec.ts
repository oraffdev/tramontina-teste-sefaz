import { describe, expect, it } from 'vitest';
import {
  SefazCaptchaRequiredError,
  SefazTimeoutError,
  extractQrMetadata,
  fetchAndParseSefazQrCode,
  parseSvrsAndGenericNfceHtml,
} from '../src/index';

const SAMPLE_SVRS_RJ_HTML = `
<!DOCTYPE html>
<html>
<body>
  <div class="txtCenter">
    <div id="u20" class="txtTopo">SUPERMERCADO MUNDIAL LTDA</div>
    <div class="text">CNPJ: 33.444.555/0001-66</div>
    <div class="text">Rua das Laranjeiras, 410 - Rio de Janeiro - RJ</div>
  </div>
  <table id="tabResult">
    <tr id="Item + 1">
      <td valign="top">
        <span class="txtTit">FILE DE PEITO DE FRANGO KG</span>
        <span class="RCod">(Código: 10992 )</span><br>
        <span class="Rqtd"><strong>Qtde.:</strong>1,250</span>
        <span class="RUN"><strong>UN: </strong>KG</span>
        <span class="RvlUnit"><strong>Vl. Unit.:</strong>   21,90</span>
      </td>
      <td align="right" valign="top" class="txtTit noWrap">
        Vl. Total<br><span class="valor">27,38</span>
      </td>
    </tr>
    <tr id="Item + 2">
      <td valign="top">
        <span class="txtTit">MAMAO PAPAIA UN</span>
        <span class="RCod">(Código: 20441 )</span><br>
        <span class="Rqtd"><strong>Qtde.:</strong>2</span>
        <span class="RUN"><strong>UN: </strong>UN</span>
        <span class="RvlUnit"><strong>Vl. Unit.:</strong>   6,50</span>
      </td>
      <td align="right" valign="top" class="txtTit noWrap">
        Vl. Total<br><span class="valor">13,00</span>
      </td>
    </tr>
  </table>
  <div id="totalNota">
    <div id="linhaTotal">
      <label>Valor total R$:</label>
      <span class="totalNumb">42,38</span>
    </div>
    <div id="linhaTotal">
      <label>Descontos R$:</label>
      <span class="totalNumb">2,00</span>
    </div>
    <div id="linhaTotal">
      <label>Valor a pagar R$:</label>
      <span class="totalNumb txtMax">40,38</span>
    </div>
    <div id="linhaTotal">
      <label class="tx">Pagamento Instantâneo (PIX)</label>
      <span class="totalNumb">40,38</span>
    </div>
  </div>
  <div id="infos">
    <ul>
      <li>Emissão: 14/12/2026 14:22:10 - Via Consumidor</li>
    </ul>
    <span class="chave">3326 1233 4445 5500 0166 6500 1000 0987 6511 2345 6789</span>
  </div>
</body>
</html>
`;

describe('@sefaz/sefaz-parser', () => {
  it('extrai chave de 44 digitos e UF corretamente de URL SVRS RJ e RS', () => {
    const rjMeta = extractQrMetadata(
      'https://www4.fazenda.rj.gov.br/consultaNFCe/QRCode?p=33261233444555000166650010000987651123456789|2|1|1|ABCD1234',
    );
    expect(rjMeta.accessKey).toBe('33261233444555000166650010000987651123456789');
    expect(rjMeta.uf).toBe('RJ');

    const rsMeta = extractQrMetadata(
      'https://www.sefaz.rs.gov.br/NFCE/NFCE-COM.aspx?p=43261233444555000166650010000987651123456789|2|1|1|EF5678',
    );
    expect(rsMeta.accessKey).toBe('43261233444555000166650010000987651123456789');
    expect(rsMeta.uf).toBe('RS');
  });

  it('parseia HTML padrao SVRS (RJ/RS) extraindo itens, quantidades decimais, descontos e PIX', () => {
    const parsed = parseSvrsAndGenericNfceHtml(SAMPLE_SVRS_RJ_HTML, {
      accessKey: null,
      uf: 'RJ',
    });

    expect(parsed.storeName).toBe('SUPERMERCADO MUNDIAL LTDA');
    expect(parsed.storeCnpj).toBe('33.444.555/0001-66');
    expect(parsed.accessKey).toBe('33261233444555000166650010000987651123456789');
    expect(parsed.totalAmountCents).toBe(4038);
    expect(parsed.discountAmountCents).toBe(200);
    expect(parsed.paymentMethod).toContain('PIX');
    expect(parsed.items).toHaveLength(2);
    expect(parsed.items[0]).toEqual({
      name: 'FILE DE PEITO DE FRANGO KG',
      code: '10992',
      quantity: 1.25,
      unit: 'KG',
      unitPriceCents: 2190,
      totalPriceCents: 2738,
    });
  });

  it('detecta bloqueio por CAPTCHA sem tentar contorna-lo', () => {
    const captchaHtml = `<html><body><div class="g-recaptcha" data-sitekey="123"></div></body></html>`;
    expect(() =>
      parseSvrsAndGenericNfceHtml(captchaHtml, { accessKey: null, uf: 'RJ' }),
    ).toThrow(SefazCaptchaRequiredError);
  });

  it('aborta com SefazTimeoutError quando a SEFAZ ultrapassa o timeout de 3s ou 10s', async () => {
    await expect(
      fetchAndParseSefazQrCode('sefaz-mock://slow-6s', {
        timeoutMs: 120,
        allowMock: true,
      }),
    ).rejects.toThrow(SefazTimeoutError);
  });

  it('retorna dados completos quando a SEFAZ responde dentro do timeout', async () => {
    const result = await fetchAndParseSefazQrCode('sefaz-mock://fast-healthy', {
      timeoutMs: 3000,
      allowMock: true,
    });
    expect(result.items.length).toBeGreaterThan(3);
    expect(result.totalAmountCents).toBe(9840);
  });
});
