"use client";

import { useState, useCallback, useEffect, useMemo } from "react";
import Link from "next/link";
import { Plus, Building2, MapPin, UserCheck, Phone, Mail, Edit2, Trash2, Search, FolderKanban } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  FilterBar,
  Field,
  Input,
  Select,
  PageHeader,
  Pagination,
} from "@/components/ui";
import { useQuery } from "@/lib/hooks/useQuery";
import {
  concedentesApi,
  type ConcedenteApi,
  type ObjetoVinculadoResumo,
} from "@/lib/api/concedentes";
import type { Paginated } from "@/lib/api/services";
import { ModalConcedenteForm } from "@/components/concedentes/ModalConcedenteForm";
import { useToast } from "@/components/providers/ToastProvider";

const PER_PAGE = 12;
const EMPTY_FILTERS = { busca: "", esfera: "" };

export default function ConcedentesPage() {
  const { toast } = useToast();
  const [filtros, setFiltros] = useState(EMPTY_FILTERS);
  const [ativos, setAtivos] = useState(EMPTY_FILTERS);
  const [pagina, setPagina] = useState(1);

  const [modalAberto, setModalAberto] = useState(false);
  const [concedenteParaEditar, setConcedenteParaEditar] = useState<ConcedenteApi | null>(null);
  const [concedenteParaExcluir, setConcedenteParaExcluir] = useState<ConcedenteApi | null>(null);
  const [excluindo, setExcluindo] = useState(false);

  useEffect(() => {
    if (ativos.busca === filtros.busca && ativos.esfera === filtros.esfera) {
      return;
    }
    const timer = setTimeout(() => {
      setPagina(1);
      setAtivos(filtros);
    }, 300);
    return () => clearTimeout(timer);
  }, [filtros, ativos]);

  const { data: pageData, loading, error, refetch } = useQuery<Paginated<ConcedenteApi>>(
    () =>
      concedentesApi.list({
        busca: ativos.busca.trim() || undefined,
        esfera: (ativos.esfera as any) || undefined,
        page: pagina,
        limit: PER_PAGE,
      }),
    [ativos, pagina]
  );

  const concedentes = pageData?.data ?? [];
  const total = pageData?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));

  const concedentesKey = useMemo(
    () => concedentes.map((c) => c.id).join(","),
    [concedentes]
  );

  const {
    data: objetosPorConcedente,
    loading: objetosLoading,
    error: objetosError,
    refetch: refetchObjetos,
  } = useQuery<Record<string, ObjetoVinculadoResumo[]>>(
    () =>
      concedentes.length > 0
        ? concedentesApi.getObjetosVinculadosResumo(concedentes.map((c) => c.id))
        : Promise.resolve({}),
    [concedentesKey]
  );

  const aplicar = useCallback(() => {
    setPagina(1);
    setAtivos(filtros);
  }, [filtros]);

  const limpar = useCallback(() => {
    setFiltros(EMPTY_FILTERS);
    setAtivos(EMPTY_FILTERS);
    setPagina(1);
  }, []);

  function handleAbrirNovo() {
    setConcedenteParaEditar(null);
    setModalAberto(true);
  }

  function handleAbrirEditar(item: ConcedenteApi) {
    setConcedenteParaEditar(item);
    setModalAberto(true);
  }

  async function confirmarExclusao() {
    if (!concedenteParaExcluir) return;
    setExcluindo(true);
    try {
      await concedentesApi.remove(concedenteParaExcluir.id);
      toast.success("Órgão concedente excluído com sucesso!");
      setConcedenteParaExcluir(null);
      setPagina(1);
      refetch();
      refetchObjetos();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao excluir concedente.");
    } finally {
      setExcluindo(false);
    }
  }

  const temFiltroAtivo = Boolean(ativos.busca.trim() || ativos.esfera);

  return (
    <div className="flex flex-col gap-6 pb-8">
      <PageHeader
        title="Órgãos Concedentes"
        description="Cadastro e gestão de órgãos do poder público concedentes e parceiros institucionais"
        actions={
          <Button onClick={handleAbrirNovo}>
            <Plus className="mr-1.5 h-4 w-4" />
            Novo Concedente
          </Button>
        }
      />

      <FilterBar
        onFilter={aplicar}
        onClear={limpar}
        gridClassName="grid grid-cols-1 gap-4 sm:grid-cols-12"
      >
        <Field label="Buscar por nome, responsável, CNPJ ou cidade" className="sm:col-span-8">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400 pointer-events-none" />
            <Input
              value={filtros.busca}
              onChange={(e) => setFiltros((f) => ({ ...f, busca: e.target.value }))}
              placeholder="Ex: Secretaria de Esportes, Palmas, Secretário, 00.000..."
              className="pl-10"
            />
          </div>
        </Field>
        <Field label="Esfera Administrativa" className="sm:col-span-4">
          <Select
            value={filtros.esfera}
            onChange={(e) => setFiltros((f) => ({ ...f, esfera: e.target.value }))}
          >
            <option value="">Todas as esferas</option>
            <option value="municipal">Municipal (Prefeituras)</option>
            <option value="estadual">Estadual (Governos Estaduais)</option>
            <option value="federal">Federal (Ministérios / União)</option>
          </Select>
        </Field>
      </FilterBar>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>Erro ao carregar órgãos concedentes: {error}</span>
          <button
            type="button"
            onClick={refetch}
            className="rounded-lg border border-red-300 bg-white px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {objetosError && !error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span>Não foi possível verificar os objetos vinculados: {objetosError}</span>
          <button
            type="button"
            onClick={refetchObjetos}
            className="rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12 text-sm text-zinc-500">
          Carregando órgãos concedentes...
        </div>
      ) : error && concedentes.length === 0 ? (
        <div className="rounded-xl border border-red-200 bg-white p-8 text-center text-sm text-red-600">
          Falha ao carregar a listagem de órgãos concedentes.
        </div>
      ) : concedentes.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white p-12 text-center">
          <Building2 className="h-10 w-10 text-zinc-400 mb-3" />
          <h3 className="text-base font-semibold text-zinc-800">
            {temFiltroAtivo
              ? "Nenhum órgão concedente encontrado para os filtros aplicados"
              : "Nenhum órgão concedente cadastrado"}
          </h3>
          <p className="text-sm text-zinc-500 mt-1">
            {temFiltroAtivo
              ? "Tente buscar outro termo ou limpe os filtros para ver todos os registros."
              : "Cadastre o primeiro órgão parceiro para vincular aos termos e objetos de colaboração."}
          </p>
          {temFiltroAtivo ? (
            <Button variant="outline" onClick={limpar} className="mt-4">
              Limpar Filtros
            </Button>
          ) : (
            <Button onClick={handleAbrirNovo} className="mt-4">
              <Plus className="mr-1.5 h-4 w-4" />
              Cadastrar Concedente
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {concedentes.map((c) => {
            const vinculados = objetosPorConcedente?.[c.id];
            const podeExcluir = Boolean(
              !objetosLoading && !objetosError && vinculados && vinculados.length === 0
            );

            return (
              <Card key={c.id} className="flex flex-col justify-between p-5 hover:border-zinc-300 transition-colors">
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
                        <Building2 className="h-5 w-5" />
                      </div>
                      <div>
                        <Badge tone={c.esfera === "federal" ? "violet" : c.esfera === "estadual" ? "amber" : "sky"}>
                          {c.esfera.toUpperCase()}
                        </Badge>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleAbrirEditar(c)}
                        className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
                        title="Editar Concedente"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      {podeExcluir && (
                        <button
                          type="button"
                          onClick={() => setConcedenteParaExcluir(c)}
                          className="rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                          title="Excluir Concedente"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <h3 className="font-bold text-zinc-900 text-sm line-clamp-2" title={c.nome}>
                    {c.nome}
                  </h3>

                  {c.cnpj && (
                    <p className="text-xs text-zinc-500 mt-1">
                      CNPJ: <strong>{c.cnpj}</strong>
                    </p>
                  )}

                  <div className="mt-4 space-y-1.5 text-xs text-zinc-600 border-t border-zinc-100 pt-3">
                    {(c.cidade || c.estado) && (
                      <div className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                        <span>{c.cidade ? `${c.cidade} / ${c.estado || "BR"}` : c.estado}</span>
                      </div>
                    )}

                    {c.responsavelNome && (
                      <div className="flex items-center gap-1.5">
                        <UserCheck className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                        <span>{c.responsavelNome} {c.responsavelCargo ? `(${c.responsavelCargo})` : ""}</span>
                      </div>
                    )}

                    {c.telefone && (
                      <div className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                        <span>{c.telefone}</span>
                      </div>
                    )}

                    {c.email && (
                      <div className="flex items-center gap-1.5">
                        <Mail className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                        <span className="truncate">{c.email}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 border-t border-zinc-100 pt-3">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-700">
                      <FolderKanban className="h-3.5 w-3.5 text-zinc-400" />
                      Objetos vinculados
                    </span>
                    <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-bold text-zinc-700">
                      {objetosError ? "—" : objetosLoading && !vinculados ? "…" : (vinculados?.length ?? 0)}
                    </span>
                  </div>
                  {objetosError ? (
                    <p className="text-[11px] text-amber-700">Indisponível no momento</p>
                  ) : objetosLoading && !vinculados ? (
                    <p className="text-[11px] text-zinc-400">Carregando vínculos…</p>
                  ) : vinculados && vinculados.length > 0 ? (
                    <div className="flex flex-col gap-1">
                      {vinculados.map((obj) => (
                        <Link
                          key={obj.id}
                          href={`/objetos/${obj.id}`}
                          className="text-xs font-medium text-sky-600 hover:underline truncate"
                          title={obj.nome}
                        >
                          {obj.nome}
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-zinc-400">Nenhum objeto vinculado</p>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {total > 0 && (
        <div className="rounded-2xl border border-zinc-200 bg-white">
          <Pagination
            currentPage={pagina}
            totalPages={totalPages}
            totalItems={total}
            itemsPerPage={PER_PAGE}
            onPageChange={setPagina}
          />
        </div>
      )}

      {/* Modal de Criação/Edição */}
      <ModalConcedenteForm
        isOpen={modalAberto}
        onClose={() => setModalAberto(false)}
        onSuccess={() => {
          refetch();
          refetchObjetos();
        }}
        concedenteParaEditar={concedenteParaEditar}
      />

      {/* Modal de Confirmação de Exclusão */}
      {concedenteParaExcluir && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-zinc-900">Excluir Órgão Concedente?</h3>
            <p className="text-xs text-zinc-600">
              Tem certeza que deseja remover <strong>{concedenteParaExcluir.nome}</strong>? Esta ação só é permitida se não houver objetos vinculados.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConcedenteParaExcluir(null)}
                disabled={excluindo}
              >
                Cancelar
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={confirmarExclusao}
                disabled={excluindo}
              >
                {excluindo ? "Excluindo..." : "Confirmar Exclusão"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
