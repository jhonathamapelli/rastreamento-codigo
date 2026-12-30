# Rastreamento Mapelli (código)

Plataforma de rastreamento de veículos baseada no [Traccar](https://www.traccar.org) 6.18.1 (licença Apache 2.0), com alterações próprias.

Este repositório não inclui a configuração de produção, senhas, chaves nem dados. Para rodar, crie a sua própria configuração a partir de `servidor/setup/traccar.xml`.

## Arquitetura

```mermaid
flowchart LR
  R[Rastreadores] -->|posições| S[Servidor Traccar, Java]
  S -->|comandos| R
  S <--> B[(PostgreSQL)]
  N[Site, React] <-->|API e WebSocket| P[Caddy, HTTPS]
  P <--> S
  S -->|notificações| F[Firebase]
  S -->|eventos| E[Serviço de eventos]
```

- **Servidor** (`servidor/`): recebe as posições, detecta os eventos, envia comandos e oferece a API.
- **Site** (`site/`): mapa, cartão do veículo, manutenções e login. Depois de compilado, é entregue pelo próprio servidor.
- **Serviço de eventos**: sistema separado, que não está neste repositório.

## Onde ver as alterações

| | Tudo o que mudou em relação ao Traccar 6.18.1 | Histórico, commit por commit |
|---|---|---|
| Servidor | [comparar](../../compare/traccar-original-servidor...servidor) | [branch `servidor`](../../commits/servidor) |
| Site | [comparar](../../compare/traccar-original-site...site) | [branch `site`](../../commits/site) |

O branch `main` reúne o código atual dos dois. A única diferença são os textos dos avisos de ignição e de comando, que foram editados direto em produção e só estão no `main`.

## O que foi implantado

### Servidor

- **Âncora** (`AnchorResource`, `GeofenceEventHandler`): cria uma cerca de 50 m em volta do veículo parado. Se ele sair dela, o servidor envia o comando de bloqueio. API: `/api/mapelli-anchor`.
- **Estado de bloqueio** (`CommandsManager`, `CommandResource`): ao enviar bloqueio ou desbloqueio, o veículo guarda o atributo `blocked`.
- **Manutenção por tempo, km ou os dois** (`MaintenanceEventHandler`, `MapelliMaintenanceTracker`, `MapelliMaintenanceResource`): contagem separada por veículo, "manutenção feita", consumíveis e histórico. API: `/api/mapelli-maintenance`.

### Site

- **Login** (`src/login`): novo visual, com CPF formatado.
- **Cartão do veículo** (`StatusCard`, `StatusSheet`): bloqueio, âncora e manutenção; no celular, vira uma gaveta.
- **Manutenções** (`MaintenancePage`, `MaintenancesPage`, `MaintenanceProgress`): cadastro simplificado, barra do que resta e lista em cartões no celular.
- **Marca Mapelli**: logo, ícone e imagem de compartilhamento.
