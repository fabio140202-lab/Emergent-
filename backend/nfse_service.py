"""
Serviço de emissão da NFS-e Nacional (Padrão Nacional / gov.br/nfse).
Faz parse do CSV da Shopee (repasses financeiros), gera DPS XML, assina
com certificado A1 (ICP-Brasil / XMLDSig) e envia para a API oficial.
"""
import io
import os
import re
import gzip
import hashlib
import base64
from datetime import datetime, timezone
from typing import List, Dict, Tuple, Optional

import pandas as pd
import httpx
from lxml import etree
from cryptography.hazmat.primitives.serialization import pkcs12
from cryptography.hazmat.primitives import serialization
from cryptography.x509 import Certificate

try:
    from signxml import XMLSigner, methods, namespaces as _signxml_ns
    HAS_SIGNXML = True
except Exception:
    HAS_SIGNXML = False

NAMESPACE = "http://www.sped.fazenda.gov.br/nfse"
API_HOMOLOG = os.environ.get("NFSE_API_HOMOLOG", "https://sefin.producaorestrita.nfse.gov.br/SefinNacional")
API_PROD = os.environ.get("NFSE_API_PROD", "https://sefin.nfse.gov.br/SefinNacional")


# ---------------------------------------------------------------------------
# CSV Shopee — parser
# ---------------------------------------------------------------------------
SHOPEE_HINT_COLS = [
    "número do pedido", "id do pedido", "order id",
    "valor liquido", "valor líquido", "receita liquida",
    "data de conclusão", "data do repasse", "data de repasse",
    "comprador", "nome do comprador", "usuário do comprador",
]


def _norm(s: str) -> str:
    return re.sub(r"\s+", " ", str(s).strip().lower())


def _find_col(cols: List[str], keywords: List[str]) -> Optional[str]:
    lc = {_norm(c): c for c in cols}
    for kw in keywords:
        for k, orig in lc.items():
            if kw in k:
                return orig
    return None


def parse_shopee_csv(content: bytes, filename: str = "") -> Tuple[List[Dict], List[str]]:
    """Parse CSV/XLSX de repasses financeiros da Shopee. Retorna (linhas, aviso).
    Tolerante a colunas ausentes; aceita as variações mais comuns."""
    warnings: List[str] = []
    df = None
    for enc in ("utf-8", "utf-8-sig", "latin-1"):
        for sep in (",", ";", "\t"):
            try:
                df_try = pd.read_csv(io.BytesIO(content), encoding=enc, sep=sep, dtype=str)
                if df_try.shape[1] > 1:
                    df = df_try
                    break
            except Exception:
                continue
        if df is not None:
            break
    if df is None:
        try:
            df = pd.read_excel(io.BytesIO(content), dtype=str)
        except Exception as e:
            raise ValueError(f"Não foi possível ler o arquivo: {e}")

    df = df.fillna("")
    cols = list(df.columns)

    col_pedido = _find_col(cols, ["numero do pedido", "número do pedido", "id do pedido", "order id", "pedido"])
    col_valor = _find_col(cols, [
        "valor total do pedido para o comprador",
        "valor liquido total",
        "valor líquido total",
        "receita liquida",
        "receita líquida",
        "valor liquido",
        "valor líquido",
        "total do pedido",
        "valor total",
    ])
    col_data = _find_col(cols, ["data do repasse", "data de repasse", "data de conclusão", "data de concluido", "data do pedido", "data"])
    col_comprador = _find_col(cols, ["nome do comprador", "usuário do comprador", "usuario do comprador", "comprador"])
    col_cpf = _find_col(cols, ["cpf", "cnpj", "documento"])

    if not col_pedido or not col_valor:
        warnings.append("Colunas obrigatórias não localizadas automaticamente. Verifique se o arquivo é o relatório de repasses financeiros da Shopee.")

    rows: List[Dict] = []
    for _, r in df.iterrows():
        pedido = str(r.get(col_pedido, "")).strip() if col_pedido else ""
        valor_raw = str(r.get(col_valor, "")).strip() if col_valor else "0"
        # Normaliza valor BR: "1.234,56" ou "1234.56"
        v = valor_raw.replace("R$", "").replace(" ", "").replace(".", "").replace(",", ".") if "," in valor_raw else valor_raw.replace("R$", "").replace(" ", "")
        try:
            valor = float(v)
        except Exception:
            valor = 0.0
        if valor <= 0 and not pedido:
            continue
        data = str(r.get(col_data, "")).strip() if col_data else ""
        comprador = str(r.get(col_comprador, "")).strip() if col_comprador else ""
        doc = str(r.get(col_cpf, "")).strip() if col_cpf else ""

        # normaliza data para YYYY-MM-DD
        dc = _normalize_date(data)
        rows.append({
            "referencia_shopee": pedido or f"row-{len(rows)+1}",
            "tomador_nome": comprador or "Consumidor Shopee",
            "tomador_documento": re.sub(r"\D", "", doc)[:14],
            "valor_servico": round(valor, 2),
            "data_competencia": dc,
            "descricao": f"Intermediação/venda pedido Shopee {pedido}" if pedido else "Venda Shopee",
        })
    return rows, warnings


def _normalize_date(s: str) -> str:
    s = (s or "").strip()
    if not s:
        return datetime.now(timezone.utc).date().isoformat()
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%Y/%m/%d", "%Y-%m-%d %H:%M:%S", "%d/%m/%Y %H:%M:%S", "%d/%m/%Y %H:%M"):
        try:
            return datetime.strptime(s[:len(fmt)+2].strip(), fmt).date().isoformat()
        except Exception:
            continue
    return datetime.now(timezone.utc).date().isoformat()


# ---------------------------------------------------------------------------
# Certificado A1 (.pfx)
# ---------------------------------------------------------------------------
def load_pfx(pfx_bytes: bytes, password: str):
    key, cert, add = pkcs12.load_key_and_certificates(pfx_bytes, password.encode("utf-8"))
    return key, cert, add


def cert_info(cert: Certificate) -> Dict:
    return {
        "subject": cert.subject.rfc4514_string(),
        "issuer": cert.issuer.rfc4514_string(),
        "not_valid_before": cert.not_valid_before_utc.isoformat(),
        "not_valid_after": cert.not_valid_after_utc.isoformat(),
    }


# ---------------------------------------------------------------------------
# DPS XML — geração conforme leiaute NFS-e Nacional (Sistema Nacional)
# ---------------------------------------------------------------------------
def _only_digits(s: str) -> str:
    return re.sub(r"\D", "", s or "")


def build_dps_id(cnpj_emissor: str, serie: str, numero: int,
                 cod_municipio: str = "", tp_insc: str = "2") -> str:
    """Monta o Id da DPS conforme padrão TSIdDPS do Sistema Nacional NFS-e.

    Formato (45 caracteres):
        "DPS" + código do município IBGE (7) + tpInsc (1) +
        inscrição federal (14) + série DPS (5) + número DPS (15)

    tpInsc: 1 = CPF, 2 = CNPJ (padrão para emissor pessoa jurídica).
    """
    return (
        "DPS"
        + _only_digits(cod_municipio).zfill(7)
        + str(tp_insc)
        + _only_digits(cnpj_emissor).zfill(14)
        + str(serie).zfill(5)
        + str(numero).zfill(15)
    )


def build_dps_xml(empresa: Dict, nota: Dict, tp_amb: int = 2) -> Tuple[str, str]:
    """Constrói DPS XML segundo o Padrão Nacional. Retorna (xml_string, dps_id)."""
    ns = NAMESPACE
    cnpj = _only_digits(empresa["cnpj"]).zfill(14)
    # Série da DPS. No <serie> enviamos SEM zeros à esquerda (formato numérico),
    # mas no cálculo do Id da DPS a série é preenchida com zeros até 5 dígitos.
    # Faixa para "aplicativo próprio / certificado digital": 1 a 49999.
    serie_raw = str(empresa.get("serie_dps", "1")).strip().lstrip("0") or "1"
    serie = serie_raw  # valor usado dentro da tag <serie>
    numero = int(nota["numero_dps"])
    cod_municipio = _only_digits(empresa.get("codigo_municipio", "")).zfill(7)
    # tpInsc: 1 = CPF, 2 = CNPJ. Detecta pelo tamanho do documento efetivo (14=CNPJ).
    tp_insc = "2" if len(_only_digits(empresa["cnpj"])) == 14 else "1"
    dps_id = build_dps_id(cnpj, serie, numero, cod_municipio=cod_municipio, tp_insc=tp_insc)
    # dhEmi: horário do Brasil (UTC-3) com margem de 30s para trás para evitar
    # rejeição E0008 ("data de emissão posterior ao processamento") por diferença
    # de relógio entre o servidor de aplicação e o servidor SEFIN.
    from datetime import timedelta
    br_tz = timezone(timedelta(hours=-3))
    dh_emi = (datetime.now(br_tz) - timedelta(seconds=30)).replace(microsecond=0).isoformat()

    E = lambda tag, text=None, parent=None: _sub(parent, ns, tag, text)  # noqa

    root = etree.Element(f"{{{ns}}}DPS", nsmap={None: ns}, attrib={"versao": "1.01"})
    inf = etree.SubElement(root, f"{{{ns}}}infDPS", Id=dps_id)
    E("tpAmb", str(tp_amb), inf)
    E("dhEmi", dh_emi, inf)
    E("verAplic", "NFSeEmissorAPI_1.0", inf)
    E("serie", serie, inf)
    E("nDPS", str(numero), inf)
    E("dCompet", nota["data_competencia"], inf)
    E("tpEmit", "1", inf)  # 1=Prestador
    # cLocEmi — código IBGE (7 dígitos) do município de emissão. Obrigatório.
    E("cLocEmi", cod_municipio, inf)

    # Prestador
    prest = etree.SubElement(inf, f"{{{ns}}}prest")
    E("CNPJ", cnpj, prest)
    # IM (Inscrição Municipal): a maioria dos municípios em PRODUÇÃO exige o IM
    # (erro E0116 se ausente). A HOMOLOGAÇÃO pode não ter cadastro complementar
    # no CNC NFS-e e rejeita com E0120 se o IM for informado. Regra padrão:
    # - Enviar IM se a empresa tiver um cadastrado.
    # - Para forçar omissão (útil em homologação p/ certos municípios),
    #   defina empresa.omitir_im=True.
    im = (empresa.get("inscricao_municipal") or "").strip()
    if im and not empresa.get("omitir_im"):
        E("IM", im, prest)
    # Contatos do prestador (opcionais, mas presentes no XML autorizado real)
    fone = _only_digits(empresa.get("telefone", ""))
    if fone:
        E("fone", fone, prest)
    email = (empresa.get("email") or "").strip()
    if email:
        E("email", email, prest)

    # Regime de tributação do prestador (conforme XML NFS-e real da Sefin Nacional)
    regime = (empresa.get("regime_tributario") or "").upper()
    is_simples = regime in ("SIMPLES_NACIONAL", "SIMPLES", "MEI")
    regTrib = etree.SubElement(prest, f"{{{ns}}}regTrib")
    # opSimpNac (CONFORME LEIAUTE OFICIAL v1.01):
    #   1 = Não optante do Simples Nacional
    #   2 = MEI
    #   3 = Microempresa ou EPP optante do Simples Nacional
    if regime == "MEI":
        op_sn = "2"
    elif is_simples:
        op_sn = "3"
    else:
        op_sn = "1"
    E("opSimpNac", op_sn, regTrib)
    # regApTribSN: regime de apuração dos tributos no SN (obrigatório se SN).
    # 1 = Regime de Competência (padrão)  |  2 = Regime de Caixa
    if op_sn in ("2", "3"):
        E("regApTribSN", str(empresa.get("regime_apuracao_sn", "1")), regTrib)
    # regEspTrib: 0=nenhum (mais permissivo). Municípios podem rejeitar 5/6.
    reg_esp = str(empresa.get("regime_especial_tributacao", "0"))
    E("regEspTrib", reg_esp, regTrib)

    # Tomador
    tom = etree.SubElement(inf, f"{{{ns}}}toma")
    doc = _only_digits(nota.get("tomador_documento", ""))
    if len(doc) == 11:
        E("CPF", doc, tom)
    elif len(doc) == 14:
        E("CNPJ", doc, tom)
    else:
        E("semDoc", "1", tom)
    E("xNome", (nota["tomador_nome"] or "Consumidor Shopee")[:150], tom)

    # Endereço do tomador. Presente no XML autorizado da Sefin Nacional.
    # A ordem exigida pelo XSD é: endNac (cMun + CEP) → xLgr → nro → xCpl → xBairro.
    tom_cMun = _only_digits(nota.get("tomador_codigo_municipio", ""))
    tom_cep = _only_digits(nota.get("tomador_cep", ""))
    tom_lgr = (nota.get("tomador_logradouro") or "").strip()
    tom_nro = (nota.get("tomador_numero") or "").strip()
    tom_cpl = (nota.get("tomador_complemento") or "").strip()
    tom_bai = (nota.get("tomador_bairro") or "").strip()
    if tom_cMun or tom_cep or tom_lgr or tom_bai:
        end_tom = etree.SubElement(tom, f"{{{ns}}}end")
        endNac_tom = etree.SubElement(end_tom, f"{{{ns}}}endNac")
        if tom_cMun:
            E("cMun", tom_cMun.zfill(7), endNac_tom)
        if tom_cep:
            E("CEP", tom_cep.zfill(8), endNac_tom)
        if tom_lgr:
            E("xLgr", tom_lgr[:255], end_tom)
        if tom_nro:
            E("nro", tom_nro[:60], end_tom)
        if tom_cpl:
            E("xCpl", tom_cpl[:156], end_tom)
        if tom_bai:
            E("xBairro", tom_bai[:60], end_tom)

    # Serviço
    serv = etree.SubElement(inf, f"{{{ns}}}serv")
    # locPrest — local da prestação do serviço (obrigatório).
    locPrest = etree.SubElement(serv, f"{{{ns}}}locPrest")
    E("cLocPrestacao", cod_municipio, locPrest)
    cserv = etree.SubElement(serv, f"{{{ns}}}cServ")
    # cTribNac: código do serviço da Lista de Serviços Nacional (LSN) do
    # Sistema Nacional NFS-e — exatamente 6 dígitos no padrão IISSVV
    # (item + subitem + variação). Exemplo: 172201 = "Cobrança em geral".
    # Se o usuário digitar formato antigo "17.22" (4 dígitos), assumimos a
    # variação 01 automaticamente. Se digitar já 6 dígitos, usamos como está.
    ctrib_raw = _only_digits(empresa.get("codigo_lc116", "")) or "010101"
    if len(ctrib_raw) >= 6:
        ctrib_nac = ctrib_raw[:6]
    elif len(ctrib_raw) == 4:
        # Ex.: "1722" -> "172201" (variação 01)
        ctrib_nac = ctrib_raw + "01"
    else:
        ctrib_nac = (ctrib_raw + "000001")[:6]
    E("cTribNac", ctrib_nac, cserv)
    # Ordem exigida pelo XSD: cTribNac → (cTribMun opc) → xDescServ → cNBS opc.
    E("xDescServ", (nota.get("descricao") or "Serviço prestado")[:2000], cserv)
    cnbs = _only_digits(empresa.get("codigo_nbs", ""))
    if cnbs:
        E("cNBS", cnbs, cserv)

    # Valores
    valores = etree.SubElement(inf, f"{{{ns}}}valores")
    vserv = etree.SubElement(valores, f"{{{ns}}}vServPrest")
    E("vServ", f"{float(nota['valor_servico']):.2f}", vserv)
    tributacao = etree.SubElement(valores, f"{{{ns}}}trib")
    tribMun = etree.SubElement(tributacao, f"{{{ns}}}tribMun")
    # tribISSQN: 1=Tributável, 2=Exportação, 3=Não sujeita, 4=Imune,
    # 5/6=Exigibilidade suspensa. A alíquota (pAliq) NÃO é declarada aqui —
    # o SEFIN Nacional a calcula com base no município + código do serviço.
    E("tribISSQN", "1", tribMun)
    E("tpRetISSQN", "1", tribMun)  # 1=Não retido

    # Tributação Federal (PIS/COFINS) — obrigatório na sequência de <trib>
    tribFed = etree.SubElement(tributacao, f"{{{ns}}}tribFed")
    piscofins = etree.SubElement(tribFed, f"{{{ns}}}piscofins")
    # CST PIS/COFINS: "00" (Nenhum) é o valor aceito por padrão pelo SEFIN
    # Nacional, conforme XML autorizado. Retencões próprias podem exigir outros
    # códigos, mas para emissor normal "00" é o correto.
    E("CST", str(empresa.get("piscofins_cst", "00")), piscofins)

    # Totais de Tributos (Lei 12.741/12) — obrigatório
    totTrib = etree.SubElement(tributacao, f"{{{ns}}}totTrib")
    # Para empresas SN, informar percentual efetivo do Simples Nacional
    # (pTotTribSN). Para não optantes, usar indTotTrib=0 (não informar).
    if op_sn in ("2", "3"):
        p_sn = float(empresa.get("aliquota_sn", empresa.get("aliquota_iss", 0) or 0))
        E("pTotTribSN", f"{p_sn:.2f}", totTrib)
    else:
        E("indTotTrib", "0", totTrib)

    xml_str = etree.tostring(root, xml_declaration=True, encoding="UTF-8", pretty_print=False).decode("utf-8")
    return xml_str, dps_id


def _sub(parent, ns, tag, text):
    el = etree.SubElement(parent, f"{{{ns}}}{tag}")
    if text is not None:
        el.text = text
    return el


# ---------------------------------------------------------------------------
# Assinatura XMLDSig ICP-Brasil
# ---------------------------------------------------------------------------
def sign_dps_xml(xml_str: str, pfx_bytes: bytes, password: str) -> str:
    if not HAS_SIGNXML:
        raise RuntimeError("Biblioteca signxml não instalada")
    key, cert, add = load_pfx(pfx_bytes, password)
    root = etree.fromstring(xml_str.encode("utf-8"))
    signer = XMLSigner(
        method=methods.enveloped,
        signature_algorithm="rsa-sha256",
        digest_algorithm="sha256",
        c14n_algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315",
    )
    # NFS-e Nacional (erro E1228): a tag <Signature> NÃO pode ter prefixo (ex: ds:).
    # Configura o signxml para gerar a assinatura com o namespace xmldsig como
    # namespace default (xmlns="http://www.w3.org/2000/09/xmldsig#") em vez de "ds:".
    signer.namespaces = {None: _signxml_ns.ds}
    cert_pem = cert.public_bytes(serialization.Encoding.PEM)
    signed = signer.sign(root, key=key, cert=cert_pem)
    return etree.tostring(signed, xml_declaration=True, encoding="UTF-8").decode("utf-8")


# ---------------------------------------------------------------------------
# Envio para o Portal Nacional NFS-e
# ---------------------------------------------------------------------------
async def enviar_dps(xml_assinado: str, ambiente: str, pfx_bytes: bytes, password: str) -> Dict:
    """POST /nfse — envia a DPS assinada. Autenticação mTLS via certificado A1.

    Conforme Manual do Contribuinte / Guia de Utilização da API do SEFIN Nacional
    (Padrão Nacional NFS-e — gov.br/nfse), o corpo da requisição deve ser um JSON
    contendo o XML da DPS assinado, compactado em GZip e codificado em Base64:

        POST /nfse
        Content-Type: application/json
        { "dpsXmlGZipB64": "<base64(gzip(xml_assinado))>" }
    """
    base = API_PROD if ambiente == "PRODUCAO" else API_HOMOLOG
    url = f"{base}/nfse"

    # mTLS: salva PFX temporariamente como PEM
    import tempfile
    key, cert, add = load_pfx(pfx_bytes, password)
    with tempfile.NamedTemporaryFile(mode="wb", suffix=".pem", delete=False) as f:
        pem_bytes = cert.public_bytes(serialization.Encoding.PEM)
        pem_bytes += key.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.TraditionalOpenSSL,
            encryption_algorithm=serialization.NoEncryption(),
        )
        f.write(pem_bytes)
        pem_path = f.name

    try:
        # Compactar XML da DPS em GZip e codificar em Base64
        xml_bytes = xml_assinado.encode("utf-8")
        gz_bytes = gzip.compress(xml_bytes)
        dps_b64 = base64.b64encode(gz_bytes).decode("ascii")
        payload = {"dpsXmlGZipB64": dps_b64}

        async with httpx.AsyncClient(cert=pem_path, timeout=30.0, verify=True) as client:
            resp = await client.post(
                url,
                json=payload,
                headers={
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                },
            )
            body = resp.text
            try:
                data = resp.json() if "json" in resp.headers.get("content-type", "") else None
            except Exception:
                data = None

            # Se o retorno vier com nfseXmlGZipB64, tenta decodificar para leitura
            nfse_xml = None
            if isinstance(data, dict) and data.get("nfseXmlGZipB64"):
                try:
                    nfse_xml = gzip.decompress(base64.b64decode(data["nfseXmlGZipB64"])).decode("utf-8")
                except Exception:
                    nfse_xml = None

            return {
                "status_code": resp.status_code,
                "body": body,
                "json": data,
                "nfse_xml": nfse_xml,
                "ok": 200 <= resp.status_code < 300,
            }
    finally:
        try:
            os.unlink(pem_path)
        except Exception:
            pass
