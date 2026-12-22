export type CoexyChannelStatus = "pending" | "active" | "disconnected" | "suspended";

export type TipoDestinatarioPesquisa = "beneficiario" | "funcionario" | "coordenador";

export type CoexyVariavelSource =
  | "primeiro_nome"
  | "nome"
  | "objeto"
  | "local"
  | "grupo"
  | "atividade"
  | "pesquisa"
  | "link"
  | "matricula"
  | "email"
  | "telefone"
  | "fixo";

export interface CoexyTemplateParamMap {
  index: number;
  parameterName?: string;
  source: CoexyVariavelSource;
  fixedValue?: string;
}

export interface ConfigWhatsAppSistema {
  id: string;
  provedor_ativo: "coexy";
  coexy_api_key_configurada: boolean;
  coexy_api_key_hint?: string | null;
  coexy_channel_token_configurado: boolean;
  coexy_hmac_secret_configurado: boolean;
  coexy_channel_id?: string | null;
  coexy_channel_name?: string | null;
  coexy_channel_status?: CoexyChannelStatus | null;
  coexy_connect_url?: string | null;
  coexy_display_phone_number?: string | null;
  coexy_phone_number_id?: string | null;
  coexy_waba_id?: string | null;
  coexy_channel_token_expires_at?: string | null;
  coexy_coexistence_enabled?: boolean;
  coexy_sync_deadline?: string | null;
  coexy_contacts_sync_requested_at?: string | null;
  coexy_history_sync_requested_at?: string | null;
  coexy_verification_status?: string | null;
  coexy_verification_url?: string | null;
  coexy_payment_configured?: boolean | null;
  coexy_quality_rating?: string | null;
  coexy_messaging_limit_tier?: string | null;
  coexy_health_state?: string | null;
  coexy_webhook_id?: string | null;
  coexy_webhook_url?: string | null;
  coexy_webhook_ativo?: boolean;
  updated_at?: string | null;
}

export interface CoexyChannel {
  id: string;
  name: string;
  status: CoexyChannelStatus;
  channel_type?: "whatsapp";
  display_phone_number: string | null;
  phone_number_id: string | null;
  waba_id: string | null;
  channel_token_expires_at?: string | null;
  connect_url: string;
  connected_at: string | null;
  created_at: string;
  verification?: {
    status: "not_verified" | "pending" | "verified" | "rejected" | "failed";
    attempts: number;
    max_attempts: number;
    rejection_reasons: string[] | null;
    verified_at: string | null;
    url: string | null;
  };
  payment?: {
    configured: boolean | null;
    currency: string | null;
  };
  coexistence?: {
    enabled: boolean;
    contacts_sync_requested_at: string | null;
    history_sync_requested_at: string | null;
    sync_deadline: string | null;
  } | null;
}

export interface MetaTemplateComponent {
  type: "HEADER" | "BODY" | "FOOTER" | "BUTTONS" | string;
  format?: "TEXT" | "IMAGE" | "VIDEO" | "DOCUMENT" | string;
  text?: string;
  buttons?: Array<{
    type: string;
    text: string;
    url?: string;
  }>;
  example?: {
    body_text?: string[][];
    body_text_named_params?: Array<{ param_name: string; example: string }>;
    header_text?: string[];
  };
}

export interface MetaTemplate {
  id?: string;
  name: string;
  status: "APPROVED" | "PENDING" | "REJECTED" | "PAUSED" | "DISABLED" | string;
  category: "UTILITY" | "MARKETING" | "AUTHENTICATION" | string;
  language: string;
  components: MetaTemplateComponent[];
}

export interface CoexyTemplateVariavelInfo {
  index: number;
  token: string;
  parameterName?: string;
  sugestaoSource: CoexyVariavelSource;
}

export interface FiltrosPublicoPesquisa {
  tipos?: TipoDestinatarioPesquisa[];
  objetoId?: string;
  regiaoId?: string;
  nucleoId?: string;
  atividadeId?: string;
  grupoId?: string;
  faixaEtariaId?: string;
  funcaoId?: string;
  statusCadastro?: string;
  sexo?: string;
  raca?: string;
  pcd?: "todos" | "sim" | "nao";
  escolaridade?: string;
  bairro?: string;
  cidade?: string;
  estado?: string;
  idadeMin?: string;
  idadeMax?: string;
  comTelefone?: "todos" | "sim" | "nao";
  pesquisaId?: string;
  statusResposta?: "todos" | "respondido" | "pendente";
  statusWhatsapp?: "todos" | "nao_notificado" | "nao_lido" | "enviado" | "entregue" | "lido" | "erro";
  janela24h?: "todos" | "aberta" | "fechada";
  busca?: string;
}

export interface PublicoPesquisaItem {
  id: string;
  chave: string; // `${tipo}:${id}`
  tipo: TipoDestinatarioPesquisa;
  nome: string;
  matricula?: string | null;
  cpf?: string | null;
  telefone?: string | null;
  telefoneOrigem?: "proprio" | "responsavel" | null;
  email?: string | null;
  statusCadastro?: string | null;
  sexo?: string | null;
  raca?: string | null;
  pcd?: boolean | null;
  idade?: number | null;
  escolaridade?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  estado?: string | null;
  objetoId?: string | null;
  objetoNome?: string | null;
  regiaoId?: string | null;
  regiaoNome?: string | null;
  nucleoId?: string | null;
  nucleoNome?: string | null;
  grupoIds: string[];
  grupoNomes: string[];
  atividadeIds: string[];
  atividadeNomes: string[];
  faixaEtariaIds: string[];
  funcaoId?: string | null;
  funcaoNome?: string | null;
  respondeu: boolean;
  respostaId?: string | null;
  respostaData?: string | null;
  jaNotificado: boolean;
  notificadoEm?: string | null;
  statusWhatsapp: "enviado" | "entregue" | "lido" | "erro" | "pendente";
  entregueEm?: string | null;
  lidoEm?: string | null;
  janela24hAberta: boolean;
  janela24hAte?: string | null;
}

export interface OpcoesFiltrosPublico {
  bairros: string[];
  cidades: string[];
  estados: string[];
  escolaridades: string[];
  racas: string[];
  statusCadastros: string[];
}

export interface MensagemTemplatePesquisa {
  id: string;
  objeto_id: string | null;
  objeto_nome?: string | null;
  pesquisa_id: string | null;
  pesquisa_titulo?: string | null;
  pesquisa_token?: string | null;
  titulo: string;
  mensagem: string;
  ativo: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface CampanhaDisparo {
  id: string;
  objeto_id: string | null;
  objeto_nome?: string | null;
  pesquisa_id: string;
  pesquisa_titulo?: string | null;
  pesquisa_token?: string | null;
  nome: string;
  mensagem_texto: string;
  filtro_publico: string;
  filtros_json?: FiltrosPublicoPesquisa;
  status: "rascunho" | "enviando" | "pausado" | "concluido" | "cancelado";
  provedor: "coexy";
  coexy_template_name?: string | null;
  coexy_template_language?: string | null;
  coexy_template_params?: CoexyTemplateParamMap[];
  total_destinatarios: number;
  enviados_count: number;
  entregues_count: number;
  lidos_count: number;
  respondidos_count: number;
  erros_count: number;
  disparado_em?: string | null;
  created_at: string;
}

export interface DisparoLog {
  id: string;
  campanha_id?: string | null;
  pesquisa_id?: string | null;
  objeto_id?: string | null;
  beneficiario_id?: string | null;
  funcionario_id?: string | null;
  tipo_destinatario: TipoDestinatarioPesquisa;
  destinatario_nome?: string | null;
  telefone: string;
  status: "enviado" | "entregue" | "lido" | "erro";
  provedor: "coexy";
  message_id?: string | null;
  canal_id?: string | null;
  erro?: string | null;
  pricing_category?: string | null;
  billable?: boolean | null;
  pricing_type?: string | null;
  entregue_em?: string | null;
  lido_em?: string | null;
  created_at?: string;
  respondeu?: boolean;
  respondeu_em?: string | null;
}

export interface ContatoJanela24h {
  telefone: string;
  phone_number_id?: string | null;
  nome_perfil?: string | null;
  ultimo_wamid?: string | null;
  ultima_mensagem_recebida_em: string;
  janela_aberta_ate: string;
}
