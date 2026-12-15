"use client";

import Link from "next/link";
import {
  Building2,
  Calendar,
  ChevronRight,
  Dumbbell,
  FileText,
  GraduationCap,
  MapPin,
  Phone,
  Shield,
  Users,
} from "lucide-react";
import { Badge, Card, CardBody, CardHeader, LinkButton, PageHeader } from "@/components/ui";
import { useAuth } from "@/components/providers/AuthProvider";
import { useDicionario } from "@/components/providers/DictionaryProvider";
import type { BeneficiarioApi, InscricaoApi } from "@/lib/api/services";
import {
  normalizarStatusBeneficiario,
  normalizarTipoMatricula,
  statusBeneficiarioLabel,
  statusBeneficiarioTone,
  statusInscricaoLabel,
  statusInscricaoTone,
  tipoMatriculaLabel,
  tipoMatriculaTone,
} from "@/lib/status";
import type { StatusInscricao } from "@/lib/types";
import { formatarData, formatarIdadeSegura } from "@/lib/utils";

interface DetalhesBeneficiarioViewProps {
  beneficiario: BeneficiarioApi;
  nucleoNomeFinal: string;
  turmasDiretas: NonNullable<BeneficiarioApi["turmasInfo"]>;
  inscricoes: InscricaoApi[];
  podeEditar: boolean;
  erroInscricoes?: string | null;
}

function formatarEndereco(b: BeneficiarioApi): string {
  const linhaRua = [b.logradouro, b.numero, b.complemento].filter(Boolean).join(", ");
  const cidadeUf = [b.cidade, b.estado].filter(Boolean).join("/");
  const partes = [linhaRua, b.bairro, cidadeUf, b.cep ? `CEP ${b.cep}` : ""].filter(Boolean);
  return partes.length > 0 ? partes.join(" — ") : "Endereço não informado";
}

function CampoInfo({ label, valor }: { label: string; valor?: string | number | null }) {
  const texto = valor !== undefined && valor !== null && String(valor).trim() !== "" ? String(valor) : "Não informado";
  return (
    <div className="rounded-xl border border-zinc-100 bg-zinc-50/80 p-2.5">
      <span className="text-[10px] text-zinc-400 uppercase font-bold tracking-wider block">
        {label}
      </span>
      <span className="mt-0.5 block font-medium text-xs text-zinc-800">{texto}</span>
    </div>
  );
}

export function DetalhesBeneficiarioView({
  beneficiario: b,
  nucleoNomeFinal,
  turmasDiretas,
  inscricoes,
  podeEditar,
  erroInscricoes = null,
}: DetalhesBeneficiarioViewProps) {
  const { user, loading: authLoading } = useAuth();
  const { t } = useDicionario();

  const canEdit = Boolean(podeEditar && !authLoading && !user?.isCoordenador);

  const termoBeneficiario = t("beneficiario", "Beneficiário");
  const termoTurma = t("turma", "Turma");
  const termoTurmas = t("turma", "Turmas", true);
  const termoLocal = t("local", "Núcleo");

  const statusNorm = normalizarStatusBeneficiario(b.status);
  const tone = statusBeneficiarioTone[statusNorm];
  const tipoMatNorm = normalizarTipoMatricula(b.tipoMatricula);
  const idadeTexto = formatarIdadeSegura(b.dataNascimento, "");
  const dataNascTexto = formatarData(b.dataNascimento);
  const rgCompleto = [
    b.rg,
    [b.orgaoExpedidor, b.ufExpedidor].filter(Boolean).join("/"),
  ]
    .filter(Boolean)
    .join(" — ");

  const temAlgumaTurma = turmasDiretas.length > 0 || inscricoes.length > 0;

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title={b.nomeCompleto}
        description={`Matrícula ${b.matricula || b.id.substring(0, 8)}`}
        actions={
          <div className="flex items-center gap-2">
            <LinkButton href="/beneficiarios" variant="outline">
              Voltar
            </LinkButton>
            {canEdit && (
              <LinkButton href={`/beneficiarios/${b.id}/editar`} variant="primary">
                {`Editar ${termoBeneficiario}`}
              </LinkButton>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2 shadow-xs">
          <CardHeader className="flex items-center justify-between border-b border-zinc-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-sky-100 text-sky-700 font-bold text-lg shrink-0">
                {b.nomeCompleto.charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="font-bold text-zinc-900 text-base">{b.nomeCompleto}</p>
                {b.nomeSocial && (
                  <p className="text-xs text-zinc-500">Nome social: {b.nomeSocial}</p>
                )}
                <p className="text-xs text-zinc-500 flex items-center gap-1.5 mt-0.5">
                  <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                  <span>
                    {[idadeTexto, dataNascTexto ? `(${dataNascTexto})` : ""].filter(Boolean).join(" ") ||
                      "Nascimento não informado"}
                  </span>
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={tipoMatriculaTone[tipoMatNorm]}>{tipoMatriculaLabel[tipoMatNorm]}</Badge>
              <Badge tone={tone}>{statusBeneficiarioLabel[statusNorm]}</Badge>
            </div>
          </CardHeader>

          <CardBody className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3 pt-4">
            <div className="flex items-center gap-2.5 text-zinc-700 bg-zinc-50/80 p-2.5 rounded-xl border border-zinc-100">
              <Phone className="h-4 w-4 text-sky-600 shrink-0" />
              <div>
                <span className="text-[10px] text-zinc-400 uppercase font-bold tracking-wider block">
                  Celular
                </span>
                <span className="font-medium text-xs">{b.celular || "Não informado"}</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 text-zinc-700 bg-zinc-50/80 p-2.5 rounded-xl border border-zinc-100">
              <Shield className="h-4 w-4 text-sky-600 shrink-0" />
              <div>
                <span className="text-[10px] text-zinc-400 uppercase font-bold tracking-wider block">
                  CPF
                </span>
                <span className="font-medium text-xs">{b.cpf || "Não informado"}</span>
              </div>
            </div>

            <CampoInfo label="RG" valor={rgCompleto} />
            <CampoInfo label="NIS" valor={b.numeroNis} />
            <CampoInfo label="Sexo" valor={b.sexo} />
            <CampoInfo label="Raça / Cor" valor={b.raca} />
            <CampoInfo label="E-mail" valor={b.email} />
            <CampoInfo label="Telefone residencial" valor={b.telefoneResidencial} />
            <CampoInfo
              label="PCD"
              valor={b.pcd ? (b.tipoPcd ? `Sim (${b.tipoPcd})` : "Sim") : "Não"}
            />

            <div className="flex items-start gap-2.5 text-zinc-700 bg-zinc-50/80 p-2.5 rounded-xl border border-zinc-100 sm:col-span-2 lg:col-span-3">
              <MapPin className="h-4 w-4 text-sky-600 shrink-0 mt-0.5" />
              <div>
                <span className="text-[10px] text-zinc-400 uppercase font-bold tracking-wider block">
                  Endereço
                </span>
                <span className="font-medium text-xs">{formatarEndereco(b)}</span>
              </div>
            </div>
          </CardBody>
        </Card>

        <Card className="shadow-xs flex flex-col justify-between">
          <CardHeader className="border-b border-zinc-100 pb-3">
            <h3 className="text-sm font-bold text-zinc-800 flex items-center gap-2">
              <Building2 className="h-4 w-4 text-violet-600" />
              <span>{termoLocal}</span>
            </h3>
          </CardHeader>
          <CardBody className="py-4 space-y-3">
            <div className="rounded-xl bg-violet-50/60 p-4 border border-violet-100 text-center">
              <span className="rounded-md bg-violet-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-violet-800 inline-block mb-1">
                {`${termoLocal} Atual`}
              </span>
              {b.nucleoId ? (
                <Link
                  href={`/nucleos/${b.nucleoId}`}
                  className="block font-bold text-violet-950 text-base hover:text-sky-700 hover:underline"
                >
                  {nucleoNomeFinal}
                </Link>
              ) : (
                <p className="font-bold text-violet-950 text-base">{nucleoNomeFinal}</p>
              )}
            </div>
            <CampoInfo label="Data de cadastro" valor={formatarData(b.dataCadastro || b.criadoEm)} />
            <CampoInfo label="Código do atleta" valor={b.codigoAtleta} />
          </CardBody>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="shadow-xs">
          <CardHeader className="border-b border-zinc-100 pb-3">
            <h3 className="text-sm font-bold text-zinc-800 flex items-center gap-2">
              <Users className="h-4 w-4 text-sky-600" />
              <span>Responsável e Família</span>
            </h3>
          </CardHeader>
          <CardBody className="grid grid-cols-1 gap-3 pt-4 sm:grid-cols-2">
            <CampoInfo label="Responsável" valor={b.nomeResponsavel} />
            <CampoInfo label="CPF do responsável" valor={b.cpfResponsavel} />
            <CampoInfo label="RG do responsável" valor={b.rgResponsavel} />
            <CampoInfo label="Celular do responsável" valor={b.celularResponsavel} />
            <CampoInfo label="E-mail do responsável" valor={b.emailResponsavel} />
            <CampoInfo label="Mora com" valor={b.moraCom} />
            <CampoInfo label="Nome da mãe" valor={b.nomeMae} />
            <CampoInfo label="Nome do pai" valor={b.nomePai} />
            <CampoInfo label="Pessoas em casa" valor={b.pessoasEmCasa} />
            <CampoInfo label="Situação de moradia" valor={b.situacaoMoradia} />
            <CampoInfo label="Benefício socioassistencial" valor={b.beneficioSocioassistencial} />
            <CampoInfo label="Nível escolaridade" valor={b.nivelEscolaridade} />
          </CardBody>
        </Card>

        <Card className="shadow-xs">
          <CardHeader className="border-b border-zinc-100 pb-3">
            <h3 className="text-sm font-bold text-zinc-800 flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-emerald-600" />
              <span>Escolaridade, Uniforme e Saúde</span>
            </h3>
          </CardHeader>
          <CardBody className="grid grid-cols-1 gap-3 pt-4 sm:grid-cols-2">
            <CampoInfo label="Rede de ensino" valor={b.redeEnsino} />
            <CampoInfo label="Escola" valor={b.nomeEscola} />
            <CampoInfo label="Turno escolar" valor={b.turnoEscolar} />
            <CampoInfo label="Segmento / Série / Turma" valor={[b.segmentoEscolar, b.serie, b.turmaEscolar].filter(Boolean).join(" · ")} />
            <CampoInfo label="Tamanho do uniforme" valor={b.tamanhoUniforme} />
            <CampoInfo label="Uniforme entregue" valor={b.uniformeEntregue ? "Sim" : "Não"} />
            <CampoInfo label="Ocupação atual" valor={b.ocupacaoAtual} />
            <CampoInfo label="Comorbidades" valor={b.comorbidades} />
            <div className="sm:col-span-2">
              <CampoInfo label="Razões da inscrição" valor={b.razoesInscricao} />
            </div>
            <div className="sm:col-span-2">
              <CampoInfo label="Observações" valor={b.observacoes} />
            </div>
          </CardBody>
        </Card>
      </div>

      <Card className="shadow-xs">
        <CardHeader className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <h3 className="text-sm font-bold text-zinc-800 flex items-center gap-2">
            <Dumbbell className="h-4 w-4 text-sky-600" />
            <span>{`${termoTurmas} e Inscrições`}</span>
          </h3>
          <span className="text-xs font-semibold text-zinc-400">
            {turmasDiretas.length + inscricoes.length} vínculo(s)
          </span>
        </CardHeader>

        <CardBody className="flex flex-col gap-3 pt-4">
          {erroInscricoes && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 flex items-center gap-2">
              <FileText className="h-4 w-4 shrink-0" />
              <span>Aviso ao carregar inscrições: {erroInscricoes}</span>
            </div>
          )}

          {!temAlgumaTurma && (
            <div className="rounded-xl border border-dashed border-zinc-200 p-6 text-center text-sm text-zinc-400">
              {`Nenhuma ${termoTurma.toLowerCase()} atribuída a este ${termoBeneficiario.toLowerCase()} no momento.`}
            </div>
          )}

          {turmasDiretas.map((turmaVinculo, idx) => (
            <div
              key={`direta-${turmaVinculo.turmaId ?? idx}`}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-sky-100 bg-sky-50/30 p-3.5 transition-all hover:border-sky-200"
            >
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2 flex-wrap">
                  {turmaVinculo.nucleoNome && (
                    <span className="rounded-md bg-violet-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-violet-800">
                      {turmaVinculo.nucleoNome}
                    </span>
                  )}
                  {turmaVinculo.atividadeNome && (
                    <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                      {turmaVinculo.atividadeNome}
                    </span>
                  )}
                </div>
                <p className="font-bold text-zinc-900 text-sm">
                  {turmaVinculo.turmaNome || termoTurma}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Badge tone="sky">Matriculado (Ativo)</Badge>
                {turmaVinculo.turmaId && (
                  <Link
                    href={`/turmas/${turmaVinculo.turmaId}`}
                    className="flex items-center gap-1 text-xs font-semibold text-sky-600 hover:text-sky-700 hover:underline"
                  >
                    <span>{`Ver ${termoTurma.toLowerCase()}`}</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            </div>
          ))}

          {inscricoes.map((ins) => (
            <div
              key={`inscricao-${ins.id}`}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-3.5 transition-all hover:border-zinc-300"
            >
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                    Inscrição
                  </span>
                  {ins.turma?.atividade?.nome && (
                    <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                      {ins.turma.atividade.nome}
                    </span>
                  )}
                </div>
                <p className="font-bold text-zinc-900 text-sm">
                  {ins.turma?.nome ?? (ins.turmaId ? `Turma (${ins.turmaId.slice(0, 8)})` : "Sem turma definida")}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Badge tone={statusInscricaoTone[ins.status as StatusInscricao] ?? "zinc"}>
                  {statusInscricaoLabel[ins.status as StatusInscricao] ?? ins.status}
                </Badge>
                {ins.turmaId && (
                  <Link
                    href={`/turmas/${ins.turmaId}/inscricoes`}
                    className="flex items-center gap-1 text-xs font-semibold text-sky-600 hover:text-sky-700 hover:underline"
                  >
                    <span>Ver inscrições</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}
