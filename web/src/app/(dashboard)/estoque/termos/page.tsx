"use client";

import { useState, useCallback, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileText,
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
  nucleosApi,
  termosEntregaApi,
  type NucleoApi,
  type Paginated,
  type TermoEntregaApi,
} from "@/lib/api/services";
import { baixarCsv, formatarData, getMensagemErro } from "@/lib/utils";

const PER_PAGE = 20;
const EMPTY = {
  busca: "",
  nucleoId: "",
  recebedorTipo: "",
  status: "",
  dataInicio: "",
  dataFim: "",
};

const statusLabel: Record<string, string> = {
  pendente: "Pendente",
  entregue: "Entregue",
  devolvido: "Devolvido",
  atrasado: "Atrasado",
};

const statusTone: Record<string, "amber" | "sky" | "green" | "red"> = {
  pendente: "amber",
  entregue: "sky",
  devolvido: "green",
  atrasado: "red",
};

type PermissoesTermos = { listar: boolean; criar: boolean; editar: boolean };
const PERMISSOES_VAZIAS: PermissoesTermos = { listar: false, criar: false, editar: false };

type ResumoTermos = {
  total: number;
  abertos: number;
  atrasados: number;
  devolvidos: number;
};
const RESUMO_VAZIO: ResumoTermos = { total: 0, abertos: 0, atrasados: 0, devolvidos: 0 };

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

function podeRegistrarDevolucaoStatus(status: string): boolean {
  return status === "pendente" || status === "entregue" || status === "atrasado";
}

export default function TermosPage() {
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
  const [termoDevolver, setTermoDevolver] = useState<TermoEntregaApi | null>(null);
  const [devolvendo, setDevolvendo] = useState(false);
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
  } = useQuery<PermissoesTermos>(
    async () => {
      if (authLoading || !userId) return PERMISSOES_VAZIAS;
      const sb = createClient();
      const [resListar, resCriar, resEditar] = await Promise.all([
        sb.rpc("has_permissao", { p_modulo: "termos", p_acao: "listar" }),
        sb.rpc("has_permissao", { p_modulo: "termos", p_acao: "criar" }),
        sb.rpc("has_permissao", { p_modulo: "termos", p_acao: "editar" }),
      ]);
      const erroRpc = [resListar.error, resCriar.error, resEditar.error].find(Boolean);
      if (erroRpc) throw new Error(getMensagemErro(erroRpc));
      return {
        listar: Boolean(resListar.data),
        criar: Boolean(resCriar.data),
        editar: Boolean(resEditar.data),
      };
    },
    [authLoading, userId],
  );

  const perms = permissoesData ?? PERMISSOES_VAZIAS;
  const podeListar = !authLoading && !loadingPermissoes && perms.listar;
  const podeCriar = podeListar && perms.criar;
  const podeEditar = podeListar && perms.editar;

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
  } = useQuery<Paginated<TermoEntregaApi>>(
    () => {
      if (!prontoParaBuscar) {
        return Promise.resolve({ data: [], total: 0, page: 1, limit: PER_PAGE });
      }
      return comMensagemErro(() =>
        termosEntregaApi.list({
          nucleoIds: nucleoIdsEfetivos,
          status: ativos.status || undefined,
          recebedorTipo: ativos.recebedorTipo || undefined,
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
      ativos.status,
      ativos.recebedorTipo,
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
  } = useQuery<ResumoTermos>(
    () => {
      if (!prontoParaBuscar) return Promise.resolve(RESUMO_VAZIO);
      return comMensagemErro(() =>
        termosEntregaApi.resumo({
          nucleoIds: nucleoIdsEfetivos,
          recebedorTipo: ativos.recebedorTipo || undefined,
          dataInicio: ativos.dataInicio || undefined,
          dataFim: ativos.dataFim || undefined,
          busca: ativos.busca || undefined,
        }),
      );
    },
    [
      prontoParaBuscar,
      nucleoIdsKey,
      ativos.recebedorTipo,
      ativos.dataInicio,
      ativos.dataFim,
      ativos.busca,
    ],
  );

  const resultado = pageData?.data ?? [];
  const total = pageData?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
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
    refetchLista();
    refetchResumo();
  }, [
    erroPermissoes,
    refetchPermissoes,
    erroNucleos,
    refetchNucleos,
    refetchLista,
    refetchResumo,
  ]);

  const confirmarDevolucao = useCallback(async () => {
    if (!termoDevolver) return;
    setDevolvendo(true);
    try {
      await termosEntregaApi.devolver(termoDevolver.id);
      toast.success("Devolução registrada.");
      setTermoDevolver(null);
      refetchLista();
      refetchResumo();
    } catch (err) {
      toast.error(getMensagemErro(err, "Erro ao registrar devolução."));
    } finally {
      setDevolvendo(false);
    }
  }, [termoDevolver, toast, refetchLista, refetchResumo]);

  const exportarCsv = useCallback(async () => {
    setExportando(true);
    try {
      const todos = await termosEntregaApi.list({
        nucleoIds: nucleoIdsEfetivos,
        status: ativos.status || undefined,
        recebedorTipo: ativos.recebedorTipo || undefined,
        dataInicio: ativos.dataInicio || undefined,
        dataFim: ativos.dataFim || undefined,
        busca: ativos.busca || undefined,
        page: 1,
        limit: 1000,
      });
      if (todos.data.length === 0) {
        toast.info("Nenhum termo para exportar.");
        return;
      }
      baixarCsv(
        "termos-entrega.csv",
        [
          "Data Entrega",
          "Material",
          "Quantidade",
          "Unidade",
          "Núcleo",
          "Recebedor",
          "Tipo Recebedor",
          "Entregador",
          "Devolução Prevista",
          "Devolução Realizada",
          "Status",
          "Observações",
        ],
        todos.data.map((t) => [
          formatarData(t.dataEntrega, true),
          t.movimentacao?.material?.nome ?? "",
          t.movimentacao?.quantidade ?? "",
          t.movimentacao?.material?.unidadeMedida ?? "",
          t.movimentacao?.nucleo?.identificacao ?? "",
          t.recebedorNome ?? t.recebedorId,
          t.recebedorTipo === "funcionario" ? "Funcionário" : "Beneficiário",
          t.entregador?.nome ?? "",
          t.dataDevolucaoPrev ? formatarData(t.dataDevolucaoPrev) : "",
          t.dataDevolucaoReal ? formatarData(t.dataDevolucaoReal, true) : "",
          statusLabel[t.status] ?? t.status,
          t.observacoes ?? "",
        ]),
      );
    } catch (err) {
      toast.error(getMensagemErro(err, "Erro ao exportar termos."));
    } finally {
      setExportando(false);
    }
  }, [
    nucleoIdsEfetivos,
    ativos.status,
    ativos.recebedorTipo,
    ativos.dataInicio,
    ativos.dataFim,
    ativos.busca,
    toast,
  ]);

  const conflitoFiltrosNucleo = Boolean(
    ativos.nucleoId && !nucleosEscopo.some((n) => n.id === ativos.nucleoId),
  );
  const erroAtual = erroPermissoes || erroNucleos || erroLista || erroResumo;
  const loadingDados =
    authLoading || loadingPermissoes || (podeListar && (loadingNucleos || loadingLista));

  if (!authLoading && !loadingPermissoes && !podeListar && !erroPermissoes) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Termos de Entrega"
          description="Controle de retirada e devolução de materiais"
          actions={<LinkButton href="/estoque" variant="secondary">Voltar ao estoque</LinkButton>}
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Seu perfil não possui permissão para visualizar termos de entrega.</span>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title="Termos de Entrega"
        description="Controle de retirada e devolução de materiais"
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
            {podeCriar && <LinkButton href="/estoque/termos/novo">Novo termo</LinkButton>}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total de termos"
          value={loadingDados ? "—" : resumo.total}
          tone="sky"
          icon={FileText}
        />
        <StatCard
          label="Pendentes / Entregues"
          value={loadingDados ? "—" : resumo.abertos}
          tone="zinc"
          icon={Clock}
        />
        <StatCard
          label="Atrasados"
          value={loadingDados ? "—" : resumo.atrasados}
          tone={resumo.atrasados > 0 ? "red" : "green"}
          icon={AlertTriangle}
        />
        <StatCard
          label="Devolvidos"
          value={loadingDados ? "—" : resumo.devolvidos}
          tone="green"
          icon={CheckCircle2}
        />
      </div>

      <FilterBar
        gridClassName="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
        onFilter={aplicar}
        onClear={limpar}
      >
        <Field label="Busca">
          <Input
            placeholder="Pessoa ou observação"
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
        <Field label="Tipo">
          <Select
            value={filtros.recebedorTipo}
            onChange={(e) => setFiltros((f) => ({ ...f, recebedorTipo: e.target.value }))}
          >
            <option value="">Todos</option>
            <option value="funcionario">Funcionário</option>
            <option value="beneficiario">Beneficiário</option>
          </Select>
        </Field>
        <Field label="Status">
          <Select
            value={filtros.status}
            onChange={(e) => setFiltros((f) => ({ ...f, status: e.target.value }))}
          >
            <option value="">Todos</option>
            {Object.entries(statusLabel).map(([v, l]) => (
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
              <span>Erro ao carregar termos de entrega: {erroAtual}</span>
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
                  <th className="px-5 py-3">Data entrega</th>
                  <th className="px-5 py-3">Material / Núcleo</th>
                  <th className="px-5 py-3">Recebedor</th>
                  <th className="px-5 py-3">Entregador</th>
                  <th className="px-5 py-3">Devolução prev.</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {resultado.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-8 text-center text-sm text-zinc-400">
                      {conflitoFiltrosNucleo
                        ? "O núcleo selecionado não pertence ao filtro de localização ou vínculo ativo."
                        : "Nenhum termo encontrado."}
                    </td>
                  </tr>
                ) : (
                  resultado.map((t) => (
                    <tr
                      key={t.id}
                      className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50"
                    >
                      <td className="px-5 py-3 text-zinc-700 whitespace-nowrap">
                        {formatarData(t.dataEntrega, true)}
                      </td>
                      <td className="px-5 py-3">
                        <span className="font-medium text-zinc-800">
                          {t.movimentacao?.material?.nome ?? "—"}
                          {t.movimentacao?.quantidade !== undefined && (
                            <span className="text-xs font-normal text-zinc-500 ml-1">
                              ({t.movimentacao.quantidade}{" "}
                              {t.movimentacao.material?.unidadeMedida ?? ""})
                            </span>
                          )}
                        </span>
                        {t.movimentacao?.nucleo?.identificacao && (
                          <p className="text-xs text-zinc-400">
                            {t.movimentacao.nucleo.identificacao}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex flex-col gap-1">
                          <Link
                            href={`/estoque/termos/${t.id}`}
                            className="font-medium text-sky-600 hover:underline"
                          >
                            {t.recebedorNome ?? "Recebedor"}
                          </Link>
                          <div>
                            <Badge tone="zinc">
                              {t.recebedorTipo === "funcionario" ? "Funcionário" : "Beneficiário"}
                            </Badge>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-zinc-600">
                        {t.entregador?.nome ?? "—"}
                      </td>
                      <td className="px-5 py-3 text-zinc-500 whitespace-nowrap">
                        {t.dataDevolucaoPrev ? formatarData(t.dataDevolucaoPrev) : "—"}
                      </td>
                      <td className="px-5 py-3">
                        <Badge tone={statusTone[t.status] ?? "zinc"}>
                          {statusLabel[t.status] ?? t.status}
                        </Badge>
                        {t.status === "devolvido" && t.dataDevolucaoReal && (
                          <p className="text-xs text-green-600 mt-1">
                            {formatarData(t.dataDevolucaoReal)}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <Link
                          href={`/estoque/termos/${t.id}`}
                          className="text-sky-600 hover:underline text-xs font-medium"
                        >
                          Ver detalhes
                        </Link>
                        {podeEditar && podeRegistrarDevolucaoStatus(t.status) && (
                          <>
                            <span className="mx-1.5 text-zinc-300">|</span>
                            <button
                              type="button"
                              onClick={() => setTermoDevolver(t)}
                              className="text-emerald-600 hover:underline cursor-pointer text-xs font-medium"
                            >
                              Registrar devolução
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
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

      {termoDevolver && podeEditar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 shrink-0">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-zinc-900">Registrar Devolução</h3>
                <p className="text-xs text-zinc-500">
                  O termo será marcado como devolvido com a data e hora atuais.
                </p>
              </div>
            </div>

            <p className="text-sm text-zinc-600">
              Confirmar devolução do termo de{" "}
              <strong>{termoDevolver.recebedorNome ?? "recebedor"}</strong>
              {termoDevolver.movimentacao?.material?.nome
                ? ` (${termoDevolver.movimentacao.material.nome})`
                : ""}
              ?
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setTermoDevolver(null)}
                disabled={devolvendo}
                className="rounded-xl border border-zinc-300 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarDevolucao}
                disabled={devolvendo}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {devolvendo ? "Registrando…" : "Confirmar Devolução"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
