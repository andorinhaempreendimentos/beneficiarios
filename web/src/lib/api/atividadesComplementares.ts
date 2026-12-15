import { createServerClient } from '@supabase/ssr';
import { createClient as createBrowserClient } from '@/lib/supabase/client';
import { fetchAllInBatches } from '@/lib/supabase/fetchBatches';
import type { Database } from '@/lib/supabase/types';
import type { Paginated, QP } from './services';

async function getSupabase() {
  if (typeof window === 'undefined') {
    try {
      // Carregamento dinâmico evita incluir next/headers no grafo do bundle client
      // eslint-disable-next-line @typescript-eslint/no-require-imports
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

function paginar(page?: number, limit?: number) {
  const p = page && page > 0 ? page : 1;
  const l = limit && limit > 0 ? limit : 20;
  const from = (p - 1) * l;
  const to = from + l - 1;
  return { page: p, limit: l, from, to };
}

function num(v: unknown): number | undefined {
  const n = Number(v);
  return v !== undefined && v !== '' && !Number.isNaN(n) ? n : undefined;
}

export type TipoAtividadeComplementar =
  | 'evento_esportivo'
  | 'reuniao_familia'
  | 'capacitacao'
  | 'oficina_socioeducativa'
  | 'outro';

export interface AtividadeComplementarApi {
  id: string;
  objetoId: string;
  objetoNome?: string;
  nucleoId?: string;
  nucleoNome?: string;
  tipo: TipoAtividadeComplementar;
  titulo: string;
  descricao?: string;
  data: string;
  horarioInicio?: string;
  horarioFim?: string;
  responsavelId?: string;
  responsavelNome?: string;
  quantidadeParticipantes: number;
  fotosUrls: string[];
  criadoEm: string;
}

export interface AtividadesComplementaresResumo {
  totalEventos: number;
  totalParticipantes: number;
}

export interface AtividadeComplementarFiltroParams extends QP {
  incluirGerais?: boolean;
}

interface AtividadeComplementarDbRow {
  id: string;
  objeto_id: string;
  nucleo_id: string | null;
  tipo: string;
  titulo: string;
  descricao: string | null;
  data: string;
  horario_inicio: string | null;
  horario_fim: string | null;
  responsavel_id: string | null;
  quantidade_participantes: number | null;
  fotos_urls: string[] | null;
  created_at: string;
  objetos?: { nome: string } | Array<{ nome: string }> | null;
  nucleos?: { identificacao: string } | Array<{ identificacao: string }> | null;
  funcionarios?: { nome_completo: string } | Array<{ nome_completo: string }> | null;
}

const SELECT_COMPLETO = '*, objetos(nome), nucleos(identificacao), funcionarios(nome_completo)';

function extrairPrimeiro<T>(val: T | T[] | null | undefined): T | undefined {
  if (!val) return undefined;
  return Array.isArray(val) ? val[0] : val;
}

function mapAtividadeComplementar(r: AtividadeComplementarDbRow): AtividadeComplementarApi {
  const objeto = extrairPrimeiro(r.objetos);
  const nucleo = extrairPrimeiro(r.nucleos);
  const funcionario = extrairPrimeiro(r.funcionarios);

  return {
    id: r.id,
    objetoId: r.objeto_id,
    objetoNome: objeto?.nome ?? undefined,
    nucleoId: r.nucleo_id ?? undefined,
    nucleoNome: nucleo?.identificacao ?? undefined,
    tipo: r.tipo as TipoAtividadeComplementar,
    titulo: r.titulo,
    descricao: r.descricao ?? undefined,
    data: r.data,
    horarioInicio: r.horario_inicio ?? undefined,
    horarioFim: r.horario_fim ?? undefined,
    responsavelId: r.responsavel_id ?? undefined,
    responsavelNome: funcionario?.nome_completo ?? undefined,
    quantidadeParticipantes: r.quantidade_participantes ?? 0,
    fotosUrls: r.fotos_urls ?? [],
    criadoEm: r.created_at,
  };
}

function toAtividadeComplementarRow(b: Partial<AtividadeComplementarApi>): Database['public']['Tables']['atividades_complementares']['Insert'] {
  return {
    objeto_id: b.objetoId!,
    nucleo_id: b.nucleoId || null,
    tipo: b.tipo || 'outro',
    titulo: String(b.titulo ?? ''),
    descricao: b.descricao ?? null,
    data: b.data || new Date().toISOString().split('T')[0],
    horario_inicio: b.horarioInicio ?? null,
    horario_fim: b.horarioFim ?? null,
    responsavel_id: b.responsavelId || null,
    quantidade_participantes: b.quantidadeParticipantes ?? 0,
    fotos_urls: b.fotosUrls ?? [],
  };
}

function normalizarListaIds(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
}

function aplicarFiltrosComuns<TQuery extends {
  eq: (col: string, val: string) => TQuery;
  is: (col: string, val: null) => TQuery;
  in: (col: string, vals: string[]) => TQuery;
  gte: (col: string, val: string) => TQuery;
  lte: (col: string, val: string) => TQuery;
  or: (filters: string) => TQuery;
}>(
  q: TQuery,
  p?: AtividadeComplementarFiltroParams,
): { query: TQuery; vazio: boolean } {
  let atual = q;

  if (p?.objetoId) atual = atual.eq('objeto_id', String(p.objetoId));

  const nucleoIds = normalizarListaIds(p?.nucleoIds);
  if (p?.nucleoId === '__geral__') {
    atual = atual.is('nucleo_id', null);
  } else if (p?.nucleoId) {
    atual = atual.eq('nucleo_id', String(p.nucleoId));
  } else if (nucleoIds !== undefined) {
    if (p?.incluirGerais) {
      atual = nucleoIds.length > 0
        ? atual.or(`nucleo_id.in.(${nucleoIds.join(',')}),nucleo_id.is.null`)
        : atual.is('nucleo_id', null);
    } else {
      if (nucleoIds.length === 0) return { query: atual, vazio: true };
      atual = nucleoIds.length === 1
        ? atual.eq('nucleo_id', nucleoIds[0])
        : atual.in('nucleo_id', nucleoIds);
    }
  }

  if (p?.tipo) atual = atual.eq('tipo', String(p.tipo));
  if (p?.dataInicio) atual = atual.gte('data', String(p.dataInicio));
  if (p?.dataFim) atual = atual.lte('data', String(p.dataFim));

  const buscaRaw = typeof p?.busca === 'string' ? p.busca.trim() : '';
  const termo = buscaRaw.replace(/[,()*%\\]/g, '').trim();
  if (termo) {
    atual = atual.or(`titulo.ilike.%${termo}%,descricao.ilike.%${termo}%`);
  }

  return { query: atual, vazio: false };
}

export const atividadesComplementaresApi = {
  async list(p?: AtividadeComplementarFiltroParams): Promise<Paginated<AtividadeComplementarApi>> {
    const sb = await getSupabase();
    const { page, limit, from, to } = paginar(num(p?.page), num(p?.limit));
    const baseQuery = sb
      .from('atividades_complementares')
      .select(SELECT_COMPLETO, { count: 'exact' })
      .is('deleted_at', null);

    const { query, vazio } = aplicarFiltrosComuns(baseQuery, p);
    if (vazio) {
      return { data: [], total: 0, page, limit };
    }

    const { data, count, error } = await query
      .order('data', { ascending: false })
      .order('created_at', { ascending: false })
      .range(from, to);
    if (error) throw error;

    return {
      data: ((data ?? []) as unknown as AtividadeComplementarDbRow[]).map(mapAtividadeComplementar),
      total: count ?? 0,
      page,
      limit,
    };
  },

  async resumo(p?: AtividadeComplementarFiltroParams): Promise<AtividadesComplementaresResumo> {
    const sb = await getSupabase();
    const probe = aplicarFiltrosComuns(
      sb.from('atividades_complementares').select('id').is('deleted_at', null),
      p,
    );
    if (probe.vazio) {
      return { totalEventos: 0, totalParticipantes: 0 };
    }

    const rows = await fetchAllInBatches<{ quantidade_participantes: number | null }>((from, to) => {
      const baseQuery = sb
        .from('atividades_complementares')
        .select('quantidade_participantes')
        .is('deleted_at', null);
      const { query } = aplicarFiltrosComuns(baseQuery, p);
      return query.order('id', { ascending: true }).range(from, to);
    });

    let totalParticipantes = 0;
    for (const r of rows) {
      totalParticipantes += r.quantidade_participantes ?? 0;
    }
    return {
      totalEventos: rows.length,
      totalParticipantes,
    };
  },

  async get(id: string): Promise<AtividadeComplementarApi> {
    const sb = await getSupabase();
    const { data, error } = await sb
      .from('atividades_complementares')
      .select(SELECT_COMPLETO)
      .eq('id', id)
      .is('deleted_at', null)
      .single();
    if (error) throw error;
    return mapAtividadeComplementar(data as unknown as AtividadeComplementarDbRow);
  },

  async create(body: Partial<AtividadeComplementarApi>): Promise<AtividadeComplementarApi> {
    const sb = createClient();
    const { data, error } = await sb
      .from('atividades_complementares')
      .insert(toAtividadeComplementarRow(body))
      .select(SELECT_COMPLETO)
      .single();
    if (error) throw error;
    return mapAtividadeComplementar(data as unknown as AtividadeComplementarDbRow);
  },

  async update(id: string, body: Partial<AtividadeComplementarApi>): Promise<AtividadeComplementarApi> {
    const sb = createClient();
    const { data, error } = await sb
      .from('atividades_complementares')
      .update(toAtividadeComplementarRow(body))
      .eq('id', id)
      .select(SELECT_COMPLETO)
      .single();
    if (error) throw error;
    return mapAtividadeComplementar(data as unknown as AtividadeComplementarDbRow);
  },

  async remove(id: string): Promise<void> {
    const sb = createClient();
    const { error } = await sb
      .from('atividades_complementares')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw error;
  },

  async uploadFoto(file: File): Promise<string> {
    const sb = createClient();
    const ext = file.name.split('.').pop();
    const path = `atividades-complementares/${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;
    const { data, error } = await sb.storage.from('supervisao-fotos').upload(path, file, { upsert: true });
    if (error) throw error;
    return sb.storage.from('supervisao-fotos').getPublicUrl(data.path).data.publicUrl;
  },
};
