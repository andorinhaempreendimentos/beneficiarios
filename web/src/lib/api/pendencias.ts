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

export type TipoPendencia = 'estrutura' | 'material' | 'professor' | 'beneficiario' | 'outro' | (string & {});
export type GravidadePendencia = 'baixa' | 'media' | 'alta' | 'critica';
export type StatusPendencia = 'aberta' | 'em_andamento' | 'resolvida' | 'cancelada';

export type PendenciaGeralApi = {
  id: string;
  supervisaoId: string | null;
  nucleoId: string;
  tipo: TipoPendencia;
  titulo: string;
  descricao: string;
  gravidade: GravidadePendencia;
  responsavelId: string | null;
  prazo: string | null;
  status: StatusPendencia;
  providencias: string | null;
  dataResolucao: string | null;
  resolvidoPorId: string | null;
  observacoesResolucao: string | null;
  createdById: string;
  nucleo?: { identificacao: string };
  responsavel?: { nome: string };
  resolvidoPor?: { nome: string };
  criador?: { nome: string };
  criadoEm: string;
  atualizadoEm: string;
};

const PENDENCIA_SELECT =
  '*, nucleos!pendencias_gerais_nucleo_id_fkey(identificacao), responsavel:funcionarios!pendencias_gerais_responsavel_id_fkey(nome_completo), resolvido_por:funcionarios!pendencias_gerais_resolvido_por_id_fkey(nome_completo), criador:funcionarios!pendencias_gerais_created_by_id_fkey(nome_completo)';

function mapPendencia(r: any): PendenciaGeralApi {
  const respRaw = r.responsavel || r.funcionarios;
  const resolvRaw = r.resolvido_por;
  const criadorRaw = r.criador;
  return {
    id: r.id,
    supervisaoId: r.supervisao_id ?? null,
    nucleoId: r.nucleo_id,
    tipo: r.tipo,
    titulo: r.titulo,
    descricao: r.descricao,
    gravidade: r.gravidade,
    responsavelId: r.responsavel_id ?? null,
    prazo: r.prazo ?? null,
    status: r.status,
    providencias: r.providencias ?? null,
    dataResolucao: r.data_resolucao ?? null,
    resolvidoPorId: r.resolvido_por_id ?? null,
    observacoesResolucao: r.observacoes_resolucao ?? null,
    createdById: r.created_by_id,
    nucleo: r.nucleos ? { identificacao: r.nucleos.identificacao } : undefined,
    responsavel: respRaw ? { nome: respRaw.nome_completo ?? respRaw.nome } : undefined,
    resolvidoPor: resolvRaw ? { nome: resolvRaw.nome_completo ?? resolvRaw.nome } : undefined,
    criador: criadorRaw ? { nome: criadorRaw.nome_completo ?? criadorRaw.nome } : undefined,
    criadoEm: r.created_at,
    atualizadoEm: r.updated_at,
  };
}

function resolverNucleoIdsPendencia(p?: QP): { ids: string[] | null; vazio: boolean } {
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

function aplicarFiltrosPendencias(
  q: any,
  p: QP | undefined,
  nucleosIds: string[] | null,
  incluirStatus = true,
) {
  let query = q.is('deleted_at', null);
  if (nucleosIds && nucleosIds.length > 0) {
    query = nucleosIds.length === 1 ? query.eq('nucleo_id', nucleosIds[0]) : query.in('nucleo_id', nucleosIds);
  }
  if (incluirStatus && p?.status) query = query.eq('status', p.status as string);
  if (p?.gravidade) query = query.eq('gravidade', p.gravidade as string);
  if (p?.responsavelId) query = query.eq('responsavel_id', p.responsavelId as string);
  if (p?.tipo) {
    if (p.tipo === 'outro') {
      query = query.or('tipo.eq.outro,tipo.ilike.outro:%');
    } else {
      query = query.eq('tipo', p.tipo as string);
    }
  }
  if (p?.busca) {
    const term = String(p.busca).trim().replace(/[(),%]/g, '');
    if (term) {
      query = query.or(
        `titulo.ilike.%${term}%,descricao.ilike.%${term}%,providencias.ilike.%${term}%,tipo.ilike.%${term}%`,
      );
    }
  }
  return query;
}

export const pendenciasGeraisApi = {
  async list(p?: QP): Promise<Paginated<PendenciaGeralApi>> {
    const sb = await getSupabase();
    const { page, limit, from, to } = paginar(num(p?.page), num(p?.limit));
    const nucleosFiltro = resolverNucleoIdsPendencia(p);
    if (nucleosFiltro.vazio) {
      return { data: [], total: 0, page, limit };
    }
    const q = aplicarFiltrosPendencias(
      (sb as any).from('pendencias_gerais').select(PENDENCIA_SELECT, { count: 'exact' }),
      p,
      nucleosFiltro.ids,
      true,
    );
    const { data, count, error } = await q.order('created_at', { ascending: false }).range(from, to);
    if (error) throw error;
    return { data: (data ?? []).map(mapPendencia), total: count ?? 0, page, limit };
  },
  async resumo(p?: QP): Promise<{
    total: number;
    abertas: number;
    emAndamento: number;
    resolvidas: number;
    canceladas: number;
  }> {
    const nucleosFiltro = resolverNucleoIdsPendencia(p);
    if (nucleosFiltro.vazio) {
      return { total: 0, abertas: 0, emAndamento: 0, resolvidas: 0, canceladas: 0 };
    }
    const sb = await getSupabase();
    const base = (extra?: (q: any) => any) => {
      const q = aplicarFiltrosPendencias(
        (sb as any).from('pendencias_gerais').select('id', { count: 'exact', head: true }),
        p,
        nucleosFiltro.ids,
        false,
      );
      return extra ? extra(q) : q;
    };
    const [resTotal, resAbertas, resAndamento, resResolvidas, resCanceladas] = await Promise.all([
      base(),
      base((q) => q.eq('status', 'aberta')),
      base((q) => q.eq('status', 'em_andamento')),
      base((q) => q.eq('status', 'resolvida')),
      base((q) => q.eq('status', 'cancelada')),
    ]);
    if (resTotal.error) throw resTotal.error;
    if (resAbertas.error) throw resAbertas.error;
    if (resAndamento.error) throw resAndamento.error;
    if (resResolvidas.error) throw resResolvidas.error;
    if (resCanceladas.error) throw resCanceladas.error;
    return {
      total: resTotal.count ?? 0,
      abertas: resAbertas.count ?? 0,
      emAndamento: resAndamento.count ?? 0,
      resolvidas: resResolvidas.count ?? 0,
      canceladas: resCanceladas.count ?? 0,
    };
  },
  async get(id: string): Promise<PendenciaGeralApi> {
    const sb = await getSupabase();
    const { data, error } = await (sb as any)
      .from('pendencias_gerais')
      .select(PENDENCIA_SELECT)
      .eq('id', id)
      .is('deleted_at', null)
      .single();
    if (error) throw error;
    return mapPendencia(data);
  },
  async create(body: Record<string, unknown>): Promise<PendenciaGeralApi> {
    const sb = createClient();
    const { data, error } = await (sb as any).from('pendencias_gerais').insert({
      supervisao_id: body.supervisaoId ?? null, nucleo_id: body.nucleoId, tipo: body.tipo,
      titulo: body.titulo, descricao: body.descricao, gravidade: body.gravidade,
      responsavel_id: body.responsavelId ?? null, prazo: body.prazo ?? null,
      created_by_id: body.createdById,
    }).select(PENDENCIA_SELECT).single();
    if (error) throw error;
    return mapPendencia(data);
  },
  async update(id: string, body: Record<string, unknown>): Promise<PendenciaGeralApi> {
    const sb = createClient();
    const { data, error } = await (sb as any).from('pendencias_gerais').update({
      titulo: body.titulo, descricao: body.descricao, gravidade: body.gravidade,
      responsavel_id: body.responsavelId ?? null, prazo: body.prazo ?? null,
      status: body.status, providencias: body.providencias ?? null,
    }).eq('id', id).is('deleted_at', null).select(PENDENCIA_SELECT).single();
    if (error) throw error;
    return mapPendencia(data);
  },
  async resolver(id: string, body: { providencias: string; resolvidoPorId?: string | null; observacoesResolucao?: string }): Promise<PendenciaGeralApi> {
    const sb = createClient();
    const { data, error } = await (sb as any).from('pendencias_gerais').update({
      status: 'resolvida', providencias: body.providencias,
      data_resolucao: new Date().toISOString(), resolvido_por_id: body.resolvidoPorId || null,
      observacoes_resolucao: body.observacoesResolucao ?? null,
    }).eq('id', id).is('deleted_at', null).select(PENDENCIA_SELECT).single();
    if (error) throw error;
    return mapPendencia(data);
  },
  async atribuir(id: string, responsavelId: string): Promise<PendenciaGeralApi> {
    const sb = createClient();
    const { data, error } = await (sb as any).from('pendencias_gerais')
      .update({ responsavel_id: responsavelId, status: 'em_andamento' })
      .eq('id', id).is('deleted_at', null).select(PENDENCIA_SELECT).single();
    if (error) throw error;
    return mapPendencia(data);
  },
  async remove(id: string): Promise<void> {
    const sb = createClient();
    const { error } = await (sb as any).from('pendencias_gerais').update({ deleted_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
  },
};
