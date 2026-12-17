// Tipos centrais do domínio Andorinha (dados mockados nesta etapa estática)

export type StatusUsuario = "ativo" | "inativo" | "bloqueado";

export type AcaoPermissao = "visualizar" | "criar" | "editar" | "excluir";

export type ModuloSistema =
  | "objetos"
  | "organizacoes"
  | "regioes"
  | "nucleos"
  | "turmas"
  | "inscricoes"
  | "atividades"
  | "beneficiarios"
  | "funcionarios"
  | "equipamentos"
  | "relatorios"
  | "configuracoes"
  | "usuarios";

export interface PermissaoModulo {
  modulo: ModuloSistema;
  acoes: AcaoPermissao[];
}

export interface Perfil {
  id: string;
  nome: string;
  descricao?: string;
  permissoes: PermissaoModulo[];
  criadoEm: string;
}

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  perfilId: string;
  objetoId?: string;
  status: StatusUsuario;
  fotoUrl?: string;
  criadoEm: string;
  ultimoAcesso?: string;
}

export type StatusFuncionario =
  | "ativo"
  | "contratado"
  | "voluntario"
  | "demitido"
  | "pendente"
  | "licenca_medica"
  | "licenca_maternidade"
  | "afastado_inss";

export type FuncaoFuncionario =
  | "Agente comunitário"
  | "Articulador social"
  | "Coordenador de núcleo"
  | "Coordenador de projeto"
  | "Coordenador de setor"
  | "Instrutor"
  | "Monitor"
  | "Fisioterapeuta"
  | "Técnico de Enfermagem";

export type AlocacaoFuncionario =
  | "Administração"
  | "Múlti. núcleos"
  | "Nenhum"
  | "Serviços gerais"
  | { nucleoId: string };

export interface DiaJornada {
  dia:
    | "Segunda"
    | "Terça"
    | "Quarta"
    | "Quinta"
    | "Sexta"
    | "Sábado"
    | "Domingo";
  trabalha: boolean;
  entrada?: string;
  saida?: string;
}

export interface Funcionario {
  id: string;
  matricula: string;
  nomeCompleto: string;
  fotoUrl?: string;
  professorResponsavel: boolean;
  cpfCnpj?: string;
  dataNascimento?: string;
  status: StatusFuncionario;
  dataAdmissao: string;
  dataDemissao?: string;
  funcao: FuncaoFuncionario;
  remuneracao?: string;
  nucleoId?: string;
  alocadoEm: string;
  observacao?: string;
  conselho?: "CREFITO" | "COREN";
  registroConselho?: string;
  jornada: DiaJornada[];
}

export interface Regiao {
  id: string;
  nome: string;
  descricao?: string;
  objetoId: string;
  totalNucleos?: number;
  criadoEm?: string;
  atualizadoEm?: string;
}

export interface Nucleo {
  id: string;
  identificacao: string;
  nomeLocal?: string;
  regiao?: string;
  regiaoId?: string;
  cep?: string;
  endereco?: string;
  numero?: string;
  cidade?: string;
  bairro?: string;
  complemento?: string;
  latitude?: number;
  longitude?: number;
  nomeResponsavel?: string;
  telefoneContato?: string;
  dataInicio: string;
  dataFechamento?: string;
  emFuncionamento: boolean;
  disponivelPreInscricao: boolean;
  totalBeneficiarios: number;
  beneficiariosAtivos: number;
  beneficiariosInativos: number;
}

export interface Grupo {
  id: string;
  nome: string;
  nucleoId: string;
  atividadeId: string;
  responsaveis: string[];
  horario: string;
  dias: string[];
  slots?: { dia: string; inicio: string; fim: string }[];
  vagasTotais: number;
  qtdBeneficiarios: number;
  exclusiva: boolean;
  statusInicial?: "aprovada" | "pendente" | "reservada";
  dataInicio: string;
  duracao: string;
}

export type Turma = Grupo;

export type TipoRecorrencia = "semanal" | "mensal_dia_fixo" | "mensal_dia_semana" | "pontual";
export type AjusteFimDeSemana = "manter" | "proximo_util" | "anterior_util";

export interface GrupoHorario {
  id: string;
  grupoId?: string | null;
  diaSemana?: number | null;
  horaInicio: string;
  horaFim: string;
  duracaoMinutos?: number;
  atividadeId?: string;
  responsavelId?: string;
  nucleoId?: string;
  tipoRecorrencia?: TipoRecorrencia;
  diaMes?: number | null;
  ordemSemanaMes?: number | null;
  ajusteFimDeSemana?: AjusteFimDeSemana;
  dataEspecifica?: string | null;
  gruposAdicionaisIds?: string[];
}

export type TurmaHorario = GrupoHorario;

export interface GrupoResponsavel {
  grupoId: string;
  responsavelId: string;
  principal?: boolean;
}

export type TurmaResponsavel = GrupoResponsavel;

export interface BeneficiarioGrupo {
  beneficiarioId: string;
  grupoId: string;
  dataMatricula?: string;
  status?: string;
}

export type BeneficiarioTurma = BeneficiarioGrupo;

export type CategoriaEquipamento =
  | "Esportivo"
  | "Escritório"
  | "Informática"
  | "Mobiliário"
  | "Vestuário"
  | "Outros";

export type ConservacaoEquipamento = "novo" | "bom" | "regular" | "ruim" | "inservivel";

export interface Equipamento {
  id: string;
  nome: string;
  categoria: CategoriaEquipamento;
  quantidade: number;
  conservacao: ConservacaoEquipamento;
  nucleoId?: string;
  objetoId?: string;
  notaFiscal?: string;
  dataAquisicao?: string;
  valorUnitario?: number;
  fotoUrl?: string;
  observacao?: string;
  criadoEm: string;
}

export type Turno = "manha" | "tarde" | "noite";

export interface PerguntaAtividade {
  id: string;
  pergunta: string;
  disponivelInscricao: boolean;
}

export interface Atividade {
  id: string;
  nome: string;
  disponivelPreInscricao: boolean;
  turnos: Turno[];
  idadeMinima?: number;
  idadeMaxima?: number;
  perguntas: PerguntaAtividade[];
  qtdTurmas: number;
  criadoEm: string;
}

export type TipoDuracao = "pontual" | "periodo";

export type StatusObjeto = "ativo" | "encerrado" | "planejado";

export interface ObjetoMeta {
  id: string;
  objetoId: string;
  entidadeId: string;
  titulo: string;
  unidade: string;
  valorEsperado: number;
}

export interface ObjetoCargoPrevisto {
  id: string;
  objetoId: string;
  cargoNome: string;
  funcaoId?: string;
  quantidadePrevista: number;
  remuneracaoMensal?: number;
  cargaHorariaSemanal?: string;
}

export interface Objeto {
  id: string;
  nome: string;
  descricao?: string;
  concedenteId?: string;
  organizacaoId?: string;
  termoDeFomento?: string;
  codigoObjeto?: string;
  codigoPrograma?: string;
  nomePrograma?: string;
  tipoDuracao: TipoDuracao;
  dataEvento?: string;
  dataInicio?: string;
  dataTermino?: string;
  status: StatusObjeto;
  termoGrupo?: string;
  termoSessao?: string;
  termoResponsavel?: string;
  termoParticipante?: string;
  metas?: ObjetoMeta[];
  cargosPrevistos?: ObjetoCargoPrevisto[];
  criadoEm: string;
}

export type TipoOrganizacao = "Instituto" | "ONG" | "Associação" | "Fundação" | "Outro";

export type StatusOrganizacao = "ativa" | "inativa";

export interface ObjetoResumoVinculado {
  id: string;
  nome: string;
  termoDeFomento?: string;
  status: string;
}

export interface Organizacao {
  id: string;
  nome: string;
  tipo: TipoOrganizacao;
  cnpj?: string;
  nomeResponsavel?: string;
  telefone?: string;
  email?: string;
  cep?: string;
  endereco?: string;
  cidade?: string;
  estado?: string;
  objetoId?: string;
  objetosVinculados?: ObjetoResumoVinculado[];
  status: StatusOrganizacao;
  criadoEm: string;
}

export type StatusBeneficiario = "pendente" | "ativo" | "inativo";

export type StatusInscricao =
  | "pendente"
  | "reservada"
  | "aprovada"
  | "recusada"
  | "expirada"
  | "cancelada";

export type TipoMatricula = "online" | "interna";

export interface VinculoGrupo {
  grupoId?: string;
  turmaId?: string; // alias retrocompatível
  status: "Ativo" | "Evadido";
  dataRegistro: string;
}

export type VinculoTurma = VinculoGrupo;

export interface PerguntaParQ {
  pergunta: string;
  resposta?: "Sim" | "Não";
}

export interface Anexo {
  id: string;
  descricao: string;
  arquivoUrl: string;
}

export type StatusPresenca = "presente" | "falta" | "falta_justificada";

export interface RegistroPresenca {
  id: string;
  grupoId?: string;
  turmaId?: string; // alias retrocompatível
  data: string; // ISO date "YYYY-MM-DD"
  beneficiarioId: string;
  status: StatusPresenca;
  observacao?: string;
  registradoPor?: string;
  criadoEm: string;
}

export type StatusPonto = "presente" | "falta" | "falta_justificada" | "folga" | "feriado";

export interface RegistroPonto {
  id: string;
  funcionarioId: string;
  data: string; // ISO date "YYYY-MM-DD"
  entradaReal?: string; // "HH:MM"
  saidaReal?: string;   // "HH:MM"
  status: StatusPonto;
  observacao?: string;
  criadoEm: string;
}

export interface ConfirmacaoAtividade {
  id: string;
  funcionarioId: string;
  grupoId?: string;
  turmaId?: string; // alias retrocompatível
  data: string; // ISO date "YYYY-MM-DD"
  fotoUrl?: string;
  observacao?: string;
  confirmadoEm: string;
}

export interface Beneficiario {
  id: string;
  matricula: string;
  fotoUrl?: string;
  nomeCompleto: string;
  nomeSocial?: string;
  dataNascimento: string;
  raca?: "Preta" | "Parda" | "Branca" | "Amarela" | "Indígena" | "Outras";
  sexo: "Masculino" | "Feminino" | "Não Informar";
  dataCadastro: string;
  pcd: boolean;
  tipoPcd?: string;
  nucleoId?: string;
  status: StatusBeneficiario;
  tipoMatricula: TipoMatricula;
  comorbidades?: string;
  nivelEscolaridade?: string;
  ocupacaoAtual?: string;
  situacaoMoradia?: string;
  beneficioSocioassistencial?: string;
  telefoneResidencial?: string;
  celular: string;
  celularWhatsapp?: "Não informado" | "Sim" | "Não";
  email?: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento?: string;
  bairro: string;
  cidade: string;
  estado: string;
  rg?: string;
  cpf?: string;
  numeroNis?: string;
  moraCom?: string;
  tamanhoUniforme?: string;
  uniformeEntregue?: boolean;
  nomeResponsavel?: string;
  emailResponsavel?: string;
  rgResponsavel?: string;
  cpfResponsavel?: string;
  celularResponsavel?: string;
  nomeMae?: string;
  nomePai?: string;
  orgaoExpedidor?: string;
  ufExpedidor?: string;
  pessoasEmCasa?: string;
  razoesInscricao?: string;
  observacoes?: string;
  anamneseDados?: Record<string, any>;
  grupos?: VinculoGrupo[];
  turmas: VinculoTurma[];
  parQ: PerguntaParQ[];
  atestadoMedicoUrl?: string;
  redeEnsino?: string;
  nomeEscola?: string;
  turno?: string;
  turnoEscolar?: string;
  segmentoEscolar?: string;
  serie?: string;
  turmaEscolar?: string;
  codigoAtleta?: string;
  anexos: Anexo[];
}

export * from "./types/execucaoAula";
