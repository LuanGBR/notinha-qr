# QR em lote

App web que lê QR codes de cupons fiscais (ou qualquer QR) e guarda tudo no aparelho.

**Abrir:** https://luangbr.github.io/qr-lote/ (no Android, use "Adicionar à tela inicial")

## Sem configurar nada

Leia os cupons e toque em **Histórico > Exportar**. Sai um arquivo CSV com o horário da leitura e o link, que abre no Excel e no Google Planilhas.

O histórico fica só no aparelho. Limpar os dados do navegador ou desinstalar o app apaga tudo, então exporte de vez em quando.

## Enviar para a sua planilha

Cada pessoa usa a própria planilha. Faça uma vez, de preferência no computador:

1. Crie uma planilha no Google e abra **Extensões > Apps Script**.
2. Apague o que estiver lá, cole o conteúdo de [`coletor.gs`](coletor.gs) e salve.
3. Escolha a função **instalar**, clique em **Executar** e autorize. O Google avisa que o app não foi verificado, porque o script é seu. A senha aparece no registro de execução.
4. Em **Implantar > Nova implantação > App da Web**, use "Executar como: **Eu**" e "Quem pode acessar: **Qualquer pessoa**".
5. No QR em lote, toque no botão de configurar, no alto à direita, cole o endereço que termina em `/exec` e a senha, e toque em **Salvar e testar**.

As leituras aparecem na aba **Links**, com o horário da leitura e o da gravação.

"Qualquer pessoa" é necessário porque o app não faz login no Google. Quem protege é a senha: sem ela, o script não grava nada, e ele nunca devolve o conteúdo da planilha. Não publique o endereço, a senha nem o link de configuração.

## Garantia de entrega

- Uma leitura só conta como entregue quando a planilha confirma que gravou.
- Até lá, ela fica no aparelho, e o app tenta de novo sozinho. Repetições não duplicam linhas.
- Com o app fechado, o Android pode terminar o envio quando a internet volta, mas isso não é garantido. No iPhone, é preciso abrir o app.

## Outro destino

Qualquer endereço HTTPS serve. O app faz um POST `text/plain` com:

```json
{"senha": "...", "leituras": [{"id": "...", "link": "...", "lido_em": "2026-01-31T12:00:00.000Z"}]}
```

A resposta precisa permitir CORS e confirmar o que foi gravado:

```json
{"ok": true, "ids": ["..."], "gravados": {"...": "2026-01-31T12:00:02.000Z"}}
```

Com senha errada, responda `{"ok": false, "erro": "SENHA"}`. O mesmo `id` pode chegar mais de uma vez.
