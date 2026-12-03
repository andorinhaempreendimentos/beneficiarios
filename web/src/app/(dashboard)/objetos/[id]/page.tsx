import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Card, CardBody, CardHeader, LinkButton, PageHeader } from "@/components/ui";
import { objetosApi, organizacoesApi } from "@/lib/api/services";
import { statusObjetoLabel, statusObjetoTone } from "@/lib/status";
import { formatarData } from "@/lib/utils";
import type { StatusObjeto } from "@/lib/types";

const MODALIDADE_LABELS: Record<string, string> = {
  termo_colaboracao: "Termo de Colaboração (Iniciativa Pública)",
  termo_fomento: "Termo de Fomento (Iniciativa da OSC)",
  acordo_cooperacao: "Acordo de Cooperação (Sem repasse financeiro)",
};

export default async function DetalhesObjetoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [o, orgsRes] = await Promise.all([
    objetosApi.get(id).catch(() => null),
    organizacoesApi.list({ limit: 100 }).catch(() => ({ data: [] })),
  ]);
  if (!o) notFound();

  const tone = statusObjetoTone[o.status as StatusObjeto] ?? "zinc";
  const label = statusObjetoLabel[o.status as StatusObjeto] ?? o.status;
  const modalidadeLabel = o.modalidadeParceria
    ? (MODALIDADE_LABELS[o.modalidadeParceria] ?? o.modalidadeParceria)
    : undefined;

  const orgsMap = new Map<string, { id: string; nome: string; cnpj?: string }>();
  if (o.organizacao) {
    orgsMap.set(o.organizacao.id, {
      id: o.organizacao.id,
      nome: o.organizacao.nome,
      cnpj: o.organizacao.cnpj,
    });
  }
  for (const org of orgsRes.data) {
    if (org.objetoId === o.id && !orgsMap.has(org.id)) {
      orgsMap.set(org.id, { id: org.id, nome: org.nome, cnpj: org.cnpj });
    }
  }
  const organizacoesVinculadas = Array.from(orgsMap.values());

  const temDadosBancarios = Boolean(
    o.contaBancariaBanco || o.contaBancariaAgencia || o.contaBancariaConta
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={o.nome}
        description={`Cadastrado em ${formatarData(o.criadoEm)}`}
        actions={
          <div className="flex items-center gap-2">
            <LinkButton href="/objetos" variant="outline">Voltar</LinkButton>
            <LinkButton href={`/objetos/${o.id}/editar`} variant="outline">Editar</LinkButton>
          </div>
        }
      />

      <Card>
        <CardHeader>
          <h3 className="text-sm font-medium text-zinc-700">Informações gerais</h3>
        </CardHeader>
        <CardBody className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <p className="text-zinc-500">Status</p>
            <Badge tone={tone}>{label}</Badge>
          </div>
          <div>
            <p className="text-zinc-500">Tipo de duração</p>
            <p className="text-zinc-800">{o.tipoDuracao === "pontual" ? "Evento Pontual" : "Evento de Período"}</p>
          </div>
          {modalidadeLabel && (
            <div>
              <p className="text-zinc-500">Modalidade da Parceria</p>
              <p className="text-zinc-800">{modalidadeLabel}</p>
            </div>
          )}
          {o.tipoDuracao === "pontual" && o.dataEvento && (
            <div>
              <p className="text-zinc-500">Data do evento</p>
              <p className="text-zinc-800">{formatarData(o.dataEvento)}</p>
            </div>
          )}
          {o.tipoDuracao === "periodo" && (
            <>
              <div>
                <p className="text-zinc-500">Início</p>
                <p className="text-zinc-800">{formatarData(o.dataInicio ?? "")}</p>
              </div>
              <div>
                <p className="text-zinc-500">Término</p>
                <p className="text-zinc-800">{formatarData(o.dataTermino ?? "")}</p>
              </div>
            </>
          )}
          {o.termoDeFomento && (
            <div>
              <p className="text-zinc-500">Termo de Fomento / Instrumento</p>
              <p className="text-zinc-800">{o.termoDeFomento}</p>
            </div>
          )}
          {o.codigoObjeto && (
            <div>
              <p className="text-zinc-500">Código do Objeto</p>
              <p className="text-zinc-800">{o.codigoObjeto}</p>
            </div>
          )}
          {o.codigoPrograma && (
            <div>
              <p className="text-zinc-500">Código do Programa</p>
              <p className="text-zinc-800">{o.codigoPrograma}</p>
            </div>
          )}
          {o.nomePrograma && (
            <div>
              <p className="text-zinc-500">Nome do Programa</p>
              <p className="text-zinc-800">{o.nomePrograma}</p>
            </div>
          )}
          {o.numeroProcessoAdm && (
            <div>
              <p className="text-zinc-500">Nº do Processo Administrativo</p>
              <p className="text-zinc-800">{o.numeroProcessoAdm}</p>
            </div>
          )}
          {o.editalNumero && (
            <div>
              <p className="text-zinc-500">Nº do Edital</p>
              <p className="text-zinc-800">{o.editalNumero}</p>
            </div>
          )}
        </CardBody>
      </Card>

      {(organizacoesVinculadas.length > 0 || o.concedente || temDadosBancarios) && (
        <Card>
          <CardHeader>
            <h3 className="text-sm font-medium text-zinc-700">Parceria, Entidades e Dados Bancários</h3>
          </CardHeader>
          <CardBody className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {organizacoesVinculadas.length > 0 && (
              <div>
                <p className="text-zinc-500">Organização Executora</p>
                <div className="flex flex-col gap-1 mt-0.5">
                  {organizacoesVinculadas.map((org) => (
                    <Link
                      key={org.id}
                      href={`/organizacoes/${org.id}`}
                      className="font-medium text-sky-600 hover:underline"
                    >
                      {org.nome}
                      {org.cnpj ? ` (${org.cnpj})` : ""}
                    </Link>
                  ))}
                </div>
              </div>
            )}
            {o.concedente && (
              <div>
                <p className="text-zinc-500">Órgão Concedente</p>
                <p className="font-medium text-zinc-800 mt-0.5">{o.concedente.nome}</p>
                {(o.concedente.esfera || o.concedente.cidade || o.concedente.estado) && (
                  <p className="text-xs text-zinc-500">
                    {[
                      o.concedente.esfera ? o.concedente.esfera.toUpperCase() : null,
                      o.concedente.cidade && o.concedente.estado
                        ? `${o.concedente.cidade}/${o.concedente.estado}`
                        : o.concedente.cidade || o.concedente.estado || null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
                {o.concedente.responsavelNome && (
                  <p className="text-xs text-zinc-500">
                    Resp.: {o.concedente.responsavelNome}
                    {o.concedente.responsavelCargo ? ` (${o.concedente.responsavelCargo})` : ""}
                  </p>
                )}
              </div>
            )}
            {temDadosBancarios && (
              <div>
                <p className="text-zinc-500">Conta Bancária Exclusiva</p>
                <p className="text-zinc-800 mt-0.5">
                  {o.contaBancariaBanco || "Banco não informado"}
                </p>
                <p className="text-xs text-zinc-500">
                  {[
                    o.contaBancariaAgencia ? `Ag.: ${o.contaBancariaAgencia}` : null,
                    o.contaBancariaConta ? `Conta: ${o.contaBancariaConta}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {o.descricao && (
        <Card>
          <CardHeader>
            <h3 className="text-sm font-medium text-zinc-700">Descrição</h3>
          </CardHeader>
          <CardBody>
            <p className="text-sm text-zinc-700">{o.descricao}</p>
          </CardBody>
        </Card>
      )}

      {/* Metas Pactuadas */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <h3 className="text-sm font-medium text-zinc-700">Metas Pactuadas no Plano de Trabalho</h3>
          <span className="text-xs text-zinc-500">{o.metas?.length ?? 0} meta(s) pactuada(s)</span>
        </CardHeader>
        <CardBody className="p-0">
          {o.metas && o.metas.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-zinc-50 text-xs font-semibold uppercase text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5">Dimensão / Entidade</th>
                    <th className="px-4 py-2.5">Indicador / Descrição</th>
                    <th className="px-4 py-2.5">Unidade de Medida</th>
                    <th className="px-4 py-2.5 text-right">Meta Prevista</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {o.metas.map((m) => (
                    <tr key={m.id} className="hover:bg-zinc-50/50">
                      <td className="px-4 py-2.5 text-xs font-medium text-zinc-600">
                        {m.entidadeId === "participantes" ? "Beneficiários / Alunos" :
                         m.entidadeId === "locais" ? "Locais / Núcleos / Polos" :
                         m.entidadeId === "sessoes" ? "Sessões / Aulas / Treinos" :
                         m.entidadeId === "turmas" ? "Turmas / Grupos Formados" :
                         m.entidadeId === "frequencia" ? "Frequência e Assiduidade" :
                         m.entidadeId === "vulnerabilidade" ? "Perfil Social / Vulnerabilidade" :
                         m.entidadeId === "eventos" ? "Eventos / Ações Coletivas" :
                         m.entidadeId === "reunioes" ? "Reuniões com Famílias" :
                         m.entidadeId}
                      </td>
                      <td className="px-4 py-2.5 text-sm text-zinc-800 font-medium">
                        {m.titulo}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-zinc-500">
                        {m.unidade}
                      </td>
                      <td className="px-4 py-2.5 text-sm font-semibold text-zinc-900 text-right">
                        {m.valorEsperado.toLocaleString("pt-BR")}
                        {m.unidade.includes("%") && !String(m.valorEsperado).includes("%") ? "%" : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-4 text-xs text-zinc-500">
              Nenhuma meta pactuada cadastrada para este objeto.
            </div>
          )}
        </CardBody>
      </Card>

      {/* Cargos e Equipe Prevista */}
      {o.cargosPrevistos && o.cargosPrevistos.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <h3 className="text-sm font-medium text-zinc-700">Equipe e Cargos Previstos</h3>
            <span className="text-xs text-zinc-500">{o.cargosPrevistos.length} cargo(s)</span>
          </CardHeader>
          <CardBody className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-zinc-50 text-xs font-semibold uppercase text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5">Função / Cargo</th>
                    <th className="px-4 py-2.5 text-center">Vagas</th>
                    <th className="px-4 py-2.5">Remuneração Mensal</th>
                    <th className="px-4 py-2.5">Carga Horária</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {o.cargosPrevistos.map((c) => (
                    <tr key={c.id} className="hover:bg-zinc-50/50">
                      <td className="px-4 py-2.5 text-sm font-medium text-zinc-800">{c.cargoNome}</td>
                      <td className="px-4 py-2.5 text-xs text-center font-semibold text-zinc-700">{c.quantidadePrevista}</td>
                      <td className="px-4 py-2.5 text-xs text-zinc-600">
                        {c.remuneracaoMensal ? `R$ ${c.remuneracaoMensal.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}` : "—"}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-zinc-500">{c.cargaHorariaSemanal ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
