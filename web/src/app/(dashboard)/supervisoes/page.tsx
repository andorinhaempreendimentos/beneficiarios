"use client";

import { useState, useCallback, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  RotateCcw,
  Trash2,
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
  supervisoesApi,
  type NucleoApi,
  type Paginated,
  type SupervisaoApi,
} from "@/lib/api/services";
import { baixarCsv, formatarData, getMensagemErro } from "@/lib/utils";

const PER_PAGE = 15;
const EMPTY = { busca: "", nucleoId: "", status: "", dataInicio: "", dataFim: "" };

const statusLabel: Record<string, string> = {
  rascunho: "Rascunho",
  finalizada: "Finalizada",
};

const statusTone: Record<string, "zinc" | "amber" | "green"> = {
  rascunho: "amber",
  finalizada: "green",
};

type PermissoesSupervisao = {
  listar: boolean;
  criar: boolean;
  editar: boolean;
  excluir: boolean;
};

const PERMISSOES_VAZIAS: PermissoesSupervisao = {
  listar: false,
  criar: false,
  editar: false,
  excluir: false,
};

type ResumoSupervisoes = {
  total: number;
  finalizadas: number;
  rascunhos: number;
};

const RESUMO_VAZIO: ResumoSupervisoes = {
  total: 0,
  finalizadas: 0,
  rascunhos: 0,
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

export default function SupervisoesPage() {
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
  const [supervisaoExcluir, setSupervisaoExcluir] = useState<SupervisaoApi | null>(null);
  const [excluindo, setExcluindo] = useState(false);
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
  } = useQuery<PermissoesSupervisao>(
    async () => {
      if (authLoading || !userId) return PERMISSOES_VAZIAS;
      const sb = createClient();
      const [resListar, resCriar, resEditar, resExcluir] = await Promise.all([
        sb.rpc("has_permissao", { p_modulo: "supervisoes", p_acao: "listar" }),
        sb.rpc("has_permissao", { p_modulo: "supervisoes", p_acao: "criar" }),
        sb.rpc("has_permissao", { p_modulo: "supervisoes", p_acao: "editar" }),
        sb.rpc("has_permissao", { p_modulo: "supervisoes", p_acao: "excluir" }),
      ]);
      const erroRpc = [
        resListar.error,
        resCriar.error,
        resEditar.error,
        resExcluir.error,
      ].find(Boolean);
      if (erroRpc) throw new Error(getMensagemErro(erroRpc));
      return {
        listar: Boolean(resListar.data),
        criar: Boolean(resCriar.data),
        editar: Boolean(resEditar.data),
        excluir: Boolean(resExcluir.data),
      };
    },
    [authLoading, userId],
  );

  const perms = permissoesData ?? PERMISSOES_VAZIAS;
  const podeListar = !authLoading && !loadingPermissoes && perms.listar;
  const podeCriar = podeListar && perms.criar;
  const podeEditar = podeListar && perms.editar;
  const podeExcluir = podeListar && perms.excluir;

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
  const semNucleosCoord =
    isCoordenador && !loadingNucleos && !erroNucleos && (nucleosBase?.length ?? 0) === 0;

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
  } = useQuery<Paginated<SupervisaoApi>>(
    () => {
      if (!prontoParaBuscar) {
        return Promise.resolve({ data: [], total: 0, page: 1, limit: PER_PAGE });
      }
      return comMensagemErro(() =>
        supervisoesApi.list({
          nucleoIds: nucleoIdsEfetivos,
          status: ativos.status || undefined,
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
  } = useQuery<ResumoSupervisoes>(
    () => {
      if (!prontoParaBuscar) return Promise.resolve(RESUMO_VAZIO);
      return comMensagemErro(() =>
        supervisoesApi.resumo({
          nucleoIds: nucleoIdsEfetivos,
          dataInicio: ativos.dataInicio || undefined,
          dataFim: ativos.dataFim || undefined,
          busca: ativos.busca || undefined,
        }),
      );
    },
    [
      prontoParaBuscar,
      nucleoIdsKey,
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

  const confirmarExclusao = useCallback(async () => {
    if (!supervisaoExcluir) return;
    setExcluindo(true);
    try {
      await supervisoesApi.remove(supervisaoExcluir.id);
      toast.success("Supervisão removida.");
      setSupervisaoExcluir(null);
      refetchLista();
      refetchResumo();
    } catch (err) {
      toast.error(getMensagemErro(err, "Erro ao remover supervisão."));
    } finally {
      setExcluindo(false);
    }
  }, [supervisaoExcluir, toast, refetchLista, refetchResumo]);

  const exportarCsv = useCallback(async () => {
    setExportando(true);
    try {
      const todos = await supervisoesApi.list({
        nucleoIds: nucleoIdsEfetivos,
        status: ativos.status || undefined,
        dataInicio: ativos.dataInicio || undefined,
        dataFim: ativos.dataFim || undefined,
        busca: ativos.busca || undefined,
        page: 1,
        limit: 1000,
      });
      if (todos.data.length === 0) {
        toast.info("Nenhuma supervisão para exportar.");
        return;
      }
      baixarCsv(
        "supervisoes.csv",
        [
          "Data",
          "Entrada",
          "Saída",
          "Núcleo",
          "Coordenador",
          "Presentes",
          "Esperados",
          "Professor Presente",
          "Grade Cumprida",
          "Status",
        ],
        todos.data.map((s) => [
          formatarData(s.dataSupervisao),
          s.horaEntrada,
          s.horaSaida ?? "",
          s.nucleo?.identificacao ?? "",
          s.coordenador?.nome ?? "",
          s.beneficiariosPresentes ?? "",
          s.beneficiariosEsperados ?? "",
          s.professorPresente == null ? "" : s.professorPresente ? "Sim" : "Não",
          s.gradeCumprida == null ? "" : s.gradeCumprida ? "Sim" : "Não",
          statusLabel[s.status] ?? s.status,
        ]),
      );
    } catch (err) {
      toast.error(getMensagemErro(err, "Erro ao exportar supervisões."));
    } finally {
      setExportando(false);
    }
  }, [
    nucleoIdsEfetivos,
    ativos.status,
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
          title="Supervisões"
          description="Formulários de supervisão aos núcleos"
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Seu perfil não possui permissão para visualizar supervisões.</span>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title="Supervisões"
        description="Formulários de supervisão aos núcleos"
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
            <LinkButton href="/supervisoes/relatorio-mensal" variant="secondary">
              Relatório Mensal
            </LinkButton>
            {podeCriar &&
              (semNucleosCoord ? (
                <span className="text-sm text-zinc-400 italic">Sem núcleos atribuídos</span>
              ) : (
                <LinkButton href="/supervisoes/nova">Nova supervisão</LinkButton>
              ))}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Total de supervisões"
          value={loadingDados ? "—" : resumo.total}
          tone="sky"
          icon={FileText}
        />
        <StatCard
          label="Finalizadas"
          value={loadingDados ? "—" : resumo.finalizadas}
          tone="green"
          icon={CheckCircle2}
        />
        <StatCard
          label="Rascunhos"
          value={loadingDados ? "—" : resumo.rascunhos}
          tone="zinc"
          icon={Clock}
        />
      </div>

      <FilterBar
        gridClassName="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
        onFilter={aplicar}
        onClear={limpar}
      >
        <Field label="Busca">
          <Input
            placeholder="Coordenador, atividade ou obs."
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
        <Field label="Status">
          <Select
            value={filtros.status}
            onChange={(e) => setFiltros((f) => ({ ...f, status: e.target.value }))}
          >
            <option value="">Todos</option>
            <option value="rascunho">Rascunho</option>
            <option value="finalizada">Finalizada</option>
          </Select>
        </Field>
        <Field label="Data início">
          <Input
            type="date"
            value={filtros.dataInicio}
            onChange={(e) => setFiltros((f) => ({ ...f, dataInicio: e.target.value }))}
          />
        </Field>
        <Field label="Data fim">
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
              <span>Erro ao carregar supervisões: {erroAtual}</span>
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
                  <th className="px-5 py-3">Núcleo</th>
                  <th className="px-5 py-3">Coordenador</th>
                  <th className="px-5 py-3">Entrada</th>
                  <th className="px-5 py-3">Beneficiários</th>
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
                        : "Nenhuma supervisão encontrada."}
                    </td>
                  </tr>
                ) : (
                  resultado.map((s) => (
                    <tr
                      key={s.id}
                      className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50"
                    >
                      <td className="px-5 py-3 font-medium text-zinc-800 whitespace-nowrap">
                        {formatarData(s.dataSupervisao)}
                      </td>
                      <td className="px-5 py-3 text-zinc-600">
                        {s.nucleo?.identificacao ?? "—"}
                      </td>
                      <td className="px-5 py-3 text-zinc-600">
                        {s.coordenador?.nome ?? "—"}
                      </td>
                      <td className="px-5 py-3 text-zinc-600 whitespace-nowrap">
                        {s.horaEntrada}
                      </td>
                      <td className="px-5 py-3 text-zinc-600 whitespace-nowrap">
                        {s.beneficiariosPresentes != null
                          ? `${s.beneficiariosPresentes}${
                              s.beneficiariosEsperados != null ? ` / ${s.beneficiariosEsperados}` : ""
                            }`
                          : "—"}
                      </td>
                      <td className="px-5 py-3">
                        <Badge tone={statusTone[s.status] ?? "zinc"}>
                          {statusLabel[s.status] ?? s.status}
                        </Badge>
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <Link
                          href={`/supervisoes/${s.id}`}
                          className="text-sky-600 hover:underline"
                        >
                          Detalhes
                        </Link>
                        {s.status === "rascunho" && podeEditar && (
                          <>
                            <span className="mx-1.5 text-zinc-300">|</span>
                            <Link
                              href={`/supervisoes/${s.id}/editar`}
                              className="text-zinc-600 hover:underline"
                            >
                              Editar
                            </Link>
                          </>
                        )}
                        {s.status === "rascunho" && podeExcluir && (
                          <>
                            <span className="mx-1.5 text-zinc-300">|</span>
                            <button
                              type="button"
                              onClick={() => setSupervisaoExcluir(s)}
                              className="text-red-500 hover:underline cursor-pointer"
                            >
                              Remover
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

      {supervisaoExcluir && podeExcluir && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-zinc-900">Remover Supervisão</h3>
                <p className="text-xs text-zinc-500">Esta ação moverá o rascunho para a lixeira.</p>
              </div>
            </div>

            <p className="text-sm text-zinc-600">
              Tem certeza que deseja remover a supervisão de{" "}
              <strong>{formatarData(supervisaoExcluir.dataSupervisao)}</strong>
              {supervisaoExcluir.nucleo?.identificacao
                ? ` (${supervisaoExcluir.nucleo.identificacao})`
                : ""}
              ?
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSupervisaoExcluir(null)}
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
                {excluindo ? "Removendo…" : "Confirmar Remoção"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
