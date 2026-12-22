"use client";

import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import { AlertCircle, RotateCcw } from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Button, Card, Field, LinkButton, PageHeader } from "@/components/ui";
import { useQuery } from "@/lib/hooks/useQuery";
import { createClient } from "@/lib/supabase/client";
import { coordenadoresApi } from "@/lib/api/coordenadores";
import { pendenciasGeraisApi, type NucleoApi, type PendenciaGeralApi } from "@/lib/api/services";
import { formatarData, getMensagemErro, isErroNaoEncontrado } from "@/lib/utils";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const statusLabel: Record<string, string> = {
  aberta: "Aberta",
  em_andamento: "Em andamento",
  resolvida: "Resolvida",
  cancelada: "Cancelada",
};

const gravidadeLabel: Record<string, string> = {
  baixa: "Baixa",
  media: "Média",
  alta: "Alta",
  critica: "Crítica",
};

const tipoLabel: Record<string, string> = {
  estrutura: "Estrutura",
  material: "Material",
  professor: "Professor",
  beneficiario: "Beneficiário",
  outro: "Outro",
};

async function comMensagemErro<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    throw new Error(getMensagemErro(err));
  }
}

export default function DetalhesPendenciaPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const isCoordenador = Boolean(user?.isCoordenador);
  const idValido = typeof id === "string" && UUID_REGEX.test(id);

  const { toast } = useToast();
  const [resolvendoForm, setResolvendoForm] = useState(false);
  const [providencias, setProvidencias] = useState("");
  const [obsResolucao, setObsResolucao] = useState("");
  const [salvando, setSalvando] = useState(false);

  const {
    data: permissoes,
    loading: loadingPermissoes,
    error: erroPermissoes,
    refetch: refetchPermissoes,
  } = useQuery<{ listar: boolean; editar: boolean }>(
    async () => {
      if (authLoading || !userId) return { listar: false, editar: false };
      const sb = createClient();
      const [resListar, resEditar] = await Promise.all([
        sb.rpc("has_permissao", { p_modulo: "pendencias_gerais", p_acao: "listar" }),
        sb.rpc("has_permissao", { p_modulo: "pendencias_gerais", p_acao: "editar" }),
      ]);
      const erroRpc = [resListar.error, resEditar.error].find(Boolean);
      if (erroRpc) throw new Error(getMensagemErro(erroRpc));
      return {
        listar: Boolean(resListar.data),
        editar: Boolean(resEditar.data),
      };
    },
    [authLoading, userId],
  );

  const podeListar = !authLoading && !loadingPermissoes && Boolean(permissoes?.listar);
  const podeEditar = podeListar && Boolean(permissoes?.editar);

  const {
    data: meusNucleos,
    loading: loadingEscopoCoord,
    error: erroEscopoCoord,
    refetch: refetchEscopoCoord,
  } = useQuery<NucleoApi[]>(
    async () => {
      if (!podeListar || !isCoordenador) return [];
      return comMensagemErro(() => coordenadoresApi.getMeusNucleos());
    },
    [podeListar, isCoordenador, userId],
  );

  const prontoParaBuscar =
    podeListar && idValido && (!isCoordenador || (!loadingEscopoCoord && !erroEscopoCoord));

  const {
    data: pendenciaResultado,
    loading: loadingPendencia,
    error: erroPendencia,
    refetch: refetchPendencia,
  } = useQuery<{ pendencia: PendenciaGeralApi | null; naoEncontrado: boolean }>(
    async () => {
      if (!prontoParaBuscar) return { pendencia: null, naoEncontrado: false };
      try {
        const encontrada = await pendenciasGeraisApi.get(id);
        return { pendencia: encontrada, naoEncontrado: false };
      } catch (err) {
        if (isErroNaoEncontrado(err)) return { pendencia: null, naoEncontrado: true };
        throw new Error(getMensagemErro(err));
      }
    },
    [prontoParaBuscar, id],
  );

  const p = pendenciaResultado?.pendencia ?? null;
  const naoEncontrado = !idValido || Boolean(pendenciaResultado?.naoEncontrado);

  const nucleoAutorizadoCoord =
    !isCoordenador || !p?.nucleoId || (meusNucleos ?? []).some((n) => n.id === p.nucleoId);

  const voltarHref = isCoordenador ? "/coordenador/pendencias-gerais" : "/pendencias-gerais";

  const refetchTudo = useCallback(() => {
    if (erroPermissoes) refetchPermissoes();
    if (erroEscopoCoord) refetchEscopoCoord();
    refetchPendencia();
  }, [
    erroPermissoes,
    refetchPermissoes,
    erroEscopoCoord,
    refetchEscopoCoord,
    refetchPendencia,
  ]);

  async function resolver() {
    if (!providencias.trim()) {
      toast.error("Descreva as providências tomadas.");
      return;
    }
    setSalvando(true);
    try {
      await pendenciasGeraisApi.resolver(id, {
        providencias: providencias.trim(),
        resolvidoPorId: user?.entidadeId ?? null,
        observacoesResolucao: obsResolucao.trim() || undefined,
      });
      toast.success("Pendência resolvida.");
      setResolvendoForm(false);
      refetchPendencia();
    } catch (err) {
      toast.error(getMensagemErro(err, "Erro ao resolver pendência."));
    } finally {
      setSalvando(false);
    }
  }

  const erroAtual = erroPermissoes || erroEscopoCoord || erroPendencia;
  const loadingDados =
    authLoading ||
    loadingPermissoes ||
    (podeListar &&
      idValido &&
      ((isCoordenador && loadingEscopoCoord) || (prontoParaBuscar && loadingPendencia)));

  if (!authLoading && !loadingPermissoes && !podeListar && !erroPermissoes) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Detalhes da Pendência"
          description="Ocorrência do núcleo"
          actions={<LinkButton href={voltarHref} variant="secondary">Voltar</LinkButton>}
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Seu perfil não possui permissão para visualizar pendências.</span>
          </div>
        </Card>
      </div>
    );
  }

  if (loadingDados) {
    return <div className="py-16 text-center text-sm text-zinc-400">Carregando…</div>;
  }

  if (erroAtual) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Detalhes da Pendência"
          description="Ocorrência do núcleo"
          actions={<LinkButton href={voltarHref} variant="secondary">Voltar</LinkButton>}
        />
        <Card className="p-4 border-red-200 bg-red-50">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Erro ao carregar pendência: {erroAtual}</span>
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
        </Card>
      </div>
    );
  }

  if (naoEncontrado || !p) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Pendência não encontrada"
          description="A pendência informada não existe ou foi removida."
          actions={<LinkButton href={voltarHref} variant="secondary">Voltar</LinkButton>}
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-zinc-600">
            <AlertCircle className="h-4 w-4 shrink-0 text-zinc-400" />
            <span>Não foi possível localizar os dados desta pendência.</span>
          </div>
        </Card>
      </div>
    );
  }

  if (!nucleoAutorizadoCoord) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Detalhes da Pendência"
          description="Ocorrência do núcleo"
          actions={<LinkButton href={voltarHref} variant="secondary">Voltar</LinkButton>}
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Esta pendência pertence a um núcleo não vinculado ao seu perfil de coordenação.</span>
          </div>
        </Card>
      </div>
    );
  }

  const gravidadeCor: Record<string, string> = {
    baixa: "text-zinc-600",
    media: "text-amber-600",
    alta: "text-orange-600",
    critica: "text-red-600",
  };
  const statusCor: Record<string, string> = {
    aberta: "text-red-600",
    em_andamento: "text-sky-600",
    resolvida: "text-green-600",
    cancelada: "text-zinc-400",
  };

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title={p.titulo}
        description={`Pendência · ${p.nucleo?.identificacao ?? ""}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <LinkButton href={voltarHref} variant="secondary">
              Voltar
            </LinkButton>
            {podeEditar && p.status !== "resolvida" && p.status !== "cancelada" && (
              <button
                type="button"
                onClick={() => setResolvendoForm(true)}
                className="px-4 py-2 rounded-xl bg-green-600 text-white text-sm font-semibold hover:bg-green-700 transition-colors cursor-pointer"
              >
                Marcar como resolvida
              </button>
            )}
          </div>
        }
      />

      <Card>
        <div className="p-5 grid grid-cols-2 md:grid-cols-4 gap-4 text-sm border-b border-zinc-100">
          <div>
            <p className="text-xs text-zinc-400">Status</p>
            <p className={`font-semibold ${statusCor[p.status] ?? "text-zinc-700"}`}>
              {statusLabel[p.status] ?? p.status}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-400">Gravidade</p>
            <p className={`font-semibold ${gravidadeCor[p.gravidade] ?? "text-zinc-700"}`}>
              {gravidadeLabel[p.gravidade] ?? p.gravidade}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-400">Tipo</p>
            {p.tipo.startsWith("outro:") || p.tipo.includes("(manual)") ? (
              <p className="font-medium text-zinc-700 flex items-center gap-1.5 flex-wrap">
                <span>{p.tipo.replace(/^outro:\s*/i, "").replace(/\s*\(manual\)/i, "")}</span>
                <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 rounded px-1.5 py-0.5 border border-amber-200">
                  adicionado manualmente
                </span>
              </p>
            ) : (
              <p className="font-medium text-zinc-700">{tipoLabel[p.tipo] ?? p.tipo}</p>
            )}
          </div>
          <div>
            <p className="text-xs text-zinc-400">Responsável</p>
            <p className="font-medium text-zinc-700">{p.responsavel?.nome ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-400">Prazo</p>
            <p className="font-medium text-zinc-700">{p.prazo ? formatarData(p.prazo) : "—"}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-400">Criado em</p>
            <p className="font-medium text-zinc-700">{formatarData(p.criadoEm)}</p>
          </div>
          {p.criador?.nome && (
            <div>
              <p className="text-xs text-zinc-400">Registrado por</p>
              <p className="font-medium text-zinc-700">{p.criador.nome}</p>
            </div>
          )}
          {p.resolvidoPor?.nome && (
            <div>
              <p className="text-xs text-zinc-400">Resolvido por</p>
              <p className="font-medium text-zinc-700">{p.resolvidoPor.nome}</p>
            </div>
          )}
        </div>
        <div className="p-5">
          <p className="text-xs text-zinc-400 mb-1">Descrição</p>
          <p className="text-sm text-zinc-700 whitespace-pre-line">{p.descricao}</p>
        </div>
        {p.providencias && (
          <div className="px-5 pb-5">
            <p className="text-xs text-zinc-400 mb-1">Providências tomadas</p>
            <p className="text-sm text-zinc-700 whitespace-pre-line">{p.providencias}</p>
          </div>
        )}
        {p.observacoesResolucao && (
          <div className="px-5 pb-5">
            <p className="text-xs text-zinc-400 mb-1">Observações da resolução</p>
            <p className="text-sm text-zinc-700 italic">{p.observacoesResolucao}</p>
          </div>
        )}
        {p.dataResolucao && (
          <div className="px-5 pb-5 text-xs text-green-600">
            Resolvida em {formatarData(p.dataResolucao, true)}
          </div>
        )}
      </Card>

      {/* Modal resolução */}
      {resolvendoForm && podeEditar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl border border-zinc-200">
            <h3 className="text-base font-bold text-zinc-900 mb-4">Registrar resolução</h3>
            <div className="flex flex-col gap-4">
              <Field label="Providências tomadas" required>
                <textarea
                  value={providencias}
                  onChange={(e) => setProvidencias(e.target.value)}
                  placeholder="Descreva o que foi feito…"
                  rows={4}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-sky-500 resize-none"
                />
              </Field>
              <Field label="Observações adicionais">
                <textarea
                  value={obsResolucao}
                  onChange={(e) => setObsResolucao(e.target.value)}
                  rows={2}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-sky-500 resize-none"
                />
              </Field>
            </div>
            <div className="flex gap-3 mt-5">
              <button
                type="button"
                onClick={() => setResolvendoForm(false)}
                disabled={salvando}
                className="flex-1 rounded-lg border border-zinc-300 px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={resolver}
                disabled={salvando}
                className="flex-1 rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50 cursor-pointer"
              >
                {salvando ? "Salvando…" : "Confirmar resolução"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
