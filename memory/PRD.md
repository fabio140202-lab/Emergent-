# PRD — Emissor NFS-e Nacional (Shopee)

## Problema original
"Quero que você crie um site que emita nota nacional de serviço pelo portal nacional, que seja emitido em lote por uma planilha csv da shoppe"

## Escopo (V1)
- Multi-empresa (multi-tenant), autenticação JWT.
- Cadastro de dados fiscais + upload de certificado A1 (.pfx).
- Upload de CSV/XLSX de repasses financeiros da Shopee (parser tolerante).
- Geração de DPS XML no padrão do Portal Nacional NFS-e (Sistema Nacional).
- Assinatura ICP-Brasil / XMLDSig via `signxml`.
- Envio (mTLS) para `sefin.producaorestrita.nfse.gov.br` / `sefin.nfse.gov.br`.
- Dashboard, histórico de lotes, filtro por status, reemissão de notas com erro, download de XML DPS/NFSe.

## Personas
- Vendedor/lojista da Shopee que precisa emitir NFS-e em massa.
- Contador que opera múltiplas empresas emissoras.

## Requisitos técnicos
- Backend: FastAPI, MongoDB (motor), JWT, bcrypt, signxml, cryptography, httpx (mTLS).
- Frontend: React 19 + Tailwind + Shadcn UI, tema Swiss/Brutalist, fontes Outfit / IBM Plex Sans/Mono.
- Idioma: PT-BR.

## Implementado (2026-02)
- Auth (register/login/me) + JWT.
- CRUD Empresa + upload certificado A1 com validação de senha.
- Preview CSV Shopee com detecção automática de colunas.
- Criação de lote com processamento assíncrono (background).
- Assinatura XMLDSig e envio real via mTLS ao Portal Nacional NFS-e.
- Dashboard com stats; lista de lotes; detalhe do lote; reemissão; download XML.

## Backlog (P1/P2)
- P1: Geração de DANFSe PDF por nota autorizada.
- P1: Mapeamento visual de colunas do CSV (drag-drop) para casos de layout customizado.
- P2: Consulta pública de NFS-e pela chave (integração `/nfse/{chaveAcesso}`).
- P2: Cancelamento e substituição de NFS-e.
- P2: Envio em lote (`/dps/{id}`) assíncrono do padrão nacional.
- P2: Multi-usuário por empresa + convites.
- P2: Envio de e-mail com XML+DANFSe para o tomador (Resend).
