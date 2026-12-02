# Modelo de dados (MER)

Script real: `backend/banco.js`. Banco: SQLite (mesmo modelo serve para MySQL 8 trocando os tipos).

```mermaid
erDiagram
  USUARIOS ||--o{ SENHAS : "chama e atende"
  SENHAS   ||--|{ HISTORICO : "registra transições"
  USUARIOS {
    int id PK
    text nome
    text email UK
    text senha_hash
    text perfil "ATENDENTE | GESTOR"
    int ativo
  }
  SENHAS {
    int id PK
    text numero UK "YYMMDD-PPSQ"
    text tipo "SP | SG | SE"
    int seq "sequência por tipo e dia"
    text dia
    text estado "7 estados"
    int guiche
    int atendente_id FK
    text emitida_em
    text chamada1_em
    text chamada2_em
    text inicio_em
    text fim_em
    int descartada
    int sim_comparece
    int sim_duracao
  }
  HISTORICO {
    int id PK
    int senha_id FK
    text de
    text para
    text em
  }
  FILA {
    int id PK "sempre 1"
    text proximo "SP | OUTROS"
  }
```

## Observações
- `UNIQUE (dia, tipo, seq)` e `UNIQUE (numero)` impedem senha repetida.
- `CHECK` em `tipo` e `perfil` garante que só valores válidos entram.
- Índice `ix_senhas_fila (dia, estado, tipo, id)` atende à consulta mais frequente: a próxima senha de um tipo.
- `FILA` tem uma única linha e guarda de quem é a vez (SP ou SE|SG). É também o ponto onde a concorrência é resolvida.
- Datas e horas em texto ISO 8601 (UTC); o dia (`dia`) é calculado no fuso do laboratório.
