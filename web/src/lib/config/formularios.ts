/**
 * Controle central de ativação dos "formulários antigos de conferência de alunos"
 * ("links antigos de conferência").
 *
 * Para reativar qualquer um deles sem alterar fluxo nem perder histórico,
 * basta mudar o respectivo valor de `false` para `true`:
 *
 * - `cadastroAlunosResponsavel`: "Formulário dos pais/responsáveis" (/cadastro-alunos/[nucleoId]/responsavel)
 * - `cadastroAlunosProfessor`: "Formulário de cadastro dos professores" (/cadastro-alunos/[nucleoId])
 * - `conferenciaBeneficiarios`: "Formulário de conferência de alunos dos professores" (/conferencia-beneficiarios/[nucleoId])
 */
export const FORMULARIOS_CONFERENCIA_ALUNOS = {
  cadastroAlunosResponsavel: false,
  cadastroAlunosProfessor: false,
  conferenciaBeneficiarios: false,
} as const;

/**
 * Demais formulários públicos desativados sem exclusão de código ou dados:
 * - `conferenciaProfessores`: "Conferência antiga de horários dos professores" (/conferencia-professores)
 * - `pesquisaCampo`: "Pesquisas de campo" (/r/[token])
 */
export const FORMULARIOS_PUBLICOS = {
  ...FORMULARIOS_CONFERENCIA_ALUNOS,
  conferenciaProfessores: false,
  pesquisaCampo: false,
} as const;
