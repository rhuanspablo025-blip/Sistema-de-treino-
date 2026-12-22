# Atlas Fit — preparação operacional para janeiro de 2027

Meta de planejamento: início de janeiro de 2027, com referência em 04/01/2027.
Atualização: 22/12/2026. Este documento substitui as premissas antigas de MongoDB
runtime no roadmap visual. O código atual utiliza Turso/libSQL.

## Entrega desta rodada

- Área do aluno abre o dia da semana correspondente e permite escolher todos os
  dias prescritos, inclusive descanso. Voltar do editor atualiza a ficha.
- Medidas continuam acessíveis sem uma ficha cadastrada.
- Erros ao salvar permanecem na tela, sem apagar a entrada; cliques concorrentes
  são bloqueados. O mesmo identificador de envio recupera o registro anterior em
  vez de duplicar o histórico após uma resposta perdida.
- Gráfico utiliza observações em ordem cronológica, escala real e não apresenta
  uma prescrição como se fosse um registro realizado.
- Painel reconhece alunos SQL Identity V2 sem exigir duplicação na coleção
  legada e respeita o vínculo ativo do Personal.
- Login desconhecido recebe 401 em instalações legadas sem tabelas Identity V2.
- Conta bloqueada pode autenticar para consultar suas cobranças; continua sem
  acesso às rotas de treino e recebe um painel sem dados de treinamento.
- Cadastro verifica a configuração e a migração antes de começar a coletar os
  dados. Reabrir o navegador reinicia as verificações não persistidas.
- Arquivo `.env.local` removido do versionamento. A remoção não apaga versões
  antigas do Git; credenciais válidas eventualmente presentes precisam ser
  substituídas antes do lançamento.
- Workflow de validação executa testes, build e homologação HTTP contra banco
  temporário, sem credenciais de produção.

## Evidências e limites

Baseline: 77 testes e build passaram. A rodada acrescenta testes de fluxo de
aluno, painel SQL, login legado, disponibilidade de cadastro e reenvio de
histórico. `npm run test:smoke`, após `npm run build`, inicia o build de produção
com SQLite temporário e verifica autenticação, acesso negado, prescrição,
consulta do aluno, proteção contra edição de prescrição profissional,
isolamento de outro aluno, medidas, reenvio de registro e logout.

Esses resultados não comprovam entrega real de SMS/e-mail/CPF, cobrança Asaas,
restauração de backup remoto, interface em dispositivos reais ou isolamento de
todas as rotas legadas. Disponibilidade do cadastro indica configuração e
migração presentes; não atesta saldo, contrato ou disponibilidade do provedor.

## Bloqueios observados na configuração de produção

Inspeção de nomes de variáveis, sem leitura dos valores: Turso e sessão estão
cadastrados. Os nomes exigidos por e-mail, SMS, CPF e proteção Identity V2 não
estão cadastrados. Existe `CPFHUB_API_KEY`, mas o adaptador atual exige
`CPF_VERIFICATION_URL` e `CPF_VERIFICATION_TOKEN`; a chave isolada não constitui
integração homologada. Não alterar o contrato do provedor por suposição.

As configurações de cobrança Asaas e `CRON_SECRET` também não aparecem na lista
de variáveis. O agendamento financeiro diário precisa ser homologado junto ao
provedor, sem gerar cobranças reais durante testes.

Não executar migração remota automaticamente. O script de Identity V2 permite
somente SQLite local. A ativação remota exige backup, conferência de conflitos
legados, aplicação revisada das migrações e validação de rollback.

## Critérios de liberação

| Área | Evidência necessária antes de liberar |
| --- | --- |
| Cadastro | Provedores configurados e entrega real de cada confirmação em homologação; duplicidade e expiração verificadas |
| Identidades | Migrações e reconciliação legada concluídas com backup e contagens verificadas |
| Professor | Criar, editar, duplicar e arquivar ficha; aluno correto vê a alteração |
| Aluno | Login, dias de treino, registro, recarregar página, histórico e medidas em celular |
| Acesso | Revisar todas as rotas por papel, tenant e contas legadas; suspensão revoga acesso |
| Financeiro | Pagamento sandbox, webhook repetido, vencimento, bloqueio e recuperação homologados; credenciais de produção separadas |
| Operação | Backup e restauração testados; erro de banco e serviços exibem estados recuperáveis |
| Publicação | SHA publicado identificado; smoke público e autenticado após deploy; rollback disponível |

## Sequência até o lançamento

1. 22–24/12: corrigir os fluxos centrais e colocar validação automática em cada alteração.
2. 25–28/12: configurar/homologar identidade e cobrança; revisar isolamento das rotas legadas.
3. 29–31/12: homologação com contas reais autorizadas de professor e aluno, celulares e restauração de backup.
4. 01–04/01: liberação controlada somente após critérios acima e acompanhamento dos primeiros usos.

As datas são metas de planejamento; nenhum serviço externo pendente deve ser
declarado operacional sem a respectiva evidência.

## Segunda rodada — séries realizadas e isolamento das unidades

- Registro de repetições e carga de cada série, com inclusão e remoção de séries.
  Prescrições por faixa ou tempo exigem que o aluno informe as repetições reais;
  o app não converte automaticamente a primeira quantidade em execução.
- Administradores comuns acessam alunos e contas somente por `ownerAdminId`
  ou `tenantId` explícito. Listagem, leitura e alterações de ficha, exercícios,
  histórico, medidas e contas usam esse escopo. Professores mantêm o acesso aos
  alunos atribuídos; o proprietário já identificado mantém o acesso global.
- Trocar o responsável de uma unidade pelo corpo da requisição não é permitido.
  Vincular professor de outra unidade e conceder DEV/isencão pelo administrador
  comum são recusados. Contas Identity V2 usam o fluxo de convite já existente,
  sem criação paralela de contas legadas sem verificações.
- Históricos e auditoria são gravados na mesma transação. Edição de contas
  preserva o identificador do perfil legado e não sobrescreve suas medidas.
- A homologação HTTP inclui duas unidades, acesso autorizado e negado, edição,
  exclusão, restauração de conta, tentativa de transferência de unidade e séries
  com cargas e repetições diferentes.
- `npm run test:browser` acrescenta login pelo navegador, seleção do dia,
  preenchimento das séries, persistência após recarregar e teste de overflow em
  390×844. Instale o navegador com `npx playwright install chromium`; o CI o
  instala com dependências. O teste usa somente banco temporário.

Registros legados sem vínculo de unidade não passam a pertencer ao administrador
que os consulta. A reconciliação desses registros continua necessária antes do
lançamento e deve ser conduzida pelo proprietário verificado, sem atribuição
automática ou migração de dados em produção nesta rodada.
