import { createServerClient } from '@supabase/ssr';
import { createClient as createBrowserClient } from '@/lib/supabase/client';
import type { Paginated, NucleoApi } from './services';

// helpers duplicados (evitar import circular)
async function getSupabase() {
  if (typeof window === 'undefined') {
    try {
      const cookieStore = await require('next/headers').cookies();
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !key) throw new Error('Variáveis NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY ausentes.');
      return createServerClient(url, key, {
        cookies: { getAll() { return cookieStore.getAll(); }, setAll() {} },
      });
    } catch {
      return createBrowserClient();
    }
  }
  return createBrowserClient();
}
function createClient() { return createBrowserClient(); }
function paginar(page?: number, limit?: number) {
  const p = page && page > 0 ? page : 1;
  const l = limit && limit > 0 ? limit : 20;
  const from = (p - 1) * l;
  const to = from + l - 1;
  return { page: p, limit: l, from, to };
}

export const PERFIL_COORDENADOR_NUCLEO_ID = '1bea5f77-95ef-4969-bf87-4cd4647f6c0a';
export const PERFIL_COORDENADOR_INSTRUTORES_ID = '7f9706e8-d9f9-4953-9e1f-e0f7e87b25e3';
export const PERFIL_COORDENADOR_TURMA_ID = '698c2c08-3606-4276-b554-17b576d5d12b';
export const PERFIL_COORDENADOR_GRUPO_ID = PERFIL_COORDENADOR_TURMA_ID;

export const FUNCAO_COORDENADOR_NUCLEO_ID = '6c532ade-7428-4496-bb5a-efe3fc2d1f13';
export const FUNCAO_COORDENADOR_INSTRUTORES_ID = '184562ab-d36f-45f3-9e0d-34265166c8fe';
export const FUNCAO_COORDENADOR_TURMA_ID = '4f8310f4-6884-4df0-8ebf-c09aaaab49d7';
export const FUNCAO_COORDENADOR_GRUPO_ID = FUNCAO_COORDENADOR_TURMA_ID;

const COORDENADORES_FUNCOES_IDS = [
  FUNCAO_COORDENADOR_NUCLEO_ID,
  FUNCAO_COORDENADOR_INSTRUTORES_ID,
  FUNCAO_COORDENADOR_TURMA_ID,
];

export interface CoordenadorApi {
  id: string;
  matricula?: string;
  nomeCompleto: string;
  email?: string;
  status: string;
  celular?: string;
  fotoUrl?: string;
  funcao?: string;
  funcaoId?: string;
  nucleoId?: string;
  nucleos: NucleoApi[];
}

export interface VinculoNucleoApi {
  coordenadorId: string;
  nucleoId: string;
  ativo: boolean;
  criadoEm: string;
  nucleo?: NucleoApi;
}

function mapNucleo(r: any): NucleoApi {
  const regiaoObj = r.regioes ? { id: r.regioes.id, nome: r.regioes.nome } : undefined;
  return {
    id: r.id,
    identificacao: r.identificacao,
    nomeLocal: r.nome_local ?? undefined,
    endereco: r.endereco ?? undefined,
    numero: r.numero ?? undefined,
    bairro: r.bairro ?? undefined,
    cidade: r.cidade ?? undefined,
    regiao: r.regioes?.nome ?? r.regiao ?? undefined,
    regiaoId: r.regiao_id ?? undefined,
    regiaoNome: r.regioes?.nome ?? r.regiao ?? undefined,
    regiaoObj,
    estado: r.estado ?? undefined,
    cep: r.cep ?? undefined,
    status: r.status,
    organizacaoId: r.organizacao_id,
    organizacao: r.organizacoes ? {
      id: r.organizacoes.id,
      nome: r.organizacoes.nome,
      objetoId: r.organizacoes.objeto_id ?? undefined,
      estado: r.organizacoes.estado ?? undefined,
      cidade: r.organizacoes.cidade ?? undefined,
    } : r.organizacao,
    createdAt: r.created_at,
    dataInicio: r.data_inicio,
    emFuncionamento: r.em_funcionamento !== undefined ? Boolean(r.em_funcionamento) : true,
    disponivelPreInscricao: r.disponivel_pre_inscricao ?? false,
    atividadeIds: r.nucleo_atividades ? r.nucleo_atividades.map((na: any) => na.atividade_id) : undefined,
    criadoEm: r.created_at,
  } as unknown as NucleoApi;
}

function mapCoordenador(r: any): CoordenadorApi {
  const nucleos = (r.coordenador_nucleos ?? [])
    .filter((cn: any) => cn.ativo && cn.nucleo)
    .map((cn: any) => mapNucleo(cn.nucleo))
    .sort((a: NucleoApi, b: NucleoApi) => (a.identificacao || '').localeCompare(b.identificacao || '', 'pt-BR'));
  return {
    id: r.id,
    matricula: r.matricula ?? undefined,
    nomeCompleto: r.nome_completo,
    email: r.email ?? undefined,
    status: r.status,
    celular: r.celular ?? undefined,
    fotoUrl: r.foto_url ?? undefined,
    funcao: r.funcoes?.nome || r.funcao || 'Coordenador',
    funcaoId: r.funcao_id ?? undefined,
    nucleoId: r.nucleo_id ?? undefined,
    nucleos,
  };
}

function mapVinculo(r: any): VinculoNucleoApi {
  return {
    coordenadorId: r.coordenador_id,
    nucleoId: r.nucleo_id,
    ativo: r.ativo,
    criadoEm: r.created_at,
    nucleo: r.nucleo ? mapNucleo(r.nucleo) : undefined,
  };
}

const db = (sb: any) => sb as any;

const COORDENADOR_SELECT = `
  id, matricula, nome_completo, email, status, celular, foto_url, funcao, funcao_id, nucleo_id,
  funcoes:funcao_id(id, nome, perfil_id, tipo_alocacao),
  coordenador_nucleos(
    nucleo_id, ativo, created_at,
    nucleo:nucleos(id, identificacao, nome_local, regiao, endereco, numero, bairro, cidade, estado, cep, em_funcionamento, organizacao_id, organizacoes(id, nome, objeto_id, estado, cidade))
  )
`;

export interface CoordenadoresListParams {
  page?: number;
  limit?: number;
  busca?: string;
  funcaoId?: string;
  nucleoIds?: string[];
  coordenadorId?: string;
}

export const coordenadoresApi = {
  async list(p?: CoordenadoresListParams): Promise<Paginated<CoordenadorApi>> {
    const supabase = await getSupabase();
    const { page, limit, from, to } = paginar(p?.page, p?.limit);

    if (Array.isArray(p?.nucleoIds) && p.nucleoIds.length === 0) {
      return { data: [], total: 0, page, limit };
    }

    const { data: funcoesCoord, error: errFuncoes } = await db(supabase)
      .from('funcoes')
      .select('id')
      .is('deleted_at', null)
      .or(`nome.ilike.%coordenador%,id.in.(${COORDENADORES_FUNCOES_IDS.join(',')})`);
    if (errFuncoes) throw errFuncoes;

    const funcoesCoordIds = Array.from(
      new Set<string>([
        ...COORDENADORES_FUNCOES_IDS,
        ...((funcoesCoord ?? []) as Array<{ id: string }>).map((f) => f.id),
      ]),
    );

    if (p?.funcaoId && !funcoesCoordIds.includes(p.funcaoId)) {
      return { data: [], total: 0, page, limit };
    }

    let coordIdsFiltro: string[] | null = null;
    if (Array.isArray(p?.nucleoIds) && p.nucleoIds.length > 0) {
      const { data: vinculos, error: errVinc } = await db(supabase)
        .from('coordenador_nucleos')
        .select('coordenador_id')
        .in('nucleo_id', p.nucleoIds)
        .eq('ativo', true);
      if (errVinc) throw errVinc;
      const ids = Array.from(new Set<string>(((vinculos ?? []) as Array<{ coordenador_id: string }>).map((v) => v.coordenador_id)));
      if (ids.length === 0) {
        return { data: [], total: 0, page, limit };
      }
      coordIdsFiltro = ids;
    }

    if (p?.coordenadorId) {
      if (coordIdsFiltro && !coordIdsFiltro.includes(p.coordenadorId)) {
        return { data: [], total: 0, page, limit };
      }
      coordIdsFiltro = [p.coordenadorId];
    }

    let q = db(supabase)
      .from('funcionarios')
      .select(COORDENADOR_SELECT, { count: 'exact' })
      .is('deleted_at', null);

    if (p?.funcaoId) {
      q = q.eq('funcao_id', p.funcaoId);
    } else {
      q = q.in('funcao_id', funcoesCoordIds);
    }

    if (coordIdsFiltro) {
      q = q.in('id', coordIdsFiltro);
    }

    const buscaLimpa = (p?.busca ?? '').trim().replace(/[,()*%\\]/g, '').trim();
    if (buscaLimpa) {
      q = q.or(
        `nome_completo.ilike.%${buscaLimpa}%,email.ilike.%${buscaLimpa}%,matricula.ilike.%${buscaLimpa}%,celular.ilike.%${buscaLimpa}%`,
      );
    }

    const { data: funcs, count, error } = await q
      .order('nome_completo', { ascending: true })
      .range(from, to);

    if (error) throw error;
    return { data: (funcs ?? []).map(mapCoordenador), total: count ?? 0, page, limit };
  },

  async get(id: string): Promise<CoordenadorApi> {
    const supabase = await getSupabase();
    const { data, error } = await db(supabase)
      .from('funcionarios')
      .select(COORDENADOR_SELECT)
      .eq('id', id)
      .is('deleted_at', null)
      .single();
    if (error) throw error;
    return mapCoordenador(data);
  },

  async getNucleos(coordenadorId: string): Promise<VinculoNucleoApi[]> {
    const supabase = await getSupabase();
    const { data, error } = await db(supabase)
      .from('coordenador_nucleos')
      .select(
        'nucleo_id, ativo, created_at, nucleo:nucleos(id, identificacao, nome_local, regiao, regiao_id, regioes(id, nome), bairro, cidade, estado, organizacao_id, organizacoes(id, nome, objeto_id), data_inicio, em_funcionamento, disponivel_pre_inscricao, created_at, nucleo_atividades(atividade_id))',
      )
      .eq('coordenador_id', coordenadorId)
      .eq('ativo', true);
    if (error) throw error;
    return (data ?? []).map(mapVinculo);
  },

  async vincular(coordenadorId: string, nucleoId: string): Promise<void> {
    const supabase = createClient();
    const { error } = await db(supabase)
      .from('coordenador_nucleos')
      .upsert(
        { coordenador_id: coordenadorId, nucleo_id: nucleoId, ativo: true },
        { onConflict: 'coordenador_id,nucleo_id', ignoreDuplicates: true },
      );
    if (error) throw error;
  },

  async desvincular(coordenadorId: string, nucleoId: string): Promise<void> {
    const supabase = createClient();
    const { error } = await db(supabase)
      .from('coordenador_nucleos')
      .delete()
      .eq('coordenador_id', coordenadorId)
      .eq('nucleo_id', nucleoId);
    if (error) throw error;
  },

  async getMeusNucleos(): Promise<NucleoApi[]> {
    const supabase = await getSupabase();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];
    const { data: usuario, error: userErr } = await db(supabase)
      .from('usuarios')
      .select('entidade_id')
      .eq('id', user.id)
      .single();
    if (userErr && userErr.code !== 'PGRST116') throw userErr;
    if (!usuario?.entidade_id) return [];
    const vinculos = await coordenadoresApi.getNucleos(usuario.entidade_id);
    return vinculos.map((v) => v.nucleo).filter(Boolean) as NucleoApi[];
  },
};
