"use client";

import { useState, useCallback, useMemo } from "react";
import { Trash2, Pencil, Plus, X, Check, AlertCircle } from "lucide-react";
import {
  Card,
  PageHeader,
  Input,
  Badge,
  Button,
} from "@/components/ui";
import { useQuery } from "@/lib/hooks/useQuery";
import { useToast } from "@/components/providers/ToastProvider";
import { useAuth } from "@/components/providers/AuthProvider";
import {
  faixasEtariasApi,
  type Paginated,
  type FaixaEtariaApi,
} from "@/lib/api/services";

type FormData = {
  nome: string;
  sigla: string;
  idadeMinima: string;
  idadeMaxima: string;
};

const EMPTY_FORM: FormData = { nome: "", sigla: "", idadeMinima: "", idadeMaxima: "" };

function extrairMensagemErroFaixa(err: unknown, acao: string): string {
  const msg = err instanceof Error ? err.message : "";
  const lower = msg.toLowerCase();
  if (lower.includes("categoria_turmas_nome_key") || (lower.includes("duplicate key") && lower.includes("nome"))) {
    return "Já existe uma faixa etária com esse nome.";
  }
  if (lower.includes("categoria_turmas_sigla_key") || (lower.includes("duplicate key") && lower.includes("sigla"))) {
    return "Já existe uma faixa etária com essa sigla.";
  }
  if (lower.includes("duplicate key")) {
    return "Já existe uma faixa etária com esses dados.";
  }
  if (lower.includes("row-level security") || lower.includes("permission denied")) {
    return `Sem permissão para ${acao} faixas etárias.`;
  }
  return msg || `Erro ao ${acao} faixa etária.`;
}

function FormRow({
  form,
  salvando,
  onChange,
  onSalvar,
  onCancelar,
}: {
  form: FormData;
  salvando: boolean;
  onChange: (f: FormData) => void;
  onSalvar: () => void;
  onCancelar: () => void;
}) {
  return (
    <>
      <td className="px-5 py-2">
        <Input
          placeholder="Ex: Sub-6"
          value={form.nome}
          onChange={(e) => onChange({ ...form, nome: e.target.value })}
          className="text-sm"
        />
      </td>
      <td className="px-5 py-2">
        <Input
          placeholder="Ex: S6"
          value={form.sigla}
          onChange={(e) => onChange({ ...form, sigla: e.target.value })}
          className="text-sm"
        />
      </td>
      <td className="px-5 py-2">
        <Input
          type="number"
          min={0}
          step={1}
          placeholder="5"
          value={form.idadeMinima}
          onChange={(e) => onChange({ ...form, idadeMinima: e.target.value.replace(/[^0-9]/g, "") })}
          className="text-sm w-20"
        />
      </td>
      <td className="px-5 py-2">
        <Input
          type="number"
          min={0}
          step={1}
          placeholder="6"
          value={form.idadeMaxima}
          onChange={(e) => onChange({ ...form, idadeMaxima: e.target.value.replace(/[^0-9]/g, "") })}
          className="text-sm w-20"
        />
      </td>
      <td className="px-5 py-2 text-right">
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onSalvar}
            disabled={salvando}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" />
            {salvando ? "Salvando..." : "Salvar"}
          </button>
          <button
            type="button"
            onClick={onCancelar}
            disabled={salvando}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            Cancelar
          </button>
        </div>
      </td>
    </>
  );
}

export default function FaixasEtariasPage() {
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();
  const canManage = Boolean(
    !authLoading && user && user.tipo !== "funcionario" && !user.isProfessor && !user.isCoordenador
  );

  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);
  const [form, setForm] = useState<FormData>(EMPTY_FORM);
  const [salvando, setSalvando] = useState(false);
  const [faixaParaExcluir, setFaixaParaExcluir] = useState<FaixaEtariaApi | null>(null);
  const [excluindo, setExcluindo] = useState(false);

  const { data: pageData, loading, error, refetch } = useQuery<Paginated<FaixaEtariaApi>>(
    () => faixasEtariasApi.list({ limit: 500 }),
    [],
  );

  const faixas = useMemo(() => pageData?.data ?? [], [pageData]);

  const iniciarCriacao = useCallback(() => {
    if (!canManage) return;
    setCriando(true);
    setEditandoId(null);
    setForm(EMPTY_FORM);
  }, [canManage]);

  const iniciarEdicao = useCallback((faixa: FaixaEtariaApi) => {
    if (!canManage) return;
    setEditandoId(faixa.id);
    setCriando(false);
    setForm({
      nome: faixa.nome,
      sigla: faixa.sigla,
      idadeMinima: String(faixa.idadeMinima),
      idadeMaxima: String(faixa.idadeMaxima),
    });
  }, [canManage]);

  const cancelar = useCallback(() => {
    setCriando(false);
    setEditandoId(null);
    setForm(EMPTY_FORM);
  }, []);

  const salvar = async () => {
    if (!canManage) return;

    const nomeLimpo = form.nome.trim();
    const siglaLimpa = form.sigla.trim();
    const minStr = form.idadeMinima.trim();
    const maxStr = form.idadeMaxima.trim();

    if (!nomeLimpo) {
      toast.error("Informe o nome da faixa etária.");
      return;
    }
    if (!siglaLimpa) {
      toast.error("Informe a sigla da faixa etária.");
      return;
    }
    if (!/^\d+$/.test(minStr) || !/^\d+$/.test(maxStr)) {
      toast.error("Informe idades mínima e máxima válidas (números inteiros a partir de 0).");
      return;
    }

    const idadeMin = Number.parseInt(minStr, 10);
    const idadeMax = Number.parseInt(maxStr, 10);

    if (idadeMin < 0 || idadeMax < 0) {
      toast.error("As idades não podem ser negativas.");
      return;
    }
    if (idadeMin > idadeMax) {
      toast.error("A idade mínima não pode ser maior que a máxima.");
      return;
    }

    const duplicadaNome = faixas.some(
      (f) => f.id !== editandoId && f.nome.trim().toLowerCase() === nomeLimpo.toLowerCase()
    );
    if (duplicadaNome) {
      toast.error("Já existe uma faixa etária com esse nome.");
      return;
    }

    const duplicadaSigla = faixas.some(
      (f) => f.id !== editandoId && f.sigla.trim().toLowerCase() === siglaLimpa.toLowerCase()
    );
    if (duplicadaSigla) {
      toast.error("Já existe uma faixa etária com essa sigla.");
      return;
    }

    setSalvando(true);
    try {
      if (editandoId) {
        await faixasEtariasApi.update(editandoId, {
          nome: nomeLimpo,
          sigla: siglaLimpa,
          idadeMinima: idadeMin,
          idadeMaxima: idadeMax,
        });
        toast.success(`Faixa etária "${nomeLimpo}" atualizada com sucesso.`);
      } else {
        await faixasEtariasApi.create({
          nome: nomeLimpo,
          sigla: siglaLimpa,
          idadeMinima: idadeMin,
          idadeMaxima: idadeMax,
        });
        toast.success(`Faixa etária "${nomeLimpo}" criada com sucesso.`);
      }
      cancelar();
      refetch();
    } catch (err: unknown) {
      toast.error(extrairMensagemErroFaixa(err, "salvar"));
    } finally {
      setSalvando(false);
    }
  };

  const confirmarExclusao = async () => {
    if (!canManage || !faixaParaExcluir) return;
    setExcluindo(true);
    try {
      await faixasEtariasApi.remove(faixaParaExcluir.id);
      if (editandoId === faixaParaExcluir.id) cancelar();
      toast.success(`Faixa etária "${faixaParaExcluir.nome}" excluída com sucesso.`);
      setFaixaParaExcluir(null);
      refetch();
    } catch (err: unknown) {
      toast.error(extrairMensagemErroFaixa(err, "excluir"));
    } finally {
      setExcluindo(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title="Faixas Etárias"
        description="Faixas etárias padrão utilizadas nas turmas do projeto"
        actions={
          canManage ? (
            <button
              type="button"
              onClick={iniciarCriacao}
              disabled={criando || salvando || excluindo}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Nova faixa etária
            </button>
          ) : undefined
        }
      />

      <Card>
        {loading ? (
          <div className="px-5 py-8 text-center text-sm text-zinc-400">Carregando…</div>
        ) : error ? (
          <div className="flex flex-col items-center gap-3 px-5 py-8 text-center">
            <AlertCircle className="h-6 w-6 text-red-500" />
            <p className="text-sm font-medium text-red-600">
              Não foi possível carregar as faixas etárias: {error}
            </p>
            <Button type="button" size="sm" variant="outline" onClick={refetch}>
              Tentar novamente
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs font-medium uppercase tracking-wide text-zinc-500 bg-zinc-50/50">
                  <th className="px-5 py-3">Nome</th>
                  <th className="px-5 py-3">Sigla</th>
                  <th className="px-5 py-3">Idade Mín.</th>
                  <th className="px-5 py-3">Idade Máx.</th>
                  {canManage && <th className="px-5 py-3 text-right">Ações</th>}
                </tr>
              </thead>
              <tbody>
                {canManage && criando && (
                  <tr className="border-b border-zinc-100 bg-sky-50/30">
                    <FormRow
                      form={form}
                      salvando={salvando}
                      onChange={setForm}
                      onSalvar={salvar}
                      onCancelar={cancelar}
                    />
                  </tr>
                )}
                {faixas.length === 0 && !criando ? (
                  <tr>
                    <td colSpan={canManage ? 5 : 4} className="px-5 py-8 text-center text-sm text-zinc-400">
                      Nenhuma faixa etária cadastrada.
                    </td>
                  </tr>
                ) : (
                  faixas.map((faixa) =>
                    canManage && editandoId === faixa.id ? (
                      <tr key={faixa.id} className="border-b border-zinc-100 bg-sky-50/30">
                        <FormRow
                          form={form}
                          salvando={salvando}
                          onChange={setForm}
                          onSalvar={salvar}
                          onCancelar={cancelar}
                        />
                      </tr>
                    ) : (
                      <tr
                        key={faixa.id}
                        className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50"
                      >
                        <td className="px-5 py-3 font-medium text-zinc-900">{faixa.nome}</td>
                        <td className="px-5 py-3">
                          <Badge tone="sky">{faixa.sigla}</Badge>
                        </td>
                        <td className="px-5 py-3 text-zinc-600">{faixa.idadeMinima} anos</td>
                        <td className="px-5 py-3 text-zinc-600">{faixa.idadeMaxima} anos</td>
                        {canManage && (
                          <td className="px-5 py-3 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => iniciarEdicao(faixa)}
                                disabled={salvando || excluindo}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 hover:underline disabled:opacity-50 cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Editar
                              </button>
                              <span className="text-zinc-300">|</span>
                              <button
                                type="button"
                                onClick={() => setFaixaParaExcluir(faixa)}
                                disabled={salvando || excluindo}
                                className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline disabled:opacity-50 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Excluir
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    )
                  )
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Modal de Confirmação de Exclusão */}
      {faixaParaExcluir && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-zinc-900">Excluir Faixa Etária</h3>
                <p className="text-xs text-zinc-500">Esta ação removerá a faixa etária selecionada.</p>
              </div>
            </div>

            <p className="text-sm text-zinc-600">
              Tem certeza que deseja excluir a faixa etária <strong>{faixaParaExcluir.nome}</strong> ({faixaParaExcluir.sigla})?
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setFaixaParaExcluir(null)}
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
