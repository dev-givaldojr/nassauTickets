# nassauTickets

Sistema de Controle de Atendimento para um Laboratório de Análises Clínicas: emissão de senhas no tótem, fila com prioridades, painel de chamadas com áudio, atendimento nos guichês e relatórios de gestão.

Projeto das disciplinas **Front End** (Prof. João Ferreira) e **Back End Frameworks** (Prof. Eduardo Hernandes) — UNINASSAU, 2026.2.

## Membros

| Nome | Matrícula | Papel |
|---|---|---|
| _preencher_ | _000000_ | Scrum Master |
| _preencher_ | _000000_ | Documentador |
| _preencher_ | _000000_ | Desenvolvedor |
| _preencher_ | _000000_ | Desenvolvedor |
| _preencher_ | _000000_ | Testador |

> Substitua as linhas acima pelos dados reais da equipe antes de entregar. Deve haver apenas um Scrum Master.

## Objetivo

Controlar o atendimento do laboratório por senhas, aplicando as regras de priorização do documento de requisitos: emissão anônima no tótem, alternância entre senhas prioritárias e demais, chamada por qualquer guichê, controle de estados da senha, expediente das 07h às 17h, relatórios diários e mensais e auditoria de todas as chamadas.

## Descrição

- O **cliente (AC)** retira a senha no tótem, sem se identificar: **SP** (prioritária), **SG** (geral) ou **SE** (retirada de exames).
- O **atendente (AA)** faz login, informa o guichê e chama a próxima senha. O sistema escolhe qual senha é a próxima — o guichê não escolhe o tipo.
- O **painel** mostra as cinco últimas senhas chamadas e anuncia em voz alta a mais recente, informando prioridade, número e guichê. Na segunda chamada o anúncio começa com "Última chamada".
- O **gestor** é um atendente com perfil adicional: além de atender, cadastra atendentes e consulta os relatórios.

## Tecnologias

| Camada | Tecnologia |
|---|---|
| Frontend | React 19, React Router 7, Vite 6 |
| Backend | Node.js 22 LTS, Express 4 |
| Banco de dados | SQLite (módulo `node:sqlite`, embutido no Node 22) |
| Testes | `node:test` (runner nativo do Node) |
| Áudio | Web Speech API (voz do próprio navegador) |

**Por que SQLite e não MySQL:** o documento de infraestrutura aceita MySQL 8.0 ou SQLite. O SQLite já vem dentro do Node 22, então o projeto roda com `npm install && npm start`, sem instalar nem configurar servidor de banco — o que importa para avaliação em sala. O modelo usa chaves, `UNIQUE`, `CHECK`, índice e integridade referencial, então migrar para MySQL exige apenas trocar os tipos das colunas e o driver. A justificativa completa está em [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md) (ADR-003).

## Arquitetura

```
frontend/ (React + Vite)  ──HTTP/JSON──>  backend/ (Express)  ──>  SQLite
  pages/       telas: Totem, Painel, Login, Atendente, Gestor
  components/  Aviso, EtiquetaTipo, Protegida, usePolling
  services/    api.js (todas as chamadas REST), audio.js

  backend/server.js      rotas, regras da fila, máquina de estados, expediente
  backend/relatorios.js  consultas dos relatórios
  backend/banco.js       criação das tabelas e hash de senha
```

Diagramas (casos de uso, máquina de estados, sequência e componentes) em [`docs/models/uml/diagramas.md`](docs/models/uml/diagramas.md) e modelo de dados em [`docs/mer/modelo.md`](docs/mer/modelo.md). Eles renderizam direto no GitHub.

## Pré-requisitos

- **Node.js 22.13 ou superior** (`node -v` para conferir). O banco vem embutido; nada mais a instalar.

## Instalação e execução

Duas maneiras. A primeira é a mais simples para demonstrar.

### 1. Aplicação completa em um endereço só

```bash
# 1) Frontend: instalar e gerar os arquivos finais
cd frontend
npm install
npm run build

# 2) Backend: instalar e subir (serve a API e as telas)
cd ../backend
npm install
npm start
```

Abra **http://localhost:3000**. Na primeira execução o banco e os usuários de teste são criados automaticamente.

> Ao subir, o Node exibe `ExperimentalWarning: SQLite is an experimental feature`. É apenas um aviso do módulo `node:sqlite`, não um erro: a aplicação funciona normalmente.

### 2. Desenvolvimento (dois terminais, com recarregamento automático)

```bash
# terminal 1
cd backend && npm install && npm run dev      # API em http://localhost:3000

# terminal 2
cd frontend && npm install && npm run dev     # telas em http://localhost:5173
```

O Vite encaminha `/api` para a porta 3000, então não é preciso configurar CORS.

### Configuração

Tudo tem valor padrão; veja [`.env.example`](.env.example). As duas variáveis que importam:

| Variável | Padrão | Para que serve |
|---|---|---|
| `PORT` | `3000` | Porta da API |
| `HORARIO_LIVRE` | `false` | `true` libera emissão e chamada fora das 07h-17h |

**Para demonstrar fora do expediente** (à noite, por exemplo), suba assim:

```bash
HORARIO_LIVRE=true npm start                      # Linux e macOS
$env:HORARIO_LIVRE="true"; npm start              # Windows PowerShell
```

## Usuários de teste

Criados na primeira execução. Senha de todos: `senha123`.

| Perfil | E-mail | O que pode fazer |
|---|---|---|
| Gestor | `gestor@lab.local` | Atender, cadastrar atendentes e ver relatórios |
| Atendente | `atendente1@lab.local` | Atender |
| Atendente | `atendente2@lab.local` | Atender |

## Testes

```bash
cd backend
npm test
```

São 14 testes de integração sobre a API: numeração, fluxo completo, recusa de transições inválidas, alternância com prioridade, não comparecimento após duas chamadas, **concorrência** (vários guichês chamando ao mesmo tempo), emissões simultâneas, painel, permissões por perfil, entradas inválidas, relatórios e descarte no fim do expediente.

## Roteiro de demonstração

1. **Tótem:** emita algumas senhas — duas SG, duas SP e uma SE.
2. **Atendente:** entre com `atendente1@lab.local`, informe o guichê 1 e clique em **Chamar próximo**. Repita e observe a ordem: SP, SE, SP, SG, SG.
3. **Painel:** abra em outra aba, clique em **Ligar áudio** (o navegador só fala depois de um clique) e chame outra senha para ouvir o anúncio.
4. **Chamar novamente:** o anúncio recomeça com "Última chamada"; depois disso o botão **Não compareceu** fica disponível.
5. **Transição inválida:** chame uma senha e tente **Encerrar** sem iniciar — a API recusa com 409.
6. **Concorrência:** abra duas janelas, entre com `atendente1` (guichê 1) e `atendente2` (guichê 2) e clique em **Chamar próximo** quase junto: cada guichê recebe uma senha diferente. O teste automático prova o mesmo.
7. **Gestor:** entre com `gestor@lab.local` e percorra as abas Resumo, Detalhado, Auditoria e Atendentes.
8. **Falha:** pare o backend (Ctrl+C) com o painel aberto: aparece o aviso de indisponibilidade e as senhas continuam na tela. Suba de novo e o painel se recupera sozinho.

## API REST

Base: `/api`. Autenticação: `Authorization: Bearer <token>`, obtido em `POST /api/login`.

| Método e rota | Acesso | O que faz |
|---|---|---|
| `POST /api/login` | público | Autentica e devolve o token |
| `POST /api/logout` | autenticado | Encerra a sessão |
| `POST /api/senhas` | público | Emite senha (`{"tipo":"SP"\|"SG"\|"SE"}`) |
| `GET /api/painel` | público | Cinco últimas chamadas, com `ultima` e `chamadas` |
| `GET /api/fila` | atendente | Quantidade aguardando por tipo |
| `GET /api/atendimento/atual` | atendente | Senha em andamento do atendente |
| `POST /api/chamar` | atendente | Chama a próxima (`{"guiche":1}`) |
| `POST /api/senhas/:id/chamar-novamente` | atendente | Segunda chamada |
| `POST /api/senhas/:id/iniciar` | atendente | Inicia o atendimento |
| `POST /api/senhas/:id/encerrar` | atendente | Encerra o atendimento |
| `POST /api/senhas/:id/nao-compareceu` | atendente | Registra o abandono |
| `GET /api/relatorio` | gestor | Quantitativos, TM e indicadores |
| `GET /api/relatorio/detalhado` | gestor | Uma linha por senha |
| `GET /api/relatorio/auditoria` | gestor | Atendente, guichê, horários das chamadas |
| `GET /api/usuarios` · `POST /api/usuarios` · `PATCH /api/usuarios/:id` | gestor | Cadastro de atendentes |

Os relatórios aceitam `?periodo=diario&data=AAAA-MM-DD` ou `?periodo=mensal&data=AAAA-MM`. Sem parâmetros, trazem o dia de hoje.

Erros seguem sempre o formato `{ "erro": "mensagem" }`, com os códigos 400 (entrada inválida), 401 (sem login), 403 (sem permissão ou fora do expediente), 404 (não encontrado ou fila vazia), 409 (transição inválida ou guichê ocupado) e 429 (excesso de tentativas de login).

## Concorrência (resumo)

Quando dois atendentes chamam ao mesmo tempo, cada chamada roda dentro de uma transação aberta com `BEGIN IMMEDIATE`. O banco concede a trava de escrita a uma transação por vez, então ler de quem é a vez, escolher a senha, mudar o estado e inverter a vez acontece sem interferência. O segundo atendente espera alguns milissegundos e recebe a senha seguinte, nunca a mesma. O raciocínio completo, as alternativas descartadas e o equivalente em MySQL (`SELECT ... FOR UPDATE SKIP LOCKED`) estão em [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md) (ADR-001).

## Branches

| Branch | Uso |
|---|---|
| `main` | Versão integrada, resultado do merge da `dev` |
| `dev` | Desenvolvimento diário |

O trabalho é feito na `dev` e depois integrado à `main` por merge:

```bash
git checkout dev
# ... commits ...
git push origin dev
git checkout main
git merge --no-ff dev
git push origin main
```

## Estrutura do repositório

```
nassauTickets/
├── backend/            API: server.js, relatorios.js, banco.js, teste.js
├── docs/
│   ├── ARQUITETURA.md  decisões (ADRs), disponibilidade, segurança, LGPD, acessibilidade
│   ├── branding/       cores e tipografia
│   ├── mer/            modelo entidade-relacionamento
│   ├── mockups/        capturas das telas
│   ├── models/uml/     casos de uso, estados, sequência, componentes
│   └── requirements/   requisitos funcionais, não funcionais e regras de negócio
├── frontend/           React: pages/, components/, services/, styles/
├── .env.example
├── .gitignore
├── LICENSE
└── README.md
```

## Funcionalidades

**Implementadas:** emissão SP/SG/SE sem login · numeração `YYMMDD-PPSQ` com sequência por tipo e reinício diário · alternância SP → SE|SG com prioridade SP > SE > SG e tratamento de filas vazias · qualquer guichê atende qualquer tipo · expediente 07h-17h, com conclusão do atendimento em curso e descarte das senhas restantes · chamar novamente com "Última chamada" · não comparecimento após duas chamadas · tempo médio simulado por tipo · ~5% de clientes que não comparecem · painel com as cinco últimas chamadas e áudio · sete estados com transições validadas e histórico · concorrência entre guichês · login com hash de senha e perfis de atendente e gestor · cadastro e inativação de atendentes · relatórios diário e mensal (geral, por tipo, detalhado, TM, auditoria) · indicadores de desempenho (espera média e máxima, taxas de atendimento, não comparecimento e descarte, produção por guichê) · comportamento definido em caso de falha do backend · acessibilidade (contraste, foco, rótulos, `aria-live`, áudio).

**Não implementadas:** documentação Swagger/OpenAPI (a API está descrita neste README) · atualização do painel por WebSocket (usa consulta periódica a cada 2,5 s) · testes automatizados do frontend · Docker · pipeline de CI · relatórios exportados em PDF ou Excel · múltiplas instâncias do backend (a estratégia de concorrência atual pressupõe um processo e um arquivo de banco).

## Uso de IA generativa

> Texto a revisar e ajustar pela equipe antes da entrega.

Este projeto foi desenvolvido com apoio do **Claude (Anthropic)** na geração da estrutura inicial do código, dos testes e da documentação. A equipe revisou, executou e compreende todo o código entregue, e é capaz de explicá-lo na arguição.

## Licença

[MIT](LICENSE).
