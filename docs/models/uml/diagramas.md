# Diagramas UML

## Casos de uso
```mermaid
flowchart LR
  AC([AC - Cliente]) --> U1(Emitir senha SP/SG/SE)
  AC --> U2(Acompanhar o painel)
  AA([AA - Atendente]) --> L(Autenticar-se)
  AA --> U3(Chamar próximo)
  AA --> U4(Chamar novamente)
  AA --> U5(Iniciar atendimento)
  AA --> U6(Encerrar atendimento)
  AA --> U7(Registrar não comparecimento)
  G([Gestor]) --> L
  G --> U8(Cadastrar atendentes)
  G --> U9(Emitir relatórios e auditoria)
  G --> U3
  AS([AS - Sistema]) --> U10(Aplicar prioridade e alternância)
  AS --> U11(Descartar senhas ao fim do expediente)
  AS --> U12(Atualizar o painel)
```

## Máquina de estados da senha
```mermaid
stateDiagram-v2
  [*] --> EMITIDA
  EMITIDA --> AGUARDANDO : entra na fila
  AGUARDANDO --> CHAMADA : chamar próximo
  CHAMADA --> CHAMADA_NOVAMENTE : chamar novamente (última chamada)
  CHAMADA --> EM_ATENDIMENTO : cliente compareceu
  CHAMADA_NOVAMENTE --> EM_ATENDIMENTO : cliente compareceu
  CHAMADA_NOVAMENTE --> NAO_COMPARECEU : duas chamadas sem comparecer
  EM_ATENDIMENTO --> ATENDIDA : encerrar atendimento
  ATENDIDA --> [*]
  NAO_COMPARECEU --> [*]
```
Transições fora deste desenho são recusadas com HTTP 409. Toda mudança é gravada em `historico`.

## Sequência — chamar próximo com dois atendentes ao mesmo tempo
```mermaid
sequenceDiagram
  participant G1 as Guichê 1
  participant G2 as Guichê 2
  participant API as API (Express)
  participant BD as SQLite
  G1->>API: POST /api/chamar {guiche:1}
  G2->>API: POST /api/chamar {guiche:2}
  API->>BD: BEGIN IMMEDIATE (G1 obtém a trava de escrita)
  Note over G2,BD: G2 aguarda a trava
  API->>BD: lê a vez (SP ou SE|SG) e a 1ª senha AGUARDANDO
  API->>BD: UPDATE senha → CHAMADA (guichê 1); inverte a vez; COMMIT
  API-->>G1: 200 senha A
  API->>BD: BEGIN IMMEDIATE (G2 entra agora)
  API->>BD: lê a vez já invertida e a PRÓXIMA senha
  API->>BD: UPDATE senha → CHAMADA (guichê 2); COMMIT
  API-->>G2: 200 senha B
```

## Sequência — fluxo completo do atendimento
```mermaid
sequenceDiagram
  participant AC as Cliente
  participant T as Tótem (React)
  participant API
  participant P as Painel (React)
  participant AA as Atendente
  AC->>T: escolhe o tipo de senha
  T->>API: POST /api/senhas
  API-->>T: 261202-SG001 (AGUARDANDO)
  AA->>API: POST /api/chamar
  API-->>AA: senha + guichê (CHAMADA)
  P->>API: GET /api/painel (a cada 2,5 s)
  API-->>P: 5 últimas chamadas
  P-->>AC: exibe a senha e anuncia em áudio
  AA->>API: POST /senhas/:id/iniciar
  AA->>API: POST /senhas/:id/encerrar
  API-->>AA: ATENDIDA
```

## Componentes (visão de camadas)
```mermaid
flowchart TB
  subgraph Frontend["frontend/ (React 19 + Vite)"]
    P1[pages: Totem, Painel, Login, Atendente, Gestor]
    C1[components: Aviso, EtiquetaTipo, Protegida, usePolling]
    S1[services: api.js, audio.js]
    P1 --> C1
    P1 --> S1
  end
  subgraph Backend["backend/ (Node 22 + Express)"]
    R[server.js — rotas e regras]
    RE[relatorios.js — consultas]
    BA[banco.js — tabelas e hash de senha]
    R --> RE
    R --> BA
    RE --> BA
  end
  S1 -->|HTTP/JSON REST| R
  BA --> DB[(SQLite)]
```
