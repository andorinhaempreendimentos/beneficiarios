"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import {
  AlertCircle,
  ClipboardCheck,
  MapPin,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Badge, Button, Card, LinkButton, PageHeader } from "@/components/ui";
import { useQuery } from "@/lib/hooks/useQuery";
import { coordenadoresApi, type CoordenadorApi } from "@/lib/api/coordenadores";
import { nucleosApi, type NucleoApi, type Paginated } from "@/lib/api/services";
import { supervisoesApi, type SupervisaoApi } from "@/lib/api/supervisoes";
import { createClient } from "@/lib/supabase/client";
import { statusFuncionarioLabel, statusFuncionarioTone } from "@/lib/status";
import type { StatusFuncionario } from "@/lib/types";
import { formatarData, formatarTelefone, getMensagemErro } from "@/lib/utils";

export default function DetalheCoordenadorPage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();
  const isCoordenador = Boolean(user?.isCoordenador);

  const [vinculando, setVinculando] = useState(false);
  const [removendo, setRemovendo] = useState(false);
  const [nucleoSelecionado, setNucleoSelecionado] = useState("");
  const [nucleoParaRemover, setNucleoParaRemover] = useState<NucleoApi | null>(null);

  const { data: permissoesData, loading: loadingPermissoes } = useQuery<{
    criar: boolean;
    excluir: boolean;
  }>(
    async () => {
      if (authLoading || !user || user.isCoordenador) {
        return { criar: false, excluir: false };
      }
      const sb = createClient();
      const [resCriar, resExcluir] = await Promise.all([
        sb.rpc("has_permissao", { p_modulo: "coordenadores", p_acao: "criar" }),
        sb.rpc("has_permissao", { p_modulo: "coordenadores", p_acao: "excluir" }),
      ]);
      return {
        criar: Boolean(resCriar.data),
        excluir: Boolean(resExcluir.data),
      };
    },
    [authLoading, user],
  );

  const podeVincular =
    !authLoading && !loadingPermissoes && Boolean(permissoesData?.criar) && !isCoordenador;
  const podeDesvincular =
    !authLoading && !loadingPermissoes && Boolean(permissoesData?.excluir) && !isCoordenador;

  const acessoBloqueado =
    !authLoading && isCoordenador && Boolean(user?.entidadeId) && user?.entidadeId !== id;

  const {
    data: coord,
    loading,
    error: erroCoord,
    refetch,
  } = useQuery<CoordenadorApi | null>(
    () => (acessoBloqueado ? Promise.resolve(null) : coordenadoresApi.get(id)),
    [id, acessoBloqueado],
  );

  const {
    data: nucleosData,
    error: erroNucleos,
    refetch: refetchNucleos,
  } = useQuery<Paginated<NucleoApi>>(
    () => (podeVincular ? nucleosApi.list({ limit: 500 }) : Promise.resolve({ data: [], total: 0, page: 1, limit: 500 })),
    [podeVincular],
  );

  const {
    data: supsData,
    error: erroSups,
    refetch: refetchSups,
  } = useQuery<Paginated<SupervisaoApi>>(
    () => (acessoBloqueado ? Promise.resolve({ data: [], total: 0, page: 1, limit: 10 }) : supervisoesApi.list({ coordenadorId: id, limit: 10 })),
    [id, acessoBloqueado],
  );

  const todosNucleos = useMemo(
    () =>
      (nucleosData?.data ?? [])
        .slice()
        .sort((a, b) => (a.identificacao || "").localeCompare(b.identificacao || "", "pt-BR")),
    [nucleosData],
  );
  const nucleosAtribuidos = useMemo(() => coord?.nucleos ?? [], [coord]);
  const nucleosIds = useMemo(() => new Set(nucleosAtribuidos.map((n) => n.id)), [nucleosAtribuidos]);
  const supervisoes = supsData?.data ?? [];

  async function vincular() {
    if (!podeVincular || !nucleoSelecionado) return;
    setVinculando(true);
    try {
      await coordenadoresApi.vincular(id, nucleoSelecionado);
      toast.success("Núcleo atribuído com sucesso.");
      setNucleoSelecionado("");
      refetch();
    } catch (err: unknown) {
      toast.error(getMensagemErro(err, "Erro ao atribuir núcleo."));
    } finally {
      setVinculando(false);
    }
  }

  async function confirmarDesvinculacao() {
    if (!podeDesvincular || !nucleoParaRemover) return;
    setRemovendo(true);
    try {
      await coordenadoresApi.desvincular(id, nucleoParaRemover.id);
      toast.success(`Núcleo "${nucleoParaRemover.identificacao}" removido.`);
      setNucleoParaRemover(null);
      refetch();
    } catch (err: unknown) {
      toast.error(getMensagemErro(err, "Erro ao remover núcleo."));
    } finally {
      setRemovendo(false);
    }
  }

  if (authLoading || loading) {
    return <div className="py-16 text-center text-sm text-zinc-400">Carregando…</div>;
  }

  if (acessoBloqueado) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Coordenador"
          actions={
            <LinkButton href="/coordenadores" variant="secondary">
              Voltar
            </LinkButton>
          }
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Sem permissão para visualizar a ficha de outro coordenador.</span>
          </div>
        </Card>
      </div>
    );
  }

  if (erroCoord || !coord) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Coordenador"
          actions={
            <LinkButton href="/coordenadores" variant="secondary">
              Voltar para coordenadores
            </LinkButton>
          }
        />
        <Card className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{erroCoord || "Coordenador não encontrado ou excluído."}</span>
            </div>
            <Button variant="secondary" onClick={refetch} className="cursor-pointer">
              <RotateCcw className="h-4 w-4" />
              Tentar novamente
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const tone = statusFuncionarioTone[coord.status as StatusFuncionario] ?? "zinc";
  const label = statusFuncionarioLabel[coord.status as StatusFuncionario] ?? coord.status;

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title={coord.nomeCompleto}
        description={[coord.funcao || "Coordenador", coord.matricula ? `Mat. ${coord.matricula}` : null]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <LinkButton href="/coordenadores" variant="secondary">
              Voltar
            </LinkButton>
            <LinkButton href={`/funcionarios/${id}`} variant="outline">
              Ficha de funcionário
            </LinkButton>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 flex flex-col gap-4">
          <Card>
            <div className="px-5 py-4 border-b border-zinc-100 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-800">Núcleos atribuídos</h2>
              <span className="text-xs text-zinc-400">{nucleosAtribuidos.length} núcleo(s)</span>
            </div>

            {erroNucleos && (
              <div className="mx-5 my-3 flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                <span>Erro ao carregar lista de núcleos disponíveis: {erroNucleos}</span>
                <button type="button" onClick={refetchNucleos} className="font-semibold underline cursor-pointer">
                  Tentar novamente
                </button>
              </div>
            )}

            <div className="divide-y divide-zinc-100">
              {nucleosAtribuidos.length === 0 ? (
                <p className="px-5 py-6 text-sm text-zinc-400 italic">Nenhum núcleo atribuído ainda.</p>
              ) : (
                nucleosAtribuidos.map((n) => (
                  <div key={n.id} className="flex items-center justify-between px-5 py-3 hover:bg-zinc-50/70 transition-colors">
                    <Link href={`/nucleos/${n.id}`} className="flex items-center gap-2 min-w-0 flex-1 group">
                      <MapPin className="h-4 w-4 text-zinc-400 shrink-0 group-hover:text-sky-600" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-zinc-800 group-hover:text-sky-600 group-hover:underline truncate">
                          {n.identificacao}
                        </p>
                        {(n.nomeLocal || n.cidade) && (
                          <p className="text-xs text-zinc-400 truncate">
                            {[n.nomeLocal, n.cidade].filter(Boolean).join(" • ")}
                          </p>
                        )}
                      </div>
                    </Link>
                    {podeDesvincular && (
                      <button
                        type="button"
                        onClick={() => setNucleoParaRemover(n)}
                        disabled={removendo}
                        title={`Remover vínculo com ${n.identificacao}`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-500 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            {podeVincular && todosNucleos.length > 0 && (
              <div className="px-5 py-4 border-t border-zinc-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <select
                  value={nucleoSelecionado}
                  onChange={(e) => setNucleoSelecionado(e.target.value)}
                  className="flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                >
                  <option value="">Selecione um núcleo para adicionar…</option>
                  {todosNucleos.map((n) => {
                    const jaAtribuido = nucleosIds.has(n.id);
                    const sufixos = [
                      jaAtribuido ? "Já atribuído" : null,
                      n.emFuncionamento === false ? "Inativo" : null,
                    ].filter(Boolean);
                    return (
                      <option
                        key={n.id}
                        value={n.id}
                        disabled={jaAtribuido}
                        className={jaAtribuido ? "bg-zinc-100 text-zinc-400 italic" : "text-zinc-900"}
                      >
                        {n.identificacao}
                        {sufixos.length > 0 ? ` — (${sufixos.join(" · ")})` : ""}
                      </option>
                    );
                  })}
                </select>
                <button
                  type="button"
                  onClick={vincular}
                  disabled={!nucleoSelecionado || vinculando || nucleosIds.has(nucleoSelecionado)}
                  className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 disabled:opacity-50 cursor-pointer transition-colors"
                >
                  <Plus className="h-4 w-4" />
                  {vinculando ? "Adicionando…" : "Adicionar"}
                </button>
              </div>
            )}
          </Card>

          <Card>
            <div className="px-5 py-4 border-b border-zinc-100 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-800">Supervisões recentes</h2>
              <LinkButton href={`/supervisoes?coordenadorId=${id}`} variant="secondary">
                Ver todas
              </LinkButton>
            </div>

            {erroSups ? (
              <div className="px-5 py-4 flex items-center justify-between gap-2 text-xs text-red-700 bg-red-50">
                <span>Erro ao carregar supervisões: {erroSups}</span>
                <button type="button" onClick={refetchSups} className="font-semibold underline cursor-pointer">
                  Tentar novamente
                </button>
              </div>
            ) : (
              <div className="divide-y divide-zinc-100">
                {supervisoes.length === 0 ? (
                  <p className="px-5 py-6 text-sm text-zinc-400 italic">Nenhuma supervisão registrada.</p>
                ) : (
                  supervisoes.map((s) => (
                    <Link
                      key={s.id}
                      href={`/supervisoes/${s.id}`}
                      className="flex items-center justify-between px-5 py-3 hover:bg-zinc-50/70 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <ClipboardCheck className="h-4 w-4 text-zinc-300 shrink-0" />
                        <div>
                          <p className="text-sm font-medium text-zinc-800 hover:text-sky-600 hover:underline">
                            {s.nucleo?.identificacao ?? "—"}
                          </p>
                          <p className="text-xs text-zinc-400">{formatarData(s.dataSupervisao)}</p>
                        </div>
                      </div>
                      <Badge tone={s.status === "finalizada" ? "green" : "amber"}>
                        {s.status === "finalizada" ? "Finalizada" : "Rascunho"}
                      </Badge>
                    </Link>
                  ))
                )}
              </div>
            )}
          </Card>
        </div>

        <div>
          <Card>
            <div className="px-5 py-4 border-b border-zinc-100">
              <h2 className="text-sm font-semibold text-zinc-800">Dados</h2>
            </div>
            <div className="p-5 flex flex-col gap-3 text-sm">
              {coord.matricula && (
                <div>
                  <p className="text-xs text-zinc-400 mb-0.5">Matrícula</p>
                  <p className="font-mono text-zinc-700">{coord.matricula}</p>
                </div>
              )}
              <div>
                <p className="text-xs text-zinc-400 mb-0.5">E-mail</p>
                <p className="text-zinc-700">{coord.email || "—"}</p>
              </div>
              <div>
                <p className="text-xs text-zinc-400 mb-0.5">Celular</p>
                <p className="text-zinc-700">{coord.celular ? formatarTelefone(coord.celular) : "—"}</p>
              </div>
              <div>
                <p className="text-xs text-zinc-400 mb-0.5">Status</p>
                <Badge tone={tone}>{label}</Badge>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {nucleoParaRemover && podeDesvincular && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-zinc-900">Desvincular Núcleo</h3>
                <p className="text-xs text-zinc-500">{coord.nomeCompleto}</p>
              </div>
            </div>

            <p className="text-sm text-zinc-600">
              Tem certeza que deseja desvincular o núcleo{" "}
              <strong>{nucleoParaRemover.identificacao}</strong> deste coordenador?
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNucleoParaRemover(null)}
                disabled={removendo}
                className="rounded-xl border border-zinc-300 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarDesvinculacao}
                disabled={removendo}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
              >
                {removendo ? "Removendo..." : "Confirmar Remoção"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
