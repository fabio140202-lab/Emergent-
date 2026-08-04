import os
import re
import base64
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

import httpx
from fastapi import FastAPI, APIRouter, Depends, HTTPException, UploadFile, File, Form
from fastapi.responses import Response
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel

from codes_data import LC116, NBS, search as _search_codes

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from models import (
    UserCreate, UserLogin, UserPublic,
    EmpresaCreate, EmpresaUpdate, Empresa,
    Lote, Nota, CriarLoteRequest, NotaCreatePreview, NotaUpdate,
)
from auth_utils import hash_password, verify_password, create_token, get_current_user_id
from nfse_service import (
    parse_shopee_csv, build_dps_xml, sign_dps_xml, enviar_dps,
    load_pfx, cert_info,
)

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI(title="Emissor NFS-e Nacional - Shopee")
api = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("nfse")


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


# ============================ AUTH ============================
class TokenResponse(BaseModel):
    token: str
    user: UserPublic


@api.get("/")
async def root():
    return {"ok": True, "service": "Emissor NFS-e Nacional"}


@api.post("/auth/register", response_model=TokenResponse)
async def register(payload: UserCreate):
    existing = await db.users.find_one({"email": payload.email})
    if existing:
        raise HTTPException(400, "E-mail já cadastrado")
    import uuid
    uid = str(uuid.uuid4())
    doc = {
        "id": uid,
        "nome": payload.nome,
        "email": payload.email,
        "senha_hash": hash_password(payload.senha),
        "empresa_id": None,
        "criado_em": _now(),
    }
    await db.users.insert_one(doc)
    return TokenResponse(
        token=create_token(uid),
        user=UserPublic(id=uid, nome=payload.nome, email=payload.email, empresa_id=None),
    )


@api.post("/auth/login", response_model=TokenResponse)
async def login(payload: UserLogin):
    u = await db.users.find_one({"email": payload.email}, {"_id": 0})
    if not u or not verify_password(payload.senha, u["senha_hash"]):
        raise HTTPException(401, "E-mail ou senha inválidos")
    return TokenResponse(
        token=create_token(u["id"]),
        user=UserPublic(id=u["id"], nome=u["nome"], email=u["email"], empresa_id=u.get("empresa_id")),
    )


@api.get("/auth/me", response_model=UserPublic)
async def me(user_id: str = Depends(get_current_user_id)):
    u = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not u:
        raise HTTPException(404, "Usuário não encontrado")
    return UserPublic(id=u["id"], nome=u["nome"], email=u["email"], empresa_id=u.get("empresa_id"))


# ============================ EMPRESA ============================
@api.get("/empresa")
async def get_empresa(user_id: str = Depends(get_current_user_id)):
    e = await db.empresas.find_one({"user_id": user_id}, {"_id": 0, "certificado_pfx_b64": 0, "certificado_senha": 0})
    return e


@api.post("/empresa")
async def create_or_update_empresa(payload: EmpresaCreate, user_id: str = Depends(get_current_user_id)):
    existing = await db.empresas.find_one({"user_id": user_id})
    if existing:
        raise HTTPException(400, "Empresa já cadastrada. Use PUT /empresa para atualizar.")
    empresa = Empresa(user_id=user_id, **payload.model_dump())
    await db.empresas.insert_one(empresa.model_dump())
    await db.users.update_one({"id": user_id}, {"$set": {"empresa_id": empresa.id}})
    return {k: v for k, v in empresa.model_dump().items() if k != "certificado_pfx_b64"}


@api.put("/empresa")
async def update_empresa(payload: EmpresaUpdate, user_id: str = Depends(get_current_user_id)):
    existing = await db.empresas.find_one({"user_id": user_id})
    if not existing:
        raise HTTPException(404, "Empresa não cadastrada")
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    if updates:
        await db.empresas.update_one({"id": existing["id"]}, {"$set": updates})
    e = await db.empresas.find_one({"id": existing["id"]}, {"_id": 0, "certificado_pfx_b64": 0, "certificado_senha": 0})
    return e


@api.post("/empresa/certificado")
async def upload_certificado(
    arquivo: UploadFile = File(...),
    senha: str = Form(...),
    user_id: str = Depends(get_current_user_id),
):
    empresa = await db.empresas.find_one({"user_id": user_id})
    if not empresa:
        raise HTTPException(400, "Cadastre os dados da empresa antes do certificado")
    pfx_bytes = await arquivo.read()
    try:
        key, cert, _ = load_pfx(pfx_bytes, senha)
        info = cert_info(cert)
    except Exception as e:
        raise HTTPException(400, f"Certificado inválido ou senha incorreta: {e}")

    await db.empresas.update_one({"id": empresa["id"]}, {"$set": {
        "certificado_pfx_b64": base64.b64encode(pfx_bytes).decode("ascii"),
        "certificado_senha": senha,  # em produção: criptografar/kms
        "certificado_uploaded": True,
        "certificado_validade": info["not_valid_after"],
        "certificado_subject": info["subject"],
    }})
    return {"ok": True, "validade": info["not_valid_after"], "titular": info["subject"]}


# ============================ CSV PREVIEW ============================
@api.post("/csv/preview")
async def csv_preview(
    arquivo: UploadFile = File(...),
    user_id: str = Depends(get_current_user_id),
):
    content = await arquivo.read()
    try:
        rows, warnings = parse_shopee_csv(content, arquivo.filename or "")
    except Exception as e:
        raise HTTPException(400, f"Falha ao ler arquivo: {e}")
    total_valor = sum(r["valor_servico"] for r in rows)
    return {
        "nome_arquivo": arquivo.filename,
        "total": len(rows),
        "valor_total": round(total_valor, 2),
        "avisos": warnings,
        "linhas": rows[:500],  # preview limita a 500
    }


# ============================ LOTES ============================
async def _load_empresa_full(user_id: str) -> dict:
    e = await db.empresas.find_one({"user_id": user_id}, {"_id": 0})
    if not e:
        raise HTTPException(400, "Cadastre a empresa antes de emitir")
    return e


class PreviewNotaRequest(BaseModel):
    """Dados de uma nota para gerar XML de prévia (sem persistir/emitir)."""
    tomador_nome: str = ""
    tomador_documento: str = ""
    valor_servico: float = 0.0
    descricao: str = ""
    data_competencia: str = ""
    referencia_shopee: str = ""
    tomador_codigo_municipio: str = ""
    tomador_cep: str = ""
    tomador_logradouro: str = ""
    tomador_numero: str = ""
    tomador_complemento: str = ""
    tomador_bairro: str = ""
    tomador_uf: str = ""


@api.post("/notas/preview")
async def preview_nota(payload: PreviewNotaRequest, user_id: str = Depends(get_current_user_id)):
    """Gera o XML da DPS que seria enviado ao SEFIN, sem assinar nem transmitir.
    Útil para o usuário revisar todos os dados antes de emitir de verdade."""
    empresa = await _load_empresa_full(user_id)
    # usa um número sequencial de prévia (não altera o contador da empresa)
    numero_preview = int(empresa.get("proximo_numero_dps", 1))
    tp_amb = 1 if empresa.get("ambiente") == "PRODUCAO" else 2
    nota_dict = payload.model_dump()
    nota_dict["numero_dps"] = numero_preview
    try:
        xml, dps_id = build_dps_xml(empresa, nota_dict, tp_amb=tp_amb)
    except Exception as e:
        raise HTTPException(400, f"Falha ao gerar prévia: {e}")
    return {
        "xml": xml,
        "dps_id": dps_id,
        "numero_dps_previsto": numero_preview,
        "serie_dps": empresa.get("serie_dps", "1"),
        "ambiente": empresa.get("ambiente", "HOMOLOGACAO"),
        "prestador": {
            "cnpj": empresa.get("cnpj"),
            "razao_social": empresa.get("razao_social"),
            "inscricao_municipal": empresa.get("inscricao_municipal"),
            "municipio": empresa.get("codigo_municipio"),
            "regime_tributario": empresa.get("regime_tributario"),
            "aliquota_sn": empresa.get("aliquota_sn") or empresa.get("aliquota_iss"),
            "codigo_lc116": empresa.get("codigo_lc116"),
            "codigo_nbs": empresa.get("codigo_nbs"),
        },
    }



@api.post("/lotes")
async def criar_lote(payload: CriarLoteRequest, user_id: str = Depends(get_current_user_id)):
    empresa = await _load_empresa_full(user_id)
    if not empresa.get("certificado_uploaded"):
        raise HTTPException(400, "Envie o certificado A1 antes de emitir")

    if not payload.notas:
        raise HTTPException(400, "Lote vazio")

    lote = Lote(
        empresa_id=empresa["id"],
        user_id=user_id,
        nome_arquivo=payload.nome_arquivo,
        total_notas=len(payload.notas),
        valor_total=round(sum(n.valor_servico for n in payload.notas), 2),
        ambiente=empresa.get("ambiente", "HOMOLOGACAO"),
        status="PROCESSANDO",
    )
    await db.lotes.insert_one(lote.model_dump())

    # cria notas em PENDENTE, atribui números sequenciais
    proximo = int(empresa.get("proximo_numero_dps", 1))
    docs = []
    for n in payload.notas:
        nota = Nota(
            lote_id=lote.id,
            numero_dps=str(proximo),
            serie_dps=empresa.get("serie_dps", "00001"),
            tomador_nome=n.tomador_nome,
            tomador_documento=n.tomador_documento,
            valor_servico=n.valor_servico,
            descricao=n.descricao,
            data_competencia=n.data_competencia,
            referencia_shopee=n.referencia_shopee,
            # Endereço do tomador (Nova Nota já envia esses campos preenchidos
            # via consulta CNPJ; no upload em lote virão vazios até o usuário
            # preencher manualmente ou usar o botão "Preencher tomador").
            tomador_codigo_municipio=n.tomador_codigo_municipio,
            tomador_cep=n.tomador_cep,
            tomador_logradouro=n.tomador_logradouro,
            tomador_numero=n.tomador_numero,
            tomador_complemento=n.tomador_complemento,
            tomador_bairro=n.tomador_bairro,
            tomador_uf=n.tomador_uf,
            status="PENDENTE",
        )
        docs.append(nota.model_dump())
        proximo += 1
    if docs:
        await db.notas.insert_many(docs)
    await db.empresas.update_one({"id": empresa["id"]}, {"$set": {"proximo_numero_dps": proximo}})

    # processa em background sequencial (para envio real ao portal)
    import asyncio
    asyncio.create_task(_processar_lote(lote.id))

    return {"lote_id": lote.id, "total": len(docs), "status": "PROCESSANDO"}


async def _processar_lote(lote_id: str):
    lote = await db.lotes.find_one({"id": lote_id}, {"_id": 0})
    if not lote:
        return
    empresa = await db.empresas.find_one({"id": lote["empresa_id"]}, {"_id": 0})
    pfx_b64 = empresa.get("certificado_pfx_b64")
    senha = empresa.get("certificado_senha")
    if not pfx_b64 or not senha:
        await db.lotes.update_one({"id": lote_id}, {"$set": {"status": "ERRO", "atualizado_em": _now()}})
        return
    pfx_bytes = base64.b64decode(pfx_b64)
    tp_amb = 1 if empresa.get("ambiente") == "PRODUCAO" else 2

    autorizadas = 0
    erros = 0
    notas = await db.notas.find({"lote_id": lote_id}, {"_id": 0}).to_list(None)
    for nota in notas:
        try:
            await db.notas.update_one({"id": nota["id"]}, {"$set": {"status": "PROCESSANDO", "atualizado_em": _now()}})
            xml_str, dps_id = build_dps_xml(empresa, nota, tp_amb=tp_amb)
            xml_assinado = sign_dps_xml(xml_str, pfx_bytes, senha)
            resp = await enviar_dps(xml_assinado, empresa.get("ambiente", "HOMOLOGACAO"), pfx_bytes, senha)
            if resp["ok"]:
                data = resp.get("json") or {}
                chave = data.get("chaveAcesso") or data.get("chave_acesso")
                numero = data.get("nNFSe") or data.get("numero_nfse")
                await db.notas.update_one({"id": nota["id"]}, {"$set": {
                    "status": "AUTORIZADA",
                    "xml_dps": xml_assinado,
                    "xml_nfse": resp.get("nfse_xml") or resp["body"],
                    "chave_acesso": chave,
                    "numero_nfse": numero,
                    "atualizado_em": _now(),
                }})
                autorizadas += 1
            else:
                await db.notas.update_one({"id": nota["id"]}, {"$set": {
                    "status": "ERRO",
                    "xml_dps": xml_assinado,
                    "mensagem_erro": f"HTTP {resp['status_code']}: {resp['body'][:2000]}",
                    "atualizado_em": _now(),
                }})
                erros += 1
        except Exception as e:
            await db.notas.update_one({"id": nota["id"]}, {"$set": {
                "status": "ERRO",
                "mensagem_erro": str(e)[:2000],
                "atualizado_em": _now(),
            }})
            erros += 1

    status = "CONCLUIDO" if erros == 0 else ("PARCIAL" if autorizadas > 0 else "ERRO")
    await db.lotes.update_one({"id": lote_id}, {"$set": {
        "status": status,
        "total_autorizadas": autorizadas,
        "total_erros": erros,
        "atualizado_em": _now(),
    }})


@api.get("/lotes")
async def listar_lotes(user_id: str = Depends(get_current_user_id)):
    lotes = await db.lotes.find({"user_id": user_id}, {"_id": 0}).sort("criado_em", -1).to_list(500)
    return lotes


@api.get("/lotes/{lote_id}")
async def get_lote(lote_id: str, user_id: str = Depends(get_current_user_id)):
    lote = await db.lotes.find_one({"id": lote_id, "user_id": user_id}, {"_id": 0})
    if not lote:
        raise HTTPException(404, "Lote não encontrado")
    notas = await db.notas.find({"lote_id": lote_id}, {"_id": 0, "xml_dps": 0, "xml_nfse": 0}).to_list(5000)
    return {"lote": lote, "notas": notas}


@api.patch("/notas/{nota_id}")
async def atualizar_nota(nota_id: str, payload: NotaUpdate, user_id: str = Depends(get_current_user_id)):
    """Edita dados de uma nota (útil para preencher endereço do tomador antes de emitir)."""
    nota = await db.notas.find_one({"id": nota_id}, {"_id": 0})
    if not nota:
        raise HTTPException(404, "Nota não encontrada")
    lote = await db.lotes.find_one({"id": nota["lote_id"], "user_id": user_id}, {"_id": 0})
    if not lote:
        raise HTTPException(404, "Lote não pertence ao usuário")
    if nota.get("status") == "AUTORIZADA":
        raise HTTPException(400, "Nota já autorizada não pode ser editada")
    campos = {k: v for k, v in payload.model_dump(exclude_unset=True).items() if v is not None}
    if not campos:
        return {"ok": True, "atualizados": 0}
    campos["atualizado_em"] = _now()
    await db.notas.update_one({"id": nota_id}, {"$set": campos})
    return {"ok": True, "atualizados": len(campos)}


@api.post("/notas/{nota_id}/preencher-tomador")
async def preencher_tomador_por_cnpj(nota_id: str, user_id: str = Depends(get_current_user_id)):
    """Consulta o CNPJ do tomador na Receita e preenche automaticamente o endereço."""
    nota = await db.notas.find_one({"id": nota_id}, {"_id": 0})
    if not nota:
        raise HTTPException(404, "Nota não encontrada")
    lote = await db.lotes.find_one({"id": nota["lote_id"], "user_id": user_id}, {"_id": 0})
    if not lote:
        raise HTTPException(404, "Lote não pertence ao usuário")
    doc = re.sub(r"\D", "", nota.get("tomador_documento", ""))
    if len(doc) != 14:
        raise HTTPException(400, "Tomador precisa ter CNPJ válido (14 dígitos)")
    try:
        async with httpx.AsyncClient(timeout=10.0) as c:
            r = await c.get(f"https://brasilapi.com.br/api/cnpj/v1/{doc}")
            if r.status_code != 200:
                raise HTTPException(502, f"Falha ao consultar Receita ({r.status_code})")
            data = r.json()
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(502, f"Erro ao consultar Receita: {e}")
    municipio_nome = data.get("municipio") or ""
    uf = data.get("uf") or ""
    codigo_ibge = str(data.get("codigo_municipio_ibge") or "").strip()
    if not codigo_ibge and municipio_nome and uf:
        codigo_ibge = await _municipio_ibge(municipio_nome, uf) or ""
    logradouro = (f"{data.get('descricao_tipo_de_logradouro') or ''} {data.get('logradouro') or ''}").strip()
    campos = {
        "tomador_nome": data.get("razao_social") or nota.get("tomador_nome", ""),
        "tomador_logradouro": logradouro,
        "tomador_numero": data.get("numero") or "",
        "tomador_complemento": data.get("complemento") or "",
        "tomador_bairro": data.get("bairro") or "",
        "tomador_cep": (data.get("cep") or "").replace(".", "").replace("-", ""),
        "tomador_uf": uf,
        "tomador_codigo_municipio": codigo_ibge or "",
        "atualizado_em": _now(),
    }
    await db.notas.update_one({"id": nota_id}, {"$set": campos})
    return {"ok": True, "tomador": campos}


@api.post("/notas/{nota_id}/reemitir")
async def reemitir_nota(nota_id: str, user_id: str = Depends(get_current_user_id)):
    nota = await db.notas.find_one({"id": nota_id}, {"_id": 0})
    if not nota:
        raise HTTPException(404, "Nota não encontrada")
    lote = await db.lotes.find_one({"id": nota["lote_id"], "user_id": user_id}, {"_id": 0})
    if not lote:
        raise HTTPException(404, "Lote não pertence ao usuário")
    empresa = await db.empresas.find_one({"id": lote["empresa_id"]}, {"_id": 0})
    if not empresa or not empresa.get("certificado_pfx_b64"):
        raise HTTPException(400, "Certificado ausente")
    pfx_bytes = base64.b64decode(empresa["certificado_pfx_b64"])
    tp_amb = 1 if empresa.get("ambiente") == "PRODUCAO" else 2
    try:
        await db.notas.update_one({"id": nota_id}, {"$set": {"status": "PROCESSANDO", "mensagem_erro": None, "atualizado_em": _now()}})
        xml_str, _ = build_dps_xml(empresa, nota, tp_amb=tp_amb)
        xml_assinado = sign_dps_xml(xml_str, pfx_bytes, empresa["certificado_senha"])
        resp = await enviar_dps(xml_assinado, empresa.get("ambiente", "HOMOLOGACAO"), pfx_bytes, empresa["certificado_senha"])
        if resp["ok"]:
            data = resp.get("json") or {}
            await db.notas.update_one({"id": nota_id}, {"$set": {
                "status": "AUTORIZADA",
                "xml_dps": xml_assinado,
                "xml_nfse": resp.get("nfse_xml") or resp["body"],
                "chave_acesso": data.get("chaveAcesso"),
                "numero_nfse": data.get("nNFSe"),
                "mensagem_erro": None,
                "atualizado_em": _now(),
            }})
            return {"status": "AUTORIZADA"}
        else:
            msg = f"HTTP {resp['status_code']}: {resp['body'][:2000]}"
            await db.notas.update_one({"id": nota_id}, {"$set": {"status": "ERRO", "xml_dps": xml_assinado, "mensagem_erro": msg, "atualizado_em": _now()}})
            return {"status": "ERRO", "mensagem": msg}
    except Exception as e:
        await db.notas.update_one({"id": nota_id}, {"$set": {"status": "ERRO", "mensagem_erro": str(e)[:2000], "atualizado_em": _now()}})
        raise HTTPException(500, str(e))


@api.get("/notas/{nota_id}/xml")
async def download_xml_nota(nota_id: str, tipo: str = "dps", user_id: str = Depends(get_current_user_id)):
    nota = await db.notas.find_one({"id": nota_id}, {"_id": 0})
    if not nota:
        raise HTTPException(404, "Nota não encontrada")
    lote = await db.lotes.find_one({"id": nota["lote_id"], "user_id": user_id})
    if not lote:
        raise HTTPException(403, "Acesso negado")
    xml = nota.get("xml_nfse") if tipo == "nfse" else nota.get("xml_dps")
    if not xml:
        raise HTTPException(404, f"XML {tipo} indisponível")
    filename = f"{tipo}-{nota.get('numero_dps', nota_id)}.xml"
    return Response(content=xml, media_type="application/xml",
                    headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@api.get("/dashboard/stats")
async def dashboard_stats(user_id: str = Depends(get_current_user_id)):
    lotes = await db.lotes.find({"user_id": user_id}, {"_id": 0}).to_list(None)
    lote_ids = [l["id"] for l in lotes]
    total_notas = 0
    autorizadas = 0
    erros = 0
    valor_autorizado = 0.0
    if lote_ids:
        agg = await db.notas.aggregate([
            {"$match": {"lote_id": {"$in": lote_ids}}},
            {"$group": {"_id": "$status", "count": {"$sum": 1}, "valor": {"$sum": "$valor_servico"}}},
        ]).to_list(None)
        for a in agg:
            total_notas += a["count"]
            if a["_id"] == "AUTORIZADA":
                autorizadas = a["count"]
                valor_autorizado = round(a["valor"], 2)
            elif a["_id"] == "ERRO":
                erros = a["count"]
    return {
        "total_lotes": len(lotes),
        "total_notas": total_notas,
        "autorizadas": autorizadas,
        "erros": erros,
        "valor_autorizado": valor_autorizado,
        "ultimos_lotes": lotes[:5] if lotes else [],
    }


# ============================ CONSULTAS AUXILIARES ============================
IBGE_MUN_CACHE: dict = {}
_MUN_LIST_CACHE: dict = {}


async def _municipio_ibge(nome: str, uf: str) -> Optional[str]:
    if not nome or not uf:
        return None
    key = f"{uf.upper()}|{nome.strip().upper()}"
    if key in IBGE_MUN_CACHE:
        return IBGE_MUN_CACHE[key]
    try:
        async with httpx.AsyncClient(timeout=8.0) as c:
            r = await c.get(f"https://servicodados.ibge.gov.br/api/v1/localidades/estados/{uf}/municipios")
            if r.status_code == 200:
                for m in r.json():
                    if m.get("nome", "").strip().upper() == nome.strip().upper():
                        code = str(m["id"])
                        IBGE_MUN_CACHE[key] = code
                        return code
    except Exception:
        return None
    return None


@api.get("/consulta/cnpj/{cnpj}")
async def consulta_cnpj(cnpj: str, user_id: str = Depends(get_current_user_id)):
    """Consulta dados públicos da Receita Federal via BrasilAPI."""
    doc = re.sub(r"\D", "", cnpj or "")
    if len(doc) != 14:
        raise HTTPException(400, "CNPJ inválido (esperado 14 dígitos)")
    try:
        async with httpx.AsyncClient(timeout=10.0) as c:
            r = await c.get(f"https://brasilapi.com.br/api/cnpj/v1/{doc}")
            if r.status_code == 404:
                raise HTTPException(404, "CNPJ não encontrado na Receita")
            if r.status_code != 200:
                raise HTTPException(502, f"Falha ao consultar Receita ({r.status_code})")
            data = r.json()
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(502, f"Erro ao consultar Receita: {e}")

    municipio_nome = data.get("municipio") or ""
    uf = data.get("uf") or ""
    # BrasilAPI já retorna o código IBGE do município no campo
    # `codigo_municipio_ibge` (7 dígitos). Se disponível, usar direto — evita
    # dependência de nome com/sem acento na consulta da API do IBGE.
    codigo_ibge = str(data.get("codigo_municipio_ibge") or "").strip()
    if not codigo_ibge and municipio_nome and uf:
        codigo_ibge = await _municipio_ibge(municipio_nome, uf) or ""

    return {
        "cnpj": doc,
        "razao_social": data.get("razao_social") or "",
        "nome_fantasia": data.get("nome_fantasia") or "",
        "endereco_logradouro": (f"{data.get('descricao_tipo_de_logradouro') or ''} {data.get('logradouro') or ''}").strip(),
        "endereco_numero": data.get("numero") or "",
        "endereco_bairro": data.get("bairro") or "",
        "endereco_cep": (data.get("cep") or "").replace(".", "").replace("-", ""),
        "endereco_uf": uf,
        "municipio_nome": municipio_nome,
        "codigo_municipio": codigo_ibge or "",
        "situacao": data.get("descricao_situacao_cadastral") or "",
        "cnae_principal": (data.get("cnae_fiscal_descricao") or ""),
        "regime_tributario": ((data.get("opcao_pelo_simples") and "SIMPLES_NACIONAL") or
                              (data.get("opcao_pelo_mei") and "MEI") or ""),
    }


@api.get("/codigos/nbs")
async def buscar_nbs(q: str = "", user_id: str = Depends(get_current_user_id)):
    return _search_codes(NBS, q)


@api.get("/codigos/lc116")
async def buscar_lc116(q: str = "", user_id: str = Depends(get_current_user_id)):
    return _search_codes(LC116, q)


@api.get("/municipios")
async def listar_municipios(uf: str = "", q: str = "", codigo: str = "", user_id: str = Depends(get_current_user_id)):
    """Autocomplete de municípios via IBGE. Cachea a lista completa por UF."""
    import unicodedata
    def _strip_accents(s: str) -> str:
        return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn").lower()
    uf = (uf or "").upper().strip()
    if not uf:
        return []
    if uf not in _MUN_LIST_CACHE:
        try:
            async with httpx.AsyncClient(timeout=8.0) as c:
                r = await c.get(f"https://servicodados.ibge.gov.br/api/v1/localidades/estados/{uf}/municipios")
                if r.status_code == 200:
                    _MUN_LIST_CACHE[uf] = [{"codigo": str(m["id"]), "nome": m["nome"]} for m in r.json()]
                else:
                    return []
        except Exception:
            return []
    items = _MUN_LIST_CACHE[uf]
    if codigo:
        return [m for m in items if m["codigo"] == codigo]
    ql = _strip_accents(q or "").strip()
    if not ql:
        return items[:20]
    hits = [m for m in items if ql in _strip_accents(m["nome"])]
    return hits[:30]


app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def _shutdown():
    client.close()
