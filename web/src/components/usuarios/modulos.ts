export const MODULO_LABEL: Record<string, string> = {
  objetos: "Objetos",
  organizacoes: "Organizações",
  concedentes: "Concedentes",
  regioes: "Regiões",
  nucleos: "Núcleos",
  grupos: "Turmas / Grupos",
  turmas: "Turmas",
  faixas_etarias: "Faixas Etárias",
  inscricoes: "Inscrições",
  atividades: "Atividades",
  atividades_complementares: "Atividades Especiais",
  aulas: "Aulas / Sessões",
  beneficiarios: "Beneficiários",
  funcionarios: "Funcionários",
  funcoes: "Funções",
  coordenadores: "Coordenadores",
  equipamentos: "Equipamentos",
  estoque: "Estoque",
  supervisoes: "Supervisões",
  pendencias_gerais: "Pendências",
  relatorios: "Relatórios",
  pesquisas: "Pesquisas",
  configuracoes: "Configurações",
  usuarios: "Usuários",
  perfis: "Perfis de Acesso",
};

export const ACAO_LABEL: Record<string, string> = {
  visualizar: "Ver",
  listar: "Listar",
  criar: "Criar",
  editar: "Editar",
  excluir: "Excluir",
};

export function labelModulo(modulo: string): string {
  return MODULO_LABEL[modulo] ?? modulo.replace(/_/g, " ");
}
