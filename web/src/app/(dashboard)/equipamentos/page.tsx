"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Package,
  RotateCcw,
  Trash2,
  Wrench,
  AlertTriangle,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useLocationFilter } from "@/components/providers/LocationFilterProvider";
import { useToast } from "@/components/providers/ToastProvider";
import {
  Badge,
  BulkActionsBar,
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
  ViewToggle,
  type ViewMode,
} from "@/components/ui";
import { useQuery } from "@/lib/hooks/useQuery";
import { createClient } from "@/lib/supabase/client";
import {
  equipamentosApi,
  nucleosApi,
  type EquipamentoApi,
  type NucleoApi,
  type Paginated,
} from "@/lib/api/services";
import {
  CONSERVACAO_OPCOES,
  conservacaoLabel,
  conservacaoTone,
} from "@/lib/status";
import type { ConservacaoEquipamento } from "@/lib/types";
import { baixarCsv, formatarData, getMensagemErro } from "@/lib/utils";

const PER_PAGE = 15;
const EMPTY = { busca: "", categoria: "", conservacao: "", nucleoId: "" };

const CATEGORIAS_EQUIPAMENTO = [
  "Esportivo",
  "Escritório",
  "Informática",
  "Mobiliário",
  "Vestuário",
  "Outros",
];

type ResumoEquipamentos = {
  total: number;
  bonsOtimos: number;
  regulares: number;
  criticos: number;
};

const RESUMO_VAZIO: ResumoEquipamentos = {
  total: 0,
  bonsOtimos: 0,
  regulares: 0,
  criticos: 0,
};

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

export default function EquipamentosPage() {
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();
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
  const [viewMode, setViewMode] = useState<ViewMode>("cards");
  const [rawSelectedIds, setRawSelectedIds] = useState<string[]>([]);
  const [processando, setProcessando] = useState(false);

  const [modalConservacao, setModalConservacao] = useState(false);
  const [novaConservacao, setNovaConservacao] = useState("");
  const [equipamentoExcluir, setEquipamentoExcluir] = useState<EquipamentoApi | null>(null);
  const [excluindo, setExcluindo] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPagina(1);
      setAtivos(filtros);
      setRawSelectedIds([]);
    }, 300);
    return () => clearTimeout(timer);
  }, [filtros]);

  const {
    data: permissoesData,
    loading: loadingPermissoes,
    error: erroPermissoes,
  } = useQuery<{
    visualizar: boolean;
    criar: boolean;
    editar: boolean;
    excluir: boolean;
  }>(
    async () => {
      if (authLoading || !user) {
        return { visualizar: false, criar: false, editar: false, excluir: false };
      }
      const sb = createClient();
      const [resVis, resCriar, resEditar, resExcluir] = await Promise.all([
        sb.rpc("has_permissao", { p_modulo: "equipamentos", p_acao: "visualizar" }),
        sb.rpc("has_permissao", { p_modulo: "equipamentos", p_acao: "criar" }),
        sb.rpc("has_permissao", { p_modulo: "equipamentos", p_acao: "editar" }),
        sb.rpc("has_permissao", { p_modulo: "equipamentos", p_acao: "excluir" }),
      ]);
      return {
        visualizar: Boolean(resVis.data),
        criar: Boolean(resCriar.data),
        editar: Boolean(resEditar.data),
        excluir: Boolean(resExcluir.data),
      };
    },
    [authLoading, user],
  );

  const podeVisualizar = !authLoading && !loadingPermissoes && Boolean(permissoesData?.visualizar);
  const podeCriar = podeVisualizar && Boolean(permissoesData?.criar) && !isCoordenador;
  const podeEditar = podeVisualizar && Boolean(permissoesData?.editar) && !isCoordenador;
  const podeExcluir = podeVisualizar && Boolean(permissoesData?.excluir) && !isCoordenador;

  const {
    data: nucleosData,
    loading: loadingNucleos,
    error: erroNucleos,
    refetch: refetchNucleos,
  } = useQuery<Paginated<NucleoApi>>(() => nucleosApi.list({ limit: 500 }), []);

  const nucleos = useMemo(() => nucleosData?.data ?? [], [nucleosData]);
  const nucleoMap = useMemo(() => new Map(nucleos.map((n) => [n.id, n])), [nucleos]);

  const nucleosDisponiveisSelect = useMemo(
    () =>
      nucleos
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
        .sort((a, b) => (a.identificacao || "").localeCompare(b.identificacao || "", "pt-BR")),
    [nucleos, objetoId, estado, cidade, organizacaoId, filtroNucleoGlobal],
  );

  const temFiltroTerritorial =
    estado !== "Todos" ||
    cidade !== "Todas" ||
    organizacaoId !== "Todas" ||
    filtroNucleoGlobal !== "Todos";
  const temFiltroObjeto = objetoId !== "Todos";
  const temFiltroGlobal = temFiltroObjeto || temFiltroTerritorial;

  const prontoParaBuscar =
    !authLoading && !loadingPermissoes && !loadingNucleos && podeVisualizar;

  const nucleoIdsEfetivos = useMemo<string[] | undefined>(() => {
    if (!prontoParaBuscar) return undefined;
    const permitidosIds = nucleosDisponiveisSelect.map((n) => n.id);
    if (ativos.nucleoId) {
      return permitidosIds.includes(ativos.nucleoId) ? [ativos.nucleoId] : [];
    }
    if (temFiltroGlobal) {
      return permitidosIds;
    }
    return undefined;
  }, [prontoParaBuscar, nucleosDisponiveisSelect, ativos.nucleoId, temFiltroGlobal]);

  const objetoFiltroEfetivo =
    temFiltroObjeto && !temFiltroTerritorial && !ativos.nucleoId ? objetoId : undefined;
  const nucleoIdsKey = nucleoIdsEfetivos === undefined ? "*" : nucleoIdsEfetivos.join(",");

  const {
    data: pageData,
    loading: loadingLista,
    error: erroLista,
    refetch: refetchLista,
  } = useQuery<Paginated<EquipamentoApi>>(
    () => {
      if (!prontoParaBuscar) {
        return Promise.resolve({ data: [], total: 0, page: 1, limit: PER_PAGE });
      }
      return equipamentosApi.list({
        busca: ativos.busca || undefined,
        categoria: ativos.categoria || undefined,
        conservacao: ativos.conservacao || undefined,
        nucleoIds: nucleoIdsEfetivos,
        objetoId: objetoFiltroEfetivo,
        page: pagina,
        limit: PER_PAGE,
      });
    },
    [
      prontoParaBuscar,
      ativos.busca,
      ativos.categoria,
      ativos.conservacao,
      nucleoIdsKey,
      objetoFiltroEfetivo,
      pagina,
    ],
  );

  const {
    data: resumoData,
    error: erroResumo,
    refetch: refetchResumo,
  } = useQuery<ResumoEquipamentos>(
    () => {
      if (!prontoParaBuscar) return Promise.resolve(RESUMO_VAZIO);
      return equipamentosApi.resumoGeral({
        busca: ativos.busca || undefined,
        categoria: ativos.categoria || undefined,
        nucleoIds: nucleoIdsEfetivos,
        objetoId: objetoFiltroEfetivo,
      });
    },
    [
      prontoParaBuscar,
      ativos.busca,
      ativos.categoria,
      nucleoIdsKey,
      objetoFiltroEfetivo,
    ],
  );

  const refetchTudo = useCallback(() => {
    refetchLista();
    refetchResumo();
  }, [refetchLista, refetchResumo]);

  const refetchComErro = useCallback(() => {
    if (erroNucleos) refetchNucleos();
    refetchLista();
    refetchResumo();
  }, [erroNucleos, refetchNucleos, refetchLista, refetchResumo]);

  const resultado = useMemo(() => pageData?.data ?? [], [pageData]);
  const idsDaPagina = useMemo(() => new Set(resultado.map((e) => e.id)), [resultado]);
  const selectedIds = useMemo(
    () => (podeEditar ? rawSelectedIds.filter((id) => idsDaPagina.has(id)) : []),
    [podeEditar, rawSelectedIds, idsDaPagina],
  );

  const loading = authLoading || loadingPermissoes || (podeVisualizar && (loadingNucleos || loadingLista));
  const erroAtual = erroPermissoes || erroNucleos || erroLista || erroResumo;
  const total = pageData?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const stats = resumoData ?? RESUMO_VAZIO;

  const limpar = useCallback(() => {
    setFiltros(EMPTY);
    setAtivos(EMPTY);
    setPagina(1);
    setRawSelectedIds([]);
  }, []);

  const aplicar = useCallback(() => {
    setPagina(1);
    setAtivos(filtros);
    setRawSelectedIds([]);
  }, [filtros]);

  function resolveNomeNucleo(e: EquipamentoApi): string {
    return (
      e.nucleoNome ||
      (e.nucleoId ? nucleoMap.get(e.nucleoId)?.identificacao : undefined) ||
      "—"
    );
  }

  function exportarCsv(itens: EquipamentoApi[]) {
    if (itens.length === 0) {
      toast.info("Nenhum equipamento para exportar.");
      return;
    }
    const headers = [
      "Nome",
      "Categoria",
      "Quantidade",
      "Estado de Conservação",
      "Núcleo",
      "Projeto / Objeto",
      "Valor Unitário",
      "Nota Fiscal",
      "Aquisição",
      "Observação",
    ];
    const linhas = itens.map((e) => [
      e.nome,
      e.categoria ?? "",
      e.quantidade,
      conservacaoLabel[e.conservacao as ConservacaoEquipamento] ?? e.conservacao,
      resolveNomeNucleo(e) === "—" ? "" : resolveNomeNucleo(e),
      e.objetoNome ?? "",
      e.valorUnitario != null ? e.valorUnitario.toFixed(2).replace(".", ",") : "",
      e.notaFiscal ?? "",
      e.dataAquisicao ? formatarData(e.dataAquisicao) : "",
      e.observacao ?? "",
    ]);
    const hoje = new Date().toISOString().slice(0, 10);
    baixarCsv(`equipamentos-${hoje}.csv`, headers, linhas);
    toast.success(`${itens.length} equipamento(s) exportado(s) em CSV!`);
  }

  async function alterarConservacaoLote() {
    if (!podeEditar || selectedIds.length === 0 || !novaConservacao) return;
    setProcessando(true);
    try {
      const resultados = await Promise.allSettled(
        selectedIds.map((id) => equipamentosApi.update(id, { conservacao: novaConservacao })),
      );
      const ok = resultados.filter((r) => r.status === "fulfilled").length;
      const erros = resultados.filter((r): r is PromiseRejectedResult => r.status === "rejected");
      const label =
        conservacaoLabel[novaConservacao as ConservacaoEquipamento] ?? novaConservacao;

      if (ok > 0 && erros.length === 0) {
        toast.success(`Conservação de ${ok} equipamento(s) alterada para "${label}".`);
        setModalConservacao(false);
        setNovaConservacao("");
        setRawSelectedIds([]);
      } else if (ok > 0) {
        toast.error(
          `${ok} atualizado(s) e ${erros.length} falharam: ${getMensagemErro(erros[0].reason)}`,
        );
        setModalConservacao(false);
        setNovaConservacao("");
        setRawSelectedIds([]);
      } else if (erros[0]) {
        toast.error(getMensagemErro(erros[0].reason, "Erro ao alterar conservação."));
      }
      refetchTudo();
    } finally {
      setProcessando(false);
    }
  }

  async function confirmarExclusao() {
    if (!podeExcluir || !equipamentoExcluir) return;
    setExcluindo(true);
    try {
      await equipamentosApi.remove(equipamentoExcluir.id);
      toast.success(`Equipamento "${equipamentoExcluir.nome}" excluído com sucesso.`);
      const idRemovido = equipamentoExcluir.id;
      setEquipamentoExcluir(null);
      setRawSelectedIds((prev) => prev.filter((id) => id !== idRemovido));
      refetchTudo();
    } catch (err: unknown) {
      toast.error(getMensagemErro(err, "Erro ao excluir equipamento."));
    } finally {
      setExcluindo(false);
    }
  }

  const toggleSelectAll = () => {
    if (!podeEditar) return;
    if (selectedIds.length === resultado.length && resultado.length > 0) {
      setRawSelectedIds([]);
    } else {
      setRawSelectedIds(resultado.map((e) => e.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    if (!podeEditar) return;
    setRawSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  };

  const allSelected = resultado.length > 0 && selectedIds.length === resultado.length;
  const conflitoFiltrosNucleo = Boolean(
    ativos.nucleoId && !nucleosDisponiveisSelect.some((n) => n.id === ativos.nucleoId),
  );

  if (!authLoading && !loadingPermissoes && !podeVisualizar && !erroPermissoes) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Equipamentos"
          description="Controle patrimonial de materiais e equipamentos"
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Seu perfil não possui permissão para visualizar equipamentos.</span>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title="Equipamentos"
        description="Controle patrimonial de materiais e equipamentos"
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <ViewToggle mode={viewMode} onChange={setViewMode} />
            <Button
              variant="secondary"
              onClick={() => exportarCsv(resultado)}
              disabled={loading || resultado.length === 0}
              className="flex items-center gap-2 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Exportar página (CSV)</span>
            </Button>
            {podeCriar && <LinkButton href="/equipamentos/novo">Novo equipamento</LinkButton>}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total de equipamentos" value={stats.total} tone="sky" icon={Package} />
        <StatCard label="Ótimo / Bom" value={stats.bonsOtimos} tone="green" icon={CheckCircle2} />
        <StatCard label="Regular" value={stats.regulares} tone="zinc" icon={Wrench} />
        <StatCard label="Ruim / Inativo" value={stats.criticos} tone="red" icon={AlertTriangle} />
      </div>

      <FilterBar onFilter={aplicar} onClear={limpar}>
        <Field label="Busca">
          <Input
            placeholder="Nome, categoria ou nota fiscal"
            value={filtros.busca}
            onChange={(e) => setFiltros((f) => ({ ...f, busca: e.target.value }))}
          />
        </Field>
        <Field label="Categoria">
          <Select
            value={filtros.categoria}
            onChange={(e) => setFiltros((f) => ({ ...f, categoria: e.target.value }))}
          >
            <option value="">Todas</option>
            {CATEGORIAS_EQUIPAMENTO.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Conservação">
          <Select
            value={filtros.conservacao}
            onChange={(e) => setFiltros((f) => ({ ...f, conservacao: e.target.value }))}
          >
            <option value="">Todos</option>
            {CONSERVACAO_OPCOES.map((op) => (
              <option key={op.value} value={op.value}>
                {op.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Núcleo">
          <Select
            value={filtros.nucleoId}
            onChange={(e) => setFiltros((f) => ({ ...f, nucleoId: e.target.value }))}
          >
            <option value="">Todos os núcleos ({nucleosDisponiveisSelect.length})</option>
            {nucleosDisponiveisSelect.map((n) => (
              <option key={n.id} value={n.id}>
                {n.identificacao}
              </option>
            ))}
          </Select>
        </Field>
      </FilterBar>

      <Card>
        {erroAtual && (
          <div className="m-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Erro ao carregar equipamentos: {erroAtual}</span>
            </div>
            <Button
              variant="secondary"
              onClick={refetchComErro}
              className="flex items-center gap-1.5 text-xs cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Tentar novamente</span>
            </Button>
          </div>
        )}

        {loading && (
          <div className="px-5 py-8 text-center text-sm text-zinc-400">Carregando…</div>
        )}

        {!loading && !erroAtual && (
          <>
            {viewMode === "cards" ? (
              <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {resultado.length === 0 ? (
                  <div className="col-span-full px-5 py-8 text-center text-sm text-zinc-400">
                    {conflitoFiltrosNucleo
                      ? "O núcleo selecionado não pertence ao filtro de localização ativo."
                      : "Nenhum equipamento encontrado."}
                  </div>
                ) : (
                  resultado.map((e) => {
                    const isSelected = selectedIds.includes(e.id);
                    const nomeNucleo = resolveNomeNucleo(e);
                    const tone = conservacaoTone[e.conservacao as ConservacaoEquipamento] ?? "zinc";
                    const label = conservacaoLabel[e.conservacao as ConservacaoEquipamento] ?? e.conservacao;

                    return (
                      <div
                        key={e.id}
                        className={`p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                          isSelected
                            ? "border-sky-500 bg-sky-50/30 ring-1 ring-sky-500"
                            : "border-zinc-200 bg-white hover:border-zinc-300 hover:shadow-sm"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            {podeEditar && (
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleSelectOne(e.id)}
                                className="h-4 w-4 rounded border-zinc-300 text-sky-600 focus:ring-sky-500 cursor-pointer shrink-0"
                              />
                            )}
                            <div className="min-w-0">
                              <Link
                                href={`/equipamentos/${e.id}`}
                                className="font-bold text-zinc-900 text-sm hover:text-sky-600 hover:underline block truncate"
                              >
                                {e.nome}
                              </Link>
                              <span className="text-xs text-zinc-400 block truncate">
                                {e.categoria || "Sem categoria"}
                              </span>
                            </div>
                          </div>
                          <Badge tone={tone}>{label}</Badge>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs text-zinc-500 border-t border-zinc-100 pt-2.5">
                          <div>
                            Qtd: <strong className="text-zinc-700">{e.quantidade}</strong>
                          </div>
                          <div>
                            Núcleo:{" "}
                            <strong className="text-zinc-700 block truncate">{nomeNucleo}</strong>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-xs text-zinc-500 border-t border-zinc-100/60 pt-2">
                          <span>NF: {e.notaFiscal ?? "—"}</span>
                          <div className="flex items-center gap-2.5">
                            <Link
                              href={`/equipamentos/${e.id}`}
                              className="text-xs font-semibold text-sky-600 hover:underline"
                            >
                              Detalhes
                            </Link>
                            {podeEditar && (
                              <>
                                <span className="text-zinc-300">|</span>
                                <Link
                                  href={`/equipamentos/${e.id}/editar`}
                                  className="text-xs text-zinc-600 hover:underline"
                                >
                                  Editar
                                </Link>
                              </>
                            )}
                            {podeExcluir && (
                              <>
                                <span className="text-zinc-300">|</span>
                                <button
                                  type="button"
                                  onClick={() => setEquipamentoExcluir(e)}
                                  className="text-xs font-medium text-red-600 hover:underline cursor-pointer"
                                >
                                  Excluir
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-zinc-200 text-left text-xs font-medium uppercase tracking-wide text-zinc-500 bg-zinc-50/50">
                      {podeEditar && (
                        <th className="px-4 py-3 w-10">
                          <input
                            type="checkbox"
                            checked={allSelected}
                            onChange={toggleSelectAll}
                            className="h-4 w-4 rounded border-zinc-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                          />
                        </th>
                      )}
                      <th className="px-5 py-3">Nome</th>
                      <th className="px-5 py-3">Categoria</th>
                      <th className="px-5 py-3">Qtd</th>
                      <th className="px-5 py-3">Conservação</th>
                      <th className="px-5 py-3">Núcleo</th>
                      <th className="px-5 py-3">Nota Fiscal</th>
                      <th className="px-5 py-3">Aquisição</th>
                      <th className="px-5 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resultado.length === 0 ? (
                      <tr>
                        <td
                          colSpan={podeEditar ? 9 : 8}
                          className="px-5 py-8 text-center text-sm text-zinc-400"
                        >
                          {conflitoFiltrosNucleo
                            ? "O núcleo selecionado não pertence ao filtro de localização ativo."
                            : "Nenhum equipamento encontrado."}
                        </td>
                      </tr>
                    ) : (
                      resultado.map((e) => {
                        const isSelected = selectedIds.includes(e.id);
                        const nomeNucleo = resolveNomeNucleo(e);
                        const tone = conservacaoTone[e.conservacao as ConservacaoEquipamento] ?? "zinc";
                        const label = conservacaoLabel[e.conservacao as ConservacaoEquipamento] ?? e.conservacao;

                        return (
                          <tr
                            key={e.id}
                            className={`border-b border-zinc-100 last:border-0 hover:bg-zinc-50 ${
                              isSelected ? "bg-sky-50/30" : ""
                            }`}
                          >
                            {podeEditar && (
                              <td className="px-4 py-3">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleSelectOne(e.id)}
                                  className="h-4 w-4 rounded border-zinc-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                                />
                              </td>
                            )}
                            <td className="px-5 py-3">
                              <Link
                                href={`/equipamentos/${e.id}`}
                                className="font-medium text-sky-600 hover:underline"
                              >
                                {e.nome}
                              </Link>
                            </td>
                            <td className="px-5 py-3 text-zinc-600">{e.categoria || "—"}</td>
                            <td className="px-5 py-3 text-zinc-600">{e.quantidade}</td>
                            <td className="px-5 py-3">
                              <Badge tone={tone}>{label}</Badge>
                            </td>
                            <td className="px-5 py-3 text-zinc-600">{nomeNucleo}</td>
                            <td className="px-5 py-3 text-zinc-600">{e.notaFiscal ?? "—"}</td>
                            <td className="px-5 py-3 text-zinc-600">
                              {e.dataAquisicao ? formatarData(e.dataAquisicao) : "—"}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <Link
                                  href={`/equipamentos/${e.id}`}
                                  className="text-xs font-semibold text-sky-600 hover:underline"
                                >
                                  Detalhes
                                </Link>
                                {podeEditar && (
                                  <>
                                    <span className="text-zinc-300">|</span>
                                    <Link
                                      href={`/equipamentos/${e.id}/editar`}
                                      className="text-xs text-zinc-600 hover:underline"
                                    >
                                      Editar
                                    </Link>
                                  </>
                                )}
                                {podeExcluir && (
                                  <>
                                    <span className="text-zinc-300">|</span>
                                    <button
                                      type="button"
                                      onClick={() => setEquipamentoExcluir(e)}
                                      className="text-xs font-medium text-red-600 hover:underline cursor-pointer"
                                    >
                                      Excluir
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {!loading && !erroAtual && total > 0 && (
          <Pagination
            currentPage={pagina}
            totalPages={totalPages}
            totalItems={total}
            itemsPerPage={PER_PAGE}
            onPageChange={(novaPagina) => {
              setPagina(novaPagina);
              setRawSelectedIds([]);
            }}
          />
        )}
      </Card>

      {podeEditar && (
        <BulkActionsBar
          selectedCount={selectedIds.length}
          totalCount={resultado.length}
          allSelected={allSelected}
          onSelectAll={toggleSelectAll}
          onClearSelection={() => setRawSelectedIds([])}
        >
          <button
            type="button"
            onClick={() => setModalConservacao(true)}
            disabled={processando}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white transition-all shadow-xs disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Wrench className="h-3.5 w-3.5" />
            <span>Alterar Conservação</span>
          </button>

          <button
            type="button"
            onClick={() => exportarCsv(resultado.filter((e) => selectedIds.includes(e.id)))}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exportar</span>
          </button>
        </BulkActionsBar>
      )}

      {modalConservacao && podeEditar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 mb-2">
              Alterar Conservação de {selectedIds.length} Equipamento(s)
            </h3>
            <p className="text-xs text-zinc-500 mb-4">
              Selecione a nova condição física que será atribuída aos equipamentos selecionados.
            </p>
            <Select
              value={novaConservacao}
              onChange={(e) => setNovaConservacao(e.target.value)}
            >
              <option value="">Selecione o estado de conservação...</option>
              {CONSERVACAO_OPCOES.map((op) => (
                <option key={op.value} value={op.value}>
                  {op.label}
                </option>
              ))}
            </Select>
            <div className="flex gap-3 mt-5">
              <button
                type="button"
                onClick={() => setModalConservacao(false)}
                disabled={processando}
                className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-sm font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={alterarConservacaoLote}
                disabled={!novaConservacao || processando}
                className="flex-1 rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {processando ? "Salvando..." : "Confirmar Alteração"}
              </button>
            </div>
          </div>
        </div>
      )}

      {equipamentoExcluir && podeExcluir && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-zinc-900">Excluir Equipamento</h3>
                <p className="text-xs text-zinc-500">Esta ação moverá o item para a lixeira.</p>
              </div>
            </div>

            <p className="text-sm text-zinc-600">
              Tem certeza que deseja excluir o equipamento{" "}
              <strong>{equipamentoExcluir.nome}</strong>?
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEquipamentoExcluir(null)}
                disabled={excluindo}
                className="rounded-xl border border-zinc-300 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarExclusao}
                disabled={excluindo}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
              >
                {excluindo ? "Excluindo..." : "Confirmar Exclusão"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
