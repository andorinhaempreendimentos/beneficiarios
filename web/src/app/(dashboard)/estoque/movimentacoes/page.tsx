"use client";

import { useState, useCallback, useEffect, useMemo } from "react";
import {
  AlertCircle,
  ArrowDownCircle,
  ArrowRightLeft,
  ArrowUpCircle,
  Download,
  Repeat,
  RotateCcw,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useLocationFilter } from "@/components/providers/LocationFilterProvider";
import { useToast } from "@/components/providers/ToastProvider";
import {
  Badge,
  Button,
  Card,
  Field,
  FilterBar,
  Input,
  LinkButton,
  PageHeader,
  Pagination,
  Select,
  StatCard,
} from "@/components/ui";
import { useQuery } from "@/lib/hooks/useQuery";
import { createClient } from "@/lib/supabase/client";
import { coordenadoresApi } from "@/lib/api/coordenadores";
import {
  materiaisApi,
  movimentacoesEstoqueApi,
  nucleosApi,
  type MaterialApi,
  type MovimentacaoEstoqueApi,
  type NucleoApi,
  type Paginated,
} from "@/lib/api/services";
import { baixarCsv, formatarData, getMensagemErro } from "@/lib/utils";

const PER_PAGE = 20;
const EMPTY = {
  busca: "",
  nucleoId: "",
  materialId: "",
  tipo: "",
  dataInicio: "",
  dataFim: "",
};

const tipoLabel: Record<string, string> = {
  entrada: "Entrada",
  saida: "Saída",
  transferencia: "Transferência",
  perda: "Perda",
  dano: "Dano",
};

const tipoTone: Record<string, "green" | "red" | "sky" | "amber" | "zinc"> = {
  entrada: "green",
  saida: "red",
  transferencia: "sky",
  perda: "amber",
  dano: "zinc",
};

type PermissoesMov = { listar: boolean; criar: boolean };
const PERMISSOES_VAZIAS: PermissoesMov = { listar: false, criar: false };

type ResumoMov = {
  total: number;
  entradas: number;
  saidasBaixas: number;
  transferencias: number;
};
const RESUMO_VAZIO: ResumoMov = {
  total: 0,
  entradas: 0,
  saidasBaixas: 0,
  transferencias: 0,
};

async function comMensagemErro<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    throw new Error(getMensagemErro(err));
  }
}

function nucleoBateFiltroGlobal(
  n: NucleoApi,
  filtros: {
    objetoId: string;
    estado: string;
    cidade: string;
    organizacaoId: string;
    nucleoIdGlobal: string;
  },
): boolean {
  const objId = n.organizacao?.objetoId;
  const uf = n.estado || n.organizacao?.estado;
  const cid = n.cidade || n.organizacao?.cidade;
  if (filtros.objetoId !== "Todos" && objId !== filtros.objetoId) return false;
  if (filtros.estado !== "Todos" && uf !== filtros.estado) return false;
  if (filtros.cidade !== "Todas" && cid !== filtros.cidade) return false;
  if (filtros.organizacaoId !== "Todas" && n.organizacaoId !== filtros.organizacaoId) return false;
  if (filtros.nucleoIdGlobal !== "Todos" && n.id !== filtros.nucleoIdGlobal) return false;
  return true;
}

export default function MovimentacoesPage() {
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const isCoordenador = Boolean(user?.isCoordenador);

  const {
    objetoId,
    estado,
    cidade,
    organizacaoId,
    nucleoId: filtroNucleoGlobal,
  } = useLocationFilter();

  const [filtros, setFiltros] = useState(EMPTY);
  const [ativos, setAtivos] = useState(EMPTY);
  const [pagina, setPagina] = useState(1);
  const [exportando, setExportando] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPagina(1);
      setAtivos(filtros);
    }, 300);
    return () => clearTimeout(timer);
  }, [filtros]);

  const {
    data: permissoesData,
    loading: loadingPermissoes,
    error: erroPermissoes,
    refetch: refetchPermissoes,
  } = useQuery<PermissoesMov>(
    async () => {
      if (authLoading || !userId) return PERMISSOES_VAZIAS;
      const sb = createClient();
      const [resListar, resCriar] = await Promise.all([
        sb.rpc("has_permissao", { p_modulo: "movimentacoes", p_acao: "listar" }),
        sb.rpc("has_permissao", { p_modulo: "movimentacoes", p_acao: "criar" }),
      ]);
      const erroRpc = [resListar.error, resCriar.error].find(Boolean);
      if (erroRpc) throw new Error(getMensagemErro(erroRpc));
      return {
        listar: Boolean(resListar.data),
        criar: Boolean(resCriar.data),
      };
    },
    [authLoading, userId],
  );

  const perms = permissoesData ?? PERMISSOES_VAZIAS;
  const podeListar = !authLoading && !loadingPermissoes && perms.listar;
  const podeCriar = podeListar && perms.criar;

  const {
    data: nucleosBase,
    loading: loadingNucleos,
    error: erroNucleos,
    refetch: refetchNucleos,
  } = useQuery<NucleoApi[]>(
    async () => {
      if (!podeListar) return [];
      return comMensagemErro(async () => {
        if (isCoordenador) return coordenadoresApi.getMeusNucleos();
        const res = await nucleosApi.list({ limit: 500 });
        return res.data;
      });
    },
    [podeListar, isCoordenador, userId],
  );

  const {
    data: materiaisData,
    error: erroMateriais,
    refetch: refetchMateriais,
  } = useQuery<Paginated<MaterialApi>>(
    () => {
      if (!podeListar) return Promise.resolve({ data: [], total: 0, page: 1, limit: 500 });
      return comMensagemErro(() => materiaisApi.list({ limit: 500 }));
    },
    [podeListar],
  );

  const temFiltroGlobal =
    objetoId !== "Todos" ||
    estado !== "Todos" ||
    cidade !== "Todas" ||
    organizacaoId !== "Todas" ||
    filtroNucleoGlobal !== "Todos";

  const prontoParaBuscar = podeListar && !loadingNucleos && !erroNucleos;

  const nucleosEscopo = useMemo<NucleoApi[]>(() => {
    if (!prontoParaBuscar) return [];
    return (nucleosBase ?? [])
      .filter((n) =>
        nucleoBateFiltroGlobal(n, {
          objetoId,
          estado,
          cidade,
          organizacaoId,
          nucleoIdGlobal: filtroNucleoGlobal,
        }),
      )
      .slice()
      .sort((a, b) => (a.identificacao || "").localeCompare(b.identificacao || "", "pt-BR"));
  }, [
    prontoParaBuscar,
    nucleosBase,
    objetoId,
    estado,
    cidade,
    organizacaoId,
    filtroNucleoGlobal,
  ]);

  const nucleoIdsEfetivos = useMemo<string[] | undefined>(() => {
    if (!prontoParaBuscar) return undefined;
    const permitidosIds = nucleosEscopo.map((n) => n.id);
    if (ativos.nucleoId) {
      return permitidosIds.includes(ativos.nucleoId) ? [ativos.nucleoId] : [];
    }
    if (isCoordenador || temFiltroGlobal) {
      return permitidosIds;
    }
    return undefined;
  }, [prontoParaBuscar, nucleosEscopo, ativos.nucleoId, isCoordenador, temFiltroGlobal]);

  const nucleoIdsKey = nucleoIdsEfetivos === undefined ? "*" : nucleoIdsEfetivos.join(",");

  const {
    data: pageData,
    loading: loadingLista,
    error: erroLista,
    refetch: refetchLista,
  } = useQuery<Paginated<MovimentacaoEstoqueApi>>(
    () => {
      if (!prontoParaBuscar) {
        return Promise.resolve({ data: [], total: 0, page: 1, limit: PER_PAGE });
      }
      return comMensagemErro(() =>
        movimentacoesEstoqueApi.list({
          nucleoIds: nucleoIdsEfetivos,
          materialId: ativos.materialId || undefined,
          tipo: ativos.tipo || undefined,
          dataInicio: ativos.dataInicio || undefined,
          dataFim: ativos.dataFim || undefined,
          busca: ativos.busca || undefined,
          page: pagina,
          limit: PER_PAGE,
        }),
      );
    },
    [
      prontoParaBuscar,
      nucleoIdsKey,
      ativos.materialId,
      ativos.tipo,
      ativos.dataInicio,
      ativos.dataFim,
      ativos.busca,
      pagina,
    ],
  );

  const {
    data: resumoData,
    error: erroResumo,
    refetch: refetchResumo,
  } = useQuery<ResumoMov>(
    () => {
      if (!prontoParaBuscar) return Promise.resolve(RESUMO_VAZIO);
      return comMensagemErro(() =>
        movimentacoesEstoqueApi.resumo({
          nucleoIds: nucleoIdsEfetivos,
          materialId: ativos.materialId || undefined,
          dataInicio: ativos.dataInicio || undefined,
          dataFim: ativos.dataFim || undefined,
          busca: ativos.busca || undefined,
        }),
      );
    },
    [
      prontoParaBuscar,
      nucleoIdsKey,
      ativos.materialId,
      ativos.dataInicio,
      ativos.dataFim,
      ativos.busca,
    ],
  );

  const resultado = pageData?.data ?? [];
  const total = pageData?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const materiais = materiaisData?.data ?? [];
  const resumo = resumoData ?? RESUMO_VAZIO;

  const aplicar = useCallback(() => {
    setPagina(1);
    setAtivos(filtros);
  }, [filtros]);

  const limpar = useCallback(() => {
    setFiltros(EMPTY);
    setAtivos(EMPTY);
    setPagina(1);
  }, []);

  const refetchTudo = useCallback(() => {
    if (erroPermissoes) refetchPermissoes();
    if (erroNucleos) refetchNucleos();
    if (erroMateriais) refetchMateriais();
    refetchLista();
    refetchResumo();
  }, [
    erroPermissoes,
    refetchPermissoes,
    erroNucleos,
    refetchNucleos,
    erroMateriais,
    refetchMateriais,
    refetchLista,
    refetchResumo,
  ]);

  const exportarCsv = useCallback(async () => {
    setExportando(true);
    try {
      const todos = await movimentacoesEstoqueApi.list({
        nucleoIds: nucleoIdsEfetivos,
        materialId: ativos.materialId || undefined,
        tipo: ativos.tipo || undefined,
        dataInicio: ativos.dataInicio || undefined,
        dataFim: ativos.dataFim || undefined,
        busca: ativos.busca || undefined,
        page: 1,
        limit: 1000,
      });
      if (todos.data.length === 0) {
        toast.info("Nenhuma movimentação para exportar.");
        return;
      }
      baixarCsv(
        "movimentacoes-estoque.csv",
        [
          "Data",
          "Tipo",
          "Material",
          "Núcleo Origem",
          "Núcleo Destino",
          "Quantidade",
          "Unidade",
          "Saldo Anterior",
          "Saldo Posterior",
          "Responsável",
          "Motivo",
          "Observações",
        ],
        todos.data.map((m) => [
          formatarData(m.dataMovimentacao, true),
          tipoLabel[m.tipo] ?? m.tipo,
          m.material?.nome ?? "",
          m.nucleo?.identificacao ?? "",
          m.destinoNucleo?.identificacao ?? "",
          m.quantidade,
          m.material?.unidadeMedida ?? "",
          m.quantidadeAnterior,
          m.quantidadePosterior,
          m.responsavel?.nome ?? "",
          m.motivo ?? "",
          m.observacoes ?? "",
        ]),
      );
    } catch (err) {
      toast.error(getMensagemErro(err, "Erro ao exportar movimentações."));
    } finally {
      setExportando(false);
    }
  }, [
    nucleoIdsEfetivos,
    ativos.materialId,
    ativos.tipo,
    ativos.dataInicio,
    ativos.dataFim,
    ativos.busca,
    toast,
  ]);

  const conflitoFiltrosNucleo = Boolean(
    ativos.nucleoId && !nucleosEscopo.some((n) => n.id === ativos.nucleoId),
  );
  const erroAtual =
    erroPermissoes || erroNucleos || erroMateriais || erroLista || erroResumo;
  const loadingDados =
    authLoading || loadingPermissoes || (podeListar && (loadingNucleos || loadingLista));

  if (!authLoading && !loadingPermissoes && !podeListar && !erroPermissoes) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Movimentações de Estoque"
          description="Histórico de entradas, saídas e transferências"
          actions={<LinkButton href="/estoque" variant="secondary">Voltar ao estoque</LinkButton>}
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Seu perfil não possui permissão para visualizar movimentações de estoque.</span>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title="Movimentações de Estoque"
        description="Histórico de entradas, saídas e transferências"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={refetchTudo}
              disabled={loadingDados}
              className="flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Atualizar</span>
            </Button>
            <Button
              variant="secondary"
              onClick={exportarCsv}
              disabled={loadingDados || exportando || Boolean(erroAtual) || total === 0}
              className="flex items-center gap-2 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>{exportando ? "Exportando…" : "Exportar (CSV)"}</span>
            </Button>
            <LinkButton href="/estoque" variant="secondary">
              Voltar ao estoque
            </LinkButton>
            {podeCriar && (
              <LinkButton href="/estoque/movimentacoes/nova">Registrar movimentação</LinkButton>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Movimentações"
          value={loadingDados ? "—" : resumo.total}
          tone="sky"
          icon={ArrowRightLeft}
        />
        <StatCard
          label="Entradas"
          value={loadingDados ? "—" : resumo.entradas}
          tone="green"
          icon={ArrowDownCircle}
        />
        <StatCard
          label="Saídas e baixas"
          value={loadingDados ? "—" : resumo.saidasBaixas}
          tone="red"
          icon={ArrowUpCircle}
        />
        <StatCard
          label="Transferências"
          value={loadingDados ? "—" : resumo.transferencias}
          tone="zinc"
          icon={Repeat}
        />
      </div>

      <FilterBar
        gridClassName="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
        onFilter={aplicar}
        onClear={limpar}
      >
        <Field label="Busca">
          <Input
            placeholder="Motivo ou observação"
            value={filtros.busca}
            onChange={(e) => setFiltros((f) => ({ ...f, busca: e.target.value }))}
          />
        </Field>
        <Field label="Núcleo">
          <Select
            value={filtros.nucleoId}
            onChange={(e) => setFiltros((f) => ({ ...f, nucleoId: e.target.value }))}
          >
            <option value="">Todos ({nucleosEscopo.length})</option>
            {nucleosEscopo.map((n) => (
              <option key={n.id} value={n.id}>
                {n.identificacao}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Material">
          <Select
            value={filtros.materialId}
            onChange={(e) => setFiltros((f) => ({ ...f, materialId: e.target.value }))}
          >
            <option value="">Todos</option>
            {materiais.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Tipo">
          <Select
            value={filtros.tipo}
            onChange={(e) => setFiltros((f) => ({ ...f, tipo: e.target.value }))}
          >
            <option value="">Todos</option>
            {Object.entries(tipoLabel).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Data inicial">
          <Input
            type="date"
            value={filtros.dataInicio}
            onChange={(e) => setFiltros((f) => ({ ...f, dataInicio: e.target.value }))}
          />
        </Field>
        <Field label="Data final">
          <Input
            type="date"
            value={filtros.dataFim}
            onChange={(e) => setFiltros((f) => ({ ...f, dataFim: e.target.value }))}
          />
        </Field>
      </FilterBar>

      <Card>
        {erroAtual && (
          <div className="m-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Erro ao carregar movimentações: {erroAtual}</span>
            </div>
            <Button
              variant="secondary"
              onClick={refetchTudo}
              className="flex items-center gap-1.5 text-xs cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Tentar novamente</span>
            </Button>
          </div>
        )}

        {loadingDados && (
          <div className="px-5 py-8 text-center text-sm text-zinc-400">Carregando…</div>
        )}

        {!loadingDados && !erroAtual && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs font-medium uppercase tracking-wide text-zinc-500 bg-zinc-50/50">
                  <th className="px-5 py-3">Data</th>
                  <th className="px-5 py-3">Tipo</th>
                  <th className="px-5 py-3">Material</th>
                  <th className="px-5 py-3">Núcleo</th>
                  <th className="px-5 py-3">Qtd</th>
                  <th className="px-5 py-3">Antes → Depois</th>
                  <th className="px-5 py-3">Responsável</th>
                </tr>
              </thead>
              <tbody>
                {resultado.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-8 text-center text-sm text-zinc-400">
                      {conflitoFiltrosNucleo
                        ? "O núcleo selecionado não pertence ao filtro de localização ou vínculo ativo."
                        : "Nenhuma movimentação encontrada."}
                    </td>
                  </tr>
                ) : (
                  resultado.map((m) => {
                    const detalheTexto = m.motivo || m.observacoes;
                    return (
                      <tr
                        key={m.id}
                        className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50"
                      >
                        <td className="px-5 py-3 text-zinc-600 whitespace-nowrap">
                          {formatarData(m.dataMovimentacao, true)}
                        </td>
                        <td className="px-5 py-3">
                          <Badge tone={tipoTone[m.tipo] ?? "zinc"}>
                            {tipoLabel[m.tipo] ?? m.tipo}
                          </Badge>
                        </td>
                        <td className="px-5 py-3">
                          <span className="font-medium text-zinc-800">
                            {m.material?.nome ?? "—"}
                          </span>
                          {detalheTexto && (
                            <p className="text-xs text-zinc-400 truncate max-w-xs">
                              {detalheTexto}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-3 text-zinc-600">
                          {m.tipo === "transferencia" && m.destinoNucleo?.identificacao ? (
                            <span>
                              {m.nucleo?.identificacao ?? "—"} → {m.destinoNucleo.identificacao}
                            </span>
                          ) : (
                            m.nucleo?.identificacao ?? "—"
                          )}
                        </td>
                        <td className="px-5 py-3 font-semibold text-zinc-800 whitespace-nowrap">
                          {m.quantidade}
                          {m.material?.unidadeMedida && (
                            <span className="text-xs font-normal text-zinc-400 ml-1">
                              {m.material.unidadeMedida}
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-xs text-zinc-500 whitespace-nowrap">
                          {m.quantidadeAnterior} →{" "}
                          <strong className="text-zinc-700">{m.quantidadePosterior}</strong>
                        </td>
                        <td className="px-5 py-3 text-zinc-600">
                          {m.responsavel?.nome ?? "—"}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          currentPage={pagina}
          totalPages={totalPages}
          totalItems={total}
          itemsPerPage={PER_PAGE}
          onPageChange={setPagina}
        />
      </Card>
    </div>
  );
}
