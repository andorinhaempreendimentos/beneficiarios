import { createServerClient } from '@supabase/ssr';
import { createClient as createBrowserClient } from '@/lib/supabase/client';
import type { Database } from '@/lib/supabase/types';
import { objetosApi, type ObjetoApi } from './services';
import { calcularIdade } from '@/lib/utils';
import { fetchAllInBatches } from '@/lib/supabase/fetchBatches';

async function getSupabase() {
  if (typeof window === 'undefined') {
    try {
      const cookieStore = await require('next/headers').cookies();
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !key) throw new Error('Variáveis NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY ausentes.');
      return createServerClient<Database>(url, key, {
        cookies: { getAll() { return cookieStore.getAll(); }, setAll() {} },
      });
    } catch {
      return createBrowserClient();
    }
  }
  return createBrowserClient();
}

function createClient() {
  return createBrowserClient();
}

export const PERFIL_PROFESSOR_ID = 'b9def33a-a2a0-477d-8580-ec213d642808';
export const FUNCAO_PROFESSOR_ID = '08532962-35c8-470b-aa7b-9ed41b8dcc38';

// ── Tipos de Dados da Prestação de Contas ──────────────────────────────────

export interface AlertaProntidao {
  tipo: 'alerta' | 'aviso' | 'info';
  mensagem: string;
  detalhes?: string;
}

export interface IndicadorMetaExecucao {
  meta: string;
  indicador: string;
  unidade: string;
  previsto: number;
  realizado: number;
  percentualExecucao: number;
  situacao: 'Cumprida' | 'Parcial' | 'Pendente';
}

export interface ExecucaoNucleoItem {
  nucleoId: string;
  identificacao: string;
  bairro?: string;
  regiao?: string;
  modalidades: string[];
  professores: string[];
  totalTurmas: number;
  beneficiariosAtendidos: number;
  sessoesRealizadas: number;
}

export interface BeneficiarioListaItem {
  id: string;
  nomeCompleto: string;
  dataNascimento?: string;
  idade: number;
  sexo: string;
  nucleoNome: string;
  status: string;
  vulneravel: boolean;
}

export interface DemonstrativoBeneficiarios {
  totalCadastrados: number;
  ativos: number;
  novosNoPeriodo: number;
  desligadosDesistentes: number;
  feminino: number;
  masculino: number;
  outrosGênero: number;
  redePublicaOuVulneravel: number;
  percentualVulnerabilidade: number;
  faixasEtarias: {
    de06a09: number;
    de10a12: number;
    de13a15: number;
    de16a18: number;
    outras: number;
  };
}

export interface FrequenciaNucleoItem {
  nucleoId: string;
  nucleoNome: string;
  beneficiariosAtivos: number;
  presencasRegistradas: number;
  faltasRegistradas: number;
  sessoesNaoRegistradas?: number;
  faltasNaoRegistradas?: number;
  frequenciaMedia: number; // %
}

export interface AulaRealizadaItem {
  id: string;
  data: string;
  nucleoNome: string;
  modalidade: string;
  turmaNome: string;
  professorNome: string;
  atividadeDescricao: string;
  participantesPresentes: number;
}

export interface VisitaSupervisaoItem {
  id: string;
  data: string;
  nucleoNome: string;
  coordenadorNome: string;
  professorPresente: boolean;
  beneficiariosPresentes: number;
  estruturaAvaliacao?: string;
  materiaisAvaliacao?: string;
  observacoes?: string;
  situacao: 'Regular' | 'Pendente';
  fotosUrls: string[];
}

export interface CargoRHItem {
  cargoNome: string;
  quantidadePrevista: number;
  quantidadeAtiva: number;
  percentualExecucao: number;
}

export interface ProfissionalItem {
  id: string;
  nomeCompleto: string;
  funcao: string;
  nucleoOuAlocacao: string;
  cargaHorariaSemanal?: string;
  situacao: string;
}

export interface MaterialItem {
  id: string;
  nome: string;
  unidadeMedida: string;
  quantidadePrevista: number;
  quantidadeAdquirida: number;
  quantidadeDistribuida: number;
  destinacao: string;
}

export interface FotoComprovacaoItem {
  id: string;
  url: string;
  data: string;
  nucleoNome?: string;
  atividade: string;
  descricao: string;
}

export interface OcorrenciaItem {
  id: string;
  tipo: string;
  titulo: string;
  descricao: string;
  gravidade: string;
  status: string;
  providencias?: string;
}

export interface DadosRelatorioPrestacaoContas {
  objeto: ObjetoApi;
  organizacao?: {
    nome: string;
    cnpj?: string;
    endereco?: string;
    cidade?: string;
    estado?: string;
    nomeResponsavel?: string;
  };
  periodo: {
    dataInicio: string;
    dataFim: string;
    tipoPeriodo: string;
  };
  resumoIndicadores: {
    nucleos: { previsto: number; realizado: number };
    beneficiarios: { previsto: number; realizado: number };
    turmas: { previsto: number; realizado: number };
    professores: { previsto: number; realizado: number };
    aulas: { previsto: number; realizado: number };
    supervisoes: { previsto: number; realizado: number };
  };
  execucaoPorNucleo: ExecucaoNucleoItem[];
  beneficiarios: DemonstrativoBeneficiarios;
  beneficiariosLista: BeneficiarioListaItem[];
  frequencia: {
    porNucleo: FrequenciaNucleoItem[];
    frequenciaMediaGeral: number;
    metaMinima: number;
  };
  atividadesRealizadas: AulaRealizadaItem[];
  supervisoes: VisitaSupervisaoItem[];
  recursosHumanos: {
    cargosComparativo: CargoRHItem[];
    profissionais: ProfissionalItem[];
  };
  materiais: MaterialItem[];
  cumprimentoMetas: IndicadorMetaExecucao[];
  registroFotografico: FotoComprovacaoItem[];
  ocorrencias: OcorrenciaItem[];
}

// ── Motor de Agregação da Prestação de Contas ─────────────────────────────

export const prestacaoContasApi = {
  /**
   * Checagem informativa de prontidão (não-bloqueante)
   */
  async verificarProntidao(objetoId: string, dataInicio: string, dataFim: string): Promise<AlertaProntidao[]> {
    const sb = await getSupabase();
    const alertas: AlertaProntidao[] = [];

    // 1. Verificar aulas sem chamada
    const aulasSemChamada = await fetchAllInBatches((from, to) =>
      sb
        .from('execucoes_sessao')
        .select('id, data, grupos(nome, nucleo_id, nucleos(identificacao)), beneficiario_presencas(id)')
        .gte('data', dataInicio)
        .lte('data', dataFim)
        .order('id', { ascending: true })
        .range(from, to)
    );

    if (aulasSemChamada) {
      const pendentes = aulasSemChamada.filter((a: any) => !a.beneficiario_presencas || a.beneficiario_presencas.length === 0);
      if (pendentes.length > 0) {
        alertas.push({
          tipo: 'alerta',
          mensagem: `${pendentes.length} aula(s) realizada(s) sem chamada/frequência lançada no período.`,
          detalhes: 'Lançar as presenças das turmas para que a frequência média apurada não fique subestimada.',
        });
      }
    }

    // 2. Verificar supervisões em rascunho
    const { data: supsRascunho } = await sb
      .from('supervisoes')
      .select('id, data_supervisao, nucleos(identificacao)')
      .eq('status', 'rascunho')
      .gte('data_supervisao', dataInicio)
      .lte('data_supervisao', dataFim);

    if (supsRascunho && supsRascunho.length > 0) {
      alertas.push({
        tipo: 'aviso',
        mensagem: `${supsRascunho.length} supervisão(ões) ainda em status de "Rascunho".`,
        detalhes: 'Finalize as supervisões para que seus pareceres e fotos constem no relatório oficial.',
      });
    }

    // 3. Verificar núcleos sem professor
    const { data: turmasSemProf } = await sb
      .from('grupos')
      .select('id, nome, nucleos(identificacao), grupo_responsaveis(id)')
      .is('deleted_at', null);

    if (turmasSemProf) {
      const semProf = turmasSemProf.filter((t: any) => (!t.grupo_responsaveis || t.grupo_responsaveis.length === 0) && (!t.turma_responsaveis || t.turma_responsaveis.length === 0));
      if (semProf.length > 0) {
        alertas.push({
          tipo: 'info',
          mensagem: `${semProf.length} grupo(s) sem professor responsável vinculado no sistema.`,
        });
      }
    }

    return alertas;
  },

  /**
   * Compila todos os dados reais do Objeto e da operação no período
   */
  async obterDadosRelatorio(
    objetoId: string,
    dataInicio: string,
    dataFim: string,
    tipoPeriodo: string = 'trimestral'
  ): Promise<DadosRelatorioPrestacaoContas> {
    const sb = await getSupabase();

    // 1. Objeto e Concedente
    const objeto = await objetosApi.get(objetoId);

    // 2. Organização Executora
    let orgData: any = null;
    if (objeto.organizacaoId) {
      const { data } = await sb
        .from('organizacoes')
        .select('*')
        .eq('id', objeto.organizacaoId)
        .is('deleted_at', null)
        .maybeSingle();
      orgData = data;
    }
    if (!orgData) {
      const { data } = await sb
        .from('organizacoes')
        .select('*')
        .eq('objeto_id', objetoId)
        .is('deleted_at', null)
        .limit(1)
        .maybeSingle();
      orgData = data;
    }

    // 3. Núcleos do Objeto
    let qNucleos = sb
      .from('nucleos')
      .select('*, organizacoes!inner(*), nucleo_atividades(*, atividades(*))')
      .is('deleted_at', null);
    if (orgData?.id) {
      qNucleos = qNucleos.eq('organizacao_id', orgData.id);
    }
    const { data: nucleosRaw } = await qNucleos;
    const nucleos = nucleosRaw ?? [];
    const nucleosIds = nucleos.map((n: any) => n.id);

    // 4. Grupos / Turmas
    const { data: turmasRaw } = await sb
      .from('grupos')
      .select('*, atividades(*), grupo_horarios(*, atividades(*)), grupo_responsaveis(funcionario_id, funcionarios(*))')
      .in('nucleo_id', nucleosIds.length > 0 ? nucleosIds : ['00000000-0000-0000-0000-000000000000'])
      .is('deleted_at', null);
    const turmas = turmasRaw ?? [];
    const turmasIds = turmas.map((t: any) => t.id);

    // 5. Beneficiários
    const beneficiarios = await fetchAllInBatches((from, to) =>
      sb
        .from('beneficiarios')
        .select('*, nucleos(identificacao), beneficiario_grupos(*)')
        .in('nucleo_id', nucleosIds.length > 0 ? nucleosIds : ['00000000-0000-0000-0000-000000000000'])
        .is('deleted_at', null)
        .order('id', { ascending: true })
        .range(from, to)
    );

    // 6. Funcionários / RH
    const { data: funcionariosRaw } = await sb
      .from('funcionarios')
      .select('*, funcoes:funcao_id(id, nome, perfil_id, permite_login, exige_conselho), funcionario_jornada(*)')
      .is('deleted_at', null);
    const funcionarios = (funcionariosRaw ?? []).filter((f: any) => {
      if (f.nucleo_id && nucleosIds.includes(f.nucleo_id)) return true;
      return true; // equipe geral
    });

    // 7. Aulas e Presenças
    const aulas = await fetchAllInBatches((from, to) =>
      sb
        .from('execucoes_sessao')
        .select('*, grupos(*, nucleos(*), atividades(*)), atividades:atividade_id(*), funcionarios(*), beneficiario_presencas(*)')
        .in('grupo_id', turmasIds.length > 0 ? turmasIds : ['00000000-0000-0000-0000-000000000000'])
        .gte('data', dataInicio)
        .lte('data', dataFim)
        .order('data', { ascending: true })
        .range(from, to)
    );

    // 8. Supervisões e Fotos
    const { data: supervisoesRaw } = await sb
      .from('supervisoes')
      .select('*, nucleos(*), funcionarios(*), supervisoes_fotos(*)')
      .in('nucleo_id', nucleosIds.length > 0 ? nucleosIds : ['00000000-0000-0000-0000-000000000000'])
      .gte('data_supervisao', dataInicio)
      .lte('data_supervisao', dataFim)
      .is('deleted_at', null)
      .order('data_supervisao', { ascending: true });
    const supervisoes = supervisoesRaw ?? [];

    // 9. Atividades Complementares
    const { data: ativCompRaw } = await sb
      .from('atividades_complementares')
      .select('*, nucleos(*), funcionarios(*)')
      .eq('objeto_id', objetoId)
      .gte('data', dataInicio)
      .lte('data', dataFim)
      .is('deleted_at', null)
      .order('data', { ascending: true });
    const atividadesComp = ativCompRaw ?? [];

    // 10. Materiais e Estoque
    const { data: materiaisRaw } = await sb.from('materiais').select('*').is('deleted_at', null);
    const { data: movsRaw } = await sb
      .from('movimentacoes_estoque')
      .select('*')
      .in('nucleo_id', nucleosIds.length > 0 ? nucleosIds : ['00000000-0000-0000-0000-000000000000'])
      .gte('data_movimentacao', dataInicio)
      .lte('data_movimentacao', dataFim);
    const materiais = materiaisRaw ?? [];
    const movs = movsRaw ?? [];

    // 11. Ocorrências (Pendências Gerais)
    const { data: pendenciasRaw } = await sb
      .from('pendencias_gerais')
      .select('*')
      .in('nucleo_id', nucleosIds.length > 0 ? nucleosIds : ['00000000-0000-0000-0000-000000000000'])
      .gte('created_at', dataInicio)
      .lte('created_at', dataFim + 'T23:59:59Z')
      .is('deleted_at', null);
    const pendencias = pendenciasRaw ?? [];

    // ── CÁLCULO E AGREGAÇÃO DOS DADOS ──────────────────────────────────────

    // Demonstrativo Beneficiários
    const totalCadastrados = beneficiarios.length;
    const ativos = beneficiarios.filter((b: any) => b.status === 'ativo').length;
    const novosNoPeriodo = beneficiarios.filter((b: any) => b.data_cadastro >= dataInicio && b.data_cadastro <= dataFim).length;
    const desligadosDesistentes = beneficiarios.filter((b: any) => b.status === 'desistente' || b.status === 'evadido' || b.status === 'inativo').length;
    const feminino = beneficiarios.filter((b: any) => b.sexo === 'F').length;
    const masculino = beneficiarios.filter((b: any) => b.sexo === 'M').length;
    const outrosGênero = beneficiarios.filter((b: any) => b.sexo !== 'F' && b.sexo !== 'M').length;

    // Critério de vulnerabilidade / rede pública
    const vulneraveis = beneficiarios.filter((b: any) => {
      const isRedePublica = b.rede_ensino && b.rede_ensino.toLowerCase().includes('pública');
      const hasNIS = !!b.numero_nis && b.numero_nis.trim() !== '';
      const hasBeneficio = !!b.beneficio_socioassistencial && b.beneficio_socioassistencial.trim() !== '';
      return isRedePublica || hasNIS || hasBeneficio;
    }).length;
    const percentualVulnerabilidade = totalCadastrados > 0 ? Math.round((vulneraveis / totalCadastrados) * 100) : 0;

    // Faixas etárias
    let de06a09 = 0;
    let de10a12 = 0;
    let de13a15 = 0;
    let de16a18 = 0;
    let outrasFaixas = 0;
    for (const b of beneficiarios) {
      const idade = calcularIdade(b.data_nascimento);
      if (idade >= 6 && idade <= 9) de06a09++;
      else if (idade >= 10 && idade <= 12) de10a12++;
      else if (idade >= 13 && idade <= 15) de13a15++;
      else if (idade >= 16 && idade <= 18) de16a18++;
      else outrasFaixas++;
    }

    // Lista individual para Anexo II
    const beneficiariosLista: BeneficiarioListaItem[] = beneficiarios.map((b: any) => {
      const isRedePublica = b.rede_ensino && b.rede_ensino.toLowerCase().includes('pública');
      const hasNIS = !!b.numero_nis && b.numero_nis.trim() !== '';
      const hasBeneficio = !!b.beneficio_socioassistencial && b.beneficio_socioassistencial.trim() !== '';
      return {
        id: b.id,
        nomeCompleto: b.nome_completo,
        dataNascimento: b.data_nascimento ?? undefined,
        idade: calcularIdade(b.data_nascimento),
        sexo: b.sexo || '—',
        nucleoNome: b.nucleos?.identificacao || 'Não vinculado',
        status: b.status === 'ativo' ? 'Ativo' : b.status || 'Pendente',
        vulneravel: isRedePublica || hasNIS || hasBeneficio,
      };
    });

    // Execução por Núcleo
    const execucaoPorNucleo: ExecucaoNucleoItem[] = nucleos.map((n: any) => {
      const turmasDoNucleo = turmas.filter((t: any) => t.nucleo_id === n.id);
      const beneficiariosDoNucleo = beneficiarios.filter((b: any) => b.nucleo_id === n.id);
      const sessoesDoNucleo = aulas.filter((a: any) => (a.grupos?.nucleo_id === n.id || a.turmas?.nucleo_id === n.id) && a.status === 'concluida');

      // Regra de Ouro 1: Plano vs. Fato (Desacoplamento Histórico)
      // 1. Modalidades que de fato foram executadas nas sessões do período
      const modalidadesReais = Array.from(
        new Set(
          sessoesDoNucleo
            .map((a: any) => a.atividades?.nome || a.grupos?.atividades?.nome || a.turmas?.atividades?.nome)
            .filter(Boolean)
        )
      );

      const modalidades = modalidadesReais.length > 0
        ? modalidadesReais
        : Array.from(
            new Set(
              (n.nucleo_atividades ?? [])
                .map((na: any) => na.atividades?.nome)
                .concat(turmasDoNucleo.map((t: any) => t.atividades?.nome))
                .filter(Boolean)
            )
          );

      // 2. Responsáveis que de fato executaram as sessões no período
      const professoresReais = Array.from(
        new Set(
          sessoesDoNucleo
            .map((a: any) => a.funcionarios?.nome_completo)
            .filter(Boolean)
        )
      );

      const professores = professoresReais.length > 0
        ? professoresReais
        : Array.from(
            new Set(
              turmasDoNucleo.flatMap((t: any) =>
                ((t.grupo_responsaveis || t.turma_responsaveis) ?? []).map((tr: any) => tr.funcionarios?.nome_completo).filter(Boolean)
              )
            )
          );

      return {
        nucleoId: n.id,
        identificacao: n.identificacao,
        bairro: n.bairro ?? undefined,
        regiao: n.regiao ?? undefined,
        modalidades,
        professores,
        totalTurmas: turmasDoNucleo.length,
        beneficiariosAtendidos: beneficiariosDoNucleo.length,
        sessoesRealizadas: sessoesDoNucleo.length,
      };
    });

    // Regra de Ouro 2: Fim do Vazio (Denominador Oficial de Frequência)
    // Função para identificar sessões previstas na grade que venceram e não possuem registro
    const obterDatasPrevistasNaoRegistradas = (
      dataInicioStr: string,
      dataFimStr: string,
      diasSemana: Set<number>,
      datasExecutadas: Set<string>,
      turmaDataInicio?: string | null,
      turmaDataFim?: string | null
    ): string[] => {
      if (diasSemana.size === 0 || !dataInicioStr || !dataFimStr) return [];

      const hoje = new Date();
      const hojeStr = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;
      const fimLimiteStr = dataFimStr < hojeStr ? dataFimStr : hojeStr;

      const [iAno, iMes, iDia] = dataInicioStr.split('-').map(Number);
      const [fAno, fMes, fDia] = fimLimiteStr.split('-').map(Number);
      if (isNaN(iAno) || isNaN(fAno)) return [];

      const cur = new Date(iAno, iMes - 1, iDia, 12, 0, 0);
      const fim = new Date(fAno, fMes - 1, fDia, 12, 0, 0);

      const datasNaoRegistradas: string[] = [];

      while (cur <= fim) {
        const curIso = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
        const dentroCiclo =
          (!turmaDataInicio || curIso >= turmaDataInicio.slice(0, 10)) &&
          (!turmaDataFim || curIso <= turmaDataFim.slice(0, 10));

        if (dentroCiclo && diasSemana.has(cur.getDay())) {
          if (curIso < hojeStr && !datasExecutadas.has(curIso)) {
            datasNaoRegistradas.push(curIso);
          }
        }
        cur.setDate(cur.getDate() + 1);
      }

      return datasNaoRegistradas;
    };

    // Frequência por Núcleo
    let totalPresencasGeral = 0;
    let totalChamadasGeral = 0;
    const frequenciaPorNucleo: FrequenciaNucleoItem[] = nucleos.map((n: any) => {
      const beneficiariosAtivosNucleo = beneficiarios.filter((b: any) => b.nucleo_id === n.id && b.status === 'ativo').length;
      const sessoesDoNucleo = aulas.filter((a: any) => (a.grupos?.nucleo_id === n.id || a.turmas?.nucleo_id === n.id));

      let presencasNucleo = 0;
      let faltasNucleo = 0;

      for (const aula of sessoesDoNucleo) {
        const presencas = (aula as any).beneficiario_presencas ?? [];
        for (const p of presencas) {
          if (p.status === 'presente') presencasNucleo++;
          else faltasNucleo++;
        }
      }

      // Regra de Ouro 2: Detectar sessões previstas na grade e não registradas
      const turmasDoNucleo = turmas.filter((t: any) => t.nucleo_id === n.id);
      let sessoesNaoRegistradas = 0;
      let faltasNaoRegistradas = 0;

      for (const t of turmasDoNucleo) {
        const horarios = (t as any).grupo_horarios || (t as any).turma_horarios || [];
        if (horarios.length === 0) continue;

        const diasSemana = new Set<number>(
          horarios.map((th: any) => Number(th.dia_semana)).filter((d: number) => !isNaN(d))
        );
        if (diasSemana.size === 0) continue;

        const datasExecutadas = new Set(
          aulas.filter((a: any) => (a.grupo_id === t.id || a.turma_id === t.id)).map((a: any) => String(a.data).slice(0, 10))
        );

        const alunosAtivosTurma = beneficiarios.filter(
          (b: any) =>
            b.status === 'ativo' &&
            ((b.beneficiario_grupos || b.beneficiario_turmas) ?? []).some(
              (bt: any) => (bt.grupo_id === t.id || bt.turma_id === t.id) && (bt.status === 'ativo' || !bt.status) && !bt.deleted_at
            )
        ).length;

        const pendentes = obterDatasPrevistasNaoRegistradas(
          dataInicio,
          dataFim,
          diasSemana,
          datasExecutadas,
          t.data_inicio,
          t.data_fim
        );

        sessoesNaoRegistradas += pendentes.length;
        // Toda sessão prevista que não foi lançada conta como falta no denominador para cada aluno ativo
        faltasNaoRegistradas += pendentes.length * alunosAtivosTurma;
      }

      const faltasTotais = faltasNucleo + faltasNaoRegistradas;
      totalPresencasGeral += presencasNucleo;
      totalChamadasGeral += presencasNucleo + faltasTotais;

      const totalRegistros = presencasNucleo + faltasTotais;
      const freqMedia = totalRegistros > 0 ? Math.round((presencasNucleo / totalRegistros) * 100) : 0;

      return {
        nucleoId: n.id,
        nucleoNome: n.identificacao,
        beneficiariosAtivos: beneficiariosAtivosNucleo,
        presencasRegistradas: presencasNucleo,
        faltasRegistradas: faltasTotais,
        sessoesNaoRegistradas,
        faltasNaoRegistradas,
        frequenciaMedia: freqMedia,
      };
    });

    const frequenciaMediaGeral =
      totalChamadasGeral > 0 ? Math.round((totalPresencasGeral / totalChamadasGeral) * 100) : 0;

    // Sessões Realizadas (Diário) - Lê atividade real executada direto de execucoes_sessao
    const atividadesRealizadas: AulaRealizadaItem[] = aulas
      .filter((a: any) => a.status === 'concluida')
      .map((a: any) => {
        const presencas = ((a as any).beneficiario_presencas ?? []).filter((p: any) => p.status === 'presente').length;
        const modalidadeReal = a.atividades?.nome || a.grupos?.atividades?.nome || a.turmas?.atividades?.nome || 'Atividade Esportiva';
        return {
          id: a.id,
          data: a.data,
          nucleoNome: (a.grupos?.nucleos?.identificacao || a.turmas?.nucleos?.identificacao) ?? '',
          modalidade: modalidadeReal,
          turmaNome: (a.grupos?.nome || a.turmas?.nome) ?? '',
          professorNome: a.funcionarios?.nome_completo ?? '',
          atividadeDescricao: a.observacoes || '',
          participantesPresentes: presencas,
        };
      });

    // Supervisões
    const visitasSupervisao: VisitaSupervisaoItem[] = supervisoes.map((s: any) => ({
      id: s.id,
      data: s.data_supervisao,
      nucleoNome: s.nucleos?.identificacao ?? '',
      coordenadorNome: s.funcionarios?.nome_completo ?? '',
      professorPresente: s.professor_presente ?? false,
      beneficiariosPresentes: s.beneficiarios_presentes ?? 0,
      estruturaAvaliacao: s.estrutura_avaliacao ?? undefined,
      materiaisAvaliacao: s.materiais_avaliacao ?? undefined,
      observacoes: s.observacoes_gerais ?? undefined,
      situacao: s.estrutura_avaliacao === 'ruim' || s.estrutura_avaliacao === 'critica' ? 'Pendente' : 'Regular',
      fotosUrls: (s.supervisoes_fotos ?? []).map((f: any) => f.url),
    }));

    // Recursos Humanos - Comparativo de Cargos
    const cargosPrevistos = objeto.cargosPrevistos ?? [];
    const cargosComparativo: CargoRHItem[] = cargosPrevistos.map((cp) => {
      const ativosNoCargo = funcionarios.filter((f: any) => {
        const isAtivo = f.status === 'ativo' || !f.status;
        if (!isAtivo) return false;

        // Prioridade 1: Comparação estrita por ID da função (assertividade total)
        if (cp.funcaoId && f.funcao_id) {
          return f.funcao_id === cp.funcaoId;
        }

        // Fallback: Comparação por nome para registros legados sem vínculo de ID
        if (cp.cargoNome && (f.funcao || f.funcoes?.nome)) {
          const nomeCargo = cp.cargoNome.toLowerCase().trim();
          const nomeFuncionario = (f.funcoes?.nome || f.funcao || '').toLowerCase().trim();
          return nomeFuncionario === nomeCargo;
        }

        return false;
      }).length;

      const pct = cp.quantidadePrevista > 0 ? Math.round((ativosNoCargo / cp.quantidadePrevista) * 100) : 0;
      return {
        cargoNome: cp.cargoNome,
        quantidadePrevista: cp.quantidadePrevista,
        quantidadeAtiva: ativosNoCargo,
        percentualExecucao: pct,
      };
    });

    const profissionais: ProfissionalItem[] = funcionarios.map((f: any) => {
      const nucleo = nucleos.find((n: any) => n.id === f.nucleo_id);
      const isProfessor =
        f.funcao_id === FUNCAO_PROFESSOR_ID ||
        f.funcoes?.perfil_id === PERFIL_PROFESSOR_ID ||
        f.professor_responsavel;

      let cargaHorariaSemanal = '';
      if (isProfessor) {
        const turmasDoProf = turmas.filter((t: any) =>
          (((t as any).grupo_responsaveis || (t as any).turma_responsaveis) ?? []).some((tr: any) => tr.funcionario_id === f.id)
        );
        let totalHorasGrade = 0;
        for (const t of turmasDoProf) {
          for (const th of ((t as any).grupo_horarios || (t as any).turma_horarios) ?? []) {
            const hInicio = parseInt(String(th.hora_inicio || '').split(':')[0], 10);
            const hFim = parseInt(String(th.hora_fim || '').split(':')[0], 10);
            const duracao = (!isNaN(hFim) && !isNaN(hInicio) && hFim > hInicio) ? (hFim - hInicio) : 2;
            totalHorasGrade += duracao;
          }
        }
        cargaHorariaSemanal = totalHorasGrade > 0 ? `${totalHorasGrade}h/sem (Grade)` : 'Sem turmas';
      } else {
        const jornada = f.funcionario_jornada ?? [];
        const minutosClt = jornada
          .filter((d: any) => d.ativo && d.hora_entrada && d.hora_saida)
          .reduce((acc: number, d: any) => {
            const [hE, mE] = d.hora_entrada.split(':').map(Number);
            const [hS, mS] = d.hora_saida.split(':').map(Number);
            let spanMin = (hS * 60 + mS) - (hE * 60 + mE);
            if (spanMin > 360) spanMin -= 60; // Desconto de 1h de almoço se > 6h
            return acc + Math.max(0, spanMin);
          }, 0);
        const horasClt = Math.round(minutosClt / 60);
        cargaHorariaSemanal = horasClt > 0 ? `${horasClt}h/sem (CLT)` : 'Sem escala';
      }

      return {
        id: f.id,
        nomeCompleto: f.nome_completo,
        funcao: f.funcoes?.nome || f.funcao || '',
        nucleoOuAlocacao: nucleo?.identificacao ?? f.alocado_em ?? 'Administração Geral',
        cargaHorariaSemanal,
        situacao: f.status === 'contratado' ? 'Contratado' : f.status === 'voluntario' ? 'Voluntário' : f.status === 'ativo' ? 'Ativo' : (f.status || 'Ativo'),
      };
    });

    // Materiais
    const materiaisItens: MaterialItem[] = materiais.map((m: any) => {
      const entradas = movs
        .filter((mov: any) => mov.material_id === m.id && mov.tipo === 'entrada')
        .reduce((acc: number, mov: any) => acc + mov.quantidade, 0);
      const saidas = movs
        .filter((mov: any) => mov.material_id === m.id && (mov.tipo === 'saida' || mov.tipo === 'transferencia'))
        .reduce((acc: number, mov: any) => acc + mov.quantidade, 0);

      return {
        id: m.id,
        nome: m.nome,
        unidadeMedida: m.unidade_medida,
        quantidadePrevista: m.estoque_minimo || 0,
        quantidadeAdquirida: entradas,
        quantidadeDistribuida: saidas,
        destinacao: 'Núcleos Esportivos e Beneficiários',
      };
    });

    // Indicadores e Cumprimento de Metas (Seção 11)
    const aulasRealizadasTotal = atividadesRealizadas.length;
    const eventosRealizados = atividadesComp.filter((a: any) => a.tipo === 'evento_esportivo').length;
    const reunioesRealizadas = atividadesComp.filter((a: any) => a.tipo === 'reuniao_familia').length;

    const calcMeta = (prev: number, real: number, nome: string, unidade: string): IndicadorMetaExecucao => {
      const pct = prev > 0 ? Math.round((real / prev) * 100) : 0;
      return {
        meta: nome,
        indicador: nome,
        unidade,
        previsto: prev,
        realizado: real,
        percentualExecucao: pct,
        situacao: pct >= 100 ? 'Cumprida' : pct > 0 ? 'Parcial' : 'Pendente',
      };
    };

    // Resolução de Metas Dinâmicas com Fallback para Colunas Legadas
    const getMetaValue = (entidadeId: string, fallback: number) => {
      const encontrada = objeto.metas?.find((m) => m.entidadeId === entidadeId);
      return encontrada ? Number(encontrada.valorEsperado) : fallback;
    };

    const getMetaTitulo = (entidadeId: string, fallback: string) => {
      const encontrada = objeto.metas?.find((m) => m.entidadeId === entidadeId);
      return encontrada?.titulo || fallback;
    };

    const getMetaUnidade = (entidadeId: string, fallback: string) => {
      const encontrada = objeto.metas?.find((m) => m.entidadeId === entidadeId);
      return encontrada?.unidade || fallback;
    };

    const metaNucleosVal = getMetaValue('locais', objeto.metaNucleos || 0);
    const metaBeneficiariosVal = getMetaValue('participantes', objeto.metaBeneficiarios || 0);
    const metaAulasVal = getMetaValue('sessoes', objeto.metaAulasAno || 0);
    const metaFreq = getMetaValue('frequencia', Number(objeto.metaFrequenciaMinima || 0));
    const metaVuln = getMetaValue('vulnerabilidade', Number(objeto.metaVulnerabilidadeMinima || 0));
    const metaEventosVal = getMetaValue('eventos', objeto.metaEventosAno || 0);
    const metaReunioesVal = getMetaValue('reunioes', objeto.metaReunioesAno || 0);

    const cumprimentoMetas: IndicadorMetaExecucao[] = [
      calcMeta(metaNucleosVal, nucleos.filter((n: any) => n.em_funcionamento).length, getMetaTitulo('locais', 'Núcleos Esportivos em Funcionamento'), getMetaUnidade('locais', 'Núcleos')),
      calcMeta(metaBeneficiariosVal, totalCadastrados, getMetaTitulo('participantes', 'Beneficiários Atendidos / Matriculados'), getMetaUnidade('participantes', 'Beneficiários')),
      calcMeta(metaAulasVal, aulasRealizadasTotal, getMetaTitulo('sessoes', 'Aulas e Atividades Esportivas Realizadas'), getMetaUnidade('sessoes', 'Aulas')),
      {
        meta: getMetaTitulo('frequencia', 'Frequência Média de Participação'),
        indicador: 'Frequência Média Global',
        unidade: '%',
        previsto: metaFreq,
        realizado: frequenciaMediaGeral,
        percentualExecucao: metaFreq > 0 ? Math.round((frequenciaMediaGeral / metaFreq) * 100) : 0,
        situacao: frequenciaMediaGeral === 0 ? 'Pendente' : frequenciaMediaGeral >= metaFreq ? 'Cumprida' : 'Parcial',
      },
      {
        meta: getMetaTitulo('vulnerabilidade', 'Inclusão Social e Vulnerabilidade'),
        indicador: 'Beneficiários de Rede Pública / Baixa Renda',
        unidade: '%',
        previsto: metaVuln,
        realizado: percentualVulnerabilidade,
        percentualExecucao: metaVuln > 0 ? Math.round((percentualVulnerabilidade / metaVuln) * 100) : 0,
        situacao: percentualVulnerabilidade === 0 ? 'Pendente' : percentualVulnerabilidade >= metaVuln ? 'Cumprida' : 'Parcial',
      },
      calcMeta(metaEventosVal, eventosRealizados, getMetaTitulo('eventos', 'Eventos Esportivos e Festivais Comunitários'), getMetaUnidade('eventos', 'Eventos')),
      calcMeta(metaReunioesVal, reunioesRealizadas, getMetaTitulo('reunioes', 'Reuniões com Famílias e Responsáveis'), getMetaUnidade('reunioes', 'Reuniões')),
    ];

    // Adiciona quaisquer metas adicionais cadastradas no plano dinâmico
    const entidadesPadrao = new Set(['locais', 'participantes', 'sessoes', 'frequencia', 'vulnerabilidade', 'eventos', 'reunioes']);
    const metasExtras = (objeto.metas || []).filter((m) => !entidadesPadrao.has(m.entidadeId));
    for (const extra of metasExtras) {
      let realizadoExtra = 0;
      if (extra.entidadeId === 'turmas') realizadoExtra = turmas.length;
      cumprimentoMetas.push(calcMeta(extra.valorEsperado, realizadoExtra, extra.titulo || 'Meta Adicional', extra.unidade));
    }

    // Registro Fotográfico
    const fotos: FotoComprovacaoItem[] = [];
    // Fotos de supervisão
    for (const s of supervisoes) {
      for (const f of s.supervisoes_fotos ?? []) {
        if (f.url) {
          fotos.push({
            id: f.id,
            url: f.url,
            data: s.data_supervisao,
            nucleoNome: s.nucleos?.identificacao,
            atividade: 'Supervisão Técnica e Acompanhamento de Campo',
            descricao: f.legenda || `Supervisão ao Núcleo ${s.nucleos?.identificacao}`,
          });
        }
      }
    }
    // Fotos de atividades complementares
    for (const a of atividadesComp) {
      for (const url of a.fotos_urls ?? []) {
        fotos.push({
          id: Math.random().toString(36),
          url,
          data: a.data,
          nucleoNome: a.nucleos?.identificacao,
          atividade: a.titulo,
          descricao: a.descricao || `Registro de ${a.tipo}: ${a.titulo}`,
        });
      }
    }

    // Ocorrências
    const ocorrencias: OcorrenciaItem[] = pendencias.map((p: any) => ({
      id: p.id,
      tipo: p.tipo,
      titulo: p.titulo,
      descricao: p.descricao,
      gravidade: p.gravidade,
      status: p.status,
      providencias: p.providencias ?? undefined,
    }));

    return {
      objeto,
      organizacao: orgData
        ? {
            nome: orgData.nome,
            cnpj: orgData.cnpj ?? undefined,
            endereco: orgData.endereco ?? undefined,
            cidade: orgData.cidade ?? undefined,
            estado: orgData.estado ?? undefined,
            nomeResponsavel: orgData.nome_responsavel ?? undefined,
          }
        : undefined,
      periodo: {
        dataInicio,
        dataFim,
        tipoPeriodo,
      },
      resumoIndicadores: {
        nucleos: { previsto: metaNucleosVal, realizado: nucleos.filter((n: any) => n.em_funcionamento).length },
        beneficiarios: { previsto: metaBeneficiariosVal, realizado: totalCadastrados },
        turmas: { previsto: (metaNucleosVal || 0) * 4, realizado: turmas.length },
        professores: {
          previsto: cargosPrevistos.find((c) => c.cargoNome.toLowerCase().includes('instrutor') || c.cargoNome.toLowerCase().includes('professor'))?.quantidadePrevista || 0,
          realizado: funcionarios.filter(
            (f: any) =>
              f.funcao_id === FUNCAO_PROFESSOR_ID ||
              f.funcoes?.perfil_id === PERFIL_PROFESSOR_ID ||
              f.professor_responsavel
          ).length,
        },
        aulas: { previsto: metaAulasVal, realizado: aulasRealizadasTotal },
        supervisoes: { previsto: (metaNucleosVal || 0) * 2, realizado: supervisoes.filter((s: any) => s.status === 'finalizada').length },
      },
      execucaoPorNucleo,
      beneficiarios: {
        totalCadastrados,
        ativos,
        novosNoPeriodo,
        desligadosDesistentes,
        feminino,
        masculino,
        outrosGênero,
        redePublicaOuVulneravel: vulneraveis,
        percentualVulnerabilidade,
        faixasEtarias: {
          de06a09,
          de10a12,
          de13a15,
          de16a18,
          outras: outrasFaixas,
        },
      },
      beneficiariosLista,
      frequencia: {
        porNucleo: frequenciaPorNucleo,
        frequenciaMediaGeral,
        metaMinima: Number(metaFreq || 75),
      },
      atividadesRealizadas,
      supervisoes: visitasSupervisao,
      recursosHumanos: {
        cargosComparativo,
        profissionais,
      },
      materiais: materiaisItens,
      cumprimentoMetas,
      registroFotografico: fotos,
      ocorrencias,
    };
  },

  /**
   * Salva o relatório emitido no banco de dados
   */
  async salvarRelatorioEmitido(dados: {
    objetoId: string;
    dataInicio: string;
    dataFim: string;
    tipoPeriodo: string;
    dadosSnapshot: any;
    pareceres: any;
    signatarios: any;
    emitidoPorId?: string;
  }) {
    const sb = createClient();
    const { data, error } = await sb
      .from('relatorios_prestacao_contas')
      .insert({
        objeto_id: dados.objetoId,
        data_inicio: dados.dataInicio,
        data_fim: dados.dataFim,
        tipo_periodo: dados.tipoPeriodo,
        dados_snapshot: dados.dadosSnapshot,
        pareceres: dados.pareceres,
        signatarios: dados.signatarios,
        emitido_por_id: dados.emitidoPorId || null,
        status: 'emitido',
      })
      .select('*')
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Lista o histórico de relatórios emitidos
   */
  async listarHistorico(
    filtro?: string | { objetoId?: string; tipoPeriodo?: string }
  ) {
    const sb = await getSupabase();
    const objetoId =
      typeof filtro === 'string' ? filtro : filtro?.objetoId;
    const tipoPeriodo =
      typeof filtro === 'object' && filtro !== null ? filtro.tipoPeriodo : undefined;

    let q = sb
      .from('relatorios_prestacao_contas')
      .select(
        '*, objetos!relatorios_prestacao_contas_objeto_id_fkey(id, nome, termo_de_fomento), usuarios!relatorios_prestacao_contas_emitido_por_id_fkey(nome_completo)'
      )
      .order('created_at', { ascending: false });

    if (objetoId) q = q.eq('objeto_id', objetoId);
    if (tipoPeriodo) q = q.eq('tipo_periodo', tipoPeriodo);

    const { data, error } = await q;
    if (error) throw error;
    return data ?? [];
  },

  /**
   * Obtém um relatório salvo por ID
   */
  async obterRelatorioSalvo(id: string) {
    const sb = await getSupabase();
    const { data, error } = await sb
      .from('relatorios_prestacao_contas')
      .select(
        '*, objetos!relatorios_prestacao_contas_objeto_id_fkey(*), usuarios!relatorios_prestacao_contas_emitido_por_id_fkey(nome_completo)'
      )
      .eq('id', id)
      .single();

    if (error) throw error;
    return data;
  },
};
