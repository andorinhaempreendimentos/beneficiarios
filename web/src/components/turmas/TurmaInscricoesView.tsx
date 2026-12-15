"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  RotateCcw,
  Search,
  X,
  XCircle,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Input,
  LinkButton,
  PageHeader,
  Pagination,
  Textarea,
} from "@/components/ui";
import { useAuth } from "@/components/providers/AuthProvider";
import { useDicionario } from "@/components/providers/DictionaryProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useQuery } from "@/lib/hooks/useQuery";
import {
  inscricoesApi,
  turmasApi,
  type InscricaoApi,
  type Paginated,
  type TurmaApi,
} from "@/lib/api/services";
import { statusInscricaoLabel, statusInscricaoTone } from "@/lib/status";
import type { StatusInscricao } from "@/lib/types";
import { formatarData, formatarNomeGrupo } from "@/lib/utils";

const PER_PAGE = 20;

type StatusFiltro = "todas" | "pendente" | "reservada" | "aprovada" | "recusada" | "cancelada";

interface ResumoTurma {
  total: number;
  pendente: number;
  reservada: number;
  aprovada: number;
  recusada: number;
  cancelada: number;
}

interface TurmaInscricoesViewProps {
  turma: TurmaApi;
  podeEditar: boolean;
  erroInicial?: string | null;
}

export function TurmaInscricoesView({
  turma: turmaInicial,
  podeEditar,
  erroInicial = null,
}: TurmaInscricoesViewProps) {
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();
  const { t } = useDicionario();

  const [turma, setTurma] = useState<TurmaApi>(turmaInicial);
  const [statusFiltro, setStatusFiltro] = useState<StatusFiltro>("todas");
  const [buscaInput, setBuscaInput] = useState("");
  const [busca, setBusca] = useState("");
  const [pagina, setPagina] = useState(1);

  const [processandoId, setProcessandoId] = useState<string | null>(null);
  const [modalAcao, setModalAcao] = useState<{
    tipo: "recusar" | "cancelar";
    inscricao: InscricaoApi;
  } | null>(null);
  const [motivoRecusa, setMotivoRecusa] = useState("");

  useEffect(() => {
    const trimmed = buscaInput.trim();
    if (trimmed === busca) return;
    const timer = setTimeout(() => {
      setBusca(trimmed);
      setPagina(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [buscaInput, busca]);

  const canEdit = Boolean(podeEditar && !authLoading && !user?.isCoordenador);

  const {
    data: resumo,
    loading: loadingResumo,
    error: erroResumo,
    refetch: refetchResumo,
  } = useQuery<ResumoTurma>(
    () => inscricoesApi.resumoPorTurma(turma.id),
    [turma.id],
  );

  const {
    data: pageData,
    loading: loadingLista,
    error: erroLista,
    refetch: refetchLista,
  } = useQuery<Paginated<InscricaoApi>>(
    () =>
      inscricoesApi.list({
        turmaId: turma.id,
        status: statusFiltro !== "todas" ? statusFiltro : undefined,
        busca: busca || undefined,
        ocultarBeneficiarioExcluido: true,
        page: pagina,
        limit: PER_PAGE,
      }),
    [turma.id, statusFiltro, busca, pagina],
  );

  async function atualizarTurmaEListas() {
    refetchResumo();
    refetchLista();
    try {
      const atualizada = await turmasApi.get(turma.id);
      setTurma(atualizada);
    } catch {
      // Mantém metadados atuais da turma caso atualização pontual de vagas falhe
    }
  }

  async function executarMudancaStatus(
    id: string,
    acao: "aprovar" | "fila" | "recusar" | "cancelar",
    motivo?: string,
  ) {
    if (!canEdit) return;
    setProcessandoId(id);
    try {
      if (acao === "aprovar") {
        await inscricoesApi.aprovar(id);
        toast.success("Inscrição aprovada com sucesso!");
      } else if (acao === "fila") {
        await inscricoesApi.updateStatus(id, "reservada");
        toast.success("Inscrição movida para fila de espera.");
      } else if (acao === "recusar") {
        await inscricoesApi.recusar(id, motivo);
        toast.success("Inscrição recusada.");
      } else {
        await inscricoesApi.cancelar(id);
        toast.success("Inscrição cancelada.");
      }
      setModalAcao(null);
      setMotivoRecusa("");
      await atualizarTurmaEListas();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao atualizar inscrição.";
      toast.error(msg);
    } finally {
      setProcessandoId(null);
    }
  }

  async function confirmarModalAcao() {
    if (!modalAcao) return;
    if (modalAcao.tipo === "recusar") {
      if (!motivoRecusa.trim()) {
        toast.error("Informe o motivo da recusa.");
        return;
      }
      await executarMudancaStatus(modalAcao.inscricao.id, "recusar", motivoRecusa.trim());
    } else {
      await executarMudancaStatus(modalAcao.inscricao.id, "cancelar");
    }
  }

  const termoTurma = t("turma", "Grupo", false, turma.atividade);
  const termoBeneficiario = t("beneficiario", "Beneficiário", false, turma.atividade);
  const termoLocal = t("local", "Núcleo");
  const termoAtividade = t("atividade", "Atividade");
  const nomeAdaptado = formatarNomeGrupo(turma.nome, termoTurma);

  const usoInternoOuFechada =
    turma.tipo === "operacional" ||
    Boolean(turma.atividade?.usoInterno) ||
    turma.atividade?.disponivelPreInscricao === false;

  const vagasOcupadas = turma.vagasOcupadas ?? 0;
  const vagasTotais = turma.vagasTotais ?? 0;
  const vagasLivres = Math.max(0, vagasTotais - vagasOcupadas);

  const lista = pageData?.data ?? [];
  const totalListado = pageData?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalListado / PER_PAGE));
  const erroAtual = erroInicial || erroLista || erroResumo;

  const abasStatus: { value: StatusFiltro; label: string; count?: number }[] = [
    { value: "todas", label: "Todas", count: resumo?.total },
    { value: "pendente", label: "Pendentes", count: resumo?.pendente },
    { value: "reservada", label: "Fila de espera", count: resumo?.reservada },
    { value: "aprovada", label: "Aprovadas", count: resumo?.aprovada },
    { value: "recusada", label: "Recusadas", count: resumo?.recusada },
    { value: "cancelada", label: "Canceladas", count: resumo?.cancelada },
  ];

  const descricaoHeader = resumo
    ? `${resumo.total} inscrição(ões) · ${resumo.pendente} pendente(s) · ${resumo.reservada} na fila de espera`
    : "Carregando resumo de inscrições...";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Inscrições — ${nomeAdaptado}`}
        description={descricaoHeader}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!usoInternoOuFechada && (
              <Link
                href={`/inscricao/turma/${turma.id}`}
                target="_blank"
                className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-600 hover:bg-zinc-50"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Ver link público
              </Link>
            )}
            <LinkButton href={`/turmas/${turma.id}`} variant="outline">
              {`Voltar à ${termoTurma.toLowerCase()}`}
            </LinkButton>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{termoLocal}</p>
          <p className="mt-1 text-sm font-semibold text-zinc-900">
            {turma.nucleo?.identificacao ?? "—"}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{termoAtividade}</p>
          <p className="mt-1 text-sm font-semibold text-zinc-900">
            {turma.atividade?.nome ?? "—"}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Ocupação de vagas</p>
          <div className="mt-1 flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-zinc-900 tabular-nums">
              {vagasOcupadas}/{vagasTotais}
            </span>
            <Badge tone={vagasLivres > 0 ? "green" : "red"}>
              {vagasLivres > 0 ? `${vagasLivres} disponível(is)` : "Sem vagas livres"}
            </Badge>
          </div>
        </Card>
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-zinc-200 p-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {abasStatus.map((aba) => {
                const ativo = statusFiltro === aba.value;
                return (
                  <button
                    key={aba.value}
                    type="button"
                    onClick={() => {
                      setStatusFiltro(aba.value);
                      setPagina(1);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      ativo
                        ? "bg-zinc-900 text-white"
                        : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200/80 hover:text-zinc-900"
                    }`}
                  >
                    <span>{aba.label}</span>
                    {aba.count !== undefined && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                          ativo ? "bg-white/20 text-white" : "bg-white text-zinc-700"
                        }`}
                      >
                        {aba.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full md:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <Input
                value={buscaInput}
                onChange={(e) => setBuscaInput(e.target.value)}
                placeholder={`Buscar ${termoBeneficiario.toLowerCase()}, CPF ou celular...`}
                className="pl-9 pr-9 py-2 text-sm"
              />
              {buscaInput && (
                <button
                  type="button"
                  onClick={() => {
                    setBuscaInput("");
                    setBusca("");
                    setPagina(1);
                  }}
                  title="Limpar busca"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {erroAtual ? (
          <div className="flex flex-col items-center justify-center gap-3 px-5 py-10 text-center">
            <div className="flex items-center gap-2 text-sm font-medium text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Erro ao carregar inscrições: {erroAtual}</span>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={atualizarTurmaEListas}>
              <RotateCcw className="h-3.5 w-3.5" />
              Tentar novamente
            </Button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 text-left text-xs font-medium uppercase tracking-wide text-zinc-500">
                    <th className="px-5 py-3">{termoBeneficiario}</th>
                    <th className="px-5 py-3">Celular</th>
                    <th className="px-5 py-3">CPF</th>
                    <th className="px-5 py-3">Data</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingLista || loadingResumo ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-zinc-400">
                        Carregando inscrições...
                      </td>
                    </tr>
                  ) : lista.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-zinc-400">
                        {busca || statusFiltro !== "todas"
                          ? "Nenhuma inscrição encontrada para os filtros aplicados."
                          : "Nenhuma inscrição recebida para esta turma."}
                      </td>
                    </tr>
                  ) : (
                    lista.map((i) => {
                      const tone = statusInscricaoTone[i.status as StatusInscricao] ?? "zinc";
                      const label = statusInscricaoLabel[i.status as StatusInscricao] ?? i.status;
                      const emAnalise = i.status === "pendente" || i.status === "reservada";
                      const ocupado = processandoId === i.id;

                      return (
                        <tr
                          key={i.id}
                          className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50"
                        >
                          <td className="px-5 py-3">
                            <p className="font-medium text-zinc-800">
                              {i.beneficiario?.nomeCompleto ?? "Cadastro indisponível"}
                            </p>
                            {i.observacoes && (
                              <p className="mt-0.5 text-xs text-zinc-500 line-clamp-1" title={i.observacoes}>
                                {i.observacoes}
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-3 text-zinc-600">{i.beneficiario?.celular ?? "—"}</td>
                          <td className="px-5 py-3 text-zinc-600">{i.beneficiario?.cpf ?? "—"}</td>
                          <td className="px-5 py-3 text-zinc-600">{formatarData(i.criadoEm)}</td>
                          <td className="px-5 py-3">
                            <Badge tone={tone}>{label}</Badge>
                          </td>
                          <td className="px-5 py-3 text-right">
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              {canEdit && emAnalise && (
                                <>
                                  <button
                                    type="button"
                                    disabled={ocupado}
                                    onClick={() => executarMudancaStatus(i.id, "aprovar")}
                                    title="Aprovar inscrição"
                                    className="inline-flex items-center gap-1 rounded-md bg-green-50 px-2 py-1 text-xs font-semibold text-green-700 hover:bg-green-100 disabled:opacity-40 cursor-pointer"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Aprovar
                                  </button>
                                  {i.status === "pendente" && (
                                    <button
                                      type="button"
                                      disabled={ocupado}
                                      onClick={() => executarMudancaStatus(i.id, "fila")}
                                      title="Mover para fila de espera"
                                      className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-2 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-40 cursor-pointer"
                                    >
                                      <Clock className="h-3.5 w-3.5" />
                                      Fila
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={ocupado}
                                    onClick={() => {
                                      setMotivoRecusa("");
                                      setModalAcao({ tipo: "recusar", inscricao: i });
                                    }}
                                    title="Recusar inscrição"
                                    className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-40 cursor-pointer"
                                  >
                                    <XCircle className="h-3.5 w-3.5" />
                                    Recusar
                                  </button>
                                </>
                              )}
                              {canEdit && i.status === "aprovada" && (
                                <button
                                  type="button"
                                  disabled={ocupado}
                                  onClick={() => setModalAcao({ tipo: "cancelar", inscricao: i })}
                                  title="Cancelar inscrição"
                                  className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-200 disabled:opacity-40 cursor-pointer"
                                >
                                  Cancelar
                                </button>
                              )}
                              {i.beneficiario && (
                                <Link
                                  href={`/beneficiarios/${i.beneficiarioId}`}
                                  className="ml-1 text-xs font-medium text-sky-600 hover:underline"
                                >
                                  {`Ver ${termoBeneficiario.toLowerCase()}`}
                                </Link>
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

            {totalListado > 0 && (
              <Pagination
                currentPage={pagina}
                totalPages={totalPages}
                totalItems={totalListado}
                itemsPerPage={PER_PAGE}
                onPageChange={setPagina}
              />
            )}
          </>
        )}
      </Card>

      {modalAcao && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-zinc-900">
                  {modalAcao.tipo === "recusar" ? "Recusar inscrição" : "Cancelar inscrição"}
                </h3>
                <p className="mt-1 text-xs text-zinc-500">
                  {modalAcao.inscricao.beneficiario?.nomeCompleto ?? ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalAcao(null);
                  setMotivoRecusa("");
                }}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalAcao.tipo === "recusar" ? (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700">Motivo da recusa *</label>
                <Textarea
                  value={motivoRecusa}
                  onChange={(e) => setMotivoRecusa(e.target.value)}
                  placeholder="Descreva o motivo da recusa..."
                  rows={3}
                />
              </div>
            ) : (
              <p className="text-sm text-zinc-600">
                Esta ação marcará o pedido de inscrição como cancelado. Caso o participante já tenha sido matriculado na {termoTurma.toLowerCase()}, a desvinculação da lista de matriculados deve ser feita nos detalhes da {termoTurma.toLowerCase()}.
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setModalAcao(null);
                  setMotivoRecusa("");
                }}
                disabled={processandoId === modalAcao.inscricao.id}
              >
                Voltar
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                loading={processandoId === modalAcao.inscricao.id}
                onClick={confirmarModalAcao}
              >
                {modalAcao.tipo === "recusar" ? "Confirmar recusa" : "Confirmar cancelamento"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
