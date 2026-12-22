import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAllInBatches } from "@/lib/supabase/fetchBatches";
import {
  calcIdade,
  getAuthenticatedContext,
  normalizePhoneCompare,
  normalizePhoneDigits,
} from "@/lib/coexy/auth";
import type {
  FiltrosPublicoPesquisa,
  OpcoesFiltrosPublico,
  PublicoPesquisaItem,
  TipoDestinatarioPesquisa,
} from "@/lib/coexy/types";

const LOG_RANK: Record<string, number> = {
  pendente: 0,
  erro: 1,
  enviado: 2,
  entregue: 3,
  lido: 4,
};

export async function POST(req: Request) {
  try {
    const auth = await getAuthenticatedContext();
    if (!auth) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
    }
    if (!auth.isAdmin && !auth.isCoordenador) {
      return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const filtros: FiltrosPublicoPesquisa = body?.filtros || {};
    const limit = Math.min(Math.max(Number(body?.limit || 100), 1), 5000);
    const offset = Math.max(Number(body?.offset || 0), 0);
    const incluirOpcoes = Boolean(body?.incluirOpcoes);

    const tiposSelecionados: TipoDestinatarioPesquisa[] =
      Array.isArray(filtros.tipos) && filtros.tipos.length > 0
        ? filtros.tipos
        : ["beneficiario"];

    const sb = createAdminClient() as any;

    // 1. Catálogos estruturais nativos
    const [
      { data: objetos },
      { data: regioes },
      { data: nucleos },
      { data: grupos },
      { data: atividades },
      { data: funcoes },
      { data: coordLinks },
      { data: janelas },
    ] = await Promise.all([
      sb.from("objetos").select("id, nome, organizacao_id").is("deleted_at", null),
      sb.from("regioes").select("id, nome, objeto_id").is("deleted_at", null),
      sb
        .from("nucleos")
        .select("id, identificacao, regiao_id, organizacao_id, cidade, estado, bairro")
        .is("deleted_at", null),
      sb
        .from("grupos")
        .select("id, nome, nucleo_id, atividade_id, faixa_etaria_id")
        .is("deleted_at", null),
      sb.from("atividades").select("id, nome").is("deleted_at", null),
      sb.from("funcoes").select("id, nome").is("deleted_at", null),
      sb.from("coordenador_nucleos").select("coordenador_id, nucleo_id").eq("ativo", true),
      sb.from("whatsapp_contatos_janela").select("telefone, janela_aberta_ate"),
    ]);

    const objMap = new Map<string, any>((objetos || []).map((o: any) => [o.id, o]));
    const regMap = new Map<string, any>((regioes || []).map((r: any) => [r.id, r]));
    const nucMap = new Map<string, any>((nucleos || []).map((n: any) => [n.id, n]));
    const grpMap = new Map<string, any>((grupos || []).map((g: any) => [g.id, g]));
    const atvMap = new Map<string, any>((atividades || []).map((a: any) => [a.id, a]));
    const funcMap = new Map<string, any>((funcoes || []).map((f: any) => [f.id, f]));

    const objByOrgId = new Map<string, any>();
    (objetos || []).forEach((o: any) => {
      if (o.organizacao_id && !objByOrgId.has(o.organizacao_id)) {
        objByOrgId.set(o.organizacao_id, o);
      }
    });

    const resolveObjetoFromNucleo = (nucleoId?: string | null) => {
      if (!nucleoId) return null;
      const nuc = nucMap.get(nucleoId);
      if (!nuc) return null;
      if (nuc.regiao_id) {
        const reg = regMap.get(nuc.regiao_id);
        if (reg?.objeto_id) return objMap.get(reg.objeto_id) || null;
      }
      if (nuc.organizacao_id && objByOrgId.has(nuc.organizacao_id)) {
        return objByOrgId.get(nuc.organizacao_id) || null;
      }
      return null;
    };

    const coordNucleosMap = new Map<string, string[]>();
    (coordLinks || []).forEach((cl: any) => {
      const list = coordNucleosMap.get(cl.coordenador_id) || [];
      list.push(cl.nucleo_id);
      coordNucleosMap.set(cl.coordenador_id, list);
    });

    const nowMs = Date.now();
    const janelaMap = new Map<string, string>();
    (janelas || []).forEach((j: any) => {
      if (!j.telefone || !j.janela_aberta_ate) return;
      janelaMap.set(normalizePhoneDigits(j.telefone), j.janela_aberta_ate);
      janelaMap.set(normalizePhoneCompare(j.telefone), j.janela_aberta_ate);
    });

    // 2. Respostas e logs de WhatsApp da pesquisa (ou global se não especificada)
    let respQuery = sb
      .from("resposta")
      .select("id, pesquisa_id, beneficiario_id, funcionario_id, matricula, cpf, telefone, created_at")
      .order("created_at", { ascending: false });
    if (filtros.pesquisaId) {
      respQuery = respQuery.eq("pesquisa_id", filtros.pesquisaId);
    }

    let logQuery = sb
      .from("disparo_whatsapp_log")
      .select("id, beneficiario_id, funcionario_id, tipo_destinatario, telefone, status, entregue_em, lido_em, created_at")
      .order("created_at", { ascending: false });
    if (filtros.pesquisaId) {
      logQuery = logQuery.eq("pesquisa_id", filtros.pesquisaId);
    }

    const [{ data: respostas }, { data: logs }] = await Promise.all([respQuery, logQuery]);

    const respByBenefId = new Map<string, any>();
    const respByFuncId = new Map<string, any>();
    const respByMatricula = new Map<string, any>();
    const respByCpf = new Map<string, any>();
    (respostas || []).forEach((r: any) => {
      if (r.beneficiario_id && !respByBenefId.has(r.beneficiario_id)) {
        respByBenefId.set(r.beneficiario_id, r);
      }
      if (r.funcionario_id && !respByFuncId.has(r.funcionario_id)) {
        respByFuncId.set(r.funcionario_id, r);
      }
      if (r.matricula && !respByMatricula.has(r.matricula)) {
        respByMatricula.set(r.matricula, r);
      }
      if (r.cpf) {
        const cpfLimpo = String(r.cpf).replace(/\D/g, "");
        if (cpfLimpo && !respByCpf.has(cpfLimpo)) {
          respByCpf.set(cpfLimpo, r);
        }
      }
    });

    const logByKey = new Map<string, any>();
    const mergeLog = (key: string, log: any) => {
      const atual = logByKey.get(key);
      if (!atual) {
        logByKey.set(key, log);
        return;
      }
      const rAtual = LOG_RANK[atual.status] ?? 0;
      const rNovo = LOG_RANK[log.status] ?? 0;
      if (rNovo > rAtual) {
        logByKey.set(key, {
          ...log,
          created_at: atual.created_at || log.created_at,
        });
      }
    };
    (logs || []).forEach((l: any) => {
      if (l.beneficiario_id) mergeLog(`beneficiario:${l.beneficiario_id}`, l);
      if (l.funcionario_id) mergeLog(`func:${l.funcionario_id}`, l);
    });

    const items: PublicoPesquisaItem[] = [];
    const opcoesSets = {
      bairros: new Set<string>(),
      cidades: new Set<string>(),
      estados: new Set<string>(),
      escolaridades: new Set<string>(),
      racas: new Set<string>(),
      statusCadastros: new Set<string>(),
    };

    const allowedNucleos = auth.isCoordenador ? new Set(auth.nucleosAutorizados) : null;

    // 3. Carregar Beneficiários se selecionado
    if (tiposSelecionados.includes("beneficiario")) {
      const [beneficiarios, vinculosGrupo] = await Promise.all([
        fetchAllInBatches<any>(async (from, to) => {
          let q = sb
            .from("beneficiarios")
            .select(
              "id, matricula, nome_completo, cpf, celular, celular_responsavel, email, status, sexo, raca, pcd, data_nascimento, nivel_escolaridade, bairro, cidade, estado, nucleo_id"
            )
            .is("deleted_at", null)
            .order("nome_completo", { ascending: true })
            .range(from, to);
          if (allowedNucleos) {
            if (allowedNucleos.size === 0) return { data: [], error: null };
            q = q.in("nucleo_id", Array.from(allowedNucleos));
          }
          return q;
        }),
        fetchAllInBatches<any>((from, to) =>
          sb
            .from("beneficiario_grupos")
            .select("beneficiario_id, grupo_id, status")
            .is("deleted_at", null)
            .eq("status", "ativo")
            .range(from, to)
        ),
      ]);

      const gruposPorBenef = new Map<string, string[]>();
      vinculosGrupo.forEach((v: any) => {
        const list = gruposPorBenef.get(v.beneficiario_id) || [];
        list.push(v.grupo_id);
        gruposPorBenef.set(v.beneficiario_id, list);
      });

      beneficiarios.forEach((b: any) => {
        if (b.bairro) opcoesSets.bairros.add(b.bairro);
        if (b.cidade) opcoesSets.cidades.add(b.cidade);
        if (b.estado) opcoesSets.estados.add(b.estado);
        if (b.nivel_escolaridade) opcoesSets.escolaridades.add(b.nivel_escolaridade);
        if (b.raca) opcoesSets.racas.add(b.raca);
        if (b.status) opcoesSets.statusCadastros.add(b.status);

        const gIds = gruposPorBenef.get(b.id) || [];
        const gObjs = gIds.map((gid) => grpMap.get(gid)).filter(Boolean);
        const atvIds = Array.from(new Set(gObjs.map((g: any) => g.atividade_id).filter(Boolean)));
        const faixaIds = Array.from(
          new Set(gObjs.map((g: any) => g.faixa_etaria_id).filter(Boolean))
        );

        const nuc = b.nucleo_id ? nucMap.get(b.nucleo_id) : null;
        const reg = nuc?.regiao_id ? regMap.get(nuc.regiao_id) : null;
        const obj = resolveObjetoFromNucleo(b.nucleo_id);

        const cpfLimpo = String(b.cpf || "").replace(/\D/g, "");
        const resp =
          respByBenefId.get(b.id) ||
          (b.matricula ? respByMatricula.get(b.matricula) : null) ||
          (cpfLimpo ? respByCpf.get(cpfLimpo) : null) ||
          null;

        const telProprio = String(b.celular || "").replace(/\D/g, "");
        const telResp = String(b.celular_responsavel || "").replace(/\D/g, "");
        const telEscolhido = telProprio.length >= 10 ? b.celular : telResp.length >= 10 ? b.celular_responsavel : b.celular || b.celular_responsavel || null;
        const telOrigem: "proprio" | "responsavel" | null =
          telProprio.length >= 10 ? "proprio" : telResp.length >= 10 ? "responsavel" : null;

        const log = logByKey.get(`beneficiario:${b.id}`);
        const janelaAte = telEscolhido
          ? janelaMap.get(normalizePhoneDigits(telEscolhido)) ||
            janelaMap.get(normalizePhoneCompare(telEscolhido)) ||
            null
          : null;
        const janelaAberta = Boolean(janelaAte && new Date(janelaAte).getTime() > nowMs);

        items.push({
          id: b.id,
          chave: `beneficiario:${b.id}`,
          tipo: "beneficiario",
          nome: b.nome_completo,
          matricula: b.matricula,
          cpf: b.cpf,
          telefone: telEscolhido,
          telefoneOrigem: telOrigem,
          email: b.email,
          statusCadastro: b.status,
          sexo: b.sexo,
          raca: b.raca,
          pcd: b.pcd,
          idade: calcIdade(b.data_nascimento),
          escolaridade: b.nivel_escolaridade,
          bairro: b.bairro,
          cidade: b.cidade,
          estado: b.estado,
          objetoId: obj?.id || null,
          objetoNome: obj?.nome || null,
          regiaoId: reg?.id || null,
          regiaoNome: reg?.nome || null,
          nucleoId: b.nucleo_id || null,
          nucleoNome: nuc?.identificacao || null,
          grupoIds: gIds,
          grupoNomes: gObjs.map((g: any) => g.nome).filter(Boolean),
          atividadeIds: atvIds as string[],
          atividadeNomes: atvIds.map((aid) => atvMap.get(aid)?.nome).filter(Boolean),
          faixaEtariaIds: faixaIds as string[],
          funcaoId: null,
          funcaoNome: null,
          respondeu: Boolean(resp),
          respostaId: resp?.id || null,
          respostaData: resp?.created_at || null,
          jaNotificado: Boolean(log),
          notificadoEm: log?.created_at || null,
          statusWhatsapp: log?.status || "pendente",
          entregueEm: log?.entregue_em || null,
          lidoEm: log?.lido_em || null,
          janela24hAberta: janelaAberta,
          janela24hAte: janelaAte,
        });
      });
    }

    // 4. Carregar Funcionários e/ou Coordenadores se selecionados
    if (
      tiposSelecionados.includes("funcionario") ||
      tiposSelecionados.includes("coordenador")
    ) {
      const { data: funcs } = await sb
        .from("funcionarios")
        .select(
          "id, matricula, nome_completo, cpf, celular, email, status, data_nascimento, nucleo_id, funcao, funcao_id"
        )
        .is("deleted_at", null)
        .order("nome_completo", { ascending: true });

      (funcs || []).forEach((f: any) => {
        if (f.status) opcoesSets.statusCadastros.add(f.status);
        const nucleosCoord = coordNucleosMap.get(f.id) || [];
        const ehCoord = nucleosCoord.length > 0;
        const tipoItem: TipoDestinatarioPesquisa = ehCoord ? "coordenador" : "funcionario";

        if (!tiposSelecionados.includes(tipoItem)) return;

        if (allowedNucleos) {
          const temAcesso =
            (f.nucleo_id && allowedNucleos.has(f.nucleo_id)) ||
            nucleosCoord.some((nid) => allowedNucleos.has(nid));
          if (!temAcesso) return;
        }

        const nucPrincipalId = f.nucleo_id || nucleosCoord[0] || null;
        const nuc = nucPrincipalId ? nucMap.get(nucPrincipalId) : null;
        const reg = nuc?.regiao_id ? regMap.get(nuc.regiao_id) : null;
        const obj = resolveObjetoFromNucleo(nucPrincipalId);
        const fnObj = f.funcao_id ? funcMap.get(f.funcao_id) : null;

        const cpfLimpo = String(f.cpf || "").replace(/\D/g, "");
        const resp =
          respByFuncId.get(f.id) ||
          (f.matricula ? respByMatricula.get(f.matricula) : null) ||
          (cpfLimpo ? respByCpf.get(cpfLimpo) : null) ||
          null;
        const log = logByKey.get(`func:${f.id}`);
        const janelaAte = f.celular
          ? janelaMap.get(normalizePhoneDigits(f.celular)) ||
            janelaMap.get(normalizePhoneCompare(f.celular)) ||
            null
          : null;
        const janelaAberta = Boolean(janelaAte && new Date(janelaAte).getTime() > nowMs);

        items.push({
          id: f.id,
          chave: `${tipoItem}:${f.id}`,
          tipo: tipoItem,
          nome: f.nome_completo,
          matricula: f.matricula,
          cpf: f.cpf,
          telefone: f.celular,
          telefoneOrigem: f.celular ? "proprio" : null,
          email: f.email,
          statusCadastro: f.status,
          sexo: null,
          raca: null,
          pcd: null,
          idade: calcIdade(f.data_nascimento),
          escolaridade: null,
          bairro: nuc?.bairro || null,
          cidade: nuc?.cidade || null,
          estado: nuc?.estado || null,
          objetoId: obj?.id || null,
          objetoNome: obj?.nome || null,
          regiaoId: reg?.id || null,
          regiaoNome: reg?.nome || null,
          nucleoId: nucPrincipalId,
          nucleoNome:
            nucleosCoord.length > 1
              ? `${nuc?.identificacao || "Múltiplos"} (+${nucleosCoord.length - 1})`
              : nuc?.identificacao || null,
          grupoIds: [],
          grupoNomes: [],
          atividadeIds: [],
          atividadeNomes: [],
          faixaEtariaIds: [],
          funcaoId: f.funcao_id || null,
          funcaoNome: fnObj?.nome || f.funcao || null,
          respondeu: Boolean(resp),
          respostaId: resp?.id || null,
          respostaData: resp?.created_at || null,
          jaNotificado: Boolean(log),
          notificadoEm: log?.created_at || null,
          statusWhatsapp: log?.status || "pendente",
          entregueEm: log?.entregue_em || null,
          lidoEm: log?.lido_em || null,
          janela24hAberta: janelaAberta,
          janela24hAte: janelaAte,
        });
      });
    }

    // 5. Aplicar todos os filtros combinados
    const buscaLower = (filtros.busca || "").trim().toLowerCase();
    const buscaDigits = buscaLower.replace(/\D/g, "");
    const idadeMin = filtros.idadeMin !== undefined && filtros.idadeMin !== "" ? Number(filtros.idadeMin) : null;
    const idadeMax = filtros.idadeMax !== undefined && filtros.idadeMax !== "" ? Number(filtros.idadeMax) : null;

    const filtrados = items.filter((item) => {
      if (filtros.objetoId && item.objetoId !== filtros.objetoId) return false;
      if (filtros.regiaoId && item.regiaoId !== filtros.regiaoId) return false;
      if (filtros.nucleoId && item.nucleoId !== filtros.nucleoId) return false;
      if (filtros.atividadeId && !item.atividadeIds.includes(filtros.atividadeId)) return false;
      if (filtros.grupoId && !item.grupoIds.includes(filtros.grupoId)) return false;
      if (filtros.faixaEtariaId && !item.faixaEtariaIds.includes(filtros.faixaEtariaId)) return false;
      if (filtros.funcaoId && item.funcaoId !== filtros.funcaoId) return false;
      if (
        filtros.statusCadastro &&
        filtros.statusCadastro !== "todos" &&
        (item.statusCadastro || "").toLowerCase() !== filtros.statusCadastro.toLowerCase()
      ) {
        return false;
      }
      if (filtros.sexo && filtros.sexo !== "todos" && item.sexo !== filtros.sexo) return false;
      if (filtros.raca && filtros.raca !== "todos" && item.raca !== filtros.raca) return false;
      if (filtros.pcd === "sim" && item.pcd !== true) return false;
      if (filtros.pcd === "nao" && item.pcd === true) return false;
      if (
        filtros.escolaridade &&
        filtros.escolaridade !== "todos" &&
        item.escolaridade !== filtros.escolaridade
      ) {
        return false;
      }
      if (filtros.bairro && filtros.bairro !== "todos" && item.bairro !== filtros.bairro) return false;
      if (filtros.cidade && filtros.cidade !== "todos" && item.cidade !== filtros.cidade) return false;
      if (filtros.estado && filtros.estado !== "todos" && item.estado !== filtros.estado) return false;

      if (idadeMin !== null && !Number.isNaN(idadeMin)) {
        if (item.idade === null || item.idade === undefined || item.idade < idadeMin) return false;
      }
      if (idadeMax !== null && !Number.isNaN(idadeMax)) {
        if (item.idade === null || item.idade === undefined || item.idade > idadeMax) return false;
      }

      const telLimpo = String(item.telefone || "").replace(/\D/g, "");
      if (filtros.comTelefone === "sim" && telLimpo.length < 10) return false;
      if (filtros.comTelefone === "nao" && telLimpo.length >= 10) return false;

      if (filtros.statusResposta === "respondido" && !item.respondeu) return false;
      if (filtros.statusResposta === "pendente" && item.respondeu) return false;

      if (filtros.statusWhatsapp && filtros.statusWhatsapp !== "todos") {
        if (filtros.statusWhatsapp === "nao_notificado" && item.jaNotificado) return false;
        if (
          filtros.statusWhatsapp === "nao_lido" &&
          (item.respondeu || item.statusWhatsapp === "lido")
        ) {
          return false;
        }
        if (
          ["enviado", "entregue", "lido", "erro"].includes(filtros.statusWhatsapp) &&
          item.statusWhatsapp !== filtros.statusWhatsapp
        ) {
          return false;
        }
      }

      if (filtros.janela24h === "aberta" && !item.janela24hAberta) return false;
      if (filtros.janela24h === "fechada" && item.janela24hAberta) return false;

      if (buscaLower) {
        const matchNome = (item.nome || "").toLowerCase().includes(buscaLower);
        const matchEmail = (item.email || "").toLowerCase().includes(buscaLower);
        const matchMat = (item.matricula || "").toLowerCase().includes(buscaLower);
        const matchCpf =
          buscaDigits.length >= 3 && String(item.cpf || "").replace(/\D/g, "").includes(buscaDigits);
        const matchTel =
          buscaDigits.length >= 3 && String(item.telefone || "").replace(/\D/g, "").includes(buscaDigits);
        if (!matchNome && !matchEmail && !matchMat && !matchCpf && !matchTel) return false;
      }

      return true;
    });

    const total = filtrados.length;
    const respondidos = filtrados.filter((i) => i.respondeu).length;
    const pendentes = total - respondidos;
    const comTelefone = filtrados.filter(
      (i) => String(i.telefone || "").replace(/\D/g, "").length >= 10
    ).length;
    const janela24hAbertas = filtrados.filter((i) => i.janela24hAberta).length;
    const notificados = filtrados.filter((i) => i.jaNotificado).length;
    const lidos = filtrados.filter((i) => i.statusWhatsapp === "lido" || i.respondeu).length;

    const paginados = filtrados.slice(offset, offset + limit);

    let opcoes: OpcoesFiltrosPublico | undefined;
    if (incluirOpcoes) {
      opcoes = {
        bairros: Array.from(opcoesSets.bairros).sort(),
        cidades: Array.from(opcoesSets.cidades).sort(),
        estados: Array.from(opcoesSets.estados).sort(),
        escolaridades: Array.from(opcoesSets.escolaridades).sort(),
        racas: Array.from(opcoesSets.racas).sort(),
        statusCadastros: Array.from(opcoesSets.statusCadastros).sort(),
      };
    }

    return NextResponse.json({
      items: paginados,
      resumo: {
        total,
        respondidos,
        pendentes,
        comTelefone,
        janela24hAbertas,
        notificados,
        lidos,
        taxaAdesao: total > 0 ? Math.round((respondidos / total) * 1000) / 10 : 0,
      },
      ...(opcoes ? { opcoes } : {}),
    });
  } catch (err: any) {
    console.error("Erro em /api/pesquisas/publico:", err);
    return NextResponse.json(
      { error: err?.message || "Erro ao consultar público." },
      { status: 500 }
    );
  }
}
