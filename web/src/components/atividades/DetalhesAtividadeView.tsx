"use client";

import Link from "next/link";
import { Badge, Card, CardBody, CardHeader, LinkButton, PageHeader } from "@/components/ui";
import { useAuth } from "@/components/providers/AuthProvider";
import { useDicionario } from "@/components/providers/DictionaryProvider";
import type { AtividadeApi, AtividadeDetalhesVinculos } from "@/lib/api/services";
import { formatarData } from "@/lib/utils";

const TURNO_LABEL: Record<string, string> = {
  manha: "Manhã",
  tarde: "Tarde",
  noite: "Noite",
};

interface DetalhesAtividadeViewProps {
  atividade: AtividadeApi;
  vinculos: AtividadeDetalhesVinculos;
  podeEditar: boolean;
}

export function DetalhesAtividadeView({
  atividade: a,
  vinculos,
  podeEditar,
}: DetalhesAtividadeViewProps) {
  const { user, loading: authLoading } = useAuth();
  const { t } = useDicionario();

  const canEdit = Boolean(podeEditar && !authLoading && !user?.isCoordenador);

  const termoLocal = t("local", "Núcleo");
  const termoLocais = t("local", "Núcleos", true);
  const termoTurma = t("turma", "Turma");
  const termoTurmas = t("turma", "Turmas", true);
  const termoParticipantes = t("beneficiario", "Participantes", true);

  const faixaEtariaTexto =
    a.idadeMinima != null || a.idadeMaxima != null
      ? `${a.idadeMinima ?? "—"} a ${a.idadeMaxima ?? "—"} anos`
      : "Livre";

  const visibilidadeTexto = a.usoInterno
    ? "Interna (Uso interno)"
    : a.disponivelPreInscricao
      ? "Pública (Pré-inscrição ativa)"
      : "Pré-inscrição inativa";

  const visibilidadeTone = !a.usoInterno && a.disponivelPreInscricao ? "green" : "zinc";

  return (
    <div className="flex flex-col gap-6 pb-8">
      <PageHeader
        title={a.nome}
        description={`Cadastrada em ${formatarData(a.criadoEm)}`}
        actions={
          <div className="flex items-center gap-2">
            <LinkButton href="/atividades" variant="outline">
              Voltar
            </LinkButton>
            {canEdit && (
              <LinkButton href={`/atividades/${a.id}/editar`}>
                Editar
              </LinkButton>
            )}
          </div>
        }
      />

      <Card>
        <CardHeader>
          <h3 className="text-sm font-medium text-zinc-700">Configurações Gerais</h3>
        </CardHeader>
        <CardBody className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-zinc-500">Visibilidade</p>
            <div className="mt-1">
              <Badge tone={visibilidadeTone}>{visibilidadeTexto}</Badge>
            </div>
          </div>
          <div>
            <p className="text-zinc-500">Tipo de aprovação</p>
            <p className="mt-1 font-medium text-zinc-900">
              {a.tipoAprovacao === "automatica" ? "Automática" : "Manual"}
            </p>
          </div>
          <div>
            <p className="text-zinc-500">Faixa etária</p>
            <p className="mt-1 font-medium text-zinc-900">{faixaEtariaTexto}</p>
          </div>
          <div>
            <p className="text-zinc-500">Turnos</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {a.turnos.length > 0 ? (
                a.turnos.map((turno) => (
                  <Badge key={turno} tone="sky">
                    {TURNO_LABEL[turno] ?? turno}
                  </Badge>
                ))
              ) : (
                <span className="text-zinc-500">Não definido</span>
              )}
            </div>
          </div>
          {a.descricao && (
            <div className="sm:col-span-2 lg:col-span-4 border-t border-zinc-100 pt-3">
              <p className="text-zinc-500">Descrição</p>
              <p className="mt-1 text-zinc-800 whitespace-pre-line">{a.descricao}</p>
            </div>
          )}
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            {`${termoLocais} vinculados`}
          </p>
          <p className="mt-1 text-2xl font-bold text-violet-700 tabular-nums">
            {vinculos.nucleos.length}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            {`${termoTurmas} vinculadas`}
          </p>
          <p className="mt-1 text-2xl font-bold text-sky-700 tabular-nums">
            {vinculos.turmas.length}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            {`${termoParticipantes} ativos`}
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-700 tabular-nums">
            {vinculos.beneficiariosCount}
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <h3 className="text-sm font-medium text-zinc-700">{`${termoLocais} vinculados`}</h3>
          </CardHeader>
          <CardBody className="flex flex-col gap-2">
            {vinculos.nucleos.length === 0 ? (
              <p className="text-sm text-zinc-500">{`Nenhum ${termoLocal.toLowerCase()} vinculado.`}</p>
            ) : (
              vinculos.nucleos.map((n) => (
                <Link
                  key={n.id}
                  href={`/nucleos/${n.id}`}
                  className="flex items-center justify-between rounded-lg border border-zinc-100 px-3 py-2 text-sm hover:border-sky-200 hover:bg-sky-50/40 transition-colors"
                >
                  <span className="font-medium text-zinc-800">{n.nome}</span>
                  {(n.cidade || n.estado) && (
                    <span className="text-xs text-zinc-500">
                      {[n.cidade, n.estado].filter(Boolean).join(" / ")}
                    </span>
                  )}
                </Link>
              ))
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <h3 className="text-sm font-medium text-zinc-700">{`${termoTurmas} vinculadas`}</h3>
          </CardHeader>
          <CardBody className="flex flex-col gap-2">
            {vinculos.turmas.length === 0 ? (
              <p className="text-sm text-zinc-500">{`Nenhuma ${termoTurma.toLowerCase()} vinculada.`}</p>
            ) : (
              vinculos.turmas.map((turmaItem) => (
                <Link
                  key={turmaItem.id}
                  href={`/turmas/${turmaItem.id}`}
                  className="flex items-center justify-between rounded-lg border border-zinc-100 px-3 py-2 text-sm hover:border-sky-200 hover:bg-sky-50/40 transition-colors"
                >
                  <div>
                    <span className="font-medium text-zinc-800">{turmaItem.nome}</span>
                    {turmaItem.nucleoNome && (
                      <span className="ml-2 text-xs text-zinc-500">({turmaItem.nucleoNome})</span>
                    )}
                  </div>
                  <span className="text-xs text-zinc-500 tabular-nums">
                    {turmaItem.vagasTotais} vagas
                  </span>
                </Link>
              ))
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <h3 className="text-sm font-medium text-zinc-700">Vocabulário da Atividade</h3>
        </CardHeader>
        <CardBody className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/50 p-3">
            <span className="text-xs text-zinc-400 block font-medium">Agrupamento [Grupo]:</span>
            <span className="text-sm font-bold text-zinc-900 mt-0.5 block">{a.termoGrupo || "Turma"}</span>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/50 p-3">
            <span className="text-xs text-zinc-400 block font-medium">Encontro [Sessão]:</span>
            <span className="text-sm font-bold text-zinc-900 mt-0.5 block">{a.termoSessao || "Treino"}</span>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/50 p-3">
            <span className="text-xs text-zinc-400 block font-medium">Condutor [Responsável]:</span>
            <span className="text-sm font-bold text-zinc-900 mt-0.5 block">{a.termoResponsavel || "Professor"}</span>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/50 p-3">
            <span className="text-xs text-zinc-400 block font-medium">Praticante [Participante]:</span>
            <span className="text-sm font-bold text-zinc-900 mt-0.5 block">{a.termoParticipante || "Aluno"}</span>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <h3 className="text-sm font-medium text-zinc-700">Perguntas personalizadas</h3>
        </CardHeader>
        <CardBody className="flex flex-col gap-2">
          {a.perguntas.length === 0 && <p className="text-sm text-zinc-500">Nenhuma pergunta cadastrada.</p>}
          {a.perguntas.map((p) => (
            <div key={p.id} className="flex items-center justify-between rounded-lg border border-zinc-100 px-4 py-2 text-sm">
              <span className="text-zinc-700">{p.pergunta}</span>
              <Badge tone={p.disponivelInscricao ? "green" : "zinc"}>
                {p.disponivelInscricao ? "Ativa" : "Inativa"}
              </Badge>
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}
