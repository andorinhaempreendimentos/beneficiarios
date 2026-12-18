"use client";

import { useState, useCallback, useEffect } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Download,
  Package,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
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
  StatCard,
} from "@/components/ui";
import { useQuery } from "@/lib/hooks/useQuery";
import { createClient } from "@/lib/supabase/client";
import { materiaisApi, type Paginated, type MaterialApi } from "@/lib/api/services";
import { baixarCsv, getMensagemErro } from "@/lib/utils";

const PER_PAGE = 20;
const EMPTY = { busca: "", categoria: "", ativo: "" };

const CATEGORIAS = [
  "Esportivo",
  "Vestuário",
  "Papelaria",
  "Limpeza",
  "Informática",
  "Mobiliário",
  "Outros",
];

type PermissoesMateriais = {
  listar: boolean;
  criar: boolean;
  editar: boolean;
  excluir: boolean;
};

const PERMISSOES_VAZIAS: PermissoesMateriais = {
  listar: false,
  criar: false,
  editar: false,
  excluir: false,
};

type ResumoMateriais = { total: number; ativos: number; inativos: number };
const RESUMO_VAZIO: ResumoMateriais = { total: 0, ativos: 0, inativos: 0 };

async function comMensagemErro<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    throw new Error(getMensagemErro(err));
  }
}

export default function MateriaisPage() {
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;

  const [filtros, setFiltros] = useState(EMPTY);
  const [ativos, setAtivos] = useState(EMPTY);
  const [pagina, setPagina] = useState(1);
  const [materialExcluir, setMaterialExcluir] = useState<MaterialApi | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [exportando, setExportando] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPagina(1);
      setAtivos(filtros);
    }, 300);
    return () => clearTimeout(timer);
  }, [filtros]);

  const {
    data: permissoesData,
    loading: loadingPermissoes,
    error: erroPermissoes,
    refetch: refetchPermissoes,
  } = useQuery<PermissoesMateriais>(
    async () => {
      if (authLoading || !userId) return PERMISSOES_VAZIAS;
      const sb = createClient();
      const [resListar, resCriar, resEditar, resExcluir] = await Promise.all([
        sb.rpc("has_permissao", { p_modulo: "materiais", p_acao: "listar" }),
        sb.rpc("has_permissao", { p_modulo: "materiais", p_acao: "criar" }),
        sb.rpc("has_permissao", { p_modulo: "materiais", p_acao: "editar" }),
        sb.rpc("has_permissao", { p_modulo: "materiais", p_acao: "excluir" }),
      ]);
      const erroRpc = [
        resListar.error,
        resCriar.error,
        resEditar.error,
        resExcluir.error,
      ].find(Boolean);
      if (erroRpc) throw new Error(getMensagemErro(erroRpc));
      return {
        listar: Boolean(resListar.data),
        criar: Boolean(resCriar.data),
        editar: Boolean(resEditar.data),
        excluir: Boolean(resExcluir.data),
      };
    },
    [authLoading, userId],
  );

  const perms = permissoesData ?? PERMISSOES_VAZIAS;
  const podeListar = !authLoading && !loadingPermissoes && perms.listar;
  const podeCriar = podeListar && perms.criar;
  const podeEditar = podeListar && perms.editar;
  const podeExcluir = podeListar && perms.excluir;
  const temAcoesLinha = podeEditar || podeExcluir;

  const {
    data: pageData,
    loading: loadingLista,
    error: erroLista,
    refetch: refetchLista,
  } = useQuery<Paginated<MaterialApi>>(
    () => {
      if (!podeListar) {
        return Promise.resolve({ data: [], total: 0, page: 1, limit: PER_PAGE });
      }
      return comMensagemErro(() =>
        materiaisApi.list({
          busca: ativos.busca || undefined,
          categoria: ativos.categoria || undefined,
          ativo: ativos.ativo || undefined,
          page: pagina,
          limit: PER_PAGE,
        }),
      );
    },
    [podeListar, ativos.busca, ativos.categoria, ativos.ativo, pagina],
  );

  const {
    data: resumoData,
    error: erroResumo,
    refetch: refetchResumo,
  } = useQuery<ResumoMateriais>(
    () => {
      if (!podeListar) return Promise.resolve(RESUMO_VAZIO);
      return comMensagemErro(() =>
        materiaisApi.resumo({
          busca: ativos.busca || undefined,
          categoria: ativos.categoria || undefined,
        }),
      );
    },
    [podeListar, ativos.busca, ativos.categoria],
  );

  const resultado = pageData?.data ?? [];
  const total = pageData?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const resumo = resumoData ?? RESUMO_VAZIO;

  const aplicar = useCallback(() => {
    setPagina(1);
    setAtivos(filtros);
  }, [filtros]);

  const limpar = useCallback(() => {
    setFiltros(EMPTY);
    setAtivos(EMPTY);
    setPagina(1);
  }, []);

  const refetchTudo = useCallback(() => {
    if (erroPermissoes) refetchPermissoes();
    refetchLista();
    refetchResumo();
  }, [erroPermissoes, refetchPermissoes, refetchLista, refetchResumo]);

  const confirmarExclusao = useCallback(async () => {
    if (!materialExcluir) return;
    setExcluindo(true);
    try {
      await materiaisApi.remove(materialExcluir.id);
      toast.success("Material removido.");
      setMaterialExcluir(null);
      refetchLista();
      refetchResumo();
    } catch (err) {
      toast.error(getMensagemErro(err, "Erro ao remover material."));
    } finally {
      setExcluindo(false);
    }
  }, [materialExcluir, toast, refetchLista, refetchResumo]);

  const exportarCsv = useCallback(async () => {
    setExportando(true);
    try {
      const todos = await materiaisApi.list({
        busca: ativos.busca || undefined,
        categoria: ativos.categoria || undefined,
        ativo: ativos.ativo || undefined,
        page: 1,
        limit: 1000,
      });
      if (todos.data.length === 0) {
        toast.info("Nenhum material para exportar.");
        return;
      }
      baixarCsv(
        "materiais-estoque.csv",
        ["Nome", "Descrição", "Categoria", "Unidade", "Estoque Mínimo", "Status"],
        todos.data.map((m) => [
          m.nome,
          m.descricao ?? "",
          m.categoria,
          m.unidadeMedida,
          m.estoqueMinimo,
          m.ativo ? "Ativo" : "Inativo",
        ]),
      );
    } catch (err) {
      toast.error(getMensagemErro(err, "Erro ao exportar materiais."));
    } finally {
      setExportando(false);
    }
  }, [ativos.busca, ativos.categoria, ativos.ativo, toast]);

  const erroAtual = erroPermissoes || erroLista || erroResumo;
  const loadingDados = authLoading || loadingPermissoes || (podeListar && loadingLista);

  if (!authLoading && !loadingPermissoes && !podeListar && !erroPermissoes) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Materiais"
          description="Cadastro de itens consumíveis do estoque"
          actions={<LinkButton href="/estoque" variant="secondary">Voltar ao estoque</LinkButton>}
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Seu perfil não possui permissão para visualizar materiais do estoque.</span>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title="Materiais"
        description="Cadastro de itens consumíveis do estoque"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={refetchTudo}
              disabled={loadingDados}
              className="flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Atualizar</span>
            </Button>
            <Button
              variant="secondary"
              onClick={exportarCsv}
              disabled={loadingDados || exportando || Boolean(erroAtual) || total === 0}
              className="flex items-center gap-2 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>{exportando ? "Exportando…" : "Exportar (CSV)"}</span>
            </Button>
            <LinkButton href="/estoque" variant="secondary">
              Voltar ao estoque
            </LinkButton>
            {podeCriar && <LinkButton href="/estoque/materiais/novo">Novo material</LinkButton>}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Total de materiais"
          value={loadingDados ? "—" : resumo.total}
          tone="sky"
          icon={Package}
        />
        <StatCard
          label="Ativos"
          value={loadingDados ? "—" : resumo.ativos}
          tone="green"
          icon={CheckCircle2}
        />
        <StatCard
          label="Inativos"
          value={loadingDados ? "—" : resumo.inativos}
          tone="zinc"
          icon={Archive}
        />
      </div>

      <FilterBar
        gridClassName="grid grid-cols-1 gap-3.5 sm:grid-cols-3"
        onFilter={aplicar}
        onClear={limpar}
      >
        <Field label="Busca">
          <Input
            placeholder="Nome ou descrição do material"
            value={filtros.busca}
            onChange={(e) => setFiltros((f) => ({ ...f, busca: e.target.value }))}
          />
        </Field>
        <Field label="Categoria">
          <Select
            value={filtros.categoria}
            onChange={(e) => setFiltros((f) => ({ ...f, categoria: e.target.value }))}
          >
            <option value="">Todas</option>
            {CATEGORIAS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Status">
          <Select
            value={filtros.ativo}
            onChange={(e) => setFiltros((f) => ({ ...f, ativo: e.target.value }))}
          >
            <option value="">Todos</option>
            <option value="true">Ativo</option>
            <option value="false">Inativo</option>
          </Select>
        </Field>
      </FilterBar>

      <Card>
        {erroAtual && (
          <div className="m-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Erro ao carregar materiais: {erroAtual}</span>
            </div>
            <Button
              variant="secondary"
              onClick={refetchTudo}
              className="flex items-center gap-1.5 text-xs cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Tentar novamente</span>
            </Button>
          </div>
        )}

        {loadingDados && (
          <div className="px-5 py-8 text-center text-sm text-zinc-400">Carregando…</div>
        )}

        {!loadingDados && !erroAtual && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs font-medium uppercase tracking-wide text-zinc-500 bg-zinc-50/50">
                  <th className="px-5 py-3">Nome</th>
                  <th className="px-5 py-3">Categoria</th>
                  <th className="px-5 py-3">Un. Medida</th>
                  <th className="px-5 py-3">Est. Mínimo</th>
                  <th className="px-5 py-3">Status</th>
                  {temAcoesLinha && <th className="px-5 py-3 text-right">Ações</th>}
                </tr>
              </thead>
              <tbody>
                {resultado.length === 0 ? (
                  <tr>
                    <td
                      colSpan={temAcoesLinha ? 6 : 5}
                      className="px-5 py-8 text-center text-sm text-zinc-400"
                    >
                      Nenhum material encontrado.
                    </td>
                  </tr>
                ) : (
                  resultado.map((m) => (
                    <tr
                      key={m.id}
                      className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50"
                    >
                      <td className="px-5 py-3">
                        {podeEditar ? (
                          <Link
                            href={`/estoque/materiais/${m.id}/editar`}
                            className="font-medium text-sky-600 hover:underline"
                          >
                            {m.nome}
                          </Link>
                        ) : (
                          <span className="font-medium text-zinc-800">{m.nome}</span>
                        )}
                        {m.descricao && (
                          <p className="text-xs text-zinc-400 truncate max-w-xs">{m.descricao}</p>
                        )}
                      </td>
                      <td className="px-5 py-3 text-zinc-600">{m.categoria}</td>
                      <td className="px-5 py-3 text-zinc-600">{m.unidadeMedida}</td>
                      <td className="px-5 py-3 text-zinc-600">{m.estoqueMinimo}</td>
                      <td className="px-5 py-3">
                        <Badge tone={m.ativo ? "green" : "zinc"}>
                          {m.ativo ? "Ativo" : "Inativo"}
                        </Badge>
                      </td>
                      {temAcoesLinha && (
                        <td className="px-5 py-3 text-right">
                          {podeEditar && (
                            <Link
                              href={`/estoque/materiais/${m.id}/editar`}
                              className="text-sky-600 hover:underline"
                            >
                              Editar
                            </Link>
                          )}
                          {podeEditar && podeExcluir && (
                            <span className="mx-1.5 text-zinc-300">|</span>
                          )}
                          {podeExcluir && (
                            <button
                              type="button"
                              onClick={() => setMaterialExcluir(m)}
                              className="text-red-500 hover:underline cursor-pointer"
                            >
                              Remover
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          currentPage={pagina}
          totalPages={totalPages}
          totalItems={total}
          itemsPerPage={PER_PAGE}
          onPageChange={setPagina}
        />
      </Card>

      {materialExcluir && podeExcluir && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-zinc-900">Remover Material</h3>
                <p className="text-xs text-zinc-500">
                  Esta ação remove o item do catálogo caso não tenha vínculo no estoque.
                </p>
              </div>
            </div>

            <p className="text-sm text-zinc-600">
              Tem certeza que deseja remover o material{" "}
              <strong>{materialExcluir.nome}</strong>?
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setMaterialExcluir(null)}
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
                {excluindo ? "Removendo…" : "Confirmar Remoção"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
