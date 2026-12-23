import { createServerClient } from '@supabase/ssr';
import { createClient as createBrowserClient } from '@/lib/supabase/client';
import type { Database } from '@/lib/supabase/types';
import type { Paginated, QP } from './services';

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

export interface ConcedenteApi {
  id: string;
  nome: string;
  cnpj?: string;
  esfera: 'municipal' | 'estadual' | 'federal';
  cidade?: string;
  estado?: string;
  responsavelNome?: string;
  responsavelCargo?: string;
  telefone?: string;
  email?: string;
  criadoEm: string;
}

export interface ObjetoVinculadoResumo {
  id: string;
  nome: string;
  status: string;
}

function mapConcedente(r: any): ConcedenteApi {
  return {
    id: r.id,
    nome: r.nome,
    cnpj: r.cnpj ?? undefined,
    esfera: r.esfera ?? 'municipal',
    cidade: r.cidade ?? undefined,
    estado: r.estado ?? undefined,
    responsavelNome: r.responsavel_nome ?? undefined,
    responsavelCargo: r.responsavel_cargo ?? undefined,
    telefone: r.telefone ?? undefined,
    email: r.email ?? undefined,
    criadoEm: r.created_at,
  };
}

type ConcedenteUpdateRow = Database['public']['Tables']['concedentes']['Update'];

function toConcedenteUpdateRow(b: Partial<ConcedenteApi>): ConcedenteUpdateRow {
  const row: ConcedenteUpdateRow = {};
  if ('nome' in b && b.nome !== undefined) row.nome = String(b.nome);
  if ('cnpj' in b) row.cnpj = b.cnpj || null;
  if ('esfera' in b && b.esfera !== undefined) row.esfera = String(b.esfera);
  if ('cidade' in b) row.cidade = b.cidade || null;
  if ('estado' in b) row.estado = b.estado || null;
  if ('responsavelNome' in b) row.responsavel_nome = b.responsavelNome || null;
  if ('responsavelCargo' in b) row.responsavel_cargo = b.responsavelCargo || null;
  if ('telefone' in b) row.telefone = b.telefone || null;
  if ('email' in b) row.email = b.email || null;
  return row;
}

function toConcedenteRow(b: Partial<ConcedenteApi>): Database['public']['Tables']['concedentes']['Insert'] {
  return {
    esfera: 'municipal',
    ...toConcedenteUpdateRow(b),
    nome: String(b.nome ?? ''),
  };
}

export const concedentesApi = {
  async list(p?: QP): Promise<Paginated<ConcedenteApi>> {
    const sb = await getSupabase();
    const { page, limit, from, to } = paginar(num(p?.page), num(p?.limit));
    let q = sb.from('concedentes').select('*', { count: 'exact' }).is('deleted_at', null);

    if (p?.busca) {
      const term = String(p.busca).trim().replace(/[(),%]/g, '');
      if (term) {
        q = q.or(`nome.ilike.%${term}%,responsavel_nome.ilike.%${term}%,cidade.ilike.%${term}%,cnpj.ilike.%${term}%`);
      }
    }
    if (p?.esfera) q = q.eq('esfera', String(p.esfera));

    const { data, count, error } = await q.order('nome', { ascending: true }).range(from, to);
    if (error) throw error;

    return {
      data: (data ?? []).map(mapConcedente),
      total: count ?? 0,
      page,
      limit,
    };
  },

  async getObjetosVinculadosResumo(
    concedenteIds: string[]
  ): Promise<Record<string, ObjetoVinculadoResumo[]>> {
    const mapa: Record<string, ObjetoVinculadoResumo[]> = {};
    if (!concedenteIds.length) return mapa;

    const sb = await getSupabase();
    const { data, error } = await sb
      .from('objetos')
      .select('id, nome, status, concedente_id')
      .in('concedente_id', concedenteIds)
      .is('deleted_at', null)
      .order('nome', { ascending: true });

    if (error) throw error;

    for (const obj of data ?? []) {
      if (!obj.concedente_id) continue;
      if (!mapa[obj.concedente_id]) mapa[obj.concedente_id] = [];
      mapa[obj.concedente_id].push({
        id: obj.id,
        nome: obj.nome,
        status: obj.status,
      });
    }

    return mapa;
  },

  async get(id: string): Promise<ConcedenteApi> {
    const sb = await getSupabase();
    const { data, error } = await sb
      .from('concedentes')
      .select('*')
      .eq('id', id)
      .is('deleted_at', null)
      .single();
    if (error) throw error;
    return mapConcedente(data);
  },

  async create(body: Partial<ConcedenteApi>): Promise<ConcedenteApi> {
    const sb = createClient();
    const { data, error } = await sb.from('concedentes').insert(toConcedenteRow(body)).select('*').single();
    if (error) throw error;
    return mapConcedente(data);
  },

  async update(id: string, body: Partial<ConcedenteApi>): Promise<ConcedenteApi> {
    const sb = createClient();
    const patchRow = toConcedenteUpdateRow(body);
    if (Object.keys(patchRow).length === 0) {
      return concedentesApi.get(id);
    }
    const { data, error } = await sb.from('concedentes').update(patchRow).eq('id', id).select('*').single();
    if (error) throw error;
    return mapConcedente(data);
  },

  async remove(id: string): Promise<void> {
    const sb = createClient();
    const { count, error: countErr } = await sb
      .from('objetos')
      .select('id', { count: 'exact', head: true })
      .eq('concedente_id', id)
      .is('deleted_at', null);

    if (countErr) throw countErr;
    if ((count ?? 0) > 0) {
      throw new Error('Não é possível excluir: existem objetos ativos vinculados a este concedente.');
    }

    const { error } = await sb.from('concedentes').update({ deleted_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
  },
};
