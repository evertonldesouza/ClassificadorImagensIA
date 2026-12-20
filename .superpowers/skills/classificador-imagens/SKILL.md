# Skill: classificador-imagens

**Descrição:** Skill específica para desenvolvimento e manutenção de projetos de classificação de imagens e detecção de objetos client-side, baseada no ClassificadorImagensIA (evertonldesouza/ClassificadorImagensIA).

**Quando usar:** Quando o agente precisar trabalhar em funcionalidades de visão computacional no navegador, classificação de imagens, detecção de objetos, PWA offline-first, ou manutenção do ClassificadorImagensIA.

---

## 1. Contexto do domínio

### Modelos de IA suportados
- **MobileNet** — classificação de imagem (1000 classes do ImageNet)
- **COCO-SSD** — detecção de objetos com bounding boxes (90 classes do COCO)

### Fluxo de classificação (client-side)
1. Usuário seleciona imagem (upload, arrasta-solta, câmera ou tempo real)
2. Imagem é comprimida via canvas → JPEG (máx. 1200px, qualidade 0.85)
3. Modelo ativo classifica `<img>` ou `<video>`
4. Resultados são normalizados, filtrados por limiar de confiança e renderizados
5. Se COCO-SSD, bounding boxes são desenhadas em `<canvas>` sobre a imagem
6. Entrada é salva no histórico (`localStorage`) com data e resultados

### Arquitetura dos módulos
| Módulo | Responsabilidade |
|---|---|
| `models.ts` | Carregamento e cache de modelos (MobileNet / COCO-SSD) |
| `classifier.ts` | Classificação, detecção, bounding boxes, compressão de imagem |
| `camera.ts` | Controle da câmera e classificação em tempo real |
| `history.ts` | Histórico de análises e estatísticas (localStorage) |
| `i18n.ts` | Tradução de rótulos EN → PT com cache em localStorage |
| `ui.ts` | Camada de DOM: toasts, tema, modal, renderização |
| `sw.ts` | Registro e atualização do Service Worker (PWA) |
| `educational.ts` | Modo educativo: visualização de ativações do MobileNet |
| `main.ts` | Ponto de entrada e wiring de eventos/atalhos |

---

## 2. Regras de desenvolvimento

### IA client-only
- **Nenhuma imagem sai do navegador.** Todo processamento ocorre localmente via TensorFlow.js.
- **Nada de CDN em produção.** Modelos são empacotados via Vite.
- **Histórico fica no `localStorage`**, nunca enviado a terceiros.

### Testes (Vitest)
- Testes cobrem apenas **módulos puros de negócio** (sem DOM, sem câmera).
- Módulos com dependência de navegador (DOM, câmera, Service Worker) são testados manualmente.
- Antes de qualquer commit: `npm run lint`, `npm run type-check`, `npm run test`.

### Qualidade
- TypeScript `strict: true`
- ESLint + Prettier configurados
- PWA offline-first com Service Worker
- Acessibilidade: teclado, ARIA, foco visível, `prefers-reduced-motion`

---

## 3. Tarefas típicas (planejamento)

Quando o usuário solicitar uma nova feature, use a skill `writing-plans` para quebrar em tarefas de 2–5 minutos cada. Exemplo de decomposição para "adicionar suporte a modelo customizado":

1. Criar interface de seleção de modelo customizado (URL do modelo)
2. Adicionar validação de URL e tipo de modelo
3. Implementar carregamento de modelo customizado via `tf.loadGraphModel`
4. Adicionar teste unitário para validação de URL
5. Atualizar `models.ts` para suportar modelo customizado
6. Atualizar UI para exibir opção de modelo customizado
7. Rodar `npm run lint`, `npm run type-check`, `npm run test`
8. Revisar com `requesting-code-review`
9. Commitar e propor merge

---

## 4. Exemplos de prompts para subagentes

> "Implemente suporte a modelos customizados no ClassificadorImagensIA. Use a skill classificador-imagens para entender a arquitetura. Siga TDD: escreva testes primeiro em `src/__tests__/`, depois implemente em `src/js/models.ts`. Garanta que `npm run lint`, `npm run type-check` e `npm run test` passem antes de commitar."

---

## 5. Referências

- Repositório: https://github.com/evertonldesouza/ClassificadorImagensIA
- Demo: https://evertonldesouza.github.io/ClassificadorImagensIA/
- Framework Superpowers: https://github.com/obra/superpowers