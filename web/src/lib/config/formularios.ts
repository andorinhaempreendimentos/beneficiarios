/**
 * Controle central de ativação dos formulários antigos de cadastro de alunos.
 *
 * Para reativar qualquer um deles sem alterar fluxo nem perder histórico,
 * basta mudar o respectivo valor de `false` para `true`:
 *
 * - `cadastroAlunosResponsavel`: "Formulário dos pais/responsáveis" (/cadastro-alunos/[nucleoId]/responsavel)
 * - `cadastroAlunosProfessor`: "Formulário de cadastro dos professores" (/cadastro-alunos/[nucleoId])
 */
export const FORMULARIOS_CONFERENCIA_ALUNOS = {
  cadastroAlunosResponsavel: false,
  cadastroAlunosProfessor: false,
} as const;

/**
 * Demais formulários públicos desativados sem exclusão de código ou dados:
 * - `pesquisaCampo`: "Pesquisas de campo" (/r/[token])
 */
export const FORMULARIOS_PUBLICOS = {
  ...FORMULARIOS_CONFERENCIA_ALUNOS,
  pesquisaCampo: false,
} as const;
