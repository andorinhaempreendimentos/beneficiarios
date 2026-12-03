import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Card, CardBody, CardHeader, LinkButton, PageHeader } from "@/components/ui";
import { organizacoesApi, objetosApi } from "@/lib/api/services";
import {
  statusObjetoLabel,
  statusObjetoTone,
  statusOrganizacaoLabel,
  statusOrganizacaoTone,
} from "@/lib/status";
import { formatarData, formatarTelefone } from "@/lib/utils";
import type { StatusObjeto, StatusOrganizacao } from "@/lib/types";

export default async function DetalhesOrganizacaoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const o = await organizacoesApi.get(id).catch(() => null);
  if (!o) notFound();

  const objeto =
    (!o.objetosVinculados || o.objetosVinculados.length === 0) && o.objetoId
      ? await objetosApi.get(o.objetoId).catch(() => null)
      : null;

  const tone = statusOrganizacaoTone[o.status as StatusOrganizacao] ?? "zinc";
  const label = statusOrganizacaoLabel[o.status as StatusOrganizacao] ?? o.status;

  const listaObjetos =
    o.objetosVinculados && o.objetosVinculados.length > 0
      ? o.objetosVinculados
      : objeto
      ? [{ id: objeto.id, nome: objeto.nome, termoDeFomento: objeto.termoDeFomento, status: objeto.status }]
      : [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={o.nome}
        description={`Cadastrada em ${formatarData(o.criadoEm)}`}
        actions={
          <div className="flex items-center gap-2">
            <LinkButton href="/organizacoes" variant="outline">Voltar</LinkButton>
            <LinkButton href={`/organizacoes/${o.id}/editar`} variant="outline">Editar</LinkButton>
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
            <p className="text-zinc-500">Tipo</p>
            <p className="text-zinc-800">{o.tipo}</p>
          </div>
          {o.cnpj && (
            <div>
              <p className="text-zinc-500">CNPJ</p>
              <p className="text-zinc-800">{o.cnpj}</p>
            </div>
          )}
          {o.nomeResponsavel && (
            <div>
              <p className="text-zinc-500">Responsável</p>
              <p className="text-zinc-800">{o.nomeResponsavel}</p>
            </div>
          )}
          {o.telefone && (
            <div>
              <p className="text-zinc-500">Telefone</p>
              <p className="text-zinc-800">{formatarTelefone(o.telefone)}</p>
            </div>
          )}
          {o.email && (
            <div>
              <p className="text-zinc-500">Email</p>
              <p className="text-zinc-800">{o.email}</p>
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <h3 className="text-sm font-medium text-zinc-700">Parcerias / Objetos Vinculados</h3>
        </CardHeader>
        <CardBody>
          {listaObjetos.length > 0 ? (
            <div className="divide-y divide-zinc-200">
              {listaObjetos.map((ob) => {
                const objTone = statusObjetoTone[ob.status as StatusObjeto] ?? "zinc";
                const objLabel = statusObjetoLabel[ob.status as StatusObjeto] ?? ob.status;
                return (
                  <div key={ob.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <Link href={`/objetos/${ob.id}`} className="font-medium text-sky-600 hover:underline">
                        {ob.nome}
                      </Link>
                      {ob.termoDeFomento && (
                        <p className="text-xs text-zinc-500">{ob.termoDeFomento}</p>
                      )}
                    </div>
                    <Badge tone={objTone}>{objLabel}</Badge>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-zinc-500">Nenhum objeto vinculado a esta organização.</p>
          )}
        </CardBody>
      </Card>

      {(o.endereco || o.cidade) && (
        <Card>
          <CardHeader>
            <h3 className="text-sm font-medium text-zinc-700">Endereço</h3>
          </CardHeader>
          <CardBody className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {o.endereco && (
              <div>
                <p className="text-zinc-500">Logradouro</p>
                <p className="text-zinc-800">{o.endereco}</p>
              </div>
            )}
            {o.cep && (
              <div>
                <p className="text-zinc-500">CEP</p>
                <p className="text-zinc-800">{o.cep}</p>
              </div>
            )}
            {o.cidade && (
              <div>
                <p className="text-zinc-500">Cidade</p>
                <p className="text-zinc-800">{o.cidade}</p>
              </div>
            )}
            {o.estado && (
              <div>
                <p className="text-zinc-500">Estado</p>
                <p className="text-zinc-800">{o.estado}</p>
              </div>
            )}
          </CardBody>
        </Card>
      )}
    </div>
  );
}
