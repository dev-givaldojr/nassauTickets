# Requisitos — nassauTickets

Base: documento "Sistema para controle de atendimento" (versão 06, Prof. João Ferreira).

## Agentes
| Sigla | Agente | Papel |
|---|---|---|
| AS | Sistema | Emite senhas, aplica as regras da fila, atualiza o painel e responde aos comandos |
| AA | Atendente | Chama o próximo, atende no guichê e encerra o atendimento |
| AC | Cliente | Retira a senha no tótem (anônimo) e aguarda a chamada no painel |

## Requisitos funcionais
| ID | Requisito | Onde está |
|---|---|---|
| RF01 | Emitir senha SP, SG ou SE pelo tótem, sem login | `POST /api/senhas` · tela Tótem |
| RF02 | Numerar no formato YYMMDD-PPSQ, com sequência por tipo e reinício diário | `server.js` (emissão) |
| RF03 | Chamar a próxima senha seguindo SP → SE\|SG → SP, com SE antes de SG | `POST /api/chamar` |
| RF04 | Decidir o próximo atendimento quando uma fila estiver vazia | ordem de tentativa em `/chamar` |
| RF05 | Permitir que qualquer guichê atenda qualquer tipo de senha | nenhum vínculo tipo×guichê no modelo |
| RF06 | Chamar novamente, com indicação de "Última chamada" | `POST /api/senhas/:id/chamar-novamente` · áudio no painel |
| RF07 | Iniciar e encerrar o atendimento | `/iniciar` e `/encerrar` |
| RF08 | Marcar não comparecimento após duas chamadas e seguir para a próxima | `/nao-compareceu` |
| RF09 | Exibir no painel as 5 últimas senhas chamadas, nunca a próxima | `GET /api/painel` · tela Painel |
| RF10 | Anunciar em áudio prioridade, sequencial e guichê | `frontend/src/services/audio.js` |
| RF11 | Controlar os sete estados da senha e registrar o histórico | `TRANSICOES` e tabela `historico` |
| RF12 | Login para atendente e perfil adicional de gestor | `POST /api/login` |
| RF13 | Cadastrar e inativar atendentes (gestor) | `/api/usuarios` |
| RF14 | Emitir relatórios diário e mensal: geral, por tipo, detalhado, TM e auditoria | `/api/relatorio*` |
| RF15 | Apresentar indicadores de desempenho do atendimento | bloco `desempenho` do relatório |
| RF16 | Respeitar o expediente de 07h às 17h e descartar as senhas restantes | `exigirExpediente` e `descartar` |
| RF17 | Simular o TM por tipo e os ~5% de clientes que não comparecem | `sortearDuracao` e `sim_comparece` |

## Requisitos não funcionais
| ID | Requisito | Como é atendido |
|---|---|---|
| RNF01 | Concorrência: dois atendentes não recebem a mesma senha | transação `BEGIN IMMEDIATE` (ver ADR-001) |
| RNF02 | Segurança: senha com hash e acesso por perfil | scrypt com sal + token por sessão com validade |
| RNF03 | Validação de toda entrada da API | verificações por rota, consultas parametrizadas |
| RNF04 | Disponibilidade: comportamento definido em caso de falha | erros padronizados + avisos no painel (ver arquitetura) |
| RNF05 | Auditoria: rastrear quem chamou e atendeu cada senha | colunas de horários + tabela `historico` |
| RNF06 | Desempenho: resposta rápida nas operações de fila | índice `ix_senhas_fila`, consultas por dia |
| RNF07 | LGPD: minimização, finalidade e registro | cliente anônimo; dados só de funcionários |
| RNF08 | Acessibilidade | contraste alto, foco visível, `role="alert"`, `aria-live`, rótulos nos campos, áudio das chamadas |
| RNF09 | Execução simples para avaliação | SQLite embutido no Node, sem instalar banco |

## Regras de negócio
- **RN01 — Prioridade:** SP > SE > SG.
- **RN02 — Alternância:** depois de uma SP, a próxima chamada é SE ou SG; depois de uma SE ou SG, volta a ser SP.
- **RN03 — Fila vazia:** se a fila da vez não tem senhas, o sistema tenta a seguinte, mantendo a prioridade.
- **RN04 — Duas chamadas:** o não comparecimento só pode ser registrado após a segunda chamada.
- **RN05 — Expediente:** das 07h às 17h não há emissão nem chamada; o atendimento já iniciado pode ser encerrado depois das 17h; as senhas que sobram são descartadas.
- **RN06 — Numeração:** YYMMDD + tipo + sequência de 3 dígitos por tipo, reiniciada a cada dia.
- **RN07 — Painel:** mostra apenas senhas já chamadas, no máximo cinco.
- **RN08 — Guichê único por vez:** um guichê só chama outra senha após encerrar a atual.
- **RN09 — Titularidade:** só o atendente que chamou a senha pode agir sobre ela.
- **RN10 — TM simulado:** SP 15 min ± 5; SG 5 min ± 3; SE 1 min em 95% dos casos e 5 min em 5%.
