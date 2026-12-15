"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRightLeft,
  Check,
  Clock,
  Download,
  RefreshCw,
  RotateCcw,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { StatusBeneficiarioBadge } from "@/components/beneficiarios/StatusBeneficiarioBadge";
import { useAuth } from "@/components/providers/AuthProvider";
import { useDicionario } from "@/components/providers/DictionaryProvider";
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
import { coordenadoresApi } from "@/lib/api/coordenadores";
import {
  atividadesApi,
  beneficiariosApi,
  nucleosApi,
  turmasApi,
  type AtividadeApi,
  type BeneficiarioApi,
  type NucleoApi,
  type Paginated,
  type QP,
  type TurmaApi,
} from "@/lib/api/services";
import { useQuery } from "@/lib/hooks/useQuery";
import {
  normalizarTipoMatricula,
  STATUS_BENEFICIARIO_OPCOES,
  statusBeneficiarioLabel,
  TIPO_MATRICULA_OPCOES,
  tipoMatriculaLabel,
  tipoMatriculaTone,
} from "@/lib/status";
import { createClient } from "@/lib/supabase/client";
import type { StatusBeneficiario } from "@/lib/types";
import { baixarCsv, formatarData, formatarIdadeSegura, getMensagemErro } from "@/lib/utils";

const PER_PAGE = 15;
const EMPTY = {
  nome: "",
  matricula: "",
  cpf: "",
  status: "",
  atividadeId: "",
  tipoMatricula: "",
  nucleoId: "",
  idadeMin: "",
  idadeMax: "",
};

type FiltrosBeneficiario = typeof EMPTY;

export default function BeneficiariosPage() {
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();
  const { t } = useDicionario();
  const {
    objetoId: locObjetoId,
    estado: locEstado,
    cidade: locCidade,
    organizacaoId: locOrganizacaoId,
    nucleoId: locNucleoId,
  } = useLocationFilter();

  const isCoordenador = Boolean(user?.isCoordenador);

  const termoBeneficiario = t("beneficiario", "Beneficiário");
  const termoBeneficiarios = t("beneficiario", "Beneficiários", true);
  const termoTurma = t("turma", "Turma");
  const termoLocal = t("local", "Núcleo");
  const termoAtividade = t("atividade", "Atividade");

  const [filtros, setFiltros] = useState<FiltrosBeneficiario>(EMPTY);
  const [ativos, setAtivos] = useState<FiltrosBeneficiario>(EMPTY);
  const [pagina, setPagina] = useState(1);
  const [viewMode, setViewMode] = useState<ViewMode>("cards");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [beneficiarioParaExcluir, setBeneficiarioParaExcluir] = useState<BeneficiarioApi | null>(null);
  const [excluindo, setExcluindo] = useState(false);

  const [processando, setProcessando] = useState(false);
  const [modalStatus, setModalStatus] = useState(false);
  const [novoStatus, setNovoStatus] = useState<StatusBeneficiario | "">("");
  const [modalMatricular, setModalMatricular] = useState(false);
  const [turmaDestinoId, setTurmaDestinoId] = useState("");

  const [permissoes, setPermissoes] = useState({
    criar: false,
    editar: false,
    excluir: false,
  });

  useEffect(() => {
    let ativo = true;
    if (authLoading || !user) {
      return () => {
        ativo = false;
      };
    }

    const sb = createClient();
    Promise.all([
      sb.rpc("has_permissao", { p_modulo: "beneficiarios", p_acao: "criar" }),
      sb.rpc("has_permissao", { p_modulo: "beneficiarios", p_acao: "editar" }),
      sb.rpc("has_permissao", { p_modulo: "beneficiarios", p_acao: "excluir" }),
    ])
      .then(([resCriar, resEditar, resExcluir]) => {
        if (!ativo) return;
        setPermissoes({
          criar: Boolean(resCriar.data) && !user.isCoordenador,
          editar: Boolean(resEditar.data) && !user.isCoordenador,
          excluir: Boolean(resExcluir.data) && !user.isCoordenador,
        });
      })
      .catch(() => {
        if (!ativo) return;
        setPermissoes({ criar: false, editar: false, excluir: false });
      });

    return () => {
      ativo = false;
    };
  }, [authLoading, user]);

  useEffect(() => {
    const mudou = (Object.keys(EMPTY) as Array<keyof FiltrosBeneficiario>).some(
      (k) => filtros[k] !== ativos[k],
    );
    if (!mudou) return;
    const timer = setTimeout(() => {
      setPagina(1);
      setAtivos(filtros);
      setSelectedIds([]);
    }, 300);
    return () => clearTimeout(timer);
  }, [filtros, ativos]);

  const {
    data: meusNucleos,
    loading: loadingMeusNucleos,
    error: erroMeusNucleos,
  } = useQuery<NucleoApi[]>(
    () => (!authLoading && isCoordenador ? coordenadoresApi.getMeusNucleos() : Promise.resolve([])),
    [authLoading, isCoordenador],
  );
  const meusNucleosIds = useMemo(() => (meusNucleos ?? []).map((n) => n.id), [meusNucleos]);

  const temFiltroGeoOuOrg =
    locObjetoId !== "Todos" ||
    locOrganizacaoId !== "Todas" ||
    locEstado !== "Todos" ||
    locCidade !== "Todas";

  const {
    data: nucleosData,
    loading: loadingNucleos,
    error: erroNucleos,
  } = useQuery<Paginated<NucleoApi>>(
    () =>
      nucleosApi.list({
        limit: 500,
        objetoId: locObjetoId !== "Todos" ? locObjetoId : undefined,
        organizacaoId: locOrganizacaoId !== "Todas" ? locOrganizacaoId : undefined,
        estado: locEstado !== "Todos" ? locEstado : undefined,
        cidadeExata: locCidade !== "Todas" ? locCidade : undefined,
      }),
    [locObjetoId, locOrganizacaoId, locEstado, locCidade],
  );

  const { data: atividadesData, error: erroAtividades } = useQuery<Paginated<AtividadeApi>>(
    () => atividadesApi.list({ limit: 500 }),
    [],
  );

  const nucleosPermitidos = useMemo(() => {
    const lista = nucleosData?.data ?? [];
    if (!isCoordenador) return lista;
    const meusSet = new Set(meusNucleosIds);
    return lista.filter((n) => meusSet.has(n.id));
  }, [nucleosData, isCoordenador, meusNucleosIds]);

  const nucleosPermitidosIds = useMemo(
    () => nucleosPermitidos.map((n) => n.id),
    [nucleosPermitidos],
  );

  const { data: turmasData, error: erroTurmas } = useQuery<Paginated<TurmaApi>>(
    () => {
      if (authLoading || (isCoordenador && loadingMeusNucleos) || loadingNucleos) {
        return Promise.resolve({ data: [], total: 0, page: 1, limit: 500 });
      }
      if (locNucleoId !== "Todos") {
        if (!nucleosPermitidosIds.includes(locNucleoId)) {
          return Promise.resolve({ data: [], total: 0, page: 1, limit: 500 });
        }
        return turmasApi.list({ nucleoId: locNucleoId, limit: 500 });
      }
      if (isCoordenador || temFiltroGeoOuOrg) {
        if (nucleosPermitidosIds.length === 0) {
          return Promise.resolve({ data: [], total: 0, page: 1, limit: 500 });
        }
        return turmasApi.list({ nucleoIds: nucleosPermitidosIds, limit: 500 });
      }
      return turmasApi.list({ limit: 500 });
    },
    [
      authLoading,
      isCoordenador,
      loadingMeusNucleos,
      loadingNucleos,
      locNucleoId,
      temFiltroGeoOuOrg,
      nucleosPermitidosIds,
    ],
  );

  const atividades = atividadesData?.data ?? [];
  const turmasDisponiveis = useMemo(
    () =>
      (turmasData?.data ?? []).filter(
        (turmaItem) => turmaItem.tipo !== "operacional" && !turmaItem.atividade?.usoInterno,
      ),
    [turmasData],
  );

  const filtrosQuery = useMemo(() => {
    let conflito = false;
    let nucleoIdEfetivo: string | undefined;
    let nucleoIdsEfetivo: string[] | undefined;

    if (locNucleoId !== "Todos" && ativos.nucleoId && locNucleoId !== ativos.nucleoId) {
      conflito = true;
    } else if (locNucleoId !== "Todos") {
      if (!nucleosPermitidosIds.includes(locNucleoId)) conflito = true;
      else nucleoIdEfetivo = locNucleoId;
    } else if (ativos.nucleoId) {
      if (!nucleosPermitidosIds.includes(ativos.nucleoId)) conflito = true;
      else nucleoIdEfetivo = ativos.nucleoId;
    } else if (isCoordenador || temFiltroGeoOuOrg) {
      if (nucleosPermitidosIds.length === 0) conflito = true;
      else nucleoIdsEfetivo = nucleosPermitidosIds;
    }

    return {
      conflito,
      params: {
        nome: ativos.nome.trim() || undefined,
        matricula: ativos.matricula.trim() || undefined,
        cpf: ativos.cpf.trim() || undefined,
        status: ativos.status || undefined,
        atividadeId: ativos.atividadeId || undefined,
        tipoMatricula: ativos.tipoMatricula || undefined,
        nucleoId: nucleoIdEfetivo,
        nucleoIds: nucleoIdsEfetivo,
        idadeMin: ativos.idadeMin || undefined,
        idadeMax: ativos.idadeMax || undefined,
      } satisfies QP,
    };
  }, [ativos, locNucleoId, nucleosPermitidosIds, isCoordenador, temFiltroGeoOuOrg]);

  const aguardandoDependencias =
    authLoading || (isCoordenador && loadingMeusNucleos) || loadingNucleos;

  const {
    data: pageData,
    loading: loadingLista,
    error: erroLista,
    refetch: refetchLista,
  } = useQuery<Paginated<BeneficiarioApi>>(
    () => {
      if (aguardandoDependencias) {
        return Promise.resolve({ data: [], total: 0, page: pagina, limit: PER_PAGE });
      }
      if (filtrosQuery.conflito) {
        return Promise.resolve({ data: [], total: 0, page: 1, limit: PER_PAGE });
      }
      return beneficiariosApi.list({
        ...filtrosQuery.params,
        page: pagina,
        limit: PER_PAGE,
      });
    },
    [aguardandoDependencias, filtrosQuery, pagina],
  );

  const {
    data: resumo,
    loading: loadingResumo,
    error: erroResumo,
    refetch: refetchResumo,
  } = useQuery<{ total: number; ativos: number; pendentes: number; inativos: number }>(
    () => {
      if (aguardandoDependencias || filtrosQuery.conflito) {
        return Promise.resolve({ total: 0, ativos: 0, pendentes: 0, inativos: 0 });
      }
      return beneficiariosApi.resumo(filtrosQuery.params);
    },
    [aguardandoDependencias, filtrosQuery],
  );

  const resultado = useMemo(() => pageData?.data ?? [], [pageData]);
  const validSelectedIds = useMemo(
    () => selectedIds.filter((id) => resultado.some((b) => b.id === id)),
    [selectedIds, resultado],
  );

  const total = pageData?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const carregando = aguardandoDependencias || loadingLista || loadingResumo;
  const erroAtual =
    erroLista || erroResumo || erroMeusNucleos || erroNucleos || erroAtividades || erroTurmas;

  const ativosExibidos =
    ativos.status && ativos.status !== "ativo" ? 0 : (resumo?.ativos ?? 0);
  const pendentesExibidos =
    ativos.status && ativos.status !== "pendente" ? 0 : (resumo?.pendentes ?? 0);

  function recarregarTudo() {
    refetchLista();
    refetchResumo();
  }

  function atualizarFiltroImediato(parcial: Partial<FiltrosBeneficiario>) {
    const prox = { ...filtros, ...parcial };
    setFiltros(prox);
    setAtivos(prox);
    setPagina(1);
    setSelectedIds([]);
  }

  function aplicar() {
    setAtivos(filtros);
    setPagina(1);
    setSelectedIds([]);
  }

  function limpar() {
    setFiltros(EMPTY);
    setAtivos(EMPTY);
    setPagina(1);
    setSelectedIds([]);
  }

  async function alterarStatusLote() {
    if (!permissoes.editar || validSelectedIds.length === 0 || !novoStatus) return;
    setProcessando(true);
    try {
      await Promise.all(
        validSelectedIds.map((id) => beneficiariosApi.update(id, { status: novoStatus })),
      );
      const labelNovo = statusBeneficiarioLabel[novoStatus] ?? novoStatus;
      toast.success(
        `Status de ${validSelectedIds.length} ${termoBeneficiarios.toLowerCase()} alterado para "${labelNovo}".`,
      );
      setModalStatus(false);
      setNovoStatus("");
      setSelectedIds([]);
      recarregarTudo();
    } catch (err: unknown) {
      toast.error("Erro ao alterar status: " + getMensagemErro(err, "Erro desconhecido"));
    } finally {
      setProcessando(false);
    }
  }

  async function matricularEmTurmaLote() {
    if (!permissoes.editar || validSelectedIds.length === 0 || !turmaDestinoId) return;
    setProcessando(true);
    try {
      await Promise.all(validSelectedIds.map((id) => turmasApi.matricular(turmaDestinoId, id)));
      toast.success(
        `${validSelectedIds.length} ${termoBeneficiarios.toLowerCase()} matriculado(s) no(a) ${termoTurma.toLowerCase()} com sucesso.`,
      );
      setModalMatricular(false);
      setTurmaDestinoId("");
      setSelectedIds([]);
      recarregarTudo();
    } catch (err: unknown) {
      toast.error(
        `Erro ao matricular ${termoBeneficiarios.toLowerCase()}: ` +
          getMensagemErro(err, "Erro desconhecido"),
      );
    } finally {
      setProcessando(false);
    }
  }

  async function confirmarExclusao() {
    if (!beneficiarioParaExcluir || !permissoes.excluir) return;
    setExcluindo(true);
    try {
      await beneficiariosApi.remove(beneficiarioParaExcluir.id);
      toast.success(`${termoBeneficiario} "${beneficiarioParaExcluir.nomeCompleto}" excluído(a).`);
      setBeneficiarioParaExcluir(null);
      setSelectedIds((prev) => prev.filter((id) => id !== beneficiarioParaExcluir.id));
      recarregarTudo();
    } catch (err: unknown) {
      toast.error(
        `Erro ao excluir ${termoBeneficiario.toLowerCase()}: ` +
          getMensagemErro(err, "Ocorreu um erro."),
      );
    } finally {
      setExcluindo(false);
    }
  }

  function exportarSelecionadosCsv() {
    const selecionados = resultado.filter((b) => validSelectedIds.includes(b.id));
    if (selecionados.length === 0) return;

    baixarCsv(
      "beneficiarios_selecionados.csv",
      [
        "Matrícula",
        "Nome Completo",
        "Status",
        "Idade",
        "Data Nascimento",
        "Tipo Matrícula",
        "CPF",
        "CPF Responsável",
        "Celular",
        termoLocal,
        "Vínculos",
      ],
      selecionados.map((b) => {
        const vinculosTexto =
          b.turmasInfo && b.turmasInfo.length > 0
            ? b.turmasInfo
                .map((ti) => [ti.nucleoNome, ti.atividadeNome, ti.turmaNome].filter(Boolean).join(" / "))
                .join(" | ")
            : b.nucleoNome ?? "";
        return [
          b.matricula,
          b.nomeCompleto,
          statusBeneficiarioLabel[b.status as StatusBeneficiario] ?? b.status,
          formatarIdadeSegura(b.dataNascimento),
          formatarData(b.dataNascimento),
          tipoMatriculaLabel[normalizarTipoMatricula(b.tipoMatricula)],
          b.cpf ?? "",
          b.cpfResponsavel ?? "",
          b.celular ?? "",
          b.nucleoNome ?? "",
          vinculosTexto,
        ];
      }),
    );
    toast.success(`${selecionados.length} registro(s) exportado(s).`);
  }

  function toggleSelectAll() {
    if (validSelectedIds.length === resultado.length && resultado.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(resultado.map((b) => b.id));
    }
  }

  function toggleSelectOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  }

  const allSelected = resultado.length > 0 && validSelectedIds.length === resultado.length;

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title={termoBeneficiarios}
        description={`Listagem geral de ${termoBeneficiarios.toLowerCase()} cadastrados no projeto`}
        actions={
          <div className="flex items-center gap-3">
            <ViewToggle mode={viewMode} onChange={setViewMode} />
            {permissoes.criar && (
              <LinkButton href="/beneficiarios/novo">{`Novo(a) ${termoBeneficiario}`}</LinkButton>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Total encontrado"
          value={carregando ? "—" : total}
          tone="sky"
          icon={Users}
        />
        <StatCard
          label="Ativos no filtro"
          value={carregando ? "—" : ativosExibidos}
          tone="green"
          icon={UserCheck}
        />
        <StatCard
          label="Pendentes no filtro"
          value={carregando ? "—" : pendentesExibidos}
          tone="zinc"
          icon={Clock}
        />
      </div>

      <FilterBar onFilter={aplicar} onClear={limpar}>
        <Field label="Nome / CPF">
          <Input
            placeholder="Nome, matrícula ou CPF..."
            value={filtros.nome}
            onChange={(e) => setFiltros((f) => ({ ...f, nome: e.target.value }))}
          />
        </Field>
        <Field label="Matrícula">
          <Input
            placeholder="000000"
            value={filtros.matricula}
            onChange={(e) => setFiltros((f) => ({ ...f, matricula: e.target.value }))}
          />
        </Field>
        <Field label="CPF (aluno/resp.)">
          <Input
            placeholder="000.000.000-00"
            value={filtros.cpf}
            onChange={(e) => setFiltros((f) => ({ ...f, cpf: e.target.value }))}
          />
        </Field>
        <Field label="Status">
          <Select
            value={filtros.status}
            onChange={(e) => atualizarFiltroImediato({ status: e.target.value })}
          >
            <option value="">Todos</option>
            {STATUS_BENEFICIARIO_OPCOES.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={termoAtividade}>
          <Select
            value={filtros.atividadeId}
            onChange={(e) => atualizarFiltroImediato({ atividadeId: e.target.value })}
          >
            <option value="">Todas</option>
            {atividades.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nome}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Tipo de matrícula">
          <Select
            value={filtros.tipoMatricula}
            onChange={(e) => atualizarFiltroImediato({ tipoMatricula: e.target.value })}
          >
            <option value="">Todos</option>
            {TIPO_MATRICULA_OPCOES.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={termoLocal}>
          <Select
            value={filtros.nucleoId}
            onChange={(e) => atualizarFiltroImediato({ nucleoId: e.target.value })}
          >
            <option value="">Todos</option>
            {nucleosPermitidos.map((n) => (
              <option key={n.id} value={n.id}>
                {n.identificacao}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Idade mínima">
          <Input
            type="number"
            min={0}
            value={filtros.idadeMin}
            onChange={(e) => setFiltros((f) => ({ ...f, idadeMin: e.target.value }))}
          />
        </Field>
        <Field label="Idade máxima">
          <Input
            type="number"
            min={0}
            value={filtros.idadeMax}
            onChange={(e) => setFiltros((f) => ({ ...f, idadeMax: e.target.value }))}
          />
        </Field>
      </FilterBar>

      <Card>
        {erroAtual ? (
          <div className="flex flex-col items-center justify-center gap-3 px-5 py-10 text-center">
            <div className="flex items-center gap-2 text-sm font-medium text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Erro ao carregar {termoBeneficiarios.toLowerCase()}: {erroAtual}</span>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={recarregarTudo}>
              <RotateCcw className="h-3.5 w-3.5" />
              Tentar novamente
            </Button>
          </div>
        ) : carregando ? (
          <div className="px-5 py-10 text-center text-sm text-zinc-400">Carregando…</div>
        ) : (
          <>
            {viewMode === "cards" ? (
              <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {resultado.length === 0 ? (
                  <div className="col-span-full px-5 py-8 text-center text-sm text-zinc-400">
                    {`Nenhum(a) ${termoBeneficiario.toLowerCase()} encontrado(a).`}
                  </div>
                ) : (
                  resultado.map((b) => {
                    const isSelected = validSelectedIds.includes(b.id);
                    return (
                      <div
                        key={b.id}
                        className={`group relative overflow-hidden rounded-2xl border transition-all flex flex-col justify-between gap-3 p-4 ${
                          isSelected
                            ? "border-sky-500 bg-sky-50/30 ring-2 ring-sky-500/20 shadow-xs"
                            : "border-zinc-200 bg-white hover:border-zinc-300 hover:shadow-xs"
                        }`}
                      >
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
                            onChange={() => toggleSelectOne(b.id)}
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

                        <div className="flex items-start justify-between gap-2 pl-7">
                          <div>
                            <span className="text-[10px] font-mono font-semibold text-zinc-400 block">
                              {b.matricula}
                            </span>
                            <Link
                              href={`/beneficiarios/${b.id}`}
                              className="font-bold text-zinc-900 text-sm hover:text-sky-600"
                            >
                              {b.nomeCompleto}
                            </Link>
                          </div>
                          <StatusBeneficiarioBadge
                            beneficiarioId={b.id}
                            statusAtual={b.status}
                            disabled={!permissoes.editar}
                            onStatusChange={recarregarTudo}
                          />
                        </div>

                        <div className="flex items-center justify-between text-xs text-zinc-500 border-t border-zinc-100 pt-2">
                          <span>
                            Idade:{" "}
                            <strong className="text-zinc-700">
                              {formatarIdadeSegura(b.dataNascimento)}
                            </strong>
                          </span>
                          <Badge tone={tipoMatriculaTone[normalizarTipoMatricula(b.tipoMatricula)]}>
                            {tipoMatriculaLabel[normalizarTipoMatricula(b.tipoMatricula)]}
                          </Badge>
                        </div>

                        <div className="flex flex-col gap-1.5 border-t border-zinc-100 pt-2 text-xs">
                          {b.turmasInfo && b.turmasInfo.length > 0 ? (
                            b.turmasInfo.map((turmaInfoItem, idx) => (
                              <div
                                key={idx}
                                className="flex flex-col gap-1 rounded-lg bg-zinc-50/80 p-2 border border-zinc-100"
                              >
                                {turmaInfoItem.nucleoNome && (
                                  <div className="flex items-center gap-1.5 text-zinc-600">
                                    <span className="shrink-0 rounded-md bg-violet-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-violet-700">
                                      {termoLocal}
                                    </span>
                                    <span className="font-medium truncate text-zinc-800">
                                      {turmaInfoItem.nucleoNome}
                                    </span>
                                  </div>
                                )}
                                {turmaInfoItem.atividadeNome && (
                                  <div className="flex items-center gap-1.5 text-zinc-600">
                                    <span className="shrink-0 rounded-md bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-700">
                                      {termoAtividade}
                                    </span>
                                    <span className="font-medium truncate text-zinc-800">
                                      {turmaInfoItem.atividadeNome}
                                    </span>
                                  </div>
                                )}
                                {turmaInfoItem.turmaNome && (
                                  <div className="flex items-center gap-1.5 text-zinc-600">
                                    <span className="shrink-0 rounded-md bg-sky-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-sky-700">
                                      {termoTurma}
                                    </span>
                                    <span className="font-medium truncate text-zinc-800">
                                      {turmaInfoItem.turmaNome}
                                    </span>
                                  </div>
                                )}
                              </div>
                            ))
                          ) : b.nucleoNome ? (
                            <div className="flex items-center gap-1.5 rounded-lg bg-zinc-50/80 p-2 border border-zinc-100">
                              <span className="shrink-0 rounded-md bg-violet-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-violet-700">
                                {termoLocal}
                              </span>
                              <span className="font-medium truncate text-zinc-800">
                                {b.nucleoNome}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[11px] italic text-zinc-400">Sem vínculo ativo</span>
                          )}
                        </div>

                        <div className="flex items-center justify-end gap-3 pt-2 border-t border-zinc-100/80 text-xs">
                          <Link
                            href={`/beneficiarios/${b.id}`}
                            className="font-medium text-sky-600 hover:underline"
                          >
                            Ficha
                          </Link>
                          {permissoes.editar && (
                            <>
                              <span className="text-zinc-200">|</span>
                              <Link
                                href={`/beneficiarios/${b.id}/editar`}
                                className="font-medium text-zinc-700 hover:text-sky-600 hover:underline"
                              >
                                Editar
                              </Link>
                            </>
                          )}
                          {permissoes.excluir && (
                            <>
                              <span className="text-zinc-200">|</span>
                              <button
                                type="button"
                                onClick={() => setBeneficiarioParaExcluir(b)}
                                className="flex items-center gap-1 font-medium text-red-600 hover:text-red-700 hover:underline cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Excluir</span>
                              </button>
                            </>
                          )}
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
                      <th className="px-4 py-3 w-10">
                        <input
                          type="checkbox"
                          checked={allSelected}
                          onChange={toggleSelectAll}
                          className="h-4 w-4 rounded border-zinc-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                        />
                      </th>
                      <th className="px-5 py-3">Matrícula</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Nome</th>
                      <th className="px-5 py-3">{`Vínculos (${termoLocal} / ${termoTurma})`}</th>
                      <th className="px-5 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resultado.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-5 py-8 text-center text-sm text-zinc-400">
                          {`Nenhum(a) ${termoBeneficiario.toLowerCase()} encontrado(a).`}
                        </td>
                      </tr>
                    ) : (
                      resultado.map((b) => {
                        const isSelected = validSelectedIds.includes(b.id);
                        return (
                          <tr
                            key={b.id}
                            className={`border-b border-zinc-100 last:border-0 hover:bg-zinc-50 ${
                              isSelected ? "bg-sky-50/30" : ""
                            }`}
                          >
                            <td className="px-4 py-3">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleSelectOne(b.id)}
                                className="h-4 w-4 rounded border-zinc-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                              />
                            </td>
                            <td className="px-5 py-3 text-zinc-500">{b.matricula}</td>
                            <td className="px-5 py-3">
                              <StatusBeneficiarioBadge
                                beneficiarioId={b.id}
                                statusAtual={b.status}
                                disabled={!permissoes.editar}
                                onStatusChange={recarregarTudo}
                              />
                            </td>
                            <td className="px-5 py-3">
                              <div className="flex flex-col gap-1">
                                <div className="flex items-center gap-2">
                                  <Link
                                    href={`/beneficiarios/${b.id}`}
                                    className="font-medium text-sky-600 hover:underline"
                                  >
                                    {b.nomeCompleto}
                                  </Link>
                                  <Badge tone={tipoMatriculaTone[normalizarTipoMatricula(b.tipoMatricula)]}>
                                    {tipoMatriculaLabel[normalizarTipoMatricula(b.tipoMatricula)]}
                                  </Badge>
                                </div>
                                <span className="text-xs text-zinc-400">
                                  {formatarIdadeSegura(b.dataNascimento)}
                                </span>
                              </div>
                            </td>
                            <td className="px-5 py-3 text-xs">
                              {b.turmasInfo && b.turmasInfo.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {b.turmasInfo.map((ti, idx) => (
                                    <span
                                      key={idx}
                                      className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700"
                                    >
                                      {[ti.nucleoNome, ti.atividadeNome, ti.turmaNome]
                                        .filter(Boolean)
                                        .join(" · ")}
                                    </span>
                                  ))}
                                </div>
                              ) : b.nucleoNome ? (
                                <span className="text-zinc-600">{b.nucleoNome}</span>
                              ) : (
                                <span className="text-zinc-400 italic">—</span>
                              )}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <div className="flex items-center justify-end gap-2 text-xs">
                                <Link
                                  href={`/beneficiarios/${b.id}`}
                                  className="text-sky-600 font-medium hover:underline"
                                >
                                  Ficha
                                </Link>
                                {permissoes.editar && (
                                  <>
                                    <span className="text-zinc-300">|</span>
                                    <Link
                                      href={`/beneficiarios/${b.id}/editar`}
                                      className="text-zinc-600 font-medium hover:underline"
                                    >
                                      Editar
                                    </Link>
                                  </>
                                )}
                                {permissoes.excluir && (
                                  <>
                                    <span className="text-zinc-300">|</span>
                                    <button
                                      type="button"
                                      onClick={() => setBeneficiarioParaExcluir(b)}
                                      className="text-red-600 font-medium hover:underline cursor-pointer"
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

            {total > 0 && (
              <Pagination
                currentPage={pagina}
                totalPages={totalPages}
                totalItems={total}
                itemsPerPage={PER_PAGE}
                onPageChange={(novaPagina) => {
                  setPagina(novaPagina);
                  setSelectedIds([]);
                }}
              />
            )}
          </>
        )}
      </Card>

      {beneficiarioParaExcluir && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-zinc-900">{`Excluir ${termoBeneficiario}`}</h3>
                <p className="text-xs text-zinc-500">
                  {`Esta ação moverá o(a) ${termoBeneficiario.toLowerCase()} para a lixeira.`}
                </p>
              </div>
            </div>

            <p className="text-sm text-zinc-600">
              Tem certeza que deseja excluir o(a) {termoBeneficiario.toLowerCase()}{" "}
              <strong>{beneficiarioParaExcluir.nomeCompleto}</strong> (Matrícula:{" "}
              {beneficiarioParaExcluir.matricula})?
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setBeneficiarioParaExcluir(null)}
                disabled={excluindo}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                loading={excluindo}
                onClick={confirmarExclusao}
              >
                Sim, Excluir
              </Button>
            </div>
          </div>
        </div>
      )}

      <BulkActionsBar
        selectedCount={validSelectedIds.length}
        totalCount={resultado.length}
        allSelected={allSelected}
        onSelectAll={toggleSelectAll}
        onClearSelection={() => setSelectedIds([])}
      >
        {permissoes.editar && (
          <>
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
              onClick={() => setModalMatricular(true)}
              disabled={processando}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white transition-all shadow-xs disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              <span>{`Matricular em ${termoTurma}`}</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={exportarSelecionadosCsv}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Exportar CSV</span>
        </button>
      </BulkActionsBar>

      {modalStatus && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 mb-2">
              {`Alterar Status de ${validSelectedIds.length} ${termoBeneficiarios}`}
            </h3>
            <p className="text-xs text-zinc-500 mb-4">
              {`Selecione o novo status que será aplicado aos ${termoBeneficiarios.toLowerCase()} selecionados.`}
            </p>
            <select
              value={novoStatus}
              onChange={(e) => setNovoStatus(e.target.value as StatusBeneficiario)}
              className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent p-3 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:ring-2 focus:ring-sky-500 cursor-pointer"
            >
              <option value="" className="dark:bg-zinc-900">
                Selecione o novo status...
              </option>
              <option value="pendente" className="dark:bg-zinc-900">
                Pendente
              </option>
              <option value="ativo" className="dark:bg-zinc-900">
                Ativo
              </option>
              <option value="inativo" className="dark:bg-zinc-900">
                Inativo
              </option>
            </select>
            <div className="flex gap-3 mt-5">
              <button
                type="button"
                onClick={() => setModalStatus(false)}
                className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-sm font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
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

      {modalMatricular && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 mb-2">
              {`Matricular ${validSelectedIds.length} ${termoBeneficiarios}`}
            </h3>
            <p className="text-xs text-zinc-500 mb-4">
              {`Esta ação adiciona a matrícula no(a) ${termoTurma.toLowerCase()} escolhido(a), sem remover vínculos existentes em outras turmas.`}
            </p>
            <select
              value={turmaDestinoId}
              onChange={(e) => setTurmaDestinoId(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent p-3 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:ring-2 focus:ring-violet-500 cursor-pointer"
            >
              <option value="" className="dark:bg-zinc-900">
                {`Selecione o(a) ${termoTurma.toLowerCase()}...`}
              </option>
              {turmasDisponiveis.map((turmaDest) => (
                <option key={turmaDest.id} value={turmaDest.id} className="dark:bg-zinc-900">
                  {turmaDest.nome}{" "}
                  {turmaDest.nucleo?.identificacao ? `(${turmaDest.nucleo.identificacao})` : ""}
                </option>
              ))}
            </select>
            <div className="flex gap-3 mt-5">
              <button
                type="button"
                onClick={() => setModalMatricular(false)}
                className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-sm font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={matricularEmTurmaLote}
                disabled={!turmaDestinoId || processando}
                className="flex-1 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {processando ? "Matriculando..." : "Confirmar Matrícula"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
