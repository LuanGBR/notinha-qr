// Histórico e entrega. Usado pelo app e pelo sw.js (que termina o envio com o app fechado).
// Regra: uma leitura só vira "ok" quando o destino devolve o id dela.
const Envio = (() => {
  let conexao;
  const pedido = r => new Promise((ok, falha) => { r.onsuccess = () => ok(r.result); r.onerror = () => falha(r.error); });
  function banco() {
    conexao = conexao || new Promise((ok, falha) => {
      const r = indexedDB.open('qr-lote', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('leituras', { keyPath: 'id' }); r.result.createObjectStore('cfg'); };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => { conexao = null; falha(r.error); };
    });
    return conexao;
  }
  // Só resolve depois que a transação foi gravada de verdade.
  async function gravar(loja, fazer) {
    const tx = (await banco()).transaction(loja, 'readwrite');
    const fim = new Promise((ok, falha) => { tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => falha(tx.error); });
    fim.catch(() => {});
    const valor = await fazer(tx.objectStore(loja));
    await fim;
    return valor;
  }
  const ler = async (loja, fazer) => pedido(fazer((await banco()).transaction(loja).objectStore(loja)));

  const lista = async () => (await ler('leituras', s => s.getAll())).sort((a, b) => a.t - b.t);
  const cfg = async () => (await ler('cfg', s => s.get('destino'))) || {};
  const salvarCfg = c => gravar('cfg', s => pedido(s.put(c, 'destino')));
  const remover = id => gravar('leituras', s => pedido(s.delete(id)));
  const idDe = v => (/(?:^|\D)(\d{44})(?!\d)/.exec(v) || [, v])[1];

  // 'nova', 'completada' (o link anterior estava cortado) ou 'repetida'
  const guardar = (v, t) => gravar('leituras', async s => {
    const id = idDe(v), ja = await pedido(s.get(id));
    if (ja && ja.v.length >= v.length) return 'repetida';
    await pedido(s.put({ id, v, t: ja ? ja.t : t, s: 'fila' }));
    return ja ? 'completada' : 'nova';
  });
  const reenviarTudo = () => gravar('leituras', async s => {
    for (const i of await pedido(s.getAll())) { i.s = 'fila'; delete i.e; s.put(i); }
  });
  // Relê antes de marcar: o item pode ter sido apagado ou completado durante o envio.
  // e = hora em que o destino gravou, segundo o próprio destino.
  const confirmar = (lote, ids, gravados) => gravar('leituras', async s => {
    for (const env of lote) {
      if (!ids.has(env.id)) continue;
      const i = await pedido(s.get(env.id));
      if (i && i.v === env.v) { i.s = 'ok'; i.e = Date.parse(gravados[env.id]) || Date.now(); s.put(i); }
    }
  });

  async function postar(c, leituras) {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 45000);
    let texto;
    try {
      // text/plain evita a pré-consulta do navegador, que o Apps Script não responde.
      const r = await fetch(c.url, {
        method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: ctl.signal,
        body: JSON.stringify({ senha: c.senha || '', leituras: leituras.map(i => ({ id: i.id, link: i.v, lido_em: new Date(i.t).toISOString() })) }),
      });
      texto = await r.text();
    } catch (e) { return { r: 'rede' }; }
    finally { clearTimeout(tm); }
    let j;
    try { j = JSON.parse(texto); } catch (e) { return { r: 'endereco' }; }
    if (!j || typeof j !== 'object') return { r: 'endereco' };
    if (j.erro === 'SENHA') return { r: 'senha' };
    if (!j.ok || !Array.isArray(j.ids)) return { r: 'servidor' };
    return { r: 'ok', ids: new Set(j.ids.map(String)), gravados: j.gravados || {} };
  }
  const testar = c => postar(c, []);

  async function esvaziar(aviso) {
    for (;;) {
      const c = await cfg();
      if (!c.url) return 'sem-config';
      const lote = (await lista()).filter(i => i.s !== 'ok').slice(0, 40);
      if (!lote.length) return 'ok';
      const x = await postar(c, lote);
      if (x.r !== 'ok') return x.r;
      if (!lote.some(i => x.ids.has(i.id))) return 'servidor';
      await confirmar(lote, x.ids, x.gravados);
      if (aviso) aviso();
    }
  }
  // Uma aba ou o sw.js por vez.
  const enviar = aviso => self.navigator.locks
    ? navigator.locks.request('qr-lote-envio', { ifAvailable: true }, l => l ? esvaziar(aviso) : 'ocupado')
    : esvaziar(aviso);

  return { lista, cfg, salvarCfg, remover, guardar, reenviarTudo, testar, enviar, idDe };
})();
