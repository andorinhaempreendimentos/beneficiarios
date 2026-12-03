"use client";

import { useState, useCallback, useEffect, useMemo } from "react";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import {
  Card,
  FilterBar,
  Field,
  Input,
  Select,
  LinkButton,
  PageHeader,
  Pagination,
  ViewToggle,
  type ViewMode,
} from "@/components/ui";
import { useQuery } from "@/lib/hooks/useQuery";
import {
  organizacoesApi,
  type Paginated,
  type OrganizacaoApi,
  type OrganizacaoVinculosResumo,
} from "@/lib/api/services";
import { StatusOrganizacaoBadge } from "@/components/organizacoes/StatusOrganizacaoBadge";
import { useToast } from "@/components/providers/ToastProvider";

const PER_PAGE = 15;
const EMPTY = { busca: "", tipo: "", status: "" };

export default function OrganizacoesPage() {
  const { toast } = useToast();
  const [filtros, setFiltros] = useState(EMPTY);
  const [ativos, setAtivos] = useState(EMPTY);
  const [pagina, setPagina] = useState(1);
  const [viewMode, setViewMode] = useState<ViewMode>("cards");

  const [organizacaoParaExcluir, setOrganizacaoParaExcluir] = useState<OrganizacaoApi | null>(null);
  const [excluindo, setExcluindo] = useState(false);

  useEffect(() => {
    if (
      ativos.busca === filtros.busca &&
      ativos.tipo === filtros.tipo &&
      ativos.status === filtros.status
    ) {
      return;
    }
    const timer = setTimeout(() => {
      setPagina(1);
      setAtivos(filtros);
    }, 300);
    return () => clearTimeout(timer);
  }, [filtros, ativos]);

  const { data: pageData, loading, error, refetch } = useQuery<Paginated<OrganizacaoApi>>(
    () => organizacoesApi.list({ ...ativos, page: pagina, limit: PER_PAGE }),
    [ativos, pagina],
  );

  const resultado = pageData?.data ?? [];
  const total = pageData?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));

  const orgsKey = useMemo(
    () => resultado.map((o) => `${o.id}:${o.objetoId ?? ""}`).join(","),
    [resultado],
  );

  const {
    data: resumoMap,
    loading: resumoLoading,
    error: resumoError,
    refetch: refetchResumo,
  } = useQuery<Record<string, OrganizacaoVinculosResumo>>(
    () => (resultado.length > 0 ? organizacoesApi.getVinculosResumo(resultado) : Promise.resolve({})),
    [orgsKey],
  );

  const aplicar = useCallback(() => {
    setPagina(1);
    setAtivos(filtros);
  }, [filtros]);

  const limpar = useCallback(() => {
    setFiltros(EMPTY);
    setAtivos(EMPTY);
    setPagina(1);
  }, []);

  const confirmarExclusao = async () => {
    if (!organizacaoParaExcluir) return;
    setExcluindo(true);
    try {
      await organizacoesApi.remove(organizacaoParaExcluir.id);
      toast.success("Organização excluída com sucesso!");
      setOrganizacaoParaExcluir(null);
      setPagina(1);
      refetch();
      refetchResumo();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao excluir organização.");
    } finally {
      setExcluindo(false);
    }
  };

  function getResumo(o: OrganizacaoApi): OrganizacaoVinculosResumo | undefined {
    return resumoMap?.[o.id];
  }

  function getObjetos(o: OrganizacaoApi, vinculos?: OrganizacaoVinculosResumo) {
    if (vinculos) return vinculos.objetos;
    return o.objetosVinculados ?? [];
  }

  function renderCount(val: number | undefined): string {
    if (resumoError) return "—";
    if (resumoLoading && val === undefined) return "…";
    return String(val ?? 0);
  }

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title="Organizações"
        description="Entidades e instituições parceiras responsáveis pela execução dos projetos"
        actions={
          <div className="flex items-center gap-3">
            <ViewToggle mode={viewMode} onChange={setViewMode} />
            <LinkButton href="/organizacoes/novo">Nova organização</LinkButton>
          </div>
        }
      />

      <FilterBar onFilter={aplicar} onClear={limpar}>
        <Field label="Busca">
          <Input
            placeholder="Nome ou responsável"
            value={filtros.busca}
            onChange={(e) => setFiltros((f) => ({ ...f, busca: e.target.value }))}
          />
        </Field>
        <Field label="Tipo">
          <Select
            value={filtros.tipo}
            onChange={(e) => setFiltros((f) => ({ ...f, tipo: e.target.value }))}
          >
            <option value="">Todos</option>
            <option value="Instituto">Instituto</option>
            <option value="ONG">ONG</option>
            <option value="Associação">Associação</option>
            <option value="Fundação">Fundação</option>
            <option value="Outro">Outro</option>
          </Select>
        </Field>
        <Field label="Status">
          <Select
            value={filtros.status}
            onChange={(e) => setFiltros((f) => ({ ...f, status: e.target.value }))}
          >
            <option value="">Todos</option>
            <option value="ativa">Ativa</option>
            <option value="inativa">Inativa</option>
          </Select>
        </Field>
      </FilterBar>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>Erro ao carregar organizações: {error}</span>
          <button
            type="button"
            onClick={refetch}
            className="rounded-lg border border-red-300 bg-white px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {resumoError && !error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span>Não foi possível carregar os vínculos das organizações: {resumoError}</span>
          <button
            type="button"
            onClick={refetchResumo}
            className="rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
          >
            Recarregar vínculos
          </button>
        </div>
      )}

      <Card>
        {loading && <div className="px-5 py-8 text-center text-sm text-zinc-400">Carregando…</div>}
        {!loading && error && resultado.length === 0 && (
          <div className="px-5 py-8 text-center text-sm text-red-600">
            Falha ao carregar a listagem de organizações.
          </div>
        )}
        {!loading && !error && (
          <>
            {viewMode === "cards" ? (
              <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {resultado.length === 0 ? (
                  <div className="col-span-full px-5 py-8 text-center text-sm text-zinc-400">
                    Nenhuma organização encontrada.
                  </div>
                ) : (
                  resultado.map((o) => {
                    const vinculos = getResumo(o);
                    const orgObjetos = getObjetos(o, vinculos);
                    const nomesObjetos = orgObjetos.map((ob) => ob.nome).join(", ");
                    const podeExcluir = Boolean(!resumoLoading && !resumoError && vinculos && !vinculos.hasVinculos);

                    return (
                      <div
                        key={o.id}
                        className="group relative rounded-2xl border border-zinc-200 bg-white hover:border-zinc-300 hover:shadow-xs transition-all flex flex-col justify-between gap-3.5 p-4"
                      >
                        {/* Header: Tag Organização, Nome & Status */}
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5 mb-0.5">
                              <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-emerald-800">
                                Organização
                              </span>
                              <span className="text-[10px] text-zinc-400 font-medium">
                                {o.tipo || "Entidade"}
                              </span>
                            </div>
                            <Link href={`/organizacoes/${o.id}`} className="font-bold text-zinc-900 text-sm hover:text-sky-600">
                              {o.nome}
                            </Link>
                          </div>
                          <StatusOrganizacaoBadge
                            organizacaoId={o.id}
                            statusAtual={o.status}
                            onStatusChange={() => refetch()}
                          />
                        </div>

                        {/* Parcerias / Objetos Vinculados */}
                        <div className="flex flex-col gap-1.5 border-t border-zinc-100 pt-2 text-xs">
                          <div className="flex items-center gap-1.5 rounded-lg bg-zinc-50 p-2 border border-zinc-100">
                            <span className="shrink-0 rounded-md bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-800">
                              {orgObjetos.length > 1 ? `${orgObjetos.length} Parcerias` : "Parceria"}
                            </span>
                            <span className="font-medium truncate text-zinc-800" title={nomesObjetos}>
                              {nomesObjetos || (resumoLoading && !vinculos ? "Carregando…" : "Sem parceria vinculada")}
                            </span>
                          </div>
                        </div>

                        {/* Dados de Contato / Responsável */}
                        <div className="grid grid-cols-2 gap-2 text-xs text-zinc-600 border-t border-zinc-100 pt-2">
                          <div>
                            Resp: <strong className="text-zinc-800 block truncate">{o.nomeResponsavel || "—"}</strong>
                          </div>
                          <div>
                            Local: <strong className="text-zinc-800 block truncate">{o.cidade && o.estado ? `${o.cidade}/${o.estado}` : "—"}</strong>
                          </div>
                        </div>

                        {/* Grade de Indicadores */}
                        <div className="grid grid-cols-3 gap-1.5 text-[11px] border-t border-zinc-100 pt-2.5">
                          <div className="flex items-center gap-1.5 rounded-md bg-violet-50 px-2 py-1.5 text-violet-800 border border-violet-100 font-semibold">
                            <span className="h-2 w-2 rounded-full bg-violet-500 shrink-0" />
                            <span>{renderCount(vinculos?.nucleosCount)} Núcleos</span>
                          </div>

                          <div className="flex items-center gap-1.5 rounded-md bg-sky-50 px-2 py-1.5 text-sky-800 border border-sky-100 font-semibold">
                            <span className="h-2 w-2 rounded-full bg-sky-500 shrink-0" />
                            <span>{renderCount(vinculos?.turmasCount)} Turmas</span>
                          </div>

                          <div className="flex items-center gap-1.5 rounded-md bg-amber-50 px-2 py-1.5 text-amber-800 border border-amber-100 font-semibold">
                            <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" />
                            <span>{renderCount(vinculos?.beneficiariosCount)} Alunos</span>
                          </div>
                        </div>

                        {/* Botões de Ação */}
                        <div className="flex items-center justify-end gap-2 border-t border-zinc-100/60 pt-2.5">
                          <Link
                            href={`/organizacoes/${o.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 transition-colors shadow-2xs"
                          >
                            Detalhes
                          </Link>

                          <Link
                            href={`/organizacoes/${o.id}/editar`}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 transition-colors shadow-2xs"
                          >
                            Editar
                          </Link>

                          {podeExcluir && (
                            <button
                              type="button"
                              onClick={() => setOrganizacaoParaExcluir(o)}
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
                      <th className="px-5 py-3">Nome</th>
                      <th className="px-5 py-3">Parcerias Vinculadas</th>
                      <th className="px-5 py-3 text-center">Núcleos</th>
                      <th className="px-5 py-3 text-center">Turmas</th>
                      <th className="px-5 py-3 text-center">Beneficiários</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resultado.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-5 py-8 text-center text-sm text-zinc-400">
                          Nenhuma organização encontrada.
                        </td>
                      </tr>
                    ) : (
                      resultado.map((o) => {
                        const vinculos = getResumo(o);
                        const orgObjetos = getObjetos(o, vinculos);
                        const nomesObjetos = orgObjetos.map((ob) => ob.nome).join(", ");
                        const podeExcluir = Boolean(!resumoLoading && !resumoError && vinculos && !vinculos.hasVinculos);

                        return (
                          <tr key={o.id} className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50">
                            <td className="px-5 py-3 font-medium text-zinc-900">
                              <Link href={`/organizacoes/${o.id}`} className="hover:text-sky-600 hover:underline">
                                {o.nome}
                              </Link>
                              {o.nomeResponsavel && (
                                <p className="text-xs font-normal text-zinc-500 mt-0.5">{o.nomeResponsavel}</p>
                              )}
                            </td>
                            <td className="px-5 py-3 text-zinc-600 truncate max-w-xs" title={nomesObjetos}>
                              {nomesObjetos || (resumoLoading && !vinculos ? "Carregando…" : "—")}
                            </td>
                            <td className="px-5 py-3 text-center font-semibold text-violet-700">
                              {renderCount(vinculos?.nucleosCount)}
                            </td>
                            <td className="px-5 py-3 text-center font-semibold text-sky-700">
                              {renderCount(vinculos?.turmasCount)}
                            </td>
                            <td className="px-5 py-3 text-center font-semibold text-amber-700">
                              {renderCount(vinculos?.beneficiariosCount)}
                            </td>
                            <td className="px-5 py-3">
                              <StatusOrganizacaoBadge
                                organizacaoId={o.id}
                                statusAtual={o.status}
                                onStatusChange={() => refetch()}
                              />
                            </td>
                            <td className="px-5 py-3 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <Link
                                  href={`/organizacoes/${o.id}`}
                                  className="text-xs font-semibold text-zinc-700 hover:text-sky-600 hover:underline"
                                >
                                  Detalhes
                                </Link>
                                <span className="text-zinc-300">|</span>
                                <Link
                                  href={`/organizacoes/${o.id}/editar`}
                                  className="text-xs font-semibold text-sky-600 hover:underline"
                                >
                                  Editar
                                </Link>
                                {podeExcluir && (
                                  <>
                                    <span className="text-zinc-300">|</span>
                                    <button
                                      type="button"
                                      onClick={() => setOrganizacaoParaExcluir(o)}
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
        <Pagination
          currentPage={pagina}
          totalPages={totalPages}
          totalItems={total}
          itemsPerPage={PER_PAGE}
          onPageChange={setPagina}
        />
      </Card>

      {/* Modal de Confirmação de Exclusão de Organização */}
      {organizacaoParaExcluir && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-zinc-900">Excluir Organização</h3>
                <p className="text-xs text-zinc-500">Esta ação moverá a organização para a lixeira.</p>
              </div>
            </div>

            <p className="text-sm text-zinc-600">
              Tem certeza que deseja excluir a organização <strong>{organizacaoParaExcluir.nome}</strong>?
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setOrganizacaoParaExcluir(null)}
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
    </div>
  );
}
