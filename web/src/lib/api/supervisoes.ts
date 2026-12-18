import { createServerClient } from '@supabase/ssr';
import { createClient as createBrowserClient } from '@/lib/supabase/client';
import type { Paginated, QP } from './services';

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
    } catch { return createBrowserClient(); }
  }
  return createBrowserClient();
}
function createClient() { return createBrowserClient(); }
function paginar(page?: number, limit?: number) {
  const p = page && page > 0 ? page : 1;
  const l = limit && limit > 0 ? limit : 15;
  return { page: p, limit: l, from: (p - 1) * l, to: (p - 1) * l + l - 1 };
}
function num(v: unknown): number | undefined {
  const n = Number(v);
  return v !== undefined && v !== '' && !Number.isNaN(n) ? n : undefined;
}

export type AvaliacaoNivel = 'otima' | 'boa' | 'regular' | 'ruim' | 'critica';

export type SupervisaoFotoApi = {
  id: string;
  supervisaoId: string;
  categoria: 'espaco' | 'material' | 'equipe' | 'atividade';
  url: string;
  legenda: string | null;
  ordem: number;
  criadoEm: string;
};

export type SupervisaoApi = {
  id: string;
  nucleoId: string;
  coordenadorId: string;
  dataSupervisao: string;
  horaEntrada: string;
  horaSaida: string | null;
  beneficiariosPresentes: number | null;
  beneficiariosEsperados: number | null;
  professorPresente: boolean | null;
  professoresIds: string[] | null;
  estruturaAvaliacao: AvaliacaoNivel | null;
  estruturaObservacoes: string | null;
  materiaisAvaliacao: AvaliacaoNivel | null;
  materiaisObservacoes: string | null;
  uniformesAvaliacao: AvaliacaoNivel | null;
  uniformesObservacoes: string | null;
  gradeCumprida: boolean | null;
  gradeObservacoes: string | null;
  observacoesGerais: string | null;
  atividadeDesenvolvida?: string | null;
  orientacoesProfessor?: string | null;
  providenciasNecessarias?: string | null;
  status: 'rascunho' | 'finalizada';
  fotos?: SupervisaoFotoApi[];
  nucleo?: { identificacao: string; regiao?: string };
  coordenador?: { nome: string };
  criadoEm: string;
  atualizadoEm: string;
};

function mapFoto(r: any): SupervisaoFotoApi {
  return { id: r.id, supervisaoId: r.supervisao_id, categoria: r.categoria, url: r.url, legenda: r.legenda ?? null, ordem: r.ordem, criadoEm: r.created_at };
}

function mapSupervisao(r: any): SupervisaoApi {
  return {
    id: r.id, nucleoId: r.nucleo_id, coordenadorId: r.coordenador_id,
    dataSupervisao: r.data_supervisao, horaEntrada: r.hora_entrada, horaSaida: r.hora_saida ?? null,
    beneficiariosPresentes: r.beneficiarios_presentes ?? null, beneficiariosEsperados: r.beneficiarios_esperados ?? null,
    professorPresente: r.professor_presente ?? null, professoresIds: r.professores_ids ?? null,
    estruturaAvaliacao: r.estrutura_avaliacao ?? null, estruturaObservacoes: r.estrutura_observacoes ?? null,
    materiaisAvaliacao: r.materiais_avaliacao ?? null, materiaisObservacoes: r.materiais_observacoes ?? null,
    uniformesAvaliacao: r.uniformes_avaliacao ?? null, uniformesObservacoes: r.uniformes_observacoes ?? null,
    gradeCumprida: r.grade_cumprida ?? null, gradeObservacoes: r.grade_observacoes ?? null,
    observacoesGerais: r.observacoes_gerais ?? null,
    atividadeDesenvolvida: r.atividade_desenvolvida ?? null,
    orientacoesProfessor: r.orientacoes_professor ?? null,
    providenciasNecessarias: r.providencias_necessarias ?? null,
    status: r.status,
    fotos: r.supervisoes_fotos ? r.supervisoes_fotos.map(mapFoto) : undefined,
    nucleo: r.nucleos ? { identificacao: r.nucleos.identificacao, regiao: r.nucleos.regiao ?? undefined } : undefined,
    coordenador: r.funcionarios ? { nome: r.funcionarios.nome_completo || r.funcionarios.nome } : undefined,
    criadoEm: r.created_at, atualizadoEm: r.updated_at,
  };
}

const SUPERVISAO_SELECT =
  '*, nucleos!supervisoes_nucleo_id_fkey(identificacao, regiao), funcionarios!supervisoes_coordenador_id_fkey(nome_completo), supervisoes_fotos(*)';

function resolverNucleoIdsSupervisao(p?: QP): { ids: string[] | null; vazio: boolean } {
  const nucleoId = typeof p?.nucleoId === 'string' && p.nucleoId ? p.nucleoId : undefined;
  if (Array.isArray(p?.nucleoIds)) {
    const lista = p.nucleoIds.filter(Boolean) as string[];
    if (lista.length === 0) return { ids: [], vazio: true };
    if (nucleoId) {
      return lista.includes(nucleoId) ? { ids: [nucleoId], vazio: false } : { ids: [], vazio: true };
    }
    return { ids: lista, vazio: false };
  }
  if (nucleoId) return { ids: [nucleoId], vazio: false };
  return { ids: null, vazio: false };
}

async function resolverBuscaSupervisoes(sb: any, busca?: unknown): Promise<{
  term: string;
  funcIds: string[];
} | null> {
  if (!busca) return null;
  const term = String(busca).trim().replace(/[(),%]/g, '');
  if (!term) return null;
  const funcIds: string[] = [];
  try {
    const { data } = await sb
      .from('funcionarios')
      .select('id')
      .ilike('nome_completo', `%${term}%`)
      .limit(50);
    for (const r of data ?? []) funcIds.push(r.id);
  } catch {
    // Segue busca textual direta nas observações/atividades caso não leia funcionários
  }
  return { term, funcIds };
}

function aplicarFiltrosSupervisoes(
  q: any,
  p: QP | undefined,
  nucleosIds: string[] | null,
  buscaInfo: { term: string; funcIds: string[] } | null,
  incluirStatus = true,
) {
  let query = q.is('deleted_at', null);
  if (nucleosIds && nucleosIds.length > 0) {
    query = nucleosIds.length === 1 ? query.eq('nucleo_id', nucleosIds[0]) : query.in('nucleo_id', nucleosIds);
  }
  if (p?.coordenadorId) query = query.eq('coordenador_id', p.coordenadorId as string);
  if (incluirStatus && p?.status) query = query.eq('status', p.status as string);
  if (p?.dataInicio) query = query.gte('data_supervisao', p.dataInicio as string);
  if (p?.dataFim) query = query.lte('data_supervisao', p.dataFim as string);
  if (buscaInfo) {
    const t = buscaInfo.term;
    const conds = [
      `observacoes_gerais.ilike.%${t}%`,
      `atividade_desenvolvida.ilike.%${t}%`,
      `orientacoes_professor.ilike.%${t}%`,
      `providencias_necessarias.ilike.%${t}%`,
    ];
    if (buscaInfo.funcIds.length > 0) {
      conds.push(`coordenador_id.in.(${buscaInfo.funcIds.join(',')})`);
    }
    query = query.or(conds.join(','));
  }
  return query;
}

export const supervisoesApi = {
  async list(p?: QP): Promise<Paginated<SupervisaoApi>> {
    const sb = await getSupabase();
    const { page, limit, from, to } = paginar(num(p?.page), num(p?.limit));
    const nucleosFiltro = resolverNucleoIdsSupervisao(p);
    if (nucleosFiltro.vazio) {
      return { data: [], total: 0, page, limit };
    }
    const buscaInfo = await resolverBuscaSupervisoes(sb, p?.busca);
    const q = aplicarFiltrosSupervisoes(
      (sb as any).from('supervisoes').select(SUPERVISAO_SELECT, { count: 'exact' }),
      p,
      nucleosFiltro.ids,
      buscaInfo,
      true,
    );
    const { data, count, error } = await q.order('data_supervisao', { ascending: false }).range(from, to);
    if (error) throw error;
    return { data: (data ?? []).map(mapSupervisao), total: count ?? 0, page, limit };
  },
  async resumo(p?: QP): Promise<{ total: number; finalizadas: number; rascunhos: number }> {
    const nucleosFiltro = resolverNucleoIdsSupervisao(p);
    if (nucleosFiltro.vazio) {
      return { total: 0, finalizadas: 0, rascunhos: 0 };
    }
    const sb = await getSupabase();
    const buscaInfo = await resolverBuscaSupervisoes(sb, p?.busca);
    const base = (extra?: (q: any) => any) => {
      const q = aplicarFiltrosSupervisoes(
        (sb as any).from('supervisoes').select('id', { count: 'exact', head: true }),
        p,
        nucleosFiltro.ids,
        buscaInfo,
        false,
      );
      return extra ? extra(q) : q;
    };
    const [resTotal, resFinalizadas, resRascunhos] = await Promise.all([
      base(),
      base((q) => q.eq('status', 'finalizada')),
      base((q) => q.eq('status', 'rascunho')),
    ]);
    if (resTotal.error) throw resTotal.error;
    if (resFinalizadas.error) throw resFinalizadas.error;
    if (resRascunhos.error) throw resRascunhos.error;
    return {
      total: resTotal.count ?? 0,
      finalizadas: resFinalizadas.count ?? 0,
      rascunhos: resRascunhos.count ?? 0,
    };
  },
  async get(id: string): Promise<SupervisaoApi> {
    const sb = await getSupabase();
    const { data, error } = await (sb as any)
      .from('supervisoes')
      .select(SUPERVISAO_SELECT)
      .eq('id', id)
      .is('deleted_at', null)
      .single();
    if (error) throw error;
    return mapSupervisao(data);
  },
  async create(body: Record<string, unknown>): Promise<SupervisaoApi> {
    const sb = createClient();
    const { data, error } = await (sb as any).from('supervisoes').insert({
      nucleo_id: body.nucleoId, coordenador_id: body.coordenadorId,
      data_supervisao: body.dataSupervisao, hora_entrada: body.horaEntrada,
      hora_saida: body.horaSaida ?? null, beneficiarios_presentes: body.beneficiariosPresentes ?? null,
      beneficiarios_esperados: body.beneficiariosEsperados ?? null, professor_presente: body.professorPresente ?? null,
      professores_ids: body.professoresIds ?? null, estrutura_avaliacao: body.estruturaAvaliacao ?? null,
      estrutura_observacoes: body.estruturaObservacoes ?? null, materiais_avaliacao: body.materiaisAvaliacao ?? null,
      materiais_observacoes: body.materiaisObservacoes ?? null, uniformes_avaliacao: body.uniformesAvaliacao ?? null,
      uniformes_observacoes: body.uniformesObservacoes ?? null, grade_cumprida: body.gradeCumprida ?? null,
      grade_observacoes: body.gradeObservacoes ?? null, observacoes_gerais: body.observacoesGerais ?? null,
      atividade_desenvolvida: body.atividadeDesenvolvida ?? null,
      orientacoes_professor: body.orientacoesProfessor ?? null,
      providencias_necessarias: body.providenciasNecessarias ?? null,
      status: 'rascunho',
    }).select('*, nucleos(identificacao), funcionarios(nome_completo)').single();
    if (error) throw error;
    return mapSupervisao(data);
  },
  async update(id: string, body: Record<string, unknown>): Promise<SupervisaoApi> {
    const sb = createClient();
    const { data, error } = await (sb as any).from('supervisoes').update({
      hora_saida: body.horaSaida ?? null, beneficiarios_presentes: body.beneficiariosPresentes ?? null,
      beneficiarios_esperados: body.beneficiariosEsperados ?? null, professor_presente: body.professorPresente ?? null,
      professores_ids: body.professoresIds ?? null, estrutura_avaliacao: body.estruturaAvaliacao ?? null,
      estrutura_observacoes: body.estruturaObservacoes ?? null, materiais_avaliacao: body.materiaisAvaliacao ?? null,
      materiais_observacoes: body.materiaisObservacoes ?? null, uniformes_avaliacao: body.uniformesAvaliacao ?? null,
      uniformes_observacoes: body.uniformesObservacoes ?? null, grade_cumprida: body.gradeCumprida ?? null,
      grade_observacoes: body.gradeObservacoes ?? null, observacoes_gerais: body.observacoesGerais ?? null,
      atividade_desenvolvida: body.atividadeDesenvolvida ?? null,
      orientacoes_professor: body.orientacoesProfessor ?? null,
      providencias_necessarias: body.providenciasNecessarias ?? null,
    }).eq('id', id).select('*, nucleos(identificacao), funcionarios(nome_completo)').single();
    if (error) throw error;
    return mapSupervisao(data);
  },
  async finalizar(id: string): Promise<SupervisaoApi> {
    const sb = createClient();
    const { data, error } = await (sb as any).from('supervisoes')
      .update({ status: 'finalizada' }).eq('id', id)
      .select('*, nucleos(identificacao), funcionarios(nome_completo)').single();
    if (error) throw error;
    return mapSupervisao(data);
  },
  async remove(id: string): Promise<void> {
    const sb = createClient();
    const { error } = await (sb as any).from('supervisoes').update({ deleted_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
  },
};

export const supervisoesFotosApi = {
  async upload(supervisaoId: string, file: File, categoria: SupervisaoFotoApi['categoria'], legenda?: string): Promise<SupervisaoFotoApi> {
    const sb = createClient();
    const ext = file.name.split('.').pop() ?? 'jpg';
    const path = `supervisoes/${supervisaoId}/${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;
    const { data: sd, error: se } = await (sb as any).storage.from('supervisao-fotos').upload(path, file, { upsert: true, contentType: file.type });
    if (se) throw se;
    const url = (sb as any).storage.from('supervisao-fotos').getPublicUrl(sd.path).data.publicUrl;
    const { data, error } = await (sb as any).from('supervisoes_fotos')
      .insert({ supervisao_id: supervisaoId, categoria, url, legenda: legenda ?? null, ordem: 0 })
      .select('*').single();
    if (error) throw error;
    return mapFoto(data);
  },
  async remove(id: string): Promise<void> {
    const sb = createClient();
    const { error } = await (sb as any).from('supervisoes_fotos').delete().eq('id', id);
    if (error) throw error;
  },
};
