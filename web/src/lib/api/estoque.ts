import { createServerClient } from '@supabase/ssr';
import { createClient as createBrowserClient } from '@/lib/supabase/client';
import type { Paginated, QP } from './services';

// ── helpers duplicados (evitar import circular) ──────────────────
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
// ────────────────────────────────────────────────────────────────

export type MaterialApi = {
  id: string;
  nome: string;
  descricao: string | null;
  unidadeMedida: string;
  estoqueMinimo: number;
  fotoUrl: string | null;
  categoria: string;
  ativo: boolean;
  criadoEm: string;
};

export type EstoqueNucleoApi = {
  materialId: string;
  nucleoId: string;
  quantidadeAtual: number;
  localizacao: string | null;
  material?: MaterialApi;
  nucleo?: { identificacao: string };
};

export type MovimentacaoEstoqueApi = {
  id: string;
  materialId: string;
  nucleoId: string;
  tipo: 'entrada' | 'saida' | 'transferencia' | 'perda' | 'dano';
  quantidade: number;
  quantidadeAnterior: number;
  quantidadePosterior: number;
  responsavelId: string;
  beneficiarioId: string | null;
  destinoNucleoId: string | null;
  motivo: string | null;
  observacoes: string | null;
  termoAssinado: boolean;
  fotoComprovanteUrl: string | null;
  dataMovimentacao: string;
  criadoEm: string;
  material?: { nome: string; unidadeMedida: string };
  nucleo?: { identificacao: string };
  destinoNucleo?: { identificacao: string };
  responsavel?: { nome: string };
};

export type TermoEntregaApi = {
  id: string;
  movimentacaoId: string;
  recebedorTipo: 'funcionario' | 'beneficiario';
  recebedorId: string;
  recebedorNome?: string;
  entregadorId: string;
  dataEntrega: string;
  dataDevolucaoPrev: string | null;
  dataDevolucaoReal: string | null;
  status: 'pendente' | 'entregue' | 'devolvido' | 'atrasado';
  assinaturaUrl: string | null;
  observacoes: string | null;
  criadoEm: string;
  entregador?: { nome: string };
  movimentacao?: {
    nucleoId: string;
    quantidade: number;
    tipo: string;
    material?: { nome: string; unidadeMedida: string };
    nucleo?: { identificacao: string };
  };
};

function mapMaterial(r: any): MaterialApi {
  return {
    id: r.id, nome: r.nome, descricao: r.descricao ?? null,
    unidadeMedida: r.unidade_medida, estoqueMinimo: r.estoque_minimo,
    fotoUrl: r.foto_url ?? null, categoria: r.categoria, ativo: r.ativo, criadoEm: r.created_at,
  };
}
function toMaterialRow(b: Record<string, unknown>) {
  return {
    nome: b.nome as string,
    descricao: (b.descricao as string | null) ?? null,
    unidade_medida: b.unidadeMedida as string,
    estoque_minimo: (b.estoqueMinimo as number) ?? 0,
    foto_url: (b.fotoUrl as string | null) ?? null,
    categoria: b.categoria as string,
    ativo: (b.ativo as boolean) ?? true,
  };
}
function mapMovimentacao(r: any): MovimentacaoEstoqueApi {
  const matRaw = r.material || r.materiais;
  const origRaw = r.nucleo_origem || r.nucleos;
  const destRaw = r.nucleo_destino;
  const respRaw = r.responsavel || r.funcionarios;
  return {
    id: r.id,
    materialId: r.material_id,
    nucleoId: r.nucleo_id,
    tipo: r.tipo,
    quantidade: r.quantidade,
    quantidadeAnterior: r.quantidade_anterior,
    quantidadePosterior: r.quantidade_posterior,
    responsavelId: r.responsavel_id,
    beneficiarioId: r.beneficiario_id ?? null,
    destinoNucleoId: r.destino_nucleo_id ?? null,
    motivo: r.motivo ?? null,
    observacoes: r.observacoes ?? null,
    termoAssinado: r.termo_assinado,
    fotoComprovanteUrl: r.foto_comprovante_url ?? null,
    dataMovimentacao: r.data_movimentacao,
    criadoEm: r.created_at,
    material: matRaw ? { nome: matRaw.nome, unidadeMedida: matRaw.unidade_medida } : undefined,
    nucleo: origRaw ? { identificacao: origRaw.identificacao } : undefined,
    destinoNucleo: destRaw ? { identificacao: destRaw.identificacao } : undefined,
    responsavel: respRaw ? { nome: respRaw.nome_completo ?? respRaw.nome } : undefined,
  };
}
function mapTermoEntrega(r: any): TermoEntregaApi {
  const movRaw = r.movimentacao;
  const matRaw = movRaw?.material || movRaw?.materiais;
  const nucRaw = movRaw?.nucleo || movRaw?.nucleos;
  const entRaw = r.entregador || r.funcionarios;
  return {
    id: r.id,
    movimentacaoId: r.movimentacao_id,
    recebedorTipo: r.recebedor_tipo,
    recebedorId: r.recebedor_id,
    entregadorId: r.entregador_id,
    dataEntrega: r.data_entrega,
    dataDevolucaoPrev: r.data_devolucao_prev ?? null,
    dataDevolucaoReal: r.data_devolucao_real ?? null,
    status: r.status,
    assinaturaUrl: r.assinatura_url ?? null,
    observacoes: r.observacoes ?? null,
    criadoEm: r.created_at,
    entregador: entRaw ? { nome: entRaw.nome_completo ?? entRaw.nome } : undefined,
    movimentacao: movRaw
      ? {
          nucleoId: movRaw.nucleo_id,
          quantidade: movRaw.quantidade,
          tipo: movRaw.tipo,
          material: matRaw
            ? { nome: matRaw.nome, unidadeMedida: matRaw.unidade_medida }
            : undefined,
          nucleo: nucRaw ? { identificacao: nucRaw.identificacao } : undefined,
        }
      : undefined,
  };
}

function resolverNucleoIdsEstoque(p?: QP): { ids: string[] | null; vazio: boolean } {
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

const ESTOQUE_NUCLEO_SELECT =
  '*, materiais!estoque_nucleos_material_id_fkey!inner(*), nucleos!estoque_nucleos_nucleo_id_fkey(identificacao)';

const MOVIMENTACAO_SELECT =
  '*, materiais!movimentacoes_estoque_material_id_fkey(nome, unidade_medida), nucleo_origem:nucleos!movimentacoes_estoque_nucleo_id_fkey(identificacao), nucleo_destino:nucleos!movimentacoes_estoque_destino_nucleo_id_fkey(identificacao), funcionarios!movimentacoes_estoque_responsavel_id_fkey(nome_completo)';

function aplicarFiltrosMateriais(q: any, p?: QP, incluirAtivo = true) {
  let query = q.is('deleted_at', null);
  if (p?.busca) {
    const term = String(p.busca).trim().replace(/[(),%]/g, '');
    if (term) query = query.or(`nome.ilike.%${term}%,descricao.ilike.%${term}%`);
  }
  if (p?.categoria) query = query.eq('categoria', p.categoria as string);
  if (incluirAtivo && bool(p?.ativo) !== undefined) {
    query = query.eq('ativo', bool(p?.ativo)!);
  }
  return query;
}

export const materiaisApi = {
  async list(p?: QP): Promise<Paginated<MaterialApi>> {
    const sb = await getSupabase();
    const { page, limit, from, to } = paginar(num(p?.page), num(p?.limit));
    const q = aplicarFiltrosMateriais(
      (sb as any).from('materiais').select('*', { count: 'exact' }),
      p,
      true,
    );
    const { data, count, error } = await q.order('nome', { ascending: true }).range(from, to);
    if (error) throw error;
    return { data: (data ?? []).map(mapMaterial), total: count ?? 0, page, limit };
  },
  async resumo(p?: QP): Promise<{ total: number; ativos: number; inativos: number }> {
    const sb = await getSupabase();
    const baseTotal = aplicarFiltrosMateriais(
      (sb as any).from('materiais').select('id', { count: 'exact', head: true }),
      p,
      false,
    );
    const baseAtivos = aplicarFiltrosMateriais(
      (sb as any).from('materiais').select('id', { count: 'exact', head: true }),
      p,
      false,
    ).eq('ativo', true);
    const baseInativos = aplicarFiltrosMateriais(
      (sb as any).from('materiais').select('id', { count: 'exact', head: true }),
      p,
      false,
    ).eq('ativo', false);

    const [resTotal, resAtivos, resInativos] = await Promise.all([
      baseTotal,
      baseAtivos,
      baseInativos,
    ]);
    if (resTotal.error) throw resTotal.error;
    if (resAtivos.error) throw resAtivos.error;
    if (resInativos.error) throw resInativos.error;
    return {
      total: resTotal.count ?? 0,
      ativos: resAtivos.count ?? 0,
      inativos: resInativos.count ?? 0,
    };
  },
  async get(id: string): Promise<MaterialApi> {
    const sb = await getSupabase();
    const { data, error } = await (sb as any).from('materiais').select('*').eq('id', id).is('deleted_at', null).single();
    if (error) throw error;
    return mapMaterial(data);
  },
  async create(body: Record<string, unknown>): Promise<MaterialApi> {
    const sb = createClient();
    const { data, error } = await (sb as any).from('materiais').insert(toMaterialRow(body)).select('*').single();
    if (error) throw error;
    return mapMaterial(data);
  },
  async update(id: string, body: Record<string, unknown>): Promise<MaterialApi> {
    const sb = createClient();
    const { data, error } = await (sb as any).from('materiais').update(toMaterialRow(body)).eq('id', id).is('deleted_at', null).select('*').single();
    if (error) throw error;
    return mapMaterial(data);
  },
  async remove(id: string): Promise<void> {
    const sb = createClient();
    const [movRes, estoqueRes] = await Promise.all([
      (sb as any)
        .from('movimentacoes_estoque')
        .select('id', { count: 'exact', head: true })
        .eq('material_id', id),
      (sb as any)
        .from('estoque_nucleos')
        .select('nucleo_id', { count: 'exact', head: true })
        .eq('material_id', id)
        .gt('quantidade_atual', 0),
    ]);
    if (movRes.error) throw movRes.error;
    if (estoqueRes.error) throw estoqueRes.error;
    if ((movRes.count ?? 0) > 0 || (estoqueRes.count ?? 0) > 0) {
      throw new Error(
        'Não é possível excluir material com saldo em núcleo ou movimentações registradas. Marque-o como inativo em Editar.',
      );
    }

    const { error } = await (sb as any).from('materiais').update({ deleted_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
  },
  async uploadFoto(file: File): Promise<string> {
    const sb = createClient();
    const ext = file.name.split('.').pop() ?? 'jpg';
    const path = `materiais/${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;
    const { data, error } = await (sb as any).storage.from('supervisao-fotos').upload(path, file, { upsert: true, contentType: file.type });
    if (error) throw error;
    return (sb as any).storage.from('supervisao-fotos').getPublicUrl(data.path).data.publicUrl;
  },
};

function mapEstoqueNucleo(r: any): EstoqueNucleoApi {
  return {
    materialId: r.material_id,
    nucleoId: r.nucleo_id,
    quantidadeAtual: r.quantidade_atual,
    localizacao: r.localizacao ?? null,
    material: r.materiais ? mapMaterial(r.materiais) : undefined,
    nucleo: r.nucleos ? { identificacao: r.nucleos.identificacao } : undefined,
  };
}

export const estoqueNucleosApi = {
  async list(p?: {
    nucleoId?: string;
    nucleoIds?: string[];
    ativo?: boolean;
  }): Promise<EstoqueNucleoApi[]> {
    const nucleosFiltro = resolverNucleoIdsEstoque(p);
    if (nucleosFiltro.vazio) return [];

    const sb = await getSupabase();
    let q = (sb as any)
      .from('estoque_nucleos')
      .select(ESTOQUE_NUCLEO_SELECT)
      .is('materiais.deleted_at', null);
    if (p?.ativo !== undefined) {
      q = q.eq('materiais.ativo', p.ativo);
    }
    if (nucleosFiltro.ids && nucleosFiltro.ids.length > 0) {
      q = q.in('nucleo_id', nucleosFiltro.ids);
    }
    const { data, error } = await q.order('updated_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(mapEstoqueNucleo);
  },
  async listByNucleo(nucleoId: string): Promise<EstoqueNucleoApi[]> {
    return estoqueNucleosApi.list({ nucleoId });
  },
  async listAlertas(p?: { nucleoId?: string; nucleoIds?: string[] }): Promise<EstoqueNucleoApi[]> {
    const todos = await estoqueNucleosApi.list({ ...p, ativo: true });
    return todos.filter((e) => e.material && e.quantidadeAtual < e.material.estoqueMinimo);
  },
};

function aplicarFiltrosMovimentacoes(
  q: any,
  p: QP | undefined,
  nucleosIds: string[] | null,
  incluirTipo = true,
) {
  let query = q;
  if (nucleosIds && nucleosIds.length > 0) {
    const lista = nucleosIds.join(',');
    query = query.or(`nucleo_id.in.(${lista}),destino_nucleo_id.in.(${lista})`);
  }
  if (p?.materialId) query = query.eq('material_id', p.materialId as string);
  if (incluirTipo && p?.tipo) query = query.eq('tipo', p.tipo as string);
  if (p?.dataInicio) {
    const raw = String(p.dataInicio).trim();
    const inicio = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00:00-03:00` : raw;
    query = query.gte('data_movimentacao', inicio);
  }
  if (p?.dataFim) {
    const raw = String(p.dataFim).trim();
    const fim = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T23:59:59.999-03:00` : raw;
    query = query.lte('data_movimentacao', fim);
  }
  if (p?.busca) {
    const term = String(p.busca).trim().replace(/[(),%]/g, '');
    if (term) query = query.or(`motivo.ilike.%${term}%,observacoes.ilike.%${term}%`);
  }
  return query;
}

export const movimentacoesEstoqueApi = {
  async list(p?: QP): Promise<Paginated<MovimentacaoEstoqueApi>> {
    const sb = await getSupabase();
    const { page, limit, from, to } = paginar(num(p?.page), num(p?.limit));
    const nucleosFiltro = resolverNucleoIdsEstoque(p);
    if (nucleosFiltro.vazio) {
      return { data: [], total: 0, page, limit };
    }

    const q = aplicarFiltrosMovimentacoes(
      (sb as any).from('movimentacoes_estoque').select(MOVIMENTACAO_SELECT, { count: 'exact' }),
      p,
      nucleosFiltro.ids,
      true,
    );
    const { data, count, error } = await q.order('data_movimentacao', { ascending: false }).range(from, to);
    if (error) throw error;
    return { data: (data ?? []).map(mapMovimentacao), total: count ?? 0, page, limit };
  },
  async resumo(p?: QP): Promise<{
    total: number;
    entradas: number;
    saidasBaixas: number;
    transferencias: number;
  }> {
    const nucleosFiltro = resolverNucleoIdsEstoque(p);
    if (nucleosFiltro.vazio) {
      return { total: 0, entradas: 0, saidasBaixas: 0, transferencias: 0 };
    }

    const sb = await getSupabase();
    const base = (extra?: (q: any) => any) => {
      const q = aplicarFiltrosMovimentacoes(
        (sb as any).from('movimentacoes_estoque').select('id', { count: 'exact', head: true }),
        p,
        nucleosFiltro.ids,
        false,
      );
      return extra ? extra(q) : q;
    };

    const [resTotal, resEntradas, resSaidas, resTransf] = await Promise.all([
      base(),
      base((q) => q.eq('tipo', 'entrada')),
      base((q) => q.in('tipo', ['saida', 'perda', 'dano'])),
      base((q) => q.eq('tipo', 'transferencia')),
    ]);
    if (resTotal.error) throw resTotal.error;
    if (resEntradas.error) throw resEntradas.error;
    if (resSaidas.error) throw resSaidas.error;
    if (resTransf.error) throw resTransf.error;
    return {
      total: resTotal.count ?? 0,
      entradas: resEntradas.count ?? 0,
      saidasBaixas: resSaidas.count ?? 0,
      transferencias: resTransf.count ?? 0,
    };
  },
  async create(body: Record<string, unknown>): Promise<MovimentacaoEstoqueApi> {
    const sb = createClient();
    const { data, error } = await (sb as any).from('movimentacoes_estoque').insert({
      material_id: body.materialId as string, nucleo_id: body.nucleoId as string,
      tipo: body.tipo as string, quantidade: body.quantidade as number,
      responsavel_id: body.responsavelId as string,
      beneficiario_id: (body.beneficiarioId as string | null) ?? null,
      destino_nucleo_id: (body.destinoNucleoId as string | null) ?? null,
      motivo: (body.motivo as string | null) ?? null,
      observacoes: (body.observacoes as string | null) ?? null,
      foto_comprovante_url: (body.fotoComprovanteUrl as string | null) ?? null,
      data_movimentacao: (body.dataMovimentacao as string) ?? new Date().toISOString(),
    }).select(MOVIMENTACAO_SELECT).single();
    if (error) throw error;
    return mapMovimentacao(data);
  },
};

const TERMO_ENTREGA_SELECT_FIELDS =
  '*, movimentacao:movimentacoes_estoque!termos_entrega_movimentacao_id_fkey(id, nucleo_id, quantidade, tipo, material:materiais!movimentacoes_estoque_material_id_fkey(nome, unidade_medida), nucleo:nucleos!movimentacoes_estoque_nucleo_id_fkey(identificacao)), entregador:funcionarios!termos_entrega_entregador_id_fkey(nome_completo)';

const TERMO_ENTREGA_SELECT_INNER =
  '*, movimentacao:movimentacoes_estoque!termos_entrega_movimentacao_id_fkey!inner(id, nucleo_id, quantidade, tipo, material:materiais!movimentacoes_estoque_material_id_fkey(nome, unidade_medida), nucleo:nucleos!movimentacoes_estoque_nucleo_id_fkey(identificacao)), entregador:funcionarios!termos_entrega_entregador_id_fkey(nome_completo)';

async function enriquecerRecebedoresTermos(
  sb: any,
  itens: TermoEntregaApi[],
): Promise<TermoEntregaApi[]> {
  if (itens.length === 0) return itens;
  const funcIds = Array.from(
    new Set(itens.filter((t) => t.recebedorTipo === 'funcionario').map((t) => t.recebedorId)),
  );
  const benIds = Array.from(
    new Set(itens.filter((t) => t.recebedorTipo === 'beneficiario').map((t) => t.recebedorId)),
  );
  const funcMap = new Map<string, string>();
  const benMap = new Map<string, string>();

  try {
    await Promise.all([
      funcIds.length > 0
        ? sb
            .from('funcionarios')
            .select('id, nome_completo')
            .in('id', funcIds)
            .then(({ data }: { data?: Array<{ id: string; nome_completo: string }> }) => {
              for (const row of data ?? []) funcMap.set(row.id, row.nome_completo);
            })
        : Promise.resolve(),
      benIds.length > 0
        ? sb
            .from('beneficiarios')
            .select('id, nome_completo, nome_social')
            .in('id', benIds)
            .then(
              ({
                data,
              }: {
                data?: Array<{ id: string; nome_completo: string; nome_social?: string | null }>;
              }) => {
                for (const row of data ?? []) {
                  benMap.set(row.id, row.nome_social || row.nome_completo);
                }
              },
            )
        : Promise.resolve(),
    ]);
  } catch {
    // Fallback silencioso se o perfil não puder ler funcionários/beneficiários diretamente
  }

  return itens.map((t) => {
    const nome =
      t.recebedorTipo === 'funcionario'
        ? funcMap.get(t.recebedorId)
        : benMap.get(t.recebedorId);
    return nome ? { ...t, recebedorNome: nome } : t;
  });
}

async function resolverBuscaIdsTermos(sb: any, busca?: unknown): Promise<{
  term: string;
  funcIds: string[];
  benIds: string[];
} | null> {
  if (!busca) return null;
  const term = String(busca).trim().replace(/[(),%]/g, '');
  if (!term) return null;
  const funcIds: string[] = [];
  const benIds: string[] = [];
  try {
    const [fRes, bRes] = await Promise.all([
      sb.from('funcionarios').select('id').ilike('nome_completo', `%${term}%`).limit(50),
      sb
        .from('beneficiarios')
        .select('id')
        .or(`nome_completo.ilike.%${term}%,nome_social.ilike.%${term}%`)
        .limit(50),
    ]);
    for (const r of fRes.data ?? []) funcIds.push(r.id);
    for (const r of bRes.data ?? []) benIds.push(r.id);
  } catch {
    // Busca apenas em observações se não puder consultar pessoas
  }
  return { term, funcIds, benIds };
}

function aplicarFiltrosTermos(
  q: any,
  p: QP | undefined,
  nucleosIds: string[] | null,
  buscaInfo: { term: string; funcIds: string[]; benIds: string[] } | null,
  incluirStatus = true,
) {
  let query = q;
  if (nucleosIds && nucleosIds.length > 0) {
    query = query.in('movimentacao.nucleo_id', nucleosIds);
  }
  if (incluirStatus && p?.status) query = query.eq('status', p.status as string);
  if (p?.recebedorTipo) query = query.eq('recebedor_tipo', p.recebedorTipo as string);
  if (p?.recebedorId) query = query.eq('recebedor_id', p.recebedorId as string);
  if (p?.dataInicio) {
    const raw = String(p.dataInicio).trim();
    const inicio = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00:00-03:00` : raw;
    query = query.gte('data_entrega', inicio);
  }
  if (p?.dataFim) {
    const raw = String(p.dataFim).trim();
    const fim = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T23:59:59.999-03:00` : raw;
    query = query.lte('data_entrega', fim);
  }
  if (buscaInfo) {
    const conds = [`observacoes.ilike.%${buscaInfo.term}%`];
    const pessoasIds = Array.from(new Set([...buscaInfo.funcIds, ...buscaInfo.benIds]));
    if (pessoasIds.length > 0) {
      const lista = pessoasIds.join(',');
      conds.push(`recebedor_id.in.(${lista})`);
    }
    if (buscaInfo.funcIds.length > 0) {
      conds.push(`entregador_id.in.(${buscaInfo.funcIds.join(',')})`);
    }
    query = query.or(conds.join(','));
  }
  return query;
}

export const termosEntregaApi = {
  async list(p?: QP): Promise<Paginated<TermoEntregaApi>> {
    const sb = await getSupabase();
    const { page, limit, from, to } = paginar(num(p?.page), num(p?.limit));
    const nucleosFiltro = resolverNucleoIdsEstoque(p);
    if (nucleosFiltro.vazio) {
      return { data: [], total: 0, page, limit };
    }

    const comNucleos = Boolean(nucleosFiltro.ids && nucleosFiltro.ids.length > 0);
    const selectStr = comNucleos ? TERMO_ENTREGA_SELECT_INNER : TERMO_ENTREGA_SELECT_FIELDS;
    const buscaInfo = await resolverBuscaIdsTermos(sb, p?.busca);

    const q = aplicarFiltrosTermos(
      (sb as any).from('termos_entrega').select(selectStr, { count: 'exact' }),
      p,
      nucleosFiltro.ids,
      buscaInfo,
      true,
    );
    const { data, count, error } = await q.order('data_entrega', { ascending: false }).range(from, to);
    if (error) throw error;
    const mapeados = (data ?? []).map(mapTermoEntrega);
    const enriquecidos = await enriquecerRecebedoresTermos(sb, mapeados);
    return { data: enriquecidos, total: count ?? 0, page, limit };
  },
  async resumo(p?: QP): Promise<{
    total: number;
    abertos: number;
    atrasados: number;
    devolvidos: number;
  }> {
    const nucleosFiltro = resolverNucleoIdsEstoque(p);
    if (nucleosFiltro.vazio) {
      return { total: 0, abertos: 0, atrasados: 0, devolvidos: 0 };
    }

    const sb = await getSupabase();
    const comNucleos = Boolean(nucleosFiltro.ids && nucleosFiltro.ids.length > 0);
    const selectStr = comNucleos
      ? 'id, movimentacao:movimentacoes_estoque!termos_entrega_movimentacao_id_fkey!inner(nucleo_id)'
      : 'id';
    const buscaInfo = await resolverBuscaIdsTermos(sb, p?.busca);

    const base = (extra?: (q: any) => any) => {
      const q = aplicarFiltrosTermos(
        (sb as any).from('termos_entrega').select(selectStr, { count: 'exact', head: true }),
        p,
        nucleosFiltro.ids,
        buscaInfo,
        false,
      );
      return extra ? extra(q) : q;
    };

    const [resTotal, resAbertos, resAtrasados, resDevolvidos] = await Promise.all([
      base(),
      base((q) => q.in('status', ['pendente', 'entregue'])),
      base((q) => q.eq('status', 'atrasado')),
      base((q) => q.eq('status', 'devolvido')),
    ]);
    if (resTotal.error) throw resTotal.error;
    if (resAbertos.error) throw resAbertos.error;
    if (resAtrasados.error) throw resAtrasados.error;
    if (resDevolvidos.error) throw resDevolvidos.error;
    return {
      total: resTotal.count ?? 0,
      abertos: resAbertos.count ?? 0,
      atrasados: resAtrasados.count ?? 0,
      devolvidos: resDevolvidos.count ?? 0,
    };
  },
  async get(id: string): Promise<TermoEntregaApi> {
    const sb = await getSupabase();
    const { data, error } = await (sb as any)
      .from('termos_entrega')
      .select(TERMO_ENTREGA_SELECT_FIELDS)
      .eq('id', id)
      .single();
    if (error) throw error;
    const [enriquecido] = await enriquecerRecebedoresTermos(sb, [mapTermoEntrega(data)]);
    return enriquecido;
  },
  async create(body: Record<string, unknown>): Promise<TermoEntregaApi> {
    const sb = createClient();
    const { data, error } = await (sb as any).from('termos_entrega').insert({
      movimentacao_id: body.movimentacaoId as string,
      recebedor_tipo: body.recebedorTipo as string, recebedor_id: body.recebedorId as string,
      entregador_id: body.entregadorId as string,
      data_entrega: (body.dataEntrega as string) ?? new Date().toISOString(),
      data_devolucao_prev: (body.dataDevolucaoPrev as string | null) ?? null,
      assinatura_url: (body.assinaturaUrl as string | null) ?? null,
      observacoes: (body.observacoes as string | null) ?? null, status: 'pendente',
    }).select(TERMO_ENTREGA_SELECT_FIELDS).single();
    if (error) throw error;
    const [enriquecido] = await enriquecerRecebedoresTermos(sb, [mapTermoEntrega(data)]);
    return enriquecido;
  },
  async devolver(id: string, assinaturaUrl?: string): Promise<TermoEntregaApi> {
    const sb = createClient();
    const patch: Record<string, unknown> = {
      status: 'devolvido',
      data_devolucao_real: new Date().toISOString(),
    };
    if (assinaturaUrl !== undefined) {
      patch.assinatura_url = assinaturaUrl || null;
    }
    const { data, error } = await (sb as any)
      .from('termos_entrega')
      .update(patch)
      .eq('id', id)
      .select(TERMO_ENTREGA_SELECT_FIELDS)
      .single();
    if (error) throw error;
    const [enriquecido] = await enriquecerRecebedoresTermos(sb, [mapTermoEntrega(data)]);
    return enriquecido;
  },
};
