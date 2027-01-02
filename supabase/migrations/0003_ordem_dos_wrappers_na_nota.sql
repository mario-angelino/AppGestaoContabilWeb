-- 0003 — Ordem dos wrappers nas linhas do quadro da nota explicativa.
--
-- O usuário passa a escolher a ordem das linhas do quadro (class_ne direta ou wrapper).
-- As class_ne da nota já têm `ordem` (nota_explicativa_bp_dre_itens.ordem); os wrappers
-- ganham a mesma coluna. As duas colunas formam uma ordem só: 1, 2, 3… entre class_ne e
-- wrappers da mesma nota. Sem ordem gravada (null), o quadro sai na ordem de antes.
-- Nenhuma política nova: as de nota_explicativa_bp_dre_wrappers já cobrem a coluna.
--
-- Este arquivo não é executado por nenhum agente, build ou automação. Quem aplica é o Mario:
-- `npm run migrar:homologacao` e, depois de testada, `npm run migrar:producao`.

alter table public.nota_explicativa_bp_dre_wrappers
  add column if not exists ordem integer;
