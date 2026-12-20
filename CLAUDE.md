# Classificador de Imagens IA — Instruções para agentes (Superpowers)

Este projeto segue a metodologia **Superpowers** (obra/superpowers), um framework de skills para agentes de codificação. Antes de qualquer alteração no código, o agente deve invocar as skills relevantes e seguir o fluxo: brainstorming → plano → execução → teste → revisão → merge.

## Skills obrigatórias por tipo de tarefa

| Tipo de tarefa | Skills do Superpowers a invocar |
|---|---|
| Iniciar qualquer conversa/tarefa | `using-superpowers`, `brainstorming` |
| Escrever um plano de implementação | `writing-plans` |
| Executar o plano com código | `executing-plans` ou `subagent-driven-development` |
| Escrever testes antes do código | `test-driven-development` |
| Verificar antes de completar | `verification-before-completion`, `systematic-debugging` |
| Revisar o código antes de commitar | `requesting-code-review`, `receiving-code-review` |
| Gerenciar branches e merges | `using-git-worktrees`, `finishing-a-development-branch` |

## Padrões do projeto ClassificadorImagensIA

### Stack
- **TypeScript** (strict: true) — todos os fontes em `src/js/`
- **Vite** — dev server, build e bundling
- **TensorFlow.js** + MobileNet / COCO-SSD — IA 100% client-side
- **Vitest** — testes unitários (módulos puros)
- **ESLint + Prettier** — lint e formatação
- **PWA** — Service Worker + manifest (offline-first)
- **Docker** — multi-stage build com nginx

### Scripts npm
| Script | Comando | Quando usar |
|---|---|---|
| `npm run dev` | `vite` | Desenvolvimento local |
| `npm run build` | `vite build` | Build de produção |
| `npm run lint` | `eslint src --ext .ts` | Lintagem |
| `npm run type-check` | `tsc --noEmit` | Verificação de tipos |
| `npm run test` | `vitest run` | Testes unitários |
| `npm run test:watch` | `vitest` | Testes em modo watch |

### Regras de ouro
1. **Nunca escreva código antes dos testes** (TDD — red/green/refactor).
2. **Sempre rode `npm run lint`, `npm run type-check` e `npm run test` antes de commitar.**
3. **Nenhuma imagem sai do navegador** — processamento 100% client-side.
4. **Modelos TensorFlow.js são empacotados via Vite** — nada de CDN em produção.
5. **Tudo em português do Brasil** (pt-BR) para mensagens de UI e rótulos.

### Estrutura de pastas
```
src/js/
├── i18n.ts         # Tradução EN → PT
├── models.ts       # Carregamento/cache de modelos (MobileNet / COCO-SSD)
├── classifier.ts   # Classificação, detecção, bounding boxes, compressão
├── camera.ts       # Câmera e classificação em tempo real
├── history.ts      # Histórico e estatísticas (localStorage)
├── ui.ts           # DOM: toasts, tema, modal, renderização
├── sw.ts           # Registro/atualização do Service Worker (PWA)
├── educational.ts  # Modo educativo: ativações da IA
└── main.ts         # Ponto de entrada e wiring de eventos
src/__tests__/      # Testes unitários (Vitest)
```

## Como iniciar uma nova feature

1. Crie uma branch a partir de `main`: `git checkout -b feature/nome-da-feature`
2. Use a skill `brainstorming` para definir o escopo com o usuário
3. Use a skill `writing-plans` para criar um plano com tarefas de 2–5 minutos cada
4. Use a skill `test-driven-development` para escrever testes primeiro
5. Use a skill `executing-plans` para implementar
6. Use a skill `requesting-code-review` para revisar antes de commitar
7. Use a skill `finishing-a-development-branch` para verificar e propor merge