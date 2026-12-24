# ShiftLog Web

App pessoal para controlar turnos de trabalho, horas pagas e ganhos esperados —
feito para quem trabalha por hora e recebe a escala em papel/foto.

## O que faz

- **Início** — próximo turno (ou timer ao vivo), medidor de horas da semana
  (limite configurável, padrão 20h), período de pagamento atual com previsão
  de ganhos brutos, descontos estimados e líquido, contagem até o payday,
  resumo do mês.
- **Calendário** — grade mensal seg–dom (lista/tabela opcionais), adicionar e
  editar turnos, importar escala por foto (OCR) filtrando só a sua linha, e
  **exportar para a agenda (.ics)** — só turnos futuros ou todos, com fuso
  Europe/Dublin e UID estável por turno.
- **Ponto** — clock-in/out com pausas, gorjetas e notas; estado salvo no
  servidor, sobrevive a fechar o app.
- **Relatórios** — KPIs, gráfico de ganhos por dia, agrupamento por semana
  real (seg–dom), trabalho ou dia; exportação PDF/CSV; **conferência de
  payslip por semana (seg–dom)** com seletor de semana: bruto, PAYE
  (inclusive negativo, reembolso de tax credits), USC, PRSI e líquido do
  payslip real vs. estimado daquela semana, linha a linha, salvo por
  semana. **Importação do payslip em PDF** (formato Laser/Thesaurus,
  inclusive protegido por senha — a senha é usada só no aparelho e nunca
  é salva) ou por **foto** (OCR Gemini), com conferência dos valores
  antes de salvar e detecção automática da semana pelo Period/data.
- **Trabalhos** — múltiplos empregos com valor/hora, taxa de domingo, pausa
  padrão (descontada ou não) e cor.
- **Definições** — perfil, tema claro/escuro, idioma (pt/en/es), moeda,
  limite semanal de horas e configuração do período de pagamento
  (semanal/quinzenal/mensal, dia de fechamento e dia do pagamento;
  padrão Irlanda: semanal segunda a domingo, pago na segunda-feira) e
  **estimativa de descontos irlandeses** (PAYE, USC, PRSI Class A, emergency
  tax e outros descontos configuráveis — estimativa, não aconselhamento
  fiscal; confira seu payslip/Revenue).

Cada turno também pode ser adicionado ao Google Agenda pelo modal de edição.

## Stack

React 19 + TypeScript + Vite + Tailwind CSS 4, ícones Lucide.
Firebase Auth (Google) + Firestore. OCR de escala com Gemini em função
serverless (`api/`). PWA instalável.

## Rodando localmente

```bash
bun install        # ou npm install --legacy-peer-deps
bun run dev        # servidor de desenvolvimento
bun run lint       # tsc --noEmit
bun run build      # build de produção
```

A configuração do Firebase fica em `firebase-applet-config.json` e as regras
do Firestore em `firestore.rules` (publique as regras ao alterar campos do
perfil — campos novos são opcionais e têm defaults seguros no cliente).

## Dados

Três coleções no Firestore, sempre por `ownerId`: `users` (perfil e
preferências), `jobs` e `shifts` (com valores pré-calculados, para o histórico
não mudar quando um trabalho é editado).
