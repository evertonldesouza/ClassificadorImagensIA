# Contribuindo

Obrigado por se dispor a contribuir com o **Classificador de Imagens IA**! Este documento estabelece as diretrizes para que a colaboração seja produtiva, respeitosa e alinhada com os padrões de qualidade do projeto.

## Código de Conduta

Ao participar, você concorda em tratar todos com respeito e acolhimento, independentemente de idade, deficiência, etnia, identidade de gênero, nível de experiência, nacionalidade, aparência, raça, religião ou orientação sexual. Assédio de qualquer tipo não será tolerado.

## Como contribuir

1. **Faça um fork** do repositório e crie uma branch a partir de `main`:
   ```bash
   git checkout -b feature/minha-melhoria
   ```

2. **Instale as dependências**:
   ```bash
   npm install
   ```

3. **Faça suas alterações** seguindo os padrões de código existentes (ESLint + Prettier).

4. **Valide antes de enviar**:
   ```bash
   npm run lint       # lintagem
   npm run format     # formatação
   npm run test       # testes unitários
   npm run build      # build de produção
   ```

5. **Abra um Pull Request** descrevendo o problema resolvido, a solução adotada e como testar. Vincule a issue relacionada, se houver.

## Padrões de commit

Mensagens no formato `tipo: descrição curta`, em português:
- `feat:` nova funcionalidade
- `fix:` correção de bug
- `refactor:` refatoração sem mudar comportamento
- `docs:` alteração de documentação
- `test:` adição/ajuste de testes
- `chore:` tarefas de build/ferramentas

Exemplo: `feat: adiciona atalhos de teclado para a câmera`

## Revisão

Todo PR precisa de aprovação de pelo menos um mantenedor antes do merge. Mantenha os PRs pequenos e focados para facilitar a revisão.

## Suporte

Dúvidas? Abra uma issue com a etiqueta `question` ou entre em contato pelo LinkedIn do autor.

## Arquitetura, Stack e Comandos de Verificação

- **Stack:** TypeScript (`strict: true` em `src/js/`), Vite, TensorFlow.js (MobileNet + COCO-SSD 100% client-side, sem CDN em produção), Vitest, ESLint + Prettier, PWA offline-first e Docker multi-stage.
- **Invariante de privacidade:** nenhuma imagem sai do navegador do usuário.
- **Verificação obrigatória antes de concluir:**
  ```bash
  npm run lint
  npm run type-check
  npm run test
  npm run build
  ```

## Governança de Engenharia, Branch Única e Autoria

1. **Política de Branch Única:** mantenha apenas `main` e no máximo 1 branch ativa de trabalho por vez, sempre partindo de `origin/main` atualizada (`git fetch origin --prune`). Remova branches imediatamente após o merge.
2. **Diagnóstico e Funções Puras:** leia o fluxo real ponta a ponta antes de alterar código; isole regras determinísticas (cálculos, validações, formatação e parsing) em funções puras desacopladas de I/O, banco ou interface.
3. **TDD Real (`RED -> GREEN -> REFACTOR`):** escreva primeiro o teste cobrindo o requisito ou reproduzindo o bug (incluindo casos de borda, autorização e concorrência/idempotência), confirme a falha pelo motivo esperado e só então implemente o código mínimo e refatore.
4. **Verificação Obrigatória:** execute linter, checagem de tipos, suíte completa de testes e build de produção com `0 erros` antes de concluir qualquer entrega.
5. **Autoria 100% Humana:** commits, tags e PRs devem refletir exclusivamente autores humanos reais, seguindo Conventional Commits, sem identidades `[bot]` nem trailers automatizados (`Co-authored-by` de ferramentas, `Generated with/by`, `Assisted by`). Ao fazer squash-merge via GitHub CLI, utilize corpo limpo e remova a branch absorvida.
