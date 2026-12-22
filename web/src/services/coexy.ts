import type {
  CoexyChannel,
  CoexyTemplateParamMap,
  CoexyTemplateVariavelInfo,
  CoexyVariavelSource,
  ConfigWhatsAppSistema,
  MetaTemplate,
  PublicoPesquisaItem,
  TipoDestinatarioPesquisa,
} from "@/lib/coexy/types";

export type { CoexyChannel, MetaTemplate, CoexyTemplateParamMap, ConfigWhatsAppSistema };

export interface EnvioResultado {
  sucesso: boolean;
  messageId?: string | null;
  erro?: string;
  rateLimited?: boolean;
  retryAfter?: number;
  reconectarNecessario?: boolean;
}

async function invokeCoexyAdmin<T = any>(body: Record<string, unknown>): Promise<T> {
  const res = await fetch("/api/coexy/admin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.error) {
    throw new Error(data?.error || `Erro na comunicação com a Coexy [HTTP ${res.status}]`);
  }
  return data as T;
}

export class CoexyService {
  static isCanalPronto(config: ConfigWhatsAppSistema | null): boolean {
    if (!config) return false;
    return Boolean(
      config.coexy_channel_token_configurado &&
        config.coexy_phone_number_id &&
        config.coexy_channel_status === "active"
    );
  }

  static async getConfig(): Promise<ConfigWhatsAppSistema> {
    const res = await invokeCoexyAdmin<{ sucesso: boolean; config: ConfigWhatsAppSistema }>({
      action: "get_config",
    });
    return res.config;
  }

  static async saveCredentials(payload: {
    apiKey?: string;
    hmacSecret?: string;
    channelToken?: string;
    phoneNumberId?: string;
    wabaId?: string;
  }): Promise<{ config: ConfigWhatsAppSistema; channels?: CoexyChannel[] }> {
    return invokeCoexyAdmin({
      action: "save_credentials",
      ...payload,
    });
  }

  static async clearCredentials(): Promise<ConfigWhatsAppSistema> {
    const res = await invokeCoexyAdmin<{ sucesso: boolean; config: ConfigWhatsAppSistema }>({
      action: "clear_credentials",
    });
    return res.config;
  }

  static async listChannels(): Promise<CoexyChannel[]> {
    const res = await invokeCoexyAdmin<{ sucesso: boolean; channels: CoexyChannel[] }>({
      action: "list_channels",
    });
    return res.channels || [];
  }

  static async createChannel(
    name: string,
    tokenExpiresInDays?: 1 | 7 | 30 | 90 | null
  ): Promise<{ channel: CoexyChannel; config: ConfigWhatsAppSistema }> {
    return invokeCoexyAdmin({
      action: "create_channel",
      name,
      tokenExpiresInDays,
    });
  }

  static async selectChannel(
    channelId: string
  ): Promise<{ channel: CoexyChannel; config: ConfigWhatsAppSistema }> {
    return invokeCoexyAdmin({
      action: "select_channel",
      channelId,
    });
  }

  static async syncStatus(channelId?: string): Promise<{
    channel: CoexyChannel | null;
    config: ConfigWhatsAppSistema;
    webhook: any;
  }> {
    return invokeCoexyAdmin({
      action: "sync_status",
      channelId,
    });
  }

  static async rotateToken(
    rotateConnectUrl = false,
    tokenExpiresInDays?: 1 | 7 | 30 | 90 | null
  ): Promise<{ channel: CoexyChannel; config: ConfigWhatsAppSistema }> {
    return invokeCoexyAdmin({
      action: "rotate_token",
      rotateConnectUrl,
      tokenExpiresInDays,
    });
  }

  static async setupWebhook(
    recreate = false,
    webhookName?: string
  ): Promise<{ config: ConfigWhatsAppSistema; webhookId?: string }> {
    return invokeCoexyAdmin({
      action: "setup_webhook",
      recreate,
      webhookName,
    });
  }

  static async listTemplates(wabaId?: string): Promise<MetaTemplate[]> {
    const res = await invokeCoexyAdmin<{ sucesso: boolean; templates: MetaTemplate[] }>({
      action: "list_templates",
      wabaId,
    });
    return res.templates || [];
  }

  static async requestCoexistenceSync(
    syncType: "smb_app_state_sync" | "history" | "both" = "both"
  ): Promise<Record<string, unknown>> {
    const res = await invokeCoexyAdmin<{ sucesso: boolean; resultados: Record<string, unknown> }>({
      action: "request_coexistence_sync",
      syncType,
    });
    return res.resultados;
  }

  static personalizarMensagem(
    template: string,
    item: Partial<PublicoPesquisaItem>,
    linkPesquisa: string,
    nomeObjeto = "",
    tituloPesquisa = ""
  ): string {
    let msg =
      template ||
      "Olá, {{primeiro_nome}}! Convidamos você para responder a pesquisa {{pesquisa}}: {{link}}";

    const primeiroNome = (item.nome || "").trim().split(/\s+/)[0] || "";

    msg = msg.replace(/\{\{nome\}\}/gi, item.nome || "");
    msg = msg.replace(/\{\{primeiro_nome\}\}/gi, primeiroNome);
    msg = msg.replace(/\{\{objeto\}\}/gi, item.objetoNome || nomeObjeto || "");
    msg = msg.replace(/\{\{projeto\}\}/gi, item.objetoNome || nomeObjeto || "");
    msg = msg.replace(/\{\{local\}\}/gi, item.nucleoNome || "");
    msg = msg.replace(/\{\{grupo\}\}/gi, item.grupoNomes?.[0] || "");
    msg = msg.replace(/\{\{atividade\}\}/gi, item.atividadeNomes?.[0] || "");
    msg = msg.replace(/\{\{pesquisa\}\}/gi, tituloPesquisa || "Pesquisa");
    msg = msg.replace(/\{\{link\}\}/gi, linkPesquisa);
    msg = msg.replace(/\{\{matricula\}\}/gi, item.matricula || "");
    msg = msg.replace(/\{\{email\}\}/gi, item.email || "");
    msg = msg.replace(/\{\{telefone\}\}/gi, item.telefone || "");

    return msg;
  }

  static extrairVariaveisBody(tpl: MetaTemplate): CoexyTemplateVariavelInfo[] {
    const bodyComp = tpl.components?.find((c) => c.type === "BODY");
    const texto = bodyComp?.text || "";
    const matches = Array.from(texto.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g));
    const vistos = new Set<string>();
    const vars: CoexyTemplateVariavelInfo[] = [];

    const sugerirSource = (nomeToken: string, pos: number): CoexyVariavelSource => {
      const lower = nomeToken.toLowerCase();
      if (lower.includes("primeiro") || lower.includes("first")) return "primeiro_nome";
      if (lower.includes("nome") || lower.includes("participante") || lower.includes("cliente")) {
        return "nome";
      }
      if (lower.includes("pesquisa") || lower.includes("titulo")) return "pesquisa";
      if (lower.includes("objeto") || lower.includes("projeto") || lower.includes("evento")) {
        return "objeto";
      }
      if (lower.includes("local") || lower.includes("nucleo") || lower.includes("unidade")) {
        return "local";
      }
      if (lower.includes("grupo") || lower.includes("turma")) return "grupo";
      if (lower.includes("atividade") || lower.includes("modalidade")) return "atividade";
      if (lower.includes("matricula")) return "matricula";
      if (lower.includes("link") || lower.includes("url")) return "link";
      if (lower.includes("email")) return "email";
      if (lower.includes("telefone") || lower.includes("celular") || lower.includes("fone")) {
        return "telefone";
      }
      if (pos === 1) return "primeiro_nome";
      if (pos === 2) return "objeto";
      if (pos === 3) return "link";
      return "fixo";
    };

    matches.forEach((m) => {
      const rawName = m[1];
      if (vistos.has(rawName)) return;
      vistos.add(rawName);

      const isNumeric = /^\d+$/.test(rawName);
      const index = isNumeric ? parseInt(rawName, 10) : vars.length + 1;
      vars.push({
        index,
        token: m[0],
        parameterName: isNumeric ? undefined : rawName,
        sugestaoSource: sugerirSource(rawName, index),
      });
    });

    return vars.sort((a, b) => a.index - b.index);
  }

  static resolverValorVariavel(
    source: CoexyVariavelSource,
    item: Partial<PublicoPesquisaItem>,
    linkPesquisa: string,
    nomeObjeto: string,
    fixedValue?: string,
    tituloPesquisa?: string
  ): string {
    const primeiroNome = (item.nome || "").trim().split(/\s+/)[0] || "-";
    let val = "";
    switch (source) {
      case "primeiro_nome":
        val = primeiroNome;
        break;
      case "nome":
        val = item.nome || "-";
        break;
      case "objeto":
        val = item.objetoNome || nomeObjeto || "-";
        break;
      case "local":
        val = item.nucleoNome || "-";
        break;
      case "grupo":
        val = item.grupoNomes?.[0] || "-";
        break;
      case "atividade":
        val = item.atividadeNomes?.[0] || "-";
        break;
      case "pesquisa":
        val = tituloPesquisa || "Pesquisa";
        break;
      case "link":
        val = linkPesquisa;
        break;
      case "matricula":
        val = item.matricula || "-";
        break;
      case "email":
        val = item.email || "-";
        break;
      case "telefone":
        val = item.telefone || "-";
        break;
      case "fixo":
      default:
        val = fixedValue || "-";
        break;
    }
    return val.trim() || "-";
  }

  static montarParametrosTemplate(
    tpl: MetaTemplate,
    paramsMap: CoexyTemplateParamMap[],
    item: Partial<PublicoPesquisaItem>,
    linkPesquisa: string,
    nomeObjeto: string,
    tituloPesquisa?: string
  ): Array<{ type: "text"; text: string; parameter_name?: string }> {
    const vars = this.extrairVariaveisBody(tpl);
    return vars.map((v) => {
      const mapeado = paramsMap.find((p) =>
        v.parameterName ? p.parameterName === v.parameterName : p.index === v.index
      );
      const source = mapeado?.source || v.sugestaoSource;
      const text = this.resolverValorVariavel(
        source,
        item,
        linkPesquisa,
        nomeObjeto,
        mapeado?.fixedValue,
        tituloPesquisa
      );
      return {
        type: "text",
        text,
        ...(v.parameterName ? { parameter_name: v.parameterName } : {}),
      };
    });
  }

  static renderizarPreviewTemplate(
    tpl: MetaTemplate,
    paramsMap: CoexyTemplateParamMap[],
    item: Partial<PublicoPesquisaItem>,
    linkPesquisa: string,
    nomeObjeto: string,
    tituloPesquisa?: string
  ): string {
    const header = tpl.components?.find((c) => c.type === "HEADER");
    const body = tpl.components?.find((c) => c.type === "BODY");
    const footer = tpl.components?.find((c) => c.type === "FOOTER");
    const buttons = tpl.components?.find((c) => c.type === "BUTTONS");

    let corpoTexto = body?.text || "";
    const vars = this.extrairVariaveisBody(tpl);

    vars.forEach((v) => {
      const mapeado = paramsMap.find((p) =>
        v.parameterName ? p.parameterName === v.parameterName : p.index === v.index
      );
      const source = mapeado?.source || v.sugestaoSource;
      const val = this.resolverValorVariavel(
        source,
        item,
        linkPesquisa,
        nomeObjeto,
        mapeado?.fixedValue,
        tituloPesquisa
      );
      const regex = new RegExp(`\\{\\{\\s*${v.parameterName || v.index}\\s*\\}\\}`, "g");
      corpoTexto = corpoTexto.replace(regex, val);
    });

    const partes: string[] = [];
    if (header?.format === "TEXT" && header.text) {
      partes.push(`*${header.text}*`);
    } else if (header?.format && header.format !== "TEXT") {
      partes.push(`[Cabeçalho: ${header.format}]`);
    }
    if (corpoTexto) partes.push(corpoTexto);
    if (footer?.text) partes.push(`_${footer.text}_`);
    if (buttons?.buttons && buttons.buttons.length > 0) {
      partes.push(buttons.buttons.map((b) => `[Botão: ${b.text}]`).join("  "));
    }

    return partes.join("\n\n");
  }

  static async enviarMensagem(params: {
    telefone: string;
    modo: "template" | "text";
    tipoDestinatario?: TipoDestinatarioPesquisa;
    beneficiarioId?: string;
    funcionarioId?: string;
    destinatarioNome?: string;
    pesquisaId?: string;
    objetoId?: string;
    campanhaId?: string;
    template?: {
      name: string;
      language: string;
      bodyParameters?: Array<{ type: "text"; text: string; parameter_name?: string }>;
    };
    textBody?: string;
    idempotencyKey?: string;
    registrarLog?: boolean;
  }): Promise<EnvioResultado> {
    try {
      const res = await fetch("/api/coexy/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok && !data?.erro) {
        return { sucesso: false, erro: `Erro ao enviar mensagem [HTTP ${res.status}]` };
      }
      return data as EnvioResultado;
    } catch (err: any) {
      return {
        sucesso: false,
        erro: err?.message || "Falha de rede ao enviar mensagem.",
      };
    }
  }
}
