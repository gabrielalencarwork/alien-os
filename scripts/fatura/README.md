# Fatura Alien (A4, PDF com Pix)

Gera a "Fatura Inteligente" da Alien no mesmo modelo enviado aos clientes: dados da fatura, emissor, cliente,
serviço, total e um bloco de pagamento por Pix com QR Code e código copia e cola (BR Code com CRC conferido).

```bash
pip install --break-system-packages segno playwright && python3 -m playwright install chromium
python3 scripts/fatura/gerar_fatura.py scripts/fatura/clientes/meneghin-2026-12.json "Fatura_Alien_Antonio_Meneghin_Dezembro_2026.pdf"
```

Saídas: o PDF, um .png para conferência, o .html e o .pix.txt (código copia e cola, para colar também no texto do e-mail).

Regras do JSON (ver `clientes/`):
- `numero`: sequência NNNN/AAAA (Meneghin: 0001/2026 = novembro, 0002/2026 = dezembro).
- `txid`: só letras e números, até 25 caracteres, único por fatura (ex.: FAT00022026MENEGHIN).
- `pix_nome` e `pix_cidade` são os dados da conta Pix (48265092 GABRIEL ALENCAR / MONTES CLAROS); não mudar.
- Valores em reais com ponto decimal (300.00).

O envio ao cliente é feito por Alien OS → Relatórios → "Relatório do site / fatura" → Tipo "Fatura".
