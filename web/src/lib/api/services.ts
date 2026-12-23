import { createServerClient } from '@supabase/ssr';
import { createClient as createBrowserClient } from '@/lib/supabase/client';
import type { Database } from '@/lib/supabase/types';
import type { StatusInscricao, StatusPonto, ExecucaoSessaoApi, ExecucaoAulaApi, BeneficiarioPresencaApi } from '@/lib/types';
import { getDataHojeBrasil, getHoraAgoraBrasil } from '@/lib/dateUtils';
import { fetchAllInBatches } from '@/lib/supabase/fetchBatches';
export type { ExecucaoSessaoApi, ExecucaoAulaApi, BeneficiarioPresencaApi };

async function getSupabase() {
  if (typeof window === 'undefined') {
    try {
      const cookieStore = await require('next/headers').cookies();
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !key) throw new Error('Variáveis NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY ausentes.');
      return createServerClient<Database>(url, key, {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll() {},
        },
      });
    } catch (e) {
      console.error('[getSupabase SSR Error]', e);
      return createBrowserClient();
    }
  }
  return createBrowserClient();
}

function createClient() {
  return createBrowserClient();
}

export interface Paginated<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

export type QP = Record<string, string | number | boolean | string[] | undefined>;

export interface DashboardObjetoResumo {
  id: string;
  status?: string;
  tipoDuracao?: string;
  dataInicio?: string;
  dataTermino?: string;
  dataEvento?: string;
  organizacaoId?: string;
}

export interface DashboardResumo {
  beneficiariosAtivos: number;
  beneficiariosSemTurma: number;
  totalBeneficiarios: number;
  nucleosAtivos: number;
  totalNucleos: number;
  totalObjetos: number;
  objetosVigentes: number;
  totalOrganizacoes: number;
  organizacoesAtivas: number;
  funcionariosAtivos: number;
  funcionariosLicenca: number;
  totalTurmas: number;
  totalVagas: number;
  totalOcupadas: number;
  vagasLivres: number;
  ocupacaoGlobal: number;
  totalModalidades: number;
  topNucleos: { id: string; identificacao: string; beneficiariosAtivos: number }[];
  distribuicaoPorModalidade: { id: string; nome: string; total: number }[];
  recentes: { id: string; nomeCompleto: string; nucleo?: string; nucleoId?: string; status: string; dataCadastro: string }[];
  // Dados granulares para filtragem por núcleo
  turmasPorNucleo?: Record<string, { total: number; vagas: number; ocupadas: number }>;
  beneficiariosPorNucleo?: Record<string, { ativos: number; semTurma: number; total: number }>;
  beneficiariosSemNucleo?: { ativos: number; semTurma: number; total: number };
  funcionariosPorNucleo?: Record<string, { ativos: number; licenca: number }>;
  funcionariosSemNucleo?: { ativos: number; licenca: number };
  matriculasPorTurma?: Record<string, number>;
  objetosResumo?: DashboardObjetoResumo[];
  mapaNucleos?: Array<{
    id: string;
    identificacao: string;
    nomeLocal?: string;
    cep?: string;
    endereco?: string;
    numero?: string;
    bairro?: string;
    cidade?: string;
    estado?: string;
    complemento?: string;
    latitude?: number;
    longitude?: number;
    emFuncionamento: boolean;
    organizacaoId: string;
    organizacaoNome?: string;
    totalVagas: number;
    totalMatriculados: number;
    vagasLivres: number;
    taxaOcupacao: number;
    atividadeIds?: string[];
  }>;
  nucleosDetalhados?: Array<{
    id: string;
    identificacao: string;
    cidade?: string;
    organizacaoId: string;
    organizacao?: {
      id: string;
      nome: string;
      estado?: string;
      cidade?: string;
    };
  }>;
  organizacoes?: Array<{
    id: string;
    nome: string;
    estado?: string;
    status?: string;
    objetoId?: string;
  }>;
}

function paginar(page?: number, limit?: number) {
  const p = page && page > 0 ? page : 1;
  const l = limit && limit > 0 ? limit : 15;
  const from = (p - 1) * l;
  const to = from + l - 1;
  return { page: p, limit: l, from, to };
}

function num(v: unknown): number | undefined {
  const n = Number(v);
  return v !== undefined && v !== '' && !Number.isNaN(n) ? n : undefined;
}

function bool(v: unknown): boolean | undefined {
  if (v === undefined || v === '') return undefined;
  return v === true || v === 'true';
}

function uuidOrNull(v: unknown): string | null {
  if (typeof v === 'string' && v.trim() !== '') return v.trim();
  return null;
}

// ── Tipos ─────────────────────────────────────────────────────────────────

export interface ObjetoCargoPrevistoApi {
  id: string;
  objetoId: string;
  cargoNome: string;
  funcaoId?: string;
  quantidadePrevista: number;
  remuneracaoMensal?: number;
  cargaHorariaSemanal?: string;
}

export interface ObjetoMetaApi {
  id: string;
  objetoId: string;
  entidadeId: string;
  titulo: string;
  unidade: string;
  valorEsperado: number;
}

export interface ObjetoApi {
  id: string;
  nome: string;
  descricao?: string;
  termoDeFomento?: string;
  codigoObjeto?: string;
  codigoPrograma?: string;
  nomePrograma?: string;
  tipoDuracao: 'pontual' | 'periodo';
  dataEvento?: string;
  dataInicio?: string;
  dataTermino?: string;
  status: string;
  termoGrupo?: string;
  termoSessao?: string;
  termoResponsavel?: string;
  termoParticipante?: string;
  concedenteId?: string;
  concedente?: {
    id: string;
    nome: string;
    cnpj?: string;
    esfera?: string;
    cidade?: string;
    estado?: string;
    responsavelNome?: string;
    responsavelCargo?: string;
  };
  organizacaoId?: string;
  organizacao?: {
    id: string;
    nome: string;
    cnpj?: string;
    tipo?: string;
  };
  modalidadeParceria?: 'termo_colaboracao' | 'termo_fomento' | 'acordo_cooperacao';
  numeroProcessoAdm?: string;
  editalNumero?: string;
  contaBancariaBanco?: string;
  contaBancariaAgencia?: string;
  contaBancariaConta?: string;
  metaBeneficiarios: number;
  metaNucleos: number;
  metaAulasAno: number;
  metaFrequenciaMinima: number;
  metaVulnerabilidadeMinima: number;
  metaEventosAno: number;
  metaReunioesAno: number;
  cargosPrevistos?: ObjetoCargoPrevistoApi[];
  metas?: ObjetoMetaApi[];
  criadoEm: string;
}

export interface OrganizacaoApi {
  id: string;
  nome: string;
  tipo: string;
  cnpj?: string;
  nomeResponsavel?: string;
  telefone?: string;
  email?: string;
  cep?: string;
  endereco?: string;
  cidade?: string;
  estado?: string;
  objetoId?: string;
  objetosVinculados?: {
    id: string;
    nome: string;
    termoDeFomento?: string;
    status: string;
  }[];
  status: string;
  criadoEm: string;
}

export interface RegiaoApi {
  id: string;
  nome: string;
  descricao?: string;
  objetoId: string;
  objeto?: {
    id: string;
    nome: string;
  };
  totalNucleos?: number;
  nucleos?: {
    id: string;
    identificacao: string;
  }[];
  criadoEm?: string;
  atualizadoEm?: string;
}

export interface NucleoApi {
  id: string;
  identificacao: string;
  nomeLocal?: string;
  regiao?: string;
  regiaoId?: string;
  regiaoNome?: string;
  regiaoObj?: {
    id: string;
    nome: string;
  };
  cep?: string;
  endereco?: string;
  numero?: string;
  cidade?: string;
  estado?: string;
  bairro?: string;
  complemento?: string;
  latitude?: number;
  longitude?: number;
  nomeResponsavel?: string;
  telefoneContato?: string;
  organizacaoId: string;
  organizacao?: {
    id: string;
    nome: string;
    objetoId?: string;
    estado?: string;
    cidade?: string;
  };
  dataInicio: string;
  dataFechamento?: string;
  emFuncionamento: boolean;
  disponivelPreInscricao: boolean;
  tipoRestricaoChamada?: 'data' | 'horario';
  permitirChamadaRetroativa?: boolean;
  toleranciaInicioMinutos?: number;
  toleranciaFimMinutos?: number;
  diasLimiteRetroativo?: number;
  exibirCardAguardandoTurma?: boolean;
  atividadeIds?: string[];
  criadoEm: string;
}

export interface NucleoIndicadoresCampo {
  totalSupervisoes: number;
  ultimaSupervisaoData?: string;
  ultimaSupervisaoStatus?: string;
  ultimaAvaliacaoGeral?: string;
  pendenciasAbertas: number;
  pendenciasCriticas: number;
}

export interface NucleoResumoMeta {
  id: string;
  nome: string;
  nomeLocal?: string;
  cidade?: string;
  estado?: string;
  totalBanco: number;
  totalEmTurma: number;
  totalPendentes: number;
  totalVagas: number;
  meta: number;
  percentual: number;
  statusMeta: 'atingida' | 'em_andamento' | 'zerado';
  emFuncionamento: boolean;
}

export interface NucleosResumoResultado {
  nucleos: NucleoResumoMeta[];
  totalAlunos: number;
  totalEmTurma: number;
  totalPendentes: number;
  totalVagas: number;
  totalMeta: number;
  nucleosComMetaAtingida: number;
}

export interface AtividadeApi {
  id: string;
  nome: string;
  descricao?: string;
  disponivelPreInscricao: boolean;
  usoInterno: boolean;
  tipoAprovacao: 'automatica' | 'manual';
  turnos: string[];
  idadeMinima?: number;
  idadeMaxima?: number;
  perguntas: { id: string; pergunta: string; disponivelInscricao: boolean }[];
  nucleoId: string;
  criadoEm: string;
  termoGrupo?: string;
  termoSessao?: string;
  termoResponsavel?: string;
  termoParticipante?: string;
}

export interface AtividadeVinculosResumo {
  nucleosCount: number;
  turmasCount: number;
  beneficiariosCount: number;
}

export interface AtividadeDetalhesVinculos {
  nucleos: { id: string; nome: string; cidade?: string; estado?: string }[];
  turmas: { id: string; nome: string; nucleoId: string; nucleoNome?: string; vagasTotais: number }[];
  beneficiariosCount: number;
}

export type TipoRecorrencia = "semanal" | "mensal_dia_fixo" | "mensal_dia_semana" | "pontual";
export type AjusteFimDeSemana = "manter" | "proximo_util" | "anterior_util";

export interface HorarioTurmaApi {
  id?: string;
  dia: string;
  diaSemana?: number;
  dia_semana?: number;
  inicio: number;
  fim: number;
  horaInicio?: string;
  horaFim?: string;
  duracaoHoras?: number;
  duracaoMinutos?: number;
  grupoId?: string | null;
  grupoNome?: string;
  turmaId?: string | null;
  turmaNome?: string;
  nucleoId?: string;
  nucleoNome?: string;
  atividadeId?: string;
  atividadeNome?: string;
  atividade?: AtividadeApi;
  responsavelId?: string;
  responsavelNome?: string;
  isControleInterno?: boolean;
  tipoRecorrencia?: TipoRecorrencia;
  diaMes?: number;
  ordemSemanaMes?: number;
  ajusteFimDeSemana?: AjusteFimDeSemana;
  dataEspecifica?: string;
  gruposAdicionaisIds?: string[];
  gruposAdicionaisNomes?: string[];
}

export type BlocoHorarioApi = HorarioTurmaApi;

export interface TurmaApi {
  id: string;
  nome: string;
  tipo: "regular" | "operacional";
  identificador?: string | null;
  nucleoId: string;
  atividadeId?: string;
  idadeMinima?: number;
  idadeMaxima?: number;
  faixaEtariaId?: string | null;
  faixaEtaria?: { id: string; nome: string; sigla: string; idadeMinima: number; idadeMaxima: number };
  categoriaId?: string | null;
  categoria?: { id: string; nome: string; sigla: string; idadeMinima: number; idadeMaxima: number };
  responsaveis: string[];
  responsaveisNomes?: string[];
  vagasTotais: number;
  vagasOcupadas: number;
  vagasLivres: number;
  permitirFilaEspera?: boolean;
  exclusiva: boolean;
  statusInicial?: "aprovada" | "pendente" | "reservada";
  dataInicio?: string;
  dataFim?: string;
  criadoEm: string;
  nucleo?: NucleoApi;
  atividade?: AtividadeApi;
  slots?: HorarioTurmaApi[];
}

export type GrupoApi = TurmaApi;

export interface BeneficiarioApi {
  id: string;
  matricula: string;
  nomeCompleto: string;
  nomeSocial?: string;
  dataNascimento: string;
  sexo: string;
  dataCadastro: string;
  pcd: boolean;
  tipoPcd?: string;
  nucleoId?: string;
  nucleoNome?: string;
  status: string;
  tipoMatricula: string;
  celular: string;
  cep?: string;
  logradouro?: string;
  numero?: string;
  bairro?: string;
  cidade?: string;
  estado?: string;
  cpf?: string;
  fotoUrl?: string;
  criadoEm: string;
  nomeMae?: string;
  nomePai?: string;
  nomeResponsavel?: string;
  cpfResponsavel?: string;
  rgResponsavel?: string;
  celularResponsavel?: string;
  emailResponsavel?: string;
  moraCom?: string;
  tamanhoUniforme?: string;
  uniformeEntregue?: boolean;
  redeEnsino?: string;
  nomeEscola?: string;
  turnoEscolar?: string;
  segmentoEscolar?: string;
  serie?: string;
  turmaEscolar?: string;
  codigoAtleta?: string;
  comorbidades?: string;
  nivelEscolaridade?: string;
  ocupacaoAtual?: string;
  situacaoMoradia?: string;
  beneficioSocioassistencial?: string;
  telefoneResidencial?: string;
  pessoasEmCasa?: string;
  razoesInscricao?: string;
  observacoes?: string;
  complemento?: string;
  rg?: string;
  orgaoExpedidor?: string;
  ufExpedidor?: string;
  numeroNis?: string;
  raca?: string;
  email?: string;
  anamneseDados?: Record<string, any>;
  gruposInfo?: Array<{
    grupoId?: string;
    turmaId?: string;
    grupoNome?: string;
    turmaNome?: string;
    nucleoId?: string;
    nucleoNome?: string;
    atividadeId?: string;
    atividadeNome?: string;
  }>;
  turmasInfo?: Array<{
    grupoId?: string;
    turmaId?: string;
    grupoNome?: string;
    turmaNome?: string;
    nucleoId?: string;
    nucleoNome?: string;
    atividadeId?: string;
    atividadeNome?: string;
  }>;
}

export interface FuncionarioApi {
  id: string;
  matricula: string;
  nomeCompleto: string;
  cpf?: string;
  cpfCnpj?: string;
  celular?: string;
  email?: string;
  dataNascimento?: string;
  remuneracao?: string;
  conselho?: string;
  registroConselho?: string;
  observacao?: string;
  jornada?: any[];
  fotoUrl?: string;
  status: string;
  funcao?: string;
  funcaoId?: string;
  professorResponsavel: boolean;
  dataAdmissao?: string;
  dataDemissao?: string;
  nucleoId?: string;
  nucleoNome?: string;
  alocadoEm?: string;
  criadoEm: string;
}


export interface EquipamentoApi {
  id: string;
  nome: string;
  categoria?: string;
  quantidade: number;
  conservacao: string;
  nucleoId?: string;
  nucleoNome?: string;
  objetoId?: string;
  objetoNome?: string;
  notaFiscal?: string;
  dataAquisicao?: string;
  valorUnitario?: number;
  fotoUrl?: string;
  observacao?: string;
  criadoEm: string;
}

export interface InscricaoApi {
  id: string;
  turmaId?: string;
  grupoId?: string;
  nucleoId?: string;
  nucleoNome?: string;
  nucleo?: NucleoApi;
  beneficiarioId: string;
  status: string;
  origem: string;
  observacoes?: string;
  criadoEm: string;
  turma?: TurmaApi;
  grupo?: TurmaApi;
  beneficiario?: BeneficiarioApi;
}

export interface UsuarioApi {
  id: string;
  email: string;
  nomeCompleto: string;
  tipo: string;
  isProfessor?: boolean;
  ativo: boolean;
  perfilId: string;
  entidadeId?: string;
  objetoId?: string;
  criadoEm: string;
}

export interface PerfilApi {
  id: string;
  nome: string;
  descricao?: string;
  isSistema: boolean;
  permissoes: { modulo: string; acoes: string[] }[];
  criadoEm: string;
}

export interface ConfiguracaoApi {
  id: string;
  chave: string;
  valor: unknown;
}

// ── Mapeadores DB → Api ──────────────────────────────────────────────────

function mapObjeto(r: any): ObjetoApi {
  return {
    id: r.id,
    nome: r.nome,
    descricao: r.descricao ?? undefined,
    termoDeFomento: r.termo_de_fomento ?? undefined,
    codigoObjeto: r.codigo_objeto ?? undefined,
    codigoPrograma: r.codigo_programa ?? undefined,
    nomePrograma: r.nome_programa ?? undefined,
    tipoDuracao: r.tipo_duracao,
    dataEvento: r.data_evento ?? undefined,
    dataInicio: r.data_inicio ?? undefined,
    dataTermino: r.data_termino ?? undefined,
    status: r.status,
    concedenteId: r.concedente_id ?? undefined,
    concedente: r.concedentes ? {
      id: r.concedentes.id,
      nome: r.concedentes.nome,
      cnpj: r.concedentes.cnpj ?? undefined,
      esfera: r.concedentes.esfera ?? undefined,
      cidade: r.concedentes.cidade ?? undefined,
      estado: r.concedentes.estado ?? undefined,
      responsavelNome: r.concedentes.responsavel_nome ?? undefined,
      responsavelCargo: r.concedentes.responsavel_cargo ?? undefined,
    } : undefined,
    organizacaoId: r.organizacao_id ?? undefined,
    organizacao: r.organizacoes ? {
      id: r.organizacoes.id,
      nome: r.organizacoes.nome,
      cnpj: r.organizacoes.cnpj ?? undefined,
      tipo: r.organizacoes.tipo ?? undefined,
    } : undefined,
    modalidadeParceria: r.modalidade_parceria ?? undefined,
    numeroProcessoAdm: r.numero_processo_adm ?? undefined,
    editalNumero: r.edital_numero ?? undefined,
    contaBancariaBanco: r.conta_bancaria_banco ?? undefined,
    contaBancariaAgencia: r.conta_bancaria_agencia ?? undefined,
    contaBancariaConta: r.conta_bancaria_conta ?? undefined,
    metaBeneficiarios: r.meta_beneficiarios ?? 0,
    metaNucleos: r.meta_nucleos ?? 0,
    metaAulasAno: r.meta_aulas_ano ?? 0,
    metaFrequenciaMinima: Number(r.meta_frequencia_minima ?? 75),
    metaVulnerabilidadeMinima: Number(r.meta_vulnerabilidade_minima ?? 70),
    metaEventosAno: r.meta_eventos_ano ?? 0,
    metaReunioesAno: r.meta_reunioes_ano ?? 0,
    cargosPrevistos: Array.isArray(r.objeto_cargos_previstos) ? r.objeto_cargos_previstos.map((c: any) => ({
      id: c.id,
      objetoId: c.objeto_id,
      cargoNome: c.cargo_nome,
      funcaoId: c.funcao_id ?? undefined,
      quantidadePrevista: c.quantidade_prevista,
      remuneracaoMensal: c.remuneracao_mensal ? Number(c.remuneracao_mensal) : undefined,
      cargaHorariaSemanal: c.carga_horaria_semanal ?? undefined,
    })) : undefined,
    metas: Array.isArray(r.objeto_metas) ? r.objeto_metas.map((m: any) => ({
      id: m.id,
      objetoId: m.objeto_id,
      entidadeId: m.entidade_id,
      titulo: m.titulo,
      unidade: m.unidade,
      valorEsperado: Number(m.valor_esperado ?? 0),
    })) : undefined,
    termoGrupo: r.termo_grupo ?? undefined,
    termoSessao: r.termo_sessao ?? undefined,
    termoResponsavel: r.termo_responsavel ?? undefined,
    termoParticipante: r.termo_participante ?? undefined,
    criadoEm: r.created_at,
  };
}

function mapOrganizacao(r: any): OrganizacaoApi {
  const objetosVinculados = Array.isArray(r.objetos)
    ? r.objetos.map((ob: any) => ({
        id: ob.id,
        nome: ob.nome,
        termoDeFomento: ob.termo_de_fomento ?? undefined,
        status: ob.status,
      }))
    : undefined;

  return {
    id: r.id, nome: r.nome, tipo: r.tipo, cnpj: r.cnpj ?? undefined,
    nomeResponsavel: r.nome_responsavel ?? undefined, telefone: r.telefone ?? undefined,
    email: r.email ?? undefined, cep: r.cep ?? undefined, endereco: r.endereco ?? undefined,
    cidade: r.cidade ?? undefined, estado: r.estado ?? undefined,
    objetoId: r.objeto_id ?? undefined,
    objetosVinculados,
    status: r.status, criadoEm: r.created_at,
  };
}

function mapNucleo(r: any): NucleoApi {
  const regiaoObj = r.regioes ? { id: r.regioes.id, nome: r.regioes.nome } : undefined;
  return {
    id: r.id, identificacao: r.identificacao, nomeLocal: r.nome_local ?? undefined,
    regiao: r.regioes?.nome ?? r.regiao ?? undefined,
    regiaoId: r.regiao_id ?? undefined,
    regiaoNome: r.regioes?.nome ?? r.regiao ?? undefined,
    regiaoObj,
    cep: r.cep ?? undefined, endereco: r.endereco ?? undefined,
    numero: r.numero ?? undefined, cidade: r.cidade ?? undefined, estado: r.estado ?? undefined, bairro: r.bairro ?? undefined,
    complemento: r.complemento ?? undefined, latitude: r.latitude ?? undefined,
    longitude: r.longitude ?? undefined, nomeResponsavel: r.nome_responsavel ?? undefined,
    telefoneContato: r.telefone_contato ?? undefined, organizacaoId: r.organizacao_id,
    organizacao: r.organizacoes ? {
      id: r.organizacoes.id,
      nome: r.organizacoes.nome,
      objetoId: r.organizacoes.objeto_id ?? undefined,
      estado: r.organizacoes.estado ?? undefined,
      cidade: r.organizacoes.cidade ?? undefined,
    } : undefined,
    dataInicio: r.data_inicio, dataFechamento: r.data_fechamento ?? undefined,
    emFuncionamento: r.em_funcionamento, disponivelPreInscricao: r.disponivel_pre_inscricao,
    tipoRestricaoChamada: (r.tipo_restricao_chamada as 'data' | 'horario') ?? 'data',
    permitirChamadaRetroativa: r.permitir_chamada_retroativa ?? undefined,
    toleranciaInicioMinutos: r.tolerancia_inicio_minutos ?? undefined,
    toleranciaFimMinutos: r.tolerancia_fim_minutos ?? undefined,
    diasLimiteRetroativo: r.dias_limite_retroativo ?? undefined,
    exibirCardAguardandoTurma: r.exibir_card_aguardando_turma ?? false,
    atividadeIds: r.nucleo_atividades ? r.nucleo_atividades.map((na: any) => na.atividade_id) : undefined,
    criadoEm: r.created_at,
  };
}

function mapAtividade(r: any): AtividadeApi {
  return {
    id: r.id,    nome: r.nome,
    descricao: r.descricao ?? undefined,
    disponivelPreInscricao: r.disponivel_pre_inscricao,
    usoInterno: r.uso_interno ?? !r.disponivel_pre_inscricao,
    tipoAprovacao: r.tipo_aprovacao,
    turnos: (r.atividade_turnos ?? []).map((t: any) => t.nome),
    idadeMinima: r.idade_minima ?? undefined, idadeMaxima: r.idade_maxima ?? undefined,
    perguntas: (r.atividade_perguntas ?? []).map((p: any) => ({
      id: p.id, pergunta: p.enunciado, disponivelInscricao: p.disponivel_inscricao,
    })),
    nucleoId: r.nucleo_id, criadoEm: r.created_at,
    termoGrupo: r.termo_grupo || 'Turma',
    termoSessao: r.termo_sessao || 'Treino',
    termoResponsavel: r.termo_responsavel || 'Professor',
    termoParticipante: r.termo_participante || 'Aluno',
  };
}

const DIA_KEY_MAP: Record<number, string> = {
  0: 'Dom', 1: 'Seg', 2: 'Ter', 3: 'Qua', 4: 'Qui', 5: 'Sex', 6: 'Sáb'
};

function mapGrupoHorarioSlot(th: any, fallbackGroup?: any): HorarioTurmaApi {
  const inicioHour = parseInt(String(th.hora_inicio || '').split(':')[0], 10);
  const fimHour = parseInt(String(th.hora_fim || '').split(':')[0], 10);
  const duracaoHoras = (!isNaN(fimHour) && !isNaN(inicioHour) && fimHour > inicioHour) ? (fimHour - inicioHour) : 1;
  return {
    id: th.id,
    dia: th.dia_semana != null ? (DIA_KEY_MAP[th.dia_semana] || 'Seg') : 'Seg',
    diaSemana: th.dia_semana ?? undefined,
    dia_semana: th.dia_semana ?? undefined,
    inicio: isNaN(inicioHour) ? 8 : inicioHour,
    fim: isNaN(fimHour) ? 10 : fimHour,
    horaInicio: th.hora_inicio || undefined,
    horaFim: th.hora_fim || undefined,
    duracaoHoras,
    duracaoMinutos: duracaoHoras * 60,
    grupoId: th.grupo_id || fallbackGroup?.id || undefined,
    grupoNome: th.grupos?.nome || fallbackGroup?.nome || undefined,
    turmaId: th.grupo_id || fallbackGroup?.id || undefined,
    turmaNome: th.grupos?.nome || fallbackGroup?.nome || undefined,
    nucleoId: th.nucleo_id || fallbackGroup?.nucleo_id || undefined,
    nucleoNome: th.nucleos?.identificacao || fallbackGroup?.nucleos?.identificacao || undefined,
    atividadeId: th.atividade_id || fallbackGroup?.atividade_id || undefined,
    atividadeNome: th.atividades?.nome || fallbackGroup?.atividades?.nome || undefined,
    atividade: th.atividades ? mapAtividade(th.atividades) : undefined,
    responsavelId: th.responsavel_id || undefined,
    responsavelNome: th.funcionarios?.nome_completo || undefined,
    tipoRecorrencia: (th.tipo_recorrencia as TipoRecorrencia) || 'semanal',
    diaMes: th.dia_mes ?? undefined,
    ordemSemanaMes: th.ordem_semana_mes ?? undefined,
    ajusteFimDeSemana: (th.ajuste_fim_de_semana as AjusteFimDeSemana) || 'manter',
    dataEspecifica: th.data_especifica || undefined,
    gruposAdicionaisIds: Array.isArray(th.grupos_adicionais_ids) ? th.grupos_adicionais_ids : [],
  };
}

function mapTurma(r: any): TurmaApi {
  const horarios = r.grupo_horarios ?? r.turma_horarios ?? [];
  const slots = horarios.map((th: any) => mapGrupoHorarioSlot(th, r));

  const vagasTotais = r.vagas_totais ?? 0;
  const vagasOcupadas = typeof r._vagasOcupadas === 'number' ? r._vagasOcupadas : 0;

  const faixaRaw = r.faixas_etarias || r.categoria_turmas;
  const faixaEtariaObj = faixaRaw ? {
    id: faixaRaw.id,
    nome: faixaRaw.nome,
    sigla: faixaRaw.sigla,
    idadeMinima: faixaRaw.idade_minima,
    idadeMaxima: faixaRaw.idade_maxima,
  } : undefined;

  const faixaEtariaId = r.faixa_etaria_id ?? r.categoria_id ?? null;
  const idadeMinima = r.idade_minima != null ? Number(r.idade_minima) : faixaRaw?.idade_minima != null ? Number(faixaRaw.idade_minima) : undefined;
  const idadeMaxima = r.idade_maxima != null ? Number(r.idade_maxima) : faixaRaw?.idade_maxima != null ? Number(faixaRaw.idade_maxima) : undefined;

  const responsaveisList = r.grupo_responsaveis ?? r.turma_responsaveis ?? [];

  return {
    id: r.id,
    nome: r.nome,
    tipo: (r.tipo as 'regular' | 'operacional') ?? 'regular',
    identificador: r.identificador ?? null,
    nucleoId: r.nucleo_id,
    atividadeId: r.atividade_id,
    idadeMinima,
    idadeMaxima,
    faixaEtariaId,
    faixaEtaria: faixaEtariaObj,
    categoriaId: faixaEtariaId,
    categoria: faixaEtariaObj,
    responsaveis: responsaveisList.map((tr: any) => tr.funcionario_id || tr.responsavel_id),
    responsaveisNomes: responsaveisList.map((tr: any) => tr.funcionarios?.nome_completo).filter(Boolean),
    vagasTotais,
    vagasOcupadas,
    vagasLivres: Math.max(0, vagasTotais - vagasOcupadas),
    permitirFilaEspera: r.permitir_fila_espera ?? true,
    exclusiva: r.exclusiva,
    statusInicial: r.status_inicial ?? 'aprovada',
    dataInicio: r.data_inicio ?? undefined,
    dataFim: r.data_fim ?? undefined,
    criadoEm: r.created_at,
    nucleo: r.nucleos ? mapNucleo(r.nucleos) : undefined,
    atividade: r.atividades ? mapAtividade(r.atividades) : undefined,
    slots,
  };
}

function parseSexoDisplay(s: string | null | undefined): string {
  if (s === 'M') return 'Masculino';
  if (s === 'F') return 'Feminino';
  if (s === 'O') return 'Outro';
  if (s === 'N') return 'Não Informar';
  return s || 'Masculino';
}

function mapBeneficiario(r: any): BeneficiarioApi {
  const vinculosRaw = r.beneficiario_grupos ?? r.beneficiario_turmas ?? [];
  const vinculosList = vinculosRaw.filter((bt: any) => {
    if (bt?.deleted_at) return false;
    if (bt?.status && bt.status !== 'ativo') return false;
    const grupo = bt.grupos || bt.turmas;
    if (grupo?.deleted_at) return false;
    return true;
  });
  const turmasInfo = vinculosList.map((bt: any) => {
    const t = bt.grupos || bt.turmas;
    return {
      turmaId: t?.id,
      turmaNome: t?.nome,
      grupoId: t?.id,
      grupoNome: t?.nome,
      nucleoId: t?.nucleo_id || r.nucleo_id,
      nucleoNome: t?.nucleos?.identificacao || r.nucleos?.identificacao,
      atividadeId: t?.atividade_id,
      atividadeNome: t?.atividades?.nome,
    };
  }).filter((vt: any) => vt.turmaNome || vt.grupoNome || vt.nucleoNome || vt.atividadeNome);

  return {
    id: r.id, matricula: r.matricula, nomeCompleto: r.nome_completo,
    nomeSocial: r.nome_social ?? undefined, dataNascimento: r.data_nascimento,
    sexo: parseSexoDisplay(r.sexo), dataCadastro: r.data_cadastro, pcd: r.pcd, tipoPcd: r.tipo_pcd ?? undefined,
    nucleoId: r.nucleo_id ?? undefined,
    nucleoNome: r.nucleos?.identificacao ?? undefined,
    status: r.status, tipoMatricula: r.tipo_matricula,
    celular: r.celular, cep: r.cep ?? undefined, logradouro: r.logradouro ?? undefined,
    numero: r.numero ?? undefined, bairro: r.bairro ?? undefined, cidade: r.cidade ?? undefined,
    estado: r.estado ?? undefined, cpf: r.cpf ?? undefined, fotoUrl: r.foto_url ?? undefined,
    criadoEm: r.created_at,
    nomeMae: r.nome_mae ?? undefined,
    nomePai: r.nome_pai ?? undefined,
    nomeResponsavel: r.nome_responsavel ?? undefined,
    cpfResponsavel: r.cpf_responsavel ?? undefined,
    rgResponsavel: r.rg_responsavel ?? undefined,
    celularResponsavel: r.celular_responsavel ?? undefined,
    emailResponsavel: r.email_responsavel ?? undefined,
    moraCom: r.mora_com ?? undefined,
    tamanhoUniforme: r.tamanho_uniforme ?? undefined,
    uniformeEntregue: r.uniforme_entregue ?? false,
    redeEnsino: r.rede_ensino ?? undefined,
    nomeEscola: r.nome_escola ?? undefined,
    turnoEscolar: r.turno_escolar ?? undefined,
    segmentoEscolar: r.segmento_escolar ?? undefined,
    serie: r.serie ?? undefined,
    turmaEscolar: r.turma_escolar ?? undefined,
    codigoAtleta: r.codigo_atleta ?? undefined,
    comorbidades: r.comorbidades ?? undefined,
    nivelEscolaridade: r.nivel_escolaridade ?? undefined,
    ocupacaoAtual: r.ocupacao_atual ?? undefined,
    situacaoMoradia: r.situacao_moradia ?? undefined,
    beneficioSocioassistencial: r.beneficio_socioassistencial ?? undefined,
    telefoneResidencial: r.telefone_residencial ?? undefined,
    pessoasEmCasa: r.pessoas_em_casa ?? undefined,
    razoesInscricao: r.razoes_inscricao ?? undefined,
    observacoes: r.observacoes ?? undefined,
    complemento: r.complemento ?? undefined,
    rg: r.rg ?? undefined,
    orgaoExpedidor: r.orgao_expedidor ?? undefined,
    ufExpedidor: r.uf_expedidor ?? undefined,
    numeroNis: r.numero_nis ?? undefined,
    raca: r.raca ?? undefined,
    email: r.email ?? undefined,
    anamneseDados: r.anamnese_dados ?? undefined,
    turmasInfo: turmasInfo.length > 0 ? turmasInfo : undefined,
  };
}

function mapFuncionario(r: any): FuncionarioApi {
  return {
    id: r.id, matricula: r.matricula, nomeCompleto: r.nome_completo,
    cpf: r.cpf ?? undefined, cpfCnpj: r.cpf_cnpj ?? undefined,
    celular: r.celular ?? undefined, email: r.email ?? undefined,
    dataNascimento: r.data_nascimento ?? undefined,
    remuneracao: r.remuneracao ?? undefined,
    conselho: r.conselho ?? undefined,
    registroConselho: r.registro_conselho ?? undefined,
    observacao: r.observacao ?? undefined,
    jornada: r.jornada ?? [],
    fotoUrl: r.foto_url ?? undefined,
    status: r.status,
    funcao: r.funcoes?.nome ?? r.funcao ?? undefined,
    funcaoId: r.funcao_id ?? undefined,
    professorResponsavel: r.professor_responsavel,
    dataAdmissao: r.data_admissao ?? undefined,
    dataDemissao: r.data_demissao ?? undefined,
    nucleoId: r.nucleo_id ?? undefined,
    nucleoNome: r.nucleo?.identificacao ?? r.nucleo?.nome_local ?? undefined,
    alocadoEm: r.alocado_em ?? undefined,
    criadoEm: r.created_at,
  };
}


function mapEquipamento(r: any): EquipamentoApi {
  return {
    id: r.id,
    nome: r.nome,
    categoria: r.categoria ?? undefined,
    quantidade: r.quantidade,
    conservacao: r.conservacao,
    nucleoId: r.nucleo_id ?? undefined,
    nucleoNome: r.nucleo?.identificacao ?? r.nucleo?.nome_local ?? undefined,
    objetoId: r.objeto_id ?? undefined,
    objetoNome: r.objeto?.nome ?? undefined,
    notaFiscal: r.nota_fiscal ?? undefined,
    dataAquisicao: r.data_aquisicao ?? undefined,
    valorUnitario: r.valor_unitario ?? undefined,
    fotoUrl: r.fotos_keys ?? undefined,
    observacao: r.observacao ?? undefined,
    criadoEm: r.created_at,
  };
}

function mapInscricao(r: any): InscricaoApi {
  const grupoData = r.grupos || r.turmas;
  const gid = (r.grupo_id || r.turma_id || undefined) as string | undefined;
  const nucleoRaw = r.nucleo || grupoData?.nucleos;
  const nucleoObj = nucleoRaw ? mapNucleo(nucleoRaw) : undefined;
  const nid = (r.nucleo_id || grupoData?.nucleo_id || nucleoObj?.id || undefined) as string | undefined;
  const nucleoNome = nucleoObj?.identificacao || nucleoObj?.nomeLocal || undefined;
  const turmaMapeada = grupoData ? mapTurma(grupoData) : undefined;
  return {
    id: r.id,
    turmaId: gid,
    grupoId: gid,
    nucleoId: nid,
    nucleoNome,
    nucleo: nucleoObj,
    beneficiarioId: r.beneficiario_id,
    status: r.status,
    origem: r.origem,
    observacoes: r.observacoes ?? undefined,
    criadoEm: r.created_at,
    turma: turmaMapeada,
    grupo: turmaMapeada,
    beneficiario: r.beneficiarios ? mapBeneficiario(r.beneficiarios) : undefined,
  };
}

function mapUsuario(r: any): UsuarioApi {
  return {
    id: r.id, email: r.email, nomeCompleto: r.nome_completo, tipo: r.tipo, isProfessor: r.is_professor ?? false, ativo: r.ativo,
    perfilId: r.perfil_id, entidadeId: r.entidade_id ?? undefined, objetoId: r.objeto_id ?? undefined, criadoEm: r.created_at,
  };
}

function mapPerfil(r: any): PerfilApi {
  const porModulo = new Map<string, string[]>();
  for (const p of r.perfil_permissoes ?? []) {
    if (!p.permitido) continue;
    const lista = porModulo.get(p.modulo) ?? [];
    lista.push(p.acao);
    porModulo.set(p.modulo, lista);
  }
  return {
    id: r.id, nome: r.nome, descricao: r.descricao ?? undefined, isSistema: r.is_sistema,
    permissoes: Array.from(porModulo.entries()).map(([modulo, acoes]) => ({ modulo, acoes })),
    criadoEm: r.created_at,
  };
}

function mapExecucaoSessao(r: any): ExecucaoSessaoApi {
  const gid = r.grupo_id || r.turma_id;
  const grupoRaw = Array.isArray(r.grupos) ? r.grupos[0] : r.grupos;
  const nucleoRaw = Array.isArray(grupoRaw?.nucleos) ? grupoRaw?.nucleos[0] : grupoRaw?.nucleos;
  const funcRaw = Array.isArray(r.funcionarios) ? r.funcionarios[0] : r.funcionarios;

  return {
    id: r.id,
    grupoId: gid,
    turmaId: gid,
    turmaNome: grupoRaw?.nome ?? undefined,
    nucleoId: r.nucleo_id ?? grupoRaw?.nucleo_id ?? undefined,
    nucleoNome: nucleoRaw?.identificacao ?? undefined,
    sessaoId: r.sessao_id ?? undefined,
    atividadeId: r.atividade_id ?? undefined,
    professorId: r.professor_id,
    professorNome: funcRaw?.nome_completo ?? r.professor_nome ?? undefined,
    data: r.data,
    horaInicioPrevista: r.hora_inicio_prevista,
    horaFimPrevista: r.hora_fim_prevista,
    horaInicioReal: r.hora_inicio_real ?? undefined,
    horaFimReal: r.hora_fim_real ?? undefined,
    status: r.status,
    fotoComprovanteUrl: r.foto_comprovante_url ?? undefined,
    observacoes: r.observacoes ?? undefined,
    justificativaRetroativa: r.justificativa_retroativa ?? undefined,
    statusAprovacao: r.status_aprovacao,
    aprovadoPorUserId: r.aprovado_por_user_id ?? undefined,
    aprovadoEm: r.aprovado_em ?? undefined,
    criadoEm: r.criado_em || r.created_at,
  };
}

const mapExecucaoAula = mapExecucaoSessao;

function mapBeneficiarioPresenca(r: any): BeneficiarioPresencaApi {
  return {
    id: r.id,
    execucaoAulaId: r.execucao_aula_id,
    beneficiarioId: r.beneficiario_id,
    status: r.status,
    observacao: r.observacao ?? undefined,
  };
}

// ── Objetos ──────────────────────────────────────────────────────────────

export interface ObjetoVinculosResumo {
  organizacoes: { id: string; nome: string }[];
  nucleosCount: number;
  atividadesCount: number;
  turmasCount: number;
  beneficiariosCount: number;
  hasVinculos: boolean;
}

export interface OrganizacaoVinculosResumo {
  objetos: { id: string; nome: string; termoDeFomento?: string; status: string }[];
  nucleosCount: number;
  turmasCount: number;
  beneficiariosCount: number;
  hasVinculos: boolean;
}

async function fetchInfraestruturaPorOrgs(sb: any, orgIds: string[]) {
  if (!orgIds.length) {
    return {
      nucleosRaw: [] as Array<{ id: string; organizacao_id: string | null }>,
      gruposRaw: [] as Array<{ id: string; nucleo_id: string | null; atividade_id: string | null }>,
      benPorNucleo: [] as Array<{ id: string; nucleo_id: string | null }>,
      vinculosTurma: [] as Array<{ beneficiario_id: string; grupo_id: string }>,
    };
  }

  const { data: nucleosData, error: errNucleos } = await sb
    .from('nucleos')
    .select('id, organizacao_id')
    .in('organizacao_id', orgIds)
    .is('deleted_at', null);
  if (errNucleos) throw errNucleos;
  const nucleosRaw = (nucleosData ?? []) as Array<{ id: string; organizacao_id: string | null }>;

  const nucleoIds = nucleosRaw.map((n) => n.id);
  const gruposRaw = nucleoIds.length > 0
    ? await (async () => {
        const { data, error } = await sb
          .from('grupos')
          .select('id, nucleo_id, atividade_id')
          .in('nucleo_id', nucleoIds)
          .is('deleted_at', null);
        if (error) throw error;
        return (data ?? []) as Array<{ id: string; nucleo_id: string | null; atividade_id: string | null }>;
      })()
    : [];

  const turmaIds = gruposRaw.map((g) => g.id);

  const [benPorNucleo, vinculosTurma] = await Promise.all([
    nucleoIds.length > 0
      ? fetchAllInBatches<{ id: string; nucleo_id: string | null }>((from, to) =>
          sb
            .from('beneficiarios')
            .select('id, nucleo_id')
            .in('nucleo_id', nucleoIds)
            .is('deleted_at', null)
            .range(from, to)
        )
      : Promise.resolve([]),
    turmaIds.length > 0
      ? fetchAllInBatches<{ beneficiario_id: string; grupo_id: string }>((from, to) =>
          sb
            .from('beneficiario_grupos')
            .select('beneficiario_id, grupo_id, beneficiarios!inner(id)')
            .in('grupo_id', turmaIds)
            .is('deleted_at', null)
            .is('beneficiarios.deleted_at', null)
            .or('status.eq.ativo,status.is.null')
            .range(from, to)
        )
      : Promise.resolve([]),
  ]);

  return { nucleosRaw, gruposRaw, benPorNucleo, vinculosTurma };
}

function contarBeneficiariosEscopo(
  nucleoIds: Set<string>,
  turmaIds: Set<string>,
  benPorNucleo: Array<{ id: string; nucleo_id: string | null }>,
  vinculosTurma: Array<{ beneficiario_id: string; grupo_id: string }>
): number {
  const beneficiarioIds = new Set<string>();
  for (const b of benPorNucleo) {
    if (b.nucleo_id && nucleoIds.has(b.nucleo_id)) beneficiarioIds.add(b.id);
  }
  for (const v of vinculosTurma) {
    if (turmaIds.has(v.grupo_id)) beneficiarioIds.add(v.beneficiario_id);
  }
  return beneficiarioIds.size;
}

async function fetchOpcoesTabela(
  table: 'objetos' | 'organizacoes' | 'regioes' | 'atividades',
): Promise<{ id: string; nome: string }[]> {
  const sb = await getSupabase();
  const { data, error } = await (sb.from(table as any) as any)
    .select('id, nome')
    .is('deleted_at', null)
    .order('nome', { ascending: true });
  if (error) throw error;
  return (data ?? []).map((item: any) => ({ id: item.id, nome: item.nome }));
}

export const objetosApi = {
  async list(p?: QP): Promise<Paginated<ObjetoApi>> {
    const sb = await getSupabase();
    const { page, limit, from, to } = paginar(num(p?.page), num(p?.limit));
    let q = sb.from('objetos').select('*, concedentes(*), organizacoes:objetos_organizacao_id_fkey(*), objeto_cargos_previstos(*), objeto_metas(*)', { count: 'exact' }).is('deleted_at', null);
    if (p?.busca) {
      const term = String(p.busca).trim().replace(/[(),%]/g, '');
      if (term) {
        q = q.or(`nome.ilike.%${term}%,termo_de_fomento.ilike.%${term}%`);
      }
    }
    if (p?.status) q = q.eq('status', String(p.status));
    if (p?.concedenteId) q = q.eq('concedente_id', String(p.concedenteId));
    if (p?.tipoDuracao) q = q.eq('tipo_duracao', String(p.tipoDuracao) as Database['public']['Enums']['tipo_duracao_atividade']);
    const { data, count, error } = await q.order('created_at', { ascending: false }).range(from, to);
    if (error) throw error;
    return { data: (data ?? []).map(mapObjeto), total: count ?? 0, page, limit };
  },
  async getVinculosResumo(
    objetosList: Array<{ id: string; organizacaoId?: string }>
  ): Promise<Record<string, ObjetoVinculosResumo>> {
    const resumo: Record<string, ObjetoVinculosResumo> = {};
    if (!objetosList.length) return resumo;

    const sb = await getSupabase();
    const { data: orgsRaw, error: errOrgs } = await sb
      .from('organizacoes')
      .select('id, nome, objeto_id')
      .is('deleted_at', null);
    if (errOrgs) throw errOrgs;

    const orgsPorObjeto = new Map<string, { id: string; nome: string }[]>();
    const orgIdsParaBuscar = new Set<string>();

    for (const obj of objetosList) {
      const vinculadas = (orgsRaw ?? [])
        .filter((org: any) => org.objeto_id === obj.id || org.id === obj.organizacaoId)
        .map((org: any) => ({ id: org.id, nome: org.nome }));
      orgsPorObjeto.set(obj.id, vinculadas);
      for (const org of vinculadas) orgIdsParaBuscar.add(org.id);
    }

    const { nucleosRaw, gruposRaw, benPorNucleo, vinculosTurma } =
      await fetchInfraestruturaPorOrgs(sb, Array.from(orgIdsParaBuscar));

    for (const obj of objetosList) {
      const orgsDoObj = orgsPorObjeto.get(obj.id) ?? [];
      const orgIds = new Set(orgsDoObj.map((o) => o.id));
      const nucleosDoObj = nucleosRaw.filter((n) => n.organizacao_id && orgIds.has(n.organizacao_id));
      const nucleoIds = new Set(nucleosDoObj.map((n) => n.id));
      const turmasDoObj = gruposRaw.filter((g) => g.nucleo_id && nucleoIds.has(g.nucleo_id));
      const turmaIds = new Set(turmasDoObj.map((g) => g.id));
      const atividadesIds = new Set(turmasDoObj.map((g) => g.atividade_id).filter(Boolean));

      resumo[obj.id] = {
        organizacoes: orgsDoObj,
        nucleosCount: nucleosDoObj.length,
        atividadesCount: atividadesIds.size,
        turmasCount: turmasDoObj.length,
        beneficiariosCount: contarBeneficiariosEscopo(nucleoIds, turmaIds, benPorNucleo, vinculosTurma),
        hasVinculos: Boolean(obj.organizacaoId) || orgsDoObj.length > 0 || nucleosDoObj.length > 0,
      };
    }

    return resumo;
  },
  async listOpcoes(): Promise<{ id: string; nome: string }[]> {
    return fetchOpcoesTabela('objetos');
  },
  async get(id: string): Promise<ObjetoApi> {
    const sb = await getSupabase();
    const { data, error } = await sb
      .from('objetos')
      .select('*, concedentes(*), organizacoes:objetos_organizacao_id_fkey(*), objeto_cargos_previstos(*), objeto_metas(*)')
      .eq('id', id)
      .is('deleted_at', null)
      .single();
    if (error) throw error;
    return mapObjeto(data);
  },
  async create(body: Record<string, unknown>): Promise<ObjetoApi> {
    const sb = createClient();
    const { data, error } = await sb.from('objetos').insert(toObjetoRow(body)).select('*, concedentes(*), organizacoes:objetos_organizacao_id_fkey(*), objeto_cargos_previstos(*), objeto_metas(*)').single();
    if (error) throw error;
    if (Array.isArray(body.cargosPrevistos) && data?.id) {
      await objetosApi.syncCargos(data.id, body.cargosPrevistos as Partial<ObjetoCargoPrevistoApi>[]);
    }
    if (Array.isArray(body.metas) && data?.id) {
      await objetosApi.syncMetas(data.id, body.metas as Partial<ObjetoMetaApi>[]);
    }
    if (data?.id) {
      return objetosApi.get(data.id);
    }
    return mapObjeto(data);
  },
  async update(id: string, body: Record<string, unknown>): Promise<ObjetoApi> {
    const sb = createClient();
    const patchRow = toObjetoUpdateRow(body);
    if (Object.keys(patchRow).length > 0) {
      const { error } = await sb.from('objetos').update(patchRow).eq('id', id);
      if (error) throw error;
    }
    if (Array.isArray(body.cargosPrevistos)) {
      await objetosApi.syncCargos(id, body.cargosPrevistos as Partial<ObjetoCargoPrevistoApi>[]);
    }
    if (Array.isArray(body.metas)) {
      await objetosApi.syncMetas(id, body.metas as Partial<ObjetoMetaApi>[]);
    }
    return objetosApi.get(id);
  },
  async syncCargos(objetoId: string, cargos: Partial<ObjetoCargoPrevistoApi>[]): Promise<void> {
    const sb = createClient();
    const { data: existentes, error: fetchError } = await sb
      .from('objeto_cargos_previstos')
      .select('id')
      .eq('objeto_id', objetoId);
    if (fetchError) throw fetchError;
    const oldIds = (existentes ?? []).map((r) => r.id);

    let insertedIds: string[] = [];
    if (cargos.length > 0) {
      const inserts = cargos.map((c) => ({
        objeto_id: objetoId,
        cargo_nome: String(c.cargoNome ?? '').trim(),
        funcao_id: c.funcaoId || null,
        quantidade_prevista: Number(c.quantidadePrevista ?? 1),
        remuneracao_mensal: c.remuneracaoMensal !== undefined ? Number(c.remuneracaoMensal) : null,
        carga_horaria_semanal: c.cargaHorariaSemanal ?? null,
      }));
      const { data: inserted, error: insertError } = await sb
        .from('objeto_cargos_previstos')
        .insert(inserts)
        .select('id');
      if (insertError) throw insertError;
      insertedIds = (inserted ?? []).map((r) => r.id);
    }

    if (oldIds.length > 0) {
      const { error: deleteError } = await sb
        .from('objeto_cargos_previstos')
        .delete()
        .in('id', oldIds);
      if (deleteError) {
        if (insertedIds.length > 0) {
          await sb.from('objeto_cargos_previstos').delete().in('id', insertedIds);
        }
        throw deleteError;
      }
    }
  },
  async syncMetas(objetoId: string, metas: Partial<ObjetoMetaApi>[]): Promise<void> {
    const sb = createClient();
    const { data: existentes, error: fetchError } = await sb
      .from('objeto_metas')
      .select('id')
      .eq('objeto_id', objetoId);
    if (fetchError) throw fetchError;
    const oldIds = (existentes ?? []).map((r) => r.id);

    let insertedIds: string[] = [];
    if (metas.length > 0) {
      const inserts = metas.map((m) => ({
        objeto_id: objetoId,
        entidade_id: String(m.entidadeId ?? 'outros'),
        titulo: String(m.titulo ?? '').trim(),
        unidade: String(m.unidade ?? 'Quantidade (Unidades)'),
        valor_esperado: Number(m.valorEsperado ?? 0),
      }));
      const { data: inserted, error: insertError } = await sb
        .from('objeto_metas')
        .insert(inserts)
        .select('id');
      if (insertError) throw insertError;
      insertedIds = (inserted ?? []).map((r) => r.id);
    }

    if (oldIds.length > 0) {
      const { error: deleteError } = await sb
        .from('objeto_metas')
        .delete()
        .in('id', oldIds);
      if (deleteError) {
        if (insertedIds.length > 0) {
          await sb.from('objeto_metas').delete().in('id', insertedIds);
        }
        throw deleteError;
      }
    }

    // Sincroniza ponte de compatibilidade com colunas legadas da tabela objetos
    const legacyUpdates: Database['public']['Tables']['objetos']['Update'] = {};
    for (const m of metas) {
      const v = Number(m.valorEsperado ?? 0);
      if (m.entidadeId === 'participantes') legacyUpdates.meta_beneficiarios = v;
      if (m.entidadeId === 'locais') legacyUpdates.meta_nucleos = v;
      if (m.entidadeId === 'sessoes') legacyUpdates.meta_aulas_ano = v;
      if (m.entidadeId === 'frequencia') legacyUpdates.meta_frequencia_minima = v;
      if (m.entidadeId === 'vulnerabilidade') legacyUpdates.meta_vulnerabilidade_minima = v;
      if (m.entidadeId === 'eventos') legacyUpdates.meta_eventos_ano = v;
      if (m.entidadeId === 'reunioes') legacyUpdates.meta_reunioes_ano = v;
    }
    if (Object.keys(legacyUpdates).length > 0) {
      const { error: legacyError } = await sb.from('objetos').update(legacyUpdates).eq('id', objetoId);
      if (legacyError) throw legacyError;
    }
  },
  async remove(id: string): Promise<void> {
    const sb = createClient();
    const { error } = await sb.from('objetos').update({ deleted_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
  },
};

type ObjetoUpdateRow = Database['public']['Tables']['objetos']['Update'];

function toObjetoUpdateRow(b: Record<string, unknown>): ObjetoUpdateRow {
  const row: ObjetoUpdateRow = {};
  if (b.nome !== undefined) row.nome = String(b.nome ?? '');
  if (b.descricao !== undefined) row.descricao = (b.descricao as string | null) ?? null;
  if (b.termoDeFomento !== undefined) row.termo_de_fomento = (b.termoDeFomento as string | null) ?? null;
  if (b.codigoObjeto !== undefined) row.codigo_objeto = (b.codigoObjeto as string | null) ?? null;
  if (b.codigoPrograma !== undefined) row.codigo_programa = (b.codigoPrograma as string | null) ?? null;
  if (b.nomePrograma !== undefined) row.nome_programa = (b.nomePrograma as string | null) ?? null;
  if (b.tipoDuracao !== undefined) row.tipo_duracao = b.tipoDuracao as Database['public']['Enums']['tipo_duracao_atividade'];
  if (b.dataEvento !== undefined) row.data_evento = (b.dataEvento as string | null) ?? null;
  if (b.dataInicio !== undefined) row.data_inicio = (b.dataInicio as string | null) ?? null;
  if (b.dataTermino !== undefined) row.data_termino = (b.dataTermino as string | null) ?? null;
  if (b.status !== undefined) row.status = String(b.status);
  if (b.concedenteId !== undefined) row.concedente_id = (b.concedenteId as string | null) || null;
  if (b.organizacaoId !== undefined) row.organizacao_id = (b.organizacaoId as string | null) || null;
  if (b.modalidadeParceria !== undefined) row.modalidade_parceria = (b.modalidadeParceria as string | null) || 'termo_colaboracao';
  if (b.numeroProcessoAdm !== undefined) row.numero_processo_adm = (b.numeroProcessoAdm as string | null) || null;
  if (b.editalNumero !== undefined) row.edital_numero = (b.editalNumero as string | null) || null;
  if (b.contaBancariaBanco !== undefined) row.conta_bancaria_banco = (b.contaBancariaBanco as string | null) || null;
  if (b.contaBancariaAgencia !== undefined) row.conta_bancaria_agencia = (b.contaBancariaAgencia as string | null) || null;
  if (b.contaBancariaConta !== undefined) row.conta_bancaria_conta = (b.contaBancariaConta as string | null) || null;
  if (b.metaBeneficiarios !== undefined) row.meta_beneficiarios = Number(b.metaBeneficiarios);
  if (b.metaNucleos !== undefined) row.meta_nucleos = Number(b.metaNucleos);
  if (b.metaAulasAno !== undefined) row.meta_aulas_ano = Number(b.metaAulasAno);
  if (b.metaFrequenciaMinima !== undefined) row.meta_frequencia_minima = Number(b.metaFrequenciaMinima);
  if (b.metaVulnerabilidadeMinima !== undefined) row.meta_vulnerabilidade_minima = Number(b.metaVulnerabilidadeMinima);
  if (b.metaEventosAno !== undefined) row.meta_eventos_ano = Number(b.metaEventosAno);
  if (b.metaReunioesAno !== undefined) row.meta_reunioes_ano = Number(b.metaReunioesAno);
  if (b.termoGrupo !== undefined) row.termo_grupo = (b.termoGrupo as string | null) ?? 'Grupo';
  if (b.termoSessao !== undefined) row.termo_sessao = (b.termoSessao as string | null) ?? 'Sessão';
  if (b.termoResponsavel !== undefined) row.termo_responsavel = (b.termoResponsavel as string | null) ?? 'Professor';
  if (b.termoParticipante !== undefined) row.termo_participante = (b.termoParticipante as string | null) ?? 'Beneficiário';
  return row;
}

function toObjetoRow(b: Record<string, unknown>): Database['public']['Tables']['objetos']['Insert'] {
  const metasArr = Array.isArray(b.metas) ? (b.metas as Partial<ObjetoMetaApi>[]) : [];
  const findMetaVal = (entidadeId: string, fallback: number) => {
    const item = metasArr.find((m) => m.entidadeId === entidadeId);
    return item && item.valorEsperado !== undefined ? Number(item.valorEsperado) : fallback;
  };

  return {
    tipo_duracao: 'periodo',
    status: 'ativo',
    modalidade_parceria: 'termo_colaboracao',
    meta_beneficiarios: findMetaVal('participantes', 0),
    meta_nucleos: findMetaVal('locais', 0),
    meta_aulas_ano: findMetaVal('sessoes', 0),
    meta_frequencia_minima: findMetaVal('frequencia', 75),
    meta_vulnerabilidade_minima: findMetaVal('vulnerabilidade', 70),
    meta_eventos_ano: findMetaVal('eventos', 0),
    meta_reunioes_ano: findMetaVal('reunioes', 0),
    termo_grupo: 'Grupo',
    termo_sessao: 'Sessão',
    termo_responsavel: 'Professor',
    termo_participante: 'Beneficiário',
    ...toObjetoUpdateRow(b),
    nome: String(b.nome ?? ''),
  };
}

// ── Organizações ─────────────────────────────────────────────────────────

export const organizacoesApi = {
  async list(p?: QP): Promise<Paginated<OrganizacaoApi>> {
    const sb = await getSupabase();
    const { page, limit, from, to } = paginar(num(p?.page), num(p?.limit));
    let q = sb.from('organizacoes').select('*', { count: 'exact' }).is('deleted_at', null);
    if (p?.busca) {
      const term = String(p.busca).trim().replace(/[(),%]/g, '');
      if (term) {
        q = q.or(`nome.ilike.%${term}%,nome_responsavel.ilike.%${term}%`);
      }
    }
    if (p?.tipo) q = q.eq('tipo', String(p.tipo));
    if (p?.status) q = q.eq('status', String(p.status));
    const { data, count, error } = await q.order('created_at', { ascending: false }).range(from, to);
    if (error) throw error;

    const orgIds = (data ?? []).map((o: any) => o.id);
    const reverseObjetoIds = Array.from(new Set((data ?? []).map((o: any) => o.objeto_id).filter(Boolean)));
    const objetosPorOrg: Record<string, any[]> = {};

    if (orgIds.length > 0) {
      const orClauses = [`organizacao_id.in.(${orgIds.join(',')})`];
      if (reverseObjetoIds.length > 0) {
        orClauses.push(`id.in.(${reverseObjetoIds.join(',')})`);
      }
      const { data: objs } = await sb
        .from('objetos')
        .select('id, nome, termo_de_fomento, status, organizacao_id')
        .or(orClauses.join(','))
        .is('deleted_at', null);

      if (objs) {
        for (const d of data ?? []) {
          const vinculados = objs
            .filter((ob: any) => ob.organizacao_id === d.id || (d.objeto_id && ob.id === d.objeto_id))
            .map((ob: any) => ({
              id: ob.id,
              nome: ob.nome,
              termoDeFomento: ob.termo_de_fomento ?? undefined,
              status: ob.status,
            }));
          if (vinculados.length > 0) {
            objetosPorOrg[d.id] = vinculados;
          }
        }
      }
    }

    const orgs = (data ?? []).map((d: any) => {
      const mapped = mapOrganizacao(d);
      if (objetosPorOrg[d.id]) {
        mapped.objetosVinculados = objetosPorOrg[d.id];
      }
      return mapped;
    });

    return { data: orgs, total: count ?? 0, page, limit };
  },
  async getVinculosResumo(
    orgsList: Array<{ id: string; objetoId?: string }>
  ): Promise<Record<string, OrganizacaoVinculosResumo>> {
    const resumo: Record<string, OrganizacaoVinculosResumo> = {};
    if (!orgsList.length) return resumo;

    const sb = await getSupabase();
    const orgIds = orgsList.map((o) => o.id);
    const reverseObjetoIds = Array.from(new Set(orgsList.map((o) => o.objetoId).filter(Boolean))) as string[];
    const orClauses = [`organizacao_id.in.(${orgIds.join(',')})`];
    if (reverseObjetoIds.length > 0) {
      orClauses.push(`id.in.(${reverseObjetoIds.join(',')})`);
    }

    const [{ data: objsData, error: errObjs }, infra] = await Promise.all([
      sb
        .from('objetos')
        .select('id, nome, termo_de_fomento, status, organizacao_id')
        .or(orClauses.join(','))
        .is('deleted_at', null),
      fetchInfraestruturaPorOrgs(sb, orgIds),
    ]);
    if (errObjs) throw errObjs;

    for (const org of orgsList) {
      const objsDaOrg = (objsData ?? [])
        .filter((ob: any) => ob.organizacao_id === org.id || (org.objetoId && ob.id === org.objetoId))
        .map((ob: any) => ({
          id: ob.id,
          nome: ob.nome,
          termoDeFomento: ob.termo_de_fomento ?? undefined,
          status: ob.status,
        }));

      const nucleosDaOrg = infra.nucleosRaw.filter((n) => n.organizacao_id === org.id);
      const nucleoIds = new Set(nucleosDaOrg.map((n) => n.id));
      const turmasDaOrg = infra.gruposRaw.filter((g) => g.nucleo_id && nucleoIds.has(g.nucleo_id));
      const turmaIds = new Set(turmasDaOrg.map((g) => g.id));

      resumo[org.id] = {
        objetos: objsDaOrg,
        nucleosCount: nucleosDaOrg.length,
        turmasCount: turmasDaOrg.length,
        beneficiariosCount: contarBeneficiariosEscopo(nucleoIds, turmaIds, infra.benPorNucleo, infra.vinculosTurma),
        hasVinculos: Boolean(org.objetoId) || objsDaOrg.length > 0 || nucleosDaOrg.length > 0,
      };
    }

    return resumo;
  },
  async get(id: string): Promise<OrganizacaoApi> {
    const sb = await getSupabase();
    const { data, error } = await sb
      .from('organizacoes')
      .select('*')
      .eq('id', id)
      .is('deleted_at', null)
      .single();
    if (error) throw error;
    const mapped = mapOrganizacao(data);

    const orFilter = data.objeto_id ? `organizacao_id.eq.${id},id.eq.${data.objeto_id}` : `organizacao_id.eq.${id}`;
    const { data: objs } = await sb
      .from('objetos')
      .select('id, nome, termo_de_fomento, status')
      .or(orFilter)
      .is('deleted_at', null);

    mapped.objetosVinculados = (objs ?? []).map((ob: any) => ({
      id: ob.id,
      nome: ob.nome,
      termoDeFomento: ob.termo_de_fomento ?? undefined,
      status: ob.status,
    }));

    return mapped;
  },
  async create(body: Record<string, unknown>): Promise<OrganizacaoApi> {
    const sb = createClient();
    const { data, error } = await sb.from('organizacoes').insert(toOrganizacaoRow(body)).select('*').single();
    if (error) throw error;
    return mapOrganizacao(data);
  },
  async update(id: string, body: Record<string, unknown>): Promise<OrganizacaoApi> {
    const sb = createClient();
    const patchRow = toOrganizacaoUpdateRow(body);
    if (Object.keys(patchRow).length === 0) {
      return organizacoesApi.get(id);
    }
    const { error } = await sb.from('organizacoes').update(patchRow).eq('id', id);
    if (error) throw error;
    return organizacoesApi.get(id);
  },
  async remove(id: string): Promise<void> {
    const sb = createClient();
    const [{ data: orgRow, error: orgErr }, { count: nucleosCount, error: nucErr }] = await Promise.all([
      sb.from('organizacoes').select('objeto_id').eq('id', id).maybeSingle(),
      sb.from('nucleos').select('id', { count: 'exact', head: true }).eq('organizacao_id', id).is('deleted_at', null),
    ]);
    if (orgErr) throw orgErr;
    if (nucErr) throw nucErr;
    if ((nucleosCount ?? 0) > 0) {
      throw new Error('Não é possível excluir: existem núcleos ativos vinculados a esta organização.');
    }

    const orFilter = orgRow?.objeto_id ? `organizacao_id.eq.${id},id.eq.${orgRow.objeto_id}` : `organizacao_id.eq.${id}`;
    const { count: objetosCount, error: objErr } = await sb
      .from('objetos')
      .select('id', { count: 'exact', head: true })
      .or(orFilter)
      .is('deleted_at', null);
    if (objErr) throw objErr;
    if ((objetosCount ?? 0) > 0) {
      throw new Error('Não é possível excluir: existem objetos ativos vinculados a esta organização.');
    }

    const { error } = await sb.from('organizacoes').update({ deleted_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
  },
  async listOpcoes(): Promise<{ id: string; nome: string }[]> {
    return fetchOpcoesTabela('organizacoes');
  },
};

type OrganizacaoUpdateRow = Database['public']['Tables']['organizacoes']['Update'];

function toOrganizacaoUpdateRow(b: Record<string, unknown>): OrganizacaoUpdateRow {
  const row: OrganizacaoUpdateRow = {};
  if ('nome' in b && b.nome !== undefined) row.nome = String(b.nome ?? '').trim();
  if ('tipo' in b && b.tipo !== undefined && b.tipo !== null && String(b.tipo).trim() !== '') {
    row.tipo = String(b.tipo).trim();
  }
  if ('cnpj' in b) row.cnpj = (b.cnpj as string | null) || null;
  if ('nomeResponsavel' in b) row.nome_responsavel = (b.nomeResponsavel as string | null) || null;
  if ('telefone' in b) row.telefone = (b.telefone as string | null) || null;
  if ('email' in b) row.email = (b.email as string | null) || null;
  if ('cep' in b) row.cep = (b.cep as string | null) || null;
  if ('endereco' in b) row.endereco = (b.endereco as string | null) || null;
  if ('cidade' in b) row.cidade = (b.cidade as string | null) || null;
  if ('estado' in b) row.estado = (b.estado as string | null) || null;
  if ('objetoId' in b) row.objeto_id = uuidOrNull(b.objetoId) as any;
  if ('status' in b && b.status !== undefined) row.status = String(b.status);
  return row;
}

function toOrganizacaoRow(b: Record<string, unknown>): Database['public']['Tables']['organizacoes']['Insert'] {
  return {
    status: 'ativa',
    ...toOrganizacaoUpdateRow(b),
    nome: String(b.nome ?? ''),
  };
}

// ── Núcleos ──────────────────────────────────────────────────────────────

export const nucleosApi = {
  async list(p?: QP): Promise<Paginated<NucleoApi>> {
    const sb = await getSupabase();
    const { page, limit, from, to } = paginar(num(p?.page), num(p?.limit));

    if (p?.nucleoIds && Array.isArray(p.nucleoIds) && p.nucleoIds.length === 0) {
      return { data: [], total: 0, page, limit };
    }

    let allowedNucleoIds: Set<string> | null =
      p?.nucleoIds && Array.isArray(p.nucleoIds) ? new Set(p.nucleoIds as string[]) : null;

    if (p?.nucleoId) {
      const nid = String(p.nucleoId);
      if (allowedNucleoIds && !allowedNucleoIds.has(nid)) {
        return { data: [], total: 0, page, limit };
      }
      allowedNucleoIds = new Set([nid]);
    }

    if (p?.atividadeId) {
      const { data: atvRows, error: atvErr } = await sb
        .from('nucleo_atividades')
        .select('nucleo_id')
        .eq('atividade_id', String(p.atividadeId));
      if (atvErr) throw atvErr;
      const atvNucleoIds = new Set((atvRows ?? []).map((r: any) => r.nucleo_id as string).filter(Boolean));
      if (atvNucleoIds.size === 0) return { data: [], total: 0, page, limit };
      if (allowedNucleoIds) {
        const intersected = Array.from(allowedNucleoIds).filter((id) => atvNucleoIds.has(id));
        if (intersected.length === 0) return { data: [], total: 0, page, limit };
        allowedNucleoIds = new Set(intersected);
      } else {
        allowedNucleoIds = atvNucleoIds;
      }
    }

    let allowedOrgIds: string[] | null = null;
    if (p?.objetoId) {
      const objId = String(p.objetoId);
      const [{ data: objRow, error: objErr }, { data: orgsObj, error: orgErr }] = await Promise.all([
        sb.from('objetos').select('organizacao_id').eq('id', objId).maybeSingle(),
        sb.from('organizacoes').select('id').eq('objeto_id', objId).is('deleted_at', null),
      ]);
      if (objErr) throw objErr;
      if (orgErr) throw orgErr;
      const orgSet = new Set<string>();
      if (objRow?.organizacao_id) orgSet.add(objRow.organizacao_id);
      for (const o of orgsObj ?? []) orgSet.add(o.id);
      if (orgSet.size === 0) return { data: [], total: 0, page, limit };
      if (p?.organizacaoId && !orgSet.has(String(p.organizacaoId))) {
        return { data: [], total: 0, page, limit };
      }
      allowedOrgIds = Array.from(orgSet);
    }

    let q = (sb.from('nucleos' as any) as any)
      .select('*, organizacoes(id, nome, objeto_id), regioes(id, nome), nucleo_atividades(atividade_id)', { count: 'exact' })
      .is('deleted_at', null);

    if (p?.busca) {
      const term = String(p.busca).trim().replace(/[(),%]/g, '');
      if (term) q = q.or(`identificacao.ilike.%${term}%,nome_local.ilike.%${term}%`);
    }
    if (allowedNucleoIds) {
      const ids = Array.from(allowedNucleoIds);
      q = ids.length === 1 ? q.eq('id', ids[0]) : q.in('id', ids);
    }
    if (p?.organizacaoId) {
      q = q.eq('organizacao_id', String(p.organizacaoId));
    } else if (allowedOrgIds) {
      q = allowedOrgIds.length === 1 ? q.eq('organizacao_id', allowedOrgIds[0]) : q.in('organizacao_id', allowedOrgIds);
    }
    if (p?.regiaoId) q = q.eq('regiao_id', String(p.regiaoId));
    if (p?.estado) {
      const uf = String(p.estado);
      q = uf === 'Não informado' ? q.or('estado.is.null,estado.eq.') : q.eq('estado', uf);
    }
    if (p?.cidadeExata) {
      const cid = String(p.cidadeExata);
      q = cid === 'Não informada' ? q.or('cidade.is.null,cidade.eq.') : q.eq('cidade', cid);
    }
    if (p?.cidade) {
      const cidTerm = String(p.cidade).trim().replace(/[(),%]/g, '');
      if (cidTerm) q = q.ilike('cidade', `%${cidTerm}%`);
    }
    if (bool(p?.emFuncionamento) !== undefined) q = q.eq('em_funcionamento', bool(p?.emFuncionamento)!);
    if (bool(p?.disponivelPreInscricao) !== undefined) q = q.eq('disponivel_pre_inscricao', bool(p?.disponivelPreInscricao)!);

    const { data, count, error } = await q.order('identificacao', { ascending: true }).range(from, to);
    if (error) throw error;

    const items = (data ?? []).map(mapNucleo);
    return { data: items, total: count ?? 0, page, limit };
  },
  async get(id: string): Promise<NucleoApi> {
    const sb = await getSupabase();
    const { data, error } = await (sb.from('nucleos' as any) as any)
      .select('*, organizacoes(id, nome, objeto_id), regioes(id, nome), nucleo_atividades(atividade_id)')
      .eq('id', id)
      .single();
    if (error) throw error;
    return mapNucleo(data);
  },
  async create(body: Record<string, unknown>): Promise<NucleoApi> {
    const sb = createClient();
    const atividadeIds = (body.atividadeIds as string[]) || [];
    const { data, error } = await sb.from('nucleos').insert(toNucleoRow(body)).select('id').single();
    if (error) throw error;

    if (atividadeIds.length > 0) {
      const { error: naErr } = await sb
        .from('nucleo_atividades' as any)
        .insert(atividadeIds.map((aId) => ({ nucleo_id: data.id, atividade_id: aId })));
      if (naErr) throw naErr;
    }
    return this.get(data.id);
  },
  async update(id: string, body: Record<string, unknown>): Promise<NucleoApi> {
    const sb = createClient();
    const atividadeIds = body.atividadeIds as string[] | undefined;
    const patchRow = toNucleoUpdateRow(body);

    if (Object.keys(patchRow).length > 0) {
      const { error } = await sb.from('nucleos').update(patchRow).eq('id', id).select('id').single();
      if (error) throw error;
    }

    if (atividadeIds !== undefined) {
      const { error: delErr } = await sb.from('nucleo_atividades' as any).delete().eq('nucleo_id', id);
      if (delErr) throw delErr;
      if (atividadeIds.length > 0) {
        const { error: insErr } = await sb
          .from('nucleo_atividades' as any)
          .insert(atividadeIds.map((aId) => ({ nucleo_id: id, atividade_id: aId })));
        if (insErr) throw insErr;
      }
    }
    return this.get(id);
  },
  async remove(id: string): Promise<void> {
    const sb = createClient();
    const { error } = await sb.from('nucleos').update({ deleted_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
  },
  async listAtividades(nucleoId: string): Promise<AtividadeApi[]> {
    if (!nucleoId) return [];
    const sb = await getSupabase();
    const { data, error } = await sb
      .from('nucleo_atividades')
      .select('atividades(*)')
      .eq('nucleo_id', nucleoId);
    if (error) throw error;
    return (data ?? [])
      .map((r: any) => r.atividades)
      .filter((a: any) => Boolean(a) && !a.deleted_at)
      .map(mapAtividade);
  },
  async listBeneficiarios(nucleoId: string): Promise<BeneficiarioApi[]> {
    const sb = await getSupabase();
    const [diretos, gruposRes] = await Promise.all([
      beneficiariosApi.listAll({ nucleoId }),
      sb.from('grupos').select('id').eq('nucleo_id', nucleoId).is('deleted_at', null),
    ]);
    if (gruposRes.error) throw gruposRes.error;

    const grupoIds = (gruposRes.data ?? []).map((g: any) => g.id as string);
    const idsPresentes = new Set(diretos.map((b) => b.id));
    let extras: BeneficiarioApi[] = [];

    if (grupoIds.length > 0) {
      const vinculos = await fetchAllInBatches((from, to) =>
        sb
          .from('beneficiario_grupos')
          .select('beneficiario_id')
          .in('grupo_id', grupoIds)
          .eq('status', 'ativo')
          .is('deleted_at', null)
          .range(from, to),
      );
      const missingIds = Array.from(
        new Set(
          vinculos
            .map((v: any) => v.beneficiario_id as string)
            .filter((bid) => bid && !idsPresentes.has(bid)),
        ),
      );

      if (missingIds.length > 0) {
        const BENEFICIARIO_FULL_SELECT = '*, nucleos(*), beneficiario_grupos(*, grupos(*, nucleos(*), atividades(*)))';
        for (let i = 0; i < missingIds.length; i += 50) {
          const chunk = missingIds.slice(i, i + 50);
          let { data: rowsChunk, error: chunkErr } = await sb
            .from('beneficiarios')
            .select(BENEFICIARIO_FULL_SELECT)
            .in('id', chunk)
            .is('deleted_at', null);
          if (chunkErr) {
            const fallbackRes = await sb
              .from('beneficiarios')
              .select('*')
              .in('id', chunk)
              .is('deleted_at', null);
            if (fallbackRes.error) throw fallbackRes.error;
            rowsChunk = fallbackRes.data as any;
          }
          for (const row of rowsChunk ?? []) {
            extras.push(mapBeneficiario(row));
          }
        }
      }
    }

    return [...diretos, ...extras].sort((a, b) =>
      a.nomeCompleto.localeCompare(b.nomeCompleto, 'pt-BR'),
    );
  },
  async getIndicadoresCampo(nucleoId: string): Promise<NucleoIndicadoresCampo> {
    const sb = await getSupabase();
    const [supRes, pendRes] = await Promise.all([
      (sb.from('supervisoes' as any) as any)
        .select('id, data_supervisao, status, estrutura_avaliacao, materiais_avaliacao, uniformes_avaliacao', { count: 'exact' })
        .eq('nucleo_id', nucleoId)
        .is('deleted_at', null)
        .order('data_supervisao', { ascending: false })
        .limit(1),
      (sb.from('pendencias_gerais' as any) as any)
        .select('id, gravidade')
        .eq('nucleo_id', nucleoId)
        .is('deleted_at', null)
        .in('status', ['aberta', 'em_andamento']),
    ]);
    if (supRes.error) throw supRes.error;
    if (pendRes.error) throw pendRes.error;

    const ultima = (supRes.data ?? [])[0];
    const pends = pendRes.data ?? [];
    return {
      totalSupervisoes: supRes.count ?? 0,
      ultimaSupervisaoData: ultima?.data_supervisao ?? undefined,
      ultimaSupervisaoStatus: ultima?.status ?? undefined,
      ultimaAvaliacaoGeral: ultima?.estrutura_avaliacao ?? ultima?.materiais_avaliacao ?? undefined,
      pendenciasAbertas: pends.length,
      pendenciasCriticas: pends.filter((p: any) => p.gravidade === 'critica' || p.gravidade === 'alta').length,
    };
  },
  async resumoMetas(nucleoIdsFiltro?: string[]): Promise<NucleosResumoResultado> {
    const filtroSet = nucleoIdsFiltro ? new Set(nucleoIdsFiltro) : null;
    if (filtroSet && filtroSet.size === 0) {
      return {
        nucleos: [],
        totalAlunos: 0,
        totalEmTurma: 0,
        totalPendentes: 0,
        totalVagas: 0,
        totalMeta: 0,
        nucleosComMetaAtingida: 0,
      };
    }

    const sb = createClient();
    const [nucleosRes, orgsRes, objsRes, turmasRes, benefs] = await Promise.all([
      sb
        .from('nucleos')
        .select('id, identificacao, nome_local, cidade, estado, em_funcionamento, organizacao_id')
        .is('deleted_at', null)
        .order('identificacao', { ascending: true }),
      sb
        .from('organizacoes')
        .select('id, objeto_id')
        .is('deleted_at', null),
      sb
        .from('objetos')
        .select('id, organizacao_id, meta_beneficiarios, meta_nucleos')
        .is('deleted_at', null),
      sb
        .from('grupos')
        .select('id, nucleo_id, vagas_totais')
        .is('deleted_at', null),
      fetchAllInBatches((from, to) =>
        sb
          .from('beneficiarios')
          .select('id, status, nucleo_id, beneficiario_grupos(status, deleted_at, grupos(nucleo_id, deleted_at))')
          .is('deleted_at', null)
          .order('id', { ascending: true })
          .range(from, to)
      ),
    ]);

    if (nucleosRes.error) throw nucleosRes.error;
    if (orgsRes.error) throw orgsRes.error;
    if (objsRes.error) throw objsRes.error;
    if (turmasRes.error) throw turmasRes.error;

    const objPorId = new Map<string, any>();
    const objPorOrgId = new Map<string, any>();
    for (const obj of objsRes.data || []) {
      objPorId.set(obj.id, obj);
      if (obj.organizacao_id && !objPorOrgId.has(obj.organizacao_id)) {
        objPorOrgId.set(obj.organizacao_id, obj);
      }
    }

    const metaPorOrgId = new Map<string, number>();
    for (const org of orgsRes.data || []) {
      const obj = (org.objeto_id ? objPorId.get(org.objeto_id) : undefined) ?? objPorOrgId.get(org.id);
      if (obj?.meta_beneficiarios && obj?.meta_nucleos && obj.meta_nucleos > 0) {
        metaPorOrgId.set(org.id, Math.max(1, Math.round(obj.meta_beneficiarios / obj.meta_nucleos)));
      }
    }

    type BgResumoRow = {
      status: string | null;
      deleted_at: string | null;
      grupos:
        | { nucleo_id: string | null; deleted_at: string | null }
        | Array<{ nucleo_id: string | null; deleted_at: string | null }>
        | null;
    };
    type BenefResumoRow = {
      id: string;
      status: string | null;
      nucleo_id: string | null;
      beneficiario_grupos: BgResumoRow[] | null;
    };

    const nucleosBase = (nucleosRes.data || []).filter((n) => !filtroSet || filtroSet.has(n.id));
    const validNucleoIds = new Set(nucleosBase.map((n) => n.id));

    const ativosPorNucleo = new Map<string, Set<string>>();
    const emTurmaPorNucleo = new Map<string, Set<string>>();
    const pendentesPorNucleo = new Map<string, Set<string>>();
    const ativosUnicos = new Set<string>();
    const emTurmaUnicos = new Set<string>();
    const pendentesUnicos = new Set<string>();

    const vincular = (
      mapa: Map<string, Set<string>>,
      globalSet: Set<string>,
      nid: string | undefined | null,
      bid: string,
    ) => {
      if (!nid || !validNucleoIds.has(nid)) return;
      let set = mapa.get(nid);
      if (!set) {
        set = new Set<string>();
        mapa.set(nid, set);
      }
      set.add(bid);
      globalSet.add(bid);
    };

    for (const b of (benefs || []) as BenefResumoRow[]) {
      if (b.status !== 'ativo' && b.status !== 'pendente') continue;
      const isAtivo = b.status === 'ativo';
      const mapaPrincipal = isAtivo ? ativosPorNucleo : pendentesPorNucleo;
      const setPrincipal = isAtivo ? ativosUnicos : pendentesUnicos;

      vincular(mapaPrincipal, setPrincipal, b.nucleo_id, b.id);
      for (const bg of b.beneficiario_grupos ?? []) {
        if (bg.deleted_at || (bg.status && bg.status !== 'ativo')) continue;
        const grupo = Array.isArray(bg.grupos) ? bg.grupos[0] : bg.grupos;
        if (!grupo || grupo.deleted_at) continue;
        vincular(mapaPrincipal, setPrincipal, grupo.nucleo_id, b.id);
        if (isAtivo) vincular(emTurmaPorNucleo, emTurmaUnicos, grupo.nucleo_id, b.id);
      }
    }

    const mapVagas = new Map<string, number>();
    for (const t of turmasRes.data || []) {
      if (t.nucleo_id) {
        mapVagas.set(t.nucleo_id, (mapVagas.get(t.nucleo_id) ?? 0) + (t.vagas_totais || 0));
      }
    }

    let totalVagas = 0;
    let totalMeta = 0;
    let nucleosComMetaAtingida = 0;

    const nucleos: NucleoResumoMeta[] = nucleosBase.map((n) => {
      const alunos = ativosPorNucleo.get(n.id)?.size ?? 0;
      const emTurma = emTurmaPorNucleo.get(n.id)?.size ?? 0;
      const pendentes = pendentesPorNucleo.get(n.id)?.size ?? 0;
      const vagas = mapVagas.get(n.id) ?? 0;
      const metaNucleo = (n.organizacao_id ? metaPorOrgId.get(n.organizacao_id) : undefined) ?? 100;
      const pct = metaNucleo > 0 ? Math.round((alunos / metaNucleo) * 100) : 0;
      if (alunos >= metaNucleo) nucleosComMetaAtingida++;
      totalVagas += vagas;
      totalMeta += metaNucleo;

      return {
        id: n.id,
        nome: n.identificacao,
        nomeLocal: n.nome_local ?? undefined,
        cidade: n.cidade ?? undefined,
        estado: n.estado ?? undefined,
        totalBanco: alunos,
        totalEmTurma: emTurma,
        totalPendentes: pendentes,
        totalVagas: vagas,
        meta: metaNucleo,
        percentual: pct,
        statusMeta: (alunos >= metaNucleo ? 'atingida' : alunos > 0 ? 'em_andamento' : 'zerado') as 'atingida' | 'em_andamento' | 'zerado',
        emFuncionamento: n.em_funcionamento !== false,
      };
    }).sort((a, b) => b.totalBanco - a.totalBanco);

    return {
      nucleos,
      totalAlunos: ativosUnicos.size,
      totalEmTurma: emTurmaUnicos.size,
      totalPendentes: pendentesUnicos.size,
      totalVagas,
      totalMeta,
      nucleosComMetaAtingida,
    };
  },
};

export const regioesApi = {
  async list(p?: QP): Promise<Paginated<RegiaoApi>> {
    const sb = await getSupabase();
    const { page, limit, from, to } = paginar(num(p?.page), num(p?.limit));
    let q = (sb.from('regioes' as any) as any)
      .select('*, objetos(id, nome), nucleos(id, identificacao, deleted_at)', { count: 'exact' })
      .is('deleted_at', null);

    if (p?.busca) {
      const term = String(p.busca).trim().replace(/[(),%]/g, '');
      if (term) {
        q = q.or(`nome.ilike.%${term}%,descricao.ilike.%${term}%`);
      }
    }
    if (p?.objetoId) q = q.eq('objeto_id', p.objetoId as string);

    const { data, count, error } = await q.order('nome', { ascending: true }).range(from, to);
    if (error) throw error;

    const items: RegiaoApi[] = (data ?? []).map((r: any) => {
      const activeNucleos = (r.nucleos ?? []).filter((n: any) => !n.deleted_at);
      return {
        id: r.id,
        nome: r.nome,
        descricao: r.descricao ?? undefined,
        objetoId: r.objeto_id,
        objeto: r.objetos ? { id: r.objetos.id, nome: r.objetos.nome } : undefined,
        totalNucleos: activeNucleos.length,
        nucleos: activeNucleos.map((n: any) => ({ id: n.id, identificacao: n.identificacao })),
        criadoEm: r.created_at,
        atualizadoEm: r.updated_at,
      };
    });

    return { data: items, total: count ?? 0, page, limit };
  },

  async get(id: string): Promise<RegiaoApi> {
    const sb = await getSupabase();
    const { data, error } = await (sb.from('regioes' as any) as any)
      .select('*, objetos(id, nome), nucleos(id, identificacao, deleted_at)')
      .eq('id', id)
      .is('deleted_at', null)
      .single();
    if (error) throw error;
    const activeNucleos = (data.nucleos ?? []).filter((n: any) => !n.deleted_at);
    return {
      id: data.id,
      nome: data.nome,
      descricao: data.descricao ?? undefined,
      objetoId: data.objeto_id,
      objeto: data.objetos ? { id: data.objetos.id, nome: data.objetos.nome } : undefined,
      totalNucleos: activeNucleos.length,
      nucleos: activeNucleos.map((n: any) => ({ id: n.id, identificacao: n.identificacao })),
      criadoEm: data.created_at,
      atualizadoEm: data.updated_at,
    };
  },

  async validarNomeUnico(nome: string, objetoId: string, ignoreId?: string): Promise<void> {
    const sb = createClient();
    const nomeNormalizado = nome.trim().toLowerCase();
    const { data, error } = await (sb.from('regioes' as any) as any)
      .select('id, nome')
      .eq('objeto_id', objetoId)
      .is('deleted_at', null);
    if (error) throw error;

    const duplicada = (data ?? []).some(
      (r: any) => r.id !== ignoreId && String(r.nome ?? '').trim().toLowerCase() === nomeNormalizado
    );
    if (duplicada) {
      throw new Error('Já existe uma região com este nome neste projeto.');
    }
  },

  async create(body: { nome: string; descricao?: string; objetoId: string; nucleoIds?: string[] }): Promise<RegiaoApi> {
    const sb = createClient();
    const nomeLimpo = body.nome.trim();
    await this.validarNomeUnico(nomeLimpo, body.objetoId);

    const { data, error } = await (sb.from('regioes' as any) as any)
      .insert({
        nome: nomeLimpo,
        descricao: body.descricao?.trim() || null,
        objeto_id: body.objetoId,
      })
      .select('*, objetos(id, nome)')
      .single();
    if (error) throw error;

    if (body.nucleoIds && body.nucleoIds.length > 0) {
      const { error: nucErr } = await (sb.from('nucleos' as any) as any)
        .update({ regiao_id: data.id, regiao: data.nome })
        .in('id', body.nucleoIds);
      if (nucErr) {
        await (sb.from('regioes' as any) as any).delete().eq('id', data.id);
        throw nucErr;
      }
    }

    return {
      id: data.id,
      nome: data.nome,
      descricao: data.descricao ?? undefined,
      objetoId: data.objeto_id,
      objeto: data.objetos ? { id: data.objetos.id, nome: data.objetos.nome } : undefined,
      totalNucleos: body.nucleoIds?.length ?? 0,
      criadoEm: data.created_at,
    };
  },

  async update(id: string, body: { nome?: string; descricao?: string; objetoId?: string; nucleoIds?: string[] }): Promise<RegiaoApi> {
    const sb = createClient();
    if (body.nome !== undefined) {
      let objetoAlvo = body.objetoId;
      if (!objetoAlvo) {
        const { data: atual, error: atualErr } = await (sb.from('regioes' as any) as any)
          .select('objeto_id')
          .eq('id', id)
          .is('deleted_at', null)
          .single();
        if (atualErr) throw atualErr;
        objetoAlvo = atual.objeto_id;
      }
      if (objetoAlvo) {
        await this.validarNomeUnico(body.nome, objetoAlvo, id);
      }
    }

    const updateData: Record<string, any> = { updated_at: new Date().toISOString() };
    if (body.nome !== undefined) updateData.nome = body.nome.trim();
    if (body.descricao !== undefined) updateData.descricao = body.descricao?.trim() || null;
    if (body.objetoId !== undefined) updateData.objeto_id = body.objetoId;

    const { data, error } = await (sb.from('regioes' as any) as any)
      .update(updateData)
      .eq('id', id)
      .is('deleted_at', null)
      .select('*, objetos(id, nome)')
      .single();
    if (error) throw error;

    if (body.nucleoIds !== undefined) {
      const { data: atuaisData, error: atuaisErr } = await (sb.from('nucleos' as any) as any)
        .select('id')
        .eq('regiao_id', id)
        .is('deleted_at', null);
      if (atuaisErr) throw atuaisErr;

      const selecionados = new Set(body.nucleoIds);
      const paraDesvincular = (atuaisData ?? [])
        .map((n: any) => n.id as string)
        .filter((nid: string) => !selecionados.has(nid));

      if (paraDesvincular.length > 0) {
        const { error: desvErr } = await (sb.from('nucleos' as any) as any)
          .update({ regiao_id: null, regiao: null })
          .in('id', paraDesvincular);
        if (desvErr) throw desvErr;
      }

      if (body.nucleoIds.length > 0) {
        const { error: vincErr } = await (sb.from('nucleos' as any) as any)
          .update({ regiao_id: id, regiao: data.nome })
          .in('id', body.nucleoIds);
        if (vincErr) throw vincErr;
      }
    } else if (body.nome !== undefined) {
      const { error: renameErr } = await (sb.from('nucleos' as any) as any)
        .update({ regiao: data.nome })
        .eq('regiao_id', id);
      if (renameErr) throw renameErr;
    }

    return this.get(id);
  },

  async remove(id: string): Promise<void> {
    const sb = createClient();
    const { error: unlinkErr } = await (sb.from('nucleos' as any) as any)
      .update({ regiao_id: null, regiao: null })
      .eq('regiao_id', id);
    if (unlinkErr) throw unlinkErr;

    const { error } = await (sb.from('regioes' as any) as any)
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw error;
  },
  async listOpcoes(): Promise<{ id: string; nome: string }[]> {
    return fetchOpcoesTabela('regioes');
  },
};

type NucleoUpdateRow = Database['public']['Tables']['nucleos']['Update'];

function toNucleoUpdateRow(b: Record<string, unknown>): NucleoUpdateRow {
  const row: NucleoUpdateRow = {};
  if ('identificacao' in b && b.identificacao !== undefined) row.identificacao = String(b.identificacao ?? '');
  if ('nomeLocal' in b) row.nome_local = (b.nomeLocal as string | null) || null;
  if ('regiao' in b) row.regiao = (b.regiao as string | null) || null;
  if ('regiaoId' in b) (row as any).regiao_id = uuidOrNull(b.regiaoId);
  if ('cep' in b) row.cep = (b.cep as string | null) || null;
  if ('endereco' in b) row.endereco = (b.endereco as string | null) || null;
  if ('numero' in b) row.numero = (b.numero as string | null) || null;
  if ('cidade' in b) row.cidade = (b.cidade as string | null) || null;
  if ('estado' in b) row.estado = (b.estado as string | null) || null;
  if ('bairro' in b) row.bairro = (b.bairro as string | null) || null;
  if ('complemento' in b) row.complemento = (b.complemento as string | null) || null;
  if ('latitude' in b) row.latitude = (b.latitude as number | null | undefined) ?? null;
  if ('longitude' in b) row.longitude = (b.longitude as number | null | undefined) ?? null;
  if ('nomeResponsavel' in b) row.nome_responsavel = (b.nomeResponsavel as string | null) || null;
  if ('telefoneContato' in b) row.telefone_contato = (b.telefoneContato as string | null) || null;
  if ('organizacaoId' in b) row.organizacao_id = uuidOrNull(b.organizacaoId) as any;
  if ('dataInicio' in b && b.dataInicio !== undefined) row.data_inicio = (b.dataInicio as string) || getDataHojeBrasil();
  if ('dataFechamento' in b) row.data_fechamento = (b.dataFechamento as string | null) || null;
  if ('emFuncionamento' in b && b.emFuncionamento !== undefined) row.em_funcionamento = Boolean(b.emFuncionamento);
  if ('disponivelPreInscricao' in b && b.disponivelPreInscricao !== undefined) {
    row.disponivel_pre_inscricao = Boolean(b.disponivelPreInscricao);
  }
  if ('tipoRestricaoChamada' in b && b.tipoRestricaoChamada !== undefined) {
    row.tipo_restricao_chamada = b.tipoRestricaoChamada as 'data' | 'horario';
  }
  if ('permitirChamadaRetroativa' in b) row.permitir_chamada_retroativa = Boolean(b.permitirChamadaRetroativa);
  if ('toleranciaInicioMinutos' in b) row.tolerancia_inicio_minutos = (b.toleranciaInicioMinutos as number | null | undefined) ?? null;
  if ('toleranciaFimMinutos' in b) row.tolerancia_fim_minutos = (b.toleranciaFimMinutos as number | null | undefined) ?? null;
  if ('diasLimiteRetroativo' in b) row.dias_limite_retroativo = (b.diasLimiteRetroativo as number | null | undefined) ?? null;
  if ('exibirCardAguardandoTurma' in b && b.exibirCardAguardandoTurma !== undefined) {
    (row as any).exibir_card_aguardando_turma = Boolean(b.exibirCardAguardandoTurma);
  }
  return row;
}

function toNucleoRow(b: Record<string, unknown>): Database['public']['Tables']['nucleos']['Insert'] {
  return {
    data_inicio: (b.dataInicio as string) || getDataHojeBrasil(),
    ...toNucleoUpdateRow(b),
    identificacao: String(b.identificacao ?? ''),
  } as any;
}

// ── Atividades ───────────────────────────────────────────────────────────

export const atividadesApi = {
  async list(p?: QP): Promise<Paginated<AtividadeApi>> {
    const sb = await getSupabase();
    const { page, limit, from, to } = paginar(num(p?.page), num(p?.limit));
    const busca = typeof p?.busca === 'string' ? p.busca.trim() : '';

    let idsPorTurno: string[] | null = null;
    if (p?.turno) {
      const { data: turnosRows, error: errTurnos } = await sb
        .from('atividade_turnos')
        .select('atividade_id')
        .eq('nome', String(p.turno));
      if (errTurnos) throw errTurnos;
      idsPorTurno = Array.from(new Set((turnosRows ?? []).map((t) => t.atividade_id)));
      if (idsPorTurno.length === 0) {
        return { data: [], total: 0, page, limit };
      }
    }

    let q = sb
      .from('atividades')
      .select('*, atividade_turnos(*), atividade_perguntas(*)', { count: 'exact' })
      .is('deleted_at', null);
    if (busca) q = q.ilike('nome', `%${busca}%`);
    if (idsPorTurno) q = q.in('id', idsPorTurno);
    if (bool(p?.disponivelPreInscricao) !== undefined) {
      q = q.eq('disponivel_pre_inscricao', bool(p?.disponivelPreInscricao)!);
    }
    const { data, count, error } = await q.order('created_at', { ascending: false }).range(from, to);
    if (error) throw error;
    return { data: (data ?? []).map(mapAtividade), total: count ?? 0, page, limit };
  },
  async get(id: string): Promise<AtividadeApi> {
    const sb = await getSupabase();
    const { data, error } = await sb
      .from('atividades')
      .select('*, atividade_turnos(*), atividade_perguntas(*)')
      .eq('id', id)
      .is('deleted_at', null)
      .single();
    if (error) throw error;
    return mapAtividade(data);
  },
  async resumoVinculos(atividadeIds: string[]): Promise<Record<string, AtividadeVinculosResumo>> {
    if (atividadeIds.length === 0) return {};
    const sb = await getSupabase();

    type TurmaResumoRow = {
      id: string;
      atividade_id: string | null;
      nucleo_id: string;
      nucleos: { deleted_at: string | null } | Array<{ deleted_at: string | null }> | null;
    };

    const [turmasRes, naRes] = await Promise.all([
      sb
        .from('grupos')
        .select('id, atividade_id, nucleo_id, nucleos(deleted_at)')
        .is('deleted_at', null)
        .in('atividade_id', atividadeIds),
      sb
        .from('nucleo_atividades')
        .select('atividade_id, nucleo_id, nucleos!inner(id)')
        .is('nucleos.deleted_at', null)
        .in('atividade_id', atividadeIds),
    ]);

    if (turmasRes.error) throw turmasRes.error;
    if (naRes.error) throw naRes.error;

    const nucleosPorAtiv = new Map<string, Set<string>>();
    const turmasPorAtiv = new Map<string, Set<string>>();
    const ativPorTurma = new Map<string, string>();
    const beneficiariosPorAtiv = new Map<string, Set<string>>();

    for (const aid of atividadeIds) {
      nucleosPorAtiv.set(aid, new Set());
      turmasPorAtiv.set(aid, new Set());
      beneficiariosPorAtiv.set(aid, new Set());
    }

    for (const row of naRes.data ?? []) {
      if (row.atividade_id && row.nucleo_id) {
        nucleosPorAtiv.get(row.atividade_id)?.add(row.nucleo_id);
      }
    }

    const turmaIds: string[] = [];
    for (const row of (turmasRes.data ?? []) as TurmaResumoRow[]) {
      if (!row.atividade_id) continue;
      turmaIds.push(row.id);
      turmasPorAtiv.get(row.atividade_id)?.add(row.id);
      ativPorTurma.set(row.id, row.atividade_id);
      const nObj = Array.isArray(row.nucleos) ? row.nucleos[0] : row.nucleos;
      if (row.nucleo_id && nObj && !nObj.deleted_at) {
        nucleosPorAtiv.get(row.atividade_id)?.add(row.nucleo_id);
      }
    }

    if (turmaIds.length > 0) {
      const vinculos = await fetchAllInBatches<{ grupo_id: string; beneficiario_id: string }>((bFrom, bTo) =>
        sb
          .from('beneficiario_grupos')
          .select('grupo_id, beneficiario_id, beneficiarios!inner(id)')
          .in('grupo_id', turmaIds)
          .eq('status', 'ativo')
          .is('deleted_at', null)
          .is('beneficiarios.deleted_at', null)
          .order('id', { ascending: true })
          .range(bFrom, bTo),
      );
      for (const v of vinculos) {
        const aid = ativPorTurma.get(v.grupo_id);
        if (aid && v.beneficiario_id) {
          beneficiariosPorAtiv.get(aid)?.add(v.beneficiario_id);
        }
      }
    }

    const out: Record<string, AtividadeVinculosResumo> = {};
    for (const aid of atividadeIds) {
      out[aid] = {
        nucleosCount: nucleosPorAtiv.get(aid)?.size ?? 0,
        turmasCount: turmasPorAtiv.get(aid)?.size ?? 0,
        beneficiariosCount: beneficiariosPorAtiv.get(aid)?.size ?? 0,
      };
    }
    return out;
  },
  async detalhesVinculos(atividadeId: string): Promise<AtividadeDetalhesVinculos> {
    const sb = await getSupabase();

    type NucleoLite = {
      id: string;
      identificacao: string;
      cidade: string | null;
      estado: string | null;
      deleted_at: string | null;
    };
    type TurmaDetalheRow = {
      id: string;
      nome: string;
      nucleo_id: string;
      vagas_totais: number | null;
      nucleos: NucleoLite | NucleoLite[] | null;
    };
    type NaDetalheRow = {
      nucleos: NucleoLite | NucleoLite[] | null;
    };

    const [turmasRes, naRes] = await Promise.all([
      sb
        .from('grupos')
        .select('id, nome, nucleo_id, vagas_totais, nucleos(id, identificacao, cidade, estado, deleted_at)')
        .eq('atividade_id', atividadeId)
        .is('deleted_at', null)
        .order('nome', { ascending: true }),
      sb
        .from('nucleo_atividades')
        .select('nucleos!inner(id, identificacao, cidade, estado, deleted_at)')
        .eq('atividade_id', atividadeId)
        .is('nucleos.deleted_at', null),
    ]);

    if (turmasRes.error) throw turmasRes.error;
    if (naRes.error) throw naRes.error;

    const nucleoMap = new Map<string, { id: string; nome: string; cidade?: string; estado?: string }>();
    const addNucleo = (n: NucleoLite | NucleoLite[] | null) => {
      const item = Array.isArray(n) ? n[0] : n;
      if (!item || item.deleted_at || nucleoMap.has(item.id)) return;
      nucleoMap.set(item.id, {
        id: item.id,
        nome: item.identificacao,
        cidade: item.cidade ?? undefined,
        estado: item.estado ?? undefined,
      });
    };

    for (const row of (naRes.data ?? []) as NaDetalheRow[]) {
      addNucleo(row.nucleos);
    }

    const turmas: AtividadeDetalhesVinculos['turmas'] = [];
    const turmaIds: string[] = [];
    for (const t of (turmasRes.data ?? []) as TurmaDetalheRow[]) {
      addNucleo(t.nucleos);
      const nObj = Array.isArray(t.nucleos) ? t.nucleos[0] : t.nucleos;
      turmaIds.push(t.id);
      turmas.push({
        id: t.id,
        nome: t.nome,
        nucleoId: t.nucleo_id,
        nucleoNome: nObj && !nObj.deleted_at ? nObj.identificacao : undefined,
        vagasTotais: t.vagas_totais ?? 0,
      });
    }

    let beneficiariosCount = 0;
    if (turmaIds.length > 0) {
      const vinculos = await fetchAllInBatches<{ beneficiario_id: string }>((bFrom, bTo) =>
        sb
          .from('beneficiario_grupos')
          .select('beneficiario_id, beneficiarios!inner(id)')
          .in('grupo_id', turmaIds)
          .eq('status', 'ativo')
          .is('deleted_at', null)
          .is('beneficiarios.deleted_at', null)
          .order('id', { ascending: true })
          .range(bFrom, bTo),
      );
      beneficiariosCount = new Set(vinculos.map((v) => v.beneficiario_id).filter(Boolean)).size;
    }

    const nucleos = Array.from(nucleoMap.values()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    return { nucleos, turmas, beneficiariosCount };
  },
  async create(body: Record<string, unknown>): Promise<AtividadeApi> {
    const sb = createClient();
    const { data, error } = await sb.from('atividades').insert(toAtividadeRow(body)).select('*, atividade_turnos(*), atividade_perguntas(*)').single();
    if (error) throw error;
    return mapAtividade(data);
  },
  async update(id: string, body: Record<string, unknown>): Promise<AtividadeApi> {
    const sb = createClient();
    const { data, error } = await sb.from('atividades').update(toAtividadeRow(body)).eq('id', id).select('*, atividade_turnos(*), atividade_perguntas(*)').single();
    if (error) throw error;
    return mapAtividade(data);
  },
  async remove(id: string): Promise<void> {
    const sb = createClient();
    const { error } = await sb.from('atividades').update({ deleted_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
  },
  async listOpcoes(): Promise<{ id: string; nome: string }[]> {
    return fetchOpcoesTabela('atividades');
  },
};

function toAtividadeRow(b: Record<string, unknown>): Database['public']['Tables']['atividades']['Insert'] {
  return {
    nome: b.nome as string,
    descricao: b.descricao as string | null | undefined,
    disponivel_pre_inscricao: b.disponivelPreInscricao as boolean | undefined,
    tipo_aprovacao: b.tipoAprovacao as Database['public']['Enums']['tipo_aprovacao'] | undefined,
    idade_minima: b.idadeMinima as number | null | undefined,
    idade_maxima: b.idadeMaxima as number | null | undefined,
    nucleo_id: uuidOrNull(b.nucleoId) as any,
    termo_grupo: (b.termoGrupo as string) || 'Turma',
    termo_sessao: (b.termoSessao as string) || 'Treino',
    termo_responsavel: (b.termoResponsavel as string) || 'Professor',
    termo_participante: (b.termoParticipante as string) || 'Aluno',
  } as any;
}

// ── Grupos ───────────────────────────────────────────────────────────────

const GRUPO_SELECT = '*, nucleos(*), atividades(*), grupo_responsaveis(*, funcionarios(nome_completo)), grupo_horarios(*, nucleos(id, identificacao), atividades(*), funcionarios(id, nome_completo)), faixas_etarias(*)';
const TURMA_SELECT = GRUPO_SELECT;

export const gruposApi = {
  async list(p?: QP): Promise<Paginated<TurmaApi>> {
    const sb = await getSupabase();
    const { page, limit, from, to } = paginar(num(p?.page), num(p?.limit));
    let q = sb.from('grupos').select(GRUPO_SELECT, { count: 'exact' }).is('deleted_at', null);
    if (p?.busca) q = q.ilike('nome', `%${p.busca}%`);
    if (p?.nucleoId) q = q.eq('nucleo_id', String(p.nucleoId));
    if (p?.nucleoIds && Array.isArray(p.nucleoIds) && p.nucleoIds.length > 0) q = q.in('nucleo_id', p.nucleoIds);
    if (p?.atividadeId) q = q.eq('atividade_id', String(p.atividadeId));
    if (bool(p?.exclusiva) !== undefined) q = q.eq('exclusiva', bool(p?.exclusiva)!);
    
    const { data, count, error } = await q.order('created_at', { ascending: false }).range(from, to);
    if (error) throw error;

    const rows = data ?? [];
    if (rows.length > 0) {
      const ids = rows.map((r: any) => r.id);
      const bts = await fetchAllInBatches<{ grupo_id: string }>((bFrom, bTo) =>
        sb
          .from('beneficiario_grupos')
          .select('grupo_id, beneficiarios!inner(id)')
          .in('grupo_id', ids)
          .eq('status', 'ativo')
          .is('deleted_at', null)
          .is('beneficiarios.deleted_at', null)
          .order('id', { ascending: true })
          .range(bFrom, bTo)
      );
      const ocupadosMap = new Map<string, number>();
      for (const bt of bts) {
        const gid = bt.grupo_id;
        ocupadosMap.set(gid, (ocupadosMap.get(gid) ?? 0) + 1);
      }
      for (const r of rows as any[]) {
        r._vagasOcupadas = ocupadosMap.get(r.id) ?? 0;
      }
    }
    return { data: (rows as any[]).map(mapTurma), total: count ?? 0, page, limit };
  },
  async get(id: string): Promise<TurmaApi> {
    const sb = await getSupabase();
    const { data, error } = await sb
      .from('grupos')
      .select(GRUPO_SELECT)
      .eq('id', id)
      .is('deleted_at', null)
      .single();
    if (error) throw error;
    if (data) {
      const { count: ocupadasCount, error: errCount } = await sb
        .from('beneficiario_grupos')
        .select('id, beneficiarios!inner(id)', { count: 'exact', head: true })
        .eq('grupo_id', id)
        .eq('status', 'ativo')
        .is('deleted_at', null)
        .is('beneficiarios.deleted_at', null);
      if (errCount) throw errCount;
      (data as any)._vagasOcupadas = ocupadasCount ?? 0;
    }
    return mapTurma(data);
  },
  async create(body: Record<string, unknown>): Promise<TurmaApi> {
    const sb = createClient();
    const { data, error } = await sb.from('grupos').insert(toTurmaRow(body)).select(GRUPO_SELECT).single();
    if (error) throw error;
    return mapTurma(data);
  },
  async update(id: string, body: Record<string, unknown>): Promise<TurmaApi> {
    const sb = createClient();
    const { data, error } = await sb.from('grupos').update(toTurmaRow(body)).eq('id', id).select(GRUPO_SELECT).single();
    if (error) throw error;
    return mapTurma(data);
  },
  async remove(id: string): Promise<void> {
    const sb = createClient();
    const { error } = await sb.from('grupos').update({ deleted_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
  },
  async setResponsaveis(turmaId: string, funcionarioIds: string[]): Promise<void> {
    const sb = createClient();
    const { error: delErr } = await sb.from('grupo_responsaveis').delete().eq('grupo_id', turmaId);
    if (delErr) throw delErr;
    if (funcionarioIds.length === 0) return;
    const { error } = await sb.from('grupo_responsaveis').insert(
      funcionarioIds.map((funcionario_id) => ({ grupo_id: turmaId, funcionario_id })),
    );
    if (error) throw error;
  },
  async setHorarios(turmaId: string, slots: any[]): Promise<void> {
    const sb = createClient();
    // Em vez de deletar fisicamente da quadra/núcleo, desvincula a turma tornando os blocos anteriores vagos
    await (sb.from('grupo_horarios' as any) as any)
      .update({ grupo_id: null })
      .eq('grupo_id', turmaId);

    if (!slots || slots.length === 0) return;

    // Buscar nucleo_id do grupo para herança padrão
    const { data: turmaData } = await sb.from('grupos').select('nucleo_id').eq('id', turmaId).single();
    const nucleoPadraoId = turmaData?.nucleo_id || null;

    const KEY_TO_DIA: Record<string, number> = {
      Dom: 0, Seg: 1, Ter: 2, Qua: 3, Qui: 4, Sex: 5, Sáb: 6
    };

    const slotsComId = slots.filter((s) => Boolean(s.id));
    const slotsSemId = slots.filter((s) => !s.id);

    // Atualiza blocos existentes para alocar esta turma
    for (const s of slotsComId) {
      const tipoRecorrencia = s.tipoRecorrencia || 'semanal';
      let diaSemana = s.dia ? KEY_TO_DIA[s.dia] : undefined;
      if (diaSemana === undefined && (tipoRecorrencia === 'semanal' || tipoRecorrencia === 'mensal_dia_semana')) {
        diaSemana = 1;
      }
      const inicioStr = typeof s.horaInicio === 'string' && s.horaInicio.includes(':')
        ? s.horaInicio
        : `${String(s.inicio ?? 8).padStart(2, '0')}:00:00`;
      const fimStr = typeof s.horaFim === 'string' && s.horaFim.includes(':')
        ? s.horaFim
        : `${String(s.fim ?? 9).padStart(2, '0')}:00:00`;

      await (sb.from('grupo_horarios' as any) as any)
        .update({
          grupo_id: turmaId,
          dia_semana: (tipoRecorrencia === 'pontual' || tipoRecorrencia === 'mensal_dia_fixo') ? (diaSemana ?? null) : (diaSemana ?? 1),
          hora_inicio: inicioStr.length === 5 ? `${inicioStr}:00` : inicioStr,
          hora_fim: fimStr.length === 5 ? `${fimStr}:00` : fimStr,
          nucleo_id: s.nucleoId || nucleoPadraoId,
          atividade_id: s.atividadeId || null,
          responsavel_id: s.responsavelId || null,
          tipo_recorrencia: tipoRecorrencia,
          dia_mes: tipoRecorrencia === 'mensal_dia_fixo' ? (Number(s.diaMes) || 1) : null,
          ordem_semana_mes: tipoRecorrencia === 'mensal_dia_semana' ? (Number(s.ordemSemanaMes) || 1) : null,
          ajuste_fim_de_semana: s.ajusteFimDeSemana || 'manter',
          data_especifica: tipoRecorrencia === 'pontual' ? (s.dataEspecifica || null) : null,
          grupos_adicionais_ids: Array.isArray(s.gruposAdicionaisIds) ? s.gruposAdicionaisIds : [],
        })
        .eq('id', s.id);
    }

    // Insere novos blocos criados diretamente na turma
    if (slotsSemId.length > 0) {
      const rows = slotsSemId.map((s) => {
        const tipoRecorrencia = s.tipoRecorrencia || 'semanal';
        let diaSemana = s.dia ? KEY_TO_DIA[s.dia] : undefined;
        if (diaSemana === undefined && (tipoRecorrencia === 'semanal' || tipoRecorrencia === 'mensal_dia_semana')) {
          diaSemana = 1;
        }

        const inicioStr = typeof s.horaInicio === 'string' && s.horaInicio.includes(':')
          ? s.horaInicio
          : `${String(s.inicio ?? 8).padStart(2, '0')}:00:00`;
        const fimStr = typeof s.horaFim === 'string' && s.horaFim.includes(':')
          ? s.horaFim
          : `${String(s.fim ?? 9).padStart(2, '0')}:00:00`;

        return {
          grupo_id: turmaId,
          dia_semana: (tipoRecorrencia === 'pontual' || tipoRecorrencia === 'mensal_dia_fixo') ? (diaSemana ?? null) : (diaSemana ?? 1),
          hora_inicio: inicioStr.length === 5 ? `${inicioStr}:00` : inicioStr,
          hora_fim: fimStr.length === 5 ? `${fimStr}:00` : fimStr,
          nucleo_id: s.nucleoId || nucleoPadraoId,
          atividade_id: s.atividadeId || null,
          responsavel_id: s.responsavelId || null,
          tipo_recorrencia: tipoRecorrencia,
          dia_mes: tipoRecorrencia === 'mensal_dia_fixo' ? (Number(s.diaMes) || 1) : null,
          ordem_semana_mes: tipoRecorrencia === 'mensal_dia_semana' ? (Number(s.ordemSemanaMes) || 1) : null,
          ajuste_fim_de_semana: s.ajusteFimDeSemana || 'manter',
          data_especifica: tipoRecorrencia === 'pontual' ? (s.dataEspecifica || null) : null,
          grupos_adicionais_ids: Array.isArray(s.gruposAdicionaisIds) ? s.gruposAdicionaisIds : [],
        };
      });

      const { error } = await sb.from('grupo_horarios' as any).insert(rows as any);
      if (error) throw error;
    }
  },
  async matricular(turmaId: string, beneficiarioId: string): Promise<void> {
    const sb = createClient();
    const { error } = await sb.rpc('matricular_beneficiario' as any, {
      p_turma_id: turmaId,
      p_beneficiario_id: beneficiarioId,
    });
    if (error) {
      const { error: errIns } = await sb.from('beneficiario_grupos').insert({
        grupo_id: turmaId,
        beneficiario_id: beneficiarioId,
      });
      if (errIns && !errIns.message?.includes('duplicate key')) throw errIns;
    }
  },
  async desmatricular(turmaId: string, beneficiarioId: string): Promise<void> {
    const sb = createClient();
    const { error } = await sb.rpc('desmatricular_beneficiario' as any, {
      p_turma_id: turmaId,
      p_beneficiario_id: beneficiarioId,
    });
    if (error) throw error;
  },
  async migrar(beneficiarioId: string, turmaOrigemId: string, turmaDestinoId: string): Promise<void> {
    const sb = createClient();
    const { error } = await sb.rpc('migrar_beneficiario_turma' as any, {
      p_beneficiario_id: beneficiarioId,
      p_turma_origem: turmaOrigemId,
      p_turma_destino: turmaDestinoId,
    });
    if (error) throw error;
  },
  async listarBeneficiarios(turmaId: string): Promise<BeneficiarioApi[]> {
    const sb = createClient();
    const { data: bTurmas, error } = await (sb.from('beneficiario_grupos') as any)
      .select(`
        grupo_id,
        beneficiarios(*, nucleos(identificacao))
      `)
      .eq('grupo_id', turmaId)
      .is('deleted_at', null)
      .eq('status', 'ativo');

    if (error) throw error;
    return (bTurmas ?? [])
      .map((bt: any) => bt.beneficiarios ? mapBeneficiario(bt.beneficiarios) : null)
      .filter(Boolean) as BeneficiarioApi[];
  },
  async sincronizarConferenciaEnturmacao(
    turmaId: string,
    beneficiarioIds: string[]
  ): Promise<{ sucesso: boolean; totalConfirmados: number; totalTransferidos: number }> {
    const sb = createClient();
    const { data, error } = await (sb as any).rpc('conferir_e_enturmar_beneficiarios', {
      p_turma_id: turmaId,
      p_beneficiario_ids: beneficiarioIds,
    });

    if (error) {
      console.warn('[sincronizarConferenciaEnturmacao RPC error, fallback]', error);
      if (beneficiarioIds.length > 0) {
        try {
          const { data: grupoRow } = await (sb.from('grupos') as any)
            .select('nucleo_id')
            .eq('id', turmaId)
            .maybeSingle();

          if (grupoRow?.nucleo_id) {
            const { data: gruposNucleo } = await (sb.from('grupos') as any)
              .select('id')
              .eq('nucleo_id', grupoRow.nucleo_id)
              .neq('id', turmaId);
            const outrosGrupoIds = (gruposNucleo ?? []).map((g: any) => g.id).filter(Boolean);
            if (outrosGrupoIds.length > 0) {
              await (sb.from('beneficiario_grupos') as any)
                .update({
                  status: 'transferido',
                  data_evasao: getDataHojeBrasil(),
                  updated_at: new Date().toISOString(),
                })
                .in('beneficiario_id', beneficiarioIds)
                .in('grupo_id', outrosGrupoIds)
                .eq('status', 'ativo')
                .is('deleted_at', null);
            }
          }

          await (sb.from('beneficiario_grupos') as any)
            .update({
              status: 'evadido',
              data_evasao: getDataHojeBrasil(),
              updated_at: new Date().toISOString(),
            })
            .eq('grupo_id', turmaId)
            .eq('status', 'ativo')
            .is('deleted_at', null)
            .not('beneficiario_id', 'in', `(${beneficiarioIds.join(',')})`);
        } catch (eDesv) {
          console.warn('[fallback desvinculacao error]', eDesv);
        }

        // Preservar data_matricula de vínculos já ativos e evitar sobrescrita desnecessária
        const { data: existentes } = await sb
          .from('beneficiario_grupos')
          .select('beneficiario_id, status, data_matricula, deleted_at, data_evasao')
          .eq('grupo_id', turmaId)
          .in('beneficiario_id', beneficiarioIds);

        const existMap = new Map(
          (existentes ?? []).map((r) => [r.beneficiario_id, r])
        );
        const hoje = getDataHojeBrasil();

        const rows = beneficiarioIds
          .filter((bId) => {
            const ex = existMap.get(bId);
            return (
              !ex ||
              ex.status !== 'ativo' ||
              ex.deleted_at !== null ||
              ex.data_evasao !== null ||
              !ex.data_matricula
            );
          })
          .map((bId) => {
            const ex = existMap.get(bId);
            const jaAtivo = ex && ex.status === 'ativo' && ex.deleted_at === null;
            return {
              grupo_id: turmaId,
              beneficiario_id: bId,
              status: 'ativo' as const,
              data_matricula: jaAtivo ? (ex.data_matricula || hoje) : hoje,
              data_evasao: null,
              deleted_at: null,
            };
          });

        if (rows.length > 0) {
          await sb.from('beneficiario_grupos').upsert(rows, {
            onConflict: 'beneficiario_id,grupo_id',
          });
        }
      }
      return { sucesso: true, totalConfirmados: beneficiarioIds.length, totalTransferidos: 0 };
    }

    return {
      sucesso: Boolean(data?.sucesso),
      totalConfirmados: Number(data?.total_confirmados ?? beneficiarioIds.length),
      totalTransferidos: Number(data?.total_transferidos ?? 0),
    };
  },
};

export const turmasApi = gruposApi;
export const grupoHorariosApi = {
  async list(params?: { nucleoId?: string; grupoId?: string; responsavelId?: string } | string): Promise<HorarioTurmaApi[]> {
    const sb = await getSupabase();
    let q = sb.from('grupo_horarios').select('*, nucleos(*), atividades(*), funcionarios(*), grupos(id, nome)');
    
    if (typeof params === 'string') {
      q = q.eq('grupo_id', params);
    } else if (params) {
      if (params.nucleoId) q = q.eq('nucleo_id', params.nucleoId);
      if (params.grupoId) q = q.eq('grupo_id', params.grupoId);
      if (params.responsavelId) q = q.eq('responsavel_id', params.responsavelId);
    }

    const { data, error } = await q;
    if (error) throw error;

    return (data ?? []).map((th: any) => {
      const inicioHour = parseInt(String(th.hora_inicio || '').split(':')[0], 10);
      const fimHour = parseInt(String(th.hora_fim || '').split(':')[0], 10);
      const duracaoHoras = (!isNaN(fimHour) && !isNaN(inicioHour) && fimHour > inicioHour) ? (fimHour - inicioHour) : 1;
      return {
        id: th.id,
        dia: th.dia_semana != null ? (DIA_KEY_MAP[th.dia_semana] || 'Seg') : 'Seg',
        diaSemana: th.dia_semana ?? undefined,
        dia_semana: th.dia_semana ?? undefined,
        inicio: isNaN(inicioHour) ? 8 : inicioHour,
        fim: isNaN(fimHour) ? 10 : fimHour,
        horaInicio: th.hora_inicio || undefined,
        horaFim: th.hora_fim || undefined,
        duracaoHoras,
        duracaoMinutos: duracaoHoras * 60,
        grupoId: th.grupo_id || null,
        grupoNome: th.grupos?.nome || undefined,
        turmaId: th.grupo_id || null,
        turmaNome: th.grupos?.nome || undefined,
        nucleoId: th.nucleo_id || undefined,
        nucleoNome: th.nucleos?.identificacao || undefined,
        atividadeId: th.atividade_id || undefined,
        atividadeNome: th.atividades?.nome || undefined,
        atividade: th.atividades ? mapAtividade(th.atividades) : undefined,
        responsavelId: th.responsavel_id || undefined,
        responsavelNome: th.funcionarios?.nome_completo || undefined,
        tipoRecorrencia: (th.tipo_recorrencia as TipoRecorrencia) || 'semanal',
        diaMes: th.dia_mes ?? undefined,
        ordemSemanaMes: th.ordem_semana_mes ?? undefined,
        ajusteFimDeSemana: (th.ajuste_fim_de_semana as AjusteFimDeSemana) || 'manter',
        dataEspecifica: th.data_especifica || undefined,
        gruposAdicionaisIds: Array.isArray(th.grupos_adicionais_ids) ? th.grupos_adicionais_ids : [],
      };
    });
  },
  async create(body: Partial<HorarioTurmaApi>): Promise<any> {
    const sb = createClient();
    const KEY_TO_DIA: Record<string, number> = {
      Dom: 0, Seg: 1, Ter: 2, Qua: 3, Qui: 4, Sex: 5, Sáb: 6
    };
    const tipo = body.tipoRecorrencia || 'semanal';
    const row = {
      nucleo_id: body.nucleoId,
      grupo_id: body.grupoId || body.turmaId || null,
      atividade_id: body.atividadeId || null,
      responsavel_id: body.responsavelId || null,
      dia_semana: body.dia ? KEY_TO_DIA[body.dia] ?? 1 : 1,
      hora_inicio: body.horaInicio || `${String(body.inicio || 8).padStart(2, '0')}:00:00`,
      hora_fim: body.horaFim || `${String(body.fim || 9).padStart(2, '0')}:00:00`,
      tipo_recorrencia: tipo,
      dia_mes: tipo === 'mensal_dia_fixo' ? Number(body.diaMes) : null,
      ordem_semana_mes: tipo === 'mensal_dia_semana' ? Number(body.ordemSemanaMes) : null,
      ajuste_fim_de_semana: body.ajusteFimDeSemana || 'manter',
      data_especifica: tipo === 'pontual' ? (body.dataEspecifica || null) : null,
      grupos_adicionais_ids: Array.isArray(body.gruposAdicionaisIds) ? body.gruposAdicionaisIds : [],
    };
    const { data, error } = await sb.from('grupo_horarios' as any).insert(row as any).select().single();
    if (error) throw error;
    return data;
  },
  async update(id: string, body: Partial<HorarioTurmaApi>): Promise<any> {
    const sb = createClient();
    const KEY_TO_DIA: Record<string, number> = {
      Dom: 0, Seg: 1, Ter: 2, Qua: 3, Qui: 4, Sex: 5, Sáb: 6
    };
    const row: any = {};
    if (body.nucleoId !== undefined) row.nucleo_id = body.nucleoId;
    if (body.grupoId !== undefined) row.grupo_id = body.grupoId;
    if (body.turmaId !== undefined) row.grupo_id = body.turmaId;
    if (body.atividadeId !== undefined) row.atividade_id = body.atividadeId;
    if (body.responsavelId !== undefined) row.responsavel_id = body.responsavelId;
    if (body.dia !== undefined) row.dia_semana = KEY_TO_DIA[body.dia] ?? 1;
    if (body.horaInicio !== undefined) row.hora_inicio = body.horaInicio;
    if (body.horaFim !== undefined) row.hora_fim = body.horaFim;
    if (body.tipoRecorrencia !== undefined) row.tipo_recorrencia = body.tipoRecorrencia;
    if (body.diaMes !== undefined) row.dia_mes = body.diaMes;
    if (body.ordemSemanaMes !== undefined) row.ordem_semana_mes = body.ordemSemanaMes;
    if (body.ajusteFimDeSemana !== undefined) row.ajuste_fim_de_semana = body.ajusteFimDeSemana;
    if (body.dataEspecifica !== undefined) row.data_especifica = body.dataEspecifica;
    if (body.gruposAdicionaisIds !== undefined) row.grupos_adicionais_ids = body.gruposAdicionaisIds;

    const { data, error } = await sb.from('grupo_horarios' as any).update(row).eq('id', id).select().single();
    if (error) throw error;
    return data;
  },
  async remove(id: string): Promise<void> {
    const sb = createClient();
    const { error } = await sb.from('grupo_horarios').delete().eq('id', id);
    if (error) throw error;
  },
  async alocarTurma(blocoId: string, turmaId: string | null): Promise<void> {
    const sb = createClient();
    const { error } = await sb.from('grupo_horarios' as any).update({ grupo_id: turmaId }).eq('id', blocoId);
    if (error) throw error;
  },
  async setHorariosDoNucleo(nucleoId: string, blocos: any[]): Promise<void> {
    const sb = createClient();
    const { error: delErr } = await sb.from('grupo_horarios').delete().eq('nucleo_id', nucleoId);
    if (delErr) throw delErr;
    if (!blocos || blocos.length === 0) return;
    const KEY_TO_DIA: Record<string, number> = {
      Dom: 0, Seg: 1, Ter: 2, Qua: 3, Qui: 4, Sex: 5, Sáb: 6
    };
    const rows = blocos.map((s) => {
      const tipo = s.tipoRecorrencia || 'semanal';
      let diaSemana = s.dia ? KEY_TO_DIA[s.dia] : undefined;
      if (diaSemana === undefined && (tipo === 'semanal' || tipo === 'mensal_dia_semana')) {
        diaSemana = 1;
      }
      return {
        nucleo_id: nucleoId,
        grupo_id: s.grupoId || s.turmaId || null,
        atividade_id: s.atividadeId || null,
        responsavel_id: s.responsavelId || null,
        dia_semana: (tipo === 'pontual' || tipo === 'mensal_dia_fixo') ? (diaSemana ?? null) : (diaSemana ?? 1),
        hora_inicio: s.horaInicio || `${String(s.inicio || 8).padStart(2, '0')}:00:00`,
        hora_fim: s.horaFim || `${String(s.fim || 9).padStart(2, '0')}:00:00`,
        tipo_recorrencia: tipo,
        dia_mes: tipo === 'mensal_dia_fixo' ? Number(s.diaMes) : null,
        ordem_semana_mes: tipo === 'mensal_dia_semana' ? Number(s.ordemSemanaMes) : null,
        ajuste_fim_de_semana: s.ajusteFimDeSemana || 'manter',
        data_especifica: tipo === 'pontual' ? (s.dataEspecifica || null) : null,
        grupos_adicionais_ids: Array.isArray(s.gruposAdicionaisIds) ? s.gruposAdicionaisIds : [],
      };
    });
    const { error } = await sb.from('grupo_horarios' as any).insert(rows as any);
    if (error) throw error;
  }
};
export const turmaHorariosApi = grupoHorariosApi;

function toTurmaRow(b: Record<string, unknown>): any {
  return {
    nome: b.nome as string,
    tipo: (b.tipo as Database['public']['Enums']['tipo_turma']) ?? 'regular',
    identificador: (b.identificador as string) || null,
    nucleo_id: b.nucleoId as string,
    atividade_id: b.atividadeId as string,
    faixa_etaria_id: ((b.faixaEtariaId || b.categoriaId) as string) || null,
    idade_minima: b.idadeMinima != null ? Number(b.idadeMinima) : null,
    idade_maxima: b.idadeMaxima != null ? Number(b.idadeMaxima) : null,
    vagas_totais: b.vagasTotais as number | undefined,
    permitir_fila_espera: (b.permitirFilaEspera as boolean) ?? true,
    exclusiva: b.exclusiva as boolean | undefined,
    status_inicial: b.statusInicial as Database['public']['Enums']['status_inscricao'] | undefined,
    data_inicio: b.dataInicio as string | null | undefined,
    data_fim: b.dataFim as string | null | undefined,
  };
}

// ── Beneficiários ────────────────────────────────────────────────────────

function dataNascimentoMaxima(idadeMinima: number): string {
  const [ano, mes, dia] = getDataHojeBrasil().split('-').map(Number);
  const d = new Date(Date.UTC(ano - idadeMinima, mes - 1, dia));
  return d.toISOString().slice(0, 10);
}

function dataNascimentoMinima(idadeMaxima: number): string {
  const [ano, mes, dia] = getDataHojeBrasil().split('-').map(Number);
  const d = new Date(Date.UTC(ano - idadeMaxima - 1, mes - 1, dia + 1));
  return d.toISOString().slice(0, 10);
}

function buildCpfWildcard(digitos: string): string {
  const partes: string[] = [];
  for (let i = 0; i < digitos.length && i < 11; i += 3) {
    partes.push(digitos.slice(i, i + 3));
  }
  return partes.join('%');
}

function buildCpfOrClauses(rawTerm: string): string[] {
  const termo = rawTerm.trim().replace(/[,()*%\\]/g, '').trim();
  if (!termo) return [];
  const clauses = new Set<string>([
    `cpf.ilike.%${termo}%`,
    `cpf_responsavel.ilike.%${termo}%`,
  ]);
  const digitos = termo.replace(/\D/g, '');
  if (digitos.length >= 3) {
    clauses.add(`cpf.ilike.%${digitos}%`);
    clauses.add(`cpf_responsavel.ilike.%${digitos}%`);
    if (digitos.length >= 4) {
      const curinga = buildCpfWildcard(digitos);
      clauses.add(`cpf.ilike.%${curinga}%`);
      clauses.add(`cpf_responsavel.ilike.%${curinga}%`);
    }
    if (digitos.length === 11) {
      const cpfFmt = `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9, 11)}`;
      clauses.add(`cpf.ilike.%${cpfFmt}%`);
      clauses.add(`cpf_responsavel.ilike.%${cpfFmt}%`);
    }
  }
  return Array.from(clauses);
}

async function resolverBeneficiarioIdsFiltro(
  sb: Awaited<ReturnType<typeof getSupabase>>,
  p?: QP,
): Promise<{ ids: string[] | null; vazio: boolean }> {
  if (p?.turmaId || p?.grupoId) {
    const gid = String(p?.turmaId || p?.grupoId);
    const vinculos = await fetchAllInBatches<{ beneficiario_id: string }>((from, to) =>
      sb
        .from('beneficiario_grupos')
        .select('beneficiario_id')
        .eq('grupo_id', gid)
        .eq('status', 'ativo')
        .is('deleted_at', null)
        .order('id', { ascending: true })
        .range(from, to),
    );
    const ids = Array.from(new Set(vinculos.map((v) => v.beneficiario_id).filter(Boolean)));
    return { ids, vazio: ids.length === 0 };
  }

  if (p?.atividadeId) {
    const { data: turmas, error: eT } = await sb
      .from('grupos')
      .select('id')
      .eq('atividade_id', String(p.atividadeId))
      .is('deleted_at', null);
    if (eT) throw eT;
    const turmaIds = (turmas ?? []).map((t) => t.id);
    if (turmaIds.length === 0) return { ids: [], vazio: true };
    const vinculos = await fetchAllInBatches<{ beneficiario_id: string }>((from, to) =>
      sb
        .from('beneficiario_grupos')
        .select('beneficiario_id')
        .in('grupo_id', turmaIds)
        .eq('status', 'ativo')
        .is('deleted_at', null)
        .order('id', { ascending: true })
        .range(from, to),
    );
    const ids = Array.from(new Set(vinculos.map((v) => v.beneficiario_id).filter(Boolean)));
    return { ids, vazio: ids.length === 0 };
  }

  return { ids: null, vazio: false };
}

function aplicarFiltrosBeneficiario<TQuery extends {
  ilike: (col: string, val: string) => TQuery;
  eq: (col: string, val: string) => TQuery;
  in: (col: string, vals: string[]) => TQuery;
  lte: (col: string, val: string) => TQuery;
  gte: (col: string, val: string) => TQuery;
  or: (filters: string) => TQuery;
}>(
  q: TQuery,
  p: QP | undefined,
  beneficiarioIds: string[] | null,
): { query: TQuery; vazio: boolean } {
  let atual = q;

  if (typeof p?.nome === 'string' && p.nome.trim()) {
    const termoNome = p.nome.trim().replace(/[,()*%\\]/g, '').trim();
    if (termoNome) {
      const orClauses = [
        `nome_completo.ilike.%${termoNome}%`,
        `nome_social.ilike.%${termoNome}%`,
        `matricula.ilike.%${termoNome}%`,
      ];
      const digitos = termoNome.replace(/\D/g, '');
      if (digitos.length >= 3) {
        orClauses.push(...buildCpfOrClauses(termoNome));
      }
      atual = atual.or(Array.from(new Set(orClauses)).join(','));
    }
  }

  if (typeof p?.matricula === 'string' && p.matricula.trim()) {
    const mat = p.matricula.trim().replace(/[%\\]/g, '');
    if (mat) atual = atual.ilike('matricula', `%${mat}%`);
  }

  if (typeof p?.cpf === 'string' && p.cpf.trim()) {
    const cpfClauses = buildCpfOrClauses(p.cpf);
    if (cpfClauses.length > 0) {
      atual = atual.or(cpfClauses.join(','));
    }
  }

  if (p?.status) atual = atual.eq('status', String(p.status));
  if (p?.tipoMatricula) atual = atual.eq('tipo_matricula', String(p.tipoMatricula));
  if (p?.nucleoId) atual = atual.eq('nucleo_id', String(p.nucleoId));
  if (Array.isArray(p?.nucleoIds)) {
    const idsNucleos = p.nucleoIds.filter((id): id is string => typeof id === 'string' && id.length > 0);
    if (idsNucleos.length === 0) return { query: atual, vazio: true };
    atual = atual.in('nucleo_id', idsNucleos);
  }
  if (beneficiarioIds) atual = atual.in('id', beneficiarioIds);

  const idadeMin = num(p?.idadeMin);
  const idadeMax = num(p?.idadeMax);
  if (idadeMin !== undefined) atual = atual.lte('data_nascimento', dataNascimentoMaxima(idadeMin));
  if (idadeMax !== undefined) atual = atual.gte('data_nascimento', dataNascimentoMinima(idadeMax));

  return { query: atual, vazio: false };
}

export const beneficiariosApi = {
  async list(p?: QP): Promise<Paginated<BeneficiarioApi>> {
    const sb = await getSupabase();
    const { page, limit, from, to } = paginar(num(p?.page), num(p?.limit));
    const resIds = await resolverBeneficiarioIdsFiltro(sb, p);
    if (resIds.vazio) return { data: [], total: 0, page, limit };

    const BENEFICIARIO_FULL_SELECT = '*, nucleos(*), beneficiario_grupos(*, grupos(*, nucleos(*), atividades(*)))';
    const baseQ = sb.from('beneficiarios').select(BENEFICIARIO_FULL_SELECT, { count: 'exact' }).is('deleted_at', null);
    const filtered = aplicarFiltrosBeneficiario(baseQ, p, resIds.ids);
    if (filtered.vazio) return { data: [], total: 0, page, limit };

    const { data, count, error } = await filtered.query
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, to);
    if (error) throw error;
    return { data: (data ?? []).map(mapBeneficiario), total: count ?? 0, page, limit };
  },
  async resumo(p?: Omit<QP, 'page' | 'limit' | 'status'>): Promise<{
    total: number;
    ativos: number;
    pendentes: number;
    inativos: number;
  }> {
    const sb = await getSupabase();
    const resIds = await resolverBeneficiarioIdsFiltro(sb, p);
    if (resIds.vazio) return { total: 0, ativos: 0, pendentes: 0, inativos: 0 };

    const contarStatus = async (status?: string): Promise<number> => {
      const baseQ = sb.from('beneficiarios').select('id', { count: 'exact', head: true }).is('deleted_at', null);
      const filtered = aplicarFiltrosBeneficiario(baseQ, status ? { ...p, status } : p, resIds.ids);
      if (filtered.vazio) return 0;
      const { count, error } = await filtered.query;
      if (error) throw error;
      return count ?? 0;
    };

    const [total, ativos, pendentes, inativos] = await Promise.all([
      contarStatus(),
      contarStatus('ativo'),
      contarStatus('pendente'),
      contarStatus('inativo'),
    ]);
    return { total, ativos, pendentes, inativos };
  },
  async listAll(p?: Omit<QP, 'page' | 'limit'>): Promise<BeneficiarioApi[]> {
    const sb = await getSupabase();
    const resIds = await resolverBeneficiarioIdsFiltro(sb, p);
    if (resIds.vazio) return [];

    const BENEFICIARIO_FULL_SELECT = '*, nucleos(*), beneficiario_grupos(*, grupos(*, nucleos(*), atividades(*)))';

    const buildQuery = (selectStr: string, from: number, to: number) => {
      const baseQ = sb.from('beneficiarios').select(selectStr).is('deleted_at', null);
      return aplicarFiltrosBeneficiario(baseQ, p, resIds.ids)
        .query.order('nome_completo', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to);
    };

    const probe = aplicarFiltrosBeneficiario(
      sb.from('beneficiarios').select('id').is('deleted_at', null),
      p,
      resIds.ids,
    );
    if (probe.vazio) return [];

    try {
      const data = await fetchAllInBatches((from, to) => buildQuery(BENEFICIARIO_FULL_SELECT, from, to));
      return data.map(mapBeneficiario);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      console.warn('[beneficiariosApi.listAll fallback]', msg);
      const dataFallback = await fetchAllInBatches((from, to) => buildQuery('*', from, to));
      return dataFallback.map(mapBeneficiario);
    }
  },
  async get(id: string): Promise<BeneficiarioApi> {
    const sb = await getSupabase();
    const BENEFICIARIO_FULL_SELECT = '*, nucleos(*), beneficiario_grupos(*, grupos(*, nucleos(*), atividades(*)))';
    const { data, error } = await sb
      .from('beneficiarios')
      .select(BENEFICIARIO_FULL_SELECT)
      .eq('id', id)
      .is('deleted_at', null)
      .single();
    if (error) throw error;
    return mapBeneficiario(data);
  },
  async create(body: Record<string, unknown>): Promise<BeneficiarioApi> {
    const sb = createClient();
    const { data, error } = await sb.from('beneficiarios').insert(toBeneficiarioRow(body)).select('*').single();
    if (error) throw error;
    return mapBeneficiario(data);
  },
  async update(id: string, body: Record<string, unknown>): Promise<BeneficiarioApi> {
    const sb = createClient();
    const patch = toBeneficiarioUpdateRow(body);
    const { data, error } = await sb
      .from('beneficiarios')
      .update(patch)
      .eq('id', id)
      .is('deleted_at', null)
      .select('*')
      .single();
    if (error) throw error;
    return mapBeneficiario(data);
  },
  async remove(id: string): Promise<void> {
    const sb = createClient();
    const { error } = await sb.from('beneficiarios').update({ deleted_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
  },

  async search(term: string, limit = 20): Promise<{ id: string; nomeCompleto: string; cpf?: string }[]> {
    const sb = await getSupabase();
    const { data, error } = await sb
      .from('beneficiarios')
      .select('id, nome_completo, cpf')
      .is('deleted_at', null)
      .ilike('nome_completo', `%${term}%`)
      .order('nome_completo', { ascending: true })
      .limit(limit);
    if (error) throw error;
    return (data ?? []).map((r: any) => ({
      id: r.id,
      nomeCompleto: r.nome_completo,
      cpf: r.cpf,
    }));
  },
};

function parseSexoDb(v: unknown): Database['public']['Enums']['sexo_beneficiario'] {
  const str = String(v || '').trim().toLowerCase();
  if (str === 'm' || str === 'masculino') return 'M';
  if (str === 'f' || str === 'feminino') return 'F';
  if (str === 'o' || str === 'outro' || str === 'outros') return 'O';
  return 'N';
}

function toBeneficiarioRow(b: Record<string, unknown>): Database['public']['Tables']['beneficiarios']['Insert'] {
  return {
    matricula: (b.matricula as string) || String(Math.floor(100000 + Math.random() * 900000)),
    nome_completo: b.nomeCompleto as string,
    nome_social: (b.nomeSocial as string) || null,
    data_nascimento: b.dataNascimento as string,
    sexo: parseSexoDb(b.sexo),
    pcd: b.pcd != null ? (b.pcd === true || b.pcd === 'true' || b.pcd === 'Sim') : false,
    tipo_pcd: (b.tipoPcd as string) || null,
    nucleo_id: uuidOrNull(b.nucleoId),
    status: (b.status as string) || 'ativo',
    tipo_matricula: (b.tipoMatricula as string) || 'interna',
    celular: (b.celular as string) || null,
    celular_responsavel: (b.celularResponsavel as string) || null,
    cep: (b.cep as string) || null,
    logradouro: (b.logradouro as string) || null,
    numero: (b.numero as string) || null,
    complemento: (b.complemento as string) || null,
    bairro: (b.bairro as string) || null,
    cidade: (b.cidade as string) || null,
    estado: (b.estado as string) || null,
    cpf: (b.cpf as string) || null,
    rg: (b.rg as string) || null,
    orgao_expedidor: ((b.orgaoExpedidor || b.orgaoEmissor) as string) || null,
    uf_expedidor: (b.ufExpedidor as string) || null,
    numero_nis: (b.numeroNis as string) || null,
    foto_url: (b.fotoUrl as string) || null,
    nome_responsavel: (b.nomeResponsavel as string) || null,
    cpf_responsavel: (b.cpfResponsavel as string) || null,
    rg_responsavel: (b.rgResponsavel as string) || null,
    email_responsavel: (b.emailResponsavel as string) || null,
    nome_mae: (b.nomeMae as string) || null,
    nome_pai: (b.nomePai as string) || null,
    mora_com: (b.moraCom as string) || null,
    raca: (b.raca as string) || null,
    email: (b.email as string) || null,
    telefone_residencial: (b.telefoneResidencial as string) || null,
    comorbidades: (b.comorbidades as string) || null,
    nivel_escolaridade: (b.nivelEscolaridade as string) || null,
    ocupacao_atual: (b.ocupacaoAtual as string) || null,
    situacao_moradia: (b.situacaoMoradia as string) || null,
    beneficio_socioassistencial: (b.beneficioSocioassistencial as string) || null,
    pessoas_em_casa: (b.pessoasEmCasa as string) || null,
    razoes_inscricao: (b.razoesInscricao as string) || null,
    observacoes: (b.observacoes as string) || null,
    tamanho_uniforme: (b.tamanhoUniforme as string) || null,
    uniforme_entregue: b.uniformeEntregue != null ? (b.uniformeEntregue === true || b.uniformeEntregue === 'true' || b.uniformeEntregue === 'Sim') : false,
    rede_ensino: (b.redeEnsino as string) || null,
    nome_escola: (b.nomeEscola as string) || null,
    turno_escolar: ((b.turnoEscolar || b.turno) as string) || null,
    segmento_escolar: ((b.segmentoEscolar || b.segmento) as string) || null,
    serie: (b.serie as string) || null,
    turma_escolar: (b.turmaEscolar as string) || null,
    codigo_atleta: (b.codigoAtleta as string) || null,
    origem: (b.origem as string) || 'interna',
    anamnese_dados: (b.anamneseDados as any) ?? {},
  };
}

function toBeneficiarioUpdateRow(
  b: Record<string, unknown>,
): Database['public']['Tables']['beneficiarios']['Update'] {
  const row: Database['public']['Tables']['beneficiarios']['Update'] = {};
  const strOrNull = (val: unknown): string | null => {
    const s = typeof val === 'string' ? val.trim() : val == null ? '' : String(val).trim();
    return s ? s : null;
  };
  const tem = (key: string) => key in b && b[key] !== undefined;

  const stringFields: Array<[string, keyof Database['public']['Tables']['beneficiarios']['Update']]> = [
    ['nomeSocial', 'nome_social'],
    ['tipoPcd', 'tipo_pcd'],
    ['celular', 'celular'],
    ['celularResponsavel', 'celular_responsavel'],
    ['cep', 'cep'],
    ['logradouro', 'logradouro'],
    ['numero', 'numero'],
    ['complemento', 'complemento'],
    ['bairro', 'bairro'],
    ['cidade', 'cidade'],
    ['estado', 'estado'],
    ['cpf', 'cpf'],
    ['rg', 'rg'],
    ['ufExpedidor', 'uf_expedidor'],
    ['numeroNis', 'numero_nis'],
    ['fotoUrl', 'foto_url'],
    ['nomeResponsavel', 'nome_responsavel'],
    ['cpfResponsavel', 'cpf_responsavel'],
    ['rgResponsavel', 'rg_responsavel'],
    ['emailResponsavel', 'email_responsavel'],
    ['nomeMae', 'nome_mae'],
    ['nomePai', 'nome_pai'],
    ['moraCom', 'mora_com'],
    ['raca', 'raca'],
    ['email', 'email'],
    ['telefoneResidencial', 'telefone_residencial'],
    ['comorbidades', 'comorbidades'],
    ['nivelEscolaridade', 'nivel_escolaridade'],
    ['ocupacaoAtual', 'ocupacao_atual'],
    ['situacaoMoradia', 'situacao_moradia'],
    ['beneficioSocioassistencial', 'beneficio_socioassistencial'],
    ['pessoasEmCasa', 'pessoas_em_casa'],
    ['razoesInscricao', 'razoes_inscricao'],
    ['observacoes', 'observacoes'],
    ['tamanhoUniforme', 'tamanho_uniforme'],
    ['redeEnsino', 'rede_ensino'],
    ['nomeEscola', 'nome_escola'],
    ['serie', 'serie'],
    ['turmaEscolar', 'turma_escolar'],
    ['codigoAtleta', 'codigo_atleta'],
  ];

  for (const [src, dst] of stringFields) {
    if (tem(src)) {
      (row as Record<string, unknown>)[dst] = strOrNull(b[src]);
    }
  }

  if (tem('matricula') && typeof b.matricula === 'string' && b.matricula.trim()) {
    row.matricula = b.matricula.trim();
  }
  if (tem('nomeCompleto') && typeof b.nomeCompleto === 'string') {
    row.nome_completo = b.nomeCompleto.trim();
  }
  if (tem('dataNascimento') && typeof b.dataNascimento === 'string') {
    row.data_nascimento = b.dataNascimento;
  }
  if (tem('sexo')) row.sexo = parseSexoDb(b.sexo);
  if (tem('pcd')) {
    row.pcd = b.pcd === true || b.pcd === 'true' || b.pcd === 'Sim';
  }
  if (tem('nucleoId')) row.nucleo_id = uuidOrNull(b.nucleoId);
  if (tem('status') && typeof b.status === 'string') row.status = b.status;
  if (tem('tipoMatricula') && typeof b.tipoMatricula === 'string') row.tipo_matricula = b.tipoMatricula;
  if (tem('orgaoExpedidor') || tem('orgaoEmissor')) {
    row.orgao_expedidor = strOrNull(b.orgaoExpedidor ?? b.orgaoEmissor);
  }
  if (tem('uniformeEntregue')) {
    row.uniforme_entregue =
      b.uniformeEntregue === true || b.uniformeEntregue === 'true' || b.uniformeEntregue === 'Sim';
  }
  if (tem('turnoEscolar') || tem('turno')) {
    row.turno_escolar = strOrNull(b.turnoEscolar ?? b.turno);
  }
  if (tem('segmentoEscolar') || tem('segmento')) {
    row.segmento_escolar = strOrNull(b.segmentoEscolar ?? b.segmento);
  }
  if (tem('origem') && typeof b.origem === 'string') row.origem = b.origem;
  if (tem('anamneseDados')) {
    row.anamnese_dados = (b.anamneseDados as Database['public']['Tables']['beneficiarios']['Update']['anamnese_dados']) ?? {};
  }

  return row;
}

export type TipoAlocacaoFuncao =
  | 'admin_geral'
  | 'admin_nucleo'
  | 'operacional_geral'
  | 'operacional_nucleo'
  | 'gestao_projeto';

export interface FuncaoApi {
  id: string;
  nome: string;
  descricao?: string;
  permiteLogin: boolean;
  exigeConselho: boolean;
  perfilId: string;
  tipoAlocacao?: TipoAlocacaoFuncao;
  funcionariosCount?: number;
  criadoEm: string;
}

function mapFuncao(r: any, funcionariosCount?: number): FuncaoApi {
  return {
    id: r.id,
    nome: r.nome,
    descricao: r.descricao ?? undefined,
    permiteLogin: Boolean(r.permite_login ?? r.permiteLogin ?? false),
    exigeConselho: Boolean(r.exige_conselho ?? r.exigeConselho ?? false),
    perfilId: r.perfil_id ?? '',
    tipoAlocacao: (r.tipo_alocacao || r.tipoAlocacao || 'operacional_nucleo') as TipoAlocacaoFuncao,
    funcionariosCount: funcionariosCount ?? (typeof r._funcionariosCount === 'number' ? r._funcionariosCount : undefined),
    criadoEm: r.created_at,
  };
}

// UUIDs do perfil e função de Professor / Instrutor para sinalizadores e regras de sistema
export const PERFIL_PROFESSOR_ID = 'b9def33a-a2a0-477d-8580-ec213d642808';
export const FUNCAO_PROFESSOR_ID = '08532962-35c8-470b-aa7b-9ed41b8dcc38';
const PERFIL_PROFESSOR = PERFIL_PROFESSOR_ID;

export const funcoesApi = {
  async list(): Promise<FuncaoApi[]> {
    const sb = await getSupabase();
    const { data, error } = await sb
      .from('funcoes')
      .select('*')
      .is('deleted_at', null)
      .order('nome', { ascending: true });
    if (error) throw error;

    const funcRows = await fetchAllInBatches<{ funcao_id: string | null }>((from, to) =>
      sb
        .from('funcionarios')
        .select('funcao_id')
        .is('deleted_at', null)
        .not('funcao_id', 'is', null)
        .order('id', { ascending: true })
        .range(from, to),
    );
    const countMap = new Map<string, number>();
    for (const row of funcRows) {
      if (!row.funcao_id) continue;
      countMap.set(row.funcao_id, (countMap.get(row.funcao_id) ?? 0) + 1);
    }

    return (data ?? []).map((r) => mapFuncao(r, countMap.get(r.id) ?? 0));
  },
  async create(body: {
    nome: string;
    descricao?: string | null;
    permiteLogin?: boolean;
    exigeConselho?: boolean;
    perfilId: string;
    tipoAlocacao?: TipoAlocacaoFuncao;
  }): Promise<FuncaoApi> {
    const sb = createClient();
    const payload = {
      nome: body.nome,
      descricao: body.descricao?.trim() ? body.descricao.trim() : null,
      permite_login: body.permiteLogin ?? false,
      exige_conselho: body.exigeConselho ?? false,
      perfil_id: body.perfilId,
      tipo_alocacao: body.tipoAlocacao ?? 'operacional_nucleo',
    };
    const { data, error } = await sb.from('funcoes').insert(payload).select('*').single();
    if (error) throw error;
    return mapFuncao(data, 0);
  },
  async update(
    id: string,
    body: {
      nome?: string;
      descricao?: string | null;
      permiteLogin?: boolean;
      exigeConselho?: boolean;
      perfilId?: string;
      tipoAlocacao?: TipoAlocacaoFuncao;
    },
  ): Promise<FuncaoApi> {
    const sb = createClient();
    const payload: Database['public']['Tables']['funcoes']['Update'] = {};
    if (body.nome !== undefined) payload.nome = body.nome;
    if ('descricao' in body && body.descricao !== undefined) {
      payload.descricao = body.descricao?.trim() ? body.descricao.trim() : null;
    }
    if (body.permiteLogin !== undefined) payload.permite_login = body.permiteLogin;
    if (body.exigeConselho !== undefined) payload.exige_conselho = body.exigeConselho;
    if (body.perfilId !== undefined) payload.perfil_id = body.perfilId;
    if (body.tipoAlocacao !== undefined) payload.tipo_alocacao = body.tipoAlocacao;
    const { data, error } = await sb
      .from('funcoes')
      .update(payload)
      .eq('id', id)
      .is('deleted_at', null)
      .select('*')
      .single();
    if (error) throw error;
    await sincronizarTodosFuncionariosUsuarios().catch(() => {});
    const { count } = await sb
      .from('funcionarios')
      .select('id', { count: 'exact', head: true })
      .eq('funcao_id', id)
      .is('deleted_at', null);
    return mapFuncao(data, count ?? 0);
  },
  async delete(id: string): Promise<void> {
    const sb = createClient();
    const { count, error: errCount } = await sb
      .from('funcionarios')
      .select('id', { count: 'exact', head: true })
      .eq('funcao_id', id)
      .is('deleted_at', null);
    if (errCount) throw errCount;
    if ((count ?? 0) > 0) {
      throw new Error(
        `Não é possível excluir esta função porque há ${count} funcionário(s) ativo(s) vinculado(s).`,
      );
    }
    const { error } = await sb
      .from('funcoes')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw error;
  },
};

// ── Funcionários ─────────────────────────────────────────────────────────

const FUNCIONARIO_SELECT = '*, funcoes:funcao_id(id, nome, perfil_id, permite_login, exige_conselho), nucleo:nucleos!funcionarios_nucleo_id_fkey(id, identificacao, nome_local)';

function resolverNucleoIdsFuncionarioFiltro(p?: QP): { ids: string[] | null; vazio: boolean } {
  const nucleoId = typeof p?.nucleoId === 'string' && p.nucleoId ? p.nucleoId : undefined;
  if (Array.isArray(p?.nucleoIds)) {
    const lista = p.nucleoIds.filter(Boolean);
    if (lista.length === 0) return { ids: [], vazio: true };
    if (nucleoId) {
      return lista.includes(nucleoId) ? { ids: [nucleoId], vazio: false } : { ids: [], vazio: true };
    }
    return { ids: lista, vazio: false };
  }
  if (nucleoId) return { ids: [nucleoId], vazio: false };
  return { ids: null, vazio: false };
}

function montarOrBuscaFuncionario(rawBusca: unknown): string | null {
  const buscaRaw = typeof rawBusca === 'string' ? rawBusca.trim() : '';
  const termo = buscaRaw.replace(/[,()*%\\]/g, '').trim();
  if (!termo) return null;
  const clauses = new Set<string>([
    `nome_completo.ilike.%${termo}%`,
    `matricula.ilike.%${termo}%`,
    `email.ilike.%${termo}%`,
    `cpf.ilike.%${termo}%`,
  ]);
  const digitos = termo.replace(/\D/g, '');
  if (digitos.length >= 3) {
    clauses.add(`cpf.ilike.%${digitos}%`);
    if (digitos.length >= 4) {
      clauses.add(`cpf.ilike.%${buildCpfWildcard(digitos)}%`);
    }
    if (digitos.length === 11) {
      const cpfFmt = `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9, 11)}`;
      clauses.add(`cpf.ilike.%${cpfFmt}%`);
    }
  }
  return Array.from(clauses).join(',');
}

function prepararFiltrosFuncionario(p?: QP) {
  return {
    nucleosFiltro: resolverNucleoIdsFuncionarioFiltro(p),
    orBusca: montarOrBuscaFuncionario(p?.busca),
    funcaoId: p?.funcaoId ? String(p.funcaoId) : undefined,
    admissaoDe: p?.admissaoDe ? String(p.admissaoDe) : undefined,
    admissaoAte: p?.admissaoAte ? String(p.admissaoAte) : undefined,
  };
}

function aplicarFiltrosComunsFuncionario<
  Q extends {
    is: (col: string, val: null) => Q;
    eq: (col: string, val: string) => Q;
    in: (col: string, val: string[]) => Q;
    gte: (col: string, val: string) => Q;
    lte: (col: string, val: string) => Q;
    or: (filters: string) => Q;
  },
>(qInicial: Q, f: ReturnType<typeof prepararFiltrosFuncionario>): Q {
  let q = qInicial.is('deleted_at', null);
  if (f.orBusca) q = q.or(f.orBusca);
  if (f.funcaoId) q = q.eq('funcao_id', f.funcaoId);
  if (f.nucleosFiltro.ids && f.nucleosFiltro.ids.length > 0) q = q.in('nucleo_id', f.nucleosFiltro.ids);
  if (f.admissaoDe) q = q.gte('data_admissao', f.admissaoDe);
  if (f.admissaoAte) q = q.lte('data_admissao', f.admissaoAte);
  return q;
}

export const funcionariosApi = {
  async list(p?: QP): Promise<Paginated<FuncionarioApi>> {
    const sb = await getSupabase();
    const { page, limit, from, to } = paginar(num(p?.page), num(p?.limit));
    const filtros = prepararFiltrosFuncionario(p);
    if (filtros.nucleosFiltro.vazio) {
      return { data: [], total: 0, page, limit };
    }

    let q = sb.from('funcionarios').select(FUNCIONARIO_SELECT, { count: 'exact' });
    q = aplicarFiltrosComunsFuncionario(q, filtros);
    if (p?.status) {
      const valores = String(p.status).split(',').filter(Boolean);
      q = valores.length > 1 ? q.in('status', valores) : q.eq('status', valores[0]);
    }
    const { data, count, error } = await q.order('created_at', { ascending: false }).range(from, to);
    if (error) throw error;
    return { data: (data ?? []).map(mapFuncionario), total: count ?? 0, page, limit };
  },
  async resumoGeral(p?: QP): Promise<{
    total: number;
    admitidos: number;
    afastadosPendentes: number;
    desligados: number;
  }> {
    const filtros = prepararFiltrosFuncionario(p);
    if (filtros.nucleosFiltro.vazio) {
      return { total: 0, admitidos: 0, afastadosPendentes: 0, desligados: 0 };
    }
    const sb = await getSupabase();
    const grupos = [
      { key: 'total', statuses: null as string[] | null },
      { key: 'admitidos', statuses: ['ativo', 'contratado', 'voluntario'] },
      { key: 'afastadosPendentes', statuses: ['pendente', 'licenca_medica', 'licenca_maternidade', 'afastado_inss'] },
      { key: 'desligados', statuses: ['demitido'] },
    ] as const;

    const counts = await Promise.all(
      grupos.map(async (g) => {
        let q = sb.from('funcionarios').select('id', { count: 'exact', head: true });
        q = aplicarFiltrosComunsFuncionario(q, filtros);
        if (g.statuses) {
          q = g.statuses.length > 1 ? q.in('status', g.statuses) : q.eq('status', g.statuses[0]);
        }
        const { count, error } = await q;
        if (error) throw error;
        return [g.key, count ?? 0] as const;
      }),
    );
    return Object.fromEntries(counts) as {
      total: number;
      admitidos: number;
      afastadosPendentes: number;
      desligados: number;
    };
  },
  async resumoVinculos(): Promise<{
    grupoBeneficiarios: Array<{ grupoId: string; beneficiarioId: string }>;
    nucleoBeneficiarios: Array<{ id: string; nucleoId?: string }>;
  }> {
    const sb = await getSupabase();
    const [grupoRows, nucleoRows] = await Promise.all([
      fetchAllInBatches<{ grupo_id: string; beneficiario_id: string }>((from, to) =>
        sb
          .from('beneficiario_grupos')
          .select('grupo_id, beneficiario_id, beneficiarios!inner(id)')
          .eq('status', 'ativo')
          .is('deleted_at', null)
          .is('beneficiarios.deleted_at', null)
          .order('id', { ascending: true })
          .range(from, to),
      ),
      fetchAllInBatches<{ id: string; nucleo_id: string | null }>((from, to) =>
        sb
          .from('beneficiarios')
          .select('id, nucleo_id')
          .is('deleted_at', null)
          .order('id', { ascending: true })
          .range(from, to),
      ),
    ]);
    return {
      grupoBeneficiarios: grupoRows.map((r) => ({ grupoId: r.grupo_id, beneficiarioId: r.beneficiario_id })),
      nucleoBeneficiarios: nucleoRows.map((r) => ({ id: r.id, nucleoId: r.nucleo_id ?? undefined })),
    };
  },
  async get(id: string): Promise<FuncionarioApi> {
    const sb = await getSupabase();
    const { data, error } = await sb
      .from('funcionarios')
      .select(FUNCIONARIO_SELECT)
      .eq('id', id)
      .is('deleted_at', null)
      .single();
    if (error) throw error;
    const { data: jornadasDb } = await sb.from('funcionario_jornada').select('*').eq('funcionario_id', id).eq('ativo', true);
    const diaNumToNome: Record<number, string> = {
      1: "Segunda", 2: "Terça", 3: "Quarta", 4: "Quinta", 5: "Sexta", 6: "Sábado", 0: "Domingo"
    };
    const mappedJornada = (jornadasDb ?? []).map((j: any) => ({
      dia: diaNumToNome[j.dia_semana] || "Segunda",
      trabalha: true,
      entrada: j.hora_entrada ? j.hora_entrada.slice(0, 5) : "08:00",
      saida: j.hora_saida ? j.hora_saida.slice(0, 5) : "17:00",
    }));
    return { ...mapFuncionario(data), jornada: mappedJornada };
  },
  async getByMatricula(matricula: string): Promise<FuncionarioApi | null> {
    const sb = await getSupabase();
    const mat = matricula.trim();
    const { data, error } = await sb
      .from('funcionarios')
      .select('*, funcoes:funcao_id(id, nome, perfil_id, permite_login, exige_conselho)')
      .ilike('matricula', mat)
      .is('deleted_at', null)
      .maybeSingle();
    if (error || !data) return null;
    return mapFuncionario(data);
  },
  async verificarEmailUnico(email: string, ignoreId?: string): Promise<{ unico: boolean; mensagem?: string }> {
    const sb = await getSupabase();
    const emailLower = email.trim().toLowerCase();
    if (!emailLower) return { unico: true };

    const { data: func } = await sb.from('funcionarios').select('id, nome_completo').eq('email', emailLower).is('deleted_at', null);
    const funcDup = (func ?? []).find((f) => f.id !== ignoreId);
    if (funcDup) {
      return { unico: false, mensagem: `Este e-mail já pertence ao funcionário "${funcDup.nome_completo}".` };
    }

    const { data: usr } = await sb.from('usuarios').select('id, nome_completo, entidade_id').eq('email', emailLower).is('deleted_at', null);
    const usrDup = (usr ?? []).find((u) => u.id !== ignoreId && u.entidade_id !== ignoreId);
    if (usrDup) {
      return { unico: false, mensagem: `Este e-mail já possui uma conta de usuário ("${usrDup.nome_completo}").` };
    }

    return { unico: true };
  },
  async create(body: Record<string, unknown>): Promise<FuncionarioApi> {
    const sb = createClient();
    const { data, error } = await sb.from('funcionarios').insert(toFuncionarioRow(body)).select('*').single();
    if (error) throw error;
    if (body.jornada && Array.isArray(body.jornada)) {
      const diaNomeToNum: Record<string, number> = {
        "Segunda": 1, "Terça": 2, "Quarta": 3, "Quinta": 4, "Sexta": 5, "Sábado": 6, "Domingo": 0
      };
      const rows = body.jornada
        .filter((d: any) => d.trabalha)
        .map((d: any) => ({
          funcionario_id: data.id,
          dia_semana: diaNomeToNum[d.dia] ?? 1,
          hora_entrada: (d.entrada || "08:00") + ":00",
          hora_saida: (d.saida || "17:00") + ":00",
          ativo: true,
        }));
      if (rows.length > 0) {
        await sb.from('funcionario_jornada').insert(rows);
      }
    }
    await resolverESincronizar(sb, data);
    return mapFuncionario(data);
  },
  async update(id: string, body: Record<string, unknown>): Promise<FuncionarioApi> {
    const sb = createClient();
    const patch = toFuncionarioUpdatePatch(body);
    let data: any;
    if (Object.keys(patch).length > 0) {
      const res = await sb
        .from('funcionarios')
        .update(patch)
        .eq('id', id)
        .is('deleted_at', null)
        .select(FUNCIONARIO_SELECT)
        .single();
      if (res.error) throw res.error;
      data = res.data;
    } else {
      const res = await sb
        .from('funcionarios')
        .select(FUNCIONARIO_SELECT)
        .eq('id', id)
        .is('deleted_at', null)
        .single();
      if (res.error) throw res.error;
      data = res.data;
    }
    if (body.jornada && Array.isArray(body.jornada)) {
      const diaNomeToNum: Record<string, number> = {
        "Segunda": 1, "Terça": 2, "Quarta": 3, "Quinta": 4, "Sexta": 5, "Sábado": 6, "Domingo": 0
      };
      await sb.from('funcionario_jornada').delete().eq('funcionario_id', id);
      const rows = body.jornada
        .filter((d: any) => d.trabalha)
        .map((d: any) => ({
          funcionario_id: id,
          dia_semana: diaNomeToNum[d.dia] ?? 1,
          hora_entrada: (d.entrada || "08:00") + ":00",
          hora_saida: (d.saida || "17:00") + ":00",
          ativo: true,
        }));
      if (rows.length > 0) {
        await sb.from('funcionario_jornada').insert(rows);
      }
    }
    await resolverESincronizar(sb, data);
    return mapFuncionario(data);
  },

  async remove(id: string): Promise<void> {
    const sb = createClient();
    const { error } = await sb.from('funcionarios').update({ deleted_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
  },
};

/** Resolve perfil_id do cargo da tabela funcoes via funcao_id e sincroniza o usuario */
async function resolverESincronizar(sb: ReturnType<typeof createClient>, data: any) {
  let funcDb: any = null;
  if (data.funcao_id) {
    const { data: f } = await (sb.from('funcoes' as any) as any)
      .select('id, nome, permite_login, perfil_id')
      .eq('id', data.funcao_id)
      .maybeSingle();
    funcDb = f;
  }
  const permite = Boolean(funcDb?.permite_login);
  const perfilId: string | undefined = funcDb?.perfil_id ?? undefined;
  await sincronizarUsuarioFuncionario(
    sb, data.id, data.nome_completo, data.email ?? undefined, data.status ?? undefined, permite, perfilId
  );
}

export async function sincronizarTodosFuncionariosUsuarios() {
  const sb = await getSupabase();
  const { data: funcs } = await sb.from('funcionarios').select('*').is('deleted_at', null);
  if (!funcs || funcs.length === 0) return;

  const { data: funcoesDb } = await (sb.from('funcoes' as any) as any).select('id, nome, permite_login, perfil_id');
  const funcoesMapById = new Map((funcoesDb ?? []).map((fd: any) => [fd.id, fd]));

  for (const f of funcs) {
    const funcDb: any = f.funcao_id ? funcoesMapById.get(f.funcao_id) : null;
    const permite = Boolean(funcDb?.permite_login);
    const perfilId: string | undefined = funcDb?.perfil_id ?? undefined;

    await sincronizarUsuarioFuncionario(sb as any, f.id, f.nome_completo, f.email, f.status, permite, perfilId);
  }
}

async function sincronizarUsuarioFuncionario(
  sb: ReturnType<typeof createClient>,
  funcionarioId: string,
  nomeCompleto: string,
  email: string | null | undefined,
  status: string | undefined,
  loginHabilitado: boolean,
  perfilId?: string,
) {
  const slugNome = nomeCompleto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.|\.$/g, "");

  const emailLower = (email && email.trim())
    ? email.trim().toLowerCase()
    : `${slugNome || 'funcionario'}@andorinha.local`;

  if (!email || !email.trim()) {
    try { await sb.from('funcionarios').update({ email: emailLower }).eq('id', funcionarioId); } catch (_) {}
  }

  const isAtivo = status === 'ativo' || status === 'contratado';
  // is_professor: true apenas quando perfil for exatamente o de Professor/Instrutor
  const isProf = perfilId === PERFIL_PROFESSOR;

  const { data: usrExistente } = await sb.from('usuarios')
    .select('id, email')
    .or(`entidade_id.eq.${funcionarioId},email.eq.${emailLower}`)
    .maybeSingle();

  if (loginHabilitado && isAtivo) {
    const usuarioRow = {
      email: emailLower,
      nome_completo: nomeCompleto,
      tipo: 'funcionario' as const,
      is_professor: isProf,
      ativo: true,
      perfil_id: perfilId || null,
      entidade_id: funcionarioId,
      deleted_at: null,
    };
    if (usrExistente?.id) {
      await sb.from('usuarios' as any).update(usuarioRow).eq('id', usrExistente.id);
    } else {
      await sb.from('usuarios' as any).insert({ id: crypto.randomUUID(), ...usuarioRow });
    }
  } else if (usrExistente?.id) {
    await sb.from('usuarios' as any).update({ ativo: false }).eq('id', usrExistente.id);
  }
}

function toFuncionarioRow(b: Record<string, unknown>): Database['public']['Tables']['funcionarios']['Insert'] {
  return {
    matricula: b.matricula as string,
    nome_completo: b.nomeCompleto as string,
    foto_url: b.fotoUrl as string | null | undefined,
    status: b.status as string | undefined,
    funcao_id: uuidOrNull(b.funcaoId) as any,
    professor_responsavel: b.professorResponsavel as boolean | undefined,
    data_admissao: b.dataAdmissao as string | null | undefined,
    data_demissao: b.dataDemissao as string | null | undefined,
    nucleo_id: uuidOrNull(b.nucleoId),
    alocado_em: b.alocadoEm as string | null | undefined,
    cpf: b.cpf as string | null | undefined,
    celular: b.celular as string | null | undefined,
    email: b.email as string | null | undefined,
    data_nascimento: b.dataNascimento as string | null | undefined,
    conselho: b.conselho as string | null | undefined,
    registro_conselho: b.registroConselho as string | null | undefined,
    remuneracao: b.remuneracao as number | null | undefined,
  } as any;
}

function toFuncionarioUpdatePatch(b: Record<string, unknown>): Database['public']['Tables']['funcionarios']['Update'] {
  const patch: Record<string, unknown> = {};
  if ('matricula' in b && b.matricula !== undefined) patch.matricula = b.matricula;
  if ('nomeCompleto' in b && b.nomeCompleto !== undefined) patch.nome_completo = b.nomeCompleto;
  if ('fotoUrl' in b && b.fotoUrl !== undefined) patch.foto_url = b.fotoUrl;
  if ('status' in b && b.status !== undefined) patch.status = b.status;
  if ('funcaoId' in b && b.funcaoId !== undefined) patch.funcao_id = uuidOrNull(b.funcaoId);
  if ('professorResponsavel' in b && b.professorResponsavel !== undefined) patch.professor_responsavel = b.professorResponsavel;
  if ('dataAdmissao' in b && b.dataAdmissao !== undefined) patch.data_admissao = b.dataAdmissao;
  if ('dataDemissao' in b && b.dataDemissao !== undefined) patch.data_demissao = b.dataDemissao;
  if ('nucleoId' in b && b.nucleoId !== undefined) patch.nucleo_id = uuidOrNull(b.nucleoId);
  if ('alocadoEm' in b && b.alocadoEm !== undefined) patch.alocado_em = b.alocadoEm;
  if ('cpf' in b && b.cpf !== undefined) patch.cpf = b.cpf;
  if ('celular' in b && b.celular !== undefined) patch.celular = b.celular;
  if ('email' in b && b.email !== undefined) patch.email = b.email;
  if ('dataNascimento' in b && b.dataNascimento !== undefined) patch.data_nascimento = b.dataNascimento;
  if ('conselho' in b && b.conselho !== undefined) patch.conselho = b.conselho;
  if ('registroConselho' in b && b.registroConselho !== undefined) patch.registro_conselho = b.registroConselho;
  if ('remuneracao' in b && b.remuneracao !== undefined) patch.remuneracao = b.remuneracao;
  return patch as Database['public']['Tables']['funcionarios']['Update'];
}



// ── Equipamentos ─────────────────────────────────────────────────────────

const EQUIPAMENTO_SELECT =
  '*, nucleo:nucleos!equipamentos_nucleo_id_fkey(id, identificacao, nome_local, cidade, estado, organizacao_id), objeto:objetos!equipamentos_objeto_id_fkey(id, nome)';

function prepararFiltrosEquipamento(p?: QP) {
  const buscaRaw = typeof p?.busca === 'string' ? p.busca.trim() : '';
  const termoBusca = buscaRaw.replace(/[,()*%\\]/g, '').trim();
  const nucleoId = typeof p?.nucleoId === 'string' && p.nucleoId ? p.nucleoId : undefined;
  const objetoId = typeof p?.objetoId === 'string' && p.objetoId ? p.objetoId : undefined;
  const hasNucleoIds = Array.isArray(p?.nucleoIds);
  const nucleoIdsLista = hasNucleoIds ? (p?.nucleoIds as string[]).filter(Boolean) : null;

  let nucleosFiltro: string[] | null = null;
  let vazio = false;
  if (hasNucleoIds) {
    if (!nucleoIdsLista || nucleoIdsLista.length === 0) {
      if (!objetoId) vazio = true;
      nucleosFiltro = [];
    } else if (nucleoId) {
      if (nucleoIdsLista.includes(nucleoId)) nucleosFiltro = [nucleoId];
      else vazio = true;
    } else {
      nucleosFiltro = nucleoIdsLista;
    }
  } else if (nucleoId) {
    nucleosFiltro = [nucleoId];
  }

  return {
    vazio,
    nucleosFiltro,
    objetoId,
    orBusca: termoBusca
      ? `nome.ilike.%${termoBusca}%,categoria.ilike.%${termoBusca}%,nota_fiscal.ilike.%${termoBusca}%`
      : null,
    categoria: p?.categoria ? String(p.categoria) : undefined,
  };
}

function aplicarFiltrosComunsEquipamento<
  Q extends {
    is: (col: string, val: null) => Q;
    eq: (col: string, val: string) => Q;
    in: (col: string, val: string[]) => Q;
    or: (filters: string) => Q;
  },
>(qInicial: Q, f: ReturnType<typeof prepararFiltrosEquipamento>): Q {
  let q = qInicial.is('deleted_at', null);
  if (f.orBusca) q = q.or(f.orBusca);
  if (f.categoria) q = q.eq('categoria', f.categoria);
  if (f.nucleosFiltro !== null) {
    if (f.nucleosFiltro.length > 0 && f.objetoId) {
      q = q.or(`nucleo_id.in.(${f.nucleosFiltro.join(',')}),objeto_id.eq.${f.objetoId}`);
    } else if (f.nucleosFiltro.length > 0) {
      q = q.in('nucleo_id', f.nucleosFiltro);
    } else if (f.objetoId) {
      q = q.eq('objeto_id', f.objetoId);
    }
  } else if (f.objetoId) {
    q = q.eq('objeto_id', f.objetoId);
  }
  return q;
}

export const equipamentosApi = {
  async list(p?: QP): Promise<Paginated<EquipamentoApi>> {
    const sb = await getSupabase();
    const { page, limit, from, to } = paginar(num(p?.page), num(p?.limit));
    const filtros = prepararFiltrosEquipamento(p);
    if (filtros.vazio) {
      return { data: [], total: 0, page, limit };
    }

    let q = sb.from('equipamentos').select(EQUIPAMENTO_SELECT, { count: 'exact' });
    q = aplicarFiltrosComunsEquipamento(q, filtros);
    if (p?.conservacao) {
      q = q.eq(
        'conservacao',
        String(p.conservacao) as Database['public']['Enums']['estado_equipamento'],
      );
    }
    const { data, count, error } = await q.order('created_at', { ascending: false }).range(from, to);
    if (error) throw error;
    return { data: (data ?? []).map(mapEquipamento), total: count ?? 0, page, limit };
  },
  async resumoGeral(p?: QP): Promise<{
    total: number;
    bonsOtimos: number;
    regulares: number;
    criticos: number;
  }> {
    const filtros = prepararFiltrosEquipamento(p);
    if (filtros.vazio) {
      return { total: 0, bonsOtimos: 0, regulares: 0, criticos: 0 };
    }
    const sb = await getSupabase();
    const grupos = [
      { key: 'total', estados: null as Database['public']['Enums']['estado_equipamento'][] | null },
      { key: 'bonsOtimos', estados: ['otimo', 'bom'] as Database['public']['Enums']['estado_equipamento'][] },
      { key: 'regulares', estados: ['regular'] as Database['public']['Enums']['estado_equipamento'][] },
      { key: 'criticos', estados: ['ruim', 'inativo'] as Database['public']['Enums']['estado_equipamento'][] },
    ] as const;

    const counts = await Promise.all(
      grupos.map(async (g) => {
        let q = sb.from('equipamentos').select('id', { count: 'exact', head: true });
        q = aplicarFiltrosComunsEquipamento(q, filtros);
        if (g.estados) {
          q = g.estados.length > 1 ? q.in('conservacao', g.estados) : q.eq('conservacao', g.estados[0]);
        }
        const { count, error } = await q;
        if (error) throw error;
        return [g.key, count ?? 0] as const;
      }),
    );
    return Object.fromEntries(counts) as {
      total: number;
      bonsOtimos: number;
      regulares: number;
      criticos: number;
    };
  },
  async get(id: string): Promise<EquipamentoApi> {
    const sb = await getSupabase();
    const { data, error } = await sb
      .from('equipamentos')
      .select(EQUIPAMENTO_SELECT)
      .eq('id', id)
      .is('deleted_at', null)
      .single();
    if (error) throw error;
    return mapEquipamento(data);
  },
  async create(body: Record<string, unknown>): Promise<EquipamentoApi> {
    const sb = createClient();
    const { data, error } = await sb
      .from('equipamentos')
      .insert(toEquipamentoRow(body))
      .select(EQUIPAMENTO_SELECT)
      .single();
    if (error) throw error;
    return mapEquipamento(data);
  },
  async update(id: string, body: Record<string, unknown>): Promise<EquipamentoApi> {
    const sb = createClient();
    const patch = toEquipamentoUpdatePatch(body);
    if (Object.keys(patch).length === 0) {
      return this.get(id);
    }
    const { data, error } = await sb
      .from('equipamentos')
      .update(patch)
      .eq('id', id)
      .is('deleted_at', null)
      .select(EQUIPAMENTO_SELECT)
      .single();
    if (error) throw error;
    return mapEquipamento(data);
  },
  async remove(id: string): Promise<void> {
    const sb = createClient();
    const { error } = await sb
      .from('equipamentos')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id)
      .is('deleted_at', null);
    if (error) throw error;
  },
};

function toEquipamentoRow(b: Record<string, unknown>): Database['public']['Tables']['equipamentos']['Insert'] {
  return {
    nome: b.nome as string,
    categoria: b.categoria as string | null | undefined,
    quantidade: b.quantidade as number | undefined,
    conservacao: b.conservacao as Database['public']['Enums']['estado_equipamento'] | undefined,
    nucleo_id: uuidOrNull(b.nucleoId),
    objeto_id: uuidOrNull(b.objetoId),
    nota_fiscal: b.notaFiscal as string | null | undefined,
    data_aquisicao: b.dataAquisicao as string | null | undefined,
    valor_unitario: b.valorUnitario as number | null | undefined,
    fotos_keys: b.fotoUrl as string | null | undefined,
    observacao: b.observacao as string | null | undefined,
  };
}

function toEquipamentoUpdatePatch(b: Record<string, unknown>): Database['public']['Tables']['equipamentos']['Update'] {
  const patch: Record<string, unknown> = {};
  if ('nome' in b && b.nome !== undefined) patch.nome = b.nome;
  if ('categoria' in b && b.categoria !== undefined) patch.categoria = b.categoria;
  if ('quantidade' in b && b.quantidade !== undefined) patch.quantidade = b.quantidade;
  if ('conservacao' in b && b.conservacao !== undefined) patch.conservacao = b.conservacao;
  if ('nucleoId' in b && b.nucleoId !== undefined) patch.nucleo_id = uuidOrNull(b.nucleoId);
  if ('objetoId' in b && b.objetoId !== undefined) patch.objeto_id = uuidOrNull(b.objetoId);
  if ('notaFiscal' in b && b.notaFiscal !== undefined) patch.nota_fiscal = b.notaFiscal;
  if ('dataAquisicao' in b && b.dataAquisicao !== undefined) patch.data_aquisicao = b.dataAquisicao;
  if ('valorUnitario' in b && b.valorUnitario !== undefined) patch.valor_unitario = b.valorUnitario;
  if ('fotoUrl' in b && b.fotoUrl !== undefined) patch.fotos_keys = b.fotoUrl;
  if ('observacao' in b && b.observacao !== undefined) patch.observacao = b.observacao;
  return patch as Database['public']['Tables']['equipamentos']['Update'];
}

// ── Inscrições ───────────────────────────────────────────────────────────

const INSCRICAO_SELECT = '*, nucleo:nucleos(*, organizacoes(id, nome, objeto_id)), grupos(*, nucleos(*), atividades(*)), beneficiarios(*)';
const INSCRICAO_INNER_BENEFICIARIO_SELECT = '*, nucleo:nucleos(*, organizacoes(id, nome, objeto_id)), grupos(*, nucleos(*), atividades(*)), beneficiarios!inner(*)';

function resolverNucleoIdsInscricaoFiltro(p?: QP): { ids: string[] | null; vazio: boolean } {
  const nucleoId = typeof p?.nucleoId === 'string' && p.nucleoId ? p.nucleoId : undefined;
  if (Array.isArray(p?.nucleoIds)) {
    const lista = p.nucleoIds.filter(Boolean);
    if (lista.length === 0) return { ids: [], vazio: true };
    if (nucleoId) {
      return lista.includes(nucleoId) ? { ids: [nucleoId], vazio: false } : { ids: [], vazio: true };
    }
    return { ids: lista, vazio: false };
  }
  if (nucleoId) return { ids: [nucleoId], vazio: false };
  return { ids: null, vazio: false };
}

function montarOrBuscaBeneficiarioInscricao(rawBusca: unknown): string | null {
  const buscaRaw = typeof rawBusca === 'string' ? rawBusca.trim() : '';
  const termoBusca = buscaRaw.replace(/[,()*%\\]/g, '').trim();
  if (!termoBusca) return null;
  const orParts = new Set<string>([
    `nome_completo.ilike.%${termoBusca}%`,
    `nome_social.ilike.%${termoBusca}%`,
    `matricula.ilike.%${termoBusca}%`,
    `nome_responsavel.ilike.%${termoBusca}%`,
    `celular.ilike.%${termoBusca}%`,
    ...buildCpfOrClauses(termoBusca),
  ]);
  return Array.from(orParts).join(',');
}

function prepararFiltrosInscricao(p?: QP) {
  return {
    nucleosFiltro: resolverNucleoIdsInscricaoFiltro(p),
    orBusca: montarOrBuscaBeneficiarioInscricao(p?.busca),
    ocultarExcluidos: bool(p?.incluirBeneficiariosExcluidos) !== true,
    turmaId: p?.turmaId || p?.grupoId ? String(p?.turmaId || p?.grupoId) : undefined,
    beneficiarioId: p?.beneficiarioId ? String(p.beneficiarioId) : undefined,
    semTurma: Boolean(bool(p?.semTurma) || bool(p?.semGrupo)),
  };
}

function aplicarFiltrosComunsInscricao<
  Q extends {
    is: (col: string, val: null) => Q;
    eq: (col: string, val: string) => Q;
    in: (col: string, val: string[]) => Q;
    or: (filters: string, opts?: { referencedTable?: string }) => Q;
  },
>(qInicial: Q, f: ReturnType<typeof prepararFiltrosInscricao>): Q {
  let q = qInicial;
  if (f.ocultarExcluidos) q = q.is('beneficiarios.deleted_at', null);
  if (f.turmaId) q = q.eq('grupo_id', f.turmaId);
  if (f.beneficiarioId) q = q.eq('beneficiario_id', f.beneficiarioId);
  if (f.nucleosFiltro.ids && f.nucleosFiltro.ids.length > 0) q = q.in('nucleo_id', f.nucleosFiltro.ids);
  if (f.semTurma) q = q.is('grupo_id', null);
  if (f.orBusca) q = q.or(f.orBusca, { referencedTable: 'beneficiarios' });
  return q;
}

export const inscricoesApi = {
  async list(p?: QP): Promise<Paginated<InscricaoApi>> {
    const sb = await getSupabase();
    const { page, limit, from, to } = paginar(num(p?.page), num(p?.limit));
    const filtros = prepararFiltrosInscricao(p);
    if (filtros.nucleosFiltro.vazio) {
      return { data: [], total: 0, page, limit };
    }

    let q = sb
      .from('inscricoes')
      .select(filtros.ocultarExcluidos ? INSCRICAO_INNER_BENEFICIARIO_SELECT : INSCRICAO_SELECT, { count: 'exact' });
    q = aplicarFiltrosComunsInscricao(q, filtros);
    if (p?.status) q = q.eq('status', String(p.status) as Database['public']['Enums']['status_inscricao']);

    const { data, count, error } = await q.order('created_at', { ascending: false }).range(from, to);
    if (error) throw error;
    return { data: (data ?? []).map(mapInscricao), total: count ?? 0, page, limit };
  },
  async resumoGeral(p?: QP): Promise<{
    total: number;
    pendente: number;
    reservada: number;
    aprovada: number;
    recusada: number;
    cancelada: number;
  }> {
    const filtros = prepararFiltrosInscricao(p);
    if (filtros.nucleosFiltro.vazio) {
      return { total: 0, pendente: 0, reservada: 0, aprovada: 0, recusada: 0, cancelada: 0 };
    }
    const sb = await getSupabase();
    const statuses = ['pendente', 'reservada', 'aprovada', 'recusada', 'cancelada'] as const;
    const selectStr = filtros.ocultarExcluidos ? 'id, beneficiarios!inner(id)' : 'id';
    const counts = await Promise.all(
      statuses.map(async (st) => {
        let q = sb.from('inscricoes').select(selectStr, { count: 'exact', head: true });
        q = aplicarFiltrosComunsInscricao(q, filtros).eq('status', st);
        const { count, error } = await q;
        if (error) throw error;
        return [st, count ?? 0] as const;
      }),
    );
    const map = Object.fromEntries(counts) as Record<(typeof statuses)[number], number>;
    const total = statuses.reduce((acc, st) => acc + map[st], 0);
    return {
      total,
      pendente: map.pendente,
      reservada: map.reservada,
      aprovada: map.aprovada,
      recusada: map.recusada,
      cancelada: map.cancelada,
    };
  },
  async resumoPorTurma(turmaId: string): Promise<{
    total: number;
    pendente: number;
    reservada: number;
    aprovada: number;
    recusada: number;
    cancelada: number;
  }> {
    return this.resumoGeral({ turmaId });
  },
  async get(id: string): Promise<InscricaoApi> {
    const sb = await getSupabase();
    const { data, error } = await sb.from('inscricoes').select(INSCRICAO_SELECT).eq('id', id).single();
    if (error) throw error;
    return mapInscricao(data);
  },
  async criar(beneficiarioId: string, turmaId: string, observacoes?: string, respostas?: unknown): Promise<InscricaoApi> {
    const sb = createClient();
    const { data, error } = await sb.rpc('criar_inscricao', {
      p_beneficiario_id: beneficiarioId, p_turma_id: turmaId,
      p_observacoes: observacoes, p_respostas: respostas as never,
    });
    if (error) throw error;
    return mapInscricao(data);
  },
  async inscreverPublico(dadosBeneficiario: Record<string, unknown>, turmaId: string, observacoes?: string, respostas?: unknown): Promise<{ id: string; status: StatusInscricao; matricula: string; beneficiarioId: string; turmaId: string }> {
    const sb = createClient();
    const { data, error } = await sb.rpc('inscrever_beneficiario_publico' as any, {
      p_dados_beneficiario: dadosBeneficiario as never,
      p_turma_id: turmaId,
      p_observacoes: observacoes,
      p_respostas: respostas as never,
    });
    if (error) throw error;
    return data as any;
  },
  async inscreverPublicoNucleo(dadosBeneficiario: Record<string, unknown>, nucleoId: string, observacoes?: string): Promise<{ id: string; status: string; matricula: string; beneficiarioId: string; nucleoId: string }> {
    const sb = createClient();
    const { data, error } = await sb.rpc('inscrever_em_nucleo_publico' as any, {
      p_dados_beneficiario: dadosBeneficiario as never,
      p_nucleo_id: nucleoId,
      p_observacoes: observacoes,
    });
    if (error) throw error;
    return data as any;
  },
  async consultarPublico(id: string): Promise<{
    id: string;
    status: StatusInscricao;
    protocolo: string;
    data_inscricao: string;
    expira_em?: string | null;
    beneficiario_nome: string;
    turma_nome: string;
    atividade_nome?: string;
    nucleo_nome?: string;
    nucleo_cidade?: string;
    nucleo_endereco?: string;
  } | null> {
    const sb = createClient();
    const { data, error } = await sb.rpc('consultar_inscricao_publica' as any, { p_id: id });
    if (error) return null;
    return data as any;
  },
  async aprovar(id: string): Promise<InscricaoApi> {
    const sb = createClient();
    const { data, error } = await sb.rpc('aprovar_inscricao', { p_id: id });
    if (error) throw error;
    return mapInscricao(data);
  },
  async recusar(id: string, observacoes?: string): Promise<InscricaoApi> {
    const sb = createClient();
    const { data, error } = await sb.rpc('recusar_inscricao', { p_id: id, p_observacoes: observacoes });
    if (error) throw error;
    return mapInscricao(data);
  },
  async cancelar(id: string): Promise<InscricaoApi> {
    const sb = createClient();
    const { data, error } = await sb.rpc('cancelar_inscricao', { p_id: id });
    if (error) throw error;
    return mapInscricao(data);
  },
  async updateStatus(id: string, status: StatusInscricao): Promise<InscricaoApi> {
    const sb = createClient();
    if (status === 'aprovada') return this.aprovar(id);
    if (status === 'cancelada') return this.cancelar(id);
    if (status === 'recusada') return this.recusar(id);
    const { data, error } = await sb.from('inscricoes').update({ status }).eq('id', id).select(INSCRICAO_SELECT).single();
    if (error) throw error;
    return mapInscricao(data);
  },
  async atribuirTurma(inscricaoId: string, turmaId: string, _beneficiarioId: string): Promise<void> {
    const sb = createClient();
    const { data: insc, error: errInsc } = await sb
      .from('inscricoes')
      .select('id, status, grupo_id, beneficiario_id, beneficiarios(deleted_at)')
      .eq('id', inscricaoId)
      .single();
    if (errInsc) throw errInsc;
    const benefInfo = insc.beneficiarios as { deleted_at: string | null } | null;
    if (benefInfo?.deleted_at) {
      throw new Error('Não é possível enturmar inscrição de beneficiário excluído.');
    }
    if (insc.status === 'recusada' || insc.status === 'cancelada' || insc.status === 'expirada') {
      throw new Error('Não é possível atribuir turma para inscrição recusada, cancelada ou expirada.');
    }

    const { data: grupo, error: errGrupo } = await sb
      .from('grupos')
      .select('id, vagas_totais')
      .eq('id', turmaId)
      .is('deleted_at', null)
      .single();
    if (errGrupo || !grupo) {
      throw new Error('Turma não encontrada ou excluída.');
    }

    const beneficiarioId = _beneficiarioId || insc.beneficiario_id;
    const { count: ocupadas, error: errOcup } = await sb
      .from('beneficiario_grupos')
      .select('id, beneficiarios!inner(id)', { count: 'exact', head: true })
      .eq('grupo_id', turmaId)
      .eq('status', 'ativo')
      .neq('beneficiario_id', beneficiarioId)
      .is('deleted_at', null)
      .is('beneficiarios.deleted_at', null);
    if (errOcup) throw errOcup;

    if (grupo.vagas_totais !== null && (ocupadas ?? 0) >= grupo.vagas_totais) {
      throw new Error('Turma sem vagas disponíveis.');
    }

    if (insc.status === 'pendente' || insc.status === 'reservada') {
      const { error: errSetGrupo } = await sb
        .from('inscricoes')
        .update({ grupo_id: turmaId })
        .eq('id', inscricaoId);
      if (errSetGrupo) throw errSetGrupo;

      const { error: errAprov } = await sb.rpc('aprovar_inscricao', { p_id: inscricaoId });
      if (errAprov) {
        await sb.from('inscricoes').update({ grupo_id: insc.grupo_id ?? null }).eq('id', inscricaoId);
        throw errAprov;
      }
      return;
    }

    const hojeBrasil = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const { error: errUpdInsc } = await sb
      .from('inscricoes')
      .update({ grupo_id: turmaId, expira_em: null, updated_at: new Date().toISOString() })
      .eq('id', inscricaoId);
    if (errUpdInsc) throw errUpdInsc;

    const { error: errBg } = await sb
      .from('beneficiario_grupos')
      .upsert(
        {
          beneficiario_id: beneficiarioId,
          grupo_id: turmaId,
          status: 'ativo',
          data_matricula: hojeBrasil,
          data_evasao: null,
          deleted_at: null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'beneficiario_id,grupo_id' },
      );
    if (errBg) throw errBg;
  },
};

// ── Usuários ─────────────────────────────────────────────────────────────

export const usuariosApi = {
  async list(p?: QP): Promise<Paginated<UsuarioApi>> {
    const sb = await getSupabase();
    const { page, limit, from, to } = paginar(num(p?.page), num(p?.limit));
    let q = sb.from('usuarios').select('*', { count: 'exact' }).is('deleted_at', null);
    if (p?.busca) {
      const cleanBusca = String(p.busca).replace(/[,()%*\\]/g, ' ').trim();
      if (cleanBusca) {
        q = q.or(`nome_completo.ilike.%${cleanBusca}%,email.ilike.%${cleanBusca}%`);
      }
    }
    if (p?.perfilId) q = q.eq('perfil_id', String(p.perfilId));
    if (bool(p?.ativo) !== undefined) q = q.eq('ativo', bool(p?.ativo)!);
    const { data, count, error } = await q.order('created_at', { ascending: false }).range(from, to);
    if (error) throw error;
    return { data: (data ?? []).map(mapUsuario), total: count ?? 0, page, limit };
  },
  async get(id: string): Promise<UsuarioApi> {
    const sb = await getSupabase();
    const { data, error } = await sb.from('usuarios').select('*').eq('id', id).single();
    if (error) throw error;
    return mapUsuario(data);
  },
  async create(body: Record<string, unknown>): Promise<UsuarioApi> {
    const sb = createClient();
    const payload: any = {
      p_email: String(body.email ?? ''),
      p_nome_completo: String(body.nomeCompleto ?? ''),
      p_senha: String(body.senha ?? ''),
      p_perfil_id: (body.perfilId as string) ?? '',
      p_tipo: (body.tipo as Database['public']['Enums']['tipo_usuario']) ?? 'gestor',
      p_is_professor: Boolean(body.isProfessor),
      p_ativo: body.ativo !== false,
      p_entidade_id: (body.entidadeId as string | null) ?? null,
    };
    const { data, error } = await (sb.rpc as any)('admin_criar_usuario', payload);
    if (error) throw error;
    if (body.objetoId) {
      await sb.from('usuarios').update({ objeto_id: body.objetoId as string }).eq('id', data.id);
      data.objeto_id = body.objetoId;
    }
    return mapUsuario(data);
  },
  async update(id: string, body: Record<string, unknown>): Promise<UsuarioApi> {
    const sb = createClient();
    const payload: any = {
      p_id: id,
      p_nome_completo: body.nomeCompleto as string | undefined,
      p_perfil_id: body.perfilId as string | undefined,
      p_tipo: body.tipo as Database['public']['Enums']['tipo_usuario'] | undefined,
      p_is_professor: body.isProfessor !== undefined ? Boolean(body.isProfessor) : undefined,
      p_ativo: body.ativo as boolean | undefined,
      p_entidade_id: body.entidadeId as string | null | undefined,
      p_nova_senha: body.novaSenha as string | undefined,
    };
    const { data, error } = await (sb.rpc as any)('admin_atualizar_usuario', payload);
    if (error) throw error;
    if (body.objetoId !== undefined) {
      await sb.from('usuarios').update({ objeto_id: (body.objetoId as string | null) || null }).eq('id', id);
      data.objeto_id = body.objetoId || null;
    }
    return mapUsuario(data);
  },
  async remove(id: string): Promise<void> {
    const sb = createClient();
    const { error } = await sb.from('usuarios').update({ deleted_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
  },
};

// ── Perfis ───────────────────────────────────────────────────────────────

const PERFIL_SELECT = '*, perfil_permissoes(*)';

export const perfisApi = {
  async list(p?: QP): Promise<Paginated<PerfilApi>> {
    const sb = await getSupabase();
    const { page, limit, from, to } = paginar(num(p?.page), num(p?.limit));
    let q = sb.from('perfis').select(PERFIL_SELECT, { count: 'exact' });
    if (p?.busca) q = q.ilike('nome', `%${p.busca}%`);
    const { data, count, error } = await q.order('nome', { ascending: true }).range(from, to);
    if (error) throw error;
    return { data: (data ?? []).map(mapPerfil), total: count ?? 0, page, limit };
  },
  async get(id: string): Promise<PerfilApi> {
    const sb = await getSupabase();
    const { data, error } = await sb.from('perfis').select(PERFIL_SELECT).eq('id', id).single();
    if (error) throw error;
    return mapPerfil(data);
  },
  async create(body: { nome: string; descricao?: string; permissoes: { modulo: string; acoes: string[] }[] }): Promise<PerfilApi> {
    const sb = createClient();
    const { data: perfil, error } = await sb.from('perfis')
      .insert({ nome: body.nome, descricao: body.descricao }).select('*').single();
    if (error) throw error;
    await gravarPermissoes(sb, perfil.id, body.permissoes);
    return perfisApi.get(perfil.id);
  },
  async update(id: string, body: { nome?: string; descricao?: string; permissoes?: { modulo: string; acoes: string[] }[] }): Promise<PerfilApi> {
    const sb = createClient();
    const { error } = await sb.from('perfis').update({ nome: body.nome, descricao: body.descricao }).eq('id', id);
    if (error) throw error;
    if (body.permissoes) await gravarPermissoes(sb, id, body.permissoes);
    return perfisApi.get(id);
  },
  async remove(id: string): Promise<void> {
    const sb = createClient();
    const { error } = await sb.from('perfis').delete().eq('id', id);
    if (error) throw error;
  },
};

const TODAS_ACOES = ['visualizar', 'criar', 'editar', 'excluir'];

async function gravarPermissoes(
  sb: ReturnType<typeof createClient>,
  perfilId: string,
  permissoes: { modulo: string; acoes: string[] }[],
) {
  const rows = permissoes.flatMap((p) =>
    TODAS_ACOES.map((acao) => ({
      perfil_id: perfilId, modulo: p.modulo, acao, permitido: p.acoes.includes(acao),
    })),
  );
  const { error } = await sb.from('perfil_permissoes')
    .upsert(rows, { onConflict: 'perfil_id,modulo,acao' });
  if (error) throw error;
}

// ── Configurações ────────────────────────────────────────────────────────

function mapConfiguracao(r: any): ConfiguracaoApi {
  return { id: r.id, chave: r.chave, valor: r.valor };
}

export const configuracoesApi = {
  async list(): Promise<ConfiguracaoApi[]> {
    const sb = createClient();
    const { data, error } = await sb.from('configuracoes').select('*').order('chave');
    if (error) throw error;
    return (data ?? []).map(mapConfiguracao);
  },
  async get(chave: string): Promise<ConfiguracaoApi | null> {
    const sb = createClient();
    const { data, error } = await sb.from('configuracoes').select('*').eq('chave', chave).maybeSingle();
    if (error) throw error;
    return data ? mapConfiguracao(data) : null;
  },
  async upsert(chave: string, valor: unknown, descricao?: string): Promise<ConfiguracaoApi> {
    const sb = createClient();
    const { data, error } = await sb.from('configuracoes')
      .upsert({ chave, valor: valor as never, descricao }, { onConflict: 'chave' })
      .select('*').single();
    if (error) throw error;
    return mapConfiguracao(data);
  },
};

// ── Dashboard ────────────────────────────────────────────────────────────

function getHojeLocalISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Calcula a taxa percentual de ocupação preservando 1 casa decimal abaixo de 10%. */
export function calcularOcupacaoPercentual(ocupadas: number, vagas: number): number {
  if (vagas <= 0) return 0;
  const calc = (ocupadas / vagas) * 100;
  return calc < 10 ? Number(calc.toFixed(1)) : Math.round(calc);
}

/** Verifica se um objeto está ativo e dentro da janela de vigência na data atual. */
export function isObjetoVigente(
  obj: Pick<DashboardObjetoResumo, 'status' | 'tipoDuracao' | 'dataInicio' | 'dataTermino' | 'dataEvento'>,
  hojeISO: string = getHojeLocalISO(),
): boolean {
  if (obj.status !== 'ativo') return false;
  if (obj.tipoDuracao === 'pontual') {
    return !obj.dataEvento || obj.dataEvento === hojeISO;
  }
  if (obj.dataInicio && hojeISO < obj.dataInicio) return false;
  if (obj.dataTermino && hojeISO > obj.dataTermino) return false;
  return true;
}

/** Resolve o núcleo principal do beneficiário priorizando vínculo direto e turmas ativas. */
function extrairNucleoIdBeneficiario(b: any): string | undefined {
  if (b.nucleo_id) return b.nucleo_id;
  const bgList = b.beneficiario_grupos || b.beneficiario_turmas || [];
  const bgAtivo = bgList.find((bg: any) => !bg?.deleted_at && (!bg?.status || bg.status === 'ativo'));
  const alvo = bgAtivo || bgList[0];
  return alvo?.grupos?.nucleo_id || alvo?.turmas?.nucleo_id || undefined;
}

function montarResumo(
  beneficiarios: any[],
  nucleos: any[],
  funcionarios: { status: string; nucleo_id?: string | null }[],
  turmas: { id: string; atividade_id?: string | null; vagas_totais: number }[],
  atividades: { id: string; nome: string; disponivel_pre_inscricao?: boolean }[],
  matriculas: { grupo_id?: string; turma_id?: string; beneficiario_id?: string }[],
  recentes: any[],
  objetosRows: any[],
  organizacoesRows: any[],
): DashboardResumo {
  const nucleoNome = new Map(nucleos.map((n) => [n.id, n.identificacao]));
  const totalBeneficiarios = beneficiarios.length;
  const aprovados = beneficiarios.filter((b) => b.status === 'ativo');
  const beneficiariosAtivos = aprovados.length;
  const ativosIds = new Set(aprovados.map((b) => b.id));

  const turmaIdsValidos = new Set(turmas.map((t) => t.id));
  const ocupacaoPorTurma = new Map<string, number>();
  const ativosEnturmadosIds = new Set<string>();
  for (const m of matriculas) {
    if (m.beneficiario_id && !ativosIds.has(m.beneficiario_id)) continue;
    const gid = m.grupo_id || m.turma_id;
    if (!gid || !turmaIdsValidos.has(gid)) continue;
    ocupacaoPorTurma.set(gid, (ocupacaoPorTurma.get(gid) ?? 0) + 1);
    if (m.beneficiario_id) ativosEnturmadosIds.add(m.beneficiario_id);
  }

  const porNucleo = new Map<string, number>();
  const beneficiariosPorNucleo: Record<string, { ativos: number; semTurma: number; total: number }> = {};
  const beneficiariosSemNucleo = { ativos: 0, semTurma: 0, total: 0 };
  let beneficiariosSemTurma = 0;

  for (const b of beneficiarios) {
    const nid = extrairNucleoIdBeneficiario(b);
    const isAtivo = b.status === 'ativo';
    const isSemTurma = isAtivo && !ativosEnturmadosIds.has(b.id);
    if (isSemTurma) beneficiariosSemTurma++;
    if (!nid) {
      beneficiariosSemNucleo.total++;
      if (isAtivo) beneficiariosSemNucleo.ativos++;
      if (isSemTurma) beneficiariosSemNucleo.semTurma++;
      continue;
    }
    if (!beneficiariosPorNucleo[nid]) beneficiariosPorNucleo[nid] = { ativos: 0, semTurma: 0, total: 0 };
    beneficiariosPorNucleo[nid].total++;
    if (isAtivo) {
      beneficiariosPorNucleo[nid].ativos++;
      porNucleo.set(nid, (porNucleo.get(nid) ?? 0) + 1);
    }
    if (isSemTurma) beneficiariosPorNucleo[nid].semTurma++;
  }

  const topNucleos = nucleos
    .map((n) => ({
      id: n.id,
      identificacao: n.identificacao,
      beneficiariosAtivos: porNucleo.get(n.id) ?? 0,
    }))
    .sort((a, b) => b.beneficiariosAtivos - a.beneficiariosAtivos)
    .slice(0, 5);

  const nucleosAtivos = nucleos.filter((n) => n.em_funcionamento !== false).length;

  // Funcionários por núcleo e sem vínculo de núcleo (administração)
  const funcionariosPorNucleo: Record<string, { ativos: number; licenca: number }> = {};
  const funcionariosSemNucleo = { ativos: 0, licenca: 0 };
  let funcionariosAtivos = 0;
  let funcionariosLicenca = 0;

  for (const f of funcionarios) {
    const nid = f.nucleo_id;
    const isAtivo = f.status === 'ativo' || f.status === 'contratado';
    const isLicenca = f.status === 'licenca_medica' || f.status === 'licenca_maternidade' || f.status === 'afastado_inss';
    if (isAtivo) funcionariosAtivos++;
    if (isLicenca) funcionariosLicenca++;
    if (!nid) {
      if (isAtivo) funcionariosSemNucleo.ativos++;
      if (isLicenca) funcionariosSemNucleo.licenca++;
      continue;
    }
    if (!funcionariosPorNucleo[nid]) funcionariosPorNucleo[nid] = { ativos: 0, licenca: 0 };
    if (isAtivo) funcionariosPorNucleo[nid].ativos++;
    if (isLicenca) funcionariosPorNucleo[nid].licenca++;
  }

  const totalVagas = turmas.reduce((acc, t) => acc + (t.vagas_totais || 0), 0);
  const totalOcupadas = turmas.reduce((acc, t) => acc + (ocupacaoPorTurma.get(t.id) ?? 0), 0);
  const vagasLivres = Math.max(0, totalVagas - totalOcupadas);
  const ocupacaoGlobal = calcularOcupacaoPercentual(totalOcupadas, totalVagas);

  const turmasPorNucleo = new Map<string, { vagas: number; ids: string[]; atividadeIds: Set<string> }>();
  for (const t of turmas) {
    const nid = (t as any).nucleo_id;
    if (!nid) continue;
    const atual = turmasPorNucleo.get(nid) || { vagas: 0, ids: [], atividadeIds: new Set<string>() };
    atual.vagas += t.vagas_totais || 0;
    atual.ids.push(t.id);
    if (t.atividade_id) atual.atividadeIds.add(t.atividade_id);
    turmasPorNucleo.set(nid, atual);
  }

  // Mapear modalidade principal de cada núcleo a partir das turmas ou de nucleo_atividades
  const nucleoAtividadeMap = new Map<string, string>();
  for (const [nid, info] of turmasPorNucleo.entries()) {
    const firstAtiv = Array.from(info.atividadeIds)[0];
    if (firstAtiv) nucleoAtividadeMap.set(nid, firstAtiv);
  }
  for (const n of nucleos) {
    if (!nucleoAtividadeMap.has(n.id) && Array.isArray(n.nucleo_atividades) && n.nucleo_atividades.length > 0) {
      const atId = n.nucleo_atividades[0]?.atividade_id;
      if (atId) nucleoAtividadeMap.set(n.id, atId);
    }
  }

  // Contagem por modalidade
  const contagemModalidade = new Map<string, number>();
  if (totalOcupadas > 0) {
    for (const t of turmas) {
      if (t.atividade_id) {
        const count = ocupacaoPorTurma.get(t.id) ?? 0;
        contagemModalidade.set(t.atividade_id, (contagemModalidade.get(t.atividade_id) ?? 0) + count);
      }
    }
  } else {
    // Fallback: alocação por núcleo da modalidade quando ainda não há enturmação específica
    for (const b of aprovados) {
      const nid = extrairNucleoIdBeneficiario(b);
      if (nid) {
        const atId = nucleoAtividadeMap.get(nid);
        if (atId) {
          contagemModalidade.set(atId, (contagemModalidade.get(atId) ?? 0) + 1);
        }
      }
    }
  }

  const atividadesEsportivas = atividades.filter(
    (a) => a.disponivel_pre_inscricao !== false && !a.nome.toLowerCase().includes("planejamento")
  );

  const distribuicaoPorModalidade = atividadesEsportivas
    .map((a) => ({
      id: a.id,
      nome: a.nome,
      total: contagemModalidade.get(a.id) ?? 0,
    }))
    .filter((a) => a.total > 0)
    .sort((a, b) => b.total - a.total);

  const mapaNucleos = nucleos.map((n) => {
    const infoTurmas = turmasPorNucleo.get(n.id) || { vagas: 0, ids: [], atividadeIds: new Set<string>() };
    const vagasDoNucleo = infoTurmas.vagas;
    let matriculadosDoNucleo = 0;
    for (const tid of infoTurmas.ids) {
      matriculadosDoNucleo += ocupacaoPorTurma.get(tid) || 0;
    }
    const taxaOcupacao = vagasDoNucleo > 0 ? (matriculadosDoNucleo / vagasDoNucleo) * 100 : 0;

    const ativSet = new Set<string>(infoTurmas.atividadeIds);
    if (Array.isArray(n.nucleo_atividades)) {
      n.nucleo_atividades.forEach((na: any) => {
        if (na?.atividade_id) ativSet.add(na.atividade_id);
      });
    }

    return {
      id: n.id,
      identificacao: n.identificacao,
      nomeLocal: n.nome_local ?? undefined,
      cep: n.cep ?? undefined,
      endereco: n.endereco ?? undefined,
      numero: n.numero ?? undefined,
      bairro: n.bairro ?? undefined,
      cidade: n.cidade ?? undefined,
      estado: n.estado ?? undefined,
      complemento: n.complemento ?? undefined,
      latitude: n.latitude ? Number(n.latitude) : undefined,
      longitude: n.longitude ? Number(n.longitude) : undefined,
      emFuncionamento: n.em_funcionamento !== false,
      organizacaoId: n.organizacao_id || n.organizacaoId,
      organizacaoNome: (n.organizacoes || n.organizacao)?.nome,
      totalVagas: vagasDoNucleo,
      totalMatriculados: matriculadosDoNucleo,
      vagasLivres: Math.max(0, vagasDoNucleo - matriculadosDoNucleo),
      taxaOcupacao: Number(taxaOcupacao.toFixed(1)),
      atividadeIds: Array.from(ativSet),
    };
  });

  const nucleosDetalhados = nucleos.map((n) => ({
    id: n.id,
    identificacao: n.identificacao,
    cidade: n.cidade ?? undefined,
    estado: n.estado ?? undefined,
    organizacaoId: n.organizacao_id || n.organizacaoId,
    organizacao: n.organizacoes || n.organizacao ? {
      id: (n.organizacoes || n.organizacao).id,
      nome: (n.organizacoes || n.organizacao).nome,
      estado: (n.organizacoes || n.organizacao).estado ?? undefined,
      cidade: (n.organizacoes || n.organizacao).cidade ?? undefined,
    } : undefined,
  }));

  const objetosResumo: DashboardObjetoResumo[] = objetosRows.map((o) => ({
    id: o.id,
    status: o.status ?? undefined,
    tipoDuracao: o.tipo_duracao ?? undefined,
    dataInicio: o.data_inicio ?? undefined,
    dataTermino: o.data_termino ?? undefined,
    dataEvento: o.data_evento ?? undefined,
    organizacaoId: o.organizacao_id ?? undefined,
  }));
  const totalObjetos = objetosResumo.length;
  const objetosVigentes = objetosResumo.filter((o) => isObjetoVigente(o)).length;

  const organizacoes = organizacoesRows
    .map((org) => ({
      id: org.id,
      nome: org.nome,
      estado: org.estado ?? undefined,
      status: org.status ?? undefined,
      objetoId: org.objeto_id ?? undefined,
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const totalOrganizacoes = organizacoes.length;
  const organizacoesAtivas = organizacoes.filter((org) => org.status === 'ativa').length;

  // Construir turmasPorNucleo para o retorno
  const turmasPorNucleoMap: Record<string, { total: number; vagas: number; ocupadas: number }> = {};
  for (const [nid, info] of turmasPorNucleo.entries()) {
    let ocupadasDoNucleo = 0;
    for (const tid of info.ids) {
      ocupadasDoNucleo += ocupacaoPorTurma.get(tid) ?? 0;
    }
    turmasPorNucleoMap[nid] = {
      total: info.ids.length,
      vagas: info.vagas,
      ocupadas: ocupadasDoNucleo,
    };
  }

  // Matriculas por turma para o retorno
  const matriculasPorTurmaMap: Record<string, number> = {};
  for (const [tid, count] of ocupacaoPorTurma.entries()) {
    matriculasPorTurmaMap[tid] = count;
  }

  return {
    beneficiariosAtivos,
    beneficiariosSemTurma,
    totalBeneficiarios,
    nucleosAtivos,
    totalNucleos: nucleos.length,
    totalObjetos,
    objetosVigentes,
    totalOrganizacoes,
    organizacoesAtivas,
    funcionariosAtivos,
    funcionariosLicenca,
    totalTurmas: turmas.length,
    totalVagas,
    totalOcupadas,
    vagasLivres,
    ocupacaoGlobal,
    totalModalidades: atividadesEsportivas.length,
    topNucleos,
    distribuicaoPorModalidade,
    mapaNucleos,
    nucleosDetalhados,
    objetosResumo,
    organizacoes,
    turmasPorNucleo: turmasPorNucleoMap,
    beneficiariosPorNucleo,
    beneficiariosSemNucleo,
    funcionariosPorNucleo,
    funcionariosSemNucleo,
    matriculasPorTurma: matriculasPorTurmaMap,
    recentes: recentes.map((b) => {
      const bgList = b.beneficiario_grupos || b.beneficiario_turmas || [];
      const bgAtivo = bgList.find((bg: any) => !bg?.deleted_at && (!bg?.status || bg.status === 'ativo')) || bgList[0];
      const nomeDoNucleo =
        (b.nucleo_id ? nucleoNome.get(b.nucleo_id) : undefined) ||
        b.nucleos?.identificacao ||
        bgAtivo?.grupos?.nucleos?.identificacao ||
        bgAtivo?.turmas?.nucleos?.identificacao;
      const nucleoIdResolvido =
        b.nucleo_id ||
        bgAtivo?.grupos?.nucleo_id ||
        bgAtivo?.turmas?.nucleo_id ||
        undefined;
      return {
        id: b.id,
        nomeCompleto: b.nome_completo,
        status: b.status,
        dataCadastro: b.data_cadastro || b.created_at,
        nucleo: nomeDoNucleo || "—",
        nucleoId: nucleoIdResolvido,
      };
    }),
  };
}

export const dashboardApi = {
  async resumo(): Promise<DashboardResumo> {
    const sb = createClient();
    const [
      beneficiariosData,
      nucleosRes,
      funcionariosRes,
      turmasRes,
      atividadesRes,
      matriculasData,
      recentesRes,
      objetosRes,
      organizacoesRes,
    ] = await Promise.all([
      fetchAllInBatches((from, to) =>
        sb
          .from('beneficiarios')
          .select('id, status, nucleo_id, beneficiario_grupos(status, deleted_at, grupos(nucleo_id))')
          .is('deleted_at', null)
          .order('id', { ascending: true })
          .range(from, to)
      ),
      sb.from('nucleos').select('id, identificacao, nome_local, cep, endereco, numero, bairro, cidade, estado, complemento, latitude, longitude, em_funcionamento, organizacao_id, organizacoes(id, nome, estado, cidade), nucleo_atividades(atividade_id)').is('deleted_at', null),
      sb.from('funcionarios').select('status, nucleo_id').is('deleted_at', null),
      sb.from('grupos').select('id, nucleo_id, atividade_id, vagas_totais').is('deleted_at', null),
      sb.from('atividades').select('id, nome, disponivel_pre_inscricao').is('deleted_at', null),
      fetchAllInBatches((from, to) =>
        sb
          .from('beneficiario_grupos')
          .select('grupo_id, beneficiario_id')
          .is('deleted_at', null)
          .eq('status', 'ativo')
          .order('id', { ascending: true })
          .range(from, to)
      ),
      sb.from('beneficiarios')
        .select('id, nome_completo, status, data_cadastro, created_at, nucleo_id, nucleos(identificacao), beneficiario_grupos(status, deleted_at, grupos(nucleo_id, nucleos(identificacao)))')
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .limit(5),
      sb.from('objetos').select('id, status, tipo_duracao, data_inicio, data_termino, data_evento, organizacao_id').is('deleted_at', null),
      sb.from('organizacoes').select('id, nome, status, objeto_id, cidade, estado').is('deleted_at', null),
    ]);

    for (const r of [
      nucleosRes, funcionariosRes, turmasRes,
      atividadesRes, recentesRes, objetosRes, organizacoesRes,
    ]) {
      if (r.error) throw r.error;
    }

    return montarResumo(
      beneficiariosData ?? [],
      nucleosRes.data ?? [],
      funcionariosRes.data ?? [],
      turmasRes.data ?? [],
      atividadesRes.data ?? [],
      matriculasData ?? [],
      recentesRes.data ?? [],
      objetosRes.data ?? [],
      organizacoesRes.data ?? [],
    );
  },
};

export interface TurmaMesmoBlocoApi {
  id: string;
  nome: string;
  vagasOcupadas: number;
  horaInicio?: string;
  horaFim?: string;
  execucaoStatus?: ExecucaoSessaoApi['status'] | null;
}

export interface SlotAulaGrid {
  id: string;
  turmaId: string;
  turmaNome: string;
  turmasIds?: string[];
  turmasNomes?: string[];
  dia: 'Dom' | 'Seg' | 'Ter' | 'Qua' | 'Qui' | 'Sex' | 'Sáb';
  diaSemanaNum: number;
  inicio: number;
  fim: number;
  horaInicioRaw?: string;
  horaFimRaw?: string;
  duracaoHoras?: number;
  atividadeId?: string;
  atividadeNome?: string;
  nucleoId?: string;
  nucleoNome?: string;
}

export const areaProfessorApi = {
  async getDadosProfessor(userId: string, targetFuncionarioId?: string) {
    const sb = createClient();

    const { data: usuario } = await (sb.from('usuarios') as any)
      .select('id, nome_completo, email, tipo, perfil_id, entidade_id')
      .eq('id', userId)
      .maybeSingle();

    const isAdmin = usuario?.tipo === 'admin';
    const funcionarioId = (isAdmin && targetFuncionarioId) ? targetFuncionarioId : usuario?.entidade_id;

    let funcionario = null;
    if (funcionarioId) {
      const { data: f, error: errF } = await (sb.from('funcionarios') as any)
        .select('*, nucleos:nucleo_id(*)')
        .eq('id', funcionarioId)
        .maybeSingle();

      if (errF) {
        console.warn('Erro ao carregar dados do funcionario:', errF);
      }
      funcionario = f ? mapFuncionario(f) : null;
    }

    let turmaIds: string[] = [];
    if (funcionarioId) {
      const { data: resp } = await (sb.from('grupo_responsaveis') as any)
        .select('grupo_id')
        .eq('funcionario_id', funcionarioId);
      turmaIds = (resp ?? []).map((r: any) => r.grupo_id);
    }

    let queryTurmas = sb.from('grupos').select(`
      *,
      nucleos(*),
      atividades(*),
      grupo_horarios(*),
      grupo_responsaveis(*, funcionarios(nome_completo))
    `).is('deleted_at', null);

    if (turmaIds.length > 0) {
      queryTurmas = queryTurmas.in('id', turmaIds);
    } else if (funcionario?.nucleoId) {
      queryTurmas = queryTurmas.eq('nucleo_id', funcionario.nucleoId);
    } else {
      // Trava de segurança hermética: se o professor não tem turmas e nem polo vinculado,
      // NUNCA disparar select sem filtro para não vazar turmas de outros polos do sistema!
      queryTurmas = queryTurmas.eq('id', '00000000-0000-0000-0000-000000000000');
    }

    const { data: turmasRaw } = await queryTurmas;
    const turmasMapped = (turmasRaw ?? []).map(mapTurma);

    const turmaMap = new Map<string, { raw: any; mapped: TurmaApi }>();
    (turmasRaw ?? []).forEach((t: any, idx: number) => {
      const mapped = turmasMapped[idx];
      if (t?.id && mapped) {
        turmaMap.set(t.id, { raw: t, mapped });
      }
    });

    // Reunir blocos onde as turmas do professor são titulares OU participantes adicionais
    const horariosUnicosMap = new Map<string, { th: any; fallbackGroup?: any }>();
    (turmasRaw ?? []).forEach((t: any) => {
      const horarios = t.grupo_horarios ?? t.turma_horarios ?? [];
      horarios.forEach((th: any) => {
        if (!th?.id) return;
        if (!horariosUnicosMap.has(th.id)) {
          horariosUnicosMap.set(th.id, { th, fallbackGroup: t });
        }
      });
    });

    const targetIdsHorarios = turmasMapped.map((t) => t.id);
    if (targetIdsHorarios.length > 0) {
      const { data: horariosExtras } = await (sb.from('grupo_horarios') as any)
        .select('*, nucleos(id, identificacao), atividades(*), funcionarios(id, nome_completo)')
        .overlaps('grupos_adicionais_ids', targetIdsHorarios);

      (horariosExtras ?? []).forEach((th: any) => {
        if (th?.id && !horariosUnicosMap.has(th.id)) {
          horariosUnicosMap.set(th.id, { th });
        }
      });
    }

    const slotsGrid: SlotAulaGrid[] = [];
    horariosUnicosMap.forEach(({ th, fallbackGroup }) => {
      const adicionais: string[] = Array.isArray(th.grupos_adicionais_ids)
        ? th.grupos_adicionais_ids.filter(Boolean)
        : [];
      const participantesIds = Array.from(
        new Set([th.grupo_id, ...adicionais].filter(Boolean))
      ) as string[];

      const turmasDoBlocoIds = participantesIds.filter((pid) => turmaMap.has(pid));
      if (turmasDoBlocoIds.length === 0) return;

      // Propagar o bloco em memória para todas as turmas participantes na área do professor
      for (const pid of turmasDoBlocoIds) {
        const entry = turmaMap.get(pid);
        if (!entry) continue;
        const jaPossui = (entry.mapped.slots ?? []).some(
          (s) =>
            (th.id && s.id === th.id) ||
            (s.diaSemana === th.dia_semana &&
              s.horaInicio === th.hora_inicio &&
              s.horaFim === th.hora_fim)
        );
        if (!jaPossui) {
          entry.mapped.slots = [
            ...(entry.mapped.slots ?? []),
            mapGrupoHorarioSlot(th, entry.raw),
          ];
        }
      }

      const turmaPrincipalId =
        th.grupo_id && turmaMap.has(th.grupo_id) ? th.grupo_id : turmasDoBlocoIds[0];
      const turmaPrincipal = turmaMap.get(turmaPrincipalId)!;
      const turmasDoBlocoNomes = turmasDoBlocoIds.map(
        (pid) => turmaMap.get(pid)!.mapped.nome
      );

      const hInicioStr = String(th.hora_inicio || '08:00');
      const hFimStr = String(th.hora_fim || '10:00');
      const [hIn, mIn] = hInicioStr.split(':').map(Number);
      const [hFim, mFim] = hFimStr.split(':').map(Number);
      const inicioDec = (hIn || 0) + ((mIn || 0) / 60);
      const fimDec = (hFim || 0) + ((mFim || 0) / 60);
      const duracao = Math.max(0.5, fimDec - inicioDec);

      slotsGrid.push({
        id: th.id || `${turmaPrincipalId}-${th.dia_semana}`,
        turmaId: turmaPrincipalId,
        turmaNome: turmaPrincipal.mapped.nome,
        turmasIds: turmasDoBlocoIds,
        turmasNomes: turmasDoBlocoNomes,
        dia: (DIA_KEY_MAP[th.dia_semana] as any) || 'Seg',
        diaSemanaNum: th.dia_semana,
        inicio: isNaN(hIn) ? 8 : hIn,
        fim: isNaN(hFim) ? 10 : hFim,
        horaInicioRaw: hInicioStr.slice(0, 5),
        horaFimRaw: hFimStr.slice(0, 5),
        duracaoHoras: Number(duracao.toFixed(2)),
        atividadeId: th.atividade_id || turmaPrincipal.raw.atividade_id || fallbackGroup?.atividade_id,
        atividadeNome: th.atividades?.nome || turmaPrincipal.raw.atividades?.nome || fallbackGroup?.atividades?.nome,
        nucleoId: th.nucleo_id || turmaPrincipal.raw.nucleo_id || fallbackGroup?.nucleo_id,
        nucleoNome: th.nucleos?.identificacao || turmaPrincipal.raw.nucleos?.identificacao || fallbackGroup?.nucleos?.identificacao,
      });
    });

    const targetTurmaIds = turmasMapped.map((t) => t.id);
    let beneficiariosMapped: BeneficiarioApi[] = [];
    const bMap = new Map<string, BeneficiarioApi>();

    if (targetTurmaIds.length > 0) {
      const { data: bTurmas } = await (sb.from('beneficiario_grupos') as any)
        .select(`
          grupo_id,
          beneficiarios(*, nucleos(identificacao))
        `)
        .in('grupo_id', targetTurmaIds)
        .is('deleted_at', null)
        .eq('status', 'ativo');

      const ocupadosMap = new Map<string, number>();
      (bTurmas ?? []).forEach((bt: any) => {
        const gid = bt.grupo_id || bt.turma_id;
        if (!bt.beneficiarios || bt.beneficiarios.deleted_at) return;

        ocupadosMap.set(gid, (ocupadosMap.get(gid) ?? 0) + 1);

        let mappedBen = bMap.get(bt.beneficiarios.id);
        if (!mappedBen) {
          mappedBen = mapBeneficiario(bt.beneficiarios);
          bMap.set(bt.beneficiarios.id, mappedBen);
        }

        const turmaMeta = turmaMap.get(gid)?.mapped;
        if (turmaMeta) {
          const listaAtual = mappedBen.turmasInfo ?? [];
          const jaPossui = listaAtual.some((item) => (item.grupoId || item.turmaId) === gid);
          if (!jaPossui) {
            mappedBen.turmasInfo = [
              ...listaAtual,
              {
                grupoId: turmaMeta.id,
                turmaId: turmaMeta.id,
                grupoNome: turmaMeta.nome,
                turmaNome: turmaMeta.nome,
                nucleoId: turmaMeta.nucleoId,
                nucleoNome: turmaMeta.nucleo?.identificacao,
                atividadeId: turmaMeta.atividadeId || undefined,
                atividadeNome: turmaMeta.atividade?.nome,
              },
            ];
          }
        }
      });
      for (const tm of turmasMapped) {
        const ocupadas = ocupadosMap.get(tm.id) ?? 0;
        tm.vagasOcupadas = ocupadas;
        tm.vagasLivres = Math.max(0, tm.vagasTotais - ocupadas);
      }
      beneficiariosMapped = Array.from(bMap.values());
    }

    // Contagem real e transparente de beneficiários do Polo do Professor (incluindo lista somente leitura dos sem turma)
    const poloId = funcionario?.nucleoId || turmasMapped[0]?.nucleoId;
    let totalBeneficiariosPolo = beneficiariosMapped.length;
    let totalSemTurmaPolo = 0;
    let beneficiariosSemTurma: BeneficiarioApi[] = [];

    if (poloId) {
      try {
        const { count: countTotal } = await (sb.from('beneficiarios') as any)
          .select('*', { count: 'exact', head: true })
          .eq('nucleo_id', poloId)
          .eq('status', 'ativo')
          .is('deleted_at', null);

        if (typeof countTotal === 'number') {
          totalBeneficiariosPolo = countTotal;
        }

        const { data: bSemGrupo } = await (sb.from('beneficiarios') as any)
          .select('*, nucleos(identificacao), beneficiario_grupos!left(id, status, deleted_at)')
          .eq('nucleo_id', poloId)
          .eq('status', 'ativo')
          .is('deleted_at', null);

        if (bSemGrupo) {
          const filtradosSemGrupo = bSemGrupo.filter((b: any) => {
            const gruposAtivos = (b.beneficiario_grupos ?? []).filter(
              (bg: any) => bg.status === 'ativo' && !bg.deleted_at
            );
            return gruposAtivos.length === 0;
          });
          totalSemTurmaPolo = filtradosSemGrupo.length;
          beneficiariosSemTurma = filtradosSemGrupo
            .filter((b: any) => !bMap.has(b.id))
            .map((b: any) => mapBeneficiario({ ...b, beneficiario_grupos: [] }));
        }
      } catch (errPolo) {
        console.warn('Erro ao consultar totais do polo do professor:', errPolo);
      }
    }

    // Buscar registro de ponto hoje para o colaborador
    let pontoHoje: { entrada?: string; saida?: string; registrado: boolean } = { registrado: false };
    if (funcionarioId) {
      const dataHojeStr = new Date().toISOString().split('T')[0];
      const { data: pontos } = await (sb.from('registros_ponto') as any)
        .select('*')
        .eq('funcionario_id', funcionarioId)
        .eq('data', dataHojeStr);

      if (pontos && pontos.length > 0) {
        const entrada = pontos.find((p: any) => p.tipo === 'entrada')?.hora;
        const saida = pontos.find((p: any) => p.tipo === 'saida')?.hora;
        pontoHoje = {
          entrada: entrada ? String(entrada).slice(0, 5) : undefined,
          saida: saida ? String(saida).slice(0, 5) : undefined,
          registrado: Boolean(entrada || saida),
        };
      }
    }

    // Verificar se o polo possui homologação oficial gravada
    let gradeHomologadaOficial = false;
    const nucleoIdAlvo = funcionario?.nucleoId || (turmasMapped[0]?.nucleoId);
    if (nucleoIdAlvo) {
      try {
        const { data: configGrade } = await (sb.from('configuracoes') as any)
          .select('id, valor')
          .eq('chave', `grade_homologada_${nucleoIdAlvo}`)
          .maybeSingle();

        gradeHomologadaOficial = Boolean(configGrade);
      } catch (err) {
        console.warn('Erro ao consultar configuracao de grade homologada:', err);
      }
    }

    // Salvaguarda adicional: se o polo já possui turmas com horários mapeados, a grade é tratada como homologada
    const temTurmasComHorario = turmasMapped.length > 0 && turmasMapped.some((t: any) => (t.slots?.length ?? 0) > 0);
    if (temTurmasComHorario) {
      gradeHomologadaOficial = true;
    }

    return {
      usuario,
      funcionario,
      turmas: turmasMapped,
      slotsGrid,
      beneficiarios: beneficiariosMapped,
      beneficiariosSemTurma,
      pontoHoje,
      totalBeneficiariosPolo,
      totalSemTurmaPolo,
      isAdmin,
      targetFuncionarioId: funcionarioId,
      gradeHomologada: gradeHomologadaOficial,
    };
  },

  async salvarPresencas(payload: { turmaId: string; dataAula: string; presencas: Array<{ beneficiarioId: string; presente: boolean }>; atividadeId?: string }) {
    const sb = createClient();
    const rows = payload.presencas.map((p) => ({
      grupo_id: payload.turmaId,
      data: payload.dataAula,
      beneficiario_id: p.beneficiarioId,
      presente: p.presente,
      status: p.presente ? 'presente' : 'falta',
      updated_at: new Date().toISOString(),
    }));

    const { error } = await (sb.from('registros_presenca') as any)
      .upsert(rows, { onConflict: 'grupo_id,data,beneficiario_id' });

    if (error) throw error;

    if (payload.atividadeId) {
      await (sb as any).from('execucoes_sessao')
        .update({ atividade_id: payload.atividadeId })
        .eq('grupo_id', payload.turmaId)
        .eq('data', payload.dataAula)
        .is('atividade_id', null);
    }

    return true;
  },

  async salvarAplicacaoAtividade(payload: { turmaId: string; funcionarioId: string; dataAula: string; horaInicio: string; horaFim?: string; descricao: string; fotoUrl?: string }) {
    const sb = createClient();
    const { error: errConf } = await (sb.from('confirmacoes_atividade') as any).insert({
      grupo_id: payload.turmaId,
      enviado_por: payload.funcionarioId,
      data: payload.dataAula,
      observacao: payload.descricao,
      storage_key: payload.fotoUrl || null,
    });

    if (errConf) console.warn("Aviso ao salvar confirmacoes_atividade:", errConf.message);

    const { error: errPonto } = await (sb.from('registros_ponto') as any).insert({
      funcionario_id: payload.funcionarioId,
      data: payload.dataAula,
      tipo: 'entrada',
      hora: payload.horaInicio,
      status: 'confirmado',
      observacao: `Atividade ministrada no grupo: ${payload.descricao}`,
    });

    if (errPonto) console.warn("Aviso ao salvar registros_ponto:", errPonto.message);

    return true;
  },

  async buscarPresencasTurma(turmaId: string, dataAula?: string) {
    const sb = createClient();
    let q = (sb.from('registros_presenca') as any)
      .select('*')
      .eq('grupo_id', turmaId);
    if (dataAula) {
      q = q.eq('data', dataAula);
    }
    const { data, error } = await q;
    if (error) throw error;
    return data ?? [];
  },

  async obterStatusPontoHoje(funcionarioId: string, data?: string): Promise<{
    horaEntrada: string | null;
    horaSaida: string | null;
    proximaAcao: 'entrada' | 'saida' | 'concluido';
  }> {
    const sb = createClient();
    const dataHoje = data || getDataHojeBrasil();
    const { data: res, error } = await (sb.rpc as any)('obter_status_ponto_hoje', {
      p_funcionario_id: funcionarioId,
      p_data: dataHoje,
    });

    if (error || !res) {
      // Fallback em caso de erro no RPC
      const { data: pontos } = await (sb.from('registros_ponto') as any)
        .select('hora, tipo')
        .eq('funcionario_id', funcionarioId)
        .eq('data', dataHoje);
      const entrada = (pontos || []).find((p: any) => p.tipo === 'entrada');
      const saida = (pontos || []).find((p: any) => p.tipo === 'saida');
      return {
        horaEntrada: entrada?.hora ? String(entrada.hora).slice(0, 5) : null,
        horaSaida: saida?.hora ? String(saida.hora).slice(0, 5) : null,
        proximaAcao: !entrada ? 'entrada' : !saida ? 'saida' : 'concluido',
      };
    }

    return {
      horaEntrada: res.hora_entrada || null,
      horaSaida: res.hora_saida || null,
      proximaAcao: res.proxima_acao || 'entrada',
    };
  },

  async salvarBatidaPonto(payload: { funcionarioId: string; tipo: 'entrada' | 'saida'; data?: string; hora?: string; observacao?: string }) {
    const sb = createClient();
    const dataHoje = payload.data || getDataHojeBrasil();
    const horaAtual = payload.hora || `${getHoraAgoraBrasil()}:00`;
    
    // Tentar via RPC seguro (compativel com Kiosk publico deslogado)
    const { data: rpcData, error: rpcError } = await (sb.rpc as any)('registrar_ponto_publico', {
      p_funcionario_id: payload.funcionarioId,
      p_tipo: payload.tipo,
      p_data: dataHoje,
      p_hora: horaAtual,
      p_observacao: payload.observacao || null,
    });

    if (!rpcError) {
      return rpcData || true;
    }

    if (rpcError?.message && !rpcError.message.includes('function') && !rpcError.message.includes('schema')) {
      throw new Error(rpcError.message);
    }

    // Fallback para insercao direta se RPC nao existir
    const { data, error } = await (sb.from('registros_ponto') as any).insert({
      funcionario_id: payload.funcionarioId,
      data: dataHoje,
      tipo: payload.tipo,
      hora: horaAtual,
      status: 'ok',
      observacao: payload.observacao || null,
    }).select().single();

    if (error) throw error;
    return data || true;
  },

  async uploadComprovacao(file: File | Blob, nomeArquivo: string): Promise<string> {
    const sb = createClient();
    const extension = nomeArquivo.split('.').pop() || 'jpg';
    const path = `atividades/${Date.now()}_${Math.random().toString(36).substring(7)}.${extension}`;
    const { data, error } = await sb.storage.from('comprovacoes').upload(path, file, {
      upsert: true,
      contentType: file.type || 'image/jpeg',
    });
    if (error) throw error;
    return data.path;
  },

  async homologarGradeSemanal(params: {
    nucleoId: string;
    funcionarioId: string;
    turmas: Array<{
      id: string;
      identificador: string;
      min: number;
      max: number;
      label: string;
    }>;
    diasSelecionados: string[];
    gradeHorarios: Array<{
      id: string;
      dia: string;
      inicio: string;
      fim: string;
      turmasIds: string[];
    }>;
  }): Promise<{
    turmasCriadas: any[];
    horariosCriados: any[];
    primeiraTurmaId: string | null;
  }> {
    const sb = createClient();

    const gruposPayload = params.turmas.map((t) => ({
      id: t.id,
      identificador: t.identificador,
      min: t.min,
      max: t.max,
      label: t.label || `Turma ${t.identificador}`,
    }));

    const { data: rpcRes, error: rpcErr } = await (sb as any).rpc('homologar_grade_grupos', {
      p_nucleo_id: params.nucleoId,
      p_responsavel_id: params.funcionarioId || null,
      p_grupos: gruposPayload,
      p_dias_selecionados: params.diasSelecionados,
      p_grade_horarios: params.gradeHorarios,
    });

    if (rpcErr) {
      console.error('Erro na RPC homologar_grade_grupos:', rpcErr);
      throw new Error(rpcErr.message || 'Erro ao homologar a grade de grupos no banco de dados.');
    }

    const grupos = rpcRes?.grupos || [];
    const primeiraTurmaId = grupos[0]?.id || null;

    return {
      turmasCriadas: grupos,
      horariosCriados: params.gradeHorarios,
      primeiraTurmaId,
    };
  },

  async getHorariosAdicionaisTurma(turmaId: string): Promise<HorarioTurmaApi[]> {
    if (!turmaId) return [];
    const sb = await getSupabase();
    const { data, error } = await (sb.from('grupo_horarios') as any)
      .select('*, nucleos(id, identificacao), atividades(*), funcionarios(id, nome_completo)')
      .contains('grupos_adicionais_ids', [turmaId]);

    if (error) {
      console.warn('Erro ao buscar horários adicionais da turma:', error);
      return [];
    }

    return (data ?? []).map((th: any) => mapGrupoHorarioSlot(th, { id: turmaId }));
  },

  async getTurmasMesmoBloco(turmaId: string, dataAula: string): Promise<TurmaMesmoBlocoApi[]> {
    if (!turmaId || !dataAula) return [];
    const sb = await getSupabase();
    const parts = dataAula.split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return [];
    const diaSemana = new Date(parts[0], parts[1] - 1, parts[2]).getDay();

    const { data: grupoAtual } = await sb
      .from('grupos')
      .select('id, nucleo_id')
      .eq('id', turmaId)
      .is('deleted_at', null)
      .maybeSingle();
    if (!grupoAtual) return [];

    const [titularRes, adicionalRes] = await Promise.all([
      (sb.from('grupo_horarios') as any)
        .select('id, grupo_id, nucleo_id, dia_semana, hora_inicio, hora_fim, grupos_adicionais_ids')
        .eq('grupo_id', turmaId)
        .eq('dia_semana', diaSemana),
      (sb.from('grupo_horarios') as any)
        .select('id, grupo_id, nucleo_id, dia_semana, hora_inicio, hora_fim, grupos_adicionais_ids')
        .contains('grupos_adicionais_ids', [turmaId])
        .eq('dia_semana', diaSemana),
    ]);

    const slotsDia = [...(titularRes.data ?? []), ...(adicionalRes.data ?? [])];
    if (slotsDia.length === 0) return [];

    const blocoIdsSet = new Set<string>();
    const refSlot = slotsDia[0];
    for (const s of slotsDia) {
      if (s.grupo_id) blocoIdsSet.add(s.grupo_id);
      if (Array.isArray(s.grupos_adicionais_ids)) {
        for (const gid of s.grupos_adicionais_ids) {
          if (gid) blocoIdsSet.add(gid);
        }
      }
    }

    // Fallback de segurança: incluir turmas do mesmo núcleo com exatamente o mesmo horário no dia
    if (grupoAtual.nucleo_id && refSlot?.hora_inicio && refSlot?.hora_fim) {
      const { data: mesmoHorario } = await (sb.from('grupo_horarios') as any)
        .select('grupo_id, grupos_adicionais_ids')
        .eq('nucleo_id', grupoAtual.nucleo_id)
        .eq('dia_semana', diaSemana)
        .eq('hora_inicio', refSlot.hora_inicio)
        .eq('hora_fim', refSlot.hora_fim);

      for (const s of mesmoHorario ?? []) {
        if (s.grupo_id) blocoIdsSet.add(s.grupo_id);
        if (Array.isArray(s.grupos_adicionais_ids)) {
          for (const gid of s.grupos_adicionais_ids) {
            if (gid) blocoIdsSet.add(gid);
          }
        }
      }
    }

    const todosIds = Array.from(blocoIdsSet);
    if (todosIds.length <= 1) return [];

    const [{ data: gruposInfo }, { data: matriculas }, { data: execucoes }] = await Promise.all([
      sb
        .from('grupos')
        .select('id, nome, tipo, nucleo_id')
        .in('id', todosIds)
        .is('deleted_at', null),
      sb
        .from('beneficiario_grupos')
        .select('grupo_id')
        .in('grupo_id', todosIds)
        .eq('status', 'ativo')
        .is('deleted_at', null),
      (sb as any)
        .from('execucoes_sessao')
        .select('grupo_id, status, criado_em')
        .in('grupo_id', todosIds)
        .eq('data', dataAula)
        .order('criado_em', { ascending: true }),
    ]);

    const ocupadosMap = new Map<string, number>();
    for (const m of matriculas ?? []) {
      ocupadosMap.set(m.grupo_id, (ocupadosMap.get(m.grupo_id) ?? 0) + 1);
    }

    const statusMap = new Map<string, ExecucaoSessaoApi['status']>();
    for (const e of execucoes ?? []) {
      if (e.status && e.status !== 'rejeitada') {
        statusMap.set(e.grupo_id, e.status);
      }
    }

    const horaIni = refSlot?.hora_inicio ? String(refSlot.hora_inicio).slice(0, 5) : undefined;
    const horaFim = refSlot?.hora_fim ? String(refSlot.hora_fim).slice(0, 5) : undefined;

    return (gruposInfo ?? [])
      .filter((g: any) => !grupoAtual.nucleo_id || g.nucleo_id === grupoAtual.nucleo_id)
      .filter((g: any) => g.tipo !== 'operacional' && !String(g.nome || '').toLowerCase().includes('planejamento'))
      .sort((a: any, b: any) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'))
      .map((g: any) => ({
        id: g.id,
        nome: g.nome,
        vagasOcupadas: ocupadosMap.get(g.id) ?? 0,
        horaInicio: horaIni,
        horaFim: horaFim,
        execucaoStatus: statusMap.get(g.id) ?? null,
      }));
  },
};

export const professoresApi = areaProfessorApi;

interface ExecucaoSessaoFiltro {
  turmaId?: string;
  grupoId?: string;
  professorId?: string;
  nucleoId?: string;
  nucleoIds?: string[];
  status?: string;
  data?: string;
  dataInicio?: string;
  dataFim?: string;
}

function buildExecucaoSessaoFilter<TQuery extends {
  eq: (col: string, val: string) => TQuery;
  in: (col: string, vals: string[]) => TQuery;
  gte: (col: string, val: string) => TQuery;
  lte: (col: string, val: string) => TQuery;
  or: (filters: string) => TQuery;
}>(q: TQuery, p?: ExecucaoSessaoFiltro): { query: TQuery; vazio: boolean } {
  let atual = q;
  const targetId = p?.grupoId || p?.turmaId;
  if (targetId) atual = atual.eq('grupo_id', targetId);
  if (p?.professorId) atual = atual.eq('professor_id', p.professorId);

  if (p?.nucleoId) {
    atual = atual.eq('grupos.nucleo_id', p.nucleoId);
  } else if (Array.isArray(p?.nucleoIds)) {
    if (p.nucleoIds.length === 0) return { query: atual, vazio: true };
    atual = atual.in('grupos.nucleo_id', p.nucleoIds);
  }

  if (p?.status) {
    if (p.status === 'pendente_aprovacao') {
      atual = atual.or('status.eq.pendente_aprovacao,status_aprovacao.eq.pendente_aprovacao');
    } else {
      atual = atual.eq('status', p.status);
    }
  }

  if (p?.data) atual = atual.eq('data', p.data);
  if (p?.dataInicio) atual = atual.gte('data', p.dataInicio);
  if (p?.dataFim) atual = atual.lte('data', p.dataFim);

  return { query: atual, vazio: false };
}

export const execucoesSessaoApi = {
  async iniciarSessao(params: {
    turmaId: string;
    professorId: string;
    data: string;
    horaInicioPrevista: string;
    horaFimPrevista: string;
    horaInicioReal?: string;
    nucleoId?: string;
    sessaoId?: string;
    atividadeId?: string;
    justificativaRetroativa?: string;
  }): Promise<ExecucaoSessaoApi> {
    const sb = createClient();
    const now = new Date();
    const horaPonto = `${getHoraAgoraBrasil()}:00`;
    const isPendente = Boolean(params.justificativaRetroativa && params.justificativaRetroativa.trim().length > 0);

    // Bloqueio absoluto: data futura
    const hojeISO = getDataHojeBrasil();
    if (params.data > hojeISO) {
      throw new Error('Não é permitido iniciar uma sessão em data futura.');
    }

    // Bloqueia se tiver aula auto-encerrada pendente de confirmação
    const { data: autoEncerradas } = await (sb as any).from('execucoes_sessao')
      .select('id')
      .eq('professor_id', params.professorId)
      .eq('status', 'encerrada_automaticamente')
      .limit(1);

    if (autoEncerradas && autoEncerradas.length > 0) {
      throw new Error('Você possui uma sessão encerrada automaticamente que precisa ser confirmada antes de iniciar uma nova.');
    }

    // Evita duplicatas: se já existir aula ativa para a turma na data, retorna ela
    const { data: existente } = await (sb as any).from('execucoes_sessao')
      .select('*')
      .eq('grupo_id', params.turmaId)
      .eq('data', params.data)
      .in('status', ['em_andamento', 'pendente_aprovacao', 'concluida'])
      .order('criado_em', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existente) {
      return mapExecucaoSessao(existente);
    }

    // Se nucleoId não foi informado explicitamente, herdar do grupo
    let nucleoIdFinal = params.nucleoId;
    if (!nucleoIdFinal) {
      const { data: turmaData } = await (sb as any).from('grupos')
        .select('nucleo_id')
        .eq('id', params.turmaId)
        .maybeSingle();
      nucleoIdFinal = turmaData?.nucleo_id || null;
    }

    // Regra de Ouro 3: Hora Real (Verdade Efetiva vs. Hora do Clique)
    // Se data for retroativa ou informada horaInicioReal, salvar o horário do evento no dia da aula, não o timestamp now do clique dias depois.
    const isRetroativa = params.data < hojeISO;
    let horaInicioRealFinal: string;
    if (params.horaInicioReal) {
      horaInicioRealFinal = params.horaInicioReal.includes('T')
        ? params.horaInicioReal
        : `${params.data}T${params.horaInicioReal.length === 5 ? `${params.horaInicioReal}:00` : params.horaInicioReal}`;
    } else if (isRetroativa) {
      const horaPadrao = params.horaInicioPrevista || '08:00';
      horaInicioRealFinal = `${params.data}T${horaPadrao.length === 5 ? `${horaPadrao}:00` : horaPadrao}`;
    } else {
      horaInicioRealFinal = now.toISOString();
    }

    const payload = {
      grupo_id: params.turmaId,
      nucleo_id: nucleoIdFinal || null,
      sessao_id: params.sessaoId || null,
      atividade_id: params.atividadeId || null,
      professor_id: params.professorId,
      data: params.data,
      hora_inicio_prevista: params.horaInicioPrevista,
      hora_fim_prevista: params.horaFimPrevista,
      hora_inicio_real: horaInicioRealFinal,
      status: isPendente ? 'pendente_aprovacao' : 'em_andamento',
      status_aprovacao: isPendente ? 'pendente_aprovacao' : 'aprovado',
      justificativa_retroativa: params.justificativaRetroativa || null,
    };

    const { data, error } = await (sb as any).from('execucoes_sessao')
      .insert(payload)
      .select('*')
      .single();

    if (error) throw error;
    const mapped = mapExecucaoSessao(data);

    if (!isPendente && params.professorId) {
      try {
        await (sb as any).from('registros_ponto').insert({
          funcionario_id: params.professorId,
          data: params.data,
          tipo: 'entrada',
          hora: horaPonto,
          status: 'ok',
          observacao: `Início de sessão - Turma ${params.turmaId}`,
        });
      } catch (e) {
        console.warn('Aviso ao registrar ponto de entrada:', e);
      }
    }

    return mapped;
  },

  async iniciarAula(params: any): Promise<ExecucaoSessaoApi> {
    return this.iniciarSessao(params);
  },

  async salvarPresencas(
    execucaoAulaId: string,
    presencas: Array<{
      beneficiarioId: string;
      status: 'presente' | 'falta' | 'falta_justificada';
      observacao?: string;
    }>
  ): Promise<BeneficiarioPresencaApi[]> {
    if (!presencas || presencas.length === 0) return [];
    const sb = createClient();
    const rows = presencas.map((p) => ({
      execucao_aula_id: execucaoAulaId,
      beneficiario_id: p.beneficiarioId,
      status: p.status,
      observacao: p.observacao || null,
    }));

    const { data: upsertData, error: upsertErr } = await (sb as any).from('beneficiario_presencas')
      .upsert(rows, { onConflict: 'execucao_aula_id,beneficiario_id' })
      .select('*');

    if (upsertErr) {
      // Tenta insert individual sem deletar dados existentes
      const { data: insData, error: insErr } = await (sb as any).from('beneficiario_presencas')
        .insert(rows)
        .select('*');

      if (insErr) {
        // Último recurso: deleta e re-insere
        await (sb as any).from('beneficiario_presencas')
          .delete()
          .eq('execucao_aula_id', execucaoAulaId);

        const { data: finalData, error: finalErr } = await (sb as any).from('beneficiario_presencas')
          .insert(rows)
          .select('*');

        if (finalErr) throw finalErr;
        return (finalData ?? []).map(mapBeneficiarioPresenca);
      }
      return (insData ?? []).map(mapBeneficiarioPresenca);
    }

    return (upsertData ?? []).map(mapBeneficiarioPresenca);
  },

  async getPresencas(execucaoAulaId: string): Promise<BeneficiarioPresencaApi[]> {
    const sb = await getSupabase();
    const { data, error } = await (sb as any).from('beneficiario_presencas')
      .select('*')
      .eq('execucao_aula_id', execucaoAulaId);

    if (error) throw error;
    return (data ?? []).map(mapBeneficiarioPresenca);
  },

  async getExecucao(turmaId: string, data?: string): Promise<ExecucaoSessaoApi | null> {
    const sb = await getSupabase();

    // 1. Prioridade: se houver sessão em andamento para esta turma/grupo, recupera ela
    let queryAndamento = (sb as any).from('execucoes_sessao')
      .select('*')
      .eq('grupo_id', turmaId)
      .eq('status', 'em_andamento');

    if (data) {
      queryAndamento = queryAndamento.eq('data', data);
    }

    const { data: emAndamento, error: errAndamento } = await queryAndamento
      .order('criado_em', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!errAndamento && emAndamento) {
      return mapExecucaoSessao(emAndamento);
    }

    // 2. Se informada a data, busca por data
    if (data) {
      const { data: execData, error } = await (sb as any).from('execucoes_sessao')
        .select('*')
        .eq('grupo_id', turmaId)
        .eq('data', data)
        .order('criado_em', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      return execData ? mapExecucaoSessao(execData) : null;
    }

    return null;
  },

  async getById(id: string): Promise<ExecucaoSessaoApi | null> {
    const sb = await getSupabase();
    const { data, error } = await (sb as any).from('execucoes_sessao')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    return data ? mapExecucaoSessao(data) : null;
  },

  async finalizarSessao(
    id: string,
    params: {
      fotoComprovanteUrl?: string;
      observacoes?: string;
      horaFimReal?: string;
    }
  ): Promise<ExecucaoSessaoApi> {
    const sb = createClient();
    const now = new Date();
    const hojeISO = getDataHojeBrasil();
    const horaPonto = `${getHoraAgoraBrasil()}:00`;

    // Buscar dados atuais da sessão para verificar data e hora fim prevista
    const { data: atual } = await (sb as any).from('execucoes_sessao')
      .select('data, hora_fim_prevista, hora_inicio_real')
      .eq('id', id)
      .maybeSingle();

    const isRetroativa = atual?.data && atual.data < hojeISO;
    let horaFimRealFinal: string;
    if (params.horaFimReal) {
      horaFimRealFinal = params.horaFimReal.includes('T')
        ? params.horaFimReal
        : `${atual?.data || hojeISO}T${params.horaFimReal.length === 5 ? `${params.horaFimReal}:00` : params.horaFimReal}`;
    } else if (isRetroativa && atual?.hora_fim_prevista) {
      const horaPadrao = atual.hora_fim_prevista;
      horaFimRealFinal = `${atual.data}T${horaPadrao.length === 5 ? `${horaPadrao}:00` : horaPadrao}`;
    } else {
      horaFimRealFinal = now.toISOString();
    }

    const { data: execData, error } = await (sb as any).from('execucoes_sessao')
      .update({
        hora_fim_real: horaFimRealFinal,
        status: 'concluida',
        foto_comprovante_url: params.fotoComprovanteUrl || null,
        observacoes: params.observacoes || null,
        atualizado_em: now.toISOString(),
      })
      .eq('id', id)
      .in('status', ['em_andamento', 'pendente_aprovacao'])
      .select('*')
      .maybeSingle();

    if (error) throw error;
    if (!execData) throw new Error('Aula não encontrada ou já finalizada/rejeitada.');
    const mapped = mapExecucaoSessao(execData);

    if (mapped.professorId && mapped.statusAprovacao !== 'pendente_aprovacao') {
      try {
        await (sb as any).from('registros_ponto').insert({
          funcionario_id: mapped.professorId,
          data: mapped.data,
          tipo: 'saida',
          hora: horaPonto,
          status: 'ok',
          observacao: `Fim de aula - Turma ${mapped.turmaId}`,
        });
      } catch (e) {
        console.warn('Aviso ao registrar ponto de saída:', e);
      }
    }

    return mapped;
  },

  async finalizarAula(id: string, params: any): Promise<ExecucaoSessaoApi> {
    return this.finalizarSessao(id, params);
  },

  async listPendencias(p?: { nucleoId?: string }): Promise<ExecucaoSessaoApi[]> {
    const sb = createClient();
    let q = (sb as any).from('execucoes_sessao')
      .select('*, grupos!inner(id, nucleo_id)')
      .eq('status_aprovacao', 'pendente_aprovacao');

    if (p?.nucleoId) {
      q = q.eq('grupos.nucleo_id', p.nucleoId);
    }

    const { data, error } = await q.order('criado_em', { ascending: false });
    if (error) {
      let simpleQ = (sb as any).from('execucoes_sessao')
        .select('*')
        .eq('status_aprovacao', 'pendente_aprovacao')
        .order('criado_em', { ascending: false });
      const { data: simpleData, error: simpleErr } = await simpleQ;
      if (simpleErr) throw simpleErr;
      return (simpleData ?? []).map(mapExecucaoSessao);
    }
    return (data ?? []).map(mapExecucaoSessao);
  },

  async countPendencias(): Promise<number> {
    const sb = await getSupabase();
    const { count, error } = await (sb as any).from('execucoes_sessao')
      .select('id', { count: 'exact', head: true })
      .eq('status_aprovacao', 'pendente_aprovacao');
    if (error) return 0;
    return count ?? 0;
  },

  async avaliarPendencia(
    id: string,
    params: { aprovado: boolean; userId: string; motivoRejeicao?: string }
  ): Promise<ExecucaoSessaoApi> {
    const sb = createClient();
    const now = new Date().toISOString();
    const status = params.aprovado ? 'concluida' : 'rejeitada';
    const statusAprovacao = params.aprovado ? 'aprovado' : 'rejeitado';

    const updatePayload: any = {
      status,
      status_aprovacao: statusAprovacao,
      aprovado_por_user_id: params.userId,
      aprovado_em: now,
    };

    if (params.motivoRejeicao) {
      updatePayload.observacoes = params.motivoRejeicao;
    }

    const { data: execData, error } = await (sb as any).from('execucoes_sessao')
      .update(updatePayload)
      .eq('id', id)
      .select('*')
      .single();

    if (error) throw error;
    const mapped = mapExecucaoSessao(execData);

    if (params.aprovado && mapped.professorId) {
      try {
        const horaEntrada = mapped.horaInicioReal || mapped.horaInicioPrevista || '08:00';
        const horaSaida = mapped.horaFimReal || mapped.horaFimPrevista || '10:00';

        await (sb as any).from('registros_ponto').insert([
          {
            funcionario_id: mapped.professorId,
            data: mapped.data,
            tipo: 'entrada',
            hora: horaEntrada.length === 5 ? `${horaEntrada}:00` : horaEntrada,
            status: 'ok',
            observacao: `Aprovação de aula retroativa - Turma ${mapped.turmaId}`,
          },
          {
            funcionario_id: mapped.professorId,
            data: mapped.data,
            tipo: 'saida',
            hora: horaSaida.length === 5 ? `${horaSaida}:00` : horaSaida,
            status: 'ok',
            observacao: `Aprovação de aula retroativa - Turma ${mapped.turmaId}`,
          },
        ]);
      } catch (e) {
        console.warn('Aviso ao registrar ponto na aprovação:', e);
      }
    }

    return mapped;
  },

  async listAll(p?: { turmaId?: string; grupoId?: string; professorId?: string; status?: string; data?: string; limit?: number }): Promise<ExecucaoSessaoApi[]> {
    const sb = await getSupabase();
    let q = (sb as any).from('execucoes_sessao').select('*, funcionarios(nome_completo)');

    const targetId = p?.grupoId || p?.turmaId;
    if (targetId) q = q.eq('grupo_id', targetId);
    if (p?.professorId) q = q.eq('professor_id', p.professorId);
    if (p?.status) q = q.eq('status', p.status);
    if (p?.data) q = q.eq('data', p.data);

    let { data, error } = await q.order('criado_em', { ascending: false }).limit(p?.limit || 200);
    if (error) {
      let qFallback = (sb as any).from('execucoes_sessao').select('*');
      if (targetId) qFallback = qFallback.eq('grupo_id', targetId);
      if (p?.professorId) qFallback = qFallback.eq('professor_id', p.professorId);
      if (p?.status) qFallback = qFallback.eq('status', p.status);
      if (p?.data) qFallback = qFallback.eq('data', p.data);
      const res = await qFallback.order('criado_em', { ascending: false }).limit(p?.limit || 200);
      if (res.error) throw res.error;
      data = res.data;
    }
    return (data ?? []).map(mapExecucaoSessao);
  },

  async listPaginated(p?: {
    turmaId?: string;
    grupoId?: string;
    professorId?: string;
    nucleoId?: string;
    nucleoIds?: string[];
    status?: string;
    data?: string;
    dataInicio?: string;
    dataFim?: string;
    page?: number;
    limit?: number;
  }): Promise<Paginated<ExecucaoSessaoApi>> {
    const sb = await getSupabase();
    const { page, limit, from, to } = paginar(num(p?.page), num(p?.limit));
    const filtered = buildExecucaoSessaoFilter(
      (sb as any)
        .from('execucoes_sessao')
        .select(
          '*, funcionarios(nome_completo), grupos!inner(id, nome, nucleo_id, deleted_at, nucleos(id, identificacao))',
          { count: 'exact' },
        )
        .is('grupos.deleted_at', null),
      p,
    );
    if (filtered.vazio) return { data: [], total: 0, page, limit };

    const { data, count, error } = await filtered.query
      .order('data', { ascending: false })
      .order('criado_em', { ascending: false })
      .order('id', { ascending: true })
      .range(from, to);
    if (error) throw error;

    return {
      data: (data ?? []).map(mapExecucaoSessao),
      total: count ?? 0,
      page,
      limit,
    };
  },

  async listParaExportar(p?: ExecucaoSessaoFiltro): Promise<ExecucaoSessaoApi[]> {
    const sb = await getSupabase();
    const probe = buildExecucaoSessaoFilter(
      (sb as any)
        .from('execucoes_sessao')
        .select('id, grupos!inner(id)', { count: 'exact', head: true })
        .is('grupos.deleted_at', null),
      p,
    );
    if (probe.vazio) return [];

    const rows = await fetchAllInBatches<any>((from, to) => {
      const q = (sb as any)
        .from('execucoes_sessao')
        .select('*, funcionarios(nome_completo), grupos!inner(id, nome, nucleo_id, deleted_at, nucleos(id, identificacao))')
        .is('grupos.deleted_at', null);
      return buildExecucaoSessaoFilter(q, p)
        .query.order('data', { ascending: false })
        .order('criado_em', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to);
    });
    return rows.map(mapExecucaoSessao);
  },

  async resumoExecucoes(p?: ExecucaoSessaoFiltro): Promise<{ total: number; emAndamento: number; concluidasHoje: number; pendentes: number }> {
    const sb = await getSupabase();
    const hoje = getDataHojeBrasil();

    const contar = async (extraFn: (q: any) => any, impossivel = false): Promise<number> => {
      if (impossivel) return 0;
      const base = (sb as any)
        .from('execucoes_sessao')
        .select('id, grupos!inner(id)', { count: 'exact', head: true })
        .is('grupos.deleted_at', null);
      const filtered = buildExecucaoSessaoFilter(base, p);
      if (filtered.vazio) return 0;
      const q = extraFn(filtered.query);
      const { count, error } = await q;
      if (error) throw error;
      return count ?? 0;
    };

    const dataForaDeHoje =
      Boolean(p?.data && p.data !== hoje) ||
      Boolean(p?.dataInicio && p.dataInicio > hoje) ||
      Boolean(p?.dataFim && p.dataFim < hoje);

    const statusNaoEmAndamento = Boolean(
      p?.status && p.status !== 'em_andamento' && p.status !== 'pendente_aprovacao',
    );
    const statusNaoConcluida = Boolean(
      p?.status && p.status !== 'concluida' && p.status !== 'pendente_aprovacao',
    );

    const [total, emAndamento, concluidasHoje, pendentes] = await Promise.all([
      contar((q) => q),
      contar((q) => q.eq('status', 'em_andamento'), statusNaoEmAndamento),
      contar((q) => q.eq('status', 'concluida').eq('data', hoje), dataForaDeHoje || statusNaoConcluida),
      contar((q) =>
        p?.status === 'pendente_aprovacao'
          ? q
          : q.or('status.eq.pendente_aprovacao,status_aprovacao.eq.pendente_aprovacao'),
      ),
    ]);

    return { total, emAndamento, concluidasHoje, pendentes };
  },

  async getExecucoesTurmasPeriodo(turmaIds: string[], dataInicio: string, dataFim: string): Promise<ExecucaoSessaoApi[]> {
    if (!turmaIds || turmaIds.length === 0) return [];
    const sb = await getSupabase();
    const { data, error } = await (sb as any).from('execucoes_sessao')
      .select('*')
      .in('grupo_id', turmaIds)
      .gte('data', dataInicio)
      .lte('data', dataFim)
      .order('criado_em', { ascending: true });

    if (error) throw error;
    return (data ?? []).map(mapExecucaoSessao);
  },

  async getAutoEncerradas(professorId: string): Promise<ExecucaoSessaoApi[]> {
    const sb = await getSupabase();
    const { data, error } = await (sb as any).from('execucoes_sessao')
      .select('*')
      .eq('professor_id', professorId)
      .eq('status', 'encerrada_automaticamente')
      .order('criado_em', { ascending: false });

    if (error) throw error;
    return (data ?? []).map(mapExecucaoSessao);
  },

  async confirmarEncerramento(
    id: string,
    params: {
      fotoComprovanteUrl?: string;
      observacoes?: string;
      divergencia?: boolean;
      justificativaDivergencia?: string;
    }
  ): Promise<ExecucaoSessaoApi> {
    const sb = createClient();
    const updatePayload: Record<string, unknown> = {
      status: 'concluida',
      atualizado_em: new Date().toISOString(),
    };

    if (params.fotoComprovanteUrl) {
      updatePayload.foto_comprovante_url = params.fotoComprovanteUrl;
    }

    if (params.divergencia && params.justificativaDivergencia) {
      updatePayload.status_aprovacao = 'pendente_aprovacao';
      updatePayload.observacoes = `[DIVERGÊNCIA DE HORÁRIO] ${params.justificativaDivergencia}`;
    } else if (params.observacoes) {
      updatePayload.observacoes = params.observacoes;
    }

    const { data, error } = await (sb as any).from('execucoes_sessao')
      .update(updatePayload)
      .eq('id', id)
      .select('*')
      .single();

    if (error) throw error;
    const mapped = mapExecucaoSessao(data);

    // Registrar ponto do professor (mesmo padrão de avaliarPendencia)
    if (mapped.professorId && !params.divergencia) {
      try {
        const horaEntrada = mapped.horaInicioReal || mapped.horaInicioPrevista || '08:00';
        const horaSaida = mapped.horaFimReal || mapped.horaFimPrevista || '10:00';

        await (sb as any).from('registros_ponto').insert([
          {
            funcionario_id: mapped.professorId,
            data: mapped.data,
            tipo: 'entrada',
            hora: horaEntrada.length === 5 ? `${horaEntrada}:00` : horaEntrada,
            status: 'ok',
            observacao: `Confirmação de aula auto-encerrada - Turma ${mapped.turmaId}`,
          },
          {
            funcionario_id: mapped.professorId,
            data: mapped.data,
            tipo: 'saida',
            hora: horaSaida.length === 5 ? `${horaSaida}:00` : horaSaida,
            status: 'ok',
            observacao: `Confirmação de aula auto-encerrada - Turma ${mapped.turmaId}`,
          },
        ]);
      } catch (e) {
        console.warn('Aviso ao registrar ponto na confirmação:', e);
      }
    }

    return mapped;
  },
};

export const execucoesAulaApi = execucoesSessaoApi;

export interface RegistroPontoInput {
  data: string;
  entrada?: string;
  saida?: string;
  status?: StatusPonto;
  observacao?: string;
}

function normalizarHoraPonto(hora?: string): string | null {
  if (!hora) return null;
  const limpa = hora.trim();
  if (/^\d{2}:\d{2}:\d{2}$/.test(limpa)) return limpa;
  if (/^\d{2}:\d{2}$/.test(limpa)) return `${limpa}:00`;
  return null;
}

export const registrosPontoApi = {
  async listByFuncionarioMes(funcionarioId: string, ano: number, mes: number) {
    const sb = await getSupabase();
    const ultimoDia = new Date(ano, mes, 0).getDate();
    const dataInicio = `${ano}-${String(mes).padStart(2, '0')}-01`;
    const dataFim = `${ano}-${String(mes).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`;
    const { data, error } = await sb
      .from('registros_ponto')
      .select('*')
      .eq('funcionario_id', funcionarioId)
      .gte('data', dataInicio)
      .lte('data', dataFim)
      .order('data', { ascending: true })
      .order('hora', { ascending: true });
    if (error) throw error;
    return data ?? [];
  },

  async salvar(funcionarioId: string, registros: RegistroPontoInput[]): Promise<void> {
    const sb = createClient();
    const agoraIso = new Date().toISOString();

    for (const reg of registros) {
      const entrada = normalizarHoraPonto(reg.entrada);
      const saida = normalizarHoraPonto(reg.saida);
      const statusDb = reg.status ?? 'presente';
      const obsDb = reg.observacao?.trim() ? reg.observacao.trim() : null;

      if (entrada) {
        const { error } = await sb.from('registros_ponto').upsert(
          {
            funcionario_id: funcionarioId,
            data: reg.data,
            tipo: 'entrada',
            hora: entrada,
            status: statusDb,
            observacao: obsDb,
            updated_at: agoraIso,
          },
          { onConflict: 'funcionario_id,data,tipo', ignoreDuplicates: false },
        );
        if (error) throw error;
      }

      if (saida) {
        const { error } = await sb.from('registros_ponto').upsert(
          {
            funcionario_id: funcionarioId,
            data: reg.data,
            tipo: 'saida',
            hora: saida,
            status: statusDb,
            observacao: obsDb,
            updated_at: agoraIso,
          },
          { onConflict: 'funcionario_id,data,tipo', ignoreDuplicates: false },
        );
        if (error) throw error;
      }

      if (!entrada && !saida && ('status' in reg || 'observacao' in reg)) {
        const { data: existentes, error: errBusca } = await sb
          .from('registros_ponto')
          .select('id, tipo')
          .eq('funcionario_id', funcionarioId)
          .eq('data', reg.data);
        if (errBusca) throw errBusca;

        if (existentes && existentes.length > 0) {
          const patchDia =
            reg.status && reg.status !== 'presente'
              ? { status: statusDb, hora: '00:00:00', observacao: obsDb, updated_at: agoraIso }
              : { status: statusDb, observacao: obsDb, updated_at: agoraIso };
          const { error: errUpd } = await sb
            .from('registros_ponto')
            .update(patchDia)
            .eq('funcionario_id', funcionarioId)
            .eq('data', reg.data);
          if (errUpd) throw errUpd;
        } else if (obsDb !== null || reg.status) {
          const { error: errIns } = await sb.from('registros_ponto').upsert(
            {
              funcionario_id: funcionarioId,
              data: reg.data,
              tipo: 'entrada',
              hora: '00:00:00',
              status: statusDb,
              observacao: obsDb,
              updated_at: agoraIso,
            },
            { onConflict: 'funcionario_id,data,tipo', ignoreDuplicates: false },
          );
          if (errIns) throw errIns;
        }
      }
    }
  },
};

// ============================================================
// Re-exports: Estoque, Supervisao, Pendencias
// ============================================================
export type { MaterialApi, EstoqueNucleoApi, MovimentacaoEstoqueApi, TermoEntregaApi } from './estoque';
export { materiaisApi, estoqueNucleosApi, movimentacoesEstoqueApi, termosEntregaApi } from './estoque';

export type { AvaliacaoNivel, SupervisaoFotoApi, SupervisaoApi } from './supervisoes';
export { supervisoesApi, supervisoesFotosApi } from './supervisoes';

export type { TipoPendencia, GravidadePendencia, StatusPendencia, PendenciaGeralApi } from './pendencias';
export { pendenciasGeraisApi } from './pendencias';

export type { ConcedenteApi } from './concedentes';
export { concedentesApi } from './concedentes';

export type { TipoAtividadeComplementar, AtividadeComplementarApi } from './atividadesComplementares';
export { atividadesComplementaresApi } from './atividadesComplementares';

export type {
  AlertaProntidao,
  IndicadorMetaExecucao,
  ExecucaoNucleoItem,
  DemonstrativoBeneficiarios,
  FrequenciaNucleoItem,
  AulaRealizadaItem,
  VisitaSupervisaoItem,
  CargoRHItem,
  ProfissionalItem,
  MaterialItem,
  FotoComprovacaoItem,
  OcorrenciaItem,
  DadosRelatorioPrestacaoContas,
} from './prestacaoContas';
export { prestacaoContasApi } from './prestacaoContas';
// ── Faixas Etárias / Categorias de Turmas ────────────────────────────────

export interface FaixaEtariaApi {
  id: string;
  nome: string;
  sigla: string;
  idadeMinima: number;
  idadeMaxima: number;
  createdAt: string;
  updatedAt: string;
}

export type CategoriaTurmaApi = FaixaEtariaApi;

function mapFaixaEtaria(row: any): FaixaEtariaApi {
  return {
    id: row.id,
    nome: row.nome,
    sigla: row.sigla,
    idadeMinima: row.idade_minima,
    idadeMaxima: row.idade_maxima,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const faixasEtariasApi = {
  async list(p?: QP): Promise<Paginated<FaixaEtariaApi>> {
    const sb = await getSupabase();
    const { page, limit, from, to } = paginar(num(p?.page), num(p?.limit));
    let q = (sb.from('faixas_etarias' as any) as any).select('*', { count: 'exact' });
    if (p?.nome) q = q.ilike('nome', '%' + String(p.nome) + '%');
    const { data, count, error } = await q
      .order('idade_minima', { ascending: true })
      .order('idade_maxima', { ascending: true })
      .order('nome', { ascending: true })
      .range(from, to);
    if (error) throw error;
    return { data: (data ?? []).map(mapFaixaEtaria), total: count ?? 0, page, limit };
  },
  async get(id: string): Promise<FaixaEtariaApi> {
    const sb = await getSupabase();
    const { data, error } = await (sb.from('faixas_etarias' as any) as any).select('*').eq('id', id).single();
    if (error) throw error;
    return mapFaixaEtaria(data);
  },
  async create(body: { nome: string; sigla: string; idadeMinima: number; idadeMaxima: number }): Promise<void> {
    const sb = createClient();
    const { error } = await sb.from('faixas_etarias').insert({
      nome: body.nome,
      sigla: body.sigla,
      idade_minima: body.idadeMinima,
      idade_maxima: body.idadeMaxima,
    });
    if (error) throw error;
  },
  async update(id: string, body: Partial<{ nome: string; sigla: string; idadeMinima: number; idadeMaxima: number }>): Promise<void> {
    const sb = createClient();
    const row: any = {};
    if (body.nome !== undefined) row.nome = body.nome;
    if (body.sigla !== undefined) row.sigla = body.sigla;
    if (body.idadeMinima !== undefined) row.idade_minima = body.idadeMinima;
    if (body.idadeMaxima !== undefined) row.idade_maxima = body.idadeMaxima;
    const { error } = await sb.from('faixas_etarias').update(row).eq('id', id);
    if (error) throw error;
  },
  async remove(id: string): Promise<void> {
    const sb = createClient();
    const { error } = await sb.from('faixas_etarias').delete().eq('id', id);
    if (error) throw error;
  },
};

export const categoriaTurmasApi = faixasEtariasApi;
