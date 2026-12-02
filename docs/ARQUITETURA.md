# Arquitetura e decisões

## Visão geral
```
frontend/ (React 19 + Vite)  ──HTTP/JSON──>  backend/ (Node 22 + Express)  ──>  SQLite
   páginas, componentes,                       server.js  (rotas + regras da fila)
   services/api.js                             relatorios.js (consultas)
                                               banco.js  (tabelas + hash)
```
O backend não depende do frontend. O frontend só conhece a API por `services/api.js`, o que mantém as telas livres de detalhes de rede.

## ADR-001 — Concorrência ao chamar a próxima senha
**Problema.** Dois atendentes podem clicar em "Chamar próximo" no mesmo instante. Nenhum dos dois pode receber a mesma senha, e a alternância SP ↔ SE|SG é um estado global.

**Decisão.** Toda chamada roda dentro de uma transação aberta com `BEGIN IMMEDIATE`. O SQLite concede a trava de escrita a uma transação por vez, então a leitura da vez, a escolha da senha, a mudança de estado e a inversão da vez acontecem sem que ninguém entre no meio. O segundo atendente espera alguns milissegundos e recebe a senha seguinte.

**Alternativas consideradas.**
- *Lock otimista* (versão na linha, tentar de novo em caso de conflito): mais código e mais tentativas, já que a linha da vez é disputada por todos.
- *Fila em memória com exclusão mútua*: perde o estado se o processo cair e não funciona com mais de uma instância.
- *`SELECT ... FOR UPDATE SKIP LOCKED`*: é a escolha natural em MySQL 8 ou PostgreSQL. Ao migrar este projeto para MySQL, essa seria a forma equivalente.

**Custo.** As chamadas de senha são serializadas. Aceitável: a operação leva milissegundos e um laboratório tem poucos guichês.

**Prova.** `backend/teste.js` tem dois testes para isso: três guichês chamando ao mesmo tempo recebem três senhas distintas, e dez emissões simultâneas geram dez números distintos.

## ADR-002 — Alternância e filas vazias
A tabela `fila` guarda de quem é a vez: `SP` ou `OUTROS`. A ordem de tentativa é `[SP, SE, SG]` quando a vez é SP, e `[SE, SG, SP]` caso contrário — o que já resolve filas vazias, porque o sistema simplesmente tenta o próximo tipo da lista. Depois de atender, a vez passa a ser o grupo oposto ao da senha chamada.

## ADR-003 — SQLite em vez de MySQL
O edital aceita MySQL 8.0 ou SQLite. Escolhemos SQLite porque ele já vem embutido no Node 22 (`node:sqlite`): o professor roda o projeto com `npm install && npm start`, sem instalar nem configurar servidor de banco. O modelo é o mesmo de um banco relacional (chaves, UNIQUE, CHECK, índice, integridade referencial), então a migração para MySQL exige apenas trocar os tipos das colunas e o driver.

## ADR-004 — Simulação do cliente
Na emissão, cada senha já recebe `sim_comparece` (95% comparecem) e `sim_duracao` (o TM sorteado conforme o tipo). Esses campos aparecem só para o atendente, que usa a informação para simular o atendimento na demonstração. Assim a simulação fica registrada no banco e os relatórios de TM podem ser comparados com o previsto.

## Disponibilidade e recuperação de desastres
| Falha | O que a API faz | O que o frontend e o painel exibem |
|---|---|---|
| Banco de dados indisponível | Responde `500` com `{ erro }` padronizado | Faixa "Sistema temporariamente indisponível"; o painel mantém as últimas senhas na tela e segue tentando |
| Backend fora do ar | Nada responde | O `fetch` falha, o hook `usePolling` marca `offline` e mantém os últimos dados válidos; nada é apagado da tela |
| Erro em uma transação | `ROLLBACK`: a senha não muda de estado | Mensagem de erro na tela; o atendente pode repetir a ação |
| Token expirado | `401` | A sessão é limpa e o usuário volta à tela de login |
| Dados perdidos | — | O arquivo `backend/nassautickets.db` pode ser copiado a quente (`VACUUM INTO`) para backup |

Todos os erros têm o mesmo formato: `{ "erro": "mensagem em português" }`. O frontend nunca mostra uma tela em branco por causa de falha de rede.

## Segurança e LGPD
- Senhas de funcionários com **scrypt** (sal aleatório por usuário) e comparação em tempo constante.
- Token aleatório de 24 bytes por sessão, com validade de 8 horas; limite de 10 tentativas de login por minuto.
- Mensagem de login idêntica para e-mail inexistente e senha errada, para não revelar quais e-mails existem.
- Perfis: `ATENDENTE` opera a fila; `GESTOR` faz isso e também cadastros e relatórios.
- Validação de toda entrada; consultas sempre parametrizadas (sem concatenar dados do cliente em SQL); cabeçalhos `X-Content-Type-Options` e `X-Frame-Options`; limite de tamanho do corpo.
- **LGPD:** o cliente é anônimo, então nenhum dado pessoal dele é coletado (minimização). Os únicos dados pessoais são nome e e-mail de funcionários, usados apenas para autenticação e auditoria (finalidade). O histórico de transições permite rastrear quem fez o quê.
- Nada de segredo versionado: as senhas dos usuários de teste são apenas para desenvolvimento e podem ser trocadas pela variável `SEED_SENHA`.

## Acessibilidade
Contraste alto, foco visível no teclado, campos com rótulo (`label`), mensagens com `role="alert"`, painel com `aria-live="polite"`, informação nunca transmitida só por cor (as etiquetas trazem o texto do tipo) e áudio das chamadas, que atende quem não consegue ler o painel.
