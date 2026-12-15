"use client";

import Link from "next/link";
import { useState, useCallback, useMemo, useEffect } from "react";
import {
  CheckCircle2,
  XCircle,
  Download,
  Link2,
  Check,
  Clock,
  Search,
  AlertCircle,
  ExternalLink,
  RotateCcw,
} from "lucide-react";
import { useToast } from "@/components/providers/ToastProvider";
import { useAuth } from "@/components/providers/AuthProvider";
import {
  Button,
  Card,
  Input,
  PageHeader,
  Pagination,
  Select,
  ViewToggle,
  BulkActionsBar,
  type ViewMode,
} from "@/components/ui";
import { useQuery } from "@/lib/hooks/useQuery";
import { coordenadoresApi } from "@/lib/api/coordenadores";
import { createClient } from "@/lib/supabase/client";
import {
  inscricoesApi,
  nucleosApi,
  atividadesApi,
  turmasApi,
  organizacoesApi,
  objetosApi,
  type Paginated,
  type InscricaoApi,
  type NucleoApi,
  type AtividadeApi,
  type TurmaApi,
  type OrganizacaoApi,
  type ObjetoApi,
} from "@/lib/api/services";
import { baixarCsv, formatarCpf, formatarData, getMensagemErro } from "@/lib/utils";
import { statusInscricaoLabel } from "@/lib/status";
import type { StatusInscricao } from "@/lib/types";
import { ModalLinksInscricao } from "@/components/inscricoes/ModalLinksInscricao";
import { StatusInscricaoBadge } from "@/components/inscricoes/StatusInscricaoBadge";

import { useLocationFilter } from "@/components/providers/LocationFilterProvider";
import { useDicionario } from "@/components/providers/DictionaryProvider";

const PER_PAGE = 20;

const LABEL = statusInscricaoLabel;

type ResumoInscricoes = {
  total: number;
  pendente: number;
  reservada: number;
  aprovada: number;
  recusada: number;
  cancelada: number;
};

type StatusResumoCard = keyof Omit<ResumoInscricoes, "total">;
const CARDS_RESUMO: StatusResumoCard[] = ["pendente", "reservada", "aprovada", "recusada", "cancelada"];

type Filtro = StatusInscricao | "todas";
const FILTROS: { value: Filtro; label: string }[] = [
  { value: "todas", label: "Todas" },
  { value: "pendente", label: "Pendentes" },
  { value: "reservada", label: "Fila de espera" },
  { value: "aprovada", label: "Aprovadas" },
  { value: "recusada", label: "Recusadas" },
  { value: "cancelada", label: "Canceladas" },
];

const RESUMO_VAZIO: ResumoInscricoes = {
  total: 0,
  pendente: 0,
  reservada: 0,
  aprovada: 0,
  recusada: 0,
  cancelada: 0,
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

export default function InscricoesPage() {
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();
  const isCoordenador = Boolean(user?.isCoordenador);

  const { t } = useDicionario();
  const termoBeneficiario = t("beneficiario", "Beneficiário");
  const termoTurma = t("turma", "Turma");
  const termoLocal = t("local", "Núcleo");
  const termoAtividade = t("atividade", "Atividade");

  const {
    objetoId,
    estado,
    cidade,
    organizacaoId,
    nucleoId: filtroNucleoGlobal,
  } = useLocationFilter();

  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [nucleoFiltroId, setNucleoFiltroId] = useState("");
  const [buscaInput, setBuscaInput] = useState("");
  const [buscaDebounced, setBuscaDebounced] = useState("");
  const [pagina, setPagina] = useState(1);
  const [viewMode, setViewMode] = useState<ViewMode>("cards");
  const [rawSelectedIds, setRawSelectedIds] = useState<string[]>([]);
  const [modalLinksOpen, setModalLinksOpen] = useState(false);
  const [processando, setProcessando] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);

  const [alvosRecusa, setAlvosRecusa] = useState<string[]>([]);
  const [motivoRecusa, setMotivoRecusa] = useState("");

  const [inscricaoAprovar, setInscricaoAprovar] = useState<InscricaoApi | null>(null);
  const [turmaEscolhidaId, setTurmaEscolhidaId] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setBuscaDebounced(buscaInput.trim());
      setPagina(1);
      setRawSelectedIds([]);
    }, 300);
    return () => clearTimeout(timer);
  }, [buscaInput]);

  const { data: podeEditarPermissao, loading: loadingPermissao } = useQuery<boolean>(
    async () => {
      if (authLoading || !user || user.isCoordenador) return false;
      const sb = createClient();
      const { data, error } = await sb.rpc("has_permissao", {
        p_modulo: "inscricoes",
        p_acao: "editar",
      });
      if (error) throw error;
      return Boolean(data);
    },
    [authLoading, user],
  );
  const podeEditar = !authLoading && !loadingPermissao && Boolean(podeEditarPermissao) && !isCoordenador;

  const {
    data: meusNucleos,
    loading: loadingMeusNucleos,
    error: erroMeusNucleos,
    refetch: refetchMeusNucleos,
  } = useQuery<NucleoApi[]>(
    () => (!authLoading && isCoordenador ? coordenadoresApi.getMeusNucleos() : Promise.resolve([])),
    [authLoading, isCoordenador],
  );

  const {
    data: nucleosData,
    loading: loadingNucleos,
    error: erroNucleos,
    refetch: refetchNucleos,
  } = useQuery<Paginated<NucleoApi>>(() => nucleosApi.list({ limit: 500 }), []);
  const { data: atividadesData } = useQuery<Paginated<AtividadeApi>>(() => atividadesApi.list({ limit: 500 }), []);
  const {
    data: turmasData,
    refetch: refetchTurmas,
  } = useQuery<Paginated<TurmaApi>>(() => turmasApi.list({ limit: 500 }), []);
  const { data: organizacoesData } = useQuery<Paginated<OrganizacaoApi>>(() => organizacoesApi.list({ limit: 200 }), []);
  const { data: objetosData } = useQuery<Paginated<ObjetoApi>>(() => objetosApi.list({ limit: 200 }), []);

  const rawNucleos = useMemo(() => nucleosData?.data ?? [], [nucleosData]);
  const rawAtividades = useMemo(() => atividadesData?.data ?? [], [atividadesData]);
  const rawTurmas = useMemo(() => turmasData?.data ?? [], [turmasData]);
  const meusNucleosIds = useMemo(() => (meusNucleos ?? []).map((n) => n.id), [meusNucleos]);

  const nucleosDisponiveisSelect = useMemo(() => {
    const meusSet = new Set(meusNucleosIds);
    return rawNucleos
      .filter((n) => (!isCoordenador || meusSet.has(n.id)))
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
  }, [rawNucleos, isCoordenador, meusNucleosIds, objetoId, estado, cidade, organizacaoId, filtroNucleoGlobal]);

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
    if (nucleoFiltroId) {
      return permitidosIds.includes(nucleoFiltroId) ? [nucleoFiltroId] : [];
    }
    if (isCoordenador || temFiltroGlobal) {
      return permitidosIds;
    }
    return undefined;
  }, [prontoParaBuscar, nucleosDisponiveisSelect, nucleoFiltroId, isCoordenador, temFiltroGlobal]);

  const nucleoIdsKey = nucleoIdsEfetivos === undefined ? "*" : nucleoIdsEfetivos.join(",");

  const {
    data: pageData,
    loading: loadingLista,
    error: erroLista,
    refetch: refetchLista,
  } = useQuery<Paginated<InscricaoApi>>(
    () => {
      if (!prontoParaBuscar) {
        return Promise.resolve({ data: [], total: 0, page: 1, limit: PER_PAGE });
      }
      return inscricoesApi.list({
        status: filtro !== "todas" ? filtro : undefined,
        nucleoIds: nucleoIdsEfetivos,
        busca: buscaDebounced || undefined,
        page: pagina,
        limit: PER_PAGE,
      });
    },
    [prontoParaBuscar, filtro, pagina, nucleoIdsKey, buscaDebounced],
  );

  const {
    data: resumoData,
    error: erroResumo,
    refetch: refetchResumo,
  } = useQuery<ResumoInscricoes>(
    () => {
      if (!prontoParaBuscar) return Promise.resolve(RESUMO_VAZIO);
      return inscricoesApi.resumoGeral({
        nucleoIds: nucleoIdsEfetivos,
        busca: buscaDebounced || undefined,
      });
    },
    [prontoParaBuscar, nucleoIdsKey, buscaDebounced],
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

  const lista = useMemo(() => pageData?.data ?? [], [pageData]);
  const idsDaPagina = useMemo(() => new Set(lista.map((i) => i.id)), [lista]);
  const selectedIds = useMemo(
    () => (podeEditar ? rawSelectedIds.filter((id) => idsDaPagina.has(id)) : []),
    [podeEditar, rawSelectedIds, idsDaPagina],
  );

  const loading = !prontoParaBuscar || loadingLista;
  const erroAtual = erroMeusNucleos || erroNucleos || erroLista || erroResumo;
  const total = pageData?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));

  const atividadesPublicas = useMemo(
    () => rawAtividades.filter((a) => a.disponivelPreInscricao !== false),
    [rawAtividades],
  );
  const atividadesPublicasIds = useMemo(
    () => new Set(atividadesPublicas.map((a) => a.id)),
    [atividadesPublicas],
  );
  const turmasPublicas = useMemo(
    () => rawTurmas.filter((t) => t.atividadeId && atividadesPublicasIds.has(t.atividadeId)),
    [rawTurmas, atividadesPublicasIds],
  );
  const nucleosLinks = useMemo(() => {
    const meusSet = new Set(meusNucleosIds);
    return rawNucleos.filter((n) => n.emFuncionamento !== false && (!isCoordenador || meusSet.has(n.id)));
  }, [rawNucleos, isCoordenador, meusNucleosIds]);

  const counts = resumoData ?? RESUMO_VAZIO;
  const pendentes = counts.pendente;

  const turmasDoNucleoAprovacao = useMemo(() => {
    if (!inscricaoAprovar?.nucleoId) return [];
    return rawTurmas
      .filter((t) => t.nucleoId === inscricaoAprovar.nucleoId && t.tipo !== "operacional")
      .slice()
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [rawTurmas, inscricaoAprovar]);

  const turmaSelecionadaModal = useMemo(
    () => turmasDoNucleoAprovacao.find((t) => t.id === turmaEscolhidaId),
    [turmasDoNucleoAprovacao, turmaEscolhidaId],
  );

  function resolveDadosItem(i: InscricaoApi) {
    const turma = (i.turmaId ? rawTurmas.find((t) => t.id === i.turmaId) : undefined) ?? i.turma;
    const nucleoIdItem = i.nucleoId || turma?.nucleoId;
    const nucleo = (nucleoIdItem ? rawNucleos.find((n) => n.id === nucleoIdItem) : undefined) ?? i.nucleo;
    const atividadeIdItem = turma?.atividadeId;
    const atividade =
      (atividadeIdItem ? rawAtividades.find((a) => a.id === atividadeIdItem) : undefined) ??
      turma?.atividade;
    const nucleoNome = i.nucleoNome || nucleo?.identificacao || nucleo?.nomeLocal || turma?.nucleo?.identificacao;
    const atividadeNome = atividade?.nome;
    const turmaNome = turma?.nome;
    return { turma, nucleo, nucleoNome, atividadeNome, turmaNome };
  }

  function exportarCsvItens(itens: InscricaoApi[]) {
    if (itens.length === 0) {
      toast.info("Nenhuma inscrição para exportar.");
      return;
    }
    const headers = [
      "Protocolo",
      termoBeneficiario,
      "Matrícula",
      "CPF",
      "Responsável",
      termoLocal,
      termoAtividade,
      termoTurma,
      "Status",
      "Origem",
      "Data da Inscrição",
      "Observações",
    ];
    const linhas = itens.map((i) => {
      const { nucleoNome, atividadeNome, turmaNome } = resolveDadosItem(i);
      const ben = i.beneficiario;
      return [
        i.id.slice(0, 8),
        ben?.nomeCompleto ?? i.beneficiarioId,
        ben?.matricula ?? "",
        ben?.cpf ? formatarCpf(ben.cpf) : "",
        ben?.nomeResponsavel ?? "",
        nucleoNome ?? "",
        atividadeNome ?? "",
        turmaNome ?? "Aguardando alocação",
        LABEL[i.status as StatusInscricao] ?? i.status,
        i.origem,
        formatarData(i.criadoEm),
        i.observacoes ?? "",
      ];
    });
    const hoje = new Date().toISOString().slice(0, 10);
    baixarCsv(`inscricoes-${hoje}.csv`, headers, linhas);
    toast.success(`${itens.length} inscrição(ões) exportada(s) em CSV!`);
  }

  function iniciarAprovacao(i: InscricaoApi) {
    if (!podeEditar) return;
    if (i.turmaId) {
      void executarAprovacaoDireta(i.id);
      return;
    }
    setInscricaoAprovar(i);
    setTurmaEscolhidaId("");
  }

  async function executarAprovacaoDireta(id: string) {
    setActionId(id);
    try {
      await inscricoesApi.aprovar(id);
      toast.success("Inscrição aprovada com sucesso!");
      setRawSelectedIds((prev) => prev.filter((item) => item !== id));
      refetchTudo();
    } catch (err: unknown) {
      toast.error(getMensagemErro(err, "Erro ao aprovar inscrição."));
    } finally {
      setActionId(null);
    }
  }

  async function confirmarAprovacaoModal(comTurma: boolean) {
    if (!inscricaoAprovar || !podeEditar) return;
    if (comTurma && !turmaEscolhidaId) {
      toast.error(`Selecione uma ${termoTurma.toLowerCase()} ou escolha aprovar sem vínculo.`);
      return;
    }
    if (comTurma && turmaSelecionadaModal && turmaSelecionadaModal.vagasLivres <= 0) {
      toast.error("Esta turma não possui vagas disponíveis.");
      return;
    }
    setProcessando(true);
    try {
      if (comTurma) {
        await inscricoesApi.atribuirTurma(
          inscricaoAprovar.id,
          turmaEscolhidaId,
          inscricaoAprovar.beneficiarioId,
        );
        toast.success("Inscrição aprovada e enturmada com sucesso!");
      } else {
        await inscricoesApi.aprovar(inscricaoAprovar.id);
        toast.success("Inscrição aprovada sem turma vinculada!");
      }
      const idFeito = inscricaoAprovar.id;
      setInscricaoAprovar(null);
      setTurmaEscolhidaId("");
      setRawSelectedIds((prev) => prev.filter((item) => item !== idFeito));
      refetchTudo();
      refetchTurmas();
    } catch (err: unknown) {
      toast.error(getMensagemErro(err, "Erro ao aprovar inscrição."));
    } finally {
      setProcessando(false);
    }
  }

  function abrirModalRecusa(ids: string[]) {
    if (!podeEditar || ids.length === 0) return;
    setAlvosRecusa(ids);
    setMotivoRecusa("");
  }

  async function executarEmLote(
    ids: string[],
    acao: (id: string) => Promise<unknown>,
    verboSucesso: string,
    mensagemErroFallback: string,
    onConcluirSucesso?: () => void,
  ) {
    if (!podeEditar || ids.length === 0) return;
    setProcessando(true);
    try {
      const resultados = await Promise.allSettled(ids.map((id) => acao(id)));
      const ok = resultados.filter((r) => r.status === "fulfilled").length;
      const erros = resultados.filter((r): r is PromiseRejectedResult => r.status === "rejected");

      if (ok > 0 && erros.length === 0) {
        toast.success(`${ok} inscrição(ões) ${verboSucesso} com sucesso!`);
        setRawSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
        if (onConcluirSucesso) onConcluirSucesso();
      } else if (ok > 0) {
        toast.error(
          `${ok} ${verboSucesso} e ${erros.length} falharam: ${getMensagemErro(erros[0].reason)}`,
        );
        setRawSelectedIds([]);
        if (onConcluirSucesso) onConcluirSucesso();
      } else if (erros[0]) {
        toast.error(getMensagemErro(erros[0].reason, mensagemErroFallback));
      }
      refetchTudo();
    } finally {
      setProcessando(false);
    }
  }

  async function confirmarRecusa() {
    const motivoLimpo = motivoRecusa.trim();
    if (!motivoLimpo) {
      toast.error("Informe o motivo da recusa.");
      return;
    }
    await executarEmLote(
      alvosRecusa,
      (id) => inscricoesApi.recusar(id, motivoLimpo),
      "recusada(s)",
      "Erro ao recusar inscrição.",
      () => {
        setAlvosRecusa([]);
        setMotivoRecusa("");
      },
    );
  }

  function aprovarEmLote(ids: string[]) {
    return executarEmLote(ids, (id) => inscricoesApi.aprovar(id), "aprovada(s)", "Erro ao aprovar inscrições.");
  }

  function moverParaFila(ids: string[]) {
    return executarEmLote(
      ids,
      (id) => inscricoesApi.updateStatus(id, "reservada"),
      "movida(s) para fila de espera",
      "Erro ao mover para fila.",
    );
  }

  const handleFiltro = useCallback((s: StatusInscricao) => {
    setFiltro((prev) => (prev === s ? "todas" : s));
    setPagina(1);
    setRawSelectedIds([]);
  }, []);

  const toggleSelectAll = () => {
    if (!podeEditar) return;
    if (selectedIds.length === lista.length && lista.length > 0) {
      setRawSelectedIds([]);
    } else {
      setRawSelectedIds(lista.map((i) => i.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    if (!podeEditar) return;
    setRawSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const allSelected = lista.length > 0 && selectedIds.length === lista.length;
  const conflitoFiltrosNucleo = Boolean(
    nucleoFiltroId && !nucleosDisponiveisSelect.some((n) => n.id === nucleoFiltroId),
  );

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title="Inscrições"
        description="Gerencie inscrições recebidas e acesse os links de autocadastro público"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={() => exportarCsvItens(lista)}
              disabled={loading || lista.length === 0}
              className="flex items-center gap-2 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Exportar página (CSV)</span>
            </Button>
            <Button
              onClick={() => setModalLinksOpen(true)}
              className="flex items-center gap-2 bg-sky-600 hover:bg-sky-700 text-white font-bold shadow-xs cursor-pointer"
            >
              <Link2 className="h-4 w-4" />
              <span>Links de Inscrição Pública</span>
            </Button>
          </div>
        }
      />

      <ModalLinksInscricao
        open={modalLinksOpen}
        onClose={() => setModalLinksOpen(false)}
        nucleos={nucleosLinks}
        atividades={atividadesPublicas}
        turmas={turmasPublicas}
        organizacoes={organizacoesData?.data ?? []}
        objetos={objetosData?.data ?? []}
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {CARDS_RESUMO.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => handleFiltro(s)}
            className={`rounded-xl border px-4 py-3 text-left transition-all cursor-pointer ${
              filtro === s
                ? "border-sky-200 bg-sky-50 ring-1 ring-sky-300"
                : "border-zinc-200 bg-white hover:border-zinc-300"
            }`}
          >
            <p className="text-2xl font-bold tabular-nums text-zinc-900">{counts[s]}</p>
            <p className="mt-0.5 text-xs text-zinc-500">{LABEL[s]}</p>
          </button>
        ))}
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-zinc-100 px-5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-zinc-800">Inscrições recebidas</h3>
              {pendentes > 0 && (
                <p className="mt-0.5 text-xs text-amber-600">
                  {pendentes} aguardando análise
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <ViewToggle mode={viewMode} onChange={setViewMode} />
              <div className="flex items-center gap-1 overflow-x-auto">
                {FILTROS.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => {
                      setFiltro(f.value);
                      setPagina(1);
                      setRawSelectedIds([]);
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      filtro === f.value
                        ? "bg-zinc-900 text-white"
                        : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <Input
                value={buscaInput}
                onChange={(e) => setBuscaInput(e.target.value)}
                placeholder={`Buscar por nome, matrícula ou CPF do ${termoBeneficiario.toLowerCase()} / responsável...`}
                className="pl-10"
              />
            </div>
            <div className="w-full sm:w-64">
              <Select
                value={nucleoFiltroId}
                onChange={(e) => {
                  setNucleoFiltroId(e.target.value);
                  setPagina(1);
                  setRawSelectedIds([]);
                }}
              >
                <option value="">Todos os núcleos ({nucleosDisponiveisSelect.length})</option>
                {nucleosDisponiveisSelect.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.identificacao}
                  </option>
                ))}
              </Select>
            </div>
            {(buscaInput || nucleoFiltroId || filtro !== "todas") && (
              <Button
                variant="secondary"
                onClick={() => {
                  setBuscaInput("");
                  setBuscaDebounced("");
                  setNucleoFiltroId("");
                  setFiltro("todas");
                  setPagina(1);
                  setRawSelectedIds([]);
                }}
                className="shrink-0 cursor-pointer"
              >
                Limpar filtros
              </Button>
            )}
          </div>
        </div>

        {erroAtual && (
          <div className="mx-5 my-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Erro ao carregar inscrições: {erroAtual}</span>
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
                {lista.length === 0 ? (
                  <div className="col-span-full px-5 py-10 text-center text-sm text-zinc-400">
                    {conflitoFiltrosNucleo
                      ? "O núcleo selecionado não pertence ao filtro de localização ativo."
                      : "Nenhuma inscrição encontrada"}
                  </div>
                ) : (
                  lista.map((i) => {
                    const { nucleoNome, atividadeNome, turmaNome } = resolveDadosItem(i);
                    const isSelected = selectedIds.includes(i.id);
                    const podeAnalisarItem =
                      podeEditar && (i.status === "pendente" || i.status === "reservada");

                    return (
                      <div
                        key={i.id}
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
                              onChange={() => toggleSelectOne(i.id)}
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
                              <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-amber-800">
                                Inscrição
                              </span>
                              <span className="text-[10px] text-zinc-400 font-mono">
                                {formatarData(i.criadoEm)}
                              </span>
                            </div>
                            <Link
                              href={`/beneficiarios/${i.beneficiarioId}`}
                              className="font-bold text-zinc-900 text-sm hover:text-sky-600 hover:underline inline-flex items-center gap-1 max-w-full"
                              title={`Abrir ficha de ${termoBeneficiario}`}
                            >
                              <span className="truncate">
                                {i.beneficiario?.nomeCompleto ?? i.beneficiarioId}
                              </span>
                              <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
                            </Link>
                            {i.beneficiario?.matricula && (
                              <span className="block text-[11px] font-mono text-zinc-400">
                                Mat. {i.beneficiario.matricula}
                              </span>
                            )}
                          </div>
                          <StatusInscricaoBadge
                            inscricaoId={i.id}
                            statusAtual={i.status}
                            disabled={!podeEditar}
                            temTurma={Boolean(i.turmaId)}
                            onSolicitarAprovacao={() => iniciarAprovacao(i)}
                            onSolicitarRecusa={() => abrirModalRecusa([i.id])}
                            onStatusChange={refetchTudo}
                          />
                        </div>

                        <div className="flex flex-col gap-1.5 border-t border-zinc-100 pt-2 text-xs">
                          <div className="flex flex-col gap-1 rounded-lg bg-zinc-50/80 p-2 border border-zinc-100">
                            {nucleoNome && (
                              <div className="flex items-center gap-1.5 text-zinc-600">
                                <span className="shrink-0 rounded-md bg-violet-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-violet-700">
                                  {termoLocal}
                                </span>
                                <span className="font-medium truncate text-zinc-800">
                                  {nucleoNome}
                                </span>
                              </div>
                            )}
                            {atividadeNome && (
                              <div className="flex items-center gap-1.5 text-zinc-600">
                                <span className="shrink-0 rounded-md bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-700">
                                  {termoAtividade}
                                </span>
                                <span className="font-medium truncate text-zinc-800">
                                  {atividadeNome}
                                </span>
                              </div>
                            )}
                            <div className="flex items-center gap-1.5 text-zinc-600">
                              <span className="shrink-0 rounded-md bg-sky-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-sky-700">
                                {termoTurma}
                              </span>
                              {i.turmaId ? (
                                <Link
                                  href={`/turmas/${i.turmaId}/inscricoes`}
                                  className="font-medium truncate text-zinc-800 hover:text-sky-600 hover:underline"
                                >
                                  {turmaNome ?? `${termoTurma} vinculada`}
                                </Link>
                              ) : (
                                <span className="italic text-zinc-400 truncate">
                                  Sem turma vinculada
                                </span>
                              )}
                            </div>
                          </div>

                          {i.status === "recusada" && i.observacoes && (
                            <p className="text-[11px] text-red-600 bg-red-50/70 rounded-md px-2 py-1 line-clamp-2">
                              Motivo: {i.observacoes}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100/60">
                          <Link
                            href={`/beneficiarios/${i.beneficiarioId}`}
                            className="text-xs font-medium text-zinc-500 hover:text-sky-600 hover:underline"
                          >
                            Ver ficha
                          </Link>

                          {podeAnalisarItem && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => iniciarAprovacao(i)}
                                disabled={actionId === i.id}
                                className="px-2.5 py-1 rounded-md bg-green-50 text-green-700 hover:bg-green-100 text-xs font-semibold transition-colors disabled:opacity-40 cursor-pointer"
                              >
                                Aprovar
                              </button>
                              <button
                                type="button"
                                onClick={() => abrirModalRecusa([i.id])}
                                disabled={actionId === i.id}
                                className="px-2.5 py-1 rounded-md bg-red-50 text-red-700 hover:bg-red-100 text-xs font-semibold transition-colors disabled:opacity-40 cursor-pointer"
                              >
                                Recusar
                              </button>
                            </div>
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
                    <tr className="border-b border-zinc-100 text-left text-xs font-medium uppercase tracking-wide text-zinc-400 bg-zinc-50/50">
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
                      <th className="px-5 py-3">{termoBeneficiario}</th>
                      <th className="px-5 py-3">{termoLocal}</th>
                      <th className="px-5 py-3">{termoTurma}</th>
                      <th className="px-5 py-3">Data</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lista.map((i) => {
                      const { nucleoNome, turmaNome } = resolveDadosItem(i);
                      const isSelected = selectedIds.includes(i.id);
                      const podeAnalisarItem =
                        podeEditar && (i.status === "pendente" || i.status === "reservada");

                      return (
                        <tr
                          key={i.id}
                          className={`border-b border-zinc-50 last:border-0 hover:bg-zinc-50/60 transition-colors ${
                            isSelected ? "bg-sky-50/30" : ""
                          }`}
                        >
                          {podeEditar && (
                            <td className="px-4 py-3">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleSelectOne(i.id)}
                                className="h-4 w-4 rounded border-zinc-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                              />
                            </td>
                          )}
                          <td className="px-5 py-3">
                            <Link
                              href={`/beneficiarios/${i.beneficiarioId}`}
                              className="font-medium text-zinc-900 hover:text-sky-600 hover:underline inline-flex items-center gap-1"
                            >
                              <span>{i.beneficiario?.nomeCompleto ?? i.beneficiarioId}</span>
                              <ExternalLink className="h-3 w-3 opacity-50" />
                            </Link>
                            {i.beneficiario?.matricula && (
                              <div className="text-[11px] font-mono text-zinc-400">
                                Mat. {i.beneficiario.matricula}
                              </div>
                            )}
                          </td>
                          <td className="px-5 py-3 text-zinc-600">{nucleoNome ?? "—"}</td>
                          <td className="px-5 py-3">
                            {i.turmaId ? (
                              <Link
                                href={`/turmas/${i.turmaId}/inscricoes`}
                                className="text-zinc-600 hover:text-sky-600 hover:underline transition-colors"
                              >
                                {turmaNome ?? `${termoTurma} vinculada`}
                              </Link>
                            ) : (
                              <span className="text-zinc-400 italic text-xs">
                                Sem turma vinculada
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-3 text-zinc-500">{formatarData(i.criadoEm)}</td>
                          <td className="px-5 py-3">
                            <StatusInscricaoBadge
                              inscricaoId={i.id}
                              statusAtual={i.status}
                              disabled={!podeEditar}
                              temTurma={Boolean(i.turmaId)}
                              onSolicitarAprovacao={() => iniciarAprovacao(i)}
                              onSolicitarRecusa={() => abrirModalRecusa([i.id])}
                              onStatusChange={refetchTudo}
                            />
                            {i.status === "recusada" && i.observacoes && (
                              <p className="mt-1 max-w-xs truncate text-[11px] text-red-600" title={i.observacoes}>
                                {i.observacoes}
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Link
                                href={`/beneficiarios/${i.beneficiarioId}`}
                                title="Ver ficha"
                                className="flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 transition-colors"
                              >
                                Ficha
                              </Link>
                              {podeAnalisarItem && (
                                <>
                                  <button
                                    type="button"
                                    title="Aprovar"
                                    onClick={() => iniciarAprovacao(i)}
                                    disabled={actionId === i.id}
                                    className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 hover:bg-green-50 hover:text-green-600 transition-colors disabled:opacity-40 cursor-pointer"
                                  >
                                    <CheckCircle2 className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Recusar"
                                    onClick={() => abrirModalRecusa([i.id])}
                                    disabled={actionId === i.id}
                                    className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 hover:bg-red-50 hover:text-red-500 transition-colors disabled:opacity-40 cursor-pointer"
                                  >
                                    <XCircle className="h-4 w-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {lista.length === 0 && (
                      <tr>
                        <td
                          colSpan={podeEditar ? 7 : 6}
                          className="px-5 py-10 text-center text-sm text-zinc-400"
                        >
                          {conflitoFiltrosNucleo
                            ? "O núcleo selecionado não pertence ao filtro de localização ativo."
                            : "Nenhuma inscrição encontrada"}
                        </td>
                      </tr>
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
          totalCount={lista.length}
          allSelected={allSelected}
          onSelectAll={toggleSelectAll}
          onClearSelection={() => setRawSelectedIds([])}
        >
          <button
            type="button"
            onClick={() => aprovarEmLote(selectedIds)}
            disabled={processando}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-all shadow-xs disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Aprovar</span>
          </button>

          <button
            type="button"
            onClick={() => moverParaFila(selectedIds)}
            disabled={processando}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white transition-all shadow-xs disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Clock className="h-3.5 w-3.5" />
            <span>Mover p/ Fila</span>
          </button>

          <button
            type="button"
            onClick={() => abrirModalRecusa(selectedIds)}
            disabled={processando}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition-all shadow-xs disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <XCircle className="h-3.5 w-3.5" />
            <span>Recusar</span>
          </button>

          <button
            type="button"
            onClick={() => exportarCsvItens(lista.filter((item) => selectedIds.includes(item.id)))}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exportar</span>
          </button>
        </BulkActionsBar>
      )}

      {inscricaoAprovar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl border border-zinc-200">
            <h3 className="text-lg font-bold text-zinc-900 mb-1">
              Aprovar Inscrição
            </h3>
            <p className="text-xs text-zinc-500 mb-4">
              Esta inscrição está vinculada apenas ao {termoLocal.toLowerCase()}. Escolha uma{" "}
              {termoTurma.toLowerCase()} com vaga para enturmar o{" "}
              {termoBeneficiario.toLowerCase()} ou aprove sem vínculo de turma.
            </p>

            <div className="mb-4 rounded-xl bg-zinc-50 border border-zinc-200 p-3 text-xs space-y-1">
              <div>
                <span className="font-semibold text-zinc-700">{termoBeneficiario}: </span>
                <span className="text-zinc-900 font-medium">
                  {inscricaoAprovar.beneficiario?.nomeCompleto ?? inscricaoAprovar.beneficiarioId}
                </span>
              </div>
              <div>
                <span className="font-semibold text-zinc-700">{termoLocal}: </span>
                <span className="text-zinc-900">
                  {resolveDadosItem(inscricaoAprovar).nucleoNome ?? "Não informado"}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-zinc-700">
                {termoTurma} de destino (opcional)
              </label>
              <Select
                value={turmaEscolhidaId}
                onChange={(e) => setTurmaEscolhidaId(e.target.value)}
              >
                <option value="">Selecione uma {termoTurma.toLowerCase()}...</option>
                {turmasDoNucleoAprovacao.map((t) => (
                  <option key={t.id} value={t.id} disabled={t.vagasLivres <= 0}>
                    {t.nome}
                    {t.atividade?.nome ? ` (${t.atividade.nome})` : ""} —{" "}
                    {t.vagasLivres > 0 ? `${t.vagasLivres} vaga(s)` : "Sem vagas"}
                  </option>
                ))}
              </Select>
              {turmasDoNucleoAprovacao.length === 0 && (
                <p className="text-[11px] text-amber-600">
                  Não há {termoTurma.toLowerCase()}s ativas disponíveis neste{" "}
                  {termoLocal.toLowerCase()}.
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2 mt-6 justify-end">
              <button
                type="button"
                onClick={() => {
                  setInscricaoAprovar(null);
                  setTurmaEscolhidaId("");
                }}
                disabled={processando}
                className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => confirmarAprovacaoModal(false)}
                disabled={processando}
                className="rounded-lg border border-emerald-600 px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer disabled:opacity-50"
              >
                Aprovar sem turma
              </button>
              <button
                type="button"
                onClick={() => confirmarAprovacaoModal(true)}
                disabled={
                  processando ||
                  !turmaEscolhidaId ||
                  (turmaSelecionadaModal ? turmaSelecionadaModal.vagasLivres <= 0 : false)
                }
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer disabled:opacity-50"
              >
                {processando ? "Salvando..." : "Aprovar e Enturmar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {alvosRecusa.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-zinc-200">
            <h3 className="text-lg font-bold text-zinc-900 mb-2">
              {alvosRecusa.length === 1
                ? "Recusar Inscrição"
                : `Recusar ${alvosRecusa.length} Inscrições`}
            </h3>
            <p className="text-xs text-zinc-500 mb-4">
              Informe o motivo da recusa. Esta justificativa será registrada no histórico{" "}
              {alvosRecusa.length === 1 ? "da inscrição." : "das inscrições."}
            </p>
            <textarea
              value={motivoRecusa}
              onChange={(e) => setMotivoRecusa(e.target.value)}
              placeholder="Motivo da recusa (obrigatório)..."
              className="w-full rounded-lg border border-zinc-300 bg-transparent p-3 text-sm text-zinc-900 focus:outline-hidden focus:ring-2 focus:ring-red-500"
              rows={4}
            />
            <div className="flex gap-3 mt-5">
              <button
                type="button"
                onClick={() => {
                  setAlvosRecusa([]);
                  setMotivoRecusa("");
                }}
                disabled={processando}
                className="flex-1 rounded-lg border border-zinc-300 px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarRecusa}
                disabled={processando || !motivoRecusa.trim()}
                className="flex-1 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {processando ? "Recusando..." : "Confirmar Recusa"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
