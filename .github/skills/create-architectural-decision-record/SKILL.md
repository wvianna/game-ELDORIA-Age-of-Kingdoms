---
name: create-architectural-decision-record
description: "Registra uma decisão arquitetural do ELDORIA em docs/adr/ como ADR legível por agente e por humano: contexto, decisão, consequências positivas/negativas, alternativas rejeitadas com motivo e notas de implementação. Use ao mudar fronteira de camada, contrato entre módulos, dependência, formato de dado persistido ou adoção de WebGPU."
---

# Create Architectural Decision Record

Create an ADR document for `<DecisionTitle>` using structured formatting optimized for AI consumption and human readability.

## Inputs

- **Context**: `<Context>`
- **Decision**: `<Decision>`
- **Alternatives**: `<Alternatives>`
- **Stakeholders**: `<Stakeholders>`

## Input Validation

If any of the required inputs are not provided or cannot be determined from the conversation history, ask the user to provide the missing information before proceeding with ADR generation.

## Requirements

- Use precise, unambiguous language
- Follow standardized ADR format with front matter
- Include both positive and negative consequences
- Document alternatives with rejection rationale
- Structure for machine parsing and human reference
- Use coded bullet points (3-4 letter codes + 3-digit numbers) for multi-item sections

The ADR must be saved in the `docs/adr/` directory using the naming convention: `adr-NNNN-[title-slug].md`, where NNNN is the next sequential 4-digit number (e.g., `adr-0001-fixed-timestep.md`).

## Required Documentation Structure

The documentation file must follow the template below, ensuring that all sections are filled out appropriately. The front matter for the markdown should be structured correctly as per the example following:

```md
---
title: "ADR-NNNN: [Decision Title]"
status: "Proposed"
date: "YYYY-MM-DD"
authors: "[Stakeholder Names/Roles]"
tags: ["architecture", "decision"]
supersedes: ""
superseded_by: ""
---

# ADR-NNNN: [Decision Title]

## Status

**Proposed** | Accepted | Rejected | Superseded | Deprecated

## Context

[Problem statement, technical constraints, business requirements, and environmental factors requiring this decision.]

## Decision

[Chosen solution with clear rationale for selection.]

## Consequences

### Positive

- **POS-001**: [Beneficial outcomes and advantages]
- **POS-002**: [Performance, maintainability, scalability improvements]
- **POS-003**: [Alignment with architectural principles]

### Negative

- **NEG-001**: [Trade-offs, limitations, drawbacks]
- **NEG-002**: [Technical debt or complexity introduced]
- **NEG-003**: [Risks and future challenges]

## Alternatives Considered

### [Alternative 1 Name]

- **ALT-001**: **Description**: [Brief technical description]
- **ALT-002**: **Rejection Reason**: [Why this option was not selected]

### [Alternative 2 Name]

- **ALT-003**: **Description**: [Brief technical description]
- **ALT-004**: **Rejection Reason**: [Why this option was not selected]

## Implementation Notes

- **IMP-001**: [Key implementation considerations]
- **IMP-002**: [Migration or rollout strategy if applicable]
- **IMP-003**: [Monitoring and success criteria]

## References

- **REF-001**: [Related ADRs]
- **REF-002**: [External documentation]
- **REF-003**: [Standards or frameworks referenced]
```

## ELDORIA — quando um ADR é obrigatório

Escreva o ADR antes de implementar quando a mudança:

1. Altera a direção de dependência entre camadas de `AGENTS.md` §3.
2. Muda um contrato consumido por dois ou mais módulos (`Command`, snapshot, `EventBus`).
3. Adiciona dependência de runtime (biblioteca, worker, WASM).
4. Muda formato de dado persistido (save, mapa exportado, replay) — inclua a versão.
5. Adota WebGPU ou qualquer caminho de render alternativo.
6. Muda a taxa de tick, o modelo de determinismo ou a estratégia de rede/replay.

Regras locais:

- O ADR não substitui o registro em `AGENTS.md` §5; ao aceitar, atualize a seção correspondente no mesmo turno.
- Cada **NEG** que criar dívida conhecida recebe um `shortcut:` no código quando a implementação chegar, apontando o ADR.
- Decisão reversível e local (nome de variável, layout de pasta interna) não vira ADR — seria ruído.
- Se o ADR for rejeitado, mantenha o arquivo com `status: Rejected`: a alternativa descartada evita que o time a proponha de novo.
