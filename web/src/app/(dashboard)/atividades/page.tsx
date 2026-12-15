"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { Download, Trash2, Sun, Check, AlertCircle, RotateCcw } from "lucide-react";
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
import { useToast } from "@/components/providers/ToastProvider";
import { useAuth } from "@/components/providers/AuthProvider";
import { useDicionario } from "@/components/providers/DictionaryProvider";
import { createClient } from "@/lib/supabase/client";
import {
  atividadesApi,
  type Paginated,
  type AtividadeApi,
  type AtividadeVinculosResumo,
} from "@/lib/api/services";
import { getMensagemErro } from "@/lib/utils";

const TURNO_LABEL: Record<string, string> = { manha: "Manhã", tarde: "Tarde", noite: "Noite" };
const PER_PAGE = 15;
const EMPTY = { busca: "", turno: "", disponivelPreInscricao: "" };

type FiltrosAtividade = typeof EMPTY;

function escaparCelulaCsv(valor: unknown): string {
  const texto = String(valor ?? "").replace(/\r?\n/g, " ");
  const seguro = /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
  return `"${seguro.replace(/"/g, '""')}"`;
}

function getStatusAtividadeBadge(a: AtividadeApi): { label: string; labelCurto: string; tone: "green" | "zinc" } {
  if (a.usoInterno) {
    return { label: "Interna", labelCurto: "Interna", tone: "zinc" };
  }
  if (a.disponivelPreInscricao) {
    return { label: "Pré-inscrição Ativa", labelCurto: "Ativa", tone: "green" };
  }
  return { label: "Pré-inscrição Inativa", labelCurto: "Inativa", tone: "zinc" };
}

export default function AtividadesPage() {
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();
  const { t } = useDicionario();

  const termoAtividade = t("atividade", "Atividade");
  const termoAtividades = t("atividade", "Atividades", true);
  const termoLocais = t("local", "Núcleos", true);
  const termoTurmas = t("turma", "Turmas", true);
  const termoParticipantes = t("beneficiario", "Participantes", true);

  const [filtros, setFiltros] = useState<FiltrosAtividade>(EMPTY);
  const [ativos, setAtivos] = useState<FiltrosAtividade>(EMPTY);
  const [pagina, setPagina] = useState(1);
  const [viewMode, setViewMode] = useState<ViewMode>("cards");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [atividadeParaExcluir, setAtividadeParaExcluir] = useState<AtividadeApi | null>(null);
  const [excluindo, setExcluindo] = useState(false);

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
      sb.rpc("has_permissao", { p_modulo: "atividades", p_acao: "criar" }),
      sb.rpc("has_permissao", { p_modulo: "atividades", p_acao: "editar" }),
      sb.rpc("has_permissao", { p_modulo: "atividades", p_acao: "excluir" }),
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
    const mudou = (Object.keys(EMPTY) as Array<keyof FiltrosAtividade>).some(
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
    data: pageData,
    loading,
    error: pageError,
    refetch,
  } = useQuery<Paginated<AtividadeApi>>(
    () => atividadesApi.list({ ...ativos, page: pagina, limit: PER_PAGE }),
    [ativos, pagina],
  );

  const resultado = useMemo(() => pageData?.data ?? [], [pageData]);
  const atividadeIdsPagina = useMemo(() => resultado.map((a) => a.id), [resultado]);
  const atividadeIdsKey = atividadeIdsPagina.join(",");

  const {
    data: vinculosMap,
    loading: loadingVinculos,
    error: vinculosError,
    refetch: refetchVinculos,
  } = useQuery<Record<string, AtividadeVinculosResumo>>(
    () =>
      atividadeIdsPagina.length > 0
        ? atividadesApi.resumoVinculos(atividadeIdsPagina)
        : Promise.resolve({}),
    [atividadeIdsKey],
  );

  const validSelectedIds = useMemo(
    () => selectedIds.filter((id) => resultado.some((a) => a.id === id)),
    [selectedIds, resultado],
  );

  const total = pageData?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const erroAtual = pageError || vinculosError;

  function aplicar() {
    setPagina(1);
    setAtivos(filtros);
    setSelectedIds([]);
  }

  function limpar() {
    setFiltros(EMPTY);
    setAtivos(EMPTY);
    setPagina(1);
    setSelectedIds([]);
  }

  function recarregarTudo() {
    refetch();
    refetchVinculos();
  }

  const confirmarExclusao = async () => {
    if (!atividadeParaExcluir || !permissoes.excluir) return;
    setExcluindo(true);
    try {
      await atividadesApi.remove(atividadeParaExcluir.id);
      toast.success(`${termoAtividade} "${atividadeParaExcluir.nome}" excluída com sucesso.`);
      setAtividadeParaExcluir(null);
      setSelectedIds((prev) => prev.filter((id) => id !== atividadeParaExcluir.id));
      setPagina(1);
      recarregarTudo();
    } catch (err: unknown) {
      const msg = getMensagemErro(err, "Ocorreu um erro ao excluir.");
      toast.error(`Erro ao excluir ${termoAtividade.toLowerCase()}: ${msg}`);
    } finally {
      setExcluindo(false);
    }
  };

  const toggleSelectAll = () => {
    if (validSelectedIds.length === resultado.length && resultado.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(resultado.map((a) => a.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  };

  const exportarSelecionadosCsv = () => {
    const selecionados = resultado.filter((a) => validSelectedIds.includes(a.id));
    if (selecionados.length === 0) return;

    const headers = [
      "ID",
      "Nome",
      "Status",
      "Turnos",
      "Idade Minima",
      "Idade Maxima",
      termoLocais,
      termoTurmas,
      termoParticipantes,
      "Criado em",
    ];

    const linhas = selecionados.map((a) => {
      const counts = vinculosMap?.[a.id];
      const statusBadge = getStatusAtividadeBadge(a);
      const turnosTexto =
        a.turnos.length > 0
          ? a.turnos.map((turno) => TURNO_LABEL[turno] ?? turno).join(", ")
          : "Não definido";
      return [
        escaparCelulaCsv(a.id),
        escaparCelulaCsv(a.nome),
        escaparCelulaCsv(statusBadge.label),
        escaparCelulaCsv(turnosTexto),
        escaparCelulaCsv(a.idadeMinima ?? ""),
        escaparCelulaCsv(a.idadeMaxima ?? ""),
        escaparCelulaCsv(counts?.nucleosCount ?? 0),
        escaparCelulaCsv(counts?.turmasCount ?? 0),
        escaparCelulaCsv(counts?.beneficiariosCount ?? 0),
        escaparCelulaCsv(a.criadoEm),
      ].join(";");
    });

    const csv = "\uFEFF" + [headers.map(escaparCelulaCsv).join(";"), ...linhas].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "atividades_selecionadas.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`${selecionados.length} registro(s) exportado(s) em CSV.`);
  };

  const allSelected = resultado.length > 0 && validSelectedIds.length === resultado.length;

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title={termoAtividades}
        description="Modalidades esportivas, culturais e educacionais oferecidas no projeto"
        actions={
          <div className="flex items-center gap-3">
            <ViewToggle mode={viewMode} onChange={setViewMode} />
            {permissoes.criar && (
              <LinkButton href="/atividades/novo">{`Nova ${termoAtividade.toLowerCase()}`}</LinkButton>
            )}
          </div>
        }
      />

      <FilterBar onFilter={aplicar} onClear={limpar}>
        <Field label="Busca">
          <Input
            placeholder={`Nome da ${termoAtividade.toLowerCase()}`}
            value={filtros.busca}
            onChange={(e) => setFiltros((f) => ({ ...f, busca: e.target.value }))}
          />
        </Field>
        <Field label="Turno">
          <Select
            value={filtros.turno}
            onChange={(e) => {
              const turno = e.target.value;
              const prox = { ...filtros, turno };
              setFiltros(prox);
              setAtivos(prox);
              setPagina(1);
              setSelectedIds([]);
            }}
          >
            <option value="">Todos</option>
            <option value="manha">Manhã</option>
            <option value="tarde">Tarde</option>
            <option value="noite">Noite</option>
          </Select>
        </Field>
        <Field label="Pré-inscrição">
          <Select
            value={filtros.disponivelPreInscricao}
            onChange={(e) => {
              const disponivelPreInscricao = e.target.value;
              const prox = { ...filtros, disponivelPreInscricao };
              setFiltros(prox);
              setAtivos(prox);
              setPagina(1);
              setSelectedIds([]);
            }}
          >
            <option value="">Todas</option>
            <option value="true">Ativa</option>
            <option value="false">Inativa</option>
          </Select>
        </Field>
      </FilterBar>

      <Card>
        {erroAtual ? (
          <div className="flex flex-col items-center justify-center gap-3 px-5 py-10 text-center">
            <div className="flex items-center gap-2 text-sm font-medium text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Erro ao carregar {termoAtividades.toLowerCase()}: {erroAtual}</span>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={recarregarTudo}>
              <RotateCcw className="h-3.5 w-3.5" />
              Tentar novamente
            </Button>
          </div>
        ) : loading ? (
          <div className="px-5 py-10 text-center text-sm text-zinc-400">Carregando…</div>
        ) : (
          <>
            {viewMode === "cards" ? (
              <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {resultado.length === 0 ? (
                  <div className="col-span-full px-5 py-8 text-center text-sm text-zinc-400">
                    {`Nenhuma ${termoAtividade.toLowerCase()} encontrada.`}
                  </div>
                ) : (
                  resultado.map((a) => {
                    const isSelected = validSelectedIds.includes(a.id);
                    const counts = vinculosMap?.[a.id];
                    const nucleosCount = counts?.nucleosCount ?? 0;
                    const turmasCount = counts?.turmasCount ?? 0;
                    const beneficiariosCount = counts?.beneficiariosCount ?? 0;
                    const podeExcluirItem =
                      permissoes.excluir &&
                      !loadingVinculos &&
                      turmasCount === 0 &&
                      nucleosCount === 0;
                    const statusBadge = getStatusAtividadeBadge(a);

                    return (
                      <div
                        key={a.id}
                        className={`group relative overflow-hidden rounded-2xl border transition-all flex flex-col justify-between gap-3.5 p-4 ${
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
                            onChange={() => toggleSelectOne(a.id)}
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
                            <div className="flex items-center gap-1.5 mb-0.5">
                              <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-emerald-800">
                                {termoAtividade}
                              </span>
                            </div>
                            <Link
                              href={`/atividades/${a.id}`}
                              className="font-bold text-zinc-900 text-sm hover:text-sky-600"
                            >
                              {a.nome}
                            </Link>
                          </div>
                          <Badge tone={statusBadge.tone}>{statusBadge.label}</Badge>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 py-1 text-[10px]">
                          <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-zinc-700 font-medium">
                            Grupo: <strong>{a.termoGrupo || "Turma"}</strong>
                          </span>
                          <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-zinc-700 font-medium">
                            Sessão: <strong>{a.termoSessao || "Treino"}</strong>
                          </span>
                          <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-zinc-700 font-medium">
                            Resp.: <strong>{a.termoResponsavel || "Professor"}</strong>
                          </span>
                          <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-zinc-700 font-medium">
                            Part.: <strong>{a.termoParticipante || "Aluno"}</strong>
                          </span>
                        </div>

                        <div className="flex flex-col gap-1.5 border-t border-zinc-100 pt-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1">
                              <Sun className="h-3.5 w-3.5 text-amber-600" />
                              <span className="font-semibold text-zinc-700">Turnos:</span>
                            </div>
                            <div className="flex flex-wrap justify-end gap-1">
                              {a.turnos.length > 0 ? (
                                a.turnos.map((turno) => (
                                  <span
                                    key={turno}
                                    className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700"
                                  >
                                    {TURNO_LABEL[turno] ?? turno}
                                  </span>
                                ))
                              ) : (
                                <span className="text-zinc-400">Não definido</span>
                              )}
                            </div>
                          </div>

                          {(a.idadeMinima != null || a.idadeMaxima != null) && (
                            <div className="text-[11px] text-zinc-500">
                              Faixa etária:{" "}
                              <strong>
                                {a.idadeMinima ?? "—"} a {a.idadeMaxima ?? "—"} anos
                              </strong>
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-3 gap-1.5 text-[11px] border-t border-zinc-100 pt-2.5">
                          <div className="flex items-center gap-1.5 rounded-md bg-violet-50 px-2 py-1.5 text-violet-800 border border-violet-100 font-semibold">
                            <span className="h-2 w-2 rounded-full bg-violet-500 shrink-0" />
                            <span>{loadingVinculos ? "—" : nucleosCount} {termoLocais}</span>
                          </div>

                          <div className="flex items-center gap-1.5 rounded-md bg-sky-50 px-2 py-1.5 text-sky-800 border border-sky-100 font-semibold">
                            <span className="h-2 w-2 rounded-full bg-sky-500 shrink-0" />
                            <span>{loadingVinculos ? "—" : turmasCount} {termoTurmas}</span>
                          </div>

                          <div className="flex items-center gap-1.5 rounded-md bg-amber-50 px-2 py-1.5 text-amber-800 border border-amber-100 font-semibold">
                            <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" />
                            <span>{loadingVinculos ? "—" : beneficiariosCount} {termoParticipantes}</span>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 border-t border-zinc-100/60 pt-2.5">
                          <Link
                            href={`/atividades/${a.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 transition-colors shadow-2xs"
                          >
                            Detalhes
                          </Link>

                          {permissoes.editar && (
                            <Link
                              href={`/atividades/${a.id}/editar`}
                              className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 transition-colors shadow-2xs"
                            >
                              Editar
                            </Link>
                          )}

                          {podeExcluirItem && (
                            <button
                              type="button"
                              onClick={() => setAtividadeParaExcluir(a)}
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
                      <th className="px-5 py-3">{termoAtividade}</th>
                      <th className="px-5 py-3">Turnos</th>
                      <th className="px-5 py-3 text-center">{termoLocais}</th>
                      <th className="px-5 py-3 text-center">{termoTurmas}</th>
                      <th className="px-5 py-3 text-center">{termoParticipantes}</th>
                      <th className="px-5 py-3">Pré-inscrição</th>
                      <th className="px-5 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resultado.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-5 py-8 text-center text-sm text-zinc-400">
                          {`Nenhuma ${termoAtividade.toLowerCase()} encontrada.`}
                        </td>
                      </tr>
                    ) : (
                      resultado.map((a) => {
                        const isSelected = validSelectedIds.includes(a.id);
                        const counts = vinculosMap?.[a.id];
                        const nucleosCount = counts?.nucleosCount ?? 0;
                        const turmasCount = counts?.turmasCount ?? 0;
                        const beneficiariosCount = counts?.beneficiariosCount ?? 0;
                        const podeExcluirItem =
                          permissoes.excluir &&
                          !loadingVinculos &&
                          turmasCount === 0 &&
                          nucleosCount === 0;
                        const statusBadge = getStatusAtividadeBadge(a);

                        return (
                          <tr
                            key={a.id}
                            className={`border-b border-zinc-100 last:border-0 hover:bg-zinc-50 ${
                              isSelected ? "bg-sky-50/30" : ""
                            }`}
                          >
                            <td className="px-4 py-3">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleSelectOne(a.id)}
                                className="h-4 w-4 rounded border-zinc-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                              />
                            </td>
                            <td className="px-5 py-3 font-medium text-zinc-900">
                              <Link href={`/atividades/${a.id}`} className="hover:text-sky-600">
                                {a.nome}
                              </Link>
                            </td>
                            <td className="px-5 py-3 text-zinc-600">
                              {a.turnos.length > 0
                                ? a.turnos.map((turno) => TURNO_LABEL[turno] ?? turno).join(", ")
                                : "Não definido"}
                            </td>
                            <td className="px-5 py-3 text-center font-semibold text-violet-700">
                              {loadingVinculos ? "—" : nucleosCount}
                            </td>
                            <td className="px-5 py-3 text-center font-semibold text-sky-700">
                              {loadingVinculos ? "—" : turmasCount}
                            </td>
                            <td className="px-5 py-3 text-center font-semibold text-amber-700">
                              {loadingVinculos ? "—" : beneficiariosCount}
                            </td>
                            <td className="px-5 py-3">
                              <Badge tone={statusBadge.tone}>{statusBadge.labelCurto}</Badge>
                            </td>
                            <td className="px-5 py-3 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <Link
                                  href={`/atividades/${a.id}`}
                                  className="text-xs font-semibold text-zinc-600 hover:underline"
                                >
                                  Detalhes
                                </Link>
                                {permissoes.editar && (
                                  <>
                                    <span className="text-zinc-300">|</span>
                                    <Link
                                      href={`/atividades/${a.id}/editar`}
                                      className="text-xs font-semibold text-sky-600 hover:underline"
                                    >
                                      Editar
                                    </Link>
                                  </>
                                )}
                                {podeExcluirItem && (
                                  <>
                                    <span className="text-zinc-300">|</span>
                                    <button
                                      type="button"
                                      onClick={() => setAtividadeParaExcluir(a)}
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

      {atividadeParaExcluir && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-zinc-900">{`Excluir ${termoAtividade}`}</h3>
                <p className="text-xs text-zinc-500">Esta ação moverá o cadastro para a lixeira.</p>
              </div>
            </div>

            <p className="text-sm text-zinc-600">
              Tem certeza que deseja excluir <strong>{atividadeParaExcluir.nome}</strong>?
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAtividadeParaExcluir(null)}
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
                Confirmar Exclusão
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
        <button
          type="button"
          onClick={exportarSelecionadosCsv}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 transition-colors cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Exportar CSV</span>
        </button>
      </BulkActionsBar>
    </div>
  );
}
