import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertCircle, User } from "lucide-react";
import { Badge, Card, CardBody, CardHeader, LinkButton, PageHeader } from "@/components/ui";
import {
  funcionariosApi,
  nucleosApi,
  turmasApi,
  type FuncionarioApi,
} from "@/lib/api/services";
import {
  coordenadoresApi,
  PERFIL_COORDENADOR_NUCLEO_ID,
} from "@/lib/api/coordenadores";
import { createClient } from "@/lib/supabase/server";
import { statusFuncionarioLabel, statusFuncionarioTone } from "@/lib/status";
import {
  formatarCpf,
  formatarData,
  formatarTelefone,
  getMensagemErro,
  isErroNaoEncontrado,
} from "@/lib/utils";
import type { StatusFuncionario } from "@/lib/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function DetalhesFuncionarioPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let f: FuncionarioApi | null = null;
  let erroPrincipal: string | null = null;

  try {
    f = await funcionariosApi.get(id);
  } catch (err: unknown) {
    if (isErroNaoEncontrado(err)) {
      notFound();
    }
    erroPrincipal = getMensagemErro(err, "Não foi possível carregar os dados do funcionário.");
  }

  if (!f) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Ficha do funcionário"
          actions={
            <LinkButton href="/funcionarios" variant="outline">
              Voltar
            </LinkButton>
          }
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Erro ao carregar ficha: {erroPrincipal ?? "Erro desconhecido"}</span>
          </div>
        </Card>
      </div>
    );
  }

  const sb = await createClient();
  const {
    data: { user: authUser },
  } = await sb.auth.getUser();

  const { data: usuarioPerfil } = authUser
    ? await sb.from("usuarios").select("perfil_id").eq("id", authUser.id).maybeSingle()
    : { data: null };

  const isCoordenador = usuarioPerfil?.perfil_id === PERFIL_COORDENADOR_NUCLEO_ID;

  if (isCoordenador) {
    const meusNucleos = await coordenadoresApi.getMeusNucleos().catch(() => []);
    const meusNucleosSet = new Set(meusNucleos.map((n) => n.id));
    if (!f.nucleoId || !meusNucleosSet.has(f.nucleoId)) {
      return (
        <div className="flex flex-col gap-6">
          <PageHeader
            title="Ficha do funcionário"
            actions={
              <LinkButton href="/funcionarios" variant="outline">
                Voltar
              </LinkButton>
            }
          />
          <Card className="p-6">
            <div className="flex items-center gap-2 text-sm text-amber-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Sem permissão para visualizar funcionário fora dos seus núcleos.</span>
            </div>
          </Card>
        </div>
      );
    }
  }

  const [nucleo, turmasRes, podeEditarPerm] = await Promise.all([
    f.nucleoId ? nucleosApi.get(f.nucleoId).catch(() => null) : Promise.resolve(null),
    turmasApi.list({ limit: 500 }).catch(() => null),
    isCoordenador
      ? Promise.resolve(false)
      : sb
          .rpc("has_permissao", { p_modulo: "funcionarios", p_acao: "editar" })
          .then((r) => Boolean(r.data), () => false),
  ]);

  const podeEditar = Boolean(podeEditarPerm) && !isCoordenador;
  const nomeLower = f.nomeCompleto.toLowerCase();
  const turmasVinculadas = (turmasRes?.data ?? []).filter(
    (t) =>
      t.responsaveis?.includes(f.id) ||
      t.responsaveis?.includes(f.nomeCompleto) ||
      t.responsaveisNomes?.some((r) => r.toLowerCase().includes(nomeLower)),
  );

  const tone = statusFuncionarioTone[f.status as StatusFuncionario] ?? "zinc";
  const label = statusFuncionarioLabel[f.status as StatusFuncionario] ?? f.status;
  const alocacaoTexto = nucleo?.identificacao || f.nucleoNome || f.alocadoEm || "Não alocado";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={f.nomeCompleto}
        description={`Matrícula ${f.matricula ?? f.id.substring(0, 8)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <LinkButton href="/funcionarios" variant="outline">
              Voltar
            </LinkButton>
            <LinkButton href={`/funcionarios/${f.id}/ponto`} variant="outline">
              Folha de ponto
            </LinkButton>
            {podeEditar && (
              <LinkButton href={`/funcionarios/${f.id}/editar`} variant="outline">
                Editar
              </LinkButton>
            )}
          </div>
        }
      />

      <Card>
        <CardHeader className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100">
            <User className="h-6 w-6 text-zinc-400" />
          </div>
          <div>
            <p className="font-medium text-zinc-900">{f.nomeCompleto}</p>
            <p className="text-sm text-zinc-500">{f.funcao ?? "Função não informada"}</p>
          </div>
          <Badge tone={tone}>{label}</Badge>
        </CardHeader>
        <CardBody className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <p className="text-zinc-600">
            CPF: {f.cpf ? formatarCpf(f.cpf) : "—"}
          </p>
          <p className="text-zinc-600">E-mail: {f.email || "—"}</p>
          <p className="text-zinc-600">
            Celular: {f.celular ? formatarTelefone(f.celular) : "—"}
          </p>
          <p className="text-zinc-600">
            Admissão: {f.dataAdmissao ? formatarData(f.dataAdmissao) : "—"}
          </p>
          <p className="text-zinc-600">Alocado em: {alocacaoTexto}</p>
          {f.dataDemissao && (
            <p className="text-zinc-600">
              Desligamento: {formatarData(f.dataDemissao)}
            </p>
          )}
          {(f.conselho || f.registroConselho) && (
            <p className="text-zinc-600">
              Registro profissional:{" "}
              {[f.conselho, f.registroConselho].filter(Boolean).join(" — ")}
            </p>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <h3 className="text-sm font-medium text-zinc-700">
            Turmas vinculadas ({turmasVinculadas.length})
          </h3>
        </CardHeader>
        <CardBody>
          {turmasVinculadas.length === 0 ? (
            <p className="text-sm text-zinc-400">Nenhuma turma vinculada.</p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {turmasVinculadas.map((t) => (
                <Link
                  key={t.id}
                  href={`/turmas/${t.id}`}
                  className="flex items-center justify-between rounded-xl border border-zinc-100 px-3.5 py-2.5 text-sm hover:border-sky-200 hover:bg-sky-50/40 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-zinc-900 truncate">{t.nome}</p>
                    <p className="text-xs text-zinc-500 truncate">
                      {[t.nucleo?.identificacao, t.atividade?.nome].filter(Boolean).join(" • ") || "—"}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-sky-700 ml-2">
                    {t.vagasOcupadas}/{t.vagasTotais} vagas
                  </span>
                </Link>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <h3 className="text-sm font-medium text-zinc-700">Jornada de trabalho</h3>
        </CardHeader>
        <CardBody>
          {(f.jornada ?? []).length === 0 ? (
            <p className="text-sm text-zinc-400">Nenhuma jornada de trabalho cadastrada.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              {(f.jornada ?? []).map((d) => (
                <div key={d.dia} className="rounded-lg border border-zinc-100 px-3 py-2">
                  <p className="font-medium text-zinc-700">{d.dia}</p>
                  <p className="text-zinc-500">
                    {d.trabalha ? `${d.entrada} - ${d.saida}` : "Não trabalha"}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
