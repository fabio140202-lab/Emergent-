from pydantic import BaseModel, EmailStr, Field, ConfigDict
from typing import Optional, List, Any
from datetime import datetime, timezone
import uuid


def _uid() -> str:
    return str(uuid.uuid4())


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# ---------- USER ----------
class UserCreate(BaseModel):
    nome: str
    email: EmailStr
    senha: str


class UserLogin(BaseModel):
    email: EmailStr
    senha: str


class UserPublic(BaseModel):
    id: str
    nome: str
    email: EmailStr
    empresa_id: Optional[str] = None


# ---------- EMPRESA ----------
class EmpresaBase(BaseModel):
    razao_social: str
    nome_fantasia: Optional[str] = ""
    cnpj: str
    inscricao_municipal: Optional[str] = ""
    codigo_municipio: str = Field(description="Código IBGE 7 dígitos")
    endereco_logradouro: str = ""
    endereco_numero: str = ""
    endereco_bairro: str = ""
    endereco_cep: str = ""
    endereco_uf: str = ""
    codigo_nbs: str = Field(default="1.0201.10.00", description="Código NBS do serviço")
    codigo_lc116: str = Field(default="01.05", description="Código LC 116")
    descricao_servico_padrao: str = "Intermediação de venda de produtos - Marketplace Shopee"
    aliquota_iss: float = 2.0
    regime_tributario: str = "SIMPLES_NACIONAL"
    ambiente: str = Field(default="HOMOLOGACAO", description="HOMOLOGACAO ou PRODUCAO")
    serie_dps: str = "00001"
    proximo_numero_dps: int = 1


class EmpresaCreate(EmpresaBase):
    pass


class EmpresaUpdate(BaseModel):
    razao_social: Optional[str] = None
    nome_fantasia: Optional[str] = None
    cnpj: Optional[str] = None
    inscricao_municipal: Optional[str] = None
    codigo_municipio: Optional[str] = None
    endereco_logradouro: Optional[str] = None
    endereco_numero: Optional[str] = None
    endereco_bairro: Optional[str] = None
    endereco_cep: Optional[str] = None
    endereco_uf: Optional[str] = None
    codigo_nbs: Optional[str] = None
    codigo_lc116: Optional[str] = None
    descricao_servico_padrao: Optional[str] = None
    aliquota_iss: Optional[float] = None
    regime_tributario: Optional[str] = None
    ambiente: Optional[str] = None
    serie_dps: Optional[str] = None
    proximo_numero_dps: Optional[int] = None


class Empresa(EmpresaBase):
    id: str = Field(default_factory=_uid)
    user_id: str
    certificado_uploaded: bool = False
    certificado_validade: Optional[str] = None
    criado_em: str = Field(default_factory=_now_iso)


# ---------- LOTE / NOTA ----------
class NotaCreatePreview(BaseModel):
    tomador_nome: str
    tomador_documento: str = ""
    valor_servico: float
    descricao: str
    data_competencia: str
    referencia_shopee: str = ""
    # Endereço do tomador (opcional na criação, obrigatório em muitos municípios
    # para emissão da NFS-e conforme leiaute do Sistema Nacional).
    tomador_codigo_municipio: str = ""      # Código IBGE 7 dígitos
    tomador_cep: str = ""
    tomador_logradouro: str = ""
    tomador_numero: str = ""
    tomador_complemento: str = ""
    tomador_bairro: str = ""
    tomador_uf: str = ""


class Nota(BaseModel):
    id: str = Field(default_factory=_uid)
    lote_id: str
    numero_dps: str
    serie_dps: str
    tomador_nome: str
    tomador_documento: str
    valor_servico: float
    descricao: str
    data_competencia: str
    referencia_shopee: str = ""
    # Endereço do tomador
    tomador_codigo_municipio: str = ""
    tomador_cep: str = ""
    tomador_logradouro: str = ""
    tomador_numero: str = ""
    tomador_complemento: str = ""
    tomador_bairro: str = ""
    tomador_uf: str = ""
    status: str = "PENDENTE"  # PENDENTE, PROCESSANDO, AUTORIZADA, ERRO
    mensagem_erro: Optional[str] = None
    chave_acesso: Optional[str] = None
    numero_nfse: Optional[str] = None
    xml_dps: Optional[str] = None
    xml_nfse: Optional[str] = None
    protocolo: Optional[str] = None
    criado_em: str = Field(default_factory=_now_iso)
    atualizado_em: str = Field(default_factory=_now_iso)


class NotaUpdate(BaseModel):
    """Permite editar dados de uma nota antes da emissão (ex.: endereço do tomador)."""
    tomador_nome: Optional[str] = None
    tomador_documento: Optional[str] = None
    valor_servico: Optional[float] = None
    descricao: Optional[str] = None
    data_competencia: Optional[str] = None
    tomador_codigo_municipio: Optional[str] = None
    tomador_cep: Optional[str] = None
    tomador_logradouro: Optional[str] = None
    tomador_numero: Optional[str] = None
    tomador_complemento: Optional[str] = None
    tomador_bairro: Optional[str] = None
    tomador_uf: Optional[str] = None


class Lote(BaseModel):
    id: str = Field(default_factory=_uid)
    empresa_id: str
    user_id: str
    nome_arquivo: str
    total_notas: int = 0
    total_autorizadas: int = 0
    total_erros: int = 0
    valor_total: float = 0.0
    ambiente: str = "HOMOLOGACAO"
    status: str = "PROCESSANDO"  # PROCESSANDO, CONCLUIDO, PARCIAL
    criado_em: str = Field(default_factory=_now_iso)
    atualizado_em: str = Field(default_factory=_now_iso)


class CriarLoteRequest(BaseModel):
    empresa_id: str
    nome_arquivo: str
    notas: List[NotaCreatePreview]
