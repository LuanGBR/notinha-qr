/** @OnlyCurrentDoc */
// Recebe as leituras do app QR em lote e grava na aba "Links" desta planilha.
// Passo a passo: https://github.com/LuanGBR/qr-lote#enviar-para-a-sua-planilha
// A senha fica nas propriedades do script, nunca neste código.

function instalar() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SENHA')) props.setProperty('SENHA', Utilities.getUuid().replace(/-/g, '').slice(0, 20));
  abaLinks_();
  console.log('Senha para o app: ' + props.getProperty('SENHA'));
}

function doPost(e) {
  return receber_((e && e.postData && e.postData.contents) || '');
}

// Caixa de entrada: uma linha por leitura. Outro programa processa as "pendente" e muda o Status.
const LINKS = {
  nome: 'Links',
  colunas: ['ID', 'Link', 'Lido em', 'Gravado em', 'Status'],
  formatos: ['@', '@', 'dd/mm/yyyy hh:mm:ss', 'dd/mm/yyyy hh:mm:ss', '@'],
};

// Recebe {senha, leituras: [{id, link, lido_em}]} e devolve {ok, ids, gravados}.
// O app só dá uma leitura por entregue quando o id dela volta aqui.
function receber_(corpo) {
  let d;
  try { d = JSON.parse(corpo); } catch (e) { return json_({ ok: false, erro: 'FORMATO' }); }
  const senha = PropertiesService.getScriptProperties().getProperty('SENHA');
  if (!senha || !d || d.senha !== senha) return json_({ ok: false, erro: 'SENHA' });
  if (!Array.isArray(d.leituras) || d.leituras.length > 100) return json_({ ok: false, erro: 'FORMATO' });
  const trava = LockService.getScriptLock();
  try {
    trava.waitLock(20000);
    const aba = abaLinks_(), agora = new Date(), novas = [], gravados = {};
    const total = Math.max(aba.getLastRow() - 1, 0);
    const linhas = total ? aba.getRange(2, 1, total, 4).getValues() : [];
    const onde = new Map(linhas.map((l, i) => [semAspa_(l[0]), i]));
    d.leituras.forEach(x => {
      const id = String(x.id || '').slice(0, 5000), link = String(x.link || '').slice(0, 5000);
      if (!id || !link || id in gravados) return;
      const i = onde.get(id);
      if (i === undefined) {
        const lido = new Date(x.lido_em);
        novas.push([texto_(id), texto_(link), isNaN(lido) ? '' : lido, agora, 'pendente']);
        gravados[id] = agora.toISOString();
        return;
      }
      // Já estava gravada: confirma de novo. Só troca o link se o anterior tinha vindo cortado.
      if (link.length > String(linhas[i][1]).length) {
        aba.getRange(i + 2, 2).setValue(texto_(link));
        aba.getRange(i + 2, 5).setValue('pendente');
      }
      gravados[id] = linhas[i][3] instanceof Date ? linhas[i][3].toISOString() : '';
    });
    if (novas.length) {
      const inicio = aba.getLastRow() + 1, faltam = inicio + novas.length - 1 - aba.getMaxRows();
      if (faltam > 0) aba.insertRowsAfter(aba.getMaxRows(), faltam);
      const alvo = aba.getRange(inicio, 1, novas.length, LINKS.colunas.length);
      alvo.setNumberFormats(novas.map(() => LINKS.formatos));
      alvo.setValues(novas);
    }
    SpreadsheetApp.flush(); // só confirma depois de gravar de verdade
    return json_({ ok: true, ids: Object.keys(gravados), gravados });
  } catch (erro) {
    console.error(erro);
    return json_({ ok: false, erro: 'GRAVACAO' });
  } finally {
    trava.releaseLock();
  }
}

// Um QR qualquer não pode virar fórmula na planilha.
function texto_(v) { return /^[=+\-@]/.test(v) ? "'" + v : v; }
function semAspa_(v) { return String(v).replace(/^'(?=[=+\-@])/, ''); }

function abaLinks_() {
  const planilha = SpreadsheetApp.getActiveSpreadsheet();
  let aba = planilha.getSheetByName(LINKS.nome);
  if (!aba) {
    aba = planilha.insertSheet(LINKS.nome);
    aba.getRange(1, 1, 1, LINKS.colunas.length).setValues([LINKS.colunas]).setFontWeight('bold');
    aba.setFrozenRows(1);
  }
  return aba;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
