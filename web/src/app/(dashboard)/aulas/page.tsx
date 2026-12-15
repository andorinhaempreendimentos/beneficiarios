"use client";

import { useMemo, useState, type ElementType } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Play,
  RotateCcw,
  Square,
  X,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Field,
  FilterBar,
  Input,
  PageHeader,
  Pagination,
  Select,
} from "@/components/ui";
import { useAuth } from "@/components/providers/AuthProvider";
import { useDicionario } from "@/components/providers/DictionaryProvider";
import { useLocationFilter } from "@/components/providers/LocationFilterProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { coordenadoresApi } from "@/lib/api/coordenadores";
import {
  execucoesAulaApi,
  funcionariosApi,
  nucleosApi,
  turmasApi,
  type ExecucaoAulaApi,
  type FuncionarioApi,
  type NucleoApi,
  type Paginated,
  type TurmaApi,
} from "@/lib/api/services";
import { useQuery } from "@/lib/hooks/useQuery";
import { baixarCsv, getMensagemErro } from "@/lib/utils";

const PER_PAGE = 20;

type BadgeTone = "zinc" | "sky" | "green" | "red" | "amber" | "violet";

const STATUS_MAP: Record<string, { label: string; tone: BadgeTone; icon: ElementType }> = {
  em_andamento: { label: "Em Andamento", tone: "sky", icon: Play },
  concluida: { label: "Concluída", tone: "green", icon: CheckCircle2 },
  pendente_aprovacao: { label: "Pendente", tone: "amber", icon: AlertTriangle },
  encerrada_automaticamente: { label: "Auto-Encerrada", tone: "amber", icon: Clock },
  rejeitada: { label: "Rejeitada", tone: "red", icon: Square },
};

function formatHora(isoOrTime?: string): string {
  if (!isoOrTime) return "—";
  if (isoOrTime.includes("T") || (isoOrTime.length >= 16 && isoOrTime.includes(" "))) {
    const normalized = isoOrTime.includes("T") ? isoOrTime : isoOrTime.replace(" ", "T");
    const d = new Date(normalized);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "America/Sao_Paulo",
      });
    }
  }
  return isoOrTime.slice(0, 5);
}

function formatData(dateStr?: string): string {
  if (!dateStr) return "—";
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function parseTimestampOuHora(valor?: string): number | null {
  if (!valor) return null;
  if (valor.includes("T") || (valor.length >= 16 && valor.includes(" "))) {
    const d = new Date(valor.includes("T") ? valor : valor.replace(" ", "T"));
    if (!Number.isNaN(d.getTime())) return d.getTime();
  }
  const match = valor.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (match) {
    const h = Number(match[1]);
    const m = Number(match[2]);
    const s = Number(match[3] ?? 0);
    return ((h * 60 + m) * 60 + s) * 1000;
  }
  return null;
}

function calcDuracao(inicio?: string, fim?: string): string {
  const msIni = parseTimestampOuHora(inicio);
  const msFim = parseTimestampOuHora(fim);
  if (msIni === null || msFim === null) return "—";
  const diffMin = Math.round((msFim - msIni) / 60000);
  if (diffMin < 0 || Number.isNaN(diffMin)) return "—";
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  return h > 0 ? `${h}h${m > 0 ? `${String(m).padStart(2, "0")}min` : ""}` : `${m}min`;
}

const EMPTY = {
  turmaId: "",
  professorId: "",
  status: "",
  dataInicio: "",
  dataFim: "",
};

type FiltrosAulas = typeof EMPTY;

export default function AulasAdminPage() {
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

  const termoEncontro = t("sessao", "Aula");
  const termoEncontros = t("sessao", "Aulas", true);
  const termoTurma = t("turma", "Turma");
  const termoLocal = t("local", "Núcleo");
  const termoProfessor = t("instrutor", "Professor");

  const [filtros, setFiltros] = useState<FiltrosAulas>(EMPTY);
  const [ativos, setAtivos] = useState<FiltrosAulas>(EMPTY);
  const [pagina, setPagina] = useState(1);
  const [exportando, setExportando] = useState(false);
  const [fotoModal, setFotoModal] = useState<{ url: string; titulo: string } | null>(null);

  const {
    data: meusNucleos,
    loading: loadingMeusNucleos,
    error: erroMeusNucleos,
  } = useQuery<NucleoApi[]>(
    () => (!authLoading && isCoordenador ? coordenadoresApi.getMeusNucleos() : Promise.resolve([])),
    [authLoading, isCoordenador],
  );
  const meusNucleosIds = useMemo(() => (meusNucleos ?? []).map((n) => n.id), [meusNucleos]);

  const temFiltroGlobalEscopo =
    locObjetoId !== "Todos" ||
    locOrganizacaoId !== "Todas" ||
    locEstado !== "Todos" ||
    locCidade !== "Todas" ||
    locNucleoId !== "Todos";

  const {
    data: nucleosRes,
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

  const nucleosPermitidosIds = useMemo(() => {
    const lista = nucleosRes?.data ?? [];
    const filtradosCoord = isCoordenador
      ? lista.filter((n) => meusNucleosIds.includes(n.id))
      : lista;
    return filtradosCoord.map((n) => n.id);
  }, [nucleosRes, isCoordenador, meusNucleosIds]);

  const {
    data: turmasRes,
    loading: loadingTurmas,
    error: erroTurmas,
  } = useQuery<Paginated<TurmaApi>>(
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
      if (isCoordenador || temFiltroGlobalEscopo) {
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
      temFiltroGlobalEscopo,
      nucleosPermitidosIds,
    ],
  );

  const {
    data: funcsRes,
    error: erroFuncs,
  } = useQuery<Paginated<FuncionarioApi>>(
    () => funcionariosApi.list({ limit: 500 }),
    [],
  );

  const turmas = useMemo(() => turmasRes?.data ?? [], [turmasRes]);
  const funcionarios = useMemo(() => funcsRes?.data ?? [], [funcsRes]);

  const filtrosQuery = useMemo(() => {
    let conflito = false;
    let nucleoIdEfetivo: string | undefined;
    let nucleoIdsEfetivo: string[] | undefined;

    if (locNucleoId !== "Todos") {
      if (!nucleosPermitidosIds.includes(locNucleoId)) {
        conflito = true;
      } else {
        nucleoIdEfetivo = locNucleoId;
      }
    } else if (isCoordenador || temFiltroGlobalEscopo) {
      nucleoIdsEfetivo = nucleosPermitidosIds;
      if (nucleosPermitidosIds.length === 0) conflito = true;
    }

    if (ativos.turmaId && !turmas.some((turmaItem) => turmaItem.id === ativos.turmaId)) {
      if (!loadingTurmas && (isCoordenador || temFiltroGlobalEscopo)) {
        conflito = true;
      }
    }

    return {
      conflito,
      turmaId: ativos.turmaId || undefined,
      professorId: ativos.professorId || undefined,
      status: ativos.status || undefined,
      dataInicio: ativos.dataInicio || undefined,
      dataFim: ativos.dataFim || undefined,
      nucleoId: nucleoIdEfetivo,
      nucleoIds: nucleoIdsEfetivo,
    };
  }, [
    ativos,
    locNucleoId,
    nucleosPermitidosIds,
    isCoordenador,
    temFiltroGlobalEscopo,
    turmas,
    loadingTurmas,
  ]);

  const aguardandoDependencias =
    authLoading || (isCoordenador && loadingMeusNucleos) || loadingNucleos;

  const {
    data: pageData,
    loading: loadingAulas,
    error: erroAulas,
    refetch: refetchAulas,
  } = useQuery<Paginated<ExecucaoAulaApi>>(
    () => {
      if (aguardandoDependencias) {
        return Promise.resolve({ data: [], total: 0, page: pagina, limit: PER_PAGE });
      }
      if (filtrosQuery.conflito) {
        return Promise.resolve({ data: [], total: 0, page: 1, limit: PER_PAGE });
      }
      return execucoesAulaApi.listPaginated({
        turmaId: filtrosQuery.turmaId,
        professorId: filtrosQuery.professorId,
        status: filtrosQuery.status,
        dataInicio: filtrosQuery.dataInicio,
        dataFim: filtrosQuery.dataFim,
        nucleoId: filtrosQuery.nucleoId,
        nucleoIds: filtrosQuery.nucleoIds,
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
  } = useQuery<{ total: number; emAndamento: number; concluidasHoje: number; pendentes: number }>(
    () => {
      if (aguardandoDependencias || filtrosQuery.conflito) {
        return Promise.resolve({ total: 0, emAndamento: 0, concluidasHoje: 0, pendentes: 0 });
      }
      return execucoesAulaApi.resumoExecucoes({
        turmaId: filtrosQuery.turmaId,
        professorId: filtrosQuery.professorId,
        status: filtrosQuery.status,
        dataInicio: filtrosQuery.dataInicio,
        dataFim: filtrosQuery.dataFim,
        nucleoId: filtrosQuery.nucleoId,
        nucleoIds: filtrosQuery.nucleoIds,
      });
    },
    [aguardandoDependencias, filtrosQuery],
  );

  const turmaMap = useMemo(() => {
    const m = new Map<string, TurmaApi>();
    for (const turmaItem of turmas) m.set(turmaItem.id, turmaItem);
    return m;
  }, [turmas]);

  const funcMap = useMemo(() => {
    const m = new Map<string, FuncionarioApi>();
    for (const f of funcionarios) m.set(f.id, f);
    return m;
  }, [funcionarios]);

  const resultado = pageData?.data ?? [];
  const total = pageData?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const carregando = aguardandoDependencias || loadingAulas || loadingResumo;
  const erroAtual =
    erroAulas || erroResumo || erroMeusNucleos || erroNucleos || erroTurmas || erroFuncs;

  function atualizarFiltroImediato(parcial: Partial<FiltrosAulas>) {
    const prox = { ...filtros, ...parcial };
    setFiltros(prox);
    setAtivos(prox);
    setPagina(1);
  }

  function aplicar() {
    setAtivos(filtros);
    setPagina(1);
  }

  function limpar() {
    setFiltros(EMPTY);
    setAtivos(EMPTY);
    setPagina(1);
  }

  function recarregarTudo() {
    refetchAulas();
    refetchResumo();
  }

  async function exportarCsv() {
    if (filtrosQuery.conflito) {
      toast.error("Nenhum registro para exportar nos filtros atuais.");
      return;
    }
    setExportando(true);
    try {
      const todas = await execucoesAulaApi.listParaExportar({
        turmaId: filtrosQuery.turmaId,
        professorId: filtrosQuery.professorId,
        status: filtrosQuery.status,
        dataInicio: filtrosQuery.dataInicio,
        dataFim: filtrosQuery.dataFim,
        nucleoId: filtrosQuery.nucleoId,
        nucleoIds: filtrosQuery.nucleoIds,
      });
      if (todas.length === 0) {
        toast.error("Nenhum registro encontrado para exportar.");
        return;
      }

      baixarCsv(
        "execucoes_aulas.csv",
        [
          "Data",
          termoLocal,
          termoTurma,
          termoProfessor,
          "Início",
          "Término",
          "Duração",
          "Status",
          "Aprovação",
          "Com Foto",
        ],
        todas.map((a) => {
          const turma = a.turmaId ? turmaMap.get(a.turmaId) : undefined;
          const prof = a.professorId ? funcMap.get(a.professorId) : undefined;
          const st = STATUS_MAP[a.status] ?? STATUS_MAP.em_andamento;
          return [
            formatData(a.data),
            a.nucleoNome ?? turma?.nucleo?.identificacao ?? "",
            a.turmaNome ?? turma?.nome ?? "",
            a.professorNome ?? prof?.nomeCompleto ?? "",
            formatHora(a.horaInicioReal),
            formatHora(a.horaFimReal),
            calcDuracao(a.horaInicioReal, a.horaFimReal),
            st.label,
            a.statusAprovacao === "pendente_aprovacao" ? "Pendente" : a.statusAprovacao,
            a.fotoComprovanteUrl ? "Sim" : "Não",
          ];
        }),
      );
      toast.success(`${todas.length} registro(s) exportado(s).`);
    } catch (err: unknown) {
      toast.error(getMensagemErro(err, "Erro ao exportar aulas."));
    } finally {
      setExportando(false);
    }
  }

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title={termoEncontros}
        description={`Painel de acompanhamento das execuções de ${termoEncontro.toLowerCase()} do sistema`}
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={exportando}
            disabled={carregando || Boolean(erroAtual)}
            onClick={exportarCsv}
          >
            <Download className="h-4 w-4" />
            Exportar CSV
          </Button>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-xl border border-zinc-200 bg-white p-4 flex flex-col gap-1">
          <span className="text-[10px] uppercase font-bold text-zinc-400 tracking-wider">
            Total de {termoEncontros}
          </span>
          <span className="text-2xl font-black text-zinc-900 tabular-nums">
            {carregando ? "—" : resumo?.total ?? 0}
          </span>
        </div>
        <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-4 flex flex-col gap-1">
          <span className="text-[10px] uppercase font-bold text-sky-600 tracking-wider flex items-center gap-1">
            <Play className="h-3 w-3" /> Em Andamento
          </span>
          <span className="text-2xl font-black text-sky-700 tabular-nums">
            {carregando ? "—" : resumo?.emAndamento ?? 0}
          </span>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 flex flex-col gap-1">
          <span className="text-[10px] uppercase font-bold text-emerald-600 tracking-wider flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3" /> Concluídas Hoje
          </span>
          <span className="text-2xl font-black text-emerald-700 tabular-nums">
            {carregando ? "—" : resumo?.concluidasHoje ?? 0}
          </span>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 flex flex-col gap-1">
          <span className="text-[10px] uppercase font-bold text-amber-600 tracking-wider flex items-center gap-1">
            <AlertTriangle className="h-3 w-3" /> Pendentes Aprovação
          </span>
          <span className="text-2xl font-black text-amber-700 tabular-nums">
            {carregando ? "—" : resumo?.pendentes ?? 0}
          </span>
        </div>
      </div>

      <FilterBar
        onFilter={aplicar}
        onClear={limpar}
        gridClassName="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5"
      >
        <Field label={termoTurma}>
          <Select
            value={filtros.turmaId}
            onChange={(e) => atualizarFiltroImediato({ turmaId: e.target.value })}
          >
            <option value="">Todas</option>
            {turmas.map((turmaItem) => (
              <option key={turmaItem.id} value={turmaItem.id}>
                {turmaItem.nucleo?.identificacao
                  ? `${turmaItem.nome} (${turmaItem.nucleo.identificacao})`
                  : turmaItem.nome}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={termoProfessor}>
          <Select
            value={filtros.professorId}
            onChange={(e) => atualizarFiltroImediato({ professorId: e.target.value })}
          >
            <option value="">Todos</option>
            {funcionarios.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nomeCompleto}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Status">
          <Select
            value={filtros.status}
            onChange={(e) => atualizarFiltroImediato({ status: e.target.value })}
          >
            <option value="">Todos</option>
            <option value="em_andamento">Em Andamento</option>
            <option value="concluida">Concluída</option>
            <option value="pendente_aprovacao">Pendente Aprovação</option>
            <option value="encerrada_automaticamente">Auto-Encerrada</option>
            <option value="rejeitada">Rejeitada</option>
          </Select>
        </Field>
        <Field label="Data início">
          <Input
            type="date"
            value={filtros.dataInicio}
            onChange={(e) => atualizarFiltroImediato({ dataInicio: e.target.value })}
          />
        </Field>
        <Field label="Data fim">
          <Input
            type="date"
            value={filtros.dataFim}
            onChange={(e) => atualizarFiltroImediato({ dataFim: e.target.value })}
          />
        </Field>
      </FilterBar>

      <Card>
        {erroAtual ? (
          <div className="flex flex-col items-center justify-center gap-3 px-5 py-10 text-center">
            <div className="flex items-center gap-2 text-sm font-medium text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Erro ao carregar {termoEncontros.toLowerCase()}: {erroAtual}</span>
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
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 text-left text-xs font-medium uppercase tracking-wide text-zinc-500 bg-zinc-50/50">
                    <th className="px-4 py-3">Data</th>
                    <th className="px-4 py-3">{termoLocal}</th>
                    <th className="px-4 py-3">{termoTurma}</th>
                    <th className="px-4 py-3">{termoProfessor}</th>
                    <th className="px-4 py-3 text-center">Horário</th>
                    <th className="px-4 py-3 text-center">Duração</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-center">Foto</th>
                    <th className="px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {resultado.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-5 py-10 text-center text-sm text-zinc-400">
                        Nenhum(a) {termoEncontro.toLowerCase()} encontrado(a).
                      </td>
                    </tr>
                  ) : (
                    resultado.map((a) => {
                      const turma = a.turmaId ? turmaMap.get(a.turmaId) : undefined;
                      const prof = a.professorId ? funcMap.get(a.professorId) : undefined;
                      const nucleoNome = a.nucleoNome ?? turma?.nucleo?.identificacao ?? "—";
                      const turmaNome = a.turmaNome ?? turma?.nome ?? (a.turmaId ? a.turmaId.slice(0, 8) : "—");
                      const profNome = a.professorNome ?? prof?.nomeCompleto ?? "—";
                      const st = STATUS_MAP[a.status] ?? STATUS_MAP.em_andamento;
                      const StIcon = st.icon;
                      const pendenteAprovacaoExtra =
                        a.statusAprovacao === "pendente_aprovacao" && a.status !== "pendente_aprovacao";

                      return (
                        <tr key={a.id} className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50 transition-colors">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5">
                              <CalendarDays className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                              <span className="font-medium text-zinc-900">{formatData(a.data)}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-zinc-600">{nucleoNome}</td>
                          <td className="px-4 py-3">
                            <span className="font-medium text-zinc-900">{turmaNome}</span>
                          </td>
                          <td className="px-4 py-3 text-zinc-600">{profNome}</td>
                          <td className="px-4 py-3 text-center">
                            <div className="flex items-center justify-center gap-1 text-xs">
                              <Clock className="h-3 w-3 text-zinc-400" />
                              <span className="font-mono text-zinc-700">
                                {formatHora(a.horaInicioReal)}
                              </span>
                              <span className="text-zinc-300">→</span>
                              <span className="font-mono text-zinc-700">
                                {formatHora(a.horaFimReal)}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <span className="font-mono text-xs text-zinc-600">
                              {calcDuracao(a.horaInicioReal, a.horaFimReal)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <div className="flex flex-col items-center gap-1">
                              <Badge tone={st.tone}>
                                <StIcon className="h-3 w-3 mr-1 inline" />
                                {st.label}
                              </Badge>
                              {pendenteAprovacaoExtra && (
                                <Badge tone="amber">Aprovação pendente</Badge>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-center">
                            {a.fotoComprovanteUrl ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setFotoModal({
                                    url: a.fotoComprovanteUrl!,
                                    titulo: `${turmaNome} — ${formatData(a.data)}`,
                                  })
                                }
                                title="Abrir foto comprovante"
                                className="inline-flex items-center justify-center rounded-md p-1.5 text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                              >
                                <Camera className="h-4 w-4" />
                              </button>
                            ) : (
                              <span className="text-zinc-300 text-xs">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Link
                              href={`/professor/aula/${a.turmaId}?data=${a.data}`}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 hover:text-sky-800 hover:underline"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Ver
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {total > 0 && (
              <Pagination
                currentPage={pagina}
                totalPages={totalPages}
                totalItems={total}
                itemsPerPage={PER_PAGE}
                onPageChange={setPagina}
              />
            )}
          </>
        )}
      </Card>

      {fotoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-zinc-200 bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-zinc-900">Foto comprovante</h3>
                <p className="text-xs text-zinc-500">{fotoModal.titulo}</p>
              </div>
              <button
                type="button"
                onClick={() => setFotoModal(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 max-h-[65vh] flex items-center justify-center">
              <img
                src={fotoModal.url}
                alt={fotoModal.titulo}
                className="max-h-[65vh] w-auto object-contain"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <a
                href={fotoModal.url}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                Abrir em nova aba
              </a>
              <Button type="button" size="sm" variant="outline" onClick={() => setFotoModal(null)}>
                Fechar
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
