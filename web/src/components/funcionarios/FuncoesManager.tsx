"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  Download,
  Edit2,
  Key,
  Lock,
  RotateCcw,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import { Badge, Button, Card, Field, Input, Select, Switch, Textarea } from "@/components/ui";
import {
  funcoesApi,
  perfisApi,
  type FuncaoApi,
  type TipoAlocacaoFuncao,
} from "@/lib/api/services";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useQuery } from "@/lib/hooks/useQuery";
import { createClient } from "@/lib/supabase/client";
import { baixarCsv, getMensagemErro } from "@/lib/utils";

interface FuncoesManagerProps {
  inicialFuncoes: FuncaoApi[];
  erroInicial?: string | null;
}

export const TIPO_ALOCACAO_CONFIG: Record<
  TipoAlocacaoFuncao,
  { label: string; optionLabel: string; tone: "sky" | "green" | "amber" | "violet"; desc: string }
> = {
  gestao_projeto: {
    label: "Gestão de Projeto",
    optionLabel: "Gestão de Projeto (Coordenação Geral)",
    tone: "sky",
    desc: "Coordenação geral do projeto, interlocução institucional e gestão de equipes",
  },
  admin_geral: {
    label: "Admin Geral (Sede)",
    optionLabel: "Administração Geral (Sede / Sem polo fixo)",
    tone: "sky",
    desc: "Gestão central sem vínculo a núcleo esportivo",
  },
  admin_nucleo: {
    label: "Admin no Núcleo",
    optionLabel: "Administração no Núcleo (Gestão de Polo)",
    tone: "green",
    desc: "Gestão administrativa local no polo esportivo",
  },
  operacional_geral: {
    label: "Operacional Geral",
    optionLabel: "Operacional Geral (Volante / Itinerante)",
    tone: "violet",
    desc: "Equipe técnica/saúde volante que atende múltiplos locais",
  },
  operacional_nucleo: {
    label: "Operacional no Núcleo",
    optionLabel: "Operacional no Núcleo (Professores / Staff de Polo)",
    tone: "amber",
    desc: "Professores, instrutores e staff de campo vinculados ao núcleo",
  },
};

export function FuncoesManager({ inicialFuncoes, erroInicial = null }: FuncoesManagerProps) {
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();
  const isCoordenador = Boolean(user?.isCoordenador);

  const { data: permissoesData, loading: loadingPermissoes } = useQuery<{
    criar: boolean;
    editar: boolean;
    excluir: boolean;
  }>(
    async () => {
      if (authLoading || !user || user.isCoordenador) {
        return { criar: false, editar: false, excluir: false };
      }
      const sb = createClient();
      const [resCriar, resEditar, resExcluir] = await Promise.all([
        sb.rpc("has_permissao", { p_modulo: "funcionarios", p_acao: "criar" }),
        sb.rpc("has_permissao", { p_modulo: "funcionarios", p_acao: "editar" }),
        sb.rpc("has_permissao", { p_modulo: "funcionarios", p_acao: "excluir" }),
      ]);
      return {
        criar: Boolean(resCriar.data),
        editar: Boolean(resEditar.data),
        excluir: Boolean(resExcluir.data),
      };
    },
    [authLoading, user],
  );

  const podeCriar = !authLoading && !loadingPermissoes && Boolean(permissoesData?.criar) && !isCoordenador;
  const podeEditar = !authLoading && !loadingPermissoes && Boolean(permissoesData?.editar) && !isCoordenador;
  const podeExcluir = !authLoading && !loadingPermissoes && Boolean(permissoesData?.excluir) && !isCoordenador;

  const {
    data: perfisRes,
    error: erroPerfis,
    refetch: refetchPerfis,
  } = useQuery(() => perfisApi.list({ limit: 100 }), []);
  const perfis = useMemo(() => perfisRes?.data ?? [], [perfisRes]);
  const perfilMap = useMemo(() => new Map(perfis.map((p) => [p.id, p])), [perfis]);

  const [funcoes, setFuncoes] = useState<FuncaoApi[]>(inicialFuncoes);
  const [erroLista, setErroLista] = useState<string | null>(erroInicial);
  const [recarregando, setRecarregando] = useState(false);

  const [busca, setBusca] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("");
  const [filtroLogin, setFiltroLogin] = useState("");

  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [perfilId, setPerfilId] = useState("");
  const [tipoAlocacao, setTipoAlocacao] = useState<TipoAlocacaoFuncao>("operacional_nucleo");
  const [permiteLogin, setPermiteLogin] = useState(true);
  const [exigeConselho, setExigeConselho] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [funcaoParaExcluir, setFuncaoParaExcluir] = useState<FuncaoApi | null>(null);
  const [excluindo, setExcluindo] = useState(false);

  async function recarregarLista() {
    setRecarregando(true);
    setErroLista(null);
    try {
      const atualizadas = await funcoesApi.list();
      setFuncoes(atualizadas);
    } catch (err: unknown) {
      setErroLista(getMensagemErro(err, "Erro ao carregar funções."));
    } finally {
      setRecarregando(false);
    }
  }

  function limparForm() {
    setEditandoId(null);
    setNome("");
    setDescricao("");
    setPerfilId("");
    setTipoAlocacao("operacional_nucleo");
    setPermiteLogin(true);
    setExigeConselho(false);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (editandoId && !podeEditar) return;
    if (!editandoId && !podeCriar) return;

    if (!nome.trim()) {
      toast.error("Por favor, informe o nome da função.");
      return;
    }
    if (!perfilId) {
      toast.error("Por favor, selecione o perfil de acesso vinculado.");
      return;
    }

    setLoading(true);
    try {
      const descLimpa = descricao.trim();
      if (editandoId) {
        const atualizada = await funcoesApi.update(editandoId, {
          nome: nome.trim(),
          descricao: descLimpa ? descLimpa : null,
          permiteLogin,
          exigeConselho,
          perfilId,
          tipoAlocacao,
        });
        setFuncoes((prev) =>
          prev
            .map((f) => (f.id === editandoId ? { ...f, ...atualizada } : f))
            .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
        );
        toast.success("Função atualizada com sucesso!");
      } else {
        const nova = await funcoesApi.create({
          nome: nome.trim(),
          descricao: descLimpa ? descLimpa : null,
          permiteLogin,
          exigeConselho,
          perfilId,
          tipoAlocacao,
        });
        setFuncoes((prev) =>
          [...prev, nova].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
        );
        toast.success("Nova função cadastrada!");
      }
      limparForm();
    } catch (err: unknown) {
      toast.error(getMensagemErro(err, "Erro ao salvar função."));
    } finally {
      setLoading(false);
    }
  }

  function handleEdit(f: FuncaoApi) {
    if (!podeEditar) return;
    setEditandoId(f.id);
    setNome(f.nome);
    setDescricao(f.descricao || "");
    setPerfilId(f.perfilId || "");
    setTipoAlocacao(f.tipoAlocacao || "operacional_nucleo");
    setPermiteLogin(f.permiteLogin ?? true);
    setExigeConselho(f.exigeConselho ?? false);
  }

  async function confirmarExclusao() {
    if (!podeExcluir || !funcaoParaExcluir) return;
    if ((funcaoParaExcluir.funcionariosCount ?? 0) > 0) {
      toast.error("Não é possível excluir função com funcionários vinculados.");
      return;
    }
    setExcluindo(true);
    try {
      await funcoesApi.delete(funcaoParaExcluir.id);
      setFuncoes((prev) => prev.filter((f) => f.id !== funcaoParaExcluir.id));
      if (editandoId === funcaoParaExcluir.id) {
        limparForm();
      }
      toast.success(`Função "${funcaoParaExcluir.nome}" removida com sucesso.`);
      setFuncaoParaExcluir(null);
    } catch (err: unknown) {
      toast.error(getMensagemErro(err, "Erro ao remover função."));
    } finally {
      setExcluindo(false);
    }
  }

  const funcoesFiltradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return funcoes.filter((f) => {
      if (filtroTipo && (f.tipoAlocacao || "operacional_nucleo") !== filtroTipo) return false;
      if (filtroLogin === "sim" && !f.permiteLogin) return false;
      if (filtroLogin === "nao" && f.permiteLogin) return false;
      if (termo) {
        const perfilNome = perfilMap.get(f.perfilId)?.nome ?? "";
        const texto = `${f.nome} ${f.descricao ?? ""} ${perfilNome}`.toLowerCase();
        if (!texto.includes(termo)) return false;
      }
      return true;
    });
  }, [funcoes, filtroTipo, filtroLogin, busca, perfilMap]);

  function exportarCsv() {
    if (funcoesFiltradas.length === 0) {
      toast.info("Nenhuma função para exportar.");
      return;
    }
    const headers = [
      "Função",
      "Tipo de Alocação",
      "Perfil de Acesso",
      "Direito a Login",
      "Exige Conselho",
      "Funcionários Ativos",
      "Descrição",
    ];
    const linhas = funcoesFiltradas.map((f) => {
      const alocCfg = TIPO_ALOCACAO_CONFIG[f.tipoAlocacao || "operacional_nucleo"];
      const perfilNome = perfilMap.get(f.perfilId)?.nome ?? "";
      return [
        f.nome,
        alocCfg?.label ?? f.tipoAlocacao ?? "",
        perfilNome,
        f.permiteLogin ? "Sim" : "Não",
        f.exigeConselho ? "Sim" : "Não",
        f.funcionariosCount ?? 0,
        f.descricao ?? "",
      ];
    });
    const hoje = new Date().toISOString().slice(0, 10);
    baixarCsv(`funcoes-${hoje}.csv`, headers, linhas);
    toast.success(`${funcoesFiltradas.length} função(ões) exportada(s) em CSV!`);
  }

  const exibirFormulario = podeCriar || (podeEditar && editandoId !== null);
  const temFiltroAtivo = Boolean(busca.trim() || filtroTipo || filtroLogin);

  return (
    <div className="flex flex-col gap-6">
      {(erroLista || erroPerfis) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{erroLista || erroPerfis}</span>
          </div>
          <Button
            variant="secondary"
            onClick={() => {
              if (erroLista) void recarregarLista();
              if (erroPerfis) refetchPerfis();
            }}
            className="flex items-center gap-1.5 text-xs cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Tentar novamente</span>
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {exibirFormulario && (
          <Card className="p-5 lg:col-span-1 h-fit">
            <h3 className="text-base font-semibold text-zinc-900 border-b border-zinc-100 pb-3 mb-4">
              {editandoId ? "Editar Função" : "Cadastrar Nova Função"}
            </h3>
            <form onSubmit={handleSave} className="flex flex-col gap-4">
              <Field label="Nome da Função" required>
                <Input
                  placeholder="Ex: Coordenador Pedagógico"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                />
              </Field>
              <Field label="Descrição">
                <Textarea
                  placeholder="Descreva as responsabilidades desta função..."
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  rows={3}
                />
              </Field>

              <Field label="Perfil de Acesso Vinculado (RBAC)" required>
                <Select value={perfilId} onChange={(e) => setPerfilId(e.target.value)}>
                  <option value="">Selecione o perfil de acesso...</option>
                  {perfis.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Tipo de Alocação / Lotação" required>
                <Select
                  value={tipoAlocacao}
                  onChange={(e) => setTipoAlocacao(e.target.value as TipoAlocacaoFuncao)}
                >
                  {(
                    Object.entries(TIPO_ALOCACAO_CONFIG) as [
                      TipoAlocacaoFuncao,
                      (typeof TIPO_ALOCACAO_CONFIG)[TipoAlocacaoFuncao],
                    ][]
                  ).map(([val, cfg]) => (
                    <option key={val} value={val}>
                      {cfg.optionLabel}
                    </option>
                  ))}
                </Select>
                <p className="text-[11px] text-zinc-500 mt-1">
                  {TIPO_ALOCACAO_CONFIG[tipoAlocacao]?.desc}
                </p>
              </Field>

              <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-200/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <div
                    className={`p-1.5 rounded-lg ${
                      permiteLogin ? "bg-emerald-100 text-emerald-700" : "bg-zinc-200 text-zinc-600"
                    }`}
                  >
                    {permiteLogin ? <Key className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-zinc-800">Direito a Login no Sistema</p>
                    <p className="text-[11px] text-zinc-500">
                      Permitir conta para colaboradores nesta função
                    </p>
                  </div>
                </div>
                <Switch checked={permiteLogin} onChange={setPermiteLogin} />
              </div>

              <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-200/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <div
                    className={`p-1.5 rounded-lg ${
                      exigeConselho ? "bg-purple-100 text-purple-700" : "bg-zinc-200 text-zinc-600"
                    }`}
                  >
                    <Shield className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-zinc-800">Exige Conselho de Classe</p>
                    <p className="text-[11px] text-zinc-500">Ex: CREFITO, COREN, CREF</p>
                  </div>
                </div>
                <Switch checked={exigeConselho} onChange={setExigeConselho} />
              </div>

              <div className="flex gap-2 justify-end pt-2">
                {editandoId && (
                  <Button type="button" variant="outline" onClick={limparForm}>
                    Cancelar
                  </Button>
                )}
                <Button type="submit" loading={loading}>
                  {editandoId ? "Salvar Alterações" : "Adicionar Função"}
                </Button>
              </div>
            </form>
          </Card>
        )}

        <Card className={`p-5 ${exibirFormulario ? "lg:col-span-2" : "lg:col-span-3"}`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-3 mb-4">
            <div>
              <h3 className="text-base font-semibold text-zinc-900">Funções Cadastradas</h3>
              <span className="text-xs text-zinc-500">
                {funcoesFiltradas.length} de {funcoes.length} função(ões)
              </span>
            </div>
            <Button
              variant="secondary"
              onClick={exportarCsv}
              disabled={funcoesFiltradas.length === 0}
              className="flex items-center gap-1.5 text-xs cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Exportar CSV</span>
            </Button>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 mb-4">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar por nome, descrição ou perfil..."
                className="pl-10"
              />
            </div>
            <div className="w-full sm:w-52">
              <Select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)}>
                <option value="">Todos os tipos</option>
                {(
                  Object.entries(TIPO_ALOCACAO_CONFIG) as [
                    TipoAlocacaoFuncao,
                    (typeof TIPO_ALOCACAO_CONFIG)[TipoAlocacaoFuncao],
                  ][]
                ).map(([val, cfg]) => (
                  <option key={val} value={val}>
                    {cfg.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="w-full sm:w-40">
              <Select value={filtroLogin} onChange={(e) => setFiltroLogin(e.target.value)}>
                <option value="">Login (todos)</option>
                <option value="sim">Com login</option>
                <option value="nao">Sem login</option>
              </Select>
            </div>
            {temFiltroAtivo && (
              <Button
                variant="secondary"
                onClick={() => {
                  setBusca("");
                  setFiltroTipo("");
                  setFiltroLogin("");
                }}
                className="shrink-0 cursor-pointer"
              >
                Limpar
              </Button>
            )}
          </div>

          {recarregando ? (
            <div className="py-12 text-center text-sm text-zinc-400">Carregando…</div>
          ) : funcoesFiltradas.length === 0 ? (
            <div className="py-12 text-center text-sm text-zinc-400">
              {funcoes.length === 0
                ? "Nenhuma função cadastrada ainda."
                : "Nenhuma função encontrada para os filtros aplicados."}
            </div>
          ) : (
            <div className="divide-y divide-zinc-100">
              {funcoesFiltradas.map((f) => {
                const temLogin = Boolean(f.permiteLogin);
                const perfilVinculado = perfilMap.get(f.perfilId);
                const alocKey = f.tipoAlocacao || "operacional_nucleo";
                const alocCfg = TIPO_ALOCACAO_CONFIG[alocKey];
                const qtdVinculados = f.funcionariosCount ?? 0;

                return (
                  <div
                    key={f.id}
                    className={`py-3.5 flex items-center justify-between gap-4 hover:bg-zinc-50/60 p-2 rounded-xl transition-colors ${
                      editandoId === f.id ? "bg-sky-50/50 ring-1 ring-sky-200" : ""
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="h-8 w-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center shrink-0 mt-0.5">
                        <Shield className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h4 className="font-semibold text-zinc-900 text-sm">{f.nome}</h4>
                          <Badge tone={alocCfg?.tone ?? "zinc"}>
                            {alocCfg?.label ?? alocKey}
                          </Badge>
                          {perfilVinculado && (
                            <Badge tone="sky">
                              <ShieldCheck className="h-3 w-3 mr-1 inline" /> {perfilVinculado.nome}
                            </Badge>
                          )}
                          {temLogin ? (
                            <Badge tone="green">
                              <Key className="h-3 w-3 mr-1 inline" /> Login
                            </Badge>
                          ) : (
                            <Badge tone="zinc">
                              <Lock className="h-3 w-3 mr-1 inline" /> Sem Login
                            </Badge>
                          )}
                          {f.exigeConselho && (
                            <Badge tone="violet">
                              <Shield className="h-3 w-3 mr-1 inline" /> Conselho Obrigatório
                            </Badge>
                          )}
                          <Badge tone={qtdVinculados > 0 ? "amber" : "zinc"}>
                            <Users className="h-3 w-3 mr-1 inline" />
                            {qtdVinculados} funcionário(s)
                          </Badge>
                        </div>
                        {f.descricao ? (
                          <p className="text-xs text-zinc-500 mt-0.5">{f.descricao}</p>
                        ) : (
                          <p className="text-xs text-zinc-400 italic mt-0.5">Sem descrição</p>
                        )}
                      </div>
                    </div>

                    {(podeEditar || podeExcluir) && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {podeEditar && (
                          <button
                            type="button"
                            onClick={() => handleEdit(f)}
                            className="p-1.5 text-zinc-400 hover:text-sky-600 rounded-lg hover:bg-sky-50 transition-colors cursor-pointer"
                            title="Editar"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                        )}
                        {podeExcluir && (
                          <button
                            type="button"
                            onClick={() => setFuncaoParaExcluir(f)}
                            className="p-1.5 text-zinc-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                            title="Excluir"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {funcaoParaExcluir && podeExcluir && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-zinc-900">Excluir Função</h3>
                <p className="text-xs text-zinc-500">{funcaoParaExcluir.nome}</p>
              </div>
            </div>

            {(funcaoParaExcluir.funcionariosCount ?? 0) > 0 ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                Não é possível excluir esta função porque existem{" "}
                <strong>{funcaoParaExcluir.funcionariosCount}</strong> funcionário(s) ativo(s)
                vinculado(s) a ela. Reatribua esses funcionários para outro cargo antes de remover.
              </div>
            ) : (
              <p className="text-sm text-zinc-600">
                Tem certeza que deseja excluir a função{" "}
                <strong>{funcaoParaExcluir.nome}</strong>?
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFuncaoParaExcluir(null)}
                disabled={excluindo}
                className="rounded-xl border border-zinc-300 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarExclusao}
                disabled={excluindo || (funcaoParaExcluir.funcionariosCount ?? 0) > 0}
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
