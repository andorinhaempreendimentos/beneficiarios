"use client";

import { useState, useCallback, useMemo, useEffect } from "react";
import Link from "next/link";
import { Download, Trash2, Users, Check, AlertCircle } from "lucide-react";
import { useToast } from "@/components/providers/ToastProvider";
import {
  Badge,
  Button,
  Card,
  FilterBar,
  Field,
  Input,
  Select,
  LinkButton,
  PageHeader,
  Pagination,
  ViewToggle,
  BulkActionsBar,
  type ViewMode,
} from "@/components/ui";
import { useQuery } from "@/lib/hooks/useQuery";
import {
  turmasApi,
  nucleosApi,
  atividadesApi,
  type Paginated,
  type TurmaApi,
  type NucleoApi,
  type AtividadeApi,
  type QP,
} from "@/lib/api/services";
import { useLocationFilter } from "@/components/providers/LocationFilterProvider";
import { useDicionario } from "@/components/providers/DictionaryProvider";
import { normalizarNucleoLocalizacao } from "@/lib/location";
import { formatarNomeGrupo } from "@/lib/utils";

const PER_PAGE = 15;
const DIAS_SEMANA = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const EMPTY = { busca: "", nucleoId: "", atividadeId: "", exclusiva: "", idadeMin: "", idadeMax: "", diasSemana: [] as string[] };

type FiltrosForm = typeof EMPTY;

function escaparCelulaCsv(valor: unknown): string {
  const texto = String(valor ?? "").replace(/\r?\n/g, " ");
  const seguro = /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
  return `"${seguro.replace(/"/g, '""')}"`;
}

function ordenarDiasTurma(slots: TurmaApi["slots"]): string[] {
  const diasUnicos = Array.from(new Set((slots ?? []).map((s) => s.dia).filter(Boolean)));
  return diasUnicos.sort((a, b) => DIAS_SEMANA.indexOf(a) - DIAS_SEMANA.indexOf(b));
}

function normalizarTextoBusca(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function calcularStatusVagas(vagasTotais: number, matriculadosCount: number) {
  const vagasLivres = Math.max(0, vagasTotais - matriculadosCount);
  const excedente = Math.max(0, matriculadosCount - vagasTotais);
  const vagasOcupadasPct = vagasTotais > 0 ? Math.min(100, Math.round((matriculadosCount / vagasTotais) * 100)) : 0;
  return { vagasLivres, excedente, vagasOcupadasPct };
}

export default function TurmasPage() {
  const { toast } = useToast();
  const { t } = useDicionario();
  const { objetoId, estado, cidade, organizacaoId, nucleoId } = useLocationFilter();
  const [filtros, setFiltros] = useState<FiltrosForm>(EMPTY);
  const [ativos, setAtivos] = useState<FiltrosForm>(EMPTY);
  const [viewMode, setViewMode] = useState<ViewMode>("cards");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [turmaParaExcluir, setTurmaParaExcluir] = useState<TurmaApi | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [mostrarUsoInterno, setMostrarUsoInterno] = useState(false);

  const [processando, setProcessando] = useState(false);
  const [modalVagas, setModalVagas] = useState(false);
  const [ajusteVagas, setAjusteVagas] = useState<string>("");

  const filterScopeKey = `${objetoId}|${estado}|${cidade}|${organizacaoId}|${nucleoId}|${mostrarUsoInterno}`;
  const [paginaState, setPaginaState] = useState<{ scope: string; page: number }>({
    scope: filterScopeKey,
    page: 1,
  });
  const setPagina = useCallback(
    (nextPage: number) => {
      setPaginaState({ scope: filterScopeKey, page: nextPage });
    },
    [filterScopeKey]
  );

  useEffect(() => {
    const mudou =
      filtros.busca !== ativos.busca ||
      filtros.nucleoId !== ativos.nucleoId ||
      filtros.atividadeId !== ativos.atividadeId ||
      filtros.exclusiva !== ativos.exclusiva ||
      filtros.idadeMin !== ativos.idadeMin ||
      filtros.idadeMax !== ativos.idadeMax ||
      filtros.diasSemana.join(",") !== ativos.diasSemana.join(",");
    if (!mudou) return;
    const timer = setTimeout(() => {
      setPagina(1);
      setAtivos(filtros);
    }, 300);
    return () => clearTimeout(timer);
  }, [filtros, ativos, setPagina]);

  const queryParams = useMemo<QP>(() => {
    return { page: 1, limit: 500 };
  }, []);

  const { data: pageData, loading, error: pageError, refetch } = useQuery<Paginated<TurmaApi>>(() => turmasApi.list(queryParams), [queryParams]);
  const { data: nucleosData, loading: loadingNucleos, error: nucleosError } = useQuery<Paginated<NucleoApi>>(() => nucleosApi.list({ limit: 500 }), []);
  const { data: atividadesData, error: atividadesError } = useQuery<Paginated<AtividadeApi>>(() => atividadesApi.list({ limit: 500 }), []);

  const nucleos = useMemo(() => nucleosData?.data ?? [], [nucleosData]);
  const atividades = useMemo(() => atividadesData?.data ?? [], [atividadesData]);

  const nucleoById = useMemo<Record<string, ReturnType<typeof normalizarNucleoLocalizacao>>>(() => {
    return Object.fromEntries(nucleos.map((n) => [n.id, normalizarNucleoLocalizacao(n)]));
  }, [nucleos]);

  const atividadesById = useMemo<Record<string, AtividadeApi>>(() => {
    return Object.fromEntries(atividades.map((a) => [a.id, a]));
  }, [atividades]);

  const rawResultado = useMemo(() => pageData?.data ?? [], [pageData]);

  const resultado = useMemo(() => {
    const termoBusca = normalizarTextoBusca(ativos.busca);
    return rawResultado.filter((tTurma: TurmaApi) => {
      const atividade = (tTurma.atividadeId ? atividadesById[tTurma.atividadeId] : undefined) || tTurma.atividade;
      const ehUsoInterno = tTurma.tipo === "operacional" || Boolean(atividade?.usoInterno);

      // Ocultar uso interno e operacional por padrão
      if (!mostrarUsoInterno && ehUsoInterno) return false;

      const nucleoEncontrado =
        nucleoById[tTurma.nucleoId] ??
        (tTurma.nucleo ? normalizarNucleoLocalizacao(tTurma.nucleo) : undefined);
      const estadoUf = nucleoEncontrado?.estadoUf ?? "Não informado";
      const cidadeNome = nucleoEncontrado?.cidadeNome ?? "Não informada";

      // Filtro de busca geral (nome, apelido do dicionário, núcleo, atividade, professor, dias, idade, tipo)
      if (termoBusca) {
        const termoGrupo = t("turma", "Grupo", false, atividade);
        const nomeAdaptado = formatarNomeGrupo(tTurma.nome, termoGrupo);
        const diasStr = ehUsoInterno ? "" : ordenarDiasTurma(tTurma.slots).join(" ");
        const idadeStr =
          !ehUsoInterno && tTurma.idadeMinima != null && tTurma.idadeMaxima != null
            ? `${tTurma.idadeMinima} a ${tTurma.idadeMaxima} anos`
            : "";
        const tipoStr = tTurma.tipo === "operacional" ? "operacional" : atividade?.usoInterno ? "uso interno" : "regular";
        const textoBusca = normalizarTextoBusca(
          [
            tTurma.nome,
            nomeAdaptado,
            tTurma.identificador ?? "",
            nucleoEncontrado?.identificacao ?? "",
            nucleoEncontrado?.nomeLocal ?? "",
            atividade?.nome ?? "",
            (tTurma.responsaveisNomes ?? []).join(" "),
            diasStr,
            idadeStr,
            tTurma.faixaEtaria?.nome ?? "",
            tTurma.faixaEtaria?.sigla ?? "",
            tipoStr,
            tTurma.exclusiva ? "exclusiva" : "",
          ].join(" ")
        );
        if (!textoBusca.includes(termoBusca)) {
          return false;
        }
      }

      // Filtro de atividade
      if (ativos.atividadeId && tTurma.atividadeId !== ativos.atividadeId) {
        return false;
      }

      // Filtro de exclusiva
      if (ativos.exclusiva !== "") {
        const isExclusiva = ativos.exclusiva === "true";
        if (Boolean(tTurma.exclusiva) !== isExclusiva) return false;
      }

      // Filtro de núcleo na barra local
      if (ativos.nucleoId && tTurma.nucleoId !== ativos.nucleoId) {
        return false;
      }

      // Localização global do topo
      const objIdNucleo = nucleoEncontrado?.organizacao?.objetoId;
      const bateObjeto = objetoId === "Todos" || (Boolean(objIdNucleo) && objIdNucleo === objetoId);
      const bateEstado = estado === "Todos" || estadoUf === estado;
      const bateCidade = cidade === "Todas" || cidadeNome === cidade;
      const bateOrg = organizacaoId === "Todas" || nucleoEncontrado?.organizacaoId === organizacaoId;
      const bateNucleoGlobal = nucleoId === "Todos" || tTurma.nucleoId === nucleoId;
      if (!bateObjeto || !bateEstado || !bateCidade || !bateOrg || !bateNucleoGlobal) return false;

      // Filtro de idade: turma deve cobrir a faixa
      const minFiltro = ativos.idadeMin !== "" ? Number(ativos.idadeMin) : null;
      const maxFiltro = ativos.idadeMax !== "" ? Number(ativos.idadeMax) : null;
      const bateIdade =
        (minFiltro === null || (tTurma.idadeMinima != null && tTurma.idadeMinima >= minFiltro)) &&
        (maxFiltro === null || (tTurma.idadeMaxima != null && tTurma.idadeMaxima <= maxFiltro));
      if (!bateIdade) return false;

      // Filtro de dias: turma deve ter slot em TODOS os dias selecionados
      const diasFiltro = ativos.diasSemana;
      const bateDias =
        diasFiltro.length === 0 ||
        diasFiltro.every((dia) => (tTurma.slots ?? []).some((s) => s.dia === dia));
      if (!bateDias) return false;

      return true;
    });
  }, [rawResultado, objetoId, estado, cidade, organizacaoId, nucleoId, nucleoById, atividadesById, mostrarUsoInterno, ativos, t]);

  const selectedIdsVisiveis = useMemo(() => {
    const ids = new Set(resultado.map((item) => item.id));
    return selectedIds.filter((id) => ids.has(id));
  }, [selectedIds, resultado]);

  const vagasParaAdicionar = /^\d+$/.test(ajusteVagas.trim()) ? Number.parseInt(ajusteVagas.trim(), 10) : 0;
  const vagasAdicionarValidas = Number.isInteger(vagasParaAdicionar) && vagasParaAdicionar > 0;

  async function ajustarVagasLote() {
    if (selectedIdsVisiveis.length === 0 || !vagasAdicionarValidas) return;
    setProcessando(true);
    try {
      const turmasSelecionadas = resultado.filter((t) => selectedIdsVisiveis.includes(t.id));
      await Promise.all(
        turmasSelecionadas.map(async (t) => {
          const novasVagas = (t.vagasTotais || 0) + vagasParaAdicionar;
          await turmasApi.update(t.id, { vagasTotais: novasVagas });
        })
      );
      toast.success(`Vagas aumentadas com sucesso em ${selectedIdsVisiveis.length} ${t("turma", "turma", selectedIdsVisiveis.length > 1).toLowerCase()}`);
      setModalVagas(false);
      setAjusteVagas("");
      refetch();
      setSelectedIds([]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro desconhecido";
      toast.error("Erro ao aumentar vagas: " + msg);
    } finally {
      setProcessando(false);
    }
  }

  const carregando = loading || loadingNucleos;
  const erroApoio = nucleosError || atividadesError;

  const total = resultado.length;
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const pagina = paginaState.scope === filterScopeKey ? Math.min(paginaState.page, totalPages) : 1;
  const resultadoPaginado = useMemo(() => {
    const from = (pagina - 1) * PER_PAGE;
    return resultado.slice(from, from + PER_PAGE);
  }, [resultado, pagina]);

  const aplicar = useCallback(() => { setPagina(1); setAtivos(filtros); }, [filtros, setPagina]);
  const limpar = useCallback(() => { setFiltros(EMPTY); setAtivos(EMPTY); setPagina(1); }, [setPagina]);

  const confirmarExclusao = async () => {
    if (!turmaParaExcluir) return;
    setExcluindo(true);
    try {
      await turmasApi.remove(turmaParaExcluir.id);
      toast.success(`${t("turma", "Turma")} "${turmaParaExcluir.nome}" excluída com sucesso.`);
      setTurmaParaExcluir(null);
      setPagina(1);
      refetch();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Ocorreu um erro.";
      toast.error(`Erro ao excluir ${t("turma", "turma").toLowerCase()}: ` + msg);
    } finally {
      setExcluindo(false);
    }
  };

  function exportarSelecionadosCsv() {
    const selecionados = resultado.filter((item) => selectedIdsVisiveis.includes(item.id));
    if (selecionados.length === 0) return;

    const headers = [
      "ID",
      "Turma",
      "Tipo",
      "Nucleo",
      "Atividade",
      "Faixa Etaria",
      "Dias",
      "Vagas Totais",
      "Matriculados",
      "Vagas Livres",
      "Excedente",
      "Exclusiva",
    ];

    const rows = selecionados.map((item) => {
      const nucleo = nucleoById[item.nucleoId] ?? item.nucleo;
      const atividade = atividades.find((a) => a.id === item.atividadeId) || item.atividade;
      const ehUsoInterno = item.tipo === "operacional" || Boolean(atividade?.usoInterno);
      const faixa =
        !ehUsoInterno && item.idadeMinima != null && item.idadeMaxima != null
          ? `${item.idadeMinima} a ${item.idadeMaxima} anos`
          : "";
      const dias = ehUsoInterno ? "" : ordenarDiasTurma(item.slots).join(", ");
      const matriculadosCount = item.vagasOcupadas ?? 0;
      const vagasTotais = item.vagasTotais || 0;
      const { vagasLivres, excedente } = calcularStatusVagas(vagasTotais, matriculadosCount);

      return [
        escaparCelulaCsv(item.id),
        escaparCelulaCsv(item.nome),
        escaparCelulaCsv(item.tipo === "operacional" ? "Operacional" : atividade?.usoInterno ? "Uso Interno" : "Regular"),
        escaparCelulaCsv(nucleo?.identificacao || ""),
        escaparCelulaCsv(atividade?.nome || ""),
        escaparCelulaCsv(faixa),
        escaparCelulaCsv(dias),
        escaparCelulaCsv(ehUsoInterno ? "" : vagasTotais),
        escaparCelulaCsv(ehUsoInterno ? "" : matriculadosCount),
        escaparCelulaCsv(ehUsoInterno ? "" : vagasLivres),
        escaparCelulaCsv(ehUsoInterno ? "" : excedente > 0 ? `${excedente} acima` : "0"),
        escaparCelulaCsv(item.exclusiva ? "Sim" : "Não"),
      ];
    });

    const csv = "\uFEFF" + [headers.join(";"), ...rows.map((r) => r.join(";"))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `turmas_selecionadas_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success(`${selecionados.length} ${t("turma", "turma", selecionados.length > 1).toLowerCase()} exportada(s) em CSV.`);
  }

  const toggleSelectAll = () => {
    if (selectedIdsVisiveis.length === resultado.length && resultado.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(resultado.map((t) => t.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const allSelected = resultado.length > 0 && selectedIdsVisiveis.length === resultado.length;

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title={t("turma", "Turma", true)}
        description={`${t("turma", "Turmas", true)} vinculadas aos ${t("local", "núcleos", true).toLowerCase()} e ${t("atividade", "atividades", true).toLowerCase()} com gestão de vagas e ${t("beneficiario", "matriculados", true).toLowerCase()}`}
        actions={
          <div className="flex items-center gap-3">
            <ViewToggle mode={viewMode} onChange={setViewMode} />
            <LinkButton href="/turmas/novo">{`Nova ${t("turma", "Turma").toLowerCase()}`}</LinkButton>
          </div>
        }
      />

      <FilterBar onFilter={aplicar} onClear={limpar}>
        <Field label="Busca" className="xl:col-span-2">
          <Input
            placeholder={`Nome, ${t("local", "núcleo").toLowerCase()}, ${t("atividade", "atividade").toLowerCase()}, professor ou dia...`}
            value={filtros.busca}
            onChange={(e) => setFiltros((f) => ({ ...f, busca: e.target.value }))}
          />
        </Field>
        <Field label={t("local", "Núcleo")} className="xl:col-span-2">
          <Select
            value={filtros.nucleoId}
            onChange={(e) => setFiltros((f) => ({ ...f, nucleoId: e.target.value }))}
          >
            <option value="">Todos</option>
            {nucleos.map((n) => (
              <option key={n.id} value={n.id}>
                {n.identificacao}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("atividade", "Atividade")} className="xl:col-span-1">
          <Select
            value={filtros.atividadeId}
            onChange={(e) => setFiltros((f) => ({ ...f, atividadeId: e.target.value }))}
          >
            <option value="">Todas</option>
            {atividades.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nome}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Exclusiva" className="xl:col-span-1">
          <Select
            value={filtros.exclusiva}
            onChange={(e) => setFiltros((f) => ({ ...f, exclusiva: e.target.value }))}
          >
            <option value="">Todas</option>
            <option value="true">Sim</option>
            <option value="false">Não</option>
          </Select>
        </Field>

        <Field label="Faixa Etária" className="sm:col-span-2 lg:col-span-1 xl:col-span-2">
          <div className="flex items-center gap-1.5">
            <div className="flex-1">
              <Select
                value={filtros.idadeMin}
                onChange={(e) => setFiltros((f) => ({ ...f, idadeMin: e.target.value }))}
              >
                <option value="">De: mín</option>
                {Array.from({ length: 27 }, (_, i) => i + 4).map((idade) => (
                  <option key={idade} value={idade}>
                    {idade} anos
                  </option>
                ))}
              </Select>
            </div>
            <span className="text-xs font-semibold text-zinc-400">até</span>
            <div className="flex-1">
              <Select
                value={filtros.idadeMax}
                onChange={(e) => setFiltros((f) => ({ ...f, idadeMax: e.target.value }))}
              >
                <option value="">Até: máx</option>
                {Array.from({ length: 27 }, (_, i) => i + 4).map((idade) => (
                  <option key={idade} value={idade}>
                    {idade} anos
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </Field>

        <Field label={`Dias com ${t("sessao", "Aula")}`} className="sm:col-span-2 lg:col-span-2 xl:col-span-3">
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {DIAS_SEMANA.map((dia) => {
              const ativo = filtros.diasSemana.includes(dia);
              return (
                <button
                  key={dia}
                  type="button"
                  onClick={() =>
                    setFiltros((f) => ({
                      ...f,
                      diasSemana: ativo
                        ? f.diasSemana.filter((d) => d !== dia)
                        : [...f.diasSemana, dia],
                    }))
                  }
                  className={`h-9 min-w-[2.5rem] px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer border flex items-center justify-center ${
                    ativo
                      ? "bg-sky-600 border-sky-600 text-white shadow-xs"
                      : "bg-zinc-50 border-zinc-200 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                  }`}
                >
                  {dia}
                </button>
              );
            })}
            {filtros.diasSemana.length > 0 && (
              <button
                type="button"
                onClick={() => setFiltros((f) => ({ ...f, diasSemana: [] }))}
                className="ml-1 text-[11px] font-semibold text-zinc-400 hover:text-zinc-600 underline cursor-pointer"
              >
                Limpar
              </button>
            )}
          </div>
        </Field>

        <Field label="Atividades internas" className="xl:col-span-1">
          <label className="flex h-9 items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50/60 px-3 cursor-pointer hover:bg-zinc-100/80 transition-colors">
            <span className="text-xs font-medium text-zinc-700">Exibir</span>
            <input
              type="checkbox"
              checked={mostrarUsoInterno}
              onChange={(e) => setMostrarUsoInterno(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300 accent-sky-600 cursor-pointer"
            />
          </label>
        </Field>
      </FilterBar>

      {erroApoio && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>Aviso ao carregar opções de apoio: {erroApoio}</span>
        </div>
      )}

      <Card>
        {carregando ? (
          <div className="px-5 py-8 text-center text-sm text-zinc-400">Carregando…</div>
        ) : pageError ? (
          <div className="flex flex-col items-center gap-3 px-5 py-8 text-center">
            <AlertCircle className="h-6 w-6 text-red-500" />
            <p className="text-sm font-medium text-red-600">
              Não foi possível carregar as {t("turma", "turmas", true).toLowerCase()}: {pageError}
            </p>
            <Button type="button" size="sm" variant="outline" onClick={refetch}>
              Tentar novamente
            </Button>
          </div>
        ) : (
          <>
            {viewMode === "cards" ? (
              <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {resultado.length === 0 ? (
                  <div className="col-span-full px-5 py-8 text-center text-sm text-zinc-400">
                    Nenhuma {t("turma", "turma").toLowerCase()} encontrada.
                  </div>
                ) : (
                  resultadoPaginado.map((tTurma) => {
                    const nucleo = nucleoById[tTurma.nucleoId] ?? tTurma.nucleo;
                    const atividade = atividades.find((a) => a.id === tTurma.atividadeId) || tTurma.atividade;
                    const ehUsoInterno = tTurma.tipo === "operacional" || Boolean(atividade?.usoInterno);
                    const termoGrupo = t("turma", "Grupo", false, atividade);
                    const nomeAdaptado = formatarNomeGrupo(tTurma.nome, termoGrupo);
                    const isSelected = selectedIdsVisiveis.includes(tTurma.id);
                    const matriculadosCount = tTurma.vagasOcupadas ?? 0;
                    const vagasTotais = tTurma.vagasTotais || 0;
                    const { vagasLivres, excedente, vagasOcupadasPct } = calcularStatusVagas(vagasTotais, matriculadosCount);
                    const diasOrdenados = ordenarDiasTurma(tTurma.slots);

                    return (
                      <div
                        key={tTurma.id}
                        className={`group relative overflow-hidden rounded-2xl border transition-all flex flex-col gap-3.5 p-4 ${
                          ehUsoInterno ? "justify-start" : "justify-between"
                        } ${
                          isSelected
                            ? "border-sky-500 bg-sky-50/30 ring-2 ring-sky-500/20 shadow-xs"
                            : "border-zinc-200 bg-white hover:border-zinc-300 hover:shadow-xs"
                        }`}
                      >
                        {/* Checkbox Elegante no Canto Superior Esquerdo */}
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
                            onChange={() => toggleSelectOne(tTurma.id)}
                            className="sr-only"
                          />
                          <Check className={`h-4 w-4 stroke-[3] transition-transform ${isSelected ? "scale-100 text-white" : "scale-85 text-zinc-400 opacity-60 group-hover:opacity-100"}`} />
                        </label>

                        {/* Header: Tag Grupo/Turma, Nome & Status */}
                        <div className="flex items-start justify-between gap-2 pl-7">
                          <div>
                            <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                              <span className="rounded-md bg-sky-100 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-sky-800">
                                {termoGrupo}
                              </span>
                              {tTurma.exclusiva && (
                                <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-800">
                                  Exclusiva
                                </span>
                              )}
                              {ehUsoInterno && (
                                <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-zinc-500">
                                  {tTurma.tipo === "operacional" ? "Operacional" : "Uso Interno"}
                                </span>
                              )}
                            </div>
                            <Link href={`/turmas/${tTurma.id}`} className="font-bold text-zinc-900 text-sm hover:text-sky-600">
                              {nomeAdaptado}
                            </Link>
                          </div>
                          {!ehUsoInterno && (
                            <span className="shrink-0 whitespace-nowrap rounded-xl bg-sky-50 border border-sky-200 px-2.5 py-1 text-xs font-extrabold text-sky-700 shadow-2xs">
                              {vagasTotais} vagas
                            </span>
                          )}
                        </div>

                        {/* Vínculos de Núcleo & Atividade */}
                        <div className="flex flex-col gap-1.5 border-t border-zinc-100 pt-2 text-xs">
                          <div className="flex flex-col gap-1 rounded-lg bg-zinc-50/80 p-2 border border-zinc-100">
                            {nucleo?.identificacao && (
                              <div className="flex items-center gap-1.5 text-zinc-600">
                                <span className="shrink-0 rounded-md bg-violet-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-violet-700">
                                  {t("local", "Núcleo")}
                                </span>
                                <span className="font-medium truncate text-zinc-800">{nucleo.identificacao}</span>
                              </div>
                            )}
                            {atividade?.nome && (
                              <div className="flex items-center gap-1.5 text-zinc-600">
                                <span className="shrink-0 rounded-md bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-700">
                                  {t("atividade", "Atividade")}
                                </span>
                                <span className="font-medium truncate text-zinc-800">{atividade.nome}</span>
                              </div>
                            )}
                            {!ehUsoInterno && tTurma.idadeMinima != null && tTurma.idadeMaxima != null && (
                              <div className="flex items-center gap-1.5 text-zinc-600">
                                <span className="shrink-0 rounded-md bg-sky-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-sky-700">
                                  Idade
                                </span>
                                <span className="font-medium text-zinc-800">{tTurma.idadeMinima} a {tTurma.idadeMaxima} anos</span>
                              </div>
                            )}
                            {!ehUsoInterno && diasOrdenados.length > 0 && (
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="shrink-0 rounded-md bg-orange-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-orange-700">
                                  Dias
                                </span>
                                <div className="flex gap-1 flex-wrap">
                                  {diasOrdenados.map((dia) => (
                                    <span key={dia} className="rounded-md bg-zinc-200 px-1.5 py-0.5 text-[9px] font-bold text-zinc-700">
                                      {dia}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Indicadores de Ocupação — apenas para turmas de alunos */}
                        {!ehUsoInterno && (
                          <div className="flex flex-col gap-1.5 border-t border-zinc-100 pt-2 text-xs">
                            <div className="flex items-center justify-between text-zinc-600">
                              <span className="flex items-center gap-1 font-semibold text-zinc-800">
                                <Users className="h-3.5 w-3.5 text-sky-600" />
                                <span>{matriculadosCount} de {vagasTotais} {t("beneficiario", "alunos", true, atividade).toLowerCase()}</span>
                              </span>
                              <span className="font-bold text-sky-700">{vagasOcupadasPct}% ocupado</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                              <div className="h-full rounded-full bg-sky-500" style={{ width: `${vagasOcupadasPct}%` }} />
                            </div>
                            <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                              <span>{vagasLivres} {vagasLivres === 1 ? "vaga livre" : "vagas livres"}</span>
                              {excedente > 0 && (
                                <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-200">
                                  {excedente} acima
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Botões de Ação: Detalhes, Editar e Excluir */}
                        <div className="flex items-center justify-end gap-2 border-t border-zinc-100/60 pt-2.5 mt-auto">
                          <Link
                            href={`/turmas/${tTurma.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 transition-colors shadow-2xs"
                          >
                            Detalhes
                          </Link>

                          <Link
                            href={`/turmas/${tTurma.id}/editar`}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 transition-colors shadow-2xs"
                          >
                            Editar
                          </Link>

                          {matriculadosCount === 0 && (
                            <button
                              type="button"
                              onClick={() => setTurmaParaExcluir(tTurma)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 transition-colors shadow-2xs cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Excluir
                            </button>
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
                      <th className="px-5 py-3">{t("turma", "Turma")}</th>
                      <th className="px-5 py-3">{t("local", "Núcleo")}</th>
                      <th className="px-5 py-3">{t("atividade", "Atividade")}</th>
                      <th className="px-5 py-3">Idade</th>
                      <th className="px-5 py-3">Dias</th>
                      <th className="px-5 py-3 text-center">{t("beneficiario", "Matriculados", true)} / Vagas</th>
                      <th className="px-5 py-3">Exclusiva</th>
                      <th className="px-5 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resultado.length === 0 ? (
                      <tr><td colSpan={9} className="px-5 py-8 text-center text-sm text-zinc-400">Nenhuma {t("turma", "turma").toLowerCase()} encontrada.</td></tr>
                    ) : resultadoPaginado.map((turmaItem) => {
                      const nucleo = nucleoById[turmaItem.nucleoId] ?? turmaItem.nucleo;
                      const atividade = atividades.find((a) => a.id === turmaItem.atividadeId) || turmaItem.atividade;
                      const ehUsoInterno = turmaItem.tipo === "operacional" || Boolean(atividade?.usoInterno);
                      const isSelected = selectedIdsVisiveis.includes(turmaItem.id);
                      const matriculadosCount = turmaItem.vagasOcupadas ?? 0;
                      const vagasTotais = turmaItem.vagasTotais || 0;
                      const { vagasLivres, excedente } = calcularStatusVagas(vagasTotais, matriculadosCount);
                      const diasOrdenados = ordenarDiasTurma(turmaItem.slots);

                      return (
                        <tr key={turmaItem.id} className={`border-b border-zinc-100 last:border-0 hover:bg-zinc-50 ${isSelected ? "bg-sky-50/30" : ""}`}>
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectOne(turmaItem.id)}
                              className="h-4 w-4 rounded border-zinc-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                            />
                          </td>
                          <td className="px-5 py-3 font-medium text-zinc-900">
                            <div className="flex items-center gap-2 flex-wrap">
                              <Link href={`/turmas/${turmaItem.id}`} className="hover:text-sky-600 hover:underline">
                                {formatarNomeGrupo(turmaItem.nome, t("turma", "Grupo", false, atividade))}
                              </Link>
                              {ehUsoInterno && (
                                <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-zinc-500">
                                  {turmaItem.tipo === "operacional" ? "Operacional" : "Uso Interno"}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-5 py-3 text-zinc-600">{nucleo?.identificacao ?? "—"}</td>
                          <td className="px-5 py-3 text-zinc-600">{atividade?.nome ?? "—"}</td>
                          <td className="px-5 py-3">
                            {!ehUsoInterno && turmaItem.idadeMinima != null && turmaItem.idadeMaxima != null ? (
                              <Badge tone="sky">{turmaItem.idadeMinima} a {turmaItem.idadeMaxima} anos</Badge>
                            ) : (
                              <span className="text-zinc-400">—</span>
                            )}
                          </td>
                          <td className="px-5 py-3">
                            {!ehUsoInterno && diasOrdenados.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {diasOrdenados.map((dia) => (
                                  <span key={dia} className="rounded-md bg-zinc-200/80 px-1.5 py-0.5 text-[10px] font-bold text-zinc-700">
                                    {dia}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-zinc-400">—</span>
                            )}
                          </td>
                          <td className="px-5 py-3 text-center">
                            {ehUsoInterno ? (
                              <span className="text-zinc-400">—</span>
                            ) : (
                              <div className="inline-flex flex-col items-center gap-0.5">
                                <span className="font-semibold text-sky-700">
                                  {matriculadosCount} / {vagasTotais}
                                </span>
                                <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                                  <span>{vagasLivres} {vagasLivres === 1 ? "livre" : "livres"}</span>
                                  {excedente > 0 && (
                                    <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-200">
                                      {excedente} acima
                                    </span>
                                  )}
                                </div>
                              </div>
                            )}
                          </td>
                          <td className="px-5 py-3">
                            <Badge tone={turmaItem.exclusiva ? "amber" : "zinc"}>{turmaItem.exclusiva ? "Sim" : "Não"}</Badge>
                          </td>
                          <td className="px-5 py-3 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <Link
                                href={`/turmas/${turmaItem.id}`}
                                className="text-xs font-semibold text-zinc-700 hover:text-sky-600 hover:underline"
                              >
                                Detalhes
                              </Link>
                              <span className="text-zinc-300">|</span>
                              <Link
                                href={`/turmas/${turmaItem.id}/editar`}
                                className="text-xs font-semibold text-sky-600 hover:underline"
                              >
                                Editar
                              </Link>
                              {matriculadosCount === 0 && (
                                <>
                                  <span className="text-zinc-300">|</span>
                                  <button
                                    type="button"
                                    onClick={() => setTurmaParaExcluir(turmaItem)}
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
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
        <Pagination currentPage={pagina} totalPages={totalPages} totalItems={total} itemsPerPage={PER_PAGE} onPageChange={setPagina} />
      </Card>

      {/* Modal de Confirmação de Exclusão de Turma */}
      {turmaParaExcluir && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-zinc-900">Excluir {t("turma", "Turma")}</h3>
                <p className="text-xs text-zinc-500">Esta ação moverá a {t("turma", "turma").toLowerCase()} para a lixeira.</p>
              </div>
            </div>

            <p className="text-sm text-zinc-600">
              Tem certeza que deseja excluir a {t("turma", "turma").toLowerCase()} <strong>{turmaParaExcluir.nome}</strong>?
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setTurmaParaExcluir(null)}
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

      <BulkActionsBar
        selectedCount={selectedIdsVisiveis.length}
        totalCount={resultado.length}
        allSelected={allSelected}
        onSelectAll={toggleSelectAll}
        onClearSelection={() => setSelectedIds([])}
      >
        <button
          type="button"
          onClick={() => {
            setAjusteVagas("");
            setModalVagas(true);
          }}
          disabled={processando}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white transition-all shadow-xs disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Users className="h-3.5 w-3.5" />
          <span>Aumentar Vagas</span>
        </button>

        <button
          type="button"
          onClick={exportarSelecionadosCsv}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Exportar</span>
        </button>
      </BulkActionsBar>

      {/* Modal de Aumentar Vagas em Lote */}
      {modalVagas && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 mb-2">
              Aumentar Vagas em {selectedIdsVisiveis.length} {t("turma", "Turma", selectedIdsVisiveis.length > 1)}
            </h3>
            <p className="text-xs text-zinc-500 mb-4">
              Informe quantas vagas deseja adicionar (ex: 5 para somar 5 vagas). Não é permitido reduzir vagas aqui.
            </p>
            <input
              type="number"
              min={1}
              step={1}
              value={ajusteVagas}
              onChange={(e) => setAjusteVagas(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="Ex: 5"
              className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent p-3 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:ring-2 focus:ring-sky-500"
            />
            <div className="flex gap-3 mt-5">
              <button
                type="button"
                onClick={() => {
                  setModalVagas(false);
                  setAjusteVagas("");
                }}
                className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-sm font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={ajustarVagasLote}
                disabled={processando || !vagasAdicionarValidas}
                className="flex-1 rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {processando ? "Salvando..." : "Confirmar Aumento"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
