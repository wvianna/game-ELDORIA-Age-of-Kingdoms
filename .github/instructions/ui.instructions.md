---
description: "Regras da interface Vue 3 do ELDORIA: HUD, minimapa, painéis e menus. Use ao implementar ou revisar componentes de UI, estado Pinia e interação jogador-simulação."
applyTo: "src/ui/**"
---

# UI emite comando, nunca escreve estado

Fonte: `AGENTS.md` §3 e §5, `docs/memorial.md` §14–15.

- Vue 3 com TypeScript `strict`; estado de interface em Pinia, não em variável solta de componente.
- UI não escreve na simulação: envia `Command` e lê por seletor/snapshot.
- Sem dado falso, botão inerte ou placeholder. Se a mecânica não existe, o controle não aparece.
- Toda ação tem teste de comportamento (comando emitido, estado refletido na tela).
- Paleta, tipografia e ícones seguem a direção artística do memorial; componente não inventa identidade.
