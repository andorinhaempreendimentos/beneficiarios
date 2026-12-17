"use client";

import { useState, useCallback, useMemo, useEffect } from "react";
import Link from "next/link";
import {
  UserCheck,
  UserX,
  UserMinus,
  Download,
  Trash2,
  Clock,
  Check,
  RefreshCw,
  AlertCircle,
  RotateCcw,
} from "lucide-react";
import { useToast } from "@/components/providers/ToastProvider";
import { useAuth } from "@/components/providers/AuthProvider";
import {
  Button,
  Card,
  Field,
  Input,
  LinkButton,
  PageHeader,
  Select,
  FilterBar,
  StatCard,
  Pagination,
  ViewToggle,
  BulkActionsBar,
  type ViewMode,
} from "@/components/ui";
import { useQuery } from "@/lib/hooks/useQuery";
import { coordenadoresApi } from "@/lib/api/coordenadores";
import { createClient } from "@/lib/supabase/client";
import {
  funcionariosApi,
  funcoesApi,
  nucleosApi,
  turmasApi,
  type Paginated,
  type FuncionarioApi,
  type FuncaoApi,
  type NucleoApi,
  type TurmaApi,
} from "@/lib/api/services";
import {
  STATUS_FUNCIONARIO_OPCOES,
  statusFuncionarioLabel,
} from "@/lib/status";
import {
  baixarCsv,
  formatarCpf,
  formatarData,
  formatarTelefone,
  getMensagemErro,
} from "@/lib/utils";
import type { StatusFuncionario } from "@/lib/types";
import { StatusFuncionarioBadge } from "@/components/funcionarios/StatusFuncionarioBadge";
import { useLocationFilter } from "@/components/providers/LocationFilterProvider";

const PER_PAGE = 15;
const EMPTY = {
  busca: "",
  funcaoId: "",
  nucleoId: "",
  status: "",
  admissaoDe: "",
  admissaoAte: "",
};

type ResumoFuncionarios = {
  total: number;
  admitidos: number;
  afastadosPendentes: number;
  desligados: number;
};

const RESUMO_VAZIO: ResumoFuncionarios = {
  total: 0,
  admitidos: 0,
  afastadosPendentes: 0,
  desligados: 0,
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

export default function FuncionariosPage() {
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

  const [funcionarioParaExcluir, setFuncionarioParaExcluir] = useState<FuncionarioApi | null>(null);
  const [excluindo, setExcluindo] = useState(false);

  const [processando, setProcessando] = useState(false);
  const [modalStatus, setModalStatus] = useState(false);
  const [novoStatus, setNovoStatus] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setPagina(1);
      setAtivos(filtros);
      setRawSelectedIds([]);
    }, 300);
    return () => clearTimeout(timer);
  }, [filtros]);

  const { data: permissoesData, loading: loadingPermissoes } = useQuery<{
    criar: boolean;
    editar: boolean;
    excluir: boolean;
  }>(
    async () => {
      if (authLoading || !user || user.isCoordenador) {
        return { criar: false, editar: false, excluir: false };
      }
      const sb = createClient();
      const [resCriar, resEditar, resExcluir] = await Promise.all([
        sb.rpc("has_permissao", { p_modulo: "funcionarios", p_acao: "criar" }),
        sb.rpc("has_permissao", { p_modulo: "funcionarios", p_acao: "editar" }),
        sb.rpc("has_permissao", { p_modulo: "funcionarios", p_acao: "excluir" }),
      ]);
      return {
        criar: Boolean(resCriar.data),
        editar: Boolean(resEditar.data),
        excluir: Boolean(resExcluir.data),
      };
    },
    [authLoading, user],
  );

  const podeCriar = !authLoading && !loadingPermissoes && Boolean(permissoesData?.criar) && !isCoordenador;
  const podeEditar = !authLoading && !loadingPermissoes && Boolean(permissoesData?.editar) && !isCoordenador;
  const podeExcluir = !authLoading && !loadingPermissoes && Boolean(permissoesData?.excluir) && !isCoordenador;

  const {
    data: meusNucleos,
    loading: loadingMeusNucleos,
    error: erroMeusNucleos,
    refetch: refetchMeusNucleos,
  } = useQuery<NucleoApi[]>(
    () => (!authLoading && isCoordenador ? coordenadoresApi.getMeusNucleos() : Promise.resolve([])),
    [authLoading, isCoordenador],
  );

  const { data: funcoesRes } = useQuery<FuncaoApi[]>(() => funcoesApi.list(), []);
  const {
    data: nucleosData,
    loading: loadingNucleos,
    error: erroNucleos,
    refetch: refetchNucleos,
  } = useQuery<Paginated<NucleoApi>>(() => nucleosApi.list({ limit: 500 }), []);
  const { data: turmasData } = useQuery<Paginated<TurmaApi>>(() => turmasApi.list({ limit: 500 }), []);
  const { data: vinculosData } = useQuery(() => funcionariosApi.resumoVinculos(), []);

  const funcoes = useMemo(() => funcoesRes ?? [], [funcoesRes]);
  const nucleos = useMemo(() => nucleosData?.data ?? [], [nucleosData]);
  const turmas = useMemo(() => turmasData?.data ?? [], [turmasData]);
  const meusNucleosIds = useMemo(() => (meusNucleos ?? []).map((n) => n.id), [meusNucleos]);

  const nucleoMap = useMemo(
    () => new Map(nucleos.map((n) => [n.id, n])),
    [nucleos],
  );

  const alunosPorGrupoMap = useMemo(() => {
    const mapa = new Map<string, Set<string>>();
    for (const item of vinculosData?.grupoBeneficiarios ?? []) {
      let conj = mapa.get(item.grupoId);
      if (!conj) {
        conj = new Set<string>();
        mapa.set(item.grupoId, conj);
      }
      conj.add(item.beneficiarioId);
    }
    return mapa;
  }, [vinculosData]);

  const alunosPorNucleoMap = useMemo(() => {
    const mapa = new Map<string, string[]>();
    for (const item of vinculosData?.nucleoBeneficiarios ?? []) {
      if (!item.nucleoId) continue;
      const listaAtual = mapa.get(item.nucleoId) ?? [];
      listaAtual.push(item.id);
      mapa.set(item.nucleoId, listaAtual);
    }
    return mapa;
  }, [vinculosData]);

  const nucleosDisponiveisSelect = useMemo(() => {
    const meusSet = new Set(meusNucleosIds);
    return nucleos
      .filter((n) => !isCoordenador || meusSet.has(n.id))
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
  }, [nucleos, isCoordenador, meusNucleosIds, objetoId, estado, cidade, organizacaoId, filtroNucleoGlobal]);

  const temFiltroGlobal =
    objetoId !== "Todos" ||
    estado !== "Todos" ||
    cidade !== "Todas" ||
    organizacaoId !== "Todas" ||
    filtroNucleoGlobal !== "Todos";

  const prontoParaBuscar =
    !authLoading && !loadingNucleos && (!isCoordenador || !loadingMeusNucleos);

  const nucleoIdsEfetivos = useMemo<string[] | undefined>(() => {
    if (!prontoParaBuscar) return undefined;
    const permitidosIds = nucleosDisponiveisSelect.map((n) => n.id);
    if (ativos.nucleoId) {
      return permitidosIds.includes(ativos.nucleoId) ? [ativos.nucleoId] : [];
    }
    if (isCoordenador || temFiltroGlobal) {
      return permitidosIds;
    }
    return undefined;
  }, [prontoParaBuscar, nucleosDisponiveisSelect, ativos.nucleoId, isCoordenador, temFiltroGlobal]);

  const nucleoIdsKey = nucleoIdsEfetivos === undefined ? "*" : nucleoIdsEfetivos.join(",");

  const {
    data: pageData,
    loading: loadingLista,
    error: erroLista,
    refetch: refetchLista,
  } = useQuery<Paginated<FuncionarioApi>>(
    () => {
      if (!prontoParaBuscar) {
        return Promise.resolve({ data: [], total: 0, page: 1, limit: PER_PAGE });
      }
      return funcionariosApi.list({
        busca: ativos.busca || undefined,
        funcaoId: ativos.funcaoId || undefined,
        status: ativos.status || undefined,
        admissaoDe: ativos.admissaoDe || undefined,
        admissaoAte: ativos.admissaoAte || undefined,
        nucleoIds: nucleoIdsEfetivos,
        page: pagina,
        limit: PER_PAGE,
      });
    },
    [
      prontoParaBuscar,
      ativos.busca,
      ativos.funcaoId,
      ativos.status,
      ativos.admissaoDe,
      ativos.admissaoAte,
      nucleoIdsKey,
      pagina,
    ],
  );

  const {
    data: resumoData,
    error: erroResumo,
    refetch: refetchResumo,
  } = useQuery<ResumoFuncionarios>(
    () => {
      if (!prontoParaBuscar) return Promise.resolve(RESUMO_VAZIO);
      return funcionariosApi.resumoGeral({
        busca: ativos.busca || undefined,
        funcaoId: ativos.funcaoId || undefined,
        admissaoDe: ativos.admissaoDe || undefined,
        admissaoAte: ativos.admissaoAte || undefined,
        nucleoIds: nucleoIdsEfetivos,
      });
    },
    [
      prontoParaBuscar,
      ativos.busca,
      ativos.funcaoId,
      ativos.admissaoDe,
      ativos.admissaoAte,
      nucleoIdsKey,
    ],
  );

  const refetchTudo = useCallback(() => {
    refetchLista();
    refetchResumo();
  }, [refetchLista, refetchResumo]);

  const refetchComErro = useCallback(() => {
    if (erroMeusNucleos) refetchMeusNucleos();
    if (erroNucleos) refetchNucleos();
    refetchLista();
    refetchResumo();
  }, [erroMeusNucleos, erroNucleos, refetchMeusNucleos, refetchNucleos, refetchLista, refetchResumo]);

  const resultado = useMemo(() => pageData?.data ?? [], [pageData]);
  const idsDaPagina = useMemo(() => new Set(resultado.map((f) => f.id)), [resultado]);
  const selectedIds = useMemo(
    () => (podeEditar ? rawSelectedIds.filter((id) => idsDaPagina.has(id)) : []),
    [podeEditar, rawSelectedIds, idsDaPagina],
  );

  const loading = !prontoParaBuscar || loadingLista;
  const erroAtual = erroMeusNucleos || erroNucleos || erroLista || erroResumo;
  const total = pageData?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const stats = resumoData ?? RESUMO_VAZIO;

  const limpar = useCallback(() => {
    setFiltros(EMPTY);
    setAtivos(EMPTY);
    setPagina(1);
    setRawSelectedIds([]);
  }, []);

  function setCampo(chave: keyof typeof EMPTY, valor: string) {
    setFiltros((f) => ({ ...f, [chave]: valor }));
  }

  function calcularVinculos(f: FuncionarioApi) {
    const nomeLower = f.nomeCompleto.toLowerCase();
    const turmasDoFuncionario = turmas.filter(
      (t) =>
        t.responsaveis?.includes(f.id) ||
        t.responsaveis?.includes(f.nomeCompleto) ||
        t.responsaveisNomes?.some((r) => r.toLowerCase().includes(nomeLower)),
    );

    const alunosUnicos = new Set<string>();
    for (const t of turmasDoFuncionario) {
      const alunosGrupo = alunosPorGrupoMap.get(t.id);
      if (alunosGrupo) {
        for (const benId of alunosGrupo) alunosUnicos.add(benId);
      }
    }
    if (f.nucleoId) {
      for (const benId of alunosPorNucleoMap.get(f.nucleoId) ?? []) {
        alunosUnicos.add(benId);
      }
    }

    const nucleoNome =
      f.nucleoNome ||
      (f.nucleoId ? nucleoMap.get(f.nucleoId)?.identificacao : undefined) ||
      f.alocadoEm ||
      "—";

    return {
      turmasCount: turmasDoFuncionario.length,
      alunosCount: alunosUnicos.size,
      nucleoNome,
    };
  }

  function exportarCsvFuncionarios(itens: FuncionarioApi[]) {
    if (itens.length === 0) {
      toast.info("Nenhum funcionário para exportar.");
      return;
    }
    const headers = [
      "Matrícula",
      "Nome Completo",
      "CPF",
      "E-mail",
      "Celular",
      "Função",
      "Núcleo / Alocação",
      "Admissão",
      "Status",
      "Turmas",
      "Alunos",
    ];
    const linhas = itens.map((f) => {
      const { turmasCount, alunosCount, nucleoNome } = calcularVinculos(f);
      return [
        f.matricula,
        f.nomeCompleto,
        f.cpf ? formatarCpf(f.cpf) : "",
        f.email ?? "",
        f.celular ? formatarTelefone(f.celular) : "",
        f.funcao ?? "",
        nucleoNome === "—" ? "" : nucleoNome,
        f.dataAdmissao ? formatarData(f.dataAdmissao) : "",
        statusFuncionarioLabel[f.status as StatusFuncionario] ?? f.status,
        turmasCount,
        alunosCount,
      ];
    });
    const hoje = new Date().toISOString().slice(0, 10);
    baixarCsv(`funcionarios-${hoje}.csv`, headers, linhas);
    toast.success(`${itens.length} funcionário(s) exportado(s) em CSV!`);
  }

  async function alterarStatusLote() {
    if (!podeEditar || selectedIds.length === 0 || !novoStatus) return;
    setProcessando(true);
    try {
      const resultados = await Promise.allSettled(
        selectedIds.map((id) => funcionariosApi.update(id, { status: novoStatus })),
      );
      const ok = resultados.filter((r) => r.status === "fulfilled").length;
      const erros = resultados.filter((r): r is PromiseRejectedResult => r.status === "rejected");
      const labelStatus = statusFuncionarioLabel[novoStatus as StatusFuncionario] ?? novoStatus;

      if (ok > 0 && erros.length === 0) {
        toast.success(`Status de ${ok} funcionário(s) alterado para "${labelStatus}".`);
        setModalStatus(false);
        setNovoStatus("");
        setRawSelectedIds([]);
      } else if (ok > 0) {
        toast.error(
          `${ok} alterado(s) e ${erros.length} falharam: ${getMensagemErro(erros[0].reason)}`,
        );
        setModalStatus(false);
        setNovoStatus("");
        setRawSelectedIds([]);
      } else if (erros[0]) {
        toast.error(getMensagemErro(erros[0].reason, "Erro ao alterar status."));
      }
      refetchTudo();
    } finally {
      setProcessando(false);
    }
  }

  const confirmarExclusao = async () => {
    if (!podeExcluir || !funcionarioParaExcluir) return;
    setExcluindo(true);
    try {
      await funcionariosApi.remove(funcionarioParaExcluir.id);
      toast.success(`Funcionário "${funcionarioParaExcluir.nomeCompleto}" excluído com sucesso.`);
      const removidoId = funcionarioParaExcluir.id;
      setFuncionarioParaExcluir(null);
      setRawSelectedIds((prev) => prev.filter((id) => id !== removidoId));
      refetchTudo();
    } catch (err: unknown) {
      toast.error(getMensagemErro(err, "Erro ao excluir funcionário."));
    } finally {
      setExcluindo(false);
    }
  };

  const toggleSelectAll = () => {
    if (!podeEditar) return;
    if (selectedIds.length === resultado.length && resultado.length > 0) {
      setRawSelectedIds([]);
    } else {
      setRawSelectedIds(resultado.map((f) => f.id));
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

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title="Funcionários / RH"
        description="Gestão de professores, instrutores e equipe do projeto"
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <ViewToggle mode={viewMode} onChange={setViewMode} />
            <Button
              variant="secondary"
              onClick={() => exportarCsvFuncionarios(resultado)}
              disabled={loading || resultado.length === 0}
              className="flex items-center gap-2 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Exportar página (CSV)</span>
            </Button>
            {podeCriar && (
              <LinkButton href="/funcionarios/novo">Cadastrar Novo Funcionário</LinkButton>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Admitidos" value={stats.admitidos} tone="sky" icon={UserCheck} />
        <StatCard
          label="Pendentes / Afastamentos"
          value={stats.afastadosPendentes}
          tone="zinc"
          icon={UserMinus}
        />
        <StatCard label="Desligados" value={stats.desligados} tone="red" icon={UserX} />
      </div>

      <FilterBar onClear={limpar}>
        <Field label="Buscar">
          <Input
            placeholder="Nome, matrícula, CPF ou e-mail"
            value={filtros.busca}
            onChange={(e) => setCampo("busca", e.target.value)}
          />
        </Field>
        <Field label="Função">
          <Select value={filtros.funcaoId} onChange={(e) => setCampo("funcaoId", e.target.value)}>
            <option value="">Todas as funções</option>
            {funcoes.map((fn) => (
              <option key={fn.id} value={fn.id}>
                {fn.nome}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Núcleo">
          <Select value={filtros.nucleoId} onChange={(e) => setCampo("nucleoId", e.target.value)}>
            <option value="">Todos os núcleos ({nucleosDisponiveisSelect.length})</option>
            {nucleosDisponiveisSelect.map((n) => (
              <option key={n.id} value={n.id}>
                {n.identificacao}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Status">
          <Select value={filtros.status} onChange={(e) => setCampo("status", e.target.value)}>
            <option value="">Todos os status</option>
            {STATUS_FUNCIONARIO_OPCOES.map((op) => (
              <option key={op.value} value={op.value}>
                {op.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Admissão de">
          <Input
            type="date"
            value={filtros.admissaoDe}
            onChange={(e) => setCampo("admissaoDe", e.target.value)}
          />
        </Field>
        <Field label="Até">
          <Input
            type="date"
            value={filtros.admissaoAte}
            onChange={(e) => setCampo("admissaoAte", e.target.value)}
          />
        </Field>
      </FilterBar>

      <Card>
        {erroAtual && (
          <div className="m-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Erro ao carregar funcionários: {erroAtual}</span>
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
                      : "Nenhum funcionário encontrado."}
                  </div>
                ) : (
                  resultado.map((f) => {
                    const isSelected = selectedIds.includes(f.id);
                    const { turmasCount, alunosCount, nucleoNome } = calcularVinculos(f);

                    return (
                      <div
                        key={f.id}
                        className={`group relative overflow-hidden rounded-2xl border transition-all flex flex-col justify-between gap-3.5 p-4 ${
                          isSelected
                            ? "border-sky-500 bg-sky-50/30 ring-2 ring-sky-500/20 shadow-xs"
                            : "border-zinc-200 bg-white hover:border-zinc-300 hover:shadow-xs"
                        }`}
                      >
                        {podeEditar && (
                          <label
                            className={`absolute top-0 left-0 z-10 flex h-8 w-9 items-center justify-center rounded-br-xl border-r border-b transition-all cursor-pointer ${
                              isSelected
                                ? "bg-sky-600 border-sky-600 text-white shadow-2xs"
                                : "bg-zinc-100/90 border-zinc-200/80 text-zinc-400 group-hover:bg-zinc-200/80 group-hover:border-zinc-300"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectOne(f.id)}
                              className="sr-only"
                            />
                            <Check
                              className={`h-4 w-4 stroke-[3] transition-transform ${
                                isSelected
                                  ? "scale-100 text-white"
                                  : "scale-85 text-zinc-400 opacity-60 group-hover:opacity-100"
                              }`}
                            />
                          </label>
                        )}

                        <div
                          className={`flex items-start justify-between gap-2 ${
                            podeEditar ? "pl-7" : ""
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 mb-0.5">
                              <span className="rounded-md bg-violet-100 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-violet-800">
                                Pessoal
                              </span>
                              <span className="text-[10px] font-mono text-zinc-400 font-semibold">
                                {f.matricula}
                              </span>
                            </div>
                            <Link
                              href={`/funcionarios/${f.id}`}
                              className="font-bold text-zinc-900 text-sm hover:text-sky-600 hover:underline block truncate"
                            >
                              {f.nomeCompleto}
                            </Link>
                          </div>
                          <StatusFuncionarioBadge
                            funcionarioId={f.id}
                            statusAtual={f.status}
                            disabled={!podeEditar}
                            onStatusChange={refetchTudo}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs text-zinc-600 border-t border-zinc-100 pt-2">
                          <div>
                            Função:{" "}
                            <strong className="text-zinc-800 block truncate">
                              {f.funcao || "—"}
                            </strong>
                          </div>
                          <div>
                            Alocação:{" "}
                            <strong className="text-zinc-800 block truncate">
                              {nucleoNome}
                            </strong>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-[11px] border-t border-zinc-100 pt-2.5">
                          <div className="flex items-center gap-1.5 rounded-md bg-sky-50 px-2 py-1.5 text-sky-800 border border-sky-100 font-semibold">
                            <span className="h-2 w-2 rounded-full bg-sky-500 shrink-0" />
                            <span className="truncate">{turmasCount} Turma(s)</span>
                          </div>

                          <div className="flex items-center gap-1.5 rounded-md bg-amber-50 px-2 py-1.5 text-amber-800 border border-amber-100 font-semibold">
                            <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" />
                            <span className="truncate">{alunosCount} Aluno(s)</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100/60 pt-2.5">
                          <div className="flex items-center gap-2">
                            <Link
                              href={`/funcionarios/${f.id}/ponto`}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100 transition-colors shadow-2xs"
                            >
                              <Clock className="h-3.5 w-3.5" />
                              Ponto
                            </Link>
                            <Link
                              href={`/funcionarios/${f.id}`}
                              className="text-xs font-medium text-zinc-500 hover:text-sky-600 hover:underline"
                            >
                              Ficha
                            </Link>
                          </div>

                          <div className="flex items-center gap-2">
                            {podeEditar && (
                              <Link
                                href={`/funcionarios/${f.id}/editar`}
                                className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 transition-colors shadow-2xs"
                              >
                                Editar
                              </Link>
                            )}

                            {podeExcluir && (
                              <button
                                type="button"
                                onClick={() => setFuncionarioParaExcluir(f)}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 transition-colors shadow-2xs cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Excluir
                              </button>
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
                      <th className="px-5 py-3">Matrícula</th>
                      <th className="px-5 py-3">Nome</th>
                      <th className="px-5 py-3">Função</th>
                      <th className="px-5 py-3">Núcleo / Alocação</th>
                      <th className="px-5 py-3 text-center">Turmas</th>
                      <th className="px-5 py-3 text-center">Alunos</th>
                      <th className="px-5 py-3">Status</th>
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
                            : "Nenhum funcionário encontrado."}
                        </td>
                      </tr>
                    ) : (
                      resultado.map((f) => {
                        const isSelected = selectedIds.includes(f.id);
                        const { turmasCount, alunosCount, nucleoNome } = calcularVinculos(f);

                        return (
                          <tr
                            key={f.id}
                            className={`border-b border-zinc-100 last:border-0 hover:bg-zinc-50 ${
                              isSelected ? "bg-sky-50/30" : ""
                            }`}
                          >
                            {podeEditar && (
                              <td className="px-4 py-3">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleSelectOne(f.id)}
                                  className="h-4 w-4 rounded border-zinc-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                                />
                              </td>
                            )}
                            <td className="px-5 py-3 text-zinc-500 font-mono text-xs">
                              {f.matricula}
                            </td>
                            <td className="px-5 py-3 font-medium text-zinc-900">
                              <Link
                                href={`/funcionarios/${f.id}`}
                                className="hover:text-sky-600 hover:underline"
                              >
                                {f.nomeCompleto}
                              </Link>
                            </td>
                            <td className="px-5 py-3 text-zinc-600">{f.funcao || "—"}</td>
                            <td className="px-5 py-3 text-zinc-600">{nucleoNome}</td>
                            <td className="px-5 py-3 text-center font-semibold text-sky-700">
                              {turmasCount}
                            </td>
                            <td className="px-5 py-3 text-center font-semibold text-amber-700">
                              {alunosCount}
                            </td>
                            <td className="px-5 py-3">
                              <StatusFuncionarioBadge
                                funcionarioId={f.id}
                                statusAtual={f.status}
                                disabled={!podeEditar}
                                onStatusChange={refetchTudo}
                              />
                            </td>
                            <td className="px-5 py-3 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <Link
                                  href={`/funcionarios/${f.id}`}
                                  className="text-xs font-medium text-zinc-600 hover:text-sky-600 hover:underline"
                                >
                                  Ficha
                                </Link>
                                <span className="text-zinc-300">|</span>
                                <Link
                                  href={`/funcionarios/${f.id}/ponto`}
                                  className="text-xs font-bold text-indigo-600 hover:underline"
                                >
                                  Ponto
                                </Link>
                                {podeEditar && (
                                  <>
                                    <span className="text-zinc-300">|</span>
                                    <Link
                                      href={`/funcionarios/${f.id}/editar`}
                                      className="text-xs font-semibold text-sky-600 hover:underline"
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
                                      onClick={() => setFuncionarioParaExcluir(f)}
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

      {funcionarioParaExcluir && podeExcluir && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-zinc-900">Excluir Funcionário</h3>
                <p className="text-xs text-zinc-500">Esta ação moverá o funcionário para a lixeira.</p>
              </div>
            </div>

            <p className="text-sm text-zinc-600">
              Tem certeza que deseja excluir o funcionário <strong>{funcionarioParaExcluir.nomeCompleto}</strong>?
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setFuncionarioParaExcluir(null)}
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
            onClick={() => setModalStatus(true)}
            disabled={processando}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white transition-all shadow-xs disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Alterar Status</span>
          </button>

          <button
            type="button"
            onClick={() =>
              exportarCsvFuncionarios(resultado.filter((f) => selectedIds.includes(f.id)))
            }
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exportar</span>
          </button>
        </BulkActionsBar>
      )}

      {modalStatus && podeEditar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 mb-2">
              Alterar Status de {selectedIds.length} Funcionário(s)
            </h3>
            <p className="text-xs text-zinc-500 mb-4">
              Selecione o novo status que será aplicado aos funcionários selecionados.
            </p>
            <Select
              value={novoStatus}
              onChange={(e) => setNovoStatus(e.target.value)}
            >
              <option value="">Selecione o novo status...</option>
              {STATUS_FUNCIONARIO_OPCOES.map((op) => (
                <option key={op.value} value={op.value}>
                  {op.label}
                </option>
              ))}
            </Select>
            <div className="flex gap-3 mt-5">
              <button
                type="button"
                onClick={() => setModalStatus(false)}
                disabled={processando}
                className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-sm font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={alterarStatusLote}
                disabled={!novoStatus || processando}
                className="flex-1 rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {processando ? "Salvando..." : "Confirmar Alteração"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
